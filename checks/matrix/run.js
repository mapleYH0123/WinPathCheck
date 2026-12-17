'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createPlan, profiles, shells } = require('../../src/config');
const { consoleCodePage } = require('../../src/encoding');
const { withWorkspace } = require('../../src/workspace');
const { findShells, execute } = require('../../src/shells');
const { summarize } = require('../../src/runner');
const { npm, python, npmCommand } = require('./cases');

const output = path.resolve(__dirname, '../../.winpathcheck/matrix');
const fixture = path.join(__dirname, 'fixture');
const versions = require('./fixture/package.json').dependencies;
const install = 'npm.cmd ci --offline --ignore-scripts --no-audit --no-fund';
const codePage = consoleCodePage();
const plan = createPlan({ cwd: fixture, command: install });
const isolate = process.argv[2] === '--isolate';
const quoteTest = isolate && process.argv.includes('--quote');
const workers = findShells(isolate ? ['cmd'] : shells);
const rows = [];

async function run(shell, command, location) {
  return execute(shell, command, { ...location, codePage, timeoutMs: plan.timeoutMs });
}

async function prepare(location) {
  const commands = [install];
  if (!isolate) {
    commands.push('python -I -m pip --isolated install --disable-pip-version-check --no-index ' +
      '--find-links "' + path.join(output, 'wheels') + '" --only-binary=:all: --require-hashes ' +
      '--no-compile --no-deps --target pydeps -r requirements.txt');
  }
  for (const command of commands) {
    const result = await run(workers[0], command, location);
    assert.equal(result.exitCode, 0, 'Setup failed: ' + result.output);
  }

  const entries = {};
  for (const [name, binary] of npm) {
    const file = path.join(location.cwd, 'node_modules', name, 'package.json');
    const pkg = JSON.parse(await fs.readFile(file, 'utf8'));
    assert.equal(pkg.version, versions[name]);
    const entry = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin[binary];
    entries[name] = entry.replace(/^\.\//, '');
    for (const ext of ['cmd', 'ps1']) {
      await fs.access(path.join(location.cwd, 'node_modules', '.bin', binary + '.' + ext));
    }
  }
  return entries;
}

// Reproduce the one-line assignment change from npm/cmd-shim#198 only in
// the disposable copy, leaving the host npm installation untouched.
async function quoteAssignment(cwd, binary) {
  const file = path.join(cwd, 'node_modules', '.bin', binary + '.cmd');
  const source = await fs.readFile(file, 'utf8');
  const line = 'SET dp0=%~dp0';
  assert.equal(source.split(line).length, 2, 'Expected the original assignment in ' + binary);
  await fs.writeFile(file, source.replace(line, 'SET "dp0=%~dp0"'));
}

async function measure(shell, profile, location, entries) {
  const results = [];
  async function check(project, mode, command, expected) {
    const result = await run(shell, command, location);
    const matches = expected.test(result.output);
    const failure = result.timedOut ? 'timeout'
      : result.exitCode !== 0 ? (/MODULE_NOT_FOUND/.test(result.output) ? 'module-not-found' : 'exit')
      : !matches ? 'output' : '';
    const control = profile === (isolate ? 'AaB' : 'baseline');
    const status = failure ? (control ? 'blocked' : 'regression') : 'pass';
    results.push({
      project, mode, shell: shell.name, profile, status, exitCode: result.exitCode,
      failure, durationMs: result.durationMs,
    });
    if (failure && (failure !== 'module-not-found' || results.filter(r => r.failure).length === 1)) {
      console.log(profile, shell.name, project, mode, failure, result.output.slice(-450));
    }
  }

  for (const item of npm) {
    const [name, binary, , expected, verify] = item;
    const modes = ['direct', 'launcher'];
    if (quoteTest && profile === 'A&B') modes.push('quoted');
    for (const mode of modes) {
      if (mode === 'quoted') await quoteAssignment(location.cwd, binary);
      const out = ['build', name, shell.name, mode].join('/');
      if (verify) await fs.mkdir(path.join(location.cwd, out), { recursive: true });
      const command = npmCommand(item, entries[name], shell.name, mode, out);
      await check(name, mode, command, expected);
    }
  }
  if (!isolate) {
    for (const test of python) await check(...test);
  }
  console.log(profile, shell.name, summarize(results).pass + '/' + results.length);
  return results;
}

async function testProfile(profile, location) {
  console.log('Preparing', profile, new Date().toISOString());
  const entries = await prepare(location);
  // Wait for all shells before the workspace owner removes the copy.
  const groups = await Promise.allSettled(workers.map(shell => measure(shell, profile, location, entries)));
  for (const group of groups) {
    if (group.status === 'rejected') throw group.reason;
    rows.push(...group.value);
  }
  assert.equal(summarize(rows).blocked, 0, 'Control failed. Fix the environment before continuing.');
}

async function main() {
  process.env.PYTHONPATH = 'pydeps';
  process.env.PYTEST_DISABLE_PLUGIN_AUTOLOAD = '1';
  await fs.mkdir(output, { recursive: true });
  await withWorkspace(plan, async ({ withCopy, notes }) => {
    if (notes.length) console.warn(notes);
    if (isolate) {
      await withCopy('baseline', async ({ cwd, temp }) => {
        for (const segment of ['AaB', 'A (test) [01]', 'A&B']) {
          const dir = path.join(path.dirname(cwd), segment);
          await fs.cp(cwd, dir, { recursive: true, force: false, errorOnExist: true });
          await testProfile(segment, { cwd: dir, temp });
        }
      });
    } else {
      for (const profile of Object.keys(profiles)) {
        await withCopy(profile, location => testProfile(profile, location));
      }
    }
  });
  const summary = summarize(rows);
  const data = { createdAt: new Date().toISOString(), codePage, summary, rows };
  const file = path.join(output, isolate ? 'isolation.json' : 'tools.json');
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n');
  console.log(summary);
  process.exitCode = summary.exitCode;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 2;
});

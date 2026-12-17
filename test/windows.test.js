'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { setTimeout: sleep } = require('node:timers/promises');
const { createPlan, targets } = require('../src/config');
const { findShells } = require('../src/shells');
const { runPlan } = require('../src/runner');
const { fixture } = require('./helpers');

const cli = path.resolve(__dirname, '../bin/winpathcheck.js');
const action = path.resolve(__dirname, '../action.js');
const windows = { skip: process.platform !== 'win32' };

function invoke(file, args, cwd, env = {}) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [file, ...args], {
      cwd, windowsHide: true, env: { ...process.env, ...env }, timeout: 60000,
    }, (error, stdout, stderr) => {
      if (error && typeof error.code !== 'number') return reject(error);
      resolve({ exitCode: error?.code ?? 0, stdout, stderr });
    });
  });
}

test('every installed shell runs in the intended path, even with square brackets', windows, async t => {
  const data = await fixture(t);
  await fs.writeFile(path.join(data.cwd, 'check.js'), [
    "const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');",
    'assert.equal(process.cwd(), process.env.PWD);',
    'assert.equal(path.dirname(process.cwd()), path.dirname(process.env.TEMP));',
    "assert.equal(path.basename(process.cwd()), 'project');",
    "fs.writeFileSync('marker', 'fresh copy', {flag:'wx'});",
    "fs.writeFileSync(path.join(process.env.TMP, 'marker'), 'fresh temp', {flag:'wx'});",
  ].join('\n'));
  const plan = createPlan({ ...data, command: 'node -e "require(\'./check.js\')"' });
  const result = await runPlan(plan);
  assert.equal(result.summary.pass, (targets.length + 1) * findShells().length, JSON.stringify(result.rows));
  assert.equal(result.summary.exitCode, 0);
  assert.deepEqual(await fs.readdir(data.cwd), ['check.js']);
  assert.deepEqual(await fs.readdir(data.tempRoot), []);
});

test('all shells propagate native errors and skip targets after a failed baseline', windows, async t => {
  const data = await fixture(t);
  const result = await runPlan(createPlan({
    ...data, profiles: 'spaces,chinese', command: 'node -e "process.exit(17)"',
  }));
  assert.equal(result.summary.exitCode, 2);
  assert.equal(result.summary.blocked, findShells().length);
  assert.equal(result.summary.skipped, 2 * findShells().length);
  for (const row of result.rows) {
    if (row.profile === 'baseline') assert.equal(row.exitCode, 17);
    else assert.equal(row.status, 'skipped');
  }
});

test('an error in one shell does not prevent another baseline from running', windows, async t => {
  const data = await fixture(t);
  const result = await runPlan(createPlan({
    ...data, shells: 'cmd,powershell', profiles: 'chinese', command: 'Set-Location -LiteralPath .',
  }));
  assert.deepEqual(result.rows.map(row => row.status), ['blocked', 'skipped', 'pass', 'pass']);
  assert.equal(result.summary.exitCode, 2);
});

test('CLI reports failing setup separately, never leaking logs into JSON or Markdown', windows, async t => {
  const data = await fixture(t);
  await fs.writeFile(path.join(data.cwd, 'install.js'), [
    "if (require('node:path').basename(require('node:path').dirname(process.cwd())) === '中文路徑') {",
    "  console.error('sensitive-test-marker'); process.exit(12);",
    '}',
    "require('node:fs').writeFileSync('installed.js', 'process.exit(0)');",
    "require('node:fs').writeFileSync('launch.ps1', '# 中文');",
  ].join('\n'));
  const result = await invoke(cli, [
    '--cwd', data.cwd, '--temp-root', data.tempRoot, '--shells', 'cmd',
    '--profiles', 'chinese,spaces', '--setup', 'node install.js', '--command', 'node installed.js',
    '--json', 'out/report.json', '--markdown', 'out/report.md',
  ], data.root);
  assert.equal(result.exitCode, 1, result.stderr);
  const json = await fs.readFile(path.join(data.root, 'out/report.json'), 'utf8');
  const markdown = await fs.readFile(path.join(data.root, 'out/report.md'), 'utf8');
  const report = JSON.parse(json);
  assert.equal(report.summary.regression, 1);
  assert.equal(report.rows[1].stage, 'setup');
  assert.equal(report.rows[1].exitCode, 12);
  assert.equal(report.warnings.length, 1);
  assert.equal(report.rows[2].status, 'pass');
  assert.match(markdown, /chinese \| regression \| setup/);
  assert.doesNotMatch(result.stdout + result.stderr + json + markdown, /sensitive-test-marker|node install\.js/);
  assert.deepEqual(await fs.readdir(data.tempRoot), []);
});

test('timeout stops the command tree, removes the copy and blocks targets', windows, async t => {
  const data = await fixture(t);
  const marker = path.join(data.root, 'should-not-exist.txt');
  await fs.writeFile(path.join(data.cwd, 'slow.js'),
    "setTimeout(() => require('node:fs').writeFileSync(" + JSON.stringify(marker) + ", 'alive'), 1650);");
  const report = await runPlan(createPlan({
    ...data, command: 'node slow.js', timeout: 1, shells: 'cmd', profiles: 'chinese',
  }));
  assert.equal(report.rows[0].timedOut, true);
  assert.equal(report.rows[0].exitCode, null);
  assert.equal(report.rows[1].status, 'skipped');
  assert.deepEqual(await fs.readdir(data.tempRoot), []);
  await sleep(1100);
  await assert.rejects(fs.access(marker), { code: 'ENOENT' });
});

test('aborting an active run unwinds the workspace', windows, async t => {
  const data = await fixture(t);
  const controller = new AbortController();
  await assert.rejects(runPlan(createPlan({
    ...data, shells: 'cmd', profiles: 'spaces', command: 'node -e "setTimeout(()=>{},10000)"',
  }), {
    signal: controller.signal,
    onStart() { setTimeout(() => controller.abort(new Error('test cancellation')), 250); },
  }), /test cancellation/);
  assert.deepEqual(await fs.readdir(data.tempRoot), []);
});

test('Action uses hyphenated inputs, appends job outputs and propagates a regression', windows, async t => {
  const data = await fixture(t);
  const output = path.join(data.root, 'outputs.txt');
  const summary = path.join(data.root, 'summary.md');
  await fs.writeFile(output, 'existing=value\n');
  await fs.writeFile(path.join(data.cwd, 'cli.js'), [
    "console.log('::error::never print child workflow commands');",
    "if (process.env.GITHUB_OUTPUT || process.env.GITHUB_STEP_SUMMARY) process.exit(9);",
    "if (require('node:path').basename(require('node:path').dirname(process.cwd())) === 'Folder With Spaces') process.exit(8);",
  ].join('\n'));
  const result = await invoke(action, [], data.root, {
    'INPUT_WORKING-DIRECTORY': 'source', INPUT_COMMAND: 'node cli.js',
    INPUT_SHELLS: 'cmd', INPUT_PROFILES: 'spaces', 'INPUT_REPORT-PATH': 'details.json',
    GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary,
  });
  assert.equal(result.exitCode, 1, result.stderr);
  assert.doesNotMatch(result.stdout, /::error::/);
  assert.match(await fs.readFile(summary, 'utf8'), /spaces \| regression \| command \| 8/);
  assert.equal(await fs.readFile(output, 'utf8'), 'existing=value\noutcome=regression\nregressions=1\nblocked=0\n');
  assert.equal(JSON.parse(await fs.readFile(path.join(data.root, 'details.json'))).summary.regression, 1);
});

test('invalid CLI input returns 2 with a short, actionable error', async t => {
  const data = await fixture(t);
  const result = await invoke(cli, ['--command', 'echo ok', '--profiles', 'not-a-profile'], data.root);
  assert.equal(result.exitCode, 2);
  assert.match(result.stderr, /Invalid profile/);
  assert.doesNotMatch(result.stderr, /at createPlan/);
});

'use strict';

// Run from a source checkout. Each fixture's lockfile must be in the npm cache.
const path = require('node:path');
const fs = require('node:fs/promises');
const { createPlan } = require('../src/config');
const { runSession } = require('../src/session');
const { consoleReport } = require('../src/report');

const projects = {
  prettier: {
    binary: 'prettier', entry: 'prettier/bin/prettier.cjs',
    args: '--check input.js --end-of-line auto',
  },
  typescript: {
    binary: 'tsc', entry: 'typescript/bin/tsc',
    args: '--project tsconfig.json', output: 'build/input.js',
  },
  esbuild: {
    binary: 'esbuild', entry: 'esbuild/bin/esbuild',
    args: 'input.ts --bundle --platform=node --outfile=build/bundle.js', output: 'build/bundle.js',
  },
};

function commandFor(project, mode, shell) {
  const start = mode === 'direct'
    ? 'node ./node_modules/' + project.entry
    : '.\\node_modules\\.bin\\' + project.binary;
  const command = start + ' ' + project.args;
  if (!project.output) return command;
  // Require both successful compilation and a working output file in this copy.
  const next = shell === 'cmd' ? ' && ' : '\nif ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }\n';
  return command + next + 'node ./' + project.output;
}

async function main() {
  const name = process.argv[2];
  if (!Object.hasOwn(projects, name)) throw new Error('Choose prettier, typescript or esbuild.');
  const cwd = path.join(__dirname, name);
  const project = projects[name];
  const version = require(path.join(cwd, 'package.json')).dependencies[name];
  const out = path.resolve(__dirname, '..', '.winpathcheck', 'real');
  await fs.mkdir(out, { recursive: true });
  let status = 0;
  for (const mode of ['direct', 'shim']) {
    for (const shell of ['cmd', 'powershell', 'pwsh']) {
      const label = [name, mode, shell].join('-');
      console.log('\n' + label + ' ' + version);
      const plan = createPlan({
        cwd, shells: shell, profiles: 'all', verbose: true,
        setup: 'npm.cmd ci --offline --ignore-scripts --no-audit --no-fund',
        command: commandFor(project, mode, shell),
        json: path.join(out, label + '.json'),
      });
      const result = await runSession(plan);
      console.log(consoleReport(result));
      status = Math.max(status, result.summary.exitCode);
    }
  }
  process.exitCode = status;
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 2;
  });
}

module.exports = { projects, commandFor };

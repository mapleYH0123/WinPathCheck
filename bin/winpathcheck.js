#!/usr/bin/env node
'use strict';

const path = require('node:path');
const { parseArgs } = require('node:util');
const { version } = require('../package.json');
const { createPlan } = require('../src/config');
const { findShells } = require('../src/shells');
const { runSession } = require('../src/session');
const { consoleReport } = require('../src/report');

const help = [
  'WinPathCheck ' + version + ' | Windows path compatibility tests',
  '',
  '  winpathcheck --command "npm test" --setup "npm ci"',
  '  winpathcheck demo [--verbose]',
  '',
  '  --command <script>     Trusted command to execute in a fresh project copy',
  '  --setup <script>       Optional install or build step in each copy',
  '  --cwd <directory>      Project to copy (default: current directory)',
  '  --profiles <list>      chinese,japanese,korean,spaces,unicode,special (default: all)',
  '  --shells <list>        cmd,powershell,pwsh (default: auto-detect installed shells)',
  '  --timeout <seconds>    Per phase, from 1 to 86400 (default: 120)',
  '  --temp-root <dir>      Existing directory outside the project (default: OS temp)',
  '  --json <file>          Write a JSON report relative to the calling directory',
  '  --markdown <file>      Write a Markdown report',
  '  --verbose              Print progress and the tail of failed command output',
  '  --version, -v          Version',
  '  --help, -h             Usage',
  '',
  'Demo uses a deliberately faulty PowerShell launcher. A detected regression exits 1.',
  'Exit codes: 0 passed, 1 path regression, 2 invalid input or incomplete run.',
].join('\n');

async function main(args) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: {
      command: { type: 'string' }, setup: { type: 'string' }, cwd: { type: 'string' },
      profiles: { type: 'string' }, shells: { type: 'string' }, timeout: { type: 'string' },
      'temp-root': { type: 'string' }, json: { type: 'string' }, markdown: { type: 'string' },
      verbose: { type: 'boolean' }, version: { type: 'boolean', short: 'v' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help || !args.length) return console.log(help);
  if (values.version) return console.log(version);
  if (positionals.length > 1 || (positionals.length && positionals[0] !== 'demo')) {
    throw new Error('Expected --command or demo. Run --help for usage.');
  }
  if (positionals[0] === 'demo') {
    if (values.command || values.setup || values.cwd) {
      throw new Error('Demo supplies its own --command, --setup and --cwd.');
    }
    values.cwd = path.join(__dirname, '..', 'examples', 'launcher');
    values.setup = 'node prepare.js';
    values.command = '.\\launch.ps1';
    values.profiles ??= 'chinese,spaces,unicode';
    if (!values.shells || values.shells === 'auto') {
      values.shells = findShells().map(shell => shell.name).filter(name => name !== 'cmd').join(',');
    }
    if (!values.shells || values.shells.toLowerCase().split(',').some(s => s.trim() === 'cmd')) {
      throw new Error('Demo needs powershell or pwsh. Use --command for cmd tests.');
    }
  }
  const result = await runSession(createPlan({ ...values, tempRoot: values['temp-root'] }));
  console.log(consoleReport(result));
  process.exitCode = result.summary.exitCode;
}

main(process.argv.slice(2)).catch(error => {
  console.error('WinPathCheck: ' + error.message);
  process.exitCode = 2;
});

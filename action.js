'use strict';

const fs = require('node:fs/promises');
const { createPlan } = require('./src/config');
const { markdownReport } = require('./src/report');
const { runSession } = require('./src/session');

const input = name => process.env['INPUT_' + name]?.trim() || undefined;

async function runAction() {
  const plan = createPlan({
    command: input('COMMAND'),
    setup: input('SETUP'),
    cwd: input('WORKING-DIRECTORY'),
    profiles: input('PROFILES'),
    shells: input('SHELLS'),
    timeout: input('TIMEOUT'),
    json: input('REPORT-PATH'),
  });
  const report = await runSession(plan);
  const markdown = markdownReport(report);
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
  }
  const { outcome, regression, blocked, exitCode } = report.summary;
  if (process.env.GITHUB_OUTPUT) {
    await fs.appendFile(process.env.GITHUB_OUTPUT, [
      'outcome=' + outcome, 'regressions=' + regression, 'blocked=' + blocked, '',
    ].join('\n'));
  }
  process.exitCode = exitCode;
}

runAction().catch(error => {
  console.error('WinPathCheck: ' + error.message.replace(/[\r\n]+/g, ' '));
  process.exitCode = 2;
});

'use strict';

const { runPlan } = require('./runner');
const { saveReports } = require('./report');

async function runSession(plan) {
  const controller = new AbortController();
  const cancel = () => controller.abort(new Error('Run interrupted.'));
  process.on('SIGINT', cancel);
  process.on('SIGTERM', cancel);
  try {
    const result = await runPlan(plan, {
      signal: controller.signal,
      onStart: row => {
        if (plan.verbose) console.error('Running ' + row.shell + ' / ' + row.profile);
      },
      onFailure: (row, output) => {
        if (plan.verbose && output) {
          console.error('Last output from ' + row.stage + ':\n' + output.trimEnd());
        }
      },
    });
    await saveReports(plan, result);
    return result;
  } finally {
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
  }
}

module.exports = { runSession };

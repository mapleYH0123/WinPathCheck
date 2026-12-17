'use strict';

const { version } = require('../package.json');
const os = require('node:os');
const { profiles } = require('./config');
const { findShells, execute } = require('./shells');
const { withWorkspace } = require('./workspace');
const { inspectScripts, consoleCodePage } = require('./encoding');

function summarize(rows) {
  const counts = { pass: 0, regression: 0, blocked: 0, skipped: 0 };
  for (const row of rows) counts[row.status]++;
  if (counts.blocked) return { ...counts, outcome: 'incomplete', exitCode: 2 };
  if (counts.regression) return { ...counts, outcome: 'regression', exitCode: 1 };
  return { ...counts, outcome: 'passed', exitCode: 0 };
}

async function runPlan(plan, { signal, onFailure, onStart } = {}) {
  const shells = findShells(plan.shells);
  const codePage = consoleCodePage();
  const rows = [];
  const warnings = new Map();
  const phases = plan.setup ? ['setup', 'command'] : ['command'];

  return withWorkspace(plan, async ({ withCopy, notes }) => {
    for (const shell of shells) {
      let blocked = false;
      for (const profile of ['baseline', ...plan.profiles]) {
        signal?.throwIfAborted();
        const row = {
          shell: shell.name, profile, segment: profiles[profile],
          status: 'skipped', stage: null, exitCode: null, timedOut: false, durationMs: 0,
        };
        rows.push(row);
        if (blocked) continue;
        onStart?.(row);
        await withCopy(profile, async location => {
          for (const stage of phases) {
            const result = await execute(shell, plan[stage], {
              ...location, timeoutMs: plan.timeoutMs, signal, codePage,
            });
            row.durationMs += result.durationMs;
            row.exitCode = result.exitCode;
            row.timedOut = result.timedOut;
            if (result.timedOut || result.exitCode !== 0) {
              blocked = profile === 'baseline';
              row.status = blocked ? 'blocked' : 'regression';
              row.stage = stage;
              onFailure?.(row, result.output);
              break;
            }
            row.status = 'pass';
          }
          for (const item of await inspectScripts(location.cwd)) {
            const key = item.code + '/' + item.file;
            if (!warnings.has(key) && warnings.size < 20) warnings.set(key, item);
          }
        });
      }
    }
    signal?.throwIfAborted();
    return {
      schemaVersion: 1, version, createdAt: new Date().toISOString(),
      host: { platform: process.platform, release: os.release(), arch: process.arch, node: process.version, codePage },
      timeoutMs: plan.timeoutMs, phases, summary: summarize(rows), rows,
      warnings: [...warnings.values()], notes,
    };
  }, signal);
}

module.exports = { runPlan, summarize };

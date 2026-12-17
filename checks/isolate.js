'use strict';

// Change only the working path. The direct entry point and the npm launcher
// use the same installation. TEMP stays fixed within each project's experiment.
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { projects, commandFor } = require('./run');
const { createPlan } = require('../src/config');
const { withWorkspace } = require('../src/workspace');
const { findShells, execute } = require('../src/shells');

async function main() {
  const [cmd] = findShells(['cmd']);
  const rows = [];
  for (const [name, project] of Object.entries(projects)) {
    const plan = createPlan({ cwd: path.join(__dirname, name), command: commandFor(project, 'direct', 'cmd') });
    await withWorkspace(plan, ({ withCopy }) => withCopy('baseline', async ({ cwd, temp }) => {
      for (const segment of ['AaB', 'A (test) [01]', 'A&B']) {
        const dir = path.join(path.dirname(cwd), segment);
        await fs.cp(cwd, dir, { recursive: true, errorOnExist: true, force: false });
        const run = command => execute(cmd, command, { cwd: dir, temp, timeoutMs: plan.timeoutMs });
        const setup = await run('npm.cmd ci --offline --ignore-scripts --no-audit --no-fund');
        assert.equal(setup.exitCode, 0, 'Failed to install ' + name + ' under ' + segment);
        for (const mode of ['direct', 'shim']) {
          const result = await run(commandFor(project, mode, 'cmd'));
          if (result.timedOut) throw new Error('Command timed out');
          rows.push({ name, segment, mode, exitCode: result.exitCode });
          console.log(name, segment, mode, result.exitCode);
          // The next invocation must produce its own output.
          if (project.output && result.exitCode === 0) await fs.unlink(path.join(dir, project.output));
        }
      }
    }));
  }
  const out = path.resolve(__dirname, '..', '.winpathcheck', 'real');
  await fs.mkdir(out, { recursive: true });
  await fs.writeFile(path.join(out, 'isolation.json'), JSON.stringify(rows, null, 2) + '\n');
  if (rows.some(row => row.exitCode !== 0)) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});

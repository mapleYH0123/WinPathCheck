'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { profiles } = require('./config');

const ignored = new Set([
  '.git', '.hg', '.svn', 'node_modules', '.venv', '__pycache__',
  '.pytest_cache', '.winpathcheck', '.env', '.env.local',
]);

function inside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!path.isAbsolute(relative) &&
    relative !== '..' && !relative.startsWith('..' + path.sep));
}

async function directory(folder) {
  const absolute = await fs.realpath(folder);
  if (!(await fs.stat(absolute)).isDirectory()) throw new Error('Not a directory: ' + folder);
  return absolute;
}

// Only delete directories we created. Never follow a replaced workspace root.
async function removeOwned(parent, target) {
  if (path.dirname(target) !== parent || !inside(parent, target)) {
    throw new Error('Refusing to remove a directory outside the temporary workspace.');
  }
  const stat = await fs.lstat(target).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!stat) return;
  if (stat.isSymbolicLink() || !stat.isDirectory() ||
      path.relative(target, await fs.realpath(target)) !== '') {
    throw new Error('Temporary directory changed unexpectedly: ' + target);
  }
  await fs.rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
}

async function withWorkspace(plan, callback, signal) {
  const source = await directory(plan.cwd);
  const parent = await directory(plan.tempRoot);
  if (inside(source, parent)) {
    throw new Error('Choose --temp-root outside the project to avoid copying it into itself.');
  }
  const root = await fs.mkdtemp(path.join(parent, 'wpc-'));
  const snapshot = path.join(root, 'snapshot');
  let skippedLinks = 0;
  try {
    await fs.cp(source, snapshot, {
      recursive: true,
      async filter(file) {
        signal?.throwIfAborted();
        if (file === source) return true;
        if (ignored.has(path.basename(file).toLowerCase())) return false;
        const stat = await fs.lstat(file);
        if (stat.isSymbolicLink()) skippedLinks++;
        return stat.isFile() || stat.isDirectory();
      },
    });
    const notes = [];
    if (skippedLinks) notes.push('Skipped symbolic links or junctions: ' + skippedLinks + '.');
    if (/[^a-zA-Z0-9_.:\\/-]/.test(parent)) {
      notes.push('The temporary parent already contains spaces or special characters. For an ASCII baseline choose a plain --temp-root.');
    }

    async function withCopy(profile, run) {
      if (!Object.hasOwn(profiles, profile)) throw new Error('Unknown path profile.');
      const folder = path.join(root, profiles[profile]);
      const cwd = path.join(folder, 'project');
      const temp = path.join(folder, 'temp');
      await fs.mkdir(folder);
      try {
        await fs.mkdir(temp);
        await fs.cp(snapshot, cwd, { recursive: true, mode: require('node:fs').constants.COPYFILE_FICLONE });
        signal?.throwIfAborted();
        return await run({ cwd, temp });
      } finally {
        await removeOwned(root, folder);
      }
    }
    return await callback({ withCopy, notes });
  } finally {
    await removeOwned(parent, root);
  }
}

module.exports = { withWorkspace, inside };

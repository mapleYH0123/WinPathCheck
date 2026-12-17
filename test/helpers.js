'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

async function fixture(t) {
  const parent = await fs.realpath(os.tmpdir());
  const root = await fs.mkdtemp(path.join(parent, 'wpc-test-'));
  t.after(async () => {
    assert.equal(path.dirname(root), parent);
    assert.equal(path.relative(root, await fs.realpath(root)), '');
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const cwd = path.join(root, 'source');
  const tempRoot = path.join(root, 'temp');
  await fs.mkdir(cwd);
  await fs.mkdir(tempRoot);
  return { root, cwd, tempRoot };
}

module.exports = { fixture };

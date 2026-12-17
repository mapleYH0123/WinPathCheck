'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createPlan, targets } = require('../src/config');
const { withWorkspace, inside } = require('../src/workspace');
const { classifyScript, inspectScripts, decodeOutput } = require('../src/encoding');
const { summarize } = require('../src/runner');
const { markdownReport, saveReports } = require('../src/report');
const { fixture } = require('./helpers');

test('defaults, order, trimming and de-duplication', () => {
  const plan = createPlan({ command: '  node index.js ', shells: 'CMD, pwsh,cmd' });
  assert.equal(plan.command, 'node index.js');
  assert.deepEqual(plan.shells, ['cmd', 'pwsh']);
  assert.deepEqual(plan.profiles, targets);
  assert.equal(plan.timeoutMs, 120000);
  assert.equal(createPlan({ command: 'echo ok' }).shells, null);
});

test('rejects bad inputs before launching any commands', () => {
  for (const bad of [
    { command: ' ' }, { shells: 'bash' }, { profiles: 'chinese,' }, { profiles: '../outside' },
    { profiles: 'baseline' }, { timeout: '0' }, { timeout: '1.5' }, { timeout: '86401' },
    { json: './report', markdown: 'REPORT' },
  ]) assert.throws(() => createPlan({ command: 'echo ok', ...bad }));
});

test('a snapshot is immutable across cases, excludes dependencies and skips junctions', async t => {
  const data = await fixture(t);
  await fs.writeFile(path.join(data.cwd, 'sample'), 'original');
  await fs.writeFile(path.join(data.cwd, '.env'), 'private');
  await fs.mkdir(path.join(data.cwd, 'node_modules'));
  await fs.mkdir(path.join(data.cwd, '.git'));
  const external = path.join(data.root, 'external');
  await fs.mkdir(external);
  await fs.writeFile(path.join(external, 'keep'), 'preserved');
  await fs.symlink(external, path.join(data.cwd, 'link'), 'junction');
  await withWorkspace(data, async ({ withCopy, notes }) => {
    assert.ok(notes.some(line => line.includes('junctions: 1')));
    await withCopy('baseline', async ({ cwd, temp }) => {
      assert.deepEqual(await fs.readdir(cwd), ['sample']);
      await fs.writeFile(path.join(cwd, 'sample'), 'edited');
      await fs.writeFile(path.join(temp, 'cache'), 'old');
      await fs.symlink(external, path.join(cwd, 'generated-link'), 'junction');
    });
    assert.equal(await fs.readFile(path.join(data.cwd, 'sample'), 'utf8'), 'original');
    await fs.writeFile(path.join(data.cwd, 'sample'), 'newer source');
    await withCopy('chinese', async ({ cwd, temp }) => {
      assert.equal(await fs.readFile(path.join(cwd, 'sample'), 'utf8'), 'original');
      assert.deepEqual(await fs.readdir(temp), []);
    });
  });
  assert.deepEqual(await fs.readdir(data.tempRoot), []);
  assert.equal(await fs.readFile(path.join(external, 'keep'), 'utf8'), 'preserved');
});

test('rejects recursive staging even through a junction and cleans up exceptions', async t => {
  const data = await fixture(t);
  assert.equal(inside(data.cwd, data.cwd + '-sibling'), false);
  const alias = path.join(data.root, 'alias');
  await fs.symlink(data.cwd, alias, 'junction');
  await assert.rejects(withWorkspace({ ...data, tempRoot: alias }, () => {}), /outside the project/);
  await assert.rejects(withWorkspace(data, ({ withCopy }) => withCopy('spaces', () => {
    throw new Error('fixture error');
  })), /fixture error/);
  assert.deepEqual(await fs.readdir(data.tempRoot), []);
});

test('encoding hints only apply to relevant scripts and UTF-8 text', async t => {
  const { cwd } = await fixture(t);
  const chinese = Buffer.from('中文');
  assert.equal(classifyScript('file.ps1', chinese), 'ps-utf8-no-bom');
  assert.equal(classifyScript('file.CMD', chinese), 'cmd-code-page');
  assert.equal(classifyScript('file.ps1', Buffer.from('\ufeff中文')), null);
  assert.equal(classifyScript('file.ps1', Buffer.from('ascii')), null);
  assert.equal(classifyScript('file.ps1', Buffer.from([0xff, 0xfe, 0xff])), null);
  assert.equal(classifyScript('file.js', chinese), null);
  await fs.mkdir(path.join(cwd, 'node_modules', '.bin'), { recursive: true });
  await fs.writeFile(path.join(cwd, 'node_modules', '.bin', 'tool.ps1'), chinese);
  assert.deepEqual(await inspectScripts(cwd), [{ code: 'ps-utf8-no-bom', file: 'node_modules/.bin/tool.ps1' }]);
});

test('incomplete coverage takes precedence over detected regressions', () => {
  const value = summarize(['pass', 'regression', 'blocked', 'skipped'].map(status => ({ status })));
  assert.deepEqual(value, {
    pass: 1, regression: 1, blocked: 1, skipped: 1, outcome: 'incomplete', exitCode: 2,
  });
});

test('diagnostics preserve mixed Big5 and UTF-8 output across lines', () => {
  const bytes = Buffer.concat([Buffer.from('a4a4a4e5', 'hex'), Buffer.from('\r\nテスト')]);
  assert.equal(decodeOutput(bytes, 950), '中文\r\nテスト');
  assert.equal(decodeOutput(Buffer.from('한글'), 950), '한글');
});

test('shell output and filenames cannot appear as GitHub summary markup', async t => {
  const { root } = await fixture(t);
  const report = {
    rows: [{ shell: 'cmd', profile: 'baseline', status: 'pass', durationMs: 40, exitCode: 0 }],
    notes: [], warnings: [{ code: 'cmd-code-page', file: '<malicious>.cmd' }],
  };
  report.summary = summarize(report.rows);
  const json = path.join(root, 'results', 'test.json');
  const markdown = path.join(root, 'test.md');
  await saveReports({ json, markdown }, report);
  const text = await fs.readFile(markdown, 'utf8');
  assert.equal(text, markdownReport(report));
  assert.doesNotMatch(text, /malicious/);
  assert.deepEqual(JSON.parse(await fs.readFile(json, 'utf8')), report);
});

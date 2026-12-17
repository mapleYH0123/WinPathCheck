'use strict';

// Only publish known fields. No process output, local paths or environment values.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { profiles, shells } = require('../../src/config');
const { summarize } = require('../../src/runner');
const { npm, python } = require('./cases');

const root = path.resolve(__dirname, '../../.winpathcheck/matrix');
const read = name => JSON.parse(fs.readFileSync(path.join(root, name + '.json'), 'utf8'));
const tools = read('tools');
const source = read('tomli-source');
const isolation = read('isolation');
const versions = { ...require('./fixture/package.json').dependencies };
const requirements = fs.readFileSync(path.join(__dirname, 'fixture/requirements.txt'), 'utf8');
for (const [, name, version] of requirements.matchAll(/^([\w-]+)==([\d.]+) /gm)) {
  versions[name] = version;
}

const rows = tools.rows.concat(source.rows.map(row => ({
  ...row, project: 'tomli', mode: 'source',
  failure: row.timedOut ? 'timeout' : row.exitCode === 0 ? '' : 'exit',
})));
const modes = npm.flatMap(([name]) => [[name, 'direct'], [name, 'launcher']]);
const all = [...modes, ...python.map(([name, mode]) => [name, mode]), ['tomli', 'source']];
const expected = [];
for (const shell of shells) {
  for (const profile of Object.keys(profiles)) {
    for (const [name, mode] of all) expected.push([name, mode, shell, profile]);
  }
}
const controls = [];
for (const segment of ['AaB', 'A (test) [01]', 'A&B']) {
  for (const [name, mode] of modes) controls.push([name, mode, 'cmd', segment]);
}
if (isolation.rows.some(row => row.mode === 'quoted')) {
  for (const [name] of npm) controls.push([name, 'quoted', 'cmd', 'A&B']);
}

function exportCases(filename, records, keys) {
  const remaining = new Set(keys.map(key => key.join('/')));
  assert.equal(remaining.size, keys.length);
  const lines = ['project,version,mode,shell,profile,segment,status,exitCode,failure,durationMs'];
  for (const row of records) {
    const { project, mode, shell, profile, status, exitCode, failure, durationMs } = row;
    const key = [project, mode, shell, profile].join('/');
    assert.ok(remaining.delete(key), 'Duplicate or unexpected case: ' + key);
    assert.ok(versions[project]);
    assert.ok(Number.isInteger(durationMs) && durationMs >= 0);
    assert.ok(['', 'timeout', 'exit', 'module-not-found', 'output'].includes(failure));
    assert.equal(status, failure ? 'regression' : 'pass');
    if (failure === 'timeout') assert.equal(exitCode, null);
    else {
      assert.ok(Number.isInteger(exitCode));
      assert.equal(exitCode === 0, !failure || failure === 'output');
    }
    const segment = profiles[profile] ?? profile;
    const fields = [project, versions[project], mode, shell, profile, segment, status, exitCode, failure, durationMs];
    assert.ok(fields.every(value => !/[",\r\n]/.test(value)));
    lines.push(fields.join(','));
  }
  assert.equal(remaining.size, 0, 'Missing cases in ' + filename);
  fs.writeFileSync(path.join(root, filename), lines.join('\n') + '\n', 'utf8');
  console.log(filename, summarize(records));
}

assert.deepEqual(summarize(source.rows), source.summary);
assert.deepEqual(summarize(tools.rows), tools.summary);
assert.deepEqual(summarize(isolation.rows), isolation.summary);
assert.equal(source.host.codePage, tools.codePage);
assert.equal(tools.codePage, isolation.codePage);
exportCases('results.csv', rows, expected);
exportCases('cmd-isolation.csv', isolation.rows, controls);

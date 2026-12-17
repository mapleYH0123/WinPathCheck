#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

assert.equal(require(path.resolve('package.json')).name, 'winpathcheck-sample');
assert.equal(process.cwd(), process.env.PWD);
const sample = path.join(require('node:os').tmpdir(), 'sample.txt');
fs.writeFileSync(sample, 'hello', { flag: 'wx' });
assert.equal(fs.readFileSync(sample, 'utf8'), 'hello');
console.log('Local npm launcher works.');

'use strict';

const path = require('node:path');
const os = require('node:os');

const profiles = Object.freeze({
  baseline: 'Control',
  chinese: '中文路徑',
  japanese: 'テスト環境',
  korean: '테스트경로',
  spaces: 'Folder With Spaces',
  unicode: 'café-Łódź-Ω-𠮷',
  special: 'A&B (test) [01]',
});
const targets = Object.keys(profiles).filter(key => key !== 'baseline');
const shells = ['cmd', 'powershell', 'pwsh'];

function select(input, options, label) {
  const names = input.split(',').map(value => value.trim().toLowerCase());
  const invalid = names.find(value => !options.includes(value));
  if (invalid !== undefined) {
    throw new Error('Invalid ' + label + ' "' + invalid + '". Choose from ' + options.join(', ') + '.');
  }
  return [...new Set(names)];
}

function createPlan(options = {}) {
  const command = options.command?.trim();
  if (!command) throw new Error('A command is required. Use --command "npm test" or run demo.');
  const timeout = String(options.timeout ?? 120);
  if (!/^[1-9]\d*$/.test(timeout) || Number(timeout) > 86400) {
    throw new Error('Timeout must be an integer between 1 and 86400 seconds.');
  }
  const json = options.json ? path.resolve(options.json) : null;
  const markdown = options.markdown ? path.resolve(options.markdown) : null;
  if (json && markdown && json.toLowerCase() === markdown.toLowerCase()) {
    throw new Error('JSON and Markdown outputs must have different paths.');
  }
  return {
    command,
    setup: options.setup?.trim() || null,
    cwd: path.resolve(options.cwd ?? '.'),
    tempRoot: path.resolve(options.tempRoot ?? os.tmpdir()),
    profiles: !options.profiles || options.profiles === 'all'
      ? targets : select(options.profiles, targets, 'profile'),
    shells: !options.shells || options.shells === 'auto'
      ? null : select(options.shells, shells, 'shell'),
    timeoutMs: Number(timeout) * 1000,
    json,
    markdown,
    verbose: Boolean(options.verbose),
  };
}

module.exports = { createPlan, profiles, targets, shells };

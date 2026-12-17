'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { hints } = require('./encoding');

function columns(row) {
  return [
    row.shell, row.profile, row.status, row.stage ?? '-',
    row.timedOut ? 'timeout' : String(row.exitCode ?? '-'),
    row.status === 'skipped' ? '-' : (row.durationMs / 1000).toFixed(2) + 's',
  ];
}

function summaryText({ outcome, pass, regression, blocked, skipped }) {
  return 'WinPathCheck ' + outcome + ' | ' + pass + ' passed, ' + regression +
    ' regressions, ' + blocked + ' blocked, ' + skipped + ' skipped';
}

const header = ['Shell', 'Profile', 'Result', 'Failed at', 'Exit', 'Time'];

function consoleReport(report) {
  const table = [header, ...report.rows.map(columns)];
  const widths = header.map((_, index) => Math.max(...table.map(row => row[index].length)));
  const lines = table.map(row => row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd());
  for (const note of report.notes) lines.push('Note: ' + note);
  for (const item of report.warnings) lines.push('Warning: ' + item.file + ' - ' + hints[item.code]);
  if (report.summary.blocked) lines.push('Fix the baseline first. Skipped cases cannot establish path compatibility.');
  lines.push('', summaryText(report.summary));
  return lines.join('\n');
}

function markdownReport(report) {
  const lines = [
    '## ' + summaryText(report.summary),
    '',
    ...(report.host ? ['Windows ' + report.host.release + ' · Node ' + report.host.node +
      ' · Console code page ' + (report.host.codePage ?? 'unknown'), ''] : []),
    '| ' + header.join(' | ') + ' |',
    '| --- | --- | --- | --- | ---: | ---: |',
    ...report.rows.map(row => '| ' + columns(row).join(' | ') + ' |'),
    '',
    ...report.notes.map(note => '- ' + note),
  ];
  // Do not include untrusted filenames or command output in a workflow summary.
  for (const code of new Set(report.warnings.map(item => item.code))) {
    lines.push('- ' + hints[code]);
  }
  if (report.summary.blocked) lines.push('- Fix the baseline before interpreting skipped cases.');
  return lines.join('\n') + '\n';
}

async function saveReports(plan, result) {
  const files = [
    [plan.json, () => JSON.stringify(result, null, 2) + '\n'],
    [plan.markdown, () => markdownReport(result)],
  ];
  for (const [file, content] of files) {
    if (!file) continue;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content(), 'utf8');
  }
}

module.exports = { consoleReport, markdownReport, saveReports, summaryText };

'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { isUtf8 } = require('node:buffer');
const { spawnSync } = require('node:child_process');

function consoleCodePage() {
  const probe = spawnSync(path.join(process.env.SystemRoot, 'System32', 'chcp.com'), [], {
    windowsHide: true, timeout: 3000, encoding: 'latin1',
  });
  const code = probe.stdout?.match(/(\d+)\s*$/)?.[1];
  return code ? Number(code) : null;
}

// A launcher and its Node child can emit different encodings into the same pipe.
function decodeOutput(buffer, codePage) {
  const encoding = { 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5' }[codePage];
  if (!encoding || isUtf8(buffer)) return buffer.toString('utf8');
  let decoder;
  try {
    decoder = new TextDecoder(encoding);
  } catch {
    return buffer.toString('utf8'); // Node builds without full ICU data
  }
  return buffer.toString('latin1').split('\n').map(line => {
    const bytes = Buffer.from(line, 'latin1');
    return isUtf8(bytes) ? bytes.toString('utf8') : decoder.decode(bytes);
  }).join('\n');
}

function classifyScript(name, bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])) ||
      !isUtf8(bytes) || !bytes.some(b => b > 127)) return null;
  if (/\.(ps1|psm1|psd1)$/i.test(name)) return 'ps-utf8-no-bom';
  if (/\.(cmd|bat)$/i.test(name)) return 'cmd-code-page';
  return null;
}

const hints = {
  'ps-utf8-no-bom': 'Non-ASCII UTF-8 PowerShell script without BOM. Windows PowerShell 5.1 may read the file using the system ANSI code page.',
  'cmd-code-page': 'UTF-8 batch file with non-ASCII text. Check whether the active cmd.exe code page matches.',
};

// A small, non-recursive scan of common launcher locations. No source text is retained.
async function inspectScripts(cwd) {
  const warnings = [];
  for (const relative of ['', 'bin', 'scripts', 'node_modules/.bin']) {
    const folder = path.join(cwd, relative);
    try {
      if (path.relative(folder, await fs.realpath(folder)) !== '') continue;
      const entries = await fs.readdir(folder, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !/\.(ps1|psm1|psd1|cmd|bat)$/i.test(entry.name)) continue;
        const file = path.join(folder, entry.name);
        if ((await fs.stat(file)).size > 1024 * 1024) continue;
        const code = classifyScript(entry.name, await fs.readFile(file));
        if (code) warnings.push({ code, file: path.posix.join(relative, entry.name) });
        if (warnings.length === 20) return warnings;
      }
    } catch (error) {
      if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'EBUSY'].includes(error.code)) throw error;
    }
  }
  return warnings;
}

module.exports = { classifyScript, inspectScripts, hints, consoleCodePage, decodeOutput };

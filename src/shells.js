'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { shells } = require('./config');
const { decodeOutput } = require('./encoding');

function findShells(requested) {
  if (process.platform !== 'win32') throw new Error('WinPathCheck needs a Windows host or a windows-latest runner.');
  const system = path.join(process.env.SystemRoot, 'System32');
  const candidates = {
    cmd: [path.join(system, 'cmd.exe')],
    powershell: [path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe')],
    pwsh: process.env.PATH.split(path.delimiter)
      .map(dir => dir.replace(/^"|"$/g, ''))
      .filter(dir => path.isAbsolute(dir))
      .map(dir => path.join(dir, 'pwsh.exe')),
  };
  const available = [];
  for (const name of requested ?? shells) {
    const file = candidates[name].find(candidate => fs.existsSync(candidate));
    if (file) available.push({ name, file });
    else if (requested) throw new Error('Requested shell is not installed or not on PATH: ' + name);
  }
  if (!available.length) throw new Error('No supported Windows shell was found.');
  return available;
}

function invocation(shell, command) {
  if (shell === 'cmd') {
    // /s removes the outer pair of quotes. Leave inner quotes for cmd itself.
    return { args: ['/d', '/s', '/c', '"' + command + '"'], windowsVerbatimArguments: true };
  }
  const script = [
    "$ErrorActionPreference = 'Stop'",
    // Windows PowerShell can treat brackets in the initial directory as a wildcard.
    'Set-Location -LiteralPath $env:PWD',
    '$global:LASTEXITCODE = 0',
    command,
    'if (-not $?) { if ($LASTEXITCODE) { exit $LASTEXITCODE }; exit 1 }',
    'exit 0',
  ].join('\r\n');
  // Pass one command argument through the native Windows Unicode process API.
  return {
    args: ['-NoProfile', '-NoLogo', '-NonInteractive', '-Command', script],
    windowsVerbatimArguments: false,
  };
}

function childEnv(cwd, temp) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(temp|tmp|tmpdir|pwd|init_cwd|github_(output|env|path|step_summary|state|workspace))$/i.test(key)) {
      delete env[key];
    }
  }
  if (process.env.GITHUB_WORKSPACE) env.GITHUB_WORKSPACE = cwd;
  return { ...env, TEMP: temp, TMP: temp, TMPDIR: temp, PWD: cwd, INIT_CWD: cwd };
}

function stopTree(child) {
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    const taskkill = path.join(process.env.SystemRoot, 'System32', 'taskkill.exe');
    const result = spawnSync(taskkill, ['/pid', String(child.pid), '/t', '/f'], {
      windowsHide: true, stdio: 'ignore', timeout: 5000,
    });
    if (result.status !== 0) child.kill();
  }
  // A detached grandchild could otherwise keep inherited output pipes open.
  child.stdout.destroy();
  child.stderr.destroy();
}

function execute(shell, command, { cwd, temp, timeoutMs, signal, codePage }) {
  signal?.throwIfAborted();
  const { args, windowsVerbatimArguments } = invocation(shell.name, command);
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const child = spawn(shell.file, args, {
      cwd, env: childEnv(cwd, temp), windowsVerbatimArguments, windowsHide: true,
      shell: false, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = Buffer.alloc(0);
    let timedOut = false;
    const collect = chunk => { output = Buffer.concat([output, chunk]).subarray(-16384); };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const stop = () => stopTree(child);
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    signal?.addEventListener('abort', stop, { once: true });

    function cleanup() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
    child.on('error', error => {
      cleanup();
      reject(error);
    });
    child.on('close', exitCode => {
      cleanup();
      if (signal?.aborted) return reject(signal.reason);
      resolve({
        exitCode: timedOut ? null : exitCode,
        timedOut, durationMs: Math.round(performance.now() - start),
        output: decodeOutput(output, codePage).slice(-4096),
      });
    });
  });
}

module.exports = { findShells, invocation, execute };

'use strict';

// Reproduce a launcher that embeds its absolute installation path in UTF-8
// without a BOM. Windows PowerShell 5.1 may decode it as ANSI.
const fs = require('node:fs');
const literal = __filename.replaceAll("'", "''");
const script = [
  "if (-not (Test-Path -LiteralPath '" + literal + "' -PathType Leaf)) {",
  "  Write-Output 'The embedded launcher path could not be read.'",
  '  exit 19',
  '}',
  'exit 0',
].join('\r\n');
fs.writeFileSync('launch.ps1', script, 'utf8');

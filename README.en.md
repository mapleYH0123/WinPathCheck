# WinPathCheck

[![Windows checks](https://github.com/mapleYH0123/WinPathCheck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mapleYH0123/WinPathCheck/actions/workflows/ci.yml)

[繁體中文](README.md)

Does your CLI still launch when its installation path contains `中文路徑`, `Folder With Spaces` or `A&B (test) [01]`? WinPathCheck runs your command in clean Windows project copies and compares each result with a control run in the same shell.

## Quick start

Use Windows and Node.js 22.3 or later. Node.js 24 is recommended. The CLI uses only Node built-ins.

Download the tarball and SHA256SUMS from the [GitHub release](https://github.com/mapleYH0123/WinPathCheck/releases/tag/v0.1.0). Compare the hash before installing the package locally.

```powershell
Get-FileHash .\winpathcheck-0.1.0.tgz -Algorithm SHA256
npm.cmd install --offline --ignore-scripts --save-dev .\winpathcheck-0.1.0.tgz
.\node_modules\.bin\winpathcheck.cmd --help
```

To run the examples from source, clone the repository.

```powershell
git clone https://github.com/mapleYH0123/WinPathCheck.git
Set-Location WinPathCheck
node .\bin\winpathcheck.js --help
node .\bin\winpathcheck.js demo --verbose
```

The demo writes a UTF-8 PowerShell launcher without a byte order mark. On machines with a legacy ANSI code page, Windows PowerShell 5.1 may misread the embedded path. Exit code 1 indicates that the demo reproduced a difference.

From a source checkout, run `npm.cmd run smoke` to install and start a local fixture offline. Run `npm.cmd run probe:npm` to exercise the generated npm launchers. On one machine with npm 11.19.1, the generated CMD launcher failed only in the special-character path. Running the same JavaScript file directly passed all 21 cases.

## Check a project

Replace the project path and commands as appropriate. Each case starts with a fresh copy, excluding dependencies, so use the setup step to install them.

```powershell
node .\bin\winpathcheck.js --cwd ..\my-cli --setup "npm.cmd ci" --command "npm.cmd test" --profiles chinese,spaces,special --shells cmd,powershell,pwsh --json .winpathcheck/result.json --markdown .winpathcheck/result.md
```

- Use `--profiles` to select `chinese`, `japanese`, `korean`, `spaces`, `unicode`, or `special`. The default is `all`.
- Use `--shells` to select `cmd`, Windows PowerShell (`powershell`), or PowerShell 7 (`pwsh`). By default the CLI selects all installed shells.
- Use `--timeout` to set a time limit per phase in seconds. The default is 120. Setup and command are separate processes with a shared working directory.
- Use `--temp-root` for an existing plain ASCII directory outside the source tree. The default uses the OS temp directory.
- Output paths are relative to the caller. Specified report files are overwritten. JSON includes relative script names. Both formats omit command lines, environment variables and raw output.
- Use `--verbose` for progress and a tail of failed process output. Check logs for private data before sharing.

| Exit | Meaning |
| --- | --- |
| 0 | Every selected case passed. Encoding warnings are advisory. |
| 1 | At least one profile failed after its shell's baseline passed. Rerun the failing case to rule out transient failures. |
| 2 | Invalid input, incomplete execution or a failed baseline. A failed baseline skips its shell's remaining profiles. Other shells still run. |

## GitHub Actions

Add this workflow to an npm project that has a committed lockfile and a test script.

```yaml
name: Windows paths
on: [push, pull_request]
permissions:
  contents: read
jobs:
  check:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
      - uses: actions/setup-node@v6
        with:
          node-version: '24'
      - uses: mapleYH0123/WinPathCheck@v0.1.0
        with:
          setup: npm.cmd ci
          command: npm.cmd test
          profiles: chinese,spaces,special
          shells: cmd,powershell,pwsh
          report-path: .winpathcheck/result.json
```

The Action appends a Markdown job summary and exposes `outcome`, `regressions` and `blocked`. The [metadata](action.yml) lists all inputs.

## Scope

Only run trusted projects and commands. A temporary copy isolates relative writes. Commands retain the caller's permissions, network access and most inherited environment variables. Keep untrusted event data out of shell commands.

Copies omit symlinks, junctions, VCS metadata, `node_modules`, `.venv`, Python cache directories, `.winpathcheck`, `.env` and `.env.local`. Other untracked files may be copied. The project directory and temporary paths change together. The user account, system locale and code page remain unchanged.

After each case, WinPathCheck inspects PowerShell and batch launchers up to 1 MiB in the project root, `bin`, `scripts` and `node_modules/.bin`. It reports up to 20 encoding hints. A warning alone does not change the exit code.

[MIT license](LICENSE)

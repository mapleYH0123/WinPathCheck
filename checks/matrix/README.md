# Reproduce the 20-project Windows checks

[English report](../../reports/2026-12-17/README.md) · [Commands and output checks](cases.js) · [Single-project checks](../README.md)

Use a clean Windows x64 checkout of WinPathCheck and a plain ASCII temporary parent. Run the following commands from the repository root in PowerShell. The recorded host had Node.js 24.22.1, npm 11.19.1, CPython 3.10.8, pip 25.3, Windows PowerShell 5.1 and PowerShell 7.7. The Python hashes target CPython 3.10 on Windows x64. A different npm version may generate different launchers.

## Prepare the dependencies

These steps access the npm registry, PyPI and GitHub. Review the [npm lockfile](fixture/package-lock.json), [Python wheel hashes](fixture/requirements.txt) and [inputs](fixture) before running third-party code. WinPathCheck creates disposable directories and provides no security sandbox.

```powershell
npm.cmd ci --prefix checks/matrix/fixture --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'Could not warm the npm cache' }
python -I -m pip --isolated download --disable-pip-version-check --only-binary=:all: --require-hashes --no-deps --dest .winpathcheck/matrix/wheels -r checks/matrix/fixture/requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Could not download the pinned wheels' }
git -c core.autocrlf=false clone --depth 1 --branch 2.5.0 https://github.com/hukkin/tomli.git .winpathcheck/tomli
if ($LASTEXITCODE -ne 0) { throw 'Could not clone Tomli' }
```

The Tomli checkout should be clean and retain its original line endings. If you already have that checkout, skip the clone and verify the revision below.

## Run the checks

Each measured profile installs from local caches. The runner invokes `npm.cmd ci --offline --ignore-scripts` and installs wheels into `pydeps` with `--no-index --require-hashes`. It sets `PYTHONPATH=pydeps` for the tool checks. The separate Tomli run imports from its own source tree.

```powershell
if ((git -C .winpathcheck/tomli rev-parse HEAD) -ne 'a2a578949199336ebc3884eeba4aede87da41ef2') { throw 'Unexpected Tomli revision' }
if (git -C .winpathcheck/tomli status --porcelain) { throw 'Tomli checkout has local changes' }
$previous = $env:PYTHONPATH
try {
    $env:PYTHONPATH = 'src'
    node bin/winpathcheck.js --cwd .winpathcheck/tomli --shells cmd,powershell,pwsh --profiles all --command "python -B -S -m unittest" --json .winpathcheck/matrix/tomli-source.json
    if ($LASTEXITCODE -notin 0,1) { throw 'Incomplete Tomli run' }
} finally {
    $env:PYTHONPATH = $previous
}
node checks/matrix/run.js
if ($LASTEXITCODE -notin 0,1) { throw 'Incomplete tool run' }
node checks/matrix/run.js --isolate --quote
if ($LASTEXITCODE -notin 0,1) { throw 'Incomplete CMD comparison' }
node checks/matrix/export.js
if ($LASTEXITCODE -ne 0) { throw 'Invalid or incomplete results' }
```

A run returns 0 when every case passes, 1 for a regression and 2 for incomplete coverage or a setup error. Both the main tool run and CMD comparison returned 1 on the recorded host. Run all steps together to avoid mixing data from different attempts.

- The [runner](run.js) uses WinPathCheck's workspace, profile, shell and result helpers. For the 19 packaged tools, it creates one copy per profile and runs three shells concurrently. Each tool invocation starts a new shell process. Commands share the installation and temporary directory within a profile. Build outputs use distinct directories. An unsuccessful control stops the run.
- `--isolate` runs the 15 npm tools in CMD under three working paths with a fixed temporary directory. `--quote` additionally tests a one-line change to the disposable `.cmd` files under `A&B`. It requires the original unquoted assignment. On hosts where npm has already changed this line, omit `--quote` to collect just the 90 stock cases.
- The [exporter](export.js) validates the expected combinations, unique keys and status fields. It writes `results.csv` and `cmd-isolation.csv` in `.winpathcheck/matrix`. The original JSON stays there too. Avoid publishing local console logs because diagnostics can include absolute paths.

A primary row represents one project, mode, shell and profile. The `direct` and `launcher` modes start the same npm package through Node or its generated script. The other modes cover Python modules, a native executable and an upstream source suite. `durationMs` is elapsed command time. For compile-and-run checks this includes running the output. An empty `failure` means the case passed.

# Windows compatibility checks

See the [20-project Windows report](../reports/2026-12-17/README.md) for the expanded results, [individual cases](../reports/2026-12-17/results.csv) and [reproduction guide](matrix/README.md).

## Original v0.1.0 checks

[繁體中文實測紀錄](../docs/verification.md) · [v0.1.0 results (JSON)](https://github.com/mapleYH0123/WinPathCheck/releases/download/v0.1.0/winpathcheck-0.1.0-checks.json)

On December 17, 2026, **144 of 147 cases passed** on Windows x64. Three failures occurred when CMD ran an npm-generated launcher from `A&B (test) [01]`. All three CLI programs worked when started through their Node entry points in the same path profile.

| Project | Operation | Direct or source | npm launcher |
| --- | --- | ---: | ---: |
| [Prettier 3.10.3](https://github.com/prettier/prettier) | Check the formatting of a multilingual JavaScript file | 21/21 | 20/21 |
| [TypeScript 7.0.2](https://github.com/microsoft/TypeScript) | Compile two modules and run the result with Node | 21/21 | 20/21 |
| [esbuild 0.28.2](https://github.com/evanw/esbuild) | Bundle two TypeScript modules and run the result with Node | 21/21 | 20/21 |
| [Tomli 2.5.0](https://github.com/hukkin/tomli/tree/a2a578949199336ebc3884eeba4aede87da41ef2) | Run the upstream Python unittest suite from source | 21/21 | N/A |

A case is one combination of project, launch method, shell and profile. Each column covers CMD, Windows PowerShell 5.1 and PowerShell 7, each with a control and six path profiles. The three npm checks exercise published CLI packages with small inputs. Tomli runs its own tests. This is a compatibility snapshot for the versions below. These projects have no implied affiliation with WinPathCheck.

## Reproduce the npm checks

Use a Windows checkout, Node.js 24 and both PowerShell versions. The recorded environment was Windows NT 10.0.26300 x64, console code page 950, Node 24.22.1, npm 11.19.1 and PowerShell 5.1.26100.10248 and 7.7.0.

Run from the repository root. The first loop populates the npm cache from the committed lockfiles. Lifecycle scripts are disabled. Each measured copy installs offline with the same locks.

```powershell
foreach ($project in @('prettier','typescript','esbuild')) {
    npm.cmd ci --prefix "checks/$project" --ignore-scripts --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "Could not prepare $project" }
}
node checks/run.js prettier
node checks/run.js typescript
node checks/run.js esbuild
```

Each command tests the direct entry point and npm launcher. Exit code 1 indicates a detected difference, and 2 indicates incomplete coverage. Reports are written to `.winpathcheck/real`. Verbose logs may include local paths.

For a short reproduction, run only the control and special profiles after preparing Prettier above.

```powershell
node bin/winpathcheck.js --cwd checks/prettier --shells cmd --profiles special --setup "npm.cmd ci --offline --ignore-scripts --no-audit --no-fund" --command ".\node_modules\.bin\prettier --check input.js --end-of-line auto"
```

## Separate working directory and temporary paths

Run `node checks/isolate.js` after populating the cache. This follow-up keeps TEMP fixed per project and uses a single installation for each pair of direct and launcher runs. It executes only in CMD, separately from the 147 cases above.

| Working directory | Direct | npm launcher |
| --- | ---: | ---: |
| `AaB` | 3/3 | 3/3 |
| `A (test) [01]` | 3/3 | 3/3 |
| `A&B` | 3/3 | 0/3 |

All nine installations succeeded. The three launcher failures reported a missing module after the path was truncated. The common factor was the generated CMD launcher in a directory containing an ampersand. Repeat this check with your own npm version before drawing conclusions about a particular release.

## Reproduce the Tomli source check

Use Python 3.10.8 for the recorded configuration. The source checkout uses its own line endings. The pinned commit can be verified before running any tests. Start with an unused destination for the clone.

```powershell
git -c core.autocrlf=false clone --depth 1 --branch 2.5.0 https://github.com/hukkin/tomli.git .winpathcheck/tomli
if ((git -C .winpathcheck/tomli rev-parse HEAD) -ne 'a2a578949199336ebc3884eeba4aede87da41ef2') { throw 'Unexpected revision' }
$previous = $env:PYTHONPATH
try {
    $env:PYTHONPATH = 'src'
    node bin/winpathcheck.js --cwd .winpathcheck/tomli --shells cmd,powershell,pwsh --command "python -B -S -m unittest" --json .winpathcheck/real/tomli-source.json
} finally {
    $env:PYTHONPATH = $previous
}
```

A standalone control run discovered 18 tests. One test requires pure Python 3.15 or later and was skipped on Python 3.10.8. All 21 WinPathCheck invocations returned zero. The case count refers to process results.

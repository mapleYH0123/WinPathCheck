# Windows path compatibility across 20 open-source projects

**December 17, 2026** · WinPathCheck v0.1.0 · [Main results (CSV)](results.csv) · [CMD follow-up (CSV)](cmd-isolation.csv) · [Reproduce the checks](../../checks/matrix/README.md)

**720 of 735 cases passed (98.0%).** All 15 failures occurred when CMD ran npm-generated launchers under `A&B (test) [01]`. The same 15 tools ran successfully through their Node entry points in that directory. Both versions of PowerShell passed every case.

Direct Node execution passed **315/315** cases, npm launchers passed **300/315** and the five Python projects passed **105/105**. No cases were blocked, skipped or timed out. In a separate test, quoting one path assignment in the generated scripts restored all 15 failing launchers.

## Results by path

Each cell shows successful cases divided by attempted cases. One case covers one project, launch method, shell and path. Each shell ran 15 npm tools twice and five Python projects once per path. The 105 cases under `Control` are included in the total.

| Path segment | CMD | Windows PowerShell 5.1 | PowerShell 7 | All shells |
| --- | ---: | ---: | ---: | ---: |
| `Control` | 35/35 | 35/35 | 35/35 | 105/105 |
| `中文路徑` | 35/35 | 35/35 | 35/35 | 105/105 |
| `テスト環境` | 35/35 | 35/35 | 35/35 | 105/105 |
| `테스트경로` | 35/35 | 35/35 | 35/35 | 105/105 |
| `Folder With Spaces` | 35/35 | 35/35 | 35/35 | 105/105 |
| `café-Łódź-Ω-𠮷` | 35/35 | 35/35 | 35/35 | 105/105 |
| `A&B (test) [01]` | 20/35 | 35/35 | 35/35 | 90/105 |
| **All paths** | **230/245** | **245/245** | **245/245** | **720/735** |

## Results by project

For npm packages, **Direct** invokes the package's CLI entry point with Node. **Launcher** invokes the matching npm-generated `.cmd` file in CMD or `.ps1` file in PowerShell. For the Python projects, the first result covers a module, the native Ruff binary or Tomli's source suite. A dash means no npm launcher applies.

| Project and version | Operation checked | Direct or Python | Launcher |
| --- | --- | ---: | ---: |
| [Prettier 3.10.3](https://github.com/prettier/prettier) | Check formatting of multilingual JavaScript | 21/21 | 20/21 |
| [TypeScript 7.0.2](https://github.com/microsoft/TypeScript) | Compile two TypeScript modules and run the result | 21/21 | 20/21 |
| [esbuild 0.28.2](https://github.com/evanw/esbuild) | Bundle two TypeScript modules and run the bundle | 21/21 | 20/21 |
| [ESLint 10.17.0](https://github.com/eslint/eslint) | Lint a JavaScript file and check its JSON diagnostics | 21/21 | 20/21 |
| [Vite 8.4.4](https://github.com/vitejs/vite) | Build a two-module library and run the CommonJS bundle | 21/21 | 20/21 |
| [Rollup 5.0.0](https://github.com/rollup/rollup) | Bundle ES modules as CommonJS and run the output | 21/21 | 20/21 |
| [UglifyJS 3.19.3](https://github.com/mishoo/UglifyJS) | Compress and mangle JavaScript, then run the output | 21/21 | 20/21 |
| [CoffeeScript 2.7.1](https://github.com/jashkenas/coffeescript) | Run a CoffeeScript function and check its return value | 21/21 | 20/21 |
| [Less 4.9.1](https://github.com/less/less.js) | Compile a variable and arithmetic expression to CSS | 21/21 | 20/21 |
| [Marked 18.4.2](https://github.com/markedjs/marked) | Render a Markdown heading and bold text to HTML | 21/21 | 20/21 |
| [markdown-it 15.1.0](https://github.com/markdown-it/markdown-it) | Render the same Markdown and check the HTML | 21/21 | 20/21 |
| [Handlebars 4.7.10](https://github.com/handlebars-lang/handlebars.js) | Precompile a template, render it and check the greeting | 21/21 | 20/21 |
| [Mustache.js 4.2.0](https://github.com/janl/mustache.js) | Render a JSON view and check the greeting | 21/21 | 20/21 |
| [SVGO 4.1.0](https://github.com/svg/svgo) | Optimize an SVG rectangle and check the resulting path | 21/21 | 20/21 |
| [uuid 14.0.3](https://github.com/uuidjs/uuid) | Compare a DNS namespace UUID v5 with a known value | 21/21 | 20/21 |
| [Black 26.10.1](https://github.com/psf/black) | Check formatting of a UTF-8 Python test file | 21/21 | — |
| [pytest 9.2.0](https://github.com/pytest-dev/pytest) | Run a UTF-8 file round trip in a temporary directory | 21/21 | — |
| [Ruff 0.17.7](https://github.com/astral-sh/ruff) | Run the native executable with Pyflakes rules enabled | 21/21 | — |
| [yt-dlp 2026.10.21](https://github.com/yt-dlp/yt-dlp) | Read local metadata and print the title in simulation mode | 21/21 | — |
| [Tomli 2.5.0](https://github.com/hukkin/tomli) | Run the upstream unittest suite from pinned source | 21/21 | — |

The [commands and assertions](../../checks/matrix/cases.js) check both the exit code and an expected result for each packaged tool. For example, TypeScript, esbuild, Vite and Rollup had to produce a program that printed `42`. The yt-dlp check used local metadata and simulated processing without downloading media.

Tomli ran `python -B -S -m unittest` from [the pinned source tree](https://github.com/hukkin/tomli/tree/a2a578949199336ebc3884eeba4aede87da41ef2). Its control run discovered 18 tests and skipped `test_lazy_import`, which requires pure Python 3.15 or later. The table counts successful suite invocations. The other 19 projects used focused CLI checks.

## Isolating the CMD failure

The main run changed the working and temporary directories together. A separate CMD experiment held the temporary directory fixed, installed the same locked npm packages in each working directory and compared both launch methods. All 15 original launchers in `A&B` exited with code 1 and reported `MODULE_NOT_FOUND`.

| Working directory | Direct Node | Original launcher | Quoted assignment |
| --- | ---: | ---: | ---: |
| `AaB` | 15/15 | 15/15 | — |
| `A (test) [01]` | 15/15 | 15/15 | — |
| `A&B` | 15/15 | 0/15 | 15/15 |

For the last column, the runner changed one line in each disposable `.cmd` file in the same `A&B` installation. This mirrors the assignment change in [npm/cmd-shim#198](https://github.com/npm/cmd-shim/pull/198/files) at [`ab4e4fd`](https://github.com/npm/cmd-shim/commit/ab4e4fd4dff7bca558385a99513477d49fc6be66).

```diff
-SET dp0=%~dp0
+SET "dp0=%~dp0"
```

All 15 launchers then produced the expected output. The result points to a shared path-handling problem in the generated CMD scripts. These 90 original cases and 15 modified-launcher checks are separate from the 735 primary cases. The host npm installation stayed unchanged.

If a CLI fails only through a Windows launcher, **compare it with its Node entry point in the same installation**. Include the exact shell, npm version and a minimal path such as `A&B` when reporting the issue.

## Scope and reproducibility

- **Selection.** We reran the [four original projects](https://github.com/mapleYH0123/WinPathCheck/tree/v0.1.0/checks) and selected 16 additional projects with more than 10,000 GitHub stars each on the test date. We chose tools with deterministic local operations. The sample emphasizes npm launchers and includes Tomli for continuity and its [role in Python's TOML support](https://peps.python.org/pep-0680/).
- **Environment.** Windows NT 10.0.26300 x64, console code page 950, Windows PowerShell 5.1.26100.10248, PowerShell 7.7.0, Node.js 24.22.1, npm 11.19.1 with cmd-shim 8.0.0, CPython 3.10.8 and pip 25.3. The command timeout was 120 seconds.
- **Isolation.** The [batch runner](../../checks/matrix/run.js) used WinPathCheck's workspace and shell helpers. Each profile received one fresh copy and offline installs from the [npm lockfile](../../checks/matrix/fixture/package-lock.json) and [hashed wheels](../../checks/matrix/fixture/requirements.txt). Three shells shared those dependencies, with separate build outputs per command. Tomli used the standard WinPathCheck CLI and a fresh copy per case.
- **Limits.** This is a single-host snapshot. It covers these commands, versions and directory names. Other Windows builds, code pages, package managers, install scripts and application workloads may behave differently. The pass rate describes this matrix only.

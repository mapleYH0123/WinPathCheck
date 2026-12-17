# WinPathCheck

[![npm 版本](https://img.shields.io/npm/v/winpathcheck)](https://www.npmjs.com/package/winpathcheck)
[![npm 每月下載量](https://img.shields.io/npm/dm/winpathcheck)](https://www.npmjs.com/package/winpathcheck)
[![Windows checks](https://github.com/mapleYH0123/WinPathCheck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mapleYH0123/WinPathCheck/actions/workflows/ci.yml)

[English](README.md) · [npm 套件](https://www.npmjs.com/package/winpathcheck) · [架構與規劃](docs/architecture.md) · [實測紀錄](docs/verification.md)

同一個 CLI 放到 `中文路徑` 或 `A&B (test) [01]` 還能正常啟動嗎？WinPathCheck 在 Windows 上用 CMD、Windows PowerShell 5.1 與 PowerShell 7 測試專案，找出只有換路徑才出現的失敗。

每個 Shell 先測英文路徑。基準通過才繼續跑特殊路徑，基準失敗會標為 `blocked`。每次安裝及執行都在新的專案複本中進行。

**實測結果**　[20 個開源專案的 Windows 路徑相容性報告（英文）](https://github.com/mapleYH0123/WinPathCheck/blob/main/reports/2026-12-17/README.md)涵蓋 735 個案例，其中 720 個通過。15 個失敗案例都發生在含 `&` 的路徑中，且都由 CMD 執行 npm 11.19.1 產生的啟動腳本。相同目錄下直接用 Node 執行這 15 個工具，全數通過。

## 第一次使用

需要 Windows 與 Node.js 22.3 以上，建議使用 Node.js 24。透過 `npx` 就能直接執行，無須全域安裝。

```powershell
npx winpathcheck --help
```

第一次執行時，`npx` 可能會詢問是否下載套件。若 PowerShell 封鎖 `npx.ps1`，可將範例中的 `npx` 換成 `npx.cmd`。

在任意目錄都能執行內建範例，觀察路徑差異如何顯示在報告中。

```powershell
npx winpathcheck demo --verbose
```

`demo` 會建立一個刻意省略 UTF-8 BOM 的 PowerShell 啟動腳本。使用傳統 ANSI 字碼頁的 Windows PowerShell 5.1 可能找不到腳本內嵌的中文路徑。此時結束碼 1 代表成功偵測到差異。系統設定不同，結果也可能不同。

## 測試自己的專案

在具備 `package-lock.json` 和 `test` 指令的可信任 npm 專案根目錄中，先用 CMD 比較 `Control` 和 `中文路徑` 兩組結果。

```powershell
npx winpathcheck --setup "npm.cmd ci" --command "npm.cmd test" --shells cmd --profiles chinese
```

每個案例都會建立不含 `node_modules` 的新複本，並在其中執行 `--setup` 安裝相依套件。如果測試指令無須安裝套件，就可以省略 `--setup`。

若要在所有已安裝的 Shell 測試三種路徑並儲存兩種格式的報告，請在同一個專案根目錄執行下列指令。

```powershell
npx winpathcheck --setup "npm.cmd ci" --command "npm.cmd test" --profiles chinese,spaces,special --json .winpathcheck/result.json --markdown .winpathcheck/result.md
```

在 CI 中可指定版本，並將 `--yes` 放在套件名稱前方以略過下載提示。WinPathCheck 的參數則放在套件名稱後方。

```powershell
npx --yes winpathcheck@0.1.1 --setup "npm.cmd ci" --command "npm.cmd test" --shells cmd --profiles chinese
```

若要測試其他目錄，可加上 `--cwd ..\my-cli`。測試其他語言的專案也可以直接傳入 `--command "python -m pytest"`，需先備妥相應的執行環境。每個 Shell 都會解析你提供的指令，請使用它支援的語法。

| 參數 | 用途 |
| --- | --- |
| `--command` | 測試指令，依結束碼判定結果 |
| `--setup` | 每個複本執行一次的安裝或建置指令。與測試指令分開啟動，兩者共用檔案，環境變數不會自動延續 |
| `--cwd` | 受測專案，預設為目前目錄 |
| `--shells` | `cmd,powershell,pwsh`，預設 `auto` 選取已安裝的 Shell |
| `--profiles` | 預設 `all`，也可用逗號分隔下表的路徑類別 |
| `--timeout` | 每個階段允許的秒數，預設 120，範圍 1 至 86400 |
| `--temp-root` | 使用已存在、位於受測專案之外的暫存目錄。建議選用純英文且不含空格的路徑 |
| `--json`、`--markdown` | 報告位置，相對於呼叫工具的目錄。會建立父目錄並覆寫指定檔案 |
| `--verbose` | 顯示進度及失敗輸出的最後 4096 個字元，分享前請檢查敏感資訊 |

| 路徑類別 | 測試用目錄名稱 |
| --- | --- |
| `baseline`，自動執行 | `Control` |
| `chinese` | `中文路徑` |
| `japanese` | `テスト環境` |
| `korean` | `테스트경로` |
| `spaces` | `Folder With Spaces` |
| `unicode` | `café-Łódź-Ω-𠮷` |
| `special` | `A&B (test) [01]` |

## 如何讀取結果

| 結束碼 | 意義 | 建議處理 |
| --- | --- | --- |
| 0 | 所有案例都通過 | 仍可檢查編碼提示 |
| 1 | 有路徑測試失敗，該 Shell 的基準已通過 | 用相同 Shell 和單一路徑類別加上 `--verbose` 重跑，檢查 `setup` 或 `command` |
| 2 | 設定錯誤、基準失敗、執行中斷或環境異常 | 優先修正基準。若同時有路徑失敗，完整報告仍列出已測得的差異 |

JSON 的 `rows` 包含 Shell、路徑類別、測試狀態、失敗階段、結束碼、逾時與執行時間。結構化報告省略受測指令、環境變數和原始輸出。JSON 會列出有編碼提示的相對檔名。

## GitHub Actions

在自己的 npm 專案中加入下列工作。範例假設專案已提交 `package-lock.json`，且 `npm test` 能獨立執行。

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

Action 輸出 `outcome`、`regressions` 和 `blocked` 並寫入工作摘要。可用 `working-directory` 指定受測子目錄。完整參數見 [Action 設定](action.yml)，測試本機原始碼可參考 [Windows 工作流程](.github/workflows/ci.yml)。

## 測試範圍與限制

- 只執行可信任的專案和指令。子程序具有目前帳號的權限，也能讀取繼承的環境變數。請勿直接將 PR 標題等外部輸入拼接成指令。
- 複製時略過 Git、Mercurial、Subversion 的版控目錄、`node_modules`、`.venv`、`__pycache__`、`.pytest_cache`、`.winpathcheck`、`.env`、`.env.local`、符號連結及目錄連接點。請用 `--setup` 重建必要相依套件。其他未追蹤檔案可能會被複製。
- 只改變工作目錄和暫存路徑，保留帳號與系統字碼頁。測試成功無法保證所有 Windows 語系或非英文使用者目錄都能正常運作。
- 編碼檢查只看根目錄、`bin`、`scripts`、`node_modules/.bin` 第一層中不超過 1 MiB 的 PowerShell 與批次腳本，最多列 20 筆。提示本身不影響結束碼。
- 網路、快取及不穩定的測試也可能造成差異。請先重跑失敗組合並比對基準，再判斷根因。

## 開發

```powershell
git clone https://github.com/mapleYH0123/WinPathCheck.git
Set-Location WinPathCheck
node .\bin\winpathcheck.js --help
npm.cmd test
npm.cmd run smoke
npm.cmd run probe:npm
```

`npm.cmd run smoke` 會離線安裝並執行內附的範例套件。最後一條指令會改透過 npm 產生的啟動腳本執行套件，在部分版本的 CMD 特殊路徑案例會回傳 1。詳細結果見[實測紀錄](docs/verification.md)。如需離線安裝初版，可參考 [v0.1.0 的安裝說明](https://github.com/mapleYH0123/WinPathCheck/blob/v0.1.0/README.md)。

授權採用 [MIT](LICENSE)。

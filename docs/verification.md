# WinPathCheck 0.1.0 實測紀錄

2026 年 12 月 17 日於本機 Windows 執行。環境為 NT 10.0.26300、Node.js 24.22.1、npm 11.19.1、Windows PowerShell 5.1、PowerShell 7.7.0，主控台字碼頁 950。以下相容性數據來自本機。工具本身的測試與本地 Action 另已通過 [GitHub 託管 Windows Runner 驗證](https://github.com/mapleYH0123/WinPathCheck/actions/runs/50012052989)。

## 四個開源專案

每種執行方式都測 3 個 Shell，每個 Shell 各跑 1 組基準及 6 組特殊路徑。共 147 組，144 組通過，3 組失敗，無基準失敗或略過。

| 專案 | 實際工作 | 直接執行或原始碼測試 | npm 啟動腳本 |
| --- | --- | ---: | ---: |
| Prettier 3.10.3 | 檢查含中日韓文字的 JavaScript 檔案格式 | 21/21 | 20/21 |
| TypeScript 7.0.2 | 編譯相互引用的兩個模組，執行編譯結果 | 21/21 | 20/21 |
| esbuild 0.28.2 | 打包兩個 TypeScript 模組，執行產出檔案 | 21/21 | 20/21 |
| Tomli 2.5.0 | 從固定版本原始碼執行上游 unittest 套件 | 21/21 | 不適用 |

前三個專案採用官方發布的 CLI 和小型測試輸入。Tomli 的獨立對照執行找到 18 個測試，Python 3.10.8 略過一個需要 Python 3.15 的項目。表格統計的是各個環境中整條指令的結束狀態。

三個失敗都出現在 CMD 的 `special` 案例。額外 18 組對照固定暫存目錄，在同一份安裝中分別直接執行或透過 npm 啟動。三個專案在 `AaB` 及 `A (test) [01]` 均通過，只有 `A&B` 搭配 CMD 啟動腳本時失敗。這些結果指向共用的啟動方式，尚無證據可歸因於各專案的內部程式碼。

[測試程式與重現指令](https://github.com/mapleYH0123/WinPathCheck/tree/v0.1.0/checks) · [逐案 JSON](https://github.com/mapleYH0123/WinPathCheck/releases/download/v0.1.0/winpathcheck-0.1.0-checks.json)

## 離線安裝同一個 npm 套件

從專案根目錄執行以下兩個指令。範例只依賴本地的 `examples/npm-cli/tool`，每個案例都以 `npm.cmd ci --offline --ignore-scripts --no-audit --no-fund` 安裝。

```powershell
npm.cmd run smoke
npm.cmd run probe:npm -- --verbose
```

| 入口 | CMD | Windows PowerShell 5.1 | PowerShell 7.7.0 | 結束碼 |
| --- | ---: | ---: | ---: | ---: |
| 直接以 Node 啟動安裝後的程式 | 7/7 | 7/7 | 7/7 | 0 |
| 透過 npm 產生的啟動腳本 | 6/7 | 7/7 | 7/7 | 1 |

唯一失敗的是 CMD 執行 `special`。安裝已成功，啟動時顯示找不到指令 B，隨後出現 `MODULE_NOT_FOUND`。可用以下指令只重跑 CMD 的英文基準與特殊路徑。

```powershell
node .\bin\winpathcheck.js --cwd examples/npm-cli --setup "npm.cmd ci --offline --ignore-scripts --no-audit --no-fund" --command ".\node_modules\.bin\wpc-hello" --profiles special --shells cmd --verbose
```

### 縮小問題範圍

另以五個工作路徑逐一安裝套件，固定暫存路徑，分別直接執行 JavaScript 檔及呼叫 `wpc-hello.cmd`。

| 工作路徑片段 | 安裝 | 直接執行 | CMD 啟動腳本 |
| --- | --- | --- | --- |
| `plain` | 通過 | 通過 | 通過 |
| `A (test) [01]` | 通過 | 通過 | 通過 |
| `A&B` | 通過 | 通過 | 失敗 |
| `A&B (test) [01]` | 通過 | 通過 | 失敗 |
| `A and B` | 通過 | 通過 | 通過 |

這次的結果可將問題縮小到含 `&` 的工作路徑與該版 npm 產生的 CMD 啟動腳本。請在其他版本重新驗證。專案的自動化測試不要求任何版本的 npm 必須出錯。

## PowerShell 編碼範例

```powershell
node .\bin\winpathcheck.js demo --verbose --json .winpathcheck/demo.json
```

共執行八組，其中六組通過。Windows PowerShell 5.1 在 `chinese` 與 `unicode` 的指令階段回傳 19，程式同時指出 `launch.ps1` 缺少 UTF-8 BOM。PowerShell 7.7.0 四組皆通過。若系統預設 ANSI 字碼頁為 UTF-8，結果可能不同。

## 工具本身

`npm.cmd test` 執行核心單元測試、原生 Shell 整合測試及本機模擬的 GitHub Action 測試。包含基準失敗、逾時、取消、符號連結、報告內容與資料夾清理。工作流程可見 [ci.yml](../.github/workflows/ci.yml)。

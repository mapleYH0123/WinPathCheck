# WinPathCheck 0.1.0 實測紀錄

2026 年 12 月 17 日於本機 Windows 執行。環境為 NT 10.0.26300、Node.js 24.22.1、npm 11.19.1、Windows PowerShell 5.1、PowerShell 7.7.0，主控台字碼頁 950。這些結果只代表本次環境。GitHub 託管 Runner 尚待實跑。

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

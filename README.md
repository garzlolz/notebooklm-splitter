# SourceSlicer

把過大的檔案切成符合 [NotebookLM](https://notebooklm.google.com/) 來源上限的數份。Windows 與 macOS 桌面應用程式，完全在本機執行，不需要伺服器，也不會上傳檔案。

> 本專案與 Google 無關。NotebookLM 是 Google 的產品。

## 功能

- 拖放檔案或資料夾，先顯示預計切成幾份，再開始處理
- 影音以 FFmpeg stream copy 切分，**不重新壓縮**，並確認每份的實際大小都在上限內
- 文字優先在段落與句尾切分，內容完整保留
- 影片可選擇只取出 AAC 音軌（同樣不重新壓縮）
- 可取消、重試與查看錯誤原因，並設定同時處理的檔案數
- 可調整切分上限與輸出位置，提供深淺色主題與繁體中文、英文介面

## 切分上限

| 類型 | 預設上限 |
|------|----------|
| 每份檔案大小 | 200 MB |
| 每份文字字數 | 500,000 |

依據 [Google 說明文件](https://support.google.com/notebooklm/answer/16215270?hl=en)（2026-12-28 查閱）：每個來源最多 500,000 words 或 200 MB。文件未說明的部分，本工具採較保守的做法：

- 中日韓文字每字算 1，其他語言以單字計
- 1 MB 以 1,000,000 bytes 計算

## 支援格式

| 類別 | 副檔名 |
|------|--------|
| 音訊 | mp3、wav、m4a、aac、ogg、wma、opus、flac※ |
| 影片 | mp4、avi、mkv※、mov※、webm※ |
| 文字 | txt、md（需為 UTF-8） |

※ 可以切分，但不在 NotebookLM 的上傳格式清單中，可能無法上傳。

## 輸出

預設輸出到「文件」資料夾中的 `SourceSlicer`，可在視窗下方變更：

```
SourceSlicer/
└── 2026-12-28/
    ├── 演講錄音/
    │   ├── 演講錄音, part1.mp4
    │   └── 演講錄音, part2.mp4
    └── 會議筆記/
        └── 會議筆記.txt        未超過上限，直接複製
```

同名資料夾已存在時會改用 `演講錄音 (2)`，不會覆蓋既有檔案。

## 安裝

從 [Releases](../../releases) 下載安裝檔，FFmpeg 已包含在內。

安裝檔沒有付費的程式碼簽章，首次開啟時系統會顯示警告：

- **Windows**：在 SmartScreen 視窗選「其他資訊」→「仍要執行」
- **macOS**：到「系統設定」→「隱私權與安全性」選「強制打開」

## 開發

需要 Node.js 22.18 以上。

```bash
npm install
npm run ffmpeg     # 準備 FFmpeg；macOS 會從原始碼編譯，需要 Xcode Command Line Tools
npm run dev        # 開發模式
npm test           # 測試，PATH 中需要有完整版 ffmpeg
npm run package    # 打包到 release/
```

已有 FFmpeg 時可直接指定：`npm run ffmpeg -- /path/to/ffmpeg`。

推送 `v*` tag 後，GitHub Actions 會建立 Windows 與 macOS 安裝檔，並產生 draft release。

## 授權

MIT License。介面字體 Chakra Petch 與 Share Tech Mono 採 OFL-1.1 授權。隨附的 FFmpeg 為獨立執行檔，採 LGPL 授權，原始碼見 [ffmpeg.org](https://ffmpeg.org/)。

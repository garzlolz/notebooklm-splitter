# SourceSlicer

[English](README.md) | 繁體中文

把過大的檔案切成符合 [Gemini Notebook](https://notebook.google.com/)（原 NotebookLM）來源上限的數份。Windows 與 macOS 桌面應用程式，完全在本機執行，不需要伺服器，也不會上傳檔案。

> 本專案與 Google 無關。Gemini Notebook 是 Google 的產品。

## 功能

- 拖放檔案或資料夾，先顯示預計切成幾份，再開始處理
- 影音以 FFmpeg stream copy 切分，**不重新壓縮**，並確認每份的實際大小都在上限內
- 文字優先在段落與句尾切分，內容完整保留
- 影片可選擇只取出音訊，直接複製 AAC 音軌並存成 m4a（同樣不重新壓縮）
- 可取消、重試與查看錯誤原因，並設定同時處理的檔案數
- 可調整切分上限與輸出位置，提供深淺色主題與繁體中文、英文介面

## 切分上限

| 類型 | 預設上限 |
|------|----------|
| 每份檔案大小 | 200 MB |
| 每份文字字數 | 500,000 |

依據 [Google 說明文件](https://support.google.com/gemininotebook/answer/16215270?hl=en)（2026-12-30 查閱）：每個來源最多 500,000 words 或 200 MB。文件未說明的部分，本工具採較保守的做法：

- 中日韓文字每字算 1，其他語言以單字計
- 1 MB 以 1,000,000 bytes 計算

## 支援格式

| 類別 | 副檔名 |
|------|--------|
| 音訊 | mp3、wav、m4a、aac、ogg、wma、opus、flac※ |
| 影片 | mp4、avi、mkv※、mov※、webm※ |
| 文字 | txt、md（需為 UTF-8） |

※ 可以切分，但不在 Gemini Notebook 的上傳格式清單中，可能無法上傳。

### 限制

- 「只取出音軌」僅支援 AAC 音軌。WebM 等使用 Opus、Vorbis 的影片會回報錯誤，但仍可直接切分影片
- 影片只能從關鍵影格開始切，相鄰兩份的交界可能有短暫重複
- 非 UTF-8 的文字檔會回報錯誤，請先轉換編碼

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

從 [Releases](../../releases) 下載對應的安裝檔，FFmpeg 已包含在內：

| 平台 | 檔名結尾 |
|------|----------|
| Windows（x64） | `win-x64.exe` |
| macOS（Apple Silicon） | `mac-arm64.dmg` |
| macOS（Intel） | `mac-x64.dmg` |

安裝檔沒有付費的程式碼簽章，首次開啟時系統會顯示警告：

- **Windows**：在 SmartScreen 視窗選「其他資訊」→「仍要執行」
- **macOS**：到「系統設定」→「隱私權與安全性」選「強制打開」

## 與舊版的差異

SourceSlicer 的前身是以 Python 撰寫的「NotebookLM 檔案切分工具」，改版後的主要變更：

- 取出音訊改為直接複製 AAC 音軌，不再重新編碼為 128 kbps
- 文字上限改以字數計算，不再計算字元數，英文檔案的份數會明顯減少
- 重複切分同一檔案時另建資料夾，不再覆蓋先前的結果
- 新增取消、重試、自訂上限與輸出位置，並支援 macOS

## 開發

需要 Node.js 22.18 以上。

```bash
git clone https://github.com/garzlolz/source-slicer.git
cd source-slicer
npm install
npm run ffmpeg     # 準備 FFmpeg；macOS 會從原始碼編譯，需要 Xcode Command Line Tools
npm run dev        # 開發模式
npm run typecheck  # 型別檢查
npm test           # 測試，PATH 中需要有完整版 ffmpeg
npm run package    # 打包到 release/
```

已有 FFmpeg 時可直接指定：`npm run ffmpeg -- /path/to/ffmpeg`。

在 Apple Silicon 上打包 Intel 版：

```bash
FFMPEG_ARCH=x64 npm run ffmpeg
npm run package -- --x64
```

推送 `v*` tag 後，GitHub Actions 會測試並建立三個平台的安裝檔，再產生 draft release。

## 授權

MIT License。介面字體 Chakra Petch 與 Share Tech Mono 採 OFL-1.1 授權。隨附的 FFmpeg 為獨立執行檔，採 LGPL 授權，原始碼見 [ffmpeg.org](https://ffmpeg.org/)。

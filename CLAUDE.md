# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 指令

```bash
npm install
npm run ffmpeg                              # 準備 vendor/ffmpeg；可加 -- <路徑> 使用本機版本
npm run dev                                 # 開發模式（僅此模式使用 Vite dev server）
npm run typecheck
npm test                                    # PATH 中需要有完整版 ffmpeg 產生測試素材
node --test src/main/text.test.ts           # 單一測試檔
npm run package                             # 打包到 release/
```

## 架構

Electron + React + TypeScript，以 electron-vite 建置。

```
src/shared/types.ts   主行程與介面共用的型別、支援格式、preload API 定義
src/main/             切分核心與 Electron 主行程
  index.ts            視窗、IPC、結束流程
  jobs.ts             JobQueue：並行上限、取消、進度節流
  slicer.ts           切分流程與輸出資料夾
  text.ts             字數計算與文字切分點
  ffmpeg.ts           執行 ffmpeg、解析媒體資訊
  scan.ts             展開資料夾、讀取大小與字數
src/preload/index.ts  以 contextBridge 提供 window.api
src/renderer/         React 介面；設定存於 localStorage，文字集中在 i18n.ts
```

`src/main/` 除 `index.ts` 外不可 import `electron`，測試才能直接以 Node 執行。相對路徑的 import 需包含 `.ts` 副檔名。

## 切分規則

- 不重新壓縮：影音一律使用 `-c copy`
- 每份輸出都檢查實際大小，超過上限就縮短秒數重切
- 影音最後一段不設 `-t`，避免容器記載的總長偏短而遺漏結尾
- 字數：CJK 每字算 1，其餘連續非空白字元合計 1；1 MB = 1,000,000 bytes
- 非 UTF-8 文字回報錯誤，不以取代字元硬解
- 每個任務使用新建的資料夾，不覆蓋既有檔案；失敗或取消時只刪除自己寫出的檔案

## 注意

- 建置輸出是 `out/` 與 `release/`。不要改用 `dist/` 或 `build/`：舊版的切分結果存放在本機的 `dist/output/`
- 上限依據 https://support.google.com/gemininotebook/answer/16215270

import { stat } from "node:fs/promises";
import { join } from "node:path";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell } from "electron";
import { EXTENSIONS, type JobRequest, type Theme } from "../shared/types.ts";
import { probe, setFfmpegPath } from "./ffmpeg.ts";
import { JobQueue } from "./jobs.ts";
import { scan } from "./scan.ts";

const ffmpegName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
setFfmpegPath(join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), "vendor"), ffmpegName));

let window: BrowserWindow | null = null;
const jobs = new JobQueue((event) => {
  if (window && !window.isDestroyed()) window.webContents.send("job", event);
});

function createWindow() {
  window = new BrowserWindow({
    width: 880,
    height: 700,
    minWidth: 640,
    minHeight: 520,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#06070f" : "#e6eaf3",
    webPreferences: { preload: join(import.meta.dirname, "../preload/index.cjs"), sandbox: true },
  });
  window.once("ready-to-show", () => window?.show());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (e) => e.preventDefault());

  // 僅 electron-vite dev 會設定此變數；正式版直接載入本機檔案，不啟動伺服器
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (!app.isPackaged && devUrl) void window.loadURL(devUrl);
  else void window.loadFile(join(import.meta.dirname, "../renderer/index.html"));
}

ipcMain.handle("scan", (_, paths: string[]) => scan(paths));
ipcMain.handle("audioCodec", async (_, path: string) => (await probe(path)).audioCodec);
ipcMain.handle("defaultOutput", () => join(app.getPath("documents"), "SourceSlicer"));
ipcMain.handle("pickFiles", async () => {
  const extensions = Object.values(EXTENSIONS).flat();
  const { filePaths } = await dialog.showOpenDialog(window!, {
    properties: ["openFile", "multiSelections"],
    filters: [{ name: extensions.join(", "), extensions }],
  });
  return filePaths;
});
ipcMain.handle("pickFolder", async (_, current: string) => {
  const { filePaths } = await dialog.showOpenDialog(window!, {
    properties: ["openDirectory", "createDirectory"],
    defaultPath: current,
  });
  return filePaths[0] ?? null;
});
ipcMain.handle("openFolder", async (_, path: string) => {
  // 僅允許開啟資料夾，不讓介面藉此執行任意檔案
  const isDirectory = await stat(path).then((s) => s.isDirectory(), () => false);
  return isDirectory && (await shell.openPath(path)) === "";
});
ipcMain.handle("setTheme", (_, theme: Theme) => {
  nativeTheme.themeSource = theme;
});
ipcMain.handle("startJobs", (_, requests: JobRequest[], limit: number) => jobs.start(requests, limit));
ipcMain.handle("cancelJob", (_, id: string) => jobs.cancel(id));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (e) => {
    if (!jobs.active) return;
    e.preventDefault();
    void jobs.shutdown().then(() => app.quit());
  });
  void app.whenReady().then(() => {
    // macOS 需保留預設選單，複製貼上等快捷鍵才有效
    if (process.platform !== "darwin") Menu.setApplicationMenu(null);
    createWindow();
  });
}

import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { Api, JobEvent } from "../shared/types.ts";

const api: Api = {
  pathForFile: (file) => webUtils.getPathForFile(file),
  scan: (paths) => ipcRenderer.invoke("scan", paths),
  audioCodec: (path) => ipcRenderer.invoke("audioCodec", path),
  defaultOutput: () => ipcRenderer.invoke("defaultOutput"),
  pickFiles: () => ipcRenderer.invoke("pickFiles"),
  pickFolder: (current) => ipcRenderer.invoke("pickFolder", current),
  openFolder: (path) => ipcRenderer.invoke("openFolder", path),
  setTheme: (theme) => ipcRenderer.invoke("setTheme", theme),
  startJobs: (jobs, limit) => ipcRenderer.invoke("startJobs", jobs, limit),
  cancelJob: (id) => ipcRenderer.invoke("cancelJob", id),
  onJob(listener) {
    const handler = (_: unknown, event: JobEvent) => listener(event);
    ipcRenderer.on("job", handler);
    return () => ipcRenderer.off("job", handler);
  },
};

contextBridge.exposeInMainWorld("api", api);

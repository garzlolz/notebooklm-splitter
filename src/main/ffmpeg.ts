import { spawn } from "node:child_process";
import { SliceError } from "./error.ts";

let ffmpegPath = "ffmpeg";

export function setFfmpegPath(path: string) {
  ffmpegPath = path;
}

export interface MediaInfo {
  duration: number | null;
  /** 第一條音軌的編碼名稱。 */
  audioCodec: string | null;
}

interface ExecOptions {
  signal?: AbortSignal;
  onStdout?: (text: string) => void;
}

function exec(args: string[], { signal, onStdout }: ExecOptions = {}) {
  return new Promise<{ code: number | null; stderr: string }>((resolve, reject) => {
    const child = spawn(ffmpegPath, ["-hide_banner", "-nostdin", ...args], {
      signal,
      killSignal: "SIGKILL",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    let failure: NodeJS.ErrnoException | undefined;
    child.stdout.setEncoding("utf8").on("data", (d: string) => onStdout?.(d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (e) => (failure = e));
    // 等 close 而非 error，確保行程已放開檔案，呼叫端才能清除未完成的輸出
    child.on("close", (code) => {
      if (signal?.aborted) reject(new SliceError("cancelled"));
      else if (failure?.code === "ENOENT") reject(new SliceError("ffmpegMissing", ffmpegPath));
      else if (failure) reject(new SliceError("ffmpegFailed", failure.message));
      else resolve({ code, stderr: stderr.trim() });
    });
  });
}

/** 解析 `ffmpeg -i` 的輸出，免去再隨附一份同樣龐大的 ffprobe。 */
export async function probe(path: string, signal?: AbortSignal): Promise<MediaInfo> {
  // 未指定輸出檔時 ffmpeg 必定以非零結束，不代表讀取失敗
  const { stderr } = await exec(["-i", path], { signal });
  return parseInfo(stderr);
}

export function parseInfo(log: string): MediaInfo {
  const clock = /^\s*Duration: (\d+):(\d+):([\d.]+)/m.exec(log);
  const audio = /^\s*Stream #0:.*? Audio: ([^\s,]+)/m.exec(log);
  return {
    duration: clock && Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]),
    audioCodec: audio && audio[1],
  };
}

/** 執行 ffmpeg 並回傳實際輸出的秒數。`onTime` 會收到目前已輸出的秒數。 */
export async function run(args: string[], signal: AbortSignal, onTime: (seconds: number) => void) {
  let seconds = 0;
  let pending = "";
  const { code, stderr } = await exec(
    ["-y", "-v", "error", "-nostats", "-stats_period", "0.2", "-progress", "pipe:1", ...args],
    {
      signal,
      onStdout(text) {
        const lines = (pending + text).split("\n");
        pending = lines.pop()!;
        for (const line of lines) {
          const match = /^out_time_us=(\d+)/.exec(line);
          if (match) onTime((seconds = Number(match[1]) / 1e6));
        }
      },
    },
  );
  if (code !== 0) throw new SliceError("ffmpegFailed", stderr);
  return seconds;
}

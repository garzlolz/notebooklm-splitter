import { copyFile, mkdir, readFile, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { extname, join, parse } from "node:path";
import { EXTENSIONS, type Kind, type SliceOptions } from "../shared/types.ts";
import { SliceError } from "./error.ts";
import * as ffmpeg from "./ffmpeg.ts";
import { splitRanges } from "./text.ts";

/** 以平均位元率估算秒數時保留的緩衝。 */
const SAFETY_FACTOR = 0.95;
/** 片段超出上限、依實際大小重估時保留的緩衝。 */
const RESHRINK_FACTOR = 0.97;
const MAX_ATTEMPTS = 8;
const MIN_SEGMENT_SECONDS = 1;

export interface Task {
  signal: AbortSignal;
  onProgress: (ratio: number) => void;
}

export interface Output {
  dir: string;
  parts: number;
}

export function kindOf(path: string): Kind | null {
  const ext = extname(path).slice(1).toLowerCase();
  return (Object.keys(EXTENSIONS) as Kind[]).find((k) => EXTENSIONS[k].includes(ext)) ?? null;
}

export async function readText(path: string) {
  const bytes = await readFile(path);
  try {
    // 以取代字元硬解會無聲毀損內容，因此直接回報錯誤
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (e) {
    throw new SliceError("notUtf8", (e as Error).message);
  }
}

/** 建立本次任務專屬的資料夾；已存在時改用「名稱 (2)」，不覆蓋既有結果。 */
async function createOutputDir(root: string, name: string) {
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const parent = join(root, day);
  await mkdir(parent, { recursive: true });
  for (let n = 1; ; n++) {
    const dir = join(parent, n === 1 ? name : `${name} (${n})`);
    try {
      await mkdir(dir);
      return dir;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
}

/** 單一任務的輸出檔案。失敗或取消時只刪除自己寫出的檔案。 */
class Workspace {
  readonly dir: string;
  readonly #stem: string;
  readonly #ext: string;
  readonly #files = new Set<string>();

  constructor(dir: string, stem: string, ext: string) {
    this.dir = dir;
    this.#stem = stem;
    this.#ext = ext;
  }

  file(part?: number) {
    const path = join(this.dir, `${this.#stem}${part ? `, part${part}` : ""}${this.#ext}`);
    this.#files.add(path);
    return path;
  }

  async discard() {
    for (const f of this.#files) await rm(f, { force: true, maxRetries: 3 }).catch(() => {});
    // 使用者若已放入其他檔案，rmdir 會失敗並保留資料夾
    await rmdir(this.dir).catch(() => {});
  }
}

export async function slice(src: string, options: SliceOptions, task: Task): Promise<Output> {
  const kind = kindOf(src);
  if (!kind) throw new SliceError("unsupported");
  if (!(options.maxBytes >= 1 && options.maxWords >= 1)) throw new SliceError("limitTooSmall");

  const extract = kind === "video" && options.audioOnly;
  if (extract) {
    const { audioCodec } = await ffmpeg.probe(src, task.signal);
    if (audioCodec !== "aac") throw new SliceError("audioNotCopyable", audioCodec ?? "");
  }
  // 先讀取文字，編碼錯誤時不必建立資料夾
  const text = kind === "text" ? await readText(src) : null;

  const { name, ext } = parse(src);
  const ws = new Workspace(await createOutputDir(options.outputRoot, name), name, extract ? ".m4a" : ext);
  try {
    const parts =
      text !== null
        ? await sliceText(src, text, options, ws, task)
        : extract
          ? await sliceAudioTrack(src, options, ws, task)
          : await sliceMedia(src, options, ws, task);
    return { dir: ws.dir, parts };
  } catch (e) {
    await ws.discard();
    throw e;
  }
}

async function sliceText(src: string, text: string, options: SliceOptions, ws: Workspace, task: Task) {
  const ranges = splitRanges(text, options.maxWords, options.maxBytes);
  if (ranges.length <= 1) {
    await copyFile(src, ws.file());
    return 1;
  }
  for (const [i, { start, end }] of ranges.entries()) {
    if (task.signal.aborted) throw new SliceError("cancelled");
    await writeFile(ws.file(i + 1), text.slice(start, end));
    task.onProgress((i + 1) / ranges.length);
  }
  return ranges.length;
}

async function sliceMedia(src: string, options: SliceOptions, ws: Workspace, task: Task) {
  if ((await stat(src)).size <= options.maxBytes) {
    await copyFile(src, ws.file());
    return 1;
  }
  return cut(src, options.maxBytes, ws, task);
}

async function sliceAudioTrack(src: string, options: SliceOptions, ws: Workspace, task: Task) {
  const track = ws.file();
  const total = (await ffmpeg.probe(src, task.signal)).duration ?? Infinity;
  await ffmpeg.run(["-i", src, "-map", "0:a:0", "-c", "copy", "-f", "ipod", track], task.signal, (t) =>
    task.onProgress(Math.min(1, t / total) / 2),
  );
  if ((await stat(track)).size <= options.maxBytes) return 1;

  const parts = await cut(track, options.maxBytes, ws, { ...task, onProgress: (p) => task.onProgress(0.5 + p / 2) });
  await rm(track);
  return parts;
}

/** 以 stream copy 依時間切成數段，每段實際大小皆不超過 `maxBytes`。 */
async function cut(src: string, maxBytes: number, ws: Workspace, { signal, onProgress }: Task) {
  const { size } = await stat(src);
  const { duration: total } = await ffmpeg.probe(src, signal);
  if (!total) throw new SliceError("unknownDuration");
  const target = ((total * maxBytes) / size) * SAFETY_FACTOR;

  let start = 0;
  for (let part = 1; ; part++) {
    const out = ws.file(part);
    // 最後一段不設長度，避免容器記載的總長偏短而遺漏結尾
    let length = start + target < total ? target : null;
    let written = 0;
    for (let attempt = 1; ; attempt++) {
      written = await cutSegment(src, out, start, length, signal, (t) => onProgress(Math.min(1, (start + t) / total)));
      const outSize = (await stat(out)).size;
      if (outSize <= maxBytes) break;
      length = (((length ?? written) * maxBytes) / outSize) * RESHRINK_FACTOR;
      if (attempt === MAX_ATTEMPTS || length < MIN_SEGMENT_SECONDS) throw new SliceError("limitTooSmall");
    }

    // 總長偏長時，尾端會切出沒有內容的檔案
    if (written === 0 && part > 1) {
      await rm(out);
      return part - 1;
    }
    if (length === null) return part;
    start += length;
  }
}

function cutSegment(
  src: string,
  out: string,
  start: number,
  length: number | null,
  signal: AbortSignal,
  onTime: (seconds: number) => void,
) {
  return ffmpeg.run(
    [
      // -ss 置於 -i 之前以快速定位
      "-ss", start.toFixed(6), "-i", src,
      ...(length === null ? [] : ["-t", length.toFixed(6)]),
      // 捨棄資料軌（如時間碼），多數容器無法寫入
      "-map", "0", "-dn", "-ignore_unknown", "-c", "copy", "-avoid_negative_ts", "make_zero",
      out,
    ],
    signal,
    onTime,
  );
}

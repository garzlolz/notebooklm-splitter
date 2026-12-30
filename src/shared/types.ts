export type Kind = "audio" | "video" | "text";

export const EXTENSIONS: Record<Kind, readonly string[]> = {
  audio: ["mp3", "wav", "m4a", "aac", "flac", "ogg", "wma", "opus"],
  video: ["mp4", "mkv", "mov", "avi", "webm"],
  text: ["txt", "md"],
};

export type Theme = "system" | "light" | "dark";

export type ErrorCode =
  | "cancelled"
  | "unsupported"
  | "notUtf8"
  | "ffmpegMissing"
  | "ffmpegFailed"
  | "unknownDuration"
  | "audioNotCopyable"
  | "limitTooSmall"
  | "io";

export interface SourceFile {
  path: string;
  name: string;
  size: number;
  kind: Kind;
  /** 僅文字檔有值；無法以 UTF-8 讀取時為 null。 */
  words: number | null;
}

export interface ScanResult {
  files: SourceFile[];
  skipped: string[];
}

export interface SliceOptions {
  outputRoot: string;
  maxBytes: number;
  maxWords: number;
  /** 只取出影片的 AAC 音軌（直接複製，不重新編碼）。 */
  audioOnly: boolean;
}

export interface JobRequest {
  id: string;
  path: string;
  options: SliceOptions;
}

export type JobStatus =
  | { state: "running"; progress: number }
  | { state: "done"; parts: number; dir: string }
  | { state: "failed"; code: ErrorCode; detail: string }
  | { state: "cancelled" };

export type JobEvent = { id: string } & JobStatus;

/** preload 提供給介面的 API。 */
export interface Api {
  pathForFile(file: File): string;
  scan(paths: string[]): Promise<ScanResult>;
  audioCodec(path: string): Promise<string | null>;
  defaultOutput(): Promise<string>;
  pickFiles(): Promise<string[]>;
  pickFolder(current: string): Promise<string | null>;
  openFolder(path: string): Promise<boolean>;
  setTheme(theme: Theme): Promise<void>;
  startJobs(jobs: JobRequest[], limit: number): Promise<void>;
  cancelJob(id: string): Promise<void>;
  /** 回傳取消訂閱的函式。 */
  onJob(listener: (event: JobEvent) => void): () => void;
}

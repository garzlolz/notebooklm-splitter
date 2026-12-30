import { AudioLines, FileText, Film, FolderOpen, RotateCcw, TriangleAlert, X } from "lucide-react";
import type { Kind } from "../shared/types.ts";
import type { Messages } from "./i18n.ts";
import { estimateParts, isActive, type Item } from "./items.ts";
import type { Settings } from "./settings.ts";

const ICONS: Record<Kind, typeof Film> = { audio: AudioLines, video: Film, text: FileText };

/** Gemini Notebook 說明文件未列出的格式。 */
const UNLISTED = new Set(["flac", "mkv", "mov", "webm"]);
const MAX_SEGMENTS = 24;

function formatSize(bytes: number) {
  if (bytes < 1e3) return `${bytes} B`;
  if (bytes < 1e6) return `${(bytes / 1e3).toFixed(1)} KB`;
  if (bytes < 1e9) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${(bytes / 1e9).toFixed(2)} GB`;
}

/** 加入清單時就已確定無法解碼的文字檔。 */
const isUnreadable = (item: Item) => item.kind === "text" && item.words === null;

function statusText(item: Item, parts: number, t: Messages) {
  const { status } = item;
  switch (status.state) {
    case "ready":
      if (item.audioOnly || isUnreadable(item)) return "";
      return parts > 1 ? t.estimate(parts) : t.fits;
    case "queued":
      return t.queued;
    case "running":
      return t.running(Math.round(status.progress * 100));
    case "done":
      return t.done(status.parts);
    case "failed":
      return t.failed;
    case "cancelled":
      return t.cancelled;
  }
}

/** 每一格代表一份輸出，隨進度填滿。 */
function SliceBar({ parts, progress, failed }: { parts: number; progress: number; failed: boolean }) {
  const count = Math.min(parts, MAX_SEGMENTS);
  return (
    <div className={`flex h-2 gap-[3px] ${progress > 0 && !failed ? "glow" : ""}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex-1 -skew-x-[24deg] overflow-hidden bg-track">
          <div
            className={`h-full origin-left transition-transform duration-150 ${failed ? "bg-danger" : "bg-accent"}`}
            style={{ transform: `scaleX(${failed ? 1 : Math.min(1, Math.max(0, progress * count - i))})` }}
          />
        </div>
      ))}
    </div>
  );
}

interface Props {
  item: Item;
  settings: Settings;
  t: Messages;
  onAudioOnly: (value: boolean) => void;
  onCancel: () => void;
  onRetry: () => void;
  onRemove: () => void;
  onOpen: (dir: string) => void;
}

export function FileRow({ item, settings, t, onAudioOnly, onCancel, onRetry, onRemove, onOpen }: Props) {
  const { status } = item;
  const Icon = ICONS[item.kind];
  const ext = item.name.split(".").pop()!.toLowerCase();
  const parts = status.state === "done" ? status.parts : item.audioOnly ? 1 : estimateParts(item, settings);
  const progress = status.state === "done" ? 1 : status.state === "running" ? status.progress : 0;
  const retryable = status.state === "failed" || status.state === "cancelled";
  const canExtract = item.audioCodec === "aac";

  return (
    <li className="cut px-4 py-3">
      <div className="flex items-center gap-3">
        <Icon className="size-5 shrink-0 text-hot" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold" title={item.path}>{item.name}</p>
          <p className="font-mono text-xs text-muted">
            {formatSize(item.size)}
            {item.words !== null && ` · ${t.words(item.words.toLocaleString())}`}
          </p>
        </div>
        <span
          role="status"
          className={`shrink-0 font-mono text-[13px] ${status.state === "failed" ? "font-semibold text-danger" : status.state === "done" ? "font-semibold text-accent" : "text-muted"}`}
        >
          {statusText(item, parts, t)}
        </span>
        <div className="flex shrink-0">
          {status.state === "done" && (
            <button className="icon-btn" title={t.openFolder} aria-label={t.openFolder} onClick={() => onOpen(status.dir)}>
              <FolderOpen className="size-4" />
            </button>
          )}
          {retryable && (
            <button className="icon-btn" title={t.retry} aria-label={t.retry} onClick={onRetry}>
              <RotateCcw className="size-4" />
            </button>
          )}
          <button
            className="icon-btn"
            title={isActive(item) ? t.cancel : t.remove}
            aria-label={`${isActive(item) ? t.cancel : t.remove} ${item.name}`}
            onClick={isActive(item) ? onCancel : onRemove}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-2.5">
        <SliceBar parts={parts} progress={progress} failed={status.state === "failed"} />
      </div>

      {item.kind === "video" && item.audioCodec !== undefined && !isActive(item) && status.state !== "done" && (
        <label className={`mt-2.5 flex w-fit items-center gap-2 text-xs ${canExtract ? "" : "text-muted"}`}>
          <input
            type="checkbox"
            className="size-3.5 accent-accent"
            checked={item.audioOnly}
            disabled={!canExtract}
            onChange={(e) => onAudioOnly(e.target.checked)}
          />
          {canExtract ? t.audioOnly : t.audioUnavailable(item.audioCodec)}
        </label>
      )}

      {UNLISTED.has(ext) && !item.audioOnly && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-warn">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          {t.formatWarning(ext)}
        </p>
      )}

      {status.state === "ready" && isUnreadable(item) && <p className="mt-2 text-xs text-warn">{t.errors.notUtf8}</p>}

      {status.state === "failed" && (
        <div className="mt-2 text-xs">
          <p className="text-danger">{t.errors[status.code]}</p>
          {status.detail && (
            <pre className="mt-1.5 max-h-28 overflow-auto bg-canvas p-2 font-mono break-all whitespace-pre-wrap text-muted select-text">
              {status.detail}
            </pre>
          )}
        </div>
      )}
    </li>
  );
}

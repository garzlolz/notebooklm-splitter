import type { JobEvent, JobStatus, SourceFile } from "../shared/types.ts";
import { BYTES_PER_MB, type Settings } from "./settings.ts";

export interface Item extends SourceFile {
  id: string;
  audioOnly: boolean;
  /** undefined 表示尚未偵測。 */
  audioCodec?: string | null;
  status: { state: "ready" } | { state: "queued" } | JobStatus;
}

export type Action =
  | { type: "add"; files: SourceFile[] }
  | { type: "patch"; id: string; patch: Partial<Pick<Item, "audioOnly" | "audioCodec">> }
  | { type: "queue"; ids: string[] }
  | { type: "event"; event: JobEvent }
  | { type: "remove"; id: string }
  | { type: "clearDone" };

export function reducer(items: Item[], action: Action): Item[] {
  switch (action.type) {
    case "add": {
      const known = new Set(items.map((i) => i.path));
      const added = new Set(action.files.map((f) => f.path));
      const fresh = action.files
        .filter((f) => !known.has(f.path))
        .map((f): Item => ({ ...f, id: crypto.randomUUID(), audioOnly: false, status: { state: "ready" } }));
      // 重新加入已結束的檔案視為要再切一次
      const kept = items.map((i): Item => (added.has(i.path) && !isActive(i) ? { ...i, status: { state: "ready" } } : i));
      return [...kept, ...fresh];
    }
    case "patch":
      return items.map((i) => (i.id === action.id ? { ...i, ...action.patch } : i));
    case "queue":
      return items.map((i) => (action.ids.includes(i.id) ? { ...i, status: { state: "queued" } } : i));
    case "event": {
      const { id, ...status } = action.event;
      return items.map((i) => (i.id === id ? { ...i, status } : i));
    }
    case "remove":
      return items.filter((i) => i.id !== action.id);
    case "clearDone":
      return items.filter((i) => i.status.state !== "done");
  }
}

export const isActive = (item: Item) => item.status.state === "queued" || item.status.state === "running";

export function estimateParts(item: Item, { maxMb, maxWords }: Settings) {
  const bySize = item.size / (maxMb * BYTES_PER_MB);
  const byWords = (item.words ?? 0) / maxWords;
  return Math.max(1, Math.ceil(Math.max(bySize, byWords)));
}

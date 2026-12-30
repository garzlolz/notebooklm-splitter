import type { JobEvent, JobRequest, JobStatus } from "../shared/types.ts";
import { toSliceError } from "./error.ts";
import { slice } from "./slicer.ts";

const PROGRESS_INTERVAL_MS = 100;

/** 依並行上限執行切分任務的佇列。 */
export class JobQueue {
  #queue: JobRequest[] = [];
  #running = new Map<string, { abort: AbortController; finished: Promise<void> }>();
  #limit = 1;
  readonly #emit: (event: JobEvent) => void;

  constructor(emit: (event: JobEvent) => void) {
    this.#emit = emit;
  }

  get active() {
    return this.#running.size > 0;
  }

  start(jobs: JobRequest[], limit: number) {
    this.#limit = Math.max(1, limit);
    this.#queue.push(...jobs);
    this.#pump();
  }

  cancel(id: string) {
    const running = this.#running.get(id);
    if (running) return running.abort.abort();
    const index = this.#queue.findIndex((j) => j.id === id);
    if (index < 0) return;
    this.#queue.splice(index, 1);
    this.#emit({ id, state: "cancelled" });
  }

  /** 取消所有任務，並等待未完成的檔案清除完畢。 */
  async shutdown() {
    this.#queue = [];
    const running = [...this.#running.values()];
    running.forEach((r) => r.abort.abort());
    await Promise.all(running.map((r) => r.finished));
  }

  #pump() {
    while (this.#running.size < this.#limit && this.#queue.length) {
      const job = this.#queue.shift()!;
      const abort = new AbortController();
      const finished = this.#run(job, abort.signal).then((status) => {
        this.#running.delete(job.id);
        this.#emit({ id: job.id, ...status });
        this.#pump();
      });
      this.#running.set(job.id, { abort, finished });
    }
  }

  async #run({ id, path, options }: JobRequest, signal: AbortSignal): Promise<JobStatus> {
    this.#emit({ id, state: "running", progress: 0 });
    let last = 0;
    const onProgress = (progress: number) => {
      if (Date.now() - last < PROGRESS_INTERVAL_MS) return;
      last = Date.now();
      this.#emit({ id, state: "running", progress });
    };
    try {
      return { state: "done", ...(await slice(path, options, { signal, onProgress })) };
    } catch (e) {
      const { code, message } = toSliceError(e);
      return code === "cancelled" ? { state: "cancelled" } : { state: "failed", code, detail: message };
    }
  }
}

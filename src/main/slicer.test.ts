import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { promisify } from "node:util";
import type { JobEvent, SliceOptions } from "../shared/types.ts";
import { probe, setFfmpegPath } from "./ffmpeg.ts";
import { JobQueue } from "./jobs.ts";
import { type Output, slice } from "./slicer.ts";

// 產生測試素材用 PATH 中的 ffmpeg；FFMPEG_UNDER_TEST 可指定實際隨附的版本來切分
if (process.env.FFMPEG_UNDER_TEST) setFfmpegPath(process.env.FFMPEG_UNDER_TEST);

const exec = promisify(execFile);
const ffmpeg = (args: string, ...rest: string[]) => exec("ffmpeg", ["-v", "error", "-y", ...args.split(" "), ...rest]);

let dir: string;
before(async () => void (dir = await mkdtemp(join(tmpdir(), "slicer-test-"))));
after(() => rm(dir, { recursive: true, force: true }));

const options = (name: string, patch: Partial<SliceOptions> = {}): SliceOptions => ({
  outputRoot: join(dir, `out-${name}`),
  maxBytes: 200e6,
  maxWords: 500_000,
  audioOnly: false,
  ...patch,
});
const run = (src: string, o: SliceOptions, signal = new AbortController().signal) =>
  slice(src, o, { signal, onProgress: () => {} });
const list = async (d: string) => (await readdir(d)).map((f) => join(d, f));

async function assertParts(out: Output, maxBytes: number, minSeconds: number) {
  const files = await list(out.dir);
  assert.equal(files.length, out.parts);
  assert.ok(out.parts > 1);
  let total = 0;
  for (const f of files) {
    assert.ok((await stat(f)).size <= maxBytes, `${f} 超過上限`);
    total += (await probe(f)).duration ?? 0;
  }
  assert.ok(total >= minSeconds, `總長 ${total} 秒，應至少 ${minSeconds} 秒`);
}

async function assertNoOutput(root: string) {
  for (const day of await list(root)) assert.deepEqual(await readdir(day), []);
}

describe("slice", { concurrency: 4 }, () => {
  test("未超過上限時原封不動複製，且不覆蓋既有結果", async () => {
    const src = join(dir, "a.txt");
    await writeFile(src, "\ufeffhi\r\n");
    const first = await run(src, options("copy"));
    const second = await run(src, options("copy"));
    assert.deepEqual(await readFile(join(first.dir, "a.txt")), await readFile(src));
    assert.equal(basename(second.dir), "a (2)");
  });

  test("文字切分保留完整內容", async () => {
    const src = join(dir, "long.md");
    const text = "第一句。第二句很長\r\n\r\n".repeat(500);
    await writeFile(src, text);
    const out = await run(src, options("text", { maxWords: 1000 }));
    let joined = "";
    for (let i = 1; i <= out.parts; i++) joined += await readFile(join(out.dir, `long, part${i}.md`), "utf8");
    assert.equal(joined, text);
  });

  test("拒絕非 UTF-8 文字", async () => {
    const src = join(dir, "big5.txt");
    await writeFile(src, Buffer.from([0xa4, 0xa4, 0xa4, 0xe5]));
    await assert.rejects(run(src, options("big5")), { code: "notUtf8" });
  });

  for (const ext of ["mp3", "wav", "m4a", "flac", "ogg", "opus", "aac", "wma"]) {
    test(`${ext} 每份不超過上限且涵蓋全長`, async () => {
      const src = join(dir, `會議 錄音.${ext}`);
      await ffmpeg("-f lavfi -i anoisesrc=d=30:r=48000:a=0.3 -ac 1", src);
      const maxBytes = Math.floor((await stat(src)).size * 0.4);
      await assertParts(await run(src, options(ext, { maxBytes })), maxBytes, 29.5);
    });
  }

  // 前半靜態、後半雜訊，平均位元率會低估後半大小
  for (const ext of ["mp4", "mkv", "mov", "avi", "webm"]) {
    test(`${ext} 變動位元率影片每份不超過上限`, async () => {
      const src = join(dir, `v.${ext}`);
      const codec = ext === "webm" ? "-c:v libvpx -deadline realtime -c:a libopus" : "-c:v mpeg4 -q:v 5 -c:a aac";
      await ffmpeg(
        `-f lavfi -i color=c=black:s=160x120:d=15,noise=alls=100:allf=t:enable='gt(t\\,8)' -f lavfi -i sine=d=15 -g 12 ${codec}`,
        src,
      );
      const maxBytes = Math.floor((await stat(src)).size * 0.4);
      await assertParts(await run(src, options(ext, { maxBytes })), maxBytes, 14.9);
    });
  }

  test("取出的音軌與原始音軌逐位元相同", async () => {
    const src = join(dir, "track.mp4");
    await ffmpeg("-f lavfi -i testsrc=s=160x120:d=10 -f lavfi -i sine=d=10 -c:v mpeg4 -c:a aac", src);
    const hash = async (f: string) =>
      (await exec("ffmpeg", ["-v", "error", "-i", f, "-map", "0:a:0", "-c", "copy", "-f", "streamhash", "-"])).stdout;

    const whole = await run(src, options("track", { audioOnly: true }));
    assert.equal(await hash(join(whole.dir, "track.m4a")), await hash(src));

    const split = await run(src, options("track", { audioOnly: true, maxBytes: 40_000 }));
    await assertParts(split, 40_000, 9.9);
  });

  test("損毀的檔案回報錯誤且不留下輸出", async () => {
    const src = join(dir, "broken.mp3");
    await writeFile(src, Buffer.alloc(5000));
    const o = options("broken", { maxBytes: 1000 });
    await assert.rejects(run(src, o), { name: "SliceError" });
    await assertNoOutput(o.outputRoot);
  });

  test("佇列可取消執行中與等待中的任務，且不留下輸出", async () => {
    const src = join(dir, "cancel.wav");
    await ffmpeg("-f lavfi -i sine=d=600:r=48000", src);
    const o = options("cancel", { maxBytes: 1e6 });
    const events: JobEvent[] = [];
    await new Promise<void>((resolve) => {
      const queue = new JobQueue((e) => {
        events.push(e);
        if (e.id === "1" && e.state === "running" && e.progress > 0) queue.cancel("1");
        if (e.id === "1" && e.state !== "running") resolve();
      });
      queue.start([{ id: "1", path: src, options: o }, { id: "2", path: src, options: o }], 1);
      queue.cancel("2");
    });
    const last = (id: string) => events.findLast((e) => e.id === id)?.state;
    assert.equal(last("1"), "cancelled");
    assert.equal(last("2"), "cancelled");
    await assertNoOutput(o.outputRoot);
  });
});

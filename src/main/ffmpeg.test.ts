import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInfo } from "./ffmpeg.ts";

test("解析 ffmpeg -i 的輸出", () => {
  const log = `Input #0, mov, from 'a.mp4':
  Metadata:
    title           : Duration: 09:09:09
  Duration: 01:02:03.50, start: 0.000000, bitrate: 1 kb/s
  Stream #0:0[0x1](und): Video: h264 (High)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz
  Stream #0:2: Audio: mp3, 48000 Hz`;
  assert.deepEqual(parseInfo(log), { duration: 3723.5, audioCodec: "aac" });
  assert.deepEqual(parseInfo("  Duration: N/A, bitrate: N/A"), { duration: null, audioCodec: null });
});

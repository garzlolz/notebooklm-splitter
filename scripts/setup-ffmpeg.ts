// 準備隨 App 附帶的 FFmpeg，存放於 vendor/。
// 用法：npm run ffmpeg              Windows 下載 LGPL 版；macOS 從原始碼編譯精簡版
//       npm run ffmpeg -- <路徑>    改用本機既有的 ffmpeg
// macOS 可用環境變數 FFMPEG_ARCH（arm64 或 x64）指定目標架構，預設與本機相同
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const WINDOWS_RELEASE = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest";
const WINDOWS_ZIP = "ffmpeg-n8.1-latest-win64-lgpl-8.1.zip";
const SOURCE_TAG = "n8.1.4";

const run = (cmd: string, args: string[], cwd?: string) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

async function download(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fetchWindows(work: string) {
  const [zip, sums] = await Promise.all([
    download(`${WINDOWS_RELEASE}/${WINDOWS_ZIP}`),
    download(`${WINDOWS_RELEASE}/checksums.sha256`),
  ]);
  const expected = sums.toString().split("\n").map((l) => l.trim().split(/\s+/)).find(([, name]) => name === WINDOWS_ZIP)?.[0];
  const actual = createHash("sha256").update(zip).digest("hex");
  if (actual !== expected) throw new Error(`SHA-256 不符：預期 ${expected}，實際 ${actual}`);

  const archive = join(work, "ffmpeg.zip");
  writeFileSync(archive, zip);
  // 系統內建的 bsdtar 可解 zip；Git Bash 的 GNU tar 不行
  run(join(process.env.SystemRoot!, "System32", "tar.exe"), ["-xf", archive, "-C", work, "--strip-components=2", "*/bin/ffmpeg.exe"]);
  return join(work, "ffmpeg.exe");
}

function buildMac(work: string) {
  const src = join(work, "ffmpeg");
  run("git", ["clone", "--depth=1", "--branch", SOURCE_TAG, "https://github.com/FFmpeg/FFmpeg.git", src]);
  const arch = (process.env.FFMPEG_ARCH ?? process.arch) === "x64" ? "x86_64" : "arm64";
  // 只做 stream copy，不需要編碼器、濾鏡與外部函式庫
  run("./configure", [
    "--disable-autodetect", "--disable-doc", "--disable-debug", "--disable-network", "--disable-x86asm",
    "--disable-ffplay", "--disable-ffprobe", "--disable-encoders", "--disable-indevs", "--disable-outdevs",
    "--enable-zlib", "--enable-cross-compile", "--target-os=darwin", `--arch=${arch}`, `--cc=clang -arch ${arch}`,
  ], src);
  run("make", [`-j${availableParallelism()}`], src);
  return join(src, "ffmpeg");
}

const vendor = join(import.meta.dirname, "..", "vendor");
const target = join(vendor, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
const work = mkdtempSync(join(tmpdir(), "source-slicer-"));

try {
  const local = process.argv[2];
  let binary: string;
  if (local) binary = resolve(local);
  else if (process.platform === "win32") binary = await fetchWindows(work);
  else if (process.platform === "darwin") binary = buildMac(work);
  else throw new Error("此平台請以參數指定 ffmpeg 路徑");

  mkdirSync(vendor, { recursive: true });
  copyFileSync(binary, target);
  chmodSync(target, 0o755);
  console.log(`${target} (${(statSync(target).size / 1e6).toFixed(0)} MB)`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

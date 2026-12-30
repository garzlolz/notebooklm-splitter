# SourceSlicer

English | [繁體中文](README.zh-TW.md)

Split oversized files into parts that fit [Gemini Notebook](https://notebook.google.com/) (formerly NotebookLM) source limits. SourceSlicer is a desktop app for Windows and macOS. It runs entirely on your computer, needs no server, and never uploads your files.

> This project is not affiliated with Google. Gemini Notebook is a Google product.

## Features

- Drop in files or folders and see how many parts to expect before you start
- Splits audio and video with FFmpeg stream copy, **without re-encoding**, and checks that every part is actually within the limit
- Splits text at paragraph and sentence breaks where possible, keeping all of the content
- Can extract only the audio from a video by copying its AAC track to m4a, also without re-encoding
- Cancel, retry, see why a file failed, and choose how many files to process at once
- Adjustable limits and output folder, light and dark themes, and an interface in English and Traditional Chinese

## Split limits

| Type | Default limit |
|------|---------------|
| Size per part | 200 MB |
| Words per part | 500,000 |

These follow [Google's help page](https://support.google.com/gemininotebook/answer/16215270?hl=en) (checked 2026-12-30), which allows up to 500,000 words or 200 MB per source. Where the page gives no detail, SourceSlicer takes the cautious reading:

- Each Chinese, Japanese or Korean character counts as one word; other languages are counted by word
- 1 MB is 1,000,000 bytes

## Supported formats

| Category | Extensions |
|----------|------------|
| Audio | mp3, wav, m4a, aac, ogg, wma, opus, flac※ |
| Video | mp4, avi, mkv※, mov※, webm※ |
| Text | txt, md (UTF-8 only) |

※ Can be split, but isn't on Gemini Notebook's list of upload formats, so the parts may be rejected.

### Limitations

- "Extract audio only" supports AAC tracks only. Videos with Opus or Vorbis audio, such as WebM, report an error, but the video itself can still be split
- Video can only be cut at keyframes, so neighboring parts may overlap briefly
- Text files that aren't UTF-8 report an error; convert them first

## Output

Parts are saved to `SourceSlicer` in your Documents folder by default. You can change this at the bottom of the window.

```
SourceSlicer/
└── 2026-12-28/
    ├── Lecture/
    │   ├── Lecture, part1.mp4
    │   └── Lecture, part2.mp4
    └── Meeting notes/
        └── Meeting notes.txt        within limits, copied as is
```

If a folder with the same name exists, `Lecture (2)` is used instead. Existing files are never overwritten.

## Installation

Download the installer for your platform from [Releases](../../releases). FFmpeg is included.

| Platform | File name ends with |
|----------|---------------------|
| Windows (x64) | `win-x64.exe` |
| macOS (Apple Silicon) | `mac-arm64.dmg` |
| macOS (Intel) | `mac-x64.dmg` |

The installers aren't signed with a paid certificate, so your system shows a warning the first time you open the app:

- **Windows**: in the SmartScreen window, choose **More info** → **Run anyway**
- **macOS**: go to **System Settings** → **Privacy & Security** and choose **Open Anyway**

## Changes from the previous version

SourceSlicer replaces an earlier Python app, "NotebookLM 檔案切分工具" (NotebookLM file splitter). The main changes are:

- Audio extraction copies the AAC track instead of re-encoding it at 128 kbps
- The text limit counts words instead of characters, so English files need far fewer parts
- Splitting the same file again creates a new folder instead of overwriting earlier results
- Added cancel, retry, custom limits, a custom output folder, and macOS support

## Development

Requires Node.js 22.18 or later.

```bash
git clone https://github.com/garzlolz/source-slicer.git
cd source-slicer
npm install
npm run ffmpeg     # Prepare FFmpeg; on macOS this builds from source and needs Xcode Command Line Tools
npm run dev        # Development mode
npm run typecheck  # Type check
npm test           # Tests; needs a full ffmpeg build on PATH
npm run package    # Package into release/
```

To use an FFmpeg you already have: `npm run ffmpeg -- /path/to/ffmpeg`.

To package the Intel version on Apple Silicon:

```bash
FFMPEG_ARCH=x64 npm run ffmpeg
npm run package -- --x64
```

Pushing a `v*` tag makes GitHub Actions run the tests, build installers for all three platforms, and create a draft release.

## License

MIT License. The interface fonts, Chakra Petch and Share Tech Mono, are licensed under OFL-1.1. FFmpeg is bundled as a separate executable under the LGPL; its source is available at [ffmpeg.org](https://ffmpeg.org/).

export interface Range {
  start: number;
  end: number;
}

const SENTENCE_ENDINGS = new Set("。！？.!?\n");
/** 往回尋找句尾的範圍（字元數）。 */
const SENTENCE_WINDOW = 2000;

/** 中日韓文字沒有空白分詞，逐字計為 1。 */
function isCjk(c: number) {
  return (
    (c >= 0x4e00 && c <= 0x9fff) ||
    (c >= 0x3040 && c <= 0x312f) || // 平假名、片假名、注音
    (c >= 0x3400 && c <= 0x4dbf) ||
    (c >= 0xac00 && c <= 0xd7af) || // Hangul
    (c >= 0x1100 && c <= 0x11ff) || // Hangul Jamo
    (c >= 0xf900 && c <= 0xfaff) ||
    (c >= 0x20000 && c <= 0x3ffff)
  );
}

function isSpace(c: number) {
  return (
    c === 0x20 || (c >= 0x09 && c <= 0x0d) || c === 0x3000 || c === 0xa0 || c === 0x85 || c === 0x1680 ||
    (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f
  );
}

const utf8Length = (c: number) => (c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4);

/**
 * 自 `start` 起累計字數與位元組數，停在首個超出上限的字元。
 * CJK 每字計 1，其餘連續非空白字元合計 1。
 */
function measure(text: string, start: number, maxWords: number, maxBytes: number) {
  let words = 0;
  let bytes = 0;
  let inWord = false;
  let i = start;
  while (i < text.length) {
    const c = text.codePointAt(i)!;
    const cjk = isCjk(c);
    const space = isSpace(c);
    const nextWords = cjk || (!space && !inWord) ? words + 1 : words;
    const nextBytes = bytes + utf8Length(c);
    // i > start 確保每段至少一個字元，迴圈必定前進
    if (i > start && (nextWords > maxWords || nextBytes > maxBytes)) break;
    words = nextWords;
    bytes = nextBytes;
    inWord = !cjk && !space;
    i += c > 0xffff ? 2 : 1;
  }
  return { words, end: i };
}

export function countWords(text: string) {
  return measure(text, 0, Infinity, Infinity).words;
}

/** 回傳連續且完整覆蓋 `text` 的區段，每段皆不超過兩項上限。 */
export function splitRanges(text: string, maxWords: number, maxBytes: number): Range[] {
  const ranges: Range[] = [];
  let start = 0;
  while (start < text.length) {
    const limit = measure(text, start, maxWords, maxBytes).end;
    const end = limit === text.length ? limit : start + breakPoint(text.slice(start, limit));
    ranges.push({ start, end });
    start = end;
  }
  return ranges;
}

/** 在 `chunk` 尾端尋找自然斷點：段落、句尾、換行，都沒有才硬切。 */
function breakPoint(chunk: string) {
  const paragraph = Math.max(
    ...["\n\n", "\r\n\r\n"].map((p) => {
      const i = chunk.lastIndexOf(p);
      return i < 0 ? 0 : i + p.length;
    }),
  );
  if (paragraph > chunk.length / 2) return paragraph;

  const floor = Math.max(0, chunk.length - SENTENCE_WINDOW);
  for (let i = chunk.length - 1; i >= floor; i--) {
    if (SENTENCE_ENDINGS.has(chunk[i])) return i + 1;
  }

  const newline = chunk.lastIndexOf("\n");
  return newline > chunk.length * 0.3 ? newline + 1 : chunk.length;
}

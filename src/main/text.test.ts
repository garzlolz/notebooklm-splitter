import assert from "node:assert/strict";
import { test } from "node:test";
import { countWords, splitRanges } from "./text.ts";

function split(text: string, maxWords: number, maxBytes = 1e9) {
  const parts = splitRanges(text, maxWords, maxBytes).map((r) => text.slice(r.start, r.end));
  assert.equal(parts.join(""), text, "內容必須完整保留");
  for (const p of parts) {
    assert.ok(p.length > 0);
    assert.ok(countWords(p) <= maxWords);
    assert.ok(Buffer.byteLength(p) <= maxBytes);
    assert.ok(p.isWellFormed(), "不可切斷 surrogate pair");
  }
  return parts;
}

test("混合語言的字數", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("hello  big\nworld"), 3);
  assert.equal(countWords("使用 NotebookLM 切分"), 5);
  assert.equal(countWords("用AI做"), 3);
  assert.equal(countWords("𠮷野家"), 3);
});

test("剛好等於上限時不切分", () => {
  assert.equal(split("字".repeat(100), 100).length, 1);
  assert.equal(split("字".repeat(101), 100).length, 2);
});

test("優先在段落切分，其次句尾", () => {
  const block = "字".repeat(80);
  assert.equal(split(`${block}\n\n${block}`, 100)[0], `${block}\n\n`);
  assert.equal(split(`${block}\r\n\r\n${block}`, 100)[0], `${block}\r\n\r\n`);
  assert.equal(split(`${block}。${block}`, 100)[0], `${block}。`);
});

// 舊版以整份檔案的位置判斷段落，後段沒有空行時切分點會倒退而陷入無窮迴圈
test("僅前段有空行時仍會結束", () => {
  split(`${"字".repeat(50)}\n\n`.repeat(3) + "字".repeat(1000), 100);
});

test("位元組上限不切斷字元", () => {
  split("漢".repeat(100), 1000, 10);
  split("𠮷".repeat(100), 1000, 10);
  split("x".repeat(1000), 1000, 64);
});

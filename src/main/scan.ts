import { readdir, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import type { ScanResult } from "../shared/types.ts";
import { kindOf, readText } from "./slicer.ts";
import { countWords } from "./text.ts";

/** 展開資料夾並讀取各檔案的大小與字數。 */
export async function scan(paths: string[]): Promise<ScanResult> {
  const result: ScanResult = { files: [], skipped: [] };
  const seen = new Set<string>();

  async function visit(path: string) {
    if (seen.has(path)) return;
    seen.add(path);
    const name = basename(path);
    try {
      const info = await stat(path);
      if (info.isDirectory()) {
        const entries = await readdir(path, { withFileTypes: true });
        // 不跟隨資料夾內的符號連結，避免循環
        for (const e of entries) if (!e.isSymbolicLink()) await visit(join(path, e.name));
        return;
      }
      const kind = kindOf(path);
      if (!kind) {
        result.skipped.push(name);
        return;
      }
      const words = kind === "text" ? await readText(path).then(countWords, () => null) : null;
      result.files.push({ path, name, size: info.size, kind, words });
    } catch {
      result.skipped.push(name);
    }
  }

  for (const p of paths) await visit(p);
  return result;
}

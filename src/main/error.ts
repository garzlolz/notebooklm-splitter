import type { ErrorCode } from "../shared/types.ts";

/** `code` 供介面翻譯，`message` 為原始技術訊息。 */
export class SliceError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, detail = "") {
    super(detail);
    this.name = "SliceError";
    this.code = code;
  }
}

export function toSliceError(e: unknown): SliceError {
  if (e instanceof SliceError) return e;
  return new SliceError("io", e instanceof Error ? e.message : String(e));
}

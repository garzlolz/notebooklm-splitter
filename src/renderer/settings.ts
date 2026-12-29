import type { Theme } from "../shared/types.ts";

export type Lang = "zh" | "en";

export interface Settings {
  outputRoot: string | null;
  maxMb: number;
  maxWords: number;
  parallel: number;
  theme: Theme;
  lang: Lang;
}

/** NotebookLM 單一來源上限：200 MB 或 500,000 words。 */
export const NOTEBOOKLM_LIMITS = { maxMb: 200, maxWords: 500_000 };

/** 官方未說明 MB 的進位方式，採較小的十進位以確保不超標。 */
export const BYTES_PER_MB = 1_000_000;

const KEY = "settings";

const defaults: Settings = {
  outputRoot: null,
  ...NOTEBOOKLM_LIMITS,
  parallel: 2,
  theme: "system",
  lang: navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en",
};

export function loadSettings(): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

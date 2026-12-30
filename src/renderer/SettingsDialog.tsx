import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Messages } from "./i18n.ts";
import type { Theme } from "../shared/types.ts";
import { type Lang, NOTEBOOKLM_LIMITS, type Settings } from "./settings.ts";

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-6 py-2">
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** 編輯途中允許空值，離開欄位時才還原為有效數字。 */
function NumberField({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      type="number"
      className="field w-32 shrink-0 text-right tabular-nums"
      value={text}
      min={min}
      max={max}
      onChange={(e) => {
        setText(e.target.value);
        const n = e.target.valueAsNumber;
        if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

interface Props {
  open: boolean;
  settings: Settings;
  t: Messages;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
}

export function SettingsDialog({ open, settings, t, onChange, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);

  const isDefault = settings.maxMb === NOTEBOOKLM_LIMITS.maxMb && settings.maxWords === NOTEBOOKLM_LIMITS.maxWords;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto w-[30rem] max-w-[calc(100vw-2rem)] bg-transparent text-ink backdrop:bg-[#06070f]/75"
      aria-labelledby="settings-title"
    >
      <div className="cut p-6 [--cut:20px] [--edge:var(--accent)]">
        <header className="flex items-center justify-between">
          <h2 id="settings-title" className="text-xl font-bold tracking-wide">{t.settings}</h2>
          <button className="icon-btn" aria-label={t.close} onClick={onClose}>
            <X className="size-4" />
          </button>
        </header>

        <section className="mt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-hot">{t.limits}</h3>
            <button className="text-xs font-semibold text-accent disabled:invisible" disabled={isDefault} onClick={() => onChange(NOTEBOOKLM_LIMITS)}>
              {t.reset}
            </button>
          </div>
          <Row label={t.maxMb}>
            <NumberField value={settings.maxMb} min={1} max={100_000} onChange={(maxMb) => onChange({ maxMb })} />
          </Row>
          <Row label={t.maxWords} hint={t.wordsHint}>
            <NumberField value={settings.maxWords} min={100} max={100_000_000} onChange={(maxWords) => onChange({ maxWords })} />
          </Row>
        </section>

        <section className="mt-3 border-t border-line pt-3">
          <Row label={t.parallel}>
            <NumberField value={settings.parallel} min={1} max={8} onChange={(parallel) => onChange({ parallel })} />
          </Row>
          <Row label={t.theme}>
            <select className="field w-32 shrink-0" value={settings.theme} onChange={(e) => onChange({ theme: e.target.value as Theme })}>
              {(["system", "light", "dark"] as const).map((v) => <option key={v} value={v}>{t.themes[v]}</option>)}
            </select>
          </Row>
          <Row label={t.language}>
            <select className="field w-32 shrink-0" value={settings.lang} onChange={(e) => onChange({ lang: e.target.value as Lang })}>
              <option value="zh">繁體中文</option>
              <option value="en">English</option>
            </select>
          </Row>
        </section>
      </div>
    </dialog>
  );
}

import { FolderOpen, Plus, Settings2, X } from "lucide-react";
import { type DragEvent, useEffect, useReducer, useState } from "react";
import { FileRow } from "./FileRow.tsx";
import { messages } from "./i18n.ts";
import { type Item, reducer } from "./items.ts";
import { BYTES_PER_MB, loadSettings, saveSettings, type Settings } from "./settings.ts";
import { SettingsDialog } from "./SettingsDialog.tsx";

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [fallbackOutput, setFallbackOutput] = useState("");
  const [items, dispatch] = useReducer(reducer, []);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const t = messages[settings.lang];
  const outputRoot = settings.outputRoot ?? fallbackOutput;
  const ready = items.filter((i) => i.status.state === "ready");
  const hasDone = items.some((i) => i.status.state === "done");

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  // 主行程會同步標題列與 prefers-color-scheme
  useEffect(() => void window.api.setTheme(settings.theme), [settings.theme]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    document.documentElement.lang = settings.lang === "zh" ? "zh-Hant-TW" : "en";
  }, [settings.lang]);
  useEffect(() => void window.api.defaultOutput().then(setFallbackOutput), []);

  useEffect(() => window.api.onJob((event) => dispatch({ type: "event", event })), []);

  async function addPaths(paths: string[]) {
    if (!paths.length) return;
    const { files, skipped } = await window.api.scan(paths);
    dispatch({ type: "add", files });
    setNotice(skipped.length ? t.skipped(skipped) : null);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void addPaths(Array.from(e.dataTransfer.files, window.api.pathForFile).filter(Boolean));
  }

  const unprobed = items.find((i) => i.kind === "video" && i.audioCodec === undefined);
  useEffect(() => {
    if (!unprobed) return;
    // 偵測失敗時視為沒有可取出的音軌，切分時會再回報實際錯誤
    void window.api
      .audioCodec(unprobed.path)
      .catch(() => null)
      .then((codec) => dispatch({ type: "patch", id: unprobed.id, patch: { audioCodec: codec } }));
  }, [unprobed?.id]);

  async function chooseOutput() {
    const dir = await window.api.pickFolder(outputRoot);
    if (dir) update({ outputRoot: dir });
  }

  async function run(targets: Item[]) {
    dispatch({ type: "queue", ids: targets.map((i) => i.id) });
    const jobs = targets.map(({ id, path, audioOnly }) => ({
      id,
      path,
      options: { outputRoot, maxBytes: settings.maxMb * BYTES_PER_MB, maxWords: settings.maxWords, audioOnly },
    }));
    await window.api.startJobs(jobs, settings.parallel);
  }

  async function openFolder(dir: string) {
    if (!(await window.api.openFolder(dir))) setNotice(t.openFailed);
  }

  return (
    <div
      className="flex h-full flex-col"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        // 移入子元素也會觸發，只在離開視窗時還原
        if (!e.relatedTarget) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <header className="flex items-center justify-between px-6 pt-5 pb-4">
        <h1 className="glitch text-2xl font-bold tracking-wider uppercase">SourceSlicer</h1>
        <button className="icon-btn" title={t.settings} aria-label={t.settings} onClick={() => setSettingsOpen(true)}>
          <Settings2 className="size-[18px]" />
        </button>
      </header>

      <main className="flex min-h-0 flex-1 flex-col px-6">
        <section
          data-dragging={dragging}
          className={`cut grid-zone flex shrink-0 items-center ${items.length ? "justify-between gap-4 px-6 py-5" : "flex-1 flex-col justify-center gap-5 p-8 text-center"}`}
        >
          <div>
            <p className={items.length ? "font-semibold" : "glitch text-3xl font-bold tracking-wide"}>
              {dragging ? t.dropActive : t.dropTitle}
            </p>
            <p className="mt-1 font-mono text-[#a8bfe6]">{t.dropHint}</p>
          </div>
          <button
            className="cut btn btn-volt"
            onClick={() => void window.api.pickFiles().then(addPaths)}
          >
            <Plus className="size-4" aria-hidden />
            {t.browse}
          </button>
        </section>

        {notice && (
          <div role="alert" className="mt-3 flex items-center justify-between gap-3 border-l-2 border-warn bg-panel py-1 pr-1 pl-3 text-xs text-warn">
            {notice}
            <button className="icon-btn" aria-label={t.close} onClick={() => setNotice(null)}>
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {items.length === 0 ? (
          <p className="py-5 text-center text-muted">{t.empty}</p>
        ) : (
          <>
            <div className="flex h-12 shrink-0 items-center justify-between text-muted">
              <h2>{t.files(items.length)}</h2>
              {hasDone && (
                <button className="font-semibold text-accent" onClick={() => dispatch({ type: "clearDone" })}>
                  {t.clearDone}
                </button>
              )}
            </div>
            <ul className="-mr-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-3 pb-4">
              {items.map((item) => (
                <FileRow
                  key={item.id}
                  item={item}
                  settings={settings}
                  t={t}
                  onAudioOnly={(audioOnly) => dispatch({ type: "patch", id: item.id, patch: { audioOnly } })}
                  onCancel={() => void window.api.cancelJob(item.id)}
                  onRetry={() => void run([item])}
                  onRemove={() => dispatch({ type: "remove", id: item.id })}
                  onOpen={(dir) => void openFolder(dir)}
                />
              ))}
            </ul>
          </>
        )}
      </main>

      <footer className="flex items-center gap-2 border-t border-accent/50 bg-panel px-6 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">{t.output}</p>
          <p className="truncate font-mono" title={outputRoot}>{outputRoot}</p>
        </div>
        <button className="cut btn" onClick={() => void chooseOutput()}>{t.change}</button>
        {hasDone && (
          <button className="cut btn" onClick={() => void openFolder(outputRoot)}>
            <FolderOpen className="size-4" aria-hidden />
            {t.openFolder}
          </button>
        )}
        <button className="cut btn btn-volt" disabled={!ready.length || !outputRoot} onClick={() => void run(ready)}>
          {t.start(ready.length)}
        </button>
      </footer>

      <SettingsDialog open={settingsOpen} settings={settings} t={t} onChange={update} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

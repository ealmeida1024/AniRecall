import { t } from "./i18n";
// In-app updates (desktop only). Checks GitHub's latest release a few seconds after start,
// and again when Settings asks. The update is signature-checked by the Tauri updater plugin.
import { useEffect, useRef, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";
import { desktopApp } from "./shared";

type Update = Awaited<ReturnType<typeof import("@tauri-apps/plugin-updater").check>>;
type Phase =
  | { kind: "idle" }
  | { kind: "checking"; manual: boolean }
  | { kind: "latest" }
  | { kind: "available"; update: NonNullable<Update> }
  | { kind: "downloading"; done: number; total?: number }
  | { kind: "error"; message: string };

export const CHECK_UPDATES_EVENT = "anirecall:check-updates";
export const checkForUpdates = () => window.dispatchEvent(new Event(CHECK_UPDATES_EVENT));

export function UpdateBanner() {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [hidden, setHidden] = useState(false);
  const busy = useRef(false);

  async function run(manual: boolean) {
    if (!desktopApp() || busy.current) return;
    busy.current = true;
    setHidden(false);
    setPhase({ kind: "checking", manual });
    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const update = await check();
      if (update) setPhase({ kind: "available", update });
      else setPhase(manual ? { kind: "latest" } : { kind: "idle" });
    } catch (error) {
      // A silent start-up check stays quiet when offline; a manual one explains.
      setPhase(manual ? { kind: "error", message: describe(error) } : { kind: "idle" });
    } finally {
      busy.current = false;
    }
  }

  async function install(update: NonNullable<Update>) {
    let done = 0;
    setPhase({ kind: "downloading", done });
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started")
          setPhase({ kind: "downloading", done: 0, total: event.data.contentLength });
        else if (event.event === "Progress") {
          done += event.data.chunkLength;
          setPhase((p) => (p.kind === "downloading" ? { ...p, done } : p));
        }
      });
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (error) {
      setPhase({ kind: "error", message: describe(error) });
    }
  }

  useEffect(() => {
    // Dev preview: /?mock&fakeupdate shows the notice without the native updater.
    if (import.meta.env.DEV && new URLSearchParams(location.search).has("fakeupdate")) {
      setPhase({ kind: "available", update: { version: "9.9.9" } as NonNullable<Update> });
      return;
    }
    if (!desktopApp()) return;
    const timer = window.setTimeout(() => void run(false), 4000);
    const onAsk = () => void run(true);
    window.addEventListener(CHECK_UPDATES_EVENT, onAsk);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(CHECK_UPDATES_EVENT, onAsk);
    };
  }, []);

  if (hidden || phase.kind === "idle" || (phase.kind === "checking" && !phase.manual)) return null;

  const close = (
    <button type="button" className="update-close" aria-label="Dismiss" onClick={() => setHidden(true)}>
      <X size={16} />
    </button>
  );
  return (
    <aside className="update-banner" role="status" aria-live="polite">
      {phase.kind === "checking" && (
        <p><RefreshCw size={14} className="spin" aria-hidden="true" /> {t("Checking for updates…")}</p>
      )}
      {phase.kind === "latest" && (<><p>{t("AniRecall is up to date.")}</p>{close}</>)}
      {phase.kind === "error" && (<><p>Couldn't update: {phase.message}</p>{close}</>)}
      {phase.kind === "available" && (
        <>
          <p>
            <strong>AniRecall {phase.update.version}</strong> {t("is available.")}
          </p>
          <button type="button" className="primary" onClick={() => void install(phase.update)}>
            <Download size={14} aria-hidden="true" /> {t("Install and restart")}
          </button>
          <button type="button" onClick={() => setHidden(true)}>{t("Later")}</button>
        </>
      )}
      {phase.kind === "downloading" && (
        <p>
          {t("Downloading update")}
          {phase.total ? ` ${Math.round((phase.done / phase.total) * 100)}%` : "…"}
        </p>
      )}
    </aside>
  );
}

function describe(error: unknown) {
  const text = String((error as Error)?.message ?? error);
  if (/network|connect|dns|timed? ?out|offline/i.test(text)) return "no connection to GitHub. Try again later.";
  if (/signature|different key/i.test(text))
    return "this version can't install the update by itself. Download the latest installer from github.com/ealmeida1024/AniRecall/releases and run it once.";
  return text.replace(/\.$/, "") + ".";
}

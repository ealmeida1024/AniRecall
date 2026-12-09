import { t } from "./i18n";
import { lazy, Suspense } from "react";
import "@fontsource-variable/source-sans-3/wght.css";
import "@fontsource-variable/bitter/wght.css";
import "@fontsource-variable/bitter/wght-italic.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./ink.css";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig } from "motion/react";
import { Minus, X, RefreshCw } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { type MediaKind, mangaThemes, type MangaTheme } from "./core";
import { desktopApp, modes } from "./shared";
import { UpdateBanner } from "./updates";
import { ShortcutsHelp } from "./shortcuts";
import { WhatsNew } from "./whatsNew";
import { useAppState } from "./useAppState";
import { Home } from "./pages/Home";
import { ReviewBoard, DiscoveryTools } from "./pages/Discovery";
import { RatingReview, RatingConfirm } from "./pages/Ratings";
import { PendingSync } from "./pages/Sync";
const Achievements = lazy(() => import("./pages/Achievements").then((m) => ({ default: m.Achievements })));
const Statistics = lazy(() => import("./pages/Statistics").then((m) => ({ default: m.Statistics })));
const Describe = lazy(() => import("./pages/Describe").then((m) => ({ default: m.Describe })));
const Recap = lazy(() => import("./pages/Recap").then((m) => ({ default: m.Recap })));
import { Accounts } from "./pages/Accounts";
import { SettingsPanel, SettingsDanger } from "./pages/Settings";
import { BlacklistDialog, ChooseMediaDialog, ReviewHistoryDialog, DetailsDialog, ResetDialog, ConfirmDialog } from "./pages/Dialogs";

function App() {
  const ctx = useAppState();
  const { local, kind, manga, state, animate, page, windowPreset, contentArea, starting, ready, busy, err, notice, count, detailsOpen, historyOpen, setHistoryOpen, ratingConfirm, chooseMediaFor, rewound, blacklistTarget, confirm, update, task, previous, go, selectMediaKind, refreshButton, canDiscover, showReviewHistory, previousButton, feature, theme, themeChoice, inlineReviewBar, navigation, heading } = ctx;

  return (
    <MotionConfig reducedMotion={local.motion ? "user" : "always"}>
      <div
        className="shell manga-shell"
        data-theme={theme}
        data-starting={starting}
        data-window-layout={windowPreset}
      >
        <header className="top-bar" data-tauri-drag-region>
          <button
            className="brand"
            onClick={() => go("home")}
            aria-label={t("AniRecall home")}
            disabled={!!busy}
          >
            <img width="30" height="30" src="/brand/mark.svg" alt="" />
            <span>AniRecall</span>
          </button>
          {navigation(false)}
          {desktopApp() && (
            <div className="caption-drag" data-tauri-drag-region />
          )}
          <label className="theme-menu">
            <span>{t("Theme")}</span>
            <select
              aria-label={t("Theme")}
              value={themeChoice}
              disabled={!!busy}
              onChange={(event) => {
                const theme = event.target.value as MangaTheme | "system";
                void task("", () => update({ ...state.current, theme }));
              }}
            >
              <option value="system">{t("Match system")}</option>
              {Object.entries(mangaThemes).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {desktopApp() && (
            <>
              <div
                className="window-controls"
                role="group"
                aria-label={t("Window controls")}
              >
                <button
                  className="window-control"
                  type="button"
                  title={t("Minimize window")}
                  aria-label={t("Minimize window")}
                  onClick={() => void getCurrentWindow().minimize()}
                >
                  <Minus size={16} />
                </button>
                <button
                  className="window-control window-close"
                  type="button"
                  title={t("Close AniRecall")}
                  aria-label={t("Close AniRecall")}
                  onClick={() => void getCurrentWindow().close()}
                >
                  <X size={17} />
                </button>
              </div>
            </>
          )}
        </header>
        {starting && (
          <section className="startup" aria-label={t("Starting AniRecall")}>
            <div className="startup-card">
              <img src="/brand/mark.svg" width="36" height="36" alt="" />
              <h1>AniRecall</h1>
              <p role="status">
                {count
                  ? "Refreshing your library · " + count + " loaded"
                  : "Opening your library…"}
              </p>
              <div
                className="startup-progress"
                role="progressbar"
                aria-label={t("Loading library")}
              >
                <span />
              </div>
            </div>
          </section>
        )}
        <UpdateBanner />
        <ShortcutsHelp />
        <WhatsNew starting={starting} hasLibrary={!!local.account} />
        <main hidden={starting} ref={contentArea} data-page={page}>
          <header>
            <h1>
              {t(manga && page === "season" ? "Release Explorer" : heading[1])}
            </h1>
            <div className="header-tools" hidden={page === "settings" || (page === "home" && !ready)}>
              {(modes.includes(page) ||
                page === "ratings" ||
                page === "sync" ||
                page === "stats" ||
                page === "recap") && (
                <select
                  className="library-switch"
                  aria-label={t("Library type")}
                  value={kind}
                  disabled={!!busy}
                  onChange={(event) =>
                    selectMediaKind(event.target.value as MediaKind, page)
                  }
                >
                  <option value="ANIME">{t("Anime")}</option>
                  <option value="MANGA">{t("Manga")}</option>
                </select>
              )}
              {showReviewHistory && !inlineReviewBar && previousButton}
              {showReviewHistory && (
                <button
                  disabled={!previous || !!busy}
                  onClick={() => setHistoryOpen(true)}
                >
                  {t("Review history")}
                </button>
              )}
              {refreshButton}
            </div>
          </header>
          <div aria-live="polite">
            {busy && busy !== "Saving review" && (
              <p className="message">
                <RefreshCw className="spin" size={16} />
                {t(busy)}
                {busy === "AniList"
                  ? " · " + count + " " + "entries imported"
                  : ""}
              </p>
            )}
            {notice && !inlineReviewBar && (
              <motion.p
                initial={animate ? { opacity: 0, y: -5 } : false}
                animate={{ opacity: 1, y: 0 }}
                className="message success"
              >
                {t(notice)}
              </motion.p>
            )}
          </div>
          {err && (
            <div className="message error" role="alert">
              <p>{t(err.replace(/^Error: /, ""))}</p>
              <button
                type="button"
                onClick={() =>
                  void navigator.clipboard.writeText(
                    [
                      "AniRecall " + __APP_VERSION__,
                      "Page: " + page,
                      "Platform: " + navigator.userAgent,
                      "Time: " + new Date().toISOString(),
                      "Error: " + err,
                    ].join("\n"),
                  )
                }
              >
                {t("Copy error details")}
              </button>
              <a
                href="https://github.com/ealmeida1024/AniRecall/issues/new?template=bug.yml"
                target="_blank"
                rel="noreferrer"
              >
                {t("Report it on GitHub")}
              </a>
            </div>
          )}
          {page === "home" && <Home ctx={ctx} />}
          {modes.includes(page) && !canDiscover && (
            <section className="panel">
              <h2>{t("Your list is not ready")}</h2>
              <p>{t("Connect or import a library before reviewing titles.")}</p>
              {refreshButton}
            </section>
          )}
          {canDiscover && modes.includes(page) && <ReviewBoard ctx={ctx} />}
          {canDiscover && modes.includes(page) && <DiscoveryTools ctx={ctx} />}
          {page === "ratings" && <RatingReview ctx={ctx} />}
          {ratingConfirm && <RatingConfirm ctx={ctx} />}
          {page === "sync" && <PendingSync ctx={ctx} />}
          {page === "achieve" && <Suspense fallback={null}><Achievements ctx={ctx} /></Suspense>}
          {page === "stats" && <Suspense fallback={null}><Statistics ctx={ctx} /></Suspense>}
          {page === "recap" && <Suspense fallback={null}><Recap ctx={ctx} /></Suspense>}
          {page === "describe" && <Suspense fallback={null}><Describe ctx={ctx} /></Suspense>}
          {page === "accounts" && <Accounts ctx={ctx} />}
          {page === "settings" && <SettingsPanel ctx={ctx} />}
          {page === "settings" && <SettingsDanger ctx={ctx} />}
          {blacklistTarget && <BlacklistDialog ctx={ctx} />}
          {rewound &&
            ["grid", "franchise", "season"].includes(page) &&
            rewound.mode === page &&
            feature(rewound.media)}
          {chooseMediaFor && <ChooseMediaDialog ctx={ctx} />}
          {showReviewHistory && historyOpen && <ReviewHistoryDialog ctx={ctx} />}
          {detailsOpen && <DetailsDialog ctx={ctx} />}
          {confirm === "reset" && <ResetDialog ctx={ctx} />}
          {confirm !== undefined && confirm !== "reset" && <ConfirmDialog ctx={ctx} />}
        </main>
        {!starting && navigation(true)}
      </div>
    </MotionConfig>
  );
}


const mount = () => createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.DEV && new URLSearchParams(location.search).has("mock"))
  void import("./dev-mock").then((m) => (m.installMock(), mount()));
else mount();
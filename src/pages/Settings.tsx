import { t, languages, detectLang } from "../i18n";
import type { TitleLanguage } from "../core";
import { checkForUpdates } from "../updates";
import { desktopApp } from "../shared";
import { motion } from "motion/react";
import { title, windowPresets, type WindowPreset } from "../core";
import type { AppCtx } from "../useAppState";

export function SettingsPanel({ ctx }: { ctx: AppCtx }) {
  const { local, state, windowPreset, busy, size, goal, setConfirm, update, task, reviews, exportLocal, importBackup, listButton } = ctx;
  return (
    <>
              <section className="panel">
                <h2>Preferences</h2>
                <div className="settings-preferences">
                  <label>
                    {t("Language")}
                    <select
                      aria-label="Language"
                      value={local.language ?? ""}
                      disabled={!!busy}
                      onChange={(event) => {
                        const language = event.target.value || undefined;
                        void task("", () => update({ ...state.current, language }));
                      }}
                    >
                      <option value="">System ({languages[detectLang()]})</option>
                      {Object.entries(languages).map(([id, name]) => (
                        <option key={id} value={id}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Title language")}
                    <select
                      aria-label="Title language"
                      value={local.titleLanguage ?? "shortest"}
                      disabled={!!busy}
                      onChange={(event) => {
                        const titleLanguage = event.target.value as TitleLanguage;
                        void task("", () => update({ ...state.current, titleLanguage }));
                      }}
                    >
                      <option value="shortest">{t("Shortest title")}</option>
                      <option value="english">{t("English titles")}</option>
                      <option value="romaji">{t("Japanese titles (romaji)")}</option>
                    </select>
                  </label>
                  <label>
                    {t("Window size")}
                    <select
                      aria-label="Window size"
                      value={windowPreset}
                      disabled={!!busy}
                      onChange={(event) => {
                        const windowPreset = event.target.value as WindowPreset;
                        void task("", () =>
                          update({ ...state.current, windowPreset }),
                        );
                      }}
                    >
                      {Object.entries(windowPresets).map(([id, size]) => (
                        <option key={id} value={id}>
                          {size.label} · {size.width} × {size.height}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={local.motion}
                      onChange={(e) => {
                        const motion = e.target.checked;
                        void task("", () =>
                          update({ ...state.current, motion }),
                        );
                      }}
                    />
                    <span>
                      {t("Animations")} <small>{t("Use transitions between titles")}</small>
                    </span>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={local.xp}
                      onChange={(e) => {
                        const xp = e.target.checked;
                        void task("", () => update({ ...state.current, xp }));
                      }}
                    />
                    <span>
                      {t("Review XP")} <small>{t("Earn points as you review")}</small>
                    </span>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!local.daily}
                      onChange={(e) => {
                        const daily = e.target.checked;
                        void task("", () =>
                          update({ ...state.current, daily }),
                        );
                      }}
                    />
                    <span>
                      {t("Daily challenge")} <small>{t("Show a daily review goal")}</small>
                    </span>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!local.audio}
                      onChange={(e) => {
                        const audio = e.target.checked;
                        void task("", () =>
                          update({ ...state.current, audio }),
                        );
                      }}
                    />
                    <span>
                      {t("Review sounds")} <small>{t("Play feedback when you review")}</small>
                    </span>
                  </label>
                </div>
              </section>
              {desktopApp() && (
                <section className="panel">
                  <h2>{t("Updates")}</h2>
                  <p>
                    Version {__APP_VERSION__}. AniRecall checks for a new
                    version when it starts and installs it with one click.
                  </p>
                  {listButton(t("Check for updates"), checkForUpdates)}
                </section>
              )}
              <section className="panel">
                <h2>{t("Local data")}</h2>
                <p>
                  Back up your reviews, ratings and blacklist to a file, or
                  load a backup on another computer. Importing keeps the newer
                  review of each title and never syncs anything by itself.
                </p>
                <div className="actions">
                {listButton(t("Export backup"), exportLocal)}
                <label className="file-button">
                  <input
                    type="file"
                    accept="application/json,.json"
                    disabled={!!busy}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void importBackup(file);
                    }}
                  />
                  <span>{t("Import backup")}</span>
                </label>
                {listButton(
                  t("Reset skipped and rejected titles"),
                  () => setConfirm("reset"),
                  "danger",
                )}
                </div>
              </section>
            </>
  );
}

export function SettingsDanger({ ctx }: { ctx: AppCtx }) {
  const { local, unblacklist, listButton } = ctx;
  return (
    <section className="panel">
              <h2>{t("Series blacklist")}</h2>
              {Object.keys(local.blacklist ?? {}).length === 0 && (
                <p>{t("No series blacklisted.")}</p>
              )}
              {Object.values(local.blacklist ?? {}).map((item) => (
                <div className="row" key={item.media.id}>
                  <strong>{title(item.media)}</strong>
                  {listButton(
                    "Remove from blacklist",
                    () => void unblacklist(item.media.id),
                  )}
                </div>
              ))}
            </section>
  );
}

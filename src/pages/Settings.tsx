import { checkForUpdates } from "../updates";
import { desktopApp } from "../shared";
import { motion } from "motion/react";
import { title, windowPresets, type WindowPreset } from "../core";
import type { AppCtx } from "../useAppState";

export function SettingsPanel({ ctx }: { ctx: AppCtx }) {
  const { local, state, windowPreset, busy, size, goal, setConfirm, update, task, reviews, exportLocal, listButton } = ctx;
  return (
    <>
              <section className="panel">
                <h2>Preferences</h2>
                <div className="settings-preferences">
                  <label>
                    Window size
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
                      Animations <small>Use transitions between titles</small>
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
                      Review XP <small>Earn points as you review</small>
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
                      Daily challenge <small>Show a daily review goal</small>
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
                      Review sounds <small>Play feedback when you review</small>
                    </span>
                  </label>
                </div>
              </section>
              {desktopApp() && (
                <section className="panel">
                  <h2>Updates</h2>
                  <p>
                    Version {__APP_VERSION__}. AniRecall checks for a new
                    version when it starts and installs it with one click.
                  </p>
                  {listButton("Check for updates", checkForUpdates)}
                </section>
              )}
              <section className="panel">
                <h2>{"Local data"}</h2>
                {listButton("Export reviews and log", exportLocal)}{" "}
                {listButton(
                  "Reset skipped and rejected titles",
                  () => setConfirm("reset"),
                  "danger",
                )}
              </section>
            </>
  );
}

export function SettingsDanger({ ctx }: { ctx: AppCtx }) {
  const { local, unblacklist, listButton } = ctx;
  return (
    <section className="panel">
              <h2>Series blacklist</h2>
              {Object.keys(local.blacklist ?? {}).length === 0 && (
                <p>No series blacklisted.</p>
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

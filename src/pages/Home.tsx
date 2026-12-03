import { t } from "../i18n";
import { ChevronRight, Compass, Layers } from "lucide-react";
import { statuses } from "../core";
import type { AppCtx } from "../useAppState";

export function Home({ ctx }: { ctx: AppCtx }) {
  const { manga, statusLabel, ready, busy, snapshot, entries, summary, pickPage, refreshButton, canDiscover, go, newSeasons, airing, decide } = ctx;
  return (
    <>
              <section className="hero">
                <div className="hero-art" aria-hidden="true">
                  <img
                    className="hero-print"
                    src="/brand/kanbara.jpg"
                    alt=""
                    decoding="async"
                  />
                  <img
                    className="hero-character"
                    src="/brand/reader.png"
                    alt=""
                    decoding="async"
                  />
                </div>
                <div className="hero-copy">
                  <h2>
                    {t(manga ? "Find the manga" : "Find the anime")}
                    <br />
                    {t("you remember.")}
                  </h2>
                  <p>
                    {manga
                      ? t("Recover series, spin-offs and stories missing from your reading list.")
                      : t("Recover seasons, films and stories missing from your list.")}
                  </p>
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={!canDiscover || !!busy}
                      onClick={() => pickPage("franchise")}
                    >
                      <Layers size={18} />
                      {t("Recover franchises")}
                      <ChevronRight size={16} />
                    </button>
                    <button
                      disabled={!canDiscover || !!busy}
                      onClick={() => pickPage("smart")}
                    >
                      <Compass size={17} />
                      {t(manga ? "Discover manga" : "Discover anime")}
                    </button>
                  </div>
                </div>
              </section>
              {!ready && (
                <section className="panel onboarding">
                  <h2>{t("Your list comes first")}</h2>
                  <p>
                    {t("Import or sign in to your library to unlock discovery.")}
                  </p>
                  {!busy && <div className="actions">{refreshButton}</div>}
                  <details className="setup-guide">
                    <summary>{t("Show me how to set it up")}</summary>
                    <ol>
                      {[
                        ["Quickest:", "Open Accounts, type your AniList or Kitsu username and choose Import. Your list must be public. It takes under a minute and lets you review everything, but not sync."],
                        ["To sync changes back:", "In Accounts, open Sign in to AniList (or MyAnimeList), create a free app on that site using the link shown, paste its client ID and approve in your browser."],
                        ["Simkl:", "Create a free app in Simkl developer settings, paste its client ID in Accounts, and enter the short code Simkl shows you."],
                        ["Then:", "Pick Smart Discovery and answer one title at a time. Nothing is sent to your account until you open Pending Sync and confirm."],
                      ].map(([label, text]) => (
                        <li key={label}>
                          <strong>{t(label)}</strong> {t(text)}
                        </li>
                      ))}
                    </ol>
                    <div className="actions">
                      <button type="button" onClick={() => go("accounts")}>
                        {t("Open Accounts")}
                      </button>
                    </div>
                  </details>
                </section>
              )}
              {ready && airing.length > 0 && (
                <section className="panel airing-week">
                  <h2>{t("Airing this week")}</h2>
                  <div className="airing-days">
                    {Array.from({ length: 7 }, (_, i) => {
                      const day = new Date();
                      day.setHours(0, 0, 0, 0);
                      day.setDate(day.getDate() + i);
                      const next = day.getTime() + 86400000;
                      const items = airing.filter((a) => a.at >= day.getTime() && a.at < next);
                      return (
                        <div key={i} className={items.length ? "airing-day" : "airing-day empty-day"}>
                          <h3>{i === 0 ? t("Today") : day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</h3>
                          {items.map((a) => (
                            <div key={a.media.id + ":" + a.episode} className="airing-item">
                              <img src={a.media.coverImage?.large} alt="" loading="lazy" />
                              <span>
                                <strong>{a.media.title.english || a.media.title.romaji}</strong>
                                <small>
                                  {t("Ep.")} {a.episode} · {new Date(a.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                </small>
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
              {ready && newSeasons.length > 0 && (
                <section className="panel new-seasons">
                  <h2>{t("New seasons of shows you watched")}</h2>
                  <ul>
                    {newSeasons.slice(0, 8).map(({ media, from, airing }) => (
                      <li key={media.id}>
                        <img src={media.coverImage?.large} alt="" loading="lazy" />
                        <div>
                          <span className={airing ? "badge airing" : "badge"}>
                            {airing ? t("Airing now") : media.startDate?.year ? t("Coming") + " " + media.startDate.year : t("Announced")}
                          </span>
                          <strong>{media.title.english || media.title.romaji}</strong>
                          <small>{t("Sequel to")} {from.title.english || from.title.romaji}</small>
                          <button type="button" disabled={!!busy} onClick={() => void decide([media], airing ? "watching" : "planning")}>
                            {airing ? t("Watching") : t("Plan to watch")}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {ready && <div className="metrics">
                {summary.map(([s, n]) => (
                  <div className="panel" key={s}>
                    <small>{t(String(s))}</small>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>}
              {snapshot && (
                <section className="panel">
                  <h2>{t("Last complete import")}</h2>
                  <p>{new Date(snapshot.at).toLocaleString("en-GB")}</p>
                  <div className="chips">
                    {statuses.map((s) => (
                      <span key={s}>
                        {statusLabel(s)} ·{" "}
                        {entries.filter((e) => e.status === s).length}
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </>
  );
}

import { useMemo, useState } from "react";
import { t } from "../i18n";
import { title, type Entry } from "../core";
import { computeRecap, yearsWithData } from "../recap";
import type { AppCtx } from "../useAppState";

const monthNames = (lang: string) =>
  Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleString(lang, { month: "short" }));

export function Recap({ ctx }: { ctx: AppCtx }) {
  const { snapshot, manga, local } = ctx;
  const entries = useMemo(() => Object.values(snapshot?.entries ?? {}) as Entry[], [snapshot]);
  const years = useMemo(() => yearsWithData(entries), [entries]);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(years.includes(thisYear) ? thisYear : years[0] ?? thisYear);
  const recap = useMemo(() => computeRecap(entries, year), [entries, year]);
  const [copied, setCopied] = useState(false);
  const lang = local.language ?? navigator.language;
  const months = monthNames(lang);
  const unit = manga ? t("chapters") : t("episodes");
  const hours = Math.round(recap.minutes / 60);
  const maxMonth = Math.max(1, ...recap.months);

  if (!snapshot) return <p className="message">{t("Connect or import a library before reviewing titles.")}</p>;
  if (!years.length)
    return (
      <section className="panel">
        <h2>{t("Year in Review")}</h2>
        <p className="empty">{t("Your list has no completion dates yet. AniList and MyAnimeList record them when you finish a title.")}</p>
      </section>
    );

  const summary = [
    `${t("My")} ${year} ${t("in anime")} (AniRecall)`,
    `${recap.completed} ${t("completed")} · ${recap.episodes} ${unit}` + (manga ? "" : ` · ${hours} ${t("hours")}`),
    recap.topByEpisodes[0] ? `${t("Most watched")}: ${title(recap.topByEpisodes[0].media)}` : "",
    recap.genres[0] ? `${t("Top genre")}: ${recap.genres[0][0]}` : "",
  ].filter(Boolean).join("\n");

  return (
    <div className="recap">
      <section className="panel recap-hero">
        <div className="recap-head">
          <h2>
            {year} <span>{t(manga ? "in manga" : "in anime")}</span>
          </h2>
          <label>
            {t("Year")}
            <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        </div>
        <div className="recap-stats">
          <div><strong>{recap.completed}</strong><small>{t("completed")}</small></div>
          <div><strong>{recap.episodes.toLocaleString(lang)}</strong><small>{unit}</small></div>
          {!manga && (
            <div>
              <strong>{hours.toLocaleString(lang)}</strong>
              <small>{t("hours")} · {(recap.minutes / 1440).toFixed(1)} {t("days")}</small>
            </div>
          )}
          <div><strong>{recap.averageScore ?? "–"}</strong><small>{t("average score")}</small></div>
        </div>
        {!manga && <p className="empty">{t("Hours are estimated from each title's episode length.")}</p>}
      </section>

      <div className="recap-grid">
        <section className="panel">
          <h3>{t(manga ? "Most chapters read" : "Most episodes watched")}</h3>
          <ol className="recap-list">
            {recap.topByEpisodes.map(({ media, episodes }) => (
              <li key={media.id}>
                <img src={media.coverImage?.large} alt="" loading="lazy" />
                <span>{title(media)}</span>
                <strong>{episodes}</strong>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel">
          <h3>{t("Your highest rated")}</h3>
          {recap.topRated.length ? (
            <ol className="recap-list">
              {recap.topRated.map(({ media, score }) => (
                <li key={media.id}>
                  <img src={media.coverImage?.large} alt="" loading="lazy" />
                  <span>{title(media)}</span>
                  <strong>{score}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="empty">{t("No scores this year. Rating Review can help with that.")}</p>
          )}
        </section>

        <section className="panel">
          <h3>{t("Completed per month")}</h3>
          <div className="recap-months" role="img" aria-label={t("Completed per month")}>
            {recap.months.map((n, i) => (
              <div key={i} className="recap-month" title={`${months[i]}: ${n}`}>
                <span className="bar" style={{ height: `${(n / maxMonth) * 100}%` }} />
                <small>{months[i]}</small>
              </div>
            ))}
          </div>
          <table className="sr-only">
            <caption>{t("Completed per month")}</caption>
            <tbody>
              {recap.months.map((n, i) => (
                <tr key={i}><th scope="row">{months[i]}</th><td>{n}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h3>{t("Top genres")}</h3>
          <ul className="recap-bars">
            {recap.genres.map(([g, n]) => (
              <li key={g}>
                <span>{g}</span>
                <span className="track"><span className="bar" style={{ width: `${(n / recap.genres[0][1]) * 100}%` }} /></span>
                <strong>{n}</strong>
              </li>
            ))}
          </ul>
          {recap.studios[0] && (
            <p className="recap-note">
              {t("Favourite studio")}: <strong>{recap.studios[0][0]}</strong> ({recap.studios[0][1]})
            </p>
          )}
          {recap.firstCompleted && (
            <p className="recap-note">
              {t("First finished")}: <strong>{title(recap.firstCompleted)}</strong>
              {recap.lastCompleted && recap.lastCompleted !== recap.firstCompleted && (
                <> · {t("Last finished")}: <strong>{title(recap.lastCompleted)}</strong></>
              )}
            </p>
          )}
        </section>
      </div>

      <div className="actions">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(summary);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? t("Copied") : t("Copy summary to share")}
        </button>
      </div>
    </div>
  );
}

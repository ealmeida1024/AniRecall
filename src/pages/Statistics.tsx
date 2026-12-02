import { t } from "../i18n";

import type { AppCtx } from "../useAppState";

export function Statistics({ ctx }: { ctx: AppCtx }) {
  const { local, mediaNoun, entries, reviews, summary, directLinks, existingLinks, records, top } = ctx;
  return (
    <>
              <div className="metrics">
                {summary.map(([s, n]) => (
                  <div className="panel" key={s}>
                    <small>{s}</small>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
              <div className="columns">
                {[
                  [
                    "Genres on list",
                    top(entries.flatMap((e) => e.media.genres)),
                  ],
                  [
                    "Years on list",
                    top(entries.map((e) => e.media.seasonYear)),
                  ],
                  [
                    "Reviews by day",
                    top(
                      reviews
                        .filter((r) => r.decision !== "skip")
                        .map((r) => new Date(r.at).toLocaleDateString()),
                    ),
                  ],
                  [
                    "Seasons on list",
                    top(
                      entries.map((e) =>
                        e.media.season && e.media.seasonYear
                          ? e.media.season + " " + e.media.seasonYear
                          : null,
                      ),
                    ),
                  ],
                ].map(([label, data]) => (
                  <section className="panel" key={String(label)}>
                    <h2>{String(label)}</h2>
                    {(data as [string, number][]).map(([key, n]) => (
                      <div className="row" key={key}>
                        <span>{key}</span>
                        <meter
                          min="0"
                          max={Math.max(
                            1,
                            ...(data as [string, number][]).map(
                              ([, count]) => count,
                            ),
                          )}
                          value={n}
                        />
                        <b>{n}</b>
                      </div>
                    ))}
                  </section>
                ))}
              </div>
              <section className="panel">
                <h2>{t("Franchise coverage")}</h2>
                <p>
                  {existingLinks} / {directLinks.size} released {mediaNoun}{" "}
                  directly related to your library are already in your list.
                </p>
              </section>
              <section className="panel">
                <h2>{"Speed sessions"}</h2>
                <p>
                  Personal record · {Math.max(0, ...records)} reviewed in one
                  session
                </p>
                {[...local.sessions].reverse().map((s) => (
                  <div className="row" key={s.id}>
                    {new Date(s.id).toLocaleString()}
                    <span>
                      {
                        reviews.filter(
                          (r) => r.session === s.id && r.decision !== "skip",
                        ).length
                      }{" "}
                      / {s.goal} · {s.ended ? "Finished" : "Active"}
                    </span>
                  </div>
                ))}
              </section>
            </>
  );
}

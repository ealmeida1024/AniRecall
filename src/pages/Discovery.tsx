import { t } from "../i18n";
import { Clock3, SlidersHorizontal } from "lucide-react";
import { discoveryFormats, date, groupFranchises, relationName, title } from "../core";
import { seasonLabels, releaseYears, allFormats, tvOnly, autoBrowseModes } from "../shared";
import type { AppCtx } from "../useAppState";

export function ReviewBoard({ ctx }: { ctx: AppCtx }) {
  const { manga, formatKeys, busy, hiddenFormats, genrePriorities, releaseYear, releaseSeason, hideRecaps, changeRelease, changeGenrePriorities, changeFormats, listButton } = ctx;
  return (
    <details className="discovery-filters">
              <summary>
                <SlidersHorizontal size={14} aria-hidden="true" /> Discovery
                filters
                {hiddenFormats.length > 0
                  ? ` · ${hiddenFormats.length} formats hidden`
                  : ""}
                {releaseYear ? ` · ${releaseYear}` : ""}
                {releaseSeason ? ` · ${seasonLabels[releaseSeason]}` : ""}
                {genrePriorities?.length ? ` · ${genrePriorities.length} priority genres` : ""}
              </summary>
              <div className="release-options">
                <label>
                  {t("Release year")}
                  <select
                    aria-label={t("Release year")}
                    value={releaseYear ?? ""}
                    disabled={!!busy}
                    onChange={(event) =>
                      void changeRelease(
                        event.target.value
                          ? Number(event.target.value)
                          : undefined,
                        releaseSeason,
                      )
                    }
                  >
                    <option value="">{t("Any year")}</option>
                    {releaseYears.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </label>
                {!manga && (
                  <label>
                    {t("Release season")}
                    <select
                      aria-label={t("Release season")}
                      value={releaseSeason ?? ""}
                      disabled={!!busy}
                      onChange={(event) =>
                        void changeRelease(
                          releaseYear,
                          event.target.value || undefined,
                        )
                      }
                    >
                      <option value="">{t("Any season")}</option>
                      {Object.entries(seasonLabels).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <fieldset className="format-options genre-priorities" disabled={!!busy}>
                <legend>{t("Genre priority")}</legend>
                <p>{t("Choose genres in order of preference. Other genres still appear.")}</p>
                {["Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror",
                  "Mahou Shoujo", "Mecha", "Music", "Mystery", "Psychological", "Romance",
                  "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller"].map((genre) => {
                  const priorities = genrePriorities ?? [];
                  const position = priorities.indexOf(genre);
                  return (
                    <label key={genre} className="check">
                      <input type="checkbox" checked={position >= 0} aria-label={genre}
                        onChange={({ target }) => void changeGenrePriorities(
                          target.checked ? [...priorities, genre] : priorities.filter((item) => item !== genre),
                        )}
                      />
                      {genre}{position >= 0 && <span aria-label={`Priority ${position + 1}`}>{position + 1}</span>}
                    </label>
                  );
                })}
                {!!genrePriorities?.length && <button type="button" onClick={() => void changeGenrePriorities([])}>{t("Clear priorities")}</button>}
              </fieldset>
              <fieldset className="format-options" disabled={!!busy}>
                <legend>
                  {manga ? "Manga formats to show" : "Anime formats to show"}
                </legend>
                {formatKeys.map((key) => (
                  <label key={key} className="check">
                    <input
                      type="checkbox"
                      checked={!hiddenFormats.includes(key)}
                      onChange={(event) =>
                        void changeFormats(
                          event.target.checked
                            ? hiddenFormats.filter((format) => format !== key)
                            : [...hiddenFormats, key],
                        )
                      }
                    />
                    {discoveryFormats[key]}
                  </label>
                ))}
              </fieldset>
              <div className="filter-options">
                {!manga && (
                  <label className="check recap-option">
                    <input
                      type="checkbox"
                      checked={hideRecaps}
                      disabled={!!busy}
                      onChange={(event) =>
                        void changeFormats(hiddenFormats, event.target.checked)
                      }
                    />
                    {t("Hide recaps")}
                  </label>
                )}
                {!manga &&
                  listButton("TV only", () => void changeFormats(tvOnly))}
                {listButton(
                  "Show all formats",
                  () => void changeFormats(allFormats),
                )}
              </div>
            </details>
  );
}

export function DiscoveryTools({ ctx }: { ctx: AppCtx }) {
  const { local, manga, formatKeys, state, page, busy, catalog, checkedPages, prefetching, lookupText, setLookupText, lookupResults, lookupSelection, setLookupSelection, number, more, size, setSize, setGridPage, genre, setGenre, format, setFormat, studio, setStudio, popular, setPopular, setSelected, goal, setGoal, timed, setTimed, clock, rewound, update, task, snapshot, entries, reviews, hiddenFormats, tastePending, filtered, pageSize, gridIndex, gridItems, session, sessionCount, current, card, go, fetchRecommendations, fetchCatalog, searchCatalog, lookupRestriction, listButton, feature, poster, mass, startSession, latest } = ctx;
  return (
    <>
              {page === "lookup" && (
                <>
                  <form
                    className="panel actions"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void searchCatalog(lookupText, 1);
                    }}
                  >
                    <label>
                      {t("Anime title, provider URL, or ID")}
                      <input
                        type="search"
                        required
                        value={lookupText}
                        onChange={(event) => setLookupText(event.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={!!busy || !lookupText.trim()}
                    >
                      {t("Search")}
                    </button>
                  </form>
                  {lookupResults && (
                    <section className="panel">
                      <h2>Results for {lookupResults.query}</h2>
                      {lookupResults.items.length === 0 && (
                        <p>{t("No results on AniList for this search.")}</p>
                      )}
                      {lookupResults.items.map((media) => {
                        const restriction = lookupRestriction(media);
                        return (
                          <div className="row" key={media.id}>
                            <div>
                              <strong>{title(media)}</strong>
                              <div className="muted">
                                {media.format ?? "Unknown format"} ·{" "}
                                {media.seasonYear ??
                                  media.startDate?.year ??
                                  "Unknown year"}{" "}
                                · ID {media.id}
                              </div>
                            </div>
                            {restriction ? (
                              <span>{restriction}</span>
                            ) : (
                              listButton("Review title", () =>
                                setLookupSelection(media.id),
                              )
                            )}
                          </div>
                        );
                      })}
                      <div className="actions">
                        {lookupResults.page > 1 &&
                          listButton(
                            "Previous results",
                            () =>
                              void searchCatalog(
                                lookupResults.query,
                                lookupResults.page - 1,
                              ),
                          )}
                        {lookupResults.next &&
                          listButton(
                            "More results",
                            () =>
                              void searchCatalog(
                                lookupResults.query,
                                lookupResults.page + 1,
                              ),
                          )}
                      </div>
                    </section>
                  )}
                  {rewound?.mode === "lookup" && feature(rewound.media)}
                  {!rewound &&
                    lookupResults?.items
                      .filter(
                        (media) =>
                          media.id === lookupSelection &&
                          !lookupRestriction(media),
                      )
                      .map(feature)}
                </>
              )}
              {(page === "season" || page === "grid") && (
                <form
                  className="panel actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchCatalog(true);
                  }}
                >
                  <label>
                    {t("Genre")}
                    <select
                      value={genre}
                      onChange={(e) => setGenre(e.target.value)}
                    >
                      <option value="">—</option>
                      {[...new Set(entries.flatMap((m) => m.media.genres))]
                        .sort()
                        .map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    {t("Format")}
                    <select
                      value={format}
                      onChange={(e) => setFormat(e.target.value)}
                    >
                      <option value="">—</option>
                      {formatKeys
                        .filter((entry) => entry !== "OTHER")
                        .map((entry) => (
                          <option key={entry} value={entry}>
                            {discoveryFormats[entry]}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!manga && (
                    <label>
                      {t("Studio")}
                      <input
                        value={studio}
                        onChange={(e) => setStudio(e.target.value)}
                      />
                    </label>
                  )}
                  <label>
                    {t("Sort")}
                    <select
                      value={popular ? "pop" : "date"}
                      onChange={(e) => setPopular(e.target.value === "pop")}
                    >
                      <option value="pop">{t("Popularity")}</option>
                      <option value="date">{"Most recent"}</option>
                    </select>
                  </label>
                  <button className="primary" disabled={!!busy}>
                    {t("Search")}
                  </button>
                </form>
              )}
              {page === "speed" && (
                <section className="panel">
                  {!session ? (
                    <>
                      <h2>{"Session setup"}</h2>
                      {latest?.ended && (
                        <p>
                          {"Last session finished"} ·{" "}
                          {
                            reviews.filter(
                              (r) =>
                                r.session === latest.id &&
                                r.decision !== "skip",
                            ).length
                          }{" "}
                          {"reviewed"}
                        </p>
                      )}
                      <div className="actions">
                        {[25, 50, 100].map((n) => (
                          <button
                            key={n}
                            aria-pressed={n === goal}
                            onClick={() => setGoal(n)}
                          >
                            {n}
                          </button>
                        ))}
                        <label>
                          {"Goal"}
                          <input
                            type="number"
                            min="1"
                            max="1000"
                            value={goal || ""}
                            onChange={(e) => setGoal(Number(e.target.value))}
                          />
                        </label>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={timed}
                            onChange={(e) => setTimed(e.target.checked)}
                          />
                          {"Timer"}
                        </label>
                        <button
                          disabled={
                            !!busy ||
                            goal < 1 ||
                            goal > 1000 ||
                            !Number.isInteger(goal)
                          }
                          className="primary"
                          onClick={startSession}
                        >
                          {"Start"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="actions">
                      <strong>
                        {sessionCount} / {session.goal}
                      </strong>
                      {session.timed && (
                        <span className="inline">
                          <Clock3 size={16} />
                          {Math.max(
                            0,
                            Math.floor((clock - session.id) / 1000),
                          )}{" "}
                          s
                        </span>
                      )}
                      {listButton(
                        "End session",
                        () =>
                          void task("Saving", () =>
                            update({
                              ...state.current,
                              sessions: state.current.sessions.map((s) =>
                                s.id === session.id
                                  ? { ...s, ended: Date.now() }
                                  : s,
                              ),
                            }),
                          ),
                      )}
                    </div>
                  )}
                </section>
              )}
              {page === "grid" && (
                <label className="inline">
                  {t("Covers per page")}
                  <select
                    value={size}
                    onChange={(e) => {
                      setSize(Number(e.target.value));
                      setGridPage(0);
                      setSelected([]);
                    }}
                  >
                    {[20, 25, 30].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              )}
              {["franchise", "season"].includes(page) && mass}
              {page === "franchise" &&
                (() => {
                  const groups = groupFranchises(filtered);
                  return groups.length ? (
                    <div className="groups">
                      {groups.map((list) => {
                        const id = list[0].links[0].entry.mediaId;
                        return (
                          <section key={id} className="panel">
                            <h2>{title(list[0].links[0].entry.media)}</h2>
                            <div className="tiles">
                              {[
                                ...[
                                  ...new Map(
                                    list
                                      .flatMap((c) => c.links)
                                      .map((l) => [
                                        l.entry.mediaId,
                                        l.entry.media,
                                      ]),
                                  ).values(),
                                ].map((m) => ({ m, old: true, kind: "" })),
                                ...list.map((c) => ({
                                  m: c.media,
                                  old: false,
                                  kind: c.links.find(
                                    (l) => l.entry.mediaId === id,
                                  )?.kind,
                                })),
                              ]
                                .sort((a, b) => date(a.m) - date(b.m))
                                .map(({ m, old, kind }) => (
                                  <div key={m.id}>
                                    {poster(m, old)}
                                    {kind && (
                                      <small>
                                        {relationName[kind] ?? kind}
                                      </small>
                                    )}
                                  </div>
                                ))}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  ) : (
                    <p>{"No direct relations left to review."}</p>
                  );
                })()}
              {(page === "grid" || page === "season") && (
                <>
                  {page === "season" && (
                    <p className="muted">
                      {
                        catalog.filter(
                          (m) => local.reviews[m.id] || snapshot?.entries[m.id],
                        ).length
                      }{" "}
                      / {catalog.length}{" "}
                      {t("loaded titles already listed or reviewed")}
                    </p>
                  )}
                  <p className="grid-hint">
                    {t("Click covers to select several, then choose one action for all of them.")}{" "}
                    <button
                      type="button"
                      className="text-button"
                      disabled={!!busy || !gridItems.length}
                      onClick={() => setSelected(gridItems.map((item) => item.media.id))}
                    >
                      {t("Select all on this page")}
                    </button>
                  </p>
                  <div className="tiles">
                    {gridItems.map((c) => poster(c.media))}
                  </div>
                  {mass}
                  <div className="actions">
                    <button
                      disabled={!gridIndex || !!busy}
                      onClick={() => {
                        setGridPage(gridIndex - 1);
                        setSelected([]);
                      }}
                    >
                      {t("Previous page")}
                    </button>
                    <span>
                      {gridIndex + 1} /{" "}
                      {Math.max(1, Math.ceil(filtered.length / pageSize))}
                    </span>
                    <button
                      disabled={
                        (gridIndex + 1) * pageSize >= filtered.length || !!busy
                      }
                      onClick={() => {
                        setGridPage(gridIndex + 1);
                        setSelected([]);
                      }}
                    >
                      {t("Next page")}
                    </button>
                  </div>
                </>
              )}
              {["smart", "taste", "memory", "speed", "deep"].includes(page) &&
                (page !== "speed" || session) &&
                (card ? (
                  feature(card)
                ) : (
                  <p className="message">
                    {tastePending
                      ? "Comparing with your library…"
                      : busy || prefetching
                        ? "Checking for eligible titles…"
                        : hiddenFormats.length === formatKeys.length
                          ? "All formats are hidden. Enable a format to continue."
                          : checkedPages
                            ? more
                              ? `No eligible titles in the last ${checkedPages} ${checkedPages === 1 ? "page" : "pages"}. Keep browsing or search AniList for a specific title.`
                              : "Reached the end of these catalogue results. Search AniList for a specific title."
                            : "No eligible titles loaded yet."}
                  </p>
                ))}
              <div className="actions discovery-footer">
                {(page === "smart" || page === "taste") &&
                  listButton(
                    t("Find recommendations"),
                    () => void fetchRecommendations(),
                  )}
                {[
                  "smart",
                  "taste",
                  "grid",
                  "memory",
                  "speed",
                  "deep",
                  "season",
                ].includes(page) &&
                  more &&
                  (page !== "season" || number > 1) && (
                    <button
                      disabled={!!busy || prefetching}
                      onClick={() => void fetchCatalog()}
                    >
                      {t("Find more titles")}
                    </button>
                  )}
                {autoBrowseModes.includes(page) &&
                  !current &&
                  !busy &&
                  listButton(t("Search AniList"), () => go("lookup"))}
              </div>
            </>
  );
}

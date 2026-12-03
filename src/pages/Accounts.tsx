import { writable } from "../linked";
import { statusName } from "../shared";
import { importOnly, type Status } from "../core";
import { formatOf, showScore } from "../scores";
import { t } from "../i18n";
import { openUrl } from "@tauri-apps/plugin-opener";
import { desktopApp } from "../shared";
import type { AppCtx } from "../useAppState";

export function Accounts({ ctx }: { ctx: AppCtx }) {
  const { busy, token, client, setClient, malClient, setMalClient, publicName, setPublicName, kitsuName, setKitsuName, simklClient, setSimklClient, simklCode, connectKitsu, connectSimkl, unlinkAccount, setLinkSync, retryFailed, clearLog, exportLists, restoreLists, setCopyScores, fixKey, fixChange, makeMain, findMismatches, applyMatch, matchPlan, setMatchPlan, matchSelected, setMatchSelected, planKey, providerLabel, local, importHistory, applyHistory, historyMatches, setHistoryMatches, historySelected, setHistorySelected, secret, setSecret, task, connectPublic, connectMal, disconnect, account, providerName, connect, listButton } = ctx;
  return (
    <div className="account-page">
              {account && (
                <section className="panel current-account linked-accounts">
                  <h2>{t("Your accounts")}</h2>
                  <p className="empty">
                    {t("Connect more than one service and AniRecall keeps them in step: synced changes go to every account you choose below, and Discovery skips anything on any of your lists.")}
                  </p>
                  <ul>
                    <li>
                      <span className="badge airing">{t("Main")}</span>
                      <span>
                        <strong>{account.name}</strong>
                        <small>{providerName} · {importOnly(account.provider) ? t("Import only") : token ? t("Sync enabled") : t("Public import")}</small>
                      </span>
                      {listButton("Sign out", () => void disconnect())}
                    </li>
                    {(local.linked ?? []).map((link) => (
                      <li key={link.account.provider + link.account.id}>
                        <span className="badge">{t("Linked")}</span>
                        <span>
                          <strong>{link.account.name}</strong>
                          <small>
                            {providerLabel(link.account)} ·{" "}
                            {writable(link.account)
                              ? link.sync === false
                                ? t("Read only (sync off)")
                                : t("Sync enabled")
                              : link.account.provider === "kitsu"
                                ? t("Import only")
                                : t("Public import")}
                          </small>
                          {writable(link.account) && (
                            <label className="sync-toggle">
                              <input
                                type="checkbox"
                                checked={link.sync !== false}
                                disabled={!!busy}
                                onChange={(e) => void setLinkSync(link.account, e.target.checked)}
                              />
                              {t("Send synced changes here")}
                            </label>
                          )}
                          {link.account.provider === "kitsu" && (
                            <small className="warning">
                              {t("Kitsu is import-only: AniRecall reads this list but never writes to it, so changes you sync won't appear on Kitsu.")}
                            </small>
                          )}
                        </span>
                        <span className="link-actions">
                          <button type="button" disabled={!!busy} onClick={() => void makeMain(link.account)}>
                            {t("Make main")}
                          </button>
                          <button type="button" disabled={!!busy} onClick={() => void unlinkAccount(link.account)}>
                            {t("Remove")}
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="actions">
                    {(local.linked ?? []).length > 0 && (
                      <button type="button" disabled={!!busy} onClick={() => void findMismatches()}>
                        {t("Match my lists")}
                      </button>
                    )}
                    <button type="button" disabled={!!busy} onClick={() => exportLists("json")}>
                      {t("Back up my lists")}
                    </button>
                    <button type="button" disabled={!!busy} onClick={() => exportLists("xml")}>
                      {t("Export as MyAnimeList XML")}
                    </button>
                    <label className="file-button">
                      <input
                        type="file"
                        accept=".json,.xml,application/json,application/xml,text/xml"
                        disabled={!!busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void restoreLists(file);
                        }}
                      />
                      <span>{t("Restore from a backup")}</span>
                    </label>
                  </div>
                  <p className="empty">
                    {t("Restoring compares the backup with your accounts in Match my lists. You choose what to put back; nothing changes until you apply.")}
                  </p>
                  {matchPlan && (
                    <div className="match-plan">
                      {!matchPlan.length ? (
                        <p role="status">{t("None of your accounts can be written to yet. Sign in to AniList or MyAnimeList, or connect Simkl, to copy titles.")}</p>
                      ) : matchPlan.every((p) => !p.missing.length && !p.mismatches.length) ? (
                        <p role="status">{t("Your lists already match.")}</p>
                      ) : (
                        <>
                          <p className="empty">
                            {t("Titles your other lists have that this account doesn't, and titles where your lists disagree. Choose what to change.")}
                          </p>
                          <label className="sync-toggle">
                            <input type="checkbox" checked={!!local.copyScores} disabled={!!busy} onChange={(e) => void setCopyScores(e.target.checked)} />
                            {t("Copy scores too")}
                          </label>
                          <p className="empty">
                            {t("Scores are converted to each account's own scale. For AniList that's the scale picked in your AniList settings (100 points, 10 points, 5 stars or 3 smileys).")}
                          </p>
                          {matchPlan.map(({ account: target, missing }) =>
                            missing.length ? (
                              <details key={target.provider + target.id} open>
                                <summary>
                                  {t("Add to")} {providerLabel(target)} ({target.name}): {missing.filter((m) => matchSelected.has(planKey(target, m.media.id))).length} / {missing.length}
                                </summary>
                                <ul className="history-list">
                                  {missing.map((m) => {
                                    const key = planKey(target, m.media.id);
                                    return (
                                      <li key={key}>
                                        <label>
                                          <input
                                            type="checkbox"
                                            checked={matchSelected.has(key)}
                                            onChange={(e) => {
                                              const next = new Set(matchSelected);
                                              if (e.target.checked) next.add(key);
                                              else next.delete(key);
                                              setMatchSelected(next);
                                            }}
                                          />
                                          <img src={m.media.coverImage?.large} alt="" loading="lazy" />
                                          <span>
                                            <strong>{m.media.title.english || m.media.title.romaji}</strong>
                                            <small>{t(statusName[m.status])} · {t("from")} {m.from}</small>
                                          </span>
                                        </label>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </details>
                            ) : null,
                          )}
                          {matchPlan.map(({ account: target, mismatches }) => {
                            const rows = mismatches.filter((m) => Object.keys(fixChange(m)).length);
                            if (!rows.length) return null;
                            const format = formatOf(target);
                            const describe = (status: Status, progress: number, score: number, m: (typeof rows)[number]) =>
                              [
                                m.diff.status && t(statusName[status]),
                                m.diff.progress && t("progress") + " " + progress,
                                m.diff.score && local.copyScores && showScore(score, format),
                              ].filter(Boolean).join(" · ");
                            return (
                              <details key={"fix" + target.provider + target.id} open>
                                <summary>
                                  {t("Different on")} {providerLabel(target)} ({target.name}): {rows.filter((m) => matchSelected.has(fixKey(target, m))).length} / {rows.length}
                                </summary>
                                <ul className="history-list">
                                  {rows.map((m) => {
                                    const key = fixKey(target, m);
                                    return (
                                      <li key={key}>
                                        <label>
                                          <input
                                            type="checkbox"
                                            checked={matchSelected.has(key)}
                                            onChange={(e) => {
                                              const next = new Set(matchSelected);
                                              // One direction per title: picking this row clears the others for the same title.
                                              for (const k of [...next]) if (k.startsWith("fix:") && k.split(":")[3] === String(m.media.id)) next.delete(k);
                                              if (e.target.checked) next.add(key);
                                              setMatchSelected(next);
                                            }}
                                          />
                                          <img src={m.media.coverImage?.large} alt="" loading="lazy" />
                                          <span>
                                            <strong>{m.media.title.english || m.media.title.romaji}</strong>
                                            <small>
                                              {describe(m.current.status, m.current.progress, m.current.score, m)} → {describe(m.status, m.progress, m.score, m)} ({t("from")} {m.from})
                                            </small>
                                          </span>
                                        </label>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </details>
                            );
                          })}
                          <div className="actions">
                            <button className="primary" disabled={!!busy || !matchSelected.size} onClick={() => void applyMatch()}>
                              {t("Apply selected")} ({matchSelected.size})
                            </button>
                            <button type="button" onClick={() => setMatchPlan(undefined)}>{t("Cancel")}</button>
                          </div>
                          <p className="empty">{t("Large lists take a while: the sites limit how fast AniRecall may write.")}</p>
                        </>
                      )}
                    </div>
                  )}
                  {(local.syncLog ?? []).length > 0 && (
                    <details className="sync-log">
                      <summary>
                        {t("Changes sent to your accounts")} · {(local.syncLog ?? []).filter((e) => !e.ok && !e.retried).length} {t("failed")}
                      </summary>
                      <ul className="history-list">
                        {(local.syncLog ?? []).slice(0, 60).map((e, i) => (
                          <li key={e.at + ":" + i} className={e.ok ? "" : e.retried ? "retried" : "failed"}>
                            <span>
                              <strong>{e.media.title.english || e.media.title.romaji}</strong>
                              <small>
                                {new Date(e.at).toLocaleString()} · {e.label} · {e.action === "add" ? t("added") : t("updated")}
                                {e.status ? " · " + t(statusName[e.status]) : ""}
                                {" · "}
                                {e.ok ? t("done") : e.retried ? t("retried") : t("failed") + ": " + (e.error ?? "")}
                              </small>
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="actions">
                        <button
                          className="primary"
                          disabled={!!busy || !(local.syncLog ?? []).some((e) => !e.ok && !e.retried)}
                          onClick={() => void retryFailed()}
                        >
                          {t("Retry failed")}
                        </button>
                        <button type="button" disabled={!!busy} onClick={() => void clearLog()}>
                          {t("Clear log")}
                        </button>
                      </div>
                    </details>
                  )}
                </section>
              )}
              <div className="columns">
                <section className="panel account-card">
                  <h2>AniList</h2>
                  <p>
                    Import a public profile, or connect your account to include
                    private titles and sync on desktop.
                  </p>
                  <form
                    className="actions"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void connectPublic();
                    }}
                  >
                    <label>
                      {t("Public username")}
                      <input
                        value={publicName}
                        onChange={(e) => setPublicName(e.target.value)}
                        required
                        maxLength={60}
                      />
                    </label>
                    <button disabled={!!busy || !publicName.trim()}>
                      {t("Import public list")}
                    </button>
                  </form>
                  {desktopApp() && (
                    <details className="account-setup">
                      <summary>{t("Sign in to AniList")}</summary>
                      <p>
                        Create your own client in{" "}
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            void task("Opening AniList", () =>
                              openUrl("https://anilist.co/settings/developer"),
                            )
                          }
                        >
                          {t("AniList developer settings")}
                        </button>
                        . Set its redirect URL to{" "}
                        <code>https://anilist.co/api/v2/oauth/pin</code>.
                      </p>
                      <div className="actions">
                        <label>
                          {t("Client ID")}
                          <input
                            inputMode="numeric"
                            value={client}
                            onChange={(e) => setClient(e.target.value)}
                          />
                        </label>
                        <button
                          disabled={!!busy || !/^\d+$/.test(client)}
                          onClick={() =>
                            void task("Opening AniList", () =>
                              openUrl(
                                "https://anilist.co/api/v2/oauth/authorize?client_id=" +
                                  client +
                                  "&response_type=token",
                              ),
                            )
                          }
                        >
                          {t("Authorize in browser")}
                        </button>
                      </div>
                      <form
                        className="actions"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void connect();
                        }}
                      >
                        <label>
                          {t("Access token")}
                          <input
                            type="password"
                            autoComplete="off"
                            value={secret}
                            onChange={(e) => setSecret(e.target.value)}
                            required
                          />
                        </label>
                        <button
                          className="primary"
                          disabled={!!busy || !secret.trim()}
                        >
                          {t("Connect AniList")}
                        </button>
                      </form>
                    </details>
                  )}
                </section>
                <section className="panel account-card">
                  <h2>MyAnimeList</h2>
                  <p>
                    Sign in with your own MyAnimeList application to import the
                    full list and sync confirmed changes on desktop.
                  </p>
                  {desktopApp() ? (
                    <details className="account-setup">
                      <summary>{t("Sign in to MyAnimeList")}</summary>
                      <p>
                        Register a public client under{" "}
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            void task("Opening MyAnimeList", () =>
                              openUrl("https://myanimelist.net/apiconfig"),
                            )
                          }
                        >
                          {t("MyAnimeList API configuration")}
                        </button>{" "}
                        and set its redirect URL to{" "}
                        <code>http://localhost:42873/callback</code>.
                      </p>
                      <form
                        className="actions"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void connectMal();
                        }}
                      >
                        <label>
                          {t("Client ID")}
                          <input
                            value={malClient}
                            onChange={(e) => setMalClient(e.target.value)}
                            required
                            autoComplete="off"
                          />
                        </label>
                        <button
                          className="primary"
                          disabled={!!busy || !malClient.trim()}
                        >
                          {t("Connect MyAnimeList")}
                        </button>
                      </form>
                    </details>
                  ) : (
                    <p>{t("Available in the Windows app.")}</p>
                  )}
                </section>
              </div>
              <div className="columns">
                <section className="panel account-card">
                  <h2>Kitsu</h2>
                  <p>
                    Import a public Kitsu library (anime or manga). Import
                    only: your reviews stay in AniRecall.
                  </p>
                  <form
                    className="actions"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void connectKitsu();
                    }}
                  >
                    <label>
                      {t("Kitsu username")}
                      <input
                        value={kitsuName}
                        onChange={(e) => setKitsuName(e.target.value)}
                        required
                        maxLength={60}
                      />
                    </label>
                    <button disabled={!!busy || !kitsuName.trim()}>
                      {t("Import Kitsu list")}
                    </button>
                  </form>
                </section>
                {desktopApp() && (
                  <section className="panel account-card">
                    <h2>Simkl</h2>
                    <p>
                      Import your Simkl anime list. Create a free app in{" "}
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          void task("Opening Simkl", () =>
                            openUrl("https://simkl.com/settings/developer/"),
                          )
                        }
                      >
                        {t("Simkl developer settings")}
                      </button>{" "}
                      and paste its client ID. Import only.
                    </p>
                    <div className="actions">
                      <label>
                        {t("Client ID")}
                        <input
                          value={simklClient}
                          onChange={(e) => setSimklClient(e.target.value)}
                        />
                      </label>
                      <button
                        disabled={!!busy || simklClient.trim().length < 20}
                        onClick={() => void connectSimkl()}
                      >
                        {t("Connect Simkl")}
                      </button>
                    </div>
                    {simklCode && (
                      <p className="message" role="status">
                        {t("Enter the code")} <strong>{simklCode}</strong> on the
                        Simkl page that just opened. This page continues by
                        itself.
                      </p>
                    )}
                  </section>
                )}
              </div>
              <section className="panel history-import">
                <h2>{t("Import watch history")}</h2>
                <p>
                  {t("Upload your Netflix or Crunchyroll viewing history. AniRecall finds the anime in it that are missing from your list, and you choose which to mark as watched.")}
                </p>
                <details className="setup-guide">
                  <summary>{t("Where do I get the file?")}</summary>
                  <ul>
                    <li><strong>Netflix:</strong> {t("Account → Profile → Viewing activity → Download all (NetflixViewingHistory.csv).")}</li>
                    <li><strong>Crunchyroll:</strong> {t("Request your data in Crunchyroll's privacy settings, then upload the watch history CSV or JSON from the download.")}</li>
                  </ul>
                </details>
                <div className="actions">
                  <label className="file-button">
                    <input
                      type="file"
                      accept=".csv,.json,text/csv,application/json"
                      disabled={!!busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void importHistory(file);
                      }}
                    />
                    <span>{t("Choose history file")}</span>
                  </label>
                </div>
                {historyMatches && (
                  <div className="history-results">
                    <p role="status">
                      {historyMatches.total} {t("series in the file")} · {historyMatches.matched} {t("found on AniList")} · {historyMatches.matches.length} {t("missing from your list")}
                    </p>
                    {historyMatches.matches.length > 0 && (
                      <>
                        <ul className="history-list">
                          {historyMatches.matches.map(({ media, episodes, name }) => (
                            <li key={media.id}>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={historySelected.has(media.id)}
                                  onChange={(event) => {
                                    const next = new Set(historySelected);
                                    if (event.target.checked) next.add(media.id);
                                    else next.delete(media.id);
                                    setHistorySelected(next);
                                  }}
                                />
                                <img src={media.coverImage?.large} alt="" loading="lazy" />
                                <span>
                                  <strong>{media.title.english || media.title.romaji}</strong>
                                  <small>{name} · {episodes} {t(episodes === 1 ? "episode in history" : "episodes in history")}</small>
                                </span>
                              </label>
                            </li>
                          ))}
                        </ul>
                        <div className="actions">
                          <button className="primary" disabled={!!busy || !historySelected.size} onClick={() => void applyHistory()}>
                            {t("Mark as watched")} ({historySelected.size})
                          </button>
                          <button type="button" onClick={() => setHistoryMatches(undefined)}>{t("Cancel")}</button>
                        </div>
                        <p className="empty">{t("Marked titles go to Pending Sync. Nothing is sent until you confirm there.")}</p>
                      </>
                    )}
                  </div>
                )}
              </section>
              <section className="panel">
                <h2>{t("Your data")}</h2>
                <p>
                  {t("Sign-ins are kept in your system's secure credential store. Reviews and pending changes are stored separately for each account on this device. Sync sends previewed changes to the selected provider only after you confirm.")}
                </p>
              </section>
            </div>
  );
}

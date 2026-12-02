import { t } from "../i18n";
import { openUrl } from "@tauri-apps/plugin-opener";
import { desktopApp } from "../shared";
import type { AppCtx } from "../useAppState";

export function Accounts({ ctx }: { ctx: AppCtx }) {
  const { busy, token, client, setClient, malClient, setMalClient, publicName, setPublicName, kitsuName, setKitsuName, simklClient, setSimklClient, simklCode, connectKitsu, connectSimkl, importHistory, applyHistory, historyMatches, setHistoryMatches, historySelected, setHistorySelected, secret, setSecret, task, connectPublic, connectMal, disconnect, account, providerName, connect, listButton } = ctx;
  return (
    <div className="account-page">
              {account && (
                <section className="panel current-account">
                  <h2>{account.name}</h2>
                  <p>
                    {providerName} · {token ? "Sync enabled" : "Public import"}
                  </p>
                  {listButton(t("Sign out"), () => void disconnect())}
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

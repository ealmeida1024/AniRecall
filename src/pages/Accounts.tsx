import { t } from "../i18n";
import { openUrl } from "@tauri-apps/plugin-opener";
import { desktopApp } from "../shared";
import type { AppCtx } from "../useAppState";

export function Accounts({ ctx }: { ctx: AppCtx }) {
  const { page, busy, token, client, setClient, malClient, setMalClient, publicName, setPublicName, kitsuName, setKitsuName, simklClient, setSimklClient, simklCode, connectKitsu, connectSimkl, secret, setSecret, selected, task, connectPublic, connectMal, disconnect, account, providerName, summary, current, card, sync, connect, listButton } = ctx;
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
                          AniList developer settings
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
                          Authorize in browser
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
                          Access token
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
                          Connect AniList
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
                          MyAnimeList API configuration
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
                          Connect MyAnimeList
                        </button>
                      </form>
                    </details>
                  ) : (
                    <p>Available in the Windows app.</p>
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
                        Simkl developer settings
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
                        Enter the code <strong>{simklCode}</strong> on the
                        Simkl page that just opened. This page continues by
                        itself.
                      </p>
                    )}
                  </section>
                )}
              </div>
              <section className="panel">
                <h2>{t("Your data")}</h2>
                <p>
                  Credentials are stored in Windows Credential Manager. Reviews
                  and pending changes are stored separately for each account on
                  this device. Sync sends previewed changes to the selected
                  provider after confirmation.
                </p>
              </section>
            </div>
  );
}

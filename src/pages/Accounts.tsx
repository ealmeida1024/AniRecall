import { openUrl } from "@tauri-apps/plugin-opener";
import { desktopApp } from "../shared";
import type { AppCtx } from "../useAppState";

export function Accounts({ ctx }: { ctx: AppCtx }) {
  const { page, busy, token, client, setClient, malClient, setMalClient, publicName, setPublicName, secret, setSecret, selected, task, connectPublic, connectMal, disconnect, account, providerName, summary, current, card, sync, connect, listButton } = ctx;
  return (
    <div className="account-page">
              {account && (
                <section className="panel current-account">
                  <h2>{account.name}</h2>
                  <p>
                    {providerName} · {token ? "Sync enabled" : "Public import"}
                  </p>
                  {listButton("Sign out", () => void disconnect())}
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
                      Public username
                      <input
                        value={publicName}
                        onChange={(e) => setPublicName(e.target.value)}
                        required
                        maxLength={60}
                      />
                    </label>
                    <button disabled={!!busy || !publicName.trim()}>
                      Import public list
                    </button>
                  </form>
                  {desktopApp() && (
                    <details className="account-setup">
                      <summary>Sign in to AniList</summary>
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
                          Client ID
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
                      <summary>Sign in to MyAnimeList</summary>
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
                          Client ID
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
              <section className="panel">
                <h2>Your data</h2>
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

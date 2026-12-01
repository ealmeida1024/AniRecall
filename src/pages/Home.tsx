import { ChevronRight, Compass, Layers } from "lucide-react";
import { statuses } from "../core";
import type { AppCtx } from "../useAppState";

export function Home({ ctx }: { ctx: AppCtx }) {
  const { manga, mediaNoun, statusLabel, ready, busy, size, snapshot, entries, summary, pickPage, refreshButton, canDiscover } = ctx;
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
                    Find the {mediaNoun}
                    <br />
                    you remember.
                  </h2>
                  <p>
                    {manga
                      ? "Recover series, spin-offs and stories missing from your reading list."
                      : "Recover seasons, films and stories missing from your list."}
                  </p>
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={!canDiscover || !!busy}
                      onClick={() => pickPage("franchise")}
                    >
                      <Layers size={18} />
                      {"Recover franchises"}
                      <ChevronRight size={16} />
                    </button>
                    <button
                      disabled={!canDiscover || !!busy}
                      onClick={() => pickPage("smart")}
                    >
                      <Compass size={17} />
                      {"Discover " + mediaNoun}
                    </button>
                  </div>
                </div>
              </section>
              {!ready && (
                <section className="panel onboarding">
                  <h2>{"Your list comes first"}</h2>
                  <p>
                    {"Import or sign in to your library to unlock discovery."}
                  </p>
                  {!busy && <div className="actions">{refreshButton}</div>}
                </section>
              )}
              {ready && <div className="metrics">
                {summary.map(([s, n]) => (
                  <div className="panel" key={s}>
                    <small>{s}</small>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>}
              {snapshot && (
                <section className="panel">
                  <h2>{"Last complete import"}</h2>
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

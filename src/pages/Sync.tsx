import { t } from "../i18n";
import { title } from "../core";
import { statusName, ep } from "../shared";
import type { AppCtx } from "../useAppState";

export function PendingSync({ ctx }: { ctx: AppCtx }) {
  const { local, manga, progressUnit, statusLabel, ready, busy, token, setConfirm, account, providerName, queue, undo, sync } = ctx;
  return (
    <>
              <section className="panel">
                <h2>{"Preview"}</h2>
                <p>
                  Every title is checked on {providerName} before it is added.
                </p>
                {!token && (
                  <p>{t("Connect your account in Accounts to synchronize.")}</p>
                )}
                {queue.map((r) => (
                  <div className="row" key={r.media.id}>
                    <strong>{title(r.media)}</strong>
                    <span>
                      {r.decision === "watched"
                        ? statusName.COMPLETED
                        : r.status
                          ? statusLabel(r.status)
                          : ""}{" "}
                      ·{" "}
                      {r.decision === "watched"
                        ? ep(
                            (manga ? r.media.chapters : r.media.episodes) ??
                              null,
                          )
                        : r.progress}{" "}
                      {progressUnit}
                    </span>
                  </div>
                ))}
                <button
                  className="primary"
                  disabled={!token || !ready || !queue.length || !!busy}
                  onClick={() => setConfirm("sync")}
                >
                  {t("Review confirmation")}
                </button>
              </section>
              <section className="panel">
                <h2>{t("Sync log")}</h2>
                {local.audit.length === 0 && (
                  <p className="empty">
                    Nothing synced yet. Titles you sync appear here, and you
                    can undo each one.
                  </p>
                )}
                {[...local.audit].reverse().map((a) => (
                  <div className="row" key={a.entryId}>
                    <span>
                      {local.reviews[a.mediaId]
                        ? title(local.reviews[a.mediaId].media)
                        : a.mediaId}{" "}
                      · {new Date(a.at).toLocaleString()}
                    </span>
                    {a.undone ? (
                      "Removed"
                    ) : (
                      <button
                        disabled={!ready || !token || !!busy}
                        onClick={() => setConfirm(a.entryId)}
                      >
                        {"Undo addition"}
                      </button>
                    )}
                  </div>
                ))}
              </section>
            </>
  );
}

import { t } from "../i18n";
import { Film } from "lucide-react";
import { title } from "../core";
import { Modal, nav, cleanSynopsis } from "../shared";
import type { AppCtx } from "../useAppState";

export function BlacklistDialog({ ctx }: { ctx: AppCtx }) {
  const { busy, blacklistTarget, setBlacklistTarget, entries, reviews, queue, available, blacklistSeries, sync } = ctx;
  return (
    <Modal onClose={() => setBlacklistTarget(undefined)}>
              <h2>Blacklist this series?</h2>
              <p>
                Hide {title(blacklistTarget!)} and related franchise entries from
                discovery. Your reviews and sync queue stay available.
              </p>
              <button
                className="primary"
                disabled={!!busy}
                onClick={() => void blacklistSeries(blacklistTarget!)}
              >
                Blacklist series
              </button>
            </Modal>
  );
}

export function ChooseMediaDialog({ ctx }: { ctx: AppCtx }) {
  const { manga, chooseMediaFor, setChooseMediaFor, selectMediaKind } = ctx;
  return (
    <Modal
              onClose={() => setChooseMediaFor(undefined)}
              className="library-dialog"
              labelledBy="library-dialog-title"
              hideCancel
            >
              <h2 id="library-dialog-title">{t("Choose a library")}</h2>
              <p>{nav.find(([key]) => key === chooseMediaFor)?.[1]}</p>
              <div className="library-panels">
                <button type="button" className="library-panel"
                  onClick={() => selectMediaKind("ANIME", chooseMediaFor!)}>
                  <span className="library-panel-art library-film" aria-hidden="true">
                    <img loading="lazy" decoding="async" src="https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg" alt=""
                      onError={(event) => { event.currentTarget.hidden = true; }} />
                    <img loading="lazy" decoding="async" src="https://s4.anilist.co/file/anilistcdn/media/anime/banner/171018-SpwPNAduszXl.jpg" alt=""
                      onError={(event) => { event.currentTarget.hidden = true; }} />
                  </span>
                  <span className="library-panel-label">{t("Anime")}</span>
                </button>
                <button type="button" className="library-panel"
                  onClick={() => selectMediaKind("MANGA", chooseMediaFor!)}>
                  <span className="library-panel-art library-print" aria-hidden="true">
                    <img decoding="async" src="/brand/library-manga.jpg" alt="" />
                  </span>
                  <span className="library-panel-label">{t("Manga")}</span>
                </button>
              </div>
            </Modal>
  );
}

export function ReviewHistoryDialog({ ctx }: { ctx: AppCtx }) {
  const { busy, count, setHistoryOpen, history, undo } = ctx;
  return (
    <Modal onClose={() => setHistoryOpen(false)}>
              <h2>{t("Review history")}</h2>
              <p>
                Choose a title to undo it and the unsynced decisions made after
                it.
              </p>
              <div className="review-history">
                {history.map(({ index, media, count }, position) => (
                  <div className="row" key={index}>
                    <span>
                      <strong>{title(media)}</strong>
                      {count > 1 && <small> · {count} titles</small>}
                    </span>
                    <button disabled={!!busy} onClick={() => void undo(index)}>
                      Undo {position + 1} {position === 0 ? "step" : "steps"}
                    </button>
                  </div>
                ))}
              </div>
            </Modal>
  );
}

export function DetailsDialog({ ctx }: { ctx: AppCtx }) {
  const { busy, size, detailMedia, detailsOpen, setDetailsOpen, available } = ctx;
  return (
    <Modal onClose={() => setDetailsOpen(undefined)}>
              <h2>{title(detailsOpen!)}</h2>
              <div
                className="details-content"
                tabIndex={0}
                aria-label="Title details"
              >
                <h3>{t("Synopsis")}</h3>
                <div className="full-synopsis">
                  {cleanSynopsis(
                    detailMedia?.id === detailsOpen!.id
                      ? detailMedia.description
                      : undefined,
                  ) ||
                    cleanSynopsis(detailsOpen!.description) ||
                    "No synopsis is available for this title."}
                </div>
                {detailMedia?.id === detailsOpen!.id ? (
                  <>
                    {!!detailMedia.synonyms?.length && (
                      <p>{detailMedia.synonyms.join(" · ")}</p>
                    )}
                    <div className="chips">
                      {detailMedia.tags
                        ?.filter(
                          (tag) => !tag.isMediaSpoiler && !tag.isGeneralSpoiler,
                        )
                        .slice(0, 8)
                        .map((tag) => (
                          <span key={tag.name}>{tag.name}</span>
                        ))}
                    </div>
                    <h3>{t("Characters")}</h3>
                    {detailMedia.characters?.nodes.length ? (
                      <div className="character-portraits">
                        {detailMedia.characters.nodes.map(
                          (character, index) => {
                            const name =
                              character.name?.full ||
                              character.name?.native ||
                              "Unknown character";
                            const image =
                              character.image?.large || character.image?.medium;
                            return (
                              <figure key={index}>
                                {image ? (
                                  <img
                                    src={image}
                                    alt=""
                                    width={66}
                                    height={86}
                                    loading="lazy"
                                    decoding="async"
                                  />
                                ) : (
                                  <Film size={24} />
                                )}
                                <figcaption>{name}</figcaption>
                              </figure>
                            );
                          },
                        )}
                      </div>
                    ) : (
                      <p>No character portraits are available.</p>
                    )}
                  </>
                ) : (
                  <p>
                    {busy
                      ? "Loading characters and details…"
                      : "Details could not be loaded."}
                  </p>
                )}
              </div>
            </Modal>
  );
}

export function ResetDialog({ ctx }: { ctx: AppCtx }) {
  const { busy, setConfirm, reviews, resetHistory } = ctx;
  return (
    <Modal onClose={() => setConfirm(undefined)}>
              <h2>Reset skipped and rejected titles?</h2>
              <p>
                Previously skipped or rejected titles can appear in discovery
                again.
              </p>
              <button
                disabled={!!busy}
                className="primary"
                onClick={() => void resetHistory()}
              >
                Clear these reviews
              </button>
            </Modal>
  );
}

export function ConfirmDialog({ ctx }: { ctx: AppCtx }) {
  const { busy, confirm, setConfirm, providerName, sync, undoRemote } = ctx;
  return (
    <Modal onClose={() => setConfirm(undefined)}>
              <h2>
                {confirm === "sync" ? "Confirm additions" : "Confirm removal"}
              </h2>
              <p>
                {confirm === "sync"
                  ? `Add the titles in this preview to ${providerName}?`
                  : "Remove this AniRecall-created entry if it is unchanged?"}
              </p>
              <button
                disabled={!!busy}
                className="primary"
                onClick={() =>
                  void (confirm === "sync" ? sync() : undoRemote(confirm as number))
                }
              >
                {t("Confirm")}
              </button>
            </Modal>
  );
}

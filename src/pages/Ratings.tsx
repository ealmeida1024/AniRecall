import { t } from "../i18n";
import { title } from "../core";
import { isMobile, reviewTitleVariants, Modal } from "../shared";
import type { AppCtx } from "../useAppState";

export function RatingReview({ ctx }: { ctx: AppCtx }) {
  const { manga, statusLabel, state, busy, token, setRatingConfirm, update, task, account, available, reviewed, current, card, ratingKey, canRate, ratings, ratingTitle, pendingRatings, recordRating, previousRating, sync, connect } = ctx;
  return (
    <section className="panel rating-review">
              <p>
                {t(manga
                  ? "Rate unscored manga you're reading or have finished."
                  : "Rate unscored anime you're watching or have finished.")}
              </p>
              {!canRate && (
                <p>{t("Refresh or connect your library to start rating.")}</p>
              )}
              {canRate && ratingTitle && (
                <div className="rating-card">
                  <div className="rating-art">
                    {ratingTitle.media.coverImage?.large && (
                      <img alt="" src={ratingTitle.media.coverImage.large} />
                    )}
                  </div>
                  <div>
                    <p className="metadata">
                      {statusLabel(ratingTitle.status)} · {ratingTitle.progress}{" "}
                      {(manga ? "chapter" : "episode") + (ratingTitle.progress === 1 ? "" : "s") + " logged"}
                    </p>
                    <h2>{reviewTitleVariants(ratingTitle.media).primary}</h2>
                    <div
                      className="actions rating-scores"
                      role="group"
                      aria-label="Score out of 10"
                    >
                      {Array.from({ length: 10 }, (_, i) => i + 1).map(
                        (score) => (
                          <button
                            key={score}
                            disabled={!!busy}
                            onClick={() => recordRating(score)}
                            aria-label={score + " out of 10"}
                          >
                            {score}
                          </button>
                        ),
                      )}
                    </div>
                    <div className="actions">
                      <button
                        disabled={
                          !!busy || !ratings.length || ratings.at(-1)?.applied
                        }
                        onClick={previousRating}
                      >
                        {t("Previous title")}
                      </button>
                      <button
                        disabled={!!busy}
                        onClick={() => recordRating(null)}
                      >
                        {t("Skip")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {canRate && !ratingTitle && (
                <p>
                  All available unrated titles have been reviewed or skipped.
                </p>
              )}
              {canRate &&
                !ratingTitle &&
                ratings.length > 0 &&
                !ratings.at(-1)?.applied && (
                  <button disabled={!!busy} onClick={previousRating}>
                    {t("Previous title")}
                  </button>
                )}
              <div className="actions">
                {ratings.some((rating) => rating.score === null) && (
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      void task("Restoring skipped titles", async () => {
                        const current = state.current;
                        await update({
                          ...current,
                          [ratingKey]: current[ratingKey]?.filter(
                            (item) => item.score !== null,
                          ),
                        });
                      })
                    }
                  >
                    Review skipped titles again
                  </button>
                )}
                <button
                  disabled={
                    !!busy || !canRate || !token || !pendingRatings.length
                  }
                  onClick={() => setRatingConfirm(true)}
                >
                  Review rating sync ({pendingRatings.length})
                </button>
              </div>
              {!!pendingRatings.length && !token && (
                <p>
                  {isMobile
                    ? "Scores are saved locally on Android."
                    : "Connect your account to sync your saved scores."}
                </p>
              )}
            </section>
  );
}

export function RatingConfirm({ ctx }: { ctx: AppCtx }) {
  const { setRatingConfirm, providerName, entries, ratingSnapshot, ratings, pendingRatings, syncRatings, sync } = ctx;
  return (
    <Modal onClose={() => setRatingConfirm(false)}>
              <h2>Sync ratings to {providerName}?</h2>
              <p>Only scores on still-unrated entries are updated.</p>
              <ul className="details-content">
                {pendingRatings.map((rating) => (
                  <li key={rating.mediaId}>
                    {ratingSnapshot?.entries[rating.mediaId]
                      ? title(ratingSnapshot.entries[rating.mediaId].media)
                      : "Title " + rating.mediaId}{" "}
                    · {rating.score}/10
                  </li>
                ))}
              </ul>
              <button className="primary" onClick={() => void syncRatings()}>
                Confirm rating sync
              </button>
            </Modal>
  );
}

import {
  addRemote,
  assertViewer,
  graph,
  remoteEntry,
  removeRemote,
  signature,
  type Graph,
} from "./api";
import {
  pending,
  released,
  type Audit,
  listedOn,
  type Review,
  type Snapshot,
} from "./core";

export function reviewWrite(review: Review) {
  const { media } = review;
  if (!released(media) || !pending(review))
    throw new Error("This title is ineligible for synchronization.");
  const status =
    review.decision === "watched"
      ? "COMPLETED"
      : review.decision === "watching"
        ? "CURRENT"
        : review.decision === "planning"
          ? "PLANNING"
          : review.decision === "dropped"
            ? "DROPPED"
            : review.status;
  const total =
    (media.type === "MANGA" ? media.chapters : media.episodes) ?? null;
  const progress =
    review.decision === "watched"
      ? (total ?? undefined)
      : review.decision === "watching"
        ? (review.progress ?? 0)
        : review.decision === "planning" || review.decision === "dropped"
          ? 0
          : review.progress;
  if (
    review.decision === "watching" &&
    (!Number.isSafeInteger(progress) ||
      progress! < 0 ||
      (total !== null && progress! > total))
  ) {
    throw new Error("A watching entry needs valid progress.");
  }
  if (
    !status ||
    (review.decision === "partial" &&
      (!["CURRENT", "DROPPED", "PAUSED"].includes(status) ||
        !Number.isSafeInteger(progress) ||
        progress! < 1))
  ) {
    throw new Error("A partial entry needs a valid status and progress.");
  }
  if (review.decision === "partial" && total !== null && progress! > total)
    throw new Error(`Progress exceeds the ${media.type === "MANGA" ? "chapter" : "episode"} count.`);
  return { status, progress };
}

/** AniList exposes upserts, so check both the collection and the individual entry. */
export async function syncAddition(
  snapshot: Snapshot,
  review: Review,
  request: Graph = graph,
  verifiedViewer = false,
): Promise<Audit | undefined> {
  const { media } = review;
  if (listedOn(snapshot, media)) return;
  const { status, progress } = reviewWrite(review);
  if (!verifiedViewer) await assertViewer(snapshot.id, request);
  if (await remoteEntry(media.id, request)) return;
  const result = await addRemote(media.id, status, progress, request);
  if (result.mediaId !== media.id)
    throw new Error("AniList returned an unexpected title.");
  return {
    mediaId: media.id,
    entryId: result.id,
    signature: signature(result),
    at: Date.now(),
  };
}
export async function syncRemoval(
  snapshot: Snapshot,
  item: Audit,
  request: Graph = graph,
) {
  if (item.undone || snapshot.entries[item.mediaId]?.id !== item.entryId)
    throw new Error("The entry no longer matches the original addition.");
  await assertViewer(snapshot.id, request);
  const remote = await remoteEntry(item.mediaId, request);
  if (!remote || signature(remote) !== item.signature)
    throw new Error("The entry has changed.");
  await removeRemote(item.entryId, request);
}

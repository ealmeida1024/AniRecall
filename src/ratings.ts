import { credentialGraph } from "./api";
import type { Account, Entry } from "./core";
import { rateMal, unrateMal } from "./mal";

export type Rating = {
  mediaId: number;
  score: number | null;
  applied?: boolean;
};

/** Statuses worth rating: something you are watching/reading or have finished. */
export const ratableStatuses = ["CURRENT", "COMPLETED", "REPEATING"] as const;
export const needsRating = (entry: Entry) =>
  (entry.score100 ?? entry.score ?? 0) === 0 &&
  (ratableStatuses as readonly string[]).includes(entry.status);

export async function applyRating(
  account: Account,
  entry: Entry,
  score: number,
) {
  if (
    !Number.isInteger(score) ||
    score < 1 ||
    score > 10 ||
    !needsRating(entry)
  )
    throw new Error("Only unrated entries can receive a score from 1 to 10.");
  if (account.provider === "mal") {
    await rateMal(
      account,
      entry.id,
      score,
      undefined,
      entry.media?.type === "MANGA" ? "MANGA" : "ANIME",
    );
    return;
  }

  const request = credentialGraph(account.credential);
  const checked = await request<{
    Viewer?: { id: number };
    MediaList?: { id: number; score: number };
  }>(
    `query($user:Int!,$media:Int!){Viewer{id} MediaList(userId:$user,mediaId:$media,type:${entry.media?.type === "MANGA" ? "MANGA" : "ANIME"}){id score(format:POINT_100)}}`,
    { user: account.id, media: entry.mediaId },
    true,
  );
  if (
    checked.Viewer?.id !== account.id ||
    checked.MediaList?.id !== entry.id ||
    checked.MediaList.score !== 0
  )
    throw new Error("The AniList entry changed before it could be rated.");
  const result = await request<{
    SaveMediaListEntry?: { id: number; score: number };
  }>(
    "mutation($id:Int!,$score:Int!){SaveMediaListEntry(id:$id,scoreRaw:$score){id score(format:POINT_100)}}",
    { id: entry.id, score: score * 10 },
    true,
  );
  if (
    result.SaveMediaListEntry?.id !== entry.id ||
    result.SaveMediaListEntry.score !== score * 10
  )
    throw new Error("AniList did not confirm the rating.");
}

/** Undo a synced rating: set the score back to "no score", only if it is still the score AniRecall wrote. */
export async function undoRating(account: Account, entry: Entry, score: number) {
  const manga = entry.media?.type === "MANGA";
  if (account.provider === "mal") {
    await unrateMal(account, entry.id, score, undefined, manga ? "MANGA" : "ANIME");
    return;
  }
  const request = credentialGraph(account.credential);
  const checked = await request<{
    Viewer?: { id: number };
    MediaList?: { id: number; score: number };
  }>(
    `query($user:Int!,$media:Int!){Viewer{id} MediaList(userId:$user,mediaId:$media,type:${manga ? "MANGA" : "ANIME"}){id score(format:POINT_100)}}`,
    { user: account.id, media: entry.mediaId },
    true,
  );
  if (checked.Viewer?.id !== account.id || checked.MediaList?.id !== entry.id)
    throw new Error("The AniList entry changed since the sync.");
  if (checked.MediaList.score !== score * 10)
    throw new Error("The score on AniList was changed since the sync, so it was left as it is.");
  const result = await request<{ SaveMediaListEntry?: { id: number; score: number } }>(
    "mutation($id:Int!){SaveMediaListEntry(id:$id,scoreRaw:0){id score(format:POINT_100)}}",
    { id: entry.id },
    true,
  );
  if (result.SaveMediaListEntry?.id !== entry.id || result.SaveMediaListEntry.score !== 0)
    throw new Error("AniList did not confirm removing the score.");
}

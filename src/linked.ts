// Writing to linked accounts and comparing lists across them.
import { addRemote, assertViewer, credentialGraph, remoteEntry } from "./api";
import { addMal } from "./mal";
import { simklAddToList } from "./providers";
import { type Account, type Media, type MediaKind, type Snapshot, type Status } from "./core";

/** Accounts AniRecall can write to: signed-in AniList/MyAnimeList, or Simkl. Kitsu is import-only. */
export const writable = (account: Account) =>
  account.provider === "anilist" || account.provider === "mal"
    ? !!account.credential
    : account.provider === "simkl"
      ? !!account.credential && !!account.clientId
      : false;

const decisionFor = (status: Status) =>
  status === "CURRENT" || status === "REPEATING" ? "watching" : status === "PLANNING" ? "planning" : status === "DROPPED" ? "dropped" : "watched";

/** Check once per batch that the stored sign-in still belongs to this account. */
export async function verifyAccount(account: Account, snapshot: Snapshot) {
  if (account.provider === "anilist") await assertViewer(snapshot.id, credentialGraph(account.credential));
}

/**
 * Add one title to an account with the given status. Returns true when it was added,
 * false when it was already there or the site has no matching entry.
 */
export async function writeTitle(
  account: Account,
  snapshot: Snapshot,
  media: Media,
  status: Status,
  progress: number | undefined,
): Promise<boolean> {
  if (account.provider === "anilist") {
    const request = credentialGraph(account.credential);
    if (await remoteEntry(media.id, request)) return false;
    await addRemote(media.id, status, progress, request);
    return true;
  }
  if (account.provider === "mal") {
    if (!media.idMal) return false;
    const review = { media, decision: decisionFor(status), at: Date.now() } as Parameters<typeof addMal>[2];
    return !!(await addMal(account, snapshot, review, status, progress, undefined, true));
  }
  if (account.provider === "simkl") {
    if (media.type === "MANGA") return false;
    return simklAddToList(account.clientId ?? "", account.credential ?? "", media, status);
  }
  return false;
}

export type Missing = { media: Media; status: Status; progress: number; from: string };

/**
 * Titles that other lists have but `target` doesn't. Each title is taken once, from the
 * first list (main account first) that has it.
 */
export function missingFor(target: Snapshot, sources: { name: string; snapshot: Snapshot }[], kind: MediaKind) {
  const out: Missing[] = [];
  const seen = new Set<number>();
  for (const { name, snapshot } of sources) {
    if (snapshot === target) continue;
    for (const entry of Object.values(snapshot.entries)) {
      const media = entry.media;
      if (media.id <= 0 || seen.has(media.id) || (media.type ?? "ANIME") !== kind) continue;
      if (target.entries[media.id]) continue;
      if (target.provider === "mal" && media.idMal && target.malIds?.[media.idMal]) continue;
      seen.add(media.id);
      out.push({ media, status: entry.status, progress: entry.progress ?? 0, from: name });
    }
  }
  return out.sort((a, b) => (a.media.title.english || a.media.title.romaji).localeCompare(b.media.title.english || b.media.title.romaji));
}

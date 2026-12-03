// Writing to linked accounts and comparing lists across them.
import { addRemote, assertViewer, credentialGraph, remoteEntry, saveRemote } from "./api";
import { addMal, setMalEntry } from "./mal";
import { simklAddToList, simklRate } from "./providers";
import { formatOf, sameScore, score100, toScale, writeValue } from "./scores";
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

export type Missing = { media: Media; status: Status; progress: number; score: number; from: string };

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
      out.push({ media, status: entry.status, progress: entry.progress ?? 0, score: score100(entry), from: name });
    }
  }
  return out.sort((a, b) => (a.media.title.english || a.media.title.romaji).localeCompare(b.media.title.english || b.media.title.romaji));
}

/**
 * Change an entry that is already on the account (or add it): status, progress and/or score.
 * `score` is on the 0-100 base and is converted to the account's own scale before sending.
 * Simkl can't take progress from here, so only its status and rating change.
 */
export async function updateTitle(
  account: Account,
  media: Media,
  change: { status?: Status; progress?: number; score?: number },
) {
  const format = formatOf(account);
  if (account.provider === "anilist") {
    await saveRemote(
      media.id,
      { status: change.status, progress: change.progress, scoreRaw: change.score === undefined ? undefined : writeValue(change.score, format) },
      credentialGraph(account.credential),
    );
    return;
  }
  if (account.provider === "mal") {
    await setMalEntry(account, media, {
      status: change.status,
      progress: change.progress,
      score: change.score === undefined ? undefined : toScale(change.score, format),
    });
    return;
  }
  if (account.provider === "simkl") {
    if (media.type === "MANGA") throw new Error("Simkl has no manga lists.");
    const key = account.credential ?? "";
    const client = account.clientId ?? "";
    if (change.status && !(await simklAddToList(client, key, media, change.status)))
      throw new Error("Simkl couldn't find this title.");
    if (change.score !== undefined) await simklRate(client, key, media, toScale(change.score, format));
    return;
  }
  throw new Error("This account is import-only.");
}

export type Mismatch = {
  media: Media;
  /** Where the wanted values come from. */
  from: string;
  status: Status;
  progress: number;
  score: number;
  current: { status: Status; progress: number; score: number };
  diff: { status: boolean; progress: boolean; score: boolean };
};

/**
 * Titles on both `target` and another list that disagree on status, progress or score.
 * Scores are compared on the target's scale, so 8/10 and 80/100 count as the same.
 * One row per title and other list; the person picks which way each one goes.
 */
export function mismatchesFor(
  target: { account: Account; snapshot: Snapshot },
  sources: { name: string; snapshot: Snapshot }[],
  kind: MediaKind,
) {
  const format = formatOf(target.account);
  const simkl = target.account.provider === "simkl";
  const out: Mismatch[] = [];
  for (const { name, snapshot } of sources) {
    if (snapshot === target.snapshot) continue;
    for (const entry of Object.values(snapshot.entries)) {
      const media = entry.media;
      if (media.id <= 0 || (media.type ?? "ANIME") !== kind) continue;
      const mine = target.snapshot.entries[media.id];
      if (!mine) continue;
      const theirs = score100(entry);
      const diff = {
        status: mine.status !== entry.status,
        progress: !simkl && (mine.progress ?? 0) !== (entry.progress ?? 0),
        score: theirs > 0 && !sameScore(theirs, score100(mine), format),
      };
      if (!diff.status && !diff.progress && !diff.score) continue;
      out.push({
        media,
        from: name,
        status: entry.status,
        progress: entry.progress ?? 0,
        score: theirs,
        current: { status: mine.status, progress: mine.progress ?? 0, score: score100(mine) },
        diff,
      });
    }
  }
  return out.sort((a, b) => (a.media.title.english || a.media.title.romaji).localeCompare(b.media.title.english || b.media.title.romaji));
}

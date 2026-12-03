import { invoke } from "@tauri-apps/api/core";
import { animeByMalIds, signature } from "./api";
import {
  listedOn,
  pending,
  released,
  type Account,
  type Audit,
  type Media,
  type Review,
  type Snapshot,
  type MediaKind,
  type Status,
} from "./core";

type ListStatus = Record<string, unknown> & {
  status: string;
  score?: number;
  num_episodes_watched?: number;
  num_chapters_read?: number;
  num_volumes_read?: number;
  is_rereading?: boolean;
  is_rewatching?: boolean;
};
type MalNode = {
  id: number;
  title: string;
  alternative_titles?: { synonyms?: string[]; en?: string; ja?: string };
  main_picture?: { medium?: string; large?: string };
  synopsis?: string;
  num_episodes?: number;
  num_chapters?: number;
  num_volumes?: number;
  media_type?: string;
  status?: string;
  start_date?: string;
  genres?: { name: string }[];
  start_season?: { year: number; season: string };
  nsfw?: string;
};
type Page<T> = { data: T[]; paging?: { next?: string } };
type MalOperation =
  | "viewer"
  | "unrate"
  | "manga_unrate"
  | "list"
  | "entry"
  | "add"
  | "remove"
  | "rate"
  | "search"
  | "detail"
  | "manga_list"
  | "manga_entry"
  | "manga_rate"
  | "manga_add"
  | "manga_remove"
  | "manga_search"
  | "manga_detail";
type Options = {
  id?: number;
  offset?: number;
  status?: string;
  progress?: number;
  search?: string;
};
export type MalRequest = <T>(
  account: Account,
  operation: MalOperation,
  opts?: Options,
) => Promise<T>;
const native: MalRequest = (account, operation, opts = {}) => {
  if (account.provider !== "mal" || !account.credential)
    throw new Error("Connect a MyAnimeList account first.");
  return invoke("mal_request", { key: account.credential, operation, ...opts });
};
export const malLogin = (clientId: string) =>
  invoke<Account>("mal_login", { clientId });

const statusByMal: Record<string, Status> = {
  watching: "CURRENT",
  reading: "CURRENT",
  completed: "COMPLETED",
  on_hold: "PAUSED",
  dropped: "DROPPED",
  plan_to_watch: "PLANNING",
  plan_to_read: "PLANNING",
};
const formatByMal: Record<string, string> = {
  tv: "TV",
  movie: "MOVIE",
  ova: "OVA",
  ona: "ONA",
  special: "SPECIAL",
  tv_special: "SPECIAL",
  music: "MUSIC",
};
const releaseByMal: Record<string, string> = {
  finished_airing: "FINISHED",
  currently_airing: "RELEASING",
  not_yet_aired: "NOT_YET_RELEASED",
  finished: "FINISHED",
  currently_publishing: "RELEASING",
  not_yet_published: "NOT_YET_RELEASED",
};
export function malMedia(node: MalNode, kind: MediaKind = "ANIME"): Media {
  const [year, month, day] = (node.start_date ?? "").split("-").map(Number);
  return {
    id: -node.id,
    idMal: node.id,
    type: kind,
    title: {
      romaji: node.title,
      english: node.alternative_titles?.en,
      native: node.alternative_titles?.ja,
    },
    synonyms: node.alternative_titles?.synonyms,
    description: node.synopsis,
    status: releaseByMal[node.status ?? ""] ?? "UNKNOWN",
    format:
      kind === "MANGA"
        ? (node.media_type ?? "manga").toUpperCase()
        : (formatByMal[node.media_type ?? ""] ?? "OTHER"),
    ...(kind === "MANGA"
      ? {
          chapters: node.num_chapters || null,
          volumes: node.num_volumes || null,
        }
      : {}),
    episodes: node.num_episodes || null,
    seasonYear: node.start_season?.year || year || null,
    season: node.start_season?.season?.toUpperCase() ?? null,
    startDate: year ? { year, month, day } : undefined,
    popularity: 0,
    isAdult: node.nsfw === "black",
    genres: node.genres?.map((g) => g.name) ?? [],
    coverImage: {
      large: node.main_picture?.medium,
      extraLarge: node.main_picture?.large ?? node.main_picture?.medium,
    },
  };
}

export async function assertMalViewer(account: Account, request = native) {
  const viewer = await request<{ id: number }>(account, "viewer");
  if (viewer.id !== account.id)
    throw new Error(
      "The MyAnimeList account has changed. Reconnect before syncing.",
    );
}
export async function importMal(
  account: Account,
  progress = (n: number) => {
    void n;
  },
  request = native,
  map = animeByMalIds,
  cache?: Snapshot,
  kind: MediaKind = "ANIME",
): Promise<Snapshot> {
  await assertMalViewer(account, request);
  const found = new Map<number, { node: MalNode; list_status: ListStatus }>();
  for (let offset = 0; ;) {
    const page = await request<
      Page<{ node: MalNode; list_status: ListStatus }>
    >(account, kind === "MANGA" ? "manga_list" : "list", { offset });
    if (!Array.isArray(page.data))
      throw new Error("Incomplete MyAnimeList response.");
    let advanced = false;
    for (const item of page.data) {
      if (!item.node?.id || !statusByMal[item.list_status?.status])
        throw new Error("Incomplete MyAnimeList entry.");
      if (!found.has(item.node.id)) advanced = true;
      found.set(item.node.id, item);
    }
    progress(found.size);
    if (!page.paging?.next) break;
    if (!advanced || offset >= 50000)
      throw new Error("MyAnimeList pagination did not advance.");
    offset += page.data.length;
  }
  const mapped = new Map<number, Media>();
  if (cache?.provider === "mal" && cache.id === account.id) {
    for (const { media } of Object.values(cache.entries)) {
      if (media.idMal && media.id > 0 && found.has(media.idMal))
        mapped.set(media.idMal, media);
    }
  }
  const missing = [...found.keys()].filter(
    (id) => !mapped.has(id) && !cache?.entries[-id],
  );
  const matches = kind === "ANIME"
    ? await map(missing)
    : await map(missing, undefined, kind);
  for (const media of matches)
    if (media.idMal) mapped.set(media.idMal, media);
  const entries: Snapshot["entries"] = {};
  for (const { node, list_status: s } of found.values()) {
    const media = mapped.get(node.id) ?? malMedia(node, kind);
    entries[media.id] = {
      media,
      mediaId: media.id,
      id: node.id,
      groups: [],
      providerData: s,
      status:
        s.is_rewatching || s.is_rereading ? "REPEATING" : statusByMal[s.status],
      score: s.score ?? 0,
      score100: (s.score ?? 0) * 10,
      progress: s.num_episodes_watched ?? s.num_chapters_read ?? 0,
      ...(kind === "MANGA" ? { progressVolumes: s.num_volumes_read ?? 0 } : {}),
    };
  }
  return {
    id: account.id,
    provider: "mal",
    ...(kind === "MANGA" ? { kind } : {}),
    malIds: Object.fromEntries([...found.keys()].map((id) => [id, true])),
    entries,
    at: Date.now(),
  };
}

export async function lookupMal(
  account: Account,
  text: string,
  page: number,
  request = native,
  kind: MediaKind = "ANIME",
) {
  const match = text
    .trim()
    .match(
      /^(?:https?:\/\/(?:www\.)?myanimelist\.net\/(?:anime|manga)\/)?([1-9]\d*)(?:\/[^?#]*)?(?:[?#].*)?$/i,
    );
  if (match) {
    const node = await request<MalNode>(
      account,
      kind === "MANGA" ? "manga_detail" : "detail",
      {
        id: Number(match[1]),
      },
    );
    return { items: [malMedia(node, kind)], next: false };
  }
  const result = await request<Page<{ node: MalNode }>>(
    account,
    kind === "MANGA" ? "manga_search" : "search",
    {
      search: text.trim(),
      offset: (page - 1) * 20,
    },
  );
  return {
    items: result.data.map((item) => malMedia(item.node, kind)),
    next: !!result.paging?.next,
  };
}

const malSignature = (value: ListStatus) =>
  signature({
    status: value.status,
    score: value.score ?? 0,
    num_episodes_watched: value.num_episodes_watched ?? 0,
    is_rewatching: value.is_rewatching ?? false,
    ...(value.num_chapters_read !== undefined
      ? {
          num_chapters_read: value.num_chapters_read,
          num_volumes_read: value.num_volumes_read ?? 0,
          is_rereading: value.is_rereading ?? false,
        }
      : {}),
    updated_at: value.updated_at,
    comments: value.comments ?? "",
    start_date: value.start_date ?? null,
    finish_date: value.finish_date ?? null,
  });
export async function addMal(
  account: Account,
  snapshot: Snapshot,
  review: Review,
  status: Status,
  progress: number | undefined,
  request = native,
  verifiedViewer = false,
): Promise<Audit | undefined> {
  if (snapshot.provider !== "mal" || snapshot.id !== account.id)
    throw new Error("MyAnimeList import does not match the active account.");
  if (listedOn(snapshot, review.media)) return;
  const id = review.media.idMal;
  if (!id || !released(review.media) || !pending(review))
    throw new Error("This title has no verified MyAnimeList entry.");
  const manga = review.media.type === "MANGA";
  if ((snapshot.kind ?? "ANIME") !== (manga ? "MANGA" : "ANIME"))
    throw new Error("MyAnimeList media type mismatch.");
  const target = Object.keys(statusByMal).find(
    (label) =>
      statusByMal[label] === status &&
      !(
        manga ? ["watching", "plan_to_watch"] : ["reading", "plan_to_read"]
      ).includes(label),
  );
  if (!target) throw new Error("This MyAnimeList status cannot be added.");
  if (!verifiedViewer) await assertMalViewer(account, request);
  const remote = await request<{ my_list_status?: ListStatus }>(
    account,
    manga ? "manga_entry" : "entry",
    { id },
  );
  if (remote.my_list_status?.status) return;
  const written = await request<ListStatus>(
    account,
    manga ? "manga_add" : "add",
    {
      id,
      status: target,
      progress,
    },
  );
  if (written.status !== target)
    throw new Error("MyAnimeList did not confirm the selected status.");
  return {
    provider: "mal",
    mediaId: review.media.id,
    entryId: id,
    signature: malSignature(written),
    at: Date.now(),
  };
}

export async function removeMal(
  account: Account,
  snapshot: Snapshot,
  item: Audit,
  request = native,
) {
  if (
    snapshot.provider !== "mal" ||
    snapshot.id !== account.id ||
    item.provider !== "mal" ||
    item.undone ||
    !Object.values(snapshot.entries).some((entry) => entry.id === item.entryId)
  ) {
    throw new Error(
      "The MyAnimeList entry no longer matches the original addition.",
    );
  }
  await assertMalViewer(account, request);
  const id = item.entryId;
  const manga = snapshot.kind === "MANGA";
  const { my_list_status: remote } = await request<{
    my_list_status?: ListStatus;
  }>(account, manga ? "manga_entry" : "entry", { id });
  if (!remote || malSignature(remote) !== item.signature)
    throw new Error("The MyAnimeList entry has changed.");
  const result = await request<{ deleted: boolean }>(
    account,
    manga ? "manga_remove" : "remove",
    { id },
  );
  if (!result.deleted) throw new Error("MyAnimeList did not confirm removal.");
}

export async function rateMal(
  account: Account,
  id: number,
  score: number,
  request = native,
  kind: MediaKind = "ANIME",
) {
  await assertMalViewer(account, request);
  const { my_list_status: current } = await request<{
    my_list_status?: ListStatus;
  }>(account, kind === "MANGA" ? "manga_entry" : "entry", { id });
  if (!current?.status || (current.score ?? 0) !== 0)
    throw new Error("The MyAnimeList entry changed before it could be rated.");
  const written = await request<ListStatus>(account, "rate", {
    id,
    progress: score,
  });
  if (written.score !== score)
    throw new Error("MyAnimeList did not confirm the rating.");
}

/** Clear a score AniRecall set, only if MyAnimeList still shows exactly that score. */
export async function unrateMal(
  account: Account,
  id: number,
  expected: number,
  request = native,
  kind: MediaKind = "ANIME",
) {
  await assertMalViewer(account, request);
  const { my_list_status: current } = await request<{
    my_list_status?: ListStatus;
  }>(account, kind === "MANGA" ? "manga_entry" : "entry", { id });
  if ((current?.score ?? 0) !== expected)
    throw new Error("The score on MyAnimeList was changed since the sync, so it was left as it is.");
  const written = await request<ListStatus>(account, kind === "MANGA" ? "manga_unrate" : "unrate", { id });
  if ((written.score ?? 0) !== 0)
    throw new Error("MyAnimeList did not confirm removing the score.");
}

/** Set status, progress and/or score on an existing (or new) MyAnimeList entry. Score is 0-10. */
export async function setMalEntry(
  account: Account,
  media: Pick<Media, "idMal" | "type">,
  change: { status?: Status; progress?: number; score?: number },
  request = native,
) {
  const id = media.idMal;
  if (!id) throw new Error("This title has no MyAnimeList entry.");
  const manga = media.type === "MANGA";
  if (change.status) {
    const target = Object.keys(statusByMal).find(
      (label) =>
        statusByMal[label] === (change.status === "REPEATING" ? "CURRENT" : change.status) &&
        !(manga ? ["watching", "plan_to_watch"] : ["reading", "plan_to_read"]).includes(label),
    );
    if (!target) throw new Error("This MyAnimeList status cannot be set.");
    const written = await request<ListStatus>(account, manga ? "manga_add" : "add", { id, status: target, progress: change.progress });
    if (written.status !== target) throw new Error("MyAnimeList did not confirm the status.");
  }
  if (change.score !== undefined) {
    const written = change.score
      ? await request<ListStatus>(account, manga ? "manga_rate" : "rate", { id, progress: change.score })
      : await request<ListStatus>(account, manga ? "manga_unrate" : "unrate", { id });
    if ((written.score ?? 0) !== change.score) throw new Error("MyAnimeList did not confirm the score.");
  }
}

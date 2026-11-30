import { invoke } from "@tauri-apps/api/core";
import { animeByMalIds, signature } from "./api";
import {
  listed,
  pending,
  released,
  type Account,
  type Audit,
  type Media,
  type Review,
  type Snapshot,
  type Status,
} from "./core";

type ListStatus = Record<string, unknown> & {
  status: string;
  score?: number;
  num_episodes_watched?: number;
  is_rewatching?: boolean;
};
type MalNode = {
  id: number;
  title: string;
  alternative_titles?: { synonyms?: string[]; en?: string; ja?: string };
  main_picture?: { medium?: string; large?: string };
  synopsis?: string;
  num_episodes?: number;
  media_type?: string;
  status?: string;
  start_date?: string;
  genres?: { name: string }[];
  start_season?: { year: number; season: string };
  nsfw?: string;
};
type Page<T> = { data: T[]; paging?: { next?: string } };
type MalOperation =
  "viewer" | "list" | "entry" | "add" | "remove" | "rate" | "search" | "detail";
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
  completed: "COMPLETED",
  on_hold: "PAUSED",
  dropped: "DROPPED",
  plan_to_watch: "PLANNING",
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
};
export function malMedia(node: MalNode): Media {
  const [year, month, day] = (node.start_date ?? "").split("-").map(Number);
  return {
    id: -node.id,
    idMal: node.id,
    type: "ANIME",
    title: {
      romaji: node.title,
      english: node.alternative_titles?.en,
      native: node.alternative_titles?.ja,
    },
    synonyms: node.alternative_titles?.synonyms,
    description: node.synopsis,
    status: releaseByMal[node.status ?? ""] ?? "UNKNOWN",
    format: formatByMal[node.media_type ?? ""] ?? "OTHER",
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
): Promise<Snapshot> {
  await assertMalViewer(account, request);
  const found = new Map<number, { node: MalNode; list_status: ListStatus }>();
  for (let offset = 0; ;) {
    const page = await request<
      Page<{ node: MalNode; list_status: ListStatus }>
    >(account, "list", { offset });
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
  for (const media of await map(missing))
    if (media.idMal) mapped.set(media.idMal, media);
  const entries: Snapshot["entries"] = {};
  for (const { node, list_status: s } of found.values()) {
    const media = mapped.get(node.id) ?? malMedia(node);
    entries[media.id] = {
      media,
      mediaId: media.id,
      id: node.id,
      groups: [],
      providerData: s,
      status: s.is_rewatching ? "REPEATING" : statusByMal[s.status],
      score: s.score ?? 0,
      score100: (s.score ?? 0) * 10,
      progress: s.num_episodes_watched ?? 0,
    };
  }
  return {
    id: account.id,
    provider: "mal",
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
) {
  const match = text
    .trim()
    .match(
      /^(?:https?:\/\/(?:www\.)?myanimelist\.net\/anime\/)?([1-9]\d*)(?:\/[^?#]*)?(?:[?#].*)?$/i,
    );
  if (match) {
    const node = await request<MalNode>(account, "detail", {
      id: Number(match[1]),
    });
    return { items: [malMedia(node)], next: false };
  }
  const result = await request<Page<{ node: MalNode }>>(account, "search", {
    search: text.trim(),
    offset: (page - 1) * 20,
  });
  return {
    items: result.data.map((item) => malMedia(item.node)),
    next: !!result.paging?.next,
  };
}

const malSignature = (value: ListStatus) =>
  signature({
    status: value.status,
    score: value.score ?? 0,
    num_episodes_watched: value.num_episodes_watched ?? 0,
    is_rewatching: value.is_rewatching ?? false,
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
  if (listed(snapshot, review.media)) return;
  const id = review.media.idMal;
  if (!id || !released(review.media) || !pending(review))
    throw new Error("This title has no verified MyAnimeList entry.");
  const target = Object.keys(statusByMal).find(
    (label) => statusByMal[label] === status,
  );
  if (!target) throw new Error("This MyAnimeList status cannot be added.");
  if (!verifiedViewer) await assertMalViewer(account, request);
  const remote = await request<{ my_list_status?: ListStatus }>(
    account,
    "entry",
    { id },
  );
  if (remote.my_list_status?.status) return;
  const written = await request<ListStatus>(account, "add", {
    id,
    status: target,
    progress,
  });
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
  const { my_list_status: remote } = await request<{
    my_list_status?: ListStatus;
  }>(account, "entry", { id });
  if (!remote || malSignature(remote) !== item.signature)
    throw new Error("The MyAnimeList entry has changed.");
  const result = await request<{ deleted: boolean }>(account, "remove", { id });
  if (!result.deleted) throw new Error("MyAnimeList did not confirm removal.");
}

export async function rateMal(
  account: Account,
  id: number,
  score: number,
  request = native,
) {
  await assertMalViewer(account, request);
  const { my_list_status: current } = await request<{
    my_list_status?: ListStatus;
  }>(account, "entry", { id });
  if (!current?.status || (current.score ?? 0) !== 0)
    throw new Error("The MyAnimeList entry changed before it could be rated.");
  const written = await request<ListStatus>(account, "rate", {
    id,
    progress: score,
  });
  if (written.score !== score)
    throw new Error("MyAnimeList did not confirm the rating.");
}

import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  type Account,
  statuses,
  type Snapshot,
  type MediaKind,
  type Entry,
  type Media,
  type Status,
  type Local,
  matchesRelease,
  fresh,
  withReviewHistory,
} from "./core";
type Wire = {
  status: number;
  retry?: number;
  body: { data?: unknown; errors?: { message: string }[] } | null;
};
export type Graph = <T>(
  query: string,
  variables?: object,
  auth?: boolean,
) => Promise<T>;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let tail: Promise<unknown> = Promise.resolve(),
  next = 0;
let activeCredential: string | undefined;
export function setAniListCredential(key?: string) {
  activeCredential = key;
}
export const credentialGraph =
  (key?: string): Graph =>
  <T>(query: string, variables?: object, auth = false) =>
    requestGraph<T>(query, variables, auth, key);
export const graph: Graph = <T>(
  query: string,
  variables?: object,
  auth = false,
) => requestGraph<T>(query, variables, auth, activeCredential);
function requestGraph<T>(
  query: string,
  variables: object = {},
  auth = false,
  credential?: string,
) {
  const job = tail.then(async () => {
    const mutation = query.startsWith("mutation");
    for (let attempt = 0; attempt < 3; attempt++) {
      await pause(Math.max(0, next - Date.now()));
      next = Date.now() + 2150;
      let r: Wire;
      if (isTauri())
        r = await invoke("graphql", { query, variables, auth, credential });
      else {
        if (auth || mutation)
          throw new Error(
            "Windows desktop required for OAuth and synchronization.",
          );
        const res = await fetch("https://graphql.anilist.co", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, variables }),
          signal: AbortSignal.timeout(25000),
        });
        r = {
          status: res.status,
          retry: Number(res.headers.get("Retry-After")) || undefined,
          body: await res.json().catch(() => null),
        };
      }
      if (r.status === 429)
        next = Math.max(next, Date.now() + (r.retry ?? 60) * 1000);
      if (
        !mutation &&
        attempt < 2 &&
        ((r.status === 429 && (r.retry ?? 60) <= 10) || r.status >= 500)
      ) {
        await pause(1500 * 2 ** attempt);
        continue;
      }
      if (r.status >= 400 || r.body?.errors?.length || !r.body?.data)
        throw new Error(
          r.status === 429
            ? "AniList rate limit. Retry after " + (r.retry ?? 60) + " s."
            : (r.body?.errors?.[0]?.message ?? "AniList HTTP " + r.status),
        );
      return r.body.data as T;
    }
    throw new Error("AniList unavailable.");
  });
  tail = job.catch(() => undefined);
  return job;
}
const lite = `id idMal type status(version:2) format episodes duration chapters volumes seasonYear season popularity isAdult title{romaji english native} genres startDate{year month day} coverImage{large extraLarge} bannerImage description(asHtml:false)`;
const interests =
  "tags{name isMediaSpoiler isGeneralSpoiler} studios{nodes{name}}";
const media = `${lite} ${interests} synonyms`;
const hints =
  "relationHints:relations{edges{relationType(version:2) node{id idMal type seasonYear startDate{year} title{romaji english} status(version:2) format episodes chapters volumes isAdult genres coverImage{large extraLarge}}}}";
const related = `relations{edges{relationType(version:2) node{${lite} ${interests} ${hints}}}}`;
const entry =
  "id mediaId status score score100:score(format:POINT_100) progress repeat priority private hiddenFromStatusLists customLists advancedScores notes startedAt{year month day} completedAt{year month day} updatedAt createdAt";
export async function importList(
  auth = false,
  progress = (n: number) => {
    void n;
  },
  request: Graph = graph,
  username = "",
  kind: MediaKind = "ANIME",
): Promise<Snapshot> {
  if (!username.trim()) throw new Error("Enter an AniList username.");
  type Collection = {
    hasNextChunk: boolean;
    lists: {
      name: string;
      isCustomList: boolean;
      entries: Omit<Entry, "groups">[];
    }[];
  };
  const manga = kind === "MANGA";
  const selection = `hasNextChunk lists{name isCustomList entries{${entry} ${manga ? "progressVolumes" : ""} media{${media} ${related}}}}`;
  const first = await request<{
    User: { id: number };
    Viewer?: { id: number };
    MediaListCollection: Collection;
  }>(
    `query($name:String!){User(name:$name){id} ${auth ? "Viewer{id}" : ""}
      MediaListCollection(userName:$name,type:${kind},chunk:1,perChunk:500){${selection}}}`,
    { name: username },
    auth,
  );
  const id = first.User?.id;
  if (!id || (auth && first.Viewer?.id !== id))
    throw new Error("AniList account mismatch. Expected " + username + ".");
  const entries: Snapshot["entries"] = {};
  let previousChunk = new Set<number>();
  for (let chunk = 1; ; chunk++) {
    const { MediaListCollection: c } =
      chunk === 1
        ? first
        : await request<{ MediaListCollection: Collection }>(
            `query($id:Int!,$chunk:Int!){MediaListCollection(userId:$id,type:${kind},chunk:$chunk,perChunk:500){${selection}}}`,
            { id, chunk },
            auth,
          );
    if (!c || !Array.isArray(c.lists) || typeof c.hasNextChunk !== "boolean")
      throw new Error("Incomplete AniList response.");
    const currentChunk = new Set<number>();
    for (const group of c.lists)
      for (const row of group.entries ?? []) {
        if (
          !row.media ||
          row.mediaId !== row.media.id ||
          !statuses.includes(row.status)
        )
          throw new Error("Incomplete AniList entry.");
        currentChunk.add(row.mediaId);
        const previous = entries[row.mediaId];
        const groups = new Set(previous?.groups);
        if (group.isCustomList) groups.add(group.name);
        entries[row.mediaId] = { ...row, groups: [...groups] };
      }
    progress(Object.keys(entries).length);
    if (!c.hasNextChunk)
      return {
        id,
        entries,
        at: Date.now(),
        provider: "anilist",
        ...(kind === "MANGA" ? { kind } : {}),
      };
    if (
      chunk >= 100 ||
      !currentChunk.size ||
      [...currentChunk].every((id) => previousChunk.has(id))
    )
      throw new Error("AniList pagination did not advance.");
    previousChunk = currentChunk;
  }
}
export async function aniListViewer(
  request: Graph = graph,
): Promise<{ id: number; name: string }> {
  const { Viewer } = await request<{ Viewer: { id: number; name: string } }>(
    "query{Viewer{id name}}",
    {},
    true,
  );
  if (!Viewer?.id || !Viewer.name)
    throw new Error("AniList did not return your account.");
  return Viewer;
}

export async function animeByMalIds(
  ids: number[],
  request = graph,
  kind: MediaKind = "ANIME",
) {
  const mapped: Media[] = [];
  for (let offset = 0; offset < ids.length; offset += 200) {
    const batch = ids.slice(offset, offset + 200);
    const query = batch
      .filter((_, index) => index % 50 === 0)
      .map(
        (_, index) =>
          `m${index}:Page(page:1,perPage:50){media(type:${kind},idMal_in:[${batch.slice(index * 50, index * 50 + 50).join(",")}]){${media} ${related}}}`,
      )
      .join(" ");
    const data = await request<Record<string, { media: Media[] }>>(
      "query{" + query + "}",
    );
    for (const page of Object.values(data)) mapped.push(...page.media);
  }
  return mapped;
}

export async function switchLocal(
  currentKey: string | undefined,
  nextKey: string,
  current: Local,
  account: Account,
): Promise<Local> {
  const old = isTauri()
    ? await invoke<Local | null>("switch_workspace", {
        currentKey,
        nextKey,
        current,
      })
    : (() => {
        if (currentKey)
          localStorage.setItem(
            "anirecall:" + currentKey,
            JSON.stringify(current),
          );
        return JSON.parse(
          localStorage.getItem("anirecall:" + nextKey) ?? "null",
        ) as Local | null;
      })();
  const saved =
    old ??
    (current.account === undefined &&
    current.snapshot?.id === account.id &&
    account.provider === "anilist"
      ? current
      : undefined);
  return withReviewHistory({ ...fresh, ...saved, account });
}

export type Browse = {
  kind?: MediaKind;
  year?: number;
  season?: string;
  genre?: string;
  format?: string;
  formats?: string[];
  excludeIds?: number[];
  studio?: string;
  deep?: boolean;
  page: number;
  popular?: boolean;
};
export async function browse({
  kind = "ANIME",
  page,
  year,
  season,
  genre,
  format,
  formats,
  excludeIds,
  studio,
  deep,
  popular,
}: Browse) {
  const studioFilter = studio
    ? `Studio(search:$studio){media(page:$page,perPage:25,type:ANIME,sort:$sort){pageInfo{hasNextPage} nodes{${media} ${related}}}}`
    : "";
  if (studio) {
    const excluded = new Set(excludeIds);
    const d = await graph<{
      Studio: { media: { pageInfo: { hasNextPage: boolean }; nodes: Media[] } };
    }>(`query($studio:String!,$page:Int!,$sort:[MediaSort]){${studioFilter}}`, {
      studio,
      page,
      sort: [popular === false ? "START_DATE_DESC" : "POPULARITY_DESC"],
    });
    return {
      items: d.Studio.media.nodes.filter(
        (m) =>
          matchesRelease(m, year, season) &&
          (!genre || m.genres.includes(genre)) &&
          (!format || m.format === format) &&
          (!formats || formats.includes(m.format)) &&
          (!excludeIds || !excluded.has(m.id)),
      ),
      next: d.Studio.media.pageInfo.hasNextPage,
    };
  }
  const d = await graph<{
    Page: { pageInfo: { hasNextPage: boolean }; media: Media[] };
  }>(
    `query($page:Int!,$year:Int,$from:FuzzyDateInt,$before:FuzzyDateInt,$season:MediaSeason,$genre:String,$format:MediaFormat,$formats:[MediaFormat],$excludeIds:[Int],$pop:Int,$sort:[MediaSort]){Page(page:$page,perPage:40){pageInfo{hasNextPage} media(type:${kind},id_not_in:$excludeIds,isAdult:false,status_in:[FINISHED,RELEASING],seasonYear:$year,startDate_greater:$from,startDate_lesser:$before,season:$season,genre:$genre,format:$format,format_in:$formats,popularity_lesser:$pop,sort:$sort){${media} ${related}}}}`,
    {
      page,
      year: season ? year : undefined,
      from: year && !season ? year * 10000 : undefined,
      before: year && !season ? (year + 1) * 10000 : undefined,
      season,
      genre,
      format,
      formats,
      excludeIds: excludeIds?.length ? excludeIds : undefined,
      pop: deep ? 8000 : undefined,
      sort: [popular === false ? "START_DATE_DESC" : "POPULARITY_DESC"],
    },
  );
  return { items: d.Page.media, next: d.Page.pageInfo.hasNextPage };
}
export async function lookupAnime(
  text: string,
  page: number,
  request = graph,
  kind: MediaKind = "ANIME",
) {
  const query = text.trim();
  const idText =
    query.match(/^[1-9]\d*$/)?.[0] ??
    query.match(
      /^https?:\/\/(?:www\.)?anilist\.co\/(anime|manga)\/([1-9]\d*)(?:[/?#].*)?$/i,
    )?.[2];
  const id = idText ? Number(idText) : undefined;
  const d = await request<{
    Page: { pageInfo: { hasNextPage: boolean }; media: Media[] };
  }>(
    `query($page:Int!,$id:Int,$search:String){Page(page:$page,perPage:20){pageInfo{hasNextPage} media(type:${kind},id:$id,search:$search){${media} ${related}}}}`,
    { page, id, search: id === undefined ? query : undefined },
  );
  return { items: d.Page.media, next: d.Page.pageInfo.hasNextPage };
}

export async function fetchDiscoveryBatch(
  start: number,
  getPage: (page: number) => Promise<{ items: Media[]; next: boolean }>,
  hasEligible: (items: Media[]) => boolean,
  onPage: (items: Media[], page: number, more: boolean) => void,
  isCurrent = () => true,
) {
  const items: Media[] = [];
  for (let page = start; page < start + 4 && isCurrent(); page++) {
    const result = await getPage(page);
    if (!isCurrent()) return;
    items.push(...result.items);
    onPage(items, page, result.next);
    if (!result.next || hasEligible(items)) break;
  }
}

export async function detail(id: number) {
  const d = await graph<{ Media: Media }>(
    `query($id:Int!){Media(id:$id){${media} ${related} characters(page:1,perPage:6,sort:[ROLE]){nodes{name{full native} image{large medium}}}}}`,
    { id },
  );
  return d.Media;
}
export async function recommended(ids: number[]) {
  if (!ids.length) return [];
  const query = ids
    .slice(0, 5)
    .map(
      (id, i) =>
        `m${i}:Media(id:${id}){recommendations(page:1,perPage:5,sort:[RATING_DESC]){nodes{mediaRecommendation{${media} ${related}}}}}`,
    )
    .join(" ");
  const d = await graph<
    Record<
      string,
      { recommendations: { nodes: { mediaRecommendation: Media | null }[] } }
    >
  >("query{" + query + "}");
  return Object.values(d).flatMap((m) =>
    m.recommendations.nodes.flatMap((n) =>
      n.mediaRecommendation ? [n.mediaRecommendation] : [],
    ),
  );
}
export async function assertViewer(id: number, request = graph) {
  const d = await request<{ Viewer: { id: number } }>(
    "query{Viewer{id}}",
    {},
    true,
  );
  if (d.Viewer?.id !== id) throw new Error("AniList account mismatch.");
}
export async function remoteEntry(id: number, request = graph) {
  const d = await request<{
    Media: { mediaListEntry: Record<string, unknown> | null };
  }>(`query($id:Int!){Media(id:$id){mediaListEntry{${entry}}}}`, { id }, true);
  if (!d.Media || !("mediaListEntry" in d.Media))
    throw new Error("Could not verify remote entry.");
  return d.Media.mediaListEntry;
}
export async function addRemote(
  id: number,
  status: Status,
  progress: number | undefined,
  request = graph,
) {
  const d = await request<{
    SaveMediaListEntry: Record<string, unknown> & { id: number };
  }>(
    `mutation($id:Int!,$status:MediaListStatus!,$progress:Int){SaveMediaListEntry(mediaId:$id,status:$status,progress:$progress){${entry}}}`,
    { id, status, progress },
    true,
  );
  if (!d.SaveMediaListEntry?.id)
    throw new Error("Could not verify the addition.");
  return d.SaveMediaListEntry;
}
export async function removeRemote(id: number, request = graph) {
  const d = await request<{ DeleteMediaListEntry: { deleted: boolean } }>(
    "mutation($id:Int!){DeleteMediaListEntry(id:$id){deleted}}",
    { id },
    true,
  );
  if (!d.DeleteMediaListEntry?.deleted)
    throw new Error("AniList did not confirm deletion.");
}
export const signature = (record: Record<string, unknown>) =>
  JSON.stringify(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
let persistedSnapshot: Snapshot | undefined;
export async function loadLocal(): Promise<Local> {
  const saved = isTauri()
    ? await invoke<Local | null>("load_local")
    : (JSON.parse(localStorage.getItem("anirecall") ?? "null") as Local | null);
  persistedSnapshot = saved?.snapshot;
  return withReviewHistory({ ...fresh, ...saved });
}
export async function saveReviews(data: Local, ids: number[]) {
  if (!isTauri()) return saveLocal(data);
  await invoke("save_reviews", {
    reviews: ids.map((id) => data.reviews[id]),
    metadata: { reviewTrail: data.reviewTrail, sessions: data.sessions },
  });
}

export async function saveLocal(data: Local) {
  if (isTauri()) {
    const { snapshot, ...metadata } = data;
    const keepSnapshot = !!snapshot && snapshot === persistedSnapshot;
    await invoke("save_local", {
      data: keepSnapshot ? metadata : data,
      keepSnapshot,
    });
    persistedSnapshot = snapshot;
  } else localStorage.setItem("anirecall", JSON.stringify(data));
}

/** Look up many titles at once (10 searches per request) and return the best AniList match per name. */
export async function searchTitles(
  names: string[],
  kind: MediaKind = "ANIME",
  progress: (done: number) => void = () => {},
  request = graph,
) {
  const found = new Map<string, Media>();
  for (let offset = 0; offset < names.length; offset += 10) {
    const batch = names.slice(offset, offset + 10);
    const vars = Object.fromEntries(batch.map((name, i) => ["s" + i, name]));
    const query =
      "query(" + batch.map((_, i) => `$s${i}:String`).join(",") + "){" +
      batch.map((_, i) => `q${i}:Page(perPage:6){media(type:${kind},search:$s${i},isAdult:false){${media} ${related}}}`).join(" ") +
      "}";
    const data = await request<Record<string, { media: Media[] }>>(query, vars);
    batch.forEach((name, i) => {
      const best = pickBest(name, data["q" + i]?.media ?? []);
      if (best) found.set(name, best);
    });
    progress(Math.min(offset + 10, names.length));
  }
  return found;
}

const words = (text: string) =>
  text.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter((w) => w.length > 1);

const mainFormats = ["TV", "MOVIE", "ONA", "MANGA", "ONE_SHOT"];
/** Among plausible matches, prefer an exact title, then a main format (TV/film), then popularity. */
function pickBest(name: string, candidates: Media[]) {
  const target = words(name).join(" ");
  const exact = (m: Media) =>
    [m.title.english, m.title.romaji].some((t) => t && words(t).join(" ") === target) ? 1 : 0;
  return candidates
    .filter((m) => titleMatches(name, m))
    .sort(
      (a, b) =>
        exact(b) - exact(a) ||
        Number(mainFormats.includes(b.format ?? "")) - Number(mainFormats.includes(a.format ?? "")) ||
        (b.popularity ?? 0) - (a.popularity ?? 0),
    )[0];
}

/** True when most words of the searched name appear in one of the media's titles (avoids matching live-action shows). */
export function titleMatches(name: string, media: Media) {
  const wanted = words(name);
  if (!wanted.length) return false;
  const titles = [media.title.english, media.title.romaji, ...(media.synonyms ?? [])].filter(Boolean) as string[];
  return titles.some((title) => {
    const have = new Set(words(title));
    const hits = wanted.filter((w) => have.has(w)).length;
    return hits / wanted.length >= 0.75 && hits / Math.max(have.size, 1) >= 0.5;
  });
}

/** The score scale an AniList user picked in their settings (public, no sign-in needed). */
export async function aniListScoreFormat(userId: number, request: Graph = graph) {
  const d = await request<{ User?: { mediaListOptions?: { scoreFormat?: string } } }>(
    "query($id:Int!){User(id:$id){mediaListOptions{scoreFormat}}}",
    { id: userId },
  );
  return d.User?.mediaListOptions?.scoreFormat as import("./scores").ScoreFormat | undefined;
}

/** Create or change an AniList entry. `scoreRaw` is on the 0-100 base; AniList stores it on the user's scale. */
export async function saveRemote(
  mediaId: number,
  change: { status?: Status; progress?: number; scoreRaw?: number },
  request: Graph = graph,
) {
  const d = await request<{ SaveMediaListEntry?: { id: number; status: Status } }>(
    "mutation($id:Int!,$status:MediaListStatus,$progress:Int,$score:Int){SaveMediaListEntry(mediaId:$id,status:$status,progress:$progress,scoreRaw:$score){id status}}",
    { id: mediaId, status: change.status, progress: change.progress, score: change.scoreRaw },
    true,
  );
  if (!d.SaveMediaListEntry?.id) throw new Error("AniList did not confirm the change.");
  if (change.status && d.SaveMediaListEntry.status !== change.status) throw new Error("AniList did not confirm the status.");
}

export type Airing = { mediaId: number; episode: number; airingAt: number };
/** Episodes airing in the next `days` days for the given AniList ids, soonest first. */
export async function airingSoon(ids: number[], days = 7, request: Graph = graph): Promise<Airing[]> {
  const now = Math.floor(Date.now() / 1000);
  const out: Airing[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    for (let page = 1; page <= 4; page++) {
      const d = await request<{ Page: { pageInfo: { hasNextPage: boolean }; airingSchedules: Airing[] } }>(
        "query($ids:[Int],$from:Int,$to:Int,$page:Int){Page(page:$page,perPage:50){pageInfo{hasNextPage} airingSchedules(mediaId_in:$ids,airingAt_greater:$from,airingAt_lesser:$to,sort:TIME){mediaId episode airingAt}}}",
        { ids: chunk, from: now, to: now + days * 86400, page },
      );
      out.push(...(d.Page?.airingSchedules ?? []));
      if (!d.Page?.pageInfo?.hasNextPage) break;
    }
  }
  return out.sort((a, b) => a.airingAt - b.airingAt);
}

/** One page (50) of the most popular titles, with summaries and tags, for the on-device search index. */
export async function catalogPage(page: number, kind: MediaKind = "ANIME") {
  const d = await graph<{ Page: { pageInfo: { hasNextPage: boolean }; media: Media[] } }>(
    `query($page:Int!){Page(page:$page,perPage:50){pageInfo{hasNextPage} media(type:${kind},isAdult:false,sort:POPULARITY_DESC){${media}}}}`,
    { page },
  );
  return { items: d.Page?.media ?? [], next: !!d.Page?.pageInfo?.hasNextPage };
}

/** The most popular titles that have all of these AniList tags, for Describe It beyond the shipped index. */
export async function taggedTitles(tags: string[], kind: MediaKind = "ANIME") {
  const d = await graph<{ Page: { media: Media[] } }>(
    `query($tags:[String]){Page(perPage:50){media(type:${kind},isAdult:false,tag_in:$tags,sort:POPULARITY_DESC){${media}}}}`,
    { tags },
  );
  return d.Page?.media ?? [];
}

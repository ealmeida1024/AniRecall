import type { Rating } from "./ratings";
export const statuses = [
  "COMPLETED",
  "CURRENT",
  "PLANNING",
  "DROPPED",
  "PAUSED",
  "REPEATING",
] as const;
export type Status = (typeof statuses)[number];
export type MediaKind = "ANIME" | "MANGA";
export type Media = {
  id: number;
  idMal?: number | null;
  title: { romaji: string; english?: string; native?: string };
  type: string;
  status: string;
  format: string;
  episodes: number | null;
  chapters?: number | null;
  volumes?: number | null;
  seasonYear: number | null;
  season: string | null;
  popularity: number;
  isAdult: boolean;
  genres: string[];
  synonyms?: string[];
  description?: string;
  bannerImage?: string;
  coverImage?: { large?: string; extraLarge?: string };
  tags?: { name: string; isMediaSpoiler: boolean; isGeneralSpoiler: boolean }[];
  studios?: { nodes: { name: string }[] };
  characters?: {
    nodes: {
      name?: { full?: string; native?: string };
      image?: { large?: string; medium?: string };
    }[];
  };
  startDate?: { year: number; month: number; day: number };
  relations?: { edges: { relationType: string; node: Media }[] };
  relationHints?: { edges: { relationType: string; node: ContinuityNode }[] };
};
type ContinuityNode = Pick<
  Media,
  "id" | "idMal" | "type" | "startDate" | "seasonYear"
> &
  Partial<
    Pick<
      Media,
      | "title"
      | "status"
      | "isAdult"
      | "format"
      | "episodes"
      | "coverImage"
      | "genres"
    >
  >;

export type Entry = {
  mediaId: number;
  id: number;
  status: Status;
  score: number;
  score100?: number;
  progress: number;
  progressVolumes?: number;
  media: Media;
  groups: string[];
  providerData?: Record<string, unknown>;
};
export type Provider = "anilist" | "mal" | "kitsu" | "simkl";
/** Providers AniRecall can import from but never writes to. */
export const importOnly = (p?: Provider) => p === "kitsu" || p === "simkl";
export type Account = {
  provider: Provider;
  id: number;
  name: string;
  credential?: string;
  /** Simkl app client ID (public, user-registered). */
  clientId?: string;
  /** AniList only: the score scale picked in the user's AniList settings. */
  scoreFormat?: import("./scores").ScoreFormat;
};
export const accountKey = (account: Account, kind: MediaKind = "ANIME") =>
  account.provider + ":" + account.id + (kind === "MANGA" ? ":manga" : "");
export type Snapshot = {
  kind?: MediaKind;
  provider?: Provider;
  malIds?: Record<number, true>;
  id: number;
  entries: Record<number, Entry>;
  at: number;
};
export type Decision =
  | "watched"
  | "watching"
  | "planning"
  | "dropped"
  | "never"
  | "partial"
  | "uncertain"
  | "skip";
export type Review = {
  media: Media;
  decision: Decision;
  status?: Status;
  progress?: number;
  at: number;
  synced?: boolean;
  session?: number;
};
export type ReviewStep = {
  mode: string;
  changes: { id: number; review?: Review }[];
  sessionId?: number;
};
export type Audit = {
  provider?: Provider;
  mediaId: number;
  entryId: number;
  signature: string;
  at: number;
  undone?: boolean;
};
export type Session = {
  id: number;
  goal: number;
  timed: boolean;
  ended?: number;
};
export const discoveryFormats = {
  TV: "TV series",
  TV_SHORT: "TV shorts",
  MOVIE: "Movies",
  OVA: "OVAs",
  ONA: "ONAs",
  SPECIAL: "Specials",
  MUSIC: "Music videos",
  MANGA: "Manga",
  NOVEL: "Novels",
  ONE_SHOT: "One-shots",
  OTHER: "Other or unknown",
} as const;
export type DiscoveryFormat = keyof typeof discoveryFormats;
export function includesDiscoveryFormat(
  format: string | null | undefined,
  hidden: readonly DiscoveryFormat[],
) {
  const key =
    format && Object.hasOwn(discoveryFormats, format)
      ? (format as DiscoveryFormat)
      : "OTHER";
  return !hidden.includes(key);
}

export const mangaThemes = {
  ink: "Ink (dark)",
  paper: "Paper (light)",
  slate: "Slate (dark)",
  sepia: "Sepia (light)",
  moss: "Moss (light)",
} as const;
export type MangaTheme = keyof typeof mangaThemes;

export const windowPresets = {
  compact: { label: "Compact", width: 960, height: 660 },
  standard: { label: "Standard", width: 1180, height: 720 },
  wide: { label: "Wide", width: 1440, height: 850 },
  phone: { label: "Phone", width: 430, height: 760 },
} as const;
export type WindowPreset = keyof typeof windowPresets;
export function windowPresetSize(
  preset: WindowPreset,
  workArea?: { width: number; height: number },
) {
  const { width, height } = windowPresets[preset];
  return {
    width: workArea ? Math.min(width, Math.floor(workArea.width)) : width,
    height: workArea ? Math.min(height, Math.floor(workArea.height)) : height,
  };
}

/** An extra account kept in step with the main one. */
export type LinkedAccount = {
  account: Account;
  /** Last imported list per library kind ("ANIME" / "MANGA"). */
  snapshots: Partial<Record<MediaKind, Snapshot>>;
  /** false = only read this account; Sync sends it nothing. Unset means on. */
  sync?: boolean;
  /** AniList ids AniRecall already wrote to this account, so nothing is sent twice. */
  written?: Record<number, true>;
};
export const sameAccount = (a?: Account, b?: Account) =>
  !!a && !!b && a.provider === b.provider && a.id === b.id;

export type Local = {
  windowPreset?: WindowPreset;
  /** A theme id, or "system" to follow Windows/OS light or dark mode. */
  theme?: MangaTheme | "system";
  /** Other accounts connected alongside the main one. */
  linked?: LinkedAccount[];
  /** Interface language code; undefined follows the system language. */
  language?: string;
  /** Which title to show first: shortest, English, or Japanese in romaji. */
  titleLanguage?: TitleLanguage;
  releaseYear?: number;
  releaseSeason?: string;
  account?: Account;
  reviewTrail?: ReviewStep[];
  ratings?: Rating[];
  mediaKind?: MediaKind;
  snapshot?: Snapshot;
  reviews: Record<number, Review>;
  audit: Audit[];
  sessions: Session[];
  xp: boolean;
  motion: boolean;
  daily?: boolean;
  audio?: boolean;
  hiddenFormats?: DiscoveryFormat[];
  genrePriorities?: string[];
  hideRecaps?: boolean;
  blacklist?: Record<number, { media: Media; ids: number[] }>;
  /** Describe it: use the person's own AI key instead of (or as well as) on-device search. */
  describeAi?: { provider: "anthropic" | "gemini" | "openai"; model: string; on: boolean };
  /** Match my lists also copies scores, converted to each account's scale. */
  copyScores?: boolean;
  /** Recent writes to accounts, newest first, so failures can be seen and retried. */
  syncLog?: LogEntry[];
};
export type LogEntry = {
  at: number;
  /** accountKey of the account written to. */
  account: string;
  label: string;
  action: "add" | "update";
  media: Media;
  status?: Status;
  progress?: number;
  /** 0-100 base. */
  score?: number;
  ok: boolean;
  error?: string;
  /** A later retry succeeded. */
  retried?: boolean;
};
export const fresh: Local = {
  reviews: {},
  audit: [],
  sessions: [],
  xp: true,
  motion: true,
};
export function withReviewHistory(local: Local): Local {
  if (local.reviewTrail !== undefined) return local;
  const reviewTrail = Object.values(local.reviews)
    .filter((review) => !review.synced)
    .sort((a, b) => a.at - b.at)
    .slice(-250)
    .map((review) => ({
      mode: "smart",
      changes: [{ id: review.media.id }],
      sessionId: review.session,
    }));
  return { ...local, reviewTrail };
}

export function reversibleReviews(local: Local) {
  return (local.reviewTrail ?? [])
    .flatMap((step, index) => {
      const remaining = step.changes.flatMap(({ id }) => {
        const review = local.reviews[id];
        return review && !review.synced && !listed(local.snapshot, review.media)
          ? [review.media]
          : [];
      });
      return remaining.length
        ? [{ index, step, media: remaining[0], count: remaining.length }]
        : [];
    })
    .reverse();
}

export function rewindReviews(current: Local, index: number) {
  const trail = current.reviewTrail ?? [];
  const target = trail[index];
  if (!target) return undefined;
  const result: Local = {
    ...current,
    reviews: { ...current.reviews },
    reviewTrail: trail.slice(0, index),
  };
  let media: Media | undefined;
  let count = 0;
  for (const step of trail.slice(index).reverse()) {
    for (const change of step.changes) {
      const review = result.reviews[change.id];
      if (!review || review.synced || listed(result.snapshot, review.media))
        continue;
      media = review.media;
      if (change.review) result.reviews[change.id] = change.review;
      else delete result.reviews[change.id];
      count++;
    }
  }
  if (!media) return undefined;
  if (
    !result.sessions.some((session) => !session.ended) &&
    target.sessionId &&
    result.sessions.at(-1)?.id === target.sessionId
  ) {
    result.sessions = result.sessions.map((session) =>
      session.id === target.sessionId
        ? { ...session, ended: undefined }
        : session,
    );
  }
  return { result, media, mode: target.mode, count };
}

export type TitleLanguage = "shortest" | "english" | "romaji";
let titlePreference: TitleLanguage = "shortest";
export const setTitlePreference = (value?: TitleLanguage) => {
  titlePreference = value ?? "shortest";
};
export const getTitlePreference = () => titlePreference;
export const title = (m: Media) =>
  titlePreference === "romaji"
    ? m.title.romaji || m.title.english
    : m.title.english || m.title.romaji;
export const released = (m: Media) =>
  (m.type === "ANIME" || m.type === "MANGA") &&
  ["FINISHED", "RELEASING"].includes(m.status) &&
  !m.isAdult;
export function matchesRelease(media: Media, year?: number, season?: string) {
  return (
    (!year || (media.seasonYear ?? media.startDate?.year) === year) &&
    (!season || media.season === season)
  );
}
export const date = (m: Media) =>
  (m.startDate?.year || m.seasonYear || 9999) * 10000 +
  (m.startDate?.month || 1) * 100 +
  (m.startDate?.day || 1);
// Titles on any linked account (AniList ids). Discovery treats them as already listed.
let linkedIds = new Set<number>();
export const setLinkedIds = (ids: Iterable<number>) => {
  linkedIds = new Set(ids);
};
/** On any of your lists (main or linked). Used by Discovery. */
export function listed(snapshot: Snapshot | undefined, media: Media) {
  return listedOn(snapshot, media) || linkedIds.has(media.id);
}
/** On this one account's list only. Used before writing to that account. */
export function listedOn(snapshot: Snapshot | undefined, media: Media) {
  return (
    !!snapshot?.entries[media.id] ||
    (!!media.idMal &&
      snapshot?.provider === "mal" &&
      !!snapshot.malIds?.[media.idMal])
  );
}
export const pending = (r: Review) =>
  !r.synced &&
  ["watched", "watching", "planning", "dropped", "partial"].includes(
    r.decision,
  );
/** AniList stores summary edges pointing from the original to the recap. */
export function recapIds(known: Media[]): Set<number> {
  const ids = new Set<number>();
  const titleMarker =
    /\b(?:recap|recapitulation|compilation|soushuuhen|sōshūhen)\b|総集編/i;
  const tagMarker = /^(?:recap|recap episode|compilation|compilation movie)$/i;
  const descriptionMarker =
    /^(?:(?:an?|the)\s+)?(?:(?:special|(?:compilation )?(?:movie|film)|episode)\s+)?(?:(?:recap(?:ping)?|(?:re)?compilation)\s+of\b|(?:recaps|compiles|compiling|summarizes|summarizing)\s+(?:the|its|episodes?|seasons?|events)\b)/i;
  function check(media: Media) {
    if (media.type !== "ANIME") return;
    const titles = [
      media.title.romaji,
      media.title.english,
      media.title.native,
      ...(media.synonyms ?? []),
    ];
    const description =
      media.description?.replace(/<[^>]*>/g, "").trimStart() ?? "";
    if (
      titles.some((name) => name && titleMarker.test(name)) ||
      media.tags?.some((tag) => tagMarker.test(tag.name)) ||
      descriptionMarker.test(description)
    ) {
      ids.add(media.id);
    }
  }
  for (const media of known) {
    check(media);
    for (const edge of media.relations?.edges ?? []) {
      if (edge.node.type !== "ANIME") continue;
      if (
        media.type === "ANIME" &&
        ["SUMMARY", "COMPILATION"].includes(edge.relationType)
      ) {
        ids.add(edge.node.id);
      }
      check(edge.node);
    }
  }
  return ids;
}

export const relationWeight: Record<string, number> = {
  SEQUEL: 45,
  PREQUEL: 42,
  SIDE_STORY: 36,
  PARENT: 34,
  SPIN_OFF: 32,
  ALTERNATIVE: 18,
  SUMMARY: 12,
  COMPILATION: 12,
  CONTAINS: 12,
  OTHER: 4,
};
export const relationName: Record<string, string> = {
  SEQUEL: "Sequel",
  PREQUEL: "Prequel",
  SIDE_STORY: "Side story",
  PARENT: "Main story",
  SPIN_OFF: "Spin-off",
  ALTERNATIVE: "Alternate adaptation",
  SUMMARY: "Recap",
  COMPILATION: "Compilation",
  CONTAINS: "Includes this title",
  OTHER: "Related title",
  ADAPTATION: "Adaptation",
  SOURCE: "Source",
  CHARACTER: "Shared characters",
};
export type Candidate = {
  media: Media;
  links: { entry: Entry; kind: string }[];
  suggested?: boolean;
};
const franchiseRelations = new Set([
  "SEQUEL",
  "PREQUEL",
  "PARENT",
  "SIDE_STORY",
  "SPIN_OFF",
  "ALTERNATIVE",
  "SUMMARY",
  "COMPILATION",
]);

/** Expand through known franchise links in either direction. */
export function blacklistedIds(
  blacklist: NonNullable<Local["blacklist"]>,
  known: Media[],
): Set<number> {
  if (!Object.keys(blacklist).length) return new Set();
  const links = new Map<number, Set<number>>();
  function link(from: number, to: number) {
    let neighbors = links.get(from);
    if (!neighbors) links.set(from, (neighbors = new Set()));
    neighbors.add(to);
  }
  for (const media of [
    ...known,
    ...Object.values(blacklist).map((item) => item.media),
  ]) {
    for (const edge of media.relations?.edges ?? []) {
      if (
        !franchiseRelations.has(edge.relationType) ||
        edge.node.type !== media.type
      )
        continue;
      link(media.id, edge.node.id);
      link(edge.node.id, media.id);
    }
  }
  const blocked = new Set(
    Object.values(blacklist).flatMap((item) => [item.media.id, ...item.ids]),
  );
  // New neighbors appended to a Set are visited by its iterator.
  for (const id of blocked) {
    for (const neighbor of links.get(id) ?? []) blocked.add(neighbor);
  }
  return blocked;
}
/** Keep ordering separate from rejection so side stories remain independently reviewable. */
const continuityCache = new WeakMap<
  Media[],
  ReturnType<typeof buildContinuity>
>();

function buildContinuity(known: Media[]) {
  known = [
    ...known,
    ...known.flatMap(
      (item) => item.relations?.edges.map((edge) => edge.node) ?? [],
    ),
  ];
  const canonical = new Map<number, number>();
  for (const item of known) {
    if (item.idMal && item.id > 0) canonical.set(item.idMal, item.id);
    for (const edge of [
      ...(item.relations?.edges ?? []),
      ...(item.relationHints?.edges ?? []),
    ]) {
      if (edge.node.idMal && edge.node.id > 0)
        canonical.set(edge.node.idMal, edge.node.id);
    }
  }
  const key = (item: ContinuityNode) =>
    item.id < 0 && item.idMal
      ? (canonical.get(item.idMal) ?? item.id)
      : item.id;
  const before = new Map<number, Set<number>>();
  const successors = new Map<number, Set<number>>();
  function add(edges: Map<number, Set<number>>, from: number, to: number) {
    if (from === to) return;
    let adjacent = edges.get(from);
    if (!adjacent) edges.set(from, (adjacent = new Set()));
    adjacent.add(to);
  }
  for (const item of known) {
    if (item.type !== "ANIME" && item.type !== "MANGA") continue;
    for (const { node, relationType } of [
      ...(item.relations?.edges ?? []),
      ...(item.relationHints?.edges ?? []),
    ]) {
      if (node.type !== item.type) continue;
      const chain = relationType === "SEQUEL" || relationType === "PREQUEL";
      const follows = [
        "SEQUEL",
        "SIDE_STORY",
        "SUMMARY",
        "COMPILATION",
        "SPIN_OFF",
      ].includes(relationType);
      if (!chain && !follows && relationType !== "PARENT") continue;
      const [first, later] = follows ? [item, node] : [node, item];
      const firstYear = first.startDate?.year ?? first.seasonYear;
      const laterYear = later.startDate?.year ?? later.seasonYear;
      if (firstYear && laterYear && firstYear > laterYear) continue;
      add(before, key(later), key(first));
      if (chain) add(successors, key(first), key(later));
    }
  }
  return { before, successors, key };
}

export function continuity(
  known: Media[],
  reviews: Local["reviews"],
  snapshot?: Snapshot,
) {
  let topology = continuityCache.get(known);
  if (!topology) {
    topology = buildContinuity(known);
    continuityCache.set(known, topology);
  }
  const { before, successors, key } = topology;
  const verified = new Set([
    ...Object.values(snapshot?.entries ?? {})
      .filter((e) => e.status === "COMPLETED" || e.status === "REPEATING")
      .map((e) => key(e.media)),
    ...Object.values(reviews)
      .filter((r) => r.decision === "watched")
      .map((r) => key(r.media)),
  ]);
  const seen = new Set(
    Object.values(reviews)
      .filter((r) => r.decision === "never")
      .map((r) => key(r.media)),
  );
  const hidden = new Set<number>();
  for (const id of seen) {
    for (const next of successors.get(id) ?? []) {
      if (verified.has(next) || seen.has(next)) continue;
      hidden.add(next);
      seen.add(next);
    }
  }
  return { before, hidden, key };
}
export function prioritizeGenres<T extends { media: Media }>(
  items: T[],
  genres: readonly string[] = [],
): T[] {
  if (!genres.length) return items;
  const positions = new Map(genres.map((genre, index) => [genre, index]));
  const buckets = Array.from({ length: genres.length + 1 }, () => [] as T[]);
  for (const item of items) {
    const position = item.media.genres.reduce(
      (best, genre) => Math.min(best, positions.get(genre) ?? genres.length),
      genres.length,
    );
    buckets[position].push(item);
  }
  return buckets.flat();
}

export function prioritizeContinuity<T extends { media: Media }>(
  items: T[],
  graph: ReturnType<typeof continuity>,
): T[] {
  const candidates = new Map(
    items.map((item) => [graph.key(item.media), item]),
  );
  const seen = new Set<number>();
  const result: T[] = [];
  function visit(item: T) {
    const id = graph.key(item.media);
    if (seen.has(id)) return;
    seen.add(id);
    for (const dependency of graph.before.get(id) ?? []) {
      const earlier = candidates.get(dependency);
      if (earlier) visit(earlier);
    }
    result.push(item);
  }
  items.forEach(visit);
  return result;
}
export function candidates(
  snapshot: Snapshot,
  reviews: Local["reviews"],
  additional: Media[],
  recommendations: number[] = [],
  blocked: ReadonlySet<number> = new Set(),
) {
  const byId = new Map<number, Candidate>();
  const reviewedMalIds = new Set(
    snapshot.provider === "mal"
      ? Object.values(reviews)
          .map((review) => review.media.idMal)
          .filter(Boolean)
      : [],
  );
  function add(media: Media, entry?: Entry, kind = "") {
    if (
      !released(media) ||
      media.type !== (snapshot.kind ?? "ANIME") ||
      blocked.has(media.id) ||
      listed(snapshot, media) ||
      reviews[media.id] ||
      reviewedMalIds.has(media.idMal)
    )
      return;
    const c = byId.get(media.id) ?? {
      media,
      links: [],
      suggested: recommendations.includes(media.id),
    };
    if (!entry) c.media = media;
    else c.links.push({ entry, kind });
    byId.set(media.id, c);
  }
  Object.values(snapshot.entries).forEach((entry) =>
    entry.media.relations?.edges.forEach((e) =>
      add(e.node, entry, e.relationType),
    ),
  );
  Object.values(reviews)
    .filter((r) => r.decision === "watched" && !snapshot.entries[r.media.id])
    .forEach((r) => {
      const entry: Entry = {
        mediaId: r.media.id,
        id: 0,
        status: "COMPLETED",
        score: 0,
        progress:
          (r.media.type === "MANGA" ? r.media.chapters : r.media.episodes) ?? 0,
        media: r.media,
        groups: [],
      };
      r.media.relations?.edges.forEach((e) =>
        add(e.node, entry, e.relationType),
      );
    });
  additional.forEach((m) => {
    add(m);
    for (const edge of m.relations?.edges ?? []) {
      if (edge.relationType === "PREQUEL" || edge.relationType === "PARENT")
        add(edge.node);
    }
  });
  for (const { media } of byId.values()) {
    for (const edge of media.relationHints?.edges ?? []) {
      if (edge.relationType !== "PREQUEL" && edge.relationType !== "PARENT")
        continue;
      const source = edge.node;
      if (
        byId.has(source.id) ||
        !source.title ||
        !source.status ||
        source.isAdult !== false
      )
        continue;
      add({
        ...source,
        title: source.title,
        status: source.status,
        isAdult: false,
        format: source.format ?? "UNKNOWN",
        episodes: source.episodes ?? null,
        seasonYear: source.seasonYear ?? null,
        season: null,
        popularity: 0,
        genres: source.genres ?? [],
      });
    }
  }
  return [...byId.values()];
}
const names = (m: Media) => ({
  genres: m.genres,
  themes: (m.tags ?? [])
    .filter((t) => !t.isMediaSpoiler && !t.isGeneralSpoiler)
    .slice(0, 12)
    .map((t) => t.name),
  studios: (m.studios?.nodes ?? []).map((s) => s.name),
});
type TasteDetails = ReturnType<typeof names> & {
  seed: Media;
  era: boolean;
  format: boolean;
  score: number;
  rating: number;
};
const overlap = (a: string[], b: ReadonlySet<string>) => {
  let hits = 0;
  for (const value of a) if (b.has(value)) hits++;
  return hits;
};
function tasteHistory(snapshot: Snapshot, reviews: Local["reviews"]) {
  const history = new Map<number, { media: Media; score: number }>();
  for (const e of Object.values(snapshot.entries)) {
    if (e.status === "COMPLETED" || e.status === "REPEATING")
      history.set(e.mediaId, {
        media: e.media,
        score: e.score100 ?? (e.score <= 10 ? e.score * 10 : e.score),
      });
  }
  for (const r of Object.values(reviews)) {
    if (r.decision === "watched" && !history.has(r.media.id))
      history.set(r.media.id, { media: r.media, score: 0 });
  }
  return [...history.values()];
}

export type SeasonAffinity = { year: number; season: string; count: number };
const seasonKey = (media: Media) =>
  media.season && media.seasonYear
    ? `${media.seasonYear}:${media.season}`
    : undefined;
function seasonProfile(history: { media: Media }[]) {
  const seasons = new Map<string, SeasonAffinity>();
  const seen = new Set<string>();
  for (const { media } of history) {
    const id = media.idMal ? `mal:${media.idMal}` : `ani:${media.id}`;
    const key = seasonKey(media);
    if (!key || seen.has(id) || !media.season || !media.seasonYear) continue;
    seen.add(id);
    const existing = seasons.get(key);
    if (existing) existing.count++;
    else
      seasons.set(key, {
        year: media.seasonYear,
        season: media.season,
        count: 1,
      });
  }
  return new Map([...seasons].filter(([, season]) => season.count >= 3));
}
export function preferredSeasons(
  snapshot: Snapshot,
  reviews: Local["reviews"],
) {
  return [...seasonProfile(tasteHistory(snapshot, reviews)).values()].sort(
    (a, b) => b.count - a.count || b.year - a.year,
  );
}

export function mixTasteSeasons<T extends { seasonAffinity?: SeasonAffinity }>(
  ranked: T[],
): T[] {
  const alternates = ranked.filter((item) => !item.seasonAffinity);
  const moved = new Set<T>();
  const mixed: T[] = [];
  let streak = 0,
    alternateIndex = 0;
  for (const item of ranked) {
    if (moved.has(item)) continue;
    if (!item.seasonAffinity) {
      mixed.push(item);
      streak = 0;
      alternateIndex++;
      continue;
    }
    if (streak >= 3 && alternateIndex < alternates.length) {
      const alternate = alternates[alternateIndex++];
      moved.add(alternate);
      mixed.push(alternate);
      streak = 0;
    }
    mixed.push(item);
    streak++;
  }
  return mixed;
}

export function tasteMatches(
  items: Candidate[],
  snapshot: Snapshot,
  reviews: Local["reviews"],
) {
  const history = tasteHistory(snapshot, reviews);
  const seasons = seasonProfile(history);
  const seeds = history.map((entry) => {
    const features = names(entry.media);
    return {
      ...entry,
      genres: new Set(features.genres),
      themes: new Set(features.themes),
      studios: new Set(features.studios),
    };
  });
  return items
    .flatMap((candidate) => {
      const m = candidate.media;
      const features = names(m);
      let best: TasteDetails | undefined,
        runnerUp = 0;
      for (const seed of seeds) {
        const matches =
          overlap(features.genres, seed.genres) * 2 +
          overlap(features.themes, seed.themes) * 3 +
          overlap(features.studios, seed.studios) * 4;
        if (!matches) continue;
        const era =
          !!m.seasonYear &&
          !!seed.media.seasonYear &&
          Math.abs(m.seasonYear - seed.media.seasonYear) <= 3;
        const format = !!m.format && m.format === seed.media.format;
        const ratingWeight =
          seed.score > 0 ? 0.6 + Math.min(100, seed.score) * 0.008 : 1;
        const score = (matches + Number(era) + Number(format)) * ratingWeight;
        if (
          !best ||
          score > best.score ||
          (score === best.score &&
            (seed.score > best.rating ||
              (seed.score === best.rating && seed.media.id < best.seed.id)))
        ) {
          runnerUp = Math.max(runnerUp, best?.score ?? 0);
          best = {
            seed: seed.media,
            score,
            rating: seed.score,
            era,
            format,
            genres: features.genres.filter((value) => seed.genres.has(value)),
            themes: features.themes.filter((value) => seed.themes.has(value)),
            studios: features.studios.filter((value) =>
              seed.studios.has(value),
            ),
          };
        } else {
          runnerUp = Math.max(runnerUp, score);
        }
      }
      const seasonAffinity = seasons.get(seasonKey(m) ?? "");
      const seasonBoost = seasonAffinity
        ? Math.min(4, 1 + (seasonAffinity.count - 2) * 0.55)
        : 0;
      return best || seasonAffinity
        ? [
            {
              candidate,
              best,
              seasonAffinity,
              score:
                (best?.score ?? 0) +
                runnerUp * 0.2 +
                (candidate.suggested ? 3 : 0) +
                seasonBoost,
            },
          ]
        : [];
    })
    .sort(
      (a, b) =>
        b.score - a.score || a.candidate.media.id - b.candidate.media.id,
    );
}
/** Group related missing titles when they share an imported anime or an imported relation. */
export function groupFranchises(items: Candidate[]) {
  const groups: { members: Candidate[]; ids: Set<number> }[] = [];
  for (const member of items) {
    if (!member.links.length) continue;
    const ids = new Set(
      member.links.flatMap(({ entry }) => [
        entry.mediaId,
        ...(entry.media.relations?.edges ?? [])
          .filter(
            (e) =>
              ["SEQUEL", "PREQUEL", "PARENT", "SIDE_STORY"].includes(
                e.relationType,
              ) && e.node.type === "ANIME",
          )
          .map((e) => e.node.id),
      ]),
    );
    const matches = groups.filter((g) => [...ids].some((id) => g.ids.has(id)));
    const first = matches[0];
    if (!first) {
      groups.push({ members: [member], ids });
      continue;
    }
    first.members.push(member);
    ids.forEach((id) => first.ids.add(id));
    for (const group of matches.slice(1)) {
      first.members.push(...group.members);
      group.ids.forEach((id) => first.ids.add(id));
      groups.splice(groups.indexOf(group), 1);
    }
  }
  return groups.map((group) => group.members);
}
export const features = (m: Media) =>
  [
    ...m.genres,
    ...(m.tags ?? [])
      .filter((t) => !t.isMediaSpoiler && !t.isGeneralSpoiler)
      .slice(0, 8)
      .map((t) => t.name),
    ...(m.studios?.nodes ?? []).map((s) => s.name),
    m.seasonYear,
    m.season,
    m.format,
  ].filter(Boolean);
export function rank(
  items: Candidate[],
  snapshot: Snapshot,
  reviews: Local["reviews"],
  deep = false,
) {
  const affinity = new Map<unknown, number>();
  function learn(m: Media, weight: number) {
    for (const key of features(m))
      affinity.set(key, (affinity.get(key) ?? 0) + weight);
  }
  Object.values(snapshot.entries).forEach((e) =>
    learn(
      e.media,
      e.status === "COMPLETED" || e.status === "REPEATING" ? 1 : 0,
    ),
  );
  Object.values(reviews).forEach((r) =>
    learn(
      r.media,
      r.decision === "watched"
        ? 3
        : r.decision === "never"
          ? -1
          : r.decision === "partial"
            ? 0.5
            : 0,
    ),
  );
  const score = (c: Candidate) => {
    const links = c.links.map(
      (l) =>
        (relationWeight[l.kind] ?? 2) +
        (l.entry.status === "COMPLETED" ? 10 : 0),
    );
    const similarity = features(c.media).reduce<number>(
      (sum, key) =>
        sum +
        Math.sign(affinity.get(key) ?? 0) *
          Math.log1p(Math.abs(affinity.get(key) ?? 0)),
      0,
    );
    const popular = Math.log1p(c.media.popularity ?? 0);
    return (
      Math.max(0, ...links) * 3 +
      (c.suggested ? 15 : 0) +
      similarity / 4 +
      (deep ? -3 : 0.5) * popular +
      (c.media.id % 17) / 17
    );
  };
  return items
    .map((c) => ({ c, s: score(c) }))
    .sort((a, b) => b.s - a.s || a.c.media.id - b.c.media.id)
    .map(({ c }) => c);
}

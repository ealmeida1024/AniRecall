// Year in Review: what you watched (or read) in a given year, from your imported list.
// Dates come from AniList completedAt/updatedAt or MyAnimeList finish_date/updated_at.
import type { Entry, Media } from "./core";

export type Recap = {
  year: number;
  titles: number;
  completed: number;
  episodes: number;
  minutes: number;
  topByEpisodes: { media: Media; episodes: number }[];
  topRated: { media: Media; score: number }[];
  genres: [string, number][];
  studios: [string, number][];
  formats: [string, number][];
  months: number[];
  averageScore: number | null;
  firstCompleted?: Media;
  lastCompleted?: Media;
};

type Dated = { y: number; m: number } | undefined;

const fromParts = (d?: { year?: number | null; month?: number | null }): Dated =>
  d?.year ? { y: d.year, m: d.month ?? 0 } : undefined;
const fromIso = (s?: unknown): Dated => {
  if (typeof s !== "string" || !/^\d{4}/.test(s)) return undefined;
  const [y, m] = s.split("-").map(Number);
  return { y, m: m || 0 };
};
const fromUnix = (n?: unknown): Dated => {
  if (typeof n !== "number" || n <= 0) return undefined;
  const d = new Date(n * 1000);
  return { y: d.getFullYear(), m: d.getMonth() + 1 };
};

/** When the entry was finished (completed) or last touched (still watching). */
export function entryDate(entry: Entry): Dated {
  const raw = entry as Entry & {
    completedAt?: { year?: number; month?: number };
    updatedAt?: number;
  };
  const p = (entry.providerData ?? {}) as Record<string, unknown>;
  if (entry.status === "COMPLETED")
    return fromParts(raw.completedAt) ?? fromIso(p.finish_date) ?? fromUnix(raw.updatedAt) ?? fromIso(p.updated_at);
  return fromUnix(raw.updatedAt) ?? fromIso(p.updated_at);
}

/** Minutes per episode: AniList duration, or a typical length by format. */
export function episodeMinutes(media: Media) {
  const duration = (media as Media & { duration?: number | null }).duration;
  if (duration && duration > 0) return duration;
  if (media.format === "MOVIE") return 100;
  if (media.format === "TV_SHORT") return 5;
  if (media.format === "MUSIC") return 4;
  return 24;
}

export function yearsWithData(entries: Entry[]) {
  const years = new Set<number>();
  for (const e of entries) {
    const d = entryDate(e);
    if (d && ["COMPLETED", "CURRENT", "REPEATING"].includes(e.status)) years.add(d.y);
  }
  return [...years].sort((a, b) => b - a);
}

const top = (counts: Map<string, number>, n: number): [string, number][] =>
  [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);

export function computeRecap(entries: Entry[], year: number): Recap {
  const picked = entries
    .map((e) => ({ e, d: entryDate(e) }))
    .filter(({ e, d }) => d?.y === year && ["COMPLETED", "CURRENT", "REPEATING"].includes(e.status));
  const genres = new Map<string, number>();
  const studios = new Map<string, number>();
  const formats = new Map<string, number>();
  const months = Array(12).fill(0);
  let episodes = 0, minutes = 0, completed = 0, scoreSum = 0, scored = 0;
  const done: { media: Media; m: number }[] = [];
  const byEpisodes: { media: Media; episodes: number }[] = [];
  const rated: { media: Media; score: number }[] = [];
  for (const { e, d } of picked) {
    const count =
      e.status === "COMPLETED"
        ? e.progress || e.media.episodes || e.media.chapters || (e.media.format === "MOVIE" ? 1 : 0)
        : e.progress;
    episodes += count;
    if (e.media.type !== "MANGA") minutes += count * episodeMinutes(e.media);
    byEpisodes.push({ media: e.media, episodes: count });
    for (const g of e.media.genres ?? []) genres.set(g, (genres.get(g) ?? 0) + 1);
    const studio = e.media.studios?.nodes?.[0]?.name;
    if (studio) studios.set(studio, (studios.get(studio) ?? 0) + 1);
    if (e.media.format) formats.set(e.media.format, (formats.get(e.media.format) ?? 0) + 1);
    const score = (e.score100 ?? e.score * 10) / 10;
    if (score > 0) {
      scoreSum += score;
      scored++;
      rated.push({ media: e.media, score });
    }
    if (e.status === "COMPLETED") {
      completed++;
      if (d && d.m >= 1 && d.m <= 12) months[d.m - 1]++;
      done.push({ media: e.media, m: d?.m ?? 0 });
    }
  }
  done.sort((a, b) => a.m - b.m);
  return {
    year,
    titles: picked.length,
    completed,
    episodes,
    minutes,
    topByEpisodes: byEpisodes.sort((a, b) => b.episodes - a.episodes).slice(0, 5),
    topRated: rated.sort((a, b) => b.score - a.score).slice(0, 5),
    genres: top(genres, 6),
    studios: top(studios, 3),
    formats: top(formats, 4),
    months,
    averageScore: scored ? Math.round((scoreSum / scored) * 10) / 10 : null,
    firstCompleted: done.find((x) => x.m > 0)?.media,
    lastCompleted: [...done].reverse().find((x) => x.m > 0)?.media,
  };
}

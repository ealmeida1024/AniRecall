import { expect, it } from "vitest";
import {
  mixTasteSeasons,
  preferredSeasons,
  tasteMatches,
  type Entry,
  type Media,
  type Snapshot,
} from "./core";

const anime = (id: number, season: string, seasonYear = 2026): Media => ({
  id,
  title: { romaji: "Anime " + id },
  type: "ANIME",
  status: "FINISHED",
  format: "TV",
  episodes: 12,
  season,
  seasonYear,
  popularity: 100,
  isAdult: false,
  genres: ["Fantasy"],
});
const entry = (media: Media): Entry => ({
  media,
  mediaId: media.id,
  id: media.id,
  status: "COMPLETED",
  score: 8,
  progress: 12,
  groups: [],
});

it("boosts the season once three distinct watched titles point to it, including a pending review", () => {
  const snapshot: Snapshot = {
    id: 1,
    at: 1,
    entries: { 1: entry(anime(1, "SPRING")), 2: entry(anime(2, "SPRING")) },
  };
  const pending = {
    3: { media: anime(3, "SPRING"), decision: "watched" as const, at: 2 },
  };
  expect(preferredSeasons(snapshot, {})).toEqual([]);
  expect(preferredSeasons(snapshot, pending)).toEqual([
    { year: 2026, season: "SPRING", count: 3 },
  ]);
  const summer = { media: anime(4, "SUMMER"), links: [] },
    spring = { media: anime(5, "SPRING"), links: [] };
  const ranked = tasteMatches([summer, spring], snapshot, pending);
  expect(ranked.map((result) => result.candidate.media.id)).toEqual([5, 4]);
  expect(ranked[0].seasonAffinity?.count).toBe(3);
});
it("keeps an outside-season option among four consecutive boosted results", () => {
  const signal = { year: 2026, season: "SPRING", count: 4 };
  const rows = [1, 2, 3, 4, 5].map((id) => ({
    id,
    seasonAffinity: id < 5 ? signal : undefined,
  }));
  expect(mixTasteSeasons(rows).map((row) => row.id)).toEqual([1, 2, 3, 5, 4]);
});

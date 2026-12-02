import { expect, it } from "vitest";
import type { Entry, Media } from "./core";
import { computeRecap, entryDate, yearsWithData } from "./recap";

const media = (id: number, extra: Partial<Media> & { duration?: number } = {}) =>
  ({
    id, type: "ANIME", format: "TV", episodes: 12, genres: ["Action"], title: { romaji: "Show " + id },
    studios: { nodes: [{ name: "Studio A" }] }, ...extra,
  }) as unknown as Media;
const entry = (id: number, status: string, progress: number, extra: Record<string, unknown> = {}, m: Partial<Media> & { duration?: number } = {}) =>
  ({ id, mediaId: id, status, score: 0, score100: 0, progress, groups: [], media: media(id, m), ...extra }) as unknown as Entry;

const list = [
  entry(1, "COMPLETED", 24, { completedAt: { year: 2026, month: 3 }, score100: 90 }, { duration: 24, genres: ["Action", "Drama"] }),
  entry(2, "COMPLETED", 12, { completedAt: { year: 2026, month: 11 }, score100: 70 }, { duration: 23 }),
  entry(3, "CURRENT", 5, { updatedAt: Date.UTC(2026, 5, 1) / 1000 }),
  entry(4, "COMPLETED", 1, { completedAt: { year: 2025, month: 1 } }, { format: "MOVIE", episodes: 1 }),
  entry(5, "PLANNING", 0, { updatedAt: Date.UTC(2026, 1, 1) / 1000 }),
];

it("dates completed entries by completion and current ones by last update", () => {
  expect(entryDate(list[0])).toEqual({ y: 2026, m: 3 });
  expect(entryDate(list[2])?.y).toBe(2026);
  expect(yearsWithData(list)).toEqual([2026, 2025]);
});

it("totals a year: titles, episodes, hours, top shows, genres, scores, months", () => {
  const r = computeRecap(list, 2026);
  expect(r.titles).toBe(3);
  expect(r.completed).toBe(2);
  expect(r.episodes).toBe(24 + 12 + 5);
  expect(r.minutes).toBe(24 * 24 + 12 * 23 + 5 * 24);
  expect(r.topByEpisodes[0].media.id).toBe(1);
  expect(r.topRated.map((x) => x.score)).toEqual([9, 7]);
  expect(r.averageScore).toBe(8);
  expect(r.genres[0]).toEqual(["Action", 3]);
  expect(r.months[2]).toBe(1);
  expect(r.months[10]).toBe(1);
  expect(r.firstCompleted?.id).toBe(1);
  expect(r.lastCompleted?.id).toBe(2);
});

it("counts a film as one episode of about 100 minutes", () => {
  const r = computeRecap(list, 2025);
  expect(r.episodes).toBe(1);
  expect(r.minutes).toBe(100);
});

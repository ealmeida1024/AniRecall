import { afterEach, describe, expect, it } from "vitest";
import { listed, setLinkedIds, type Media, type Snapshot } from "./core";
import { missingFor, writable } from "./linked";

const media = (id: number, title: string, type = "ANIME") => ({ id, idMal: id + 1000, type, title: { romaji: title } }) as unknown as Media;
const snap = (provider: Snapshot["provider"], ids: number[], status = "COMPLETED") =>
  ({
    id: 1,
    provider,
    at: 0,
    entries: Object.fromEntries(ids.map((id) => [id, { mediaId: id, id, status, progress: 12, score: 0, groups: [], media: media(id, "Show " + id) }])),
  }) as unknown as Snapshot;

afterEach(() => setLinkedIds([]));

it("treats titles on a linked account as already listed", () => {
  const main = snap("anilist", [1]);
  expect(listed(main, media(2, "x"))).toBe(false);
  setLinkedIds([2]);
  expect(listed(main, media(2, "x"))).toBe(true);
});

it("finds what each list is missing, once per title, main list first", () => {
  const main = snap("anilist", [1, 2]);
  const simkl = snap("simkl", [2, 3], "CURRENT");
  const sources = [{ name: "AniList", snapshot: main }, { name: "Simkl", snapshot: simkl }];
  expect(missingFor(simkl, sources, "ANIME").map((m) => [m.media.id, m.status, m.from])).toEqual([[1, "COMPLETED", "AniList"]]);
  expect(missingFor(main, sources, "ANIME").map((m) => [m.media.id, m.status, m.from])).toEqual([[3, "CURRENT", "Simkl"]]);
});

it("knows which accounts can be written to", () => {
  expect(writable({ provider: "anilist", id: 1, name: "a", credential: "k" })).toBe(true);
  expect(writable({ provider: "anilist", id: 1, name: "a" })).toBe(false);
  expect(writable({ provider: "kitsu", id: 1, name: "a", credential: "k" })).toBe(false);
  expect(writable({ provider: "simkl", id: 1, name: "a", credential: "k", clientId: "c" })).toBe(true);
});

describe("mismatchesFor", () => {
  const item = (id: number) => ({ id, idMal: id + 1000, type: "ANIME", title: { romaji: "T" + id }, format: "TV" }) as never;
  const snap = (entries: [number, string, number, number][]) =>
    ({ id: 1, at: 0, entries: Object.fromEntries(entries.map(([id, status, progress, score100]) => [id, { media: item(id), mediaId: id, id, groups: [], status, progress, score: score100 / 10, score100 }])) }) as never;
  it("finds status, progress and score differences, comparing scores on the target's scale", async () => {
    const { mismatchesFor } = await import("./linked");
    const target = { account: { provider: "anilist", id: 1, name: "a", scoreFormat: "POINT_5" } as never, snapshot: snap([[1, "CURRENT", 5, 0], [2, "COMPLETED", 12, 80], [3, "COMPLETED", 12, 80]]) };
    const other = snap([[1, "COMPLETED", 12, 90], [2, "COMPLETED", 12, 76], [3, "COMPLETED", 12, 40]]);
    const rows = mismatchesFor(target, [{ name: "MAL", snapshot: other }], "ANIME");
    expect(rows.map((r) => r.media.id)).toEqual([1, 3]);
    expect(rows[0].diff).toEqual({ status: true, progress: true, score: true });
    expect(rows[1].diff).toEqual({ status: false, progress: false, score: true });
  });
});

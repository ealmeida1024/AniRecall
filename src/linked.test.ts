import { afterEach, expect, it } from "vitest";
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

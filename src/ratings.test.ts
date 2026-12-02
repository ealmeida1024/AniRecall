import { beforeEach, expect, it, vi } from "vitest";
import type { Account, Entry } from "./core";
import { applyRating, needsRating, undoRating } from "./ratings";

const graph = vi.hoisted(() => vi.fn());
const mal = vi.hoisted(() => vi.fn());
vi.mock("./api", () => ({ credentialGraph: () => graph }));
vi.mock("./mal", () => ({ rateMal: mal }));

const account: Account = {
  provider: "anilist",
  name: "Example",
  id: 21,
  credential: "example",
};
const entry = { mediaId: 7, id: 10, score: 0, status: "COMPLETED" } as Entry;

beforeEach(() => {
  graph.mockReset();
  mal.mockReset();
});

it("assigns a score to an existing unrated entry without changing other fields", async () => {
  graph
    .mockResolvedValueOnce({
      Viewer: { id: 21 },
      MediaList: { id: 10, score: 0 },
    })
    .mockResolvedValueOnce({ SaveMediaListEntry: { id: 10, score: 80 } });
  await applyRating(account, entry, 8);
  expect(graph).toHaveBeenNthCalledWith(
    2,
    "mutation($id:Int!,$score:Int!){SaveMediaListEntry(id:$id,scoreRaw:$score){id score(format:POINT_100)}}",
    { id: 10, score: 80 },
    true,
  );
});

it("protects remote scores and prevents writes for a different viewer", async () => {
  graph
    .mockResolvedValueOnce({
      Viewer: { id: 21 },
      MediaList: { id: 10, score: 70 },
    })
    .mockResolvedValueOnce({
      Viewer: { id: 22 },
      MediaList: { id: 10, score: 0 },
    });
  await expect(applyRating(account, entry, 8)).rejects.toThrow(/changed/);
  await expect(applyRating(account, entry, 8)).rejects.toThrow(/changed/);
  expect(graph.mock.calls.every(([query]) => query.startsWith("query"))).toBe(
    true,
  );
});

it("only asks to rate titles you are watching or have watched", () => {
  expect(needsRating({ ...entry, status: "COMPLETED" })).toBe(true);
  expect(needsRating({ ...entry, status: "CURRENT" })).toBe(true);
  expect(needsRating({ ...entry, status: "REPEATING" })).toBe(true);
  expect(needsRating({ ...entry, status: "PLANNING" })).toBe(false);
  expect(needsRating({ ...entry, status: "PAUSED" })).toBe(false);
  expect(needsRating({ ...entry, status: "DROPPED" })).toBe(false);
  expect(needsRating({ ...entry, score: 0, score100: 60 })).toBe(false);
});

it("routes a MyAnimeList score to the provider entry ID", async () => {
  const malAccount = { ...account, provider: "mal" } as const;
  await applyRating(malAccount, entry, 6);
  expect(mal).toHaveBeenCalledWith(malAccount, 10, 6, undefined, "ANIME");
  expect(graph).not.toHaveBeenCalled();
});

it("undoes a synced score only while the site still shows that score", async () => {
  graph
    .mockResolvedValueOnce({ Viewer: { id: 21 }, MediaList: { id: 10, score: 80 } })
    .mockResolvedValueOnce({ SaveMediaListEntry: { id: 10, score: 0 } });
  await undoRating(account, { ...entry, mediaId: 7 } as Entry, 8);
  expect(graph).toHaveBeenNthCalledWith(
    2,
    "mutation($id:Int!){SaveMediaListEntry(id:$id,scoreRaw:0){id score(format:POINT_100)}}",
    { id: 10 },
    true,
  );
});

it("leaves a score alone if it was changed on the site after syncing", async () => {
  graph.mockResolvedValueOnce({ Viewer: { id: 21 }, MediaList: { id: 10, score: 90 } });
  await expect(undoRating(account, entry, 8)).rejects.toThrow(/changed since the sync/);
  expect(graph).toHaveBeenCalledTimes(1);
});

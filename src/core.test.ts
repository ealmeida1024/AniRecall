import { describe, expect, it, vi } from "vitest";
import { importList, type Graph } from "./api";
import {
  candidates,
  rank,
  tasteMatches,
  type Entry,
  type Media,
  type Snapshot,
} from "./core";
const media = (id: number, status = "FINISHED"): Media => ({
  id,
  status,
  type: "ANIME",
  title: { romaji: "Anime " + id },
  format: "TV",
  episodes: 12,
  seasonYear: 2020,
  season: "SPRING",
  genres: ["Action"],
  popularity: 500,
  isAdult: false,
});
const entry = (m: Media, status: Entry["status"] = "COMPLETED"): Entry => ({
  id: 1000 + m.id,
  mediaId: m.id,
  status,
  media: m,
  progress: 12,
  score: 8,
  groups: [],
});
describe("import", () => {
  it("combines pages, custom lists and all statuses without replacing scores", async () => {
    const a = entry(media(1)),
      b = entry(media(2), "PLANNING");
    const call = vi
      .fn()
      .mockResolvedValueOnce({
        User: { id: 42 },
        MediaListCollection: {
          hasNextChunk: true,
          lists: [{ name: "Completed", entries: [a] }],
        },
      })
      .mockResolvedValueOnce({
        MediaListCollection: {
          hasNextChunk: false,
          lists: [
            { name: "Favorites", isCustomList: true, entries: [a] },
            { name: "Planning", entries: [b] },
          ],
        },
      });
    const progress = vi.fn();
    const data = await importList(
      false,
      progress,
      call as Graph,
      "test-profile",
    );
    expect(Object.values(data.entries)).toHaveLength(2);
    expect(data.entries[1]).toMatchObject({
      score: 8,
      progress: 12,
      groups: ["Favorites"],
    });
    expect(progress.mock.calls).toEqual([[1], [2]]);
    expect(call.mock.calls[0][0]).toContain("perChunk:500");
    expect(call).toHaveBeenCalledTimes(2);
  });
  it("rejects the collection if the authenticated viewer does not match", async () => {
    const call = vi
      .fn()
      .mockResolvedValue({ User: { id: 1 }, Viewer: { id: 2 } });
    await expect(
      importList(true, undefined, call as Graph, "test-profile"),
    ).rejects.toThrow("mismatch");
    expect(call).toHaveBeenCalledTimes(1);
  });
  it("fails closed when a promised page has GraphQL errors", async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce({
        User: { id: 42 },
        MediaListCollection: {
          hasNextChunk: true,
          lists: [{ name: "Completed", entries: [entry(media(1))] }],
        },
      })
      .mockRejectedValueOnce(new Error("Offline"));
    await expect(
      importList(false, undefined, call as Graph, "test-profile"),
    ).rejects.toThrow("Offline");
  });
});
it("finds meaningful taste matches with shared genres, themes and studios", () => {
  const favorite = {
    ...media(1),
    tags: [
      { name: "Time travel", isMediaSpoiler: false, isGeneralSpoiler: false },
    ],
    studios: { nodes: [{ name: "Studio A" }] },
  };
  const similar = { ...favorite, id: 2 };
  const genreOnly = media(3);
  const unrelated = { ...media(4), genres: ["Comedy"] };
  const snapshot: Snapshot = { id: 1, at: 1, entries: { 1: entry(favorite) } };
  const ranked = tasteMatches(
    candidates(snapshot, {}, [favorite, similar, genreOnly, unrelated]),
    snapshot,
    {},
  );
  expect(ranked.map((item) => item.candidate.media.id)).toEqual([2, 3]);
  expect(ranked[0].best).toMatchObject({
    seed: favorite,
    genres: ["Action"],
    themes: ["Time travel"],
    studios: ["Studio A"],
  });
});
describe("discovery", () => {
  it("deduplicates IDs across list, reviews, relationships and catalogue, prioritizing missing seasons", () => {
    const first = media(1),
      planned = media(2),
      sequel = media(3),
      rejected = media(4),
      future = media(5, "NOT_YET_RELEASED"),
      other = media(6),
      uncertain = media(7),
      queued = media(8);
    first.relations = {
      edges: [planned, sequel, rejected, future, uncertain, queued].map(
        (node) => ({ node, relationType: "SEQUEL" }),
      ),
    };
    const snapshot: Snapshot = {
      id: 1,
      at: 1,
      entries: { 1: entry(first), 2: entry(planned, "PLANNING") },
    };
    const reviews = {
      4: { media: rejected, decision: "never", at: 0 },
      7: { media: uncertain, decision: "uncertain", at: 0 },
      8: { media: queued, decision: "watched", at: 0 },
    } as const;
    const result = rank(
      candidates(snapshot, reviews, [
        planned,
        sequel,
        sequel,
        rejected,
        future,
        other,
        uncertain,
        queued,
      ]),
      snapshot,
      reviews,
    );
    expect(result.map((x) => x.media.id)).toEqual([3, 6]);
    expect(result[0].links[0].kind).toBe("SEQUEL");
  });
});

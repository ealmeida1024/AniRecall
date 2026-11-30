import { expect, it, vi } from "vitest";
import { type Graph, signature } from "./api";
import { type Media, type Review, type Snapshot } from "./core";
import { syncAddition, syncRemoval } from "./sync";
const media: Media = {
  id: 7,
  title: { romaji: "Seven" },
  type: "ANIME",
  status: "FINISHED",
  format: "TV",
  episodes: 12,
  isAdult: false,
  seasonYear: 2022,
  season: "FALL",
  popularity: 100,
  genres: [],
};
const review: Review = { media, decision: "watched", at: 1 };
const snapshot: Snapshot = { id: 42, at: 1, entries: {} };

it.each([
  ["watching", "CURRENT"],
  ["planning", "PLANNING"],
  ["dropped", "DROPPED"],
] as const)("queues %s with zero progress", async (decision, status) => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ Viewer: { id: 42 } })
    .mockResolvedValueOnce({ Media: { mediaListEntry: null } })
    .mockResolvedValueOnce({ SaveMediaListEntry: { id: 8, mediaId: 7 } });
  await syncAddition(snapshot, { ...review, decision }, request as Graph);
  expect(request.mock.calls[2][1]).toEqual({ id: 7, status, progress: 0 });
});
it("checks viewer and remote entry, and adds a completed title without a rating", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ Viewer: { id: 42 } })
    .mockResolvedValueOnce({ Media: { mediaListEntry: null } })
    .mockResolvedValueOnce({ SaveMediaListEntry: { id: 8, mediaId: 7 } });
  expect(
    (await syncAddition(snapshot, review, request as Graph))?.entryId,
  ).toBe(8);
  expect(request.mock.calls[2][1]).toEqual({
    id: 7,
    status: "COMPLETED",
    progress: 12,
  });
  expect(request.mock.calls[2][0]).not.toContain("score:");
});
it("never upserts a title already present when individually rechecked", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ Viewer: { id: 42 } })
    .mockResolvedValueOnce({ Media: { mediaListEntry: { id: 8 } } });
  expect(
    await syncAddition(snapshot, review, request as Graph),
  ).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(2);
});
it("queues completed manga with its chapter count", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ Viewer: { id: 42 } })
    .mockResolvedValueOnce({ Media: { mediaListEntry: null } })
    .mockResolvedValueOnce({ SaveMediaListEntry: { id: 8, mediaId: 7 } });
  await syncAddition(
    { ...snapshot, kind: "MANGA" },
    { ...review, media: { ...media, type: "MANGA", episodes: null, chapters: 36 } },
    request as Graph,
  );
  expect(request.mock.calls[2][1]).toEqual({ id: 7, status: "COMPLETED", progress: 36 });
});
it("rejects missing or excessive partial-episode progress", async () => {
  const request = vi.fn();
  await expect(
    syncAddition(
      snapshot,
      { ...review, decision: "partial", status: "PAUSED", progress: 13 },
      request as Graph,
    ),
  ).rejects.toThrow("episode count");
  expect(request).not.toHaveBeenCalled();
});
it("does not undo an entry with changed remote progress", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ Viewer: { id: 42 } })
    .mockResolvedValueOnce({
      Media: { mediaListEntry: { id: 8, progress: 3 } },
    });
  const audit = {
    mediaId: 7,
    entryId: 8,
    signature: signature({ id: 8, progress: 12 }),
    at: 1,
  };
  const checked = {
    ...snapshot,
    entries: {
      7: {
        id: 8,
        mediaId: 7,
        media,
        status: "COMPLETED" as const,
        score: 0,
        progress: 3,
        groups: [],
      },
    },
  };
  await expect(syncRemoval(checked, audit, request as Graph)).rejects.toThrow(
    "changed",
  );
  expect(request).toHaveBeenCalledTimes(2);
});

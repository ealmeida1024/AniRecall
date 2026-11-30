import { expect, it, vi } from "vitest";
import { addMal, importMal, type MalRequest } from "./mal";
import { listed, type Account, type Media, type Snapshot } from "./core";
import { syncAddition } from "./sync";
import { type Graph } from "./api";

const active: Account = {
  provider: "mal",
  id: 19,
  name: "reader",
  credential: "mal:19",
};
const anime: Media = {
  id: 99,
  idMal: 42,
  title: { romaji: "Example" },
  type: "ANIME",
  status: "FINISHED",
  format: "TV",
  episodes: 12,
  seasonYear: 2002,
  season: "FALL",
  popularity: 100,
  isAdult: false,
  genres: ["Action"],
};
const empty: Snapshot = {
  id: 19,
  provider: "mal",
  entries: {},
  malIds: {},
  at: 1,
};
it("imports all MAL pages, keeps unmapped titles and deduplicates canonical and MAL IDs", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ id: 19 })
    .mockResolvedValueOnce({
      data: [
        {
          node: { id: 42, title: "Example" },
          list_status: {
            status: "completed",
            score: 9,
            num_episodes_watched: 12,
          },
        },
      ],
      paging: { next: "next" },
    })
    .mockResolvedValueOnce({
      data: [
        {
          node: { id: 43, title: "Unmapped" },
          list_status: { status: "watching", num_episodes_watched: 2 },
        },
      ],
    });
  const map = vi.fn().mockResolvedValue([anime]);
  const result = await importMal(active, undefined, request as MalRequest, map);
  expect(request.mock.calls[2][2]).toEqual({ offset: 1 });
  expect(map).toHaveBeenCalledWith([42, 43]);
  expect(result.entries[99]).toMatchObject({
    status: "COMPLETED",
    score: 9,
    progress: 12,
  });
  expect(result.entries[-43]).toMatchObject({ status: "CURRENT", progress: 2 });
  expect(listed(result, { ...anime, id: -42 })).toBe(true);
  expect(listed(result, { ...anime, id: 301, idMal: 43 })).toBe(true);
});
it("rejects a mismatched provider before writing any MAL title", async () => {
  const request = vi.fn();
  await expect(
    addMal(
      active,
      { ...empty, id: 20 },
      { media: anime, decision: "watched", at: 0 },
      "COMPLETED",
      12,
      request as MalRequest,
    ),
  ).rejects.toThrow("does not match");
  expect(request).not.toHaveBeenCalled();
});
it("keeps the individual existence check after batch verification", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ my_list_status: { status: "completed" } });
  await expect(
    addMal(
      active,
      empty,
      { media: anime, decision: "watched", at: 0 },
      "COMPLETED",
      12,
      request as MalRequest,
      true,
    ),
  ).resolves.toBeUndefined();
  expect(request.mock.calls.map((call) => call[1])).toEqual(["entry"]);
});
it("uses two AniList requests per added title once the account is verified", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce({ Media: { mediaListEntry: null } })
    .mockResolvedValueOnce({ SaveMediaListEntry: { id: 10, mediaId: 99 } });
  const audit = await syncAddition(
    { id: 19, entries: {}, at: 1 },
    { media: anime, decision: "watched", at: 0 },
    request as Graph,
    true,
  );
  expect(audit?.entryId).toBe(10);
  expect(request).toHaveBeenCalledTimes(2);
});

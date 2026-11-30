import { expect, it, vi } from "vitest";
import { fetchDiscoveryBatch, lookupAnime, type Graph } from "./api";
import { prioritizeContinuity, prioritizeGenres, type Media } from "./core";

it("keeps every genre available and preserves continuity across priority groups", () => {
  const items = [
    { media: { id: 1, genres: ["Comedy"] } as Media },
    { media: { id: 2, genres: ["Romance"] } as Media },
    { media: { id: 3, genres: ["Fantasy", "Romance"] } as Media },
    { media: { id: 4, genres: ["Fantasy"] } as Media },
    { media: { id: 5, genres: [] } as Media },
  ];
  const ranked = prioritizeGenres(items, ["Fantasy", "Romance"]);
  expect(ranked.map(({ media }) => media.id)).toEqual([3, 4, 2, 1, 5]);
  expect(prioritizeContinuity(ranked, {
    before: new Map([[3, new Set([1])]]),
    hidden: new Set(),
    key: (media) => media.id,
  }).map(({ media }) => media.id)).toEqual([1, 3, 4, 2, 5]);
});

it("looks past empty pages and stops at the first eligible page", async () => {
  const ignored = { id: 1 } as Media,
    eligible = { id: 2 } as Media;
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({ items: [ignored], next: true })
    .mockResolvedValueOnce({ items: [], next: true })
    .mockResolvedValueOnce({ items: [eligible], next: true });
  const onPage = vi.fn();
  await fetchDiscoveryBatch(
    7,
    fetch,
    (items) => items.some((m) => m.id === 2),
    onPage,
  );
  expect(fetch.mock.calls).toEqual([[7], [8], [9]]);
  expect(onPage).toHaveBeenLastCalledWith([ignored, eligible], 9, true);
});
it("bounds each scan and resumes through the returned cursor even if all items are excluded", async () => {
  const fetch = vi.fn().mockResolvedValue({ items: [], next: true });
  const onPage = vi.fn();
  await fetchDiscoveryBatch(1, fetch, () => false, onPage);
  expect(fetch.mock.calls).toEqual([[1], [2], [3], [4]]);
  expect(onPage).toHaveBeenLastCalledWith([], 4, true);
  fetch.mockResolvedValueOnce({ items: [], next: false });
  await fetchDiscoveryBatch(5, fetch, () => false, onPage);
  expect(onPage).toHaveBeenLastCalledWith([], 5, false);
});
it("ignores a response from a browse that was replaced while it was loading", async () => {
  let current = true;
  const fetch = vi.fn(async () => {
    current = false;
    return { items: [{ id: 10 } as Media], next: true };
  });
  const publish = vi.fn();
  await fetchDiscoveryBatch(
    1,
    fetch,
    () => false,
    publish,
    () => current,
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(publish).not.toHaveBeenCalled();
});

it("search accepts AniList URLs and names without using the recommendation pool", async () => {
  const request = vi.fn().mockResolvedValue({
    Page: { pageInfo: { hasNextPage: false }, media: [] },
  });
  await lookupAnime(
    "https://anilist.co/anime/16498/Attack-on-Titan/",
    1,
    request as Graph,
  );
  expect(request.mock.calls[0][1]).toEqual({
    id: 16498,
    page: 1,
    search: undefined,
  });
  await lookupAnime("Cowboy Bebop", 2, request as Graph);
  expect(request.mock.calls[1][1]).toEqual({
    id: undefined,
    page: 2,
    search: "Cowboy Bebop",
  });
});

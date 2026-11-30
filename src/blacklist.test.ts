import { expect, it } from "vitest";
import { blacklistedIds, candidates, type Media, type Snapshot } from "./core";
const anime = (id: number): Media => ({
  id,
  type: "ANIME",
  title: { romaji: "Title " + id },
  status: "FINISHED",
  format: "TV",
  episodes: 12,
  seasonYear: 2020,
  season: "SPRING",
  popularity: 200,
  genres: [],
  isAdult: false,
});
it("blocks connected franchise entries across candidate sources without blocking a shared-character crossover", () => {
  const root = anime(1),
    movie = anime(2),
    later = anime(3),
    crossover = anime(4);
  root.relations = {
    edges: [
      { node: movie, relationType: "SIDE_STORY" },
      { node: crossover, relationType: "CHARACTER" },
    ],
  };
  later.relations = { edges: [{ node: movie, relationType: "PREQUEL" }] };
  const snapshot: Snapshot = { id: 7, entries: {}, at: 0 };
  const ids = blacklistedIds({ 1: { media: root, ids: [] } }, [later]);
  expect([...ids]).toEqual([1, 2, 3]);
  expect(
    candidates(snapshot, {}, [root, movie, later, crossover], [], ids).map(
      (c) => c.media.id,
    ),
  ).toEqual([4]);
  expect(candidates(snapshot, {}, [root, movie, later, crossover]).length).toBe(
    4,
  );
});

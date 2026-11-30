import { expect, it } from "vitest";
import {
  candidates,
  continuity,
  fresh,
  prioritizeContinuity,
  reversibleReviews,
  rewindReviews,
  tasteMatches,
  withReviewHistory,
  type Media,
  type Local,
  type Snapshot,
  type Entry,
} from "./core";

function anime(id: number, year: number, genres = ["Mystery"]): Media {
  return {
    id,
    title: { romaji: "Anime " + id },
    type: "ANIME",
    status: "FINISHED",
    isAdult: false,
    format: "TV",
    episodes: 12,
    seasonYear: year,
    season: "FALL",
    popularity: 3000,
    genres,
  };
}
function edge(relationType: string, node: Media) {
  return { relationType, node };
}
const snapshot: Snapshot = { id: 1, at: 1, entries: {} };
it("suppresses known sequels transitively after Never watched, while leaving unrelated films and titles available", () => {
  const a = anime(1, 2016),
    b = anime(2, 2018),
    c = anime(3, 2020),
    film = anime(4, 2021),
    unrelated = anime(5, 2019);
  a.relationHints = { edges: [edge("SEQUEL", b), edge("SIDE_STORY", film)] };
  c.relations = { edges: [edge("PREQUEL", b)] };
  const known = [a, b, c, film, unrelated];
  const graph = continuity(
    known,
    { 1: { media: a, decision: "never", at: 1 } },
    snapshot,
  );
  expect([...graph.hidden]).toEqual([2, 3]);
  expect(
    prioritizeContinuity(
      candidates(snapshot, {}, [c, film, b, a, unrelated]),
      continuity(known, {}, snapshot),
    ).map((c) => c.media.id),
  ).toEqual([1, 2, 3, 4, 5]);
  expect([...continuity(known, {}, snapshot).hidden]).toEqual([]);
});
it("can promote an earlier series from shallow metadata even if only a sequel was browsed", () => {
  const earlier = anime(10, 2014),
    later = anime(11, 2016);
  later.relationHints = { edges: [edge("PREQUEL", earlier)] };
  const available = candidates(snapshot, {}, [later]);
  expect(
    prioritizeContinuity(
      available,
      continuity([later, earlier], {}, snapshot),
    ).map((c) => c.media.id),
  ).toEqual([10, 11]);
});
it("uses equally similar high-scored titles ahead of lower-scored matches", () => {
  const seed = (id: number, genres: string[], score100: number): Entry => ({
    id,
    mediaId: id,
    media: anime(id, 2020, genres),
    groups: [],
    status: "COMPLETED",
    score: score100 / 10,
    score100,
    progress: 12,
  });
  const history = {
    ...snapshot,
    entries: { 1: seed(1, ["Fantasy"], 100), 2: seed(2, ["Drama"], 40) },
  };
  const high = anime(9, 2020, ["Fantasy"]),
    low = anime(8, 2020, ["Drama"]);
  const results = tasteMatches(
    candidates(history, {}, [low, high]),
    history,
    {},
  );
  expect(results.map((result) => result.candidate.media.id)).toEqual([9, 8]);
  expect(results[0].best?.seed.id).toBe(1);
});
it("uses a newly watched local title immediately, while it is still pending sync", () => {
  const watched = anime(21, 2020, ["Fantasy", "Adventure"]);
  const discovery = anime(22, 2021, ["Fantasy", "Adventure"]);
  const unrelated = anime(23, 2020, ["Sports"]);
  const review = { media: watched, decision: "watched" as const, at: 1 };
  const before = tasteMatches(
    candidates(snapshot, {}, [discovery, unrelated]),
    snapshot,
    {},
  );
  const after = tasteMatches(
    candidates(snapshot, { 21: review }, [discovery, unrelated]),
    snapshot,
    { 21: review },
  );
  expect(before).toEqual([]);
  expect(after.map((result) => result.candidate.media.id)).toEqual([22]);
  expect(after[0].best?.seed.id).toBe(21);
});
it("rewinds multiple steps around a synced entry and leaves the synced review alone", () => {
  const reviewed = Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((id) => [
      id,
      { media: anime(id, 2010), decision: "watched", at: id, synced: id === 5 },
    ]),
  ) as Local["reviews"];
  const local: Local = {
    ...fresh,
    reviews: reviewed,
    reviewTrail: [1, 2, 3, 4, 5, 6].map((id) => ({
      mode: "smart",
      changes: [{ id }],
    })),
  };
  const history = reversibleReviews(local);
  expect(history.map((step) => step.media.id)).toEqual([6, 4, 3, 2, 1]);
  const rewind = rewindReviews(local, history[2].index);
  expect(rewind?.media.id).toBe(3);
  expect(rewind?.count).toBe(3);
  expect(Object.keys(rewind?.result.reviews ?? {})).toEqual(["1", "2", "5"]);
  expect(
    reversibleReviews(rewind!.result).map((step) => step.media.id),
  ).toEqual([2, 1]);
});
it("recovers missing local undo history for old profiles without reviving a cleared trail", () => {
  const local: Local = {
    ...fresh,
    reviews: { 1: { media: anime(1, 2010), decision: "never", at: 1 } },
  };
  expect(reversibleReviews(withReviewHistory(local))).toHaveLength(1);
  expect(
    reversibleReviews(withReviewHistory({ ...local, reviewTrail: [] })),
  ).toHaveLength(0);
});

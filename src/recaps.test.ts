import { expect, it } from "vitest";
import { recapIds, type Media } from "./core";
const anime = (
  id: number,
  english = "Anime " + id,
  description?: string,
): Media => ({
  id,
  type: "ANIME",
  title: { romaji: english, english },
  description,
  format: "TV",
  episodes: 12,
  status: "FINISHED",
  isAdult: false,
  season: "SPRING",
  seasonYear: 2022,
  popularity: 1000,
  genres: [],
});
it("reads SUMMARY and COMPILATION in the source-to-recap direction", () => {
  const original = anime(1),
    recap = anime(2),
    movie = anime(3),
    sequel = anime(4);
  original.relations = {
    edges: [
      { relationType: "SUMMARY", node: recap },
      { relationType: "COMPILATION", node: movie },
      { relationType: "SEQUEL", node: sequel },
    ],
  };
  recap.relations = { edges: [{ relationType: "PARENT", node: original }] };
  expect([...recapIds([original, recap])]).toEqual([2, 3]);
});
it("detects descriptive recap markers even on lightweight alternative film entries", () => {
  const original = anime(1),
    film = anime(
      2,
      "Crimson Bow and Arrow",
      "<i>A recompilation of the anime series.</i> The films feature new dubbing.",
    );
  original.relations = { edges: [{ relationType: "ALTERNATIVE", node: film }] };
  expect([
    ...recapIds([
      original,
      anime(3, "Chronicle", "Movie compiling the first three seasons."),
      anime(4, "Arc: Recap"),
    ]),
  ]).toEqual([2, 3, 4]);
});
it("keeps an alternate adaptation or sequel that merely mentions a recap", () => {
  const original = anime(1),
    alternate = anime(2, "Alternate Edition", "A new adaptation of the manga."),
    sequel = anime(
      3,
      "Season 2",
      "The adventure continues after a brief recap.",
    );
  original.relations = {
    edges: [
      { relationType: "ALTERNATIVE", node: alternate },
      { relationType: "SEQUEL", node: sequel },
    ],
  };
  expect(recapIds([original])).toEqual(new Set());
});

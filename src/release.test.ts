import { expect, it } from "vitest";
import { matchesRelease, type Media } from "./core";
const spring = { season: "SPRING", seasonYear: 2026 } as Media;
it("combines release year with the AniList season", () => {
  expect(matchesRelease(spring, 2026, "SPRING")).toBe(true);
  expect(matchesRelease(spring, 2026, "SUMMER")).toBe(false);
  expect(matchesRelease(spring, 2025, "SPRING")).toBe(false);
  expect(matchesRelease(spring, undefined, "SPRING")).toBe(true);
});
it("uses the first release date if AniList has no season year", () => {
  const movie = {
    seasonYear: null,
    season: null,
    startDate: { year: 2026, month: 4, day: 1 },
  } as Media;
  expect(matchesRelease(movie, 2026)).toBe(true);
  expect(matchesRelease(movie, 2026, "SPRING")).toBe(false);
});

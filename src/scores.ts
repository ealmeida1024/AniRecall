// Score scales. Every score is kept on a 0-100 base and converted to each account's own scale,
// so 8/10 on MyAnimeList becomes 80 on an AniList 100-point list, 8.0 on a 10-point decimal
// list, 4 stars on a 5-star list or a smiley on a 3-point list.
import type { Account, Entry } from "./core";

export type ScoreFormat = "POINT_100" | "POINT_10_DECIMAL" | "POINT_10" | "POINT_5" | "POINT_3";
export const scoreFormats: ScoreFormat[] = ["POINT_100", "POINT_10_DECIMAL", "POINT_10", "POINT_5", "POINT_3"];

/** The scale an account scores on. AniList follows the user's setting; MyAnimeList and Simkl use 1-10. */
export const formatOf = (account?: Pick<Account, "provider" | "scoreFormat">): ScoreFormat =>
  account?.provider === "anilist" ? (account.scoreFormat ?? "POINT_10") : "POINT_10";

/** An entry's score on the 0-100 base (0 = no score). */
export const score100 = (entry?: Pick<Entry, "score" | "score100">) =>
  !entry ? 0 : (entry.score100 ?? (entry.score <= 10 ? entry.score * 10 : entry.score));

/** A 0-100 score as it would be stored on the given scale. 0 stays 0; any real score is at least the lowest step. */
export function toScale(base: number, format: ScoreFormat): number {
  if (!base || base <= 0) return 0;
  const s = Math.min(100, base);
  switch (format) {
    case "POINT_100":
      return Math.max(1, Math.round(s));
    case "POINT_10_DECIMAL":
      return Math.max(0.1, Math.round(s) / 10);
    case "POINT_10":
      return Math.max(1, Math.round(s / 10));
    case "POINT_5":
      return Math.max(1, Math.round(s / 20));
    case "POINT_3":
      // AniList's own bands: 1-35 :(  36-60 :|  61-100 :)
      return s <= 35 ? 1 : s <= 60 ? 2 : 3;
  }
}

/** A value on the given scale back to the 0-100 base. */
export function fromScale(value: number, format: ScoreFormat): number {
  if (!value || value <= 0) return 0;
  switch (format) {
    case "POINT_100":
      return Math.round(value);
    case "POINT_10_DECIMAL":
    case "POINT_10":
      return Math.round(value * 10);
    case "POINT_5":
      return Math.round(value * 20);
    case "POINT_3":
      return value >= 3 ? 85 : value >= 2 ? 60 : 35;
  }
}

/** The 0-100 value to send so the site stores exactly `toScale(base, format)`. */
export const writeValue = (base: number, format: ScoreFormat) => fromScale(toScale(base, format), format);

/** Two scores are the same on this scale. */
export const sameScore = (a: number, b: number, format: ScoreFormat) => toScale(a, format) === toScale(b, format);

/** A score as people read it on that scale: "80", "8.0", "8/10", "4★", ":)". "–" for no score. */
export function showScore(base: number, format: ScoreFormat): string {
  const v = toScale(base, format);
  if (!v) return "–";
  switch (format) {
    case "POINT_100":
      return v + "/100";
    case "POINT_10_DECIMAL":
      return v.toFixed(1) + "/10";
    case "POINT_10":
      return v + "/10";
    case "POINT_5":
      return "★".repeat(v);
    case "POINT_3":
      return [":(", ":|", ":)"][v - 1];
  }
}

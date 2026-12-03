import { describe, expect, it } from "vitest";
import { fromScale, sameScore, showScore, toScale, writeValue } from "./scores";

describe("score scales", () => {
  it("converts a 0-100 score to each AniList scale", () => {
    expect(toScale(80, "POINT_100")).toBe(80);
    expect(toScale(75, "POINT_10_DECIMAL")).toBe(7.5);
    expect(toScale(75, "POINT_10")).toBe(8);
    expect(toScale(75, "POINT_5")).toBe(4);
    expect(toScale(75, "POINT_3")).toBe(3);
    expect(toScale(50, "POINT_3")).toBe(2);
    expect(toScale(20, "POINT_3")).toBe(1);
  });
  it("keeps no score as no score and never rounds a real score down to none", () => {
    for (const f of ["POINT_100", "POINT_10_DECIMAL", "POINT_10", "POINT_5", "POINT_3"] as const) {
      expect(toScale(0, f)).toBe(0);
      expect(toScale(3, f)).toBeGreaterThan(0);
    }
  });
  it("round-trips through the scale so the site stores exactly the shown value", () => {
    expect(writeValue(73, "POINT_5")).toBe(fromScale(4, "POINT_5"));
    expect(toScale(writeValue(73, "POINT_5"), "POINT_5")).toBe(4);
    expect(toScale(writeValue(64, "POINT_3"), "POINT_3")).toBe(3);
  });
  it("treats 8/10 and 80/100 as the same score", () => {
    expect(sameScore(80, 80, "POINT_10")).toBe(true);
    expect(sameScore(78, 82, "POINT_10")).toBe(true);
    expect(sameScore(78, 82, "POINT_100")).toBe(false);
  });
  it("shows scores the way each scale reads", () => {
    expect(showScore(80, "POINT_5")).toBe("★★★★");
    expect(showScore(80, "POINT_10_DECIMAL")).toBe("8.0/10");
    expect(showScore(0, "POINT_10")).toBe("–");
  });
});

import { expect, it } from "vitest";
import { dict, setLang, t } from "./i18n";

it("has a non-empty translation in every language for every string", () => {
  for (const [english, row] of Object.entries(dict)) {
    expect(row, english).toHaveLength(4);
    for (const text of row) expect(text.trim().length, english).toBeGreaterThan(0);
  }
});

it("translates labels with a value after the colon", () => {
  setLang("es");
  expect(t("Ratings synced: 3")).toBe("Puntuaciones sincronizadas: 3");
  expect(t("Unknown string")).toBe("Unknown string");
  setLang("en");
  expect(t("Ratings synced: 3")).toBe("Ratings synced: 3");
});

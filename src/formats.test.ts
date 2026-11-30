import { expect, it } from "vitest";
import {
  discoveryFormats,
  includesDiscoveryFormat,
  type DiscoveryFormat,
} from "./core";

it("shows every format when upgrading with no filter", () => {
  for (const key of [...Object.keys(discoveryFormats), null, "FUTURE_FORMAT"]) {
    expect(includesDiscoveryFormat(key, [])).toBe(true);
  }
});
it("hides specific formats independently", () => {
  expect(includesDiscoveryFormat("OVA", ["OVA", "MOVIE"])).toBe(false);
  expect(includesDiscoveryFormat("MOVIE", ["OVA", "MOVIE"])).toBe(false);
  expect(includesDiscoveryFormat("SPECIAL", ["OVA", "MOVIE"])).toBe(true);
});
it("restricts the TV-only preset to full-length TV series", () => {
  const hidden = (Object.keys(discoveryFormats) as DiscoveryFormat[]).filter(
    (key) => key !== "TV",
  );
  expect(includesDiscoveryFormat("TV", hidden)).toBe(true);
  expect(includesDiscoveryFormat("TV_SHORT", hidden)).toBe(false);
  expect(includesDiscoveryFormat(null, hidden)).toBe(false);
});

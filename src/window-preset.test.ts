import { expect, it } from "vitest";
import { windowPresetSize } from "./core";
it("has a narrow portrait preset for mobile-style review", () => {
  expect(windowPresetSize("phone")).toEqual({ width: 430, height: 760 });
});
it("fits a work area smaller than the selected preset", () => {
  expect(windowPresetSize("wide", { width: 1110.5, height: 700 })).toEqual({
    width: 1110,
    height: 700,
  });
  expect(windowPresetSize("phone", { width: 1400, height: 690 })).toEqual({
    width: 430,
    height: 690,
  });
});

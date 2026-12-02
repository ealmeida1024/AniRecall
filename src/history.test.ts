import { expect, it } from "vitest";
import { parseHistory, seriesName } from "./history";

it("reduces streaming episode titles to the series name", () => {
  expect(seriesName("Frieren: Beyond Journey's End: Season 1: The Journey's End")).toBe("Frieren: Beyond Journey's End");
  expect(seriesName("Re:ZERO -Starting Life in Another World-: Season 2: Episode 4")).toBe("Re:ZERO -Starting Life in Another World-");
  expect(seriesName("Attack on Titan: Final Season: Part 2")).toBe("Attack on Titan: Final Season");
  expect(seriesName("Your Name.")).toBe("Your Name.");
  expect(seriesName("Demon Slayer Season 2")).toBe("Demon Slayer");
});

it("groups a Netflix viewing history CSV by series", () => {
  const csv = 'Title,Date\n"Spy x Family: Part 1: Operation Strix",1/5/24\n"Spy x Family: Part 1: Secure a Wife",1/6/24\n"Your Name.",2/1/24\n';
  expect(parseHistory(csv)).toEqual([
    { name: "Spy x Family", episodes: 2, last: "1/6/24" },
    { name: "Your Name.", episodes: 1, last: "2/1/24" },
  ]);
});

it("reads a JSON export with a series title field", () => {
  const json = JSON.stringify([{ series_title: "Dandadan", episode_title: "1" }, { series_title: "Dandadan" }]);
  expect(parseHistory(json)).toEqual([{ name: "Dandadan", episodes: 2 }]);
});

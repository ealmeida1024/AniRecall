import { expect, it } from "vitest";
import { chatModels, parseGuesses } from "./ai";
import { describeMedia, rank } from "./semantic";
import type { Media } from "./core";

it("reads AI replies, even with text around the JSON, and ignores junk", () => {
  expect(parseGuesses('Sure! {"titles":[{"title":"Cowboy Bebop","year":1998,"why":"space bounty hunters"}]} hope that helps')).toEqual([
    { title: "Cowboy Bebop", year: 1998, why: "space bounty hunters" },
  ]);
  expect(parseGuesses('{"titles":[{"title":""},{"nope":1}]}')).toEqual([]);
  expect(parseGuesses("no json here")).toEqual([]);
});

const m = (id: number, title: string, extra: Partial<Media> = {}) =>
  ({ id, title: { romaji: title }, genres: ["Drama"], tags: [], ...extra }) as unknown as Media;

it("describes a title from its names, genres, themes and summary, skipping spoiler tags", () => {
  const text = describeMedia(
    m(1, "Kiki", {
      format: "MOVIE",
      seasonYear: 1989,
      tags: [{ name: "Witch", isMediaSpoiler: false }, { name: "Twist ending", isMediaSpoiler: true }],
      description: "A young <i>witch</i> moves to a seaside town.<br>(Source: X)",
    } as Partial<Media>),
  );
  expect(text).toContain("Kiki");
  expect(text).toContain("MOVIE 1989");
  expect(text).toContain("Themes: Witch");
  expect(text).not.toContain("Twist ending");
  expect(text).toContain("A young witch moves to a seaside town.");
  expect(text).not.toContain("Source");
});

it("ranks by closeness of meaning", () => {
  const items = [m(1, "A"), m(2, "B"), m(3, "C")];
  const vectors = new Float32Array([1, 0, 0, 1, 0.7, 0.7]);
  const hits = rank({ dim: 2, items, vectors }, new Float32Array([0, 1]), "something");
  expect(hits.map((h) => h.media.id)).toEqual([2, 3, 1]);
});

it("chatModels keeps chat models only", () => {
  expect(chatModels("openai", { data: [{ id: "gpt-5-mini", created: 2 }, { id: "text-embedding-3-small", created: 3 }, { id: "gpt-4o-audio-preview", created: 4 }, { id: "o4-mini", created: 1 }] }).map((m) => m.id)).toEqual(["gpt-5-mini", "o4-mini"]);
  expect(chatModels("gemini", { models: [{ name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] }] })).toEqual([{ id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" }]);
  expect(chatModels("anthropic", { data: [{ id: "claude-opus-5-5", display_name: "Claude Opus 5.5" }] })).toEqual([{ id: "claude-opus-5-5", name: "Claude Opus 5.5" }]);
});

import { notesFor } from "./whatsNew";
it("notesFor reads one version's bullets", () => {
  const text = "# Changelog\n\n## 0.9.0 (2026-12-09)\n\n- **New.** One\n  more line.\n- Fixed: two\n\n## 0.8.0\n\n- old";
  expect(notesFor(text, "0.9.0")).toEqual(["**New.** One more line.", "Fixed: two"]);
  expect(notesFor(text, "1.0.0")).toEqual([]);
});

// The text the search model reads for one title. Kept free of app imports so the build script
// (tools/build-index.mjs) embeds titles exactly the way the app does.
import type { Media } from "./core";

const strip = (html?: string | null) =>
  (html ?? "").replace(/<[^>]*>/g, " ").replace(/\(Source:[^)]*\)/gi, "").replace(/\s+/g, " ").trim();

/** Names, kind, genres, main tags and the start of the summary. */
export function describeMedia(m: Media) {
  const tags = (m.tags ?? [])
    .filter((t) => !t.isMediaSpoiler && !t.isGeneralSpoiler)
    .slice(0, 8)
    .map((t) => t.name);
  return [
    [m.title.english, m.title.romaji].filter(Boolean).join(" / "),
    [m.format, m.seasonYear ?? m.startDate?.year].filter(Boolean).join(" "),
    m.genres?.length ? "Genres: " + m.genres.join(", ") : "",
    tags.length ? "Themes: " + tags.join(", ") : "",
    strip(m.description).slice(0, 600),
  ]
    .filter(Boolean)
    .join(". ");
}

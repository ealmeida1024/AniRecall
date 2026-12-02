// Parses streaming-service watch history exports into series names with episode counts.
// Netflix: Account → Profile → Viewing activity → "Download all" (NetflixViewingHistory.csv, columns Title,Date).
// Crunchyroll: any CSV or JSON export with a series title column (series_title, Series, Title...).

export type WatchedSeries = { name: string; episodes: number; last?: string };

const breakWords =
  /^(season|series|part|temporada|parte|saison|staffel|episode|episodio|episódio|épisode|chapter|volume|vol\.?|limited series|collection|cour|book|arc)\b|^\d+$|^s\d+(e\d+)?$/i;

/** "Frieren: Beyond Journey's End: Season 1: Episode 3" → "Frieren: Beyond Journey's End" */
export function seriesName(title: string) {
  const parts = title.split(/:\s+/);
  const kept: string[] = [];
  for (const part of parts) {
    if (kept.length && breakWords.test(part.trim())) break;
    kept.push(part.trim());
  }
  // Single-segment titles with a trailing "Season 2"/"Part 2" lose that suffix too.
  return kept
    .join(": ")
    .replace(/\s+(season|part|temporada|parte)\s+\d+$/i, "")
    .trim();
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const titleKeys = ["series_title", "seriestitle", "series", "show", "show_title", "title", "name"];
const dateKeys = ["date", "watched_at", "last_watched", "date_watched", "timestamp"];
const norm = (k: string) => k.toLowerCase().replace(/[^a-z_]/g, "");

export function parseHistory(text: string): WatchedSeries[] {
  const entries: { title: string; date?: string }[] = [];
  const trimmed = text.replace(/^﻿/, "").trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const data = JSON.parse(trimmed);
    const list: Record<string, unknown>[] = Array.isArray(data)
      ? data
      : (Object.values(data).find(Array.isArray) as Record<string, unknown>[]) ?? [];
    for (const item of list) {
      const keys = Object.keys(item);
      const tk = titleKeys.map((k) => keys.find((x) => norm(x) === k)).find(Boolean);
      const dk = dateKeys.map((k) => keys.find((x) => norm(x) === k)).find(Boolean);
      const title = tk && item[tk];
      if (typeof title === "string") entries.push({ title, date: dk ? String(item[dk]) : undefined });
    }
  } else {
    const rows = parseCsv(trimmed);
    const header = rows[0]?.map(norm) ?? [];
    const ti = titleKeys.map((k) => header.indexOf(k)).find((i) => i >= 0) ?? -1;
    const di = dateKeys.map((k) => header.indexOf(k)).find((i) => i >= 0) ?? -1;
    if (ti < 0) throw new Error("No title column found. Use the CSV or JSON file exported by Netflix or Crunchyroll.");
    for (const row of rows.slice(1)) if (row[ti]?.trim()) entries.push({ title: row[ti], date: di >= 0 ? row[di] : undefined });
  }
  const series = new Map<string, WatchedSeries>();
  for (const { title, date } of entries) {
    const name = seriesName(title);
    if (!name) continue;
    const key = name.toLowerCase();
    const item = series.get(key) ?? { name, episodes: 0 };
    item.episodes++;
    if (date && (!item.last || date > item.last)) item.last = date;
    series.set(key, item);
  }
  return [...series.values()].sort((a, b) => b.episodes - a.episodes);
}

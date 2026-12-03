// Backups of the lists themselves (every connected account), as AniRecall JSON or MyAnimeList XML.
// Restoring never writes anything by itself: the file becomes one more list in Match my lists.
import type { Account, MediaKind, Snapshot, Status } from "./core";
import { score100 } from "./scores";

export type ListRow = { anilist?: number; mal?: number; title: string; status: Status; progress: number; score: number };
export type ListBackup = {
  format: "anirecall-lists";
  version: 1;
  exportedAt: string;
  kind: MediaKind;
  lists: { provider: string; name: string; entries: ListRow[] }[];
};

const rows = (snapshot: Snapshot): ListRow[] =>
  Object.values(snapshot.entries)
    .filter((e) => e.media.id > 0)
    .map((e) => ({
      anilist: e.media.id,
      ...(e.media.idMal ? { mal: e.media.idMal } : {}),
      title: e.media.title.english || e.media.title.romaji,
      status: e.status,
      progress: e.progress ?? 0,
      score: score100(e),
    }));

export function listsToJson(kind: MediaKind, accounts: { account: Account; snapshot: Snapshot }[]): ListBackup {
  return {
    format: "anirecall-lists",
    version: 1,
    exportedAt: new Date().toISOString(),
    kind,
    lists: accounts.map(({ account, snapshot }) => ({ provider: account.provider, name: account.name, entries: rows(snapshot) })),
  };
}

const malStatus: Record<Status, [string, string]> = {
  CURRENT: ["Watching", "Reading"],
  REPEATING: ["Watching", "Reading"],
  COMPLETED: ["Completed", "Completed"],
  PAUSED: ["On-Hold", "On-Hold"],
  DROPPED: ["Dropped", "Dropped"],
  PLANNING: ["Plan to Watch", "Plan to Read"],
};
const cdata = (s: string) => "<![CDATA[" + s.replace(/]]>/g, "]]]]><![CDATA[>") + "]]>";

/** MyAnimeList's export format, which MAL, AniList and most list sites can import. Titles without a MAL id are left out. */
export function listToMalXml(kind: MediaKind, name: string, snapshot: Snapshot) {
  const manga = kind === "MANGA";
  const items = rows(snapshot)
    .filter((r) => r.mal)
    .map((r) =>
      manga
        ? `  <manga>\n    <manga_mangadb_id>${r.mal}</manga_mangadb_id>\n    <manga_title>${cdata(r.title)}</manga_title>\n    <my_read_chapters>${r.progress}</my_read_chapters>\n    <my_score>${Math.round(r.score / 10)}</my_score>\n    <my_status>${malStatus[r.status][1]}</my_status>\n    <update_on_import>1</update_on_import>\n  </manga>`
        : `  <anime>\n    <series_animedb_id>${r.mal}</series_animedb_id>\n    <series_title>${cdata(r.title)}</series_title>\n    <my_watched_episodes>${r.progress}</my_watched_episodes>\n    <my_score>${Math.round(r.score / 10)}</my_score>\n    <my_status>${malStatus[r.status][0]}</my_status>\n    <my_times_watched>${r.status === "REPEATING" ? 1 : 0}</my_times_watched>\n    <update_on_import>1</update_on_import>\n  </anime>`,
    );
  return `<?xml version="1.0" encoding="UTF-8" ?>\n<myanimelist>\n  <myinfo>\n    <user_name>${cdata(name)}</user_name>\n    <user_export_type>${manga ? 2 : 1}</user_export_type>\n  </myinfo>\n${items.join("\n")}\n</myanimelist>\n`;
}

const fromMal: Record<string, Status> = {
  watching: "CURRENT", reading: "CURRENT", completed: "COMPLETED", "on-hold": "PAUSED",
  dropped: "DROPPED", "plan to watch": "PLANNING", "plan to read": "PLANNING",
};

/** Read a list backup (AniRecall JSON, one list chosen by index, or MAL XML) into rows. */
export function parseListBackup(text: string, kind: MediaKind): { name: string; rows: ListRow[] }[] {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    const data = JSON.parse(trimmed) as Partial<ListBackup>;
    if (data.format !== "anirecall-lists" || !Array.isArray(data.lists))
      throw new Error("That file isn't an AniRecall list backup.");
    if (data.kind && data.kind !== kind)
      throw new Error(kind === "MANGA" ? "That backup holds anime. Switch to Anime first." : "That backup holds manga. Switch to Manga first.");
    return data.lists.map((l) => ({ name: l.name + " (" + l.provider + ")", rows: l.entries ?? [] }));
  }
  if (!trimmed.startsWith("<")) throw new Error("That file isn't a list backup (JSON or MyAnimeList XML).");
  const doc = new DOMParser().parseFromString(trimmed, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("That XML file couldn't be read.");
  const tag = kind === "MANGA" ? "manga" : "anime";
  const nodes = [...doc.getElementsByTagName(tag)];
  if (!nodes.length) throw new Error(kind === "MANGA" ? "No manga found in that file." : "No anime found in that file.");
  const get = (n: Element, name: string) => n.getElementsByTagName(name)[0]?.textContent?.trim() ?? "";
  const out: ListRow[] = [];
  for (const n of nodes) {
    const mal = Number(get(n, kind === "MANGA" ? "manga_mangadb_id" : "series_animedb_id"));
    const status = fromMal[get(n, "my_status").toLowerCase()];
    if (!mal || !status) continue;
    out.push({
      mal,
      title: get(n, kind === "MANGA" ? "manga_title" : "series_title"),
      status,
      progress: Number(get(n, kind === "MANGA" ? "my_read_chapters" : "my_watched_episodes")) || 0,
      score: (Number(get(n, "my_score")) || 0) * 10,
    });
  }
  const user = doc.getElementsByTagName("user_name")[0]?.textContent?.trim();
  return [{ name: user ? user + " (MyAnimeList file)" : "MyAnimeList file", rows: out }];
}

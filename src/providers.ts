// Import-only providers: Kitsu (public username) and Simkl (PIN sign-in, anime only).
// Entries are mapped onto AniList's catalogue through MyAnimeList/AniList IDs, like the MAL import.
// Changes are never written back to these providers; Pending Sync explains that.
import { invoke, isTauri } from "@tauri-apps/api/core";
import { animeByMalIds } from "./api";
import type { MediaKind, Snapshot, Status } from "./core";

type Wire = { status: number; body: any };

async function getJson(url: string, headers: Record<string, string> = {}, credential?: string): Promise<any> {
  let r: Wire;
  if (isTauri()) r = await invoke<Wire>("provider_json", { url, headers, credential });
  else {
    if (credential) throw new Error("Simkl sign-in needs the desktop app.");
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
    r = { status: res.status, body: await res.json().catch(() => null) };
  }
  if (r.status === 404) throw new Error("Not found. Check the username.");
  if (r.status === 401 || r.status === 403) throw new Error("Sign-in expired. Connect again in Accounts.");
  if (r.status >= 400 || !r.body) throw new Error(`The provider answered ${r.status}. Try again later.`);
  return r.body;
}

async function toAniList(
  rows: { mal?: number; anilist?: number; status: Status; score: number; progress: number }[],
  kind: MediaKind,
  provider: "kitsu" | "simkl",
  userId: number,
): Promise<{ snapshot: Snapshot; unmatched: number }> {
  const mal = [...new Set(rows.map((r) => r.mal).filter((n): n is number => !!n))];
  const media = await animeByMalIds(mal, undefined, kind);
  const byMal = new Map(media.filter((m) => m.idMal).map((m) => [m.idMal!, m]));
  const entries: Snapshot["entries"] = {};
  let unmatched = 0;
  for (const row of rows) {
    const m = (row.mal && byMal.get(row.mal)) || (row.anilist ? media.find((x) => x.id === row.anilist) : undefined);
    if (!m) {
      unmatched++;
      continue;
    }
    entries[m.id] = {
      media: m, mediaId: m.id, id: m.id, groups: [], status: row.status,
      score: row.score, score100: row.score * 10, progress: row.progress,
    };
  }
  return { snapshot: { id: userId, provider, entries, at: Date.now(), ...(kind === "MANGA" ? { kind } : {}) }, unmatched };
}

// ---------- Kitsu ----------
const kitsuStatus: Record<string, Status> = {
  current: "CURRENT", completed: "COMPLETED", planned: "PLANNING", on_hold: "PAUSED", dropped: "DROPPED",
};
const KITSU = "https://kitsu.io/api/edge";
const kitsuHeaders = { Accept: "application/vnd.api+json" };

export async function kitsuUser(name: string) {
  const body = await getJson(`${KITSU}/users?filter[slug]=${encodeURIComponent(name)}`, kitsuHeaders);
  let user = body.data?.[0];
  if (!user) user = (await getJson(`${KITSU}/users?filter[name]=${encodeURIComponent(name)}`, kitsuHeaders)).data?.[0];
  if (!user) throw new Error("No Kitsu user called " + name + ".");
  return { id: Number(user.id), name: user.attributes?.name ?? name };
}

export async function importKitsu(userId: number, kind: MediaKind, progress: (n: number) => void) {
  const type = kind === "MANGA" ? "manga" : "anime";
  const rows: Parameters<typeof toAniList>[0] = [];
  let url: string | undefined =
    `${KITSU}/library-entries?filter[userId]=${userId}&filter[kind]=${type}&include=${type}.mappings&page[limit]=500`;
  for (let page = 0; url && page < 60; page++) {
    const body = await getJson(url, kitsuHeaders);
    const mappings = new Map<string, { site: string; id: string }>();
    const mediaMaps = new Map<string, string[]>();
    for (const inc of body.included ?? []) {
      if (inc.type === "mappings") mappings.set(inc.id, { site: inc.attributes.externalSite, id: inc.attributes.externalId });
      else mediaMaps.set(inc.id, (inc.relationships?.mappings?.data ?? []).map((d: { id: string }) => d.id));
    }
    for (const e of body.data ?? []) {
      const status = kitsuStatus[e.attributes?.status];
      const mediaId = e.relationships?.[type]?.data?.id;
      if (!status || !mediaId) continue;
      const ids = (mediaMaps.get(mediaId) ?? []).map((id) => mappings.get(id)).filter(Boolean) as { site: string; id: string }[];
      const mal = Number(ids.find((x) => x.site === `myanimelist/${type}`)?.id) || undefined;
      const anilist = Number(ids.find((x) => x.site === `anilist/${type}`)?.id) || undefined;
      const rating = Number(e.attributes?.ratingTwenty) || 0;
      rows.push({ mal, anilist, status, score: Math.round(rating / 2), progress: Number(e.attributes?.progress) || 0 });
    }
    progress(rows.length);
    url = body.links?.next;
  }
  return toAniList(rows, kind, "kitsu", userId);
}

// ---------- Simkl ----------
const SIMKL = "https://api.simkl.com";
const simklStatus: Record<string, Status> = {
  watching: "CURRENT", completed: "COMPLETED", plantowatch: "PLANNING", hold: "PAUSED", dropped: "DROPPED",
};

/** Step 1: ask Simkl for a short code the user enters at simkl.com/pin. */
export async function simklPin(clientId: string) {
  const body = await getJson(`${SIMKL}/oauth/pin?client_id=${encodeURIComponent(clientId)}`);
  if (!body.user_code) throw new Error("Simkl didn't return a sign-in code. Check the client ID.");
  return { code: String(body.user_code), url: String(body.verification_url ?? "https://simkl.com/pin"), interval: Number(body.interval) || 5, expires: Number(body.expires_in) || 900 };
}

/** Step 2: wait until the code is approved, then keep the token in the system keyring. */
export async function simklWait(clientId: string, code: string, interval: number, expires: number, key: string) {
  const until = Date.now() + expires * 1000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, interval * 1000));
    const body = await getJson(`${SIMKL}/oauth/pin/${encodeURIComponent(code)}?client_id=${encodeURIComponent(clientId)}`);
    if (body.result === "OK" && body.access_token) {
      await invoke("store_token", { key, token: body.access_token });
      return;
    }
  }
  throw new Error("The Simkl code expired. Start again.");
}

export async function simklUser(clientId: string, key: string) {
  const body = await getJson(`${SIMKL}/users/settings`, { "simkl-api-key": clientId }, key);
  const id = Number(body.account?.id);
  if (!id) throw new Error("Simkl didn't return an account.");
  return { id, name: String(body.user?.name ?? "Simkl user") };
}

export async function importSimkl(clientId: string, key: string, userId: number, progress: (n: number) => void) {
  const body = await getJson(`${SIMKL}/sync/all-items/anime?extended=full`, { "simkl-api-key": clientId }, key);
  const rows: Parameters<typeof toAniList>[0] = [];
  for (const item of body.anime ?? []) {
    const status = simklStatus[item.status];
    if (!status) continue;
    const ids = item.show?.ids ?? {};
    rows.push({
      mal: Number(ids.mal) || undefined, anilist: Number(ids.anilist) || undefined, status,
      score: Number(item.user_rating) || 0, progress: Number(item.watched_episodes_count) || 0,
    });
  }
  progress(rows.length);
  return toAniList(rows, "ANIME", "simkl", userId);
}

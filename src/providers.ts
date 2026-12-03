// Import-only providers: Kitsu (public username) and Simkl (PIN sign-in, anime only).
// Entries are mapped onto AniList's catalogue through MyAnimeList/AniList IDs, like the MAL import.
// Changes are never written back to these providers; Pending Sync explains that.
import { invoke, isTauri } from "@tauri-apps/api/core";
import { animeByMalIds } from "./api";
import type { Media, MediaKind, Snapshot, Status } from "./core";

type Wire = { status: number; body: any };

async function send(url: string, headers: Record<string, string> = {}, credential?: string, form?: Record<string, string>, body?: unknown): Promise<Wire> {
  if (isTauri()) return invoke<Wire>("provider_json", { url, headers, credential, form, body });
  if (credential) throw new Error("Simkl sign-in needs the desktop app.");
  const res = await fetch(url, {
    method: form ? "POST" : "GET",
    headers: form ? { ...headers, "Content-Type": "application/x-www-form-urlencoded" } : headers,
    body: form ? new URLSearchParams(form) : undefined,
    signal: AbortSignal.timeout(25000),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function getJson(url: string, headers: Record<string, string> = {}, credential?: string): Promise<any> {
  const r = await send(url, headers, credential);
  if (r.status === 404) throw new Error("Not found. Check the username.");
  if (r.status === 401 || r.status === 403) throw new Error("Sign-in expired. Connect again in Accounts.");
  if (r.status >= 400 || !r.body) throw new Error(`The provider answered ${r.status}. Try again later.`);
  return r.body;
}

export async function toAniList(
  rows: { mal?: number; anilist?: number; status: Status; score: number; score100?: number; progress: number }[],
  kind: MediaKind,
  provider: Snapshot["provider"],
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
      score: row.score, score100: row.score100 ?? row.score * 10, progress: row.progress,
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

/** Step 1: ask Simkl for a short code the user enters at simkl.com/pin (OAuth 2 device flow). */
export async function simklPin(clientId: string) {
  const r = await send(`${SIMKL}/oauth2/device`, {}, undefined, { client_id: clientId });
  if (r.status < 400 && r.body?.user_code)
    return {
      code: String(r.body.user_code),
      device: String(r.body.device_code ?? ""),
      url: String(r.body.verification_uri_complete ?? r.body.verification_uri ?? "https://simkl.com/pin"),
      interval: Number(r.body.interval) || 5,
      expires: Number(r.body.expires_in) || 900,
    };
  if (r.body?.error === "invalid_client")
    throw new Error("Simkl doesn't recognise that client ID. Copy it again from your Simkl app.");
  // Older Simkl apps still use the legacy PIN endpoint.
  const body = await getJson(`${SIMKL}/oauth/pin?client_id=${encodeURIComponent(clientId)}`);
  if (!body.user_code) throw new Error("Simkl didn't return a sign-in code. Check the client ID and that the app type is TV, devices & command line.");
  return { code: String(body.user_code), device: "", url: String(body.verification_url ?? "https://simkl.com/pin"), interval: Number(body.interval) || 5, expires: Number(body.expires_in) || 900 };
}

/** Step 2: wait until the code is approved, then keep the token in the system keyring. */
export async function simklWait(
  clientId: string,
  pin: { code: string; device: string; interval: number; expires: number },
  key: string,
) {
  const until = Date.now() + pin.expires * 1000;
  let interval = pin.interval;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, interval * 1000));
    let token: string | undefined;
    if (pin.device) {
      const r = await send(`${SIMKL}/oauth2/token`, {}, undefined, {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: pin.device,
        client_id: clientId,
      });
      const error = r.body?.error;
      if (error === "slow_down") interval += 5;
      else if (error === "access_denied") throw new Error("Simkl sign-in was declined.");
      else if (error === "expired_token") break;
      token = r.body?.access_token;
    } else {
      const body = await getJson(`${SIMKL}/oauth/pin/${encodeURIComponent(pin.code)}?client_id=${encodeURIComponent(clientId)}`);
      if (body.result === "OK") token = body.access_token;
    }
    if (token) {
      await invoke("store_token", { key, token });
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

const simklStatusOut: Partial<Record<Status, string>> = {
  COMPLETED: "completed", CURRENT: "watching", REPEATING: "watching",
  PLANNING: "plantowatch", PAUSED: "hold", DROPPED: "dropped",
};

/** Add one anime to a Simkl list. Returns false when Simkl can't find it (no matching IDs). */
export async function simklAddToList(clientId: string, key: string, media: Media, status: Status) {
  const to = simklStatusOut[status];
  if (!to) throw new Error("This status can't be added on Simkl.");
  const ids: Record<string, number> = { anilist: media.id };
  if (media.idMal) ids.mal = media.idMal;
  const item = { to, ids };
  const body = media.format === "MOVIE" ? { movies: [item] } : { shows: [item] };
  const r = await send(`${SIMKL}/sync/add-to-list`, { "simkl-api-key": clientId }, key, undefined, body);
  if (r.status === 401 || r.status === 403) throw new Error("Sign-in expired. Connect again in Accounts.");
  if (r.status >= 400) throw new Error(`Simkl answered ${r.status}. Try again later.`);
  const missing = [...(r.body?.not_found?.shows ?? []), ...(r.body?.not_found?.movies ?? [])];
  return missing.length === 0;
}

/** Set (1-10) or clear (0) a Simkl rating. */
export async function simklRate(clientId: string, key: string, media: Media, rating: number) {
  const ids: Record<string, number> = { anilist: media.id };
  if (media.idMal) ids.mal = media.idMal;
  const item = rating ? { rating, ids } : { ids };
  const body = media.format === "MOVIE" ? { movies: [item] } : { shows: [item] };
  const r = await send(`${SIMKL}/sync/ratings${rating ? "" : "/remove"}`, { "simkl-api-key": clientId }, key, undefined, body);
  if (r.status === 401 || r.status === 403) throw new Error("Sign-in expired. Connect again in Accounts.");
  if (r.status >= 400) throw new Error(`Simkl answered ${r.status}. Try again later.`);
}

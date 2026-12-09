// "Describe it" search on the device: the most popular titles are embedded once with a small
// sentence model and kept in IndexedDB; a description is then matched by meaning, not keywords.
import { catalogPage, taggedTitles } from "./api";
import { describeMedia } from "./describeText";
import type { Media, MediaKind } from "./core";

const VERSION = 2;
const PAGES = 50; // 50 x 50 = the 2,500 most popular titles
const MAX_AGE = 180 * 86400000; // the shipped index is rebuilt with every release

// ---------- model worker ----------
let worker: Worker | undefined;
let nextId = 0;
const waiting = new Map<number, { resolve: (v: { vectors: Float32Array; dim: number }) => void; reject: (e: Error) => void }>();
function embed(texts: string[]) {
  worker ??= (() => {
    const w = new Worker(new URL("./embed.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<{ id: number; vectors?: Float32Array; dim?: number; error?: string }>) => {
      const job = waiting.get(e.data.id);
      if (!job) return;
      waiting.delete(e.data.id);
      if (e.data.error || !e.data.vectors) job.reject(new Error(e.data.error ?? "The search model failed."));
      else job.resolve({ vectors: e.data.vectors, dim: e.data.dim ?? 384 });
    };
    return w;
  })();
  const id = nextId++;
  return new Promise<{ vectors: Float32Array; dim: number }>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ id, texts });
  });
}

// ---------- storage ----------
type Index = { version: number; at: number; dim: number; items: Media[]; vectors: Float32Array };
function db() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("anirecall-semantic", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("index");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function load(kind: MediaKind): Promise<Index | undefined> {
  const d = await db();
  return new Promise((resolve) => {
    const get = d.transaction("index").objectStore("index").get(kind);
    get.onsuccess = () => resolve(get.result as Index | undefined);
    get.onerror = () => resolve(undefined);
  });
}
async function save(kind: MediaKind, index: Index) {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction("index", "readwrite");
    tx.objectStore("index").put(index, kind);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- index ----------
export { describeMedia } from "./describeText";

/** The index shipped inside the app (built by tools/build-index.mjs), so the first search is instant. */
async function bundled(kind: MediaKind): Promise<Index | undefined> {
  const name = kind === "MANGA" ? "manga" : "anime";
  const [meta, bin] = await Promise.all([
    fetch(`/semantic/${name}.json`).then((r) => (r.ok ? r.json() : undefined)),
    fetch(`/semantic/${name}.bin`).then((r) => (r.ok ? r.arrayBuffer() : undefined)),
  ]);
  if (!meta || !bin || meta.version !== VERSION) return undefined;
  const q = new Int8Array(bin);
  if (q.length !== meta.items.length * meta.dim) return undefined;
  const vectors = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) vectors[i] = q[i] / 127;
  return { version: VERSION, at: meta.at, dim: meta.dim, items: meta.items, vectors };
}

export type Progress = { stage: "titles" | "reading"; done: number; total: number };

let building: Partial<Record<MediaKind, Promise<Index>>> = {};
const ready: Partial<Record<MediaKind, Index>> = {}; // kept in memory after the first load
/** The search index for this kind, built once (about 2-4 minutes) and refreshed monthly. */
export function searchIndex(kind: MediaKind, progress: (p: Progress) => void = () => {}) {
  if (ready[kind]) return Promise.resolve(ready[kind]);
  return (building[kind] ??= (async () => {
    const cached = await load(kind).catch(() => undefined);
    const fresh = (i?: Index) => !!i && i.version === VERSION && Date.now() - i.at < MAX_AGE;
    const shipped = await bundled(kind).catch(() => undefined);
    // Use whichever ready-made index is newer; only build on the device when both are too old.
    const best = [cached, shipped].filter(fresh).sort((a, b) => b!.at - a!.at)[0];
    if (best) return (ready[kind] = best);
    const items: Media[] = [];
    for (let page = 1; page <= PAGES; page++) {
      progress({ stage: "titles", done: items.length, total: PAGES * 50 });
      const { items: batch, next } = await catalogPage(page, kind);
      items.push(...batch);
      if (!next) break;
    }
    const seen = new Set<number>();
    const unique = items.filter((m) => !seen.has(m.id) && seen.add(m.id));
    const parts: Float32Array[] = [];
    let dim = 384;
    for (let i = 0; i < unique.length; i += 32) {
      progress({ stage: "reading", done: i, total: unique.length });
      const out = await embed(unique.slice(i, i + 32).map(describeMedia));
      parts.push(out.vectors);
      dim = out.dim;
    }
    const vectors = new Float32Array(unique.length * dim);
    let offset = 0;
    for (const p of parts) {
      vectors.set(p, offset);
      offset += p.length;
    }
    const index: Index = { version: VERSION, at: Date.now(), dim, items: unique, vectors };
    await save(kind, index).catch(() => undefined);
    return (ready[kind] = index);
  })().finally(() => {
    building = { ...building, [kind]: undefined };
  }));
}

export type Hit = { media: Media; score: number };

/** Rank titles by how close their summary is to the description. Scores are 0-1. */
export function rank(index: Pick<Index, "dim" | "items" | "vectors">, query: Float32Array, text: string, limit = 30): Hit[] {
  const { dim, items, vectors } = index;
  const words = new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3));
  // Better-known titles get a small lift so a famous match beats an obscure one with a thin summary.
  const pops = items.map((m) => Math.log1p(m.popularity ?? 0));
  const top = Math.max(1, ...pops);
  const hits: Hit[] = items.map((media, i) => {
    let dot = 0;
    for (let d = 0; d < dim; d++) dot += vectors[i * dim + d] * query[d];
    // A small nudge when the description names words from the title itself.
    const title = `${media.title.english ?? ""} ${media.title.romaji}`.toLowerCase();
    const named = [...words].some((w) => title.includes(w)) ? 0.05 : 0;
    const known = 0.15 * (pops[i] / top);
    return { media, score: dot + named + known };
  });
  return hits
    .filter((h) => h.media.format !== "MUSIC")
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((h) => ({ ...h, score: Math.max(0, Math.min(1, h.score)) }));
}

export async function describeSearch(text: string, kind: MediaKind, progress?: (p: Progress) => void) {
  const index = await searchIndex(kind, progress);
  const { vectors } = await embed([text]);
  return { hits: rank(index, vectors, text), query: vectors, index };
}

// ---------- tags: reaching titles outside the shipped index ----------
type Tags = { dim: number; names: string[]; vectors: Float32Array };
let tagList: Promise<Tags | undefined> | undefined;
function tags() {
  return (tagList ??= (async () => {
    const [meta, bin] = await Promise.all([
      fetch("/semantic/tags.json").then((r) => (r.ok ? r.json() : undefined)),
      fetch("/semantic/tags.bin").then((r) => (r.ok ? r.arrayBuffer() : undefined)),
    ]);
    if (!meta || !bin) return undefined;
    const vectors = Float32Array.from(new Int8Array(bin), (x) => x / 127);
    return { dim: meta.dim, names: meta.names, vectors };
  })().catch(() => undefined));
}

/** The AniList tags closest to a description, best first (at most `limit`, only reasonably close ones). */
export function closestTags(list: Tags, query: Float32Array, limit = 2, min = 0.3) {
  return list.names
    .map((name, i) => {
      let dot = 0;
      for (let d = 0; d < list.dim; d++) dot += list.vectors[i * list.dim + d] * query[d];
      return { name, score: dot };
    })
    .filter((t) => t.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Titles from all of AniList that carry the description's closest tags, ranked by the same model.
 * Skips ids already found. Needs AniList, so it is a second, slower step after the instant search.
 */
export async function tagSearch(text: string, kind: MediaKind, query: Float32Array, skip: Set<number>) {
  const list = await tags();
  if (!list) return { hits: [] as Hit[], tags: [] as string[] };
  const best = closestTags(list, query).map((t) => t.name);
  if (!best.length) return { hits: [], tags: [] };
  const found: Media[] = [];
  for (const set of best.length > 1 ? [best, best.slice(0, 1)] : [best]) {
    for (const m of await taggedTitles(set, kind)) if (!skip.has(m.id) && !found.some((f) => f.id === m.id)) found.push(m);
  }
  if (!found.length) return { hits: [], tags: best };
  const { vectors, dim } = await embed(found.map(describeMedia));
  return { hits: rank({ dim, items: found, vectors }, query, text, 15), tags: best };
}

/** Forget the stored index so the next search rebuilds it. */
export async function resetSearchIndex() {
  delete ready.ANIME;
  delete ready.MANGA;
  const d = await db();
  await new Promise<void>((resolve) => {
    const tx = d.transaction("index", "readwrite");
    tx.objectStore("index").clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/** Start loading the model and the titles in the background, so the first search is quick. */
export function warmUp(kind: MediaKind) {
  void Promise.all([searchIndex(kind), embed(["warm up"])]).catch(() => undefined);
}

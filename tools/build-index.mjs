// Builds the "Describe It" search index that ships inside the app: up to 20,000 anime and 20,000 manga
// from AniList (most popular first), each read by the same model the app uses. Writes public/semantic/
// (git-ignored). Runs before builds when the files are missing or older than 7 days. Takes about 25 minutes.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline, env } from "@huggingface/transformers";
import { describeMedia } from "../src/describeText.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public", "semantic");
const VERSION = 2; // keep in step with src/semantic.ts
const LIMIT = 20000;
const MIN_POPULARITY = 30; // below this, titles are mostly stubs with no summary
const MAX_AGE = 7 * 86400000;

// Same fields as catalogPage in src/api.ts.
const fields = `id idMal type status(version:2) format episodes duration chapters volumes seasonYear season popularity isAdult title{romaji english native} genres startDate{year month day} coverImage{large extraLarge} bannerImage description(asHtml:false) tags{name isMediaSpoiler isGeneralSpoiler} studios{nodes{name}} synonyms`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// AniList stops paging at 5,000 results, so each run of pages starts below the last popularity seen.
async function page(kind, n, below) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: `query($page:Int!,$below:Int){Page(page:$page,perPage:50){pageInfo{hasNextPage} media(type:${kind},isAdult:false,sort:POPULARITY_DESC,popularity_lesser:$below){${fields}}}}`,
        variables: { page: n, below },
      }),
    });
    if (res.status === 429) {
      await wait((Number(res.headers.get("retry-after")) || 60) * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const body = await res.json();
    return body.data.Page;
  }
  throw new Error("AniList rate limit");
}

const fresh = (name) => {
  const f = path.join(out, name + ".json");
  if (!fs.existsSync(f) || !fs.existsSync(path.join(out, name + ".bin"))) return false;
  const meta = JSON.parse(fs.readFileSync(f, "utf8"));
  return meta.version === VERSION && Date.now() - meta.at < MAX_AGE;
};

env.allowRemoteModels = false;
env.localModelPath = path.join(root, "public", "models") + path.sep;
let model;

// AniList's tag list (Vampire, Time Skip, Cooking...), so the app can turn a description into tags and
// ask AniList for titles outside the shipped index.
if (process.argv.includes("--force") || !fs.existsSync(path.join(out, "tags.bin"))) {
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: "{MediaTagCollection{name description isAdult}}" }),
  });
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  const tags = (await res.json()).data.MediaTagCollection.filter((t) => !t.isAdult);
  model ??= await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });
  const e = await model(tags.map((t) => `${t.name}. ${t.description ?? ""}`), { pooling: "mean", normalize: true });
  const q = Int8Array.from(e.data, (x) => Math.max(-127, Math.min(127, Math.round(x * 127))));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "tags.bin"), Buffer.from(q.buffer));
  fs.writeFileSync(path.join(out, "tags.json"), JSON.stringify({ version: VERSION, dim: 384, names: tags.map((t) => t.name) }));
  console.log(`tags: ${tags.length}`);
  await wait(2200);
}

for (const [kind, name] of [["ANIME", "anime"], ["MANGA", "manga"]]) {
  if (!process.argv.includes("--force") && fresh(name)) continue;
  const items = [];
  const seen = new Set();
  let below; // popularity ceiling for the current run of pages
  run: while (items.length < LIMIT) {
    let lowest = Infinity;
    let added = 0;
    for (let n = 1; n <= 100; n++) {
      const p = await page(kind, n, below);
      for (const m of p.media) {
        lowest = Math.min(lowest, m.popularity ?? 0);
        if (seen.has(m.id) || (m.popularity ?? 0) < MIN_POPULARITY) continue;
        // Music videos and titles without a real summary only add noise to a search by description.
        if (m.format === "MUSIC" || (m.description ?? "").replace(/<[^>]*>/g, "").trim().length < 80) continue;
        seen.add(m.id);
        items.push(m);
        added++;
      }
      process.stdout.write(`
${name}: ${items.length} titles`);
      await wait(2200);
      if (lowest < MIN_POPULARITY || items.length >= LIMIT) break run;
      if (!p.pageInfo.hasNextPage) break run;
    }
    if (!added) break; // nothing new below this point
    below = lowest + 1; // ties at the edge come again and are skipped as seen
  }
  items.length = Math.min(items.length, LIMIT);
  model ??= await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });
  const dim = 384;
  const q = new Int8Array(items.length * dim);
  for (let i = 0; i < items.length; i += 32) {
    const e = await model(items.slice(i, i + 32).map(describeMedia), { pooling: "mean", normalize: true });
    const v = e.data;
    for (let j = 0; j < v.length; j++) q[i * dim + j] = Math.max(-127, Math.min(127, Math.round(v[j] * 127)));
    process.stdout.write(`\r${name}: read ${Math.min(i + 32, items.length)} / ${items.length}`);
  }
  // Only what the results list shows; opening a title loads its full details.
  const slim = items.map((m) => ({
    id: m.id, idMal: m.idMal, type: m.type, format: m.format, status: m.status,
    episodes: m.episodes, chapters: m.chapters, volumes: m.volumes, seasonYear: m.seasonYear,
    startDate: { year: m.startDate?.year }, title: { romaji: m.title.romaji, english: m.title.english },
    coverImage: { large: m.coverImage?.large }, genres: m.genres, synonyms: m.synonyms, popularity: m.popularity,
  }));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, name + ".bin"), Buffer.from(q.buffer));
  fs.writeFileSync(path.join(out, name + ".json"), JSON.stringify({ version: VERSION, at: Date.now(), dim, items: slim }));
  console.log(`\n${name}: done`);
}

// Dev-only mocked AniList for design QA. Loaded only by `vite dev` with `?mock` in the URL.
// Writes (mutations) are always refused, so no account can be touched.
type Kind = "ANIME" | "MANGA";
const synopsis =
  "Heroes travel across a ruined continent to recover what was lost, meeting rivals, mentors and a girl who remembers the old world. ";

function media(type: Kind, id: number, romaji: string, genres: string[], english: string | null = null, banner = true) {
  return {
    id, idMal: 1000 + id, type, genres,
    title: { romaji, english, native: null, userPreferred: romaji },
    synonyms: [], tags: [{ name: "Shounen", rank: 80, isMediaSpoiler: false }],
    format: type === "MANGA" ? "MANGA" : "TV", status: "FINISHED",
    popularity: 9000 - id, averageScore: 78, meanScore: 78,
    episodes: type === "ANIME" ? 12 : null, chapters: type === "MANGA" ? 40 : null, volumes: null,
    season: "SPRING", seasonYear: 2020 + (id % 5), startDate: { year: 2020 + (id % 5), month: 4, day: 1 },
    description: synopsis.repeat(4),
    coverImage: { large: "/brand/kanbara.jpg", extraLarge: "/brand/kanbara.jpg", medium: "/brand/kanbara.jpg", color: "#444" },
    bannerImage: banner ? "/brand/library-manga.jpg" : null,
    relations: { edges: [] }, characters: { edges: [], nodes: [] }, recommendations: { nodes: [] },
    isAdult: false, countryOfOrigin: "JP",
  };
}

export function installMock() {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    // Fake Kitsu user "demo-kitsu": one title shared with the AniList mock (MAL 1001) and one only on Kitsu (MAL 1015).
    if (url.includes("kitsu.io/api/edge/users")) {
      return new Response(JSON.stringify({ data: [{ id: "77", attributes: { name: "demo-kitsu" } }] }));
    }
    if (url.includes("kitsu.io/api/edge/library-entries")) {
      const entry = (id: string, media: string, status: string) => ({
        id, attributes: { status, progress: 12, ratingTwenty: 16 },
        relationships: { anime: { data: { type: "anime", id: media } } },
      });
      const anime = (id: string, map: string) => ({ type: "anime", id, relationships: { mappings: { data: [{ id: map }] } } });
      const mapping = (id: string, mal: string) => ({ type: "mappings", id, attributes: { externalSite: "myanimelist/anime", externalId: mal } });
      return new Response(JSON.stringify({
        data: [entry("1", "a1", "completed"), entry("2", "a2", "current")],
        included: [anime("a1", "m1"), anime("a2", "m2"), mapping("m1", "1001"), mapping("m2", "1015")],
        links: {},
      }));
    }
    if (!url.includes("graphql.anilist.co")) return real(input, init);
    const body = JSON.parse(String(init?.body ?? "{}"));
    const q: string = body.query ?? "";
    if (/\bmutation\b/.test(q)) return new Response("{}", { status: 403 });
    if (q.includes("airingSchedules")) {
      const now = Math.floor(Date.now() / 1000);
      const airingSchedules = [
        { mediaId: 2, episode: 8, airingAt: now + 3600 * 5 },
        { mediaId: 2, episode: 9, airingAt: now + 3600 * 5 + 7 * 86400 - 7200 },
        { mediaId: 3, episode: 13, airingAt: now + 86400 * 3 },
      ];
      return new Response(JSON.stringify({ data: { Page: { pageInfo: { hasNextPage: false }, airingSchedules } } }));
    }
    const malIds = q.match(/idMal_in:\[([\d,]+)\]/);
    if (malIds) {
      const kind: Kind = q.includes("MANGA") ? "MANGA" : "ANIME";
      const list = malIds[1].split(",").map(Number).filter((m) => m > 1000 && m < 1040).map((m) => media(kind, m - 1000, `${kind === "MANGA" ? "Manga" : "Anime"} #${m - 1000}`, ["Action"]));
      return new Response(JSON.stringify({ data: { m0: { media: list } } }));
    }
    if (q.includes("mediaListOptions"))
      return new Response(JSON.stringify({ data: { User: { mediaListOptions: { scoreFormat: "POINT_5" } } } }));
    // ?mock=catalog: fake list, real read-only AniList catalogue (for screenshots).
    if (new URLSearchParams(location.search).get("mock") === "catalog" && !q.includes("MediaListCollection"))
      return real(input, init);
    const kind: Kind = (q + JSON.stringify(body.variables ?? {})).includes("MANGA") ? "MANGA" : "ANIME";
    const L = kind === "MANGA" ? "Manga" : "Anime";
    const entries = ["Owned completed", "Owned watching", "Owned rewatching"].map((n, i) => ({
      id: 100 + i, mediaId: i + 1, status: ["COMPLETED", "CURRENT", "REPEATING"][i],
      score: 0, score100: 0, progress: [24, 7, 12][i],
      completedAt: i === 0 ? { year: new Date().getFullYear(), month: 3, day: 1 } : { year: null, month: null, day: null },
      updatedAt: Math.floor(Date.now() / 1000) - i * 86400 * 40,
      media: {
        ...media(kind, i + 1, `${L} ${n}`, ["Action"]),
        ...(i > 0 ? { status: "RELEASING" } : {}),
        // The first entry has an airing sequel and an announced one, for the "new seasons" panel.
        relations: i === 0 ? { edges: [
          { relationType: "SEQUEL", node: { ...media(kind, 90, `${L} Owned completed Season 2`, ["Action"]), status: "RELEASING" } },
          { relationType: "SEQUEL", node: { ...media(kind, 91, `${L} Owned completed Movie`, ["Action"]), status: "NOT_YET_RELEASED", startDate: { year: 2027 } } },
        ] } : { edges: [] },
      },
    }));
    const items = [
      media(kind, 12, "Sousou no Frieren: The Very Long Journey of the Elf Mage", ["Adventure", "Drama", "Fantasy"], "Frieren: Beyond Journey's End"),
      media(kind, 13, `${L} Fantasy`, ["Fantasy", "Sci-Fi"], null, false),
      media(kind, 14, `${L} Romance`, ["Romance"]),
      media(kind, 15, "Dandadan", ["Comedy", "Supernatural"]),
      ...Array.from({ length: 12 }, (_, i) => media(kind, 20 + i, `${L} catalogue title ${i + 1}`, ["Action", "Mystery"], null, i % 3 !== 0)),
    ];
    const data = q.includes("MediaListCollection")
      ? { User: { id: 42, name: "demo" }, MediaListCollection: { hasNextChunk: false, lists: [{ name: "List", entries }] } }
      : q.includes("Media(") && !q.includes("Page")
        ? { Media: items[0] }
        : { Page: { pageInfo: { hasNextPage: false, total: items.length, currentPage: 1, lastPage: 1 }, media: items } };
    return new Response(JSON.stringify({ data }), { headers: { "content-type": "application/json" } });
  };
}

import { useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import {
  Aperture,
  ArrowLeft,
  ArrowRight,
  Ban,
  BookmarkPlus,
  CircleMinus,
  Play,
  Square,
  UserCircle,
  Archive,
  BarChart3,
  Calendar,
  Check,
  ChevronRight,
  Clock3,
  Compass,
  Film,
  Grid2X2,
  Minus,
  Ellipsis,
  X,
  SlidersHorizontal,
  House,
  Layers,
  Heart,
  RefreshCw,
  Settings2,
  Search,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  currentMonitor,
  getCurrentWindow,
  LogicalSize,
} from "@tauri-apps/api/window";
import {
  aniListViewer,
  credentialGraph,
  setAniListCredential,
  switchLocal,
  browse,
  detail,
  fetchDiscoveryBatch,
  lookupAnime,
  importList,
  loadLocal,
  recommended,
  saveLocal,
  saveReviews,
} from "./api";
import { reviewWrite, syncAddition, syncRemoval } from "./sync";
import { addMal, importMal, lookupMal, malLogin, removeMal } from "./mal";
import {
  blacklistedIds,
  candidates,
  continuity,
  prioritizeContinuity,
  reversibleReviews,
  rewindReviews,
  discoveryFormats,
  includesDiscoveryFormat,
  recapIds,
  released,
  type DiscoveryFormat,
  date,
  fresh,
  groupFranchises,
  pending,
  accountKey,
  listed,
  type Account,
  type Snapshot,
  type MediaKind,
  type ReviewStep,
  rank,
  relationName,
  statuses,
  title,
  type Decision,
  mangaThemes,
  matchesRelease,
  preferredSeasons,
  mixTasteSeasons,
  prioritizeGenres,
  windowPresets,
  windowPresetSize,
  type WindowPreset,
  type MangaTheme,
  type Local,
  type Media,
  type Review,
  type Status,
} from "./core";
import { useTaste } from "./useTaste";
import "@fontsource-variable/source-sans-3/wght.css";
import "@fontsource-variable/bitter/wght.css";
import "@fontsource-variable/bitter/wght-italic.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import "./manga.css";
import "./window-review.css";
import "./adaptive.css";
import "./comic-review.css";
import { applyRating, needsRating } from "./ratings";

const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
const donationUrl = "https://paypal.me/akamephuu";
const desktopApp = () => isTauri() && !isMobile;

const autoBrowseModes = ["smart", "taste", "grid", "memory", "speed", "deep"];

const nav = [
  ["home", "Home", House],
  ["smart", "Smart Discovery", Compass],
  ["taste", "Based on Your Taste", Heart],
  ["franchise", "Franchise Recovery", Layers],
  ["grid", "Grid Discovery", Grid2X2],
  ["lookup", "Catalogue Search", Search],
  ["season", "Season Explorer", Calendar],
  ["memory", "Memory Challenge", Sparkles],
  ["speed", "Speed Run", Zap],
  ["ratings", "Rating Review", Check],
  ["deep", "Deep Recovery", Aperture],
  ["sync", "Pending Sync", Archive],
  ["achieve", "Achievements", Trophy],
  ["stats", "Statistics", BarChart3],
  ["accounts", "Accounts", UserCircle],
  ["settings", "Settings", Settings2],
] as const;
type Page = (typeof nav)[number][0];
const modes: Page[] = [
  "smart",
  "taste",
  "franchise",
  "grid",
  "lookup",
  "season",
  "memory",
  "speed",
  "deep",
];
const reviewActions = [
  {
    id: "watched",
    icon: Check,
    label: "Watched",
    key: "1",
    help: "Queue as completed with all known episodes watched.",
  },
  {
    id: "never",
    icon: CircleMinus,
    label: "Never watched",
    key: "2",
    help: "Hide this title and its known sequel chain from discovery.",
  },
  {
    id: "watching",
    icon: Play,
    label: "Watching",
    key: "3",
    help: "Queue as currently watching with zero episodes recorded.",
  },
  {
    id: "planning",
    icon: BookmarkPlus,
    label: "Plan to watch",
    key: "4",
    help: "Queue this title for your plan-to-watch list.",
  },
  {
    id: "dropped",
    icon: Square,
    label: "Dropped",
    key: "5",
    help: "Queue as dropped with zero episodes recorded.",
  },
  {
    id: "blacklist",
    icon: Ban,
    label: "Blacklist",
    key: "ArrowDown",
    help: "Open confirmation to hide this series and its known franchise entries.",
  },
  {
    id: "skip",
    icon: ArrowRight,
    label: "Skip",
    key: "ArrowRight",
    help: "Move to the next title without adding this one to your sync queue.",
  },
] as const;
const seasonLabels: Record<string, string> = {
  WINTER: "Winter",
  SPRING: "Spring",
  SUMMER: "Summer",
  FALL: "Fall",
};
const latestYear = new Date().getFullYear() + 1;
const releaseYears = Array.from(
  { length: latestYear - 1916 },
  (_, index) => latestYear - index,
);
const statusName: Record<Status, string> = {
  COMPLETED: "Completed",
  CURRENT: "Currently Watching",
  PLANNING: "Plan to Watch",
  DROPPED: "Dropped",
  PAUSED: "Paused",
  REPEATING: "Rewatching",
};
const mangaFormats: DiscoveryFormat[] = ["MANGA", "NOVEL", "ONE_SHOT", "OTHER"];
const animeFormats = (
  Object.keys(discoveryFormats) as DiscoveryFormat[]
).filter((format) => format === "OTHER" || !mangaFormats.includes(format));
const allFormats: DiscoveryFormat[] = [];
const tvOnly = animeFormats.filter((key) => key !== "TV");
const noRecaps = new Set<number>();
const ep = (n: number | null) => n ?? "—";

function App() {
  const [local, setLocal] = useState<Local>(fresh);
  const kind = local.mediaKind ?? "ANIME";
  const manga = kind === "MANGA";
  const mediaNoun = manga ? "manga" : "anime";
  const progressUnit = manga ? "chapters" : "episodes";
  const statusLabel = (status: Status) =>
    manga
      ? ((
          {
            CURRENT: "Reading",
            PLANNING: "Plan to Read",
            REPEATING: "Rereading",
          } as Partial<Record<Status, string>>
        )[status] ?? statusName[status])
      : statusName[status];
  const formatKeys = manga ? mangaFormats : animeFormats;
  const state = useRef(local);
  const reducedMotion = useReducedMotion();
  const animate = local.motion && !reducedMotion;
  const [page, setPage] = useState<Page>("home");
  const windowPreset =
    local.windowPreset && Object.hasOwn(windowPresets, local.windowPreset)
      ? local.windowPreset
      : "standard";
  useEffect(() => {
    if (!desktopApp()) return;
    let cancelled = false;
    void (async () => {
      const win = getCurrentWindow();
      const monitor = await currentMonitor();
      if (cancelled) return;
      const workArea = monitor?.workArea.size.toLogical(monitor.scaleFactor);
      const dimensions = windowPresetSize(windowPreset, workArea);
      const current = (await win.innerSize()).toLogical(
        monitor?.scaleFactor ?? (await win.scaleFactor()),
      );
      if (
        cancelled ||
        (Math.abs(current.width - dimensions.width) < 1 &&
          Math.abs(current.height - dimensions.height) < 1)
      )
        return;
      await win.setSize(new LogicalSize(dimensions.width, dimensions.height));
      if (!cancelled) await win.center();
    })().catch((error) => {
      if (!cancelled)
        setErr("Could not set the window preset: " + String(error));
    });
    return () => {
      cancelled = true;
    };
  }, [windowPreset]);
  const contentArea = useRef<HTMLElement>(null);
  useEffect(() => {
    contentArea.current?.scrollTo({ top: 0 });
  }, [page]);
  const [starting, setStarting] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState("");
  const running = useRef(false);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [count, setCount] = useState(0);
  const [token, setToken] = useState(false);
  const [client, setClient] = useState("");
  const [malClient, setMalClient] = useState("");
  const [publicName, setPublicName] = useState("");
  const [secret, setSecret] = useState("");
  const [catalog, setCatalog] = useState<Media[]>([]);
  const [checkedPages, setCheckedPages] = useState(0);
  const autoAttempted = useRef(false);
  const cursorExclusions = useRef<number[]>([]);
  const browseEpoch = useRef(0);
  const seasonalAttempts = useRef(new Set<string>());
  const backgroundEpoch = useRef<number | undefined>(undefined);
  const lastRefillReviewCount = useRef<number | undefined>(undefined);
  const [prefetching, setPrefetching] = useState(false);
  const [visibleDuringPrefetch, setVisibleDuringPrefetch] = useState<{
    page: Page;
    id: number;
  }>();

  const [lookupText, setLookupText] = useState("");
  const [lookupResults, setLookupResults] = useState<{
    query: string;
    page: number;
    items: Media[];
    next: boolean;
  }>();
  const [lookupSelection, setLookupSelection] = useState<number>();
  const [recs, setRecs] = useState<number[]>([]);
  const [number, setNumber] = useState(1);
  const [more, setMore] = useState(true);
  const [size, setSize] = useState(25);
  const [gridPage, setGridPage] = useState(0);

  const [genre, setGenre] = useState("");
  const [format, setFormat] = useState("");
  const [studio, setStudio] = useState("");
  const [applied, setApplied] =
    useState<Omit<import("./api").Browse, "page">>();
  const [popular, setPopular] = useState(true);
  const [selected, setSelected] = useState<number[]>([]);
  const [goal, setGoal] = useState(25);
  const [timed, setTimed] = useState(false);
  const audioContext = useRef<AudioContext | undefined>(undefined);
  const [clock, setClock] = useState(Date.now());
  const [clue, setClue] = useState(0);
  const [detailMedia, setDetailMedia] = useState<Media>();
  const [detailsOpen, setDetailsOpen] = useState<Media>();

  const [tastePin, setTastePin] = useState<number>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [ratingConfirm, setRatingConfirm] = useState(false);
  const [chooseMediaFor, setChooseMediaFor] = useState<Page>();
  const [rewound, setRewound] = useState<{ mode: Page; media: Media }>();
  const [blacklistTarget, setBlacklistTarget] = useState<Media>();
  const [confirm, setConfirm] = useState<"sync" | "reset" | number>();

  async function update(next: Local) {
    await saveLocal(next);
    state.current = next;
    setLocal(next);
  }
  async function task(message: string, fn: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(message);
    setErr("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy("");
      running.current = false;
    }
  }
  async function refresh(auth: boolean) {
    invalidateRefill();
    setReady(false);
    setCount(0);
    const active = state.current.account;
    if (!active) return;
    const snapshot = await loadAccountSnapshot(
      active,
      auth,
      state.current.mediaKind,
    );
    await update({ ...state.current, snapshot });
    setReady(true);
  }
  async function loadAccountSnapshot(
    active: Account,
    auth: boolean,
    kind: MediaKind = state.current.mediaKind ?? "ANIME",
  ) {
    const result =
      active.provider === "mal"
        ? await importMal(
            active,
            setCount,
            undefined,
            undefined,
            state.current.snapshot?.kind === kind ||
              (!state.current.snapshot?.kind && kind === "ANIME")
              ? state.current.snapshot
              : undefined,
            kind,
          )
        : await importList(
            auth,
            setCount,
            auth ? credentialGraph(active.credential) : undefined,
            active.name,
            kind,
          );
    if (result.id !== active.id || result.provider !== active.provider)
      throw new Error("The imported list belongs to a different account.");
    return result;
  }
  async function activateAccount(
    active: Account,
    snapshot: Snapshot,
    linked: boolean,
  ) {
    const current = state.current;
    const next = await switchLocal(
      current.account
        ? accountKey(current.account, current.mediaKind)
        : undefined,
      accountKey(active, current.mediaKind),
      current,
      active,
    );
    await update({ ...next, snapshot, mediaKind: current.mediaKind });
    setAniListCredential(
      linked && active.provider === "anilist" ? active.credential : undefined,
    );
    setToken(linked);
    setReady(true);
    go("home");
  }
  async function connectPublic() {
    await task("Importing public AniList profile", async () => {
      const name = publicName.trim();
      if (!name) return;
      const snapshot = await importList(
        false,
        setCount,
        undefined,
        name,
        state.current.mediaKind,
      );
      await activateAccount(
        { provider: "anilist", id: snapshot.id, name },
        snapshot,
        false,
      );
    });
  }
  async function connectMal() {
    await task("Waiting for MyAnimeList authorization", async () => {
      const active = await malLogin(malClient.trim());
      setBusy("Importing MyAnimeList library");
      const snapshot = await loadAccountSnapshot(active, true);
      await activateAccount(active, snapshot, true);
    });
  }
  async function disconnect() {
    await task("Disconnecting account", async () => {
      const current = state.current;
      if (!current.account) return;
      if (current.account.credential)
        await invoke("store_token", {
          key: current.account.credential,
          token: null,
        });
      await switchLocal(
        accountKey(current.account, current.mediaKind),
        "signed-out",
        current,
        current.account,
      );
      await update({ ...fresh });
      setToken(false);
      setReady(false);
      setAniListCredential(undefined);
      go("accounts");
    });
  }
  useEffect(() => {
    void task("AniList", async () => {
      const saved = await loadLocal();
      state.current = saved;
      setLocal(saved);
      const active = saved.account;
      if (!active) return;
      const connected =
        isTauri() &&
        !!active.credential &&
        (await invoke<boolean>("has_token", { key: active.credential }));
      setAniListCredential(
        connected && active.provider === "anilist"
          ? active.credential
          : undefined,
      );
      setToken(connected);
      if (active.provider === "mal" && !connected) return;
      await refresh(connected);
    }).finally(() => setStarting(false));
  }, []);

  const account = local.account;
  const providerName = account?.provider === "mal" ? "MyAnimeList" : "AniList";
  const history = useMemo(() => reversibleReviews(local), [local]);
  const previous = history[0];
  const snapshot = local.snapshot;
  const entries = useMemo(
    () => Object.values(snapshot?.entries ?? {}),
    [snapshot],
  );
  const reviews = useMemo(() => Object.values(local.reviews), [local.reviews]);
  const queue = reviews.filter((r) => pending(r) && !listed(snapshot, r.media));
  const knownSource = useMemo(() => {
    const media = [
      ...entries.map((entry) => entry.media),
      ...catalog,
      ...(lookupResults?.items ?? []),
      ...(detailMedia ? [detailMedia] : []),
    ];
    return { media, objects: new Set(media) };
  }, [entries, catalog, lookupResults, detailMedia]);
  const graphCache = useRef<{
    source: typeof knownSource;
    extras: Media[];
    media: Media[];
  }>(undefined);
  const known = useMemo(() => {
    const extras = reviews
      .map((review) => review.media)
      .filter((media) => !knownSource.objects.has(media));
    const cached = graphCache.current;
    if (
      cached?.source === knownSource &&
      extras.length === cached.extras.length &&
      extras.every((item, index) => item === cached.extras[index])
    )
      return cached.media;
    const media = [...extras, ...knownSource.media];
    graphCache.current = { source: knownSource, extras, media };
    return media;
  }, [knownSource, reviews]);
  const blocked = useMemo(
    () => blacklistedIds(local.blacklist ?? {}, known),
    [local.blacklist, known],
  );
  const sequence = useMemo(
    () => continuity(known, local.reviews, snapshot),
    [known, local.reviews, snapshot],
  );
  const hiddenFormats = local.hiddenFormats ?? allFormats;
  const genrePriorities = local.genrePriorities;
  const { releaseYear } = local;
  const releaseSeason = manga ? undefined : local.releaseSeason;
  const hideRecaps = !manga && (local.hideRecaps ?? true);
  const recaps = useMemo(
    () => (hideRecaps ? recapIds(known) : noRecaps),
    [hideRecaps, known],
  );
  const available = useMemo(
    () =>
      ready && snapshot
        ? rank(
            candidates(snapshot, local.reviews, catalog, recs, blocked).filter(
              ({ media }) =>
                includesDiscoveryFormat(media.format, hiddenFormats) &&
                matchesRelease(media, releaseYear, releaseSeason) &&
                !recaps.has(media.id) &&
                !sequence.hidden.has(sequence.key(media)) &&
                (snapshot.provider !== "mal" || !!media.idMal),
            ),
            snapshot,
            local.reviews,
            page === "deep",
          )
        : [],
    [
      ready,
      snapshot,
      local.reviews,
      catalog,
      recs,
      page,
      blocked,
      hiddenFormats,
      releaseYear,
      releaseSeason,
      recaps,
      sequence,
    ],
  );
  const ordered = useMemo(
    () => prioritizeContinuity(prioritizeGenres(available, genrePriorities), sequence),
    [available, genrePriorities, sequence],
  );
  const { matches: tasteResults, pending: tastePending } = useTaste(
    page === "taste",
    available,
    snapshot,
    local.reviews,
  );
  const taste = useMemo(
    () =>
      [...tasteResults].sort((a, b) => {
        const independent = (m: typeof a) =>
          !m.candidate.links.length && (m.best?.score ?? 0) >= 8;
        return Number(independent(b)) - Number(independent(a));
      }),
    [tasteResults],
  );
  const catalogIds = new Set(catalog.map((m) => m.id));
  const filtered = ordered.filter((c) => {
    if (page === "franchise") return c.links.length > 0;
    if (page === "deep")
      return catalogIds.has(c.media.id) && c.media.popularity < 8000;
    if (page === "season" || (page === "grid" && applied))
      return catalogIds.has(c.media.id);
    return true;
  });
  const pageSize = page === "season" ? 30 : size;
  const gridIndex = Math.min(
    gridPage,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  const gridItems = filtered.slice(
    gridIndex * pageSize,
    (gridIndex + 1) * pageSize,
  );
  const session = [...local.sessions].reverse().find((s) => !s.ended);
  const showTimer = page === "speed" && !!session?.timed;
  useEffect(() => {
    if (!showTimer && !local.daily) return;
    setClock(Date.now());
    const interval = setInterval(
      () => setClock(Date.now()),
      showTimer ? 1000 : 60000,
    );
    return () => clearInterval(interval);
  }, [showTimer, local.daily]);
  const sessionCount = reviews.filter(
    (r) => !!session && r.session === session.id && r.decision !== "skip",
  ).length;
  const reviewed = reviews.filter((r) => r.decision !== "skip").length;
  const today = new Date(local.daily ? clock : Date.now()).toDateString();
  const dailyCount = reviews.filter(
    (r) => r.decision !== "skip" && new Date(r.at).toDateString() === today,
  ).length;
  const recovered = local.audit.filter((a) => !a.undone).length;
  const summary = [
    ["In your library", entries.length],
    ["Reviewed", reviewed],
    ["Pending sync", queue.length],
    ["Recovered", recovered],
    ["Never watched", reviews.filter((r) => r.decision === "never").length],
  ] as const;
  const preferred = useMemo(() => {
    const preferredIds = new Set(taste.map((item) => item.candidate.media.id));
    return prioritizeContinuity(
      prioritizeGenres(mixTasteSeasons([
        ...taste,
        ...ordered
          .filter((c) => !preferredIds.has(c.media.id))
          .map((candidate) => ({ candidate, seasonAffinity: undefined })),
      ]).map((item) => item.candidate), genrePriorities),
      sequence,
    );
  }, [taste, ordered, genrePriorities, sequence]);
  const pinned =
    visibleDuringPrefetch?.page === page
      ? (page === "taste" ? preferred : filtered).find(
          (item) => item.media.id === visibleDuringPrefetch.id,
        )?.media
      : undefined;
  const current =
    rewound?.mode === page && !listed(snapshot, rewound.media)
      ? rewound.media
      : (pinned ??
        (page === "taste"
          ? (
              preferred.find((candidate) => candidate.media.id === tastePin) ??
              preferred[0]
            )?.media
          : filtered[0]?.media));
  const nextArt = (page === "taste" ? preferred : filtered)
    .filter((candidate) => candidate.media.id !== current?.id)
    .slice(0, 3)
    .flatMap(({ media }) => [
      media.coverImage?.extraLarge ?? media.coverImage?.large,
      media.bannerImage,
    ])
    .filter(Boolean)
    .join("|");
  useEffect(() => {
    if (!nextArt) return;
    const images = nextArt.split("|").map((src) => {
      const image = new Image();
      image.decoding = "async";
      image.src = src;
      return image;
    });
    return () => {
      void images;
    };
  }, [nextArt]);
  const card =
    detailMedia?.id === current?.id && detailMedia ? detailMedia : current;

  function invalidateRefill() {
    browseEpoch.current++;
    seasonalAttempts.current.clear();
    backgroundEpoch.current = undefined;
    lastRefillReviewCount.current = undefined;
    setVisibleDuringPrefetch(undefined);
    setPrefetching(false);
  }
  function go(next: Page, loadRecommendations = true) {
    setHistoryOpen(false);
    setRatingConfirm(false);
    invalidateRefill();

    autoAttempted.current = false;
    setCheckedPages(0);
    setLookupSelection(undefined);
    setRewound(undefined);
    setTastePin(undefined);
    setPage(next);
    setSelected([]);
    setClue(0);
    setGridPage(0);
    setApplied(undefined);
    setCatalog([]);
    setRecs([]);
    setNumber(1);
    setMore(true);
    if (next === "taste" && ready && loadRecommendations)
      void fetchRecommendations();
  }
  function pickPage(next: Page) {
    if (modes.includes(next) || next === "ratings") setChooseMediaFor(next);
    else go(next);
  }

  function selectMediaKind(nextKind: MediaKind, destination: Page) {
    setChooseMediaFor(undefined);
    if (nextKind === kind) {
      if (destination !== page) go(destination);
      return;
    }
    void task(
      "Opening " + (nextKind === "MANGA" ? "manga" : "anime") + " library",
      async () => {
        const current = state.current;
        const active = current.account;
        const next = active
          ? await switchLocal(
              accountKey(active, current.mediaKind),
              accountKey(active, nextKind),
              current,
              active,
            )
          : { ...fresh };
        setReady(false);
        await update({
          ...next,
          mediaKind: nextKind,
          theme: current.theme,
          windowPreset: current.windowPreset,
          motion: current.motion,
        });
        setLookupResults(undefined);
        setDetailMedia(undefined);
        setGenre("");
        setFormat("");
        setStudio("");
        go(destination, false);
        if (active && (active.provider !== "mal" || token))
          await refresh(token);
      },
    );
  }

  async function fetchRecommendations() {
    await task("Finding recommendations", async () => {
      const completed = entries
        .filter((e) => e.status === "COMPLETED" || e.status === "REPEATING")
        .sort((a, b) => b.score - a.score)
        .map((e) => e.mediaId);
      const recovered = reviews
        .filter((r) => r.decision === "watched")
        .sort((a, b) => b.at - a.at)
        .slice(0, 2)
        .map((r) => r.media.id);
      const seeds = [...new Set([...recovered, ...completed])].slice(0, 5);
      const results = (await recommended(seeds.filter((id) => id > 0))).filter(
        (entry) => entry.type === kind,
      );
      await rememberBlacklistLinks(results);
      setCatalog((old) => [
        ...new Map([...old, ...results].map((m) => [m.id, m])).values(),
      ]);
      setRecs(results.map((m) => m.id));
    });
  }
  async function fetchCatalog(reset = false, background = false) {
    if (!ready || (!reset && backgroundEpoch.current !== undefined)) return;
    if (reset) invalidateRefill();
    const epoch = browseEpoch.current;
    const isCurrent = () => browseEpoch.current === epoch;
    async function load() {
      const index = reset ? 1 : number;
      const filters = reset
        ? {
            genre: genre || undefined,
            format: format || undefined,
            studio: studio.trim() || undefined,
            popular,
          }
        : applied;
      const initial = reset ? [] : catalog;
      if (index === 1) {
        // Keep the exclusion set fixed while paging, so results never shift past the cursor.
        cursorExclusions.current = [
          ...new Set([
            ...Object.keys(state.current.snapshot?.entries ?? {}).map(Number),
            ...Object.keys(state.current.reviews).map(Number),
            ...blocked,
            ...recaps,
          ]),
        ].slice(0, 5000);
      }
      const exclusions = cursorExclusions.current;
      const seen = new Set(initial.map((item) => item.id));
      const formats = hiddenFormats.includes("OTHER")
        ? formatKeys.filter(
            (key) => key !== "OTHER" && !hiddenFormats.includes(key),
          )
        : undefined;
      if (
        formats?.length === 0 ||
        (filters?.format &&
          !includesDiscoveryFormat(filters.format, hiddenFormats))
      )
        return;
      if (reset) {
        setApplied(filters);
        setGridPage(0);
      }
      if (!background) {
        setSelected([]);
        setCheckedPages(0);
      }
      let scanned: Media[] = [];
      try {
        await fetchDiscoveryBatch(
          index,
          (pageNumber) =>
            browse({
              kind,
              page: pageNumber,
              deep: page === "deep",
              ...filters,
              year: releaseYear,
              season: releaseSeason,
              ...(formats && !filters?.format ? { formats } : {}),
              excludeIds: exclusions,
            }),
          (items) => {
            const graphMedia = [...known, ...items];
            const hidden = blacklistedIds(
              state.current.blacklist ?? {},
              graphMedia,
            );
            const summaries = hideRecaps ? recapIds(graphMedia) : noRecaps;
            const sequence = continuity(
              graphMedia,
              state.current.reviews,
              state.current.snapshot,
            );

            return items.some(
              (item) =>
                released(item) &&
                !seen.has(item.id) &&
                !listed(state.current.snapshot, item) &&
                (state.current.account?.provider !== "mal" || !!item.idMal) &&
                !state.current.reviews[item.id] &&
                !hidden.has(item.id) &&
                !summaries.has(item.id) &&
                !sequence.hidden.has(sequence.key(item)) &&
                includesDiscoveryFormat(item.format, hiddenFormats) &&
                matchesRelease(item, releaseYear, releaseSeason),
            );
          },
          (items, pageNumber, next) => {
            scanned = items;
            setCatalog((previous) => [
              ...new Map(
                [...(reset ? [] : previous), ...items].map((item) => [
                  item.id,
                  item,
                ]),
              ).values(),
            ]);
            setNumber(pageNumber + 1);
            setMore(next);
            setCheckedPages(pageNumber - index + 1);
          },
          isCurrent,
        );
      } finally {
        if (!background && isCurrent() && scanned.length)
          await rememberBlacklistLinks(scanned);
      }
    }
    if (!background) {
      await task("Finding titles", load);
      return;
    }
    backgroundEpoch.current = epoch;
    if (current) setVisibleDuringPrefetch({ page, id: current.id });
    setPrefetching(true);
    try {
      await load();
    } catch {
      // Leave a usable queue alone; the foreground path can retry an error when needed.
    } finally {
      if (isCurrent()) {
        backgroundEpoch.current = undefined;
        setPrefetching(false);
      }
    }
  }
  const favoriteReleases = useMemo(
    () =>
      page === "taste" && snapshot
        ? preferredSeasons(snapshot, local.reviews)
        : [],
    [page, snapshot, local.reviews],
  );
  useEffect(() => {
    if (
      manga ||
      page !== "taste" ||
      !ready ||
      busy ||
      prefetching ||
      backgroundEpoch.current !== undefined ||
      hiddenFormats.length === formatKeys.length ||
      (releaseYear && releaseSeason)
    )
      return;
    const selected = favoriteReleases.find(
      (item) =>
        (!releaseYear || item.year === releaseYear) &&
        (!releaseSeason || item.season === releaseSeason),
    );
    if (!selected) return;
    const key = selected.year + ":" + selected.season;
    if (seasonalAttempts.current.has(key)) return;
    seasonalAttempts.current.add(key);
    const epoch = browseEpoch.current;
    backgroundEpoch.current = epoch;
    if (current) setVisibleDuringPrefetch({ page, id: current.id });
    setPrefetching(true);
    const excluded = [
      ...Object.keys(snapshot?.entries ?? {}),
      ...Object.keys(local.reviews),
    ]
      .map(Number)
      .filter((id) => id > 0)
      .slice(0, 5000);
    void browse({
      kind,
      page: 1,
      year: selected.year,
      season: selected.season,
      excludeIds: excluded,
    })
      .then((result) => {
        if (browseEpoch.current === epoch)
          setCatalog((previous) => [
            ...new Map(
              [...previous, ...result.items].map((item) => [item.id, item]),
            ).values(),
          ]);
      })
      .catch(() => undefined)
      .finally(() => {
        if (browseEpoch.current === epoch) {
          backgroundEpoch.current = undefined;
          setPrefetching(false);
        }
      });
  });
  useEffect(() => {
    if (backgroundEpoch.current !== undefined) return;
    if (!autoBrowseModes.includes(page) || (page === "speed" && !session))
      return;
    if (tastePending) return;
    if (current) {
      autoAttempted.current = false;
      const remaining = (page === "taste" ? preferred : filtered).length;
      if (
        ready &&
        !busy &&
        !prefetching &&
        more &&
        remaining <= 15 &&
        hiddenFormats.length < formatKeys.length &&
        lastRefillReviewCount.current !== reviews.length
      ) {
        lastRefillReviewCount.current = reviews.length;
        void fetchCatalog(false, true);
      }
      return;
    }
    if (
      ready &&
      !busy &&
      !prefetching &&
      more &&
      hiddenFormats.length < formatKeys.length &&
      !autoAttempted.current
    ) {
      autoAttempted.current = true;
      void fetchCatalog();
    }
  });

  async function searchCatalog(query: string, page: number) {
    if (!query.trim() || !ready) return;
    await task("Searching AniList", async () => {
      const found =
        account?.provider === "mal" &&
        !/^https?:\/\/(?:www\.)?anilist\.co\//i.test(query.trim())
          ? await lookupMal(account, query, page, undefined, kind)
          : await lookupAnime(query, page, undefined, kind);
      await rememberBlacklistLinks(found.items);
      setLookupResults({ query, page, ...found });
      setLookupSelection(undefined);
    });
  }

  function lookupRestriction(media: Media) {
    if (listed(snapshot, media))
      return "Already in your " + providerName + " list";
    if (account?.provider === "mal" && !media.idMal)
      return "No MyAnimeList match";
    if (
      local.reviews[media.id] ||
      (account?.provider === "mal" &&
        media.idMal &&
        reviews.some((review) => review.media.idMal === media.idMal))
    )
      return "Already reviewed";
    if (!released(media))
      return media.isAdult
        ? "Outside watched recovery"
        : "Outside released " + mediaNoun + " recovery";
    if (blocked.has(media.id)) return "Series blacklisted";
    if (sequence.hidden.has(sequence.key(media)))
      return "Earlier series marked Never watched";
    if (recaps.has(media.id)) return "Recaps hidden";
    if (!includesDiscoveryFormat(media.format, hiddenFormats))
      return "Format hidden";
    if (!matchesRelease(media, releaseYear, releaseSeason))
      return "Outside your release filters";
    return undefined;
  }

  function playReviewSound() {
    if (!state.current.audio) return;
    try {
      const context = audioContext.current ?? new AudioContext();
      audioContext.current = context;
      void context.resume().catch(() => undefined);
      const oscillator = context.createOscillator(),
        volume = context.createGain();
      oscillator.frequency.setValueAtTime(530, context.currentTime);
      volume.gain.setValueAtTime(0.032, context.currentTime);
      volume.gain.exponentialRampToValueAtTime(
        0.0001,
        context.currentTime + 0.13,
      );
      oscillator.connect(volume).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.14);
    } catch {
      /* Audio is optional on devices without a usable output. */
    }
  }
  async function rememberBlacklistLinks(items: Media[]) {
    const current = state.current;
    const blacklist = { ...current.blacklist };
    let changed = false;
    for (const [id, item] of Object.entries(blacklist)) {
      const ids = [...blacklistedIds({ [id]: item }, [...known, ...items])];
      if (ids.length > item.ids.length) {
        blacklist[Number(id)] = { ...item, ids };
        changed = true;
      }
    }
    if (changed) await update({ ...current, blacklist });
  }
  async function blacklistSeries(media: Media) {
    await task("Blacklisting series", async () => {
      let seed =
        known.find((item) => item.id === media.id && item.relations) ?? media;
      if (!seed.relations) {
        try {
          seed = await detail(media.id);
        } catch {
          setNotice("Blacklisted using locally known franchise links.");
        }
      }
      const item = { media: seed, ids: [] as number[] };
      item.ids = [...blacklistedIds({ [media.id]: item }, known)];
      await update({
        ...state.current,
        blacklist: { ...state.current.blacklist, [media.id]: item },
      });
      setBlacklistTarget(undefined);
      setSelected([]);
    });
  }
  async function unblacklist(id: number) {
    await task("Updating blacklist", async () => {
      const blacklist = { ...state.current.blacklist };
      delete blacklist[id];
      await update({ ...state.current, blacklist });
    });
  }
  async function changeRelease(year?: number, season?: string) {
    await task("Saving release filters", async () => {
      invalidateRefill();
      await update({
        ...state.current,
        releaseYear: year,
        releaseSeason: season,
      });
      autoAttempted.current = false;
      setNumber(1);
      setMore(true);
      setCheckedPages(0);
      setSelected([]);
      setGridPage(0);
      setClue(0);
    });
  }
  function changeGenrePriorities(genrePriorities: string[]) {
    return task("Saving genre priorities", async () => {
      await update({ ...state.current, genrePriorities });
      setTastePin(undefined);
      setVisibleDuringPrefetch(undefined);
      setSelected([]);
      setGridPage(0);
      setClue(0);
    });
  }
  async function changeFormats(
    hiddenFormats: DiscoveryFormat[],
    hideRecaps = state.current.hideRecaps ?? true,
  ) {
    await task("Saving format filters", async () => {
      invalidateRefill();
      await update({ ...state.current, hiddenFormats, hideRecaps });
      autoAttempted.current = false;
      setNumber(1);
      setMore(true);
      setCheckedPages(0);
      setSelected([]);
      setGridPage(0);
      setClue(0);
    });
  }
  async function decide(media: Media[], decision: Decision) {
    if (decision !== "skip") playReviewSound();
    await task("Saving review", async () => {
      if (!ready || !state.current.snapshot) return;
      const initial = state.current;
      const next = { ...state.current, reviews: { ...state.current.reviews } };
      const changes: ReviewStep["changes"] = [];
      for (const item of media) {
        const prior = next.reviews[item.id];
        if (
          listed(next.snapshot, item) ||
          (next.account?.provider === "mal" && !item.idMal) ||
          prior
        )
          continue;
        changes.push({ id: item.id, review: prior });
        next.reviews[item.id] = {
          media: item,
          decision,
          status:
            decision === "watching"
              ? "CURRENT"
              : decision === "planning"
                ? "PLANNING"
                : decision === "dropped"
                  ? "DROPPED"
                  : undefined,
          progress:
            decision === "watching" ||
            decision === "planning" ||
            decision === "dropped"
              ? 0
              : undefined,
          at: Date.now(),
          session: page === "speed" ? session?.id : undefined,
        };
      }
      if (
        page === "speed" &&
        session &&
        Object.values(next.reviews).filter(
          (r) => r.session === session.id && r.decision !== "skip",
        ).length >= session.goal
      )
        next.sessions = next.sessions.map((s) =>
          s.id === session.id ? { ...s, ended: Date.now() } : s,
        );
      if (changes.length)
        next.reviewTrail = [
          ...(next.reviewTrail ?? []),
          {
            mode: page,
            changes,
            sessionId: page === "speed" ? session?.id : undefined,
          },
        ].slice(-250);
      if (page === "taste") {
        const nextSequence =
          decision === "never"
            ? continuity(known, next.reviews, next.snapshot)
            : sequence;
        const nextTitle = preferred.find(
          ({ media }) =>
            !next.reviews[media.id] &&
            !nextSequence.hidden.has(nextSequence.key(media)),
        );
        setTastePin(nextTitle?.media.id);
      }
      state.current = next;
      setLocal(next);
      setVisibleDuringPrefetch(undefined);
      setRewound(undefined);
      setSelected([]);
      setClue(0);
      try {
        if (changes.length)
          await saveReviews(
            next,
            changes.map(({ id }) => id),
          );
      } catch (error) {
        state.current = initial;
        setLocal(initial);
        setTastePin(undefined);
        if (changes.length === 1) setRewound({ mode: page, media: media[0] });
        throw error;
      }
      const earned = changes.filter(
        (change) => !change.review || change.review.decision === "skip",
      ).length;
      if (local.xp && decision !== "skip" && earned)
        setNotice("+" + earned * 10 + " XP");
    });
  }
  async function undo(index?: number) {
    await task("Saving review", async () => {
      const current = state.current;
      const target = index ?? reversibleReviews(current)[0]?.index;
      if (target === undefined) return;
      const rewinding = rewindReviews(current, target);
      if (!rewinding) return;
      const { result, media, mode, count } = rewinding;
      state.current = result;
      setLocal(result);
      setHistoryOpen(false);
      const destination = (
        nav.some(([key]) => key === mode) ? mode : "smart"
      ) as Page;
      if (destination !== page) go(destination);
      setRewound({ mode: destination, media });
      setClue(destination === "memory" ? 2 : 0);
      try {
        await saveLocal(result);
      } catch (error) {
        state.current = current;
        setLocal(current);
        setRewound(undefined);
        throw error;
      }
      setNotice(
        count === 1
          ? "Restored " + title(media)
          : "Rewound " + count + " decisions to " + title(media),
      );
    });
  }
  useEffect(() => {
    const keyMedia =
      page === "lookup"
        ? rewound?.mode === "lookup"
          ? rewound.media
          : lookupResults?.items.find(
              (media) =>
                media.id === lookupSelection && !lookupRestriction(media),
            )
        : ["smart", "taste", "memory", "speed", "deep"].includes(page) ||
            rewound?.mode === page
          ? card
          : undefined;
    if (!keyMedia || !ready) return;
    const chosen: Media = keyMedia;
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        running.current ||
        confirm !== undefined ||
        blacklistTarget ||
        historyOpen ||
        chooseMediaFor ||
        detailsOpen ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,select,textarea,[contenteditable],summary"))
      )
        return;
      if ((page === "speed" && !session) || (page === "memory" && clue < 2))
        return;
      if (
        (page === "smart" || page === "taste") &&
        (e.key === "z" || e.key === "ArrowLeft" || e.key === "Backspace")
      ) {
        e.preventDefault();
        void undo();
      }
      const action = reviewActions.find((action) => action.key === e.key);
      if (action) {
        e.preventDefault();
        if (action.id === "blacklist") setBlacklistTarget(chosen);
        else void decide([chosen], action.id);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const ratingKey = "ratings" as const;
  const ratingSnapshot = snapshot;
  const canRate = ready;
  const ratingDrafts = local.ratings;
  const ratings = ratingDrafts ?? [];
  const ratingIds = useMemo(
    () => new Set((ratingDrafts ?? []).map((rating) => rating.mediaId)),
    [ratingDrafts],
  );
  const ratingEntries = useMemo(
    () => Object.values(ratingSnapshot?.entries ?? {}).filter(needsRating),
    [ratingSnapshot],
  );
  const ratingTitle =
    page === "ratings" && canRate
      ? ratingEntries.find((entry) => !ratingIds.has(entry.mediaId))
      : undefined;
  const pendingRatings = ratings.filter(
    (rating) => rating.score !== null && !rating.applied,
  );

  function recordRating(score: number | null) {
    if (!ratingTitle) return;
    const mediaId = ratingTitle.mediaId;
    void task("Saving rating", async () => {
      const current = state.current;
      await update({
        ...current,
        [ratingKey]: [...(current[ratingKey] ?? []), { mediaId, score }],
      });
    });
  }

  function previousRating() {
    void task("Restoring title", async () => {
      const current = state.current;
      const ratings = [...(current[ratingKey] ?? [])];
      const previous = ratings.at(-1);
      if (!previous || previous.applied) return;
      ratings.pop();
      await update({ ...current, [ratingKey]: ratings });
    });
  }

  async function syncRatings() {
    setRatingConfirm(false);
    await task("Verifying ratings", async () => {
      const active = state.current.account;
      if (!active?.credential || !token)
        throw new Error("Connect your account to sync ratings.");
      const checked = await loadAccountSnapshot(active, true, kind);
      let applied = 0;
      let conflicts = 0;
      for (const rating of pendingRatings) {
        const entry = checked.entries[rating.mediaId];
        if (!entry || !needsRating(entry)) {
          conflicts++;
          continue;
        }
        await applyRating(active, entry, rating.score!);
        applied++;
        const current = state.current;
        await update({
          ...current,
          [ratingKey]: current[ratingKey]?.map((item) =>
            item.mediaId === rating.mediaId ? { ...item, applied: true } : item,
          ),
        });
      }
      await refresh(true);
      setNotice(
        "Ratings synced: " +
          applied +
          (conflicts ? " · Entries changed remotely: " + conflicts : ""),
      );
    });
  }

  async function sync() {
    await task("Verifying account and list", async () => {
      setConfirm(undefined);
      setReady(false);
      const active = state.current.account;
      if (!active?.credential || !token)
        throw new Error("Connect the account before syncing.");
      const checked = await loadAccountSnapshot(active, true);
      let next: Local = { ...state.current, snapshot: checked };
      await update(next);
      let added = 0,
        conflicts = 0;
      try {
        for (const [index, r] of queue.entries()) {
          setBusy(
            `Syncing ${index + 1} of ${queue.length} with ${providerName}`,
          );
          const addition =
            active.provider === "mal"
              ? await (() => {
                  const { status, progress } = reviewWrite(r);
                  return addMal(
                    active,
                    checked,
                    r,
                    status,
                    progress,
                    undefined,
                    true,
                  );
                })()
              : await syncAddition(
                  checked,
                  r,
                  credentialGraph(active.credential),
                  true,
                );
          if (!addition) {
            conflicts++;
            continue;
          }
          next = {
            ...state.current,
            reviews: {
              ...state.current.reviews,
              [r.media.id]: { ...r, synced: true },
            },
            audit: [...state.current.audit, addition],
          };
          await update(next);
          added++;
        }
      } finally {
        await refresh(true);
      }
      setNotice("Added: " + added + " · Already present: " + conflicts);
    });
  }
  async function undoRemote(id: number) {
    await task("Verifying addition", async () => {
      setConfirm(undefined);
      setReady(false);
      const active = state.current.account;
      if (!active?.credential || !token)
        throw new Error("Connect the account before undoing sync.");
      const checked = await loadAccountSnapshot(active, true);
      try {
        const item = state.current.audit.find(
          (a) => a.entryId === id && !a.undone,
        );
        if (!item) throw new Error("The original addition could not be found.");
        if (active.provider === "mal") await removeMal(active, checked, item);
        else await syncRemoval(checked, item);
        await update({
          ...state.current,
          audit: state.current.audit.map((a) =>
            a.entryId === id ? { ...a, undone: true } : a,
          ),
        });
      } finally {
        await refresh(true);
      }
    });
  }
  async function connect() {
    await task("OAuth", async () => {
      const raw = secret.trim();
      const access = raw.includes("#")
        ? new URLSearchParams(raw.split("#")[1]).get("access_token")
        : raw;
      if (!access || !/^[\w.\-]+$/.test(access))
        throw new Error("Copy the token from the AniList page.");
      setSecret("");
      const stage = "anilist:pending";
      await invoke("store_token", { token: access, key: stage });
      try {
        const request = credentialGraph(stage);
        const viewer = await aniListViewer(request);
        const active: Account = {
          provider: "anilist",
          ...viewer,
          credential: "anilist:" + viewer.id,
        };
        const snapshot = await importList(
          true,
          setCount,
          request,
          viewer.name,
          state.current.mediaKind,
        );
        await invoke("store_token", { token: access, key: active.credential });
        await activateAccount(active, snapshot, true);
      } finally {
        await invoke("store_token", { token: null, key: stage });
      }
    });
  }
  async function resetHistory() {
    await task("Clearing review history", async () => {
      setConfirm(undefined);
      setRewound(undefined);
      const reviews = Object.fromEntries(
        Object.entries(state.current.reviews).filter(
          ([, r]) => r.decision !== "skip" && r.decision !== "never",
        ),
      );
      await update({ ...state.current, reviews, reviewTrail: [] });
    });
  }
  function exportLocal() {
    const data = {
      reviews: local.reviews,
      blacklist: local.blacklist,
      hiddenFormats: local.hiddenFormats,
      hideRecaps: local.hideRecaps,
      theme: local.theme,
      windowPreset: local.windowPreset,
      releaseYear: local.releaseYear,
      releaseSeason: local.releaseSeason,
      audit: local.audit,
      sessions: local.sessions,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "anirecall-local.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const refreshButton = (
    <button
      disabled={!!busy}
      onClick={() =>
        account ? void task(providerName, () => refresh(token)) : go("accounts")
      }
    >
      <RefreshCw size={16} />
      {account ? "Refresh library" : "Connect a library"}
    </button>
  );
  const listButton = (label: string, fn: () => void, primary = false) => (
    <button className={primary ? "primary" : ""} disabled={!!busy} onClick={fn}>
      {label}
    </button>
  );
  const canDiscover = ready && !!snapshot;
  const showReviewHistory = page === "smart" || page === "taste";
  const previousButton = (
    <button
      className="previous-title"
      disabled={!previous || !!busy}
      onClick={() => void undo()}
      title="Undo your last local decision (Left Arrow or Backspace)"
      aria-keyshortcuts="ArrowLeft Backspace"
    >
      <ArrowLeft size={15} />
      Previous title
    </button>
  );
  const decisionButton = (
    action: (typeof reviewActions)[number],
    run: () => void,
    disabled = false,
  ) => (
    <button
      key={action.id}
      className={action.id === "watched" ? "primary" : ""}
      disabled={!!busy || disabled}
      title={
        manga
          ? action.help
              .replaceAll("episodes", "chapters")
              .replaceAll("watched", "read")
              .replaceAll("watching", "reading")
              .replaceAll("plan-to-watch", "plan-to-read")
          : action.help
      }
      aria-keyshortcuts={action.key}
      onClick={run}
    >
      <kbd aria-hidden="true">
        {action.key === "ArrowDown"
          ? "↓"
          : action.key === "ArrowRight"
            ? "→"
            : action.key}
      </kbd>
      <action.icon size={14} aria-hidden="true" />
      <span>
        {manga
          ? ((
              {
                watched: "Read",
                never: "Never read",
                watching: "Reading",
                planning: "Plan to read",
              } as Partial<Record<string, string>>
            )[action.id] ?? action.label)
          : action.label}
      </span>
    </button>
  );
  const textButtons = (m: Media) => (
    <div
      className="actions review-actions"
      role="group"
      aria-label="Review decisions"
    >
      {showReviewHistory && previousButton}
      {reviewActions.map((action) =>
        decisionButton(action, () =>
          action.id === "blacklist"
            ? setBlacklistTarget(m)
            : void decide([m], action.id),
        ),
      )}
      <span className="review-status" role="status">
        {prefetching ? "Loading upcoming titles…" : notice || "Ready to review"}
      </span>
    </div>
  );
  function showDetails(media: Media) {
    setDetailsOpen(media);
    if (detailMedia?.id === media.id) return;
    void task("Loading details", async () =>
      setDetailMedia(
        media.id < 0 && account?.provider === "mal"
          ? (await lookupMal(account, String(media.idMal), 1, undefined, kind))
              .items[0]
          : await detail(media.id),
      ),
    );
  }
  const feature = (m: Media) => {
    const link = available.find((c) => c.media.id === m.id);
    const tasteResult =
      page === "taste"
        ? taste.find((result) => result.candidate.media.id === m.id)
        : undefined;
    const match = tasteResult?.best;
    const seasonMatch = tasteResult?.seasonAffinity;
    const seasonReason = seasonMatch
      ? `Watched ${seasonMatch.count} from ${seasonLabels[seasonMatch.season]} ${seasonMatch.year}`
      : undefined;
    const exposed = page !== "memory" || clue >= 2;
    const cover = m.coverImage?.extraLarge || m.coverImage?.large;
    const related = link?.links[0];
    const release = m.seasonYear ?? m.startDate?.year;
    const season = m.season ? seasonLabels[m.season] : undefined;
    const format = m.format
      ? Object.hasOwn(discoveryFormats, m.format)
        ? discoveryFormats[m.format as DiscoveryFormat]
        : m.format
      : "Format unknown";
    const total = manga ? m.chapters : m.episodes;
    const entryCount =
      total == null
        ? manga
          ? "Chapter count unknown"
          : "Episode count unknown"
        : total +
          " " +
          (total === 1 ? progressUnit.slice(0, -1) : progressUnit);
    const volumes =
      manga && m.volumes
        ? " · " + m.volumes + (m.volumes === 1 ? " volume" : " volumes")
        : "";
    const synopsis = cleanSynopsis(m.description);
    const titleVariants = reviewTitleVariants(m);
    return (
      <motion.article
        key={m.id}
        className="feature"
        initial={animate ? { opacity: 0.78, x: 4 } : false}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        drag={animate && exposed ? "x" : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.1}
        onDragEnd={(_, info) => {
          if (exposed && Math.abs(info.offset.x) > 120 && !running.current)
            void decide([m], "skip");
        }}
      >
        <div className="feature-body comic-panels" data-revealed={exposed}>
          <section
            className="comic-scene comic-panel"
            aria-label={exposed ? "Why this title" : "Memory clue"}
          >
            <Backdrop
              banner={exposed ? m.bannerImage : undefined}
              cover={exposed ? cover : undefined}
            />
            <div className="comic-caption">
              <span className="comic-label">
                {exposed ? "Why this title" : "Memory challenge"}
              </span>
              {!exposed ? (
                <span>Clue {clue + 1} of 3</span>
              ) : (
                <>
                  {match && (
                    <span>
                      Similar to {title(match.seed)}
                      {local.reviews[match.seed.id]?.decision === "watched" &&
                      !local.reviews[match.seed.id].synced &&
                      !listed(snapshot, match.seed)
                        ? " · From your reviews"
                        : match.rating > 0
                          ? " · Rated " +
                            (match.rating / 10).toLocaleString("en", {
                              maximumFractionDigits: 1,
                            }) +
                            "/10"
                          : ""}
                    </span>
                  )}
                  {seasonReason && (
                    <span className="release-reason">{seasonReason}</span>
                  )}
                  {!match && !seasonReason && (
                    <span>
                      {related
                        ? (relationName[related.kind] ?? related.kind) +
                          " · " +
                          title(related.entry.media)
                        : link?.suggested
                          ? "AniList recommendation"
                          : "Catalogue exploration"}
                    </span>
                  )}
                  {match &&
                    (match.genres.length > 0 ||
                      match.themes.length > 0 ||
                      match.studios.length > 0 ||
                      match.era ||
                      match.format) && (
                      <small className="comic-affinities">
                        {[
                          match.genres.length
                            ? "Genres: " + match.genres.join(", ")
                            : "",
                          match.themes.length
                            ? "Themes: " + match.themes.join(", ")
                            : "",
                          match.studios.length
                            ? "Studios: " + match.studios.join(", ")
                            : "",
                          match.era ? "Similar release era" : "",
                          match.format ? "Same format" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    )}
                </>
              )}
            </div>
          </section>
          <div className="feature-art comic-cover comic-panel">
            {exposed || (cover && clue > 0) ? (
              <ReviewArtwork
                src={cover || m.bannerImage || "/brand/kanbara.jpg"}
                className={exposed ? undefined : "blurred"}
              />
            ) : (
              <Film size={42} aria-hidden="true" />
            )}
            <div className="comic-title">
              <div className="metadata">
                {[season, release].filter(Boolean).join(" ") ||
                  "Release date unknown"}
                <span className="comic-compact-format">
                  {" "}
                  · {format} · {entryCount}
                  {volumes}
                </span>
              </div>
              <FittedTitle
                text={
                  exposed
                    ? titleVariants.primary
                    : "Do you recognize this " + mediaNoun + "?"
                }
              />
              {exposed && titleVariants.alternate && (
                <p
                  className="comic-alternate-title"
                  title={titleVariants.alternate}
                >
                  {titleVariants.alternate}
                </p>
              )}
            </div>
          </div>
          <div className="comic-genres comic-panel">
            {exposed && cover && <ReviewArtwork src={cover} />}
            <div className="comic-balloon">
              <span className="comic-label">Genres</span>
              {m.genres.length ? (
                <ul className="comic-genre-list">
                  {m.genres.map((genre) => (
                    <li key={genre}>{genre}</li>
                  ))}
                </ul>
              ) : (
                "Genres unavailable"
              )}
            </div>
          </div>
          <div className="comic-format comic-panel">
            {exposed && cover && <ReviewArtwork src={cover} />}
            <div className="comic-balloon">
              <span className="comic-label">Format</span>
              {format} · {entryCount}
              {volumes}
            </div>
          </div>
          <div className="feature-info comic-description comic-panel">
            {exposed ? (
              <>
                <section className="feature-synopsis comic-caption">
                  <h3>Synopsis</h3>
                  <p>
                    {synopsis?.trim() ||
                      "No synopsis is available for this title."}
                  </p>
                </section>
                {listButton("More details", () => showDetails(m))}
              </>
            ) : (
              listButton("Reveal clue", () => setClue(clue + 1), true)
            )}
          </div>
        </div>
        {exposed && textButtons(m)}
      </motion.article>
    );
  };
  const poster = (m: Media, context = false) => (
    <button
      key={m.id}
      className={"tile " + (selected.includes(m.id) ? "selected" : "")}
      disabled={context || !!busy}
      title={title(m)}
      aria-label={context ? title(m) + " · Already on list" : title(m)}
      aria-pressed={context ? undefined : selected.includes(m.id)}
      onClick={() =>
        setSelected((curr) =>
          curr.includes(m.id)
            ? curr.filter((i) => i !== m.id)
            : [...curr, m.id],
        )
      }
    >
      <div>
        {m.coverImage?.large ? (
          <img
            loading="lazy"
            decoding="async"
            src={m.coverImage.large}
            alt=""
          />
        ) : (
          <Film />
        )}
        {selected.includes(m.id) && <Check className="mark" />}
      </div>
      <strong className="tile-title">{title(m)}</strong>
      <small className="tile-meta">
        {m.startDate?.year ?? m.seasonYear ?? "—"} · {m.format}
      </small>
      {context && <small>{"Already on list"}</small>}
    </button>
  );
  const mass = selected.length > 0 && (
    <div className="panel actions grid-actions" aria-live="polite">
      <strong>{selected.length} selected</strong>
      {reviewActions.map((action) =>
        decisionButton(
          action,
          () => {
            const titles = filtered
              .filter((item) => selected.includes(item.media.id))
              .map((item) => item.media);
            if (action.id === "blacklist") {
              if (titles.length === 1) setBlacklistTarget(titles[0]);
            } else void decide(titles, action.id);
          },
          action.id === "blacklist" && selected.length !== 1,
        ),
      )}
      {listButton("Clear", () => setSelected([]))}
    </div>
  );
  function startSession() {
    void task("Saving", () =>
      update({
        ...state.current,
        sessions: [...state.current.sessions, { id: Date.now(), goal, timed }],
      }),
    );
  }
  const latest = local.sessions.at(-1);
  const directLinks = new Set(
    entries.flatMap(
      (e) =>
        e.media.relations?.edges
          .filter(
            (r) =>
              r.node.type === kind &&
              ["FINISHED", "RELEASING"].includes(r.node.status),
          )
          .map((r) => r.node.id) ?? [],
    ),
  );
  const existingLinks = [...directLinks].filter(
    (id) => snapshot?.entries[id],
  ).length;
  const records = local.sessions
    .filter((s) => s.ended)
    .map(
      (s) =>
        reviews.filter((r) => r.session === s.id && r.decision !== "skip")
          .length,
    );
  const achievements = [
    [1, "First memory", "Common"],
    [25, "Open archive", "Uncommon"],
    [100, "Long-term memory", "Rare"],
    [250, "Memory marathon", "Epic"],
  ] as const;
  const top = (values: (string | number | null)[]) =>
    Object.entries(
      values.reduce<Record<string, number>>((a, v) => {
        if (v) a[String(v)] = (a[String(v)] ?? 0) + 1;
        return a;
      }, {}),
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  const primaryPages: Page[] = ["home", "smart", "taste", "grid", "sync"];
  const theme =
    local.theme && Object.hasOwn(mangaThemes, local.theme)
      ? local.theme
      : "ink";
  const inlineReviewBar =
    canDiscover &&
    ((["smart", "taste", "deep", "speed", "memory"].includes(page) &&
      !!card &&
      (page !== "speed" || !!session) &&
      (page !== "memory" || clue >= 2)) ||
      (page === "lookup" &&
        (!!lookupSelection || rewound?.mode === "lookup")) ||
      (["grid", "franchise", "season"].includes(page) &&
        rewound?.mode === page));
  function topNav(key: Page, compact = false) {
    const [, label, Icon] = nav.find((entry) => entry[0] === key)!;
    return (
      <button
        key={key}
        className={page === key ? "active" : ""}
        aria-current={page === key ? "page" : undefined}
        aria-label={label}
        title={label}
        disabled={!!busy}
        onClick={(event) => {
          event.currentTarget.closest("details")?.removeAttribute("open");
          pickPage(key);
        }}
      >
        <Icon size={15} />
        <span>
          {compact
            ? ({
                smart: "Discover",
                taste: "Taste",
                grid: "Grid",
                sync: "Sync",
              }[key as "smart" | "taste" | "grid" | "sync"] ?? label)
            : label}
        </span>
        {key === "sync" && queue.length > 0 && <b>{queue.length}</b>}
      </button>
    );
  }
  function navigation(compact: boolean) {
    return (
      <nav
        className={compact ? "compact-navigation" : "desktop-navigation"}
        aria-label="Navigation"
      >
        {primaryPages.map((key) => topNav(key, compact))}
        <details className="top-more">
          <summary>
            <Ellipsis size={16} aria-hidden="true" /> <span>More</span>
          </summary>
          <div className="top-popover">
            {nav
              .filter(([key]) => !primaryPages.includes(key))
              .map(([key]) => topNav(key))}
            <button
              type="button"
              title="Open PayPal to choose your donation amount"
              disabled={!!busy}
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                if (isTauri())
                  void task("Opening PayPal", () => openUrl(donationUrl));
                else window.open(donationUrl, "_blank", "noopener,noreferrer");
              }}
            >
              <Heart size={15} aria-hidden="true" /> <span>Donate</span>
            </button>
          </div>
        </details>
      </nav>
    );
  }
  const heading = nav.find((n) => n[0] === page)!;
  return (
    <MotionConfig reducedMotion={local.motion ? "user" : "always"}>
      <div
        className="shell manga-shell"
        data-theme={theme}
        data-starting={starting}
        data-window-layout={windowPreset}
      >
        <header className="top-bar" data-tauri-drag-region>
          <button
            className="brand"
            onClick={() => go("home")}
            aria-label="AniRecall home"
            disabled={!!busy}
          >
            <img width="30" height="30" src="/brand/mark.svg" alt="" />
            <span>AniRecall</span>
          </button>
          {navigation(false)}
          {desktopApp() && (
            <div className="caption-drag" data-tauri-drag-region />
          )}
          <label className="theme-menu">
            <span>Theme</span>
            <select
              aria-label="Theme"
              value={theme}
              disabled={!!busy}
              onChange={(event) => {
                const theme = event.target.value as MangaTheme;
                void task("", () => update({ ...state.current, theme }));
              }}
            >
              {Object.entries(mangaThemes).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {desktopApp() && (
            <>
              <div
                className="window-controls"
                role="group"
                aria-label="Window controls"
              >
                <button
                  className="window-control"
                  type="button"
                  title="Minimize window"
                  aria-label="Minimize window"
                  onClick={() => void getCurrentWindow().minimize()}
                >
                  <Minus size={16} />
                </button>
                <button
                  className="window-control window-close"
                  type="button"
                  title="Close AniRecall"
                  aria-label="Close AniRecall"
                  onClick={() => void getCurrentWindow().close()}
                >
                  <X size={17} />
                </button>
              </div>
            </>
          )}
        </header>
        {starting && (
          <section className="startup" aria-label="Starting AniRecall">
            <div className="startup-card">
              <img src="/brand/mark.svg" width="36" height="36" alt="" />
              <h1>AniRecall</h1>
              <p role="status">
                {count
                  ? "Refreshing your library · " + count + " loaded"
                  : "Opening your library…"}
              </p>
              <div
                className="startup-progress"
                role="progressbar"
                aria-label="Loading library"
              >
                <span />
              </div>
            </div>
          </section>
        )}
        <main hidden={starting} ref={contentArea} data-page={page}>
          <header>
            <h1>
              {manga && page === "season" ? "Release Explorer" : heading[1]}
            </h1>
            <div className="header-tools" hidden={page === "settings"}>
              {(modes.includes(page) ||
                page === "ratings" ||
                page === "sync" ||
                page === "stats") && (
                <select
                  className="library-switch"
                  aria-label="Library type"
                  value={kind}
                  disabled={!!busy}
                  onChange={(event) =>
                    selectMediaKind(event.target.value as MediaKind, page)
                  }
                >
                  <option value="ANIME">Anime</option>
                  <option value="MANGA">Manga</option>
                </select>
              )}
              {showReviewHistory && !inlineReviewBar && previousButton}
              {showReviewHistory && (
                <button
                  disabled={!previous || !!busy}
                  onClick={() => setHistoryOpen(true)}
                >
                  Review history
                </button>
              )}
              {refreshButton}
            </div>
          </header>
          <div aria-live="polite">
            {busy && busy !== "Saving review" && (
              <p className="message">
                <RefreshCw className="spin" size={16} />
                {busy}
                {busy === "AniList"
                  ? " · " + count + " " + "entries imported"
                  : ""}
              </p>
            )}
            {notice && !inlineReviewBar && (
              <motion.p
                initial={animate ? { opacity: 0, y: -5 } : false}
                animate={{ opacity: 1, y: 0 }}
                className="message success"
              >
                {notice}
              </motion.p>
            )}
          </div>
          {err && (
            <p className="message error" role="alert">
              {err}
            </p>
          )}
          {page === "home" && (
            <>
              <section className="hero">
                <div className="hero-art" aria-hidden="true">
                  <img
                    className="hero-print"
                    src="/brand/kanbara.jpg"
                    alt=""
                    decoding="async"
                  />
                  <img
                    className="hero-character"
                    src="/brand/reader.png"
                    alt=""
                    decoding="async"
                  />
                </div>
                <div className="hero-copy">
                  <h2>
                    Find the {mediaNoun}
                    <br />
                    you remember.
                  </h2>
                  <p>
                    {manga
                      ? "Recover series, spin-offs and stories missing from your reading list."
                      : "Recover seasons, films and stories missing from your list."}
                  </p>
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={!canDiscover || !!busy}
                      onClick={() => pickPage("franchise")}
                    >
                      <Layers size={18} />
                      {"Recover franchises"}
                      <ChevronRight size={16} />
                    </button>
                    <button
                      disabled={!canDiscover || !!busy}
                      onClick={() => pickPage("smart")}
                    >
                      <Compass size={17} />
                      {"Discover " + mediaNoun}
                    </button>
                  </div>
                </div>
              </section>
              {!ready && (
                <section className="panel onboarding">
                  <h2>{"Your list comes first"}</h2>
                  <p>
                    {"Import or sign in to your library to unlock discovery."}
                  </p>
                  {!busy && refreshButton}
                </section>
              )}
              <div className="metrics">
                {summary.map(([s, n]) => (
                  <div className="panel" key={s}>
                    <small>{s}</small>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
              {snapshot && (
                <section className="panel">
                  <h2>{"Last complete import"}</h2>
                  <p>{new Date(snapshot.at).toLocaleString("en-GB")}</p>
                  <div className="chips">
                    {statuses.map((s) => (
                      <span key={s}>
                        {statusLabel(s)} ·{" "}
                        {entries.filter((e) => e.status === s).length}
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          {modes.includes(page) && !canDiscover && (
            <section className="panel">
              <h2>{"Your list is not ready"}</h2>
              <p>Connect or import a library before reviewing titles.</p>
              {refreshButton}
            </section>
          )}
          {canDiscover && modes.includes(page) && (
            <details className="discovery-filters">
              <summary>
                <SlidersHorizontal size={14} aria-hidden="true" /> Discovery
                filters
                {hiddenFormats.length > 0
                  ? ` · ${hiddenFormats.length} formats hidden`
                  : ""}
                {releaseYear ? ` · ${releaseYear}` : ""}
                {releaseSeason ? ` · ${seasonLabels[releaseSeason]}` : ""}
                {genrePriorities?.length ? ` · ${genrePriorities.length} priority genres` : ""}
              </summary>
              <div className="release-options">
                <label>
                  Release year
                  <select
                    aria-label="Release year"
                    value={releaseYear ?? ""}
                    disabled={!!busy}
                    onChange={(event) =>
                      void changeRelease(
                        event.target.value
                          ? Number(event.target.value)
                          : undefined,
                        releaseSeason,
                      )
                    }
                  >
                    <option value="">Any year</option>
                    {releaseYears.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </label>
                {!manga && (
                  <label>
                    Release season
                    <select
                      aria-label="Release season"
                      value={releaseSeason ?? ""}
                      disabled={!!busy}
                      onChange={(event) =>
                        void changeRelease(
                          releaseYear,
                          event.target.value || undefined,
                        )
                      }
                    >
                      <option value="">Any season</option>
                      {Object.entries(seasonLabels).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <fieldset className="format-options genre-priorities" disabled={!!busy}>
                <legend>Genre priority</legend>
                <p>Choose genres in order of preference. Other genres still appear.</p>
                {["Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror",
                  "Mahou Shoujo", "Mecha", "Music", "Mystery", "Psychological", "Romance",
                  "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller"].map((genre) => {
                  const priorities = genrePriorities ?? [];
                  const position = priorities.indexOf(genre);
                  return (
                    <label key={genre} className="check">
                      <input type="checkbox" checked={position >= 0} aria-label={genre}
                        onChange={({ target }) => void changeGenrePriorities(
                          target.checked ? [...priorities, genre] : priorities.filter((item) => item !== genre),
                        )}
                      />
                      {genre}{position >= 0 && <span aria-label={`Priority ${position + 1}`}>{position + 1}</span>}
                    </label>
                  );
                })}
                {!!genrePriorities?.length && <button type="button" onClick={() => void changeGenrePriorities([])}>Clear priorities</button>}
              </fieldset>
              <fieldset className="format-options" disabled={!!busy}>
                <legend>
                  {manga ? "Manga formats to show" : "Anime formats to show"}
                </legend>
                {formatKeys.map((key) => (
                  <label key={key} className="check">
                    <input
                      type="checkbox"
                      checked={!hiddenFormats.includes(key)}
                      onChange={(event) =>
                        void changeFormats(
                          event.target.checked
                            ? hiddenFormats.filter((format) => format !== key)
                            : [...hiddenFormats, key],
                        )
                      }
                    />
                    {discoveryFormats[key]}
                  </label>
                ))}
              </fieldset>
              <div className="filter-options">
                {!manga && (
                  <label className="check recap-option">
                    <input
                      type="checkbox"
                      checked={hideRecaps}
                      disabled={!!busy}
                      onChange={(event) =>
                        void changeFormats(hiddenFormats, event.target.checked)
                      }
                    />
                    Hide recaps
                  </label>
                )}
                {!manga &&
                  listButton("TV only", () => void changeFormats(tvOnly))}
                {listButton(
                  "Show all formats",
                  () => void changeFormats(allFormats),
                )}
              </div>
            </details>
          )}
          {canDiscover && modes.includes(page) && (
            <>
              {page === "lookup" && (
                <>
                  <form
                    className="panel actions"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void searchCatalog(lookupText, 1);
                    }}
                  >
                    <label>
                      Anime title, provider URL, or ID
                      <input
                        type="search"
                        required
                        value={lookupText}
                        onChange={(event) => setLookupText(event.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={!!busy || !lookupText.trim()}
                    >
                      Search
                    </button>
                  </form>
                  {lookupResults && (
                    <section className="panel">
                      <h2>Results for {lookupResults.query}</h2>
                      {lookupResults.items.length === 0 && (
                        <p>No results on AniList for this search.</p>
                      )}
                      {lookupResults.items.map((media) => {
                        const restriction = lookupRestriction(media);
                        return (
                          <div className="row" key={media.id}>
                            <div>
                              <strong>{title(media)}</strong>
                              <div className="muted">
                                {media.format ?? "Unknown format"} ·{" "}
                                {media.seasonYear ??
                                  media.startDate?.year ??
                                  "Unknown year"}{" "}
                                · ID {media.id}
                              </div>
                            </div>
                            {restriction ? (
                              <span>{restriction}</span>
                            ) : (
                              listButton("Review title", () =>
                                setLookupSelection(media.id),
                              )
                            )}
                          </div>
                        );
                      })}
                      <div className="actions">
                        {lookupResults.page > 1 &&
                          listButton(
                            "Previous results",
                            () =>
                              void searchCatalog(
                                lookupResults.query,
                                lookupResults.page - 1,
                              ),
                          )}
                        {lookupResults.next &&
                          listButton(
                            "More results",
                            () =>
                              void searchCatalog(
                                lookupResults.query,
                                lookupResults.page + 1,
                              ),
                          )}
                      </div>
                    </section>
                  )}
                  {rewound?.mode === "lookup" && feature(rewound.media)}
                  {!rewound &&
                    lookupResults?.items
                      .filter(
                        (media) =>
                          media.id === lookupSelection &&
                          !lookupRestriction(media),
                      )
                      .map(feature)}
                </>
              )}
              {(page === "season" || page === "grid") && (
                <form
                  className="panel actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchCatalog(true);
                  }}
                >
                  <label>
                    {"Genre"}
                    <select
                      value={genre}
                      onChange={(e) => setGenre(e.target.value)}
                    >
                      <option value="">—</option>
                      {[...new Set(entries.flatMap((m) => m.media.genres))]
                        .sort()
                        .map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    {"Format"}
                    <select
                      value={format}
                      onChange={(e) => setFormat(e.target.value)}
                    >
                      <option value="">—</option>
                      {formatKeys
                        .filter((entry) => entry !== "OTHER")
                        .map((entry) => (
                          <option key={entry} value={entry}>
                            {discoveryFormats[entry]}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!manga && (
                    <label>
                      {"Studio"}
                      <input
                        value={studio}
                        onChange={(e) => setStudio(e.target.value)}
                      />
                    </label>
                  )}
                  <label>
                    {"Sort"}
                    <select
                      value={popular ? "pop" : "date"}
                      onChange={(e) => setPopular(e.target.value === "pop")}
                    >
                      <option value="pop">{"Popularity"}</option>
                      <option value="date">{"Most recent"}</option>
                    </select>
                  </label>
                  <button className="primary" disabled={!!busy}>
                    {"Search"}
                  </button>
                </form>
              )}
              {page === "speed" && (
                <section className="panel">
                  {!session ? (
                    <>
                      <h2>{"Session setup"}</h2>
                      {latest?.ended && (
                        <p>
                          {"Last session finished"} ·{" "}
                          {
                            reviews.filter(
                              (r) =>
                                r.session === latest.id &&
                                r.decision !== "skip",
                            ).length
                          }{" "}
                          {"reviewed"}
                        </p>
                      )}
                      <div className="actions">
                        {[25, 50, 100].map((n) => (
                          <button
                            key={n}
                            aria-pressed={n === goal}
                            onClick={() => setGoal(n)}
                          >
                            {n}
                          </button>
                        ))}
                        <label>
                          {"Goal"}
                          <input
                            type="number"
                            min="1"
                            max="1000"
                            value={goal || ""}
                            onChange={(e) => setGoal(Number(e.target.value))}
                          />
                        </label>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={timed}
                            onChange={(e) => setTimed(e.target.checked)}
                          />
                          {"Timer"}
                        </label>
                        <button
                          disabled={
                            !!busy ||
                            goal < 1 ||
                            goal > 1000 ||
                            !Number.isInteger(goal)
                          }
                          className="primary"
                          onClick={startSession}
                        >
                          {"Start"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="actions">
                      <strong>
                        {sessionCount} / {session.goal}
                      </strong>
                      {session.timed && (
                        <span className="inline">
                          <Clock3 size={16} />
                          {Math.max(
                            0,
                            Math.floor((clock - session.id) / 1000),
                          )}{" "}
                          s
                        </span>
                      )}
                      {listButton(
                        "End session",
                        () =>
                          void task("Saving", () =>
                            update({
                              ...state.current,
                              sessions: state.current.sessions.map((s) =>
                                s.id === session.id
                                  ? { ...s, ended: Date.now() }
                                  : s,
                              ),
                            }),
                          ),
                      )}
                    </div>
                  )}
                </section>
              )}
              {page === "grid" && (
                <label className="inline">
                  {"Covers per page"}
                  <select
                    value={size}
                    onChange={(e) => {
                      setSize(Number(e.target.value));
                      setGridPage(0);
                      setSelected([]);
                    }}
                  >
                    {[20, 25, 30].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              )}
              {["grid", "franchise", "season"].includes(page) && mass}
              {page === "franchise" &&
                (() => {
                  const groups = groupFranchises(filtered);
                  return groups.length ? (
                    <div className="groups">
                      {groups.map((list) => {
                        const id = list[0].links[0].entry.mediaId;
                        return (
                          <section key={id} className="panel">
                            <h2>{title(list[0].links[0].entry.media)}</h2>
                            <div className="tiles">
                              {[
                                ...[
                                  ...new Map(
                                    list
                                      .flatMap((c) => c.links)
                                      .map((l) => [
                                        l.entry.mediaId,
                                        l.entry.media,
                                      ]),
                                  ).values(),
                                ].map((m) => ({ m, old: true, kind: "" })),
                                ...list.map((c) => ({
                                  m: c.media,
                                  old: false,
                                  kind: c.links.find(
                                    (l) => l.entry.mediaId === id,
                                  )?.kind,
                                })),
                              ]
                                .sort((a, b) => date(a.m) - date(b.m))
                                .map(({ m, old, kind }) => (
                                  <div key={m.id}>
                                    {poster(m, old)}
                                    {kind && (
                                      <small>
                                        {relationName[kind] ?? kind}
                                      </small>
                                    )}
                                  </div>
                                ))}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  ) : (
                    <p>{"No direct relations left to review."}</p>
                  );
                })()}
              {(page === "grid" || page === "season") && (
                <>
                  {page === "season" && (
                    <p className="muted">
                      {
                        catalog.filter(
                          (m) => local.reviews[m.id] || snapshot?.entries[m.id],
                        ).length
                      }{" "}
                      / {catalog.length}{" "}
                      {"loaded titles already listed or reviewed"}
                    </p>
                  )}
                  <div className="tiles">
                    {gridItems.map((c) => poster(c.media))}
                  </div>
                  <div className="actions">
                    <button
                      disabled={!gridIndex || !!busy}
                      onClick={() => {
                        setGridPage(gridIndex - 1);
                        setSelected([]);
                      }}
                    >
                      Previous page
                    </button>
                    <span>
                      {gridIndex + 1} /{" "}
                      {Math.max(1, Math.ceil(filtered.length / pageSize))}
                    </span>
                    <button
                      disabled={
                        (gridIndex + 1) * pageSize >= filtered.length || !!busy
                      }
                      onClick={() => {
                        setGridPage(gridIndex + 1);
                        setSelected([]);
                      }}
                    >
                      Next page
                    </button>
                  </div>
                </>
              )}
              {["smart", "taste", "memory", "speed", "deep"].includes(page) &&
                (page !== "speed" || session) &&
                (card ? (
                  feature(card)
                ) : (
                  <p className="message">
                    {tastePending
                      ? "Comparing with your library…"
                      : busy || prefetching
                        ? "Checking for eligible titles…"
                        : hiddenFormats.length === formatKeys.length
                          ? "All formats are hidden. Enable a format to continue."
                          : checkedPages
                            ? more
                              ? `No eligible titles in the last ${checkedPages} ${checkedPages === 1 ? "page" : "pages"}. Keep browsing or search AniList for a specific title.`
                              : "Reached the end of these catalogue results. Search AniList for a specific title."
                            : "No eligible titles loaded yet."}
                  </p>
                ))}
              <div className="actions discovery-footer">
                {(page === "smart" || page === "taste") &&
                  listButton(
                    "Find recommendations",
                    () => void fetchRecommendations(),
                  )}
                {[
                  "smart",
                  "taste",
                  "grid",
                  "memory",
                  "speed",
                  "deep",
                  "season",
                ].includes(page) &&
                  more &&
                  (page !== "season" || number > 1) && (
                    <button
                      disabled={!!busy || prefetching}
                      onClick={() => void fetchCatalog()}
                    >
                      Find more titles
                    </button>
                  )}
                {autoBrowseModes.includes(page) &&
                  !current &&
                  !busy &&
                  listButton("Search AniList", () => go("lookup"))}
              </div>
            </>
          )}
          {page === "ratings" && (
            <section className="panel rating-review">
              <p>
                Rate {manga ? "manga" : "anime"} already in your library. All
                list statuses are included.
              </p>
              {!canRate && (
                <p>Refresh or connect your library to start rating.</p>
              )}
              {canRate && ratingTitle && (
                <div className="rating-card">
                  <div className="rating-art">
                    {ratingTitle.media.coverImage?.large && (
                      <img alt="" src={ratingTitle.media.coverImage.large} />
                    )}
                  </div>
                  <div>
                    <p className="metadata">
                      {statusLabel(ratingTitle.status)} · {ratingTitle.progress}{" "}
                      {manga ? "chapters logged" : "episodes logged"}
                    </p>
                    <h2>{reviewTitleVariants(ratingTitle.media).primary}</h2>
                    <div
                      className="actions rating-scores"
                      role="group"
                      aria-label="Score out of 10"
                    >
                      {Array.from({ length: 10 }, (_, i) => i + 1).map(
                        (score) => (
                          <button
                            key={score}
                            disabled={!!busy}
                            onClick={() => recordRating(score)}
                            aria-label={score + " out of 10"}
                          >
                            {score}
                          </button>
                        ),
                      )}
                    </div>
                    <div className="actions">
                      <button
                        disabled={
                          !!busy || !ratings.length || ratings.at(-1)?.applied
                        }
                        onClick={previousRating}
                      >
                        Previous title
                      </button>
                      <button
                        disabled={!!busy}
                        onClick={() => recordRating(null)}
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {canRate && !ratingTitle && (
                <p>
                  All available unrated titles have been reviewed or skipped.
                </p>
              )}
              {canRate &&
                !ratingTitle &&
                ratings.length > 0 &&
                !ratings.at(-1)?.applied && (
                  <button disabled={!!busy} onClick={previousRating}>
                    Previous title
                  </button>
                )}
              <div className="actions">
                {ratings.some((rating) => rating.score === null) && (
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      void task("Restoring skipped titles", async () => {
                        const current = state.current;
                        await update({
                          ...current,
                          [ratingKey]: current[ratingKey]?.filter(
                            (item) => item.score !== null,
                          ),
                        });
                      })
                    }
                  >
                    Review skipped titles again
                  </button>
                )}
                <button
                  disabled={
                    !!busy || !canRate || !token || !pendingRatings.length
                  }
                  onClick={() => setRatingConfirm(true)}
                >
                  Review rating sync ({pendingRatings.length})
                </button>
              </div>
              {!!pendingRatings.length && !token && (
                <p>
                  {isMobile
                    ? "Scores are saved locally on Android."
                    : "Connect your account to sync your saved scores."}
                </p>
              )}
            </section>
          )}
          {ratingConfirm && (
            <Modal onClose={() => setRatingConfirm(false)}>
              <h2>Sync ratings to {providerName}?</h2>
              <p>Only scores on still-unrated entries are updated.</p>
              <ul className="details-content">
                {pendingRatings.map((rating) => (
                  <li key={rating.mediaId}>
                    {ratingSnapshot?.entries[rating.mediaId]
                      ? title(ratingSnapshot.entries[rating.mediaId].media)
                      : "Title " + rating.mediaId}{" "}
                    · {rating.score}/10
                  </li>
                ))}
              </ul>
              <button className="primary" onClick={() => void syncRatings()}>
                Confirm rating sync
              </button>
            </Modal>
          )}
          {page === "sync" && (
            <>
              <section className="panel">
                <h2>{"Preview"}</h2>
                <p>
                  Every title is checked on {providerName} before it is added.
                </p>
                {!token && (
                  <p>{"Connect your account in Accounts to synchronize."}</p>
                )}
                {queue.map((r) => (
                  <div className="row" key={r.media.id}>
                    <strong>{title(r.media)}</strong>
                    <span>
                      {r.decision === "watched"
                        ? statusName.COMPLETED
                        : r.status
                          ? statusLabel(r.status)
                          : ""}{" "}
                      ·{" "}
                      {r.decision === "watched"
                        ? ep(
                            (manga ? r.media.chapters : r.media.episodes) ??
                              null,
                          )
                        : r.progress}{" "}
                      {progressUnit}
                    </span>
                  </div>
                ))}
                <button
                  className="primary"
                  disabled={!token || !ready || !queue.length || !!busy}
                  onClick={() => setConfirm("sync")}
                >
                  {"Review confirmation"}
                </button>
              </section>
              <section className="panel">
                <h2>{"Sync log"}</h2>
                {[...local.audit].reverse().map((a) => (
                  <div className="row" key={a.entryId}>
                    <span>
                      {local.reviews[a.mediaId]
                        ? title(local.reviews[a.mediaId].media)
                        : a.mediaId}{" "}
                      · {new Date(a.at).toLocaleString()}
                    </span>
                    {a.undone ? (
                      "Removed"
                    ) : (
                      <button
                        disabled={!ready || !token || !!busy}
                        onClick={() => setConfirm(a.entryId)}
                      >
                        {"Undo addition"}
                      </button>
                    )}
                  </div>
                ))}
              </section>
            </>
          )}
          {page === "achieve" && (
            <>
              <section className="panel">
                <h2>
                  {local.xp
                    ? "Level " +
                      (1 + Math.floor(reviewed / 10)) +
                      " · " +
                      reviewed * 10 +
                      " XP"
                    : "XP disabled"}
                </h2>
                <p>Every review counts toward your progress.</p>
              </section>
              {local.daily && (
                <section className="panel">
                  <h2>Daily challenge</h2>
                  <p>
                    Review five {mediaNoun} titles today. Any answer counts.
                  </p>
                  <progress max="5" value={Math.min(5, dailyCount)} />{" "}
                  {Math.min(5, dailyCount)} / 5
                </section>
              )}
              <div className="metrics">
                {achievements.map(([n, name, rarity]) => (
                  <div className="panel" key={n}>
                    <Trophy />
                    <h3>{name}</h3>
                    <p>
                      {rarity} · {Math.min(n, reviewed)} / {n}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
          {page === "stats" && (
            <>
              <div className="metrics">
                {summary.map(([s, n]) => (
                  <div className="panel" key={s}>
                    <small>{s}</small>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
              <div className="columns">
                {[
                  [
                    "Genres on list",
                    top(entries.flatMap((e) => e.media.genres)),
                  ],
                  [
                    "Years on list",
                    top(entries.map((e) => e.media.seasonYear)),
                  ],
                  [
                    "Reviews by day",
                    top(
                      reviews
                        .filter((r) => r.decision !== "skip")
                        .map((r) => new Date(r.at).toLocaleDateString()),
                    ),
                  ],
                  [
                    "Seasons on list",
                    top(
                      entries.map((e) =>
                        e.media.season && e.media.seasonYear
                          ? e.media.season + " " + e.media.seasonYear
                          : null,
                      ),
                    ),
                  ],
                ].map(([label, data]) => (
                  <section className="panel" key={String(label)}>
                    <h2>{String(label)}</h2>
                    {(data as [string, number][]).map(([key, n]) => (
                      <div className="row" key={key}>
                        <span>{key}</span>
                        <meter
                          min="0"
                          max={Math.max(
                            1,
                            ...(data as [string, number][]).map(
                              ([, count]) => count,
                            ),
                          )}
                          value={n}
                        />
                        <b>{n}</b>
                      </div>
                    ))}
                  </section>
                ))}
              </div>
              <section className="panel">
                <h2>Franchise coverage</h2>
                <p>
                  {existingLinks} / {directLinks.size} released {mediaNoun}{" "}
                  directly related to your library are already in your list.
                </p>
              </section>
              <section className="panel">
                <h2>{"Speed sessions"}</h2>
                <p>
                  Personal record · {Math.max(0, ...records)} reviewed in one
                  session
                </p>
                {[...local.sessions].reverse().map((s) => (
                  <div className="row" key={s.id}>
                    {new Date(s.id).toLocaleString()}
                    <span>
                      {
                        reviews.filter(
                          (r) => r.session === s.id && r.decision !== "skip",
                        ).length
                      }{" "}
                      / {s.goal} · {s.ended ? "Finished" : "Active"}
                    </span>
                  </div>
                ))}
              </section>
            </>
          )}
          {page === "accounts" && (
            <div className="account-page">
              {account && (
                <section className="panel current-account">
                  <h2>{account.name}</h2>
                  <p>
                    {providerName} · {token ? "Sync enabled" : "Public import"}
                  </p>
                  {listButton("Sign out", () => void disconnect())}
                </section>
              )}
              <div className="columns">
                <section className="panel account-card">
                  <h2>AniList</h2>
                  <p>
                    Import a public profile, or connect your account to include
                    private titles and sync on desktop.
                  </p>
                  <form
                    className="actions"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void connectPublic();
                    }}
                  >
                    <label>
                      Public username
                      <input
                        value={publicName}
                        onChange={(e) => setPublicName(e.target.value)}
                        required
                        maxLength={60}
                      />
                    </label>
                    <button disabled={!!busy || !publicName.trim()}>
                      Import public list
                    </button>
                  </form>
                  {desktopApp() && (
                    <details className="account-setup">
                      <summary>Sign in to AniList</summary>
                      <p>
                        Create your own client in{" "}
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            void task("Opening AniList", () =>
                              openUrl("https://anilist.co/settings/developer"),
                            )
                          }
                        >
                          AniList developer settings
                        </button>
                        . Set its redirect URL to{" "}
                        <code>https://anilist.co/api/v2/oauth/pin</code>.
                      </p>
                      <div className="actions">
                        <label>
                          Client ID
                          <input
                            inputMode="numeric"
                            value={client}
                            onChange={(e) => setClient(e.target.value)}
                          />
                        </label>
                        <button
                          disabled={!!busy || !/^\d+$/.test(client)}
                          onClick={() =>
                            void task("Opening AniList", () =>
                              openUrl(
                                "https://anilist.co/api/v2/oauth/authorize?client_id=" +
                                  client +
                                  "&response_type=token",
                              ),
                            )
                          }
                        >
                          Authorize in browser
                        </button>
                      </div>
                      <form
                        className="actions"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void connect();
                        }}
                      >
                        <label>
                          Access token
                          <input
                            type="password"
                            autoComplete="off"
                            value={secret}
                            onChange={(e) => setSecret(e.target.value)}
                            required
                          />
                        </label>
                        <button
                          className="primary"
                          disabled={!!busy || !secret.trim()}
                        >
                          Connect AniList
                        </button>
                      </form>
                    </details>
                  )}
                </section>
                <section className="panel account-card">
                  <h2>MyAnimeList</h2>
                  <p>
                    Sign in with your own MyAnimeList application to import the
                    full list and sync confirmed changes on desktop.
                  </p>
                  {desktopApp() ? (
                    <details className="account-setup">
                      <summary>Sign in to MyAnimeList</summary>
                      <p>
                        Register a public client under{" "}
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            void task("Opening MyAnimeList", () =>
                              openUrl("https://myanimelist.net/apiconfig"),
                            )
                          }
                        >
                          MyAnimeList API configuration
                        </button>{" "}
                        and set its redirect URL to{" "}
                        <code>http://localhost:42873/callback</code>.
                      </p>
                      <form
                        className="actions"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void connectMal();
                        }}
                      >
                        <label>
                          Client ID
                          <input
                            value={malClient}
                            onChange={(e) => setMalClient(e.target.value)}
                            required
                            autoComplete="off"
                          />
                        </label>
                        <button
                          className="primary"
                          disabled={!!busy || !malClient.trim()}
                        >
                          Connect MyAnimeList
                        </button>
                      </form>
                    </details>
                  ) : (
                    <p>Available in the Windows app.</p>
                  )}
                </section>
              </div>
              <section className="panel">
                <h2>Your data</h2>
                <p>
                  Credentials are stored in Windows Credential Manager. Reviews
                  and pending changes are stored separately for each account on
                  this device. Sync sends previewed changes to the selected
                  provider after confirmation.
                </p>
              </section>
            </div>
          )}
          {page === "settings" && (
            <>
              <section className="panel">
                <h2>Preferences</h2>
                <div className="settings-preferences">
                  <label>
                    Window size
                    <select
                      aria-label="Window size"
                      value={windowPreset}
                      disabled={!!busy}
                      onChange={(event) => {
                        const windowPreset = event.target.value as WindowPreset;
                        void task("", () =>
                          update({ ...state.current, windowPreset }),
                        );
                      }}
                    >
                      {Object.entries(windowPresets).map(([id, size]) => (
                        <option key={id} value={id}>
                          {size.label} · {size.width} × {size.height}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={local.motion}
                      onChange={(e) => {
                        const motion = e.target.checked;
                        void task("", () =>
                          update({ ...state.current, motion }),
                        );
                      }}
                    />
                    <span>
                      Animations <small>Use transitions between titles</small>
                    </span>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={local.xp}
                      onChange={(e) => {
                        const xp = e.target.checked;
                        void task("", () => update({ ...state.current, xp }));
                      }}
                    />
                    <span>
                      Review XP <small>Earn points as you review</small>
                    </span>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!local.daily}
                      onChange={(e) => {
                        const daily = e.target.checked;
                        void task("", () =>
                          update({ ...state.current, daily }),
                        );
                      }}
                    />
                    <span>
                      Daily challenge <small>Show a daily review goal</small>
                    </span>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!local.audio}
                      onChange={(e) => {
                        const audio = e.target.checked;
                        void task("", () =>
                          update({ ...state.current, audio }),
                        );
                      }}
                    />
                    <span>
                      Review sounds <small>Play feedback when you review</small>
                    </span>
                  </label>
                </div>
              </section>
              <section className="panel">
                <h2>{"Local data"}</h2>
                {listButton("Export reviews and log", exportLocal)}{" "}
                {listButton("Reset skipped and rejected titles", () =>
                  setConfirm("reset"),
                )}
              </section>
            </>
          )}
          {page === "settings" && (
            <section className="panel">
              <h2>Series blacklist</h2>
              {Object.keys(local.blacklist ?? {}).length === 0 && (
                <p>No series blacklisted.</p>
              )}
              {Object.values(local.blacklist ?? {}).map((item) => (
                <div className="row" key={item.media.id}>
                  <strong>{title(item.media)}</strong>
                  {listButton(
                    "Remove from blacklist",
                    () => void unblacklist(item.media.id),
                  )}
                </div>
              ))}
            </section>
          )}
          {blacklistTarget && (
            <Modal onClose={() => setBlacklistTarget(undefined)}>
              <h2>Blacklist this series?</h2>
              <p>
                Hide {title(blacklistTarget)} and related franchise entries from
                discovery. Your reviews and sync queue stay available.
              </p>
              <button
                className="primary"
                disabled={!!busy}
                onClick={() => void blacklistSeries(blacklistTarget)}
              >
                Blacklist series
              </button>
            </Modal>
          )}
          {rewound &&
            ["grid", "franchise", "season"].includes(page) &&
            rewound.mode === page &&
            feature(rewound.media)}
          {chooseMediaFor && (
            <Modal
              onClose={() => setChooseMediaFor(undefined)}
              className="library-dialog"
              labelledBy="library-dialog-title"
              hideCancel
            >
              <h2 id="library-dialog-title">Choose a library</h2>
              <p>{nav.find(([key]) => key === chooseMediaFor)?.[1]}</p>
              <div className="library-panels">
                <button type="button" className="library-panel"
                  onClick={() => selectMediaKind("ANIME", chooseMediaFor)}>
                  <span className="library-panel-art library-film" aria-hidden="true">
                    <img src="https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg" alt=""
                      onError={(event) => { event.currentTarget.hidden = true; }} />
                    <img src="https://s4.anilist.co/file/anilistcdn/media/anime/banner/171018-SpwPNAduszXl.jpg" alt=""
                      onError={(event) => { event.currentTarget.hidden = true; }} />
                  </span>
                  <span className="library-panel-label">Anime</span>
                </button>
                <button type="button" className="library-panel"
                  onClick={() => selectMediaKind("MANGA", chooseMediaFor)}>
                  <span className="library-panel-art library-print" aria-hidden="true">
                    <img src="/brand/library-manga.jpg" alt="" />
                  </span>
                  <span className="library-panel-label">Manga</span>
                </button>
              </div>
              <p className="library-art-credit">
                Manga art from <cite>Touristship Manga</cite>. Original work by Takashi Mizuno, Art by Hana Matsuoka. © Takashi Mizuno, Hana Matsuoka 2024.
              </p>
            </Modal>
          )}
          {showReviewHistory && historyOpen && (
            <Modal onClose={() => setHistoryOpen(false)}>
              <h2>Review history</h2>
              <p>
                Choose a title to undo it and the unsynced decisions made after
                it.
              </p>
              <div className="review-history">
                {history.map(({ index, media, count }, position) => (
                  <div className="row" key={index}>
                    <span>
                      <strong>{title(media)}</strong>
                      {count > 1 && <small> · {count} titles</small>}
                    </span>
                    <button disabled={!!busy} onClick={() => void undo(index)}>
                      Undo {position + 1} {position === 0 ? "step" : "steps"}
                    </button>
                  </div>
                ))}
              </div>
            </Modal>
          )}
          {detailsOpen && (
            <Modal onClose={() => setDetailsOpen(undefined)}>
              <h2>{title(detailsOpen)}</h2>
              <div
                className="details-content"
                tabIndex={0}
                aria-label="Title details"
              >
                <h3>Synopsis</h3>
                <div className="full-synopsis">
                  {cleanSynopsis(
                    detailMedia?.id === detailsOpen.id
                      ? detailMedia.description
                      : undefined,
                  ) ||
                    cleanSynopsis(detailsOpen.description) ||
                    "No synopsis is available for this title."}
                </div>
                {detailMedia?.id === detailsOpen.id ? (
                  <>
                    {!!detailMedia.synonyms?.length && (
                      <p>{detailMedia.synonyms.join(" · ")}</p>
                    )}
                    <div className="chips">
                      {detailMedia.tags
                        ?.filter(
                          (tag) => !tag.isMediaSpoiler && !tag.isGeneralSpoiler,
                        )
                        .slice(0, 8)
                        .map((tag) => (
                          <span key={tag.name}>{tag.name}</span>
                        ))}
                    </div>
                    <h3>Characters</h3>
                    {detailMedia.characters?.nodes.length ? (
                      <div className="character-portraits">
                        {detailMedia.characters.nodes.map(
                          (character, index) => {
                            const name =
                              character.name?.full ||
                              character.name?.native ||
                              "Unknown character";
                            const image =
                              character.image?.large || character.image?.medium;
                            return (
                              <figure key={index}>
                                {image ? (
                                  <img
                                    src={image}
                                    alt=""
                                    width={66}
                                    height={86}
                                    loading="lazy"
                                    decoding="async"
                                  />
                                ) : (
                                  <Film size={24} />
                                )}
                                <figcaption>{name}</figcaption>
                              </figure>
                            );
                          },
                        )}
                      </div>
                    ) : (
                      <p>No character portraits are available.</p>
                    )}
                  </>
                ) : (
                  <p>
                    {busy
                      ? "Loading characters and details…"
                      : "Details could not be loaded."}
                  </p>
                )}
              </div>
            </Modal>
          )}
          {confirm === "reset" && (
            <Modal onClose={() => setConfirm(undefined)}>
              <h2>Reset skipped and rejected titles?</h2>
              <p>
                Previously skipped or rejected titles can appear in discovery
                again.
              </p>
              <button
                disabled={!!busy}
                className="primary"
                onClick={() => void resetHistory()}
              >
                Clear these reviews
              </button>
            </Modal>
          )}
          {confirm !== undefined && confirm !== "reset" && (
            <Modal onClose={() => setConfirm(undefined)}>
              <h2>
                {confirm === "sync" ? "Confirm additions" : "Confirm removal"}
              </h2>
              <p>
                {confirm === "sync"
                  ? `Add the titles in this preview to ${providerName}?`
                  : "Remove this AniRecall-created entry if it is unchanged?"}
              </p>
              <button
                disabled={!!busy}
                className="primary"
                onClick={() =>
                  void (confirm === "sync" ? sync() : undoRemote(confirm))
                }
              >
                {"Confirm"}
              </button>
            </Modal>
          )}
        </main>
        {!starting && navigation(true)}
      </div>
    </MotionConfig>
  );
}
function cleanSynopsis(description?: string | null) {
  return description
    ?.split(/~!|\[spoiler\]/i)[0]
    .replace(/<br\s*\/?\s*>|<\/p>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/\([^)]*Source:[^)]*\)/gi, "")
    ?.trim();
}

function ReviewArtwork({
  src,
  className,
}: {
  src: string;
  className?: string;
}) {
  return (
    <img
      className={className}
      src={src}
      alt=""
      decoding="async"
      onError={(event) => {
        if (!event.currentTarget.src.endsWith("/brand/kanbara.jpg")) {
          event.currentTarget.src = "/brand/kanbara.jpg";
        }
      }}
    />
  );
}

function Backdrop({ banner, cover }: { banner?: string; cover?: string }) {
  const sources = [
    ...new Set(
      [banner, cover, "/brand/kanbara.jpg"].filter(
        (source): source is string => !!source,
      ),
    ),
  ];
  const [sourceIndex, setSourceIndex] = useState(0);
  const src = sources[sourceIndex] ?? sources.at(-1);
  return (
    <img
      className={"banner " + (src === banner ? "" : "banner-fallback")}
      src={src}
      alt=""
      decoding="async"
      onError={() =>
        setSourceIndex((index) => Math.min(index + 1, sources.length - 1))
      }
    />
  );
}

function reviewTitleVariants(media: Media) {
  const variants = [
    ...new Set(
      [media.title.english, media.title.romaji]
        .map((value) => value?.trim())
        .filter(
          (value): value is string =>
            !!value &&
            !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(
              value,
            ),
        ),
    ),
  ];
  const ordered = variants
    .map((value) => ({
      value,
      length: Array.from(value.replace(/\s/g, "")).length,
    }))
    .sort((a, b) => a.length - b.length);
  const primary = ordered[0]?.value ?? "Untitled anime";
  return { primary, alternate: variants.find((value) => value !== primary) };
}

function FittedTitle({ text }: { text: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const slot = frame.current;
    const label = heading.current;
    if (!slot || !label) return;
    let lastWidth = 0;
    let lastBudget = "";
    const fit = () => {
      const width = slot.clientWidth;
      const budget = getComputedStyle(slot).maxHeight;
      if (!width || (width === lastWidth && budget === lastBudget)) return;
      lastWidth = width;
      lastBudget = budget;
      label.style.removeProperty("font-size");
      if (label.scrollHeight <= slot.clientHeight + 1) return;
      let upper = parseFloat(getComputedStyle(label).fontSize);
      let lower = 1;
      for (let i = 0; i < 8; i++) {
        const size = (lower + upper) / 2;
        label.style.fontSize = size + "px";
        if (label.scrollHeight <= slot.clientHeight + 1) lower = size;
        else upper = size;
      }
      label.style.fontSize = Math.floor(lower * 10) / 10 + "px";
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(slot);
    return () => resize.disconnect();
  }, [text]);
  const length =
    text.length > 135
      ? "extra-long"
      : text.length > 76
        ? "long"
        : text.length > 48
          ? "medium"
          : "short";
  return (
    <div className="feature-title-slot" data-length={length} ref={frame}>
      <h2 ref={heading}>{text}</h2>
    </div>
  );
}

function Modal({
  children,
  onClose,
  className = "",
  labelledBy,
  hideCancel = false,
}: {
  children: React.ReactNode;
  onClose: () => void;
  className?: string;
  labelledBy?: string;
  hideCancel?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className={`panel ${className}`}
      ref={ref}
      onCancel={onClose}
      aria-labelledby={labelledBy}
      onClick={(event) => {
        if (!hideCancel || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}
    >
      {children}
      {!hideCancel && <button type="button" onClick={onClose}>
        Cancel
      </button>}
    </dialog>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

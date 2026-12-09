import { t, setLang, detectLang } from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, Check, Film, Ellipsis, Heart, RefreshCw } from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { currentMonitor, getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { searchTitles, airingSoon, aniListScoreFormat, aniListViewer, credentialGraph, setAniListCredential, switchLocal, browse, detail, fetchDiscoveryBatch, lookupAnime, importList, loadLocal, recommended, saveLocal, saveReviews } from "./api";
import { reviewWrite, syncAddition, syncRemoval } from "./sync";
import { addMal, importMal, lookupMal, malLogin, removeMal } from "./mal";
import { parseHistory } from "./history";
import { listToMalXml, listsToJson, parseListBackup } from "./listBackup";
import { mismatchesFor, missingFor, updateTitle, verifyAccount, writable, writeTitle, type Mismatch, type Missing } from "./linked";
import { importKitsu, importSimkl, kitsuUser, simklPin, simklUser, simklWait, toAniList } from "./providers";
import { setLinkedIds, sameAccount, type LinkedAccount, setTitlePreference, importOnly, blacklistedIds, candidates, continuity, prioritizeContinuity, reversibleReviews, rewindReviews, discoveryFormats, includesDiscoveryFormat, recapIds, released, type DiscoveryFormat, fresh, pending, accountKey, listed, type Account, type Snapshot, type MediaKind, type ReviewStep, rank, relationName, title, type Decision, mangaThemes, matchesRelease, preferredSeasons, mixTasteSeasons, prioritizeGenres, windowPresets, windowPresetSize, type Local, type LogEntry, type Media, type Status } from "./core";
import { useTaste } from "./useTaste";
import { applyRating, needsRating, undoRating } from "./ratings";
import { donationUrl, desktopApp, autoBrowseModes, nav, Page, modes, reviewActions, seasonLabels, statusName, mangaFormats, animeFormats, allFormats, noRecaps, cleanSynopsis, ReviewArtwork, Backdrop, reviewTitleVariants, FittedTitle } from "./shared";

export function useAppState() {
  const [local, setLocal] = useState<Local>(fresh);
  setLang(local.language ?? detectLang());
  setTitlePreference(local.titleLanguage);
  setLinkedIds(
    (local.linked ?? []).flatMap((l) =>
      Object.keys(l.snapshots[local.mediaKind ?? "ANIME"]?.entries ?? {}).map(Number),
    ),
  );
  const kind = local.mediaKind ?? "ANIME";
  const manga = kind === "MANGA";
  const mediaNoun = manga ? "manga" : "anime";
  const progressUnit = manga ? "chapters" : "episodes";
  const statusLabel = (status: Status) =>
    t(manga
      ? ((
          {
            CURRENT: "Reading",
            PLANNING: "Plan to Read",
            REPEATING: "Rereading",
          } as Partial<Record<Status, string>>
        )[status] ?? statusName[status])
      : statusName[status]);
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
  const [kitsuName, setKitsuName] = useState("");
  const [matchPlan, setMatchPlan] = useState<{ account: Account; missing: Missing[]; mismatches: Mismatch[] }[]>();
  const [matchSelected, setMatchSelected] = useState<Set<string>>(new Set());
  const [historyMatches, setHistoryMatches] = useState<{ matches: { media: Media; episodes: number; name: string }[]; total: number; matched: number }>();
  const [historySelected, setHistorySelected] = useState<Set<number>>(new Set());
  const [simklClient, setSimklClient] = useState("");
  const [simklCode, setSimklCode] = useState("");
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
    if (state.current.linked?.length) await refreshLinked();
  }
  async function loadAccountSnapshot(
    active: Account,
    auth: boolean,
    kind: MediaKind = state.current.mediaKind ?? "ANIME",
  ) {
    const result =
      active.provider === "kitsu"
        ? (await importKitsu(active.id, kind, setCount)).snapshot
        : active.provider === "simkl"
        ? (await importSimkl(active.clientId ?? "", active.credential ?? "", active.id, setCount)).snapshot
        : active.provider === "mal"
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
    // Already have a main account: connect this one alongside it instead of replacing it.
    if (current.account && !sameAccount(current.account, active)) {
      const kind = current.mediaKind ?? "ANIME";
      const others = (current.linked ?? []).filter((l) => !sameAccount(l.account, active));
      await update({
        ...current,
        linked: [...others, { account: active, snapshots: { [kind]: snapshot } }],
      });
      setReady(true);
      setNotice(
        !writable(active)
          ? `Linked: ${active.name} (${providerLabel(active)}). ` + (active.provider === "kitsu" ? "Import only: changes are never written there." : "Read only until you sign in.")
          : `Linked: ${active.name} (${providerLabel(active)}). Synced changes now go to every linked account.`,
      );
      return;
    }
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
  function providerLabel(account: Account) {
    return ({ mal: "MyAnimeList", kitsu: "Kitsu", simkl: "Simkl", anilist: "AniList" } as const)[account.provider];
  }
  const logKey = (account: Account) => account.provider + ":" + account.id;
  /** Add writes to the sync log (newest first, last 300 kept). */
  async function logWrites(entries: LogEntry[]) {
    if (!entries.length) return;
    const current = state.current;
    await update({ ...current, syncLog: [...entries.reverse(), ...(current.syncLog ?? [])].slice(0, 300) });
  }
  function logEntry(account: Account, action: LogEntry["action"], media: Media, change: { status?: Status; progress?: number; score?: number }, error?: unknown): LogEntry {
    return {
      at: Date.now(), account: logKey(account), label: providerLabel(account) + " (" + account.name + ")", action,
      media, ...change, ok: error === undefined, ...(error === undefined ? {} : { error: String(error).replace(/^Error: /, "") }),
    };
  }
  /** All accounts (main first) with their list for the current kind. */
  function allAccounts(kind: MediaKind) {
    const main = state.current.account;
    return [
      ...(main && state.current.snapshot ? [{ account: main, snapshot: state.current.snapshot }] : []),
      ...(state.current.linked ?? []).flatMap((l) => (l.snapshots[kind] ? [{ account: l.account, snapshot: l.snapshots[kind]! }] : [])),
    ];
  }
  /** Remember each AniList account's score scale (public setting), so scores convert correctly. */
  async function loadScoreFormats() {
    const current = state.current;
    const fetchFormat = async (a: Account) =>
      a.provider === "anilist" ? { ...a, scoreFormat: (await aniListScoreFormat(a.id).catch(() => undefined)) ?? a.scoreFormat } : a;
    const account = current.account && (await fetchFormat(current.account));
    const linked = await Promise.all((current.linked ?? []).map(async (l) => ({ ...l, account: await fetchFormat(l.account) })));
    await update({ ...state.current, account, linked });
  }
  async function retryFailed() {
    await task("Retrying failed changes", async () => {
      const kind = state.current.mediaKind ?? "ANIME";
      const accounts = allAccounts(kind);
      const log = state.current.syncLog ?? [];
      const failed = log.filter((e) => !e.ok && !e.retried && (e.media.type ?? "ANIME") === kind);
      if (!failed.length) return;
      const done = new Set<LogEntry>();
      const results: LogEntry[] = [];
      const verified = new Set<string>();
      for (const [i, e] of failed.entries()) {
        const target = accounts.find((a) => logKey(a.account) === e.account);
        if (!target || !writable(target.account)) continue;
        setBusy(`Retrying ${i + 1} / ${failed.length}`);
        const change = { status: e.status, progress: e.progress, score: e.score };
        try {
          if (!verified.has(e.account)) {
            await verifyAccount(target.account, target.snapshot);
            verified.add(e.account);
          }
          if (e.action === "add") {
            await writeTitle(target.account, target.snapshot, e.media, e.status ?? "PLANNING", e.progress);
            if (e.score) await updateTitle(target.account, e.media, { score: e.score });
          } else await updateTitle(target.account, e.media, change);
          done.add(e);
          results.push(logEntry(target.account, e.action, e.media, change));
          const review = state.current.reviews[e.media.id];
          if (review && !review.synced && sameAccount(target.account, state.current.account))
            await update({ ...state.current, reviews: { ...state.current.reviews, [e.media.id]: { ...review, synced: true } } });
        } catch (error) {
          results.push(logEntry(target.account, e.action, e.media, change, error));
          done.add(e);
        }
      }
      await update({ ...state.current, syncLog: (state.current.syncLog ?? []).map((e) => (done.has(e) ? { ...e, retried: true } : e)) });
      await logWrites(results);
      const ok = results.filter((r) => r.ok).length;
      setNotice(`Retried ${results.length}: ${ok} worked` + (results.length - ok ? `, ${results.length - ok} failed again` : ""));
      await refresh(token);
    });
  }
  async function clearLog() {
    await update({ ...state.current, syncLog: [] });
  }
  async function setCopyScores(on: boolean) {
    await update({ ...state.current, copyScores: on });
  }
  /** Re-import every linked account for the current library kind. Failures don't stop the others. */
  async function refreshLinked() {
    const kind = state.current.mediaKind ?? "ANIME";
    const failed: string[] = [];
    for (const link of state.current.linked ?? []) {
      if (kind === "MANGA" && link.account.provider === "simkl") continue;
      try {
        setBusy("Refreshing " + providerLabel(link.account));
        const snapshot = await loadAccountSnapshot(link.account, writable(link.account), kind);
        const current = state.current;
        await update({
          ...current,
          linked: (current.linked ?? []).map((l) =>
            sameAccount(l.account, link.account) ? { ...l, snapshots: { ...l.snapshots, [kind]: snapshot } } : l,
          ),
        });
      } catch {
        failed.push(providerLabel(link.account));
      }
    }
    if (failed.length) setNotice("Couldn't refresh: " + failed.join(", "));
  }
  async function setLinkSync(target: Account, on: boolean) {
    const current = state.current;
    await update({
      ...current,
      linked: (current.linked ?? []).map((l) => (sameAccount(l.account, target) ? { ...l, sync: on } : l)),
    });
  }
  async function unlinkAccount(target: Account) {
    await task("Removing linked account", async () => {
      const current = state.current;
      const link = current.linked?.find((l) => sameAccount(l.account, target));
      if (!link) return;
      if (link.account.credential)
        await invoke("store_token", { key: link.account.credential, token: null }).catch(() => undefined);
      await update({ ...current, linked: (current.linked ?? []).filter((l) => !sameAccount(l.account, target)) });
    });
  }
  /** Swap a linked account with the main one (the main one becomes linked). */
  async function makeMain(target: Account) {
    await task("Switching main account", async () => {
      const current = state.current;
      const link = current.linked?.find((l) => sameAccount(l.account, target));
      if (!link || !current.account || !current.snapshot) return;
      const kind = current.mediaKind ?? "ANIME";
      const oldMain: LinkedAccount = { account: current.account, snapshots: { [kind]: current.snapshot } };
      const rest = (current.linked ?? []).filter((l) => !sameAccount(l.account, target));
      const next = await switchLocal(
        accountKey(current.account, kind),
        accountKey(target, kind),
        current,
        target,
      );
      const hasToken =
        !!target.credential && isTauri() && (await invoke<boolean>("has_token", { key: target.credential }).catch(() => false));
      await update({
        ...next,
        snapshot: link.snapshots[kind] ?? next.snapshot,
        mediaKind: kind,
        linked: [...rest, oldMain],
      });
      setAniListCredential(target.provider === "anilist" && hasToken ? target.credential : undefined);
      setToken(hasToken && !importOnly(target.provider));
      await refresh(hasToken && !importOnly(target.provider));
    });
  }
  async function findMismatches() {
    await task("Comparing your lists", () => compareLists([]));
  }
  async function compareLists(extra: { name: string; snapshot: Snapshot }[]) {
    {
      const kind = state.current.mediaKind ?? "ANIME";
      await refreshLinked();
      await loadScoreFormats();
      const main = state.current.account;
      const mainSnap = state.current.snapshot;
      if (!main || !mainSnap) return;
      const sources = [
        { name: providerLabel(main), snapshot: mainSnap },
        ...(state.current.linked ?? []).flatMap((l) =>
          l.snapshots[kind] ? [{ name: providerLabel(l.account), snapshot: l.snapshots[kind]! }] : [],
        ),
        ...extra,
      ];
      const targets = [
        { account: main, snapshot: mainSnap },
        ...(state.current.linked ?? []).flatMap((l) => (l.snapshots[kind] ? [{ account: l.account, snapshot: l.snapshots[kind]! }] : [])),
      ].filter((t) => writable(t.account) && !(kind === "MANGA" && t.account.provider === "simkl"));
      const result = targets.map((t) => ({
        account: t.account,
        missing: missingFor(t.snapshot, sources, kind).filter(
          (m) => !(t.account.provider === "mal" && !m.media.idMal),
        ),
        mismatches: mismatchesFor(t, sources, kind),
      }));
      setMatchPlan(result);
      setMatchSelected(new Set(result.flatMap((r) => r.missing.map((m) => planKey(r.account, m.media.id)))));
    }
  }
  const planKey = (account: Account, id: number) => account.provider + ":" + account.id + ":" + id;
  const fixKey = (account: Account, m: Mismatch) => "fix:" + planKey(account, m.media.id) + ":" + m.from;
  /** What a mismatch row would change, given the "copy scores" setting. */
  const fixChange = (m: Mismatch) => ({
    ...(m.diff.status ? { status: m.status } : {}),
    ...(m.diff.progress ? { progress: m.progress } : {}),
    ...(m.diff.score && state.current.copyScores ? { score: m.score } : {}),
  });
  async function applyMatch() {
    const plan = matchPlan;
    if (!plan) return;
    await task("Matching your lists", async () => {
      const kind = state.current.mediaKind ?? "ANIME";
      let added = 0, skipped = 0;
      const failed: string[] = [];
      let changed = 0;
      const log: LogEntry[] = [];
      const scores = !!state.current.copyScores;
      for (const { account, missing, mismatches } of plan) {
        const chosen = missing.filter((m) => matchSelected.has(planKey(account, m.media.id)));
        const fixes = mismatches.filter((m) => matchSelected.has(fixKey(account, m)) && Object.keys(fixChange(m)).length);
        if (!chosen.length && !fixes.length) continue;
        const isMain = sameAccount(account, state.current.account);
        const snapshot = isMain
          ? state.current.snapshot
          : state.current.linked?.find((l) => sameAccount(l.account, account))?.snapshots[kind];
        if (!snapshot) continue;
        try {
          await verifyAccount(account, snapshot);
          const total = chosen.length + fixes.length;
          for (const [i, m] of chosen.entries()) {
            setBusy(`${providerLabel(account)}: ${i + 1} / ${total}`);
            const progress = m.status === "COMPLETED" ? (m.media.episodes ?? m.media.chapters ?? m.progress) || undefined : m.progress;
            const score = scores && m.score > 0 ? m.score : undefined;
            try {
              if (await writeTitle(account, snapshot, m.media, m.status, progress)) {
                added++;
                if (score) await updateTitle(account, m.media, { score });
                log.push(logEntry(account, "add", m.media, { status: m.status, progress, score }));
              } else skipped++;
            } catch (e) {
              log.push(logEntry(account, "add", m.media, { status: m.status, progress, score }, e));
            }
          }
          for (const [i, m] of fixes.entries()) {
            setBusy(`${providerLabel(account)}: ${chosen.length + i + 1} / ${total}`);
            const change = fixChange(m);
            try {
              await updateTitle(account, m.media, change);
              changed++;
              log.push(logEntry(account, "update", m.media, change));
            } catch (e) {
              log.push(logEntry(account, "update", m.media, change, e));
            }
          }
        } catch (e) {
          failed.push(providerLabel(account) + ": " + String(e).replace(/^Error: /, ""));
          // The account check failed before anything was sent: log every chosen title so it can be retried.
          const logged = new Set(log.filter((l) => l.account === logKey(account)).map((l) => l.media.id));
          for (const m of chosen) if (!logged.has(m.media.id)) log.push(logEntry(account, "add", m.media, { status: m.status, progress: m.progress, score: scores && m.score > 0 ? m.score : undefined }, e));
          for (const m of fixes) if (!logged.has(m.media.id)) log.push(logEntry(account, "update", m.media, fixChange(m), e));
        }
      }
      await logWrites(log);
      const errors = log.filter((l) => !l.ok).length;
      setMatchPlan(undefined);
      await refresh(token);
      await refreshLinked();
      setNotice(
        `Lists matched: ${added} added · ${changed} updated` + (skipped ? ` · ${skipped} already there or not found` : "") +
          (errors ? ` · ${errors} failed (see Sync log)` : "") + (failed.length ? ` · Failed: ${failed.join("; ")}` : ""),
      );
    });
  }
  async function connectKitsu() {
    await task("Importing Kitsu library", async () => {
      const name = kitsuName.trim();
      if (!name) return;
      const user = await kitsuUser(name);
      const kind = state.current.mediaKind ?? "ANIME";
      const { snapshot, unmatched } = await importKitsu(user.id, kind, setCount);
      await activateAccount({ provider: "kitsu", id: user.id, name: user.name }, snapshot, false);
      if (unmatched) setNotice((prev) => (prev ? prev + " · " : "") + `${unmatched} Kitsu ${unmatched === 1 ? "title" : "titles"} had no AniList match and ${unmatched === 1 ? "was" : "were"} left out.`);
    });
  }
  async function connectSimkl() {
    await task("Waiting for Simkl", async () => {
      const clientId = simklClient.trim();
      const pin = await simklPin(clientId);
      setSimklCode(pin.code);
      await openUrl(pin.url);
      const key = "simkl:" + crypto.randomUUID();
      await simklWait(clientId, pin, key);
      setSimklCode("");
      setBusy("Importing Simkl library");
      const user = await simklUser(clientId, key);
      const { snapshot, unmatched } = await importSimkl(clientId, key, user.id, setCount);
      await activateAccount({ provider: "simkl", id: user.id, name: user.name, credential: key, clientId }, snapshot, false);
      if (unmatched) setNotice((prev) => (prev ? prev + " · " : "") + `${unmatched} Simkl ${unmatched === 1 ? "title" : "titles"} had no AniList match and ${unmatched === 1 ? "was" : "were"} left out.`);
    }).finally(() => setSimklCode(""));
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
      if (importOnly(active.provider)) {
        setToken(false);
        setAniListCredential(undefined);
        await refresh(false);
        return;
      }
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
  const providerName = ({ mal: "MyAnimeList", kitsu: "Kitsu", simkl: "Simkl", anilist: "AniList" } as const)[account?.provider ?? "anilist"];
  const history = useMemo(() => reversibleReviews(local), [local]);
  const previous = history[0];
  const snapshot = local.snapshot;
  const entries = useMemo(
    () => Object.values(snapshot?.entries ?? {}),
    [snapshot],
  );
  const reviews = useMemo(() => Object.values(local.reviews), [local.reviews]);
  // Sequels of shows you watched that are airing now or announced, and not yet on your list.
  const newSeasons = useMemo(() => {
    const snap = local.snapshot;
    if (!snap) return [];
    const seen = new Set<number>();
    const out: { media: Media; from: Media; airing: boolean }[] = [];
    for (const entry of Object.values(snap.entries)) {
      if (!["COMPLETED", "CURRENT", "REPEATING"].includes(entry.status)) continue;
      for (const edge of entry.media.relations?.edges ?? []) {
        const node = edge.node;
        if (edge.relationType !== "SEQUEL" || node.type !== entry.media.type || node.isAdult) continue;
        if (node.status !== "RELEASING" && node.status !== "NOT_YET_RELEASED") continue;
        if (seen.has(node.id) || snap.entries[node.id] || local.reviews[node.id]) continue;
        seen.add(node.id);
        out.push({ media: node as Media, from: entry.media, airing: node.status === "RELEASING" });
      }
    }
    return out.sort(
      (a, b) =>
        Number(b.airing) - Number(a.airing) ||
        (a.media.startDate?.year ?? 9999) - (b.media.startDate?.year ?? 9999),
    );
  }, [local.snapshot, local.reviews]);
  // Episodes airing this week for anime you're watching or planning (AniList's public airing schedule).
  const [airing, setAiring] = useState<{ media: Media; episode: number; at: number }[]>([]);
  const airingIds = useMemo(() => {
    const snap = local.snapshot;
    if (!snap || (local.mediaKind ?? "ANIME") !== "ANIME") return "";
    return Object.values(snap.entries)
      .filter((e) => ["CURRENT", "REPEATING", "PLANNING"].includes(e.status) && ["RELEASING", "NOT_YET_RELEASED"].includes(e.media.status ?? ""))
      .map((e) => e.media.id)
      .sort((a, b) => a - b)
      .join(",");
  }, [local.snapshot, local.mediaKind]);
  useEffect(() => {
    if (!airingIds) {
      setAiring([]);
      return;
    }
    let live = true;
    const ids = airingIds.split(",").map(Number);
    airingSoon(ids)
      .then((list) => {
        if (!live) return;
        const byId = state.current.snapshot?.entries ?? {};
        setAiring(list.flatMap((a) => (byId[a.mediaId] ? [{ media: byId[a.mediaId].media, episode: a.episode, at: a.airingAt * 1000 }] : [])));
      })
      .catch(() => live && setAiring([]));
    return () => {
      live = false;
    };
  }, [airingIds]);
  const openedAt = useRef(Date.now());
  const reviewedThisSession = useMemo(
    () => reviews.filter((r) => r.at >= openedAt.current).length,
    [reviews],
  );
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
      if (importOnly(active?.provider))
        throw new Error(providerName + " is import-only. Your reviews stay in AniRecall; connect AniList or MyAnimeList to sync.");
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

  async function undoSyncedRating(mediaId: number) {
    await task("Undoing rating", async () => {
      const active = state.current.account;
      const rating = state.current[ratingKey]?.find((r) => r.mediaId === mediaId && r.applied);
      if (!rating || rating.score === null) return;
      if (importOnly(active?.provider) || !active?.credential || !token)
        throw new Error("Connect your account to sync ratings.");
      const checked = await loadAccountSnapshot(active, true, kind);
      const entry = checked.entries[mediaId];
      if (!entry) throw new Error("The title is no longer on your list.");
      await undoRating(active, entry, rating.score);
      const current = state.current;
      await update({
        ...current,
        [ratingKey]: current[ratingKey]?.filter((r) => r.mediaId !== mediaId),
      });
      await refresh(true);
      setNotice("Rating removed: " + title(entry.media));
    });
  }
  async function sync() {
    await task("Verifying account and list", async () => {
      setConfirm(undefined);
      const active = state.current.account;
      const kind = state.current.mediaKind ?? "ANIME";
      const links = (state.current.linked ?? []).filter(
        (l) => l.sync !== false && writable(l.account) && !(kind === "MANGA" && l.account.provider === "simkl"),
      );
      const mainWritable = !!active && !importOnly(active.provider) && !!active.credential && token;
      if (!mainWritable && !links.length)
        throw new Error(
          active && importOnly(active.provider)
            ? providerName + " is import-only. Your reviews stay in AniRecall; connect AniList or MyAnimeList to sync."
            : "Connect the account before syncing.",
        );
      const items = [...queue];
      let added = 0, conflicts = 0;
      const sent = new Set<number>();
      const failed: string[] = [];
      setReady(false);
      try {
        if (mainWritable && active) {
          const checked = await loadAccountSnapshot(active, true);
          await update({ ...state.current, snapshot: checked });
          const log: LogEntry[] = [];
          for (const [index, r] of items.entries()) {
            setBusy(`Syncing ${index + 1} of ${items.length} with ${providerName}`);
            let addition;
            try {
              addition =
                active.provider === "mal"
                  ? await (() => {
                      const { status, progress } = reviewWrite(r);
                      return addMal(active, checked, r, status, progress, undefined, true);
                    })()
                  : await syncAddition(checked, r, credentialGraph(active.credential), true);
            } catch (e) {
              log.push(logEntry(active, "add", r.media, (() => { try { return reviewWrite(r); } catch { return {}; } })(), e));
              continue;
            }
            if (addition) log.push(logEntry(active, "add", r.media, reviewWrite(r)));
            if (!addition) {
              conflicts++;
              continue;
            }
            sent.add(r.media.id);
            await update({
              ...state.current,
              reviews: { ...state.current.reviews, [r.media.id]: { ...r, synced: true } },
              audit: [...state.current.audit, addition],
            });
            added++;
          }
          await logWrites(log);
          const errs = log.filter((l) => !l.ok).length;
          if (errs) failed.push(`${providerName}: ${errs} failed (see Sync log)`);
        }
        // Then every linked account that can be written to.
        for (const link of links) {
          const label = providerLabel(link.account);
          try {
            setBusy("Refreshing " + label);
            const snapshot = await loadAccountSnapshot(link.account, true, kind);
            await verifyAccount(link.account, snapshot);
            const written = { ...(link.written ?? {}) };
            const log: LogEntry[] = [];
            for (const [index, r] of items.entries()) {
              if (written[r.media.id] || snapshot.entries[r.media.id]) continue;
              setBusy(`Syncing ${index + 1} of ${items.length} with ${label}`);
              const { status, progress } = reviewWrite(r);
              try {
                if (await writeTitle(link.account, snapshot, r.media, status, progress)) {
                  written[r.media.id] = true;
                  sent.add(r.media.id);
                  log.push(logEntry(link.account, "add", r.media, { status, progress }));
                }
              } catch (e) {
                log.push(logEntry(link.account, "add", r.media, { status, progress }, e));
              }
            }
            await logWrites(log);
            const errs = log.filter((l) => !l.ok).length;
            if (errs) failed.push(`${label}: ${errs} failed (see Sync log)`);
            const current = state.current;
            await update({
              ...current,
              linked: (current.linked ?? []).map((l) =>
                sameAccount(l.account, link.account) ? { ...l, written, snapshots: { ...l.snapshots, [kind]: snapshot } } : l,
              ),
            });
          } catch (e) {
            failed.push(label + ": " + String(e).replace(/^Error: /, ""));
            await logWrites(
              items
                .filter((r) => !link.written?.[r.media.id])
                .map((r) => logEntry(link.account, "add", r.media, (() => { try { return reviewWrite(r); } catch { return {}; } })(), e)),
            );
          }
        }
        // With an import-only main account, a title counts as synced once a linked account has it.
        if (!mainWritable && sent.size) {
          const reviews = { ...state.current.reviews };
          for (const id of sent) if (reviews[id]) reviews[id] = { ...reviews[id], synced: true };
          await update({ ...state.current, reviews });
          added = sent.size;
        }
      } finally {
        await refresh(token);
      }
      setNotice(
        "Added: " + added + " · Already present: " + conflicts + (failed.length ? " · Failed: " + failed.join("; ") : ""),
      );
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
      ratings: local.ratings,
      genrePriorities: local.genrePriorities,
      format: "anirecall-backup",
      version: 2,
      exportedAt: new Date().toISOString(),
    };
    saveFile("anirecall-local.json", JSON.stringify(data, null, 2), "application/json");
  }
  function saveFile(name: string, text: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  /** Save every connected account's list for the current kind (JSON), or the main list as MyAnimeList XML. */
  function exportLists(format: "json" | "xml") {
    const kind = state.current.mediaKind ?? "ANIME";
    const accounts = allAccounts(kind);
    if (!accounts.length) return;
    const day = new Date().toISOString().slice(0, 10);
    const kindName = kind === "MANGA" ? "manga" : "anime";
    if (format === "json")
      saveFile(`anirecall-lists-${kindName}-${day}.json`, JSON.stringify(listsToJson(kind, accounts), null, 2), "application/json");
    else saveFile(`anirecall-${kindName}list-${day}.xml`, listToMalXml(kind, accounts[0].account.name, accounts[0].snapshot), "application/xml");
  }
  /** Load a list backup and compare it with your accounts in Match my lists. Nothing is written until you apply. */
  async function restoreLists(file: File) {
    await task("Reading list backup", async () => {
      const kind = state.current.mediaKind ?? "ANIME";
      const lists = parseListBackup(await file.text(), kind);
      const extra: { name: string; snapshot: Snapshot }[] = [];
      let unmatched = 0;
      for (const list of lists) {
        setBusy("Matching " + list.name);
        const result = await toAniList(
          list.rows.map((r) => ({ mal: r.mal, anilist: r.anilist, status: r.status, progress: r.progress, score: Math.round(r.score / 10), score100: r.score })),
          kind,
          undefined,
          0,
        );
        unmatched += result.unmatched;
        extra.push({ name: t("Backup") + ": " + list.name, snapshot: result.snapshot });
      }
      await compareLists(extra);
      if (unmatched) setNotice(`${unmatched} titles in the backup had no match and were left out.`);
    });
  }
  async function importHistory(file: File) {
    await task("Reading watch history", async () => {
      if (!ready || !state.current.snapshot)
        throw new Error("Connect or import a library before reviewing titles.");
      const series = parseHistory(await file.text());
      if (!series.length) throw new Error("No titles found in that file.");
      setBusy("Matching titles on AniList");
      const found = await searchTitles(series.map((s) => s.name), "ANIME", setCount);
      const snap = state.current.snapshot;
      const seen = new Set<number>();
      const matches = series.flatMap((s) => {
        const media = found.get(s.name);
        if (!media || seen.has(media.id) || listed(snap, media) || state.current.reviews[media.id]) return [];
        seen.add(media.id);
        return [{ media, episodes: s.episodes, name: s.name }];
      });
      setHistoryMatches({ matches, total: series.length, matched: found.size });
      setHistorySelected(new Set(matches.map((m) => m.media.id)));
    });
  }
  async function applyHistory() {
    const chosen = (historyMatches?.matches ?? []).filter((m) => historySelected.has(m.media.id)).map((m) => m.media);
    if (!chosen.length) return;
    await decide(chosen, "watched");
    setHistoryMatches(undefined);
    setNotice(`Queued as watched: ${chosen.length}`);
  }
  async function importBackup(file: File) {
    await task("Importing backup", async () => {
      let data: Partial<Local> & { reviews?: Local["reviews"] };
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error("That file isn't an AniRecall backup (not valid JSON).");
      }
      if (!data || typeof data !== "object" || typeof data.reviews !== "object")
        throw new Error("That file isn't an AniRecall backup (no reviews found).");
      const current = state.current;
      const reviews = { ...current.reviews };
      let added = 0;
      for (const [id, review] of Object.entries(data.reviews ?? {})) {
        if (!review?.media?.id || typeof review.at !== "number") continue;
        const mine = reviews[Number(id)];
        if (!mine || mine.at < review.at) {
          reviews[Number(id)] = review;
          added++;
        }
      }
      const ratings = [...(current.ratings ?? [])];
      for (const r of data.ratings ?? [])
        if (!ratings.some((x) => JSON.stringify(x) === JSON.stringify(r))) ratings.push(r);
      await update({
        ...current,
        reviews,
        ratings,
        blacklist: { ...data.blacklist, ...current.blacklist },
        audit: current.audit.length ? current.audit : (data.audit ?? []),
        hiddenFormats: current.hiddenFormats ?? data.hiddenFormats,
        genrePriorities: current.genrePriorities ?? data.genrePriorities,
      });
      setNotice(`Backup imported: ${added} reviews added or updated. Nothing was sent to your account.`);
    });
  }
  const refreshButton = (
    <button
      disabled={!!busy}
      onClick={() =>
        account ? void task(providerName, () => refresh(token)) : go("accounts")
      }
    >
      <RefreshCw size={16} />
      {t(account ? "Refresh library" : "Connect a library")}
    </button>
  );
  const listButton = (
    label: string,
    fn: () => void,
    primary: boolean | "danger" = false,
  ) => (
    <button
      className={primary === "danger" ? "danger" : primary ? "primary" : ""}
      disabled={!!busy}
      onClick={fn}
    >
      {t(label)}
    </button>
  );
  const canDiscover = ready && !!snapshot;
  const showReviewHistory = page === "smart" || page === "taste";
  const previousButton = (
    <button
      className="previous-title"
      disabled={!previous || !!busy}
      onClick={() => void undo()}
      title={t("Undo your last local decision (Left Arrow or Backspace)")}
      aria-keyshortcuts="ArrowLeft Backspace"
    >
      <ArrowLeft size={15} />
      {t("Previous title")}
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
      title={t(
        manga
          ? action.help
              .replaceAll("episodes", "chapters")
              .replaceAll("watched", "read")
              .replaceAll("watching", "reading")
              .replaceAll("plan-to-watch", "plan-to-read")
          : action.help,
      )}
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
        {t(manga
          ? ((
              {
                watched: "Read",
                never: "Never read",
                watching: "Reading",
                planning: "Plan to read",
              } as Partial<Record<string, string>>
            )[action.id] ?? action.label)
          : action.label)}
      </span>
    </button>
  );
  const textButtons = (m: Media) => (
    <div
      className="actions review-actions"
      role="group"
      aria-label={t("Review decisions")}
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
        {t(prefetching ? "Loading upcoming titles…" : notice || "Ready to review")}
      </span>
      <span className="review-progress" aria-label={t("Session progress")}>
        {t("Reviewed this session")}: {reviewedThisSession}
        {" · "}
        {(page === "taste" ? preferred : filtered).length}
        {more ? "+" : ""} {t("waiting")}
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
              <span className="comic-label">{t("Genres")}</span>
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
              <span className="comic-label">{t("Format")}</span>
              {format} · {entryCount}
              {volumes}
            </div>
          </div>
          <div className="feature-info comic-description comic-panel">
            {exposed ? (
              <>
                <section className="feature-synopsis comic-caption">
                  <h3>{t("Synopsis")}</h3>
                  <p>
                    {synopsis?.trim() ||
                      "No synopsis is available for this title."}
                  </p>
                </section>
                {listButton(t("More details"), () => showDetails(m))}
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
      <strong>{selected.length} {t("selected")}</strong>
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
      {page === "grid" &&
        listButton("Select all on this page", () =>
          setSelected(gridItems.map((item) => item.media.id)),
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
  const primaryPages: Page[] = ["home", "smart", "taste", "grid", "describe", "sync"];
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true,
  );
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(query.matches);
    query?.addEventListener("change", onChange);
    return () => query?.removeEventListener("change", onChange);
  }, []);
  const themeChoice = local.theme ?? "system";
  const theme =
    themeChoice === "system"
      ? systemDark ? "ink" : "paper"
      : Object.hasOwn(mangaThemes, themeChoice)
        ? themeChoice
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
  function topNav(key: Page, compactLayout = false) {
    const [, label, Icon] = nav.find((entry) => entry[0] === key)!;
    // Translated menu names run long, so the desktop bar uses the short names too.
    const compact = compactLayout || (local.language ?? detectLang()) !== "en";
    return (
      <button
        key={key}
        className={page === key ? "active" : ""}
        aria-current={page === key ? "page" : undefined}
        aria-label={t(label)}
        title={t(label)}
        disabled={!!busy}
        onClick={(event) => {
          event.currentTarget.closest("details")?.removeAttribute("open");
          pickPage(key);
        }}
      >
        <Icon size={15} />
        <span>
          {t(compact
            ? ({
                smart: "Discover",
                taste: "Taste",
                grid: "Grid",
                describe: "Describe",
                sync: "Sync",
              }[key as "smart" | "taste" | "grid" | "describe" | "sync"] ?? label)
            : label)}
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
            <Ellipsis size={16} aria-hidden="true" /> <span>{t("More")}</span>
          </summary>
          <div className="top-popover">
            {nav
              .filter(([key]) => !primaryPages.includes(key))
              .map(([key]) => topNav(key))}
            <button
              type="button"
              title={t("Open PayPal to choose your donation amount")}
              disabled={!!busy}
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                if (isTauri())
                  void task("Opening PayPal", () => openUrl(donationUrl));
                else window.open(donationUrl, "_blank", "noopener,noreferrer");
              }}
            >
              <Heart size={15} aria-hidden="true" /> <span>{t("Donate")}</span>
            </button>
          </div>
        </details>
      </nav>
    );
  }
  const heading = nav.find((n) => n[0] === page)!;
  return {
    local,
    setLocal,
    kind,
    manga,
    mediaNoun,
    progressUnit,
    statusLabel,
    formatKeys,
    state,
    reducedMotion,
    animate,
    page,
    setPage,
    windowPreset,
    contentArea,
    starting,
    setStarting,
    ready,
    setReady,
    busy,
    setBusy,
    running,
    err,
    setErr,
    notice,
    setNotice,
    count,
    setCount,
    token,
    setToken,
    client,
    setClient,
    malClient,
    setMalClient,
    kitsuName,
    setKitsuName,
    simklClient,
    setSimklClient,
    simklCode,
    connectKitsu,
    connectSimkl,
    publicName,
    setPublicName,
    secret,
    setSecret,
    catalog,
    setCatalog,
    checkedPages,
    setCheckedPages,
    autoAttempted,
    cursorExclusions,
    browseEpoch,
    seasonalAttempts,
    backgroundEpoch,
    lastRefillReviewCount,
    prefetching,
    setPrefetching,
    visibleDuringPrefetch,
    setVisibleDuringPrefetch,
    lookupText,
    setLookupText,
    lookupResults,
    setLookupResults,
    lookupSelection,
    setLookupSelection,
    recs,
    setRecs,
    number,
    setNumber,
    more,
    setMore,
    size,
    setSize,
    gridPage,
    setGridPage,
    genre,
    setGenre,
    format,
    setFormat,
    studio,
    setStudio,
    applied,
    setApplied,
    popular,
    setPopular,
    selected,
    setSelected,
    goal,
    setGoal,
    timed,
    setTimed,
    audioContext,
    clock,
    setClock,
    clue,
    setClue,
    detailMedia,
    setDetailMedia,
    detailsOpen,
    setDetailsOpen,
    tastePin,
    setTastePin,
    historyOpen,
    setHistoryOpen,
    ratingConfirm,
    setRatingConfirm,
    chooseMediaFor,
    setChooseMediaFor,
    rewound,
    setRewound,
    blacklistTarget,
    setBlacklistTarget,
    confirm,
    setConfirm,
    update,
    task,
    refresh,
    loadAccountSnapshot,
    activateAccount,
    connectPublic,
    connectMal,
    disconnect,
    account,
    providerName,
    history,
    previous,
    snapshot,
    entries,
    reviews,
    queue,
    knownSource,
    graphCache,
    known,
    blocked,
    sequence,
    hiddenFormats,
    genrePriorities,
    releaseYear,
    releaseSeason,
    hideRecaps,
    recaps,
    available,
    ordered,
    tasteResults,
    tastePending,
    taste,
    catalogIds,
    filtered,
    pageSize,
    gridIndex,
    gridItems,
    session,
    showTimer,
    sessionCount,
    reviewed,
    today,
    dailyCount,
    recovered,
    summary,
    preferred,
    pinned,
    current,
    nextArt,
    card,
    invalidateRefill,
    go,
    pickPage,
    selectMediaKind,
    fetchRecommendations,
    fetchCatalog,
    favoriteReleases,
    searchCatalog,
    lookupRestriction,
    playReviewSound,
    rememberBlacklistLinks,
    blacklistSeries,
    unblacklist,
    changeRelease,
    changeGenrePriorities,
    changeFormats,
    decide,
    undo,
    ratingKey,
    ratingSnapshot,
    canRate,
    ratingDrafts,
    ratings,
    ratingIds,
    ratingEntries,
    ratingTitle,
    pendingRatings,
    recordRating,
    previousRating,
    syncRatings,
    sync,
    undoRemote,
    connect,
    resetHistory,
    exportLocal,
    importBackup,
    unlinkAccount,
    setLinkSync,
    retryFailed,
    clearLog,
    exportLists,
    restoreLists,
    setCopyScores,
    fixKey,
    fixChange,
    makeMain,
    findMismatches,
    applyMatch,
    matchPlan,
    setMatchPlan,
    matchSelected,
    setMatchSelected,
    planKey,
    providerLabel,
    undoSyncedRating,
    newSeasons,
    airing,
    importHistory,
    applyHistory,
    historyMatches,
    setHistoryMatches,
    historySelected,
    setHistorySelected,
    refreshButton,
    listButton,
    canDiscover,
    showReviewHistory,
    previousButton,
    decisionButton,
    textButtons,
    showDetails,
    feature,
    poster,
    mass,
    startSession,
    latest,
    directLinks,
    existingLinks,
    records,
    achievements,
    top,
    primaryPages,
    theme,
    themeChoice,
    inlineReviewBar,
    topNav,
    navigation,
    heading,
  };
}
export type AppCtx = ReturnType<typeof useAppState>;

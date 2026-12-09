import { useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { t } from "../i18n";
import { listed, title, type Media } from "../core";
import { searchTitles } from "../api";
import { describeSearch, tagSearch, warmUp, type Progress } from "../semantic";
import { aiProviders, askAi, hasAiKey, listAiModels, saveAiKey, type AiModel, type AiProvider } from "../ai";
import type { AppCtx } from "../useAppState";

type Result = { media: Media; score?: number; why?: string; source: "device" | "ai" };

const examples = [
  "a girl who can turn into a cat and lives with a boy at school",
  "sad space show about a crew of bounty hunters, jazz music",
  "cooking anime set in a fantasy world with monsters",
];

export function Describe({ ctx }: { ctx: AppCtx }) {
  const { local, state, update, decide, busy, ready, manga, showDetails } = ctx;
  const kind = local.mediaKind ?? "ANIME";
  const ai = local.describeAi;
  const [text, setText] = useState("");
  const [results, setResults] = useState<Result[]>();
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [keySaved, setKeySaved] = useState(false);
  const provider = aiProviders.find((p) => p.id === (ai?.provider ?? "anthropic"))!;

  const [models, setModels] = useState<AiModel[]>();
  const [modelError, setModelError] = useState("");

  useEffect(() => warmUp(kind), [kind]);

  useEffect(() => {
    void hasAiKey(provider.id).then(setKeySaved);
  }, [provider.id]);

  // Once a key is saved, ask the service which models it can use.
  useEffect(() => {
    setModels(undefined);
    setModelError("");
    if (!keySaved) return;
    let live = true;
    listAiModels(provider.id)
      .then((list) => live && setModels(list))
      .catch((e) => live && setModelError(String(e).replace(/^Error: /, "")));
    return () => {
      live = false;
    };
  }, [provider.id, keySaved]);
  const modelChoices = (() => {
    const list = models ?? [];
    const current = ai?.model || provider.model;
    return list.some((m) => m.id === current) ? list : [{ id: current, name: current }, ...list];
  })();

  const progressText = (p: Progress) =>
    p.stage === "titles"
      ? `${t("Getting titles (first time only)")}: ${p.done} / ${p.total}`
      : `${t("Reading summaries (first time only)")}: ${p.done} / ${p.total}`;

  async function search() {
    const query = text.trim();
    if (!query || working) return;
    setError("");
    setResults(undefined);
    const out: Result[] = [];
    try {
      if (ai?.on && keySaved) {
        setWorking(t("Asking your AI"));
        const guesses = await askAi(provider.id, ai.model || provider.model, kind, query);
        setWorking(t("Finding the titles on AniList"));
        const found = await searchTitles(guesses.map((g) => g.title), kind);
        for (const g of guesses) {
          const media = found.get(g.title);
          if (media && !out.some((r) => r.media.id === media.id)) out.push({ media, why: g.why, source: "ai" });
        }
      }
      setWorking(t("Searching"));
      const { hits, query: vector } = await describeSearch(query, kind, (p) => setWorking(progressText(p)));
      const fromAi = out.filter((r) => r.source === "ai");
      const scored: Result[] = hits.map((h) => ({ media: h.media, score: h.score, source: "device" }));
      const show = () => {
        const seen = new Set(fromAi.map((r) => r.media.id));
        const rest = scored.filter((r) => !seen.has(r.media.id) && seen.add(r.media.id)).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
        setResults([...fromAi, ...rest].slice(0, 30));
      };
      show();
      // Then reach past the shipped titles: AniList titles with the description's closest tags.
      setWorking(t("Looking further on AniList"));
      const more = await tagSearch(query, kind, vector, new Set(scored.map((r) => r.media.id))).catch(() => undefined);
      if (more?.hits.length) {
        scored.push(...more.hits.map((h) => ({ media: h.media, score: h.score, source: "device" as const })));
        show();
      }
    } catch (e) {
      setError(String(e).replace(/^Error: /, ""));
      if (out.length) setResults(out);
    } finally {
      setWorking("");
    }
  }

  async function setAi(next: Partial<NonNullable<typeof ai>>) {
    const current = state.current.describeAi ?? { provider: "anthropic" as AiProvider, model: "", on: false };
    await update({ ...state.current, describeAi: { ...current, ...next } });
  }

  const reviewed = (m: Media) => !!local.reviews[m.id];
  const onList = (m: Media) => listed(local.snapshot, m);

  return (
    <div className="describe-page">
      <section className="panel">
        <h2>{t("Describe what you remember")}</h2>
        <p className="empty">
          {t("Write anything you remember: the story, characters, setting, mood or roughly when you watched it. AniRecall matches it by meaning, not exact words.")}
        </p>
        <form
          className="describe-form"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <textarea
            aria-label={t("Describe what you remember")}
            rows={3}
            value={text}
            maxLength={600}
            placeholder={examples[0]}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void search();
            }}
          />
          <div className="actions">
            <button className="primary" type="submit" disabled={!text.trim() || !!working}>
              {t("Find it")}
            </button>
            {examples.slice(1).map((ex) => (
              <button key={ex} type="button" className="text-button" onClick={() => setText(ex)}>
                “{ex}”
              </button>
            ))}
          </div>
        </form>
        {working && <p role="status">{working}</p>}
        {error && <p role="alert" className="warning">{error}</p>}
        <p className="empty">
          {ai?.on && keySaved
            ? t("Using your AI first, then on-device search.")
            : t("The first search may take a few seconds while the titles load. For vague or long descriptions, adding your own AI below usually gives more accurate results.")}
        </p>
      </section>

      {results && (
        <section className="panel">
          <h2>{t("Best matches")}</h2>
          {!results.length && <p className="empty">{t("Nothing close enough. Add more details and try again.")}</p>}
          <ul className="describe-results">
            {results.map((r) => (
              <li key={r.media.id}>
                <button type="button" className="cover-button" onClick={() => showDetails(r.media)} aria-label={t("Details") + ": " + title(r.media)}>
                  <img src={r.media.coverImage?.large} alt="" loading="lazy" />
                </button>
                <div>
                  <strong>{title(r.media)}</strong>
                  <small>
                    {[r.media.format, r.media.seasonYear ?? r.media.startDate?.year].filter(Boolean).join(" · ")}
                    {r.source === "ai" ? " · " + t("AI suggestion") : r.score !== undefined ? ` · ${Math.round(r.score * 100)}% ${t("match")}` : ""}
                  </small>
                  {r.why && <small>{r.why}</small>}
                  {onList(r.media) ? (
                    <span className="badge">{t("On your list")}</span>
                  ) : reviewed(r.media) ? (
                    <span className="badge">{t("Already reviewed")}</span>
                  ) : (
                    <div className="describe-actions">
                      <button type="button" disabled={!!busy || !ready} onClick={() => void decide([r.media], "watched")}>
                        {t(manga ? "Read" : "Watched")}
                      </button>
                      <button type="button" disabled={!!busy || !ready} onClick={() => void decide([r.media], "watching")}>
                        {t(manga ? "Reading" : "Watching")}
                      </button>
                      <button type="button" disabled={!!busy || !ready} onClick={() => void decide([r.media], "planning")}>
                        {t(manga ? "Plan to read" : "Plan to watch")}
                      </button>
                      <button type="button" disabled={!!busy || !ready} onClick={() => void decide([r.media], "never")}>
                        {t("Not it")}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="panel describe-ai">
        <summary>{t("Your own AI (optional)")}</summary>
        <p className="empty">
          {t("Add a key from Claude, Gemini or OpenAI to also ask an AI, which understands longer, chattier descriptions. Your description is sent to that company; the key is kept in your system's credential store. Usage is billed to your key.")}
        </p>
        {!isTauri() ? (
          <p className="empty">{t("Available in the desktop app.")}</p>
        ) : (
          <div className="settings-preferences">
            <label>
              {t("Service")}
              <select
                value={provider.id}
                disabled={!!busy}
                onChange={(e) => void setAi({ provider: e.target.value as AiProvider, model: "" })}
              >
                {aiProviders.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <label>
              {t("API key")}
              <input
                type="password"
                autoComplete="off"
                value={keyDraft}
                placeholder={keySaved ? t("Saved. Paste a new one to replace it.") : ""}
                onChange={(e) => setKeyDraft(e.target.value)}
              />
            </label>
            <div className="actions">
              <button
                type="button"
                className="primary"
                disabled={!keyDraft.trim()}
                onClick={async () => {
                  await saveAiKey(provider.id, keyDraft.trim());
                  setKeyDraft("");
                  setKeySaved(true);
                  await setAi({ on: true });
                }}
              >
                {t("Save key")}
              </button>
              {keySaved && (
                <button
                  type="button"
                  onClick={async () => {
                    await saveAiKey(provider.id, null);
                    setKeySaved(false);
                    await setAi({ on: false });
                  }}
                >
                  {t("Remove key")}
                </button>
              )}
              <button type="button" className="text-button" onClick={() => void openUrl(provider.keyUrl)}>
                {t("Get a key")}
              </button>
            </div>
            <label>
              {t("Model")}
              <select
                value={ai?.model || provider.model}
                disabled={!keySaved || !models}
                onChange={(e) => void setAi({ model: e.target.value })}
              >
                {modelChoices.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </label>
            {keySaved && !models && !modelError && <p className="empty">{t("Loading the models your key can use…")}</p>}
            {!keySaved && <p className="empty">{t("Save a key to choose a model.")}</p>}
            {modelError && <p role="alert" className="warning">{modelError}</p>}
            <label className="sync-toggle">
              <input type="checkbox" checked={!!ai?.on && keySaved} disabled={!keySaved} onChange={(e) => void setAi({ on: e.target.checked })} />
              {t("Use my AI when searching")}
            </label>
          </div>
        )}
      </details>
    </div>
  );
}

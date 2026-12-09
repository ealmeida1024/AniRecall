// Optional "Describe it" with the user's own AI key (Claude, Gemini or OpenAI).
// The key is stored in the system credential store; requests go out through the desktop app only.
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { MediaKind } from "./core";

export type AiProvider = "anthropic" | "gemini" | "openai";
export const aiProviders: { id: AiProvider; name: string; model: string; keyUrl: string }[] = [
  { id: "anthropic", name: "Claude (Anthropic)", model: "claude-opus-5-5", keyUrl: "https://platform.claude.com/settings/keys" },
  { id: "gemini", name: "Gemini (Google)", model: "gemini-2.5-flash", keyUrl: "https://aistudio.google.com/apikey" },
  { id: "openai", name: "OpenAI", model: "gpt-5-mini", keyUrl: "https://platform.openai.com/api-keys" },
];
export const aiKey = (provider: AiProvider) => "ai:" + provider;

export async function saveAiKey(provider: AiProvider, key: string | null) {
  await invoke("store_token", { key: aiKey(provider), token: key });
}
export async function hasAiKey(provider: AiProvider) {
  return isTauri() && (await invoke<boolean>("has_token", { key: aiKey(provider) }).catch(() => false));
}

export type AiModel = { id: string; name: string };

/** Keep only the models that can answer a chat request, newest first, from a provider's model list. */
export function chatModels(provider: AiProvider, body: unknown): AiModel[] {
  const b = (body ?? {}) as {
    data?: { id: string; display_name?: string; created_at?: string; created?: number }[];
    models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[];
  };
  if (provider === "anthropic")
    return (b.data ?? []).map((m) => ({ id: m.id, name: m.display_name || m.id }));
  if (provider === "openai")
    return (b.data ?? [])
      .filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !/(audio|realtime|tts|transcribe|image|search|embedding|instruct|codex)/.test(m.id))
      .sort((x, y) => (y.created ?? 0) - (x.created ?? 0))
      .map((m) => ({ id: m.id, name: m.id }));
  return (b.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /^models\/gemini-/.test(m.name) && !/(embedding|tts|image|audio|live)/.test(m.name))
    .map((m) => ({ id: m.name.replace(/^models\//, ""), name: m.displayName || m.name.replace(/^models\//, "") }));
}

export async function listAiModels(provider: AiProvider): Promise<AiModel[]> {
  const r = await invoke<{ status: number; body: unknown }>("ai_models", { provider });
  if (r.status === 401 || r.status === 403) throw new Error("The AI key was refused. Check it and save it again.");
  if (r.status >= 400) throw new Error(`The AI service answered ${r.status}.`);
  return chatModels(provider, r.body);
}

export type AiGuess = { title: string; year?: number; why?: string };

const instructions = (kind: MediaKind) =>
  `You help someone remember ${kind === "MANGA" ? "a manga, manhwa or manhua" : "an anime (series, film or OVA)"} from a vague description. ` +
  "Suggest up to 8 real titles that best match, most likely first. Use the official English or romaji title exactly as AniList lists it. " +
  'Reply with JSON only, no other text: {"titles":[{"title":"...","year":2014,"why":"one short sentence on what matches"}]}. ' +
  'If nothing fits, reply {"titles":[]}. Never invent titles.';

function requestBody(provider: AiProvider, model: string, kind: MediaKind, text: string) {
  if (provider === "anthropic")
    return {
      model,
      max_tokens: 2000,
      // Effort and fallbacks exist only on the newest models; older ones reject them.
      ...(/^claude-(opus-5|sonnet-5|fable)/.test(model) ? { output_config: { effort: "low" }, fallbacks: "default" } : {}),
      system: instructions(kind),
      messages: [{ role: "user", content: text }],
    };
  if (provider === "openai")
    return {
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: instructions(kind) },
        { role: "user", content: text },
      ],
    };
  return {
    systemInstruction: { parts: [{ text: instructions(kind) }] },
    contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: { responseMimeType: "application/json" },
  };
}

type AiBody = {
  error?: { message?: string } | string;
  stop_reason?: string;
  content?: { type: string; text?: string }[];
  choices?: { message?: { content?: string } }[];
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

function replyText(provider: AiProvider, body: AiBody) {
  if (provider === "anthropic") {
    if (body.stop_reason === "refusal") throw new Error("The AI declined this description. Try wording it differently.");
    return (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  }
  if (provider === "openai") return body.choices?.[0]?.message?.content ?? "";
  return (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
}

/** Parse the AI's JSON reply into guesses; tolerant of stray text around the JSON. */
export function parseGuesses(text: string): AiGuess[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return [];
  try {
    const data = JSON.parse(text.slice(start, end + 1)) as { titles?: unknown };
    if (!Array.isArray(data.titles)) return [];
    return data.titles
      .filter((t): t is AiGuess => !!t && typeof (t as AiGuess).title === "string" && !!(t as AiGuess).title.trim())
      .slice(0, 8)
      .map((t) => ({ title: t.title.trim(), year: Number(t.year) || undefined, why: typeof t.why === "string" ? t.why : undefined }));
  } catch {
    return [];
  }
}

export async function askAi(provider: AiProvider, model: string, kind: MediaKind, text: string): Promise<AiGuess[]> {
  if (!isTauri()) throw new Error("Your own AI key works in the desktop app.");
  const r = await invoke<{ status: number; body: AiBody }>("ai_request", {
    provider,
    model,
    body: requestBody(provider, model, kind, text),
  });
  if (r.status === 401 || r.status === 403) throw new Error("The AI key was refused. Check it in Describe it → Your own AI.");
  if (r.status === 429) throw new Error("The AI service is busy or your key ran out of credit. Try again later.");
  if (r.status >= 400) {
    const e = r.body?.error;
    throw new Error(`The AI service answered ${r.status}${typeof e === "object" && e?.message ? ": " + e.message : ""}`);
  }
  return parseGuesses(replyText(provider, r.body));
}

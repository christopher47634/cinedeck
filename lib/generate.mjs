// Topic -> storyboard, run on Google Gemini through its OpenAI-compatible endpoint
// (free tier). This is the only place CineDeck writes a deck; there is no
// local or template fallback, so every generated deck is a real Gemini completion.
import { WORLDS, TRANSITIONS, MOODS, LIMITS, sanitizeDeck } from "./schema.mjs";

export const GEMINI_BASE = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
// First model that answers wins; GEMINI_MODEL overrides the primary.
export const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.5-flash",
  "gemini-3.5-flash-lite"
].filter((m, i, a) => m && a.indexOf(m) === i);

const worldList = Object.entries(WORLDS).map(([k, v]) => `- ${k}: ${v}`).join("\n");
const trList = Object.entries(TRANSITIONS).map(([k, v]) => `${k} (${v})`).join(", ");

export const SYSTEM_PROMPT = `You are the director of a cinematic, real-time WebGL presentation.
You turn a topic into a short film told in scenes and beats, not bullet slides.
Each scene is one physical place carrying one idea. Each beat is one click: one spoken headline.

Worlds you can stage (pick the one whose physical metaphor fits the idea):
${worldList}

Transitions between scenes: ${trList}.

Rules:
- ${LIMITS.scenesMin}-${LIMITS.scenesMax} scenes (5 is ideal), ${LIMITS.beatsMin}-${LIMITS.beatsMax} beats per scene.
- Scene 1 should usually be "paper": a plain, almost boring opener with a hook question, so the next world lands with contrast.
- A three-act arc: hook, expansion, a quiet memorable close. The last headline is the one sentence the audience repeats at dinner.
- Headlines: sentence case, spoken voice, at most ${LIMITS.headline} characters, no ALL CAPS, no emoji, no hashtags. Say one thing.
- "sub" is optional supporting line (at most ${LIMITS.sub} characters). "num" is an optional big figure such as "73%" or "1.4 bn" shown above the headline.
- Every number gets a machine: if a scene is about real quantities, use world "bars" with 2-6 "data" items ({"label", "value"}) and an optional "unit". Only use figures you are confident are true; otherwise make it qualitative and use another world.
- "notes" per beat: what the presenter says out loud, 1-3 sentences, including stage directions in parentheses.
- Never use the same transition for two scenes in a row. Vary worlds; do not repeat a world unless the story returns to it on purpose.
- "mood" (optional): ${MOODS.join(", ")}. "layout" (optional): tl, bl, center.
- Write every visible word in the requested language.

Return only JSON, no markdown, in exactly this shape:
{"title": "...", "lang": "en|zh", "scenes": [{"world": "paper", "enterWith": "fade", "mood": "dusk", "layout": "tl",
  "beats": [{"h": "headline", "sub": "optional", "num": "optional", "notes": "presenter script"}],
  "data": [{"label": "...", "value": 12.5}], "unit": "%"}]}`;

export function userPrompt({ topic, audience, tone, lang }) {
  return [
    `Topic: ${topic}`,
    audience ? `Audience: ${audience}` : null,
    tone ? `Tone: ${tone}` : null,
    `Language: ${lang === "zh" ? "Simplified Chinese (zh)" : "English (en)"}`
  ].filter(Boolean).join("\n");
}

export function extractJson(text) {
  const t = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("model returned no JSON object");
  return JSON.parse(t.slice(a, b + 1));
}

export function cleanInput(body) {
  const s = (v, n) => (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, n);
  return {
    topic: s(body && body.topic, 300),
    audience: s(body && body.audience, 120),
    tone: s(body && body.tone, 60),
    lang: body && body.lang === "zh" ? "zh" : "en"
  };
}

// Returns { deck, meta } or throws an Error with .status / .code for the API layer.
export async function generateDeck(input, { apiKey = process.env.GEMINI_API_KEY, fetchImpl = fetch, log = () => {} } = {}) {
  if (!apiKey) { const e = new Error("Gemini API key is not configured on the server"); e.status = 503; e.code = "no_key"; throw e; }
  const messages = [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: userPrompt(input) }];
  let lastErr;
  for (const model of MODELS) {
    const t0 = Date.now();
    let res, json;
    try {
      res = await fetchImpl(`${GEMINI_BASE}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages, temperature: 0.8, max_tokens: 8192 }),
        signal: AbortSignal.timeout(55000)
      });
      json = await res.json().catch(() => ({}));
    } catch (err) {
      lastErr = Object.assign(new Error(`Gemini request failed: ${err.message}`), { status: 502, code: "upstream" });
      log({ evt: "gemini_error", model, ms: Date.now() - t0, error: err.message });
      continue;
    }
    const ms = Date.now() - t0;
    if (!res.ok) {
      const msg = (json && (json.detail || (json.error && (json.error.message || JSON.stringify(json.error))))) || JSON.stringify(json || {}).slice(0, 300) || res.statusText;
      log({ evt: "gemini_http_error", model, status: res.status, ms, error: String(msg).slice(0, 300) });
      lastErr = Object.assign(new Error(`Gemini ${res.status}: ${String(msg).slice(0, 200)}`), { status: res.status === 429 ? 429 : 502, code: res.status === 401 ? "bad_key" : "upstream" });
      if (res.status === 401) throw lastErr; // a bad key will not be fixed by another model
      continue;
    }
    const text = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    let raw;
    try { raw = extractJson(text); }
    catch (err) {
      log({ evt: "gemini_bad_json", model, id: json.id, ms, usage: json.usage, sample: String(text || "").slice(0, 200) });
      lastErr = Object.assign(new Error("model output was not valid JSON"), { status: 502, code: "bad_output" });
      continue;
    }
    raw.lang = input.lang;
    const meta = { model: json.model || model, source: "gemini", at: new Date().toISOString(), id: json.id || "" };
    raw.meta = meta;
    if (input.audience) raw.audience = input.audience;
    const { deck, problems } = sanitizeDeck(raw);
    log({ evt: "gemini_generate", model: meta.model, requested: model, id: json.id, ms, usage: json.usage, scenes: deck.scenes.length, problems });
    if (deck.scenes.length < LIMITS.scenesMin) {
      lastErr = Object.assign(new Error("model returned too few usable scenes"), { status: 502, code: "bad_output" });
      continue;
    }
    return { deck, meta: { ...meta, usage: json.usage || null, ms, problems } };
  }
  throw lastErr || Object.assign(new Error("no model available"), { status: 502, code: "upstream" });
}

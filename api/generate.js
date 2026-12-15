// POST /api/generate {topic, audience?, tone?, lang?} -> {deck, meta}
// The Gemini key lives only in the server environment (GEMINI_API_KEY); it never reaches the browser.
import { generateDeck, cleanInput } from "../lib/generate.mjs";

const WINDOW_MS = 10 * 60 * 1000, MAX_PER_WINDOW = 8;
const hits = new Map(); // best-effort per-instance limiter; keeps one visitor from draining the free-tier quota

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > MAX_PER_WINDOW;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (limited(ip)) { res.status(429).json({ error: "Too many decks in a few minutes. Give it a moment and try again.", code: "rate" }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const input = cleanInput(body);
  if (input.topic.length < 3) { res.status(400).json({ error: "Give the deck a topic (a few words is enough).", code: "topic" }); return; }

  try {
    const out = await generateDeck(input, { log: (o) => console.log(JSON.stringify({ ...o, topic: input.topic.slice(0, 80), lang: input.lang })) });
    res.status(200).json(out);
  } catch (err) {
    console.log(JSON.stringify({ evt: "generate_failed", code: err.code, error: err.message }));
    res.status(err.status || 500).json({ error: err.message, code: err.code || "error" });
  }
}

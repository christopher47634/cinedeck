// Real Gemini run for the submission evidence: lists the models the key can use, generates a deck
// through the same generateDeck() the live API uses, and appends a request record (no key, ever)
// to ../evidence/gemini-requests.jsonl plus the deck and its share link.
//   node scripts/gen-evidence.mjs "topic" [en|zh]        (reads GEMINI_API_KEY from the environment)
import fs from "node:fs";
import path from "node:path";
import { generateDeck, GEMINI_BASE } from "../lib/generate.mjs";
import { encodeDeck } from "../lib/schema.mjs";

const key = process.env.GEMINI_API_KEY;
if (!key) { console.error("GEMINI_API_KEY is not set; nothing was sent."); process.exit(1); }
const evDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../evidence");
fs.mkdirSync(evDir, { recursive: true });
const jsonl = path.join(evDir, "gemini-requests.jsonl");
const append = (o) => fs.appendFileSync(jsonl, JSON.stringify({ at: new Date().toISOString(), ...o }) + "\n");

const models = await fetch(`${GEMINI_BASE}/models`, { headers: { Authorization: `Bearer ${key}` } }).then((r) => r.json()).catch((e) => ({ error: e.message }));
const ids = (models.data || []).map((m) => m.id);
append({ evt: "models_list", base: GEMINI_BASE, count: ids.length, ids });
console.log(`${ids.length} models visible`);

const topic = process.argv[2] || "Why small habits compound";
const lang = process.argv[3] === "zh" ? "zh" : "en";
const out = await generateDeck({ topic, lang }, { apiKey: key, log: (o) => { append({ ...o, topic, lang }); console.log(JSON.stringify(o)); } });
const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "deck";
fs.writeFileSync(path.join(evDir, `deck-${Date.now()}-${slug}.json`), JSON.stringify(out, null, 2));
const base = process.env.CINEDECK_URL || "https://cinedeck.vercel.app";
console.log(`share: ${base}/play?d=${encodeDeck(out.deck)}`);

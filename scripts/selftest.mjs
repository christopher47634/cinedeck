// Offline self-test of the generation pipeline. Uses a MOCK upstream: this proves parsing,
// validation and error handling, not that Gemini works. Real Gemini evidence comes from gen-evidence.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { sanitizeDeck, encodeDeck, decodeDeck } from "../lib/schema.mjs";
import { generateDeck, extractJson } from "../lib/generate.mjs";

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL("../src/examples.js", import.meta.url), "utf8"), sandbox);
for (const [k, ex] of Object.entries(sandbox.window.CineDeckExamples)) {
  const { deck, problems } = sanitizeDeck(ex);
  assert.equal(problems.length, 0, `${k}: ${problems.join("; ")}`);
  assert.equal(JSON.stringify(decodeDeck(encodeDeck(deck))), JSON.stringify(deck)); // vm realm: compare by value
  console.log(`example ${k}: ${deck.scenes.length} scenes ok, share param ${encodeDeck(deck).length} chars`);
}

const hostile = sanitizeDeck({ title: "<script>x</script>", scenes: [{ world: "nope", beats: ["a"] }, { world: "bars", data: "x", beats: [{ h: "b" }] }, { world: "paper", enterWith: "fade", beats: [] }] });
assert.equal(hostile.deck.scenes[0].world, "monolith");
assert.equal(hostile.deck.scenes[1].world, "city");
assert.equal(hostile.deck.scenes.length, 2);
console.log("hostile input repaired:", hostile.problems.join("; "));

// Share links are untrusted: scene titles reach the engine's innerHTML overview, so they must be escaped.
vm.runInNewContext(fs.readFileSync(new URL("../src/worlds.js", import.meta.url), "utf8"), sandbox);
const [xss] = sandbox.window.CineDeckWorlds.toScenes(sanitizeDeck({ scenes: [{ world: "paper", beats: ["<img src=x onerror=alert(1)>"] }] }).deck);
for (const l of ["zh", "en"]) assert.ok(!xss.title[l].includes("<"), `unescaped title (${l})`);
console.log("share-link headline escaped in overview titles");

assert.deepEqual(extractJson('<think>hmm</think>```json\n{"a":1}\n```'), { a: 1 });

await assert.rejects(generateDeck({ topic: "x", lang: "en" }, { apiKey: "" }), (e) => e.code === "no_key");

const sample = sandbox.window.CineDeckExamples.habits;
const mockFetch = async (url, init) => {
  const req = JSON.parse(init.body);
  assert.match(url, /\/chat\/completions$/);
  assert.equal(init.headers.Authorization, "Bearer test-key");
  return new Response(JSON.stringify({ id: "mock-1", model: req.model, usage: { total_tokens: 1 }, choices: [{ message: { content: JSON.stringify(sample) } }] }), { status: 200 });
};
const out = await generateDeck({ topic: "habits", lang: "en" }, { apiKey: "test-key", fetchImpl: mockFetch });
assert.equal(out.deck.scenes.length, 5);
assert.equal(out.deck.meta.source, "gemini");
console.log("mock pipeline ok:", out.meta.model);
console.log("SELFTEST PASS");

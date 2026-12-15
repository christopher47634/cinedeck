(function () {
// CineDeck deck spec — the contract between the Gemini-generated script and the WebGL player.
// Shared by the serverless generator (validation of model output) and the browser player
// (validation of whatever arrives in a share link). build.mjs wraps this file for the browser.

const WORLDS = {
  paper:    "Austere warm paper sheet with ink-dark type. The calm 'boring slide' before the film starts; best as scene 1.",
  ocean:    "Raymarched emerald ocean under a cloud deck that breaks golden over the beats. Calm, scale, letting go, the unknown.",
  dunes:    "Golden-hour desert dunes, the camera gliding low over sand ridges. Journeys, patience, long horizons, scarcity.",
  aurora:   "Aurora curtains over a frozen lake at night, intensifying beat by beat. Wonder, insight, quiet breakthroughs.",
  city:     "Thousands of city blocks rising out of the ground at dusk while the camera pulls back. Growth, scale, systems, markets.",
  swarm:    "Twelve thousand gold particles that move from an ordered grid to a sphere to an open spiral. Networks, people, data, emergence.",
  bars:     "Physical 3D bars rising on a dark reflective floor, one per data point, labelled in place. Use when the scene has real numbers.",
  monolith: "A dark obsidian slab standing in fog while a light beam sweeps across it. A single decision, a thesis, a turning point."
};

const TRANSITIONS = {
  fade: "plain cross-fade",
  flaps: "split-flap board flips",
  fold: "paper page-roll curl",
  tear: "molten paper tear",
  slam: "hard cut with impact",
  "portal-in": "vortex zoom into the next world",
  "portal-out": "vortex pull back out",
  wash: "ink-wash bleed",
  daybreak: "light breaking over the frame",
  line: "prism line curtain",
  iris: "camera iris close/open",
  sweep: "sea-mist sweep"
};

const MOODS = ["dawn", "noon", "dusk", "night", "storm"];
const LAYOUTS = ["tl", "bl", "center"];

const LIMITS = { scenesMin: 3, scenesMax: 7, beatsMin: 1, beatsMax: 3, headline: 90, sub: 160, num: 12, notes: 500, title: 80, dataMin: 2, dataMax: 6, label: 24 };

const str = (v, max) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// Turn anything (model output, decoded share link) into a deck the player can always render.
// Returns { deck, problems } — problems lists what had to be repaired, for logs and evidence.
function sanitizeDeck(input) {
  const problems = [];
  const src = input && typeof input === "object" ? input : {};
  if (src !== input) problems.push("deck was not an object");
  const lang = src.lang === "zh" ? "zh" : "en";
  const deck = { v: 1, lang, title: str(src.title, LIMITS.title) || "Untitled", scenes: [] };
  if (src.audience) deck.audience = str(src.audience, 80);
  if (src.meta && typeof src.meta === "object") {
    deck.meta = {};
    for (const k of ["model", "source", "at", "id"]) if (src.meta[k]) deck.meta[k] = str(src.meta[k], 120);
  }

  const scenes = Array.isArray(src.scenes) ? src.scenes : [];
  if (!Array.isArray(src.scenes)) problems.push("scenes missing");
  let prevTr = null;
  for (const raw of scenes.slice(0, LIMITS.scenesMax)) {
    if (!raw || typeof raw !== "object") { problems.push("non-object scene dropped"); continue; }
    let world = str(raw.world, 20).toLowerCase();
    if (!WORLDS[world]) { problems.push(`unknown world "${world}" -> monolith`); world = "monolith"; }

    const beats = [];
    for (const b of (Array.isArray(raw.beats) ? raw.beats : []).slice(0, LIMITS.beatsMax)) {
      const beat = typeof b === "string" ? { h: b } : b && typeof b === "object" ? b : null;
      if (!beat) continue;
      const h = str(beat.h ?? beat.headline, LIMITS.headline);
      if (!h) continue;
      const out = { h };
      const sub = str(beat.sub, LIMITS.sub); if (sub) out.sub = sub;
      const num = str(beat.num, LIMITS.num); if (num) out.num = num;
      const notes = str(beat.notes, LIMITS.notes); if (notes) out.notes = notes;
      beats.push(out);
    }
    if (!beats.length) { problems.push("scene without headlines dropped"); continue; }

    const scene = { world, beats };
    let data = null;
    if (Array.isArray(raw.data)) {
      data = raw.data
        .map((d) => ({ label: str(d && d.label, LIMITS.label), value: Number(d && d.value) }))
        .filter((d) => d.label && Number.isFinite(d.value) && d.value >= 0)
        .slice(0, LIMITS.dataMax);
    }
    if (world === "bars") {
      if (!data || data.length < LIMITS.dataMin) { problems.push("bars without usable data -> city"); scene.world = "city"; }
      else { scene.data = data; const unit = str(raw.unit, 10); if (unit) scene.unit = unit; }
    }
    const mood = str(raw.mood, 10).toLowerCase();
    if (MOODS.includes(mood)) scene.mood = mood;
    const layout = str(raw.layout, 8).toLowerCase();
    if (LAYOUTS.includes(layout)) scene.layout = layout;

    let tr = str(raw.enterWith ?? raw.transition, 12).toLowerCase();
    if (!TRANSITIONS[tr]) tr = "fade";
    if (tr === prevTr) { // engine rule: never repeat a transition back to back
      tr = Object.keys(TRANSITIONS).find((t) => t !== prevTr && !deck.scenes.some((s) => s.enterWith === t)) || "fade";
      problems.push("repeated transition replaced");
    }
    scene.enterWith = prevTr = tr;
    deck.scenes.push(scene);
  }
  if (deck.scenes.length < LIMITS.scenesMin) problems.push(`only ${deck.scenes.length} usable scenes`);
  return { deck, problems };
}

function isPlayable(deck) {
  return deck && Array.isArray(deck.scenes) && deck.scenes.length >= 1;
}

// Share links carry the whole deck: no database, links never expire.
function encodeDeck(deck) {
  const bytes = new TextEncoder().encode(JSON.stringify(deck));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeDeck(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

window.CineDeckSchema = { WORLDS, TRANSITIONS, MOODS, LAYOUTS, LIMITS, str, sanitizeDeck, isPlayable, encodeDeck, decodeDeck };
})();

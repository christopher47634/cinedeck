// Builds public/play.html from the unmodified cinematic-webgl-ppt engine template (pre-existing work,
// vendored in vendor/engine-template.html) plus the CineDeck layer in src/ (this week's work).
// The engine's §1 audio, §2 deck engine + 12 transitions, §3 ocean starter and §5 UI chrome are
// kept byte-for-byte; CineDeck only swaps the title and injects its scripts between §3 and §5.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = path.dirname(new URL(import.meta.url).pathname);
const rel = (...p) => path.join(root, ...p);
const tpl = fs.readFileSync(rel("vendor/engine-template.html"), "utf8");
const out = rel("public");
fs.mkdirSync(rel("public/cinedeck"), { recursive: true });

const SEP = "// ============================================================================\n// §5";
const at5 = tpl.indexOf(SEP);
if (at5 < 0 || !tpl.includes("window.SCENES_PART_2 = [];")) throw new Error("engine template layout changed; update build.mjs");

const ver = crypto.createHash("sha1").update(
  ["src/worlds.js", "src/boot.js", "src/examples.js", "src/player.css", "lib/schema.mjs"].map((f) => fs.readFileSync(rel(f))).join("")
).digest("hex").slice(0, 10);

const inject = `
// ---- CineDeck layer (scenes come from the share link, see /cinedeck/boot.js) ----
  </script>
  <script src="/cinedeck/schema.js?v=${ver}"></script>
  <script src="/cinedeck/examples.js?v=${ver}"></script>
  <script src="/cinedeck/worlds.js?v=${ver}"></script>
  <script src="/cinedeck/boot.js?v=${ver}"></script>
  <script>
`;
let html = tpl.slice(0, at5) + inject + tpl.slice(at5);
html = html.replace("<title>Cinematic WebGL Presentation</title>",
  `<title>CineDeck</title>
  <meta name="description" content="A cinematic WebGL presentation made with CineDeck.">
  <meta name="generator" content="CineDeck on the cinematic-webgl-ppt engine">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/cinedeck/player.css?v=${ver}">`);
fs.writeFileSync(path.join(out, "play.html"), html);

// lib/schema.mjs -> browser global (single source of truth for validation)
const schema = fs.readFileSync(rel("lib/schema.mjs"), "utf8").replace(/^export /gm, "");
const names = [...schema.matchAll(/^(?:const|function) (\w+)/gm)].map((m) => m[1]);
fs.writeFileSync(path.join(out, "cinedeck/schema.js"),
  `(function () {\n${schema}\nwindow.CineDeckSchema = { ${names.join(", ")} };\n})();\n`);
for (const f of ["worlds.js", "boot.js", "examples.js", "player.css"]) fs.copyFileSync(rel("src", f), path.join(out, "cinedeck", f));

console.log(`built public/play.html (${(html.length / 1024).toFixed(0)} KB, layer v${ver})`);

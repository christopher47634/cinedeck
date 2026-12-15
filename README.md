# CineDeck

Type a topic, get a cinematic real-time WebGL presentation told in scenes and beats, with one share link that opens anywhere without logging in.

- **Generation runs on Google Gemini (free tier).** `lib/generate.mjs` sends the topic to Gemini (default `gemini-3.5-flash`, then `gemini-3.5-flash-lite` as fallback) through Google's OpenAI-compatible endpoint and gets a JSON storyboard back. There is no template fallback: if Gemini does not answer, no deck is made.
- **The link is the deck.** The validated storyboard is base64url-packed into `/play?d=…`. No database and no accounts, and links don't expire.
- **Player.** `public/play.html` is built from the unmodified `cinematic-webgl-ppt` engine template plus the CineDeck layer in `src/`.

## Prior work vs. new work (Merry Shipmas 2026)

| Prior work (reused unchanged) | New this week |
| --- | --- |
| `vendor/engine-template.html`: cinematic-webgl-ppt engine (Three.js r160 deck runtime, 12 GLSL transitions, procedural Web Audio, deck UI, raymarched ocean starter), from commit `d81ba5a` | `lib/`: Gemini generator, prompt, deck schema/validator · `src/worlds.js`: 7 new parametric worlds (paper, dunes, aurora, monolith, city, swarm, bars) plus the engine's ocean wrapped as an 8th · `src/boot.js`: share-link player · `public/index.html`: site · `api/`: serverless endpoints · `build.mjs` |

Built with help from Claude Code (Anthropic). Storyboards at runtime come only from Google Gemini.

## Run

```bash
node build.mjs                      # builds public/play.html + public/cinedeck/*
node scripts/selftest.mjs           # offline pipeline test (mock upstream)
GEMINI_API_KEY=… node scripts/dev-server.mjs   # http://127.0.0.1:4317
GEMINI_API_KEY=… node scripts/gen-evidence.mjs "topic" en   # real Gemini call -> ../evidence/
```

Deploy: a Vercel project with root `app/`. Set `GEMINI_API_KEY` as a sensitive env var (optional: `GEMINI_MODEL`, `GEMINI_BASE_URL`). Static files are served from `public/`, functions from `api/`.

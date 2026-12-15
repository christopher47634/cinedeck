// GET /api/health -> whether generation is wired up (never reveals the key itself)
import { MODELS, GEMINI_BASE } from "../lib/generate.mjs";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ ok: true, generator: "google-gemini", base: GEMINI_BASE, models: MODELS, keyConfigured: Boolean(process.env.GEMINI_API_KEY) });
}

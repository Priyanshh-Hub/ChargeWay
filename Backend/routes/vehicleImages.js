const express = require("express");
const { verifyToken } = require("../middleware/auth");
const { vehiclePhotoLimiter } = require("../middleware/rateLimiter");
const logger = require("../utils/logger");

const router = express.Router();

// Both routes below proxy https://carimagesapi.com server-side so
// CI_API_KEY / CI_API_SECRET never reach the browser. Their docs
// (https://carimagesapi.com/docs) show:
//   GET /image?make=&model=&year=&width=&format=&api_key=       (2D photo)
//   GET /api/v1/vehicles/{make}/{model}/{gen}/model?api_key=&api_secret=&redirect=0   (3D GLB model)
// The 2D endpoint's browser-side (JS loader) usage signs URLs with
// api_secret + expires + an HMAC-SHA256 `sig` — that scheme exists so a
// PAGE can hit their CDN directly without round-tripping your server.
// Since every request here already goes through this backend, there's no
// need to compute that signature: we call their API directly with our
// key/secret server-side, which their docs list as valid for the 3D
// model endpoint ("Server-side auth") and is the simpler, more reliable
// path for the image endpoint too.

const CI_BASE = "https://carimagesapi.com";

function ciConfigured() {
  return Boolean(process.env.CI_API_KEY);
}

// ── helpers ───────────────────────────────────────────────────
// Only plain vehicle names are allowed through to the upstream API.
const NAME_RE = /^[\p{L}\p{N} .\-+/()]{1,60}$/u;
const validName = (v) => typeof v === "string" && NAME_RE.test(v);
const validYear = (v) => v === undefined || /^(19|20)\d{2}$/.test(String(v));

// Never let our credentials appear in anything sent to the browser.
function redact(value) {
  let text = typeof value === "string" ? value : JSON.stringify(value);
  for (const secret of [process.env.CI_API_KEY, process.env.CI_API_SECRET]) {
    if (secret) text = text.split(secret).join("[redacted]");
  }
  return text;
}

// Small in-memory cache so repeated renders of the same car don't burn quota.
const PHOTO_TTL = 60 * 60 * 1000;
const PHOTO_MAX = 100;
const photoCache = new Map(); // key -> { at, type, buf } | { at, miss: true }

async function getPhoto({ brand, model, year }) {
  const key = [brand, model, year || ""].join("|").toLowerCase();
  const hit = photoCache.get(key);
  if (hit && Date.now() - hit.at < PHOTO_TTL) return hit;

  const url = new URL(`${CI_BASE}/image`);
  url.searchParams.set("make", brand);
  if (model) url.searchParams.set("model", model);
  if (year) url.searchParams.set("year", year);
  url.searchParams.set("width", "800");
  url.searchParams.set("format", "webp");
  url.searchParams.set("api_key", process.env.CI_API_KEY);

  let entry = { at: Date.now(), miss: true };
  try {
    const r = await fetch(url.toString(), { signal: AbortSignal.timeout(6000) });
    const type = r.headers.get("content-type") || "";
    if (r.ok && type.startsWith("image/")) {
      entry = { at: Date.now(), type, buf: Buffer.from(await r.arrayBuffer()) };
    } else {
      logger.warn(`Car Images API returned ${r.status} (${type || "no content-type"}) for ${brand} ${model}`);
    }
  } catch (err) {
    logger.warn({ err: redact(String(err?.message || err)) }, "Car Images API request failed");
  }
  if (photoCache.size >= PHOTO_MAX) photoCache.delete(photoCache.keys().next().value);
  photoCache.set(key, entry);
  return entry;
}

// GET /api/vehicle-images?brand=Tata&model=Nexon%20EV&year=2024
// Returns a RELATIVE url to our own /photo proxy below — never the upstream
// URL, which carries the API key.
router.get("/", verifyToken, async (req, res) => {
  if (!ciConfigured()) return res.json({ imageUrl: null, configured: false });
  const { brand, model, year } = req.query;
  if (!brand) return res.status(400).json({ error: "brand is required." });
  if (!validName(brand) || (model && !validName(model)) || !validYear(year)) {
    return res.status(400).json({ error: "Invalid vehicle details." });
  }
  const photo = await getPhoto({ brand, model, year });
  if (photo.miss) return res.json({ imageUrl: null, configured: true });
  const qs = new URLSearchParams({ brand, ...(model ? { model } : {}), ...(year ? { year } : {}) });
  res.json({ imageUrl: `/api/vehicle-images/photo?${qs.toString()}`, configured: true });
});

// GET /api/vehicle-images/photo?brand=&model=&year=
// Public on purpose (an <img> tag can't send a JWT) but harmless: it only
// streams a car picture, validates its inputs, is rate-limited per IP and
// cached. The upstream key stays on the server.
router.get("/photo", vehiclePhotoLimiter, async (req, res) => {
  if (!ciConfigured()) return res.status(404).end();
  const { brand, model, year } = req.query;
  if (!validName(brand) || (model && !validName(model)) || !validYear(year)) return res.status(400).end();
  const photo = await getPhoto({ brand, model, year });
  if (photo.miss) return res.status(404).end();
  res.set({ "Content-Type": photo.type, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" });
  res.send(photo.buf);
});

// GET /api/vehicle-images/3d-model?brand=Tata&model=Nexon%20EV&gen=1
// Returns a real GLB 3D model URL when their dataset has one for this
// vehicle — genuinely a 3D model file, not a simulated spin through 2D
// photos. Falls back cleanly (modelUrl: null) when unavailable, so
// Vehicle360Viewer.jsx can drop back to the photo-angle spin viewer.
router.get("/3d-model", verifyToken, async (req, res) => {
  if (!process.env.CI_API_KEY || !process.env.CI_API_SECRET) {
    return res.json({ modelUrl: null, configured: false });
  }

  const { brand, model, gen } = req.query;
  if (!brand || !model) return res.status(400).json({ error: "brand and model are required." });
  if (!validName(brand) || !validName(model) || (gen && !/^\d{1,2}$/.test(String(gen)))) {
    return res.status(400).json({ error: "Invalid vehicle details." });
  }
  const wantDebug = req.query.debug === "1"; // adds a redacted copy of what the API said

  try {
    // `gen` (generation) isn't tracked in ChargeWay's catalog, so default to "1".
    // If your account's dataset uses different generation numbers, adjust here.
    const genSegment = gen || "1";
    const url = new URL(`${CI_BASE}/api/v1/vehicles/${encodeURIComponent(brand)}/${encodeURIComponent(model)}/${encodeURIComponent(genSegment)}/model`);
    url.searchParams.set("api_key", process.env.CI_API_KEY);
    url.searchParams.set("api_secret", process.env.CI_API_SECRET);
    url.searchParams.set("redirect", "0"); // JSON response with the model URL, not a 302

    const response = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
    const bodyText = await response.text();
    const debug = wantDebug ? { upstreamStatus: response.status, body: redact(bodyText).slice(0, 2000) } : undefined;
    if (!response.ok) return res.json({ modelUrl: null, configured: true, debug });

    let data = {};
    try { data = JSON.parse(bodyText); } catch { /* non-JSON body: shown in debug */ }
    // Field name isn't confirmed from public docs, so check the plausible candidates.
    // `debug.body` shows what actually came back so this line can be corrected.
    const modelUrl = data.modelUrl || data.model_url || data.url || data.glb || null;

    // Safety: never hand the browser a URL that embeds our credentials.
    const leaks = modelUrl && [process.env.CI_API_KEY, process.env.CI_API_SECRET].some(k => k && String(modelUrl).includes(k));
    if (leaks) {
      logger.error("Car Images API returned a model URL containing credentials; withheld from client.");
      return res.json({ modelUrl: null, configured: true, debug: wantDebug ? { ...debug, note: "Model URL withheld: it embeds API credentials. Needs a server-side file proxy." } : undefined });
    }
    res.json({ modelUrl, watermarked: !!data.watermarked, fallback: !!data.fallback, configured: true, debug: modelUrl ? undefined : debug });
  } catch (err) {
    logger.warn({ err: redact(String(err?.message || err)) }, "Car Images API 3D model request failed");
    res.json({ modelUrl: null, configured: true, debug: wantDebug ? { error: redact(String(err?.message || err)) } : undefined });
  }
});

module.exports = router;

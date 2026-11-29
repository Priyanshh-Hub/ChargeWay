/**
 * ChargeWay Backend — server.js
 * App setup and server start only.
 */

const express = require("express");
const cors    = require("cors");
const dotenv  = require("dotenv");
const fs      = require("fs");
const cookieParser = require("cookie-parser");
const pinoHttp = require("pino-http");

// Load Backend/.env no matter which folder the server is started from.
// (Plain dotenv.config() reads ./.env relative to the launch directory, so
// starting from the project root or a host's default cwd silently ignores
// your keys.)
dotenv.config({ path: require("path").join(__dirname, ".env") });

const { connectDB } = require("./config/db");
const logger = require("./utils/logger");
const { DEFAULT_DEV_SECRET } = require("./middleware/auth");

// Defensive require — if `npm install` hasn't been re-run after a code
// update that added this dependency, this would otherwise crash the
// entire server at startup with an opaque "Cannot find module" error
// before a single log line is written. Same pattern already used below
// for the optional `upload` middleware.
let helmet = null;
try { helmet = require("helmet"); } catch (e) {
  logger.warn("helmet is not installed — secure headers disabled. Run `npm install` in Backend/ to fix this.");
}

const isProduction = process.env.NODE_ENV === "production";

// Refuse to boot in production with the source-code-visible default JWT
// secret — that would let anyone forge a valid token (including one
// claiming role: "Admin") without ever touching the database. This check
// only ever blocks production; local dev keeps working with the fallback
// so a missing .env doesn't stop someone from just trying the app out.
if (isProduction && (!process.env.JWT_SECRET || process.env.JWT_SECRET === DEFAULT_DEV_SECRET)) {
  logger.error("Refusing to start in production: JWT_SECRET is not set (or is still the default). Set a long random JWT_SECRET in the environment.");
  process.exit(1);
}

// ── Routes ───────────────────────────────────────────────────
const authRoutes      = require("./routes/auth");
const userRoutes      = require("./routes/users");
const stationRoutes   = require("./routes/stations");
const bookingRoutes   = require("./routes/bookings");
const analyticsRoutes = require("./routes/analytics");
const reportRoutes    = require("./routes/report");
const seedRoute       = require("./routes/seed");
const reviewRoutes    = require("./routes/reviews");
const paymentRoutes   = require("./routes/payments");
const supportRoutes   = require("./routes/support");
const notificationRoutes = require("./routes/notifications");
const platformConfigRoutes = require("./routes/platformConfig");
const vehicleImagesRoutes = require("./routes/vehicleImages");
const faultRoutes = require("./routes/faults");
const invitationRoutes = require("./routes/invitations");
const agreementRoutes = require("./routes/agreements");
const franchiseLeadRoutes = require("./routes/franchiseLeads");
const waitlistRoutes = require("./routes/waitlist");

// ── App Setup ────────────────────────────────────────────────
const app = express();

// Behind a host's reverse proxy (Render, Railway, Nginx...) req.ip is the proxy's
// address unless Express is told to trust X-Forwarded-For. Without this, every
// IP-based rate limiter would treat all visitors as one person.
// TRUST_PROXY = number of proxy hops (default 1 in production, off in dev).
if (process.env.NODE_ENV === "production" || process.env.TRUST_PROXY) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY || 1));
}

// Set ALLOWED_ORIGINS in .env (comma-separated) for production, e.g.
// ALLOWED_ORIGINS=https://app.chargeway.com,https://chargeway.com
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map(o => o.trim())
  : ["http://localhost:3000", "http://localhost:5173", "http://localhost:5174"];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
// Secure headers (X-Content-Type-Options, X-Frame-Options, HSTS, etc — see
// beta_model.txt §41 "API security: secure headers"). CSP and the
// cross-origin isolation headers are tuned off/relaxed below: this backend
// is a JSON API plus a static /uploads image server consumed by a frontend
// on a different origin/port, not a browser-navigated HTML site, so a
// default CSP would protect nothing and default COEP/CORP would actively
// break the frontend's <img src> tags pointing at /uploads.
app.use(helmet ? helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
}) : (req, res, next) => next());
// gzip/brotli-style compression: JSON lists (stations, bookings, insights) shrink ~5-10x.
app.use(require("compression")({ threshold: 1024 }));
app.use(cookieParser());
app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === "/api/health" } }));
// The webhook signature is computed over the EXACT bytes Razorpay sent, so
// keep a copy of the raw body for that one route.
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, buf) => { if (req.originalUrl.startsWith("/api/payments/webhook")) req.rawBody = buf; },
}));
app.use(express.urlencoded({ extended: true }));

// Serve uploaded images
if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");
app.use("/uploads", express.static("uploads"));

app.get("/api/health", (req, res) => res.json({ status: "ok", db: require("mongoose").connection.readyState === 1 ? "connected" : "connecting", uptime: process.uptime() }));

const mongoose = require("mongoose");
// While the DB is down, return a clear 503 instead of hanging requests.
app.use("/api", (req, res, next) => {
  if (req.path === "/health" || mongoose.connection.readyState === 1) return next();
  res.status(503).json({ error: "Database is not connected yet. Please retry in a few seconds.", code: "DB_UNAVAILABLE" });
});

// ── Mount Routes ─────────────────────────────────────────────
app.use("/api/auth",      require("./routes/emailOtp"));   // send-otp / verify-otp (before authRoutes)
app.use("/api/auth",      authRoutes);
app.use("/api/mail",      require("./routes/mail"));
app.use("/api/user",      userRoutes);
app.use("/api/users",     userRoutes);
app.use("/api/stations",  stationRoutes);
app.use("/api/bookings",  bookingRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/insights",  require("./routes/insights"));
app.use("/api/report",    reportRoutes);
app.use("/api/reviews",   reviewRoutes);
app.use("/api/payments",  paymentRoutes);
app.use("/api/support",   supportRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/platform-config", platformConfigRoutes);
app.use("/api/vehicle-images", vehicleImagesRoutes);
app.use("/api/faults", faultRoutes);
app.use("/api/invitations", invitationRoutes);
app.use("/api/agreements", agreementRoutes);
app.use("/api/settlements", require("./routes/settlements"));
app.use("/api/franchise-leads", franchiseLeadRoutes);
app.use("/api/waitlist", waitlistRoutes);
app.use("/api/fleet", require("./routes/fleet"));
app.use("/api/station-plans", require("./routes/stationPlans"));
app.use("/api/partner-dashboard", require("./routes/partnerDashboard"));
app.use("/api",           seedRoute);

// ── Centralized error handler (catches anything a route forgot to try/catch) ──
app.use((err, req, res, next) => {
  logger.error({ err }, "Unhandled error");
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

// ── Start ─────────────────────────────────────────────────────
// Start listening FIRST, then connect to MongoDB in the background.
// Render marks a deploy failed if the service doesn't open its port in time;
// previously a slow/blocked MongoDB meant the port never opened and the
// process exited, so you only ever saw "deploy failed / exited with status 1".
// Now the API comes up immediately, /api/health shows the DB state, and the
// server keeps retrying MongoDB instead of dying.
const PORT = process.env.PORT || 5000;

app.listen(PORT, "0.0.0.0", () => {
  logger.info(`🚀 ChargeWay API listening on port ${PORT}`);
  connectWithRetry();
});

async function connectWithRetry() {
  try {
    await connectDB();
    await require("./utils/ensureAdmin").ensureAdmin();
    require("./utils/settlementRunner").startSettlementScheduler();
    startReservationSweep();
  } catch (err) {
    logger.error("MongoDB not reachable yet — retrying in 15s. Check MONGO_URI (Render → Environment) and Atlas → Network Access (allow 0.0.0.0/0).");
    setTimeout(connectWithRetry, 15000);
  }
}

// Release expired reservations / no-shows every minute, not only when somebody
// happens to browse stations. (On a sleeping free-tier host the timer pauses too,
// but the lazy release in routes/bookings.js still runs on the first request.)
let sweepTimer = null;
function startReservationSweep() {
  if (sweepTimer) return;
  const { releaseExpiredReservations } = require("./utils/bookingExpiry");
  const completeFinished = () => require("./routes/bookings").completeFinishedSessions().catch(() => {});
  sweepTimer = setInterval(() => { releaseExpiredReservations().catch(() => {}); completeFinished(); }, 60 * 1000);
  sweepTimer.unref?.();
  releaseExpiredReservations().catch(() => {});
  completeFinished();
}

/**
 * Email verification by 6-digit code, done BEFORE an account exists.
 *   POST /api/auth/send-otp    { email, name? }   -> emails a code
 *   POST /api/auth/verify-otp  { email, otp }     -> { proof }  (30-minute signed token)
 * /api/auth/register then requires that proof, so nobody can register an address they don't own.
 */
const express = require("express");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const { RateLimiterMemory } = require("rate-limiter-flexible");
const EmailOtp = require("../models/EmailOtp");
const User = require("../models/User");
const { JWT_SECRET } = require("../middleware/auth");
const { sendEmail } = require("../utils/mailer");

const router = express.Router();
const isProd = process.env.NODE_ENV === "production";

const OTP_TTL_MS = 10 * 60 * 1000, RESEND_COOLDOWN_MS = 45 * 1000, MAX_ATTEMPTS = 5, MAX_SENDS_PER_HOUR = 5;
const ipLimiter = new RateLimiterMemory({ keyPrefix: "otp_ip", points: 20, duration: 60 * 60 });

const hashCode = (email, code) => crypto.createHmac("sha256", JWT_SECRET).update(`${email}:${code}`).digest("hex");
const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.");
const normalise = (e) => String(e || "").trim().toLowerCase();

function signProof(email) { return jwt.sign({ email, purpose: "email-verified" }, JWT_SECRET, { expiresIn: "30m" }); }
function verifyProof(proof, email) {
  try {
    const p = jwt.verify(String(proof || ""), JWT_SECRET);
    return p.purpose === "email-verified" && p.email === normalise(email);
  } catch { return false; }
}

router.post("/send-otp", async (req, res) => {
  try {
    try { await ipLimiter.consume(req.ip); } catch { return res.status(429).json({ error: "Too many code requests. Please try again in an hour.", code: "RATE_LIMITED" }); }

    const parsed = emailSchema.safeParse(req.body?.email);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const email = parsed.data;

    if (await User.findOne({ email }).select("_id")) {
      return res.status(409).json({ error: "An account with this email already exists. Try signing in.", code: "EMAIL_EXISTS" });
    }

    const now = Date.now();
    let row = await EmailOtp.findOne({ email });
    if (row) {
      const wait = RESEND_COOLDOWN_MS - (now - row.lastSentAt.getTime());
      if (wait > 0) return res.status(429).json({ error: `Please wait ${Math.ceil(wait / 1000)}s before asking for another code.`, code: "COOLDOWN", retryAfterSec: Math.ceil(wait / 1000) });
      const inWindow = now - row.windowStart.getTime() < 60 * 60 * 1000;
      if (inWindow && row.sentCount >= MAX_SENDS_PER_HOUR) return res.status(429).json({ error: "Too many codes requested for this email. Try again in an hour.", code: "RATE_LIMITED" });
      if (!inWindow) { row.windowStart = new Date(now); row.sentCount = 0; }
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    if (!row) row = new EmailOtp({ email, codeHash: "x", expiresAt: new Date() });
    row.codeHash = hashCode(email, code);
    row.expiresAt = new Date(now + OTP_TTL_MS);
    row.attempts = 0;
    row.sentCount = (row.sentCount || 0) + 1;
    row.lastSentAt = new Date(now);
    await row.save();

    const name = String(req.body?.name || "").trim().split(/\s+/)[0] || "there";
    const result = await sendEmail({
      to: email, kind: "otp", form: "otp", event: "otp",
      subject: "Your ChargeWay verification code",
      text: `Hi ${name},\n\nUse this code to verify your email and finish creating your ChargeWay account. It's valid for 10 minutes.\n\nIf you didn't ask for this, you can safely ignore this email. Never share this code with anyone.`,
      bigCode: code,
      footer: "ChargeWay will never ask you for this code by phone or chat.",
      fields: { otp: code, name },
    });

    res.json({
      sent: result.delivered, channel: result.channel, reachesInbox: result.toRecipient,
      expiresInSec: OTP_TTL_MS / 1000, resendAfterSec: RESEND_COOLDOWN_MS / 1000,
      ...(result.delivered ? {} : { warning: "We couldn't send the email right now. Please try again in a moment." }),
      ...(!isProd && { devOtp: code }),   // local development only
    });
  } catch (err) { res.status(500).json({ error: "Couldn't send the code. Please try again." }); }
});

router.post("/verify-otp", async (req, res) => {
  try {
    const parsed = emailSchema.safeParse(req.body?.email);
    const otp = String(req.body?.otp || "").trim();
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({ error: "Enter the 6-digit code." });
    const email = parsed.data;

    const row = await EmailOtp.findOne({ email });
    if (!row || row.expiresAt.getTime() < Date.now()) return res.status(400).json({ error: "That code has expired. Request a new one.", code: "OTP_EXPIRED" });
    if (row.attempts >= MAX_ATTEMPTS) return res.status(429).json({ error: "Too many wrong attempts. Request a new code.", code: "OTP_LOCKED" });

    const a = Buffer.from(hashCode(email, otp)), b = Buffer.from(row.codeHash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      row.attempts += 1; await row.save();
      const left = MAX_ATTEMPTS - row.attempts;
      return res.status(400).json({ error: left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.` : "Too many wrong attempts. Request a new code.", code: "OTP_WRONG" });
    }
    await EmailOtp.deleteOne({ _id: row._id });          // single use
    res.json({ verified: true, proof: signProof(email) });
  } catch (err) { res.status(500).json({ error: "Couldn't verify the code. Please try again." }); }
});

module.exports = router;
module.exports.verifyProof = verifyProof;

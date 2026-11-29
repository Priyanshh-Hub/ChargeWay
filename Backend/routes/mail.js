const express = require("express");
const mongoose = require("mongoose");
const { verifyToken, requireRole } = require("../middleware/auth");
const MailLog = require("../models/MailLog");
const User = require("../models/User");
const Station = require("../models/Station");
const FranchiseLead = require("../models/FranchiseLead");
const { buildDraft, EVENTS } = require("../utils/emailDrafts");
const { sendEmail, directConfigured, brevoConfigured, flag, OTP_FORM, UPDATES_FORM } = require("../utils/mailer");

const router = express.Router();
const admin = [verifyToken, requireRole("Admin")];
const validId = (id) => mongoose.Types.ObjectId.isValid(id);

// Resolve WHO an event is about and WHAT the draft needs, from the database.
async function resolve(event, q) {
  const id = q.refId;
  if (!validId(id)) return { error: "Missing or invalid reference." };

  if (event === "lead.stage" || event === "lead.received") {
    const lead = await FranchiseLead.findById(id).lean();
    if (!lead) return { error: "Enquiry not found." };
    const station = lead.stationId ? await Station.findById(lead.stationId).select("name").lean() : null;
    return { to: lead.email, ctx: { name: lead.name, city: lead.city, interest: lead.interest, stage: q.stage || lead.status, stationName: station?.name, reason: q.reason } };
  }
  if (event.startsWith("station.")) {
    const st = await Station.findById(id).lean();
    if (!st) return { error: "Station not found." };
    const mgr = st.managerId ? await User.findById(st.managerId).select("name email").lean() : null;
    if (!mgr) return { error: "This station has no manager with an email address." };
    return { to: mgr.email, ctx: { name: mgr.name, stationName: st.name, reason: q.reason } };
  }
  if (event.startsWith("user.")) {
    const u = await User.findById(id).select("name email").lean();
    if (!u) return { error: "User not found." };
    return { to: u.email, ctx: { name: u.name, reason: q.reason } };
  }
  if (event.startsWith("settlement.")) {
    const S = require("../models/Settlement");
    const s = await S.findById(id).lean();
    if (!s) return { error: "Statement not found." };
    const u = s.partnerUserId ? await User.findById(s.partnerUserId).select("name email").lean() : null;
    if (!u) return { error: "This statement has no partner with an email address." };
    return { to: u.email, ctx: { name: u.name, number: s.number, stationName: s.stationName, reason: q.reason, reference: q.reference } };
  }
  if (event.startsWith("agreement.")) {
    const A = require("../models/RevenueShareAgreement");
    const a = await A.findById(id).populate("stationId", "name").lean();
    if (!a) return { error: "Agreement not found." };
    const u = await User.findById(a.partnerId).select("name email").lean();
    if (!u) return { error: "This agreement has no partner with an email address." };
    return { to: u.email, ctx: { name: u.name, stationName: a.stationId?.name, partnerPct: a.partnerPct, reason: q.reason } };
  }
  return { error: "Unknown event." };
}

// GET /api/mail/draft?event=lead.stage&refId=...&stage=Qualified   (Admin)
router.get("/draft", ...admin, async (req, res) => {
  try {
    const event = String(req.query.event || "");
    if (!EVENTS.includes(event)) return res.status(400).json({ error: "Unknown email type." });
    const r = await resolve(event, req.query);
    if (r.error) return res.status(404).json({ error: r.error });
    const me = await User.findById(req.user.id).select("name").lean();
    const draft = buildDraft(event, { ...r.ctx, adminName: me?.name });
    res.json({ event, to: r.to, subject: draft.subject, body: draft.body, channel: channelInfo() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

function channelInfo() {
  const smtp = directConfigured();
  return {
    smtp,
    formspree: true,
    reachesRecipient: smtp || flag(process.env.FORMSPREE_AUTOREPLY),
    note: smtp ? `Emails go straight to the recipient's inbox (${brevoConfigured() ? "Brevo" : "SMTP"}).`
      : flag(process.env.FORMSPREE_AUTOREPLY) ? "Sent through Formspree with Auto Response to the recipient."
      : "No Brevo/SMTP set up: messages go to your Formspree inbox, and the recipient is NOT emailed. See EMAIL_SETUP.md.",
  };
}

// GET /api/mail/status  (Admin) — what is configured
router.get("/status", ...admin, (req, res) => {
  res.json({ ...channelInfo(), otpForm: OTP_FORM(), updatesForm: UPDATES_FORM(), from: process.env.EMAIL_FROM || null });
});

// POST /api/mail/test  (Admin) — sends a test to the admin's own address through both forms
router.post("/test", ...admin, async (req, res) => {
  try {
    const me = await User.findById(req.user.id).select("email name");
    const otp = await sendEmail({ to: me.email, kind: "test", form: "otp", event: "test.otp", subject: "ChargeWay test: verification channel", text: "This is a test of the verification-code channel.", bigCode: "123456", sentBy: me._id });
    const upd = await sendEmail({ to: me.email, kind: "test", form: "updates", event: "test.updates", subject: "ChargeWay test: updates channel", text: "This is a test of the enquiry-updates channel.", sentBy: me._id });
    res.json({ to: me.email, otp, updates: upd, channel: channelInfo() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/mail/log?page=1&kind=admin  (Admin)
router.get("/log", ...admin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1), limit = 25;
    const filter = {};
    if (["otp", "auto", "admin", "system", "test"].includes(req.query.kind)) filter.kind = req.query.kind;
    if (["sent", "failed", "skipped"].includes(req.query.status)) filter.status = req.query.status;
    const [rows, total, failed] = await Promise.all([
      MailLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("sentBy", "name").lean(),
      MailLog.countDocuments(filter),
      MailLog.countDocuments({ status: "failed", createdAt: { $gte: new Date(Date.now() - 7 * 864e5) } }),
    ]);
    res.json({ rows, total, page, pages: Math.max(1, Math.ceil(total / limit)), failedLast7Days: failed });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;

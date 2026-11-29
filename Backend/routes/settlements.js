const express = require("express");
const mongoose = require("mongoose");
const { ownerQuery, isOwner } = require("../utils/stationAccess");
const router = express.Router();
const Settlement = require("../models/Settlement");
const Booking = require("../models/Booking");
const Station = require("../models/Station");
const { nextSequence } = require("../models/Counter");
const { verifyToken, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");
const { createNotification } = require("../utils/notify");
const RevenueShareAgreement = require("../models/RevenueShareAgreement");
const { generateStatements, runScheduledSettlements } = require("../utils/settlementRunner");

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const inr = (n) => `₹${Math.abs(r2(n)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const parseDay = (s, endOfDay = false) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  if (isNaN(d)) return null;
  return endOfDay ? new Date(d.getTime() + 86400000) : d;     // `to` is inclusive of that whole day
};

// What a statement says in one human sentence.
const describe = (s) => s.netPayable > 0 ? `Chargeway pays you ${inr(s.netPayable)}`
  : s.netPayable < 0 ? `You pay Chargeway ${inr(s.netPayable)} (cash you collected at the station)` : "Nothing is owed either way";

// ── POST /api/settlements/generate (Admin) ───────────────────────────
// Builds a Draft statement per partner station for the period from COMPLETED,
// PAID bookings that are not already in any statement. Safe to run twice:
// a booking is claimed with an atomic updateMany (settlementId must still be
// null), so it can never land in two statements.
router.post("/generate", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const from = parseDay(req.body.from), to = parseDay(req.body.to, true);
    if (!from || !to || to <= from) return res.status(400).json({ error: "Choose a valid period (from / to dates)." });
    if ((to - from) / 86400000 > 400) return res.status(400).json({ error: "Period is too long (max ~13 months)." });
    if (to.getTime() > Date.now() + 86400000) return res.status(400).json({ error: "The period can't end in the future." });

    if (req.body.stationId && !validId(req.body.stationId)) return res.status(400).json({ error: "Invalid station." });
    const { created, skipped } = await generateStatements({ from, to, stationId: req.body.stationId, createdBy: req.user.id, generatedBy: "admin" });
    await logAudit({ actor: req.user, action: "settlement.generate", targetType: "Settlement", details: `Generated ${created.length} statement(s) for ${req.body.from} → ${req.body.to}` });
    res.status(201).json({ created, skipped });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/settlements/run-scheduled (Admin) ──────────────────────
// Runs the same job the scheduler runs automatically, right now. Safe to call
// repeatedly: a period that already has a statement is skipped.
router.post("/run-scheduled", verifyToken, requireRole("Admin"), async (req, res) => {
  try { res.json(await runScheduledSettlements(new Date())); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/settlements ─────────────────────────────────────────────
// Admin: everything.  Manager: their own stations, never Drafts or Voids.
router.get("/", verifyToken, requireRole("Admin", "Station Manager"), async (req, res) => {
  try {
    const q = {};
    if (req.user.role === "Station Manager") {
      const mine = await Station.find(ownerQuery(req.user.id)).select("_id");
      q.stationId = { $in: mine.map(s => s._id) };
      q.status = { $in: ["Approved", "Paid", "Disputed"] };
    } else if (["Draft", "Approved", "Paid", "Disputed", "Void"].includes(req.query.status)) q.status = req.query.status;
    const list = await Settlement.find(q).sort({ createdAt: -1 }).limit(200);
    res.json({ settlements: list });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const loadFor = async (req, res) => {
  if (!validId(req.params.id)) { res.status(400).json({ error: "Invalid statement id." }); return null; }
  const s = await Settlement.findById(req.params.id);
  if (!s) { res.status(404).json({ error: "Statement not found." }); return null; }
  if (req.user.role === "Station Manager") {
    const st = await Station.findById(s.stationId).select("managerId ownerId");
    if (!st || !isOwner(st, req.user) || !["Approved", "Paid", "Disputed"].includes(s.status)) { res.status(404).json({ error: "Statement not found." }); return null; }
  }
  return s;
};

// GET /api/settlements/:id — the statement plus its session lines
router.get("/:id", verifyToken, requireRole("Admin", "Station Manager"), async (req, res) => {
  try {
    const s = await loadFor(req, res); if (!s) return;
    const lines = await Booking.find({ settlementId: s._id }).sort({ completedAt: 1, createdAt: 1 })
      .select("invoiceNo date timeSlot chargerLabel chargerId energyKwh totalCost platformFee partnerCommission partnerPayout paymentMethod completedAt createdAt");
    res.json({ settlement: s, lines, summary: describe(s) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const { notifyByAdminChoice } = require("../utils/adminMail");
const mailPartner = async (req, s, event, extra = {}) => {
  const User = require("../models/User");
  const u = s.partnerUserId ? await User.findById(s.partnerUserId).select("name email").lean() : null;
  return notifyByAdminChoice({ actor: req.user, event, to: u?.email, choice: req.body?.email, ctx: { name: u?.name, number: s.number, stationName: s.stationName, summary: describe(s), ...extra }, related: { type: "Settlement", id: s._id } });
};
const notifyPartner = (s, text) => s.partnerUserId && createNotification(s.partnerUserId, "settlement", text, null);

// PUT /api/settlements/:id/approve — Draft → Approved (Admin)
router.put("/:id/approve", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const s = await loadFor(req, res); if (!s) return;
    if (s.status !== "Draft") return res.status(409).json({ error: `Only a Draft can be approved (this one is ${s.status}).` });
    s.status = "Approved"; s.approvedAt = new Date(); s.approvedBy = req.user.id; await s.save();
    await logAudit({ actor: req.user, action: "settlement.approve", targetType: "Settlement", targetId: s._id, details: `${s.number}: ${describe(s)}` });
    await notifyPartner(s, `Statement ${s.number} for ${s.stationName} is ready: ${describe(s)}.`);
    const email = await mailPartner(req, s, "settlement.approved");
    res.json({ settlement: s, email });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/settlements/:id/pay — Approved → Paid (Admin). A payment reference is REQUIRED:
// "Paid" must point at a real bank transfer, not just a click.
router.put("/:id/pay", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const s = await loadFor(req, res); if (!s) return;
    if (s.status !== "Approved") return res.status(409).json({ error: `Only an Approved statement can be marked paid (this one is ${s.status}).` });
    const ref = String(req.body.reference || "").trim().slice(0, 80);
    if (ref.length < 4) return res.status(400).json({ error: "Enter the bank / UPI reference of the transfer (at least 4 characters)." });
    s.status = "Paid"; s.paidAt = req.body.paidAt && !isNaN(new Date(req.body.paidAt)) ? new Date(req.body.paidAt) : new Date();
    s.paidBy = req.user.id; s.paymentReference = ref; s.paymentNote = String(req.body.note || "").slice(0, 300); await s.save();
    await logAudit({ actor: req.user, action: "settlement.pay", targetType: "Settlement", targetId: s._id, details: `${s.number} settled, ref ${ref}: ${describe(s)}` });
    await notifyPartner(s, `Statement ${s.number} is settled (reference ${ref}): ${describe(s)}.`);
    const email = await mailPartner(req, s, "settlement.paid", { reference: ref });
    res.json({ settlement: s, email });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/settlements/:id/void — Draft/Approved/Disputed → Void (Admin); frees the bookings to be re-settled
router.put("/:id/void", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const s = await loadFor(req, res); if (!s) return;
    if (!["Draft", "Approved", "Disputed"].includes(s.status)) return res.status(409).json({ error: `A ${s.status} statement can't be voided.` });
    const reason = String(req.body.reason || "").trim().slice(0, 300);
    if (reason.length < 5) return res.status(400).json({ error: "Give a reason (at least 5 characters)." });
    await Booking.updateMany({ settlementId: s._id }, { $set: { settlementId: null } });
    s.status = "Void"; s.voidReason = reason; s.voidedAt = new Date(); await s.save();
    await logAudit({ actor: req.user, action: "settlement.void", targetType: "Settlement", targetId: s._id, details: `${s.number} voided: ${reason}` });
    if (s.approvedAt) await notifyPartner(s, `Statement ${s.number} was withdrawn and will be re-issued. Reason: ${reason}`);
    const email = s.approvedAt ? await mailPartner(req, s, "settlement.void", { reason }) : { sent: false, skipped: true, reason: "never_issued" };
    res.json({ settlement: s, email });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/settlements/:id/dispute — the partner questions an Approved statement
router.put("/:id/dispute", verifyToken, requireRole("Station Manager"), async (req, res) => {
  try {
    const s = await loadFor(req, res); if (!s) return;
    if (s.status !== "Approved") return res.status(409).json({ error: s.status === "Paid" ? "This statement is already settled. Contact support about it." : `This statement is ${s.status}.` });
    const note = String(req.body.note || "").trim().slice(0, 500);
    if (note.length < 10) return res.status(400).json({ error: "Tell us what looks wrong (at least 10 characters)." });
    s.status = "Disputed"; s.disputedAt = new Date(); s.disputeNote = note; await s.save();
    await logAudit({ actor: req.user, action: "settlement.dispute", targetType: "Settlement", targetId: s._id, details: `${s.number} disputed: ${note}` });
    const admins = await require("../models/User").find({ role: "Admin" }).select("_id");
    await Promise.all(admins.map(a => createNotification(a._id, "settlement", `${s.stationName} disputed statement ${s.number}: ${note}`, null)));
    res.json({ settlement: s });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;

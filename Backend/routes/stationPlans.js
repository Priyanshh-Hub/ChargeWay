const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const StationSubscription = require("../models/StationSubscription");
const { verifyToken, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");
const { PLANS, enforced, getEntitlements } = require("../utils/stationPlans");

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

// GET /api/station-plans/subscription — my effective plan (Station Manager / Admin)
router.get("/subscription", verifyToken, requireRole("Station Manager", "Admin"), async (req, res) => {
  try {
    const ent = await getEntitlements(req.user);
    res.json({ plans: Object.values(PLANS), enforced: enforced(), current: { plan: ent.plan.key, label: ent.plan.label, status: ent.status, endsAt: ent.endsAt, analytics: ent.plan.analytics, applies: ent.applies, requested: ent.sub?.requestedPlan || null } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/station-plans/subscription/request — ask for Growth; Admin activates after payment
router.post("/subscription/request", verifyToken, requireRole("Station Manager"), async (req, res) => {
  try {
    const existing = await StationSubscription.findOne({ ownerId: req.user.id });
    const live = existing && existing.status === "Active" && existing.endsAt > new Date();
    if (live) return res.status(409).json({ error: "You already have the Growth plan." });
    const note = String(req.body.note || "").trim().slice(0, 300);
    const sub = await StationSubscription.findOneAndUpdate({ ownerId: req.user.id }, { plan: "growth", requestedPlan: "growth", status: "Requested", requestNote: note, requestedAt: new Date() }, { new: true, upsert: true, setDefaultsOnInsert: true });
    await logAudit({ actor: req.user, action: "stationplan.request", targetType: "User", targetId: req.user.id, details: "Requested the Growth station plan" });
    res.status(201).json({ subscription: sub });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get("/subscriptions", verifyToken, requireRole("Admin"), async (req, res) => {
  try { res.json({ subscriptions: await StationSubscription.find().populate("ownerId", "name email phone").sort({ status: 1, requestedAt: -1 }).limit(300) }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/subscriptions/:id/activate", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid subscription." });
    const price = Number(req.body.priceMonthly), months = Math.round(Number(req.body.months));
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "Enter the agreed monthly price (0 for a free trial)." });
    if (!(months >= 1 && months <= 36)) return res.status(400).json({ error: "Months must be between 1 and 36." });
    const sub = await StationSubscription.findById(req.params.id);
    if (!sub) return res.status(404).json({ error: "Subscription not found." });
    const now = new Date(), base = sub.status === "Active" && sub.endsAt > now ? sub.endsAt : now;
    const end = new Date(base); end.setMonth(end.getMonth() + months);
    Object.assign(sub, { plan: "growth", requestedPlan: null, status: "Active", priceMonthly: price, months, startsAt: sub.status === "Active" && sub.startsAt ? sub.startsAt : now, endsAt: end, paymentReference: String(req.body.paymentReference || "").trim().slice(0, 80), activatedBy: req.user.id, cancelledAt: null });
    await sub.save();
    await logAudit({ actor: req.user, action: "stationplan.activate", targetType: "User", targetId: sub.ownerId, details: `Activated Growth for ${months} month(s) at ₹${price}/month (ref ${sub.paymentReference || "none"})` });
    res.json({ subscription: sub });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/subscriptions/:id/cancel", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid subscription." });
    const sub = await StationSubscription.findByIdAndUpdate(req.params.id, { status: "Cancelled", cancelledAt: new Date() }, { new: true });
    if (!sub) return res.status(404).json({ error: "Subscription not found." });
    await logAudit({ actor: req.user, action: "stationplan.cancel", targetType: "User", targetId: sub.ownerId, details: "Cancelled the Growth station plan" });
    res.json({ subscription: sub });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;

const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");
const router = express.Router();
const FleetVehicle = require("../models/FleetVehicle");
const Station = require("../models/Station");
const Booking = require("../models/Booking");
const { verifyToken, requireRole } = require("../middleware/auth");
const { getConfig } = require("../models/PlatformConfig");
const { getPricingContext } = require("../utils/pricing");
const { resolveRevenueShare } = require("../utils/settlement");
const { portLabel } = require("../utils/chargerPorts");
const { logAudit } = require("../utils/audit");
const { uniquePin } = require("../utils/stationAccess");
const FleetSubscription = require("../models/FleetSubscription");
const { PLANS, getEntitlements, vehicleCount } = require("../utils/fleetPlans");

const guard = [verifyToken, requireRole("Station Manager", "Admin")];
const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const num = (v) => (v === "" || v == null ? null : Number(v));

const pick = (b) => ({
  name: String(b.name || "").trim(), plate: String(b.plate || "").trim(),
  category: b.category, batteryKwh: Number(b.batteryKwh), maxChargeKw: num(b.maxChargeKw),
  connectorType: b.connectorType, priority: b.priority, notes: b.notes,
});

// ── Saved fleet vehicles (per manager) ───────────────────────────────
router.get("/vehicles", ...guard, async (req, res) => {
  try { res.json({ vehicles: await FleetVehicle.find({ ownerId: req.user.id }).sort({ name: 1 }) }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/vehicles", ...guard, async (req, res) => {
  try {
    const d = pick(req.body);
    if (!d.name) return res.status(400).json({ error: "Vehicle name is required." });
    if (!(d.batteryKwh > 0)) return res.status(400).json({ error: "Battery size (kWh) must be a positive number." });
    const ent = await getEntitlements(req.user.id, req.user.role);
    if (await vehicleCount(req.user.id) >= ent.plan.maxVehicles) return res.status(402).json({ error: `Your ${ent.plan.label} plan allows ${ent.plan.maxVehicles} saved vehicles.${ent.plan.key === "fleet" ? "" : " Upgrade your fleet plan to add more."}`, code: "PLAN_LIMIT" });
    const v = await FleetVehicle.create({ ...d, ownerId: req.user.id });
    res.status(201).json({ vehicle: v });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: "A vehicle with this registration number is already in your fleet." });
    res.status(400).json({ error: e.message });
  }
});

router.put("/vehicles/:id", ...guard, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid vehicle." });
    const d = pick(req.body);
    if (!d.name || !(d.batteryKwh > 0)) return res.status(400).json({ error: "Name and a positive battery size are required." });
    const v = await FleetVehicle.findOneAndUpdate({ _id: req.params.id, ownerId: req.user.id }, d, { new: true, runValidators: true });
    if (!v) return res.status(404).json({ error: "Vehicle not found." });
    res.json({ vehicle: v });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: "Another vehicle already has this registration number." });
    res.status(400).json({ error: e.message });
  }
});

router.delete("/vehicles/:id", ...guard, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid vehicle." });
    const r = await FleetVehicle.deleteOne({ _id: req.params.id, ownerId: req.user.id });
    if (!r.deletedCount) return res.status(404).json({ error: "Vehicle not found." });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Turn a plan into real reservations ───────────────────────────────
// POST /api/fleet/reserve  { stationId, entries: [{ vehicleId?, vehicleName, plate?, unit, startTime, durationMinutes, energyKwh, powerKw, sharedPower? }] }
// Creates one Upcoming booking per vehicle on the manager's OWN station, with
// the planned date + slot. Every price is recomputed here from the station's
// pricing (never trusted from the client). Fleet bookings are settled at the
// station (Cash), so no online payment window applies. All-or-nothing: if any
// entry is invalid, none are created.
// Charger status: a charger is marked Reserved now only when its session
// starts within 15 minutes. A later session keeps the charger bookable until
// its time, and is held by the booking itself (check-in / no-show rules apply).
const pad = (n) => String(n).padStart(2, "0");
const slotOf = (d) => { let h = d.getHours(); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return `${pad(h)}:${pad(d.getMinutes())} ${ap}`; };
const dateOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

router.post("/reserve", ...guard, async (req, res) => {
  try {
    const { stationId, entries } = req.body || {};
    if (!validId(stationId)) return res.status(400).json({ error: "Choose a station." });
    if (!Array.isArray(entries) || entries.length === 0 || entries.length > 100) return res.status(400).json({ error: "The plan has no vehicles to reserve (max 100)." });

    const ent = await getEntitlements(req.user.id, req.user.role);
    if (!ent.plan.canReserve) return res.status(402).json({ error: "Reserving from a plan needs the Pro or Fleet plan. You can still plan and export on the free Planner.", code: "PLAN_REQUIRED" });
    if (entries.length > ent.plan.maxReservationsPerPlan) return res.status(402).json({ error: `Your ${ent.plan.label} plan can reserve up to ${ent.plan.maxReservationsPerPlan} vehicles at once.`, code: "PLAN_LIMIT" });
    const station = await Station.findById(stationId);
    if (!station) return res.status(404).json({ error: "Station not found." });
    if (req.user.role === "Station Manager" && String(station.managerId) !== String(req.user.id)) return res.status(403).json({ error: "You can only reserve on your own station." });
    if (station.status === "Offline") return res.status(400).json({ error: "This station is offline." });
    if (station.approvalStatus && station.approvalStatus !== "Approved") return res.status(400).json({ error: "This station is not approved yet." });

    const cfg = await getConfig();
    const share = station.networkType === "Partner" ? await resolveRevenueShare(station._id) : null;
    const planId = crypto.randomUUID();
    const now = Date.now();
    const docs = [], imminent = [];

    for (const [i, e] of entries.entries()) {
      const label = `Entry ${i + 1} (${e.vehicleName || "vehicle"})`;
      const start = new Date(e.startTime);
      const energyKwh = Number(e.energyKwh), dur = Number(e.durationMinutes);
      if (isNaN(start) || start.getTime() < now - 5 * 60000) return res.status(400).json({ error: `${label}: start time is in the past. Re-run the plan.` });
      if (start.getTime() > now + 14 * 86400000) return res.status(400).json({ error: `${label}: more than 14 days ahead.` });
      if (!Number.isFinite(energyKwh) || energyKwh <= 0 || energyKwh > 200) return res.status(400).json({ error: `${label}: energy must be between 0 and 200 kWh.` });
      if (!Number.isFinite(dur) || dur <= 0) return res.status(400).json({ error: `${label}: invalid duration.` });

      // plan lane id = physical charger unit number; pick its first gun
      const gun = station.chargers.filter(c => (c.unit != null ? c.unit : c.id) === Number(e.unit)).sort((a, b) => String(a.gun || "A").localeCompare(String(b.gun || "A")))[0];
      if (!gun) return res.status(400).json({ error: `${label}: charger ${e.unit} does not exist at this station. Load the plan from this station's chargers.` });

      const slot = slotOf(start);
      const ctx = getPricingContext(station, slot, "Cash", cfg);
      const costPerKwh = ctx.pricePerKwh, platformFee = ctx.platformFee, priceAdjustment = ctx.priceAdjustment;
      const totalCost = parseFloat((energyKwh * costPerKwh + platformFee + priceAdjustment).toFixed(2));
      let partnerCommission = 0, partnerPayout = 0;
      if (share) {
        const rev = parseFloat((energyKwh * costPerKwh).toFixed(2));
        partnerCommission = parseFloat((rev * share.chargewayPct).toFixed(2));
        partnerPayout = parseFloat((rev - partnerCommission).toFixed(2));
      }
      if (start.getTime() - now <= 15 * 60000) imminent.push({ id: gun.id, status: gun.status, label: portLabel(gun) });

      docs.push({
        userId: req.user.id, stationId: station._id, stationName: station.name,
        chargerId: gun.id, chargerLabel: portLabel(gun), connectorType: gun.connectorType,
        businessModelAtBooking: station.businessModel || (station.networkType === "Partner" ? "independent" : "owned"),
        vehicleNumber: e.plate || e.vehicleName, timeSlot: slot, date: dateOf(start), duration: Math.round(dur),
        paymentMethod: "Cash", energyKwh, costPerKwh, platformFee, priceAdjustment, totalCost,
        networkTypeAtBooking: station.networkType, partnerCommission, partnerPayout,
        checkInOtp: await uniquePin(Booking, station._id),
        fleet: { planId, vehicleId: validId(e.vehicleId) ? e.vehicleId : null, vehicleName: e.vehicleName, plannedKw: Number(e.powerKw) || undefined, sharedPower: !!e.sharedPower },
      });
    }

    const busy = imminent.find(x => x.status !== "Available");
    if (busy) return res.status(409).json({ error: `${busy.label} is ${busy.status.toLowerCase()} right now, so a session starting in the next 15 minutes can't be reserved on it. Re-run the plan after it frees up.` });

    const created = await Booking.insertMany(docs);
    for (const g of imminent) await Station.updateOne({ _id: station._id, chargers: { $elemMatch: { id: g.id, status: "Available" } } }, { $set: { "chargers.$.status": "Reserved" } });
    await logAudit({ actor: req.user, action: "fleet.reserve", targetType: "Station", targetId: station._id, details: `Reserved ${created.length} fleet session(s) (plan ${planId})` });
    res.status(201).json({ planId, bookings: created.map(b => ({ _id: b._id, vehicle: b.fleet.vehicleName, charger: b.chargerLabel, date: b.date, timeSlot: b.timeSlot, energyKwh: b.energyKwh, totalCost: b.totalCost, checkInOtp: b.checkInOtp })) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/fleet/reservations — this manager's upcoming fleet bookings, newest plan first
router.get("/reservations", ...guard, async (req, res) => {
  try {
    const stations = await Station.find(req.user.role === "Admin" ? {} : { managerId: req.user.id }).select("_id");
    const bookings = await Booking.find({ stationId: { $in: stations.map(s => s._id) }, "fleet.planId": { $ne: null }, status: "Upcoming" }).sort({ date: 1, timeSlot: 1 }).limit(300);
    res.json({ bookings });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Fleet subscription ───────────────────────────────────────────────
// GET /api/fleet/subscription — my effective plan, limits and usage
router.get("/subscription", ...guard, async (req, res) => {
  try {
    const ent = await getEntitlements(req.user.id, req.user.role);
    res.json({ plans: Object.values(PLANS), current: { plan: ent.plan.key, label: ent.plan.label, status: ent.status, endsAt: ent.endsAt, maxVehicles: ent.plan.maxVehicles, canReserve: ent.plan.canReserve, maxReservationsPerPlan: ent.plan.maxReservationsPerPlan, vehiclesUsed: await vehicleCount(req.user.id), requested: ent.sub?.requestedPlan || null } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/fleet/subscription/request { plan, note } — ask for a paid plan; Admin follows up and activates after payment
router.post("/subscription/request", verifyToken, requireRole("Station Manager"), async (req, res) => {
  try {
    const plan = req.body.plan;
    if (!["pro", "fleet"].includes(plan)) return res.status(400).json({ error: "Choose the Pro or Fleet plan." });
    const existing = await FleetSubscription.findOne({ ownerId: req.user.id });
    if (existing?.status === "Active" && existing.endsAt > new Date() && existing.plan === plan) return res.status(409).json({ error: "You already have this plan." });
    const note = String(req.body.note || "").trim().slice(0, 300);
    const live = existing && existing.status === "Active" && existing.endsAt > new Date();
    // While a paid plan is still running, a request NEVER changes what the customer has: it is only recorded
    // as requestedPlan, and takes effect when an Admin activates it.
    const sub = !existing ? await FleetSubscription.create({ ownerId: req.user.id, plan, requestedPlan: plan, requestNote: note })
      : await FleetSubscription.findOneAndUpdate({ ownerId: req.user.id }, live
          ? { requestedPlan: plan, requestNote: note, requestedAt: new Date() }
          : { plan, requestedPlan: plan, status: "Requested", requestNote: note, requestedAt: new Date() }, { new: true });
    await logAudit({ actor: req.user, action: "fleet.plan.request", targetType: "User", targetId: req.user.id, details: `Requested the ${plan} fleet plan` });
    res.status(201).json({ subscription: sub });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Admin: list, activate, cancel
router.get("/subscriptions", verifyToken, requireRole("Admin"), async (req, res) => {
  try { res.json({ subscriptions: await FleetSubscription.find().populate("ownerId", "name email phone").sort({ status: 1, requestedAt: -1 }).limit(300) }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/subscriptions/:id/activate", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid subscription." });
    const price = Number(req.body.priceMonthly), months = Math.round(Number(req.body.months));
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "Enter the agreed monthly price (0 for a free trial)." });
    if (!(months >= 1 && months <= 36)) return res.status(400).json({ error: "Months must be between 1 and 36." });
    const sub = await FleetSubscription.findById(req.params.id);
    if (!sub) return res.status(404).json({ error: "Subscription not found." });
    const now = new Date();
    // Extending an unexpired plan adds time on top instead of losing the days already paid for.
    const base = sub.status === "Active" && sub.endsAt > now ? sub.endsAt : now;
    const newEnd = new Date(base); newEnd.setMonth(newEnd.getMonth() + months);
    Object.assign(sub, { plan: sub.requestedPlan || sub.plan, requestedPlan: null, status: "Active", priceMonthly: price, months, startsAt: sub.status === "Active" && sub.startsAt ? sub.startsAt : now, endsAt: newEnd, paymentReference: String(req.body.paymentReference || "").trim().slice(0, 80), activatedBy: req.user.id, cancelledAt: null });
    await sub.save();
    await logAudit({ actor: req.user, action: "fleet.plan.activate", targetType: "User", targetId: sub.ownerId, details: `Activated ${sub.plan} for ${months} month(s) at ₹${price}/month (ref ${sub.paymentReference || "none"})` });
    res.json({ subscription: sub });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post("/subscriptions/:id/cancel", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid subscription." });
    const sub = await FleetSubscription.findByIdAndUpdate(req.params.id, { status: "Cancelled", cancelledAt: new Date() }, { new: true });
    if (!sub) return res.status(404).json({ error: "Subscription not found." });
    await logAudit({ actor: req.user, action: "fleet.plan.cancel", targetType: "User", targetId: sub.ownerId, details: `Cancelled the ${sub.plan} fleet plan` });
    res.json({ subscription: sub });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;

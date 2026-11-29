const express = require("express");
const RevenueShareAgreement = require("../models/RevenueShareAgreement");
const Station = require("../models/Station");
const { verifyToken, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");
const { createNotification } = require("../utils/notify");
const { computeSettlements, currentPeriod } = require("../utils/settlement");

// Service-level terms: clamp every number to a sane range; anything missing falls back to the model defaults.
const clampN = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
function cleanSla(b = {}) {
  const good = clampN(b.goodPct, 1, 100, 90), poor = Math.min(clampN(b.poorPct, 0, 99, 70), good - 1);
  return { enabled: b.enabled === true || b.enabled === "true", targetHours: clampN(b.targetHours, 1, 720, 48), minFaults: Math.round(clampN(b.minFaults, 1, 100, 3)),
    minSessions: Math.round(clampN(b.minSessions, 0, 100000, 10)), goodPct: good, poorPct: poor, points: clampN(b.points, 0, 10, 2) };
}

const router = express.Router();

// Every route here is scoped so a partner can only ever see their OWN
// commercial terms and earnings. A partner seeing another partner's
// negotiated rate would be a serious commercial confidentiality breach,
// so the scoping is applied in the query itself rather than filtered
// after the fact.
async function stationIdsForUser(user) {
  if (user.role === "Admin") return null; // null = no restriction
  const stations = await Station.find(require("../utils/stationAccess").ownerQuery(user.id)).select("_id");
  return stations.map(s => s._id);
}

// GET /api/agreements — Admin sees all; a partner sees only their own.
router.get("/", verifyToken, requireRole("Station Manager", "Admin"), async (req, res) => {
  try {
    const filter = {};
    const ids = await stationIdsForUser(req.user);
    if (ids) filter.stationId = { $in: ids };
    if (["Draft", "Active", "Expired", "Terminated"].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const agreements = await RevenueShareAgreement.find(filter)
      .populate("stationId", "name address networkType businessModel")
      .populate("partnerId", "name email")
      .sort({ createdAt: -1 });

    res.json({ agreements });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/agreements — Admin drafts a new agreement for a station.
router.post("/", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const { stationId, chargewayPct, startDate } = req.body;
    if (!stationId || chargewayPct == null || !startDate) {
      return res.status(400).json({ error: "Station, ChargeWay percentage, and start date are required." });
    }

    const station = await Station.findById(stationId);
    if (!station) return res.status(404).json({ error: "Station not found" });
    if (!(station.ownerId || station.managerId)) {
      return res.status(400).json({ error: "This station has no owner or manager assigned — assign one before creating an agreement." });
    }

    if (req.body.endDate && new Date(req.body.endDate) <= new Date(startDate)) {
      return res.status(400).json({ error: "The end date must be after the start date." });
    }
    const guarantee = Number(req.body.minimumGuarantee) || 0;
    if (guarantee < 0 || guarantee > 100000000) return res.status(400).json({ error: "Minimum guarantee must be a sensible, non-negative amount." });
    const cw = Number(chargewayPct);
    if (!Number.isFinite(cw) || cw < 0 || cw > 1) {
      return res.status(400).json({ error: "ChargeWay percentage must be between 0 and 1 (e.g. 0.15 for 15%)." });
    }

    const agreement = await RevenueShareAgreement.create({
      stationId,
      partnerId: station.ownerId || station.managerId,
      status: "Draft",
      startDate: new Date(startDate),
      endDate: req.body.endDate ? new Date(req.body.endDate) : null,
      chargewayPct: cw,
      partnerPct: parseFloat((1 - cw).toFixed(4)),
      electricityCostBy: req.body.electricityCostBy,
      maintenanceCostBy: req.body.maintenanceCostBy,
      settlementCycle: req.body.settlementCycle,
      refundResponsibility: req.body.refundResponsibility,
      minimumGuarantee: Number(req.body.minimumGuarantee) || 0,
      sla: cleanSla(req.body.sla),
      notes: req.body.notes?.trim() || null,
      createdBy: req.user.id,
    });

    await logAudit({ actor: req.user, action: "agreement.create", targetType: "RevenueShareAgreement", targetId: agreement._id, details: `Drafted ${Math.round(cw * 100)}/${Math.round((1 - cw) * 100)} agreement for ${station.name}` });
    res.status(201).json({ agreement });
  } catch (err) {
    // Surfaces the "percentages must add to 100%" validation cleanly.
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/agreements/:id/activate — Admin puts a drafted agreement into
// force. Deactivates any other active agreement on the same station
// first, since two active agreements would make the applicable rate
// ambiguous at booking time.
router.put("/:id/activate", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const agreement = await RevenueShareAgreement.findById(req.params.id).populate("stationId", "name");
    if (!agreement) return res.status(404).json({ error: "Agreement not found" });
    if (agreement.status === "Active") return res.status(409).json({ error: "This agreement is already active." });
    if (["Terminated", "Expired"].includes(agreement.status)) return res.status(409).json({ error: `A ${agreement.status.toLowerCase()} agreement can't be reactivated. Draft a new one.` });

    await RevenueShareAgreement.updateMany(
      { stationId: agreement.stationId._id, status: "Active", _id: { $ne: agreement._id } },
      { status: "Expired" }
    );

    agreement.status = "Active";
    agreement.approvedBy = req.user.id;
    agreement.approvedAt = new Date();
    await agreement.save();

    await logAudit({ actor: req.user, action: "agreement.activate", targetType: "RevenueShareAgreement", targetId: agreement._id, details: `Activated agreement for ${agreement.stationId?.name}` });
    createNotification(agreement.partnerId, "partner_application_approved",
      `Your revenue-share agreement for ${agreement.stationId?.name} is now active — you keep ${Math.round(agreement.partnerPct * 100)}% of energy revenue.`);

    const partner = await require("../models/User").findById(agreement.partnerId).select("name email").lean();
    const email = await require("../utils/adminMail").notifyByAdminChoice({ actor: req.user, event: "agreement.activated", to: partner?.email, choice: req.body?.email,
      ctx: { name: partner?.name, stationName: agreement.stationId?.name, partnerPct: agreement.partnerPct }, related: { type: "Agreement", id: agreement._id } });
    res.json({ agreement, message: "Agreement activated.", email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/agreements/:id/terminate — Admin ends an agreement early.
router.put("/:id/terminate", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason?.trim()) return res.status(400).json({ error: "A termination reason is required." });

    const agreement = await RevenueShareAgreement.findById(req.params.id).populate("stationId", "name");
    if (!agreement) return res.status(404).json({ error: "Agreement not found" });
    if (!["Draft", "Active"].includes(agreement.status)) return res.status(409).json({ error: `This agreement is already ${agreement.status.toLowerCase()}.` });

    agreement.status = "Terminated";
    agreement.terminatedBy = req.user.id;
    agreement.terminatedAt = new Date();
    agreement.terminationReason = reason.trim();
    await agreement.save();

    await logAudit({ actor: req.user, action: "agreement.terminate", targetType: "RevenueShareAgreement", targetId: agreement._id, details: `Terminated agreement for ${agreement.stationId?.name}: ${reason.trim()}` });
    const partner = await require("../models/User").findById(agreement.partnerId).select("name email").lean();
    const email = await require("../utils/adminMail").notifyByAdminChoice({ actor: req.user, event: "agreement.terminated", to: partner?.email, choice: req.body?.email,
      ctx: { name: partner?.name, stationName: agreement.stationId?.name, reason: reason.trim() }, related: { type: "Agreement", id: agreement._id } });
    res.json({ agreement, message: "Agreement terminated.", email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/agreements/settlements — what's owed, per station, for a
// period. Admin sees every partner; a partner sees only their own.
router.get("/settlements", verifyToken, requireRole("Station Manager", "Admin"), async (req, res) => {
  try {
    const cycle = ["Weekly", "Monthly", "Quarterly"].includes(req.query.cycle) ? req.query.cycle : "Monthly";
    const { from, to } = req.query.from && req.query.to
      ? { from: new Date(req.query.from), to: new Date(req.query.to) }
      : currentPeriod(cycle);

    const stationIds = await stationIdsForUser(req.user);
    const rows = await computeSettlements({ from, to, stationIds });

    // Attach station names without an N+1 lookup per row.
    const stations = await Station.find({ _id: { $in: rows.map(r => r.stationId) } }).select("name address");
    const nameBy = Object.fromEntries(stations.map(s => [String(s._id), s]));

    const settlements = rows.map(r => ({
      ...r,
      stationName: nameBy[String(r.stationId)]?.name || "Unknown station",
      stationAddress: nameBy[String(r.stationId)]?.address || null,
    }));

    const totals = settlements.reduce((acc, r) => ({
      sessions: acc.sessions + r.sessions,
      energyKwh: parseFloat((acc.energyKwh + r.energyKwh).toFixed(2)),
      grossRevenue: parseFloat((acc.grossRevenue + r.grossRevenue).toFixed(2)),
      partnerPayout: parseFloat((acc.partnerPayout + r.partnerPayout).toFixed(2)),
      chargewayTotal: parseFloat((acc.chargewayTotal + r.chargewayTotal).toFixed(2)),
    }), { sessions: 0, energyKwh: 0, grossRevenue: 0, partnerPayout: 0, chargewayTotal: 0 });

    res.json({ settlements, totals, period: { from, to, cycle } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

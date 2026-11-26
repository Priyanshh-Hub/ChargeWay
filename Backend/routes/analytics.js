const express = require("express");
const Booking = require("../models/Booking");
const Station = require("../models/Station");
const User    = require("../models/User");
const { verifyToken, requireRole } = require("../middleware/auth");

const { requireStationFeature } = require("../utils/stationPlans");
const { ownerQuery } = require("../utils/stationAccess");
const router = express.Router();

// GET /api/analytics
router.get("/", verifyToken, requireRole("Admin", "Station Manager"), requireStationFeature("analytics"), async (req, res) => {
  try {
    const isManager = req.user.role === "Station Manager";

    // A manager can run more than one station — aggregate across ALL of
    // them, not just the first one found. Previously this used findOne(),
    // so a manager with 2+ stations silently only ever saw analytics for
    // whichever one Mongo happened to return first.
    let managerStations = [];
    let managerStationIds = [];
    if (isManager) {
      managerStations = await Station.find(ownerQuery(req.user.id));
      managerStationIds = managerStations.map(s => s._id);
      // No station assigned yet is a valid state (e.g. brand-new manager
      // account) — return empty/zero analytics rather than a hard 404,
      // since this is the manager's own dashboard, not a lookup by id.
    }

    const now = new Date();
    const months = [], monthlyRevenue = [], monthlySessions = [], monthlyUsers = [];

    for (let i = 11; i >= 0; i--) {
      const d     = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(d.toLocaleString("default", { month: "short" }));

      const start = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split("T")[0];
      const end   = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split("T")[0];

      const bookingFilter = {
        status: "Completed",
        date: { $gte: start, $lte: end },
        ...(isManager && { stationId: { $in: managerStationIds } }),
      };

      const completedInMonth = await Booking.find(bookingFilter);
      monthlyRevenue.push(completedInMonth.reduce((sum, b) => sum + (b.totalCost  || 0), 0));
      monthlySessions.push(completedInMonth.length);

      if (!isManager) {
        const usersInMonth = await User.countDocuments({
          joinDate: { $gte: new Date(start), $lte: new Date(end) },
          role: "User",
        });
        monthlyUsers.push(usersInMonth);
      } else {
        monthlyUsers.push(0);
      }
    }

    // Station revenue breakdown
    const stationRevenue = {};
    const stations = isManager ? managerStations : await Station.find({});
    for (const station of stations) {
      const bookings = await Booking.find({ stationId: station._id, status: "Completed" });
      stationRevenue[station.name] = bookings.reduce((s, b) => s + (b.totalCost || 0), 0);
    }

    // Totals
    const totalBookingFilter = isManager ? { stationId: { $in: managerStationIds } } : {};
    const completedFilter    = { ...totalBookingFilter, status: "Completed" };

    const totalRevenue = await Booking.aggregate([
      { $match: completedFilter },
      { $group: { _id: null, total: { $sum: "$totalCost" } } },
    ]);

    // Total energy delivered (for CO₂ calculation in UI)
    const totalEnergy = await Booking.aggregate([
      { $match: completedFilter },
      { $group: { _id: null, total: { $sum: "$energyKwh" } } },
    ]);

    res.json({
      months,
      monthlyRevenue,
      monthlySessions,
      monthlyUsers,
      stationRevenue,
      totals: {
        revenue:  totalRevenue[0]?.total || 0,
        energy:   totalEnergy[0]?.total  || 0,
        users:    isManager ? null : await User.countDocuments({ role: "User" }),
        bookings: await Booking.countDocuments(totalBookingFilter),
        stations: isManager ? managerStations.length : await Station.countDocuments(),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/by-model?days=90 (Admin)
// Who earned what, by business model: for each model, what riders paid, what
// Chargeway keeps and what partners earn. Accrual view over COMPLETED, PAID
// sessions. Chargeway's take on a partner session = rider paid − partner share
// (that is the platform fee + commission, net of any UPI discount Chargeway funds).
router.get("/by-model", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const Booking = require("../models/Booking");
    const Station = require("../models/Station");
    const days = Math.min(400, Math.max(1, parseInt(req.query.days) || 90));
    const since = new Date(Date.now() - days * 86400000);
    const stations = await Station.find({}).select("businessModel networkType");
    const modelOfStation = new Map(stations.map(s => [String(s._id), s.businessModel || (s.networkType === "Partner" ? "independent" : "owned")]));
    const rows = await Booking.find({ status: "Completed", paymentStatus: "paid", $or: [{ completedAt: { $gte: since } }, { completedAt: null, createdAt: { $gte: since } }] })
      .select("stationId totalCost partnerPayout energyKwh businessModelAtBooking").lean();
    const r2 = (n) => Math.round(n * 100) / 100;
    const out = {};
    for (const k of ["owned", "independent", "franchise", "siteHost", "managed"]) out[k] = { model: k, sessions: 0, energyKwh: 0, riderPaid: 0, chargewayRevenue: 0, partnerEarnings: 0 };
    for (const b of rows) {
      const k = b.businessModelAtBooking || modelOfStation.get(String(b.stationId)) || "owned";
      const o = out[k] || (out[k] = { model: k, sessions: 0, energyKwh: 0, riderPaid: 0, chargewayRevenue: 0, partnerEarnings: 0 });
      o.sessions++; o.energyKwh += b.energyKwh || 0; o.riderPaid += b.totalCost || 0;
      o.partnerEarnings += b.partnerPayout || 0;
      o.chargewayRevenue += (b.totalCost || 0) - (b.partnerPayout || 0);
    }
    const models = Object.values(out).map(o => ({ ...o, energyKwh: r2(o.energyKwh), riderPaid: r2(o.riderPaid), chargewayRevenue: r2(o.chargewayRevenue), partnerEarnings: r2(o.partnerEarnings) }));
    const total = models.reduce((t, o) => ({ sessions: t.sessions + o.sessions, riderPaid: r2(t.riderPaid + o.riderPaid), chargewayRevenue: r2(t.chargewayRevenue + o.chargewayRevenue), partnerEarnings: r2(t.partnerEarnings + o.partnerEarnings) }), { sessions: 0, riderPaid: 0, chargewayRevenue: 0, partnerEarnings: 0 });
    res.json({ days, models, total });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;

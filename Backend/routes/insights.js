const express = require("express");
const { verifyToken, requireRole } = require("../middleware/auth");
const Booking = require("../models/Booking");
const Station = require("../models/Station");
const User = require("../models/User");
const Review = require("../models/Review");
const Fault = require("../models/Fault");
const Settlement = require("../models/Settlement");
const FranchiseLead = require("../models/FranchiseLead");
const MailLog = require("../models/MailLog");
const { ownerQuery } = require("../utils/stationAccess");
const { requireStationFeature } = require("../utils/stationPlans");
const { buildUserInsights, buildManagerInsights, buildAdminInsights, istDate, addDays } = require("../utils/insights");

const router = express.Router();
const FIELDS = "userId stationId stationName chargerId chargerLabel connectorType vehicleNumber timeSlot date duration energyKwh totalCost platformFee partnerCommission partnerPayout networkTypeAtBooking status paymentMethod paymentStatus refundDue";

// days: 7 | 30 | 90 | 365. We load two periods (current + previous) so every KPI can show a trend.
const daysOf = (q) => ([7, 30, 90, 365].includes(Number(q.days)) ? Number(q.days) : 30);
const sinceDate = (days) => addDays(istDate(), -(days * 2) - 200);   // + 6 months of history for the monthly chart

// GET /api/insights/user — the signed-in rider's own charging dashboard
router.get("/user", verifyToken, async (req, res) => {
  try {
    const days = daysOf(req.query);
    const [rows, me] = await Promise.all([
      Booking.find({ userId: req.user.id, date: { $gte: sinceDate(days) } }).select(FIELDS + " chargerLabel").lean(),
      User.findById(req.user.id).select("cars").lean(),
    ]);
    res.json(buildUserInsights(rows, { days, vehicles: me?.cars || [] }));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/insights/manager — the stations this manager runs
router.get("/manager", verifyToken, requireRole("Station Manager", "Admin"), requireStationFeature("analytics"), async (req, res) => {
  try {
    const days = daysOf(req.query);
    const stations = req.user.role === "Admin" && req.query.all === "1" ? await Station.find({}).lean() : await Station.find(ownerQuery(req.user.id)).lean();
    const ids = stations.map((s) => s._id);
    if (!ids.length) return res.json(buildManagerInsights([], [], { days }));
    const [rows, reviews, faults, settles] = await Promise.all([
      Booking.find({ stationId: { $in: ids }, date: { $gte: sinceDate(days) } }).select(FIELDS).lean(),
      Review.find({ stationId: { $in: ids } }).select("stationId rating").lean(),
      Fault.find({ stationId: { $in: ids } }).select("stationId status").lean(),
      Settlement.find({ stationId: { $in: ids }, status: { $in: ["Draft", "Approved"] } }).select("netPayable").lean(),
    ]);
    const pending = settles.reduce((t, s) => t + (s.netPayable || 0), 0);
    res.json(buildManagerInsights(rows, stations, { days, reviews, faults, pendingSettlement: pending }));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/insights/admin — whole platform
router.get("/admin", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const days = daysOf(req.query);
    const [rows, users, stations, leads, faults, settlements, mailFailed] = await Promise.all([
      Booking.find({ date: { $gte: sinceDate(days) } }).select(FIELDS).lean(),
      User.find({}).select("role joinDate").lean(),
      Station.find({}).select("status approvalStatus chargers.id").lean(),
      FranchiseLead.find({}).select("status createdAt").lean(),
      Fault.find({ status: "Open" }).select("status").lean(),
      Settlement.find({ status: { $in: ["Draft", "Approved"] } }).select("status netPayable").lean(),
      MailLog.countDocuments({ status: "failed", createdAt: { $gte: new Date(Date.now() - 7 * 864e5) } }),
    ]);
    const pendingApprovals = stations.filter((s) => s.approvalStatus === "Pending").length;
    res.json(buildAdminInsights(rows, { days, users, stations, leads, faults, settlements, pendingApprovals, mailFailed }));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;

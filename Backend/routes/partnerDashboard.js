const express = require("express");
const router = express.Router();
const Station = require("../models/Station");
const Booking = require("../models/Booking");
const Fault = require("../models/Fault");
const Settlement = require("../models/Settlement");
const RevenueShareAgreement = require("../models/RevenueShareAgreement");
const { evaluate, slaOf } = require("../utils/performance");
const { ownerQuery } = require("../utils/stationAccess");
const { verifyToken, requireRole } = require("../middleware/auth");

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const DAY = 86400000;

// GET /api/partner-dashboard
// Everything the Franchisee, Site Host and Managed Partner dashboards show, in
// one call, computed only from real records (bookings, faults, agreements,
// statements). A Station Manager sees their own stations; an Admin may pass
// ?managerId= to preview what a partner sees. No numbers are invented: where
// the platform does not record something (e.g. real hardware uptime), the
// response simply does not include it.
router.get("/", verifyToken, requireRole("Station Manager", "Admin"), async (req, res) => {
  try {
    const managerId = req.user.role === "Admin" ? req.query.managerId : req.user.id;
    if (!managerId) return res.status(400).json({ error: "managerId is required for Admin preview." });
    const stations = await Station.find(ownerQuery(managerId)).select("name address status businessModel networkType chargers price_per_kwh managerId ownerId").populate("managerId", "name email phone");
    const ids = stations.map(s => s._id);
    const now = Date.now(), d30 = new Date(now - 30 * DAY), d60 = new Date(now - 60 * DAY);

    const upcomingAll = await Booking.find({ stationId: { $in: ids }, status: "Upcoming" }).select("stationId date timeSlot chargerLabel vehicleNumber checkedIn paymentStatus paymentMethod").sort({ date: 1, timeSlot: 1 }).limit(200).lean();
    const [bookingAgg, perCharger, faults, agreements, statements] = await Promise.all([
      Booking.aggregate([
        { $match: { stationId: { $in: ids }, createdAt: { $gte: d60 } } },
        { $addFields: { when: { $ifNull: ["$completedAt", "$createdAt"] } } },
        { $group: {
          _id: { s: "$stationId", recent: { $gte: ["$when", d30] }, status: "$status" },
          n: { $sum: 1 },
          kwh: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, "$energyKwh", 0] } },
          gross: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, "$totalCost", 0] } },
          partner: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, "$partnerPayout", 0] } },
          cw: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, "$partnerCommission", 0] } },
        } },
      ]),
      Booking.aggregate([
        { $match: { stationId: { $in: ids }, status: "Completed", createdAt: { $gte: d30 } } },
        { $group: { _id: { s: "$stationId", c: "$chargerId", label: "$chargerLabel" }, sessions: { $sum: 1 }, kwh: { $sum: "$energyKwh" }, gross: { $sum: "$totalCost" } } },
      ]),
      Fault.find({ stationId: { $in: ids }, createdAt: { $gte: new Date(now - 90 * DAY) } }).select("stationId chargerId category status createdAt resolvedAt").sort({ createdAt: -1 }),
      Promise.all(ids.map(id => RevenueShareAgreement.activeFor(id))),
      Settlement.find({ stationId: { $in: ids }, status: { $nin: ["Draft", "Void"] } }).sort({ periodTo: -1 }).limit(12)
        .select("number stationId stationName periodFrom periodTo status netPayable owedToPartner owedByPartner partnerEarnings chargewayShare sessions generatedBy paidAt"),
    ]);

    const out = stations.map((st, i) => {
      const sid = String(st._id);
      const mine = bookingAgg.filter(x => String(x._id.s) === sid);
      const sum = (recent, status, f) => mine.filter(x => x._id.recent === recent && x._id.status === status).reduce((a, x) => a + x[f], 0);
      const f = faults.filter(x => String(x.stationId) === sid);
      const open = f.filter(x => x.status === "Open");
      const resolved = f.filter(x => x.status === "Resolved" && x.resolvedAt);
      const avgResolutionHours = resolved.length ? r2(resolved.reduce((a, x) => a + (x.resolvedAt - x.createdAt), 0) / resolved.length / 3600000) : null;
      const ag = agreements[i];
      const cs = st.chargers || [];
      const count = (s) => cs.filter(c => c.status === s).length;
      // Live service level for the last 30 days, using the agreement's own terms (or the defaults, shown as a preview when off).
      const sla = ag ? slaOf(ag) : slaOf(null);
      const l30 = { sessions: sum(true, "Completed", "n"), cw: sum(true, "Completed", "cw"), partner: sum(true, "Completed", "partner") };
      const slaLive = evaluate({ faults: f.filter(x => +x.createdAt >= +d30), sla, model: st.businessModel, from: d30, to: new Date(now), sessions: l30.sessions, chargewayShare: l30.cw, partnerEarnings: l30.partner });
      return {
        sla: slaLive,
        manager: st.managerId ? { name: st.managerId.name, email: st.managerId.email, phone: st.managerId.phone, isYou: String(st.managerId._id) === String(managerId) } : null,
        youAlsoManage: !!st.managerId && String(st.managerId._id) === String(managerId),
        upcoming: upcomingAll.filter(b => String(b.stationId) === sid).slice(0, 10),
        id: st._id, name: st.name, address: st.address, status: st.status, model: st.businessModel,
        chargers: { total: cs.length, available: count("Available"), reserved: count("Reserved"), charging: count("Charging"), other: cs.length - count("Available") - count("Reserved") - count("Charging") },
        agreement: ag ? { status: ag.status, chargewayPct: ag.chargewayPct, partnerPct: ag.partnerPct, cycle: ag.settlementCycle, minimumGuarantee: ag.minimumGuarantee, startDate: ag.startDate, endDate: ag.endDate, electricityCostBy: ag.electricityCostBy, maintenanceCostBy: ag.maintenanceCostBy } : null,
        last30: { sessions: sum(true, "Completed", "n"), energyKwh: r2(sum(true, "Completed", "kwh")), gross: r2(sum(true, "Completed", "gross")), partnerEarnings: r2(sum(true, "Completed", "partner")), chargewayShare: r2(sum(true, "Completed", "cw")), cancelled: sum(true, "Cancelled", "n"), noShows: sum(true, "NoShow", "n") },
        prev30: { sessions: sum(false, "Completed", "n"), partnerEarnings: r2(sum(false, "Completed", "partner")) },
        perCharger: perCharger.filter(x => String(x._id.s) === sid).map(x => ({ chargerId: x._id.c, label: x._id.label || `Charger #${x._id.c}`, sessions: x.sessions, energyKwh: r2(x.kwh), gross: r2(x.gross) })).sort((a, b) => b.sessions - a.sessions),
        faults: { open: open.length, last90: f.length, avgResolutionHours, oldestOpenHours: open.length ? Math.round((now - Math.min(...open.map(x => +x.createdAt))) / 3600000) : null,
          openList: open.slice(0, 8).map(x => ({ id: x._id, category: x.category, chargerId: x.chargerId, since: x.createdAt })) },
      };
    });

    const primary = out.length ? Object.entries(out.reduce((m, s) => (m[s.model] = (m[s.model] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1])[0][0] : null;
    res.json({ stations: out, statements, primaryModel: primary, models: [...new Set(out.map(s => s.model))] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;

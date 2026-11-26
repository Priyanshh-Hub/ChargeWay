const Booking = require("../models/Booking");
const RevenueShareAgreement = require("../models/RevenueShareAgreement");
const { getConfig } = require("../models/PlatformConfig");

// Resolves the revenue split that applies to a station at a given moment.
//
// Precedence: an active per-station agreement wins; otherwise the global
// PlatformConfig default applies. This keeps every existing partner
// working unchanged (they simply have no agreement yet and fall back to
// the global rate) while allowing individually negotiated terms — the
// blueprint's Model C without a disruptive migration.
async function resolveRevenueShare(stationId, when = new Date()) {
  const agreement = await RevenueShareAgreement.activeFor(stationId, when);
  if (agreement) {
    return {
      chargewayPct: agreement.chargewayPct,
      partnerPct: agreement.partnerPct,
      source: "agreement",
      agreementId: agreement._id,
    };
  }
  const cfg = await getConfig();
  return {
    chargewayPct: cfg.partnerCommissionPct,
    partnerPct: 1 - cfg.partnerCommissionPct,
    source: "platform-default",
    agreementId: null,
  };
}

// Aggregates what's owed to partners over a period, per station.
//
// Reads ONLY the snapshot fields already frozen onto each booking at
// creation time (partnerPayout / partnerCommission) rather than
// recomputing from today's rates — so a rate change tomorrow can never
// retroactively alter what a partner earned on a session last month.
// That immutability is the whole reason those fields are snapshotted.
//
// Only Completed + paid bookings count: an unpaid or cancelled booking
// never produced revenue, so settling on it would be paying out money
// ChargeWay never collected.
async function computeSettlements({ from, to, stationIds = null }) {
  const match = {
    status: "Completed",
    paymentStatus: "paid",
    networkTypeAtBooking: "Partner",
    createdAt: { $gte: from, $lte: to },
  };
  if (stationIds) match.stationId = { $in: stationIds };

  const rows = await Booking.aggregate([
    { $match: match },
    { $group: {
      _id: "$stationId",
      sessions:          { $sum: 1 },
      energyKwh:         { $sum: "$energyKwh" },
      grossRevenue:      { $sum: "$totalCost" },
      partnerPayout:     { $sum: "$partnerPayout" },
      chargewayCommission: { $sum: "$partnerCommission" },
      platformFees:      { $sum: "$platformFee" },
    } },
    { $sort: { partnerPayout: -1 } },
  ]);

  return rows.map(r => ({
    stationId: r._id,
    sessions: r.sessions,
    energyKwh: parseFloat((r.energyKwh || 0).toFixed(2)),
    grossRevenue: parseFloat((r.grossRevenue || 0).toFixed(2)),
    partnerPayout: parseFloat((r.partnerPayout || 0).toFixed(2)),
    chargewayCommission: parseFloat((r.chargewayCommission || 0).toFixed(2)),
    platformFees: parseFloat((r.platformFees || 0).toFixed(2)),
    // What ChargeWay keeps in total on this station's partner sessions:
    // its cut of energy revenue PLUS the platform fee, which never forms
    // part of the partner's share.
    chargewayTotal: parseFloat(((r.chargewayCommission || 0) + (r.platformFees || 0)).toFixed(2)),
  }));
}

// Convenience: the current settlement window for a given cycle.
function currentPeriod(cycle = "Monthly", now = new Date()) {
  const to = now;
  const from = new Date(now);
  if (cycle === "Weekly") from.setDate(from.getDate() - 7);
  else if (cycle === "Quarterly") from.setMonth(from.getMonth() - 3);
  else from.setMonth(from.getMonth() - 1);
  from.setHours(0, 0, 0, 0);
  return { from, to };
}

module.exports = { resolveRevenueShare, computeSettlements, currentPeriod };

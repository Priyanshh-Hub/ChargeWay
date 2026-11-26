const Settlement = require("../models/Settlement");
const Booking = require("../models/Booking");
const Station = require("../models/Station");
const User = require("../models/User");
const RevenueShareAgreement = require("../models/RevenueShareAgreement");
const { nextSequence } = require("../models/Counter");
const { logAudit } = require("./audit");
const logger = require("./logger");
const { computePerformance } = require("./performance");

const CYCLE_DAYS = { Weekly: 7, Monthly: 30, Quarterly: 90 };
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Builds a Draft statement per partner station for [from, to) from COMPLETED,
// PAID bookings not already in a statement. Shared by the Admin "Generate"
// button and the scheduler, so both follow exactly the same money rules.
// A booking is claimed with an atomic updateMany (settlementId still null),
// so it can never land in two statements even if two runs overlap.
async function generateStatements({ from, to, stationId = null, createdBy = null, generatedBy = "admin", periodExact = false }) {
  const created = [], skipped = [];
  const filter = { networkType: "Partner" };
  if (stationId) filter._id = stationId;
    const stations = await Station.find(filter).select("name businessModel managerId");

    for (const st of stations) {
      const eligible = await Booking.find({
        stationId: st._id, status: "Completed", paymentStatus: "paid", networkTypeAtBooking: "Partner", settlementId: null,
        $or: [{ completedAt: { $gte: from, $lt: to } }, { completedAt: null, createdAt: { $gte: from, $lt: to } }],
      }).select("_id");
      const periodEnd = new Date(to.getTime() - 1);
      const agreement = await RevenueShareAgreement.activeFor(st._id, periodEnd);
      // A minimum guarantee is owed even if there were no sessions — but only
      // ONCE per period, so overlapping statements can't top the same days up twice.
      const guaranteed = agreement && agreement.minimumGuarantee > 0
        && !(await Settlement.exists({ stationId: st._id, status: { $ne: "Void" }, guaranteeTopUp: { $gt: 0 }, periodFrom: { $lte: periodEnd }, periodTo: { $gte: from } }));
      if (eligible.length === 0 && !guaranteed) { skipped.push({ station: st.name, reason: "nothing new to settle" }); continue; }

      const year = new Date().getFullYear();
      const stmt = await Settlement.create({
        number: `STM-${year}-${String(await nextSequence(`settlement_${year}`)).padStart(4, "0")}`,
        stationId: st._id, stationName: st.name, businessModel: st.businessModel, partnerUserId: st.managerId,
        periodFrom: from, periodTo: new Date(to.getTime() - 1), createdBy, generatedBy,
      });
      // Atomic claim: only bookings still unsettled become part of THIS statement.
      await Booking.updateMany({ _id: { $in: eligible.map(b => b._id) }, settlementId: null }, { $set: { settlementId: stmt._id } });
      const lines = await Booking.find({ settlementId: stmt._id });
      if (lines.length === 0 && !guaranteed) { await Settlement.deleteOne({ _id: stmt._id }); skipped.push({ station: st.name, reason: "claimed by another run" }); continue; }

      const t = { guaranteeTopUp: 0, sessions: lines.length, energyKwh: 0, grossRevenue: 0, platformFees: 0, chargewayShare: 0, partnerEarnings: 0, onlineSessions: 0, cashSessions: 0, owedToPartner: 0, owedByPartner: 0 };
      for (const b of lines) {
        t.energyKwh += b.energyKwh || 0; t.grossRevenue += b.totalCost || 0; t.platformFees += b.platformFee || 0;
        t.chargewayShare += b.partnerCommission || 0; t.partnerEarnings += b.partnerPayout || 0;
        if (b.paymentMethod === "Cash") { t.cashSessions++; t.owedByPartner += (b.totalCost || 0) - (b.partnerPayout || 0); }   // partner holds the cash
        else { t.onlineSessions++; t.owedToPartner += b.partnerPayout || 0; }                                                     // Chargeway holds the money
      }
      if (guaranteed) {
        const periodDays = Math.max(1, Math.round((to - from) / 86400000));
        const floor = agreement.minimumGuarantee * (periodDays / (CYCLE_DAYS[agreement.settlementCycle] || 30));   // pro-rated to the period
        t.guaranteeTopUp = Math.max(0, r2(floor - t.partnerEarnings));
        t.owedToPartner += t.guaranteeTopUp;
      }
      // Service-level adjustment: computed from this period's fault reports, off unless the agreement enables it.
      for (const k of ["chargewayShare", "partnerEarnings"]) t[k] = r2(t[k]);
      const perf = await computePerformance({ stationId: st._id, model: st.businessModel, agreement, from, to, sessions: t.sessions, chargewayShare: t.chargewayShare, partnerEarnings: t.partnerEarnings });
      if (perf.amount > 0) t.owedToPartner += perf.amount;
      else if (perf.amount < 0) t.owedByPartner += -perf.amount;
      for (const k of ["energyKwh", "grossRevenue", "platformFees", "chargewayShare", "partnerEarnings", "owedToPartner", "owedByPartner"]) t[k] = r2(t[k]);
      Object.assign(stmt, t, { netPayable: r2(t.owedToPartner - t.owedByPartner), performanceAdjustment: perf.amount, performance: perf.enabled ? perf : null, agreementId: agreement?._id || null, feeSource: agreement ? "agreement" : "platform-default" });
      await stmt.save();
      created.push(stmt);
    }
  return { created, skipped };
}

// ── Scheduling ───────────────────────────────────────────────────────
// A "closed" period is one that has fully ended (UTC). Each station settles on
// the cycle in its active agreement (Weekly / Monthly / Quarterly); stations
// with no agreement use Monthly.
const utc = (y, m, d) => new Date(Date.UTC(y, m, d));
function closedPeriods(cycle, now, count = 3) {
  const out = [];
  if (cycle === "Weekly") {
    const dow = (now.getUTCDay() + 6) % 7;                        // Monday = 0
    let end = utc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dow);   // this Monday 00:00 = end (exclusive) of last week
    for (let i = 0; i < count; i++) { const start = new Date(end.getTime() - 7 * 86400000); out.unshift({ from: start, to: end }); end = start; }
  } else if (cycle === "Quarterly") {
    let q = Math.floor(now.getUTCMonth() / 3), y = now.getUTCFullYear();
    let end = utc(y, q * 3, 1);
    for (let i = 0; i < count; i++) { const start = utc(end.getUTCFullYear(), end.getUTCMonth() - 3, 1); out.unshift({ from: start, to: end }); end = start; }
  } else {
    let end = utc(now.getUTCFullYear(), now.getUTCMonth(), 1);
    for (let i = 0; i < count; i++) { const start = utc(end.getUTCFullYear(), end.getUTCMonth() - 1, 1); out.unshift({ from: start, to: end }); end = start; }
  }
  return out;
}

// Looks back over the last 3 closed periods (so a few days of downtime never
// skips a settlement) and creates a statement for any period that has none.
async function runScheduledSettlements(now = new Date()) {
  const stations = await Station.find({ networkType: "Partner" }).select("_id name");
  const result = { created: [], skipped: 0, checked: 0 };
  for (const st of stations) {
    const agreement = await RevenueShareAgreement.activeFor(st._id, now);
    const cycle = agreement?.settlementCycle || "Monthly";
    for (const p of closedPeriods(cycle, now)) {
      result.checked++;
      const periodTo = new Date(p.to.getTime() - 1);
      const exists = await Settlement.exists({ stationId: st._id, status: { $ne: "Void" }, periodFrom: p.from, periodTo });
      if (exists) { result.skipped++; continue; }
      // never settle a period that began before the station had an agreement/any bookings with nothing to do
      const { created } = await generateStatements({ from: p.from, to: p.to, stationId: st._id, generatedBy: "scheduler" });
      result.created.push(...created.map(c => c.number));
    }
  }
  if (result.created.length) {
    logger.info(`Scheduled settlements: created ${result.created.length} statement(s): ${result.created.join(", ")}`);
    try {
      const admin = await User.findOne({ role: "Admin" }).select("_id name");
      if (admin) await logAudit({ actor: { id: admin._id, name: "System (settlement scheduler)", role: "Admin" }, action: "settlement.generate", targetType: "Settlement", details: `Scheduler created ${result.created.length} statement(s)` });
    } catch { /* audit is best-effort */ }
  }
  return result;
}

let timer = null;
// Checks hourly. Idempotent, so running it often (or on several server
// instances) is harmless. Disable with SETTLEMENT_SCHEDULER=off.
function startSettlementScheduler() {
  if (process.env.SETTLEMENT_SCHEDULER === "off" || timer) return;
  const tick = () => runScheduledSettlements().catch(e => logger.error({ e }, "Scheduled settlement run failed"));
  setTimeout(tick, 30 * 1000);
  timer = setInterval(tick, 60 * 60 * 1000);
  timer.unref?.();
  logger.info("Settlement scheduler started (hourly check; Weekly/Monthly/Quarterly per agreement).");
}

module.exports = { generateStatements, runScheduledSettlements, startSettlementScheduler, closedPeriods };

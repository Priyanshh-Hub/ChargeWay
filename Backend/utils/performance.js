const Fault = require("../models/Fault");

// ─────────────────────────────────────────────────────────────────────────
// Service-level adjustment ("performance share")
//
// Ties a station's money to how fast faults are fixed, using only fault
// reports already on the platform. It is OFF unless the agreement turns it on
// (agreement.sla.enabled), so existing agreements are unaffected.
//
//   slaPct = faults fixed within targetHours ÷ faults that are due
//   A fault is "due" once it is older than targetHours at period end, or was
//   fixed. A younger, still-open fault is not counted yet.
//
// Who is responsible depends on the business model:
//   partner runs the site (independent, franchise):
//       slaPct ≥ goodPct → REWARD  (partner earns `points` % of energy revenue extra, from ChargeWay's share)
//       slaPct <  poorPct → PENALTY (partner loses `points` %)
//   ChargeWay runs the site (managed, siteHost):
//       slaPct <  poorPct → CREDIT  (ChargeWay gives the partner `points` %)
//       otherwise nothing: fixing faults is simply ChargeWay's job.
//
// Safety rails: not enough data → no adjustment; a reward/credit can never
// exceed ChargeWay's own share; a penalty can never exceed the partner's earnings.
// ─────────────────────────────────────────────────────────────────────────
const PARTNER_RUNS = new Set(["independent", "franchise"]);
const DEFAULTS = { enabled: false, targetHours: 48, minFaults: 3, minSessions: 10, goodPct: 90, poorPct: 70, points: 2 };
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const slaOf = (agreement) => ({ ...DEFAULTS, ...(agreement?.sla?.toObject ? agreement.sla.toObject() : agreement?.sla || {}) });

// Pure maths, easy to test: faults = [{ createdAt, resolvedAt|null }]
function evaluate({ faults, sla, model, from, to, sessions, chargewayShare, partnerEarnings }) {
  const cfg = { ...DEFAULTS, ...sla };
  const limit = cfg.targetHours * 3600000;
  const end = new Date(to);
  let onTime = 0, missed = 0, stillOpenWithinTarget = 0;
  for (const f of faults) {
    const created = +new Date(f.createdAt);
    if (f.resolvedAt && +new Date(f.resolvedAt) <= +end) { (+new Date(f.resolvedAt) - created <= limit) ? onTime++ : missed++; }
    else if (+end - created > limit) missed++;       // still open and already past the target
    else stillOpenWithinTarget++;                    // too early to judge
  }
  const due = onTime + missed;
  const slaPct = due ? Math.round((onTime / due) * 1000) / 10 : null;
  const partnerRuns = PARTNER_RUNS.has(model);
  const out = { enabled: !!cfg.enabled, model, partnerRuns, targetHours: cfg.targetHours, faultsDue: due, onTime, missed, stillOpenWithinTarget, slaPct, goodPct: cfg.goodPct, poorPct: cfg.poorPct, points: cfg.points, outcome: "Off", amount: 0, note: "" };
  if (!cfg.enabled) return out;

  const cleanPeriod = due === 0 && sessions >= cfg.minSessions;   // no faults at all, but real activity
  if (due < cfg.minFaults && !cleanPeriod) { out.outcome = "Not enough data"; out.note = `Needs at least ${cfg.minFaults} faults, or a fault-free period with ${cfg.minSessions}+ sessions.`; return out; }

  const effective = cleanPeriod ? 100 : slaPct;
  const energyRevenue = (partnerEarnings || 0) + (chargewayShare || 0);
  const raw = r2(energyRevenue * (cfg.points / 100));
  if (partnerRuns) {
    if (effective >= cfg.goodPct) { out.outcome = "Reward"; out.amount = Math.min(raw, r2(chargewayShare)); out.note = "Faults were fixed on time, so a share of ChargeWay's cut comes back to you."; }
    else if (effective < cfg.poorPct) { out.outcome = "Penalty"; out.amount = -Math.min(raw, r2(partnerEarnings)); out.note = "Too many faults were fixed late."; }
    else out.outcome = "None";
  } else {
    if (effective < cfg.poorPct) { out.outcome = "Credit"; out.amount = Math.min(raw, r2(chargewayShare)); out.note = "ChargeWay fixed faults too slowly, so part of its fee is credited to you."; }
    else out.outcome = "None";
  }
  out.amount = r2(out.amount);
  return out;
}

async function computePerformance({ stationId, model, agreement, from, to, sessions, chargewayShare, partnerEarnings }) {
  const sla = slaOf(agreement);
  if (!sla.enabled) return evaluate({ faults: [], sla, model, from, to, sessions, chargewayShare, partnerEarnings });
  const faults = await Fault.find({ stationId, createdAt: { $gte: from, $lt: to } }).select("createdAt resolvedAt status").lean();
  return evaluate({ faults, sla, model, from, to, sessions, chargewayShare, partnerEarnings });
}

module.exports = { computePerformance, evaluate, slaOf, DEFAULTS };

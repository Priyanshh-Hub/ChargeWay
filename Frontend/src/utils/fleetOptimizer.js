// Fleet charging planner — a SIMULATOR for planning, never live station data.
// Every input is typed in by the person using it; nothing is invented.
//
// What it models (and what it deliberately does not):
//   ✓ each vehicle's own maximum charge rate (a 22 kW car on a 120 kW charger charges at 22)
//   ✓ a site power limit: chargers can't all run flat-out together if the connection can't supply it
//   ✓ vehicle arrival times, not just departure deadlines
//   ✓ a simple taper: above 80% the car charges slower (estimate, shown as such)
//   ✓ real time-of-use cost, integrated across the session in 15-minute slices
//   ✓ WHY a vehicle misses its deadline: impossible on any charger vs. only because others are in the way
//   ✗ it does not know real battery state, real queues, or real breakdowns
//
// Algorithm (explainable on purpose): vehicles are ordered by urgency (slack),
// then each one is placed on the charger that lets it FINISH earliest, at the
// earliest start time where the site power limit still holds.

const PRIORITY_BONUS_MINUTES = { High: 45, Medium: 15, Low: 0 };
const TAPER_FROM_PCT = 80;       // above this SoC, charging slows…
const TAPER_FACTOR = 0.5;        // …to this fraction of the power (estimate)
const SLICE_MIN = 15;
const MIN_SHARE_KW = 3.3;        // when site power is nearly used up, a vehicle may charge at the
const MIN_SHARE_FRACTION = 0.2;  // leftover — but not below this (or 20% of its normal power)

const clampPct = (n) => Math.min(100, Math.max(0, Number(n) || 0));

export function energyNeededKwh(v) {
  const cur = clampPct(v.currentPct), tgt = clampPct(v.targetPct);
  return Math.max(0, (tgt - cur) / 100) * (Number(v.batteryKwh) || 0);
}

// Minutes to deliver the vehicle's energy at constant `kw`, with the taper above 80%.
export function chargeMinutes(v, kw) {
  if (!(kw > 0)) return Infinity;
  const cur = clampPct(v.currentPct), tgt = clampPct(v.targetPct), cap = Number(v.batteryKwh) || 0;
  if (tgt <= cur || cap <= 0) return 0;
  const fastPct = Math.max(0, Math.min(tgt, TAPER_FROM_PCT) - cur);
  const slowPct = Math.max(0, tgt - Math.max(cur, TAPER_FROM_PCT));
  const hours = (cap * fastPct / 100) / kw + (cap * slowPct / 100) / (kw * TAPER_FACTOR);
  return hours * 60;
}

const effectiveKw = (v, charger, siteCap) => {
  const vehicleMax = Number(v.maxChargeKw) > 0 ? Number(v.maxChargeKw) : Infinity;
  const raw = Math.min(Number(charger.powerKw) || 0, vehicleMax);
  const kw = Math.min(raw, siteCap);
  const limitedBy = kw < (Number(charger.powerKw) || 0) ? (kw === siteCap && siteCap < raw ? "site" : "vehicle") : "charger";
  return { kw, limitedBy };
};

// Highest total load while a candidate [s, e) would run, given sessions already placed.
const peakLoadDuring = (sessions, s, e) => {
  const overlapping = sessions.filter(x => x.start < e && x.end > s);
  const points = [s, ...overlapping.map(x => x.start).filter(t => t > s && t < e)];
  let peak = 0;
  for (const t of points) peak = Math.max(peak, overlapping.reduce((sum, x) => sum + (x.start <= t && x.end > t ? x.kw : 0), 0));
  return peak;
};

// Cost of delivering energy over [startMin, endMin), priced per 15-minute slice.
function integrateCost(energyKwh, startMin, endMin, now, priceAt, flatPrice) {
  if (energyKwh <= 0) return 0;
  if (!priceAt) return energyKwh * (flatPrice || 0);
  const span = Math.max(endMin - startMin, 1e-9); let cost = 0;
  for (let t = startMin; t < endMin; t += SLICE_MIN) {
    const sliceEnd = Math.min(t + SLICE_MIN, endMin);
    const when = new Date(now.getTime() + ((t + sliceEnd) / 2) * 60000);
    cost += energyKwh * ((sliceEnd - t) / span) * priceAt(when);
  }
  return cost;
}

export function optimizeFleetCharging(vehicles, chargers, { now = new Date(), siteCapacityKw = Infinity, electricityPricePerKwh = 0, priceAt = null, existingLoad = [] } = {}) {
  const warnings = [];
  const empty = { schedule: [], fleetReadyAt: null, allMeetDeadline: true, totals: { energyKwh: 0, cost: 0, peakSiteLoadKw: 0 }, warnings };
  if (!vehicles?.length || !chargers?.length) return empty;
  const cap = Number(siteCapacityKw) > 0 ? Number(siteCapacityKw) : Infinity;

  const bestCharger = Math.max(...chargers.map(c => Number(c.powerKw) || 0));
  const prepared = vehicles.map(v => {
    if (!(Number(v.batteryKwh) > 0)) warnings.push(`${v.name}: battery size is missing, so it is treated as needing no energy.`);
    const arrive = Math.max(0, Number(v.arrivesIn) || 0);
    const deadline = (new Date(v.departureTime) - now) / 60000;
    const best = effectiveKw(v, { powerKw: bestCharger }, cap).kw;
    const aloneMin = chargeMinutes(v, best);
    return { ...v, arrive, deadlineMinutes: deadline, bestKw: best, aloneMinutes: aloneMin,
      hopeless: arrive + aloneMin > deadline + 1e-9,
      effectiveSlack: (deadline - arrive - aloneMin) - (PRIORITY_BONUS_MINUTES[v.priority] || 0) };
  // Vehicles that can still make it come first (least slack first). A vehicle
  // that can't make it even alone must not hog a charger and sink the others,
  // so it is charged afterwards, best effort.
  }).sort((a, b) => (a.hopeless - b.hopeless) || (a.effectiveSlack - b.effectiveSlack));

  // Live data: a lane that is busy right now (c.busyUntil, in minutes from now) can't start a new vehicle before that,
  // and sessions already running count against the site limit (options.existingLoad: [{start,end,kw}], minutes from now).
  const freeAt = chargers.map(c => Math.max(0, Number(c.busyUntil) || 0));
  const placed = (existingLoad || []).map(e => ({ start: e.start, end: e.end, kw: e.kw }));   // {start,end,kw} sessions already scheduled
  const schedule = [];

  for (const v of prepared) {
    const energy = energyNeededKwh(v);
    let best = null;
    chargers.forEach((c, i) => {
      const { kw, limitedBy } = effectiveKw(v, c, cap);
      if (!(kw > 0)) return;
      const earliest = Math.max(freeAt[i], v.arrive);
      // Candidate start times: as early as possible, or the moment another session ends.
      const starts = [earliest, ...placed.map(p => p.end).filter(t => t > earliest)].sort((a, b) => a - b);
      // At each candidate start try full power first. If the site can't supply
      // that, SHARE what is left (down to a sensible minimum) instead of making
      // the vehicle wait. The window is re-checked after every slow-down because
      // charging slower makes the session longer. Then the start (full or shared)
      // that finishes EARLIEST wins, so sharing is only used when it really helps.
      const minShare = Math.min(kw, Math.max(MIN_SHARE_KW, kw * MIN_SHARE_FRACTION));
      for (const s0 of starts) {
        let useKw = kw, dur = chargeMinutes(v, useKw), ok = false;
        for (let k = 0; k < 6; k++) {
          const headroom = cap - peakLoadDuring(placed, s0, s0 + dur);
          if (headroom + 1e-9 >= useKw) { ok = true; break; }
          if (!(headroom >= minShare)) break;                 // not enough left to be worth starting
          useKw = Math.floor(headroom * 10) / 10;             // charge at what is left…
          dur = chargeMinutes(v, useKw);                      // …which takes longer; re-check the longer window
        }
        if (!ok) continue;
        const end = s0 + dur, reduced = useKw < kw - 1e-9;
        if (!best || end < best.end - 1e-9 || (Math.abs(end - best.end) < 1e-9 && c.powerKw < best.charger.powerKw)) {
          best = { i, charger: c, kw: useKw, limitedBy: reduced ? "site" : limitedBy, reduced, fullKw: kw, start: s0, end, dur };
        }
      }
    });
    if (!best) { warnings.push(`${v.name} could not be placed on any charger.`); continue; }

    freeAt[best.i] = best.end;
    placed.push({ start: best.start, end: best.end, kw: best.kw });
    const meets = best.end <= v.deadlineMinutes + 1e-9;
    let reason = null, requiredKw = null;
    if (!meets) {
      const window = v.deadlineMinutes - v.arrive;
      if (v.arrive + v.aloneMinutes > v.deadlineMinutes + 1e-9) {
        reason = "impossible";    // even alone on the best charger it can't make it
        requiredKw = window > 0 && energy > 0 ? Math.ceil((energy / (window / 60)) * 10) / 10 : null;
      } else reason = "contention";   // it could have made it alone; chargers / site power were busy
    }
    schedule.push({
      vehicleId: v.id, vehicleName: v.name, priority: v.priority,
      chargerId: best.charger.id, chargerKw: best.charger.powerKw, powerKw: Math.round(best.kw * 10) / 10, limitedBy: best.limitedBy,
      arrivesInMinutes: Math.round(v.arrive), startsInMinutes: Math.round(best.start), waitMinutes: Math.round(best.start - v.arrive),
      startTime: new Date(now.getTime() + best.start * 60000), completeTime: new Date(now.getTime() + best.end * 60000),
      durationMinutes: Math.round(best.dur), energyKwh: Math.round(energy * 10) / 10,
      estimatedCost: Math.round(integrateCost(energy, best.start, best.end, now, priceAt, electricityPricePerKwh) * 100) / 100,
      sharedPower: !!best.reduced, fullPowerKw: Math.round(best.fullKw * 10) / 10,
      meetsDeadline: meets, minutesShort: meets ? 0 : Math.round(best.end - v.deadlineMinutes), reason, requiredKw,
    });
  }

  schedule.sort((a, b) => a.startsInMinutes - b.startsInMinutes);
  const fleetReady = schedule.reduce((m, s) => Math.max(m, s.startsInMinutes + s.durationMinutes), 0);
  const peakLoad = placed.length ? Math.max(...placed.map(p => peakLoadDuring(placed, p.start, p.start + 1e-6) )) : 0;
  return {
    schedule, warnings,
    fleetReadyAt: new Date(now.getTime() + fleetReady * 60000),
    allMeetDeadline: schedule.every(s => s.meetsDeadline) && schedule.length === vehicles.length,
    totals: {
      energyKwh: Math.round(schedule.reduce((s, x) => s + x.energyKwh, 0) * 10) / 10,
      cost: Math.round(schedule.reduce((s, x) => s + x.estimatedCost, 0) * 100) / 100,
      peakSiteLoadKw: Math.round(peakLoad * 10) / 10,
    },
  };
}

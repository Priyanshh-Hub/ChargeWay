/**
 * Analytics, as PURE functions over booking/station/user rows, so they can be unit-tested
 * without a database. routes/insights.js fetches the rows; this file does the thinking.
 *
 * Dates: bookings store `date` as an IST "YYYY-MM-DD" string and `timeSlot` as "06:00 PM".
 * Money is rupees. Only Completed bookings count toward energy / revenue; Cancelled and
 * NoShow are tracked separately as reliability signals.
 */
const IST_MS = 5.5 * 3600 * 1000;
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (arr, f) => arr.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

// "Today" in India as YYYY-MM-DD (the server runs in UTC on most hosts)
const istDate = (d = new Date()) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const addDays = (ymd, n) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = (ymd) => new Date(`${ymd}T00:00:00Z`).getUTCDay();           // 0 = Sunday
const monthKey = (ymd) => String(ymd).slice(0, 7);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (key) => MONTHS[Number(key.slice(5, 7)) - 1] + " " + key.slice(2, 4);

function hourOf(slot) {
  const m = String(slot || "").match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;
  let h = Number(m[1]) % 12; if ((m[3] || "").toUpperCase() === "PM") h += 12;
  if (!m[3]) h = Number(m[1]);
  return h >= 0 && h < 24 ? h : null;
}
const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

const inRange = (b, from, to) => b.date && b.date >= from && b.date <= to;
const completed = (rows) => rows.filter((b) => b.status === "Completed");
const lastN = (n, to) => { const out = []; for (let i = n - 1; i >= 0; i--) out.push(addDays(to, -i)); return out; };
const delta = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : (cur > 0 ? 100 : 0));

function dailySeries(rows, days, to, pick) {
  const map = {};
  rows.forEach((b) => { map[b.date] = (map[b.date] || 0) + pick(b); });
  return lastN(days, to).map((d) => ({ date: d, label: d.slice(8, 10) + " " + MONTHS[Number(d.slice(5, 7)) - 1], value: r2(map[d] || 0) }));
}
function monthlySeries(rows, months, to) {
  const keys = []; let d = new Date(`${to}T00:00:00Z`); d.setUTCDate(1);
  for (let i = months - 1; i >= 0; i--) { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() - i); keys.push(x.toISOString().slice(0, 7)); }
  const map = {}; keys.forEach((k) => (map[k] = { sessions: 0, kwh: 0, amount: 0 }));
  completed(rows).forEach((b) => { const k = monthKey(b.date); if (map[k]) { map[k].sessions++; map[k].kwh += b.energyKwh || 0; map[k].amount += b.totalCost || 0; } });
  return keys.map((k) => ({ key: k, label: monthLabel(k), sessions: map[k].sessions, kwh: r1(map[k].kwh), amount: r2(map[k].amount) }));
}
function heatmap(rows) {
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
  rows.forEach((b) => { const h = hourOf(b.timeSlot); if (h == null || !b.date) return; grid[weekday(b.date)][h]++; });
  const flat = grid.flatMap((r, d) => r.map((v, h) => ({ d, h, v })));
  const max = Math.max(0, ...flat.map((x) => x.v));
  const hours = Array(24).fill(0); grid.forEach((r) => r.forEach((v, h) => (hours[h] += v)));
  const days = grid.map((r) => r.reduce((a, b) => a + b, 0));
  const peakHour = max > 0 ? hours.indexOf(Math.max(...hours)) : null;
  const peakDay = max > 0 ? days.indexOf(Math.max(...days)) : null;
  return { grid, max, hours, days, peakHour, peakHourLabel: peakHour != null ? hourLabel(peakHour) : null, peakDay, peakDayLabel: peakDay != null ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][peakDay] : null };
}
function topBy(rows, keyFn, build, limit = 5) {
  const m = new Map();
  rows.forEach((b) => { const k = keyFn(b); if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(b); });
  return [...m.entries()].map(([k, list]) => build(k, list)).sort((a, b) => (b.sessions - a.sessions) || ((b.kwh || 0) - (a.kwh || 0))).slice(0, limit);
}
const splitBy = (rows, keyFn, defaults = []) => {
  const m = {}; defaults.forEach((d) => (m[d] = { name: d, sessions: 0, amount: 0, kwh: 0 }));
  rows.forEach((b) => { const k = keyFn(b) || "Other"; m[k] = m[k] || { name: k, sessions: 0, amount: 0, kwh: 0 }; m[k].sessions++; m[k].amount += b.totalCost || 0; m[k].kwh += b.energyKwh || 0; });
  return Object.values(m).map((x) => ({ ...x, amount: r2(x.amount), kwh: r1(x.kwh) }));
};

// ---- rider ----------------------------------------------------------------------------
// Transparent assumptions (shown in the UI). Heavy vehicles are far less efficient per kWh.
const ASSUME = {
  car:   { kmPerKwh: 6,   fuelKmPerL: 15, fuelPrice: 105, fuel: "petrol", co2PerL: 2.31 },
  van:   { kmPerKwh: 4.5, fuelKmPerL: 11, fuelPrice: 92,  fuel: "diesel", co2PerL: 2.68 },
  bus:   { kmPerKwh: 1.2, fuelKmPerL: 3.5, fuelPrice: 92, fuel: "diesel", co2PerL: 2.68 },
  truck: { kmPerKwh: 1.0, fuelKmPerL: 3,   fuelPrice: 92, fuel: "diesel", co2PerL: 2.68 },
};
const GRID_CO2_PER_KWH = 0.82;                      // kg CO2 per kWh, Indian grid average (CEA)

function buildUserInsights(allRows, { days = 30, now = new Date(), vehicles = [] } = {}) {
  const to = istDate(now), from = addDays(to, -(days - 1)), pFrom = addDays(from, -days), pTo = addDays(from, -1);
  const classOfPlate = {}; vehicles.forEach((v) => { if (v.vehicleNumber) classOfPlate[String(v.vehicleNumber).toUpperCase()] = v.category || "car"; });
  const clsOf = (b) => classOfPlate[String(b.vehicleNumber || "").toUpperCase()] || "car";

  const cur = allRows.filter((b) => inRange(b, from, to)), prev = allRows.filter((b) => inRange(b, pFrom, pTo));
  const done = completed(cur), donePrev = completed(prev);
  const kwh = sum(done, (b) => b.energyKwh), spend = sum(done, (b) => b.totalCost);
  const kwhPrev = sum(donePrev, (b) => b.energyKwh), spendPrev = sum(donePrev, (b) => b.totalCost);

  // Savings vs fuel (estimate), per vehicle class
  let km = 0, fuelCost = 0, co2 = 0;
  done.forEach((b) => { const a = ASSUME[clsOf(b)] || ASSUME.car, k = (b.energyKwh || 0) * a.kmPerKwh, l = k / a.fuelKmPerL; km += k; fuelCost += l * a.fuelPrice; co2 += l * a.co2PerL - (b.energyKwh || 0) * GRID_CO2_PER_KWH; });

  // Streak = consecutive weeks (Mon-based) with at least one completed session, counting back from this week
  const weekKey = (ymd) => { const d = new Date(`${ymd}T00:00:00Z`); const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); return d.toISOString().slice(0, 10); };
  const weeks = new Set(completed(allRows).map((b) => weekKey(b.date)));
  let streak = 0, wk = weekKey(to); if (!weeks.has(wk)) wk = addDays(wk, -7);
  while (weeks.has(wk)) { streak++; wk = addDays(wk, -7); }

  const hm = heatmap(done.length ? done : completed(allRows));
  const attempts = cur.filter((b) => ["Completed", "Cancelled", "NoShow"].includes(b.status));
  const upcoming = allRows.filter((b) => b.status === "Upcoming").sort((a, b) => (a.date + a.timeSlot).localeCompare(b.date + b.timeSlot))[0] || null;

  const tips = [];
  if (done.length >= 3 && hm.peakHour != null) tips.push(`You usually charge around ${hm.peakHourLabel}. Booking a little earlier or later can mean a free charger and a shorter wait.`);
  if (spendPrev > 0 && spend > spendPrev * 1.2) tips.push(`You've spent ${Math.round(delta(spend, spendPrev))}% more than the previous ${days} days. Charging only to the level you need keeps costs down.`);
  const noShow = cur.filter((b) => b.status === "NoShow").length; if (noShow > 0) tips.push(`${noShow} booking${noShow > 1 ? "s were" : " was"} missed. Cancelling early frees the charger for someone else.`);
  if (streak >= 3) tips.push(`${streak}-week charging streak. Nice consistency!`);
  if (!done.length) tips.push("No completed sessions in this period yet. Find a charger near you and book your first slot.");

  return {
    range: { days, from, to },
    kpis: {
      sessions: done.length, kwh: r1(kwh), spend: r2(spend),
      avgCostPerKwh: kwh > 0 ? r2(spend / kwh) : 0, avgSessionKwh: done.length ? r1(kwh / done.length) : 0,
      km: Math.round(km), fuelSaved: Math.max(0, Math.round(fuelCost - spend)), co2SavedKg: Math.max(0, Math.round(co2)), treesEquivalent: Math.max(0, Math.round(co2 / 21)),
      completionRate: attempts.length ? pct(done.length, attempts.length) : 100,
      cancelled: cur.filter((b) => b.status === "Cancelled").length, noShow,
      streakWeeks: streak,
    },
    deltas: { sessions: delta(done.length, donePrev.length), kwh: delta(kwh, kwhPrev), spend: delta(spend, spendPrev) },
    daily: { kwh: dailySeries(done, days, to, (b) => b.energyKwh || 0), spend: dailySeries(done, days, to, (b) => b.totalCost || 0) },
    monthly: monthlySeries(allRows, 6, to),
    habits: { hours: hm.hours.map((v, h) => ({ h, label: hourLabel(h), v })), days: hm.days.map((v, d) => ({ d, label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d], v })), peakHourLabel: hm.peakHourLabel, peakDayLabel: hm.peakDayLabel },
    topStations: topBy(done, (b) => String(b.stationId), (k, l) => ({ stationId: k, name: l[0].stationName || "Station", sessions: l.length, kwh: r1(sum(l, (b) => b.energyKwh)), spend: r2(sum(l, (b) => b.totalCost)) })),
    payment: splitBy(done, (b) => (b.paymentMethod === "Cash" ? "Cash" : "Online"), ["Online", "Cash"]),
    connectors: splitBy(done, (b) => b.connectorType, []),
    vehicles: topBy(done, (b) => b.vehicleNumber, (k, l) => ({ vehicleNumber: k, category: clsOf(l[0]), sessions: l.length, kwh: r1(sum(l, (b) => b.energyKwh)), spend: r2(sum(l, (b) => b.totalCost)) })),
    upcoming: upcoming && { _id: upcoming._id, stationName: upcoming.stationName, date: upcoming.date, timeSlot: upcoming.timeSlot, chargerLabel: upcoming.chargerLabel, energyKwh: upcoming.energyKwh },
    recent: [...cur].sort((a, b) => (b.date + b.timeSlot).localeCompare(a.date + a.timeSlot)).slice(0, 8).map((b) => ({ _id: b._id, stationName: b.stationName, date: b.date, timeSlot: b.timeSlot, status: b.status, energyKwh: b.energyKwh, totalCost: b.totalCost, paymentMethod: b.paymentMethod })),
    tips,
    assumptions: { gridCo2PerKwh: GRID_CO2_PER_KWH, classes: ASSUME, note: "Savings and CO₂ are estimates from typical efficiency and fuel prices." },
  };
}

// ---- station manager --------------------------------------------------------------------
const isHeavyPort = (p) => p && (p.bayType === "heavy" || (p.vehicleClasses || []).some((c) => c === "bus" || c === "truck"));
function buildManagerInsights(allRows, stations, { days = 30, now = new Date(), reviews = [], faults = [], pendingSettlement = 0 } = {}) {
  const to = istDate(now), from = addDays(to, -(days - 1)), pFrom = addDays(from, -days), pTo = addDays(from, -1);
  const cur = allRows.filter((b) => inRange(b, from, to)), prev = allRows.filter((b) => inRange(b, pFrom, pTo));
  const done = completed(cur), donePrev = completed(prev);
  const ports = stations.flatMap((s) => (s.chargers || []).map((c) => ({ ...c, stationId: String(s._id) })));
  const portByKey = {}; ports.forEach((p) => (portByKey[`${p.stationId}:${p.id}`] = p));

  const gross = sum(done, (b) => b.totalCost), grossPrev = sum(donePrev, (b) => b.totalCost);
  const earnings = sum(done, (b) => (b.networkTypeAtBooking === "Partner" ? b.partnerPayout : b.totalCost));
  const kwh = sum(done, (b) => b.energyKwh), kwhPrev = sum(donePrev, (b) => b.energyKwh);
  const customers = new Map(); completed(allRows).forEach((b) => customers.set(String(b.userId), (customers.get(String(b.userId)) || 0) + 1));
  const periodCustomers = new Set(done.map((b) => String(b.userId)));
  const repeat = [...periodCustomers].filter((u) => customers.get(u) > 1).length;

  const bookedMin = sum(done, (b) => b.duration || (portByKey[`${b.stationId}:${b.chargerId}`]?.power ? ((b.energyKwh || 0) / portByKey[`${b.stationId}:${b.chargerId}`].power) * 60 : 0));
  const capacityMin = ports.length * days * 24 * 60;
  const attempts = cur.filter((b) => ["Completed", "Cancelled", "NoShow"].includes(b.status));

  const cash = done.filter((b) => b.paymentMethod === "Cash"), online = done.filter((b) => b.paymentMethod !== "Cash");
  const heavy = done.filter((b) => isHeavyPort(portByKey[`${b.stationId}:${b.chargerId}`]));
  const hm = heatmap(cur.filter((b) => ["Completed", "Upcoming"].includes(b.status)));

  const ratingBy = {}; reviews.forEach((r) => { const k = String(r.stationId); (ratingBy[k] = ratingBy[k] || []).push(r.rating); });
  const avg = (a) => (a && a.length ? r1(sum(a, (x) => x) / a.length) : null);

  const perStation = stations.map((s) => {
    const sid = String(s._id), list = done.filter((b) => String(b.stationId) === sid), n = (s.chargers || []).length;
    const min = sum(list, (b) => b.duration || 0);
    return { stationId: sid, name: s.name, status: s.status, approvalStatus: s.approvalStatus, chargers: n, sessions: list.length, kwh: r1(sum(list, (b) => b.energyKwh)), revenue: r2(sum(list, (b) => b.totalCost)), utilization: n ? Math.min(100, pct(min, n * days * 1440)) : 0, rating: avg(ratingBy[sid]), reviews: (ratingBy[sid] || []).length, openFaults: faults.filter((f) => String(f.stationId) === sid && f.status === "Open").length };
  }).sort((a, b) => b.revenue - a.revenue);

  const perCharger = ports.map((p) => {
    const list = done.filter((b) => String(b.stationId) === p.stationId && b.chargerId === p.id);
    return { stationId: p.stationId, stationName: stations.find((s) => String(s._id) === p.stationId)?.name, label: `${p.type} ${p.power}kW #${p.id}`, heavy: isHeavyPort(p), sessions: list.length, kwh: r1(sum(list, (b) => b.energyKwh)), revenue: r2(sum(list, (b) => b.totalCost)) };
  }).sort((a, b) => b.sessions - a.sessions).slice(0, 12);

  const tips = [];
  const util = capacityMin ? pct(bookedMin, capacityMin) : 0;
  if (hm.peakHourLabel) tips.push(`Your busiest hour is ${hm.peakHourLabel}, and ${hm.peakDayLabel} is your busiest day. Make sure chargers are healthy and staffed then.`);
  if (ports.length && util < 10 && done.length) tips.push("Chargers are idle most of the day. Consider off-peak pricing or promoting the station to nearby fleets.");
  if (attempts.length && pct(cur.filter((b) => b.status === "NoShow").length, attempts.length) > 10) tips.push("More than 10% of bookings are no-shows. Reminding drivers on the day usually helps.");
  if (faults.some((f) => f.status === "Open")) tips.push(`${faults.filter((f) => f.status === "Open").length} open fault report(s). Resolving them quickly protects your ratings and bookings.`);
  if (cash.length) tips.push(`${cash.length} cash session(s) this period: ChargeWay's share of cash must be settled in your statement.`);

  return {
    range: { days, from, to },
    kpis: {
      revenue: r2(gross), earnings: r2(earnings), kwh: r1(kwh), sessions: done.length,
      avgTicket: done.length ? r2(gross / done.length) : 0, customers: periodCustomers.size, repeatRate: periodCustomers.size ? pct(repeat, periodCustomers.size) : 0,
      utilization: Math.min(100, util), noShowRate: attempts.length ? pct(cur.filter((b) => b.status === "NoShow").length, attempts.length) : 0,
      cancelRate: attempts.length ? pct(cur.filter((b) => b.status === "Cancelled").length, attempts.length) : 0,
      cashSessions: cash.length, cashAmount: r2(sum(cash, (b) => b.totalCost)), onlineSessions: online.length, onlineAmount: r2(sum(online, (b) => b.totalCost)),
      refundsPending: r2(sum(cur, (b) => b.refundDue)), heavySessions: heavy.length, heavyShare: done.length ? pct(heavy.length, done.length) : 0,
      avgRating: avg(reviews.map((r) => r.rating)), openFaults: faults.filter((f) => f.status === "Open").length, pendingSettlement: r2(pendingSettlement),
    },
    deltas: { revenue: delta(gross, grossPrev), kwh: delta(kwh, kwhPrev), sessions: delta(done.length, donePrev.length) },
    daily: { revenue: dailySeries(done, days, to, (b) => b.totalCost || 0), kwh: dailySeries(done, days, to, (b) => b.energyKwh || 0), sessions: dailySeries(done, days, to, () => 1) },
    monthly: monthlySeries(allRows, 6, to),
    heatmap: hm, perStation, perCharger,
    payment: [{ name: "Online", sessions: online.length, amount: r2(sum(online, (b) => b.totalCost)) }, { name: "Cash", sessions: cash.length, amount: r2(sum(cash, (b) => b.totalCost)) }],
    outcomes: [{ name: "Completed", value: done.length }, { name: "Cancelled", value: cur.filter((b) => b.status === "Cancelled").length }, { name: "No-show", value: cur.filter((b) => b.status === "NoShow").length }],
    tips,
  };
}

// ---- admin ------------------------------------------------------------------------------------
function buildAdminInsights(allRows, { days = 30, now = new Date(), users = [], stations = [], leads = [], faults = [], pendingApprovals = 0, settlements = [], mailFailed = 0 } = {}) {
  const to = istDate(now), from = addDays(to, -(days - 1)), pFrom = addDays(from, -days), pTo = addDays(from, -1);
  const cur = allRows.filter((b) => inRange(b, from, to)), prev = allRows.filter((b) => inRange(b, pFrom, pTo));
  const done = completed(cur), donePrev = completed(prev);
  const take = (b) => (b.networkTypeAtBooking === "Partner" ? (b.platformFee || 0) + (b.partnerCommission || 0) : (b.totalCost || 0));
  const gmv = sum(done, (b) => b.totalCost), gmvPrev = sum(donePrev, (b) => b.totalCost);
  const rev = sum(done, take), revPrev = sum(donePrev, take);
  const kwh = sum(done, (b) => b.energyKwh);
  const attempts = cur.filter((b) => ["Completed", "Cancelled", "NoShow"].includes(b.status));

  const riders = users.filter((u) => u.role === "User"), partners = users.filter((u) => u.role === "Station Manager");
  const inWindow = (u) => { const j = istDate(new Date(u.joinDate)); return j >= from && j <= to; };
  const newRiders = riders.filter(inWindow).length, newRidersPrev = riders.filter((u) => { const j = istDate(new Date(u.joinDate)); return j >= pFrom && j <= pTo; }).length;
  const activeRiders = new Set(done.map((b) => String(b.userId))).size;
  const joinDaily = {}; riders.filter(inWindow).forEach((u) => { const j = istDate(new Date(u.joinDate)); joinDaily[j] = (joinDaily[j] || 0) + 1; });

  const stageOrder = ["New", "Contacted", "Qualified", "Site Evaluation", "Commercial Proposal", "Agreement", "Investment", "Installation", "Inspection", "Launch", "Operating"];
  const funnel = stageOrder.map((s, i) => ({ stage: s, count: leads.filter((l) => l.status !== "Closed" && stageOrder.indexOf(l.status) >= i).length, now: leads.filter((l) => l.status === s).length }));
  const stationStatus = ["Online", "Offline", "Maintenance"].map((s) => ({ name: s, value: stations.filter((x) => x.status === s && (x.approvalStatus || "Approved") === "Approved").length })).concat([{ name: "Pending approval", value: stations.filter((x) => x.approvalStatus === "Pending").length }]);
  const ports = stations.flatMap((s) => s.chargers || []);

  const byStation = topBy(done, (b) => String(b.stationId), (k, l) => ({ stationId: k, name: l[0].stationName || "Station", sessions: l.length, kwh: r1(sum(l, (b) => b.energyKwh)), revenue: r2(sum(l, (b) => b.totalCost)), take: r2(sum(l, take)) }), 8);
  byStation.sort((a, b) => b.revenue - a.revenue);

  const owed = sum(settlements.filter((s) => ["Draft", "Approved"].includes(s.status) && s.netPayable > 0), (s) => s.netPayable);
  const receivable = sum(settlements.filter((s) => ["Draft", "Approved"].includes(s.status) && s.netPayable < 0), (s) => -s.netPayable);

  const hm = heatmap(done);
  const tips = [];
  if (pendingApprovals) tips.push(`${pendingApprovals} partner application${pendingApprovals > 1 ? "s are" : " is"} waiting for review. Quick replies keep partners engaged.`);
  const stale = leads.filter((l) => l.status === "New" && Date.now() - new Date(l.createdAt).getTime() > 3 * 864e5).length;
  if (stale) tips.push(`${stale} enquir${stale > 1 ? "ies have" : "y has"} been in "New" for over 3 days. Contact them to keep the pipeline moving.`);
  if (sum(cur, (b) => b.refundDue) > 0) tips.push(`₹${Math.round(sum(cur, (b) => b.refundDue))} of refunds could not be issued automatically and need manual action.`);
  if (mailFailed) tips.push(`${mailFailed} email(s) failed to send in the last 7 days. Check Email log and your email setup.`);
  if (hm.peakHourLabel) tips.push(`Platform demand peaks at ${hm.peakHourLabel} on ${hm.peakDayLabel}s.`);

  return {
    range: { days, from, to },
    kpis: {
      gmv: r2(gmv), revenue: r2(rev), kwh: r1(kwh), sessions: done.length, avgTicket: done.length ? r2(gmv / done.length) : 0,
      activeRiders, newRiders, totalRiders: riders.length, partners: partners.length,
      stations: stations.filter((s) => (s.approvalStatus || "Approved") === "Approved").length, chargers: ports.length, pendingApprovals,
      completionRate: attempts.length ? pct(done.length, attempts.length) : 100, cancelRate: attempts.length ? pct(cur.filter((b) => b.status === "Cancelled").length, attempts.length) : 0, noShowRate: attempts.length ? pct(cur.filter((b) => b.status === "NoShow").length, attempts.length) : 0,
      refundsPending: r2(sum(cur, (b) => b.refundDue)), cashShare: done.length ? pct(done.filter((b) => b.paymentMethod === "Cash").length, done.length) : 0,
      openFaults: faults.filter((f) => f.status === "Open").length, payableToPartners: r2(owed), receivableFromPartners: r2(receivable),
      openLeads: leads.filter((l) => !["Closed", "Operating"].includes(l.status)).length, newLeads: leads.filter((l) => l.status === "New").length,
      co2Kg: Math.round(kwh * GRID_CO2_PER_KWH),
    },
    deltas: { gmv: delta(gmv, gmvPrev), revenue: delta(rev, revPrev), sessions: delta(done.length, donePrev.length), riders: delta(newRiders, newRidersPrev) },
    daily: { gmv: dailySeries(done, days, to, (b) => b.totalCost || 0), revenue: dailySeries(done, days, to, take), sessions: dailySeries(done, days, to, () => 1), signups: lastN(days, to).map((d) => ({ date: d, label: d.slice(8, 10) + " " + MONTHS[Number(d.slice(5, 7)) - 1], value: joinDaily[d] || 0 })) },
    monthly: monthlySeries(allRows, 6, to),
    heatmap: hm, funnel, stationStatus, topStations: byStation,
    payment: splitBy(done, (b) => (b.paymentMethod === "Cash" ? "Cash" : "Online"), ["Online", "Cash"]),
    network: splitBy(done, (b) => (b.networkTypeAtBooking === "Partner" ? "Partner stations" : "Owned stations"), ["Owned stations", "Partner stations"]),
    outcomes: [{ name: "Completed", value: done.length }, { name: "Cancelled", value: cur.filter((b) => b.status === "Cancelled").length }, { name: "No-show", value: cur.filter((b) => b.status === "NoShow").length }],
    tips,
  };
}

module.exports = { buildUserInsights, buildManagerInsights, buildAdminInsights, istDate, hourOf, addDays };

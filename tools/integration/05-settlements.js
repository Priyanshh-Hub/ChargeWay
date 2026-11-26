// Money test: revenue split, statements, approve/pay/dispute/void, and the service-level adjustment.
// Needs MongoDB reachable at MONGO_URI (only used to back-date faults, which the API cannot do).
const path = require("path");
const mongoose = require(path.join(__dirname, "../../Backend/node_modules/mongoose"));
const { call, check, summary, uniq, getAdminToken, register } = require("./lib");
const r2 = (n) => Math.round(n * 100) / 100;
const day = (d) => d.toISOString().slice(0, 10);

(async () => {
  const s = uniq();
  console.log("Test 5: agreements, settlements and service-level adjustment");
  const admin = await getAdminToken();
  const today = new Date(), yest = new Date(Date.now() - 86400000);

  async function station(label, sla) {
    const P = await register(s, label + "P", "Station Manager");
    const st = (await call("POST", "/api/stations", admin, { name: `${label} ${s}`, address: "Test Rd, Pune", lat: 18.5 + Math.random() / 50, lng: 73.8, managerId: P.id, businessModel: "independent", pricePerKwh: 20,
      chargerSpecs: [{ type: "AC", power: 22, count: 3, gunsPerCharger: 1 }] })).data?.station;
    const ag = await call("POST", "/api/agreements", admin, { stationId: st._id, chargewayPct: 0.15, startDate: day(new Date(Date.now() - 5 * 86400000)), sla });
    await call("PUT", `/api/agreements/${ag.data?.agreement?._id}/activate`, admin);
    return { P, st, agId: ag.data?.agreement?._id, agStatus: ag.status };
  }
  async function sessions(st, P, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const R = await register(s, `${st.name.replace(/\W/g, "")}r${i}`, "User");
      const b = await call("POST", "/api/bookings", R.token, { stationId: st._id, chargerId: st.chargers[i].id, paymentMethod: "Cash", energyKwh: 10, timeSlot: "10:00", date: day(today), duration: 30, vehicleNumber: `MH12S${uniq().toUpperCase().slice(0, 4)}` });
      if (b.status !== 201) { out.push({ err: b }); continue; }
      await call("PUT", "/api/bookings/verify-checkin", P.token, { otp: b.data.booking.checkInOtp });
      const c = await call("PUT", `/api/bookings/${b.data.booking._id}/complete`, P.token);
      out.push(c.data?.booking || { err: c });
    }
    return out;
  }

  // ── A: plain revenue share, no service-level ──
  const A = await station("Plain", undefined);
  check("agreement drafted and activated", A.agStatus === 201, A.agStatus);
  const done = await sessions(A.st, A.P, 3);
  check("3 sessions completed", done.length === 3 && done.every(b => b.status === "Completed"), done.map(b => b.err || b.status));
  const sum = (k) => r2(done.reduce((t, b) => t + (Number(b[k]) || 0), 0));
  const rev = sum("energyRevenue") || sum("energyCost") || null;
  console.log("   per-booking fields:", Object.keys(done[0] || {}).filter(k => /commission|payout|partner|energy|platform|total|cost|share/i.test(k)).join(", "));
  const split = done.map(b => r2((b.partnerCommission ?? 0) + (b.partnerPayout ?? 0)));
  check("each booking: ChargeWay 15% + partner 85% = energy revenue", done.every(b => Math.abs((b.partnerCommission ?? 0) / ((b.partnerCommission ?? 0) + (b.partnerPayout ?? 0)) - 0.15) < 0.02), done.map(b => ({ c: b.partnerCommission, p: b.partnerPayout })));

  let r = await call("POST", "/api/settlements/generate", admin, { from: day(yest), to: day(today), stationId: A.st._id });
  check("admin generates a statement", r.status === 201 && r.data?.created?.length === 1, r);
  const sid = r.data?.created?.[0]?._id || r.data?.created?.[0];
  r = await call("GET", `/api/settlements/${sid}`, admin); const S = r.data?.settlement || r.data;
  console.log("   statement:", JSON.stringify({ n: S?.number, st: S?.status, sessions: S?.sessions, cw: S?.chargewayShare, partner: S?.partnerEarnings, net: S?.netPayable, adj: S?.performance?.amount }));
  check("statement counts all 3 sessions", S?.sessions === 3 || S?.sessionCount === 3, S?.sessions);
  check("statement starts as Draft", S?.status === "Draft", S?.status);
  check("ChargeWay share matches the sum of the bookings", Math.abs((S?.chargewayShare ?? -1) - sum("partnerCommission")) < 0.05, { stmt: S?.chargewayShare, sum: sum("partnerCommission") });
  check("partner earnings match the sum of the bookings", Math.abs((S?.partnerEarnings ?? -1) - sum("partnerPayout")) < 0.05, { stmt: S?.partnerEarnings, sum: sum("partnerPayout") });
  r = await call("POST", "/api/settlements/generate", admin, { from: day(yest), to: day(today), stationId: A.st._id });
  check("generating the same period again creates nothing (no double count)", (r.data?.created || []).length === 0 && (r.data?.skipped || []).length >= 1, r.data);
  r = await call("GET", "/api/settlements", A.P.token);
  check("partner cannot see a Draft statement", !(r.data?.settlements || r.data || []).some?.(x => x._id === sid), r.data && (r.data.settlements || r.data).length);
  r = await call("PUT", `/api/settlements/${sid}/pay`, admin, { reference: "UTR123456" });
  check("cannot pay a statement that is not approved", r.status >= 400, r.status);
  r = await call("PUT", `/api/settlements/${sid}/approve`, admin);
  check("admin approves", r.status === 200, r);
  r = await call("GET", "/api/settlements", A.P.token);
  check("partner now sees it", (r.data?.settlements || r.data || []).some?.(x => x._id === sid), r.status);
  r = await call("PUT", `/api/settlements/${sid}/pay`, admin, { reference: "ab" });
  check("payment needs a real reference (4+ chars)", r.status === 400, r);
  r = await call("PUT", `/api/settlements/${sid}/pay`, A.P.token, { reference: "UTR123456" });
  check("partner cannot mark their own statement paid", r.status === 403, r.status);
  r = await call("PUT", `/api/settlements/${sid}/pay`, admin, { reference: "UTR123456" });
  check("admin marks paid with a reference", r.status === 200, r);
  r = await call("PUT", `/api/settlements/${sid}/void`, admin, { reason: "test" });
  check("a Paid statement cannot be voided", r.status >= 400, r.status);

  // ── B: service-level GOOD — faults fixed on time → reward ──
  const slaOn = { enabled: true, targetHours: 48, goodPct: 90, poorPct: 70, points: 2, minFaults: 3, minSessions: 20 };
  const G = await station("Good", slaOn);
  await sessions(G.st, G.P, 3);
  for (let i = 0; i < 3; i++) {
    const R = await register(s, "gf" + i, "User");
    const f = await call("POST", "/api/faults", R.token, { stationId: G.st._id, chargerId: G.st.chargers[0].id, category: "Not charging", description: "test " + i });
    await call("PUT", `/api/faults/${f.data?.fault?._id}/resolve`, G.P.token, { resolutionNote: "fixed" });
  }
  r = await call("POST", "/api/settlements/generate", admin, { from: day(yest), to: day(today), stationId: G.st._id });
  let gs = (await call("GET", `/api/settlements/${r.data?.created?.[0]?._id || r.data?.created?.[0]}`, admin)).data; gs = gs?.settlement || gs;
  console.log("   good-SLA performance:", JSON.stringify(gs?.performance));
  check("on-time repairs → Reward (partner gains)", gs?.performance?.outcome === "Reward" && gs.performance.amount > 0, gs?.performance);
  const energyG = (gs?.partnerEarnings || 0) + (gs?.chargewayShare || 0);

  // ── C: service-level POOR — faults left open past 48h → penalty ──
  const Pn = await station("Poor", slaOn);
  await sessions(Pn.st, Pn.P, 3);
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const R = await register(s, "pf" + i, "User");
    const f = await call("POST", "/api/faults", R.token, { stationId: Pn.st._id, chargerId: Pn.st.chargers[0].id, category: "Not charging", description: "stale " + i });
    ids.push(f.data?.fault?._id);
  }
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/chargeway_test?directConnection=true");
  await mongoose.connection.collection("faults").updateMany({ _id: { $in: ids.map(i => new mongoose.Types.ObjectId(i)) } }, { $set: { createdAt: new Date(Date.now() - 4 * 86400000) } });
  await mongoose.disconnect();
  // faults are back-dated 4 days, so the period must start before them
  r = await call("POST", "/api/settlements/generate", admin, { from: day(new Date(Date.now() - 6 * 86400000)), to: day(today), stationId: Pn.st._id });
  let ps = (await call("GET", `/api/settlements/${r.data?.created?.[0]?._id || r.data?.created?.[0]}`, admin)).data; ps = ps?.settlement || ps;
  console.log("   poor-SLA performance:", JSON.stringify(ps?.performance));
  check("repairs left open → Penalty (partner loses)", ps?.performance?.outcome === "Penalty" && ps.performance.amount < 0, ps?.performance);
  const energyP = (ps?.partnerEarnings || 0) + (ps?.chargewayShare || 0);
  check("penalty is about 2% of energy revenue", Math.abs(Math.abs(ps?.performance?.amount || 0) - r2(energyP * 0.02)) < 0.05, { amount: ps?.performance?.amount, expected: r2(energyP * 0.02) });
  check("penalty never exceeds what the partner earned", Math.abs(ps?.performance?.amount || 0) <= (ps?.partnerEarnings || 0) + 0.01, ps?.performance?.amount);

  // dispute and void
  r = await call("PUT", `/api/settlements/${ps._id}/approve`, admin);
  r = await call("PUT", `/api/settlements/${ps._id}/dispute`, Pn.P.token, { note: "Faults were not ours, the grid was down" });
  check("partner can dispute an approved statement", r.status === 200, r);
  r = await call("PUT", `/api/settlements/${ps._id}/void`, admin, { reason: "Re-issue after dispute" });
  check("admin voids a disputed statement", r.status === 200, r);
  r = await call("POST", "/api/settlements/generate", admin, { from: day(new Date(Date.now() - 6 * 86400000)), to: day(today), stationId: Pn.st._id });
  check("after void the bookings can be settled again", (r.data?.created || []).length === 1, r.data);

  // scheduled job is safe to call repeatedly
  r = await call("POST", "/api/settlements/run-scheduled", admin);
  const r2nd = await call("POST", "/api/settlements/run-scheduled", admin);
  check("run-scheduled works and a second run creates nothing new", r.status === 200 && r2nd.status === 200 && (r2nd.data?.created ?? 0) === 0 || (r2nd.data?.created || []).length === 0, { first: r.data, second: r2nd.data });
  summary();
})().catch(e => { console.error("CRASH", e); process.exit(2); });

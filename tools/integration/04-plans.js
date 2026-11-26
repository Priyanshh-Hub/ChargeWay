// Run once normally, and once with the server started with STATION_PLANS_ENFORCED=true and ENFORCED=true here.
const { call, check, summary, uniq, getAdminToken, register } = require("./lib");
const ENFORCED = process.env.ENFORCED === "true";
(async () => {
  const s = uniq();
  console.log("Test 4: plans (fleet + station software)  enforcement:", ENFORCED ? "ON" : "off");
  const admin = await getAdminToken();
  const M = await register(s, "fleetmgr", "Station Manager");
  const st = (await call("POST", "/api/stations", admin, { name: "Fleet Hub " + s, address: "Hinjewadi, Pune", lat: 18.59, lng: 73.73, managerId: M.id, businessModel: "owned", pricePerKwh: 17,
    chargerSpecs: [{ type: "DC Fast", power: 60, count: 2, gunsPerCharger: 1 }] })).data?.station;

  // ── Fleet plan ──
  let r = await call("GET", "/api/fleet/subscription", M.token);
  check("starts on the free Planner (5 vehicles, no reservations)", r.data?.current?.plan === "free" && r.data?.current?.maxVehicles === 5 && r.data?.current?.canReserve === false, r.data?.current);
  let made = 0, last;
  for (let i = 0; i < 6; i++) { last = await call("POST", "/api/fleet/vehicles", M.token, { name: "Van " + i, plate: `MH12FL${100 + i}`, batteryKwh: 40, category: "Car" }); if (last.status === 201) made++; }
  check("free plan allows 5 saved vehicles and refuses the 6th (402 PLAN_LIMIT)", made === 5 && last.status === 402 && last.data?.code === "PLAN_LIMIT", { made, last: last.status });
  const dupe = await call("POST", "/api/fleet/vehicles", M.token, { name: "Dup", plate: "MH12FL100", batteryKwh: 40 });
  check("same plate twice is refused", dupe.status === 402 || dupe.status === 409, dupe.status);

  const when = (min) => new Date(Date.now() + min * 60000).toISOString();
  const entries = [{ startTime: when(120), energyKwh: 30, durationMinutes: 50, unit: st.chargers[0].unit, vehicleName: "Van 0", plate: "MH12FL100", powerKw: 50 },
                   { startTime: when(125), energyKwh: 20, durationMinutes: 40, unit: st.chargers[1].unit, vehicleName: "Van 1", plate: "MH12FL101", powerKw: 50 }];
  r = await call("POST", "/api/fleet/reserve", M.token, { stationId: st._id, entries });
  check("free plan cannot reserve (402 PLAN_REQUIRED)", r.status === 402 && r.data?.code === "PLAN_REQUIRED", r);

  r = await call("POST", "/api/fleet/subscription/request", M.token, { plan: "pro", note: "test" });
  check("manager requests Pro", r.status === 201, r);
  const subId = r.data?.subscription?._id;
  r = await call("GET", "/api/fleet/subscription", M.token);
  check("a request alone does not unlock anything", r.data?.current?.plan === "free" && r.data?.current?.requested === "pro", r.data?.current);
  r = await call("POST", `/api/fleet/subscriptions/${subId}/activate`, M.token, { priceMonthly: 1500, months: 1 });
  check("a manager cannot activate their own plan", r.status === 403, r.status);
  r = await call("POST", `/api/fleet/subscriptions/${subId}/activate`, admin, { priceMonthly: 1500, months: 1, paymentReference: "UTR123456" });
  check("admin activates Pro with a payment reference", r.status === 200 && r.data?.subscription?.status === "Active", r);
  const end1 = new Date(r.data?.subscription?.endsAt);
  r = await call("GET", "/api/fleet/subscription", M.token);
  check("Pro is now effective (50 vehicles, can reserve)", r.data?.current?.plan === "pro" && r.data?.current?.canReserve === true, r.data?.current);
  r = await call("POST", "/api/fleet/vehicles", M.token, { name: "Van 6", plate: "MH12FL106", batteryKwh: 40 });
  check("6th vehicle now allowed", r.status === 201, r);
  r = await call("POST", "/api/fleet/reserve", M.token, { stationId: st._id, entries });
  check("reserve this plan creates real bookings with PINs", r.status === 201 && r.data?.bookings?.length === 2 && r.data.bookings.every(b => /^\d{4}$/.test(b.checkInOtp)), r);
  const mine = await call("GET", "/api/fleet/reservations", M.token);
  check("reservations list shows them", (mine.data?.reservations || mine.data?.bookings || []).length >= 2 || JSON.stringify(mine.data).includes("Van 0"), mine.data && Object.keys(mine.data));
  r = await call("POST", "/api/fleet/reserve", M.token, { stationId: st._id, entries: [{ ...entries[0], startTime: when(-60) }] });
  check("a start time in the past is refused", r.status === 400, r);

  // extend adds time, does not lose paid days
  await call("POST", "/api/fleet/subscription/request", M.token, { plan: "pro" });
  r = await call("POST", `/api/fleet/subscriptions/${subId}/activate`, admin, { priceMonthly: 1500, months: 2, paymentReference: "UTR2" });
  const end2 = new Date(r.data?.subscription?.endsAt);
  check("extending adds months on top of the current end date", end2 > new Date(end1.getTime() + 55 * 86400000), { end1, end2 });
  r = await call("POST", `/api/fleet/subscriptions/${subId}/cancel`, admin);
  r = await call("GET", "/api/fleet/subscription", M.token);
  check("cancelled plan drops back to Planner", r.data?.current?.plan === "free", r.data?.current);

  // ── Station software plan (independent partner) ──
  const P = await register(s, "indep", "Station Manager");
  await call("POST", "/api/stations", admin, { name: "Indie " + s, address: "Aundh, Pune", lat: 18.56, lng: 73.8, managerId: P.id, businessModel: "independent", pricePerKwh: 15, chargerSpecs: [{ type: "AC", power: 7.4, count: 1, gunsPerCharger: 1 }] });
  r = await call("GET", "/api/station-plans/subscription", P.token);
  console.log("   station plan:", JSON.stringify(r.data?.current), "enforced:", r.data?.enforced);
  check("server reports the expected enforcement flag", r.data?.enforced === ENFORCED, r.data?.enforced);
  r = await call("GET", "/api/analytics", P.token);
  check(ENFORCED ? "enforcement ON: independent partner without Growth gets 402 on Analytics" : "enforcement off: Analytics open", ENFORCED ? r.status === 402 && r.data?.code === "PLAN_REQUIRED" : r.status === 200, r);
  r = await call("POST", "/api/station-plans/subscription/request", P.token, { note: "please" });
  const sid = r.data?.subscription?._id; check("partner requests Growth", r.status === 201, r);
  r = await call("POST", `/api/station-plans/subscriptions/${sid}/activate`, admin, { priceMonthly: 999, months: 1, paymentReference: "UTR9" });
  check("admin activates Growth", r.status === 200, r);
  r = await call("GET", "/api/analytics", P.token);
  check("Growth partner can open Analytics", r.status === 200, r);

  // owner who is NOT the manager of an independent station (the v15 split)
  const O = await register(s, "indepowner", "Station Manager"), H = await register(s, "indephire", "Station Manager");
  await call("POST", "/api/stations", admin, { name: "Indie2 " + s, address: "Wakad, Pune", lat: 18.6, lng: 73.76, managerId: H.id, ownerId: O.id, businessModel: "independent", pricePerKwh: 15, chargerSpecs: [{ type: "AC", power: 7.4, count: 1, gunsPerCharger: 1 }] });
  r = await call("GET", "/api/analytics", O.token);
  console.log("   owner-not-manager analytics status:", r.status);
  check(ENFORCED ? "enforcement ON: an owner who does not manage also needs Growth for Analytics" : "enforcement off: owner can open Analytics", ENFORCED ? r.status === 402 : r.status === 200, r.status);
  summary();
})().catch(e => { console.error("CRASH", e); process.exit(2); });

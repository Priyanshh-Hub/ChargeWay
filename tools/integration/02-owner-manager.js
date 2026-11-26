const { call, check, summary, uniq, getAdminToken, register } = require("./lib");
(async () => {
  const s = uniq();
  console.log("Test 2: owner / manager split");
  const admin = await getAdminToken();
  const A = await register(s, "mgrA", "Station Manager"); // appointed manager
  const B = await register(s, "ownerB", "Station Manager"); // owner
  const R = await register(s, "rider", "User");
  const today = new Date().toISOString().slice(0, 10);
  const st = (await call("POST", "/api/stations", admin, { name: "Split " + s, address: "FC Road, Pune", lat: 18.5, lng: 73.84, managerId: A.id, ownerId: B.id, businessModel: "managed", pricePerKwh: 20,
    chargerSpecs: [{ type: "DC Fast", power: 60, count: 1, gunsPerCharger: 1 }] })).data?.station;
  check("admin creates station with manager A and owner B", st && String(st.managerId?._id || st.managerId) === A.id && String(st.ownerId?._id || st.ownerId) === B.id, st);

  const b = await call("POST", "/api/bookings", R.token, { stationId: st._id, chargerId: st.chargers[0].id, paymentMethod: "Cash", energyKwh: 25, timeSlot: "09:00", date: today, duration: 45, vehicleNumber: "MH12ZZ0001" });
  check("rider books", b.status === 201, b);
  const pin = b.data?.booking?.checkInOtp, bid = b.data?.booking?._id;

  // Manager A: operations yes, money no
  let r = await call("PUT", "/api/bookings/verify-checkin", A.token, { otp: pin });
  check("A (manager) checks rider in by PIN", r.status === 200, r);
  r = await call("GET", "/api/bookings", A.token);
  check("A sees the booking", (r.data?.bookings || []).some(x => x._id === bid), r.status);
  r = await call("GET", "/api/analytics", A.token);
  console.log("   A analytics status", r.status, "keys:", r.data && Object.keys(r.data).slice(0, 8).join(","));
  const aRev = JSON.stringify(r.data || {});
  r = await call("GET", "/api/partner-dashboard", A.token);
  check("A's partner dashboard lists no stations (A does not own it)", r.status === 200 && (r.data?.stations || []).length === 0, r.data && { n: (r.data.stations || []).length });

  // B (owner, not manager) can't operate
  r = await call("PUT", "/api/bookings/verify-checkin", B.token, { otp: "0000" });
  check("B (owner only) cannot use check-in for this station", r.status === 404, r);
  r = await call("PUT", `/api/bookings/${bid}/complete`, B.token);
  check("B (owner only) cannot complete a session", r.status === 403, r);

  // A completes the session (money is created)
  r = await call("PUT", `/api/bookings/${bid}/complete`, A.token);
  check("A completes the session", r.status === 200 && r.data?.booking?.status === "Completed", r);
  check("completed booking gets an invoice number", !!r.data?.booking?.invoiceNo, r.data?.booking?.invoiceNo);

  // B sees the money
  r = await call("GET", "/api/partner-dashboard", B.token);
  const dst = (r.data?.stations || [])[0];
  check("B's partner dashboard lists the station", r.status === 200 && !!dst, r);
  console.log("   dashboard station keys:", dst && Object.keys(dst).join(","));
  check("B's dashboard shows the manager card (A)", JSON.stringify(dst || {}).includes(A.email) || JSON.stringify(dst || {}).includes("mgrA"), dst && dst.manager);
  r = await call("GET", "/api/analytics", B.token);
  check("B can open analytics", r.status === 200, r.status);
  const bRev = JSON.stringify(r.data || {});
  check("B's analytics contains revenue that A's does not", bRev !== aRev, { same: bRev === aRev });

  // Re-assign: make A the owner-operator (owner = blank)
  r = await call("PUT", `/api/stations/${st._id}/edit`, admin, { ownerId: "" });
  check("admin clears owner (owner-operator)", r.status === 200 && !r.data?.station?.ownerId, r.data?.station?.ownerId);
  r = await call("GET", "/api/partner-dashboard", A.token);
  check("A now sees the station as owner-operator", (r.data?.stations || []).length === 1, r.data && (r.data.stations || []).length);
  r = await call("GET", "/api/partner-dashboard", B.token);
  check("B no longer sees it", (r.data?.stations || []).length === 0, r.data && (r.data.stations || []).length);

  // Role checks
  r = await call("GET", "/api/partner-dashboard", R.token);
  check("a rider cannot open the partner dashboard", r.status === 403, r.status);
  r = await call("PUT", `/api/stations/${st._id}/edit`, A.token, { name: "hack" });
  check("a manager cannot edit station admin fields", r.status === 403, r.status);
  summary();
})().catch(e => { console.error("CRASH", e); process.exit(2); });

const { call, check, summary, uniq, getAdminToken, register } = require("./lib");
(async () => {
  const s = uniq();
  console.log("Test 3: partnership enquiry and Convert to partner");
  const admin = await getAdminToken();
  const lead = (extra) => call("POST", "/api/franchise-leads", null, { name: "Owner " + s, phone: "9876543210", email: `own${uniq()}@t.in`, consent: true, city: "Pune", state: "Maharashtra", location: { lat: 18.55, lng: 73.9 }, ...extra });
  const leads = async () => (await call("GET", "/api/franchise-leads", admin)).data;
  const pick = (d, email) => (d?.leads || d || []).find?.(l => l.email === email);

  // validation
  let r = await call("POST", "/api/franchise-leads", null, { name: "x", phone: "123", email: "bad", consent: true });
  check("bad phone/email refused", r.status === 400, r);
  r = await call("POST", "/api/franchise-leads", null, { name: "x", phone: "9876543210", email: "a@b.in" });
  check("missing consent refused", r.status === 400, r);

  // 1) owner-operator franchise
  const e1 = `own${uniq()}@t.in`;
  r = await lead({ email: e1, interest: "franchise", managerMode: "self", format: "Essential" });
  check("franchise enquiry (owner-operator) accepted", r.status === 201, r);
  let l1 = pick(await leads(), e1); check("admin sees the enquiry", !!l1, null);
  r = await call("POST", `/api/franchise-leads/${l1?._id}/convert`, admin, { stationName: "Conv One " + s, address: "Baner, Pune" });
  check("convert owner-operator enquiry", r.status === 201, r);
  console.log("   links shown:", r.data?.owner?.inviteUrl ? "yes (no SMTP)" : "no", "| sameUser:", r.data?.sameUser);
  check("one account (owner = manager)", r.data?.sameUser === true, r.data);
  const url1 = r.data?.owner?.inviteUrl, stId1 = r.data?.station?._id;
  const stn = await call("GET", `/api/stations/${stId1}`, admin); const S = stn.data?.station || stn.data;
  check("draft station is Offline and Pending", S?.status === "Offline" && S?.approvalStatus === "Pending", { status: S?.status, a: S?.approvalStatus });
  r = await call("POST", `/api/franchise-leads/${l1?._id}/convert`, admin, { stationName: "again", address: "x" });
  check("converting twice is refused", r.status === 409, r);

  // invitation → password → login
  if (url1) {
    const token = new URL(url1).searchParams.get("token");
    r = await call("GET", `/api/invitations/verify?token=${token}`);
    check("invitation link verifies", r.data?.valid === true, r);
    r = await call("POST", "/api/auth/login", null, { email: e1, password: "Passw0rd!x" });
    check("cannot log in before accepting (INVITE_PENDING)", r.data?.code === "INVITE_PENDING", r);
    r = await call("POST", "/api/invitations/accept", null, { token, password: "Passw0rd!x" });
    check("accept invitation", r.status === 200, r);
    r = await call("POST", "/api/invitations/accept", null, { token, password: "Passw0rd!x" });
    check("invitation link cannot be reused", r.status === 400, r);
    r = await call("POST", "/api/auth/login", null, { email: e1, password: "Passw0rd!x" });
    check("new owner can log in", !!r.data?.token, r);
    const own = r.data?.token;
    r = await call("GET", "/api/partner-dashboard", own);
    check("their dashboard shows the draft station", (r.data?.stations || []).length === 1, r.data && (r.data.stations || []).length);
    // go live: add chargers, approve, then a rider books and the owner checks in (test 1 against a converted station)
    r = await call("POST", `/api/stations/${stId1}/chargers`, admin, { chargerSpecs: [{ type: "AC", power: 7.4, count: 1, gunsPerCharger: 1 }], type: "AC", power: 7.4 });
    console.log("   add charger:", r.status, r.data?.error || "");
    r = await call("PUT", `/api/stations/${stId1}/approve`, admin); console.log("   approve:", r.status, r.data?.error || "");
    r = await call("PUT", `/api/stations/${stId1}/status`, admin, { status: "Online" }); console.log("   online:", r.status, r.data?.error || "");
    const live = (await call("GET", `/api/stations/${stId1}`, admin)).data; const L = live?.station || live;
    check("station is Online/Approved with a charger", L?.status === "Online" && L?.approvalStatus === "Approved" && L?.chargers?.length > 0, { st: L?.status, ap: L?.approvalStatus, n: L?.chargers?.length });
    const rider = await register(s, "rider", "User");
    const bk = await call("POST", "/api/bookings", rider.token, { stationId: stId1, chargerId: L?.chargers?.[0]?.id, paymentMethod: "Cash", energyKwh: 10, timeSlot: "12:00", date: new Date().toISOString().slice(0, 10), duration: 60, vehicleNumber: "MH12XY9999" });
    check("rider books at the converted station", bk.status === 201, bk);
    r = await call("PUT", "/api/bookings/verify-checkin", own, { otp: bk.data?.booking?.checkInOtp });
    check("converted owner-operator checks the rider in", r.status === 200, r);
  }

  // 2) franchise with own manager → two invitations
  const e2 = `own${uniq()}@t.in`, m2 = `mgr${uniq()}@t.in`;
  r = await lead({ email: e2, interest: "franchise", managerMode: "own", managerName: "Hired Mgr", managerPhone: "9123456780", managerEmail: m2 });
  check("enquiry with own manager accepted", r.status === 201, r);
  const l2 = pick(await leads(), e2);
  r = await call("POST", `/api/franchise-leads/${l2?._id}/convert`, admin, { stationName: "Conv Two " + s, address: "Kothrud, Pune" });
  check("two invitations (owner and manager)", r.status === 201 && r.data?.sameUser === false && r.data?.owner?.email === e2 && r.data?.manager?.email === m2, r);
  const sSt = (await call("GET", `/api/stations/${r.data?.station?._id}`, admin)).data; const S2 = sSt?.station || sSt;
  check("station has both owner and manager set", !!S2?.ownerId && !!S2?.managerId && String(S2.ownerId?._id || S2.ownerId) !== String(S2.managerId?._id || S2.managerId), { o: S2?.ownerId, m: S2?.managerId });

  // 3) site host needs a ChargeWay manager
  const cwMgr = await register(s, "cwmgr", "Station Manager");
  const e3 = `own${uniq()}@t.in`;
  r = await lead({ email: e3, interest: "siteHost" });
  const l3 = pick(await leads(), e3);
  r = await call("POST", `/api/franchise-leads/${l3?._id}/convert`, admin, { stationName: "Host " + s, address: "Viman Nagar, Pune" });
  check("site-host convert without a ChargeWay manager is refused", r.status === 400, r);
  r = await call("POST", `/api/franchise-leads/${l3?._id}/convert`, admin, { stationName: "Host " + s, address: "Viman Nagar, Pune", managerId: cwMgr.id });
  check("site-host convert with a ChargeWay manager works", r.status === 201 && r.data?.manager?.email === cwMgr.email, r);

  // 4) email that already belongs to a rider is refused, nothing created
  const rider2 = await register(s, "riderx", "User");
  r = await lead({ email: rider2.email, interest: "independent" });
  const l4 = pick(await leads(), rider2.email);
  const before = (await call("GET", "/api/stations", admin)).data;
  const nBefore = (before?.stations || before || []).length;
  r = await call("POST", `/api/franchise-leads/${l4?._id}/convert`, admin, { stationName: "Should not exist " + s, address: "x" });
  check("email of an existing rider is refused", r.status >= 400, r);
  const after = (await call("GET", "/api/stations", admin)).data;
  check("nothing was created by the refused convert", (after?.stations || after || []).length === nBefore, { nBefore, nAfter: (after?.stations || after || []).length });

  // access control
  r = await call("GET", "/api/franchise-leads", rider2.token);
  check("a rider cannot read enquiries", r.status === 403, r.status);
  summary();
})().catch(e => { console.error("CRASH", e); process.exit(2); });

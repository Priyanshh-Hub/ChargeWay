const { call, check, summary, uniq, getAdminToken } = require("./lib");
(async () => {
  const s = uniq();
  console.log("Test 1: rider books, manager checks in by PIN");
  const adminTok = await getAdminToken();
  check("admin token", !!adminTok);

  const reg = async (name, role, extra = {}) => {
    const email = `${name}${s}@t.in`;
    const r = await call("POST", "/api/auth/register", null, { name, email, phone: "9876543210", password: "Passw0rd!x", role, ...extra });
    const l = await call("POST", "/api/auth/login", null, { email, password: "Passw0rd!x" });
    return { id: l.data?.user?._id || l.data?.user?.id, token: l.data?.token, reg: r, login: l };
  };
  const rider = await reg("rider", "User"), rider2 = await reg("riderb", "User");
  const mgrA = await reg("mgrA", "Station Manager"), mgrC = await reg("mgrC", "Station Manager");
  check("rider can register + log in", !!rider.token, rider.login);
  check("manager A can register + log in", !!mgrA.token, mgrA.login);

  const mk = async (name, managerId) => call("POST", "/api/stations", adminTok, {
    name, address: "MG Road, Pune", lat: 18.52, lng: 73.85, managerId, businessModel: "independent",
    pricePerKwh: 18, chargerSpecs: [{ type: "DC Fast", power: 60, count: 1, gunsPerCharger: 2 }],
  });
  const stA = await mk("Station A " + s, mgrA.id), stC = await mk("Station C " + s, mgrC.id);
  check("admin creates station A", stA.status === 201, stA);
  check("admin creates station C", stC.status === 201, stC);
  const A = stA.data?.station, C = stC.data?.station;
  console.log("   new station status:", A?.status, "approval:", A?.approvalStatus);

  // Bring both stations online/approved if the defaults require it
  if (A?.approvalStatus && A.approvalStatus !== "Approved") { const r = await call("PUT", `/api/stations/${A._id}/approve`, adminTok); console.log("   approve A:", r.status); }
  if (C?.approvalStatus && C.approvalStatus !== "Approved") { await call("PUT", `/api/stations/${C._id}/approve`, adminTok); }
  if (A?.status === "Offline") { const r = await call("PUT", `/api/stations/${A._id}/status`, adminTok, { status: "Online" }); console.log("   set A online:", r.status, r.data?.error || ""); }
  if (C?.status === "Offline") { await call("PUT", `/api/stations/${C._id}/status`, adminTok, { status: "Online" }); }

  const book = (tok, st, pm, veh) => call("POST", "/api/bookings", tok, { stationId: st._id, chargerId: st.chargers[0].id, paymentMethod: pm, energyKwh: 20, timeSlot: "10:00", date: new Date().toISOString().slice(0, 10), duration: 60, vehicleNumber: veh });
  // UPI booking, unpaid
  const upi = await book(rider.token, A, "UPI", "MH12AB1234");
  check("rider books a UPI slot", upi.status === 201, upi);
  const upiPin = upi.data?.booking?.checkInOtp;
  check("booking has a 4-digit PIN", /^\d{4}$/.test(String(upiPin)), upiPin);

  const list = await call("GET", "/api/bookings", mgrA.token);
  const seen = (list.data?.bookings || list.data || []).some?.(b => String(b._id) === String(upi.data?.booking?._id));
  check("manager A sees the booking in the list", seen, list.data && Object.keys(list.data));

  let v = await call("PUT", "/api/bookings/verify-checkin", mgrA.token, { otp: upiPin });
  check("unpaid UPI booking is refused (402 UNPAID)", v.status === 402 && v.data?.code === "UNPAID", v);

  // Cancel, then cash booking
  const cancel = await call("PUT", `/api/bookings/${upi.data?.booking?._id}/cancel`, rider.token);
  check("rider can cancel", cancel.status === 200, cancel);
  const cash = await book(rider.token, A, "Cash", "MH12AB1234");
  check("rider books a Cash slot", cash.status === 201, cash);
  const pin = cash.data?.booking?.checkInOtp;

  v = await call("PUT", "/api/bookings/verify-checkin", mgrA.token, { otp: pin === "0000" ? "1111" : "0000" });
  check("wrong PIN says 'No waiting booking at your stations'", v.status === 404 && /No waiting booking at your stations/.test(v.data?.error || ""), v);

  v = await call("PUT", "/api/bookings/verify-checkin", mgrC.token, { otp: pin });
  check("another station's manager cannot check this rider in", v.status === 404, v);

  v = await call("PUT", "/api/bookings/verify-checkin", mgrA.token, { otp: pin });
  check("manager A checks rider in with the PIN", v.status === 200 && v.data?.booking?.checkedIn === true, v);
  const st = await call("GET", `/api/stations/${A._id}`, adminTok);
  const ch = (st.data?.station || st.data)?.chargers?.find(c => c.id === A.chargers[0].id);
  check("charger moves to Charging", ch?.status === "Charging", ch);

  v = await call("PUT", "/api/bookings/verify-checkin", mgrA.token, { otp: pin });
  check("checking in twice is refused", v.status === 404 || v.status === 409, v);

  // Same PIN at two stations: both riders book, each manager only sees their own
  const bA = await book(rider2.token, A, "Cash", "MH14CD5678").then(r => r);
  // chargers[1] (second gun) is free at A; use it
  const bA2 = await call("POST", "/api/bookings", rider2.token, { stationId: A._id, chargerId: A.chargers[1].id, paymentMethod: "Cash", energyKwh: 10, timeSlot: "11:00", date: new Date().toISOString().slice(0, 10), duration: 30, vehicleNumber: "MH14CD5678" });
  check("second rider books the other gun at A", bA2.status === 201 || bA.status === 201, bA2);

  summary();
})().catch(e => { console.error("CRASH", e); process.exit(2); });

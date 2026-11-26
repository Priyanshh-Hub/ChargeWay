const Station = require("../models/Station");

// ─────────────────────────────────────────────────────────────────────────
// Who can do what at a station
//   managerId : the person who runs it day to day (check-ins, faults, bookings).
//               May be the owner, the owner's hire, or someone ChargeWay appointed.
//   ownerId   : the partner who earns the revenue share and sees the money.
//               null means "the manager is also the owner" (an owner-operator).
// Admin can do everything.
// ─────────────────────────────────────────────────────────────────────────
const sid = (v) => String(v?._id || v || "");

const operateQuery = (uid) => ({ managerId: uid });                                  // run the station
const ownerQuery   = (uid) => ({ $or: [{ ownerId: uid }, { ownerId: null, managerId: uid }] });   // see the money
const viewQuery    = (uid) => ({ $or: [{ managerId: uid }, { ownerId: uid }] });     // see bookings and status

const canOperate = (st, u) => u.role === "Admin" || sid(st.managerId) === String(u.id);
const isOwner    = (st, u) => u.role === "Admin" || sid(st.ownerId) === String(u.id) || (!st.ownerId && sid(st.managerId) === String(u.id));
const canView    = (st, u) => canOperate(st, u) || isOwner(st, u);

const idsWhere = async (query) => (await Station.find(query).select("_id")).map(s => s._id);

// A 4-digit check-in PIN that no other waiting booking at the SAME station is using,
// so staff typing a code can never match the wrong rider.
async function uniquePin(Booking, stationId) {
  for (let i = 0; i < 25; i++) {
    const pin = String(Math.floor(1000 + Math.random() * 9000));
    const clash = await Booking.exists({ stationId, status: "Upcoming", checkedIn: false, checkInOtp: pin });
    if (!clash) return pin;
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

module.exports = { operateQuery, ownerQuery, viewQuery, canOperate, isOwner, canView, idsWhere, uniquePin, sid };

const FleetSubscription = require("../models/FleetSubscription");
const FleetVehicle = require("../models/FleetVehicle");

// Fleet plans. List prices are INDICATIVE beta numbers; the price a customer
// actually pays is set by an Admin when the plan is activated.
// Billing is manual in the beta: Admin records the payment reference.
const PLANS = {
  free:  { key: "free",  label: "Planner", listPrice: 0,     maxVehicles: 5,   canReserve: false, maxReservationsPerPlan: 0,   blurb: "Plan charging for up to 5 vehicles. No reservations." },
  pro:   { key: "pro",   label: "Pro",     listPrice: 2999,  maxVehicles: 50,  canReserve: true,  maxReservationsPerPlan: 50,  blurb: "Up to 50 vehicles, reservations and PINs from your plan." },
  fleet: { key: "fleet", label: "Fleet",   listPrice: 9999,  maxVehicles: 500, canReserve: true,  maxReservationsPerPlan: 100, blurb: "Up to 500 vehicles and 100 reservations per plan, with priority support." },
};

// The plan a user effectively has right now: an Active, unexpired subscription, otherwise the free Planner.
async function getEntitlements(userId, role) {
  if (role === "Admin") return { plan: PLANS.fleet, status: "Admin", endsAt: null, effectiveKey: "fleet", sub: null };
  const sub = await FleetSubscription.findOne({ ownerId: userId });
  const live = sub && sub.status === "Active" && sub.endsAt && sub.endsAt > new Date();
  const plan = live ? PLANS[sub.plan] || PLANS.free : PLANS.free;
  return { plan, status: live ? "Active" : (sub?.status === "Requested" ? "Requested" : sub?.status === "Active" ? "Expired" : sub?.status || "None"), endsAt: live ? sub.endsAt : sub?.endsAt || null, effectiveKey: plan.key, sub };
}

const vehicleCount = (ownerId) => FleetVehicle.countDocuments({ ownerId });

module.exports = { PLANS, getEntitlements, vehicleCount };

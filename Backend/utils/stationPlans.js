const StationSubscription = require("../models/StationSubscription");
const Station = require("../models/Station");

// Station software plans. Only INDEPENDENT partners (who own and run their own site) are asked to pay for
// the software; franchise, managed and site-host partners get it as part of their agreement.
// List prices are indicative; Admin sets the real price on activation. Billing is manual in the beta.
const PLANS = {
  basic:  { key: "basic",  label: "Basic",  listPrice: 0,   analytics: false, blurb: "Live dashboard, bookings, faults and settlement statements." },
  growth: { key: "growth", label: "Growth", listPrice: 999, analytics: true,  blurb: "Everything in Basic, plus the Analytics page and priority support." },
};

// Switch enforcement on only when you are ready. While off, everyone keeps full access (beta behaviour).
const enforced = () => String(process.env.STATION_PLANS_ENFORCED || "").toLowerCase() === "true";

async function appliesTo(user) {
  if (user.role !== "Station Manager") return false;
  // The plan belongs to the OWNER (the person who sees the money), not whoever manages the site day to day.
  const { ownerQuery } = require("./stationAccess");
  return !!(await Station.exists({ $and: [ownerQuery(user.id), { businessModel: "independent" }] }));
}

async function getEntitlements(user) {
  if (user.role === "Admin") return { plan: PLANS.growth, status: "Admin", endsAt: null, sub: null, applies: false };
  const applies = await appliesTo(user);
  const sub = await StationSubscription.findOne({ ownerId: user.id });
  const live = sub && sub.status === "Active" && sub.endsAt && sub.endsAt > new Date();
  const plan = !applies || !enforced() || live ? (live ? PLANS[sub.plan] : PLANS.growth) : PLANS.basic;
  const status = live ? "Active" : sub?.status === "Requested" ? "Requested" : sub?.status === "Active" ? "Expired" : sub?.status || "None";
  return { plan, status, endsAt: live ? sub.endsAt : sub?.endsAt || null, sub, applies, effectivePaid: !!live };
}

// Route guard: requireStationFeature("analytics")
const requireStationFeature = (feature) => async (req, res, next) => {
  try {
    if (req.user.role === "Admin" || !enforced()) return next();
    const ent = await getEntitlements(req.user);
    if (!ent.applies || ent.plan[feature]) return next();
    return res.status(402).json({ error: "This is part of the Growth plan for independent stations.", code: "PLAN_REQUIRED", feature });
  } catch (e) { res.status(500).json({ error: e.message }); }
};

module.exports = { PLANS, enforced, getEntitlements, requireStationFeature };

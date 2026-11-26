const mongoose = require("mongoose");

// One row per station manager: their fleet plan and its lifecycle.
//   Requested -> Active (Admin activates after receiving payment) -> Expired (lazily, when endsAt passes) | Cancelled
const FleetSubscriptionSchema = new mongoose.Schema({
  ownerId:  { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  plan:     { type: String, enum: ["pro", "fleet"], required: true },          // the plan requested / held ("free" is the absence of a subscription)
  requestedPlan: { type: String, enum: ["pro", "fleet", null], default: null },   // an upgrade/change asked for while a plan is still Active; applied only when Admin activates it
  status:   { type: String, enum: ["Requested", "Active", "Cancelled"], default: "Requested", index: true },
  priceMonthly: { type: Number, min: 0, default: 0 },                           // agreed price, set by Admin at activation
  months:   { type: Number, min: 1, max: 36 },
  startsAt: Date,
  endsAt:   Date,
  paymentReference: { type: String, trim: true, maxlength: 80 },                // bank UTR / invoice no.
  requestNote: { type: String, trim: true, maxlength: 300 },
  requestedAt: { type: Date, default: Date.now },
  activatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  cancelledAt: Date,
}, { timestamps: true });

module.exports = mongoose.model("FleetSubscription", FleetSubscriptionSchema);

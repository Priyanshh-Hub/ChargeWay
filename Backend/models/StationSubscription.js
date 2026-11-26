const mongoose = require("mongoose");

// Software plan for independent station managers (same lifecycle as FleetSubscription).
//   Requested -> Active (Admin activates after receiving payment) -> Expired (lazily) | Cancelled
const StationSubscriptionSchema = new mongoose.Schema({
  ownerId:  { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  plan:     { type: String, enum: ["growth"], required: true },
  requestedPlan: { type: String, enum: ["growth", null], default: null },
  status:   { type: String, enum: ["Requested", "Active", "Cancelled"], default: "Requested", index: true },
  priceMonthly: { type: Number, min: 0, default: 0 },
  months:   { type: Number, min: 1, max: 36 },
  startsAt: Date,
  endsAt:   Date,
  paymentReference: { type: String, trim: true, maxlength: 80 },
  requestNote: { type: String, trim: true, maxlength: 300 },
  requestedAt: { type: Date, default: Date.now },
  activatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  cancelledAt: Date,
}, { timestamps: true });

module.exports = mongoose.model("StationSubscription", StationSubscriptionSchema);

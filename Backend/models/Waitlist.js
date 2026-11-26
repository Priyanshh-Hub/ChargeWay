const mongoose = require("mongoose");

// Waitlist (upgrade blueprint §9, Dynamic Charging Reservations).
//
// Deliberately simple for a prototype: this notifies the longest-waiting
// rider the moment a charger frees up at a station they're waiting for —
// it does NOT put a temporary hold on that charger for them exclusively.
// Actually reserving it is still first-come-first-served through the
// normal booking flow. Building a real exclusive-hold window would mean
// a second kind of charger state ("held for user X") layered on top of
// Available/Reserved/Charging/Maintenance, which is a bigger, riskier
// change than a notification-based head start justifies for now — this
// gets most of the real value (you find out immediately instead of
// refreshing the app) with very little of the complexity.
const WaitlistSchema = new mongoose.Schema({
  stationId: { type: mongoose.Schema.Types.ObjectId, ref: "Station", required: true, index: true },
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status:    { type: String, enum: ["Waiting", "Notified", "Booked", "Expired"], default: "Waiting", index: true },
  notifiedAt: { type: Date, default: null },
}, { timestamps: true });

// One active waitlist entry per user per station — joining twice just
// moves you to the back is wrong and duplicate notifications are worse,
// so this is enforced at the data layer, not just in the route.
WaitlistSchema.index({ stationId: 1, userId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: "Waiting" } });

module.exports = mongoose.model("Waitlist", WaitlistSchema);

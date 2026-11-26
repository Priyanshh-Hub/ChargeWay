const mongoose = require("mongoose");

// Fault reports feed the Reliability Score (see utils/reliability.js) and
// give managers a real queue of problems to work through — this is the
// "Fault reporting" + "Maintenance tickets" piece of the upgrade
// blueprint, buildable entirely from data this app already generates,
// with no paid API required.
const FaultSchema = new mongoose.Schema({
  stationId:   { type: mongoose.Schema.Types.ObjectId, ref: "Station", required: true, index: true },
  chargerId:   { type: Number, default: null }, // null = station-wide issue, not one specific charger
  reportedBy:  { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  category:    { type: String, enum: ["Not charging", "Damaged connector", "Wrong status shown", "Payment issue", "Other"], required: true },
  description: { type: String, trim: true, maxlength: 500 },
  status:      { type: String, enum: ["Open", "Resolved"], default: "Open", index: true },
  resolvedBy:  { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  resolvedAt:  { type: Date, default: null },
  resolutionNote: { type: String, trim: true, maxlength: 500, default: null },
}, { timestamps: true });

FaultSchema.index({ stationId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("Fault", FaultSchema);

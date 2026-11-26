const mongoose = require("mongoose");

// Revenue-share agreement (upgrade blueprint §3).
//
// Deliberately stored SEPARATELY from the Station record, exactly as the
// blueprint specifies ("The agreement must be stored separately from the
// charger record"). Two reasons that matter in practice:
//
//  1. A commercial contract has its own lifecycle — it's negotiated,
//     approved, starts, expires, and gets renegotiated — independently of
//     the hardware. Burying a percentage on the Station document means
//     changing a rate silently rewrites history and leaves no record of
//     what was agreed when.
//  2. Terms differ per partner. Before this, every partner in the system
//     shared ONE global percentage (PlatformConfig.partnerCommissionPct),
//     so a hotel chain and a single corner shop were locked to identical
//     economics with no way to negotiate either.
//
// PlatformConfig.partnerCommissionPct remains the DEFAULT applied when a
// station has no active agreement, so nothing breaks for existing
// partners — see utils/settlement.js resolveRevenueShare().
const RevenueShareAgreementSchema = new mongoose.Schema({
  stationId:   { type: mongoose.Schema.Types.ObjectId, ref: "Station", required: true, index: true },
  partnerId:   { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },

  status: {
    type: String,
    enum: ["Draft", "Active", "Expired", "Terminated"],
    default: "Draft",
    index: true,
  },

  startDate: { type: Date, required: true },
  endDate:   { type: Date, default: null }, // null = open-ended

  // Split of ENERGY revenue. The platform fee riders pay is separate and
  // always ChargeWay's — see the note on Booking.partnerCommission.
  chargewayPct: { type: Number, required: true, min: 0, max: 1 },
  partnerPct:   { type: Number, required: true, min: 0, max: 1 },

  electricityCostBy:  { type: String, enum: ["Partner", "ChargeWay"], default: "Partner" },
  maintenanceCostBy:  { type: String, enum: ["Partner", "ChargeWay"], default: "ChargeWay" },
  settlementCycle:    { type: String, enum: ["Weekly", "Monthly", "Quarterly"], default: "Monthly" },
  refundResponsibility: { type: String, enum: ["Partner", "ChargeWay", "Shared"], default: "ChargeWay" },
  minimumGuarantee:   { type: Number, default: 0 }, // ₹ per settlement cycle, 0 = none
  // Service-level adjustment (see utils/performance.js). Off by default.
  sla: {
    enabled:     { type: Boolean, default: false },
    targetHours: { type: Number, default: 48, min: 1, max: 720 },   // a fault should be fixed within this
    minFaults:   { type: Number, default: 3,  min: 1, max: 100 },   // fewer faults than this = no adjustment
    minSessions: { type: Number, default: 10, min: 0, max: 100000 },// a fault-free period counts only with this much activity
    goodPct:     { type: Number, default: 90, min: 1, max: 100 },
    poorPct:     { type: Number, default: 70, min: 0, max: 99 },
    points:      { type: Number, default: 2,  min: 0, max: 10 },    // % of energy revenue moved when the outcome triggers
  },

  notes: { type: String, trim: true, maxlength: 1000, default: null },

  // Approval history — who agreed to what, and when.
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  approvedBy:  { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  approvedAt:  { type: Date, default: null },
  terminatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  terminatedAt: { type: Date, default: null },
  terminationReason: { type: String, trim: true, maxlength: 500, default: null },
}, { timestamps: true });

// The two shares must account for exactly 100% of energy revenue —
// otherwise money silently goes missing or gets double-counted at
// settlement time.
RevenueShareAgreementSchema.pre("validate", function (next) {
  const sum = (this.chargewayPct || 0) + (this.partnerPct || 0);
  if (Math.abs(sum - 1) > 0.0001) {
    return next(new Error("ChargeWay and partner percentages must add up to exactly 100%."));
  }
  next();
});

RevenueShareAgreementSchema.index({ stationId: 1, status: 1 });

// Returns the agreement in force for a station right now, or null.
// "In force" means Active, started, and not yet ended.
RevenueShareAgreementSchema.statics.activeFor = function (stationId, when = new Date()) {
  return this.findOne({
    stationId,
    status: "Active",
    startDate: { $lte: when },
    $or: [{ endDate: null }, { endDate: { $gte: when } }],
  }).sort({ startDate: -1 });
};

module.exports = mongoose.model("RevenueShareAgreement", RevenueShareAgreementSchema);

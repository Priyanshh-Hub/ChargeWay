const mongoose = require("mongoose");

// A settlement STATEMENT: the written record of what Chargeway and one
// partner station owe each other for a period. Without this, "earnings" are
// just numbers on a screen — nothing records that anyone was ever paid.
//
// Money direction (this is why cash and online are netted):
//   • UPI/online sessions: Chargeway collected the money  -> owes the partner their share.
//   • Cash sessions:       the STATION collected the money -> the partner owes Chargeway
//                          (platform fee + commission + any cash surcharge).
//   netPayable = owedToPartner − owedByPartner
//     > 0  Chargeway pays the partner
//     < 0  the partner pays Chargeway ("receivable")
//
// Lifecycle:  Draft → Approved → Paid        (Disputed / Void are side exits)
const SettlementSchema = new mongoose.Schema({
  number:      { type: String, unique: true, index: true },            // STM-2026-0001
  stationId:   { type: mongoose.Schema.Types.ObjectId, ref: "Station", required: true, index: true },
  stationName: { type: String },
  businessModel: { type: String },
  partnerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },

  periodFrom:  { type: Date, required: true },
  periodTo:    { type: Date, required: true },

  sessions:       { type: Number, default: 0 },
  energyKwh:      { type: Number, default: 0 },
  grossRevenue:   { type: Number, default: 0 },    // what riders paid in total
  platformFees:   { type: Number, default: 0 },    // rider platform fees (Chargeway's)
  chargewayShare: { type: Number, default: 0 },    // commission / royalty / fee on energy revenue
  partnerEarnings:{ type: Number, default: 0 },    // the partner's entitlement (all sessions)
  onlineSessions: { type: Number, default: 0 },
  cashSessions:   { type: Number, default: 0 },
  owedToPartner:  { type: Number, default: 0 },    // partner share of ONLINE sessions
  owedByPartner:  { type: Number, default: 0 },    // Chargeway's share of CASH sessions (partner holds the cash)
  // Minimum guarantee from the active agreement: if the partner's earnings for
  // the period fall below the (pro-rated) guaranteed minimum, Chargeway tops
  // them up. Included in owedToPartner.
  guaranteeTopUp: { type: Number, default: 0 },
  // Service-level adjustment (utils/performance.js). Positive = money to the partner
  // (included in owedToPartner), negative = from the partner (included in owedByPartner).
  performanceAdjustment: { type: Number, default: 0 },
  performance: { type: mongoose.Schema.Types.Mixed, default: null },   // the evidence: fault counts, SLA %, outcome
  agreementId:    { type: mongoose.Schema.Types.ObjectId, ref: "RevenueShareAgreement", default: null },
  feeSource:      { type: String, enum: ["agreement", "platform-default"], default: "platform-default" },
  netPayable:     { type: Number, default: 0 },    // owedToPartner − owedByPartner (signed)

  status: { type: String, enum: ["Draft", "Approved", "Paid", "Disputed", "Void"], default: "Draft", index: true },
  approvedAt: Date, approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  paidAt: Date, paidBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  paymentReference: String,      // bank UTR / transaction id
  paymentNote: String,
  disputedAt: Date, disputeNote: String,
  voidReason: String, voidedAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  generatedBy: { type: String, enum: ["admin", "scheduler"], default: "admin" },
}, { timestamps: true });

module.exports = mongoose.model("Settlement", SettlementSchema);

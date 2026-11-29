const mongoose = require("mongoose");

// One row per email ChargeWay tried to send. Gives the admin an answer to
// "did the partner actually get told?" and a place to see delivery problems.
const MailLogSchema = new mongoose.Schema({
  to:         { type: String, index: true },
  subject:    { type: String },
  body:       { type: String },                 // plain text; empty for OTP mails (the code is never stored)
  kind:       { type: String, default: "update" },   // otp | auto | admin | system | test
  event:      { type: String },                 // e.g. lead.stage, station.approved
  channel:    { type: String, default: "none" },     // smtp | formspree | none
  toRecipient:{ type: Boolean, default: false },     // true only if the channel can reach the recipient's inbox
  status:     { type: String, enum: ["sent", "failed", "skipped"], default: "sent" },
  error:      { type: String },
  customised: { type: Boolean, default: false },     // admin edited the draft
  sentBy:     { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  relatedType:{ type: String },
  relatedId:  { type: String },
}, { timestamps: true });

module.exports = mongoose.model("MailLog", MailLogSchema);

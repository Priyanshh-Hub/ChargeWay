const mongoose = require("mongoose");

// A pending email-verification code. Only a keyed hash of the code is stored,
// and the row deletes itself shortly after it expires (TTL index).
const EmailOtpSchema = new mongoose.Schema({
  email:     { type: String, required: true, lowercase: true, trim: true, index: true },
  codeHash:  { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts:  { type: Number, default: 0 },
  sentCount: { type: Number, default: 1 },           // sends in the current hour window
  windowStart: { type: Date, default: Date.now },
  lastSentAt:{ type: Date, default: Date.now },
}, { timestamps: true });

EmailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

module.exports = mongoose.model("EmailOtp", EmailOtpSchema);

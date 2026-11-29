const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const CarSchema = new mongoose.Schema({
  brand:         { type: String },
  model:         { type: String },
  nickname:      { type: String, trim: true },
  image:         { type: String },
  battery_kwh:   { type: Number },
  range_km:      { type: Number },
  color:         { type: String },
  efficiency:    { type: Number },
  vehicleNumber: { type: String },
  // There is intentionally NO battery-percentage field of ANY kind on
  // this schema — not "current charge," not "battery health." ChargeWay
  // has no live telemetry connection to any vehicle and no way to verify
  // a self-reported health estimate either, and every attempt to show
  // SOMETHING here (even clearly labeled, even a dropdown instead of a
  // slider) kept reading as a live/authoritative number it was never
  // meant to be. Fully removed rather than reworked again.
  connectorType: { type: String, default: "CCS2" },   // CCS2 | Type2 | CHAdeMO | GB/T | MCS
  // Vehicle class — car | van | bus | truck. WITHOUT this field Mongoose silently
  // dropped `category`, so every saved bus/truck came back as a car and could never
  // reach a heavy bay.
  category:      { type: String, enum: ["car", "van", "bus", "truck"], default: "car" },
  maxChargeKw:   { type: Number, default: null },
  isFavorite:    { type: Boolean, default: false },
  addedAt:       { type: Date, default: Date.now },
});

const UserSchema = new mongoose.Schema({
  name:     { type: String, required: true, trim: true },
  email:    { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone:    { type: String },
  // Not required for Google-signup accounts (they have no password to check).
  // Not required for Google accounts (no password at all), nor for
  // INVITED staff accounts — an invitee has no password until they accept
  // the invitation and choose one themselves (see routes/invitations.js).
  password: { type: String, required: function () { return !this.googleId && this.accountState !== "INVITED"; } },
  // CRITICAL: no `default: null` here. A sparse unique index only skips
  // documents where the field is truly ABSENT — a field that's *present*
  // but set to null still gets indexed. With `default: null`, every
  // normal email/password signup got an explicit `googleId: null`, so the
  // very first non-Google user was fine and EVERY signup after that hit
  // "E11000 duplicate key ... googleId_1 dup key: { googleId: null }" and
  // registration broke outright. Leaving the field unset (undefined) for
  // non-Google accounts is what actually makes the sparse index skip them.
  // See config/db.js for the one-time migration that repairs accounts/
  // indexes already broken by the old default before this fix existed.
  googleId: { type: String, unique: true, sparse: true },
  authProvider: { type: String, enum: ["local", "google"], default: "local" },
  role:     { type: String, enum: ["User", "Station Manager", "Admin"], default: "User", index: true },

  // Primary/favorite vehicle — kept in sync with `cars` for backward
  // compatibility with screens that only read a single active vehicle.
  car:      { type: CarSchema, default: null },
  cars:     { type: [CarSchema], default: [] },

  joinDate: { type: Date, default: Date.now },
  isActive: { type: Boolean, default: true },

  // ── Email verification (simulated — no SMTP wired up yet) ──
  isVerified:          { type: Boolean, default: false },
  verifyToken:         { type: String, default: null },
  verifyTokenExpires:  { type: Date, default: null },

  // ── Password reset ──
  resetToken:          { type: String, default: null },
  resetTokenExpires:   { type: Date, default: null },

  // ── Staff invitation (upgrade blueprint §4) ──
  // Replaces the old "admin generates a permanent password and reads it
  // out" approach, which the blueprint explicitly warns against ("Do not
  // send permanent passwords by email"). Instead: a one-time token with
  // a short expiry that the invitee exchanges for a password THEY choose.
  //
  // Only a SHA-256 HASH of the token is ever stored (same treatment the
  // blueprint specifies: "Store only hashed invitation tokens"), so a
  // database leak can't be replayed to hijack pending invitations. The
  // raw token exists only in the invite link handed to the invitee.
  accountState: {
    type: String,
    enum: ["INVITED", "ACTIVE", "SUSPENDED", "DEACTIVATED"],
    default: "ACTIVE", // normal self-registered signups are active immediately
    index: true,
  },
  inviteTokenHash:    { type: String, default: null },
  inviteTokenExpires: { type: Date, default: null },
  invitedBy:          { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  invitedAt:          { type: Date, default: null },

  // ── Session / security ──
  rememberMe:          { type: Boolean, default: false },

  // ── Favorites ──
  favoriteStations:    [{ type: mongoose.Schema.Types.ObjectId, ref: "Station" }],

  // ── Preferences ──
  preferences: {
    emailNotifications: { type: Boolean, default: true },
    smsNotifications:   { type: Boolean, default: false },
    promotions:         { type: Boolean, default: true },
  },

  // ── Wallet (top-up not wired to a real payment flow yet) ──
  walletBalance: { type: Number, default: 0 },
}, { timestamps: true });

UserSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

UserSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

UserSchema.methods.toSafeJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.verifyToken;
  delete obj.resetToken;
  delete obj.resetTokenExpires;
  delete obj.inviteTokenHash;
  delete obj.inviteTokenExpires;
  return obj;
};

// Keep the legacy `car` field pointed at whichever vehicle is favorited
// (or the most recently added one if none is favorited yet).
UserSchema.methods.syncPrimaryCar = function () {
  if (!this.cars || this.cars.length === 0) {
    this.car = null;
    return;
  }
  const favorite = this.cars.find(c => c.isFavorite);
  this.car = favorite || this.cars[this.cars.length - 1];
};

module.exports = mongoose.model("User", UserSchema);

const mongoose = require("mongoose");

const BookingSchema = new mongoose.Schema({
  userId:        { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  stationId:     { type: mongoose.Schema.Types.ObjectId, ref: "Station", required: true, index: true },
  stationName:   { type: String },
  chargerId:     { type: Number },
  // Snapshot of which physical charger + gun the rider chose, e.g. "Charger 3 · Gun B".
  chargerLabel:  { type: String },
  connectorType: { type: String },
  vehicleNumber: { type: String },
  timeSlot:      { type: String },
  date:          { type: String, index: true },
  duration:      { type: Number },
  energyKwh:     { type: Number },
  costPerKwh:    { type: Number },
  platformFee:   { type: Number, default: 30 },
  totalCost:     { type: Number },
  // Discount (negative) or surcharge (positive) baked into totalCost above —
  // kept separately purely so the invoice can show *why* the total is what
  // it is (e.g. "-₹8 UPI discount" or "+₹5 station fee").
  priceAdjustment: { type: Number, default: 0 },

  // Revenue split — snapshotted at booking creation (same principle as
  // costPerKwh/platformFee above: never recompute historical money from
  // today's config, since partnerCommissionPct can change later). Only
  // meaningful when networkTypeAtBooking is "Partner"; on an Owned
  // station ChargeWay keeps 100% of energy revenue so both are 0.
  //   energyRevenue (= costPerKwh * energyKwh) splits into:
  //     partnerPayout    → what the third-party station operator earns
  //     partnerCommission → ChargeWay's cut of that energy revenue
  //   ChargeWay's total take on this booking = platformFee + partnerCommission
  //   (+ the full energyRevenue too, on an Owned station).
  networkTypeAtBooking: { type: String, enum: ["Owned", "Partner"], default: "Owned" },
  partnerCommission:    { type: Number, default: 0 },
  partnerPayout:        { type: Number, default: 0 },

  // NoShow is distinct from Cancelled — a Cancelled booking means the
  // rider (or an abandoned unpaid hold) backed out; NoShow means payment
  // went through (or was Cash) but the rider never actually checked in
  // by their slot's grace deadline. Keeping them separate lets managers
  // and analytics tell "changed their mind" apart from "paid, then never
  // showed up" — see utils/bookingExpiry.js releaseExpiredReservations.
  status:        { type: String, enum: ["Upcoming", "Completed", "Cancelled", "NoShow"], default: "Upcoming", index: true },
  paymentMethod: { type: String, enum: ["UPI", "Cash"], default: "UPI" },
  // "unpaid" until a Razorpay payment is verified (UPI) or cash is
  // collected and the manager completes the session (Cash); see
  // routes/payments.js and the /complete route below.
  paymentStatus: { type: String, enum: ["unpaid", "paid", "refunded"], default: "unpaid" },
  // Only set for UPI bookings — the deadline by which payment must be
  // verified before the reservation is released automatically. Without
  // this, a rider who closes the Razorpay popup (or whose payment fails)
  // keeps the charger stuck on "Reserved" forever, since nothing else
  // ever puts it back to "Available". See releaseExpiredReservations()
  // in utils/bookingExpiry.js for where this actually gets enforced —
  // there's no cron/scheduler in this app, so it's checked lazily
  // whenever stations are read (GET /stations) or a new booking is
  // attempted, rather than on a timer.
  paymentDeadline: { type: Date, default: null },
  // Global sequential e.g. CW-2026-0001. NO `default: null`: a sparse unique index only skips documents where the
  // field is ABSENT, so a stored null made the second-ever booking fail with E11000 (same trap as User.googleId).
  invoiceNo:     { type: String, unique: true, sparse: true },

  // Rider check-in verification — a short numeric PIN (shown to the rider,
  // read aloud to station staff — the Uber/Rapido pattern).
  checkInOtp:  { type: String },
  checkedIn:   { type: Boolean, default: false },
  checkedInAt: { type: Date, default: null },
  // Set only when a manager verifies the rider and starts the session —
  // this, not booking creation time, is what a live session timer counts
  // from. Charging never starts before this is set.
  chargingStartedAt: { type: Date, default: null },
  completedAt:       { type: Date, default: null },
  // The settlement statement this booking has been included in. A booking can
  // be settled ONCE — generation only picks bookings where this is null.
  settlementId:      { type: mongoose.Schema.Types.ObjectId, ref: "Settlement", default: null, index: true },
  // Which of the five business models the station was in WHEN this was booked
  // (a later reclassification must not rewrite history).
  businessModelAtBooking: { type: String, enum: ["owned", "independent", "franchise", "siteHost", "managed"] },
  // Set when the rider stops a session before the booked amount was delivered.
  // The booking becomes Completed and is billed pro-rata for what was delivered.
  endedEarly:         { type: Boolean, default: false },
  endedEarlyAt:       { type: Date, default: null },
  originalEnergyKwh:  { type: Number },
  originalTotalCost:  { type: Number },
  // Amount still owed back to the rider if an automatic partial refund failed
  // (support follows this up; it is never silently dropped).
  refundDue:          { type: Number, default: 0 },
  // Set when this booking was created from a saved Fleet Optimizer plan. All
  // bookings from one "Reserve plan" click share a planId.
  fleet: {
    planId:      { type: String, default: null, index: true },
    vehicleId:   { type: mongoose.Schema.Types.ObjectId, ref: "FleetVehicle", default: null },
    vehicleName: { type: String },
    plannedKw:   { type: Number },
    sharedPower: { type: Boolean, default: false },
  },
}, { timestamps: true });

// Serves the "does this user already have an active booking?" check that
// runs on every single booking creation (routes/bookings.js POST /) —
// the single highest-frequency query against this collection.
BookingSchema.index({ userId: 1, status: 1 });
// The queries below run on every dashboard / insights / reliability call. Without these Mongo scans the
// whole bookings collection each time, which is what makes the app slower as bookings pile up.
BookingSchema.index({ userId: 1, createdAt: -1 });
BookingSchema.index({ userId: 1, updatedAt: -1 });
BookingSchema.index({ stationId: 1, status: 1 });
BookingSchema.index({ stationId: 1, date: -1 });
BookingSchema.index({ stationId: 1, updatedAt: -1 });
BookingSchema.index({ date: 1, status: 1 });
BookingSchema.index({ updatedAt: -1 });
BookingSchema.index({ status: 1, paymentStatus: 1, paymentMethod: 1 });   // reservation-expiry sweep

module.exports = mongoose.model("Booking", BookingSchema);
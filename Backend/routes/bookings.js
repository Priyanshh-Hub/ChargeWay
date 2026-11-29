const express = require("express");
const logger = require("../utils/logger");
const Booking = require("../models/Booking");
const User = require("../models/User");
const { canCharge, vehicleClassFor, maxSessionKwh, isHeavy } = require("../utils/vehicleClasses");
const Station = require("../models/Station");
const { verifyToken, requireRole } = require("../middleware/auth");
const { createNotification } = require("../utils/notify");
const { logAudit } = require("../utils/audit");
const { bookingLimiter } = require("../middleware/rateLimiter");
const { nextSequence } = require("../models/Counter");
const { getConfig } = require("../models/PlatformConfig");
const { getPricingContext } = require("../utils/pricing");
const { releaseExpiredReservations } = require("../utils/bookingExpiry");
const { resolveRevenueShare } = require("../utils/settlement");
const Waitlist = require("../models/Waitlist");

const { operateQuery, viewQuery, idsWhere, uniquePin } = require("../utils/stationAccess");
const router = express.Router();
const { portLabel } = require("../utils/chargerPorts");
const { refundBookingPayment } = require("../utils/refunds");

// ── Helper: generate next global invoice number ──────────────

// Atomically reserves the next invoice number for this year — see
// models/Counter.js. Previously this counted existing invoices and added
// one, which two "complete booking" requests arriving at the same moment
// could both read before either had saved, producing duplicate invoice
// numbers. The atomic $inc counter makes that impossible.
async function generateInvoiceNo() {
  const year = new Date().getFullYear();
  const n = await nextSequence(`invoice_${year}`);
  return `CW-${year}-${String(n).padStart(4, "0")}`;
}

// GET /api/bookings/spending — MUST be before /:id routes
router.get("/spending", verifyToken, async (req, res) => {
  try {
    const now = new Date();
    const months = [], spending = [], energy = [];

    for (let i = 5; i >= 0; i--) {
      const d     = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split("T")[0];
      const end   = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split("T")[0];
      months.push(d.toLocaleString("default", { month: "short" }));
      const bks = await Booking.find({ userId: req.user.id, status: "Completed", date: { $gte: start, $lte: end } });
      spending.push(parseFloat(bks.reduce((s, b) => s + (b.totalCost || 0), 0).toFixed(2)));
      energy.push(parseFloat(bks.reduce((s, b) => s + (b.energyKwh || 0), 0).toFixed(2)));
    }

    const allCompleted = await Booking.find({ userId: req.user.id, status: "Completed" });
    res.json({
      months, spending, energy,
      totals: {
        spent:    parseFloat(allCompleted.reduce((s, b) => s + (b.totalCost || 0), 0).toFixed(2)),
        energy:   parseFloat(allCompleted.reduce((s, b) => s + (b.energyKwh || 0), 0).toFixed(2)),
        sessions: allCompleted.length,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/bookings
router.get("/", verifyToken, async (req, res) => {
  try {
    let query = {};
    if (req.user.role === "User") query.userId = req.user.id;
    // A manager (or owner) only ever sees bookings at stations they run or own, never the whole platform.
    else if (req.user.role === "Station Manager") {
      query.stationId = { $in: await idsWhere(viewQuery(req.user.id)) };
    }
    // Newest first, capped: an account with years of history shouldn't download all of it on every page.
    const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit) || (req.user.role === "User" ? 300 : 500)));
    const bookings = await Booking.find(query)
      .populate("userId", "name email")
      .populate("stationId", "name address")
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    res.json({ bookings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/bookings/pulse — a tiny "did anything change?" check the app polls every few seconds.
// It returns a signature of the 6 most recently touched bookings (id, status, payment, charging start), so
// the frontend only re-downloads the full list when this changes: completion, payment, cancel, check-in.
router.get("/pulse", verifyToken, async (req, res) => {
  try {
    let query = {};
    if (req.user.role === "User") query.userId = req.user.id;
    else if (req.user.role === "Station Manager") query.stationId = { $in: await idsWhere(viewQuery(req.user.id)) };
    await completeFinishedSessions(query).catch(() => {});      // a finished session flips to Completed right now
    const rows = await Booking.find(query).sort({ updatedAt: -1 }).limit(6)
      .select("status paymentStatus checkedIn chargingStartedAt updatedAt").lean();
    const sig = rows.map(b => [b._id, b.status, b.paymentStatus, b.checkedIn ? 1 : 0, b.chargingStartedAt ? 1 : 0, new Date(b.updatedAt).getTime()].join(":")).join("|");
    res.set("Cache-Control", "no-store");
    res.json({ sig, count: rows.length });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/bookings
router.post("/", verifyToken, bookingLimiter, async (req, res) => {
  try {
    // Release any of THIS station's chargers stuck "Reserved" behind an
    // expired unpaid hold before we check availability — otherwise a
    // stale reservation from someone who abandoned payment 20 minutes ago
    // would wrongly block a new booking from ever succeeding on that
    // charger.
    await releaseExpiredReservations();

    const existing = await Booking.findOne({ userId: req.user.id, status: "Upcoming" });
    if (existing) return res.status(400).json({ error: "You already have an active booking" });

    const station = await Station.findById(req.body.stationId);
    if (!station) return res.status(404).json({ error: "Station not found" });
    if (station.status === "Offline") return res.status(400).json({ error: "This station is currently offline and not accepting bookings" });
    // Defense-in-depth: status alone already keeps a Pending partner
    // application Offline (see auth.js), but check approvalStatus
    // explicitly too — nothing should be bookable that an Admin hasn't
    // actually approved, on principle, not just as a side effect of
    // another field's default.
    if (station.approvalStatus && station.approvalStatus !== "Approved") {
      return res.status(400).json({ error: "This station is not yet available for booking." });
    }

    const charger = station.chargers.find(c => c.id === req.body.chargerId);
    if (!charger) return res.status(404).json({ error: "Charger not found" });

    const paymentMethod = req.body.paymentMethod === "Cash" ? "Cash" : "UPI";

    // Energy requested is inherently self-reported in this beta/simulator
    // (no live vehicle telemetry) — but everything DERIVED from it (rate,
    // fee, discount, and therefore total cost) must be computed here, not
    // trusted from the client. Before this fix, the entire pricing object
    // (costPerKwh, platformFee, priceAdjustment, totalCost) came straight
    // from req.body — a client could request any energyKwh and simply
    // claim any totalCost it liked, and that number is what Razorpay would
    // later be told to charge (see routes/payments.js create-order, which
    // uses booking.totalCost as the amount).
    // The rider's vehicle class comes from THEIR saved vehicle, never from the request body.
    const rider = await User.findById(req.user.id).select("cars");
    const vClass = vehicleClassFor(rider, req.body.vehicleNumber);
    const fit = canCharge(charger, vClass);
    if (!fit.ok) return res.status(400).json({ error: fit.reason, code: "VEHICLE_CLASS_MISMATCH" });
    const capKwh = maxSessionKwh(vClass);
    const energyKwh = Number(req.body.energyKwh);
    if (!Number.isFinite(energyKwh) || energyKwh <= 0 || energyKwh > capKwh) {
      return res.status(400).json({ error: `Energy requested must be a realistic amount between 0 and ${capKwh} kWh.` });
    }

    const cfg = await getConfig();
    // Buses/trucks can have their own ₹/kWh rate (station.price_per_kwh_heavy); 0 = same as cars.
    const priced = (isHeavy(vClass) && station.price_per_kwh_heavy > 0)
      ? { ...station.toObject(), price_per_kwh: station.price_per_kwh_heavy } : station;
    const ctx = getPricingContext(priced, req.body.timeSlot, paymentMethod, cfg);
    const costPerKwh = ctx.pricePerKwh;
    const platformFee = ctx.platformFee;
    // getPricingContext returns the UPI discount as a per-kWh rate (scaled
    // by energy below) but the Cash surcharge as an already-flat amount —
    // see the comment on that function for why the two cases differ.
    const priceAdjustment = paymentMethod === "UPI"
      ? parseFloat((ctx.priceAdjustment * energyKwh).toFixed(2))
      : ctx.priceAdjustment;
    const totalCost = parseFloat((energyKwh * costPerKwh + platformFee + priceAdjustment).toFixed(2));

    // Revenue split, snapshotted now — see models/Booking.js for why this
    // isn't recomputed later from (possibly since-changed) config.
    // The RATE comes from this station's own active revenue-share
    // agreement when one exists, falling back to the platform-wide
    // default otherwise (see utils/settlement.js resolveRevenueShare).
    const networkTypeAtBooking = station.networkType;
    let partnerCommission = 0, partnerPayout = 0;
    if (networkTypeAtBooking === "Partner") {
      const share = await resolveRevenueShare(station._id);
      const energyRevenue = parseFloat((energyKwh * costPerKwh).toFixed(2));
      partnerCommission = parseFloat((energyRevenue * share.chargewayPct).toFixed(2));
      partnerPayout = parseFloat((energyRevenue - partnerCommission).toFixed(2));
    }

    // Atomically claim the charger as RESERVED — not charging yet. Charging
    // only actually starts once a manager verifies the rider showed up
    // (see PUT /verify-checkin below). Only succeeds if the charger is
    // still "Available" at the moment of the write, closing the race where
    // two people who both read "Available" a moment apart could otherwise
    // both book the same charger.
    const claimed = await Station.findOneAndUpdate(
      { _id: req.body.stationId, chargers: { $elemMatch: { id: req.body.chargerId, status: "Available" } } },
      // $elemMatch: both conditions must hold on the SAME charger. Without it,
      // "charger 2 exists" and "some charger is Available" could match different
      // chargers, letting a busy charger be claimed and the wrong one marked Reserved.
      { $set: { "chargers.$.status": "Reserved" } }
    );
    if (!claimed) return res.status(409).json({ error: `${portLabel(charger)} was just booked by someone else. Please pick another.` });

    // Uber/Rapido-style 4-digit check-in PIN — read aloud or typed in by
    // station staff to confirm the rider actually showed up.
    const checkInOtp = await uniquePin(Booking, station._id);

    let booking;
    try {
      booking = new Booking({
        stationId: req.body.stationId,
        stationName: station.name,
        chargerId: req.body.chargerId,
        chargerLabel: portLabel(charger),
        businessModelAtBooking: station.businessModel || (station.networkType === "Partner" ? "independent" : "owned"),
        connectorType: charger.connectorType,
        vehicleNumber: req.body.vehicleNumber,
        timeSlot: req.body.timeSlot,
        date: req.body.date,
        duration: req.body.duration,
        userId: req.user.id,
        paymentMethod, checkInOtp,
        energyKwh, costPerKwh, platformFee, priceAdjustment, totalCost,
        networkTypeAtBooking, partnerCommission, partnerPayout,
        // 15 minutes to complete UPI payment before this reservation is
        // released automatically — see utils/bookingExpiry.js. Cash
        // bookings never expire this way; there's nothing to pay online.
        paymentDeadline: paymentMethod === "UPI" ? new Date(Date.now() + 15 * 60 * 1000) : null,
      });
      await booking.save();
    } catch (bookingErr) {
      // Booking failed after we claimed the charger — release it so it
      // doesn't get stuck "Charging" with nothing actually booked.
      await Station.findOneAndUpdate(
        { _id: req.body.stationId, "chargers.id": req.body.chargerId },
        { $set: { "chargers.$.status": "Available" } }
      );
      throw bookingErr;
    }

    await createNotification(req.user.id, "booking_confirmed",
      `Your charging slot at ${station.name} is confirmed for ${booking.timeSlot}. Check-in code: ${checkInOtp}.`, booking._id);

    // If this rider was waitlisted for this station, the wait is over —
    // stop tracking that entry so they don't keep counting toward queue
    // position or getting further "a charger opened up" notifications.
    await Waitlist.updateMany(
      { stationId: req.body.stationId, userId: req.user.id, status: { $in: ["Waiting", "Notified"] } },
      { status: "Booked" }
    );

    res.status(201).json({ booking });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/bookings/verify-checkin — Station Manager/Admin confirms a
// rider has actually arrived, using either the 4-digit code the rider
// reads out (Uber/Rapido-style) or the booking id encoded in their QR
// (scanned or pasted). Either identifies the same booking.
// PUT /api/bookings/verify-checkin — Station Manager/Admin confirms a
// rider has actually arrived (via the 4-digit PIN they read out) AND
// starts the charging session in the same action — matching how this
// works in person: the moment staff confirm you're at the right charger,
// plugging in and starting is the same motion, not two separate steps.
router.put("/verify-checkin", verifyToken, requireRole("Admin", "Station Manager"), async (req, res) => {
  try {
    const { otp, bookingId } = req.body;
    if (!otp && !bookingId) return res.status(400).json({ error: "Provide a check-in code." });

    const query = { status: "Upcoming", checkedIn: false };
    // A manager can only check riders in at stations THEY run. The code is looked up inside those stations only:
    // PINs are 4 digits, so the same code can easily exist at another station, and matching it
    // platform-wide used to pick the wrong booking and reject a perfectly valid PIN.
    if (req.user.role === "Station Manager") query.stationId = { $in: await idsWhere(operateQuery(req.user.id)) };
    if (bookingId) query._id = bookingId;
    else query.checkInOtp = String(otp).trim();

    const matches = await Booking.find(query).populate("stationId", "name managerId").limit(5);
    if (matches.length === 0) {
      const base = { status: "Upcoming" };
      if (bookingId) base._id = bookingId; else base.checkInOtp = String(otp).trim();
      const other = await Booking.findOne({ ...base, checkedIn: true });
      if (other) return res.status(409).json({ error: "That rider is already checked in." });
      return res.status(404).json({ error: req.user.role === "Station Manager"
        ? "No waiting booking at your stations has this code. Check the code, and that the rider booked at your station."
        : "No matching upcoming booking found. Check the code and try again." });
    }
    if (matches.length > 1) return res.status(409).json({ error: "Two waiting bookings at your stations share this code (an older booking). Ask the rider to cancel and rebook, or contact Admin." });
    const booking = matches[0];
    if (booking.paymentMethod === "UPI" && booking.paymentStatus !== "paid") {
      return res.status(402).json({ error: "This booking is not paid yet (UPI payment pending). Ask the rider to complete payment, or switch it to cash.", code: "UNPAID" });
    }

    const now = new Date();
    booking.checkedIn = true;
    booking.checkedInAt = now;
    booking.chargingStartedAt = now;
    await booking.save();

    // Charger moves from Reserved to actually Charging only now.
    await Station.findOneAndUpdate(
      { _id: booking.stationId, "chargers.id": booking.chargerId },
      { $set: { "chargers.$.status": "Charging" } }
    );

    await createNotification(booking.userId, "charging_started",
      `You're checked in at ${booking.stationId?.name || booking.stationName} — charging has started.`, booking._id);

    res.json({ booking, message: `Verified — charging started for ${booking.vehicleNumber || "rider"} at ${booking.chargerLabel || `charger #${booking.chargerId}`}.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/bookings/:id/cancel
router.put("/:id/cancel", verifyToken, async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.user.id });
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    // State machine: only a reservation that hasn't started charging can be
    // cancelled. A finished booking can't be re-cancelled (and refunded), and
    // a running session is ended with End Session, which bills what was used.
    if (booking.status !== "Upcoming") {
      return res.status(409).json({ error: `This booking is already ${String(booking.status).toLowerCase()} and can't be cancelled.`, code: "NOT_CANCELLABLE" });
    }
    if (booking.chargingStartedAt) {
      return res.status(409).json({ error: "Charging has already started. Use End Session to stop — you'll only pay for the energy delivered.", code: "SESSION_STARTED" });
    }
    booking.status = "Cancelled";

    // Refund a completed payment via Razorpay before releasing the charger.
    // Refund failures never block the cancellation itself — the booking
    // still needs to be cancelled and the charger freed either way; a
    // failed refund is logged for support to follow up on manually.
    let refundIssued = false;
    if (booking.paymentStatus === "paid") {
      const r = await refundBookingPayment({ booking, amount: booking.totalCost, userId: req.user.id, note: `Refund for cancelled booking at ${booking.stationName || "station"}` });
      if (r.issued) { booking.paymentStatus = "refunded"; refundIssued = true; }
      else if (r.reason !== "below_minimum") booking.refundDue = r.amount;   // razorpay_error OR no online payment found: support follows this up
    }

    await booking.save();
    await Station.findOneAndUpdate(
      { _id: booking.stationId, "chargers.id": booking.chargerId },
      { $set: { "chargers.$.status": "Available" } }
    );

    await createNotification(req.user.id, "booking_cancelled",
      refundIssued
        ? `Your booking at ${booking.stationName} was cancelled and ₹${booking.totalCost} was refunded.`
        : `Your booking at ${booking.stationName} was cancelled.`,
      booking._id);

    res.json({ booking, refundIssued });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/bookings/:id/end-session   (the rider stops a running session)
// This is NOT a cancellation: the rider received energy, so the booking is
// Completed and billed pro-rata for what was delivered, by the same rule the
// live screen shows (booked energy × elapsed ÷ booked duration). Anything paid
// online beyond that is refunded. No penalty and no fee for stopping early.
router.put("/:id/end-session", verifyToken, async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.user.id });
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.status !== "Upcoming" || !booking.chargingStartedAt) {
      return res.status(409).json({ error: booking.status === "Upcoming" ? "Charging hasn't started yet — cancel the booking instead." : `This booking is already ${String(booking.status).toLowerCase()}.`, code: "NOT_ACTIVE" });
    }

    const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const durationMs = Math.max(1, (booking.duration || 1) * 60000);
    const progress = Math.min(1, Math.max(0, (Date.now() - new Date(booking.chargingStartedAt).getTime()) / durationMs));

    const originalTotal = booking.totalCost, originalEnergy = booking.energyKwh;
    const newEnergy = r2(originalEnergy * progress);
    const newTotal  = r2(originalTotal * progress);
    const refundAmt = r2(originalTotal - newTotal);

    if (progress < 1) {
      booking.endedEarly = true;
      booking.endedEarlyAt = new Date();
      booking.originalEnergyKwh = originalEnergy;
      booking.originalTotalCost = originalTotal;
      booking.energyKwh = newEnergy;
      booking.platformFee = r2((booking.platformFee || 0) * progress);
      booking.totalCost = newTotal;
      // Partner settlement follows the energy actually delivered.
      booking.partnerCommission = r2((booking.partnerCommission || 0) * progress);
      booking.partnerPayout = r2((booking.partnerPayout || 0) * progress);
    }

    if (!booking.invoiceNo) booking.invoiceNo = await generateInvoiceNo();
    booking.status = "Completed";
    booking.completedAt = new Date();

    const Transaction = require("../models/Transaction");
    let refunded = 0, cashCollected = false;
    if (booking.paymentStatus === "paid" && refundAmt >= 1) {
      const r = await refundBookingPayment({ booking, amount: refundAmt, userId: req.user.id, note: `Refund for the unused part of an ended session at ${booking.stationName || "station"}` });
      if (r.issued) refunded = r.amount; else booking.refundDue = refundAmt;
    } else if (booking.paymentMethod === "Cash" && booking.paymentStatus !== "paid") {
      booking.paymentStatus = "paid";   // cash is settled for the (reduced) amount
      cashCollected = true;
    }
    await booking.save();

    if (cashCollected && newTotal > 0) {
      await Transaction.create({ userId: booking.userId, type: "booking_payment", amount: newTotal, status: "success", paymentMethod: "Cash", bookingId: booking._id, note: `Cash due for an ended session at ${booking.stationName || "station"}` });
    }
    await Station.findOneAndUpdate(
      { _id: booking.stationId, "chargers.id": booking.chargerId },
      { $set: { "chargers.$.status": "Available" } }
    );

    await createNotification(req.user.id, "session_complete",
      progress < 1
        ? `You ended your session at ${booking.stationName} early. Billed for ${newEnergy} kWh: ₹${newTotal}.${refunded ? ` ₹${refunded} of your payment is being refunded.` : booking.refundDue ? ` ₹${booking.refundDue} will be refunded by our team.` : ""}`
        : `Your charging session at ${booking.stationName} is complete — ${booking.energyKwh} kWh delivered.`,
      booking._id);

    res.json({ booking, billedKwh: newEnergy, billedTotal: newTotal, refunded, refundDue: booking.refundDue || 0, endedEarly: progress < 1 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/bookings/:id/complete
// When booking is marked complete → auto-assign a global invoice number,
// and actually apply the charge to the rider's saved vehicle battery
// level (previously the booking recorded a target battery %, but nothing
// ever wrote it back to the vehicle — so the dashboard's battery gauge
// never reflected a completed charge).
router.put("/:id/complete", verifyToken, requireRole("Admin", "Station Manager"), async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ error: "Booking not found" });

    // A manager may only complete sessions at a station they run.
    if (req.user.role === "Station Manager") {
      const stn = await Station.findById(booking.stationId).select("managerId");
      if (!stn || String(stn.managerId) !== String(req.user.id)) {
        return res.status(403).json({ error: "You can only complete sessions at your own stations." });
      }
    }
    // Only a session that was actually started (rider's PIN verified) can be
    // completed — otherwise nothing was delivered and cash would be "collected" for it.
    if (booking.status !== "Upcoming") {
      return res.status(409).json({ error: `This booking is already ${String(booking.status).toLowerCase()}.`, code: "NOT_ACTIVE" });
    }
    if (!booking.chargingStartedAt) {
      return res.status(409).json({ error: "Verify the rider's check-in PIN first — charging hasn't started for this booking.", code: "NOT_STARTED" });
    }

    // Only assign invoiceNo if not already assigned
    if (!booking.invoiceNo) {
      booking.invoiceNo = await generateInvoiceNo();
    }
    booking.status = "Completed";
    booking.completedAt = new Date();

    // Cash bookings are unpaid until the rider actually pays at the
    // station — completing the session is the natural point that happens,
    // so record the cash collection here rather than requiring a separate
    // manual step.
    let cashCollected = false;
    if (booking.paymentMethod === "Cash" && booking.paymentStatus !== "paid") {
      booking.paymentStatus = "paid";
      cashCollected = true;
    }
    await booking.save();

    if (cashCollected) {
      const Transaction = require("../models/Transaction");
      await Transaction.create({
        userId: booking.userId, type: "booking_payment", amount: booking.totalCost, status: "success",
        paymentMethod: "Cash", bookingId: booking._id,
        note: `Cash collected at ${booking.stationName || "station"}`,
      });
    }

    await Station.findOneAndUpdate(
      { _id: booking.stationId, "chargers.id": booking.chargerId },
      { $set: { "chargers.$.status": "Available" } }
    );

    await createNotification(booking.userId, "session_complete",
      `Your charging session at ${booking.stationName} is complete — ${booking.energyKwh} kWh delivered.`,
      booking._id);
    await logAudit({ actor: req.user, action: "booking.complete", targetType: "Booking", targetId: booking._id, details: `Completed booking at ${booking.stationName}` });

    res.json({ booking });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ── Auto-complete finished sessions ─────────────────────────────────────────────────────────────
// The rider's screen shows 100% when chargingStartedAt + duration has passed, but until now the booking stayed
// "Upcoming" (charger still "Charging", dashboard unchanged) until the rider pressed End or a manager completed
// it by hand — which is why people had to refresh and still saw a running session. Now the server finishes it
// itself, exactly like the manager's /complete (invoice, cash recorded as collected, charger freed, notification).
// `scope` narrows the search (one rider's bookings, or a manager's stations). The claim is atomic, so two requests
// (or the 1-minute sweep) can never complete the same session twice.
async function completeFinishedSessions(scope = {}) {
  const candidates = await Booking.find({ ...scope, status: "Upcoming", chargingStartedAt: { $ne: null } })
    .select("_id chargingStartedAt duration").lean();
  const now = Date.now();
  const due = candidates.filter((b) => now - new Date(b.chargingStartedAt).getTime() >= Math.max(1, b.duration || 1) * 60000);
  let done = 0;
  for (const c of due) {
    const booking = await Booking.findOneAndUpdate(
      { _id: c._id, status: "Upcoming", chargingStartedAt: { $ne: null } },
      { $set: { status: "Completed", completedAt: new Date() } }, { new: true });
    if (!booking) continue;                                    // someone else finished it first
    try {
      if (!booking.invoiceNo) booking.invoiceNo = await generateInvoiceNo();
      let cashCollected = false;
      if (booking.paymentMethod === "Cash" && booking.paymentStatus !== "paid") { booking.paymentStatus = "paid"; cashCollected = true; }
      await booking.save();
      if (cashCollected) {
        const Transaction = require("../models/Transaction");
        await Transaction.create({ userId: booking.userId, type: "booking_payment", amount: booking.totalCost, status: "success", paymentMethod: "Cash", bookingId: booking._id, note: `Cash collected at ${booking.stationName || "station"}` });
      }
      await Station.findOneAndUpdate({ _id: booking.stationId, "chargers.id": booking.chargerId }, { $set: { "chargers.$.status": "Available" } });
      await createNotification(booking.userId, "session_complete", `Your charging session at ${booking.stationName} is complete — ${booking.energyKwh} kWh delivered.`, booking._id);
      done++;
    } catch (err) { logger.error({ err: err?.message, bookingId: String(c._id) }, "auto-complete follow-up failed"); }
  }
  return done;
}
router.completeFinishedSessions = completeFinishedSessions;

module.exports = router;
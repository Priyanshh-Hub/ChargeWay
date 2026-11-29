const Booking = require("../models/Booking");
const Station = require("../models/Station");
const Waitlist = require("../models/Waitlist");
const { createNotification } = require("./notify");
const { parseSlotDateTime } = require("./pricing");
const logger = require("./logger");
const PaymentOrder = require("../models/PaymentOrder");
const { refundBookingPayment } = require("./refunds");
const { applyVerifiedPayment } = require("./paymentSettlement");
const { getRazorpayClient, fetchOrderPayments } = require("./razorpay");

// No-show grace period — how long past the booked slot start a rider has
// to check in before the reservation is released. Separate from (and
// longer than) the unpaid-payment deadline below: someone who DID pay is
// owed more patience than someone who never completed payment at all.
const NO_SHOW_GRACE_MINUTES = 20;

// Notifies the longest-waiting rider for a station that a charger just
// opened up. See models/Waitlist.js for why this is a notification, not
// an exclusive hold.
async function notifyNextInWaitlist(stationId) {
  try {
    const entry = await Waitlist.findOne({ stationId, status: "Waiting" }).sort({ createdAt: 1 });
    if (!entry) return;
    entry.status = "Notified";
    entry.notifiedAt = new Date();
    await entry.save();

    const station = await Station.findById(stationId).select("name");
    await createNotification(entry.userId, "station_status",
      `A charger just opened up at ${station?.name || "a station you're waiting for"} — first come, first served, so grab it now.`);
  } catch (err) {
    logger.warn({ err }, "notifyNextInWaitlist failed (non-blocking)");
  }
}

// Releases a charger back to Available and lets the waitlist know.
async function releaseCharger(stationId, chargerId) {
  await Station.findOneAndUpdate(
    { _id: stationId, chargers: { $elemMatch: { id: chargerId, status: "Reserved" } } },
    { $set: { "chargers.$.status": "Available" } }
  );
  await notifyNextInWaitlist(stationId);
}

// There's no cron/scheduler in this app, so an unpaid UPI reservation
// (paymentDeadline passed, still "unpaid", still "Upcoming") would
// otherwise sit as "Reserved" on its charger forever — nobody else could
// ever book that charger again. This is checked and cleaned up lazily
// instead: called at the top of the places where it actually matters
// (station discovery, and right before claiming a new reservation), so
// stale holds get released as a side effect of normal traffic rather
// than needing a background worker process.
// Before giving up on an "unpaid" UPI reservation, ask Razorpay whether the
// rider actually paid (their phone may have died before our app heard back,
// and the webhook may not be set up yet).
//   returns "paid"   -> payment found and applied; do NOT release the charger
//           "retry"  -> Razorpay unreachable; leave it for the next run
//           "unpaid" -> nothing paid; safe to release
const RECONCILE_GIVE_UP_MS = 2 * 60 * 60 * 1000;   // never hold a charger hostage for more than 2h past the deadline
async function reconcileUnpaid(booking) {
  if (!getRazorpayClient()) return "unpaid";          // payments not configured: nothing could have been paid
  const orders = await PaymentOrder.find({ bookingId: booking._id, status: "created" }).sort({ createdAt: -1 }).limit(5);
  for (const o of orders) {
    try {
      const list = await fetchOrderPayments(o.razorpayOrderId);
      const hit = (list?.items || []).find(p => p.status === "captured" && Number(p.amount) === Math.round(o.amount * 100));
      if (hit) {
        const r = await applyVerifiedPayment({ orderId: o.razorpayOrderId, paymentId: hit.id, source: "reconciliation" });
        logger.info({ bookingId: String(booking._id), outcome: r.outcome }, "Found a payment for an 'unpaid' booking — applied instead of releasing");
        return "paid";
      }
    } catch (err) {
      const deadline = booking.paymentDeadline ? new Date(booking.paymentDeadline).getTime() : new Date(booking.createdAt).getTime();
      if (Date.now() - deadline < RECONCILE_GIVE_UP_MS) return "retry";
      logger.warn({ err: err?.error?.description || err?.message }, "Couldn't reconcile with Razorpay for over 2h; releasing the slot");
    }
  }
  return "unpaid";
}

async function releaseExpiredReservations() {
  try {
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);

    // Case 1: abandoned/failed payment — no money ever changed hands, so
    // this is a plain Cancelled, not a NoShow.
    const abandonedPayment = await Booking.find({
      status: "Upcoming",
      paymentStatus: "unpaid",
      paymentMethod: "UPI",
      $or: [
        { paymentDeadline: { $ne: null, $lt: new Date() } },
        // Catch-up for bookings created before paymentDeadline existed at
        // all (it's null on those) — without this they'd stay stuck
        // "Reserved" forever.
        { paymentDeadline: null, createdAt: { $lt: thirtyMinAgo } },
      ],
    });

    let released = 0;
    for (const booking of abandonedPayment) {
      const verdict = await reconcileUnpaid(booking);
      if (verdict !== "unpaid") continue;            // paid after all, or couldn't check yet
      released++;
      booking.status = "Cancelled";
      await booking.save();
      await releaseCharger(booking.stationId, booking.chargerId);
    }

    // Case 2: payment WAS completed (or it's Cash, settled in person) but
    // the rider never checked in within the grace period after their
    // slot started — a genuine no-show, not a cancellation. Needs the
    // slot's actual start time, so bookings with an unparseable date/time
    // are skipped rather than guessed at.
    const candidates = await Booking.find({
      status: "Upcoming",
      checkedIn: false,
      $or: [{ paymentStatus: "paid" }, { paymentMethod: "Cash" }],
    });

    let noShowCount = 0;
    for (const booking of candidates) {
      const slotStart = parseSlotDateTime(booking.date, booking.timeSlot);
      if (!slotStart) continue;
      const graceDeadline = new Date(slotStart.getTime() + NO_SHOW_GRACE_MINUTES * 60 * 1000);
      if (graceDeadline >= new Date()) continue; // grace period hasn't passed yet

      booking.status = "NoShow";
      // No penalties: someone who paid online and didn't make it gets the money back.
      let refundNote = "";
      if (booking.paymentStatus === "paid" && booking.paymentMethod === "UPI") {
        const r = await refundBookingPayment({ booking, amount: booking.totalCost, userId: booking.userId, note: `Refund for a missed booking at ${booking.stationName || "station"}` });
        if (r.issued) { booking.paymentStatus = "refunded"; refundNote = ` Your payment of ₹${booking.totalCost} is being refunded in full.`; }
        else { booking.refundDue = booking.totalCost; refundNote = " Our team will refund your payment."; }
      }
      await booking.save();
      await releaseCharger(booking.stationId, booking.chargerId);
      await createNotification(booking.userId, "booking_cancelled",
        `Your booking at ${booking.stationName} was marked as a no-show — the charger has been released.${refundNote} If this seems wrong, contact support.`, booking._id);
      noShowCount++;
    }

    if (released > 0) {
      logger.info(`Released ${released} expired unpaid reservation(s) back to Available.`);
    }
    if (noShowCount > 0) {
      logger.info(`Marked ${noShowCount} booking(s) as NoShow and released their chargers.`);
    }
  } catch (err) {
    // Never let a cleanup failure break the request that triggered it.
    logger.warn({ err }, "releaseExpiredReservations failed (non-blocking)");
  }
}

// Read routes (station list etc.) used to AWAIT the full sweep on every request, including a Razorpay lookup
// per abandoned booking. Now they just nudge it: it runs in the background, at most once per interval.
let lastSweep = 0, sweeping = false;
function nudgeExpiredReservations(minIntervalMs = 20000) {
  if (sweeping || Date.now() - lastSweep < minIntervalMs) return;
  sweeping = true; lastSweep = Date.now();
  releaseExpiredReservations().catch(() => {}).finally(() => { sweeping = false; });
}

module.exports = { releaseExpiredReservations, nudgeExpiredReservations, notifyNextInWaitlist, NO_SHOW_GRACE_MINUTES };

// The ONE place a verified Razorpay payment is applied to our records.
//
// Three different things can learn that a payment succeeded, and they race:
//   • the rider's browser  (POST /payments/verify, after checkout)
//   • Razorpay's server    (POST /payments/webhook — works even if the rider's
//                            phone died or the tab was closed)
//   • our expiry job       (asks Razorpay before releasing an "unpaid" slot)
// Whichever arrives first wins; the others see "already" and do nothing.
// That is guaranteed by PaymentOrder.claim(), an atomic created -> consumed flip.
const Booking = require("../models/Booking");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const PaymentOrder = require("../models/PaymentOrder");
const { createNotification } = require("./notify");
const { refundBookingPayment } = require("./refunds");
const logger = require("./logger");

// outcome: "applied" | "already" | "order_not_found" | "booking_missing" | "refunded_inactive"
async function applyVerifiedPayment({ orderId, paymentId, source }) {
  const order = await PaymentOrder.findOne({ razorpayOrderId: orderId });
  if (!order) return { outcome: "order_not_found" };

  const loadExisting = async (o) => (o.purpose === "booking"
    ? { booking: await Booking.findById(o.bookingId) }
    : { user: await User.findById(o.userId) });

  if (order.status === "consumed") return { outcome: "already", order, ...(await loadExisting(order)) };
  const claimed = await PaymentOrder.claim(orderId, paymentId);
  if (!claimed) {
    const fresh = await PaymentOrder.findOne({ razorpayOrderId: orderId });
    return { outcome: "already", order: fresh, ...(await loadExisting(fresh)) };
  }

  if (order.purpose === "booking") {
    const booking = await Booking.findById(order.bookingId);
    if (!booking) return { outcome: "booking_missing", order };

    const txn = {
      userId: order.userId, type: "booking_payment", amount: order.amount, status: "success",
      razorpayOrderId: orderId, razorpayPaymentId: paymentId, bookingId: booking._id,
      note: `Payment for booking at ${booking.stationName || "station"}${source && source !== "verify" ? ` (confirmed via ${source})` : ""}`,
    };

    // Money arrived for a booking that is no longer live (expired, cancelled,
    // no-show). Don't keep it, and don't hand the charger to someone who
    // already lost it: record the payment, then refund it in full.
    if (booking.status !== "Upcoming") {
      await Transaction.create(txn);
      const r = await refundBookingPayment({ booking, amount: order.amount, userId: order.userId, note: "Refund: payment arrived after the booking had ended" });
      if (r.issued) booking.paymentStatus = "refunded"; else booking.refundDue = order.amount;
      await booking.save();
      await createNotification(order.userId, "payment_refunded",
        `Your payment of ₹${order.amount} reached us after the booking at ${booking.stationName || "the station"} had ended, so it ${r.issued ? "is being refunded in full" : "will be refunded by our team"}.`, booking._id);
      return { outcome: "refunded_inactive", order, booking };
    }

    // paymentMethod is already "UPI" from booking creation; Razorpay is just
    // the processor, so it is NOT written here (it isn't a schema value).
    booking.paymentStatus = "paid";
    booking.paymentDeadline = null;   // paid — no longer eligible for expiry cleanup
    await booking.save();
    await Transaction.create(txn);
    if (source && source !== "verify") {
      await createNotification(order.userId, "booking_confirmed",
        `Payment received — your booking at ${booking.stationName || "the station"} is confirmed. Check-in PIN: ${booking.checkInOtp}.`, booking._id);
    }
    return { outcome: "applied", order, booking };
  }

  // Wallet top-up
  const user = await User.findByIdAndUpdate(order.userId, { $inc: { walletBalance: order.amount } }, { new: true });
  if (!user) return { outcome: "booking_missing", order };
  await Transaction.create({
    userId: order.userId, type: "wallet_topup", amount: order.amount, status: "success",
    razorpayOrderId: orderId, razorpayPaymentId: paymentId, balanceAfter: user.walletBalance, note: "Wallet top-up",
  });
  logger.info({ orderId, source }, "Wallet top-up applied");
  return { outcome: "applied", order, user };
}

module.exports = { applyVerifiedPayment };

// One careful place that refunds an online (Razorpay) booking payment.
//
// Order of operations matters for money:
//   1. Ask Razorpay to refund.            -> if this fails, nothing was refunded.
//   2. Record it in our ledger.           -> if THIS fails, the money HAS moved;
//      we log loudly but still report the refund as issued.
// (Previously both steps shared one try/catch, so a ledger error after a
// successful refund was reported as "refund failed".)
const Transaction = require("../models/Transaction");
const logger = require("./logger");
const { getRazorpayClient } = require("./razorpay");

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Returns { issued: boolean, amount, reason? }
async function refundBookingPayment({ booking, amount, userId, note }) {
  const amt = round2(amount);
  if (!(amt >= 1)) return { issued: false, amount: 0, reason: "below_minimum" };
  const original = await Transaction.findOne({ bookingId: booking._id, type: "booking_payment", status: "success", razorpayPaymentId: { $exists: true, $ne: null } }).sort({ createdAt: -1 });
  const razorpay = getRazorpayClient();
  if (!original?.razorpayPaymentId || !razorpay) return { issued: false, amount: amt, reason: "no_online_payment_or_not_configured" };

  let refund;
  try {
    refund = await razorpay.payments.refund(original.razorpayPaymentId, { amount: Math.round(amt * 100) });
  } catch (err) {
    logger.error({ razorpayStatus: err?.statusCode, detail: err?.error?.description || err?.message }, "Razorpay refund request failed");
    return { issued: false, amount: amt, reason: "razorpay_error" };
  }

  try {
    await Transaction.create({
      userId, type: "refund", amount: amt, status: "success",
      razorpayRefundId: refund?.id, refundOfPaymentId: original.razorpayPaymentId, bookingId: booking._id, note,
    });
  } catch (err) {
    logger.error({ err, refundId: refund?.id, bookingId: String(booking._id) }, "Refund was ISSUED at Razorpay but could not be recorded in the ledger — reconcile manually");
  }
  return { issued: true, amount: amt };
}

module.exports = { refundBookingPayment };

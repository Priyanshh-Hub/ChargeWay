const express = require("express");
const crypto = require("crypto");
const User = require("../models/User");
const Booking = require("../models/Booking");
const Transaction = require("../models/Transaction");
const PaymentOrder = require("../models/PaymentOrder");
const { verifyToken, requireRole } = require("../middleware/auth");
const { getKeys, getRazorpayClient, newReceipt, describeError, maskKey, keyMode, fetchPayment } = require("../utils/razorpay");
const { applyVerifiedPayment } = require("../utils/paymentSettlement");
const logger = require("../utils/logger");

const router = express.Router();

const MIN_TOPUP = 10;      // ₹10
const MAX_TOPUP = 50000;   // ₹50,000 — reasonable ceiling to limit abuse

// POST /api/payments/create-order
// purpose: "wallet_topup" (default) or "booking" — pass bookingId for the latter.
router.post("/create-order", verifyToken, async (req, res) => {
  try {
    const razorpay = getRazorpayClient();
    if (!razorpay) {
      logger.warn("Payments are not configured: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in the backend .env.");
      return res.status(503).json({
        error: "Online payment isn't available right now. Please pay cash at the station.",
        code: "PAYMENTS_NOT_CONFIGURED",
      });
    }

    const purpose = req.body.purpose === "booking" ? "booking" : "wallet_topup";
    let amount = Number(req.body.amount);
    let booking = null;

    if (purpose === "booking") {
      booking = await Booking.findOne({ _id: req.body.bookingId, userId: req.user.id });
      if (!booking) return res.status(404).json({ error: "Booking not found." });
      if (booking.paymentStatus === "paid") return res.status(400).json({ error: "This booking is already paid." });
      // Paying for a booking that has been cancelled / expired / no-showed would
      // take money for a slot that no longer exists.
      if (booking.status !== "Upcoming") return res.status(409).json({ error: "This booking is no longer active, so it can't be paid. Please book again.", code: "BOOKING_NOT_ACTIVE" });
      amount = booking.totalCost; // trust the server-computed cost, not the client
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: "This booking has no payable amount yet." });
      }
    } else {
      if (!Number.isFinite(amount) || amount < MIN_TOPUP || amount > MAX_TOPUP) {
        return res.status(400).json({ error: `Amount must be between ₹${MIN_TOPUP} and ₹${MAX_TOPUP}.` });
      }
    }

    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100), // Razorpay works in paise
      currency: "INR",
      payment_capture: 1,    // capture automatically; an "authorized-only" payment is auto-refunded by Razorpay days later
      receipt: newReceipt(), // ≤ 40 chars — Razorpay rejects longer receipts
      notes: { userId: req.user.id, purpose, bookingId: booking?._id?.toString() || "" },
    });

    // Persist the server-computed amount now, keyed by this order — /verify
    // reads it back from here rather than trusting whatever amount the
    // client sends later. See models/PaymentOrder.js for why that matters.
    await PaymentOrder.create({
      razorpayOrderId: order.id,
      userId: req.user.id,
      purpose,
      bookingId: booking?._id || null,
      amount,
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getKeys().keyId,
      purpose,
      bookingId: booking?._id || null,
    });
  } catch (err) {
    // Razorpay's SDK rejects with a plain object, not an Error — log the
    // readable parts so the real cause is visible in the server log.
    const info = describeError(err);
    logger.error({ razorpayStatus: info.status, razorpay: info.description, kind: info.kind }, `Razorpay create-order failed: ${info.hint || info.description}`);
    if (info.kind === "auth" || info.kind === "network") {
      // Not the rider's problem and not fixable by them: say so calmly.
      return res.status(503).json({ error: "Online payment isn't available right now. Please pay cash at the station.", code: "PAYMENTS_UNAVAILABLE" });
    }
    res.status(500).json({ error: "Could not start payment. Please try again.", code: "PAYMENT_START_FAILED" });
  }
});

// POST /api/payments/webhook — called by RAZORPAY's servers, not the browser.
// Without it, a rider whose phone loses signal (or who closes the tab) right
// after paying leaves Razorpay holding the money while our booking stays
// "unpaid" and expires. Authenticated ONLY by Razorpay's HMAC signature over
// the raw request body, using RAZORPAY_WEBHOOK_SECRET (set in the Razorpay
// dashboard when you create the webhook; it is NOT your API key secret).
router.post("/webhook", async (req, res) => {
  const secret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim().replace(/^["']+|["']+$/g, "");
  if (!secret) {
    logger.warn("Razorpay webhook received but RAZORPAY_WEBHOOK_SECRET is not set — ignoring.");
    return res.status(503).json({ error: "Webhook not configured." });
  }
  const signature = req.get("x-razorpay-signature");
  const raw = req.rawBody;
  if (!signature || !raw) return res.status(400).json({ error: "Bad request." });
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(String(signature));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(400).json({ error: "Invalid signature." });

  try {
    const event = req.body || {};
    const pay = event.payload?.payment?.entity;
    if ((event.event === "payment.captured" || event.event === "order.paid") && (pay?.order_id || event.payload?.order?.entity?.id)) {
      const orderId = pay?.order_id || event.payload.order.entity.id;
      const paymentId = pay?.id;
      const po = await PaymentOrder.findOne({ razorpayOrderId: orderId });
      if (!po) { logger.warn({ orderId }, "Webhook for an order we don't have"); return res.json({ received: true }); }
      if (pay && Number(pay.amount) !== Math.round(po.amount * 100)) {
        logger.error({ orderId, expectedPaise: Math.round(po.amount * 100), gotPaise: pay.amount }, "Webhook payment amount mismatch — NOT applied");
        return res.json({ received: true });
      }
      if (paymentId) {
        const r = await applyVerifiedPayment({ orderId, paymentId, source: "webhook" });
        logger.info({ orderId, outcome: r.outcome }, "Webhook processed");
      }
    } else if (event.event === "payment.failed") {
      logger.info({ orderId: pay?.order_id, reason: pay?.error_description }, "Razorpay reported a failed payment");
    } else if (event.event === "refund.failed") {
      logger.error({ refund: event.payload?.refund?.entity?.id, payment: event.payload?.refund?.entity?.payment_id }, "Razorpay reported a FAILED refund — follow up manually");
    }
    return res.json({ received: true });          // always 200 once the signature is valid, so Razorpay doesn't retry forever
  } catch (err) {
    logger.error({ err }, "Webhook handling error");
    return res.status(500).json({ error: "Webhook error." });   // 5xx => Razorpay retries, which is what we want
  }
});

// GET /api/payments/diagnostics — Admin only.
// Answers "why isn't Razorpay working?" without reading server logs: checks
// the keys are present and well-formed, then asks Razorpay to create a ₹1
// order (creating an order never charges anyone) and reports its exact reply.
router.get("/diagnostics", verifyToken, requireRole("Admin"), async (req, res) => {
  const { keyId, keySecret } = getKeys();
  const report = {
    keyIdPresent: !!keyId, keySecretPresent: !!keySecret,
    keyIdPreview: maskKey(keyId), mode: keyMode(keyId),
    secretLength: keySecret.length,
    checks: [], ok: false,
  };
  if (!keyId || !keySecret) {
    report.checks.push({ ok: false, text: "RAZORPAY_KEY_ID and/or RAZORPAY_KEY_SECRET are not set in Backend/.env (or the backend wasn't restarted after you added them)." });
    return res.json(report);
  }
  report.checks.push({ ok: true, text: `Both keys are set (${report.mode} mode).` });
  if (report.mode === "unknown") report.checks.push({ ok: false, text: "The key ID doesn't start with rzp_test_ or rzp_live_ — it looks wrong." });
  if (keySecret.length < 20) report.checks.push({ ok: false, text: `The key secret is only ${keySecret.length} characters — Razorpay secrets are longer. It may be cut off.` });
  try {
    const order = await getRazorpayClient().orders.create({ amount: 100, currency: "INR", receipt: newReceipt() });
    report.checks.push({ ok: true, text: `Razorpay accepted the keys and created test order ${order.id}. Nothing was charged.` });
    report.ok = true;
  } catch (err) {
    const info = describeError(err);
    report.checks.push({ ok: false, text: info.hint || `Razorpay replied: ${info.description}`, detail: `${info.status || ""} ${info.description}`.trim() });
  }
  res.json(report);
});

// POST /api/payments/verify — confirm signature, then credit wallet OR mark a booking paid
router.post("/verify", verifyToken, async (req, res) => {
  try {
    const keySecret = getKeys().keySecret;
    if (!keySecret) {
      return res.status(503).json({ error: "Payments aren't configured yet.", code: "PAYMENTS_NOT_CONFIGURED" });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: "Missing payment details." });
    }

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ error: "Payment verification failed. If money was deducted, contact support with your payment ID." });
    }

    // The order record made in /create-order is the only source of truth for
    // what this payment is *for* and what it is worth — never the client's body
    // (Razorpay's signature covers order_id and payment_id only, not amount).
    const order = await PaymentOrder.findOne({ razorpayOrderId: razorpay_order_id });
    if (!order) {
      return res.status(404).json({ error: "We don't recognize this order. Please start the payment again.", code: "ORDER_NOT_FOUND" });
    }
    if (String(order.userId) !== String(req.user.id)) {
      return res.status(403).json({ error: "This order does not belong to your account." });
    }

    // Ask Razorpay what really happened to this payment. The signature proves
    // the ids are genuine, not that the money was captured or how much it was.
    // If Razorpay can't be reached we fall back to the signature alone (and log
    // it) rather than fail a legitimate payment.
    if (order.status !== "consumed") {
      try {
        const pay = await fetchPayment(razorpay_payment_id);
        if (pay.order_id && pay.order_id !== razorpay_order_id) {
          logger.error({ razorpay_order_id, razorpay_payment_id }, "Payment belongs to a different order");
          return res.status(400).json({ error: "This payment doesn't match the order. If money was deducted, contact support with your payment ID." });
        }
        if (Number(pay.amount) !== Math.round(order.amount * 100)) {
          logger.error({ expectedPaise: Math.round(order.amount * 100), gotPaise: pay.amount }, "Payment amount does not match the order");
          return res.status(400).json({ error: "The payment amount didn't match. If money was deducted, contact support with your payment ID." });
        }
        if (!["captured", "authorized"].includes(pay.status)) {
          return res.status(402).json({ error: `Payment wasn't completed (status: ${pay.status}). You haven't been charged.`, code: "PAYMENT_NOT_COMPLETED" });
        }
      } catch (err) {
        logger.warn({ detail: describeError(err).description }, "Couldn't double-check the payment with Razorpay; relying on the verified signature");
      }
    }

    const r = await applyVerifiedPayment({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, source: "verify" });
    if (r.outcome === "order_not_found") return res.status(404).json({ error: "We don't recognize this order. Please start the payment again.", code: "ORDER_NOT_FOUND" });
    if (r.outcome === "booking_missing") return res.status(404).json({ error: "Booking not found." });
    if (r.outcome === "already") {
      return res.json(r.order?.purpose === "booking"
        ? { message: "Payment already verified. Booking marked as paid.", booking: r.booking, alreadyProcessed: true }
        : { message: "Payment already verified. Wallet updated.", user: r.user?.toSafeJSON(), alreadyProcessed: true });
    }
    if (r.outcome === "refunded_inactive") {
      return res.status(409).json({ error: "That booking had already ended, so your payment is being refunded in full. Please book again.", code: "REFUNDED_INACTIVE", booking: r.booking });
    }
    return res.json(r.order.purpose === "booking"
      ? { message: "Payment verified. Booking marked as paid.", booking: r.booking }
      : { message: "Payment verified. Wallet updated.", user: r.user.toSafeJSON() });
  } catch (err) {
    // A duplicate-key error here means the Transaction-level unique index
    // (razorpayPaymentId) caught a double-write that slipped past the
    // PaymentOrder claim above — treat it the same as "already processed"
    // rather than surfacing a raw Mongo error to the client.
    if (err?.code === 11000) {
      logger.warn({ err }, "Duplicate payment verification caught at DB level");
      return res.json({ message: "Payment already verified.", alreadyProcessed: true });
    }
    logger.error({ err }, "Razorpay verify error");
    res.status(500).json({ error: "Could not verify payment. Please contact support." });
  }
});

// GET /api/payments/transactions — persisted wallet & booking payment history
router.get("/transactions", verifyToken, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const transactions = await Transaction.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("bookingId", "stationName date timeSlot");
    res.json({ transactions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

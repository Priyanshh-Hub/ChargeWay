// Razorpay helpers: one place that reads the keys, builds the client, and
// turns Razorpay's errors into something a human can act on.
const Razorpay = require("razorpay");
const crypto = require("crypto");

// People paste keys with quotes or trailing spaces/newlines
// (RAZORPAY_KEY_ID="rzp_test_abc" ) — that makes Razorpay answer
// "Authentication failed" for a key that is actually correct.
const clean = (v) => (v == null ? "" : String(v)).trim().replace(/^["']+|["']+$/g, "").trim();

function getKeys() {
  return { keyId: clean(process.env.RAZORPAY_KEY_ID), keySecret: clean(process.env.RAZORPAY_KEY_SECRET) };
}

function getRazorpayClient() {
  const { keyId, keySecret } = getKeys();
  if (!keyId || !keySecret) return null;
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

// Razorpay rejects a receipt longer than 40 characters. Keep it short;
// the full context (user, booking, purpose) is stored in PaymentOrder.
function newReceipt() {
  return `cw_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`; // ≈ 20 chars
}

const maskKey = (k) => (k ? `${k.slice(0, 9)}…${k.slice(-3)}` : "");
const keyMode = (k) => (k.startsWith("rzp_test_") ? "test" : k.startsWith("rzp_live_") ? "live" : "unknown");

// Razorpay's SDK rejects with { statusCode, error: { code, description } }
// (not an Error). Classify it so the rider sees a calm message while the
// owner gets the precise cause.
function describeError(err) {
  const status = err?.statusCode;
  const description = err?.error?.description || err?.message || "Unknown error";
  let kind = "unknown";
  let hint = "";
  if (status === 401 || /authentication failed/i.test(description)) {
    kind = "auth";
    hint = "Razorpay rejected the keys. Check that RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are from the same mode (both test or both live), copied fully, with no quotes or spaces — and that you restarted the backend after editing .env.";
  } else if (status === 400) {
    kind = "bad_request";
    hint = `Razorpay refused the order: ${description}`;
  } else if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|fetch failed|socket/i.test(`${err?.code} ${err?.message}`)) {
    kind = "network";
    hint = "The server could not reach api.razorpay.com. Check the host's outbound network access.";
  }
  return { kind, status: status || null, description, hint };
}

// Thin wrappers so callers don't touch the SDK directly (and tests can stand in).
const fetchPayment = (id) => getRazorpayClient().payments.fetch(id);
const fetchOrderPayments = (orderId) => getRazorpayClient().orders.fetchPayments(orderId);

module.exports = { fetchPayment, fetchOrderPayments, getKeys, getRazorpayClient, newReceipt, describeError, maskKey, keyMode };

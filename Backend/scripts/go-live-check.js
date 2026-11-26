#!/usr/bin/env node
/**
 * Razorpay TEST-MODE go-live check. Run this against the REAL Razorpay test
 * account (not a stand-in), from a machine that can reach api.razorpay.com.
 *
 *   node scripts/go-live-check.js keys                 # 1. keys valid + creates a ₹1 test order
 *   node scripts/go-live-check.js webhook [baseUrl]    # 2. signed + bad-signature webhook against YOUR running server
 *   node scripts/go-live-check.js refund <pay_xxx> [rupees]   # 3. refund a test payment you made through the app
 *
 * The real UPI payment itself (step between 1 and 3) is done in the app:
 * book a charger, pay with the Razorpay test VPA  success@razorpay, then copy the
 * payment id (pay_...) from the Razorpay dashboard (Transactions → Payments).
 * Refuses to run with live keys.
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const crypto = require("crypto");
const { getKeys, getRazorpayClient, keyMode, describeError, newReceipt } = require("../utils/razorpay");

const ok = (m) => console.log(`  PASS  ${m}`), bad = (m) => { console.log(`  FAIL  ${m}`); process.exitCode = 1; };

async function keys() {
  const { keyId } = getKeys();
  if (keyMode(keyId) !== "test") return bad(`Key is "${keyMode(keyId)}". This script only runs with rzp_test_ keys.`);
  const rz = getRazorpayClient(); if (!rz) return bad("RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing in Backend/.env");
  try {
    const o = await rz.orders.create({ amount: 100, currency: "INR", receipt: newReceipt(), payment_capture: 1 });
    ok(`Test keys accepted; created ₹1 order ${o.id} (nothing charged)`);
  } catch (e) { const d = describeError(e); bad(`${d.description} ${d.hint}`); }
}

async function webhook(base = "http://localhost:5000") {
  const secret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
  if (!secret) return bad("RAZORPAY_WEBHOOK_SECRET is not set in Backend/.env");
  const url = `${base.replace(/\/$/, "")}/api/payments/webhook`;
  const body = JSON.stringify({ event: "payment.failed", payload: { payment: { entity: { id: "pay_selftest", order_id: "order_selftest", error_description: "go-live-check" } } } });
  const post = (sig) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-razorpay-signature": sig }, body });
  const good = await post(crypto.createHmac("sha256", secret).update(body).digest("hex"));
  good.status === 200 ? ok("Correctly signed webhook accepted (200)") : bad(`Correctly signed webhook got ${good.status}`);
  const evil = await post("0".repeat(64));
  evil.status === 400 ? ok("Wrongly signed webhook rejected (400)") : bad(`Wrongly signed webhook got ${evil.status}, expected 400`);
  console.log("  NOTE  Also send a real one: Razorpay Dashboard → Settings → Webhooks → your webhook → send test, pointing at a public URL (ngrok / your host).");
}

async function refund(paymentId, rupees) {
  if (!/^pay_/.test(paymentId || "")) return bad("Pass a payment id: node scripts/go-live-check.js refund pay_xxxxx [rupees]");
  if (keyMode(getKeys().keyId) !== "test") return bad("Refusing to refund with non-test keys.");
  const rz = getRazorpayClient();
  try {
    const r = await rz.payments.refund(paymentId, rupees ? { amount: Math.round(Number(rupees) * 100) } : {});
    ok(`Refund ${r.id} created, status "${r.status}", ₹${r.amount / 100}`);
  } catch (e) { const d = describeError(e); bad(`${d.description} ${d.hint}`); }
}

const [cmd, a, b] = process.argv.slice(2);
(async () => {
  console.log(`Razorpay go-live check: ${cmd || "(no command)"}`);
  if (cmd === "keys") await keys(); else if (cmd === "webhook") await webhook(a); else if (cmd === "refund") await refund(a, b);
  else console.log("Usage: keys | webhook [baseUrl] | refund <pay_id> [rupees]");
})();

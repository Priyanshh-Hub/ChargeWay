# Razorpay setup (ChargeWay)

## 1. Keys
Put these in `Backend/.env` (never in the frontend, never in chat, never in git):
```
RAZORPAY_KEY_ID=rzp_test_xxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxx
```
No quotes, no spaces. Restart the backend after editing. Then open **Admin → Pricing → "Test Razorpay connection"**: it checks the keys and has Razorpay create a ₹1 order (nothing is charged) and tells you the exact problem if there is one.

If a secret was ever pasted into a chat, email or screenshot, **regenerate it** (Razorpay Dashboard → Settings → API Keys → Regenerate) and update `.env`.

## 2. Webhook (strongly recommended before real money)
Without it, a rider who pays but loses signal / closes the tab before our app hears back leaves Razorpay holding the money while the booking expires. (The expiry job also asks Razorpay before releasing a slot, but the webhook makes it instant.)

Razorpay Dashboard → Settings → Webhooks → Add:
- **URL:** `https://<your-api-domain>/api/payments/webhook`
- **Secret:** any long random string. Put the same value in `Backend/.env` as `RAZORPAY_WEBHOOK_SECRET` (this is NOT the API key secret).
- **Events:** `payment.captured`, `order.paid`, `payment.failed`, `refund.failed`

Behind a proxy/host, also set `TRUST_PROXY=1`.

## 3. Test mode notes
- Orders request automatic capture (`payment_capture: 1`). If your account is not on auto-capture, payments would otherwise stay "authorized" and be refunded by Razorpay after ~5 days.
- UPI in test mode: use the test VPAs Razorpay documents (e.g. `success@razorpay`). The checkout shows UPI first but does not forbid the account's other methods (a hard restriction caused "No appropriate payment method found" before).
- Test and live keys are different pairs; never mix a test key ID with a live secret.

## 4. What the server guarantees
- Prices are computed server-side; the client's amount is ignored.
- `verify`, the webhook and the expiry job all go through one idempotent function: a payment is applied once, whoever hears first.
- Before accepting a payment, the server asks Razorpay for it and checks it belongs to the order, is for the right amount and is captured/authorized.
- A payment that arrives after the booking ended (expired / cancelled / no-show) is recorded and refunded automatically.
- A paid UPI no-show is refunded in full (no penalties).
- Ending a running session bills pro-rata and refunds the difference; a cancellation is only possible before charging starts.
- If Razorpay can't be reached for a refund, the amount is stored as `refundDue` on the booking (never dropped).

## 5. Not verified
This was tested against a stand-in that enforces Razorpay's documented API rules, not against Razorpay itself (the build environment can't reach it). Run one real test-mode UPI payment, one cancel-before-check-in refund and one webhook delivery (Dashboard → Webhooks → send a test) before going live.

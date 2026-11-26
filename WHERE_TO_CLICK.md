# ChargeWay — where to see each change

Status key: **Browser-tested** = driven in a headless browser with mocked API. **Code-verified** = read/compiled only, needs your live check.

| Change | Role → path | Status |
|---|---|---|
| Booking PIN + funny quote banner (30 s) | User → book a charger (Cash, or pay UPI) → auto-redirect to Dashboard, top of page | Browser-tested (banner); booking→banner wiring code-verified |
| Charging-complete thank-you banner (30 s) | User → Dashboard after staff complete a session | Browser-tested |
| Dropdowns no longer clipped/off-screen | Any role → top bar: bell, profile; User → Dashboard → vehicles chevron | Browser-tested at 1440/768/360/320 px |
| Manager can read & reply to reviews | Station Manager → Dashboard → "Rider Reviews" panel | Browser-tested (mocked API); backend code-verified |
| Cash booking shows "Amount Due (pay at station)" | User → book with Cash → confirmation screen | Code-verified |
| Battery bar removed from confirmation | User → booking confirmation | Code-verified |
| **Charging guns** — rider books a specific gun | User → Book Charger → View Station → Charger Bay (one card per charger, Gun A / Gun B buttons); booking title, Dashboard, My Bookings, Invoices show e.g. "Charger 2 · Gun B" | Tested end-to-end on the real stack |
| Guns asked at partner sign-up | Register → Partner → Station Setup → "Guns" per charger row | API + validation tested; form not clicked through |
| Guns asked in Admin Create Station | Admin → Stations → + Create Station → Charger Bays → guns select | Code-verified; API tested |
| Manager: add chargers with 1/2 guns, edit hardware (applies to both guns), correct gun count, per-gun Available/Maintenance | Station Manager → Dashboard → Charger Management | Tested end-to-end on the real stack |
| Admin review shows claimed chargers + guns | Admin → Stations → Partner Applications → expand | Code-verified |
| Connector mismatch warning | User → booking step 1 (when car connector ≠ gun connector) | Code-verified |
| **Payments hardening**: signed webhook; expiry job checks Razorpay before releasing a slot; verify checks the payment with Razorpay; auto-capture; late payments refunded; paid UPI no-shows refunded in full | Server (`/api/payments/webhook`); see `RAZORPAY_SETUP.md` | Every scenario reproduced and verified against a stand-in for Razorpay. **Never against real Razorpay.** |
| **"Pay now" button** with live hold countdown, for a UPI booking that isn't paid | Rider → Dashboard (active booking card) and Rider → My Bookings | Tested through the real UI with a fake checkout (dismiss, then pay) |
| **Settlements** (statements, approve, mark paid with bank reference, void, partner dispute, cash netted off, no booking settled twice) | Admin → Settlements; Station Manager → Dashboard → "Settlement statements" | Maths + full lifecycle tested via API and both UIs |
| **Agreements screen** (Draft → Active → Terminated; fee label per model; minimum guarantee that really tops up statements) | Admin → Agreements | Tested via UI; engine honoured 20% and the guarantee |
| **Pricing control enforced by model** (Franchise / Site Host / Managed managers can't change prices; Admin always can) | Station Manager → Settings (price field locks with an explanation); server returns 403 | Tested for all five models, UI + server |
| **Fleet Optimizer v2**: vehicle max rate, site power limit, arrival times, taper, best-finish charger, real time-of-use cost, reason for each miss, CSV | Station Manager → Fleet Optimizer | Engine tested on 13 scenarios with known answers; screen click-tested incl. CSV download |
| **Revenue by business model** (riders paid / Chargeway keeps / partners earn) | Admin → Analytics (bottom card) | Reconciled against real sessions (₹1,085 = ₹221 + ₹864) |
| **Enquiry → station link** ("Create station" on an enquiry pre-fills the form; the enquiry records its station and moves to Launch) | Admin → Partner Enquiries → Create station | Tested end to end in the browser |
| **Real "End Session"**: stops a running session, bills only the energy delivered (same rule as the live numbers), refunds the rest, no fee for stopping early | Rider → Live Sessions → End Session (the dialog shows the bill before you confirm) | Tested through the real UI: dialog said ~6.8 kWh / ₹120, server billed 6.8 kWh / ₹120.41, refunded ₹233.59, invoice issued. Online refund tested against a stand-in for Razorpay only |
| **Booking state machine (security/money fixes)**: a completed or running booking can no longer be "cancelled" for a refund; a manager can only complete a session that was actually started, and only at their own station | Server rules behind Cancel / Complete | Each hole reproduced on the running app first, then shown refused (409 / 403) after the fix |
| **Refund bookkeeping fix**: refund records no longer reuse the unique payment id, which made a *successful* Razorpay refund look failed (also affected normal cancellation refunds) | Server | Reproduced (duplicate-key error in the log), fixed, ledger verified clean |
| **Vehicle colour + connector pickers** (12 colours, 4 connectors; also editable later) | Rider → sign-up → vehicle setup; Rider → Vehicles → Add / Edit | Tested end to end on the real stack, incl. what the server stored |
| **Live Session follows the session to its end**: completion → Dashboard + thank-you banner; cancel / no-show → My Bookings with a note | Rider → Live Sessions while a manager verifies PIN / completes | Tested end to end with two people (manager verified PIN, then completed and cancelled) |
| **Auto-continue everywhere**: after sign-up (5s / 10s partners), after accepting a manager invite (4s), shorter login welcome (4.5s → ~2.8s) with Skip | Register; Accept-invite link; Login | Tested on the real stack |
| **Charger Setup Guide** (use → bays → vehicles → capacity → suggested chargers; covers buses / trucks; says when capacity is too small) | Public → `/partner` → "Not sure what to install?"; Admin → Stations → Create Station → "Need help choosing?" → "Use this setup" fills the rows | Logic tested across scenarios; both surfaces click-tested |
| **Fleet Optimizer loads your real chargers** | Station Manager → Fleet Optimizer → "Use the chargers from: <station>" | Tested on the real stack |
| Admin station business-model dropdown; Create Station with model + guns; partner sign-up with guns | Admin → Stations; Register → Partner → Station Setup | Click-tested; server stored exactly what was declared |
| Pune / Delhi / Chennai quick-fill cities | Register → Partner → Station Location | Built |
| **Five business models** (chooser, comparison, enquiry pipeline, model-aware manager screen, waterfall) | See `BUSINESS_MODELS.md` → "Where to see it" | Tested on the real stack: migration, reclassification API, leads + pipeline, all five models on the Manager screen, waterfall with real settled numbers. Admin dropdown and Create Station are now click-tested too. |
| **Razorpay fixes** + Admin "Test Razorpay connection" | Admin → Pricing → "Online payments (Razorpay)" | Tested against a stand-in for Razorpay's API rules (receipt ≤ 40, auth errors, paste mistakes). **Never tested against real Razorpay.** |
| New flirty / meaningful banner quotes (12 + 12, rotating) | Rider → Dashboard after booking / after charging | Rotation + placeholder safety tested |
| Admin "Needs your attention" + owned/partner badges, Manager daily tools first, honest rider stats + "Need a charge?" CTA | Admin → Overview; Manager → Dashboard; Rider → Dashboard | Rider + manager tested on real stack; admin attention row built (build + lint only) |
| Admin → Audit Log (new page + nav entry) | Admin → sidebar → Audit Log | Browser-tested (mocked API) |
| Franchise photo slots | Drop `Franchise1.jpg/png/webp`, `Franchise2…` into `Frontend/` → Public → `/partner#franchise` | Browser-tested |
| Franchise lead form: validation + rate limit (5/hr/IP) | Public → `/partner#franchise` | Route logic tested with stubs; not against live DB |
| Vehicle photos via server proxy (API key no longer sent to browser) | User → Dashboard / Vehicles → vehicle image; 3D viewer | Proxy/redaction tested with a fake upstream; NOT tested with your real Car Images key |
| Vehicle 3D debug panel | Open app with `?debug=1`, click "View in 3D" on a car with no model | Code-verified |
| Fleet Optimizer | Station Manager → Fleet Optimizer | Algorithm tested (flags missed departures, costs correct) |
| Home: all images as section backgrounds, rider "How it works", "Reliability", Partner two paths | Public → `/` | Browser-tested (images load, no JS errors) |
| "Register interest" deep-links to franchise form | Public → `/` → Partner section → Register interest | Code-verified |

## Env variables
`MONGO_URI, JWT_SECRET, TRUST_PROXY, RAZORPAY_WEBHOOK_SECRET, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET (no quotes/spaces; restart after editing), NODE_ENV, APP_URL, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, CI_API_KEY, CI_API_SECRET, BOOTSTRAP_ADMIN_SECRET, SEED_SECRET, SMTP_*`.
`CD_API_KEY` is documented but **not used by any route yet**.

## Migrations (automatic on server start, idempotent)
- **Charging guns:** every pre-existing charger is treated as a two-gun charger. The original entry keeps its id and becomes **Gun A** (so existing bookings stay valid); a new **Gun B** is added with a fresh id. Maintenance carries over; new guns start Available. If some chargers really have one gun, a manager can set that under Charger Management → Edit hardware → Guns → "1 gun".
- No action needed from you beyond deploying. Look for the log line "Added the second charging gun to chargers at N pre-existing station(s)".

## Not done
- Car Database API (specs) — key documented, no route uses it.
- 3D model / photo do not change with the rider's chosen colour (the API call doesn't take a colour); colour is shown as text and in the illustration fallback only.
- Site-level permission scoping for multi-site managers, Admin Charger Setup Wizard — not audited.
- Real founder bios for Veer Shah and Dipam Nar (placeholders remain).

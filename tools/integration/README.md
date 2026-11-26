# Integration tests (real API + real MongoDB)

These make real HTTP calls to a running ChargeWay API. They create their own users and stations, so they are safe on a
throwaway database. **Never point them at your live database.**

## Run
1. Start MongoDB and use a throwaway database, e.g. `MONGO_URI=mongodb://127.0.0.1:27017/chargeway_test` in `Backend/.env`.
   Also set `BOOTSTRAP_ADMIN_SECRET=bootsecret` (the tests create the first Admin with it).
2. `cd Backend && npm install && node server.js`
3. In another terminal, from the project root:
   ```
   node tools/integration/01-checkin.js
   node tools/integration/02-owner-manager.js
   node tools/integration/03-enquiry-convert.js
   node tools/integration/04-plans.js
   node tools/integration/05-settlements.js
   ```
   `04-plans.js` has a second mode: start the server with `STATION_PLANS_ENFORCED=true`, then run
   `ENFORCED=true node tools/integration/04-plans.js`.
4. To re-use an existing Admin: `ADMIN_EMAIL=... ADMIN_PASSWORD=... node tools/integration/01-checkin.js`.
   Otherwise the first run saves a test Admin to `tools/integration/.admin.json` (delete it when you reset the database).

## What they cover
| File | Covers |
|---|---|
| 01 | Rider books, UPI unpaid is refused at check-in, cash booking gets a PIN, wrong PIN, another station's manager cannot check in, double check-in |
| 02 | Owner vs manager: manager runs operations but not money; owner sees revenue; owner-operator switch; role checks |
| 03 | Partnership enquiry validation, Convert to partner (owner-operator, own manager, site host), invitations, draft station, go-live |
| 04 | Fleet plan limits and reservations, manual activation, extension, cancel; station Growth plan with and without enforcement |
| 05 | Revenue split maths, statement generate/approve/pay/dispute/void, no double counting, service-level reward and penalty |

## What they do NOT cover
Razorpay with real keys, the browser screens, Safari, OCPP, and anything involving email delivery.

# Deployment fixes

## Charger not released / refunds (Razorpay + Cash)
- Backend/utils/pricing.js: slot times were parsed in the SERVER timezone (UTC on Render) but the app books in IST.
  No-show and expiry releases ran 5h30m late, so chargers stayed "Reserved". Slots are now parsed as IST (+05:30).
- Backend/server.js: expired reservations / no-shows are now swept every minute (before, only when someone browsed stations).
- Backend/routes/bookings.js: if a paid booking is cancelled and no Razorpay refund can be issued for ANY reason,
  `refundDue` is now recorded (before it was silently lost unless Razorpay itself errored).
- Backend/render.yaml: TZ=Asia/Kolkata.

## Heavy vehicles (bus / truck)
- Backend/models/User.js: `category` and `maxChargeKw` were not in the schema, so Mongoose DROPPED them: every bus/truck saved as a car.
- Backend/models/Station.js, utils/chargerPorts.js, routes/stations.js: chargers can now be saved as bus/truck bays (vehicleClasses, bayType),
  plus price_per_kwh_heavy and heavyAccess.
- Backend/routes/bookings.js: the class rules in utils/vehicleClasses.js were never called. Now enforced: cars can't book heavy bays,
  heavy vehicles can't book car bays, session cap 700/900 kWh for bus/truck (was a hard 200 kWh), optional heavy price.
- Frontend: Vehicle filter + "Bus/Truck bays" badge in Book Charger; bay locking on the station page; /fleet (Fleet Hub) and
  /trip-planner routes + sidebar links (the screens existed but were never routed).

## Slow loading
- 11 MB of PNGs were bundled into the app; converted to ~0.6 MB WebP (src/assets). Originals kept in Frontend/original-art.
- vite.config.js: react / charts / three / leaflet / motion split into separate cached chunks (main JS 668 kB -> 225 kB).
- API is pinged at page load to wake a sleeping Render instance; the spinner explains the wait after 6 s.
- Removed 14 MB of unused PNGs from public/.

## Map
- MapView no longer redraws markers / resets the view on every parent render, fills its container (FindChargers),
  is isolated from page z-index, and shows a notice if tiles are blocked.

---
# Round 2: analytics, rider dashboard, email, strict passwords

## Email verification + notifications (see EMAIL_SETUP.md)
- Sign-up now asks for a 6-digit code (Backend/routes/emailOtp.js). Codes are hashed, expire in 10 min, allow 5 tries,
  have a 45 s resend gap and a per-IP limit; /auth/register requires the signed proof.
- Backend/utils/mailer.js sends through SMTP when configured, else your Formspree forms (OTP form for codes, Updates form for everything else).
  IMPORTANT: free Formspree only emails YOU. Add free SMTP (Gmail/Brevo) so USERS get mail.
- Friendly draft emails for all 12 enquiry stages, station approved/rejected, account paused/restored, statements, agreements
  (Backend/utils/emailDrafts.js). Admin sees the draft in a popup first and can edit it or skip the email (Frontend EmailComposer).
- Admin -> Email log shows every email, failures, and a "send test" button.

## Strict passwords
- 8-128 characters + one uppercase + one lowercase, enforced by the server (register, reset, change, invitation) and the browser
  (live checklist). The old browser check allowed 6 characters while the server wanted 8.

## Analytics (new endpoints /api/insights/user | manager | admin)
- Rider: energy, spend, avg Rs/kWh, trend vs previous period, fuel and CO2 saved (estimates, assumptions shown, heavy vehicles included),
  streak, charging habits by hour and weekday, favourite stations, vehicles, payments, reliability, tips.
- Station manager: revenue and earnings, utilisation, repeat drivers, rating, cash vs online, refunds, faults, busy-time heatmap,
  per-station and per-charger performance, bus/truck share. (Respects the Growth-plan rule.)
- Admin: GMV, ChargeWay revenue, active/new drivers, partner pipeline funnel, station network, demand heatmap, top stations,
  owed to/by partners, refunds to action, email failures, and "needs attention" shortcuts.
- The old rider stat cards/charts on the dashboard are replaced by the new rider dashboard.

---
# Round 3: speed, live updates, welcome screens, icons

## Live updates (no more manual refresh)
- Root cause: the rider's screen counted to 100%, but the booking stayed "Upcoming" on the server (charger still "Charging")
  until someone pressed End or a manager completed it. Now the SERVER completes a session when its booked duration has elapsed
  (invoice, cash recorded, charger freed, notification), checked every minute and on every live-update poll
  (Backend/routes/bookings.js completeFinishedSessions). Atomic, so it can never complete twice.
- The app polls a tiny /bookings/pulse (every 4 s while charging, 12-20 s otherwise, paused when the tab is hidden, instant on focus);
  dashboard, My Bookings, manager pages AND the new analytics panels refresh themselves when it changes.
- Analytics panels also refresh on tab focus and every 60 s.

## Speed
- Admin login no longer waits for analytics before showing the welcome screen.
- Station list shared 6 s cache, throttled reservation sweep, gzip compression, smaller bundles/images (earlier rounds).
- The biggest remaining delay is Render's FREE plan sleeping after ~15 min idle (30-60 s to wake). Fix for free:
  create a monitor at uptimerobot.com (or cron-job.org) that opens https://<your-app>.onrender.com/api/health every 5 minutes.

## Welcome screens + icons
- Role-themed welcome loader (Driver / Station partner / Admin) with a greeting by name, rotating status lines and a spinner wheel,
  shown at start-up and while pages load. Expanded icon set (truck, bus, fleet, route, mail, inbox, agreement, audit, ...).

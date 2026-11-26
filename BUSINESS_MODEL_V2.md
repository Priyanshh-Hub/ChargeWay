# ChargeWay business model: beta upgrade

This extends the five models (Owned, Independent, Franchise, Site Host, Managed). It does not add a sixth.
Numbers below are **proposals for you to set**. Nothing here has been validated with the market.

## 1. What changed in v10 (built)

| Area | Before | Now |
|---|---|---|
| Franchise | One generic enquiry form | Four formats (Entry, Essential, Plus, Flagship) with indicative price, bays and kW, an earnings calculator that shows its assumptions, a site form with map pin, spare load and bays, and an FAQ. Leads store the chosen format. |
| Partner visibility | One manager screen for everyone | Separate Franchisee, Site Host and Managed dashboards (v9). |
| Settlements | Manual | Scheduled per agreement cycle (v9). |
| Fleet | Retyped every time, plan only | Saved vehicles, shared power, reservations (v9). |
| Acquisition | Home, About, Partner, Contact | Public charger map, How to charge, Set up a charger (advisor), Franchise, Guides, 5 policy pages, sitemap and per-page titles. |

## 2. Who pays whom, per model

| Model | Capex by | Operator | ChargeWay earns | Partner earns |
|---|---|---|---|---|
| Owned | ChargeWay | ChargeWay | 100% of charging revenue | n/a |
| Independent | Partner | Partner | Platform fee per booking (and optional share) | Energy revenue minus fee |
| Franchise | Franchisee | ChargeWay-assisted | Revenue share (royalty) | Share, after electricity |
| Site Host | ChargeWay | ChargeWay | Majority of revenue | Share of revenue, optional minimum guarantee |
| Managed | Partner | ChargeWay | Management fee (% of revenue) | Net after fee |

All of these already flow through agreements, settlements and the partner dashboards.

## 3. Revenue streams worth adding (not built)

Each needs a decision from you before engineering.

1. **Fleet subscription.** Charge fleet operators a monthly fee per vehicle or per site for the Fleet Optimizer and reservations. Needs: plans, billing, entitlement checks.
2. **Rider membership.** A monthly fee for a discount on energy price or a waived platform fee. Needs: plan model, Razorpay subscriptions or monthly orders, price logic in `utils/pricing.js`.
3. **Station software plan (Independent).** A monthly fee for the manager dashboards, analytics and settlements for partners who run their own chargers. Needs: plan model and feature gating.
4. **Franchise onboarding fee.** One-time fee at agreement. Needs: invoice type and a line in settlements.
5. **Corporate and workplace accounts.** One invoice per company, drivers book under it. Needs: organisation model and invoicing.
6. **Peak-demand pricing.** Time-of-use pricing is built. Dynamic pricing by live occupancy would be new.

Suggested order: 1, then 3, then 2, because 1 and 3 reuse screens that already exist.

## 4. Decisions only you can make

- Real franchise formats and prices (replace the indicative ones in `Frontend/src/config/siteConfig.js`).
- Revenue-share percentages and settlement cycles per model (Admin → Platform settings).
- Minimum guarantees for site hosts, if any.
- Who bears electricity and maintenance cost under each model.
- Which of the streams in section 3 to build.

---
## 5. Add-on built (v12): service-level adjustment

Money now follows reliability. It is **off by default**: an Admin switches it on per agreement (Admin → Agreements → "Service-level adjustment").

- **Measure:** the share of faults (rider fault reports) fixed within `targetHours` (default 48). A younger still-open fault is not counted yet.
- **Partner runs the site (independent, franchise):** at or above `goodPct` (90%) the partner earns `points`% (default 2%) of energy revenue extra, taken from ChargeWay's share. Below `poorPct` (70%) they lose `points`%.
- **ChargeWay runs the site (managed, site host):** below `poorPct`, ChargeWay credits the partner `points`%. Fixing faults is ChargeWay's job, so there is no bonus for doing it.
- **Safety rails:** needs at least 3 faults, or a fault-free period with 10+ sessions, otherwise no adjustment. A reward or credit never exceeds ChargeWay's own share; a penalty never exceeds the partner's earnings.
- **Where it shows:** the statement (with the evidence: faults on time, SLA %), the Franchisee / Site Host / Managed dashboards (live, last 30 days) and the agreement list.

All numbers (48 h, 90%, 70%, 2%) are starting hypotheses to test with pilot sites, not benchmarks.
Limit: it relies on riders reporting faults. Without charger telemetry (OCPP) a fault nobody reports is invisible.

---
## 6. Add-on built (v13): fleet subscription (manual billing)

- **Plans** (`Backend/utils/fleetPlans.js`): Planner (free: 5 saved vehicles, planning only), Pro (50 vehicles, reservations), Fleet (500 vehicles, 100 reservations per plan). List prices ₹2,999 and ₹9,999 per month are **placeholders**; the price a customer pays is whatever Admin enters on activation.
- **Flow:** manager requests a plan in the Fleet Optimizer → Admin (Admin → Fleet Plans) agrees a price, takes payment outside the app, activates and records the reference → entitlements switch on. Extending an unexpired plan adds time instead of losing paid days. A request made while a paid plan is running never changes what the customer has until Admin activates it.
- **Enforced on the server:** saved-vehicle limit, and "Reserve this plan". Expiry is applied automatically; an expired plan drops to the free Planner.
- **Not built:** online payment (Razorpay) for plans, automatic renewal, invoices/GST for subscriptions, reminders before expiry. These need your decision on pricing and tax treatment first.

---
## 7. Add-on built (v14): station software plan for independent partners

- **Who pays:** only **independent** partners (they own and run their site). Franchise, managed and site-host partners get the software as part of their agreement.
- **Plans** (`Backend/utils/stationPlans.js`): Basic (free: live dashboard, bookings, faults, statements) and Growth (adds the Analytics page and priority support). The ₹999/month list price is a placeholder; Admin sets the real price on activation.
- **Beta-safe switch:** nothing is locked until you set `STATION_PLANS_ENFORCED=true` on the server. While it is off, everyone keeps full access. When on, an independent partner without an active Growth plan sees an upgrade card on Analytics (the server returns 402, so it can't be bypassed from the browser).
- **Admin:** Admin → Plans now has two tabs, Fleet plans and Station software. Same flow: request → agree price → take payment outside the app → activate with reference.
- **Not built:** Excel reports for managers (the report is Admin-only today, so Growth does not promise it), online payment, automatic renewal, invoices and GST for subscriptions, expiry reminders.
- **Before you switch enforcement on:** decide the price, tell existing independent partners, and consider a grace period.

---
## 8. Owner and manager are now separate (v15)

A station has two roles. Previously one account was both.

| | Who | Can do | Sees money |
|---|---|---|---|
| **Manager** (`managerId`) | The person running the station: the owner, the owner's hire, or someone ChargeWay appoints | Check riders in with the PIN, start and end sessions, clear faults, change charger status | Only if they are also the owner |
| **Owner** (`ownerId`) | The partner who holds the agreement | Sees earnings, statements, service level, bookings (read-only), who the manager is | Yes |

- `ownerId` empty means the manager is also the owner (an owner-operator, as before). Nothing changes for existing stations.
- Admin sets both on a station (Admin → Stations → create or edit). Agreements and settlements follow the owner.
- Dashboards: an owner gets Earnings and Operations tabs (Operations is the full check-in screen, shown when they also manage the station). An appointed manager gets the operations screen with a "you manage this on behalf of X" banner and no revenue, settlements or Analytics.
- The partnership enquiry form now asks for the owner (name, type, business name) separately from who will manage the station: the owner themselves, the owner's own manager (name, phone, email), or a ChargeWay-appointed manager where the model allows it. Site hosts and managed partners are always ChargeWay-operated.

Bug fixed in the same change: check-in looked up the 4-digit PIN across all stations, so a code that also existed at another station could reject a valid rider. It is now searched only inside the manager's own stations, PINs are unique per station while waiting, and the booking list is limited to the manager's own stations (it used to return every booking on the platform).

---
## 9. Enquiry to partner in one step (v16)

Admin → Partner Enquiries → **Convert to partner** creates the owner (and manager) as invitations and a **draft station** linked to both, from what the owner entered on the form. The station stays Offline and Pending, so nothing is bookable until Admin adds chargers and approves it. Rules: an email that already belongs to a rider or admin is refused (nothing is created); site-host and managed enquiries must be given a ChargeWay manager; an enquiry can only be converted once.

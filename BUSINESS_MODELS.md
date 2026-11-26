# ChargeWay — the five business models (as built)

Single source of truth: `Backend/utils/businessModels.js` (validation, legacy flag) and
`Frontend/src/config/businessModels.js` (labels, relationship, capabilities). Keep keys in sync.

| Key | Name | Asset owner | Operator | Brand | Pricing | Settlement | Entry |
|---|---|---|---|---|---|---|---|
| `owned` | Chargeway Owned & Operated | Chargeway | Chargeway | Chargeway | Chargeway | none (Chargeway keeps revenue) | Admin creates |
| `independent` | Independent Partner | Partner | Partner | Partner | Partner (platform rules) | revenue − commission | **Self-serve** `/register` (Partner) → Admin approves |
| `franchise` | Chargeway Franchise | Franchisee | Franchisee | Chargeway | Chargeway rules | agreed share − royalty | Enquiry → pipeline → Admin creates |
| `siteHost` | Site Host / Revenue Share | Chargeway | Chargeway | Chargeway | Chargeway | host's agreed share | Enquiry → pipeline → Admin creates |
| `managed` | Managed Charging Partner | Partner | Chargeway | Chargeway | Chargeway per contract | revenue − management fee | Enquiry → pipeline → Admin creates |

Rules the code follows
- Role, permission, ownership, operation and contract are **properties of a model**, never a sixth model.
- Components ask a **capability** (`capsFor(station).seesTechnicalControls`), not `if (type === "x")`.
- `Station.networkType` (Owned/Partner) is **derived** from `businessModel` and still drives booking/settlement.
- No commission/royalty/share % is hard-coded in the UI; the % shown is computed from the settled numbers (the station's own agreement).
- Franchise payback is an **estimate** from the real recent share and an investment the user types; always labelled as such.

## Where to see it
| What | Role → path |
|---|---|
| Five-model chooser + comparison table | Public → `/partner` |
| Pick a model from Home | Public → `/` → "Five ways to work with ChargeWay" |
| Register interest (model pre-selected) | `/partner?model=siteHost#enquire` (also franchise, managed) |
| Self-serve Independent listing | `/partner` → "List your charger" → `/register` |
| Enquiry pipeline (12 stages) + filter by model | Admin → **Partner Enquiries** |
| Reclassify / create by model | Admin → Stations (model dropdown on each station; Create Station → Business model) |
| Model identity strip, hardware gating, waterfall, franchise payback estimate | Station Manager → Dashboard |
| Rider-facing network label | Rider → Book Charger / station page ("Chargeway Owned / Partner / Franchise / Site / Managed by Chargeway") |

## Migration (automatic, idempotent)
Stations without `businessModel`: Owned → `owned`, Partner → `independent`. Admin can reclassify afterwards.
Log line: "Assigned a business model to N pre-existing station(s)."

## Coverage against the 6-phase plan
**Built:** settlements + payouts ledger, agreements UI, revenue-by-model view, enquiry→station link, pricing-control enforcement, Fleet Optimizer v2; model config + capability layer; data model + migration; Admin classification; five-model Partner page and Home block; compare table; subtle rider labels; enquiry pipeline with interest; commercial waterfall; labelled franchise payback estimate; model-aware Manager dashboard (identity strip, hardware controls hidden for Site Host / Managed); admin "needs attention" overview.

**Not built yet (your v2):**
- Separate named dashboards for Franchisee / Site Host / Managed Partner (today they use the adapted Manager dashboard).
- Any use of `seesBrandCompliance` (no brand-compliance module). (`controlsPricing` is now enforced server-side and in the UI.)
- Fee types beyond a percentage (fixed / per-kWh / hybrid). Percentage + minimum guarantee + settlement cycle are real. `electricityCostBy`, `maintenanceCostBy`, `refundResponsibility` are recorded in the agreement but NOT calculated (the UI says so).
- Manual adjustment lines on statements (e.g. a deduction or chargeback); refunds after a session is already inside a Paid statement.
- Statements are generated on demand by Admin (no scheduler); settlement cycle only sets guarantee pro-rating.
- Per-station franchise lifecycle checklist (stage is tracked on the enquiry only).
- Site-host and managed-partner modules (site performance, uptime/SLA, maintenance tickets, asset reports).
- Heavy-vehicle / fleet **categories on vehicles** and bus/truck **booking** flows (the Charger Setup Guide already sizes sites for buses/trucks; riders still book as cars). Trip planning and route reliability (Phase 3).
- Car Database API (specs) — key documented, no route uses it. Photo/3D model do not change with the chosen colour (the API takes none); the illustration does.
- Pricing/fee types beyond a percentage; site-level permission scoping for managers with many stations.
- Phases 4–6: operations NOC, energy / solar / storage, predictive maintenance, enterprise API.


---
## Update (v9)

Built since v8:
- **Franchisee / Site Host / Managed dashboards**: separate screens (`Frontend/src/components/partner/PartnerDashboards.jsx`), fed by `GET /api/partner-dashboard`, chosen automatically by the model of the manager's station.
- **Fleet vehicles** are saved per manager (`/api/fleet/vehicles`). **Reserve this plan** creates real Upcoming bookings (`POST /api/fleet/reserve`).
- **Fleet scheduling** shares leftover site power instead of making a vehicle wait, when that finishes sooner (min 3.3 kW or 20% of normal power).
- **Settlements** are generated by a scheduler (hourly check, per agreement cycle). Disable with `SETTLEMENT_SCHEDULER=off`. Manual trigger: `POST /api/settlements/run-scheduled` (Admin).

Known limits:
- A fleet charger is marked Reserved only within 15 minutes of its session; before that another rider could book it.
- Shared power is fixed for the whole session (no speed-up when others finish).
- No charger telemetry, so no uptime % is shown; dashboards use real fault records.

Before going live (Razorpay): run `node Backend/scripts/go-live-check.js keys | webhook | refund <pay_id>` against your real test account, after paying once with the test UPI id `success@razorpay`.

Fonts (v19): all free and bundled via npm (`@fontsource`), no Google Fonts requests. Site font Outfit, logo font Unbounded (`--font-logo` in `Frontend/src/index.css`), numbers JetBrains Mono, hollow outline lettering Poppins (see below). Imports are in `Frontend/src/main.jsx`.

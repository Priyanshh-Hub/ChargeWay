# Workforce, attendance and salary: design (NOT built yet)

**Today the app has none of this**: no employees, shifts, attendance, biometric input or payroll. The only staff concept is a user with the "Station Manager" role. This document is the proposed design so the numbers and the hardware integration are decided before any code is written.

## 1. Whose staff are they? (follows the business model)
| Model | Who employs station staff | Chargeway payroll? | What Chargeway needs |
|---|---|---|---|
| Owned & Operated | Chargeway | **Yes** | Roster, attendance, salary, staff cost per station |
| Managed Charging Partner | Chargeway (it operates the assets) | **Yes** | Same, plus staff cost vs the management fee earned |
| Site Host / Revenue Share | Chargeway (it operates the chargers) | **Yes** | Same, plus staff cost vs the host's share |
| Franchise | The franchisee | **No** | Optional: attendance *visibility* for brand-standard audits |
| Independent Partner | The partner | **No** | Nothing (their business) |

So the workforce module is scoped to **Chargeway-operated stations (owned, managed, site host)**. Franchise/independent partners run their own payroll.

## 2. Data model
- **Employee**: code, name, phone, role (attendant / technician / supervisor), employment type (full-time, part-time, contract), joining date, status, assigned stations, `biometricId` (the user number on the device), pay structure, linked login (if they verify PINs).
- **Shift / roster**: employee, station, date, start, end. Weekly-off pattern and a holiday calendar.
- **AttendanceEvent (raw, immutable)**: employee, station, device, timestamp, IN/OUT, source (BIOMETRIC / MANUAL / APP), `deviceEventId`. Never edited; corrections are separate, audited adjustment records.
- **AttendanceDay (derived)**: first in, last out, hours, status (Present / Half-day / Absent / Leave / Holiday / Weekly off), late minutes, overtime minutes, exceptions (missing punch).
- **PayrollRun (per employee per month)**: paid days, earnings lines, deduction lines, net, status **Draft → Approved → Paid (with bank reference)**, same lifecycle and audit trail as settlement statements.
- Station P&L: staff cost per station per month feeds a station margin view: `revenue kept − energy − staff − maintenance`.

## 3. Biometric integration (later, kept separate from the calculations)
- Devices (fingerprint / face) **push punch events** to one authenticated endpoint, `POST /api/attendance/events`: per-device key + HMAC signature, **idempotent on (deviceId, deviceEventId)** so a retry never double-counts, server-side timestamp sanity checks, and batched upload for devices that buffer offline.
- A device adapter layer normalises vendor formats (many Indian devices speak the ZKTeco/eSSL "push" protocol; others expose an HTTP API or an SDK to pull logs). The adapter is the only vendor-specific code; the calculation engine only ever sees normalised events.
- **Privacy:** biometric templates (fingerprints/face data) stay on the device. We store only punch events (who, when, which device), never templates. Under India's DPDP Act 2023 this still needs employee notice/consent and a retention policy.
- **Integrity:** the device clock must be synced; flag impossible sequences (two INs in a row, punches at two distant stations); manual punches require a reason and are marked as such. Buddy-punching is a hardware/process problem (face or fingerprint helps; a supervisor spot-check helps more).
- Until hardware exists, the same events can come from a manual entry screen (marked MANUAL) or a station-tablet check-in, so the logic is testable now.

## 4. Attendance rules (a policy object, never hard-coded)
Configurable per company/station: grace minutes, minimum hours for Present vs Half-day, how many late marks equal a half-day, overtime threshold and multiplier, weekly-off days, paid-leave balance rules, month-day basis (calendar days vs a fixed 26/30).

## 5. Salary calculation (worked example)
Monthly salary ₹18,000; 30-day month; 4 weekly offs; 1 public holiday. Present 23 days, 1 half-day, 1 absent; 4 overtime hours at 2×.
- Per-day rate = 18,000 / 30 = ₹600
- Paid days = present 23 + half-day 0.5 + weekly offs 4 + holiday 1 = **28.5**
- Base earnings = 28.5 × 600 = **₹17,100**
- Overtime = 4 h × (600 / 8 h) × 2 = **₹600**
- **Gross before statutory deductions = ₹17,700**
Daily-wage staff: days × rate. Hourly: hours × rate.

## 6. What the software must NOT pretend to know
PF, ESI, professional tax, TDS, bonus, gratuity and minimum-wage rules vary by state, wage level and establishment size, and change. The module should compute **attendance-based gross pay** and let deductions be configurable lines (fixed or %), then **export to your accountant / payroll provider**. Have a payroll professional confirm the statutory setup before real salaries are paid from it.

## 7. Decisions needed before building
1. Which stations/roles are in scope first (Owned only, or Managed and Site Host too)?
2. Pay types you actually use: monthly, daily wage, hourly, contract?
3. Your rules: grace period, half-day hours, late-mark rule, overtime multiplier, weekly off pattern.
4. Month basis: calendar days or fixed 26/30?
5. Which biometric device make/model you plan to buy (decides the adapter), and how many per station.
6. Who approves payroll, and do salaries get paid from the app (bank API) or just exported?
7. Do franchisees want optional attendance visibility for brand audits?

## 8. Suggested build order
1. Employee + roster + holiday calendar, manual attendance entry, and the attendance-derivation engine with tests.
2. Payroll runs (Draft → Approved → Paid), exports, and station staff-cost on the margin view.
3. Device ingestion endpoint + first vendor adapter, then pilot at one station.

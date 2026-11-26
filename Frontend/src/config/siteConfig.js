// ─────────────────────────────────────────────────────────────────────────
// ChargeWay public-site content, in ONE file. Everything marked TODO is a
// placeholder that only you can fill in (legal details, phone, prices).
// Nothing in here is a measured statistic; the beta site makes no claims
// about network size, uptime or earnings that the platform can't back up.
// ─────────────────────────────────────────────────────────────────────────

export const COMPANY = {
  brand: "ChargeWay",
  legalName: "",              // TODO: registered company name, e.g. "ChargeWay Mobility Pvt. Ltd."
  address: "",                // TODO: registered office address
  gstin: "",                  // TODO: GSTIN (needed on invoices and for Razorpay activation)
  supportEmail: "hello@chargeway.app",
  supportPhone: "",           // TODO: e.g. "+91 98XXXXXXXX". The phone line is hidden until you set it.
  supportHours: "",           // TODO: e.g. "24/7" or "9 am to 9 pm, Mon to Sun"
  grievanceOfficer: "",       // TODO: name + email (required for Indian consumer platforms)
  lastUpdated: "14 October 2026",
};

// Franchise formats. Prices are INDICATIVE beta numbers, to be replaced by
// your real quotes. The page labels them as indicative and "before GST".
export const FRANCHISE_FORMATS = [
  { key: "entry",      name: "Entry",      capexLakh: 8,  bays: 2, kwTotal: 44,  fit: "Neighbourhood retail, gyms, small parking lots",
    includes: ["1 × 22 kW AC dual-gun charger", "Bay marking and signage", "Commissioning and testing"] },
  { key: "essential",  name: "Essential",  capexLakh: 15, bays: 3, kwTotal: 90,  popular: true, fit: "Highway food courts, fuel pumps, dhabas",
    includes: ["1 × 60 kW DC dual-gun charger", "1 × 22 kW AC charger", "Canopy and bay lighting", "CCTV and network equipment"] },
  { key: "plus",       name: "Plus",       capexLakh: 25, bays: 5, kwTotal: 150, fit: "City centres, mall parking, logistics yards",
    includes: ["2 × 60 kW DC dual-gun chargers", "2 × 22 kW AC chargers", "Canopy, lighting and CCTV", "Load-management panel"] },
  { key: "flagship",   name: "Flagship",   capexLakh: 50, bays: 8, kwTotal: 300, fit: "Premium hubs that need capacity and visibility",
    includes: ["1 × 180 kW DC ultra-fast charger", "2 × 60 kW DC dual-gun chargers", "Full branded canopy", "Load management and monitoring"] },
];

export const CHARGER_TYPES = [
  { n: "Charging socket", kw: "3.3 kW",      who: "2W · 3W · 4W",     conn: "Domestic 5/15 A", best: "Overnight, at home or work" },
  { n: "AC charger",      kw: "7.4 – 22 kW", who: "Car · light commercial", conn: "Type 2",    best: "A few hours: malls, offices, hotels" },
  { n: "DC fast",         kw: "30 – 180 kW", who: "Car · LCV · bus",  conn: "CCS2",            best: "Quick top-ups on highways and hubs" },
];

export const FRANCHISE_FAQ = [
  ["When do I start earning?", "Revenue share starts once your station is live and approved. Usage usually builds over several months, so treat the calculator as a guide and expect a ramp-up. Your site-specific numbers come after the survey."],
  ["Will my site qualify?", "We check this with a site survey. The main factors are road access, nearby traffic, a commercial zone and available electrical load. Register interest and we will tell you what we need."],
  ["What if a charger breaks down?", "Under the franchise and managed models Chargeway handles repairs. Riders can report a fault in one tap, you see open faults on your dashboard, and the time-to-fix is recorded."],
  ["What does the investment cover?", "The formats list the equipment and installation included. Site-specific work such as load enhancement, a transformer, cabling to the charger, flooring, the EV meter and deposits is quoted separately after the survey."],
  ["Are there government subsidies?", "Central and state schemes for EV charging exist. Eligibility depends on your entity, location and current policy, and approval is up to the authority. We can point you to what may apply, but we cannot promise a subsidy."],
  ["Do I have to run the station?", "No. In the franchise and managed models Chargeway operates it. You get performance reporting and settlement statements on a schedule set in your agreement."],
  ["How does Chargeway get paid?", "Through a revenue share written into your agreement. Riders pay online or in cash at the station, and statements show energy revenue, Chargeway's share and what is owed to you."],
  ["Does ChargeWay make the chargers?", "No. ChargeWay is the network and software. Where equipment is needed it would come through OEM partners, installed by certified technicians."],
];

export const RIDER_FAQ = [
  ["Do I need an account to find a charger?", "No. The charger map is open to everyone. You need a free account to book and pay."],
  ["How do I pay?", "By UPI online when you book, or by cash at the station where the station allows it."],
  ["What happens if I don't show up?", "A booking you paid for by UPI and did not use is refunded in full. A held slot is released after a grace period so someone else can charge."],
  ["Can I cancel?", "Yes, before charging starts. If you end a session early you pay only for the energy used and the difference is refunded."],
  ["What is the check-in PIN?", "A short code shown in your booking. Show it to station staff and your session starts then, not at the time you booked."],
  ["Which connector do I need?", "Most Indian cars use CCS2 for DC fast charging and Type 2 for AC. Two- and three-wheelers often use a domestic socket. Each station page lists its connectors, so check before you go."],
  ["What if a charger is broken?", "Use Report a fault on the station page. The manager is notified, and open faults lower the station's reliability score until fixed."],
];

export const POSTS = [
  { slug: "ac-vs-dc-charging", title: "AC or DC charging: which one do you actually need?", date: "2026-10-12", read: "4 min",
    summary: "A plain guide to charger types, connectors and how long each realistically takes.",
    body: [
      ["h", "The short version"],
      ["p", "AC chargers feed your car's onboard charger, which then fills the battery. They are slower and cheaper to install, which makes them a good fit when the car will sit for hours. DC fast chargers convert power themselves and push it straight to the battery, so they suit quick top-ups on a journey."],
      ["h", "Matching charger to situation"],
      ["ul", ["At home or at work overnight: a socket or a 7.4 kW AC charger is enough.", "At a mall or hotel for two to four hours: 11 to 22 kW AC works well.", "On a highway with a deadline: choose DC fast, as high as your car can accept."]],
      ["h", "Your car decides the speed"],
      ["p", "A 180 kW charger will not charge a car at 180 kW if the car's limit is 50 kW. The car sets the ceiling, and charging also slows as the battery fills. That is why a station page should show both the charger's power and what your vehicle can take."],
    ]},
  { slug: "first-charge-checklist", title: "Your first public charge: a five-point checklist", date: "2026-10-09", read: "3 min",
    summary: "What to check before you leave so the first session is easy.",
    body: [
      ["p", "Public charging is simple once you have done it once. Run through this before your first trip."],
      ["ul", ["Check the connector on the station page matches your car (CCS2, Type 2 or a socket).", "Check the charger's status: available, reserved or charging.", "Book a slot if you can, so a bay is held for you.", "Keep your check-in PIN handy and show it to the staff.", "Note your vehicle's maximum charging speed so you can judge the time."]],
      ["p", "If something is wrong at the station, report the fault from the station page. It helps the next driver and the manager."],
    ]},
  { slug: "host-a-charger", title: "Should you host a charger on your site?", date: "2026-10-05", read: "5 min",
    summary: "Five questions to answer before you talk to anyone about installing chargers.",
    body: [
      ["p", "Hosting a charger can bring footfall and revenue, but it works best where cars already stay for a while. Before you apply, answer these."],
      ["ul", ["How long do vehicles stay? Longer stays suit slower, cheaper chargers.", "How much electrical load is spare? Fast chargers need a lot.", "Is the spot visible and easy to reach from the road?", "Who will look after it? Under managed and franchise models, we do.", "Do you want to own the equipment, or just host it?"]],
      ["p", "Your answers point to a model: host the site only, own it and let us manage it, or run it as a franchise. The Set up a charger page walks you through each."],
    ]},
  { slug: "how-fleet-charging-works", title: "Charging a fleet without blowing the power limit", date: "2026-10-01", read: "4 min",
    summary: "Why a depot cannot charge every vehicle at full power at once, and what to do instead.",
    body: [
      ["p", "A depot has a fixed electrical supply. If ten vehicles plug in at once and each wants full power, the total can pass what the site can deliver. The fix is scheduling: decide who charges when, and how fast."],
      ["ul", ["Vehicles that leave soonest get priority.", "When the site is near its limit, vehicles can share the remaining power instead of waiting.", "Reservations make the plan real, so each driver knows their slot and PIN."]],
      ["p", "ChargeWay's Fleet Optimizer does this for station managers, and can turn the plan into reservations in one click."],
    ]},
];

export const LEGAL_LINKS = [
  ["Privacy policy", "/privacy"], ["Terms of use", "/terms"], ["Cancellation and refunds", "/refund-policy"],
  ["Payment terms", "/payment-terms"], ["Partner settlements", "/settlement-policy"],
];

// Mirrors Backend/utils/fleetPlans.js and stationPlans.js. Prices are INDICATIVE; the real price is agreed on activation.
export const FLEET_PLANS = [
  { key: "free",  label: "Planner", price: 0,    lines: ["Plan charging for up to 5 vehicles", "Shared-power scheduling", "Export the plan as CSV", "No reservations"] },
  { key: "pro",   label: "Pro",     price: 2999, popular: true, lines: ["Up to 50 saved vehicles", "Turn a plan into real reservations", "Check-in PIN for every driver", "Upcoming reservations table"] },
  { key: "fleet", label: "Fleet",   price: 9999, lines: ["Up to 500 saved vehicles", "Up to 100 reservations per plan", "Everything in Pro", "Priority support"] },
];
export const STATION_PLANS = [
  { key: "basic",  label: "Basic",  price: 0,   lines: ["Live dashboard and charger status", "Bookings and PIN check-in", "Fault reports and fixes", "Settlement statements"] },
  { key: "growth", label: "Growth", price: 999, popular: true, lines: ["Everything in Basic", "Analytics page", "Priority support"] },
];

// ─────────────────────────────────────────────────────────────────────────
// Partner logos shown on the home page.
// These are INVENTED companies with invented marks (see components/marketing/PartnerLogos.jsx).
// They are placeholders so the layout can be judged, NOT real partnerships.
// When you have real partners: replace the entries, drop in their logo files, and set
// PARTNERS_ARE_PLACEHOLDER to false (that hides the "illustrative" notice).
// Never show a real company's logo here without their written permission.
// ─────────────────────────────────────────────────────────────────────────
export const PARTNERS_ARE_PLACEHOLDER = true;
export const PARTNERS = [
  { key: "voltarex", name: "Voltarex",     role: "Charger hardware" },
  { key: "kalindi",  name: "Kalindi Bank", role: "Station financing" },
  { key: "orrin",    name: "Orrin Fleet",  role: "Fleet operator" },
  { key: "sunvale",  name: "Sunvale Malls",role: "Retail host site" },
  { key: "hexlane",  name: "Hexlane Grid", role: "Power utility" },
  { key: "paylume",  name: "Paylume",      role: "Payments" },
];

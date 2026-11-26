// Charger setup guide — a RULE-BASED starting point, not an engineering design.
// It turns four plain answers (what the site is used for, who will charge,
// how many bays, how much electrical capacity) into a suggested charger mix.
// Every number it returns is a suggestion with its reasoning shown; a
// qualified electrician must confirm load, earthing and approvals before
// anything is bought or installed.

export const SITE_USES = {
  highway:  { label: "Highway / quick stop",         dwellMin: 25,  note: "Drivers want to leave fast." },
  retail:   { label: "Mall, restaurant, retail",     dwellMin: 90,  note: "Drivers stay 1–3 hours." },
  office:   { label: "Office / workplace",           dwellMin: 480, note: "Cars sit all day." },
  home:     { label: "Residential / overnight",      dwellMin: 600, note: "Cars sit overnight." },
  depot:    { label: "Fleet depot",                  dwellMin: 360, note: "Vehicles return on a schedule." },
};

export const VEHICLE_CLASSES = {
  twoThree: { label: "Two / three wheelers", heavy: false },
  cars:     { label: "Cars / SUVs",          heavy: false },
  vans:     { label: "Vans / light commercial", heavy: false },
  heavy:    { label: "Buses / trucks",       heavy: true  },
};

// Power per gun the site's dwell time justifies (kW), before the capacity check.
function targetPower(use, classes) {
  const heavy = classes.includes("heavy");
  const onlySmall = classes.every(c => c === "twoThree");
  if (heavy) return use === "depot" ? 120 : 240;       // heavy vehicles need high power to turn around
  if (onlySmall) return use === "highway" ? 15 : 3.3;
  switch (use) {
    case "highway": return 120;
    case "retail":  return 30;
    case "office":  return 7.4;
    case "home":    return 7.4;
    case "depot":   return classes.includes("vans") ? 30 : 22;
    default:        return 30;
  }
}

const typeFor = (kw) => (kw >= 100 ? "DC Ultra-Fast" : kw >= 25 ? "DC Fast" : kw >= 11 ? "AC Level 2" : "AC Slow");
const connectorFor = (kw, classes) => (classes.includes("heavy") ? "CCS2 (confirm with the bus/truck maker)" : kw >= 25 ? "CCS2" : classes.every(c => c === "twoThree") ? "Check the vehicle's own connector" : "Type 2");

export function recommendSetup({ use, classes, bays, capacityKw }) {
  const warnings = [];
  const bayAsked = Math.floor(Number(bays) || 0);
  const bayN = Math.max(1, Math.min(60, bayAsked));
  if (bayAsked > 60) warnings.push("This guide plans up to 60 bays. For a bigger site, plan it in phases or in sections.");
  const capacity = Number(capacityKw);
  if (!(classes?.length)) return { error: "Choose at least one kind of vehicle." };
  if (!SITE_USES[use]) return { error: "Choose how the site will be used." };

  if (!(capacity > 0)) warnings.push("You didn't enter your electrical capacity, so this ignores supply limits. Check the connection size before ordering anything.");
  let perGun = targetPower(use, classes);
  // Never promise more than the electrical supply can carry: all chargers at
  // full tilt at once is the worst case, so size against ~85% of capacity.
  const usable = capacity > 0 ? capacity * 0.85 : Infinity;
  const gunsWanted = bayN;
  let capped = false;
  if (perGun * gunsWanted > usable) {
    // First choice: fewer simultaneous high-power guns is NOT assumed; we lower per-gun power to fit.
    const fit = usable / gunsWanted;
    if (fit < 3.3) {
      warnings.push(`${capacity} kW cannot comfortably power ${bayN} bay(s) even at the slowest charging speed. Reduce the bays or ask your utility about a bigger connection.`);
      perGun = 3.3; capped = true;
    } else {
      const options = [240, 150, 120, 60, 30, 22, 11, 7.4, 3.3];
      const lowered = options.find(o => o <= fit) || 3.3;
      if (lowered < perGun) { capped = true; warnings.push(`Your electrical capacity limits each bay to about ${lowered} kW, below the ${perGun} kW this kind of site would ideally use.`); }
      perGun = lowered;
    }
  }
  // Buses and trucks cannot be served by small chargers. If the supply can't
  // deliver a usable power per bay, say what would be needed instead of
  // suggesting something that won't work.
  const HEAVY_MIN_KW = 60;
  if (classes.includes("heavy") && perGun < HEAVY_MIN_KW) {
    const needKw = Math.ceil((HEAVY_MIN_KW * bayN) / 0.85 / 10) * 10;
    return { error: `Not enough electrical capacity for ${bayN} bus/truck bay(s). They need at least ~${HEAVY_MIN_KW} kW each, so roughly ${needKw} kW of supply. Reduce the bays or ask your utility about a larger connection.` };
  }
  const type = typeFor(perGun);
  const guns = bayN >= 2 && perGun <= 150 ? 2 : 1;         // two-gun chargers are common up to ~150 kW; very high power is usually one gun
  const chargers = Math.ceil(bayN / guns);
  const connected = Math.round(chargers * perGun * 10) / 10;   // each charger rated for one gun at full power
  const peakIfAllGunsBusy = Math.round(perGun * bayN * 10) / 10;

  const sessionMin = (kwhNeeded) => Math.round((kwhNeeded / perGun) * 60);
  const heavy = classes.includes("heavy");
  const exampleKwh = heavy ? 200 : classes.includes("vans") ? 30 : classes.includes("cars") ? 25 : 2;
  const dwell = SITE_USES[use].dwellMin;
  const fitsDwell = sessionMin(exampleKwh) <= dwell;
  if (!fitsDwell) warnings.push(`A typical top-up (~${exampleKwh} kWh) would take about ${sessionMin(exampleKwh)} min at ${perGun} kW, longer than the ~${dwell} min people usually stay here.`);
  if (heavy) warnings.push("Buses and trucks usually need a dedicated high-power connection, space to manoeuvre and an approved connector. Treat this as a first sketch for a site evaluation.");
  if (guns === 2) warnings.push("If a charger's two guns share its power, two vehicles on one charger each get less than the rated power. Ask the charger maker.");

  return {
    row: { type, power: String(perGun), count: String(chargers), guns: String(guns) },
    summary: { type, perGun, chargers, guns, bookableGuns: chargers * guns, connectorHint: connectorFor(perGun, classes), connectedKw: connected, worstCaseKw: peakIfAllGunsBusy, capped },
    reasoning: [
      `${SITE_USES[use].label}: ${SITE_USES[use].note}`,
      `Suggested ${perGun} kW per gun (${type}).`,
      `${bayN} bay(s) → ${chargers} charger(s) × ${guns} gun(s).`,
    ],
    warnings,
  };
}

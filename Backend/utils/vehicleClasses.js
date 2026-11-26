// Vehicle classes — the ONE place that says what ChargeWay serves.
//
// ChargeWay started as a car network. It now serves four classes of vehicle:
//
//   car    Cars and SUVs (also covers 2/3-wheelers' typical home use, not modelled yet)
//   van    Vans and light commercial vehicles (e.g. last-mile delivery)
//   bus    City, intercity and staff buses
//   truck  Light, medium and heavy trucks
//
// "Heavy" (bus, truck) differs from the others in ways that change the
// product, not just a label:
//   - energy per session is 10x bigger, so the booking cap, the duration
//     maths and the bill are different;
//   - they need a HEAVY BAY (power >= HEAVY_MIN_KW, a drive-through or long
//     bay, height clearance), so a charger declares which classes it serves;
//   - cars are NOT allowed to book heavy bays (an idling car must never block
//     a bus that has a timetable to keep).
//
// Mirrored by Frontend/src/config/vehicleClasses.js — keep the keys, the
// thresholds and the rules in sync.

const CLASS_KEYS = ["car", "van", "bus", "truck"];

const CLASSES = {
  car:   { label: "Car / SUV",             heavy: false, maxSessionKwh: 200, defaultConnector: "CCS2" },
  van:   { label: "Van / light commercial", heavy: false, maxSessionKwh: 200, defaultConnector: "CCS2" },
  bus:   { label: "Bus",                    heavy: true,  maxSessionKwh: 700, defaultConnector: "CCS2" },
  truck: { label: "Truck",                  heavy: true,  maxSessionKwh: 900, defaultConnector: "CCS2" },
};

// A charger below this power cannot turn a bus or truck around in a useful
// time, so it is not allowed to declare itself heavy-capable. Same number the
// site setup guide uses (Frontend/src/utils/setupGuide.js HEAVY_MIN_KW).
const HEAVY_MIN_KW = 60;

// Chargers saved before vehicle classes existed serve cars and vans, nothing heavier.
const LEGACY_CLASSES = ["car", "van"];

const CONNECTORS = ["CCS2", "Type2", "CHAdeMO", "GB/T", "MCS"];

const isClass = (k) => CLASS_KEYS.includes(k);
const isHeavy = (k) => !!CLASSES[k]?.heavy;
const heavyClasses = () => CLASS_KEYS.filter(isHeavy);

// What a single gun (an entry in station.chargers[]) can serve.
function classesOfCharger(charger) {
  const c = charger?.toObject ? charger.toObject() : charger;
  const declared = Array.isArray(c?.vehicleClasses) ? c.vehicleClasses.filter(isClass) : [];
  if (declared.length) return declared;
  return c?.bayType === "heavy" ? heavyClasses() : LEGACY_CLASSES;
}

const isHeavyBay = (charger) => classesOfCharger(charger).some(isHeavy);

// Can this vehicle class use this gun? The one rule every screen and the
// booking route share. Returns { ok, reason }.
function canCharge(charger, vehicleClass) {
  const cls = isClass(vehicleClass) ? vehicleClass : "car";
  const served = classesOfCharger(charger);
  if (served.includes(cls)) return { ok: true };
  if (isHeavy(cls)) {
    return { ok: false, reason: `This gun isn't set up for ${CLASSES[cls].label.toLowerCase()}s. Pick a heavy-vehicle bay (look for the bus/truck badge).` };
  }
  return { ok: false, reason: `This is a heavy-vehicle bay, reserved for buses and trucks so they can keep to their schedule. Please pick a car bay.` };
}

// Validates a charger spec's vehicle-class declaration and returns the
// normalised fields to store on every gun, or { error }.
function normaliseClassSpec(spec) {
  const raw = Array.isArray(spec?.vehicleClasses) ? spec.vehicleClasses : null;
  const wantsHeavyBay = spec?.bayType === "heavy";
  let classes = raw ? [...new Set(raw.map(String).filter(isClass))] : [];
  if (raw && raw.length && classes.length === 0) return { error: `Vehicle classes must be from: ${CLASS_KEYS.join(", ")}.` };
  if (!classes.length && wantsHeavyBay) classes = heavyClasses();
  if (!classes.length) return { vehicleClasses: undefined, bayType: "standard" };   // legacy-compatible default
  const heavy = classes.some(isHeavy);
  const power = Number(spec?.power);
  if (heavy && !(power >= HEAVY_MIN_KW)) {
    return { error: `A bus/truck bay needs at least ${HEAVY_MIN_KW} kW per gun. Lower-power chargers can serve cars and vans.` };
  }
  return { vehicleClasses: classes, bayType: heavy ? "heavy" : "standard" };
}

// The rider's vehicle class, derived on the SERVER from the saved vehicle (matched
// by registration number), never from what the request claims — otherwise anyone
// could say "bus" to reach a heavy bay or "car" to dodge a heavy-vehicle cap.
// A registration number that is not saved on the account is treated as a car, so a
// bus or truck has to be added to the account (with its real specs) before it can
// book a heavy bay.
function vehicleClassFor(user, vehicleNumber) {
  const num = String(vehicleNumber || "").replace(/\s/g, "").toUpperCase();
  const saved = (user?.cars || []).find(c => String(c.vehicleNumber || "").replace(/\s/g, "").toUpperCase() === num);
  return saved && isClass(saved.category) ? saved.category : "car";
}

const maxSessionKwh = (cls) => (CLASSES[isClass(cls) ? cls : "car"].maxSessionKwh);

// A station's vehicle support, for badges and filters.
function stationSupport(station) {
  const chargers = station?.chargers || [];
  const classes = new Set();
  let heavyGuns = 0, heavyAvailable = 0, heavyMaxKw = 0;
  for (const g of chargers) {
    const served = classesOfCharger(g);
    served.forEach(k => classes.add(k));
    if (served.some(isHeavy)) {
      heavyGuns += 1;
      if (g.status === "Available") heavyAvailable += 1;
      heavyMaxKw = Math.max(heavyMaxKw, g.power || 0);
    }
  }
  return {
    classes: CLASS_KEYS.filter(k => classes.has(k)),
    heavyGuns, heavyAvailable, heavyMaxKw,
    heavyReady: heavyGuns > 0,
  };
}

// Station-level heavy-vehicle access details a driver needs before arriving.
function sanitiseHeavyAccess(input) {
  if (!input || typeof input !== "object") return undefined;
  const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  return {
    driveThrough: !!input.driveThrough,
    overnightParking: !!input.overnightParking,
    bayLengthM: num(input.bayLengthM, 3, 40),
    maxHeightM: num(input.maxHeightM, 1.5, 8),
  };
}

module.exports = {
  CLASS_KEYS, CLASSES, HEAVY_MIN_KW, LEGACY_CLASSES, CONNECTORS,
  isClass, isHeavy, heavyClasses, classesOfCharger, isHeavyBay, canCharge,
  normaliseClassSpec, vehicleClassFor, maxSessionKwh, stationSupport, sanitiseHeavyAccess,
};

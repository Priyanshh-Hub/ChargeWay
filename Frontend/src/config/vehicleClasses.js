// Vehicle classes on the frontend — mirrors Backend/utils/vehicleClasses.js.
// Keep the keys, HEAVY_MIN_KW and the bay rules in sync with the backend.
//
// Everything that has to answer "can this vehicle charge on that gun?" calls canCharge() here,
// so the station page, the booking flow, the trip planner and the server never disagree.

export const CLASS_KEYS = ["car", "van", "bus", "truck"];
export const HEAVY_MIN_KW = 60;
export const LEGACY_CLASSES = ["car", "van"];
export const CONNECTORS = ["CCS2", "Type2", "CHAdeMO", "GB/T", "MCS"];

export const VEHICLE_CLASSES = {
  car:   { key: "car",   label: "Car / SUV",              plural: "Cars",   heavy: false, icon: "car",   color: "#1FE08F", maxSessionKwh: 200, tagline: "Everyday EVs, from hatchbacks to SUVs." },
  van:   { key: "van",   label: "Van / light commercial", plural: "Vans",   heavy: false, icon: "van",   color: "#12B6E8", maxSessionKwh: 200, tagline: "Last-mile delivery and light cargo." },
  bus:   { key: "bus",   label: "Bus",                    plural: "Buses",  heavy: true,  icon: "bus",   color: "#F5B83D", maxSessionKwh: 700, tagline: "City, intercity and staff buses." },
  truck: { key: "truck", label: "Truck",                  plural: "Trucks", heavy: true,  icon: "truck", color: "#A78BFA", maxSessionKwh: 900, tagline: "Light, medium and heavy freight." },
};

export const isClass = (k) => CLASS_KEYS.includes(k);
export const isHeavy = (k) => !!VEHICLE_CLASSES[k]?.heavy;
export const classOf = (vehicle) => (isClass(vehicle?.category) ? vehicle.category : "car");
export const classInfo = (k) => VEHICLE_CLASSES[isClass(k) ? k : "car"];

// What a single gun serves. Guns saved before heavy support (no declaration) serve cars + vans.
export const classesOfCharger = (c) => {
  const declared = Array.isArray(c?.vehicleClasses) ? c.vehicleClasses.filter(isClass) : [];
  if (declared.length) return declared;
  return c?.bayType === "heavy" ? ["bus", "truck"] : LEGACY_CLASSES;
};
export const isHeavyBay = (c) => classesOfCharger(c).some(isHeavy);

export const canCharge = (charger, cls) => {
  const k = isClass(cls) ? cls : "car";
  if (classesOfCharger(charger).includes(k)) return { ok: true };
  if (isHeavy(k)) return { ok: false, reason: `This gun isn't set up for ${VEHICLE_CLASSES[k].plural.toLowerCase()}. Pick a gun with the bus/truck badge.` };
  return { ok: false, reason: "This is a heavy-vehicle bay, reserved for buses and trucks so they can keep to their schedule." };
};

// Station summary for badges and filters (the API also sends this as station.support).
export const supportOf = (station) => {
  if (station?.support) return station.support;
  const classes = new Set(); let heavyGuns = 0, heavyAvailable = 0, heavyMaxKw = 0;
  (station?.chargers || []).forEach(g => {
    const served = classesOfCharger(g);
    served.forEach(k => classes.add(k));
    if (served.some(isHeavy)) { heavyGuns++; if (g.status === "Available") heavyAvailable++; heavyMaxKw = Math.max(heavyMaxKw, g.power || 0); }
  });
  return { classes: CLASS_KEYS.filter(k => classes.has(k)), heavyGuns, heavyAvailable, heavyMaxKw, heavyReady: heavyGuns > 0 };
};
export const supportsClass = (station, cls) => supportOf(station).classes.includes(cls);

// Real charge speed is the SLOWER of the gun and what the vehicle accepts.
export const effectiveKw = (charger, vehicle) => {
  const gun = Number(charger?.power) || 50;
  const car = Number(vehicle?.maxChargeKw);
  return car > 0 ? Math.min(gun, car) : gun;
};
export const minutesFor = (kwh, kw) => Math.max(1, Math.ceil((kwh / Math.max(1, kw)) * 60));
export const fmtDuration = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`);

// The rate a vehicle pays at a station before peak/discount rules.
export const baseRateFor = (station, cls) => (isHeavy(cls) && station?.price_per_kwh_heavy > 0 ? station.price_per_kwh_heavy : station?.price_per_kwh);

// Remember what the visitor said they drive, from the landing page onward: sign-up, vehicle setup,
// station search and the trip planner all start from it, so the journey feels like one product.
const KEY = "cw_vehicle_interest";
export const rememberInterest = (cls) => { try { if (isClass(cls)) localStorage.setItem(KEY, cls); } catch { /* storage may be blocked */ } };
export const recallInterest = () => { try { const v = localStorage.getItem(KEY); return isClass(v) ? v : null; } catch { return null; } };

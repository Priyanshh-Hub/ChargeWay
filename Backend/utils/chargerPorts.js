// Charger "ports" (guns).
//
// A physical charger commonly has TWO charging guns and a rider books ONE
// gun. Each gun is stored as its own entry in station.chargers[] ("a port"),
// tagged with the physical charger it belongs to:
//
//   { id: 7, unit: 4, gun: "B", gunsInUnit: 2, type: "DC Fast", power: 50,
//     connectorType: "CCS2", status: "Available" }
//
// Keeping one array element per gun means every existing rule (atomic claim,
// 15-minute expiry, PIN check-in, completion, waitlist, reliability) keeps
// working per gun with no rewrite: `id` is still the unique bookable thing.
const { normaliseClassSpec } = require("./vehicleClasses");
const GUN_LETTERS = ["A", "B"];
const MAX_GUNS = 2;
// Chargers that existed before guns were modelled are treated as two-gun
// units (per the operator: every charger currently has two guns). Managers
// can correct a unit to one gun from the dashboard.
const LEGACY_GUNS_PER_CHARGER = 2;

const defaultConnector = (type = "") => (/ac/i.test(type) && !/dc/i.test(type) ? "Type2" : "CCS2");

const clampGuns = (n, fallback = LEGACY_GUNS_PER_CHARGER) => {
  const v = parseInt(n);
  return Number.isFinite(v) ? Math.min(MAX_GUNS, Math.max(1, v)) : fallback;
};

const nextPortId = (chargers) => chargers.reduce((m, c) => Math.max(m, c.id || 0), 0) + 1;
const nextUnitNo = (chargers) => chargers.reduce((m, c) => Math.max(m, c.unit || c.id || 0), 0) + 1;

function validateSpec(spec) {
  const type = String(spec?.type || "").trim();
  const power = Number(spec?.power);
  if (!type) return "Charger type is required.";
  if (!Number.isFinite(power) || power <= 0 || power > 1000) return "Power must be a realistic kW value between 0 and 1000.";
  return null;
}

// specs: [{ type, power, count (physical chargers), gunsPerCharger (1|2), connectorType? }]
// existing: the station's current chargers (so ids / unit numbers continue).
// Returns { ports } or { error }.
function buildPorts(specs, existing = []) {
  const ports = [];
  let id = nextPortId(existing);
  let unit = nextUnitNo(existing);
  for (const spec of specs || []) {
    const err = validateSpec(spec);
    if (err) return { error: err };
    const count = Math.min(20, Math.max(1, parseInt(spec.count ?? spec.quantity) || 1));
    const guns = clampGuns(spec.gunsPerCharger);
    const type = String(spec.type).trim();
    const power = Number(spec.power);
    const connectorType = spec.connectorType ? String(spec.connectorType).trim() : defaultConnector(type);
    const cls = normaliseClassSpec(spec);                 // bus/truck bays need >= 60 kW
    if (cls.error) return { error: cls.error };
    for (let u = 0; u < count; u++, unit++) {
      for (let g = 0; g < guns; g++) {
        ports.push({ id: id++, unit, gun: GUN_LETTERS[g], gunsInUnit: guns, status: "Available", type, power, connectorType,
          ...(cls.vehicleClasses ? { vehicleClasses: cls.vehicleClasses } : {}), bayType: cls.bayType });
      }
    }
  }
  if (ports.length === 0) return { error: "Add at least one charger." };
  return { ports };
}

// Add the missing second gun to chargers saved before guns existed.
// Idempotent: anything that already has `unit` is left alone. Returns true if changed.
function upgradeLegacyStation(station, gunsPerCharger = LEGACY_GUNS_PER_CHARGER) {
  const legacy = station.chargers.filter(c => c.unit == null);
  if (legacy.length === 0) return false;
  let id = nextPortId(station.chargers);
  const extra = [];
  for (const c of legacy) {
    c.unit = c.id;
    c.gun = "A";
    c.gunsInUnit = gunsPerCharger;
    c.connectorType = c.connectorType || defaultConnector(c.type);
    for (let g = 1; g < gunsPerCharger; g++) {
      extra.push({
        id: id++, unit: c.unit, gun: GUN_LETTERS[g], gunsInUnit: gunsPerCharger,
        status: c.status === "Maintenance" ? "Maintenance" : "Available",
        type: c.type, power: c.power, connectorType: c.connectorType,
      });
    }
  }
  station.chargers.push(...extra);
  return true;
}

const portLabel = (c) => c.unit != null
  ? `Charger ${c.unit}${c.gunsInUnit > 1 ? ` · Gun ${c.gun}` : ""}`
  : `Charger #${c.id}`;

module.exports = { buildPorts, upgradeLegacyStation, defaultConnector, clampGuns, nextPortId, portLabel, GUN_LETTERS, LEGACY_GUNS_PER_CHARGER };

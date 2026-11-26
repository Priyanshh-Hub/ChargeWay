// Charger / gun helpers shared by the whole UI.
//
// A physical charger usually has two guns. The API stores each gun as its own
// entry in station.chargers[] (see Backend/utils/chargerPorts.js):
//   { id, unit, gun: "A"|"B", gunsInUnit, type, power, connectorType, status }
// `id` is what gets booked; `unit` groups guns into the physical charger.

export const portLabel = (c) =>
  !c ? "" : c.unit != null ? `Charger ${c.unit}${c.gunsInUnit > 1 ? ` · Gun ${c.gun}` : ""}` : `Charger #${c.id}`;

// What a booking should call its charger: the snapshot taken at booking time.
export const bookingChargerLabel = (b) => b?.chargerLabel || (b?.chargerId != null ? `Charger #${b.chargerId}` : "");

// Physical chargers, each with its guns, in unit order.
export const groupUnits = (chargers = []) => {
  const map = new Map();
  chargers.forEach(c => {
    const key = c.unit != null ? c.unit : `legacy-${c.id}`;
    if (!map.has(key)) map.set(key, { unit: c.unit != null ? c.unit : c.id, type: c.type, power: c.power, connectorType: c.connectorType, ports: [] });
    map.get(key).ports.push(c);
  });
  return [...map.values()].map(u => ({ ...u, ports: u.ports.sort((a, b) => (a.gun || "A").localeCompare(b.gun || "A")) }))
    .sort((a, b) => a.unit - b.unit);
};

export const countUnits = (chargers = []) => groupUnits(chargers).length;
export const countGuns = (chargers = []) => chargers.length;
export const countAvailable = (chargers = []) => chargers.filter(c => c.status === "Available").length;

export const CONNECTORS = ["CCS2", "Type2", "CHAdeMO", "GB/T"];
export const defaultConnector = (type = "") => (/ac/i.test(type) && !/dc/i.test(type) ? "Type2" : "CCS2");

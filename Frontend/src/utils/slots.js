// Booking slots. A reservation holds a gun from the moment it is made, so slots are the next few
// hours only (same limit the server enforces: MAX_ADVANCE_HOURS in Backend/routes/bookings.js).
// Times are India Standard Time (UTC+05:30), the platform's clock, whatever the device's timezone.

export const MAX_ADVANCE_HOURS = 8;
const IST_MS = 5.5 * 3600 * 1000;

const istParts = (d) => {
  const t = new Date(d.getTime() + IST_MS);
  return { date: t.toISOString().slice(0, 10), h: t.getUTCHours(), m: t.getUTCMinutes() };
};
export const slotLabel = (h24, m) => {
  const ap = h24 >= 12 ? "PM" : "AM";
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
};

// [{ label: "09:30 PM", date: "2026-10-24", hour: 21, at: Date }] on a 30-minute grid,
// from the next half-hour up to MAX_ADVANCE_HOURS ahead.
export function upcomingSlots(now = new Date(), hours = MAX_ADVANCE_HOURS) {
  const p = istParts(now);
  const startMin = Math.ceil((p.h * 60 + p.m + 1) / 30) * 30;   // next grid point strictly after now
  const base = new Date(now.getTime());
  const nowMin = p.h * 60 + p.m;
  const out = [];
  for (let k = 0; k * 30 <= hours * 60; k++) {
    const t = new Date(base.getTime() + (startMin - nowMin + k * 30) * 60000);
    const q = istParts(t);
    out.push({ label: slotLabel(q.h, q.m), date: q.date, hour: q.h, at: t });
  }
  return out;
}
export const istToday = () => istParts(new Date()).date;

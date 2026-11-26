const Booking = require("../models/Booking");
const { parseSlotHour } = require("./pricing");

// Predictive Charger Availability (upgrade blueprint, Innovation 3).
//
// Every number here comes from this station's own real history — actual
// completed session durations (chargingStartedAt → updatedAt, i.e. when
// the booking really finished, not the rider's estimate at booking time)
// and actual historical demand by hour. No telemetry connection exists to
// any charger, so per the blueprint's own instruction ("Use the word
// 'estimated' unless the system has live telemetry"), everything here is
// plainly labeled as an estimate, never presented as a live fact.
const HISTORY_DAYS = 30;
const MIN_SAMPLES_FOR_DURATION = 3;
const MIN_SAMPLES_FOR_DEMAND = 5;
const DEFAULT_SESSION_MINUTES = 35; // used only until a station has real history

async function avgSessionMinutes(stationId) {
  const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000);
  const completed = await Booking.find({
    stationId, status: "Completed", chargingStartedAt: { $ne: null }, updatedAt: { $gte: since },
  }).select("chargingStartedAt updatedAt");

  const durations = completed
    .map(b => (new Date(b.updatedAt) - new Date(b.chargingStartedAt)) / 60000)
    .filter(m => m > 1 && m < 240); // discard anything that isn't a real charging session

  if (durations.length < MIN_SAMPLES_FOR_DURATION) return { minutes: DEFAULT_SESSION_MINUTES, isDefault: true, samples: durations.length };
  const avg = durations.reduce((s, d) => s + d, 0) / durations.length;
  return { minutes: Math.round(avg), isDefault: false, samples: durations.length };
}

// Historical demand by hour-of-day, to answer "is this station usually
// busy soon" rather than only "is it busy right now".
async function peakHour(stationId) {
  const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000);
  const bookings = await Booking.find({ stationId, createdAt: { $gte: since } }).select("timeSlot");

  const byHour = {};
  for (const b of bookings) {
    const h = parseSlotHour(b.timeSlot);
    if (h != null) byHour[h] = (byHour[h] || 0) + 1;
  }
  let bestHour = null, bestCount = 0;
  for (const [h, c] of Object.entries(byHour)) {
    if (c > bestCount) { bestHour = Number(h); bestCount = c; }
  }
  if (bestHour == null || bestCount < MIN_SAMPLES_FOR_DEMAND) return null;
  return { hour: bestHour, count: bestCount };
}

function formatHour(h) {
  const period = h >= 12 ? "PM" : "AM";
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display} ${period}`;
}

// Station-level prediction — the headline the blueprint's examples show:
// "Available now" / "Likely available in 30 minutes" / "High demand
// expected at 6 PM" / "Estimated wait: 12 minutes".
async function predictAvailability(station) {
  const chargers = station.chargers || [];
  const availableNow = chargers.filter(c => c.status === "Available").length;

  const peak = await peakHour(station._id);
  const nowHour = new Date().getHours();
  const demandNote = peak && (peak.hour === nowHour || peak.hour === (nowHour + 1) % 24)
    ? `High demand expected around ${formatHour(peak.hour)}` : null;

  if (availableNow > 0) {
    return { headline: "Available now", availableNow, demandNote, basis: "live charger status" };
  }

  // Every charger is occupied — estimate when the SOONEST one frees up,
  // using this station's real average session length.
  const { minutes: avgMinutes, isDefault, samples } = await avgSessionMinutes(station._id);
  const active = await Booking.find({
    stationId: station._id, status: "Upcoming", checkedIn: true, chargingStartedAt: { $ne: null },
  }).select("chargingStartedAt");

  let soonest = null;
  for (const b of active) {
    const elapsed = (Date.now() - new Date(b.chargingStartedAt).getTime()) / 60000;
    const remaining = Math.max(2, Math.round(avgMinutes - elapsed));
    if (soonest === null || remaining < soonest) soonest = remaining;
  }

  if (soonest === null) {
    return { headline: "Estimated availability unknown right now", availableNow: 0, demandNote, basis: "no active session data" };
  }

  const headline = soonest <= 30
    ? `Likely available in ~${soonest} min`
    : `Estimated wait: ~${soonest} min`;

  return {
    headline, availableNow: 0, estimatedWaitMinutes: soonest, demandNote,
    basis: isDefault ? "typical session length (this station has no completed sessions yet)" : `average of ${samples} real sessions here`,
  };
}

async function attachAvailabilityForecast(stations) {
  const out = [];
  for (const station of stations) {
    const obj = station.toObject ? station.toObject() : station;
    obj.availabilityForecast = await predictAvailability(station);
    out.push(obj);
  }
  return out;
}

// Genuine innovation beyond the blueprint's station-level spec: instead
// of one number for the whole station, predict when EACH occupied
// charger specifically frees up. "The station is busy" is much less
// useful to a rider standing in a parking lot than "charger #2 frees up
// in about 6 minutes, #4 in 40" — it turns a wall of red dots into an
// actual decision about which one to wait for or walk to.
async function predictPerCharger(station) {
  const { minutes: avgMinutes, isDefault, samples } = await avgSessionMinutes(station._id);
  const active = await Booking.find({
    stationId: station._id, status: "Upcoming", checkedIn: true, chargingStartedAt: { $ne: null },
  }).select("chargerId chargingStartedAt");

  const byCharger = Object.fromEntries(active.map(b => [b.chargerId, b]));

  return (station.chargers || []).map(c => {
    if (c.status !== "Charging") {
      return { chargerId: c.id, status: c.status, freeInMinutes: null };
    }
    const booking = byCharger[c.id];
    if (!booking) return { chargerId: c.id, status: c.status, freeInMinutes: null };

    const elapsed = (Date.now() - new Date(booking.chargingStartedAt).getTime()) / 60000;
    const freeInMinutes = Math.max(2, Math.round(avgMinutes - elapsed));
    return {
      chargerId: c.id, status: c.status, freeInMinutes,
      basis: isDefault ? "typical" : `${samples} real sessions`,
    };
  });
}

module.exports = { predictAvailability, attachAvailabilityForecast, predictPerCharger, avgSessionMinutes, peakHour };

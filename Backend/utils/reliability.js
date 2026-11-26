const Booking = require("../models/Booking");
const Fault = require("../models/Fault");

// Chargeway Reliability Score (upgrade blueprint, Innovation 1).
//
// Every input here is REAL data this app already produces — completed vs
// cancelled bookings, actual fault reports, actual charger status. None of
// it is seeded, mocked, or invented, so a score shown to a rider always
// reflects something that genuinely happened at that station. Stations
// without enough history simply don't get a score (see MIN_SESSIONS
// below) rather than being given a flattering made-up number.
//
// Window: the last 30 days. Older history stops being predictive of
// whether a charger works today, and a station shouldn't be punished
// forever for a fault it fixed months ago.
const WINDOW_DAYS = 30;
const MIN_SESSIONS = 5; // below this, any percentage is statistical noise

// Weights sum to 1.0. Session success dominates because "did charging
// actually happen when someone tried" is the question a rider is really
// asking; faults and current availability refine it.
const W_SESSION_SUCCESS = 0.55;
const W_FAULT_FREE       = 0.30;
const W_AVAILABILITY     = 0.15;

function bandFor(score) {
  if (score >= 90) return "High reliability";
  if (score >= 75) return "Generally reliable";
  if (score >= 55) return "Mixed reliability";
  return "Low reliability";
}

// Computes scores for many stations at once with a fixed number of
// queries (2 aggregations + 1 count query), rather than per-station
// queries in a loop — GET /stations returns every station, so a
// per-station round trip would mean N+1 queries on the app's most
// frequently hit endpoint.
async function computeReliabilityScores(stationIds) {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const ids = stationIds.filter(Boolean);
  if (ids.length === 0) return {};

  const [bookingStats, faultStats] = await Promise.all([
    Booking.aggregate([
      { $match: { stationId: { $in: ids }, createdAt: { $gte: since }, status: { $in: ["Completed", "Cancelled", "NoShow"] } } },
      { $group: {
        _id: "$stationId",
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] } },
      } },
    ]),
    Fault.aggregate([
      { $match: { stationId: { $in: ids }, createdAt: { $gte: since } } },
      { $group: { _id: "$stationId", faults: { $sum: 1 } } },
    ]),
  ]);

  const bookingBy = Object.fromEntries(bookingStats.map(b => [String(b._id), b]));
  const faultBy   = Object.fromEntries(faultStats.map(f => [String(f._id), f.faults]));

  const out = {};
  for (const id of ids) {
    const key = String(id);
    const b = bookingBy[key];
    const totalSessions = b?.total || 0;

    // Not enough real history to say anything honest about this station.
    if (totalSessions < MIN_SESSIONS) {
      out[key] = {
        score: null,
        band: "Not enough data yet",
        sessionSuccessPct: null,
        faultsInWindow: faultBy[key] || 0,
        sessionsInWindow: totalSessions,
        windowDays: WINDOW_DAYS,
      };
      continue;
    }

    const sessionSuccess = b.completed / totalSessions; // 0..1

    // Fault-free component: decays with faults relative to how busy the
    // station is. One fault across 100 sessions is very different from
    // one fault across 6, so this is a RATE, not a raw count.
    const faults = faultBy[key] || 0;
    const faultRate = faults / totalSessions;
    const faultFree = Math.max(0, 1 - Math.min(1, faultRate * 3));

    out[key] = {
      score: null, // filled in by attachReliability, which knows live charger status
      band: null,
      sessionSuccessPct: Math.round(sessionSuccess * 100),
      faultsInWindow: faults,
      sessionsInWindow: totalSessions,
      windowDays: WINDOW_DAYS,
      _sessionSuccess: sessionSuccess,
      _faultFree: faultFree,
    };
  }
  return out;
}

// Attaches a `reliability` object to each station document. Availability
// is read from the station's own live charger array rather than queried,
// since the caller already has it loaded.
async function attachReliability(stations) {
  if (!stations || stations.length === 0) return stations;
  const scores = await computeReliabilityScores(stations.map(s => s._id));

  return stations.map(station => {
    const obj = station.toObject ? station.toObject() : station;
    const stats = scores[String(station._id)];
    if (!stats) return obj;

    if (stats.score === null && stats._sessionSuccess === undefined) {
      obj.reliability = stats; // "Not enough data yet" case, already complete
      return obj;
    }

    const chargers = obj.chargers || [];
    const usable = chargers.filter(c => c.status !== "Maintenance").length;
    const availability = chargers.length > 0 ? usable / chargers.length : 0;

    const score = Math.round(
      (stats._sessionSuccess * W_SESSION_SUCCESS +
       stats._faultFree      * W_FAULT_FREE +
       availability          * W_AVAILABILITY) * 100
    );

    const { _sessionSuccess, _faultFree, ...publicStats } = stats;
    obj.reliability = { ...publicStats, score, band: bandFor(score) };
    return obj;
  });
}

module.exports = { attachReliability, computeReliabilityScores, WINDOW_DAYS, MIN_SESSIONS };

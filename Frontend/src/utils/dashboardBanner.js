// Dashboard banner queue.
//
// The two banners the rider sees on the User Dashboard (NOT toasts, NOT
// notifications):
//   1. "booking"  — right after a booking is confirmed: Check-in PIN + a
//                   funny quote tied to the charge % the rider typed in the
//                   booking form and to the station name.
//   2. "complete" — right after charging completes: thank-you + time-of-day
//                   greeting + a funny quote.
//
// A banner is written to localStorage with an expiry, so it survives the
// redirect / any page navigation, and disappears by itself after 30 seconds
// wall-clock (not "30 seconds since the component mounted").
//
// The battery numbers used in the booking quotes are ONLY what the rider
// typed into the booking form (current / target %). ChargeWay is not
// connected to the car and never claims to know the real battery state.

export const BANNER_TTL_MS = 30_000;
const KEY = "cw_dashboard_banner";
const LAST_KEY = "cw_banner_last_quote";
const EVENT = "cw-banner-changed";

// Tone: warm, a little flirty, a lot of heart — the kind of line that makes
// someone smile at their phone. Playful charm about the charger and the
// journey, never about the rider's body, never pushy, nothing about fees or
// penalties. {cur}/{target} are ONLY what the rider typed into the booking
// form; they are never presented as a live reading.
const BOOKING_QUOTES = [
  ({ station }) => `A charger at ${station} just saved you a seat. Honestly? It's already a little smitten. Show up on time and let the sparks fly ⚡`,
  ({ cur, target }) => `${cur}% to ${target}% — every great glow-up starts with one decision. You just made it. 💚`,
  ({ station }) => `You + ${station} + a little patience = a very good evening. Some things are worth showing up for. 🌹`,
  ({ cur }) => `Starting at ${cur}%? No judgement — we love an underdog arc. Your car is about to have the best day of its week.`,
  ({ station }) => `Fun fact: chargers don't text first. ${station} is waiting for you, so don't leave it on read 😉`,
  ({ target }) => `They say chemistry is all about timing. Be on time, leave at ${target}%, and call it a perfect match.`,
  ({ station }) => `Plot twist: the best part of your day might be a charging stop at ${station}. Bring good music and a bigger smile. 🎶`,
  ({ cur, target }) => `Your EV's love language is electricity, and today it's getting ${cur}% → ${target}% of it. Be the hero in its story. 🦸`,
  ({ station }) => `Slot reserved at ${station}. Not to be dramatic, but this is the most dependable relationship you'll have all week. ⚡💚`,
  ({ target, station }) => `Good things come to those who plug in. See you at ${station} — ${target}% looks good on you (and on your car).`,
  ({ station }) => `Is it warm in here, or is ${station} just excited to meet you? Arrive on time and find out ✨`,
  ({ cur, target }) => `${cur}% today, ${target}% by the time we're done. Small stops, big smiles — that's the whole plan. 😊`,
];

// Used when the booking was paid later (so the % the rider typed isn't known).
const BOOKING_QUOTES_NO_PCT = [
  ({ station }) => `Paid and confirmed! A charger at ${station} has your name on it. Show up on time and let the sparks fly ⚡`,
  ({ station }) => `You + ${station} + a little patience = a very good evening. Some things are worth showing up for. 🌹`,
  ({ station }) => `Fun fact: chargers don't text first. ${station} is waiting for you, so don't leave it on read 😉`,
  ({ station }) => `Slot secured at ${station}. Not to be dramatic, but this is the most dependable relationship you'll have all week. ⚡💚`,
];

const COMPLETE_QUOTES = [
  "Charged, happy, and looking fabulous — and we mean the car. (You too, honestly.) ⚡",
  "That was a perfect match: you, your EV and a very satisfying top-up. Come back soon — we'll keep the light on. 💡",
  "Your car had a lovely time with our electrons. They're going to miss you. Book again soon, they'll be waiting 😉",
  "Range anxiety? Never heard of her. Go be gloriously unbothered. 😌",
  "Fully charged, fully fabulous. Go give the road something to talk about. 🛣️",
  "You chose electric, and honestly? That's attractive. Thank you for making the air a little cleaner today. 🌿",
  "You, a charged-up car and an open road. Couples goals, if you ask us. 💚",
  "A good charge is like a good conversation — it leaves you full, light, and ready for more. See you next time. ☕",
  "Thanks for trusting us with your ride today. Drive safe — someone at ChargeWay is smiling because of you. 😊",
  "Mission accomplished: one happy EV, one happy driver. The rest of your day just got easier. ✨",
  "Plugged in, powered up, and proud of you for taking the cleaner road. Go enjoy it. 🌞",
  "All set! Go be someone's favourite part of the day. We already know you're ours. 🧡",
];

// Rotate: never repeat the last quote used for this banner kind.
const pickIndex = (kind, size) => {
  let last = -1;
  try { last = Number(JSON.parse(localStorage.getItem(LAST_KEY) || "{}")[kind]); } catch { last = -1; }
  let idx = Math.floor(Math.random() * size);
  if (size > 1 && idx === last) idx = (idx + 1 + Math.floor(Math.random() * (size - 1))) % size;
  try {
    const all = JSON.parse(localStorage.getItem(LAST_KEY) || "{}");
    localStorage.setItem(LAST_KEY, JSON.stringify({ ...all, [kind]: idx }));
  } catch { /* storage unavailable — repeats are harmless */ }
  return idx;
};

export const greetingForNow = (d = new Date()) => {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const write = (banner) => {
  try { localStorage.setItem(KEY, JSON.stringify(banner)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
};

// Call once a booking is genuinely confirmed (Cash chosen, or UPI verified).
export const enqueueBookingBanner = ({ bookingId, pin, stationName, currentPct, targetPct }) => {
  const fill = { cur: currentPct, target: targetPct, station: stationName || "your station" };
  const known = currentPct != null && targetPct != null;
  const pool = known ? BOOKING_QUOTES : BOOKING_QUOTES_NO_PCT;
  const quote = pool[pickIndex(known ? "booking" : "bookingNoPct", pool.length)](fill);
  write({ type: "booking", bookingId, pin, stationName, quote, expiresAt: Date.now() + BANNER_TTL_MS });
};

export const enqueueCompleteBanner = ({ bookingId, stationName }) => {
  const quote = COMPLETE_QUOTES[pickIndex("complete", COMPLETE_QUOTES.length)];
  write({ type: "complete", bookingId, stationName, greeting: greetingForNow(), quote, expiresAt: Date.now() + BANNER_TTL_MS });
};

// Returns the live banner, or null (clearing anything that has expired).
export const readBanner = () => {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!b || !b.expiresAt || b.expiresAt <= Date.now()) {
      if (b) localStorage.removeItem(KEY);
      return null;
    }
    return b;
  } catch { return null; }
};

export const clearBanner = () => {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
};

export const onBannerChange = (fn) => {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener("storage", fn); };
};

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { readBanner, clearBanner, onBannerChange, BANNER_TTL_MS } from '../../utils/dashboardBanner';

// The on-page banner at the top of the User Dashboard. Shows for 30 seconds
// after a booking is confirmed (PIN + quote) or a session completes
// (thank-you + quote), then removes itself. State lives in localStorage, so
// it is still here if the rider navigated away and came back within 30s.
const DashboardBanner = () => {
  const [banner, setBanner] = useState(() => readBanner());
  const [now, setNow] = useState(Date.now());

  useEffect(() => onBannerChange(() => setBanner(readBanner())), []);

  useEffect(() => {
    if (!banner) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (banner.expiresAt <= t) { clearBanner(); setBanner(null); }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [banner]);

  const remaining = banner ? Math.max(0, banner.expiresAt - now) : 0;
  const pct = Math.min(100, (remaining / BANNER_TTL_MS) * 100);
  const isBooking = banner?.type === "booking";

  return (
    <AnimatePresence>
      {banner && (
        <motion.div key={banner.bookingId + banner.type}
          initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12 }}
          role="status" aria-live="polite" data-testid="dashboard-banner"
          className="relative overflow-hidden rounded-2xl border p-5"
          style={{
            background: isBooking ? "linear-gradient(135deg, rgba(18,181,203,0.20), rgba(34,224,122,0.14))" : "linear-gradient(135deg, rgba(16,185,129,0.18), rgba(6,182,212,0.12))",
            borderColor: isBooking ? "rgba(34,224,122,0.35)" : "rgba(16,185,129,0.35)",
          }}>
          <button type="button" onClick={() => { clearBanner(); setBanner(null); }} aria-label="Dismiss message"
            className="absolute top-3 right-3 w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 text-lg leading-none">×</button>

          {isBooking ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pr-8">
              <div className="flex-shrink-0 text-center sm:text-left">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">Check-in PIN</p>
                <p className="text-4xl font-black text-[#22E07A] cw-figure tracking-[0.3em]">{banner.pin}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Show this at {banner.stationName || "the station"}</p>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white font-semibold text-sm">You're booked{banner.stationName ? ` at ${banner.stationName}` : ""} 🔌</p>
                <p className="text-slate-200 text-sm mt-1 italic">"{banner.quote}"</p>
              </div>
            </div>
          ) : (
            <div className="pr-8">
              <p className="text-white font-semibold">{banner.greeting}! Charging complete — thank you for choosing ChargeWay 🙏⚡</p>
              <p className="text-slate-200 text-sm mt-1 italic">"{banner.quote}"</p>
            </div>
          )}

          <div className="absolute left-0 bottom-0 h-[3px] transition-[width] duration-200"
            style={{ width: `${pct}%`, background: isBooking ? "#22E07A" : "#10b981" }} />
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default DashboardBanner;

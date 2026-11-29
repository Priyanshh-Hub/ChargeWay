import React, { useEffect, useState } from 'react';
import Icon from './Icon';

/**
 * Loading screen that greets each kind of account differently.
 * The role + first name are remembered from the last visit (see rememberSession), so the right
 * greeting shows instantly, even while the server is still waking up.
 */
const THEMES = {
  User: {
    a: "#22E07A", b: "#12B5CB", icon: "bolt", tag: "Driver",
    sub: "Your charging, simplified.",
    lines: ["Finding chargers near you…", "Checking your bookings…", "Powering up your dashboard…"],
  },
  "Station Manager": {
    a: "#F59E0B", b: "#22E07A", icon: "stations", tag: "Station partner",
    sub: "Your stations, at a glance.",
    lines: ["Syncing your stations…", "Checking live bookings…", "Preparing today's earnings…"],
  },
  Admin: {
    a: "#818CF8", b: "#12B5CB", icon: "radar", tag: "Admin",
    sub: "Platform control centre.",
    lines: ["Loading platform insights…", "Checking approvals and enquiries…", "Reviewing network health…"],
  },
};
const FALLBACK = { ...THEMES.User, tag: "", lines: ["Starting ChargeWay…", "Connecting to the network…", "Almost there…"] };

const HINT_KEY = "cw_hint";
export const rememberSession = (user) => {
  try { if (user?.role) localStorage.setItem(HINT_KEY, JSON.stringify({ role: user.role, name: String(user.name || "").split(/\s+/)[0] || "" })); } catch { /* storage unavailable */ }
};
export const forgetSession = () => { try { localStorage.removeItem(HINT_KEY); } catch { /* ignore */ } };
export const readHint = () => { try { return JSON.parse(localStorage.getItem(HINT_KEY) || "null"); } catch { return null; } };

const WelcomeLoader = ({ role, name, compact = false, slowNote = false }) => {
  const hint = role || name ? { role, name } : readHint();
  const theme = THEMES[hint?.role] || FALLBACK;
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI(n => (n + 1) % theme.lines.length), 1700); return () => clearInterval(id); }, [theme]);

  const size = compact ? 64 : 112;
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? "py-14" : "min-h-screen"} px-6`} role="status" aria-live="polite" aria-label="Loading">
      <style>{`
        @keyframes cwSpin { to { transform: rotate(360deg) } }
        @keyframes cwSpinRev { to { transform: rotate(-360deg) } }
        @keyframes cwPulse { 0%,100% { transform: scale(1); opacity: .9 } 50% { transform: scale(1.12); opacity: 1 } }
        @keyframes cwGlow { 0%,100% { opacity: .25 } 50% { opacity: .55 } }
        @keyframes cwBar { 0% { transform: translateX(-100%) } 100% { transform: translateX(260%) } }
        @media (prefers-reduced-motion: reduce) { .cw-anim { animation: none !important } }
      `}</style>

      <div className="relative" style={{ width: size, height: size }}>
        <div className="absolute -inset-6 rounded-full cw-anim" style={{ background: `radial-gradient(circle, ${theme.a}55, transparent 68%)`, animation: "cwGlow 2.4s ease-in-out infinite" }} />
        <svg viewBox="0 0 100 100" className="absolute inset-0 cw-anim" style={{ animation: "cwSpin 1.6s linear infinite" }} aria-hidden="true">
          <defs><linearGradient id={`wl-a-${compact}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={theme.a} /><stop offset="100%" stopColor={theme.b} /></linearGradient></defs>
          <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="5" />
          <circle cx="50" cy="50" r="44" fill="none" stroke={`url(#wl-a-${compact})`} strokeWidth="5" strokeLinecap="round" strokeDasharray="95 182" />
        </svg>
        <svg viewBox="0 0 100 100" className="absolute inset-0 cw-anim" style={{ animation: "cwSpinRev 2.8s linear infinite" }} aria-hidden="true">
          <circle cx="50" cy="50" r="33" fill="none" stroke={theme.b} strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="22 186" />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center cw-anim" style={{ animation: "cwPulse 1.8s ease-in-out infinite", color: theme.a }}>
          <Icon name={theme.icon} className="" style={{ width: size * 0.36, height: size * 0.36 }} />
        </div>
      </div>

      {!compact && (
        <div className="mt-9 max-w-sm">
          {theme.tag && <p className="text-[11px] tracking-[0.2em] uppercase font-semibold mb-2" style={{ color: theme.a }}>{theme.tag}</p>}
          <h2 className="text-2xl font-black text-white">{hint?.name ? `Welcome back, ${hint.name}` : "Welcome to ChargeWay"}</h2>
          <p className="text-slate-400 text-sm mt-1">{theme.sub}</p>
        </div>
      )}
      <p className={`text-sm ${compact ? "mt-5" : "mt-6"} text-slate-300 min-h-[20px]`} key={i}>{theme.lines[i]}</p>
      <div className="mt-4 h-1 w-44 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }} aria-hidden="true">
        <div className="h-full w-1/3 rounded-full cw-anim" style={{ background: `linear-gradient(90deg, ${theme.a}, ${theme.b})`, animation: "cwBar 1.4s ease-in-out infinite" }} />
      </div>
      {slowNote && <p className="text-xs text-slate-500 mt-5 max-w-xs">The server is waking up after being idle, so the first load can take up to a minute. Thanks for waiting.</p>}
    </div>
  );
};

export default WelcomeLoader;

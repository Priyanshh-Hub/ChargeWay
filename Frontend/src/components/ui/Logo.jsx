import React from 'react';

const SIZES = {
  sm: { box: 28, text: "text-xl" },
  md: { box: 36, text: "text-2xl" },
  lg: { box: 56, text: "text-4xl" },
};

/**
 * ChargeWay mark: an open "C" ring (the road / charge arc) with a lightning
 * bolt inside — the same green-to-teal mark as on the station canopies.
 * Pure SVG, so it is crisp at any size and doubles as public/favicon.svg.
 */
export const LogoMark = ({ size = "md", glow = true, className = "" }) => {
  const s = SIZES[size] || SIZES.md;
  return (
    <div className={`relative flex-shrink-0 ${className}`} style={{ width: s.box, height: s.box }}>
      {glow && <div className="absolute inset-1 rounded-full blur-md opacity-40" style={{ background: "#22E07A" }} aria-hidden="true" />}
      <svg width={s.box} height={s.box} viewBox="0 0 40 40" className="relative" role="img" aria-label="ChargeWay logo">
        <defs>
          <linearGradient id="cw-logo-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22E07A" />
            <stop offset="100%" stopColor="#12B5CB" />
          </linearGradient>
        </defs>
        <path d="M31.5 9.5 A15.5 15.5 0 1 0 31.5 30.5" fill="none" stroke="url(#cw-logo-grad)" strokeWidth="4.4" strokeLinecap="round" />
        <path d="M22.5 8.5 L13 21.5 H19.2 L17.3 31.5 L27.5 17.5 H21.2 Z" fill="url(#cw-logo-grad)" />
      </svg>
    </div>
  );
};

// The wordmark font comes from the --font-logo CSS variable (src/index.css),
// so changing the logo typeface is a one-line edit there.
const Logo = ({ size = "md", showWordmark = true, className = "" }) => {
  const s = SIZES[size] || SIZES.md;
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      {showWordmark && (
        <span className={`${s.text} leading-none`} style={{ fontFamily: "var(--font-logo)", fontWeight: 600, letterSpacing: "-0.02em" }}>
          <span className="text-white">Charge</span><span className="text-[#22E07A]">Way</span>
        </span>
      )}
    </div>
  );
};

export default Logo;

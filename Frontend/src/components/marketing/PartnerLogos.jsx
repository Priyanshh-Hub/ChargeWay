import React from 'react';

// Original, invented marks for invented companies. Each is a simple geometric symbol plus a wordmark,
// drawn in currentColor so the strip can be grey by default and brand-green on hover.
// They are deliberately NOT modelled on any real company's logo.
const MARKS = {
  voltarex: <g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round"><path d="M20 4 34 12v16L20 36 6 28V12z" /><path d="M22 11 15 21h6l-2 8 8-11h-6z" fill="currentColor" stroke="none" /></g>,
  kalindi:  <g fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round"><path d="M31 11A14 14 0 1 0 31 29" /><path d="M24 15a7 7 0 1 0 0 10" /></g>,
  orrin:    <g fill="currentColor"><rect x="5" y="22" width="30" height="5" rx="2.5" /><rect x="10" y="14" width="25" height="5" rx="2.5" opacity=".75" /><path d="M18 6h17l-5 5H18z" opacity=".5" /></g>,
  sunvale:  <g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"><path d="M8 26a12 12 0 0 1 24 0" /><path d="M4 31h32M10 36h20" /></g>,
  hexlane:  <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 5 33 12.5v15L20 35 7 27.5v-15z" /><path d="M13 16h14M13 24h14" /></g>,
  paylume:  <g><rect x="5" y="5" width="30" height="30" rx="9" fill="none" stroke="currentColor" strokeWidth="3.2" /><path d="M14 27 26 13" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /><circle cx="14" cy="14" r="2.6" fill="currentColor" /></g>,
};

const PartnerLogo = ({ k, name, className = "" }) => (
  <svg viewBox="0 0 200 40" className={className} role="img" aria-label={`${name} (illustrative logo)`}>
    <g>{MARKS[k]}</g>
    <text x="48" y="27" fill="currentColor" fontSize="21" style={{ fontFamily: "var(--font-logo)", letterSpacing: "0.01em" }}>{name}</text>
  </svg>
);
export default PartnerLogo;

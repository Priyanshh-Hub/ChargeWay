import React from 'react';
import { motion } from 'framer-motion';

// Website brand building blocks. Palette comes from the logo + station photography:
// white, electric green -> cyan on near-black (see :root in index.css).

export const BrandBtn = ({ children, onClick, className = "", size = "md", type = "button", ...rest }) => (
  <button type={type} onClick={onClick} {...rest}
    className={`inline-flex items-center justify-center gap-2 font-bold rounded-full transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgba(31,224,143,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${size === "lg" ? "px-8 py-4 text-base" : "px-6 py-3 text-sm"} ${className}`}
    style={{ background: "var(--brand-grad)", color: "#04110B" }}>{children}</button>
);

export const GhostBtn = ({ children, onClick, className = "", size = "md", type = "button", ...rest }) => (
  <button type={type} onClick={onClick} {...rest}
    className={`inline-flex items-center justify-center gap-2 font-semibold rounded-full border border-white/25 text-white hover:bg-white/10 hover:border-white/50 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${size === "lg" ? "px-8 py-4 text-base" : "px-6 py-3 text-sm"} ${className}`}>{children}</button>
);

// Small label above a heading. `center` keeps the heading block aligned as one unit.
export const Eyebrow = ({ children, className = "" }) => (
  <p className={`text-xs font-bold uppercase tracking-[0.22em] cw-grad-text ${className}`}>{children}</p>
);

// Letters that are windows onto a photograph (the "cutout" look). Needs a heavy
// weight to show enough of the picture; the photo is always darkened a little
// so the letters stay legible against the page.
export const Cutout = ({ image, children, className = "", style = {}, as: Tag = "span", position = "center", tint = "linear-gradient(135deg, #12a870 0%, #0a8fb5 100%)" }) => (
  // The photo is screen-blended onto a brand-colour base: dark parts of a night photo
  // become glowing green/cyan instead of black, bright parts keep their detail.
  <Tag className={`cw-cutout ${className}`}
    style={{ backgroundImage: `url(${image}), ${tint}`, backgroundBlendMode: "screen", backgroundPosition: `${position}, center`, whiteSpace: "nowrap", ...style }}>
    {children}
  </Tag>
);

export const Reveal = ({ children, delay = 0, className = "", y = 24 }) => (
  <motion.div initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }}
    transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }} className={className}>{children}</motion.div>
);

// One shared page container so every section's left edge lines up with the nav.
export const Container = ({ children, className = "" }) => <div className={`max-w-7xl mx-auto px-6 ${className}`}>{children}</div>;

// Section heading block: eyebrow + big heading + optional sub, left aligned by default.
export const SectionHead = ({ eyebrow, title, sub, align = "left", className = "" }) => (
  <Reveal className={`mb-12 ${align === "center" ? "text-center mx-auto max-w-3xl" : "max-w-3xl"} ${className}`}>
    {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
    <h2 className="font-display font-black text-white text-4xl md:text-5xl leading-[1.05] tracking-tight">{title}</h2>
    {sub && <p className="text-slate-300 text-lg mt-4 leading-relaxed">{sub}</p>}
  </Reveal>
);

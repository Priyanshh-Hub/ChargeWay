import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import Icon from '../ui/Icon';
import { COMPANY } from '../../config/siteConfig';

export const GREEN = "#22E07A";

export const Wrap = ({ children, className = "" }) => <div className={`max-w-7xl mx-auto px-6 ${className}`}>{children}</div>;

export const Reveal = ({ children, delay = 0, className = "" }) => (
  <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }}
    transition={{ duration: 0.5, delay }} className={className}>{children}</motion.div>
);

export const Photo = ({ src, alt, pos = "center", ratio = "aspect-[4/3]", className = "" }) => (
  <div className={`relative overflow-hidden rounded-3xl border border-white/10 ${ratio} ${className}`}>
    <img src={src} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: pos }} />
    <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, transparent 60%, rgba(5,8,7,0.55))" }} />
  </div>
);

export const BetaNote = ({ children }) => (
  <div className="rounded-2xl border border-amber-300/30 px-4 py-3 text-xs text-amber-200 leading-relaxed" style={{ background: "rgba(251,191,36,0.06)" }} role="note">{children}</div>
);

// Page opener: a big cutout/outline headline over a quiet dark field, copy on the left, optional side slot on the right.
export const PageHero = ({ title, outline, lead, children, side, image, pos = "center" }) => (
  <section className="relative pt-32 pb-16 md:pb-24 overflow-hidden">
    {image && <><img src={image} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover opacity-35" style={{ objectPosition: pos }} />
      <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, #050807 12%, rgba(5,8,7,0.7) 60%, rgba(5,8,7,0.35))" }} /></>}
    <div className="absolute inset-x-0 bottom-0 h-32" style={{ background: "linear-gradient(0deg,#050807,transparent)" }} />
    <Wrap className="relative">
      <div className={`grid grid-cols-1 ${side ? "lg:grid-cols-12" : ""} gap-10 items-center`}>
        <div className={side ? "lg:col-span-7" : "max-w-3xl"}>
          <h1 className="leading-[0.98] text-white" style={{ fontSize: "clamp(2.4rem,6vw,5rem)" }}>
            {title}{outline && <> <span className="cw-outline" style={{ WebkitTextStroke: "2px #22E07A", textTransform: "none" }}>{outline}</span></>}
          </h1>
          {lead && <p className="text-slate-300 text-lg leading-relaxed mt-6 max-w-xl">{lead}</p>}
          {children && <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
        </div>
        {side && <div className="lg:col-span-5">{side}</div>}
      </div>
    </Wrap>
  </section>
);

export const SectionTitle = ({ title, sub, center = false }) => (
  <div className={`mb-10 ${center ? "text-center mx-auto" : ""} max-w-2xl`}>
    <h2 className="text-white leading-[1.05]" style={{ fontSize: "clamp(1.9rem,3.8vw,3rem)" }}>{title}</h2>
    {sub && <p className="text-slate-400 mt-3 text-lg">{sub}</p>}
  </div>
);

export const Faq = ({ items }) => {
  const [open, setOpen] = useState(0);
  return (
    <div className="divide-y divide-white/10 border-y border-white/10 max-w-3xl">
      {items.map(([q, a], i) => (
        <div key={q}>
          <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}
            className="w-full flex items-center justify-between gap-6 py-5 text-left text-white text-lg hover:text-[#22E07A] transition-colors">
            {q}<span aria-hidden="true" className="text-2xl leading-none" style={{ color: GREEN }}>{open === i ? "–" : "+"}</span>
          </button>
          {open === i && <p className="pb-5 text-slate-300 leading-relaxed max-w-2xl">{a}</p>}
        </div>
      ))}
    </div>
  );
};

// Support block: shows only the contact details that have been filled in.
export const SupportBlock = () => {
  const navigate = useNavigate();
  return (
    <section className="py-16 border-t border-white/5" style={{ background: "#040706" }}>
      <Wrap>
        <div className="grid md:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-white text-3xl md:text-4xl leading-tight">Stuck at a charger? Talk to us.</h2>
            <p className="text-slate-400 mt-3 max-w-md">Report faults from any station page. For everything else, reach the team directly.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <a href={`mailto:${COMPANY.supportEmail}`} className="rounded-2xl border border-white/10 p-5 hover:border-[#22E07A]/50 transition-colors">
              <Icon name="mail" className="w-5 h-5 mb-3" style={{ color: GREEN }} />
              <p className="text-white">Email</p><p className="text-slate-400 text-sm break-all">{COMPANY.supportEmail}</p>
            </a>
            {COMPANY.supportPhone ? (
              <a href={`tel:${COMPANY.supportPhone.replace(/\s/g, "")}`} className="rounded-2xl border border-white/10 p-5 hover:border-[#22E07A]/50 transition-colors">
                <Icon name="bolt" className="w-5 h-5 mb-3" style={{ color: GREEN }} />
                <p className="text-white">Phone</p><p className="text-slate-400 text-sm">{COMPANY.supportPhone}{COMPANY.supportHours ? ` · ${COMPANY.supportHours}` : ""}</p>
              </a>
            ) : (
              <button onClick={() => navigate("/contact")} className="rounded-2xl border border-white/10 p-5 text-left hover:border-[#22E07A]/50 transition-colors">
                <Icon name="users" className="w-5 h-5 mb-3" style={{ color: GREEN }} />
                <p className="text-white">Contact form</p><p className="text-slate-400 text-sm">We reply by email</p>
              </button>
            )}
          </div>
        </div>
      </Wrap>
    </section>
  );
};

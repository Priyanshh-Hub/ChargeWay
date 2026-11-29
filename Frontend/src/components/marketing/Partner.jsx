import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { InputField, Btn, Alert } from '../ui/index';
import Icon from '../ui/Icon';
import PartnerInquiryForm from './PartnerInquiryForm';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { BUSINESS_MODELS, MODEL_KEYS } from '../../config/businessModels';
import ChargerSetupGuide from '../commercial/ChargerSetupGuide';

// Models that are handled by enquiry (the Independent model is self-serve).
const ENQUIRY_MODELS = ["franchise", "siteHost", "managed"];

import partnerHero from '../../assets/Reference2.webp';

const SITE_TYPES = ["Highway Pitstop", "Retail / Mall", "Office / Workplace", "Fleet Hub", "Residential Society", "Fuel Station", "Other"];
const INVESTMENT_RANGES = ["Under ₹10L", "₹10L – ₹25L", "₹25L – ₹50L", "₹50L+", "Not sure yet"];
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A real earnings estimate for the "list your own charger" path — built
// from the SAME commission math the app actually runs bookings through
// (utils/settlement.js / routes/bookings.js), not an invented number.
// The franchise path below deliberately has no calculator: there's
// nothing real to calculate yet since ChargeWay doesn't provide the
// hardware.
const EarningsEstimator = ({ commissionPct }) => {
  const [sessionsPerDay, setSessionsPerDay] = useState(15);
  const [kwhPerSession, setKwhPerSession] = useState(20);
  const [pricePerKwh, setPricePerKwh] = useState(18);

  const monthlyEnergyRevenue = sessionsPerDay * kwhPerSession * pricePerKwh * 30;
  const cw = commissionPct ?? 0.15;
  const partnerShare = monthlyEnergyRevenue * (1 - cw);
  const chargewayShare = monthlyEnergyRevenue * cw;

  return (
    <div className="rounded-2xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.03)" }}>
      <h4 className="text-white font-bold text-sm mb-1">Estimate your earnings</h4>
      <p className="text-slate-500 text-xs mb-5">
        Uses ChargeWay's actual current commission rate ({Math.round(cw * 100)}%) — the same split every real booking runs through, not a marketing number.
      </p>
      <div className="space-y-4 mb-5">
        {[
          { label: "Sessions per day", value: sessionsPerDay, setValue: setSessionsPerDay, min: 1, max: 60, unit: "" },
          { label: "Energy per session (kWh)", value: kwhPerSession, setValue: setKwhPerSession, min: 5, max: 60, unit: " kWh" },
          { label: "Your price to riders (₹/kWh)", value: pricePerKwh, setValue: setPricePerKwh, min: 10, max: 30, unit: "/kWh" },
        ].map(f => (
          <div key={f.label}>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-400">{f.label}</span>
              <span className="text-white font-semibold cw-figure">{f.value}{f.unit}</span>
            </div>
            <input type="range" min={f.min} max={f.max} value={f.value} onChange={e => f.setValue(Number(e.target.value))}
              className="w-full accent-[#22E07A]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl p-3" style={{ background: "rgba(74,222,128,0.08)" }}>
          <p className="text-slate-500 text-[10px] uppercase tracking-wider font-semibold">Your monthly share</p>
          <p className="text-emerald-400 font-black text-xl cw-figure mt-1">₹{Math.round(partnerShare).toLocaleString("en-IN")}</p>
        </div>
        <div className="rounded-xl p-3" style={{ background: "rgba(167,139,250,0.08)" }}>
          <p className="text-slate-500 text-[10px] uppercase tracking-wider font-semibold">ChargeWay's share</p>
          <p className="text-teal-300 font-black text-xl cw-figure mt-1">₹{Math.round(chargewayShare).toLocaleString("en-IN")}</p>
        </div>
      </div>
      <p className="text-slate-600 text-[11px] mt-4">
        Estimate only — riders also pay a separate platform fee that never comes out of your share, and your rate can be negotiated individually once you're a partner.
      </p>
    </div>
  );
};

// Franchise photo slots. Drop images named Franchise1.jpg, Franchise2.png, ... (jpg/jpeg/png/webp)
// into /Frontend (next to Logo.png) and they appear here automatically — no code change.
// With none present, nothing is rendered.
const FRANCHISE_IMAGES = Object.entries(
  import.meta.glob('../../../Franchise*.{jpg,jpeg,png,webp}', { eager: true, import: 'default' })
).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, src]) => src);

const Partner = () => {
  const [searchParams] = useSearchParams();
  const initialInterest = ENQUIRY_MODELS.includes(searchParams.get("model")) ? searchParams.get("model") : "franchise";
  // Deep link support: /partner#franchise (React Router doesn't scroll to hashes by itself).
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => clearTimeout(t);
  }, [hash]);

  const navigate = useNavigate();
  const [commissionPct, setCommissionPct] = useState(null);

  useEffect(() => {
    api.get("/platform-config/partner-terms").then(res => {
      if (res.ok) setCommissionPct(res.data.partnerCommissionPct);
    });
  }, []);

  const [form, setForm] = useState({ name: "", phone: "", email: "", state: "", city: "", investmentRange: INVESTMENT_RANGES[0], siteType: SITE_TYPES[0], notes: "", interest: initialInterest });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const update = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const submitLead = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = "Required";
    if (!/^[0-9+\-\s]{7,15}$/.test(form.phone.trim())) next.phone = "Enter a valid phone number";
    if (!emailRe.test(form.email.trim())) next.email = "Enter a valid email";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSending(true);
    const res = await api.post("/franchise-leads", form);
    setSending(false);
    if (res.ok) { setSent(true); toast.success("Got it — we'll be in touch."); }
    else toast.error(res.error || "Couldn't submit — please try again.");
  };

  return (
    <div className="min-h-screen bg-[#050807]">
      <MarketingNav />

      <section className="relative pt-40 pb-16 overflow-hidden">
        <img src={partnerHero} alt="A row of ChargeWay charging stations at night" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(5,8,7,0.7) 0%, rgba(5,8,7,0.9) 70%, #050807 100%)" }} />
        <div className="relative max-w-3xl mx-auto px-6 text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <h1 className="text-white font-display font-bold leading-[1.05] mb-4" style={{ fontSize: "clamp(2.25rem, 5vw, 3.25rem)" }}>
              Five ways to work with ChargeWay
            </h1>
            <p className="text-slate-300 text-lg leading-relaxed max-w-xl mx-auto">
              Own chargers, own land, or want to run a branded station? Each model is different on who owns the assets, who operates them, and how you earn. Pick the one that fits where you are today.
            </p>
          </motion.div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pb-8" aria-label="Business models">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {MODEL_KEYS.filter(k => k !== "owned").map(k => {
            const m = BUSINESS_MODELS[k];
            return (
              <div key={k} className="rounded-2xl p-6 border flex flex-col" data-testid={`model-card-${k}`}
                style={{ background: `${m.color}0d`, borderColor: `${m.color}38` }}>
                <span className="self-start text-xs font-bold px-3 py-1 rounded-full" style={{ background: `${m.color}26`, color: m.color }}>
                  {m.selfServe ? "⚡ Apply online" : "Enquire"}
                </span>
                <h2 className="text-white font-bold text-xl mt-4 mb-1">{m.label}</h2>
                <p className="text-sm font-semibold mb-3" style={{ color: m.color }}>"{m.statement}"</p>
                <p className="text-slate-300 text-sm leading-relaxed mb-4">{m.pitch}</p>
                <dl className="text-xs space-y-1.5 mb-5 text-slate-400">
                  <div className="flex gap-2"><dt className="text-slate-500 w-20 flex-shrink-0">Owns assets</dt><dd className="text-slate-200">{m.relationship.assetOwner}</dd></div>
                  <div className="flex gap-2"><dt className="text-slate-500 w-20 flex-shrink-0">Operates</dt><dd className="text-slate-200">{m.relationship.operator}</dd></div>
                  <div className="flex gap-2"><dt className="text-slate-500 w-20 flex-shrink-0">You earn</dt><dd className="text-slate-200">{m.earn}</dd></div>
                </dl>
                <p className="text-xs text-slate-500 mb-4">{m.next}</p>
                <div className="mt-auto">
                  {m.selfServe
                    ? <Btn onClick={() => navigate("/register?role=partner")} className="px-6 py-2.5 text-sm">List your charger</Btn>
                    : <button type="button" onClick={() => { setForm(f => ({ ...f, interest: k })); document.getElementById("enquire")?.scrollIntoView({ behavior: "smooth" }); }}
                        className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white border border-white/25 hover:bg-white/10 transition-all">Register interest</button>}
                </div>
              </div>
            );
          })}
          <div className="rounded-2xl p-6 border border-white/10 flex flex-col justify-center" style={{ background: "rgba(255,255,255,0.03)" }}>
            <h2 className="text-white font-bold text-lg mb-2">Just a driver?</h2>
            <p className="text-slate-400 text-sm leading-relaxed mb-4">You don't need to know any of this. Every station on ChargeWay books, checks in and pays the same way.</p>
            <div><Btn onClick={() => navigate("/register")} variant="ghost" className="px-6 py-2.5 text-sm">Create a rider account</Btn></div>
          </div>
        </div>
      </section>

      {/* Who owns / operates / sets the price — side by side. Straight from the model config. */}
      <section className="max-w-6xl mx-auto px-6 py-10" aria-label="Compare models">
        <h2 className="text-white font-bold text-2xl text-center mb-6">Know who owns it. Know who operates it. Know how it pays.</h2>
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="text-left text-xs text-slate-400 border-b border-white/10" style={{ background: "rgba(255,255,255,0.04)" }}>
                <th className="py-3 px-4 font-medium">&nbsp;</th>
                {MODEL_KEYS.map(k => <th key={k} className="py-3 px-4 font-semibold" style={{ color: BUSINESS_MODELS[k].color }}>{BUSINESS_MODELS[k].short}</th>)}
              </tr>
            </thead>
            <tbody>
              {[["Asset owner", "assetOwner"], ["Site owner", "siteOwner"], ["Operator", "operator"], ["Brand", "brand"], ["Pricing", "pricingOwner"], ["Maintenance", "maintenance"], ["Settlement", "settlement"]].map(([label, key]) => (
                <tr key={key} className="border-b border-white/5 last:border-0 align-top">
                  <th scope="row" className="py-3 px-4 text-left text-xs font-semibold text-slate-400 whitespace-nowrap">{label}</th>
                  {MODEL_KEYS.map(k => <td key={k} className="py-3 px-4 text-slate-300 text-xs">{BUSINESS_MODELS[k].relationship[key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500 mt-3 text-center">Commission, royalty and revenue-share percentages are agreed per station in a written agreement; none are fixed on this page.</p>
      </section>

      <section className="max-w-3xl mx-auto px-6 pb-6" aria-label="Charger setup guide">
        <details className="rounded-2xl border border-white/10 p-5" style={{ background: "rgba(255,255,255,0.03)" }}>
          <summary className="cursor-pointer text-white font-semibold">Not sure what to install? Try the setup guide <span className="text-slate-500 font-normal text-sm">· works for cars, vans, buses and trucks</span></summary>
          <div className="mt-5"><ChargerSetupGuide /></div>
        </details>
      </section>

      <section id="list-charger" className="max-w-6xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <div>
            <h2 className="text-page text-white mb-4">List Your Own Charger</h2>
            <p className="text-slate-300 text-sm leading-relaxed mb-6">
              For station owners who already have (or are independently sourcing and installing) their own charging
              hardware. You keep running it — ChargeWay brings the riders, the booking flow, PIN-verified check-in,
              and payment collection.
            </p>
            <div className="space-y-3 mb-8">
              {[
                { icon: "users", text: "Reach riders already using the ChargeWay app — no app of your own to build" },
                { icon: "invoices", text: "Transparent commission, shown up front and negotiable per station once you're on board" },
                { icon: "shield", text: "PIN check-in and admin review — every listing is vetted before it's public" },
                { icon: "analytics", text: "A manager dashboard for pricing, chargers, faults, and your real earnings" },
              ].map(f => (
                <div key={f.text} className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: "rgba(34,224,122,0.12)" }}>
                    <Icon name={f.icon} className="w-3.5 h-3.5 text-[#22E07A]" />
                  </div>
                  <p className="text-slate-300 text-sm pt-0.5">{f.text}</p>
                </div>
              ))}
            </div>
            <Btn onClick={() => navigate("/register?role=partner")} className="text-base px-7 py-3">
              Apply to List Your Charger
            </Btn>
            <p className="text-slate-500 text-xs mt-3">Free to apply. An admin reviews every application before it goes live.</p>
          </div>
          <EarningsEstimator commissionPct={commissionPct} />
        </div>
      </section>

      <section id="enquire" className="max-w-5xl mx-auto px-6 py-16">
        <span id="franchise" />
        <h2 className="text-page text-white text-center mb-3">Register interest</h2>
        <p className="text-slate-400 text-center max-w-2xl mx-auto mb-8">
          For {BUSINESS_MODELS[form.interest].short === "Franchise" ? "investors and operators" : form.interest === "siteHost" ? "site owners" : "asset owners"} exploring the{" "}
          <span className="text-white font-semibold">{BUSINESS_MODELS[form.interest].label}</span> model. We review each enquiry personally.
          ChargeWay does not manufacture charging equipment yet; where hardware is needed it would come through OEM partnerships.
        </p>

        {FRANCHISE_IMAGES.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10" data-testid="franchise-gallery">
            {FRANCHISE_IMAGES.slice(0, 6).map((src, i) => (
              <img key={src} src={src} alt={`ChargeWay franchise station ${i + 1}`} loading="lazy" decoding="async"
                className="w-full h-48 object-cover rounded-2xl border border-white/10" />
            ))}
          </div>
        )}

        <div className="p-5 rounded-2xl mb-10 max-w-2xl mx-auto" style={{ background: "rgba(45,212,191,0.08)", border: "1px solid rgba(45,212,191,0.25)" }}>
          <p className="font-semibold text-sm mb-1" style={{ color: "#5EEAD4" }}>🚧 Being upfront about where this stands</p>
          <p className="text-slate-300 text-sm leading-relaxed">
            ChargeWay doesn't manufacture or sell charging hardware ourselves today. We're building partnerships
            with hardware manufacturers to offer a complete turnkey station — site assessment, installation, and
            ChargeWay branding — the way our "List Your Own Charger" path already works for people who source
            their own equipment. Register your interest below and we'll contact you directly as this becomes
            available, with no obligation.
          </p>
        </div>

        <div className="max-w-3xl mx-auto"><PartnerInquiryForm interest={form.interest} onInterestChange={(k) => setForm(f => ({ ...f, interest: k }))} /></div>
      </section>

      <MarketingFooter />
    </div>
  );
};

export default Partner;

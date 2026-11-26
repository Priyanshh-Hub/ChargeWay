import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import Icon from '../ui/Icon';
import { Btn, InputField } from '../ui/index';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { BrandBtn, GhostBtn, Eyebrow, Reveal, Container, SectionHead } from './brand';
import SavingsCalculator from '../shared/SavingsCalculator';
import { VEHICLE_CLASSES, rememberInterest } from '../../config/vehicleClasses';
import { BUSINESS_MODELS } from '../../config/businessModels';

const WHO = [
  { cls: "bus",   t: "Bus operators",         d: "City, intercity and staff buses. Overnight depot charging plus top-ups on route." },
  { cls: "truck", t: "Trucks & logistics",    d: "Corridor hubs on the highway and charging at your own yard, with bays built for long vehicles." },
  { cls: "van",   t: "Last-mile & delivery",  d: "Vans and light commercial vehicles that run all day and need to be back on the road fast." },
];

const FEATURES = [
  { icon: "fleet",    t: "One account, every vehicle", d: "Add your whole fleet. Book up to 25 vehicles at once, one booking per vehicle." },
  { icon: "check",    t: "Bays that fit",              d: "Heavy bays are reserved for buses and trucks, with length, height clearance and drive-through shown before you arrive." },
  { icon: "invoices", t: "GST invoices to your company", d: "Your company name and GSTIN go on every invoice, ready for your accounts team." },
  { icon: "analytics", t: "Cost per km, per vehicle",  d: "See what each bus or truck really costs to run, from your own charging history." },
  { icon: "route",    t: "Trip planner",               d: "Work out how many charging stops a journey needs and which stations can take your vehicle." },
  { icon: "wallet",   t: "Pay for energy delivered",   d: "Stop a session early and you pay only for the energy delivered. No idle-time surprises." },
];

// Honest about how depots work: a fleet's own depot is a partner-model conversation, not a separate product.
const DEPOT = [
  { k: "managed", t: "You own the chargers", d: "We operate your depot: monitoring, scheduling, support and maintenance coordination." },
  { k: "siteHost", t: "You have the land", d: "If the site qualifies, we install and operate the charging, and you earn a share from other fleets and riders using it." },
  { k: "franchise", t: "You want to run it as a business", d: "Operate a Chargeway-branded heavy-vehicle hub under our standards." },
];

const TYPES = [["bus", "Buses"], ["truck", "Trucks"], ["van", "Vans"]];
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Fleets = () => {
  const navigate = useNavigate();
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => clearTimeout(t);
  }, [hash]);
  const [form, setForm] = useState({ name: "", company: "", phone: "", email: "", city: "", fleetSize: "", gridCapacityKw: "", notes: "", vehicleTypes: ["bus"] });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const toggle = (k) => setForm(f => ({ ...f, vehicleTypes: f.vehicleTypes.includes(k) ? f.vehicleTypes.filter(x => x !== k) : [...f.vehicleTypes, k] }));
  const start = (cls) => { rememberInterest(cls); navigate("/register?account=fleet&type=" + (cls === "truck" ? "logistics" : cls === "van" ? "lastMile" : "bus")); };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = "Required";
    if (!form.company.trim()) next.company = "Required";
    if (!/^[0-9+\-\s]{7,15}$/.test(form.phone.trim())) next.phone = "Enter a valid phone number";
    if (!emailRe.test(form.email.trim())) next.email = "Enter a valid email";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSending(true);
    const res = await api.post("/franchise-leads", {
      interest: "fleet", name: form.name, company: form.company, phone: form.phone, email: form.email, city: form.city,
      vehicleFocus: form.vehicleTypes.some(t => t === "bus" || t === "truck") ? (form.vehicleTypes.includes("van") ? "both" : "heavy") : "cars",
      vehicleTypes: form.vehicleTypes, fleetSize: form.fleetSize || undefined, gridCapacityKw: form.gridCapacityKw || undefined, notes: form.notes,
    });
    setSending(false);
    if (res.ok) { setSent(true); toast.success("Got it. We'll be in touch."); } else toast.error(res.error || "Couldn't submit. Please try again.");
  };

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)", color: "var(--ink)" }}>
      <MarketingNav />

      <section className="relative pt-32 pb-20 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(60% 50% at 15% 0%, rgba(245,184,61,0.12), transparent 70%), radial-gradient(50% 45% at 100% 30%, rgba(18,182,232,0.12), transparent 70%)" }} />
        <Container className="relative">
          <Reveal className="max-w-3xl">
            <Eyebrow className="mb-4">ChargeWay for Fleets</Eyebrow>
            <h1 className="font-display font-black text-white leading-[1.02] tracking-tight text-[clamp(40px,6.5vw,88px)]">Keep every bus, truck and van <span className="cw-grad-text">on the road.</span></h1>
            <p className="text-slate-300 text-lg md:text-xl mt-6 leading-relaxed max-w-2xl">Charging built around schedules: bays that fit big vehicles, bookings for the whole fleet, and invoices your accounts team can use.</p>
            <div className="flex gap-3 flex-wrap mt-9">
              <BrandBtn size="lg" onClick={() => start("bus")}>Create a fleet account</BrandBtn>
              <GhostBtn size="lg" onClick={() => document.getElementById("depot")?.scrollIntoView({ behavior: "smooth" })}>I need a depot</GhostBtn>
            </div>
          </Reveal>
        </Container>
      </section>

      <section className="py-20 border-t border-white/10">
        <Container>
          <SectionHead eyebrow="Who it's for" title="Built for vehicles that work for a living" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {WHO.map((w, i) => { const c = VEHICLE_CLASSES[w.cls]; return (
              <Reveal key={w.cls} delay={i * 0.08}>
                <button type="button" onClick={() => start(w.cls)} className="h-full w-full text-left rounded-3xl p-7 border border-white/12 transition-all hover:-translate-y-1" style={{ background: "rgba(255,255,255,0.035)", borderTop: `3px solid ${c.color}` }}>
                  <span className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4" style={{ background: `${c.color}22` }}><Icon name={c.icon} className="w-6 h-6" style={{ color: c.color }} /></span>
                  <h3 className="text-white font-black text-xl">{w.t}</h3>
                  <p className="text-slate-300 text-[15px] mt-2 leading-relaxed">{w.d}</p>
                  <span className="inline-block mt-5 text-sm font-bold" style={{ color: c.color }}>Start with {c.plural.toLowerCase()} →</span>
                </button>
              </Reveal>); })}
          </div>
        </Container>
      </section>

      <section className="py-20 border-t border-white/10" style={{ background: "rgba(255,255,255,0.02)" }}>
        <Container>
          <SectionHead eyebrow="What you get" title="Everything a fleet needs, in one place" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f, i) => (
              <Reveal key={f.t} delay={i * 0.05}>
                <div className="h-full rounded-3xl p-6 border border-white/10" style={{ background: "rgba(255,255,255,0.03)" }}>
                  <span className="w-11 h-11 rounded-xl flex items-center justify-center mb-4" style={{ background: "rgba(31,224,143,0.12)" }}><Icon name={f.icon} className="w-5 h-5" style={{ color: "var(--brand-green)" }} /></span>
                  <h3 className="text-white font-bold text-lg">{f.t}</h3>
                  <p className="text-slate-300 text-[15px] mt-2 leading-relaxed">{f.d}</p>
                </div>
              </Reveal>))}
          </div>
        </Container>
      </section>

      <section className="py-20 border-t border-white/10">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <Reveal className="lg:col-span-5">
              <SectionHead eyebrow="Run the numbers" title="What could switching save?" sub="Fuel against electricity only. Change any number to match your routes and local prices." className="!mb-0" />
            </Reveal>
            <Reveal delay={0.1} className="lg:col-span-7"><SavingsCalculator initialClass="bus" vehicles={10} /></Reveal>
          </div>
        </Container>
      </section>

      <section id="depot" className="py-20 border-t border-white/10" style={{ background: "rgba(255,255,255,0.02)" }}>
        <Container>
          <SectionHead eyebrow="Your own depot" title="Want charging at your yard?" sub="Depot charging is one of our partner models, not a separate product. Pick the one that matches who owns and who runs it." />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {DEPOT.map((d, i) => { const m = BUSINESS_MODELS[d.k]; return (
              <Reveal key={d.k} delay={i * 0.08}>
                <div className="h-full rounded-3xl p-7 border border-white/12" style={{ background: "rgba(255,255,255,0.035)", borderTop: `3px solid ${m.color}` }}>
                  <p className="text-xs font-bold uppercase tracking-widest" style={{ color: m.color }}>{m.label}</p>
                  <h3 className="text-white font-black text-xl mt-2">{d.t}</h3>
                  <p className="text-slate-300 text-[15px] mt-2 leading-relaxed">{d.d}</p>
                  <button type="button" onClick={() => navigate(`/partner?model=${d.k}#enquire`)} className="mt-5 text-sm font-bold" style={{ color: m.color }}>Compare this model →</button>
                </div>
              </Reveal>); })}
          </div>
          <p className="text-xs text-slate-500 mt-6">Buses and trucks usually need a dedicated high-power connection and space to manoeuvre. We start with a site evaluation, and nothing is installed without a written agreement.</p>
        </Container>
      </section>

      <section id="enquire" className="py-20 border-t border-white/10">
        <Container className="max-w-2xl">
          <h2 className="font-display font-black text-white text-4xl tracking-tight text-center">Tell us about your fleet</h2>
          <p className="text-slate-400 text-center mt-3 mb-8">We review each enquiry personally and reply directly. No obligation.</p>
          {sent ? (
            <div className="rounded-3xl p-8 text-center border border-white/10" style={{ background: "rgba(31,224,143,0.06)" }}>
              <p className="text-white font-bold text-lg">Thanks, we have your details.</p>
              <p className="text-slate-400 text-sm mt-2">While you wait, you can already create a fleet account and add your vehicles.</p>
              <div className="mt-5"><BrandBtn onClick={() => start(form.vehicleTypes[0] || "bus")}>Create a fleet account</BrandBtn></div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4 rounded-3xl p-6 sm:p-8 border border-white/10" style={{ background: "rgba(255,255,255,0.03)" }}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <InputField label="Your name" value={form.name} onChange={set("name")} error={errors.name} placeholder="Your name" />
                <InputField label="Company" value={form.company} onChange={set("company")} error={errors.company} placeholder="Metro City Transit" />
                <InputField label="Phone" value={form.phone} onChange={set("phone")} error={errors.phone} placeholder="10-digit number" />
                <InputField label="Email" type="email" value={form.email} onChange={set("email")} error={errors.email} placeholder="you@company.com" />
                <InputField label="City" value={form.city} onChange={set("city")} placeholder="e.g. Pune" />
                <InputField label="Vehicles in your fleet" type="number" value={form.fleetSize} onChange={set("fleetSize")} placeholder="e.g. 40" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-300 mb-2">What do you run?</p>
                <div className="flex gap-2 flex-wrap">
                  {TYPES.map(([k, l]) => { const on = form.vehicleTypes.includes(k), c = VEHICLE_CLASSES[k]; return (
                    <button key={k} type="button" onClick={() => toggle(k)} aria-pressed={on} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border"
                      style={{ borderColor: on ? c.color : "rgba(255,255,255,0.12)", background: on ? `${c.color}1f` : "transparent", color: on ? c.color : "#94a3b8" }}><Icon name={c.icon} className="w-4 h-4" />{l}</button>); })}
                </div>
              </div>
              <InputField label="Power available at your depot, in kW (if you know)" type="number" value={form.gridCapacityKw} onChange={set("gridCapacityKw")} placeholder="e.g. 500" />
              <textarea rows={3} value={form.notes} onChange={set("notes")} placeholder="Routes, schedules, anything else we should know (optional)"
                className="w-full rounded-xl px-4 py-2.5 text-white text-sm outline-none border resize-none" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              <Btn type="submit" loading={sending} className="w-full sm:w-auto px-8">Send enquiry</Btn>
            </form>
          )}
        </Container>
      </section>

      <MarketingFooter />
    </div>
  );
};

export default Fleets;

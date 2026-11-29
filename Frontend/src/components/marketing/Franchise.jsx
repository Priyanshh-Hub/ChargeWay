import React, { useState, useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { Btn } from '../ui/index';
import Icon from '../ui/Icon';
import usePageMeta from '../../hooks/usePageMeta';
import PartnerInquiryForm from './PartnerInquiryForm';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Wrap, Reveal, Photo, PageHero, SectionTitle, Faq, BetaNote, SupportBlock, GREEN } from './Shared';
import { FRANCHISE_FORMATS, FRANCHISE_FAQ } from '../../config/siteConfig';
import imgFlag from '../../assets/Reference5.webp';
import imgRow from '../../assets/Reference2.webp';
import imgUnit from '../../assets/Background2.webp';
import imgHero from '../../assets/Background.webp';

const AUDIENCE = [
  ["Landowners", "Turn parking or spare land into a charging stop."],
  ["Fuel station owners", "Add EV bays and keep drivers on your forecourt."],
  ["Highway food courts", "Drivers wait 20 to 40 minutes. Give them a reason to stay."],
  ["Malls and offices", "Visitors stay for hours, so AC charging pays for itself in footfall."],
  ["Investors", "Back a vetted site and receive a statement each cycle."],
];
const JOURNEY = [
  ["Register your site", "Tell us where it is and how much power you have."],
  ["Site survey", "We check access, traffic, load and space, then recommend a format."],
  ["Agreement", "Your revenue share, settlement cycle and who pays for what, in writing."],
  ["Install and test", "Certified technicians install and commission the chargers."],
  ["Go live", "Approved by Admin, listed on the map, open for booking."],
  ["Earn and track", "Dashboard, fault reports and settlement statements."],
];
const TRAFFIC = { quiet: { label: "Quiet", mult: 0.6 }, likely: { label: "Likely", mult: 1 }, busy: { label: "Busy", mult: 1.5 } };
const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const Franchise = () => {
  usePageMeta("Own an EV charging station", "Franchise a ChargeWay charging station. Compare formats, estimate your earnings and register your site.");

  // calculator
  const [fmt, setFmt] = useState("essential");
  const [traffic, setTraffic] = useState("likely");
  const [price, setPrice] = useState(18);
  const [elec, setElec] = useState(8);
  const [sharePct, setSharePct] = useState(null);
  useEffect(() => { api.get("/platform-config/partner-terms").then(r => { if (r.ok) setSharePct(r.data.partnerCommissionPct); }); }, []);

  const f = FRANCHISE_FORMATS.find(x => x.key === fmt);
  const calc = useMemo(() => {
    // Planning model: sessions/day scale with bays; kWh/session is a typical mix. All three are assumptions shown on screen.
    const sessionsPerBay = 3.2 * TRAFFIC[traffic].mult, kwhPerSession = 22;
    const sessions = f.bays * sessionsPerBay;
    const monthKwh = sessions * kwhPerSession * 30;
    const revenue = monthKwh * price, power = monthKwh * elec, afterPower = revenue - power;
    const cw = sharePct != null ? afterPower * (sharePct / 100) : null;
    const yours = cw != null ? afterPower - cw : null;
    const months = yours && yours > 0 ? (f.capexLakh * 100000) / yours : null;
    return { sessions, monthKwh, revenue, power, afterPower, cw, yours, months };
  }, [f, traffic, price, elec, sharePct]);

  return (
    <div className="min-h-screen bg-[#050807] text-white overflow-x-hidden">
      <MarketingNav />
      <PageHero image={imgHero} pos="70% center" title="Own a charging station." outline="We run it."
        lead="Pick a format, see what it could earn, and register your site. ChargeWay installs, operates and supports it, and you receive a settlement statement each cycle.">
        <Btn onClick={() => document.getElementById("register")?.scrollIntoView({ behavior: "smooth" })} className="px-8 py-3.5 text-base">Register your site</Btn>
        <button onClick={() => document.getElementById("calculator")?.scrollIntoView({ behavior: "smooth" })} className="px-8 py-3.5 rounded-xl text-base border border-white/25 hover:bg-white/5">Estimate earnings</button>
      </PageHero>

      <Wrap className="pb-8"><BetaNote>Beta: format prices and the earnings model are <b>indicative</b>, before GST, and are replaced by a written quote after your site survey. Nothing here is a guarantee of income.</BetaNote></Wrap>

      {/* who */}
      <Wrap className="py-16">
        <SectionTitle title="Who it's for" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {AUDIENCE.map(([t, d], i) => <Reveal key={t} delay={i * 0.05}><div className="h-full rounded-2xl border border-white/10 p-5" style={{ background: "rgba(255,255,255,0.025)" }}><h3 className="text-lg mb-1.5">{t}</h3><p className="text-slate-400 text-sm leading-relaxed">{d}</p></div></Reveal>)}
        </div>
      </Wrap>

      {/* split: you own, we run */}
      <Wrap className="py-12">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <Reveal><SectionTitle title="You bring the site. We bring the network." />
            <ul className="space-y-3">{["Your station appears on the ChargeWay map and app.", "Riders book, pay and check in with a PIN.", "Open faults are tracked, and fix times are recorded.", "Time-of-use pricing and invoices run automatically.", "Statements show energy revenue, our share and what is owed to you."].map(x => (
              <li key={x} className="flex gap-3 text-slate-200"><Icon name="check" className="w-4 h-4 mt-1.5 flex-shrink-0" style={{ color: GREEN }} />{x}</li>))}</ul></Reveal>
          <Reveal delay={0.1}><Photo src={imgFlag} alt="A ChargeWay canopy station at night" pos="center 50%" /></Reveal>
        </div>
      </Wrap>

      {/* formats */}
      <Wrap className="py-16">
        <SectionTitle title="Four formats" sub="Choose by footfall and the load your site can supply." />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FRANCHISE_FORMATS.map((x, i) => (
            <Reveal key={x.key} delay={i * 0.06}>
              <div className="h-full rounded-3xl border p-6 flex flex-col" style={{ borderColor: x.popular ? "rgba(34,224,122,0.55)" : "rgba(255,255,255,0.1)", background: x.popular ? "linear-gradient(160deg, rgba(34,224,122,0.1), rgba(255,255,255,0.02))" : "rgba(255,255,255,0.025)" }}>
                {x.popular && <span className="self-start text-[11px] px-2.5 py-1 rounded-full mb-3" style={{ background: "rgba(34,224,122,0.18)", color: GREEN }}>Most chosen for highways</span>}
                <h3 className="text-2xl">{x.name}</h3>
                <p className="cw-figure text-3xl mt-3" style={{ color: GREEN }}>₹{x.capexLakh}L</p>
                <p className="text-[11px] text-slate-500 mb-4">indicative, before GST</p>
                <p className="text-sm text-slate-300 mb-4">{x.bays} bays · up to {x.kwTotal} kW</p>
                <ul className="space-y-1.5 text-sm text-slate-400 mb-5 flex-1">{x.includes.map(i2 => <li key={i2}>{i2}</li>)}</ul>
                <p className="text-xs text-slate-500 border-t border-white/10 pt-3">Fits: {x.fit}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Wrap>

      {/* calculator */}
      <section id="calculator" className="py-20 border-y border-white/5" style={{ background: "#040706" }}>
        <Wrap>
          <SectionTitle title="Estimate your earnings" sub="A planning model with its assumptions shown, not a promise." />
          <div className="grid lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-6">
              <div><p className="text-sm text-slate-300 mb-2">Format</p>
                <div className="grid grid-cols-2 gap-2">{FRANCHISE_FORMATS.map(x => <button key={x.key} onClick={() => setFmt(x.key)} aria-pressed={fmt === x.key} className="rounded-xl py-2.5 text-sm border" style={{ borderColor: fmt === x.key ? GREEN : "rgba(255,255,255,0.12)", color: fmt === x.key ? GREEN : "#cbd5e1", background: fmt === x.key ? "rgba(34,224,122,0.08)" : "transparent" }}>{x.name} · ₹{x.capexLakh}L</button>)}</div></div>
              <div><p className="text-sm text-slate-300 mb-2">How busy is the location?</p>
                <div className="grid grid-cols-3 gap-2">{Object.entries(TRAFFIC).map(([k, t]) => <button key={k} onClick={() => setTraffic(k)} aria-pressed={traffic === k} className="rounded-xl py-2.5 text-sm border" style={{ borderColor: traffic === k ? GREEN : "rgba(255,255,255,0.12)", color: traffic === k ? GREEN : "#cbd5e1", background: traffic === k ? "rgba(34,224,122,0.08)" : "transparent" }}>{t.label}</button>)}</div></div>
              {[["Selling price (₹ per kWh)", price, setPrice, 5, 40], ["Electricity cost (₹ per kWh)", elec, setElec, 3, 20]].map(([l, v, fn, lo, hi]) => (
                <label key={l} className="block"><span className="text-sm text-slate-300 flex justify-between"><span>{l}</span><span className="cw-figure text-white">₹{v}</span></span>
                  <input type="range" min={lo} max={hi} value={v} onChange={e => fn(+e.target.value)} className="w-full mt-2 accent-[#22E07A]" /></label>))}
            </div>
            <div className="lg:col-span-7">
              <div className="rounded-3xl border border-white/10 p-7" style={{ background: "rgba(255,255,255,0.03)" }} aria-live="polite">
                <p className="text-slate-400 text-sm">Estimated monthly amount for you</p>
                <p className="cw-figure text-5xl my-2" style={{ color: GREEN }}>{calc.yours != null ? inr(calc.yours) : inr(calc.afterPower)}</p>
                <p className="text-xs text-slate-500 mb-6">{calc.yours != null ? `after electricity and ChargeWay's ${sharePct}% share` : "after electricity, before ChargeWay's share (share not loaded)"}</p>
                <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
                  {[["Sessions per day", calc.sessions.toFixed(1)], ["Energy per month", `${Math.round(calc.monthKwh).toLocaleString("en-IN")} kWh`], ["Charging revenue", inr(calc.revenue)], ["Electricity cost", `−${inr(calc.power)}`], ["Chargeway share", calc.cw != null ? `−${inr(calc.cw)}` : "–"], ["Payback", calc.months ? `${calc.months.toFixed(0)} months` : "–"]].map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-white/5 pb-2"><dt className="text-slate-400">{k}</dt><dd className="cw-figure">{v}</dd></div>))}
                </dl>
                <p className="text-[11px] text-slate-500 mt-5 leading-relaxed">Assumptions: about 3.2 sessions per bay per day at "likely" traffic (0.6× quiet, 1.5× busy), 22 kWh per session, 30 days a month. Excludes site rent, staff, taxes, ramp-up time and any charger downtime. Real usage varies widely by location.</p>
              </div>
            </div>
          </div>
        </Wrap>
      </section>

      {/* journey */}
      <Wrap className="py-20">
        <SectionTitle title="From first enquiry to first session" />
        <ol className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {JOURNEY.map(([t, d], i) => <Reveal key={t} delay={i * 0.05}><li className="h-full flex gap-5 rounded-2xl border border-white/10 p-6 list-none" style={{ background: "rgba(255,255,255,0.025)" }}>
            <span aria-hidden="true" className="cw-outline text-5xl leading-none w-9 flex-shrink-0">{i + 1}</span><div><h3 className="text-lg mb-1">{t}</h3><p className="text-slate-400 text-sm leading-relaxed">{d}</p></div></li></Reveal>)}
        </ol>
      </Wrap>

      {/* faq */}
      <Wrap className="pb-20"><div className="grid lg:grid-cols-12 gap-10"><div className="lg:col-span-4"><SectionTitle title="Questions owners ask" /><Photo src={imgUnit} alt="A ChargeWay DC charger" ratio="aspect-[4/5]" className="hidden lg:block" /></div><div className="lg:col-span-8"><Faq items={FRANCHISE_FAQ} /></div></div></Wrap>

      {/* register */}
      <section id="register" className="py-20 border-t border-white/5" style={{ background: "#040706" }}>
        <Wrap>
          <div className="grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4"><SectionTitle title="Register your site" sub="A first review is free and has no obligation. We reply by email or phone." /><Photo src={imgRow} alt="Row of ChargeWay stations" ratio="aspect-[4/5]" className="hidden lg:block" /></div>
            <div className="lg:col-span-8">
              <PartnerInquiryForm interest="franchise" lockModel />
            </div>
          </div>
        </Wrap>
      </section>
      <SupportBlock />
      <MarketingFooter />
    </div>
  );
};

export default Franchise;

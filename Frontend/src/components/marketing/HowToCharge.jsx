import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Btn } from '../ui/index';
import usePageMeta from '../../hooks/usePageMeta';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Wrap, Reveal, Photo, PageHero, SectionTitle, Faq, SupportBlock, GREEN } from './Shared';
import { RIDER_FAQ, CHARGER_TYPES } from '../../config/siteConfig';
import imgHero from '../../assets/Reference2.webp';
import imgPlug from '../../assets/Reference1.webp';

const STEPS = [
  ["Find a station", "Open the map, pick a station and check its connectors, price and free chargers."],
  ["Reserve a slot", "Choose a charger and time. Pay by UPI now, or choose cash at the station where offered."],
  ["Drive there", "Your slot is held for you. Keep your check-in PIN from the booking."],
  ["Check in", "Show the PIN to station staff. Your session starts at that moment."],
  ["Plug in and charge", "Plug the connector in. Follow the live session screen for energy, time and cost."],
  ["Unplug and go", "End the session in the app. You get an invoice, and you pay only for what you used."],
];
const TIPS = [
  "Check the connector on the station page matches your car before you leave.",
  "Never pull a connector out during a DC fast session. End it in the app or on the charger first.",
  "Keep cables off the ground and out of walkways when you finish.",
  "Don't use a charger with visible damage. Report it from the station page.",
  "Don't leave the car in the bay once charging is done. Move on so the next driver can use it.",
];

const HowToCharge = () => {
  usePageMeta("How to charge your EV", "A step-by-step guide to finding, booking and using a ChargeWay charger, with connector basics and safety tips.");
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-[#050807] text-white overflow-x-hidden">
      <MarketingNav />
      <PageHero image={imgHero} title="Charging, step by step." lead="Never charged in public before? Here is the whole thing, from the map to the invoice.">
        <Btn onClick={() => navigate("/chargers")} className="px-8 py-3.5 text-base">Find a charger</Btn>
        <button onClick={() => navigate("/register")} className="px-8 py-3.5 rounded-xl border border-white/25 hover:bg-white/5">Create a free account</button>
      </PageHero>

      <Wrap className="py-12">
        <ol className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {STEPS.map(([t, d], i) => <Reveal key={t} delay={i * 0.05}><li className="h-full list-none rounded-3xl border border-white/10 p-7" style={{ background: "rgba(255,255,255,0.025)" }}>
            <span aria-hidden="true" className="cw-outline block text-6xl">{i + 1}</span><h3 className="text-xl mt-3 mb-2">{t}</h3><p className="text-slate-400 text-sm leading-relaxed">{d}</p></li></Reveal>)}
        </ol>
      </Wrap>

      <Wrap className="py-16">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div><SectionTitle title="Pick the right connector" sub="Your car decides what fits and how fast it can charge." />
            <div className="space-y-3">{CHARGER_TYPES.map(c => (
              <div key={c.n} className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 p-4"><div><p className="text-lg">{c.n} <span className="text-slate-500 text-sm">· {c.conn}</span></p><p className="text-xs text-slate-500">{c.best}</p></div><p className="cw-figure" style={{ color: GREEN }}>{c.kw}</p></div>))}</div></div>
          <Reveal><Photo src={imgPlug} alt="A charging connector plugged into an EV" pos="center 35%" /></Reveal>
        </div>
      </Wrap>

      <Wrap className="py-8">
        <SectionTitle title="Charging safely" />
        <ul className="grid md:grid-cols-2 gap-x-10 gap-y-3 max-w-4xl">{TIPS.map(t => <li key={t} className="text-slate-300 border-l-2 pl-4" style={{ borderColor: GREEN }}>{t}</li>)}</ul>
      </Wrap>

      <Wrap className="py-16"><div className="grid lg:grid-cols-12 gap-10"><div className="lg:col-span-4"><SectionTitle title="Rider questions" /></div><div className="lg:col-span-8"><Faq items={RIDER_FAQ} /></div></div></Wrap>
      <SupportBlock />
      <MarketingFooter />
    </div>
  );
};
export default HowToCharge;

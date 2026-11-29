import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Btn } from '../ui/index';
import usePageMeta from '../../hooks/usePageMeta';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Wrap, Reveal, PageHero, SectionTitle, BetaNote, SupportBlock, GREEN } from './Shared';
import imgHero from '../../assets/Reference3.webp';

// Guidance only: a simple rule-of-thumb advisor, not an engineering design.
// It maps "how long do cars stay?" and "how much spare power?" to a charger class and a business model.
const DWELL = [["Under 1 hour", 0.5], ["1 to 4 hours", 2.5], ["Overnight / all day", 10]];
const LOAD = [["Under 15 kW", 10], ["15 to 60 kW", 40], ["60 kW or more", 100]];

const advise = (dwell, load, owns) => {
  let charger, why;
  if (dwell >= 10) { charger = "Socket or 7.4 kW AC"; why = "Cars stay long enough that slow charging fills them, and it costs the least to install."; }
  else if (dwell >= 2) { charger = load >= 40 ? "11 to 22 kW AC" : "7.4 kW AC"; why = "A few hours of parking is plenty for AC. DC would be more than you need."; }
  else if (load >= 100) { charger = "DC fast, 60 kW or more"; why = "Short stays need speed, and you have the power to supply it."; }
  else if (load >= 40) { charger = "DC fast, about 30 to 60 kW"; why = "Short stays need DC. Your spare load limits how fast it can be."; }
  else { charger = "22 kW AC, and ask about a load upgrade"; why = "Short stays suit DC, but your spare load is low. A load upgrade may be needed first."; }
  const model = owns === "host" ? ["siteHost", "Site host: you provide the space, ChargeWay installs and operates, and you earn a revenue share."]
    : owns === "own" ? ["managed", "Managed: you own the equipment, ChargeWay operates it for a fee."]
    : ["franchise", "Franchise: you invest in a ChargeWay-branded station that ChargeWay helps operate."];
  return { charger, why, model };
};

const SetUpCharger = () => {
  usePageMeta("Set up a charger", "Work out which charger and ChargeWay model suit your site, then start a site assessment.");
  const navigate = useNavigate();
  const [dwell, setDwell] = useState(2.5), [load, setLoad] = useState(40), [owns, setOwns] = useState("host");
  const r = advise(dwell, load, owns);
  const Seg = ({ opts, val, set, label }) => (
    <fieldset><legend className="text-sm text-slate-300 mb-2">{label}</legend>
      <div className="flex flex-wrap gap-2">{opts.map(([l, v]) => <button key={l} type="button" onClick={() => set(v)} aria-pressed={val === v} className="rounded-xl px-4 py-2.5 text-sm border" style={{ borderColor: val === v ? GREEN : "rgba(255,255,255,0.12)", color: val === v ? GREEN : "#cbd5e1", background: val === v ? "rgba(34,224,122,0.08)" : "transparent" }}>{l}</button>)}</div></fieldset>
  );
  return (
    <div className="min-h-screen bg-[#050807] text-white overflow-x-hidden">
      <MarketingNav />
      <PageHero image={imgHero} title="Set up a charger" outline="on your site." lead="Answer three questions and see which charger class and which ChargeWay model fit, then start a site assessment." />
      <Wrap className="pb-8"><BetaNote>This is a rule of thumb to help you decide, not an engineering design. A site survey confirms what is actually possible.</BetaNote></Wrap>
      <Wrap className="py-10">
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="space-y-7 rounded-3xl border border-white/10 p-7" style={{ background: "rgba(255,255,255,0.03)" }}>
            <Seg label="How long do vehicles usually stay?" opts={DWELL} val={dwell} set={setDwell} />
            <Seg label="How much spare electrical load do you have?" opts={LOAD} val={load} set={setLoad} />
            <Seg label="What do you want to do?" opts={[["Host chargers on my site", "host"], ["Own the chargers, have you run them", "own"], ["Invest in a branded station", "invest"]]} val={owns} set={setOwns} />
          </div>
          <div className="rounded-3xl border p-7 flex flex-col" style={{ borderColor: "rgba(34,224,122,0.4)", background: "linear-gradient(160deg, rgba(34,224,122,0.08), rgba(255,255,255,0.02))" }} aria-live="polite">
            <p className="text-slate-400 text-sm">Suggested charger</p><p className="text-3xl mt-1" style={{ color: GREEN }}>{r.charger}</p><p className="text-slate-300 mt-2 mb-6">{r.why}</p>
            <p className="text-slate-400 text-sm">Suggested model</p><p className="text-slate-200 mt-1 flex-1">{r.model[1]}</p>
            <div className="flex flex-wrap gap-3 mt-6">
              <Btn onClick={() => navigate(r.model[0] === "franchise" ? "/franchise#register" : `/partner?model=${r.model[0]}#enquire`)} className="px-7 py-3">Start a site assessment</Btn>
              <button onClick={() => navigate("/partner")} className="px-7 py-3 rounded-xl border border-white/25 hover:bg-white/5">Compare all models</button>
            </div>
          </div>
        </div>
      </Wrap>
      <Wrap className="py-16">
        <SectionTitle title="What we'll ask for" sub="Having these ready makes the first review quick." />
        <ul className="grid sm:grid-cols-2 gap-x-10 gap-y-3 max-w-3xl">{["Site address and a map pin", "Photos of the parking or land", "Sanctioned electrical load and spare capacity", "Number of bays you can dedicate", "Opening hours and who is on site", "Proof you own or lease the site"].map(x => <li key={x} className="border-l-2 pl-4 text-slate-300" style={{ borderColor: GREEN }}>{x}</li>)}</ul>
      </Wrap>
      <SupportBlock /><MarketingFooter />
    </div>
  );
};
export default SetUpCharger;

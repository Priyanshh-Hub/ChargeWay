import React from 'react';
import { useNavigate } from 'react-router-dom';
import usePageMeta from '../../hooks/usePageMeta';
import { Btn } from '../ui/index';
import Icon from '../ui/Icon';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Wrap, Reveal, PageHero, SectionTitle, BetaNote, Faq, SupportBlock, GREEN } from './Shared';
import { FLEET_PLANS, STATION_PLANS } from '../../config/siteConfig';
import { BUSINESS_MODELS, MODEL_KEYS } from '../../config/businessModels';
import imgHero from '../../assets/Reference4.webp';

const PlanCards = ({ plans, onPick, cols }) => (
  <div className={`grid gap-5 ${cols}`}>
    {plans.map((p, i) => (
      <Reveal key={p.key} delay={i * 0.06}>
        <div className="h-full rounded-3xl border p-7 flex flex-col" style={{ borderColor: p.popular ? "rgba(34,224,122,0.55)" : "rgba(255,255,255,0.1)", background: p.popular ? "linear-gradient(160deg, rgba(34,224,122,0.1), rgba(255,255,255,0.02))" : "rgba(255,255,255,0.025)" }}>
          {p.popular && <span className="self-start text-[11px] px-2.5 py-1 rounded-full mb-3" style={{ background: "rgba(34,224,122,0.18)", color: GREEN }}>Most chosen</span>}
          <h3 className="text-2xl">{p.label}</h3>
          <p className="cw-figure text-4xl mt-3" style={{ color: GREEN }}>{p.price ? `₹${p.price.toLocaleString("en-IN")}` : "Free"}<span className="text-sm text-slate-500">{p.price ? " / month" : ""}</span></p>
          {p.price > 0 && <p className="text-[11px] text-slate-500 mt-1">indicative, before GST</p>}
          <ul className="space-y-2.5 text-sm text-slate-300 mt-6 flex-1">{p.lines.map(l => <li key={l} className="flex gap-2.5"><Icon name="check" className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: GREEN }} />{l}</li>)}</ul>
          <button onClick={() => onPick(p)} className="mt-7 w-full py-3 rounded-xl border border-white/20 hover:bg-white/5 transition-colors">{p.price ? "Get started" : "Start free"}</button>
        </div>
      </Reveal>))}
  </div>
);

const PRICING_FAQ = [
  ["Do riders pay to use ChargeWay?", "Creating an account is free. Riders pay for the energy they use, plus any platform fee shown before they book."],
  ["How do I pay for a plan?", "In the beta, plans are invoiced by us. Request one from your dashboard, we agree the price, you pay by bank transfer, and we activate it and record the reference. Online payment for plans is planned."],
  ["Are these prices final?", "No. They are indicative beta prices. The price you pay is agreed when your plan is activated."],
  ["Who needs the station software plan?", "Independent station owners, who run their own site. Franchise, managed and site-host partners get the software as part of their agreement."],
  ["Can I switch plans?", "Yes. Request a different plan any time. A running plan keeps working until we activate the change."],
];

const Pricing = () => {
  usePageMeta("Pricing", "ChargeWay plans for riders, station owners and fleets. Free to start, with optional paid plans.");
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-[#050807] text-white overflow-x-hidden">
      <MarketingNav />
      <PageHero image={imgHero} title="Simple pricing." outline="Free to start." lead="Riders pay for the energy they use. Station owners choose how involved ChargeWay is. Fleets pay only for the planning tools they need." />
      <Wrap className="pb-8"><BetaNote>Beta: plan prices are indicative and set per customer when a plan is activated. Billing is manual for now.</BetaNote></Wrap>

      <Wrap className="py-16">
        <SectionTitle title="For riders" sub="No subscription needed." />
        <div className="rounded-3xl border border-white/10 p-8 grid md:grid-cols-3 gap-6" style={{ background: "rgba(255,255,255,0.025)" }}>
          {[["Free account", "Find, book and pay. Nothing to subscribe to."], ["Pay for energy", "You pay per kWh at the price shown before you book, with time-of-use rates."], ["No idle or late fees", "Charge, move on, and pay only for what you used."]].map(([t, d]) => <div key={t}><h3 className="text-xl mb-1.5">{t}</h3><p className="text-slate-400 text-sm leading-relaxed">{d}</p></div>)}
        </div>
        <div className="mt-6"><Btn onClick={() => navigate("/register")} className="px-8 py-3">Create a free account</Btn></div>
      </Wrap>

      <section className="py-16 border-y border-white/5" style={{ background: "#040706" }}>
        <Wrap>
          <SectionTitle title="For station owners: pick a model" sub="Who funds it, who runs it, and how you earn." />
          <div className="overflow-x-auto rounded-3xl border border-white/10">
            <table className="w-full text-sm text-left min-w-[760px]">
              <thead><tr className="text-slate-400 text-xs border-b border-white/10"><th className="p-4 font-normal">Model</th><th className="p-4 font-normal">You</th><th className="p-4 font-normal">ChargeWay</th><th className="p-4 font-normal">How you earn</th></tr></thead>
              <tbody>{MODEL_KEYS.filter(k => k !== "owned").map(k => { const m = BUSINESS_MODELS[k]; return (
                <tr key={k} className="border-b border-white/5 last:border-0 align-top">
                  <td className="p-4"><span className="text-white">{m.label}</span><span className="block text-xs mt-1" style={{ color: m.color }}>{m.selfServe ? "Apply online" : "Enquire"}</span></td>
                  <td className="p-4 text-slate-300">{m.relationship?.assetOwner === "Chargeway" ? "Provide the site" : m.relationship?.operator === "Chargeway" ? "Own the equipment" : m.relationship?.assetOwner === "Franchisee" ? "Invest and operate" : "Own and run the station"}</td><td className="p-4 text-slate-300">{m.relationship?.operator === "Chargeway" ? "Operates it and handles support" : m.relationship?.assetOwner === "Chargeway" ? "Installs and operates it" : "Network, payments, brand standards"}</td><td className="p-4 text-slate-300">{m.earn}</td></tr>); })}</tbody>
            </table>
          </div>
          <div className="mt-6 flex flex-wrap gap-3"><Btn onClick={() => navigate("/partner#enquire")} className="px-8 py-3">Register interest</Btn><button onClick={() => navigate("/franchise")} className="px-8 py-3 rounded-xl border border-white/25 hover:bg-white/5">See franchise formats</button></div>
        </Wrap>
      </section>

      <Wrap className="py-20">
        <SectionTitle title="Station software" sub="For independent station owners who run their own site." />
        <PlanCards plans={STATION_PLANS} cols="md:grid-cols-2 max-w-3xl" onPick={() => navigate("/partner#enquire")} />
      </Wrap>

      <Wrap className="pb-20">
        <SectionTitle title="Fleet plans" sub="Plan charging for a depot and turn the plan into reservations." />
        <PlanCards plans={FLEET_PLANS} cols="md:grid-cols-3" onPick={() => navigate("/partner#enquire")} />
      </Wrap>

      <Wrap className="pb-20"><div className="grid lg:grid-cols-12 gap-10"><div className="lg:col-span-4"><SectionTitle title="Pricing questions" /></div><div className="lg:col-span-8"><Faq items={PRICING_FAQ} /></div></div></Wrap>
      <SupportBlock /><MarketingFooter />
    </div>
  );
};
export default Pricing;

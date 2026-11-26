import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/api';
import { GlassCard, Spinner } from '../ui/index';
import { BUSINESS_MODELS } from '../../config/businessModels';
import ManagerStatements from '../manager/ManagerStatements';

const ManagerDashboard = lazy(() => import('../manager/ManagerDashboard'));

const inr = (n) => `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
const G = "#22E07A";

const Stat = ({ label, value, sub, accent }) => (
  <GlassCard className="p-5">
    <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">{label}</p>
    <p className="cw-figure text-3xl mt-2" style={{ color: accent || "white" }}>{value}</p>
    {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
  </GlassCard>
);
const Trend = ({ now, prev }) => { const p = pct(now, prev); return p == null ? "no earlier data to compare" : `${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}% vs the 30 days before`; };

const Header = ({ model, title, blurb, stations, sel, setSel }) => (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div>
      <span className="text-[11px] px-2.5 py-1 rounded-full" style={{ background: `${model.color}2e`, color: model.color }}>{model.label}</span>
      <h2 className="text-page text-white mt-3">{title}</h2>
      <p className="text-slate-400 text-sm mt-1 max-w-2xl">{blurb}</p>
    </div>
    {stations.length > 1 && (
      <select value={sel} onChange={e => setSel(e.target.value)} aria-label="Choose station"
        className="rounded-xl px-3 py-2 text-sm text-white border border-white/10" style={{ background: "rgba(15,25,25,1)" }}>
        {stations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    )}
  </div>
);

const ChargerStatus = ({ s }) => (
  <GlassCard className="p-5">
    <h3 className="text-white text-sm mb-3">Charger status now</h3>
    <div className="grid grid-cols-4 gap-2 text-center">
      {[["Free", s.chargers.available, G], ["Reserved", s.chargers.reserved, "#fbbf24"], ["Charging", s.chargers.charging, "#12B5CB"], ["Other", s.chargers.other, "#94a3b8"]].map(([l, v, c]) => (
        <div key={l} className="rounded-xl py-3" style={{ background: "rgba(255,255,255,0.04)" }}><p className="cw-figure text-2xl" style={{ color: c }}>{v}</p><p className="text-[11px] text-slate-500">{l}</p></div>
      ))}
    </div>
    <p className="text-[11px] text-slate-500 mt-3">{s.chargers.total} charging guns · station is {s.status}</p>
  </GlassCard>
);

const Utilisation = ({ s, title = "Which chargers earn" }) => {
  const max = Math.max(1, ...s.perCharger.map(c => c.sessions));
  return (
    <GlassCard className="p-5">
      <h3 className="text-white text-sm mb-3">{title} <span className="text-slate-500">· last 30 days</span></h3>
      {s.perCharger.length === 0 ? <p className="text-slate-500 text-sm">No completed sessions yet.</p> : (
        <ul className="space-y-2.5">
          {s.perCharger.map(c => (
            <li key={c.chargerId} className="text-xs">
              <div className="flex justify-between text-slate-300 mb-1"><span>{c.label}</span><span className="cw-figure">{c.sessions} sessions · {c.energyKwh} kWh</span></div>
              <div className="h-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}><div className="h-1.5 rounded-full" style={{ width: `${(c.sessions / max) * 100}%`, background: `linear-gradient(90deg, ${G}, #12B5CB)` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
};

const Terms = ({ s, rows }) => (
  <GlassCard className="p-5">
    <h3 className="text-white text-sm mb-3">Your agreement</h3>
    {!s.agreement ? <p className="text-slate-400 text-sm">No active agreement is recorded for this station, so the platform default split applies. Ask Chargeway to attach your signed terms.</p> : (
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        {rows(s.agreement).map(([k, v]) => <div key={k}><dt className="text-[11px] text-slate-500">{k}</dt><dd className="text-slate-200 mt-0.5">{v}</dd></div>)}
      </dl>
    )}
  </GlassCard>
);

const Service = ({ s, own }) => (
  <GlassCard className="p-5">
    <h3 className="text-white text-sm mb-3">{own ? "Faults to fix" : "Service report"} <span className="text-slate-500">· last 90 days</span></h3>
    <div className="grid grid-cols-3 gap-2 text-center mb-3">
      <div className="rounded-xl py-3" style={{ background: "rgba(255,255,255,0.04)" }}><p className="cw-figure text-2xl" style={{ color: s.faults.open ? "#f87171" : G }}>{s.faults.open}</p><p className="text-[11px] text-slate-500">Open now</p></div>
      <div className="rounded-xl py-3" style={{ background: "rgba(255,255,255,0.04)" }}><p className="cw-figure text-2xl text-white">{s.faults.avgResolutionHours ?? "–"}</p><p className="text-[11px] text-slate-500">Avg hours to fix</p></div>
      <div className="rounded-xl py-3" style={{ background: "rgba(255,255,255,0.04)" }}><p className="cw-figure text-2xl text-white">{s.faults.last90}</p><p className="text-[11px] text-slate-500">Reported</p></div>
    </div>
    {s.faults.openList.length === 0 ? <p className="text-xs text-slate-500">Nothing open.</p> : (
      <ul className="text-xs text-slate-300 space-y-1">{s.faults.openList.map(f => <li key={f.id}>{f.category}{f.chargerId != null ? ` · charger #${f.chargerId}` : ""} <span className="text-slate-500">since {new Date(f.since).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</span></li>)}</ul>
    )}
    {!own && <p className="text-[11px] text-slate-500 mt-3">Chargeway handles repairs. No uptime % is shown because the platform does not receive charger telemetry yet; this is built from real fault reports.</p>}
  </GlassCard>
);


const ManagerCard = ({ s }) => (
  <GlassCard className="p-5" data-testid="manager-card">
    <h3 className="text-white text-sm mb-3">Station manager</h3>
    {!s.manager ? <p className="text-sm text-amber-300">No manager is assigned yet. ChargeWay will appoint one, or ask Admin to assign yours.</p>
      : s.youAlsoManage ? <p className="text-sm text-slate-300">You run this station yourself. Use the <b className="text-white">Operations</b> tab to check riders in, start and end sessions and clear faults.</p>
      : (<div className="text-sm"><p className="text-white">{s.manager.name}</p>
          <p className="text-slate-400 text-xs mt-1">{[s.manager.phone, s.manager.email].filter(Boolean).join(" · ") || "No contact details on file"}</p>
          <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">Runs check-ins, sessions and faults day to day. They can't see your revenue or statements.</p></div>)}
  </GlassCard>
);

const UpcomingList = ({ s }) => (
  <GlassCard className="p-5" data-testid="owner-upcoming">
    <h3 className="text-white text-sm mb-3">Upcoming bookings <span className="text-slate-500">· read-only</span></h3>
    {(s.upcoming || []).length === 0 ? <p className="text-slate-500 text-sm">No waiting bookings right now.</p> : (
      <ul className="space-y-2">{s.upcoming.map(b => (
        <li key={b._id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 border-t border-white/5 pt-2 first:border-0 first:pt-0">
          <span>{b.date} {b.timeSlot} · {b.chargerLabel || "charger"} · {b.vehicleNumber || "vehicle n/a"}</span>
          <span style={{ color: b.checkedIn ? G : b.paymentMethod === "UPI" && b.paymentStatus !== "paid" ? "#fbbf24" : "#94a3b8" }}>{b.checkedIn ? "Charging" : b.paymentMethod === "UPI" && b.paymentStatus !== "paid" ? "Payment pending" : "Waiting for check-in"}</span>
        </li>))}</ul>)}
  </GlassCard>
);

const ServiceLevel = ({ s }) => {
  const x = s.sla; if (!x) return null;
  const colour = { Reward: G, Credit: G, Penalty: "#f87171", None: "#94a3b8" }[x.outcome] || "#94a3b8";
  const money = x.amount ? `${x.amount > 0 ? "+" : "−"}${inr(Math.abs(x.amount))}` : null;
  const headline = !x.enabled ? "Not active on your agreement"
    : x.outcome === "Not enough data" ? "Not enough activity to judge yet"
    : x.outcome === "Reward" ? "On track for a reward" : x.outcome === "Credit" ? "On track for a credit" : x.outcome === "Penalty" ? "At risk of a deduction" : "On target";
  return (
    <GlassCard className="p-5" data-testid="service-level">
      <h3 className="text-white text-sm mb-3">Service level <span className="text-slate-500">· last 30 days</span></h3>
      <p className="text-2xl" style={{ color: colour }}>{headline}{money && <span className="cw-figure text-base ml-2">{money}</span>}</p>
      <p className="text-xs text-slate-400 mt-2">
        {x.faultsDue ? `${x.onTime} of ${x.faultsDue} faults fixed within ${x.targetHours} h${x.slaPct != null ? ` (${x.slaPct}%)` : ""}.` : "No faults to judge yet."}
        {x.stillOpenWithinTarget ? ` ${x.stillOpenWithinTarget} open fault${x.stillOpenWithinTarget === 1 ? " is" : "s are"} still inside the ${x.targetHours} h window.` : ""}
      </p>
      <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
        {x.enabled ? `Your agreement moves ${x.points}% of energy revenue: ${x.partnerRuns ? `a reward at ${x.goodPct}% or better on time, a deduction below ${x.poorPct}%` : `a credit to you if fewer than ${x.poorPct}% are fixed on time`}. It is applied on your next statement.`
          : "This is a preview using default terms. Ask ChargeWay to add a service-level clause to your agreement."}
      </p>
    </GlassCard>
  );
};

/* ───────── Franchisee ───────── */
const Franchisee = ({ s, stations, sel, setSel }) => {
  const navigate = useNavigate();
  const [invest, setInvest] = useState("");
  const m = BUSINESS_MODELS.franchise, k = s.last30;
  const royaltyPct = k.gross - 0 > 0 && (k.partnerEarnings + k.chargewayShare) > 0 ? Math.round((k.chargewayShare / (k.partnerEarnings + k.chargewayShare)) * 100) : null;
  const months = Number(invest) > 0 && k.partnerEarnings > 0 ? Number(invest) / k.partnerEarnings : null;
  return (
    <div className="space-y-6">
      <Header model={m} title="Your franchise business" blurb="You operate this station as Chargeway: Chargeway sets pricing and brand standards, you run the site and keep your agreed share." stations={stations} sel={sel} setSel={setSel} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Revenue (30d)" value={inr(k.gross)} sub={`${k.sessions} sessions · ${k.energyKwh} kWh`} />
        <Stat label="Your share" value={inr(k.partnerEarnings)} sub={<Trend now={k.partnerEarnings} prev={s.prev30.partnerEarnings} />} accent={G} />
        <Stat label="Chargeway royalty" value={inr(k.chargewayShare)} sub={royaltyPct != null ? `${royaltyPct}% of energy revenue (from your settled sessions)` : "after your first sessions"} />
        <Stat label="Lost sessions" value={k.cancelled + k.noShows} sub={`${k.cancelled} cancelled · ${k.noShows} no-shows`} />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <ChargerStatus s={s} />
        <UpcomingList s={s} />
        <ManagerCard s={s} />
        <Utilisation s={s} />
        <Service s={s} own />
        <ServiceLevel s={s} />
        <GlassCard className="p-5">
          <h3 className="text-white text-sm mb-1">Payback estimate</h3>
          <p className="text-[11px] text-slate-500 mb-3">An estimate from your last 30 days of share and the investment you type. Electricity, rent and staff costs are not included, and it is not a guarantee.</p>
          <input value={invest} onChange={e => setInvest(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="Total investment in ₹"
            className="w-full rounded-xl px-3 py-2 text-sm text-white border border-white/10 outline-none" style={{ background: "rgba(255,255,255,0.05)" }} />
          <p className="cw-figure text-2xl mt-3" style={{ color: G }}>{months ? `${months.toFixed(1)} months` : "–"}</p>
        </GlassCard>
        <Terms s={s} rows={a => [["Your share", `${Math.round(a.partnerPct * 100)}%`], ["Chargeway royalty", `${Math.round(a.chargewayPct * 100)}%`], ["Settlement", a.cycle], ["Minimum guarantee", a.minimumGuarantee ? inr(a.minimumGuarantee) : "None"], ["Electricity paid by", a.electricityCostBy], ["Maintenance paid by", a.maintenanceCostBy]]} />
        <GlassCard className="p-5">
          <h3 className="text-white text-sm mb-1">Run the site</h3>
          <p className="text-slate-400 text-sm mb-4">Plan charging for fleet customers on your chargers and reserve their slots.</p>
          <button onClick={() => navigate("/fleet-optimizer")} className="px-5 py-2.5 rounded-xl text-sm" style={{ background: `linear-gradient(135deg, ${G}, #12B5CB)`, color: "#04130B" }}>Open Fleet Optimizer</button>
        </GlassCard>
      </div>
      <ManagerStatements station={{ _id: s.id }} />
    </div>
  );
};

/* ───────── Site Host ───────── */
const SiteHost = ({ s, stations, sel, setSel }) => {
  const m = BUSINESS_MODELS.siteHost, k = s.last30;
  const perDay = (k.sessions / 30).toFixed(1);
  return (
    <div className="space-y-6">
      <Header model={m} title="Your site's earnings" blurb="You provide the location; Chargeway installs, prices and operates the chargers. This page shows how your site is doing and what you earn." stations={stations} sel={sel} setSel={setSel} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Your revenue share (30d)" value={inr(k.partnerEarnings)} sub={<Trend now={k.partnerEarnings} prev={s.prev30.partnerEarnings} />} accent={G} />
        <Stat label="Sessions at your site" value={k.sessions} sub={`about ${perDay} a day`} />
        <Stat label="Energy dispensed" value={`${k.energyKwh} kWh`} sub="last 30 days" />
        <Stat label="Chargers free now" value={`${s.chargers.available}/${s.chargers.total}`} sub="live" />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <UpcomingList s={s} />
        <ManagerCard s={s} />
        <Utilisation s={s} title="Busiest chargers at your site" />
        <Terms s={s} rows={a => [["Your share of charging revenue", `${Math.round(a.partnerPct * 100)}%`], ["Settlement", a.cycle], ["Minimum guarantee", a.minimumGuarantee ? inr(a.minimumGuarantee) : "None"], ["Agreement", `${a.status}${a.endDate ? ` · ends ${new Date(a.endDate).toLocaleDateString("en-IN")}` : " · open-ended"}`]]} />
        <Service s={s} />
        <ServiceLevel s={s} />
        <GlassCard className="p-5">
          <h3 className="text-white text-sm mb-2">Who does what</h3>
          <ul className="text-sm text-slate-300 space-y-1.5"><li>Chargeway installs, owns and operates the chargers.</li><li>Chargeway sets pricing and handles support and repairs.</li><li>You provide the space and earn the share above.</li></ul>
        </GlassCard>
      </div>
      <ManagerStatements station={{ _id: s.id }} />
    </div>
  );
};

/* ───────── Managed Partner ───────── */
const Managed = ({ s, stations, sel, setSel }) => {
  const m = BUSINESS_MODELS.managed, k = s.last30;
  const feePct = (k.partnerEarnings + k.chargewayShare) > 0 ? Math.round((k.chargewayShare / (k.partnerEarnings + k.chargewayShare)) * 100) : null;
  return (
    <div className="space-y-6">
      <Header model={m} title="Your station, managed by Chargeway" blurb="You own the hardware; Chargeway operates it for you. Track what it earns, what the management fee is, and how well it is being looked after." stations={stations} sel={sel} setSel={setSel} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Your net earnings (30d)" value={inr(k.partnerEarnings)} sub={<Trend now={k.partnerEarnings} prev={s.prev30.partnerEarnings} />} accent={G} />
        <Stat label="Management fee" value={inr(k.chargewayShare)} sub={feePct != null ? `${feePct}% of energy revenue (from your settled sessions)` : "after your first sessions"} />
        <Stat label="Sessions" value={k.sessions} sub={`${k.energyKwh} kWh delivered`} />
        <Stat label="Open faults" value={s.faults.open} sub={s.faults.oldestOpenHours != null ? `oldest open for ${s.faults.oldestOpenHours} h` : "all clear"} accent={s.faults.open ? "#f87171" : G} />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Service s={s} />
        <ServiceLevel s={s} />
        <ManagerCard s={s} />
        <UpcomingList s={s} />
        <ChargerStatus s={s} />
        <Utilisation s={s} title="Asset utilisation" />
        <Terms s={s} rows={a => [["Your share", `${Math.round(a.partnerPct * 100)}%`], ["Management fee", `${Math.round(a.chargewayPct * 100)}%`], ["Settlement", a.cycle], ["Minimum guarantee", a.minimumGuarantee ? inr(a.minimumGuarantee) : "None"], ["Electricity paid by", a.electricityCostBy], ["Maintenance paid by", a.maintenanceCostBy]]} />
      </div>
      <ManagerStatements station={{ _id: s.id }} />
    </div>
  );
};

const VIEWS = { franchise: Franchisee, siteHost: SiteHost, managed: Managed };

const AreaTabs = ({ area, setArea }) => (
  <div className="flex gap-2" role="tablist" aria-label="Dashboard area">
    {[["earnings", "Earnings and performance"], ["operations", "Operations: check-ins, chargers, faults"]].map(([k, l]) => (
      <button key={k} role="tab" aria-selected={area === k} onClick={() => setArea(k)} className="px-4 py-2 rounded-xl text-sm border"
        style={{ borderColor: area === k ? G : "rgba(255,255,255,0.1)", color: area === k ? G : "#94a3b8" }}>{l}</button>))}
  </div>
);

/** Picks the right dashboard for a Station Manager by the model of their station(s). */
const PartnerHome = ({ user, setActiveView }) => {
  const [data, setData] = useState(null);
  const [sel, setSel] = useState("");
  const [modelTab, setModelTab] = useState("");
  const [area, setArea] = useState("earnings");     // earnings (owner view) | operations (check-ins, chargers, faults)
  useEffect(() => {
    api.get("/partner-dashboard").then(r => {
      const d = r.ok ? r.data : { stations: [], models: [], primaryModel: null };
      setData(d); setModelTab(d.primaryModel || ""); setSel(d.stations.find(s => s.model === d.primaryModel)?.id || "");
    });
  }, [user?._id]);

  const dedicated = useMemo(() => (data?.models || []).filter(m => VIEWS[m]), [data]);
  if (!data) return <div className="py-20"><Spinner text="Loading your dashboard..." /></div>;
  if (dedicated.length === 0) return <Suspense fallback={<Spinner text="Loading..." />}><ManagerDashboard user={user} setActiveView={setActiveView} /></Suspense>;

  const alsoRuns = data.stations.some(x => x.youAlsoManage);
  const View = VIEWS[modelTab] || VIEWS[dedicated[0]];
  const active = VIEWS[modelTab] ? modelTab : dedicated[0];
  const list = data.stations.filter(s => s.model === active);
  const s = list.find(x => String(x.id) === String(sel)) || list[0];
  if (area === "operations") return (
    <div className="space-y-5">
      <AreaTabs area={area} setArea={setArea} />
      <Suspense fallback={<Spinner text="Loading..." />}><ManagerDashboard user={user} setActiveView={setActiveView} /></Suspense>
    </div>);
  return (
    <div className="space-y-5">
      {alsoRuns && <AreaTabs area={area} setArea={setArea} />}
      {dedicated.length > 1 && (
        <div className="flex gap-2" role="tablist">{dedicated.map(k => (
          <button key={k} role="tab" aria-selected={k === active} onClick={() => { setModelTab(k); setSel(data.stations.find(x => x.model === k)?.id || ""); }}
            className="px-4 py-2 rounded-xl text-sm border" style={{ borderColor: k === active ? BUSINESS_MODELS[k].color : "rgba(255,255,255,0.1)", color: k === active ? BUSINESS_MODELS[k].color : "#94a3b8" }}>{BUSINESS_MODELS[k].short}</button>))}
        </div>
      )}
      <View s={s} stations={list} sel={String(s.id)} setSel={setSel} />
    </div>
  );
};

export default PartnerHome;

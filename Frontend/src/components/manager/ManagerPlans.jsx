import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Spinner } from '../ui/index';
import Icon from '../ui/Icon';
import { FLEET_PLANS, STATION_PLANS } from '../../config/siteConfig';

const G = "#22E07A";
const day = (d) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const PlanRow = ({ plans, currentKey, requested, onRequest, locked }) => (
  <div className={`grid gap-4 ${plans.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
    {plans.map(p => {
      const current = p.key === currentKey, asked = requested === p.key;
      return (
        <div key={p.key} className="rounded-2xl border p-5 flex flex-col" style={{ borderColor: current ? G : "rgba(255,255,255,0.1)", background: current ? "rgba(34,224,122,0.06)" : "rgba(255,255,255,0.02)" }}>
          <div className="flex items-center justify-between"><h4 className="text-white text-lg">{p.label}</h4>{current && <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: "rgba(34,224,122,0.18)", color: G }}>Your plan</span>}</div>
          <p className="cw-figure text-2xl mt-1" style={{ color: G }}>{p.price ? `₹${p.price.toLocaleString("en-IN")}` : "Free"}<span className="text-xs text-slate-500">{p.price ? " / month, indicative" : ""}</span></p>
          <ul className="text-sm text-slate-300 space-y-1.5 my-4 flex-1">{p.lines.map(l => <li key={l} className="flex gap-2"><Icon name="check" className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: G }} />{l}</li>)}</ul>
          {p.price > 0 && !current && !locked && (asked ? <p className="text-xs text-amber-300">Request sent. We will be in touch.</p>
            : <button onClick={() => onRequest(p.key)} className="py-2.5 rounded-xl text-sm border border-[#22E07A]/50 text-[#22E07A] hover:bg-[#22E07A]/10">Request {p.label}</button>)}
        </div>);
    })}
  </div>
);

// Plans for a station manager / partner: what you have, what each plan includes, and how to ask for an upgrade.
const ManagerPlans = () => {
  const [fleet, setFleet] = useState(null), [station, setStation] = useState(null);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api.get("/fleet/subscription"), api.get("/station-plans/subscription")]);
    setFleet(a.ok ? a.data : { current: { plan: "free" } }); setStation(b.ok ? b.data : { current: { plan: "basic", applies: false } });
  }, []);
  useEffect(() => { load(); }, [load]);
  const ask = (base) => async (plan) => {
    const r = await api.post(`${base}/subscription/request`, { plan });
    if (!r.ok) return toast.error(r.data?.error || "Couldn't send the request");
    toast.success("Request sent. We'll contact you with the price and activate it after payment."); load();
  };
  if (!fleet || !station) return <Spinner text="Loading your plans..." />;
  const fc = fleet.current, sc = station.current;
  return (
    <div className="space-y-6 max-w-5xl">
      <div><h2 className="text-page text-white">Plans</h2><p className="text-slate-400 text-sm mt-1 max-w-2xl">What you have today and what each plan adds. Plans are invoiced by ChargeWay in the beta: request one, we agree the price, and we activate it after payment.</p></div>

      <GlassCard className="p-6">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div><h3 className="text-white text-lg">Fleet plan</h3>
            <p className="text-xs text-slate-400 mt-1">{fc.label || "Planner"} · {fc.vehiclesUsed ?? 0}/{fc.maxVehicles ?? 5} saved vehicles · {fc.canReserve ? "reservations on" : "reservations off"}{fc.status === "Active" && fc.endsAt ? ` · until ${day(fc.endsAt)}` : ""}{fc.status === "Expired" ? " · expired" : ""}</p></div>
        </div>
        <PlanRow plans={FLEET_PLANS} currentKey={fc.plan} requested={fc.requested} onRequest={ask("/fleet")} />
      </GlassCard>

      <GlassCard className="p-6">
        <div className="mb-4"><h3 className="text-white text-lg">Station software</h3>
          <p className="text-xs text-slate-400 mt-1">{!sc.applies ? "Included with your agreement. Franchise, managed and site-host partners don't need a separate plan." : `${sc.label} · ${sc.status === "Active" && sc.endsAt ? `until ${day(sc.endsAt)}` : station.enforced ? "Analytics needs Growth" : "everything is unlocked during the beta"}`}</p></div>
        <PlanRow plans={STATION_PLANS} currentKey={!sc.applies ? "growth" : sc.plan === "growth" && sc.status === "Active" ? "growth" : "basic"} requested={sc.requested} onRequest={ask("/station-plans")} locked={!sc.applies} />
      </GlassCard>
    </div>
  );
};
export default ManagerPlans;

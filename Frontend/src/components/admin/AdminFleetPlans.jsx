import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Btn, Spinner, EmptyState } from '../ui/index';

const day = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "–");
const PLAN = { pro: "Pro", fleet: "Fleet", growth: "Growth" };
const PRODUCTS = {
  fleet:   { base: "/fleet",         tab: "Fleet plans",    title: "Fleet plans",             blurb: "Managers request Pro or Fleet from the Fleet Optimizer. Agree a price, take payment outside the app, then activate here and record the reference." },
  station: { base: "/station-plans", tab: "Station software", title: "Station software plans", blurb: "Independent partners request Growth (Analytics and priority support). It only locks anything when STATION_PLANS_ENFORCED=true is set on the server; until then everyone keeps full access." },
};
const inputCls = "w-full rounded-lg px-3 py-2 text-sm text-white outline-none border border-white/10 focus:border-[#22E07A]/60";
const inputBg = { background: "rgba(255,255,255,0.05)" };

// Admin → Fleet Plans. Managers ask for a paid plan; you agree a price, receive payment outside the
// app (bank transfer / invoice), then activate here and record the reference. Billing is manual in the beta.
const AdminFleetPlans = () => {
  const [product, setProduct] = useState("fleet");
  const P = PRODUCTS[product];
  const [subs, setSubs] = useState(null);
  const [plans, setPlans] = useState([]);
  const [open, setOpen] = useState(null);                       // subscription id being activated
  const [form, setForm] = useState({ priceMonthly: "", months: "1", paymentReference: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api.get(`${P.base}/subscriptions`), api.get(`${P.base}/subscription`)]);
    setSubs(a.ok ? a.data.subscriptions : []); if (b.ok) setPlans(b.data.plans || []);
  }, [P.base]);
  useEffect(() => { setSubs(null); load(); }, [load]);

  const start = (s) => { setOpen(s._id); setForm({ priceMonthly: String(s.priceMonthly || plans.find(p => p.key === (s.requestedPlan || s.plan))?.listPrice || ""), months: String(s.months || 1), paymentReference: "" }); };
  const activate = async (s) => {
    setBusy(true);
    const res = await api.post(`${P.base}/subscriptions/${s._id}/activate`, form);
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error || res.error || "Couldn't activate");
    toast.success("Plan activated"); setOpen(null); load();
  };
  const cancel = async (s) => {
    if (!window.confirm(`Cancel ${s.ownerId?.name}'s ${PLAN[s.plan]} plan? They drop to the free Planner immediately.`)) return;
    const res = await api.post(`${P.base}/subscriptions/${s._id}/cancel`, {});
    if (!res.ok) return toast.error(res.data?.error || "Couldn't cancel"); toast.success("Cancelled"); load();
  };

  if (!subs) return <Spinner text="Loading plans..." />;
  const now = Date.now();
  const state = (s) => s.status === "Active" ? (new Date(s.endsAt) > now ? "Active" : "Expired") : s.status;
  const pending = subs.filter(s => s.status === "Requested" || s.requestedPlan);
  return (
    <div className="space-y-6">
      <div className="flex gap-2" role="tablist">{Object.entries(PRODUCTS).map(([k, v]) => (
        <button key={k} role="tab" aria-selected={product === k} onClick={() => setProduct(k)} className="px-4 py-2 rounded-xl text-sm border"
          style={{ borderColor: product === k ? "#22E07A" : "rgba(255,255,255,0.1)", color: product === k ? "#22E07A" : "#94a3b8" }}>{v.tab}</button>))}</div>
      <div><h2 className="text-page text-white">{P.title}</h2>
        <p className="text-slate-400 text-sm mt-1 max-w-2xl">{P.blurb}</p></div>
      <div className="grid sm:grid-cols-3 gap-4">
        {plans.map(p => (
          <GlassCard key={p.key} className="p-5"><p className="text-white">{p.label}</p>
            <p className="cw-figure text-2xl mt-1" style={{ color: "#22E07A" }}>{p.listPrice ? `₹${p.listPrice.toLocaleString("en-IN")}/mo` : "Free"}</p>
            <p className="text-xs text-slate-400 mt-2">{p.blurb}</p>{p.listPrice > 0 && <p className="text-[10px] text-slate-500 mt-1">Indicative list price. You set the real one on activation.</p>}</GlassCard>))}
      </div>

      <GlassCard className="p-5">
        <h3 className="text-white mb-3">Waiting for you {pending.length > 0 && <span className="text-[#22E07A]">· {pending.length}</span>}</h3>
        {pending.length === 0 ? <p className="text-slate-500 text-sm">No open requests.</p> : pending.map(s => (
          <div key={s._id} className="border-t border-white/5 py-3 first:border-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-white">{s.ownerId?.name || "Unknown"} <span className="text-slate-500 text-xs">{s.ownerId?.email}{s.ownerId?.phone ? ` · ${s.ownerId.phone}` : ""}</span></p>
                <p className="text-xs text-slate-400">Wants {PLAN[s.requestedPlan || s.plan]}{s.status === "Active" ? ` (currently ${PLAN[s.plan]} until ${day(s.endsAt)})` : ""} · asked {day(s.requestedAt)}{s.requestNote ? ` · "${s.requestNote}"` : ""}</p></div>
              {open !== s._id && <Btn onClick={() => start(s)} className="text-xs px-4 py-2">Activate…</Btn>}
            </div>
            {open === s._id && (
              <div className="grid sm:grid-cols-4 gap-3 mt-3 items-end">
                <label className="text-[11px] text-slate-400">Agreed price (₹ / month)<input className={inputCls} style={inputBg} type="number" min="0" value={form.priceMonthly} onChange={e => setForm(f => ({ ...f, priceMonthly: e.target.value }))} /></label>
                <label className="text-[11px] text-slate-400">Months paid<input className={inputCls} style={inputBg} type="number" min="1" max="36" value={form.months} onChange={e => setForm(f => ({ ...f, months: e.target.value }))} /></label>
                <label className="text-[11px] text-slate-400">Payment reference<input className={inputCls} style={inputBg} value={form.paymentReference} onChange={e => setForm(f => ({ ...f, paymentReference: e.target.value }))} placeholder="UTR / invoice no." /></label>
                <div className="flex gap-2"><Btn onClick={() => activate(s)} loading={busy} className="text-xs px-4 py-2">Confirm</Btn><button onClick={() => setOpen(null)} className="text-xs text-slate-400 px-2">Cancel</button></div>
              </div>)}
          </div>))}
      </GlassCard>

      <GlassCard className="p-5">
        <h3 className="text-white mb-3">All subscriptions</h3>
        {subs.length === 0 ? <EmptyState title="No subscriptions yet" message="They appear here when a manager requests a plan." /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm text-left min-w-[640px]">
            <thead><tr className="text-slate-500 text-xs"><th className="py-2 pr-4 font-normal">Manager</th><th className="pr-4 font-normal">Plan</th><th className="pr-4 font-normal">Status</th><th className="pr-4 font-normal">Price</th><th className="pr-4 font-normal">Ends</th><th className="pr-4 font-normal">Reference</th><th /></tr></thead>
            <tbody>{subs.map(s => (
              <tr key={s._id} className="border-t border-white/5 text-slate-300">
                <td className="py-2.5 pr-4">{s.ownerId?.name || "–"}</td><td className="pr-4">{PLAN[s.plan]}</td>
                <td className="pr-4" style={{ color: state(s) === "Active" ? "#22E07A" : state(s) === "Requested" ? "#fbbf24" : "#94a3b8" }}>{state(s)}</td>
                <td className="pr-4 cw-figure">{s.priceMonthly ? `₹${s.priceMonthly.toLocaleString("en-IN")}` : "–"}</td><td className="pr-4">{day(s.endsAt)}</td><td className="pr-4 text-xs">{s.paymentReference || "–"}</td>
                <td className="text-right">{s.status === "Active" && <button onClick={() => cancel(s)} className="text-xs text-red-400 hover:underline">Cancel</button>}</td></tr>))}</tbody>
          </table></div>)}
      </GlassCard>
    </div>
  );
};
export default AdminFleetPlans;

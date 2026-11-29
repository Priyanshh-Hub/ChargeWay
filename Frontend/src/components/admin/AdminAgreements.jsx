import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Btn, Badge, Spinner, EmptyState, Modal } from '../ui/index';
import { modelOf, getModel } from '../../config/businessModels';
import { useEmailComposer, emailToast } from './EmailComposer';

// Admin → Agreements. The commercial terms for each partner station:
// who gets what share of energy revenue, the optional minimum guarantee, and
// the cycle. Until an agreement is ACTIVE, a partner station is settled at the
// platform's default commission. Statuses: Draft → Active → (Expired | Terminated).
const STATUS_COLOR = { Draft: "yellow", Active: "green", Expired: "purple", Terminated: "red" };
const day = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "open-ended");
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const field = "w-full px-3 py-2.5 rounded-lg text-sm text-white border border-white/15";
const fieldStyle = { background: "#0a1410" };

const BLANK = { stationId: "", sharePct: "15", startDate: new Date().toISOString().slice(0, 10), endDate: "", settlementCycle: "Monthly", slaEnabled: false, slaHours: "48", slaGood: "90", slaPoor: "70", slaPoints: "2", minimumGuarantee: "", electricityCostBy: "Partner", maintenanceCostBy: "ChargeWay", refundResponsibility: "ChargeWay", notes: "" };

const AdminAgreements = () => {
  const [list, setList] = useState([]);
  const [stations, setStations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);       // null = closed
  const [termFor, setTermFor] = useState(null); const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [a, s] = await Promise.all([api.get("/agreements"), api.get("/stations")]);
    if (a.ok) setList(a.data.agreements || []);
    if (s.ok) setStations((s.data.stations || []).filter(st => st.networkType === "Partner" && st.managerId));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const chosen = stations.find(s => s._id === form?.stationId);
  const fee = chosen ? getModel(chosen.businessModel === "owned" ? "independent" : chosen.businessModel).feeLabel : "Chargeway share";
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const create = async () => {
    setErr("");
    const pct = Number(form.sharePct);
    if (!form.stationId) return setErr("Choose a station.");
    if (!(pct >= 0 && pct <= 50)) return setErr("The Chargeway share should be between 0% and 50%.");
    setBusy(true);
    const res = await api.post("/agreements", {
      stationId: form.stationId, chargewayPct: pct / 100, startDate: form.startDate, endDate: form.endDate || undefined,
      settlementCycle: form.settlementCycle, minimumGuarantee: Number(form.minimumGuarantee) || 0,
      sla: { enabled: form.slaEnabled, targetHours: form.slaHours, goodPct: form.slaGood, poorPct: form.slaPoor, points: form.slaPoints },
      electricityCostBy: form.electricityCostBy, maintenanceCostBy: form.maintenanceCostBy, refundResponsibility: form.refundResponsibility, notes: form.notes,
    });
    setBusy(false);
    if (!res.ok) return setErr(res.error || "Couldn't save the agreement");
    toast.success("Draft saved. Activate it when the written agreement is signed."); setForm(null); load();
  };
  const compose = useEmailComposer();
  const activate = async (a) => {
    const choice = await compose({ event: "agreement.activated", refId: a._id, title: "Activate agreement", confirmLabel: "Activate & send email" });
    if (!choice) return;
    setBusy(true); const res = await api.put(`/agreements/${a._id}/activate`, { email: choice.email }); setBusy(false);
    if (!res.ok) return toast.error(res.error || "Couldn't activate");
    emailToast(res.data?.email);
    toast.success("Agreement is now in force — new bookings use it."); load();
  };
  const terminate = async () => {
    const choice = await compose({ event: "agreement.terminated", refId: termFor._id, reason, title: "End agreement", confirmLabel: "End & send email" });
    if (!choice) return;
    setBusy(true); const res = await api.put(`/agreements/${termFor._id}/terminate`, { reason, email: choice.email }); setBusy(false);
    if (!res.ok) return toast.error(res.error || "Couldn't terminate");
    emailToast(res.data?.email);
    toast.success("Agreement terminated. The station reverts to the default commission."); setTermFor(null); setReason(""); load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-page text-white">Agreements</h2>
          <p className="text-slate-500 text-sm mt-1 max-w-2xl">Per-station commercial terms. Without an <b className="text-slate-300">Active</b> agreement a partner station is settled at the platform default commission. Only Active agreements affect new bookings and statements.</p>
        </div>
        <Btn onClick={() => setForm({ ...BLANK })} className="px-5 py-2.5 text-sm" disabled={stations.length === 0}>+ New agreement</Btn>
      </div>
      {stations.length === 0 && !loading && <p className="text-amber-300 text-sm">No partner stations with an assigned manager yet. Approve a partner application or reclassify a station first.</p>}

      {loading ? <div className="py-16 flex justify-center"><Spinner /></div>
        : list.length === 0 ? <EmptyState title="No agreements yet" subtitle="Draft one for a partner station." />
        : <div className="space-y-3">{list.map(a => {
            const m = modelOf(a.stationId || {});
            return (
              <GlassCard key={a._id} className="p-4" data-testid="agreement-row">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-white font-bold">{a.stationId?.name || "Station"}</span>
                      <Badge color={STATUS_COLOR[a.status]}>{a.status}</Badge>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ color: m.color, background: `${m.color}1f` }}>{m.short}</span>
                    </div>
                    <p className="text-slate-300 text-sm mt-1"><b>{Math.round(a.chargewayPct * 1000) / 10}%</b> to Chargeway · <b>{Math.round(a.partnerPct * 1000) / 10}%</b> to {a.partnerId?.name || "partner"} <span className="text-slate-500">(of energy revenue)</span></p>
                    <p className="text-slate-500 text-xs mt-1">{day(a.startDate)} → {day(a.endDate)} · {a.settlementCycle} cycle{a.sla?.enabled ? ` · service level ±${a.sla.points}% (fix in ${a.sla.targetHours} h)` : ""}{a.minimumGuarantee > 0 ? ` · guaranteed minimum ${inr(a.minimumGuarantee)} per cycle` : ""}</p>
                    <p className="text-slate-600 text-[11px] mt-1">Recorded in the contract (not calculated by Chargeway): electricity by {a.electricityCostBy}, maintenance by {a.maintenanceCostBy}, refunds by {a.refundResponsibility}.</p>
                    {a.status === "Terminated" && <p className="text-red-300 text-xs mt-1">Terminated: {a.terminationReason}</p>}
                  </div>
                  <div className="flex gap-2">
                    {a.status === "Draft" && <Btn onClick={() => activate(a)} loading={busy} className="text-xs px-3 py-1.5">Activate</Btn>}
                    {["Draft", "Active"].includes(a.status) && <Btn variant="danger" onClick={() => { setTermFor(a); setReason(""); }} className="text-xs px-3 py-1.5">{a.status === "Draft" ? "Discard" : "Terminate"}</Btn>}
                  </div>
                </div>
              </GlassCard>);
          })}</div>}

      <Modal open={!!form} onClose={() => setForm(null)} title="New agreement" maxWidth="max-w-xl">
        {form && (
          <div className="space-y-3">
            <div><label htmlFor="ag-station" className="block text-xs text-slate-400 mb-1">Station</label>
              <select id="ag-station" value={form.stationId} onChange={set("stationId")} className={field} style={fieldStyle}>
                <option value="">Choose a partner station…</option>
                {stations.map(s => <option key={s._id} value={s._id}>{s.name} — {modelOf(s).short}</option>)}
              </select></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label htmlFor="ag-pct" className="block text-xs text-slate-400 mb-1">{fee} (% of energy revenue)</label>
                <input id="ag-pct" type="number" min="0" max="50" step="0.5" value={form.sharePct} onChange={set("sharePct")} className={`${field} cw-figure`} style={fieldStyle} />
                <p className="text-[11px] text-slate-500 mt-1">Partner keeps {Math.max(0, 100 - (Number(form.sharePct) || 0))}%. Rider platform fees are separate and never come from this.</p></div>
              <div><label htmlFor="ag-cycle" className="block text-xs text-slate-400 mb-1">Settlement cycle</label>
                <select id="ag-cycle" value={form.settlementCycle} onChange={set("settlementCycle")} className={field} style={fieldStyle}>{["Weekly", "Monthly", "Quarterly"].map(c => <option key={c}>{c}</option>)}</select></div>
              <div><label htmlFor="ag-start" className="block text-xs text-slate-400 mb-1">Starts</label><input id="ag-start" type="date" value={form.startDate} onChange={set("startDate")} className={field} style={fieldStyle} /></div>
              <div><label htmlFor="ag-end" className="block text-xs text-slate-400 mb-1">Ends (optional)</label><input id="ag-end" type="date" value={form.endDate} onChange={set("endDate")} className={field} style={fieldStyle} /></div>
            </div>
            <div><label htmlFor="ag-min" className="block text-xs text-slate-400 mb-1">Minimum guarantee per cycle (₹, optional)</label>
              <input id="ag-min" type="number" min="0" value={form.minimumGuarantee} onChange={set("minimumGuarantee")} placeholder="0 = none" className={`${field} cw-figure`} style={fieldStyle} />
              <p className="text-[11px] text-slate-500 mt-1">If the partner's earnings in a statement period fall below this (pro-rated to the period), Chargeway tops them up.</p></div>
            <div className="rounded-lg border border-white/10 p-3">
              <label className="flex items-center gap-2 text-sm text-slate-200 cursor-pointer"><input type="checkbox" checked={form.slaEnabled} onChange={e => setForm(f => ({ ...f, slaEnabled: e.target.checked }))} className="accent-[#22E07A] w-4 h-4" />Service-level adjustment <span className="text-slate-500 text-xs">(optional)</span></label>
              <p className="text-[11px] text-slate-500 mt-1">Ties the money to how fast faults are fixed, from rider fault reports. {["managed", "siteHost"].includes(stations.find(x => x._id === form.stationId)?.businessModel) ? "ChargeWay runs this station, so a poor result credits the partner." : "The partner runs this station, so a good result rewards them and a poor one costs them."}</p>
              {form.slaEnabled && (
                <div className="grid grid-cols-4 gap-3 mt-3">
                  {[["slaHours", "Fix within (hours)", 1, 720], ["slaGood", "Good at (% on time)", 1, 100], ["slaPoor", "Poor below (%)", 0, 99], ["slaPoints", "Adjust by (% of revenue)", 0, 10]].map(([k, l, lo, hi]) => (
                    <div key={k}><label htmlFor={`ag-${k}`} className="block text-[11px] text-slate-400 mb-1">{l}</label>
                      <input id={`ag-${k}`} type="number" min={lo} max={hi} value={form[k]} onChange={set(k)} className={`${field} cw-figure`} style={fieldStyle} /></div>))}
                </div>)}
            </div>
            <details className="rounded-lg border border-white/10 p-3"><summary className="text-xs text-slate-300 cursor-pointer">Other contract terms <span className="text-slate-500">(recorded, not calculated automatically)</span></summary>
              <div className="grid grid-cols-3 gap-3 mt-3">
                {[["electricityCostBy", "Electricity paid by", ["Partner", "ChargeWay"]], ["maintenanceCostBy", "Maintenance paid by", ["Partner", "ChargeWay"]], ["refundResponsibility", "Refunds borne by", ["Partner", "ChargeWay", "Shared"]]].map(([k, l, opts]) => (
                  <div key={k}><label htmlFor={`ag-${k}`} className="block text-[11px] text-slate-400 mb-1">{l}</label><select id={`ag-${k}`} value={form[k]} onChange={set(k)} className={field} style={fieldStyle}>{opts.map(o => <option key={o}>{o}</option>)}</select></div>))}
              </div></details>
            <div><label htmlFor="ag-notes" className="block text-xs text-slate-400 mb-1">Notes</label><textarea id="ag-notes" rows={2} value={form.notes} onChange={set("notes")} className={field} style={fieldStyle} /></div>
            {err && <p role="alert" className="text-red-400 text-sm">{err}</p>}
            <div className="flex gap-3 pt-1"><Btn variant="ghost" onClick={() => setForm(null)} className="flex-1">Cancel</Btn><Btn onClick={create} loading={busy} className="flex-1">Save as draft</Btn></div>
          </div>)}
      </Modal>

      <Modal open={!!termFor} onClose={() => setTermFor(null)} title={termFor?.status === "Draft" ? "Discard this draft?" : "Terminate this agreement?"}>
        <p className="text-sm text-slate-300 mb-3">{termFor?.status === "Active" ? "New bookings at this station will use the platform default commission from now on. Sessions already booked keep the rate they were booked at." : "The draft will be closed."}</p>
        <label htmlFor="term-reason" className="block text-xs text-slate-400 mb-1">Reason (required)</label>
        <input id="term-reason" value={reason} onChange={e => setReason(e.target.value)} className={`${field} mb-4`} style={fieldStyle} />
        <div className="flex gap-3"><Btn variant="ghost" onClick={() => setTermFor(null)} className="flex-1">Keep it</Btn><Btn variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={terminate} className="flex-1">Confirm</Btn></div>
      </Modal>
    </div>
  );
};

export default AdminAgreements;

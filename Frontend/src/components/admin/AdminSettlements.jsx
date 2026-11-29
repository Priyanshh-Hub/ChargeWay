import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Btn, Badge, Spinner, EmptyState, Modal } from '../ui/index';
import { modelOf } from '../../config/businessModels';
import StatementDetail from '../commercial/StatementDetail';
import { useEmailComposer, emailToast } from './EmailComposer';

// Admin → Settlements: where "what partners earned" becomes "what was actually
// paid". Generate statements for a period → review → approve → mark paid with
// the bank reference. A booking can only ever be in one statement.
const STATUS_COLOR = { Draft: "yellow", Approved: "blue", Paid: "green", Disputed: "red", Void: "purple" };
const FILTERS = ["All", "Draft", "Approved", "Paid", "Disputed", "Void"];
const inr = (n) => `₹${Math.abs(Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const lastMonth = () => {
  const n = new Date(), f = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - 1, 1)), t = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 0));
  return [f.toISOString().slice(0, 10), t.toISOString().slice(0, 10)];
};

const AdminSettlements = () => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All");
  const [[from, to], setPeriod] = useState(lastMonth());
  const [generating, setGenerating] = useState(false);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState(null);       // statement id being viewed
  const [payFor, setPayFor] = useState(null);   // statement being marked paid
  const [voidFor, setVoidFor] = useState(null);
  const [ref, setRef] = useState(""); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get("/settlements");
    if (res.ok) setList(res.data.settlements || []); else toast.error(res.error || "Couldn't load settlements");
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  // Runs the same job the server runs by itself every hour. Safe to repeat: periods that already have a statement are skipped.
  const runScheduled = async () => {
    setRunning(true);
    const res = await api.post("/settlements/run-scheduled", {});
    setRunning(false);
    if (!res.ok) return toast.error(res.error || "Couldn't run the scheduled job");
    const n = res.data.created?.length || 0;
    toast.success(n ? `${n} statement${n === 1 ? "" : "s"} created for closed periods.` : `Nothing new: ${res.data.skipped} period${res.data.skipped === 1 ? "" : "s"} already settled.`);
    load();
  };
  const generate = async () => {
    setGenerating(true);
    const res = await api.post("/settlements/generate", { from, to });
    setGenerating(false);
    if (!res.ok) return toast.error(res.error || "Couldn't generate statements");
    const n = res.data.created.length;
    toast.success(n ? `${n} draft statement${n === 1 ? "" : "s"} created — review and approve them below.` : "Nothing new to settle in that period.");
    load();
  };
  const compose = useEmailComposer();
  const act = async (fn) => { setBusy(true); const res = await fn(); setBusy(false); if (!res.ok) { toast.error(res.error || "That didn't work"); return false; } emailToast(res.data?.email); load(); return true; };
  // Show the draft email first; run the action only if the admin goes ahead.
  const withMail = async (event, s, extra, title, call) => { const c = await compose({ event, refId: s._id, title, ...extra }); if (!c) return false; return act(() => call(c.email)); };

  const shown = filter === "All" ? list : list.filter(s => s.status === filter);
  const direction = (s) => s.netPayable > 0 ? <span className="text-emerald-400">Pay partner {inr(s.netPayable)}</span> : s.netPayable < 0 ? <span className="text-amber-300">Partner pays {inr(s.netPayable)}</span> : <span className="text-slate-400">Nothing due</span>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-page text-white">Settlements</h2>
        <p className="text-slate-500 text-sm mt-1 max-w-2xl">What each partner station earned, netted against cash they collected themselves, and whether it has been paid. Each completed, paid session can appear in exactly one statement.</p>
      </div>

      <GlassCard className="p-5">
        <div className="flex items-end gap-3 flex-wrap">
          <div><label htmlFor="st-from" className="block text-xs text-slate-400 mb-1">From</label>
            <input id="st-from" type="date" value={from} onChange={e => setPeriod([e.target.value, to])} className="px-3 py-2 rounded-lg text-sm text-white border border-white/15" style={{ background: "#0a1410" }} /></div>
          <div><label htmlFor="st-to" className="block text-xs text-slate-400 mb-1">To (inclusive)</label>
            <input id="st-to" type="date" value={to} onChange={e => setPeriod([from, e.target.value])} className="px-3 py-2 rounded-lg text-sm text-white border border-white/15" style={{ background: "#0a1410" }} /></div>
          <Btn onClick={generate} loading={generating} className="px-5 py-2.5 text-sm">Generate statements</Btn>
          <button onClick={runScheduled} disabled={running} title="The server also does this automatically every hour, per each station's settlement cycle" className="px-4 py-2.5 rounded-xl text-sm border border-white/15 text-slate-200 hover:bg-white/5 disabled:opacity-50">{running ? "Running..." : "Run auto-settle now"}</button>
          <p className="text-xs text-slate-500 max-w-sm">Creates a Draft per partner station from sessions not yet settled. Safe to run again.</p>
        </div>
      </GlassCard>

      <div className="flex gap-2 flex-wrap" role="group" aria-label="Filter by status">
        {FILTERS.map(f => (
          <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border"
            style={{ background: filter === f ? "rgba(34,224,122,0.18)" : "transparent", borderColor: filter === f ? "#22E07A" : "rgba(255,255,255,0.12)", color: filter === f ? "#7CF2AE" : "#94a3b8" }}>
            {f}{f !== "All" ? ` (${list.filter(s => s.status === f).length})` : ` (${list.length})`}
          </button>
        ))}
      </div>

      {loading ? <div className="py-16 flex justify-center"><Spinner /></div>
        : shown.length === 0 ? <EmptyState title="No statements" subtitle={filter === "All" ? "Generate statements for a period to start." : `No ${filter} statements.`} />
        : (
          <div className="space-y-3">
            {shown.map(s => (
              <GlassCard key={s._id} className="p-4" data-testid="statement-row">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-white font-bold">{s.number}</span>{s.generatedBy === "scheduler" && <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(34,224,122,0.14)", color: "#22E07A" }}>Auto</span>}
                      <Badge color={STATUS_COLOR[s.status]}>{s.status}</Badge>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ color: modelOf(s).color, background: `${modelOf(s).color}1f` }}>{modelOf(s).short}</span>
                    </div>
                    <p className="text-slate-300 text-sm mt-1">{s.stationName}</p>
                    <p className="text-slate-500 text-xs">{day(s.periodFrom)} – {day(s.periodTo)} · {s.sessions} session{s.sessions === 1 ? "" : "s"} ({s.onlineSessions} online, {s.cashSessions} cash)</p>
                    {s.status === "Paid" && <p className="text-emerald-400 text-xs mt-1">Paid {day(s.paidAt)} · ref {s.paymentReference}</p>}
                    {s.status === "Disputed" && <p className="text-red-300 text-xs mt-1">Partner says: "{s.disputeNote}"</p>}
                    {s.status === "Void" && <p className="text-slate-500 text-xs mt-1">Voided: {s.voidReason}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold cw-figure">{direction(s)}</p>
                    <div className="flex gap-2 mt-2 justify-end flex-wrap">
                      <Btn variant="ghost" onClick={() => setOpen(s._id)} className="text-xs px-3 py-1.5">View</Btn>
                      {s.status === "Draft" && <Btn onClick={() => withMail("settlement.approved", s, {}, `Approve ${s.number}`, (email) => api.put(`/settlements/${s._id}/approve`, { email })).then(ok => ok && toast.success("Approved — the partner can now see it."))} loading={busy} className="text-xs px-3 py-1.5">Approve</Btn>}
                      {s.status === "Approved" && <Btn onClick={() => { setPayFor(s); setRef(""); }} className="text-xs px-3 py-1.5">Mark paid</Btn>}
                      {["Draft", "Approved", "Disputed"].includes(s.status) && <Btn variant="danger" onClick={() => { setVoidFor(s); setReason(""); }} className="text-xs px-3 py-1.5">Void</Btn>}
                    </div>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        )}

      <Modal open={!!open} onClose={() => setOpen(null)} title="Statement">{open && <StatementDetail id={open} />}</Modal>

      <Modal open={!!payFor} onClose={() => setPayFor(null)} title={`Mark ${payFor?.number} as paid`}>
        <p className="text-sm text-slate-300 mb-3">{payFor && (payFor.netPayable >= 0 ? `Record the transfer of ${inr(payFor.netPayable)} to ${payFor.stationName}.` : `Record that ${payFor.stationName} paid Chargeway ${inr(payFor.netPayable)}.`)}</p>
        <label htmlFor="pay-ref" className="block text-xs text-slate-400 mb-1">Bank / UPI reference (required)</label>
        <input id="pay-ref" value={ref} onChange={e => setRef(e.target.value)} placeholder="e.g. UTR 4012345678"
          className="w-full px-3 py-2.5 rounded-lg text-sm text-white border border-white/15 mb-4" style={{ background: "#0a1410" }} />
        <div className="flex gap-3">
          <Btn variant="ghost" onClick={() => setPayFor(null)} className="flex-1">Cancel</Btn>
          <Btn loading={busy} disabled={ref.trim().length < 4} className="flex-1"
            onClick={() => withMail("settlement.paid", payFor, { reference: ref }, `Payment confirmation for ${payFor.number}`, (email) => api.put(`/settlements/${payFor._id}/pay`, { reference: ref, email })).then(ok => { if (ok) { toast.success("Marked as paid."); setPayFor(null); } })}>Confirm paid</Btn>
        </div>
      </Modal>

      <Modal open={!!voidFor} onClose={() => setVoidFor(null)} title={`Void ${voidFor?.number}?`}>
        <p className="text-sm text-slate-300 mb-3">Its sessions go back into the pool and can be settled in a new statement. {voidFor?.status !== "Draft" && "The partner will be told it was withdrawn."}</p>
        <label htmlFor="void-reason" className="block text-xs text-slate-400 mb-1">Reason (required)</label>
        <input id="void-reason" value={reason} onChange={e => setReason(e.target.value)} className="w-full px-3 py-2.5 rounded-lg text-sm text-white border border-white/15 mb-4" style={{ background: "#0a1410" }} />
        <div className="flex gap-3">
          <Btn variant="ghost" onClick={() => setVoidFor(null)} className="flex-1">Keep it</Btn>
          <Btn variant="danger" loading={busy} disabled={reason.trim().length < 5} className="flex-1"
            onClick={() => withMail("settlement.void", voidFor, { reason }, `Withdraw ${voidFor.number}`, (email) => api.put(`/settlements/${voidFor._id}/void`, { reason, email })).then(ok => { if (ok) { toast.success("Voided."); setVoidFor(null); } })}>Void statement</Btn>
        </div>
      </Modal>
    </div>
  );
};

export default AdminSettlements;

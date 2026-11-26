import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Btn, Badge, Modal } from '../ui/index';
import StatementDetail from '../commercial/StatementDetail';

const STATUS_COLOR = { Approved: "blue", Paid: "green", Disputed: "red" };
const inr = (n) => `₹${Math.abs(Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

// Statements Chargeway has issued for this partner's stations, with what is
// owed in which direction, whether it has been paid, and a way to question it.
const ManagerStatements = ({ station }) => {
  const [list, setList] = useState([]);
  const [view, setView] = useState(null);
  const [disputeFor, setDisputeFor] = useState(null);
  const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get("/settlements");
    if (res.ok) setList((res.data.settlements || []).filter(s => !station || String(s.stationId) === String(station._id)));
  }, [station]);
  useEffect(() => { load(); }, [load]);

  if (list.length === 0) return null;   // nothing issued yet: no empty card
  const dispute = async () => {
    setBusy(true); const res = await api.put(`/settlements/${disputeFor._id}/dispute`, { note }); setBusy(false);
    if (!res.ok) return toast.error(res.error || "Couldn't send that");
    toast.success("Sent to Chargeway — we'll review it."); setDisputeFor(null); setNote(""); load();
  };

  return (
    <GlassCard className="p-6" data-testid="manager-statements">
      <h3 className="font-bold text-white">🧾 Settlement statements</h3>
      <p className="text-slate-500 text-xs mt-0.5 mb-4">What Chargeway and you owe each other, session by session. Cash you collected at the station is netted off.</p>
      <div className="space-y-3">
        {list.map(s => (
          <div key={s._id} className="rounded-xl border border-white/10 p-4 flex items-center justify-between gap-4 flex-wrap" style={{ background: "rgba(255,255,255,0.02)" }}>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap"><span className="text-white font-semibold text-sm">{s.number}</span><Badge color={STATUS_COLOR[s.status]}>{s.status}</Badge></div>
              <p className="text-slate-500 text-xs mt-1">{day(s.periodFrom)} – {day(s.periodTo)} · {s.sessions} sessions</p>
              {s.status === "Paid" && <p className="text-emerald-400 text-xs mt-1">Settled {day(s.paidAt)} · ref {s.paymentReference}</p>}
              {s.status === "Disputed" && <p className="text-red-300 text-xs mt-1">You raised: "{s.disputeNote}" — Chargeway is reviewing it.</p>}
            </div>
            <div className="text-right">
              <p className="text-sm font-bold cw-figure" style={{ color: s.netPayable >= 0 ? "#34d399" : "#fcd34d" }}>{s.netPayable >= 0 ? `Chargeway pays you ${inr(s.netPayable)}` : `You pay Chargeway ${inr(s.netPayable)}`}</p>
              <div className="flex gap-2 mt-2 justify-end">
                <Btn variant="ghost" onClick={() => setView(s._id)} className="text-xs px-3 py-1.5">Details</Btn>
                {s.status === "Approved" && <Btn variant="ghost" onClick={() => { setDisputeFor(s); setNote(""); }} className="text-xs px-3 py-1.5">Question this</Btn>}
              </div>
            </div>
          </div>
        ))}
      </div>
      <Modal open={!!view} onClose={() => setView(null)} title="Statement" maxWidth="max-w-2xl">{view && <StatementDetail id={view} />}</Modal>
      <Modal open={!!disputeFor} onClose={() => setDisputeFor(null)} title={`Question ${disputeFor?.number}`}>
        <label htmlFor="dispute-note" className="block text-xs text-slate-400 mb-1">What looks wrong? (at least 10 characters)</label>
        <textarea id="dispute-note" rows={4} value={note} onChange={e => setNote(e.target.value)} className="w-full px-3 py-2.5 rounded-lg text-sm text-white border border-white/15 mb-4" style={{ background: "#0a1410" }} />
        <div className="flex gap-3"><Btn variant="ghost" onClick={() => setDisputeFor(null)} className="flex-1">Cancel</Btn>
          <Btn loading={busy} disabled={note.trim().length < 10} onClick={dispute} className="flex-1">Send to Chargeway</Btn></div>
      </Modal>
    </GlassCard>
  );
};

export default ManagerStatements;

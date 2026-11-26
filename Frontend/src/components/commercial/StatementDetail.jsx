import React, { useEffect, useState } from 'react';
import { api } from '../../api/api';
import { Spinner } from '../ui/index';

const inr = (n) => `₹${Math.abs(Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// One statement, explained: totals, WHY the net is what it is (online vs
// cash), and every session line. Used by Admin and by the partner.
const StatementDetail = ({ id }) => {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.get(`/settlements/${id}`).then(r => r.ok ? setD(r.data) : setErr(r.error || "Couldn't load")); }, [id]);
  if (err) return <p className="text-red-400 text-sm">{err}</p>;
  if (!d) return <div className="py-8 flex justify-center"><Spinner /></div>;
  const s = d.settlement;
  const row = (label, value, note, strong) => (
    <div className={`flex justify-between gap-4 py-1.5 ${strong ? "border-t border-white/15 mt-1 pt-2" : ""}`}>
      <div><p className={`text-sm ${strong ? "font-bold text-white" : "text-slate-300"}`}>{label}</p>{note && <p className="text-[11px] text-slate-500">{note}</p>}</div>
      <p className={`text-sm cw-figure whitespace-nowrap ${strong ? "font-bold text-white" : "text-slate-200"}`}>{value}</p>
    </div>
  );
  return (
    <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1" data-testid="statement-detail">
      <div><p className="text-white font-bold">{s.number} · {s.stationName}</p><p className="text-emerald-300 text-sm mt-1">{d.summary}</p>
        <p className="text-[11px] text-slate-500 mt-1">{s.feeSource === "agreement" ? "Settled under this station's active agreement." : "No active agreement — settled at the platform default commission."}</p></div>
      <div>
        {row("Your earnings on all sessions", inr(s.partnerEarnings), `${s.sessions} sessions; Chargeway's share was ${inr(s.chargewayShare)} plus ${inr(s.platformFees)} in rider fees`)}
        {row(`Online sessions (${s.onlineSessions}): Chargeway collected the money`, `+ ${inr(s.owedToPartner - (s.guaranteeTopUp || 0) - Math.max(0, s.performanceAdjustment || 0))}`, "Chargeway owes you your share")}
        {s.guaranteeTopUp > 0 && row("Minimum guarantee top-up", `+ ${inr(s.guaranteeTopUp)}`, "Your earnings for the period were below the guaranteed minimum in your agreement")}
        {s.performance && s.performance.outcome !== "Off" && row(`Service level: ${s.performance.outcome}`, s.performanceAdjustment ? `${s.performanceAdjustment > 0 ? "+" : "−"} ${inr(Math.abs(s.performanceAdjustment))}` : inr(0),
          s.performance.slaPct == null ? (s.performance.note || "No faults to judge this period") : `${s.performance.onTime} of ${s.performance.faultsDue} faults fixed within ${s.performance.targetHours} h (${s.performance.slaPct}%). ${s.performance.note || ""}`)}
        {row(`Cash sessions (${s.cashSessions}): you collected the money`, `− ${inr(s.owedByPartner - Math.max(0, -(s.performanceAdjustment || 0)))}`, "You keep the cash, so you pay Chargeway its share")}
        {row(s.netPayable >= 0 ? "Chargeway pays you" : "You pay Chargeway", inr(s.netPayable), null, true)}
      </div>
      {s.status === "Paid" && <p className="text-xs text-emerald-400">Settled {new Date(s.paidAt).toLocaleDateString("en-IN")} · reference {s.paymentReference}{s.paymentNote ? ` · ${s.paymentNote}` : ""}</p>}
      <div>
        <p className="text-xs font-semibold text-slate-400 mb-2">Sessions in this statement</p>
        <div className="overflow-x-auto"><table className="w-full text-xs min-w-[520px]">
          <thead><tr className="text-left text-slate-500 border-b border-white/10"><th className="py-1.5 pr-3">Invoice</th><th className="pr-3">Charger</th><th className="pr-3">kWh</th><th className="pr-3">Paid by</th><th className="pr-3 text-right">Rider paid</th><th className="text-right">Your share</th></tr></thead>
          <tbody>{d.lines.map(l => (
            <tr key={l._id} className="border-b border-white/5 text-slate-300">
              <td className="py-1.5 pr-3 whitespace-nowrap">{l.invoiceNo || "—"}</td><td className="pr-3">{l.chargerLabel || `#${l.chargerId}`}</td><td className="pr-3 cw-figure">{l.energyKwh}</td>
              <td className="pr-3">{l.paymentMethod}</td><td className="pr-3 text-right cw-figure">{inr(l.totalCost)}</td><td className="text-right cw-figure">{inr(l.partnerPayout)}</td>
            </tr>))}</tbody>
        </table></div>
      </div>
    </div>
  );
};

export default StatementDetail;

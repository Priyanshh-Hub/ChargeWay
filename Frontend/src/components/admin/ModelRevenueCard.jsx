import React, { useEffect, useState } from 'react';
import { api } from '../../api/api';
import { GlassCard, Spinner } from '../ui/index';
import { BUSINESS_MODELS, MODEL_KEYS } from '../../config/businessModels';

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// Who earned what, by business model — from real completed, paid sessions.
const ModelRevenueCard = () => {
  const [days, setDays] = useState(90);
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { setD(null); api.get(`/analytics/by-model?days=${days}`).then(r => r.ok ? setD(r.data) : setErr(r.error || "Couldn't load")); }, [days]);

  return (
    <GlassCard className="p-6" data-testid="model-revenue">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div>
          <h3 className="font-bold text-white">Revenue by business model</h3>
          <p className="text-slate-500 text-xs mt-0.5 max-w-xl">Completed, paid sessions. "Chargeway keeps" = what riders paid minus the partner's share (platform fees + commission). On owned stations Chargeway keeps everything.</p>
        </div>
        <select aria-label="Period" value={days} onChange={e => setDays(Number(e.target.value))} className="px-3 py-1.5 rounded-lg text-xs text-white border border-white/15" style={{ background: "#0a1410" }}>
          {[30, 90, 180, 365].map(n => <option key={n} value={n}>Last {n} days</option>)}
        </select>
      </div>
      {err ? <p className="text-red-400 text-sm">{err}</p> : !d ? <div className="py-6 flex justify-center"><Spinner /></div> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead><tr className="text-left text-xs text-slate-500 border-b border-white/10">
              <th className="py-2 pr-3">Model</th><th className="pr-3 text-right">Sessions</th><th className="pr-3 text-right">Riders paid</th><th className="pr-3 text-right">Chargeway keeps</th><th className="text-right">Partners earn</th>
            </tr></thead>
            <tbody>
              {MODEL_KEYS.map(k => { const o = d.models.find(m => m.model === k) || {}; const m = BUSINESS_MODELS[k]; return (
                <tr key={k} className="border-b border-white/5" data-testid={`rev-${k}`}>
                  <td className="py-2.5 pr-3"><span className="inline-block w-2 h-2 rounded-full mr-2" style={{ background: m.color }} /><span className="text-slate-200">{m.short}</span></td>
                  <td className="pr-3 text-right text-slate-300 cw-figure">{o.sessions || 0}</td><td className="pr-3 text-right text-slate-300 cw-figure">{inr(o.riderPaid)}</td>
                  <td className="pr-3 text-right text-white font-semibold cw-figure">{inr(o.chargewayRevenue)}</td><td className="text-right text-slate-300 cw-figure">{inr(o.partnerEarnings)}</td>
                </tr>); })}
              <tr><td className="pt-3 text-white font-bold">Total</td><td className="pt-3 text-right text-white font-bold cw-figure">{d.total.sessions}</td><td className="pt-3 text-right text-white font-bold cw-figure">{inr(d.total.riderPaid)}</td>
                <td className="pt-3 text-right text-emerald-400 font-bold cw-figure">{inr(d.total.chargewayRevenue)}</td><td className="pt-3 text-right text-white font-bold cw-figure">{inr(d.total.partnerEarnings)}</td></tr>
            </tbody>
          </table>
        </div>)}
    </GlassCard>
  );
};

export default ModelRevenueCard;

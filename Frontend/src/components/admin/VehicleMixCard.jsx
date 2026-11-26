import React, { useEffect, useState } from 'react';
import { api } from '../../api/api';
import { GlassCard, Spinner } from '../ui/index';
import Icon from '../ui/Icon';
import { VEHICLE_CLASSES } from '../../config/vehicleClasses';

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// Sessions, energy and revenue by vehicle class, plus how much of the network is built for buses and trucks.
const VehicleMixCard = () => {
  const [days, setDays] = useState(90);
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { setD(null); api.get(`/analytics/by-vehicle?days=${days}`).then(r => r.ok ? setD(r.data) : setErr(r.error || "Couldn't load")); }, [days]);

  return (
    <GlassCard className="p-6" data-testid="vehicle-mix">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div>
          <h3 className="font-bold text-white">Cars vs buses &amp; trucks</h3>
          <p className="text-slate-500 text-xs mt-0.5 max-w-xl">Completed sessions by vehicle class. A heavy session is worth many car sessions, so this shows whether the heavy bays earn their space.</p>
        </div>
        <select aria-label="Period" value={days} onChange={e => setDays(Number(e.target.value))} className="px-3 py-1.5 rounded-lg text-xs text-white border border-white/15" style={{ background: "#0f192d" }}>
          {[30, 90, 180, 365].map(n => <option key={n} value={n}>Last {n} days</option>)}
        </select>
      </div>
      {err ? <p className="text-red-400 text-sm">{err}</p> : !d ? <div className="py-6 flex justify-center"><Spinner /></div> : (
        <>
          <p className="text-xs text-slate-400 mb-3">
            <span className="text-white font-semibold cw-figure">{d.network.heavyStations}</span> of {d.network.stations} stations and <span className="text-white font-semibold cw-figure">{d.network.heavyGuns}</span> of {d.network.totalGuns} guns can serve buses/trucks{d.network.heavyMaxKw ? ` (up to ${d.network.heavyMaxKw} kW)` : ""}.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[520px]">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-white/10">
                <th className="py-2 pr-3">Vehicle</th><th className="pr-3 text-right">Sessions</th><th className="pr-3 text-right">Energy (kWh)</th><th className="pr-3 text-right">Revenue</th><th className="text-right">Avg / session</th>
              </tr></thead>
              <tbody>
                {d.classes.map(c => {
                  const info = VEHICLE_CLASSES[c.category];
                  return (
                    <tr key={c.category} className="border-b border-white/5 text-slate-300">
                      <td className="py-2 pr-3"><span className="inline-flex items-center gap-2 font-semibold" style={{ color: info.color }}><Icon name={info.icon} className="w-4 h-4" />{info.plural}</span></td>
                      <td className="pr-3 text-right cw-figure">{c.sessions}</td>
                      <td className="pr-3 text-right cw-figure">{c.energyKwh}</td>
                      <td className="pr-3 text-right cw-figure">{inr(c.revenue)}</td>
                      <td className="text-right cw-figure">{inr(c.avgRevenuePerSession)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </GlassCard>
  );
};

export default VehicleMixCard;

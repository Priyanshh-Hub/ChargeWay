import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/api';
import { GlassCard, Spinner, EmptyState, StatCard } from '../ui/index';
import Icon from '../ui/Icon';
import SavingsCalculator from '../shared/SavingsCalculator';
import { VEHICLE_CLASSES, classInfo, rememberInterest } from '../../config/vehicleClasses';

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// One screen for everyone who runs more than one vehicle: what's charging now, what each vehicle costs
// per km, and where to send the next one. Everything comes from real bookings (GET /api/fleet/summary).
const FleetHub = ({ user }) => {
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { setD(null); api.get(`/fleet/summary?days=${days}`).then(r => r.ok ? setD(r.data) : setErr(r.error || "Couldn't load your fleet")); }, [days]);

  const book = (cls) => { rememberInterest(cls); navigate("/stations"); };
  if (err) return <p className="text-red-400 text-sm">{err}</p>;
  if (!d) return <Spinner text="Loading your fleet…" />;
  const company = d.account?.fleet?.companyName;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-black text-white">{company || "Fleet Hub"}</h1>
          <p className="text-slate-400 text-sm mt-1">{company ? "Fleet Hub · " : ""}Every vehicle, what it costs to run, and where it is charging right now.</p>
        </div>
        <select aria-label="Period" value={days} onChange={e => setDays(Number(e.target.value))} className="px-3 py-2 rounded-lg text-xs text-white border border-white/15" style={{ background: "#0f192d" }}>
          {[7, 30, 90, 365].map(n => <option key={n} value={n}>Last {n} days</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Vehicles" value={d.totals.vehicles} icon="fleet" color="#1FE08F" />
        <StatCard label="Charging / booked now" value={d.totals.activeNow} icon="bolt" color="#F5B83D" />
        <StatCard label="Energy" value={`${d.totals.energyKwh} kWh`} icon="battery" color="#12B6E8" />
        <StatCard label="Spend" value={inr(d.totals.spend)} icon="wallet" color="#A78BFA" />
      </div>

      {d.live.length > 0 && (
        <GlassCard className="p-5">
          <h2 className="font-bold text-white mb-3">Live &amp; upcoming</h2>
          <div className="space-y-2">
            {d.live.map(b => (
              <div key={b._id} className="flex items-center justify-between gap-3 flex-wrap rounded-xl px-4 py-3" style={{ background: "rgba(255,255,255,0.03)" }}>
                <div className="flex items-center gap-3">
                  <Icon name={classInfo(b.vehicleCategory).icon} className="w-5 h-5" style={{ color: classInfo(b.vehicleCategory).color }} />
                  <div><p className="text-white text-sm font-semibold font-mono">{b.vehicleNumber}</p><p className="text-slate-400 text-xs">{b.stationName} · {b.chargerLabel} · {b.timeSlot}</p></div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold" style={{ color: b.charging ? "#1FE08F" : "#F5B83D" }}>{b.charging ? "Charging" : "Booked"}</p>
                  {!b.charging && b.checkInOtp && <p className="text-xs text-slate-400">Check-in code <span className="text-white font-mono">{b.checkInOtp}</span></p>}
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <GlassCard className="p-5">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="font-bold text-white">Vehicles</h2>
          <div className="flex gap-2">
            <button onClick={() => navigate("/vehicles")} className="text-xs font-semibold text-[#1FE08F] hover:underline">Manage vehicles</button>
            <button onClick={() => navigate("/trip-planner")} className="text-xs font-semibold text-[#12B6E8] hover:underline">Plan a trip</button>
          </div>
        </div>
        {d.vehicles.length === 0 ? (
          <EmptyState icon="car" title="No vehicles yet" subtitle="Add your buses, trucks or vans to see cost per km and book them." action={<button onClick={() => navigate("/vehicles")} className="text-[#1FE08F] text-sm">Add a vehicle</button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-white/10">
                <th className="py-2 pr-3">Vehicle</th><th className="pr-3 text-right">Sessions</th><th className="pr-3 text-right">kWh</th><th className="pr-3 text-right">Spend</th><th className="pr-3 text-right" title="Estimate: all-in ₹/kWh ÷ km per kWh">₹ / km</th><th></th>
              </tr></thead>
              <tbody>
                {d.vehicles.map(v => {
                  const i = VEHICLE_CLASSES[v.category];
                  return (
                    <tr key={v._id} className="border-b border-white/5 text-slate-300">
                      <td className="py-2.5 pr-3"><div className="flex items-center gap-2"><Icon name={i.icon} className="w-4 h-4" style={{ color: i.color }} /><div><p className="text-white font-semibold">{v.nickname || `${v.brand} ${v.model}`}</p><p className="text-xs text-slate-500 font-mono">{v.vehicleNumber}</p></div></div></td>
                      <td className="pr-3 text-right cw-figure">{v.sessions}</td>
                      <td className="pr-3 text-right cw-figure">{v.energyKwh}</td>
                      <td className="pr-3 text-right cw-figure">{inr(v.spend)}</td>
                      <td className="pr-3 text-right cw-figure">{v.costPerKm != null ? `₹${v.costPerKm}` : "—"}</td>
                      <td className="text-right">{v.activeBooking ? <span className="text-xs text-[#F5B83D]">{v.activeBooking.charging ? "Charging" : "Booked"}</span> : <button onClick={() => book(v.category)} className="text-xs font-semibold text-[#1FE08F] hover:underline">Find a bay</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] text-slate-500 mt-3">₹/km is an estimate from your real charging spend and the vehicle's rated efficiency; it shows "—" until the vehicle has a completed session.</p>
      </GlassCard>

      <div>
        <h2 className="font-bold text-white mb-3">What switching saves</h2>
        <SavingsCalculator initialClass={d.vehicles.find(v => v.category === "bus" || v.category === "truck")?.category || "van"} vehicles={Math.max(1, d.totals.vehicles)} />
      </div>
    </div>
  );
};

export default FleetHub;

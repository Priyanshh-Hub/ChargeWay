import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/api';
import { GlassCard, Spinner } from '../ui/index';
import Icon from '../ui/Icon';
import { classOf, classInfo, supportsClass, supportOf, baseRateFor, isHeavy, fmtDuration, minutesFor, rememberInterest } from '../../config/vehicleClasses';

const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Plans how many charging stops a journey needs for a specific vehicle, then lists the stations that can
// actually take that vehicle class. Distance is entered by the driver (no live routing), so it is an estimate.
const TripPlanner = ({ user }) => {
  const navigate = useNavigate();
  const vehicles = user?.cars || [];
  const [vi, setVi] = useState(Math.max(0, vehicles.findIndex(c => c.isFavorite)));
  const v = vehicles[vi];
  const cls = classOf(v);
  const [km, setKm] = useState(250);
  const [soc, setSoc] = useState(90);
  const [stations, setStations] = useState(null);
  useEffect(() => { api.get("/stations").then(r => setStations(r.ok ? r.data.stations : [])); }, []);

  const plan = useMemo(() => {
    if (!v) return null;
    const range = Number(v.range_km) || (isHeavy(cls) ? 200 : 300);
    const eff = Number(v.efficiency) || (isHeavy(cls) ? 0.8 : 7);
    const usableFirst = range * 0.9 * (soc / 100) - range * 0.1;    // keep a 10% reserve
    const usableFull = range * 0.7;                                 // charge 10% → 80%
    const need = Math.max(0, km - Math.max(0, usableFirst));
    const stops = need <= 0 ? 0 : Math.ceil(need / usableFull);
    const kwh = km / eff;
    const kw = Math.min(Number(v.maxChargeKw) || 60, 150);
    const perStopKwh = stops ? (km - Math.max(0, usableFirst)) / stops / eff : 0;
    return { range, eff, stops, kwh, perStopKwh, perStopMin: stops ? minutesFor(perStopKwh, kw) : 0, kw };
  }, [v, km, soc, cls]);

  const options = useMemo(() => (stations || []).filter(s => s.status === "Online" && supportsClass(s, cls))
    .sort((a, b) => (supportOf(b).heavyMaxKw || Math.max(0, ...(b.chargers || []).map(c => c.power || 0))) - (supportOf(a).heavyMaxKw || Math.max(0, ...(a.chargers || []).map(c => c.power || 0)))).slice(0, 6), [stations, cls]);

  if (!v) return <GlassCard className="p-8 text-center"><p className="text-white font-semibold mb-2">Add a vehicle to plan a trip</p><button onClick={() => navigate("/vehicles")} className="text-[#1FE08F] text-sm">Add a vehicle</button></GlassCard>;
  const info = classInfo(cls);
  const input = "w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none border cw-figure";
  const st = { background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.12)" };

  return (
    <div className="space-y-6 max-w-3xl">
      <div><h1 className="text-2xl font-black text-white">Trip planner</h1><p className="text-slate-400 text-sm mt-1">How many charging stops your journey needs, and which stations can take your vehicle.</p></div>
      <GlassCard className="p-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-[11px] text-slate-400">Vehicle
            <select value={vi} onChange={e => setVi(Number(e.target.value))} className={input} style={{ ...st, background: "rgba(30,40,60,1)" }}>
              {vehicles.map((c, i) => <option key={c._id || i} value={i}>{c.nickname || `${c.brand} ${c.model}`} · {c.vehicleNumber}</option>)}
            </select>
          </label>
          <label className="text-[11px] text-slate-400">Trip distance (km)<input type="number" min="1" value={km} onChange={e => setKm(Math.max(1, parseFloat(e.target.value) || 1))} className={input} style={st} /></label>
          <label className="text-[11px] text-slate-400">Starting charge (%)<input type="number" min="5" max="100" value={soc} onChange={e => setSoc(Math.min(100, Math.max(5, parseFloat(e.target.value) || 5)))} className={input} style={st} /></label>
        </div>
      </GlassCard>

      {plan && (
        <GlassCard className="p-5">
          <div className="flex items-center gap-2 mb-3"><Icon name={info.icon} className="w-5 h-5" style={{ color: info.color }} /><h2 className="font-bold text-white">{plan.stops === 0 ? "No charging stop needed" : `${plan.stops} charging stop${plan.stops > 1 ? "s" : ""}`}</h2></div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl p-3" style={{ background: "rgba(255,255,255,0.04)" }}><p className="text-[10px] uppercase tracking-wider text-slate-500">Energy</p><p className="text-white font-black cw-figure">{Math.round(plan.kwh)} kWh</p></div>
            <div className="rounded-xl p-3" style={{ background: "rgba(255,255,255,0.04)" }}><p className="text-[10px] uppercase tracking-wider text-slate-500">Per stop</p><p className="text-white font-black cw-figure">{plan.stops ? fmtDuration(plan.perStopMin) : "—"}</p></div>
            <div className="rounded-xl p-3" style={{ background: "rgba(31,224,143,0.08)" }}><p className="text-[10px] uppercase tracking-wider text-slate-500">Approx. cost</p><p className="font-black cw-figure" style={{ color: "#1FE08F" }}>{inr(plan.kwh * (options[0] ? baseRateFor(options[0], cls) : 18))}</p></div>
          </div>
          <p className="text-[11px] text-slate-500 mt-3">Assumes the vehicle's rated {plan.range} km range, a 10% reserve and charging to 80% at up to {plan.kw} kW. Real range varies with load, speed, hills and weather.</p>
        </GlassCard>
      )}

      <GlassCard className="p-5">
        <h2 className="font-bold text-white mb-3">Stations that can charge a {info.label.toLowerCase()}</h2>
        {!stations ? <Spinner /> : options.length === 0 ? <p className="text-slate-400 text-sm">No online station supports this vehicle yet.</p> : (
          <div className="space-y-2">
            {options.map(s => { const sup = supportOf(s); return (
              <button key={s._id} onClick={() => { rememberInterest(cls); navigate(`/stations/${s._id}`); }} className="w-full text-left flex items-center justify-between gap-3 rounded-xl px-4 py-3 hover:bg-white/5 transition-all" style={{ background: "rgba(255,255,255,0.03)" }}>
                <div className="min-w-0"><p className="text-white text-sm font-semibold truncate">{s.name}</p><p className="text-slate-400 text-xs truncate">{s.address}</p></div>
                <div className="text-right flex-shrink-0"><p className="text-xs text-white cw-figure">up to {isHeavy(cls) ? sup.heavyMaxKw : Math.max(0, ...(s.chargers || []).map(c => c.power || 0))} kW</p><p className="text-xs cw-figure" style={{ color: "#1FE08F" }}>₹{baseRateFor(s, cls)}/kWh</p></div>
              </button>); })}
          </div>
        )}
      </GlassCard>
    </div>
  );
};

export default TripPlanner;

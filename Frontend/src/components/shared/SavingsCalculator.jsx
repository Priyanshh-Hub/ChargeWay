import React, { useMemo, useState } from 'react';
import { CLASS_KEYS, VEHICLE_CLASSES } from '../../config/vehicleClasses';
import Icon from '../ui/Icon';

// Indicative defaults only — every number is editable, and the result is labelled an estimate.
// diesel: km per litre; ev: km per kWh; kmDay: typical daily running.
const DEFAULTS = {
  car:   { dieselKmL: 15,  evKmKwh: 6.5, kmDay: 40  },
  van:   { dieselKmL: 12,  evKmKwh: 5,   kmDay: 100 },
  bus:   { dieselKmL: 3.5, evKmKwh: 0.9, kmDay: 200 },
  truck: { dieselKmL: 4,   evKmKwh: 0.6, kmDay: 250 },
};
const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Used on the public Fleets page and inside the Fleet Hub, so a prospect and a customer see the same maths.
const SavingsCalculator = ({ initialClass = "bus", vehicles = 10 }) => {
  const [cls, setCls] = useState(initialClass);
  const [n, setN] = useState(vehicles);
  const [d, setD] = useState({ ...DEFAULTS[initialClass], diesel: 92, rate: 18 });
  const pick = (k) => { setCls(k); setD(p => ({ ...p, ...DEFAULTS[k] })); };
  const num = (k) => (e) => setD(p => ({ ...p, [k]: parseFloat(e.target.value) || 0 }));

  const r = useMemo(() => {
    const perKmDiesel = d.dieselKmL > 0 ? d.diesel / d.dieselKmL : 0;
    const perKmEv = d.evKmKwh > 0 ? d.rate / d.evKmKwh : 0;
    const yearKm = d.kmDay * 330 * n;           // 330 running days a year
    return { perKmDiesel, perKmEv, yearly: (perKmDiesel - perKmEv) * yearKm, yearKm, co2: Math.max(0, yearKm / Math.max(d.dieselKmL, 0.1) * 2.68 / 1000) };
  }, [d, n]);

  const input = "w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none border cw-figure";
  const st = { background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.12)" };
  return (
    <div className="rounded-2xl border border-white/10 p-5 sm:p-6" style={{ background: "rgba(15,25,45,0.8)" }} data-testid="savings-calc">
      <div className="flex gap-2 flex-wrap mb-4" role="group" aria-label="Vehicle type">
        {CLASS_KEYS.map(k => {
          const i = VEHICLE_CLASSES[k], on = cls === k;
          return <button key={k} type="button" onClick={() => pick(k)} aria-pressed={on} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border"
            style={{ borderColor: on ? i.color : "rgba(255,255,255,0.1)", background: on ? `${i.color}1f` : "transparent", color: on ? i.color : "#94a3b8" }}><Icon name={i.icon} className="w-4 h-4" />{i.plural}</button>;
        })}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label className="text-[11px] text-slate-400">Vehicles<input type="number" min="1" value={n} onChange={e => setN(Math.max(1, parseInt(e.target.value) || 1))} className={input} style={st} /></label>
        <label className="text-[11px] text-slate-400">km per day each<input type="number" value={d.kmDay} onChange={num("kmDay")} className={input} style={st} /></label>
        <label className="text-[11px] text-slate-400">Diesel ₹/litre<input type="number" value={d.diesel} onChange={num("diesel")} className={input} style={st} /></label>
        <label className="text-[11px] text-slate-400">Diesel km/litre<input type="number" step="0.1" value={d.dieselKmL} onChange={num("dieselKmL")} className={input} style={st} /></label>
        <label className="text-[11px] text-slate-400">EV km/kWh<input type="number" step="0.1" value={d.evKmKwh} onChange={num("evKmKwh")} className={input} style={st} /></label>
        <label className="text-[11px] text-slate-400">Charging ₹/kWh<input type="number" step="0.5" value={d.rate} onChange={num("rate")} className={input} style={st} /></label>
      </div>
      <div className="grid grid-cols-3 gap-3 mt-5 text-center">
        <div className="rounded-xl p-3" style={{ background: "rgba(255,255,255,0.04)" }}><p className="text-[10px] uppercase tracking-wider text-slate-500">Diesel</p><p className="text-lg font-black text-white cw-figure">₹{r.perKmDiesel.toFixed(1)}<span className="text-xs font-normal text-slate-400">/km</span></p></div>
        <div className="rounded-xl p-3" style={{ background: "rgba(31,224,143,0.08)" }}><p className="text-[10px] uppercase tracking-wider text-slate-500">Electric</p><p className="text-lg font-black cw-figure" style={{ color: "#1FE08F" }}>₹{r.perKmEv.toFixed(1)}<span className="text-xs font-normal text-slate-400">/km</span></p></div>
        <div className="rounded-xl p-3" style={{ background: "rgba(18,182,232,0.08)" }}><p className="text-[10px] uppercase tracking-wider text-slate-500">Saved / year</p><p className="text-lg font-black cw-figure" style={{ color: "#12B6E8" }}>{r.yearly > 0 ? inr(r.yearly) : "—"}</p></div>
      </div>
      <p className="text-[11px] text-slate-500 mt-3">Estimate for fuel/energy only, over 330 running days{r.co2 > 1 ? `, avoiding about ${Math.round(r.co2)} t of CO₂` : ""}. Excludes vehicle price, maintenance and tolls. Your real figures will differ — edit any box.</p>
    </div>
  );
};

export default SavingsCalculator;

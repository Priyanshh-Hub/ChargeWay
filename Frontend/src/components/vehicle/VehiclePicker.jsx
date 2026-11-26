import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { brandsForCategory, modelsFor } from '../../constants/carData';
import { VEHICLE_NUMBER_REGEX } from '../../constants/validation';
import { CLASS_KEYS, VEHICLE_CLASSES, isHeavy, recallInterest, rememberInterest } from '../../config/vehicleClasses';
import { InputField, Btn, Alert, Badge } from '../ui/index';
import Icon from '../ui/Icon';
import RealCarImage from './RealCarImage';
import VehicleStyleFields from './VehicleStyleFields';

// One vehicle picker for the first-run setup AND "Add a vehicle":
//   class (car / van / bus / truck) -> brand -> model -> details -> onSubmit(payload)
// The class defaults to what the visitor said they drive on the landing page, so the journey
// the website started continues here instead of starting over.
const VehiclePicker = ({ onSubmit, submitLabel = "Save vehicle", loading = false, error = "", compact = false }) => {
  const [category, setCategory] = useState(() => recallInterest() || "car");
  const [phase, setPhase] = useState("brand");           // brand | model | details
  const [brand, setBrand] = useState(null);
  const [selected, setSelected] = useState(null);
  const [brandSearch, setBrandSearch] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [color, setColor] = useState("");
  const [connector, setConnector] = useState("CCS2");
  const [nickname, setNickname] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [spec, setSpec] = useState({ battery_kwh: "", range_km: "", maxChargeKw: "" });

  const heavy = isHeavy(category);
  const cls = VEHICLE_CLASSES[category];

  useEffect(() => { if (selected) { setColor(selected.color || ""); setConnector(selected.connectorType || "CCS2"); setSpec({ battery_kwh: selected.battery_kwh ?? "", range_km: selected.range_km ?? "", maxChargeKw: selected.maxChargeKw ?? "" }); } }, [selected]);

  const pickCategory = (k) => { setCategory(k); rememberInterest(k); setPhase("brand"); setBrand(null); setSelected(null); setBrandSearch(""); };
  const brands = useMemo(() => brandsForCategory(category).filter(b => b.name.toLowerCase().includes(brandSearch.trim().toLowerCase())), [category, brandSearch]);
  const models = useMemo(() => modelsFor(category, brand).filter(m => m.model.toLowerCase().includes(modelSearch.trim().toLowerCase())), [category, brand, modelSearch]);
  const vnOk = VEHICLE_NUMBER_REGEX.test(vehicleNumber.replace(/\s/g, ""));
  const num = (v) => (v === "" || v == null ? null : Number(v));
  const specOk = !heavy || (num(spec.battery_kwh) > 0 && num(spec.range_km) > 0);

  const submit = () => {
    if (!selected || !vnOk || !specOk) return;
    const battery = num(spec.battery_kwh) ?? selected.battery_kwh, range = num(spec.range_km) ?? selected.range_km;
    const { indicative, ...rest } = selected;
    onSubmit({
      ...rest, category, color, connectorType: connector, nickname: nickname.trim(),
      vehicleNumber: vehicleNumber.replace(/\s/g, ""),
      battery_kwh: battery, range_km: range,
      efficiency: battery > 0 && range > 0 ? Math.round((range / battery) * 100) / 100 : selected.efficiency,
      maxChargeKw: num(spec.maxChargeKw) ?? selected.maxChargeKw ?? null,
    });
  };

  return (
    <div>
      {/* Vehicle class */}
      <div role="tablist" aria-label="Vehicle type" className="grid grid-cols-4 gap-2 mb-5">
        {CLASS_KEYS.map(k => {
          const c = VEHICLE_CLASSES[k], on = k === category;
          return (
            <button key={k} role="tab" aria-selected={on} type="button" onClick={() => pickCategory(k)}
              className="rounded-xl py-2.5 px-1 flex flex-col items-center gap-1 border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1FE08F]"
              style={{ background: on ? `${c.color}1f` : "rgba(255,255,255,0.03)", borderColor: on ? `${c.color}88` : "rgba(255,255,255,0.1)", color: on ? c.color : "#94a3b8" }}>
              <Icon name={c.icon} className="w-6 h-6" />
              <span className="text-xs font-bold">{c.plural}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-slate-500 -mt-2 mb-4">{cls.tagline}</p>

      {phase === "brand" && (
        <div>
          <div className="relative mb-4">
            <Icon name="search" className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input value={brandSearch} onChange={e => setBrandSearch(e.target.value)} placeholder="Search maker" aria-label="Search maker"
              className="w-full rounded-xl pl-10 pr-4 py-2.5 text-white text-sm outline-none border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
          </div>
          <div className={`grid grid-cols-3 ${compact ? "sm:grid-cols-4" : "sm:grid-cols-4 lg:grid-cols-6"} gap-3 max-h-80 overflow-y-auto pr-1`}>
            {brands.map(b => (
              <motion.button key={b.name} type="button" whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} onClick={() => { setBrand(b.name); setPhase("model"); setModelSearch(""); }}
                className="rounded-xl p-3 border border-white/10 flex flex-col items-center justify-center gap-2 h-24 hover:border-[#1FE08F]/50 transition-all" style={{ background: "rgba(15,25,45,0.8)" }}>
                {b.logo ? <img src={b.logo} alt="" className="h-7 w-auto object-contain" onError={e => { e.target.style.display = "none"; }} /> : <Icon name={cls.icon} className="w-7 h-7 text-slate-500" />}
                <p className="text-xs font-semibold text-slate-300 text-center leading-tight">{b.name}</p>
              </motion.button>
            ))}
            {brands.length === 0 && <p className="col-span-full text-sm text-slate-500 text-center py-6">No maker matches “{brandSearch}”.</p>}
          </div>
        </div>
      )}

      {phase === "model" && (
        <div>
          <button type="button" onClick={() => setPhase("brand")} className="text-[#1FE08F] text-sm mb-3 hover:text-[#6DF0B8]">← Back to makers</button>
          <div className="relative mb-4">
            <Icon name="search" className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input value={modelSearch} onChange={e => setModelSearch(e.target.value)} placeholder={`Search ${brand} models`} aria-label="Search models"
              className="w-full rounded-xl pl-10 pr-4 py-2.5 text-white text-sm outline-none border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
          </div>
          {heavy || category === "van" ? <p className="text-[11px] text-amber-300/80 mb-3">Figures for vans, buses and trucks are typical, rounded values. You'll confirm them on the next step.</p> : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
            {models.map(m => (
              <button key={m.model} type="button" onClick={() => { setSelected(m); setPhase("details"); }}
                className="text-left rounded-xl p-3 border border-white/10 hover:border-[#1FE08F]/50 transition-all flex gap-3" style={{ background: "rgba(15,25,45,0.8)" }}>
                <div className="w-20 h-16 rounded-lg flex-shrink-0 overflow-hidden bg-slate-900/60">
                  <RealCarImage brand={m.brand} model={m.model} color={m.color} connectorType={m.connectorType} category={category} size="sm" />
                </div>
                <div>
                  <p className="font-bold text-white text-sm">{m.model}</p>
                  <p className="text-xs text-slate-500">{m.range_km} km · {m.battery_kwh} kWh</p>
                  <Badge color="purple">{m.connectorType}</Badge>
                </div>
              </button>
            ))}
            {models.length === 0 && <p className="col-span-full text-sm text-slate-500 text-center py-6">No {cls.plural.toLowerCase()} from {brand} match.</p>}
          </div>
        </div>
      )}

      {phase === "details" && selected && (
        <div className="space-y-4">
          <button type="button" onClick={() => setPhase("model")} className="text-[#1FE08F] text-sm hover:text-[#6DF0B8]">← Back to models</button>
          <div className="flex items-center gap-3 p-3 rounded-xl" style={{ background: "rgba(31,224,143,0.05)" }}>
            <div className="w-20 h-14 rounded-lg overflow-hidden bg-slate-900/60 flex-shrink-0">
              <RealCarImage brand={selected.brand} model={selected.model} color={color || selected.color} connectorType={connector} category={category} size="sm" />
            </div>
            <div>
              <p className="font-bold text-white text-sm">{selected.brand} {selected.model}</p>
              <p className="text-xs text-slate-500">{cls.label}</p>
            </div>
          </div>
          <Alert message={error} />

          {(heavy || category === "van") && (
            <div className="rounded-xl border border-white/10 p-4" style={{ background: "rgba(255,255,255,0.03)" }}>
              <p className="text-sm font-semibold text-white mb-1">Confirm your vehicle's numbers</p>
              <p className="text-xs text-slate-500 mb-3">These drive the energy, cost and charge-time estimates. Take them from your vehicle's documents; the maximum charge power matters most, because a vehicle can't charge faster than it accepts.</p>
              <div className="grid grid-cols-3 gap-3">
                {[["battery_kwh", "Battery (kWh)", "e.g. 250"], ["range_km", "Real range (km)", "e.g. 200"], ["maxChargeKw", "Max charge (kW)", "e.g. 150"]].map(([k, l, ph]) => (
                  <label key={k} className="block">
                    <span className="block text-[11px] text-slate-400 mb-1">{l}</span>
                    <input type="number" min="0" inputMode="decimal" value={spec[k]} onChange={e => setSpec(s => ({ ...s, [k]: e.target.value }))} placeholder={ph}
                      className="w-full rounded-lg px-3 py-2 text-white text-sm outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.12)" }} />
                  </label>
                ))}
              </div>
            </div>
          )}

          <VehicleStyleFields color={color} onColor={setColor} connector={connector} onConnector={setConnector} />
          <InputField label="Nickname (optional)" value={nickname} onChange={e => setNickname(e.target.value)} placeholder={heavy ? "e.g. Route 17 · Bus 01" : "e.g. My daily driver"} />
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Registration number <span className="text-red-400">*</span></label>
            <input type="text" value={vehicleNumber} onChange={e => setVehicleNumber(e.target.value.toUpperCase())} placeholder="e.g. MH12AB3456"
              className="w-full rounded-xl px-4 py-2.5 text-white text-center text-lg font-mono tracking-widest outline-none border"
              style={{ background: "rgba(255,255,255,0.05)", borderColor: vnOk ? "rgba(31,224,143,0.5)" : "rgba(255,255,255,0.1)" }} />
            {vehicleNumber && !vnOk && <p className="text-red-400 text-xs mt-1 text-center">Invalid format. Try MH12AB3456</p>}
            {heavy && <p className="text-[11px] text-slate-500 mt-1 text-center">Buses and trucks must be saved here before they can book a heavy-vehicle bay.</p>}
          </div>
          <Btn onClick={submit} disabled={!vnOk || !specOk} loading={loading} className="w-full">{submitLabel}</Btn>
        </div>
      )}
    </div>
  );
};

export default VehiclePicker;

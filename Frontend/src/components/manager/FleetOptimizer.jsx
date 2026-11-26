import React, { useState, useMemo, useEffect } from 'react';
import { api } from '../../api/api';
import toast from 'react-hot-toast';
import { groupUnits } from '../../utils/chargers';
import { motion } from 'framer-motion';
import { GlassCard, Btn } from '../ui/index';
import Icon from '../ui/Icon';
import { optimizeFleetCharging } from '../../utils/fleetOptimizer';
import { isPeakHour } from '../../utils/pricing';

// Fleet Charging Optimization (upgrade blueprint, Innovation 5) — a
// planning tool for delivery, taxi, corporate, logistics, bus, or rental
// fleet customers charging multiple vehicles at once. Self-contained
// simulator: every vehicle and charger here is entered by whoever's
// using it, not pulled from real bookings, so nothing on this page
// should ever be read as live station data. See utils/fleetOptimizer.js
// for the actual scheduling algorithm.
const PRIORITIES = ["High", "Medium", "Low"];

const defaultVehicle = (n) => ({
  id: `v${n}`, name: `Vehicle ${n}`, currentPct: 30, targetPct: 90,
  batteryKwh: 40, departureIn: 120, priority: "Medium", maxChargeKw: "", arrivesIn: 0,
});
const defaultCharger = (n) => ({ id: n, powerKw: 30 });

// "2026-10-15" + "05:30 PM" → epoch ms (local time), matching how bookings store their slot.
const slotStartMs = (b) => {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(b.timeSlot || "").trim());
  if (!m || !b.date) return NaN;
  let h = Number(m[1]) % 12; if (/pm/i.test(m[3])) h += 12;
  const [y, mo, d] = String(b.date).split("-").map(Number);
  return new Date(y, mo - 1, d, h, Number(m[2])).getTime();
};

const PRIORITY_COLOR = { High: "#22E07A", Medium: "#12B5CB", Low: "#94a3b8" };
const fmtMin = (m) => `${m >= 60 ? `${Math.floor(m / 60)}h ` : ""}${Math.round(m % 60)}m`;

/** Timeline of who charges when on which lane, plus the site's power draw over time against its limit. */
const FleetTimeline = ({ result, chargers, cap }) => {
  const rows = [...new Set(result.schedule.map(r => r.chargerId))].sort((a, b) => a - b);
  const busy = Object.fromEntries(chargers.map(c => [c.id, c.busyUntil || 0]));
  const horizon = Math.max(30, ...result.schedule.map(r => r.startsInMinutes + r.durationMinutes), ...rows.map(r => busy[r] || 0));
  const pct = (m) => `${(m / horizon) * 100}%`;
  const bucket = Math.max(5, Math.ceil(horizon / 60 / 5) * 5);
  const steps = Math.ceil(horizon / bucket);
  // Power at an instant = vehicles whose session covers that instant. Each bucket shows its highest instant (sampled several
  // times), so a hand-over between two vehicles on one lane is never double-counted.
  const kwAt = (t) => result.schedule.reduce((sum, r) => (r.startsInMinutes <= t + 1e-9 && t < r.startsInMinutes + r.durationMinutes - 1e-9 ? sum + r.powerKw : sum), 0);
  const load = Array.from({ length: steps }, (_, i) => Math.max(...[0.02, 0.25, 0.5, 0.75, 0.98].map(f => kwAt((i + f) * bucket))));
  const maxKw = Math.max(1, cap || 0, ...load);
  const W = 1000, H = 120, bw = W / steps;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * horizon);
  return (
    <div className="mb-6 space-y-5" data-testid="fleet-timeline">
      <div>
        <p className="text-xs text-slate-400 mb-2">Who charges when, per charger lane</p>
        <div className="space-y-1.5">
          {rows.map(r => (
            <div key={r} className="flex items-center gap-3">
              <span className="w-16 text-[11px] text-slate-400 flex-shrink-0">Lane {r}</span>
              <div className="relative h-8 flex-1 rounded-lg overflow-hidden" style={{ background: "rgba(255,255,255,0.04)" }}>
                {busy[r] > 0 && <div className="absolute inset-y-0 left-0 flex items-center justify-center text-[10px] text-slate-400" style={{ width: pct(busy[r]), background: "repeating-linear-gradient(45deg, rgba(148,163,184,0.25), rgba(148,163,184,0.25) 4px, transparent 4px, transparent 8px)" }} title="Already in use (live)">in use</div>}
                {result.schedule.filter(x => x.chargerId === r).map(x => (
                  <div key={x.vehicleId} className="absolute inset-y-1 rounded-md flex items-center px-2 text-[10px] overflow-hidden whitespace-nowrap" title={`${x.vehicleName}: ${x.powerKw} kW, ${fmtMin(x.durationMinutes)}${x.sharedPower ? " (sharing site power)" : ""}`}
                    style={{ left: pct(x.startsInMinutes), width: pct(x.durationMinutes), color: "#04130B", background: x.sharedPower ? `repeating-linear-gradient(135deg, ${PRIORITY_COLOR[x.priority] || "#12B5CB"}, ${PRIORITY_COLOR[x.priority] || "#12B5CB"} 6px, rgba(255,255,255,0.55) 6px, rgba(255,255,255,0.55) 9px)` : (PRIORITY_COLOR[x.priority] || "#12B5CB") }}>
                    {x.vehicleName}
                  </div>))}
              </div>
            </div>))}
          <div className="flex items-center gap-3"><span className="w-16 flex-shrink-0" /><div className="relative flex-1 h-4 text-[10px] text-slate-500">{ticks.map((t, i) => <span key={t} className="absolute" style={{ left: pct(t), transform: i === 0 ? "none" : i === 4 ? "translateX(-100%)" : "translateX(-50%)" }}>{t === 0 ? "now" : `+${fmtMin(t)}`}</span>)}</div></div>
        </div>
        <p className="text-[11px] text-slate-500 mt-1">Green = high priority, teal = medium, grey = low. Striped = charging at a reduced share because the site limit is nearly used up. Hatched grey = already in use.</p>
      </div>
      <div>
        <p className="text-xs text-slate-400 mb-2">Site power draw{cap ? ` against your ${cap} kW limit` : ""}</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-28" preserveAspectRatio="none" role="img" aria-label="Site power draw over time">
          {load.map((kw, i) => <rect key={i} x={i * bw + 1} width={bw - 2} y={H - (kw / maxKw) * H} height={(kw / maxKw) * H} rx="3" fill={cap && kw > cap + 1e-6 ? "#f87171" : "#22E07A"} opacity="0.85" />)}
          {cap ? <line x1="0" x2={W} y1={H - (cap / maxKw) * H} y2={H - (cap / maxKw) * H} stroke="#fbbf24" strokeWidth="2" strokeDasharray="8 6" /> : null}
        </svg>
        <div className="flex justify-between text-[10px] text-slate-500"><span>0 kW</span><span>peak {Math.round(Math.max(...load))} kW{cap ? ` · limit ${cap} kW` : ""}</span></div>
      </div>
    </div>
  );
};

const FleetOptimizer = ({ user }) => {
  const [myStations, setMyStations] = useState([]);
  const [vehicles, setVehicles] = useState([defaultVehicle(1), defaultVehicle(2)]);
  const [chargers, setChargers] = useState([defaultCharger(1), defaultCharger(2)]);
  const [electricityPrice, setElectricityPrice] = useState(9);
  const [result, setResult] = useState(null);
  const [siteCapacity, setSiteCapacity] = useState("");          // kW the site connection can supply to chargers (blank = unlimited)
  const [pricingStationId, setPricingStationId] = useState("");  // use this station's real price + peak hours for cost
  const [platformCfg, setPlatformCfg] = useState({});
  // Saved fleet (stored on the server per manager) + the station a plan is reserved on.
  const [saved, setSaved] = useState([]);
  const [reserveStation, setReserveStation] = useState(null);
  const [reserving, setReserving] = useState(false);
  const [reserved, setReserved] = useState(null);
  const [planInfo, setPlanInfo] = useState(null);
  const loadPlan = () => api.get("/fleet/subscription").then(r => { if (r.ok) setPlanInfo(r.data); });
  useEffect(() => { loadPlan(); }, []);
  const requestPlan = async (plan) => {
    const res = await api.post("/fleet/subscription/request", { plan });
    if (!res.ok) return toast.error(res.data?.error || "Couldn't send the request");
    toast.success("Request sent. We'll contact you with the price and activate it after payment."); loadPlan();
  };
  const [liveBookings, setLiveBookings] = useState([]);
  useEffect(() => { api.get("/bookings").then(r => { if (r.ok) setLiveBookings(r.data.bookings || []); }); }, []);
  const [existingLoad, setExistingLoad] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const loadUpcoming = () => api.get("/fleet/reservations").then(r => { if (r.ok) setUpcoming(r.data.bookings || []); });
  useEffect(() => { loadUpcoming(); }, []);
  const loadSaved = () => api.get("/fleet/vehicles").then(r => { if (r.ok) setSaved(r.data.vehicles || []); });
  useEffect(() => { loadSaved(); }, []);

  const addFromSaved = (sv) => setVehicles(prev => [...prev, {
    id: `s${sv._id}`, savedId: sv._id, plate: sv.plate, name: sv.name, currentPct: 30, targetPct: 90,
    batteryKwh: sv.batteryKwh, departureIn: 120, priority: sv.priority || "Medium", maxChargeKw: sv.maxChargeKw ?? "", arrivesIn: 0,
  }]);
  const saveVehicle = async (v, i) => {
    const body = { name: v.name, plate: v.plate || "", batteryKwh: v.batteryKwh, maxChargeKw: v.maxChargeKw === "" ? null : v.maxChargeKw, priority: v.priority };
    const res = v.savedId ? await api.put(`/fleet/vehicles/${v.savedId}`, body) : await api.post("/fleet/vehicles", body);
    if (!res.ok) return toast.error(res.data?.error || "Could not save vehicle");
    updateVehicle(i, "savedId", res.data.vehicle._id); toast.success(`${v.name} saved to your fleet`); loadSaved();
  };
  const deleteSaved = async (sv) => {
    const res = await api.delete(`/fleet/vehicles/${sv._id}`);
    if (!res.ok) return toast.error(res.data?.error || "Could not delete");
    setVehicles(prev => prev.map(v => v.savedId === sv._id ? { ...v, savedId: undefined } : v)); loadSaved();
  };
  useEffect(() => { api.get("/platform-config").then(r => { if (r.ok) setPlatformCfg(r.data.config || {}); }); }, []);

  // Offer the manager's own declared chargers so they don't retype them.
  useEffect(() => {
    if (!user?._id) return;
    api.get("/stations").then(res => {
      if (res.ok) setMyStations(res.data.stations.filter(st => st.managerId?._id === user._id || st.managerId === user._id));
    });
  }, [user?._id]);

  // One lane per PHYSICAL charger at its rated power. A two-gun charger may
  // share that power between guns, so planning on one active gun per charger
  // is the conservative choice and never over-promises.
  // Minutes from now until a lane can take a new vehicle, from real charger status and bookings.
  // A lane is free if ANY of its guns is free. A running session ends at start + its booked duration; a waiting
  // booking only blocks the lane if its slot starts within the next 30 minutes.
  const laneBusy = (st, u) => {
    const now = Date.now();
    const gunBusy = (g) => {
      if (g.status === "Available") return 0;
      const bk = liveBookings.filter(b => b.status === "Upcoming" && String(b.stationId?._id || b.stationId) === String(st._id) && b.chargerId === g.id);
      const running = bk.find(b => b.checkedIn);
      if (running) return Math.max(0, Math.ceil(((new Date(running.chargingStartedAt || running.checkedInAt || now).getTime() + (running.duration || 30) * 60000) - now) / 60000));
      if (g.status === "Charging") return 30;                                    // charging but no booking found: assume half an hour
      const waiting = bk.map(b => slotStartMs(b)).filter(Number.isFinite).sort((a, b) => a - b)[0];
      if (waiting != null && waiting - now <= 30 * 60000) return Math.max(0, Math.ceil((waiting - now) / 60000) + 45);
      return 0;
    };
    return Math.min(...(u.ports || [u]).map(g => gunBusy(g)), Infinity);
  };
  const loadFromStation = (st) => {
    setReserveStation(st); setReserved(null);
    const lanes = groupUnits(st.chargers).map(u => ({ id: u.unit, powerKw: Number(u.power) || 30, busyUntil: laneBusy(st, u) }));
    setChargers(lanes);
    setExistingLoad(lanes.filter(l => l.busyUntil > 0).map(l => ({ start: 0, end: l.busyUntil, kw: l.powerKw })));
  };

  const updateVehicle = (i, key, value) => setVehicles(prev => prev.map((v, idx) => idx === i ? { ...v, [key]: value } : v));
  const addVehicle = () => setVehicles(prev => [...prev, defaultVehicle(prev.length + 1)]);
  const removeVehicle = (i) => setVehicles(prev => prev.filter((_, idx) => idx !== i));

  const updateCharger = (i, key, value) => setChargers(prev => prev.map((c, idx) => idx === i ? { ...c, [key]: value } : c));
  const addCharger = () => setChargers(prev => [...prev, defaultCharger(prev.length + 1)]);
  const removeCharger = (i) => setChargers(prev => prev.filter((_, idx) => idx !== i));

  const pricingStation = myStations.find(st => st._id === pricingStationId);
  // The station's real price at a given moment: its base price, adjusted by its
  // own peak hours and the platform's multipliers (same rule riders are charged by).
  const priceAt = pricingStation ? (when) => {
    const pp = pricingStation.peakPricing || {}, base = pricingStation.price_per_kwh || 0;
    return pp.enabled ? base * (isPeakHour(when.getHours(), pp) ? (platformCfg.peakMultiplier ?? 1.2) : (platformCfg.offPeakMultiplier ?? 0.85)) : base;
  } : null;

  const runOptimization = () => {
    const now = new Date();
    const prepared = vehicles.map(v => ({
      ...v, maxChargeKw: v.maxChargeKw === "" ? undefined : v.maxChargeKw,
      departureTime: new Date(now.getTime() + v.departureIn * 60000),
    }));
    setResult({ ...optimizeFleetCharging(prepared, chargers, { now, siteCapacityKw: Number(siteCapacity) || Infinity, electricityPricePerKwh: electricityPrice, priceAt, existingLoad }), usedStationPricing: !!pricingStation, siteCapacity: Number(siteCapacity) || null });
  };

  const reservePlan = async () => {
    if (planInfo && !planInfo.current.canReserve) return toast.error("Reserving from a plan needs the Pro or Fleet plan. Use the plan banner above to request it.");
    if (!reserveStation) return toast.error("Load your station's chargers first (\"Use my station's chargers\"), so the plan maps to real chargers.");
    if (!result?.schedule?.length) return;
    if (!window.confirm(`Create ${result.schedule.length} real reservation(s) at ${reserveStation.name}? Each vehicle gets a check-in PIN and the planned time slot.`)) return;
    setReserving(true);
    const entries = result.schedule.map(r => {
      const v = vehicles.find(x => x.id === r.vehicleId) || {};
      return { vehicleId: v.savedId, vehicleName: r.vehicleName, plate: v.plate, unit: r.chargerId, startTime: r.startTime, durationMinutes: r.durationMinutes, energyKwh: r.energyKwh, powerKw: r.powerKw, sharedPower: r.sharedPower };
    });
    const res = await api.post("/fleet/reserve", { stationId: reserveStation._id, entries });
    setReserving(false);
    if (!res.ok) return toast.error(res.data?.error || "Could not reserve the plan");
    setReserved(res.data.bookings); loadUpcoming(); toast.success(`${res.data.bookings.length} reservation(s) created`);
  };

  const exportCsv = () => {
    if (!result) return;
    const rows = [["Vehicle", "Priority", "Charger", "Charger kW", "Effective kW", "Limited by", "Starts in (min)", "Duration (min)", "Energy (kWh)", "Est. cost (INR)", "On time", "Minutes short", "Why"]]
      .concat(result.schedule.map(r => [r.vehicleName, r.priority, r.chargerId, r.chargerKw, r.powerKw, r.limitedBy, r.startsInMinutes, r.durationMinutes, r.energyKwh, r.estimatedCost, r.meetsDeadline ? "yes" : "no", r.minutesShort, r.reason || ""]));
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `fleet-charging-plan-${new Date().toISOString().slice(0, 16).replace(":", "")}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const totalCost = useMemo(() => result?.schedule.reduce((s, r) => s + r.estimatedCost, 0) || 0, [result]);

  return (
    <div className="space-y-6">

      {planInfo && (
        <div className="rounded-2xl border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3" style={{ background: "rgba(34,224,122,0.05)" }} data-testid="fleet-plan-banner">
          <div className="text-sm">
            <span className="text-white">{planInfo.current.label} plan</span>
            <span className="text-slate-400"> · {planInfo.current.vehiclesUsed}/{planInfo.current.maxVehicles} saved vehicles · {planInfo.current.canReserve ? "reservations on" : "reservations off"}{planInfo.current.endsAt && planInfo.current.status === "Active" ? ` · renews by ${new Date(planInfo.current.endsAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}` : ""}</span>
            {planInfo.current.status === "Expired" && <span className="text-amber-300"> · your paid plan has expired</span>}
          </div>
          {planInfo.current.requested
            ? <span className="text-xs text-amber-300">Request for {planInfo.current.requested === "fleet" ? "Fleet" : "Pro"} sent. We'll be in touch.</span>
            : planInfo.current.plan !== "fleet" && (
              <div className="flex gap-2">{planInfo.plans.filter(p => p.key !== "free" && p.key !== planInfo.current.plan).map(p => (
                <button key={p.key} onClick={() => requestPlan(p.key)} className="text-xs px-3.5 py-2 rounded-lg border border-[#22E07A]/50 text-[#22E07A] hover:bg-[#22E07A]/10">Request {p.label}{p.listPrice ? ` (about ₹${p.listPrice.toLocaleString("en-IN")}/mo)` : ""}</button>))}</div>)}
        </div>
      )}
      <div>
        <h2 className="text-page text-white">Fleet Charging Optimizer</h2>
        <p className="text-slate-500 text-sm mt-1">
          Plan charging order for a fleet customer's vehicles against your available chargers — for delivery, taxi, corporate, logistics, or rental fleets sharing your station.
        </p>
        <p className="text-slate-600 text-xs mt-1">
          Plan a fleet's charging. When you load your station's chargers, live charger status and current bookings are taken into account; the vehicle numbers are whatever you enter.
        </p>
      </div>

      <GlassCard className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-white text-sm">Fleet Vehicles</h3>
          <button onClick={addVehicle} className="text-xs font-semibold text-[#22E07A] hover:underline">+ Add Vehicle</button>
        </div>
        {saved.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2" data-testid="saved-fleet">
            <span className="text-[11px] text-slate-500">Saved fleet:</span>
            {saved.map(sv => (
              <span key={sv._id} className="inline-flex items-center rounded-full border border-white/10 text-xs text-slate-200" style={{ background: "rgba(255,255,255,0.04)" }}>
                <button onClick={() => addFromSaved(sv)} className="pl-3 pr-2 py-1 hover:text-[#22E07A]" title="Add to this plan">+ {sv.name}{sv.plate ? ` · ${sv.plate}` : ""}</button>
                <button onClick={() => deleteSaved(sv)} className="pr-2.5 text-slate-500 hover:text-red-400" aria-label={`Remove ${sv.name} from saved fleet`}>✕</button>
              </span>
            ))}
          </div>
        )}
        <div className="space-y-3">
          {vehicles.map((v, i) => (
            <div key={v.id} className="grid grid-cols-2 sm:grid-cols-9 gap-2 items-end p-3 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }}>
              <div className="col-span-2 sm:col-span-1">
                <label className="text-[10px] text-slate-500 block mb-1">Name</label>
                <input value={v.name} onChange={e => updateVehicle(i, 'name', e.target.value)}
                  className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">Current %</label>
                <input type="number" min="0" max="100" value={v.currentPct} onChange={e => updateVehicle(i, 'currentPct', Number(e.target.value))}
                  className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">Target %</label>
                <input type="number" min="0" max="100" value={v.targetPct} onChange={e => updateVehicle(i, 'targetPct', Number(e.target.value))}
                  className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">Battery (kWh)</label>
                <input type="number" min="5" value={v.batteryKwh} onChange={e => updateVehicle(i, 'batteryKwh', Number(e.target.value))}
                  className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1" title="The fastest this vehicle can accept charge. Leave blank if unknown.">Max charge (kW)</label>
                <input type="number" min="1" placeholder="no limit" value={v.maxChargeKw} onChange={e => updateVehicle(i, 'maxChargeKw', e.target.value === "" ? "" : Number(e.target.value))}
                  className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">Arrives in (min)</label>
                <input type="number" min="0" value={v.arrivesIn} onChange={e => updateVehicle(i, 'arrivesIn', Number(e.target.value))}
                  className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">Departs in (min)</label>
                <input type="number" min="1" value={v.departureIn} onChange={e => updateVehicle(i, 'departureIn', Number(e.target.value))}
                  className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              </div>
              <div className="flex items-end gap-1">
                <div className="flex-1">
                  <label className="text-[10px] text-slate-500 block mb-1">Priority</label>
                  <select value={v.priority} onChange={e => updateVehicle(i, 'priority', e.target.value)}
                    className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border" style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
                    {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <button onClick={() => saveVehicle(v, i)} title={v.savedId ? "Update saved vehicle" : "Save to my fleet"} className="text-[11px] text-[#22E07A] hover:underline pb-1.5 flex-shrink-0">{v.savedId ? "Saved ✓" : "Save"}</button>
                {vehicles.length > 1 && (
                  <button onClick={() => removeVehicle(i)} className="text-slate-500 hover:text-red-400 pb-1.5 flex-shrink-0">✕</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-white text-sm">Available Chargers</h3>
          <button onClick={addCharger} className="text-xs font-semibold text-[#22E07A] hover:underline">+ Add Charger</button>
        </div>
        {myStations.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap mb-4 text-xs">
            <span className="text-slate-400">Use the chargers from:</span>
            {myStations.map(st => (
              <button key={st._id} type="button" onClick={() => loadFromStation(st)}
                className="px-3 py-1.5 rounded-lg border border-white/15 text-slate-200 hover:border-[#22E07A] hover:text-white transition-all">{st.name}</button>
            ))}
            <span className="text-slate-500 w-full">One lane per physical charger at its rated power (assumes one active gun per charger, which is the safe estimate).</span>
          </div>
        )}
        <div className="flex flex-wrap gap-3 mb-4">
          {chargers.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2 p-2.5 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }}>
              <Icon name="bolt" className="w-4 h-4 text-[#22E07A]" />
              <span className="text-xs text-slate-400">#{c.id}</span>
              <input type="number" min="1" value={c.powerKw} onChange={e => updateCharger(i, 'powerKw', Number(e.target.value))}
                className="w-16 rounded-lg px-2 py-1 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              <span className="text-xs text-slate-500">kW</span>
              {chargers.length > 1 && <button onClick={() => removeCharger(i)} className="text-slate-500 hover:text-red-400">✕</button>}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div>
            <label htmlFor="fo-cap" className="text-xs text-slate-400 block mb-1">Site power limit (kW)</label>
            <input id="fo-cap" type="number" min="1" placeholder="no limit" value={siteCapacity} onChange={e => setSiteCapacity(e.target.value)}
              className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
            <p className="text-[10px] text-slate-500 mt-1">The most your connection can supply to chargers at once. Chargers share it.</p>
          </div>
          <div>
            <label htmlFor="fo-price-st" className="text-xs text-slate-400 block mb-1">Cost basis</label>
            <select id="fo-price-st" value={pricingStationId} onChange={e => setPricingStationId(e.target.value)}
              className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border" style={{ background: "#0a1410", borderColor: "rgba(255,255,255,0.1)" }}>
              <option value="">A flat price I enter</option>
              {myStations.map(st => <option key={st._id} value={st._id}>{st.name}: its real price and peak hours</option>)}
            </select>
          </div>
          {!pricingStation && (
            <div>
              <label htmlFor="fo-price" className="text-xs text-slate-400 block mb-1">Flat price (₹/kWh)</label>
              <input id="fo-price" type="number" min="0" value={electricityPrice} onChange={e => setElectricityPrice(Number(e.target.value))}
                className="w-full rounded-lg px-2 py-1.5 text-white text-xs outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
            </div>
          )}
        </div>
      </GlassCard>

      <Btn onClick={runOptimization} className="px-8">Optimize Charging Schedule</Btn>

      {result && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} data-testid="fleet-result">
          <GlassCard className="p-6">
            <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
              <h3 className="font-bold text-white text-sm">Planned Schedule <span className="text-slate-500 font-normal">· simulator, estimates only</span></h3>
              <div className="flex items-center gap-4">
                <button onClick={exportCsv} className="text-xs font-semibold text-[#22E07A] hover:underline">Download CSV</button>
                <Btn onClick={reservePlan} loading={reserving} disabled={!!reserved} className="text-xs px-4 py-2">{reserved ? "Reserved ✓" : "Reserve this plan"}</Btn>
              </div>
            </div>
            {!reserveStation && <p className="text-[11px] text-amber-300 mb-3">To reserve, tap one of your stations under "Use my station's chargers" first so lanes match real chargers.</p>}
            {reserved && (
              <div className="mb-4 rounded-xl border border-emerald-400/30 p-3 text-xs text-slate-200" style={{ background: "rgba(16,185,129,0.08)" }} data-testid="fleet-reserved">
                <p className="font-semibold mb-2">Reservations created at {reserveStation?.name}. Give each driver their PIN for check-in:</p>
                <ul className="grid sm:grid-cols-2 gap-1">{reserved.map(b => <li key={b._id}>{b.vehicle}: {b.charger} · {b.date} {b.timeSlot} · PIN <span className="cw-figure text-[#22E07A]">{b.checkInOtp}</span></li>)}</ul>
              </div>
            )}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
              {[
                ["Departure", result.allMeetDeadline ? "✓ All on time" : `⚠ ${result.schedule.filter(r => !r.meetsDeadline).length} will miss`, result.allMeetDeadline ? "#34d399" : "#f87171"],
                ["Fleet ready by", result.fleetReadyAt?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), "#fff"],
                ["Energy / est. cost", `${result.totals.energyKwh} kWh · ₹${result.totals.cost.toFixed(0)}`, "#22E07A"],
                ["Peak site load", `${result.totals.peakSiteLoadKw} kW${result.siteCapacity ? ` of ${result.siteCapacity}` : ""}`, "#5EEAD4"],
              ].map(([l, v, c]) => (
                <div key={l} className="rounded-xl p-3 border border-white/10" style={{ background: "rgba(255,255,255,0.03)" }}>
                  <p className="text-[11px] text-slate-500">{l}</p><p className="text-sm font-bold cw-figure mt-1" style={{ color: c }}>{v}</p>
                </div>))}
            </div>
            {result.warnings.map((w, i) => <p key={i} className="text-xs text-amber-300 mb-1">⚠ {w}</p>)}

            <FleetTimeline result={result} chargers={chargers} cap={result.siteCapacity} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead><tr className="text-left text-slate-500 text-xs border-b border-white/10">
                  <th className="py-2 pr-4">Vehicle</th><th className="py-2 pr-4">Charger</th><th className="py-2 pr-4">Power</th><th className="py-2 pr-4">Starts</th>
                  <th className="py-2 pr-4">Duration</th><th className="py-2 pr-4">Energy</th><th className="py-2 pr-4">Est. cost</th><th className="py-2">Status</th>
                </tr></thead>
                <tbody>
                  {result.schedule.map(s => (
                    <tr key={s.vehicleId} className="border-b border-white/5 align-top" data-testid="fleet-row">
                      <td className="py-2.5 pr-4 text-white font-medium">{s.vehicleName}<span className="text-[10px] text-slate-500 ml-1.5">({s.priority})</span></td>
                      <td className="py-2.5 pr-4 text-slate-300 cw-figure">#{s.chargerId} · {s.chargerKw}kW</td>
                      <td className="py-2.5 pr-4 text-slate-300 cw-figure">{s.powerKw} kW{s.sharedPower ? <span className="text-teal-300 text-[10px] ml-1">sharing site power (full {s.fullPowerKw} kW)</span> : s.limitedBy !== "charger" && <span className="text-amber-400 text-[10px] ml-1">limited by {s.limitedBy}</span>}</td>
                      <td className="py-2.5 pr-4 text-slate-300 cw-figure">{s.startsInMinutes === 0 ? "Now" : `in ${s.startsInMinutes}m`}{s.waitMinutes > 0 && <span className="text-amber-400 text-[10px] ml-1">waits {s.waitMinutes}m</span>}</td>
                      <td className="py-2.5 pr-4 text-slate-300 cw-figure">{s.durationMinutes}m</td>
                      <td className="py-2.5 pr-4 text-slate-300 cw-figure">{s.energyKwh} kWh</td>
                      <td className="py-2.5 pr-4 text-slate-300 cw-figure">₹{s.estimatedCost}</td>
                      <td className="py-2.5 text-xs">
                        {s.meetsDeadline ? <span className="text-emerald-400">✓ On time</span> : (
                          <div className="text-red-300">
                            ⚠ {s.minutesShort}m short
                            <p className="text-slate-400 mt-0.5 max-w-xs">
                              {s.reason === "impossible"
                                ? `Can't make it even alone on your best charger.${s.requiredKw ? ` It would need about ${s.requiredKw} kW.` : ""}`
                                : "It could make it on its own, but chargers or site power were busy. More chargers, more site power or an earlier start would fix it."}
                            </p>
                          </div>)}
                      </td>
                    </tr>))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500 mt-4 leading-relaxed">
              How to read this: each vehicle charges at the lower of the charger's power, its own maximum rate and what the site limit allows. Above 80% charge it slows to about half speed (an estimate). Cost uses {result.usedStationPricing ? "your station's real price and peak hours" : "the flat price you entered"}. Nothing here reads live bookings or the vehicle's real battery.
            </p>
          </GlassCard>
        </motion.div>
      )}

      {upcoming.length > 0 && (
        <GlassCard className="p-5 mt-6" data-testid="fleet-upcoming">
          <h3 className="text-white mb-1">Upcoming fleet reservations</h3>
          <p className="text-[11px] text-slate-500 mb-3">Created from saved plans. Each driver shows their PIN to station staff at check-in.</p>
          <div className="overflow-x-auto"><table className="w-full text-xs text-left">
            <thead><tr className="text-slate-500"><th className="py-2 pr-4 font-normal">Vehicle</th><th className="pr-4 font-normal">Charger</th><th className="pr-4 font-normal">When</th><th className="pr-4 font-normal">Energy</th><th className="font-normal">PIN</th></tr></thead>
            <tbody>{upcoming.map(b => (
              <tr key={b._id} className="border-t border-white/5 text-slate-300">
                <td className="py-2 pr-4">{b.fleet?.vehicleName || b.vehicleNumber}{b.fleet?.sharedPower && <span className="ml-1 text-teal-300 text-[10px]">shared power</span>}</td>
                <td className="pr-4">{b.chargerLabel}</td><td className="pr-4">{b.date} {b.timeSlot}</td><td className="pr-4 cw-figure">{b.energyKwh} kWh</td>
                <td className="cw-figure" style={{ color: "#22E07A" }}>{b.checkInOtp}</td></tr>))}</tbody>
          </table></div>
        </GlassCard>
      )}
    </div>
  );
};

export default FleetOptimizer;

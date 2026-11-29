import React, { useState } from 'react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { GlassCard, Btn, Badge } from '../ui/index';
import { COLORS, TOOLTIP_STYLE, AXIS, inr, num, useInsights, Kpi, MiniStat, Panel, Toggle, Tips, Donut, HBar, PageHeader, Skeletons, ErrorBox } from './parts';

const STATUS_COLOR = { Completed: "green", Upcoming: "blue", Cancelled: "red", NoShow: "yellow" };
const CLASS_ICON = { car: "🚗", van: "🚐", bus: "🚌", truck: "🚚" };

/** The rider's charging dashboard: what they charged, what it cost, what it saved, and when they charge. */
const ChargingInsights = ({ setActiveView }) => {
  const [days, setDays] = useState(30);
  const [series, setSeries] = useState("kwh");
  const { loading, data: d, error, planRequired } = useInsights("/insights/user", days);

  if (loading && !d) return <Skeletons />;
  if (error) return <ErrorBox message={error} planRequired={planRequired} />;
  const k = d.kpis, empty = k.sessions === 0 && d.monthly.every(m => m.sessions === 0);

  if (empty) return (
    <GlassCard className="p-10 text-center">
      <p className="text-3xl mb-2">⚡</p>
      <h3 className="text-white text-lg font-semibold">Your charging story starts here</h3>
      <p className="text-slate-400 text-sm mt-1 mb-5 max-w-md mx-auto">Once you complete a session you'll see your energy, spend, savings and best charging times right here.</p>
      <Btn onClick={() => setActiveView?.("stations")}>Find a charger</Btn>
    </GlassCard>
  );

  const daily = d.daily[series === "kwh" ? "kwh" : "spend"];
  const fmt = series === "kwh" ? (v) => `${num(v, 1)} kWh` : inr;

  return (
    <div className="space-y-6">
      <PageHeader title="Your charging insights" sub="Energy, spend and habits, compared with the period before" days={days} onDays={setDays} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Energy charged" value={`${num(k.kwh, 1)} kWh`} delta={d.deltas.kwh} />
        <Kpi label="Total spent" value={inr(k.spend)} delta={d.deltas.spend} invert accent={COLORS.amber} />
        <Kpi label="Avg price" value={`${inr(k.avgCostPerKwh)}/kWh`} sub={`${num(k.avgSessionKwh, 1)} kWh per session`} accent={COLORS.teal} />
        <Kpi label="Sessions" value={num(k.sessions)} delta={d.deltas.sessions} accent={COLORS.indigo} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat label="Fuel saved (est.)" value={inr(k.fuelSaved)} sub={`${num(k.km)} km driven on electricity`} />
        <MiniStat label="CO₂ avoided (est.)" value={`${num(k.co2SavedKg)} kg`} sub={`≈ ${num(k.treesEquivalent)} trees for a year`} color={COLORS.teal} />
        <MiniStat label="Charging streak" value={`${k.streakWeeks} week${k.streakWeeks === 1 ? "" : "s"}`} sub="in a row with a session" color={COLORS.amber} />
        <MiniStat label="Sessions completed" value={`${k.completionRate}%`} sub={`${k.cancelled} cancelled · ${k.noShow} missed`} color={COLORS.indigo} />
      </div>

      {d.upcoming && (
        <GlassCard className="p-5 flex items-center justify-between gap-4 flex-wrap">
          <div><p className="text-xs text-slate-500 uppercase tracking-wide">Next booking</p>
            <p className="text-white font-semibold mt-1">{d.upcoming.stationName} <span className="text-slate-400 font-normal">· {d.upcoming.chargerLabel}</span></p>
            <p className="text-sm text-slate-400">{d.upcoming.date} at {d.upcoming.timeSlot} · {num(d.upcoming.energyKwh, 1)} kWh</p></div>
          <Btn variant="ghost" onClick={() => setActiveView?.("bookings")}>View booking</Btn>
        </GlassCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel className="lg:col-span-2" title={series === "kwh" ? "Energy charged" : "Spend"} sub={`Last ${days} days`}
          right={<Toggle value={series} onChange={setSeries} options={[["kwh", "Energy"], ["spend", "Spend"]]} />}>
          <div style={{ height: 250 }}><ResponsiveContainer><AreaChart data={daily} margin={{ left: -15, right: 8, top: 8 }}>
            <defs><linearGradient id="ci-g" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={COLORS.green} stopOpacity={0.4} /><stop offset="95%" stopColor={COLORS.green} stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="label" {...AXIS} interval={Math.max(0, Math.floor(daily.length / 7) - 1)} /><YAxis {...AXIS} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [fmt(v), series === "kwh" ? "Energy" : "Spend"]} />
            <Area type="monotone" dataKey="value" stroke={COLORS.green} strokeWidth={2} fill="url(#ci-g)" />
          </AreaChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="Payment method" sub="Completed sessions"><Donut data={d.payment.map(p => ({ name: p.name, value: p.amount }))} format={inr} height={150} /></Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Month by month" sub="Last 6 months">
          <div style={{ height: 220 }}><ResponsiveContainer><BarChart data={d.monthly} margin={{ left: -15, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="label" {...AXIS} /><YAxis {...AXIS} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v, n) => [n === "kwh" ? `${v} kWh` : v, n === "kwh" ? "Energy" : "Sessions"]} />
            <Bar dataKey="kwh" fill={COLORS.green} radius={[6, 6, 0, 0]} />
          </BarChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="When you charge" sub={d.habits.peakHourLabel ? `You usually charge around ${d.habits.peakHourLabel}, most often on ${d.habits.peakDayLabel}s` : "Your favourite times will show up here"}>
          <div style={{ height: 120 }}><ResponsiveContainer><BarChart data={d.habits.hours} margin={{ left: -30, right: 4 }}>
            <XAxis dataKey="h" {...AXIS} interval={2} tickFormatter={(h) => (h % 12 === 0 ? 12 : h % 12) + (h < 12 ? "a" : "p")} /><YAxis hide />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(h) => d.habits.hours[h]?.label} formatter={(v) => [v, "Sessions"]} />
            <Bar dataKey="v" radius={[3, 3, 0, 0]}>{d.habits.hours.map((x, i) => <Cell key={i} fill={x.label === d.habits.peakHourLabel ? COLORS.green : "rgba(34,224,122,0.35)"} />)}</Bar>
          </BarChart></ResponsiveContainer></div>
          <div className="grid grid-cols-7 gap-1.5 mt-3">{d.habits.days.map(x => { const top = Math.max(1, ...d.habits.days.map(y => y.v)); return (
            <div key={x.d} className="text-center"><div className="h-12 flex items-end justify-center"><div className="w-full rounded-t" style={{ height: `${Math.max(6, (x.v / top) * 100)}%`, background: x.v === top && top > 1 ? COLORS.green : "rgba(34,224,122,0.3)" }} title={`${x.label}: ${x.v}`} /></div><span className="text-[10px] text-slate-500">{x.label}</span></div>); })}</div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Favourite stations">
          {d.topStations.length ? <HBar rows={d.topStations.map(s => ({ label: s.name, value: s.sessions, sub: `${num(s.kwh, 1)} kWh · ${inr(s.spend)}` }))} format={(v) => `${v} session${v === 1 ? "" : "s"}`} /> : <p className="text-sm text-slate-500">No sessions in this period.</p>}
        </Panel>
        <Panel title="Your vehicles">
          {d.vehicles.length ? <ul className="divide-y divide-white/5">{d.vehicles.map(v => (
            <li key={v.vehicleNumber} className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-white text-sm">{CLASS_ICON[v.category] || "🚗"} {v.vehicleNumber} <span className="text-slate-500 text-xs capitalize">· {v.category}</span></span>
              <span className="text-xs text-slate-400">{v.sessions} sessions · {num(v.kwh, 1)} kWh · {inr(v.spend)}</span>
            </li>))}</ul> : <p className="text-sm text-slate-500">No sessions in this period.</p>}
        </Panel>
      </div>

      <Tips tips={d.tips} title="Tips for you" />

      <Panel title="Recent sessions" right={<Btn variant="ghost" className="text-xs px-3 py-1.5" onClick={() => setActiveView?.("bookings")}>All bookings</Btn>}>
        <div className="overflow-x-auto"><table className="w-full text-sm min-w-[520px]">
          <thead><tr className="text-left text-xs text-slate-500"><th className="pb-2 font-medium">Station</th><th className="pb-2 font-medium">When</th><th className="pb-2 font-medium">Energy</th><th className="pb-2 font-medium">Cost</th><th className="pb-2 font-medium">Status</th></tr></thead>
          <tbody className="divide-y divide-white/5">{d.recent.map(r => (
            <tr key={r._id}><td className="py-2.5 text-white">{r.stationName}</td><td className="text-slate-400">{r.date} · {r.timeSlot}</td><td className="text-slate-300">{num(r.energyKwh, 1)} kWh</td><td className="text-slate-300">{inr(r.totalCost)}</td><td><Badge color={STATUS_COLOR[r.status] || "blue"}>{r.status === "NoShow" ? "Missed" : r.status}</Badge></td></tr>))}</tbody>
        </table></div>
      </Panel>

      <p className="text-[11px] text-slate-600">{d.assumptions.note} Cars are assumed at {d.assumptions.classes.car.kmPerKwh} km/kWh versus {d.assumptions.classes.car.fuelKmPerL} km/L petrol at {inr(d.assumptions.classes.car.fuelPrice)}/L; grid emissions {d.assumptions.gridCo2PerKwh} kg CO₂/kWh. Buses and trucks use their own typical figures.</p>
    </div>
  );
};

export default ChargingInsights;

import React, { useState } from 'react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { GlassCard, Badge } from '../ui/index';
import { COLORS, TOOLTIP_STYLE, AXIS, inr, num, useInsights, Kpi, MiniStat, Panel, Toggle, Tips, Donut, Heatmap, HBar, PageHeader, Skeletons, ErrorBox } from './parts';

/** Station manager analytics: money, utilisation, busy times, reliability and per-station / per-charger detail. */
const ManagerInsights = () => {
  const [days, setDays] = useState(30);
  const [series, setSeries] = useState("revenue");
  const { loading, data: d, error, planRequired } = useInsights("/insights/manager", days);

  if (loading && !d) return <Skeletons />;
  if (error) return <ErrorBox message={error} planRequired={planRequired} />;
  if (!d.perStation.length) return <GlassCard className="p-12 text-center"><p className="text-slate-400">No station is assigned to you yet.</p></GlassCard>;

  const k = d.kpis, daily = d.daily[series];
  const fmt = series === "revenue" ? inr : series === "kwh" ? (v) => `${num(v, 1)} kWh` : num;
  const alerts = [
    k.openFaults > 0 && { text: `${k.openFaults} open fault report${k.openFaults > 1 ? "s" : ""}`, color: "red" },
    k.refundsPending > 0 && { text: `${inr(k.refundsPending)} of refunds need manual action`, color: "yellow" },
    k.cashAmount > 0 && { text: `${inr(k.cashAmount)} collected in cash (settled in your statement)`, color: "blue" },
    k.pendingSettlement !== 0 && { text: `Statement balance pending: ${inr(Math.abs(k.pendingSettlement))}`, color: "green" },
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader title="Station analytics" sub={`${d.perStation.length} station${d.perStation.length > 1 ? "s" : ""} · compared with the previous ${days} days`} days={days} onDays={setDays} />

      {!!alerts.length && <div className="flex flex-wrap gap-2">{alerts.map((a, i) => <Badge key={i} color={a.color}>{a.text}</Badge>)}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Revenue" value={inr(k.revenue)} delta={d.deltas.revenue} hint="Total paid by drivers for completed sessions" />
        <Kpi label="Your earnings" value={inr(k.earnings)} sub="After ChargeWay's share" accent={COLORS.teal} />
        <Kpi label="Energy sold" value={`${num(k.kwh, 1)} kWh`} delta={d.deltas.kwh} accent={COLORS.indigo} />
        <Kpi label="Sessions" value={num(k.sessions)} delta={d.deltas.sessions} accent={COLORS.amber} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat label="Charger utilisation" value={`${k.utilization}%`} sub="booked time ÷ available time" />
        <MiniStat label="Avg ticket" value={inr(k.avgTicket)} sub={`${k.customers} unique drivers`} color={COLORS.teal} />
        <MiniStat label="Repeat drivers" value={`${k.repeatRate}%`} sub="have charged with you before" color={COLORS.indigo} />
        <MiniStat label="Average rating" value={k.avgRating ? `${k.avgRating} ★` : "No reviews"} color={COLORS.amber} />
      </div>

      <Panel title={series === "revenue" ? "Revenue" : series === "kwh" ? "Energy sold" : "Sessions"} sub={`Daily, last ${days} days`}
        right={<Toggle value={series} onChange={setSeries} options={[["revenue", "Revenue"], ["kwh", "Energy"], ["sessions", "Sessions"]]} />}>
        <div style={{ height: 260 }}><ResponsiveContainer><AreaChart data={daily} margin={{ left: -15, right: 8, top: 8 }}>
          <defs><linearGradient id="mi-g" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={COLORS.teal} stopOpacity={0.4} /><stop offset="95%" stopColor={COLORS.teal} stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="label" {...AXIS} interval={Math.max(0, Math.floor(daily.length / 8) - 1)} /><YAxis {...AXIS} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [fmt(v), series]} />
          <Area type="monotone" dataKey="value" stroke={COLORS.teal} strokeWidth={2} fill="url(#mi-g)" />
        </AreaChart></ResponsiveContainer></div>
      </Panel>

      <Panel title="Busiest times" sub="Bookings by weekday and hour: plan staffing and maintenance around the quiet slots"><Heatmap heat={d.heatmap} /></Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel title="How bookings ended"><Donut data={d.outcomes} colors={[COLORS.green, COLORS.amber, COLORS.rose]} height={140} /><p className="text-xs text-slate-500 mt-3">Cancelled {k.cancelRate}% · No-show {k.noShowRate}%</p></Panel>
        <Panel title="Online vs cash"><Donut data={d.payment.map(p => ({ name: p.name, value: p.amount }))} format={inr} height={140} /></Panel>
        <Panel title="Vehicle mix" sub="Cars/vans vs buses & trucks">
          <Donut data={[{ name: "Cars & vans", value: k.sessions - k.heavySessions }, { name: "Buses & trucks", value: k.heavySessions }]} colors={[COLORS.green, COLORS.amber]} height={140} />
        </Panel>
      </div>

      <Panel title="Your stations">
        <div className="overflow-x-auto"><table className="w-full text-sm min-w-[640px]">
          <thead><tr className="text-left text-xs text-slate-500"><th className="pb-2 font-medium">Station</th><th className="pb-2 font-medium">Status</th><th className="pb-2 font-medium">Sessions</th><th className="pb-2 font-medium">Energy</th><th className="pb-2 font-medium">Revenue</th><th className="pb-2 font-medium">Utilisation</th><th className="pb-2 font-medium">Rating</th></tr></thead>
          <tbody className="divide-y divide-white/5">{d.perStation.map(s => (
            <tr key={s.stationId}><td className="py-2.5 text-white">{s.name}{s.openFaults > 0 && <span className="ml-2 text-xs text-red-400">{s.openFaults} fault{s.openFaults > 1 ? "s" : ""}</span>}</td>
              <td><Badge color={s.status === "Online" ? "green" : s.status === "Maintenance" ? "yellow" : "red"}>{s.approvalStatus === "Pending" ? "Pending approval" : s.status}</Badge></td>
              <td className="text-slate-300">{s.sessions}</td><td className="text-slate-300">{num(s.kwh, 1)} kWh</td><td className="text-white font-medium">{inr(s.revenue)}</td>
              <td className="text-slate-300">{s.utilization}%</td><td className="text-slate-300">{s.rating ? `${s.rating} ★ (${s.reviews})` : "-"}</td></tr>))}</tbody>
        </table></div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Busiest chargers" sub="By sessions in this period">
          <HBar rows={d.perCharger.filter(c => c.sessions > 0).slice(0, 8).map(c => ({ label: `${c.heavy ? "🚌 " : ""}${c.label}${d.perStation.length > 1 ? ` · ${c.stationName}` : ""}`, value: c.sessions, sub: `${num(c.kwh, 1)} kWh · ${inr(c.revenue)}` }))} format={(v) => `${v}`} />
          {!d.perCharger.some(c => c.sessions > 0) && <p className="text-sm text-slate-500">No sessions in this period.</p>}
        </Panel>
        <Panel title="Month by month" sub="Last 6 months">
          <div style={{ height: 230 }}><ResponsiveContainer><BarChart data={d.monthly} margin={{ left: -10, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} /><XAxis dataKey="label" {...AXIS} /><YAxis {...AXIS} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [inr(v), "Revenue"]} /><Bar dataKey="amount" fill={COLORS.teal} radius={[6, 6, 0, 0]} />
          </BarChart></ResponsiveContainer></div>
        </Panel>
      </div>

      <Tips tips={d.tips} title="Ways to earn more" />
    </div>
  );
};

export default ManagerInsights;

import React, { useState } from 'react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Badge } from '../ui/index';
import ModelRevenueCard from '../admin/ModelRevenueCard';
import VehicleMixCard from '../admin/VehicleMixCard';
import { COLORS, TOOLTIP_STYLE, AXIS, inr, num, useInsights, Kpi, MiniStat, Panel, Toggle, Tips, Donut, Heatmap, HBar, PageHeader, Skeletons, ErrorBox } from './parts';

/** Platform-wide analytics for admins: money, growth, partner pipeline, operations and risk. */
const AdminInsights = ({ setActiveView }) => {
  const [days, setDays] = useState(30);
  const [series, setSeries] = useState("gmv");
  const { loading, data: d, error } = useInsights("/insights/admin", days);

  if (loading && !d) return <Skeletons />;
  if (error) return <ErrorBox message={error} />;
  const k = d.kpis, daily = d.daily[series];
  const fmt = series === "gmv" || series === "revenue" ? inr : num;
  const funnelTop = Math.max(1, ...d.funnel.map(f => f.count));
  const needs = [
    k.pendingApprovals > 0 && { text: `${k.pendingApprovals} station application${k.pendingApprovals > 1 ? "s" : ""} to review`, color: "yellow", go: "stations" },
    k.newLeads > 0 && { text: `${k.newLeads} new partner enquir${k.newLeads > 1 ? "ies" : "y"}`, color: "blue", go: "leads" },
    k.openFaults > 0 && { text: `${k.openFaults} open fault${k.openFaults > 1 ? "s" : ""}`, color: "red" },
    k.refundsPending > 0 && { text: `${inr(k.refundsPending)} refunds to action`, color: "red" },
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader title="Platform analytics" sub="Revenue, growth, partners and operations, compared with the previous period" days={days} onDays={setDays} />

      {!!needs.length && (
        <div className="flex flex-wrap gap-2" aria-label="Needs attention">
          {needs.map((n, i) => n.go && setActiveView
            ? <button key={i} onClick={() => setActiveView(n.go)}><Badge color={n.color}>{n.text} →</Badge></button>
            : <Badge key={i} color={n.color}>{n.text}</Badge>)}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Gross bookings value" value={inr(k.gmv)} delta={d.deltas.gmv} hint="Everything drivers paid for completed sessions" />
        <Kpi label="ChargeWay revenue" value={inr(k.revenue)} delta={d.deltas.revenue} accent={COLORS.teal} hint="Owned-station sales + fees + commission on partner stations" />
        <Kpi label="Sessions" value={num(k.sessions)} delta={d.deltas.sessions} accent={COLORS.indigo} sub={`${num(k.kwh, 0)} kWh · ${inr(k.avgTicket)} avg`} />
        <Kpi label="Active drivers" value={num(k.activeRiders)} delta={d.deltas.riders} accent={COLORS.amber} sub={`${k.newRiders} new · ${k.totalRiders} total`} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat label="Network" value={`${k.stations} stations`} sub={`${k.chargers} charger guns · ${k.partners} partners`} />
        <MiniStat label="Completion rate" value={`${k.completionRate}%`} sub={`${k.cancelRate}% cancelled · ${k.noShowRate}% no-show`} color={COLORS.teal} />
        <MiniStat label="Cash share" value={`${k.cashShare}%`} sub="of completed sessions" color={COLORS.amber} />
        <MiniStat label="CO₂ from grid power" value={`${num(k.co2Kg)} kg`} sub="energy delivered × 0.82 kg/kWh" color={COLORS.indigo} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat label="Owed to partners" value={inr(k.payableToPartners)} sub="draft/approved statements" color={COLORS.amber} />
        <MiniStat label="Owed by partners" value={inr(k.receivableFromPartners)} sub="cash collected on our behalf" color={COLORS.teal} />
        <MiniStat label="Open enquiries" value={num(k.openLeads)} sub={`${k.newLeads} untouched`} color={COLORS.indigo} />
        <MiniStat label="Refunds to action" value={inr(k.refundsPending)} sub="couldn't be issued automatically" color={k.refundsPending ? COLORS.rose : COLORS.green} />
      </div>

      <Panel title={{ gmv: "Gross bookings value", revenue: "ChargeWay revenue", sessions: "Sessions", signups: "New driver sign-ups" }[series]} sub={`Daily, last ${days} days`}
        right={<Toggle value={series} onChange={setSeries} options={[["gmv", "Bookings ₹"], ["revenue", "Revenue"], ["sessions", "Sessions"], ["signups", "Sign-ups"]]} />}>
        <div style={{ height: 270 }}><ResponsiveContainer><AreaChart data={daily} margin={{ left: -15, right: 8, top: 8 }}>
          <defs><linearGradient id="ai-g" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={COLORS.green} stopOpacity={0.4} /><stop offset="95%" stopColor={COLORS.green} stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="label" {...AXIS} interval={Math.max(0, Math.floor(daily.length / 8) - 1)} /><YAxis {...AXIS} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [fmt(v), ""]} />
          <Area type="monotone" dataKey="value" stroke={COLORS.green} strokeWidth={2} fill="url(#ai-g)" />
        </AreaChart></ResponsiveContainer></div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title="Partner pipeline" sub="How many enquiries have reached each stage (cumulative)">
          <HBar rows={d.funnel.map(f => ({ label: f.stage, value: f.count, sub: f.now ? `${f.now} currently here` : undefined }))} max={funnelTop} format={(v) => `${v}`} color={COLORS.teal} />
        </Panel>
        <Panel title="Station network">
          <Donut data={d.stationStatus} colors={[COLORS.green, COLORS.rose, COLORS.amber, COLORS.slate]} height={150} />
          <div className="mt-5"><p className="text-xs text-slate-500 mb-2">Revenue by network</p>
            <Donut data={d.network.map(n => ({ name: n.name, value: n.amount }))} format={inr} colors={[COLORS.teal, COLORS.indigo]} height={110} /></div>
        </Panel>
      </div>

      <Panel title="Platform demand" sub="Completed sessions by weekday and hour"><Heatmap heat={d.heatmap} /></Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel title="How bookings ended"><Donut data={d.outcomes} colors={[COLORS.green, COLORS.amber, COLORS.rose]} height={140} /></Panel>
        <Panel title="Online vs cash"><Donut data={d.payment.map(p => ({ name: p.name, value: p.amount }))} format={inr} height={140} /></Panel>
        <Panel title="Month by month" sub="Bookings value, 6 months">
          <div style={{ height: 150 }}><ResponsiveContainer><BarChart data={d.monthly} margin={{ left: -25, right: 4 }}><XAxis dataKey="label" {...AXIS} /><YAxis hide />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [inr(v), "Value"]} /><Bar dataKey="amount" fill={COLORS.green} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </Panel>
      </div>

      <Panel title="Top stations" sub="By revenue in this period">
        {d.topStations.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm min-w-[520px]">
            <thead><tr className="text-left text-xs text-slate-500"><th className="pb-2 font-medium">Station</th><th className="pb-2 font-medium">Sessions</th><th className="pb-2 font-medium">Energy</th><th className="pb-2 font-medium">Bookings value</th><th className="pb-2 font-medium">ChargeWay share</th></tr></thead>
            <tbody className="divide-y divide-white/5">{d.topStations.map(s => <tr key={s.stationId}><td className="py-2.5 text-white">{s.name}</td><td className="text-slate-300">{s.sessions}</td><td className="text-slate-300">{num(s.kwh, 1)} kWh</td><td className="text-white font-medium">{inr(s.revenue)}</td><td className="text-slate-300">{inr(s.take)}</td></tr>)}</tbody>
          </table></div>
        ) : <p className="text-sm text-slate-500">No completed sessions in this period.</p>}
      </Panel>

      <Tips tips={d.tips} title="Needs your attention" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6"><ModelRevenueCard /><VehicleMixCard /></div>
    </div>
  );
};

export default AdminInsights;

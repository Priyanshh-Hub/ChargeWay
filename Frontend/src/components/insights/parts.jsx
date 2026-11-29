import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { api } from '../../api/api';
import { GlassCard } from '../ui/index';

export const COLORS = { green: "#22E07A", teal: "#12B5CB", indigo: "#818cf8", amber: "#f59e0b", rose: "#fb7185", slate: "#64748b" };
export const TOOLTIP_STYLE = { background: "rgba(9,16,13,0.96)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 12, color: "#fff", padding: "8px 12px" };
export const AXIS = { stroke: "#64748b", fontSize: 11, tickLine: false, axisLine: false };
export const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
export const num = (n, d = 0) => (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: d });

// Loads one insights endpoint; re-loads when the range changes.
export function useInsights(path, days) {
  const [state, setState] = useState({ loading: true, data: null, error: "", planRequired: false });
  useEffect(() => {
    let live = true, last = 0, timer = null;
    // `quiet` reloads keep the old numbers on screen (no flicker) and just swap in the new ones.
    const load = (quiet) => {
      last = Date.now();
      if (!quiet) setState(s => ({ ...s, loading: true, error: "" }));
      api.get(`${path}?days=${days}`).then(res => {
        if (!live) return;
        if (res.ok) setState({ loading: false, data: res.data, error: "", planRequired: false });
        else if (!quiet) setState({ loading: false, data: null, error: res.error || "Couldn't load analytics", planRequired: res.code === "PLAN_REQUIRED" });
      });
    };
    load(false);
    // A booking changed (charging finished, payment, cancel): refresh shortly after (debounced).
    const onChanged = () => { clearTimeout(timer); timer = setTimeout(() => load(true), 600); };
    // Coming back to the tab: refresh if the numbers are more than 30 s old.
    const onVisible = () => { if (!document.hidden && Date.now() - last > 30000) load(true); };
    // And a slow heartbeat while the tab is open.
    const beat = setInterval(() => { if (!document.hidden) load(true); }, 60000);
    window.addEventListener("cw-bookings-changed", onChanged);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { live = false; clearTimeout(timer); clearInterval(beat); window.removeEventListener("cw-bookings-changed", onChanged); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [path, days]);
  return state;
}

export const RangeTabs = ({ days, onChange }) => (
  <div className="inline-flex rounded-xl p-1 border border-white/10" style={{ background: "rgba(255,255,255,0.04)" }} role="tablist" aria-label="Time range">
    {[[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "1 year"]].map(([d, label]) => (
      <button key={d} role="tab" aria-selected={days === d} onClick={() => onChange(d)}
        className="px-3 py-1.5 text-xs font-semibold rounded-lg transition-all"
        style={{ background: days === d ? "linear-gradient(135deg,#22E07A,#12B5CB)" : "transparent", color: days === d ? "#04130B" : "#94a3b8" }}>{label}</button>
    ))}
  </div>
);

// `invert`: a rise is bad (e.g. spend, cancellations).
export const Delta = ({ value, invert = false, suffix = "vs previous period" }) => {
  if (value == null || !isFinite(value)) return null;
  if (value === 0) return <span className="text-xs text-slate-500">No change {suffix}</span>;
  const good = invert ? value < 0 : value > 0;
  return <span className={`text-xs font-medium ${good ? "text-green-400" : "text-amber-400"}`}>{value > 0 ? "▲" : "▼"} {Math.abs(value)}% <span className="text-slate-500 font-normal">{suffix}</span></span>;
};

export const Kpi = ({ label, value, sub, delta, invert, accent = COLORS.green, hint }) => (
  <GlassCard className="p-5" title={hint}>
    <p className="text-slate-400 text-xs font-medium uppercase tracking-wide">{label}</p>
    <p className="text-3xl font-black text-white cw-figure mt-2" style={{ textShadow: `0 0 24px ${accent}33` }}>{value}</p>
    <div className="mt-1.5 min-h-[18px]">{delta !== undefined ? <Delta value={delta} invert={invert} /> : sub && <span className="text-xs text-slate-500">{sub}</span>}</div>
  </GlassCard>
);

export const MiniStat = ({ label, value, sub, color = COLORS.green }) => (
  <div className="rounded-xl p-4 border border-white/8" style={{ background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.08)" }}>
    <p className="text-[11px] text-slate-500 uppercase tracking-wide">{label}</p>
    <p className="text-xl font-bold mt-1" style={{ color }}>{value}</p>
    {sub && <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>}
  </div>
);

export const Panel = ({ title, sub, right, children, className = "" }) => (
  <GlassCard className={`p-5 sm:p-6 ${className}`}>
    <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
      <div><h3 className="text-white font-semibold">{title}</h3>{sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}</div>
      {right}
    </div>
    {children}
  </GlassCard>
);

export const Toggle = ({ options, value, onChange }) => (
  <div className="inline-flex rounded-lg p-0.5 border border-white/10" style={{ background: "rgba(255,255,255,0.04)" }}>
    {options.map(([k, label]) => (
      <button key={k} onClick={() => onChange(k)} aria-pressed={value === k}
        className="px-2.5 py-1 text-xs rounded-md font-medium transition-all"
        style={{ background: value === k ? "rgba(34,224,122,0.18)" : "transparent", color: value === k ? "#22E07A" : "#94a3b8" }}>{label}</button>
    ))}
  </div>
);

export const Tips = ({ tips = [], title = "Smart suggestions" }) => !tips.length ? null : (
  <Panel title={title}>
    <ul className="space-y-2.5">
      {tips.map((t, i) => (
        <li key={i} className="flex gap-3 text-sm text-slate-300 leading-relaxed">
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: COLORS.green }} />{t}
        </li>
      ))}
    </ul>
  </Panel>
);

export const Donut = ({ data, valueKey = "value", nameKey = "name", colors = [COLORS.green, COLORS.teal, COLORS.amber, COLORS.indigo, COLORS.rose], format = num, height = 170 }) => {
  const rows = data.filter(d => d[valueKey] > 0);
  const total = rows.reduce((t, d) => t + d[valueKey], 0);
  if (!total) return <p className="text-sm text-slate-500 py-10 text-center">Nothing to show yet.</p>;
  return (
    <div className="flex items-center gap-4 flex-wrap">
      <div style={{ width: height, height }} aria-hidden="true">
        <ResponsiveContainer><PieChart>
          <Pie data={rows} dataKey={valueKey} nameKey={nameKey} innerRadius="62%" outerRadius="92%" paddingAngle={3} stroke="none">
            {rows.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => format(v)} />
        </PieChart></ResponsiveContainer>
      </div>
      <ul className="space-y-1.5 text-sm min-w-[140px] flex-1">
        {rows.map((d, i) => (
          <li key={d[nameKey]} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-slate-300"><span className="w-2.5 h-2.5 rounded-full" style={{ background: colors[i % colors.length] }} />{d[nameKey]}</span>
            <span className="text-white font-semibold">{format(d[valueKey])} <span className="text-slate-500 font-normal text-xs">{Math.round((d[valueKey] / total) * 100)}%</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
};

// Weekday x hour grid. Server order is Sunday-first; show Monday-first.
export const Heatmap = ({ heat, unit = "sessions" }) => {
  if (!heat || !heat.max) return <p className="text-sm text-slate-500 py-8 text-center">Busy times will appear once there are bookings.</p>;
  const order = [1, 2, 3, 4, 5, 6, 0], names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const hourTick = (h) => (h % 6 === 0 ? `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "a" : "p"}` : "");
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[560px]" role="img" aria-label={`Busiest time is ${heat.peakDayLabel} around ${heat.peakHourLabel}`}>
        <div className="grid gap-[3px]" style={{ gridTemplateColumns: "34px repeat(24, 1fr)" }}>
          <span />{Array.from({ length: 24 }, (_, h) => <span key={h} className="text-[10px] text-slate-500 text-center">{hourTick(h)}</span>)}
          {order.map((d, i) => (
            <React.Fragment key={d}>
              <span className="text-[11px] text-slate-400 leading-5">{names[i]}</span>
              {heat.grid[d].map((v, h) => (
                <span key={h} className="h-5 rounded-[4px]" title={`${names[i]} ${h}:00 · ${v} ${unit}`}
                  style={{ background: v ? `rgba(34,224,122,${0.15 + 0.85 * (v / heat.max)})` : "rgba(255,255,255,0.04)" }} />
              ))}
            </React.Fragment>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-3">Busiest: <span className="text-white font-semibold">{heat.peakDayLabel}</span> around <span className="text-white font-semibold">{heat.peakHourLabel}</span></p>
      </div>
    </div>
  );
};

export const HBar = ({ rows, valueKey = "value", labelKey = "label", format = num, color = COLORS.green, max }) => {
  const top = max || Math.max(1, ...rows.map(r => r[valueKey]));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="flex justify-between text-sm mb-1"><span className="text-slate-300 truncate pr-3">{r[labelKey]}</span><span className="text-white font-semibold">{format(r[valueKey])}</span></div>
          <div className="h-2 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}><div className="h-full rounded-full transition-all" style={{ width: `${Math.max(2, (r[valueKey] / top) * 100)}%`, background: r.color || color }} /></div>
          {r.sub && <p className="text-[11px] text-slate-500 mt-0.5">{r.sub}</p>}
        </li>
      ))}
    </ul>
  );
};

export const PageHeader = ({ title, sub, days, onDays, extra }) => (
  <div className="flex items-end justify-between gap-3 flex-wrap">
    <div><h2 className="text-page text-white">{title}</h2>{sub && <p className="text-slate-400 text-sm mt-1">{sub}</p>}</div>
    <div className="flex items-center gap-3 flex-wrap">{extra}<RangeTabs days={days} onChange={onDays} /></div>
  </div>
);

export const Skeletons = () => (
  <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading analytics">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map(i => <div key={i} className="h-28 rounded-2xl" style={{ background: "rgba(255,255,255,0.05)" }} />)}</div>
    <div className="h-72 rounded-2xl" style={{ background: "rgba(255,255,255,0.05)" }} />
  </div>
);

export const ErrorBox = ({ message, planRequired }) => (
  <GlassCard className="p-8 text-center">
    <p className="text-white font-semibold mb-1">{planRequired ? "Analytics is part of the Growth plan" : "Couldn't load analytics"}</p>
    <p className="text-sm text-slate-400">{message}</p>
  </GlassCard>
);

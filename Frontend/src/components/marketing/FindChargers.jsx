import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/api';
import { Spinner } from '../ui/index';
import usePageMeta from '../../hooks/usePageMeta';
import MapView from '../stations/MapView';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Wrap, SupportBlock, GREEN } from './Shared';
import { CHARGER_TYPES } from '../../config/siteConfig';

// Public map: anyone can look. Booking needs an account, so "Book" goes to the
// station page, which sends signed-out visitors to log in first.
const FindChargers = () => {
  usePageMeta("Find EV chargers near you", "Browse ChargeWay charging stations on a live map. See charger types, prices and what's free now. No account needed to look.");
  const navigate = useNavigate();
  const [stations, setStations] = useState(null);
  const [q, setQ] = useState("");
  const [type, setType] = useState("All");
  const [freeOnly, setFreeOnly] = useState(false);

  useEffect(() => { api.get("/stations").then(r => setStations(r.ok ? (r.data.stations || []) : [])); }, []);

  const types = useMemo(() => ["All", ...new Set((stations || []).flatMap(s => (s.chargers || []).map(c => c.type)).filter(Boolean))], [stations]);
  const list = useMemo(() => (stations || []).filter(s => {
    const text = `${s.name} ${s.address}`.toLowerCase();
    return (!q || text.includes(q.toLowerCase()))
      && (type === "All" || (s.chargers || []).some(c => c.type === type))
      && (!freeOnly || (s.chargers || []).some(c => c.status === "Available"));
  }), [stations, q, type, freeOnly]);

  const go = (s) => navigate(`/stations/${s._id}`);
  return (
    <div className="min-h-screen bg-[#050807] text-white">
      <MarketingNav />
      <Wrap className="pt-28 pb-6">
        <h1 style={{ fontSize: "clamp(2rem,4.5vw,3.6rem)" }} className="leading-[1.02]">Find a charger</h1>
        <p className="text-slate-400 mt-3 max-w-xl">Browse every approved ChargeWay and partner station. You only need an account when you book.</p>
        <div className="mt-6 flex flex-wrap gap-3 items-center">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name or area" aria-label="Search stations"
            className="flex-1 min-w-[220px] rounded-xl px-4 py-3 text-white outline-none border border-white/10 focus:border-[#22E07A]/60" style={{ background: "rgba(255,255,255,0.05)" }} />
          <select value={type} onChange={e => setType(e.target.value)} aria-label="Charger type" className="rounded-xl px-3 py-3 text-white border border-white/10" style={{ background: "#0b1210" }}>
            {types.map(t => <option key={t}>{t}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={freeOnly} onChange={e => setFreeOnly(e.target.checked)} className="accent-[#22E07A] w-4 h-4" /> Free now</label>
        </div>
      </Wrap>

      <Wrap className="pb-16">
        {stations === null ? <div className="py-24"><Spinner text="Loading stations..." /></div> : (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 order-1 lg:order-2 rounded-3xl overflow-hidden border border-white/10" style={{ height: "min(70vh, 640px)", minHeight: 360 }}>
              <MapView stations={list} onSelectStation={go} height="100%" />
            </div>
            <div className="lg:col-span-5 order-2 lg:order-1 lg:max-h-[640px] lg:overflow-y-auto space-y-3 pr-1">
              <p className="text-xs text-slate-500">{list.length} station{list.length === 1 ? "" : "s"}</p>
              {list.length === 0 && <div className="rounded-2xl border border-white/10 p-6 text-slate-400">{stations.length === 0 ? "No stations are listed yet. Check back soon, or list your own site." : "No stations match. Clear the search or filters."}</div>}
              {list.map(s => {
                const cs = s.chargers || [], free = cs.filter(c => c.status === "Available").length;
                return (
                  <button key={s._id} onClick={() => go(s)} className="w-full text-left rounded-2xl border border-white/10 p-4 hover:border-[#22E07A]/50 transition-colors" style={{ background: "rgba(255,255,255,0.03)" }}>
                    <div className="flex justify-between gap-3"><h3 className="text-lg leading-tight">{s.name}</h3><span className="cw-figure text-sm flex-shrink-0" style={{ color: free ? GREEN : "#94a3b8" }}>{free}/{cs.length} free</span></div>
                    <p className="text-slate-400 text-sm mt-1">{s.address}</p>
                    <p className="text-xs text-slate-500 mt-2">{[...new Set(cs.map(c => c.type))].join(" · ")} · ₹{s.price_per_kwh}/kWh</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Wrap>

      <Wrap className="pb-16">
        <h2 className="text-2xl mb-5">Which charger is which</h2>
        <div className="grid md:grid-cols-3 gap-4">{CHARGER_TYPES.map(c => (
          <div key={c.n} className="rounded-2xl border border-white/10 p-5" style={{ background: "rgba(255,255,255,0.025)" }}>
            <p className="text-slate-400 text-sm">{c.n}</p><p className="cw-figure text-2xl my-1" style={{ color: GREEN }}>{c.kw}</p>
            <p className="text-sm text-slate-300">{c.conn} · {c.who}</p><p className="text-xs text-slate-500 mt-2">Best for: {c.best}</p>
          </div>))}</div>
      </Wrap>
      <SupportBlock />
      <MarketingFooter />
    </div>
  );
};
export default FindChargers;

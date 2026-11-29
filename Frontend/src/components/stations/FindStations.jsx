import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { api, serverImg } from '../../api/api';
import { Badge, EmptyState, CardSkeleton } from '../ui/index';
import Icon from '../ui/Icon';
import { isPeakHour } from '../../utils/pricing';
import MapView from './MapView';
import { CLASS_KEYS, VEHICLE_CLASSES, classOf, isHeavy, supportOf, supportsClass } from '../../config/vehicleClasses';

import { countUnits } from '../../utils/chargers';
import { modelOf, customerLabelFor } from '../../config/businessModels';
const navigateToStation = (station) => {
  if (station.lat && station.lng) {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}&travelmode=driving`, '_blank');
  } else if (station.address) {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(station.address)}&travelmode=driving`, '_blank');
  }
};

const SORT_OPTIONS = [
  { id: "relevance", label: "Relevance" },
  { id: "price_asc", label: "Price: Low to High" },
  { id: "price_desc", label: "Price: High to Low" },
  { id: "availability", label: "Most Available" },
];

const FindStations = ({ activeBooking, onViewStation, user }) => {
  const [stations,   setStations]   = useState([]);
  const [favorites,  setFavorites]  = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [search,     setSearch]     = useState("");
  const [filters,    setFilters]    = useState({ status: "All", minPrice: "", maxPrice: "", chargerType: "All", favoritesOnly: false });
  const [showFilter, setShowFilter] = useState(false);
  // Show stations that can actually serve the rider's vehicle. A bus or truck rider starts on
  // their own class; everyone else starts on "All". Heavy bays are bus/truck-only (rule on the server).
  const myClass = classOf(user?.car);
  const [vehicleFilter, setVehicleFilter] = useState(isHeavy(myClass) ? myClass : "All");
  const [sort,       setSort]       = useState("relevance");
  const [favBusy,    setFavBusy]    = useState(null);
  const PAGE_SIZE = 8;
  const [page, setPage] = useState(1);

  useEffect(() => {
    (async () => {
      const [stationsRes, favRes] = await Promise.all([api.get("/stations"), api.get("/user/favorites")]);
      if (stationsRes.ok) setStations(stationsRes.data.stations);
      if (favRes.ok) setFavorites((favRes.data.favoriteStations || []).map(String));
      setLoading(false);
    })();
  }, []);

  const toggleFavorite = async (e, stationId) => {
    e.stopPropagation();
    setFavBusy(stationId);
    const res = await api.put(`/user/favorites/${stationId}`);
    if (res.ok) {
      setFavorites(res.data.favoriteStations.map(String));
      toast.success(res.data.isFavorite ? "Added to favorites" : "Removed from favorites");
    } else {
      toast.error(res.error || "Couldn't update favorites");
    }
    setFavBusy(null);
  };

  const chargerTypes = ["All", "DC Fast", "AC Slow", "DC Ultra-Fast", "AC Level 2"];

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    let list = stations.filter(s => {
      const matchSearch  = !q || s.name.toLowerCase().includes(q) || s.address.toLowerCase().includes(q) || (s.facilities || []).some(f => f.toLowerCase().includes(q));
      const matchStatus  = filters.status === "All" || s.status === filters.status;
      const matchPrice   = (!filters.minPrice || s.price_per_kwh >= parseFloat(filters.minPrice)) && (!filters.maxPrice || s.price_per_kwh <= parseFloat(filters.maxPrice));
      const matchCharger = filters.chargerType === "All" || (s.chargers || []).some(c => c.type === filters.chargerType);
      const matchFav     = !filters.favoritesOnly || favorites.includes(String(s._id));
      const matchVehicle = vehicleFilter === "All" || supportsClass(s, vehicleFilter);
      return matchSearch && matchStatus && matchPrice && matchCharger && matchFav && matchVehicle;
    });

    if (sort === "price_asc")  list = [...list].sort((a, b) => a.price_per_kwh - b.price_per_kwh);
    if (sort === "price_desc") list = [...list].sort((a, b) => b.price_per_kwh - a.price_per_kwh);
    if (sort === "availability") list = [...list].sort((a, b) =>
      (b.chargers?.filter(c => c.status === "Available").length || 0) - (a.chargers?.filter(c => c.status === "Available").length || 0)
    );
    return list;
  }, [stations, search, filters, sort, favorites, vehicleFilter]);

  useEffect(() => { setPage(1); }, [search, filters, sort, vehicleFilter]);

  const clearFilters = () => { setSearch(""); setFilters({ status: "All", minPrice: "", maxPrice: "", chargerType: "All", favoritesOnly: false }); setSort("relevance"); setVehicleFilter("All"); };
  const activeFilterCount = [filters.status !== "All", filters.minPrice !== "", filters.maxPrice !== "", filters.chargerType !== "All", filters.favoritesOnly, vehicleFilter !== "All"].filter(Boolean).length;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageStations = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) return (
    <div className="space-y-6">
      <div className="h-8 w-56 rounded-lg animate-pulse bg-white/5" />
      <div className="h-14 rounded-2xl animate-pulse bg-white/5" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map(i => <CardSkeleton key={i} />)}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-page text-white">Find a Charging Station</h2>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-400 inline-block" />Online</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" />Offline</span>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="rounded-2xl border border-white/10 p-4" style={{ background: "rgba(9,16,13,0.8)" }}>
        <div className="flex gap-3 flex-wrap">
          <div className="flex-1 min-w-48 relative">
            <Icon name="search" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, city, facility..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl text-white text-sm outline-none border transition-all"
              style={{ background: "rgba(255,255,255,0.05)", borderColor: search ? "rgba(34,224,122,0.4)" : "rgba(255,255,255,0.1)" }} />
          </div>

          <select value={sort} onChange={e => setSort(e.target.value)}
            className="px-3 py-2.5 rounded-xl text-sm text-slate-300 outline-none border"
            style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
            {SORT_OPTIONS.map(o => <option key={o.id} value={o.id}>Sort: {o.label}</option>)}
          </select>

          <button onClick={() => setFilters(p => ({ ...p, favoritesOnly: !p.favoritesOnly }))}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-medium border transition-all"
            style={{ background: filters.favoritesOnly ? "rgba(250,204,21,0.1)" : "rgba(255,255,255,0.05)", borderColor: filters.favoritesOnly ? "rgba(250,204,21,0.4)" : "rgba(255,255,255,0.1)", color: filters.favoritesOnly ? "#facc15" : "#94a3b8" }}>
            <Icon name={filters.favoritesOnly ? "starFilled" : "star"} className="w-4 h-4" /> Favorites
          </button>

          <button onClick={() => setShowFilter(p => !p)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-all"
            style={{ background: showFilter ? "rgba(34,224,122,0.1)" : "rgba(255,255,255,0.05)", borderColor: showFilter ? "rgba(34,224,122,0.4)" : "rgba(255,255,255,0.1)", color: showFilter ? "#22E07A" : "#94a3b8" }}>
            <Icon name="analytics" className="w-4 h-4" />
            Filters {activeFilterCount > 0 && <span className="w-5 h-5 rounded-full bg-[#22E07A] text-black text-xs font-black flex items-center justify-center">{activeFilterCount}</span>}
          </button>
          {(search || activeFilterCount > 0 || sort !== "relevance") && (
            <button onClick={clearFilters} className="px-3 py-2.5 rounded-xl text-xs text-red-400 border border-red-400/20 hover:bg-red-400/10 transition-all">Clear All</button>
          )}
        </div>

        {showFilter && (
          <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-slate-400 font-medium mb-1.5 block">Status</label>
              <select value={filters.status} onChange={e => setFilters(p => ({ ...p, status: e.target.value }))}
                className="w-full rounded-xl px-3 py-2 text-white text-sm outline-none border"
                style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
                <option>All</option><option>Online</option><option>Offline</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 font-medium mb-1.5 block">Vehicle</label>
              <select value={vehicleFilter} onChange={e => setVehicleFilter(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-white text-sm outline-none border"
                style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
                <option value="All">All vehicles</option>
                {CLASS_KEYS.map(k => <option key={k} value={k}>{VEHICLE_CLASSES[k].label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 font-medium mb-1.5 block">Charger Type</label>
              <select value={filters.chargerType} onChange={e => setFilters(p => ({ ...p, chargerType: e.target.value }))}
                className="w-full rounded-xl px-3 py-2 text-white text-sm outline-none border"
                style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
                {chargerTypes.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 font-medium mb-1.5 block">Min Price (₹/kWh)</label>
              <input type="number" value={filters.minPrice} onChange={e => setFilters(p => ({ ...p, minPrice: e.target.value }))}
                placeholder="e.g. 10" className="w-full rounded-xl px-3 py-2 text-white text-sm outline-none border"
                style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
            </div>
            <div>
              <label className="text-xs text-slate-400 font-medium mb-1.5 block">Max Price (₹/kWh)</label>
              <input type="number" value={filters.maxPrice} onChange={e => setFilters(p => ({ ...p, maxPrice: e.target.value }))}
                placeholder="e.g. 30" className="w-full rounded-xl px-3 py-2 text-white text-sm outline-none border"
                style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
            </div>
          </div>
        )}
      </div>

      <p className="text-slate-400 text-sm">
        Showing <span className="text-white font-semibold">{filtered.length}</span> of {stations.length} stations
        {search && <span> for "<span className="text-[#22E07A]">{search}</span>"</span>}
      </p>

      <MapView stations={filtered} onSelectStation={onViewStation} />

      {filtered.length === 0 ? (
        <EmptyState icon="stations" title="No stations match your search"
          subtitle="Try clearing filters or searching a different area."
          action={<button onClick={clearFilters} className="text-[#22E07A] text-sm hover:text-[#7CF2AE]">Clear filters</button>} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {pageStations.map(s => {
            const avail = s.chargers?.filter(c => c.status === "Available").length || 0;
            const types = [...new Set((s.chargers || []).map(c => c.type))];
            const isFav = favorites.includes(String(s._id));
            return (
              <div key={s._id}
                style={{ cursor: "pointer", borderRadius: "16px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(9,16,13,0.8)", padding: "20px", transition: "border-color 0.2s" }}
                onMouseEnter={e => e.currentTarget.style.borderColor = "rgba(34,224,122,0.4)"}
                onMouseLeave={e => e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)"}>

                <div className="flex items-start justify-between mb-3">
                  <div onClick={() => onViewStation(s)} className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-white">{s.name}</h3>
                      {/* Subtle network label — riders never need to learn the five business models. */}
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={{ color: modelOf(s).color, background: `${modelOf(s).color}1f` }}
                        title={`${customerLabelFor(s)} · operated by ${modelOf(s).relationship.operator}`}>
                        {customerLabelFor(s)}
                      </span>
                      {/* Reliability Score — computed from this station's
                          real completed/cancelled sessions and real fault
                          reports over the last 30 days. Stations without
                          enough history show nothing rather than a
                          flattering invented number. */}
                      {s.reliability?.score != null && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0"
                          style={{
                            color: s.reliability.score >= 90 ? "#4ade80" : s.reliability.score >= 75 ? "#38bdf8" : s.reliability.score >= 55 ? "#fbbf24" : "#f87171",
                            background: s.reliability.score >= 90 ? "rgba(74,222,128,0.12)" : s.reliability.score >= 75 ? "rgba(56,189,248,0.12)" : s.reliability.score >= 55 ? "rgba(251,191,36,0.12)" : "rgba(248,113,113,0.12)",
                          }}
                          title={`${s.reliability.band} · ${s.reliability.sessionSuccessPct}% of sessions completed successfully · ${s.reliability.faultsInWindow} fault(s) reported in the last ${s.reliability.windowDays} days (based on ${s.reliability.sessionsInWindow} real sessions)`}>
                          🛡 {s.reliability.score}/100
                        </span>
                      )}
                    </div>
                    <p className="text-slate-400 text-xs mt-0.5">{s.address}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={e => toggleFavorite(e, s._id)} disabled={favBusy === s._id}
                      aria-label={isFav ? `Remove ${s.name} from favorites` : `Add ${s.name} to favorites`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all">
                      <Icon name={isFav ? "starFilled" : "star"} className="w-4 h-4" style={{ color: isFav ? "#facc15" : "#64748b" }} />
                    </button>
                    <Badge color={s.status === "Online" ? "green" : "red"}>{s.status}</Badge>
                  </div>
                </div>

                {s.image && (
                  <img src={serverImg(s.image)} alt={s.name} className="w-full h-28 object-cover rounded-xl mb-3"
                    onError={e => { e.target.style.display = "none"; }} />
                )}

                <div onClick={() => onViewStation(s)}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-green-400 font-semibold">{avail} of {s.chargers?.length || 0} guns free<span className="text-slate-400 font-normal"> · up to {Math.max(0, ...(s.chargers || []).map(c => c.power || 0))} kW</span></span>
                    <div className="flex items-center gap-2">
                      {s.peakPricing?.enabled && (
                        isPeakHour(new Date().getHours(), s.peakPricing)
                          ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full text-amber-400" style={{ background: "rgba(245,158,11,0.1)" }}>⚡ Peak now</span>
                          : <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full text-green-400" style={{ background: "rgba(34,197,94,0.1)" }}>🌙 Off-peak now</span>
                      )}
                      <span className="text-[#22E07A] font-bold cw-figure">₹{s.price_per_kwh}/kWh</span>
                    </div>
                  </div>
                  {/* Predictive availability (blueprint Innovation 3) — only
                      worth a line when it adds information beyond "there
                      are free chargers right now", i.e. when everything's
                      occupied. Always labeled as an estimate. */}
                  {avail === 0 && s.availabilityForecast?.headline && (
                    <p className="text-[11px] text-slate-400 mb-2" title={s.availabilityForecast.basis ? `Estimated from ${s.availabilityForecast.basis}` : undefined}>
                      ⏱ {s.availabilityForecast.headline}
                      {s.availabilityForecast.demandNote && <span className="text-amber-400"> · {s.availabilityForecast.demandNote}</span>}
                    </p>
                  )}
                  <div className="flex gap-1.5 flex-wrap mb-2">
                    {supportOf(s).heavyReady && (
                      <span className="text-xs px-2 py-0.5 rounded-md text-amber-300 border border-amber-400/30" style={{ background: "rgba(245,158,11,0.08)" }}
                        title={`Up to ${supportOf(s).heavyMaxKw} kW`}>🚌 Bus/Truck bays · {supportOf(s).heavyAvailable}/{supportOf(s).heavyGuns} free</span>
                    )}
                    {types.map(t => (
                      <span key={t} className="text-xs px-2 py-0.5 rounded-md text-teal-400 border border-teal-400/20"
                        style={{ background: "rgba(167,139,250,0.08)" }}>{t}</span>
                    ))}
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {(s.facilities || []).slice(0, 4).map(f => (
                      <span key={f} className="text-xs px-2 py-0.5 rounded-md text-slate-400 border border-white/10">{f}</span>
                    ))}
                    {(s.facilities || []).length > 4 && (
                      <span className="text-xs px-2 py-0.5 rounded-md text-slate-500 border border-white/10">+{s.facilities.length - 4} more</span>
                    )}
                  </div>
                  {activeBooking && s.status === "Online" && (
                    <p className="text-xs text-yellow-400 mt-2 flex items-center gap-1"><Icon name="warning" className="w-3.5 h-3.5" /> You have an active booking</p>
                  )}
                </div>

                {/* Bottom action row */}
                <div className="flex gap-2 mt-3">
                  <button onClick={() => onViewStation(s)}
                    className="flex-1 text-center py-2 rounded-xl text-xs font-bold text-[#22E07A] border border-[#22E07A]/20 transition-all hover:bg-[#22E07A]/10"
                    style={{ background: "rgba(34,224,122,0.05)" }}>
                    View Station →
                  </button>
                  <button
                    onClick={e => { e.stopPropagation(); navigateToStation(s); }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all"
                    style={{ background: "linear-gradient(135deg,#12B5CB,#22E07A)", color: "#fff", border: "none", cursor: "pointer", boxShadow: "0 0 10px rgba(18,181,203,0.25)" }}>
                    🗺️ Navigate
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between px-1">
          <p className="text-xs text-slate-500">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
          </p>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent">‹</button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
              <button key={p} onClick={() => setPage(p)}
                className="w-8 h-8 rounded-lg text-xs font-semibold flex items-center justify-center transition-all"
                style={p === page ? { background: "rgba(34,224,122,0.15)", color: "#22E07A" } : { color: "#64748b" }}>
                {p}
              </button>
            ))}
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent">›</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FindStations;

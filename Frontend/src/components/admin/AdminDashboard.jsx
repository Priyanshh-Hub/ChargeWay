import React from 'react';
import { useState, useEffect } from 'react';
import { api } from '../../api/api';
import { GlassCard, Btn, Badge, Spinner, StatCard } from '../ui/index';
import Icon from '../ui/Icon';

const AdminDashboard = ({ user, setActiveView }) => {
  const [stats,    setStats]    = useState(null);
  const [stations, setStations] = useState([]);
  const [users,    setUsers]    = useState([]);
  const [leads,    setLeads]    = useState([]);
  const [faults,   setFaults]   = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    (async () => {
      const [aRes, sRes, uRes, lRes, fRes] = await Promise.all([api.get("/analytics"), api.get("/stations"), api.get("/users"), api.get("/franchise-leads"), api.get("/faults")]);
      if (lRes.ok) setLeads(lRes.data.leads || []);
      if (fRes.ok) setFaults(fRes.data.faults || []);
      if (aRes.ok) setStats(aRes.data.totals);
      if (sRes.ok) setStations(sRes.data.stations);
      if (uRes.ok) setUsers(uRes.data.users);
      setLoading(false);
    })();
  }, []);

  if (loading) return <Spinner />;

  return (
    <div className="space-y-8">
      <GlassCard className="p-6 relative overflow-hidden"
        style={{ background: "linear-gradient(120deg, rgba(18,181,203,0.12), rgba(34,224,122,0.05))" }}>
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: "radial-gradient(circle, #22E07A, transparent 70%)" }} />
        <div className="relative">
          <h1 className="text-page text-white">
            {(() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; })()}, {user?.name?.split(" ")[0]}
          </h1>
          <p className="text-slate-400 text-sm mt-1">Platform-wide overview across every station and user.</p>
        </div>
      </GlassCard>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Users"    value={stats?.users    || 0}                              icon="users"    color="#2DD4BF" />
        <StatCard label="Stations"       value={stats?.stations || 0}                              icon="stations" color="#22E07A" />
        <StatCard label="Total Bookings" value={stats?.bookings || 0}                              icon="booking"  color="#5EEAD4" />
        <StatCard label="Revenue"        value={`₹${((stats?.revenue || 0) / 1000).toFixed(1)}K`} icon="bolt"     color="#10b981" />
      </div>
      {/* What actually needs an admin today — each card jumps straight to the place to act. */}
      {(() => {
        const pendingApps = stations.filter(st => st.approvalStatus === "Pending").length;
        const newLeads    = leads.filter(l => l.status === "New").length;
        const openFaults  = faults.filter(f => f.status === "Open").length;
        const items = [
          { n: pendingApps, label: "Partner applications to review", icon: "stations", view: "adminStations", color: "#22E07A" },
          { n: newLeads,    label: "New franchise enquiries",        icon: "mail",     view: "franchiseLeads", color: "#2DD4BF" },
          { n: openFaults,  label: "Open charger faults",            icon: "warning",  view: "adminStations", color: "#fbbf24" },
        ];
        const total = items.reduce((t, i) => t + i.n, 0);
        return (
          <section aria-label="Needs your attention">
            <h2 className="text-card text-white mb-3">{total > 0 ? "Needs your attention" : "All clear ✅"}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {items.map(i => (
                <button key={i.label} type="button" onClick={() => setActiveView(i.view)}
                  className="text-left rounded-2xl p-5 border transition-all hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22E07A]"
                  style={{ background: i.n > 0 ? `${i.color}14` : "rgba(255,255,255,0.03)", borderColor: i.n > 0 ? `${i.color}66` : "rgba(255,255,255,0.08)" }}>
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${i.color}22` }}>
                      <Icon name={i.icon} className="w-5 h-5" style={{ color: i.color }} />
                    </span>
                    <span className="text-3xl font-black cw-figure" style={{ color: i.n > 0 ? i.color : "#64748b" }}>{i.n}</span>
                  </div>
                  <p className="text-sm text-slate-200 mt-3">{i.label}</p>
                  <p className="text-xs mt-1" style={{ color: i.n > 0 ? i.color : "#64748b" }}>{i.n > 0 ? "Review now →" : "Nothing waiting"}</p>
                </button>
              ))}
            </div>
          </section>
        );
      })()}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-card text-white">Recent Users</h3>
            <button onClick={() => setActiveView("adminUsers")} className="text-xs font-semibold text-[#22E07A] hover:text-[#7CF2AE]">View all</button>
          </div>
          <div className="space-y-3">
            {users.slice(0, 6).map(u => (
              <div key={u._id} className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black flex-shrink-0" style={{ background: "linear-gradient(135deg,#12B5CB,#22E07A)" }}>{u.name[0]}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{u.name}</p>
                  <p className="text-xs text-slate-400 truncate">{u.email}</p>
                </div>
                <Badge color={u.role === "Admin" ? "orange" : u.role === "Station Manager" ? "purple" : "blue"}>{u.role === "Station Manager" ? "Manager" : u.role}</Badge>
              </div>
            ))}
          </div>
        </GlassCard>
        <GlassCard className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-card text-white">Station Status</h3>
            <button onClick={() => setActiveView("adminStations")} className="text-xs font-semibold text-[#22E07A] hover:text-[#7CF2AE]">View all</button>
          </div>
          <div className="space-y-3">
            {stations.slice(0, 6).map(s => (
              <div key={s._id} className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${s.status === "Online" ? "bg-green-400" : "bg-red-400"}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{s.name}
                    <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full align-middle" style={{ background: s.networkType === "Partner" ? "rgba(45,212,191,0.18)" : "rgba(34,224,122,0.15)", color: s.networkType === "Partner" ? "#99F6E4" : "#22E07A" }}>{s.networkType === "Partner" ? "Partner" : "Owned"}</span>
                  </p>
                  <p className="text-xs text-slate-400 truncate">{s.address}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-green-400 cw-figure">{s.chargers?.filter(c => c.status === "Available").length || 0}/{s.chargers?.length || 0} guns free</p>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};

export default AdminDashboard;

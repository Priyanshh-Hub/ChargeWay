import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Btn, Spinner, StatCard } from '../ui/index';
import Icon from '../ui/Icon';
import { ManagerReviews } from '../stations/ReviewParts';
import { groupUnits, countUnits, countAvailable, portLabel, CONNECTORS } from '../../utils/chargers';
import { modelOf, capsFor } from '../../config/businessModels';
import Waterfall from '../commercial/Waterfall';
import ManagerStatements from './ManagerStatements';
import { estimatePayback } from '../../utils/commercial';

import { bookingChargerLabel } from '../../utils/chargers';
const COMMON_FACILITIES = [
  "WiFi", "Restroom", "Parking", "CCTV", "Cafeteria",
  "Air Conditioning", "Waiting Area", "EV Shop", "Car Wash", "Security Guard"
];

const ManagerDashboard = ({ user, setActiveView }) => {
  const [stations,        setStations]        = useState([]);   // ALL assigned stations
  const [activeIdx,       setActiveIdx]       = useState(0);    // which station is selected
  const [bookings,        setBookings]        = useState([]);
  const [loading,         setLoading]         = useState(true);
  const [toggling,        setToggling]        = useState(false);
  const [updatingCharger, setUpdatingCharger] = useState(null);
  // Hardware-upgrade editor (e.g. swapping an AC 7kW unit for DC 180kW) —
  // separate from the status buttons since it changes the charger's spec,
  // not just whether it's open for business.
  const [editingChargerId, setEditingChargerId] = useState(null);
  const [editType, setEditType] = useState('');
  const [editPower, setEditPower] = useState('');
  const [savingSpec, setSavingSpec] = useState(false);
  const [specMsg, setSpecMsg] = useState('');
  // Add a brand-new charger bay — see routes/stations.js POST /:id/chargers.
  // Without this, a station created with zero chargers (or one that needs
  // to grow) had no way to ever get one — chargers could only be edited.
  const [addingCharger,   setAddingCharger]   = useState(false);
  const [newChargerType,  setNewChargerType]  = useState('DC Fast');
  const [newChargerPower, setNewChargerPower] = useState('50');
  const [newChargerCount, setNewChargerCount] = useState('1');
  const [paybackInvestment, setPaybackInvestment] = useState('');
  const [newChargerGuns,  setNewChargerGuns]  = useState('2');   // guns per charger (1 or 2)
  const [editConnector, setEditConnector] = useState('CCS2');
  const [editGuns, setEditGuns] = useState('2');
  const [savingNewCharger, setSavingNewCharger] = useState(false);

  // Revenue-share earnings for this partner's own stations (the API
  // scopes this server-side — see routes/agreements.js).
  const [settlement, setSettlement] = useState(null);
  const [settlementCycle, setSettlementCycle] = useState("Monthly");

  useEffect(() => {
    api.get(`/agreements/settlements?cycle=${settlementCycle}`).then(res => {
      if (res.ok) setSettlement(res.data);
    });
  }, [settlementCycle]);

  // Rider-reported faults for this manager's stations (the API already
  // scopes these to stations they own — see routes/faults.js).
  const [openFaults, setOpenFaults] = useState([]);
  const [resolvingFault, setResolvingFault] = useState(null);

  useEffect(() => {
    api.get("/faults?status=Open").then(res => {
      if (res.ok) setOpenFaults(res.data.faults || []);
    });
  }, []);

  const resolveFault = async (faultId) => {
    setResolvingFault(faultId);
    const res = await api.put(`/faults/${faultId}/resolve`, {});
    if (res.ok) {
      setOpenFaults(prev => prev.filter(f => f._id !== faultId));
      toast.success("Fault marked resolved.");
    } else {
      toast.error(res.error || "Couldn't resolve this fault.");
    }
    setResolvingFault(null);
  };

  const submitAddCharger = async () => {
    setSavingNewCharger(true);
    const res = await api.post(`/stations/${station._id}/chargers`, {
      type: newChargerType, power: Number(newChargerPower), count: Number(newChargerCount), gunsPerCharger: Number(newChargerGuns),
    });
    if (res.ok) {
      setStations(prev => prev.map((s, i) => i === activeIdx ? res.data.station : s));
      setAddingCharger(false);
      setNewChargerType('DC Fast'); setNewChargerPower('50'); setNewChargerCount('1');
      toast.success(`Added ${new Set(res.data.added.map(a => a.unit)).size} charger(s) · ${res.data.added.length} bookable gun(s).`);
    } else {
      toast.error(res.error || "Couldn't add charger.");
    }
    setSavingNewCharger(false);
  };

  // Settings panel
  const [showSettings,   setShowSettings]   = useState(false);
  const [newPrice,       setNewPrice]       = useState('');
  const [newName,        setNewName]        = useState('');
  const [newAddress,     setNewAddress]     = useState('');
  const [newLat,         setNewLat]         = useState('');
  const [newLng,         setNewLng]         = useState('');
  const [facilities,     setFacilities]     = useState([]);
  const [newFacility,    setNewFacility]    = useState('');
  const [peakPricing,    setPeakPricing]    = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg,    setSettingsMsg]    = useState('');

  useEffect(() => {
    const onChanged = () => loadData();
    window.addEventListener('cw-bookings-changed', onChanged);
    return () => window.removeEventListener('cw-bookings-changed', onChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    const [stRes, bkRes] = await Promise.all([
      api.get("/stations"),
      api.get("/bookings"),
    ]);
    if (stRes.ok) {
      // ✅ Find ALL stations assigned to this manager
      const mine = stRes.data.stations.filter(
        s => s.managerId?._id === user._id || s.managerId === user._id
      );
      setStations(mine);
    }
    if (bkRes.ok) setBookings(bkRes.data.bookings);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, [user._id]);

  // ✅ Sync settings form whenever active station changes
  const station = stations[activeIdx] || null;
  useEffect(() => {
    if (!station) return;
    setNewPrice(station.price_per_kwh?.toString() || '');
    setNewName(station.name || '');
    setNewAddress(station.address || '');
    setNewLat(station.lat?.toString() || '');
    setNewLng(station.lng?.toString() || '');
    setFacilities(station.facilities || []);
    setPeakPricing(station.peakPricing || {
      enabled: false, morningStart: 8, morningEnd: 11, eveningStart: 18, eveningEnd: 21,
    });
    setSettingsMsg('');
  }, [activeIdx, stations]);

  const toggleStationStatus = async () => {
    if (!station) return;
    setToggling(true);
    const newStatus = station.status === "Online" ? "Offline" : "Online";
    const res = await api.put(`/stations/${station._id}/status`, { status: newStatus });
    if (res.ok) setStations(prev => prev.map((s, i) => i === activeIdx ? { ...s, status: newStatus } : s));
    setToggling(false);
  };

  const updateChargerStatus = async (chargerId, newStatus) => {
    setUpdatingCharger(chargerId);
    const res = await api.put(`/stations/${station._id}/charger/${chargerId}`, { status: newStatus });
    if (res.ok) setStations(prev => prev.map((s, i) => i === activeIdx
      ? { ...s, chargers: s.chargers.map(c => c.id === chargerId ? { ...c, status: newStatus } : c) }
      : s
    ));
    setUpdatingCharger(null);
  };

  // Hardware belongs to the physical charger (unit), so editing applies to
  // every gun on it. The server refuses while any gun is reserved/charging.
  const startEditingSpec = (u) => {
    setEditingChargerId(u.unit);
    setEditType(u.type);
    setEditPower(String(u.power));
    setEditConnector(u.connectorType || 'CCS2');
    setEditGuns(String(u.ports.length));
    setSpecMsg('');
  };

  const saveChargerSpec = async (u) => {
    setSavingSpec(true); setSpecMsg('');
    const res = await api.put(`/stations/${station._id}/charger/${u.ports[0].id}`, {
      type: editType.trim(), power: Number(editPower), connectorType: editConnector, gunsInUnit: Number(editGuns),
    });
    if (res.ok) {
      setStations(prev => prev.map((s, i) => i === activeIdx ? { ...s, chargers: res.data.station.chargers } : s));
      setEditingChargerId(null);
      toast.success(res.data.message || 'Charger updated.');
    } else {
      setSpecMsg(res.error || "Couldn't update charger.");
    }
    setSavingSpec(false);
  };

  const completeBooking = async (id) => {
    const res = await api.put(`/bookings/${id}/complete`, {});
    if (res.ok) {
      setBookings(prev => prev.map(b => b._id === id ? { ...b, status: "Completed" } : b));
      await loadData();
    }
  };

  // Rider check-in verification — Uber/Rapido-style 4-digit PIN. Verifying
  // it is what actually starts the charging session; the charger only
  // moves from Reserved to Charging at this moment, not at booking time.
  const [checkInCode, setCheckInCode] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInMsg, setCheckInMsg] = useState('');
  const verifyCheckIn = async () => {
    if (!checkInCode.trim()) return;
    setCheckingIn(true); setCheckInMsg('');
    const res = await api.put('/bookings/verify-checkin', { otp: checkInCode.trim() });
    if (res.ok) {
      setCheckInMsg(`✅ ${res.data.message}`);
      setCheckInCode('');
      setBookings(prev => prev.map(b => b._id === res.data.booking._id ? { ...b, checkedIn: true, chargingStartedAt: res.data.booking.chargingStartedAt } : b));
      await loadData(); // refresh charger status grid too
    } else {
      setCheckInMsg(`❌ ${res.data?.error || res.error || 'Not found'}`);
    }
    setCheckingIn(false);
  };

  const saveSettings = async () => {
    setSavingSettings(true); setSettingsMsg('');
    const price = parseFloat(newPrice);
    if (isNaN(price) || price <= 0) { setSettingsMsg('❌ Enter a valid price');        setSavingSettings(false); return; }
    if (!newName.trim())             { setSettingsMsg('❌ Station name is required');   setSavingSettings(false); return; }
    if (!newAddress.trim())          { setSettingsMsg('❌ Address is required');        setSavingSettings(false); return; }
    const lat = parseFloat(newLat), lng = parseFloat(newLng);
    if (isNaN(lat) || isNaN(lng))    { setSettingsMsg('❌ Enter valid coordinates');    setSavingSettings(false); return; }

    const res = await api.put(`/stations/${station._id}/settings`, {
      price_per_kwh: price, facilities,
      name: newName.trim(), address: newAddress.trim(), lat, lng,
      peakPricing,
    });
    if (res.ok) {
      setStations(prev => prev.map((s, i) => i === activeIdx ? res.data.station : s));
      setSettingsMsg('✅ Settings saved!');
      setTimeout(() => { setSettingsMsg(''); setShowSettings(false); }, 1500);
    } else {
      setSettingsMsg('❌ ' + (res.error || 'Failed to save'));
    }
    setSavingSettings(false);
  };

  const toggleFacility  = (f) => setFacilities(prev => prev.includes(f) ? prev.filter(x => x !== f) : [...prev, f]);
  const addCustomFacility = () => {
    const f = newFacility.trim();
    if (f && !facilities.includes(f)) { setFacilities(prev => [...prev, f]); setNewFacility(''); }
  };

  if (loading) return <Spinner />;

  if (stations.length === 0) return (
    <GlassCard className="p-12 text-center">
      <Icon name="stations" className="w-16 h-16 text-slate-600 mx-auto mb-4" />
      <p className="text-slate-400 text-lg">No station assigned to your account.</p>
      <p className="text-slate-600 text-sm mt-2">Contact admin to get a station assigned.</p>
    </GlassCard>
  );

  const myBookings    = bookings.filter(b => b.stationId === station._id || b.stationId?._id === station._id);
  const upcoming      = myBookings.filter(b => b.status === "Upcoming");
  const completed     = myBookings.filter(b => b.status === "Completed");
  const myRevenue     = completed.reduce((s, b) => s + (b.totalCost || 0), 0);
  // An appointed manager (the station has a different owner) runs the station but does not see its money.
  const ownerRef      = station?.ownerId;
  const ownerIdStr    = String(ownerRef?._id || ownerRef || "");
  const finance       = !ownerIdStr || ownerIdStr === String(user._id);
  const appointedFor  = !finance ? (ownerRef?.name || "the station owner") : null;
  const availChargers = countAvailable(station.chargers);
  // What this station's business model lets the signed-in party do.
  // Admin always can; a Site Host / Managed partner doesn't get hardware controls.
  const model = modelOf(station);
  const caps = capsFor(station);
  const canHardware = user?.role === "Admin" || caps.seesTechnicalControls;
  const pricingLocked = user?.role !== "Admin" && !caps.controlsPricing;   // price is Chargeway's call for this model

  const chargerStatuses  = ["Available", "Maintenance"]; // the only manually-settable states now — see backend note
  const chargerStatusCfg = {
    Available:   { bg: "rgba(16,185,129,0.12)",  border: "rgba(16,185,129,0.5)",  text: "#10b981" },
    Reserved:    { bg: "rgba(245,158,11,0.12)",   border: "rgba(245,158,11,0.5)",  text: "#f59e0b" },
    Charging:    { bg: "rgba(59,130,246,0.12)",   border: "rgba(59,130,246,0.5)",  text: "#2DD4BF" },
    Maintenance: { bg: "rgba(245,158,11,0.12)",   border: "rgba(245,158,11,0.5)",  text: "#fbbf24" },
  };

  return (
    <div className="space-y-8">

      {/* ── Greeting hero ── */}
      <GlassCard className="p-6 relative overflow-hidden"
        style={{ background: "linear-gradient(120deg, rgba(18,181,203,0.12), rgba(34,224,122,0.05))" }}>
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: "radial-gradient(circle, #22E07A, transparent 70%)" }} />
        <div className="relative">
          <h1 className="text-page text-white">
            {(() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; })()}, {user?.name?.split(" ")[0]}
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {stations.length > 1 ? `Managing ${stations.length} stations.` : "Here's how your station is doing."}
          </p>
        </div>
      </GlassCard>

      {/* ── Station Switcher (only shows if manager has multiple stations) ── */}
      {stations.length > 1 && (
        <div className="flex items-center gap-3 flex-wrap">
          <p className="text-slate-500 text-sm font-medium">Your Stations:</p>
          {stations.map((s, i) => (
            <button key={s._id} onClick={() => setActiveIdx(i)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-all"
              style={{
                background:  i === activeIdx ? "rgba(34,224,122,0.15)"  : "rgba(255,255,255,0.04)",
                borderColor: i === activeIdx ? "rgba(34,224,122,0.5)"   : "rgba(255,255,255,0.1)",
                color:       i === activeIdx ? "#22E07A"                : "#64748b",
              }}>
              <span className={`w-2 h-2 rounded-full ${s.status === "Online" ? "bg-green-400" : "bg-red-400"}`} />
              {s.name}
            </button>
          ))}
        </div>
      )}

      {/* Station Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <p className="text-slate-400 text-sm mb-1">
            {stations.length > 1 ? `Station ${activeIdx + 1} of ${stations.length}` : "My Station"}
          </p>
          <h2 className="text-card text-white">{station.name}</h2>
          <p className="text-slate-400">{station.address}</p>
          <p className="text-slate-500 text-xs mt-1 cw-figure">₹{station.price_per_kwh}/kWh · {countUnits(station.chargers)} chargers · {station.chargers?.length || 0} guns</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className={`px-3 py-1.5 rounded-full text-sm font-bold border ${station.status === "Online" ? "text-green-400 bg-green-400/15 border-green-400/20" : "text-red-400 bg-red-400/15 border-red-400/20"}`}>
            {station.status === "Online" ? "🟢 Online" : "🔴 Offline"}
          </span>
          <Btn variant={station.status === "Online" ? "danger" : "success"} onClick={toggleStationStatus} loading={toggling} className="gap-2 text-sm">
            <Icon name="bolt" className="w-4 h-4" />
            {station.status === "Online" ? "Set Offline" : "Set Online"}
          </Btn>
          <Btn variant="outline" onClick={() => setShowSettings(true)} className="gap-2 text-sm">⚙️ Settings</Btn>
          {finance && <Btn variant="outline" onClick={() => setActiveView("analytics")} className="gap-2 text-sm">
            <Icon name="analytics" className="w-4 h-4" /> Analytics
          </Btn>}
        </div>
      </div>

      {/* Who owns it, who runs it, how it pays — the business model of this station, spelled out. */}
      <section aria-label="Station business model" data-testid="model-strip" className="rounded-2xl p-5 border"
        style={{ background: `${model.color}0f`, borderColor: `${model.color}40` }}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: model.color }}>{model.label}</p>
            <p className="text-white text-sm mt-1">"{model.statement}"</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-2 mt-4 text-xs">
          {[["Asset owner", model.relationship.assetOwner], ["Operator", model.relationship.operator], ["Sets pricing", model.relationship.pricingOwner], ["Maintenance", model.relationship.maintenance]].map(([k, v]) => (
            <div key={k}><dt className="text-slate-500">{k}</dt><dd className="text-slate-100 font-medium mt-0.5">{v}</dd></div>
          ))}
        </dl>
        {!canHardware && (
          <p className="text-xs text-slate-300 mt-3 pt-3 border-t border-white/10">
            Chargeway runs the charging hardware at this station, so you don't need to configure it. You'll see activity, earnings and settlements below.
          </p>
        )}
      </section>

      {/* Stats */}
      {appointedFor && (
        <div className="rounded-2xl border border-teal-300/30 px-4 py-3 text-sm text-teal-100" style={{ background: "rgba(45,212,191,0.07)" }} data-testid="appointed-banner">
          You manage <b>{station.name}</b> on behalf of <b>{appointedFor}</b>{ownerRef?.phone ? <> ({ownerRef.phone})</> : null}. You run check-ins, sessions and faults. Revenue and settlements are visible to the owner and Admin only.
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {finance ? <StatCard label="My Revenue"      value={`₹${myRevenue.toFixed(0)}`}                         icon="bolt"     color="#22E07A" />
          : <StatCard label="Charging now" value={upcoming.filter(b => b.checkedIn).length} icon="bolt" color="#22E07A" />}
        <StatCard label="Sessions Done"   value={completed.length}                                    icon="booking"  color="#10b981" />
        <StatCard label="Active Bookings" value={upcoming.length}                                     icon="booking"  color="#2DD4BF" />
        <StatCard label="Guns Available"  value={`${availChargers}/${station.chargers?.length || 0}`} icon="stations" color="#5EEAD4" />
      </div>

      {openFaults.length > 0 && (
        <GlassCard className="p-6">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-bold text-white">🛠 Reported Faults</h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ color: "#fbbf24", background: "rgba(251,191,36,0.12)" }}>
              {openFaults.length} open
            </span>
          </div>
          <p className="text-slate-500 text-xs mb-5">Riders reported these. Open faults lower your station's reliability score until resolved.</p>
          <div className="space-y-3">
            {openFaults.map(f => (
              <div key={f._id} className="rounded-xl p-4 border border-white/10 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
                style={{ background: "rgba(255,255,255,0.03)" }}>
                <div className="min-w-0">
                  <p className="text-white font-semibold text-sm">
                    {f.category}
                    {f.chargerId != null && <span className="text-slate-400 font-normal"> · Charger #{f.chargerId}</span>}
                  </p>
                  {f.description && <p className="text-slate-400 text-xs mt-0.5">{f.description}</p>}
                  <p className="text-slate-500 text-xs mt-1">
                    {f.stationId?.name} · reported by {f.reportedBy?.name || "a rider"} · {new Date(f.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Btn onClick={() => resolveFault(f._id)} loading={resolvingFault === f._id} className="text-xs px-4 py-2 flex-shrink-0">
                  ✓ Mark Resolved
                </Btn>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* ── Daily tools first: what a manager does standing at the station ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rider Check-in */}
        <GlassCard className="p-6">
          <h3 className="font-bold text-slate-300 mb-1">Verify & Start Charging</h3>
          <p className="text-slate-500 text-xs mb-3">
            Enter the 4-digit PIN the rider reads out — this confirms arrival and starts their session.
          </p>
          <div className="flex gap-2">
            <input value={checkInCode} onChange={e => setCheckInCode(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && verifyCheckIn()}
              placeholder="e.g. 4821" maxLength={4}
              className="flex-1 rounded-xl px-4 py-2.5 text-white text-sm cw-figure tracking-widest outline-none border"
              style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
            <Btn onClick={verifyCheckIn} loading={checkingIn} disabled={!checkInCode.trim()}>Verify & Start</Btn>
          </div>
          {checkInMsg && <p className="text-sm mt-2" style={{ color: checkInMsg.startsWith('✅') ? '#10b981' : '#f87171' }}>{checkInMsg}</p>}
        </GlassCard>

        {/* Upcoming Bookings */}
        <GlassCard className="p-6">
          <h3 className="font-bold text-slate-300 mb-4">
            Upcoming Bookings
            {upcoming.length > 0 && <span className="ml-2 text-xs bg-[#2DD4BF]/20 text-[#2DD4BF] px-2 py-0.5 rounded-full">{upcoming.length}</span>}
          </h3>
          {upcoming.length === 0 ? (
            <div className="text-center py-8"><p className="text-slate-500 text-sm">No upcoming bookings</p></div>
          ) : (
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {upcoming.map(b => (
                <div key={b._id} className="p-3 rounded-xl border border-white/10 flex items-center justify-between"
                  style={{ background: "rgba(255,255,255,0.02)" }}>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-white font-semibold text-sm">{b.userId?.name || "User"}</p>
                      {b.chargingStartedAt ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full text-green-400" style={{ background: "rgba(34,197,94,0.1)" }}>⚡ Charging</span>
                      ) : (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full text-slate-500" style={{ background: "rgba(255,255,255,0.05)" }}>🕒 Reserved — not arrived</span>
                      )}
                    </div>
                    <p className="text-slate-400 text-xs">{bookingChargerLabel(b)} · {b.timeSlot} · {b.date}</p>
                    <p className="text-[#22E07A] text-xs font-bold cw-figure">
                      ₹{b.totalCost}
                      {b.paymentMethod === "Cash" && (
                        <span className="ml-1.5 text-amber-400 font-semibold">· Collect cash</span>
                      )}
                    </p>
                  </div>
                  <Btn onClick={() => completeBooking(b._id)} disabled={!b.chargingStartedAt} className="text-xs py-1.5 px-3">✓ Complete</Btn>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

      </div>

      {/* Charger Management */}
      <GlassCard className="p-6">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-bold text-white">Charger Management</h3>
          {canHardware && (
            <button onClick={() => setAddingCharger(o => !o)} className="text-xs font-semibold text-[#22E07A] hover:underline">
              {addingCharger ? "Cancel" : "+ Add Charger"}
            </button>
          )}
        </div>
        <p className="text-slate-500 text-xs mb-5">Each charger can have two guns, and riders book a specific gun. Reserved/Charging follow bookings automatically — set a gun to Available or Maintenance to take it in or out of service.</p>

        {addingCharger && (
          <div className="flex items-center gap-2 mb-5 p-3 rounded-xl border border-white/10" style={{ background: "rgba(34,224,122,0.04)" }}>
            <select value={newChargerType} onChange={e => setNewChargerType(e.target.value)}
              className="flex-1 rounded-lg px-3 py-2 text-white text-xs outline-none border"
              style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
              {["DC Fast", "AC Slow", "DC Ultra-Fast", "AC Level 2"].map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <input type="number" value={newChargerPower} onChange={e => setNewChargerPower(e.target.value)} placeholder="kW"
              className="w-20 rounded-lg px-3 py-2 text-white text-xs outline-none border cw-figure"
              style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
            <input type="number" min="1" value={newChargerCount} onChange={e => setNewChargerCount(e.target.value)} placeholder="Qty" aria-label="Number of chargers"
              className="w-16 rounded-lg px-3 py-2 text-white text-xs outline-none border cw-figure"
              style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
            <select value={newChargerGuns} onChange={e => setNewChargerGuns(e.target.value)} aria-label="Guns per charger"
              className="w-24 rounded-lg px-2 py-2 text-white text-xs outline-none border"
              style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
              <option value="1">1 gun</option>
              <option value="2">2 guns</option>
            </select>
            <Btn onClick={submitAddCharger} loading={savingNewCharger} className="text-xs px-4 py-2">Add</Btn>
          </div>
        )}

        {(!station.chargers || station.chargers.length === 0) && !addingCharger && (
          <div className="text-center py-8">
            <p className="text-slate-500 text-sm mb-3">No chargers set up yet — riders can't book a station with nothing to book.</p>
            <button onClick={() => setAddingCharger(true)} className="text-[#22E07A] text-sm font-semibold hover:underline">+ Add your first charger</button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3">
          {groupUnits(station.chargers).map(u => {
            const unitBusy = u.ports.some(p => ["Reserved", "Charging"].includes(p.status));
            const editing  = editingChargerId === u.unit;
            return (
              <div key={u.unit} className="rounded-xl border border-white/10 p-4" style={{ background: "rgba(255,255,255,0.02)" }}>
                <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                  <div className="min-w-0">
                    <p className="text-white font-bold">Charger {u.unit}</p>
                    {!editing && <p className="text-slate-400 text-xs mt-0.5">{u.type} · {u.power}kW{u.connectorType ? ` · ${u.connectorType}` : ""} · {u.ports.length} gun{u.ports.length === 1 ? "" : "s"}</p>}
                  </div>
                  {!editing && canHardware && (
                    unitBusy
                      ? <span className="text-[11px] text-slate-500">Hardware locked while a gun is in use</span>
                      : <button onClick={() => startEditingSpec(u)} className="text-xs font-semibold text-[#22E07A] hover:underline flex items-center gap-1" title="Change type, power, connector or number of guns">
                          <Icon name="edit" className="w-3.5 h-3.5" /> Edit hardware
                        </button>
                  )}
                </div>

                {editing && (
                  <div className="flex flex-wrap items-end gap-2 mb-3 p-3 rounded-lg" style={{ background: "rgba(34,224,122,0.05)" }}>
                    <label className="text-[11px] text-slate-400">Type
                      <input value={editType} onChange={e => setEditType(e.target.value)} placeholder="e.g. DC Ultra-Fast"
                        className="block w-36 mt-1 px-2.5 py-1.5 rounded-lg text-sm text-white outline-none border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.15)" }} />
                    </label>
                    <label className="text-[11px] text-slate-400">Power (kW)
                      <input value={editPower} onChange={e => setEditPower(e.target.value)} type="number" min="1" max="1000"
                        className="block w-24 mt-1 px-2.5 py-1.5 rounded-lg text-sm text-white outline-none border cw-figure" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.15)" }} />
                    </label>
                    <label className="text-[11px] text-slate-400">Connector
                      <select value={editConnector} onChange={e => setEditConnector(e.target.value)}
                        className="block mt-1 px-2.5 py-1.5 rounded-lg text-sm text-white outline-none border" style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.15)" }}>
                        {CONNECTORS.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label className="text-[11px] text-slate-400">Guns
                      <select value={editGuns} onChange={e => setEditGuns(e.target.value)}
                        className="block mt-1 px-2.5 py-1.5 rounded-lg text-sm text-white outline-none border" style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.15)" }}>
                        <option value="1">1 gun</option>
                        <option value="2">2 guns</option>
                      </select>
                    </label>
                    <button onClick={() => saveChargerSpec(u)} disabled={savingSpec || !editType.trim() || !editPower}
                      className="px-3 py-2 rounded-lg text-xs font-semibold text-white" style={{ background: "#22E07A", opacity: savingSpec ? 0.6 : 1 }}>
                      {savingSpec ? "Saving..." : "Save"}
                    </button>
                    <button onClick={() => setEditingChargerId(null)} className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:text-white">Cancel</button>
                    {specMsg && <p className="text-red-400 text-xs w-full">{specMsg}</p>}
                  </div>
                )}

                <div className="space-y-2">
                  {u.ports.map(c => {
                    const cfg        = chargerStatusCfg[c.status] || chargerStatusCfg.Maintenance;
                    const isUpdating = updatingCharger === c.id;
                    return (
                      <div key={c.id} className="flex items-center gap-3 flex-wrap">
                        <div className="min-w-[88px]">
                          <p className="text-sm font-semibold text-white">{c.unit != null && c.gunsInUnit > 1 ? `Gun ${c.gun}` : "Gun"}</p>
                          <p className="text-xs font-semibold" style={{ color: cfg.text }}>{c.status}</p>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          {chargerStatuses.map(st => (
                            <button key={st}
                              onClick={() => !isUpdating && c.status !== st && updateChargerStatus(c.id, st)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all"
                              style={{
                                background:  c.status === st ? chargerStatusCfg[st].bg    : "rgba(255,255,255,0.03)",
                                borderColor: c.status === st ? chargerStatusCfg[st].border : "rgba(255,255,255,0.1)",
                                color:       c.status === st ? chargerStatusCfg[st].text   : "#64748b",
                                cursor:      isUpdating || c.status === st ? "default" : "pointer",
                                opacity:     isUpdating ? 0.5 : 1,
                              }}>
                              {isUpdating && c.status !== st ? "..." : st}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>

      {!model.caps.receivesRevenueShare || !finance ? null : <ManagerStatements station={station} />}

      {/* Rider reviews for the selected station, with reply box (own stations only, enforced server-side) */}
      <ManagerReviews station={station} user={user} />

      {/* Recent Sessions */}
        <GlassCard className="p-6">
          <h3 className="font-bold text-slate-300 mb-4">Recent Sessions</h3>
          {completed.length === 0 ? (
            <div className="text-center py-8"><p className="text-slate-500 text-sm">No completed sessions yet</p></div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {completed.slice(0, 6).map(b => (
                <div key={b._id} className="flex items-center justify-between p-3 rounded-xl border border-white/5"
                  style={{ background: "rgba(16,185,129,0.03)" }}>
                  <div>
                    <p className="text-white text-sm font-semibold">{b.userId?.name || "User"}</p>
                    <p className="text-slate-400 text-xs">{bookingChargerLabel(b)} · {b.date}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-green-400 font-bold text-sm">₹{b.totalCost}</p>
                    <p className="text-slate-500 text-xs">{b.energyKwh} kWh</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

      {/* Revenue share & settlement — what this partner has actually
          earned. Figures come from snapshot fields frozen onto each
          booking at the time it happened, so a later rate change can
          never retroactively alter past earnings. */}
      {finance && settlement?.totals?.sessions > 0 && (
        <GlassCard className="p-6">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
            <h3 className="font-bold text-white">💰 {model.shareLabel === "Chargeway revenue" ? "Your Earnings" : `${model.shareLabel} & settlement`}</h3>
            <select value={settlementCycle} onChange={e => setSettlementCycle(e.target.value)}
              className="rounded-lg px-3 py-1.5 text-white text-xs outline-none border"
              style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
              <option value="Weekly">Last 7 days</option>
              <option value="Monthly">Last month</option>
              <option value="Quarterly">Last 3 months</option>
            </select>
          </div>
          <p className="text-slate-500 text-xs mb-5">
            Based on {settlement.totals.sessions} completed, paid session{settlement.totals.sessions === 1 ? "" : "s"} at your station{settlement.settlements.length === 1 ? "" : "s"}.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
            {[
              { l: "Your earnings",     v: `₹${settlement.totals.partnerPayout.toLocaleString("en-IN")}`, c: "#4ade80" },
              { l: "Gross revenue",   v: `₹${settlement.totals.grossRevenue.toLocaleString("en-IN")}`,  c: "#ffffff" },
              { l: "Chargeway total", v: `₹${settlement.totals.chargewayTotal.toLocaleString("en-IN")}`, c: "#5EEAD4" },
              { l: "Energy sold",     v: `${settlement.totals.energyKwh} kWh`,                          c: "#38bdf8" },
            ].map(s => (
              <div key={s.l} className="rounded-xl p-3 border border-white/10" style={{ background: "rgba(255,255,255,0.03)" }}>
                <p className="text-slate-500 text-[10px] uppercase tracking-wider font-semibold">{s.l}</p>
                <p className="text-lg font-black cw-figure mt-1" style={{ color: s.c }}>{s.v}</p>
              </div>
            ))}
          </div>

          {settlement.settlements.length > 1 && (
            <div className="space-y-2">
              {settlement.settlements.map(r => (
                <div key={r.stationId} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2" style={{ background: "rgba(255,255,255,0.03)" }}>
                  <div className="min-w-0">
                    <p className="text-white text-sm font-medium truncate">{r.stationName}</p>
                    <p className="text-slate-500 text-xs cw-figure">{r.sessions} sessions · {r.energyKwh} kWh</p>
                  </div>
                  <p className="text-emerald-400 font-bold cw-figure flex-shrink-0">₹{r.partnerPayout.toLocaleString("en-IN")}</p>
                </div>
              ))}
            </div>
          )}

          {(() => {
            const row = settlement.settlements.find(r => String(r.stationId) === String(station._id));
            if (!row) return <p className="text-slate-500 text-xs mt-4">No completed, paid sessions at this station in this period yet.</p>;
            const days = settlement.period ? Math.max(1, Math.round((new Date(settlement.period.to) - new Date(settlement.period.from)) / 86400000)) : 30;
            const payback = model.key === "franchise" ? estimatePayback({ investment: Number(paybackInvestment), periodShare: row.partnerPayout, periodDays: days }) : null;
            return (
              <div className="mt-5 space-y-5">
                <Waterfall modelKey={model.key} totals={row} title={`${station.name}: how this settlement is calculated`} />
                {model.key === "franchise" && (
                  <div className="rounded-xl p-4 border border-white/10" style={{ background: "rgba(255,255,255,0.03)" }}>
                    <label htmlFor="payback-inv" className="text-xs font-semibold text-slate-300">Payback estimate (optional)</label>
                    <div className="flex items-center gap-3 mt-2 flex-wrap">
                      <input id="payback-inv" type="number" min="0" value={paybackInvestment} onChange={e => setPaybackInvestment(e.target.value)} placeholder="Your total investment (₹)"
                        className="w-56 px-3 py-2 rounded-lg text-sm text-white outline-none border border-white/15 cw-figure" style={{ background: "rgba(255,255,255,0.05)" }} />
                      {payback && <p className="text-sm text-slate-200">≈ <b className="text-white">{payback.months} months</b> at <span className="cw-figure">₹{payback.monthly.toLocaleString("en-IN")}</span>/month</p>}
                    </div>
                    <p className="text-[11px] text-amber-400/90 mt-2">Estimate only. It assumes this period's actual share repeats every month, which may not happen. It is not a guarantee of income.</p>
                  </div>
                )}
              </div>
            );
          })()}
        </GlassCard>
      )}

      {/* Facilities */}
      {station.facilities?.length > 0 && (
        <GlassCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-300">Station Facilities</h3>
            <button onClick={() => setShowSettings(true)} className="text-xs text-[#22E07A] hover:text-[#7CF2AE]">Edit ✏️</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {station.facilities.map(f => (
              <span key={f} className="px-3 py-1 rounded-full text-xs font-semibold"
                style={{ background: "rgba(34,224,122,0.1)", border: "1px solid rgba(34,224,122,0.2)", color: "#22E07A" }}>
                {f}
              </span>
            ))}
          </div>
        </GlassCard>
      )}

      {/* ── Settings Modal ── */}
      <AnimatePresence>
        {showSettings && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.8)", backdropFilter: "blur(8px)" }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowSettings(false)}>
            <motion.div className="w-full max-w-lg max-h-[90vh] overflow-y-auto"
              initial={{ scale: 0.93, opacity: 0, y: 20 }}
              animate={{ scale: 1,    opacity: 1, y: 0  }}
              exit={{    scale: 0.93, opacity: 0, y: 20 }}
              onClick={e => e.stopPropagation()}>
              <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-xl font-black text-white">Station Settings</h3>
                    <p className="text-slate-500 text-xs mt-0.5">{station.name}</p>
                  </div>
                  <button onClick={() => setShowSettings(false)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 border border-white/10">✕</button>
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-2 block">Station Name</label>
                  <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
                    className="w-full rounded-xl px-4 py-3 text-white outline-none border transition-all"
                    style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(34,224,122,0.3)" }} />
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-2 block">Address</label>
                  <input type="text" value={newAddress} onChange={e => setNewAddress(e.target.value)}
                    className="w-full rounded-xl px-4 py-3 text-white outline-none border transition-all"
                    style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(34,224,122,0.3)" }} />
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-2 block">Location Coordinates</label>
                  <div className="grid grid-cols-2 gap-3">
                    <input type="number" value={newLat} onChange={e => setNewLat(e.target.value)} placeholder="Latitude"
                      className="w-full rounded-xl px-4 py-3 text-white outline-none border"
                      style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(34,224,122,0.3)" }} />
                    <input type="number" value={newLng} onChange={e => setNewLng(e.target.value)} placeholder="Longitude"
                      className="w-full rounded-xl px-4 py-3 text-white outline-none border"
                      style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(34,224,122,0.3)" }} />
                  </div>
                  <p className="text-slate-600 text-xs mt-1.5">💡 Right-click on <a href="https://maps.google.com" target="_blank" rel="noreferrer" className="text-[#22E07A] hover:underline">Google Maps</a> → copy coordinates</p>
                </div>

                <div className="mb-6">
                  <label className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-2 block">Price per kWh (₹)</label>
                  {pricingLocked && <p className="text-xs text-amber-300 mb-2" data-testid="pricing-locked">🔒 Chargeway sets pricing at this station under its {model.label} terms. To change it, contact Chargeway.</p>}
                  <div className="flex items-center gap-3">
                    <div className="relative flex-1">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#22E07A] font-bold">₹</span>
                      <input type="number" min="0.1" step="0.1" value={newPrice} disabled={pricingLocked} onChange={e => setNewPrice(e.target.value)}
                        className="w-full rounded-xl pl-8 pr-4 py-3 text-white outline-none border"
                        style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(34,224,122,0.3)" }} />
                    </div>
                    <span className="text-slate-500 text-sm">per kWh</span>
                  </div>
                </div>

                <div className="mb-6">
                  <label className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-3 block">Facilities ({facilities.length} selected)</label>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {COMMON_FACILITIES.map(f => {
                      const active = facilities.includes(f);
                      return (
                        <button key={f} onClick={() => toggleFacility(f)}
                          className="px-3 py-1.5 rounded-full text-xs font-semibold border transition-all"
                          style={{
                            background:  active ? "rgba(34,224,122,0.15)" : "rgba(255,255,255,0.04)",
                            borderColor: active ? "rgba(34,224,122,0.5)"  : "rgba(255,255,255,0.1)",
                            color:       active ? "#22E07A"               : "#64748b",
                          }}>
                          {active ? "✓ " : "+ "}{f}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input value={newFacility} onChange={e => setNewFacility(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && addCustomFacility()}
                      placeholder="Add custom facility..."
                      className="flex-1 rounded-xl px-4 py-2.5 text-white text-sm outline-none border"
                      style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
                    <button onClick={addCustomFacility}
                      className="px-4 py-2.5 rounded-xl text-sm font-semibold"
                      style={{ background: "rgba(34,224,122,0.15)", border: "1px solid rgba(34,224,122,0.3)", color: "#22E07A" }}>Add</button>
                  </div>
                  {facilities.filter(f => !COMMON_FACILITIES.includes(f)).length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {facilities.filter(f => !COMMON_FACILITIES.includes(f)).map(f => (
                        <span key={f} className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
                          style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)", color: "#c084fc" }}>
                          {f}
                          <button onClick={() => setFacilities(prev => prev.filter(x => x !== f))}
                            className="text-teal-400 hover:text-red-400 font-bold">×</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* ── Peak / Off-Peak Hours ── */}
                <div className="mb-4 p-4 rounded-xl border border-white/10" style={{ background: "rgba(255,255,255,0.02)" }}>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-white font-semibold text-sm">Time-of-Use Pricing</p>
                      <p className="text-slate-500 text-xs mt-0.5">Set your busy hours here — the rate multiplier and platform fee are set platform-wide by ChargeWay admin, so pricing stays consistent across every station.</p>
                    </div>
                    <button disabled={pricingLocked} aria-label="Toggle time-of-use pricing" onClick={() => setPeakPricing(p => ({ ...p, enabled: !p.enabled }))}
                      className="relative w-10 h-6 rounded-full flex-shrink-0 transition-all"
                      style={{ background: peakPricing?.enabled ? "#22E07A" : "rgba(255,255,255,0.15)" }}>
                      <span className="absolute top-1 w-4 h-4 rounded-full bg-white transition-all" style={{ left: peakPricing?.enabled ? 20 : 4 }} />
                    </button>
                  </div>

                  {peakPricing?.enabled && (
                    <div className="space-y-3 pt-2 border-t border-white/5">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-xs text-slate-500 mb-1">Morning peak</p>
                          <div className="flex items-center gap-1.5">
                            <input type="number" min="0" max="23" value={peakPricing.morningStart}
                              onChange={e => setPeakPricing(p => ({ ...p, morningStart: parseInt(e.target.value) || 0 }))}
                              className="w-14 rounded-lg px-2 py-1.5 text-white text-xs cw-figure text-center border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
                            <span className="text-slate-500 text-xs">–</span>
                            <input type="number" min="0" max="23" value={peakPricing.morningEnd}
                              onChange={e => setPeakPricing(p => ({ ...p, morningEnd: parseInt(e.target.value) || 0 }))}
                              className="w-14 rounded-lg px-2 py-1.5 text-white text-xs cw-figure text-center border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
                            <span className="text-slate-600 text-xs">hr (24h)</span>
                          </div>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500 mb-1">Evening peak</p>
                          <div className="flex items-center gap-1.5">
                            <input type="number" min="0" max="23" value={peakPricing.eveningStart}
                              onChange={e => setPeakPricing(p => ({ ...p, eveningStart: parseInt(e.target.value) || 0 }))}
                              className="w-14 rounded-lg px-2 py-1.5 text-white text-xs cw-figure text-center border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
                            <span className="text-slate-500 text-xs">–</span>
                            <input type="number" min="0" max="23" value={peakPricing.eveningEnd}
                              onChange={e => setPeakPricing(p => ({ ...p, eveningEnd: parseInt(e.target.value) || 0 }))}
                              className="w-14 rounded-lg px-2 py-1.5 text-white text-xs cw-figure text-center border" style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
                            <span className="text-slate-600 text-xs">hr (24h)</span>
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 pt-1">
                        Rate and platform fee during these windows are set by admin under Platform Pricing — a station manager can't change the amount, only the hours.
                      </p>
                    </div>
                  )}
                </div>

                {settingsMsg && (
                  <div className="mb-4 p-3 rounded-xl text-sm text-center"
                    style={{ background: settingsMsg.startsWith('✅') ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)",
                             color:      settingsMsg.startsWith('✅') ? "#10b981"               : "#f87171",
                             border:    `1px solid ${settingsMsg.startsWith('✅') ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)"}` }}>
                    {settingsMsg}
                  </div>
                )}

                <div className="flex gap-3">
                  <Btn onClick={saveSettings} loading={savingSettings} className="flex-1">Save Settings</Btn>
                  <Btn variant="ghost" onClick={() => setShowSettings(false)} className="flex-1">Cancel</Btn>
                </div>
              </GlassCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ManagerDashboard;
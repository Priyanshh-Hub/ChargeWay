import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { api, serverImg } from '../../api/api';
import { GlassCard, Alert, Btn } from '../ui/index';
import Icon from '../ui/Icon';
import BookingModal from './BookingModal';
import { StarRating, ReviewCard, navigateToStation } from './ReviewParts';

import { modelOf, customerLabelFor } from '../../config/businessModels';
import { canCharge, classOf, isHeavyBay } from '../../config/vehicleClasses';
import { bookingChargerLabel, portLabel, groupUnits, countAvailable, countUnits } from '../../utils/chargers';
// Photo gallery — a large hero image with a thumbnail strip for the rest.
const StationGallery = ({ images, name }) => {
  const [active, setActive] = useState(0);
  return (
    <div>
      <img src={serverImg(images[active])} alt={`${name} — photo ${active + 1}`}
        className="w-full h-64 object-cover rounded-2xl"
        onError={e => { e.target.style.display = "none"; }} />
      {images.length > 1 && (
        <div className="flex gap-2 mt-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button key={i} onClick={() => setActive(i)}
              className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all"
              style={{ borderColor: i === active ? "#22E07A" : "transparent", opacity: i === active ? 1 : 0.6 }}>
              <img src={serverImg(img)} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// Popular Times — real histogram computed server-side from completed
// bookings at this station (see GET /stations/:id/popular-times).
const PopularTimes = ({ data }) => {
  if (!data || data.sampleSize === 0) return null;
  return (
    <GlassCard className="p-5">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Popular Times</p>
        <p className="text-xs text-slate-600 cw-figure">{data.sampleSize} sessions</p>
      </div>
      <div className="flex items-end gap-2 h-24">
        {data.buckets.map(b => (
          <div key={b.label} className="flex-1 flex flex-col items-center justify-end gap-1.5 group">
            <div className="w-full rounded-t-md transition-all"
              style={{ height: `${Math.max(4, b.pct)}%`, background: b.pct > 60 ? "#22E07A" : "rgba(34,224,122,0.35)" }}
              title={`${b.label}: ${b.count} sessions`} />
          </div>
        ))}
      </div>
      <div className="flex gap-2 mt-2">
        {data.buckets.map(b => (
          <p key={b.label} className="flex-1 text-center text-[10px] text-slate-500 leading-tight">{b.label.split(" ")[0]}</p>
        ))}
      </div>
    </GlassCard>
  );
};


const StationLayout = ({ stationId, onBack, user, onConfirmBooking, activeBooking }) => {
  const navigate = useNavigate();
  const [station,           setStation]          = useState(null);
  const [selectedCharger,   setSelectedCharger]  = useState(null);
  const [loading,           setLoading]          = useState(true);
  const [reviews,           setReviews]          = useState([]);
  const [avgRating,         setAvgRating]        = useState(0);
  const [totalReviews,      setTotalReviews]     = useState(0);
  const [myRating,          setMyRating]         = useState(0);
  const [myComment,         setMyComment]        = useState("");
  const [submitting,        setSubmitting]       = useState(false);
  const [reviewError,       setReviewError]      = useState("");
  const [reviewSuccess,     setReviewSuccess]    = useState("");
  const [myReview,          setMyReview]         = useState(null);
  const [hasCompletedVisit, setHasCompletedVisit]= useState(false);

  const loadReviews = async (id) => {
    const res = await api.get(`/reviews/${id}`);
    if (res.ok) {
      setReviews(res.data.reviews);
      setAvgRating(res.data.averageRating);
      setTotalReviews(res.data.totalReviews);
      const mine = res.data.reviews.find(r =>
        r.userId?._id === user?._id || r.userId === user?._id
      );
      setMyReview(null);
      setMyRating(0);
      setMyComment("");
      if (mine) {
        setMyReview(mine);
        setMyRating(mine.rating);
        setMyComment(mine.comment || "");
      }
    }
  };

  const [popularTimes, setPopularTimes] = useState(null);

  useEffect(() => {
    setStation(null);
    setReviews([]);
    setAvgRating(0);
    setTotalReviews(0);
    setMyRating(0);
    setMyComment("");
    setMyReview(null);
    setReviewError("");
    setReviewSuccess("");
    setHasCompletedVisit(false);
    setPopularTimes(null);
    // The route can re-render this component once with no :stationId while it
    // is navigating away (e.g. to /dashboard after booking). Never fire API
    // calls with `undefined` in the URL.
    if (!stationId) return;
    setLoading(true);

    (async () => {
      const [stRes, bkRes, ptRes] = await Promise.all([
        api.get(`/stations/${stationId}`),
        api.get("/bookings"),
        api.get(`/stations/${stationId}/popular-times`),
      ]);
      if (stRes.ok) setStation(stRes.data.station);
      if (ptRes.ok) setPopularTimes(ptRes.data);
      if (bkRes.ok) {
        const completed = bkRes.data.bookings.filter(b =>
          b.status === "Completed" &&
          (b.stationId === stationId || b.stationId?._id === stationId)
        );
        setHasCompletedVisit(completed.length > 0);
      }
      await loadReviews(stationId);
      setLoading(false);
    })();
  }, [stationId]);

  // Fault reporting — feeds this station's Reliability Score.
  const [faultOpen, setFaultOpen] = useState(false);
  const [faultCategory, setFaultCategory] = useState("Not charging");
  const [faultChargerId, setFaultChargerId] = useState("");
  const [faultDesc, setFaultDesc] = useState("");
  const [faultSending, setFaultSending] = useState(false);
  const [faultMsg, setFaultMsg] = useState("");

  // Waitlist — see models/Waitlist.js for why this is notification-based
  // rather than an exclusive hold.
  const [waitlistStatus, setWaitlistStatus] = useState(null); // { _id, position } | null
  const [waitlistBusy, setWaitlistBusy] = useState(false);

  useEffect(() => {
    // This effect runs on the very first render too, before `station`
    // has loaded from the API (it's null/undefined until then) — the
    // dependency array below evaluates on every render regardless of
    // this guard, so it must never dereference station directly there.
    // Missing this guard was crashing the ENTIRE station page on every
    // single visit, not just the booking step.
    if (!station || user?.role !== "User") return;
    api.get("/waitlist/mine").then(res => {
      if (res.ok) {
        const mine = res.data.entries.find(e => (e.stationId?._id || e.stationId) === station._id);
        setWaitlistStatus(mine || null);
      }
    });
  }, [station?._id, user?.role]);

  const joinWaitlist = async () => {
    setWaitlistBusy(true);
    const res = await api.post("/waitlist", { stationId: station._id });
    if (res.ok) {
      setWaitlistStatus({ _id: res.data.entry._id, position: res.data.position });
      toast.success(res.data.message || "Joined the waitlist.");
    } else {
      toast.error(res.error || "Couldn't join the waitlist.");
    }
    setWaitlistBusy(false);
  };

  const leaveWaitlist = async () => {
    setWaitlistBusy(true);
    const res = await api.delete(`/waitlist/${waitlistStatus._id}`);
    if (res.ok) { setWaitlistStatus(null); toast.success("Left the waitlist."); }
    else toast.error(res.error || "Couldn't leave the waitlist.");
    setWaitlistBusy(false);
  };

  const submitFault = async () => {
    setFaultSending(true); setFaultMsg("");
    const res = await api.post("/faults", {
      stationId: station._id,
      chargerId: faultChargerId ? Number(faultChargerId) : null,
      category: faultCategory,
      description: faultDesc.trim(),
    });
    if (res.ok) {
      toast.success("Reported — thanks for flagging it.");
      setFaultOpen(false);
      setFaultDesc(""); setFaultChargerId(""); setFaultCategory("Not charging");
    } else {
      setFaultMsg(res.error || "Couldn't submit the report. Please try again.");
    }
    setFaultSending(false);
  };

  const submitReview = async () => {
    if (!myRating) return;
    setSubmitting(true); setReviewError(""); setReviewSuccess("");
    const res = await api.post(`/reviews/${stationId}`, { rating: myRating, comment: myComment });
    if (res.ok) { setReviewSuccess("Review submitted successfully!"); await loadReviews(stationId); }
    else setReviewError(res.error || "Failed to submit review");
    setSubmitting(false);
  };

  const deleteReview = async () => {
    const res = await api.delete(`/reviews/${stationId}`);
    if (res.ok) {
      setMyReview(null); setMyRating(0); setMyComment(""); setReviewSuccess("");
      await loadReviews(stationId);
    }
  };

  if (loading) return (
    <div className="space-y-6">
      <div className="h-5 w-32 rounded animate-pulse bg-white/5" />
      <div className="h-8 w-72 rounded-lg animate-pulse bg-white/5" />
      <div className="h-48 rounded-2xl animate-pulse bg-white/5" />
      <div className="h-40 rounded-2xl animate-pulse bg-white/5" />
    </div>
  );
  if (!station) return <div className="text-slate-400 text-center py-12">Station not found.</div>;

  const isOffline = station.status === "Offline";
  const statusCfg = {
    Available:   { bg: "rgba(16,185,129,0.1)",  border: "rgba(16,185,129,0.5)",  text: "#10b981" },
    Reserved:    { bg: "rgba(34,224,122,0.1)",   border: "rgba(34,224,122,0.45)", text: "#22E07A" },
    Charging:    { bg: "rgba(59,130,246,0.1)",   border: "rgba(59,130,246,0.4)",  text: "#2DD4BF" },
    Maintenance: { bg: "rgba(245,158,11,0.1)",   border: "rgba(245,158,11,0.4)",  text: "#fbbf24" },
  };
  const avail = countAvailable(station.chargers);

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="text-[#22E07A] text-sm hover:text-[#7CF2AE]">← Back to Stations</button>

      {/* Station Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-card text-white">{station.name}</h2>
            <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${isOffline ? "text-red-400 bg-red-400/15" : "text-green-400 bg-green-400/15"}`}>
              {isOffline ? "🔴 Offline" : "🟢 Online"}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full font-semibold"
              style={{ color: modelOf(station).color, background: `${modelOf(station).color}26` }}
              title={`Operated by ${modelOf(station).relationship.operator}`}>
              {customerLabelFor(station)}
            </span>
          </div>
          <p className="text-slate-400 text-sm mt-1">{station.address} · {avail} of {station.chargers?.length || 0} guns free · {countUnits(station.chargers)} charger{countUnits(station.chargers) === 1 ? "" : "s"}</p>
          {totalReviews > 0 && (
            <div className="flex items-center gap-2 mt-1">
              <span className="text-yellow-400 font-bold">★ {avgRating}</span>
              <span className="text-slate-500 text-xs">({totalReviews} review{totalReviews !== 1 ? "s" : ""})</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <p className="text-xl font-black text-[#22E07A]">₹{station.price_per_kwh}<span className="text-sm font-normal text-slate-400">/kWh</span></p>
          {/* Navigate Button */}
          <button
            onClick={() => navigateToStation(station)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all"
            style={{ background: "linear-gradient(135deg,#12B5CB,#22E07A)", color: "#fff", boxShadow: "0 0 16px rgba(18,181,203,0.35)", border: "none", cursor: "pointer" }}>
            🗺️ Navigate
          </button>
        </div>
      </div>

      {(() => {
        const gallery = station.images?.length > 0 ? station.images : (station.image ? [station.image] : []);
        if (gallery.length === 0) return null;
        return <StationGallery images={gallery} name={station.name} />;
      })()}

      {/* Active Booking Banner — shows Navigate prominently */}
      {activeBooking && (activeBooking.stationId === stationId || activeBooking.stationId?._id === stationId) && (
        <div className="p-5 rounded-2xl border border-[#22E07A]/30 flex items-center justify-between flex-wrap gap-4"
          style={{ background: "linear-gradient(135deg,rgba(18,181,203,0.12),rgba(34,224,122,0.08))" }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
              style={{ background: "rgba(34,224,122,0.15)", border: "1px solid rgba(34,224,122,0.3)" }}>⚡</div>
            <div>
              <p className="text-[#22E07A] font-bold">Active Booking at this Station!</p>
              <p className="text-slate-400 text-sm">{bookingChargerLabel(activeBooking)} · {activeBooking.timeSlot}</p>
            </div>
          </div>
          <button
            onClick={() => navigateToStation(station)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
            style={{ background: "linear-gradient(135deg,#12B5CB,#22E07A)", color: "#fff", boxShadow: "0 0 20px rgba(18,181,203,0.4)", border: "none", cursor: "pointer" }}>
            🗺️ Get Directions
          </button>
        </div>
      )}

      {isOffline && (
        <div className="p-4 rounded-2xl border border-red-400/30 flex items-center gap-3" style={{ background: "rgba(239,68,68,0.08)" }}>
          <span className="text-2xl">⚠️</span>
          <div>
            <p className="text-red-400 font-bold">Station is Currently Offline</p>
            <p className="text-slate-400 text-sm">Not accepting bookings right now.</p>
          </div>
        </div>
      )}

      {/* Facilities + Popular Times */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {station.facilities?.length > 0 && (
          <GlassCard className="p-5">
            <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-3">Facilities & Amenities</p>
            <div className="flex flex-wrap gap-2">
              {station.facilities.map(f => (
                <span key={f} className="px-3 py-1 rounded-full text-xs font-semibold"
                  style={{ background: "rgba(34,224,122,0.08)", border: "1px solid rgba(34,224,122,0.2)", color: "#22E07A" }}>
                  {f}
                </span>
              ))}
            </div>
          </GlassCard>
        )}
        <PopularTimes data={popularTimes} />
      </div>

      {/* Map + Navigate */}
      {(station.lat && station.lng) && (
        <GlassCard className="p-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
            <p className="text-sm font-semibold text-slate-300">📍 Station Location</p>
            <button onClick={() => navigateToStation(station)}
              className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg transition-all"
              style={{ background: "rgba(34,224,122,0.1)", border: "1px solid rgba(34,224,122,0.3)", color: "#22E07A", cursor: "pointer" }}>
              🗺️ Open in Google Maps
            </button>
          </div>
          <iframe
            title="Station Location"
            width="100%" height="220"
            style={{ border: 0, display: "block" }}
            loading="lazy"
            src={`https://www.google.com/maps?q=${station.lat},${station.lng}&z=15&output=embed`}
          />
        </GlassCard>
      )}

      {/* Charger Bay */}
      <GlassCard className="p-8">
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-slate-300">Charger Bay</h3>
          <div className="flex gap-4 text-xs">
            {Object.entries(statusCfg).map(([s, c]) => (
              <span key={s} className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full inline-block" style={{ background: c.text }} />
                <span className="text-slate-400">{s}</span>
              </span>
            ))}
          </div>
        </div>
        {/* One card per PHYSICAL charger; each gun on it is booked separately. */}
        <div className="flex flex-wrap gap-4 justify-center">
          {groupUnits(station.chargers).map(unit => (
            <div key={unit.unit} className="rounded-2xl p-3 border border-white/10" style={{ background: "rgba(255,255,255,0.03)", minWidth: unit.ports.length > 1 ? 232 : 116 }}>
              <div className="text-center mb-2.5">
                <p className="font-black text-white text-sm">Charger {unit.unit}</p>
                <p className="text-[11px] text-slate-400">{unit.power}kW · {unit.type}{unit.connectorType ? ` · ${unit.connectorType}` : ""}</p>
                {unit.ports.some(isHeavyBay) && <p className="text-[10px] text-amber-300 mt-0.5">🚌 Bus / truck bay</p>}
              </div>
              <div className="flex gap-2.5 justify-center">
                {unit.ports.map(charger => {
                  const cfg     = statusCfg[charger.status] || statusCfg.Maintenance;
                  const fit     = canCharge(charger, classOf(user?.car));       // cars can't take heavy bays and vice-versa
                  const canBook = charger.status === "Available" && !activeBooking && !isOffline && fit.ok;
                  // Which gun frees up, and roughly when — from this station's own
                  // real average session length (estimated, basis shown on hover).
                  const forecast = station.chargerForecasts?.find(f => f.chargerId === charger.id);
                  const gunName = charger.unit != null && charger.gunsInUnit > 1 ? `Gun ${charger.gun}` : "Gun";
                  return (
                    <motion.button type="button" key={charger.id} whileHover={canBook ? { scale: 1.05 } : {}}
                      disabled={!canBook} onClick={() => canBook && setSelectedCharger(charger)}
                      aria-label={`${portLabel(charger)}, ${isOffline ? "offline" : charger.status}${canBook ? ", tap to book" : ""}`}
                      title={!fit.ok ? fit.reason : undefined}
                      className="w-24 h-32 rounded-xl flex flex-col items-center justify-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22E07A]"
                      style={{ background: isOffline ? "rgba(255,255,255,0.02)" : cfg.bg, border: `2px solid ${isOffline ? "rgba(255,255,255,0.06)" : cfg.border}`, cursor: canBook ? "pointer" : "not-allowed", opacity: isOffline ? 0.5 : 1 }}>
                      <Icon name="bolt" className="w-5 h-5" style={{ color: isOffline ? "#475569" : cfg.text }} />
                      <p className="font-black text-white text-base">{gunName}</p>
                      <p className="text-xs font-semibold" style={{ color: isOffline ? "#475569" : cfg.text }}>{isOffline ? "Offline" : charger.status}</p>
                      {charger.status === "Charging" && forecast?.freeInMinutes != null && (
                        <p className="text-[10px] text-amber-400 text-center px-1" title={`Estimated from ${forecast.basis || "typical session length"}`}>~{forecast.freeInMinutes}m free (est.)</p>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Waitlist — only meaningful when every charger is genuinely
          occupied. Notifies you the moment one opens up; doesn't hold it
          for you exclusively, so it's still first-come-first-served once
          you get that notification. See models/Waitlist.js. */}
      {user?.role === "User" && !isOffline && station.chargers?.length > 0 &&
       station.chargers.every(c => c.status !== "Available") && (
        <GlassCard className="p-6 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h3 className="font-bold text-white text-sm">⏳ Every charger's occupied right now</h3>
            <p className="text-slate-400 text-xs mt-1">
              {waitlistStatus ? `You're on the waitlist — position #${waitlistStatus.position || "—"}.` : "Join the waitlist and we'll notify you the instant one opens up."}
            </p>
          </div>
          {waitlistStatus ? (
            <Btn variant="outline" onClick={leaveWaitlist} loading={waitlistBusy} className="text-sm">Leave Waitlist</Btn>
          ) : (
            <Btn onClick={joinWaitlist} loading={waitlistBusy} className="text-sm">Join Waitlist</Btn>
          )}
        </GlassCard>
      )}

      {activeBooking && !isOffline && !(activeBooking.stationId === stationId || activeBooking.stationId?._id === stationId) && (
        <Alert type="info" message="You already have an active booking at another station. Cancel it to book here." />
      )}

      {/* Report a problem — the human signal that feeds this station's
          Reliability Score alongside automatic session-success data. */}
      {user?.role === "User" && (
        <GlassCard className="p-6">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h3 className="font-bold text-white text-lg">🛠 Something wrong here?</h3>
              <p className="text-slate-400 text-xs mt-1">
                Reporting a problem alerts this station's manager and factors into its public reliability score.
              </p>
            </div>
            <Btn variant="outline" onClick={() => { setFaultOpen(o => !o); setFaultMsg(""); }} className="text-sm">
              {faultOpen ? "Cancel" : "Report a Problem"}
            </Btn>
          </div>

          {faultOpen && (
            <div className="mt-5 pt-5 border-t border-white/10 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">What's the issue?</label>
                <select value={faultCategory} onChange={e => setFaultCategory(e.target.value)}
                  className="w-full rounded-xl px-4 py-2.5 text-white text-sm outline-none border"
                  style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
                  {["Not charging", "Damaged connector", "Wrong status shown", "Payment issue", "Other"].map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Which charger? (optional)</label>
                <select value={faultChargerId} onChange={e => setFaultChargerId(e.target.value)}
                  className="w-full rounded-xl px-4 py-2.5 text-white text-sm outline-none border"
                  style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
                  <option value="">Whole station / not sure</option>
                  {station.chargers?.map(c => (
                    <option key={c.id} value={c.id}>#{c.id} · {c.type} · {c.power}kW</option>
                  ))}
                </select>
              </div>
              <textarea rows={3} value={faultDesc} onChange={e => setFaultDesc(e.target.value)}
                placeholder="Anything else the manager should know?"
                className="w-full rounded-xl px-4 py-2.5 text-white text-sm outline-none border resize-none"
                style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              {faultMsg && <p className="text-xs" style={{ color: faultMsg.startsWith("✓") ? "#4ade80" : "#f87171" }}>{faultMsg}</p>}
              <Btn onClick={submitFault} loading={faultSending} className="w-full sm:w-auto px-6">Submit Report</Btn>
            </div>
          )}
        </GlassCard>
      )}

      {/* Reviews Section */}
      {user?.role === "User" && (
        <GlassCard className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-bold text-white text-lg">⭐ Reviews & Ratings</h3>
            {totalReviews > 0 && (
              <div className="text-center">
                <p className="text-3xl font-black text-yellow-400">{avgRating}</p>
                <StarRating value={Math.round(avgRating)} readonly />
                <p className="text-slate-500 text-xs mt-1">{totalReviews} reviews</p>
              </div>
            )}
          </div>

          {hasCompletedVisit ? (
            <div className="p-5 rounded-2xl border border-white/10 mb-6" style={{ background: "rgba(34,224,122,0.03)" }}>
              <p className="text-sm font-semibold text-slate-300 mb-3">
                {myReview ? "✏️ Update Your Review" : "✍️ Write a Review"}
              </p>
              <StarRating value={myRating} onChange={setMyRating} />
              <textarea value={myComment} onChange={e => setMyComment(e.target.value)}
                placeholder="Share your experience... (optional)"
                rows={3} maxLength={500}
                className="w-full mt-3 rounded-xl px-4 py-3 text-white text-sm outline-none border resize-none"
                style={{ background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.1)" }} />
              <p className="text-slate-600 text-xs text-right mt-1">{myComment.length}/500</p>
              {reviewError   && <p className="text-red-400   text-xs mt-2">❌ {reviewError}</p>}
              {reviewSuccess && <p className="text-green-400 text-xs mt-2">✓ {reviewSuccess}</p>}
              <div className="flex gap-2 mt-3">
                <Btn onClick={submitReview} disabled={!myRating} loading={submitting} className="flex-1">
                  {myReview ? "Update Review" : "Submit Review"}
                </Btn>
                {myReview && <Btn variant="danger" onClick={deleteReview} className="px-4">Delete</Btn>}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl mb-6 text-center" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <p className="text-slate-400 text-sm">📋 Complete a charging session here to leave a review</p>
            </div>
          )}

          {reviews.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-3xl mb-2">⭐</p>
              <p className="text-slate-400 text-sm">No reviews yet. Be the first!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map(r => (
                <ReviewCard key={r._id} review={r} station={station} user={user}
                  onReplied={updated => setReviews(prev => prev.map(rv => rv._id === updated._id ? updated : rv))} />
              ))}
            </div>
          )}
        </GlassCard>
      )}

      <AnimatePresence>
        {selectedCharger && (
          <BookingModal station={station} charger={selectedCharger} car={user?.car} user={user}
            onClose={() => setSelectedCharger(null)}
            onConfirmBooking={onConfirmBooking}
            onDone={(confirmedBooking, paymentIssue) => {
              setSelectedCharger(null);
              if (paymentIssue) {
                toast((t) => (
                  <div>
                    <p className="font-semibold">Slot held at {station.name} ⏳</p>
                    <p className="text-xs mt-1 opacity-90">Complete payment from My Bookings within 15 minutes, or it releases automatically.</p>
                  </div>
                ), { duration: 7000, icon: "⚠️" });
              }
              // Confirmed bookings: the PIN + quote banner is queued by BookingModal
              // and shown on the Dashboard for 30 seconds.
              navigate("/dashboard");
            }} />
        )}
      </AnimatePresence>
    </div>
  );
};

export default StationLayout;
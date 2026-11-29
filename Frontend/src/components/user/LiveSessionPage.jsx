import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { enqueueCompleteBanner } from '../../utils/dashboardBanner';
import { api } from '../../api/api';
import { GlassCard, Btn, EmptyState, CardSkeleton, Modal } from '../ui/index';
import VehicleVisual from '../vehicle/VehicleVisual';

import { bookingChargerLabel } from '../../utils/chargers';
const LiveSessionPage = ({ user, onCancelBooking, setActiveView }) => {
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);

  const lastActive = useRef(null);

  // Poll the server. When the session we were watching stops being "Upcoming"
  // find out WHY and take the rider somewhere sensible instead of leaving them
  // on an empty page:
  //   Completed          -> Dashboard, with the thank-you banner
  //   Cancelled / NoShow -> My Bookings, with an explanation
  const loadBooking = async () => {
    const res = await api.get("/bookings");
    if (!res.ok) return;
    const list = res.data.bookings || [];
    const active = list.find(b => b.status === "Upcoming") || null;
    const prev = lastActive.current;
    if (prev && !active) {
      const final = list.find(b => b._id === prev._id);
      if (final?.status === "Completed") {
        enqueueCompleteBanner({ bookingId: final._id, stationName: final.stationName });
        setActiveView("main");
        return;
      }
      if (final && ["Cancelled", "NoShow"].includes(final.status)) {
        toast(final.status === "NoShow" ? "That reservation ended as a no-show." : "That booking was cancelled.", { icon: "ℹ️" });
        setActiveView("bookings");
        return;
      }
    }
    lastActive.current = active;
    setBooking(active);
  };

  useEffect(() => {
    loadBooking();
    setLoading(false);
    const id = setInterval(loadBooking, 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // The timer must start from the moment charging actually started
    // (chargingStartedAt, set by a manager verifying the rider's PIN at
    // the station), never from booking.createdAt. Before this fix, the
    // clock started counting the instant you booked — so opening this
    // page showed a session already "in progress" for however long ago
    // you booked, even if you hadn't arrived, checked in, or plugged in
    // at all yet.
    if (!booking?.checkedIn || !booking.chargingStartedAt) { setElapsed(0); return; }
    const start = new Date(booking.chargingStartedAt).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [booking]);

  const fmt = (secs) => {
    const h = String(Math.floor(secs / 3600)).padStart(2, "0");
    const m = String(Math.floor((secs % 3600) / 60)).padStart(2, "0");
    const s = String(secs % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  };

  // Progress through the booked session (0–1) — drives the live energy
  // and cost numbers below so they grow with elapsed time instead of
  // showing the final booked totals from second one. This is a fair
  // simulation of what the CHARGER is delivering (a roughly constant
  // kWh/min rate) — it is NOT reading anything from the vehicle itself.
  // There used to be a third number here, "Battery: X%", interpolated
  // between the currentBattery/targetBattery the rider typed in at
  // booking time. That's a different claim entirely — it implies reading
  // the car's own state of charge, which ChargeWay has no way to do.
  // Removed rather than relabeled, per repeated direction: no number that
  // looks like a live vehicle reading anywhere in this app.
  const durationSecs = Math.max(1, (booking?.duration || 0) * 60);
  const progress = booking ? Math.min(1, elapsed / durationSecs) : 0;
  const liveEnergy = booking ? (booking.energyKwh * progress) : 0;
  const liveCost   = booking ? (booking.totalCost * progress) : 0;
  const isComplete = progress >= 1;
  // At 100% the server finishes the session itself; nudge the app to pick that up right away.
  useEffect(() => {
    if (!isComplete || !booking?._id) return;
    const t = setTimeout(() => { loadBooking(); window.dispatchEvent(new Event("cw-bookings-changed")); }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isComplete, booking?._id]);

  // Ending a RUNNING session is not a cancellation: the rider is billed only
  // for the energy delivered so far (same rule as the live numbers above) and
  // anything paid beyond that is refunded. No fee for stopping early.
  const handleEnd = async () => {
    setEnding(true);
    const res = await api.put(`/bookings/${booking._id}/end-session`, {});
    setEnding(false);
    setConfirmEnd(false);
    if (!res.ok) { toast.error(res.error || "Couldn't end the session. Please try again."); loadBooking(); return; }
    const d = res.data;
    lastActive.current = null;
    setBooking(null);
    enqueueCompleteBanner({ bookingId: d.booking._id, stationName: d.booking.stationName });
    toast.success(d.endedEarly
      ? `Session ended. Billed ${d.billedKwh} kWh · ₹${d.billedTotal}${d.refunded ? ` — ₹${d.refunded} refunded` : ""}.`
      : "Session complete. Thank you!", { duration: 6000 });
    setActiveView("main");
  };

  if (loading) return <CardSkeleton />;

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-page text-white mb-6">Live Sessions</h1>

      {!booking ? (
        <EmptyState icon="battery" title="No active charging session"
          subtitle="When you start a charging session, you'll be able to track it live here — energy delivered, time elapsed, and running cost."
          action={<Btn onClick={() => setActiveView("findstations")}>Find a Charger →</Btn>} />
      ) : !booking.checkedIn ? (
        <GlassCard className="p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-4" style={{ background: "rgba(34,224,122,0.08)" }}>
            <span className="text-2xl">🔑</span>
          </div>
          <h2 className="text-card text-white mb-1">You're booked — not checked in yet</h2>
          <p className="text-slate-400 text-sm max-w-sm mx-auto mb-5">
            Charging hasn't started. Show this code to station staff (or read it out) when you arrive
            at <span className="text-white font-semibold">{booking.stationName}</span>, {bookingChargerLabel(booking)},
            for your {booking.timeSlot} slot.
          </p>
          <div className="inline-flex items-center gap-3 px-6 py-4 rounded-2xl mb-2" style={{ background: "rgba(34,224,122,0.1)", border: "1px solid rgba(34,224,122,0.25)" }}>
            <span className="text-4xl font-black text-[#22E07A] tracking-widest cw-figure">{booking.checkInOtp}</span>
          </div>
          <p className="text-slate-500 text-xs mt-3">
            Show this code as soon as you arrive — charging only starts once staff verify it.
          </p>
        </GlassCard>
      ) : (
        <GlassCard className="p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-card text-white">{booking.stationName || booking.stationId?.name}</h2>
              <p className="text-slate-500 text-sm mt-0.5">{bookingChargerLabel(booking)} · {booking.vehicleNumber}</p>
            </div>
            <span className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full"
              style={{ color: isComplete ? "#22E07A" : "#4ade80", background: isComplete ? "rgba(34,224,122,0.1)" : "rgba(34,197,94,0.1)" }}>
              <span className={`w-1.5 h-1.5 rounded-full ${isComplete ? "bg-[#22E07A]" : "bg-green-400 animate-pulse"}`} />
              {isComplete ? "READY TO END" : "ACTIVE"}
            </span>
          </div>

          {/* Charging progress */}
          <div className="mb-6">
            <div className="flex justify-between text-xs text-slate-500 mb-1.5">
              <span>Session progress</span>
              <span className="cw-figure">{Math.round(progress * 100)}%</span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
              <div className="h-full rounded-full transition-all duration-1000"
                style={{ width: `${progress * 100}%`, background: isComplete ? "linear-gradient(90deg,#10b981,#06b6d4)" : "linear-gradient(90deg,#22E07A,#12B5CB)" }} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="h-48 rounded-2xl overflow-hidden" style={{ background: "rgba(34,224,122,0.04)" }}>
              <VehicleVisual color={user?.car?.color} connectorType={user?.car?.connectorType} size="lg" charging={!isComplete} />
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-slate-500 text-xs mb-1">Charging Time</p>
                <p className="text-3xl font-black text-white cw-figure">{fmt(elapsed)}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-slate-500 text-xs mb-1">Energy Delivered</p>
                  <p className="text-xl font-bold text-[#22E07A] cw-figure">{liveEnergy.toFixed(1)} kWh</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs mb-1">Running Cost</p>
                  <p className="text-xl font-bold text-white cw-figure">₹{liveCost.toFixed(0)}</p>
                </div>
              </div>
            </div>
          </div>

          <Btn variant={isComplete ? "success" : "danger"} onClick={() => setConfirmEnd(true)} className="w-full mt-8">
            {isComplete ? "Complete & End Session" : "End Session"}
          </Btn>
        </GlassCard>
      )}

      <Modal open={confirmEnd} onClose={() => setConfirmEnd(false)} title="End this session?">
        <p className="text-sm text-slate-300 mb-2">This stops your charging session and frees the charger for other drivers.</p>
        <p className="text-sm text-slate-400 mb-5" data-testid="end-bill">
          You'll pay only for what was delivered so far: about <b className="text-white">{liveEnergy.toFixed(1)} kWh · ₹{liveCost.toFixed(0)}</b>
          {liveCost < (booking?.totalCost || 0) ? " (of ₹" + booking.totalCost + " booked). Anything paid beyond that is refunded." : "."} There's no fee for stopping early.
        </p>
        <div className="flex gap-3">
          <Btn variant="ghost" onClick={() => setConfirmEnd(false)} className="flex-1">Keep Charging</Btn>
          <Btn variant="danger" onClick={handleEnd} loading={ending} className="flex-1">End & Pay for What I Used</Btn>
        </div>
      </Modal>
    </div>
  );
};

export default LiveSessionPage;

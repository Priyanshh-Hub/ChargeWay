import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Btn } from '../ui/index';
import { payForBooking } from '../../utils/razorpayCheckout';
import { enqueueBookingBanner } from '../../utils/dashboardBanner';

// Shown for a UPI booking that is held but not yet paid. This is the button
// the app's own messages promise ("pay from My Bookings"). It re-opens the
// SAME checkout the booking window uses, and shows a live countdown to the
// moment the slot is released.
export const needsPayment = (b) => b && b.status === "Upcoming" && b.paymentMethod === "UPI" && b.paymentStatus === "unpaid";

const PayNowCard = ({ booking, user, onPaid, compact = false }) => {
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(id); }, []);
  if (!needsPayment(booking)) return null;

  const deadline = booking.paymentDeadline ? new Date(booking.paymentDeadline).getTime() : null;
  const minsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 60000)) : null;

  const pay = async () => {
    setBusy(true);
    const r = await payForBooking(booking, user);
    setBusy(false);
    if (r.status === "paid") {
      const b = { ...booking, ...(r.booking || {}) };
      if (b.checkInOtp) enqueueBookingBanner({ bookingId: b._id, pin: b.checkInOtp, stationName: b.stationName, currentPct: null, targetPct: null });
      toast.success("Payment received — your booking is confirmed.");
      onPaid && onPaid(b);
    } else {
      toast(r.message, { icon: r.status === "unverified" ? "⏳" : "ℹ️", duration: 7000 });
      if (r.status === "unverified") onPaid && onPaid(null);   // refresh: the server may already know
    }
  };

  return (
    <div role="status" data-testid="pay-now" className={`rounded-xl border ${compact ? "p-3" : "p-4"} flex items-center justify-between gap-3 flex-wrap`}
      style={{ background: "rgba(245,158,11,0.08)", borderColor: "rgba(245,158,11,0.4)" }}>
      <div>
        <p className="text-amber-300 text-sm font-semibold">Payment pending: ₹{booking.totalCost}</p>
        <p className="text-slate-400 text-xs mt-0.5">
          {minsLeft === null ? "Your slot is held for a short time." : minsLeft > 0 ? `Your slot is held for about ${minsLeft} more minute${minsLeft === 1 ? "" : "s"}, then it is released.` : "Your slot is about to be released."}
          {" "}Or pay cash at the station.
        </p>
      </div>
      <Btn onClick={pay} loading={busy} className="px-5 py-2 text-sm">Pay ₹{booking.totalCost} now</Btn>
    </div>
  );
};

export default PayNowCard;

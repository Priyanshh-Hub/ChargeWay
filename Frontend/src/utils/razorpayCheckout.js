// One shared way to pay for a booking with Razorpay, used by the booking
// window (first payment) AND the "Pay now" buttons (retry after a cancelled
// or failed attempt), so the two can never drift apart.
//
// payForBooking() always settles to one of:
//   { status: "paid", booking }       payment verified; booking is paid
//   { status: "unverified", message } rider paid, our server couldn't confirm
//                                     yet (webhook / expiry check will)
//   { status: "cancelled", message }  rider closed the window; slot still held
//   { status: "failed", message }     payment failed / order couldn't start
//   { status: "unavailable", message } payments not set up / script blocked
import { api } from '../api/api';

let scriptPromise = null;
export const loadRazorpayScript = () => {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => { scriptPromise = null; resolve(false); };   // allow a retry after a network blip
    document.body.appendChild(script);
  });
  return scriptPromise;
};

export async function payForBooking(booking, user) {
  const orderRes = await api.post("/payments/create-order", { purpose: "booking", bookingId: booking._id });
  if (!orderRes.ok) {
    if (["PAYMENTS_NOT_CONFIGURED", "PAYMENTS_UNAVAILABLE"].includes(orderRes.code)) {
      return { status: "unavailable", message: "Online payment isn't available right now — please pay cash at the station." };
    }
    return { status: "failed", message: orderRes.error || "Couldn't start the payment. Please try again." };
  }
  if (!(await loadRazorpayScript())) {
    return { status: "unavailable", message: "Couldn't load the payment window. Check your connection and try again." };
  }

  const { orderId, amount, currency, keyId } = orderRes.data;
  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; resolve(r); } };

    const rzp = new window.Razorpay({
      key: keyId, order_id: orderId, amount, currency,
      name: "ChargeWay", description: `Charging at ${booking.stationName || "station"}`,
      theme: { color: "#22E07A" },
      prefill: { name: user?.name, email: user?.email, contact: user?.phone },
      // DO NOT hard-restrict methods here (e.g. `method: { upi: true, card: false }`).
      // That restriction is an INTERSECTION with what the merchant account has
      // enabled; UPI is often unavailable on Test Mode accounts, so disabling
      // everything else left nothing to offer and checkout aborted with "No
      // appropriate payment method found". `config.display` below PREFERS UPI
      // (shown first) without forbidding the account's other methods.
      config: { display: {
        blocks: { upi: { name: "Pay via UPI", instruments: [{ method: "upi" }] } },
        sequence: ["block.upi"],
        preferences: { show_default_blocks: true },
      } },
      handler: async (response) => {
        const v = await api.post("/payments/verify", {
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
          purpose: "booking", bookingId: booking._id,
        });
        if (v.ok) done({ status: "paid", booking: v.data.booking });
        else if (v.code === "REFUNDED_INACTIVE") done({ status: "failed", message: v.error });
        else done({ status: "unverified", message: "Your payment went through, but we couldn't confirm it just now. It will be confirmed automatically — if it isn't within a few minutes, contact support with your payment ID. You don't need to pay again." });
      },
      modal: { ondismiss: () => done({ status: "cancelled", message: "Payment cancelled. Your slot is still held for 15 minutes — pay from My Bookings, or pay cash at the station." }) },
    });
    rzp.on("payment.failed", () => done({ status: "failed", message: "Payment failed. Your slot is still held — you can try again from My Bookings, or pay cash at the station." }));
    rzp.open();
  });
}

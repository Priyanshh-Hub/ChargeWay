import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Container, Eyebrow, BrandBtn } from './brand';

// These pages state the rules the app ACTUALLY follows today (the numbers below
// are the same constants the server uses). If a rule changes in code, change it here too.
const SECTIONS = [
  { id: "payments", title: "Booking and payment", body: [
    "You can pay for a booking by UPI (online) or in cash at the station.",
    "A UPI booking holds your gun for 15 minutes. If it isn't paid in that time, the booking is released so someone else can use the gun. You can pay again from My Bookings while the hold lasts.",
    "Prices are always calculated by our server from the station's rate, the energy you booked, a platform fee and any UPI discount or cash surcharge. The total you see before confirming is what you are charged.",
    "If money leaves your account but the app doesn't confirm it (for example, your phone lost signal), the payment is confirmed automatically. If the booking has already ended by then, the payment is refunded in full. If anything looks wrong, contact support with your payment ID.",
  ]},
  { id: "refunds", title: "Cancellations and refunds", body: [
    "You can cancel any time before charging starts. If you had paid online, you are refunded in full.",
    "Once charging has started you can't cancel. You end the session instead (see below) and pay only for what you used.",
    "Refunds go back to the original payment method. Banks differ, but online refunds usually reach you within about 5–7 working days.",
    "A booking that has already been completed can't be cancelled or refunded through the app.",
  ]},
  { id: "early-end", title: "Ending a session early", body: [
    "You can end a running session whenever you like. You are billed for the energy delivered up to that moment, and the End Session screen shows that amount before you confirm.",
    "The platform fee and any UPI discount or cash surcharge are scaled the same way, so there is no leftover charge for the part you didn't use.",
    "If you paid online, the difference is refunded automatically. If you were paying in cash, you pay the reduced amount at the station. There is no fee for stopping early.",
  ]},
  { id: "no-shows", title: "Missed bookings (no-shows)", body: [
    "If you haven't checked in 20 minutes after your slot starts, the booking is marked as a no-show and the gun is released for others.",
    "There is no penalty or fee for a no-show. If you had paid online, you are refunded in full.",
  ]},
  { id: "heavy-vehicles", title: "Buses and trucks", body: [
    "Some guns are set up as heavy-vehicle bays. They deliver at least 60 kW and are reserved for buses and trucks, so a car can't hold a bay that a scheduled vehicle needs. Cars and vans use the other guns.",
    "Which kind of vehicle you are is taken from the vehicle saved on your account, matched by registration number. A vehicle that isn't saved is treated as a car, so add your bus or truck with its real details before booking a heavy bay.",
    "Charging time is set by the slower of the gun and your vehicle's own maximum charge rate. A session can hold up to 700 kWh for a bus and 900 kWh for a truck, against 200 kWh for a car or van.",
    "Heavy sessions can have their own price per kWh and a flat platform fee of ₹50 (the default; it can change). Both are shown before you confirm. Bay length, height clearance, drive-through and overnight parking are listed on the station page so you know the vehicle fits before you arrive.",
  ]},
  { id: "fleets", title: "Fleet accounts", body: [
    "A fleet account is for a business that runs several vehicles. It can hold up to 25 bookings at once, one per vehicle, and save up to 200 vehicles. An individual account holds one active booking.",
    "Your company name and GSTIN are copied onto each invoice when it is issued, so changing them later doesn't alter past invoices. We check that a GSTIN is in the right format; we don't verify it with the government.",
    "Cost per km is an estimate from your own charging history and each vehicle's rated efficiency. It stays blank until a vehicle has a completed session.",
  ]},
  { id: "settlements", title: "Partner settlements", body: [
    "For stations run with a partner, ChargeWay issues a statement for each period. It lists every completed, paid session once, and a session can never appear in two statements.",
    "Money that ChargeWay collected online is owed to the partner, less ChargeWay's agreed share. Cash collected at the station is already in the partner's hands, so ChargeWay's share of those sessions is netted off. The statement shows the net: either ChargeWay pays the partner, or the partner pays ChargeWay.",
    "The share comes from the station's written agreement. Where there is no active agreement, the platform default applies. A minimum guarantee in an agreement tops the partner's earnings up for the period if they fall short.",
    "A statement is only marked paid with a bank or UPI reference. Partners can question a statement before it is paid.",
  ]},
];

const Policies = () => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const t = setTimeout(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }); else window.scrollTo(0, 0); }, 200);
    return () => clearTimeout(t);
  }, [hash]);

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)", color: "var(--ink)" }}>
      <MarketingNav />
      <header className="pt-32 pb-10 border-b border-white/10" style={{ background: "radial-gradient(60% 80% at 15% 0%, rgba(31,224,143,0.12), transparent 70%)" }}>
        <Container>
          <Eyebrow className="mb-3">Policies</Eyebrow>
          <h1 className="font-display font-black text-white text-5xl md:text-6xl leading-[1.03] tracking-tight max-w-3xl">The rules, in plain words.</h1>
          <p className="text-slate-300 text-lg mt-5 max-w-2xl leading-relaxed">How booking, payment, refunds, heavy-vehicle bays, fleet accounts and partner settlements work in ChargeWay today. These describe what the app really does.</p>
        </Container>
      </header>

      <Container className="py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <nav aria-label="On this page" className="lg:col-span-3 lg:sticky lg:top-28 self-start">
            <ul className="flex lg:flex-col gap-2 flex-wrap">
              {SECTIONS.map(s => (
                <li key={s.id}><a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); navigate(`/policies#${s.id}`); }}
                  className={`block text-sm px-3.5 py-2 rounded-full border transition-all ${hash === `#${s.id}` ? "border-[rgba(31,224,143,0.6)] text-white bg-[rgba(31,224,143,0.12)]" : "border-white/12 text-slate-300 hover:text-white hover:border-white/30"}`}>{s.title}</a></li>))}
            </ul>
          </nav>
          <div className="lg:col-span-9 space-y-12 max-w-3xl">
            {SECTIONS.map(s => (
              <section key={s.id} id={s.id} className="scroll-mt-28">
                <h2 className="font-display font-black text-white text-3xl tracking-tight mb-4">{s.title}</h2>
                <div className="space-y-3.5">{s.body.map((t, i) => <p key={i} className="text-slate-300 text-[17px] leading-relaxed">{t}</p>)}</div>
              </section>))}
            <p className="text-sm text-slate-500 border-t border-white/10 pt-6">This page explains how the app behaves. It doesn't replace the Terms &amp; Conditions you accept when you register. Questions? <button type="button" onClick={() => navigate("/contact")} className="underline text-slate-300 hover:text-white">Contact us</button>.</p>
            <BrandBtn onClick={() => navigate("/register")}>Create a free account</BrandBtn>
          </div>
        </div>
      </Container>
      <MarketingFooter />
    </div>
  );
};

export default Policies;

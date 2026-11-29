import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/api';
import { Btn } from '../ui/index';
import Icon from '../ui/Icon';
import { MarketingNav, MarketingFooter } from './MarketingChrome';

// Renders/photography kept in /Frontend (sibling of src/, not inside it, and
// not in /public) — see the same pattern in Home.jsx. Swap any of these
// files in place (same filename, same folder) to update the page.
import aboutHero from '../../assets/Reference1.webp';
import ctaImage  from '../../assets/Reference5.webp';
import promiseLogo from '../../assets/Logo.webp';

// ── Founder / Co-Founder photos ─────────────────────────────────
// Placeholders live at Frontend/Founder.jpg and Frontend/CoFounder.jpg.
// Drop in the real headshots later using those exact filenames/paths and
// this page picks them up automatically — no code changes needed.
import founderPhoto   from '../../assets/Founder.webp';
import cofounderPhoto from '../../assets/CoFounder.webp';
import cofounder2Photo from '../../assets/CoFounder2.webp';

const VALUES = [
  { icon: "bolt",     title: "Move fast, stay honest",   desc: "We'd rather ship a working beta and tell you exactly what it is than fake a feature to look finished." },
  { icon: "shield",   title: "Correctness over novelty",  desc: "State machines, ledgers, and audit trails come before visual polish — a charging platform has to be right first." },
  { icon: "users",    title: "Built with real operators", desc: "Booking, faults and settlements are designed around what a station manager actually has to do day to day: verify a PIN, fix a fault, see what they earned." },
  { icon: "battery",  title: "Sustainability by default", desc: "Every session rolls up into a footprint number on your dashboard, not a marketing footnote." },
];


const TEAM = [
  {
    photo: founderPhoto,
    photoHint: "Founder.jpg",
    name: "Priyansh Patel",
    role: "Founder & CEO",
    bio: "The vision behind ChargeWay. Priyansh started with a simple frustration: why should finding a reliable EV charger still feel like guesswork? What began as an idea grew into a mission to build a smarter, more transparent charging experience. From shaping the product vision and designing the platform to architecting its backend, booking workflows, payment systems, and core technology, he has driven ChargeWay from concept to reality. His belief is simple: build technology people can trust, not just technology that looks impressive."
  },
  {
    photo: cofounderPhoto,
    photoHint: "CoFounder.jpg",
    name: "Veer Shah",
    role: "Co-Founder",
    bio: "One of the people helping turn the ChargeWay vision into reality. Veer brings a collaborative mindset, fresh perspectives, and a commitment to building something meaningful. As part of the founding team, he contributes to shaping the journey of ChargeWay, helping transform ambitious ideas into practical solutions. His focus is on creating a platform that delivers real value to EV drivers and charging station partners."
  },
  {
    photo: cofounder2Photo,
    photoHint: "CoFounder2.jpg",
    name: "Dipam Nar",
    role: "Co-Founder",
    bio: "A key part of the team building ChargeWay's future. Dipam shares the founding vision of making EV charging more accessible, dependable, and convenient. With a forward-thinking approach and a passion for innovation, he is part of the journey of turning a promising idea into a platform with real-world potential. Together, the goal is to build a charging ecosystem where technology, transparency, and customer experience come first."
  },
];


const About = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get("/stations").then(res => {
      if (!res.ok) return;
      const stations = res.data.stations || [];
      const chargers = stations.flatMap(s => s.chargers || []);
      setStats({
        stations: stations.length,
        chargers: new Set(stations.flatMap(s => (s.chargers || []).map(c => `${s._id}:${c.unit ?? c.id}`))).size,
        cities: new Set(stations.map(s => s.address?.split(",").slice(-1)[0]?.trim()).filter(Boolean)).size,
      });
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#050807]">
      <MarketingNav />

      {/* ── Hero ── */}
      <section className="relative pt-40 pb-20 overflow-hidden">
        <img src={aboutHero} alt="Close-up of a ChargeWay ultrafast charging connector plugged into a vehicle at night"
          className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(5,8,7,0.65) 0%, rgba(5,8,7,0.85) 60%, #050807 100%)" }} />
        <div className="relative max-w-4xl mx-auto px-6 text-center">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold text-slate-300 border border-white/15 mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" /> Beta — built in public
            </div>
            <h1 className="text-white font-display font-bold leading-[1.05] mb-5" style={{ fontSize: "clamp(2.25rem, 5vw, 3.5rem)" }}>
              We're building the charging
              network <span style={{ background: "linear-gradient(90deg,#22E07A,#2DD4BF)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>India's EVs deserve</span>
            </h1>
            <p className="text-slate-300 text-lg leading-relaxed max-w-2xl mx-auto">
              ChargeWay was born from a simple question: why should finding a reliable, fairly priced EV charging station be so complicated? We believe charging an electric vehicle should be as seamless as driving one. That's why we're building a smarter EV charging marketplace and simulator — bringing station discovery, easy bookings, secure payments, and reliable charging experiences together, one thoughtfully built feature at a time.
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── Stats ── */}
      {stats && (
        <section className="max-w-5xl mx-auto px-6 -mt-6 mb-20 relative z-10">
          <div className="grid grid-cols-3 gap-4">
            {[
              { v: stats.stations, l: "Stations live" },
              { v: stats.chargers, l: "Chargers" },
              { v: stats.cities,   l: "Cities" },
            ].map(s => (
              <div key={s.l} className="rounded-2xl px-4 py-5 text-center border border-white/10" style={{ background: "rgba(255,255,255,0.05)", backdropFilter: "blur(10px)" }}>
                <p className="text-white text-3xl font-black cw-figure">{s.v}</p>
                <p className="text-slate-400 text-xs mt-1">{s.l}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Story ── */}
      <section className="max-w-4xl mx-auto px-6 py-4 mb-20">
        <h2 className="text-page text-white mb-5">Our story</h2>
        <div className="space-y-4 text-slate-300 leading-relaxed">
          <p>
            ChargeWay was born from a simple vision: making EV charging easier, smarter, and more accessible for everyone. As electric vehicles become the future of transportation, finding a charging station, securing a booking, and managing payments shouldn't be complicated. We wanted to build a platform that brings the entire EV charging experience together in one seamless journey.
          </p>
          <p>
            We chose to start with a beta simulator rather than rushing into physical charger integrations. This gives us the opportunity to build, test, and perfect every important part of the experience — from station discovery and bookings to secure payments, wallet transactions, and charging sessions. Our goal is simple: build a reliable foundation today that is ready for real-world EV charging tomorrow.
          </p>
          <p>
            The journey doesn't stop here. We're continuously improving ChargeWay, listening to drivers and station partners, and preparing to connect real-world charging infrastructure through OCPP-compatible charger integrations. Our mission is to make every charging experience smoother, smarter, and more reliable — because the future of mobility deserves a better charging experience.
          </p>
        </div>
      </section>

      {/* ── Our promise (with the actual ChargeWay artwork) ── */}
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center rounded-3xl border border-white/10 overflow-hidden" style={{ background: "rgba(255,255,255,0.03)" }}>
          <img src={promiseLogo} alt="ChargeWay illustrated brand artwork — an EV plugged into a charger beside the ChargeWay wordmark" className="w-full h-full object-cover" />
          <div className="p-8 sm:p-10">
            <h2 className="text-card text-white mb-3">One promise, everywhere in the app</h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              At ChargeWay, trust starts with transparency. Every price, charging level, timer, and booking update you see has a clear and honest source — whether it's based on a completed booking, a verified check-in, actual elapsed time, or information you entered yourself. We never present simulated data as real-time hardware readings or make assumptions look like facts. Because we believe technology should earn your trust, not just display impressive numbers.
            </p>
          </div>
        </div>
      </section>

      {/* ── What we do ── */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <h2 className="text-page text-white text-center mb-3">What ChargeWay actually does</h2>
        <p className="text-slate-400 text-center max-w-2xl mx-auto mb-14">
          Three jobs, done properly, rather than ten done halfway.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { icon: "search", title: "Find a charger that's actually free",
              desc: "Real-time charger status per station — Available, Charging, or in Maintenance — not a pin on a map that might be occupied, broken, or gone." },
            { icon: "booking", title: "Book it, don't just show up and hope",
              desc: "Reserve a specific charger for a specific slot. The reservation is atomic — two people can't claim the same charger by both tapping at once." },
            { icon: "shield", title: "Prove you actually showed up",
              desc: "A 4-digit PIN, read aloud to station staff, is what actually starts your charging session — not a timer that starts the moment you tap \"book.\"" },
          ].map(c => (
            <div key={c.title} className="rounded-2xl p-6 border border-white/10" style={{ background: "rgba(255,255,255,0.03)" }}>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4" style={{ background: "rgba(45,212,191,0.12)" }}>
                <Icon name={c.icon} className="w-5 h-5 text-[#2DD4BF]" />
              </div>
              <h3 className="text-white font-bold text-sm mb-2">{c.title}</h3>
              <p className="text-slate-400 text-xs leading-relaxed">{c.desc}</p>
            </div>
          ))}
        </div>
      </section>

     
{/* ── How we're different ── */}
<section className="max-w-4xl mx-auto px-6 py-16">
  <h2 className="text-page text-white text-center mb-3">
    Where we fit in
  </h2>

  <p className="text-slate-400 text-center max-w-2xl mx-auto mb-10">
    India's EV charging industry is growing rapidly, with established
    players like Tata Power EZ Charge, Statiq, ChargeZone, Jio-bp Pulse,
    and Ather Grid expanding the charging infrastructure. We're not
    trying to win by building the biggest network. We're focused on
    building a better charging experience — one where every booking
    means something, every transaction is transparent, and every
    charging session starts with trust. Here are four principles
    shaping the way we're building ChargeWay:
  </p>

  <div className="space-y-4">
    {[
      {
        t: "A booking you can actually count on",
        d: "Once a driver books a charging slot, it's securely reserved for them. Our booking system prevents overlapping reservations, even when multiple drivers try to book the same slot at the same time."
      },
      {
        t: "Real check-ins. Genuine charging sessions.",
        d: "A booking alone doesn't start a charging session. Our PIN-based check-in confirms that the driver has actually arrived before the session begins. No assumed arrivals or artificial session starts."
      },
      {
        t: "Transparent earnings for every partner",
        d: "Station partners deserve clarity about every transaction. Commission rates for third-party stations are configured by administrators, keeping partner economics transparent, flexible, and accountable."
      },
      {
        t: "Every listed station earns your trust",
        d: "New partner-listed stations remain hidden and unavailable for booking until reviewed and approved by our team. This means drivers see reviewed listings rather than unverified station submissions."
      },
    ].map(item => (
      <div
        key={item.t}
        className="flex items-start gap-3 p-4 rounded-xl border border-white/10"
        style={{ background: "rgba(255,255,255,0.03)" }}
      >
        <Icon
          name="check"
          className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5"
        />
        <div>
          <p className="text-white text-sm font-semibold">{item.t}</p>
          <p className="text-slate-400 text-xs mt-0.5 leading-relaxed">
            {item.d}
          </p>
        </div>
      </div>
    ))}
  </div>

        <p className="text-slate-500 text-xs text-center mt-8 max-w-xl mx-auto">
          We're a beta / simulator today, not yet connected to physical OCPP hardware — see the note on
          this below. Being small and early is exactly why we can hold these details to a higher bar
          before we scale.
        </p>
      </section>

     
{/* ── Partner Program: who controls what ── */}
<section className="max-w-5xl mx-auto px-6 py-16">
  <h2 className="text-page text-white text-center mb-3">
    A partnership built on clarity
  </h2>

  <p className="text-slate-400 text-center max-w-2xl mx-auto mb-12">
    A successful charging network starts with clear responsibilities.
    At ChargeWay, we believe station owners should have control over
    their business, while the platform ensures consistency, security,
    and a reliable experience for every driver. Here's how the
    responsibilities are shared:
  </p>

  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

    {/* ChargeWay Admin */}
    <div
      className="rounded-2xl p-6 border border-white/10"
      style={{ background: "rgba(34,224,122,0.05)" }}
    >
      <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
        <span
          className="w-6 h-6 rounded-lg flex items-center justify-center text-xs"
          style={{ background: "rgba(34,224,122,0.15)" }}
        >
          ⚡
        </span>
        What ChargeWay manages
      </h3>

      <ul className="space-y-2.5">
        {[
          "Reviews every partner application and approves or rejects listings before they become visible to drivers.",
          "Defines the commission percentage applied to partner charging revenue, with the applicable rate disclosed before onboarding.",
          "Manages station ownership classifications and updates them when the partnership status changes.",
          "Establishes platform-wide policies, including platform fees, late-arrival charges, and prepaid booking discounts.",
          "Can suspend partner listings when agreed platform policies or partnership terms are violated.",
        ].map(t => (
          <li
            key={t}
            className="flex items-start gap-2 text-slate-300 text-xs leading-relaxed"
          >
            <Icon
              name="check"
              className="w-3.5 h-3.5 text-[#22E07A] flex-shrink-0 mt-0.5"
            />
            {t}
          </li>
        ))}
      </ul>
    </div>

    {/* Station Partner */}
    <div
      className="rounded-2xl p-6 border border-white/10"
      style={{ background: "rgba(45,212,191,0.05)" }}
    >
      <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
        <span
          className="w-6 h-6 rounded-lg flex items-center justify-center text-xs"
          style={{ background: "rgba(45,212,191,0.15)" }}
        >
          🤝
        </span>
        What you control as a partner
      </h3>

      <ul className="space-y-2.5">
        {[
          "Manage your station's pricing per kWh, business name, address, and location coordinates.",
          "Choose and update the facilities available at your station, including parking, WiFi, restrooms, and other amenities.",
          "Manage charger specifications, including connector type, charging capacity, and maintenance availability.",
          "Control your station's day-to-day Online or Offline status after approval.",
          "Verify driver check-in PINs at your location and respond to customer reviews.",
        ].map(t => (
          <li
            key={t}
            className="flex items-start gap-2 text-slate-300 text-xs leading-relaxed"
          >
            <Icon
              name="check"
              className="w-3.5 h-3.5 text-[#2DD4BF] flex-shrink-0 mt-0.5"
            />
            {t}
          </li>
        ))}
      </ul>
    </div>

  </div>

  <p className="text-slate-500 text-xs text-center mt-6 leading-relaxed">
    Some things should never be left to manual updates. Reserved and
    Charging states are managed automatically by the booking and
    charging-session lifecycle, helping ensure that station availability
    stays consistent with actual platform activity.
  </p>
</section>

      {/* ── Values ── */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <h2 className="text-page text-white text-center mb-3">What we believe</h2>
        <p className="text-slate-400 text-center max-w-xl mx-auto mb-14">
          The principles behind every state machine, ledger entry, and pixel.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {VALUES.map(v => (
            <div key={v.title} className="rounded-2xl p-6 border border-white/10" style={{ background: "rgba(255,255,255,0.03)" }}>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4" style={{ background: "rgba(34,224,122,0.12)" }}>
                <Icon name={v.icon} className="w-5 h-5 text-[#22E07A]" />
              </div>
              <h3 className="text-white font-bold text-sm mb-2">{v.title}</h3>
              <p className="text-slate-400 text-xs leading-relaxed">{v.desc}</p>
            </div>
          ))}
        </div>
      </section>

      
{/* ── Meet the Founding Team ── */}
<section className="max-w-5xl mx-auto px-6 py-16">
  <h2 className="text-page text-white text-center mb-3">
    The people behind ChargeWay
  </h2>

  <p className="text-slate-400 text-center max-w-xl mx-auto mb-14">
    Every big idea starts with a small team and a shared vision.
    We're the people designing, building, and shaping ChargeWay
    from the ground up — combining technology, innovation, and
    a passion for making EV charging better.
  </p>

  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
    {TEAM.map(person => (
      <div
        key={person.name}
        className="rounded-3xl p-8 border border-white/10 text-center"
        style={{ background: "rgba(255,255,255,0.03)" }}
      >
        <div
          className="w-32 h-32 rounded-full mx-auto mb-5 overflow-hidden border-2"
          style={{ borderColor: "rgba(34,224,122,0.4)" }}
        >
          <img
            src={person.photo}
            alt={`${person.name}, ${person.role}`}
            className="w-full h-full object-cover"
          />
        </div>

        <h3 className="text-white font-bold text-lg">
          {person.name}
        </h3>

        <p className="text-[#22E07A] text-sm font-semibold mb-3">
          {person.role}
        </p>

        <p className="text-slate-400 text-sm leading-relaxed">
          {person.bio}
        </p>
      </div>
    ))}
  </div>


</section>


      {/* ── CTA ── */}
      <section className="relative overflow-hidden mx-6 mb-16 rounded-3xl">
        <img src={ctaImage} alt="A ChargeWay ultrafast charger" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(5,8,7,0.92) 40%, rgba(5,8,7,0.5) 100%)" }} />
        <div className="relative px-8 py-16 sm:px-16 max-w-xl">
          <h2 className="text-hero text-white mb-4">Want to build this with us?</h2>
          <p className="text-slate-300 mb-8">Whether you're a driver, a station partner, or just curious — get in touch.</p>
          <div className="flex flex-wrap gap-3">
            <Btn onClick={() => navigate("/contact")} className="text-base px-7 py-3">Contact Us</Btn>
            <button onClick={() => navigate("/register")}
              className="px-7 py-3 rounded-xl text-base font-semibold text-white border border-white/20 hover:bg-white/5 transition-all">
              Get Started
            </button>
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
};

export default About;

import React, { useState, useEffect, useRef } from 'react';
import { motion, useScroll, useTransform, useInView, useReducedMotion, animate } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/api';
import { Btn } from '../ui/index';
import Icon from '../ui/Icon';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { BUSINESS_MODELS, MODEL_KEYS } from '../../config/businessModels';
import PartnerLogo from './PartnerLogos';
import { PARTNERS, PARTNERS_ARE_PLACEHOLDER } from '../../config/siteConfig';

// Brand imagery lives in /Frontend and is imported so Vite bundles it.
// Swap a file in place (same filename) to update it site-wide.
import imgHero      from '../../assets/Background.webp';
import imgUnit      from '../../assets/Background2.webp';
import imgRow       from '../../assets/Reference2.webp';
import imgPlug      from '../../assets/Reference1.webp';
import imgCanopy    from '../../assets/Reference3.webp';
import imgPartner   from '../../assets/Reference4.webp';
import imgFranchise from '../../assets/Reference5.webp';
import imgSkyline   from '../../assets/Reference.webp';
import imgBrand     from '../../assets/Logo.webp';

const GREEN = "#22E07A";

/* ───────── small building blocks (one layout language for the whole page) ───────── */

const Wrap = ({ children, className = "" }) => (
  <div className={`max-w-7xl mx-auto px-6 ${className}`}>{children}</div>
);

const Reveal = ({ children, delay = 0, className = "" }) => (
  <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }}
    transition={{ duration: 0.55, delay }} className={className}>{children}</motion.div>
);

const Kicker = ({ children }) => (
  <p className="text-xs uppercase tracking-[0.22em] mb-4" style={{ color: GREEN }}>{children}</p>
);

// Photo in a fixed-ratio frame: every image on the page crops the same way,
// so text and picture columns always line up.
const Photo = ({ src, alt, pos = "center", ratio = "aspect-[4/3]", className = "" }) => {
  const reduce = useReducedMotion();
  // The wrapper (never clipped) is what scroll-detection watches. Watching the clipped element itself
  // never fires on some browsers, because a fully clipped box counts as "not visible", and the image stayed hidden.
  return (
    <motion.div initial={reduce ? false : "hidden"} whileInView="show" viewport={{ once: true, margin: "-60px" }} className={`relative ${ratio} ${className}`}>
      <motion.div variants={{ hidden: { clipPath: "inset(0 0 100% 0 round 24px)" }, show: { clipPath: "inset(0 0 0% 0 round 24px)" } }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="group absolute inset-0 overflow-hidden rounded-3xl border border-white/10">
        <img src={src} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-105" style={{ objectPosition: pos }} />
        <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, transparent 60%, rgba(5,8,7,0.55))" }} />
      </motion.div>
    </motion.div>
  );
};

// Text column + photo column, 50/50, vertically centred. `flip` swaps sides on desktop only.
const Split = ({ kicker, title, body, points, cta, image, alt, pos, flip = false }) => (
  <Wrap className="py-10 md:py-14">
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-16 items-center">
      <Reveal className={flip ? "md:order-2" : ""}>
        <h2 className="text-white leading-[1.05] mb-5" style={{ fontSize: "clamp(2rem,3.6vw,3rem)" }}>{title}</h2>
        <p className="text-slate-300 text-lg leading-relaxed mb-6 max-w-lg">{body}</p>
        {points && (
          <ul className="space-y-3 mb-8">
            {points.map(p => (
              <li key={p} className="flex items-start gap-3 text-slate-200">
                <span className="mt-1 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "rgba(34,224,122,0.15)" }}>
                  <Icon name="check" className="w-3 h-3" style={{ color: GREEN }} />
                </span>{p}
              </li>
            ))}
          </ul>
        )}
        {cta}
      </Reveal>
      <Reveal delay={0.1} className={flip ? "md:order-1" : ""}><Photo src={image} alt={alt} pos={pos} /></Reveal>
    </div>
  </Wrap>
);


/* ───────── motion helpers (all respect prefers-reduced-motion) ───────── */

// Numbers count up once when scrolled into view. Shows the final value straight away if motion is reduced.
const CountUp = ({ to, className = "", style }) => {
  const ref = useRef(null), inView = useInView(ref, { once: true, margin: "-40px" }), reduce = useReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (to == null) return;
    if (reduce || !inView) { if (reduce) setV(to); return; }
    const c = animate(0, to, { duration: 1.4, ease: "easeOut", onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [to, inView, reduce]);
  return <span ref={ref} className={className} style={style}>{to == null ? "–" : v}</span>;
};

// Headline lines that rise out of a mask, one after another.
const MaskLine = ({ children, delay = 0, className = "", style }) => {
  const reduce = useReducedMotion();
  return (
    <span className="block overflow-hidden pb-[0.08em] -mb-[0.08em]">
      <motion.span className={`block ${className}`} style={style} initial={reduce ? false : { y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.span>
    </span>
  );
};

// A numeral that is hollow until it scrolls into view, then fills with brand green.
const FillNum = ({ n, size = "6rem" }) => {
  const ref = useRef(null), inView = useInView(ref, { once: true, margin: "-20% 0px" });
  return <span ref={ref} aria-hidden="true" className="cw-outline block" style={{ fontSize: size, WebkitTextFillColor: inView ? "#22E07A" : "transparent", transition: "-webkit-text-fill-color .8s ease" }}>{n}</span>;
};

// Infinite ticker. Content is duplicated so the loop is seamless; paused on hover and when motion is reduced (CSS).
const Marquee = ({ items }) => (
  <div className="cw-marquee border-y border-white/10 py-5 overflow-hidden" aria-hidden="true">
    <div className="cw-marquee-track">
      {[0, 1].map(k => (
        <div key={k} className="flex items-center shrink-0">
          {items.map(t => <span key={t + k} className="flex items-center text-2xl md:text-4xl whitespace-nowrap px-6 md:px-10 text-white/80">{t}<span className="ml-6 md:ml-10 inline-block w-2 h-2 rounded-full" style={{ background: GREEN }} /></span>)}
        </div>
      ))}
    </div>
  </div>
);

// A small looping "charging" illustration for the hero panel. Decorative only, labelled as such.
const ChargeBar = () => (
  <div className="mt-4 rounded-2xl border border-white/10 p-4" style={{ background: "rgba(255,255,255,0.04)" }} aria-hidden="true">
    <div className="flex items-center justify-between text-xs text-slate-400 mb-2"><span>Charging (illustration)</span><span className="cw-battery-pct cw-figure" style={{ color: GREEN }} /></div>
    <div className="h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.08)" }}><div className="cw-battery-fill h-full rounded-full" style={{ background: `linear-gradient(90deg, ${GREEN}, #12B5CB)` }} /></div>
  </div>
);

const REEL_SCENES = [["Find", "See live charger status on the map"], ["Book", "Reserve a slot, pay by UPI, get a PIN"], ["Charge", "Check in and watch the session live"], ["Go", "Pay only for what you used"]];

// A short looping reel. It plays only while on screen, never with sound, and stays a still image
// for people who prefer reduced motion. The captions follow the scene that is playing.
const Reel = () => {
  const reduce = useReducedMotion();
  const vid = useRef(null), box = useRef(null);
  const [scene, setScene] = useState(0), [playing, setPlaying] = useState(true), [userPaused, setUserPaused] = useState(false), [failed, setFailed] = useState(false);
  const visible = useInView(box, { margin: "-20% 0px" });
  useEffect(() => {
    const v = vid.current; if (!v) return;
    if (visible && !userPaused && !reduce) v.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); else { v.pause(); setPlaying(false); }
  }, [visible, userPaused, reduce]);
  const toggle = () => { const v = vid.current; if (!v) return; if (v.paused) { setUserPaused(false); v.play(); setPlaying(true); } else { setUserPaused(true); v.pause(); setPlaying(false); } };
  const jump = (i) => { const v = vid.current; if (v) { v.currentTime = i * 4 + 0.8; setScene(i); } };
  return (
    <Wrap className="py-16 md:py-24">
      <Reveal className="text-center mb-10"><h2 className="mx-auto max-w-3xl leading-[1.05]" style={{ fontSize: "clamp(2rem,4vw,3.2rem)" }}>See it in action</h2>
        <p className="text-slate-400 mt-4 max-w-xl mx-auto">From finding a charger to the invoice, in sixteen seconds.</p></Reveal>
      <div ref={box} className="relative max-w-5xl mx-auto rounded-3xl overflow-hidden border border-white/10 aspect-video bg-black">
        {failed || reduce
          ? <img src="/videos/hero-poster.jpg" alt="A ChargeWay station with a booking card showing a free charger" className="absolute inset-0 w-full h-full object-cover" />
          : <video ref={vid} className="absolute inset-0 w-full h-full object-cover" muted loop playsInline preload="metadata" poster="/videos/hero-poster.jpg"
              aria-label="Illustrative reel: find a charger, book a slot, charge, and pay only for what you used"
              onTimeUpdate={(e) => setScene(Math.min(3, Math.floor(e.currentTarget.currentTime / 4)))} onError={() => setFailed(true)}>
              <source src="/videos/hero-reel.webm" type="video/webm" /><source src="/videos/hero-reel.mp4" type="video/mp4" />
            </video>}
        {!reduce && !failed && (
          <button onClick={toggle} aria-label={playing ? "Pause video" : "Play video"} className="absolute top-4 right-4 w-11 h-11 rounded-full flex items-center justify-center border border-white/25 hover:bg-white/10 transition-colors" style={{ background: "rgba(5,8,7,0.6)", backdropFilter: "blur(8px)" }}>
            {playing ? <svg width="14" height="16" viewBox="0 0 14 16" fill="#fff" aria-hidden="true"><rect width="4.5" height="16" rx="1" /><rect x="9.5" width="4.5" height="16" rx="1" /></svg>
              : <svg width="14" height="16" viewBox="0 0 14 16" fill="#fff" aria-hidden="true"><path d="M2 1.5v13l11-6.5z" /></svg>}
          </button>)}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-5xl mx-auto mt-5" role="tablist" aria-label="Video chapters">
        {REEL_SCENES.map(([t, d], i) => (
          <button key={t} role="tab" aria-selected={scene === i} onClick={() => jump(i)} className="text-left rounded-2xl border p-4 transition-colors"
            style={{ borderColor: scene === i ? GREEN : "rgba(255,255,255,0.1)", background: scene === i ? "rgba(34,224,122,0.08)" : "rgba(255,255,255,0.02)" }}>
            <span className="cw-figure text-xs" style={{ color: scene === i ? GREEN : "#64748b" }}>0{i + 1}</span>
            <span className="block text-lg" style={{ color: scene === i ? GREEN : "#fff" }}>{t}</span>
            <span className="block text-xs text-slate-400 mt-0.5">{d}</span>
          </button>))}
      </div>
      <p className="text-center text-[11px] text-slate-500 mt-4">Illustrative reel built from ChargeWay concept renders. Station name, prices and PIN are examples.</p>
    </Wrap>
  );
};

const Partners = () => (
  <section className="py-16 md:py-20 border-t border-white/5" style={{ background: "#040706" }}>
    <Wrap>
      <Reveal className="text-center mb-10"><h2 className="mx-auto max-w-3xl leading-[1.05]" style={{ fontSize: "clamp(1.8rem,3.4vw,2.6rem)" }}>Built with the people who build the network</h2>
        <p className="text-slate-400 mt-3 max-w-xl mx-auto">Hardware makers, lenders, fleets, host sites, utilities and payments, working together.</p></Reveal>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-8 items-start max-w-6xl mx-auto">
        {PARTNERS.map((p, i) => (
          <Reveal key={p.key} delay={i * 0.05}>
            <div className="text-slate-400 hover:text-[#22E07A] transition-colors duration-300 flex flex-col items-center">
              <PartnerLogo k={p.key} name={p.name} className="h-9 w-full max-w-[180px]" />
              <span className="text-[11px] text-slate-500 mt-2">{p.role}</span>
            </div>
          </Reveal>))}
      </div>
      {PARTNERS_ARE_PLACEHOLDER && (
        <p className="text-center text-[11px] text-amber-300/80 mt-8 max-w-xl mx-auto" role="note">Illustrative partners. These companies and logos are invented placeholders, not real partnerships.</p>)}
    </Wrap>
  </section>
);

const WHILE = [
  { k: "rest",  label: "While you rest",     img: imgCanopy,  pos: "center 55%", text: "Plug in overnight at a canopy near home and wake up to a full battery." },
  { k: "shop",  label: "While you shop",     img: imgRow,     pos: "center 40%", text: "Book a bay before you reach the mall. Your slot is held, your PIN is ready." },
  { k: "road",  label: "While on the road",  img: imgHero,    pos: "center 55%", text: "DC fast bays up to 180 kW for the stretches between cities." },
  { k: "work",  label: "While you work",     img: imgPartner, pos: "center 45%", text: "Reserve a slot for office hours and track the live session from your desk." },
];

const SETUP = [
  { t: "Site assessment",     d: "Tell us the location and available power. We check if it qualifies." },
  { t: "Commercial proposal", d: "Pricing, revenue share and responsibilities in a written agreement." },
  { t: "Installation",        d: "Chargers installed and tested for safety by certified technicians." },
  { t: "Onboarding",          d: "Your station is created, priced and approved by an Admin." },
  { t: "Go live",             d: "Riders see your chargers, book slots and pay by UPI or cash." },
  { t: "Earn & track",        d: "A dashboard for sessions, uptime and settlement statements." },
];

const RIDER_STEPS = [
  { t: "Find a station", d: "Browse owned and partner stations on the map with live charger status." },
  { t: "Reserve a slot", d: "Pick a charger and time. Pay by UPI now, or choose cash at the station." },
  { t: "Show your PIN",  d: "Station staff verify your PIN and your session starts then, not at booking." },
  { t: "Charge and go",  d: "Track the live session and get your invoice. No idle or late fees." },
];

const CHARGERS = [
  { n: "Socket",  kw: "3.3 kW",         who: "2W · 3W · 4W", conn: "Domestic 5/15 A" },
  { n: "AC fast", kw: "7.4 – 22 kW",    who: "Car · LCV",    conn: "Type 2" },
  { n: "DC fast", kw: "30 – 180 kW",    who: "Car · LCV · Bus", conn: "CCS2" },
];

const RELIABILITY = [
  { icon: "shield",    t: "Reliability score",      d: "A 0–100 score per station from completed sessions, no-shows, faults and uptime. Under 5 sessions it says so instead of guessing." },
  { icon: "check",     t: "Honest availability",    d: "Live charger status plus clearly labelled estimates. When we are guessing, we say \"estimated\"." },
  { icon: "warning",   t: "Rider fault reports",    d: "Report a dead charger in a tap. The manager sees it, fixes it, and open faults lower the score until resolved." },
  { icon: "analytics", t: "Estimated availability", d: "\"Likely free in ~X min\" is always labelled as an estimate, with the basis shown." },
  { icon: "users",     t: "Waitlist, no penalties", d: "Every charger busy? Join the waitlist and get notified when one frees up." },
];

const Home = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState("rest");
  const cur = WHILE.find(w => w.k === tab);
  const reduce = useReducedMotion();
  const heroRef = useRef(null), cutRef = useRef(null);
  const { scrollYProgress: heroP } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(heroP, [0, 1], ["0%", "16%"]);
  const heroScale = useTransform(heroP, [0, 1], [1.08, 1]);
  const { scrollYProgress: cutP } = useScroll({ target: cutRef, offset: ["start end", "end start"] });
  const cutPos = useTransform(cutP, [0, 1], ["50% 20%", "50% 80%"]);
  const cutScale = useTransform(cutP, [0, 0.5, 1], [0.86, 1, 1.04]);

  useEffect(() => {
    api.get("/stations").then(res => {
      if (!res.ok) return;
      const stations = res.data.stations || [];
      const chargers = stations.flatMap(s => s.chargers || []);
      const cities = new Set(stations.map(s => s.address?.split(",").slice(-1)[0]?.trim()).filter(Boolean));
      setStats({
        stations: stations.length,
        chargers: new Set(stations.flatMap(s => (s.chargers || []).map(c => `${s._id}:${c.unit ?? c.id}`))).size,
        available: chargers.filter(c => c.status === "Available").length,
        locations: cities.size,
      });
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#050807] text-white overflow-x-hidden">
      <MarketingNav />

      {/* ── Hero: copy left, live panel right, both on the same grid ── */}
      <section ref={heroRef} className="relative min-h-[100svh] flex items-center pt-24 pb-16 overflow-hidden">
        <motion.img src={imgHero} alt="A ChargeWay ultra-fast charging bay at night with an EV plugged in" className="absolute inset-0 w-full h-[116%] object-cover" style={{ objectPosition: "65% center", y: reduce ? 0 : heroY, scale: reduce ? 1 : heroScale }} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(5,8,7,0.96) 0%, rgba(5,8,7,0.82) 40%, rgba(5,8,7,0.25) 100%)" }} />
        <div className="absolute inset-x-0 bottom-0 h-40" style={{ background: "linear-gradient(0deg,#050807,transparent)" }} />
        {/* giant hollow word, decorative */}
        <div aria-hidden="true" className="cw-outline absolute bottom-0 left-0 right-0 text-center whitespace-nowrap pointer-events-none overflow-hidden" style={{ fontSize: "clamp(3.5rem,14vw,13rem)", opacity: 0.3 }}>ChargeWay</div>

        <Wrap className="relative w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs text-slate-300 border border-white/15 mb-7">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" /> Live network. Book in seconds
              </div>
              <h1 className="leading-[0.95] mb-6" style={{ fontSize: "clamp(2.6rem,6.4vw,5.6rem)" }}>
                <MaskLine>Charging in the</MaskLine>
                <MaskLine delay={0.12} className="cw-outline" style={{ fontSize: "1.12em", paddingBottom: "0.04em", WebkitTextStroke: "2px #22E07A" }}>background</MaskLine>
                <MaskLine delay={0.24} className="cw-grad-text">Life in front.</MaskLine>
              </h1>
              <p className="text-slate-300 text-lg leading-relaxed mb-9 max-w-xl">
                Find a charger, book a slot and start with a PIN-verified check-in, on ChargeWay-owned stations and partner networks, all in one app.
              </p>
              <div className="flex flex-wrap gap-3">
                <Btn onClick={() => navigate("/register")} className="text-base px-8 py-3.5">Get started, it's free</Btn>
                <button onClick={() => navigate("/partner")} className="px-8 py-3.5 rounded-xl text-base text-white border border-white/25 hover:bg-white/5 transition-all">Own a site? Partner with us</button>
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }} className="lg:col-span-5">
              <div className="rounded-3xl border border-white/10 p-6" style={{ background: "rgba(5,8,7,0.62)", backdropFilter: "blur(14px)" }}>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-4">Network right now</p>
                <div className="grid grid-cols-2 gap-3">
                  {[["Stations", stats?.stations], ["Chargers", stats?.chargers], ["Guns free now", stats?.available], ["Locations", stats?.locations]].map(([l, v]) => (
                    <div key={l} className="rounded-2xl p-4 border border-white/10" style={{ background: "rgba(255,255,255,0.04)" }}>
                      <CountUp to={v} className="cw-figure text-3xl" style={{ color: GREEN }} />
                      <p className="text-slate-400 text-xs mt-1">{l}</p>
                    </div>
                  ))}
                </div>
                <ChargeBar />
                <button onClick={() => navigate("/register")} className="mt-5 w-full flex items-center justify-between rounded-2xl px-5 py-4 border border-white/10 hover:border-[#22E07A]/50 transition-colors">
                  <span>Find chargers near me</span><span style={{ color: GREEN }}>→</span>
                </button>
              </div>
            </motion.div>
          </div>
        </Wrap>
      </section>

      <Marquee items={["Find", "Book", "Check in", "Charge", "Pay by UPI", "Go"]} />

      <Reel />

      {/* ── Reliable, scalable… four aligned image/text rows ── */}
      <Wrap className="pt-20 text-center">
        <Reveal>
          <Kicker>Why ChargeWay</Kicker>
          <h2 className="mx-auto max-w-3xl leading-[1.05]" style={{ fontSize: "clamp(2.2rem,4.4vw,3.6rem)" }}>Built the way real charging works</h2>
          <p className="text-slate-400 mt-4 max-w-xl mx-auto">Not just a map with pins on it.</p>
        </Reveal>
      </Wrap>

      <Split kicker="Hardware you can see" title="Fast charging for every kind of drive"
        body="From everyday AC to 180 kW DC bays. Each station lists its real charger types, connectors and power before you book."
        points={["Charger type, connector and kW shown per gun", "Live status: available, reserved, charging", "Clearly badged owned and partner stations"]}
        image={imgUnit} alt="A ChargeWay 180 kW ultra-fast charger beside a parked EV" pos="40% center" />
      <Split flip kicker="Honest pricing" title="Time-of-use prices, computed on our server"
        body="Peak and off-peak rates are applied by the backend and shown before you pay. Nothing is guessed in your browser."
        points={["No idle fees, no late fees", "UPI or cash at the station", "A proper GST-ready invoice for every session"]}
        image={imgPlug} alt="A ChargeWay connector plugged into an EV" pos="center 35%" />
      <Split kicker="Verified check-in" title="Your session starts when staff verify your PIN"
        body="Reserve a slot, show a short PIN at the station, and the timer starts then. Not when you booked."
        points={["Slot held while you travel", "Live session screen with energy and cost", "Cancel or end early and pay only for what you used"]}
        image={imgCanopy} alt="A ChargeWay station canopy at night" pos="center 55%" />
      <Split flip kicker="Real support" title="Report a fault in a tap"
        body="The station manager sees it instantly, and open faults feed the station's reliability score until they are fixed."
        cta={<Btn onClick={() => navigate("/register")} className="px-7 py-3 w-fit">Create a free account</Btn>}
        image={imgRow} alt="A row of ChargeWay charging stations at night" pos="center 45%" />

      {/* ── The network: owned vs partner (restored from v8) ── */}
      <Wrap className="py-20 md:py-24">
        <Reveal className="text-center mb-12"><h2 className="mx-auto max-w-3xl leading-[1.05]" style={{ fontSize: "clamp(2rem,4vw,3.2rem)" }}>One app, two kinds of stations</h2>
          <p className="text-slate-400 mt-4 max-w-xl mx-auto">Booked and checked into the same way, and clearly badged so you always know which is which.</p></Reveal>
        <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          <Reveal><div className="h-full rounded-3xl p-8 border border-white/10" style={{ background: "linear-gradient(135deg, rgba(34,224,122,0.16), rgba(5,8,7,0.6))" }}>
            <span className="text-xs px-3 py-1 rounded-full" style={{ background: "rgba(34,224,122,0.15)", color: GREEN }}>ChargeWay-owned</span>
            <h3 className="text-2xl text-white mt-4 mb-2">Run by ChargeWay</h3>
            <p className="text-slate-300 leading-relaxed">Set up, maintained and priced by us, with consistent time-of-use pricing across every location.</p></div></Reveal>
          <Reveal delay={0.1}><div className="h-full rounded-3xl p-8 border border-white/10" style={{ background: "linear-gradient(135deg, rgba(18,181,203,0.16), rgba(5,8,7,0.6))" }}>
            <span className="text-xs px-3 py-1 rounded-full" style={{ background: "rgba(18,181,203,0.16)", color: "#2DD4BF" }}>Partner</span>
            <h3 className="text-2xl text-white mt-4 mb-2">Independent operators</h3>
            <p className="text-slate-300 leading-relaxed">Third-party chargers that an Admin has reviewed and approved. Same app, same PIN check-in, marked as Partner.</p></div></Reveal>
        </div>
      </Wrap>

      {/* ── Cutout band: letters are windows onto the photo ── */}
      <section ref={cutRef} className="relative py-16 md:py-24 overflow-hidden border-y border-white/5" style={{ background: "#030504" }}>
        <Wrap>
          <motion.div className="text-center cw-cutout select-none" aria-hidden="true"
            style={{ "--cut-img": `url(${imgSkyline})`, backgroundPosition: reduce ? "50% 45%" : cutPos, scale: reduce ? 1 : cutScale, fontSize: "clamp(4.5rem,17vw,15rem)" }}>Plug in</motion.div>
          <h2 className="sr-only">Plug in</h2>
          <p className="text-center text-slate-400 mt-6 max-w-xl mx-auto">Wherever the day takes you, there is a bay on the way.</p>
        </Wrap>
      </section>

      {/* ── While you… tabs: tab list left, big photo right ── */}
      <Wrap className="py-20 md:py-28">
        <Reveal className="mb-10">
          <Kicker>Everyday charging</Kicker>
          <h2 className="leading-[1.05]" style={{ fontSize: "clamp(2rem,4vw,3.2rem)" }}>Fit charging around your day,<br /><span className="cw-grad-text">not the other way round.</span></h2>
        </Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-3" role="tablist">
            {WHILE.map(w => {
              const on = w.k === tab;
              return (
                <button key={w.k} role="tab" aria-selected={on} onClick={() => setTab(w.k)}
                  className="text-left rounded-2xl p-5 border transition-all"
                  style={{ borderColor: on ? "rgba(34,224,122,0.6)" : "rgba(255,255,255,0.1)", background: on ? "rgba(34,224,122,0.08)" : "rgba(255,255,255,0.02)" }}>
                  <span className="block text-xl" style={{ color: on ? GREEN : "white" }}>{w.label}</span>
                  {on && <span className="block text-slate-300 text-sm mt-1.5">{w.text}</span>}
                </button>
              );
            })}
          </div>
          <div className="lg:col-span-7">
            <Photo key={cur.k} src={cur.img} alt={cur.label} pos={cur.pos} ratio="aspect-[16/10]" className="h-full" />
          </div>
        </div>
      </Wrap>

      {/* ── Rider steps: hollow numerals ── */}
      <section className="py-20 md:py-24 border-y border-white/5" style={{ background: "#040706" }}>
        <Wrap>
          <Reveal className="text-center mb-14"><Kicker>How it works</Kicker>
            <h2 style={{ fontSize: "clamp(2rem,4vw,3.2rem)" }} className="leading-[1.05]">From booking to charging in four steps</h2></Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {RIDER_STEPS.map((s, i) => (
              <Reveal key={s.t} delay={i * 0.08}>
                <div className="h-full rounded-3xl p-7 border border-white/10 relative overflow-hidden" style={{ background: "rgba(255,255,255,0.025)" }}>
                  <FillNum n={i + 1} />
                  <h3 className="text-xl mt-3 mb-2">{s.t}</h3>
                  <p className="text-slate-400 text-sm leading-relaxed">{s.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Wrap>
      </section>

      {/* ── Charger types ── */}
      <Wrap className="py-20 md:py-28">
        <Reveal className="mb-10"><Kicker>On the network</Kicker>
          <h2 style={{ fontSize: "clamp(2rem,4vw,3.2rem)" }} className="leading-[1.05]">A charger for every need</h2></Reveal>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {CHARGERS.map((c, i) => (
            <Reveal key={c.n} delay={i * 0.08}>
              <div className="h-full rounded-3xl border border-white/10 p-8 flex flex-col" style={{ background: "linear-gradient(160deg, rgba(34,224,122,0.08), rgba(255,255,255,0.02))" }}>
                <p className="text-slate-400 text-xs uppercase tracking-[0.2em]">{c.n}</p>
                <p className="cw-figure text-4xl my-4" style={{ color: GREEN }}>{c.kw}</p>
                <dl className="mt-auto grid grid-cols-2 gap-4 text-sm pt-5 border-t border-white/10">
                  <div><dt className="text-slate-500 text-xs">Vehicles</dt><dd className="mt-1">{c.who}</dd></div>
                  <div><dt className="text-slate-500 text-xs">Connector</dt><dd className="mt-1">{c.conn}</dd></div>
                </dl>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="text-slate-500 text-xs mt-4">Ranges show what stations can list. Every station page shows its own real chargers.</p>
      </Wrap>

      {/* ── Reliability ── */}
      <Split title="Know before you go"
        body="Everything here is computed from real activity on ChargeWay. Estimates are labelled as estimates."
        image={imgPartner} alt="A ChargeWay partner station under a lit canopy" pos="center 45%" />
      <Wrap className="pb-14">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {RELIABILITY.map((r, i) => (
            <Reveal key={r.t} delay={i * 0.06}>
              <div className="h-full rounded-2xl border border-white/10 p-5" style={{ background: "rgba(255,255,255,0.03)" }}>
                <Icon name={r.icon} className="w-5 h-5 mb-3" style={{ color: GREEN }} />
                <h3 className="text-lg mb-1.5">{r.t}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{r.d}</p>
              </div>
            </Reveal>))}
        </div>
      </Wrap>

      {/* ── Partner: five models + setup steps ── */}
      <section className="py-20 md:py-28 border-t border-white/5" style={{ background: "#040706" }}>
        <Wrap>
          <Reveal className="mb-12 max-w-2xl"><Kicker>Partner with us</Kicker>
            <h2 style={{ fontSize: "clamp(2rem,4vw,3.2rem)" }} className="leading-[1.05] mb-4">Four ways to partner with ChargeWay</h2>
            <p className="text-slate-400">Own it, host it, franchise it, or let us run it for you. Each model is clear about who owns, who operates and how you earn.</p></Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {MODEL_KEYS.filter(k => k !== "owned").map((k, i) => {
              const m = BUSINESS_MODELS[k];
              return (
                <Reveal key={k} delay={i * 0.07}>
                  <button type="button" onClick={() => navigate(m.selfServe ? "/partner" : `/partner?model=${k}#enquire`)}
                    className="h-full w-full text-left rounded-3xl p-6 border border-white/10 flex flex-col transition-all hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22E07A]"
                    style={{ background: `linear-gradient(160deg, ${m.color}22, rgba(255,255,255,0.02))` }}>
                    <span className="self-start text-[11px] px-2.5 py-1 rounded-full" style={{ background: `${m.color}2e`, color: m.color }}>{m.selfServe ? "Apply online" : "Enquire"}</span>
                    <h3 className="text-xl mt-4 mb-2">{m.label}</h3>
                    <p className="text-slate-400 text-sm leading-relaxed flex-1">{m.statement}</p>
                    <span className="mt-5 text-sm" style={{ color: m.color }}>{m.selfServe ? "List your charger →" : "Register interest →"}</span>
                  </button>
                </Reveal>
              );
            })}
          </div>

          <Reveal className="mt-20 mb-10"><h3 className="text-3xl">From first call to first session</h3></Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {SETUP.map((s, i) => (
              <Reveal key={s.t} delay={i * 0.05}>
                <div className="h-full flex gap-5 rounded-3xl border border-white/10 p-6" style={{ background: "rgba(255,255,255,0.025)" }}>
                  <span className="flex-shrink-0 w-10 leading-none"><FillNum n={i + 1} size="3rem" /></span>
                  <div><h4 className="text-lg mb-1">{s.t}</h4><p className="text-slate-400 text-sm leading-relaxed">{s.d}</p></div>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="text-slate-500 text-xs mt-6">
            <button type="button" onClick={() => navigate("/partner")} className="underline hover:text-white">Compare all five models</button>
            {" "}· ChargeWay does not manufacture charging hardware; where equipment is needed it would come through OEM partners.
          </p>
        </Wrap>
      </section>

      {/* ── Franchise teaser + brand ── */}
      <Split flip kicker="The road ahead" title="More stations, closer to where you drive"
        body="Our owned network and partner listings are live today. Franchise stations are coming, one carefully vetted site at a time."
        cta={<button onClick={() => navigate("/partner?model=franchise#enquire")} className="px-7 py-3 rounded-xl border border-white/25 hover:bg-white/5 w-fit">Register franchise interest</button>}
        image={imgFranchise} alt="A ChargeWay franchise-style station with a canopy" pos="center 50%" />

      <section className="bg-black">
        <Wrap className="py-10"><img src={imgBrand} alt="ChargeWay, an EV driving toward a charging station" loading="lazy" className="w-full max-h-[60vh] object-contain mx-auto" style={{ WebkitMaskImage: "radial-gradient(ellipse at center, #000 55%, transparent 78%)", maskImage: "radial-gradient(ellipse at center, #000 55%, transparent 78%)" }} /></Wrap>
      </section>

      <Partners />

      {/* ── Closing CTA ── */}
      <section className="relative py-24 md:py-32 overflow-hidden text-center">
        <div aria-hidden="true" className="cw-outline absolute inset-0 flex items-center justify-center whitespace-nowrap pointer-events-none" style={{ fontSize: "clamp(4rem,15vw,14rem)", opacity: 0.3 }}>Power on</div>
        <Reveal className="relative">
          <Wrap>
            <h2 className="mb-5 leading-[1.02]" style={{ fontSize: "clamp(2.4rem,5.5vw,4.6rem)" }}>Ready to <span className="cw-grad-text">plug in?</span></h2>
            <p className="text-slate-300 mb-9 max-w-md mx-auto">Create an account and book your first charging session in under a minute.</p>
            <Btn onClick={() => navigate("/register")} className="text-base px-9 py-4 mx-auto">Get started, it's free</Btn>
          </Wrap>
        </Reveal>
      </section>

      <MarketingFooter />
    </div>
  );
};

export default Home;

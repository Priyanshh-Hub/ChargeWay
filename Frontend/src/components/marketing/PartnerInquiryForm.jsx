import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { Btn } from '../ui/index';
import { FRANCHISE_FORMATS } from '../../config/siteConfig';

const GREEN = "#22E07A";
const inputCls = "mt-1.5 w-full rounded-xl px-3.5 py-3 text-white outline-none border border-white/10 focus:border-[#22E07A]/60 transition-colors";
const inputBg = { background: "rgba(255,255,255,0.05)" };
const optBg = "bg-[#0b1210]";

const MODELS = [
  { key: "independent", label: "Independent station", blurb: "You own and run your own charging station on the ChargeWay network." },
  { key: "franchise",   label: "Franchise",           blurb: "You invest in a branded station. ChargeWay helps operate it." },
  { key: "siteHost",    label: "Site host",           blurb: "You provide the space. ChargeWay installs and runs the chargers." },
  { key: "managed",     label: "Managed station",     blurb: "You own the equipment. ChargeWay operates it for a fee." },
];
const ENTITY = ["Individual", "Company", "Partnership", "Trust / Society"];
const SITE_TYPES = ["Highway Pitstop", "Retail / Mall", "Office / Workplace", "Fleet Hub", "Residential Society", "Fuel Station", "Other"];
const BUDGET = ["Under ₹10L", "₹10L – ₹25L", "₹25L – ₹50L", "₹50L+", "Not sure yet"];

// Which "who runs it day to day" answers make sense for each model.
const MANAGER_CHOICES = {
  independent: ["self", "own"],
  franchise:   ["self", "own", "chargeway"],
  siteHost:    ["chargeway"],
  managed:     ["chargeway"],
};
const MANAGER_LABEL = {
  self: ["I'll manage it myself", "I am the owner and I run the station day to day."],
  own: ["I have my own manager", "An employee or family member will run it. Add their details below."],
  chargeway: ["ChargeWay appoints the manager", "A ChargeWay-appointed manager runs check-ins and faults. You see the earnings."],
};

/* Click-to-pin map for the site location. */
export const PinPicker = ({ value, onChange }) => {
  const el = useRef(null), map = useRef(null), marker = useRef(null);
  useEffect(() => {
    if (map.current) return;
    map.current = L.map(el.current).setView([20.5937, 78.9629], 4);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors", maxZoom: 19 }).addTo(map.current);
    map.current.on("click", (e) => onChange({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }));
    setTimeout(() => map.current?.invalidateSize(), 0);
    return () => { map.current?.remove(); map.current = null; marker.current = null; };
  }, []);                                       // eslint-disable-line
  useEffect(() => {
    if (!map.current || !value) return;
    if (!marker.current) marker.current = L.circleMarker([value.lat, value.lng], { radius: 9, color: GREEN, fillColor: GREEN, fillOpacity: 0.8 }).addTo(map.current);
    else marker.current.setLatLng([value.lat, value.lng]);
    map.current.setView([value.lat, value.lng], Math.max(map.current.getZoom(), 13));
  }, [value]);
  const locate = () => navigator.geolocation?.getCurrentPosition(p => onChange({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }), () => toast.error("Couldn't read your location. Click the map instead."));
  return (
    <div>
      <div ref={el} className="h-60 rounded-2xl border border-white/10 overflow-hidden" aria-label="Map: click to drop a pin on your site" />
      <div className="flex items-center justify-between mt-2 text-xs text-slate-400">
        <span>{value ? `Pin: ${value.lat}, ${value.lng}` : "Click the map to drop a pin on your site."}</span>
        <button type="button" onClick={locate} className="hover:underline" style={{ color: GREEN }}>Use my location</button>
      </div>
    </div>
  );
};

const Field = ({ label, error, children, hint }) => (
  <label className="block"><span className="text-sm text-slate-300">{label}</span>{children}
    {hint && <span className="block text-[11px] text-slate-500 mt-1">{hint}</span>}
    {error && <span className="block text-xs text-red-400 mt-1">{error}</span>}</label>
);
const Section = ({ n, title, sub, children }) => (
  <fieldset className="rounded-3xl border border-white/10 p-6 md:p-7" style={{ background: "rgba(255,255,255,0.025)" }}>
    <legend className="sr-only">{title}</legend>
    <div className="flex items-start gap-4 mb-5">
      <span aria-hidden="true" className="cw-figure text-sm w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "rgba(34,224,122,0.14)", color: GREEN }}>{n}</span>
      <div><h3 className="text-white text-lg leading-tight">{title}</h3>{sub && <p className="text-slate-400 text-sm mt-1">{sub}</p>}</div>
    </div>
    {children}
  </fieldset>
);

/**
 * One enquiry form for every partnership model. It always asks for the OWNER, then separately who will
 * manage the station day to day: the owner can be the manager (owner-operator), have their own manager,
 * or (where the model allows) ask ChargeWay to appoint one.
 */
const PartnerInquiryForm = ({ interest = "franchise", onInterestChange, lockModel = false }) => {
  const [model, setModel] = useState(interest);
  useEffect(() => { setModel(interest); }, [interest]);
  const choices = MANAGER_CHOICES[model];
  const [f, setF] = useState({ name: "", entityType: "Individual", entityName: "", phone: "", email: "", managerMode: choices[0], managerName: "", managerPhone: "", managerEmail: "",
    siteType: SITE_TYPES[0], state: "", city: "", landOwnership: "Own", availableLoadKw: "", parkingBays: "", hasEquipment: "No", investmentRange: BUDGET[0], format: "Not sure", notes: "", consent: false });
  const [pin, setPin] = useState(null);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));

  const pickModel = (k) => {
    setModel(k); onInterestChange?.(k);
    setF(p => ({ ...p, managerMode: MANAGER_CHOICES[k].includes(p.managerMode) ? p.managerMode : MANAGER_CHOICES[k][0] }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = "Enter the owner's full name";
    if (f.entityType !== "Individual" && !f.entityName.trim()) er.entityName = "Enter the registered business name";
    if (!/^[0-9+\-\s]{7,15}$/.test(f.phone.trim())) er.phone = "Enter a valid phone number";
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) er.email = "Enter a valid email";
    if (f.managerMode === "own") {
      if (!f.managerName.trim()) er.managerName = "Enter your manager's name";
      if (!/^[0-9+\-\s]{7,15}$/.test(f.managerPhone.trim())) er.managerPhone = "Enter a valid phone number";
      if (f.managerEmail.trim() && !/^\S+@\S+\.\S+$/.test(f.managerEmail.trim())) er.managerEmail = "Enter a valid email";
    }
    if (!f.city.trim()) er.city = "Enter the city";
    if (!f.consent) er.consent = "Please agree so we can contact you";
    setErrors(er);
    if (Object.keys(er).length) { document.getElementById("inq-form")?.querySelector("[data-err]")?.scrollIntoView({ block: "center" }); return; }
    setSending(true);
    const res = await api.post("/franchise-leads", { ...f, interest: model, location: pin || undefined });
    setSending(false);
    if (res.ok) { setSent(true); toast.success("Received. We'll contact you after a first review."); }
    else toast.error(res.error || "Couldn't submit. Please try again.");
  };

  if (sent) return (
    <div className="rounded-3xl border border-emerald-400/30 p-10 text-center" style={{ background: "rgba(16,185,129,0.07)" }} role="status">
      <h3 className="text-3xl mb-2">Thank you, {f.name.split(" ")[0]}.</h3>
      <p className="text-slate-300 max-w-md mx-auto">We have your details{f.managerMode === "own" ? ` and ${f.managerName}'s contact` : ""}. Expect an email or call after our first review. There is no obligation.</p>
    </div>
  );

  const showEquip = model === "independent" || model === "managed";
  return (
    <form id="inq-form" onSubmit={submit} noValidate className="space-y-5">
      {!lockModel && (
        <Section n="1" title="What are you interested in?">
          <div className="grid sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Partnership model">
            {MODELS.map(m => (
              <button type="button" key={m.key} role="radio" aria-checked={model === m.key} onClick={() => pickModel(m.key)}
                className="text-left rounded-2xl border p-4 transition-colors" style={{ borderColor: model === m.key ? GREEN : "rgba(255,255,255,0.1)", background: model === m.key ? "rgba(34,224,122,0.08)" : "transparent" }}>
                <span className="block text-white">{m.label}</span><span className="block text-xs text-slate-400 mt-1">{m.blurb}</span>
              </button>))}
          </div>
        </Section>
      )}

      <Section n={lockModel ? "1" : "2"} title="About the owner" sub="The owner holds the agreement and receives the earnings.">
        <div className="grid sm:grid-cols-2 gap-5">
          <Field label="Owner's full name" error={errors.name}><input data-err={errors.name ? 1 : undefined} className={inputCls} style={inputBg} value={f.name} onChange={set("name")} autoComplete="name" /></Field>
          <Field label="Owner is a"><select className={inputCls} style={inputBg} value={f.entityType} onChange={set("entityType")}>{ENTITY.map(x => <option key={x} className={optBg}>{x}</option>)}</select></Field>
          {f.entityType !== "Individual" && <div className="sm:col-span-2"><Field label="Registered business name" error={errors.entityName}><input data-err={errors.entityName ? 1 : undefined} className={inputCls} style={inputBg} value={f.entityName} onChange={set("entityName")} /></Field></div>}
          <Field label="Owner's phone" error={errors.phone}><input data-err={errors.phone ? 1 : undefined} className={inputCls} style={inputBg} value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" /></Field>
          <Field label="Owner's email" error={errors.email}><input data-err={errors.email ? 1 : undefined} className={inputCls} style={inputBg} value={f.email} onChange={set("email")} type="email" autoComplete="email" /></Field>
        </div>
      </Section>

      <Section n={lockModel ? "2" : "3"} title="Who will manage the station day to day?" sub="The manager checks riders in, starts and ends sessions and clears faults. The owner sees the earnings.">
        {choices.length === 1 ? (
          <p className="text-slate-300 text-sm rounded-2xl border border-white/10 p-4">{model === "siteHost" ? "ChargeWay operates a site-host station" : "ChargeWay operates a managed station"}, so ChargeWay appoints the manager. You will see earnings, bookings and service reports on your own dashboard.</p>
        ) : (
          <div className="space-y-3" role="radiogroup" aria-label="Who manages the station">
            {choices.map(c => (
              <button type="button" key={c} role="radio" aria-checked={f.managerMode === c} onClick={() => setF(p => ({ ...p, managerMode: c }))}
                className="w-full text-left rounded-2xl border p-4" style={{ borderColor: f.managerMode === c ? GREEN : "rgba(255,255,255,0.1)", background: f.managerMode === c ? "rgba(34,224,122,0.08)" : "transparent" }}>
                <span className="block text-white">{MANAGER_LABEL[c][0]}</span><span className="block text-xs text-slate-400 mt-1">{MANAGER_LABEL[c][1]}</span>
              </button>))}
          </div>
        )}
        {f.managerMode === "own" && (
          <div className="grid sm:grid-cols-3 gap-5 mt-5">
            <Field label="Manager's name" error={errors.managerName}><input data-err={errors.managerName ? 1 : undefined} className={inputCls} style={inputBg} value={f.managerName} onChange={set("managerName")} /></Field>
            <Field label="Manager's phone" error={errors.managerPhone}><input data-err={errors.managerPhone ? 1 : undefined} className={inputCls} style={inputBg} value={f.managerPhone} onChange={set("managerPhone")} inputMode="tel" /></Field>
            <Field label="Manager's email (optional)" error={errors.managerEmail} hint="We'll send them a login invitation once approved."><input className={inputCls} style={inputBg} value={f.managerEmail} onChange={set("managerEmail")} type="email" /></Field>
          </div>
        )}
      </Section>

      <Section n={lockModel ? "3" : "4"} title="The site" sub="A rough idea is enough. A survey confirms the details.">
        <div className="grid sm:grid-cols-2 gap-5">
          <Field label="Site type"><select className={inputCls} style={inputBg} value={f.siteType} onChange={set("siteType")}>{SITE_TYPES.map(x => <option key={x} className={optBg}>{x}</option>)}</select></Field>
          <Field label="Do you own the land?"><select className={inputCls} style={inputBg} value={f.landOwnership} onChange={set("landOwnership")}>{["Own", "Lease", "Family / joint", "Other"].map(x => <option key={x} className={optBg}>{x}</option>)}</select></Field>
          <Field label="State"><input className={inputCls} style={inputBg} value={f.state} onChange={set("state")} /></Field>
          <Field label="City" error={errors.city}><input data-err={errors.city ? 1 : undefined} className={inputCls} style={inputBg} value={f.city} onChange={set("city")} /></Field>
          <Field label="Spare electrical load (kW), if known"><input className={inputCls} style={inputBg} value={f.availableLoadKw} onChange={set("availableLoadKw")} inputMode="numeric" /></Field>
          <Field label="Parking bays available"><input className={inputCls} style={inputBg} value={f.parkingBays} onChange={set("parkingBays")} inputMode="numeric" /></Field>
          {showEquip && <Field label="Do you already have chargers?"><select className={inputCls} style={inputBg} value={f.hasEquipment} onChange={set("hasEquipment")}>{["No", "Yes: AC", "Yes: DC", "Yes: both"].map(x => <option key={x} className={optBg}>{x}</option>)}</select></Field>}
          {model === "franchise"
            ? <Field label="Format you're considering"><select className={inputCls} style={inputBg} value={f.format} onChange={set("format")}>{[...FRANCHISE_FORMATS.map(x => x.name), "Not sure"].map(x => <option key={x} className={optBg}>{x}</option>)}</select></Field>
            : <Field label="Budget"><select className={inputCls} style={inputBg} value={f.investmentRange} onChange={set("investmentRange")}>{BUDGET.map(x => <option key={x} className={optBg}>{x}</option>)}</select></Field>}
          <div className="sm:col-span-2"><p className="text-sm text-slate-300 mb-1.5">Drop a pin on your site</p><PinPicker value={pin} onChange={setPin} /></div>
        </div>
      </Section>

      <Section n={lockModel ? "4" : "5"} title="Anything else?">
        <textarea rows={3} maxLength={800} className={inputCls} style={inputBg} value={f.notes} onChange={set("notes")} aria-label="Additional notes" />
        <label className="flex items-start gap-3 mt-5 text-sm text-slate-300 cursor-pointer">
          <input type="checkbox" checked={f.consent} onChange={e => setF(p => ({ ...p, consent: e.target.checked }))} className="mt-1 w-4 h-4 accent-[#22E07A]" data-err={errors.consent ? 1 : undefined} />
          <span>I agree that ChargeWay may contact me{f.managerMode === "own" ? " and my manager" : ""} about this enquiry. See the <a href="/privacy" className="underline">privacy policy</a>.</span>
        </label>
        {errors.consent && <p className="text-xs text-red-400 mt-1">{errors.consent}</p>}
        <div className="mt-6"><Btn type="submit" loading={sending} className="px-9 py-3.5 text-base">Send for review</Btn></div>
      </Section>
    </form>
  );
};

export default PartnerInquiryForm;

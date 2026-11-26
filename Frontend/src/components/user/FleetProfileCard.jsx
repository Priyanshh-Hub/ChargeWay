import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Btn } from '../ui/index';

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

// Company details for a fleet account. The company name and GSTIN are copied onto every new invoice,
// so set them before the first booking; older invoices keep the details they were issued with.
const FleetProfileCard = ({ user, onUserUpdate }) => {
  const f = user?.fleet || {};
  const [form, setForm] = useState({ companyName: f.companyName || "", gstin: f.gstin || "", fleetSize: f.fleetSize ?? "", fleetType: f.fleetType || "bus" });
  const [saving, setSaving] = useState(false);
  const isFleet = user?.accountType === "fleet";
  const set = (k) => (e) => setForm(p => ({ ...p, [k]: k === "gstin" ? e.target.value.toUpperCase() : e.target.value }));
  const bad = form.gstin.trim() && !GSTIN_RE.test(form.gstin.trim());
  const st = { background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.12)" };
  const cls = "w-full mt-1 px-3 py-2 rounded-lg text-sm text-white outline-none border";

  const save = async () => {
    setSaving(true);
    const res = await api.put("/user/fleet", { ...form, fleetSize: form.fleetSize === "" ? null : Number(form.fleetSize) });
    if (res.ok) { onUserUpdate(res.data.user); toast.success("Fleet details saved"); } else toast.error(res.error || "Couldn't save");
    setSaving(false);
  };

  return (
    <GlassCard className="p-6">
      <h3 className="font-bold text-white mb-1">{isFleet ? "Fleet account" : "Run a fleet?"}</h3>
      <p className="text-slate-400 text-xs mb-4">{isFleet ? "Your company details appear on every GST invoice. You can hold one booking per vehicle, up to 25 at a time." : "Switch to a fleet account to book several vehicles at once and get invoices in your company's name."}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-[11px] text-slate-400">Company name<input value={form.companyName} onChange={set("companyName")} className={cls} style={st} /></label>
        <label className="text-[11px] text-slate-400">GSTIN (optional)<input value={form.gstin} onChange={set("gstin")} placeholder="27ABCDE1234F1Z5" className={cls + " font-mono"} style={st} />{bad && <span className="text-red-400">Not a valid GSTIN format</span>}</label>
        <label className="text-[11px] text-slate-400">Fleet type
          <select value={form.fleetType} onChange={set("fleetType")} className={cls} style={{ ...st, background: "rgba(30,40,60,1)" }}>
            <option value="bus">Bus operator</option><option value="staffTransport">Staff transport</option><option value="logistics">Trucks / logistics</option>
            <option value="lastMile">Last-mile delivery</option><option value="taxi">Taxi / ride-hailing</option><option value="other">Other</option>
          </select>
        </label>
        <label className="text-[11px] text-slate-400">Vehicles (approx.)<input type="number" min="1" value={form.fleetSize} onChange={set("fleetSize")} className={cls} style={st} /></label>
      </div>
      <div className="mt-4"><Btn onClick={save} loading={saving} disabled={form.companyName.trim().length < 2 || bad}>{isFleet ? "Save fleet details" : "Make this a fleet account"}</Btn></div>
    </GlassCard>
  );
};

export default FleetProfileCard;

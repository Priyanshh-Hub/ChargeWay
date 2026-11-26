import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { Btn } from '../ui/index';
import { BUSINESS_MODELS } from '../../config/businessModels';

const field = "w-full rounded-lg px-3 py-2 text-sm text-white outline-none border border-white/10 focus:border-[#22E07A]/60";
const fieldBg = { background: "rgba(255,255,255,0.05)" };
const MODE_TEXT = {
  self: "The owner runs the station themselves, so one account is both owner and manager.",
  own: "The owner has their own manager. That person gets a separate invitation and cannot see revenue.",
  chargeway: "A ChargeWay manager runs this station. Choose who below. The owner gets an invitation and sees the earnings.",
};

/**
 * Admin: turn an approved enquiry into real accounts and a draft station in one step.
 * Creates the owner (and manager) as invitations, plus an Offline + Pending station linked to both.
 */
const ConvertLeadModal = ({ lead, onClose, onDone }) => {
  const model = lead.interest === "other" ? "independent" : lead.interest;
  const mode = lead.managerMode || (["siteHost", "managed"].includes(model) ? "chargeway" : "self");
  const [managers, setManagers] = useState([]);
  const [f, setF] = useState({
    stationName: `${lead.entityName || lead.name}${lead.city ? ` (${lead.city})` : ""}`,
    address: [lead.city, lead.state].filter(Boolean).join(", "),
    lat: lead.location?.lat ?? "", lng: lead.location?.lng ?? "", managerId: "",
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  useEffect(() => { if (mode === "chargeway") api.get("/users").then(r => { if (r.ok) setManagers((r.data.users || []).filter(u => u.role === "Station Manager" && u.accountState !== "INVITED")); }); }, [mode]);
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));

  const go = async () => {
    setBusy(true);
    const res = await api.post(`/franchise-leads/${lead._id}/convert`, f);
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error || res.error || "Couldn't convert this enquiry");
    setResult(res.data); onDone?.();
  };

  const Person = ({ title, p }) => (
    <div className="rounded-xl border border-white/10 p-3 text-sm">
      <p className="text-slate-400 text-xs">{title}</p>
      <p className="text-white">{p.name} <span className="text-slate-500 text-xs">{p.email}</span></p>
      <p className="text-xs mt-1" style={{ color: p.existingAccount ? "#94a3b8" : p.emailSent ? "#22E07A" : "#fbbf24" }}>
        {p.existingAccount ? "Already has an account, no invitation needed" : p.emailSent ? "Invitation emailed (valid 48 hours)" : "Invitation created. Email isn't set up, so send them this link yourself:"}
      </p>
      {p.inviteUrl && <input readOnly value={p.inviteUrl} onFocus={e => e.target.select()} className={`${field} mt-1.5 text-xs`} style={fieldBg} aria-label={`${title} invitation link`} />}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.7)" }} role="dialog" aria-modal="true" aria-label="Convert enquiry to partner">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/10 p-6" style={{ background: "#0a1410" }}>
        {result ? (
          <div className="space-y-4" data-testid="convert-result">
            <h3 className="text-white text-xl">Partner set up</h3>
            <p className="text-sm text-slate-300">Draft station <b className="text-white">{result.station.name}</b> was created. It stays <b>Offline and Pending</b>, so nothing is bookable yet.</p>
            <Person title="Owner" p={result.owner} />
            {!result.sameUser && <Person title="Manager" p={result.manager} />}
            <p className="text-sm text-slate-300 rounded-xl border border-white/10 p-3">{result.next}</p>
            <div className="flex gap-3"><Btn onClick={onClose} className="px-6 py-2.5 text-sm">Done</Btn></div>
          </div>
        ) : (
          <div className="space-y-4">
            <div><h3 className="text-white text-xl">Convert to partner</h3>
              <p className="text-xs text-slate-400 mt-1">{BUSINESS_MODELS[model]?.label} · creates accounts and a draft station. Nothing goes live until you approve the station.</p></div>
            <div className="rounded-xl border border-white/10 p-3 text-sm space-y-1">
              <p><span className="text-slate-500">Owner:</span> <span className="text-white">{lead.name}</span> · {lead.email} · {lead.phone}{lead.entityType ? ` · ${lead.entityType}${lead.entityName ? `: ${lead.entityName}` : ""}` : ""}</p>
              <p><span className="text-slate-500">Manager:</span> <span className="text-white">{mode === "own" ? `${lead.managerName} · ${lead.managerPhone}${lead.managerEmail ? ` · ${lead.managerEmail}` : " · no email given"}` : mode === "self" ? "the owner" : "ChargeWay"}</span></p>
              <p className="text-[11px] text-slate-500 pt-1">{MODE_TEXT[mode]}</p>
            </div>
            <label className="block text-xs text-slate-400">Station name<input className={field} style={fieldBg} value={f.stationName} onChange={set("stationName")} /></label>
            <label className="block text-xs text-slate-400">Address<input className={field} style={fieldBg} value={f.address} onChange={set("address")} placeholder="Street, area, city" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-400">Latitude<input className={field} style={fieldBg} value={f.lat} onChange={set("lat")} inputMode="decimal" /></label>
              <label className="block text-xs text-slate-400">Longitude<input className={field} style={fieldBg} value={f.lng} onChange={set("lng")} inputMode="decimal" /></label>
            </div>
            {!lead.location?.lat && <p className="text-[11px] text-amber-300 -mt-2">The owner didn't drop a pin. Enter coordinates (for example from Google Maps).</p>}
            {mode === "chargeway" && (
              <label className="block text-xs text-slate-400">ChargeWay manager for this station
                <select className={field} style={{ ...fieldBg, background: "#0b1210" }} value={f.managerId} onChange={set("managerId")}>
                  <option value="">Choose a manager</option>
                  {managers.map(m => <option key={m._id} value={m._id}>{m.name} ({m.email})</option>)}
                </select>
                {managers.length === 0 && <span className="text-amber-300 text-[11px]">No active Station Manager accounts yet. Invite one from Admin → Stations first.</span>}
              </label>)}
            <div className="flex gap-3 pt-1"><Btn onClick={go} loading={busy} className="px-6 py-2.5 text-sm">Create accounts and draft station</Btn><button onClick={onClose} className="px-4 text-sm text-slate-400 hover:text-white">Cancel</button></div>
          </div>
        )}
      </div>
    </div>
  );
};
export default ConvertLeadModal;

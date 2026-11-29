import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../api/api';
import { GlassCard, Badge, Btn, Spinner, EmptyState } from '../ui/index';
import Icon from '../ui/Icon';
import { useEmailComposer, emailToast } from './EmailComposer';
import { useNavigate } from 'react-router-dom';
import { BUSINESS_MODELS } from '../../config/businessModels';
import ConvertLeadModal from './ConvertLeadModal';

// Lifecycle every enquiry moves through (Lead -> ... -> Operating). Closed = not proceeding.
const PIPELINE = ["New", "Contacted", "Qualified", "Site Evaluation", "Commercial Proposal", "Agreement", "Investment", "Installation", "Inspection", "Launch", "Operating", "Closed"];
const STATUS_FILTERS = ["All", ...PIPELINE];
const stageColor = (st) => st === "New" ? "yellow" : st === "Operating" ? "green" : st === "Closed" ? "red" : "blue";
const INTEREST_FILTERS = ["all", "franchise", "siteHost", "managed", "independent", "other"];
const interestLabel = (k) => k === "all" ? "All models" : k === "other" ? "Other" : (BUSINESS_MODELS[k]?.short || k);

// Franchise interest leads — see routes/franchiseLeads.js. These are
// people who registered interest in a future ChargeWay-provided turnkey
// station, not partner applications (that's AdminStations' Partner
// Applications panel) — a genuinely different pipeline, since there's no
// hardware to approve yet, just a contact to follow up with.
const AdminFranchiseLeads = () => {
  const navigate = useNavigate();
  // Hand the enquiry to Create Station (pre-filled); linking back happens when the station is created.
  const createStationFrom = (lead) => {
    const model = lead.interest === "other" ? "independent" : (lead.interest || "franchise");
    sessionStorage.setItem("cw_create_from_lead", JSON.stringify({ leadId: lead._id, name: `${lead.city ? lead.city + " " : ""}${BUSINESS_MODELS[model]?.short || ""} Station`.trim(), businessModel: model }));
    navigate("/admin/stations");
  };
  const [leads,   setLeads]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState("All");
  const [interestFilter, setInterestFilter] = useState("all");
  const [updating, setUpdating] = useState(null);
  const [converting, setConverting] = useState(null);
  const [selected, setSelected] = useState(null);

  const load = async () => {
    setLoading(true);
    const res = await api.get("/franchise-leads");
    if (res.ok) setLeads(res.data.leads || []);
    else toast.error(res.error || "Couldn't load franchise leads");
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const compose = useEmailComposer();
  const updateStatus = async (lead, status) => {
    if (status === lead.status) return;
    // Show the friendly draft first: send as-is, edit it, or move the stage without emailing.
    const choice = await compose({ event: "lead.stage", refId: lead._id, stage: status, title: `Move ${lead.name} to "${status}"`, confirmLabel: "Move & send email" });
    if (!choice) return;
    setUpdating(lead._id);
    const res = await api.put(`/franchise-leads/${lead._id}/status`, { status, email: choice.email });
    if (res.ok) {
      emailToast(res.data.email);
      setLeads(prev => prev.map(l => l._id === lead._id ? res.data.lead : l));
      if (selected?._id === lead._id) setSelected(res.data.lead);
      toast.success(`Marked as ${status}`);
    } else {
      toast.error(res.error || "Couldn't update status");
    }
    setUpdating(null);
  };

  const filtered = leads.filter(l => (filter === "All" || l.status === filter) && (interestFilter === "all" || (l.interest || "franchise") === interestFilter));

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-page text-white">
            Partner Enquiries <span className="text-slate-500 font-normal text-base">({filtered.length})</span>
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Franchise, Site Host and Managed Charging enquiries (and any other interest). Call or email them, and move each one through the pipeline as it progresses.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap w-full" role="group" aria-label="Filters">
          {INTEREST_FILTERS.map(f => (
            <button key={f} type="button" onClick={() => setInterestFilter(f)} aria-pressed={interestFilter === f}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all"
              style={{ background: interestFilter === f ? "rgba(45,212,191,0.18)" : "transparent", borderColor: interestFilter === f ? "rgba(45,212,191,0.5)" : "rgba(255,255,255,0.1)", color: interestFilter === f ? "#b9aef5" : "#94a3b8" }}>
              {interestLabel(f)}{f !== "all" ? ` (${leads.filter(l => (l.interest || "franchise") === f).length})` : ""}
            </button>
          ))}
          <span className="w-full" />
          {STATUS_FILTERS.map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={{
                background: filter === f ? "rgba(34,224,122,0.15)" : "rgba(255,255,255,0.03)",
                color: filter === f ? "#22E07A" : "#94a3b8",
              }}>
              {f} {f !== "All" && `(${leads.filter(l => l.status === f).length})`}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="mail" title="No leads here"
          subtitle={filter === "All" ? "No one has registered interest yet." : `No leads with status "${filter}".`} />
      ) : (
        <div className="space-y-3">
          {filtered.map(lead => (
            <GlassCard key={lead._id} className="p-5">
              <div className="flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-white font-semibold text-sm">{lead.name}</p>
                    <Badge color={stageColor(lead.status)}>{lead.status}</Badge>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(45,212,191,0.15)", color: "#b9aef5" }}>{interestLabel(lead.interest || "franchise")}</span>
                    {lead.siteType && <span className="text-[10px] text-slate-500">{lead.siteType}</span>}
                  </div>
                  <div className="flex items-center gap-4 mt-1.5 text-xs text-slate-400 flex-wrap">
                    <a href={`mailto:${lead.email}`} className="hover:text-[#22E07A] flex items-center gap-1">
                      <Icon name="mail" className="w-3 h-3" /> {lead.email}
                    </a>
                    <a href={`tel:${lead.phone}`} className="hover:text-[#22E07A]">📞 {lead.phone}</a>
                    {(lead.city || lead.state) && <span>📍 {[lead.city, lead.state].filter(Boolean).join(", ")}</span>}
                    {lead.investmentRange && <span className="cw-figure">💰 {lead.investmentRange}</span>}
                  </div>
                  {(lead.entityType || lead.managerMode) && (
                    <div className="mt-2 text-xs text-slate-300 space-y-0.5">
                      <p><span className="text-slate-500">Owner:</span> {lead.name}{lead.entityType ? ` (${lead.entityType}${lead.entityName ? `: ${lead.entityName}` : ""})` : ""}</p>
                      <p><span className="text-slate-500">Manager:</span> {lead.managerMode === "self" ? "the owner runs it" : lead.managerMode === "chargeway" ? "ChargeWay to appoint" : lead.managerMode === "own" ? `${lead.managerName} · ${lead.managerPhone}${lead.managerEmail ? ` · ${lead.managerEmail}` : ""}` : "not stated"}</p>
                      {(lead.landOwnership || lead.hasEquipment) && <p><span className="text-slate-500">Site:</span> land {lead.landOwnership || "n/a"}{lead.hasEquipment ? ` · chargers: ${lead.hasEquipment}` : ""}</p>}
                    </div>
                  )}
                  {(lead.format || lead.availableLoadKw != null || lead.parkingBays != null || lead.location?.lat != null) && (
                    <p className="text-slate-400 text-xs mt-2 flex flex-wrap gap-x-4 gap-y-1">
                      {lead.format && <span>Format: {lead.format}</span>}
                      {lead.availableLoadKw != null && <span>Spare load: {lead.availableLoadKw} kW</span>}
                      {lead.parkingBays != null && <span>Bays: {lead.parkingBays}</span>}
                      {lead.location?.lat != null && <a className="text-[#22E07A] hover:underline" target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${lead.location.lat}&mlon=${lead.location.lng}#map=16/${lead.location.lat}/${lead.location.lng}`}>View pin on map</a>}
                    </p>
                  )}
                  {lead.notes && <p className="text-slate-500 text-xs mt-2 italic">"{lead.notes}"</p>}
                  <p className="text-slate-600 text-[10px] mt-1.5">Submitted {new Date(lead.createdAt).toLocaleDateString()}</p>
                </div>
                <div className="flex gap-2 flex-shrink-0 items-center flex-wrap">
                  <label className="sr-only" htmlFor={`stage-${lead._id}`}>Stage for {lead.name}</label>
                  <select id={`stage-${lead._id}`} value={lead.status} disabled={updating === lead._id}
                    onChange={e => updateStatus(lead, e.target.value)}
                    className="px-3 py-2 rounded-lg text-xs text-white border border-white/15 outline-none"
                    style={{ background: "#0a1410" }}>
                    {PIPELINE.map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                  {lead.stationId
                    ? <span className="text-xs text-emerald-400">Station: {lead.stationId.name || "created"}</span>
                    : lead.status !== "Closed" && (<>
                        <Btn onClick={() => setConverting(lead)} className="text-xs px-3 py-2">Convert to partner</Btn>
                        <Btn variant="ghost" onClick={() => createStationFrom(lead)} className="text-xs px-3 py-2" title="Create only the station, by hand">Create station only</Btn>
                      </>)}
                  {PIPELINE.indexOf(lead.status) < PIPELINE.length - 2 && (
                    <Btn variant="outline" loading={updating === lead._id} className="text-xs px-3 py-2" title={`Move to: ${PIPELINE[PIPELINE.indexOf(lead.status) + 1]}`}
                      onClick={() => updateStatus(lead, PIPELINE[PIPELINE.indexOf(lead.status) + 1])}>
                      Next stage →
                    </Btn>
                  )}
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
      {converting && <ConvertLeadModal lead={converting} onClose={() => setConverting(null)} onDone={load} />}
    </div>
  );
};

export default AdminFranchiseLeads;

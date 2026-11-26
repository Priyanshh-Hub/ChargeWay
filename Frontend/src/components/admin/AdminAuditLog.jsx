import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Badge, Btn, Spinner, EmptyState } from '../ui/index';

// Read-only trail of admin/manager actions (password resets, suspensions,
// station approvals, refunds, agreements...). Entries are written by
// utils/audit.js on the server and cannot be edited from here.
const LIMITS = [50, 100, 200];
const colorFor = (action = "") =>
  /delete|reject|suspend|terminate/.test(action) ? "red"
  : /approve|create|activate|resolve/.test(action) ? "green"
  : /reset|status|update|reclass/.test(action) ? "yellow" : "blue";

const fmt = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const AdminAuditLog = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(50);
  const [q, setQ] = useState("");

  const load = async () => {
    setLoading(true);
    const res = await api.get(`/users/audit-log?limit=${limit}`);
    if (res.ok) setLogs(res.data.logs || []);
    else toast.error(res.error || "Couldn't load the audit log");
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [limit]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return logs;
    return logs.filter(l => [l.action, l.actorName, l.actorRole, l.targetType, l.details].some(v => (v || "").toLowerCase().includes(t)));
  }, [logs, q]);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-page text-white">Audit Log <span className="text-slate-500 font-normal text-base">({shown.length})</span></h2>
          <p className="text-slate-500 text-sm mt-1">Who did what on the platform. Read-only.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label className="sr-only" htmlFor="audit-search">Search audit log</label>
          <input id="audit-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search action, person, details"
            className="px-3 py-2 rounded-xl text-sm text-white bg-white/5 border border-white/10 focus:border-[#22E07A] outline-none w-64 max-w-full" />
          <label className="sr-only" htmlFor="audit-limit">Entries to load</label>
          <select id="audit-limit" value={limit} onChange={e => setLimit(Number(e.target.value))}
            className="px-3 py-2 rounded-xl text-sm text-white bg-[#0a1410] border border-white/10">
            {LIMITS.map(n => <option key={n} value={n}>Latest {n}</option>)}
          </select>
          <Btn onClick={load} variant="ghost" className="px-4 py-2 text-sm">Refresh</Btn>
        </div>
      </div>

      {loading ? <div className="py-16 flex justify-center"><Spinner /></div>
        : shown.length === 0 ? <EmptyState title="No entries" subtitle={q ? "Nothing matches your search." : "No admin actions have been recorded yet."} />
        : (
          <GlassCard className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-white/10">
                    <th className="py-3 px-4 font-medium">When</th>
                    <th className="py-3 px-4 font-medium">Who</th>
                    <th className="py-3 px-4 font-medium">Action</th>
                    <th className="py-3 px-4 font-medium">Target</th>
                    <th className="py-3 px-4 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(l => (
                    <tr key={l._id} className="border-b border-white/5 last:border-0 align-top">
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap">{fmt(l.createdAt)}</td>
                      <td className="py-3 px-4 text-white">{l.actorName}<span className="block text-xs text-slate-500">{l.actorRole}</span></td>
                      <td className="py-3 px-4"><Badge color={colorFor(l.action)}>{l.action}</Badge></td>
                      <td className="py-3 px-4 text-slate-300">{l.targetType || "—"}</td>
                      <td className="py-3 px-4 text-slate-300">{l.details || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        )}
    </div>
  );
};

export default AdminAuditLog;

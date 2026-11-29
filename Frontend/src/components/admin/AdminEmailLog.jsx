import React, { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { GlassCard, Badge, Btn, Spinner } from '../ui/index';

const KIND = { otp: "Verification code", auto: "Automatic", admin: "Admin message", system: "Account", test: "Test" };

/** Every email the platform tried to send, plus the delivery set-up and a one-click test. */
const AdminEmailLog = () => {
  const [log, setLog] = useState(null), [status, setStatus] = useState(null), [page, setPage] = useState(1), [kind, setKind] = useState("");
  const [testing, setTesting] = useState(false), [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ page, ...(kind && { kind }) });
    const [l, s] = await Promise.all([api.get(`/mail/log?${q}`), api.get("/mail/status")]);
    if (l.ok) setLog(l.data); else toast.error(l.error || "Couldn't load the email log");
    if (s.ok) setStatus(s.data);
  }, [page, kind]);
  useEffect(() => { load(); }, [load]);

  const test = async () => {
    setTesting(true);
    const r = await api.post("/mail/test", {});
    setTesting(false);
    if (!r.ok) return toast.error(r.error || "Test failed");
    const bad = [r.data.otp, r.data.updates].filter(x => !x.delivered);
    if (bad.length) toast.error(`Test failed: ${bad[0].error || "not delivered"}`, { duration: 8000 });
    else if (!r.data.channel.reachesRecipient) toast(`Both Formspree forms accepted the test, so check ${r.data.to}. Users are NOT emailed until you set up Brevo.`, { icon: "⚠️", duration: 9000 });
    else toast.success(`Test emails sent to ${r.data.to}`);
    load();
  };

  if (!log || !status) return <Spinner />;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div><h2 className="text-page text-white">Email log</h2><p className="text-slate-400 text-sm mt-1">Every verification code, update and admin message, and whether it went out.</p></div>
        <Btn onClick={test} loading={testing}>Send test emails to me</Btn>
      </div>

      <GlassCard className="p-5">
        <div className="flex items-start gap-3">
          <span className="text-xl" aria-hidden="true">{status.reachesRecipient ? "✅" : "⚠️"}</span>
          <div className="text-sm">
            <p className="text-white font-semibold">{status.reachesRecipient ? "Emails reach recipients' inboxes" : "Users are not being emailed yet"}</p>
            <p className="text-slate-400 mt-1">{status.note}</p>
            <p className="text-slate-500 text-xs mt-2">Channel: {status.smtp ? "Direct email (Brevo / SMTP)" : "Formspree only (delivers to you, the form owner)"}. {log.failedLast7Days > 0 && <span className="text-red-400">{log.failedLast7Days} failed in the last 7 days.</span>}</p>
          </div>
        </div>
      </GlassCard>

      <div className="flex gap-2 flex-wrap">
        {[["", "All"], ["admin", "Admin messages"], ["auto", "Automatic"], ["otp", "Codes"], ["test", "Tests"]].map(([k, l]) => (
          <button key={k} onClick={() => { setKind(k); setPage(1); }} className="px-3 py-1.5 rounded-lg text-xs font-medium border"
            style={{ borderColor: "rgba(255,255,255,0.1)", background: kind === k ? "rgba(34,224,122,0.15)" : "transparent", color: kind === k ? "#22E07A" : "#94a3b8" }}>{l}</button>))}
      </div>

      <GlassCard className="p-2 sm:p-4">
        {log.rows.length === 0 ? <p className="text-center text-slate-500 py-10 text-sm">No emails yet.</p> : (
          <ul className="divide-y divide-white/5">{log.rows.map(r => (
            <li key={r._id} className="py-3 px-2">
              <button className="w-full text-left" onClick={() => setOpen(open === r._id ? null : r._id)} aria-expanded={open === r._id}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0"><p className="text-white text-sm font-medium truncate">{r.subject}</p>
                    <p className="text-xs text-slate-500 truncate">{r.to} · {KIND[r.kind] || r.kind}{r.customised ? " · edited by admin" : ""}{r.sentBy?.name ? ` · by ${r.sentBy.name}` : ""}</p></div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {r.status === "sent" && !r.toRecipient && <Badge color="yellow">Not delivered to recipient</Badge>}
                    <Badge color={r.status === "sent" ? "green" : "red"}>{r.status === "sent" ? "Sent" : "Failed"}</Badge>
                    <span className="text-xs text-slate-500">{new Date(r.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              </button>
              {open === r._id && (
                <div className="mt-3 rounded-lg p-3 text-sm text-slate-300 whitespace-pre-wrap" style={{ background: "rgba(255,255,255,0.04)" }}>
                  {r.body || "(Verification codes are never stored.)"}
                  {r.error && <p className="text-red-400 text-xs mt-3 whitespace-normal">Error: {r.error}</p>}
                </div>
              )}
            </li>))}</ul>
        )}
      </GlassCard>

      {log.pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Btn variant="ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="px-3 py-1.5 text-xs">Previous</Btn>
          <span className="text-slate-400">Page {log.page} of {log.pages}</span>
          <Btn variant="ghost" disabled={page >= log.pages} onClick={() => setPage(p => p + 1)} className="px-3 py-1.5 text-xs">Next</Btn>
        </div>
      )}
    </div>
  );
};

export default AdminEmailLog;

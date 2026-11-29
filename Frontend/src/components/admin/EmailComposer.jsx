import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/api';
import { Modal, Btn, Spinner } from '../ui/index';

/**
 * Every admin action that tells somebody something (move an enquiry forward, approve a station,
 * pause an account, pay a statement...) first shows the draft email here.
 * The admin can send it as written, edit it, or apply the action without sending anything.
 *
 *   const compose = useEmailComposer();
 *   const choice = await compose({ event: "lead.stage", refId: lead._id, stage: "Qualified", title: "Move to Qualified" });
 *   if (!choice) return;                        // admin cancelled: do nothing
 *   api.put(url, { status, email: choice.email });   // email = { send:true, subject, body } | { send:false }
 */
const Ctx = createContext(null);
export const useEmailComposer = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useEmailComposer must be used inside <EmailComposerProvider>");
  return c;
};

// One consistent toast for the email part of an action's response.
export function emailToast(email) {
  if (!email || email.reason === "admin_skipped" || email.reason === "unchanged" || email.reason === "never_issued") return;
  if (email.reason === "no_recipient") return toast("No email address on file, so nothing was emailed.", { icon: "✉️" });
  if (email.sent && email.toRecipient) return toast.success("Email sent.");
  if (email.sent && !email.toRecipient) return toast("Saved to your Formspree inbox, but NOT delivered to the recipient (Brevo not set up). See Email log.", { icon: "⚠️", duration: 7000 });
  toast.error(`Email failed to send${email.error ? `: ${email.error}` : "."} See Email log.`, { duration: 7000 });
}

export const EmailComposerProvider = ({ children }) => {
  const [req, setReq] = useState(null);                  // { params, resolve }
  const compose = useCallback((params) => new Promise((resolve) => setReq({ params, resolve })), []);
  const close = (value) => { req?.resolve(value); setReq(null); };

  return (
    <Ctx.Provider value={compose}>
      {children}
      {req && <ComposerModal params={req.params} onDone={close} />}
    </Ctx.Provider>
  );
};

const ComposerModal = ({ params, onDone }) => {
  const { event, refId, stage, reason, title = "Send an update email", confirmLabel = "Apply & send email" } = params;
  const [state, setState] = useState({ loading: true, error: "" });
  const [draft, setDraft] = useState({ to: "", subject: "", body: "", channel: null });
  const [original, setOriginal] = useState({ subject: "", body: "" });

  useEffect(() => {
    let live = true;
    (async () => {
      const q = new URLSearchParams({ event, refId, ...(stage && { stage }), ...(reason && { reason }) });
      const res = await api.get(`/mail/draft?${q.toString()}`);
      if (!live) return;
      if (res.ok) {
        setDraft({ to: res.data.to, subject: res.data.subject, body: res.data.body, channel: res.data.channel });
        setOriginal({ subject: res.data.subject, body: res.data.body });
        setState({ loading: false, error: "" });
      } else setState({ loading: false, error: res.error || "Couldn't prepare the email." });
    })();
    return () => { live = false; };
  }, [event, refId, stage, reason]);

  const edited = draft.subject !== original.subject || draft.body !== original.body;
  const canSend = !state.loading && !state.error && draft.subject.trim() && draft.body.trim();

  return (
    <Modal open onClose={() => onDone(null)} title={title} maxWidth="max-w-2xl">
      {state.loading ? <Spinner /> : (
        <div className="space-y-3">
          {state.error ? (
            <p className="text-sm text-amber-300 rounded-lg p-3" style={{ background: "rgba(245,158,11,0.1)" }}>
              {state.error} You can still apply the change without an email.
            </p>
          ) : (
            <>
              <div className="text-xs text-slate-400">To: <span className="text-white font-medium">{draft.to}</span>
                {edited && <span className="ml-2 text-[#22E07A]">· edited by you</span>}</div>
              {draft.channel && !draft.channel.reachesRecipient && (
                <p className="text-xs text-amber-300 rounded-lg p-2.5" style={{ background: "rgba(245,158,11,0.1)" }}>
                  {draft.channel.note}
                </p>
              )}
              <div>
                <label htmlFor="mail-subject" className="block text-xs text-slate-400 mb-1">Subject</label>
                <input id="mail-subject" value={draft.subject} maxLength={200} onChange={e => setDraft(d => ({ ...d, subject: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm text-white border border-white/15" style={{ background: "#0a1410" }} />
              </div>
              <div>
                <label htmlFor="mail-body" className="block text-xs text-slate-400 mb-1">Message (a blank line starts a new paragraph)</label>
                <textarea id="mail-body" rows={12} value={draft.body} maxLength={5000} onChange={e => setDraft(d => ({ ...d, body: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm text-white border border-white/15 leading-relaxed" style={{ background: "#0a1410" }} />
              </div>
              {edited && (
                <button type="button" className="text-xs text-slate-400 hover:text-white underline"
                  onClick={() => setDraft(d => ({ ...d, subject: original.subject, body: original.body }))}>Reset to the suggested draft</button>
              )}
            </>
          )}
          <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
            <Btn variant="ghost" className="flex-1" onClick={() => onDone(null)}>Cancel</Btn>
            <Btn variant="ghost" className="flex-1" onClick={() => onDone({ email: { send: false } })}>Apply without email</Btn>
            {!state.error && <Btn className="flex-1" disabled={!canSend} onClick={() => onDone({ email: { send: true, subject: draft.subject.trim(), body: draft.body.trim() } })}>{confirmLabel}</Btn>}
          </div>
        </div>
      )}
    </Modal>
  );
};

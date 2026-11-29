/**
 * Glue between an admin ACTION and its email.
 *
 * Every admin action route accepts an optional `email` object in its body:
 *   email: { send: false }                       -> apply the action, send nothing
 *   email: { subject, body }                     -> send the admin's own wording
 *   (omitted)                                    -> send the default friendly draft
 * The Admin UI always shows the draft first (see Frontend EmailComposer), so "omitted"
 * only happens for API clients, and they still get the courtesy email.
 */
const { sendEmail } = require("./mailer");
const { buildDraft } = require("./emailDrafts");
const logger = require("./logger");

const clip = (v, n) => String(v ?? "").slice(0, n);

// The JWT carries only {id, role}, so look the admin's name up for the signature.
async function adminName(actor) {
  if (actor?.name) return actor.name;
  try { const u = await require("../models/User").findById(actor?.id || actor?._id).select("name").lean(); return u?.name; } catch { return undefined; }
}

async function notifyByAdminChoice({ actor, event, to, ctx = {}, choice, related = {} }) {
  try {
    if (!to) return { sent: false, skipped: true, reason: "no_recipient" };
    if (choice === false || choice?.send === false) return { sent: false, skipped: true, reason: "admin_skipped" };
    const draft = buildDraft(event, { adminName: await adminName(actor), ...ctx });
    if (!draft) return { sent: false, skipped: true, reason: "unknown_event" };
    const customSubject = clip(choice?.subject, 200).trim();
    const customBody = clip(choice?.body, 5000).trim();
    const customised = !!(customSubject || customBody) && (customSubject !== draft.subject || customBody !== draft.body);
    const result = await sendEmail({
      to, kind: "admin", event,
      subject: customSubject || draft.subject,
      text: customBody || draft.body,
      ctaLabel: draft.cta?.label, ctaUrl: draft.cta?.url,
      sentBy: actor?.id || actor?._id || null, related, customised,
    });
    return { sent: result.delivered, channel: result.channel, toRecipient: result.toRecipient, error: result.error };
  } catch (err) {
    logger.error({ err: err?.message, event }, "notifyByAdminChoice failed");
    return { sent: false, error: err?.message };
  }
}

// Courtesy mail that needs no admin involvement (receipts of enquiries, welcome, etc.).
function autoMail({ event, to, ctx = {}, related }) {
  if (!to) return Promise.resolve({ sent: false });
  const d = buildDraft(event, ctx);
  if (!d) return Promise.resolve({ sent: false });
  return sendEmail({ to, kind: "auto", event, subject: d.subject, text: d.body, ctaLabel: d.cta?.label, ctaUrl: d.cta?.url, related })
    .catch((err) => { logger.error({ err: err?.message, event }, "autoMail failed"); return { delivered: false }; });
}

module.exports = { notifyByAdminChoice, autoMail };

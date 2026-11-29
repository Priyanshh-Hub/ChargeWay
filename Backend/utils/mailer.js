/**
 * One place that sends email, whatever the channel.
 *
 *  1. Brevo HTTP API (BREVO_API_KEY): free 300/day, no domain needed, works over HTTPS port 443,
 *     so it works on Render's FREE plan (which BLOCKS SMTP ports 25/465/587).
 *  1b. SMTP (SMTP_*): works on paid hosts / your own PC only.
 *     Brevo or SMTP are the channels that can reach an arbitrary recipient.
 *  2. Formspree. A Formspree form emails the FORM OWNER (you). It can email the
 *     person who filled the form in only with the paid "Auto Response" plugin
 *     (Professional plan), and the free plan allows 50 submissions / month.
 *     So with Formspree alone, users will not receive their OTP or updates; you will.
 *
 * Routing:
 *   SMTP configured  -> send to the recipient via SMTP. Formspree gets a copy only if FORMSPREE_COPY=true.
 *   SMTP missing     -> Formspree. `toRecipient` is true only if you set FORMSPREE_AUTOREPLY=true
 *                       (i.e. you have enabled Auto Response on that form).
 *
 * Nothing here ever throws: callers get { delivered, channel, toRecipient, error }.
 */
const nodemailer = require("nodemailer");
const logger = require("./logger");

const OTP_FORM = () => (process.env.FORMSPREE_OTP_URL || "https://formspree.io/f/xyewazwg").trim();
const UPDATES_FORM = () => (process.env.FORMSPREE_UPDATES_URL || "https://formspree.io/f/xzerqzrb").trim();
const flag = (v) => String(v || "").toLowerCase() === "true";

const appUrl = () => process.env.APP_URL || "http://localhost:5173";
const fromAddress = () => process.env.EMAIL_FROM || "ChargeWay <no-reply@chargeway.app>";

let transporter, triedInit = false;
function getTransporter() {
  if (triedInit) return transporter;
  triedInit = true;
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return (transporter = null);
  transporter = nodemailer.createTransport({
    host: SMTP_HOST, port: Number(SMTP_PORT) || 587, secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  return transporter;
}
const smtpConfigured = () => !!getTransporter();
const brevoConfigured = () => !!(process.env.BREVO_API_KEY && (process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_FROM));
const directConfigured = () => brevoConfigured() || smtpConfigured();

function parseFrom() {
  const email = (process.env.BREVO_SENDER_EMAIL || "").trim();
  if (email) return { name: process.env.BREVO_SENDER_NAME || "ChargeWay", email };
  const m = String(process.env.EMAIL_FROM || "").match(/^\s*(?:"?([^"<]*)"?\s*)?<([^>]+)>\s*$/);
  return m ? { name: (m[1] || "ChargeWay").trim() || "ChargeWay", email: m[2].trim() } : { name: "ChargeWay", email: String(process.env.EMAIL_FROM || "").trim() };
}

async function sendViaBrevo({ to, subject, text, html }) {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", signal: ctrl.signal,
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: parseFrom(), to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    });
    if (res.ok) return { ok: true };
    let d = {}; try { d = await res.json(); } catch { /* empty */ }
    return { ok: false, error: `Brevo: ${d.message || res.status}` };
  } catch (err) { return { ok: false, error: err?.name === "AbortError" ? "Brevo timed out" : `Brevo: ${err?.message || "unreachable"}` }; }
  finally { clearTimeout(timer); }
}

const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Plain text (what the admin edits) -> safe HTML paragraphs. Bare URLs become links.
function textToHtml(text) {
  const link = (s) => s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0e9f6e">$1</a>');
  return String(text || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p style="margin:0 0 14px;line-height:1.6">${link(escapeHtml(p)).replace(/\n/g, "<br>")}</p>`).join("");
}

function brandedHtml({ bodyText, bigCode, ctaLabel, ctaUrl, footer }) {
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;padding:24px 12px">
  <div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
    <div style="background:linear-gradient(135deg,#12B5CB,#22E07A);padding:20px 28px"><span style="font-size:20px;font-weight:700;color:#04130d">⚡ ChargeWay</span></div>
    <div style="padding:28px">
      ${textToHtml(bodyText)}
      ${bigCode ? `<div style="margin:20px 0;text-align:center"><span style="display:inline-block;letter-spacing:10px;font-size:34px;font-weight:700;background:#ecfdf5;color:#065f46;padding:14px 22px;border-radius:12px">${escapeHtml(bigCode)}</span></div>` : ""}
      ${ctaUrl ? `<p style="margin:22px 0"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#22c55e;color:#04130d;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600">${escapeHtml(ctaLabel || "Open ChargeWay")}</a></p>` : ""}
    </div>
    <div style="padding:16px 28px;background:#f8fafc;font-size:12px;color:#64748b">${escapeHtml(footer || "You are receiving this because of activity on your ChargeWay account or enquiry.")}</div>
  </div></body></html>`;
}

async function postToFormspree(url, payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    let data = {};
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const msg = data?.error || (Array.isArray(data?.errors) ? data.errors.map((e) => e.message).join("; ") : "") || `Formspree replied ${res.status}`;
      return { ok: false, error: msg };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.name === "AbortError" ? "Formspree timed out" : (err?.message || "Formspree unreachable") };
  } finally { clearTimeout(timer); }
}

/**
 * deliver({ to, subject, text, html, form: "otp" | "updates", fields })
 * -> { delivered, channel: "smtp"|"formspree"|"none", toRecipient, error? }
 */
async function deliver({ to, subject, text, html, form = "updates", fields = {} }) {
  const url = form === "otp" ? OTP_FORM() : UPDATES_FORM();
  const formPayload = () => ({ email: to, _replyto: to, _subject: subject, subject, message: text, ...fields });
  let smtpError = null;

  if (brevoConfigured()) {
    const b = await sendViaBrevo({ to, subject, text, html });
    if (b.ok) {
      if (flag(process.env.FORMSPREE_COPY)) postToFormspree(url, formPayload()).catch(() => {});
      return { delivered: true, channel: "brevo", toRecipient: true };
    }
    smtpError = b.error;
    logger.error({ err: b.error }, "Brevo send failed");
  }

  if (smtpConfigured()) {
    try {
      await getTransporter().sendMail({ from: fromAddress(), to, subject, text, html });
      if (flag(process.env.FORMSPREE_COPY)) postToFormspree(url, formPayload()).catch(() => {});
      return { delivered: true, channel: "smtp", toRecipient: true };
    } catch (err) {
      smtpError = err?.message || "SMTP send failed";
      logger.error({ err: smtpError }, "SMTP send failed — falling back to Formspree");
    }
  }

  const r = await postToFormspree(url, formPayload());
  if (r.ok) return { delivered: true, channel: "formspree", toRecipient: flag(process.env.FORMSPREE_AUTOREPLY), ...(smtpError && { error: `SMTP failed (${smtpError}); sent via Formspree` }) };
  return { delivered: false, channel: "none", toRecipient: false, error: [smtpError, r.error].filter(Boolean).join(" | ") };
}

/**
 * sendEmail — build, deliver, and record in the MailLog.
 *   kind: "otp" | "auto" | "admin" | "system" | "test"
 */
async function sendEmail({ to, subject, text, kind = "auto", event, form, bigCode, ctaLabel, ctaUrl, footer, sentBy = null, related = {}, customised = false, fields = {} }) {
  const html = brandedHtml({ bodyText: text, bigCode, ctaLabel, ctaUrl, footer });
  const plain = bigCode ? `${text}\n\nYour code: ${bigCode}` : text;
  const result = await deliver({ to, subject, text: plain, html, form: form || (kind === "otp" ? "otp" : "updates"), fields: { kind, event, ...fields } });
  try {
    const MailLog = require("../models/MailLog");
    await MailLog.create({
      to, subject, body: kind === "otp" ? "" : text, kind, event,
      channel: result.channel, toRecipient: result.toRecipient,
      status: result.delivered ? "sent" : "failed", error: result.error,
      customised, sentBy, relatedType: related.type, relatedId: related.id ? String(related.id) : undefined,
    });
  } catch (err) { logger.warn({ err: err?.message }, "MailLog write failed"); }
  if (!result.delivered) logger.error({ to, kind, event, error: result.error }, "Email NOT delivered");
  return result;
}

module.exports = { sendEmail, deliver, smtpConfigured, brevoConfigured, directConfigured, textToHtml, brandedHtml, escapeHtml, appUrl, flag, OTP_FORM, UPDATES_FORM };

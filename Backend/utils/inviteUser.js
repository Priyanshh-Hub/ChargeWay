const crypto = require("crypto");
const User = require("../models/User");
const email = require("./email");
const logger = require("./logger");

const INVITE_TTL_HOURS = 48;
const hashToken = (raw) => crypto.createHash("sha256").update(raw).digest("hex");

// Creates (or re-issues) a Station Manager account as an INVITATION: the person sets their own password
// from a one-time link, so no password is ever seen by Admin. Same mechanism as POST /api/invitations.
//   - an existing ACTIVE Station Manager is reused as-is (nothing is sent)
//   - an existing account with any other role is refused, so a rider is never silently turned into a partner
async function inviteStationManager({ name, email: addr, phone, actor }) {
  const normalized = String(addr || "").trim().toLowerCase();
  if (!normalized) { const e = new Error("An email address is needed to invite this person."); e.status = 400; throw e; }
  const existing = await User.findOne({ email: normalized });
  if (existing && existing.accountState !== "INVITED") {
    if (existing.role !== "Station Manager") { const e = new Error(`${normalized} already has a ${existing.role} account, which can't also be a partner. Use a different email.`); e.status = 409; throw e; }
    return { user: existing, reused: true, emailSent: false, inviteUrl: null, expiresAt: null };
  }
  const rawToken = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + INVITE_TTL_HOURS * 3600000);
  const user = existing || new User({ name: String(name).trim(), email: normalized, role: "Station Manager" });
  user.name = String(name).trim() || user.name;
  user.role = "Station Manager";
  user.accountState = "INVITED";
  user.isVerified = true;
  if (phone && !user.phone) user.phone = phone;
  user.inviteTokenHash = hashToken(rawToken);
  user.inviteTokenExpires = expires;
  user.invitedBy = actor.id;
  user.invitedAt = new Date();
  await user.save();

  const inviteUrl = `${process.env.APP_URL || "http://localhost:5173"}/accept-invite?token=${rawToken}`;
  let sent = false;
  if (typeof email.sendInvitationEmail === "function") {
    try { sent = !!(await email.sendInvitationEmail(user, inviteUrl))?.sent; } catch (e) { logger.warn({ e }, "Invitation email failed to send (non-blocking)"); }
  }
  if (!sent) logger.info(`Invitation link for ${user.email}: ${inviteUrl}`);
  const dev = process.env.NODE_ENV !== "production";
  return { user, reused: false, emailSent: sent, inviteUrl: !sent && dev ? inviteUrl : null, expiresAt: expires };
}

module.exports = { inviteStationManager };

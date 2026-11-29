const express = require("express");
const crypto = require("crypto");
const User = require("../models/User");
const { verifyToken, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");
const email = require("../utils/email");
const logger = require("../utils/logger");

const router = express.Router();

// Invitation lifetime. The blueprint suggests 24–48 hours; 48 gives a
// real person a working day either side to act on it.
const INVITE_TTL_HOURS = 48;

// Only ever store a hash of the token — see models/User.js. This is the
// same one-way treatment as a password: the raw value lives only in the
// link handed to the invitee, so a database leak can't be replayed to
// take over a pending invitation.
const hashToken = (raw) => crypto.createHash("sha256").update(raw).digest("hex");

// POST /api/invitations — Admin invites a staff member (Station Manager
// by default). Replaces the old "generate a permanent password and read
// it out" flow, which the blueprint explicitly warns against.
router.post("/", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const { name, email: emailAddr, role } = req.body;
    if (!name?.trim() || !emailAddr?.trim()) {
      return res.status(400).json({ error: "Name and email are required." });
    }
    // Admin accounts are deliberately NOT invitable through this endpoint —
    // creating another Admin should be a conscious, separate action, not a
    // dropdown option on a routine staff invite.
    const inviteRole = role === "Station Manager" ? "Station Manager" : "Station Manager";

    const normalizedEmail = emailAddr.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing && existing.accountState !== "INVITED") {
      return res.status(409).json({ error: "An active account with this email already exists." });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);

    // Re-inviting someone whose invite lapsed just issues a fresh token on
    // the same record rather than erroring or creating a duplicate.
    const user = existing || new User({
      name: name.trim(),
      email: normalizedEmail,
      role: inviteRole,
    });
    user.name = name.trim();
    user.role = inviteRole;
    user.accountState = "INVITED";
    user.isVerified = true; // accepting the invite via emailed link proves the address
    user.inviteTokenHash = hashToken(rawToken);
    user.inviteTokenExpires = expires;
    user.invitedBy = req.user.id;
    user.invitedAt = new Date();
    await user.save();

    const inviteUrl = `${process.env.APP_URL || "http://localhost:5173"}/accept-invite?token=${rawToken}`;

    let sent = false;
    // email.sendInvitationEmail may not exist in older builds of
    // utils/email.js — treat a missing helper the same as "couldn't
    // send" rather than crashing the whole invite.
    if (typeof email.sendInvitationEmail === "function") {
      try {
        const result = await email.sendInvitationEmail(user, inviteUrl);
        sent = !!result?.sent;
      } catch (e) {
        logger.warn({ e }, "Invitation email failed to send (non-blocking)");
      }
    }

    await logAudit({ actor: req.user, action: "user.invite", targetType: "User", targetId: user._id, details: `Invited ${user.email} as ${inviteRole}` });

    const isDev = process.env.NODE_ENV !== "production";
    if (!sent) logger.info(`Invitation link for ${user.email}: ${inviteUrl}`);

    res.status(201).json({
      user: user.toSafeJSON(),
      emailSent: sent,
      // When SMTP isn't configured the admin still needs a way to deliver
      // the invite, so hand the link back to copy manually. Never exposed
      // in production, where a silent failure should be fixed properly
      // rather than worked around.
      ...((!sent && isDev) && { inviteUrl }),
      expiresAt: expires,
      message: sent
        ? "Invitation sent."
        : "Invitation created — email isn't configured, so share the link shown here.",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/invitations/verify?token=... — public. Lets the accept-invite
// page show who the invitation is for before asking for a password, and
// fail clearly on an expired/unknown link rather than after the user has
// typed one in.
router.get("/verify", async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ error: "Missing invitation token." });

    const user = await User.findOne({
      inviteTokenHash: hashToken(token),
      inviteTokenExpires: { $gt: new Date() },
      accountState: "INVITED",
    });
    if (!user) {
      return res.status(400).json({ error: "This invitation link is invalid or has expired. Ask an admin to send a new one.", code: "INVALID_INVITE" });
    }

    res.json({ valid: true, name: user.name, email: user.email, role: user.role });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/invitations/accept — public. Exchanges a valid one-time token
// for an active account with a password the invitee chooses themselves.
router.post("/accept", async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ error: "Token and a password are required." });
    { const problem = require("../middleware/validate").passwordProblem(password); if (problem) return res.status(400).json({ error: problem }); }

    const user = await User.findOne({
      inviteTokenHash: hashToken(token),
      inviteTokenExpires: { $gt: new Date() },
      accountState: "INVITED",
    });
    if (!user) {
      return res.status(400).json({ error: "This invitation link is invalid or has expired. Ask an admin to send a new one.", code: "INVALID_INVITE" });
    }

    user.password = password; // hashed exactly once by the pre-save hook
    user.accountState = "ACTIVE";
    // Burn the token so the link can never be reused.
    user.inviteTokenHash = null;
    user.inviteTokenExpires = null;
    await user.save();

    res.json({ message: "Account activated. You can now log in.", email: user.email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

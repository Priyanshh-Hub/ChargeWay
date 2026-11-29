const express = require("express");
const FranchiseLead = require("../models/FranchiseLead");
const User = require("../models/User");
const { verifyToken, requireRole } = require("../middleware/auth");
const { createNotification } = require("../utils/notify");
const { notifyByAdminChoice, autoMail } = require("../utils/adminMail");
const { franchiseLeadLimiter } = require("../middleware/rateLimiter");
const mongoose = require("mongoose");
const { LEAD_STAGES } = require("../models/FranchiseLead");
const INTERESTS = ["franchise", "siteHost", "managed", "independent", "other"];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

// Optional number: undefined when blank/invalid/out of range, never NaN.
const numIn = (v, lo, hi) => { if (v === "" || v == null) return undefined; const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined; };

const router = express.Router();

// POST /api/franchise-leads — public, no auth. This is a LEAD, not an
// application or an order: ChargeWay doesn't manufacture or sell
// charging hardware yet (see the disclosure on the /partner page this
// feeds), so nothing here promises installation, pricing, or a timeline.
router.post("/", franchiseLeadLimiter, async (req, res) => {
  try {
    const name = clean(req.body.name, 100);
    const phone = clean(req.body.phone, 20);
    const email = clean(req.body.email, 150);
    if (!name || !phone || !email) {
      return res.status(400).json({ error: "Name, phone, and email are required." });
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) {
      return res.status(400).json({ error: "Enter a valid phone number (10 digits)." });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }

    // Who runs the station day to day. Which choices are valid depends on the model:
    //   independent / franchise: the owner themselves, or their own manager (franchise may also ask ChargeWay to appoint one)
    //   siteHost / managed: ChargeWay operates, so the manager is ChargeWay's.
    const interest = INTERESTS.includes(req.body.interest) ? req.body.interest : "franchise";
    const allowed = interest === "independent" ? ["self", "own"] : interest === "franchise" ? ["self", "own", "chargeway"] : ["chargeway"];
    const managerMode = allowed.includes(req.body.managerMode) ? req.body.managerMode : allowed[0];
    let managerName = "", managerPhone = "", managerEmail = "";
    if (managerMode === "own") {
      managerName = clean(req.body.managerName, 100); managerPhone = clean(req.body.managerPhone, 20); managerEmail = clean(req.body.managerEmail, 150);
      if (!managerName) return res.status(400).json({ error: "Enter your manager's name, or choose another option." });
      const md = managerPhone.replace(/\D/g, "");
      if (md.length < 10 || md.length > 13) return res.status(400).json({ error: "Enter a valid phone number for your manager." });
      if (managerEmail && !EMAIL_RE.test(managerEmail)) return res.status(400).json({ error: "Enter a valid email address for your manager." });
    }
    if (req.body.consent !== true) return res.status(400).json({ error: "Please agree to be contacted so we can respond to your enquiry." });

    const lead = await FranchiseLead.create({
      entityType: ["Individual", "Company", "Partnership", "Trust / Society"].includes(req.body.entityType) ? req.body.entityType : "",
      entityName: clean(req.body.entityName, 120),
      managerMode, managerName, managerPhone, managerEmail: managerEmail.toLowerCase(),
      landOwnership: ["Own", "Lease", "Family / joint", "Other"].includes(req.body.landOwnership) ? req.body.landOwnership : "",
      hasEquipment: ["No", "Yes: AC", "Yes: DC", "Yes: both"].includes(req.body.hasEquipment) ? req.body.hasEquipment : "",
      consent: true,
      name, phone, email: email.toLowerCase(),
      state: clean(req.body.state, 80),
      city: clean(req.body.city, 80),
      investmentRange: clean(req.body.investmentRange, 60),
      siteType: clean(req.body.siteType, 60),
      notes: clean(req.body.notes, 1000),
      format: clean(req.body.format, 30),
      availableLoadKw: numIn(req.body.availableLoadKw, 0, 100000),
      parkingBays: numIn(req.body.parkingBays, 0, 10000),
      location: (numIn(req.body.location?.lat, -90, 90) != null && numIn(req.body.location?.lng, -180, 180) != null)
        ? { lat: numIn(req.body.location.lat, -90, 90), lng: numIn(req.body.location.lng, -180, 180) } : undefined,
      interest,
    });

    // Fire-and-forget — every Admin gets notified a new lead came in,
    // same non-blocking pattern used for partner applications.
    User.find({ role: "Admin" }).select("_id").then(admins => {
      admins.forEach(a => createNotification(a._id, "partner_application_submitted",
        `New ${lead.interest === "siteHost" ? "site host" : lead.interest === "managed" ? "managed-charging" : lead.interest} enquiry from ${lead.name} (${lead.city || "location not given"}).`));
    }).catch(() => {});

    // Courtesy receipt to the person who enquired (non-blocking).
    autoMail({ event: "lead.received", to: lead.email, ctx: { name: lead.name, city: lead.city, interest: lead.interest }, related: { type: "FranchiseLead", id: lead._id } });

    res.status(201).json({ message: "Thanks — we've got your details and will reach out as this expands." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/franchise-leads — Admin only.
router.get("/", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    const filter = {};
    if (LEAD_STAGES.includes(req.query.status)) filter.status = req.query.status;
    if (INTERESTS.includes(req.query.interest)) filter.interest = req.query.interest;
    const leads = await FranchiseLead.find(filter).populate("stationId", "name").sort({ createdAt: -1 });
    res.json({ leads });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/franchise-leads/:id/status — Admin only, simple pipeline tracking.
// PUT /api/franchise-leads/:id/link-station — Admin: this enquiry became that station.
router.put("/:id/link-station", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id) || !mongoose.Types.ObjectId.isValid(req.body.stationId)) return res.status(400).json({ error: "Invalid id." });
    const station = await require("../models/Station").findById(req.body.stationId).select("name");
    if (!station) return res.status(404).json({ error: "Station not found." });
    const lead = await FranchiseLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ error: "Enquiry not found." });
    lead.stationId = station._id;
    // Creating the station means launch is under way (don't move a lead that is already further along).
    if (LEAD_STAGES.indexOf(lead.status) < LEAD_STAGES.indexOf("Launch") && lead.status !== "Closed") lead.status = "Launch";
    await lead.save();
    await require("../utils/audit").logAudit({ actor: req.user, action: "lead.link_station", targetType: "FranchiseLead", targetId: lead._id, details: `${lead.name} → ${station.name}` });
    res.json({ lead });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put("/:id/status", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid lead id." });
    if (!LEAD_STAGES.includes(req.body.status)) {
      return res.status(400).json({ error: "Invalid status." });
    }
    const before = await FranchiseLead.findById(req.params.id).select("status");
    if (!before) return res.status(404).json({ error: "Lead not found" });
    const lead = await FranchiseLead.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    // Tell the enquirer their enquiry moved (admin may edit or skip the draft in the UI).
    let email = { sent: false, skipped: true, reason: "unchanged" };
    if (before.status !== req.body.status) {
      const station = lead.stationId ? await require("../models/Station").findById(lead.stationId).select("name").lean() : null;
      email = await notifyByAdminChoice({ actor: req.user, event: "lead.stage", to: lead.email, choice: req.body.email,
        ctx: { name: lead.name, city: lead.city, interest: lead.interest, stage: lead.status, stationName: station?.name, reason: req.body.reason },
        related: { type: "FranchiseLead", id: lead._id } });
    }
    res.json({ lead, email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/franchise-leads/:id/convert (Admin)
// Turns an enquiry into a real partner set-up in one step:
//   1. the OWNER's account (invited, or reused if they already are a Station Manager)
//   2. the MANAGER's account: the owner themselves, the owner's own manager (invited), or a ChargeWay manager chosen here
//   3. a DRAFT station linked to both: Offline and Pending, so nothing is bookable until Admin adds chargers and approves it
// Everything is validated before anything is created; running it twice is refused.
router.post("/:id/convert", verifyToken, requireRole("Admin"), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid enquiry." });
    const Station = require("../models/Station"), User = require("../models/User");
    const { inviteStationManager } = require("../utils/inviteUser");
    const { isModel, networkTypeFor } = require("../utils/businessModels");
    const { logAudit } = require("../utils/audit");

    const lead = await FranchiseLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ error: "Enquiry not found." });
    if (lead.stationId || lead.convertedAt) return res.status(409).json({ error: "This enquiry has already been converted." });
    if (lead.status === "Closed") return res.status(400).json({ error: "This enquiry is closed. Reopen it first." });
    const model = lead.interest === "other" ? "independent" : lead.interest;
    if (!isModel(model)) return res.status(400).json({ error: "Unknown partnership model on this enquiry." });

    const stationName = clean(req.body.stationName, 120), address = clean(req.body.address, 250);
    const lat = Number(req.body.lat ?? lead.location?.lat), lng = Number(req.body.lng ?? lead.location?.lng);
    if (!stationName) return res.status(400).json({ error: "Give the station a name." });
    if (!address) return res.status(400).json({ error: "Enter the station address." });
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) return res.status(400).json({ error: "Enter valid coordinates, or ask the owner to drop a pin." });

    // The manager rules mirror the enquiry form: siteHost / managed are always ChargeWay-operated.
    const mode = (lead.managerMode || (["siteHost", "managed"].includes(model) ? "chargeway" : "self"));
    let chargewayManager = null;
    if (mode === "chargeway") {
      if (!mongoose.Types.ObjectId.isValid(req.body.managerId)) return res.status(400).json({ error: "Choose the ChargeWay manager who will run this station." });
      chargewayManager = await User.findById(req.body.managerId);
      if (!chargewayManager || chargewayManager.role !== "Station Manager") return res.status(400).json({ error: "The chosen manager must be a Station Manager account." });
    }
    if (mode === "own" && !lead.managerEmail) return res.status(400).json({ error: "The owner didn't give their manager's email, so no invitation can be sent. Add it to the enquiry or choose another option." });

    // Safe to create things now.
    const owner = await inviteStationManager({ name: lead.name, email: lead.email, phone: lead.phone, actor: req.user });
    let manager = owner;
    if (mode === "own") manager = await inviteStationManager({ name: lead.managerName, email: lead.managerEmail, phone: lead.managerPhone, actor: req.user });
    else if (mode === "chargeway") manager = { user: chargewayManager, reused: true, emailSent: false, inviteUrl: null };

    const sameUser = String(owner.user._id) === String(manager.user._id);
    const station = await Station.create({
      name: stationName, address, lat, lng,
      status: "Offline", approvalStatus: "Pending",
      businessModel: model, networkType: networkTypeFor(model),
      managerId: manager.user._id, ownerId: sameUser ? null : owner.user._id,
      chargers: [],
    });

    lead.stationId = station._id; lead.ownerUserId = owner.user._id; lead.managerUserId = manager.user._id; lead.convertedAt = new Date();
    if (LEAD_STAGES.indexOf(lead.status) < LEAD_STAGES.indexOf("Agreement")) lead.status = "Agreement";
    await lead.save();
    await logAudit({ actor: req.user, action: "lead.convert", targetType: "FranchiseLead", targetId: lead._id, details: `${lead.name} → owner ${owner.user.email}, manager ${manager.user.email}, station "${station.name}" (draft)` });

    const brief = (x) => ({ id: x.user._id, name: x.user.name, email: x.user.email, existingAccount: !!x.reused, emailSent: !!x.emailSent, inviteUrl: x.inviteUrl || null });
    res.status(201).json({ station: { _id: station._id, name: station.name }, owner: brief(owner), manager: brief(manager), sameUser,
      next: "Open Admin → Stations, add the chargers and set pricing, then approve the station so it goes live." });
  } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
});

module.exports = router;

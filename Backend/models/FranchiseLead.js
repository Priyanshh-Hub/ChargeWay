const mongoose = require("mongoose");

// ChargeWay does not manufacture or sell charging hardware today — this
// is intentionally a LEAD capture, not an order or an application into a
// program that doesn't exist yet. See routes/franchiseLeads.js for the
// exact honest framing shown to the person submitting this.
// Franchise setup pipeline (and the early/terminal states around it).
const LEAD_STAGES = ["New", "Contacted", "Qualified", "Site Evaluation", "Commercial Proposal", "Agreement", "Investment", "Installation", "Inspection", "Launch", "Operating", "Closed"];

const FranchiseLeadSchema = new mongoose.Schema({
  name:  { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  state: { type: String, trim: true },
  city:  { type: String, trim: true },
  investmentRange: { type: String, trim: true }, // self-selected band, informational only
  siteType: { type: String, trim: true }, // Highway, Mall, Office, Fleet Hub, Residential, Other
  notes: { type: String, trim: true, maxlength: 1000 },
  // Site details from the Franchise page (all optional, self-reported).
  // Owner vs manager. `name` is the OWNER of the site/station.
  entityType: { type: String, enum: ["Individual", "Company", "Partnership", "Trust / Society", ""], default: "" },
  entityName: { type: String, trim: true, maxlength: 120 },        // registered business name, if not an individual
  managerMode: { type: String, enum: ["self", "own", "chargeway", ""], default: "" },   // who runs it day to day
  managerName: { type: String, trim: true, maxlength: 100 },       // only when managerMode = "own"
  managerPhone: { type: String, trim: true, maxlength: 20 },
  managerEmail: { type: String, trim: true, maxlength: 150 },
  landOwnership: { type: String, enum: ["Own", "Lease", "Family / joint", "Other", ""], default: "" },
  hasEquipment: { type: String, enum: ["No", "Yes: AC", "Yes: DC", "Yes: both", ""], default: "" },
  consent: { type: Boolean, default: false },
  format: { type: String, trim: true, maxlength: 30 },           // Entry / Essential / Plus / Flagship / Not sure
  availableLoadKw: { type: Number, min: 0, max: 100000 },
  parkingBays: { type: Number, min: 0, max: 10000 },
  location: { lat: { type: Number, min: -90, max: 90 }, lng: { type: Number, min: -180, max: 180 } },
  // Which of the five models the person is interested in.
  // The station this enquiry became (set when Admin creates it from the enquiry).
  stationId: { type: mongoose.Schema.Types.ObjectId, ref: "Station", default: null },
  interest: { type: String, enum: ["franchise", "siteHost", "managed", "independent", "other"], default: "franchise", index: true },
  // Lifecycle. "Contacted" and "Closed" are the original values, kept so
  // existing records stay valid.
  ownerUserId:   { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },   // set when converted to a partner
  managerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  convertedAt:   { type: Date, default: null },
  status: { type: String, enum: LEAD_STAGES, default: "New", index: true },
}, { timestamps: true });

module.exports = mongoose.model("FranchiseLead", FranchiseLeadSchema);
module.exports.LEAD_STAGES = LEAD_STAGES;

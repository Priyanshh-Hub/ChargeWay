// The FIVE Chargeway business models — the only top-level models in the
// product (mirrors Backend/utils/businessModels.js; keep keys in sync).
// Everything else — role, permission, ownership, operation, site
// relationship, contract — is a property of a model, never a sixth model.
//
// Never scatter `if (type === "x")` checks through components. Ask the
// capability instead: capsFor(station).seesTechnicalControls, etc.
//
// Capabilities are written from the point of view of the EXTERNAL party on
// that station (partner / franchisee / site host / owner). For "owned" the
// party is Chargeway Operations itself.

export const MODEL_KEYS = ["owned", "independent", "franchise", "siteHost", "managed"];

export const BUSINESS_MODELS = {
  owned: {
    key: "owned", label: "Chargeway Owned & Operated", short: "Owned",
    customerLabel: "Chargeway Owned",
    statement: "Chargeway owns it. Chargeway runs it.",
    audience: "Chargeway Operations",
    selfServe: false,
    relationship: { assetOwner: "Chargeway", siteOwner: "Chargeway or landlord", operator: "Chargeway", brand: "Chargeway", pricingOwner: "Chargeway", maintenance: "Chargeway", settlement: "No external settlement — Chargeway keeps station revenue" },
    caps: { ownsAsset: true, operatesAsset: true, controlsPricing: true, seesSettlement: false, seesTechnicalControls: true, seesBrandCompliance: false, receivesRevenueShare: false },
    shareLabel: "Chargeway revenue", feeLabel: "—",
    color: "#22E07A",
  },
  independent: {
    key: "independent", label: "Independent Partner", short: "Independent",
    customerLabel: "Chargeway Partner",
    statement: "I run the station. Chargeway brings the network.",
    audience: "Charge point operators and businesses with their own chargers",
    selfServe: true,
    pitch: "You own and operate your chargers. Chargeway gives you discovery, reservations, PIN check-in and payment collection, for an agreed commission.",
    earn: "Charging revenue minus Chargeway's agreed commission. The rider's platform fee is never taken from your share.",
    next: "Apply online. Every station is reviewed by an Admin before it goes live.",
    relationship: { assetOwner: "Partner", siteOwner: "Partner", operator: "Partner", brand: "Partner (listed on Chargeway)", pricingOwner: "Partner, within platform rules", maintenance: "Partner", settlement: "Revenue minus Chargeway commission" },
    caps: { ownsAsset: true, operatesAsset: true, controlsPricing: true, seesSettlement: true, seesTechnicalControls: true, seesBrandCompliance: false, receivesRevenueShare: true },
    shareLabel: "Partner share", feeLabel: "Chargeway commission",
    color: "#2DD4BF",
  },
  franchise: {
    key: "franchise", label: "Chargeway Franchise", short: "Franchise",
    customerLabel: "Chargeway Franchise",
    statement: "I operate the business, but I operate it as Chargeway.",
    audience: "Investors and operators who want a Chargeway-branded charging business",
    selfServe: false,
    pitch: "You invest in and operate a Chargeway-branded station under Chargeway's commercial, operational and brand standards.",
    earn: "Your agreed share of revenue, less Chargeway's royalty and other contractual items. Any payback figure is an estimate, never a guarantee.",
    next: "Register interest. We take qualified enquiries through site evaluation, a commercial proposal and an agreement.",
    relationship: { assetOwner: "Franchisee", siteOwner: "Franchisee or landlord", operator: "Franchisee", brand: "Chargeway", pricingOwner: "Chargeway rules, franchisee operates", maintenance: "Franchisee, to Chargeway standards", settlement: "Agreed share minus Chargeway royalty" },
    caps: { ownsAsset: true, operatesAsset: true, controlsPricing: false, seesSettlement: true, seesTechnicalControls: true, seesBrandCompliance: true, receivesRevenueShare: true },
    shareLabel: "Franchisee share", feeLabel: "Chargeway royalty",
    color: "#22E07A",
  },
  siteHost: {
    key: "siteHost", label: "Site Host / Revenue Share", short: "Site Host",
    customerLabel: "Chargeway Site",
    statement: "You provide the location. Chargeway builds and operates the charging. You earn from the site.",
    audience: "Mall, hotel, office, parking and property owners",
    selfServe: false,
    pitch: "You provide the space. If the site qualifies, Chargeway installs and operates the chargers under a commercial agreement, and you earn a share of the charging revenue.",
    earn: "An agreed share of eligible charging revenue. No hardware, no day-to-day operations.",
    next: "Register interest. We evaluate the site first; nothing is installed without an agreement.",
    relationship: { assetOwner: "Chargeway", siteOwner: "Site host", operator: "Chargeway", brand: "Chargeway", pricingOwner: "Chargeway", maintenance: "Chargeway", settlement: "Site host's agreed revenue share" },
    caps: { ownsAsset: false, operatesAsset: false, controlsPricing: false, seesSettlement: true, seesTechnicalControls: false, seesBrandCompliance: false, receivesRevenueShare: true },
    shareLabel: "Site host share", feeLabel: "Chargeway share",
    color: "#10b981",
  },
  managed: {
    key: "managed", label: "Managed Charging Partner", short: "Managed",
    customerLabel: "Managed by Chargeway",
    statement: "You own the infrastructure. Chargeway runs it for you.",
    audience: "Asset owners who want the income without running the operation",
    selfServe: false,
    pitch: "You own the chargers; Chargeway operates the charging business for you: monitoring, pricing, customer support and maintenance coordination.",
    earn: "Revenue less Chargeway's management fee, as defined in your contract (a revenue share, fixed fee, per-kWh fee or a mix).",
    next: "Register interest. We review the assets and propose a management agreement.",
    relationship: { assetOwner: "Partner", siteOwner: "Partner or landlord", operator: "Chargeway", brand: "Chargeway", pricingOwner: "Chargeway, per contract", maintenance: "Chargeway coordinates", settlement: "Revenue minus Chargeway management fee" },
    caps: { ownsAsset: true, operatesAsset: false, controlsPricing: false, seesSettlement: true, seesTechnicalControls: false, seesBrandCompliance: false, receivesRevenueShare: true },
    shareLabel: "Partner earnings", feeLabel: "Chargeway management fee",
    color: "#38bdf8",
  },
};

export const getModel = (key) => BUSINESS_MODELS[key] || BUSINESS_MODELS.owned;

// Station -> its model key. Older records only have the Owned/Partner flag.
export const modelKeyOf = (station) =>
  station?.businessModel && BUSINESS_MODELS[station.businessModel]
    ? station.businessModel
    : station?.networkType === "Partner" ? "independent" : "owned";

export const modelOf = (station) => getModel(modelKeyOf(station));
export const capsFor = (station) => modelOf(station).caps;

// The subtle label riders see (they never need to learn the five models).
export const customerLabelFor = (station) => modelOf(station).customerLabel;

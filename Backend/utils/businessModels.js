// The FIVE Chargeway business models — the ONLY top-level models in the
// product. Everything else (role, permission, ownership, operation, site
// relationship, contract) is expressed as a property of one of these, never
// as a sixth model.
//
//   owned        Chargeway owns the asset and operates the station.
//   independent  Partner owns + partner operates.   ("I run it, Chargeway brings the network")
//   franchise    Franchisee invests + operates it AS Chargeway (brand standards).
//   siteHost     Site host provides location; Chargeway invests + operates.
//   managed      Partner owns the asset; Chargeway operates it for them.
//
// The frontend mirrors this in Frontend/src/config/businessModels.js — keep
// the keys in sync (see the check in the test notes).
//
// `networkType` is the legacy Owned/Partner flag used by the booking and
// settlement engine. It really means "does a third party share this
// station's revenue?" — so it is DERIVED from the business model, which
// keeps settlement/pricing working unchanged.
const MODELS = {
  owned:       { label: "Chargeway Owned & Operated", networkType: "Owned",   controlsPricing: true  },
  independent: { label: "Independent Partner",        networkType: "Partner", controlsPricing: true  },
  franchise:   { label: "Chargeway Franchise",        networkType: "Partner", controlsPricing: false },
  siteHost:    { label: "Site Host / Revenue Share",  networkType: "Partner", controlsPricing: false },
  managed:     { label: "Managed Charging Partner",   networkType: "Partner", controlsPricing: false },
};
const KEYS = Object.keys(MODELS);
const isModel = (k) => KEYS.includes(k);
const networkTypeFor = (k) => (MODELS[k] ? MODELS[k].networkType : "Owned");
// Stations created before business models existed.
const modelFromLegacyNetwork = (networkType) => (networkType === "Partner" ? "independent" : "owned");

// May the station's own manager change prices? (Admin always can.) For
// Franchise / Site Host / Managed stations pricing is Chargeway's call.
const controlsPricing = (k) => !!(MODELS[k] && MODELS[k].controlsPricing);

module.exports = { controlsPricing, MODELS, KEYS, isModel, networkTypeFor, modelFromLegacyNetwork };

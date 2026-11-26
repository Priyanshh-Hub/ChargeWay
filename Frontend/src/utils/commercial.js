// Commercial transparency: turn a settlement row into an explainable
// waterfall. Every figure is derived from what the server actually settled;
// NO percentage is hard-coded here — the share shown is computed from the
// real numbers, so it follows each station's own agreement.
//
//   Customer paid
//   − Platform fee                 (paid by the rider; Chargeway's; never from the partner's share)
//   ± Pricing adjustments          (UPI discount / cash surcharge; settled by Chargeway)
//   = Energy revenue
//   − Chargeway {commission | royalty | management fee | share}
//   = {Partner | Franchisee | Site host | Partner} share
import { getModel } from '../config/businessModels';

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function buildWaterfall(modelKey, t = {}) {
  const m = getModel(modelKey);
  const gross = r2(t.grossRevenue);
  const platformFees = r2(t.platformFees);
  const commission = r2(t.chargewayCommission);
  const share = r2(t.partnerPayout);
  const energyRevenue = r2(commission + share);
  // Whatever is left between "customer paid" and "energy revenue" after the
  // platform fee is the net UPI discount / cash surcharge.
  const adjustments = r2(gross - platformFees - energyRevenue);
  const pct = energyRevenue > 0 ? r2((commission / energyRevenue) * 100) : null;

  const steps = [
    { id: "paid",   label: "Customer paid",  value: gross, kind: "total", note: `${t.sessions || 0} completed, paid session${t.sessions === 1 ? "" : "s"}` },
    { id: "fee",    label: "Rider platform fee", value: -platformFees, kind: "deduction", note: "Paid by the rider. Never taken from your share." },
  ];
  // adjustments < 0: the rider paid LESS than energy + fee (UPI discount), so it is added back.
  // adjustments > 0: the rider paid MORE (cash surcharge), so it is taken out.
  if (adjustments !== 0) steps.push({ id: "adj", label: adjustments > 0 ? "Cash surcharge (paid by rider)" : "UPI discount (given to rider)", value: -adjustments, kind: "deduction", note: "Settled by Chargeway; it never changes your share." });
  steps.push(
    { id: "energy", label: "Energy revenue", value: energyRevenue, kind: "subtotal", note: "What the settlement is calculated on" },
    { id: "cut",    label: m.feeLabel === "—" ? "Chargeway share" : m.feeLabel, value: -commission, kind: "deduction", note: pct != null ? `${pct}% of energy revenue, from your agreement` : "Per your agreement" },
    { id: "share",  label: m.shareLabel, value: share, kind: "result", note: "Your settlement amount" },
  );
  return { steps, gross, platformFees, adjustments, energyRevenue, commission, share, pct };
}

// Payback is an ESTIMATE from the real recent share and an investment figure
// the franchisee types in. Never a guarantee, never shown without that label.
export function estimatePayback({ investment, periodShare, periodDays }) {
  const inv = Number(investment), share = Number(periodShare), days = Number(periodDays);
  if (!(inv > 0) || !(share > 0) || !(days > 0)) return null;
  const monthly = (share / days) * 30;
  return { monthly: r2(monthly), months: Math.ceil(inv / monthly) };
}

import React from 'react';
import { buildWaterfall } from '../../utils/commercial';

const inr = (n, signed = false) => `${n < 0 ? "−" : signed && n > 0 ? "+" : ""}₹${Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Explains one settlement: where the customer's money went, line by line.
// Used wherever a partner / franchisee / site host / owner sees earnings.
const Waterfall = ({ modelKey, totals, title = "How this settlement is calculated" }) => {
  const w = buildWaterfall(modelKey, totals);
  if (!totals || !(totals.sessions > 0)) {
    return <p className="text-sm text-slate-400">No completed, paid sessions in this period yet — nothing to settle.</p>;
  }
  return (
    <section aria-label={title} data-testid="waterfall">
      <h4 className="text-sm font-bold text-white mb-3">{title}</h4>
      <ol className="space-y-1.5">
        {w.steps.map(s => {
          const strong = s.kind === "result";
          return (
            <li key={s.id} className="flex items-start justify-between gap-4 rounded-lg px-3 py-2"
              style={{ background: strong ? "rgba(16,185,129,0.12)" : s.kind === "subtotal" || s.kind === "total" ? "rgba(255,255,255,0.05)" : "transparent",
                       border: strong ? "1px solid rgba(16,185,129,0.4)" : "1px solid transparent" }}>
              <div className="min-w-0">
                <p className={`text-sm ${strong || s.kind === "total" ? "font-bold text-white" : "text-slate-300"}`}>
                  {s.kind === "deduction" ? (s.value < 0 ? "− " : "+ ") : strong ? "= " : ""}{s.label}
                </p>
                {s.note && <p className="text-[11px] text-slate-500 mt-0.5">{s.note}</p>}
              </div>
              <p className={`text-sm font-bold cw-figure whitespace-nowrap ${strong ? "text-emerald-400" : s.kind === "deduction" ? "text-slate-400" : "text-white"}`}>
                {s.kind === "deduction" ? inr(Math.abs(s.value)) : inr(Math.abs(s.value))}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export default Waterfall;

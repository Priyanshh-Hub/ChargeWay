import React, { useState } from 'react';
import { SITE_USES, VEHICLE_CLASSES, recommendSetup } from '../../utils/setupGuide';

// Guided "use → space → vehicles → power → match" helper. Pure guidance: the
// result always carries its reasoning and a reminder that it is not an
// engineering design. `onApply(row)` (optional) lets a form adopt the result.
const field = "w-full rounded-xl px-3 py-2.5 text-sm text-white outline-none border";
const fieldStyle = { background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.12)" };

const ChargerSetupGuide = ({ onApply }) => {
  const [use, setUse] = useState("retail");
  const [classes, setClasses] = useState(["cars"]);
  const [bays, setBays] = useState("4");
  const [capacity, setCapacity] = useState("");
  const [result, setResult] = useState(null);

  const toggle = (k) => setClasses(c => c.includes(k) ? c.filter(x => x !== k) : [...c, k]);
  const run = () => setResult(recommendSetup({ use, classes, bays, capacityKw: capacity }));

  return (
    <div className="space-y-4" data-testid="setup-guide">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="sg-use" className="text-xs font-medium text-slate-400 block mb-1.5">1. What is the site used for?</label>
          <select id="sg-use" value={use} onChange={e => { setUse(e.target.value); setResult(null); }} className={field} style={fieldStyle}>
            {Object.entries(SITE_USES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="sg-bays" className="text-xs font-medium text-slate-400 block mb-1.5">2. How many parking bays for charging?</label>
          <input id="sg-bays" type="number" min="1" max="60" value={bays} onChange={e => { setBays(e.target.value); setResult(null); }} className={`${field} cw-figure`} style={fieldStyle} />
        </div>
      </div>
      <fieldset>
        <legend className="text-xs font-medium text-slate-400 mb-1.5">3. Which vehicles will charge here?</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(VEHICLE_CLASSES).map(([k, v]) => {
            const on = classes.includes(k);
            return (
              <button key={k} type="button" aria-pressed={on} onClick={() => { toggle(k); setResult(null); }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all"
                style={{ background: on ? "rgba(34,224,122,0.18)" : "transparent", borderColor: on ? "#22E07A" : "rgba(255,255,255,0.15)", color: on ? "#7CF2AE" : "#94a3b8" }}>
                {on ? "✓ " : ""}{v.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="max-w-xs">
        <label htmlFor="sg-cap" className="text-xs font-medium text-slate-400 block mb-1.5">4. Electrical capacity available for charging (kW) <span className="text-slate-600">optional</span></label>
        <input id="sg-cap" type="number" min="0" value={capacity} onChange={e => { setCapacity(e.target.value); setResult(null); }} placeholder="e.g. 200" className={`${field} cw-figure`} style={fieldStyle} />
      </div>
      <button type="button" onClick={run} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white" style={{ background: "linear-gradient(135deg,#12B5CB,#22E07A)" }}>Suggest a setup</button>

      {result?.error && <p role="alert" className="text-sm text-amber-300 rounded-xl p-3 border border-amber-400/30" style={{ background: "rgba(245,158,11,0.08)" }}>{result.error}</p>}

      {result?.summary && (
        <div className="rounded-xl p-4 border border-emerald-400/30 space-y-3" style={{ background: "rgba(16,185,129,0.07)" }} aria-live="polite">
          <p className="text-white font-bold">
            {result.summary.chargers} × {result.summary.type} charger{result.summary.chargers === 1 ? "" : "s"}, {result.summary.perGun} kW per gun, {result.summary.guns} gun{result.summary.guns === 1 ? "" : "s"} each
            <span className="text-emerald-300"> → {result.summary.bookableGuns} bookable guns</span>
          </p>
          <ul className="text-xs text-slate-300 space-y-1 list-disc pl-4">
            {result.reasoning.map((r, i) => <li key={i}>{r}</li>)}
            <li>Connector: {result.summary.connectorHint}</li>
            <li>Worst case (every gun at full power): about {result.summary.worstCaseKw} kW.</li>
          </ul>
          {result.warnings.map((w, i) => <p key={i} className="text-xs text-amber-300">⚠ {w}</p>)}
          <p className="text-[11px] text-slate-500">A starting suggestion, not an engineering design. A qualified electrician must confirm load, earthing and approvals.</p>
          {onApply && <button type="button" onClick={() => onApply(result.row)} className="px-4 py-2 rounded-lg text-xs font-semibold text-white" style={{ background: "#10b981" }}>Use this setup</button>}
        </div>
      )}
    </div>
  );
};

export default ChargerSetupGuide;

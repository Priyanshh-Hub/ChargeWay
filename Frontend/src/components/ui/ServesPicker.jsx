import React from 'react';
import Icon from './Icon';
import { CLASS_KEYS, VEHICLE_CLASSES, HEAVY_MIN_KW, isHeavy } from '../../config/vehicleClasses';

// "Who can charge here" — the vehicle classes a charger bay serves. One control used by every
// place a charger is defined (sign-up, admin create, manager add), so a bay means the same thing everywhere.
// `value` is an array of class keys; heavy classes need >= HEAVY_MIN_KW per gun.
const ServesPicker = ({ value = ["car", "van"], onChange, power, compact = false }) => {
  const kw = Number(power) || 0;
  const heavyBlocked = kw > 0 && kw < HEAVY_MIN_KW;
  const toggle = (k) => {
    const on = value.includes(k);
    const next = on ? value.filter(x => x !== k) : [...value, k];
    onChange(next.length ? next : value);   // never leave a bay serving nobody
  };
  return (
    <div className={compact ? "" : "mt-1"}>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mr-1">Serves</span>
        {CLASS_KEYS.map(k => {
          const info = VEHICLE_CLASSES[k], on = value.includes(k), blocked = isHeavy(k) && heavyBlocked;
          return (
            <button key={k} type="button" disabled={blocked} onClick={() => toggle(k)} aria-pressed={on}
              title={blocked ? `Bus/truck bays need at least ${HEAVY_MIN_KW} kW per gun` : info.label}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all disabled:opacity-35 disabled:cursor-not-allowed"
              style={{ borderColor: on ? info.color : "rgba(255,255,255,0.1)", background: on ? `${info.color}1f` : "transparent", color: on ? info.color : "#94a3b8" }}>
              <Icon name={info.icon} className="w-3.5 h-3.5" /> {info.plural}
            </button>
          );
        })}
      </div>
      {heavyBlocked && <p className="text-[11px] text-slate-500 mt-1">Raise power to {HEAVY_MIN_KW} kW or more to serve buses and trucks.</p>}
      {!heavyBlocked && value.some(isHeavy) && <p className="text-[11px] text-slate-500 mt-1">Heavy bays are reserved for buses and trucks, so cars can't block them.</p>}
    </div>
  );
};

export default ServesPicker;

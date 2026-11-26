import React from 'react';
import { CONNECTORS } from '../../utils/chargers';

// Colour + connector choice for a vehicle (the spec's "brand → model → colour
// → vehicle number → connector type" setup). Colour names match what
// VehicleVisual can paint. The catalog value is only the starting suggestion.
export const VEHICLE_COLORS = [
  { name: "White",  hex: "#f1f5f9" }, { name: "Silver", hex: "#cbd5e1" }, { name: "Gray",   hex: "#64748b" },
  { name: "Black",  hex: "#18181b" }, { name: "Red",    hex: "#ef4444" }, { name: "Maroon", hex: "#7f1d1d" },
  { name: "Orange", hex: "#14B866" }, { name: "Yellow", hex: "#facc15" }, { name: "Green",  hex: "#22c55e" },
  { name: "Teal",   hex: "#14b8a6" }, { name: "Blue",   hex: "#3b82f6" }, { name: "Brown",  hex: "#78350f" },
];

const VehicleStyleFields = ({ color, onColor, connector, onConnector }) => (
  <div className="space-y-4 text-left">
    <fieldset>
      <legend className="block text-sm font-medium text-slate-300 mb-2">Colour <span className="text-slate-500 font-normal">· {color || "choose one"}</span></legend>
      <div role="radiogroup" aria-label="Vehicle colour" className="flex flex-wrap gap-2.5">
        {VEHICLE_COLORS.map(c => {
          const on = (color || "").toLowerCase() === c.name.toLowerCase();
          return (
            <button key={c.name} type="button" role="radio" aria-checked={on} aria-label={c.name} title={c.name} onClick={() => onColor(c.name)}
              className="w-9 h-9 rounded-full transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22E07A]"
              style={{ background: c.hex, border: on ? "3px solid #22E07A" : "2px solid rgba(255,255,255,0.25)", transform: on ? "scale(1.12)" : "none", boxShadow: on ? "0 0 0 3px rgba(34,224,122,0.25)" : "none" }} />
          );
        })}
      </div>
    </fieldset>
    <div>
      <label htmlFor="vehicle-connector" className="block text-sm font-medium text-slate-300 mb-1.5">Connector type</label>
      <select id="vehicle-connector" value={connector} onChange={e => onConnector(e.target.value)}
        className="w-full rounded-xl px-4 py-2.5 text-white text-sm outline-none border"
        style={{ background: "rgba(24,34,29,1)", borderColor: "rgba(255,255,255,0.1)" }}>
        {CONNECTORS.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
      <p className="text-[11px] text-slate-500 mt-1">Used to warn you if a charging gun doesn't match your car.</p>
    </div>
  </div>
);

export default VehicleStyleFields;

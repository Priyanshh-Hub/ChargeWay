import { useMemo } from 'react';
import { modelOf, capsFor } from '../config/businessModels';

// One place components ask "what does this station's business model allow?"
// Admin always sees everything; everyone else is limited by the model's
// capabilities (so a Site Host never gets hardware controls, for example).
export const useBusinessModel = (station) =>
  useMemo(() => ({ model: modelOf(station), caps: capsFor(station) }), [station?.businessModel, station?.networkType]);

export const usePermissions = (station, role) => {
  const { model, caps } = useBusinessModel(station);
  const isAdmin = role === "Admin";
  const can = (cap) => isAdmin || !!caps[cap];
  return { model, caps, isAdmin, can };
};

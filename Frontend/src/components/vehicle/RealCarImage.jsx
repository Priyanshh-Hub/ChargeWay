import React, { useState, useEffect } from 'react';
import { api, serverImg } from '../../api/api';
import VehicleVisual from './VehicleVisual';

// Tries a real photo of this brand/model/color via the backend's Vehicle
// Imagery proxy (routes/vehicleImages.js). Falls back to the existing
// illustrated SVG in every case that isn't "got a real image back" —
// API key not configured, request failed, or their response shape didn't
// match what we guessed — so this never shows a broken image and never
// blocks on a slow/unconfigured third-party call.
const RealCarImage = ({ brand, model, year, color, connectorType, size = "md", className = "" }) => {
  const [imageUrl, setImageUrl] = useState(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setChecked(false);
    setImageUrl(null);
    if (!brand || !model) { setChecked(true); return; }

    const params = new URLSearchParams({ brand, model });
    if (year) params.set("year", year);
    if (color) params.set("color", color);

    api.get(`/vehicle-images?${params.toString()}`).then(res => {
      if (cancelled) return;
      if (res.ok && res.data.imageUrl) setImageUrl(serverImg(res.data.imageUrl));
      setChecked(true);
    }).catch(() => { if (!cancelled) setChecked(true); });

    return () => { cancelled = true; };
  }, [brand, model, year, color]);

  if (imageUrl) {
    return (
      <img src={imageUrl} alt={`${brand} ${model}${color ? ` in ${color}` : ""}`}
        className={`w-full h-full object-contain ${className}`}
        onError={() => setImageUrl(null)} />
    );
  }

  // Loading or no real photo available — the illustration underneath
  // this component already handles both cases fine on its own.
  return <VehicleVisual color={color} connectorType={connectorType} size={size} />;
};

export default RealCarImage;

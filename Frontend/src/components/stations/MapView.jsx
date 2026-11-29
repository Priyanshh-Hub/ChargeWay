import React, { useRef, useEffect, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Spinner } from '../ui/index';

// Leaflet is now a bundled npm dependency. It used to be injected from
// unpkg.com at runtime, which silently failed behind ad-blockers, school /
// office networks and offline dev, and raced with React re-mounts (window.L
// undefined while a 2nd <script> was still loading). Bundling removes all of that.
const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const TILES = [
  { url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", opts: { attribution: "© OpenStreetMap © CARTO", subdomains: "abcd", maxZoom: 19 } },
  { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", opts: { attribution: "© OpenStreetMap contributors", maxZoom: 19 } },
];

const MapView = ({ stations, onSelectStation, height = 380 }) => {
  const mapRef         = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef     = useRef([]);
  const selectRef      = useRef(onSelectStation);
  const fitKeyRef      = useRef("");
  const [tilesFailed, setTilesFailed] = useState(false);
  selectRef.current = onSelectStation;   // always call the latest handler without re-drawing every marker
  const [ready, setReady] = useState(false);

  useEffect(() => { setReady(true); }, []);

  // Init map once
  useEffect(() => {
    if (!ready || !mapRef.current || mapInstanceRef.current) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView([20.5937, 78.9629], 5);
    // Fall back to plain OpenStreetMap tiles if the dark CARTO tiles are blocked.
    let tileIdx = 0, errors = 0;
    const addTiles = () => {
      const t = TILES[tileIdx];
      const layer = L.tileLayer(t.url, t.opts).addTo(map);
      layer.on("tileerror", () => {
        if (++errors === 4) {
          if (tileIdx < TILES.length - 1) { map.removeLayer(layer); tileIdx++; errors = 0; addTiles(); }
          else setTilesFailed(true);
        }
      });
    };
    addTiles();
    // The container is often laid out AFTER mount (tabs, flex, modals): without
    // this Leaflet measures 0px and shows a grey, half-rendered map.
    setTimeout(() => map.invalidateSize(), 0);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => map.invalidateSize()) : null;
    if (ro) ro.observe(mapRef.current);
    map._cwRo = ro;
    mapInstanceRef.current = map;
  }, [ready]);

  // Update markers whenever stations change (including lat/lng updates)
  useEffect(() => {
    if (!ready || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    // Remove ALL old markers
    markersRef.current.forEach(m => map.removeLayer(m));
    markersRef.current = [];

    // Filter out stations with invalid coordinates
    const validStations = stations.filter(s =>
      s.lat != null && s.lng != null &&
      !isNaN(parseFloat(s.lat)) && !isNaN(parseFloat(s.lng))
    );

    validStations.forEach(s => {
      const lat   = parseFloat(s.lat);
      const lng   = parseFloat(s.lng);
      const color = s.status === "Online" ? "#10b981" : "#ef4444";
      const avail = s.chargers?.filter(c => c.status === "Available").length || 0;

      const icon = L.divIcon({
        html: `<div style="background:${color};width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid white;box-shadow:0 0 14px ${color}90;font-weight:bold;color:white;font-size:14px;cursor:pointer">${avail}</div>`,
        className: "", iconSize: [36, 36], iconAnchor: [18, 18],
      });

      const marker = L.marker([lat, lng], { icon }).addTo(map);

      marker.bindPopup(`
        <div style="background:#0F1928;color:white;padding:12px 16px;border-radius:12px;border:1px solid rgba(34,224,122,0.3);min-width:200px">
          <b style="color:#22E07A;font-size:14px">${escapeHtml(s.name)}</b>
          <p style="color:#94a3b8;font-size:12px;margin:4px 0">${escapeHtml(s.address)}</p>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <span style="color:#10b981;font-size:12px">⚡ ${avail} Available</span>
            <b style="color:#22E07A">₹${escapeHtml(s.price_per_kwh)}/kWh</b>
          </div>
          <div id="goto-${escapeHtml(s._id)}" style="background:linear-gradient(135deg,#12B5CB,#22E07A);color:white;text-align:center;padding:7px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">
            View Station →
          </div>
        </div>
      `, { className: "cw-popup", closeButton: false });

      marker.on("click", () => marker.openPopup());

      marker.on("popupopen", () => {
        setTimeout(() => {
          const btn = document.getElementById(`goto-${s._id}`);
          if (btn) btn.onclick = () => { map.closePopup(); selectRef.current?.(s); };
        }, 50);
      });

      markersRef.current.push(marker);
    });

    // If we have valid stations, fit map to show all markers
    const fitKey = validStations.map(v => v._id).join(",");
    if (validStations.length > 0 && fitKey !== fitKeyRef.current) {
      fitKeyRef.current = fitKey;
      try {
        const group = L.featureGroup(markersRef.current);
        map.fitBounds(group.getBounds().pad(0.2), { maxZoom: 13 });
      } catch (e) {
        // fallback — keep current view
      }
    }
  }, [ready, stations]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current._cwRo?.disconnect();
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-white/10" style={{ height, isolation: "isolate" }}>
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center z-10" style={{ background: "rgba(9,16,13,0.9)" }}>
          <Spinner text="Loading map..." />
        </div>
      )}
      <div ref={mapRef} className="w-full h-full" style={{ minHeight: 240, background: "#0b1210" }} />
      {tilesFailed && (
        <div className="absolute bottom-2 left-2 right-2 z-[500] rounded-lg px-3 py-2 text-xs text-amber-200" style={{ background: "rgba(0,0,0,0.75)" }}>
          Map tiles couldn't load (blocked network or ad-blocker). Stations are still listed below.
        </div>
      )}
      <style>{`
        .cw-popup .leaflet-popup-content-wrapper { background: transparent; border: none; box-shadow: none; padding: 0; }
        .cw-popup .leaflet-popup-content { margin: 0; }
        .cw-popup .leaflet-popup-tip-container { display: none; }
      `}</style>
    </div>
  );
};

export default MapView;
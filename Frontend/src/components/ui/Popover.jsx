import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';

// Dropdown panel rendered in a portal on <body>, positioned with
// position:fixed from the anchor's bounding box and clamped to the
// viewport. Because it lives outside the page layout it can never be
// clipped by a parent's overflow-hidden, trapped under another stacking
// context, or pushed off the edge of a narrow phone screen.
//
// Closes on outside click, Escape, and (for safety) on resize/scroll of the
// window is handled by re-positioning rather than closing.
const Popover = ({ open, onClose, anchorRef, width = 320, children, label = "Menu", className = "" }) => {
  const panelRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const a = anchorRef.current?.getBoundingClientRect();
      if (!a) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(width, vw - 16);
      const left = Math.max(8, Math.min(a.right - w, vw - w - 8)); // right-align to anchor, clamp inside viewport
      const top = Math.min(a.bottom + 8, vh - 120);
      setPos({ top, left, width: w, maxHeight: Math.max(160, vh - top - 12) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, width, anchorRef]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (panelRef.current?.contains(e.target) || anchorRef.current?.contains(e.target)) return;
      onClose();
    };
    const onKey = (e) => { if (e.key === "Escape") { onClose(); anchorRef.current?.querySelector("button")?.focus?.(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, anchorRef]);

  if (!open || !pos) return null;

  return createPortal(
    <motion.div ref={panelRef} role="menu" aria-label={label}
      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.12 }}
      className={`rounded-2xl border border-white/10 overflow-y-auto ${className}`}
      style={{
        position: "fixed", top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight, zIndex: 1000,
        background: "rgba(9,16,13,0.98)", backdropFilter: "blur(20px)", boxShadow: "0 20px 40px rgba(0,0,0,0.5)",
      }}>
      {children}
    </motion.div>,
    document.body
  );
};

export default Popover;

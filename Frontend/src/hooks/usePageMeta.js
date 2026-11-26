import { useEffect } from 'react';

// Sets the tab title + description + share tags for a public page, and puts
// them back when the page unmounts. Keeps each page distinct for search and
// for link previews without a heavy SEO dependency.
export default function usePageMeta(title, description) {
  useEffect(() => {
    const prevTitle = document.title;
    const full = title ? `${title} | ChargeWay` : "ChargeWay: find, book and pay for EV charging";
    document.title = full;
    const set = (sel, attr, key, val) => {
      let el = document.head.querySelector(sel);
      if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
      const old = el.getAttribute("content"); el.setAttribute("content", val); return () => old != null && el.setAttribute("content", old);
    };
    const undo = [];
    if (description) {
      undo.push(set('meta[name="description"]', "name", "description", description));
      undo.push(set('meta[property="og:description"]', "property", "og:description", description));
    }
    undo.push(set('meta[property="og:title"]', "property", "og:title", full));
    return () => { document.title = prevTitle; undo.forEach(u => u && u()); };
  }, [title, description]);
}

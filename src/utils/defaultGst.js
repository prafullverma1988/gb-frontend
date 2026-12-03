// Company ka default GST % (Settings → Paisa aur Wallet → default_gst_pct, 4 Dec 2026).
// Sirf NAYE form ki pehli value — bana hua estimate / bill ya khula edit form kabhi nahi.
// Nahi chuna → null, form jaisa pehle tha.
import { useEffect, useState } from "react";
import api from "../config/api";

let p = null, at = 0;
export function defaultGst() {
  if (!p || Date.now() - at > 60000) {
    at = Date.now();
    p = Promise.resolve(api.get("/settings/prefs")).then((r) => {
      const row = (r?.success && Array.isArray(r.data) ? r.data : []).find((x) => x.key === "default_gst_pct");
      const n = row ? Number(row.value) : NaN;
      return Number.isFinite(n) && n > 0 ? n : null;
    }).catch(() => { p = null; return null; });
  }
  return p;
}
export const resetDefaultGst = () => { p = null; };

export function useDefaultGst() {
  const [v, setV] = useState(null);
  useEffect(() => { let alive = true; defaultGst().then((n) => { if (alive) setV(n); }); return () => { alive = false; }; }, []);
  return v;
}

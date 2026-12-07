// Thekedar ka TDS + ek din me cash ki limit (Settings → Paisa aur Wallet, 4 Dec 2026) chalu hai?
// Band (default) ho to payment form server se kuch poochhta hi nahi aur Reports ke tab nahi dikhte.
// cut = "Thekedar ka TDS kaato" (tds_cut, 8 Dec 2026) — Sub-Con bill / payment ki TDS patti (components/TdsStrip).
import { useEffect, useState } from "react";
import api from "../config/api";

const OFF = { tds: false, cash: false, cut: false };
let p = null, at = 0;
export function taxPrefs() {
  if (!p || Date.now() - at > 60000) {
    at = Date.now();
    p = Promise.resolve(api.get("/settings/prefs")).then((r) => {
      const on = (k) => (r?.success && Array.isArray(r.data) ? r.data : []).some((x) => x.key === k && x.value === "on");
      return { tds: on("tds_alert"), cash: on("cash_day_limit"), cut: on("tds_cut") };
    }).catch(() => { p = null; return OFF; });
  }
  return p;
}
export const resetTaxPrefs = () => { p = null; };

export function useTaxPrefs() {
  const [v, setV] = useState(OFF);
  useEffect(() => { let alive = true; taxPrefs().then((x) => { if (alive) setV(x); }); return () => { alive = false; }; }, []);
  return v;
}

// Web par naya deploy aaya to batao (7 Dec 2026, Prafull: "Haan, banao"). Stage Library ka Preview
// button nahi dikha tha kyunki tab deploy se pehle khula tha — web app ek baar load hone ke baad naya
// code apne aap nahi uthata, aur kisi ko pata bhi nahi chalta.
//
// Kaise: chal rahe bundle ka main.<hash>.js (index.html ka script tag) vs server ka
// /asset-manifest.json (no-store) — tab par wapas aane par (focus / visible) aur har 10 minute.
// Alag ho to upar patti: "Reload karo" / "Baad me". Apne aap reload NAHI — adhoora form na khoye.
// "Baad me" = isi version ke liye chup; usse bhi naya aaye to phir dikhe.
// Dev / test (hash wala bundle nahi) aur phone app (Capacitor — wahan OTA) me kuch nahi karta.
import { useEffect, useRef, useState } from "react";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";

const EVERY = 10 * 60 * 1000;
const MAIN_RE = /\/static\/js\/main\.[0-9a-f]+\.js$/;

// Is tab me chal raha bundle: "/static/js/main.abf7e62d.js" (dev me null)
export function loadedMain(doc = document) {
  for (const s of doc.querySelectorAll("script[src]")) {
    const src = String(s.getAttribute("src") || "").replace(/^https?:\/\/[^/]+/, "").split("?")[0];
    if (MAIN_RE.test(src)) return src;
  }
  return null;
}
// Server par abhi wala bundle (cache bina)
export async function serverMain(fetchFn = (typeof fetch === "function" ? fetch : null)) {
  if (!fetchFn) return null;
  const r = await fetchFn("/asset-manifest.json?ts=" + Date.now(), { cache: "no-store" });
  if (!r || !r.ok) return null;
  const j = await r.json();
  const f = (j && (j.files || j)) || {};
  return typeof f["main.js"] === "string" ? f["main.js"] : null;
}
const isNative = () => !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());

export default function UpdateBanner({ reload = () => window.location.reload(), every = EVERY }) {
  const [next, setNext] = useState(null);    // server ka naya main.js
  const [skip, setSkip] = useState(null);    // "Baad me" — isi version par chup
  const busy = useRef(false);
  useEffect(() => {
    const mine = loadedMain();
    if (!mine || isNative()) return undefined;
    let alive = true;
    const check = async () => {
      if (busy.current || document.hidden) return;
      busy.current = true;
      try {
        const s = await serverMain();
        if (alive && s && s !== mine) setNext(s);
      } catch (_) { /* network gaya — agli baar */ } finally { busy.current = false; }
    };
    const onVis = () => { if (!document.hidden) check(); };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVis);
    const id = setInterval(check, every);
    return () => {
      alive = false;
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(id);
    };
  }, [every]);
  if (!next || next === skip) return null;
  return (
    <div role="status" data-testid="update-banner"
      style={{ position: "fixed", top: 10, left: "50%", transform: "translateX(-50%)", zIndex: 5000, width: "max-content", maxWidth: "calc(100vw - 24px)",
        display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 12px", padding: "9px 12px", borderRadius: 10,
        background: T.ind, color: "white", boxShadow: "0 10px 30px rgba(0,0,0,0.25)", fontSize: 12.5, fontFamily: "inherit" }}>
      <div style={{ flex: "1 1 220px", minWidth: 0, lineHeight: 1.35 }}>
        <b>🔄 {t("app_update.title")}</b>
        <div style={{ fontSize: 11.5, opacity: 0.9 }}>{t("app_update.body")}</div>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" data-testid="update-reload" onClick={() => reload()}
          style={{ padding: "6px 12px", borderRadius: 7, border: "none", background: "white", color: T.ind, fontWeight: 800, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
          {t("app_update.reload")}
        </button>
        <button type="button" data-testid="update-later" onClick={() => setSkip(next)}
          style={{ padding: "6px 10px", borderRadius: 7, border: "1px solid rgba(255,255,255,0.5)", background: "transparent", color: "white", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
          {t("app_update.later")}
        </button>
      </div>
    </div>
  );
}

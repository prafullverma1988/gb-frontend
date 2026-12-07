// ── "TDS kaatna hai?" — thekedar ka TDS asli kaatna (8 Dec 2026, Prafull) ──
// Sub-Con Bill (mode "bill") aur thekedar ko bank / UPI / cheque se payment (mode
// "payment") — dono yahi patti. Server: utils/tdsCut.js (gb-backend).
//   • Hamesha "Nahi" se khulti hai — party ya sujhaav se apne aap kabhi Haan nahi.
//   • Dikhti tabhi jab Settings → tds_cut chalu ho aur party thekedar (Subcontractor /
//     Labour Vendor) ho — GET /tax-watch/tds/rate (party-wise cache).
//   • Haan par: % (PAN se sujhaya, badal sakte ho), kis rakam par (base), TDS (apne
//     aap = round(base × % / 100), badal sakte ho — ₹1 se zyada farak par rok), PAN
//     (party me khaali ho tabhi; likha to party me save).
//   • Payment cash se (khaata ya mode) → patti nahi, ek line ki baat (server TDS_CASH).
// Server ko sirf tdsDerive(...).payload = { rate, base, amount, pan? } jaata hai.
//
// value / onChange: parent ka useState jaisa — onChange me function aata hai
// (setState(fn)), isliye seedha setState do. GstBillStrip jaisa hi.

import { useEffect } from "react";
import api from "../config/api";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";
import { taxPrefs } from "../utils/taxPrefs";

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const TDS_MAX = 20;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const inr = (n) => "₹" + r2(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

// on: Haan / Nahi · rate / base / amount: null = user ne nahi chhua (sujhaav chalta hai)
// info: /tds/rate ka jawab · infoFor: kis party ka (party badli → phir Nahi)
export const tdsInit = (over = {}) => ({ on: false, rate: null, base: null, amount: null, pan: "", info: null, infoFor: undefined, ...over });

// base: default rakam (bill: GST ke bina bill · payment: TDS samet chukaana).
// max: base isse upar nahi (default = base). cashBlocked: payment cash se.
// → { eligible, active, rate, base, auto, amount, off, needPan, missing, payload }
export function tdsDerive(v, { base = 0, max = null, cashBlocked = false } = {}) {
  const x = v || tdsInit();
  const info = x.info;
  const eligible = !!info && !!info.tds_cut_on && !!info.is_contractor;
  const active = eligible && !!x.on && !cashBlocked;
  const rateS = x.rate != null ? String(x.rate) : info && info.suggested_tds_rate != null ? String(info.suggested_tds_rate) : "";
  const baseS = x.base != null ? String(x.base) : (Number(base) > 0 ? String(r2(base)) : "");
  const rate = Number(rateS), b = r2(baseS);
  const okRate = rateS.trim() !== "" && Number.isFinite(rate) && rate > 0 && rate <= TDS_MAX;
  const okBase = baseS.trim() !== "" && Number.isFinite(Number(baseS)) && b > 0;
  const auto = okRate && okBase ? Math.round(b * rate / 100) : 0;
  const amtS = x.amount != null ? String(x.amount) : (auto > 0 ? String(auto) : "");
  const amount = r2(amtS);
  const off = okRate && okBase && amount > 0 && Math.abs(amount - auto) > 1;
  const cap = r2(max == null ? base : max);
  const needPan = !!info && !info.pan;
  const pan = String(x.pan || "").toUpperCase().replace(/\s+/g, "");
  const panOk = needPan && pan && PAN_RE.test(pan);
  const missing = !active ? ""
    : !okRate ? t("tdsc.need_rate", { max: TDS_MAX })
    : !okBase ? t("tdsc.need_base")
    : cap > 0 && b > cap + 0.005 ? t("tdsc.base_over", { max: inr(cap) })
    : !(amount > 0) ? t("tdsc.need_amount")
    : off ? t("tdsc.amount_off", { auto: inr(auto) })
    : cap > 0 && amount >= cap ? t("tdsc.amount_big")
    : needPan && pan && !panOk ? t("tdsc.bad_pan")
    : "";
  const payload = !active ? null : { rate: r2(rate), base: b, amount, ...(panOk ? { pan } : {}) };
  return { eligible, active, rateS, baseS, amtS, rate, base: b, auto, amount: active ? amount : 0, off, needPan, pan, missing, payload };
}

// Party ka % / PAN / thekedar hai ya nahi — party-wise ek hi baar. Switch band ho
// to server se poochhte hi nahi (null). Na mile to cache me nahi rakhte.
const RATE = new Map();
export function tdsRateOf(partyId) {
  const pid = Number(partyId) || 0;
  if (!pid) return Promise.resolve(null);
  if (!RATE.has(pid)) {
    RATE.set(pid, Promise.resolve(taxPrefs())
      .then((p) => (p && p.cut ? api.get(`/tax-watch/tds/rate?party_id=${pid}`) : null))
      .then((r) => (r && r.success && r.data ? r.data : null))
      .catch(() => null)
      .then((d) => { if (!d) RATE.delete(pid); return d; }));
  }
  return RATE.get(pid);
}
export const resetTdsRates = () => RATE.clear();

export default function TdsStrip({ value: v, onChange, partyId, mode = "bill", base = 0, total = null, cashBlocked = false, style }) {
  const pid = Number(partyId) || null;
  const d = tdsDerive(v, { base, cashBlocked });
  const set = (patch) => onChange((x) => ({ ...x, ...patch }));

  // Party badli → patti phir "Nahi" se, nayi party ka % / PAN
  useEffect(() => {
    if (!pid) { onChange((x) => (x.infoFor === null ? x : tdsInit({ infoFor: null }))); return undefined; }
    let alive = true;
    onChange((x) => (x.infoFor === pid ? x : tdsInit({ infoFor: pid })));
    tdsRateOf(pid).then((info) => { if (alive) onChange((x) => (x.infoFor === pid ? { ...x, info } : x)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid]);
  // Cash chuna to Haan band — wapas bank par aao to phir khud Haan karo
  useEffect(() => { if (cashBlocked && v && v.on) onChange((x) => ({ ...x, on: false })); }, [cashBlocked, v && v.on]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d.eligible) return null;
  if (mode === "payment" && cashBlocked) {
    return <div data-testid="tds-cash-note" style={{ fontSize: 11.5, color: T.t3, ...style }}>{t("tdsc.cash_note")}</div>;
  }

  const info = v.info || {};
  const L = { display: "block", fontSize: 10.5, fontWeight: 700, color: T.t3, marginBottom: 3 };
  const I = { width: "100%", boxSizing: "border-box", height: 30, padding: "0 8px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, color: T.t1, background: T.surface, outline: "none", fontFamily: "inherit" };
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 10, marginTop: 10 };
  const noWheel = (e) => e.currentTarget.blur();
  const sum = (l, val, strong) => (
    <div style={{ minWidth: 84 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: T.t4 }}>{l}</div>
      <div style={{ fontSize: strong ? 15 : 12.5, fontWeight: strong ? 800 : 600, color: strong ? T.ind : T.t1, fontVariantNumeric: "tabular-nums" }}>{val}</div>
    </div>
  );
  const gross = r2(total == null ? base : total);
  const rateHint = info.pan
    ? t("tdsc.rate_hint_pan", { rate: info.suggested_tds_rate })
    : t("tdsc.rate_hint_nopan", { rate: info.suggested_tds_rate });

  return (
    <div data-testid="tds-strip" style={style}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{t("tdsc.q")}</span>
        <div role="radiogroup" aria-label={t("tdsc.q")} style={{ display: "inline-flex", border: `1px solid ${T.b1}`, borderRadius: 6, overflow: "hidden" }}>
          {[[true, t("fin_gst.yes")], [false, t("fin_gst.no")]].map(([val, l]) => (
            <button key={String(val)} type="button" role="radio" aria-checked={!!v.on === val} onClick={() => set({ on: val })}
              style={{ padding: "3px 12px", border: "none", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
                background: !!v.on === val ? T.indL : T.surface, color: !!v.on === val ? T.ind : T.t3 }}>{l}</button>
          ))}
        </div>
        {!v.on && <span style={{ fontSize: 11, color: T.t4 }}>{t("tdsc.off_hint")}</span>}
      </div>
      {v.on && (<>
        <div style={grid}>
          <div><label style={L} htmlFor="tds-rate">{t("tdsc.rate")} *</label>
            <input id="tds-rate" type="number" min="0" max={TDS_MAX} step="any" value={d.rateS} onWheel={noWheel}
              onChange={(e) => set({ rate: e.target.value, amount: null })} style={I} />
            <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>{rateHint}</div></div>
          <div><label style={L} htmlFor="tds-base">{t(mode === "bill" ? "tdsc.base_bill" : "tdsc.base_pay")} *</label>
            <input id="tds-base" type="number" min="0" step="any" value={d.baseS} onWheel={noWheel}
              onChange={(e) => set({ base: e.target.value, amount: null })} style={I} /></div>
          <div><label style={L} htmlFor="tds-amt">{t("tdsc.amount")} *</label>
            <input id="tds-amt" type="number" min="0" step="any" value={d.amtS} onWheel={noWheel}
              onChange={(e) => set({ amount: e.target.value })} style={{ ...I, borderColor: d.off ? T.amb : T.b1 }} />
            {d.off && <div style={{ fontSize: 10.5, color: T.amb, marginTop: 2 }}>{t("tdsc.amount_off", { auto: inr(d.auto) })}</div>}</div>
          {d.needPan && (
            <div><label style={L} htmlFor="tds-pan">{t("tdsc.pan")}</label>
              <input id="tds-pan" value={v.pan || ""} maxLength={10} placeholder="ABCDE1234F"
                onChange={(e) => set({ pan: e.target.value.toUpperCase().replace(/\s/g, "") })}
                style={{ ...I, fontFamily: "monospace", borderColor: d.pan && !PAN_RE.test(d.pan) ? T.red : T.b1 }} />
              <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>{t("tdsc.pan_hint")}</div></div>
          )}
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end", padding: "8px 11px", borderRadius: 7, background: T.surfaceB, border: `1px solid ${T.b1}`, marginTop: 10 }}>
          {sum(t(mode === "bill" ? "tdsc.s_bill" : "tdsc.s_gross"), inr(gross))}
          {sum("TDS", "− " + inr(d.amount))}
          <div style={{ marginLeft: "auto" }}>{sum(t(mode === "bill" ? "tdsc.s_to_contractor" : "tdsc.s_bank"), inr(r2(gross - d.amount)), true)}</div>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 6, fontSize: 11, color: T.t4 }}>
          <span>{t("tdsc.section_note")}</span>
          {d.missing && !d.off && <span style={{ fontSize: 11.5, color: T.amb, fontWeight: 600 }}>{d.missing}</span>}
        </div>
      </>)}
    </div>
  );
}

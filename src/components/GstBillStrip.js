// ── "GST bill hai?" — bill ke saath hi vendor ka GST bill (GST Phase E, 5 Dec 2026) ──
// Material Purchase Bill, Petty Cash (Quick + Material) aur TransactionDetailDrawer
// ka Edit — teeno yahi ek patti use karte hain.
//   • Haan par: bill no, bill date (default = entry ki date), GSTIN (Library party
//     ho to wahan se bhara, hamesha badal sakte ho; likha naam = khaali)
//   • GST kis par: Total par (ek %) / Material-wise (har line ka %, default
//     Library ke material ka GST %, khaali ho to 0)
//   • Amount me GST: Shamil (likha amount GST ke saath) / Alag se (upar se juda)
// Hisaab sirf dikhane ke liye (reports/gstInvoiceMath.js — server wala hi ganit).
// Server ko tax ki rakam nahi jaati — sirf gstDerive(...).payload.
//
// value / onChange: parent ka useState jaisa — onChange me function bhi aata hai
// (setState(fn)), isliye seedha setState do.

import { useEffect } from "react";
import api from "../config/api";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";
import { GST_SLABS, GST_MAX } from "../utils/gstRates";
import { preview, r2, MAX_ROUND } from "../modules/reports/gstInvoiceMath";

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const inr2 = (n) => "₹" + (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// Library ka GST % — khaali / galat = 0 (owner ka faisla 4)
export const rateText = (v) => (v == null || String(v).trim() === "" || !Number.isFinite(Number(v)) ? "0" : String(Number(v)));
const okRate = (v) => String(v).trim() !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= GST_MAX;

// rate: null = user ne nahi chhua (default chalta hai) · lineRates: line key → %
// gstinFor: jis party se GSTIN bhara (party badle to naya bharta hai)
export const gstInit = (over = {}) => ({
  on: false, mode: "total", includes: true, rate: null, no: "", date: null, gstin: "", gstinFor: undefined,
  intra: true, itc: true, lineRates: {}, ctx: null, ...over,
});

// Drawer: server ka gst_invoice summary → strip ki value (line key = index)
export function gstFromSummary(s, partyId) {
  if (!s) return gstInit();
  const lineRates = {};
  (Array.isArray(s.line_rates) ? s.line_rates : []).forEach((r, i) => { lineRates[i] = rateText(r); });
  return gstInit({
    on: true, mode: s.tax_mode === "items" ? "items" : "total", includes: !!Number(s.rate_includes_gst),
    rate: s.gst_rate == null ? null : rateText(s.gst_rate), no: s.invoice_no || "", date: s.invoice_date ? String(s.invoice_date).slice(0, 10) : null,
    gstin: s.party_gstin || "", gstinFor: partyId ?? null, intra: s.intra_state == null ? true : !!Number(s.intra_state),
    itc: s.itc_eligible == null ? true : !!Number(s.itc_eligible), lineRates,
  });
}

// lines: [{ key, name, amount, defRate }] — wahi lines, usi kram me, jo line_items me jaati hain.
// base: bina line wala amount (Petty Cash Quick). billTotal: diya hua total (Petty Cash) —
// null = round(gross). keep: purana jud chuka bill (vendor baad me Composition hua to bhi chale).
export function gstDerive(g, lines, { base = 0, billTotal = null, billDate = "", keep = false } = {}) {
  const ls = Array.isArray(lines) ? lines : [];
  const gstin = String(g.gstin || "").trim().toUpperCase();
  const ours = (g.ctx && g.ctx.company_state_code) || null;
  const intra = ours && /^\d{2}/.test(gstin) ? gstin.slice(0, 2) === ours : !!g.intra;
  // Bill-wise default: sab line ka Library % ek jaisa ho to wahi, warna 0
  const defs = ls.map((l) => rateText(l.defRate));
  const common = defs.length && defs.every((x) => x === defs[0]) ? defs[0] : "0";
  const billRate = g.rate == null ? common : String(g.rate);
  const lineRate = (l) => (g.lineRates && g.lineRates[l.key] != null ? String(g.lineRates[l.key]) : rateText(l.defRate));
  const items = g.mode === "items" && ls.length > 0;
  const sumBase = ls.length ? r2(ls.reduce((s, l) => s + (Number(l.amount) || 0), 0)) : r2(base);
  const list = items ? ls.map((l) => ({ base: l.amount, pct: lineRate(l) })) : [{ base: sumBase, pct: billRate }];
  const calc = preview(list, g.includes, intra, billTotal);
  const rates = items ? ls.map(lineRate) : [billRate];
  const zero = rates.some((r) => okRate(r) && Number(r) === 0);
  const typeBlocked = !keep && !!g.ctx && ["composition", "none"].includes(g.ctx.gst_type_eff);
  const missing = !g.on ? ""
    : typeBlocked ? t("gsti.type_blocked")
    : !String(g.no || "").trim() ? t("gsti.need_no")
    : !gstin ? t("gsti.need_gstin")
    : !GSTIN_RE.test(gstin) ? t("gsti.bad_gstin")
    : rates.some((r) => !okRate(r)) ? t("gsti.need_rate")
    : sumBase > 0 && Math.abs(calc.round) > MAX_ROUND ? t("gsti.total_far", { gross: inr2(calc.gross), max: MAX_ROUND })
    : "";
  const payload = !g.on ? null : {
    invoice_no: String(g.no || "").trim(), invoice_date: g.date || billDate, party_gstin: gstin,
    tax_mode: items ? "items" : "total", rate_includes_gst: g.includes ? 1 : 0, intra_state: intra ? 1 : 0,
    gst_rate: Number(billRate) || 0, line_rates: ls.map((l) => Number(lineRate(l)) || 0), itc_eligible: g.itc ? 1 : 0,
    ...(ls.length ? {} : { base_amount: sumBase }),
  };
  return { gstin, ours, intra, billRate, lineRate, items, sumBase, calc, zero, typeBlocked, missing, payload };
}

export default function GstBillStrip({ value: g, onChange, lines = [], base = 0, billTotal = null, billDate = "", partyId = null,
  allowItems = true, payLabel, keep = false, style }) {
  const d = gstDerive(g, lines, { base, billTotal, billDate, keep });
  const set = (patch) => onChange((x) => ({ ...x, ...patch }));

  // Library party: GSTIN + type + hamara state. Likha naam: sirf hamara state
  // (server de to — warna CGST+SGST / IGST khud chuno).
  const want = partyId ? `p${partyId}` : g.on ? "co" : "";
  useEffect(() => {
    if (!want) { onChange((x) => (x.ctx ? { ...x, ctx: null } : x)); return undefined; }
    let alive = true;
    const pid = partyId || null;
    api.get(pid ? `/gst-invoices/context?party_id=${pid}` : "/gst-invoices/context").then((r) => {
      if (!alive) return;
      const c = r && r.success ? r.data || {} : null;
      onChange((x) => {
        const n = { ...x, ctx: c ? (pid ? c : { company_state_code: c.company_state_code || null }) : null };
        if (x.gstinFor !== pid) { n.gstin = pid ? (c && c.gstin) || "" : x.gstinFor == null ? x.gstin : ""; n.gstinFor = pid; }
        return n;
      });
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);

  // Composition / "GST bill nahi deta" vendor — Haan band
  useEffect(() => { if (d.typeBlocked && g.on) onChange((x) => ({ ...x, on: false })); }, [d.typeBlocked, g.on]); // eslint-disable-line react-hooks/exhaustive-deps

  const L = { display: "block", fontSize: 10.5, fontWeight: 700, color: T.t3, marginBottom: 3 };
  const I = { width: "100%", boxSizing: "border-box", height: 30, padding: "0 8px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, color: T.t1, background: T.surface, outline: "none", fontFamily: "inherit" };
  const S = { ...I, height: 26, width: 64, padding: "0 6px", fontSize: 12, textAlign: "right" };
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, marginTop: 10 };
  const noWheel = (e) => e.currentTarget.blur();
  const seg = (label, value, opts, onPick, disabled) => (
    <div>
      {label && <span style={L}>{label}</span>}
      <div role="radiogroup" aria-label={label || undefined} style={{ display: "inline-flex", border: `1px solid ${T.b1}`, borderRadius: 6, overflow: "hidden", height: label ? 30 : "auto", boxSizing: "border-box", width: label ? "100%" : "auto", opacity: disabled ? 0.55 : 1 }}>
        {opts.map(([v, l]) => (
          <button key={String(v)} type="button" role="radio" aria-checked={value === v} disabled={disabled} onClick={() => onPick(v)}
            style={{ flex: 1, padding: "3px 12px", border: "none", fontSize: 11.5, fontWeight: 600, cursor: disabled ? "not-allowed" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
              background: value === v ? T.indL : T.surface, color: value === v ? T.ind : T.t3 }}>{l}</button>
        ))}
      </div>
    </div>
  );
  const sum = (l, v, strong) => (
    <div style={{ minWidth: 84 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: T.t4 }}>{l}</div>
      <div style={{ fontSize: strong ? 15 : 12.5, fontWeight: strong ? 800 : 600, color: strong ? T.ind : T.t1, fontVariantNumeric: "tabular-nums" }}>{v}</div>
    </div>
  );
  const showItems = allowItems && lines.length > 0;
  const c = d.calc;

  return (
    <div data-testid="gst-bill-strip" style={style}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{t("fin_gstb.q")}</span>
        {seg("", g.on, [[true, t("fin_gst.yes")], [false, t("fin_gst.no")]], (v) => set({ on: v }), d.typeBlocked)}
        {d.typeBlocked && <span style={{ fontSize: 11.5, color: T.amb, flex: "1 1 260px" }}>{t("gsti.type_blocked")}</span>}
      </div>
      {g.on && (<>
        <div style={grid}>
          <div><label style={L} htmlFor="gstb-no">{t("gsti.no")} *</label>
            <input id="gstb-no" value={g.no} maxLength={40} onChange={(e) => set({ no: e.target.value })} style={I} /></div>
          <div><label style={L} htmlFor="gstb-date">{t("gsti.date")} *</label>
            <input id="gstb-date" type="date" value={g.date || billDate || ""} max={todayLocal()} onChange={(e) => set({ date: e.target.value || null })} style={I} /></div>
          <div><label style={L} htmlFor="gstb-gstin">{t("gsti.gstin")} *</label>
            <input id="gstb-gstin" value={g.gstin} maxLength={15} onChange={(e) => set({ gstin: e.target.value.toUpperCase().replace(/\s/g, "") })} style={{ ...I, fontFamily: "monospace" }} />
            {partyId && g.ctx && !g.ctx.gstin && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>{t("gsti.gstin_saves")}</div>}
            {!partyId && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>{t("fin_gstb.gstin_text_hint")}</div>}
          </div>
        </div>
        <div style={grid}>
          {showItems && seg(t("gsti.mode"), d.items ? "items" : "total", [["total", t("gsti.mode_total")], ["items", t("gsti.mode_items")]], (v) => set({ mode: v }))}
          {seg(t("gsti.incl"), !!g.includes, [[true, t("gsti.incl_yes")], [false, t("gsti.incl_no")]], (v) => set({ includes: v }))}
          {!d.items && (
            <div><label style={L} htmlFor="gstb-rate">{t("gsti.gst_pct")} *</label>
              <input id="gstb-rate" type="number" min="0" max={GST_MAX} step="any" list="gstb-rates" value={d.billRate} onWheel={noWheel}
                onChange={(e) => set({ rate: e.target.value })} style={I} /></div>
          )}
          {d.ours && /^\d{2}/.test(d.gstin) ? (
            <div><span style={L}>{t("gsti.tax_kind")}</span>
              <div style={{ fontSize: 12, color: T.t2, lineHeight: "30px" }}>{d.intra ? t("gsti.kind_intra") : t("gsti.kind_inter")}</div></div>
          ) : seg(t("gsti.tax_kind"), !!g.intra, [[true, "CGST + SGST"], [false, "IGST"]], (v) => set({ intra: v }))}
        </div>
        <datalist id="gstb-rates">{GST_SLABS.map((r) => <option key={r} value={r} />)}</datalist>

        {d.items && (
          <div className="gbf-box" style={{ marginTop: 10, border: `1px solid ${T.b1}`, borderRadius: 7, overflow: "hidden" }}>
            <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 110px 80px", gap: 8, padding: "5px 10px", background: T.surfaceB, fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>
              <span>{t("gsti.l_item")}</span><span style={{ textAlign: "right" }}>{t("gsti.l_amount")}</span><span style={{ textAlign: "right" }}>{t("gsti.gst_pct")}</span>
            </div>
            {lines.map((l) => (
              <div key={l.key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 110px 80px", gap: 8, padding: "4px 10px", borderTop: `1px solid ${T.b1}`, alignItems: "center" }}>
                <span style={{ fontSize: 12, color: T.t1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.name || "—"}</span>
                <span style={{ fontSize: 12, color: T.t2, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{inr2(l.amount)}</span>
                <span style={{ display: "flex", justifyContent: "flex-end" }}>
                  <input type="number" min="0" max={GST_MAX} step="any" list="gstb-rates" value={d.lineRate(l)} aria-label={`${t("gsti.gst_pct")} — ${l.name || ""}`} onWheel={noWheel}
                    onChange={(e) => { const v = e.target.value; onChange((x) => ({ ...x, lineRates: { ...(x.lineRates || {}), [l.key]: v } })); }}
                    style={{ ...S, borderColor: okRate(d.lineRate(l)) ? T.b1 : T.red }} />
                </span>
              </div>
            ))}
          </div>
        )}

        {d.zero && <div style={{ marginTop: 8, fontSize: 11.5, color: T.amb, background: T.ambL, borderRadius: 6, padding: "6px 9px" }}>{t("fin_gstb.zero_hint")}</div>}

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end", padding: "8px 11px", borderRadius: 7, background: T.surfaceB, border: `1px solid ${T.b1}`, marginTop: 10 }}>
          {sum(t("gsti.s_taxable"), inr2(c.taxable))}
          {d.intra ? <>{sum("CGST", inr2(c.half))}{sum("SGST", inr2(c.half))}</> : sum("IGST", inr2(c.tax))}
          {sum(t("gsti.s_round"), inr2(c.round))}
          <div style={{ marginLeft: "auto" }}>{sum(payLabel || t("fin_gstb.pay_vendor"), inr2(c.total), true)}</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
          <label style={{ fontSize: 12, color: T.t2, display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
            <input type="checkbox" checked={!!g.itc} onChange={(e) => set({ itc: e.target.checked })} style={{ accentColor: T.ind }} /> {t("gsti.itc")}
          </label>
          {d.missing && <span style={{ fontSize: 11.5, color: T.amb, fontWeight: 600 }}>{d.missing}</span>}
        </div>
      </>)}
    </div>
  );
}

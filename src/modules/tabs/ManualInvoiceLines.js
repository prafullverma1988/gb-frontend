// ════════════════════════════════════════════════════════════════
// Manual Invoice ka customer, line aur jod (7 Dec 2026, Prafull: "manual billing
// me client name library se ana chahiye aur unit and auto total nahi aa raha hai").
//
// - Customer: Party library ke client (New Estimate wala hi picker). Estimate ka
//   customer pehle se bhara aata hai; purane bill ka likha naam bhi list me rehta hai.
// - Unit: Library ki UOM list (estimate ki line jaisa UnitSelect) — pehle form unit
//   server ko bhejta hi nahi tha, isliye bill par unit nahi aata tha.
// - Har line ka ₹ (qty × rate) aur neeche Gross / Retention / TDS / Tax / Net —
//   server (POST /customer-estimates/invoices, source manual) jaisa hi formula.
// ════════════════════════════════════════════════════════════════
import React from "react";
import { t } from "../../i18n";
import { T } from "../shared/tokens";
import SearchSelect from "../../components/SearchSelect";
import UnitSelect, { DEFAULT_UNIT, withUnit } from "../crm/EstimateUnit";
import { PROJ_CLIENT, customerOptions } from "../EstimateBuilderModal";

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(num(n) * 100) / 100;
const fmtC = (v) => "₹" + num(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const norm = (s) => String(s || "").trim().toLowerCase();
const INV_CUR = "__inv_current__";

export const blankManualLine = () => ({ description: "", unit: DEFAULT_UNIT, qty: "", rate: "" });
// Submit wala hi niyam — jo line bill me jaayegi wahi jod me
export const isFilledLine = (i) => !!(i && i.description && i.qty && i.rate);

// Server jaisa: har line r2(qty × rate), Gross = jod; Retention / TDS / Tax Gross par; Net = Gross − Ret − TDS + Tax
export function manualTotals(items, pcts = {}) {
  const gross = r2((items || []).filter(isFilledLine).reduce((a, i) => a + r2(num(i.qty) * num(i.rate)), 0));
  const ret = r2(gross * num(pcts.retention_pct) / 100);
  const tds = r2(gross * num(pcts.tds_pct) / 100);
  const tax = r2(gross * num(pcts.tax_pct) / 100);
  return { gross, ret, tds, tax, net: r2(gross - ret - tds + tax) };
}

// Picker ki list + abhi ka value. Library me na mila naam (purana bill / archive party) list me upar.
export function invCustomerPick(customers, clientName, form) {
  const opts = customerOptions(customers, clientName);
  const id = form.customer_id ? String(form.customer_id) : "";
  const n = String(form.customer_name || "").trim();
  let hit = id ? opts.find((o) => String(o.id) === id) : null;
  if (!hit && n) hit = opts.find((o) => norm(o.name) === norm(n));
  if (!hit && n) { hit = { id: id || INV_CUR, name: n }; opts.unshift(hit); }
  return { options: opts, value: hit ? hit.id : "" };
}
// Chuna option → form ke customer_id / customer_name (project ka client / purana naam = sirf naam)
export function invCustomerOf(options, id) {
  const o = (options || []).find((x) => String(x.id) === String(id));
  if (!o) return { customer_id: "", customer_name: "" };
  if (o.id === PROJ_CLIENT || o.id === INV_CUR) return { customer_id: "", customer_name: o.name };
  return { customer_id: o.id, customer_name: o.name };
}

export function ManualInvoiceCustomer({ customers, clientName, form, onChange, lblS }) {
  const { options, value } = invCustomerPick(customers, clientName, form);
  return (
    <div data-minv-customer>
      <label style={lblS}>{t("estimate.customer_name")}</label>
      <SearchSelect value={value} options={options} onChange={(id) => onChange(invCustomerOf(options, id))}
        placeholder={t("estimate_builder.search_or_pick_a_customer")} />
      <div style={{ fontSize: 10, color: T.t4, marginTop: 3 }}>{t("estimate.minv_cust_hint")}</div>
    </div>
  );
}

const COLS = "minmax(0,1fr) 120px 76px 96px 96px 32px";
export function ManualInvoiceLines({ items, onChange, inpS }) {
  const set = (ii, fn) => onChange(items.map((x, i) => (i === ii ? fn(x) : x)));
  const heads = [t("common.description"), t("common.unit"), t("common.qty"), t("common.rate"), t("estimate.minv_amount"), ""];
  return (<>
    <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: COLS, gap: 6, marginBottom: 6, background: T.surface }}>
      {heads.map((h, i) => <span key={i} style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", textAlign: i === 4 ? "right" : "left" }}>{h}</span>)}
    </div>
    {items.map((it, ii) => {
      const amt = r2(num(it.qty) * num(it.rate));
      return (
        <div key={ii} data-minv-line={ii} style={{ display: "grid", gridTemplateColumns: COLS, gap: 6, marginBottom: 4, alignItems: "center" }}>
          <input value={it.description} onChange={(e) => { const v = e.target.value; set(ii, (x) => ({ ...x, description: v })); }} placeholder={t("estimate.e_g_termite_treatment")} style={inpS} />
          <UnitSelect value={it.unit || ""} onChange={(u) => set(ii, (x) => withUnit(x, u))} dataKey={ii} style={{ width: "100%" }} />
          <input type="number" value={it.qty} onChange={(e) => { const v = e.target.value; set(ii, (x) => ({ ...x, qty: v })); }} placeholder="0" style={inpS} />
          <input type="number" value={it.rate} onChange={(e) => { const v = e.target.value; set(ii, (x) => ({ ...x, rate: v })); }} placeholder="0" style={inpS} />
          <span data-minv-amt style={{ textAlign: "right", fontSize: 12, fontWeight: 700, color: amt > 0 ? T.t1 : T.t4, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{amt > 0 ? fmtC(amt) : "—"}</span>
          <button type="button" aria-label={t("common.remove")} onClick={() => { const arr = items.filter((_, i) => i !== ii); onChange(arr.length ? arr : [blankManualLine()]); }}
            style={{ background: T.redL, color: T.red, border: "none", borderRadius: 5, fontSize: 14, cursor: "pointer", height: 30 }}>×</button>
        </div>
      );
    })}
    <button type="button" onClick={() => onChange([...items, blankManualLine()])}
      style={{ marginTop: 6, background: T.bluL, color: T.blu, border: "1px dashed " + T.bluM, borderRadius: 5, padding: "5px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>{t("estimate.add_line")}</button>
  </>);
}

export function ManualInvoiceTotals({ items, form }) {
  const s = manualTotals(items, form);
  const row = (k, label, val, net) => (
    <div key={k} data-minv-total={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: net ? "7px 12px" : "4px 12px",
      fontSize: net ? 13 : 12, fontWeight: net ? 800 : 500, color: net ? T.ind : T.t2, background: net ? T.indL : "transparent" }}>
      <span>{label}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{val}</span>
    </div>
  );
  return (
    <div data-minv-totals style={{ marginTop: 12, marginLeft: "auto", width: 300, maxWidth: "100%", border: "1px solid " + T.b1, borderRadius: 8, overflow: "hidden", background: T.surfaceB, paddingTop: 4 }}>
      {row("gross", t("common.gross"), fmtC(s.gross))}
      {num(form.retention_pct) > 0 && row("ret", t("estimate.retention_retention_pct", { retention_pct: num(form.retention_pct) }), "−" + fmtC(s.ret))}
      {num(form.tds_pct) > 0 && row("tds", t("estimate.tds_tds_pct", { tds_pct: num(form.tds_pct) }), "−" + fmtC(s.tds))}
      {num(form.tax_pct) > 0 && row("tax", t("estimate.minv_tax_pct", { pct: num(form.tax_pct) }), "+" + fmtC(s.tax))}
      {row("net", t("estimate.net_receivable"), fmtC(s.net), true)}
    </div>
  );
}

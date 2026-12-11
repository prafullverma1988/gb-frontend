// ════════════════════════════════════════════════════════════════
// Client invoice ka byora — EK jagah (7 Dec 2026).
// Pehle ye sirf Estimate → Invoices ke drawer me tha. Prafull: "invoice party ke
// ledger me … click pe invoice detail khulna chahiye" — ab Finance (Party Ledger,
// Fin Activity …) ka drawer bhi yahi dikhata hai, taaki dono jagah ek jaisa rahe.
// Data: GET /customer-estimates/invoices/:id (invoice + items + payments).
// ════════════════════════════════════════════════════════════════
import React from "react";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";

export const fmtC = (v) => "₹" + (parseFloat(v) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

// Header ka chhota label: Auto / Manual / Customer invoice
export function invoiceKindLabel(inv) {
  if (!inv) return "";
  return inv.source === "auto" ? t("estimate.auto_invoice") : inv.source === "manual" ? t("estimate.manual_invoice_2") : t("estimate.customer_invoice");
}

const head = { fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 };

export default function InvoiceDetailBody({ inv }) {
  if (!inv) return null;
  const items = inv.items || [];
  const payments = inv.payments || [];
  const paid = payments.reduce((s, p) => s + (parseFloat(p.amount_received) || 0), 0);
  const due = Math.max(0, (parseFloat(inv.net_receivable) || 0) - paid);
  const isAuto = inv.source === "auto";
  const cols = "1.5fr 90px 60px 75px 90px";
  return (
    <div data-testid="inv-detail-body">
      {Number(inv.is_over_bill) === 1 && (
        <div style={{ margin: "14px 18px 0", padding: "12px 14px", borderRadius: 8, background: "#FEF2F2", border: "1px solid #FCA5A5" }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "#991B1B", letterSpacing: ".3px", textTransform: "uppercase", marginBottom: 5, display: "flex", alignItems: "center", gap: 6 }}>
            {t("estimate.over_bill_invoice")}
            {inv.linked_invoice_id && (
              <span style={{ fontWeight: 600, fontSize: 10, padding: "2px 7px", background: "white", border: "1px solid #FCA5A5", borderRadius: 10, letterSpacing: 0, textTransform: "none" }}>{t("estimate.linked_to_normal_portion_inv_linked", { linked_invoice_id: inv.linked_invoice_id })}</span>
            )}
          </div>
          <div style={{ fontSize: 11.5, color: "#7F1D1D", lineHeight: 1.5 }}>
            <b>{t("common.reason_2")}</b> {inv.over_bill_reason || t("estimate.no_reason_recorded")}
          </div>
          <div style={{ fontSize: 10, color: "#991B1B", marginTop: 6, fontStyle: "italic" }}>{t("estimate.this_invoice_bills_quantity_beyond_the")}</div>
        </div>
      )}
      <div style={{ padding: "16px 18px" }}>
        {/* Kahan se aayi */}
        <div style={{ background: T.surfaceB, borderRadius: 8, padding: "12px 14px", marginBottom: 12 }}>
          <div style={{ ...head, marginBottom: 8 }}>{t("estimate.origin")}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <div style={{ fontSize: 10, color: T.t4, marginBottom: 2 }}>{t("common.project")}</div>
              <div style={{ fontSize: 12, color: T.t1, fontWeight: 600 }}>{inv.project_name || "—"}</div>
              {inv.city_name && <div style={{ fontSize: 10, color: T.t4 }}>{inv.city_name}</div>}
            </div>
            <div>
              <div style={{ fontSize: 10, color: T.t4, marginBottom: 2 }}>{t("common.customer")}</div>
              <div style={{ fontSize: 12, color: T.t1, fontWeight: 600 }}>{inv.customer_name || "—"}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: T.t4, marginBottom: 2 }}>{t("crm.created_by")}</div>
              <div style={{ fontSize: 12, color: T.t1, fontWeight: 600 }}>{inv.created_by_name ? inv.created_by_name : (isAuto ? t("estimate.system_auto_bill") : "—")}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: T.t4, marginBottom: 2 }}>{t("common.estimate")}</div>
              <div style={{ fontSize: 12, color: T.t1, fontWeight: 600 }}>{inv.estimate_no || t("estimate.ad_hoc_manual")}</div>
              {inv.billing_method && <div style={{ fontSize: 10, color: T.t4 }}>{inv.billing_method}</div>}
            </div>
          </div>
        </div>

        {/* Auto-bill: kis task se bana */}
        {isAuto && inv.triggered_by_task_id && (
          <div style={{ background: "#F5F3FF", border: "1px solid #DDD6FE", borderRadius: 8, padding: "10px 12px", marginBottom: 12 }}>
            <div style={{ ...head, color: "#6D28D9", marginBottom: 4 }}>{t("projects.triggered_by_task")}</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{inv.trigger_task_title || inv.trigger_task_name || ("Task #" + inv.triggered_by_task_id)}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: T.grn, fontVariantNumeric: "tabular-nums" }}>{inv.trigger_task_progress}%</span>
            </div>
          </div>
        )}

        {/* Lines */}
        <div style={head}>{t("estimate.line_items_items", { items: items.length })}</div>
        <div data-testid="inv-detail-lines" className="gbf-box" style={{ border: "1px solid " + T.b1, borderRadius: 8, overflow: "hidden", marginBottom: 14 }}>
          <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: cols, padding: "7px 12px", background: T.surfaceB, borderBottom: "1px solid " + T.b1 }}>
            {[t("inv_detail.col_item"), t("inv_detail.col_milestone"), t("inv_detail.col_qty"), t("inv_detail.col_rate"), t("inv_detail.col_amount")].map((h, i) => (
              <span key={i} style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", textAlign: i >= 2 ? "right" : "left", paddingRight: (i === 2 || i === 3) ? 6 : 0 }}>{h}</span>
            ))}
          </div>
          {items.length === 0 && <div style={{ padding: "20px", textAlign: "center", color: T.t4, fontSize: 11.5 }}>{t("estimate.no_line_items")}</div>}
          {items.map((it, idx) => (
            <div key={idx} data-inv-line={idx} style={{ display: "grid", gridTemplateColumns: cols, padding: "9px 12px", borderBottom: idx < items.length - 1 ? "1px solid " + T.b1 : "none", alignItems: "center" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: T.t1 }}>{it.clean_description || it.description}</span>
              <span style={{ fontSize: 10.5, color: T.blu, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.milestone_name || "—"}</span>
              <span style={{ fontSize: 11.5, color: T.t2, textAlign: "right", paddingRight: 6, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{parseFloat(it.qty || 0)}{it.unit ? " " + it.unit : ""}</span>
              <span style={{ fontSize: 11.5, color: T.t2, textAlign: "right", paddingRight: 6, fontVariantNumeric: "tabular-nums" }}>{fmtC(it.rate)}</span>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{fmtC(it.this_invoice_amount)}</span>
            </div>
          ))}
        </div>

        {/* Rakam ka byora: gross − retention − TDS + tax */}
        <div style={head}>{t("estimate.computation")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
          {[
            { k: "g", l: t("common.gross"), v: inv.gross_amount, c: T.t1 },
            { k: "r", l: t("inv_detail.retention_pct", { pct: inv.retention_pct || 0 }), v: inv.retention_amt, c: T.amb, sign: "−" },
            { k: "d", l: t("inv_detail.tds_pct", { pct: inv.tds_pct || 0 }), v: inv.tds_amt, c: T.red, sign: "−" },
            { k: "x", l: t("inv_detail.tax_pct", { pct: inv.tax_pct || 0 }), v: inv.tax_amt, c: T.blu, sign: "+" },
          ].map((r) => (
            <div key={r.k} style={{ background: T.surfaceB, borderRadius: 7, padding: "8px 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 11, color: T.t3 }}>{r.l}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: r.c, fontVariantNumeric: "tabular-nums" }}>{r.sign || ""}{fmtC(r.v)}</span>
            </div>
          ))}
        </div>

        {/* Net + aaya + baaki */}
        <div data-testid="inv-detail-net" style={{ background: "linear-gradient(135deg, #ECFDF5, #D1FAE5)", border: "1.5px solid " + T.grnM, borderRadius: 8, padding: "12px 14px", marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#065F46", textTransform: "uppercase", letterSpacing: ".4px" }}>{t("estimate.net_receivable")}</span>
            <span style={{ fontSize: 18, fontWeight: 800, color: "#065F46", fontVariantNumeric: "tabular-nums" }}>{fmtC(inv.net_receivable)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#065F46" }}>
            <span>{t("finance.received")} <b>{fmtC(paid)}</b></span>
            <span>{t("estimate.due")} <b style={{ color: due > 0 ? T.red : T.grn }}>{fmtC(due)}</b></span>
          </div>
        </div>

        {payments.length > 0 && (<>
          <div style={head}>{t("estimate.payments_payments", { payments: payments.length })}</div>
          <div style={{ border: "1px solid " + T.b1, borderRadius: 8, overflow: "hidden", marginBottom: 14 }}>
            {payments.map((p, idx) => (
              <div key={p.id} style={{ display: "grid", gridTemplateColumns: "100px 1fr 100px", gap: 8, padding: "9px 12px", alignItems: "center", borderBottom: idx < payments.length - 1 ? "1px solid " + T.b1 : "none" }}>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{String(p.payment_date || "").slice(0, 10)}</span>
                <span style={{ fontSize: 12, color: T.t1 }}>{p.payment_mode}{p.reference_no && <span style={{ color: T.t4 }}> · {p.reference_no}</span>}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: T.grn, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{fmtC(p.amount_received)}</span>
              </div>
            ))}
          </div>
        </>)}

        {inv.remark && (
          <div style={{ padding: "10px 12px", background: T.surfaceB, borderRadius: 7, fontSize: 11.5, color: T.t3, fontStyle: "italic", lineHeight: 1.5, marginBottom: 14 }}>"{inv.remark}"</div>
        )}
      </div>
    </div>
  );
}

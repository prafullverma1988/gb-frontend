// ════════════════════════════════════════════════════════════════
// Client invoice ka drawer — Finance se (7 Dec 2026).
// Party Ledger / Fin Activity me "Sales Invoice · INV/…" row dabao → yahan asli
// invoice: kahan se aayi, har line (kaam · qty · rate · rakam), gross / katauti /
// net, kitna aaya, kitna baaki, payments — Estimate → Invoices jaisa hi
// (components/InvoiceDetailBody). PDF / Share wahi purane (FinanceModule ke).
// Badalna / mitana Estimate → Invoices se hi (yahan sirf dekhna).
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useState } from "react";
import api from "../config/api";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";
import InvoiceDetailBody, { invoiceKindLabel } from "./InvoiceDetailBody";

const btn = { background: "white", border: "1px solid " + T.b1, color: T.t2, borderRadius: 6, padding: "7px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };

export default function CustomerInvoiceDrawer({ invoiceId, onClose, onDownload = null, onShare = null }) {
  const [inv, setInv] = useState(null);
  const [state, setState] = useState("loading");   // loading · ok · missing · error
  useEffect(() => {
    let alive = true;
    setInv(null); setState("loading");
    api.get("/customer-estimates/invoices/" + invoiceId)
      .then((r) => { if (!alive) return; if (r?.success && r.data) { setInv(r.data); setState("ok"); } else setState(r?._status === 404 ? "missing" : "error"); })
      .catch(() => { if (alive) setState("error"); });
    return () => { alive = false; };
  }, [invoiceId]);
  const isAuto = inv && inv.source === "auto";
  return (<>
    <div onMouseDown={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 1500, backdropFilter: "blur(2px)" }} />
    <div role="dialog" data-testid="cust-inv-drawer" onClick={(e) => e.stopPropagation()}
      style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 540, maxWidth: "100vw", background: T.surface, boxShadow: "-12px 0 32px rgba(0,0,0,0.2)", zIndex: 1501, display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "14px 18px", background: isAuto ? "#F5F3FF" : T.t1, color: isAuto ? "#5B21B6" : "white", flexShrink: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.7, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 3 }}>{inv ? invoiceKindLabel(inv) : t("estimate.customer_invoice")}</div>
            <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 3 }}>{(inv && inv.invoice_no) || "—"}</div>
            {inv && <div style={{ fontSize: 11, opacity: 0.7 }}>{String(inv.invoice_date || "").slice(0, 10)}{inv.estimate_no && <> · {inv.estimate_no}</>}</div>}
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {inv && <span style={{ padding: "4px 10px", borderRadius: 14, background: isAuto ? "white" : "rgba(255,255,255,0.15)", color: isAuto ? "#7C3AED" : "white", fontSize: 10.5, fontWeight: 700 }}>{inv.status}</span>}
            <button type="button" onClick={onClose} aria-label={t("common.close")} style={{ background: "none", border: "none", color: isAuto ? "#7C3AED" : "rgba(255,255,255,0.7)", fontSize: 22, cursor: "pointer", lineHeight: 1, padding: 0 }}>×</button>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {state === "loading" && <div style={{ textAlign: "center", padding: "40px 20px", color: T.t4, fontSize: 13 }}>{t("projects.loading_invoice")}</div>}
        {state === "missing" && <div data-testid="cust-inv-missing" style={{ margin: 18, padding: "12px 14px", borderRadius: 8, background: T.ambL, color: T.amb, fontSize: 12.5 }}>{t("inv_detail.missing")}</div>}
        {state === "error" && <div role="alert" style={{ margin: 18, padding: "12px 14px", borderRadius: 8, background: T.redL, color: T.red, fontSize: 12.5 }}>{t("inv_detail.load_failed")}</div>}
        {state === "ok" && <InvoiceDetailBody inv={inv} />}
      </div>
      <div style={{ padding: "12px 18px", borderTop: "1px solid " + T.b1, background: T.surfaceB, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexShrink: 0 }}>
        <span style={{ fontSize: 10.5, color: T.t4 }}>{state === "ok" ? t("inv_detail.edit_where") : ""}</span>
        <div style={{ display: "flex", gap: 8 }}>
          {state === "ok" && onDownload && <button type="button" data-testid="cust-inv-pdf" onClick={onDownload} style={btn}>{t("estimate.pdf")}</button>}
          {state === "ok" && onShare && <button type="button" data-testid="cust-inv-share" onClick={onShare} style={{ ...btn, color: T.grn, borderColor: T.grnM }}>{t("transaction_detail.share")}</button>}
          <button type="button" onClick={onClose} style={btn}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  </>);
}

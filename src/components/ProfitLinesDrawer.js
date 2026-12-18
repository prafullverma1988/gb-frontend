// ════════════════════════════════════════════════════════════════
// Profit / Project Dashboard — "is aankde me kya-kya hai" (19 Dec 2026, Prafull:
// "kisi bhi jagah click pe uske real data me pahuche").
// Aankda dabao → yahan uski entry ki list (Kul = wahi aankda) → line dabao →
// asli bill / invoice / GRN ka drawer. Neeche se project ka sahi tab.
// Server: GET /profit-dashboard/project/:id/lines?bucket= (gb-backend utils/profitLines.js).
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useState } from "react";
import api from "../config/api";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";
import { BackClose } from "../utils/backNav";
import TransactionDetailDrawer from "./TransactionDetailDrawer";
import CustomerInvoiceDrawer from "./CustomerInvoiceDrawer";
import MaterialFlowDrawer from "./MaterialFlowDrawer";

const num = (v) => Number(v) || 0;
const inr = (v) => (num(v) < 0 ? "−₹" : "₹") + Math.round(Math.abs(num(v))).toLocaleString("en-IN");
const dmy = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : ""; };

// Aankda → project ka kaun sa tab (aur Estimate ka kaun sa hissa)
export const BUCKET_TAB = {
  invoice: "estimate", to_receive: "estimate", received: "transaction",
  material: "transaction", material_bill: "transaction", store: "material",
  labour: "subcon", site: "transaction", machine: "equipment", cost: "transaction",
  payables: "party", unbilled: "party", ra_pending: "subcon", grn_unbilled: "material", store_transit: "material",
};
// Line jiska apna drawer nahi — project ke kis tab me dikhti hai
const KIND_TAB = { opening: "estimate", ra_bill: "subcon", transfer: "material", store_back: "material", issue: "material", oil: "equipment" };
const PAID_TYPES = ["payment", "party_payment"];

// Project ka tab kholne se pehle Estimate ko batao kaun sa hissa (TabEstimate ek baar padhta hai).
export function goProjectTab(go, projectId, tab) {
  if (!go || !tab) return;
  try { if (tab === "estimate") sessionStorage.setItem("est_open_sub", JSON.stringify({ pid: Number(projectId), sub: "invoice", at: Date.now() })); } catch (_) {}
  go(tab);
}

export default function ProfitLinesDrawer({ projectId, bucket, onClose, onGoTab }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [txn, setTxn] = useState(null);
  const [invId, setInvId] = useState(null);
  const [grnId, setGrnId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [rev, setRev] = useState(0);   // entry badli → list dobara

  useEffect(() => {
    let live = true;
    setD(null); setErr("");
    api.get(`/profit-dashboard/project/${projectId}/lines?bucket=${bucket}`, { timeoutMs: 60000 })
      .then((r) => { if (!live) return; if (r && r.success) setD(r.data); else setErr((r && r.message) || t("plines.load_fail")); })
      .catch((e) => { if (live) setErr((e && e.message) || t("plines.load_fail")); });
    return () => { live = false; };
  }, [projectId, bucket, rev]);

  const openTxn = async (id) => {
    setBusyId("txn" + id);
    const r = await api.get(`/finance/transactions?ids=${id}`).catch((e) => ({ message: e.message }));
    setBusyId(null);
    const row = r && r.success && Array.isArray(r.data) ? r.data[0] : null;
    if (row) setTxn(row);
    else if (window.toast && window.toast.error) window.toast.error((r && r.message) || t("plines.txn_not_found"));
  };
  const go = (tab) => { if (onGoTab) { onClose(); goProjectTab(onGoTab, projectId, tab); } };
  const openRow = (r) => {
    if (r.kind === "txn") return openTxn(r.id);
    if (r.kind === "invoice") return setInvId(r.id);
    if (r.kind === "cust_payment" && r.invoice_id) return setInvId(r.invoice_id);
    if (r.kind === "grn") return setGrnId(r.id);
    if (KIND_TAB[r.kind]) return go(KIND_TAB[r.kind]);
    return null;
  };
  const canOpen = (r) => r.kind === "txn" || r.kind === "invoice" || r.kind === "grn" || (r.kind === "cust_payment" && r.invoice_id) || (KIND_TAB[r.kind] && !!onGoTab);

  const tab = BUCKET_TAB[bucket];
  const groups = (d && d.groups) || [];
  const nRows = groups.reduce((s, g) => s + g.rows.length, 0);

  return (<>
    <BackClose onClose={onClose} />
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.4)", zIndex: 1300 }} />
    <div role="dialog" data-testid="profit-lines-drawer"
      style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 560, maxWidth: "100vw", background: T.surface, zIndex: 1301,
        display: "flex", flexDirection: "column", boxShadow: "-12px 0 32px rgba(0,0,0,0.18)", fontFamily: "inherit" }}>
      <div style={{ padding: "14px 18px 12px", borderBottom: `1px solid ${T.b1}`, flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <div style={{ marginRight: "auto", minWidth: 0 }}>
            <div style={{ fontSize: 11.5, color: T.t3, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d ? d.project.name : " "}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.t1, marginTop: 2 }}>{t("plines.title_" + bucket)}</div>
          </div>
          <button type="button" onClick={onClose} aria-label={t("plines.close")}
            style={{ background: "white", border: `1px solid ${T.b1}`, borderRadius: 6, padding: "5px 10px", cursor: "pointer", fontSize: 13, color: T.t2, fontFamily: "inherit" }}>✕</button>
        </div>
        {d ? (
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 8 }}>
            <span data-testid="profit-lines-total" style={{ fontSize: 22, fontWeight: 700, color: T.t1, fontVariantNumeric: "tabular-nums" }}>{inr(d.total)}</span>
            <span style={{ fontSize: 12, color: T.t3 }}>{t("plines.rows_n", { n: nRows })}</span>
          </div>
        ) : null}
        {d && d.two_books ? <div style={{ fontSize: 12, color: T.amb, marginTop: 6, lineHeight: 1.45 }}>{t("plines.two_books")}</div> : null}
        {d && bucket === "grn_unbilled" && groups.some((g) => g.rows.some((r) => r.no_rate)) ? <div style={{ fontSize: 12, color: T.t3, marginTop: 6, lineHeight: 1.45 }}>{t("plines.grn_note")}</div> : null}
        {d && bucket === "unbilled" && nRows ? <div style={{ fontSize: 12, color: T.t3, marginTop: 6, lineHeight: 1.45 }}>{t("plines.unbilled_note")}</div> : null}
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: "4px 18px 18px" }}>
        {err ? <div style={{ color: T.red, fontSize: 13, padding: "16px 0" }}>{err}</div> : null}
        {!d && !err ? <div style={{ color: T.t3, fontSize: 13, padding: "20px 0" }}>{t("common.loading_2")}</div> : null}
        {d && !groups.length ? <div style={{ color: T.t3, fontSize: 13, padding: "20px 0" }}>{t("plines.empty")}</div> : null}
        {groups.map((g, gi) => {
          const paid = g.key === "party" ? g.rows.filter((r) => PAID_TYPES.includes(r.type)).reduce((s, r) => s + num(r.amount), 0) : 0;
          const billed = g.key === "party" ? g.rows.filter((r) => !PAID_TYPES.includes(r.type)).reduce((s, r) => s + (r.type === "material_return" ? -1 : 1) * num(r.amount), 0) : 0;
          return (
            <div key={g.key + gi} style={{ marginTop: 14, opacity: g.counted ? 1 : 0.75 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, paddingBottom: 6, borderBottom: `1px solid ${T.b1}` }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: T.t1, marginRight: "auto" }}>
                  {g.key === "party" ? g.title : t("plines.g_" + g.key)}
                  <span style={{ fontWeight: 400, color: T.t4 }}> · {g.rows.length}</span>
                </div>
                {!g.counted ? <span style={{ fontSize: 11, color: T.amb, background: T.ambL, borderRadius: 4, padding: "1px 6px" }}>{t("plines.not_counted")}</span> : null}
                <div style={{ fontSize: 12.5, fontWeight: 700, color: g.counted ? T.t1 : T.t4, fontVariantNumeric: "tabular-nums", textDecoration: g.counted ? "none" : "line-through" }}>{inr(g.total)}</div>
              </div>
              {g.key === "party" ? <div style={{ fontSize: 11.5, color: T.t3, padding: "5px 0 2px" }}>{t("plines.party_split", { paid: inr(paid), billed: inr(billed) })}</div> : null}
              {g.rows.map((r) => {
                const open = canOpen(r);
                const neg = g.sign < 0 || (g.key === "party" && !PAID_TYPES.includes(r.type) && r.type !== "material_return");
                // Party wale hisse me upar "Payment" / "Bill" — party ka naam hisse ke sir par hai.
                const tyLabel = g.key === "party" ? t("plines.ty_" + (PAID_TYPES.includes(r.type) ? "payment" : r.type === "material_return" ? "return" : "bill")) : null;
                const meta = [r.doc, r.note, r.status && r.kind !== "txn" ? r.status : null,
                  r.due ? t("plines.due", { d: dmy(r.due) }) : null,
                  r.bill_amount != null && Math.abs(num(r.bill_amount) - num(r.amount)) > 0.5 ? t("plines.bill_of", { amt: inr(r.bill_amount) }) : null,
                  r.no_rate ? t("plines.no_rate", { n: r.no_rate }) : null,
                  r.lines && r.kind === "opening" ? t("plines.lines_n", { n: r.lines }) : null].filter(Boolean).join(" · ");
                return (
                  <button type="button" key={r.kind + r.id} disabled={!open || busyId === r.kind + r.id} onClick={() => openRow(r)} data-testid="profit-line-row"
                    title={open ? (KIND_TAB[r.kind] ? t("plines.open_tab_hint", { tab: t("plines.tab_" + KIND_TAB[r.kind]) }) : t("plines.open_hint")) : undefined}
                    style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, textAlign: "left", background: "none", border: "none", borderBottom: `1px solid ${T.b1}`,
                      padding: "8px 2px", cursor: open ? "pointer" : "default", fontFamily: "inherit", color: T.t1 }}>
                    <span style={{ width: 62, flexShrink: 0, fontSize: 12, color: T.t3, fontVariantNumeric: "tabular-nums" }}>{dmy(r.date) || "—"}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {tyLabel || r.party || r.doc || t("plines.kind_" + r.kind)}
                      </span>
                      {meta && meta !== r.doc ? <span style={{ display: "block", fontSize: 11.5, color: T.t3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{meta}</span>
                        : (g.key !== "party" && r.party && r.doc ? <span style={{ display: "block", fontSize: 11.5, color: T.t3 }}>{r.doc}</span> : null)}
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: neg ? T.t3 : T.t1 }}>{neg ? "−" : ""}{inr(r.amount)}</span>
                    <span aria-hidden="true" style={{ width: 10, color: open ? T.ind : "transparent", fontSize: 14 }}>›</span>
                  </button>
                );
              })}
              {g.more ? <div style={{ fontSize: 11.5, color: T.amb, paddingTop: 5 }}>{t("plines.more")}</div> : null}
            </div>
          );
        })}
        {d && groups.length ? <div style={{ fontSize: 11.5, color: T.t4, marginTop: 14, lineHeight: 1.5 }}>{t("plines.foot")}</div> : null}
      </div>

      {onGoTab && tab ? (
        <div style={{ padding: "10px 18px", borderTop: `1px solid ${T.b1}`, flexShrink: 0 }}>
          <button type="button" onClick={() => go(tab)} data-testid="profit-lines-go"
            style={{ background: T.ind, color: "white", border: "none", borderRadius: 7, padding: "8px 14px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            {t("plines.open_in_project", { tab: t("plines.tab_" + tab) })} →
          </button>
        </div>
      ) : null}
    </div>
    {txn ? <TransactionDetailDrawer txn={txn} onClose={() => setTxn(null)} onChanged={() => { setTxn(null); setRev((n) => n + 1); }} /> : null}
    {invId ? <CustomerInvoiceDrawer invoiceId={invId} onClose={() => setInvId(null)} /> : null}
    {grnId ? <MaterialFlowDrawer grnId={grnId} onClose={() => setGrnId(null)} /> : null}
  </>);
}

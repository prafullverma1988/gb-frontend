// ── Reports → GST Bill (GST Phase A, 3 Dec 2026) ─────────────────────────
// Vendor GST bill mahine me jitna PAID hua utne ka deta hai, har delivery ka
// nahi. Ye report mahine ke aakhir ki list hai: har vendor ko kitna payment
// hua aur usme se kitne ka GST bill aana chahiye.
//   • default (server): vendor Regular ya type tay nahi + company ka bank account + mode cash
//     nahi → poora amount, warna 0
//   • har payment par Haan / Nahi + amount badal sakte ho (Finance EDIT) —
//     PATCH /finance/transactions/:id/gst-bill, null = wapas auto
// Server: GET /finance/gst-bill-report?month=YYYY-MM
//         GET /finance/gst-bill-report/payments?month=YYYY-MM[&party_id=ID]
// Phase B (4 Dec 2026): vendor ka aaya hua GST bill yahin daalte hain
// (GstInvoiceModal → /gst-invoices). Bill baaki = pichhla baaki + lena hai − mila.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../config/api";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { can, canAny } from "../../utils/perms";
import GstInvoiceModal from "./GstInvoiceModal";

// Vendor ka GST type yahin se badalna = party EDIT (Library / Finance jaisa niyam)
const PARTY_ROWS = ["Party", "Finance", "Library"];

const inr = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const monthText = (p) => { const [y, m] = String(p).split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" }); };
const has = (n) => Math.abs(Number(n) || 0) > 0.5;
// Minus = vendor ne payment se zyada ka bill de diya
const pendText = (n) => (Number(n) < -0.5 ? t("gstr.extra", { amt: inr(-n) }) : inr(n));
// Jod sirf baaki walo ka; jinka zyada mila wo alag (ek vendor ka zyada doosre ka baaki nahi chukata)
const pendSum = (rows, k) => rows.reduce((s, r) => { const v = Number(r[k]) || 0; if (v < 0) s.extra -= v; else s.due += v; return s; }, { due: 0, extra: 0 });
const pendColor = (n) => (Number(n) > 0.5 ? T.red : Number(n) < -0.5 ? T.amb : T.grn);
const dm = (d) => { if (!d) return "—"; const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }); };
const MOP = { cash: "Cash", cheque: "Cheque", neft: "NEFT", rtgs: "RTGS", imps: "IMPS", upi: "UPI", card: "Card", bank_transfer: "Bank Transfer", online: "Online" };
const mopText = (m) => (m ? MOP[String(m).toLowerCase()] || String(m) : "");
// 'unset' = Library me type nahi chuna aur GSTIN bhi nahi
const typeText = (v) => v === "regular" ? t("gstr.type_regular") : v === "composition" ? t("gstr.type_composition") : v === "none" ? t("gstr.type_none") : t("gstr.type_unset");

// Khule vendor ke upar: GST type wahin tay karo (PUT /finance/parties/:id sirf
// gst_type ke saath — server sirf bheje hue khaane badalta hai)
function VendorTypeBar({ row, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = async (v) => {
    if (busy || v === row.gst_type) return;
    setBusy(true); setErr("");
    const r = await api.put(`/finance/parties/${row.party_id}`, { gst_type: v }).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) onSaved(); else setErr((r && r.message) || t("gstr.save_fail"));
  };
  const opts = [["regular", t("gstr.type_regular")], ["composition", t("gstr.type_composition")], ["none", t("gstr.type_none")]];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0", fontSize: 12, color: T.t3 }}>
      <span>{t("gstr.set_type")}</span>
      <div role="radiogroup" aria-label={t("gstr.set_type")} style={{ display: "inline-flex", border: `1px solid ${T.b1}`, borderRadius: 6, overflow: "hidden", opacity: busy ? 0.6 : 1 }}>
        {opts.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={row.gst_type === v} disabled={busy} onClick={() => pick(v)}
            style={{ padding: "3px 10px", border: "none", fontSize: 11.5, fontWeight: 600, cursor: busy ? "default" : "pointer", fontFamily: "inherit",
              background: row.gst_type === v ? T.indL : T.surface, color: row.gst_type === v ? T.ind : T.t3 }}>{l}</button>
        ))}
      </div>
      {row.gst_type_eff === "unset" && <span style={{ fontSize: 11, color: T.t4 }}>{t("gstr.set_type_hint")}</span>}
      {err && <span style={{ fontSize: 11, color: T.red }}>{err}</span>}
    </div>
  );
}

// Ek payment ka GST bill — dikhana + (Finance EDIT ho to) Haan/Nahi + amount badalna
function GstCell({ p, canEdit, onSaved }) {
  const [edit, setEdit] = useState(null);   // { on, amt }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const amount = Number(p.amount) || 0;
  const bill = Number(p.gst_bill_amount) || 0;
  const send = async (value) => {
    setBusy(true); setErr("");
    const r = await api.patch(`/finance/transactions/${p.id}/gst-bill`, { gst_bill_amount: value }).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) { setEdit(null); onSaved(); return; }
    setErr((r && r.message) || t("gstr.save_fail"));
  };
  const save = () => {
    if (!edit.on) return send(0);
    const v = Number(edit.amt);
    if (String(edit.amt).trim() === "" || !(v >= 0) || v > amount + 0.005) { setErr(t("gstr.amt_over")); return; }
    return send(Math.round(v * 100) / 100);
  };
  const seg = (on) => ({ padding: "3px 10px", border: "none", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", background: on ? T.indL : T.surface, color: on ? T.ind : T.t3 });
  const link = { border: "none", background: "none", padding: 0, fontSize: 11, color: T.ind, cursor: "pointer", fontFamily: "inherit" };

  if (!edit) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
        <span style={{ fontWeight: 600, color: bill > 0 ? T.ind : T.t4 }}>{bill > 0 ? inr(bill) : t("gstr.no")}</span>
        {Number(p.gst_bill_is_default) === 1 || p.gst_bill_is_default === true
          ? <span title={t("gstr.auto_tip")} style={{ fontSize: 10, fontWeight: 600, color: T.t4, border: `1px solid ${T.b1}`, borderRadius: 4, padding: "0 5px" }}>{t("gstr.auto")}</span>
          : null}
        {canEdit && <button type="button" onClick={() => { setErr(""); setEdit({ on: bill > 0, amt: String(bill > 0 ? bill : amount) }); }} style={link}>{t("gstr.edit")}</button>}
      </div>
    );
  }
  const isDefault = Number(p.gst_bill_is_default) === 1 || p.gst_bill_is_default === true;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div role="radiogroup" aria-label={t("gstr.q")} style={{ display: "inline-flex", border: `1px solid ${T.b1}`, borderRadius: 6, overflow: "hidden" }}>
          <button type="button" role="radio" aria-checked={edit.on} onClick={() => setEdit({ ...edit, on: true })} style={seg(edit.on)}>{t("gstr.yes")}</button>
          <button type="button" role="radio" aria-checked={!edit.on} onClick={() => setEdit({ ...edit, on: false })} style={seg(!edit.on)}>{t("gstr.no")}</button>
        </div>
        {edit.on && (
          <input type="number" min="0" step="any" inputMode="decimal" value={edit.amt} aria-label={t("gstr.amt_label")}
            onChange={(e) => { const v = e.target.value; if (v === "" || Number(v) >= 0) setEdit({ ...edit, amt: v }); }}
            onWheel={(e) => e.currentTarget.blur()}
            style={{ width: 100, height: 26, padding: "0 6px", borderRadius: 5, border: `1.5px solid ${Number(edit.amt) > amount + 0.005 ? T.red : T.b1}`, fontSize: 12, fontFamily: "inherit", textAlign: "right", boxSizing: "border-box" }} />
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {!isDefault && <button type="button" disabled={busy} onClick={() => send(null)} style={{ ...link, color: T.t3 }}>{t("gstr.reset")}</button>}
        <button type="button" disabled={busy} onClick={() => setEdit(null)} style={{ ...link, color: T.t3 }}>{t("gstr.cancel")}</button>
        <button type="button" disabled={busy} onClick={save}
          style={{ padding: "3px 10px", borderRadius: 5, border: "none", background: busy ? T.b2 : T.ind, color: "#fff", fontSize: 11.5, fontWeight: 600, cursor: busy ? "default" : "pointer", fontFamily: "inherit" }}>{t("gstr.save")}</button>
      </div>
      {err && <div style={{ fontSize: 11, color: T.red, whiteSpace: "normal", maxWidth: 240, textAlign: "right" }}>{err}</div>}
    </div>
  );
}

export default function GstBillReport() {
  const [month, setMonth] = useState(thisMonth());
  const [onlyBill, setOnlyBill] = useState(true);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);         // party_id jiske payments khule hain
  const [pays, setPays] = useState({});           // party_id → { loading, rows, err }
  const [exporting, setExporting] = useState(false);
  const [modal, setModal] = useState(null);       // { id } purana bill · { preset } naya
  const [notice, setNotice] = useState("");
  const canAdd = can("Finance", "create");
  const canEdit = can("Finance", "edit");
  const canPartyEdit = canAny(PARTY_ROWS, "edit");
  // Excel = Reports EXPORT + Finance EXPORT (paise ka data — Reports ka niyam)
  const canExport = can("Reports", "export") && can("Finance", "export");

  // Mahina badalne ke baad purane mahine ka late jawab screen par na aaye
  const monthRef = useRef(month);
  monthRef.current = month;

  const loadReport = useCallback((quiet) => {
    let alive = true;
    if (!quiet) { setLoading(true); setErr(""); }
    api.get(`/finance/gst-bill-report?month=${month}`)
      .then((r) => { if (!alive || monthRef.current !== month) return; if (r && r.success) { setData(r.data); setErr(""); } else setErr((r && r.message) || t("gstr.load_fail")); })
      .catch((e) => alive && setErr(e.message || t("gstr.load_fail")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [month]);

  useEffect(() => { setOpen(null); setPays({}); setNotice(""); return loadReport(false); }, [loadReport]);

  const loadPays = useCallback(async (partyId) => {
    setPays((m) => ({ ...m, [partyId]: { ...(m[partyId] || {}), loading: true, err: "" } }));
    const [r, b] = await Promise.all([
      api.get(`/finance/gst-bill-report/payments?month=${month}&party_id=${partyId}`).catch((e) => ({ message: e.message })),
      api.get(`/gst-invoices?month=${month}&party_id=${partyId}`).catch((e) => ({ message: e.message })),
    ]);
    if (monthRef.current !== month) return;
    if (!b || !b.success) {
      setPays((m) => ({ ...m, [partyId]: { loading: false, rows: (r && r.success && r.data) || [], bills: (m[partyId] && m[partyId].bills) || [], err: (b && b.message) || t("gstr.b_fail") } }));
      return;
    }
    setPays((m) => ({ ...m, [partyId]: r && r.success
      ? { loading: false, rows: Array.isArray(r.data) ? r.data : [], bills: b.data || [], err: "" }
      : { loading: false, rows: (m[partyId] && m[partyId].rows) || [], bills: b.data || [], err: (r && r.message) || t("gstr.p_fail") } }));
  }, [month]);

  const toggle = (partyId) => {
    if (open === partyId) { setOpen(null); return; }
    setOpen(partyId);
    if (!pays[partyId]) loadPays(partyId);
  };
  // Ek payment save hua → us vendor ke payments + row + totals dobara
  const afterSave = (partyId) => { loadPays(partyId); loadReport(true); };
  // GST bill save / delete hua. Bill apni date ke mahine me ginta hai — doosre
  // mahine ka ho to bata do, warna lagega ki save hi nahi hua.
  const billSaved = (d) => {
    setModal(null);
    const m = String(d.invoice_date).slice(0, 7);
    setNotice(d.deleted ? t("gstr.b_deleted", { no: d.invoice_no })
      : t("gstr.b_saved", { no: d.invoice_no }) + (m !== month ? " " + t("gstr.b_other_month", { month: monthText(m) }) : "") + (d.itc_recheck ? " " + t("gstr.b_recheck") : ""));
    setPays({});
    if (m === month) setOpen(d.party_id);
    if (m === month || open) loadPays(m === month ? d.party_id : open);
    loadReport(true);
  };

  const rows = useMemo(() => {
    const all = (data && data.rows) || [];
    // Khula vendor bana rahe — "Nahi" karte hi row gayab ho to user wapas badal na paaye
    return onlyBill ? all.filter((r) => Number(r.gst_bill_amount) > 0.005 || has(r.opening_pending) || Number(r.bill_count) > 0 || r.party_id === open) : all;
  }, [data, onlyBill, open]);
  const totals = (data && data.totals) || { total_paid: 0, gst_bill_amount: 0, no_bill_amount: 0 };
  const allCount = ((data && data.rows) || []).length;

  const exportXlsx = async () => {
    if (!data) return;
    setExporting(true); setErr("");
    try {
      const [pr, br] = await Promise.all([api.get(`/finance/gst-bill-report/payments?month=${month}`), api.get(`/gst-invoices?month=${month}`)]);
      if (!pr || !pr.success || !Array.isArray(pr.data)) throw new Error((pr && pr.message) || t("gstr.p_fail"));
      if (!br || !br.success) throw new Error((br && br.message) || t("gstr.b_fail"));
      const XLSX = await import("xlsx");
      const all = data.rows || [];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("gstr.col_vendor"), "GSTIN", t("gstr.col_type"), t("gstr.col_count"), t("gstr.t_paid"), t("gstr.t_nobill"), t("gstr.t_bill"), t("gstr.t_opening"), t("gstr.t_got"), t("gstr.t_pending")],
        ...all.map((r) => [r.name, r.gstin || "", typeText(r.gst_type_eff) + (r.gst_type || r.gst_type_eff === "unset" ? "" : ` (${t("gstr.auto")})`), Number(r.payment_count) || 0,
          Number(r.total_paid) || 0, Number(r.no_bill_amount) || 0, Number(r.gst_bill_amount) || 0, Number(r.opening_pending) || 0, Number(r.bill_received) || 0, Number(r.closing_pending) || 0]),
        [t("gstr.total"), "", "", all.reduce((s, r) => s + (Number(r.payment_count) || 0), 0),
          Number(totals.total_paid) || 0, Number(totals.no_bill_amount) || 0, Number(totals.gst_bill_amount) || 0, Number(totals.opening_pending) || 0, Number(totals.bill_received) || 0, Number(totals.closing_pending) || 0],
        ...(has(totals.opening_extra) || has(totals.closing_extra) ? [[t("gstr.x_extra"), "", "", "", "", "", "", -(Number(totals.opening_extra) || 0), "", -(Number(totals.closing_extra) || 0)]] : []),
      ]), t("gstr.sheet_vendors").slice(0, 31));
      // Har payment — sab vendor ek hi request me (party_id nahi bheja)
      const lines = pr.data.map((p) => [p.party_name, String(p.date || "").slice(0, 10), p.account_name || "", mopText(p.mop), p.reference_no || "", p.project_name || "",
        Number(p.amount) || 0, Number(p.gst_bill_amount) || 0, p.gst_bill_is_default ? t("gstr.yes") : t("gstr.no")]);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("gstr.col_vendor"), t("gstr.pc_date"), t("gstr.x_account"), t("gstr.x_mode"), t("gstr.pc_ref"), t("gstr.pc_project"), t("gstr.pc_amount"), t("gstr.pc_bill"), t("gstr.x_auto")],
        ...lines,
      ]), t("gstr.sheet_payments").slice(0, 31));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("gstr.col_vendor"), "GSTIN", t("gstr.bc_no"), t("gstr.pc_date"), t("gstr.bc_taxable"), "CGST", "SGST", "IGST", t("gstr.bc_total"), t("gstr.b_before")],
        ...(br.data || []).map((b) => [b.party_name || "", b.party_gstin, b.invoice_no, String(b.invoice_date).slice(0, 10), Number(b.taxable_amount), Number(b.cgst_amount), Number(b.sgst_amount), Number(b.igst_amount), Number(b.total_amount), Number(b.before_start) ? t("gstr.yes") : ""]),
      ]), t("gstr.sheet_bills").slice(0, 31));
      XLSX.writeFile(wb, `gst-bill_${month}.xlsx`);
    } catch (e) { setErr(e.message || t("gstr.p_fail")); }
    finally { setExporting(false); }
  };

  const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px" };
  const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: 0.4, padding: "8px 10px", textAlign: "right", whiteSpace: "nowrap", background: T.surfaceB };
  const td = { fontSize: 12.5, color: T.t2, padding: "8px 10px", borderTop: `1px solid ${T.b1}`, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const inp = { height: 30, padding: "0 8px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, fontFamily: "inherit", color: T.t1, background: T.surface };
  const addBtn = { padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, border: "none", background: T.ind, color: "#fff", cursor: "pointer", fontFamily: "inherit" };
  const stat = (label, value, color, extra) => (
    <div style={card}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: color || T.t1, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{inr(value)}</div>
      {has(extra) && <div style={{ fontSize: 11, color: T.amb }}>{t("gstr.extra", { amt: inr(extra) })}</div>}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 14 }}>
      {/* Chhanni */}
      <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: T.t3 }}>
          {t("gstr.month")}
          <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} style={inp} />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: T.t2, cursor: "pointer" }}>
          <input type="checkbox" checked={onlyBill} onChange={(e) => setOnlyBill(e.target.checked)} style={{ accentColor: T.ind, width: 14, height: 14 }} />
          {t("gstr.only_bill")}
        </label>
        <div style={{ flex: 1 }} />
        {canAdd && <button type="button" onClick={() => setModal({ preset: {} })} style={addBtn}>+ {t("gstr.b_add")}</button>}
        {canExport && (
          <button onClick={exportXlsx} disabled={!data || exporting}
            style={{ padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, border: `1px solid ${T.grnM}`, background: T.grnL, color: T.grn, cursor: data && !exporting ? "pointer" : "default", fontFamily: "inherit" }}>
            {exporting ? t("gstr.exporting") : t("common.excel")}
          </button>
        )}
      </div>

      {err && <div style={{ ...card, color: T.red, background: T.redL, fontSize: 12.5 }}>{err}</div>}
      {notice && <div role="status" style={{ ...card, color: T.grn, background: T.grnL, fontSize: 12.5, display: "flex", gap: 10 }}><span style={{ flex: 1 }}>{notice}</span>
        <button type="button" aria-label={t("gstr.cancel")} onClick={() => setNotice("")} style={{ border: "none", background: "none", color: T.t4, cursor: "pointer", fontSize: 15, lineHeight: 1 }}>×</button></div>}
      {loading && <div style={{ ...card, textAlign: "center", color: T.t4, fontSize: 12.5 }}>{t("gstr.loading")}</div>}

      {!loading && data && (<>
        {/* Ginti */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10 }}>
          {stat(t("gstr.t_paid"), totals.total_paid)}
          {stat(t("gstr.t_nobill"), totals.no_bill_amount)}
          {stat(t("gstr.t_bill"), totals.gst_bill_amount, T.ind)}
          {stat(t("gstr.t_opening"), totals.opening_pending, undefined, totals.opening_extra)}
          {stat(t("gstr.t_got"), totals.bill_received, T.grn)}
          {stat(t("gstr.t_pending"), totals.closing_pending, pendColor(totals.closing_pending), totals.closing_extra)}
        </div>

        {Number(totals.unset_vendor_count) > 0 && (
          <div style={{ fontSize: 12, color: T.t3, padding: "0 2px" }}>{t("gstr.unset_line", { n: Number(totals.unset_vendor_count) })}</div>
        )}

        {/* Vendor table */}
        <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
          {!rows.length ? (
            <div style={{ padding: "22px 14px", fontSize: 12.5, color: T.t4, textAlign: "center" }}>
              {onlyBill && allCount ? (<>
                {t("gstr.empty_filtered")}{" "}
                <button type="button" onClick={() => setOnlyBill(false)} style={{ border: "none", background: "none", color: T.ind, cursor: "pointer", fontSize: 12.5, fontFamily: "inherit", padding: 0 }}>{t("gstr.show_all")}</button>
              </>) : t("gstr.empty")}
            </div>
          ) : (
            <table className="gbf gbf-c1" style={{ width: "100%", borderCollapse: "collapse", minWidth: 1080 }}>
              <thead><tr>
                <th style={{ ...th, textAlign: "left" }}>{t("gstr.col_vendor")}</th>
                <th style={{ ...th, textAlign: "left" }}>GSTIN</th>
                <th style={{ ...th, textAlign: "left" }}>{t("gstr.col_type")}</th>
                <th style={th}>{t("gstr.col_count")}</th>
                <th style={th}>{t("gstr.t_paid")}</th>
                <th style={th}>{t("gstr.t_nobill")}</th>
                <th style={th}>{t("gstr.t_bill")}</th>
                <th style={th}>{t("gstr.t_opening")}</th>
                <th style={th}>{t("gstr.t_got")}</th>
                <th style={th}>{t("gstr.t_pending")}</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const isOpen = open === r.party_id;
                  const pp = pays[r.party_id];
                  return [
                    <tr key={r.party_id} onClick={() => toggle(r.party_id)} style={{ cursor: "pointer", background: isOpen ? T.surfaceB : T.surface }}>
                      <td style={{ ...td, textAlign: "left", fontWeight: 600, color: T.t1 }}>
                        <span style={{ display: "inline-block", width: 12, color: T.t4 }}>{isOpen ? "▾" : "▸"}</span>{r.name}
                      </td>
                      <td style={{ ...td, textAlign: "left", fontFamily: "monospace", fontSize: 12 }}>{r.gstin || "—"}</td>
                      <td style={{ ...td, textAlign: "left", color: r.gst_type_eff === "unset" ? T.t4 : T.t2 }}>
                        {typeText(r.gst_type_eff)}
                        {!r.gst_type && r.gst_type_eff !== "unset" && <span title={t("gstr.type_auto_tip")} style={{ marginLeft: 6, fontSize: 10, color: T.t4 }}>{t("gstr.auto")}</span>}
                      </td>
                      <td style={td}>{Number(r.payment_count) || 0}</td>
                      <td style={{ ...td, color: T.t1 }}>{inr(r.total_paid)}</td>
                      <td style={td}>{inr(r.no_bill_amount)}</td>
                      <td style={{ ...td, fontWeight: 700, color: Number(r.gst_bill_amount) > 0 ? T.ind : T.t4 }}>{inr(r.gst_bill_amount)}</td>
                      <td style={td}>{pendText(r.opening_pending)}</td>
                      <td style={td}>{inr(r.bill_received)}</td>
                      <td style={{ ...td, fontWeight: 700, color: pendColor(r.closing_pending) }}>{pendText(r.closing_pending)}</td>
                    </tr>,
                    isOpen && (
                      <tr key={r.party_id + "_p"}>
                        <td colSpan={10} style={{ padding: "4px 10px 12px 28px", background: T.surfaceB, borderTop: `1px solid ${T.b1}` }}>
                          {canPartyEdit && <VendorTypeBar row={r} onSaved={() => afterSave(r.party_id)} />}
                          {pp && pp.err && <div style={{ fontSize: 12, color: T.red, padding: "6px 0" }}>{pp.err}</div>}
                          {(!pp || (pp.loading && !(pp.rows || []).length)) ? (
                            <div style={{ fontSize: 12, color: T.t4, padding: "8px 0" }}>{t("gstr.p_loading")}</div>
                          ) : !(pp.rows || []).length ? (
                            !pp.err && <div style={{ fontSize: 12, color: T.t4, padding: "8px 0" }}>{t("gstr.p_empty")}</div>
                          ) : (
                            <table style={{ width: "100%", borderCollapse: "collapse", background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 8 }}>
                              <thead><tr>
                                <th style={{ ...th, textAlign: "left", background: T.surface }}>{t("gstr.pc_date")}</th>
                                <th style={{ ...th, textAlign: "left", background: T.surface }}>{t("gstr.pc_account")}</th>
                                <th style={{ ...th, textAlign: "left", background: T.surface }}>{t("gstr.pc_ref")}</th>
                                <th style={{ ...th, textAlign: "left", background: T.surface }}>{t("gstr.pc_project")}</th>
                                <th style={{ ...th, background: T.surface }}>{t("gstr.pc_amount")}</th>
                                <th style={{ ...th, background: T.surface }}>{t("gstr.pc_bill")}</th>
                              </tr></thead>
                              <tbody>
                                {pp.rows.map((p) => (
                                  <tr key={p.id}>
                                    <td style={{ ...td, textAlign: "left" }}>
                                      {dm(p.date)}
                                      {p.type === "party_payment" && <span style={{ marginLeft: 6, fontSize: 10, color: T.t4 }}>{t("gstr.advance")}</span>}
                                    </td>
                                    <td style={{ ...td, textAlign: "left" }}>{[p.account_name, mopText(p.mop)].filter(Boolean).join(" · ") || "—"}</td>
                                    <td style={{ ...td, textAlign: "left", maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis" }} title={p.note || ""}>{p.reference_no || "—"}</td>
                                    <td style={{ ...td, textAlign: "left", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }}>{p.project_name || t("gstr.company_level")}</td>
                                    <td style={{ ...td, color: T.t1 }}>{inr(p.amount)}</td>
                                    <td style={td} onClick={(e) => e.stopPropagation()}>
                                      <GstCell p={p} canEdit={canEdit} onSaved={() => afterSave(r.party_id)} />
                                      {/* Phase E: jo hissa GST-bill wale bill me laga wo hamesha "lena hai" me ginta hai */}
                                      {Number(p.gst_covered) > 0.005 && (
                                        <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }} title={t("fin_gstb.covered_tip")}>{t("fin_gstb.covered_note", { amt: inr(p.gst_covered) })}</div>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                          {pp && pp.bills && (
                            <div style={{ marginTop: 12 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
                                <span style={{ fontSize: 12, fontWeight: 700, color: T.t2 }}>{t("gstr.b_head")}</span>
                                {canAdd && !["composition", "none"].includes(r.gst_type_eff) && (
                                  <button type="button" style={{ ...addBtn, padding: "3px 10px", fontSize: 11.5 }}
                                    onClick={() => setModal({ preset: { party_id: r.party_id, amount: Number(r.closing_pending) > 0.5 ? Number(r.closing_pending) : "" } })}>+ {t("gstr.b_add")}</button>
                                )}
                              </div>
                              {!pp.bills.length ? <div style={{ fontSize: 12, color: T.t4 }}>{t("gstr.b_none")}</div> : (
                                <table style={{ width: "100%", borderCollapse: "collapse", background: T.surface, border: `1px solid ${T.b1}` }}>
                                  <thead><tr>
                                    <th style={{ ...th, textAlign: "left", background: T.surface }}>{t("gstr.bc_no")}</th>
                                    <th style={{ ...th, textAlign: "left", background: T.surface }}>{t("gstr.pc_date")}</th>
                                    <th style={{ ...th, background: T.surface }}>{t("gstr.bc_taxable")}</th>
                                    <th style={{ ...th, background: T.surface }}>GST</th>
                                    <th style={{ ...th, background: T.surface }}>{t("gstr.bc_total")}</th>
                                  </tr></thead>
                                  <tbody>{pp.bills.map((b) => (
                                    <tr key={b.id}>
                                      <td style={{ ...td, textAlign: "left" }}><button type="button" onClick={() => setModal({ id: b.id })}
                                        style={{ border: "none", background: "none", padding: 0, color: T.ind, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{b.invoice_no}</button></td>
                                      <td style={{ ...td, textAlign: "left" }}>{dm(b.invoice_date)}{Number(b.before_start) === 1 && <span style={{ marginLeft: 6, fontSize: 11, color: T.t4 }}>{t("gstr.b_before")}</span>}</td>
                                      <td style={td}>{inr(b.taxable_amount)}</td>
                                      <td style={td}>{inr(Number(b.cgst_amount) + Number(b.sgst_amount) + Number(b.igst_amount))}</td>
                                      <td style={{ ...td, fontWeight: 600, color: T.t1 }}>{inr(b.total_amount)}</td>
                                    </tr>
                                  ))}</tbody>
                                </table>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ),
                  ];
                })}
                <tr>
                  <td colSpan={3} style={{ ...td, textAlign: "left", fontWeight: 700, color: T.t1, background: T.surfaceB }}>{t("gstr.total")}</td>
                  <td style={{ ...td, fontWeight: 700, background: T.surfaceB }}>{rows.reduce((s, r) => s + (Number(r.payment_count) || 0), 0)}</td>
                  <td style={{ ...td, fontWeight: 700, color: T.t1, background: T.surfaceB }}>{inr(rows.reduce((s, r) => s + (Number(r.total_paid) || 0), 0))}</td>
                  <td style={{ ...td, fontWeight: 700, background: T.surfaceB }}>{inr(rows.reduce((s, r) => s + (Number(r.no_bill_amount) || 0), 0))}</td>
                  <td style={{ ...td, fontWeight: 800, color: T.ind, background: T.surfaceB }}>{inr(rows.reduce((s, r) => s + (Number(r.gst_bill_amount) || 0), 0))}</td>
                  {["opening_pending", "bill_received", "closing_pending"].map((k) => {
                    const v = pendSum(rows, k);
                    return <td key={k} style={{ ...td, fontWeight: 700, color: k === "closing_pending" ? pendColor(v.due) : T.t1, background: T.surfaceB }}>{inr(v.due)}
                      {has(v.extra) && <div style={{ fontSize: 11, fontWeight: 400, color: T.amb }}>{t("gstr.extra", { amt: inr(v.extra) })}</div>}</td>;
                  })}
                </tr>
              </tbody>
            </table>
          )}
          <div style={{ padding: "8px 14px", fontSize: 11, color: T.t4, borderTop: `1px solid ${T.b1}`, lineHeight: 1.5 }}>{t("gstr.note")} {t("gstr.note_b", { month: monthText(data.track_from || "2026-12") })}</div>
        </div>
      </>)}
      {modal && <GstInvoiceModal id={modal.id} preset={modal.preset} onClose={() => setModal(null)} onSaved={billSaved} />}
    </div>
  );
}

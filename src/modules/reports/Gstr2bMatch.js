// ── ITC Register → "2B file se milao" (GST Phase D, 4 Dec 2026) ───────────
// Portal ki GSTR-2B file daalo → har bill hamare bill se mil kar hisson me dikhta
// hai (sab barabar / farak / shayad yahi / hamare yahan nahi / portal me nahi …).
// File apne aap koi tick nahi lagati, button se hi lagta hai.
// Server: GET / POST / DELETE /gstr2b · POST /gstr2b/apply · PATCH /gstr2b/rows/:id

import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../config/api";
import { useConfirm } from "../../components/ConfirmDialog";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { can } from "../../utils/perms";
import { GST_SLABS } from "../../utils/gstRates";
import GstInvoiceModal from "./GstInvoiceModal";
import { readGstr2b } from "./gstr2bFile";

const inr2 = (n) => (Number(n) < 0 ? "-₹" : "₹") + Math.abs(Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const dmy = (d) => { const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" }); };
const my = (p) => { const [y, m] = String(p).split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" }); };
const TABS = ["exact", "diff", "maybe", "portal_only", "books_only", "done", "no_itc", "notes", "skipped"];
const COLOR = { exact: T.grn, diff: T.amb, maybe: T.ind, portal_only: T.amb, books_only: T.red };
// key poori likhi — translation gate inhe dhoondh sake
const tabText = (k) => ({
  exact: t("itc2b.g_exact"), diff: t("itc2b.g_diff"), maybe: t("itc2b.g_maybe"), portal_only: t("itc2b.g_portal_only"), books_only: t("itc2b.g_books_only"),
  done: t("itc2b.g_done"), no_itc: t("itc2b.g_no_itc"), notes: t("itc2b.g_notes"), skipped: t("itc2b.g_skipped"),
}[k]);
const tabHint = (k) => ({
  exact: t("itc2b.h_exact"), diff: t("itc2b.h_diff"), maybe: t("itc2b.h_maybe"), portal_only: t("itc2b.h_portal_only"), books_only: t("itc2b.h_books_only"),
  done: t("itc2b.h_done"), no_itc: t("itc2b.h_no_itc"), notes: t("itc2b.h_notes"), skipped: t("itc2b.h_skipped"),
}[k]);
const fileErr = (e) => ({
  type: t("itc2b.e_type"), not_2b: t("itc2b.e_not_2b"), is_2a: t("itc2b.e_is_2a"), empty: t("itc2b.e_empty"),
  layout: t("itc2b.e_layout", { sheet: (e.vars || {}).sheet || "" }), row: t("itc2b.e_row", { no: (e.vars || {}).no || "", sheet: (e.vars || {}).sheet || "" }),
  parts: t("itc2b.e_parts", { n: (e.vars || {}).n || "" }),
}[e.code] || e.message || t("itc2b.e_not_2b"));
const stText = (s) => (s === "matched" ? t("itcr.st_matched") : s === "mismatch" ? t("itcr.st_mismatch") : s === "missing" ? t("itcr.st_missing") : t("itcr.st_pending"));

// Portal ke bill se GST % : bill par ek hi rate ho tabhi, warna user bhare
function rateOf(r) {
  if (!(r.taxable_amount > 0)) return "";
  const p = (r.gst_amount * 100) / r.taxable_amount;
  const hit = GST_SLABS.map(Number).find((s) => Math.abs(s - p) * r.taxable_amount / 100 <= 1);
  return hit === undefined ? "" : hit;
}

export default function Gstr2bMatch({ month, setMonth }) {
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [file, setFile] = useState(null);      // padhi hui, abhi save nahi
  const [tab, setTab] = useState("");
  const [modal, setModal] = useState(null);    // { id } ya { preset }
  const canEdit = can("Finance", "edit"), canAdd = can("Finance", "create");
  const canExport = can("Reports", "export") && can("Finance", "export");
  const monthRef = useRef(month);
  monthRef.current = month;

  const load = useCallback(async (quiet) => {
    if (!quiet) { setLoading(true); setData(null); }
    const r = await api.get(`/gstr2b?month=${month}`).catch((e) => ({ message: e.message }));
    if (monthRef.current !== month) return;
    setLoading(false);
    if (r && r.success) setData(r.data); else setErr((r && r.message) || t("itc2b.load_fail"));
  }, [month]);
  useEffect(() => {
    setErr(""); setMsg(""); setTab("");
    // Doosre mahine par gaye to us mahine ki na-save ki hui file hata do
    setFile((f) => (f && f.month && f.month !== month ? null : f));
    load(false);
  }, [load, month]);

  const up = data && data.upload;
  const lists = {};
  if (up) {
    for (const k of TABS) lists[k] = [];
    for (const p of data.pairs) lists[p.state === "moved" ? "diff" : p.state].push(p);
    // Farak ke saath "mila" maane hue upar
    lists.done.sort((a, b) => (b.why.length > 0) - (a.why.length > 0));
    for (const p of data.portal_only) lists[p.row.skip ? "skipped" : "portal_only"].push(p);
    lists.books_only = data.books_only; lists.notes = data.notes.map((row) => ({ row }));
  }
  const cur = up ? (tab && (lists[tab].length || tab === "exact") ? tab : TABS.find((k) => lists[k].length) || "exact") : "";

  const pick = async (f) => {
    if (!f) return;
    setErr(""); setMsg(""); setFile(null); setBusy("read");
    try {
      const r = await readGstr2b(f);
      if (r.month && r.month > thisMonth()) setErr(t("itc2b.e_future", { month: my(r.month) }));
      else { setFile({ ...r, name: f.name }); if (r.month && r.month !== month) setMonth(r.month); }
    } catch (e) { setErr(fileErr(e)); }
    setBusy("");
  };
  const call = async (key, fn, done) => {
    if (busy) return;
    setBusy(key); setErr(""); setMsg("");
    const r = await fn().catch((e) => ({ message: e.message }));
    if (r && r.success) { if (done) done(r.data || {}); await load(true); }
    else {
      setErr((r && r.message) || t("itcr.save_fail"));
      if (r && r.code === "STALE") await load(true);
    }
    setBusy("");
  };
  const saveFile = () => call("save", () => api.post("/gstr2b", {
    month: file.month || month, gstin: file.gstin, generated_on: file.generated_on, file_name: file.name, other_sheets: file.other_sheets, rows: file.rows, replaces: up ? up.id : 0,
  }, { timeoutMs: 90000 }), () => { setFile(null); setTab(""); });
  const removeFile = async () => {
    if (!(await confirm({ title: t("itc2b.del_q", { month: my(month) }), desc: t("itc2b.del_desc"), variant: "danger", confirmLabel: t("itc2b.del") }))) return;
    call("del", () => api.del(`/gstr2b?month=${month}&upload_id=${up.id}`), () => setTab(""));
  };
  const apply = (status, list) => call("apply", () => api.post("/gstr2b/apply", {
    month, upload_id: up.id, status,
    ...(status === "missing" ? { books: list.map((x) => ({ source: x.book.source, id: x.book.id, sig: x.sig })) } : { pairs: list.map((x) => ({ id: x.row.id, sig: x.sig })) }),
  }, { timeoutMs: 60000 }), (d) => setMsg(t("itc2b.applied", { n: d.updated, status: stText(status) })));
  const mark = (row, body) => call("mark", () => api.patch(`/gstr2b/rows/${row.id}`, body));
  const addBill = (x) => setModal({ preset: {
    party_id: x.party_id, gstin: x.row.supplier_gstin, no: x.row.doc_no, date: String(x.row.doc_date).slice(0, 10), taxable: x.row.taxable_amount, rate: rateOf(x.row),
    total: x.row.doc_value || "", intra: !(x.row.igst_amount > 0), itc: !!Number(x.row.itc_available) && !Number(x.row.reverse_charge), itcReason: x.row.itc_reason || "",
  } });

  const exportXlsx = async () => {
    try {
      const XLSX = await import("xlsx");
      const d10 = (d) => (d ? String(d).slice(0, 10) : "");
      const out = [[t("itc2b.x_group"), t("itcr.c_vendor"), "GSTIN", t("itc2b.x_p_no"), t("itc2b.x_p_date"), t("itc2b.x_p_taxable"), t("itc2b.c_p_gst"), t("itc2b.x_o_no"), t("itc2b.x_o_date"), t("itc2b.c_o_gst"), t("itcr.x_note")]];
      for (const k of TABS) for (const x of lists[k]) {
        const r = x.row, bs = x.books || (x.book ? [x.book] : []), b = bs[0] || {};
        out.push([tabText(k), (r && r.supplier_name) || b.party_name || "", (r && r.supplier_gstin) || b.party_gstin || "", r ? r.doc_no : "", r ? d10(r.doc_date) : "", r ? r.taxable_amount : "", r ? (r.kind === "cn" ? -1 : 1) * r.gst_amount : "",
          bs.map((y) => y.invoice_no || "—").join(", "), d10(b.invoice_date), bs.length ? bs.reduce((s, y) => s + Number(y.gst_amount), 0) : "", (x.why || []).join(" · ")]);
      }
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(out), "GSTR-2B");
      XLSX.writeFile(wb, `gstr2b-milaan_${month}.xlsx`);
    } catch (e) { setErr(e.message || t("itc2b.load_fail")); }
  };

  const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px" };
  const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: 0.4, padding: "8px 10px", textAlign: "left", verticalAlign: "bottom", background: T.surfaceB };
  const td = { fontSize: 12.5, color: T.t2, padding: "8px 10px", borderTop: `1px solid ${T.b1}`, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", verticalAlign: "top" };
  const right = { textAlign: "right" };
  const small = { fontSize: 11, color: T.t4 };
  const off = !!busy;
  const btn = (main) => ({ padding: main ? "7px 14px" : "4px 10px", borderRadius: 6, fontSize: 12, fontWeight: 600, fontFamily: "inherit", cursor: off ? "default" : "pointer", opacity: off ? 0.6 : 1,
    border: main ? "none" : `1px solid ${T.b2}`, background: main ? T.ind : T.surface, color: main ? "#fff" : T.t2, whiteSpace: "nowrap" });
  const act = (label, onClick, color) => <button type="button" disabled={off} onClick={onClick} style={{ ...btn(false), ...(color ? { color } : {}) }}>{label}</button>;
  const fileBtn = (label, main) => (
    <label style={{ ...btn(main), display: "inline-block" }}>{busy === "read" ? t("itc2b.reading") : label}
      <input type="file" accept=".xlsx,.xls,.json" disabled={off} style={{ display: "none" }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; pick(f); }} />
    </label>
  );

  const portalCell = (r) => (<>
    <div style={{ fontWeight: 600, color: T.t1 }}>{r.doc_no}</div>
    <div style={small}>{dmy(r.doc_date)}{Number(r.amended) === 1 ? ` · ${t("itc2b.amended")}` : ""}</div>
  </>);
  const bookCell = (b) => (
    <div key={`${b.source}:${b.id}`}>
      {b.source === "invoice"
        ? <button type="button" onClick={() => setModal({ id: b.id })} style={{ border: "none", background: "none", padding: 0, color: T.ind, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{b.invoice_no}</button>
        : <span>{b.invoice_no || "—"}</span>}
      <div style={small}>{dmy(b.invoice_date)}{b.source === "expense" ? ` · ${t("itcr.src_expense")}` : ""}</div>
    </div>
  );
  const sum = (bs) => bs.reduce((s, b) => s + Number(b.gst_amount), 0);

  const rowOf = (x) => {
    const r = x.row, bs = x.books || (x.book ? [x.book] : []), b = bs[0] || {};
    const lines = [...(x.why || [])];
    if (x.state === "moved") lines.unshift(t("itc2b.moved", { month: my(x.other_month) }));
    else if (x.state && x.other_month) lines.unshift(t("itc2b.seen_in", { month: my(x.other_month) }));
    if (cur === "books_only") {
      if (x.other_month) lines.push(t("itc2b.in_other", { month: my(x.other_month) }));
      if (b.itc_status === "matched") lines.push(t("itc2b.by_hand"));
    }
    if (r && !x.why && r.kind === "inv") {
      if (!Number(r.itc_available)) lines.push(t("itc2b.itc_no", { why: r.itc_reason || "" }).trim());
      if (Number(r.reverse_charge)) lines.push(t("itc2b.rcm"));
    }
    if (r && r.kind !== "inv") lines.push(r.kind === "cn" ? t("itc2b.cn") : t("itc2b.dn"));
    const st = bs.find((y) => Number(y.itc_eligible) === 1);
    return (
      <tr key={r ? `p${r.id}` : `${b.source}:${b.id}`}>
        <td style={td}>
          <div style={{ fontWeight: 600, color: T.t1, maxWidth: 190, overflow: "hidden", textOverflow: "ellipsis" }} title={(r && r.supplier_name) || b.party_name || ""}>{(r && r.supplier_name) || b.party_name || "—"}</div>
          <div style={{ ...small, fontFamily: "monospace" }}>{(r && r.supplier_gstin) || b.party_gstin || ""}</div>
          {!r && !b.party_gstin && <div style={{ fontSize: 11, color: T.amb }}>{t("itcr.no_gstin")}</div>}
        </td>
        <td style={td}>{r ? portalCell(r) : "—"}</td>
        <td style={{ ...td, ...right }}>{r ? inr2(r.taxable_amount) : "—"}</td>
        <td style={{ ...td, ...right, fontWeight: 600, color: T.t1 }} title={r ? `CGST ${inr2(r.cgst_amount)} · SGST ${inr2(r.sgst_amount)} · IGST ${inr2(r.igst_amount)}` : ""}>{r ? inr2(r.gst_amount) : "—"}</td>
        <td style={td}>{bs.length ? bs.map(bookCell) : "—"}</td>
        <td style={{ ...td, ...right }}>{bs.length ? inr2(sum(bs)) : "—"}</td>
        <td style={{ ...td, whiteSpace: "normal", minWidth: 210 }}>
          {lines.map((l, i) => <div key={i} style={{ fontSize: 12, color: ["diff", "maybe"].includes(cur) || x.why ? T.amb : T.t3 }}>{l}</div>)}
          {st && !["exact", "done"].includes(cur) && <div style={small}>{t("itc2b.now", { status: stText(st.itc_status) })}</div>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: lines.length || (st && !["exact", "done"].includes(cur)) ? 5 : 0 }}>
            {canEdit && cur === "exact" && act(t("itcr.st_matched"), () => apply("matched", [x]), T.grn)}
            {canEdit && x.state === "diff" && <>{act(t("itc2b.ok_anyway"), () => apply("matched", [x]), T.grn)}{act(t("itcr.st_mismatch"), () => apply("mismatch", [x]), T.amb)}</>}
            {canEdit && cur === "maybe" && <>{act(t("itc2b.yes_same"), () => apply("matched", [x]), T.grn)}{act(t("itc2b.not_same"), () => mark(r, { other: true, sig: x.sig }))}</>}
            {cur === "portal_only" && <>{canAdd && act(t("itc2b.add_bill"), () => addBill(x), T.ind)}{canEdit && act(t("itc2b.skip"), () => mark(r, { skip: true }))}{canEdit && r.rejected > 0 && act(t("itc2b.retry"), () => mark(r, { other: false }))}</>}
            {canEdit && cur === "books_only" && b.itc_status !== "missing" && !x.other_month && act(t("itcr.st_missing"), () => apply("missing", [x]), T.red)}
            {canEdit && cur === "skipped" && act(t("itc2b.unskip"), () => mark(r, { skip: false }))}
          </div>
        </td>
      </tr>
    );
  };

  // Ek saath: sab barabar wale, aur jo ab tak milana baaki hain par file me nahi
  const bulk = !up || !canEdit ? null
    : cur === "exact" && lists.exact.length ? { list: lists.exact, status: "matched", label: t("itc2b.all_matched", { n: lists.exact.length }) }
    : cur === "books_only" ? (() => { const l = lists.books_only.filter((x) => x.book.itc_status === "pending" && !x.other_month); return l.length ? { list: l, status: "missing", label: t("itc2b.all_missing", { n: l.length }) } : null; })()
    : null;
  const tt = (data && data.totals) || {};
  const fInv = file ? file.rows.filter((r) => r.kind === "inv") : [];
  const fGst = fInv.reduce((s, r) => s + r.igst_amount + r.cgst_amount + r.sgst_amount, 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {err && <div role="alert" style={{ ...card, color: T.red, background: T.redL, fontSize: 12.5 }}>{err}</div>}
      {msg && <div role="status" style={{ ...card, color: T.grn, background: T.grnL, fontSize: 12.5 }}>{msg}</div>}
      {loading && <div style={{ ...card, textAlign: "center", color: T.t4, fontSize: 12.5 }}>{t("itc2b.loading")}</div>}

      {!loading && file && (
        <div style={{ ...card, background: T.indL }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: T.t1 }}>{t("itc2b.f_title", { month: my(file.month || month) })}</div>
          <div style={{ fontSize: 12.5, color: T.t2, marginTop: 4, lineHeight: 1.6 }}>
            <div>{t("itc2b.f_bills", { n: fInv.length, gst: inr2(fGst) })}{file.rows.length > fInv.length ? ` · ${t("itc2b.f_notes", { n: file.rows.length - fInv.length })}` : ""}</div>
            <div style={small}>{file.name}{file.gstin ? ` · ${file.gstin}` : ""}</div>
            {!file.month && <div style={{ color: T.amb }}>{t("itc2b.f_no_month", { month: my(month) })}</div>}
            {file.other_sheets && <div style={{ color: T.amb }}>{t("itc2b.f_other", { list: file.other_sheets })}</div>}
            {up && <div style={{ color: T.amb }}>{t("itc2b.f_replace", { name: up.file_name || "", n: up.row_count })}</div>}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button type="button" disabled={off} onClick={saveFile} style={btn(true)}>{busy === "save" ? t("itc2b.saving") : t("itc2b.save")}</button>
            {act(t("common.cancel"), () => setFile(null))}
          </div>
        </div>
      )}

      {!loading && data && !up && !file && (
        <div style={{ ...card, padding: "18px 18px" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: T.t1 }}>{t("itc2b.none", { month: my(month) })}</div>
          <ol style={{ fontSize: 12.5, color: T.t2, lineHeight: 1.7, margin: "8px 0 12px", paddingLeft: 18 }}>
            <li>{t("itc2b.s1")}</li><li>{t("itc2b.s2", { month: my(month) })}</li><li>{t("itc2b.s3")}</li>
          </ol>
          {canEdit ? fileBtn(t("itc2b.pick"), true) : <div style={small}>{t("itc2b.no_edit")}</div>}
        </div>
      )}

      {!loading && up && !file && (<>
        <div style={{ ...card, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.t1 }}>{t("itc2b.file_of", { month: my(month), n: up.row_count })}</div>
            <div style={small}>{[up.file_name, up.uploaded_by_name, dmy(String(up.uploaded_at))].filter(Boolean).join(" · ")}</div>
            {up.other_sheets && <div style={small}>{t("itc2b.f_other", { list: up.other_sheets })}</div>}
          </div>
          {canExport && <button type="button" onClick={exportXlsx} style={{ ...btn(false), border: `1px solid ${T.grnM}`, background: T.grnL, color: T.grn }}>{t("common.excel")}</button>}
          {canEdit && fileBtn(t("itc2b.pick_new"), false)}
          {canEdit && act(t("itc2b.del"), removeFile, T.red)}
        </div>

        <div role="radiogroup" aria-label={t("itc2b.groups")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
          {TABS.filter((k) => lists[k].length || k === "exact").map((k) => {
            const on = cur === k, x = tt[k] || { count: 0, gst: 0 };
            return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => { setTab(k); setMsg(""); }}
                style={{ textAlign: "left", padding: "9px 12px", borderRadius: 9, border: `1px solid ${on ? T.ind : T.b1}`, background: on ? T.indL : T.surface, cursor: "pointer", fontFamily: "inherit" }}>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: on ? T.ind : T.t3 }}>{tabText(k)}</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: (x.count && COLOR[k]) || T.t1, fontVariantNumeric: "tabular-nums" }}>{x.count}</div>
                <div style={small}>{t("itc2b.gst", { gst: inr2(x.gst) })}</div>
              </button>
            );
          })}
        </div>

        <div style={{ ...card, padding: 0, overflow: "auto" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "10px 14px" }}>
            <div style={{ flex: 1, minWidth: 240, fontSize: 12.5, color: T.t3 }}>{tabHint(cur)}</div>
            {bulk && <button type="button" disabled={off} onClick={() => apply(bulk.status, bulk.list)} style={btn(true)}>{busy === "apply" ? t("itc2b.saving") : bulk.label}</button>}
          </div>
          {!lists[cur].length ? <div style={{ padding: "18px 14px", fontSize: 12.5, color: T.t4, textAlign: "center", borderTop: `1px solid ${T.b1}` }}>{t("itc2b.empty")}</div> : (
            <div className="gbf-box">
            <table className="gbf gbf-c1" style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
              <thead><tr>
                <th style={th}>{t("itcr.c_vendor")}</th><th style={th}>{t("itc2b.c_p_bill")}</th><th style={{ ...th, ...right }}>{t("itcr.c_taxable")}</th><th style={{ ...th, ...right }}>{t("itc2b.c_p_gst")}</th>
                <th style={th}>{t("itc2b.c_o_bill")}</th><th style={{ ...th, ...right }}>{t("itc2b.c_o_gst")}</th><th style={th}>{t("itc2b.c_why")}</th>
              </tr></thead>
              <tbody>{lists[cur].map(rowOf)}</tbody>
            </table>
            </div>
          )}
        </div>
      </>)}
      {modal && <GstInvoiceModal id={modal.id} preset={modal.preset} onClose={() => setModal(null)}
        onSaved={() => { if (modal.preset) setMsg(t("itc2b.bill_added")); setModal(null); load(true); }} />}
    </div>
  );
}

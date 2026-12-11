// ── Reports → ITC Register (GST Phase B, 4 Dec 2026) ─────────────────────
// Mahine ke ant me har GST bill ko portal (GSTR-2B) se milana: mila / fark hai /
// nahi mila. Isme vendor ke GST bill + GST wale Company Expense dono, aur purane
// mahine ke wo bill jo abhi tak portal me nahi mile.
// Do view: bill ki list (haath se), aur 2B ki file se milaan (Gstr2bMatch.js).
// Server: GET /gst-invoices/register?month · PATCH /gst-invoices/itc

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../config/api";
import { usePrompt } from "../../components/PromptDialog";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { can } from "../../utils/perms";
import GstInvoiceModal from "./GstInvoiceModal";
import Gstr2bMatch from "./Gstr2bMatch";

const inr = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const inr2 = (n) => "₹" + (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const dmy = (d) => { const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" }); };
const my = (p) => { const [y, m] = String(p).split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" }); };
const keyOf = (r) => `${r.source}:${r.id}`;
const stText = (s) => s === "matched" ? t("itcr.st_matched") : s === "mismatch" ? t("itcr.st_mismatch") : s === "missing" ? t("itcr.st_missing") : s === "no_itc" ? t("itcr.st_no_itc") : t("itcr.st_pending");
const stColor = (s) => s === "matched" ? T.grn : s === "mismatch" ? T.amb : s === "missing" ? T.red : T.t3;
const rowSt = (r) => (Number(r.itc_eligible) ? r.itc_status : "no_itc");

export default function ItcRegister() {
  const prompt = usePrompt();
  const [month, setMonth] = useState(thisMonth());
  const [view, setView] = useState("list");   // list | match
  const [filter, setFilter] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState({});
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);
  const canEdit = can("Finance", "edit");
  const canExport = can("Reports", "export") && can("Finance", "export");
  const monthRef = useRef(month);
  monthRef.current = month;

  const load = useCallback(async (quiet) => {
    if (!quiet) { setLoading(true); setData(null); }
    setErr("");
    const r = await api.get(`/gst-invoices/register?month=${month}`).catch((e) => ({ message: e.message }));
    if (monthRef.current !== month) return;
    setLoading(false);
    if (r && r.success) setData(r.data); else setErr((r && r.message) || t("itcr.load_fail"));
  }, [month]);
  // Milaan se wapas aane par bhi naye status ke saath
  useEffect(() => { if (view === "list") { setSel({}); load(false); } }, [load, view]);

  const all = useMemo(() => (data && data.rows) || [], [data]);
  const counts = useMemo(() => all.reduce((m, r) => { const s = rowSt(r); m[s] = (m[s] || 0) + 1; return m; }, {}), [all]);
  const rows = useMemo(() => (filter === "all" ? all : all.filter((r) => rowSt(r) === filter)), [all, filter]);
  const canPick = (r) => canEdit && Number(r.itc_eligible) === 1;
  const picked = rows.filter((r) => sel[keyOf(r)] && canPick(r));
  // "Sab select" me pehle se mile hue nahi — warna unka portal ka mahina badal jaata
  const pickable = rows.filter((r) => canPick(r) && (filter === "matched" || r.itc_status !== "matched"));
  const allOn = pickable.length > 0 && pickable.every((r) => sel[keyOf(r)]);

  const mark = async (status) => {
    if (!picked.length || busy) return;
    let note = null;
    if (status === "mismatch") {
      note = await prompt({ message: t("itcr.why_mismatch"), defaultValue: "" });
      if (note === null) return;
    }
    setBusy(true); setErr("");
    // Mila = jis mahine ka register khula hai, usi mahine ke 2B me
    const r = await api.patch("/gst-invoices/itc", { items: picked.map((x) => ({ source: x.source, id: x.id })), status, itc_month: month, note }).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) { setSel({}); load(true); } else setErr((r && r.message) || t("itcr.save_fail"));
  };

  const exportXlsx = async () => {
    try {
      const XLSX = await import("xlsx");
      const n = (v) => (v == null ? "" : Number(v));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("itcr.c_vendor"), "GSTIN", t("itcr.c_no"), t("itcr.c_date"), t("itcr.c_source"), t("itcr.c_taxable"), "CGST", "SGST", "IGST", t("itcr.c_gst"), t("itcr.c_total"), t("itcr.c_status"), t("itcr.x_month"), t("itcr.x_note")],
        ...rows.map((r) => [r.party_name || "", r.party_gstin || "", r.invoice_no || "", String(r.invoice_date).slice(0, 10), r.source === "invoice" ? t("itcr.src_invoice") : t("itcr.src_expense"),
          n(r.taxable_amount), n(r.cgst_amount), n(r.sgst_amount), n(r.igst_amount), n(r.gst_amount), n(r.total_amount), stText(rowSt(r)), r.itc_month || "", r.itc_note || r.itc_reason || ""]),
      ]), "ITC");
      XLSX.writeFile(wb, `itc-register_${month}.xlsx`);
    } catch (e) { setErr(e.message || t("itcr.load_fail")); }
  };

  const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px" };
  const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: 0.4, padding: "8px 10px", textAlign: "left", whiteSpace: "nowrap", background: T.surfaceB };
  const td = { fontSize: 12.5, color: T.t2, padding: "8px 10px", borderTop: `1px solid ${T.b1}`, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const right = { textAlign: "right" };
  const T0 = { count: 0, gst: 0 };
  const tt = (data && data.totals) || {};
  const stat = (label, x, color) => (
    <div style={card}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: color || T.t1, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{inr(x.gst)}</div>
      <div style={{ fontSize: 11, color: T.t4 }}>{t("itcr.n_bills", { n: x.count })}</div>
    </div>
  );
  const issue = { count: ((tt.mismatch || T0).count) + ((tt.missing || T0).count), gst: ((tt.mismatch || T0).gst) + ((tt.missing || T0).gst) };
  const act = (status, label, color) => (
    <button type="button" key={status} disabled={busy} onClick={() => mark(status)}
      style={{ padding: "5px 12px", borderRadius: 6, border: `1px solid ${T.b2}`, background: T.surface, color, fontSize: 12, fontWeight: 600, cursor: busy ? "default" : "pointer", fontFamily: "inherit" }}>{label}</button>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 14 }}>
      <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: T.t3 }}>
          {t("itcr.month")}
          <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)}
            style={{ height: 30, padding: "0 8px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, fontFamily: "inherit", color: T.t1, background: T.surface }} />
        </label>
        <div role="tablist" style={{ display: "flex", border: `1.5px solid ${T.b1}`, borderRadius: 7, overflow: "hidden" }}>
          {[["list", t("itc2b.view_list")], ["match", t("itc2b.view_match")]].map(([v, l]) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
              style={{ border: "none", padding: "6px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", background: view === v ? T.indL : T.surface, color: view === v ? T.ind : T.t3 }}>{l}</button>
          ))}
        </div>
        {view === "list" && <div role="radiogroup" aria-label={t("itcr.c_status")} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {["all", "pending", "matched", "mismatch", "missing", "no_itc"].map((s) => (
            <button key={s} type="button" role="radio" aria-checked={filter === s} onClick={() => { setFilter(s); setSel({}); }}
              style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${filter === s ? T.ind : T.b1}`, background: filter === s ? T.indL : T.surface, color: filter === s ? T.ind : T.t3, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              {s === "all" ? t("itcr.all") : stText(s)} {s === "all" ? all.length : counts[s] || 0}
            </button>
          ))}
        </div>}
        <div style={{ flex: 1 }} />
        {view === "list" && canExport && <button type="button" onClick={exportXlsx} disabled={!rows.length}
          style={{ padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, border: `1px solid ${T.grnM}`, background: T.grnL, color: T.grn, cursor: rows.length ? "pointer" : "default", fontFamily: "inherit" }}>{t("common.excel")}</button>}
      </div>

      {view === "match" && <Gstr2bMatch month={month} setMonth={setMonth} />}
      {view === "list" && (<>
      {err && <div style={{ ...card, color: T.red, background: T.redL, fontSize: 12.5 }}>{err}</div>}
      {loading && <div style={{ ...card, textAlign: "center", color: T.t4, fontSize: 12.5 }}>{t("itcr.loading")}</div>}

      {!loading && data && (<>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10 }}>
          {stat(t("itcr.t_month"), tt.month || T0)}
          {stat(t("itcr.t_matched"), tt.matched || T0, T.grn)}
          {stat(t("itcr.t_pending"), tt.pending || T0)}
          {stat(t("itcr.t_issue"), issue, issue.count ? T.red : undefined)}
        </div>

        {picked.length > 0 && (
          <div style={{ ...card, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: T.indL }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: T.t1, marginRight: 6 }}>
              {t("itcr.picked", { n: picked.length, gst: inr2(picked.reduce((s, r) => s + Number(r.gst_amount), 0)) })}
            </span>
            {act("matched", t("itcr.do_matched", { month: my(month) }), T.grn)}
            {act("mismatch", t("itcr.st_mismatch"), T.amb)}
            {act("missing", t("itcr.st_missing"), T.red)}
            {act("pending", t("itcr.do_pending"), T.t3)}
          </div>
        )}

        <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
          {!rows.length ? <div style={{ padding: "22px 14px", fontSize: 12.5, color: T.t4, textAlign: "center" }}>{all.length ? t("itcr.empty_filter") : t("itcr.empty")}</div> : (
            <table className="gbf" style={{ width: "100%", borderCollapse: "collapse", minWidth: 940 }}>
              <thead><tr>
                {canEdit && <th style={{ ...th, width: 28 }}><input type="checkbox" aria-label={t("itcr.pick_all")} checked={allOn} disabled={!pickable.length}
                  onChange={() => setSel(allOn ? {} : Object.fromEntries(pickable.map((r) => [keyOf(r), true])))} style={{ accentColor: T.ind }} /></th>}
                <th style={th}>{t("itcr.c_vendor")}</th><th style={th}>{t("itcr.c_no")}</th><th style={th}>{t("itcr.c_date")}</th>
                <th style={{ ...th, ...right }}>{t("itcr.c_taxable")}</th><th style={{ ...th, ...right }}>{t("itcr.c_gst")}</th><th style={{ ...th, ...right }}>{t("itcr.c_total")}</th>
                <th style={th}>{t("itcr.c_status")}</th>
              </tr></thead>
              <tbody>{rows.map((r) => {
                const s = rowSt(r);
                return (
                  <tr key={keyOf(r)} style={{ background: sel[keyOf(r)] ? T.surfaceB : T.surface }}>
                    {canEdit && <td style={td}>{canPick(r) && <input type="checkbox" aria-label={t("itcr.pick_one", { no: r.invoice_no || "" })} checked={!!sel[keyOf(r)]}
                      onChange={() => setSel((m) => ({ ...m, [keyOf(r)]: !m[keyOf(r)] }))} style={{ accentColor: T.ind }} />}</td>}
                    <td style={td}>
                      <div style={{ fontWeight: 600, color: T.t1 }}>{r.party_name || "—"}</div>
                      <div style={{ fontSize: 11, color: r.party_gstin ? T.t4 : T.amb, fontFamily: r.party_gstin ? "monospace" : "inherit" }}>{r.party_gstin || t("itcr.no_gstin")}</div>
                    </td>
                    <td style={td}>
                      {r.source === "invoice"
                        ? <button type="button" onClick={() => setOpenId(r.id)} style={{ border: "none", background: "none", padding: 0, color: T.ind, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{r.invoice_no}</button>
                        : <span>{r.invoice_no || "—"}</span>}
                      {r.source === "expense" && <div style={{ fontSize: 11, color: T.t4 }}>{t("itcr.src_expense")}{r.head_name ? ` · ${r.head_name}` : ""}</div>}
                      {r.photo_url && <a href={r.photo_url} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: T.t3, marginLeft: r.source === "invoice" ? 8 : 0 }}>{t("itcr.view_bill")}</a>}
                    </td>
                    <td style={td}>{dmy(r.invoice_date)}{r.older && <div style={{ fontSize: 11, color: T.t4 }}>{t("itcr.older")}</div>}</td>
                    <td style={{ ...td, ...right }}>{inr2(r.taxable_amount)}</td>
                    <td style={{ ...td, ...right, fontWeight: 600, color: T.t1 }} title={r.cgst_amount == null ? "" : `CGST ${inr2(r.cgst_amount)} · SGST ${inr2(r.sgst_amount)} · IGST ${inr2(r.igst_amount)}`}>{inr2(r.gst_amount)}</td>
                    <td style={{ ...td, ...right }}>{inr2(r.total_amount)}</td>
                    <td style={{ ...td, whiteSpace: "normal", maxWidth: 200 }}>
                      <span style={{ fontWeight: 600, color: stColor(s) }}>{stText(s)}</span>
                      {s === "matched" && r.itc_month && <span style={{ fontSize: 11, color: T.t4 }}> · {my(r.itc_month)}</span>}
                      {(r.itc_note || (s === "no_itc" && r.itc_reason)) && <div style={{ fontSize: 11, color: T.t4 }}>{r.itc_note || r.itc_reason}</div>}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
          <div style={{ padding: "8px 14px", fontSize: 11, color: T.t4, borderTop: `1px solid ${T.b1}`, lineHeight: 1.5 }}>{t("itcr.note")}</div>
        </div>
      </>)}
      </>)}
      {openId && <GstInvoiceModal id={openId} onClose={() => setOpenId(null)} onSaved={() => { setOpenId(null); setSel({}); load(true); }} />}
    </div>
  );
}

// ── Material ka GST % ek saath badalna (GST Phase C, 4 Dec 2026) ───────────
// Library → Materials → "GST % update". Teen hisse:
//   Excel se       pehle se bane material ki sheet download → New GST % / New HSN
//                  bharo → upload → kya badlega dekho → save
//   Ek saath badlo "jin par 28% hai → 18%" (chaaho to ek hi category me)
//   Record         kis material ka rate kab, kisne badla
// Dono raaste wahi rows bhejte hain: POST /library/materials/gst-update (dry run,
// phir save). Purane GST bill nahi badalte — unka rate bill me hi likha hai.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../config/api";
import PickSelect from "../../components/PickSelect";
import ImportFixPanel, { useImportFix } from "../../components/ImportFix";
import { readSheet, sheetToRows } from "../../utils/sheetRows";
import { GST_SLABS, GST_MAX, gstText, gstLabel } from "../../utils/gstRates";
import { BackClose } from "../../utils/backNav";
import { T } from "../shared/tokens";
import { t } from "../../i18n";

// Column ke naam har bhasha me ek hi — file inhi se pehchani jaati hai.
const COL = { id: "Material ID", name: "Material Name", cat: "Category", unit: "Unit", gst: "Current GST %", hsn: "Current HSN", newGst: "New GST %", newHsn: "New HSN" };
const FIELDS = [
  { key: "id", col: COL.id },
  { key: "name", col: COL.name, aliases: ["material", "name"] },
  { key: "new_gst", col: COL.newGst, aliases: ["new gst", "new gst rate", "new gst rate %"], type: "list", options: GST_SLABS.map(String), same: true },
  { key: "new_hsn", col: COL.newHsn, aliases: ["new hsn code"] },
];
const URL_UP = "/library/materials/gst-update";
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const inp = { height: 34, padding: "0 10px", borderRadius: 7, border: `1.5px solid ${T.b1}`, fontSize: 13, fontFamily: "inherit", color: T.t1, background: T.surface, boxSizing: "border-box", outline: "none" };
const lbl = { display: "block", fontSize: 11.5, fontWeight: 600, color: T.t3, marginBottom: 5 };
const btn = (main, off) => ({
  padding: "8px 16px", borderRadius: 7, fontSize: 12.5, fontWeight: 700, fontFamily: "inherit", whiteSpace: "nowrap",
  border: main ? "none" : `1.5px solid ${T.b2}`, background: off ? T.b1 : main ? T.ind : T.surface,
  color: off ? T.t4 : main ? "#fff" : T.t2, cursor: off ? "default" : "pointer",
});
const box = { border: `1px solid ${T.b1}`, borderRadius: 10, padding: "14px 16px", background: T.surface };

export default function MaterialGstUpdate({ canExport, onClose, onSaved }) {
  const [tab, setTab] = useState("excel");
  const [mats, setMats] = useState(null);
  const [busy, setBusy] = useState("");          // "" | check | save
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const [note, setNote] = useState("");
  const [fileName, setFileName] = useState("");
  const [q, setQ] = useState({ from: "any", cat: "all", to: "" });
  const fileRef = useRef(null);
  const fx = useImportFix();

  const load = useCallback(async () => {
    const r = await api.get("/library/materials?limit=5000").catch((e) => ({ message: e.message }));
    if (r && r.success) setMats(r.data || []);
    else { setMats([]); setErr((r && r.message) || t("gstup.load_fail")); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const clear = () => { fx.reset(); setErr(""); setDone(""); setFileName(""); };
  const pickTab = (k) => { if (busy) return; clear(); setTab(k); };

  // ── Server: jaanch, phir save ──
  const send = async (rows, dryRun, fresh) => {
    setBusy(dryRun ? "check" : "save"); setErr("");
    const r = await api.post(URL_UP, { rows, dry_run: dryRun, source: tab === "quick" ? "quick" : "excel", note }, { timeoutMs: 180000 })
      .catch((e) => ({ message: e.message }));
    setBusy("");
    const d = r && r.data;
    if (!dryRun && r && r.success && d && d.committed) {
      fx.reset(); setFileName(""); setNote(""); setDone(r.message);
      load();
      if (onSaved) onSaved();
      return;
    }
    if (d && d.rows) {
      const s = d.summary || {};
      fx.take(d, s.error ? r.message : s.ok ? t("gstup.will_change", { n: s.ok }) : t("gstup.nothing"), fresh);
      if (!s.error) fx.setFilter(s.ok ? "ok" : "all");
      return;
    }
    setErr((r && r.message) || t("gstup.failed"));
  };

  // ── Excel ──
  const download = async () => {
    try {
      const XLSX = await import("xlsx");
      const keys = ["id", "name", "cat", "unit", "gst", "hsn", "newGst", "newHsn"];
      const aoa = [keys.map((k) => COL[k]), ...mats.map((m) => [m.id, m.name || "", m.category_name || "", m.unit || "",
        gstText(m.gst_rate) === "" ? "" : Number(m.gst_rate), m.hsn_code ? String(m.hsn_code) : "", null, null])];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws["!cols"] = [11, 38, 22, 12, 14, 14, 12, 14].map((wch) => ({ wch }));
      ws["!autofilter"] = { ref: ws["!ref"] };
      const help = XLSX.utils.aoa_to_sheet([[t("gstup.help_1")], [t("gstup.help_2")], [t("gstup.help_3")], [t("gstup.help_4")]]);
      help["!cols"] = [{ wch: 110 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "GST");
      XLSX.utils.book_append_sheet(wb, help, "Help");
      XLSX.writeFile(wb, "material-gst.xlsx");
    } catch (e) { setErr(e.message || t("gstup.failed")); }
  };

  const pickFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    clear(); setFileName(f.name);
    let p;
    try { p = sheetToRows(await readSheet(f), FIELDS); } catch (_) { setErr(t("import_fix.read_failed")); return; }
    if (!p.found.includes("new_gst") && !p.found.includes("new_hsn")) { setErr(t("gstup.no_col")); return; }
    if (!p.found.includes("id") && !p.found.includes("name")) { setErr(t("gstup.no_id")); return; }
    if (!p.rows.length) { setErr(t("import_fix.no_rows")); return; }
    send(p.rows, true, true);
  };

  // ── Ek saath badlo ──
  const list = useMemo(() => mats || [], [mats]);
  const cats = useMemo(() => [...new Set(list.map((m) => m.category_name || ""))].sort((a, b) => a.localeCompare(b)), [list]);
  const inCat = useMemo(() => (q.cat === "all" ? list : list.filter((m) => "c:" + (m.category_name || "") === q.cat)), [list, q.cat]);
  const rates = useMemo(() => {
    const n = new Map();
    for (const m of inCat) { const k = gstText(m.gst_rate); n.set(k, (n.get(k) || 0) + 1); }
    return [...n].sort((a, b) => (a[0] === "" ? -1 : b[0] === "" ? 1 : Number(a[0]) - Number(b[0])));
  }, [inCat]);
  const hit = q.from === "any" ? inCat : inCat.filter((m) => "r:" + gstText(m.gst_rate) === q.from);
  const setQuick = (patch) => { clear(); setQ((x) => ({ ...x, ...patch })); };
  const quickCheck = () => send(hit.map((m, i) => ({ row: i + 1, raw: { id: String(m.id), name: m.name, new_gst: q.to, new_hsn: "", old_gst: gstText(m.gst_rate) || "none" } })), true, true);
  const quickOff = !!busy || q.to === "" || !hit.length;

  const shown = fx.rows.length > 0;
  const tabs = [["excel", t("gstup.tab_excel")], ["quick", t("gstup.tab_quick")], ["log", t("gstup.tab_log")]];

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <BackClose onClose={onClose} />
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)" }} />
      <div role="dialog" aria-modal="true" aria-label={t("gstup.title")}
        style={{ position: "relative", width: 1000, maxWidth: "95vw", maxHeight: "90vh", background: T.surface, borderRadius: 12, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "16px 20px 0", borderBottom: `1px solid ${T.b1}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: T.t1 }}>{t("gstup.title")}</div>
              <div style={{ fontSize: 12, color: T.t3, marginTop: 3 }}>{t("gstup.sub")}</div>
            </div>
            <button type="button" aria-label={t("common.close")} onClick={onClose} disabled={busy === "save"}
              style={{ width: 30, height: 30, borderRadius: 7, border: "none", background: T.surfaceB, color: T.t2, fontSize: 15, cursor: "pointer", flexShrink: 0 }}>✕</button>
          </div>
          <div role="tablist" style={{ display: "flex", gap: 18, marginTop: 12 }}>
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => pickTab(k)}
                style={{ padding: "8px 0", border: "none", borderBottom: `2px solid ${tab === k ? T.ind : "transparent"}`, background: "none", color: tab === k ? T.ind : T.t3, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{label}</button>
            ))}
          </div>
        </div>

        <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Check / save chalte waqt sab band: warna purane jawab par naya chuna hua rate dikhta aur galat save hota */}
          {tab === "log" ? <GstLog /> : (<fieldset disabled={!!busy} style={{ border: "none", margin: 0, padding: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 12, pointerEvents: busy ? "none" : "auto" }}>
            {tab === "excel" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 12 }}>
                <div style={box}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: T.t1 }}>{t("gstup.s1")}</div>
                  <div style={{ fontSize: 12, color: T.t3, margin: "4px 0 12px", lineHeight: 1.5 }}>{t("gstup.s1_hint")}</div>
                  {canExport
                    ? <button type="button" onClick={download} disabled={!list.length} style={btn(false, !list.length)}>{mats ? t("gstup.download", { n: list.length }) : t("common.loading")}</button>
                    : <div style={{ fontSize: 12, color: T.amb }}>{t("gstup.no_export")}</div>}
                </div>
                <div style={box}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: T.t1 }}>{t("gstup.s2")}</div>
                  <div style={{ fontSize: 12, color: T.t3, margin: "4px 0 12px", lineHeight: 1.5 }}>{fileName || t("gstup.s2_hint")}</div>
                  <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={pickFile} aria-label={t("gstup.s2")} style={{ display: "none" }} />
                  <button type="button" onClick={() => fileRef.current && fileRef.current.click()} disabled={!!busy} style={btn(!shown, !!busy)}>
                    {fileName ? t("gstup.other_file") : t("gstup.pick_file")}</button>
                </div>
              </div>
            )}

            {tab === "quick" && (
              <div style={box}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, alignItems: "end" }}>
                  <div><label style={lbl} htmlFor="gstup-cat">{t("common.category")}</label>
                    <PickSelect id="gstup-cat" value={q.cat} onChange={(e) => setQuick({ cat: e.target.value, from: "any" })} style={{ ...inp, width: "100%" }}>
                      <option value="all">{t("gstup.all_cats")}</option>
                      {cats.map((c) => <option key={c} value={"c:" + c}>{c || t("gstup.no_cat")}</option>)}
                    </PickSelect></div>
                  <div><label style={lbl} htmlFor="gstup-from">{t("gstup.from")}</label>
                    <PickSelect id="gstup-from" value={q.from} onChange={(e) => setQuick({ from: e.target.value })} style={{ ...inp, width: "100%" }}>
                      <option value="any">{t("gstup.any_rate", { n: inCat.length })}</option>
                      {rates.map(([r, n]) => <option key={r} value={"r:" + r}>{t("gstup.rate_count", { rate: r === "" ? t("gstup.not_set") : r + "%", n })}</option>)}
                    </PickSelect></div>
                  <div><label style={lbl} htmlFor="gstup-to">{t("gstup.to")}</label>
                    <input id="gstup-to" type="number" min="0" max={GST_MAX} step="any" list="gstup-slabs" value={q.to} placeholder="18"
                      onWheel={(e) => e.currentTarget.blur()} onChange={(e) => setQuick({ to: e.target.value })} style={{ ...inp, width: "100%" }} />
                    <datalist id="gstup-slabs">{GST_SLABS.map((r) => <option key={r} value={r} />)}</datalist></div>
                  <button type="button" onClick={quickCheck} disabled={quickOff} style={{ ...btn(!shown, quickOff), height: 34 }}>{t("gstup.preview", { n: hit.length })}</button>
                </div>
                <div style={{ fontSize: 11.5, color: T.t4, marginTop: 10 }}>{t("gstup.quick_hint")}</div>
              </div>
            )}

            {err && <div role="alert" style={{ background: T.redL, color: T.red, borderRadius: 8, padding: "9px 12px", fontSize: 12.5 }}>{err}</div>}
            {done && <div role="status" style={{ background: T.grnL, color: T.grn, borderRadius: 8, padding: "10px 13px", fontSize: 13, fontWeight: 600 }}>{done}</div>}
            {busy === "check" && !shown && <div style={{ fontSize: 12.5, color: T.t3, textAlign: "center" }}>{t("import_fix.checking")}</div>}
            {shown && <ImportFixPanel fx={fx} fields={FIELDS} title={(r) => r.name || r.id} okChip={t("gstup.chip_ok", { n: fx.counts.ok })} skippedHint={t("gstup.skipped")} noteHead={t("gstup.c_change")} />}
          </fieldset>)}
        </div>

        {tab !== "log" && shown && (
          <div style={{ padding: "12px 20px", borderTop: `1px solid ${T.b1}`, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={t("gstup.note_ph")} aria-label={t("gstup.note")} style={{ ...inp, flex: 1, minWidth: 220 }} />
            <button type="button" onClick={clear} disabled={!!busy} style={btn(false, !!busy)}>{t("common.cancel")}</button>
            {fx.stale
              ? <button type="button" onClick={() => { const rows = fx.payload(); if (rows.length) send(rows, true, false); else clear(); }} disabled={!!busy} style={btn(true, !!busy)}>{busy ? t("import_fix.checking") : t("import_fix.recheck")}</button>
              : <button type="button" onClick={() => send(fx.payload(), false, false)} disabled={!!busy || !fx.canImport} style={btn(true, !!busy || !fx.canImport)}>
                  {busy === "save" ? t("gstup.saving") : t("gstup.save", { n: fx.counts.ok })}</button>}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Record: naya upar ──
function GstLog() {
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const [search, setSearch] = useState("");
  const [err, setErr] = useState("");
  const ask = useRef(0);
  const get = useCallback(async (s, before) => {
    const me = ++ask.current;
    const p = new URLSearchParams();
    if (s) p.set("search", s);
    if (before) p.set("before_id", before);
    const r = await api.get("/library/materials/gst-log?" + p.toString()).catch((e) => ({ message: e.message }));
    if (me !== ask.current) return;                // purani khoj ka jawab
    if (!r || !r.success) { setErr((r && r.message) || t("gstup.load_fail")); setRows((x) => x || []); return; }
    setErr("");
    setRows((x) => (before ? [...(x || []), ...r.data.rows] : r.data.rows));
    setMore(r.data.more);
  }, []);
  useEffect(() => { const tm = setTimeout(() => get(search.trim()), search ? 350 : 0); return () => clearTimeout(tm); }, [search, get]);

  const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: 0.4, padding: "8px 10px", textAlign: "left", whiteSpace: "nowrap", background: T.surfaceB };
  const td = { fontSize: 12.5, color: T.t2, padding: "8px 10px", borderTop: `1px solid ${T.b1}` };
  const change = (a, b) => (a === b ? "" : `${a} → ${b}`);
  const src = { form: t("gstup.src_form"), excel: t("gstup.src_excel"), quick: t("gstup.src_quick") };
  return (<>
    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("gstup.log_search")} aria-label={t("gstup.log_search")} style={{ ...inp, maxWidth: 320, flexShrink: 0 }} />
    {err && <div role="alert" style={{ background: T.redL, color: T.red, borderRadius: 8, padding: "9px 12px", fontSize: 12.5 }}>{err}</div>}
    {rows === null && <div style={{ fontSize: 12.5, color: T.t4, textAlign: "center", padding: 20 }}>{t("common.loading")}</div>}
    {rows && !rows.length && !err && <div style={{ fontSize: 12.5, color: T.t4, textAlign: "center", padding: 24 }}>{search ? t("gstup.log_none") : t("gstup.log_empty")}</div>}
    {rows && rows.length > 0 && (
      <div className="gbf-box" style={{ border: `1px solid ${T.b1}`, borderRadius: 10, overflowX: "auto", flexShrink: 0 }}>
        <table className="gbf" style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
          <thead><tr>{[t("gstup.c_when"), t("gstup.c_mat"), t("gstup.c_gst"), t("gstup.c_hsn"), t("gstup.c_src"), t("gstup.c_who")].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td style={{ ...td, whiteSpace: "nowrap" }}>{when(r.changed_at)}</td>
              <td style={{ ...td, color: T.t1, fontWeight: 600 }}>{r.material_name || "—"}</td>
              <td style={{ ...td, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{change(gstLabel(r.old_gst), gstLabel(r.new_gst))}</td>
              <td style={{ ...td, whiteSpace: "nowrap" }}>{change(r.old_hsn || "—", r.new_hsn || "—")}</td>
              <td style={td}>{src[r.source] || r.source}{r.note && <div style={{ fontSize: 11, color: T.t4 }}>{r.note}</div>}</td>
              <td style={td}>{r.changed_by_name || "—"}</td>
            </tr>))}</tbody>
        </table>
      </div>)}
    {more && <button type="button" onClick={() => get(search.trim(), rows[rows.length - 1].id)} style={{ ...btn(false), alignSelf: "center" }}>{t("gstup.log_more")}</button>}
  </>);
}

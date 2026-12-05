// ── Vendor ka GST bill daalna / badalna (GST Phase B, 4 Dec 2026) ──────────
// Reports → GST Bill aur Reports → ITC Register se khulta hai.
//   • GST poore bill par (ek %) ya har material par alag %
//   • amount me GST shamil ya alag se
//   • CGST + SGST ya IGST — vendor aur hamare GSTIN ke state se
// Ye sirf GST ka record hai: party ledger, account, project cost nahi badalta.
// Server: /api/gst-invoices (hisaab wahi karta hai, yahan sirf dikhta hai)

import { useEffect, useMemo, useState } from "react";
import api from "../../config/api";
import SearchSelect from "../../components/SearchSelect";
import { usePrompt } from "../../components/PromptDialog";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { can } from "../../utils/perms";
import { GST_SLABS } from "../../utils/gstRates";
import { preview, lineBase, MAX_ROUND } from "./gstInvoiceMath";

const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const inr2 = (n) => "₹" + (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const sv = (v) => (v == null ? "" : String(v));
let seq = 0;
const newLine = (kind) => ({ k: ++seq, kind, material_id: "", item_name: "", hsn_code: "", unit: "", qty: "", rate: "", base_amount: "", gst_rate: "" });

async function uploadBill(file) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", "gb_buildcon_drawings");
  fd.append("folder", "gb_buildcon/gst_bills");
  const kind = /^image\//.test(file.type) ? "image" : "auto";
  const r = await fetch(`https://api.cloudinary.com/v1_1/dd632nqfm/${kind}/upload`, { method: "POST", body: fd });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.secure_url) throw new Error((d.error && d.error.message) || t("gsti.upload_fail"));
  return d.secure_url;
}

// preset = { party_id, amount } (report ki vendor row se) · id = purana bill
// preset me gstin, no, date, taxable, rate, total, intra, itc bhi ho sakte hain (2B ki file ka bill)
export default function GstInvoiceModal({ id, preset, onClose, onSaved }) {
  const prompt = usePrompt();
  const P = preset || {};
  const [f, setF] = useState({
    party: sv(P.party_id), gstin: P.gstin || "", no: P.no || "", date: P.date || todayLocal(), mode: "total", includes: P.taxable == null, intra: P.intra !== false,
    base: P.taxable != null ? String(P.taxable) : Number(P.amount) > 0 ? String(P.amount) : "", rate: P.rate === undefined ? "18" : sv(P.rate), billTotal: sv(P.total), itc: P.itc !== false, itcReason: P.itcReason || "", before: false, note: "", photo: "",
  });
  const [lines, setLines] = useState([newLine("material")]);
  const [parties, setParties] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [origParty, setOrigParty] = useState("");   // purane bill ka vendor
  const [srcTxn, setSrcTxn] = useState(null);       // Phase E: material bill / petty cash se bana bill
  const [textParty, setTextParty] = useState("");   // Petty Cash ka likha naam (Library party nahi)
  const [ctx, setCtx] = useState(null);       // vendor ka GSTIN + hamara state
  const [loading, setLoading] = useState(!!id);
  const [busy, setBusy] = useState(false);
  const [upBusy, setUpBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr(""); };
  const setLine = (k, patch) => { setLines((all) => all.map((l) => (l.k === k ? { ...l, ...patch } : l))); setErr(""); };
  // Bill / Petty Cash ke saath bana GST bill wahin se badalta hai — yahan sirf dekhna
  const readOnly = (!!id && !can("Finance", "edit")) || !!srcTxn;
  const canDelete = !!id && can("Finance", "delete") && !srcTxn;

  useEffect(() => {
    const ok = (r) => (r && r.success ? r.data || [] : []);
    api.get("/finance/parties").then((r) => setParties(ok(r).filter((p) => !Number(p.is_staff)))).catch(() => {});
    api.get("/library/materials").then((r) => setMaterials(ok(r))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    api.get(`/gst-invoices/${id}`).then((r) => {
      if (!alive) return;
      if (!r || !r.success) { setErr((r && r.message) || t("gsti.load_fail")); setLoading(false); return; }
      const d = r.data;
      const gross = Number(d.total_amount) - Number(d.round_off);
      setF({
        party: sv(d.party_id), gstin: d.party_gstin || "", no: d.invoice_no, date: String(d.invoice_date).slice(0, 10), mode: d.tax_mode,
        includes: !!Number(d.rate_includes_gst), intra: !!Number(d.intra_state), base: sv(d.base_amount), rate: sv(d.gst_rate),
        // Total haath se likha tha tabhi wapas bharo — warna amount badalne par purana total atakta
        billTotal: Math.round(gross) === Number(d.total_amount) ? "" : String(d.total_amount),
        itc: !!Number(d.itc_eligible), itcReason: d.itc_reason || "", before: !!Number(d.before_start), note: d.note || "", photo: d.photo_url || "",
      });
      setOrigParty(sv(d.party_id));
      setSrcTxn(d.source_txn_id ? Number(d.source_txn_id) : null);
      setTextParty(d.party_id ? "" : d.party_name || "");
      if ((d.lines || []).length) setLines(d.lines.map((l) => ({
        k: ++seq, kind: l.material_id ? "material" : "other", material_id: sv(l.material_id), item_name: l.item_name, hsn_code: l.hsn_code || "", unit: l.unit || "",
        qty: sv(l.qty), rate: sv(l.rate), base_amount: sv(l.base_amount), gst_rate: sv(l.gst_rate),
      })));
      setLoading(false);
    }).catch((e) => { if (alive) { setErr(e.message || t("gsti.load_fail")); setLoading(false); } });
    return () => { alive = false; };
  }, [id]);

  // Vendor badalte hi GSTIN khaali (pickParty) — pichhle vendor ka GSTIN naye par
  // save na ho jaye. Phir yahan naye vendor ka aata hai; likha hua / bill wala rehta hai.
  // 2B ki file ka bill: GSTIN portal ka hi rahega, vendor koi bhi chuno.
  const pickParty = (k) => { setCtx(null); setErr(""); setF((x) => ({ ...x, party: String(k || ""), gstin: P.gstin || "" })); };
  useEffect(() => {
    if (!f.party) return undefined;
    let alive = true;
    api.get(`/gst-invoices/context?party_id=${f.party}`).then((r) => {
      if (!alive || !r || !r.success) return;
      setCtx(r.data);
      setF((x) => (x.gstin ? x : { ...x, gstin: r.data.gstin || "" }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [f.party]);

  const gstin = f.gstin.trim().toUpperCase();
  const ourState = (ctx && ctx.company_state_code) || null;
  const intra = ourState && /^\d{2}/.test(gstin) ? gstin.slice(0, 2) === ourState : f.intra;
  const typeBlocked = !!ctx && !(id && f.party === origParty) && ["composition", "none"].includes(ctx.gst_type_eff);

  // Ginti shuru hone (track_from) ke aas-paas hi: bill uske pehle ke payment ka ho sakta hai
  const startYm = (ctx && ctx.track_from) || "";
  const monthNo = (p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7));
  const gap = startYm && f.date ? monthNo(f.date) - monthNo(startYm) : -1;
  const showBefore = gap >= 0 && (gap <= 3 || f.before);
  const startText = startYm ? new Date(Number(startYm.slice(0, 4)), Number(startYm.slice(5)) - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : "";

  const calcList = f.mode === "total"
    ? [{ base: f.base, pct: f.rate }]
    : lines.map((l) => ({ base: lineBase(l), pct: l.gst_rate }));
  const calc = preview(calcList, f.includes, intra, f.billTotal);

  const badLine = f.mode === "items" ? lines.findIndex((l) => !String(l.item_name).trim() || String(l.gst_rate) === "" || !(lineBase(l) > 0)) : -1;
  const missing = !f.party ? t("gsti.need_party")
    : typeBlocked ? t("gsti.type_blocked")
    : !gstin ? t("gsti.need_gstin")
    : !GSTIN_RE.test(gstin) ? t("gsti.bad_gstin")
    : !f.no.trim() ? t("gsti.need_no")
    : !f.date ? t("gsti.need_date")
    : f.mode === "total" && !(Number(f.base) > 0) ? t("gsti.need_amount")
    : f.mode === "total" && f.rate === "" ? t("gsti.need_rate")
    : f.mode === "items" && !lines.length ? t("gsti.need_lines")
    : badLine >= 0 ? t("gsti.need_line", { n: badLine + 1 })
    : Math.abs(calc.round) > MAX_ROUND ? t("gsti.total_far", { gross: inr2(calc.gross), max: MAX_ROUND })
    : "";

  const partyOpts = useMemo(() => parties.map((p) => ({ key: p.id, label: p.name, sub: p.gstin || "", search: `${p.phone || ""} ${p.gstin || ""}` })), [parties]);
  const matOpts = useMemo(() => materials.map((m) => ({ key: m.id, label: m.name, sub: [m.unit, m.gst_rate != null ? `GST ${Number(m.gst_rate)}%` : ""].filter(Boolean).join(" · "), search: m.hsn_code || "" })), [materials]);
  const pickMat = (k, mid) => {
    const m = materials.find((x) => String(x.id) === String(mid));
    if (m) setLine(k, { material_id: String(m.id), item_name: m.name, hsn_code: m.hsn_code || "", unit: m.unit || "", gst_rate: m.gst_rate != null ? String(Number(m.gst_rate)) : "" });
  };

  const onFile = async (file) => {
    if (!file) return;
    setUpBusy(true); setErr("");
    try { set("photo", await uploadBill(file)); } catch (e) { setErr(e.message); }
    setUpBusy(false);
  };

  const save = async () => {
    if (missing || busy) { setErr(missing); return; }
    setBusy(true); setErr("");
    const body = {
      party_id: Number(f.party), party_gstin: gstin, invoice_no: f.no.trim(), invoice_date: f.date, tax_mode: f.mode,
      rate_includes_gst: f.includes ? 1 : 0, intra_state: intra ? 1 : 0, bill_total: f.billTotal, itc_eligible: f.itc ? 1 : 0, before_start: showBefore && f.before ? 1 : 0,
      itc_reason: f.itc ? null : f.itcReason.trim(), note: f.note.trim(), photo_url: f.photo || null,
      ...(f.mode === "total" ? { base_amount: Number(f.base), gst_rate: Number(f.rate) } : {
        lines: lines.map((l) => ({ material_id: l.material_id || null, item_name: l.item_name.trim(), hsn_code: l.hsn_code, unit: l.unit,
          qty: l.qty, rate: l.rate, base_amount: lineBase(l), gst_rate: Number(l.gst_rate) })),
      }),
    };
    const r = await (id ? api.put(`/gst-invoices/${id}`, body) : api.post("/gst-invoices", body)).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) { onSaved({ ...r.data, invoice_no: body.invoice_no, invoice_date: f.date, party_id: body.party_id }); return; }
    setErr((r && r.message) || t("gsti.save_fail"));
  };

  const remove = async () => {
    const reason = await prompt({ message: t("gsti.del_why", { no: f.no }), defaultValue: "" });
    if (reason === null) return;
    if (String(reason).trim().length < 3) { setErr(t("gsti.del_short")); return; }
    setBusy(true); setErr("");
    const r = await api.del(`/gst-invoices/${id}`, { reason: String(reason).trim() }).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) { onSaved({ deleted: true, invoice_no: f.no, party_id: Number(f.party), invoice_date: f.date }); return; }
    setErr((r && r.message) || t("gsti.del_fail"));
  };

  const L = { display: "block", fontSize: 11, fontWeight: 700, color: T.t3, marginBottom: 4 };
  const I = { width: "100%", boxSizing: "border-box", height: 34, padding: "0 10px", borderRadius: 7, border: `1.5px solid ${T.b1}`, fontSize: 13, color: T.t1, background: T.surface, outline: "none", fontFamily: "inherit" };
  const S = { ...I, height: 28, padding: "0 6px", fontSize: 12, textAlign: "right" };
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, marginBottom: 12 };
  const btn = (kind, off) => ({ padding: "8px 18px", borderRadius: 7, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: off ? "default" : "pointer",
    border: kind === "ghost" ? `1px solid ${T.b2}` : "none", background: kind === "ghost" ? T.surface : off ? T.b2 : T.ind, color: kind === "ghost" ? T.t2 : "#fff" });
  const link = { border: "none", background: "none", padding: 0, fontSize: 12, fontWeight: 600, color: T.ind, cursor: "pointer", fontFamily: "inherit" };
  const noWheel = (e) => e.currentTarget.blur();
  const Seg = ({ label, value, opts, onPick }) => (
    <div>
      <span style={L}>{label}</span>
      <div role="radiogroup" aria-label={label} style={{ display: "flex", border: `1.5px solid ${T.b1}`, borderRadius: 7, overflow: "hidden", height: 34, boxSizing: "border-box" }}>
        {opts.map(([v, l]) => (
          <button key={String(v)} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)}
            style={{ flex: 1, border: "none", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", background: value === v ? T.indL : T.surface, color: value === v ? T.ind : T.t3 }}>{l}</button>
        ))}
      </div>
    </div>
  );
  const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textAlign: "left", padding: "6px 6px", background: T.surfaceB, whiteSpace: "nowrap" };
  const td = { padding: "5px 6px", borderTop: `1px solid ${T.b1}`, verticalAlign: "middle" };
  const sum = (l, v, strong) => (
    <div style={{ minWidth: 92 }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4 }}>{l}</div>
      <div style={{ fontSize: strong ? 15 : 13, fontWeight: strong ? 800 : 600, color: strong ? T.ind : T.t1, fontVariantNumeric: "tabular-nums" }}>{v}</div>
    </div>
  );

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-label={id ? t("gsti.title_edit") : t("gsti.title")}
        style={{ background: T.surface, borderRadius: 12, width: "min(860px,100%)", maxHeight: "92vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,.3)" }}>
        <div style={{ padding: "14px 18px", borderBottom: `1px solid ${T.b1}`, display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.t1 }}>{id ? t("gsti.title_edit") : t("gsti.title")}</div>
            <div style={{ fontSize: 11.5, color: T.t3, marginTop: 1 }}>{t("gsti.subtitle")}</div>
          </div>
          <button type="button" onClick={onClose} aria-label={t("gsti.close")} style={{ border: "none", background: "none", fontSize: 20, lineHeight: 1, color: T.t4, cursor: "pointer" }}>×</button>
        </div>

        {srcTxn && <div role="note" style={{ margin: "12px 18px 0", fontSize: 12, color: T.ind, background: T.indL, borderRadius: 7, padding: "8px 10px" }}>{t("fin_gstb.linked_banner", { txn: "TXN-" + srcTxn })}</div>}
        {loading ? <div style={{ padding: 30, textAlign: "center", fontSize: 12.5, color: T.t4 }}>{t("gsti.loading")}</div> : (
          <fieldset disabled={readOnly || busy} style={{ border: "none", margin: 0, padding: "16px 18px", overflowY: "auto", flex: 1, minWidth: 0 }}>
            <div style={grid}>
              <div><label style={L}>{t("gsti.vendor")} *</label>
                {textParty && !f.party
                  ? <div style={{ ...I, lineHeight: "31px", background: T.surfaceB, color: T.t2 }}>{textParty}</div>
                  : <SearchSelect value={f.party} options={partyOpts} onChange={pickParty} placeholder={t("gsti.vendor_ph")} theme={T} disabled={readOnly} />}</div>
              <div><label style={L} htmlFor="gsti-gstin">{t("gsti.gstin")} *</label>
                <input id="gsti-gstin" value={f.gstin} maxLength={15} onChange={(e) => set("gstin", e.target.value.toUpperCase().replace(/\s/g, ""))} placeholder="09ABCDE1234F1Z5" style={{ ...I, fontFamily: "monospace" }} />
                {ctx && !ctx.gstin && <div style={{ fontSize: 11, color: T.t4, marginTop: 3 }}>{t("gsti.gstin_saves")}</div>}
              </div>
            </div>
            {typeBlocked && <div style={{ fontSize: 12, color: T.amb, background: T.ambL, borderRadius: 7, padding: "8px 10px", marginBottom: 12 }}>{t("gsti.type_blocked")}</div>}
            <div style={grid}>
              <div><label style={L} htmlFor="gsti-no">{t("gsti.no")} *</label><input id="gsti-no" value={f.no} maxLength={40} onChange={(e) => set("no", e.target.value)} style={I} /></div>
              <div><label style={L} htmlFor="gsti-date">{t("gsti.date")} *</label><input id="gsti-date" type="date" value={f.date} max={todayLocal()} onChange={(e) => set("date", e.target.value)} style={I} /></div>
            </div>

            <div style={grid}>
              {Seg({ label: t("gsti.mode"), value: f.mode, onPick: (v) => set("mode", v), opts: [["total", t("gsti.mode_total")], ["items", t("gsti.mode_items")]] })}
              {Seg({ label: t("gsti.incl"), value: f.includes, onPick: (v) => set("includes", v), opts: [[true, t("gsti.incl_yes")], [false, t("gsti.incl_no")]] })}
              {ourState && /^\d{2}/.test(gstin) ? (
                <div><span style={L}>{t("gsti.tax_kind")}</span>
                  <div style={{ fontSize: 12.5, color: T.t2, lineHeight: "34px" }}>{intra ? t("gsti.kind_intra") : t("gsti.kind_inter")}</div></div>
              ) : Seg({ label: t("gsti.tax_kind"), value: f.intra, onPick: (v) => set("intra", v), opts: [[true, "CGST + SGST"], [false, "IGST"]] })}
            </div>

            <datalist id="gsti-rates">{GST_SLABS.map((r) => <option key={r} value={r} />)}</datalist>
            {f.mode === "total" ? (
              <div style={grid}>
                <div><label style={L} htmlFor="gsti-base">{f.includes ? t("gsti.base_incl") : t("gsti.base_excl")} *</label>
                  <input id="gsti-base" type="number" min="0" step="any" value={f.base} onWheel={noWheel} onChange={(e) => set("base", e.target.value)} style={{ ...I, fontWeight: 700 }} /></div>
                <div><label style={L} htmlFor="gsti-rate">{t("gsti.gst_pct")} *</label>
                  <input id="gsti-rate" type="number" min="0" max="40" step="any" list="gsti-rates" value={f.rate} onWheel={noWheel} onChange={(e) => set("rate", e.target.value)} style={I} /></div>
              </div>
            ) : (
              <div style={{ marginBottom: 12 }}>
                <div style={{ border: `1px solid ${T.b1}`, borderRadius: 8, overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680 }}>
                    <thead><tr>
                      <th style={{ ...th, width: "36%" }}>{t("gsti.l_item")}</th><th style={th}>{t("gsti.l_qty")}</th><th style={th}>{t("gsti.l_rate")}</th>
                      <th style={th}>{t("gsti.l_amount")}</th><th style={th}>{t("gsti.gst_pct")}</th><th style={th} />
                    </tr></thead>
                    <tbody>{lines.map((l) => {
                      const auto = Number(l.qty) > 0 && Number(l.rate) > 0;
                      return (
                        <tr key={l.k}>
                          <td style={td}>{l.kind === "material"
                            ? <SearchSelect compact value={l.material_id} options={matOpts} onChange={(k) => pickMat(l.k, k)} placeholder={t("gsti.l_item_ph")} theme={T} disabled={readOnly} />
                            : <input value={l.item_name} maxLength={255} aria-label={t("gsti.l_item")} placeholder={t("gsti.l_other_ph")} onChange={(e) => setLine(l.k, { item_name: e.target.value })} style={{ ...S, textAlign: "left" }} />}</td>
                          <td style={{ ...td, width: 100 }}>{l.kind === "material" && (
                            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <input type="number" min="0" step="any" value={l.qty} aria-label={t("gsti.l_qty")} onWheel={noWheel} onChange={(e) => setLine(l.k, { qty: e.target.value })} style={S} />
                              <span style={{ fontSize: 11, color: T.t4 }}>{l.unit}</span>
                            </div>)}</td>
                          <td style={{ ...td, width: 100 }}>{l.kind === "material" && <input type="number" min="0" step="any" value={l.rate} aria-label={t("gsti.l_rate")} onWheel={noWheel} onChange={(e) => setLine(l.k, { rate: e.target.value })} style={S} />}</td>
                          <td style={{ ...td, width: 120 }}>{auto
                            ? <div style={{ fontSize: 12.5, textAlign: "right", color: T.t1, fontVariantNumeric: "tabular-nums" }}>{inr2(lineBase(l))}</div>
                            : <input type="number" min="0" step="any" value={l.base_amount} aria-label={t("gsti.l_amount")} onWheel={noWheel} onChange={(e) => setLine(l.k, { base_amount: e.target.value })} style={S} />}</td>
                          <td style={{ ...td, width: 72 }}><input type="number" min="0" max="40" step="any" list="gsti-rates" value={l.gst_rate} aria-label={t("gsti.gst_pct")} onWheel={noWheel} onChange={(e) => setLine(l.k, { gst_rate: e.target.value })} style={S} /></td>
                          <td style={{ ...td, width: 24 }}>{!readOnly && <button type="button" aria-label={t("gsti.l_remove")} title={t("gsti.l_remove")} onClick={() => setLines((a) => a.filter((x) => x.k !== l.k))} style={{ border: "none", background: "none", color: T.t4, fontSize: 16, cursor: "pointer" }}>×</button>}</td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                </div>
                {!readOnly && <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
                  <button type="button" onClick={() => setLines((a) => [...a, newLine("material")])} style={link}>+ {t("gsti.add_material")}</button>
                  <button type="button" onClick={() => setLines((a) => [...a, newLine("other")])} style={link}>+ {t("gsti.add_other")}</button>
                </div>}
              </div>
            )}

            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-end", padding: "10px 13px", borderRadius: 8, background: T.surfaceB, border: `1px solid ${T.b1}`, marginBottom: 12 }}>
              {sum(t("gsti.s_taxable"), inr2(calc.taxable))}
              {intra ? <>{sum("CGST", inr2(calc.half))}{sum("SGST", inr2(calc.half))}</> : sum("IGST", inr2(calc.tax))}
              {sum(t("gsti.s_round"), inr2(calc.round))}
              {sum(t("gsti.s_total"), inr2(calc.total), true)}
              <div style={{ marginLeft: "auto", width: 170 }}>
                <label style={L} htmlFor="gsti-bt" title={t("gsti.bill_total_tip")}>{t("gsti.bill_total")}</label>
                <input id="gsti-bt" type="number" min="0" step="any" value={f.billTotal} onWheel={noWheel} onChange={(e) => set("billTotal", e.target.value)} placeholder={String(Math.round(calc.gross) || "")} style={{ ...S, height: 30 }} />
              </div>
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 12.5, color: T.t2, display: "inline-flex", gap: 7, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={f.itc} onChange={(e) => set("itc", e.target.checked)} style={{ accentColor: T.ind }} /> {t("gsti.itc")}
              </label>
              {!f.itc && <input value={f.itcReason} maxLength={200} aria-label={t("gsti.itc_why")} onChange={(e) => set("itcReason", e.target.value)} placeholder={t("gsti.itc_why")} style={{ ...I, marginTop: 6 }} />}
              {showBefore && (
                <label style={{ fontSize: 12.5, color: T.t2, display: "flex", gap: 7, alignItems: "flex-start", cursor: "pointer", marginTop: 8 }}>
                  <input type="checkbox" checked={f.before} onChange={(e) => set("before", e.target.checked)} style={{ accentColor: T.ind }} />
                  <span>{t("gsti.before", { month: startText })}<span style={{ display: "block", fontSize: 11, color: T.t4 }}>{t("gsti.before_hint")}</span></span>
                </label>
              )}
            </div>
            <div style={{ ...grid, marginBottom: 0 }}>
              <div><label style={L} htmlFor="gsti-note">{t("gsti.note")}</label><input id="gsti-note" value={f.note} maxLength={500} onChange={(e) => set("note", e.target.value)} style={I} /></div>
              <div><span style={L}>{t("gsti.file")}</span>
                <div style={{ display: "flex", gap: 10, alignItems: "center", height: 34 }}>
                  {!readOnly && <label style={{ ...btn("ghost"), padding: "6px 12px", fontSize: 12 }}>
                    {upBusy ? t("gsti.uploading") : f.photo ? t("gsti.file_change") : t("gsti.file_pick")}
                    <input type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={(e) => onFile(e.target.files && e.target.files[0])} />
                  </label>}
                  {f.photo && <a href={f.photo} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: T.ind, fontWeight: 600 }}>{t("gsti.file_view")}</a>}
                </div>
              </div>
            </div>
          </fieldset>
        )}

        <div style={{ padding: "12px 18px", borderTop: `1px solid ${T.b1}`, display: "flex", gap: 9, alignItems: "center", background: T.surfaceB, flexWrap: "wrap" }}>
          <button type="button" onClick={onClose} disabled={busy} style={btn("ghost", busy)}>{t("gsti.cancel")}</button>
          {canDelete && !loading && <button type="button" onClick={remove} disabled={busy} style={{ ...btn("ghost", busy), color: T.red }}>{t("gsti.delete")}</button>}
          <span style={{ marginLeft: "auto", fontSize: 12, color: err ? T.red : T.t3, fontWeight: err ? 600 : 400, maxWidth: 420 }}>{err || (!readOnly && !loading ? missing : "")}</span>
          {!readOnly && <button type="button" onClick={save} disabled={busy || upBusy || loading || !!missing} style={btn("primary", busy || upBusy || loading || !!missing)}>{busy ? t("gsti.saving") : t("gsti.save")}</button>}
        </div>
      </div>
    </div>
  );
}

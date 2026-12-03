// ════════════════════════════════════════════════════════════════
// PROJECT KA MATERIAL ESTIMATE (4 Dec 2026, Prafull)
//
//   MaterialEstimateTab — Project → Material → Estimate: kaunsa material kul kitna lagega,
//                         aur uske saamne MR me kitna maanga, kitna aaya, kitna laga.
//   MrEstHint           — MR form me: estimate, maanga, bacha; zyada ho to laal line.
//   (Approver / MR card ka nishaan: components/EstOverTag.js)
//
// Setting (Settings → Material aur Store → mr_estimate_limit) band ho to kuch nahi dikhta.
// Hisaab server par (utils/mrEstimate.js) — yahan sirf dikhana.
// ════════════════════════════════════════════════════════════════
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import api from "../../config/api";
import LibrarySelect from "../../components/LibrarySelect";
import PickSelect from "../../components/PickSelect";
import { qtyText as num } from "../../components/EstOverTag";
import { T } from "../shared/tokens";
import { t } from "../../i18n";

const keyOf = (s) => String(s || "").trim().toLowerCase();

// Setting ek baar poochho, ek minute yaad — har material chunne par dobara nahi.
let modeP = null, modeAt = 0;
export function estMode() {
  if (!modeP || Date.now() - modeAt > 60000) {
    modeAt = Date.now();
    modeP = Promise.resolve(api.get("/settings/prefs"))
      .then((r) => ((r?.success && Array.isArray(r.data) ? r.data : []).find((p) => p.key === "mr_estimate_limit") || {}).value || "off")
      .catch(() => { modeP = null; return "off"; });
  }
  return modeP;
}
export const resetEstMode = () => { modeP = null; };
export function useEstMode() {
  const [mode, setMode] = useState("off");
  useEffect(() => { let alive = true; estMode().then((m) => { if (alive) setMode(m); }); return () => { alive = false; }; }, []);
  return mode;
}

// ── MR form ka sujhaav ───────────────────────────────────────────
export function MrEstHint({ projectId, name, unit, qty, style }) {
  const mode = useEstMode();
  const [d, setD] = useState(null);
  const nm = String(name || "").trim();
  useEffect(() => {
    setD(null);
    if (mode === "off" || !projectId || !nm) return undefined;
    let alive = true;
    const h = setTimeout(() => {
      Promise.resolve(api.get(`/material-estimates/check?project_id=${encodeURIComponent(projectId)}&name=${encodeURIComponent(nm)}&unit=${encodeURIComponent(unit || "")}`))
        .then((r) => { if (alive) setD(r?.success ? r.data : null); }).catch(() => {});
    }, 250);
    return () => { alive = false; clearTimeout(h); };
  }, [mode, projectId, nm, unit]);
  if (!d) return null;
  const want = d.factor == null ? null : (Number(qty) || 0) * d.factor;
  const over = want != null && want > d.left + 0.001 ? Math.round((want - d.left) * 1000) / 1000 : 0;
  return (
    <div data-mr-est={over ? "over" : "ok"} style={{ margin: "2px 14px 6px", padding: "5px 10px", borderRadius: 6, fontSize: 11.5, lineHeight: 1.5,
      background: over ? "#FEF2F2" : T.surfaceB, border: `1px solid ${over ? "#FECACA" : T.b1}`, color: over ? "#B91C1C" : T.t3, ...style }}>
      {t("matest.hint", { est: num(d.est), asked: num(d.asked), left: num(d.left), unit: d.unit })}
      {over > 0 && <b> · {t(d.mode === "block" ? "matest.over_block" : "matest.over_flag", { n: num(over), unit: d.unit })}</b>}
      {d.factor == null && unit ? <span> · {t("matest.no_bridge", { unit, est: d.unit })}</span> : null}
    </div>
  );
}

// ── Excel se paste ───────────────────────────────────────────────
// Ek line = ek material. Naam = pehla khaana jisme akshar hon; uske BAAD ka pehla ank = qty
// (aage rate / amount ho to unhe chhodo); baaki pehla akshar wala khaana = unit. "500 Bag" bhi chalega.
export function parsePaste(text) {
  const rows = [];
  let skipped = 0;
  for (const line of String(text || "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = (line.includes("\t") ? line.split("\t") : line.split(/\s*[|;]\s*|\s{2,}|,\s+/)).map((c) => c.trim()).filter(Boolean);
    const isNum = (c) => /^[\d,]*\.?\d+$/.test(c);
    const ni = cells.findIndex((c) => !isNum(c));
    let qty = null, unit = "";
    for (const c of ni < 0 ? [] : cells.slice(ni + 1)) {
      const both = /^([\d,]*\.?\d+)\s*([A-Za-z][A-Za-z.]*)$/.exec(c);
      if (qty == null && isNum(c)) qty = Number(c.replace(/,/g, ""));
      else if (qty == null && both) { qty = Number(both[1].replace(/,/g, "")); unit = unit || both[2]; }
      else if (!unit && !isNum(c)) unit = c;
    }
    if (ni < 0 || !(qty > 0)) { skipped++; continue; }
    rows.push({ name: cells[ni], unit, qty });
  }
  return { rows, skipped };
}

const inp = { width: "100%", padding: "7px 9px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 13, color: T.t1, background: T.surface, outline: "none", boxSizing: "border-box", fontFamily: "inherit" };
const btn = (primary, off) => ({ padding: "8px 14px", borderRadius: 7, fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: off ? "not-allowed" : "pointer", opacity: off ? 0.55 : 1,
  background: primary ? T.blu : T.surface, color: primary ? "white" : T.t2, border: `1px solid ${primary ? T.blu : T.b1}` });
const COLS = "minmax(180px,2fr) 132px 112px repeat(4, minmax(84px,1fr))";

export default function MaterialEstimateTab({ projectId, unitOpts, library }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState({});        // key → { qty?, unit? } (screen par badla, save baaki)
  const [added, setAdded] = useState([]);        // nayi line { id, name, unit, qty }
  const [paste, setPaste] = useState(null);      // null = band, warna text
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [find, setFind] = useState("");
  const idRef = useRef(0);

  const load = useCallback(() => api.get("/material-estimates/project/" + projectId).then((r) => {
    if (r?.success) { setData(r.data); setErr(""); } else setErr(r?.message || t("matest.load_fail"));
  }).catch(() => setErr(t("matest.load_fail"))), [projectId]);
  useEffect(() => { setData(null); setDraft({}); setAdded([]); load(); }, [load]);

  const libUnit = useCallback((name) => ((library || []).find((m) => keyOf(m.name) === keyOf(name)) || {}).unit || "", [library]);
  const rows = useMemo(() => {
    if (!data) return [];
    return [
      ...data.rows.map((r) => ({ ...r, key: keyOf(r.name) })),
      ...data.missing.map((m) => ({ key: keyOf(m.name), name: m.name, unit: m.unit, qty: null, source: "none", asked: null, other: m.asked })),
    ].filter((r) => !find.trim() || r.key.includes(keyOf(find)));
  }, [data, find]);

  if (err) return <div style={{ padding: 30, textAlign: "center", color: T.red, fontSize: 13 }}>{err} <button onClick={load} style={btn(false)}>{t("common.retry")}</button></div>;
  if (!data) return <div style={{ padding: 40, textAlign: "center", color: T.t4, fontSize: 13 }}>{t("common.loading")}</div>;

  const edit = data.can_edit;
  const val = (r, f) => (draft[r.key] && draft[r.key][f] !== undefined ? draft[r.key][f] : r[f] == null ? "" : r[f]);
  const put = (r, f, v) => setDraft((d) => ({ ...d, [r.key]: { ...d[r.key], [f]: v } }));
  const all = [...data.rows, ...data.missing.map((m) => ({ ...m, qty: null }))];
  const items = [];
  for (const r of all) {
    const d = draft[keyOf(r.name)];
    if (!d) continue;
    const qty = d.qty !== undefined ? String(d.qty).trim() : r.qty, unit = d.unit !== undefined ? d.unit : r.unit;
    if (Number(qty || 0) === Number(r.qty || 0) && unit === r.unit) continue;
    if (r.qty == null && !(Number(qty) > 0)) continue;
    items.push({ name: r.name, unit, qty });
  }
  for (const a of added) if (a.name.trim() || String(a.qty).trim()) items.push({ name: a.name.trim(), unit: a.unit, qty: a.qty });

  const save = async () => {
    const have = new Set(all.map((r) => keyOf(r.name)));
    const noQty = added.find((a) => a.name.trim() && !(Number(a.qty) > 0));
    if (noQty) { setNote(t("matest.need_qty", { name: noQty.name })); return; }
    const twice = added.find((a) => have.has(keyOf(a.name)));
    if (twice) { setNote(t("matest.already", { name: twice.name })); return; }
    setSaving(true); setNote("");
    const r = await api.put("/material-estimates/project/" + projectId, { items }).catch(() => null);
    setSaving(false);
    if (!r?.success) { setNote(r?.message || t("matest.save_fail")); return; }
    setDraft({}); setAdded([]); setNote(t("matest.saved"));
    load();
  };
  const applyPaste = () => {
    const { rows: pr, skipped } = parsePaste(paste);
    if (!pr.length) { setNote(t("matest.paste_none")); return; }
    const have = new Map(all.map((r) => [keyOf(r.name), r]));
    const nd = { ...draft }, na = added.filter((a) => a.name.trim() || String(a.qty).trim());
    const known = (u) => ((unitOpts || []).find((o) => keyOf(o.value) === keyOf(u)) || {}).value;
    for (const p of pr) {
      const k = keyOf(p.name), unit = known(p.unit) || p.unit;
      if (have.has(k)) nd[k] = { qty: p.qty, unit: unit || have.get(k).unit };
      else {
        const i = na.findIndex((a) => keyOf(a.name) === k);
        const row = { id: ++idRef.current, name: p.name, unit: unit || libUnit(p.name) || "Nos", qty: p.qty };
        if (i >= 0) na[i] = row; else na.push(row);
      }
    }
    setDraft(nd); setAdded(na); setPaste(null);
    setNote(t(skipped ? "matest.paste_skip" : "matest.paste_ok", { n: pr.length, skipped }));
  };

  const opts = (u) => { const o = unitOpts || []; return u && !o.some((x) => x.value === u) ? [{ value: u, label: u }, ...o] : o; };
  const cell = { fontSize: 13, color: T.t2, textAlign: "right" };
  const head = [t("common.material"), t("common.unit"), t("matest.c_est"), t("matest.c_asked"), t("matest.c_left"), t("matest.c_recv"), t("matest.c_used")];
  const showN = (n) => (n == null ? "—" : num(n));

  return (
    <div data-mat-est>
      <div style={{ fontSize: 13, color: T.t3, lineHeight: 1.55, marginBottom: 12 }}>
        {t(data.mode === "block" ? "matest.intro_block" : "matest.intro_flag")}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        {all.length > 8 && <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={t("matest.find")} style={{ ...inp, width: 220 }} />}
        <span style={{ flex: 1 }} />
        {edit && <button onClick={() => setPaste((p) => (p === null ? "" : null))} style={btn(false)}>{t("matest.paste")}</button>}
        {edit && <button onClick={() => setAdded((a) => [...a, { id: ++idRef.current, name: "", unit: "Nos", qty: "" }])} style={btn(false)}>+ {t("common.material")}</button>}
        {edit && <button onClick={save} disabled={!items.length || saving} style={btn(true, !items.length || saving)}>{saving ? t("common.saving") : items.length ? t("matest.save_n", { n: items.length }) : t("common.save")}</button>}
      </div>
      {note && <div role="status" style={{ fontSize: 12.5, color: T.t2, background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 7, padding: "8px 12px", marginBottom: 12 }}>{note}</div>}
      {paste !== null && (
        <div style={{ border: `1px solid ${T.b1}`, borderRadius: 9, padding: 12, marginBottom: 12, background: T.surface }}>
          <div style={{ fontSize: 12.5, color: T.t3, marginBottom: 8 }}>{t("matest.paste_help")}</div>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} autoFocus placeholder={t("matest.paste_ph")} style={{ ...inp, resize: "vertical", fontFamily: "monospace" }} />
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
            <button onClick={() => setPaste(null)} style={btn(false)}>{t("common.cancel")}</button>
            <button onClick={applyPaste} disabled={!paste.trim()} style={btn(true, !paste.trim())}>{t("matest.paste_apply")}</button>
          </div>
        </div>
      )}

      <div style={{ background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, overflowX: "auto" }}>
        <div style={{ minWidth: 780 }}>
          <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, padding: "9px 14px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}` }}>
            {head.map((h, i) => <span key={i} style={{ fontSize: 11.5, fontWeight: 700, color: T.t3, textAlign: i > 2 ? "right" : "left" }}>{h}</span>)}
          </div>
          {added.map((a) => {
            const set = (p) => setAdded((l) => l.map((x) => (x.id === a.id ? { ...x, ...p } : x)));
            return (
              <div key={"n" + a.id} style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, padding: "8px 14px", alignItems: "center", borderBottom: `1px solid ${T.b1}`, background: "#F8FAFF" }}>
                <LibrarySelect type="material" value={a.name} hideAddNew compact placeholder={t("procurement.pick_material")}
                  onChange={(v) => set({ name: v || "", unit: libUnit(v) || a.unit })} />
                <PickSelect value={a.unit} onChange={(e) => set({ unit: e.target.value })} style={inp}>{opts(a.unit).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</PickSelect>
                <input type="number" min={0} step="any" inputMode="decimal" value={a.qty} onChange={(e) => set({ qty: e.target.value })} placeholder="0" aria-label={t("matest.c_est")} style={{ ...inp, textAlign: "right" }} />
                <span style={{ gridColumn: "4 / -1", textAlign: "right" }}><button onClick={() => setAdded((l) => l.filter((x) => x.id !== a.id))} style={{ ...btn(false), padding: "5px 10px" }}>{t("common.remove")}</button></span>
              </div>
            );
          })}
          {rows.map((r) => {
            const over = r.qty != null && r.left < -0.001;
            const dirty = !!draft[r.key];
            return (
              <div key={r.key} data-row={r.key} style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, padding: "9px 14px", alignItems: "center", borderBottom: `1px solid ${T.b1}`, background: dirty ? "#F8FAFF" : "transparent" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: T.t1 }}>{r.name}</div>
                  {r.source === "budget" && <div style={{ fontSize: 11.5, color: T.t4 }}>{t("matest.src_budget")}</div>}
                  {r.source === "none" && <div style={{ fontSize: 11.5, color: T.t4 }}>{t("matest.src_none")}</div>}
                  {r.source !== "none" && (r.other || []).length > 0 && (
                    <div style={{ fontSize: 11.5, color: "#B45309" }}>{t("matest.other_unit", { list: r.other.map((o) => num(o.qty) + " " + o.unit).join(", ") })}</div>
                  )}
                </div>
                {edit
                  ? <PickSelect value={val(r, "unit")} onChange={(e) => put(r, "unit", e.target.value)} style={inp}>{opts(val(r, "unit")).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</PickSelect>
                  : <span style={{ fontSize: 13, color: T.t2 }}>{r.unit}</span>}
                {edit
                  ? <input type="number" min={0} step="any" inputMode="decimal" value={val(r, "qty")} onChange={(e) => put(r, "qty", e.target.value)} placeholder="—" aria-label={r.name + " " + t("matest.c_est")} style={{ ...inp, textAlign: "right" }} />
                  : <span style={{ ...cell, fontWeight: 700, color: T.t1 }}>{showN(r.qty)}</span>}
                <span style={cell}>{r.source === "none" ? (r.other || []).map((o) => num(o.qty) + " " + o.unit).join(", ") : num(r.asked)}</span>
                <span style={{ ...cell, fontWeight: 700, color: over ? "#B91C1C" : T.t1 }}>{r.qty == null ? "—" : over ? t("matest.over_n", { n: num(-r.left) }) : num(r.left)}</span>
                <span style={cell}>{r.site ? num(r.site.received) + " " + r.site.unit : showN(r.received)}</span>
                <span style={cell}>{r.site ? num(r.site.used) + " " + r.site.unit : showN(r.used)}</span>
              </div>
            );
          })}
          {!rows.length && !added.length && (
            <div style={{ padding: "36px 20px", textAlign: "center", color: T.t4, fontSize: 13 }}>{find ? t("matest.find_none") : t(edit ? "matest.empty" : "matest.empty_view")}</div>
          )}
        </div>
      </div>
      <div style={{ fontSize: 12, color: T.t4, lineHeight: 1.55, marginTop: 10 }}>{t("matest.foot")}</div>
    </div>
  );
}

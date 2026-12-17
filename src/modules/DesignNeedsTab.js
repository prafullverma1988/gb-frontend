// ── Design module → "Project-wise drawing" (16 Dec 2026; 17 Dec: yahin se tick) ──
// Har project ki ek line: kitni drawing chahiye, kitni approved, kitni upload
// hui, kitni wapas aayi, kitni baaki. Line kholo to kaun si baaki hai aur
// wahin se Upload.
// 17 Dec 2026 (Prafull): jis project ki list abhi nahi bani wo bhi dikhe, aur
// Design → Edit wala yahin Library ki poori list se tick lagaye — ek-ek, "Sab
// tick" / "Sab hatao", ya category ki heading se poori category. Ye wahi list
// hai jo project ke Design tab ke card me hai (tabs/DrawingNeed.js); module
// independence ke liye Checklist ki apni copy yahan hai — dono saath badlo.
// Server: GET /design/needs/summary?all=1 (sabse zyada baaki wala upar, phir
// bina list wale), GET /design/needs/options, PUT /design/needs.

import { useEffect, useMemo, useRef, useState } from "react";
import api from "../config/api";
import { can } from "../utils/perms";
import { T } from "./shared/tokens";
import { t } from "../i18n";

const ST = {
  pending:  { c: T.slt, bg: T.sltL, label: () => t("dneed.st_pending") },
  uploaded: { c: T.blu, bg: T.indL, label: () => t("dneed.st_uploaded") },
  revision: { c: T.amb, bg: T.ambL, label: () => t("dneed.st_revision") },
  approved: { c: T.grn, bg: T.grnL, label: () => t("dneed.st_approved") },
};

const sameKey = (s) => String(s || "").toUpperCase().replace(/\./g, "").replace(/\s+/g, " ").trim();   // server ke normKey jaisa — saath badlo
const toBody = (it) => ({ title: it.title, category: it.own ? null : it.category || null, drawing_type: it.drawing_type || null, title_id: it.title_id || null });
const isSaved = (r) => r.saved !== false;                 // purana server `saved` nahi bhejta tha — tab har line list wali thi
const isPending = (r) => isSaved(r) && r.pending + r.revision > 0;
const linkBtn = { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11.5, fontWeight: 600, color: T.ind, fontFamily: "inherit" };
const btn = { padding: "6px 12px", borderRadius: 6, border: "1px solid " + T.b2, background: "white", color: T.t2, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };

// Category ki heading ka tick: sab tick = ✓, kuch = aadha (—), koi nahi = khaali.
function CatTick({ on, some, label, disabled, onChange }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = some && !on; }, [some, on]);
  return <input ref={ref} type="checkbox" aria-label={label} checked={on} disabled={disabled} onChange={onChange} style={{ accentColor: T.ind, margin: 0, flexShrink: 0 }} />;
}

// Category-wise tick wali list (tabs/DrawingNeed.js ke Checklist ki copy + heading ka tick).
function Checklist({ items, picked, onToggle, onSetMany, disabled }) {
  const cats = useMemo(() => {
    const m = new Map();
    for (const it of items) { const c = it.category || "—"; if (!m.has(c)) m.set(c, []); m.get(c).push(it); }
    return [...m.entries()];
  }, [items]);
  return (
    <div style={{ maxHeight: 380, overflowY: "auto", border: "1px solid " + T.b1, borderRadius: 6, background: "white" }}>
      {cats.map(([cat, rows]) => {
        const n = rows.filter((r) => picked.has(r.key)).length;
        const all = n === rows.length;
        return (
          <div key={cat}>
            <label style={{ display: "flex", alignItems: "center", gap: 7, padding: "6px 10px", background: T.surfaceB, borderBottom: "1px solid " + T.b1, fontSize: 10, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", position: "sticky", top: 0, zIndex: 1, cursor: disabled ? "default" : "pointer" }}>
              <CatTick on={all} some={n > 0} label={t("dneed.cat_all", { cat })} disabled={disabled} onChange={() => onSetMany(rows.map((r) => r.key), !all)} />
              <span>{cat} · {n}/{rows.length}</span>
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "1px 14px", padding: "6px 10px" }}>
              {rows.map((it) => {
                const on = picked.has(it.key);
                return (
                  <label key={it.key} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: on ? T.t1 : T.t3, cursor: disabled ? "default" : "pointer", padding: "3px 0", minWidth: 0 }}>
                    <input type="checkbox" aria-label={it.title} checked={on} disabled={disabled} onChange={() => onToggle(it.key)} style={{ accentColor: T.ind, margin: 0, flexShrink: 0 }} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.title}>{it.title}</span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Ek project ki list badlo — Library ki poori list, jo pehle se tay hai wo tick.
function NeedEditor({ projectId, onSaved, onCancel }) {
  const [items, setItems] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [own, setOwn] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    api.drawingNeeds.options(projectId)
      .then((r) => {
        if (!live) return;
        if (!r || !r.success) { setItems([]); setErr((r && r.message) || t("dneed.err_load")); return; }
        const list = r.data.items || [];
        setItems(list);
        setPicked(new Set(list.filter((i) => i.required).map((i) => i.key)));
      })
      .catch((e) => { if (live) { setItems([]); setErr(e.message || t("dneed.err_load")); } });
    return () => { live = false; };
  }, [projectId]);

  const toggle = (key) => setPicked((p) => { const n = new Set(p); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const setMany = (keys, on) => setPicked((p) => { const n = new Set(p); for (const k of keys) { if (on) n.add(k); else n.delete(k); } return n; });
  const addOwn = () => {
    const title = own.replace(/\s+/g, " ").trim(); if (!title) return;
    const key = sameKey(title);
    setItems((list) => (list.some((i) => i.key === key) ? list : [...list, { key, title, category: t("dneed.own_cat"), drawing_type: null, title_id: null, own: true }]));
    setPicked((p) => new Set(p).add(key));
    setOwn("");
  };
  const save = async () => {
    setSaving(true); setErr("");
    try {
      const r = await api.drawingNeeds.save(projectId, items.filter((i) => picked.has(i.key)).map(toBody));
      if (!r || !r.success) throw new Error((r && r.message) || t("dneed.err"));
      setSaving(false);
      onSaved(r.data);
    } catch (e) { setErr(e.message || t("dneed.err")); setSaving(false); }
  };

  if (!items) return <div style={{ padding: "12px 34px", fontSize: 12, color: T.t4 }}>{t("dneed.loading")}</div>;
  return (
    <div data-testid="dneed-editor" style={{ padding: "10px 14px 12px 34px" }}>
      {items.length === 0 && !err && <div style={{ fontSize: 11.5, color: T.t3, marginBottom: 8 }}>{t("dneed.lib_empty")}</div>}
      {items.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 7, flexWrap: "wrap" }}>
            <button type="button" style={linkBtn} disabled={saving} onClick={() => setPicked(new Set(items.map((i) => i.key)))}>{t("dneed.all")}</button>
            <button type="button" style={linkBtn} disabled={saving} onClick={() => setPicked(new Set())}>{t("dneed.none")}</button>
            <span data-testid="dneed-ed-count" style={{ marginLeft: "auto", fontSize: 11.5, fontWeight: 700, color: T.ind }}>{t("dneed.n_ticked", { n: picked.size, total: items.length })}</span>
          </div>
          <Checklist items={items} picked={picked} onToggle={toggle} onSetMany={setMany} disabled={saving} />
        </>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 8, maxWidth: 520 }}>
        <input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addOwn(); }} placeholder={t("dneed.add_own")} aria-label={t("dneed.add_own")} disabled={saving}
          style={{ flex: 1, padding: "7px 9px", border: "1.5px solid " + T.b2, borderRadius: 6, fontSize: 12, outline: "none", fontFamily: "inherit", boxSizing: "border-box" }} />
        <button type="button" style={btn} disabled={saving} onClick={addOwn}>{t("dneed.add")}</button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={save} disabled={saving} style={{ padding: "7px 14px", borderRadius: 6, border: "none", background: saving ? T.b2 : T.ind, color: "white", fontSize: 12, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
          {saving ? t("dneed.saving") : t("dneed.save")}
        </button>
        <button type="button" style={btn} disabled={saving} onClick={onCancel}>{t("common.cancel")}</button>
        {err ? <span style={{ fontSize: 11.5, color: T.red }}>{err}</span> : <span style={{ fontSize: 10.5, color: T.t4 }}>{t("dneed.edit_hint")}</span>}
      </div>
    </div>
  );
}

export default function DesignNeedsTab({ onUpload, refreshKey }) {
  const mayUpload = can("Design", "create");
  const mayEdit = can("Design", "edit");
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [view, setView] = useState("pending");    // pending | unset | all
  const [city, setCity] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(null);
  const [keep, setKeep] = useState(null);          // abhi save hua project — chip/khoj badalne tak dikhta rahe
  const [flash, setFlash] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    api.drawingNeeds.summary(true)
      .then((r) => { if (!live) return; if (r && r.success) { setRows(r.data || []); setErr(""); } else { setRows((p) => p || []); setErr((r && r.message) || t("dneed.err_load")); } })
      .catch((e) => { if (live) { setRows((p) => p || []); setErr(e.message || t("dneed.err_load")); } });
    return () => { live = false; };
  }, [refreshKey, reload]);
  useEffect(() => { setKeep(null); setFlash(""); }, [view, city, q]);

  const cities = useMemo(() => [...new Set((rows || []).map((r) => r.city).filter(Boolean))].sort(), [rows]);
  const base = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows || []).filter((r) => (!city || r.city === city) && (!s || String(r.project_name || "").toLowerCase().includes(s)));
  }, [rows, city, q]);
  const counts = { pending: base.filter(isPending).length, unset: base.filter((r) => !isSaved(r)).length, all: base.length };
  const shown = base.filter((r) => r.project_id === keep || (view === "pending" ? isPending(r) : view === "unset" ? !isSaved(r) : true));

  const toggleRow = (r) => {
    setFlash("");
    if (open === r.project_id) { setOpen(null); setEditing(null); return; }
    setOpen(r.project_id);
    setEditing(!isSaved(r) && mayEdit ? r.project_id : null);   // list nahi bani → seedha tick wali list
  };
  const onSaved = (r, data) => {
    setEditing(null);
    setKeep(r.project_id);
    setFlash(r.project_name + " — " + t("dneed.saved_ok", { n: (data && data.items ? data.items.length : 0) }));
    setReload((x) => x + 1);
  };
  const onCancel = (r) => { setEditing(null); if (!isSaved(r)) setOpen(null); };

  if (!rows) return <div style={{ padding: 30, textAlign: "center", color: T.t4, fontSize: 13 }}>{t("dneed.loading")}</div>;
  const th = { textAlign: "left", padding: "8px 12px", fontSize: 10, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".3px", borderBottom: "1px solid " + T.b1, background: T.surfaceB };
  const num = { ...th, textAlign: "right", width: 78 };
  const td = { padding: "9px 12px", fontSize: 12.5, color: T.t2, borderBottom: "1px solid " + T.sltL };
  const tdn = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };
  const chip = (on) => ({ padding: "4px 11px", borderRadius: 14, border: "1px solid " + (on ? T.ind : T.b2), background: on ? T.indL : "white", color: on ? T.ind : T.t3, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" });
  const empty = { padding: "40px 20px", textAlign: "center", color: T.t3, fontSize: 13, lineHeight: 1.6, background: "white", border: "1px solid " + T.b1, borderRadius: 8 };
  const emptyText = rows.length === 0 ? t("dneed.no_project")
    : base.length === 0 ? t("dneed.no_match")
    : view === "pending" ? (base.some(isSaved) ? t("dneed.tab_all_done") : t("dneed.tab_none"))
    : view === "unset" ? t("dneed.unset_none") : t("dneed.no_match");
  return (
    <div data-testid="dneed-tab">
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[["pending", t("dneed.f_pending")], ["unset", t("dneed.f_unset")], ["all", t("dneed.f_all")]].map(([k, label]) => (
            <button key={k} type="button" data-testid={"dneed-f-" + k} onClick={() => setView(k)} style={chip(view === k)}>{label} · {counts[k]}</button>
          ))}
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("dneed.search")} aria-label={t("dneed.search")}
          style={{ width: 200, padding: "6px 10px", border: "1.5px solid " + T.b2, borderRadius: 6, fontSize: 12.5, outline: "none", fontFamily: "inherit", boxSizing: "border-box" }} />
        {cities.length > 1 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {["", ...cities].map((c) => (
              <button key={c || "all"} type="button" onClick={() => setCity(c)} style={chip(city === c)}>{c || t("dneed.all_cities")}</button>
            ))}
          </div>
        )}
        <span style={{ marginLeft: "auto", fontSize: 11.5, color: T.t4 }}>{t("dneed.tab_count", { n: shown.length, total: rows.length })}</span>
      </div>
      {err && <div style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, background: T.redL, border: "1px solid " + T.redM, color: T.red, fontSize: 12 }}>{err}</div>}
      {flash && <div data-testid="dneed-flash" style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, background: T.grnL, color: T.grn, fontSize: 12, fontWeight: 600 }}>{flash}</div>}
      {shown.length === 0 && !(err && rows.length === 0) && <div style={empty}>{emptyText}</div>}

      {shown.length > 0 && (
        <div style={{ background: "white", border: "1px solid " + T.b1, borderRadius: 8, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <th style={th}>{t("dneed.col_project")}</th>
              <th style={num}>{t("dneed.col_need")}</th>
              <th style={num}>{t("dneed.st_approved")}</th>
              <th style={num}>{t("dneed.st_uploaded")}</th>
              <th style={num}>{t("dneed.st_revision")}</th>
              <th style={num}>{t("dneed.st_pending")}</th>
              <th style={{ ...th, width: 170 }}>{t("dneed.col_progress")}</th>
            </tr></thead>
            <tbody>
              {shown.map((r) => {
                const isOpen = open === r.project_id;
                const saved = isSaved(r);
                const list = r.items.filter((i) => view !== "pending" || i.status === "pending" || i.status === "revision");
                const dash = <span style={{ color: T.t4 }}>—</span>;
                return [
                  <tr key={r.project_id} data-testid="dneed-prow" onClick={() => toggleRow(r)} style={{ cursor: "pointer", background: isOpen ? T.indL : "white" }}>
                    <td style={td}>
                      <span style={{ color: T.t4, marginRight: 6 }}>{isOpen ? "▾" : "▸"}</span>
                      <span style={{ fontWeight: 700, color: T.t1 }}>{r.project_name}</span>
                      {r.city ? <span style={{ marginLeft: 8, fontSize: 11, color: T.t4 }}>{r.city}</span> : null}
                    </td>
                    <td style={tdn}>{saved ? r.total : dash}</td>
                    <td style={{ ...tdn, color: T.grn }}>{saved ? r.approved : dash}</td>
                    <td style={{ ...tdn, color: T.blu }}>{saved ? r.uploaded : dash}</td>
                    <td style={{ ...tdn, color: r.revision ? T.amb : T.t4 }}>{saved ? r.revision : dash}</td>
                    <td style={{ ...tdn, fontWeight: 700, color: r.pending ? T.t1 : T.t4 }}>{saved ? r.pending : dash}</td>
                    <td style={td}>
                      {saved && r.total > 0 ? (
                        <div style={{ height: 6, borderRadius: 3, background: T.sltL, display: "flex", overflow: "hidden" }}>
                          <div style={{ width: (100 * r.approved / r.total) + "%", background: T.grn }} />
                          <div style={{ width: (100 * r.uploaded / r.total) + "%", background: T.blu }} />
                          <div style={{ width: (100 * r.revision / r.total) + "%", background: T.amb }} />
                        </div>
                      ) : (
                        <span data-testid="dneed-unset" style={{ fontSize: 10.5, fontWeight: 700, color: T.slt, background: T.sltL, borderRadius: 10, padding: "2px 8px" }}>{t("dneed.f_unset")}</span>
                      )}
                    </td>
                  </tr>,
                  isOpen && (
                    <tr key={r.project_id + "-d"}><td colSpan={7} style={{ padding: 0, background: T.surfaceB, borderBottom: "1px solid " + T.b1 }}>
                      {editing === r.project_id ? (
                        <NeedEditor projectId={r.project_id} onSaved={(d) => onSaved(r, d)} onCancel={() => onCancel(r)} />
                      ) : !saved ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px 10px 34px", fontSize: 12, color: T.t3, flexWrap: "wrap" }}>
                          <span>{t("dneed.card_none")}</span>
                          {mayEdit && <button type="button" style={{ ...btn, borderColor: T.ind, color: T.ind }} onClick={(e) => { e.stopPropagation(); setEditing(r.project_id); }}>{t("dneed.card_pick")}</button>}
                        </div>
                      ) : (
                        <>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 14px 7px 34px", flexWrap: "wrap" }}>
                            <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: T.t3 }}>{t("dneed.count_line", { total: r.total, approved: r.approved, uploaded: r.uploaded, revision: r.revision, pending: r.pending })}</span>
                            {mayEdit && <button type="button" style={{ ...btn, padding: "4px 10px", borderColor: T.ind, color: T.ind }} onClick={(e) => { e.stopPropagation(); setFlash(""); setEditing(r.project_id); }}>{t("dneed.edit")}</button>}
                          </div>
                          {list.length === 0 && <div style={{ padding: "10px 34px", fontSize: 12, color: T.t3, borderTop: "1px solid " + T.sltL }}>{t("dneed.tab_all_done")}</div>}
                          {list.map((it) => {
                            const s = ST[it.status] || ST.pending;
                            return (
                              <div key={it.title} data-testid="dneed-pitem" style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 14px 6px 34px", borderTop: "1px solid " + T.sltL }}>
                                <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: T.t1 }}>{it.title}
                                  <span style={{ marginLeft: 8, fontSize: 10.5, color: T.t4 }}>{[it.category, it.version].filter(Boolean).join(" · ")}</span>
                                </div>
                                <span style={{ fontSize: 10.5, fontWeight: 700, color: s.c, background: s.bg, borderRadius: 10, padding: "2px 8px" }}>{s.label()}</span>
                                {mayUpload && it.status === "pending" && onUpload
                                  ? <button type="button" onClick={(e) => { e.stopPropagation(); onUpload(r, it); }}
                                      style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid " + T.b2, background: "white", color: T.t2, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{t("dneed.upload")}</button>
                                  : <span style={{ width: 62 }} />}
                              </div>
                            );
                          })}
                        </>
                      )}
                    </td></tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

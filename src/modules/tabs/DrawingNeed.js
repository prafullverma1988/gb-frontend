// ── Zaroori drawing (project ki drawing requirement) — 16 Dec 2026 ────────
// Do jagah lagta hai, dono project ke tab:
//   1. Tasks → Load Template: "Is project me kaun si drawing chahiye" (pehle se tick)
//   2. Design tab: "Zaroori drawing" card — haal + Upload + List badlo
// (17 Dec 2026 se Design module → "Project-wise drawing" se bhi wahi list badalti
//  hai — DesignNeedsTab.js, apni copy ke saath.)
// Naam Library → Design se aate hain. Kis template me kaun si drawing — ye
// Library → Task Templates me tay hota hai. Haal (baaki / upload hui / wapas /
// approved) server usi project ki usi naam wali drawing se nikalta hai.
// Badalne ka haq: Roles & Access → Design → Edit (server bhi yahi rokta hai).

import { useEffect, useMemo, useRef, useState } from "react";
import api from "../../config/api";
import { can } from "../../utils/perms";
import { T } from "../shared/tokens";
import { t } from "../../i18n";

const sameKey = (s) => String(s || "").toUpperCase().replace(/\./g, "").replace(/\s+/g, " ").trim();   // server ke normKey jaisa — saath badlo
const toBody = (it) => ({ title: it.title, category: it.category || null, drawing_type: it.drawing_type || null, title_id: it.title_id || null });

// Category ki heading ka tick (17 Dec 2026): sab tick = ✓, kuch = aadha (—), koi nahi = khaali.
function CatTick({ on, some, label, disabled, onChange }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = some && !on; }, [some, on]);
  return <input ref={ref} type="checkbox" aria-label={label} checked={on} disabled={disabled} onChange={onChange} style={{ accentColor: T.ind, margin: 0, flexShrink: 0 }} />;
}

// Category-wise tick wali list. onSetMany(keys, on) diya ho to heading par bhi tick —
// poori category ek saath. (DesignNeedsTab.js me iski copy hai — saath badlo.)
function Checklist({ items, picked, onToggle, onSetMany, disabled, maxHeight = 230 }) {
  const cats = useMemo(() => {
    const m = new Map();
    for (const it of items) { const c = it.category || "—"; if (!m.has(c)) m.set(c, []); m.get(c).push(it); }
    return [...m.entries()];
  }, [items]);
  return (
    <div style={{ maxHeight, overflowY: "auto", border: "1px solid " + T.b1, borderRadius: 6, background: "white" }}>
      {cats.map(([cat, rows]) => (
        <div key={cat}>
          <label style={{ display: "flex", alignItems: "center", gap: 7, padding: "5px 10px", background: T.surfaceB, borderBottom: "1px solid " + T.b1, fontSize: 9.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", position: "sticky", top: 0, zIndex: 1, cursor: onSetMany && !disabled ? "pointer" : "default" }}>
            {onSetMany && (() => {
              const n = rows.filter((r) => picked.has(r.key)).length, all = n === rows.length;
              return <CatTick on={all} some={n > 0} label={t("dneed.cat_all", { cat })} disabled={disabled} onChange={() => onSetMany(rows.map((r) => r.key), !all)} />;
            })()}
            <span>{cat} · {rows.filter((r) => picked.has(r.key)).length}/{rows.length}</span>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1px 12px", padding: "5px 10px" }}>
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
      ))}
    </div>
  );
}

const linkBtn = { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11.5, fontWeight: 600, color: T.ind, fontFamily: "inherit" };

// ── 1. Template load ki khidki ke andar ──────────────────────────────────
// saveRef.current = async () => … : "Apply Template" ke baad khidki ise
// bulati hai, taaki template lagte hi list bhi save ho jaaye.
export function TemplateNeedSection({ projectId, template, groups, saveRef }) {
  const mayEdit = can("Design", "edit");
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const groupsKey = groups ? groups.join(",") : null;

  useEffect(() => { setTouched(false); setMsg(""); setErr(""); }, [template]);
  useEffect(() => {
    if (!projectId || !template) return undefined;
    let live = true;
    api.drawingNeeds.options(projectId, template, groupsKey === null ? undefined : groupsKey)
      .then((r) => { if (live && r && r.success) setData(r.data); })
      .catch(() => {});
    return () => { live = false; };
  }, [projectId, template, groupsKey]);
  // Pehle se tick: project ki list save ho to wahi, warna template wale.
  // User ne haath lagaya ho to uske tick nahi chhedte.
  useEffect(() => {
    if (!data || touched) return;
    setPicked(new Set(data.items.filter((i) => (data.saved ? i.required : i.suggested)).map((i) => i.key)));
  }, [data, touched]);

  const toggle = (key) => { setTouched(true); setMsg(""); setPicked((p) => { const n = new Set(p); if (n.has(key)) n.delete(key); else n.add(key); return n; }); };
  const setAll = (keys) => { setTouched(true); setMsg(""); setPicked(new Set(keys)); };
  const setMany = (keys, on) => { setTouched(true); setMsg(""); setPicked((p) => { const n = new Set(p); for (const k of keys) { if (on) n.add(k); else n.delete(k); } return n; }); };

  const save = async () => {
    if (!mayEdit || !data || !data.items.length) return { skipped: true };
    setSaving(true); setErr("");
    try {
      const r = await api.drawingNeeds.save(projectId, data.items.filter((i) => picked.has(i.key)).map(toBody));
      if (!r || !r.success) throw new Error((r && r.message) || t("dneed.err"));
      setMsg(t("dneed.saved_ok", { n: r.data.items.length }));
      setSaving(false);
      return { ok: true };
    } catch (e) { setErr(e.message || t("dneed.err")); setSaving(false); return { ok: false }; }
  };
  useEffect(() => { if (saveRef) saveRef.current = save; return () => { if (saveRef) saveRef.current = null; }; });

  if (!template || !data) return null;
  const hint = data.saved && !touched ? t("dneed.tpl_hint_saved") : data.template_set ? t("dneed.tpl_hint_set") : t("dneed.tpl_hint_guess");
  return (
    <div data-testid="dneed-tpl" style={{ marginTop: 12, padding: "10px 12px", border: "1px solid " + T.b1, borderRadius: 6 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px" }}>{t("dneed.tpl_head")}</div>
        {data.items.length > 0 && <span data-testid="dneed-tpl-count" style={{ fontSize: 11.5, fontWeight: 700, color: T.ind }}>{t("dneed.n_ticked", { n: picked.size, total: data.items.length })}</span>}
      </div>
      {data.items.length === 0 ? (
        <div style={{ fontSize: 11.5, color: T.t3, marginTop: 6 }}>{t("dneed.lib_empty")}</div>
      ) : (
        <>
          <div style={{ fontSize: 11, color: T.t3, marginTop: 4, lineHeight: 1.45 }}>{mayEdit ? hint : t("dneed.no_perm")}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 7, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setOpen(!open)} style={linkBtn}>{open ? t("dneed.hide") : t("dneed.show")} {open ? "▴" : "▾"}</button>
            {open && mayEdit && <button type="button" onClick={() => setAll(data.items.map((i) => i.key))} style={linkBtn}>{t("dneed.all")}</button>}
            {open && mayEdit && <button type="button" onClick={() => setAll([])} style={linkBtn}>{t("dneed.none")}</button>}
            {open && mayEdit && (data.saved || touched) && <button type="button" onClick={() => setAll(data.items.filter((i) => i.suggested).map((i) => i.key))} style={linkBtn}>{t("dneed.use_template")}</button>}
          </div>
          {open && <div style={{ marginTop: 7 }}><Checklist items={data.items} picked={picked} onToggle={toggle} onSetMany={mayEdit ? setMany : undefined} disabled={!mayEdit || saving} /></div>}
          {mayEdit && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
              <button type="button" onClick={save} disabled={saving}
                style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid " + T.ind, background: "white", color: T.ind, fontSize: 12, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
                {saving ? t("dneed.saving") : t("dneed.save")}
              </button>
              {msg && <span data-testid="dneed-tpl-msg" style={{ fontSize: 11.5, color: T.grn, fontWeight: 600 }}>{msg}</span>}
              {err && <span style={{ fontSize: 11.5, color: T.red }}>{err}</span>}
              {!msg && !err && <span style={{ fontSize: 10.5, color: T.t4 }}>{t("dneed.save_hint")}</span>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── 2. Project → Design tab ka card ──────────────────────────────────────
const ST = {
  pending:  { c: T.slt, bg: T.sltL, label: () => t("dneed.st_pending") },
  uploaded: { c: T.blu, bg: T.bluL || T.indL, label: () => t("dneed.st_uploaded") },
  revision: { c: T.amb, bg: T.ambL, label: () => t("dneed.st_revision") },
  approved: { c: T.grn, bg: T.grnL, label: () => t("dneed.st_approved") },
};

export function ProjectNeedCard({ projectId, refreshKey, onUpload }) {
  const mayEdit = can("Design", "edit");
  const mayUpload = can("Design", "create");
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);       // { items, picked:Set }
  const [own, setOwn] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!projectId) return undefined;
    let live = true;
    api.drawingNeeds.list(projectId).then((r) => { if (live && r && r.success) setData(r.data); }).catch(() => {});
    return () => { live = false; };
  }, [projectId, refreshKey]);

  const startEdit = async () => {
    setErr("");
    try {
      const r = await api.drawingNeeds.options(projectId);
      if (!r || !r.success) throw new Error((r && r.message) || t("dneed.err"));
      // Pehli baar: kuch tick nahi — user khud tay kare (template ke bina andaaza nahi).
      setEdit({ items: r.data.items, picked: new Set(r.data.items.filter((i) => i.required).map((i) => i.key)) });
      setOpen(true);
    } catch (e) { setErr(e.message || t("dneed.err")); }
  };
  const toggle = (key) => setEdit((e) => { const n = new Set(e.picked); if (n.has(key)) n.delete(key); else n.add(key); return { ...e, picked: n }; });
  const setMany = (keys, on) => setEdit((e) => { const n = new Set(e.picked); for (const k of keys) { if (on) n.add(k); else n.delete(k); } return { ...e, picked: n }; });
  const addOwn = () => {
    const title = own.replace(/\s+/g, " ").trim(); if (!title) return;
    const key = sameKey(title);
    setEdit((e) => {
      const n = new Set(e.picked); n.add(key);
      return { items: e.items.some((i) => i.key === key) ? e.items : [...e.items, { key, title, category: t("dneed.own_cat"), drawing_type: null, title_id: null }], picked: n };
    });
    setOwn("");
  };
  const save = async () => {
    setSaving(true); setErr("");
    try {
      const r = await api.drawingNeeds.save(projectId, edit.items.filter((i) => edit.picked.has(i.key)).map((i) => ({ ...toBody(i), category: i.category === t("dneed.own_cat") ? null : i.category || null })));
      if (!r || !r.success) throw new Error((r && r.message) || t("dneed.err"));
      setData(r.data); setEdit(null);
    } catch (e) { setErr(e.message || t("dneed.err")); }
    setSaving(false);
  };

  if (!data) return null;
  if (!data.saved && !mayEdit) return null;     // tay nahi + badal nahi sakta → dikhane ko kuch nahi
  const c = data.counts || {};
  const btn = { padding: "6px 12px", borderRadius: 6, border: "1px solid " + T.b2, background: "white", color: T.t2, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
  return (
    <div data-testid="dneed-card" style={{ marginBottom: 14, border: "1px solid " + T.b1, borderRadius: 8, background: "white", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 14px", flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: T.t1 }}>{t("dneed.title")}</div>
          <div data-testid="dneed-card-line" style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>
            {data.saved ? t("dneed.count_line", { total: c.total, approved: c.approved, uploaded: c.uploaded, revision: c.revision, pending: c.pending }) : t("dneed.card_none")}
          </div>
        </div>
        {!edit && (
          <div style={{ display: "flex", gap: 8 }}>
            {data.saved && <button type="button" style={btn} onClick={() => setOpen(!open)}>{open ? t("dneed.hide") : t("dneed.show")}</button>}
            {mayEdit && <button type="button" style={{ ...btn, borderColor: T.ind, color: T.ind }} onClick={startEdit}>{data.saved ? t("dneed.edit") : t("dneed.card_pick")}</button>}
          </div>
        )}
      </div>
      {data.saved && c.total > 0 && (
        <div style={{ height: 4, background: T.sltL, display: "flex" }}>
          <div style={{ width: (100 * c.approved / c.total) + "%", background: T.grn }} />
          <div style={{ width: (100 * c.uploaded / c.total) + "%", background: T.blu }} />
          <div style={{ width: (100 * c.revision / c.total) + "%", background: T.amb }} />
        </div>
      )}
      {err && <div style={{ padding: "8px 14px", fontSize: 12, color: T.red }}>{err}</div>}

      {edit && (
        <div style={{ padding: "10px 14px", borderTop: "1px solid " + T.b1 }}>
          {edit.items.length === 0 && <div style={{ fontSize: 11.5, color: T.t3, marginBottom: 8 }}>{t("dneed.lib_empty")}</div>}
          {edit.items.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 7 }}>
              <button type="button" style={linkBtn} disabled={saving} onClick={() => setMany(edit.items.map((i) => i.key), true)}>{t("dneed.all")}</button>
              <button type="button" style={linkBtn} disabled={saving} onClick={() => setMany(edit.items.map((i) => i.key), false)}>{t("dneed.none")}</button>
            </div>
          )}
          {edit.items.length > 0 && <Checklist items={edit.items} picked={edit.picked} onToggle={toggle} onSetMany={setMany} disabled={saving} maxHeight={300} />}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addOwn(); }} placeholder={t("dneed.add_own")} aria-label={t("dneed.add_own")}
              style={{ flex: 1, padding: "7px 9px", border: "1.5px solid " + T.b2, borderRadius: 6, fontSize: 12, outline: "none", fontFamily: "inherit", boxSizing: "border-box" }} />
            <button type="button" style={btn} onClick={addOwn}>{t("dneed.add")}</button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
            <button type="button" onClick={save} disabled={saving} style={{ padding: "7px 14px", borderRadius: 6, border: "none", background: saving ? T.b2 : T.ind, color: "white", fontSize: 12, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
              {saving ? t("dneed.saving") : t("dneed.save")}
            </button>
            <button type="button" style={btn} disabled={saving} onClick={() => { setEdit(null); setErr(""); }}>{t("common.cancel")}</button>
            <span style={{ fontSize: 11.5, color: T.t3 }}>{t("dneed.n_ticked", { n: edit.picked.size, total: edit.items.length })}</span>
          </div>
          <div style={{ fontSize: 10.5, color: T.t4, marginTop: 6 }}>{t("dneed.edit_hint")}</div>
        </div>
      )}

      {!edit && open && data.saved && (
        <div style={{ borderTop: "1px solid " + T.b1, maxHeight: 320, overflowY: "auto" }}>
          {data.items.map((it) => {
            const s = ST[it.status] || ST.pending;
            return (
              <div key={it.id} data-testid="dneed-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 14px", borderBottom: "1px solid " + T.sltL }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: T.t1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.title}</div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{[it.category, it.drawing_type, it.version].filter(Boolean).join(" · ")}</div>
                </div>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: s.c, background: s.bg, borderRadius: 10, padding: "2px 8px", whiteSpace: "nowrap" }}>{s.label()}</span>
                {mayUpload && it.status === "pending" && onUpload
                  ? <button type="button" style={{ ...btn, padding: "4px 10px" }} onClick={() => onUpload(it)}>{t("dneed.upload")}</button>
                  : <span style={{ width: 62 }} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

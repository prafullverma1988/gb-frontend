// ── Library → Task Templates (16 Dec 2026) ───────────────────────────────
// Sanchalan ke saare ready task template ek list me. Company jis par tick
// lagaye wahi project ke Tasks → "Load Template" me dikhta hai. Template
// yahan badla nahi jaata — sirf chalu / band, aur "Kaam dekho" (read-only).
// Server: GET /project-task-templates?all=1, PUT /project-task-templates/enabled
// (haq: Library → Edit). Bina tick wale ka default server tay karta hai.

import { useEffect, useMemo, useState } from "react";
import api from "../../config/api";
import { can } from "../../utils/perms";
import { T } from "../shared/tokens";
import { t } from "../../i18n";

const BUILDER_CATEGORY = "Residential Construction";
const groupOf = (tpl) => (tpl.category === BUILDER_CATEGORY ? "builder" : "other");
const isStructure = (tpl) => Array.isArray(tpl.tags) && tpl.tags.includes("structure");

function TaskList({ slug }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    api.taskTemplates.items(slug)
      .then((r) => { if (!live) return; if (r && r.success) setRows(r.data || []); else setErr((r && r.message) || t("tlib.fail")); })
      .catch((e) => { if (live) setErr(e.message || t("tlib.fail")); });
    return () => { live = false; };
  }, [slug]);
  if (err) return <div style={{ padding: 12, fontSize: 12, color: T.red }}>{err}</div>;
  if (!rows) return <div style={{ padding: 12, fontSize: 12, color: T.t4 }}>{t("tlib.loading")}</div>;
  const nameOf = Object.fromEntries(rows.map((r) => [r.no, r.name]));
  const th = { textAlign: "left", fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase", padding: "6px 10px", borderBottom: "1px solid " + T.b1, position: "sticky", top: 0, background: T.surfaceB };
  return (
    <div data-testid={"tlib-items-" + slug} style={{ maxHeight: 360, overflowY: "auto", borderTop: "1px solid " + T.b1, background: T.surfaceB }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead><tr>
          <th style={th}>{t("tlib.col_task")}</th>
          <th style={{ ...th, textAlign: "right", width: 50 }}>{t("tlib.col_days")}</th>
          <th style={th}>{t("tlib.col_after")}</th>
          <th style={{ ...th, width: 150 }}>{t("tlib.col_who")}</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => r.depth < 2 ? (
            <tr key={r.no}><td colSpan={4} style={{ padding: r.depth === 0 ? "9px 10px 5px" : "6px 10px 4px 22px", fontWeight: 700, fontSize: r.depth === 0 ? 12.5 : 12, color: r.depth === 0 ? T.t1 : T.t2, borderBottom: "1px solid " + T.b1 }}>{r.no} · {r.name}</td></tr>
          ) : (
            <tr key={r.no}>
              <td style={{ padding: "5px 10px 5px 34px", color: T.t2, borderBottom: "1px solid " + T.b1 }}>
                <span style={{ color: T.t4, marginRight: 6 }}>{r.no}</span>{r.name}
                {r.optional_group ? <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: T.amb, background: T.ambL, border: "1px solid " + T.ambM, borderRadius: 10, padding: "1px 6px" }}>{t("tlib.optional")}</span> : null}
              </td>
              <td style={{ padding: "5px 10px", textAlign: "right", color: T.t2, borderBottom: "1px solid " + T.b1 }}>{r.duration_days}</td>
              <td style={{ padding: "5px 10px", color: T.t3, fontSize: 11, borderBottom: "1px solid " + T.b1 }}>
                {(r.deps || []).map((d) => (nameOf[d.predecessor_no] || d.predecessor_no) + (d.dep_type === "SS" ? " (" + t("tlib.ss") + ")" : "") + (d.lag_days ? " +" + d.lag_days : "")).join(" · ") || "—"}
              </td>
              <td style={{ padding: "5px 10px", color: T.t3, fontSize: 11, borderBottom: "1px solid " + T.b1 }}>{r.role || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// "Drawing tay karo" — is template me kaun si drawing chahiye. Naam Library →
// Design se. Yahan ki list template ke saath jud jaati hai: project me template
// load karte waqt yahi drawing pehle se tick aati hain (user tab bhi badal sakta
// hai). Server: GET / PUT /design/needs/template (haq: Library → Edit).
function DrawingPick({ slug, mayEdit }) {
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    api.drawingNeeds.template(slug)
      .then((r) => { if (!live) return; if (r && r.success) { setData(r.data); setPicked(new Set(r.data.items.filter((i) => i.ticked).map((i) => i.key))); } else setErr((r && r.message) || t("tlib.fail")); })
      .catch((e) => { if (live) setErr(e.message || t("tlib.fail")); });
    return () => { live = false; };
  }, [slug]);
  const cats = useMemo(() => {
    const m = new Map();
    for (const it of (data && data.items) || []) { const c = it.category || "—"; if (!m.has(c)) m.set(c, []); m.get(c).push(it); }
    return [...m.entries()];
  }, [data]);
  if (err && !data) return <div style={{ padding: 12, fontSize: 12, color: T.red, borderTop: "1px solid " + T.b1 }}>{err}</div>;
  if (!data) return <div style={{ padding: 12, fontSize: 12, color: T.t4, borderTop: "1px solid " + T.b1 }}>{t("tlib.loading")}</div>;
  const toggle = (key) => { setMsg(""); setPicked((p) => { const n = new Set(p); if (n.has(key)) n.delete(key); else n.add(key); return n; }); };
  const save = async () => {
    setSaving(true); setErr(""); setMsg("");
    try {
      const items = data.items.filter((i) => picked.has(i.key)).map((i) => ({ title: i.title, category: i.category || null, drawing_type: i.drawing_type || null, title_id: i.title_id || null }));
      const r = await api.drawingNeeds.saveTemplate(slug, items);
      if (!r || !r.success) throw new Error((r && r.message) || t("tlib.fail"));
      setData((d) => ({ ...d, saved: true })); setMsg(t("dneed.lib_saved_ok", { n: r.data.count }));
    } catch (e) { setErr(e.message || t("tlib.fail")); }
    setSaving(false);
  };
  const link = { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11.5, fontWeight: 600, color: T.ind, fontFamily: "inherit" };
  return (
    <div data-testid={"tlib-draw-" + slug} style={{ borderTop: "1px solid " + T.b1, background: T.surfaceB, padding: "12px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{t("dneed.lib_head")}</div>
        <span data-testid={"tlib-draw-count-" + slug} style={{ fontSize: 11.5, fontWeight: 700, color: T.ind }}>{t("dneed.n_ticked", { n: picked.size, total: data.items.length })}</span>
      </div>
      <div style={{ fontSize: 11.5, color: data.saved ? T.t3 : T.amb, marginTop: 3, lineHeight: 1.45 }}>{data.saved ? t("dneed.lib_hint_saved") : t("dneed.lib_hint_guess")}</div>
      {data.items.length === 0 ? <div style={{ fontSize: 12, color: T.t3, marginTop: 8 }}>{t("dneed.lib_empty")}</div> : (
        <>
          {mayEdit && <div style={{ display: "flex", gap: 14, marginTop: 7 }}>
            <button type="button" style={link} onClick={() => { setMsg(""); setPicked(new Set(data.items.map((i) => i.key))); }}>{t("dneed.all")}</button>
            <button type="button" style={link} onClick={() => { setMsg(""); setPicked(new Set()); }}>{t("dneed.none")}</button>
          </div>}
          <div style={{ marginTop: 7, maxHeight: 320, overflowY: "auto", border: "1px solid " + T.b1, borderRadius: 8, background: T.surface }}>
            {cats.map(([cat, rows]) => (
              <div key={cat}>
                <div style={{ padding: "5px 12px", fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: "0.4px", borderBottom: "1px solid " + T.b1, background: T.surfaceB }}>{cat} · {rows.filter((r) => picked.has(r.key)).length}/{rows.length}</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1px 14px", padding: "6px 12px" }}>
                  {rows.map((it) => (
                    <label key={it.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: picked.has(it.key) ? T.t1 : T.t3, padding: "3px 0", cursor: mayEdit ? "pointer" : "default", minWidth: 0 }}>
                      <input type="checkbox" aria-label={it.title} checked={picked.has(it.key)} disabled={!mayEdit || saving} onChange={() => toggle(it.key)} style={{ accentColor: T.ind, margin: 0, flexShrink: 0 }} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.title}>{it.title}</span>
                      {it.gone ? <span style={{ fontSize: 10, color: T.amb, flexShrink: 0 }}>({t("dneed.lib_gone")})</span> : null}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {mayEdit && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
              <button type="button" onClick={save} disabled={saving}
                style={{ padding: "7px 14px", borderRadius: 7, border: "none", background: saving ? T.b2 : T.ind, color: "white", fontSize: 12, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
                {saving ? t("dneed.saving") : t("dneed.lib_save")}
              </button>
              {msg && <span data-testid={"tlib-draw-msg-" + slug} style={{ fontSize: 12, color: T.grn, fontWeight: 600 }}>{msg}</span>}
              {err && <span style={{ fontSize: 12, color: T.red }}>{err}</span>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function TaskTemplateLibrary() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState({});
  const [open, setOpen] = useState(null);
  const [openDraw, setOpenDraw] = useState(null);
  const mayEdit = can("Library", "edit");

  useEffect(() => {
    api.taskTemplates.listAll()
      .then((r) => { if (r && r.success) setList(r.data || []); else { setList([]); setErr((r && r.message) || t("tlib.fail")); } })
      .catch((e) => { setList([]); setErr(e.message || t("tlib.fail")); });
  }, []);

  const groups = useMemo(() => {
    const g = { builder: [], other: [] };
    for (const x of list || []) g[groupOf(x)].push(x);
    return [["builder", t("tlib.grp_builder")], ["other", t("tlib.grp_other")]].filter(([k]) => g[k].length).map(([k, label]) => ({ key: k, label, rows: g[k] }));
  }, [list]);
  const onCount = (list || []).filter((x) => x.enabled).length;

  const toggle = async (tpl) => {
    if (!mayEdit || busy[tpl.id]) return;
    const next = !tpl.enabled;
    setErr(""); setBusy((b) => ({ ...b, [tpl.id]: true }));
    setList((l) => l.map((x) => x.id === tpl.id ? { ...x, enabled: next } : x));
    let good = false;
    try { const r = await api.taskTemplates.setEnabled(tpl.id, next); good = !!(r && r.success); if (!good) setErr((r && r.message) || t("tlib.fail")); }
    catch (e) { setErr(e.message || t("tlib.fail")); }
    if (!good) setList((l) => l.map((x) => x.id === tpl.id ? { ...x, enabled: !next } : x));
    setBusy((b) => ({ ...b, [tpl.id]: false }));
  };

  return (
    <div data-testid="tlib" style={{ padding: 20, maxWidth: 980 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: T.t1 }}>{t("tlib.title")}</div>
      <div style={{ fontSize: 12.5, color: T.t3, marginTop: 4, lineHeight: 1.5 }}>{t("tlib.desc")}</div>
      {list && list.length > 0 && (
        <div style={{ fontSize: 12, color: onCount ? T.t3 : T.amb, marginTop: 8, fontWeight: 600 }}>
          {onCount ? t("tlib.count", { on: onCount, total: list.length }) : t("tlib.none_on")}
        </div>
      )}
      {!mayEdit && <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, background: T.sltL, color: T.slt, fontSize: 12 }}>{t("tlib.no_edit")}</div>}
      {err && <div data-testid="tlib-err" style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, background: T.redL, border: "1px solid " + T.redM, color: T.red, fontSize: 12 }}>{err}</div>}
      {!list && <div style={{ padding: 24, color: T.t4, fontSize: 12 }}>{t("tlib.loading")}</div>}
      {list && list.length === 0 && !err && <div style={{ padding: 24, color: T.t4, fontSize: 12 }}>{t("tlib.empty")}</div>}

      {groups.map((g) => (
        <div key={g.key} style={{ marginTop: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 6 }}>{g.label}</div>
          <div style={{ background: T.surface, border: "1px solid " + T.b1, borderRadius: 10, overflow: "hidden" }}>
            {g.rows.map((tpl, i) => (
              <div key={tpl.id} data-testid={"tlib-row-" + tpl.id} style={{ borderTop: i ? "1px solid " + T.b1 : "none" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 14px" }}>
                  <input type="checkbox" aria-label={tpl.name} checked={!!tpl.enabled} disabled={!mayEdit || !!busy[tpl.id]} onChange={() => toggle(tpl)}
                    style={{ width: 18, height: 18, marginTop: 2, accentColor: T.ind, cursor: mayEdit ? "pointer" : "not-allowed", flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13.5, fontWeight: 700, color: T.t1 }}>{tpl.name}</span>
                      {isStructure(tpl) && <span style={{ fontSize: 10.5, fontWeight: 700, color: T.ind, background: T.indL, borderRadius: 10, padding: "2px 8px" }}>{t("tlib.structure_tag")}</span>}
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: tpl.enabled ? T.grn : T.t4, background: tpl.enabled ? T.grnL : T.sltL, borderRadius: 10, padding: "2px 8px" }}>{tpl.enabled ? t("tlib.on") : t("tlib.off")}</span>
                    </div>
                    {tpl.description ? <div style={{ fontSize: 12, color: T.t3, marginTop: 3, lineHeight: 1.45 }}>{tpl.description}</div> : null}
                    <div style={{ fontSize: 11.5, color: T.t3, marginTop: 5 }}>
                      {tpl.total_duration_days != null
                        ? t("tlib.badge", { n: tpl.activity_count, days: tpl.total_duration_days })
                        : t("tlib.badge_nodays", { n: tpl.activity_count })}
                    </div>
                  </div>
                  {tpl.is_system !== undefined && (
                    <button type="button" onClick={() => { setOpenDraw(openDraw === tpl.id ? null : tpl.id); setOpen(null); }}
                      style={{ padding: "6px 12px", borderRadius: 7, border: "1px solid " + (openDraw === tpl.id ? T.ind : T.b2), background: T.surface, color: openDraw === tpl.id ? T.ind : T.t2, fontSize: 12, fontWeight: 600, cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>
                      {openDraw === tpl.id ? t("dneed.lib_hide") : t("dneed.lib_btn")}
                    </button>
                  )}
                  {tpl.is_system !== undefined && (
                    <button type="button" onClick={() => { setOpen(open === tpl.id ? null : tpl.id); setOpenDraw(null); }}
                      style={{ padding: "6px 12px", borderRadius: 7, border: "1px solid " + T.b2, background: T.surface, color: T.t2, fontSize: 12, fontWeight: 600, cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>
                      {open === tpl.id ? t("tlib.hide") : t("tlib.view")}
                    </button>
                  )}
                </div>
                {openDraw === tpl.id && <DrawingPick slug={tpl.id} mayEdit={mayEdit} />}
                {open === tpl.id && <TaskList slug={tpl.id} />}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

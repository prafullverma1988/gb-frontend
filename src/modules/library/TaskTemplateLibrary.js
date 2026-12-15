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

export default function TaskTemplateLibrary() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState({});
  const [open, setOpen] = useState(null);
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
                    <button type="button" onClick={() => setOpen(open === tpl.id ? null : tpl.id)}
                      style={{ padding: "6px 12px", borderRadius: 7, border: "1px solid " + T.b2, background: T.surface, color: T.t2, fontSize: 12, fontWeight: 600, cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>
                      {open === tpl.id ? t("tlib.hide") : t("tlib.view")}
                    </button>
                  )}
                </div>
                {open === tpl.id && <TaskList slug={tpl.id} />}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

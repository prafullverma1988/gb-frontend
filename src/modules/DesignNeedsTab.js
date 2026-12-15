// ── Design module → "Project-wise baaki" (16 Dec 2026) ────────────────────
// Har project ki ek line: kitni drawing chahiye, kitni approved, kitni upload
// hui, kitni wapas aayi, kitni baaki. Line kholo to kaun si baaki hai aur
// wahin se Upload. Designer ek nazar me dekh le ki kis project ka kaam bacha
// hai. Server: GET /design/needs/summary (sabse zyada baaki wala upar).

import { useEffect, useMemo, useState } from "react";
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

export default function DesignNeedsTab({ onUpload, refreshKey }) {
  const mayUpload = can("Design", "create");
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [onlyPending, setOnlyPending] = useState(true);
  const [city, setCity] = useState("");
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let live = true;
    api.drawingNeeds.summary()
      .then((r) => { if (!live) return; if (r && r.success) setRows(r.data || []); else { setRows([]); setErr((r && r.message) || t("dneed.err_load")); } })
      .catch((e) => { if (live) { setRows([]); setErr(e.message || t("dneed.err_load")); } });
    return () => { live = false; };
  }, [refreshKey]);

  const cities = useMemo(() => [...new Set((rows || []).map((r) => r.city).filter(Boolean))].sort(), [rows]);
  const shown = useMemo(() => (rows || []).filter((r) => (!onlyPending || r.pending + r.revision > 0) && (!city || r.city === city)), [rows, onlyPending, city]);

  if (!rows) return <div style={{ padding: 30, textAlign: "center", color: T.t4, fontSize: 13 }}>{t("dneed.loading")}</div>;
  const th = { textAlign: "left", padding: "8px 12px", fontSize: 10, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".3px", borderBottom: "1px solid " + T.b1, background: T.surfaceB };
  const num = { ...th, textAlign: "right", width: 78 };
  const td = { padding: "9px 12px", fontSize: 12.5, color: T.t2, borderBottom: "1px solid " + T.sltL };
  const tdn = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };
  return (
    <div data-testid="dneed-tab">
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12, flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: T.t2, cursor: "pointer" }}>
          <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} style={{ accentColor: T.ind, margin: 0 }} />
          {t("dneed.only_pending")}
        </label>
        {cities.length > 1 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {["", ...cities].map((c) => (
              <button key={c || "all"} type="button" onClick={() => setCity(c)}
                style={{ padding: "4px 11px", borderRadius: 14, border: "1px solid " + (city === c ? T.ind : T.b2), background: city === c ? T.indL : "white", color: city === c ? T.ind : T.t3, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                {c || t("dneed.all_cities")}
              </button>
            ))}
          </div>
        )}
        <span style={{ marginLeft: "auto", fontSize: 11.5, color: T.t4 }}>{t("dneed.tab_count", { n: shown.length, total: rows.length })}</span>
      </div>
      {err && <div style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, background: T.redL, border: "1px solid " + T.redM, color: T.red, fontSize: 12 }}>{err}</div>}
      {rows.length === 0 && !err && <div style={{ padding: "40px 20px", textAlign: "center", color: T.t3, fontSize: 13, lineHeight: 1.6, background: "white", border: "1px solid " + T.b1, borderRadius: 8 }}>{t("dneed.tab_none")}</div>}
      {rows.length > 0 && shown.length === 0 && <div style={{ padding: "40px 20px", textAlign: "center", color: T.t3, fontSize: 13, background: "white", border: "1px solid " + T.b1, borderRadius: 8 }}>{t("dneed.tab_all_done")}</div>}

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
                const list = r.items.filter((i) => !onlyPending || i.status === "pending" || i.status === "revision");
                return [
                  <tr key={r.project_id} data-testid="dneed-prow" onClick={() => setOpen(isOpen ? null : r.project_id)} style={{ cursor: "pointer", background: isOpen ? T.indL : "white" }}>
                    <td style={td}>
                      <span style={{ color: T.t4, marginRight: 6 }}>{isOpen ? "▾" : "▸"}</span>
                      <span style={{ fontWeight: 700, color: T.t1 }}>{r.project_name}</span>
                      {r.city ? <span style={{ marginLeft: 8, fontSize: 11, color: T.t4 }}>{r.city}</span> : null}
                    </td>
                    <td style={tdn}>{r.total}</td>
                    <td style={{ ...tdn, color: T.grn }}>{r.approved}</td>
                    <td style={{ ...tdn, color: T.blu }}>{r.uploaded}</td>
                    <td style={{ ...tdn, color: r.revision ? T.amb : T.t4 }}>{r.revision}</td>
                    <td style={{ ...tdn, fontWeight: 700, color: r.pending ? T.t1 : T.t4 }}>{r.pending}</td>
                    <td style={td}>
                      <div style={{ height: 6, borderRadius: 3, background: T.sltL, display: "flex", overflow: "hidden" }}>
                        <div style={{ width: (100 * r.approved / r.total) + "%", background: T.grn }} />
                        <div style={{ width: (100 * r.uploaded / r.total) + "%", background: T.blu }} />
                        <div style={{ width: (100 * r.revision / r.total) + "%", background: T.amb }} />
                      </div>
                    </td>
                  </tr>,
                  isOpen && (
                    <tr key={r.project_id + "-d"}><td colSpan={7} style={{ padding: 0, background: T.surfaceB, borderBottom: "1px solid " + T.b1 }}>
                      {list.length === 0 && <div style={{ padding: "10px 34px", fontSize: 12, color: T.t3 }}>{t("dneed.tab_all_done")}</div>}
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

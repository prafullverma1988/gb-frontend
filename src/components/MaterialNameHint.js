// ── Material ka naam likhte waqt: pehle se hai? milte-julte? (5 Dec 2026) ──
// Prafull: "naya material add karte waqt auto suggestion aaye taaki same naam
// dobara na bane". Server ka niyam (gb-backend utils/materialName.js):
//   same    = isi naam ka chalu material ("Tmt 16 mm" = "Tmt 16mm") → Save rukta hai
//   hidden  = isi naam ka hataya hua material → "Wapas chalu karo"
//   similar = milte-julte (spelling / shabd ka kram / chhota-bada naam) → sirf
//             dikhana, Save nahi rukta (Prafull ka faisla)
// GET /library/materials/similar?name=&except_id=
//
// Props: name, exceptId (edit wala khud), pickLabel + onPick(m) (wahi kholo / lo),
//        onRestored(row), onState({ blocked, same, hidden }), canRestore
import { useEffect, useRef, useState } from "react";
import api from "../config/api";
import { t } from "../i18n";

const EMPTY = { same: null, hidden: null, similar: [] };
const INDIGO = "#4B45C4";
const meta = (m) => [m.unit, m.category_name, m.code].filter(Boolean).join(" · ");
const actBtn = {
  padding: "5px 10px", borderRadius: 6, border: "1px solid " + INDIGO, background: "#fff", color: INDIGO,
  fontSize: 11.5, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit",
};

export default function MaterialNameHint({ name, exceptId, pickLabel, onPick, onRestored, onState, canRestore = true }) {
  const [res, setRes] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const stateRef = useRef(onState);
  stateRef.current = onState;

  useEffect(() => {
    const nm = String(name || "").trim();
    const my = ++seq.current;
    if (nm.replace(/\s+/g, "").length < 2) {
      setRes(EMPTY);
      if (stateRef.current) stateRef.current({ blocked: false, same: null, hidden: null });
      return undefined;
    }
    const tm = setTimeout(async () => {
      const qs = "name=" + encodeURIComponent(nm) + (exceptId ? "&except_id=" + encodeURIComponent(exceptId) : "");
      const r = await api.get("/library/materials/similar?" + qs).catch(() => null);
      if (my !== seq.current) return;                       // beech me naam badal gaya
      const d = r && r.success && r.data ? { ...EMPTY, ...r.data } : EMPTY;
      setRes(d);
      if (stateRef.current) stateRef.current({ blocked: !!(d.same || d.hidden), same: d.same, hidden: d.hidden });
    }, 300);
    return () => clearTimeout(tm);
  }, [name, exceptId]);

  const restore = async () => {
    if (!res.hidden || busy) return;
    setBusy(true);
    const r = await api.post(`/library/materials/${res.hidden.id}/restore`, {}).catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (!r || !r.success) { alert((r && r.message) || t("matdup.restore_failed")); return; }
    if (onRestored) onRestored(r.data);
  };

  const similar = Array.isArray(res.similar) ? res.similar : [];
  if (!res.same && !res.hidden && !similar.length) return null;
  return (
    <div data-testid="mat-name-hint" style={{ marginTop: 8, border: "1px solid #E5E7EB", borderRadius: 8, background: "#fff", fontSize: 12, overflow: "hidden" }}>
      {res.same && (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderLeft: "3px solid #DC2626", background: "#FEF2F2" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: "#B91C1C" }}>{t("matdup.same_title", { name: res.same.name })}</div>
            <div style={{ color: "#6B7280", fontSize: 11, marginTop: 1 }}>{[meta(res.same), t("matdup.same_sub")].filter(Boolean).join(" — ")}</div>
          </div>
          {onPick && <button type="button" onClick={() => onPick(res.same)} style={actBtn}>{pickLabel || t("matdup.open")}</button>}
        </div>
      )}
      {res.hidden && (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderLeft: "3px solid #9CA3AF", background: "#F9FAFB" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: "#374151" }}>{t("matdup.hidden_title", { name: res.hidden.name })}</div>
            <div style={{ color: "#6B7280", fontSize: 11, marginTop: 1 }}>{t("matdup.hidden_sub")}</div>
          </div>
          {canRestore && (
            <button type="button" onClick={restore} disabled={busy} style={{ ...actBtn, opacity: busy ? 0.6 : 1, cursor: busy ? "wait" : "pointer" }}>
              {busy ? "…" : t("matdup.restore")}
            </button>
          )}
        </div>
      )}
      {similar.length > 0 && (
        <div style={{ padding: "7px 10px", borderTop: res.same || res.hidden ? "1px solid #F3F4F6" : "none" }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: ".3px", marginBottom: 4 }}>{t("matdup.similar_head")}</div>
          {similar.map((m) => (
            <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", borderBottom: "1px dashed #F3F4F6" }}>
              <span style={{ fontWeight: 600, color: "#111827" }}>{m.name}</span>
              <span style={{ color: "#6B7280", fontSize: 11, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meta(m)}</span>
              {onPick && (
                <button type="button" onClick={() => onPick(m)} style={{ background: "none", border: "none", color: INDIGO, fontWeight: 600, fontSize: 11.5, cursor: "pointer", padding: 0, fontFamily: "inherit", whiteSpace: "nowrap" }}>
                  {pickLabel || t("matdup.open")}
                </button>
              )}
            </div>
          ))}
          <div style={{ fontSize: 10.5, color: "#9CA3AF", marginTop: 4 }}>{t("matdup.similar_foot")}</div>
        </div>
      )}
    </div>
  );
}

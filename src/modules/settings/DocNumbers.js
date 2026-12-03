// ════════════════════════════════════════════════════════════════
// BILL AUR PO KE NUMBER — company ka apna prefix aur agla number (4 Dec 2026)
// Settings → Paisa aur Wallet. Pehle "Auto Invoice Numbering" switch tha jo kuch
// save nahi karta tha. Hisaab server par (utils/docNumbers.js); bane hue bill / PO
// ka number kabhi nahi badalta.
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useState } from "react";
import api from "../../config/api";
import { t } from "../../i18n";

export const cleanPrefix = (s, max) => String(s || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, max);
// Likhte-likhte agla number. Naya prefix → 001 (us prefix ke purane number hon to server unke aage se deta hai).
export function sampleNo(row, prefix, next) {
  const p = prefix || row.def;
  const n = Number(next) > 0 ? Number(next) : p === row.prefix ? row.next : 1;
  const num = String(n).padStart(row.yearly ? 3 : row.pad || 0, "0");
  return row.yearly ? `${p}/${row.fy}/${num}` : `${p}-${num}`;
}

export default function DocNumbers({ T }) {
  const [rows, setRows] = useState(null);
  const [draft, setDraft] = useState({});     // key → { prefix?, next? }
  const [msg, setMsg] = useState({});         // key → { text, bad }
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    api.get("/settings/doc-numbers").then((r) => {
      if (!alive) return;
      if (r?.success && Array.isArray(r.data)) setRows(r.data); else setErr(r?.message || t("settings.dn_load_fail"));
    }).catch(() => { if (alive) setErr(t("settings.dn_load_fail")); });
    return () => { alive = false; };
  }, []);
  if (err) return <div style={{ fontSize: 13, color: "#B91C1C", padding: "10px 0" }}>{err}</div>;
  if (!rows) return <div style={{ fontSize: 13, color: T.textLight, padding: "10px 0" }}>{t("common.loading")}</div>;

  const set = (key, p) => { setDraft((d) => ({ ...d, [key]: { ...d[key], ...p } })); setMsg((m) => ({ ...m, [key]: null })); };
  const save = async (row) => {
    const d = draft[row.key] || {};
    setBusy(row.key);
    const body = { key: row.key, prefix: d.prefix !== undefined ? d.prefix : row.prefix };
    if (d.next !== undefined && String(d.next).trim() !== "") body.next = d.next;
    const r = await api.put("/settings/doc-numbers", body).catch(() => null);
    setBusy("");
    if (!r?.success) { setMsg((m) => ({ ...m, [row.key]: { text: r?.message || t("settings.dn_save_fail"), bad: true } })); return; }
    setDraft((x) => ({ ...x, [row.key]: {} }));
    setMsg((m) => ({ ...m, [row.key]: { text: t("settings.dn_saved", { no: r.data.sample }) } }));
    // Do tarah ke bill ka ek hi prefix ho sakta hai — baaki line ka agla number bhi taaza.
    const g = await api.get("/settings/doc-numbers").catch(() => null);
    setRows((l) => (g?.success && Array.isArray(g.data) ? g.data : l.map((x) => (x.key === row.key ? { ...x, ...r.data } : x))));
  };
  const inp = { padding: "8px 10px", borderRadius: 7, border: `1px solid ${T.border}`, fontSize: 13, fontFamily: "inherit", color: T.text, background: "#fff", outline: "none", boxSizing: "border-box", width: "100%" };
  const lbl = { fontSize: 11.5, color: T.textLight, display: "block", marginBottom: 4 };

  return (
    <div>
      {rows.map((row, i) => {
        const d = draft[row.key] || {};
        const prefix = d.prefix !== undefined ? d.prefix : row.prefix;
        const dirty = prefix !== row.prefix || (d.next !== undefined && String(d.next).trim() !== "");
        const m = msg[row.key];
        return (
          <div key={row.key} data-doc-no={row.key} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", padding: "14px 0", borderTop: i ? `1px solid ${T.borderLight}` : "none" }}>
            <div style={{ flex: "1 1 220px", minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{row.label}</div>
              <div style={{ fontSize: 12, color: T.textLight, marginTop: 2, lineHeight: 1.5 }}>{row.hint}</div>
              <div style={{ fontSize: 12.5, color: T.textMid, marginTop: 5 }}>{t("settings.dn_next_is")} <b style={{ color: T.text }}>{sampleNo(row, prefix, d.next)}</b></div>
            </div>
            <label style={{ width: 110 }}><span style={lbl}>{t("settings.dn_prefix")}</span>
              <input value={prefix} maxLength={row.max} onChange={(e) => set(row.key, { prefix: cleanPrefix(e.target.value, row.max) })} placeholder={row.def} style={inp} /></label>
            <label style={{ width: 110 }}><span style={lbl}>{t("settings.dn_next")}</span>
              <input type="number" min={1} step={1} inputMode="numeric" value={d.next === undefined ? "" : d.next} onChange={(e) => set(row.key, { next: e.target.value })}
                placeholder={prefix === row.prefix ? String(row.next) : ""} style={inp} /></label>
            <button onClick={() => save(row)} disabled={!dirty || !prefix || busy === row.key}
              style={{ padding: "8px 16px", borderRadius: 7, border: "none", fontSize: 13, fontWeight: 600, fontFamily: "inherit",
                background: dirty && prefix ? "#4B45C4" : "#E5E7EB", color: dirty && prefix ? "#fff" : "#9CA3AF", cursor: dirty && prefix ? "pointer" : "not-allowed" }}>
              {busy === row.key ? t("common.saving") : t("common.save")}
            </button>
            {m && <div role="status" style={{ flexBasis: "100%", fontSize: 12.5, color: m.bad ? "#B91C1C" : "#059669" }}>{m.text}</div>}
          </div>
        );
      })}
    </div>
  );
}

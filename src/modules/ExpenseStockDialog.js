// Store se "Hatao" — jab item ka poora stock Petty Cash / site kharche se bana ho
// (15 Dec 2026: "SALARY" material ban kar store me chadh gaya tha, hatta nahi tha).
// Server DELETE /warehouse/materials/:id → code EXPENSE_STOCK + entries; yahan list
// dikha kar POST …/remove-expense-stock. Paisa nahi badalta (utils/expenseStock.js).
import { useEffect, useState } from "react";
import api from "../config/api";
import { t } from "../i18n";
import PickSelect from "../components/PickSelect";

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const dmy = (d) => String(d || "").split("-").reverse().join("-");

export default function ExpenseStockDialog({ T, material, info, onClose, onDone }) {
  const [heads, setHeads] = useState([]);
  const [headId, setHeadId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const entries = info.entries || [];
  useEffect(() => {
    let alive = true;
    api.get("/library/expense-heads").catch(() => null).then((r) => {
      if (alive && r && r.success) setHeads((r.data || []).filter((h) => Number(h.is_active) !== 0));
    });
    return () => { alive = false; };
  }, []);
  const go = async () => {
    if (busy) return;
    setBusy(true); setErr("");
    const r = await api.post(`/warehouse/materials/${material.id}/remove-expense-stock`, headId ? { expense_head_id: Number(headId) } : {}).catch(() => null);
    setBusy(false);
    if (r && r.success) onDone(r.message);
    else setErr((r && r.message) || t("warehouse.es_fail"));
  };
  const btn = (bg, c, b) => ({ padding: "8px 16px", borderRadius: 7, border: b ? `1px solid ${b}` : "none", background: bg, color: c, fontSize: 12.5, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, fontFamily: "inherit" });
  return (
    <>
      <div onClick={() => !busy && onClose()} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1500 }}/>
      <div role="dialog" aria-label={t("warehouse.es_title", { name: material.name })} data-testid="expense-stock"
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "min(500px,94vw)", maxHeight: "90vh", overflowY: "auto", background: T.surface, borderRadius: 12, zIndex: 1501, boxShadow: "0 20px 50px rgba(0,0,0,0.25)", fontFamily: "'Segoe UI',system-ui,sans-serif" }}>
        <div style={{ padding: "14px 18px", borderBottom: `1px solid ${T.b1}`, fontSize: 14.5, fontWeight: 700, color: T.t1 }}>{t("warehouse.es_title", { name: material.name })}</div>
        <div style={{ padding: "12px 18px 16px" }}>
          <div style={{ fontSize: 12.5, color: T.t2, lineHeight: 1.55 }}>{t("warehouse.es_what", { qty: info.qty, unit: material.unit || "", n: entries.length, amount: inr(info.amount) })}</div>
          <div style={{ border: `1px solid ${T.b1}`, borderRadius: 8, margin: "10px 0", maxHeight: 210, overflowY: "auto" }}>
            {entries.map((e, i) => (
              <div key={e.txn_id + "_" + i} style={{ display: "flex", gap: 10, alignItems: "center", padding: "7px 11px", borderTop: i ? `1px solid ${T.b1}` : "none", fontSize: 12 }}>
                <span style={{ color: T.t3, width: 76, flexShrink: 0 }}>{dmy(e.date)}</span>
                <span style={{ flex: 1, minWidth: 0, color: T.t1, fontWeight: 600 }}>{e.party || "—"}</span>
                <span style={{ fontWeight: 700, color: T.t1, fontVariantNumeric: "tabular-nums" }}>{inr(e.amount)}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 4 }}>{t("warehouse.es_head")}</div>
          <PickSelect value={headId} onChange={(e) => setHeadId(String(e.target.value || ""))}
            style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 7, border: `1.5px solid ${T.b1}`, fontSize: 12.5, fontFamily: "inherit" }}>
            <option value="">{t("warehouse.es_head_none")}</option>
            {heads.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </PickSelect>
          <div style={{ fontSize: 11.5, color: "#166534", background: "#F0FDF4", borderRadius: 7, padding: "7px 10px", marginTop: 10, lineHeight: 1.5 }}>{t("warehouse.es_money_same")}</div>
          {err && <div role="alert" style={{ fontSize: 11.5, color: T.red, background: T.redL, borderRadius: 7, padding: "7px 10px", marginTop: 8, lineHeight: 1.45 }}>{err}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
            <button type="button" onClick={onClose} disabled={busy} style={btn("white", T.t2, T.b2)}>{t("common.cancel")}</button>
            <button type="button" onClick={go} disabled={busy} style={btn(T.red, "white")}>{busy ? t("common.saving") : t("warehouse.es_do")}</button>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Reports → Cash limit (4 Dec 2026) ────────────────────────────────────
// Ek party ko ek din me ₹10,000 (transporter ₹35,000) se zyada cash — wo expense income
// tax me nahi maana jaata. Sirf list: kis party ko, kis din, kaunsi entry se. Tab tabhi
// jab Settings → Paisa aur Wallet me switch chalu ho. Server: GET /tax-watch/cash?month

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import api from "../../config/api";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { can } from "../../utils/perms";

const inr = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const dmy = (d) => { const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); };

const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px" };
const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: 0.4, padding: "8px 10px", textAlign: "left", whiteSpace: "nowrap", background: T.surfaceB };
const td = { fontSize: 12.5, color: T.t2, padding: "8px 10px", borderTop: `1px solid ${T.b1}`, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const right = { textAlign: "right" };
const from = (e) => (e.staff_name ? t("cashr.from_wallet", { name: e.staff_name }) : e.account_name || "—");

export default function CashLimitReport({ startMonth }) {
  const [month, setMonth] = useState(startMonth && startMonth <= thisMonth() ? startMonth : thisMonth());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);
  const canExport = can("Reports", "export") && can("Finance", "export");
  const monthRef = useRef(month);
  monthRef.current = month;

  const load = useCallback(async () => {
    setLoading(true); setData(null); setErr(""); setOpen(null);
    const r = await api.get(`/tax-watch/cash?month=${month}`).catch((e) => ({ message: e.message }));
    if (monthRef.current !== month) return;
    setLoading(false);
    if (r && r.success) setData(r.data); else setErr((r && r.message) || t("cashr.load_fail"));
  }, [month]);
  useEffect(() => { load(); }, [load]);

  const days = (data && data.days) || [];
  const exportXlsx = async () => {
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("common.date"), t("cashr.c_party"), t("cashr.c_total"), t("cashr.c_limit"), t("cashr.c_entry_amt"), t("cashr.c_from"), t("cashr.c_project"), t("cashr.c_note"), t("cashr.c_by")],
        ...days.flatMap((d) => d.entries.map((e) => [d.date, d.name, d.total, d.limit, e.amount, from(e), e.project_name || "", e.note || e.description || "", e.by_name || ""])),
      ]), month);
      XLSX.writeFile(wb, `cash-limit_${month}.xlsx`);
    } catch (e) { setErr(e.message || t("cashr.load_fail")); }
  };
  const stat = (label, val, sub, color) => (
    <div style={card}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: color || T.t1, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{val}</div>
      <div style={{ fontSize: 11, color: T.t4 }}>{sub}</div>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 14 }}>
      <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: T.t3 }}>
          {t("tdsr.month")}
          <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)}
            style={{ height: 30, padding: "0 8px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, fontFamily: "inherit", color: T.t1, background: T.surface }} />
        </label>
        <div style={{ flex: 1 }} />
        {canExport && <button type="button" onClick={exportXlsx} disabled={!days.length}
          style={{ padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, border: `1px solid ${T.grnM}`, background: T.grnL, color: T.grn, cursor: days.length ? "pointer" : "default", fontFamily: "inherit" }}>{t("common.excel")}</button>}
      </div>

      {err && <div style={{ ...card, color: T.red, background: T.redL, fontSize: 12.5 }}>{err}</div>}
      {loading && <div style={{ ...card, textAlign: "center", color: T.t4, fontSize: 12.5 }}>{t("common.loading")}</div>}

      {!loading && data && (<>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 }}>
          {stat(t("cashr.st_total"), inr(data.total), t("cashr.st_total_sub"), data.total ? T.red : undefined)}
          {stat(t("cashr.st_times"), days.length, t("cashr.st_times_sub"))}
          {stat(t("cashr.st_party"), data.parties, t("cashr.st_party_sub"))}
        </div>
        <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
          {!days.length ? <div style={{ padding: "22px 14px", fontSize: 12.5, color: T.t4, textAlign: "center" }}>{t("cashr.empty")}</div> : (
            <table className="gbf" style={{ width: "100%", borderCollapse: "collapse", minWidth: 620 }}>
              <thead><tr><th style={th}>{t("common.date")}</th><th style={th}>{t("cashr.c_party")}</th><th style={{ ...th, ...right }}>{t("cashr.c_total")}</th><th style={{ ...th, ...right }}>{t("cashr.c_limit")}</th><th style={{ ...th, ...right }}>{t("cashr.c_entries")}</th></tr></thead>
              <tbody>{days.map((d) => {
                const k = d.party_id + "|" + d.date, on = open === k;
                return (
                  <Fragment key={k}>
                    <tr onClick={() => setOpen(on ? null : k)} style={{ cursor: "pointer", background: on ? T.surfaceB : T.surface }}>
                      <td style={td}>{dmy(d.date)}</td>
                      <td style={{ ...td, whiteSpace: "normal" }}><button type="button" aria-expanded={on} style={{ border: "none", background: "none", padding: 0, textAlign: "left", fontSize: 12.5, fontWeight: 600, color: T.t1, cursor: "pointer", fontFamily: "inherit" }}>{on ? "▾" : "▸"} {d.name}</button></td>
                      <td style={{ ...td, ...right, fontWeight: 700, color: T.red }}>{inr(d.total)}</td>
                      <td style={{ ...td, ...right }}>{inr(d.limit)}</td>
                      <td style={{ ...td, ...right }}>{d.entries.length}</td>
                    </tr>
                    {on && d.entries.map((e) => (
                      <tr key={e.id} style={{ background: T.surfaceB }}>
                        <td style={{ ...td, fontSize: 12 }} />
                        <td style={{ ...td, fontSize: 12, whiteSpace: "normal" }}>{[from(e), e.project_name, e.note || e.description, e.by_name && t("cashr.by", { name: e.by_name })].filter(Boolean).join(" · ")}</td>
                        <td style={{ ...td, fontSize: 12, ...right }}>{inr(e.amount)}</td>
                        <td style={td} /><td style={td} />
                      </tr>
                    ))}
                  </Fragment>
                );
              })}</tbody>
            </table>
          )}
        </div>
        <div style={{ ...card, fontSize: 11.5, color: T.t3, lineHeight: 1.6 }}>
          <div>{t("cashr.note_rule", { limit: inr(data.limit), tr: inr(data.transport_limit) })}</div>
          <div>{t("cashr.note_count")}</div>
        </div>
      </>)}
    </div>
  );
}

// ── Reports → TDS (thekedar, 4 Dec 2026) ─────────────────────────────────
// Mahine me kis thekedar ka kitna TDS kaatna hai, jama karne ki tareekh, "jama ho gaya"
// ka nishaan, aur poore saal ka haal — CA ko Excel. Sirf batata hai: khaata, bill aur
// payment nahi badalte. Tab tabhi jab Settings → Paisa aur Wallet me switch chalu ho.
// Server: GET /tax-watch/tds?month · /tds/party/:id?fy · PUT /tds/pan/:id · PUT, DELETE /tds/deposit
// 8 Dec 2026: "Thekedar ka TDS kaato" (tds_cut) chalu ho to upar asli kate TDS ke sub-tab — TdsCutPanels.js

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import api from "../../config/api";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { can, canAny } from "../../utils/perms";
import { TdsBakaya, TdsRegister, TdsChallans, TdsQuarter, JamaModal, fyNow, fyOfMonth } from "./TdsCutPanels";

const inr = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const pad = (n) => String(n).padStart(2, "0");
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dmy = (d) => { const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); };
const my = (p) => { const [y, m] = String(p).split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" }); };

const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px" };
const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: 0.4, padding: "8px 10px", textAlign: "left", whiteSpace: "nowrap", background: T.surfaceB };
const td = { fontSize: 12.5, color: T.t2, padding: "8px 10px", borderTop: `1px solid ${T.b1}`, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const right = { textAlign: "right" };
const btn = (on) => ({ padding: "6px 12px", borderRadius: 6, border: `1px solid ${on ? T.ind : T.b2}`, background: on ? T.ind : T.surface, color: on ? "white" : T.t2, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" });
const field = { height: 30, padding: "0 8px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, fontFamily: "inherit", color: T.t1, background: T.surface, boxSizing: "border-box" };

const typeText = (r) => r.ra_no ? t("tdsr.ty_ra", { no: r.ra_no }) : r.type === "subcon_expense" ? t("tdsr.ty_bill") : r.type === "site_expense" ? t("tdsr.ty_site") : r.type === "settle_out" ? t("tdsr.ty_settle") : t("tdsr.ty_pay");
const stateText = (s) => s === "over" ? t("tdsr.s_over") : s === "single" ? t("tdsr.s_single") : s === "near" ? t("tdsr.s_near") : t("tdsr.s_under");
const stateColor = (s) => (s === "over" || s === "single" ? T.red : s === "near" ? T.amb : T.t3);

// PAN yahin likho — bina PAN ke 20%, likhte hi 1% ya 2%
function PanCell({ row, canEdit, onSaved }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    setBusy(true); setErr("");
    const r = await api.put(`/tax-watch/tds/pan/${row.party_id}`, { pan: v }).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) { setEdit(false); onSaved(); } else setErr((r && r.message) || t("tdsr.save_fail"));
  };
  if (edit) {
    return (
      <div style={{ whiteSpace: "normal", minWidth: 190 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", gap: 6 }}>
          <input autoFocus value={v} maxLength={10} placeholder="ABCDE1234F" aria-label={t("tdsr.pan_of", { name: row.name })} onChange={(e) => setV(e.target.value.toUpperCase())}
            onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEdit(false); }}
            style={{ ...field, width: 118, fontFamily: "monospace" }} />
          <button type="button" onClick={save} disabled={busy || !v} style={{ ...btn(true), opacity: busy || !v ? 0.6 : 1 }}>{t("common.save")}</button>
        </div>
        {err && <div style={{ fontSize: 11, color: T.red, marginTop: 3 }}>{err}</div>}
      </div>
    );
  }
  return (
    <div>
      {row.pan ? <span style={{ fontFamily: "monospace", color: T.t2 }}>{row.pan}</span> : <span style={{ color: T.red, fontWeight: 600 }}>{row.bad_pan ? t("tdsr.pan_bad") : t("tdsr.pan_none")}</span>}
      {canEdit && !row.from_gstin && (
        <button type="button" onClick={(e) => { e.stopPropagation(); setV(row.pan || ""); setErr(""); setEdit(true); }}
          style={{ border: "none", background: "none", color: T.ind, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", marginLeft: 6, padding: 0 }}>
          {row.pan ? t("tdsr.pan_change") : t("tdsr.pan_add")}
        </button>
      )}
      {row.from_gstin && <span style={{ fontSize: 11, color: T.t4, marginLeft: 6 }}>{t("tdsr.pan_gstin")}</span>}
    </div>
  );
}

// Jama karne ki tareekh + nishaan (khaate me entry nahi)
function DepositBox({ data, tds, canEdit, onSaved }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const dep = data.deposit, late = !dep && tds > 0 && data.today > data.due;
  const short = dep ? Math.round(tds - dep.amount) : 0;
  const start = () => { setF({ paid_on: dep ? dep.paid_on : todayISO(), amount: String(dep ? dep.amount : tds), challan_no: (dep && dep.challan_no) || "" }); setErr(""); setOpen(true); };
  const send = async (del) => {
    if (busy) return;
    setBusy(true); setErr("");
    const r = await (del ? api.del(`/tax-watch/tds/deposit/${data.month}`) : api.put("/tax-watch/tds/deposit", { month: data.month, ...f, amount: Number(f.amount) })).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) { setOpen(false); onSaved(); } else setErr((r && r.message) || t("tdsr.save_fail"));
  };
  return (
    <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: late ? T.redL : dep && short <= 0 ? T.grnL : T.surface }}>
      <div style={{ flex: "1 1 260px", fontSize: 12.5, color: T.t2, lineHeight: 1.5 }}>
        {dep
          ? <><b style={{ color: T.grn }}>{t("tdsr.dep_done", { amt: inr(dep.amount), date: dmy(dep.paid_on) })}</b>{dep.challan_no ? ` · ${t("tdsr.challan")} ${dep.challan_no}` : ""}{dep.by_name ? ` · ${dep.by_name}` : ""}
            {short > 0 && <div style={{ color: T.red, fontWeight: 600 }}>{t("tdsr.dep_short", { amt: inr(short) })}</div>}</>
          : tds > 0
            ? <b style={{ color: late ? T.red : T.t1 }}>{t(late ? "tdsr.dep_late" : "tdsr.dep_by", { amt: inr(tds), date: dmy(data.due) })}</b>
            : t("tdsr.dep_none")}
      </div>
      {canEdit && !open && (tds > 0 || dep) && <button type="button" onClick={start} style={btn(!dep)}>{dep ? t("tdsr.dep_edit") : t("tdsr.dep_mark")}</button>}
      {open && (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <label style={{ fontSize: 11, color: T.t3 }}>{t("tdsr.paid_on")}<br /><input type="date" value={f.paid_on} max={todayISO()} onChange={(e) => setF({ ...f, paid_on: e.target.value })} style={field} /></label>
          <label style={{ fontSize: 11, color: T.t3 }}>{t("tdsr.amount")}<br /><input type="number" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} onWheel={(e) => e.currentTarget.blur()} style={{ ...field, width: 110 }} /></label>
          <label style={{ fontSize: 11, color: T.t3 }}>{t("tdsr.challan")}<br /><input value={f.challan_no} maxLength={60} onChange={(e) => setF({ ...f, challan_no: e.target.value })} style={{ ...field, width: 130 }} /></label>
          <button type="button" disabled={busy} onClick={() => send(false)} style={btn(true)}>{t("common.save")}</button>
          {dep && <button type="button" disabled={busy} onClick={() => send(true)} style={{ ...btn(false), color: T.red }}>{t("tdsr.dep_undo")}</button>}
          <button type="button" onClick={() => setOpen(false)} style={btn(false)}>{t("common.cancel")}</button>
          {err && <div style={{ flexBasis: "100%", fontSize: 12, color: T.red }}>{err}</div>}
        </div>
      )}
    </div>
  );
}

// Ek thekedar ki entry-wise ginti
function Entries({ partyId, fy }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    api.get(`/tax-watch/tds/party/${partyId}?fy=${fy}`).then((r) => { if (!alive) return; if (r?.success) setD(r.data); else setErr(r?.message || t("tdsr.load_fail")); }).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [partyId, fy]);
  if (err) return <div style={{ fontSize: 12, color: T.red }}>{err}</div>;
  if (!d) return <div style={{ fontSize: 12, color: T.t4 }}>{t("common.loading")}</div>;
  const s = { ...td, fontSize: 12, padding: "5px 10px" };
  return (
    <table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead><tr>{[[t("common.date")], [t("tdsr.c_entry")], [t("tdsr.c_amount"), 1], [t("tdsr.c_counted"), 1], [t("tdsr.c_due"), 1]].map(([l, r]) => <th key={l} style={{ ...th, background: "none", padding: "5px 10px", ...(r ? right : {}) }}>{l}</th>)}</tr></thead>
      <tbody>{d.rows.map((r) => (
        <tr key={r.id}>
          <td style={s}>{dmy(r.date)}</td>
          <td style={{ ...s, whiteSpace: "normal" }}>{typeText(r)}{r.project_name ? ` · ${r.project_name}` : ""}{r.note ? <span style={{ color: T.t4 }}> · {r.note}</span> : null}</td>
          <td style={{ ...s, ...right }}>{inr(r.amount)}</td>
          <td style={{ ...s, ...right, color: r.counted ? T.t2 : T.t4 }}>{inr(r.counted)}</td>
          <td style={{ ...s, ...right, fontWeight: r.due ? 700 : 400, color: r.due ? T.t1 : T.t4 }}>{inr(r.due)}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

// cut = Settings → "Thekedar ka TDS kaato" chalu: upar Bakaya / Register / Challan / Quarter
// (TdsCutPanels), ye andaza "Thekedar-wise" tab me. Tab jama ka haath ka nishaan (DepositBox)
// nahi — asli jama challan se hota hai.
const SUBS = [["bakaya", "tdsc.sub_bakaya"], ["register", "tdsc.sub_register"], ["party", "tdsc.sub_party"], ["challan", "tdsc.sub_challan"], ["quarter", "tdsc.sub_quarter"]];
export default function TdsReport({ startMonth, cut = false }) {
  const [sub, setSub] = useState("bakaya");
  const [fy, setFy] = useState(() => (startMonth ? fyOfMonth(startMonth) : fyNow()));
  const [jama, setJama] = useState(null);
  const [rk, setRk] = useState(0);
  if (!cut) return <TdsAdvisory startMonth={startMonth} />;
  const fyList = [0, 1, 2, 3].map((i) => fyNow() - i);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 14 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <div role="tablist" aria-label={t("tdsr.tab")} style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {SUBS.map(([id, k]) => (
            <button key={id} type="button" role="tab" aria-selected={sub === id} onClick={() => setSub(id)}
              style={{ padding: "6px 12px", borderRadius: 6, border: `1px solid ${sub === id ? T.ind : T.b1}`, background: sub === id ? T.indL : T.surface, color: sub === id ? T.ind : T.t3, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{t(k)}</button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        {sub !== "party" && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.t3 }}>{t("tdsc.fy")}
            <select value={fy} onChange={(e) => setFy(Number(e.target.value))} style={field}>
              {(fyList.includes(fy) ? fyList : [fy, ...fyList]).map((y) => <option key={y} value={y}>{`${y}-${pad((y + 1) % 100)}`}</option>)}
            </select>
          </label>
        )}
      </div>
      {sub === "bakaya" && <TdsBakaya fy={fy} reloadKey={rk} onJama={setJama} />}
      {sub === "register" && <TdsRegister fy={fy} reloadKey={rk} onChanged={() => setRk((x) => x + 1)} />}
      {sub === "party" && <TdsAdvisory startMonth={startMonth} hideDeposit />}
      {sub === "challan" && <TdsChallans fy={fy} reloadKey={rk} onChanged={() => setRk((x) => x + 1)} />}
      {sub === "quarter" && <TdsQuarter key={fy} fy={fy} />}
      {jama && <JamaModal month={jama} onClose={() => setJama(null)} onSaved={() => { setJama(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

function TdsAdvisory({ startMonth, hideDeposit = false }) {
  const [month, setMonth] = useState(startMonth && startMonth <= thisMonth() ? startMonth : thisMonth());
  const [view, setView] = useState("month");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);
  const canDep = can("Finance", "edit");
  const canPan = canAny(["Party", "Finance", "Library"], "edit");
  const canExport = can("Reports", "export") && can("Finance", "export");
  const monthRef = useRef(month);
  monthRef.current = month;

  const load = useCallback(async (quiet) => {
    if (!quiet) { setLoading(true); setData(null); }
    setErr("");
    const r = await api.get(`/tax-watch/tds?month=${month}`).catch((e) => ({ message: e.message }));
    if (monthRef.current !== month) return;
    setLoading(false);
    if (r && r.success) setData(r.data); else setErr((r && r.message) || t("tdsr.load_fail"));
  }, [month]);
  useEffect(() => { setOpen(null); load(false); }, [load]);

  const rows = (data && data.rows) || [], year = (data && data.year) || [], months = (data && data.months) || [];
  const sum = (a, k) => a.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const tds = sum(rows, "tds");

  const exportXlsx = async () => {
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("tdsr.c_party"), "PAN", t("tdsr.c_rate"), t("tdsr.c_base"), "TDS", t("tdsr.c_ra_cut"), t("tdsr.c_year")],
        ...rows.map((r) => [r.name, r.pan || "", r.rate, r.base, r.tds, r.cut, r.year]),
      ]), month);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("tdsr.c_party"), "PAN", t("tdsr.c_rate"), t("tdsr.c_year"), t("tdsr.c_base"), "TDS", t("tdsr.c_ra_cut"), t("tdsr.c_state")],
        ...year.map((r) => [r.name, r.pan || "", r.rate, r.liable, r.base, r.tds, r.cut, stateText(r.state)]),
      ]), data.fy_label);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [t("tdsr.month"), t("tdsr.c_base"), "TDS", t("tdsr.c_due_date"), t("tdsr.paid_on"), t("tdsr.amount"), t("tdsr.challan")],
        ...months.map((m) => [m.month, m.base, m.tds, m.due, m.deposit ? m.deposit.paid_on : "", m.deposit ? m.deposit.amount : "", (m.deposit && m.deposit.challan_no) || ""]),
      ]), t("tdsr.sheet_deposit"));
      XLSX.writeFile(wb, `tds_${month}.xlsx`);
    } catch (e) { setErr(e.message || t("tdsr.load_fail")); }
  };

  const stat = (label, val, sub, color) => (
    <div style={card}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: color || T.t1, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{val}</div>
      <div style={{ fontSize: 11, color: T.t4 }}>{sub}</div>
    </div>
  );
  // Thekedar ki row — mahina aur saal dono me; dabao to entry-wise ginti
  const line = (r, cells, span) => (
    <Fragment key={r.party_id}>
      <tr onClick={() => setOpen(open === r.party_id ? null : r.party_id)} style={{ cursor: "pointer", background: open === r.party_id ? T.surfaceB : T.surface }}>
        <td style={{ ...td, whiteSpace: "normal", minWidth: 150 }}>
          <button type="button" aria-expanded={open === r.party_id} style={{ border: "none", background: "none", padding: 0, textAlign: "left", fontSize: 12.5, fontWeight: 600, color: T.t1, cursor: "pointer", fontFamily: "inherit" }}>{open === r.party_id ? "▾" : "▸"} {r.name}</button>
        </td>
        <td style={td}><PanCell row={r} canEdit={canPan} onSaved={() => load(true)} /></td>
        <td style={{ ...td, ...right, color: r.pan ? T.t2 : T.red }}>{r.rate}%</td>
        {cells}
      </tr>
      {open === r.party_id && <tr><td colSpan={span} style={{ ...td, background: T.surfaceB, whiteSpace: "normal" }}><Entries partyId={r.party_id} fy={data.fy} /></td></tr>}
    </Fragment>
  );
  const heads = (list) => <thead><tr>{list.map(([l, r]) => <th key={l} style={{ ...th, ...(r ? right : {}) }}>{l}</th>)}</tr></thead>;
  const none = (text) => <div style={{ padding: "22px 14px", fontSize: 12.5, color: T.t4, textAlign: "center" }}>{text}</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 14 }}>
      <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: T.t3 }}>
          {t("tdsr.month")}
          <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} style={field} />
        </label>
        <div role="radiogroup" aria-label={t("tdsr.view")} style={{ display: "flex", gap: 6 }}>
          {[["month", my(month)], ["year", t("tdsr.v_year", { fy: data ? data.fy_label : "" })]].map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => { setView(v); setOpen(null); }}
              style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${view === v ? T.ind : T.b1}`, background: view === v ? T.indL : T.surface, color: view === v ? T.ind : T.t3, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{l}</button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        {canExport && <button type="button" onClick={exportXlsx} disabled={!year.length}
          style={{ padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, border: `1px solid ${T.grnM}`, background: T.grnL, color: T.grn, cursor: year.length ? "pointer" : "default", fontFamily: "inherit" }}>{t("common.excel")}</button>}
      </div>

      {err && <div style={{ ...card, color: T.red, background: T.redL, fontSize: 12.5 }}>{err}</div>}
      {loading && <div style={{ ...card, textAlign: "center", color: T.t4, fontSize: 12.5 }}>{t("common.loading")}</div>}

      {!loading && data && (<>
        {data.no_pan > 0 && <div style={{ ...card, background: T.ambL, borderColor: T.ambM, color: T.amb, fontSize: 12.5, fontWeight: 600 }}>{t("tdsr.no_pan", { n: data.no_pan })}</div>}
        {view === "month" ? (<>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 }}>
            {stat(t("tdsr.st_tds"), inr(tds), t("tdsr.n_party", { n: rows.filter((r) => r.tds > 0).length }))}
            {stat(t("tdsr.c_base"), inr(sum(rows, "base")), my(month))}
            {stat(t("tdsr.c_ra_cut"), inr(sum(rows, "cut")), t("tdsr.ra_cut_sub"))}
            {stat(t("tdsr.st_year", { fy: data.fy_label }), inr(sum(year, "tds")), t("tdsr.st_year_sub"))}
          </div>
          {!hideDeposit && <DepositBox key={month} data={data} tds={tds} canEdit={canDep} onSaved={() => load(true)} />}
          <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
            {!rows.length ? none(t("tdsr.empty_month")) : (
              <table className="gbf gbf-c1" style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
                {heads([[t("tdsr.c_party")], ["PAN"], [t("tdsr.c_rate"), 1], [t("tdsr.c_base"), 1], ["TDS", 1], [t("tdsr.c_ra_cut"), 1], [t("tdsr.c_year"), 1]])}
                <tbody>{rows.map((r) => line(r, <>
                  <td style={{ ...td, ...right }}>{inr(r.base)}</td>
                  <td style={{ ...td, ...right, fontWeight: 700, color: T.t1 }}>{inr(r.tds)}</td>
                  <td style={{ ...td, ...right }}>{r.cut ? inr(r.cut) : "—"}</td>
                  <td style={{ ...td, ...right }}>{inr(r.year)}</td>
                </>, 7))}</tbody>
              </table>
            )}
          </div>
        </>) : (<>
          <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
            <table className="gbf" style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
              {heads([[t("tdsr.month")], [t("tdsr.c_base"), 1], ["TDS", 1], [t("tdsr.c_due_date")], [t("tdsr.c_deposit")]])}
              <tbody>{months.map((m) => (
                <tr key={m.month}>
                  <td style={td}><button type="button" onClick={() => { setMonth(m.month); setView("month"); }} style={{ border: "none", background: "none", padding: 0, color: T.ind, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{my(m.month)}</button></td>
                  <td style={{ ...td, ...right }}>{inr(m.base)}</td>
                  <td style={{ ...td, ...right, fontWeight: 700 }}>{inr(m.tds)}</td>
                  <td style={td}>{m.tds > 0 ? dmy(m.due) : "—"}</td>
                  <td style={{ ...td, fontWeight: 600, color: m.deposit ? T.grn : m.tds > 0 && data.today > m.due ? T.red : T.t3 }}>
                    {m.deposit ? `${inr(m.deposit.amount)} · ${dmy(m.deposit.paid_on)}` : m.tds > 0 ? (data.today > m.due ? t("tdsr.late") : t("tdsr.pending")) : "—"}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
            {!year.length ? none(t("tdsr.empty_year")) : (
              <table className="gbf gbf-c1" style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
                {heads([[t("tdsr.c_party")], ["PAN"], [t("tdsr.c_rate"), 1], [t("tdsr.c_year"), 1], ["TDS", 1], [t("tdsr.c_ra_cut"), 1], [t("tdsr.c_state")]])}
                <tbody>{year.map((r) => line(r, <>
                  <td style={{ ...td, ...right, fontWeight: 600, color: T.t1 }}>{inr(r.liable)}</td>
                  <td style={{ ...td, ...right, fontWeight: 700 }}>{r.tds ? inr(r.tds) : "—"}</td>
                  <td style={{ ...td, ...right }}>{r.cut ? inr(r.cut) : "—"}</td>
                  <td style={{ ...td, fontWeight: 600, color: stateColor(r.state) }}>{stateText(r.state)}{r.state === "near" && <span style={{ fontWeight: 400, color: T.t4 }}> · {t("tdsr.left", { amt: inr(r.left) })}</span>}</td>
                </>, 7))}</tbody>
              </table>
            )}
          </div>
        </>)}
        <div style={{ ...card, fontSize: 11.5, color: T.t3, lineHeight: 1.6 }}>
          <div>{t("tdsr.note_rule")}</div>
          <div>{t("tdsr.note_count")}</div>
          <div>{t("tdsr.note_not")}</div>
        </div>
      </>)}
    </div>
  );
}

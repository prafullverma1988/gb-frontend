// ── Reports → TDS: asli kata TDS (8 Dec 2026, Prafull) ────────────────────
// Settings → "Thekedar ka TDS kaato" (tds_cut) chalu ho tab TdsReport ke upar ye
// sub-tab aate hain: Bakaya (mahine-wise kata / jama / baaki + "Jama karo"),
// Register (har kati rakam), Challan (darj challan, galat ho to hatao), Quarter
// (CA ke liye Form 140 ki rows + Excel). Thekedar-wise = purana andaza (TdsReport).
// "Jama karo": 1) challan slip — portal (e-Pay Tax → ITNS 281) par kya bharna hai,
// chhaap lo; 2) portal par pay karke yahan challan darj karo → bank se tds_deposit.
// Server: gb-backend routes/tax-watch.js — /tds/payable · /register · /challans · /parchi · /quarter

import { useCallback, useEffect, useState } from "react";
import api from "../../config/api";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { can } from "../../utils/perms";
import uploadManager from "../../utils/uploadManager";
import { fetchPdfBlob, saveBlobAs } from "../../components/PdfModal";
import TransactionDetailDrawer from "../../components/TransactionDetailDrawer";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const inr = (n) => "₹" + r2(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const pad = (n) => String(n).padStart(2, "0");
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dmy = (d) => { if (!d) return "—"; const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); };
const my = (p) => { const [y, m] = String(p).split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" }); };
// Vitt varsh (April se) — 2026 = 2026-27
export const fyOfMonth = (p) => { const [y, m] = String(p).split("-").map(Number); return m >= 4 ? y : y - 1; };
export const fyNow = () => fyOfMonth(todayISO().slice(0, 7));
const fyLabel = (fy) => `${fy}-${pad((fy + 1) % 100)}`;
const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px" };
const th = { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: 0.4, padding: "8px 10px", textAlign: "left", whiteSpace: "nowrap", background: T.surfaceB };
const td = { fontSize: 12.5, color: T.t2, padding: "8px 10px", borderTop: `1px solid ${T.b1}`, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const right = { textAlign: "right" };
const field = { height: 30, padding: "0 8px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, fontFamily: "inherit", color: T.t1, background: T.surface, boxSizing: "border-box" };
const btn = (on) => ({ padding: "6px 12px", borderRadius: 6, border: `1px solid ${on ? T.ind : T.b2}`, background: on ? T.ind : T.surface, color: on ? "white" : T.t2, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" });
const link = { border: "none", background: "none", padding: 0, color: T.ind, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
const L = { display: "block", fontSize: 11, fontWeight: 600, color: T.t3, marginBottom: 3 };

const heads = (list) => <thead><tr>{list.map(([l, r]) => <th key={l} style={{ ...th, ...(r ? right : {}) }}>{l}</th>)}</tr></thead>;
const none = (text) => <div style={{ padding: "22px 14px", fontSize: 12.5, color: T.t4, textAlign: "center" }}>{text}</div>;
const stat = (label, val, color, sub) => (
  <div style={card}>
    <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>{label}</div>
    <div style={{ fontSize: 20, fontWeight: 700, color: color || T.t1, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{val}</div>
    {sub && <div style={{ fontSize: 11, color: T.t4 }}>{sub}</div>}
  </div>
);
const kindText = (k) => (k === "payment" ? t("tdsc.k_payment") : k === "ra_bill" ? t("tdsc.k_ra") : t("tdsc.k_bill"));
const errOf = (r) => (r && r.message) || t("tdsr.load_fail");

// GET ka chhota hook — url badle to phir laao; reload() se chupchaap dobara
function useLoad(url) {
  const [s, setS] = useState({ data: null, err: "", loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setS((x) => ({ ...x, loading: true, err: "" }));
    api.get(url).then((r) => { if (alive) setS(r && r.success ? { data: r.data, err: "", loading: false } : { data: null, err: errOf(r), loading: false }); })
      .catch((e) => alive && setS({ data: null, err: e.message, loading: false }));
    return () => { alive = false; };
  }, [url, n]);
  return { ...s, reload: useCallback(() => setN((x) => x + 1), []) };
}

function Status({ loading, err }) {
  if (err) return <div style={{ ...card, color: T.red, background: T.redL, fontSize: 12.5 }}>{err}</div>;
  if (loading) return <div style={{ ...card, textAlign: "center", color: T.t4, fontSize: 12.5 }}>{t("common.loading")}</div>;
  return null;
}

// ── Bakaya: mahine-wise kata / jama / baaki ──────────────────────────────
export function TdsBakaya({ fy, onJama, reloadKey }) {
  const { data, err, loading } = useLoad(`/tax-watch/tds/payable?fy=${fy}&k=${reloadKey || 0}`);
  const canJama = can("Finance", "create");
  const months = (data && data.months) || [], tot = (data && data.totals) || {};
  return (<>
    <Status loading={loading && !data} err={err} />
    {data && (<>
      {!data.tan && <div style={{ ...card, background: T.ambL, borderColor: T.ambM, color: T.amb, fontSize: 12.5, fontWeight: 600 }}>{t("tdsc.tan_missing")}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10 }}>
        {stat(t("tdsc.r_deducted"), inr(tot.deducted), null, t("tdsc.n_entries", { n: tot.entries_count || 0 }))}
        {stat(t("tdsc.r_deposited"), inr(tot.deposited), T.grn)}
        {stat(t("tdsc.r_balance"), inr(tot.balance), tot.balance > 0 ? T.t1 : T.t3)}
        {stat(t("tdsc.r_overdue"), inr(tot.overdue), tot.overdue > 0 ? T.red : T.t3, t("tdsc.r_overdue_sub"))}
      </div>
      <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
        {!months.length ? none(t("tdsc.r_empty")) : (
          <table className="gbf gbf-c1" style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
            {heads([[t("tdsr.month")], [t("tdsc.c_entries"), 1], [t("tdsc.r_deducted"), 1], [t("tdsc.r_deposited"), 1], [t("tdsc.r_balance"), 1], [t("tdsr.c_due_date")], [""]])}
            <tbody>{months.map((m) => (
              <tr key={m.month} style={{ background: m.overdue ? T.redL : T.surface }}>
                <td style={{ ...td, fontWeight: 600, color: T.t1 }}>{my(m.month)}</td>
                <td style={{ ...td, ...right }}>{m.entries_count || "—"}</td>
                <td style={{ ...td, ...right }}>{m.deducted ? inr(m.deducted) : "—"}</td>
                <td style={{ ...td, ...right, color: m.deposited ? T.grn : T.t4 }}>{m.deposited ? inr(m.deposited) : "—"}</td>
                <td style={{ ...td, ...right, fontWeight: 700, color: m.balance > 0 ? T.t1 : T.t4 }}>{m.balance > 0 ? inr(m.balance) : "—"}</td>
                <td style={{ ...td, color: m.overdue ? T.red : T.t3, fontWeight: m.overdue ? 700 : 400 }}>
                  {m.deducted > 0 ? dmy(m.due_date) : "—"}{m.overdue ? ` · ${t("tdsr.late")}` : ""}
                </td>
                <td style={{ ...td, ...right }}>
                  {m.balance > 0
                    ? (canJama ? <button type="button" onClick={() => onJama(m.month)} style={btn(true)}>{t("tdsc.jama_btn")}</button> : <span style={{ color: T.t4 }}>{t("tdsr.pending")}</span>)
                    : m.deducted > 0 ? <span style={{ color: T.grn, fontWeight: 600 }}>{t("tdsc.r_all_done")}</span> : null}
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <div style={{ ...card, fontSize: 11.5, color: T.t3, lineHeight: 1.6 }}>
        <div>{t("tdsc.r_note_due")}</div>
        <div>{t("tdsc.r_note_how")}</div>
      </div>
    </>)}
  </>);
}

// Register / challan se entry kholo — wahi drawer jo Finance me
function useTxnDrawer(onChanged) {
  const [txn, setTxn] = useState(null);
  const open = async (id) => {
    const r = await api.get(`/finance/transactions?ids=${id}`).catch((e) => ({ message: e.message }));
    const row = r && r.success && Array.isArray(r.data) ? r.data[0] : null;
    if (row) setTxn(row);
    else if (window.toast && window.toast.error) window.toast.error((r && r.message) || t("tdsc.txn_not_found"));
  };
  const el = <TransactionDetailDrawer txn={txn} onClose={() => setTxn(null)} onChanged={() => { setTxn(null); if (onChanged) onChanged(); }} />;
  return [open, el];
}

// ── Register: har kati rakam ─────────────────────────────────────────────
export function TdsRegister({ fy, reloadKey, onChanged }) {
  const [month, setMonth] = useState("");
  const [party, setParty] = useState("");
  const [status, setStatus] = useState("");
  const [parties, setParties] = useState([]);
  const [k, setK] = useState(0);
  const qs = [month ? `month=${month}` : `fy=${fy}`, party && `party_id=${party}`, status && `status=${status}`, `k=${(reloadKey || 0) + k}`].filter(Boolean).join("&");
  const { data, err, loading } = useLoad(`/tax-watch/tds/register?${qs}`);
  const [openTxn, drawer] = useTxnDrawer(() => { setK((x) => x + 1); if (onChanged) onChanged(); });
  // Party ki list bina party-filter wale jawab se (filter lagne par list chhoti na ho)
  useEffect(() => {
    if (!data || party) return;
    setParties((old) => {
      const m = new Map(old.map((p) => [p.party_id, p]));
      for (const p of data.by_party || []) m.set(p.party_id, { party_id: p.party_id, name: p.name });
      return [...m.values()].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    });
  }, [data, party]);
  useEffect(() => { setMonth(""); }, [fy]);
  const rows = (data && data.rows) || [], tot = (data && data.totals) || {};
  return (<>
    <div style={{ ...card, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.t3 }}>{t("tdsr.month")}
        <input type="month" value={month} min={`${fy}-04`} max={`${fy + 1}-03`} onChange={(e) => setMonth(e.target.value)} style={field} />
      </label>
      {month && <button type="button" onClick={() => setMonth("")} style={link}>{t("tdsc.f_all_year", { fy: fyLabel(fy) })}</button>}
      <select aria-label={t("tdsr.c_party")} value={party} onChange={(e) => setParty(e.target.value)} style={{ ...field, maxWidth: 220 }}>
        <option value="">{t("tdsc.f_all_party")}</option>
        {parties.map((p) => <option key={p.party_id} value={p.party_id}>{p.name}</option>)}
      </select>
      <select aria-label={t("tdsc.c_status")} value={status} onChange={(e) => setStatus(e.target.value)} style={field}>
        <option value="">{t("tdsc.f_all_status")}</option>
        <option value="open">{t("tdsc.st_open")}</option>
        <option value="deposited">{t("tdsc.st_deposited")}</option>
      </select>
    </div>
    <Status loading={loading && !data} err={err} />
    {data && (<>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
        {stat(t("tdsc.c_entries"), String(tot.entries || 0))}
        {stat(t("tdsr.c_base"), inr(tot.base))}
        {stat("TDS", inr(tot.tds))}
        {stat(t("tdsc.r_deposited"), inr(tot.deposited), T.grn)}
        {stat(t("tdsc.st_open"), inr(tot.open), tot.open > 0 ? T.amb : T.t3)}
      </div>
      <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
        {!rows.length ? none(t("tdsc.reg_empty")) : (
          <table className="gbf" style={{ width: "100%", borderCollapse: "collapse", minWidth: 960 }}>
            {heads([[t("common.date")], [t("tdsr.c_party")], ["PAN"], [t("tdsc.c_kind")], [t("tdsc.c_ref")], [t("tdsr.c_base"), 1], [t("tdsr.c_rate"), 1], ["TDS", 1], [t("tdsc.c_status")]])}
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td style={td}>{dmy(r.date)}</td>
                <td style={{ ...td, whiteSpace: "normal", minWidth: 140, color: T.t1, fontWeight: 600 }}>{r.party_name || "—"}</td>
                <td style={td}>{r.pan ? <span style={{ fontFamily: "monospace" }}>{r.pan}</span> : <span style={{ color: T.red, fontWeight: 600 }}>{t("tdsr.pan_none")}</span>}</td>
                <td style={td}>{kindText(r.kind)}</td>
                <td style={td}>{r.source_txn_id
                  ? <button type="button" onClick={() => openTxn(r.source_txn_id)} style={link}>{r.source_ref || `TXN-${r.source_txn_id}`}</button>
                  : (r.source_ref || "—")}</td>
                <td style={{ ...td, ...right }}>{inr(r.base)}</td>
                <td style={{ ...td, ...right }}>{r.rate}%</td>
                <td style={{ ...td, ...right, fontWeight: 700, color: T.t1 }}>{inr(r.tds)}</td>
                <td style={{ ...td, fontWeight: 600, color: r.status === "deposited" ? T.grn : T.amb }}>
                  {r.status === "deposited" ? t("tdsc.st_deposited") : t("tdsc.st_open")}
                  {r.challan && <span style={{ fontWeight: 400, color: T.t4, fontFamily: "monospace" }}> · {r.challan.display || r.challan.cin}</span>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>)}
    {drawer}
  </>);
}

// ── Challan: darj challan, galat ho to hatao ─────────────────────────────
export function TdsChallans({ fy, reloadKey, onChanged }) {
  const [k, setK] = useState(0);
  const { data, err, loading } = useLoad(`/tax-watch/tds/challans?fy=${fy}&k=${(reloadKey || 0) + k}`);
  const [msg, setMsg] = useState("");
  const [openTxn, drawer] = useTxnDrawer(() => setK((x) => x + 1));
  const canDel = can("Finance", "delete");
  const list = (data && data.challans) || [];
  const del = async (c) => {
    const reason = await window.promptAsync({ message: t("tdsc.ch_del_prompt", { cin: c.display || c.cin, amt: inr(c.amount_total) }), multiline: true, okLabel: t("tdsc.ch_del"), cancelLabel: t("common.cancel") });
    if (reason == null) return;
    if (String(reason).trim().length < 3) { setMsg(t("transaction_detail.delete_reason_short")); return; }
    setMsg("");
    const r = await api.del(`/tax-watch/tds/challans/${c.id}`, { reason: String(reason).trim() }).catch((e) => ({ message: e.message }));
    if (r && r.success) {
      if (window.toast && window.toast.success) window.toast.success(t("tdsc.ch_deleted", { n: r.data ? r.data.entries_freed : 0 }));
      setK((x) => x + 1); if (onChanged) onChanged();
    } else setMsg(errOf(r));
  };
  return (<>
    <Status loading={loading && !data} err={err || msg} />
    {data && (
      <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
        {!list.length ? none(t("tdsc.ch_empty", { fy: data.fy_label })) : (
          <table className="gbf" style={{ width: "100%", borderCollapse: "collapse", minWidth: 980 }}>
            {heads([[t("tdsc.ch_date")], ["CIN"], [t("tdsr.month")], [t("tdsc.ch_tax"), 1], [t("tdsc.ch_interest"), 1], [t("tdsc.ch_fee"), 1], [t("tdsc.ch_total"), 1], [t("tdsc.ch_bank")], [""]])}
            <tbody>{list.map((c) => (
              <tr key={c.id}>
                <td style={td}>{dmy(c.deposit_date)}</td>
                <td style={{ ...td, fontFamily: "monospace" }}>{c.display || c.cin}
                  <div style={{ fontFamily: "inherit", fontSize: 10.5, color: T.t4 }}>BSR {c.bsr_code} · {t("tdsc.ch_serial")} {c.challan_serial}</div></td>
                <td style={{ ...td, whiteSpace: "normal" }}>{(c.months || []).map(my).join(", ") || "—"}
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{t("tdsc.n_entries", { n: c.entries_count })}</div></td>
                <td style={{ ...td, ...right }}>{inr(c.amount_tax)}</td>
                <td style={{ ...td, ...right }}>{c.amount_interest ? inr(c.amount_interest) : "—"}</td>
                <td style={{ ...td, ...right }}>{c.amount_fee ? inr(c.amount_fee) : "—"}</td>
                <td style={{ ...td, ...right, fontWeight: 700, color: T.t1 }}>{inr(c.amount_total)}</td>
                <td style={{ ...td, whiteSpace: "normal" }}>{c.account_name || "—"}
                  {c.txn_id && <div><button type="button" onClick={() => openTxn(c.txn_id)} style={{ ...link, fontSize: 11 }}>{`TXN-${c.txn_id}`}</button></div>}</td>
                <td style={{ ...td, ...right }}>
                  {c.receipt_url && <a href={c.receipt_url} target="_blank" rel="noopener noreferrer" style={{ ...link, textDecoration: "none", marginRight: 10 }}>{t("tdsc.ch_receipt")}</a>}
                  {canDel && <button type="button" onClick={() => del(c)} style={{ ...link, color: T.red }}>{t("tdsc.ch_del")}</button>}
                  {(c.note || c.by_name) && <div style={{ fontSize: 10.5, color: T.t4, whiteSpace: "normal", maxWidth: 220, marginLeft: "auto" }}>{[c.note, c.by_name].filter(Boolean).join(" · ")}</div>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    )}
    <div style={{ ...card, fontSize: 11.5, color: T.t3 }}>{t("tdsc.ch_note")}</div>
    {drawer}
  </>);
}

// ── Quarter: CA ke liye Form 140 (pehle 26Q) ki rows ─────────────────────
export function TdsQuarter({ fy }) {
  const qNow = () => { const m = Number(todayISO().slice(5, 7)); return m >= 4 ? Math.ceil((m - 3) / 3) : 4; };
  const [q, setQ] = useState(fy === fyNow() ? qNow() : 1);
  const { data, err, loading } = useLoad(`/tax-watch/tds/quarter?fy=${fy}&q=${q}`);
  const [xErr, setXErr] = useState("");
  const [busy, setBusy] = useState(false);
  const canExport = can("Reports", "export") && can("Finance", "export");
  const rows = (data && data.rows) || [];
  const excel = async () => {
    if (busy) return;
    setBusy(true); setXErr("");
    try { saveBlobAs(await fetchPdfBlob(`/tax-watch/tds/quarter?fy=${fy}&q=${q}&format=xlsx`), `tds-${fyLabel(fy)}-Q${q}.xlsx`); }
    catch (e) { setXErr(e.message || t("tdsr.load_fail")); }
    setBusy(false);
  };
  return (<>
    <div style={{ ...card, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <div role="radiogroup" aria-label={t("tdsc.q_label")} style={{ display: "flex", gap: 6 }}>
        {[1, 2, 3, 4].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={q === n} onClick={() => setQ(n)}
            style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${q === n ? T.ind : T.b1}`, background: q === n ? T.indL : T.surface, color: q === n ? T.ind : T.t3, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            Q{n}</button>
        ))}
      </div>
      {data && <span style={{ fontSize: 12, color: T.t3 }}>{(data.months || []).map(my).join(" · ")}</span>}
      <div style={{ flex: 1 }} />
      {data && <span style={{ fontSize: 12, color: data.tan ? T.t3 : T.red, fontWeight: data.tan ? 400 : 600 }}>TAN {data.tan || t("tdsc.tan_none")}</span>}
      {canExport && <button type="button" onClick={excel} disabled={busy || !rows.length}
        style={{ padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, border: `1px solid ${T.grnM}`, background: T.grnL, color: T.grn, cursor: rows.length ? "pointer" : "default", fontFamily: "inherit", opacity: busy ? 0.6 : 1 }}>{t("tdsc.q_excel")}</button>}
    </div>
    <Status loading={loading && !data} err={err || xErr} />
    {data && (<>
      {data.not_deposited > 0 && <div style={{ ...card, background: T.ambL, borderColor: T.ambM, color: T.amb, fontSize: 12.5, fontWeight: 600 }}>{t("tdsc.q_not_dep", { n: data.not_deposited })}</div>}
      {(data.missing_pan || []).length > 0 && (
        <div style={{ ...card, background: T.redL, borderColor: T.redM, color: T.red, fontSize: 12.5 }}>
          <b>{t("tdsc.q_missing_pan", { n: data.missing_pan.length })}</b> {data.missing_pan.map((p) => p.name).join(", ")}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10 }}>
        {stat(t("tdsc.c_entries"), String(rows.length))}
        {stat(t("tdsc.q_paid"), inr(data.totals && data.totals.amount_paid))}
        {stat("TDS", inr(data.totals && data.totals.tds))}
      </div>
      <div className="gbf-box" style={{ ...card, padding: 0, overflow: "auto" }}>
        {!rows.length ? none(t("tdsc.q_empty")) : (
          <table className="gbf gbf-c1" style={{ width: "100%", borderCollapse: "collapse", minWidth: 980 }}>
            {heads([[t("tdsr.c_party")], ["PAN"], [t("tdsc.c_section")], [t("common.date")], [t("tdsc.q_paid"), 1], [t("tdsr.c_rate"), 1], ["TDS", 1], ["CIN"], [t("tdsc.c_ref")]])}
            <tbody>{rows.map((r) => (
              <tr key={r.entry_id}>
                <td style={{ ...td, whiteSpace: "normal", minWidth: 140, color: T.t1, fontWeight: 600 }}>{r.deductee_name || "—"}</td>
                <td style={td}>{r.pan ? <span style={{ fontFamily: "monospace" }}>{r.pan}</span> : <span style={{ color: T.red, fontWeight: 600 }}>{t("tdsr.pan_none")}</span>}</td>
                <td style={td}>{r.section}</td>
                <td style={td}>{dmy(r.payment_date)}</td>
                <td style={{ ...td, ...right }}>{inr(r.amount_paid)}</td>
                <td style={{ ...td, ...right }}>{r.rate}%</td>
                <td style={{ ...td, ...right, fontWeight: 700, color: T.t1 }}>{inr(r.tds)}</td>
                <td style={{ ...td, fontFamily: "monospace", color: r.challan_cin ? T.t2 : T.amb }}>{r.challan_cin || t("tdsc.st_open")}</td>
                <td style={td}>{r.source_ref || kindText(r.kind)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <div style={{ ...card, fontSize: 11.5, color: T.t3 }}>{t("tdsc.q_note")}</div>
    </>)}
  </>);
}

// ── Challan slip chhaapo — naya window + print (Save as PDF) ─────────────
function printSlip(p) {
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) { window.alert(t("transaction_detail.pdf_ke_liye_pop_up_allow")); return; }
  const co = p.company || {};
  const f = (l, v, red) => `<div class='f'><span>${esc(l)}</span><b${red ? " class='red'" : ""}>${esc(v)}</b></div>`;
  const amt = p.amount || {};
  const ann = (p.annexure || []).map((x) => `<tr class='p'><td>${esc(x.name)}</td><td>${x.pan ? esc(x.pan) : `<b class='red'>${esc(t("tdsr.pan_none"))}</b>`}</td><td class='r'>${esc(inr(x.base))}</td><td class='r'>${esc(inr(x.tds))}</td></tr>`
    + (x.entries || []).map((e) => `<tr class='e'><td>${esc(dmy(e.date))} · ${esc(kindText(e.kind))}${e.ref ? " · " + esc(e.ref) : ""}</td><td>${esc(e.rate)}%</td><td class='r'>${esc(inr(e.base))}</td><td class='r'>${esc(inr(e.tds))}</td></tr>`).join("")).join("");
  const css = "*{box-sizing:border-box}body{font-family:-apple-system,'Segoe UI',system-ui,sans-serif;color:#111827;margin:0;padding:28px}"
    + "h1{font-size:16px;margin:0 0 2px}.sub{font-size:11px;color:#6B7280;margin-bottom:14px}"
    + ".grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;margin-bottom:16px}"
    + ".f{border-bottom:1px solid #F3F4F6;padding-bottom:5px}.f span{display:block;font-size:9.5px;color:#9CA3AF;text-transform:uppercase;letter-spacing:.4px;font-weight:700}.f b{font-size:12.5px;font-weight:600}"
    + "h2{font-size:12px;margin:16px 0 6px;text-transform:uppercase;letter-spacing:.4px;color:#374151}"
    + "table{width:100%;border-collapse:collapse;font-size:11.5px}th{background:#F8F9FB;text-align:left;padding:6px 8px;border-bottom:2px solid #E5E7EB;font-size:9.5px;text-transform:uppercase;color:#374151}"
    + "td{padding:6px 8px;border-bottom:1px solid #F3F4F6}.r{text-align:right}tr.p td{font-weight:700}tr.e td{color:#6B7280;font-size:10.5px;padding-left:18px}"
    + ".tot td{font-weight:800;border-top:2px solid #E5E7EB;background:#F8F9FB}.red{color:#DC2626}ol{font-size:11.5px;padding-left:18px;line-height:1.6}"
    + ".foot{margin-top:20px;font-size:10px;color:#6B7280;border-top:1px solid #E5E7EB;padding-top:8px}@media print{body{padding:14px}@page{margin:14mm}}";
  const html = `<!DOCTYPE html><html><head><meta charset='utf-8'/><title>${esc(t("tdsc.slip_title"))} ${esc(p.month || "")}</title><style>${css}</style></head><body>`
    + `<h1>${esc(t("tdsc.slip_title"))} — ${esc(p.challan_form)}</h1>`
    + `<div class='sub'>${esc(co.legal_name || co.name || "")}${co.address ? " · " + esc(co.address) : ""}</div>`
    + "<div class='grid'>"
    + f("TAN", co.tan || t("tdsc.tan_none"), !co.tan) + f("PAN", co.pan || "—")
    + f(t("tdsc.slip_tax_year"), p.tax_year) + f(t("tdsc.slip_type"), p.payment_type)
    + f(t("tdsc.slip_minor"), p.minor_head) + f(t("tdsc.c_section"), p.section)
    + f(t("tdsc.slip_nature"), p.nature || "—") + f(t("tdsr.month"), p.month ? my(p.month) : "—")
    + f(t("tdsr.c_due_date"), dmy(p.due_date) + (p.overdue ? " · " + t("tdsr.late") : ""), p.overdue) + f(t("tdsc.c_entries"), String(p.entries_count || 0))
    + "</div>"
    + `<h2>${esc(t("tdsc.slip_amount"))}</h2><table><tbody>`
    + `<tr><td>${esc(t("tdsc.ch_tax"))}</td><td class='r'>${esc(inr(amt.tax))}</td></tr>`
    + `<tr><td>${esc(t("tdsc.ch_interest"))}</td><td class='r'>${esc(inr(amt.interest))}</td></tr>`
    + `<tr><td>${esc(t("tdsc.ch_fee"))}</td><td class='r'>${esc(inr(amt.fee))}</td></tr>`
    + `<tr class='tot'><td>${esc(t("tdsc.ch_total"))}</td><td class='r'>${esc(inr(amt.total))}</td></tr></tbody></table>`
    + (p.overdue ? `<div class='red' style='font-size:11px;margin-top:6px'>${esc(t("tdsc.j_late_hint"))}</div>` : "")
    + `<h2>${esc(t("tdsc.slip_annex"))}</h2><table><thead><tr><th>${esc(t("tdsr.c_party"))}</th><th>PAN / %</th><th class='r'>${esc(t("tdsr.c_base"))}</th><th class='r'>TDS</th></tr></thead><tbody>${ann}</tbody></table>`
    + `<h2>${esc(t("tdsc.slip_steps"))}</h2><ol>${(p.steps || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`
    + `<div class='foot'>${esc(t("tdsc.slip_foot"))}</div>`
    + "</body></html>";
  win.document.open(); win.document.write(html); win.document.close();
  setTimeout(() => { try { win.focus(); win.print(); } catch (_) { /* window band ho gaya */ } }, 300);
}

// ── "Jama karo": 1) slip 2) challan darj ─────────────────────────────────
const MOPS = [["online", "tdsc.mop_online"], ["neft", "NEFT / RTGS"], ["upi", "UPI"], ["cheque", "tdsc.mop_cheque"], ["bank_transfer", "tdsc.mop_bank"]];
export function JamaModal({ month, onClose, onSaved }) {
  const [step, setStep] = useState(1);
  const { data: p, err: pErr, loading } = useLoad(`/tax-watch/tds/parchi?month=${month}`);
  const [accs, setAccs] = useState(null);
  const [f, setF] = useState({ bsr_code: "", challan_serial: "", deposit_date: todayISO(), amount_tax: "", amount_interest: "", amount_fee: "", account_id: "", mop: "online", receipt_url: "", note: "" });
  const [up, setUp] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { if (p && p.amount) setF((x) => (x.amount_tax === "" ? { ...x, amount_tax: String(p.amount.tax) } : x)); }, [p]);
  useEffect(() => {
    if (step !== 2 || accs) return;
    api.get("/finance/accounts").then((r) => {
      const list = (r && r.success && Array.isArray(r.data) ? r.data : [])
        .filter((a) => Number(a.is_active) !== 0 && String(a.type || a.account_type || "").toLowerCase() !== "cash");
      setAccs(list);
      if (list.length === 1) set("account_id", String(list[0].id));
    }).catch(() => setAccs([]));
  }, [step, accs]);
  useEffect(() => { const k = (e) => { if (e.key === "Escape" && !busy) onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [busy, onClose]);

  const total = r2(Number(f.amount_tax) || 0) + r2(Number(f.amount_interest) || 0) + r2(Number(f.amount_fee) || 0);
  const check = () => !/^\d{7}$/.test(f.bsr_code.trim()) ? t("tdsc.e_bsr")
    : !/^\d{5}$/.test(f.challan_serial.trim()) ? t("tdsc.e_serial")
    : !f.deposit_date || f.deposit_date > todayISO() ? t("tdsc.e_date")
    : !(Number(f.amount_tax) > 0) ? t("tdsc.e_tax")
    : !f.account_id ? t("tdsc.e_account")
    : up ? t("tdsc.e_uploading") : "";
  const save = async (force) => {
    if (busy) return;
    const bad = check();
    if (bad) { setErr(bad); return; }
    setBusy(true); setErr("");
    const body = { bsr_code: f.bsr_code.trim(), challan_serial: f.challan_serial.trim(), deposit_date: f.deposit_date,
      amount_tax: r2(f.amount_tax), amount_interest: r2(f.amount_interest), amount_fee: r2(f.amount_fee), account_id: Number(f.account_id),
      entry_ids: p.entry_ids, mop: f.mop, ...(f.receipt_url ? { receipt_url: f.receipt_url } : {}), ...(f.note.trim() ? { note: f.note.trim() } : {}),
      ...(force ? { force_negative: true } : {}) };
    const r = await api.post("/tax-watch/tds/challans", body).catch((e) => ({ message: e.message }));
    setBusy(false);
    if (r && r.success) {
      if (window.toast && window.toast.success) window.toast.success(t("tdsc.j_saved", { cin: r.data ? r.data.display || r.data.cin : "", amt: inr(r.data ? r.data.amount_total : total) }));
      onSaved();
      return;
    }
    if (r && r.code === "INSUFFICIENT_BALANCE" && !force) {
      if (await window.confirmAsync(`${r.message}\n\n${t("tdsc.j_force_q")}`)) save(true);
      return;
    }
    if (r && r.code === "CHALLAN_TAX_MISMATCH" && r.open_tds != null) set("amount_tax", String(r.open_tds));
    setErr(errOf(r));
  };
  const upload = (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = "";
    if (!file) return;
    setUp(file.name);
    uploadManager.add({ file, folder: "gb_buildcon/tds", label: t("tdsc.j_receipt") + ": " + file.name,
      onDone: (u) => { set("receipt_url", u); setUp(""); }, onError: () => { setUp(""); setErr(t("tdsc.e_upload")); } });
  };
  const I = { ...field, width: "100%" };
  const amt = p && p.amount ? p.amount : {};

  return (
    <div role="dialog" aria-modal="true" aria-label={t("tdsc.j_title", { month: my(month) })}
      onClick={() => { if (!busy) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,.45)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "40px 12px", overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: "100%", maxWidth: 720, padding: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: `1px solid ${T.b1}` }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: T.t1 }}>{t("tdsc.j_title", { month: my(month) })}</div>
          <span style={{ fontSize: 11.5, color: T.t4 }}>{t("tdsc.j_step", { n: step })}</span>
          <div style={{ flex: 1 }} />
          <button type="button" aria-label={t("common.close")} onClick={onClose} disabled={busy} style={{ border: "none", background: "none", fontSize: 18, color: T.t3, cursor: "pointer" }}>×</button>
        </div>
        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          <Status loading={loading && !p} err={pErr} />
          {p && step === 1 && (<>
            {p.tan_missing && <div style={{ ...card, background: T.ambL, borderColor: T.ambM, color: T.amb, fontSize: 12.5, fontWeight: 600 }}>{t("tdsc.tan_missing")}</div>}
            {(p.pan_missing || []).length > 0 && <div style={{ ...card, background: T.redL, borderColor: T.redM, color: T.red, fontSize: 12.5 }}>
              <b>{t("tdsc.q_missing_pan", { n: p.pan_missing.length })}</b> {p.pan_missing.map((x) => x.name).join(", ")}</div>}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, fontSize: 12.5 }}>
              {[["TAN", (p.company && p.company.tan) || t("tdsc.tan_none")], [t("tdsc.slip_tax_year"), p.tax_year], [t("tdsc.slip_form"), `${p.challan_form} · (${p.minor_head})`],
                [t("tdsc.c_section"), p.section], [t("tdsr.c_due_date"), dmy(p.due_date) + (p.overdue ? ` · ${t("tdsr.late")}` : "")], [t("tdsc.c_entries"), String(p.entries_count)]].map(([l, v]) => (
                <div key={l}><div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>{l}</div><div style={{ fontWeight: 600, color: T.t1 }}>{v}</div></div>
              ))}
            </div>
            <div style={{ ...card, background: T.surfaceB, display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-end" }}>
              {[[t("tdsc.ch_tax"), amt.tax], [t("tdsc.ch_interest"), amt.interest], [t("tdsc.ch_fee"), amt.fee]].map(([l, v]) => (
                <div key={l}><div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4 }}>{l}</div><div style={{ fontSize: 13, fontWeight: 600 }}>{inr(v)}</div></div>))}
              <div style={{ marginLeft: "auto" }}><div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4 }}>{t("tdsc.ch_total")}</div><div style={{ fontSize: 18, fontWeight: 800, color: T.ind }}>{inr(amt.total)}</div></div>
            </div>
            {p.overdue && <div style={{ fontSize: 11.5, color: T.red }}>{t("tdsc.j_late_hint")}</div>}
            <div style={{ ...card, padding: 0, overflow: "auto", maxHeight: 240 }}>
              <table className="gbf" style={{ width: "100%", borderCollapse: "collapse" }}>
                {heads([[t("tdsr.c_party")], ["PAN"], [t("tdsr.c_base"), 1], ["TDS", 1]])}
                <tbody>{(p.annexure || []).map((x) => (
                  <tr key={x.party_id}>
                    <td style={{ ...td, whiteSpace: "normal" }}>{x.name}<div style={{ fontSize: 10.5, color: T.t4 }}>{t("tdsc.n_entries", { n: (x.entries || []).length })}</div></td>
                    <td style={td}>{x.pan ? <span style={{ fontFamily: "monospace" }}>{x.pan}</span> : <span style={{ color: T.red, fontWeight: 600 }}>{t("tdsr.pan_none")}</span>}</td>
                    <td style={{ ...td, ...right }}>{inr(x.base)}</td>
                    <td style={{ ...td, ...right, fontWeight: 700 }}>{inr(x.tds)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: T.t2, lineHeight: 1.6 }}>{(p.steps || []).map((s, i) => <li key={i}>{s}</li>)}</ol>
            <div style={{ fontSize: 11, color: T.t4 }}>{t("tdsc.slip_foot")}</div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button type="button" onClick={() => printSlip(p)} style={btn(false)}>{t("tdsc.j_print")}</button>
              <button type="button" onClick={() => setStep(2)} disabled={!p.entries_count} style={{ ...btn(true), opacity: p.entries_count ? 1 : 0.6 }}>{t("tdsc.j_next")}</button>
            </div>
          </>)}
          {p && step === 2 && (<>
            <div style={{ fontSize: 12, color: T.t3 }}>{t("tdsc.j_form_hint")}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
              <div><label style={L} htmlFor="tdsj-bsr">{t("tdsc.j_bsr")} *</label>
                <input id="tdsj-bsr" inputMode="numeric" maxLength={7} placeholder="0510001" value={f.bsr_code} onChange={(e) => set("bsr_code", e.target.value.replace(/\D/g, ""))} style={{ ...I, fontFamily: "monospace" }} /></div>
              <div><label style={L} htmlFor="tdsj-date">{t("tdsc.ch_date")} *</label>
                <input id="tdsj-date" type="date" max={todayISO()} value={f.deposit_date} onChange={(e) => set("deposit_date", e.target.value)} style={I} /></div>
              <div><label style={L} htmlFor="tdsj-serial">{t("tdsc.ch_serial")} *</label>
                <input id="tdsj-serial" inputMode="numeric" maxLength={5} placeholder="00012" value={f.challan_serial} onChange={(e) => set("challan_serial", e.target.value.replace(/\D/g, ""))} style={{ ...I, fontFamily: "monospace" }} /></div>
              <div><label style={L} htmlFor="tdsj-tax">{t("tdsc.ch_tax")} *</label>
                <input id="tdsj-tax" type="number" min="0" step="any" value={f.amount_tax} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => set("amount_tax", e.target.value)} style={I} /></div>
              <div><label style={L} htmlFor="tdsj-int">{t("tdsc.ch_interest")}</label>
                <input id="tdsj-int" type="number" min="0" step="any" value={f.amount_interest} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => set("amount_interest", e.target.value)} style={I} /></div>
              <div><label style={L} htmlFor="tdsj-fee">{t("tdsc.ch_fee")}</label>
                <input id="tdsj-fee" type="number" min="0" step="any" value={f.amount_fee} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => set("amount_fee", e.target.value)} style={I} /></div>
              <div><label style={L} htmlFor="tdsj-acc">{t("tdsc.j_account")} *</label>
                <select id="tdsj-acc" value={f.account_id} onChange={(e) => set("account_id", e.target.value)} style={I}>
                  <option value="">{accs ? t("tdsc.j_account_pick") : t("common.loading")}</option>
                  {(accs || []).map((a) => <option key={a.id} value={a.id}>{a.name}{a.live_balance != null ? ` · ${inr(a.live_balance)}` : ""}</option>)}
                </select></div>
              <div><label style={L} htmlFor="tdsj-mop">{t("tdsc.j_mop")}</label>
                <select id="tdsj-mop" value={f.mop} onChange={(e) => set("mop", e.target.value)} style={I}>
                  {MOPS.map(([v, k]) => <option key={v} value={v}>{k.startsWith("tdsc.") ? t(k) : k}</option>)}
                </select></div>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12 }}>
              <label style={{ ...btn(false), display: "inline-block" }}>{f.receipt_url ? t("tdsc.j_receipt_change") : t("tdsc.j_receipt")}
                <input type="file" accept="image/*,application/pdf" onChange={upload} style={{ display: "none" }} /></label>
              {up && <span style={{ color: T.t4 }}>{t("tdsc.j_uploading", { name: up })}</span>}
              {f.receipt_url && !up && <a href={f.receipt_url} target="_blank" rel="noopener noreferrer" style={{ color: T.grn, fontWeight: 600 }}>{t("tdsc.j_receipt_done")}</a>}
            </div>
            <div><label style={L} htmlFor="tdsj-note">{t("common.note")}</label>
              <input id="tdsj-note" maxLength={250} value={f.note} onChange={(e) => set("note", e.target.value)} style={I} /></div>
            <div style={{ ...card, background: T.surfaceB, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
              <span>{t("tdsc.j_open", { amt: inr(amt.tax) })}</span>
              <div style={{ flex: 1 }} />
              <span style={{ fontWeight: 800, color: T.ind, fontSize: 15 }}>{t("tdsc.j_total", { amt: inr(total) })}</span>
            </div>
            {err && <div style={{ fontSize: 12.5, color: T.red }}>{err}</div>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button type="button" onClick={() => { setErr(""); setStep(1); }} disabled={busy} style={btn(false)}>{t("common.back")}</button>
              <button type="button" onClick={() => save(false)} disabled={busy} style={{ ...btn(true), opacity: busy ? 0.6 : 1 }}>{busy ? t("common.saving") : t("tdsc.j_save")}</button>
            </div>
          </>)}
        </div>
      </div>
    </div>
  );
}

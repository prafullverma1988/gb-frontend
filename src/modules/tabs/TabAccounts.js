// ── Accounts tab — har khaate ka poora ledger, alag aur milakar ────────
//
// Cash Book saare khaate ek saath dikhata hai; ye tab wo cheez deta hai jo
// wahan nahi thi — KAUNSA khaata, kis din, kitne par khada tha. Do running
// balance saath chalte hain: chune hue khaate ka apna (`balance`) aur sab
// chune hue khaaton ka jod (`combined_balance`).
//
// Dono ek saath dikhane ki wajah asli hai: greenbox bhilai me PNB akela
// −₹9.6 L tak girta hai, par PNB + Cash on Hand milakar ek din bhi minus me
// nahi jaata. Paisa tha, bas galat khaane me likha gaya — bank se rokad
// nikaalne ki entry kabhi bani hi nahi. Ye do alag screen par dekhne se
// kabhi pakad me nahi aata, isliye khaate yahan checkbox se jodte hain.
//
// Balance kabhi chhanni se nahi badalta. Search/type/date filter sirf ye tay
// karte hain ki KAUNSI rows dikhein; `balance` aur `combined_balance` poore
// ledger par bante hain (backend me — GET /finance/accounts/ledger ka header
// comment dekho). Aadha-chhana running balance ek galat number hai jo sahi
// lagta hai, aur ye screen galat number pakadne ke liye hi bani hai.
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import PickSelect from "../../components/PickSelect";
import SearchSelect from "../../components/SearchSelect";
import api, { getUser } from "../../config/api";
import { T, fmtN } from "../shared/tokens";
import { Panel, PHead, Pill } from "../shared/ui";
import StatementImportWizard from "./StatementImportWizard";
import StmtBatchPanel from "./StmtBatchPanel";
import { t } from "../../i18n";
import { can } from "../../utils/perms";

const PAGE = 150;

const inr = (n, dec) => {
  const v = Number(n) || 0;
  const s = dec ? Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                : fmtN(Math.round(Math.abs(v)));
  return (v < 0 ? "−₹" : "₹") + s;
};
const shortInr = (n) => {
  const a = Math.abs(Number(n) || 0), s = n < 0 ? "−" : "";
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)}cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)}L`;
  if (a >= 1e3) return `${s}₹${Math.round(a / 1e3)}k`;
  return `${s}₹${a}`;
};
const dmy = (iso) => {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${y.slice(2)}`;
};
// Per-account line colour on the chart. Combined always uses T.blu, so these
// stay clear of blue — a stray blue line would read as the total.
const LINE_C = [T.amb, T.grn, T.pur, T.ind, T.red, T.slt];

// ── Mahine ka closing balance — jod, aur har khaate ki apni line ──────
function BalanceChart({ months, accounts, selected }) {
  if (!months || months.length < 2) {
    return <div style={{ padding: "36px 16px", textAlign: "center", fontSize: 12, color: T.t4 }}>
      {t("acctledger.chart_needs_more")}
    </div>;
  }
  const W = 900, H = 250, L = 76, R = 14, TP = 14, B = 30;
  const series = [{ key: "closing", c: T.blu, w: 2.2, dash: null, label: t("acctledger.combined") }];
  if (selected.length > 1) {
    selected.forEach((id, i) => {
      const a = accounts.find((x) => x.id === id);
      if (a) series.push({ key: id, c: LINE_C[i % LINE_C.length], w: 1.4, dash: "4 3", label: a.name });
    });
  }
  const valOf = (m, key) => (key === "closing" ? m.closing : (m.per_account ? m.per_account[key] : 0)) || 0;

  const vals = [0];
  months.forEach((m) => series.forEach((s) => vals.push(valOf(m, s.key))));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
  const x = (i) => L + (months.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (months.length - 1));
  const y = (v) => TP + (hi - v) / (hi - lo) * (H - TP - B);

  const mag = Math.max(Math.abs(hi), Math.abs(lo)) || 1;
  let step = Math.pow(10, Math.floor(Math.log10(mag)));
  if ((hi - lo) / step > 6) step *= 2;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  if (lo < 0 && hi > 0 && !ticks.includes(0)) ticks.push(0);

  const path = (key) => months.map((m, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(valOf(m, key)).toFixed(1)}`).join(" ");
  const zeroY = Math.max(TP, Math.min(H - B, y(0)));
  const area = `${path("closing")} L${x(months.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L${x(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;
  const every = Math.ceil(months.length / 9);

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, padding: "0 16px 8px", fontSize: 11, color: T.t3 }}>
        {series.map((s) => (
          <span key={String(s.key)} style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <i style={{ width: 14, height: 3, borderRadius: 2, background: s.c, display: "block", opacity: s.dash ? 0.75 : 1 }} />
            {s.label}
          </span>
        ))}
      </div>
      <div style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%", minWidth: 560, height: "auto" }}
             role="img" aria-label={t("acctledger.month_end_balance")}>
          <defs>
            <linearGradient id="acctArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={T.blu} stopOpacity=".18" />
              <stop offset="1" stopColor={T.blu} stopOpacity=".02" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? T.t4 : T.b1}
                    strokeWidth={1} strokeDasharray={v === 0 ? undefined : "2 4"} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fill={T.t4} fontSize={10.5}>{shortInr(v)}</text>
            </g>
          ))}
          <path d={area} fill="url(#acctArea)" />
          {series.map((s) => (
            <path key={String(s.key)} d={path(s.key)} fill="none" stroke={s.c} strokeWidth={s.w}
                  strokeDasharray={s.dash || undefined} strokeLinejoin="round" />
          ))}
          {months.map((m, i) => (i % every === 0 || i === months.length - 1) ? (
            <text key={m.month} x={x(i)} y={H - 8} textAnchor="middle" fill={T.t4} fontSize={10.5}>
              {m.month.slice(2).replace("-", "/")}
            </text>
          ) : null)}
          {months.map((m, i) => (
            <circle key={m.month} cx={x(i)} cy={y(m.closing)} r={2.5} fill={T.blu}>
              <title>{`${m.month} — ${inr(m.closing)} (${t("acctledger.came_in")} ${inr(m.in)}, ${t("acctledger.went_out")} ${inr(m.out)})`}</title>
            </circle>
          ))}
        </svg>
      </div>
    </div>
  );
}

// ── Khaate ki sehat — wo gadbad jo balance dekhkar pata nahi chalti ────
// Har finding ke saath uski transaction id list aati hai, isliye har line ek
// button hai: dabaao aur wahi rows neeche ledger me khul jaati hain. "16
// duplicate hain" padh kar unhe khud dhoondhna hi wo kaam tha jo kabhi nahi
// hota — number bata dena kaafi nahi, rows saamne aani chahiye.
// Insight type → uska title key (log me bhi yahi naam dikhta hai)
const H_TITLE = {
  one_sided: "acctledger.h_one_sided", negative: "acctledger.h_negative",
  unbacked: "acctledger.h_unbacked", duplicates: "acctledger.h_dups",
  zero_opening: "acctledger.h_zero_opening",
};
const whenOf = (d) => (d ? dmy(String(d).slice(0, 10)) : "");

// ── Ek insight ki review — accountant "sahi hai" bhejta hai, admin yahin
// approve / wapas karta hai. Approval drawer me JAAN-BOOJH KAR nahi (Prafull:
// "approve option khata book ke andar hi rahe"). Server par role + key dono
// dobara jaanche jaate hain — ye sirf dikhane ka faisla hai.
function ReviewBox({ finding, canReview, canDecide, onDone }) {
  const [mode, setMode] = useState(null);      // null | "submit" | "decide"
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const r = finding && finding.review;
  const status = r ? r.status : null;

  const send = async (path, body) => {
    setBusy(true); setErr("");
    try {
      const res = await api.post(path, body);
      if (!res || !res.success) throw new Error((res && res.message) || t("acctledger.rv_failed"));
      setMode(null); setNote("");
      onDone && onDone();
    } catch (e) {
      setErr(e.message || t("acctledger.rv_failed"));
    } finally { setBusy(false); }
  };

  const chip = (c, bg, txt) => (
    <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: bg, color: c, whiteSpace: "nowrap" }}>{txt}</span>
  );
  const btn = (kind) => ({
    fontSize: 11.5, fontWeight: 600, padding: "5px 11px", borderRadius: 6, cursor: busy ? "default" : "pointer", whiteSpace: "nowrap",
    border: kind === "primary" ? "none" : `1px solid ${kind === "danger" ? T.red : T.b2}`,
    background: kind === "primary" ? T.blu : kind === "danger" ? T.redL : T.surface,
    color: kind === "primary" ? "#fff" : kind === "danger" ? T.red : T.t2,
    opacity: busy ? 0.6 : 1,
  });
  const noteInput = (ph) => (
    <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2}
      placeholder={ph} aria-label={ph}
      style={{ width: "100%", boxSizing: "border-box", fontSize: 12, padding: "7px 9px", borderRadius: 6, border: `1px solid ${T.b1}`, fontFamily: "inherit", resize: "vertical", color: T.t1, background: T.surface }} />
  );

  if (!finding) return null;

  return (
    <div style={{ marginTop: 8 }}>
      {/* Pichhli review ki halat */}
      {status === "submitted" && (
        <div style={{ display: "flex", gap: 7, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5, color: T.t3 }}>
          {chip(T.amb, T.ambL, t("acctledger.rv_pending"))}
          <span><b style={{ color: T.t2 }}>{r.reviewed_by_name || "—"}</b> · {whenOf(r.reviewed_at)} — {r.review_note}</span>
        </div>
      )}
      {status === "rejected" && (
        <div style={{ display: "flex", gap: 7, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5, color: T.t3 }}>
          {chip(T.red, T.redL, t("acctledger.rv_sent_back"))}
          <span><b style={{ color: T.t2 }}>{r.decided_by_name || "—"}</b> · {whenOf(r.decided_at)} — {r.decision_note}</span>
        </div>
      )}

      {/* Accountant: sahi hai → bhejo (khuli ya wapas aayi hui par) */}
      {canReview && status !== "submitted" && mode !== "submit" && (
        <button onClick={() => { setMode("submit"); setNote(""); setErr(""); }} style={{ ...btn(), marginTop: status ? 7 : 0 }}>
          {t("acctledger.rv_mark_ok")}
        </button>
      )}
      {mode === "submit" && (
        <div style={{ marginTop: 7, display: "flex", flexDirection: "column", gap: 6 }}>
          {noteInput(t("acctledger.rv_note_ph"))}
          <div style={{ display: "flex", gap: 6 }}>
            <button disabled={busy || note.trim().length < 3} style={btn("primary")}
              onClick={() => send("/finance/accounts/health/reviews", { finding_key: finding.key, note: note.trim() })}>
              {busy ? "…" : t("acctledger.rv_send")}
            </button>
            <button disabled={busy} style={btn()} onClick={() => setMode(null)}>{t("acctledger.rv_cancel")}</button>
          </div>
        </div>
      )}

      {/* Admin: yahin approve / wapas bhejo */}
      {canDecide && status === "submitted" && mode !== "decide" && (
        <button onClick={() => { setMode("decide"); setNote(""); setErr(""); }} style={{ ...btn("primary"), marginTop: 7 }}>
          {t("acctledger.rv_decide")}
        </button>
      )}
      {mode === "decide" && (
        <div style={{ marginTop: 7, display: "flex", flexDirection: "column", gap: 6 }}>
          {noteInput(t("acctledger.rv_decision_ph"))}
          <div style={{ display: "flex", gap: 6 }}>
            <button disabled={busy} style={btn("primary")}
              onClick={() => send(`/finance/accounts/health/reviews/${r.id}/decide`, { decision: "approve", note: note.trim() || null })}>
              {t("acctledger.rv_approve")}
            </button>
            <button disabled={busy || !note.trim()} style={btn("danger")} title={!note.trim() ? t("acctledger.rv_reject_needs_note") : ""}
              onClick={() => send(`/finance/accounts/health/reviews/${r.id}/decide`, { decision: "reject", note: note.trim() })}>
              {t("acctledger.rv_reject")}
            </button>
            <button disabled={busy} style={btn()} onClick={() => setMode(null)}>{t("acctledger.rv_cancel")}</button>
          </div>
        </div>
      )}
      {err && <div style={{ marginTop: 5, fontSize: 11.5, color: T.red }}>{err}</div>}
    </div>
  );
}

// ── Review log — band hui insights bhi, hamesha ke liye ─────────────────
function HealthLog() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let dead = false;
    api.get("/finance/accounts/health/log?limit=200")
      .then((r) => { if (!dead) { if (r && r.success) setRows(r.data || []); else setErr((r && r.message) || t("acctledger.rv_failed")); } })
      .catch((e) => { if (!dead) setErr(e.message || t("acctledger.rv_failed")); });
    return () => { dead = true; };
  }, []);
  const ST = {
    submitted: [T.amb, T.ambL, t("acctledger.rv_pending")],
    approved: [T.grn, T.grnL, t("acctledger.rv_status_approved")],
    rejected: [T.red, T.redL, t("acctledger.rv_sent_back")],
  };
  if (err) return <div style={{ padding: "11px 16px", fontSize: 12, color: T.red }}>{err}</div>;
  if (!rows) return <div style={{ padding: "11px 16px", fontSize: 12, color: T.t4 }}>…</div>;
  if (!rows.length) return <div style={{ padding: "11px 16px", fontSize: 12, color: T.t4 }}>{t("acctledger.rv_log_empty")}</div>;
  return (
    <div style={{ borderTop: `1px solid ${T.b1}` }}>
      {rows.map((r) => {
        const st = ST[r.status] || [T.slt, T.sltL, r.status];
        const n = r.snapshot && Array.isArray(r.snapshot.ids) ? r.snapshot.ids.length : null;
        return (
          <div key={r.id} style={{ padding: "9px 16px", borderBottom: `1px solid ${T.b1}`, fontSize: 11.5, color: T.t3 }}>
            <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", marginBottom: 3 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: T.t1 }}>{t(H_TITLE[r.finding_type] || "acctledger.health_title")}</span>
              <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: st[1], color: st[0] }}>{st[2]}</span>
              {n != null && <span style={{ color: T.t4 }}>{t("acctledger.rv_n_entries", { n })}</span>}
              <span style={{ color: T.t4, marginLeft: "auto" }}>#{r.id}</span>
            </div>
            <div><b style={{ color: T.t2 }}>{r.reviewed_by_name || "—"}</b> · {whenOf(r.reviewed_at)} — {r.review_note}</div>
            {r.decided_at && (
              <div style={{ marginTop: 2 }}>
                <b style={{ color: T.t2 }}>{r.decided_by_name || "—"}</b> · {whenOf(r.decided_at)}{r.decision_note ? ` — ${r.decision_note}` : ""}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Insight se sudhaar (23 Nov 2026) ──────────────────────────────────
// Prafull: insight me jo entry galat hai use wahin theek karo, par badlaav
// approval ke baad hi lage — approval yahin Khaata Ledger me (drawer nahi).
// "Spend kisi khaate se nahi kata" ki har entry: paisa kahan se gaya —
// company khaata / staff wallet / udhaar tha. Admin bheje to usi waqt lagu.
// Server: POST /accounts/health/fixes, niyam utils/khaataFix.js

// Sudhaar jo admin ke approve ka intezaar kar rahe hain
function FixRequests({ reqs, canDecide, onDone }) {
  const [open, setOpen] = useState({});
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState("");
  if (!reqs.length) return null;
  const decide = async (r, decision) => {
    let note = "";
    if (decision === "reject") { note = (window.prompt(t("kf.reject_why")) || "").trim(); if (note.length < 3) return; }
    setBusy(r.id); setErr("");
    const x = await api.post(`/finance/accounts/health/fixes/${r.id}/decide`, { decision, note }).catch((e) => ({ success: false, message: e.message }));
    setBusy(null);
    if (!x || !x.success) { setErr((x && x.message) || t("kf.fail")); return; }
    onDone();
  };
  const ACT = { account: t("kf.a_account"), wallet: t("kf.a_wallet"), udhaar: t("kf.a_udhaar"), delete: t("kfd.a_delete"), edit: t("kfd.a_edit"), not_dup: t("kfd.a_not_dup") };
  // Badlo: kya badlega — tareekh / rakam / naya khaata
  const editTxt = (it) => (it.action !== "edit" || !it.changes ? "" : [it.changes.date ? dmy(it.changes.date) : "", it.changes.amount ? inr(it.changes.amount) : "", it.new_account || ""].filter(Boolean).join(" · "));
  return (
    <div style={{ padding: "10px 16px", borderBottom: `1px solid ${T.b1}`, background: T.ambL }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: T.amb, marginBottom: 6 }}>{t("kf.pending_title", { n: reqs.length })}</div>
      {err && <div style={{ fontSize: 12, color: T.red, marginBottom: 6 }}>{err}</div>}
      {reqs.map((r) => {
        // Kahan jaa raha hai — khaata / wallet / udhaar ke hisaab se jod
        const g = {};
        r.items.forEach((it) => { const k = it.action + ":" + (it.target || ""); (g[k] = g[k] || { label: (it.target ? it.target + " · " : "") + ACT[it.action], n: 0, amt: 0 }); g[k].n += 1; g[k].amt += it.amount; });
        const kindLbl = r.kind === "dup" ? t("kfd.kind") : t("kf.kind");
        return (
          <div key={r.id} style={{ background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 8, padding: "9px 12px", marginBottom: 6 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <b style={{ fontSize: 12.5, color: T.t1 }}>#{r.id}</b>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 10, background: T.surfaceB, color: T.t2 }}>{kindLbl}</span>
              <span style={{ fontSize: 12, color: T.t2, flex: 1, minWidth: 200 }}>
                {t("kf.req_line", { by: r.created_by_name || "—", n: r.items.length, amt: inr(r.total) })} · “{r.note}”
              </span>
              <button onClick={() => setOpen((o) => ({ ...o, [r.id]: !o[r.id] }))} style={{ border: "none", background: "none", color: T.blu, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                {open[r.id] ? t("kf.hide_lines") : t("kf.show_lines")}
              </button>
              {canDecide ? (
                <>
                  <button disabled={busy === r.id} onClick={() => decide(r, "reject")} style={{ fontSize: 12, fontWeight: 700, padding: "5px 12px", borderRadius: 6, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${T.red}`, background: T.surface, color: T.red }}>{t("kf.reject")}</button>
                  <button disabled={busy === r.id} onClick={() => decide(r, "approve")} style={{ fontSize: 12, fontWeight: 700, padding: "5px 12px", borderRadius: 6, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${T.grn}`, background: T.grn, color: "#fff" }}>{busy === r.id ? "…" : t("kf.approve")}</button>
                </>
              ) : <span style={{ fontSize: 11.5, color: T.t3 }}>{t("kf.wait_admin")}</span>}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {Object.values(g).map((x) => (
                <span key={x.label} style={{ fontSize: 11.5, padding: "2px 9px", borderRadius: 12, background: T.surfaceB, border: `1px solid ${T.b1}`, color: T.t2 }}>{x.label}: {x.n} · {inr(x.amt)}</span>
              ))}
            </div>
            {open[r.id] && (
              <div style={{ marginTop: 7, border: `1px solid ${T.b1}`, borderRadius: 6, maxHeight: 240, overflowY: "auto" }}>
                {r.items.map((it, i) => (
                  <div key={it.txn_id} style={{ display: "flex", gap: 10, padding: "5px 9px", borderTop: i ? `1px solid ${T.b1}` : "none", fontSize: 12, alignItems: "baseline" }}>
                    <span style={{ width: 62, color: T.t3 }}>{dmy(it.date)}</span>
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.t2 }} title={it.note || ""}>#{it.txn_id} · {it.party || "—"}{it.note ? ` · ${it.note}` : ""}</span>
                    <span style={{ color: it.action === "delete" ? T.red : T.blu, whiteSpace: "nowrap" }}>→ {(it.target ? it.target + " · " : "") + ACT[it.action]}{editTxt(it) ? ": " + editTxt(it) : ""}</span>
                    <b style={{ whiteSpace: "nowrap", color: T.t1 }}>{inr(it.amount)}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// "Spend kisi khaate se nahi kata" — har entry ka jawab, phir ek request
function UnbackedFixModal({ accounts, isAdmin, onClose }) {
  const [rows, setRows] = useState(null);
  const [staff, setStaff] = useState([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [by, setBy] = useState("");
  const [sel, setSel] = useState({});      // txn_id → true (chuni hui)
  const [plan, setPlan] = useState({});    // txn_id → { action, account_id?, staff_party_id?, label }
  const [note, setNote] = useState("");
  const [done, setDone] = useState(null);
  const dlgRef = useRef(null);
  useEffect(() => {
    api.get("/finance/accounts/health/unbacked-rows").then((r) => { if (r && r.success) setRows(r.data || []); else setErr((r && r.message) || t("kf.fail")); }).catch((e) => setErr(e.message));
    api.get("/finance/parties").then((r) => { if (r && r.success) setStaff((r.data || []).filter((p) => Number(p.is_staff) === 1)); }).catch(() => {});
    if (dlgRef.current) dlgRef.current.focus();
  }, []);
  const accOpts = useMemo(() => (accounts || []).map((a) => ({ key: String(a.id), label: a.name, sub: a.type === "cash" ? t("acctledger.cash_box") : (a.bank_name || "") })), [accounts]);
  const stOpts = useMemo(() => staff.map((p) => ({ key: String(p.id), label: p.name })), [staff]);
  const list = rows || [];
  const byCnt = useMemo(() => {
    const m = {};
    list.forEach((r) => { const k = r.created_by_name || "—"; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [list]);
  const ql = q.trim().toLowerCase();
  const shown = list.filter((r) => (!by || (r.created_by_name || "—") === by)
    && (!ql || `${r.party || ""} ${r.project || ""} ${r.note || ""} ${r.description || ""} ${r.amount} ${r.id}`.toLowerCase().includes(ql)));
  const free = shown.filter((r) => !r.pending_request);
  const selIds = Object.keys(sel).filter((k) => sel[k]).map(Number);
  const allOn = free.length > 0 && free.every((r) => sel[r.id]);
  const assign = (p) => {
    if (!selIds.length) { setErr(t("kf.pick_rows")); return; }
    setPlan((pl) => { const n = { ...pl }; selIds.forEach((id) => { n[id] = p; }); return n; });
    setSel({}); setErr("");
  };
  const planned = Object.entries(plan).map(([id, p]) => ({ txn_id: Number(id), ...p }));
  const plannedAmt = planned.reduce((a, p) => a + ((list.find((r) => r.id === p.txn_id) || {}).amount || 0), 0);
  const send = async () => {
    if (!planned.length) return;
    if (note.trim().length < 3) { setErr(t("kf.note_req")); return; }
    setBusy(true); setErr("");
    const items = planned.map((p) => ({ txn_id: p.txn_id, action: p.action, account_id: p.account_id, staff_party_id: p.staff_party_id }));
    const r = await api.post("/finance/accounts/health/fixes", { kind: "unbacked", note, items }).catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (!r || !r.success) { setErr((r && r.message) || t("kf.fail")); return; }
    setDone(r.data);
  };
  const td = { padding: "7px 10px", borderTop: `1px solid ${T.b1}`, fontSize: 12, color: T.t2, verticalAlign: "middle" };
  const chipBtn = (on) => ({ fontSize: 11.5, fontWeight: on ? 700 : 500, padding: "4px 10px", borderRadius: 14, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${on ? T.blu : T.b1}`, background: on ? T.bluL : T.surface, color: on ? T.blu : T.t3, whiteSpace: "nowrap" });
  return (
    <div onClick={() => !busy && onClose(!!done)} style={{ position: "fixed", inset: 0, zIndex: 420, background: "rgba(15,23,42,.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div ref={dlgRef} role="dialog" aria-modal="true" aria-label={t("kf.title")} tabIndex={-1} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented && !busy) { e.preventDefault(); onClose(!!done); } }}
        style={{ background: T.surface, borderRadius: 12, width: "min(1000px,100%)", maxHeight: "92vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,.25)", outline: "none" }}>
        <div style={{ padding: "13px 18px", borderBottom: `1px solid ${T.b1}`, display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.t1 }}>{t("kf.title")}</div>
            <div style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>{t("kf.sub")}</div>
          </div>
          <button onClick={() => onClose(!!done)} aria-label={t("kf.close")} style={{ border: "none", background: "none", fontSize: 20, color: T.t4, cursor: "pointer" }}>×</button>
        </div>
        {done ? (
          <div style={{ padding: "28px 20px", textAlign: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.grn }}>{done.status === "approved" ? t("kf.done_applied", { n: done.done }) : t("kf.done_sent", { id: done.id })}</div>
            <button onClick={() => onClose(true)} style={{ marginTop: 14, fontSize: 12.5, fontWeight: 700, padding: "7px 18px", borderRadius: 7, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${T.blu}`, background: T.blu, color: "#fff" }}>{t("kf.close")}</button>
          </div>
        ) : (
          <>
            <div style={{ padding: "10px 18px", borderBottom: `1px solid ${T.b1}`, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("kf.search_ph")} aria-label={t("kf.search_ph")}
                style={{ flex: "1 1 200px", maxWidth: 280, height: 30, fontSize: 12.5, padding: "0 10px", border: `1px solid ${T.b2}`, borderRadius: 6, fontFamily: "inherit", background: T.surface, color: T.t1 }} />
              <span style={{ fontSize: 11.5, color: T.t3 }}>{t("kf.by")}</span>
              <button onClick={() => setBy("")} style={chipBtn(!by)}>{t("kf.all", { n: list.length })}</button>
              {byCnt.map(([name, n]) => <button key={name} onClick={() => setBy(name)} style={chipBtn(by === name)}>{name} {n}</button>)}
            </div>
            {/* Chuni hui line par ek saath jawab */}
            <div style={{ padding: "9px 18px", borderBottom: `1px solid ${T.b1}`, background: selIds.length ? T.bluL : T.surfaceB, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <b style={{ fontSize: 12.5, color: selIds.length ? T.blu : T.t3 }}>{selIds.length ? t("kf.sel_n", { n: selIds.length }) : t("kf.sel_none")}</b>
              <span style={{ fontSize: 12, color: T.t2 }}>{t("kf.where")}</span>
              <div style={{ width: 210 }}>
                <SearchSelect compact value="" options={accOpts} theme={T} placeholder={t("kf.a_account_ph")}
                  onChange={(k) => k && assign({ action: "account", account_id: Number(k), label: (accOpts.find((o) => o.key === k) || {}).label })} />
              </div>
              <div style={{ width: 190 }}>
                <SearchSelect compact value="" options={stOpts} theme={T} placeholder={t("kf.a_wallet_ph")}
                  onChange={(k) => k && assign({ action: "wallet", staff_party_id: Number(k), label: (stOpts.find((o) => o.key === k) || {}).label + " · " + t("kf.a_wallet") })} />
              </div>
              <button onClick={() => assign({ action: "udhaar", label: t("kf.a_udhaar") })} style={{ fontSize: 12, fontWeight: 700, padding: "5px 11px", borderRadius: 6, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${T.slt}`, background: T.surface, color: T.slt }}>{t("kf.a_udhaar")}</button>
            </div>
            {err && <div style={{ padding: "8px 18px", fontSize: 12.5, color: T.red, background: T.redL }}>{err}</div>}
            <div style={{ flex: 1, overflow: "auto" }}>
              {!rows ? <div style={{ padding: 24, textAlign: "center", color: T.t4, fontSize: 13 }}>{t("common.loading")}</div> : (
                <table className="gbf" style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
                  <thead><tr style={{ background: T.surfaceB }}>
                    <th style={{ ...td, borderTop: "none", width: 30 }}>
                      <input type="checkbox" aria-label={t("kf.sel_all")} checked={allOn} onChange={(e) => setSel(e.target.checked ? Object.fromEntries(free.map((r) => [r.id, true])) : {})} />
                    </th>
                    {[t("kf.c_date"), t("kf.c_what"), t("kf.c_by"), t("kf.c_amt"), t("kf.c_where")].map((h, i) => (
                      <th key={h} style={{ ...td, borderTop: "none", fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase", textAlign: i === 3 ? "right" : "left" }}>{h}</th>
                    ))}
                  </tr></thead>
                  <tbody>
                    {shown.map((r) => {
                      const p = plan[r.id];
                      return (
                        <tr key={r.id} style={{ background: sel[r.id] ? T.bluL : r.pending_request ? T.surfaceB : T.surface }}>
                          <td style={td}>{r.pending_request ? null : <input type="checkbox" aria-label={"#" + r.id} checked={!!sel[r.id]} onChange={(e) => setSel((s) => ({ ...s, [r.id]: e.target.checked }))} />}</td>
                          <td style={{ ...td, whiteSpace: "nowrap" }}>{dmy(r.date)}</td>
                          <td style={{ ...td, maxWidth: 380 }}>
                            <div style={{ color: T.t1, fontWeight: 600 }}>{r.party || "—"}{r.project ? <span style={{ color: T.t3, fontWeight: 400 }}> · {r.project}</span> : null}</div>
                            <div style={{ color: T.t3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.note || r.description || ""}>#{r.id}{(r.note || r.description) ? " · " + (r.note || r.description) : ""}</div>
                          </td>
                          <td style={{ ...td, whiteSpace: "nowrap" }}>{r.created_by_name || "—"}</td>
                          <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap", fontWeight: 700, color: T.t1 }}>{inr(r.amount)}</td>
                          <td style={{ ...td, whiteSpace: "nowrap" }}>
                            {r.pending_request ? <span style={{ fontSize: 11, fontWeight: 700, color: T.amb }}>{t("kf.in_approval", { id: r.pending_request })}</span>
                              : p ? (
                                <span style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 11.5, fontWeight: 700, padding: "2px 4px 2px 9px", borderRadius: 12, background: p.action === "udhaar" ? T.sltL : T.grnL, color: p.action === "udhaar" ? T.slt : T.grn }}>
                                  {p.label}
                                  <button onClick={() => setPlan((pl) => { const n = { ...pl }; delete n[r.id]; return n; })} aria-label={t("kf.unset")} style={{ border: "none", background: "none", cursor: "pointer", color: "inherit", fontSize: 13, padding: "0 4px" }}>×</button>
                                </span>
                              ) : <span style={{ color: T.t4 }}>—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            <div style={{ padding: "11px 18px", borderTop: `1px solid ${T.b1}`, background: T.surfaceB, display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12.5, color: planned.length ? T.t1 : T.t3, fontWeight: 600 }}>{t("kf.planned", { n: planned.length, amt: inr(plannedAmt) })}</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder={t("kf.note_ph")} aria-label={t("kf.note_ph")}
                style={{ flex: "1 1 220px", fontSize: 12.5, padding: "7px 10px", borderRadius: 6, border: `1.5px solid ${note.trim().length >= 3 ? T.grnM : T.ambM}`, fontFamily: "inherit", background: T.surface, color: T.t1 }} />
              <button onClick={send} disabled={busy || !planned.length}
                style={{ fontSize: 12.5, fontWeight: 700, padding: "8px 16px", borderRadius: 7, cursor: busy || !planned.length ? "default" : "pointer", fontFamily: "inherit", border: "none",
                  background: planned.length ? (isAdmin ? T.grn : T.blu) : T.b2, color: "#fff" }}>
                {busy ? "…" : isAdmin ? t("kf.apply_n", { n: planned.length }) : t("kf.send_n", { n: planned.length })}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// "Duplicate lag rahi entry" — har jodi aamne-saamne; har entry: Rakho / Hatao / Badlo,
// ya poori jodi "Dono alag hain". Phir ek request → admin approval (23 Nov 2026)
function DupFixModal({ accounts, isAdmin, onClose }) {
  const [groups, setGroups] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState({});    // txn_id → { action: delete|edit|not_dup, changes? }
  const [edit, setEdit] = useState(null);  // txn_id jiska Badlo khula hai
  const [note, setNote] = useState("");
  const [done, setDone] = useState(null);
  const dlgRef = useRef(null);
  useEffect(() => {
    api.get("/finance/accounts/health/dup-groups").then((r) => { if (r && r.success) setGroups(r.data || []); else setErr((r && r.message) || t("kf.fail")); }).catch((e) => setErr(e.message));
    if (dlgRef.current) dlgRef.current.focus();
  }, []);
  const accOpts = useMemo(() => (accounts || []).map((a) => ({ key: String(a.id), label: a.name })), [accounts]);
  const accName = (id) => ((accounts || []).find((a) => Number(a.id) === Number(id)) || {}).name || "#" + id;
  const setP = (id, v) => setPlan((p) => { const n = { ...p }; if (v) n[id] = v; else delete n[id]; return n; });
  const planned = Object.entries(plan).map(([id, p]) => ({ txn_id: Number(id), ...p }));
  const send = async () => {
    if (!planned.length) return;
    if (note.trim().length < 3) { setErr(t("kf.note_req")); return; }
    for (const g of groups || []) {
      if (g.ids.every((id) => plan[id] && plan[id].action === "delete")) { setErr(t("kfd.all_delete")); return; }
    }
    setBusy(true); setErr("");
    const r = await api.post("/finance/accounts/health/fixes", { kind: "dup", note, items: planned }).catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (!r || !r.success) { setErr((r && r.message) || t("kf.fail")); return; }
    setDone(r.data);
  };
  const btn = (on, c) => ({ fontSize: 11.5, fontWeight: 700, padding: "4px 10px", borderRadius: 6, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
    border: `1px solid ${on ? c : T.b2}`, background: on ? c : T.surface, color: on ? "#fff" : T.t2 });
  const inp = { height: 28, fontSize: 12, padding: "0 8px", border: `1px solid ${T.b2}`, borderRadius: 6, fontFamily: "inherit", background: T.surface, color: T.t1 };
  return (
    <div onClick={() => !busy && onClose(!!done)} style={{ position: "fixed", inset: 0, zIndex: 420, background: "rgba(15,23,42,.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div ref={dlgRef} role="dialog" aria-modal="true" aria-label={t("kfd.title")} tabIndex={-1} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented && !busy) { e.preventDefault(); onClose(!!done); } }}
        style={{ background: T.surface, borderRadius: 12, width: "min(1000px,100%)", maxHeight: "92vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,.25)", outline: "none" }}>
        <div style={{ padding: "13px 18px", borderBottom: `1px solid ${T.b1}`, display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.t1 }}>{t("kfd.title")}</div>
            <div style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>{t("kfd.sub")}</div>
          </div>
          <button onClick={() => onClose(!!done)} aria-label={t("kf.close")} style={{ border: "none", background: "none", fontSize: 20, color: T.t4, cursor: "pointer" }}>×</button>
        </div>
        {done ? (
          <div style={{ padding: "28px 20px", textAlign: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.grn }}>{done.status === "approved" ? t("kf.done_applied", { n: done.done }) : t("kf.done_sent", { id: done.id })}</div>
            <button onClick={() => onClose(true)} style={{ marginTop: 14, fontSize: 12.5, fontWeight: 700, padding: "7px 18px", borderRadius: 7, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${T.blu}`, background: T.blu, color: "#fff" }}>{t("kf.close")}</button>
          </div>
        ) : (
          <>
            {err && <div style={{ padding: "8px 18px", fontSize: 12.5, color: T.red, background: T.redL }}>{err}</div>}
            <div style={{ flex: 1, overflow: "auto", padding: "12px 18px" }}>
              {!groups ? <div style={{ padding: 24, textAlign: "center", color: T.t4, fontSize: 13 }}>{t("common.loading")}</div>
                : !groups.length ? <div style={{ padding: 24, textAlign: "center", color: T.t4, fontSize: 13 }}>{t("kfd.none")}</div>
                : groups.map((g) => {
                  const allNot = g.ids.every((id) => plan[id] && plan[id].action === "not_dup");
                  const busyG = g.rows.some((r) => r.pending_request);
                  return (
                    <div key={g.ids.join("-")} style={{ border: `1px solid ${T.b1}`, borderRadius: 9, marginBottom: 10, overflow: "hidden" }}>
                      <div style={{ padding: "8px 12px", background: T.surfaceB, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                        <b style={{ fontSize: 12.5, color: T.t1 }}>{dmy(g.date)} · {g.party || "—"}</b>
                        <span style={{ fontSize: 12, color: T.t3 }}>{g.type === "receipt" ? t("kfd.in") : t("kfd.out")} · {g.account_name} · {inr(g.amount)} × {g.count}</span>
                        <span style={{ flex: 1 }} />
                        {busyG ? <span style={{ fontSize: 11.5, fontWeight: 700, color: T.amb }}>{t("kf.in_approval", { id: g.rows.find((r) => r.pending_request).pending_request })}</span> : (
                          <button onClick={() => setPlan((p) => { const n = { ...p }; g.ids.forEach((id) => { if (allNot) delete n[id]; else n[id] = { action: "not_dup" }; }); return n; })}
                            style={btn(allNot, T.grn)}>{t("kfd.not_dup")}</button>
                        )}
                      </div>
                      {g.rows.map((r) => {
                        const p = plan[r.id];
                        const act = p ? p.action : "keep";
                        return (
                          <div key={r.id} style={{ padding: "8px 12px", borderTop: `1px solid ${T.b1}`, opacity: act === "delete" ? 0.6 : 1 }}>
                            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: T.t1, width: 64 }}>#{r.id}</span>
                              <span style={{ flex: 1, minWidth: 220, fontSize: 12, color: T.t2 }}>
                                {t("kfd.by", { name: r.created_by_name || "—", when: dmy(String(r.created_at || "").slice(0, 10)) })}
                                {r.project ? ` · ${r.project}` : ""}{r.reference_no ? ` · ${t("kfd.ref")} ${r.reference_no}` : ""}{r.mop ? ` · ${r.mop}` : ""}
                                {(r.note || r.description) ? <span style={{ display: "block", color: T.t3 }}>“{r.note || r.description}”</span> : null}
                              </span>
                              {!r.pending_request && !allNot && (
                                <span style={{ display: "flex", gap: 5 }}>
                                  <button onClick={() => { setP(r.id, null); setEdit(null); }} style={btn(act === "keep", T.slt)}>{t("kfd.keep")}</button>
                                  <button onClick={() => { setP(r.id, { action: "delete" }); setEdit(null); }} style={btn(act === "delete", T.red)}>{t("kfd.delete")}</button>
                                  <button onClick={() => { setEdit(r.id); setP(r.id, { action: "edit", changes: (p && p.changes) || {} }); }} style={btn(act === "edit", T.blu)}>{t("kfd.edit")}</button>
                                </span>
                              )}
                            </div>
                            {act === "edit" && (
                              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 7, paddingLeft: 74 }}>
                                <label style={{ fontSize: 11.5, color: T.t3 }}>{t("kfd.f_date")}
                                  <input type="date" defaultValue={(p.changes && p.changes.date) || r.date} style={{ ...inp, marginLeft: 5 }}
                                    onChange={(e) => setP(r.id, { action: "edit", changes: { ...(plan[r.id] || {}).changes, date: e.target.value !== r.date ? e.target.value : undefined } })} />
                                </label>
                                <label style={{ fontSize: 11.5, color: T.t3 }}>{t("kfd.f_amount")}
                                  <input type="number" min="0" step="0.01" defaultValue={(p.changes && p.changes.amount) || r.amount} style={{ ...inp, width: 110, marginLeft: 5 }}
                                    onChange={(e) => setP(r.id, { action: "edit", changes: { ...(plan[r.id] || {}).changes, amount: Number(e.target.value) !== Number(r.amount) ? Number(e.target.value) : undefined } })} />
                                </label>
                                <span style={{ fontSize: 11.5, color: T.t3 }}>{t("kfd.f_account")}</span>
                                <div style={{ width: 200 }}>
                                  <SearchSelect compact value={String((p.changes && p.changes.account_id) || r.account_id || "")} options={accOpts} theme={T}
                                    onChange={(k) => setP(r.id, { action: "edit", changes: { ...(plan[r.id] || {}).changes, account_id: Number(k) !== Number(r.account_id) ? Number(k) : undefined } })} />
                                </div>
                                {p.changes && !Object.values(p.changes).some((v) => v != null) && <span style={{ fontSize: 11.5, color: T.amb }}>{t("kfd.no_change")}</span>}
                              </div>
                            )}
                            {act === "edit" && edit !== r.id && p.changes && p.changes.account_id ? <div style={{ fontSize: 11.5, color: T.blu, paddingLeft: 74 }}>→ {accName(p.changes.account_id)}</div> : null}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
            </div>
            <div style={{ padding: "11px 18px", borderTop: `1px solid ${T.b1}`, background: T.surfaceB, display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12.5, color: planned.length ? T.t1 : T.t3, fontWeight: 600 }}>
                {t("kfd.planned", { d: planned.filter((x) => x.action === "delete").length, e: planned.filter((x) => x.action === "edit").length, o: planned.filter((x) => x.action === "not_dup").length })}
              </span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder={t("kfd.note_ph")} aria-label={t("kfd.note_ph")}
                style={{ flex: "1 1 220px", fontSize: 12.5, padding: "7px 10px", borderRadius: 6, border: `1.5px solid ${note.trim().length >= 3 ? T.grnM : T.ambM}`, fontFamily: "inherit", background: T.surface, color: T.t1 }} />
              <button onClick={send} disabled={busy || !planned.length}
                style={{ fontSize: 12.5, fontWeight: 700, padding: "8px 16px", borderRadius: 7, cursor: busy || !planned.length ? "default" : "pointer", fontFamily: "inherit", border: "none",
                  background: planned.length ? (isAdmin ? T.grn : T.blu) : T.b2, color: "#fff" }}>
                {busy ? "…" : isAdmin ? t("kf.apply_n", { n: planned.length }) : t("kf.send_n", { n: planned.length })}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function HealthPanel({ health, onShow, onPickAccount, onReload, role }) {
  const [open, setOpen] = useState(true);
  const [showLog, setShowLog] = useState(false);
  // Insight se sudhaar: khuli request (approval ka intezaar) + sudhaar ki khidki
  const [fixReqs, setFixReqs] = useState([]);
  const [fixOpen, setFixOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const loadFix = useCallback(() => {
    api.get("/finance/accounts/health/fixes?status=pending").then((r) => { if (r && r.success) setFixReqs(r.data || []); }).catch(() => {});
  }, []);
  useEffect(() => { if (health) loadFix(); }, [health, loadFix]);
  if (!health) return null;
  const { transfer_legs: legs, unbacked_spend: un, duplicates: dup, zero_opening: zo, went_negative: neg } = health;
  // Server ki findings (key + review halat) type se jodte hain — dikhne ki
  // shartein dono jagah ek jaisi hain (utils/healthFindings.js).
  const fByType = {};
  (health.findings || []).forEach((f) => { fByType[f.type] = f; });
  const canReview = role === "admin" || role === "super_admin" || role === "accountant";
  const canDecide = role === "admin" || role === "super_admin";

  const all = [];
  if (legs && legs.in_legs > 0 && legs.out_legs === 0) all.push({
    type: "one_sided", sev: "high", title: t("acctledger.h_one_sided"),
    detail: t("acctledger.h_one_sided_d", { legs: legs.in_legs }),
    ids: legs.txn_ids || [],
  });
  if (neg && neg.length) all.push({
    type: "negative", sev: "high", title: t("acctledger.h_negative"),
    detail: neg.map((a) => `${a.name} ${inr(a.min_balance)} (${dmy(a.at)})`).join(" · "),
    // Minus wale khaate ki koi ek row nahi hoti — girawat poore ledger me
    // failti hai. Isliye click us khaate ko akela chun deta hai, taaki uska
    // apna balance saaf dikhe.
    account: neg[0].id, accountLabel: neg[0].name,
  });
  if (un && un.count) all.push({
    type: "unbacked", sev: "med", title: t("acctledger.h_unbacked"),
    detail: t("acctledger.h_unbacked_d", { n: un.count, amt: inr(un.amount) }),
    ids: un.txn_ids || [],
  });
  if (dup && dup.groups && dup.groups.length) all.push({
    type: "duplicates", sev: "med", title: t("acctledger.h_dups"),
    detail: t("acctledger.h_dups_d", { n: dup.groups.length, amt: inr(dup.extra_in + dup.extra_out) }),
    ids: dup.groups.reduce((a, g) => a.concat(g.ids || []), []),
  });
  if (zo && zo.length) all.push({
    type: "zero_opening", sev: "low", title: t("acctledger.h_zero_opening"),
    // Iski koi row nahi hoti — ye Settings ka kaam hai, isliye click bhi nahi.
    detail: `${zo.map((a) => a.name).join(", ")} — ${t("acctledger.h_zero_opening_d")}`,
  });
  // Admin ne approve kar di = band. Log me rehti hai, list se hat jaati hai.
  const items = all.filter((it) => !(fByType[it.type] && fByType[it.type].closed));
  const closedN = all.length - items.length;

  const C = { high: T.red, med: T.amb, low: T.slt };
  const linkBtn = { border: "none", background: "none", color: T.blu, fontSize: 11.5, fontWeight: 600, cursor: "pointer", padding: 0 };
  return (
    <Panel style={{ marginBottom: 10 }}>
      <PHead title={`${t("acctledger.health_title")}${items.length ? ` (${items.length})` : ""}`}
        action={
          <span style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <button onClick={() => setShowLog(!showLog)} style={linkBtn}>
              {showLog ? t("acctledger.rv_log_hide") : t("acctledger.rv_log")}{closedN ? ` · ${t("acctledger.rv_closed_n", { n: closedN })}` : ""}
            </button>
            {items.length ? (
              <button onClick={() => setOpen(!open)} style={linkBtn}>
                {open ? t("acctledger.hide") : t("acctledger.show")}
              </button>
            ) : null}
          </span>
        } />
      {!items.length ? (
        <div style={{ padding: "13px 16px", fontSize: 12.5, color: T.grn, display: "flex", alignItems: "center", gap: 7 }}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={T.grn} strokeWidth={2.4} strokeLinecap="round"><path d="M20 6L9 17l-5-5" /></svg>
          {t("acctledger.health_clean")}
        </div>
      ) : open && (
        <div>
          <FixRequests reqs={fixReqs} canDecide={canDecide} onDone={() => { loadFix(); onReload(); }} />
          {items.map((it, i) => {
            const can = (it.ids && it.ids.length) || it.account;
            return (
              <div key={it.title} style={{ display: "flex", gap: 11, padding: "11px 16px", borderTop: i ? `1px solid ${T.b1}` : "none", alignItems: "flex-start" }}>
                <span style={{ width: 3, alignSelf: "stretch", borderRadius: 2, background: C[it.sev], flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: T.t1, marginBottom: 2 }}>{it.title}</div>
                  <div style={{ fontSize: 12, color: T.t3, lineHeight: 1.5 }}>{it.detail}</div>
                  <ReviewBox finding={fByType[it.type]} canReview={canReview} canDecide={canDecide} onDone={onReload} />
                </div>
                {it.type === "duplicates" && canReview && (
                  <button onClick={() => setDupOpen(true)}
                    style={{ flexShrink: 0, whiteSpace: "nowrap", cursor: "pointer", border: `1px solid ${T.grn}`, background: T.grn, color: "#fff", fontSize: 11.5, fontWeight: 700, padding: "5px 11px", borderRadius: 6 }}>
                    {t("kf.fix_btn")}
                  </button>
                )}
                {it.type === "unbacked" && canReview && (
                  <button onClick={() => setFixOpen(true)}
                    style={{ flexShrink: 0, whiteSpace: "nowrap", cursor: "pointer", border: `1px solid ${T.grn}`, background: T.grn, color: "#fff", fontSize: 11.5, fontWeight: 700, padding: "5px 11px", borderRadius: 6 }}>
                    {t("kf.fix_btn")}
                  </button>
                )}
                {can ? (
                  <button
                    onClick={() => (it.account ? onPickAccount(it.account, it.accountLabel) : onShow(it.title, it.ids))}
                    style={{
                      flexShrink: 0, whiteSpace: "nowrap", cursor: "pointer",
                      border: `1px solid ${T.blu}`, background: T.bluL, color: T.blu,
                      fontSize: 11.5, fontWeight: 600, padding: "5px 11px", borderRadius: 6,
                    }}>
                    {it.account
                      ? t("acctledger.open_account", { name: it.accountLabel })
                      : t("acctledger.show_these", { n: it.ids.length })}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      {showLog && <HealthLog key={(health.findings || []).map((f) => (f.review ? f.review.id + f.review.status : "-")).join("|")} />}
      {fixOpen && <UnbackedFixModal accounts={health.accounts} isAdmin={canDecide}
        onClose={(changed) => { setFixOpen(false); loadFix(); if (changed) onReload(); }} />}
      {dupOpen && <DupFixModal accounts={health.accounts} isAdmin={canDecide}
        onClose={(changed) => { setDupOpen(false); loadFix(); if (changed) onReload(); }} />}
    </Panel>
  );
}

// ── Samajh na aaye to poochho — Sahayak se ──────────────────────────────
// Ledger ka data yahan se bot ko NAHI bheja jaata. /support-bot/chat ka
// context jaan-boojh kar chhota aur whitelisted hai (sirf screen ka naam),
// aur bot khud `account_health` tool se apne numbers nikaal leta hai. Isse
// jawab hamesha wahi rehta hai jo screen dikha rahi hai, aur ledger kabhi
// prompt me nahi jaata.
function AskBox() {
  const [q2, setQ2] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");

  const ask = useCallback(async (text) => {
    const msg = (text || "").trim();
    if (!msg || busy) return;
    setBusy(true); setErr(""); setReply("");
    try {
      const r = await api.post("/support-bot/chat", {
        text: msg,
        context: { screen: "Finance → Khaata Ledger" },
      });
      if (r && r.success && r.reply) setReply(r.reply);
      else setErr((r && r.message) || t("acctledger.ask_failed"));
    } catch (e) {
      setErr(e.message || t("acctledger.ask_failed"));
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const chips = [t("acctledger.ask_q1"), t("acctledger.ask_q2"), t("acctledger.ask_q3")];
  return (
    <Panel style={{ marginBottom: 10 }}>
      <PHead title={t("acctledger.ask_title")} />
      <div style={{ padding: 12 }}>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 9 }}>
          {chips.map((c) => (
            <button key={c} onClick={() => { setQ2(c); ask(c); }} disabled={busy}
              style={{ fontSize: 11.5, fontWeight: 500, padding: "5px 11px", borderRadius: 20, cursor: busy ? "default" : "pointer", border: `1px solid ${T.b1}`, background: T.surfaceB, color: T.t2 }}>
              {c}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          <input value={q2} onChange={(e) => setQ2(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") ask(q2); }}
            placeholder={t("acctledger.ask_ph")} aria-label={t("acctledger.ask_title")}
            style={{ flex: 1, minWidth: 0, fontSize: 13, padding: "8px 11px", border: `1px solid ${T.b1}`, borderRadius: 6, background: T.surface, color: T.t1 }} />
          <button onClick={() => ask(q2)} disabled={busy || !q2.trim()}
            style={{ border: "none", borderRadius: 6, padding: "8px 16px", fontSize: 12.5, fontWeight: 600, cursor: busy || !q2.trim() ? "default" : "pointer", background: busy || !q2.trim() ? T.b2 : T.blu, color: "#fff" }}>
            {busy ? t("acctledger.ask_thinking") : t("acctledger.ask_send")}
          </button>
        </div>
        {err && <div style={{ marginTop: 9, fontSize: 12.5, color: T.red }}>{err}</div>}
        {reply && (
          <div style={{ marginTop: 10, padding: "11px 13px", background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 7, fontSize: 12.8, color: T.t1, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
            {reply}
            <div style={{ marginTop: 8, fontSize: 11, color: T.t4 }}>{t("acctledger.ask_note")}</div>
          </div>
        )}
      </div>
    </Panel>
  );
}

// ── Ek row ki saari jaankari ───────────────────────────────────────────
const DETAIL_FIELDS = [
  ["id", "acctledger.f_txn_id"], ["account_name", "acctledger.account"],
  ["party", "common.party"], ["project", "common.project"],
  ["head", "acctledger.f_head"], ["description", "common.description"],
  ["note", "common.note"], ["reference_no", "acctledger.f_reference"],
  ["challan_no", "acctledger.f_challan"], ["mop", "common.mode"],
  ["wallet_category", "acctledger.f_wallet_cat"], ["via_staff", "acctledger.f_via_staff"],
  ["status", "common.status"], ["approval_status", "acctledger.f_approval"],
  ["created_by_name", "acctledger.f_created_by"], ["approved_by_name", "acctledger.f_approved_by"],
  ["grn_id", "acctledger.f_grn"], ["settlement_ref", "acctledger.f_settlement"],
];
function RowDetail({ row, showCombined }) {
  const shown = DETAIL_FIELDS.filter(([k]) => row[k] !== null && row[k] !== undefined && row[k] !== "");
  return (
    <div style={{ background: T.surfaceB, borderBottom: `1px solid ${T.b1}`, padding: "11px 16px 14px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: "10px 22px" }}>
        {shown.map(([k, key]) => (
          <div key={k} style={{ minWidth: 0 }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".6px" }}>{t(key)}</div>
            <div style={{ fontSize: 12.5, color: T.t1, wordBreak: "break-word", marginTop: 1 }}>{String(row[k])}</div>
          </div>
        ))}
        {row.balance == null ? (
          <div>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".6px" }}>{t("acctledger.f_bal_after")}</div>
            <div style={{ fontSize: 12.5, color: T.amb, marginTop: 1 }}>{t("acctledger.no_account_row")}</div>
          </div>
        ) : (
          <>
            <div>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".6px" }}>{t("acctledger.f_bal_after")}</div>
              <div style={{ fontSize: 12.5, color: T.t1, marginTop: 1 }}>{inr(row.balance, true)}</div>
            </div>
            {showCombined && (
              <div>
                <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".6px" }}>{t("acctledger.f_combined_after")}</div>
                <div style={{ fontSize: 12.5, color: T.t1, marginTop: 1 }}>{inr(row.combined_balance, true)}</div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function TabAccounts() {
  const [meta, setMeta] = useState(null);        // accounts + months + totals
  const [rows, setRows] = useState([]);
  const [health, setHealth] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(true);
  const [sel, setSel] = useState(null);          // null = sab (pehli baar)
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");              // debounced
  const [type, setType] = useState("");
  const [dir, setDir] = useState("");
  const [big, setBig] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState(null);
  // Sehat panel ka "ye rows dikhao" — {label, ids}. Ye chhanni nahi, jawab hai:
  // user ne exactly wahi rows maangi hain, isliye baaki filter saath me saaf
  // ho jaate hain (warna "16 duplicate" par click karke 0 row dikhti, kyunki
  // pehle se koi type filter laga tha).
  const [pick, setPick] = useState(null);
  // Statement wizard: null = band · khaate ki id = usi khaate ke liye khula (Bank milaan table se)
  const [importOpen, setImportOpen] = useState(null);
  const ledgerRef = useRef(null);
  const qTimer = useRef(null);

  useEffect(() => {
    qTimer.current = setTimeout(() => setDq(q), 300);
    return () => clearTimeout(qTimer.current);
  }, [q]);

  const idsKey = sel ? sel.slice().sort((a, b) => a - b).join(",") : "";
  const pickKey = pick ? pick.ids.join(",") : "";

  const load = useCallback(async () => {
    setBusy(true); setErr("");
    try {
      const p = new URLSearchParams();
      if (idsKey) p.set("ids", idsKey);
      if (pickKey) p.set("txn", pickKey);
      if (from) p.set("from", from);
      if (to) p.set("to", to);
      if (dq) p.set("q", dq);
      if (type) p.set("type", type);
      if (dir) p.set("dir", dir);
      if (big) p.set("min", "100000");
      p.set("limit", "1000");
      const r = await api.get(`/finance/accounts/ledger?${p.toString()}`);
      if (!r.success) throw new Error(r.message || t("acctledger.load_failed"));
      setMeta(r.data);
      setRows(r.data.rows || []);
      setShown(PAGE);
    } catch (e) {
      setErr(e.message || t("acctledger.load_failed"));
    } finally {
      setBusy(false);
    }
  }, [idsKey, pickKey, from, to, dq, type, dir, big]);

  useEffect(() => { load(); }, [load]);

  // Sehat wali line se ledger par — rows chunkar, baaki chhanni hata kar, aur
  // ledger tak scroll karke. Warna user ko khud neeche dhoondhna padta.
  const showThese = useCallback((label, ids) => {
    setPick({ label, ids });
    setQ(""); setDq(""); setType(""); setDir(""); setBig(false);
    setFrom(""); setTo(""); setShown(PAGE); setOpenId(null);
    setTimeout(() => {
      if (ledgerRef.current) ledgerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }, []);
  const pickAccount = useCallback((id, label) => {
    setSel([id]); setPick(null);
    setQ(""); setDq(""); setType(""); setDir(""); setBig(false);
    setFrom(""); setTo(""); setShown(PAGE); setOpenId(null);
    setTimeout(() => {
      if (ledgerRef.current) ledgerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    return label;
  }, []);

  // Review bhejne / approve karne ke baad insights dobara laani hain.
  const [healthTick, setHealthTick] = useState(0);
  const reloadHealth = useCallback(() => setHealthTick((n) => n + 1), []);
  // Role sirf ye tay karta hai ki kaunsa button dikhe — asli rok server par hai.
  const myRole = useMemo(() => ((getUser() || {}).role || ""), []);
  useEffect(() => {
    let dead = false;
    api.get("/finance/accounts/health")
      .then((r) => { if (!dead && r.success) setHealth(r.data); })
      .catch(() => { /* sehat panel na aaye to ledger phir bhi chalta rahe */ });
    return () => { dead = true; };
  }, [healthTick]);

  // Card list POORI hoti hai, chune hue khaaton ki nahi. /ledger sirf chune
  // hue khaate lauta ta hai, to usse card banate to ek khaata hatane par uska
  // card hi gayab ho jaata aur wapas chunne ka koi raasta nahi bachta.
  // /health hamesha sab khaate deta hai, isliye selection ki duniya wahi hai.
  const allAcc = (health && health.accounts) || (meta ? meta.accounts : []);
  const allIds = useMemo(() => allAcc.map((a) => a.id).join(","), [allAcc]);
  const accounts = meta ? meta.accounts : [];
  const selected = useMemo(
    () => (sel && sel.length ? sel : (allIds ? allIds.split(",").map(Number) : [])),
    [sel, allIds]);
  const multi = selected.length > 1;
  const types = useMemo(() => {
    const s = new Set(rows.map((r) => r.type));
    return Array.from(s).sort();
  }, [rows]);

  // Functional setState — do card jaldi-jaldi daboge to doosra click pehle ke
  // baad ki state par lagega, purani `sel` par nahi.
  const toggle = (id) => setSel((cur) => {
    const base = cur && cur.length ? cur : (allIds ? allIds.split(",").map(Number) : []);
    const next = base.includes(id) ? base.filter((x) => x !== id) : base.concat([id]);
    return next.length ? next : null;
  });

  const exportCsv = () => {
    const head = ["date", "account", "type", "party", "project", "in", "out", "balance",
      "combined_balance", "description", "note", "reference_no", "mop", "status", "created_by"];
    const cell = (v) => {
      if (v === null || v === undefined) return "";
      const s = String(v).replace(/\r?\n/g, " ");
      return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const body = rows.slice().reverse().map((r) => [r.date, r.account_name, r.type, r.party, r.project,
      r.movement > 0 ? r.movement : "", r.movement < 0 ? -r.movement : "", r.balance, r.combined_balance,
      r.description, r.note, r.reference_no, r.mop, r.status, r.created_by_name].map(cell).join(","));
    const blob = new Blob([[head.join(","), ...body].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `account-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const GRID = multi
    ? "74px 108px 118px 1.5fr 110px 110px 118px 122px"
    : "74px 118px 1.7fr 118px 118px 130px";
  const heads = multi
    ? [t("common.date"), t("acctledger.account"), t("acctledger.type"), t("acctledger.particulars"),
       t("acctledger.came_in"), t("acctledger.went_out"), t("common.balance"), t("acctledger.combined")]
    : [t("common.date"), t("acctledger.type"), t("acctledger.particulars"),
       t("acctledger.came_in"), t("acctledger.went_out"), t("common.balance")];

  const pooled = accounts.filter((a) => selected.includes(a.id));
  const sumSel = (k) => pooled.reduce((s, a) => s + (Number(a[k]) || 0), 0);
  const worst = pooled.filter((a) => a.min_balance < 0)
    .sort((a, b) => a.min_balance - b.min_balance)[0];

  const stats = meta ? [
    { l: t("common.opening_balance"), v: inr(meta.totals.opening), c: T.slt },
    { l: t("acctledger.came_in"), v: inr(sumSel("total_in")), c: T.grn },
    { l: t("acctledger.went_out"), v: inr(sumSel("total_out")), c: T.red },
    { l: t("acctledger.today_balance"), v: inr(meta.totals.closing), c: meta.totals.closing < 0 ? T.red : T.blu },
    {
      l: multi ? t("acctledger.lowest_combined") : t("acctledger.lowest"),
      v: multi ? inr(meta.totals.min_combined) : inr(worst ? worst.min_balance : 0),
      note: multi
        ? (meta.totals.min_combined_at ? dmy(meta.totals.min_combined_at) : t("acctledger.never_negative"))
        : (worst ? dmy(worst.min_balance_at) : t("acctledger.never_negative")),
      c: (multi ? meta.totals.min_combined : (worst ? worst.min_balance : 0)) < 0 ? T.red : T.grn,
    },
  ] : [];

  const inputS = { fontSize: 12, padding: "6px 9px", border: `1px solid ${T.b1}`, borderRadius: 6, background: T.surface, color: T.t1 };
  const chipS = (on) => ({
    fontSize: 11.5, fontWeight: 600, padding: "6px 12px", borderRadius: 20, cursor: "pointer",
    border: `1px solid ${on ? T.blu : T.b1}`, background: on ? T.blu : T.surface, color: on ? "#fff" : T.t2,
  });

  // Neeche wala div block hai, flex-column NAHI. Parent flex column hai; agar
  // ye bhi flex column hota to upar ke chaar panel flex item ban jaate aur
  // chhoti screen par apni content-height se neeche sikud jaate — cards, sehat
  // aur graph teeno ek-ek line me dab gaye the. `flex:1` phir bhi lagta hai
  // (wo parent ke liye hai), to scroll isi ke andar rehta hai.
  return (
    <>
    {importOpen && (
      <StatementImportWizard
        accounts={allAcc} initialAccountId={importOpen}
        onClose={() => { setImportOpen(null); load(); }} />
    )}
    <div style={{ flex: 1, overflow: "auto", paddingBottom: 20 }}>
      {/* Bank milaan — har khaate ka statement, farak, baaki kaam aur "Statement milao" ek jagah */}
      <StmtBatchPanel key={importOpen ? "o" : "c"} onChanged={load} accounts={allAcc} onImport={(id) => setImportOpen(id)} />
      {/* Khaate chuno — ek se zyada chuno to wo ek hi timeline par chalte hain */}
      <Panel style={{ marginBottom: 10 }}>
        <PHead title={t("finance.accounts")} action={
          <span style={{ fontSize: 11.5, color: T.t3, display: "flex", alignItems: "center", gap: 9 }}>
            <span>{t("acctledger.chosen_n", { n: selected.length, total: allAcc.length })}</span>
            {allAcc.length > 1 && (
              <button onClick={() => setSel(null)} style={{ border: "none", background: "none", color: T.blu, fontSize: 11.5, fontWeight: 600, cursor: "pointer" }}>
                {t("acctledger.select_all")}
              </button>
            )}
          </span>} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(212px,1fr))", gap: 8, padding: 12 }}>
          {allAcc.map((a) => {
            const on = selected.includes(a.id);
            return (
              <button key={a.id} onClick={() => toggle(a.id)} aria-pressed={on}
                style={{
                  textAlign: "left", cursor: "pointer", padding: "11px 13px", borderRadius: 8,
                  background: on ? T.surface : T.surfaceB, color: "inherit", font: "inherit",
                  border: `1px solid ${on ? T.blu : T.b1}`,
                  boxShadow: on ? `inset 3px 0 0 ${multi ? LINE_C[selected.indexOf(a.id) % LINE_C.length] : T.blu}` : "none",
                  opacity: on ? 1 : 0.62,
                }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 1 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
                  {a.is_primary && <Pill label={t("acctledger.primary")} c={T.blu} bg={T.bluL} />}
                </div>
                <div style={{ fontSize: 10.5, color: T.t4 }}>
                  {a.type === "cash" ? t("acctledger.cash_box") : (a.bank_name || t("acctledger.bank"))}
                  {a.account_number ? ` · ${a.account_number}` : ""} · {a.entries} {t("acctledger.entries_short")}
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: a.closing < 0 ? T.red : T.t1, marginTop: 7, letterSpacing: "-.3px" }}>{inr(a.closing)}</div>
                <div style={{ fontSize: 10.5, color: a.min_balance < 0 ? T.red : T.t4, marginTop: 1 }}>
                  {a.min_balance < 0
                    ? t("acctledger.dipped_to", { amt: inr(a.min_balance), date: dmy(a.min_balance_at) })
                    : (a.idle_days != null && a.idle_days >= 90
                      ? t("acctledger.idle_days", { n: a.idle_days })
                      : t("acctledger.never_negative"))}
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      <HealthPanel health={health} onShow={showThese} onPickAccount={pickAccount} onReload={reloadHealth} role={myRole} />

      <AskBox />

      {/* Graph */}
      <Panel style={{ marginBottom: 10 }}>
        <PHead title={t("acctledger.month_end_balance")} action={
          meta && <span style={{ fontSize: 11.5, color: T.t3 }}>{t("acctledger.months_n", { n: meta.months.length })}</span>} />
        <div style={{ paddingTop: 12 }}>
          {meta && <BalanceChart months={meta.months} accounts={accounts} selected={selected} />}
        </div>
      </Panel>

      {/* Stat strip */}
      {!!stats.length && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(158px,1fr))", gap: 8, marginBottom: 10 }}>
          {stats.map((s) => (
            <div key={s.l} style={{ padding: "12px 14px", background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 8, borderTop: `3px solid ${s.c}` }}>
              <div style={{ fontSize: 9.5, color: T.t3, fontWeight: 700, letterSpacing: ".6px", textTransform: "uppercase", marginBottom: 4 }}>{s.l}</div>
              <div style={{ fontSize: 19, fontWeight: 700, color: T.t1, lineHeight: 1, letterSpacing: "-.4px" }}>{s.v}</div>
              {s.note && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 4 }}>{s.note}</div>}
            </div>
          ))}
        </div>
      )}

      {/* Ledger */}
      <Panel style={{ scrollMarginTop: 8 }}>
        <div ref={ledgerRef} />
        <PHead title={t("acctledger.full_ledger")} action={
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span style={{ fontSize: 11.5, color: T.t3 }}>
              {meta ? t("acctledger.entries_n", { n: meta.filtered.count }) : ""}
            </span>
            {/* Khaate ka ledger = Financial Reports data — CSV = uska EXPORT (5 Oct 2026) */}
            {can("Financial Reports", "export") && <button onClick={exportCsv} disabled={!rows.length}
              style={{ border: `1px solid ${T.b2}`, background: T.surface, color: rows.length ? T.t2 : T.t4, fontSize: 11.5, fontWeight: 600, padding: "4px 10px", borderRadius: 6, cursor: rows.length ? "pointer" : "default" }}>
              {t("acctledger.export_csv")}
            </button>}
            <button onClick={load} style={{ border: "none", background: "none", color: T.blu, fontSize: 11.5, fontWeight: 600, cursor: "pointer" }}>
              {t("common.refresh")}
            </button>
          </div>} />

        {/* Sehat panel se aayi hui chunaav-patti */}
        {pick && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 16px", background: T.bluL, borderBottom: `1px solid ${T.bluM}` }}>
            <span style={{ fontSize: 12.5, color: T.blu, fontWeight: 600, minWidth: 0 }}>
              {t("acctledger.pick_active", { label: pick.label, n: meta ? meta.filtered.count : pick.ids.length })}
            </span>
            <button onClick={() => setPick(null)}
              style={{ marginLeft: "auto", flexShrink: 0, border: `1px solid ${T.blu}`, background: T.surface, color: T.blu, fontSize: 11.5, fontWeight: 600, padding: "4px 11px", borderRadius: 6, cursor: "pointer" }}>
              {t("acctledger.pick_clear")}
            </button>
          </div>
        )}

        {/* Chhanni */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7, alignItems: "center", padding: "10px 16px", borderBottom: `1px solid ${T.b1}`, background: T.surfaceB }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("acctledger.search_ph")}
            aria-label={t("acctledger.search_ph")} style={{ ...inputS, flex: "1 1 230px", minWidth: 170 }} />
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("acctledger.from_date")} style={inputS} />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("acctledger.to_date")} style={inputS} />
          <PickSelect value={type} onChange={(e) => setType(e.target.value)} aria-label={t("acctledger.type")} style={inputS}>
            <option value="">{t("acctledger.all_types")}</option>
            {types.map((x) => <option key={x} value={x}>{x.replace(/_/g, " ")}</option>)}
          </PickSelect>
          <button onClick={() => setDir(dir === "in" ? "" : "in")} style={chipS(dir === "in")}>{t("acctledger.only_in")}</button>
          <button onClick={() => setDir(dir === "out" ? "" : "out")} style={chipS(dir === "out")}>{t("acctledger.only_out")}</button>
          <button onClick={() => setBig(!big)} style={chipS(big)}>{t("acctledger.big_only")}</button>
        </div>

        <div style={{ padding: "7px 16px", fontSize: 11, color: T.t4, borderBottom: `1px solid ${T.b1}` }}>
          {t("acctledger.row_hint")}
        </div>

        {/* Table */}
        <div className="gbf-box" style={{ overflowX: "auto" }}>
          <div style={{ minWidth: multi ? 900 : 720 }}>
            <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: GRID, padding: "7px 16px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}` }}>
              {heads.map((h, i) => (
                <span key={h} style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".6px", textAlign: i >= (multi ? 4 : 3) ? "right" : "left" }}>{h}</span>
              ))}
            </div>

            {err && <div style={{ padding: "16px", fontSize: 12.5, color: T.red }}>{err}</div>}
            {busy && !rows.length && <div style={{ padding: "34px 16px", textAlign: "center", fontSize: 12.5, color: T.t4 }}>{t("common.loading")}</div>}
            {!busy && !rows.length && !err && <div style={{ padding: "34px 16px", textAlign: "center", fontSize: 12.5, color: T.t4 }}>{t("acctledger.no_rows")}</div>}

            {rows.slice(0, shown).map((r) => {
              const isOpen = openId === r.id;
              const sub = [r.description, (r.note && r.note !== r.description) ? r.note : null, r.project].filter(Boolean).join(" · ");
              return (
                <div key={r.id}>
                  <div onClick={() => setOpenId(isOpen ? null : r.id)} role="button" tabIndex={0}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenId(isOpen ? null : r.id); } }}
                    style={{
                      display: "grid", gridTemplateColumns: GRID, padding: "8px 16px", cursor: "pointer",
                      borderBottom: `1px solid ${T.b1}`, background: isOpen ? T.surfaceB : T.surface,
                      boxShadow: Math.abs(r.movement) >= 100000 ? `inset 3px 0 0 ${T.amb}` : "none",
                      alignItems: "start",
                    }}>
                    <span style={{ fontSize: 11.5, color: T.t3, whiteSpace: "nowrap" }}>{dmy(r.date)}</span>
                    {multi && <span style={{ fontSize: 10.5, color: T.t2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: 6 }}>{r.account_name}</span>}
                    <span><Pill label={r.type.replace(/_/g, " ")}
                      c={r.movement > 0 ? T.grn : T.red} bg={r.movement > 0 ? T.grnL : T.redL} /></span>
                    <span style={{ minWidth: 0, paddingRight: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: T.t1 }}>{r.party || "—"}</span>
                      {r.is_staff_party ? <span style={{ marginLeft: 5, fontSize: 9, fontWeight: 700, color: T.pur }}>{" "}{t("acctledger.staff")}</span> : null}
                      {sub && <span style={{ display: "block", fontSize: 11, color: T.t4, lineHeight: 1.4, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</span>}
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: T.grn, textAlign: "right", whiteSpace: "nowrap" }}>{r.movement > 0 ? inr(r.movement) : ""}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: T.red, textAlign: "right", whiteSpace: "nowrap" }}>{r.movement < 0 ? inr(-r.movement) : ""}</span>
                    {/* balance null = ye row kisi khaate se judi hi nahi, isliye
                        uska running balance hota hi nahi. "₹0" likhna jhooth
                        hoga — wahi to iski shikayat hai ki paisa kahin se
                        ghata hi nahi. */}
                    <span style={{ fontSize: 12, color: r.balance == null ? T.t4 : (r.balance < 0 ? T.red : T.t2), fontWeight: r.balance < 0 ? 700 : 500, textAlign: "right", whiteSpace: "nowrap" }}>
                      {r.balance == null ? "—" : inr(r.balance)}
                    </span>
                    {multi && <span style={{ fontSize: 12.5, color: r.combined_balance == null ? T.t4 : (r.combined_balance < 0 ? T.red : T.t1), fontWeight: 600, textAlign: "right", whiteSpace: "nowrap" }}>
                      {r.combined_balance == null ? "—" : inr(r.combined_balance)}
                    </span>}
                  </div>
                  {isOpen && <RowDetail row={r} showCombined={multi} />}
                </div>
              );
            })}
          </div>
        </div>

        {rows.length > shown && (
          <button onClick={() => setShown(shown + PAGE)}
            style={{ display: "block", width: "100%", padding: "11px", border: "none", borderTop: `1px solid ${T.b1}`, background: T.surface, color: T.blu, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
            {t("acctledger.load_more", { n: Math.min(PAGE, rows.length - shown), left: rows.length - shown })}
          </button>
        )}
        {meta && meta.has_more && rows.length <= shown && (
          <div style={{ padding: "10px 16px", fontSize: 11.5, color: T.amb, background: T.ambL, borderTop: `1px solid ${T.b1}` }}>
            {t("acctledger.capped")}
          </div>
        )}
      </Panel>
    </div>
    </>
  );
}

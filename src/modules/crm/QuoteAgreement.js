// ════════════════════════════════════════════════════════════════
// Package Quote → Agreement (15 Dec 2026, Prafull)
//
// 1. "Is client ke badlaav" — standard package se is quote me kya alag hai
//    (rate, spec, brand, nayi / hati line). Admin chahe to chuni hui baatein
//    "Package me bhi lagao" → package ka naya version (dusre client ke liye bhi).
// 2. "Project ka agreement banao" — lead ka project pehle se bana / juda par
//    quote us se juda nahi (Ajay ji wala case) → quote Accepted + project ka
//    Agreement; chaho to project ke maujooda estimate se bhi juda.
// 3. Amendment — accept ho chuke quote ki nayi copy (…/A1). Copy aam draft jaisi
//    badalti hai (haath + AI). "Client ne maan liya" par lagti hai; asli agreement
//    waisa hi rehta hai. Estimate apne aap NAHI badalta — Estimate walon ko ghanti.
// Server: gb-backend routes/sales-quote-agreement.js
// ════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useState } from "react";
import api from "../../config/api";
import { t } from "../../i18n";
import PickSelect from "../../components/PickSelect";
import { T, btn, chip, card, inp, Sheet, ErrBox, Spinner } from "./pkgUi";
import { fmtD, inr, openPdfPath } from "./pkgUtil";
import { QBASE, ask, rupee } from "./quoteUtil";

// Quote ke badlaav (+ amendment ka farq) — Save ke baad taaza
export function useQuoteChanges(q) {
  const [st, setSt] = useState(null);
  const id = q && q.id, seq = q && q.edit_seq, bv = q && q.base_version_id, status = q && q.status;
  const load = useCallback(async () => {
    if (!id) return;
    const r = await api.get(`${QBASE}/${id}/changes`).catch(() => null);
    setSt(r && r.success ? r.data : { rows: [], failed: true });
  }, [id]);
  useEffect(() => { load(); }, [load, seq, bv, status]);
  return [st, load];
}

const FIELD = { qty: "sales_quote_ui.ag_f_qty", rate: "sales_quote_ui.ag_f_rate", description: "sales_quote_ui.ag_f_name", unit: "sales_quote_ui.ag_f_unit" };
function showV(r, v) {
  if (v == null || v === "") return "—";
  if (/\.rate$/.test(String(r.path || "")) && Number.isFinite(Number(v))) return rupee(v);
  if (r.field === "qty" && Number.isFinite(Number(v))) return inr(v) + (r.unit ? " " + r.unit : "");
  return String(v);
}

function Rows({ rows, headA, headB, pick, onPick, testid }) {
  const cols = (pick ? "26px " : "") + "minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)";
  return (
    <div data-testid={testid} style={{ border: "1px solid " + T.b1, borderRadius: 10, overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 8, padding: "6px 10px", background: T.surfaceB, borderBottom: "1px solid " + T.b1,
        fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".3px" }}>
        {pick ? <span /> : null}<span>{t("sales_quote_ui.ag_col_item")}</span><span>{headA}</span><span>{headB}</span>
      </div>
      {rows.map((r, i) => {
        const f = r.field && FIELD[r.field] ? " — " + t(FIELD[r.field]) : "";
        const tag = r.change === "only_b" ? t("sales_quote_ui.ag_tag_new") : r.change === "only_a" ? t("sales_quote_ui.ag_tag_removed") : "";
        const can = pick && r.promotable;
        return (
          <div key={(r.path || "") + i} style={{ display: "grid", gridTemplateColumns: cols, gap: 8, padding: "7px 10px", fontSize: 12, alignItems: "start",
            borderBottom: i < rows.length - 1 ? "1px solid " + T.b1 : "none", background: r.is_price ? "#FAFAFF" : T.surface }}>
            {pick ? (
              <input type="checkbox" aria-label={r.label} disabled={!can} checked={!!(can && pick.has(r.path))} title={can ? "" : t("sales_quote_ui.ag_not_promotable")}
                onChange={() => onPick(r.path)} data-testid={"ag-pick-" + i} style={{ marginTop: 2 }} />
            ) : null}
            <div style={{ minWidth: 0 }}>
              {r.area ? <div style={{ fontSize: 10.5, color: T.t4, overflowWrap: "anywhere" }}>{r.area}</div> : null}
              <div style={{ fontWeight: 700, color: T.t1, overflowWrap: "anywhere" }}>
                {r.is_price ? <span title={t("sales_quote_ui.ag_price_row")} style={{ color: "#4B45C4", marginRight: 4 }}>₹</span> : null}
                {(r.label || "") + (r.field === "new" || r.field === "removed" ? "" : f)}
                {tag ? <span style={{ ...chip(T.sltL, T.slt), marginLeft: 6, fontSize: 10 }}>{tag}</span> : null}
              </div>
            </div>
            <div style={{ color: T.t3, overflowWrap: "anywhere", textDecoration: r.change === "only_a" ? "line-through" : "none" }}>{r.kind === "schedule" ? t("sales_quote_ui.ag_sched_changed") : showV(r, r.a)}</div>
            <div style={{ color: T.t1, fontWeight: 600, overflowWrap: "anywhere" }}>{r.kind === "schedule" ? "" : showV(r, r.b)}</div>
          </div>
        );
      })}
    </div>
  );
}

// ── 1. Is client ke badlaav + "Package me bhi lagao" ──
export function ClientChangesCard({ q, data, dirty, onReload }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(() => new Set());
  const [dry, setDry] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const rows = (data && data.rows) || [];
  if (!data || data.failed || !rows.length) return null;
  const canPromote = !!data.can_promote && rows.some((r) => r.promotable);
  const toggle = (p) => setPick((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const tryPromote = async () => {
    setBusy(true); setErr("");
    const r = await api.post(`${QBASE}/${q.id}/promote`, { paths: [...pick], dry_run: true });
    setBusy(false);
    if (r && r.success && r.data) setDry(r.data);
    else window.toast?.error?.((r && r.message) || t("sales_quote_ui.save_failed"));
  };
  const promote = async () => {
    setBusy(true); setErr("");
    const r = await api.post(`${QBASE}/${q.id}/promote`, { paths: [...pick] }, { timeoutMs: 30000 });
    setBusy(false);
    if (r && r.success && r.data) {
      window.toast?.success?.(t("sales_quote_ui.ag_promoted", { pkg: r.data.package.name, v: r.data.package.version_no, n: r.data.applied }));
      setDry(null); setPick(new Set());
      onReload && onReload();
      return;
    }
    setErr((r && r.message) || t("sales_quote_ui.save_failed"));
  };
  const pkgV = data.base ? "v" + data.base.version_no : "";
  return (
    <div style={{ ...card, marginBottom: 12 }} data-testid="qt-client-changes">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="ag-changes-toggle"
        style={{ display: "flex", width: "100%", alignItems: "center", gap: 8, background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14.5, fontWeight: 800, color: T.t1 }}>{t("sales_quote_ui.ag_changes_title", { n: rows.length })}</div>
          <div style={{ fontSize: 12, color: T.t3, marginTop: 2, lineHeight: 1.45 }}>{t("sales_quote_ui.ag_changes_hint", { pkg: (data.package && data.package.name) || "", v: pkgV })}</div>
        </div>
        <span style={{ fontSize: 13, color: T.t3 }}>{open ? "▲" : "▼"}</span>
      </button>
      {open ? (
        <div style={{ marginTop: 10 }}>
          {dirty ? <ErrBox tone="amber">{t("sales_quote_ui.ag_save_first_list")}</ErrBox> : null}
          <Rows rows={rows} headA={t("sales_quote_ui.ag_col_pkg", { v: pkgV })} headB={t("sales_quote_ui.ag_col_client")}
            pick={canPromote ? pick : null} onPick={toggle} testid="ag-changes-rows" />
          {canPromote ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
              <div style={{ flex: "1 1 240px", fontSize: 11.5, color: T.t3, lineHeight: 1.45 }}>{t("sales_quote_ui.ag_promote_hint")}</div>
              <button type="button" disabled={!pick.size || busy || dirty} onClick={tryPromote} data-testid="ag-promote" style={btn("soft", !pick.size || busy || dirty)}>
                {busy && !dry ? <Spinner size={13} /> : "⬆"} {t("sales_quote_ui.ag_promote_btn", { n: pick.size })}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {dry ? (
        <Sheet heading={t("sales_quote_ui.ag_promote_title", { pkg: dry.package.name, v: dry.package.version_no })} onClose={() => !busy && setDry(null)}
          footer={<>
            <button type="button" onClick={() => setDry(null)} disabled={busy} style={btn()}>{t("sales_quote_ui.cancel")}</button>
            <button type="button" onClick={promote} disabled={busy || !dry.fit} data-testid="ag-promote-go" style={btn("primary", busy || !dry.fit)}>
              {busy ? <Spinner size={13} color="white" /> : null} {t("sales_quote_ui.ag_promote_go", { v: Number(dry.package.version_no) + 1 })}
            </button>
          </>}>
          <div style={{ fontSize: 12.5, color: T.t2, marginBottom: 10, lineHeight: 1.5 }}>{t("sales_quote_ui.ag_promote_intro")}</div>
          {!dry.same_base ? <ErrBox tone="amber">{t("sales_quote_ui.ag_promote_moved")}</ErrBox> : null}
          {dry.ops.map((o) => (
            <div key={o.i} style={{ padding: "7px 0", borderTop: "1px solid " + T.b1, fontSize: 12.5 }}>
              <div style={{ fontWeight: 700, color: o.ok ? T.t1 : T.t4 }}>{o.ok ? "✓ " : "✗ "}{o.label || o.path}</div>
              {o.ok ? (
                <div style={{ color: T.t3, overflowWrap: "anywhere" }}>{o.op === "add" ? t("sales_quote_ui.ag_op_add") : (String(o.old == null ? "—" : o.old) + " → " + String(o.value == null ? "—" : o.value))}</div>
              ) : <div style={{ color: T.amb }}>{t("sales_quote_ui.ag_op_skip")}</div>}
            </div>
          ))}
          <ErrBox>{err}</ErrBox>
        </Sheet>
      ) : null}
    </div>
  );
}

// ── 2. Project ka agreement banao ──
export function AgreementSheet({ q, onClose, onDone }) {
  const [dry, setDry] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [est, setEst] = useState("");
  useEffect(() => {
    let alive = true;
    api.post(`${QBASE}/${q.id}/agreement`, { dry_run: true }).then((r) => {
      if (!alive) return;
      if (r && r.success && r.data) {
        setDry(r.data);
        const free = (r.data.estimates || []).filter((e) => !e.used);
        if (!r.data.estimate_id && free.length === 1) setEst(String(free[0].id));
      } else setErr((r && r.message) || t("sales_quote_ui.save_failed"));
    }).catch(() => alive && setErr(t("sales_quote_ui.save_failed")));
    return () => { alive = false; };
  }, [q.id]);
  const go = async () => {
    setBusy(true); setErr("");
    const r = await api.post(`${QBASE}/${q.id}/agreement`, est ? { estimate_id: Number(est) } : {}, { timeoutMs: 30000 });
    setBusy(false);
    if (r && r.success && r.data) { window.toast?.success?.(t("sales_quote_ui.ag_made", { name: (dry && dry.project.name) || "" })); onDone(r.data); return; }
    setErr((r && r.message) || t("sales_quote_ui.save_failed"));
  };
  const free = ((dry && dry.estimates) || []).filter((e) => !e.used);
  const used = ((dry && dry.estimates) || []).filter((e) => e.used);
  return (
    <Sheet heading={t("sales_quote_ui.ag_sheet_title")} subline={q.quote_no} onClose={() => !busy && onClose()}
      footer={<>
        <button type="button" onClick={onClose} disabled={busy} style={btn()}>{t("sales_quote_ui.cancel")}</button>
        <button type="button" onClick={go} disabled={busy || !dry} data-testid="ag-make-go" style={btn("green", busy || !dry)}>
          {busy ? <Spinner size={13} color="white" /> : null} {t("sales_quote_ui.ag_make_btn")}
        </button>
      </>}>
      {!dry && !err ? <div style={{ padding: 10, textAlign: "center" }}><Spinner /></div> : null}
      {dry ? (
        <div>
          <div style={{ fontSize: 12.5, color: T.t2, lineHeight: 1.5, marginBottom: 10 }}>
            {t("sales_quote_ui.ag_sheet_intro", { name: dry.project.name, total: inr(dry.total) })}
          </div>
          {dry.need_accept ? <ErrBox tone="amber">{t("sales_quote_ui.ag_will_accept")}</ErrBox> : null}
          {dry.estimate_id ? (
            <div style={{ fontSize: 12.5, color: T.grn, fontWeight: 700, marginBottom: 8 }}>✓ {t("sales_quote_ui.ag_est_already")}</div>
          ) : (dry.estimates || []).length ? (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".3px", marginBottom: 4 }}>{t("sales_quote_ui.ag_est_label")}</div>
              <PickSelect value={est} onChange={(e) => setEst(e.target.value)} data-testid="ag-est" style={inp}>
                <option value="">{t("sales_quote_ui.ag_est_none")}</option>
                {free.map((e) => <option key={e.id} value={String(e.id)}>{e.estimate_no + " · " + rupee(e.total_value) + (e.remark ? " · " + e.remark : "")}</option>)}
              </PickSelect>
              <div style={{ fontSize: 11.5, color: T.t3, marginTop: 4, lineHeight: 1.45 }}>{t("sales_quote_ui.ag_est_hint")}</div>
              {used.length ? <div style={{ fontSize: 11.5, color: T.t4, marginTop: 4 }}>{t("sales_quote_ui.ag_est_used", { list: used.map((e) => e.estimate_no).join(", ") })}</div> : null}
            </div>
          ) : <div style={{ fontSize: 12, color: T.t3, marginBottom: 8 }}>{t("sales_quote_ui.ag_est_nothing")}</div>}
        </div>
      ) : null}
      <ErrBox>{err}</ErrBox>
    </Sheet>
  );
}

function priceLine(a) {
  if (a.delta == null || a.total_before == null) return "";
  if (a.delta === 0) return t("sales_quote_ui.ag_price_same", { total: inr(a.total_after) });
  return t(a.delta > 0 ? "sales_quote_ui.ag_price_up" : "sales_quote_ui.ag_price_down", { amt: inr(Math.abs(a.delta)), before: inr(a.total_before), after: inr(a.total_after) });
}
const amendPdf = async (quoteId) => {
  try { await openPdfPath(`${QBASE}/${quoteId}/amendment-pdf`); } catch (e) { window.toast?.error?.(t("sales_quote_ui.pdf_failed"), e && e.message); }
};

// ── 3a. Amendment ki draft copy: kya badla + "Client ne maan liya" ──
export function AmendDraftPanel({ q, data, dirty, canAccept, onConfirmed }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const am = q.amendment;
  const d = data && data.amend;
  const rows = (d && d.rows) || [];
  const confirm = async () => {
    if (!reason.trim()) { setErr(t("sales_quote_ui.ag_reason_needed")); return; }
    if (!(await ask(t("sales_quote_ui.ag_confirm_ask", { n: am.amend_no, no: am.from_quote_no || "" })))) return;
    setBusy(true); setErr("");
    const r = await api.post(`${QBASE}/${q.id}/amend/confirm`, { reason: reason.trim() }, { timeoutMs: 30000 });
    setBusy(false);
    if (r && r.success && r.data) { window.toast?.success?.(t("sales_quote_ui.ag_confirmed", { n: am.amend_no })); onConfirmed(r.data); return; }
    setErr((r && r.message) || t("sales_quote_ui.save_failed"));
  };
  return (
    <div style={{ ...card, marginBottom: 12, borderColor: "#C7C4F2", background: "#FAFAFF" }} data-testid="qt-amend-draft">
      <div style={{ fontSize: 14.5, fontWeight: 800, color: "#4B45C4" }}>{t("sales_quote_ui.ag_draft_title", { n: am.amend_no })}</div>
      <div style={{ fontSize: 12, color: T.t2, marginTop: 3, lineHeight: 1.5 }}>{t("sales_quote_ui.ag_draft_hint", { no: am.from_quote_no || "" })}</div>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: T.t1, margin: "12px 0 6px" }}>{t("sales_quote_ui.ag_what_changed", { n: rows.length })}</div>
      {dirty ? <ErrBox tone="amber">{t("sales_quote_ui.ag_save_first_list")}</ErrBox> : null}
      {rows.length ? (
        <Rows rows={rows} headA={t("sales_quote_ui.ag_col_before")} headB={t("sales_quote_ui.ag_col_after")} testid="ag-amend-rows" />
      ) : <div style={{ fontSize: 12, color: T.t3 }}>{t("sales_quote_ui.ag_nothing_yet")}</div>}
      {rows.length && d ? (
        <div data-testid="ag-amend-price" style={{ marginTop: 8, padding: "7px 10px", borderRadius: 8, background: d.delta === 0 ? T.grnL : "#F1F0FF", borderLeft: "3px solid " + (d.delta === 0 ? T.grn : "#4B45C4"), fontSize: 12.5, color: T.t1 }}>
          <b>{t("sales_quote_ui.ag_price")}:</b> {priceLine(d)}
        </div>
      ) : null}
      {canAccept ? (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".3px", marginBottom: 4 }}>{t("sales_quote_ui.ag_reason")}</div>
          <textarea value={reason} onChange={(e) => { setReason(e.target.value); setErr(""); }} rows={2} maxLength={1000} name="amend_reason" data-testid="ag-reason"
            placeholder={t("sales_quote_ui.ag_reason_ph")} style={{ ...inp, resize: "vertical", minHeight: 56 }} />
          <ErrBox>{err}</ErrBox>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end", marginTop: 8 }}>
            <button type="button" disabled={dirty || !rows.length || busy} onClick={() => amendPdf(q.id)} style={btn("plain", dirty || !rows.length || busy)} data-testid="ag-amend-pdf">📄 {t("sales_quote_ui.ag_amend_pdf")}</button>
            <button type="button" disabled={dirty || !rows.length || busy} onClick={confirm} style={btn("green", dirty || !rows.length || busy)} data-testid="ag-confirm">
              {busy ? <Spinner size={13} color="white" /> : "✓"} {t("sales_quote_ui.ag_confirm_btn")}
            </button>
          </div>
        </div>
      ) : <div style={{ fontSize: 11.5, color: T.t4, marginTop: 10 }}>{t("sales_quote_ui.ag_confirm_perm")}</div>}
    </div>
  );
}

// ── 3b. Pakke amendment ki list (accept wale quote par) ──
export function AmendmentsCard({ q }) {
  const list = q.amendments || [];
  if (!list.length) return null;
  return (
    <div style={{ ...card, marginBottom: 12 }} data-testid="qt-amendments">
      <div style={{ fontSize: 14.5, fontWeight: 800, color: T.t1, marginBottom: 8 }}>{t("sales_quote_ui.ag_amends_title", { n: list.length })}</div>
      {[...list].reverse().map((a) => (
        <div key={a.id} style={{ borderTop: "1px solid " + T.b1, padding: "8px 0", display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#4B45C4" }}>A{a.amend_no} <span style={{ fontSize: 11.5, fontWeight: 400, color: T.t3 }}>· {fmtD(a.confirmed_at)} · {a.quote_no}{a.confirmed_by_name ? " · " + a.confirmed_by_name : ""}</span></div>
            {a.reason ? <div style={{ fontSize: 12, color: T.t2, marginTop: 2, overflowWrap: "anywhere" }}>{a.reason}</div> : null}
            <div style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>{t("sales_quote_ui.ag_n_changes", { n: a.changes })} · {priceLine(a)}</div>
          </div>
          <button type="button" onClick={() => amendPdf(a.quote_id)} style={btn("plain")}>📄 {t("sales_quote_ui.ag_amend_pdf")}</button>
        </div>
      ))}
    </div>
  );
}

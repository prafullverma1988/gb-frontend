// ════════════════════════════════════════════════════════════════
// Project ka Agreement (15 Dec 2026, Prafull)
//
// "Quotation project ke Files → Agreement me save hona chahiye … ek brief section me
//  poora data easily dikhe — kaun sa material kis rate ka aur kya-kya karna hai,
//  kaam karane wale supervisor / engineer ke liye zaroori."
//
// Agreement = CRM ka Package Quote jo is project se juda hai. Server (gb-backend
// routes/project-agreement.js) hamesha taaza quote se banata hai:
//   GET  /projects/:id/agreement                          brief + is client ke badlaav + amendment
//   GET  /projects/:id/agreement/pdf?quote_id=            poora quotation PDF
//   GET  /projects/:id/agreement/amendments/:aid/pdf      Amendment ka patra
//   POST /projects/:id/agreement/amendments/:aid/checked  "Estimate dekh liya"
// Paisa (rate, rakam, total, payment schedule) server sirf Estimate view wale ko bhejta hai;
// specification, brand aur material allowance sabko.
//
// Yahan: AgreementCard (Overview), AgreementView (poora), EstimateAmendNotice
// (Estimate tab ki patti), openAgreementDoc (Files ki entry kholna).
// ════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useState } from "react";
import api, { API_BASE, getToken } from "../../config/api";
import { getLang, t } from "../../i18n";
import { T } from "../shared/tokens";

const IND = "#4B45C4";
const FONT = "'Segoe UI',system-ui,sans-serif";
const inr = (n) => (n == null || n === "" || !Number.isFinite(Number(n)) ? "" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
const rupee = (n) => (n == null || n === "" || !Number.isFinite(Number(n)) ? "—" : "₹" + inr(n));
const dmy = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
};
const btn = (kind) => ({
  padding: "7px 12px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
  border: "1px solid " + (kind === "primary" ? IND : kind === "amber" ? T.ambM : T.b1),
  background: kind === "primary" ? IND : kind === "amber" ? T.ambL : T.surface,
  color: kind === "primary" ? "#fff" : kind === "amber" ? "#92400E" : T.t2,
});

// PDF login ke saath (blob) — popup blocker: click ke andar hi khaali tab
async function openPdf(path) {
  let w = null;
  try { w = window.open("", "_blank"); } catch (_) { w = null; }
  try {
    const res = await fetch(`${API_BASE}${path}`, { headers: { ...(getToken() ? { Authorization: "Bearer " + getToken() } : {}), "X-Lang": getLang() } });
    if (!res.ok) {
      let msg = "";
      try { msg = (await res.json()).message || ""; } catch (_) { msg = ""; }
      throw new Error(msg || String(res.status));
    }
    const url = URL.createObjectURL(await res.blob());
    if (w && !w.closed) w.location.href = url;
    else { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) {
    if (w && !w.closed) { try { w.close(); } catch (_) { /* */ } }
    window.toast?.error?.(t("project_agreement.pdf_failed"), e && e.message);
  }
}
const quotePdf = (pid, quoteId) => openPdf(`/projects/${pid}/agreement/pdf${quoteId ? "?quote_id=" + quoteId : ""}`);
const amendPdf = (pid, aid) => openPdf(`/projects/${pid}/agreement/amendments/${aid}/pdf`);

// Files tab ki apne aap wali entry (source "agreement")
export function openAgreementDoc(pid, doc) {
  const a = (doc && doc.agreement) || {};
  if (a.kind === "amendment") return amendPdf(pid, a.amend_id);
  return quotePdf(pid, a.quote_id);
}

function useAgreement(pid) {
  const [st, setSt] = useState({ loading: true, data: null, failed: false });
  const load = useCallback(async () => {
    if (!pid) return;
    const r = await api.get(`/projects/${pid}/agreement`).catch(() => null);
    setSt(r && r.success ? { loading: false, data: r.data, failed: false } : { loading: false, data: null, failed: true });
  }, [pid]);
  useEffect(() => { load(); }, [load]);
  return [st, load];
}

async function markChecked(pid, a) {
  const r = await api.post(`/projects/${pid}/agreement/amendments/${a.id}/checked`, {});
  if (r && r.success) { window.toast?.success?.(t("project_agreement.checked_ok")); return true; }
  window.toast?.error?.((r && r.message) || t("project_agreement.save_failed"));
  return false;
}

// Badlaav ki ek value — rate wali line par ₹
const FIELD_KEY = { qty: "f_qty", rate: "f_rate", description: "f_name", unit: "f_unit", new: "f_new", removed: "f_removed" };
function showV(r, v) {
  if (v == null || v === "") return "—";
  if (/\.rate$/.test(String(r.path || "")) && Number.isFinite(Number(v))) return rupee(v);
  if (r.field === "qty" && Number.isFinite(Number(v))) return inr(v) + (r.unit ? " " + r.unit : "");
  return String(v);
}
function rowLabel(r) {
  const f = r.field && FIELD_KEY[r.field] ? t("project_agreement." + FIELD_KEY[r.field]) : "";
  return { area: r.area || "", label: (r.label || "") + (f && r.field !== "new" && r.field !== "removed" ? " — " + f : "") };
}

function ChangeTable({ rows, headA, headB, testid }) {
  if (!rows || !rows.length) return null;
  return (
    <div style={{ border: "1px solid " + T.b1, borderRadius: 10, overflow: "hidden" }} data-testid={testid}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)", background: T.surfaceB, borderBottom: "1px solid " + T.b1,
        fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", padding: "6px 10px", gap: 8 }}>
        <span>{t("project_agreement.col_item")}</span><span>{headA}</span><span>{headB}</span>
      </div>
      {rows.map((r, i) => {
        const L = rowLabel(r);
        const tag = r.change === "only_b" ? t("project_agreement.tag_new") : r.change === "only_a" ? t("project_agreement.tag_removed") : "";
        return (
          <div key={(r.path || "") + i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)", gap: 8, padding: "7px 10px",
            borderBottom: i < rows.length - 1 ? "1px solid " + T.b1 : "none", fontSize: 12, alignItems: "start", background: r.is_price ? "#FAFAFF" : T.surface }}>
            <div style={{ minWidth: 0 }}>
              {L.area ? <div style={{ fontSize: 10.5, color: T.t4, overflowWrap: "anywhere" }}>{L.area}</div> : null}
              <div style={{ fontWeight: 700, color: T.t1, overflowWrap: "anywhere" }}>
                {L.label}{tag ? <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: T.slt, background: T.surfaceB, border: "1px solid " + T.b1, borderRadius: 10, padding: "0 6px" }}>{tag}</span> : null}
              </div>
            </div>
            <div style={{ color: T.t3, overflowWrap: "anywhere", textDecoration: r.change === "only_a" ? "line-through" : "none" }}>{r.kind === "schedule" ? t("project_agreement.sched_changed") : showV(r, r.a)}</div>
            <div style={{ color: T.t1, fontWeight: 600, overflowWrap: "anywhere" }}>{r.kind === "schedule" ? "" : showV(r, r.b)}</div>
          </div>
        );
      })}
    </div>
  );
}

function priceText(a, money) {
  if (a.price_same) return t("project_agreement.price_same");
  if (!money || a.delta == null) return t("project_agreement.price_changed");
  const k = a.delta > 0 ? "price_up" : "price_down";
  return t("project_agreement." + k, { amt: inr(Math.abs(a.delta)), before: inr(a.total_before), after: inr(a.total_after) });
}

function AmendmentBlock({ pid, a, data, onChecked }) {
  const [busy, setBusy] = useState(false);
  const check = async () => { setBusy(true); const ok = await markChecked(pid, a); setBusy(false); if (ok) onChecked(); };
  return (
    <div data-testid={"pa-amend-" + a.amend_no} style={{ border: "1px solid " + T.b1, borderRadius: 12, padding: 12, background: T.surface }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        <b style={{ fontSize: 13.5, color: IND }}>{t("project_agreement.amend_head", { n: a.amend_no, date: dmy(a.confirmed_at) })}</b>
        <span style={{ fontSize: 11, color: T.t4 }}>{a.quote_no}{a.confirmed_by_name ? " · " + a.confirmed_by_name : ""}</span>
        <div style={{ flex: 1 }} />
        {data.can_pdf ? <button type="button" style={btn()} onClick={() => amendPdf(pid, a.id)}>📄 {t("project_agreement.amend_pdf")}</button> : null}
      </div>
      {a.reason ? <div style={{ fontSize: 12.5, color: T.t2, marginBottom: 8, lineHeight: 1.45 }}><b>{t("project_agreement.reason")}:</b> {a.reason}</div> : null}
      <ChangeTable rows={a.rows} headA={t("project_agreement.col_before")} headB={t("project_agreement.col_after")} testid={"pa-amend-rows-" + a.amend_no} />
      <div style={{ marginTop: 8, padding: "7px 10px", borderRadius: 8, background: a.price_same ? T.grnL : "#F1F0FF", borderLeft: "3px solid " + (a.price_same ? T.grn : IND), fontSize: 12.5, color: T.t1 }}>
        <b>{t("project_agreement.price")}:</b> {priceText(a, data.can_money)}
      </div>
      {a.est_pending && (data.can_check || data.can_money) ? (
        <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "8px 10px", borderRadius: 8, background: T.ambL, border: "1px solid " + T.ambM }}>
          <span style={{ flex: "1 1 220px", fontSize: 12, color: "#92400E" }}>⚠ {t("project_agreement.est_pending_one")}</span>
          {data.can_check ? <button type="button" data-testid={"pa-checked-" + a.amend_no} disabled={busy} style={btn("amber")} onClick={check}>{busy ? "…" : "✓ " + t("project_agreement.checked_btn")}</button> : null}
        </div>
      ) : null}
    </div>
  );
}

function SpecBlock({ b }) {
  if (b.type === "kv") {
    return (
      <div style={{ border: "1px solid " + T.b1, borderRadius: 10, overflow: "hidden", marginBottom: 8 }}>
        {b.heading ? <div style={{ padding: "6px 10px", background: T.surfaceB, fontSize: 12, fontWeight: 700, color: T.t2, borderBottom: "1px solid " + T.b1 }}>{b.heading}</div> : null}
        {b.rows.map((r, i) => (
          <div key={r.key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)", gap: 10, padding: "6px 10px", fontSize: 12, borderBottom: i < b.rows.length - 1 ? "1px solid " + T.b1 : "none" }}>
            <span style={{ color: T.t3, overflowWrap: "anywhere" }}>{r.label}</span><span style={{ color: T.t1, overflowWrap: "anywhere" }}>{r.value}</span>
          </div>
        ))}
      </div>
    );
  }
  if (b.type === "table") {
    return (
      <div style={{ border: "1px solid " + T.b1, borderRadius: 10, overflowX: "auto", marginBottom: 8 }}>
        {b.heading ? <div style={{ padding: "6px 10px", background: T.surfaceB, fontSize: 12, fontWeight: 700, color: T.t2, borderBottom: "1px solid " + T.b1 }}>{b.heading}</div> : null}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead><tr>{b.columns.map((c) => <th key={c.key} style={{ textAlign: c.align || "left", padding: "6px 10px", fontSize: 10.5, color: T.t4, fontWeight: 700, borderBottom: "1px solid " + T.b1 }}>{c.label}</th>)}</tr></thead>
          <tbody>
            {b.rows.map((r, i) => {
              const head = r.group && (i === 0 || b.rows[i - 1].group !== r.group);
              return [
                head ? <tr key={r.key + "_g"}><td colSpan={b.columns.length} style={{ padding: "6px 10px", fontWeight: 700, color: T.t2, background: T.surfaceB }}>{r.group}</td></tr> : null,
                <tr key={r.key}>{b.columns.map((c) => <td key={c.key} style={{ textAlign: c.align || "left", padding: "6px 10px", borderTop: "1px solid " + T.b1, color: T.t1, verticalAlign: "top" }}>{r.cells[c.key]}</td>)}</tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
    );
  }
  if (b.type === "bullets") {
    return (
      <div style={{ marginBottom: 8 }}>
        {b.heading ? <div style={{ fontSize: 12, fontWeight: 700, color: T.t2, marginBottom: 4 }}>{b.heading}</div> : null}
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: T.t1, lineHeight: 1.55 }}>{b.items.map((x) => <li key={x.key}>{x.text}</li>)}</ul>
      </div>
    );
  }
  return b.text ? <div style={{ fontSize: 12, color: T.t2, marginBottom: 8, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{b.heading ? <b>{b.heading}: </b> : null}{b.text}</div> : null;
}

const H2 = ({ children, testid }) => <div data-testid={testid} style={{ fontSize: 14, fontWeight: 800, color: T.t1, margin: "18px 0 8px", paddingBottom: 5, borderBottom: "1px solid " + T.b1 }}>{children}</div>;

// ── Poora agreement (poori screen) ──
export function AgreementView({ pid, data, onClose, onReload, focus }) {
  const q = data.quote;
  const B = data.brief || {};
  const money = !!data.can_money;
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  useEffect(() => {
    if (focus !== "amendments") return;
    const el = document.querySelector("[data-testid='pa-sec-amends']");
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "start" });
  }, [focus]);
  const info = [
    [t("project_agreement.client"), q.client_name], [t("project_agreement.contact"), q.contact], [t("project_agreement.site"), q.site_address],
    [t("project_agreement.plot"), q.plot_area], [t("project_agreement.builtup"), q.builtup_area],
    [t("project_agreement.accepted"), dmy(q.accepted_at)], [t("project_agreement.estimate"), q.estimate_no || ""],
  ].filter(([, v]) => v);
  const work = B.work || [];
  const groups = [];
  work.forEach((w) => { const g = groups.find((x) => x.name === w.group); if (g) g.rows.push(w); else groups.push({ name: w.group, rows: [w] }); });
  const cols = money ? "minmax(0,2.2fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.1fr)" : "minmax(0,3fr) minmax(0,1fr)";
  return (
    <div data-testid="pa-view" style={{ position: "fixed", inset: 0, zIndex: 520, background: T.bg, display: "flex", flexDirection: "column", fontFamily: FONT }}>
      <div style={{ flexShrink: 0, background: T.surface, borderBottom: "1px solid " + T.b1, padding: "9px 14px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={onClose} aria-label={t("project_agreement.close")} data-testid="pa-close" style={btn()}>←</button>
        <div style={{ flex: "1 1 200px", minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: T.t1 }}>{t("project_agreement.title")}</div>
          <div style={{ fontSize: 11.5, color: T.t3, overflowWrap: "anywhere" }}>{q.quote_no} · {t("project_agreement.pkg_scope", { pkg: q.package_name, scope: q.scope_label })}</div>
        </div>
        {money && B.total != null ? <div style={{ textAlign: "right" }}><div style={{ fontSize: 10, color: T.t4, fontWeight: 700, textTransform: "uppercase" }}>{t("project_agreement.total")}</div><div style={{ fontSize: 18, fontWeight: 900, color: IND }} data-testid="pa-total">{rupee(B.total)}</div></div> : null}
        {data.can_pdf ? <button type="button" style={btn("primary")} data-testid="pa-pdf" onClick={() => quotePdf(pid, q.id)}>📄 {t("project_agreement.quote_pdf")}</button> : null}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
        <div style={{ maxWidth: 960, margin: "0 auto", padding: "12px 14px 30px", boxSizing: "border-box" }}>
          {q.original ? <div style={{ fontSize: 11.5, color: T.t3, marginBottom: 8 }}>{t("project_agreement.original", { no: q.original.quote_no })}</div> : null}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))", gap: 8 }}>
            {info.map(([k, v]) => (
              <div key={k} style={{ padding: "7px 10px", background: T.surface, borderRadius: 8, border: "1px solid " + T.b1 }}>
                <div style={{ fontSize: 10, color: T.t4, textTransform: "uppercase", letterSpacing: ".3px" }}>{k}</div>
                <div style={{ fontSize: 12.5, color: T.t1, overflowWrap: "anywhere" }}>{v}</div>
              </div>
            ))}
          </div>
          {!money ? <div style={{ marginTop: 10, fontSize: 11.5, color: T.t4 }}>🔒 {t("project_agreement.money_hidden")}</div> : null}

          {data.est_pending ? <PendingBar pid={pid} data={data} onReload={onReload} /> : null}

          <H2 testid="pa-sec-work">{t("project_agreement.sec_work")}</H2>
          <div style={{ border: "1px solid " + T.b1, borderRadius: 10, overflow: "hidden", background: T.surface }}>
            <div style={{ display: "grid", gridTemplateColumns: cols, gap: 8, padding: "6px 10px", background: T.surfaceB, borderBottom: "1px solid " + T.b1, fontSize: 10, fontWeight: 700, color: T.t4, textTransform: "uppercase" }}>
              <span>{t("project_agreement.col_item")}</span><span style={{ textAlign: "right" }}>{t("project_agreement.col_qty")}</span>
              {money ? <><span style={{ textAlign: "right" }}>{t("project_agreement.col_rate")}</span><span style={{ textAlign: "right" }}>{t("project_agreement.col_amount")}</span></> : null}
            </div>
            {groups.map((g) => (
              <div key={g.name}>
                {g.name ? <div style={{ padding: "6px 10px", fontSize: 11.5, fontWeight: 700, color: T.t2, background: "#FAFAFF", borderBottom: "1px solid " + T.b1 }}>{g.name}</div> : null}
                {g.rows.map((w) => (
                  <div key={w.key} data-testid={"pa-work-" + w.key} style={{ display: "grid", gridTemplateColumns: cols, gap: 8, padding: "6px 10px", borderBottom: "1px solid " + T.b1, fontSize: 12.5 }}>
                    <span style={{ color: T.t1, overflowWrap: "anywhere" }}>{w.description}</span>
                    <span style={{ textAlign: "right", color: T.t1 }}>{w.lump && !w.qty ? t("project_agreement.lump") : inr(w.qty) + (w.unit ? " " + w.unit : "")}</span>
                    {money ? <><span style={{ textAlign: "right", color: T.t2 }}>{rupee(w.rate)}</span><span style={{ textAlign: "right", fontWeight: 700, color: T.t1 }}>{rupee(w.amount)}</span></> : null}
                  </div>
                ))}
              </div>
            ))}
            {money && B.total != null ? (
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 10px", fontSize: 13, fontWeight: 800, color: T.t1 }}>
                <span>{t("project_agreement.total")}</span><span>{rupee(B.total)}</span>
              </div>
            ) : null}
          </div>

          {data.changes && data.changes.length ? (<>
            <H2 testid="pa-sec-changes">{t("project_agreement.sec_changes", { n: data.changes.length })}</H2>
            <ChangeTable rows={data.changes} headA={t("project_agreement.col_pkg")} headB={t("project_agreement.col_client")} testid="pa-changes" />
          </>) : null}

          {data.amendments && data.amendments.length ? (<>
            <H2 testid="pa-sec-amends">{t("project_agreement.sec_amends", { n: data.amendments.length })}</H2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[...data.amendments].reverse().map((a) => <AmendmentBlock key={a.id} pid={pid} a={a} data={data} onChecked={onReload} />)}
            </div>
          </>) : null}

          {(B.glance && B.glance.length) || (B.sections && B.sections.length) ? <H2 testid="pa-sec-spec">{t("project_agreement.sec_spec")}</H2> : null}
          {B.glance && B.glance.length ? <SpecBlock b={{ type: "kv", heading: t("project_agreement.glance"), rows: B.glance }} /> : null}
          {(B.sections || []).map((s) => (
            <div key={s.key} style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: IND, margin: "6px 0" }}>{s.title}</div>
              {s.blocks.map((b) => <SpecBlock key={b.key} b={b} />)}
            </div>
          ))}

          {money && B.schedule && B.schedule.length ? (<>
            <H2 testid="pa-sec-schedule">{t("project_agreement.sec_schedule")}</H2>
            {B.schedule.map((x) => (
              <div key={x.key} style={{ border: "1px solid " + T.b1, borderRadius: 10, padding: "8px 10px", marginBottom: 8, background: T.surface }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 700, color: T.t1 }}><span>{x.description}</span><span>{rupee(x.amount)}</span></div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 5 }}>
                  {x.parts.map((p, i) => <span key={i} style={{ fontSize: 11, color: T.t2, background: T.surfaceB, border: "1px solid " + T.b1, borderRadius: 12, padding: "2px 8px" }}>{p.name} · {inr(p.pct)}% · {rupee(p.amount)}</span>)}
                </div>
              </div>
            ))}
          </>) : null}
        </div>
      </div>
    </div>
  );
}

// "Quotation badla — estimate bhi badalna hai ya nahi dekh lo"
function PendingBar({ pid, data, onReload, onOpen }) {
  const list = (data.amendments || []).filter((a) => a.est_pending);
  const [busy, setBusy] = useState(false);
  // Sirf estimate dekhne / badalne wale ke kaam ki — supervisor ke liye shor
  if (!list.length || !(data.can_check || data.can_money)) return null;
  const all = async () => {
    setBusy(true);
    for (const a of list) { if (!(await markChecked(pid, a))) break; }
    setBusy(false);
    onReload && onReload();
  };
  return (
    <div data-testid="pa-est-pending" style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "9px 12px", borderRadius: 10, background: T.ambL, border: "1px solid " + T.ambM }}>
      <span style={{ flex: "1 1 260px", fontSize: 12.5, color: "#92400E", lineHeight: 1.45 }}>
        ⚠ {t("project_agreement.est_pending", { list: list.map((a) => "A" + a.amend_no + " (" + dmy(a.confirmed_at) + ")").join(", ") })}
      </span>
      {onOpen ? <button type="button" style={btn()} data-testid="pa-what-changed" onClick={onOpen}>{t("project_agreement.what_changed")}</button> : null}
      {data.can_check ? <button type="button" style={btn("amber")} disabled={busy} data-testid="pa-checked-all" onClick={all}>{busy ? "…" : "✓ " + t("project_agreement.checked_btn")}</button> : null}
    </div>
  );
}

// ── Overview ka card ──
export function AgreementCard({ pid }) {
  const [st, reload] = useAgreement(pid);
  const [open, setOpen] = useState(null);   // null | "all" | "amendments"
  const d = st.data;
  if (!d || !d.quote) return null;
  const q = d.quote;
  const am = d.amendments || [];
  const last = am[am.length - 1];
  return (
    <div data-testid="pa-card" style={{ background: T.surface, border: "1px solid " + T.b1, borderLeft: "3px solid " + IND, borderRadius: 12, padding: "12px 14px" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: T.t1 }}>📜 {t("project_agreement.title")}</div>
          <div style={{ fontSize: 12, color: T.t3, marginTop: 2, overflowWrap: "anywhere" }}>
            {q.quote_no} · {t("project_agreement.pkg_scope", { pkg: q.package_name, scope: q.scope_label })}
            {q.builtup_area ? " · " + t("project_agreement.builtup_short", { a: q.builtup_area }) : ""}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7 }}>
            {d.changes && d.changes.length ? <span style={pill(IND)}>{t("project_agreement.changes_n", { n: d.changes.length })}</span> : null}
            {am.length ? <span style={pill("#B45309")} data-testid="pa-card-amend">{t("project_agreement.amend_n", { n: am.length, last: "A" + last.amend_no, date: dmy(last.confirmed_at) })}</span> : null}
            {d.can_money && d.brief && d.brief.total != null ? <span style={pill(T.grn)}>{t("project_agreement.total")}: {rupee(d.brief.total)}</span> : null}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" style={btn("primary")} data-testid="pa-open" onClick={() => setOpen("all")}>{t("project_agreement.open_full")}</button>
          {d.can_pdf ? <button type="button" style={btn()} onClick={() => quotePdf(pid, q.id)}>📄 {t("project_agreement.pdf_btn")}</button> : null}
        </div>
      </div>
      {d.est_pending ? <PendingBar pid={pid} data={d} onReload={reload} onOpen={() => setOpen("amendments")} /> : null}
      {open ? <AgreementView pid={pid} data={d} focus={open} onClose={() => setOpen(null)} onReload={reload} /> : null}
    </div>
  );
}
const pill = (c) => ({ fontSize: 11, fontWeight: 700, color: c, background: T.surfaceB, border: "1px solid " + T.b1, borderRadius: 20, padding: "2px 9px" });

// ── Estimate tab ki patti: amendment ke baad estimate dekh lo ──
export function EstimateAmendNotice({ pid }) {
  const [st, reload] = useAgreement(pid);
  const [open, setOpen] = useState(false);
  const d = st.data;
  if (!d || !d.quote || !d.est_pending) return null;
  return (
    <div style={{ flexShrink: 0, padding: "8px 12px 0" }}>
      <PendingBar pid={pid} data={d} onReload={reload} onOpen={() => setOpen(true)} />
      {open ? <AgreementView pid={pid} data={d} focus="amendments" onClose={() => setOpen(false)} onReload={reload} /> : null}
    </div>
  );
}

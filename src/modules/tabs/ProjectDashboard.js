// Project Dashboard — ek site ka paisa ek jagah (8 Dec 2026, Prafull).
// Project → Overview → "Finance". Server: GET /profit-dashboard/project/:id/dashboard
// (gb-backend utils/projectDashboard.js — wahi niyam jo Profit Dashboard / Finance P&L).
// Financial Reports VIEW wale ko hi.

import React, { useState, useEffect } from "react";
import api from "../../config/api";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import ProfitLinesDrawer, { goProjectTab } from "../../components/ProfitLinesDrawer";

const num = (v) => Number(v) || 0;
const inr = (v) => "₹" + Math.round(num(v)).toLocaleString("en-IN");
// ₹12.3 L / ₹1.24 Cr — card me chhota, title me poora
const short = (v) => {
  const n = num(v), a = Math.abs(n), s = n < 0 ? "−" : "";
  if (a >= 1e7) return s + "₹" + (a / 1e7).toFixed(2) + " Cr";
  if (a >= 1e5) return s + "₹" + (a / 1e5).toFixed(1) + " L";
  return s + "₹" + Math.round(a).toLocaleString("en-IN");
};
const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "14px 16px" };
const head = { fontSize: 13, fontWeight: 700, color: T.t1, marginBottom: 10 };
const sub = { fontSize: 11.5, color: T.t3 };

// Dabane layak aankda: neeche bindi wali rekha + › — list khulti hai (ProfitLinesDrawer).
const linkBtn = { background: "none", border: "none", padding: 0, margin: 0, cursor: "pointer", fontFamily: "inherit", fontSize: "inherit", color: "inherit", fontWeight: "inherit", textAlign: "inherit" };
function Num({ onClick, children, title }) {
  if (!onClick) return <span title={title}>{children}</span>;
  return (
    <button type="button" onClick={onClick} title={title || t("plines.see_entries")} data-testid="pdash-num" style={linkBtn}>
      <span style={{ borderBottom: `1px dotted ${T.t4}` }}>{children}</span><span aria-hidden="true" style={{ color: T.ind, marginLeft: 4, fontWeight: 400 }}>›</span>
    </button>
  );
}

function Stat({ label, value, title, note, tone, onClick, go }) {
  const c = tone === "good" ? T.grn : tone === "bad" ? T.red : T.t1;
  const bg = tone === "good" ? T.grnL : tone === "bad" ? T.redL : T.surface;
  return (
    <div style={{ ...card, background: bg, borderColor: tone ? "transparent" : T.b1, cursor: onClick ? "pointer" : "default" }}
      onClick={onClick} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} data-testid={onClick ? "pdash-card" : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}>
      <div style={{ fontSize: 11.5, color: tone ? c : T.t3, fontWeight: 600, display: "flex", justifyContent: "space-between" }}>
        <span>{label}</span>{onClick ? <span style={{ fontWeight: 400, color: tone ? c : T.ind }}>{go || t("plines.see")} ›</span> : null}
      </div>
      <div title={title} style={{ fontSize: 22, fontWeight: 700, color: c, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {note && <div style={{ fontSize: 11.5, color: tone ? c : T.t3, marginTop: 3, lineHeight: 1.4 }}>{note}</div>}
    </div>
  );
}


function Bar({ value, max, color, over }) {
  const w = max > 0 ? Math.max(0, Math.min(100, (num(value) / max) * 100)) : 0;
  return (
    <div style={{ height: 10, background: T.surfaceB, borderRadius: 5, overflow: "hidden", border: `1px solid ${T.b1}` }}>
      <div style={{ width: w + "%", height: "100%", background: over ? T.red : color, borderRadius: 5 }} />
    </div>
  );
}

function Row({ label, value, strong, color, title, onClick }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0", fontSize: 12.5, borderTop: strong ? `1px solid ${T.b1}` : "none", marginTop: strong ? 4 : 0 }}>
      <span style={{ color: strong ? T.t1 : T.t2, fontWeight: strong ? 700 : 400 }}>{label}</span>
      <span style={{ color: color || T.t1, fontWeight: strong ? 700 : 500, fontVariantNumeric: "tabular-nums" }}><Num onClick={onClick} title={title}>{value}</Num></span>
    </div>
  );
}

function Trend({ data }) {
  const rows = data || [];
  const max = Math.max(1, ...rows.map((r) => Math.max(num(r.cost), num(r.in))));
  if (!rows.some((r) => num(r.cost) || num(r.in))) return <div style={sub}>{t("pdash.trend_empty")}</div>;
  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 110 }} role="img" aria-label={t("pdash.trend_title")}>
        {rows.map((r) => (
          <div key={r.ym} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 0 }}
            title={`${r.month}: ${t("pdash.trend_in")} ${inr(r.in)} · ${t("pdash.trend_cost")} ${inr(r.cost)}`}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 92 }}>
              <div style={{ width: 8, height: Math.round((num(r.in) / max) * 92), background: T.grn, borderRadius: 2 }} />
              <div style={{ width: 8, height: Math.round((Math.max(0, num(r.cost)) / max) * 92), background: T.ind, borderRadius: 2 }} />
            </div>
            <div style={{ fontSize: 10.5, color: T.t4 }}>{r.month}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 11.5, color: T.t3, marginTop: 6 }}>
        <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: T.grn, marginRight: 5 }} />{t("pdash.trend_in")}</span>
        <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: T.ind, marginRight: 5 }} />{t("pdash.trend_cost")}</span>
      </div>
    </div>
  );
}

export default function ProjectDashboard({ projectId, onGoTab }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [lines, setLines] = useState(null);   // kis aankde ki list khuli hai
  const see = (bucket) => () => setLines(bucket);
  const goTab = (tab) => (onGoTab ? () => goProjectTab(onGoTab, projectId, tab) : undefined);
  useEffect(() => {
    let live = true;
    setData(null); setErr("");
    api.get(`/profit-dashboard/project/${projectId}/dashboard`, { timeoutMs: 60000 })
      .then((r) => { if (!live) return; if (r && r.success) setData(r.data); else setErr((r && r.message) || t("pdash.load_fail")); })
      .catch((e) => { if (live) setErr((e && e.message) || t("pdash.load_fail")); });
    return () => { live = false; };
  }, [projectId]);

  if (err) return <div style={{ ...card, color: T.red, fontSize: 12.5 }}>{err}</div>;
  if (!data) return <div style={{ ...card, color: T.t4, fontSize: 12.5 }}>{t("common.loading_2")}</div>;
  const D = data.dashboard;
  const { contract, budget, vs_budget: vb, flow, cost, pending, profit } = D;
  // Jis hisse ka na budget na kharch — "₹0 / ₹0" ki row nahi
  const categories = (D.categories || []).filter((c) => num(c.budget) > 0 || num(c.actual) > 0);
  const flowMax = Math.max(num(flow.contract), num(flow.done), num(flow.billed), num(flow.received), 1);
  const over = vb && vb.over_now > 0;
  const overPend = vb && vb.over_with_pending > 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* ── Upar 4 card ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <Stat label={t("pdash.k_contract")} value={short(contract.total)} title={inr(contract.total)} onClick={goTab("estimate")} go={t("plines.tab_estimate_short")}
          note={contract.total > 0
            ? t("pdash.k_contract_note", { orig: short(contract.original), extra: short(contract.extra) }) + (contract.amendments ? " · " + t("pdash.k_amend", { n: contract.amendments }) : "")
            : t("pdash.k_no_estimate")} />
        <Stat label={t("pdash.k_budget")} value={budget ? short(budget.total) : "—"} title={budget ? inr(budget.total) : undefined} onClick={goTab("budget")} go={t("plines.tab_budget")}
          note={budget
            ? (budget.source === "task" ? t("pdash.k_budget_task", { status: t("pdash.bst_" + (budget.status || "draft")) }) : t("pdash.k_budget_sqft"))
              + (profit.plan != null ? " · " + t("pdash.k_plan", { amt: short(profit.plan) }) : "")
            : t("pdash.k_no_budget")} />
        <Stat label={t("pdash.k_cost")} value={short(cost.total)} title={inr(cost.total)} onClick={see("cost")}
          note={pending.total_known > 0 ? t("pdash.k_cost_pending", { amt: short(pending.total_known) }) : t("pdash.k_cost_note")} />
        <Stat label={t("pdash.k_profit")} value={short(profit.now)} title={inr(profit.now)}
          tone={num(flow.earned ?? flow.billed) > 0 || cost.total > 0 ? (profit.now >= 0 ? "good" : "bad") : undefined}
          note={num(flow.earned ?? flow.billed) > 0
            ? (profit.basis ? t("profit.basis_" + profit.basis) : t("pdash.k_profit_note")) + (profit.now_pct != null ? " · " + profit.now_pct + "%" : "")
              + (num(pending.unbilled_paid) > 0 ? " · " + t("pdash.k_profit_after", { amt: short(profit.after_unbilled) }) : "")
            : t("pdash.k_profit_no_invoice")} />
      </div>

      {/* ── Kaam se paisa tak ── */}
      <div style={card}>
        <div style={head}>{t("pdash.flow_title")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "130px minmax(0,1fr) 110px", gap: "8px 12px", alignItems: "center", fontSize: 12.5 }}>
          <span style={{ color: T.t2 }}>{t("pdash.flow_contract")}</span><Bar value={flow.contract} max={flowMax} color="#534AB7" />
          <span style={{ textAlign: "right", fontWeight: 600 }} title={inr(flow.contract)}>{short(flow.contract)}</span>
          {flow.done != null && (<>
            <span style={{ color: T.t2 }}>{t("pdash.flow_done")}</span><Bar value={flow.done} max={flowMax} color="#7F77DD" />
            <span style={{ textAlign: "right", fontWeight: 600 }} title={inr(flow.done)}>{short(flow.done)}{flow.done_pct ? <span style={{ color: T.t4, fontWeight: 400 }}> · {flow.done_pct}%</span> : null}</span>
          </>)}
          <span style={{ color: T.t2 }}>{t("pdash.flow_billed")}</span><Bar value={flow.billed} max={flowMax} color="#AFA9EC" />
          <span style={{ textAlign: "right", fontWeight: 600 }}><Num onClick={see("invoice")} title={inr(flow.billed)}>{short(flow.billed)}</Num></span>
          <span style={{ color: T.t2 }}>{t("pdash.flow_received")}</span><Bar value={flow.received} max={flowMax} color={T.grn} />
          <span style={{ textAlign: "right", fontWeight: 600 }}><Num onClick={see("received")} title={inr(flow.received)}>{short(flow.received)}</Num></span>
        </div>
        <div style={{ ...sub, marginTop: 10, display: "flex", flexWrap: "wrap", gap: "4px 16px" }}>
          {flow.to_invoice != null && <span>{t("pdash.flow_to_invoice")} <b style={{ color: T.t1 }}>{short(flow.to_invoice)}</b></span>}
          {flow.to_receive >= 0
            ? <span>{t("pdash.flow_to_receive")} <b style={{ color: flow.to_receive > 0 ? T.amb : T.t1 }}><Num onClick={see("to_receive")}>{short(flow.to_receive)}</Num></b></span>
            : <span>{t("pdash.flow_advance")} <b style={{ color: T.grn }}><Num onClick={see("to_receive")}>{short(-flow.to_receive)}</Num></b></span>}
          {flow.done == null && <span>{t("pdash.flow_no_done")}</span>}
        </div>
      </div>

      {/* ── Kharch | Budget ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
        <div style={card}>
          <div style={head}>{t("pdash.cost_title")}</div>
          <Row label={t("pdash.c_material")} value={short(cost.parts.material_bill)} title={inr(cost.parts.material_bill)} onClick={see("material_bill")} />
          {num(cost.parts.store) !== 0 && <Row label={t("pdash.c_store")} value={short(cost.parts.store)} title={inr(cost.parts.store)} onClick={see("store")} />}
          <Row label={t("pdash.c_subcon")} value={short(cost.parts.subcon)} title={inr(cost.parts.subcon)} onClick={see("labour")} />
          <Row label={t("pdash.c_site")} value={short(cost.parts.site)} title={inr(cost.parts.site)} onClick={see("site")} />
          <Row label={t("pdash.c_machine")} value={short(cost.parts.machine)} title={inr(cost.parts.machine)} onClick={see("machine")} />
          <Row label={t("pdash.c_total")} value={short(cost.total)} title={inr(cost.total)} strong onClick={see("cost")} />
          {(pending.ra_count > 0 || pending.store_transit > 0 || pending.grn_count > 0 || num(pending.unbilled_paid) > 0) && (
            <div style={{ marginTop: 10, padding: "8px 10px", background: T.ambL, borderRadius: 8, fontSize: 12, color: T.amb, lineHeight: 1.55 }}>
              <div style={{ fontWeight: 700 }}>{t("pdash.pend_title")}</div>
              {num(pending.unbilled_paid) > 0 && <div><Num onClick={see("unbilled")}>{t("pdash.pend_unbilled", { n: pending.unbilled_parties, amt: short(pending.unbilled_paid) })}</Num></div>}
              {pending.ra_count > 0 && <div><Num onClick={see("ra_pending")}>{t("pdash.pend_ra", { n: pending.ra_count, amt: short(pending.ra_bills) })}</Num></div>}
              {pending.store_transit > 0 && <div><Num onClick={see("store_transit")}>{t("pdash.pend_store", { amt: short(pending.store_transit) })}</Num></div>}
              {pending.grn_count > 0 && <div><Num onClick={see("grn_unbilled")}>{t("pdash.pend_grn", { n: pending.grn_count }) + (pending.grn_known > 0 ? " · " + t("pdash.pend_grn_known", { amt: short(pending.grn_known) }) : "") + (pending.grn_no_rate_lines > 0 ? " · " + t("pdash.pend_grn_norate", { n: pending.grn_no_rate_lines }) : "")}</Num></div>}
            </div>
          )}
        </div>

        <div style={card}>
          <div style={head}>{t("pdash.budget_title")}</div>
          {!budget ? (
            <div style={{ fontSize: 12.5, color: T.t3, lineHeight: 1.55 }}>{t("pdash.budget_none")}</div>
          ) : (<>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 6 }}>
              <span style={{ color: T.t2 }}>{t("pdash.b_used", { cost: short(cost.total), budget: short(budget.total) })}</span>
              <b style={{ color: over ? T.red : T.t1 }}>{vb.used_pct != null ? vb.used_pct + "%" : "—"}</b>
            </div>
            <Bar value={cost.total} max={budget.total} color={T.grn} over={over} />
            <div style={{ fontSize: 12.5, marginTop: 8, color: over ? T.red : T.grn, fontWeight: 600 }}>
              {over ? t("pdash.b_over", { amt: short(vb.over_now), pct: vb.over_pct }) : t("pdash.b_under", { amt: short(-vb.over_now) })}
            </div>
            {pending.ra_bills > 0 && (
              <div style={{ ...sub, marginTop: 3, color: overPend ? T.red : T.t3 }}>
                {overPend ? t("pdash.b_over_pend", { amt: short(vb.over_with_pending) }) : t("pdash.b_under_pend", { amt: short(-vb.over_with_pending) })}
              </div>
            )}
            {categories.length > 0 && (
              <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "90px minmax(0,1fr) 120px", gap: "8px 10px", alignItems: "center", fontSize: 12.5 }}>
                {categories.map((c) => (
                  <React.Fragment key={c.key}>
                    <span style={{ color: T.t2 }}>{t("pdash.cat_" + c.key)}</span>
                    <Bar value={c.actual} max={c.budget || c.actual || 1} color={T.grn} over={c.over > 0.5} />
                    <span style={{ textAlign: "right", color: c.over > 0.5 ? T.red : T.t1, fontVariantNumeric: "tabular-nums" }} title={`${inr(c.actual)} / ${inr(c.budget)}`}>
                      {short(c.actual)} / {short(c.budget)}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}
            {categories.some((c) => c.over > 0.5) && (
              <div style={{ fontSize: 12, color: T.red, marginTop: 8 }}>
                {categories.filter((c) => c.over > 0.5).map((c) => t("pdash.cat_over", { cat: t("pdash.cat_" + c.key), amt: short(c.over), pct: c.used_pct })).join(" · ")}
              </div>
            )}
            {budget.source === "task" && categories.length === 0 && <div style={{ ...sub, marginTop: 10 }}>{t("pdash.cat_none")}</div>}
            {budget.source === "task" && budget.status !== "approved" && <div style={{ ...sub, marginTop: 8, color: T.amb }}>{t("pdash.b_not_approved")}</div>}
          </>)}
        </div>
      </div>

      {/* ── 12 mahine ── */}
      <div style={card}>
        <div style={head}>{t("pdash.trend_title")}</div>
        <Trend data={data.trend} />
      </div>
      <div style={{ ...sub, lineHeight: 1.5 }}>{t("pdash.foot")}</div>
      {lines ? <ProfitLinesDrawer projectId={projectId} bucket={lines} onClose={() => setLines(null)} onGoTab={onGoTab} /> : null}
    </div>
  );
}

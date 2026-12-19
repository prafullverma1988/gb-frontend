// ════════════════════════════════════════════════════════════════
// Ek site ka paisa — ek hi nazaara, do jagah (19 Dec 2026, Prafull: "user ko
// dekhte hi sab samajh aaye, aur kisi bhi jagah click pe asli data").
//   • Profit Dashboard → site ka drawer
//   • Project → Overview → Finance
// Upar jawab (munafe me / ghaate me), phir 4 aankde, phir customer se paisa aur
// kharch kahan gaya, phir budget, cash, ₹/sq ft, 12 mahine. Har aankda dabane
// layak → ProfitLinesDrawer (list ka kul = wahi aankda).
// Data: GET /profit-dashboard/project/:id/dashboard (gb-backend utils/projectDashboard.js).
// Yahan koi jod-ghata nahi — server ke aankde jaise ke taise.
// ════════════════════════════════════════════════════════════════
import React, { useState } from "react";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";
import ProfitLinesDrawer, { goProjectTab } from "./ProfitLinesDrawer";

const num = (v) => Number(v) || 0;
const has = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));
const inr = (v) => (num(v) < 0 ? "−₹" : "₹") + Math.round(Math.abs(num(v))).toLocaleString("en-IN");
// ₹32.43 L / ₹1.24 Cr — poori rakam title (hover) me
const short = (v) => {
  const n = num(v), a = Math.abs(n), s = n < 0 ? "−₹" : "₹";
  if (a >= 1e7) return s + (a / 1e7).toFixed(2) + " Cr";
  if (a >= 1e5) return s + (a / 1e5).toFixed(2) + " L";
  return s + Math.round(a).toLocaleString("en-IN");
};
const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "14px 16px", minWidth: 0 };
const head = { fontSize: 13, fontWeight: 700, color: T.t1, margin: "0 0 8px" };
const small = { fontSize: 11.5, color: T.t3, lineHeight: 1.45 };
const plain = { background: "none", border: "none", padding: 0, margin: 0, font: "inherit", color: "inherit", textAlign: "inherit", cursor: "pointer" };
const FLAG_TONE = { loss: "red", over_budget: "red", behind_target: "red" };

function Chip({ tone, children }) {
  const c = { green: [T.grnL, T.grn], red: [T.redL, T.red], amber: [T.ambL, T.amb], grey: [T.surfaceB, T.t3] }[tone] || [T.surfaceB, T.t3];
  return <span style={{ fontSize: 11.5, fontWeight: 600, padding: "3px 9px", borderRadius: 6, background: c[0], color: c[1], whiteSpace: "nowrap" }}>{children}</span>;
}

// Upar ke 4 aankde
function Kpi({ label, value, title, sub, color, onClick, hint }) {
  const body = (<>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 11.5, color: T.t3, fontWeight: 600 }}>
      <span>{label}</span>{onClick ? <span aria-hidden="true" style={{ color: T.ind, fontWeight: 400 }}>›</span> : null}
    </div>
    <div title={title} style={{ fontSize: 21, fontWeight: 700, color: color || T.t1, marginTop: 3, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{value}</div>
    {sub ? <div style={{ ...small, marginTop: 2 }}>{sub}</div> : null}
  </>);
  const box = { background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "11px 13px", minWidth: 0, display: "block", width: "100%", boxSizing: "border-box" };
  return onClick
    ? <button type="button" onClick={onClick} title={hint || t("plines.see_entries")} data-testid="smv-kpi" style={{ ...plain, ...box }}>{body}</button>
    : <div style={box}>{body}</div>;
}

// Ek line: naam · patti · rakam · ›
function Line({ label, hint, value, title, pct, color, barColor, muted, top, onClick, testid }) {
  const inner = (<>
    <span style={{ width: pct === undefined ? "auto" : 104, flex: pct === undefined ? 1 : "none", color: muted ? T.t4 : T.t2, minWidth: 0 }}>
      {label}{hint ? <span style={{ color: T.t3, fontSize: 11.5 }}> {hint}</span> : null}
    </span>
    {pct === undefined ? null : (
      <span style={{ flex: 1, height: 6, background: T.surfaceB, borderRadius: 3, overflow: "hidden", border: `1px solid ${T.b1}` }}>
        <span style={{ display: "block", height: "100%", width: Math.max(0, Math.min(100, num(pct))) + "%", background: barColor || T.ind }} />
      </span>
    )}
    <span title={title} style={{ minWidth: 82, textAlign: "right", fontWeight: 600, color: color || (muted ? T.t4 : T.t1), fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{value}</span>
    <span aria-hidden="true" style={{ width: 8, color: onClick ? T.ind : "transparent" }}>›</span>
  </>);
  const st = { display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "7px 4px", fontSize: 12.5, boxSizing: "border-box",
    borderTop: top ? `1px solid ${T.b1}` : "none", marginTop: top ? 4 : 0, paddingTop: top ? 10 : 7 };
  return onClick
    ? <button type="button" onClick={onClick} title={t("plines.see_entries")} data-testid={testid || "smv-line"} style={{ ...plain, ...st }}>{inner}</button>
    : <div style={st}>{inner}</div>;
}

function Trend({ data }) {
  const rows = data || [];
  const max = Math.max(1, ...rows.map((r) => Math.max(num(r.cost), num(r.in))));
  if (!rows.some((r) => num(r.cost) || num(r.in))) return <div style={small}>{t("pdash.trend_empty")}</div>;
  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 104 }} role="img" aria-label={t("pdash.trend_title")}>
        {rows.map((r) => (
          <div key={r.ym} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 0 }}
            title={`${r.month}: ${t("pdash.trend_in")} ${inr(r.in)} · ${t("pdash.trend_cost")} ${inr(r.cost)}`}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 86 }}>
              <div style={{ width: 8, height: Math.round((num(r.in) / max) * 86), background: T.grn, borderRadius: 2 }} />
              <div style={{ width: 8, height: Math.round((Math.max(0, num(r.cost)) / max) * 86), background: T.ind, borderRadius: 2 }} />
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

function BudgetBar({ value, max, over }) {
  const w = max > 0 ? Math.max(0, Math.min(100, (num(value) / max) * 100)) : 0;
  return (
    <div style={{ height: 8, background: T.surfaceB, borderRadius: 4, overflow: "hidden", border: `1px solid ${T.b1}` }}>
      <div style={{ width: w + "%", height: "100%", background: over ? T.red : T.grn }} />
    </div>
  );
}

export default function SiteMoneyView({ data, projectId, onGoTab }) {
  const [lines, setLines] = useState(null);   // kis aankde ki list khuli hai
  const see = (bucket) => () => setLines(bucket);
  // Estimate tab: "Invoices" hissa sirf tab jab baat invoice ki ho; Contract / Kaam hua par tab jaisa khule.
  const goTab = (tab, sub) => (onGoTab ? () => (tab === "estimate" && !sub ? onGoTab(tab) : goProjectTab(onGoTab, projectId, tab)) : undefined);

  const p = data.project;
  const { contract, budget, vs_budget: vb, flow, cost, pending, profit } = data.dashboard;
  const cash = data.cash || {}, payables = data.payables || {};
  const categories = (data.dashboard.categories || []).filter((c) => num(c.budget) > 0 || num(c.actual) > 0);
  const area = num(p.area);
  const psf = (v) => (area > 0 && has(v) ? t("pdash.v_psf", { amt: inr(num(v) / area) }) : null);
  const earned = num(flow.earned ?? flow.billed);
  const basis = flow.earned_basis || profit.basis || null;
  const hasEarned = earned > 0;
  const margin = num(profit.now);
  const unbilled = num(pending.unbilled_paid);

  // Upar ka jawab
  const state = hasEarned ? (margin >= 0 ? ["green", "pdash.v_state_profit"] : ["red", "pdash.v_state_loss"])
    : cost.total > 0 ? ["grey", "pdash.v_state_cost_only"] : ["grey", "pdash.v_state_none"];
  const flags = (p.flags || []).filter((f) => f !== "loss");

  // Customer se — patti contract ke hisaab se (sabse bada aankda poori patti)
  const flowMax = Math.max(num(flow.contract), num(flow.done), num(flow.billed), num(flow.received), 1);
  const fp = (v) => (num(v) / flowMax) * 100;
  const ag = p.ageing || {};
  const age = num(ag.d90) > 0 ? ["pdash.v_age_90", T.red] : num(ag.d60) > 0 ? ["pdash.v_age_60", T.amb] : num(ag.d30) > 0 ? ["pdash.v_age_30", T.amb] : [null, T.amb];
  const earnedClick = basis === "invoice" ? see("invoice") : basis === "received" ? see("received") : basis === "done" ? goTab("estimate") : undefined;

  // Kharch — patti kul kharch ke hisaab se
  const cp = (v) => (cost.total > 0 ? (Math.max(0, num(v)) / cost.total) * 100 : 0);
  const costRows = [
    ["material_bill", "pdash.c_material", cost.parts.material_bill, true],
    ["store", "pdash.c_store", cost.parts.store, num(cost.parts.store) !== 0],
    ["labour", "pdash.c_subcon", cost.parts.subcon, true],
    ["site", "pdash.c_site", cost.parts.site, true],
    ["machine", "pdash.c_machine", cost.parts.machine, true],
  ].filter((r) => r[3]);
  const pend = pending.ra_count > 0 || pending.store_transit > 0 || pending.grn_count > 0;
  const over = vb && vb.over_now > 0;
  const overPend = vb && vb.over_with_pending > 0;
  const psfCells = area > 0 ? [
    ["profit.col_boq_psf", p.boq_psf], ["profit.col_budget_psf", p.budget_psf], ["profit.col_plan_psf", p.plan_margin_psf, true],
    ["profit.col_billed_psf", p.billed_psf], ["profit.col_cost_psf", p.cost_psf], ["profit.col_margin_psf", hasEarned ? p.margin_psf : null, true],
  ] : [];
  const two = "repeat(auto-fit, minmax(280px, 1fr))";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="site-money-view">
      {/* ── Jawab ── */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        <Chip tone={state[0]}>{t(state[1])}</Chip>
        {flags.map((f) => <Chip key={f} tone={FLAG_TONE[f] || "amber"}>{t("profit.flag_" + f)}</Chip>)}
        {area > 0 ? <span style={{ ...small, marginLeft: "auto" }}>{Math.round(area).toLocaleString("en-IN")} {t("profit.sqft")}</span> : null}
      </div>

      {/* ── 4 aankde ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <Kpi label={t("pdash.v_contract")} value={contract.total > 0 ? short(contract.total) : "—"} title={inr(contract.total)} onClick={goTab("estimate")} hint={t("plines.tab_estimate")}
          sub={contract.total > 0
            ? (psf(contract.total) || t("pdash.k_contract_note", { orig: short(contract.original), extra: short(contract.extra) }))
              + (contract.amendments ? " · " + t("pdash.k_amend", { n: contract.amendments }) : "")
            : t("pdash.k_no_estimate")} />
        <Kpi label={t("pdash.v_earned_" + (basis || "none"))} value={hasEarned ? short(earned) : "—"} title={inr(earned)} onClick={hasEarned ? earnedClick : undefined}
          hint={basis === "done" ? t("plines.tab_estimate") : undefined}
          sub={has(flow.done_pct) ? t("pdash.v_done_pct", { pct: flow.done_pct }) : basis === "received" ? t("pdash.v_no_invoice") : basis === "invoice" ? t("pdash.flow_no_done") : t("pdash.k_profit_no_invoice")} />
        <Kpi label={t("pdash.v_cost")} value={short(cost.total)} title={inr(cost.total)} onClick={see("cost")}
          sub={psf(cost.total) || t("pdash.k_cost_note")} />
        <Kpi label={t("pdash.k_profit")} value={hasEarned ? short(margin) : "—"} title={inr(margin)} color={hasEarned ? (margin >= 0 ? T.grn : T.red) : T.t4}
          sub={hasEarned
            ? [has(profit.now_pct) && Math.abs(profit.now_pct) < 1000 ? String(profit.now_pct).replace("-", "−") + "%" : null, hasEarned && has(p.margin_psf) && area > 0 ? t("pdash.v_psf", { amt: inr(p.margin_psf) }) : null,
                basis ? t("profit.basis_" + basis) : null].filter(Boolean).join(" · ")
            : t("pdash.k_profit_no_invoice")} />
      </div>

      {/* ── Bina bill ka payment ── */}
      {unbilled > 0 ? (
        <button type="button" onClick={see("unbilled")} data-testid="smv-unbilled"
          style={{ ...plain, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, background: T.ambL, color: T.amb, border: `1px solid ${T.ambM}`,
            borderRadius: 8, padding: "9px 12px", fontSize: 12.5, lineHeight: 1.45 }}>
          <span><b style={{ marginRight: 6 }}>!</b>{t("pdash.v_unbilled_strip", { amt: short(unbilled), n: pending.unbilled_parties, after: short(profit.after_unbilled) })}</span>
          <span aria-hidden="true">›</span>
        </button>
      ) : null}

      {/* ── Customer se | Kharch kahan gaya ── */}
      <div style={{ display: "grid", gridTemplateColumns: two, gap: 12 }}>
        <div style={card}>
          <div style={head}>{t("pdash.v_customer")}</div>
          {has(flow.done)
            ? <Line label={t("pdash.flow_done")} hint={has(flow.done_pct) ? flow.done_pct + "%" : null} value={short(flow.done)} title={inr(flow.done)} pct={fp(flow.done)} barColor="#7F77DD" onClick={goTab("estimate")} />
            : null}
          <Line label={t("pdash.flow_billed")} value={short(flow.billed)} title={inr(flow.billed)} pct={fp(flow.billed)} barColor="#AFA9EC" onClick={see("invoice")} muted={!(flow.billed > 0)} />
          <Line label={t("pdash.flow_received")} value={short(flow.received)} title={inr(flow.received)} pct={fp(flow.received)} barColor={T.grn} onClick={see("received")} muted={!(flow.received > 0)} />
          {flow.to_receive >= 0
            ? <Line top label={t("pdash.v_to_receive")} hint={flow.to_receive > 0 && age[0] ? t(age[0]) : null} value={short(flow.to_receive)} title={inr(flow.to_receive)}
                color={flow.to_receive > 0 ? age[1] : T.t1} onClick={see("to_receive")} />
            : <Line top label={t("pdash.v_advance")} value={short(-flow.to_receive)} title={inr(-flow.to_receive)} color={T.grn} onClick={see("to_receive")} />}
          {num(flow.to_invoice) > 0 ? <Line label={t("pdash.v_to_invoice")} value={short(flow.to_invoice)} title={inr(flow.to_invoice)} onClick={goTab("estimate", "invoice")} /> : null}
          {flow.billed_two_books ? <div style={{ ...small, color: T.amb, marginTop: 6 }}>{t("profit.billed_two_books", { est: short(flow.billed_estimate), led: short(flow.billed_ledger) })}</div> : null}
          {!has(flow.done) ? <div style={{ ...small, marginTop: 6 }}>{t("pdash.flow_no_done")}</div> : null}
        </div>

        <div style={card}>
          <div style={head}>{t("pdash.v_cost_where")}</div>
          {costRows.map(([b, k, v]) => (
            <Line key={b} label={t(k)} value={short(v)} title={inr(v)} pct={cp(v)} onClick={see(b)} muted={!(num(v) !== 0)} />
          ))}
          <Line top label={t("profit.payables", { n: num(payables.bills) })} value={short(payables.unpaid)} title={inr(payables.unpaid)} onClick={see("payables")}
            hint={num(payables.overdue) > 0 ? t("pdash.v_overdue", { amt: short(payables.overdue) }) : null} muted={!(num(payables.unpaid) > 0)} />
          {pend ? (
            <div style={{ marginTop: 8, padding: "8px 10px", background: T.ambL, borderRadius: 8, fontSize: 12, color: T.amb, lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700 }}>{t("pdash.pend_title")}</div>
              {pending.ra_count > 0 ? <div><button type="button" style={{ ...plain, textDecoration: "underline dotted" }} onClick={see("ra_pending")} data-testid="smv-pend">{t("pdash.pend_ra", { n: pending.ra_count, amt: short(pending.ra_bills) })} ›</button></div> : null}
              {pending.store_transit > 0 ? <div><button type="button" style={{ ...plain, textDecoration: "underline dotted" }} onClick={see("store_transit")} data-testid="smv-pend">{t("pdash.pend_store", { amt: short(pending.store_transit) })} ›</button></div> : null}
              {pending.grn_count > 0 ? <div><button type="button" style={{ ...plain, textDecoration: "underline dotted" }} onClick={see("grn_unbilled")} data-testid="smv-pend">
                {t("pdash.pend_grn", { n: pending.grn_count }) + (pending.grn_known > 0 ? " · " + t("pdash.pend_grn_known", { amt: short(pending.grn_known) }) : "")
                  + (pending.grn_no_rate_lines > 0 ? " · " + t("pdash.pend_grn_norate", { n: pending.grn_no_rate_lines }) : "")} ›</button></div> : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Budget vs asli | Site ka cash ── */}
      <div style={{ display: "grid", gridTemplateColumns: two, gap: 12 }}>
        <div style={card}>
          <div style={{ ...head, display: "flex", justifyContent: "space-between", gap: 8 }}>
            <span>{t("pdash.budget_title")}</span>
            {onGoTab ? <button type="button" onClick={goTab("budget")} style={{ ...plain, fontSize: 11.5, fontWeight: 400, color: T.ind }}>{t("plines.tab_budget")} ›</button> : null}
          </div>
          {!budget ? <div style={{ fontSize: 12.5, color: T.t3, lineHeight: 1.55 }}>{t("pdash.budget_none")}</div> : (<>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 6 }}>
              <span style={{ color: T.t2 }}>{t("pdash.b_used", { cost: short(cost.total), budget: short(budget.total) })}</span>
              <b style={{ color: over ? T.red : T.t1 }}>{vb.used_pct != null ? vb.used_pct + "%" : "—"}</b>
            </div>
            <BudgetBar value={cost.total} max={budget.total} over={over} />
            <div style={{ fontSize: 12.5, marginTop: 8, color: over ? T.red : T.grn, fontWeight: 600 }}>
              {over ? t("pdash.b_over", { amt: short(vb.over_now), pct: vb.over_pct }) : t("pdash.b_under", { amt: short(-vb.over_now) })}
            </div>
            {pending.ra_bills > 0 || unbilled > 0 ? (
              <div style={{ ...small, marginTop: 3, color: overPend ? T.red : T.t3 }}>
                {overPend ? t("pdash.b_over_pend", { amt: short(vb.over_with_pending) }) : t("pdash.b_under_pend", { amt: short(-vb.over_with_pending) })}
              </div>
            ) : null}
            <div style={{ ...small, marginTop: 6 }}>
              {(budget.source === "task" ? t("pdash.k_budget_task", { status: t("pdash.bst_" + (budget.status || "draft")) }) : t("pdash.k_budget_sqft"))
                + (profit.plan != null ? " · " + t("pdash.k_plan", { amt: short(profit.plan) }) : "")}
            </div>
            {categories.length > 0 ? (
              <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "84px minmax(0,1fr) 128px", gap: "8px 10px", alignItems: "center", fontSize: 12.5 }}>
                {categories.map((c) => (
                  <React.Fragment key={c.key}>
                    <span style={{ color: T.t2 }}>{t("pdash.cat_" + c.key)}</span>
                    <BudgetBar value={c.actual} max={c.budget || c.actual || 1} over={c.over > 0.5} />
                    <span style={{ textAlign: "right", color: c.over > 0.5 ? T.red : T.t1, fontVariantNumeric: "tabular-nums" }} title={`${inr(c.actual)} / ${inr(c.budget)}`}>
                      {short(c.actual)} / {short(c.budget)}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            ) : null}
            {categories.some((c) => c.over > 0.5) ? (
              <div style={{ fontSize: 12, color: T.red, marginTop: 8 }}>
                {categories.filter((c) => c.over > 0.5).map((c) => t("pdash.cat_over", { cat: t("pdash.cat_" + c.key), amt: short(c.over), pct: c.used_pct })).join(" · ")}
              </div>
            ) : null}
            {budget.source === "task" && categories.length === 0 ? <div style={{ ...small, marginTop: 8 }}>{t("pdash.cat_none")}</div> : null}
            {budget.source === "task" && budget.status !== "approved" ? <div style={{ ...small, marginTop: 6, color: T.amb }}>{t("pdash.b_not_approved")}</div> : null}
          </>)}
        </div>

        <div style={card}>
          <div style={head}>{t("pdash.v_cash")}</div>
          <Line label={t("pdash.flow_received")} value={short(cash.received)} title={inr(cash.received)} onClick={see("received")} />
          <Line label={t("pdash.v_paid_out")} value={short(cash.paid_out)} title={inr(cash.paid_out)} />
          <Line top label={t("pdash.v_cash_net")} value={short(cash.net)} title={inr(cash.net)} color={num(cash.net) >= 0 ? T.grn : T.red} />
          <div style={{ ...small, marginTop: 6 }}>{t("pdash.v_cash_note")}</div>
        </div>
      </div>

      {/* ── ₹ / sq ft ── */}
      {psfCells.length ? (
        <div style={card}>
          <div style={head}>{t("pdash.v_psf_title", { area: Math.round(area).toLocaleString("en-IN") })}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))", gap: 8 }}>
            {psfCells.map(([k, v, signed]) => (
              <div key={k} style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: T.t3 }}>{t(k)}</div>
                <div style={{ fontSize: 14.5, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: signed && has(v) ? (num(v) >= 0 ? T.grn : T.red) : T.t1 }}>{has(v) ? inr(v) : "—"}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* ── 12 mahine ── */}
      <div style={card}>
        <div style={head}>{t("pdash.trend_title")}</div>
        <Trend data={data.trend} />
      </div>
      <div style={{ ...small, lineHeight: 1.5 }}>{t("pdash.foot")}</div>

      {lines ? <ProfitLinesDrawer projectId={projectId} bucket={lines} onClose={() => setLines(null)} onGoTab={onGoTab} /> : null}
    </div>
  );
}

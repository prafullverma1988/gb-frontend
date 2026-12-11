// Sanchalan HQ — platform panel (pehle "SaaS Admin", sirf super-admin ka).
// 6 Dec 2026 se HQ team (support / sales / onboarding…) bhi — har desk ek
// permission ke peeche (backend utils/saasAccess.js), shell neeche.
//
// Split into src/modules/saas/* after the tab merge: the shared primitives,
// the company detail surface and the Customers surface each own a file, and
// this one keeps the shell plus the platform-wide tabs.
import { useState, useEffect, useCallback } from "react";
import PickSelect from "../components/PickSelect";
import { BundleView, fmtTicketTime } from "./shared/TicketBundle";
import { apiFetch, T, fmtDate, fmtDateTime, fmtNum, fmtMoney,
         IcBuilding, IcUsers, IcPlus, IcX, IcChk,
         IcRefresh, IcLock, IcClip, IcDownload, IcShield, IcActivity,
         IcDollar, IcCog, IcChevR, IcChevL, IcFilter, IcLogin, th, td } from "./saas/tokens";
import { Toast, Toggle, StatCard, KpiGrid, Badge, Btn, EmptyState, TableHeader, Page, Card, Chips, SearchBox,
         Toolbar, Callout, Skeleton, Modal, Menu, tb, lbl, inputBase, TY } from "./saas/ui";
import CompanyDetailPage from "./saas/CompanyDetailPage";
import { AiModelsPanel } from "./saas/AiModels";
import TabAiBilling from "./saas/AiBilling";
import TabCustomers from "./saas/Customers";
import TabPartners from "./saas/Partners";
import TabCompanies from "./saas/Companies";
import TeamDesk from "./saas/team/TeamDesk";
import SaaSLeadsModule from "./SaaSLeadsModule";
import { useHqAccess, hqCan, HqContext } from "./saas/hq";
import { DESKS, ALL_DESK_ITEMS as ALL_ITEMS, deskOpen } from "./saas/desks";


// ════════════════════════════════════════════════════════════════════════
// TAB 1: DASHBOARD / STATS
// ════════════════════════════════════════════════════════════════════════
// Dashboard ki list-rows (Billing gaps / Expiring / Churn / Top customers…) — ek hi naap.
const DL = {
  row:   { display:"flex", justifyContent:"space-between", alignItems:"center", gap:10, padding:"10px 16px", borderBottom:`1px solid ${T.b1}` },
  name:  { fontSize:13, fontWeight:600, color:T.t1, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" },
  meta:  { fontSize:11.5, color:T.t4, marginTop:2 },
  empty: { padding:"26px 16px", textAlign:"center", color:T.t4, fontSize:12 },
  list:  (h) => ({ maxHeight:h, overflowY:"auto" }),
  avatar:{ width:28, height:28, borderRadius:7, background:T.surfaceB, border:`1px solid ${T.b1}`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, fontSize:12, fontWeight:600, color:T.t2 },
};

// Chhota bar chart (MRR trend / company growth) — ek rang, bina gradient.
function MiniBars({ rows, val, top, sub, height = 130 }) {
  const max = Math.max(...rows.map(val), 1);
  return (
    <div style={{ display:"flex", alignItems:"flex-end", gap:10, height }}>
      {rows.map((g, i) => {
        const v = val(g);
        return (
          <div key={i} style={{ flex:1, height:"100%", display:"flex", flexDirection:"column", justifyContent:"flex-end", alignItems:"center", gap:4, minWidth:0 }}>
            <div style={{ fontSize:11, fontWeight:600, color:T.t2, fontVariantNumeric:"tabular-nums" }}>{top(v)}</div>
            <div style={{ width:"100%", maxWidth:44, height:`${Math.max((v / max) * 70, 4)}%`, background:T.blu, opacity:0.85, borderRadius:"4px 4px 0 0" }}/>
            <div style={{ fontSize:11, color:T.t4, whiteSpace:"nowrap" }}>{g.month.split("-")[1]}/{g.month.split("-")[0].slice(2)}</div>
            {sub && <div style={{ fontSize:11, color:T.t4 }}>{sub(g)}</div>}
          </div>
        );
      })}
    </div>
  );
}

// Platform ops — scheduler, email queue and the auto-email switch. These were
// the only genuinely useful controls on the old CRM & Health tab, so they moved
// onto the Dashboard rather than dying with it.
function PlatformOps({ setOuterToast }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiFetch("/saas-admin/crm-dashboard").then(r => setD(r.success ? r.data : null)).catch(() => setD(null));
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (path, label) => {
    setBusy(true);
    const res = await apiFetch(path, { method: "POST" });
    setBusy(false);
    setOuterToast({ msg: res.success ? (res.message || label + " done") : (res.message || label + " failed"), type: res.success ? "success" : "error" });
    load();
  };

  const toggleAutoEmails = async (next) => {
    await apiFetch("/saas-admin/platform-settings", { method: "PUT", body: { auto_emails_enabled: next } });
    setOuterToast({ msg: next ? "Auto emails ON" : "Auto emails OFF", type: "success" });
    load();
  };

  const em = d?.email_stats || {};
  const autoOn = String(d?.settings?.auto_emails_enabled ?? "1") === "1";

  return (
    <Card title="Platform Ops" right={<IcCog size={14} color={T.t4}/>} pad={0}>
      <div style={{ ...DL.row, padding:"12px 16px" }}>
        <div>
          <div style={{ fontSize:13, fontWeight:600, color:T.t1 }}>Auto emails</div>
          <div style={DL.meta}>{em.sent || 0} sent · {em.queued || 0} queued · {em.failed || 0} failed</div>
        </div>
        <Toggle value={autoOn} onChange={toggleAutoEmails}/>
      </div>
      <div style={{ ...DL.row, padding:"12px 16px", borderBottom:"none" }}>
        <div>
          <div style={{ fontSize:13, fontWeight:600, color:T.t1 }}>Scheduler</div>
          <div style={DL.meta}>Last run: {d?.last_scheduler_run ? fmtDateTime(d.last_scheduler_run) : "never"}</div>
        </div>
        <div style={{ display:"flex", gap:6 }}>
          <Btn size="sm" variant="outline" disabled={busy} onClick={() => run("/saas-admin/email-queue/flush", "Flush emails")}>Flush Emails</Btn>
          <Btn size="sm" disabled={busy} onClick={() => run("/saas-admin/scheduler/run", "Scheduler")}>{busy ? "..." : "Run Now"}</Btn>
        </div>
      </div>
    </Card>
  );
}

// ── "IS HAFTE KA KAAM" ────────────────────────────────────────────────
// Ek line, Dashboard ke sabse upar (header ke theek neeche). Data alag aata
// hai, isliye stats ke loading/error se iska dikhna nahi rukta.
// Jahan ginti 0 hai wo chip dikhta hi nahi — 0 dikhana shor hai, kaam nahi.
function WeeklyWork({ onJump }) {
  const [items, setItems] = useState(null);

  useEffect(() => {
    apiFetch("/support-bot/saas/weekly-work")
      .then(r => setItems(r && r.success && Array.isArray(r.data) ? r.data : []))
      .catch(() => setItems([]));
  }, []);

  if (!items) return null;
  const live = items.filter(i => Number(i.n) > 0);
  if (!live.length) return null;

  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", marginBottom:16,
      background:T.surface, border:`1px solid ${T.b1}`, borderRadius:10, padding:"10px 14px" }}>
      <span style={{ fontSize:12, fontWeight:600, color:T.t3, marginRight:4 }}>Is hafte ka kaam</span>
      {live.map(i => (
        <button key={i.key} onClick={() => onJump && onJump(i.tab)} className="hqk-chip"
          style={{ display:"inline-flex", alignItems:"center", gap:6, height:28, padding:"0 10px", borderRadius:999,
            border:`1px solid ${i.warn ? T.redM : T.b1}`, background:i.warn ? T.redL : T.surface,
            cursor:"pointer", fontFamily:"inherit" }}>
          <span style={{ fontSize:12.5, fontWeight:700, color:i.warn ? T.red : T.t1, fontVariantNumeric:"tabular-nums" }}>{i.n}</span>
          <span style={{ fontSize:12, color:i.warn ? T.red : T.t2 }}>{i.label}</span>
        </button>
      ))}
    </div>
  );
}

function TabStats({ onJump }) {
  const [data, setData] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const load = () => {
    setLoading(true);
    Promise.all([
      apiFetch("/saas-admin/stats"),
      apiFetch("/saas-admin/metrics"),
    ]).then(([r1, r2]) => {
      setData(r1.success ? r1.data : null);
      setMetrics(r2.success ? r2.data : null);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const daysUntil = (dateStr) => {
    if (!dateStr) return null;
    const diff = Math.ceil((new Date(dateStr) - new Date()) / 86400000);
    return diff;
  };
  const daysSince = (dateStr) => {
    if (!dateStr) return "Never";
    const diff = Math.floor((new Date() - new Date(dateStr)) / 86400000);
    return diff === 0 ? "Today" : `${diff}d ago`;
  };

  const actionIcon = a => {
    const map = { LOGIN: IcLogin, CREATE: IcPlus, UPDATE: IcCog, DELETE: IcX, EXPORT: IcDownload, DEACTIVATE: IcX, REACTIVATE: IcChk };
    const C = map[a] || IcActivity;
    return <C size={13} color={T.t3}/>;
  };
  const actionColor = a => ({ LOGIN:T.blu, CREATE:T.grn, UPDATE:T.amb, DELETE:T.red, EXPORT:T.pur, DEACTIVATE:T.red, REACTIVATE:T.grn }[a] || T.slt);

  const kpi = metrics?.kpi || {};
  const grid4 = { gridTemplateColumns:"repeat(4, minmax(0, 1fr))" };

  return (
    <Page title="Dashboard" sub="Revenue, billing gaps and platform health"
      actions={<Btn onClick={load} variant="outline" disabled={loading}><IcRefresh size={13}/> Refresh</Btn>}>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}
      <WeeklyWork onJump={onJump}/>

      {loading ? <Card><Skeleton rows={6}/></Card> : !data ? (
        <Card>
          <EmptyState Icon={IcActivity} title="Failed to load stats" action={<Btn onClick={load} variant="outline"><IcRefresh size={13}/> Retry</Btn>}/>
        </Card>
      ) : (<>
      {/* Money — all of it from real client contracts (utils/saasRevenue.js) */}
      <KpiGrid style={{ ...grid4, marginBottom:12 }}>
        {/* Suspended clients are outside MRR/ARR (SAAS-04) — their contract value and unpaid
            invoices are called out separately instead of silently counting as live revenue. */}
        <StatCard label="MRR"          value={"₹" + fmtMoney(kpi.mrr || 0)}
          sub={`ARR: ₹${fmtMoney(kpi.arr || 0)} · ${kpi.active_subs || 0} contracts` + (kpi.suspended_acv > 0 ? ` · excl. ₹${fmtMoney(kpi.suspended_acv)} ACV of suspended clients` : "")}
          Icon={IcDollar}/>
        <StatCard label="Collected"    value={"₹" + fmtMoney(kpi.collected || 0)}   sub="paid invoices, incl. GST" Icon={IcChk}/>
        <StatCard label="Outstanding"  value={"₹" + fmtMoney(kpi.outstanding || 0)}
          sub={(kpi.overdue_count > 0 ? `${kpi.overdue_count} overdue · ₹${fmtMoney(kpi.overdue)}` : "nothing overdue") + (kpi.outstanding_suspended > 0 ? ` · ₹${fmtMoney(kpi.outstanding_suspended)} from suspended clients` : "")}
          tone={kpi.overdue_count > 0 ? "danger" : undefined} Icon={IcActivity}/>
        {/* Replaces the old "Free Trial" card. Trials were counted from the
            legacy plan table that nothing enforces; an unbilled live customer
            is the number that actually costs money. */}
        <StatCard label="Billing Gaps" value={fmtNum(kpi.billing_gap_count || 0)}
          sub={kpi.billing_gap_count > 0 ? "live but not billed" : "every customer is billed"}
          tone={kpi.billing_gap_count > 0 ? "warn" : undefined} Icon={IcClip}/>
      </KpiGrid>

      {/* Tenancy + health */}
      <KpiGrid style={grid4}>
        <StatCard label="Companies"     value={fmtNum(kpi.total || data.companies.total)} sub={`${kpi.billed || 0} billed · ${kpi.unbilled || 0} unbilled`} Icon={IcBuilding}/>
        <StatCard label="Total Users"   value={fmtNum(data.users.total)}          sub={`${data.users.active||0} active`} Icon={IcUsers}/>
        <StatCard label="Expiring Soon" value={fmtNum(kpi.expiring_count || 0)}   sub="contracts, next 30 days" tone={kpi.expiring_count > 0 ? "warn" : undefined} Icon={IcActivity}/>
        <StatCard label="Churn Risk"    value={fmtNum(kpi.churn_risk_count || 0)} sub="no login 15+ days" tone={kpi.churn_risk_count > 0 ? "danger" : undefined} Icon={IcShield}/>
      </KpiGrid>

      {/* Retention alerts row — safed card; rang sirf ginti ke badge me */}
      {metrics && (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(3, minmax(0, 1fr))", gap:12, marginBottom:20 }}>
          {/* Billing gaps — replaces "Trial Ending Soon", which counted rows in
              the legacy plan table. This is the state that actually loses money:
              a customer working normally that nobody is invoicing. */}
          <Card title="Billing gaps" pad={0}
            right={<Badge text={`${(metrics.billing_gaps||[]).length} customers`} tone={(metrics.billing_gaps||[]).length ? "warn" : "neutral"}/>}>
            <div style={DL.list(220)}>
              {(metrics.billing_gaps||[]).length === 0 && <div style={DL.empty}>Every live customer is billed</div>}
              {(metrics.billing_gaps||[]).map((c, i) => (
                <div key={i} style={DL.row}>
                  <div style={{ minWidth:0 }}>
                    <div style={DL.name}>{c.name}</div>
                    <div style={DL.meta}>{c.company_count} {c.company_count === 1 ? "company" : "companies"}</div>
                  </div>
                  <Badge text={c.sub_status ? c.sub_status.toUpperCase() : "NO SUB"} color={T.amb}/>
                </div>
              ))}
            </div>
          </Card>

          {/* Expiring subscriptions */}
          <Card title="Expiring Soon (7d)" pad={0}
            right={<Badge text={`${(metrics.expiring_soon||[]).length} subs`} tone={(metrics.expiring_soon||[]).length ? "warn" : "neutral"}/>}>
            <div style={DL.list(220)}>
              {(metrics.expiring_soon||[]).length === 0 && <div style={DL.empty}>None expiring</div>}
              {(metrics.expiring_soon||[]).map((c, i) => {
                const d = daysUntil(c.end_date);
                return (
                  <div key={i} style={DL.row}>
                    <div style={{ minWidth:0 }}>
                      <div style={DL.name}>{c.name}</div>
                      {/* Client contract, not a per-company plan row */}
                      <div style={DL.meta}>
                        ₹{fmtMoney(c.base_annual_value)}/yr · {c.company_count} {c.company_count === 1 ? "company" : "companies"}
                      </div>
                    </div>
                    <Badge text={d <= 0 ? "Today" : `${d}d`} tone={d <= 2 ? "danger" : "warn"}/>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Churn risk */}
          <Card title="Churn Risk" pad={0}
            right={<Badge text={`${(metrics.churn_risk||[]).length} at risk`} tone={(metrics.churn_risk||[]).length ? "danger" : "neutral"}/>}>
            <div style={DL.list(220)}>
              {(metrics.churn_risk||[]).length === 0 && <div style={DL.empty}>All customers active ✓</div>}
              {(metrics.churn_risk||[]).map((c, i) => (
                <div key={i} style={DL.row}>
                  <div style={{ minWidth:0 }}>
                    <div style={DL.name}>{c.name}</div>
                    <div style={DL.meta}>{c.client_name || "no client"}</div>
                  </div>
                  <span style={{ fontSize:12, color:T.red, fontWeight:600, whiteSpace:"nowrap" }}>{daysSince(c.last_login)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* MRR trend + Top customers */}
      {metrics && (
        <div style={{ display:"grid", gridTemplateColumns:"minmax(0, 1.3fr) minmax(0, 1fr)", gap:12, marginBottom:20 }}>
          <Card title="MRR Trend (6 months)">
            {(metrics.mrr_trend||[]).length === 0 ? (
              <div style={DL.empty}>No subscription revenue data yet</div>
            ) : (
              <MiniBars rows={metrics.mrr_trend} val={g => parseFloat(g.mrr) || 0} top={v => "₹" + fmtMoney(v)} sub={g => "+" + g.new_subs} height={150}/>
            )}
          </Card>

          <Card title="Top Customers by Revenue" pad={0}>
            <div style={DL.list(240)}>
              {(metrics.top_customers||[]).length === 0 && <div style={DL.empty}>No paid customers yet</div>}
              {(metrics.top_customers||[]).map((c, i) => (
                <div key={i} style={DL.row}>
                  <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
                    <div style={{ ...DL.avatar, width:24, height:24, borderRadius:6, fontSize:11 }}>{i+1}</div>
                    <div style={{ minWidth:0 }}>
                      <div style={DL.name}>{c.name}</div>
                      <div style={DL.meta}>
                        {c.company_count} {c.company_count === 1 ? "company" : "companies"} · {c.user_count} users
                        {parseFloat(c.total_paid) > 0 ? ` · ₹${fmtMoney(c.total_paid)} collected` : " · nothing collected yet"}
                      </div>
                    </div>
                  </div>
                  {/* Contracted annual value — the honest ranking key. "Collected"
                      stays in the subtitle because invoices may not be paid yet. */}
                  <div style={{ textAlign:"right", flexShrink:0 }}>
                    <div style={{ fontSize:13, fontWeight:600, color:T.t1, fontVariantNumeric:"tabular-nums" }}>₹{fmtMoney(c.acv)}</div>
                    <div style={{ fontSize:11, color:T.t4 }}>ACV / yr</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <div style={{ display:"grid", gridTemplateColumns:"repeat(2, minmax(0, 1fr))", gap:12, marginBottom:20 }}>
        {/* Company breakdown */}
        <Card title="Company Overview" right={<span style={{ fontSize:12, color:T.t4 }}>{data.company_stats?.length || 0} total</span>} pad={0}>
          <div style={DL.list(300)}>
            {(data.company_stats||[]).map((c, i) => (
              <div key={i} style={{ display:"grid", gridTemplateColumns:"minmax(0, 1.6fr) 70px 70px 96px", gap:8, padding:"10px 16px", borderBottom:`1px solid ${T.b1}`, alignItems:"center" }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
                  <div style={DL.avatar}>{c.name[0]}</div>
                  <div style={{ minWidth:0 }}>
                    <div style={DL.name}>{c.name}</div>
                    {!c.is_active && <Badge text="Inactive" tone="danger"/>}
                  </div>
                </div>
                <div style={{ fontSize:12.5, color:T.t2, textAlign:"right", fontVariantNumeric:"tabular-nums" }}>{c.users} <span style={{ fontSize:11, color:T.t4 }}>users</span></div>
                <div style={{ fontSize:12.5, color:T.t2, textAlign:"right", fontVariantNumeric:"tabular-nums" }}>{c.projects} <span style={{ fontSize:11, color:T.t4 }}>proj</span></div>
                <div title="Received from the company's clients (receipts)" style={{ fontSize:12.5, fontWeight:600, color:T.t1, textAlign:"right", fontVariantNumeric:"tabular-nums" }}>{fmtMoney(c.revenue)} <span style={{ fontSize:11, color:T.t4, fontWeight:400 }}>recd</span></div>
              </div>
            ))}
            {(!data.company_stats || data.company_stats.length === 0) && (
              <div style={DL.empty}>No companies yet</div>
            )}
          </div>
        </Card>

        {/* Recent audit activity */}
        <Card title="Recent Activity" right={<IcActivity size={14} color={T.t4}/>} pad={0}>
          <div style={DL.list(300)}>
            {(data.recent_audit||[]).length === 0 && (
              <div style={DL.empty}>No activity yet. Audit logging is active!</div>
            )}
            {(data.recent_audit||[]).map((a, i) => (
              <div key={i} style={{ display:"flex", alignItems:"flex-start", gap:10, padding:"10px 16px", borderBottom:`1px solid ${T.b1}` }}>
                <div style={{ ...DL.avatar, marginTop:1 }}>{actionIcon(a.action)}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:12.5, color:T.t1 }}>
                    <strong style={{ fontWeight:600 }}>{a.user_name || "System"}</strong>{" "}
                    <span style={{ color:actionColor(a.action), fontWeight:600, fontSize:11 }}>{a.action}</span>{" "}
                    <span style={{ color:T.t3 }}>{a.entity_type}</span>
                    {a.entity_id && <span style={{ color:T.t4 }}> #{a.entity_id}</span>}
                  </div>
                  <div style={DL.meta}>
                    {a.company_name || "Platform"} · {fmtDateTime(a.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Module usage + growth + ops */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3, minmax(0, 1fr))", gap:12 }}>
        {/* Module usage */}
        <Card title="Module Adoption">
          {(data.module_usage||[]).length === 0 && <div style={DL.empty}>No modules assigned yet</div>}
          {(data.module_usage||[]).map((m, i) => (
            <div key={i} style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
              <div style={{ width:90, fontSize:12.5, color:T.t2, fontWeight:500, textTransform:"capitalize", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{m.module_key}</div>
              <div style={{ flex:1, height:6, background:T.b1, borderRadius:3, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${Math.min((m.company_count / Math.max(data.companies.total,1))*100, 100)}%`, background:T.blu, borderRadius:3 }}/>
              </div>
              <div style={{ width:24, fontSize:12, fontWeight:600, color:T.t1, textAlign:"right", fontVariantNumeric:"tabular-nums" }}>{m.company_count}</div>
            </div>
          ))}
        </Card>

        {/* Company growth */}
        <Card title="Company Growth (6 months)">
          {(data.growth||[]).length === 0 ? (
            <div style={DL.empty}>Not enough data yet</div>
          ) : (
            <MiniBars rows={data.growth} val={g => Number(g.count) || 0} top={v => v} height={130}/>
          )}
        </Card>

        {/* Platform Ops — the useful half of the old CRM & Health tab.
            The rest of that tab (health distribution, at-risk list) duplicated
            the churn-risk card above, so it went with the tab. */}
        <PlatformOps setOuterToast={setToast}/>
      </div>
      </>)}
    </Page>
  );
}


// ════════════════════════════════════════════════════════════════════════
// TAB 4: ALL USERS (Enhanced)
// ════════════════════════════════════════════════════════════════════════
function TabUsers() {
  const [users, setUsers]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [toast, setToast]   = useState(null);

  const load = () => {
    setLoading(true);
    apiFetch("/saas-admin/users").then(res => {
      if (res.success) setUsers(res.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = users.filter(u =>
    u.name.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase()) ||
    (u.company_name||"").toLowerCase().includes(search.toLowerCase())
  );

  const cols = "minmax(0,1.5fr) minmax(0,2fr) minmax(0,1.5fr) 130px 90px 100px";

  return (
    <Page title="All Users" sub={`${users.length} users across all companies`}
      actions={<SearchBox value={search} onChange={setSearch} placeholder="Search name, email, company..." width={280}/>}>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}

      {loading ? <Card><Skeleton rows={8}/></Card> : (
        <div className="gbf-box" style={tb.wrap}>
          <TableHeader columns={["Name","Email","Company","Role","Status","Last Login"]} gridCols={cols}/>
          {filtered.length === 0 && <EmptyState Icon={IcUsers} title="No users found"/>}
          {filtered.map((u, i) => (
            <div key={u.id} className="hqk-row" style={{ ...tb.line(cols), borderBottom: i < filtered.length-1 ? `1px solid ${T.b1}` : "none" }}>
              <div style={{ ...tb.primary, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{u.name}</div>
              <div style={{ fontSize:12.5, color:T.t3, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{u.email}</div>
              <div style={{ fontSize:12.5, color:T.t2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{u.company_name}</div>
              <div><Badge text={u.role.replace("_"," ")} tone="neutral"/></div>
              <div><Badge text={u.is_active ? "Active" : "Inactive"} tone={u.is_active ? "ok" : "danger"}/></div>
              <div style={{ fontSize:12, color:T.t4 }}>{u.last_login ? fmtDate(u.last_login) : "Never"}</div>
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}

// ════════════════════════════════════════════════════════════════════════
// TAB 5: AUDIT LOGS (NEW)
// ════════════════════════════════════════════════════════════════════════
// Log kis JAGAH ka hai — "role #73" se kisi ko pata nahi chalta, par
// "Settings > Roles" se turant. entity_type ka pehla milta-julta tukda
// dekhte hain; na mile to entity_type hi (jhooth nahi bolna).
const AUDIT_WHERE = [
  [/^tender_alignment|^alignment/, "Tenders > Map"],
  [/^tender_boq|^boq/, "Tenders > BOQ"],
  [/^tender_measurement|^ra_bill|^measurement/, "Tenders > MB / RA Bill"],
  [/^tender/, "Tenders"],
  [/^project_task|^task/, "Projects > Task"],
  [/^dpr/, "Projects > DPR"],
  [/^project/, "Projects"],
  [/^transaction|^payment|^wallet|^settlement/, "Finance"],
  [/^party|^client|^vendor/, "Finance > Party"],
  [/^customer_invoice|^invoice|^estimate/, "Billing"],
  [/^mr\b|^material_request|^po\b|^purchase|^rfq|^quotation/, "Procurement"],
  [/^grn|^wh_|^warehouse|^stock|^material/, "Store"],
  [/^attendance|^punch|^geofence/, "Attendance"],
  [/^payroll|^salary|^advance/, "Payroll"],
  [/^staff|^user|^role|^permission/, "Team & HR"],
  [/^equipment|^machinery|^fuel/, "Machinery & Fuel"],
  [/^subcon|^wo_/, "Sub-Con"],
  [/^design|^drawing/, "Design"],
  [/^lead|^crm/, "CRM"],
  [/^trip/, "Trips"],
  [/^mom|^meeting/, "MOM"],
  [/^structure/, "Tenders > Map"],
  [/^item$|^pending_pr/, "Store"],
  [/^ra-bill|^mb-commit/, "Tenders > MB / RA Bill"],
  [/^change-route/, "Trips"],
  [/^practice/, "Settings"],
  [/^chat|^bot_|^kb_gap/, "Sahayak AI"],
  [/^expense|^p2p|^topup|^account|^pending_bill|^mark-deposited|^receive-payment/, "Finance"],
  [/^ping|^presence/, "Live Location"],
  [/^fleet|^truck|^route|^load|^unload/, "Trips"],
  [/^service|^meter/, "Machinery & Fuel"],
  [/^store|^bundle|^batche|^add-stock|^reservation|^uom|^item/, "Store"],
  [/^worker|^labour_vendor/, "Sub-Con"],
  [/^categorie|^work-categorie|^master|^construction-type|^citie|^template/, "Master / Library"],
  [/^document/, "Documents"],
  [/^photo/, "Photos"],
  [/^customer-estimate/, "Billing"],
  [/^saas|^subscription|^client_subscription/, "SaaS Admin"],
  [/^rate|^labour-rate|^quoted-rate/, "Rates"],
  [/^company|^switch-company|^setting/, "Settings"],
];
// Bahut jagah logAudit me entity ki jagah URL ka tukda chala gaya hai —
// "submit", "approve", "read" koi JAGAH nahi, kaam ka naam hai. Aise par
// chip dikhana jhooth hoga, isliye khali lautate hain (UI chip chhod deta).
const AUDIT_ACTIONISH = /^(submit|approve|approve-rate|reject|reject-rate|confirm|confirm-receivable|reject-receivable|read|read-all|apply|apply-template|apply-library-stage|cancel|cancel-booking|execute|resolve|snooze|transfer|revert|revert-paid|edit|rename|new|duplicate|sync|sync-task|run|commit|preview|ignore|accept|activate|load-photo|unload-photo|pay|mark-paid|review|request|request-change|receive|issue|link|link-project|import|import-kml|extract|analyze|transcribe|ai-suggest|ai-apply|ai-plan|auto|auto-bill|auto-bill-sweep|seed|seed-demo|test|snapshot|percent|progres|statu|action|bulk|usage|discus|feedback|profile|pref|preference|language|user_language|change-password|assign-company|create-company|check-merger-eligibility|complete-sale|log-visit|job-cancel|factory-reset|recycle-bin|permanent-delete|relink-bill|send-to-procurement|pass-to-procurement|issue-from-procurement|ask-clarification|reply-clarification|billing-method|photo-policy|feature-type|line|stage|order|customer|prospect|premium|customization|amendment|addon|package|workflow|return|instrument)$/;
const auditWhere = (et) => {
  const s = String(et || "").toLowerCase();
  for (const [re, label] of AUDIT_WHERE) if (re.test(s)) return label;
  if (AUDIT_ACTIONISH.test(s)) return "";        // ye jagah hai hi nahi
  return s.replace(/[_-]/g, " ") || "";
};
function TabAuditLogs({ companies }) {
  const [logs, setLogs]         = useState([]);
  const [total, setTotal]       = useState(0);
  const [page, setPage]         = useState(1);
  const [loading, setLoading]   = useState(true);
  const [filters, setFilters]   = useState({ company_id:"", entity_type:"", action:"" });
  // Row par click = poora byora. List me DETAILS kat jaata hai aur "is cheez
  // par aur kya hua" wahan se kabhi pata nahi chalta.
  const [detail, setDetail]     = useState(null);   // {loading} | {log, timeline, same_day_by_user}

  const load = useCallback((p = 1) => {
    setLoading(true);
    const q = new URLSearchParams({ page: p, limit: 30 });
    if (filters.company_id) q.set("company_id", filters.company_id);
    if (filters.entity_type) q.set("entity_type", filters.entity_type);
    if (filters.action) q.set("action", filters.action);

    apiFetch("/saas-admin/audit-logs?" + q.toString()).then(res => {
      if (res.success) { setLogs(res.data); setTotal(res.total); setPage(p); }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [filters]);

  useEffect(() => { load(1); }, [load]);

  const totalPages = Math.ceil(total / 30);

  const actionColor = a => ({ LOGIN:T.blu, CREATE:T.grn, UPDATE:T.amb, DELETE:T.red, EXPORT:T.pur, DEACTIVATE:T.red, REACTIVATE:T.grn }[a] || T.slt);

  const ACTIONS = ["LOGIN","CREATE","UPDATE","DELETE","EXPORT","DEACTIVATE","REACTIVATE"];
  const ENTITIES = ["user","project","transaction","vendor","material_request","purchase_order","grn","company"];
  const sel = { ...inputBase, height:32, width:"auto", minWidth:160, fontSize:12.5, cursor:"pointer" };
  const cols = "130px minmax(0,1.2fr) 100px minmax(0,1fr) minmax(0,1.5fr) minmax(0,1fr) 110px";
  const secLbl = { fontSize:11, color:T.t4, fontWeight:600, textTransform:"uppercase", letterSpacing:".4px", marginBottom:6 };

  return (
    <Page title="Audit Logs" sub={`${fmtNum(total)} total events`}
      actions={<Btn onClick={() => load(1)} variant="outline"><IcRefresh size={13}/> Refresh</Btn>}>

      {/* Filters */}
      <Toolbar>
        <IcFilter size={14} color={T.t4}/>
        <PickSelect value={filters.company_id} onChange={e => setFilters(p=>({...p,company_id:e.target.value}))} style={sel}>
          <option value="">All Companies</option>
          {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </PickSelect>
        <PickSelect value={filters.action} onChange={e => setFilters(p=>({...p,action:e.target.value}))} style={sel}>
          <option value="">All Actions</option>
          {ACTIONS.map(a => <option key={a} value={a}>{a}</option>)}
        </PickSelect>
        <PickSelect value={filters.entity_type} onChange={e => setFilters(p=>({...p,entity_type:e.target.value}))} style={sel}>
          <option value="">All Entity Types</option>
          {ENTITIES.map(e => <option key={e} value={e}>{e.replace("_"," ")}</option>)}
        </PickSelect>
        {(filters.company_id || filters.action || filters.entity_type) && (
          <Btn size="sm" variant="ghost" color={T.red} onClick={() => setFilters({ company_id:"", entity_type:"", action:"" })}>
            Clear filters
          </Btn>
        )}
      </Toolbar>

      {loading ? <Card><Skeleton rows={10}/></Card> : (
        <div className="gbf-box" style={tb.wrap}>
          <TableHeader columns={["Time","User","Action","Entity","Details","Company","IP"]} gridCols={cols}/>
          {logs.length === 0 && <EmptyState Icon={IcActivity} title="No audit logs found"/>}
          {logs.map((l, i) => {
            let details = "";
            try { const d = typeof l.details === "string" ? JSON.parse(l.details) : l.details; details = d ? Object.entries(d).map(([k,v])=>`${k}: ${v}`).join(", ") : ""; } catch(_) {}
            return (
              <div key={l.id} title="Poora byora dekhne ke liye click karo" className="hqk-row"
                onClick={()=>{
                  setDetail({ loading:true });
                  apiFetch("/saas-admin/audit-logs/" + l.id)
                    .then(r=>setDetail(r && r.success ? r.data : null)).catch(()=>setDetail(null));
                }}
                style={{ ...tb.line(cols), padding:"10px 16px", cursor:"pointer", borderBottom: i < logs.length-1 ? `1px solid ${T.b1}` : "none" }}>
                <div style={{ fontSize:12, color:T.t3, fontVariantNumeric:"tabular-nums" }}>{fmtDateTime(l.created_at)}</div>
                <div style={{ ...tb.primary, fontSize:12.5, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{l.user_name || "--"}</div>
                <div><Badge text={l.action} color={actionColor(l.action)}/></div>
                <div style={{ fontSize:12.5, color:T.t2, minWidth:0 }}>
                  {!!auditWhere(l.entity_type) && <div style={{ fontSize:11, fontWeight:600, color:T.blu }}>{auditWhere(l.entity_type)}</div>}
                  <div style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                    {l.entity_type.replace("_"," ")}{l.entity_id ? ` #${l.entity_id}` : ""}
                  </div>
                </div>
                <div style={{ fontSize:12, color:T.t3, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }} title={details}>
                  {details || "--"}
                </div>
                <div style={{ fontSize:12, color:T.t2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{l.company_name || "--"}</div>
                <div style={{ fontSize:11, color:T.t4, fontFamily:"monospace" }}>{l.ip_address || "--"}</div>
              </div>
            );
          })}
        </div>
      )}

      {detail && (() => {
        const d = detail.log;
        const when = (v) => { try { return fmtDateTime(v); } catch (e) { return String(v || ""); } };
        // details JSON ko padhne layak jodiyon me
        let pairs = null;
        try {
          let o = d && d.details;
          if (typeof o === "string") o = JSON.parse(o);
          if (o && typeof o === "object" && !Array.isArray(o)) {
            pairs = Object.entries(o).map(([k, v]) => [k, (v && typeof v === "object") ? JSON.stringify(v) : String(v)]);
          }
        } catch (_) {}
        const title = detail.loading ? "Load ho raha hai…" : !d ? "Byora nahi mila." :
          `${d.action} — ${String(d.entity_type||"").replace("_"," ")}${d.entity_id ? " #" + d.entity_id : ""}`;
        const sub = d && !detail.loading ? `${d.user_name || ("User #" + d.user_id)} · ${when(d.created_at)}` : null;
        return (
          <Modal title={title} sub={sub} onClose={()=>setDetail(null)} width={680} closeOnOverlay>
            {detail.loading ? <Skeleton rows={5}/> : !d ? null : (<>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:16 }}>
                {[["Kis jagah", auditWhere(d.entity_type) || "--"],
                  ["Company", d.company_name || "--"],
                  ["Kahan se (IP)", String(d.ip_address || "--").replace("::ffff:", "")],
                  ["Log id", "#" + d.id],
                  ["Us din isi aadmi ke kaam", String(detail.same_day_by_user || 0)]].map(([k,v])=>(
                  <div key={k} style={{ background:T.surfaceB, border:`1px solid ${T.b1}`, borderRadius:8, padding:"8px 12px" }}>
                    <div style={{ fontSize:11.5, color:T.t4 }}>{k}</div>
                    <div style={{ fontSize:13, color:T.t1, fontWeight:600, marginTop:2, wordBreak:"break-all" }}>{v}</div>
                  </div>
                ))}
              </div>

              {pairs && pairs.length ? (
                <div style={{ marginBottom:16 }}>
                  <div style={secLbl}>Kya hua</div>
                  <div style={{ border:`1px solid ${T.b1}`, borderRadius:8, overflow:"hidden" }}>
                    {pairs.map(([k,v],i)=>(
                      <div key={k} style={{ display:"grid", gridTemplateColumns:"190px 1fr", gap:10, padding:"8px 12px",
                        borderBottom: i < pairs.length-1 ? `1px solid ${T.b1}` : "none" }}>
                        <span style={{ fontSize:12, color:T.t3 }}>{k}</span>
                        <span style={{ fontSize:12.5, color:T.t1, wordBreak:"break-word" }}>{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize:12.5, color:T.t3, marginBottom:16 }}>Iske saath koi aur byora darj nahi hua.</div>
              )}

              {detail.timeline && detail.timeline.length > 1 && (
                <div>
                  <div style={secLbl}>Isi cheez par aur kya hua ({detail.timeline.length})</div>
                  <div style={{ border:`1px solid ${T.b1}`, borderRadius:8, maxHeight:220, overflowY:"auto" }}>
                    {detail.timeline.map((tl,i)=>(
                      <div key={tl.id} style={{ display:"flex", gap:10, alignItems:"center", padding:"8px 12px",
                        borderBottom: i < detail.timeline.length-1 ? `1px solid ${T.b1}` : "none",
                        background: tl.id === d.id ? T.surfaceB : "transparent" }}>
                        <span style={{ fontSize:12, color:T.t3, width:130, flexShrink:0 }}>{when(tl.created_at)}</span>
                        <Badge text={tl.action} color={actionColor(tl.action)}/>
                        <span style={{ fontSize:12, color:T.t2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{tl.user_name || "--"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>)}
          </Modal>
        );
      })()}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display:"flex", alignItems:"center", justifyContent:"flex-end", gap:8, marginTop:14 }}>
          <span style={{ fontSize:12.5, color:T.t3, marginRight:4 }}>Page {page} of {totalPages}</span>
          <Btn size="sm" variant="outline" onClick={() => load(page-1)} disabled={page <= 1} aria-label="Previous page"><IcChevL size={14}/></Btn>
          <Btn size="sm" variant="outline" onClick={() => load(page+1)} disabled={page >= totalPages} aria-label="Next page"><IcChevR size={14}/></Btn>
        </div>
      )}
    </Page>
  );
}


// ════════════════════════════════════════════════════════════════════════
// TAB: FEATURE REQUESTS (Phase 3) — Kanban board
// ════════════════════════════════════════════════════════════════════════
function TabFeatureRequests() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [edit, setEdit] = useState(null);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");

  const load = () => {
    setLoading(true);
    apiFetch("/saas-admin/feature-requests").then(res => {
      if (res.success) setRows(res.data || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  // Column ka rang sirf ek chhota dot (stage ka signal) — header safed.
  const COLUMNS = [
    { id:"new",             label:"New",             color:T.slt },
    { id:"under_review",    label:"Under Review",    color:T.pur },
    { id:"planned",         label:"Planned",         color:T.cyn },
    { id:"in_development",  label:"In Development",  color:T.blu },
    { id:"shipped",         label:"Shipped",         color:T.grn },
  ];

  const filtered = rows.filter(r => {
    if (priorityFilter !== "all" && r.priority !== priorityFilter) return false;
    if (search) {
      const s = search.toLowerCase();
      return (r.title||"").toLowerCase().includes(s)
          || (r.company_name||"").toLowerCase().includes(s)
          || (r.user_name||"").toLowerCase().includes(s);
    }
    return true;
  });

  // eslint-disable-next-line no-unused-vars
  const moveStatus = async (id, newStatus) => {
    const res = await apiFetch("/saas-admin/feature-requests/" + id, { method:"PUT", body:{ status: newStatus } });
    if (res.success) { setToast({ msg:"Status updated", type:"success" }); load(); }
    else setToast({ msg:"Update failed", type:"error" });
  };

  const saveEdit = async () => {
    const res = await apiFetch("/saas-admin/feature-requests/" + edit.id, {
      method:"PUT",
      body: { status: edit.status, priority: edit.priority, admin_notes: edit.admin_notes }
    });
    if (res.success) { setEdit(null); load(); setToast({ msg:"Request updated", type:"success" }); }
    else setToast({ msg:"Update failed", type:"error" });
  };

  const priorityColor = p => ({ critical:T.red, high:T.amb, medium:T.blu, low:T.slt }[p] || T.slt);
  const rejectedCount = rows.filter(r => r.status === "rejected").length;
  const PRIOS = ["all","critical","high","medium","low"];

  return (
    <Page title="Feature Requests" sub={`${rows.length} requests from ${new Set(rows.map(r=>r.company_id)).size} companies`}
      actions={<Btn onClick={load} variant="outline" disabled={loading}><IcRefresh size={13}/> Refresh</Btn>} wide>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}

      {/* Filters */}
      <Toolbar right={<SearchBox value={search} onChange={setSearch} placeholder="Search requests..." width={240}/>}>
        <Chips value={priorityFilter} onChange={setPriorityFilter}
          options={PRIOS.map(p => ({ id:p, label:p.charAt(0).toUpperCase() + p.slice(1),
            count: p === "all" ? rows.length : rows.filter(r => r.priority === p).length }))}/>
      </Toolbar>

      {loading ? <Card><Skeleton rows={6}/></Card> : (<>
      {/* Kanban board */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(5, minmax(0, 1fr))", gap:12, marginBottom:16 }}>
        {COLUMNS.map(col => {
          const colRows = filtered.filter(r => r.status === col.id);
          return (
            <div key={col.id} style={{ background:T.surfaceB, border:`1px solid ${T.b1}`, borderRadius:10, overflow:"hidden", display:"flex", flexDirection:"column", maxHeight:"calc(100vh - 260px)" }}>
              <div style={{ padding:"10px 12px", borderBottom:`1px solid ${T.b1}`, display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
                <span style={{ display:"inline-flex", alignItems:"center", gap:7, fontSize:12.5, fontWeight:600, color:T.t2 }}>
                  <span style={{ width:7, height:7, borderRadius:"50%", background:col.color }}/>{col.label}
                </span>
                <span style={{ fontSize:11, fontWeight:600, color:T.t3 }}>{colRows.length}</span>
              </div>
              <div style={{ padding:8, overflowY:"auto", flex:1 }}>
                {colRows.length === 0 && <div style={{ fontSize:12, color:T.t4, textAlign:"center", padding:"20px 0" }}>—</div>}
                {colRows.map(r => (
                  <div key={r.id} onClick={() => setEdit({ ...r })} className="hqk-click"
                    style={{ background:T.surface, border:`1px solid ${T.b1}`, borderRadius:8, padding:"10px 12px", marginBottom:8 }}>
                    <div style={{ fontSize:13, fontWeight:600, color:T.t1, marginBottom:3, lineHeight:1.35 }}>{r.title}</div>
                    <div style={{ fontSize:11.5, color:T.t3, marginBottom:8, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{r.company_name}</div>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:4 }}>
                      <Badge text={r.priority} color={priorityColor(r.priority)}/>
                      {r.module && <span style={{ fontSize:11, color:T.t4, textTransform:"capitalize" }}>{r.module}</span>}
                    </div>
                    <div style={{ fontSize:11, color:T.t4, marginTop:6 }}>by {r.user_name} · {fmtDate(r.created_at)}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {rejectedCount > 0 && (
        <div style={{ fontSize:12, color:T.t4, textAlign:"center" }}>+ {rejectedCount} rejected request{rejectedCount !== 1 ? "s" : ""} (use search to filter)</div>
      )}
      </>)}

      {/* Edit modal */}
      {edit && (
        <Modal title={edit.title} sub={`from ${edit.company_name} · ${edit.user_name} · ${fmtDateTime(edit.created_at)}`}
          onClose={() => setEdit(null)} width={560}
          footer={<><Btn onClick={() => setEdit(null)} variant="outline">Cancel</Btn><Btn onClick={saveEdit}>Save Changes</Btn></>}>
          <div style={{ marginBottom:16 }}>
            <label style={lbl}>Description</label>
            <div style={{ fontSize:13, color:T.t1, whiteSpace:"pre-wrap", padding:"10px 12px", background:T.surfaceB, borderRadius:8, border:`1px solid ${T.b1}`, lineHeight:1.5 }}>
              {edit.description || <em style={{ color:T.t4 }}>No description</em>}
            </div>
          </div>

          {edit.module && (
            <div style={{ marginBottom:16 }}>
              <label style={lbl}>Module</label>
              <Badge text={edit.module} tone="neutral"/>
            </div>
          )}

          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:16 }}>
            <div>
              <label style={lbl}>Status</label>
              <PickSelect value={edit.status} onChange={e => setEdit({ ...edit, status:e.target.value })} style={{ ...inputBase, cursor:"pointer" }}>
                <option value="new">New</option>
                <option value="under_review">Under Review</option>
                <option value="planned">Planned</option>
                <option value="in_development">In Development</option>
                <option value="shipped">Shipped</option>
                <option value="rejected">Rejected</option>
              </PickSelect>
            </div>
            <div>
              <label style={lbl}>Priority</label>
              <PickSelect value={edit.priority} onChange={e => setEdit({ ...edit, priority:e.target.value })} style={{ ...inputBase, cursor:"pointer" }}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </PickSelect>
            </div>
          </div>

          <div>
            <label style={lbl}>Admin Notes (internal)</label>
            <textarea value={edit.admin_notes || ""} onChange={e => setEdit({ ...edit, admin_notes:e.target.value })} className="hqk-in"
              placeholder="Internal notes, ETA, assigned dev, technical considerations..."
              style={{ ...inputBase, height:"auto", minHeight:90, padding:"9px 11px", resize:"vertical", lineHeight:1.5 }}/>
          </div>
        </Modal>
      )}
    </Page>
  );
}

// ════════════════════════════════════════════════════════════════════════
// TAB: SANCHALAN — Internal / Testing companies
// ════════════════════════════════════════════════════════════════════════
function TabSanchalan({ onOpenDetail }) {
  const [data, setData]       = useState({ companies: [], stats: {} });
  const [loading, setLoading] = useState(true);
  const [toast, setToast]     = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [allCompanies, setAllCompanies] = useState([]);
  const [addId, setAddId]     = useState("");
  const [addLabel, setAddLabel] = useState("Sanchalan Construction");
  // ── Demo templates (scenario-based seeders) ─────────────────────
  const [tplTarget, setTplTarget] = useState(null);      // company to apply template to
  const [templates, setTemplates] = useState([]);        // list of available templates
  const [selectedTpl, setSelectedTpl] = useState(null);  // chosen template id
  const [applyingTpl, setApplyingTpl] = useState(false);
  const [tplSearch, setTplSearch] = useState("");        // filter templates

  const openTemplatePicker = async (c) => {
    setTplTarget(c);
    setSelectedTpl(null);
    setTplSearch("");
    try {
      const r = await apiFetch("/saas-admin/sanchalan/templates");
      if (r.success) {
        const list = r.data || [];
        setTemplates(list);
        // Pre-select the recommended flagship so apply is often one click
        const rec = list.find(t => (t.tags || []).includes("flagship") || t.id === "full-flash-showcase");
        if (rec) setSelectedTpl(rec.id);
      }
    } catch(_) { setTemplates([]); }
  };

  const applyTemplate = async (forceId) => {
    // forceId (from double-click) wins; ignore non-string (e.g. a click event from the footer button)
    const tplId = (typeof forceId === "string" ? forceId : null) || selectedTpl;
    if (!tplTarget || !tplId || applyingTpl) return;
    const tpl = templates.find(t => t.id === tplId);
    if (tpl?.status === "stub") {
      setToast({ msg: "This template is coming soon. Pick a full template.", type: "error" });
      return;
    }
    if (!await window.confirmAsync(`Apply "${tpl?.name}" to ${tplTarget.name}?\n\nPrevious DEMO data (if any) will be wiped first. The ★ Shri Balaji template wipes ALL data of this demo company.\n\nContinue?`)) return;
    setApplyingTpl(true);
    const r = await apiFetch("/saas-admin/sanchalan/companies/" + tplTarget.id + "/apply-template", {
      method: "POST",
      body: { template_id: tplId, wipe: true },
    });
    setApplyingTpl(false);
    if (r.success) {
      const c = r.data?.result?.counts || {};
      const summary = Object.entries(c).map(([k,v]) => `${v} ${k}`).join(", ");
      setToast({ msg: `Template applied: ${summary || "done"}`, type: "success" });
      setTplTarget(null);
      setSelectedTpl(null);
      load();
    } else {
      setToast({ msg: r.message || "Apply failed", type: "error" });
    }
  };

  const load = useCallback(() => {
    setLoading(true);
    apiFetch("/saas-admin/sanchalan").then(res => {
      if (res.success) setData(res.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openAdd = async () => {
    try {
      const r = await apiFetch("/saas-admin/companies");
      if (r.success) setAllCompanies(r.data);
    } catch(_) {}
    setShowAdd(true);
  };

  const handleMark = async (id, label) => {
    const r = await apiFetch("/saas-admin/companies/" + id + "/toggle-internal", {
      method: "PUT",
      body: { is_internal: true, internal_label: label },
    });
    if (r.success) {
      setToast({ msg: r.message, type: "success" });
      setShowAdd(false);
      setAddId("");
      load();
    } else {
      setToast({ msg: r.message || "Failed", type: "error" });
    }
  };

  const runFactoryReset = async (c) => {
    if (!await window.confirmAsync(`⚠️ FACTORY RESET "${c.name}"?\n\nThis will delete ALL operational data — projects, finance, CRM, procurement, store, payroll, tasks — real and demo both. Company login, users, subscription stay intact.\n\nThis cannot be undone. Continue?`)) return;
    const r = await apiFetch("/saas-admin/sanchalan/" + c.id + "/factory-reset", { method: "POST" });
    if (r.success) {
      setToast({ msg: r.message, type: "success" });
      load();
    } else {
      setToast({ msg: r.message || "Reset failed", type: "error" });
    }
  };

  // Demo flag (SAAS-08): Apply Template / Seed / Factory Reset run only on a
  // company marked demo — "internal" also holds real companies (GB Buildcon).
  const handleDemo = async (c, flag) => {
    const msg = flag
      ? `Mark "${c.name}" as a DEMO company?\n\nApply Template and Factory Reset will then be allowed on it — both can DELETE all of this company's data (projects, finance, payroll, template users).\n\nOnly for a sandbox company with no real business data. Continue?`
      : `Remove the demo mark from "${c.name}"?\n\nApply Template and Factory Reset will refuse this company.`;
    if (!await window.confirmAsync(msg)) return;
    const r = await apiFetch("/saas-admin/companies/" + c.id + "/toggle-demo", {
      method: "PUT",
      body: { is_demo: flag },
    });
    if (r.success) {
      setToast({ msg: r.message, type: "success" });
      load();
    } else {
      setToast({ msg: r.message || "Failed", type: "error" });
    }
  };

  const handleUnmark = async (id, name) => {
    if (!await window.confirmAsync(`Move "${name}" back to regular customers list?`)) return;
    const r = await apiFetch("/saas-admin/companies/" + id + "/toggle-internal", {
      method: "PUT",
      body: { is_internal: false },
    });
    if (r.success) {
      setToast({ msg: r.message, type: "success" });
      load();
    } else {
      setToast({ msg: r.message || "Failed", type: "error" });
    }
  };

  const stats = data.stats || {};
  const companies = data.companies || [];

  // Group by internal_label
  const grouped = {};
  companies.forEach(c => {
    const k = c.internal_label || "Sanchalan (Internal)";
    if (!grouped[k]) grouped[k] = [];
    grouped[k].push(c);
  });

  return (
    <Page title="Demo / Internal"
      sub="Our own domains used for feature development and QA. Hidden from all main dashboards, analytics, CRM & metrics."
      actions={<Btn onClick={openAdd}><IcPlus size={13}/> Mark company as internal</Btn>}>
      {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)}/>}

      {loading ? <Card><Skeleton rows={6}/></Card> : (<>
      {/* Stat cards */}
      <KpiGrid style={{ gridTemplateColumns:"repeat(4, minmax(0, 1fr))" }}>
        <StatCard label="Internal Companies" value={fmtNum(stats.total)}        sub={`${stats.active || 0} active`}   Icon={IcBuilding}/>
        <StatCard label="Internal Users"     value={fmtNum(stats.total_users)}  sub="Across all internal"             Icon={IcUsers}/>
        <StatCard label="Internal Projects"  value={fmtNum(stats.total_projects)} sub="Active only"                   Icon={IcClip}/>
        <StatCard label="Labels"             value={fmtNum(Object.keys(grouped).length)} sub="Brand groups"           Icon={IcShield}/>
      </KpiGrid>

      {/* Grouped sections */}
      {Object.keys(grouped).length === 0 && (
        <Card>
          <EmptyState Icon={IcBuilding} title="No internal companies yet." hint="Mark any existing company as internal to move it here."/>
        </Card>
      )}

      {Object.entries(grouped).map(([label, list]) => (
        <Card key={label} title={label} right={<span style={{ fontSize:12, color:T.t3 }}>{list.length} {list.length === 1 ? "company" : "companies"}</span>}
          pad={0} style={{ marginBottom:16, overflow:"hidden" }}>
          <div className="gbf-box" style={{ overflowX:"auto" }}>
          <table className="gbf gbf-c1" style={tb.table}>
            <thead>
              <tr>
                <th style={th}>Name</th>
                <th style={th}>Slug</th>
                <th style={{ ...th, ...tb.num }}>Users</th>
                <th style={{ ...th, ...tb.num }}>Projects</th>
                <th style={th}>Last Login</th>
                <th style={th}>Status</th>
                <th style={th}>Created</th>
                <th style={{...th, textAlign:"right"}}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map(c => (
                <tr key={c.id} className="hqk-row">
                  <td style={td}>
                    <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                      <div style={{ ...DL.avatar, width:30, height:30 }}>{(c.name || "?").slice(0,1).toUpperCase()}</div>
                      <div style={{ minWidth:0 }}>
                        <div style={{ ...tb.primary, whiteSpace:"nowrap" }}>{c.name}</div>
                        <div style={tb.meta}>{c.email}</div>
                      </div>
                    </div>
                  </td>
                  <td style={td}><code style={{ fontSize:11.5, color:T.t3, background:T.surfaceB, border:`1px solid ${T.b1}`, padding:"1px 6px", borderRadius:5, whiteSpace:"nowrap" }}>{c.slug}</code></td>
                  <td style={{ ...td, ...tb.num, color:T.t1, fontWeight:600 }}>{c.user_count}</td>
                  <td style={{ ...td, ...tb.num, color:T.t1, fontWeight:600 }}>{c.project_count}</td>
                  <td style={{ ...td, fontSize:12.5 }}>{c.last_login ? fmtDateTime(c.last_login) : <span style={{color:T.t4}}>never</span>}</td>
                  <td style={td}>
                    <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                      {c.is_active ? <Badge text="Active" tone="ok"/> : <Badge text="Disabled" tone="danger"/>}
                      {c.is_demo ? <Badge text="Demo" tone="warn"/> : null}
                    </div>
                  </td>
                  <td style={{ ...td, fontSize:12.5 }}>{fmtDate(c.created_at)}</td>
                  <td style={{...td, textAlign:"right"}}>
                    <div style={{ display:"inline-flex", gap:6, alignItems:"center", justifyContent:"flex-end", flexWrap:"nowrap" }}>
                      <Btn size="sm" variant="outline" onClick={() => openTemplatePicker(c)} disabled={!c.is_demo} title={c.is_demo ? undefined : "Mark this company as demo first"}>Apply Template</Btn>
                      <Btn size="sm" variant="outline" onClick={() => onOpenDetail(c)}>Details</Btn>
                      <Menu items={[
                        { label: c.is_demo ? "Unmark demo" : "Mark demo", onClick: () => handleDemo(c, !c.is_demo) },
                        { label: "Unmark", onClick: () => handleUnmark(c.id, c.name), title: "Move back to regular customers list" },
                        { label: "Factory Reset", danger: true, onClick: () => runFactoryReset(c), disabled: !c.is_demo, title: c.is_demo ? undefined : "Mark this company as demo first" },
                      ]}/>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>
      ))}
      </>)}

      {/* ═══ Apply Template Modal ═══ */}
      {tplTarget && (
        <Modal title={`Apply scenario template to ${tplTarget.name}`}
          sub="Existing demo data will be wiped first. Runs only on companies marked demo."
          onClose={() => !applyingTpl && setTplTarget(null)} width={640} closeOnOverlay
          footer={<>
            <div style={{ fontSize:12, color:T.t3, marginRight:"auto", alignSelf:"center" }}>
              {selectedTpl ? <span>Selected: <b style={{ color:T.t1 }}>{templates.find(t=>t.id===selectedTpl)?.name || ""}</b></span> : "Pick a template · double-click to apply instantly"}
            </div>
            <Btn variant="outline" onClick={() => setTplTarget(null)} disabled={applyingTpl}>Cancel</Btn>
            <Btn onClick={applyTemplate} disabled={!selectedTpl || applyingTpl}>
              {applyingTpl ? "Applying…" : "Apply Template"}
            </Btn>
          </>}>
          {templates.length > 0 && (
            <SearchBox value={tplSearch} onChange={setTplSearch} placeholder="Search templates by name or tag…" width="100%" style={{ marginBottom:12 }}/>
          )}
          {templates.length === 0 && <Skeleton rows={4} height={44}/>}
          {(() => {
            const recId = templates.find(t => (t.tags||[]).includes("flagship") || t.id === "full-flash-showcase")?.id;
            const q = tplSearch.trim().toLowerCase();
            const visible = templates.filter(t => !q || (t.name||"").toLowerCase().includes(q) || (t.description||"").toLowerCase().includes(q) || (t.tags||[]).some(tg => tg.toLowerCase().includes(q)));
            if (templates.length > 0 && visible.length === 0) return <div style={DL.empty}>No templates match "{tplSearch}"</div>;
            return visible.map(t => {
              const isStub = t.status === "stub";
              const isSelected = selectedTpl === t.id;
              const isRec = t.id === recId;
              return (
                <div key={t.id}
                  onClick={() => !isStub && setSelectedTpl(t.id)}
                  onDoubleClick={() => { if (!isStub) { setSelectedTpl(t.id); applyTemplate(t.id); } }}
                  title={isStub ? "Coming soon" : "Click to select · double-click to apply"}
                  className={isStub ? undefined : "hqk-click"}
                  style={{
                    padding:"12px 14px", marginBottom:8, borderRadius:8,
                    border:`1px solid ${isSelected ? T.blu : T.b1}`,
                    boxShadow: isSelected ? `0 0 0 3px ${T.blu}1F` : "none",
                    background:isSelected ? T.bluL : isStub ? T.surfaceB : T.surface,
                    cursor:isStub ? "not-allowed" : "pointer",
                    opacity:isStub ? 0.55 : 1,
                  }}>
                  <div style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:13, fontWeight:600, color:T.t1, marginBottom:4, display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
                        {t.name}
                        {isRec && <Badge text="★ Recommended" tone="info"/>}
                        {isStub ? <Badge text="Coming soon" tone="warn"/> : <Badge text="Ready" tone="ok"/>}
                      </div>
                      <div style={{ fontSize:12, color:T.t3, lineHeight:1.5, marginBottom:6 }}>{t.description}</div>
                      <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                        {(t.tags || []).map(tg => (
                          <span key={tg} style={{ background:T.surfaceB, border:`1px solid ${T.b1}`, color:T.t3, fontSize:11, fontWeight:500, padding:"0 6px", borderRadius:5 }}>{tg}</span>
                        ))}
                      </div>
                    </div>
                    {isSelected && <IcChk size={16} color={T.blu}/>}
                  </div>
                </div>
              );
            });
          })()}
        </Modal>
      )}

      {/* Add modal */}
      {showAdd && (
        <Modal title="Mark company as internal" sub="Selected company will be hidden from all customer dashboards and moved to Sanchalan."
          onClose={() => setShowAdd(false)} width={460}
          footer={<>
            <Btn variant="outline" onClick={() => setShowAdd(false)}>Cancel</Btn>
            <Btn disabled={!addId} onClick={() => handleMark(addId, addLabel)}>Mark as internal</Btn>
          </>}>
          <label style={lbl}>Company</label>
          <PickSelect value={addId} onChange={e => setAddId(e.target.value)} style={{ ...inputBase, cursor:"pointer", marginBottom:14 }}>
            <option value="">— Select —</option>
            {allCompanies.map(c => <option key={c.id} value={c.id}>{c.name} ({c.slug})</option>)}
          </PickSelect>

          <label style={lbl}>Label / Brand Group</label>
          <input value={addLabel} onChange={e => setAddLabel(e.target.value)} className="hqk-in"
            placeholder="e.g. Sanchalan Construction" style={inputBase}/>
        </Modal>
      )}
    </Page>
  );
}



// ════════════════════════════════════════════════════════════════════════
// MAIN SAAS MODULE
// ════════════════════════════════════════════════════════════════════════
// How long an OPEN ticket has been waiting. Null for resolved tickets and for
// anything under the cutoff, so the chip only shows when it means something.
// Kept local to this module (modules stay self-contained).
const BUG_AGE_CUTOFF_DAYS = 2;
function bugOpenAgeDays(t) {
  if (!t || t.status !== "open" || !t.created_at) return null;
  const ms = Date.now() - new Date(t.created_at).getTime();
  if (!(ms > 0)) return null;
  const days = Math.floor(ms / 86400000);
  return days > BUG_AGE_CUTOFF_DAYS ? days : null;
}

// ── KB Gaps — where Sahayak's knowledge base is missing something ──
// Gaps come from the bot's own evidence (query escalations + thumbs-down),
// and each one may carry a DRAFT of the missing KB text. Approving a draft
// does NOT edit any file — the deployed filesystem is ephemeral and Git is the
// truth, so the actual edit happens from a Claude Code session which reads
// /saas/kb-drafts/pending. This screen is only where Prafull says yes or no.
// ── GO-LIVE CHECKLIST ─────────────────────────────────────────────────
// Sab kuch backend se auto-computed aata hai. Yahan manual tick jaan-boojh kar
// nahi hai: tick sirf ye batata hai ki kisi ne tick kiya, ye nahi ki client
// sach me taiyaar hai. Is liye har item ke saath asli ginti bhi dikhti hai.
function TabGoLive({ companies }) {
  const [cid, setCid]  = useState(null);
  const [data, setData] = useState(null);
  const [err, setErr]   = useState("");

  // Sabse kam taiyaar company pehle chunte hain — wahi to dekhni hoti hai.
  useEffect(() => {
    if (cid === null && companies && companies.length) setCid(companies[0].id);
  }, [companies, cid]);

  useEffect(() => {
    if (!cid) return;
    setData(null); setErr("");
    apiFetch(`/support-bot/saas/golive/${cid}`)
      .then(r => { if (r && r.success) setData(r.data); else setErr(r?.message || "Load nahi hua"); })
      .catch(() => setErr("Load nahi hua"));
  }, [cid]);

  const pct = data ? data.readiness : 0;
  const barColor = pct >= 80 ? T.grn : pct >= 50 ? T.amb : T.red;

  return (
    <Page title="Go-Live Checklist"
      sub="Naya client live hone ke liye taiyaar hai ya nahi — sab auto-computed, koi manual tick nahi"
      actions={
        <PickSelect value={cid || ""} onChange={e => setCid(Number(e.target.value))}
          style={{ ...inputBase, height:32, width:260, fontSize:12.5, cursor:"pointer" }}>
          {(companies || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </PickSelect>
      }>

      {err && <Callout tone="danger">{err}</Callout>}
      {!err && !data && <Card><Skeleton rows={6}/></Card>}

      {data && (
        <>
          <Card style={{ marginBottom:16 }}>
            <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:10, gap:12 }}>
              <div style={{ fontSize:TY.h2, fontWeight:600, color:T.t1 }}>{data.company.name}</div>
              <div style={{ fontSize:TY.kpi, fontWeight:700, color:barColor, fontVariantNumeric:"tabular-nums" }}>{pct}%</div>
            </div>
            <div style={{ height:6, background:T.b1, borderRadius:3, overflow:"hidden" }}>
              <div style={{ width:`${pct}%`, height:"100%", background:barColor, transition:"width 0.25s" }}/>
            </div>
            <div style={{ fontSize:12.5, color:T.t3, marginTop:8 }}>
              {data.passed} / {data.total} cheezein ho gayi{pct === 100 ? " — ye client live ke liye taiyaar hai." : ""}
            </div>
          </Card>

          <div style={tb.wrap}>
            {data.items.map((it, i) => {
              // ok === null ka matlab count hi nahi mila — usko pass kabhi nahi
              // dikhana, warna "taiyaar hai" ka jhootha bharosa ban jayega.
              const unknown = it.ok === null || it.ok === undefined;
              const c  = unknown ? T.slt : it.ok ? T.grn : T.amb;
              const bg = unknown ? T.sltL : it.ok ? T.grnL : T.ambL;
              return (
                <div key={it.key} style={{ padding:"12px 16px", display:"flex", gap:12, alignItems:"flex-start",
                  borderBottom: i < data.items.length - 1 ? `1px solid ${T.b1}` : "none" }}>
                  <div style={{ width:22, height:22, borderRadius:"50%", background:bg, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, marginTop:1 }}>
                    {unknown ? <span style={{ fontSize:12, color:c, fontWeight:700 }}>?</span>
                      : it.ok ? <IcChk size={13} color={c}/>
                      : <span style={{ width:7, height:7, borderRadius:"50%", background:c }}/>}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:"flex", gap:8, alignItems:"baseline", flexWrap:"wrap" }}>
                      <span style={{ fontSize:13, fontWeight:600, color: it.ok ? T.t2 : T.t1 }}>{it.label}</span>
                      <span style={{ fontSize:12, color:T.t4 }}>{it.detail}</span>
                    </div>
                    {!it.ok && <div style={{ fontSize:12, color:T.t3, marginTop:4, lineHeight:1.5 }}>{it.hint}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}

function TabKbGaps() {
  const [rows, setRows]     = useState(null);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy]     = useState(false);

  const load = useCallback(() => {
    setRows(null);
    apiFetch("/support-bot/saas/kb-gaps?status=open")
      .then(r => setRows(r && r.success && Array.isArray(r.data) ? r.data : []))
      .catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const decide = (id, decision) => {
    setBusy(true);
    apiFetch(`/support-bot/saas/kb-gaps/${id}/decide`, { method:"POST", body:{ decision } })
      .then(r => { setBusy(false); if (r && r.success) { setOpenId(null); load(); } })
      .catch(() => setBusy(false));
  };

  const parseList = (v) => { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
  const DRAFT_META = {
    proposed: { label:"Draft taiyar",  tone:"info" },
    approved: { label:"Approved — apply hona baaki", tone:"ok" },
    rejected: { label:"Rejected",      tone:"danger" },
    applied:  { label:"KB me lag gaya", tone:"ok" },
    none:     { label:"Draft nahi bana", tone:"neutral" },
  };

  return (
    <Page title="KB Gaps" sub="Jahan Sahayak ke paas jawab nahi tha — aur uska proposed KB draft"
      actions={<Btn variant="outline" onClick={load} disabled={rows === null}><IcRefresh size={13}/> Refresh</Btn>}>

      {rows === null && <Card><Skeleton rows={5}/></Card>}
      {rows && !rows.length && <Card><EmptyState Icon={IcClip} text="Abhi koi khula KB gap nahi."/></Card>}

      {rows && rows.length > 0 && (
        <div style={tb.wrap}>
          {rows.map((g, i) => {
            const expanded = openId === g.id;
            const meta = DRAFT_META[g.draft_status] || DRAFT_META.none;
            const qs = parseList(g.sample_questions);
            return (
              <div key={g.id} style={{ borderBottom: i < rows.length - 1 ? `1px solid ${T.b1}` : "none" }}>
                <button onClick={() => setOpenId(expanded ? null : g.id)} className="hqk-row"
                  style={{ width:"100%", textAlign:"left", border:"none", background: expanded ? T.surfaceB : "transparent", cursor:"pointer",
                    padding:"12px 16px", display:"flex", gap:12, alignItems:"flex-start", fontFamily:"inherit" }}>
                  <span style={{ flex:1, minWidth:0 }}>
                    <span style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4, flexWrap:"wrap" }}>
                      <Badge text={meta.label} tone={meta.tone}/>
                      <span style={{ fontSize:13, fontWeight:600, color:T.t1 }}>{g.theme}</span>
                      {g.target_file && <span style={{ fontSize:11.5, color:T.t3, fontFamily:"monospace" }}>{g.target_file}</span>}
                      <span style={{ fontSize:12, color:T.t4 }}>{g.hit_count} sawaal</span>
                    </span>
                    <span style={{ display:"block", fontSize:12.5, color:T.t3, lineHeight:1.5,
                      overflow:"hidden", textOverflow:"ellipsis", whiteSpace: expanded ? "normal" : "nowrap" }}>
                      {qs[0] || "—"}
                    </span>
                  </span>
                  <span style={{ display:"inline-flex", alignItems:"center", gap:4, fontSize:12, color:T.blu, fontWeight:600, whiteSpace:"nowrap", marginTop:1 }}>
                    {expanded ? "Band karein" : "Draft dekhein"}
                    <span style={{ display:"inline-flex", transform: expanded ? "rotate(90deg)" : "none", transition:"transform .15s" }}><IcChevR size={13} color={T.blu}/></span>
                  </span>
                </button>

                {expanded && (
                  <div style={{ padding:"4px 16px 16px", display:"flex", flexDirection:"column", gap:10, background:T.surfaceB }}>
                    {qs.length > 0 && (
                      <div style={{ fontSize:12.5, color:T.t3 }}>
                        <b style={{ color:T.t2, fontWeight:600 }}>Users ne poocha:</b>
                        <ul style={{ margin:"4px 0 0", paddingLeft:18 }}>
                          {qs.map((q,i) => <li key={i} style={{ marginBottom:2 }}>{q}</li>)}
                        </ul>
                      </div>
                    )}

                    {g.draft_text ? (
                      <>
                        <div style={{ fontSize:12, color:T.t4 }}>
                          Proposed addition — <span style={{ fontFamily:"monospace" }}>{g.draft_file}</span>
                          {g.draft_rationale ? ` · ${g.draft_rationale}` : ""}
                        </div>
                        <pre style={{ margin:0, whiteSpace:"pre-wrap", wordBreak:"break-word", fontSize:12.5,
                          lineHeight:1.55, color:T.t1, background:T.surface, border:`1px solid ${T.b1}`,
                          borderRadius:8, padding:"10px 12px", fontFamily:"inherit" }}>{g.draft_text}</pre>
                        <div style={{ fontSize:12, color:T.t4, lineHeight:1.5 }}>
                          Approve karne par file abhi nahi badlegi — draft "apply hona baaki" list me chala jayega.
                          Asli badlav Claude Code session se hoga (KB Git me hi sach hai).
                        </div>
                        {g.draft_status === "proposed" && (
                          <div style={{ display:"flex", gap:8 }}>
                            <Btn size="sm" onClick={() => decide(g.id, "approved")} disabled={busy}>Approve</Btn>
                            <Btn size="sm" variant="outline" onClick={() => decide(g.id, "rejected")} color={T.red} disabled={busy}>Reject</Btn>
                          </div>
                        )}
                      </>
                    ) : (
                      <div style={{ fontSize:12.5, color:T.t4 }}>
                        Draft abhi nahi bana{g.draft_rationale ? ` — ${g.draft_rationale}` : " (weekly job banata hai)"}.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Page>
  );
}

// ── Bug Inbox — Phynaxon's cross-company Sahayak tickets ──────────
// Bugs reported through Sahayak used to land on the COMPANY admin's desk,
// where nobody could fix them and Phynaxon never heard about them. This is
// the other half of that routing: every tenant's bugs in one place, with the
// diagnostic bundle the user consented to send.
function TabBugInbox() {
  const [type, setType]     = useState("bug");
  const [status, setStatus] = useState("open");
  const [rows, setRows]     = useState(null);
  const [openId, setOpenId] = useState(null);
  const [note, setNote]     = useState("");
  const [busy, setBusy]     = useState(false);

  const load = useCallback((ty, st) => {
    setRows(null);
    apiFetch(`/support-bot/escalations/saas?type=${ty}&status=${st}`)
      .then(r => setRows(r && r.success && Array.isArray(r.data) ? r.data : []))
      .catch(() => setRows([]));
  }, []);

  useEffect(() => { load(type, status); }, [type, status, load]);

  const resolve = (id) => {
    setBusy(true);
    apiFetch(`/support-bot/escalations/${id}/resolve`, { method:"POST", body:{ resolution: note.trim() || undefined } })
      .then(r => { setBusy(false); if (r && r.success) { setOpenId(null); setNote(""); load(type, status); } })
      .catch(() => setBusy(false));
  };

  return (
    <Page title="Tickets" sub="Sahayak se aaye bug — saari companies"
      actions={<Btn variant="outline" onClick={() => load(type, status)} disabled={rows === null}><IcRefresh size={13}/> Refresh</Btn>}>

      <Toolbar>
        <Chips value={type} onChange={(id) => { setType(id); setOpenId(null); }}
          options={[{ id:"bug", label:"Bug" }, { id:"query", label:"Sawaal" }]}/>
        <span style={{ width:1, height:20, background:T.b2, margin:"0 4px" }}/>
        <Chips value={status} onChange={(id) => { setStatus(id); setOpenId(null); }}
          options={[{ id:"open", label:"Open" }, { id:"resolved", label:"Resolved" }]}/>
      </Toolbar>

      {rows === null && <Card><Skeleton rows={5}/></Card>}
      {rows && !rows.length && <Card><EmptyState Icon={IcShield} text="Koi ticket nahi."/></Card>}

      {rows && rows.length > 0 && (
        <div style={tb.wrap}>
          {rows.map((t, i) => {
            const isBug = t.type === "bug";
            const expanded = openId === t.id;
            return (
              <div key={t.id} style={{ borderBottom: i < rows.length - 1 ? `1px solid ${T.b1}` : "none" }}>
                <button onClick={() => { setOpenId(expanded ? null : t.id); setNote(""); }} className="hqk-row"
                  style={{ width:"100%", textAlign:"left", border:"none", background: expanded ? T.surfaceB : "transparent", cursor:"pointer",
                    padding:"12px 16px", display:"flex", gap:10, alignItems:"flex-start", fontFamily:"inherit" }}>
                  <span style={{ flex:1, minWidth:0 }}>
                    <span style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4, flexWrap:"wrap" }}>
                      <Badge text={isBug ? "Bug" : "Sawaal"} tone={isBug ? "danger" : "neutral"}/>
                      {/* which tenant reported it — the whole point of this view */}
                      <span style={{ fontSize:12.5, fontWeight:600, color:T.t1 }}>{t.company_name || ("Company #" + t.company_id)}</span>
                      <span style={{ fontSize:12, fontWeight:600, color:T.t3, fontVariantNumeric:"tabular-nums" }}>{t.ticket_no}</span>
                      <span style={{ fontSize:12, color:T.t3 }}>{t.user_name || "—"}</span>
                      <span style={{ fontSize:12, color:T.t4 }}>{fmtTicketTime(t.created_at)}</span>
                      {(() => { const d = bugOpenAgeDays(t); return d ? (
                        <span title="Itne din se ye ticket khula pada hai"><Badge text={`${d} din se open`} tone="warn"/></span>
                      ) : null; })()}
                      {t.bundle_meta && <Badge text="Diagnostics" tone="info"/>}
                    </span>
                    <span style={{ display:"block", fontSize:13, color:T.t2, lineHeight:1.5,
                      overflow:"hidden", textOverflow:"ellipsis", whiteSpace: expanded ? "normal" : "nowrap" }}>
                      {t.question || "—"}
                    </span>
                  </span>
                </button>

                {expanded && (
                  <div style={{ padding:"4px 16px 16px", display:"flex", flexDirection:"column", gap:10, background:T.surfaceB }}>
                    {t.reason && <div style={{ fontSize:12.5, color:T.t3 }}>Reason: {t.reason}</div>}
                    <BundleView meta={t.bundle_meta} url={t.bundle_url}/>
                    {t.status === "open" ? (
                      <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                        <input value={note} onChange={e => setNote(e.target.value)} placeholder="Kya fix kiya / kya jawab diya..." className="hqk-in"
                          style={{ ...inputBase, height:32, flex:1, minWidth:0, width:"auto", fontSize:12.5 }}/>
                        <Btn onClick={() => resolve(t.id)} disabled={busy}>Resolve karein</Btn>
                      </div>
                    ) : (
                      t.resolution && <Callout tone="ok" style={{ marginBottom:0 }}>{t.resolution}</Callout>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Page>
  );
}

// 13 tabs -> 7. Removed:
//   Companies    -> merged into Customers (companies nest under their client)
//   Module Access-> company detail page, where it is already scoped
//   Data Export  -> button on the company detail page
//   Subscriptions-> deleted; it edited the legacy per-company plan table
//   Analytics    -> deleted. Cohort retention, conversion funnel and churn
//                   prediction were computing over a handful of tenants and one
//                   contract; they rendered confident-looking empty charts.
//   CRM & Health -> deleted. Its churn/health lists duplicated the Dashboard;
//                   its genuinely useful half (scheduler, email queue, auto-email
//                   toggle) moved onto the Dashboard as Platform Ops.
// Desk ki list (permission ke saath) saas/desks.js me — app ka sidebar bhi wahi
// padhta hai. HQ staff ko yahan bayan rail; super admin ko app ke sidebar ka
// "SaaS Admin" dropdown (tab ye panel `desk` / `onDesk` se chalta hai).

const SH = {
  // App ke andar (super_admin) content-area ki poori uchaai; HQ staff ko poori screen.
  root: (full) => ({ display:"flex", height: full ? "100vh" : "100%", overflow:"hidden", fontFamily:"'Segoe UI',system-ui,sans-serif", background:T.bg }),
  rail: { width:212, flexShrink:0, background:T.rail, color:T.railText, display:"flex", flexDirection:"column", overflowY:"auto" },
  brand: { display:"flex", alignItems:"center", gap:9, padding:"16px 16px 12px", color:"#fff", fontSize:15, fontWeight:700, letterSpacing:"-0.2px" },
  grp: { fontSize:11, letterSpacing:"0.6px", color:T.railMuted, padding:"14px 16px 4px", fontWeight:600 },
  item: (on) => ({ display:"flex", alignItems:"center", gap:9, margin:"1px 8px", padding:"7px 10px", borderRadius:6, cursor:"pointer", border:"none", width:"calc(100% - 16px)", textAlign:"left",
    background: on ? T.railOn : "transparent", color: on ? "#fff" : T.railText, fontSize:13, fontWeight: on ? 600 : 500, fontFamily:"inherit", boxShadow: on ? `inset 2px 0 0 ${T.railAcc}` : "none" }),
  badge: { marginLeft:"auto", fontSize:11, fontWeight:600, color:T.railAcc },
  // HQ login: abhi ki company + same mobile ki baaki companies (wapas jaane ka raasta)
  co: (can) => ({ display:"flex", alignItems:"center", gap:7, margin:"0 8px 6px", padding:"7px 10px", borderRadius:6, width:"calc(100% - 16px)", textAlign:"left",
    background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.10)", color:"#fff", fontSize:12.5, fontWeight:600, fontFamily:"inherit", cursor: can ? "pointer" : "default" }),
  coHead: { fontSize:10.5, letterSpacing:"0.6px", color:T.railMuted, padding:"4px 18px 2px", fontWeight:600 },
  coItem: (on) => ({ display:"block", margin:"1px 8px", padding:"6px 10px", borderRadius:6, width:"calc(100% - 16px)", textAlign:"left", border:"none", fontFamily:"inherit",
    background: on ? T.railOn : "transparent", color: on ? "#fff" : T.railText, cursor: on ? "default" : "pointer" }),
};
const CO_ROLE = { admin:"Admin", hq_staff:"HQ team", project_manager:"Project Manager", supervisor:"Supervisor", accountant:"Accountant", viewer:"Viewer" };

// HQ login (hq_staff) par company ka naam + same mobile ki baaki companies me
// jaane ka raasta — warna HQ me aane ke baad sirf Logout bachta tha.
function HqCompanySwitch({ me, cos, onSwitch, switching }) {
  const [open, setOpen] = useState(false);
  const list = Array.isArray(cos) ? cos : [];
  const can = !!onSwitch && list.length > 1;
  return (
    <div>
      <button type="button" onClick={() => can && setOpen(o => !o)} disabled={switching} aria-expanded={can ? open : undefined}
        title={can ? "Company badlo" : undefined} style={SH.co(can)}>
        <IcBuilding size={13} color={T.railMuted}/>
        <span style={{ flex:1, minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{switching ? "Badal rahe hain…" : (me.company_name || "—")}</span>
        {can && <span style={{ display:"flex", transform: open ? "rotate(90deg)" : "none", transition:"transform .15s" }}><IcChevR size={12} color={T.railMuted}/></span>}
      </button>
      {can && open && (
        <div style={{ marginBottom:8 }}>
          <div style={SH.coHead}>AAPKI COMPANIES</div>
          {list.map(co => {
            const on = String(co.id) === String(me.company_id);
            return (
              <button key={co.id} type="button" disabled={on || switching} onClick={() => { setOpen(false); onSwitch(co.id); }} style={SH.coItem(on)}>
                <div style={{ fontSize:12.5, fontWeight: on ? 600 : 500, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{co.name}</div>
                <div style={{ fontSize:10.5, color:T.railMuted, marginTop:1 }}>{co.locked ? co.domain_label : (CO_ROLE[co.role] || co.role || "")}{on ? " · abhi yahan" : ""}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function SaaSModule({ hqStaff = false, onLogout, desk = null, onDesk, rail = false, companies: myCos = [], onSwitchCompany, switching = false }) {
  const { hq, ready } = useHqAccess();
  // App ke andar (super admin): desk app ke haath me (sidebar ka "SaaS Admin"
  // dropdown). Rail sirf tab jab sidebar icon-mode / chhoti screen (`rail`).
  const controlled = !hqStaff && typeof onDesk === "function";
  const embedded = controlled && !rail;
  const can = useCallback((it) => deskOpen(hq, it), [hq]);
  const visible = ALL_ITEMS.filter(can);
  const [tabLocal, setTab]          = useState(null);
  const tab = controlled ? desk : tabLocal;
  const [companies, setCompanies]   = useState([]);
  const [detailCompanyId, setDetailCompanyId] = useState(null);
  const [tickets, setTickets]       = useState(0);
  const me = (() => { try { return JSON.parse(localStorage.getItem("gb_user") || "null") || {}; } catch (_) { return {}; } })();

  // Pehla khulne layak desk; chuna hua desk chhin gaya (tick hata) to bhi.
  const active = tab && visible.some(v => v.id === tab) ? tab : (visible[0] && visible[0].id);
  const canCompanies = hqCan(hq, "companies.view");

  const loadCompanies = useCallback(() => {
    if (!canCompanies) { setCompanies([]); return; }
    apiFetch("/saas-admin/companies").then(res => { if (res.success) setCompanies(res.data); }).catch(() => {});
  }, [canCompanies]);
  useEffect(() => { loadCompanies(); }, [loadCompanies]);

  useEffect(() => {
    if (!hqCan(hq, "support.view")) return;
    const pull = () => apiFetch("/support-bot/escalations/unread-count").then(r => { if (r && r.success) setTickets(Number(r.count) || 0); }).catch(() => {});
    pull();
    const t = setInterval(pull, 120000);
    return () => clearInterval(t);
  }, [hq]);

  // Sidebar se doosra desk chuna → khula company page band.
  useEffect(() => { setDetailCompanyId(null); }, [desk]);


  const handleOpenDetail = (c) => setDetailCompanyId(c.id);
  const go = (id) => { if (controlled) onDesk(id); else setTab(id); setDetailCompanyId(null); };

  if (!ready && !hq) return <Page><Skeleton rows={6}/></Page>;
  if (!hq || !visible.length) {
    return (
      <div style={{ padding:60, textAlign:"center", color:T.t3 }}>
        <IcLock size={30} color={T.t4}/>
        <div style={{ fontSize:15, fontWeight:700, color:T.t1, marginTop:10 }}>Sanchalan HQ</div>
        <div style={{ fontSize:13, marginTop:6 }}>{hq ? "Aapke role me abhi koi desk nahi hai. Team ke head se poochho." : "Ye panel sirf Sanchalan HQ team ke liye hai."}</div>
        {hqStaff && onSwitchCompany && myCos.filter(co => String(co.id) !== String(me.company_id)).map(co => (
          <div key={co.id} style={{ marginTop:10 }}><Btn variant="outline" disabled={switching} onClick={() => onSwitchCompany(co.id)}><IcBuilding size={13}/>{co.name} me jao</Btn></div>
        ))}
        {hqStaff && onLogout && <div style={{ marginTop:16, display:"inline-block" }}><Btn variant="ghost" color={T.t2} onClick={onLogout}><IcLogin size={13}/>Logout</Btn></div>}
      </div>
    );
  }

  return (
    <HqContext.Provider value={hq}>
    <div style={SH.root(hqStaff)}>
      {!embedded && <nav style={SH.rail}>
        <div style={SH.brand}><span style={{ width:9, height:9, borderRadius:2, background:T.railAcc, display:"block" }}/>Sanchalan HQ</div>
        {hqStaff && <HqCompanySwitch me={me} cos={myCos} onSwitch={onSwitchCompany} switching={switching}/>}
        {DESKS.map(d => {
          const items = d.items.filter(can);
          if (!items.length) return null;
          return (
            <div key={d.grp || "top"}>
              {d.grp && <div style={SH.grp}>{d.grp}</div>}
              {items.map(it => (
                <button key={it.id} onClick={() => go(it.id)} style={SH.item(active === it.id)}>
                  <it.Icon size={14} color={active === it.id ? "#fff" : T.railMuted}/>
                  <span>{it.label}</span>
                  {it.badge === "tickets" && tickets > 0 && <span style={SH.badge}>{tickets}</span>}
                </button>
              ))}
            </div>
          );
        })}
        <div style={{ marginTop:"auto", padding:"14px 16px", borderTop:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize:12.5, color:"#fff", fontWeight:600 }}>{me.name || ""}</div>
          <div style={{ fontSize:11, color:T.railMuted, marginTop:2 }}>{hq.owner ? "Owner" : (hq.role || "")}{hq.scope === "picked" ? " · chuni hui companies" : ""}</div>
          {hqStaff && onLogout && (
            <button onClick={onLogout} style={{ marginTop:10, display:"flex", alignItems:"center", gap:6, background:"none", border:"1px solid rgba(255,255,255,0.15)", color:T.railText, borderRadius:6, padding:"5px 10px", cursor:"pointer", fontSize:11.5, fontFamily:"inherit" }}>
              <IcLogin size={12} color={T.railText}/>Logout
            </button>
          )}
        </div>
      </nav>}

      <div style={{ flex:1, display:"flex", flexDirection:"column", minWidth:0 }}>
        <div style={{ flex:1, overflowY:"auto" }}>
          {detailCompanyId ? (
            <CompanyDetailPage companyId={detailCompanyId} onBack={() => { setDetailCompanyId(null); loadCompanies(); }}/>
          ) : (
            <>
              {active === "stats"     && <TabStats onJump={go}/>}
              {active === "leads"     && <SaaSLeadsModule/>}
              {active === "customers" && <TabCustomers onOpenCompany={handleOpenDetail}/>}
              {active === "partners"  && <TabPartners/>}
              {active === "companies" && <TabCompanies onOpenCompany={handleOpenDetail}/>}
              {active === "users"     && <TabUsers/>}
              {active === "features"  && <TabFeatureRequests/>}
              {active === "audit"     && <TabAuditLogs companies={companies}/>}
              {active === "sanchalan" && <TabSanchalan onOpenDetail={handleOpenDetail}/>}
              {active === "bugs"      && <TabBugInbox/>}
              {active === "kbgaps"    && <TabKbGaps/>}
              {active === "golive"    && <TabGoLive companies={companies}/>}
              {active === "aibilling" && <TabAiBilling/>}
              {active === "team"      && <TeamDesk hq={hq} meId={me.id}/>}
              {active === "aimodels"  && (
                <Page title="AI Models" sub="Har kaam ka provider / model — sab company ka default">
                  <AiModelsPanel/>
                </Page>
              )}
            </>
          )}
        </div>
      </div>
    </div>
    </HqContext.Provider>
  );
}

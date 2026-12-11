// Companies — the SERVICE index for the Sanchalan support team.
//
// Deliberately not a second billing view. Customers answers "who pays and what
// did they buy"; this answers "something is wrong in tenant X — is it alive,
// what is switched on, and does it have open bugs". Different question, so a
// different set of columns; sharing one table with Customers is exactly what
// made the merged list unreadable.
//
// The owning customer stays visible and clickable, so this is not the old
// orphaned Companies tab that carried no client reference at all.
import { useState, useEffect, useCallback } from "react";
import { apiFetch, T, fmtDate, DOMAIN_LABELS,
         IcBuilding, IcRefresh, IcChk } from "./tokens";
import { Toast, Badge, Btn, EmptyState, TableHeader, Page, Callout, Chips, SearchBox, Toolbar, Skeleton, tb } from "./ui";
import { useHq, hqCan } from "./hq";

const daysSince = (d) => {
  if (!d) return null;
  return Math.floor((Date.now() - new Date(d)) / 86400000);
};

// Activity is the first thing a support person looks at: a tenant nobody has
// logged into in weeks explains most "it isn't working" reports by itself.
const activityLabel = (d) => {
  const n = daysSince(d);
  if (n === null) return { text: "Never logged in", color: T.red };
  if (n === 0)    return { text: "Today", color: T.grn };
  if (n <= 7)     return { text: `${n}d ago`, color: T.grn };
  if (n <= 30)    return { text: `${n}d ago`, color: T.amb };
  return { text: `${n}d ago`, color: T.red };
};

export default function TabCompanies({ onOpenCompany }) {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState("all");
  const [search, setSearch]   = useState("");
  const [toggling, setToggling] = useState(null);
  const [toast, setToast]     = useState(null);
  const canToggle = hqCan(useHq(), "companies.toggle");
  // Khuli delete requests (2 manzoori) — upar patti + row par nishaan
  const [delReqs, setDelReqs] = useState([]);

  const load = useCallback(() => {
    setLoading(true);
    apiFetch("/saas-admin/companies")
      .then(r => { setRows(r.success ? (r.data || []) : []); setLoading(false); })
      .catch(() => setLoading(false));
    apiFetch("/saas-admin/delete-requests")
      .then(r => setDelReqs(r && r.success ? (r.data || []) : [])).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (e, c) => {
    e.stopPropagation();
    setToggling(c.id);
    const res = await apiFetch("/saas-admin/companies/" + c.id + "/toggle", { method: "PUT" });
    setToggling(null);
    setToast({ msg: res.success ? res.message : (res.message || "Failed"), type: res.success ? "success" : "error" });
    if (res.success) load();
  };

  if (loading) return <Page title="Companies" sub="Service console — kis tenant me kya chal raha hai"><Skeleton rows={8}/></Page>;

  const q = search.trim().toLowerCase();
  const visible = rows
    .filter(c => filter === "all" || (filter === "active" ? c.is_active : !c.is_active))
    .filter(c => !q || c.name.toLowerCase().includes(q)
              || (c.slug || "").toLowerCase().includes(q)
              || (c.client_name || "").toLowerCase().includes(q));

  const totalBugs = rows.reduce((n, c) => n + (c.open_bugs || 0), 0);
  const GRID = "2fr 1.3fr 0.7fr 0.7fr 0.9fr 1fr 1.1fr";

  return (
    <Page title="Companies" sub="Service console — kis tenant me kya chal raha hai"
      actions={<Btn variant="outline" onClick={load} style={{ padding:"0 9px" }}><IcRefresh size={14}/></Btn>}>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}

      {totalBugs > 0 && (
        <Callout tone="danger"
          title={<>{totalBugs} open bug{totalBugs > 1 ? "s" : ""} across {rows.filter(c => c.open_bugs > 0).length} compan{rows.filter(c => c.open_bugs > 0).length > 1 ? "ies" : "y"} — company kholo, Bugs tab me detail hai</>}/>
      )}

      {delReqs.length > 0 && (
        <Callout tone="warn"
          title={`${delReqs.length} company delete ki request khuli — 2 manzoori ke baad hi delete`}>
          {delReqs.map((d, i) => (
            <span key={d.id}>{i > 0 && " · "}<b>{d.company_name}</b> {d.status === "ready" ? "(manzoor)" : `(${d.approvals}/${d.need})`}</span>
          ))} — company kholo, upar ki patti me "Dekho".
        </Callout>
      )}

      <Toolbar right={<SearchBox value={search} onChange={setSearch} placeholder="Company ya customer dhoondo..." width={250}/>}>
        <Chips value={filter} onChange={setFilter} options={[
          { id:"all",      label:"All",      count: rows.length },
          { id:"active",   label:"Active",   count: rows.filter(c=>c.is_active).length },
          { id:"inactive", label:"Inactive", count: rows.filter(c=>!c.is_active).length },
        ]}/>
      </Toolbar>

      <div className="gbf-box" style={tb.wrap}>
        <TableHeader gridCols={GRID} columns={["Company", "Customer", "Users", "Projects", "Modules", "Last activity", ""]}/>
        {visible.length === 0 && <EmptyState Icon={IcBuilding} text="Koi company nahi mili"/>}
        {visible.map((c, idx) => {
          const act = activityLabel(c.last_login);
          return (
            <div key={c.id} onClick={() => onOpenCompany && onOpenCompany(c)} className="hqk-row"
              style={{ ...tb.line(GRID), cursor:"pointer", background: c.is_active ? undefined : T.redL,
                ...(idx === visible.length - 1 ? { borderBottom:"none" } : null) }}>
              <div style={{ minWidth:0 }}>
                <div style={{ ...tb.primary, display:"flex", alignItems:"center", gap:7, flexWrap:"wrap" }}>
                  {c.name}
                  {!c.is_active && <Badge text="INACTIVE" color={T.red}/>}
                  {c.open_bugs > 0 && <Badge text={`${c.open_bugs} BUG${c.open_bugs > 1 ? "S" : ""}`} color={T.red}/>}
                  {(() => { const d = delReqs.find(x => Number(x.company_id) === Number(c.id));
                    return d ? <Badge text={d.status === "ready" ? "DELETE MANZOOR" : `DELETE ${d.approvals}/${d.need}`} tone={d.status === "ready" ? "danger" : "warn"}/> : null; })()}
                </div>
                <div style={tb.meta}>/{c.slug} · {DOMAIN_LABELS[c.module_type] || c.module_type || "--"}</div>
              </div>
              <div style={{ fontSize:12.5, color:T.t2, minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                {c.client_name || <span style={{ color:T.red }}>no customer</span>}
                {c.client_sub_status && (
                  <div style={{ fontSize:11, color: c.client_sub_status === "active" ? T.grn : T.amb }}>{c.client_sub_status}</div>
                )}
              </div>
              <div style={{ fontSize:13, fontWeight:600, color:T.t1, fontVariantNumeric:"tabular-nums" }}>{c.user_count}</div>
              <div style={{ fontSize:13, fontWeight:600, color:T.t1, fontVariantNumeric:"tabular-nums" }}>{c.project_count}</div>
              <div style={{ fontSize:12.5, color: c.modules_enabled < c.modules_total ? T.amb : T.t2, fontWeight:600, fontVariantNumeric:"tabular-nums" }}>
                {c.modules_enabled}/{c.modules_total}
              </div>
              <div style={{ fontSize:12.5, color:act.color, fontWeight:600 }}>
                {act.text}
                <div style={{ fontSize:11, color:T.t4, fontWeight:400 }}>joined {fmtDate(c.created_at)}</div>
              </div>
              <div style={{ display:"flex", gap:6, justifyContent:"flex-end" }} onClick={e => e.stopPropagation()}>
                {/* Turning a company back ON is harmless, so it stays a one-click
                    toggle. Turning it off is a customer-visible outage, so it goes
                    through the same modal as delete, where the choice is explained. */}
                {!c.is_active && canToggle && (
                  <button onClick={e => toggle(e, c)} disabled={toggling === c.id} title="Wapas chalu karo"
                    style={{ width:28, height:28, padding:0, borderRadius:7, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center",
                      border:`1px solid ${T.b2}`, background:T.surface, boxSizing:"border-box", flexShrink:0 }}>
                    <IcChk size={13} color={T.grn}/>
                  </button>
                )}
                <Btn variant="outline" size="sm" onClick={e => { e.stopPropagation(); onOpenCompany && onOpenCompany(c); }} title="Open company">
                  Open
                </Btn>
              </div>
            </div>
          );
        })}
      </div>
    </Page>
  );
}

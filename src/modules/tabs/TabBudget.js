import React, { useState, useEffect, useCallback, useMemo } from "react";
import PickSelect from "../../components/PickSelect";
import api from "../../config/api";
import { T } from "../shared/tokens";
import { t, Rich } from "../../i18n";
import { can, canAny, canEntry, currentUser } from "../../utils/perms";

// ── Budget tab — budget at chosen nodes, earned-value tracking ──
// Budget lives on chosen "budget nodes" (usually parent/milestone tasks).
// Sub-tasks below are OPERATIONAL (scheduling/progress only, no budget).
// Each node's % rolls up from its descendant leaves (duration-weighted) →
// earned = estimate × % → vs actual (DPR) → variance. Additive.

const CATS = [
  { id: "material",  get label() { return t("common.material"); },  c: T.blu },
  { id: "labour",    get label() { return t("budget.labour"); },    c: T.pur },
  { id: "machinery", get label() { return t("app.machinery"); }, c: T.amb },
  { id: "overhead",  get label() { return t("budget.overhead"); },  c: T.slt },
];
const inr = (n) => { const v = Math.round(Number(n) || 0); return (v < 0 ? "-₹" : "₹") + Math.abs(v).toLocaleString("en-IN"); };
const n2  = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const DEPTH_LABELS = ["Phase", "Package", "Activity", "Sub-task", "Detail", "Item"];
// India ka din (server ka ownFreshEntry bhi isi se) — apni entry "aaj" ki hai ya nahi.
const istDay = (v) => {
  if (!v) return null;
  const s = String(v);
  const ms = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(" ", "T") + "Z").getTime();
  return Number.isFinite(ms) ? new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 10) : null;
};
// Budget ka status (5 Oct 2026, Roles & Access) — server routes/budget.js.
const BUDGET_LOCKED = ["submitted", "approved"];
const STATUS_STYLE = {
  draft: { c: T.slt, bg: T.sltL }, submitted: { c: T.amb, bg: T.ambL },
  approved: { c: T.grn, bg: T.grnL }, rejected: { c: T.red, bg: T.redL },
};

export default function TabBudget({ project }) {
  const projectId = project?.id;
  const [tasks, setTasks]   = useState([]);
  const [totals, setTotals] = useState({});
  const [units, setUnits]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed]     = useState({});
  const [levelFilter, setLevelFilter] = useState("All");
  const [sel, setSel]       = useState(null);
  const [hdr, setHdr]       = useState(null);
  const [lines, setLines]   = useState([]);
  const [byCat, setByCat]   = useState({});
  const [actSrc, setActSrc] = useState(null);   // asli kharch kahan se aaya: { dpr, machine_log, trips } + ginti
  const [progress, setProgress] = useState([]);
  const [selRoll, setSelRoll] = useState(0);
  const [selKids, setSelKids] = useState(false);
  const [selNode, setSelNode] = useState(false);
  const [cat, setCat]       = useState("material");
  const [mode, setMode]     = useState("plan");
  const [saving, setSaving] = useState(false);
  const [toast, setToast]   = useState(null);
  const [pDate, setPDate]   = useState(today());
  const [pDone, setPDone]   = useState("");
  const [pLines, setPLines] = useState([]);
  const [pSaving, setPSaving] = useState(false);
  const [origLineCount, setOrigLineCount] = useState(0);   // drawer khulte waqt server par kitni lines thi
  const flash = (m, t = "ok") => { setToast({ m, t }); setTimeout(() => setToast(null), 2400); };
  // ── Roles & Access (5 Oct 2026) — har button wahi tick jo server maangta hai ──
  // Budget: Create = pehli baar banana, Edit = bana hua badalna (transition me
  // Edit wala naya bhi bana sakta hai), Delete = "Budget hatao" (password +
  // wajah), Approve = pass/reject (strict). Roz ki progress = Tasks Entry.
  const [bStatus, setBStatus] = useState(null);     // { status, note, … } server se
  const canCreateB  = can("Budget", "create");
  const canEditB    = can("Budget", "edit");
  const canDeleteB  = can("Budget", "delete");
  const canApproveB = canAny("Budget", "approve", { strict: true });
  const canProgress = canEntry("Tasks");
  const me = currentUser();
  // PM / Admin doosre ki entry bhi hata sakte hain (server utils/entryBoss.js), wajah ke saath.
  const canDelAnyProgress = can("Tasks", "delete")
    || ["admin", "super_admin", "project_manager"].includes(String(me?.role || "").toLowerCase());
  const status = bStatus?.status || "draft";
  const locked = BUDGET_LOCKED.includes(status);

  // ── Library picker (per estimate category) ─────────────────────
  // Every category has a master list the company already maintains — the
  // picker pulls item + unit + rate from there so lines match the library
  // instead of being retyped (and drifting) per task.
  //   material  → /library/materials      (name, unit, last/base rate)
  //   labour    → /library/labour-rates   (role, unit, rate)
  //   machinery → /library/equipment      (mode → unit: hourly/daily/trip/fixed)
  //   overhead  → /library/expense-heads  (head name; amount manual ya % helper)
  const [pick, setPick]           = useState(null);   // category id | null
  const [pickSearch, setPickSearch] = useState("");
  const [libCache, setLibCache]   = useState({});     // cat → rows
  const [libLoading, setLibLoading] = useState(false);
  const [ohPct, setOhPct]         = useState("");     // overhead % helper input

  // km Machinery master se aata hai — iske bina per-km machine ki budget line
  // par chup-chaap "HOUR" chipak jaata tha jabki rate ₹/km hai. Fallback "HOUR"
  // rehne diya taaki purani rows na tootein, par har jaana-pehchana mode yahan
  // hona chahiye.
  const MODE_UNIT = { hourly: "HOUR", daily: "DAY", km: "KM", trip: "TRIP", fixed: "LS" };
  const LIB_EP = {
    material:  "/library/materials",
    labour:    "/library/labour-rates",
    machinery: "/library/equipment",
    overhead:  "/library/expense-heads",
  };

  const openPicker = async (c) => {
    setPick(c); setPickSearch("");
    if (libCache[c]) return;
    setLibLoading(true);
    const r = await api.get(LIB_EP[c]);
    setLibLoading(false);
    if (r?.success) setLibCache((p) => ({ ...p, [c]: r.data || [] }));
    else flash(r?.message || "Library load nahi hui", "error");
  };

  // Normalise a library row into what the picker shows + what a pick fills.
  const libEntry = (c, row) => {
    if (c === "material") return { title: row.name, sub: [row.category_name, row.unit].filter(Boolean).join(" · "),
      line: { item_name: row.name, unit: row.unit || "", rate: Number(row.last_rate || row.base_rate || 0) } };
    if (c === "labour")   return { title: row.role, sub: [row.category, row.unit || "Day", row.rate ? "₹" + row.rate : ""].filter(Boolean).join(" · "),
      line: { item_name: row.role, unit: row.unit || "Day", rate: Number(row.rate || 0) } };
    if (c === "machinery") {
      const mode = row.measurement_mode || "hourly";
      const rate = Number((mode === "daily" ? (row.rate_per_day || row.default_rate) : row.default_rate) || 0);
      const fuel = Number(row.fuel_per_hour || 0) > 0 && row.fuel_responsibility === "company";
      return { title: row.name, sub: [row.type || row.category, MODE_UNIT[mode] || "HOUR", rate ? "₹" + rate : "", fuel ? `fuel ${row.fuel_per_hour} L/hr` : ""].filter(Boolean).join(" · "),
        line: { item_name: row.name, unit: MODE_UNIT[mode] || "HOUR", rate }, fuelRow: fuel ? row : null };
    }
    return { title: row.name, sub: row.type || "", line: { item_name: row.name, unit: "LS", rate: 0 } };
  };

  const applyPick = async (entry) => {
    setLines((p) => [...p, { category: pick, qty_per_unit: 0, ...entry.line }]);
    // Company-fuel machine → ek Diesel line saath me, rate diesel library se.
    if (entry.fuelRow) {
      let dieselRate = 0;
      try {
        const r = await api.get("/library/materials?search=diesel");
        const d = (r?.data || [])[0];
        dieselRate = Number(d?.last_rate || d?.base_rate || 0);
      } catch (_) {}
      setLines((p) => [...p, { category: "machinery", item_name: `Diesel — ${entry.fuelRow.name} (@${entry.fuelRow.fuel_per_hour} L/hr)`, unit: "LTR", qty_per_unit: 0, rate: dieselRate }]);
      flash(t("budget.diesel_line_add_hui_fuel_per", { fuel_per_hour: entry.fuelRow.fuel_per_hour }));
    }
    setPick(null);
  };

  // Overhead % helper: pct × (material+labour+machinery) ka ek LS line.
  // qty_per_unit = 1/scope rakha hai taaki qty 1 bane aur amount = rate rahe.
  const addOverheadPct = () => {
    const pct = Number(ohPct);
    if (!(pct > 0)) return flash(t("budget.pehle_daalo_jaise_5"), "error");
    const direct = catTotal("material") + catTotal("labour") + catTotal("machinery");
    if (!(direct > 0)) return flash(t("budget.pehle_material_labour_machinery_lines_banao"), "error");
    const amt = Math.round(direct * pct / 100);
    setLines((p) => [...p, { category: "overhead", item_name: `Overhead ${pct}% (direct cost par)`, unit: "LS", qty_per_unit: scope > 0 ? +(1 / scope).toFixed(8) : 1, rate: amt }]);
    setOhPct("");
  };

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    const [pr, ur] = await Promise.all([api.get(`/budget/project/${projectId}`), api.get(`/budget/units`)]);
    if (pr?.success) { setTasks(pr.data.tasks || []); setTotals(pr.data.totals || {}); setBStatus(pr.data.budget || null); }
    if (ur?.success) setUnits(ur.data || []);
    setLoading(false);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  // parent → children map (orphans re-rooted)
  const kidsMap = useMemo(() => {
    const ids = new Set(tasks.map((t) => t.id));
    const kids = {};
    tasks.forEach((t) => { const p = (t.parent_id && ids.has(t.parent_id)) ? t.parent_id : 0; (kids[p] = kids[p] || []).push(t); });
    return kids;
  }, [tasks]);

  // depth-first ordered tree — driven purely by the collapse map
  const tree = useMemo(() => {
    const out = [];
    const walk = (pid, d) => (kidsMap[pid] || []).forEach((t) => {
      out.push({ ...t, _d: d, _hasKids: !!(kidsMap[t.id] && kidsMap[t.id].length) });
      if (collapsed[t.id]) return;                            // folded — skip its subtree
      walk(t.id, d + 1);
    });
    walk(0, 0); return out;
  }, [kidsMap, collapsed]);

  // level dropdown metadata: depth → label + cumulative count (full tree)
  const levelMeta = useMemo(() => {
    const counts = {};
    const walk = (pid, d) => (kidsMap[pid] || []).forEach((t) => { counts[d] = (counts[d] || 0) + 1; walk(t.id, d + 1); });
    walk(0, 0);
    let cum = 0;
    return Object.keys(counts).map(Number).sort((a, b) => a - b).map((d) => { cum += counts[d]; return { depth: d, label: DEPTH_LABELS[d] || `L${d + 1}`, count: counts[d], cum }; });
  }, [kidsMap]);

  // total descendants per task (shown beside a collapsed row)
  const descCount = useMemo(() => {
    const memo = {};
    const count = (id) => { if (memo[id] != null) return memo[id]; let n = 0; (kidsMap[id] || []).forEach((c) => { n += 1 + count(c.id); }); memo[id] = n; return n; };
    Object.keys(kidsMap).forEach((pid) => (kidsMap[pid] || []).forEach((t) => count(t.id)));
    return memo;
  }, [kidsMap]);

  const allParentIds = useMemo(() => Object.keys(kidsMap).filter((k) => k !== "0"), [kidsMap]);
  const toggleCollapse = (id) => { setCollapsed((p) => ({ ...p, [id]: !p[id] })); setLevelFilter("custom"); };
  const collapseAll = () => { const c = {}; allParentIds.forEach((id) => (c[id] = true)); setCollapsed(c); setLevelFilter("custom"); };
  const expandAll = () => { setCollapsed({}); setLevelFilter("All"); };
  // dropdown = "collapse to this level" preset; per-row chevrons still drill in afterwards
  const applyLevel = (val) => {
    setLevelFilter(val);
    if (val === "All") return setCollapsed({});
    if (val === "custom") return;
    const maxVisible = parseInt(val, 10) - 1;   // deepest depth kept open
    const c = {};
    const walk = (pid, d) => (kidsMap[pid] || []).forEach((t) => {
      if (kidsMap[t.id] && kidsMap[t.id].length && d >= maxVisible) c[t.id] = true;
      walk(t.id, d + 1);
    });
    walk(0, 0); setCollapsed(c);
  };

  // per-task: is it covered by a budgeted ancestor, or does it have a budgeted descendant?
  const flags = useMemo(() => {
    const byId = {}; tasks.forEach((t) => (byId[t.id] = t));
    const kids = {}; tasks.forEach((t) => { const p = t.parent_id || 0; (kids[p] = kids[p] || []).push(t); });
    const out = {};
    tasks.forEach((t) => {
      let p = t.parent_id, cover = null; const guard = new Set([t.id]);
      while (p && byId[p] && !guard.has(p)) { if (byId[p].is_budget_node) { cover = byId[p]; break; } guard.add(p); p = byId[p].parent_id; }
      let hasDesc = false; const st = [...(kids[t.id] || [])];
      while (st.length) { const c = st.pop(); if (c.is_budget_node) { hasDesc = true; break; } (kids[c.id] || []).forEach((x) => st.push(x)); }
      out[t.id] = { cover, hasDesc };
    });
    return out;
  }, [tasks]);

  const openTask = async (id) => {
    const row = tasks.find((t) => t.id === id);
    setSelRoll(Number(row?.roll_pct || 0)); setSelKids(!!row?.has_children); setSelNode(!!row?.is_budget_node);
    const r = await api.get(`/budget/task/${id}`);
    if (!r?.success) return flash(r?.message || "Failed to open", "error");
    setHdr({ ...r.data.task });
    setLines((r.data.lines || []).map((l) => ({ ...l })));
    setOrigLineCount((r.data.lines || []).length);
    setByCat(r.data.byCat || {});
    setActSrc(r.data.actual_sources ? { ...r.data.actual_sources, counts: r.data.actual_counts || {} } : null);
    setProgress(r.data.progress || []);
    setCat("material"); setMode("plan");
    setPDate(today()); setPDone(""); setPLines([]);
    setSel(id);
  };

  // estimate (plan)
  const scope = Number(hdr?.scope_qty || 0);
  const lineQty = (l) => Number(l.qty_per_unit || 0) * scope;
  const lineAmt = (l) => lineQty(l) * Number(l.rate || 0);
  const catTotal = (cid) => lines.filter((l) => l.category === cid).reduce((s, l) => s + lineAmt(l), 0);
  const estimate = CATS.reduce((s, c) => s + catTotal(c.id), 0);
  const scopeAmt = scope * Number(hdr?.billing_rate || 0);
  const setLine = (idx, f, v) => setLines((p) => p.map((l, i) => i === idx ? { ...l, [f]: v } : l));
  const addLine = () => setLines((p) => [...p, { category: cat, item_name: "", unit: hdr?.unit || "", qty_per_unit: 0, rate: 0 }]);
  const delLine = (idx) => setLines((p) => p.filter((_, i) => i !== idx));

  // Is task ka budget pehle se hai? Tab badalna = Edit; nahi to banana = Create.
  const taskHasBudget = selNode || origLineCount > 0;
  const canWriteTask = !locked && (taskHasBudget ? canEditB : (canCreateB || canEditB));
  const saveAll = async () => {
    if (!canWriteTask) return;
    setSaving(true);
    const h = await api.patch(`/budget/task/${sel}`, {
      unit: hdr.unit, scope_qty: hdr.scope_qty, billing_rate: hdr.billing_rate,
      stage: hdr.stage, stage_order: hdr.stage_order, non_billable_ra: hdr.non_billable_ra ? 1 : 0, is_budget_node: 1,
    });
    const payload = lines.map((l) => ({ category: l.category, item_name: l.item_name, unit: l.unit, qty_per_unit: Number(l.qty_per_unit || 0), rate: Number(l.rate || 0) }));
    const ln = await api.put(`/budget/task/${sel}/lines`, { lines: payload });
    setSaving(false);
    if (h?.success && ln?.success) { flash(t("budget.budget_saved")); setSel(null); load(); }
    else flash((h?.message || ln?.message) || "Save failed", "error");
  };
  // "Budget hatao" — Budget Delete + company ka delete-password + wajah (server
  // pehle ki lines audit me rakhta hai). whole = poore project ka.
  const askReasonAndPassword = async (confirmMsg) => {
    if (!(await window.confirmAsync(confirmMsg))) return null;
    const reason = await window.promptAsync({ message: t("budget.hatane_ki_wajah"), multiline: true, okLabel: t("budget.aage") });
    if (reason == null) return null;
    if (String(reason).trim().length < 3) { flash(t("budget.wajah_kam_se_kam_3"), "error"); return null; }
    const password = await window.promptAsync({ message: t("budget.delete_password_daalo"), password: true, okLabel: t("budget.remove_budget") });
    if (!password) return null;
    return { reason: String(reason).trim(), password };
  };
  const removeNode = async () => {
    const ask = await askReasonAndPassword(t("budget.remove_budget_from_this_task_estimate"));
    if (!ask) return;
    const r = await api.del(`/budget/task/${sel}`, ask);
    if (!r?.success) return flash(r?.message || t("budget.budget_hata_nahi"), "error");
    flash(t("budget.budget_removed")); setSel(null); load();
  };
  const removeAll = async () => {
    const ask = await askReasonAndPassword(t("budget.poora_budget_hatao_confirm", { name: project?.name || "" }));
    if (!ask) return;
    const r = await api.del(`/budget/project/${projectId}`, ask);
    if (!r?.success) return flash(r?.message || t("budget.budget_hata_nahi"), "error");
    flash(t("budget.budget_removed")); load();
  };
  // Status ke kaam — submit (Create/Edit), approve/reject (Approve), reopen (Edit + wajah).
  const statusAction = async (kind) => {
    let body = {};
    if (kind === "reject") {
      const note = await window.promptAsync({ message: t("budget.reject_ki_wajah"), multiline: true, okLabel: t("budget.reject") });
      if (note == null) return;
      if (String(note).trim().length < 3) return flash(t("budget.wajah_kam_se_kam_3"), "error");
      body = { note: String(note).trim() };
    } else if (kind === "reopen") {
      const reason = await window.promptAsync({ message: t("budget.reopen_ki_wajah"), multiline: true, okLabel: t("budget.reopen") });
      if (reason == null) return;
      if (String(reason).trim().length < 3) return flash(t("budget.wajah_kam_se_kam_3"), "error");
      body = { reason: String(reason).trim() };
    } else if (kind === "submit") {
      if (!(await window.confirmAsync(t("budget.submit_confirm")))) return;
    } else if (kind === "approve") {
      if (!(await window.confirmAsync(t("budget.approve_confirm")))) return;
    }
    const r = await api.post(`/budget/project/${projectId}/${kind}`, body);
    if (!r?.success) return flash(r?.message || "Failed", "error");
    flash(r.message); load();
  };

  // actuals / variance — earned uses rolled-up % (from sub-tasks)
  const frac = Number(selRoll || 0) / 100;
  const plannedCat = (cid) => Number(byCat[cid]?.estimate || 0) * frac;
  const actualCat  = (cid) => Number(byCat[cid]?.actual || 0);
  const plannedTot = CATS.reduce((s, c) => s + plannedCat(c.id), 0);
  const actualTot  = CATS.reduce((s, c) => s + actualCat(c.id), 0);

  const fillFromEstimate = () => {
    const q = Number(pDone || 0);
    setPLines(lines.map((l) => ({ category: l.category, item_name: l.item_name, unit: l.unit, qty: Math.round(Number(l.qty_per_unit || 0) * q * 1000) / 1000, rate: Number(l.rate || 0) })));
  };
  const setPLine = (idx, f, v) => setPLines((p) => p.map((l, i) => i === idx ? { ...l, [f]: v } : l));
  const pAmt = (l) => Number(l.qty || 0) * Number(l.rate || 0);
  const saveProgress = async () => {
    if (!canProgress) return;
    if (!(Number(pDone) > 0) && !pLines.length) return flash(t("budget.enter_qty_done_or_actual_lines"), "error");
    setPSaving(true);
    const r = await api.post(`/budget/task/${sel}/progress`, {
      report_date: pDate, done_qty: Number(pDone || 0),
      lines: pLines.map((l) => ({ category: l.category, item_name: l.item_name, unit: l.unit, qty: Number(l.qty || 0), rate: Number(l.rate || 0) })),
    });
    setPSaving(false);
    if (r?.success) { flash(t("budget.recorded")); setPDone(""); setPLines([]); openTask(sel); load(); }
    else flash(r?.message || "Failed", "error");
  };
  // Progress ✕ — pehle bina poochhe hard delete hota tha. Ab confirm + wajah;
  // server apni aaj ki (Entry) ya Tasks Delete maangta hai aur poori entry audit me rakhta hai.
  const canDelProgress = (p) => canDelAnyProgress
    || (canProgress && p.created_by != null && String(p.created_by) === String(me.id) && istDay(p.created_at) === istDay(new Date().toISOString()));
  const delProgress = async (id) => {
    if (!(await window.confirmAsync(t("budget.entry_hatao_confirm")))) return;
    const reason = await window.promptAsync({ message: t("budget.entry_hatane_ki_wajah"), multiline: true, okLabel: t("common.hatao") });
    if (reason == null) return;
    if (String(reason).trim().length < 3) return flash(t("budget.wajah_kam_se_kam_3"), "error");
    const r = await api.del(`/budget/progress/${id}`, { reason: String(reason).trim() });
    if (!r?.success) return flash(r?.message || "Failed", "error");
    openTask(sel); load();
  };

  const inp = { width: "100%", padding: "7px 9px", border: `1px solid ${T.b1}`, borderRadius: 7, fontSize: 12.5, color: T.t1, background: T.surfaceB, outline: "none", fontFamily: "inherit" };
  const td  = { padding: "7px 9px", borderBottom: `1px solid ${T.b1}`, fontSize: 12.5 };
  const th  = { ...td, color: T.t3, fontWeight: 600, fontSize: 11, textAlign: "left", whiteSpace: "nowrap" };

  return (
    <div style={{ padding: "4px 2px" }}>
      {toast && (
        <div style={{ position: "fixed", top: 18, right: 22, zIndex: 9999, padding: "10px 16px", borderRadius: 9, fontSize: 13, fontWeight: 600,
          background: toast.t === "error" ? T.redL : T.grnL, color: toast.t === "error" ? T.red : T.grn, border: `1px solid ${toast.t === "error" ? T.redM : T.grnM}` }}>{toast.m}</div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12, marginBottom: 16 }}>
        {[["Scope (revenue)", inr(totals.scope), T.blu], ["Estimate (cost)", inr(totals.estimate), T.amb],
          ["Margin", inr(totals.margin) + "  (" + (totals.margin_pct ?? 0) + "%)", (Number(totals.margin) >= 0 ? T.grn : T.red)],
          ["Variance (earned − actual)", inr(totals.variance), (Number(totals.variance) >= 0 ? T.grn : T.red)]].map(([l, v, c]) => (
          <div key={l} style={{ background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, borderTop: `3px solid ${c}`, padding: "12px 14px" }}>
            <div style={{ fontSize: 21, fontWeight: 800, color: c, letterSpacing: "-0.4px", fontVariantNumeric: "tabular-nums" }}>{v}</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: T.t3, textTransform: "uppercase", letterSpacing: ".3px", marginTop: 3 }}>{l}</div>
          </div>
        ))}
      </div>

      {/* ── Budget ka status — Draft / Submitted / Approved / Rejected (poore project ka ek) ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "10px 14px", marginBottom: 14 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: T.t3 }}>{t("budget.status_label")}</span>
        <span style={{ fontSize: 11.5, fontWeight: 800, padding: "3px 10px", borderRadius: 12, color: (STATUS_STYLE[status] || STATUS_STYLE.draft).c, background: (STATUS_STYLE[status] || STATUS_STYLE.draft).bg }}>{t("budget.status_" + status)}</span>
        {bStatus?.note && <span style={{ fontSize: 11.5, color: T.t3 }}>“{bStatus.note}”</span>}
        {status === "submitted" && bStatus?.submitted_by_name && <span style={{ fontSize: 11, color: T.t4 }}>{t("budget.bheja_by", { name: bStatus.submitted_by_name })}</span>}
        {(status === "approved" || status === "rejected") && bStatus?.approved_by_name && <span style={{ fontSize: 11, color: T.t4 }}>{t("budget.faisla_by", { name: bStatus.approved_by_name })}</span>}
        <span style={{ flex: 1 }} />
        {(canCreateB || canEditB) && !locked && Number(totals.budget_nodes || 0) > 0 && (
          <button onClick={() => statusAction("submit")} style={{ height: 30, padding: "0 12px", borderRadius: 7, border: "none", background: T.blu, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{t("budget.submit_for_approval")}</button>
        )}
        {canApproveB && status === "submitted" && (<>
          <button onClick={() => statusAction("approve")} style={{ height: 30, padding: "0 12px", borderRadius: 7, border: "none", background: T.grn, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{t("budget.approve")}</button>
          <button onClick={() => statusAction("reject")} style={{ height: 30, padding: "0 12px", borderRadius: 7, border: `1px solid ${T.redM}`, background: T.redL, color: T.red, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{t("budget.reject")}</button>
        </>)}
        {canEditB && locked && (
          <button onClick={() => statusAction("reopen")} style={{ height: 30, padding: "0 12px", borderRadius: 7, border: `1px solid ${T.b1}`, background: T.surface, color: T.t2, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{t("budget.reopen")}</button>
        )}
        {canDeleteB && !locked && Number(totals.budget_nodes || 0) > 0 && (
          <button onClick={removeAll} style={{ height: 30, padding: "0 12px", borderRadius: 7, border: `1px solid ${T.redM}`, background: T.surface, color: T.red, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{t("budget.poora_budget_hatao")}</button>
        )}
      </div>
      {locked && <div style={{ fontSize: 11.5, color: T.amb, marginBottom: 10 }}>{t(status === "approved" ? "budget.locked_note_approved" : "budget.locked_note_submitted")}</div>}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: T.t1 }}>{t("common.tasks")} <span style={{ fontSize: 12, fontWeight: 400, color: T.t4 }}>· {totals.budget_nodes || 0} budgeted</span></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <PickSelect value={levelFilter} onChange={(e) => applyLevel(e.target.value)}
            style={{ height: 32, padding: "0 10px", borderRadius: 7, border: `1.5px solid ${levelFilter !== "All" ? T.blu : T.b1}`, background: levelFilter !== "All" ? T.bluL : T.surface, color: levelFilter !== "All" ? T.blu : T.t2, fontSize: 11.5, fontWeight: levelFilter !== "All" ? 700 : 400, fontFamily: "inherit", cursor: "pointer", outline: "none" }}>
            <option value="All">{t("budget.all_levels_tasks", { tasks: tasks.length })}</option>
            {levelMeta.map((lv) => (
              <option key={lv.depth} value={String(lv.depth + 1)}>L{lv.depth + 1} — {lv.label}{lv.depth > 0 ? t("budget.upto") : ""} ({lv.cum})</option>
            ))}
            {levelFilter === "custom" && <option value="custom">{t("budget.custom_view")}</option>}
          </PickSelect>
          <button onClick={collapseAll} title={t("budget.collapse_all")} style={{ height: 32, width: 32, borderRadius: 7, border: `1px solid ${T.b1}`, background: T.surface, color: T.t3, cursor: "pointer", fontSize: 13, fontFamily: "inherit" }}>⊟</button>
          <button onClick={expandAll} title={t("budget.expand_all")} style={{ height: 32, width: 32, borderRadius: 7, border: `1px solid ${T.b1}`, background: T.surface, color: T.t3, cursor: "pointer", fontSize: 13, fontFamily: "inherit" }}>⊞</button>
          <button onClick={load} style={{ height: 32, padding: "0 12px", borderRadius: 7, border: `1px solid ${T.b1}`, background: T.surface, color: T.t2, cursor: "pointer", fontSize: 12, fontFamily: "inherit" }}>{t("common.refresh_2")}</button>
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: T.t4, marginBottom: 10 }}>{t("budget.set_a_budget_on_main_milestone")}</div>

      {loading ? (
        <div style={{ padding: 50, textAlign: "center", color: T.t4, fontSize: 13 }}>{t("budget.loading_budget")}</div>
      ) : !tasks.length ? (
        <div style={{ padding: 40, textAlign: "center", color: T.t4, fontSize: 13, background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 12 }}>
         {t("budget.no_tasks_yet_add_tasks_in")} <b>{t("common.tasks")}</b> {t("budget.tab_first")}
        </div>
      ) : (
        <div style={{ background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 12, overflow: "hidden" }}>
          <div className="gbf-box" style={{ overflowX: "auto" }}>
            <table className="gbf" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: T.surfaceB }}>
                {["Task", "Unit", "Scope amt", "Estimate", "Earned", "Actual", "Variance", ""].map((h, i) => (
                  <th key={i} style={{ ...th, textAlign: i >= 2 && i <= 6 ? "right" : "left" }}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {tree.map((item) => {
                  const node = item.is_budget_node;
                  const fl = flags[item.id] || {};
                  const canBudget = node || (!fl.cover && !fl.hasDesc);
                  const v = Number(item.variance || 0);
                  const openDrawer = canBudget ? () => openTask(item.id)
                    : () => flash(fl.cover ? `Covered by ${fl.cover.task_no} — budget at that level` : "A sub-task already has a budget — remove it first", "error");
                  const rowClick = item._hasKids ? () => toggleCollapse(item.id) : openDrawer;  // parents expand, leaves open the drawer
                  return (
                    <tr key={item.id} onClick={rowClick} style={{ cursor: (item._hasKids || canBudget) ? "pointer" : "not-allowed", background: "transparent" }}
                      onMouseEnter={(e) => e.currentTarget.style.background = T.surfaceB}
                      onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                      <td style={{ ...td, paddingLeft: 10 + item._d * 18 }}>
                        {item._hasKids
                          ? <span onClick={(e) => { e.stopPropagation(); toggleCollapse(item.id); }} title={collapsed[item.id] ? t("budget.expand") : t("common.collapse")} style={{ display: "inline-block", width: 18, marginRight: 4, color: T.t2, cursor: "pointer", fontSize: 11, textAlign: "center", userSelect: "none" }}>{collapsed[item.id] ? "▶" : "▼"}</span>
                          : <span style={{ display: "inline-block", width: 18, marginRight: 4 }} />}
                        <span style={{ color: T.t4, marginRight: 6, fontSize: 11 }}>{item.task_no}</span>
                        <span style={{ fontWeight: node ? 700 : 400, color: node ? T.t1 : T.t3 }}>{item.name}</span>
                        {collapsed[item.id] && descCount[item.id] ? <span style={{ marginLeft: 6, fontSize: 10, color: T.t4 }}>+{descCount[item.id]}</span> : null}
                        {node ? <span style={{ marginLeft: 7, fontSize: 9, color: T.blu, background: T.bluL, padding: "1px 6px", borderRadius: 10, fontWeight: 700 }}>BUDGET{item.roll_pct != null ? " · " + item.roll_pct + "%" : ""}</span>
                          : fl.cover ? <span style={{ marginLeft: 7, fontSize: 9.5, color: T.t4 }}>{t("budget.covered_by_task_no", { task_no: fl.cover.task_no })}</span>
                          : fl.hasDesc ? <span style={{ marginLeft: 7, fontSize: 9.5, color: T.amb }}>{t("budget.has_budgeted_sub_task")}</span>
                          : <span style={{ marginLeft: 7, fontSize: 9.5, color: T.t4 }}>operational</span>}
                      </td>
                      <td style={{ ...td, color: T.t3 }}>{node ? (item.unit || "—") : ""}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: node ? 600 : 400, color: node ? T.t1 : T.t4 }}>{node ? inr(item.scope_amt) : ""}</td>
                      <td style={{ ...td, textAlign: "right", color: node ? T.amb : T.t4 }}>{node ? inr(item.estimate_amt) : ""}</td>
                      <td style={{ ...td, textAlign: "right", color: T.t2 }}>{node ? inr(item.earned) : ""}</td>
                      <td style={{ ...td, textAlign: "right", color: T.t2 }}>{node ? (Number(item.actual_amt) ? inr(item.actual_amt) : "—") : ""}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: node ? (v >= 0 ? T.grn : T.red) : T.t4 }}>{node ? inr(v) : ""}</td>
                      <td style={{ ...td, textAlign: "center" }} onClick={(e) => { e.stopPropagation(); openDrawer(); }}>{node ? <span style={{ color: T.blu, cursor: "pointer" }}>{t("budget.open")}</span> : canBudget ? <span style={{ fontSize: 10.5, color: T.blu, cursor: "pointer", whiteSpace: "nowrap" }}>{t("budget.budget")}</span> : <span style={{ fontSize: 10.5, color: T.t4 }}>—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* task drawer */}
      {sel && hdr && (
        <>
          <div onClick={() => setSel(null)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.4)", zIndex: 1000 }} />
          <div style={{ position: "fixed", top: 0, right: 0, width: "min(580px,100%)", height: "100vh", background: T.surface, zIndex: 1001, boxShadow: "-8px 0 30px rgba(0,0,0,.12)", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "14px 18px", borderBottom: `1px solid ${T.b1}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><div style={{ fontSize: 15, fontWeight: 800, color: T.t1 }}>{hdr.task_no} · {hdr.name}</div>
                <div style={{ fontSize: 11.5, color: T.t3, marginTop: 1 }}>{selKids ? t("budget.budget_node_progress_rolls_up_from") : t("budget.task_budget")}{selNode ? "" : t("budget.not_budgeted_yet")}</div></div>
              <button onClick={() => setSel(null)} style={{ ...inp, width: "auto", cursor: "pointer", background: T.surfaceB }}>✕</button>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: "14px 18px" }}>
              {!canWriteTask && <div style={{ fontSize: 11.5, color: T.amb, background: T.ambL, borderRadius: 7, padding: "7px 10px", marginBottom: 10 }}>
                {locked ? t(status === "approved" ? "budget.locked_note_approved" : "budget.locked_note_submitted") : t(taskHasBudget ? "budget.edit_ka_adhikar_nahi" : "budget.create_ka_adhikar_nahi")}</div>}
              <fieldset disabled={!canWriteTask} style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
                <div><div style={{ fontSize: 11, color: T.t3, marginBottom: 4 }}>{t("common.unit")}</div>
                  <PickSelect value={hdr.unit || ""} onChange={(e) => setHdr({ ...hdr, unit: e.target.value })} style={{ ...inp, cursor: "pointer" }}>
                    <option value="">—</option>{units.map((u) => <option key={u.id} value={u.code}>{u.code}</option>)}</PickSelect></div>
                <div><div style={{ fontSize: 11, color: T.t3, marginBottom: 4 }}>{t("budget.scope_qty")}</div>
                  <input type="number" value={hdr.scope_qty ?? ""} onChange={(e) => setHdr({ ...hdr, scope_qty: e.target.value })} style={{ ...inp, textAlign: "right" }} /></div>
                <div><div style={{ fontSize: 11, color: T.t3, marginBottom: 4 }}>{t("budget.billing_rate_unit")}</div>
                  <input type="number" value={hdr.billing_rate ?? ""} onChange={(e) => setHdr({ ...hdr, billing_rate: e.target.value })} style={{ ...inp, textAlign: "right" }} /></div>
                <div><div style={{ fontSize: 11, color: T.t3, marginBottom: 4 }}>{t("budget.stage_level")}</div>
                  <input value={hdr.stage || ""} onChange={(e) => setHdr({ ...hdr, stage: e.target.value })} placeholder={t("budget.e_g_plinth")} style={inp} /></div>
                <div><div style={{ fontSize: 11, color: T.t3, marginBottom: 4 }}>{t("budget.stage_order")}</div>
                  <input type="number" value={hdr.stage_order ?? ""} onChange={(e) => setHdr({ ...hdr, stage_order: e.target.value })} style={{ ...inp, textAlign: "right" }} /></div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.t2, marginTop: 22 }}>
                  <input type="checkbox" checked={!!hdr.non_billable_ra} onChange={(e) => setHdr({ ...hdr, non_billable_ra: e.target.checked })} /> {t("budget.non_billable_ra")}</label>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", background: T.bluL, borderRadius: 8, padding: "8px 12px", marginBottom: 12, fontSize: 12.5 }}>
                <span style={{ color: T.blu, fontWeight: 600 }}>{t("budget.scope_amount_revenue")}</span>
                <span style={{ color: T.blu, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{inr(scopeAmt)}</span>
              </div>
              </fieldset>

              <div style={{ display: "flex", background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 8, padding: 3, marginBottom: 14 }}>
                {[["plan", "Plan (estimate)"], ["actuals", "Actuals & variance"]].map(([m, l]) => (
                  <button key={m} onClick={() => setMode(m)} style={{ flex: 1, padding: "7px", border: "none", borderRadius: 6, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                    background: mode === m ? T.surface : "transparent", color: mode === m ? T.t1 : T.t3, boxShadow: mode === m ? "0 1px 3px rgba(0,0,0,.08)" : "none" }}>{l}</button>
                ))}
              </div>

              {mode === "plan" && (
                <>
                  <div style={{ display: "flex", gap: 4, borderBottom: `1px solid ${T.b1}`, marginBottom: 10 }}>
                    {CATS.map((c) => (
                      <button key={c.id} onClick={() => setCat(c.id)} style={{ flex: 1, padding: "8px 4px", border: "none", background: "transparent", borderBottom: `2px solid ${cat === c.id ? c.c : "transparent"}`, color: cat === c.id ? c.c : T.t3, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                        {c.label}<div style={{ fontSize: 10.5, fontWeight: 400, color: T.t4 }}>{inr(catTotal(c.id))}</div></button>
                    ))}
                  </div>
                  <fieldset disabled={!canWriteTask} style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }}>
                  <table className="gbf" style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead><tr>{["Item", "Unit", "Qty/unit", "Qty", "Rate ₹", "Amount ₹", ""].map((h, i) => <th key={i} style={{ ...th, textAlign: i >= 3 && i <= 5 ? "right" : "left" }}>{h}</th>)}</tr></thead>
                    <tbody>
                      {lines.map((l, idx) => l.category === cat && (
                        <tr key={idx}>
                          <td style={{ ...td, width: "30%" }}><input value={l.item_name || ""} onChange={(e) => setLine(idx, "item_name", e.target.value)} style={inp} /></td>
                          <td style={{ ...td, width: "10%" }}><input value={l.unit || ""} onChange={(e) => setLine(idx, "unit", e.target.value)} placeholder="—" style={inp} /></td>
                          <td style={{ ...td, width: "14%" }}><input type="number" step="0.001" value={l.qty_per_unit ?? ""} onChange={(e) => setLine(idx, "qty_per_unit", e.target.value)} style={{ ...inp, textAlign: "right" }} /></td>
                          <td style={{ ...td, textAlign: "right", color: T.t2 }}>{n2(lineQty(l))}</td>
                          <td style={{ ...td, width: "14%" }}><input type="number" value={l.rate ?? ""} onChange={(e) => setLine(idx, "rate", e.target.value)} style={{ ...inp, textAlign: "right" }} /></td>
                          <td style={{ ...td, textAlign: "right", fontWeight: 600 }}>{inr(lineAmt(l))}</td>
                          <td style={{ ...td, textAlign: "center" }}><button onClick={() => delLine(idx)} aria-label="Remove" style={{ border: "none", background: "none", color: T.t4, cursor: "pointer", fontSize: 14 }}>✕</button></td>
                        </tr>
                      ))}
                      {!lines.some((l) => l.category === cat) && <tr><td colSpan={7} style={{ ...td, textAlign: "center", color: T.t4 }}>{t("budget.no_cat_lines_yet", { cat })}</td></tr>}
                    </tbody>
                  </table>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, position: "relative", flexWrap: "wrap", gap: 6 }}>
                    {canWriteTask && <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <button onClick={() => openPicker(cat)} style={{ fontSize: 12, color: T.ind, background: T.indL, border: `1px solid ${T.ind}33`, borderRadius: 7, padding: "5px 11px", cursor: "pointer", fontWeight: 700 }}>{t("budget.library_se")}</button>
                      <button onClick={addLine} style={{ fontSize: 12, color: T.blu, background: "none", border: "none", cursor: "pointer", fontWeight: 600 }}>{t("budget.khali_line")}</button>
                      {cat === "overhead" && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: T.t3 }}>
                          <input type="number" value={ohPct} onChange={(e) => setOhPct(e.target.value)} placeholder="%" style={{ ...inp, width: 52, padding: "5px 7px", textAlign: "right" }} />
                          <button onClick={addOverheadPct} title={t("budget.material_labour_machinery_ke_total_par")} style={{ fontSize: 12, color: T.ind, background: "none", border: "none", cursor: "pointer", fontWeight: 600 }}>{t("budget.of_direct_cost")}</button>
                        </span>
                      )}
                    </div>}
                    {selNode && canDeleteB && !locked && <button onClick={removeNode} style={{ fontSize: 12, color: T.red, background: "none", border: "none", cursor: "pointer" }}>{t("budget.remove_budget")}</button>}
                    {pick && (
                      <>
                        <div onClick={() => setPick(null)} style={{ position: "fixed", inset: 0, zIndex: 640 }} />
                        <div style={{ position: "absolute", left: 0, bottom: "calc(100% + 6px)", zIndex: 641, width: 340, maxHeight: 320, background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, boxShadow: "0 10px 32px rgba(0,0,0,.16)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
                          <div style={{ padding: 8, borderBottom: `1px solid ${T.b1}` }}>
                            <input autoFocus value={pickSearch} onChange={(e) => setPickSearch(e.target.value)} placeholder={t("budget.search_library")} style={inp} />
                          </div>
                          <div style={{ overflowY: "auto" }}>
                            {libLoading && <div style={{ padding: 16, fontSize: 12, color: T.t4, textAlign: "center" }}>{t("common.loading_2")}</div>}
                            {!libLoading && (libCache[pick] || [])
                              .map((row) => libEntry(pick, row))
                              .filter((e) => !pickSearch || e.title.toLowerCase().includes(pickSearch.toLowerCase()))
                              .slice(0, 60)
                              .map((e, i) => (
                                <div key={i} onClick={() => applyPick(e)}
                                  onMouseEnter={(ev) => ev.currentTarget.style.background = T.indL}
                                  onMouseLeave={(ev) => ev.currentTarget.style.background = "transparent"}
                                  style={{ padding: "8px 12px", cursor: "pointer", borderBottom: `1px solid ${T.b1}` }}>
                                  <div style={{ fontSize: 12.5, fontWeight: 600, color: T.t1 }}>{e.title}</div>
                                  {e.sub && <div style={{ fontSize: 11, color: T.t4, marginTop: 1 }}>{e.sub}</div>}
                                </div>
                              ))}
                            {!libLoading && !(libCache[pick] || []).length && (
                              <div style={{ padding: 16, fontSize: 12, color: T.t4, textAlign: "center" }}>{t("budget.library_khali_hai_pehle_library_module", { pick: pick === "labour" ? "labour rates" : pick === "machinery" ? "equipment" : pick === "overhead" ? "expense heads" : "materials" })}</div>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  </fieldset>
                </>
              )}

              {mode === "actuals" && (
                <>
                  <div style={{ fontSize: 12, color: T.t3, marginBottom: 8 }}>
                    {selKids ? <>{t("budget.progress_rolled_up_from_sub_tasks")} <b style={{ color: T.t1 }}>{Math.round(selRoll)}%</b></>
                             : <><Rich k="budget.done_n2_unit_scope" params={{ n2: n2(hdr.done_qty), unit: hdr.unit, scope: scope ? ` of ${n2(scope)} (${Math.round(frac * 100)}%)` : "" }} /></>}
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16 }}>
                    <thead><tr>{["Category", "Planned (earned)", "Actual", "Variance", ""].map((h, i) => <th key={i} style={{ ...th, textAlign: i >= 1 && i <= 3 ? "right" : "left" }}>{h}</th>)}</tr></thead>
                    <tbody>
                      {CATS.map((c) => {
                        const pl = plannedCat(c.id), ac = actualCat(c.id), v = pl - ac, ok = v >= 0;
                        return (
                          <tr key={c.id}>
                            <td style={td}>{c.label}</td>
                            <td style={{ ...td, textAlign: "right", color: T.t3 }}>{inr(pl)}</td>
                            <td style={{ ...td, textAlign: "right" }}>{inr(ac)}</td>
                            <td style={{ ...td, textAlign: "right", fontWeight: 600, color: ok ? T.grn : T.red }}>{inr(v)}</td>
                            <td style={{ ...td, textAlign: "right", fontSize: 11, color: ok ? T.grn : T.red }}>{pl > 0 ? (ok ? "▼" : "▲") + Math.abs(Math.round(v / pl * 100)) + "%" : ""}</td>
                          </tr>
                        );
                      })}
                      <tr style={{ background: T.surfaceB, fontWeight: 700 }}>
                        <td style={td}>{t("common.total")}</td>
                        <td style={{ ...td, textAlign: "right" }}>{inr(plannedTot)}</td>
                        <td style={{ ...td, textAlign: "right" }}>{inr(actualTot)}</td>
                        <td style={{ ...td, textAlign: "right", color: (plannedTot - actualTot) >= 0 ? T.grn : T.red }}>{inr(plannedTot - actualTot)}</td>
                        <td style={td}></td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Actual kahan se aaya — machine ka kharch ab apne aap judta hai (machine log + phere),
                      isliye saaf dikhe ki kaunsa ankda haath ka hai aur kaunsa log se. */}
                  {actSrc && (Number(actSrc.machine_log) > 0 || Number(actSrc.trips) > 0) && (
                    <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", margin: "-8px 0 14px", fontSize: 11, color: T.t3 }}>
                      <span>{t("budget.actual_src_label")}</span>
                      {Number(actSrc.machine_log) > 0 && <span style={{ background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "2px 9px", fontWeight: 600, color: T.t2 }}>{t("budget.actual_src_machine", { amt: inr(actSrc.machine_log), n: actSrc.counts?.machine_log || 0 })}</span>}
                      {Number(actSrc.trips) > 0 && <span style={{ background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "2px 9px", fontWeight: 600, color: T.t2 }}>{t("budget.actual_src_trips", { amt: inr(actSrc.trips), n: actSrc.counts?.trips || 0 })}</span>}
                      {Number(actSrc.dpr) > 0 && <span style={{ background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "2px 9px", fontWeight: 600, color: T.t2 }}>{t("budget.actual_src_dpr", { amt: inr(actSrc.dpr) })}</span>}
                      <span style={{ color: T.t4 }}>{t("budget.actual_src_note")}</span>
                    </div>
                  )}

                  {canProgress && <div style={{ background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: T.t1, marginBottom: 10 }}>{t("budget.record_actuals_dpr")}</div>
                    <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
                      <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: T.t3, marginBottom: 4 }}>{t("common.date")}</div><input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} style={inp} /></div>
                      <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: T.t3, marginBottom: 4 }}>{t("budget.qty_done_selkids", { selKids: selKids ? "(optional)" : `(${hdr.unit || ""})` })}</div><input type="number" value={pDone} onChange={(e) => setPDone(e.target.value)} style={{ ...inp, textAlign: "right" }} /></div>
                      <button onClick={fillFromEstimate} style={{ ...inp, width: "auto", alignSelf: "flex-end", cursor: "pointer", background: T.bluL, color: T.blu, border: `1px solid ${T.bluM}`, fontWeight: 600, whiteSpace: "nowrap" }}>{t("budget.fill_from_estimate")}</button>
                    </div>
                    {pLines.length > 0 && (
                      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 8 }}>
                        <thead><tr>{["", "Item", "Qty", "Rate", "Amount", ""].map((h, i) => <th key={i} style={{ ...th, padding: "5px 6px", textAlign: i >= 2 && i <= 4 ? "right" : "left" }}>{h}</th>)}</tr></thead>
                        <tbody>
                          {pLines.map((l, idx) => (
                            <tr key={idx}>
                              <td style={{ ...td, padding: "4px 6px", width: 56 }}><span style={{ fontSize: 10, color: T.t4 }}>{l.category.slice(0, 4)}</span></td>
                              <td style={{ ...td, padding: "4px 6px" }}><input value={l.item_name || ""} onChange={(e) => setPLine(idx, "item_name", e.target.value)} style={{ ...inp, padding: "5px 7px" }} /></td>
                              <td style={{ ...td, padding: "4px 6px", width: 64 }}><input type="number" step="0.01" value={l.qty ?? ""} onChange={(e) => setPLine(idx, "qty", e.target.value)} style={{ ...inp, padding: "5px 7px", textAlign: "right" }} /></td>
                              <td style={{ ...td, padding: "4px 6px", width: 64 }}><input type="number" value={l.rate ?? ""} onChange={(e) => setPLine(idx, "rate", e.target.value)} style={{ ...inp, padding: "5px 7px", textAlign: "right" }} /></td>
                              <td style={{ ...td, padding: "4px 6px", textAlign: "right", fontWeight: 600 }}>{inr(pAmt(l))}</td>
                              <td style={{ ...td, padding: "4px 6px", textAlign: "center" }}><button onClick={() => setPLines((p) => p.filter((_, i) => i !== idx))} style={{ border: "none", background: "none", color: T.t4, cursor: "pointer" }}>✕</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <button onClick={saveProgress} disabled={pSaving} style={{ width: "100%", padding: "9px", borderRadius: 8, border: "none", background: pSaving ? T.b2 : T.grn, color: "#fff", fontSize: 13, fontWeight: 700, cursor: pSaving ? "default" : "pointer", fontFamily: "inherit" }}>{pSaving ? t("common.saving_2") : t("budget.save_actuals")}</button>
                  </div>}

                  <div style={{ fontSize: 11, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".3px", marginBottom: 8 }}>{t("common.history")}</div>
                  {progress.length ? progress.map((p) => (
                    <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderBottom: `1px solid ${T.b1}`, fontSize: 12.5 }}>
                      <span style={{ color: T.t2 }}>{p.report_date}</span>
                      <span style={{ color: T.t1, fontWeight: 600 }}>{Number(p.done_qty) ? n2(p.done_qty) + " " + (hdr.unit || "") : t("budget.cost_entry")}</span>
                      <span style={{ marginLeft: "auto" }}>{canDelProgress(p) && <button onClick={() => delProgress(p.id)} title={t("budget.entry_hatao")} style={{ border: "none", background: "none", color: T.t4, cursor: "pointer", fontSize: 13 }}>✕</button>}</span>
                    </div>
                  )) : <div style={{ fontSize: 12, color: T.t4 }}>{t("budget.no_actuals_recorded_yet")}</div>}
                </>
              )}
            </div>

            <div style={{ padding: "12px 18px", borderTop: `1px solid ${T.b1}` }}>
              {mode === "plan" ? (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}><span style={{ color: T.t3 }}>{t("budget.estimate_cost")}</span><span style={{ fontWeight: 700, color: T.amb }}>{inr(estimate)}</span></div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 10 }}><span style={{ color: T.t3 }}>{t("common.margin")}</span><span style={{ fontWeight: 800, color: (scopeAmt - estimate) >= 0 ? T.grn : T.red }}>{inr(scopeAmt - estimate)} ({scopeAmt > 0 ? Math.round((scopeAmt - estimate) / scopeAmt * 100) : 0}%)</span></div>
                  {canWriteTask && <button onClick={saveAll} disabled={saving} style={{ width: "100%", padding: "11px", borderRadius: 9, border: "none", background: saving ? T.b2 : T.blu, color: "#fff", fontSize: 14, fontWeight: 700, cursor: saving ? "default" : "pointer", fontFamily: "inherit" }}>{saving ? t("common.saving_2") : (selNode ? t("budget.save_budget") : t("budget.set_as_budget_node"))}</button>}
                </>
              ) : (
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span style={{ color: T.t3 }}>{t("budget.variance_earned_actual")}</span><span style={{ fontWeight: 800, color: (plannedTot - actualTot) >= 0 ? T.grn : T.red }}>{inr(plannedTot - actualTot)}</span></div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

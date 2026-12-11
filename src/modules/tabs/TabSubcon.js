import React, { useState, useEffect, useRef } from "react";
import PickSelect from "../../components/PickSelect";
import api, { API_BASE } from "../../config/api";
import apiCache from "../../utils/apiCache";
import SearchSelect from "../../components/SearchSelect";
import { T, localYMD } from "../shared/tokens";
import { canApproveAction, approverRolesFor } from "../../utils/approvalAuthority";
import { t, Rich } from "../../i18n";
import { can, canAny, currentUser } from "../../utils/perms";
import { StageBillGrid, StageLinesPanel, HandoverModal, BackchargeList } from "./StageBilling";
import { StatementView, ProjectStatementView, MeasureBillModal, BillMeasuresInline } from "./BillingV2";
import WoLinePicker from "./WoLinePicker";
import WoCopyPicker from "./WoCopyPicker";
import { WoSchedModal, WoSchedChip, partsBody } from "./WoSchedule";
import { ChhoteThekeRow } from "./ChhoteTheke";

function TabSubcon({ projectId, project }) {
  // Roles & Access (5 Oct 2026) — buttons usi Subcon tick se jo server
  // (routes/subcon.js) maangta hai:
  //   Create = WO / RA bill / schedule / auto-bill sweep;  Edit = WO edit,
  //   bill submit/edit, ledger me bhejna, billing method, task link;
  //   Delete = RA bill (wajah ke saath) / schedule / task unlink;
  //   Approve = RA bill + WO amendment ka Approve / Reject (+ chain ki baari);
  //   Export = WO / RA bill ka print-PDF.
  const sCreate = can("Subcon", "create");
  const sEdit = can("Subcon", "edit");
  const sDelete = can("Subcon", "delete");
  const sExport = can("Subcon", "export");
  const sApprove = can("Subcon", "approve");
  const [wos, setWos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selWo, setSelWo] = useState(null);
  const [subTab, setSubTab] = useState("wo");
  const [bills, setBills] = useState([]);
  const [summary, setSummary] = useState(null);
  const [subcons, setSubcons] = useState([]);
  const [showNewWO, setShowNewWO] = useState(false);
  const [showNewBill, setShowNewBill] = useState(false);
  const [saving, setSaving] = useState(false);
  const billSubmitRef = useRef(false);
  const [showEditWO, setShowEditWO] = useState(false);
  const [showHandover, setShowHandover] = useState(false);   // contract toota — baaki naye thekedar ko (30 Oct 2026)
  // Billing v2 (2 Nov 2026): naap se bill (Finance review) + statement ("Ye WO" / "Sab thekedar")
  const [showMeasure, setShowMeasure] = useState(false);
  const [stmtAll, setStmtAll] = useState(false);
  const [openMeasures, setOpenMeasures] = useState({});
  const [amendments, setAmendments] = useState([]);
  const [expandedBill, setExpandedBill] = useState(null);
  const [showEditBillModal, setShowEditBillModal] = useState(false);
  const [editBill, setEditBill] = useState(null);
  const [editBillSaving, setEditBillSaving] = useState(false);
  const [billItems, setBillItems] = useState({});
  const [billMat, setBillMat] = useState({});   // bill id → material katauti lines (Phase B)
  const [editMat, setEditMat] = useState({ body:null, amount:0, invalid:false });
  const [billForm, setBillForm] = useState({ bill_date: localYMD(), remark:"", items:[] });
  const [showManualRaBill, setShowManualRaBill] = useState(false);
  const [manualBillForm, setManualBillForm] = useState({ bill_date: localYMD(), remark:"", items:[{description:"",qty:"",rate:""}] });
  const [manualBillSaving, setManualBillSaving] = useState(false);
  const [manualMat, setManualMat] = useState({ body:null, amount:0, invalid:false });   // Phase B

  // ── Milestone billing (Phase 1 backend already shipped; this is the UI side) ──
  // Subcon WOs default to billing_method='manual'. Switch via the chip in the WO
  // header. milestone_rate uses per-item milestones with cum_rate; milestone_percent
  // uses WO-value stages with pct. Shares the milestone_templates store with library.
  const [woMilestones, setWoMilestones] = useState({ rate_by_item: {}, percent: [] });
  const [showSetMs, setShowSetMs]       = useState(false);
  const [msForm, setMsForm] = useState({
    kind: "rate",            // 'rate' | 'percent'
    wo_item_id: null,        // legacy single-item (kept for backward compat)
    rateMs: [{ seq: 0, name: "", cum_rate: "" }],
    pctMs:  [{ seq: 0, name: "", pct: "" }],
    pickedItemIds: [],       // multi-item picker (new Estimate-style flow)
    itemStages: {},          // { [wo_item_id]: [{seq,name,cum_rate}] }
    expandedItemId: null,
  });
  const [templates, setTemplates] = useState([]);
  const [woItemPickerOpen,   setWoItemPickerOpen]   = useState(false);
  const [woItemPickerSearch, setWoItemPickerSearch] = useState("");

  // ── Payment Schedule tab state ──────────────────────────────────────────
  const [billingLedger,      setBillingLedger]      = useState(null);
  const [ledgerLoading,      setLedgerLoading]      = useState(false);
  const [linkedTasks,        setLinkedTasks]        = useState({});   // {[ms_id]: {task_id,task_name,progress,trigger_pct,eligible}}
  const [linkedTasksLoading, setLinkedTasksLoading] = useState(false);
  const [msChooserOpen,      setMsChooserOpen]      = useState(false);
  // Task picker for linking milestones
  const [taskPickerFor,      setTaskPickerFor]      = useState(null); // ms_id being linked
  const [projectTasksSub,    setProjectTasksSub]    = useState([]);   // project task list
  const [taskPickerSearch,   setTaskPickerSearch]   = useState("");
  const [taskPickerExpSub,   setTaskPickerExpSub]   = useState({});
  const [linkTrigPct,        setLinkTrigPct]        = useState(100);
  const [linkSelTaskId,      setLinkSelTaskId]      = useState(null);
  const [linkingTask,        setLinkingTask]        = useState(false);

  const loadBillingLedger = async (woId) => {
    if (!woId) return;
    setLedgerLoading(true);
    const r = await api.get("/subcon/wo/"+woId+"/billing-ledger").catch(()=>({success:false}));
    setLedgerLoading(false);
    if (r?.success) setBillingLedger(r.data);
  };

  const loadLinkedTasksSub = async (woId) => {
    if (!woId) return;
    setLinkedTasksLoading(true);
    const r = await api.get("/subcon/wo/"+woId+"/linked-tasks").catch(()=>({success:false}));
    setLinkedTasksLoading(false);
    if (r?.success) setLinkedTasks(r.data || {});
    if (projectId) {
      api.get("/tasks?project_id="+projectId).then(r2=>{ if(r2?.success) setProjectTasksSub(r2.data||[]); }).catch(()=>{});
    }
  };

  const openTaskPickerSub = async (msId) => {
    const existing = linkedTasks[msId];
    setLinkSelTaskId(existing?.task_id || null);
    setLinkTrigPct(existing?.trigger_pct ?? 100);
    setTaskPickerSearch(""); setTaskPickerExpSub({});
    setTaskPickerFor(msId);
    const r = await api.get("/tasks?project_id="+projectId).catch(()=>({success:false}));
    if (r?.success) setProjectTasksSub(r.data || []);
  };

  const confirmLinkTaskSub = async () => {
    if (!taskPickerFor || !linkSelTaskId) return;
    setLinkingTask(true);
    const r = await api.put("/subcon/wo/"+selWo.id+"/milestones/rate/"+taskPickerFor+"/link",
      { task_id: linkSelTaskId, trigger_pct: linkTrigPct }
    ).catch(e=>({ success:false, message:e.message }));
    setLinkingTask(false);
    if (!r?.success) { alert(r?.message || "Link failed"); return; }
    setTaskPickerFor(null);
    await loadLinkedTasksSub(selWo.id);
    await loadBillingLedger(selWo.id);
  };

  const unlinkTaskSub = async (msId) => {
    if (!await window.confirmAsync(t("estimate.unlink_this_milestone_from_its_task"))) return;
    await api.del("/subcon/wo/"+selWo.id+"/milestones/rate/"+msId+"/link").catch(()=>{});
    await loadLinkedTasksSub(selWo.id);
    await loadBillingLedger(selWo.id);
  };

  const deleteRateScheduleSub = async (woItemId, desc) => {
    if (!await window.confirmAsync("Delete all milestones for \"" + desc + "\"?")) return;
    await api.del("/subcon/wo/"+selWo.id+"/milestones/rate/"+woItemId).catch(()=>{});
    await reloadWo();
  };

  const deletePercentScheduleSub = async () => {
    if (!await window.confirmAsync(t("subcon.delete_all_milestones"))) return;
    await api.del("/subcon/wo/"+selWo.id+"/milestones/percent").catch(()=>{});
    await reloadWo();
  };

  useEffect(()=>{
    loadWOs();
    api.get("/library/subcontractors").then(r=>{ if(r.success) setSubcons(r.data||[]); }).catch(()=>{});
    api.get("/subcon/milestone-templates").then(r=>{ if(r.success) setTemplates(r.data||[]); }).catch(()=>{});
  },[projectId]);

  // Auto-load billing ledger + linked tasks when Payment Schedule tab is active
  const selWoId = selWo?.id;
  useEffect(()=>{
    if (subTab === "schedule" && selWoId) {
      loadBillingLedger(selWoId);
      loadLinkedTasksSub(selWoId);
    }
  },[subTab, selWoId]); // loadBillingLedger/loadLinkedTasksSub are stable (no deps from render)

  // RA bill ka PDF (30 Oct 2026) — fetch + blob, route ko JWT chahiye (plain <a href> nahi chalta).
  const downloadRaPdf = async (billId, billNo) => {
    try {
      const token = localStorage.getItem("gb_token");
      const res = await fetch(`${API_BASE}/subcon/ra-bills/${billId}/pdf`, { headers: token ? { Authorization: "Bearer " + token } : {} });
      if (!res.ok) { alert(t("stage_billing.pdf_failed")); return; }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url; a.download = String(billNo || "RA").replace(/[/\\~]/g, "-") + ".pdf";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (_) {
      alert(t("stage_billing.pdf_failed"));
    }
  };
  const loadWOs = async () => {
    setLoading(true);
    const r = await api.get("/subcon/work-orders?project_id="+projectId).catch(()=>({success:false}));
    if(r.success) setWos(r.data||[]);
    setLoading(false);
  };

  // keepTab: a refresh after an action (approve, schedule change…) stays on
  // the tab the user is working in instead of jumping back to "Work order".
  const selectWo = async (wo, keepTab = false) => {
    setSelWo(wo); if (!keepTab) setSubTab("wo");
    setBillingLedger(null); setLinkedTasks({});
    const [bRes, sRes, aRes, mRes, dRes] = await Promise.all([
      api.get("/subcon/ra-bills?wo_id="+wo.id).catch(()=>({success:false})),
      api.get("/subcon/work-orders/"+wo.id+"/summary").catch(()=>({success:false})),
      api.get("/subcon/amendments?wo_id="+wo.id).catch(()=>({success:false})),
      api.get("/subcon/wo/"+wo.id+"/milestones").catch(()=>({success:false})),
      // Fresh WO detail so billing_method stays in sync after PUT /billing-method.
      api.get("/subcon/work-orders/"+wo.id).catch(()=>({success:false})),
    ]);
    if(bRes.success) setBills(bRes.data||[]);
    if(sRes.success) setSummary(sRes.data);
    if(aRes.success) setAmendments(aRes.data||[]);
    if(mRes.success) setWoMilestones(mRes.data || { rate_by_item:{}, percent:[] });
    if(dRes.success) setSelWo(prev => prev ? { ...prev, ...dRes.data } : prev);
  };

  const reloadWo = async () => { if (selWo) await selectWo(selWo, true); };

  // ── BILLING-METHOD SWITCH ──
  const switchBillingMethod = async (method) => {
    if (!selWo) return false;
    if (selWo.billing_method === method) return true;
    const r = await api.put("/subcon/wo/"+selWo.id+"/billing-method", { billing_method: method }).catch(()=>({success:false}));
    if (r.success) { await reloadWo(); return true; }
    alert(r.message || "Switch failed (incompatible bills?)");
    return false;
  };

  // ── SET MILESTONES / PAYMENT SCHEDULE (rate or percent) ──
  const resetMsForm = () => setMsForm({ kind:"rate", wo_item_id:null, rateMs:[{seq:0,name:"",cum_rate:""}], pctMs:[{seq:0,name:"",pct:""}], pickedItemIds:[], itemStages:{}, expandedItemId:null });

  const submitMilestones = async () => {
    if (!selWo) return;
    setSaving(true);
    let r;
    if (msForm.kind === "rate") {
      // New multi-item flow
      const items = (msForm.pickedItemIds || []).map(itemId => ({
        wo_item_id: itemId,
        milestones: (msForm.itemStages[itemId] || [])
          .filter(m => m.name && m.cum_rate)
          .map((m, i) => ({ seq: i, name: m.name, cum_rate: parseFloat(m.cum_rate) })),
      })).filter(x => x.milestones.length > 0);

      if (!items.length) { setSaving(false); return alert(t("subcon.pick_at_least_one_wo_item")); }
      if (selWo.billing_method !== "milestone_rate") {
        await api.put("/subcon/wo/"+selWo.id+"/billing-method", { billing_method: "milestone_rate" }, { timeoutMs: 30000 });
      }
      // Large WOs (10+ items) can take 20-30s on Railway DB — give 90s
      r = await api.post("/subcon/wo/"+selWo.id+"/milestones/rate", { items }, { timeoutMs: 90000 }).catch(()=>({success:false}));
    } else {
      const ms = msForm.pctMs.filter(m => m.name && m.pct)
        .map((m,i) => ({ seq:i, name:m.name, pct: parseFloat(m.pct) }));
      if (!ms.length) { setSaving(false); return alert(t("estimate.add_at_least_one_milestone")); }
      if (selWo.billing_method !== "milestone_percent") {
        await api.put("/subcon/wo/"+selWo.id+"/billing-method", { billing_method: "milestone_percent" }, { timeoutMs: 30000 });
      }
      r = await api.post("/subcon/wo/"+selWo.id+"/milestones/percent", { milestones: ms }, { timeoutMs: 30000 }).catch(()=>({success:false}));
    }
    setSaving(false);
    if (r.success) {
      setShowSetMs(false);
      resetMsForm();
      if (r.data?.warnings?.length) alert("Saved with warnings:\n" + r.data.warnings.join("\n"));
      await reloadWo();
      await loadBillingLedger(selWo.id);
    } else alert(r.message || "Failed");
  };

  // ── APPLY TEMPLATE to a WO item (template uses cum_pct × item.rate) ──
  const applyTemplateToItem = async (woItemId, templateId) => {
    const r = await api.post("/subcon/wo/"+selWo.id+"/items/"+woItemId+"/apply-template",
      { template_id: templateId }).catch(()=>({success:false}));
    if (r.success) {
      if (selWo.billing_method !== "milestone_rate") {
        await api.put("/subcon/wo/"+selWo.id+"/billing-method", { billing_method: "milestone_rate" });
      }
      await reloadWo();
    } else alert(r.message || "Apply template failed");
  };

  const fmtC = (v) => "₹"+(parseFloat(v)||0).toLocaleString("en-IN",{maximumFractionDigits:0});

  // ── NEW RA BILL SUBMIT ──
  // Branches on selWo.billing_method:
  //   manual           → existing behaviour, items map all WO items with cumulative_qty
  //   milestone_rate   → billForm.items already in {milestone_id, cumulative_qty} shape
  //   milestone_percent→ billForm.items already in {milestone_id} shape (just tick)
  // submitBill now receives full payload from NewRaBillModal
  const submitBill = async (payload) => {
    if(billSubmitRef.current) return;
    if(!selWo) return;
    billSubmitRef.current = true;
    setSaving(true);

    const postOne = (body) =>
      api.post("/subcon/ra-bills", { wo_id: selWo.id, ...body }, { timeoutMs: 60000 })
        .catch(() => ({ success: false }));

    const onSuccess = (billData) => {
      api.post("/approvals/submit", {
        module: "RA Bill",
        ref_id: billData.id,
        ref_no: billData.bill_no || "",
        title: (selWo.subcon_name||selWo.name||"") + " - RA Bill",
        amount: billData.total_amount || billData.gross_amount || 0,
        project_id: projectId,
        project_name: project?.name || "",
      }).catch(e => console.error("Approval submit:", e));
      apiCache.refreshApprovals();
    };

    let res;
    // ── Split logic — mirrors Estimate exactly ──────────────────────────
    if (payload._isSplit) {
      const { normalItems, overItems, over_bill_mode, over_bill_reason, bill_date, remark, material } = payload;
      const base = { bill_date, remark, ...(material || {}) };

      // CASE A: nothing
      if (!normalItems.length && !overItems.length) {
        setSaving(false); billSubmitRef.current = false;
        return alert(t("subcon.nothing_to_bill"));
      }
      // CASE B: only normal (no over-billing)
      if (overItems.length === 0) {
        res = await postOne({ ...base, items: normalItems });
      }
      // CASE C: only over (entire qty is beyond remaining — fully over-billed)
      else if (normalItems.length === 0) {
        if (!over_bill_mode) {
          setSaving(false); billSubmitRef.current = false;
          return alert(t("subcon.one_or_more_milestones_are_fully"));
        }
        res = await postOne({ ...base, items: overItems, over_bill_mode: 1, over_bill_reason });
      }
      // CASE D: split — normal portion first, over-bill linked second
      else {
        if (!over_bill_mode) {
          setSaving(false); billSubmitRef.current = false;
          return alert(t("subcon.some_quantities_exceed_wo_remaining_turn"));
        }
        const r1 = await postOne({ ...base, items: normalItems });
        if (!r1.success || !r1.data?.id) {
          setSaving(false); billSubmitRef.current = false;
          return alert("Normal portion save failed: " + (r1.message || "Server error"));
        }
        onSuccess(r1.data);
        res = await postOne({ ...base, items: overItems, over_bill_mode: 1, over_bill_reason, linked_bill_id: r1.data.id });
      }
    } else {
      // Simple path: manual or milestone_percent (no split needed)
      res = await postOne(payload);
    }

    setSaving(false);
    billSubmitRef.current = false;

    if(res.success){
      onSuccess(res.data);
      if (res.data?.warnings?.length) alert("Saved with warnings:\n" + res.data.warnings.join("\n"));
      setShowNewBill(false);
      setBillForm({ bill_date: localYMD(), remark:"", items:[] });
      reloadWo();
    }
    else alert(res.message||"Failed");
  };

  // ── SUBMIT MANUAL (FREE FORM) RA BILL ──────────────────────────────────
  const submitManualRaBill = async () => {
    if (!selWo) return;
    const validItems = manualBillForm.items.filter(it =>
      it.description.trim() && parseFloat(it.qty) > 0 && parseFloat(it.rate) >= 0
    );
    if (!validItems.length) return alert(t("subcon.add_at_least_one_item_with"));
    if (manualMat.invalid) return alert(t("subcon.mat_reason_needed"));
    setManualBillSaving(true);
    const res = await api.post("/subcon/ra-bills", {
      wo_id: selWo.id,
      source: "free_form",
      bill_date: manualBillForm.bill_date,
      remark: manualBillForm.remark,
      items: validItems.map(it => ({
        description: it.description.trim(),
        qty:  parseFloat(it.qty),
        rate: parseFloat(it.rate),
      })),
      ...(manualMat.body || {}),
    }).catch(() => ({ success:false }));
    setManualBillSaving(false);
    if (res.success) {
      setShowManualRaBill(false);
      setManualBillForm({ bill_date: localYMD(), remark:"", items:[{description:"",qty:"",rate:""}] });
      reloadWo();
    } else {
      alert(res.message || "Failed to save manual RA bill.");
    }
  };

  // Payments are no longer recorded here — Finance → Party Payment (bank
  // account) pays the subcon and settles against approved RA bills.

  // ── RA BILL ACTIONS ──
  // Approve / submit / "send to ledger" all come back with a server message
  // when refused (party missing, not awaiting approval…) — show it.
  const billAction = async (call) => {
    const r = await call().catch(e => ({ success:false, message:e?.message }));
    if (!r?.success) alert(r?.message || t("subcon.action_failed"));
    await reloadWo();
    return r;
  };
  const sendBillToLedger = async (b) => {
    const r = await billAction(() => api.post("/subcon/ra-bills/"+b.id+"/sync-ledger", {}));
    if (r?.success) alert(t("subcon.sent_to_ledger"));
  };

  const inpStyle = {padding:"7px 10px",borderRadius:6,border:"1.5px solid "+T.b1,fontSize:12,outline:"none",fontFamily:"inherit",width:"100%",boxSizing:"border-box"};
  const lblStyle = {fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:3};

  return (
    <div style={{display:"flex",gap:0,height:"100%",minHeight:500}}>
      {/* LEFT — WO List */}
      <div style={{width:220,borderRight:"1px solid "+T.b1,background:T.surfaceB,flexShrink:0}}>
        <div style={{padding:"10px 12px",borderBottom:"1px solid "+T.b1,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <span style={{fontSize:11,fontWeight:700,color:T.t1}}>{t("subcon.work_orders_wos", { wos: wos.length })}</span>
          {sCreate&&<button onClick={()=>setShowNewWO(true)} style={{background:T.blu,color:"white",border:"none",borderRadius:5,padding:"4px 8px",fontSize:10,fontWeight:700,cursor:"pointer"}}>{t("subcon.new")}</button>}
        </div>
        {/* Chhote theke (RKU-003) — WO ka halka roop; bade WO ki is list me nahi aate */}
        <ChhoteThekeRow projectId={projectId} project={project}/>
        {loading&&<div style={{textAlign:"center",padding:"60px 0",color:T.t4}}><div style={{width:28,height:28,border:"3px solid #E2E8F0",borderTopColor:"#3B82F6",borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 12px"}}></div>{t("common.loading")}</div>}
        {!loading&&wos.length===0&&<div style={{padding:"24px 12px",textAlign:"center",color:T.t4,fontSize:12}}>{t("subcon.no_work_orders_yet")}</div>}
        {wos.map(wo=>{
          const isSel=selWo?.id===wo.id;
          const stC=wo.status==="Active"?T.grn:wo.status==="Completed"?T.blu:T.t4;
          return(
            <div key={wo.id} onClick={()=>selectWo(wo)}
              style={{padding:"10px 12px",cursor:"pointer",borderBottom:"1px solid "+T.b1,background:isSel?"#EFF6FF":T.surfaceB,borderLeft:isSel?"3px solid "+T.blu:"3px solid transparent"}}>
              <div style={{fontSize:12,fontWeight:700,color:isSel?T.blu:T.t1,marginBottom:2}}>{wo.subcon_name}</div>
              <div style={{fontSize:10,color:T.t4,marginBottom:4}}>{wo.subcon_category||t("subcon.civil")}</div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span style={{fontSize:10,fontWeight:700,color:T.grn}}>{fmtC(wo.total_value)}</span>
                <span style={{fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:3,background:stC+"22",color:stC}}>{wo.status}</span>
              </div>
              {wo.bill_count>0&&<div style={{fontSize:9.5,color:T.t4,marginTop:3}}>{wo.bill_count} bill{wo.bill_count>1?"s":""}</div>}
              {/* Banate waqt ka rate / qty approval baaki — tab tak bill nahi (23 Nov 2026) */}
              {wo.create_approval_pending ? <div style={{fontSize:9.5,color:T.amb,fontWeight:700,marginTop:3}}>{t("subcon.wo_list_appr_baaki")}</div> : null}
            </div>
          );
        })}
      </div>

      {/* RIGHT — WO Detail */}
      <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column"}}>
        {!selWo&&(
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100%",color:T.t4,flexDirection:"column",gap:8}}>
            <svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth={1.5}><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
            <div style={{fontSize:13,color:T.t3}}>{t("subcon.select_a_work_order")}</div>
          </div>
        )}

        {selWo&&(<>
          {/* Header */}
          <div style={{padding:"12px 16px",borderBottom:"1px solid "+T.b1,background:"#0F172A",flexShrink:0}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
              <div>
                <div style={{fontSize:15,fontWeight:700,color:"white"}}>{selWo.subcon_name}</div>
                <div style={{fontSize:11,color:"rgba(255,255,255,0.5)",marginTop:2,display:"flex",alignItems:"center",gap:8}}>
                  <span>{selWo.description||selWo.subcon_category}</span>
                  {/* Billing-method chip — drives which UI the New RA Bill modal renders. */}
                  <span style={{
                    background: selWo.billing_method==="manual" ? "rgba(148,163,184,0.2)"
                              : selWo.billing_method==="milestone_rate" ? "rgba(96,165,250,0.2)"
                              : "rgba(167,139,250,0.2)",
                    color: selWo.billing_method==="manual" ? "#CBD5E1"
                         : selWo.billing_method==="milestone_rate" ? "#60A5FA"
                         : "#A78BFA",
                    padding:"1px 8px", borderRadius:4, fontWeight:700, fontSize:10,
                  }}>
                    {selWo.billing_method==="milestone_rate" ? t("subcon.milestone_rate")
                      : selWo.billing_method==="milestone_percent" ? t("subcon.milestone")
                      : t("subcon.manual_billing")}
                  </span>
                </div>
              </div>
              <div style={{display:"flex",gap:14,alignItems:"center",flexWrap:"wrap",justifyContent:"flex-end",rowGap:6}}>
                {/* Billed = approved bills only; Paid = settled in Finance;
                    Payable = approved net + SD/TDS released − paid. */}
                {summary&&[
                  {l:t("subcon.wo_value"),v:fmtC(summary.wo_value),c:"#94A3B8",tip:t("subcon.tip_wo_value",{amount:fmtC(summary.remaining_to_bill)})},
                  {l:t("common.billed"),v:fmtC(summary.total_billed),c:"#60A5FA",tip:t("subcon.tip_billed",{amount:fmtC(summary.pending_billed)})},
                  {l:t("common.paid"),v:fmtC(summary.total_paid),c:"#4ADE80",tip:t("subcon.tip_paid")},
                  {l:t("subcon.payable"),v:fmtC(summary.payable ?? summary.balance),c:"#F87171",tip:t("subcon.tip_payable")},
                  {l:t("subcon.sd_held"),v:fmtC(summary.sd_held ?? summary.retention_held),c:"#FCD34D",tip:t("subcon.tip_sd_held")},
                  {l:t("subcon.tds_held"),v:fmtC(summary.tds_held),c:"#FDBA74",tip:t("subcon.tip_tds_held")},
                ].map(s=>(
                  <div key={s.l} title={s.tip} style={{textAlign:"right",cursor:"help"}}>
                    <div style={{fontSize:9,color:"rgba(255,255,255,0.4)",textTransform:"uppercase"}}>{s.l}</div>
                    <div style={{fontSize:13,fontWeight:800,color:s.c}}>{s.v}</div>
                  </div>
                ))}
                {/* WO "Edit" asal me amendment banata hai (POST …/amendment = Subcon CREATE) */}
                {sCreate&&<button onClick={()=>setShowEditWO(true)}
                  style={{background:"rgba(255,255,255,0.1)",border:"1px solid rgba(255,255,255,0.2)",color:"white",borderRadius:6,padding:"5px 12px",fontSize:11,fontWeight:600,cursor:"pointer",flexShrink:0}}>
                 {t("common.edit")}
                </button>}
                {/* Contract toota — WO band, baaki line naye thekedar ko (Subcon APPROVE, sirf line-wise WO) */}
                {sApprove&&(!selWo.billing_method||selWo.billing_method==="manual")&&selWo.status!=="Closed"&&<button onClick={()=>setShowHandover(true)}
                  style={{background:"rgba(220,38,38,0.18)",border:"1px solid rgba(254,202,202,0.5)",color:"#FECACA",borderRadius:6,padding:"5px 12px",fontSize:11,fontWeight:600,cursor:"pointer",flexShrink:0}}>
                 {t("stage_billing.handover_btn")}
                </button>}
              </div>
            </div>
          </div>

          {/* Sub Tabs */}
          <div style={{display:"flex",borderBottom:"1px solid "+T.b1,background:T.surfaceB,flexShrink:0,alignItems:"center"}}>
            {[
              {id:"wo",label:t("subcon.work_order")},
              {id:"schedule",label:t("stage_billing.tab_stages")},
              {id:"bills",label:t("subcon.ra_bills_length", { length: bills.length })},
              {id:"stmt",label:t("stage_billing.tab_statement")},
              {id:"pay",label:t("common.payments")},
              {id:"amend",label:"Amendments"+(amendments.filter(a=>a.status==="Pending").length>0 ? ` 🔴${amendments.filter(a=>a.status==="Pending").length}` : ` (${amendments.length})`)},
            ].map(t=>(
              <button key={t.id} onClick={()=>setSubTab(t.id)}
                style={{padding:"8px 16px",border:"none",background:"transparent",color:subTab===t.id?T.blu:T.t3,fontSize:12,fontWeight:subTab===t.id?700:400,cursor:"pointer",borderBottom:subTab===t.id?"2px solid "+T.blu:"2px solid transparent"}}>
                {t.label}
              </button>
            ))}
            <div style={{flex:1}}/>
            {/* Payment Schedule tab toolbar — mirrors Estimate */}
            {subTab==="schedule" && (<>
              {selWo?.billing_method === "milestone_rate" && (
                <button onClick={async()=>{
                    await loadLinkedTasksSub(selWo.id);
                    if (selWo.auto_bill_on_complete && sCreate) {
                      const sw = await api.post("/subcon/wo/"+selWo.id+"/auto-bill-sweep").catch(()=>({success:false}));
                      if (sw?.success && sw.data?.created?.length > 0) {
                        alert(sw.data.created.length + " draft RA bill(s) created for eligible milestones. Review in RA Bills tab.");
                        await reloadWo();
                      }
                    }
                  }}
                  disabled={linkedTasksLoading}
                  style={{background:"white",color:T.t3,border:"1px solid "+T.b1,borderRadius:14,padding:"4px 10px",fontSize:10.5,fontWeight:600,cursor:linkedTasksLoading?"default":"pointer",display:"flex",alignItems:"center",gap:4,marginRight:4}}>
                  {linkedTasksLoading ? t("estimate.refreshing") : t("estimate.refresh_progress")}
                </button>
              )}
              {sEdit&&<button onClick={async()=>{
                  const next = !selWo.auto_bill_on_complete;
                  if (next && !await window.confirmAsync(
                    t("subcon.turn_on_auto_billing_when_a")
                  )) return;
                  const r = await api.patch("/subcon/wo/"+selWo.id+"/auto-bill", { enabled: next }).catch(()=>({success:false}));
                  if (!r?.success) { alert(r?.message || "Failed"); return; }
                  setSelWo(p => p ? { ...p, auto_bill_on_complete: next ? 1 : 0 } : p);
                  if (next && sCreate) {
                    const sw = await api.post("/subcon/wo/"+selWo.id+"/auto-bill-sweep").catch(()=>({success:false}));
                    if (sw?.success && sw.data?.created?.length > 0) {
                      alert("Auto-billing ON.\n\n" + sw.data.created.length + " draft RA bill(s) created for already-eligible milestones.");
                      await reloadWo();
                    }
                  }
                }}
                style={{
                  background: selWo?.auto_bill_on_complete ? "#DCFCE7" : T.surfaceB,
                  color:      selWo?.auto_bill_on_complete ? "#15803D" : T.t3,
                  border:"1px solid " + (selWo?.auto_bill_on_complete ? "#86EFAC" : T.b1),
                  borderRadius:14,padding:"4px 10px",fontSize:10.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",gap:5,marginRight:4,
                }}>{t("subcon.auto_bill_selwo", { selWo: selWo?.auto_bill_on_complete ? "ON" : "OFF" })}</button>}
              {(sCreate||sEdit)&&selWo?.billing_method&&selWo.billing_method!=="manual"&&<div style={{position:"relative",marginRight:8}}>
                <button onClick={()=>setMsChooserOpen(o=>!o)}
                  style={{background:T.bluL,color:T.blu,border:"1px solid "+T.bluM,borderRadius:5,padding:"5px 10px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                 {t("estimate.set_schedule")}
                </button>
                {msChooserOpen && (<>
                  <div onClick={()=>setMsChooserOpen(false)} style={{position:"fixed",inset:0,zIndex:200}}/>
                  <div style={{position:"absolute",top:30,right:0,width:270,background:"white",border:"1px solid "+T.b1,borderRadius:8,boxShadow:"0 12px 32px rgba(0,0,0,0.18)",zIndex:201,overflow:"hidden"}}>
                    <div style={{padding:"8px 12px",fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",borderBottom:"1px solid "+T.b1,background:T.surfaceB}}>
                     {t("estimate.choose_billing_mode")}
                    </div>
                    {sCreate&&(sEdit||selWo.billing_method==="milestone_rate")&&<div onClick={()=>{ setMsForm(p=>({...p,kind:"rate",wo_item_id:null})); setShowSetMs(true); setMsChooserOpen(false); }}
                      style={{padding:"10px 12px",cursor:"pointer",borderBottom:"1px solid "+T.b1}}
                      onMouseEnter={e=>e.currentTarget.style.background="#EFF6FF"} onMouseLeave={e=>e.currentTarget.style.background="white"}>
                      <div style={{fontSize:12,fontWeight:700,color:T.t1}}>{t("estimate.item_wise")}</div>
                      <div style={{fontSize:10.5,color:T.t3,marginTop:2}}>{t("subcon.define_billing_stages_per_wo_item")}</div>
                    </div>}
                    {sCreate&&(sEdit||selWo.billing_method==="milestone_percent")&&<div onClick={()=>{ setMsForm(p=>({...p,kind:"percent"})); setShowSetMs(true); setMsChooserOpen(false); }}
                      style={{padding:"10px 12px",cursor:"pointer",borderBottom:"1px solid "+T.b1}}
                      onMouseEnter={e=>e.currentTarget.style.background="#EFF6FF"} onMouseLeave={e=>e.currentTarget.style.background="white"}>
                      <div style={{fontSize:12,fontWeight:700,color:T.t1}}>{t("subcon.of_wo_value")}</div>
                      <div style={{fontSize:10.5,color:T.t3,marginTop:2}}>{t("subcon.define_milestones_as_of_total_wo")}</div>
                    </div>}
                    {sEdit&&<div onClick={async()=>{
                        setMsChooserOpen(false);
                        // Already manual: earlier this click silently did nothing.
                        // Manual has no stages to set — say how to bill and go there.
                        if (!selWo.billing_method || selWo.billing_method==="manual") {
                          alert(t("subcon.manual_already_on"));
                          setSubTab("bills");
                          return;
                        }
                        if(!await window.confirmAsync(t("subcon.switch_to_manual_mode"))) return;
                        const ok = await switchBillingMethod("manual");
                        if (ok) { alert(t("subcon.switched_to_manual")); setSubTab("bills"); }
                      }}
                      style={{padding:"10px 12px",cursor:"pointer"}}
                      onMouseEnter={e=>e.currentTarget.style.background="#FAF5FF"} onMouseLeave={e=>e.currentTarget.style.background="white"}>
                      <div style={{fontSize:12,fontWeight:700,color:T.t1}}>{t("subcon.manual_cumulative")}</div>
                      <div style={{fontSize:10.5,color:T.t3,marginTop:2}}>{t("subcon.no_preset_stages_bill_cumulative_qty")}</div>
                    </div>}
                  </div>
                </>)}
              </div>}
            </>)}
          </div>

          {/* Tab Content */}
          <div style={{flex:1,overflowY:"auto",padding:"14px 16px"}}>
            {/* WORK ORDER TAB */}
            {subTab==="wo"&&(
              <div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                  <div style={{fontSize:11,fontWeight:700,color:T.t2}}>{t("subcon.retention_retention_pct_tds_tds_pct", { retention_pct: selWo.retention_pct, tds_pct: selWo.tds_pct })}</div>
                  <span style={{fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:4,background:T.grnL,color:T.grn}}>{t("subcon.total_fmtc", { fmtC: fmtC(selWo.total_value) })}</span>
                </div>
                {/* Client estimate ki qty amendment se badli — WO line par sujhaav (rate kabhi nahi chhuti; D2, 2 Nov 2026) */}
                {(selWo.qty_hints||[]).length>0&&(
                  <div style={{padding:"8px 12px",marginBottom:10,borderRadius:8,background:T.ambL,border:"1px solid "+T.amb,fontSize:11.5,color:T.amb,lineHeight:1.5}}>
                    <b>{t("stage_billing.qty_hint_title")}</b>
                    {selWo.qty_hints.map(h=>(
                      <div key={h.wo_item_id}>{t("stage_billing.qty_hint_line",{est:h.estimate_no||"",client:h.client_qty,wo:h.wo_qty,unit:h.unit||""})}</div>
                    ))}
                    {sCreate&&<button onClick={()=>setShowEditWO(true)} style={{marginTop:6,padding:"4px 10px",borderRadius:6,border:"1px solid "+T.amb,background:T.surface,color:T.amb,fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("stage_billing.qty_hint_btn")}</button>}
                  </div>
                )}
                {/* Material kiska + Diya / Kat chuka / Baaki katna (Phase B) */}
                <WoMaterialCard key={selWo.id+":"+bills.length} wo={selWo} canEdit={sEdit} fmtC={fmtC} onModeChanged={reloadWo}/>
                {/* WO items table - load from API */}
                <WoItemsTable woId={selWo.id} fmtC={fmtC}/>
              </div>
            )}

            {/* PAYMENT SCHEDULE TAB */}
            {subTab==="schedule"&&(
              <div>
                {/* Manual billing message */}
                {(!selWo.billing_method || selWo.billing_method==="manual") && (<>
                  {/* Stage billing (30 Oct 2026): line-wise WO par bill seedha line par — line ka task, pehle bill ho chuka, had */}
                  <div style={{padding:"10px 14px",marginBottom:10,color:T.t3,background:T.surface,border:"1px dashed "+T.b1,borderRadius:8,fontSize:11.5,lineHeight:1.5}}>
                    {t("stage_billing.manual_notice_wo")} {t("stage_billing.manual_notice_wo_naap")}
                  </div>
                  <StageLinesPanel key={selWo.id} kind="wo" id={selWo.id} canEdit={sEdit} canApprove={sApprove} />
                </>)}

                {/* RATE-BASED milestones: Section → Item → Milestones */}
                {selWo.billing_method==="milestone_rate" && (() => {
                  // Build set of items that have milestones
                  const itemsWithMs = new Set(
                    Object.entries(woMilestones.rate_by_item || {})
                      .filter(([,ms]) => ms && ms.length)
                      .map(([id]) => parseInt(id))
                  );
                  if (!itemsWithMs.size) return (
                    <div style={{padding:"24px",textAlign:"center",color:T.t3,background:T.surface,border:"1px dashed "+T.b1,borderRadius:8}}>
                      <div style={{fontSize:12}}>{t("subcon.no_milestones_set_yet_click")} <b>{t("subcon.set_schedule_item_wise")}</b> {t("subcon.to_add_stages")}</div>
                    </div>
                  );

                  // Build itemId → item lookup from billing ledger
                  const ledgerItems = {};
                  if (billingLedger?.mode === "milestone_rate") {
                    for (const it of (billingLedger.items || [])) ledgerItems[it.item_id] = it;
                  }
                  const ledgerByMsId = {};
                  if (billingLedger?.mode === "milestone_rate") {
                    for (const it of (billingLedger.items || [])) {
                      for (const m of (it.milestones || [])) ledgerByMsId[m.milestone_id] = m;
                    }
                  }

                  // ── ITEM CARD (shared renderer) ──────────────────────────────
                  const renderItemCard = (item_id, ms) => {
                    const ledItem   = ledgerItems[item_id] || null;
                    const boqQty    = ledItem ? Number(ledItem.item_qty)       : 0;
                    const boqRate   = ledItem ? Number(ledItem.item_rate)      : (ms[0] ? Number(ms[0].cum_rate) : 0);
                    const boqValue  = boqQty * boqRate;
                    const billedQty = ledItem ? Number(ledItem.total_billed)   : 0;
                    const remainQty = ledItem ? Number(ledItem.total_remaining): boqQty;
                    const billedVal = billedQty * boqRate;
                    const remainVal = remainQty * boqRate;
                    const pctBilled = boqQty > 0 ? Math.min(100, billedQty / boqQty * 100) : 0;
                    const isFull    = pctBilled >= 99.99;
                    const itemDesc  = ledItem?.description || ("Item #" + item_id);
                    return (
                      <div key={item_id} style={{marginBottom:10,background:T.surface,border:"1px solid "+T.b1,borderRadius:8,overflow:"hidden"}}>
                        {/* Item header */}
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 14px",background:T.surfaceB,borderBottom:"1px solid "+T.b1}}>
                          <div>
                            <span style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{itemDesc}</span>
                            {boqQty > 0 && <span style={{fontSize:10.5,color:T.t4,marginLeft:8}}>{t("subcon.boqqty_leditem_fmtc_unit_fmtc2", { boqQty, ledItem: ledItem?.unit||"", fmtC: fmtC(boqRate), fmtC2: fmtC(boqValue) })}</span>}
                          </div>
                          <div style={{display:"flex",gap:5}}>
                            {sCreate&&<button onClick={()=>{ setMsForm(p=>({...p,kind:"rate",wo_item_id:item_id})); setShowSetMs(true); }} title={t("estimate.edit_schedule")}
                              style={{background:"white",border:"1px solid "+T.b1,color:T.t2,borderRadius:5,width:24,height:24,fontSize:11,cursor:"pointer",lineHeight:1}}>✎</button>}
                            {sDelete&&<button onClick={()=>deleteRateScheduleSub(item_id, itemDesc)} title={t("common.delete")}
                              style={{background:T.redL,border:"1px solid "+T.redM,color:T.red,borderRadius:5,width:24,height:24,fontSize:11,cursor:"pointer",lineHeight:1}}>🗑</button>}
                          </div>
                        </div>
                        {/* Billed / Remaining progress */}
                        {ledItem && (
                          <div style={{padding:"8px 14px",background:T.surfaceB,borderBottom:"1px solid "+T.b1}}>
                            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:6}}>
                              {[
                                {l:t("subcon.total_wo"),v:`${boqQty} ${ledItem.unit||""}`,v2:fmtC(boqValue),  c:T.t1},
                                {l:t("common.billed"),    v:`${billedQty} ${ledItem.unit||""}`,v2:fmtC(billedVal),c:billedQty>0?T.amb:T.t4},
                                {l:t("estimate.remaining"), v:`${remainQty} ${ledItem.unit||""}`,v2:fmtC(remainVal),c:remainQty>0?T.grn:T.t4},
                              ].map(s=>(
                                <div key={s.l}>
                                  <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px"}}>{s.l}</div>
                                  <div style={{fontSize:12,fontWeight:700,color:s.c}}>{s.v}</div>
                                  <div style={{fontSize:10.5,color:s.c}}>{s.v2}</div>
                                </div>
                              ))}
                            </div>
                            <div style={{display:"flex",alignItems:"center",gap:8}}>
                              <div style={{flex:1,height:5,background:T.b1,borderRadius:3,overflow:"hidden"}}>
                                <div style={{width:pctBilled+"%",height:"100%",background:isFull?T.amb:(pctBilled>=50?T.blu:T.grn),transition:"width .3s"}}/>
                              </div>
                              <span style={{fontSize:10.5,fontWeight:700,color:isFull?T.amb:T.t3,minWidth:42,textAlign:"right"}}>
                                {isFull ? t("estimate.full") : pctBilled.toFixed(0)+"%"}
                              </span>
                            </div>
                          </div>
                        )}
                        {/* Milestone rows */}
                        <div style={{padding:"0 14px 8px"}}>
                          <div style={{display:"grid",gridTemplateColumns:"26px 1fr 70px 80px 100px",gap:6,padding:"6px 0 4px",borderBottom:"1px solid "+T.b1}}>
                            {["#","Stage","Qty","Rate","Bill Value"].map((h,i)=>(
                              <span key={h} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:i>=2?"right":"left"}}>{h}</span>
                            ))}
                          </div>
                          {ms.map(m=>{
                            const mLed    = ledgerByMsId[m.id] || null;
                            const mBill   = mLed ? Number(mLed.billed_qty)    : 0;
                            const mRem    = mLed ? Number(mLed.remaining_qty) : 0;
                            const mSt     = mLed?.status || "pending";
                            const linked  = linkedTasks[m.id];
                            const mQty    = boqQty;
                            const mRate   = Number(m.inc_rate) || 0;
                            const billVal = mQty * mRate;
                            return (
                              <div key={m.id} style={{padding:"5px 0",borderBottom:"1px solid "+T.b1}}>
                                <div style={{display:"grid",gridTemplateColumns:"26px 1fr 70px 80px 100px",gap:6,alignItems:"center"}}>
                                  <span style={{color:T.t4,fontSize:12}}>{(m.seq||0)+1}</span>
                                  <span style={{color:T.t1,fontWeight:600,fontSize:12}}>{m.name}</span>
                                  <span style={{color:T.t2,textAlign:"right",fontSize:11}}>{mQty}</span>
                                  <span style={{color:T.t2,textAlign:"right",fontSize:11}}>{fmtC(mRate)}</span>
                                  <span style={{color:T.grn,textAlign:"right",fontWeight:700,fontSize:11}}>{fmtC(billVal)}</span>
                                </div>
                                {mLed && mBill > 0 && (
                                  <div style={{paddingLeft:26,paddingTop:2,display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
                                    <span style={{padding:"1px 7px",fontSize:10,fontWeight:700,borderRadius:10,
                                      background:mSt==="fully_billed"?"#FEF3C7":T.grnL,
                                      color:mSt==="fully_billed"?"#92400E":T.grn,
                                      border:"1px solid "+(mSt==="fully_billed"?"#FCD34D":T.grnM)}}>
                                      {mSt==="fully_billed"?t("estimate.fully_billed"):"PARTIAL"}
                                    </span>
                                    <span style={{fontSize:10.5,color:T.t3}}>{t("common.billed")} <b style={{color:T.amb}}>{mBill}</b> = <b style={{color:T.amb}}>{fmtC(mBill*mRate)}</b></span>
                                    {mRem>0&&<span style={{fontSize:10.5,color:T.t3}}>{t("subcon.remaining")} <b style={{color:T.grn}}>{mRem}</b> = <b style={{color:T.grn}}>{fmtC(mRem*mRate)}</b></span>}
                                  </div>
                                )}
                                <div style={{paddingLeft:26,paddingTop:4,paddingBottom:2,display:"flex",alignItems:"center",gap:8}}>
                                  {linked ? (<>
                                    <span style={{display:"inline-flex",alignItems:"center",gap:5,padding:"3px 8px",borderRadius:14,
                                      background:linked.eligible?"#DCFCE7":T.bluL,
                                      border:"1px solid "+(linked.eligible?"#86EFAC":T.bluM),
                                      fontSize:10.5,fontWeight:600,color:linked.eligible?"#15803D":T.blu}}>
                                      🔗 {linked.task_name}
                                      <span style={{color:linked.eligible?"#15803D":T.t3,fontWeight:500}}>{t("subcon.progress_trigger_trigger_pct", { progress: linked.progress, trigger_pct: linked.trigger_pct })}</span>
                                      {linked.eligible&&<span style={{fontSize:10}}>{t("estimate.ready_to_bill")}</span>}
                                    </span>
                                    {sEdit&&<button onClick={()=>openTaskPickerSub(m.id)} style={{background:"none",border:"none",color:T.t3,fontSize:11,cursor:"pointer",padding:"0 4px"}}>✎</button>}
                                    {sDelete&&<button onClick={()=>unlinkTaskSub(m.id)} style={{background:"none",border:"none",color:T.red,fontSize:12,cursor:"pointer",padding:"0 4px"}}>×</button>}
                                  </>) : sEdit&&(
                                    <button onClick={()=>openTaskPickerSub(m.id)}
                                      style={{background:"transparent",border:"1px dashed "+T.b1,color:T.t3,borderRadius:14,padding:"3px 10px",fontSize:10.5,fontWeight:600,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:4}}>
                                     {t("estimate.link_to_task")}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  };

                  // ── SECTION-GROUPED RENDER (mirrors Estimate hierarchy) ───────
                  // Build sections from selWo.sections (same structure WO detail returns)
                  const woSections = selWo.sections || [];
                  const woUnsectioned = (selWo.unsectioned || []).filter(it => itemsWithMs.has(it.id));

                  // Any section that has at least one item with milestones
                  const sectionsToRender = woSections
                    .map(sec => ({
                      ...sec,
                      _msItems: (sec.items || []).filter(it => itemsWithMs.has(it.id)),
                    }))
                    .filter(sec => sec._msItems.length > 0);

                  // If no sections structure (all unsectioned), fall back to flat render
                  if (!sectionsToRender.length && !woUnsectioned.length) {
                    // Fallback: render from rate_by_item map directly
                    return Object.entries(woMilestones.rate_by_item || {})
                      .filter(([,ms]) => ms && ms.length)
                      .map(([itemId, ms]) => renderItemCard(parseInt(itemId), ms));
                  }

                  return (<>
                    {sectionsToRender.map(sec => {
                      // Section-level totals from ledger
                      const secTotal = sec._msItems.reduce((s, it) => {
                        const l = ledgerItems[it.id];
                        return s + (l ? Number(l.item_qty) * Number(l.item_rate) : 0);
                      }, 0);
                      return (
                        <div key={sec.id || sec.title} style={{marginBottom:16}}>
                          {/* Section header — blue, same as Estimate */}
                          <div style={{
                            padding:"8px 14px",
                            background:"#1E3A5F",
                            borderRadius:"6px 6px 0 0",
                            display:"flex",justifyContent:"space-between",alignItems:"center",
                            marginBottom:0,
                          }}>
                            <span style={{fontSize:12,fontWeight:700,color:"white",textTransform:"uppercase",letterSpacing:".5px"}}>
                              {sec.title}
                            </span>
                            {secTotal > 0 && (
                              <span style={{fontSize:12,fontWeight:700,color:"#93C5FD"}}>{fmtC(secTotal)}</span>
                            )}
                          </div>
                          {/* Items in this section */}
                          <div style={{border:"1px solid #BFDBFE",borderTop:"none",borderRadius:"0 0 6px 6px",overflow:"hidden",padding:"10px 10px 4px"}}>
                            {sec._msItems.map(it => {
                              const ms = woMilestones.rate_by_item[it.id] || [];
                              return renderItemCard(it.id, ms);
                            })}
                          </div>
                        </div>
                      );
                    })}
                    {/* Unsectioned items */}
                    {woUnsectioned.length > 0 && (
                      <div style={{marginBottom:16}}>
                        <div style={{padding:"8px 14px",background:T.slt,borderRadius:"6px 6px 0 0",display:"flex",justifyContent:"space-between"}}>
                          <span style={{fontSize:12,fontWeight:700,color:"white",textTransform:"uppercase",letterSpacing:".5px"}}>{t("subcon.other_items")}</span>
                        </div>
                        <div style={{border:"1px solid "+T.b1,borderTop:"none",borderRadius:"0 0 6px 6px",padding:"10px 10px 4px"}}>
                          {woUnsectioned.map(it => renderItemCard(it.id, woMilestones.rate_by_item[it.id]||[]))}
                        </div>
                      </div>
                    )}
                  </>);
                })()}

                {/* PERCENT milestones */}
                {selWo.billing_method==="milestone_percent" && (
                  <div style={{background:T.surface,border:"1px solid "+T.b1,borderRadius:8,padding:"12px 14px"}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                      <div style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{t("subcon.payment_milestones_of_wo_value")}</div>
                      {woMilestones.percent.length > 0 && (
                        <div style={{display:"flex",gap:5}}>
                          {sCreate&&<button onClick={()=>{ setMsForm(p=>({...p,kind:"percent"})); setShowSetMs(true); }} title={t("common.edit_2")}
                            style={{background:"white",border:"1px solid "+T.b1,color:T.t2,borderRadius:5,width:26,height:26,fontSize:12,cursor:"pointer",lineHeight:1}}>✎</button>}
                          {sDelete&&<button onClick={deletePercentScheduleSub} title={t("common.delete")}
                            style={{background:T.redL,border:"1px solid "+T.redM,color:T.red,borderRadius:5,width:26,height:26,fontSize:12,cursor:"pointer",lineHeight:1}}>🗑</button>}
                        </div>
                      )}
                    </div>
                    {woMilestones.percent.length === 0 && <div style={{fontSize:11.5,color:T.t4,fontStyle:"italic"}}>{t("subcon.no_milestones_set_use_set_schedule")}</div>}
                    {woMilestones.percent.length > 0 && (
                      <div style={{display:"grid",gridTemplateColumns:"30px 1fr 80px 130px",gap:6,padding:"4px 0",borderBottom:"1px solid "+T.b1,marginBottom:4}}>
                        {["#","Milestone","%","Amount"].map(h=><span key={h} style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{h}</span>)}
                      </div>
                    )}
                    {woMilestones.percent.map(m=>{
                      const mLed = billingLedger?.mode==="milestone_percent"
                        ? (billingLedger.stages||[]).find(s=>s.milestone_id===m.id) : null;
                      const billAmt = mLed ? Number(mLed.billed_amount) : 0;
                      const remAmt  = mLed ? Number(mLed.remaining_amount) : Number(m.amount)||0;
                      const mSt     = mLed?.status || "pending";
                      return (
                        <div key={m.id} style={{padding:"6px 0",borderBottom:"1px solid "+T.b1}}>
                          <div style={{display:"grid",gridTemplateColumns:"30px 1fr 80px 130px",gap:6,fontSize:12,alignItems:"center"}}>
                            <span style={{color:T.t4}}>{(m.seq||0)+1}</span>
                            <span style={{color:T.t1}}>{m.name}</span>
                            <span style={{color:T.t2,textAlign:"right",paddingRight:8}}>{parseFloat(m.pct)}%</span>
                            <span style={{color:T.grn,textAlign:"right",fontWeight:600}}>{fmtC(m.amount)}</span>
                          </div>
                          {mLed && billAmt > 0 && (
                            <div style={{paddingLeft:30,paddingTop:2,display:"flex",gap:8,alignItems:"center"}}>
                              <span style={{padding:"1px 7px",fontSize:10,fontWeight:700,borderRadius:10,
                                background:mSt==="fully_billed"?"#FEF3C7":T.grnL,
                                color:mSt==="fully_billed"?"#92400E":T.grn,
                                border:"1px solid "+(mSt==="fully_billed"?"#FCD34D":T.grnM)}}>
                                {mSt==="fully_billed"?t("estimate.fully_billed"):"PARTIAL"}
                              </span>
                              <span style={{fontSize:10.5,color:T.t3}}><Rich k="subcon.billed_fmtc" params={{ fmtC: fmtC(billAmt) }} />{remAmt>0 && <> {t("subcon.remaining")} <b style={{color:T.grn}}>{fmtC(remAmt)}</b></>}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* RA BILLS TAB */}
            {subTab==="bills"&&(
              <div>
                {/* Katauti — subcon ki galti ka dobara kaam (31 Oct 2026): baaki + kis bill me lagi */}
                <BackchargeList key={selWo.id} woId={selWo.id} canApprove={sApprove} />
                {sCreate&&<div style={{display:"flex",justifyContent:"flex-end",gap:8,marginBottom:12,flexWrap:"wrap"}}>
                  {(!selWo.billing_method||selWo.billing_method==="manual")&&selWo.status!=="Closed"&&(
                    <button onClick={()=>setShowMeasure(true)} title={t("stage_billing.naap_btn_tip")}
                      style={{background:T.bluL,color:T.blu,border:"1px solid "+T.blu,borderRadius:6,padding:"7px 14px",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                     {t("stage_billing.naap_btn")}
                    </button>
                  )}
                  <button onClick={()=>{setManualBillForm({bill_date:localYMD(),remark:"",items:[{description:"",qty:"",rate:""}]});setShowManualRaBill(true);}}
                    style={{background:"white",color:"#7C3AED",border:"2px dashed #7C3AED",borderRadius:6,padding:"7px 14px",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                   {t("subcon.manual_bill")}
                  </button>
                  <button onClick={()=>setShowNewBill(true)}
                    style={{background:T.blu,color:"white",border:"none",borderRadius:6,padding:"7px 14px",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                   {t("subcon.new_ra_bill")}
                  </button>
                </div>}
                {bills.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("subcon.no_bills_raised_yet")}</div>}
                {bills.map(b=>{
                  const stC=b.status==="Paid"?T.grn:b.status==="Approved"?T.blu:b.status==="Submitted"?T.amb:b.status==="Draft"?"#7C3AED":T.t4;
                  const isAutoDraft = b.source==="auto" && b.status==="Draft";
                  return(
                    <div key={b.id} style={{background:T.surface,border:isAutoDraft?"1.5px solid #C4B5FD":"1px solid "+T.b1,borderRadius:8,padding:"12px 14px",marginBottom:8,borderLeft:"3px solid "+stC}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                        <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
                          <span style={{fontSize:13,fontWeight:700,color:T.t1}}>{b.bill_no}</span>
                          {b.source==="auto" && <span style={{fontSize:9.5,fontWeight:700,padding:"2px 6px",borderRadius:3,background:"#EDE9FE",color:"#6D28D9",border:"1px solid #C4B5FD"}}>{t("estimate.auto")}</span>}
                          {b.source==="free_form" && <span style={{fontSize:9.5,fontWeight:700,padding:"2px 6px",borderRadius:3,background:"#F3E8FF",color:"#7C3AED",border:"1px solid #C4B5FD"}}>{t("subcon.manual")}</span>}
                          {b.source==="measure" && <span style={{fontSize:9.5,fontWeight:700,padding:"2px 6px",borderRadius:3,background:T.bluL,color:T.blu,border:"1px solid "+T.blu}}>{t("stage_billing.naap_chip")}{b.upto_date?" · "+t("stage_billing.st_upto",{d:new Date(String(b.upto_date).slice(0,10)+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short"})}):""}</span>}
                          {b.over_bill_mode==1 && <span title={b.over_bill_reason||t("subcon.over_bill_ra_bill")} style={{fontSize:9.5,fontWeight:700,padding:"2px 6px",borderRadius:3,background:"#FEE2E2",color:"#991B1B",border:"1px solid #FCA5A5"}}>{t("estimate.over_bill")}</span>}
                          <span style={{fontSize:10.5,color:T.t4}}>{b.bill_date?new Date(b.bill_date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"—"}</span>
                        </div>
                        <span style={{fontSize:9.5,fontWeight:700,padding:"2px 8px",borderRadius:4,background:stC+"22",color:stC}}>{b.status}</span>
                      </div>
                      {isAutoDraft && (
                        <div style={{padding:"7px 10px",background:"#F5F3FF",border:"1px solid #DDD6FE",borderRadius:6,marginBottom:8,fontSize:11,color:"#5B21B6",lineHeight:1.45}}>
                         {t("subcon.auto_generated_from_task_progress_review")}
                        </div>
                      )}
                      <div style={{display:"grid",gridTemplateColumns:"repeat("+(4+(hasMat(b.material_amt)?1:0)+(Number(b.other_deduction_amt)>0?1:0))+",1fr)",gap:8,marginBottom:8}}>
                        {[{l:t("common.gross"),v:fmtC(b.gross_amount),c:T.t1},{l:t("common.retention_2"),v:fmtC(b.retention_amt),c:T.amb},{l:"TDS",v:fmtC(b.tds_amt),c:T.red},...(hasMat(b.material_amt)?[matTile(b.material_amt,fmtC)]:[]),
                          // Katauti — subcon ki galti ka dobara kaam (31 Oct 2026)
                          ...(Number(b.other_deduction_amt)>0?[{l:t("stage_billing.katauti_tile"),v:"− "+fmtC(b.other_deduction_amt),c:T.red}]:[]),
                          {l:t("subcon.net_payable"),v:fmtC(b.net_payable),c:T.grn}].map(s=>(
                          <div key={s.l} style={{textAlign:"center",background:T.surfaceB,borderRadius:6,padding:"6px 8px"}}>
                            <div style={{fontSize:9,color:T.t4,textTransform:"uppercase"}}>{s.l}</div>
                            <div style={{fontSize:13,fontWeight:800,color:s.c}}>{s.v}</div>
                          </div>
                        ))}
                      </div>
                      {b.material_note && (
                        <div style={{marginBottom:8,padding:"5px 10px",borderRadius:6,background:"#FFFBEB",border:"1px solid #FCD34D",fontSize:11,color:"#92400E"}}>
                          {t("subcon.mat_note_line",{note:b.material_note})}
                        </div>
                      )}
                      {/* Naap se bill — "kab kitna kaam" (har entry), 2 Nov 2026 */}
                      {b.source==="measure"&&openMeasures[b.id]&&<BillMeasuresInline billId={b.id}/>}
                      {/* Payment state — read off the Finance ledger. Payment is
                          made in Finance → Party Payment, never from here. */}
                      {(b.status==="Approved"||b.status==="Paid") && !b.ledger_missing && (
                        <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:8,padding:"6px 10px",borderRadius:6,fontSize:11,fontWeight:600,lineHeight:1.45,
                          background: b.pay_status==="paid" ? T.grnL : b.pay_status==="partial" ? "#FEF3C7" : T.surfaceB,
                          border: "1px solid "+(b.pay_status==="paid" ? T.grnM : b.pay_status==="partial" ? "#FCD34D" : T.b1),
                          color: b.pay_status==="paid" ? T.grn : b.pay_status==="partial" ? "#92400E" : T.t2}}>
                          {b.pay_status==="paid" ? t("subcon.pay_paid")
                            : b.pay_status==="partial" ? t("subcon.pay_partial", { paid: fmtC(b.paid_amount), net: fmtC(b.net_payable) })
                            : t("subcon.pay_unpaid", { net: fmtC(b.net_payable) })}
                        </div>
                      )}
                      {/* Approved, but its payable never reached the party ledger
                          (party was missing at approval) — retry from here. */}
                      {b.ledger_missing && (
                        <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:8,padding:"7px 10px",borderRadius:6,background:"#FEF2F2",border:"1px solid #FCA5A5",fontSize:11,color:"#991B1B",lineHeight:1.45}}>
                          <span style={{flex:1,minWidth:200}}>{t("subcon.ledger_missing")}</span>
                          {sEdit && (
                            <button onClick={()=>sendBillToLedger(b)} style={{padding:"5px 10px",borderRadius:5,background:"#DC2626",color:"white",border:"none",fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("subcon.send_to_ledger")}</button>
                          )}
                        </div>
                      )}
                      <div style={{display:"flex",gap:8,marginBottom:8,flexWrap:"wrap"}}>
                        {/* RA bill ka PDF — server se (abstract: pichhle bill tak / is bill / aaj tak) */}
                        <button onClick={()=>downloadRaPdf(b.id, b.bill_no)} style={{minWidth:70,padding:"6px 10px",borderRadius:5,background:T.surface,color:T.t2,border:"1px solid "+T.b1,fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("stage_billing.pdf_btn")}</button>
                        {b.source==="measure"&&<button onClick={()=>setOpenMeasures(p=>({...p,[b.id]:!p[b.id]}))} style={{padding:"6px 10px",borderRadius:5,background:T.bluL,color:T.blu,border:"1px solid "+T.blu,fontSize:11,fontWeight:700,cursor:"pointer"}}>{openMeasures[b.id]?t("stage_billing.naap_list_hide"):t("stage_billing.naap_list_show")}</button>}
                        {sEdit&&b.status==="Draft"&&<button onClick={()=>billAction(()=>api.patch("/subcon/ra-bills/"+b.id+"/status",{status:"Submitted"}))} style={{flex:1,minWidth:100,padding:"6px",borderRadius:5,background:T.blu,color:"white",border:"none",fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("estimate.confirm_submit")}</button>}
                        {sEdit&&b.status==="Rejected"&&<button onClick={()=>billAction(()=>api.patch("/subcon/ra-bills/"+b.id+"/status",{status:"Submitted"}))} style={{flex:1,minWidth:100,padding:"6px",borderRadius:5,background:T.blu,color:"white",border:"none",fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("subcon.resubmit_bill")}</button>}
                        {/* RA bill approve — server par Subcon APPROVE (5 Oct 2026; pehle
                            EDIT) + chain ki baari. On approval the net payable goes to
                            the subcon's party ledger. */}
                        {b.status==="Submitted"&&canApproveAction({perm:["Subcon","approve"],workflow:"RA Bill"})&&<button onClick={async()=>{
                            const r = await billAction(()=>api.patch("/subcon/ra-bills/"+b.id+"/status",{status:"Approved"}));
                            // Multi-level: after level 1 the bill is still "Submitted" —
                            // the engine's message says whose turn is next.
                            if (r?.success && r?.message) alert(r.message);
                            apiCache.refreshApprovals();
                          }} style={{flex:1,minWidth:100,padding:"6px",borderRadius:5,background:T.blu,color:"white",border:"none",fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("common.approve")}</button>}
                        {/* Edit + Delete — not once a payment is settled against it */}
                        {sEdit&&b.status!=="Paid"&&!(Number(b.paid_amount)>0.005)&&(
                          <button onClick={async()=>{
                              // Load bill items for editing
                              const r = await api.get("/subcon/ra-bills/"+b.id);
                              if(r.success){
                                setEditBill({...r.data, _itemsLoaded:true});
                                setShowEditBillModal(true);
                              }
                            }}
                            style={{padding:"6px 12px",borderRadius:5,background:T.bluL,color:T.blu,border:`1px solid ${T.bluM}`,fontSize:11,fontWeight:700,cursor:"pointer"}}>
                           {t("subcon.edit")}
                          </button>
                        )}
                        {sDelete&&b.status!=="Paid"&&!(Number(b.paid_amount)>0.005)&&(
                          <button onClick={async()=>{
                              // Bill paise ka record — wajah zaroori, bill + lines audit me (5 Oct 2026)
                              const reason = await window.promptAsync({ message: t("subcon.ra_delete_reason_prompt", { bill_no: b.bill_no }), multiline: true, cancelLabel: t("common.cancel") });
                              if (reason == null) return;
                              if (String(reason).trim().length < 3) { alert(t("estimate.reason_min_3")); return; }
                              // Auto Draft hataya to agle progress par phir banta — "auto band" poochho (2 Nov 2026)
                              const stopAuto = b.status==="Draft"&&b.source==="auto" ? await window.confirmAsync(t("stage_billing.stop_auto_q")) : false;
                              const res = await api.del("/subcon/ra-bills/"+b.id+"?reason="+encodeURIComponent(String(reason).trim())+(stopAuto?"&stop_auto=1":""));
                              if(res.success){
                                reloadWo(); // reload bills
                              } else {
                                alert(res.message || "Delete failed");
                              }
                            }}
                            style={{padding:"6px 12px",borderRadius:5,background:T.redL,color:T.red,border:`1px solid ${T.redM}`,fontSize:11,fontWeight:700,cursor:"pointer"}}>
                           {t("transaction_detail.delete")}
                          </button>
                        )}
                      </div>

                      {/* View Item Detail — opens a side slide drawer */}
                      <button
                        onClick={async()=>{
                          setExpandedBill(b.id);
                          if(!billItems[b.id]){
                            const r = await api.get("/subcon/ra-bills/"+b.id);
                            if(r.success){ setBillItems(p=>({...p,[b.id]:r.data.items||[]})); setBillMat(p=>({...p,[b.id]:r.data.material_lines||[]})); }
                          }
                        }}
                        style={{background:"none",border:"none",color:T.blu,fontSize:11,fontWeight:600,cursor:"pointer",padding:0,display:"flex",alignItems:"center",gap:4}}
                      >
                        <span style={{fontSize:11}}>›</span>
                       {t("subcon.view_item_detail")}
                      </button>
                    </div>
                  );
                })}

                {/* ── Item Detail SIDE SLIDE drawer ────────────────── */}
                {expandedBill && (() => {
                  const b = bills.find(x=>x.id===expandedBill);
                  if (!b) return null;
                  const items = billItems[expandedBill];
                  const stC = b.status==="Paid"?T.grn:b.status==="Approved"?T.blu:b.status==="Submitted"?T.amb:T.t4;
                  return (<>
                    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:310,backdropFilter:"blur(2px)"}}/>
                    <div style={{position:"fixed",right:0,top:0,bottom:0,width:580,maxWidth:"95vw",background:T.bg,zIndex:311,boxShadow:"-6px 0 36px rgba(0,0,0,0.3)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideInRight .18s ease-out"}}>
                      {/* Header */}
                      <div style={{background:"#0891B2",padding:"14px 18px",flexShrink:0,color:"white"}}>
                        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
                          <div>
                            <div style={{fontSize:10,fontWeight:700,opacity:0.7,textTransform:"uppercase",letterSpacing:"0.5px"}}>{t("subcon.ra_bill_item_detail")}</div>
                            <div style={{fontSize:17,fontWeight:700,marginTop:2}}>{b.bill_no}</div>
                          </div>
                          <button onClick={()=>setExpandedBill(null)} style={{background:"rgba(255,255,255,0.15)",border:"none",cursor:"pointer",color:"white",padding:"6px 9px",borderRadius:6,fontSize:13,fontWeight:700}}>✕</button>
                        </div>
                        <div style={{display:"flex",gap:10,alignItems:"center",fontSize:11.5,opacity:0.9}}>
                          {b.bill_date && <span>{new Date(b.bill_date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}</span>}
                          <span style={{marginLeft:"auto",background:stC+"33",border:`1px solid ${stC}55`,padding:"2px 9px",borderRadius:12,fontSize:10,fontWeight:700,color:"white"}}>{b.status}</span>
                        </div>
                      </div>
                      {/* Body */}
                      <div style={{flex:1,overflowY:"auto",padding:14}}>
                        {/* KPI tiles */}
                        <div style={{display:"grid",gridTemplateColumns:"repeat("+(4+(hasMat(b.material_amt)?1:0)+(Number(b.other_deduction_amt)>0?1:0))+",1fr)",gap:8,marginBottom:14}}>
                          {[
                            {l:t("common.gross"),       v:fmtC(b.gross_amount),  c:T.t1},
                            {l:t("common.retention_2"),   v:fmtC(b.retention_amt), c:T.amb},
                            {l:"TDS",         v:fmtC(b.tds_amt),       c:T.red},
                            ...(hasMat(b.material_amt)?[matTile(b.material_amt,fmtC)]:[]),
                            ...(Number(b.other_deduction_amt)>0?[{l:t("stage_billing.katauti_tile"), v:"− "+fmtC(b.other_deduction_amt), c:T.red}]:[]),
                            {l:t("subcon.net_payable"), v:fmtC(b.net_payable),   c:T.grn},
                          ].map(s=>(
                            <div key={s.l} style={{textAlign:"center",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:8,padding:"10px 8px"}}>
                              <div style={{fontSize:9,color:T.t4,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:3}}>{s.l}</div>
                              <div style={{fontSize:13.5,fontWeight:800,color:s.c}}>{s.v}</div>
                            </div>
                          ))}
                        </div>
                        {/* Over-bill banner — shown when this RA bill has over_bill_mode=1 */}
                        {b.over_bill_mode==1 && (
                          <div style={{margin:"0 0 12px",padding:"12px 14px",borderRadius:8,background:"#FEF2F2",border:"1px solid #FCA5A5"}}>
                            <div style={{fontSize:12,fontWeight:800,color:"#991B1B",letterSpacing:".3px",textTransform:"uppercase",marginBottom:5,display:"flex",alignItems:"center",gap:6}}>
                             {t("subcon.over_bill_ra_bill_2")}
                            </div>
                            <div style={{fontSize:11.5,color:"#7F1D1D",lineHeight:1.5}}>
                              <b>{t("common.reason_2")}</b> {b.over_bill_reason || t("estimate.no_reason_recorded")}
                            </div>
                            <div style={{fontSize:10,color:"#991B1B",marginTop:6,fontStyle:"italic"}}>
                             {t("subcon.quantities_in_this_bill_exceed_the")}
                            </div>
                          </div>
                        )}
                        {/* Items table */}
                        <div className="gbf-box" style={{background:T.surface,border:`1px solid ${T.b1}`,borderRadius:8,overflow:"hidden"}}>
                          <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"2fr 50px 64px 64px 64px 70px 80px",background:"#1E293B",padding:"7px 10px",gap:6}}>
                            {["Description","Unit","WO Qty","Prev Cum","This Bill","Rate","Amount"].map((h,i)=>(
                              <div key={h} style={{fontSize:8.5,fontWeight:700,color:"rgba(255,255,255,.55)",textAlign:i>1?"right":"left",textTransform:"uppercase"}}>{h}</div>
                            ))}
                          </div>
                          {!items && (
                            <div style={{textAlign:"center",padding:"30px 0",color:T.t4,fontSize:12}}>
                              <div style={{width:22,height:22,border:"2px solid #E2E8F0",borderTopColor:"#3B82F6",borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 8px"}}/>
                             {t("common.loading_2")}
                            </div>
                          )}
                          {items && items.length===0 && (
                            <div style={{textAlign:"center",padding:"22px 0",color:T.t4,fontSize:12}}>{t("subcon.no_item_breakdown")}</div>
                          )}
                          {(items||[]).map(it=>{
                            const isFree = !it.wo_item_id;
                            return (
                            <div key={it.id} style={{display:"grid",gridTemplateColumns:"2fr 50px 64px 64px 64px 70px 80px",padding:"8px 10px",gap:6,borderTop:`1px solid ${T.b1}`,alignItems:"center"}}>
                              <div style={{fontSize:11.5,color:T.t1}}>{it.description}</div>
                              <div style={{fontSize:11,color:T.t3}}>{it.unit||""}</div>
                              <div style={{fontSize:11,color:T.t2,textAlign:"right"}}>{isFree?"—":parseFloat(it.wo_qty||0)}</div>
                              <div style={{fontSize:11,color:T.t3,textAlign:"right"}}>{isFree?"—":parseFloat(it.prev_cumulative||0)>0?parseFloat(it.prev_cumulative||0):"—"}</div>
                              <div style={{fontSize:11,fontWeight:700,color:T.t1,textAlign:"right"}}>{parseFloat(it.this_bill_qty||0)}</div>
                              <div style={{fontSize:11,color:T.blu,textAlign:"right",fontWeight:600}}>₹{parseFloat(it.rate||0).toLocaleString("en-IN")}</div>
                              <div style={{fontSize:11,fontWeight:700,color:T.grn,textAlign:"right"}}>{fmtC(it.this_bill_amount)}</div>
                            </div>
                            );
                          })}
                          {items && items.length>0 && (
                            <div style={{display:"grid",gridTemplateColumns:"2fr 50px 64px 64px 64px 70px 80px",padding:"9px 10px",gap:6,background:T.surfaceB,borderTop:`1.5px solid ${T.b2}`}}>
                              <div style={{fontSize:11.5,fontWeight:700,color:T.t1,gridColumn:"1/7"}}>{t("common.total")}</div>
                              <div style={{fontSize:12.5,fontWeight:800,color:T.grn,textAlign:"right"}}>{fmtC(b.gross_amount)}</div>
                            </div>
                          )}
                        </div>
                        {(billMat[b.id]||[]).length>0 && <BillMatLines lines={billMat[b.id]} note={b.material_note} fmtC={fmtC}/>}
                        {b.remark && (
                          <div style={{marginTop:14,padding:"10px 12px",background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,fontSize:12,color:T.t2}}>
                            <div style={{fontSize:9.5,fontWeight:700,color:T.blu,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:3}}>{t("common.remarks")}</div>
                            {b.remark}
                          </div>
                        )}
                      </div>
                    </div>
                    <style>{`@keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }`}</style>
                  </>);
                })()}
              </div>
            )}

            {/* PAYMENTS TAB */}
            {/* STATEMENT — thekedar ka RA-standard khaata (Billing v2, 2 Nov 2026) */}
            {subTab==="stmt"&&(
              <div>
                <div style={{display:"flex",gap:6,marginBottom:12}}>
                  {[[false,t("stage_billing.stmt_this_wo")],[true,t("stage_billing.stmt_all_subcons")]].map(([v,l])=>(
                    <button key={String(v)} onClick={()=>setStmtAll(v)}
                      style={{padding:"5px 12px",borderRadius:6,fontSize:11.5,fontWeight:700,cursor:"pointer",border:"1px solid "+(stmtAll===v?T.blu:T.b1),background:stmtAll===v?T.bluL:T.surface,color:stmtAll===v?T.blu:T.t2}}>{l}</button>
                  ))}
                </div>
                {stmtAll ? <ProjectStatementView kind="wo" projectId={projectId}/> : <StatementView key={selWo.id+":"+bills.length} kind="wo" id={selWo.id}/>}
              </div>
            )}

            {subTab==="pay"&&(
              <PaymentsTab woId={selWo.id} fmtC={fmtC} summary={summary}
                inpStyle={inpStyle} lblStyle={lblStyle} onChanged={reloadWo}/>
            )}

            {/* AMENDMENTS TAB */}
            {subTab==="amend"&&(
              <AmendmentsTab amendments={amendments} fmtC={fmtC} onRefresh={()=>reloadWo()}/>
            )}
          </div>
        </>)}
      </div>

      {/* EDIT WO MODAL */}
      {showMeasure&&selWo&&(
        <MeasureBillModal woId={selWo.id} onClose={()=>setShowMeasure(false)}
          onDone={async (m)=>{ setShowMeasure(false); await reloadWo(); setSubTab("bills"); alert(m); }}/>
      )}
      {showHandover&&selWo&&(
        <HandoverModal wo={selWo} subcons={subcons} onClose={()=>setShowHandover(false)}
          onDone={async (d)=>{ setShowHandover(false); alert(t("stage_billing.handover_done", { name: d?.new_wo?.subcon_name || "" })); await loadWOs(); }} />
      )}
      {showEditWO&&selWo&&(
        <EditWOModal
          wo={selWo} subcons={subcons} projectId={projectId} fmtC={fmtC}
          inpStyle={inpStyle} lblStyle={lblStyle}
          onClose={()=>setShowEditWO(false)}
          onSaved={()=>{ setShowEditWO(false); loadWOs(); selectWo(selWo); }}
        />
      )}

      {/* ── PAYMENT SCHEDULE SETUP MODAL ─────────────────────────────────
          Mirrors Estimate's "Payment Schedule Setup" exactly.
          Item-wise: multi-item picker from WO items + per-item cum_rate stages.
          % of WO Value: quick presets + distribute-remaining, identical to Estimate.
      */}
      {showSetMs && selWo && (() => {
        // Flatten all WO items for the picker
        const allWoItems = [
          ...(selWo.sections||[]).flatMap(sec => (sec.items||[]).map(it => ({ ...it, _sectionTitle: sec.title }))),
          ...(selWo.unsectioned||[]).map(it => ({ ...it, _sectionTitle: "" })),
        ];

        // ── Item-wise helpers ──
        const patchItemStages = (itemId, updater) => {
          setMsForm(p => {
            const cur = p.itemStages[itemId] || [{ seq:0, name:"", cum_rate:"" }];
            return { ...p, itemStages: { ...p.itemStages, [itemId]: updater(cur) } };
          });
        };
        const removePicked = (itemId) => {
          setMsForm(p => ({
            ...p,
            pickedItemIds: p.pickedItemIds.filter(id => id !== itemId),
            itemStages: Object.fromEntries(Object.entries(p.itemStages).filter(([k]) => parseInt(k) !== itemId)),
            expandedItemId: p.expandedItemId === itemId ? null : p.expandedItemId,
          }));
        };

        // ── % helpers ──
        const woValue = parseFloat(selWo.total_value) || 0;
        const pctSum = msForm.pctMs.reduce((s, m) => s + (parseFloat(m.pct) || 0), 0);
        const remaining = +(100 - pctSum).toFixed(2);
        const sumOk = Math.abs(pctSum - 100) < 0.01;
        const applyPreset = (splits, names) => setMsForm(p => ({
          ...p, pctMs: splits.map((pct, i) => ({ seq:i, name: names[i]||("Milestone "+(i+1)), pct: String(pct) }))
        }));
        const distributeRemaining = () => {
          if (Math.abs(remaining) < 0.01) return;
          const blanks = msForm.pctMs.filter(m => !parseFloat(m.pct)).length;
          setMsForm(p => {
            const arr = [...p.pctMs];
            if (blanks > 0) {
              const each = +(remaining / blanks).toFixed(2);
              return { ...p, pctMs: arr.map(m => parseFloat(m.pct) ? m : { ...m, pct: String(each) }) };
            }
            if (!arr.length) return p;
            const last = arr[arr.length-1];
            arr[arr.length-1] = { ...last, pct: String(+(parseFloat(last.pct||0) + remaining).toFixed(2)) };
            return { ...p, pctMs: arr };
          });
        };

        return (<>
          <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:300}}/>
          <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:640,maxWidth:"95vw",maxHeight:"90vh",background:T.surface,borderRadius:12,zIndex:301,boxShadow:"0 24px 64px rgba(0,0,0,0.3)",display:"flex",flexDirection:"column"}}>
            {/* Header */}
            <div style={{padding:"14px 18px",borderBottom:"1px solid "+T.b1,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontSize:15,fontWeight:700,color:T.t1}}>{t("estimate.payment_schedule_setup")}</div>
              <button onClick={()=>setShowSetMs(false)} style={{background:"none",border:"none",fontSize:18,color:T.t3,cursor:"pointer"}}>×</button>
            </div>
            {/* Body */}
            <div style={{padding:"16px 18px",overflowY:"auto",flex:1}}>
              {/* Mode tabs */}
              <div style={{display:"flex",gap:8,marginBottom:14}}>
                <button onClick={()=>setMsForm(p=>({...p,kind:"rate"}))}
                  style={{padding:"7px 14px",borderRadius:6,background:msForm.kind==="rate"?T.blu:T.surfaceB,color:msForm.kind==="rate"?"white":T.t2,border:"1px solid "+(msForm.kind==="rate"?T.blu:T.b1),fontSize:12,fontWeight:700,cursor:"pointer"}}>{t("estimate.item_wise")}</button>
                <button onClick={()=>setMsForm(p=>({...p,kind:"percent"}))}
                  style={{padding:"7px 14px",borderRadius:6,background:msForm.kind==="percent"?T.blu:T.surfaceB,color:msForm.kind==="percent"?"white":T.t2,border:"1px solid "+(msForm.kind==="percent"?T.blu:T.b1),fontSize:12,fontWeight:700,cursor:"pointer"}}>{t("subcon.of_wo_value")}</button>
              </div>

              {/* ── ITEM-WISE MODE ── */}
              {msForm.kind === "rate" && (() => {
                const pickedItems = (msForm.pickedItemIds||[]).map(id => allWoItems.find(x => x.id === id)).filter(Boolean);
                return (<>
                  {pickedItems.length === 0 ? (
                    <div style={{padding:"22px 16px",background:T.surfaceB,border:"1.5px dashed "+T.b1,borderRadius:8,textAlign:"center",marginBottom:12}}>
                      <div style={{fontSize:12.5,color:T.t3,marginBottom:8}}>{t("estimate.no_items_picked_yet")}</div>
                      <button onClick={()=>{ setWoItemPickerSearch(""); setWoItemPickerOpen(true); }}
                        style={{background:T.blu,color:"white",border:"none",borderRadius:6,padding:"7px 16px",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                       {t("subcon.pick_items_from_wo")}
                      </button>
                    </div>
                  ) : (
                    <div style={{marginBottom:12}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6,gap:8}}>
                        <span style={{fontSize:11,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px"}}>{t("subcon.picked_items_pickeditems", { pickedItems: pickedItems.length })}</span>
                        <div style={{display:"flex",gap:6}}>
                          <button onClick={()=>{
                              setMsForm(p => {
                                const next = { ...p.itemStages };
                                for (const itm of pickedItems) {
                                  next[itm.id] = [{ seq:0, name:"Complete", cum_rate: String(parseFloat(itm.rate)||0) }];
                                }
                                return { ...p, itemStages: next };
                              });
                            }}
                            title={t("subcon.each_item_1_milestone_at_full")}
                            style={{background:"#FEF3C7",color:"#92400E",border:"1px dashed #FCD34D",borderRadius:5,padding:"4px 10px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                           {t("estimate.all_1_milestone_each")}
                          </button>
                          <button onClick={()=>{ setWoItemPickerSearch(""); setWoItemPickerOpen(true); }}
                            style={{background:T.bluL,color:T.blu,border:"1px solid "+T.bluM,borderRadius:5,padding:"4px 10px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                           {t("estimate.pick_more")}
                          </button>
                        </div>
                      </div>

                      {pickedItems.map((it, idx) => {
                        const stages   = msForm.itemStages[it.id] || [{ seq:0, name:"", cum_rate:"" }];
                        const expanded = msForm.expandedItemId === it.id;
                        const filledCount = stages.filter(s => s.name && s.cum_rate).length;
                        const itemRate  = parseFloat(it.rate) || 0;
                        const itemQty   = parseFloat(it.qty)  || 0;
                        const itemTotal = itemRate * itemQty;
                        const lastCum   = parseFloat(stages[stages.length-1]?.cum_rate) || 0;
                        const balanced  = stages.length > 0 && Math.abs(lastCum - itemRate) <= 0.01;

                        return (
                          <div key={it.id} style={{border:"1px solid "+T.b1,borderRadius:7,marginBottom:6,overflow:"hidden",background:"white"}}>
                            {/* Accordion header */}
                            <div onClick={()=>setMsForm(p=>({...p,expandedItemId: expanded ? null : it.id}))}
                              style={{padding:"8px 12px",background: expanded ? T.bluL : T.surfaceB,borderBottom: expanded ? "1px solid "+T.bluM : "none",cursor:"pointer",display:"flex",alignItems:"center",gap:10}}>
                              <span style={{width:20,height:20,borderRadius:"50%",background:T.blu,color:"white",fontSize:10.5,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{idx+1}</span>
                              <div style={{flex:1,minWidth:0}}>
                                <div style={{fontSize:12,fontWeight:700,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.description}</div>
                                <div style={{fontSize:10,color:T.t4,marginTop:1}}><Rich k="subcon.item_rate_itemrate_unit_itemqty_it" params={{ itemRate, itemQty, it: it.unit||"", fmtC: fmtC(itemTotal) }} />{filledCount > 0 && <span style={{color:T.grn,marginLeft:6,fontWeight:600}}>· {filledCount} stage{filledCount>1?"s":""}</span>}
                                  {filledCount > 0 && balanced && <span style={{color:T.grn,marginLeft:6,fontWeight:600}}>{t("estimate.balanced")}</span>}
                                </div>
                              </div>
                              <button onClick={(e)=>{ e.stopPropagation(); removePicked(it.id); }}
                                style={{background:T.redL,color:T.red,border:"none",borderRadius:4,width:22,height:22,fontSize:13,cursor:"pointer"}}>×</button>
                              <span style={{fontSize:10,color:T.t4}}>{expanded ? "▴" : "▾"}</span>
                            </div>

                            {expanded && (
                              <div style={{padding:"10px 12px"}}>
                                <div style={{display:"grid",gridTemplateColumns:"30px 1fr 130px 100px 30px",gap:6,marginBottom:4}}>
                                  {["#","Stage Name","Cum Rate ₹/unit","Stage Value",""].map((h,i)=>(
                                    <span key={h} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:i>=2?"right":"left"}}>{h}</span>
                                  ))}
                                </div>
                                {stages.map((m, mi) => {
                                  const prevCum = mi > 0 ? (parseFloat(stages[mi-1]?.cum_rate)||0) : 0;
                                  const incRate = (parseFloat(m.cum_rate)||0) - prevCum;
                                  const stageVal = incRate * itemQty;
                                  return (
                                    <div key={mi} style={{display:"grid",gridTemplateColumns:"30px 1fr 130px 100px 30px",gap:6,marginBottom:4,alignItems:"center"}}>
                                      <span style={{fontSize:11,color:T.t4}}>{mi+1}</span>
                                      <input value={m.name}
                                        onChange={e=>patchItemStages(it.id, arr=>{ const n=[...arr]; n[mi]={...n[mi],name:e.target.value}; return n; })}
                                        placeholder={t("subcon.e_g_footing")} style={{...inpStyle,padding:"5px 8px",fontSize:11.5}}/>
                                      <input type="number" value={m.cum_rate||""}
                                        onChange={e=>patchItemStages(it.id, arr=>{ const n=[...arr]; n[mi]={...n[mi],cum_rate:e.target.value}; return n; })}
                                        placeholder={t("subcon.unit_cum")} style={{...inpStyle,padding:"5px 8px",fontSize:11.5,textAlign:"right"}}/>
                                      <span style={{fontSize:11.5,fontWeight:700,color:T.grn,textAlign:"right",fontVariantNumeric:"tabular-nums"}}>{stageVal>0?fmtC(stageVal):"—"}</span>
                                      <button onClick={()=>patchItemStages(it.id, arr=>{ const n=arr.filter((_,i)=>i!==mi); return n.length?n:[{seq:0,name:"",cum_rate:""}]; })}
                                        style={{background:T.redL,color:T.red,border:"none",borderRadius:4,fontSize:13,cursor:"pointer"}}>×</button>
                                    </div>
                                  );
                                })}
                                {/* Live allocation bar */}
                                <div style={{marginTop:6,padding:"7px 10px",borderRadius:6,
                                  background:balanced?"#ECFDF5":T.surfaceB,
                                  border:"1px solid "+(balanced?T.grnM:T.b1),
                                  display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:11}}>
                                  <span style={{color:balanced?"#065F46":T.t3,fontWeight:600}}>{t("subcon.last_cum_rate_fmtc_fmtc2", { fmtC: fmtC(lastCum), fmtC2: fmtC(itemRate) })}</span>
                                  <span style={{fontWeight:700,color:balanced?T.grn:T.amb}}>
                                    {balanced ? t("subcon.matches_item_rate") : `Diff: ${fmtC(Math.abs(lastCum - itemRate))}`}
                                  </span>
                                </div>
                                <div style={{marginTop:6,display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
                                  <button onClick={()=>patchItemStages(it.id, arr=>[...arr, {seq:arr.length, name:"", cum_rate:""}])}
                                    style={{background:T.bluL,color:T.blu,border:"1px dashed "+T.bluM,borderRadius:4,padding:"4px 10px",fontSize:10.5,fontWeight:700,cursor:"pointer"}}>
                                   {t("subcon.add_stage")}
                                  </button>
                                  <button onClick={()=>patchItemStages(it.id, ()=>[{seq:0,name:"Complete",cum_rate:String(itemRate)}])}
                                    style={{background:"#FEF3C7",color:"#92400E",border:"1px dashed #FCD34D",borderRadius:4,padding:"4px 10px",fontSize:10.5,fontWeight:700,cursor:"pointer"}}>
                                   {t("estimate.use_whole_item_as_1_milestone")}
                                  </button>
                                  {templates.length > 0 && (
                                    <PickSelect onChange={async e=>{
                                        const tid = parseInt(e.target.value); if (!tid) return;
                                        e.target.value = "";
                                        await applyTemplateToItem(it.id, tid);
                                        setShowSetMs(false);
                                      }}
                                      style={{padding:"4px 8px",fontSize:10.5,borderRadius:4,border:"1px solid "+T.b1,background:"white",cursor:"pointer",color:T.t3}}>
                                      <option value="">{t("subcon.apply_template")}</option>
                                      {templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
                                    </PickSelect>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>);
              })()}

              {/* ── % OF WO VALUE MODE ── (exact copy of Estimate) */}
              {msForm.kind === "percent" && (<>
                <div style={{padding:"7px 10px",background:T.surfaceB,borderRadius:6,fontSize:11,color:T.t3,marginBottom:10,display:"flex",justifyContent:"space-between"}}>
                  <span>{t("subcon.wo_value_2")}</span>
                  <span style={{fontWeight:700,color:T.t1}}>{fmtC(woValue)}</span>
                </div>
                {/* Quick presets */}
                <div style={{display:"flex",gap:5,marginBottom:10,flexWrap:"wrap",alignItems:"center"}}>
                  <span style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px"}}>{t("estimate.quick")}</span>
                  {[
                    { label:"30 / 40 / 30",      splits:[30,40,30],     names:["Advance","On Progress","On Handover"] },
                    { label:"40 / 30 / 20 / 10", splits:[40,30,20,10],  names:["Booking","Slab","Finishing","Handover"] },
                    { label:"25 / 25 / 25 / 25", splits:[25,25,25,25],  names:["Stage 1","Stage 2","Stage 3","Stage 4"] },
                    { label:"50 / 50",            splits:[50,50],        names:["Advance","Completion"] },
                  ].map(p=>(
                    <button key={p.label} onClick={()=>applyPreset(p.splits,p.names)}
                      style={{background:"white",color:T.blu,border:"1px solid "+T.bluM,borderRadius:14,padding:"3px 9px",fontSize:10.5,fontWeight:600,cursor:"pointer"}}>
                      {p.label}
                    </button>
                  ))}
                </div>
                {/* Table header */}
                <div style={{display:"grid",gridTemplateColumns:"40px 1fr 80px 120px 32px",gap:6,marginBottom:6}}>
                  {["#","Milestone Name","%","₹ amount",""].map(h=><span key={h} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{h}</span>)}
                </div>
                {msForm.pctMs.map((m, mi) => {
                  const pctVal = parseFloat(m.pct) || 0;
                  const amt    = (woValue * pctVal) / 100;
                  return (
                    <div key={mi} style={{display:"grid",gridTemplateColumns:"40px 1fr 80px 120px 32px",gap:6,marginBottom:4,alignItems:"center"}}>
                      <span style={{fontSize:12,color:T.t4,paddingTop:8}}>{mi+1}</span>
                      <input value={m.name} onChange={e=>{const arr=[...msForm.pctMs];arr[mi]={...arr[mi],name:e.target.value};setMsForm(p=>({...p,pctMs:arr}));}} placeholder={t("estimate.e_g_foundation")} style={inpStyle}/>
                      <input type="number" value={m.pct} onChange={e=>{const arr=[...msForm.pctMs];arr[mi]={...arr[mi],pct:e.target.value};setMsForm(p=>({...p,pctMs:arr}));}} placeholder="%" style={{...inpStyle,textAlign:"right"}}/>
                      <span style={{padding:"7px 10px",background:T.surfaceB,borderRadius:6,fontSize:12,fontWeight:600,color:T.t1,textAlign:"right",fontVariantNumeric:"tabular-nums"}}>{fmtC(amt)}</span>
                      <button onClick={()=>{const arr=msForm.pctMs.filter((_,i)=>i!==mi);setMsForm(p=>({...p,pctMs:arr.length?arr:[{seq:0,name:"",pct:""}]}));}} style={{background:T.redL,color:T.red,border:"none",borderRadius:5,fontSize:14,cursor:"pointer"}}>×</button>
                    </div>
                  );
                })}
                <button onClick={()=>setMsForm(p=>({...p,pctMs:[...p.pctMs,{seq:p.pctMs.length,name:"",pct:""}]}))} style={{marginTop:6,background:T.bluL,color:T.blu,border:"1px dashed "+T.bluM,borderRadius:5,padding:"5px 10px",fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("estimate.add_milestone")}</button>
                {/* Live total row */}
                <div style={{marginTop:12,padding:"9px 12px",borderRadius:7,
                  background: sumOk ? T.grnL : "#FFFBEB",
                  border:"1px solid "+(sumOk ? T.grnM : "#FCD34D"),
                  display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <span style={{fontSize:11.5,fontWeight:700,color:sumOk?T.grn:"#92400E"}}>
                    {sumOk ? t("subcon.total_100_schedule_covers_full_wo")
                          : `Total ${pctSum.toFixed(2)}% — ${remaining>0?remaining.toFixed(2)+"% remaining":Math.abs(remaining).toFixed(2)+"% over"}`}
                  </span>
                  <div style={{display:"flex",alignItems:"center",gap:10}}>
                    <span style={{fontSize:12,fontWeight:700,color:sumOk?T.grn:"#92400E",fontVariantNumeric:"tabular-nums"}}>{fmtC(woValue*pctSum/100)}</span>
                    {!sumOk && Math.abs(remaining)>0.01 && (
                      <button onClick={distributeRemaining}
                        style={{background:"#FEF3C7",border:"1px solid #FCD34D",color:"#92400E",borderRadius:5,padding:"3px 9px",fontSize:10.5,fontWeight:700,cursor:"pointer"}}>
                        {remaining>0?t("estimate.distribute_remaining"):t("estimate.trim_excess")}
                      </button>
                    )}
                  </div>
                </div>
              </>)}
            </div>

            {/* Footer */}
            <div style={{padding:"12px 18px",borderTop:"1px solid "+T.b1,display:"flex",justifyContent:"flex-end",gap:8}}>
              <button onClick={()=>setShowSetMs(false)} style={{padding:"7px 16px",borderRadius:6,background:T.surfaceB,border:"1px solid "+T.b1,color:T.t2,fontSize:12,fontWeight:600,cursor:"pointer"}}>{t("common.cancel")}</button>
              <button onClick={submitMilestones} disabled={saving} style={{padding:"7px 18px",borderRadius:6,background:saving?T.t4:T.blu,color:"white",border:"none",fontSize:12,fontWeight:700,cursor:saving?"default":"pointer"}}>{saving?t("common.saving_2"):t("estimate.save_schedule")}</button>
            </div>
          </div>
        </>);
      })()}

      {/* ── WO ITEM PICKER SIDE-SLIDE ────────────────────────────────────── */}
      {woItemPickerOpen && selWo && (() => {
        const q = woItemPickerSearch.trim().toLowerCase();
        const sections = (selWo.sections||[]).map(sec => {
          const items = (sec.items||[]).filter(it =>
            !q || (it.description||"").toLowerCase().includes(q)
          );
          return { title: sec.title, items };
        }).filter(s => s.items.length > 0);
        const unsect = (selWo.unsectioned||[]).filter(it =>
          !q || (it.description||"").toLowerCase().includes(q)
        );
        const totalFiltered = sections.reduce((n,s)=>n+s.items.length,0) + unsect.length;
        const togglePick = (itemId) => {
          setMsForm(p => {
            const isPicked = p.pickedItemIds.includes(itemId);
            if (isPicked) {
              return {
                ...p,
                pickedItemIds: p.pickedItemIds.filter(id => id !== itemId),
                itemStages: Object.fromEntries(Object.entries(p.itemStages).filter(([k])=>parseInt(k)!==itemId)),
              };
            }
            return {
              ...p,
              pickedItemIds: [...p.pickedItemIds, itemId],
              itemStages: { ...p.itemStages, [itemId]: p.itemStages[itemId] || [{ seq:0, name:"", cum_rate:"" }] },
              expandedItemId: p.expandedItemId || itemId,
            };
          });
        };
        const renderItem = (it) => {
          const pickIdx = msForm.pickedItemIds.indexOf(it.id);
          const isPicked = pickIdx >= 0;
          return (
            <div key={it.id} onClick={()=>togglePick(it.id)}
              style={{padding:"8px 18px",borderBottom:"1px solid "+T.b1,cursor:"pointer",display:"flex",alignItems:"center",gap:10,background:isPicked?"#EFF6FF":"white"}}
              onMouseEnter={e=>{ if(!isPicked) e.currentTarget.style.background="#F8FAFC"; }}
              onMouseLeave={e=>{ if(!isPicked) e.currentTarget.style.background="white"; }}>
              {isPicked ? (
                <span style={{width:22,height:22,borderRadius:"50%",background:T.blu,color:"white",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  {pickIdx+1}
                </span>
              ) : (
                <span style={{width:22,height:22,borderRadius:4,border:"1.5px solid "+T.b1,flexShrink:0}}/>
              )}
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12.5,fontWeight:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.description}</div>
                <div style={{fontSize:10,color:T.t4,marginTop:1}}>{t("subcon.fmtc_unit_qty_parsefloat", { fmtC: fmtC(it.rate), unit: it.unit, parseFloat: parseFloat(it.qty)||0 })}</div>
              </div>
            </div>
          );
        };
        return (<>
          <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:320}}/>
          <div style={{position:"fixed",top:0,right:0,bottom:0,width:420,maxWidth:"95vw",background:"white",boxShadow:"-8px 0 24px rgba(0,0,0,0.2)",zIndex:321,display:"flex",flexDirection:"column"}}>
            {/* Header */}
            <div style={{padding:"14px 18px",background:T.t1,color:"white",flexShrink:0}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                <div style={{fontSize:14,fontWeight:700}}>{t("estimate.pick_items_for_schedule")}</div>
                <button onClick={()=>setWoItemPickerOpen(false)} style={{background:"none",border:"none",color:"rgba(255,255,255,0.65)",fontSize:20,cursor:"pointer",lineHeight:1}}>×</button>
              </div>
              <div style={{fontSize:10.5,color:"rgba(255,255,255,0.55)"}}>
                {totalFiltered} item{totalFiltered===1?"":"s"}
                {(msForm.pickedItemIds||[]).length > 0 && <> · <span style={{color:"#FCD34D",fontWeight:600}}>{msForm.pickedItemIds.length} picked</span></>}
              </div>
            </div>
            {/* Search */}
            <div style={{padding:"10px 18px",borderBottom:"1px solid "+T.b1,flexShrink:0}}>
              <input value={woItemPickerSearch} onChange={e=>setWoItemPickerSearch(e.target.value)}
                placeholder={t("subcon.search_wo_items")} autoFocus
                style={{width:"100%",padding:"7px 11px",borderRadius:6,border:"1.5px solid "+T.b1,fontSize:12,outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
            </div>
            {/* List */}
            <div style={{flex:1,overflowY:"auto",padding:"4px 0"}}>
              {totalFiltered === 0 && (
                <div style={{padding:"40px 20px",textAlign:"center",color:T.t4,fontSize:12.5}}>
                  {woItemPickerSearch ? `No items match "${woItemPickerSearch}"` : t("subcon.no_items_in_this_wo")}
                </div>
              )}
              {sections.map(sec => (
                <div key={sec.title}>
                  <div style={{padding:"6px 18px",background:T.bluL,borderTop:"1px solid "+T.bluM,borderBottom:"1px solid "+T.bluM,fontSize:10,fontWeight:700,color:T.blu,textTransform:"uppercase",letterSpacing:".5px"}}>
                    {sec.title} · {sec.items.length}
                  </div>
                  {sec.items.map(renderItem)}
                </div>
              ))}
              {unsect.map(renderItem)}
            </div>
            {/* Footer */}
            <div style={{padding:"12px 18px",borderTop:"1px solid "+T.b1,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0,background:T.surfaceB}}>
              <button onClick={()=>setWoItemPickerOpen(false)}
                style={{background:"white",border:"1px solid "+T.b1,color:T.t2,borderRadius:6,padding:"7px 14px",fontSize:12,fontWeight:600,cursor:"pointer"}}>
               {t("common.done")}
              </button>
              <span style={{fontSize:11.5,color:T.t3}}>{(msForm.pickedItemIds||[]).length} item{(msForm.pickedItemIds||[]).length===1?"":"s"} selected</span>
            </div>
          </div>
        </>);
      })()}

      {/* NEW WO MODAL */}
      {showNewWO&&(
        <NewWOModal
          subcons={subcons} setSubcons={setSubcons} projectId={projectId} project={project} fmtC={fmtC}
          inpStyle={inpStyle} lblStyle={lblStyle} saving={saving} setSaving={setSaving}
          onClose={()=>setShowNewWO(false)}
          onSaved={()=>{ setShowNewWO(false); loadWOs(); }}
        />
      )}

      {/* NEW RA BILL MODAL */}
      {showNewBill&&selWo&&(
        <NewRaBillModal wo={selWo} milestones={woMilestones}
          projectId={projectId} fmtC={fmtC} inpStyle={inpStyle} lblStyle={lblStyle}
          saving={saving}
          onClose={()=>setShowNewBill(false)} onSave={submitBill}/>
      )}

      {/* MANUAL (FREE-FORM) RA BILL MODAL */}
      {showManualRaBill && selWo && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div style={{background:"white",borderRadius:10,width:"min(640px,96vw)",maxHeight:"92vh",overflowY:"auto",padding:20,boxShadow:"0 20px 50px rgba(0,0,0,0.25)",border:"2px solid #7C3AED"}}>
            {/* Header */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
              <div>
                <div style={{fontSize:15,fontWeight:700,color:"#7C3AED"}}>{t("subcon.manual_ra_bill")}</div>
                <div style={{fontSize:11,color:"#6B7280",marginTop:2}}>{t("subcon.bill_items_not_in_the_work")}</div>
              </div>
              <button onClick={()=>setShowManualRaBill(false)} style={{background:"none",border:"none",cursor:"pointer",color:"#6B7280",fontSize:20,lineHeight:1}}>×</button>
            </div>

            {/* Date + Remark */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 2fr",gap:10,marginBottom:14}}>
              <div>
                <label style={lblStyle}>{t("common.bill_date")}</label>
                <input type="date" value={manualBillForm.bill_date}
                  onChange={e=>setManualBillForm(p=>({...p,bill_date:e.target.value}))} style={inpStyle}/>
              </div>
              <div>
                <label style={lblStyle}>{t("subcon.remark_notes")}</label>
                <input type="text" value={manualBillForm.remark}
                  onChange={e=>setManualBillForm(p=>({...p,remark:e.target.value}))}
                  style={inpStyle} placeholder={t("subcon.optional_notes")}/>
              </div>
            </div>

            {/* Line Items */}
            <div style={{marginBottom:14}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                <label style={lblStyle}>{t("common.line_items")}</label>
                <button onClick={()=>setManualBillForm(p=>({...p,items:[...p.items,{description:"",qty:"",rate:""}]}))}
                  style={{background:"#F3E8FF",color:"#7C3AED",border:"1px solid #C4B5FD",borderRadius:5,padding:"3px 10px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                 {t("common.add_row")}
                </button>
              </div>
              {/* Header row */}
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"2fr 80px 80px 90px 28px",gap:6,padding:"5px 8px",background:"#1E293B",borderRadius:"6px 6px 0 0"}}>
                {["Description","Qty","Rate (₹)","Amount",""].map((h,i)=>(
                  <div key={h} style={{fontSize:8.5,fontWeight:700,color:"rgba(255,255,255,.6)",textTransform:"uppercase",textAlign:i>=1&&i<=3?"right":"left"}}>{h}</div>
                ))}
              </div>
              {manualBillForm.items.map((it,idx)=>{
                const qty  = parseFloat(it.qty)  || 0;
                const rate = parseFloat(it.rate) || 0;
                const amt  = qty * rate;
                return (
                  <div key={idx} style={{display:"grid",gridTemplateColumns:"2fr 80px 80px 90px 28px",gap:6,padding:"6px 8px",borderBottom:"1px solid #E2E8F0",alignItems:"center",background:"white"}}>
                    <input type="text" value={it.description} placeholder={t("subcon.description_of_work")}
                      onChange={e=>{const a=[...manualBillForm.items];a[idx]={...a[idx],description:e.target.value};setManualBillForm(p=>({...p,items:a}));}}
                      style={{...inpStyle,padding:"5px 7px",fontSize:11}}/>
                    <input type="number" value={it.qty} placeholder="0" min={0}
                      onChange={e=>{const a=[...manualBillForm.items];a[idx]={...a[idx],qty:e.target.value};setManualBillForm(p=>({...p,items:a}));}}
                      style={{...inpStyle,padding:"5px 7px",fontSize:11,textAlign:"right"}}/>
                    <input type="number" value={it.rate} placeholder="0" min={0}
                      onChange={e=>{const a=[...manualBillForm.items];a[idx]={...a[idx],rate:e.target.value};setManualBillForm(p=>({...p,items:a}));}}
                      style={{...inpStyle,padding:"5px 7px",fontSize:11,textAlign:"right"}}/>
                    <div style={{fontSize:12,fontWeight:700,color:amt>0?"#059669":"#9CA3AF",textAlign:"right",paddingRight:4}}>
                      {amt>0?fmtC(amt):"—"}
                    </div>
                    <button onClick={()=>{const a=manualBillForm.items.filter((_,i)=>i!==idx);setManualBillForm(p=>({...p,items:a.length?a:[{description:"",qty:"",rate:""}]}));}}
                      style={{background:"#FEE2E2",color:"#DC2626",border:"none",borderRadius:4,width:22,height:22,fontSize:14,cursor:"pointer",lineHeight:1,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
                  </div>
                );
              })}
              {/* Total row */}
              {manualBillForm.items.some(it=>parseFloat(it.qty)>0&&parseFloat(it.rate)>0) && (
                <div style={{display:"grid",gridTemplateColumns:"2fr 80px 80px 90px 28px",gap:6,padding:"8px 8px",background:"#F0FDF4",borderRadius:"0 0 6px 6px",borderTop:"2px solid #BBF7D0"}}>
                  <div style={{fontSize:11.5,fontWeight:700,color:"#1E293B",gridColumn:"1/4"}}>{t("common.total")}</div>
                  <div style={{fontSize:13,fontWeight:800,color:"#059669",textAlign:"right"}}>
                    {fmtC(manualBillForm.items.reduce((s,it)=>s+(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0),0))}
                  </div>
                  <div/>
                </div>
              )}
            </div>

            {/* Material katauti (Phase B) — Gross − SD − TDS − Material = Net */}
            {(() => {
              const g  = Math.round(manualBillForm.items.reduce((s,it)=>s+(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0),0)*100)/100;
              const ra = Math.round(g*(parseFloat(selWo?.retention_pct)||0))/100;
              const ta = Math.round(g*(parseFloat(selWo?.tds_pct)||0))/100;
              return (
                <div style={{marginBottom:14}}>
                  <MaterialKatauti wo={selWo} room={g-ra-ta} fmtC={fmtC} inpStyle={inpStyle} onChange={setManualMat}/>
                  {g>0 && <div style={{marginTop:8,fontSize:11.5,color:T.t2,textAlign:"right"}}>
                    {t("subcon.mat_net_line",{gross:fmtC(g),sd:fmtC(ra),tds:fmtC(ta),mat:fmtC(manualMat.amount),net:fmtC(Math.round((g-ra-ta-manualMat.amount)*100)/100)})}
                  </div>}
                </div>
              );
            })()}

            {/* Footer buttons */}
            <div style={{display:"flex",justifyContent:"flex-end",gap:10}}>
              <button onClick={()=>setShowManualRaBill(false)}
                style={{padding:"8px 18px",borderRadius:6,background:"#F1F5F9",color:"#475569",border:"1px solid #CBD5E1",fontSize:12,fontWeight:600,cursor:"pointer"}}>
               {t("common.cancel")}
              </button>
              <button onClick={submitManualRaBill} disabled={manualBillSaving}
                style={{padding:"8px 20px",borderRadius:6,background:manualBillSaving?"#A78BFA":"#7C3AED",color:"white",border:"none",fontSize:12,fontWeight:700,cursor:manualBillSaving?"not-allowed":"pointer"}}>
                {manualBillSaving?t("common.saving_2"):t("subcon.save_manual_bill")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT RA BILL MODAL */}
      {showEditBillModal && editBill && (() => {
        // ── helpers to recompute net from current retention/TDS ──
        // Same maths as the server: SD and TDS both on gross.
        const recalcNet = (g, retPct, tdsPct) => {
          const retAmt = Math.round(g * retPct) / 100;
          const tdsAmt = Math.round(g * tdsPct) / 100;
          return { retention_amt: retAmt, tds_amt: tdsAmt, net_payable: Math.round((g - retAmt - tdsAmt) * 100) / 100 };
        };
        // Out-of-BOQ bill lines carry their own description — the server
        // refuses line edits there (would wipe them); date / SD / TDS / remark ok.
        const linesLocked = editBill.source === "free_form";
        // Recompute gross from edited item cumulative qtys
        const recalcGross = (items) => {
          return items.reduce((s, it) => {
            if (it.milestone_kind === "percent") return s + parseFloat(it.this_bill_amount || 0);
            const rate = parseFloat(it.rate || 0);
            const cum  = parseFloat(it._editCum ?? it.cumulative_qty ?? 0);
            const prev = parseFloat(it.prev_cumulative || 0);
            return s + Math.max(0, cum - prev) * rate;
          }, 0);
        };

        const editItems = (editBill.items || []).filter(it => it.is_active !== 0);
        const showItems = editItems.length > 0;
        // Material katauti (Phase B) — Net = Gross − SD − TDS − Material. Over-bill ka jod bill katauti nahi leta.
        const matOk = !editBill.linked_bill_id;
        const editRoom = (parseFloat(editBill.gross_amount)||0) - (parseFloat(editBill.retention_amt)||0) - (parseFloat(editBill.tds_amt)||0);
        const netShown = Math.round((editRoom - (matOk ? (editMat.amount||0) : 0)) * 100) / 100;

        return (
          <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center"}}>
            <div style={{background:T.surface,borderRadius:10,width:"min(640px,96vw)",maxHeight:"92vh",overflowY:"auto",padding:20,boxShadow:"0 20px 50px rgba(0,0,0,0.2)"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                <div style={{fontSize:14,fontWeight:700,color:T.t1}}>{t("subcon.edit_ra_bill_bill_no", { bill_no: editBill.bill_no })}</div>
                <button onClick={()=>{setShowEditBillModal(false);setEditBill(null);}} style={{background:"none",border:"none",cursor:"pointer",color:T.t4,fontSize:18}}>×</button>
              </div>

              {/* Date + Status. Status is NOT editable here any more — picking
                  "Approved" in this dropdown used to skip the approval chain. */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12}}>
                <div>
                  <label style={lblStyle}>{t("common.bill_date")}</label>
                  <input type="date" value={(editBill.bill_date||"").split("T")[0]}
                    onChange={e=>setEditBill(p=>({...p,bill_date:e.target.value}))} style={inpStyle}/>
                </div>
                <div>
                  <label style={lblStyle}>{t("common.status")}</label>
                  <div style={{...inpStyle,background:T.surfaceB,color:T.t2,fontWeight:700}}>{editBill.status||"—"}</div>
                </div>
              </div>
              {(editBill.status==="Approved"||editBill.status==="Rejected") && (
                <div style={{marginBottom:12,padding:"8px 10px",borderRadius:6,background:"#FFFBEB",border:"1px solid #FCD34D",fontSize:11,color:"#92400E",lineHeight:1.45}}>
                  {editBill.status==="Approved" ? t("subcon.edit_reapproval_note") : t("subcon.edit_rejected_note")}
                </div>
              )}
              {linesLocked && showItems && (
                <div style={{marginBottom:10,padding:"7px 10px",borderRadius:6,background:T.surfaceB,border:"1px solid "+T.b1,fontSize:11,color:T.t3,lineHeight:1.45}}>
                  {t("subcon.free_form_readonly")}
                </div>
              )}

              {/* ── Item Quantities ── */}
              {showItems && (
                <div style={{marginBottom:12}}>
                  <div style={{fontSize:11,fontWeight:700,color:T.t2,textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>
                   {t("subcon.item_quantities_cumulative")}
                  </div>
                  <div className="gbf-box" style={{border:"1px solid "+T.b1,borderRadius:7,overflow:"hidden"}}>
                    <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 85px 90px",gap:6,padding:"6px 10px",background:T.surfaceB,borderBottom:"1px solid "+T.b1}}>
                      {["Description","Unit","Prev Cum","This Cum ▼","This Bill Amt"].map((h,i)=>(
                        <span key={h} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:i>=2?"right":"left"}}>{h}</span>
                      ))}
                    </div>
                    {editItems.map((it,idx) => {
                      const prev    = parseFloat(it.prev_cumulative || 0);
                      const cumVal  = parseFloat(it._editCum ?? it.cumulative_qty ?? 0);
                      const rate    = parseFloat(it.rate || 0);
                      // % stage lines have no qty (amount = the stage); free-form
                      // lines can't change here — both read-only.
                      const locked  = linesLocked || it.milestone_kind === "percent";
                      const thisQty = Math.max(0, cumVal - prev);
                      const amt     = locked ? parseFloat(it.this_bill_amount || 0) : Math.round(thisQty * rate * 100) / 100;
                      const overWO  = !locked && it.wo_qty && cumVal > parseFloat(it.wo_qty);
                      const belowPrev = !locked && cumVal < prev - 0.0001;
                      const bad     = overWO || belowPrev;
                      return (
                        <div key={it.id||idx} title={belowPrev ? t("subcon.below_prev") : undefined} style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 85px 90px",gap:6,padding:"7px 10px",borderBottom:"1px solid "+T.b1,alignItems:"center",background:bad?"#FEF2F2":"white"}}>
                          <span style={{fontSize:11.5,color:T.t1,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.description||("Item #"+it.wo_item_id)}</span>
                          <span style={{fontSize:11,color:T.t4,textAlign:"right"}}>{it.unit||""}</span>
                          <span style={{fontSize:11,color:T.t3,textAlign:"right"}}>{prev}</span>
                          <input type="number" value={it._editCum ?? it.cumulative_qty ?? ""}
                            onChange={e => {
                              const newItems = editItems.map((x,i) => i===idx ? {...x, _editCum: e.target.value} : x);
                              const newGross = Math.round(recalcGross(newItems) * 100) / 100;
                              const retPct = parseFloat(editBill.retention_pct ?? 0);
                              const tdsPct = parseFloat(editBill.tds_pct ?? 0);
                              setEditBill(p => ({
                                ...p,
                                items: newItems,
                                gross_amount: newGross,
                                ...recalcNet(newGross, retPct, tdsPct),
                              }));
                            }}
                            style={{...inpStyle,padding:"5px 7px",fontSize:11,textAlign:"right",
                              borderColor: bad ? T.red : T.b1,
                              color: bad ? T.red : T.t1,
                              background: locked ? T.surfaceB : "white"}}/>
                          <span style={{fontSize:12,fontWeight:700,color:amt>0?T.grn:T.t4,textAlign:"right"}}>{amt>0?fmtC(amt):"—"}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Gross / Retention / TDS / Net */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12}}>
                <div>
                  {/* Gross always comes from the lines (server re-derives it) */}
                  <label style={lblStyle}>{t("subcon.gross_from_items")}</label>
                  <input type="number" value={editBill.gross_amount ?? 0} disabled
                    style={{...inpStyle,background:T.surfaceB,color:T.t3,fontWeight:700}}/>
                </div>
                <div>
                  <label style={lblStyle}>{t("subcon.net_payable_auto")}</label>
                  <input type="number" value={netShown} disabled
                    style={{...inpStyle,background:T.surfaceB,color:T.t3,fontWeight:700}}/>
                </div>
                <div>
                  <label style={lblStyle}>{t("common.retention")}</label>
                  <input type="number" min={0} max={100}
                    value={editBill.retention_pct ?? ""}
                    onChange={e=>{
                      const r = parseFloat(e.target.value) || 0;
                      const g = parseFloat(editBill.gross_amount) || 0;
                      const tdsPct = parseFloat(editBill.tds_pct ?? 0);
                      setEditBill(p=>({...p, retention_pct:r, ...recalcNet(g, r, tdsPct)}));
                    }}
                    placeholder="0"
                    style={inpStyle}/>
                </div>
                <div>
                  <label style={lblStyle}>{t("common.tds")}</label>
                  <input type="number" min={0} max={100}
                    value={editBill.tds_pct ?? ""}
                    onChange={e=>{
                      const tp = parseFloat(e.target.value) || 0;
                      const g = parseFloat(editBill.gross_amount) || 0;
                      const retPct = parseFloat(editBill.retention_pct ?? 0);
                      setEditBill(p=>({...p, tds_pct:tp, ...recalcNet(g, retPct, tp)}));
                    }}
                    placeholder="0"
                    style={inpStyle}/>
                </div>
              </div>

              {matOk && <div style={{marginBottom:12}}>
                <MaterialKatauti wo={selWo} billId={editBill.id} initial={editBill} room={editRoom} fmtC={fmtC} inpStyle={inpStyle} onChange={setEditMat}/>
              </div>}

              {/* Remark */}
              <div style={{marginBottom:14}}>
                <label style={lblStyle}>{t("subcon.remark_notes")}</label>
                <textarea value={editBill.remark||""} onChange={e=>setEditBill(p=>({...p,remark:e.target.value}))}
                  style={{...inpStyle,minHeight:55,resize:"vertical"}} placeholder={t("subcon.optional_notes")}/>
              </div>

              {/* Summary bar */}
              <div style={{display:"grid",gridTemplateColumns:"repeat("+(matOk&&hasMat(editMat.amount)?5:4)+",1fr)",gap:8,marginBottom:14,padding:"10px",background:T.surfaceB,borderRadius:7,border:"1px solid "+T.b1}}>
                {[
                  {l:t("common.gross"),  v:fmtC(editBill.gross_amount||0),    c:T.t1},
                  {l:t("subcon.ret"),   v:fmtC(editBill.retention_amt||0),   c:T.amb},
                  {l:"TDS",    v:fmtC(editBill.tds_amt||0),         c:T.red},
                  ...(matOk&&hasMat(editMat.amount)?[matTile(editMat.amount,fmtC)]:[]),
                  {l:t("subcon.net_pay"),v:fmtC(netShown),     c:T.grn},
                ].map(s=>(
                  <div key={s.l} style={{textAlign:"center"}}>
                    <div style={{fontSize:9,color:T.t4,textTransform:"uppercase",fontWeight:700}}>{s.l}</div>
                    <div style={{fontSize:13,fontWeight:800,color:s.c,fontVariantNumeric:"tabular-nums"}}>{s.v}</div>
                  </div>
                ))}
              </div>

              <div style={{display:"flex",gap:8}}>
                <button onClick={()=>{setShowEditBillModal(false);setEditBill(null);}}
                  style={{flex:1,padding:"9px",borderRadius:7,background:T.surfaceB,border:`1px solid ${T.b1}`,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>
                 {t("common.cancel")}
                </button>
                <button onClick={async()=>{
                    if (matOk && editMat.invalid) { alert(t("subcon.mat_reason_needed")); return; }
                    setEditBillSaving(true);
                    try {
                      // Money (gross / SD / TDS / net) and status are derived on the
                      // server — only the inputs go up.
                      const payload = {
                        bill_date:      (editBill.bill_date || "").split("T")[0] || undefined,
                        retention_pct:  parseFloat(editBill.retention_pct) || 0,
                        tds_pct:        parseFloat(editBill.tds_pct)       || 0,
                        remark:         editBill.remark,
                        ...(matOk ? (editMat.body || {}) : {}),
                      };
                      // Send edited items only if quantities were changed
                      const editedItems = editItems.filter(it => it._editCum !== undefined);
                      if (editedItems.length > 0 && !linesLocked) {
                        payload.items = editItems.map(it => ({
                          milestone_id:    it.milestone_id || null,
                          wo_item_id:      it.wo_item_id   || null,
                          cumulative_qty:  parseFloat(it._editCum ?? it.cumulative_qty ?? 0),
                          rate:            parseFloat(it.rate || 0),
                        }));
                      }
                      const res = await api.put("/subcon/ra-bills/"+editBill.id, payload, { timeoutMs: 30000 });
                      if (res.success) {
                        setShowEditBillModal(false); setEditBill(null); reloadWo();
                        if (res.data?.resubmitted) { alert(t("subcon.resubmitted_alert")); apiCache.refreshApprovals(); }
                      } else alert(res.message || "Update failed");
                    } catch(e) { alert("Error: "+e.message); }
                    setEditBillSaving(false);
                  }} disabled={editBillSaving}
                  style={{flex:2,padding:"9px",borderRadius:7,background:T.blu,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:"pointer",opacity:editBillSaving?0.6:1}}>
                  {editBillSaving ? t("common.saving_2") : t("subcon.save_changes")}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── TASK PICKER DRAWER (link milestone to project task) ─────────── */}
      {taskPickerFor !== null && (() => {
        const q = taskPickerSearch.trim().toLowerCase();
        const byId = {};
        for (const t of projectTasksSub) byId[t.id] = { ...t, _children: [] };
        const roots = [];
        for (const t of projectTasksSub) {
          const node = byId[t.id];
          if (t.parent_id && byId[t.parent_id]) byId[t.parent_id]._children.push(node);
          else roots.push(node);
        }
        const displayRows = [];
        if (q) {
          for (const t of projectTasksSub) {
            if ((t.title||t.name||"").toLowerCase().includes(q)) displayRows.push({ node: byId[t.id], depth: 0 });
          }
        } else {
          const walk = (node, depth) => {
            displayRows.push({ node, depth });
            if (node._children.length && taskPickerExpSub[node.id]) {
              for (const c of node._children) walk(c, depth + 1);
            }
          };
          for (const r of roots) walk(r, 0);
        }
        return (<>
          <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:330}}/>
          <div style={{position:"fixed",top:0,right:0,bottom:0,width:440,maxWidth:"95vw",background:"white",boxShadow:"-8px 0 24px rgba(0,0,0,0.2)",zIndex:331,display:"flex",flexDirection:"column"}}>
            <div style={{padding:"14px 18px",background:T.t1,color:"white",flexShrink:0}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                <div style={{fontSize:14,fontWeight:700}}>{t("estimate.link_to_project_task")}</div>
                <button onClick={()=>setTaskPickerFor(null)} style={{background:"none",border:"none",color:"rgba(255,255,255,0.65)",fontSize:20,cursor:"pointer",lineHeight:1}}>×</button>
              </div>
              <div style={{fontSize:10.5,color:"rgba(255,255,255,0.55)"}}>{t("subcon.pick_a_task_and_set_the")}</div>
            </div>
            {/* Trigger % */}
            <div style={{padding:"12px 18px",background:T.surfaceB,borderBottom:"1px solid "+T.b1,flexShrink:0}}>
              <label style={{fontSize:10,fontWeight:700,color:T.t3,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:".4px"}}>{t("estimate.trigger_at_task_completion")}</label>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <input type="range" min={0} max={100} step={5} value={linkTrigPct} onChange={e=>setLinkTrigPct(parseInt(e.target.value)||0)} style={{flex:1}}/>
                <input type="number" min={0} max={100} value={linkTrigPct} onChange={e=>setLinkTrigPct(Math.min(100,Math.max(0,parseInt(e.target.value)||0)))}
                  style={{width:60,padding:"4px 7px",borderRadius:5,border:"1.5px solid "+T.b1,fontSize:12,textAlign:"right",fontFamily:"inherit"}}/>
                <span style={{fontSize:12,fontWeight:700,color:T.blu}}>%</span>
              </div>
              <div style={{display:"flex",gap:5,marginTop:6}}>
                {[25,50,75,100].map(p=>(
                  <button key={p} onClick={()=>setLinkTrigPct(p)}
                    style={{flex:1,background:linkTrigPct===p?T.blu:"white",color:linkTrigPct===p?"white":T.t3,border:"1px solid "+(linkTrigPct===p?T.blu:T.b1),borderRadius:4,padding:"3px 6px",fontSize:10.5,fontWeight:600,cursor:"pointer"}}>
                    {p}%
                  </button>
                ))}
              </div>
            </div>
            {/* Search */}
            <div style={{padding:"10px 18px",borderBottom:"1px solid "+T.b1,flexShrink:0}}>
              <input value={taskPickerSearch} onChange={e=>setTaskPickerSearch(e.target.value)}
                placeholder={t("estimate.search_tasks")} autoFocus
                style={{width:"100%",padding:"7px 11px",borderRadius:6,border:"1.5px solid "+T.b1,fontSize:12,outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
            </div>
            {/* Task list */}
            <div style={{flex:1,overflowY:"auto",padding:"4px 0"}}>
              {projectTasksSub.length === 0 && (
                <div style={{padding:"36px 20px",textAlign:"center",color:T.t3,fontSize:12.5}}>{t("estimate.no_tasks_in_this_project_yet")}</div>
              )}
              {projectTasksSub.length > 0 && displayRows.length === 0 && (
                <div style={{padding:"30px 20px",textAlign:"center",color:T.t4,fontSize:12.5}}>{t("subcon.no_tasks_match_taskpickersearch", { taskPickerSearch })}</div>
              )}
              {displayRows.map(({ node: item, depth }) => {
                const isSel = linkSelTaskId === item.id;
                const taskName = item.title || item.name;
                const progress = Number(item.progress) || 0;
                const stC2 = item.status==="Completed"?T.grn:item.status==="Ongoing"?T.blu:item.status==="Hold"?T.red:T.t4;
                const hasKids = (item._children||[]).length > 0;
                return (
                  <div key={item.id} onClick={()=>setLinkSelTaskId(item.id)}
                    style={{padding:"10px 18px 10px "+(18+depth*18)+"px",borderBottom:"1px solid "+T.b1,cursor:"pointer",display:"flex",alignItems:"center",gap:8,background:isSel?"#EFF6FF":"white"}}
                    onMouseEnter={e=>{ if(!isSel) e.currentTarget.style.background="#F8FAFC"; }}
                    onMouseLeave={e=>{ if(!isSel) e.currentTarget.style.background="white"; }}>
                    {hasKids ? (
                      <button onClick={e=>{ e.stopPropagation(); setTaskPickerExpSub(p=>({...p,[item.id]:!p[item.id]})); }}
                        style={{background:"none",border:"none",cursor:"pointer",color:T.t3,fontSize:10,width:16,flexShrink:0,padding:0}}>
                        {taskPickerExpSub[item.id]?"▼":"▶"}
                      </button>
                    ) : <span style={{width:16,flexShrink:0}}/>}
                    <span style={{width:18,height:18,borderRadius:"50%",border:"2px solid "+(isSel?T.blu:T.b1),background:isSel?T.blu:"white",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
                      {isSel && <span style={{width:6,height:6,borderRadius:"50%",background:"white"}}/>}
                    </span>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:12.5,fontWeight:hasKids?700:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{taskName}</div>
                      <div style={{fontSize:10,color:T.t4,marginTop:2,display:"flex",gap:6}}>
                        <span style={{padding:"1px 6px",borderRadius:3,background:stC2+"22",color:stC2,fontWeight:600}}>{item.status||t("common.not_started")}</span>
                        <span>· {progress}%</span>
                      </div>
                      <div style={{marginTop:5,height:4,background:T.b1,borderRadius:2,overflow:"hidden"}}>
                        <div style={{width:progress+"%",height:"100%",background:progress>=linkTrigPct?T.grn:T.blu,transition:"width .2s"}}/>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Footer */}
            <div style={{padding:"12px 18px",borderTop:"1px solid "+T.b1,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0,background:T.surfaceB,gap:8}}>
              <button onClick={()=>setTaskPickerFor(null)} disabled={linkingTask}
                style={{background:"white",border:"1px solid "+T.b1,color:T.t2,borderRadius:6,padding:"7px 14px",fontSize:12,fontWeight:600,cursor:"pointer"}}>{t("common.cancel")}</button>
              <button onClick={confirmLinkTaskSub} disabled={linkingTask||!linkSelTaskId}
                style={{background:(!linkSelTaskId||linkingTask)?T.t4:T.blu,color:"white",border:"none",borderRadius:6,padding:"7px 18px",fontSize:12,fontWeight:700,cursor:(!linkSelTaskId||linkingTask)?"default":"pointer"}}>
                {linkingTask?t("estimate.linking"):t("estimate.link_task")}
              </button>
            </div>
          </div>
        </>);
      })()}
    </div>
  );
}

function NewWOModal({ subcons, setSubcons, projectId, project, fmtC, inpStyle, lblStyle, saving, setSaving, onClose, onSaved }) {
  const CATS       = ["Civil","Electrical","Plumbing","Finishing","Structural","MEP","Waterproofing","Painting","Tiling","Other"];
  const blankSection = () => ({ title:"", items:[{ description:"", unit:"", qty:"", rate:"", isLibrary:false }] });

  // ── WO Type ────────────────────────────────────────────────────────────
  // "manual"    → existing manual entry (sections + items typed by hand)
  // "package"   → pick subcon rate card package → sections+items auto-load
  // "item_wise" → browse work items from library → tick + qty
  const [woType, setWoType] = useState("manual");

  // ── Package mode state ─────────────────────────────────────────────────
  // Reads project.city_id + project.construction_type_id for auto-detect
  // Package/item-wise mode ki category ab Work Category master se aati hai
  // (pehle hardcoded TRADE_CATS thi) — Library -> Work Category wali list.
  const [pkgWorkCats,  setPkgWorkCats]  = useState([]);
  const [pkgConTypes,  setPkgConTypes]  = useState([]);
  const [pkgCities,    setPkgCities]    = useState([]);
  const [pkgSelType,   setPkgSelType]   = useState(null);
  const [pkgSelCity,   setPkgSelCity]   = useState(null);
  const [pkgTrade,     setPkgTrade]     = useState(null);
  const [pkgList,      setPkgList]      = useState([]);
  const [pkgSelPkg,    setPkgSelPkg]    = useState(null);
  const [pkgStructures,setPkgStructures]= useState([]);
  const [pkgCategories,setPkgCategories]= useState([]);
  const [pkgSecItems,  setPkgSecItems]  = useState({}); // {sid:[rows]}
  const [pkgAreas,     setPkgAreas]     = useState({}); // {sid: area override}
  const [pkgCollapsed, setPkgCollapsed] = useState({});

  // ── Item-wise mode state ───────────────────────────────────────────────
  const [iwItems,      setIwItems]      = useState([]); // all work items for city+type
  const [iwLoading,    setIwLoading]    = useState(false);
  const [iwTradeFilter,setIwTradeFilter]= useState("All");
  const [iwPicked,     setIwPicked]     = useState({}); // {id: qty}
  const [iwShowPicker, setIwShowPicker] = useState(false);
  const [iwSearch,     setIwSearch]     = useState("");
  const [iwManualItems,setIwManualItems]= useState([]); // [{description,unit,qty,rate}]

  // ── Package builder extras (estimate-like UX) ──────────────────────────
  const [pkgShowInfo,        setPkgShowInfo]        = useState(true);
  const [pkgEditMode,        setPkgEditMode]        = useState(false);
  const [pkgCatCollapsed,    setPkgCatCollapsed]    = useState({});   // {`${sid}:${catId}`:true}
  const [pkgCatAreas,        setPkgCatAreas]        = useState({});   // {`${sid}:${catId}`:area_override}
  const [pkgItemEdits,       setPkgItemEdits]       = useState({});   // {`${sid}:${catId}:${iid}`:{base,addOn,qty}}
  const [pkgExcludedItems,   setPkgExcludedItems]   = useState({});   // {`${sid}:${catId}:${iid}`:true}
  const [pkgAddedItems,      setPkgAddedItems]      = useState({});   // {`${sid}:${catId}`:[{name,unit,qty,rate}]}
  const [pkgAddItemForm,     setPkgAddItemForm]     = useState(null); // {sid,catId,catName,form:{}} | null
  const [pkgAddedCats,       setPkgAddedCats]       = useState({});   // {[sid]:[{catName, perItem, items:[{name,unit,qty,rate}]}]}
  const [pkgAddedSections,   setPkgAddedSections]   = useState([]);   // [{title,items:[{name,unit,qty,rate}]}]
  const [pkgAddSecOpen,      setPkgAddSecOpen]      = useState(false);
  const [pkgAddSecForm,      setPkgAddSecForm]      = useState({title:"",items:[{name:"",unit:"Sqft",qty:"",rate:""}]});
  // Cloudinary attachment (same pattern as EstimateBuilderModal)
  const CLOUD_NAME    = "dd632nqfm";
  const UPLOAD_PRESET = "gb_buildcon_drawings";
  const [woAttachUrl,  setWoAttachUrl]  = useState("");
  const [woAttachName, setWoAttachName] = useState("");
  const [woAttachSize, setWoAttachSize] = useState("");
  const [woAttaching,  setWoAttaching]  = useState(false);
  const uploadWoAttachment = async (file) => {
    setWoAttaching(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("upload_preset", UPLOAD_PRESET);
      fd.append("folder", "gb_buildcon/subcon_wo");
      const isPDF = file.type === "application/pdf" || /\.(pdf|dwg|dxf|doc|docx|xls|xlsx)$/i.test(file.name);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${isPDF?"raw":"image"}/upload`, { method:"POST", body:fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Upload failed");
      setWoAttachUrl(data.secure_url);
      setWoAttachName(file.name);
      setWoAttachSize(Math.round(file.size / 1024) + " KB");
    } catch(e) { alert(e.message || "Upload failed"); }
    finally { setWoAttaching(false); }
  };

  // Load base data for package/item-wise mode when modal opens
  useEffect(() => {
    if (woType === "manual") return;
    api.get("/library/work-categories").then(r => {
      if (r.success) setPkgWorkCats((r.data||[]).map(c => c.name));
    });
    api.get("/library/construction-types").then(r => {
      if (!r.success) return;
      setPkgConTypes(r.data||[]);
      // Auto-select from project
      if (project?.construction_type_id) {
        const match = (r.data||[]).find(t => Number(t.id)===Number(project.construction_type_id));
        if (match) setPkgSelType(match);
      }
    });
    api.get("/library/cities").then(r => {
      if (!r.success) return;
      setPkgCities(r.data||[]);
      if (project?.city_id) {
        const match = (r.data||[]).find(c => Number(c.id)===Number(project.city_id));
        if (match) setPkgSelCity(match);
      }
    });
    // eslint-disable-next-line
  }, [woType]);

  // Load packages when type + trade selected
  useEffect(() => {
    if (!pkgSelType || !pkgTrade) { setPkgList([]); setPkgSelPkg(null); return; }
    api.get(`/library/rate-packages?for=subcon&trade_category=${encodeURIComponent(pkgTrade)}&type_id=${pkgSelType.id}`)
      .then(r => { if (r.success) setPkgList(r.data||[]); });
    setPkgSelPkg(null);
    // eslint-disable-next-line
  }, [pkgSelType?.id, pkgTrade]);

  // Load package tree when pkg + city selected
  useEffect(() => {
    if (!pkgSelPkg || !pkgSelCity) { setPkgStructures([]); setPkgCategories([]); setPkgSecItems({}); return; }
    Promise.all([
      api.get(`/library/packages/${pkgSelPkg.id}/structures`),
      api.get(`/library/packages/${pkgSelPkg.id}/categories`),
    ]).then(([sr, cr]) => {
      const structs = sr.success ? sr.data||[] : [];
      setPkgStructures(structs);
      if (cr.success) setPkgCategories(cr.data||[]);
      if (structs.length) {
        Promise.all(structs.map(s =>
          api.get(`/library/rate-matrix?package_id=${pkgSelPkg.id}&city_id=${pkgSelCity.id}&structure_id=${s.id}`)
            .then(r => [s.id, r.success ? r.data||[] : []])
            .catch(() => [s.id, []])
        )).then(results => {
          const map = {}; const aMap = {};
          for (const [sid, rows] of results) {
            map[sid] = rows;
            // Pre-fill area from section default_qty
            const sec = structs.find(x => x.id === sid);
            if (sec?.default_qty) aMap[sid] = String(sec.default_qty);
          }
          setPkgSecItems(map);
          setPkgAreas(aMap);
        });
      }
    });
    // eslint-disable-next-line
  }, [pkgSelPkg?.id, pkgSelCity?.id]);

  // Load work items for item-wise mode
  useEffect(() => {
    if (woType !== "item_wise" || !pkgSelCity || !pkgSelType) { setIwItems([]); return; }
    setIwLoading(true);
    api.get(`/library/subcon-work-items?city_id=${pkgSelCity.id}&type_id=${pkgSelType.id}`)
      .then(r => { if (r.success) setIwItems(r.data||[]); })
      .catch(() => {})
      .finally(() => setIwLoading(false));
    // eslint-disable-next-line
  }, [woType, pkgSelCity?.id, pkgSelType?.id]);

  // Build sections from package mode for submit.
  // Maps 3-level (library section → category → item) to 2-level WO.
  // Each category becomes a WO section: "Section — Category" title.
  // Respects pkgExcludedItems (deleted) and pkgAddedItems (added in builder).
  const buildPackageSections = () => {
    const libSections = pkgStructures.flatMap(sec => {
      const area    = parseFloat(pkgAreas[sec.id] || sec.default_qty || 0);
      const perItem = !!Number(sec.per_item_qty);
      const cats    = pkgCategories.filter(c => c.structure_id === sec.id);
      return cats.map(cat => {
        const catKey     = `${sec.id}:${cat.id}`;
        const catArea    = pkgCatAreas[catKey] != null ? parseFloat(pkgCatAreas[catKey]) : area;
        const catRows    = (pkgSecItems[sec.id]||[]).filter(r =>
          Number(r.category_id)===Number(cat.id) || r.category_name===cat.category_name
        );
        // Library items (minus excluded)
        const libItems = catRows
          .filter(r => !pkgExcludedItems[`${sec.id}:${cat.id}:${r.item_id}`])
          .map(r => {
            const base  = getPkgItemBase(sec.id, cat.id, r.item_id, r);
            const addOn = getPkgItemAddOn(sec.id, cat.id, r.item_id, r);
            const qty   = perItem ? getPkgItemQty(sec.id, cat.id, r.item_id, r, area, true) : catArea;
            return { description: r.item_name || r.name, unit: r.unit || "Sqft", qty, rate: base + addOn };
          }).filter(i => i.description && i.rate > 0);
        // WO-added items for this category
        const addedItems = (pkgAddedItems[catKey]||[]).map(i => ({
          description: i.name, unit: i.unit||"Sqft", qty: parseFloat(i.qty)||0, rate: parseFloat(i.rate)||0,
        })).filter(i => i.description && i.rate > 0);
        const items = [...libItems, ...addedItems];
        const title = cat.category_name === sec.name ? cat.category_name : `${sec.name} — ${cat.category_name}`;
        return { title, items };
      }).filter(s => s.items.length > 0);
    });
    // Extra manual sections added in WO builder
    const extraSections = pkgAddedSections.map(sec => ({
      title: sec.title,
      items: sec.items.filter(i => i.name && parseFloat(i.rate||0)>0).map(i => ({
        description: i.name, unit: i.unit||"Sqft", qty: parseFloat(i.qty||0), rate: parseFloat(i.rate||0),
      })),
    })).filter(s => s.items.length > 0);
    return [...libSections, ...extraSections];
  };

  // Build sections from item-wise picks + manual items for submit
  const buildItemSections = () => {
    // Library-picked items grouped by category
    const groups = {};
    for (const [id, qty] of Object.entries(iwPicked).filter(([,q]) => parseFloat(q||0) > 0)) {
      const item = iwItems.find(i => String(i.id)===String(id));
      if (!item) continue;
      const cat = item.trade_category || "Work Items";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push({ description:item.name, unit:item.unit||"Sqft", qty:parseFloat(qty), rate:parseFloat(item.rate||0) });
    }
    const sections = Object.entries(groups).map(([title, items]) => ({ title, items }));
    // Manual items appended as their own section
    const manuals = iwManualItems.filter(it => it.description.trim() && parseFloat(it.rate||0) > 0);
    if (manuals.length) sections.push({ title:t("subcon.manual_items"), items: manuals.map(it => ({
      description: it.description.trim(), unit: it.unit||"Sqft",
      qty: parseFloat(it.qty||0), rate: parseFloat(it.rate||0),
    }))});
    return sections;
  };

  const [form, setForm] = useState({
    subcon_name:"", subcon_category:"Civil",
    description:"", retention_pct:5, tds_pct:2,
    start_date:"", end_date:"",
    material_mode:"company",   // Phase B — Material kiska?
    sections:[ blankSection() ],
  });
  const [libItems, setLibItems] = useState([]);
  const [showLibFor, setShowLibFor] = useState(null); // {secIdx, itemIdx}
  const [libSearch, setLibSearch] = useState("");
  const [secCollapsed, setSecCollapsed] = useState({});
  const [showAddSc, setShowAddSc] = useState(false);  // inline new-subcon modal
  const toggleSecCollapse = (si) => setSecCollapsed(p=>({...p,[si]:!p[si]}));

  // ── Library-backed subcon match: when user types/picks a name that
  //    matches an entry in /library/subcontractors, surface its
  //    labour_strength + trade as a chip, and auto-fill the category.
  const matchedSubcon = (subcons || []).find(
    s => (s.name || "").trim().toLowerCase() === (form.subcon_name || "").trim().toLowerCase()
  );
  useEffect(() => {
    if (matchedSubcon && matchedSubcon.trade) {
      // Best-effort map library "trade" to WO "category". If the trade
      // string contains one of CATS, use it; else leave whatever the
      // user picked.
      const hit = CATS.find(c => (matchedSubcon.trade || "").toLowerCase().includes(c.toLowerCase()));
      if (hit && hit !== form.subcon_category) setForm(p => ({ ...p, subcon_category: hit }));
    }
    // eslint-disable-next-line
  }, [matchedSubcon?.id]);

  // Load library items when category changes
  useEffect(()=>{
    api.get("/library/materials").then(r=>{
      if(r.success) setLibItems(r.data||[]);
    }).catch(()=>{});
  },[]);

  // Section helpers
  const addSection = () => setForm(p=>({...p, sections:[...p.sections, blankSection()]}));
  const removeSection = (si) => setForm(p=>({...p, sections:p.sections.filter((_,i)=>i!==si)}));
  const updateSection = (si, key, val) => setForm(p=>({...p, sections:p.sections.map((s,i)=>i===si?{...s,[key]:val}:s)}));
  const addItem = (si) => {
    setForm(p=>({...p, sections:p.sections.map((s,i)=>i===si?{...s,items:[...s.items,{description:"",unit:"",qty:"",rate:"",isLibrary:false}]}:s)}));
    // After React paints the new row, auto-focus its description field
    // so a keyboard-driven user can keep typing without reaching for
    // the mouse. setTimeout(0) defers until after the commit phase.
    setTimeout(() => {
      const sec = form.sections[si];
      if (!sec) return;
      // length BEFORE setForm settled = index of the brand-new row
      const newIdx = sec.items.length;
      const el = document.querySelector(`[data-wo-desc="new-${si}-${newIdx}"]`);
      if (el) el.focus();
    }, 0);
  };
  const removeItem = (si,ii) => setForm(p=>({...p, sections:p.sections.map((s,i)=>i===si?{...s,items:s.items.filter((_,j)=>j!==ii)}:s)}));
  const updateItem = (si,ii,key,val) => setForm(p=>({...p, sections:p.sections.map((s,i)=>i===si?{...s,items:s.items.map((it,j)=>j===ii?{...it,[key]:val}:it)}:s)}));

  // ── Line jodne ke 4 tareeke (23 Nov 2026) — Estimate se / Rate card se / Item-wise
  // (WoLinePicker) aur Manual (khaali line). Picker ki line section ke naam se judti
  // hai: usi naam ka section ho to usme, warna naya. Pehla khaali section badal jaata hai.
  const [picker, setPicker] = useState(null);          // "estimate" | "rate_card" | "item" | null
  const [apprReason, setApprReason] = useState("");
  const [apprAsk, setApprAsk] = useState(false);       // server ne wajah maangi
  const isBlankSec = (sec) => !sec.title.trim() && sec.items.every(i => !i.description && !i.qty && !i.rate);
  const addGroups = (groups) => {
    setForm(p => {
      let secs = p.sections.filter(sec => !isBlankSec(sec));
      for (const g of groups) {
        const k = secs.findIndex(sec => sec.title.trim().toLowerCase() === String(g.title || "").trim().toLowerCase());
        if (k >= 0) secs = secs.map((sec, i) => i === k ? { ...sec, items: [...sec.items.filter(i => i.description || i.qty || i.rate), ...g.items] } : sec);
        else secs = [...secs, { title: g.title || "", items: g.items }];
      }
      return { ...p, sections: secs.length ? secs : [blankSection()] };
    });
    setPicker(null);
  };
  const addManualLine = () => {
    if (!form.sections.length) { addSection(); return; }
    addItem(form.sections.length - 1);
  };
  // ── Payment schedule (29 Nov 2026, Prafull: "payment schedule us qnt ke anusar lage jaisa
  // estimate me — har section ya category me alag ya fir ek saath") — WoSchedule.js. Line par
  // sched = { from, parts }; server line ko hisson me todta hai. Copy ki line par nahi — uska schedule
  // copy hi laata hai (milestone wala WO ho to schedule lagane se bill ka raasta toot-ta).
  const schedable = (it) => !!String(it.description || "").trim() && !it.part_of && !(copyFrom && it.copy_item_id);
  const [schedBox, setSchedBox] = useState(null);      // { label, lines }
  const openSched = (scope) => {
    const lines = [];
    form.sections.forEach((sec, si) => {
      if (scope.si !== undefined && scope.si !== si) return;
      sec.items.forEach((it, ii) => {
        if (scope.ii !== undefined && scope.ii !== ii) return;
        if (!schedable(it)) return;
        lines.push({ key: si + ":" + ii, label: it.description, section: sec.title, unit: it.unit, rate: it.rate, sched: it.sched || null, estSched: it.estSched || null });
      });
    });
    if (!lines.length) { alert(t("subcon.ws_no_lines")); return; }
    const sec = scope.si !== undefined ? form.sections[scope.si] : null;
    const label = scope.ii !== undefined ? t("subcon.ws_scope_line", { name: lines[0].label })
      : sec ? t("subcon.ws_scope_sec", { name: sec.title || "#" + (scope.si + 1) }) : t("subcon.ws_scope_all");
    setSchedBox({ label, lines });
  };
  const applySched = (map) => {
    setForm(p => ({ ...p, sections: p.sections.map((sec, si) => ({ ...sec,
      items: sec.items.map((it, ii) => map.has(si + ":" + ii) ? { ...it, sched: map.get(si + ":" + ii) } : it) })) }));
    setSchedBox(null);
  };
  // ── Doosre WO se copy (23 Nov 2026) — format + payment schedule (WoCopyPicker) ──
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState(null);       // { id, label, method }
  const [srvFlags, setSrvFlags] = useState(() => new Set());   // server ne jin line par approval bataya
  const applyCopy = async (d) => {
    const hasLines = form.sections.some(sec => sec.items.some(i => i.description || i.qty || i.rate));
    if (hasLines && !window.confirm(t("subcon.copy_replace_q"))) return;
    // Rate card wali line par naye project ki city ka rate (chetavni ke liye)
    let cats = new Map();
    const r = await api.get(`/subcon/wo-pick/categories?project_id=${projectId}`).catch(() => null);
    if (r && r.success) cats = new Map(r.data.categories.map(c => [c.id, c]));
    setForm(p => ({
      ...p,
      subcon_name: p.subcon_name || d.wo.subcon_name || "",
      subcon_category: d.wo.subcon_category || p.subcon_category,
      description: d.wo.description || p.description,
      retention_pct: d.wo.retention_pct == null ? p.retention_pct : d.wo.retention_pct,
      tds_pct: d.wo.tds_pct == null ? p.tds_pct : d.wo.tds_pct,
      material_mode: d.wo.material_mode === "deduct" ? "deduct" : "company",
      sections: d.sections.map(sec => ({ title: sec.title || "", items: sec.items.map(i => {
        const c = i.work_category_id ? cats.get(i.work_category_id) : null;
        return { description: i.description, unit: i.unit || "", qty: String(i.qty), rate: String(i.rate), isLibrary: false,
          source: i.source || "manual", work_category_id: i.work_category_id || null, material_id: i.material_id || null,
          part_of: i.part_of || null, part_group: i.part_group || null, copy_item_id: i.id,
          card_rate: c && c.rate != null ? c.rate : null };
      }) })),
    }));
    setCopyFrom({ id: d.wo.id, label: (d.wo.subcon_name || "") + " · " + (d.wo.project_name || ""), method: d.schedule.billing_method });
    setSrvFlags(new Set());
    setCopyOpen(false);
  };
  // Section ka "Area": sqft wali line ki aam qty; badlo to un sab line ki qty (jo usi area par thi).
  const isSqft = (u) => /^(sq\.?\s*ft\.?|sqft|sft|sq\.?\s*feet|square\s*f(ee|oo)t)$/i.test(String(u || "").trim());
  // Box tab tak dikhe jab tak section me Sqft line hai (khaali karne par bhi — likhte waqt gayab na ho).
  const qKey = (q) => String(q ?? "").trim();
  const areaOf = (sec) => {
    const cnt = {};
    for (const i of sec.items) if (isSqft(i.unit)) cnt[qKey(i.qty)] = (cnt[qKey(i.qty)] || 0) + 1;
    const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    return top === undefined ? null : top;
  };
  const setArea = (si, v) => setForm(p => ({ ...p, sections: p.sections.map((sec, i) => {
    if (i !== si) return sec;
    const old = areaOf(sec);
    return { ...sec, items: sec.items.map(it => isSqft(it.unit) && old !== null && qKey(it.qty) === old ? { ...it, qty: v } : it) };
  }) }));
  // Server ka hi niyam (utils/subconRates): rate card se zyada rate, BOQ ke baaki se zyada qty.
  const lineFlags = (it) => {
    const out = [];
    if (it.card_rate != null && it.card_rate !== "" && (parseFloat(it.rate) || 0) > Number(it.card_rate) + 0.005) out.push({ kind: "rate", card: Number(it.card_rate) });
    if (it.source === "estimate" && it.balance != null && (parseFloat(it.qty) || 0) > Number(it.balance) + 0.0005) out.push({ kind: "qty", balance: Number(it.balance) });
    if (!out.length && srvFlags.has(it.description)) out.push({ kind: "rate" });
    return out;
  };
  const flaggedCount = form.sections.reduce((n, sec) => n + sec.items.filter(it => lineFlags(it).length).length, 0);
  const SRC_LABEL = { estimate: t("subcon.src_estimate"), rate_card: t("subcon.src_rate_card"), item: t("subcon.src_item") };

  // Pick from library
  const pickLibItem = (item) => {
    if(!showLibFor) return;
    const {secIdx,itemIdx} = showLibFor;
    updateItem(secIdx,itemIdx,"description",item.name);
    updateItem(secIdx,itemIdx,"unit",item.unit||"");
    updateItem(secIdx,itemIdx,"isLibrary",true);
    setShowLibFor(null); setLibSearch("");
  };

  const grandTotal = form.sections.reduce((st,sec)=>
    st + sec.items.reduce((s,it)=>s+(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0),0), 0
  );

  const submit = async () => {
    if(!form.subcon_name) return alert(t("subcon.subcontractor_required"));

    // Build sections based on wo_type
    let finalSections = [];
    if (woType === "package") {
      finalSections = buildPackageSections();
      if (!finalSections.length) return alert(t("subcon.package_has_no_items_with_rates"));
    } else if (woType === "item_wise") {
      finalSections = buildItemSections();
      if (!finalSections.length) return alert(t("subcon.select_at_least_one_item_with"));
    } else {
      // manual
      // Line hai par rate khaali / 0 → pehle chupchaap gir jaati thi; ab batao.
      const noRate = form.sections.flatMap(s => s.items).filter(i => i.description && parseFloat(i.qty) > 0 && !(parseFloat(i.rate) > 0));
      if (noRate.length) return alert(t("subcon.wo_rate_khaali", { n: noRate.length, item: noRate[0].description }));
      if (form.sections.some(s => !s.title.trim() && s.items.some(i => i.description))) return alert(t("subcon.wo_section_naam"));
      finalSections = form.sections.filter(s=>s.title.trim() && s.items.some(i=>i.description&&i.qty&&i.rate));
      if (!finalSections.length) return alert(t("subcon.at_least_1_section_with_items"));
      if (flaggedCount && apprReason.trim().length < 3) { setApprAsk(true); return alert(t("subcon.wo_approval_wajah_likho")); }
    }

    setSaving(true);
    const payload = {
      project_id:      projectId,
      wo_type:         woType,
      subcon_name:     form.subcon_name,
      subcon_category: form.subcon_category,
      description:     form.description,
      // 0% bhi sachchi value (SUB-04) — khaali chhoda to server default (5% / 2%)
      retention_pct:   form.retention_pct === "" ? undefined : parseFloat(form.retention_pct),
      tds_pct:         form.tds_pct === "" ? undefined : parseFloat(form.tds_pct),
      start_date:      form.start_date||null,
      end_date:        form.end_date||null,
      material_mode:   form.material_mode === "deduct" ? "deduct" : "company",
      sections: finalSections.map(s=>({
        title: s.title,
        items: s.items
          .filter(i => i.description && parseFloat(i.rate||0) > 0)
          .map(i=>({
            description: i.description,
            unit:        i.unit||"Sqft",
            qty:         parseFloat(i.qty||0),
            rate:        parseFloat(i.rate),
            // Line kahan se aayi (23 Nov 2026) — server isi se rate card / BOQ dekhta hai.
            source:           i.source || "manual",
            work_category_id: i.work_category_id || undefined,
            material_id:      i.material_id || undefined,
            estimate_item_id: i.estimate_item_id || undefined,
            // Copy (23 Nov 2026): hisse aur kis purani line se — schedule usi se
            part_of:          i.part_of || undefined,
            part_group:       i.part_group || undefined,
            copy_item_id:     copyFrom ? (i.copy_item_id || undefined) : undefined,
            // Payment schedule (29 Nov 2026): server line ko inhi hisson me todta hai
            parts:            i.part_of || (copyFrom && i.copy_item_id) ? undefined : partsBody(i.sched),
          })),
      })).filter(s=>s.items.length>0),
      approval_reason: apprReason.trim() || undefined,
      copy_from_wo_id: copyFrom ? copyFrom.id : undefined,
    };
    const res = await api.post("/subcon/work-orders", payload)
      .catch(e=>({success:false,message:e?.message||"Network error"}));
    setSaving(false);
    if(res.success) {
      const ca = res.data && res.data.create_approval;
      const cs = res.data && res.data.copied_schedule;
      const notes = [];
      if (ca && ca.status === "Pending") notes.push(t("subcon.wo_bana_approval_baaki", { n: ca.lines }));
      if (cs && cs.billing_method !== "manual") notes.push(t("subcon.copy_done_sched", { n: cs.rate_items || cs.percent }));
      if (copyFrom) notes.push(t("subcon.copy_task_note"));
      if (notes.length) alert(notes.join("\n\n"));
      onSaved();
    } else if (res.code === "WO_APPROVAL_REASON") {
      setApprAsk(true);
      setSrvFlags(new Set(((res.data && res.data.flagged) || []).map(x => x.description)));
      alert(res.message);
    } else {
      const errMsg = res.message || res.error || `Server error (${res._status||500})`;
      alert("Create Work Order failed:\n" + errMsg);
    }
  };

  const filteredLib = libItems.filter(i=>
    !libSearch || i.name.toLowerCase().includes(libSearch.toLowerCase())
  );

  // True when package is selected and we show full-screen builder
  const pkgBuilderMode = woType === "package" && pkgSelPkg !== null;
  // Helper: effective rate for a rate-matrix row
  const effR = (r) => r.base_rate != null
    ? parseFloat(r.base_rate||0) + parseFloat(r.add_on_rate||0)
    : parseFloat(r.rate||0);
  // Package builder math helpers
  const getPkgItemBase  = (sid,catId,iid,row) => pkgItemEdits[`${sid}:${catId}:${iid}`]?.base   ?? (row.base_rate != null ? parseFloat(row.base_rate||0) : parseFloat(row.rate||0) - parseFloat(row.add_on_rate||0));
  const getPkgItemAddOn = (sid,catId,iid,row) => pkgItemEdits[`${sid}:${catId}:${iid}`]?.addOn  ?? parseFloat(row.add_on_rate||0);
  const getPkgItemQty   = (sid,catId,iid,row,secArea,perItem) => perItem
    ? (pkgItemEdits[`${sid}:${catId}:${iid}`]?.qty ?? parseFloat(row.qty||0))
    : secArea;
  const patchPkgItem = (sid,catId,iid,patch) =>
    setPkgItemEdits(p=>({...p,[`${sid}:${catId}:${iid}`]:{...(p[`${sid}:${catId}:${iid}`]||{}),...patch}}));
  // Compute package grand total for footer
  const pkgGrandTotal = pkgStructures.reduce((gt,sec)=>{
    const area = parseFloat(pkgAreas[sec.id]||sec.default_qty||0);
    const perItem = !!Number(sec.per_item_qty);
    const cats = pkgCategories.filter(c=>c.structure_id===sec.id);
    return gt + cats.reduce((st,cat)=>{
      const rows = (pkgSecItems[sec.id]||[]).filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name));
      return st + rows.reduce((ct,r)=>{
        const base=getPkgItemBase(sec.id,cat.id,r.item_id,r);
        const addOn=getPkgItemAddOn(sec.id,cat.id,r.item_id,r);
        const qty=getPkgItemQty(sec.id,cat.id,r.item_id,r,area,perItem);
        const catAreaKey=`${sec.id}:${cat.id}`;
        const catArea=pkgCatAreas[catAreaKey]!=null?parseFloat(pkgCatAreas[catAreaKey]):area;
        return ct+(base+addOn)*(perItem?qty:catArea);
      },0);
    },0);
  },0);

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{background:T.surface,borderRadius:pkgBuilderMode?0:12,
        width:pkgBuilderMode?"100vw":"min(780px,96vw)",
        height:pkgBuilderMode?"100vh":"auto",
        maxHeight:pkgBuilderMode?"100vh":"90vh",
        display:"flex",flexDirection:"column",boxShadow:"0 24px 64px rgba(0,0,0,0.3)"}}>
        {/* Header */}
        <div style={{background:"#0F172A",padding:"13px 18px",borderRadius:pkgBuilderMode?"0":"12px 12px 0 0",display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexShrink:0}}>
          <div>
            <div style={{fontSize:14,fontWeight:700,color:"white",marginBottom:8}}>{t("subcon.new_work_order")}</div>
            {/* WO Type toggle */}
            <div style={{display:"flex",gap:6}}>
              {/* 23 Nov 2026: purana "Item-wise" (subcon_work_items) ab "Line se" ke andar
                  material + installation rate wala Item-wise hai. */}
              {[
                {id:"manual",    icon:"", label:t("subcon.way_tab_lines")},
                {id:"package",   icon:"", label:t("subcon.package")},
              ].map(m=>(
                <button key={m.id} onClick={()=>setWoType(m.id)} style={{
                  padding:"5px 12px", borderRadius:6, fontSize:11, fontWeight:700, cursor:"pointer",
                  border:`1.5px solid ${woType===m.id?"rgba(255,255,255,0.6)":"rgba(255,255,255,0.2)"}`,
                  background:woType===m.id?"rgba(255,255,255,0.2)":"transparent",
                  color:woType===m.id?"white":"rgba(255,255,255,0.5)",
                  display:"flex", alignItems:"center", gap:5,
                }}>
                  {m.icon} {m.label}
                </button>
              ))}
              <span style={{fontSize:10,color:"rgba(255,255,255,0.35)",alignSelf:"center",marginLeft:4}}>
                {woType==="manual" ? t("subcon.way_tab_lines_sub") : woType==="package" ? t("subcon.load_from_subcon_rate_card") : t("subcon.pick_individual_items_from_library")}
              </span>
            </div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"rgba(255,255,255,0.5)",fontSize:20,cursor:"pointer",lineHeight:1,marginTop:2}}>×</button>
        </div>

        <div style={{flex:1,overflowY:"auto",padding:pkgBuilderMode?"0":"16px"}}>
          {/* ── PACKAGE BUILDER: estimate-style full-screen body ─── */}
          {pkgBuilderMode && (
            <div style={{maxWidth:1200,margin:"0 auto",padding:"16px 20px 24px"}}>
              {/* Info Panel */}
              <div style={{background:"white",borderRadius:10,border:"1px solid #E5E7EB",marginBottom:14}}>
                <div onClick={()=>setPkgShowInfo(s=>!s)}
                  style={{padding:"10px 14px",cursor:"pointer",display:"flex",alignItems:"center",gap:10,
                    borderBottom:pkgShowInfo?"1px solid #E5E7EB":"none"}}>
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth={2.5}
                    style={{transition:"transform .15s",transform:pkgShowInfo?"rotate(90deg)":"rotate(0deg)"}}>
                    <polyline points="9 18 15 12 9 6"/>
                  </svg>
                  <span style={{fontSize:12,fontWeight:700,color:"#0F172A",textTransform:"uppercase",letterSpacing:".4px"}}>{t("subcon.wo_settings")}</span>
                  <span style={{fontSize:11,color:"#64748B",marginLeft:"auto"}}>{t("subcon.retention_retention_pct_tds_tds_pct", { retention_pct: form.retention_pct, tds_pct: form.tds_pct, woAttachUrl: woAttachUrl?t("subcon.attached"):"" })}</span>
                </div>
                {pkgShowInfo && (() => {
                  const inpC={width:"100%",padding:"5px 8px",borderRadius:5,border:"1.5px solid #D1D5DB",fontSize:12,outline:"none",fontFamily:"inherit",boxSizing:"border-box"};
                  const lblC={fontSize:9.5,fontWeight:700,color:"#6B7280",display:"block",marginBottom:3,textTransform:"uppercase",letterSpacing:".4px"};
                  return (
                    <div style={{padding:"12px 14px"}}>
                      {/* Row 1: Subcon + Description */}
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:9}}>
                        <div>
                          <label style={lblC}>{t("common.subcontractor")} <span style={{color:"#DC2626"}}>*</span></label>
                          <div style={{display:"flex",gap:6}}>
                            <input list="sc-list-wo-pkg" value={form.subcon_name}
                              onChange={e=>setForm(p=>({...p,subcon_name:e.target.value}))}
                              placeholder={t("subcon.select_from_library_or_type")}
                              style={{...inpC,flex:1,border:`1.5px solid ${!form.subcon_name?"#FCA5A5":"#D1D5DB"}`}}/>
                            <datalist id="sc-list-wo-pkg">
                              {subcons.map(s=><option key={s.id} value={s.name}/>)}
                            </datalist>
                          </div>
                        </div>
                        <div>
                          <label style={lblC}>{t("estimate_builder.description_note")}</label>
                          <input value={form.description||""} onChange={e=>setForm(p=>({...p,description:e.target.value}))}
                            placeholder={t("subcon.optional_scope_summary")} style={inpC}/>
                        </div>
                      </div>
                      {/* Row 2: Retention / TDS / Start / End */}
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1.3fr 1.3fr",gap:10,marginBottom:9}}>
                        <div><label style={lblC}>{t("common.retention")}</label>
                          <input type="number" value={form.retention_pct} onChange={e=>setForm(p=>({...p,retention_pct:e.target.value}))} style={{...inpC,textAlign:"right"}}/></div>
                        <div><label style={lblC}>{t("common.tds")}</label>
                          <input type="number" value={form.tds_pct} onChange={e=>setForm(p=>({...p,tds_pct:e.target.value}))} style={{...inpC,textAlign:"right"}}/></div>
                        <div><label style={lblC}>{t("common.start_date")}</label>
                          <input type="date" value={form.start_date||""} onChange={e=>setForm(p=>({...p,start_date:e.target.value}))} style={inpC}/></div>
                        <div><label style={lblC}>{t("common.end_date")}</label>
                          <input type="date" value={form.end_date||""} onChange={e=>setForm(p=>({...p,end_date:e.target.value}))} style={inpC}/></div>
                      </div>
                      <div style={{marginBottom:9}}>
                        <WoMaterialMode value={form.material_mode} onChange={v=>setForm(p=>({...p,material_mode:v}))}/>
                      </div>
                      {/* Row 3: Attachment + Category */}
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                        <div>
                          <label style={lblC}>{t("estimate_builder.attachment")}</label>
                          {!woAttachUrl ? (
                            <label style={{display:"flex",alignItems:"center",gap:6,padding:"5px 10px",borderRadius:5,
                              border:"1.5px dashed #94A3B8",background:"white",cursor:woAttaching?"not-allowed":"pointer",fontSize:11.5,color:"#475569",fontWeight:600}}>
                              <span style={{fontSize:13}}>📎</span>
                              {woAttaching?t("estimate_builder.uploading"):t("estimate_builder.attach_pdf_image_dwg")}
                              <input type="file" accept=".pdf,.dwg,.dxf,.doc,.docx,.xls,.xlsx,image/*"
                                onChange={e=>{const f=e.target.files?.[0];if(f)uploadWoAttachment(f);e.target.value="";}}
                                disabled={woAttaching} style={{display:"none"}}/>
                            </label>
                          ) : (
                            <div style={{display:"flex",alignItems:"center",gap:6,padding:"5px 10px",borderRadius:5,border:"1.5px solid #93C5FD",background:"#EFF6FF",fontSize:11.5,color:"#1D4ED8"}}>
                              <a href={woAttachUrl} target="_blank" rel="noreferrer"
                                style={{flex:1,color:"#1D4ED8",textDecoration:"none",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                                📎 {woAttachName} <span style={{color:"#64748B"}}>· {woAttachSize}</span>
                              </a>
                              <button onClick={()=>{setWoAttachUrl("");setWoAttachName("");setWoAttachSize("");}}
                                style={{background:"none",border:"none",color:"#DC2626",cursor:"pointer",fontSize:14,lineHeight:1,padding:0}}>×</button>
                            </div>
                          )}
                        </div>
                        <div>
                          <label style={lblC}>{t("master_library.work_category")}</label>
                          <div style={{fontSize:12,color:T.t3,fontWeight:600,padding:"5px 0"}}>{pkgTrade} — {pkgSelPkg?.name}</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Package picker compact row */}
              <div style={{background:"white",borderRadius:8,border:"1px solid #E5E7EB",padding:"10px 14px",marginBottom:12,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
                <span style={{fontSize:11,fontWeight:700,color:"#64748B",textTransform:"uppercase",letterSpacing:".4px"}}>{pkgSelType?.name} · {pkgSelCity?.name}</span>
                <span style={{color:"#CBD5E1"}}>›</span>
                {pkgList.map(p=>(
                  <button key={p.id} onClick={()=>setPkgSelPkg(p)} style={{
                    padding:"4px 12px",borderRadius:6,fontSize:12,fontWeight:700,cursor:"pointer",
                    border:`2px solid ${pkgSelPkg?.id===p.id?"#2563EB":"#E5E7EB"}`,
                    background:pkgSelPkg?.id===p.id?"#EFF6FF":"white",
                    color:pkgSelPkg?.id===p.id?"#2563EB":"#374151"}}>
                    {p.name}{p.sqft_rate>0&&<span style={{fontSize:10,fontWeight:500,marginLeft:4,opacity:.7}}>{t("subcon.rs_number_sqft", { Number: Number(p.sqft_rate).toLocaleString() })}</span>}
                  </button>
                ))}
              </div>

              {/* ── Section / Category / Item tree — estimate-style ── */}
              {pkgSelPkg && (<>
                {pkgStructures.length>0 && pkgStructures.every(sec=>(pkgSecItems[sec.id]||[]).every(r=>effR(r)===0)) && (
                  <div style={{background:"#FFFBEB",border:"1px solid #FCD34D",borderRadius:8,padding:"9px 13px",marginBottom:10,fontSize:12,color:"#92400E",display:"flex",alignItems:"center",gap:8}}>
                   {t("subcon.rates_not_set_go_to")} <b>{t("subcon.library_subcon_rate_card")}</b>{t("subcon.select_this_package_set_rates_and")}
                  </div>
                )}
                {pkgStructures.length>0 && (
                  <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:8}}>
                    <button onClick={()=>setPkgEditMode(m=>!m)}
                      style={{padding:"5px 13px",borderRadius:6,fontSize:11.5,fontWeight:700,cursor:"pointer",
                        background:pkgEditMode?"#10B981":"white",border:"1.5px solid "+(pkgEditMode?"#10B981":"#94A3B8"),
                        color:pkgEditMode?"white":"#334155",display:"flex",alignItems:"center",gap:5}}>
                      {pkgEditMode?t("common.done_editing"):t("common.edit_package")}
                    </button>
                    <span style={{fontSize:10.5,color:"#64748B"}}>{pkgEditMode?t("subcon.override_rates_qty_per_item"):t("subcon.click_to_override_rates_or_qty")}</span>
                  </div>
                )}
                {pkgStructures.map(sec=>{
                  const secArea=parseFloat(pkgAreas[sec.id]||sec.default_qty||0);
                  const perItem=!!Number(sec.per_item_qty);
                  const sCol=!!pkgCollapsed[sec.id];
                  const cats=pkgCategories.filter(c=>c.structure_id===sec.id);
                  const secBase=cats.reduce((sb,cat)=>sb+(pkgSecItems[sec.id]||[]).filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name)).reduce((b,r)=>b+getPkgItemBase(sec.id,cat.id,r.item_id,r),0),0);
                  const secAddOn=cats.reduce((sa,cat)=>sa+(pkgSecItems[sec.id]||[]).filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name)).reduce((a,r)=>a+getPkgItemAddOn(sec.id,cat.id,r.item_id,r),0),0);
                  const secTotal=cats.reduce((st,cat)=>{
                    const ck=`${sec.id}:${cat.id}`;
                    const ca=pkgCatAreas[ck]!=null?parseFloat(pkgCatAreas[ck]):secArea;
                    return st+(pkgSecItems[sec.id]||[]).filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name)).reduce((ct,r)=>{
                      const b=getPkgItemBase(sec.id,cat.id,r.item_id,r);
                      const a=getPkgItemAddOn(sec.id,cat.id,r.item_id,r);
                      const q=perItem?getPkgItemQty(sec.id,cat.id,r.item_id,r,secArea,true):ca;
                      return ct+(b+a)*q;
                    },0);
                  },0);
                  return(
                    <div key={sec.id} style={{background:"white",borderRadius:10,border:"1px solid #E5E7EB",marginBottom:12,overflow:"hidden"}}>
                      <div style={{display:"flex",alignItems:"center",gap:10,padding:"11px 16px",background:"#0F172A",color:"white"}}>
                        <span onClick={()=>setPkgCollapsed(p=>({...p,[sec.id]:!p[sec.id]}))} style={{cursor:"pointer",display:"flex"}}>
                          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth={2.5}
                            style={{transition:"transform .15s",transform:sCol?"rotate(0deg)":"rotate(90deg)"}}>
                            <polyline points="9 18 15 12 9 6"/>
                          </svg>
                        </span>
                        <span style={{fontWeight:700,fontSize:14,flex:1}}>{sec.name}</span>
                        <span style={{fontSize:11,color:"rgba(255,255,255,0.45)"}}>· {cats.length} {cats.length===1?"category":"categories"}</span>
                        {perItem&&<span style={{fontSize:9,color:"#FCD34D",background:"rgba(245,158,11,0.2)",padding:"2px 7px",borderRadius:4,fontWeight:700}}>{t("common.per_item_qty")}</span>}
                        <div style={{display:"flex",gap:10,alignItems:"center",fontSize:11.5,fontWeight:600}}>
                          {!perItem&&<>
                            <span style={{color:"rgba(255,255,255,0.6)"}}>{t("common.base")} <strong style={{color:"white"}}>{t("subcon.rs_math", { Math: Math.round(secBase).toLocaleString("en-IN") })}</strong></span>
                            <span style={{color:"rgba(255,255,255,0.6)"}}>{t("common.add_on")} <strong style={{color:"#F59E0B"}}>{t("subcon.rs_math", { Math: Math.round(secAddOn).toLocaleString("en-IN") })}</strong></span>
                            <span style={{padding:"3px 9px",background:"#CCFBF1",color:"#0D9488",borderRadius:4,fontWeight:700}}>{t("subcon.rs_math_sqft", { Math: Math.round(secBase+secAddOn).toLocaleString("en-IN") })}</span>
                            <span style={{display:"flex",alignItems:"center",gap:4}}>
                              <span style={{color:"rgba(255,255,255,0.55)",fontSize:11}}>{t("common.area")}</span>
                              <input type="number" value={pkgAreas[sec.id]||""} onChange={e=>setPkgAreas(p=>({...p,[sec.id]:e.target.value}))}
                                onClick={e=>e.stopPropagation()} placeholder="0"
                                style={{width:80,padding:"5px 8px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12,fontWeight:700,
                                  border:"1.5px solid rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.08)",color:"white",outline:"none"}}/>
                            </span>
                          </>}
                          <span style={{color:"rgba(255,255,255,0.6)"}}>{t("common.total")} <strong style={{color:"#CCFBF1",fontSize:13}}>{t("subcon.rs_math", { Math: Math.round(secTotal).toLocaleString("en-IN") })}</strong></span>
                        </div>
                      </div>
                      {!sCol&&(
                        <div style={{padding:10}}>
                          {cats.length===0&&<div style={{padding:"14px",textAlign:"center",color:"#9CA3AF",fontSize:12.5}}>{t("subcon.no_categories_add_via_library_subcon")}</div>}
                          {cats.map(cat=>{
                            const ck=`${sec.id}:${cat.id}`;
                            const catCol=!!pkgCatCollapsed[ck];
                            const catAOv=pkgCatAreas[ck];
                            const catArea=catAOv!=null?parseFloat(catAOv):secArea;
                            const catRows=(pkgSecItems[sec.id]||[]).filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name));
                            const catBase=catRows.reduce((b,r)=>b+getPkgItemBase(sec.id,cat.id,r.item_id,r),0);
                            const catAddOn=catRows.reduce((a,r)=>a+getPkgItemAddOn(sec.id,cat.id,r.item_id,r),0);
                            const catTotal=catRows.reduce((ct,r)=>{
                              const b=getPkgItemBase(sec.id,cat.id,r.item_id,r);
                              const a=getPkgItemAddOn(sec.id,cat.id,r.item_id,r);
                              const q=perItem?getPkgItemQty(sec.id,cat.id,r.item_id,r,secArea,true):catArea;
                              return ct+(b+a)*q;
                            },0);
                            return(
                              <div key={ck} style={{marginBottom:10,border:"1px solid #E5E7EB",borderRadius:8,overflow:"hidden"}}>
                                <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:"#F1F5F9",borderBottom:catCol?"none":"1px solid #E5E7EB"}}>
                                  <span onClick={()=>setPkgCatCollapsed(p=>({...p,[ck]:!p[ck]}))} style={{cursor:"pointer",display:"flex"}}>
                                    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth={2.5}
                                      style={{transition:"transform .15s",transform:catCol?"rotate(0deg)":"rotate(90deg)"}}>
                                      <polyline points="9 18 15 12 9 6"/>
                                    </svg>
                                  </span>
                                  <span style={{fontWeight:700,fontSize:12.5,color:"#0F172A",flex:1}}>{cat.category_name}</span>
                                  <span style={{fontSize:10.5,color:"#94A3B8"}}>· {catRows.length} item{catRows.length===1?"":"s"}</span>
                                  <div style={{display:"flex",gap:10,alignItems:"center",fontSize:11,fontWeight:600}}>
                                    {!perItem&&<>
                                      <span style={{color:"#64748B"}}>{t("common.base")} <strong style={{color:"#0F172A"}}>{t("subcon.rs_math", { Math: Math.round(catBase).toLocaleString("en-IN") })}</strong></span>
                                      <span style={{color:"#64748B"}}>{t("common.add_on")} <strong style={{color:"#F59E0B"}}>{t("subcon.rs_math", { Math: Math.round(catAddOn).toLocaleString("en-IN") })}</strong></span>
                                      <span style={{display:"flex",alignItems:"center",gap:4}}>
                                        <span style={{color:"#64748B",fontSize:10.5}}>{t("common.area")}</span>
                                        <input type="number" value={catAOv!=null?catAOv:""} onChange={e=>setPkgCatAreas(p=>({...p,[ck]:e.target.value===""?null:e.target.value}))}
                                          placeholder={String(secArea)}
                                          style={{width:70,padding:"4px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:11.5,fontWeight:700,
                                            border:"1.5px solid "+(catAOv?"#F59E0B":"#CBD5E1"),background:catAOv?"#FFFBEB":"white",
                                            color:catAOv?"#92400E":"#0F172A",outline:"none"}}/>
                                      </span>
                                    </>}
                                    <span style={{color:"#64748B"}}>{t("common.total")} <strong style={{color:"#059669"}}>{t("subcon.rs_math", { Math: Math.round(catTotal).toLocaleString("en-IN") })}</strong></span>
                                  </div>
                                </div>
                                {!catCol&&(<div className="gbf-box">
                                  <table className="gbf" style={{width:"100%",borderCollapse:"collapse"}}>
                                    <thead>
                                      <tr style={{background:"#FAFAFA"}}>
                                        <th style={{padding:"7px 12px",textAlign:"left",fontSize:10,fontWeight:700,color:"#64748B",textTransform:"uppercase"}}>{t("common.item")}</th>
                                        <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#64748B",textTransform:"uppercase",width:100}}>{t("common.base")}</th>
                                        <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#F59E0B",textTransform:"uppercase",width:100}}>{t("common.add_on")}</th>
                                        <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#0D9488",textTransform:"uppercase",width:80}}>{perItem?t("common.qty"):t("common.area")}</th>
                                        <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#059669",textTransform:"uppercase",width:110}}>{t("common.total")}</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {catRows.length===0&&!(pkgAddedItems[ck]||[]).length&&<tr><td colSpan={pkgEditMode?6:5} style={{padding:"12px",textAlign:"center",color:"#9CA3AF",fontSize:12}}>{t("subcon.no_items_click_add_item_to")}</td></tr>}
                                      {catRows.map((r,idx)=>{
                                        const excKey=`${sec.id}:${cat.id}:${r.item_id}`;
                                        if(pkgExcludedItems[excKey]) return null;
                                        const base=getPkgItemBase(sec.id,cat.id,r.item_id,r);
                                        const addOn=getPkgItemAddOn(sec.id,cat.id,r.item_id,r);
                                        const qty=perItem?getPkgItemQty(sec.id,cat.id,r.item_id,r,secArea,true):catArea;
                                        const tot=(base+addOn)*qty;
                                        return(
                                          <tr key={r.item_id} style={{background:idx%2===0?"white":"#FAFAFA",borderBottom:"1px solid #F3F4F6"}}>
                                            <td style={{padding:"8px 12px",fontWeight:600,fontSize:12.5,color:"#0F172A"}}>
                                              {r.item_name||r.name}
                                              <div style={{fontSize:10,color:"#94A3B8",marginTop:1}}>{r.unit||"—"}</div>
                                            </td>
                                            <td style={{padding:"8px 12px",textAlign:"right"}}>
                                              {pkgEditMode?<input type="number" value={pkgItemEdits[`${sec.id}:${cat.id}:${r.item_id}`]?.base??""}
                                                  placeholder={String(Math.round(r.base_rate!=null?parseFloat(r.base_rate||0):parseFloat(r.rate||0)-parseFloat(r.add_on_rate||0)))}
                                                  onChange={e=>patchPkgItem(sec.id,cat.id,r.item_id,{base:e.target.value===""?undefined:parseFloat(e.target.value)||0})}
                                                  style={{width:90,padding:"5px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12.5,border:"1.5px solid #E5E7EB",background:"white",outline:"none"}}/>
                                                :<span style={{fontSize:12.5,fontWeight:600}}>{t("subcon.rs_math", { Math: Math.round(base).toLocaleString("en-IN") })}</span>}
                                            </td>
                                            <td style={{padding:"8px 12px",textAlign:"right"}}>
                                              {pkgEditMode?<input type="number" value={pkgItemEdits[`${sec.id}:${cat.id}:${r.item_id}`]?.addOn??""}
                                                  placeholder={String(Math.round(parseFloat(r.add_on_rate||0)))}
                                                  onChange={e=>patchPkgItem(sec.id,cat.id,r.item_id,{addOn:e.target.value===""?undefined:parseFloat(e.target.value)||0})}
                                                  style={{width:90,padding:"5px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12.5,border:"1.5px solid #E5E7EB",background:"white",outline:"none",color:"#F59E0B",fontWeight:600}}/>
                                                :<span style={{fontSize:12.5,fontWeight:600,color:"#F59E0B"}}>{addOn>0?`Rs.${Math.round(addOn).toLocaleString("en-IN")}`:"—"}</span>}
                                            </td>
                                            <td style={{padding:"8px 12px",textAlign:"right",fontSize:12,color:"#0D9488",fontWeight:600}}>
                                              {perItem&&pkgEditMode?<input type="number" value={pkgItemEdits[`${sec.id}:${cat.id}:${r.item_id}`]?.qty??""}
                                                  placeholder={String(parseFloat(r.qty||0))}
                                                  onChange={e=>patchPkgItem(sec.id,cat.id,r.item_id,{qty:e.target.value===""?undefined:parseFloat(e.target.value)||0})}
                                                  style={{width:70,padding:"5px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12.5,border:"1.5px solid #E5E7EB",background:"white",outline:"none",color:"#0D9488",fontWeight:700}}/>
                                                :Math.round(qty).toLocaleString("en-IN")}
                                            </td>
                                            <td style={{padding:"8px 12px",textAlign:"right",fontSize:13,fontWeight:700,color:"#059669"}}>{t("subcon.rs_math", { Math: Math.round(tot).toLocaleString("en-IN") })}</td>
                                            {/* × Delete column — only in edit mode */}
                                            {pkgEditMode&&<td style={{padding:"6px 10px",textAlign:"center"}}>
                                              <button onClick={()=>setPkgExcludedItems(p=>({...p,[excKey]:true}))}
                                                title={t("subcon.remove_from_this_wo")}
                                                style={{background:"none",border:"none",cursor:"pointer",color:"#EF4444",fontSize:15,lineHeight:1,padding:2}}>×</button>
                                            </td>}
                                          </tr>
                                        );
                                      })}
                                      {/* WO-added items for this category */}
                                      {(pkgAddedItems[ck]||[]).map((ai,aidx)=>{
                                        const aiRate=parseFloat(ai.rate||0);
                                        const aiQty=parseFloat(ai.qty||0);
                                        return(
                                          <tr key={`added-${aidx}`} style={{background:"#EFF6FF",borderBottom:"1px solid #BFDBFE"}}>
                                            <td style={{padding:"8px 12px",fontWeight:600,fontSize:12.5,color:"#1D4ED8"}}>
                                              {ai.name} <span style={{fontSize:9,background:"#2563EB",color:"white",borderRadius:3,padding:"1px 5px",marginLeft:4}}>NEW</span>
                                              <div style={{fontSize:10,color:"#93C5FD",marginTop:1}}>{ai.unit}</div>
                                            </td>
                                            <td style={{padding:"8px 12px",textAlign:"right",fontSize:12.5,fontWeight:600,color:"#1D4ED8"}}>{t("subcon.rs_math", { Math: Math.round(aiRate).toLocaleString("en-IN") })}</td>
                                            <td style={{padding:"8px 12px",textAlign:"right",color:"#9CA3AF"}}>—</td>
                                            <td style={{padding:"8px 12px",textAlign:"right",fontSize:12,color:"#0D9488",fontWeight:600}}>{aiQty.toLocaleString()}</td>
                                            <td style={{padding:"8px 12px",textAlign:"right",fontSize:13,fontWeight:700,color:"#059669"}}>{t("subcon.rs_math", { Math: Math.round(aiRate*aiQty).toLocaleString("en-IN") })}</td>
                                            {pkgEditMode&&<td style={{padding:"6px 10px",textAlign:"center"}}>
                                              <button onClick={()=>setPkgAddedItems(p=>({...p,[ck]:(p[ck]||[]).filter((_,i)=>i!==aidx)}))}
                                                style={{background:"none",border:"none",cursor:"pointer",color:"#EF4444",fontSize:15,lineHeight:1,padding:2}}>×</button>
                                            </td>}
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>)}
                                {/* + Add Item button — only in edit mode */}
                                {pkgEditMode&&!catCol&&(
                                  <button onClick={()=>setPkgAddItemForm({sid:sec.id,catId:cat.id,catName:cat.category_name,secName:sec.name,perItem,
                                      form:{name:"",unit:perItem?"No":"Sqft",qty:perItem?"1":"",rate:""}})}
                                    style={{width:"100%",padding:"7px",fontSize:11.5,fontWeight:700,color:"#2563EB",background:"#EFF6FF",
                                      border:"1.5px dashed #93C5FD",borderTop:"none",cursor:"pointer",borderRadius:"0 0 6px 6px",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>{t("subcon.add_item_to_category_name", { category_name: cat.category_name })}</button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* + Add Section (manual) — only in edit mode */}
                {pkgEditMode&&(
                  <button onClick={()=>{setPkgAddedSections(p=>[...p,{title:"",items:[{name:"",unit:"Sqft",qty:"",rate:""}]}]);}}
                    style={{width:"100%",padding:"10px",marginTop:4,fontSize:12,fontWeight:700,color:"#2563EB",background:"white",
                      border:"1.5px dashed #93C5FD",borderRadius:8,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
                   {t("subcon.add_new_section")}
                  </button>
                )}

                {/* Extra manual sections added in builder */}
                {pkgAddedSections.map((ms,msi)=>(
                  <div key={`ms-${msi}`} style={{background:"white",borderRadius:10,border:"1.5px solid #93C5FD",marginBottom:12,marginTop:8,overflow:"hidden"}}>
                    <div style={{padding:"10px 14px",background:"#1E3A5F",display:"flex",alignItems:"center",gap:10}}>
                      <input value={ms.title} onChange={e=>setPkgAddedSections(p=>p.map((s,i)=>i===msi?{...s,title:e.target.value}:s))}
                        placeholder={t("subcon.section_name_e_g_extra_civil")}
                        style={{flex:1,padding:"5px 9px",borderRadius:5,border:"1px solid rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.1)",color:"white",fontSize:13,fontWeight:700,outline:"none",fontFamily:"inherit"}}/>
                      <button onClick={()=>setPkgAddedSections(p=>p.filter((_,i)=>i!==msi))}
                        style={{background:"rgba(239,68,68,0.2)",border:"1px solid #EF4444",color:"#FCA5A5",borderRadius:5,padding:"4px 10px",cursor:"pointer",fontSize:11,fontWeight:700}}>
                       {t("subcon.remove_section")}
                      </button>
                    </div>
                    <div style={{padding:10}}>
                      <table style={{width:"100%",borderCollapse:"collapse",marginBottom:8}}>
                        <thead>
                          <tr style={{background:"#F8FAFC"}}>
                            {["Item Description","Unit","Qty","Rate","Total",""].map(h=>(
                              <th key={h} style={{padding:"6px 10px",textAlign:h==="Total"||h==="Qty"||h==="Rate"?"right":"left",fontSize:10,fontWeight:700,color:"#64748B",textTransform:"uppercase"}}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {ms.items.map((it,iti)=>(
                            <tr key={iti} style={{borderBottom:"1px solid #F3F4F6"}}>
                              <td style={{padding:"6px 8px"}}><input value={it.name} onChange={e=>setPkgAddedSections(p=>p.map((s,i)=>i===msi?{...s,items:s.items.map((x,j)=>j===iti?{...x,name:e.target.value}:x)}:s))} placeholder={t("estimate.item_description")} style={{width:"100%",padding:"5px 8px",borderRadius:4,border:"1.5px solid #E5E7EB",fontSize:12.5,outline:"none",fontFamily:"inherit"}}/></td>
                              <td style={{padding:"6px 8px"}}><PickSelect value={it.unit} onChange={e=>setPkgAddedSections(p=>p.map((s,i)=>i===msi?{...s,items:s.items.map((x,j)=>j===iti?{...x,unit:e.target.value}:x)}:s))} style={{padding:"5px 8px",borderRadius:4,border:"1.5px solid #E5E7EB",fontSize:12,background:"white",outline:"none"}}>
                                {["Sqft","Cft","No","Running Ft","Unit","Kg","Lump Sum"].map(u=><option key={u}>{u}</option>)}</PickSelect></td>
                              <td style={{padding:"6px 8px"}}><input type="number" value={it.qty} onChange={e=>setPkgAddedSections(p=>p.map((s,i)=>i===msi?{...s,items:s.items.map((x,j)=>j===iti?{...x,qty:e.target.value}:x)}:s))} placeholder="0" style={{width:70,padding:"5px 7px",borderRadius:4,border:"1.5px solid #E5E7EB",fontSize:12.5,textAlign:"right",outline:"none",fontFamily:"inherit"}}/></td>
                              <td style={{padding:"6px 8px"}}><input type="number" value={it.rate} onChange={e=>setPkgAddedSections(p=>p.map((s,i)=>i===msi?{...s,items:s.items.map((x,j)=>j===iti?{...x,rate:e.target.value}:x)}:s))} placeholder="0" style={{width:80,padding:"5px 7px",borderRadius:4,border:"1.5px solid #E5E7EB",fontSize:12.5,textAlign:"right",outline:"none",fontFamily:"inherit"}}/></td>
                              <td style={{padding:"6px 8px",textAlign:"right",fontWeight:700,color:"#059669",fontSize:12.5}}>{t("subcon.rs_math", { Math: Math.round((parseFloat(it.qty)||0)*(parseFloat(it.rate)||0)).toLocaleString("en-IN") })}</td>
                              <td style={{padding:"6px 8px",textAlign:"center"}}><button onClick={()=>setPkgAddedSections(p=>p.map((s,i)=>i===msi?{...s,items:s.items.filter((_,j)=>j!==iti)}:s))} style={{background:"none",border:"none",color:"#EF4444",cursor:"pointer",fontSize:14,lineHeight:1}}>×</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <button onClick={()=>setPkgAddedSections(p=>p.map((s,i)=>i===msi?{...s,items:[...s.items,{name:"",unit:"Sqft",qty:"",rate:""}]}:s))}
                        style={{padding:"6px 14px",fontSize:11.5,fontWeight:700,color:"#2563EB",background:"#EFF6FF",border:"1.5px dashed #93C5FD",borderRadius:5,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}>
                       {t("common.add_item")}
                      </button>
                    </div>
                  </div>
                ))}

                {pkgGrandTotal>0&&(
                  <div style={{marginTop:10,padding:"14px 20px",background:"#0F172A",color:"white",borderRadius:10,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                    <span style={{fontSize:13,fontWeight:700,textTransform:"uppercase",letterSpacing:".4px",color:"rgba(255,255,255,0.7)"}}>{t("common.grand_total")}</span>
                    <span style={{fontSize:20,fontWeight:700,color:"#CCFBF1"}}>{t("subcon.rs_math", { Math: Math.round(pkgGrandTotal).toLocaleString("en-IN") })}</span>
                  </div>
                )}

                {/* Add Item modal */}
                {pkgAddItemForm&&(
                  <div style={{position:"fixed",inset:0,zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={()=>setPkgAddItemForm(null)}>
                    <div style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.4)",backdropFilter:"blur(4px)"}}/>
                    <div style={{position:"relative",width:400,maxWidth:"94vw",background:"white",borderRadius:12,boxShadow:"0 24px 64px rgba(0,0,0,0.3)",overflow:"hidden",fontFamily:"inherit"}} onClick={e=>e.stopPropagation()}>
                      <div style={{padding:"14px 18px",background:"#0F172A",color:"white",fontSize:13,fontWeight:700}}>{t("subcon.add_item_catname", { catName: pkgAddItemForm.catName })}<div style={{fontSize:10,color:"rgba(255,255,255,0.45)",marginTop:2,fontWeight:400}}>{pkgAddItemForm.secName}</div>
                      </div>
                      <div style={{padding:"16px 18px",display:"flex",flexDirection:"column",gap:10}}>
                        {[
                          {label:t("master_library.item_name"),key:"name",type:"text",ph:"e.g. Extra RCC Work"},
                          {label:t("common.unit"),key:"unit",type:"select",opts:["Sqft","Cft","No","Running Ft","Unit","Kg","Lump Sum"]},
                          {label:pkgAddItemForm.perItem?"Quantity":"Qty (Area)",key:"qty",type:"number",ph:"0"},
                          {label:t("subcon.rate"),key:"rate",type:"number",ph:"0"},
                        ].map(f=>(
                          <div key={f.key}>
                            <label style={{fontSize:11,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{f.label}</label>
                            {f.type==="select"
                              ?<PickSelect value={pkgAddItemForm.form[f.key]} onChange={e=>setPkgAddItemForm(p=>({...p,form:{...p.form,[f.key]:e.target.value}}))}
                                  style={{width:"100%",padding:"9px 12px",borderRadius:7,border:"1.5px solid #E5E7EB",fontSize:13,outline:"none",background:"white",fontFamily:"inherit"}}>
                                  {f.opts.map(o=><option key={o}>{o}</option>)}
                                </PickSelect>
                              :<input type={f.type} value={pkgAddItemForm.form[f.key]} onChange={e=>setPkgAddItemForm(p=>({...p,form:{...p.form,[f.key]:e.target.value}}))}
                                  placeholder={f.ph} autoFocus={f.key==="name"}
                                  style={{width:"100%",padding:"9px 12px",borderRadius:7,border:"1.5px solid #E5E7EB",fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
                            }
                          </div>
                        ))}
                      </div>
                      <div style={{padding:"12px 18px",borderTop:"1px solid #E5E7EB",display:"flex",gap:8,justifyContent:"flex-end"}}>
                        <button onClick={()=>setPkgAddItemForm(null)} style={{padding:"8px 16px",borderRadius:7,border:"1px solid #E5E7EB",background:"#F8FAFC",fontSize:12.5,cursor:"pointer",fontFamily:"inherit"}}>{t("common.cancel")}</button>
                        <button disabled={!pkgAddItemForm.form.name?.trim()||!pkgAddItemForm.form.rate}
                          onClick={()=>{
                            const catKey=`${pkgAddItemForm.sid}:${pkgAddItemForm.catId}`;
                            setPkgAddedItems(p=>({...p,[catKey]:[...(p[catKey]||[]),{...pkgAddItemForm.form}]}));
                            setPkgAddItemForm(null);
                          }}
                          style={{padding:"8px 20px",borderRadius:7,background:!pkgAddItemForm.form.name?.trim()||!pkgAddItemForm.form.rate?"#D1D5DB":"#2563EB",
                            color:!pkgAddItemForm.form.name?.trim()||!pkgAddItemForm.form.rate?"#9CA3AF":"white",border:"none",fontSize:12.5,fontWeight:700,cursor:!pkgAddItemForm.form.name?.trim()||!pkgAddItemForm.form.rate?"not-allowed":"pointer",fontFamily:"inherit"}}>
                         {t("common.add_item_2")}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>)}
            </div>
          )}

          {/* ── Package / Item-wise picker (compact, shown when NOT in full builder) ── */}
          {woType!=="manual" && !pkgBuilderMode && (
            <div style={{marginBottom:14,padding:"12px 14px",background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`}}>
              <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".5px",marginBottom:10}}>
                {woType==="package" ? t("subcon.select_rate_card_package") : t("subcon.select_items_from_library")}
                {pkgSelCity && pkgSelType && <span style={{fontWeight:400,textTransform:"none",marginLeft:6,color:T.t4}}>— {pkgSelType.name} × {pkgSelCity.name}</span>}
              </div>

              {/* Type + City row */}
              <div style={{display:"flex",gap:16,marginBottom:12,flexWrap:"wrap"}}>
                <div style={{flex:1,minWidth:180}}>
                  <div style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",marginBottom:5}}>{t("common.construction_type")}</div>
                  <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                    {pkgConTypes.map(ct=>(
                      <button key={ct.id} onClick={()=>setPkgSelType(ct)} style={{
                        padding:"5px 12px",borderRadius:16,fontSize:12,fontWeight:600,cursor:"pointer",
                        border:`1.5px solid ${pkgSelType?.id===ct.id?T.blu:T.b1}`,
                        background:pkgSelType?.id===ct.id?T.blu:T.surface,
                        color:pkgSelType?.id===ct.id?"white":T.t2,
                      }}>{ct.name}</button>
                    ))}
                  </div>
                </div>
                <div style={{flex:1,minWidth:180}}>
                  <div style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",marginBottom:5}}>{t("common.city")}</div>
                  <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                    {pkgCities.map(c=>(
                      <button key={c.id} onClick={()=>setPkgSelCity(c)} style={{
                        padding:"5px 12px",borderRadius:16,fontSize:12,fontWeight:600,cursor:"pointer",
                        border:`1.5px solid ${pkgSelCity?.id===c.id?"#0D9488":T.b1}`,
                        background:pkgSelCity?.id===c.id?"#0D9488":T.surface,
                        color:pkgSelCity?.id===c.id?"white":T.t2,
                      }}>{c.name}</button>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── Package mode: Trade + Package picker ── */}
              {woType==="package" && pkgSelType && pkgSelCity && (<>
                <div style={{marginBottom:10}}>
                  <div style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",marginBottom:5}}>{t("master_library.work_category")}</div>
                  <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                    {pkgWorkCats.map(t=>(
                      <button key={t} onClick={()=>setPkgTrade(t)} style={{
                        padding:"4px 11px",borderRadius:16,fontSize:11.5,fontWeight:600,cursor:"pointer",
                        border:`1.5px solid ${pkgTrade===t?"#7C3AED":T.b1}`,
                        background:pkgTrade===t?"#7C3AED":T.surface,
                        color:pkgTrade===t?"white":T.t3,
                      }}>{t}</button>
                    ))}
                    {!pkgWorkCats.length && <span style={{fontSize:11,color:T.t4}}>{t("subcon.no_work_cats_add_in_library")}</span>}
                  </div>
                </div>
                {pkgTrade && (
                  <div style={{marginBottom:pkgSelPkg?10:0}}>
                    <div style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",marginBottom:5}}>{t("subcon.rate_card")}</div>
                    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                      {pkgList.map(p=>(
                        <button key={p.id} onClick={()=>setPkgSelPkg(p)} style={{
                          padding:"7px 14px",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer",
                          border:`2px solid ${pkgSelPkg?.id===p.id?T.blu:T.b1}`,
                          background:pkgSelPkg?.id===p.id?T.bluL:T.surface,
                          color:pkgSelPkg?.id===p.id?T.blu:T.t1,
                        }}>
                          {p.name}{p.sqft_rate>0?<span style={{fontSize:10,fontWeight:500,marginLeft:5,opacity:.7}}>₹{Number(p.sqft_rate).toLocaleString()}/sqft</span>:null}
                        </button>
                      ))}
                      {pkgList.length===0 && <span style={{fontSize:11,color:T.t4}}>{t("subcon.no_packages_for_pkgtrade_add_in", { pkgTrade })}</span>}
                    </div>
                  </div>
                )}

                {/* Section tree moved to pkgBuilderMode body above */}
                {false && pkgSelPkg && (<>
                  {/* 0-rate warning */}
                  {pkgStructures.length>0 && pkgStructures.every(sec=>(pkgSecItems[sec.id]||[]).every(r=>effR(r)===0)) && (
                    <div style={{background:"#FFFBEB",border:"1px solid #FCD34D",borderRadius:8,padding:"9px 13px",marginTop:10,fontSize:12,color:"#92400E",display:"flex",alignItems:"center",gap:8}}>
                     {t("subcon.rates_not_set_go_to")} <b>{t("subcon.library_subcon_rate_card")}</b>{t("subcon.select_this_package_set_rates_and")}
                    </div>
                  )}

                  {/* Edit Package toggle */}
                  {pkgStructures.length>0 && (
                    <div style={{display:"flex",gap:8,alignItems:"center",marginTop:10,marginBottom:8}}>
                      <button onClick={()=>setPkgEditMode(m=>!m)}
                        style={{padding:"5px 13px",borderRadius:6,fontSize:11.5,fontWeight:700,cursor:"pointer",
                          background:pkgEditMode?"#10B981":"white",border:"1.5px solid "+(pkgEditMode?"#10B981":"#94A3B8"),
                          color:pkgEditMode?"white":"#334155",display:"flex",alignItems:"center",gap:5}}>
                        {pkgEditMode?t("common.done_editing"):t("common.edit_package")}
                      </button>
                      <span style={{fontSize:10.5,color:T.t4}}>
                        {pkgEditMode?t("subcon.override_rates_qty_per_item_for"):t("subcon.click_to_override_rates_or_qty_2")}
                      </span>
                    </div>
                  )}

                  {/* Section tree */}
                  {pkgStructures.map(sec=>{
                    const secArea   = parseFloat(pkgAreas[sec.id]||sec.default_qty||0);
                    const perItem   = !!Number(sec.per_item_qty);
                    const sCollapsed= !!pkgCollapsed[sec.id];
                    const cats      = pkgCategories.filter(c=>c.structure_id===sec.id);
                    // Section totals
                    const secBase = cats.reduce((sb,cat)=>sb+(pkgSecItems[sec.id]||[])
                      .filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name))
                      .reduce((b,r)=>b+getPkgItemBase(sec.id,cat.id,r.item_id,r),0),0);
                    const secAddOn= cats.reduce((sa,cat)=>sa+(pkgSecItems[sec.id]||[])
                      .filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name))
                      .reduce((a,r)=>a+getPkgItemAddOn(sec.id,cat.id,r.item_id,r),0),0);
                    const secTotal= cats.reduce((st,cat)=>{
                      const catAreaKey=`${sec.id}:${cat.id}`;
                      const catArea=pkgCatAreas[catAreaKey]!=null?parseFloat(pkgCatAreas[catAreaKey]):secArea;
                      return st+(pkgSecItems[sec.id]||[])
                        .filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name))
                        .reduce((ct,r)=>{
                          const base=getPkgItemBase(sec.id,cat.id,r.item_id,r);
                          const addOn=getPkgItemAddOn(sec.id,cat.id,r.item_id,r);
                          const qty=perItem?getPkgItemQty(sec.id,cat.id,r.item_id,r,secArea,true):catArea;
                          return ct+(base+addOn)*qty;
                        },0);
                    },0);
                    const itemCount=(pkgSecItems[sec.id]||[]).length;

                    return (
                      <div key={sec.id} style={{background:"white",borderRadius:10,border:"1px solid #E5E7EB",marginBottom:12,overflow:"hidden",marginTop:8}}>
                        {/* Section header — dark */}
                        <div style={{display:"flex",alignItems:"center",gap:10,padding:"11px 16px",background:"#0F172A",color:"white"}}>
                          <span onClick={()=>setPkgCollapsed(p=>({...p,[sec.id]:!p[sec.id]}))} style={{cursor:"pointer",display:"flex"}}>
                            <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth={2.5}
                              style={{transition:"transform .15s",transform:sCollapsed?"rotate(0deg)":"rotate(90deg)"}}>
                              <polyline points="9 18 15 12 9 6"/>
                            </svg>
                          </span>
                          <span style={{fontWeight:700,fontSize:14,flex:1}}>{sec.name}</span>
                          <span style={{fontSize:11,color:"rgba(255,255,255,0.45)"}}>· {cats.length} {cats.length===1?"category":"categories"}</span>
                          {perItem && <span style={{fontSize:9,color:"#FCD34D",background:"rgba(245,158,11,0.2)",padding:"2px 7px",borderRadius:4,fontWeight:700}}>{t("common.per_item_qty")}</span>}
                          {/* Right: Base | AddOn | /sqft | Area | Total */}
                          <div style={{display:"flex",gap:10,alignItems:"center",fontSize:11.5,fontWeight:600}}>
                            {!perItem&&<>
                              <span style={{color:"rgba(255,255,255,0.6)"}}>{t("common.base")} <strong style={{color:"white"}}>{t("subcon.rs_math", { Math: Math.round(secBase).toLocaleString("en-IN") })}</strong></span>
                              <span style={{color:"rgba(255,255,255,0.6)"}}>{t("common.add_on")} <strong style={{color:"#F59E0B"}}>{t("subcon.rs_math", { Math: Math.round(secAddOn).toLocaleString("en-IN") })}</strong></span>
                              <span style={{padding:"3px 9px",background:"#CCFBF1",color:"#0D9488",borderRadius:4,fontWeight:700}}>{t("subcon.rs_math_sqft", { Math: Math.round(secBase+secAddOn).toLocaleString("en-IN") })}</span>
                              <span style={{display:"flex",alignItems:"center",gap:4}}>
                                <span style={{color:"rgba(255,255,255,0.55)",fontSize:11}}>{t("common.area")}</span>
                                <input type="number" value={pkgAreas[sec.id]||""} onChange={e=>setPkgAreas(p=>({...p,[sec.id]:e.target.value}))}
                                  onClick={e=>e.stopPropagation()} placeholder="0"
                                  style={{width:80,padding:"5px 8px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12,fontWeight:700,
                                    border:"1.5px solid rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.08)",color:"white",outline:"none"}}/>
                              </span>
                            </>}
                            <span style={{color:"rgba(255,255,255,0.6)"}}>{t("common.total")} <strong style={{color:"#CCFBF1",fontSize:13}}>{t("subcon.rs_math", { Math: Math.round(secTotal).toLocaleString("en-IN") })}</strong></span>
                          </div>
                        </div>

                        {/* Categories */}
                        {!sCollapsed && (
                          <div style={{padding:10}}>
                            {cats.length===0 && <div style={{padding:"14px 12px",textAlign:"center",color:"#9CA3AF",fontSize:12.5}}>{t("subcon.no_categories_add_via_library_subcon")}</div>}
                            {cats.map(cat=>{
                              const catKey=`${sec.id}:${cat.id}`;
                              const catCollapsed=!!pkgCatCollapsed[catKey];
                              const catAreaOverride=pkgCatAreas[catKey];
                              const catArea=catAreaOverride!=null?parseFloat(catAreaOverride):secArea;
                              const catRows=(pkgSecItems[sec.id]||[]).filter(r=>(Number(r.category_id)===Number(cat.id)||r.category_name===cat.category_name));
                              const catBase=catRows.reduce((b,r)=>b+getPkgItemBase(sec.id,cat.id,r.item_id,r),0);
                              const catAddOn=catRows.reduce((a,r)=>a+getPkgItemAddOn(sec.id,cat.id,r.item_id,r),0);
                              const catTotal=catRows.reduce((ct,r)=>{
                                const base=getPkgItemBase(sec.id,cat.id,r.item_id,r);
                                const addOn=getPkgItemAddOn(sec.id,cat.id,r.item_id,r);
                                const qty=perItem?getPkgItemQty(sec.id,cat.id,r.item_id,r,secArea,true):catArea;
                                return ct+(base+addOn)*qty;
                              },0);
                              return (
                                <div key={catKey} style={{marginBottom:10,border:"1px solid #E5E7EB",borderRadius:8,overflow:"hidden"}}>
                                  {/* Category header */}
                                  <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:"#F1F5F9",borderBottom:catCollapsed?"none":"1px solid #E5E7EB"}}>
                                    <span onClick={()=>setPkgCatCollapsed(p=>({...p,[catKey]:!p[catKey]}))} style={{cursor:"pointer",display:"flex"}}>
                                      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth={2.5}
                                        style={{transition:"transform .15s",transform:catCollapsed?"rotate(0deg)":"rotate(90deg)"}}>
                                        <polyline points="9 18 15 12 9 6"/>
                                      </svg>
                                    </span>
                                    <span style={{fontWeight:700,fontSize:12.5,color:"#0F172A",flex:1}}>{cat.category_name}</span>
                                    <span style={{fontSize:10.5,color:"#94A3B8"}}>· {catRows.length} item{catRows.length===1?"":"s"}</span>
                                    <div style={{display:"flex",gap:10,alignItems:"center",fontSize:11,fontWeight:600}}>
                                      {!perItem&&<>
                                        <span style={{color:"#64748B"}}>{t("common.base")} <strong style={{color:"#0F172A"}}>{t("subcon.rs_math", { Math: Math.round(catBase).toLocaleString("en-IN") })}</strong></span>
                                        <span style={{color:"#64748B"}}>{t("common.add_on")} <strong style={{color:"#F59E0B"}}>{t("subcon.rs_math", { Math: Math.round(catAddOn).toLocaleString("en-IN") })}</strong></span>
                                        <span style={{display:"flex",alignItems:"center",gap:4}}>
                                          <span style={{color:"#64748B",fontSize:10.5}}>{t("common.area")}</span>
                                          <input type="number"
                                            value={catAreaOverride!=null?catAreaOverride:""}
                                            onChange={e=>setPkgCatAreas(p=>({...p,[catKey]:e.target.value===""?null:e.target.value}))}
                                            placeholder={String(secArea)}
                                            title={catAreaOverride?`Override active — clear to inherit ${secArea} from section`:`Inherits ${secArea} from section`}
                                            style={{width:70,padding:"4px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:11.5,fontWeight:700,
                                              border:"1.5px solid "+(catAreaOverride?"#F59E0B":"#CBD5E1"),
                                              background:catAreaOverride?"#FFFBEB":"white",
                                              color:catAreaOverride?"#92400E":"#0F172A",outline:"none"}}/>
                                        </span>
                                      </>}
                                      <span style={{color:"#64748B"}}>{t("common.total")} <strong style={{color:"#059669"}}>{t("subcon.rs_math", { Math: Math.round(catTotal).toLocaleString("en-IN") })}</strong></span>
                                    </div>
                                  </div>

                                  {/* Item table */}
                                  {!catCollapsed && (<div className="gbf-box">
                                    <table className="gbf" style={{width:"100%",borderCollapse:"collapse"}}>
                                      <thead>
                                        <tr style={{background:"#FAFAFA"}}>
                                          <th style={{padding:"7px 12px",textAlign:"left",fontSize:10,fontWeight:700,color:"#64748B",textTransform:"uppercase"}}>{t("common.item")}</th>
                                          <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#64748B",textTransform:"uppercase",width:100}}>{t("common.base")}</th>
                                          <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#F59E0B",textTransform:"uppercase",width:100}}>{t("common.add_on")}</th>
                                          <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#0D9488",textTransform:"uppercase",width:80}}>{perItem?t("common.qty"):t("common.area")}</th>
                                          <th style={{padding:"7px 12px",textAlign:"right",fontSize:10,fontWeight:700,color:"#059669",textTransform:"uppercase",width:110}}>{t("common.total")}</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {catRows.length===0 && <tr><td colSpan={5} style={{padding:"12px",textAlign:"center",color:"#9CA3AF",fontSize:12}}>{t("common.no_items_2")}</td></tr>}
                                        {catRows.map((r,idx)=>{
                                          const base   = getPkgItemBase(sec.id,cat.id,r.item_id,r);
                                          const addOn  = getPkgItemAddOn(sec.id,cat.id,r.item_id,r);
                                          const qty    = perItem?getPkgItemQty(sec.id,cat.id,r.item_id,r,secArea,true):catArea;
                                          const total  = (base+addOn)*qty;
                                          return (
                                            <tr key={r.item_id} style={{background:idx%2===0?"white":"#FAFAFA",borderBottom:"1px solid #F3F4F6"}}>
                                              <td style={{padding:"8px 12px",fontWeight:600,fontSize:12.5,color:"#0F172A"}}>
                                                {r.item_name||r.name}
                                                <div style={{fontSize:10,color:"#94A3B8",marginTop:1}}>{r.unit||"—"}</div>
                                              </td>
                                              <td style={{padding:"8px 12px",textAlign:"right"}}>
                                                {pkgEditMode
                                                  ? <input type="number"
                                                      value={pkgItemEdits[`${sec.id}:${cat.id}:${r.item_id}`]?.base ?? ""}
                                                      placeholder={String(Math.round(r.base_rate!=null?parseFloat(r.base_rate||0):parseFloat(r.rate||0)-parseFloat(r.add_on_rate||0)))}
                                                      onChange={e=>patchPkgItem(sec.id,cat.id,r.item_id,{base:e.target.value===""?undefined:parseFloat(e.target.value)||0})}
                                                      style={{width:90,padding:"5px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12.5,
                                                        border:"1.5px solid #E5E7EB",background:"white",outline:"none"}}/>
                                                  : <span style={{fontSize:12.5,fontWeight:600}}>{t("subcon.rs_math", { Math: Math.round(base).toLocaleString("en-IN") })}</span>
                                                }
                                              </td>
                                              <td style={{padding:"8px 12px",textAlign:"right"}}>
                                                {pkgEditMode
                                                  ? <input type="number"
                                                      value={pkgItemEdits[`${sec.id}:${cat.id}:${r.item_id}`]?.addOn ?? ""}
                                                      placeholder={String(Math.round(parseFloat(r.add_on_rate||0)))}
                                                      onChange={e=>patchPkgItem(sec.id,cat.id,r.item_id,{addOn:e.target.value===""?undefined:parseFloat(e.target.value)||0})}
                                                      style={{width:90,padding:"5px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12.5,
                                                        border:"1.5px solid #E5E7EB",background:"white",outline:"none",color:"#F59E0B",fontWeight:600}}/>
                                                  : <span style={{fontSize:12.5,fontWeight:600,color:"#F59E0B"}}>{addOn>0?`Rs.${Math.round(addOn).toLocaleString("en-IN")}`:"—"}</span>
                                                }
                                              </td>
                                              <td style={{padding:"8px 12px",textAlign:"right",fontSize:12,color:"#0D9488",fontWeight:600}}>
                                                {perItem && pkgEditMode
                                                  ? <input type="number"
                                                      value={pkgItemEdits[`${sec.id}:${cat.id}:${r.item_id}`]?.qty ?? ""}
                                                      placeholder={String(parseFloat(r.qty||0))}
                                                      onChange={e=>patchPkgItem(sec.id,cat.id,r.item_id,{qty:e.target.value===""?undefined:parseFloat(e.target.value)||0})}
                                                      style={{width:70,padding:"5px 7px",borderRadius:5,textAlign:"right",fontFamily:"inherit",fontSize:12.5,
                                                        border:"1.5px solid #E5E7EB",background:"white",outline:"none",color:"#0D9488",fontWeight:700}}/>
                                                  : Math.round(qty).toLocaleString("en-IN")
                                                }
                                              </td>
                                              <td style={{padding:"8px 12px",textAlign:"right",fontSize:13,fontWeight:700,color:"#059669"}}>{t("subcon.rs_math", { Math: Math.round(total).toLocaleString("en-IN") })}</td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>)}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Grand Total bar */}
                  {pkgGrandTotal>0 && (
                    <div style={{marginTop:10,padding:"14px 20px",background:"#0F172A",color:"white",borderRadius:10,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                      <span style={{fontSize:13,fontWeight:700,textTransform:"uppercase",letterSpacing:".4px",color:"rgba(255,255,255,0.7)"}}>{t("common.grand_total")}</span>
                      <span style={{fontSize:20,fontWeight:700,color:"#CCFBF1"}}>{t("subcon.rs_math", { Math: Math.round(pkgGrandTotal).toLocaleString("en-IN") })}</span>
                    </div>
                  )}
                </>)}
              </>)}

              {/* ── Item-wise mode: side-slide picker + picked summary ── */}
              {woType==="item_wise" && pkgSelType && pkgSelCity && (
                <div>
                  {/* Top bar: count + Browse button */}
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                    <div style={{fontSize:11,color:T.t3}}>{t("subcon.object_item_s", { Object: Object.values(iwPicked).filter(q=>parseFloat(q||0)>0).length + iwManualItems.filter(it=>it.description.trim()&&parseFloat(it.rate||0)>0).length })}<span style={{color:T.grn,fontWeight:700}}>
                        {fmtC(Object.entries(iwPicked).reduce((s,[id,qty])=>{const it=iwItems.find(i=>String(i.id)===String(id));return s+(parseFloat(it?.rate||0)*parseFloat(qty||0));},0)+iwManualItems.reduce((s,it)=>s+(parseFloat(it.qty||0)*parseFloat(it.rate||0)),0))}
                      </span>
                    </div>
                    <button onClick={()=>{setIwShowPicker(true);setIwSearch("");}}
                      style={{padding:"6px 14px",borderRadius:6,background:T.blu,color:"white",border:"none",fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
                     {t("subcon.browse_pick_items")}
                    </button>
                  </div>

                  {/* Picked library items */}
                  {Object.keys(iwPicked).length>0 && (
                    <div className="gbf-box" style={{border:`1px solid ${T.b1}`,borderRadius:7,overflow:"hidden",marginBottom:8}}>
                      <div className="gbf-head" style={{background:"#1E293B",padding:"5px 10px",display:"grid",gridTemplateColumns:"2fr 55px 68px 80px 80px 22px",gap:5}}>
                        {["Item","Unit","Rate","Qty","Amount",""].map(h=><span key={h} style={{fontSize:8,fontWeight:700,color:"rgba(255,255,255,.5)",textTransform:"uppercase"}}>{h}</span>)}
                      </div>
                      {Object.entries(iwPicked).map(([id,qty])=>{
                        const item=iwItems.find(i=>String(i.id)===String(id));
                        if(!item) return null;
                        const amt=parseFloat(item.rate||0)*parseFloat(qty||0);
                        return(
                          <div key={id} style={{display:"grid",gridTemplateColumns:"2fr 55px 68px 80px 80px 22px",gap:5,padding:"7px 10px",borderTop:`1px solid ${T.b1}`,alignItems:"center",background:"white"}}>
                            <div>
                              <div style={{fontSize:11.5,fontWeight:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{item.name}</div>
                              <div style={{fontSize:9.5,color:T.t4}}>{item.trade_category||""}</div>
                            </div>
                            <span style={{fontSize:11,color:T.t3}}>{item.unit}</span>
                            <span style={{fontSize:11,color:T.blu,fontWeight:600}}>₹{Number(item.rate||0).toLocaleString("en-IN")}</span>
                            <input type="number" value={qty} placeholder={t("common.qty")}
                              onChange={e=>setIwPicked(p=>({...p,[id]:e.target.value}))}
                              style={{padding:"4px 6px",borderRadius:5,border:`1.5px solid ${T.b1}`,fontSize:11,textAlign:"right",outline:"none",fontFamily:"inherit",width:"100%",boxSizing:"border-box"}}/>
                            <span style={{fontSize:11,fontWeight:700,color:amt>0?T.grn:T.t4,textAlign:"right"}}>{amt>0?fmtC(amt):"—"}</span>
                            <button onClick={()=>setIwPicked(p=>{const n={...p};delete n[id];return n;})}
                              style={{background:"#FEE2E2",color:"#DC2626",border:"none",borderRadius:3,width:18,height:18,fontSize:12,cursor:"pointer",lineHeight:"18px",textAlign:"center",padding:0}}>×</button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Manual items rows */}
                  {iwManualItems.length>0 && (
                    <div className="gbf-box" style={{border:`1.5px dashed #C4B5FD`,borderRadius:7,overflow:"hidden",marginBottom:8}}>
                      <div className="gbf-head" style={{background:"#F3E8FF",padding:"5px 10px",display:"grid",gridTemplateColumns:"2fr 80px 80px 80px 80px 22px",gap:5,borderBottom:"1px solid #DDD6FE"}}>
                        {["Manual Item","Unit","Rate","Qty","Amount",""].map(h=><span key={h} style={{fontSize:8,fontWeight:700,color:"#6D28D9",textTransform:"uppercase"}}>{h}</span>)}
                      </div>
                      {iwManualItems.map((it,idx)=>{
                        const amt=parseFloat(it.qty||0)*parseFloat(it.rate||0);
                        return(
                          <div key={idx} style={{display:"grid",gridTemplateColumns:"2fr 80px 80px 80px 80px 22px",gap:5,padding:"6px 8px",borderTop:idx>0?"1px solid #EDE9FE":"none",alignItems:"center",background:"white"}}>
                            <input type="text" value={it.description} placeholder={t("estimate.item_description")}
                              onChange={e=>{const a=[...iwManualItems];a[idx]={...a[idx],description:e.target.value};setIwManualItems(a);}}
                              style={{padding:"4px 6px",borderRadius:5,border:`1.5px solid ${T.b1}`,fontSize:11,outline:"none",fontFamily:"inherit",width:"100%",boxSizing:"border-box"}}/>
                            <PickSelect value={it.unit||"Sqft"} onChange={e=>{const a=[...iwManualItems];a[idx]={...a[idx],unit:e.target.value};setIwManualItems(a);}}
                              style={{padding:"4px 5px",borderRadius:5,border:`1px solid ${T.b1}`,fontSize:11,outline:"none",background:"white",width:"100%"}}>
                              {["Sqft","Cft","No","Running Ft","Unit","Kg","Lump Sum"].map(u=><option key={u}>{u}</option>)}
                            </PickSelect>
                            <input type="number" value={it.rate} placeholder={t("common.rate")}
                              onChange={e=>{const a=[...iwManualItems];a[idx]={...a[idx],rate:e.target.value};setIwManualItems(a);}}
                              style={{padding:"4px 6px",borderRadius:5,border:`1.5px solid ${T.b1}`,fontSize:11,textAlign:"right",outline:"none",fontFamily:"inherit",width:"100%",boxSizing:"border-box"}}/>
                            <input type="number" value={it.qty} placeholder={t("common.qty")}
                              onChange={e=>{const a=[...iwManualItems];a[idx]={...a[idx],qty:e.target.value};setIwManualItems(a);}}
                              style={{padding:"4px 6px",borderRadius:5,border:`1.5px solid ${T.b1}`,fontSize:11,textAlign:"right",outline:"none",fontFamily:"inherit",width:"100%",boxSizing:"border-box"}}/>
                            <span style={{fontSize:11,fontWeight:700,color:amt>0?"#059669":T.t4,textAlign:"right"}}>{amt>0?fmtC(amt):"—"}</span>
                            <button onClick={()=>setIwManualItems(p=>p.filter((_,i)=>i!==idx))}
                              style={{background:"#FEE2E2",color:"#DC2626",border:"none",borderRadius:3,width:18,height:18,fontSize:12,cursor:"pointer",lineHeight:"18px",textAlign:"center",padding:0}}>×</button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Empty state */}
                  {Object.keys(iwPicked).length===0 && iwManualItems.length===0 && (
                    <div style={{textAlign:"center",padding:"18px 0",color:T.t4,fontSize:12,border:`1px dashed ${T.b1}`,borderRadius:7,marginBottom:8}}>
                     {t("subcon.no_items_yet_click")} <b>{t("subcon.browse_pick_items_2")}</b> {t("subcon.to_select_from_library_or_add")}
                    </div>
                  )}

                  {/* + Manual Item button */}
                  <button onClick={()=>setIwManualItems(p=>[...p,{description:"",unit:"Sqft",qty:"",rate:""}])}
                    style={{padding:"5px 13px",fontSize:11.5,fontWeight:700,color:"#7C3AED",background:"#F3E8FF",border:"1.5px dashed #C4B5FD",borderRadius:5,cursor:"pointer"}}>
                   {t("subcon.manual_item")}
                  </button>

                  {/* ── SIDE SLIDE PICKER ─────────────────────── */}
                  {iwShowPicker && (<>
                    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:520,backdropFilter:"blur(2px)"}}/>
                    <div style={{position:"fixed",right:0,top:0,bottom:0,width:520,maxWidth:"95vw",background:"white",zIndex:521,boxShadow:"-6px 0 36px rgba(0,0,0,0.3)",display:"flex",flexDirection:"column",animation:"slideInRight .18s ease-out"}}>
                      {/* Picker header */}
                      <div style={{background:"#0F172A",padding:"14px 16px",flexShrink:0}}>
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                          <div style={{fontSize:14,fontWeight:700,color:"white"}}>{t("subcon.library_items")}</div>
                          <button onClick={()=>setIwShowPicker(false)}
                            style={{background:"#10B981",border:"none",color:"white",padding:"6px 14px",borderRadius:6,fontSize:12,fontWeight:700,cursor:"pointer"}}>{t("master_library.done")}</button>
                        </div>
                        <input type="text" value={iwSearch} placeholder={t("common.search_items")} autoFocus
                          onChange={e=>setIwSearch(e.target.value)}
                          style={{width:"100%",padding:"8px 11px",borderRadius:6,border:"none",fontSize:12,outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
                        <div style={{display:"flex",gap:5,marginTop:8,flexWrap:"wrap"}}>
                          {["All",...pkgWorkCats].map(t=>(
                            <button key={t} onClick={()=>setIwTradeFilter(t)} style={{
                              padding:"3px 9px",borderRadius:12,fontSize:10.5,fontWeight:600,cursor:"pointer",border:"none",
                              background:iwTradeFilter===t?"rgba(255,255,255,0.25)":"rgba(255,255,255,0.08)",
                              color:iwTradeFilter===t?"white":"rgba(255,255,255,0.5)",
                            }}>{t}</button>
                          ))}
                        </div>
                      </div>
                      {/* Picker body — category-grouped */}
                      <div style={{flex:1,overflowY:"auto"}}>
                        {iwLoading && <div style={{textAlign:"center",padding:"40px",color:"#94A3B8",fontSize:12}}>{t("common.loading_2")}</div>}
                        {!iwLoading && (()=>{
                          const filtered=(iwTradeFilter==="All"?iwItems:iwItems.filter(i=>i.trade_category===iwTradeFilter))
                            .filter(i=>!iwSearch||i.name.toLowerCase().includes(iwSearch.toLowerCase()));
                          if(!filtered.length) return(
                            <div style={{textAlign:"center",padding:"40px 20px",color:"#94A3B8",fontSize:12}}>
                              {iwItems.length===0
                                ?`No items for ${pkgSelType?.name} × ${pkgSelCity?.name} — add in Library → Subcon Rate Card → Work Item Rates`
                                :t("subcon.no_items_match_your_search")}
                            </div>
                          );
                          const cats=[...new Set(filtered.map(i=>i.trade_category||"Work Items"))];
                          return cats.map(cat=>{
                            const catItems=filtered.filter(i=>(i.trade_category||"Work Items")===cat);
                            return(
                              <div key={cat}>
                                <div style={{padding:"7px 14px",background:"#F1F5F9",fontSize:9.5,fontWeight:700,color:"#64748B",textTransform:"uppercase",letterSpacing:".5px",borderBottom:"1px solid #E2E8F0",borderTop:"1px solid #E2E8F0",position:"sticky",top:0}}>
                                  {cat} <span style={{fontWeight:400,color:"#94A3B8"}}>({catItems.length})</span>
                                </div>
                                {catItems.map(item=>{
                                  const isPicked=iwPicked[item.id]!==undefined;
                                  return(
                                    <div key={item.id}
                                      style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",borderBottom:"1px solid #F1F5F9",cursor:"pointer",background:isPicked?"#EFF6FF":"white",transition:"background .1s"}}
                                      onClick={()=>{
                                        if(isPicked) setIwPicked(p=>{const n={...p};delete n[item.id];return n;});
                                        else setIwPicked(p=>({...p,[item.id]:""}));
                                      }}>
                                      <div style={{width:17,height:17,borderRadius:4,border:`2px solid ${isPicked?"#2563EB":"#CBD5E1"}`,background:isPicked?"#2563EB":"white",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
                                        {isPicked&&<span style={{color:"white",fontSize:11,lineHeight:1}}>✓</span>}
                                      </div>
                                      <div style={{flex:1,minWidth:0}}>
                                        <div style={{fontSize:12.5,fontWeight:isPicked?700:500,color:"#0F172A",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{item.name}</div>
                                        <div style={{fontSize:10,color:"#64748B",marginTop:1}}>{item.unit} · ₹{Number(item.rate||0).toLocaleString("en-IN")}/unit</div>
                                      </div>
                                      {isPicked&&(
                                        <input type="number" value={iwPicked[item.id]||""} placeholder={t("common.qty")}
                                          onChange={e=>{e.stopPropagation();setIwPicked(p=>({...p,[item.id]:e.target.value}));}}
                                          onClick={e=>e.stopPropagation()}
                                          style={{width:72,padding:"5px 8px",borderRadius:5,border:"1.5px solid #3B82F6",fontSize:12,textAlign:"right",outline:"none",fontFamily:"inherit",background:"white"}}/>
                                      )}
                                      <div style={{fontSize:12,fontWeight:700,color:"#475569",minWidth:60,textAlign:"right"}}>
                                        ₹{Number(item.rate||0).toLocaleString("en-IN")}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          });
                        })()}
                      </div>
                      {/* Picker footer */}
                      <div style={{padding:"12px 16px",background:"#0F172A",flexShrink:0,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                        <div style={{fontSize:11,color:"rgba(255,255,255,0.6)"}}>{t("subcon.object_selected_fmtc", { Object: Object.values(iwPicked).filter(q=>parseFloat(q||0)>0).length, fmtC: fmtC(Object.entries(iwPicked).reduce((s,[id,qty])=>{const it=iwItems.find(i=>String(i.id)===String(id));return s+(parseFloat(it?.rate||0)*parseFloat(qty||0));},0)) })}</div>
                        <button onClick={()=>setIwShowPicker(false)}
                          style={{padding:"7px 20px",borderRadius:6,background:"#10B981",color:"white",border:"none",fontSize:12,fontWeight:700,cursor:"pointer"}}>{t("subcon.done_picking")}</button>
                      </div>
                    </div>
                  </>)}
                </div>
              )}
            </div>
          )}

          {/* Basic Info — only for manual / item-wise modes (package mode has its own info panel) */}
          {woType!=="package" && <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:9,marginBottom:14}}>
            <div style={{gridColumn:"1/3"}}>
              <label style={lblStyle}>{t("common.subcontractor_2")}</label>
              <div style={{display:"flex",gap:6,alignItems:"stretch"}}>
                <input list="sc-list-wo" value={form.subcon_name}
                  onChange={e=>setForm(p=>({...p,subcon_name:e.target.value}))}
                  placeholder={t("subcon.select_from_library_or_type_new")}
                  style={{...inpStyle,flex:1}}/>
                <datalist id="sc-list-wo">
                  {subcons.map(s=>(
                    <option key={s.id} value={s.name}>
                      {s.trade || ""}{s.labour_strength?` • ${s.labour_strength} labour`:""}
                    </option>
                  ))}
                </datalist>
                {/* Naya subcontractor = POST /library/subcontractors (Library YA Subcon CREATE) */}
                {canAny(["Library","Subcon"],"create")&&<button type="button" onClick={()=>setShowAddSc(true)}
                  title={t("subcon.add_new_subcontractor_to_master_library")}
                  style={{padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.blu}`,background:T.bluL,color:T.blu,fontSize:11,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap"}}>
                 {t("subcon.new")}
                </button>}
              </div>
              {/* Labour strength chip — appears when typed name matches a library entry */}
              {matchedSubcon && (
                <div style={{marginTop:5,display:"flex",gap:6,flexWrap:"wrap",fontSize:10.5}}>
                  {matchedSubcon.trade && (
                    <span style={{padding:"2px 8px",borderRadius:10,background:T.bluL,color:T.blu,fontWeight:700}}>
                      {matchedSubcon.trade}
                    </span>
                  )}
                  {matchedSubcon.labour_strength > 0 && (
                    <span style={{padding:"2px 8px",borderRadius:10,background:"#DCFCE7",color:"#15803D",fontWeight:700}}>
                      👷 {matchedSubcon.labour_strength} labour
                    </span>
                  )}
                  {matchedSubcon.phone && (
                    <span style={{padding:"2px 8px",borderRadius:10,background:T.surfaceB,color:T.t3,fontWeight:600}}>
                      📞 {matchedSubcon.phone}
                    </span>
                  )}
                  {matchedSubcon.city && (
                    <span style={{padding:"2px 8px",borderRadius:10,background:T.surfaceB,color:T.t3,fontWeight:600}}>
                      📍 {matchedSubcon.city}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div>
              <label style={lblStyle}>{t("common.category")}</label>
              <SearchSelect value={form.subcon_category} options={CATS}
                onChange={v=>setForm(p=>({...p,subcon_category:v}))} placeholder={t("common.select_category")}/>
            </div>
            <div>
              <label style={lblStyle}>{t("common.retention")}</label>
              <input type="number" value={form.retention_pct} onChange={e=>setForm(p=>({...p,retention_pct:e.target.value}))} style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>{t("common.tds")}</label>
              <input type="number" value={form.tds_pct} onChange={e=>setForm(p=>({...p,tds_pct:e.target.value}))} style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>{t("common.start_date")}</label>
              <input type="date" value={form.start_date} onChange={e=>setForm(p=>({...p,start_date:e.target.value}))} style={inpStyle}/>
            </div>
          </div>
          }
          {woType!=="package" && (
            <div style={{marginBottom:14}}>
              <WoMaterialMode value={form.material_mode} onChange={v=>setForm(p=>({...p,material_mode:v}))}/>
            </div>
          )}

          {/* Sections & Grand Total — manual / item-wise mode only */}
          {woType!=="package" && (<>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
            <div style={{fontSize:11,fontWeight:700,color:T.t2,textTransform:"uppercase",letterSpacing:".4px"}}>{t("subcon.sections_boq_items")}</div>
            <div style={{display:"flex",gap:6}}>
              <button onClick={()=>openSched({})} data-testid="wo-sched-all" title={t("subcon.ws_btn_all_title")}
                style={{background:T.indL,color:T.ind,border:"1px solid "+T.ind,borderRadius:5,padding:"5px 12px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
               {t("subcon.ws_btn_all")}
              </button>
              <button onClick={addSection}
                style={{background:T.blu,color:"white",border:"none",borderRadius:5,padding:"5px 12px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
               {t("common.add_section")}
              </button>
            </div>
          </div>
          {/* Line jodne ke 4 tareeke */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:8,marginBottom:12}}>
            {[
              {k:"estimate",  l:t("subcon.way_estimate"),  d:t("subcon.way_estimate_sub")},
              {k:"rate_card", l:t("subcon.way_rate_card"), d:t("subcon.way_rate_card_sub")},
              {k:"item",      l:t("subcon.way_item"),      d:t("subcon.way_item_sub")},
              {k:"manual",    l:t("subcon.way_manual"),    d:t("subcon.way_manual_sub")},
              {k:"copy",      l:t("subcon.way_copy"),      d:t("subcon.way_copy_sub")},
            ].map(w=>(
              <button key={w.k} onClick={()=> w.k==="manual" ? addManualLine() : w.k==="copy" ? setCopyOpen(true) : setPicker(w.k)}
                style={{textAlign:"left",padding:"9px 11px",borderRadius:8,border:`1px solid ${T.b2}`,background:T.surface,cursor:"pointer"}}>
                <div style={{fontSize:12.5,fontWeight:600,color:T.ind}}>{w.l}</div>
                <div style={{fontSize:11,color:T.t3,marginTop:2,lineHeight:1.35}}>{w.d}</div>
              </button>
            ))}
          </div>

          {copyFrom && (
            <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",padding:"7px 10px",marginBottom:10,borderRadius:8,background:T.indL,fontSize:12,color:T.t2}}>
              <span><b style={{color:T.ind}}>{t("subcon.copy_from_label")}</b> {copyFrom.label}</span>
              {copyFrom.method !== "manual" && <span style={{color:T.t3}}>· {t("subcon.copy_sched_will")}</span>}
              <button type="button" onClick={()=>setCopyFrom(null)} aria-label={t("subcon.copy_unlink")} title={t("subcon.copy_unlink")}
                style={{marginLeft:"auto",background:"none",border:"none",color:T.t3,cursor:"pointer",fontSize:15,lineHeight:1}}>×</button>
            </div>
          )}
          {form.sections.map((sec,si)=>{
            const secTotal = sec.items.reduce((s,it)=>s+(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0),0);
            const secArea = areaOf(sec);
            return(
              <div key={si} style={{background:T.surfaceB,border:"1.5px solid "+T.b1,borderRadius:9,marginBottom:12,overflow:"hidden"}}>
                {/* Section header */}
                <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:"#1E293B",borderBottom:"1px solid rgba(255,255,255,0.08)"}}>
                  <div onClick={()=>toggleSecCollapse(si)} style={{cursor:"pointer",flexShrink:0,display:"flex",alignItems:"center"}}>
                    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={2.5}
                      style={{transition:"transform .2s",transform:!secCollapsed[si]?"rotate(90deg)":"rotate(0deg)"}}>
                      <polyline points="9 18 15 12 9 6"/>
                    </svg>
                  </div>
                  <span style={{fontSize:10,fontWeight:700,color:"rgba(255,255,255,0.4)",minWidth:20}}>#{si+1}</span>
                  <input value={sec.title} onChange={e=>updateSection(si,"title",e.target.value)}
                    onClick={e=>e.stopPropagation()}
                    placeholder={t("subcon.section_name_e_g_plinth_work")}
                    style={{flex:1,padding:"5px 9px",borderRadius:5,border:"1px solid rgba(255,255,255,0.15)",background:"rgba(255,255,255,0.08)",color:"white",fontSize:12.5,outline:"none",fontFamily:"inherit"}}/>
                  {secArea!==null&&(
                    <label style={{display:"flex",alignItems:"center",gap:5,fontSize:10.5,color:"rgba(255,255,255,0.6)",whiteSpace:"nowrap"}} onClick={e=>e.stopPropagation()}>
                      {t("subcon.area_label")}
                      <input type="number" min="0" value={secArea} onChange={e=>setArea(si,e.target.value)} aria-label={t("subcon.area_label")} title={t("subcon.area_title")}
                        style={{width:80,padding:"4px 6px",borderRadius:5,border:"1px solid rgba(255,255,255,0.25)",background:"rgba(255,255,255,0.12)",color:"white",fontSize:12,outline:"none",fontFamily:"inherit"}}/>
                    </label>
                  )}
                  <button onClick={e=>{e.stopPropagation();openSched({si});}} data-testid={"wo-sched-sec-"+si} title={t("subcon.ws_btn_sec_title")}
                    style={{background:"rgba(255,255,255,0.1)",border:"1px solid rgba(255,255,255,0.2)",color:"white",borderRadius:5,padding:"3px 8px",fontSize:10.5,fontWeight:600,cursor:"pointer",whiteSpace:"nowrap"}}>
                    {t("subcon.ws_btn_sec")}
                  </button>
                  <span style={{fontSize:11,fontWeight:700,color:"#4ADE80",minWidth:80,textAlign:"right"}}>{fmtC(secTotal)}</span>
                  {form.sections.length>1&&(
                    <button onClick={()=>removeSection(si)} style={{background:"none",border:"none",color:"rgba(255,255,255,0.4)",cursor:"pointer",fontSize:16,padding:0,lineHeight:1}}>×</button>
                  )}
                </div>

                {/* Items — hidden when collapsed */}
                {!secCollapsed[si]&&(<div style={{padding:"10px 12px"}}>
                  <div className="gbf-box">
                  <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 90px 84px 28px",gap:6,marginBottom:5,background:T.surfaceB}}>
                    {["Description","Unit","Qty","Rate/Unit","Amt",""].map(h=><div key={h} style={{fontSize:8.5,color:T.t4,fontWeight:700,textTransform:"uppercase"}}>{h}</div>)}
                  </div>
                  {sec.items.map((it,ii)=>{
                    const amt=(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0);
                    const fl = lineFlags(it);
                    // Rate card ka unit aaya ho tabhi lock (category / material par unit na bhara ho to likhne do).
                    const unitLocked = (it.source==="rate_card" || it.source==="item") && !!String(it.unit||"").trim();
                    const schedOn = schedable(it);
                    return(
                      <React.Fragment key={ii}>
                      <div style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 90px 84px 28px",gap:6,marginBottom:(it.source&&it.source!=="manual")||fl.length||schedOn?2:6,alignItems:"center"}}>
                        <div style={{position:"relative"}}>
                          <input value={it.description} onChange={e=>updateItem(si,ii,"description",e.target.value)}
                            placeholder={t("estimate.item_description")}
                            data-wo-desc={`new-${si}-${ii}`}
                            style={{...inpStyle,paddingRight:28}}/>
                          <button onClick={()=>{setShowLibFor({secIdx:si,itemIdx:ii});setLibSearch("");}}
                            title={t("subcon.pick_from_library")}
                            style={{position:"absolute",right:4,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:T.blu,fontSize:14,lineHeight:1,padding:0}}>📚</button>
                        </div>
                        <input value={it.unit} onChange={e=>updateItem(si,ii,"unit",e.target.value)} placeholder={t("master_library.sqft")}
                          readOnly={unitLocked} title={unitLocked?t("subcon.unit_rate_card_ka"):undefined}
                          style={unitLocked?{...inpStyle,background:T.surfaceB,color:T.t3}:inpStyle}/>
                        <input type="number" value={it.qty} onChange={e=>updateItem(si,ii,"qty",e.target.value)} placeholder="0" style={fl.some(x=>x.kind==="qty")?{...inpStyle,borderColor:T.amb}:inpStyle}/>
                        <input type="number" value={it.rate} onChange={e=>updateItem(si,ii,"rate",e.target.value)} placeholder="0" style={fl.some(x=>x.kind==="rate")?{...inpStyle,borderColor:T.amb}:inpStyle}/>
                        <div style={{fontSize:11,fontWeight:700,color:T.grn,textAlign:"right"}}>{amt>0?fmtC(amt):""}</div>
                        <button onClick={()=>removeItem(si,ii)} style={{background:"none",border:"none",color:T.red,cursor:"pointer",fontSize:15,padding:0,lineHeight:1}}>×</button>
                      </div>
                      {((it.source&&it.source!=="manual")||fl.length>0||schedOn)&&(
                        <div style={{display:"flex",flexWrap:"wrap",gap:"2px 10px",fontSize:10.5,margin:"0 0 7px 2px"}}>
                          {SRC_LABEL[it.source]&&<span style={{color:T.ind,fontWeight:600}}>{SRC_LABEL[it.source]}</span>}
                          {it.card_rate!=null&&it.card_rate!==""&&<span style={{color:T.t3}}>{t("subcon.line_card_rate",{rate:fmtC(it.card_rate)})}</span>}
                          {it.source==="estimate"&&it.balance!=null&&<span style={{color:T.t3}}>{t("subcon.line_boq_baaki",{n:it.balance,unit:it.unit||""})}</span>}
                          {fl.map(x=>(
                            <span key={x.kind} style={{color:T.amb,fontWeight:600}}>
                              {x.kind==="rate"?t("subcon.line_rate_upar"):t("subcon.line_qty_upar")}
                            </span>
                          ))}
                          {schedOn&&<WoSchedChip sched={it.sched} rate={it.rate} unit={it.unit} testId={"wo-sched-line-"+si+"-"+ii}
                            onEdit={()=>openSched({si,ii})} onRemove={()=>updateItem(si,ii,"sched",null)}/>}
                        </div>
                      )}
                      </React.Fragment>
                    );
                  })}
                  </div>
                  <button onClick={()=>addItem(si)}
                    style={{background:"none",border:"1px dashed "+T.b1,color:T.blu,cursor:"pointer",fontSize:11,fontWeight:600,padding:"5px 10px",borderRadius:5,width:"100%",marginTop:2}}>
                   {t("common.add_item")}
                  </button>
                </div>)}
              </div>
            );
          })}

          {/* Rate card se zyada rate / BOQ se zyada qty → approval ki wajah */}
          {(flaggedCount>0||apprAsk)&&(
            <div style={{border:`1px solid ${T.ambM}`,background:T.ambL,borderRadius:8,padding:"10px 12px",marginBottom:10}}>
              <div style={{fontSize:12.5,fontWeight:600,color:T.t1,marginBottom:4}}>{t("subcon.appr_box_title",{n:flaggedCount})}</div>
              <div style={{fontSize:11.5,color:T.t2,marginBottom:6,lineHeight:1.45}}>{t("subcon.appr_box_help")}</div>
              <textarea value={apprReason} onChange={e=>setApprReason(e.target.value)} rows={2}
                placeholder={t("subcon.appr_box_placeholder")} aria-label={t("subcon.appr_box_title",{n:flaggedCount})}
                style={{...inpStyle,resize:"vertical",fontFamily:"inherit"}}/>
            </div>
          )}

          {/* Grand Total */}
          <div style={{textAlign:"right",fontSize:14,fontWeight:800,color:T.grn,padding:"6px 0"}}>{t("subcon.grand_total_fmtc", { fmtC: fmtC(grandTotal) })}</div>
          {picker&&<WoLinePicker mode={picker} projectId={projectId} onAdd={addGroups} onClose={()=>setPicker(null)}/>}
          {schedBox&&<WoSchedModal lines={schedBox.lines} scopeLabel={schedBox.label} onApply={applySched} onClose={()=>setSchedBox(null)}/>}
          {copyOpen&&<WoCopyPicker currentProjectId={projectId} onPick={applyCopy} onClose={()=>setCopyOpen(false)}/>}
          </>)}
        </div>

        {/* Footer */}
        <div style={{padding:"12px 20px",borderTop:"1px solid #E5E7EB",display:"flex",gap:8,flexShrink:0,alignItems:"center",background:"white"}}>
          {/* PDF download — only in package builder mode */}
          {/* Print / PDF = Subcon EXPORT (5 Oct 2026) */}
          {pkgBuilderMode && can("Subcon","export") && (
            <button onClick={()=>window.print()} title={t("subcon.download_pdf_of_current_view")}
              style={{padding:"8px 14px",borderRadius:7,border:"1.5px solid #94A3B8",background:"white",fontSize:12,fontWeight:600,color:"#334155",cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
             {t("subcon.pdf")}
            </button>
          )}
          {/* Subtotal display */}
          {pkgBuilderMode && pkgGrandTotal>0 && (
            <span style={{fontSize:12,color:"#64748B",fontWeight:500}}>
             {t("common.subtotal")} <strong style={{color:"#0F172A"}}>{t("subcon.rs_math", { Math: Math.round(pkgGrandTotal).toLocaleString("en-IN") })}</strong>
            </span>
          )}
          <div style={{marginLeft:"auto",display:"flex",gap:8}}>
            <button onClick={onClose} style={{padding:"9px 18px",borderRadius:7,border:"1px solid #D1D5DB",background:"#F8FAFC",fontSize:12.5,fontWeight:600,color:"#374151",cursor:"pointer"}}>{t("common.cancel")}</button>
            <button onClick={submit} disabled={saving}
              style={{padding:"9px 22px",borderRadius:7,background:saving?"#9CA3AF":"#2563EB",color:"white",border:"none",fontSize:12.5,fontWeight:700,cursor:saving?"not-allowed":"pointer"}}>
              {saving?t("common.creating"):t("subcon.create_work_order")}
            </button>
          </div>
        </div>
      </div>

      {/* Add new subcontractor → master library */}
      {showAddSc && (
        <SubconLibraryFormModal
          onClose={()=>setShowAddSc(false)}
          onSaved={(newSc)=>{
            // 1. Append to local list so the datalist + chip updates immediately
            if (setSubcons) setSubcons(prev => [newSc, ...(prev || [])]);
            // 2. Auto-select the new subcontractor in the WO form
            setForm(p => ({
              ...p,
              subcon_name: newSc.name,
              // If the library entry's trade matches a WO category, prefill it
              subcon_category: (function() {
                const t = (newSc.trade || "").toLowerCase();
                const cats = ["Civil","Electrical","Plumbing","Finishing","Structural","MEP","Waterproofing","Painting","Tiling","Other"];
                return cats.find(c => t.includes(c.toLowerCase())) || p.subcon_category;
              })(),
            }));
            setShowAddSc(false);
          }}
          inpStyle={inpStyle}
          lblStyle={lblStyle}
        />
      )}

      {/* Library picker modal */}
      {showLibFor&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:600,display:"flex",alignItems:"center",justifyContent:"center"}}
          onClick={()=>setShowLibFor(null)}>
          <div onClick={e=>e.stopPropagation()} style={{background:T.surface,borderRadius:10,width:"min(420px,92vw)",maxHeight:"70vh",display:"flex",flexDirection:"column",boxShadow:"0 20px 50px rgba(0,0,0,0.3)"}}>
            <div style={{background:"#0F172A",padding:"10px 14px",borderRadius:"10px 10px 0 0",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontSize:13,fontWeight:700,color:"white"}}>{t("subcon.library_subcon_category", { subcon_category: form.subcon_category })}</div>
              <button onClick={()=>setShowLibFor(null)} style={{background:"none",border:"none",color:"rgba(255,255,255,0.5)",fontSize:18,cursor:"pointer"}}>×</button>
            </div>
            <div style={{padding:"10px 12px",borderBottom:"1px solid "+T.b1}}>
              <input value={libSearch} onChange={e=>setLibSearch(e.target.value)} placeholder={t("subcon.search_items")}
                style={{...inpStyle,marginBottom:0}}/>
            </div>
            <div style={{flex:1,overflowY:"auto"}}>
              {filteredLib.length===0&&<div style={{padding:"20px",textAlign:"center",color:T.t4,fontSize:12}}>{t("subcon.no_items_found")}</div>}
              {filteredLib.map(item=>(
                <div key={item.id} onClick={()=>pickLibItem(item)}
                  style={{padding:"9px 14px",borderBottom:"1px solid "+T.b1,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}
                  onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB}
                  onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                  <div>
                    <div style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{item.name}</div>
                    <div style={{fontSize:10.5,color:T.t4}}>{item.unit||"—"}</div>
                  </div>
                  {item.rate&&<div style={{fontSize:12,fontWeight:700,color:T.grn}}>₹{item.rate}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────
// SubconLibraryFormModal — inline "Add new subcontractor" form opened
// from inside NewWOModal / EditWOModal. Mirrors the field set used by
// MasterLibraryModule's SubcontractorSection so the master library
// stays consistent regardless of where the subcon was first created.
//
// POSTs to /library/subcontractors (the same endpoint MasterLibrary
// uses), then calls onSaved(newRow) so the caller can:
//   1. Append the row to its local `subcons` list (no full re-fetch)
//   2. Auto-select the new entry in the WO form
// ─────────────────────────────────────────────────────────────────────
function SubconLibraryFormModal({ onClose, onSaved, inpStyle, lblStyle }) {
  // Trade / Specialty ki hardcoded list hata di gayi — thekedar kaun sa kaam
  // karta hai, wo Work Category master se aata hai (Library -> Work Category).
  const [trades, setTrades] = useState([]);
  useEffect(() => {
    api.get("/library/work-categories").then(r => {
      if (r.success) setTrades((r.data||[]).map(c => c.name));
    });
  }, []);
  const [form, setForm] = useState({
    name: "", owner: "", trade: "", phone: "", city: "",
    labour_strength: 0, gstin: "", status: "Active",
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const upd = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const save = async () => {
    if (!form.name.trim()) { setErr(t("subcon.firm_company_name_is_required")); return; }
    setSaving(true); setErr("");
    try {
      const res = await api.post("/library/subcontractors", form);
      setSaving(false);
      if (res?.success === false) { setErr(res.message || "Save failed"); return; }
      onSaved && onSaved(res.data || { ...form, id: Date.now() });
    } catch (e) {
      setSaving(false);
      setErr(e?.message || "Network error");
    }
  };

  return (
    <div 
      style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.55)",zIndex:700,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div onClick={e=>e.stopPropagation()}
        style={{background:T.surface,borderRadius:12,width:"min(560px,95vw)",maxHeight:"92vh",display:"flex",flexDirection:"column",boxShadow:"0 24px 64px rgba(0,0,0,0.35)"}}>
        {/* Header */}
        <div style={{background:"#0F172A",padding:"13px 18px",borderRadius:"12px 12px 0 0",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div>
            <div style={{fontSize:14,fontWeight:700,color:"white"}}>{t("subcon.add_subcontractor_to_library")}</div>
            <div style={{fontSize:10.5,color:"rgba(255,255,255,0.55)",marginTop:1}}>{t("subcon.saved_to_master_library_so_it")}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"rgba(255,255,255,0.5)",fontSize:20,cursor:"pointer",lineHeight:1}}>×</button>
        </div>
        {/* Body */}
        <div style={{flex:1,overflowY:"auto",padding:16}}>
          {err && (
            <div style={{padding:"7px 10px",borderRadius:6,background:"#FEE2E2",color:"#B91C1C",fontSize:11.5,fontWeight:600,marginBottom:10}}>
              {err}
            </div>
          )}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
            <div>
              <label style={lblStyle}>{t("subcon.firm_company_name")}</label>
              <input value={form.name} onChange={e=>upd("name", e.target.value)}
                placeholder={t("master_library.e_g_raj_construction")} style={inpStyle} autoFocus/>
            </div>
            <div>
              <label style={lblStyle}>{t("master_library.owner_contact_person")}</label>
              <input value={form.owner} onChange={e=>upd("owner", e.target.value)}
                placeholder={t("common.owner_name")} style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>{t("subcon.trade_specialty")}</label>
              <PickSelect value={form.trade} onChange={e=>upd("trade", e.target.value)} style={inpStyle}>
                <option value="">{t("common.select_category")}</option>
                {trades.map(tc=><option key={tc} value={tc}>{tc}</option>)}
              </PickSelect>
            </div>
            <div>
              <label style={lblStyle}>{t("common.phone")}</label>
              <input value={form.phone} onChange={e=>upd("phone", e.target.value)}
                placeholder={t("common.91_xxxxx_xxxxx")} style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>{t("common.city")}</label>
              <input value={form.city} onChange={e=>upd("city", e.target.value)}
                placeholder={t("subcon.raipur")} style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>{t("master_library.labour_strength")}</label>
              <input type="number" min={0} value={form.labour_strength || ""}
                onChange={e=>upd("labour_strength", parseInt(e.target.value) || 0)}
                placeholder="e.g. 15" style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>GSTIN</label>
              <input value={form.gstin} onChange={e=>upd("gstin", e.target.value)}
                placeholder={t("master_library.if_registered")} style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>{t("common.status")}</label>
              <PickSelect value={form.status} onChange={e=>upd("status", e.target.value)} style={inpStyle}>
                <option value="Active">{t("common.active")}</option>
                <option value="Inactive">{t("subcon.inactive")}</option>
                <option value="Blacklisted">{t("subcon.blacklisted")}</option>
              </PickSelect>
            </div>
          </div>
        </div>
        {/* Footer */}
        <div style={{padding:"12px 16px",borderTop:"1px solid "+T.b1,display:"flex",gap:8}}>
          <button onClick={onClose}
            style={{flex:1,padding:"9px",borderRadius:7,border:"1px solid "+T.b1,background:T.surface,fontSize:12,cursor:"pointer"}}>
           {t("common.cancel")}
          </button>
          <button onClick={save} disabled={saving || !form.name.trim()}
            style={{flex:2,padding:"9px",borderRadius:7,background:(saving||!form.name.trim())?T.t4:T.blu,color:"white",border:"none",fontSize:13,fontWeight:700,cursor:(saving||!form.name.trim())?"not-allowed":"pointer"}}>
            {saving ? t("common.saving_2") : t("subcon.save_use")}
          </button>
        </div>
      </div>
    </div>
  );
}


function EditWOModal({ wo, subcons, projectId, fmtC, inpStyle, lblStyle, onClose, onSaved }) {
  const CATS = ["Civil","Electrical","Plumbing","Finishing","Structural","MEP","Waterproofing","Painting","Tiling","Other"];
  const blankItem = () => ({ description:"", unit:"", qty:"", rate:"", isNew:true });
  const blankSection = () => ({ id: null, title:"", items:[blankItem()], isNew:true });

  const [form, setForm] = useState({
    subcon_name: wo.subcon_name||"",
    subcon_category: wo.subcon_category||"Civil",
    description: wo.description||"",
    retention_pct: wo.retention_pct ?? 5, // 0% ko 5% nahi banana (SUB-04)
    tds_pct: wo.tds_pct ?? 2,
    start_date: wo.start_date ? wo.start_date.split("T")[0] : "",
    end_date: wo.end_date ? wo.end_date.split("T")[0] : "",
    status: wo.status||"Active",
  });
  const [sections, setSections] = useState([]);
  const [loadingSecs, setLoadingSecs] = useState(true);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [secCollapsed, setSecCollapsed] = useState({});
  const [libItems, setLibItems] = useState([]);
  const [showLibFor, setShowLibFor] = useState(null);
  const [libSearch, setLibSearch] = useState("");

  useEffect(()=>{
    api.get("/subcon/work-orders/"+wo.id).then(r=>{
      if(r.success){
        const secs = (r.data.sections||[]).map(s=>({
          ...s, items: (s.items||[]).map(it=>({...it, isNew:false})), isNew:false
        }));
        setSections(secs);
      }
      setLoadingSecs(false);
    }).catch(()=>setLoadingSecs(false));
    api.get("/library/materials").then(r=>{ if(r.success) setLibItems(r.data||[]); }).catch(()=>{});
  },[wo.id]);

  // Section helpers
  const addSection = () => setSections(p=>[...p, blankSection()]);
  const removeSection = (si) => setSections(p=>p.filter((_,i)=>i!==si));
  const updateSection = (si,key,val) => setSections(p=>p.map((s,i)=>i===si?{...s,[key]:val}:s));
  const addItem = (si) => {
    setSections(p=>p.map((s,i)=>i===si?{...s,items:[...s.items,blankItem()]}:s));
    // Auto-focus new description input — keyboard-friendly (same UX as
    // NewWOModal). Defers to setTimeout so the row is in the DOM first.
    setTimeout(() => {
      const sec = sections[si];
      if (!sec) return;
      const newIdx = sec.items.length;
      const el = document.querySelector(`[data-wo-desc="edit-${si}-${newIdx}"]`);
      if (el) el.focus();
    }, 0);
  };
  const removeItem = (si,ii) => setSections(p=>p.map((s,i)=>i===si?{...s,items:s.items.filter((_,j)=>j!==ii)}:s));
  const updateItem = (si,ii,key,val) => setSections(p=>p.map((s,i)=>i===si?{...s,items:s.items.map((it,j)=>j===ii?{...it,[key]:val}:it)}:s));
  const pickLibItem = (item) => {
    if(!showLibFor) return;
    const {si,ii} = showLibFor;
    updateItem(si,ii,"description",item.name);
    updateItem(si,ii,"unit",item.unit||"");
    setShowLibFor(null); setLibSearch("");
  };

  const grandTotal = sections.reduce((st,sec)=>st+sec.items.reduce((s,it)=>s+(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0),0),0);

  const submit = async () => {
    if(!form.subcon_name) return alert(t("subcon.subcontractor_required"));
    if(!reason.trim()) return alert(t("subcon.change_reason_required_for_approval"));
    const validSecs = sections.filter(s=>s.title.trim());
    setSaving(true);
    const res = await api.post("/subcon/work-orders/"+wo.id+"/amendment",{
      proposed_form: form,
      proposed_sections: validSecs.map(s=>({
        id: s.id||null,
        title: s.title,
        items: s.items.filter(i=>i.description&&i.qty&&i.rate).map(i=>({
          id: i.id||null,
          description:i.description, unit:i.unit||"", qty:parseFloat(i.qty), rate:parseFloat(i.rate)
        }))
      })),
      reason,
    }).catch(()=>({success:false,message:t("common.network_error")}));
    setSaving(false);
    if(res.success){
      api.post("/approvals/submit", {
        module: "Subcon WO Amendment",
        ref_id: res.data.id,
        ref_no: res.data.amendment_no || wo.wo_number || "",
        title: (form.subcon_name||"") + " - WO Amendment",
        amount: grandTotal || 0,
        project_id: wo.project_id || projectId,
        project_name: wo.project_name || "",
        notes: reason || "",
      }).catch(e => console.error("Approval submit:", e));
      apiCache.refreshApprovals();  // pre-warm badge
      onSaved();
    }
    else alert(res.message||"Failed");
  };

  const filteredLib = libItems.filter(i=>!libSearch||i.name.toLowerCase().includes(libSearch.toLowerCase()));

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:600,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{background:T.surface,borderRadius:12,width:"min(800px,97vw)",maxHeight:"92vh",display:"flex",flexDirection:"column",boxShadow:"0 24px 64px rgba(0,0,0,0.35)"}}>

        {/* Header */}
        <div style={{background:"#0F172A",padding:"13px 18px",borderRadius:"12px 12px 0 0",display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
          <div>
            <div style={{fontSize:14,fontWeight:700,color:"white"}}>{t("subcon.edit_work_order")}</div>
            <div style={{fontSize:10,color:"rgba(255,255,255,0.4)",marginTop:2}}>{t("subcon.changes_will_require_admin_approval_before")}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"rgba(255,255,255,0.5)",fontSize:22,cursor:"pointer",lineHeight:1}}>×</button>
        </div>

        <div style={{flex:1,overflowY:"auto",padding:16}}>

          {/* Basic Info */}
          <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".5px",marginBottom:8}}>{t("subcon.basic_details")}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:9,marginBottom:16,background:T.surfaceB,padding:12,borderRadius:8,border:"1px solid "+T.b1}}>
            <div style={{gridColumn:"1/3"}}>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("common.subcontractor_2")}</label>
              <input list="sc-edit-list" value={form.subcon_name} onChange={e=>setForm(p=>({...p,subcon_name:e.target.value}))} style={inpStyle}/>
              <datalist id="sc-edit-list">{subcons.map(s=><option key={s.id} value={s.name}/>)}</datalist>
            </div>
            <div>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("common.category")}</label>
              <SearchSelect value={form.subcon_category} options={CATS}
                onChange={v=>setForm(p=>({...p,subcon_category:v}))} placeholder={t("common.select_category")}/>
            </div>
            <div>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("common.status")}</label>
              <SearchSelect value={form.status} options={["Active","On Hold","Completed","Cancelled"]}
                onChange={v=>setForm(p=>({...p,status:v}))} placeholder={t("common.select_status")}/>
            </div>
            <div>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("common.retention")}</label>
              <input type="number" value={form.retention_pct} onChange={e=>setForm(p=>({...p,retention_pct:e.target.value}))} style={inpStyle}/>
            </div>
            <div>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("common.tds")}</label>
              <input type="number" value={form.tds_pct} onChange={e=>setForm(p=>({...p,tds_pct:e.target.value}))} style={inpStyle}/>
            </div>
            <div>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("common.start_date")}</label>
              <input type="date" value={form.start_date} onChange={e=>setForm(p=>({...p,start_date:e.target.value}))} style={inpStyle}/>
            </div>
            <div>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("common.end_date")}</label>
              <input type="date" value={form.end_date} onChange={e=>setForm(p=>({...p,end_date:e.target.value}))} style={inpStyle}/>
            </div>
            <div style={{gridColumn:"1/4"}}>
              <label style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:3}}>{t("subcon.description_remark")}</label>
              <input value={form.description} onChange={e=>setForm(p=>({...p,description:e.target.value}))} style={inpStyle} placeholder={t("common.optional")}/>
            </div>
          </div>

          {/* Sections & BOQ */}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
            <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".5px"}}>
             {t("subcon.sections_boq_items")}
              <span style={{marginLeft:8,fontSize:10,fontWeight:700,color:T.grn}}>{t("subcon.grand_total_fmtc", { fmtC: fmtC(grandTotal) })}</span>
            </div>
            <button onClick={addSection}
              style={{background:T.blu,color:"white",border:"none",borderRadius:5,padding:"5px 12px",fontSize:11,fontWeight:700,cursor:"pointer"}}>
             {t("common.add_section")}
            </button>
          </div>

          {loadingSecs&&<div style={{textAlign:"center",padding:"20px",color:T.t4,fontSize:12}}>{t("subcon.loading_sections")}</div>}

          {sections.map((sec,si)=>{
            const secTotal = sec.items.reduce((s,it)=>s+(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0),0);
            const isOpen = !secCollapsed[si];
            return(
              <div key={si} style={{background:T.surfaceB,border:"1.5px solid "+(sec.isNew?T.blu:T.b1),borderRadius:9,marginBottom:10,overflow:"hidden"}}>
                <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:"#1E293B",borderBottom:"1px solid rgba(255,255,255,0.08)"}}>
                  <div onClick={()=>setSecCollapsed(p=>({...p,[si]:!p[si]}))} style={{cursor:"pointer",flexShrink:0}}>
                    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={2.5}
                      style={{transition:"transform .2s",transform:isOpen?"rotate(90deg)":"rotate(0deg)"}}>
                      <polyline points="9 18 15 12 9 6"/>
                    </svg>
                  </div>
                  {sec.isNew&&<span style={{fontSize:9,fontWeight:700,padding:"1px 5px",borderRadius:3,background:"#1D4ED8",color:"white"}}>NEW</span>}
                  <span style={{fontSize:10,fontWeight:700,color:"rgba(255,255,255,0.4)",minWidth:20}}>#{si+1}</span>
                  <input value={sec.title} onChange={e=>updateSection(si,"title",e.target.value)}
                    onClick={e=>e.stopPropagation()}
                    placeholder={t("subcon.section_name")}
                    style={{flex:1,padding:"5px 9px",borderRadius:5,border:"1px solid rgba(255,255,255,0.15)",background:"rgba(255,255,255,0.08)",color:"white",fontSize:12.5,outline:"none",fontFamily:"inherit"}}/>
                  <span style={{fontSize:11,fontWeight:700,color:"#4ADE80",minWidth:80,textAlign:"right"}}>{fmtC(secTotal)}</span>
                  <button onClick={()=>removeSection(si)} style={{background:"none",border:"none",color:"rgba(255,255,255,0.4)",cursor:"pointer",fontSize:16,padding:0,lineHeight:1}}>×</button>
                </div>

                {isOpen&&(<div style={{padding:"10px 12px"}}>
                  <div className="gbf-box">
                  <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 90px 34px 28px",gap:6,marginBottom:5,background:T.surfaceB}}>
                    {["Description","Unit","Qty","Rate/Unit","Amt",""].map(h=><div key={h} style={{fontSize:8.5,color:T.t4,fontWeight:700,textTransform:"uppercase"}}>{h}</div>)}
                  </div>
                  {sec.items.map((it,ii)=>{
                    const amt=(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0);
                    return(
                      <div key={ii} style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 90px 34px 28px",gap:6,marginBottom:6,alignItems:"center",
                        background:it.isNew?"#EFF6FF":"transparent",borderRadius:it.isNew?4:0,padding:it.isNew?"2px 4px":"0"}}>
                        <div style={{position:"relative"}}>
                          <input value={it.description} onChange={e=>updateItem(si,ii,"description",e.target.value)}
                            placeholder={t("estimate.item_description")}
                            data-wo-desc={`edit-${si}-${ii}`}
                            style={{...inpStyle,paddingRight:28}}/>
                          <button onClick={()=>{setShowLibFor({si,ii});setLibSearch("");}}
                            style={{position:"absolute",right:4,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:T.blu,fontSize:14,lineHeight:1,padding:0}}>📚</button>
                        </div>
                        <input value={it.unit} onChange={e=>updateItem(si,ii,"unit",e.target.value)} placeholder={t("master_library.sqft")} style={inpStyle}/>
                        <input type="number" value={it.qty} onChange={e=>updateItem(si,ii,"qty",e.target.value)} placeholder="0" style={inpStyle}/>
                        <input type="number" value={it.rate} onChange={e=>updateItem(si,ii,"rate",e.target.value)} placeholder="0" style={inpStyle}/>
                        <div style={{fontSize:11,fontWeight:700,color:T.grn,textAlign:"right"}}>{amt>0?fmtC(amt):""}</div>
                        <button onClick={()=>removeItem(si,ii)} style={{background:"none",border:"none",color:T.red,cursor:"pointer",fontSize:15,padding:0,lineHeight:1}}>×</button>
                      </div>
                    );
                  })}
                  </div>
                  <button onClick={()=>addItem(si)}
                    style={{background:"none",border:"1px dashed "+T.b1,color:T.blu,cursor:"pointer",fontSize:11,fontWeight:600,padding:"5px 10px",borderRadius:5,width:"100%",marginTop:2}}>
                   {t("common.add_item")}
                  </button>
                </div>)}
              </div>
            );
          })}

          {/* Change Reason */}
          <div style={{marginTop:14,background:"#FFF7ED",border:"1.5px solid #FED7AA",borderRadius:8,padding:12}}>
            <div style={{fontSize:10,fontWeight:700,color:"#92400E",textTransform:"uppercase",marginBottom:6}}>{t("estimate.change_reason_required_for_approval")}</div>
            <textarea value={reason} onChange={e=>setReason(e.target.value)}
              placeholder={t("subcon.reason_for_this_change_e_g")}
              style={{width:"100%",minHeight:60,padding:"8px 10px",borderRadius:6,border:"1.5px solid #FED7AA",fontSize:12,outline:"none",fontFamily:"inherit",resize:"vertical",boxSizing:"border-box",background:"white"}}/>
          </div>
        </div>

        {/* Footer */}
        <div style={{padding:"12px 16px",borderTop:"1px solid "+T.b1,display:"flex",gap:8,flexShrink:0,background:T.surfaceB}}>
          <button onClick={onClose} style={{flex:1,padding:"9px",borderRadius:7,border:"1px solid "+T.b1,background:T.surface,fontSize:12,cursor:"pointer"}}>{t("common.cancel")}</button>
          <button onClick={submit} disabled={saving||!reason.trim()}
            style={{flex:2,padding:"9px",borderRadius:7,background:saving||!reason.trim()?T.t4:"#D97706",color:"white",border:"none",fontSize:13,fontWeight:700,cursor:saving||!reason.trim()?"not-allowed":"pointer"}}>
            {saving?t("common.submitting_2"):t("common.submit_for_approval")}
          </button>
        </div>

        {/* Library picker */}
        {showLibFor&&(
          <div style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.3)",zIndex:10,display:"flex",alignItems:"center",justifyContent:"center"}}>
            <div style={{background:T.surface,borderRadius:10,width:"min(400px,94vw)",maxHeight:"70vh",display:"flex",flexDirection:"column",boxShadow:"0 12px 40px rgba(0,0,0,0.2)"}}>
              <div style={{padding:"10px 14px",borderBottom:"1px solid "+T.b1,display:"flex",gap:8,alignItems:"center"}}>
                <input value={libSearch} onChange={e=>setLibSearch(e.target.value)} autoFocus
                  placeholder={t("subcon.search_materials")} style={{...inpStyle,flex:1}}/>
                <button onClick={()=>setShowLibFor(null)} style={{background:"none",border:"none",color:T.t3,cursor:"pointer",fontSize:18}}>×</button>
              </div>
              <div style={{flex:1,overflowY:"auto"}}>
                {filteredLib.map(item=>(
                  <div key={item.id} onClick={()=>pickLibItem(item)}
                    style={{padding:"9px 14px",borderBottom:"1px solid "+T.b1,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}
                    onMouseEnter={e=>e.currentTarget.style.background="#F0F9FF"}
                    onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                    <div>
                      <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{item.name}</div>
                      <div style={{fontSize:10,color:T.t4}}>{item.unit} · {item.category_name}</div>
                    </div>
                    {item.rate&&<div style={{fontSize:12,fontWeight:700,color:T.grn}}>₹{item.rate}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AmendmentsTab({ amendments, fmtC, onRefresh }) {
  const [actioning, setActioning] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const action = async (id, status) => {
    setActioning(id+status);
    await api.patch("/subcon/amendments/"+id+"/action", {status}).catch(()=>{});
    setActioning(null);
    onRefresh();
  };

  if(amendments.length===0) return(
    <div style={{textAlign:"center",padding:"48px 20px",color:T.t4}}>
      <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth={1.5} style={{margin:"0 auto 10px",display:"block"}}><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
      <div style={{fontSize:13,color:T.t3}}>{t("subcon.no_amendments_yet")}</div>
      <div style={{fontSize:11,color:T.t4,marginTop:4}}>{t("subcon.edit_wo_pe_click_karo_changes")}</div>
    </div>
  );

  return(
    <div>
      {amendments.map(a=>{
        const stC = a.status==="Approved"?T.grn:a.status==="Rejected"?T.red:T.amb;
        const isExp = expandedId===a.id;
        let proposed = {};
        try { proposed = typeof a.proposed_data==="string" ? JSON.parse(a.proposed_data) : a.proposed_data; } catch(e){}
        return(
          <div key={a.id} style={{border:"1px solid "+T.b1,borderRadius:8,marginBottom:8,overflow:"hidden",borderLeft:"3px solid "+stC}}>
            <div onClick={()=>setExpandedId(isExp?null:a.id)}
              style={{padding:"10px 14px",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",background:T.surfaceB}}>
              <div>
                <div style={{fontSize:12,fontWeight:700,color:T.t1}}>{t("subcon.amendment_id", { id: a.id })}</div>
                <div style={{fontSize:10.5,color:T.t3,marginTop:2}}>{a.reason}</div>
                <div style={{fontSize:10,color:T.t4,marginTop:2}}>{a.created_at ? new Date(a.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit",hour:"2-digit",minute:"2-digit"}) : "—"}</div>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <span style={{fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:4,background:stC+"22",color:stC}}>{a.status}</span>
                <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.t3} strokeWidth={2.5}
                  style={{transform:isExp?"rotate(180deg)":"rotate(0deg)",transition:"transform .2s"}}>
                  <polyline points="6 9 12 15 18 9"/>
                </svg>
              </div>
            </div>

            {isExp&&(
              <div style={{padding:"12px 14px",borderTop:"1px solid "+T.b1}}>
                {/* Proposed basic changes */}
                {proposed.proposed_form&&(
                  <div style={{marginBottom:10}}>
                    <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",marginBottom:6}}>{t("subcon.proposed_changes")}</div>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
                      {[
                        {l:t("common.subcontractor"),v:proposed.proposed_form.subcon_name},
                        {l:t("common.category"),v:proposed.proposed_form.subcon_category},
                        {l:t("common.status"),v:proposed.proposed_form.status},
                        {l:t("common.retention_2"),v:proposed.proposed_form.retention_pct+"%"},
                        {l:"TDS",v:proposed.proposed_form.tds_pct+"%"},
                        {l:t("common.start"),v:proposed.proposed_form.start_date||"—"},
                      ].map(f=>(
                        <div key={f.l} style={{background:T.surfaceB,borderRadius:5,padding:"6px 8px"}}>
                          <div style={{fontSize:9,color:T.t4,textTransform:"uppercase"}}>{f.l}</div>
                          <div style={{fontSize:11,fontWeight:600,color:T.t1}}>{f.v||"—"}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {/* Sections summary */}
                {proposed.proposed_sections&&proposed.proposed_sections.length>0&&(
                  <div style={{marginBottom:12}}>
                    <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",marginBottom:6}}>{t("subcon.sections_proposed", { proposed: proposed.proposed_sections.length })}</div>
                    {proposed.proposed_sections.map((sec,si)=>{
                      const secTotal = (sec.items||[]).reduce((s,it)=>s+(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0),0);
                      return(
                        <div key={si} style={{background:T.surfaceB,border:"1px solid "+T.b1,borderRadius:6,marginBottom:6,overflow:"hidden"}}>
                          <div style={{padding:"6px 10px",background:"#1E293B",display:"flex",justifyContent:"space-between"}}>
                            <span style={{fontSize:11,fontWeight:700,color:"white"}}>{si+1}. {sec.title}</span>
                            <span style={{fontSize:11,fontWeight:700,color:"#4ADE80"}}>{fmtC(secTotal)}</span>
                          </div>
                          {(sec.items||[]).map((it,ii)=>(
                            <div key={ii} style={{display:"grid",gridTemplateColumns:"1fr 60px 70px 80px 80px",padding:"5px 10px",gap:6,borderBottom:"1px solid "+T.b1,fontSize:11}}>
                              <span style={{color:T.t1}}>{it.description}</span>
                              <span style={{color:T.t3}}>{it.unit}</span>
                              <span style={{color:T.t2,textAlign:"right"}}>{it.qty}</span>
                              <span style={{color:T.t2,textAlign:"right"}}>{fmtC(it.rate)}</span>
                              <span style={{fontWeight:700,color:T.grn,textAlign:"right"}}>{fmtC((parseFloat(it.qty)||0)*(parseFloat(it.rate)||0))}</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* Approve/Reject — sirf jiska faisla hai. Server (5 Oct 2026):
                    requirePerm("Subcon","approve") + chain ("Subcon WO Amendment") */}
                {a.status==="Pending"&&!canApproveAction({perm:["Subcon","approve"],workflow:"Subcon WO Amendment"})&&(
                  <div style={{fontSize:11,color:T.t4}}>
                    ⏳ {t("projects.waiting_on")} {approverRolesFor("Subcon WO Amendment")||t("common.approver")}
                  </div>
                )}
                {a.status==="Pending"&&canApproveAction({perm:["Subcon","approve"],workflow:"Subcon WO Amendment"})&&(
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={()=>action(a.id,"Rejected")} disabled={!!actioning}
                      style={{flex:1,padding:"7px",borderRadius:6,border:"1px solid "+T.red,background:"white",color:T.red,fontSize:12,fontWeight:700,cursor:"pointer"}}>
                     {t("common.reject")}
                    </button>
                    <button onClick={()=>action(a.id,"Approved")} disabled={!!actioning}
                      style={{flex:2,padding:"7px",borderRadius:6,background:actioning?T.t4:T.grn,color:"white",border:"none",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                      {actioning===a.id+"Approved"?t("subcon.applying"):t("common.approve_apply")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function WoItemsTable({ woId, fmtC }) {
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState({});
  useEffect(()=>{
    setLoading(true);
    api.get("/subcon/work-orders/"+woId).then(r=>{
      if(r.success) setSections(r.data.sections||[]);
      setLoading(false);
    }).catch(()=>setLoading(false));
  },[woId]);

  const toggleSec = (id) => setCollapsed(p=>({...p,[id]:!p[id]}));

  if(loading) return <div style={{textAlign:"center",padding:"60px 0",color:T.t4}}><div style={{width:28,height:28,border:"3px solid #E2E8F0",borderTopColor:"#3B82F6",borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 12px"}}></div>{t("common.loading")}</div>;
  if(sections.length===0) return <div style={{textAlign:"center",padding:"24px",color:T.t4,fontSize:12}}>{t("subcon.no_boq_items")}</div>;

  const grandTotal = sections.reduce((st,sec)=>st+(sec.items||[]).reduce((s,it)=>s+parseFloat(it.amount||0),0),0);

  return(
    <div>
      {sections.map((sec,si)=>{
        const secTotal = (sec.items||[]).reduce((s,it)=>s+parseFloat(it.amount||0),0);
        const isOpen = !collapsed[sec.id];
        return(
          <div key={sec.id} style={{marginBottom:8,border:"1px solid "+T.b1,borderRadius:8,overflow:"hidden"}}>
            {/* Section header — clickable to collapse */}
            <div onClick={()=>toggleSec(sec.id)}
              style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 12px",background:"#1E293B",cursor:"pointer",userSelect:"none"}}>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                {/* Chevron */}
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={2.5}
                  style={{transition:"transform .2s",transform:isOpen?"rotate(90deg)":"rotate(0deg)"}}>
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
                <span style={{fontSize:12.5,fontWeight:700,color:"white"}}>{si+1}. {sec.title}</span>
                <span style={{fontSize:9.5,color:"rgba(255,255,255,0.4)",fontWeight:400}}>{(sec.items||[]).length} items</span>
              </div>
              <span style={{fontSize:12,fontWeight:700,color:"#4ADE80"}}>{fmtC(secTotal)}</span>
            </div>
            {/* Items — hidden when collapsed */}
            {isOpen&&(<div className="gbf-box">
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 90px 90px",background:"#374151",padding:"5px 12px",gap:8}}>
                {["Description","Unit","Qty","Rate","Amount"].map((h,i)=>(
                  <div key={h} style={{fontSize:8.5,fontWeight:700,color:"rgba(255,255,255,.4)",textTransform:"uppercase",textAlign:i>1?"right":"left"}}>{h}</div>
                ))}
              </div>
              {(sec.items||[]).map((it,i)=>(
                <div key={it.id} style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 90px 90px",padding:"7px 12px",gap:8,borderBottom:"1px solid "+T.b1,background:i%2===0?T.surface:"#F8FAFC"}}>
                  <div style={{fontSize:12,color:T.t1}}>{it.description}</div>
                  <div style={{fontSize:11,color:T.t3}}>{it.unit}</div>
                  <div style={{fontSize:12,color:T.t2,textAlign:"right"}}>{it.qty}</div>
                  <div style={{fontSize:12,color:T.t2,textAlign:"right"}}>{fmtC(it.rate)}</div>
                  <div style={{fontSize:12,fontWeight:700,color:T.grn,textAlign:"right"}}>{fmtC(it.amount)}</div>
                </div>
              ))}
            </div>)}
          </div>
        );
      })}
      <div style={{textAlign:"right",fontSize:13,fontWeight:800,color:T.grn,padding:"6px 0"}}>{t("subcon.grand_total_fmtc", { fmtC: fmtC(grandTotal) })}</div>
    </div>
  );
}

// Small helper — async-fetches a WO's items and renders them as <option> nodes.
// Used by the Set Milestones modal's WO Item dropdown.
function WoItemOptions({ woId, fmtC }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    api.get("/subcon/work-orders/"+woId).then(r => {
      if (r.success) {
        const all = [];
        (r.data.sections||[]).forEach(s => (s.items||[]).forEach(it => all.push(it)));
        (r.data.unsectioned||[]).forEach(it => all.push(it));
        setItems(all);
      }
    }).catch(()=>{});
  }, [woId]);
  return items.map(it => (
    <option key={it.id} value={it.id}>{t("subcon.description_fmtc_it_qty_qty", { description: it.description, fmtC: fmtC(it.rate), it: it.unit||"-", qty: it.qty })}</option>
  ));
}

function NewRaBillModal({ wo, milestones, fmtC, inpStyle, lblStyle, saving, onClose, onSave }) {
  const woId   = wo?.id;
  const method = wo?.billing_method || "manual";
  // The WO's own SD / TDS % — same as the server uses. (`|| 5` showed 5% on a
  // WO with 0% SD, so the preview never matched the saved bill.)
  const retPct = parseFloat(wo?.retention_pct) || 0;
  const tdsPct = parseFloat(wo?.tds_pct) || 0;

  // ── Form state ─────────────────────────────────────────────────────────
  const [billDate,      setBillDate]      = useState(localYMD());
  const [remark,        setRemark]        = useState("");
  const [overBillMode,  setOverBillMode]  = useState(false);
  const [overBillReason,setOverBillReason]= useState("");
  const [pickedItems,   setPickedItems]   = useState({}); // {[ms_id or item_id]: {checked, cumulative_qty}}
  const [mat,           setMat]           = useState({ body:null, amount:0, invalid:false });   // Phase B

  // ── Data state ─────────────────────────────────────────────────────────
  const [billingLedger, setBillingLedger] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(true);
  const [stageQty,      setStageQty]      = useState({});  // manual (line-wise) — { [wo_item_id]: is bill qty }
  const [bcRows,        setBcRows]        = useState([]);  // pehle ki galti ki katauti (pending) — server bill banate hi lagata hai
  useEffect(() => {
    if (!woId) return;
    api.get("/subcon/work-orders/" + woId + "/backcharges").then(r => { if (r?.success) setBcRows(r.data?.pending || []); }).catch(() => {});
  }, [woId]);

  useEffect(() => {
    if (!woId) return;
    if (method === "milestone_rate" || method === "milestone_percent" || method === "manual") {
      // Load billing ledger for ledger-aware UI. Manual (line-wise) bhi ab ledger
      // se — Floor × Stage grid (StageBilling): pehle bill ho chuka, task %, "Poora".
      setLedgerLoading(true);
      api.get("/subcon/wo/" + woId + "/billing-ledger")
        .then(r => { if (r?.success) setBillingLedger(r.data); })
        .catch(() => {})
        .finally(() => setLedgerLoading(false));
    }
  }, [woId, method]);

  // ── Live gross calculation ─────────────────────────────────────────────
  let gross = 0;
  if (method === "manual") {
    for (const it of (billingLedger?.mode === "manual" ? billingLedger.items : [])) {
      gross += Math.max(0, parseFloat(stageQty[it.item_id]) || 0) * (Number(it.rate) || 0);
    }
  } else if (method === "milestone_rate" && billingLedger?.mode === "milestone_rate") {
    for (const it of (billingLedger.items || [])) {
      for (const m of (it.milestones || [])) {
        const p = pickedItems[m.milestone_id];
        if (!p?.checked) continue;
        const thisQty = Math.max(0, parseFloat(p.this_qty || 0));
        gross += thisQty * (Number(m.rate) || 0);
      }
    }
  } else if (method === "milestone_percent" && billingLedger?.mode === "milestone_percent") {
    for (const s of (billingLedger.stages || [])) {
      if (pickedItems[s.milestone_id]?.checked) gross += Number(s.planned_amount) || 0;
    }
  }
  const grossR  = Math.round(gross * 100) / 100;
  const retAmt  = Math.round(grossR * retPct) / 100;
  const tdsAmt  = Math.round(grossR * tdsPct) / 100;
  // Material katauti (Phase B) — SD / TDS Gross par; Net = Gross − SD − TDS − Material.
  const netPay  = Math.round((grossR - retAmt - tdsAmt - (mat.amount || 0)) * 100) / 100;
  const matBody = mat.body || {};
  // Katauti preview — server jaisa: har row poori fit ho tabhi (Gross − SD − TDS − Material ki jagah me)
  let kat = 0;
  for (const b of bcRows) {
    const a = Number(b.amount) || 0;
    if (a <= (grossR - retAmt - tdsAmt - (mat.amount || 0)) - kat + 0.005) kat = Math.round((kat + a) * 100) / 100;
  }
  const netShown = Math.round((netPay - kat) * 100) / 100;

  // ── Submit ────────────────────────────────────────────────────────────
  const handleSubmit = () => {
    if (mat.invalid) { alert(t("subcon.mat_reason_needed")); return; }
    if (overBillMode && !overBillReason.trim()) {
      alert(t("subcon.over_billing_mode_is_on_please"));
      return;
    }
    if (method === "manual") {
      // Line-wise WO (Stage billing grid): cumulative = aaj tak bill hua (pehle
      // bill ho chuka samet, ledger se) + is bill. Khaali = is bill me nahi.
      const led = billingLedger?.mode === "manual" ? (billingLedger.items || []) : [];
      const r3 = (n) => Math.round((parseFloat(n)||0) * 1000) / 1000;
      const picked = led.filter(it => (parseFloat(stageQty[it.item_id]) || 0) > 0);
      if (!picked.length) { alert(t("stage_billing.nothing_entered")); return; }
      const over = picked.some(it => (parseFloat(stageQty[it.item_id]) || 0) > (Number(it.remaining_qty) || 0) + 0.0005);
      if (over && !overBillMode) {
        alert(t("subcon.some_quantities_exceed_wo_remaining_turn"));
        return;
      }
      const items = picked.map(it => ({
        wo_item_id: it.item_id,
        cumulative_qty: r3((Number(it.billed_qty) || 0) + (parseFloat(stageQty[it.item_id]) || 0)),
        rate: Number(it.rate),
      }));
      // Earlier this always sent over_bill_mode 0 — the toggle on screen did nothing.
      onSave({ bill_date: billDate, remark, items, ...matBody,
               over_bill_mode: overBillMode ? 1 : 0, over_bill_reason: overBillMode ? overBillReason.trim() : "" });
      return;
    }
    if (method === "milestone_percent") {
      const items = [];
      for (const s of (billingLedger?.stages || [])) {
        if (pickedItems[s.milestone_id]?.checked) items.push({ milestone_id: s.milestone_id });
      }
      onSave({ bill_date: billDate, remark, items, ...matBody, over_bill_mode: 0, over_bill_reason: "" });
      return;
    }

    // ── milestone_rate: auto-split into normal + over-bill (mirrors Estimate exactly) ──
    // For each picked milestone, compute normal vs over portions.
    // CASE B: only normal → single call
    // CASE C: only over   → single over-bill call (over_bill_mode=1)
    // CASE D: both        → 2 calls; second linked to first
    const normalItems = [];
    const overItems   = [];
    for (const it of (billingLedger?.items || [])) {
      for (const m of (it.milestones || [])) {
        const p = pickedItems[m.milestone_id];
        if (!p?.checked) continue;
        const prevBilledMs = Number(m.billed_qty) || 0;
        const remainingQty = Number(m.remaining_qty) || 0;
        const thisQty      = Math.max(0, parseFloat(p.this_qty || 0));
        const normalQ      = Math.min(thisQty, Math.max(0, remainingQty));
        const overQ        = Math.max(0, thisQty - Math.max(0, remainingQty));
        if (normalQ > 0) normalItems.push({ milestone_id: m.milestone_id, cumulative_qty: prevBilledMs + normalQ });
        if (overQ   > 0) overItems.push({   milestone_id: m.milestone_id, cumulative_qty: prevBilledMs + normalQ + overQ });
      }
    }

    if (normalItems.length === 0 && overItems.length === 0) {
      alert(t("subcon.nothing_to_bill_enter_qty_for"));
      return;
    }

    onSave({
      bill_date: billDate, remark,
      normalItems, overItems,
      over_bill_mode: overBillMode ? 1 : 0,
      over_bill_reason: overBillReason.trim(),
      material: matBody,
      _isSplit: true,
    });
  };

  const inpS = { ...inpStyle };
  const lblS = { ...lblStyle };

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{background:T.surface,borderRadius:12,width:"min(760px,96vw)",maxHeight:"92vh",display:"flex",flexDirection:"column",boxShadow:"0 24px 64px rgba(0,0,0,0.3)"}}>

        {/* ── Header ── */}
        <div style={{padding:"14px 18px",borderBottom:"1px solid "+T.b1,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
          <div style={{fontSize:15,fontWeight:700,color:T.t1}}>{t("subcon.new_ra_bill_from_milestones")}</div>
          <button onClick={onClose} style={{background:"none",border:"none",fontSize:18,color:T.t3,cursor:"pointer"}}>×</button>
        </div>

        <div style={{flex:1,overflowY:"auto",padding:"16px 18px"}}>

          {/* ── Date + Remark ── */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 2fr",gap:12,marginBottom:14}}>
            <div>
              <label style={lblS}>{t("subcon.bill_date")}</label>
              <input type="date" value={billDate} onChange={e=>setBillDate(e.target.value)} style={inpS}/>
            </div>
            <div>
              <label style={lblS}>{t("common.remark")}</label>
              <input value={remark} onChange={e=>setRemark(e.target.value)} style={inpS} placeholder={t("subcon.e_g_bill_for_plinth_work")}/>
            </div>
          </div>

          {/* ── Over-Billing Mode toggle (mirrors Estimate exactly) ── */}
          {(method === "milestone_rate" || method === "manual") && (
            <div style={{marginBottom:14,padding:"10px 12px",borderRadius:7,
              background: overBillMode ? "#FEF2F2" : T.surfaceB,
              border:"1px solid "+(overBillMode?"#FCA5A5":T.b1)}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:12.5,fontWeight:700,color:overBillMode?"#991B1B":T.t1}}>
                    {overBillMode ? t("estimate.over_billing_mode_enabled") : t("estimate.normal_billing_mode")}
                  </div>
                  <div style={{fontSize:10.5,color:overBillMode?"#991B1B":T.t3,marginTop:2,lineHeight:1.45}}>
                    {overBillMode
                      ? t("subcon.fully_billed_milestones_selectable_qty_can")
                      : t("subcon.wo_capped_click_toggle_if_extra")}
                  </div>
                </div>
                <button onClick={()=>{ setOverBillMode(p=>!p); if(overBillMode) setOverBillReason(""); }}
                  style={{padding:"6px 12px",borderRadius:6,fontSize:11,fontWeight:700,cursor:"pointer",border:"none",
                    background:overBillMode?"#DC2626":T.bluL,color:overBillMode?"white":T.blu}}>
                  {overBillMode ? t("estimate.turn_off") : t("estimate.over_billing")}
                </button>
              </div>
              {overBillMode && (
                <div style={{marginTop:10}}>
                  <label style={{...lblS,color:"#991B1B",fontWeight:700}}>
                   {t("common.reason")} <span style={{color:"#DC2626"}}>*</span> <span style={{fontWeight:400,fontSize:10}}>{t("subcon.compulsory_shown_on_bill_audit_trail")}</span>
                  </label>
                  <textarea value={overBillReason} onChange={e=>setOverBillReason(e.target.value)}
                    placeholder={t("subcon.e_g_extra_work_due_to")}
                    rows={2}
                    style={{...inpS,minHeight:50,resize:"vertical",fontFamily:"inherit",borderColor:overBillReason.trim()?T.b1:"#FCA5A5"}}/>
                  <div style={{display:"flex",gap:5,flexWrap:"wrap",marginTop:6}}>
                    {["Extra work due to design change","Site condition change","Client requested addition","Material wastage compensation"].map(t=>(
                      <button key={t} onClick={()=>setOverBillReason(p=>p?p:t)}
                        style={{padding:"3px 8px",fontSize:9.5,fontWeight:600,background:"white",color:"#991B1B",border:"1px solid #FCA5A5",borderRadius:4,cursor:"pointer"}}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {ledgerLoading && <div style={{padding:"30px",textAlign:"center",color:T.t4,fontSize:12}}>{t("estimate.loading_billing_ledger")}</div>}

          {/* ── MILESTONE RATE — ledger-aware per-item + per-milestone ── */}
          {!ledgerLoading && method === "milestone_rate" && billingLedger?.mode === "milestone_rate" && (() => {
            const overbillOK = overBillMode;
            const allLedgerItems = billingLedger.items || [];
            if (!allLedgerItems.length) return (
              <div style={{padding:"30px",textAlign:"center",color:T.t4,fontSize:12,background:T.surfaceB,borderRadius:7}}>
               {t("subcon.no_milestones_set_yet_close_and")} <b>{t("subcon.set_schedule_item_wise")}</b>.
              </div>
            );

            // Match ledger items back to WO sections for grouping
            const ledgerById = {};
            for (const it of allLedgerItems) ledgerById[it.item_id] = it;

            // Build section groups from milestones prop (has sections) or flat
            const wsSections = wo?.sections || [];
            const wsUnsec    = wo?.unsectioned || [];

            const renderItemBlock = (ledgerItem) => {
              if (!ledgerItem) return null;
              const milestoneRows = ledgerItem.milestones || [];
              const pctBilled = ledgerItem.total_planned > 0
                ? Math.min(100, (ledgerItem.total_billed / ledgerItem.total_planned) * 100) : 0;
              return (
                <div key={ledgerItem.item_id} style={{marginBottom:12,border:"1px solid "+T.b1,borderRadius:7,background:"white",overflow:"hidden"}}>
                  {/* Item header */}
                  <div style={{padding:"8px 12px",background:T.surfaceB,borderBottom:"1px solid "+T.b1}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                      <span style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{ledgerItem.description}</span>
                      <span style={{fontSize:10.5,color:T.t3}}><Rich k="subcon.planned_total_planned_unit_billed_total" params={{ total_planned: ledgerItem.total_planned, unit: ledgerItem.unit, total_billed: ledgerItem.total_billed, total_remaining: ledgerItem.total_remaining }} /></span>
                    </div>
                    <div style={{height:4,background:T.b1,borderRadius:2,overflow:"hidden"}}>
                      <div style={{width:pctBilled+"%",height:"100%",background:pctBilled>=100?T.t4:T.blu,transition:"width .2s"}}/>
                    </div>
                  </div>
                  {/* Milestone rows */}
                  {milestoneRows.map(m => {
                    const isFully        = m.status === "fully_billed";
                    const isDisabled     = isFully && !overbillOK;
                    const p              = pickedItems[m.milestone_id];
                    const checked        = !!p?.checked;
                    const enteredQty     = parseFloat(p?.this_qty || 0);
                    const remainingQty   = Number(m.remaining_qty) || 0;
                    const incRate        = Number(m.rate) || 0;
                    const lineAmt        = enteredQty * incRate;
                    const exceedsRemaining = enteredQty > remainingQty;
                    const normalPortion  = Math.min(enteredQty, Math.max(0, remainingQty));
                    const overPortion    = Math.max(0, enteredQty - Math.max(0, remainingQty));
                    const isSplit        = exceedsRemaining && remainingQty > 0 && overPortion > 0;
                    const isFullOver     = isFully && enteredQty > 0;
                    const showOverWarn   = exceedsRemaining && !overBillMode;

                    return (
                      <div key={m.milestone_id} style={{borderTop:"1px dashed "+T.b1,opacity:isDisabled?0.55:1}}>
                        <div style={{display:"grid",gridTemplateColumns:"24px 1fr 80px 130px 110px",gap:6,alignItems:"center",padding:"7px 12px"}}>
                          <input type="checkbox" checked={checked} disabled={isDisabled}
                            onChange={e => {
                              const defaultQty = remainingQty > 0 ? String(remainingQty) : "";
                              setPickedItems(prev => ({
                                ...prev,
                                [m.milestone_id]: e.target.checked
                                  ? { checked: true, this_qty: defaultQty }
                                  : { checked: false, this_qty: "" },
                              }));
                            }}/>
                          <div style={{minWidth:0}}>
                            <div style={{fontSize:12,fontWeight:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.name}</div>
                            <div style={{fontSize:10,color:T.t4,marginTop:1,display:"flex",gap:6,flexWrap:"wrap"}}>
                              {isFully
                                ? <span style={{padding:"1px 6px",background:overbillOK?"#FEE2E2":T.surfaceB,color:overbillOK?"#991B1B":T.t3,borderRadius:3,fontWeight:600}}>
                                    {overbillOK?t("estimate.fully_billed_over_bill_enabled"):t("subcon.fully_billed")}
                                  </span>
                                : m.status === "partial"
                                  ? <span>{t("subcon.billed_qty_planned_qty_billed_remaining", { billed_qty: m.billed_qty, planned_qty: m.planned_qty, remaining_qty: m.remaining_qty })}</span>
                                  : <span>{m.planned_qty} {ledgerItem.unit}</span>}
                              {m.linked_task && (
                                <span style={{padding:"1px 6px",background:T.bluL,color:T.blu,borderRadius:3,fontWeight:600}}>{t("subcon.task_progress", { progress: m.linked_task.progress })}</span>
                              )}
                            </div>
                          </div>
                          <span style={{fontSize:11,color:T.t3,textAlign:"right",paddingRight:6,fontVariantNumeric:"tabular-nums"}}>{fmtC(incRate)}/unit</span>
                          <div>
                            <input type="number" disabled={!checked||isDisabled}
                              placeholder={String(remainingQty)}
                              value={p?.this_qty || ""}
                              onChange={e => {
                                const v = e.target.value;
                                setPickedItems(prev => ({...prev,[m.milestone_id]:{...prev[m.milestone_id],this_qty:v}}));
                              }}
                              style={{...inpS,padding:"5px 8px",fontSize:11.5,
                                borderColor: exceedsRemaining ? "#DC2626" : T.b1,
                                borderWidth: exceedsRemaining ? 2 : 1,
                                background: exceedsRemaining ? "#FEF2F2" : "white",
                                color: exceedsRemaining ? "#991B1B" : T.t1,
                                fontWeight: exceedsRemaining ? 700 : 400}}/>
                          </div>
                          <span style={{fontSize:12,fontWeight:700,textAlign:"right",fontVariantNumeric:"tabular-nums",
                            color:checked&&enteredQty>0?(exceedsRemaining?"#991B1B":T.grn):T.t4}}>
                            {checked && enteredQty > 0 ? fmtC(lineAmt) : "—"}
                            {isSplit && (
                              <div style={{fontSize:8.5,color:"#991B1B",fontWeight:700,marginTop:1,lineHeight:1.3}}>{t("subcon.split_normalportion_boq_overportion_over", { normalPortion, overPortion })}</div>
                            )}
                            {isFullOver && !isSplit && (
                              <div style={{fontSize:8.5,color:"#991B1B",fontWeight:700,marginTop:1}}>{t("subcon.all_over_bill_overportion_qty", { overPortion })}</div>
                            )}
                          </span>
                        </div>
                        {/* Over-bill inline warning — exact same as Estimate */}
                        {showOverWarn && (
                          <div style={{margin:"4px 0 6px 26px",padding:"7px 10px",background:"#FEF2F2",border:"1px solid #FCA5A5",borderRadius:6,display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                            <span style={{fontSize:14}}>⚠️</span>
                            <div style={{flex:1,minWidth:180}}>
                              <div style={{fontSize:11.5,fontWeight:700,color:"#991B1B"}}>{t("subcon.over_billing_detected_enteredqty_unit_entered", { enteredQty, unit: ledgerItem.unit, remainingQty })}</div>
                              <div style={{fontSize:10.5,color:"#7F1D1D",marginTop:2}}>{t("subcon.either_reduce_qty_to_remainingqty_or", { remainingQty })}</div>
                            </div>
                            <button onClick={()=>setOverBillMode(true)}
                              style={{padding:"5px 10px",borderRadius:5,background:"#DC2626",color:"white",border:"none",fontSize:10.5,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap"}}>
                             {t("estimate.turn_on_over_billing")}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            };

            // Section-grouped output
            const sectionsWithItems = wsSections
              .map(sec => ({ ...sec, _ledgerItems: (sec.items||[]).map(it=>ledgerById[it.id]).filter(Boolean) }))
              .filter(sec => sec._ledgerItems.length > 0);
            const unsecItems = wsUnsec.map(it=>ledgerById[it.id]).filter(Boolean);

            if (!sectionsWithItems.length && !unsecItems.length) {
              // Fallback: flat list from ledger
              return allLedgerItems.map(renderItemBlock);
            }

            return (<>
              <div style={{fontSize:11,color:T.t3,marginBottom:10,display:"flex",justifyContent:"space-between"}}>
                <span>{t("subcon.tick_milestones_to_bill_qty_this")}</span>
                {overbillOK && <span style={{padding:"2px 7px",fontSize:9.5,fontWeight:700,background:"#FEE2E2",color:"#991B1B",borderRadius:3}}>{t("estimate.over_bill_enabled")}</span>}
              </div>
              {sectionsWithItems.map(sec => (
                <div key={sec.id||sec.title} style={{marginBottom:14}}>
                  <div style={{padding:"7px 12px",background:"#1E3A5F",borderRadius:"6px 6px 0 0",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span style={{fontSize:11.5,fontWeight:700,color:"white",textTransform:"uppercase",letterSpacing:".4px"}}>{sec.title}</span>
                    <span style={{fontSize:11,color:"#93C5FD"}}>{sec._ledgerItems.length} item{sec._ledgerItems.length!==1?"s":""}</span>
                  </div>
                  <div style={{border:"1px solid #BFDBFE",borderTop:"none",borderRadius:"0 0 6px 6px",overflow:"hidden",padding:"8px 8px 2px"}}>
                    {sec._ledgerItems.map(renderItemBlock)}
                  </div>
                </div>
              ))}
              {unsecItems.length > 0 && (
                <div style={{marginBottom:14}}>
                  <div style={{padding:"7px 12px",background:T.slt,borderRadius:"6px 6px 0 0"}}>
                    <span style={{fontSize:11.5,fontWeight:700,color:"white"}}>{t("subcon.other_items")}</span>
                  </div>
                  <div style={{border:"1px solid "+T.b1,borderTop:"none",borderRadius:"0 0 6px 6px",padding:"8px 8px 2px"}}>
                    {unsecItems.map(renderItemBlock)}
                  </div>
                </div>
              )}
            </>);
          })()}

          {/* ── MILESTONE PERCENT ── */}
          {!ledgerLoading && method === "milestone_percent" && billingLedger?.mode === "milestone_percent" && (() => {
            const stages = billingLedger.stages || [];
            if (!stages.length) return (
              <div style={{padding:"30px",textAlign:"center",color:T.t4,fontSize:12,background:T.surfaceB,borderRadius:7}}>
               {t("subcon.no_stages_set_close_and_use")} <b>{t("subcon.set_schedule_of_wo_value")}</b>.
              </div>
            );
            return (<>
              <div style={{fontSize:11,color:T.t3,marginBottom:8}}>{t("subcon.tick_stages_to_bill_each_stage")}</div>
              {stages.map(s => {
                const isFully = s.status === "fully_billed";
                const checked = !!pickedItems[s.milestone_id]?.checked;
                return (
                  <div key={s.milestone_id} style={{display:"grid",gridTemplateColumns:"24px 1fr 70px 130px 100px",gap:6,alignItems:"center",padding:"8px 10px",borderBottom:"1px solid "+T.b1,opacity:isFully?0.55:1}}>
                    <input type="checkbox" checked={checked} disabled={isFully}
                      onChange={e => setPickedItems(p => ({...p,[s.milestone_id]:{checked:e.target.checked}}))}/>
                    <div>
                      <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{s.name}</div>
                      <div style={{fontSize:10,color:T.t4,marginTop:1}}>
                        {isFully
                          ? <span style={{padding:"1px 6px",background:T.surfaceB,color:T.t3,borderRadius:3,fontWeight:600}}>{t("subcon.already_billed")}</span>
                          : s.status==="partial"
                            ? <span>{t("subcon.fmtc_billed_fmtc2_left", { fmtC: fmtC(s.billed_amount), fmtC2: fmtC(s.remaining_amount) })}</span>
                            : <span>{fmtC(s.planned_amount)} planned</span>}
                      </div>
                    </div>
                    <span style={{fontSize:11.5,color:T.t3,textAlign:"right",paddingRight:8}}>{s.pct}%</span>
                    <span style={{fontSize:13,fontWeight:700,color:T.grn,textAlign:"right",fontVariantNumeric:"tabular-nums"}}>{fmtC(s.planned_amount)}</span>
                    <span style={{fontSize:11,color:T.t4,textAlign:"right"}}>{checked && <span style={{color:T.grn,fontWeight:700}}>{t("subcon.selected")}</span>}</span>
                  </div>
                );
              })}
            </>);
          })()}

          {/* ── MANUAL (line-wise) billing — Floor × Stage grid (StageBilling, 30 Oct 2026) ── */}
          {!ledgerLoading && method === "manual" && billingLedger?.mode === "manual" && (
            <StageBillGrid items={billingLedger.items} value={stageQty} onChange={setStageQty} overBillMode={overBillMode} />
          )}

          {/* ── Material katauti (Phase B) ── */}
          <MaterialKatauti wo={wo} room={grossR - retAmt - tdsAmt} fmtC={fmtC} inpStyle={inpS} onChange={setMat}/>

          {/* ── Bill Summary ── */}
          {grossR > 0 && (
            <div style={{marginTop:14,background:"#0F172A",borderRadius:8,padding:14,flexShrink:0}}>
              <div style={{fontSize:11,fontWeight:700,color:"rgba(255,255,255,0.5)",textTransform:"uppercase",marginBottom:10}}>{t("subcon.bill_summary")}</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat("+(4+(hasMat(mat.amount)?1:0)+(kat>0?1:0))+",1fr)",gap:10}}>
                {[
                  {l:t("subcon.gross_amount"),              v:fmtC(grossR), c:"#E2E8F0"},
                  {l:t("subcon.retention_retpct", { retPct }),    v:fmtC(retAmt), c:"#FCD34D"},
                  {l:t("subcon.tds_tdspct", { tdsPct }),          v:fmtC(tdsAmt), c:"#F87171"},
                  ...(hasMat(mat.amount)?[{...matTile(mat.amount,fmtC), c: mat.amount<0?"#4ADE80":"#FDBA74"}]:[]),
                  ...(kat>0?[{l:t("stage_billing.katauti_tile"), v:"− "+fmtC(kat), c:"#FDBA74"}]:[]),
                  {l:t("subcon.net_payable"),               v:fmtC(netShown), c:"#4ADE80"},
                ].map(s=>(
                  <div key={s.l} style={{textAlign:"center",background:"rgba(255,255,255,0.05)",borderRadius:6,padding:"8px"}}>
                    <div style={{fontSize:9,color:"rgba(255,255,255,0.4)",textTransform:"uppercase",marginBottom:3}}>{s.l}</div>
                    <div style={{fontSize:14,fontWeight:800,color:s.c,fontVariantNumeric:"tabular-nums"}}>{s.v}</div>
                  </div>
                ))}
              </div>
              {overBillMode && (
                <div style={{marginTop:8,padding:"6px 10px",background:"rgba(220,38,38,0.15)",borderRadius:5,fontSize:10.5,color:"#FCA5A5",fontWeight:600}}>
                 {t("subcon.over_bill_mode_active_will_be")}
                </div>
              )}
              {kat>0 && (
                <div style={{marginTop:8,padding:"6px 10px",background:"rgba(251,146,60,0.15)",borderRadius:5,fontSize:10.5,color:"#FDBA74",fontWeight:600}}>
                 {t("stage_billing.katauti_note", { reasons: bcRows.map(b=>b.reason).join(" · ") })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div style={{padding:"12px 18px",borderTop:"1px solid "+T.b1,display:"flex",gap:8,flexShrink:0}}>
          <button onClick={onClose} style={{flex:1,padding:"9px",borderRadius:7,border:"1px solid "+T.b1,background:T.surface,fontSize:12,cursor:"pointer"}}>{t("common.cancel")}</button>
          <button onClick={handleSubmit} disabled={saving||grossR===0}
            style={{flex:2,padding:"9px",borderRadius:7,
              background:saving||grossR===0?T.t4:overBillMode?"#DC2626":T.blu,
              color:"white",border:"none",fontSize:13,fontWeight:700,
              cursor:saving||grossR===0?"not-allowed":"pointer"}}>
            {saving ? t("common.submitting") : grossR > 0 ? (overBillMode?"⚠ Submit Over-Bill — ":"Submit RA Bill — ")+fmtC(grossR) : t("subcon.select_milestones_to_proceed")}
          </button>
        </div>
      </div>
    </div>
  );
}

// Payments tab — READ ONLY. Subcon payments are made in Finance → Party
// Payment (from a bank account) and settle against approved RA bills; this
// tab shows what got settled on this WO, and releases held SD / TDS (a
// release becomes a payable in the party ledger, paid from Finance too).
function PaymentsTab({ woId, fmtC, summary, inpStyle, lblStyle, onChanged }) {
  const [data, setData]         = useState(null);   // { settlements, legacy }
  const [releases, setReleases] = useState([]);
  const [relForm, setRelForm]   = useState(null);   // { release_type, amount, release_date, remark }
  const [busy, setBusy]         = useState(false);

  const load = () => {
    api.get("/subcon/wo/"+woId+"/settlements").then(r=>{ if(r?.success) setData(r.data); }).catch(()=>{});
    api.get("/subcon/retention-releases?wo_id="+woId).then(r=>{ if(r?.success) setReleases(r.data||[]); }).catch(()=>{});
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(()=>{ load(); },[woId]);

  const fmtD = (d) => d ? new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}) : "—";
  const settlements = data?.settlements || [];
  const legacy      = data?.legacy || [];
  const sdHeld  = Number(summary?.sd_held ?? summary?.retention_held ?? 0);
  const tdsHeld = Number(summary?.tds_held ?? 0);

  const openRelease = (type) => setRelForm({
    release_type: type, amount: String(Math.round((type==="tds"?tdsHeld:sdHeld)*100)/100),
    release_date: localYMD(), remark: "",
  });
  const doRelease = async () => {
    const amt = parseFloat(relForm.amount);
    if (!(amt > 0)) return alert(t("subcon.release_amount_required_ui"));
    const kind = relForm.release_type === "tds" ? "TDS" : "SD";
    if (!await window.confirmAsync(t("subcon.release_confirm", { kind, amount: fmtC(amt) }))) return;
    setBusy(true);
    const r = await api.post("/subcon/retention-release", { wo_id: woId, ...relForm, amount: amt })
      .catch(e => ({ success:false, message:e?.message }));
    setBusy(false);
    if (!r?.success) return alert(r?.message || t("subcon.action_failed"));
    setRelForm(null);
    load();
    onChanged && onChanged();
  };

  const row = { background:T.surface,border:"1px solid "+T.b1,borderRadius:8,padding:"9px 14px",marginBottom:7,display:"flex",justifyContent:"space-between",alignItems:"center",gap:10 };
  const head = { fontSize:11,fontWeight:700,color:T.t2,textTransform:"uppercase",letterSpacing:".4px",margin:"16px 0 8px" };

  return(
    <div>
      {/* Where payments happen now */}
      <div style={{padding:"10px 12px",borderRadius:8,background:T.bluL,border:"1px solid "+T.bluM,marginBottom:12}}>
        <div style={{fontSize:12.5,fontWeight:700,color:T.blu}}>{t("subcon.pay_via_finance_title")}</div>
        <div style={{fontSize:11.5,color:T.t2,marginTop:3,lineHeight:1.5}}>{t("subcon.pay_via_finance_body")}</div>
      </div>

      {/* Settled against this WO's RA bills / releases */}
      <div style={{...head,marginTop:4}}>{t("subcon.settled_payments")}</div>
      {!data && <div style={{padding:"16px",textAlign:"center",color:T.t4,fontSize:12}}>{t("common.loading")}</div>}
      {data && settlements.length===0 && <div style={{padding:"16px",textAlign:"center",color:T.t4,fontSize:12,background:T.surfaceB,borderRadius:8}}>{t("subcon.no_settlements")}</div>}
      {settlements.map(s=>(
        <div key={"s"+s.id} style={{...row,borderLeft:"3px solid "+T.grn}}>
          <div>
            <div style={{fontSize:13,fontWeight:700,color:T.grn}}>{fmtC(s.amount)}</div>
            <div style={{fontSize:10.5,color:T.t4,marginTop:2}}>
              {fmtD(s.payment_date)}{s.mop?" · "+s.mop:""}{s.account_name?" · "+s.account_name:""}{Number(s.via_staff)?" · "+t("subcon.via_staff"):""}
            </div>
          </div>
          <div style={{textAlign:"right"}}>
            {s.against_ref&&<div style={{fontSize:11,color:T.t2,fontWeight:600}}>{t("subcon.against_ref",{ref:s.against_ref})}</div>}
            {s.reference_no&&<div style={{fontSize:10.5,color:T.blu,fontFamily:"monospace"}}>{s.reference_no}</div>}
          </div>
        </div>
      ))}

      {/* Older payments recorded in this tab before payments moved to Finance */}
      {legacy.length>0 && (<>
        <div style={head}>{t("subcon.legacy_payments")}</div>
        {legacy.map(p=>(
          <div key={"l"+p.id} style={{...row,borderLeft:"3px solid "+T.t4}}>
            <div>
              <div style={{fontSize:13,fontWeight:700,color:T.t2}}>{fmtC(p.amount)}</div>
              <div style={{fontSize:10.5,color:T.t4,marginTop:2}}>{fmtD(p.payment_date)}{p.mop?" · "+p.mop:""}</div>
            </div>
            <div style={{textAlign:"right"}}>
              {p.against_ref&&<div style={{fontSize:11,color:T.t2,fontWeight:600}}>{t("subcon.against_ref",{ref:p.against_ref})}</div>}
              {p.reference_no&&<div style={{fontSize:10.5,color:T.blu,fontFamily:"monospace"}}>{p.reference_no}</div>}
            </div>
          </div>
        ))}
      </>)}

      {/* SD / TDS release */}
      <div style={head}>{t("subcon.release_title")}</div>
      <div style={{fontSize:11,color:T.t3,lineHeight:1.5,marginBottom:8}}>{t("subcon.release_hint")}</div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
        {[{type:"retention",l:"SD",held:sdHeld,btn:t("subcon.release_sd")},{type:"tds",l:"TDS",held:tdsHeld,btn:t("subcon.release_tds")}].map(x=>(
          <div key={x.type} style={{background:T.surfaceB,border:"1px solid "+T.b1,borderRadius:8,padding:"9px 12px",display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
            <div>
              <div style={{fontSize:10,color:T.t4,fontWeight:700,textTransform:"uppercase"}}>{x.l}</div>
              <div style={{fontSize:13,fontWeight:800,color:"#B45309"}}>{t("subcon.held_amount",{amount:fmtC(x.held)})}</div>
            </div>
            {/* SD / TDS release = Subcon APPROVE (transition: APPROVE YA CREATE) — server bhi yahi */}
            {(can("Subcon","approve")||can("Subcon","create"))&&<button disabled={x.held<=0} onClick={()=>openRelease(x.type)}
              style={{padding:"6px 10px",borderRadius:6,border:"none",fontSize:11,fontWeight:700,
                cursor:x.held>0?"pointer":"not-allowed",background:x.held>0?T.blu:T.b1,color:x.held>0?"white":T.t4}}>
              {x.btn}
            </button>}
          </div>
        ))}
      </div>
      {relForm && (
        <div style={{border:"1px solid "+T.bluM,borderRadius:8,padding:12,marginBottom:10,background:"white"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:9}}>
            <div>
              <label style={lblStyle}>{t("transaction_detail.amount")} ({relForm.release_type==="tds"?"TDS":"SD"})</label>
              <input type="number" value={relForm.amount} onChange={e=>setRelForm(p=>({...p,amount:e.target.value}))} style={inpStyle}/>
            </div>
            <div>
              <label style={lblStyle}>{t("common.date")}</label>
              <input type="date" value={relForm.release_date} onChange={e=>setRelForm(p=>({...p,release_date:e.target.value}))} style={inpStyle}/>
            </div>
          </div>
          <input value={relForm.remark} onChange={e=>setRelForm(p=>({...p,remark:e.target.value}))} placeholder={t("common.remark_optional")} style={{...inpStyle,marginBottom:9}}/>
          <div style={{display:"flex",gap:8}}>
            <button onClick={()=>setRelForm(null)} style={{flex:1,padding:"7px",borderRadius:6,border:"1px solid "+T.b1,background:T.surface,cursor:"pointer",fontSize:12}}>{t("common.cancel")}</button>
            <button onClick={doRelease} disabled={busy} style={{flex:2,padding:"7px",borderRadius:6,background:busy?T.t4:T.blu,color:"white",border:"none",fontSize:12.5,fontWeight:700,cursor:busy?"default":"pointer"}}>{busy?t("common.saving"):t("subcon.release_btn")}</button>
          </div>
        </div>
      )}
      {releases.length>0 && (<>
        <div style={{fontSize:10.5,fontWeight:700,color:T.t3,margin:"4px 0 6px"}}>{t("subcon.releases_done")}</div>
        {releases.map(r=>(
          <div key={"r"+r.id} style={{...row,padding:"7px 12px",borderLeft:"3px solid #F59E0B"}}>
            <div style={{fontSize:12,fontWeight:700,color:T.t1}}>{r.release_type==="tds"?"TDS":"SD"} · {fmtC(r.amount)}</div>
            <div style={{fontSize:10.5,color:T.t4,textAlign:"right"}}>{fmtD(r.release_date)}{r.remark?" · "+r.remark:""}</div>
          </div>
        ))}
      </>)}
    </div>
  );
}


// ════════════════════════════════════════════════════════════════
// MATERIAL KATAUTI (Phase B, 26 Oct 2026) — subcon ko diya material, RA bill se minus.
// Isi file ke (module apne me poora). Asli hisaab server karta hai
// (utils/subconMaterial.js); yahan dikhana + user ka chunav.
//   'deduct'  (Bill se katega) — poora baaki bhara aata hai; kam karo to wajah;
//             minus = katauti ke baad wapas aaya material (credit).
//   'company' (Company ka material) — approve hui Kami / Kharab sirf FLAG; tick
//             karo to katega, warna chhod do.
// ════════════════════════════════════════════════════════════════
const MAT_AMB = { bg:"#FFFBEB", bd:"#FCD34D", tx:"#92400E" };
const r2m = (n) => Math.round((Number(n) || 0) * 100) / 100;
const hasMat = (amt) => Math.abs(Number(amt) || 0) > 0.005;
const matTile = (amt, fmtC) => {
  const a = Number(amt) || 0;
  return a < 0 ? { l: t("subcon.mat_tile_credit"), v: fmtC(-a), c: T.grn } : { l: t("subcon.mat_tile"), v: fmtC(a), c: "#B45309" };
};

// WO form — "Material kiska?"
function WoMaterialMode({ value, onChange }) {
  const cur = value === "deduct" ? "deduct" : "company";
  const opts = [
    { id: "company", l: t("subcon.mat_mode_company"), h: t("subcon.mat_mode_company_hint") },
    { id: "deduct",  l: t("subcon.mat_mode_deduct"),  h: t("subcon.mat_mode_deduct_hint") },
  ];
  return (
    <div>
      <div style={{fontSize:9.5,fontWeight:700,color:"#6B7280",textTransform:"uppercase",letterSpacing:".4px",marginBottom:4}}>{t("subcon.mat_kiska")}</div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
        {opts.map(o => (
          <button key={o.id} type="button" onClick={() => onChange(o.id)}
            style={{textAlign:"left",padding:"8px 10px",borderRadius:7,cursor:"pointer",fontFamily:"inherit",
              border:"1.5px solid "+(cur===o.id?T.blu:T.b1),background:cur===o.id?T.bluL:T.surface}}>
            <div style={{fontSize:12,fontWeight:700,color:cur===o.id?T.blu:T.t1}}>{cur===o.id?"● ":"○ "}{o.l}</div>
            <div style={{fontSize:10.5,color:T.t3,marginTop:2,lineHeight:1.4}}>{o.h}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

// Issue-wise lines (WO card + bill form)
function MatLinesTable({ lines, mode, fmtC }) {
  const cols = "1fr 1.6fr 58px 58px 58px 70px 90px";
  const head = [t("subcon.mat_col_issue"), t("subcon.mat_col_material"), t("subcon.mat_col_aaya"), t("subcon.mat_col_wapas"),
    t("subcon.mat_col_kami"), t("subcon.mat_col_rate"), mode === "deduct" ? t("subcon.mat_col_baaki") : t("subcon.mat_col_kami_amt")];
  return (
    <div className="gbf-box" style={{marginTop:8,border:"1px solid "+T.b1,borderRadius:6,overflow:"hidden",background:T.surface}}>
      <div className="gbf-head" style={{display:"grid",gridTemplateColumns:cols,gap:6,padding:"5px 8px",background:T.surfaceB}}>
        {head.map((h,i) => <span key={i} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:i>=2?"right":"left"}}>{h}</span>)}
      </div>
      {lines.map(l => {
        const v = mode === "deduct" ? Number(l.pending) || 0 : Number(l.kami_pending) || 0;
        return (
          <div key={l.line_id} style={{display:"grid",gridTemplateColumns:cols,gap:6,padding:"6px 8px",borderTop:"1px solid "+T.b1,fontSize:11,alignItems:"center"}}>
            <span style={{color:T.t2,fontWeight:600}}>{l.issue_no || ("#"+l.issue_id)}</span>
            <span title={l.material} style={{color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.material} <span style={{color:T.t4}}>{l.unit}</span></span>
            <span style={{textAlign:"right"}}>{l.aaya}</span>
            <span style={{textAlign:"right",color:l.wapas>0?T.t1:T.t4}}>{l.wapas>0?l.wapas:"—"}</span>
            <span style={{textAlign:"right",color:l.kami>0?"#B45309":T.t4}}>{l.kami>0?l.kami:"—"}</span>
            <span style={{textAlign:"right",color:T.t3}}>₹{Number(l.rate||0).toLocaleString("en-IN")}</span>
            <span style={{textAlign:"right",fontWeight:700,color:v<0?T.grn:v>0?T.t1:T.t4}}>{hasMat(v)?(v<0?"+ "+fmtC(-v):fmtC(v)):"—"}</span>
          </div>
        );
      })}
    </div>
  );
}

// WO tab — Material kiska (badlo) + Diya / Kat chuka / Baaki katna
function WoMaterialCard({ wo, canEdit, fmtC, onModeChanged }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = () => api.get("/subcon/work-orders/"+wo.id+"/material").then(r => { if (r?.success) setD(r.data); }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [wo.id]);
  if (!d || d.ready === false) return null;
  const mode = d.mode;
  const change = async (m) => {
    if (m === mode || busy || !canEdit) return;
    if (!await window.confirmAsync(t("subcon.mat_change_confirm"))) return;
    setBusy(true);
    const r = await api.put("/subcon/work-orders/"+wo.id+"/material-mode", { material_mode: m }).catch(e => ({ success:false, message:e?.message }));
    setBusy(false);
    if (!r?.success) { alert(r?.message || t("subcon.action_failed")); return; }
    await load();
    if (onModeChanged) onModeChanged(m);
  };
  const tiles = mode === "deduct"
    ? [{ l:t("subcon.mat_diya"), v:fmtC(d.diya_value), c:T.t1 },
       { l:t("subcon.mat_kat_chuka"), v:fmtC(d.deducted_total), c:"#B45309" },
       { l:d.pending_total < 0 ? t("subcon.mat_tile_credit") : t("subcon.mat_baaki_katna"), v:fmtC(Math.abs(d.pending_total)), c:d.pending_total < 0 ? T.grn : T.red }]
    : [{ l:t("subcon.mat_diya"), v:fmtC(d.diya_value), c:T.t1 },
       { l:t("subcon.mat_kami_baaki"), v:fmtC(d.kami_total), c:d.kami_total > 0 ? "#B45309" : T.t3 },
       { l:t("subcon.mat_kat_chuka"), v:fmtC(d.deducted_total), c:T.t2 }];
  return (
    <div style={{border:"1px solid "+T.b1,borderRadius:8,padding:"10px 12px",marginBottom:12,background:T.surface}}>
      <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",marginBottom:8}}>
        <span style={{fontSize:11,fontWeight:700,color:T.t2,textTransform:"uppercase",letterSpacing:".4px",marginRight:4}}>{t("subcon.mat_kiska")}</span>
        {["company","deduct"].map(m => (
          <button key={m} type="button" disabled={busy || (!canEdit && m !== mode)} onClick={() => change(m)}
            style={{padding:"3px 10px",borderRadius:14,fontSize:11,fontWeight:700,fontFamily:"inherit",cursor:canEdit&&m!==mode?"pointer":"default",
              border:"1.5px solid "+(m===mode?T.blu:T.b1),background:m===mode?T.bluL:T.surface,color:m===mode?T.blu:T.t3}}>
            {m === "deduct" ? t("subcon.mat_mode_deduct") : t("subcon.mat_mode_company")}
          </button>
        ))}
      </div>
      {d.lines.length === 0
        ? <div style={{fontSize:11,color:T.t4}}>{t("subcon.mat_no_issue")}</div>
        : (<>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
            {tiles.map(s => (
              <div key={s.l} style={{textAlign:"center",background:T.surfaceB,borderRadius:6,padding:"6px 8px"}}>
                <div style={{fontSize:9,color:T.t4,textTransform:"uppercase"}}>{s.l}</div>
                <div style={{fontSize:13,fontWeight:800,color:s.c}}>{s.v}</div>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setOpen(o => !o)}
            style={{marginTop:6,background:"none",border:"none",color:T.blu,fontSize:11,fontWeight:600,cursor:"pointer",padding:0}}>
            {open ? "▾" : "▸"} {t("subcon.mat_lines_show", { n: d.lines.length })}
          </button>
          {open && <MatLinesTable lines={d.lines} mode={mode} fmtC={fmtC}/>}
        </>)}
    </div>
  );
}

// RA bill form (naya / free-form / edit) — katauti tay karna.
//   room = is bill ka (Gross − SD − TDS); usse zyada nahi katta.
//   billId = edit (us bill ki apni katauti chhod kar baaki); initial = bill row.
//   onChange({ body, amount, invalid }) — body server ko (null = mat chhedo),
//   amount = Net ke liye, invalid = kam kaata par wajah nahi.
function MaterialKatauti({ wo, billId, initial, room, fmtC, inpStyle, onChange }) {
  const [d, setD] = useState(null);
  const [amt, setAmt] = useState("");
  const [reason, setReason] = useState("");
  const [picked, setPicked] = useState({});
  const [dirty, setDirty] = useState(!billId);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!wo?.id) return undefined;
    let off = false;
    api.get("/subcon/work-orders/"+wo.id+"/material"+(billId ? "?bill_id="+billId : "")).then(r => {
      if (off || !r?.success) return;
      const x = r.data;
      setD(x);
      if (billId) {
        setAmt(String(r2m(initial?.material_amt)));
        setReason(initial?.material_note || "");
        const pk = {};
        for (const l of (x.bill_lines || [])) if (l.kind === "kami") pk[l.issue_item_id] = true;
        setPicked(pk);
      } else setAmt(String(r2m(x.pending_total)));
    }).catch(() => {});
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wo?.id, billId]);
  const ready = !!d && d.ready !== false;
  const mode = ready ? d.mode : "company";
  const kami = ready ? (d.kami_lines || []) : [];
  const roomN = Math.max(0, r2m(room));
  let max = 0, credit = 0, want = 0;
  if (ready && mode === "deduct") {
    max = r2m(d.pending_total); credit = r2m(d.credit_total);
    want = Math.max(credit, Math.min(max, amt === "" ? 0 : r2m(amt)));
    if (want < 0 && credit === 0) want = 0;
  } else if (ready) {
    want = r2m(kami.filter(l => picked[l.line_id]).reduce((s, l) => s + l.kami_pending, 0));
    max = r2m(kami.reduce((s, l) => s + l.kami_pending, 0));
  }
  const eff = ready ? r2m(Math.min(want, roomN)) : (billId ? r2m(initial?.material_amt) : 0);
  const full = r2m(Math.min(max, roomN));
  const needReason = ready && mode === "deduct" && eff + 0.005 < full;
  const invalid = needReason && reason.trim().length < 3;
  const body = !ready || !dirty ? null
    : mode === "deduct" ? { material_amt: eff, material_reason: needReason ? reason.trim() : "" }
    : { material_kami_lines: Object.keys(picked).filter(k => picked[k]).map(Number) };
  const sig = JSON.stringify([eff, invalid, body]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (onChange) onChange({ body, amount: eff, invalid }); }, [sig]);
  if (!ready) return null;
  // Company ka material + koi Kami / Kharab nahi → kuch nahi dikhana.
  if (mode === "company" && !kami.length) return null;
  const box = { marginTop:12, border:"1.5px solid "+MAT_AMB.bd, background:MAT_AMB.bg, borderRadius:8, padding:"10px 12px" };
  if (mode === "company") {
    return (
      <div style={box}>
        <div style={{fontSize:11.5,fontWeight:800,color:MAT_AMB.tx}}>⚠ {t("subcon.mat_kami_flag_title")}</div>
        <div style={{fontSize:10.5,color:MAT_AMB.tx,marginTop:2}}>{t("subcon.mat_kami_flag_hint")}</div>
        {kami.map(l => (
          <label key={l.line_id} style={{display:"flex",alignItems:"center",gap:8,marginTop:6,fontSize:11.5,cursor:"pointer",color:T.t1}}>
            <input type="checkbox" checked={!!picked[l.line_id]} onChange={e => { const v = e.target.checked; setPicked(p => ({ ...p, [l.line_id]: v })); setDirty(true); }}/>
            <span style={{fontWeight:700}}>{l.issue_no || ("#"+l.issue_id)}</span>
            <span>{l.material} · {t("subcon.mat_kami_qty", { qty: l.kami, unit: l.unit })} × ₹{Number(l.rate||0).toLocaleString("en-IN")}</span>
            <span style={{marginLeft:"auto",fontWeight:700}}>{fmtC(l.kami_pending)}</span>
          </label>
        ))}
        {eff > 0 && (
          <div style={{marginTop:6,fontSize:11.5,fontWeight:700,color:"#B45309",textAlign:"right"}}>
            {t("subcon.mat_is_bill")}: − {fmtC(eff)}{want > roomN + 0.005 ? " · " + t("subcon.mat_room", { amt: fmtC(roomN) }) : ""}
          </div>
        )}
      </div>
    );
  }
  return (
    <div style={box}>
      <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
        <span style={{fontSize:11.5,fontWeight:800,color:MAT_AMB.tx,textTransform:"uppercase",letterSpacing:".4px"}}>{t("subcon.mat_title")}</span>
        <span style={{fontSize:10,fontWeight:700,padding:"1px 8px",borderRadius:10,background:"white",border:"1px solid "+MAT_AMB.bd,color:MAT_AMB.tx}}>{t("subcon.mat_mode_deduct")}</span>
        <span style={{marginLeft:"auto",fontSize:11.5,fontWeight:700,color:MAT_AMB.tx}}>
          {max < 0 ? t("subcon.mat_credit_baaki", { amt: fmtC(-max) }) : t("subcon.mat_baaki", { amt: fmtC(max) })}
        </span>
      </div>
      {d.lines.length === 0 ? (
        <div style={{fontSize:11,color:T.t3,marginTop:6}}>{t("subcon.mat_none")}</div>
      ) : (<>
        <div style={{display:"flex",alignItems:"center",gap:8,marginTop:8,flexWrap:"wrap"}}>
          <span style={{fontSize:11,fontWeight:700,color:T.t2}}>{t("subcon.mat_is_bill")}</span>
          <input type="number" value={amt} onChange={e => { setAmt(e.target.value); setDirty(true); }}
            style={{...inpStyle,width:140,textAlign:"right",fontWeight:700}}/>
          <span style={{fontSize:13,fontWeight:800,color:eff<0?T.grn:"#B45309"}}>{eff < 0 ? "+ " + fmtC(-eff) : "− " + fmtC(eff)}</span>
          {max > roomN + 0.005 && <span style={{fontSize:10.5,color:T.t3}}>{t("subcon.mat_room", { amt: fmtC(roomN) })}</span>}
        </div>
        {credit < -0.005 && <div style={{fontSize:11,color:T.grn,marginTop:6}}>{t("subcon.mat_credit", { amt: fmtC(-credit) })}</div>}
        {needReason && (
          <input value={reason} onChange={e => { setReason(e.target.value); setDirty(true); }} placeholder={t("subcon.mat_reason_ph")}
            style={{...inpStyle,marginTop:8,borderColor:invalid?T.red:T.b1}}/>
        )}
        {max > eff + 0.005 && <div style={{fontSize:10.5,color:T.t3,marginTop:4}}>{t("subcon.mat_carry", { amt: fmtC(r2m(max - eff)) })}</div>}
        <button type="button" onClick={() => setOpen(o => !o)}
          style={{marginTop:6,background:"none",border:"none",color:T.blu,fontSize:11,fontWeight:600,cursor:"pointer",padding:0}}>
          {open ? "▾" : "▸"} {t("subcon.mat_lines_show", { n: d.lines.length })}
        </button>
        {open && <MatLinesTable lines={d.lines} mode="deduct" fmtC={fmtC}/>}
      </>)}
    </div>
  );
}

// Bill drawer — is bill me kis issue se kitna kata
function BillMatLines({ lines, note, fmtC }) {
  const cols = "1fr 1.6fr 70px 70px 90px";
  return (
    <div style={{marginTop:14,background:T.surface,border:"1px solid "+MAT_AMB.bd,borderRadius:8,overflow:"hidden"}}>
      <div style={{padding:"7px 10px",background:MAT_AMB.bg,fontSize:11,fontWeight:800,color:MAT_AMB.tx,textTransform:"uppercase",letterSpacing:".4px"}}>{t("subcon.mat_bill_lines")}</div>
      {lines.map(l => (
        <div key={l.id} style={{display:"grid",gridTemplateColumns:cols,gap:6,padding:"7px 10px",borderTop:"1px solid "+T.b1,fontSize:11,alignItems:"center"}}>
          <span style={{fontWeight:600,color:T.t2}}>{l.issue_no || ("#"+l.issue_id)}</span>
          <span style={{color:T.t1}}>{l.material_name}{l.kind === "kami" ? " · " + t("subcon.mat_kind_kami") : ""}</span>
          <span style={{textAlign:"right"}}>{Math.abs(l.qty)} {l.unit || ""}</span>
          <span style={{textAlign:"right",color:T.t3}}>₹{Number(l.rate||0).toLocaleString("en-IN")}</span>
          <span style={{textAlign:"right",fontWeight:700,color:l.amount<0?T.grn:"#B45309"}}>{l.amount < 0 ? "+ " + fmtC(-l.amount) : "− " + fmtC(l.amount)}</span>
        </div>
      ))}
      {note && <div style={{padding:"6px 10px",borderTop:"1px solid "+T.b1,fontSize:11,color:MAT_AMB.tx}}>{t("subcon.mat_note_line", { note })}</div>}
    </div>
  );
}

export default TabSubcon;
// Test ke liye (WoSchedule.form.test.js) — naya WO form akela
export { NewWOModal };

import React, { useState, useEffect, useRef, useCallback } from "react";
import PickSelect from "../../components/PickSelect";
import { TemplateNeedSection } from "./DrawingNeed";
import { UnitPickOrLock, StockConvLine, cardUnitOptions, needsFactor, factorOf } from "../../components/UnitConv";
import api from "../../config/api";
import apiCache from "../../utils/apiCache";
import SearchSelect from "../../components/SearchSelect";
import LibrarySelect from "../../components/LibrarySelect";
import BoqImportWizard from "./BoqImportWizard";
import ImportFileModal from "../../components/ImportFileModal";
import TenderPlanWizard from "./TenderPlanWizard";
import MapPlanWizard from "./MapPlanWizard";
import KalKaPlanModal from "./KalKaPlanModal";
import { T } from "../shared/tokens";
import { t, Rich } from "../../i18n";
import { isoDate, todayISO } from "../../utils/today";
import { cld } from "../../utils/cloudinary";
import { GrnPhotoTiles } from "../../components/grn/GrnPhotoBox";
import { can, canAny, canEntry, currentUser, can as canPerm, canEntry as canPermEntry } from "../../utils/perms";
import { CustodyLinePick, askCustodyApproval } from "./MaterialCustodyTab";
import { MrEstHint } from "./MaterialEstimate";
import { fetchEditMode, editUi, saveWithEditRule } from "../../utils/entryEdit";

// Tasks ka CSV/Excel import — common sudhaar screen (components/ImportFileModal),
// jaanch server par (POST /tasks/import/rows). Column NAAM se pehchane jaate hain,
// isliye isi list ka Export ("Base Start / Base End") bhi wapas chadh jaata hai.
const TASK_IMPORT_FIELDS=[
  {key:"name",col:"Name",aliases:["task","task name"],required:true},
  {key:"category",col:"Category",type:"list",options:(L)=>L.categories||[],same:true},
  {key:"tag",col:"Tag"},
  {key:"base_start",col:"Start Date",aliases:["base start","start","start date"],type:"date"},
  {key:"base_end",col:"End Date",aliases:["base end","end","end date"],type:"date"},
];
const TASK_IMPORT_TEMPLATE={filename:"sanchalan-tasks-template.csv",
  headers:["Name","Category","Tag","Start Date","End Date"],
  sample:[["Excavation","Civil","","01-10-2026","15-10-2026"],["Wiring","Electrical","","",""]]};

// ─── SKELETON LOADER ─────────────────────────────────────────────
function Sk({ w="100%", h=14, r=6, mb=0 }) {
  return <div style={{width:w,height:h,borderRadius:r,marginBottom:mb,background:"linear-gradient(90deg,#E5E7EB 25%,#F3F4F6 50%,#E5E7EB 75%)",backgroundSize:"200% 100%",animation:"skShimmer 1.4s infinite"}}/>;
}
if(typeof document!=="undefined"&&!document.getElementById("sk-style")){const s=document.createElement("style");s.id="sk-style";s.textContent="@keyframes skShimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}";document.head.appendChild(s);}

function TaskSkeleton({gridTemplate}={}){
  const GRID = gridTemplate || "26px 52px 320px 85px 100px 82px 82px 44px 80px";
  return(
    <div style={{padding:"0 0"}}>
      {[1,2,3,4,5,6,7,8].map(i=>(
        <div key={i} style={{display:"grid",gridTemplateColumns:GRID,alignItems:"center",height:34,borderBottom:"1px solid #F3F4F6",paddingLeft:4,opacity:Math.max(0.2,1-i*0.1)}}>
          <Sk w={14} h={14} r={3}/>
          <div style={{padding:"0 5px"}}><Sk w="80%" h={10} mb={3}/><Sk w="55%" h={8}/></div>
          <div style={{padding:"0 8px"}}><Sk w={i%3===0?"55%":i%2===0?"70%":"85%"} h={11}/></div>
          <div style={{padding:"0 6px"}}><Sk w={58} h={18} r={20}/></div>
          <div style={{padding:"0 8px"}}><Sk w="65%" h={8} mb={4}/><Sk w="65%" h={4} r={2}/></div>
          <div style={{padding:"0 6px"}}><Sk w={52} h={10}/></div>
          <div style={{padding:"0 6px"}}><Sk w={52} h={10}/></div>
          <div style={{padding:"0 4px"}}><Sk w={24} h={10}/></div>
          <div style={{padding:"0 6px"}}><Sk w={40} h={10}/></div>
        </div>
      ))}
    </div>
  );
}

const PROJECT_TASKS=[];

function ptFlatten(tasks,out=[]){tasks.forEach(t=>{out.push(t);if(t.children?.length)ptFlatten(t.children,out)});return out;}

// ── Tukde ka chainage — "0+435" ─────────────────────────────────────
// Sadak tukdon me bat jaaye to "Site ki safai" chhah baar aata hai —
// nali ke kinare wala, nahar ke kinare wala, bacha hua wala. Ped me
// indentation se pata chal jaata hai, par tukde ki ROW par chainage kahin
// likha hi nahi tha, aur Schedule view (jo chapta hai) me to tukda hi gum
// ho jaata tha. Mobile me ye 2026-09-07 se hai; web par bhi wahi.
const ptFmtCh = (m) => { const v = Math.max(0, Math.round(Number(m) || 0)); return Math.floor(v / 1000) + "+" + String(v % 1000).padStart(3, "0"); };
// Line judi ho aur naam khud "CH ..." na ho tabhi — warna "CH 0+000 – 0+136 ·
// 0+000 – 0+136" jaisa dohra ho jaata hai.
function ptChSuffix(item, alignById) {
  const al = item && item.alignment_id ? alignById[Number(item.alignment_id)] : null;
  if (!al) return "";
  if (/^CH\s/i.test(String(item.name || ""))) return "";
  if (al.start_chainage_m == null && !(Number(al.length_m) > 0)) return "";
  const st = Number(al.start_chainage_m) || 0;
  const en = al.end_chainage_m != null ? Number(al.end_chainage_m) : st + (Number(al.length_m) || 0);
  return ptFmtCh(st) + " – " + ptFmtCh(en);
}
function fmtDate(d){
  if(!d) return "—";
  const s=String(d).slice(0,10);
  if(!s||s==="—") return "—";
  const [y,m,dd]=s.split("-");
  return dd+"/"+m+"/"+y;
}
// Late = aaj (IST din) End ke AAKHRI din se aage nikal gaya. Pehle ghante gine jaate
// the: End ke din hi shaam 5:30 ke baad "+1d late" (TSK-17).
function ptDelayDays(t){if(t.status==="Completed"||!t.baseEnd) return 0;const d=Math.round((new Date(todayISO()+"T00:00:00Z")-new Date(String(t.baseEnd).slice(0,10)+"T00:00:00Z"))/(1000*86400));return d>0?d:0;}

// ── Parent (summary) task progress ───────────────────────────────────────
// A task with children does NOT own its progress — the backend derives it as a
// duration-weighted average of the whole subtree (gb-backend/utils/taskRollup.js).
// An admin/PM may pin a manual value with a reason; when they do, the auto
// number keeps computing underneath so the gap stays visible instead of hidden.
const PT_OVERRIDE_REASONS={
  site_judgement:"Site pe actual kaam ka assessment alag hai",
  client_certified:"Client / consultant ne yeh % certify kiya",
  boq_measurement:"BOQ / measurement book ke hisaab se",
  partial_scope:"Kuch sub-tasks abhi plan me add nahi hue",
  rework:"Rework ki wajah se progress peeche gaya",
  other:"Other",
};
const PT_OVERRIDE_MIN_NOTE=10;
function ptIsOverridden(t){return t&&t.progress_override!==null&&t.progress_override!==undefined&&t.progress_override!=="";}
// Roz ka kaam qty me (%) nahi — server ka faisla `qty_mode` (task ka
// progress_mode / company setting); purana backend na bheje to yahin wahi
// Auto niyam (gb-backend utils/taskProgressRule isQtyTask): scope ho to qty,
// sirf "1 Nos / 1 LS / 1 Job" jaisa ginti ka ek kaam % (9 Oct 2026).
const PT_COUNT_UNITS=["no","nos","number","numbers","each","pc","pcs","ls","lumpsum","job","jobs","lot","lots","set","sets"];
function ptIsQtyTask(t){if(!t) return false; if(t.qty_mode!==undefined&&t.qty_mode!==null) return Number(t.qty_mode)===1;
  if(!(Number(t.scope_qty)>0)) return false; if(t.progress_mode==="qty") return true; if(t.progress_mode==="percent") return false;
  return !(Number(t.scope_qty)===1&&PT_COUNT_UNITS.includes(String(t.unit||"").toLowerCase().replace(/[^a-z]/g,"")));}
// ── Weightage (19 Nov 2026) ──────────────────────────────────────────────
// Parent ka % uske seedhe sub-tasks se banta hai; wazan Din / Amount / Khud
// bharo me se ek. Hisaab server ka hai (gb-backend utils/taskRollup.js) —
// yahan sirf wahi ganit dobara, taaki save se pehle "kiska kitna hissa" dikhe.
const PT_WEIGHT_MODES=["days","amount","manual"];
const ptWeightKey=(m)=>"tasks.weight_"+(PT_WEIGHT_MODES.includes(m)?m:"days");
// Parent par kya chuna hai aur sach me kya chala (adhoora ho to server din par aata hai)
function ptWeightInfo(task,projMode){
  const set=PT_WEIGHT_MODES.includes(task?.weight_mode)?task.weight_mode:(projMode||"days");
  const used=PT_WEIGHT_MODES.includes(task?.weight_used)?task.weight_used:"days";
  return {set,used,incomplete:set!==used};
}
function ptWeightTitle(task,projMode){
  const w=ptWeightInfo(task,projMode);
  return w.incomplete
    ? t("tasks.weight_auto_incomplete",{set:t(ptWeightKey(w.set))})
    : t("tasks.weight_auto_from",{basis:t(ptWeightKey(w.used))});
}
const ptPos=(v)=>{const n=Number(v);return Number.isFinite(n)&&n>0?n:0;};
function ptSubtreeDays(n){ return n.children?.length ? n.children.reduce((a,c)=>a+ptSubtreeDays(c),0) : (ptPos(n.duration)||1); }
function ptSubtreeAmt(n){
  if(!n.children?.length) return ptPos(n.scope_amt);
  const own=ptPos(n.scope_amt); if(own) return own;
  const parts=n.children.map(ptSubtreeAmt);
  return parts.every(x=>x>0)?parts.reduce((a,x)=>a+x,0):0;
}

// How far the pinned value has drifted from what the children now say. Past
// 10 points the badge turns amber — the override has gone stale.
function ptOverrideDrift(t){
  if(!ptIsOverridden(t)||t.progress_auto===null||t.progress_auto===undefined) return 0;
  return Math.abs(Number(t.progress_override)-Number(t.progress_auto));
}
function ptOverrideTitle(t){
  if(!ptIsOverridden(t)) return "";
  const parts=["Manual "+t.progress_override+"%"];
  if(t.progress_auto!==null&&t.progress_auto!==undefined) parts.push("Auto "+t.progress_auto+"%");
  if(t.override_reason) parts.push(PT_OVERRIDE_REASONS[t.override_reason]||t.override_reason);
  if(t.override_note) parts.push('"'+t.override_note+'"');
  if(t.override_at) parts.push(fmtDate(t.override_at));
  return parts.join(" · ");
}
// P3: execution delay vs the planned finish. Prefer the FROZEN original
// baseline (so cascade/rebaseline doesn't hide slippage); fall back to the
// current plan (base_end). kind: late | early | ontime | running | none
// ── Material ki unit (10 Oct 2026, D) ─────────────────────────────
// List company ki Library → Units se (pehle har modal me likhi hui UNITS thi —
// Library ki "Cum" usme thi hi nahi, to select "Bag" dikhata aur "Cum" save
// hota). Library khaali / na aaye to purani list. ProcurementModule ke
// useLibUnits jaisa — module apne me poora, isliye yahan apni copy.
const PT_UNITS=["Bag","Kg","CFT","Sq.Ft","Piece","Meter","Litre","MT","Running Ft","Nos","Cu.M","Sq.M"];
let ptUomP=null;
const ptLoadUoms=()=>{ if(!ptUomP) ptUomP=api.get("/library/uom").then(r=>(r?.success&&Array.isArray(r.data))?r.data:[]).catch(()=>{ ptUomP=null; return []; }); return ptUomP; };
function usePtLibUnits(){
  const [uoms,setUoms]=useState([]);
  useEffect(()=>{ let alive=true; ptLoadUoms().then(l=>{ if(alive) setUoms(l); }); return ()=>{ alive=false; }; },[]);
  const lib=uoms.map(u=>{ const sym=String(u.symbol||u.name||"").trim(), nm=String(u.name||"").trim();
    return sym?{value:sym,label:nm&&nm.toLowerCase()!==sym.toLowerCase()?`${sym} — ${nm}`:sym}:null; }).filter(Boolean);
  return lib.length?lib:PT_UNITS.map(u=>({value:u,label:u}));
}
// Case / ant ka "s" dekhe bina ek hi unit (Kg = kg, Bag = Bags).
const ptUnitKey=(u)=>{ let k=String(u||"").trim().toLowerCase().replace(/\./g,""); if(k.length>3&&k.endsWith("s")&&!k.endsWith("ss")) k=k.slice(0,-1); return k; };
// Chuni hui unit (aur Library wali) list me ISI spelling me na ho to sabse upar —
// PickSelect value na mile to pehla option dikhata aur save kuch aur hota.
const ptWithUnit=(opts,...vals)=>{
  let out=opts;
  for(const v of vals.slice().reverse()){
    const s=v==null?"":String(v);
    if(!s.trim()||out.some(o=>o.value===s)) continue;
    out=[{value:s,label:s},...out.filter(o=>ptUnitKey(o.value)!==ptUnitKey(s))];
  }
  return out;
};
// Site ka stock kis unit me (D.4) — GET /tasks/project/:id/stock-units, sheet
// khulte hi ek baar: { "<naam lowercase>": { unit, units } }. Stock NAAM se
// judta hai, unit dekhe bina; isliye bina order receipt doosri unit me ho to
// "1 {unit} = kitne {stock}?" poochhte hain, aur used-log stock ki unit me hi.
function usePtStockUnits(projectId){
  const [map,setMap]=useState({});
  const load=useCallback(()=>{
    if(!projectId) return;
    api.get("/tasks/project/"+projectId+"/stock-units").then(r=>{ if(r?.success&&r.data&&typeof r.data==="object") setMap(r.data); }).catch(()=>{});
  },[projectId]);
  useEffect(()=>{ load(); },[load]);
  return [map,setMap,load];
}
const ptStockKey=(n)=>String(n||"").trim().toLowerCase();
// "Same unit" server (utils/unitNorm.js) jaisa: aakhri "s" aur pakke hamnaam.
const PT_UNIT_ALIAS={kg:["kg","kgs","kilo","kilos","kilogram","kilograms"],ton:["t","ton","tons","tonne","tonnes","mt","mts","metricton","metrictonne","metrictons"],
  qtl:["q","qtl","qtls","quintal","quintals"],nos:["no","nos","number","numbers"],cum:["cum","cumt","cumtr","cmtr","m3","cbm","cubicmeter","cubicmetre","cubicmeters","cubicmetres"],
  cft:["cft","cuft","ft3","cubicfeet","cubicfoot"],sqft:["sqft","sft","ft2","squarefeet","squarefoot"],sqm:["sqm","sqmt","sqmtr","m2","squaremeter","squaremetre","squaremeters","squaremetres"],
  ltr:["l","lt","ltr","ltrs","litre","litres","liter","liters"],box:["box","boxes"],
  // Server ke saath barabar (10 Oct 2026, D review): purani fix list ke naam. RMT ≠ Mtr abhi bhi alag.
  mtr:["mtr","mtrs","meter","meters","metre","metres"],rft:["rft","runningft","runningfeet","runningfoot"],pcs:["pc","pcs","piece","pieces"]};
const PT_ALIAS_OF={}; for(const [c,l] of Object.entries(PT_UNIT_ALIAS)) for(const a of l) PT_ALIAS_OF[a]=c;
const ptCanonUnit=(u)=>{ const k=String(u||"").trim().toLowerCase().replace(/\./g,"").replace(/\s+/g,""); if(!k) return ""; if(PT_ALIAS_OF[k]) return PT_ALIAS_OF[k]; return k.length>3&&k.endsWith("s")&&!k.endsWith("ss")?k.slice(0,-1):k; };
const ptSameStockUnit=(a,b)=>{ const x=ptCanonUnit(a); return !!x&&x===ptCanonUnit(b); };
// Wazan wali unit: server (utils/unitNorm.js kgPerUnit) jaisa regex — alias table se nahi (10 Oct 2026, D review).
const ptKgPerUnit=(u)=>{
  const k=String(u||"").trim().toLowerCase().replace(/\./g,"");
  if(/^(kg|kgs|kilo|kilogram|kilograms)$/.test(k)) return 1;
  if(/^(t|ton|tons|tonne|tonnes|mt|mts|metric ton|metric tonne)$/.test(k)) return 1000;
  if(/^(q|qtl|qtls|quintal|quintals)$/.test(k)) return 100;
  return null;
};
// null = koi sawaal nahi; {weight} apne aap; {factor} bhara hua; {need} factor chahiye.
function ptStockConv(st,unit,qty,factor){
  const stock=String((st&&st.unit)||"").trim(), u=String(unit||"").trim();
  if(!stock||!u||ptSameStockUnit(u,stock)) return null;
  const q=Number(qty)||0, ka=ptKgPerUnit(u), kb=ptKgPerUnit(stock), r3=(n)=>Math.round(n*1000)/1000;
  if(ka&&kb) return {stock,weight:true,qty:r3(q*ka/kb)};
  const f=parseFloat(factor);
  return f>0?{stock,factor:f,qty:r3(q*f)}:{stock,need:true};
}

function ptPlannedEnd(t){ return t.originalEnd || t.baseEnd || null; }
function ptFinishVar(t){
  const pe = ptPlannedEnd(t);
  if(!pe) return {kind:"none",days:0};
  const done = t.status==="Completed" || Number(t.progress)===100;
  if(done){
    if(!t.actualEnd) return {kind:"none",days:0};
    const d = Math.round((new Date(t.actualEnd)-new Date(pe))/86400000);
    if(d>0) return {kind:"late",days:d};
    if(d<0) return {kind:"early",days:-d};
    return {kind:"ontime",days:0};
  }
  // aaj ka IST din vs planned AAKHRI din (ghante nahi — TSK-17)
  const d = Math.round((new Date(todayISO()+"T00:00:00Z")-new Date(String(pe).slice(0,10)+"T00:00:00Z"))/86400000);
  if(d>0) return {kind:"running",days:d};
  return {kind:"ontime",days:0};
}
// Phase-aware numbering: each top-level task = a PHASE (short code + colour);
// every descendant gets CODE-NN in pre-order. Self-describing on mobile / flat
// / filtered lists and pairs with phase filters. Pure display — DB task_no
// is never touched. Returns { [taskId]: {code, phaseCode, phaseColor, phaseName, isPhase} }.
const PT_PHASE_PALETTE=["#2563EB","#16A34A","#EA580C","#7C3AED","#DB2777","#0891B2","#65A30D","#CA8A04","#DC2626","#0D9488","#9333EA","#0EA5E9"];
function ptPhaseCodes(roots){
  const used=new Set(); const map={};
  const derive=(name)=>{
    const words=(name||"").toUpperCase().replace(/[^A-Z0-9 ]/g," ").split(/\s+/).filter(Boolean);
    let base = words[0] ? words[0].slice(0,3) : "TSK";
    if(base.length<2 && words[1]) base=(base+words[1]).slice(0,3);
    base = base.replace(/[^A-Z0-9]/g,"") || "TSK";
    let code=base, i=2; while(used.has(code)){ code=base+i; i++; } used.add(code); return code;
  };
  (roots||[]).forEach((phase,pi)=>{
    const pc=derive(phase.name); const color=PT_PHASE_PALETTE[pi%PT_PHASE_PALETTE.length];
    map[phase.id]={code:pc, phaseCode:pc, phaseColor:color, phaseName:phase.name, isPhase:true};
    let counter=0;
    const walk=(node)=>{ (node.children||[]).forEach(ch=>{ counter++; map[ch.id]={code:`${pc}-${String(counter).padStart(2,"0")}`, phaseCode:pc, phaseColor:color, phaseName:phase.name, isPhase:false}; walk(ch); }); };
    walk(phase);
  });
  return map;
}
// P4: structured delay reasons — fixed keys (AI-ready) + Hinglish labels + colour.
const PT_DELAY_REASONS=[
  {key:"material",   get label() { return t("tasks.material_late"); },     color:"#DC2626"},
  {key:"labour",     get label() { return t("tasks.labour_kam"); },        color:"#EA580C"},
  {key:"weather",    get label() { return t("tasks.mausam_baarish"); },  color:"#0891B2"},
  {key:"drawing",    get label() { return t("tasks.drawing_approval"); },  color:"#7C3AED"},
  {key:"client",     get label() { return t("tasks.client_change"); },     color:"#DB2777"},
  {key:"payment",    get label() { return t("tasks.payment_delay"); },     color:"#CA8A04"},
  {key:"machinery",  get label() { return t("tasks.machine_kharab"); },    color:"#475569"},
  {key:"contractor", get label() { return t("tasks.thekedar_issue"); },    color:"#9333EA"},
  {key:"other",      get label() { return t("common.other"); },             color:"#64748B"},
];
const PT_REASON_MAP=Object.fromEntries(PT_DELAY_REASONS.map(r=>[r.key,r]));

function TabTasks({ projectId, isAdmin }) {
  // ── Roles & Access (5 Oct 2026) — role ke naam (isAdmin) ki jagah wahi tick
  // jo server maangta hai. isAdmin (admin/PM role) ab sirf plan-lock patti ke
  // liye, jahan server abhi bhi role + Projects Edit maangta hai.
  const coAdmin      = ["admin","super_admin"].includes(currentUser().role);
  const canAddTask   = canAny(["Tasks","To Do"],"create");   // POST /tasks
  const canEditTask  = canAny(["Tasks","To Do"],"edit");     // PUT /tasks/:id, move
  // Plan task hatana sirf Tasks DELETE se — To Do ka Delete sirf todo hatata hai
  // (server: title nahi = plan task = Tasks DELETE, review fix 5 Oct 2026).
  const canDelTask   = can("Tasks","delete");                // DELETE /tasks/:id (plan task)
  const canPlan      = can("Tasks","create");                // import, template, tender/map se plan
  const canOverride  = can("Tasks","edit");                  // parent ka progress override
  const canBoqImport = can("Estimate","create");             // BOQ wizard (routes/boq.js)
  const canTaskCsv   = can("Tasks","export");                // Tasks CSV
  const canPlanLock  = isAdmin && can("Projects","edit");    // lock-plan / lock-start
  const [tasks,setTasks]     = useState([]);
  // Chainage line par likha hai, task par nahi — isliye site ki lines ek
  // baar utha lete hain. Na mile (tender wala project na ho) to sab waisa
  // hi chalta hai, bas chainage nahi dikhta.
  const [alignById,setAlignById] = useState({});
  const [loading, setLoading] = useState(true);
  const [isMobile,setIsMobile]=useState(()=>window.innerWidth<768);
  useEffect(()=>{const fn=()=>setIsMobile(window.innerWidth<768);window.addEventListener("resize",fn);return()=>window.removeEventListener("resize",fn);},[]);

  // ── BASELINE STATE ─────────────────────────────────────────────
  const [baselineStatus, setBaselineStatus] = useState(null); // {is_set, current, task_total, ...}
  const [showBaseline, setShowBaseline] = useState(()=>{
    try { return localStorage.getItem("gb_show_baseline_cols")==="1"; } catch(e) { return false; }
  });
  const [showRebaseModal, setShowRebaseModal] = useState(false);
  const [showBaselineHistory, setShowBaselineHistory] = useState(false);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [showBoqWizard, setShowBoqWizard] = useState(false);
  const [showTaskImport, setShowTaskImport] = useState(false);
  // Tender wali site par hi "Tender se plan lao" dikhta hai. Ek hi call se
  // dono pata chal jaate hain — tender juda hai ya nahi, aur package hain
  // ya nahi (endpoint tender na hone par {tender_id:null} deta hai).
  const [tenderPlan, setTenderPlan] = useState(null);   // {tender_id, packages}
  const [showTenderPlan, setShowTenderPlan] = useState(false);
  // F2 — map par jo lines/pins pehle se padi hain, unhi se task tree.
  const [mapPlan, setMapPlan] = useState(null);         // {groups, total_lines, total_points}
  const [showMapPlan, setShowMapPlan] = useState(false);
  const [showKalPlan, setShowKalPlan] = useState(false);
  const loadPlans = useCallback(()=>{
    api.get(`/tasks/project/${projectId}/tender-packages`).then(r=>{
      if (r?.success) setTenderPlan(r.data);
    }).catch(()=>{});
    api.get(`/tasks/project/${projectId}/map-plan`).then(r=>{
      if (r?.success) setMapPlan(r.data);
    }).catch(()=>{});
  }, [projectId]);
  useEffect(()=>{ loadPlans(); }, [loadPlans]);

  const toggleShowBaseline = () => {
    setShowBaseline(v => { const n=!v; try { localStorage.setItem("gb_show_baseline_cols", n?"1":"0"); } catch(e){} return n; });
  };

  const loadBaselineStatus = async () => {
    if (!projectId) return;
    try {
      const r = await api.baseline.status(projectId);
      if (r.success) setBaselineStatus(r.data);
    } catch(e) { /* ignore — probably backend not deployed yet */ }
  };
  useEffect(()=>{ loadBaselineStatus(); /* eslint-disable-next-line */ }, [projectId]);

  // ── Schedule lifecycle: estimate → plan_locked → started ──
  const [proj, setProj] = useState(null); // {plan_locked, start_locked, start_date}
  const [startModal, setStartModal] = useState(null); // {mode:'anchor'|'lock'}
  const loadProj = async () => {
    if (!projectId) return;
    try { const r = await api.get("/projects/"+projectId); if (r.success) setProj(r.data); } catch(_){}
  };
  useEffect(()=>{ loadProj(); /* eslint-disable-next-line */ }, [projectId]);
  useEffect(()=>{
    if(!projectId){ setAlignById({}); return; }
    let dead=false;
    api.get("/tenders/by-project/"+projectId+"/alignments").then(r=>{
      if(dead) return;
      const m={}; (r?.data?.alignments||[]).forEach(a=>{ m[Number(a.id)]=a; });
      setAlignById(m);
    }).catch(()=>{ if(!dead) setAlignById({}); });
    return ()=>{ dead=true; };
  }, [projectId]);
  // Plan lock par sirf admin (server isPlanLocked) — PM ko button dikhta tha par server rokta tha.
  const canEditSchedule = coAdmin || !proj?.plan_locked;
  const lockPlan = async () => {
    if(!await window.confirmAsync(t("tasks.plan_lock_karein_iske_baad_sirf"))) return;
    try { await api.post("/projects/"+projectId+"/lock-plan",{}); } catch(_){}
    loadProj();
  };
  const unlockPlan = async () => {
    const reason = await window.promptAsync(t("tasks.plan_unlock_karne_ka_reason_min")); if(!reason||reason.trim().length<5) return;
    try { await api.post("/projects/"+projectId+"/unlock-plan",{reason}); } catch(_){}
    loadProj();
  };
  const unlockStart = async () => {
    const reason = await window.promptAsync(t("tasks.start_date_unlock_karne_ka_reason")); if(!reason||reason.trim().length<5) return;
    try { await api.post("/projects/"+projectId+"/unlock-start",{reason}); } catch(_){}
    loadProj();
  };

  // ── COLUMN RESIZE (Option A: drag-handle, per-user localStorage) ──
  // "deps" column sirf tab dikhta hai jab project me kaam aapas me jude hon
  // (template se laga schedule ya haath se jodi jodein) — baaki projects
  // par ek khaali column jagah hi khaata.
  const hasDeps = ptFlatten(tasks).some(t => Array.isArray(t.deps) && t.deps.length > 0);
  const BASE_COL_KEYS     = hasDeps
    ? ["toggle","no","name","status","progress","start","end","days","deps","assigned"]
    : ["toggle","no","name","status","progress","start","end","days","assigned"];
  const BASELINE_COL_KEYS = ["blStart","blEnd","slip"];
  const COL_KEYS     = showBaseline ? [...BASE_COL_KEYS, ...BASELINE_COL_KEYS] : BASE_COL_KEYS;
  const COL_LABELS   = {toggle:"", no:"Phase / Code", name:"Task Name", status:"Status", progress:"Progress", start:"Start", end:"End", days:"Days", deps:t("tasks.deps_col"), assigned:"Assigned", blStart:"BL Start", blEnd:"BL End", slip:"Slip"};
  const COL_DEFAULTS = {toggle:26, no:52, name:320, status:85, progress:100, start:82, end:82, days:44, deps:150, assigned:80, blStart:82, blEnd:82, slip:64};
  const COL_RESIZABLE= {toggle:false, no:false, name:true, status:true, progress:true, start:true, end:true, days:false, deps:true, assigned:true, blStart:true, blEnd:true, slip:false};
  const COL_MIN = 60, COL_MAX = 600, COL_STORE = "gb_task_col_widths_v1";

  const [colWidths, setColWidths] = useState(()=>{
    try { const s=localStorage.getItem(COL_STORE); if(s) return {...COL_DEFAULTS, ...JSON.parse(s)}; } catch(e){}
    return {...COL_DEFAULTS};
  });
  const GRID_TEMPLATE = COL_KEYS.map(k => (colWidths[k]||COL_DEFAULTS[k]) + "px").join(" ");
  const isCustomWidths = COL_KEYS.some(k => colWidths[k] !== COL_DEFAULTS[k]);

  const persistWidths = (w) => { try { localStorage.setItem(COL_STORE, JSON.stringify(w)); } catch(e){} };
  const resetColWidths = () => { setColWidths({...COL_DEFAULTS}); persistWidths({...COL_DEFAULTS}); };

  const startResize = (colKey) => (e) => {
    e.preventDefault(); e.stopPropagation();
    const startX = e.clientX;
    const startW = colWidths[colKey] || COL_DEFAULTS[colKey];
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    let latest = startW;
    const onMove = (ev) => {
      const delta = ev.clientX - startX;
      latest = Math.max(COL_MIN, Math.min(COL_MAX, startW + delta));
      setColWidths(prev => ({...prev, [colKey]: latest}));
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setColWidths(prev => { const next = {...prev, [colKey]: latest}; persistWidths(next); return next; });
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  useEffect(() => {
    if (!projectId) { setLoading(false); return; }
    api.get("/tasks?project_id=" + projectId).then(r => {
      if (r.success) {
        // Build tree from flat list — exclude todo rows (task_no starts with TODO-)
        const flat = (r.data || []).filter(t => !String(t.task_no || "").startsWith("TODO-"));
        const map = {};
        flat.forEach((t, idx) => {
          t.children = [];
          t.id = Number(t.id);
          t.no = t.task_no || String(t.id); // fallback: DB id if task_no missing
          t.baseStart = t.base_start;
          t.baseEnd = t.base_end;
          t.actualStart = t.actual_start;
          t.actualEnd = t.actual_end;
          t.originalStart         = t.original_start;
          t.originalEnd           = t.original_end;
          t.currentBaselineStart  = t.current_baseline_start;
          t.currentBaselineEnd    = t.current_baseline_end;
          t.dhyanRakhen = t.dhyan_rakhen;
          t.lastUpdate = t.last_update;
          t.assignee = t.assignee_name || t.assigned_to || "";
          t.serial = idx + 1;
          map[t.id] = t;
        });
        const roots = [];
        flat.forEach(t => {
          if (t.parent_id && map[t.parent_id]) map[t.parent_id].children.push(t);
          else roots.push(t);
        });
        setTasks(roots);
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [projectId]);
  // ── Kaam kisko dena hai: project se judi team ───────────────────
  // Ye wahi log hain jo Project Settings > Team me jude hain
  // (user_project_access — wahi list jo tay karti hai kaun ye site dekh
  // sakta hai). Kisi project par team abhi jodi na ho to poori company ke
  // log dikhate hain, warna dropdown khaali reh jaata aur kaam kisi ko
  // diya hi nahi ja sakta.
  const [team,setTeam] = useState([]);
  useEffect(() => {
    if (!projectId) { setTeam([]); return; }
    let dead = false;
    api.get("/projects/" + projectId + "/team").then(r => {
      if (dead) return;
      const list = (r && r.success && r.data) || [];
      if (list.length) { setTeam(list); return; }
      return api.get("/projects/team-members").then(r2 => {
        if (!dead && r2 && r2.success) setTeam(r2.data || []);
      });
    }).catch(() => {});
    return () => { dead = true; };
  }, [projectId]);

  const [view,setView]       = useState("list");
  const [collapsed,setCollapsed] = useState({});
  const [fCat,setFCat]       = useState("All");
  const [fStatus,setFStatus] = useState("All");
  const [fTag,setFTag]       = useState("All");
  const [fAssignee,setFAssignee] = useState("All");
  const [fDelayed,setFDelayed]   = useState(false);
  const [fAsSchedule,setFAsSchedule] = useState(false);   // flat chronological sort view
  const [fToday,setFToday]           = useState(false);    // show only today's tasks
  const [fPhase,setFPhase]           = useState("All");    // root-task (phase) filter — mobile filter sheet
  const [fDateFrom,setFDateFrom]     = useState("");       // unified date range — from
  const [fDateTo,setFDateTo]         = useState("");       // unified date range — to
  const [showFilters,setShowFilters] = useState(false);
  const [savedFilters,setSavedFilters] = useState([
    {name:"Civil Ongoing",  f:{fCat:"Civil",fStatus:"Ongoing",fAssignee:"All",fDelayed:false,fAsSchedule:false,fToday:false,fDateFrom:"",fDateTo:""}},
    {name:"My Delayed",     f:{fCat:"All",fStatus:"All",fAssignee:"All",fDelayed:true, fAsSchedule:false,fToday:false,fDateFrom:"",fDateTo:""}},
    {name:"Today Schedule", f:{fCat:"All",fStatus:"All",fAssignee:"All",fDelayed:false,fAsSchedule:true, fToday:true, fDateFrom:"",fDateTo:""}},
  ]);
  const [filterSaveName,setFilterSaveName] = useState("");
  const [lastUsedFilter,setLastUsedFilter] = useState(null);
  const [levelFilter,setLevelFilter] = useState("All");
  const [ganttScale,setGanttScale]   = useState("month");
  const [ganttRange,setGanttRange]   = useState({from:"",to:""});
  const [infoTask,setInfoTask]       = useState(null);
  const [contextMenu,setContextMenu] = useState(null); // {x,y,task}
  const [dhyanTask,setDhyanTask]     = useState(null);
  const [pendingTask,setPendingTask] = useState(null);
  const [openTask,setOpenTask]       = useState(null);
  const [editTask,setEditTask]       = useState(null);
  const [overrideTask,setOverrideTask] = useState(null); // parent whose rollup is being pinned
  // Weightage: project ka default tareeka + khula hua dialog ({task} — task null = project)
  const [projWeight,setProjWeight] = useState({project_mode:"days",project_used:null});
  const [weightFor,setWeightFor]   = useState(null);
  const loadProjWeight = useCallback(()=>{
    if(!projectId) return;
    api.get("/tasks/weights?project_id="+projectId).then(r=>{ if(r?.success&&r.data) setProjWeight(r.data); }).catch(()=>{});
  },[projectId]);
  useEffect(()=>{ loadProjWeight(); },[loadProjWeight]);
  const [addParent,setAddParent]     = useState(null);
  const [showAdd,setShowAdd]         = useState(false);
  const [depSearch,setDepSearch]     = useState("");
  const [cascadePreview,setCascadePreview]   = useState(null); // P2e: {taskId,base_start,base_end,changed,affected}
  const [cascadeApplying,setCascadeApplying] = useState(false);
  const [reasonMenu,setReasonMenu] = useState(null); // P4: {x,y,task}
  // ── Gantt: quick dep remove + cascade fix callbacks ────────────
  // Jod ka ek hi sach server ki edge table (TSK-16): pehle ye PUT se sirf
  // `dependencies` JSON badalte the — teer gayab hota par re-plan edge maan kar
  // kaam phir bhi khiskata tha, aur chakkar ki jaanch bhi nahi hoti thi.
  const ganttRemoveDep = async (taskId, depId) => {
    const tk = allFlat.find(x=>x.id===Number(taskId));
    if(!tk) return;
    const r = await api.del(`/tasks/${taskId}/deps/${depId}`);
    if (r && r.success === false) window.toast?.error?.(r.message || t("tasks.save_nahi_hua"));
    await refetchTasks();
  };
  const ganttAddDep = async (taskId, depId) => {
    const tk = allFlat.find(x=>x.id===Number(taskId));
    if(!tk) return;
    if((tk.deps||[]).some(d=>Number(d.id)===Number(depId))) return;
    const r = await api.post(`/tasks/${taskId}/deps`, { predecessor_task_id: Number(depId), dep_type: "FS", lag_days: 0 });
    if (r && r.success === false) window.toast?.error?.(r.message || t("tasks.save_nahi_hua"));
    await refetchTasks();
  };
  const ganttCascadeFix = async (taskId, newStart) => {
    if(!newStart) return;
    setCascadeApplying(true);
    try {
      const r = await api.post("/tasks/"+taskId+"/reschedule", {base_start:newStart, base_end:null, mode:"apply"});
      if(r.success) await refetchTasks();
    } catch(_){}
    setCascadeApplying(false);
  };

  const setDelayReason = async (task, key) => {
    setReasonMenu(null);
    try { await api.put("/tasks/"+task.id, { delay_reason: key || "" }); } catch(_){}
    setTasks(updateInTree(tasks, task.id, { delay_reason: key || null }));
  };
  // P5: CPM data (critical path + slack) for the Gantt — fetched from the
  // verified backend engine when the Gantt view is open.
  const [cpmData,setCpmData] = useState(null); // {id: {is_critical, slack}}

  const allFlat = ptFlatten(tasks);
  const TEAM_PT = [...new Set(allFlat.map(t=>t.assignee).filter(Boolean))];
  const phaseCodeMap = ptPhaseCodes(tasks); // id -> {code, phaseColor, phaseName, isPhase}
  // Har task ke bhai-behen me pehla / aakhri hai ya nahi — ↑ ↓ button disable karne ke liye
  // (server pehle-se-upar / aakhri-se-neeche pe 400 deta hai; yahan pehle hi rok dete hain)
  const sibEdge = {};
  (function walkSib(list){ list.forEach((x,i)=>{ sibEdge[x.id]={first:i===0,last:i===list.length-1}; if(x.children?.length) walkSib(x.children); }); })(tasks);

  // ── Level filter metadata ─────────────────────────────────────
  // Count tasks at each depth by walking the tree recursively (ptFlatten
  // does NOT set .level, so we compute depth here directly from the tree).
  // Choosing "L N" shows all tasks from root down to depth N (cumulative).
  const levelMeta = (()=>{
    const depthCounts = {};  // depth (0-indexed) → count at that depth
    function walkDepth(list, depth){
      list.forEach(t=>{
        depthCounts[depth] = (depthCounts[depth]||0)+1;
        if(t.children?.length) walkDepth(t.children, depth+1);
      });
    }
    walkDepth(tasks, 0);
    const maxD = Math.min(6, Math.max(0, ...Object.keys(depthCounts).map(Number)));
    const DEPTH_LABELS = ["Phase","Package","Activity","Sub-Activity","Step","Detail","Micro"];
    // cumulative count: tasks visible when user selects "up to level d+1"
    let cum = 0;
    const levels = [];
    for (let d = 0; d <= maxD; d++) {
      cum += (depthCounts[d]||0);
      levels.push({ depth:d, label: DEPTH_LABELS[d]||`L${d+1}`, count: depthCounts[d]||0, cumCount: cum });
    }
    return { levels, maxD };
  })();

  // P5: fetch CPM (critical path + slack) when Gantt is shown / structure changes
  useEffect(()=>{
    if(view!=="gantt"||!projectId){ return; }
    let cancelled=false;
    api.get("/tasks/cpm?project_id="+projectId).then(r=>{
      if(cancelled||!r.success) return;
      const m={}; (r.data?.tasks||[]).forEach(t=>{ m[t.id]={is_critical:t.is_critical,slack:t.slack}; });
      setCpmData({ map:m, critical_path:r.data?.project?.critical_path||[] });
    }).catch(()=>{});
    return ()=>{ cancelled=true; };
  },[view,projectId,allFlat.length]);

  // Reload the full task tree from backend (used after cascade reschedule etc).
  const refetchTasks = async () => {
    const r = await api.get("/tasks?project_id=" + projectId);
    if (!r.success) return;
    const flat = (r.data || []).filter(t => !String(t.task_no || "").startsWith("TODO-"));
    const map = {};
    flat.forEach((t, idx) => {
      t.children=[]; t.id=Number(t.id); t.no=t.task_no||String(t.id);
      t.baseStart=t.base_start; t.baseEnd=t.base_end;
      t.originalStart=t.original_start; t.originalEnd=t.original_end;
      t.currentBaselineStart=t.current_baseline_start; t.currentBaselineEnd=t.current_baseline_end;
      t.actualStart=t.actual_start; t.actualEnd=t.actual_end;
      t.dhyanRakhen=t.dhyan_rakhen; t.lastUpdate=t.last_update;
      t.assignee=t.assignee_name||t.assigned_to||""; t.serial=idx+1;
      map[t.id]=t;
    });
    const roots=[];
    flat.forEach(t => { if(t.parent_id&&map[t.parent_id]) map[t.parent_id].children.push(t); else roots.push(t); });
    setTasks(roots);
  };

  // Apply a saved filter
  const applyFilter=(f)=>{
    setFCat(f.fCat||"All");setFStatus(f.fStatus||"All");
    setFTag(f.fTag||"All");setFAssignee(f.fAssignee||"All");
    setFDelayed(f.fDelayed||false);setFAsSchedule(f.fAsSchedule||false);
    setFToday(f.fToday||false);setFDateFrom(f.fDateFrom||"");setFDateTo(f.fDateTo||"");
    setLastUsedFilter(f);
  };
  const saveCurrentFilter=()=>{
    if(!filterSaveName.trim()) return;
    const f={fCat,fStatus,fTag,fAssignee,fDelayed,fAsSchedule,fToday,fDateFrom,fDateTo};
    setSavedFilters(p=>[{name:filterSaveName,f},...p.filter(x=>x.name!==filterSaveName)]);
    setLastUsedFilter(f);
    setFilterSaveName("");
  };

  // Scheduled start from dependencies
  function getSchedStart(t){
    if(!t.dependencies?.length) return t.baseStart;
    let latest=null;
    t.dependencies.forEach(depId=>{
      const dep=allFlat.find(x=>x.id===depId);
      if(!dep) return;
      const candidate=dep.baseEnd||dep.baseStart;
      if(!latest||new Date(candidate)>new Date(latest)) latest=candidate;
    });
    return latest||t.baseStart;
  }

  function applyFilters(list,rootPhase){
    return list.map(t=>{
      const thisPhase=rootPhase!==undefined?rootPhase:t.name;
      const ch=t.children?applyFilters(t.children,thisPhase):[];
      const mPhase=fPhase==="All"||thisPhase===fPhase;
      const mCat=fCat==="All"||t.category===fCat;
      const mSt=fStatus==="All"||t.status===fStatus;
      const mTag=fTag==="All"||t.tag===fTag;
      const mAs=fAssignee==="All"||t.assignee===fAssignee;
      const mDel=!fDelayed||ptDelayDays(t)>0;
      // Today filter: task's planned range covers today
      let mToday=true;
      if(fToday){
        const tod=todayISO();   // apni ghadi ka din — UTC raat 12–5:30 IST me kal deta tha (TSK-22)
        const bs=t.baseStart, be=t.baseEnd;
        mToday=bs&&be?(bs<=tod&&tod<=be):(bs?bs===tod:false);
      }
      // Date range filter: task overlaps with selected range
      let mDate=true;
      if(fDateFrom||fDateTo){
        const bs=t.baseStart, be=t.baseEnd||t.baseStart;
        mDate=bs?((!fDateFrom||be>=fDateFrom)&&(!fDateTo||bs<=fDateTo)):false;
      }
      const self=mPhase&&mCat&&mSt&&mTag&&mAs&&mDel&&mToday&&mDate;
      if(self||ch.length>0) return{...t,children:ch};
      return null;
    }).filter(Boolean);
  }
  // Har row ka tukda = uska sabse paas ka POORVAJ jispar line judi hai.
  // Ped me ye indentation se dikh jaata hai; Schedule view chapta hai,
  // wahan yahi batata hai ki row kaunse part ki hai.
  const tukdaOf={};
  (function walkTukda(list,cur){
    (list||[]).forEach(t=>{
      if(cur) tukdaOf[t.id]=cur;
      if(t.children?.length) walkTukda(t.children, t.alignment_id ? t : cur);
    });
  })(tasks,null);

  const filtered=applyFilters(tasks,undefined);
  const flatFiltered=ptFlatten(filtered);
  // Schedule view: all matched tasks flattened + sorted by baseStart
  const scheduleFlat = fAsSchedule
    ? [...flatFiltered].filter(t=>t.baseStart).sort((a,b)=>a.baseStart.localeCompare(b.baseStart))
    : null;
  const allTags=[...new Set(allFlat.map(t=>t.tag).filter(Boolean))];
  const activeF=[fCat!=="All",fPhase!=="All",fStatus!=="All",fTag!=="All",fAssignee!=="All",fDelayed,fToday,!!(fDateFrom||fDateTo),fAsSchedule].filter(Boolean).length;

  const ongoing=allFlat.filter(t=>t.status==="Ongoing").length;
  const completed=allFlat.filter(t=>t.status==="Completed").length;
  const delayed=allFlat.filter(t=>ptDelayDays(t)>0).length;
  const dhyanCount=allFlat.filter(t=>t.dhyanRakhen).length;
  const [showTaskIssues,setShowTaskIssues]=useState(false);
  const [taskIssues,setTaskIssues]=useState([]);
  const [taskIssuesLoading,setTaskIssuesLoading]=useState(false);
  const [taskIssueFilter,setTaskIssueFilter]=useState("Open");

  const loadTaskIssues=()=>{
    setTaskIssuesLoading(true);
    api.get("/tasks/all-issues?project_id="+projectId).then(r=>{
      if(r.success) setTaskIssues(r.data||[]);
      setTaskIssuesLoading(false);
    }).catch(()=>setTaskIssuesLoading(false));
  };
  useEffect(()=>{ if(projectId) loadTaskIssues(); },[projectId]);

  const toggleCollapse=(id)=>{setCollapsed(p=>({...p,[id]:!p[id]}));setLevelFilter("custom");};
  // Level dropdown = "collapse to this level" preset; per-row toggles still drill in afterwards
  const applyLevel=(val)=>{
    setLevelFilter(val);
    if(val==="All") return setCollapsed({});
    if(val==="custom") return;
    const maxVisible=parseInt(val,10)-1;   // deepest depth kept open
    const c={};
    (function walk(list,d){ list.forEach(t=>{ if(t.children?.length){ if(d>=maxVisible) c[t.id]=true; walk(t.children,d+1); } }); })(tasks,0);
    setCollapsed(c);
  };

  const handleOpen=(t)=>{
    if(t.dhyanRakhen){setPendingTask(t);setDhyanTask(t);}
    else setOpenTask(t);
  };

  // Move task up/down within siblings — server hi isi parent ke bhai-behen me
  // jagah badalta hai (POST /tasks/:id/move). Pehle yahan chapti list ka agla
  // row (kisi aur parent ka bhi) chun kar PUT {sort_order} jaata tha, jise PUT
  // leta hi nahi tha — order kabhi nahi badla (TSK-23).
  const moveTask = async (taskId, dir) => {
    const mv = await api.post("/tasks/" + taskId + "/move", { dir });
    if (!mv || mv.success === false) { window.toast?.error?.((mv && mv.message) || t("tasks.save_nahi_hua")); return; }
    // Reload
    const r = await api.get("/tasks?project_id=" + projectId);
    if (r.success) {
      const fl = (r.data || []).filter(t => !String(t.task_no || "").startsWith("TODO-")); const map = {};
      fl.forEach((t,i) => { t.children=[]; t.id=Number(t.id); t.no=t.task_no||String(t.id); t.baseStart=t.base_start; t.baseEnd=t.base_end; t.actualStart=t.actual_start; t.actualEnd=t.actual_end; t.dhyanRakhen=t.dhyan_rakhen; t.lastUpdate=t.last_update; t.assignee=t.assignee_name||t.assigned_to||""; t.serial=i+1; map[t.id]=t; });
      const roots=[]; fl.forEach(t => { if(t.parent_id&&map[t.parent_id]) map[t.parent_id].children.push(t); else roots.push(t); });
      setTasks(roots);
    }
  };

  function updateInTree(list,id,upd){
    return list.map(t=>{
      if(t.id===id) return{...t,...upd,lastUpdate:todayISO()};
      return{...t,children:updateInTree(t.children||[],id,upd)};
    });
  }

  const STATUS_C={"Completed":{c:T.grn,bg:T.grnL,brd:T.grnM},"Ongoing":{c:T.blu,bg:T.bluL,brd:T.bluM},"Not Started":{c:T.slt,bg:T.sltL,brd:T.b2},"Hold":{c:T.amb,bg:T.ambL,brd:T.ambM}};
  const CAT_C={"Civil":{c:T.blu,bg:T.bluL},"Electrical":{c:T.amb,bg:T.ambL},"Plumbing":{c:"#0891B2",bg:"#E0F2FE"},"Finishing":{c:T.pur,bg:T.purL},"Custom":{c:T.slt,bg:T.sltL}};

  // Flatten with depth info for level filter
  function flattenWithDepth(list, depth=0, out=[]) {
    list.forEach(t => { out.push({...t, _depth: depth}); if(t.children?.length) flattenWithDepth(t.children, depth+1, out); });
    return out;
  }

  function renderRow(item, depth=0, sno=[]){
    const hasKids=item.children?.length>0;
    const isOpen = !collapsed[item.id];
    const ss=STATUS_C[item.status]||STATUS_C["Not Started"];
    const delay=ptDelayDays(item);
    const lvlColors=[T.blu,T.grn,T.amb,"#7C3AED","#EC4899","#0891B2","#84CC16"];
    const pcd=phaseCodeMap[item.id]||{};
    const lvl=pcd.phaseColor||lvlColors[Math.min(depth,6)];
    const indent=depth*16;
    const GRID=GRID_TEMPLATE;
    const SEP={borderRight:"1px solid #F1F5F9"};

    // Child rows render INSIDE this wrapper, so a right-click on one bubbles up
    // and lets the ancestor's handler overwrite the menu with its own task.
    // stopPropagation keeps the innermost row — the one actually clicked — as
    // the menu's subject.
    return(
      <div key={item.id} onContextMenu={e=>{e.preventDefault();e.stopPropagation();setContextMenu({x:e.clientX,y:e.clientY,task:item});}} style={{position:"relative"}}>
        <div style={{display:"grid",gridTemplateColumns:GRID,alignItems:"center",height:32,borderBottom:"1px solid #F1F5F9",background:depth===0?"#F8FAFC":"white",transition:"background .1s"}}
          onMouseEnter={e=>{
            e.currentTarget.style.background="#EFF6FF";
            const a=e.currentTarget.querySelector(".tsk-act");
            if(a) a.style.display="flex";
          }}
          onMouseLeave={e=>{
            e.currentTarget.style.background=depth===0?"#F8FAFC":"white";
            const a=e.currentTarget.querySelector(".tsk-act");
            if(a) a.style.display="none";
          }}>

          {/* Toggle */}
          <div onClick={()=>hasKids&&toggleCollapse(item.id)} style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100%",cursor:hasKids?"pointer":"default",...SEP}}>
            {hasKids
              ?<div style={{width:14,height:14,borderRadius:3,background:isOpen?lvl:T.surfaceB,border:"1px solid "+(isOpen?lvl:T.b2),display:"flex",alignItems:"center",justifyContent:"center"}}>
                <svg width={7} height={7} viewBox="0 0 12 12" fill="none" stroke={isOpen?"white":T.t4} strokeWidth={2.5}><path d={isOpen?"M2 4l4 4 4-4":"M4 2l4 4-4 4"}/></svg>
               </div>
              :<div style={{width:5,height:5,borderRadius:"50%",background:lvl}}/>
            }
          </div>

          {/* Phase code pill (B+C: code + colour-by-phase) */}
          <div style={{padding:"0 5px",display:"flex",alignItems:"center",...SEP}} title={pcd.phaseName||""}>
            <span style={{display:"inline-block",fontSize:pcd.isPhase?10:9.5,fontWeight:700,fontFamily:"monospace",letterSpacing:.2,color:"white",background:pcd.phaseColor||"#64748B",padding:pcd.isPhase?"2px 7px":"1.5px 6px",borderRadius:5,whiteSpace:"nowrap",lineHeight:1.4}}>{pcd.code||item.no}</span>
          </div>

          {/* Task Name + hover buttons */}
          <div style={{display:"flex",alignItems:"center",paddingLeft:6+indent,paddingRight:4,overflow:"hidden",...SEP,height:"100%",position:"relative"}}>
            <div onClick={(e)=>{e.stopPropagation();handleOpen(item);}} style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",flex:1,minWidth:0}}>
              {item.dhyanRakhen&&<svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth={2} style={{flexShrink:0}}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>}
              <span style={{fontSize:depth===0?13:12.5,fontWeight:depth===0?600:depth===1?500:400,color:"#1E293B",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{item.name}</span>
              {(()=>{const ch=ptChSuffix(item,alignById); return ch
                ? <span style={{fontSize:10.5,color:T.t4,fontVariantNumeric:"tabular-nums",flexShrink:0,whiteSpace:"nowrap"}}>· {ch}</span>
                : null;})()}
              {item.tag&&<span style={{background:"#FEF3C7",color:"#92400E",fontSize:8,fontWeight:600,padding:"1px 5px",borderRadius:3,flexShrink:0,whiteSpace:"nowrap"}}>{item.tag}</span>}
              {/* N (11 Oct 2026): plan lock ke baad AI Plan "Naya add karo" se juda */}
              {item.added_after_lock_at&&<span title={t("tasks.baad_me_joda_title")} style={{background:"#EEF2FF",color:"#4B45C4",border:"1px solid #C7D2FE",fontSize:8,fontWeight:700,padding:"0px 5px",borderRadius:3,flexShrink:0,whiteSpace:"nowrap"}}>{t("tasks.baad_me_joda",{date:new Date(String(item.added_after_lock_at).replace(" ","T")).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"})})}</span>}
              {delay>0&&<span style={{background:"#FEE2E2",color:"#DC2626",fontSize:8,fontWeight:600,padding:"1px 4px",borderRadius:3,flexShrink:0}}>+{delay}d</span>}
              {(()=>{const fv=ptFinishVar(item);
                if(fv.kind==="late")   return <span style={{background:"#FEE2E2",color:"#DC2626",fontSize:8,fontWeight:700,padding:"1px 5px",borderRadius:3,flexShrink:0}}>{t("tasks.daysd_late", { days: fv.days })}</span>;
                if(fv.kind==="early")  return <span style={{background:"#DCFCE7",color:"#16A34A",fontSize:8,fontWeight:700,padding:"1px 5px",borderRadius:3,flexShrink:0}}>{t("tasks.daysd_early", { days: fv.days })}</span>;
                if(fv.kind==="ontime"&&(item.status==="Completed"||Number(item.progress)===100)) return <span style={{background:"#DCFCE7",color:"#16A34A",fontSize:8,fontWeight:700,padding:"1px 5px",borderRadius:3,flexShrink:0}}>{t("tasks.on_time")}</span>;
                return null;})()}
              {/* P4: delay reason chip — shown on late tasks; click to set/change */}
              {(()=>{const fv=ptFinishVar(item); if(fv.kind!=="late"&&fv.kind!=="running") return null;
                const r=item.delay_reason?PT_REASON_MAP[item.delay_reason]:null;
                return r
                  ? <span onClick={e=>{e.stopPropagation();setReasonMenu({x:e.clientX,y:e.clientY,task:item});}} title={t("tasks.delay_kaaron_badalne_ke_liye_click")} style={{background:r.color,color:"white",fontSize:8,fontWeight:700,padding:"1px 6px",borderRadius:3,flexShrink:0,cursor:"pointer",whiteSpace:"nowrap"}}>{r.label}</span>
                  : <span onClick={e=>{e.stopPropagation();setReasonMenu({x:e.clientX,y:e.clientY,task:item});}} title={t("tasks.delay_ka_kaaron_set_karo")} style={{background:"#FEF3C7",color:"#92400E",border:"1px dashed #F59E0B",fontSize:8,fontWeight:700,padding:"0px 5px",borderRadius:3,flexShrink:0,cursor:"pointer",whiteSpace:"nowrap"}}>{t("tasks.kaaron")}</span>;
              })()}
            </div>
            {/* Buttons on hover */}
            <div className="tsk-act" onClick={e=>e.stopPropagation()} style={{display:"none",alignItems:"center",gap:3,flexShrink:0,paddingLeft:5,background:"linear-gradient(to right,transparent,"+T.bluL+"dd 15%)"}}>
                <button onClick={()=>setInfoTask(infoTask?.id===item.id?null:item)} title={t("tasks.info")}
                  style={{width:22,height:22,borderRadius:4,background:infoTask?.id===item.id?"#FEF3C7":T.surface,border:"1px solid "+(infoTask?.id===item.id?"#FCD34D":T.b1),cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={infoTask?.id===item.id?"#D97706":T.t3} strokeWidth={2}><circle cx={12} cy={12} r={10}/><path d="M12 16v-4M12 8h.01"/></svg>
                </button>
                {canAddTask&&depth<6&&<button onClick={()=>{setAddParent(item);setShowAdd(true);}} title={t("tasks.add_subtask")}
                  style={{width:22,height:22,borderRadius:4,background:T.surface,border:"1px solid "+T.b1,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={T.grn} strokeWidth={2.5}><path d="M12 5v14M5 12h14"/></svg>
                </button>}
                {canEditTask&&["up","down"].map(dir=>{
                  const off=dir==="up"?sibEdge[item.id]?.first:sibEdge[item.id]?.last;
                  return <button key={dir} disabled={!!off} onClick={()=>moveTask(item.id,dir)} title={t(dir==="up"?"tasks.move_up":"tasks.move_down")}
                    style={{width:22,height:22,borderRadius:4,background:T.surface,border:"1px solid "+T.b1,cursor:off?"not-allowed":"pointer",opacity:off?.35:1,display:"flex",alignItems:"center",justifyContent:"center",padding:0}}>
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={T.t3} strokeWidth={2.5}><path d={dir==="up"?"M5 15l7-7 7 7":"M19 9l-7 7-7-7"}/></svg>
                  </button>;
                })}
                {canEditTask&&<button onClick={()=>setEditTask(item)} title={t("common.edit_2")}
                  style={{width:22,height:22,borderRadius:4,background:T.surface,border:"1px solid "+T.b1,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={T.blu} strokeWidth={2}><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>}
            </div>
          </div>

          {/* Status */}
          <div style={{padding:"0 6px",...SEP,display:"flex",alignItems:"center",height:"100%"}}>
            <span style={{background:ss.bg,color:ss.c,fontSize:9.5,fontWeight:600,padding:"2px 8px",borderRadius:4,whiteSpace:"nowrap",border:"1px solid "+ss.brd}}>{item.status}</span>
          </div>

          {/* Progress — parents show a rolled-up value; "M" marks a pinned override */}
          <div style={{padding:"0 8px",...SEP,display:"flex",flexDirection:"column",justifyContent:"center",height:"100%"}}
            title={hasKids?(ptIsOverridden(item)?ptOverrideTitle(item):ptWeightTitle(item,projWeight.project_mode)):""}>
            <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:3}}>
              <div style={{flex:1,height:4,background:"#E2E8F0",borderRadius:2,overflow:"hidden"}}>
                <div style={{height:"100%",width:item.progress+"%",background:item.progress===100?"#10B981":item.progress>0?"#3B82F6":"#E2E8F0",borderRadius:2,transition:"width .3s"}}/>
              </div>
              {hasKids&&ptIsOverridden(item)&&(
                <span style={{fontSize:8,fontWeight:800,padding:"1px 3px",borderRadius:3,flexShrink:0,lineHeight:1.3,
                  background:ptOverrideDrift(item)>10?"#FEF3C7":"#EEF2FF",
                  color:ptOverrideDrift(item)>10?"#B45309":"#4B45C4"}}>M</span>
              )}
              <span style={{fontSize:10,fontWeight:600,color:item.progress===100?"#10B981":item.progress>0?"#3B82F6":"#94A3B8",flexShrink:0,minWidth:24,textAlign:"right"}}>{item.progress}%</span>
            </div>
            {Number(item.scope_qty)>0&&(
              <div style={{fontSize:8.5,color:"#94A3B8",textAlign:"right",lineHeight:1,fontVariantNumeric:"tabular-nums"}}>
                {Math.round(Number(item.done_qty)||0)}/{Math.round(Number(item.scope_qty))}{item.unit?" "+item.unit:""}
              </div>
            )}
          </div>

          {/* Start — click opens date picker (locked → read-only) */}
          <div style={{padding:"0 6px",...SEP,display:"flex",alignItems:"center",height:"100%",cursor:canEditSchedule?"pointer":"default",position:"relative"}}
            onClick={e=>{if(!canEditSchedule)return;e.stopPropagation();const inp=e.currentTarget.querySelector("input");inp&&inp.showPicker&&inp.showPicker();}}>
            <span style={{fontSize:10,color:T.t3,whiteSpace:"nowrap",pointerEvents:"none"}}>{fmtDate(item.baseStart)||"—"}</span>
            {canEditSchedule && <input type="date" defaultValue={item.baseStart||""}
              style={{position:"absolute",inset:0,opacity:0,cursor:"pointer",width:"100%"}}
              onChange={async e=>{
                const v=e.target.value;
                await api.put("/tasks/"+item.id,{base_start:v});
                setTasks(updateInTree(tasks,item.id,{baseStart:v}));
              }}
              onClick={e=>e.stopPropagation()}/>}
          </div>

          {/* End — click opens date picker (locked → read-only) */}
          <div style={{padding:"0 6px",...SEP,display:"flex",alignItems:"center",height:"100%",cursor:canEditSchedule?"pointer":"default",position:"relative"}}
            onClick={e=>{if(!canEditSchedule)return;e.stopPropagation();const inp=e.currentTarget.querySelector("input");inp&&inp.showPicker&&inp.showPicker();}}>
            <span style={{fontSize:10,color:delay>0?T.red:T.t3,fontWeight:delay>0?700:400,whiteSpace:"nowrap",pointerEvents:"none"}}>{fmtDate(item.baseEnd)||"—"}</span>
            {canEditSchedule && <input type="date" defaultValue={item.baseEnd||""}
              style={{position:"absolute",inset:0,opacity:0,cursor:"pointer",width:"100%"}}
              onChange={async e=>{
                const v=e.target.value;
                await api.put("/tasks/"+item.id,{base_end:v});
                setTasks(updateInTree(tasks,item.id,{baseEnd:v}));
                // P2: if dependents exist, offer to cascade the shift
                const hasDependents = allFlat.some(x => (x.dependencies||[]).map(Number).includes(Number(item.id)));
                if (v && hasDependents) {
                  try {
                    const pv = await api.post(`/tasks/${item.id}/reschedule`, { base_start:item.baseStart||null, base_end:v, mode:"preview" });
                    if (pv.success && pv.data?.affected?.length) setCascadePreview({ taskId:item.id, base_start:item.baseStart||null, base_end:v, changed:pv.data.changed, affected:pv.data.affected });
                  } catch(_){}
                }
              }}
              onClick={e=>e.stopPropagation()}/>}
          </div>

          {/* Days */}
          <div style={{padding:"0 4px",...SEP,display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>
            {(()=>{const d=item.duration>0?item.duration:(item.baseStart&&item.baseEnd?Math.round((new Date(item.baseEnd)-new Date(item.baseStart))/86400000)+1:0);return <span style={{fontSize:10,color:"#94A3B8",fontWeight:d>0?500:400}}>{d>0?d+"d":"—"}</span>;})()}
          </div>

          {/* Depends on — "PRE-03 baad +1d; GRO-12 saath". Pin = tareekh aadmi ne khud lagayi. */}
          {hasDeps && (
            <div style={{padding:"0 6px",...SEP,display:"flex",alignItems:"center",gap:4,height:"100%",overflow:"hidden"}}
              title={(item.deps||[]).map(d=>{const c=phaseCodeMap[d.id]?.code||d.task_no||"?";return c+" "+(d.dep_type==="SS"?t("tasks.dep_ss_short"):t("tasks.dep_fs_short"))+(d.lag_days>0?" +"+d.lag_days+"d":"")+" — "+(d.name||"");}).join("\n")}>
              {Number(item.date_manual)===1&&<span title={t("tasks.date_manual_title")} style={{flexShrink:0,display:"inline-flex",alignItems:"center",color:T.ind}}>
                <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M12 17v5M5 9l7-7 7 7-3 1-1 7H9l-1-7-3-1z"/></svg></span>}
              {(item.deps||[]).length===0
                ? <span style={{fontSize:10,color:"#CBD5E1"}}>—</span>
                : <span style={{fontSize:10,color:"#475569",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",fontFamily:"monospace"}}>
                    {(item.deps||[]).map((d,i)=>{const c=phaseCodeMap[d.id]?.code||d.task_no||"?";
                      return <span key={d.id+"_"+i}>{i>0&&<span style={{color:"#CBD5E1"}}>; </span>}{c}<span style={{color:d.dep_type==="SS"?T.ind:"#94A3B8",fontFamily:"'Segoe UI',sans-serif"}}> {d.dep_type==="SS"?t("tasks.dep_ss_short"):t("tasks.dep_fs_short")}</span>{d.lag_days>0&&<span style={{color:"#94A3B8"}}> +{d.lag_days}d</span>}</span>;})}
                  </span>}
            </div>
          )}

          {/* Assigned */}
          <div style={{padding:"0 6px",display:"flex",alignItems:"center",height:"100%",...(showBaseline?SEP:{})}}>
            <span style={{fontSize:10,color:"#475569",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{(item.assignee||"").split(" ")[0]||"—"}</span>
          </div>

          {/* Baseline columns (toggleable) */}
          {showBaseline && (()=>{
            const blS = item.current_baseline_start || item.currentBaselineStart;
            const blE = item.current_baseline_end   || item.currentBaselineEnd;
            const slip = (blE && item.baseEnd) ? Math.round((new Date(item.baseEnd) - new Date(blE)) / 86400000) : null;
            return (
              <>
                <div style={{padding:"0 6px",...SEP,display:"flex",alignItems:"center",height:"100%"}}>
                  <span style={{fontSize:10,color:"#64748B",whiteSpace:"nowrap"}}>{fmtDate(blS)||"—"}</span>
                </div>
                <div style={{padding:"0 6px",...SEP,display:"flex",alignItems:"center",height:"100%"}}>
                  <span style={{fontSize:10,color:"#64748B",whiteSpace:"nowrap"}}>{fmtDate(blE)||"—"}</span>
                </div>
                <div style={{padding:"0 4px",display:"flex",alignItems:"center",justifyContent:"center",height:"100%"}}>
                  {slip===null ? <span style={{fontSize:10,color:"#CBD5E1"}}>—</span>
                    : <span style={{fontSize:10,fontWeight:700,color:slip>0?T.red:slip<0?T.grn:T.t3}}>{slip>0?`+${slip}d`:slip<0?`${slip}d`:"0"}</span>}
                </div>
              </>
            );
          })()}
        </div>

        {/* Info panel */}
        {infoTask?.id===item.id&&(
          <div style={{padding:"10px 18px",background:"#FFFBEB",borderBottom:"1px solid #FDE68A",borderLeft:"3px solid "+lvl,display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
            {[
              {l:t("common.code"),v:pcd.code||item.no||"—"},{l:t("tasks.phase"),v:pcd.phaseName||"—"},
              {l:t("common.category"),v:item.category||"—"},{l:t("common.status"),v:item.status||"—"},
              {l:t("common.progress"),v:(item.progress||0)+"%"},{l:t("crm.assigned"),v:item.assignee||"—"},
              {l:t("common.start"),v:fmtDate(item.baseStart)},{l:t("tasks.end"),v:fmtDate(item.baseEnd)},
              {l:t("tasks.duration"),v:item.duration>0?item.duration+"d":"—"},{l:t("tasks.tag"),v:item.tag||"—"},
              {l:t("tasks.last_update"),v:fmtDate(item.lastUpdate)},{l:t("tasks.dhyan_alert"),v:item.dhyanRakhen?"Yes":"No"},
            ].map(({l,v})=>(
              <div key={l}>
                <div style={{fontSize:9,fontWeight:700,color:"#92400E",textTransform:"uppercase",letterSpacing:".3px",marginBottom:1}}>{l}</div>
                <div style={{fontSize:12,fontWeight:600,color:"#1C1917"}}>{v}</div>
              </div>
            ))}
          </div>
        )}
        {hasKids&&isOpen&&item.children.map(ch=>renderRow(ch,depth+1))}
      </div>
    );
  }

  // ── Baseline metrics (computed from tasks flat) ─────────────
  const blMetrics = (()=>{
    if (!baselineStatus?.is_set) return null;
    let withBL=0, onTime=0, slipSum=0, origSum=0, origCnt=0;
    allFlat.forEach(t=>{
      if (t.currentBaselineEnd) {
        withBL++;
        if (t.baseEnd) {
          const diff = Math.round((new Date(t.baseEnd) - new Date(t.currentBaselineEnd))/86400000);
          slipSum += diff;
          if (diff <= 0) onTime++;
        }
      }
      if (t.originalEnd && t.baseEnd) {
        const d = Math.round((new Date(t.baseEnd) - new Date(t.originalEnd))/86400000);
        origSum += d;
        origCnt++;
      }
    });
    return {
      onTimePct: withBL>0 ? Math.round(onTime/withBL*100) : 0,
      avgSlip:   withBL>0 ? (slipSum/withBL).toFixed(1) : "0",
      origDelay: origCnt>0 ? Math.round(origSum/origCnt) : 0,
      version: baselineStatus.current?.version || 0,
    };
  })();

  // ── P3+P4: execution-delay insight (ACTUAL dates) + delay-by-reason ──
  const delayInsight = (()=>{
    let doneLate=0, doneEarly=0, doneOnTime=0, running=0, slipSum=0, slipCnt=0;
    let worst=null, lateNoReason=0;
    const byReason={}; // key -> {count, days}
    allFlat.forEach(t=>{
      const fv=ptFinishVar(t);
      if(fv.kind==="late"){ doneLate++; slipSum+=fv.days; slipCnt++; if(!worst||fv.days>worst.days) worst={...fv,t}; }
      else if(fv.kind==="early"){ doneEarly++; slipSum-=fv.days; slipCnt++; }
      else if(fv.kind==="ontime" && (t.status==="Completed"||Number(t.progress)===100)) doneOnTime++;
      else if(fv.kind==="running"){ running++; if(!worst||fv.days>worst.days) worst={...fv,t}; }
      // delay-by-reason (over late + running tasks)
      if(fv.kind==="late"||fv.kind==="running"){
        if(t.delay_reason && PT_REASON_MAP[t.delay_reason]){ const k=t.delay_reason; byReason[k]=byReason[k]||{count:0,days:0}; byReason[k].count++; byReason[k].days+=fv.days; }
        else lateNoReason++;
      }
    });
    const reasonRows = Object.entries(byReason)
      .map(([k,v])=>({ key:k, ...PT_REASON_MAP[k], ...v }))
      .sort((a,b)=>b.days-a.days);
    const hasData = (doneLate+doneEarly+doneOnTime+running)>0;
    const anyActual = allFlat.some(t=>t.actualStart||t.actualEnd);
    return { doneLate, doneEarly, doneOnTime, running, avgSlip: slipCnt?Math.round(slipSum/slipCnt):0, worst, hasData, anyActual, reasonRows, lateNoReason };
  })();

  return(
    <div style={{padding:"14px 18px",fontFamily:"'Segoe UI',sans-serif"}}>

      {/* Schedule lifecycle: Estimate → Plan Locked → Started */}
      <ScheduleLifecycleStrip
        proj={proj} isAdmin={canPlanLock} canUnlock={coAdmin && can("Projects","edit")}
        onSetStart={()=>setStartModal({mode:"anchor"})}
        onLockPlan={lockPlan} onUnlockPlan={unlockPlan}
        onLockStart={()=>setStartModal({mode:"lock"})} onUnlockStart={unlockStart}
      />

      {/* Start-date modal (anchor in estimate / lock on green flag) */}
      {startModal && <StartDateModal
        mode={startModal.mode} projectId={projectId}
        currentStart={proj?.start_date}
        phaseList={tasks.map(t=>({id:t.id, name:t.name, baseStart:t.baseStart}))}
        onClose={()=>setStartModal(null)}
        onDone={async()=>{ setStartModal(null); await loadProj(); await refetchTasks(); }}
      />}

      {/* Baseline Strip */}
      <BaselineStrip
        status={baselineStatus}
        showCols={showBaseline}
        onToggleCols={toggleShowBaseline}
        onSet={()=>setShowRebaseModal("set")}
        onRebaseline={()=>setShowRebaseModal("rebaseline")}
        onHistory={()=>setShowBaselineHistory(true)}
      />

      {/* Stats row */}
      <div style={{display:"grid",gridTemplateColumns:blMetrics?"repeat(8,1fr)":"repeat(5,1fr)",gap:9,marginBottom:12}}>
        {[
          {l:t("tasks.total_tasks"),v:allFlat.length,c:T.slt},
          {l:t("projects.ongoing"),v:ongoing,c:T.blu},
          {l:t("common.completed"),v:completed,c:T.grn},
          {l:t("tasks.delayed"),v:delayed,c:delayed>0?T.red:T.grn},
        ].map((s,i)=>(
          <div key={i} style={{padding:"9px 12px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:7,borderTop:`3px solid ${s.c}`}}>
            <div style={{fontSize:9,color:T.t3,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:2}}>{s.l}</div>
            <div style={{fontSize:18,fontWeight:700,color:s.c}}>{s.v}</div>
          </div>
        ))}
        {/* Open Issues — clickable card */}
        <div onClick={()=>{setShowTaskIssues(true);loadTaskIssues();}}
          style={{padding:"9px 12px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:7,borderTop:`3px solid ${T.red}`,cursor:"pointer",transition:"box-shadow .15s"}}
          onMouseEnter={e=>e.currentTarget.style.boxShadow="0 3px 12px rgba(220,38,38,.15)"}
          onMouseLeave={e=>e.currentTarget.style.boxShadow="none"}>
          <div style={{fontSize:9,color:T.red,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:2}}>{t("projects.open_issues")}</div>
          <div style={{fontSize:18,fontWeight:700,color:T.red}}>{taskIssues.filter(i=>i.status==="Open"||i.status==="In Progress").length||0}</div>
        </div>

        {/* Baseline metrics — only when baseline is set */}
        {blMetrics && <>
          <div style={{padding:"9px 12px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:7,borderTop:`3px solid #7C3AED`}}>
            <div style={{fontSize:9,color:T.t3,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:2}}>{t("tasks.on_time_vversion", { version: blMetrics.version })}</div>
            <div style={{fontSize:18,fontWeight:700,color:blMetrics.onTimePct>=80?T.grn:blMetrics.onTimePct>=50?T.amb:T.red}}>{blMetrics.onTimePct}%</div>
          </div>
          <div style={{padding:"9px 12px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:7,borderTop:`3px solid #7C3AED`}}>
            <div style={{fontSize:9,color:T.t3,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:2}}>{t("tasks.avg_slip")}</div>
            <div style={{fontSize:18,fontWeight:700,color:parseFloat(blMetrics.avgSlip)>0?T.red:T.grn}}>{parseFloat(blMetrics.avgSlip)>0?"+":""}{blMetrics.avgSlip}d</div>
          </div>
          <div style={{padding:"9px 12px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:7,borderTop:`3px solid #EC4899`}}>
            <div style={{fontSize:9,color:T.t3,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:2}}>{t("tasks.original_delay_v1")}</div>
            <div style={{fontSize:18,fontWeight:700,color:blMetrics.origDelay>0?T.red:T.grn}}>{blMetrics.origDelay>0?"+":""}{blMetrics.origDelay}d</div>
          </div>
        </>}
      </div>

      {/* P3: Delay Insight banner — plain-language schedule health */}
      {delayInsight.hasData && (delayInsight.doneLate>0 || delayInsight.running>0) ? (
        <div style={{display:"flex",alignItems:"flex-start",gap:10,padding:"10px 14px",marginBottom:12,background:"#FFF7ED",border:"1px solid #FED7AA",borderLeft:"4px solid #EA580C",borderRadius:8}}>
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#EA580C" strokeWidth={2} style={{flexShrink:0,marginTop:1}}><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:12.5,color:"#7C2D12",lineHeight:1.5}}>
              <b>{t("tasks.schedule_alert")}</b>
              {delayInsight.doneLate>0 && <>{t("tasks.donelate_task_late_finish_hue", { doneLate: delayInsight.doneLate })}</>}
              {delayInsight.doneLate>0 && delayInsight.running>0 && <>,</>}
              {delayInsight.running>0 && <>{t("tasks.running_abhi_schedule_se_peeche_chal", { running: delayInsight.running })}</>}.
              {delayInsight.worst && <><Rich k="tasks.sabse_bada_slip_no_string_daysd" params={{ no: delayInsight.worst.t.no, String: String(delayInsight.worst.t.name).slice(0,30), days: delayInsight.worst.days, delayInsight: delayInsight.worst.kind==="running"?"over":"late" }} /></>}
              {!delayInsight.anyActual && <span style={{color:"#9A3412"}}>{t("tasks.vtip_progress_update_karne_pe_actual", { v: " " })}</span>}
            </div>
            {/* P4: delay-by-reason breakdown */}
            {(delayInsight.reasonRows.length>0 || delayInsight.lateNoReason>0) && (
              <div style={{display:"flex",alignItems:"center",gap:6,marginTop:7,flexWrap:"wrap"}}>
                <span style={{fontSize:9.5,fontWeight:700,color:"#9A3412",textTransform:"uppercase",letterSpacing:".3px"}}>{t("tasks.kaaron_2")}</span>
                {delayInsight.reasonRows.map(r=>(
                  <span key={r.key} title={`${r.count} task, ${r.days} din`} style={{display:"inline-flex",alignItems:"center",gap:4,background:"white",border:`1px solid ${r.color}`,borderRadius:11,padding:"1px 8px",fontSize:10.5,fontWeight:600,color:r.color}}>
                    <span style={{width:7,height:7,borderRadius:"50%",background:r.color}}/>{r.label} · {r.count} ({r.days}d)
                  </span>
                ))}
                {delayInsight.lateNoReason>0 && <span style={{fontSize:10.5,color:"#B45309",fontStyle:"italic"}}>{t("tasks.latenoreason_bina_kaaron_set_karo", { lateNoReason: delayInsight.lateNoReason })}</span>}
              </div>
            )}
          </div>
        </div>
      ) : delayInsight.hasData ? (
        <div style={{display:"flex",alignItems:"center",gap:10,padding:"9px 14px",marginBottom:12,background:"#F0FDF4",border:"1px solid #BBF7D0",borderLeft:"4px solid #16A34A",borderRadius:8}}>
          <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth={2.2} style={{flexShrink:0}}><path d="M20 6L9 17l-5-5"/></svg>
          <div style={{fontSize:12.5,color:"#14532D"}}><Rich k="tasks.t_abhi_tak_koi_delay_nahi" params={{ t: t("common.on_track") }} />{delayInsight.doneOnTime>0?<>{t("tasks.doneontime_task_time_pe_complete", { doneOnTime: delayInsight.doneOnTime })}</>:null}{delayInsight.doneEarly>0?<>, {delayInsight.doneEarly} jaldi</>:null}.</div>
        </div>
      ) : null}

      {/* Toolbar */}
      <div style={{display:"flex",gap:8,marginBottom:10,alignItems:"center",flexWrap:"wrap"}}>
        {/* View toggle */}
        <div style={{display:"flex",gap:2,background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,padding:3}}>
          {[["list","List"],["gantt","Gantt"]].map(([id,lbl])=>(
            <button key={id} onClick={()=>setView(id)}
              style={{padding:"5px 11px",borderRadius:5,border:"none",background:view===id?T.blu:"none",color:view===id?"white":T.t3,fontSize:11.5,fontWeight:view===id?700:400,cursor:"pointer"}}>
              {lbl}
            </button>
          ))}
        </div>

        {/* Filter button */}
        <button onClick={()=>setShowFilters(s=>!s)}
          style={{display:"flex",alignItems:"center",gap:5,padding:"5px 11px",borderRadius:6,border:`1.5px solid ${activeF>0?T.amb:T.b1}`,background:activeF>0?T.ambL:T.surface,color:activeF>0?T.amb:T.t3,fontSize:11.5,fontWeight:activeF>0?600:400,cursor:"pointer"}}>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/></svg>
          {t("common.filters")} {activeF>0&&<span style={{background:T.amb,color:"white",fontSize:9,fontWeight:700,padding:"0 5px",borderRadius:10}}>{activeF}</span>}
        </button>

        {/* ── TODAY TOGGLE pill ── */}
        <button onClick={()=>setFToday(s=>!s)}
          style={{height:30,padding:"0 12px",borderRadius:6,display:"flex",alignItems:"center",gap:5,
            border:`1.5px solid ${fToday?T.blu:T.b1}`,background:fToday?T.blu:"transparent",
            color:fToday?"white":T.t3,fontSize:11.5,fontWeight:fToday?700:400,cursor:"pointer",
            whiteSpace:"nowrap",transition:"all .15s"}}>
          <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
          {t("common.today")}{fToday&&<svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M20 6L9 17l-5-5"/></svg>}
        </button>
        {/* ── UNIFIED DATE RANGE (list filter + gantt viewport) ── */}
        <div style={{display:"flex",alignItems:"center",gap:4,height:30,padding:"0 8px",borderRadius:7,
          border:`1.5px solid ${(fDateFrom||fDateTo)?T.bluM:T.b1}`,
          background:(fDateFrom||fDateTo)?T.bluL:T.surface}}>
          <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={(fDateFrom||fDateTo)?T.blu:T.t4} strokeWidth={2}><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
          <input type="date" value={fDateFrom} onChange={e=>{setFDateFrom(e.target.value);if(view==="gantt")setGanttRange(p=>({...p,from:e.target.value}));}} placeholder={t("common.from")}
            style={{border:"none",background:"transparent",fontSize:11,color:fDateFrom?T.blu:T.t3,outline:"none",width:102,fontFamily:"inherit"}}/>
          <span style={{color:T.t4,fontSize:10}}>–</span>
          <input type="date" value={fDateTo} onChange={e=>{setFDateTo(e.target.value);if(view==="gantt")setGanttRange(p=>({...p,to:e.target.value}));}} placeholder={t("common.to")}
            style={{border:"none",background:"transparent",fontSize:11,color:fDateTo?T.blu:T.t3,outline:"none",width:102,fontFamily:"inherit"}}/>
          {(fDateFrom||fDateTo)&&<button onClick={()=>{setFDateFrom("");setFDateTo("");setGanttRange({from:"",to:""}); }}
            style={{background:"none",border:"none",cursor:"pointer",color:T.blu,padding:0,display:"flex"}}>
            <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>}
        </div>

        <div style={{flex:1}}/>
        {dhyanCount>0&&<div style={{display:"flex",alignItems:"center",gap:5,padding:"4px 9px",background:T.redL,borderRadius:6,border:`1px solid ${T.redM}`}}>
          <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={T.red} strokeWidth={2}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>
          <span style={{fontSize:10.5,fontWeight:700,color:T.red}}>{t("tasks.dhyancount_dhyan_alerts", { dhyanCount })}</span>
        </div>}
        {/* Gantt scale switcher — only when gantt is active */}
        {view==="gantt" && <div style={{display:"flex",alignItems:"center",gap:3,background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,padding:3}}>
          {[["week","Week"],["month","Month"],["quarter","Qtr"],["year","Year"]].map(([sc,lb])=>(
            <button key={sc} onClick={()=>setGanttScale(sc)}
              style={{padding:"4px 9px",borderRadius:5,border:"none",background:ganttScale===sc?T.blu:"none",color:ganttScale===sc?"white":T.t3,fontSize:11,fontWeight:ganttScale===sc?700:400,cursor:"pointer",whiteSpace:"nowrap"}}>
              {lb}
            </button>
          ))}
        </div>}
        {/* Gantt range synced from unified date range above */}
        {/* Level dropdown — All + L1(n) L2(n) ... */}
        <PickSelect value={levelFilter} onChange={e=>applyLevel(e.target.value)}
          style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${levelFilter!=="All"?T.blu:T.b1}`,background:levelFilter!=="All"?T.bluL:T.surface,color:levelFilter!=="All"?T.blu:T.t2,fontSize:11.5,fontWeight:levelFilter!=="All"?700:400,fontFamily:"inherit",cursor:"pointer",outline:"none"}}>
          <option value="All">{t("tasks.all_levels_allflat", { allFlat: allFlat.length })}</option>
          {levelMeta.levels.map(lv=>(
            <option key={lv.depth} value={String(lv.depth+1)}>
              L{lv.depth+1} — {lv.label}{lv.depth>0?t("budget.upto"):""} ({lv.cumCount})
            </option>
          ))}
          {levelFilter==="custom"&&<option value="custom">{t("budget.custom_view")}</option>}
        </PickSelect>
        {/* CSV Export — Tasks → Export */}
        {canTaskCsv&&<button onClick={()=>{
          const flat=ptFlatten(tasks);
          const headers=["Task No","Name","Category","Status","Assignee","Base Start","Base End","Actual Start","Actual End"];
          const rows=flat.map(t=>[t.task_no||t.no||"",t.name,t.category||"",t.status||"",t.assignee||"",t.baseStart||"",t.baseEnd||"",t.actualStart||"",t.actualEnd||""]);
          const csv=[headers,...rows].map(r=>r.map(c=>`"${String(c||"").replace(/"/g,'""')}"`).join(",")).join("\n");
          const blob=new Blob([csv],{type:"text/csv"});
          const url=URL.createObjectURL(blob);
          const a=document.createElement("a");a.href=url;a.download="tasks_export.csv";a.click();
          URL.revokeObjectURL(url);
        }} title={t("tasks.export_to_csv")}
          style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,color:T.t2,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
          <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
         {t("common.export")}
        </button>}
        {/* Excel Import */}
        {canPlan&&<button onClick={()=>setShowTaskImport(true)} title={t("tasks.import_from_excel_csv")}
          style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,color:T.t2,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
          <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
         {t("master_library.import")}
        </button>}
        {canBoqImport&&<button onClick={()=>setShowBoqWizard(true)} title={t("tasks.boq_excel_se_tasks_import_karein")}
          style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid ${T.ind}`,background:T.indL,fontSize:12,fontWeight:700,color:T.ind,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
          <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M9 17V7h6v10M4 21h16M6 21V5a2 2 0 012-2h8a2 2 0 012 2v16"/></svg>
         {t("tasks.import_boq")}
        </button>}
        {canPlan&&!!tenderPlan?.packages?.length&&<button onClick={()=>setShowTenderPlan(true)}
          title={t("tasks.tender_ke_work_package_se_is")}
          style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid ${T.ind}`,background:T.indL,fontSize:12,fontWeight:700,color:T.ind,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
          <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 7h18M3 12h18M3 17h10"/></svg>
         {t("tasks.tender_se_plan_lao")}
        </button>}
        {canPlan&&!!mapPlan?.groups?.length&&<button onClick={()=>setShowMapPlan(true)}
          title={t("tasks.map_par_khinchi_lines_aur_structures")}
          style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid #0E7490`,background:"#ECFEFF",fontSize:12,fontWeight:700,color:"#0E7490",cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
          <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M9 20l-5.4 1.8a1 1 0 01-1.3-1V6.2a1 1 0 01.7-.9L9 3m0 17l6-2m-6 2V3m6 15l5.4 1.8a1 1 0 001.3-1V4.8a1 1 0 00-.7-.9L15 2m0 16V2m-6 1l6-1"/></svg>
         {t("map_plan_wizard.map_se_plan_lao")}
        </button>}
        <button onClick={()=>setShowKalPlan(true)}
          title={t("tasks.raftar_schedule_rukavat_se_agle_din")}
          style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid #B45309`,background:"#FFFBEB",fontSize:12,fontWeight:700,color:"#B45309",cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
         {t("kal_ka_plan.kal_ka_plan")}
        </button>
        {canPlan&&<button onClick={()=>setShowTemplatePicker(true)}
          style={{display:"flex",alignItems:"center",gap:5,padding:"5px 12px",borderRadius:6,background:"linear-gradient(135deg,#EC4899,#BE185D)",color:"white",fontSize:11.5,fontWeight:700,border:"none",cursor:"pointer"}}>
         {t("tasks.load_template")}
        </button>}
        {canOverride&&tasks.length>0&&<button onClick={()=>setWeightFor({task:null})}
          title={ptWeightTitle({weight_mode:projWeight.project_mode,weight_used:projWeight.project_used||"days"},projWeight.project_mode)}
          style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:"white",fontSize:12,fontWeight:700,color:T.t2,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
          {t("tasks.weight_btn",{basis:t(ptWeightKey(projWeight.project_mode))})}
        </button>}
        {canAddTask&&<button onClick={()=>{setAddParent(null);setShowAdd(true);}}
          style={{display:"flex",alignItems:"center",gap:5,padding:"5px 12px",borderRadius:6,background:T.blu,color:"white",fontSize:11.5,fontWeight:700,border:"none",cursor:"pointer"}}>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2.5}><path d="M12 5v14M5 12h14"/></svg> {t("tasks.add_task")}
        </button>}
      </div>

      {/* Filter panel — desktop inline */}
      {!isMobile&&showFilters&&(
        <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"12px 14px",marginBottom:10}}>
          {/* Row 1 */}
          <div style={{display:"flex",gap:8,alignItems:"flex-end",flexWrap:"wrap",marginBottom:10}}>
            {[{l:t("common.category"),v:fCat,fn:setFCat,opts:["All","Civil","Electrical","Plumbing","Finishing","Custom"],def:"All Categories"},
              {l:t("common.status"),v:fStatus,fn:setFStatus,opts:["All","Ongoing","Completed","Not Started","Hold"],def:"All Status"},
              {l:t("tasks.tag"),v:fTag,fn:setFTag,opts:["All",...allTags],def:"All Tags"},
              {l:t("common.assigned_to"),v:fAssignee,fn:setFAssignee,opts:["All",...TEAM_PT],def:"All"},
            ].map(({l,v,fn,opts,def})=>(
              <div key={l}>
                <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px",marginBottom:4}}>{l}</div>
                <PickSelect value={v} onChange={e=>fn(e.target.value)}
                  style={{height:30,padding:"0 10px",borderRadius:6,border:`1.5px solid ${v!=="All"?T.blu:T.b1}`,background:v!=="All"?T.bluL:T.surface,fontSize:12,color:v!=="All"?T.blu:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit"}}>
                  {opts.map(o=><option key={o} value={o}>{o==="All"?def:o}</option>)}
                </PickSelect>
              </div>
            ))}
            <div>
              <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px",marginBottom:4,display:"flex",alignItems:"center",gap:5}}>
                {t("common.delayed")}
                {delayed>0&&<span style={{background:T.red,color:"white",fontSize:8,fontWeight:700,padding:"1px 5px",borderRadius:10,lineHeight:1.4}}>{delayed}</span>}
              </div>
              <button onClick={()=>setFDelayed(s=>!s)}
                style={{height:30,minWidth:110,padding:"0 11px",borderRadius:6,display:"flex",alignItems:"center",gap:5,
                  border:`1.5px solid ${fDelayed?T.red:T.b1}`,background:fDelayed?T.redL:T.surface,
                  color:fDelayed?T.red:T.t3,fontSize:12,fontWeight:fDelayed?700:400,cursor:"pointer",
                  transition:"background .2s, border-color .2s, color .2s",whiteSpace:"nowrap"}}>
                {fDelayed
                  ? <><svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>{t("tasks.delayed_only")}</>
                  : <>{t("tasks.all_tasks")}</>}
              </button>
            </div>
            {/* As Schedule toggle — flat chronological sort */}
            <div>
              <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px",marginBottom:4}}>{t("tasks.view_mode")}</div>
              <button onClick={()=>setFAsSchedule(s=>!s)}
                style={{height:30,padding:"0 11px",borderRadius:6,display:"flex",alignItems:"center",gap:5,
                  border:`1.5px solid ${fAsSchedule?T.grn:T.b1}`,background:fAsSchedule?T.grnL:T.surface,
                  color:fAsSchedule?T.grn:T.t3,fontSize:12,fontWeight:fAsSchedule?700:400,cursor:"pointer"}}>
                <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>
                {fAsSchedule?t("tasks.schedule_view_on"):t("tasks.as_schedule")}
              </button>
            </div>
            {activeF>0&&<button onClick={()=>{setFCat("All");setFStatus("All");setFTag("All");setFAssignee("All");setFDelayed(false);setFAsSchedule(false);setFToday(false);setFDateFrom("");setFDateTo("");setGanttRange({from:"",to:""}); }}
              style={{height:30,padding:"0 10px",borderRadius:6,border:`1px solid ${T.b1}`,background:T.surfaceB,color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer",alignSelf:"flex-end"}}>
             {t("tasks.clear_all")}
            </button>}
          </div>

          {/* Row 2 — Saved Filters + Last Used */}
          <div style={{borderTop:`1px solid ${T.b1}`,paddingTop:10,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
            {/* Saved filter chips */}
            <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px",flexShrink:0}}>{t("attendance.saved_3")}</div>
            {savedFilters.map((sf,i)=>{
              const isLast=lastUsedFilter&&JSON.stringify(lastUsedFilter)===JSON.stringify(sf.f);
              return(
                <button key={i} onClick={()=>applyFilter(sf.f)}
                  style={{display:"flex",alignItems:"center",gap:5,padding:"4px 10px",borderRadius:20,border:`1px solid ${isLast?T.blu:T.b1}`,background:isLast?T.bluL:T.surfaceB,color:isLast?T.blu:T.t3,fontSize:11.5,fontWeight:isLast?700:400,cursor:"pointer",transition:"all .1s"}}
                  onMouseEnter={e=>{e.currentTarget.style.borderColor=T.blu;e.currentTarget.style.color=T.blu;}}
                  onMouseLeave={e=>{e.currentTarget.style.borderColor=isLast?T.blu:T.b1;e.currentTarget.style.color=isLast?T.blu:T.t3;}}>
                  {isLast&&<svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M20 6L9 17l-5-5"/></svg>}
                  {sf.name}
                  {isLast&&<span style={{background:T.blu,color:"white",fontSize:8,fontWeight:700,padding:"1px 5px",borderRadius:3}}>LAST</span>}
                </button>
              );
            })}

            {/* Vertical divider */}
            <div style={{width:1,height:20,background:T.b1,flexShrink:0}}/>

            {/* Save current filter */}
            <div style={{display:"flex",gap:5,alignItems:"center"}}>
              <input value={filterSaveName} onChange={e=>setFilterSaveName(e.target.value)}
                placeholder={t("tasks.save_filter_as")}
                style={{height:28,padding:"0 9px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,color:T.t1,outline:"none",width:130,fontFamily:"inherit"}}
                onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}
                onKeyDown={e=>e.key==="Enter"&&saveCurrentFilter()}/>
              <button onClick={saveCurrentFilter}
                style={{height:28,padding:"0 11px",borderRadius:6,background:filterSaveName.trim()?T.blu:T.b1,color:filterSaveName.trim()?"white":T.t4,border:"none",cursor:filterSaveName.trim()?"pointer":"default",fontSize:11.5,fontWeight:700}}>
               {t("common.save")}
              </button>
            </div>

            {activeF>0&&<span style={{fontSize:11,color:T.t4,marginLeft:"auto"}}>{t("tasks.flatfiltered_tasks_match", { flatFiltered: flatFiltered.length })}</span>}
          </div>
        </div>
      )}

      {/* Mobile filter bottom sheet — constrained to mobile viewport width, NOT full desktop screen */}
      {isMobile&&showFilters&&(<>
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:300}}/>
        <div style={{position:"fixed",bottom:0,left:0,right:0,maxHeight:"82vh",overflowY:"auto",background:"white",borderRadius:"16px 16px 0 0",zIndex:301,paddingBottom:"env(safe-area-inset-bottom,0px)",animation:"slideUp .2s ease"}}>
          {/* Header */}
          <div style={{padding:"12px 16px 10px",borderBottom:"1px solid #F1F5F9",display:"flex",alignItems:"center",justifyContent:"space-between",position:"sticky",top:0,background:"white",zIndex:1}}>
            <div style={{display:"flex",gap:0,background:"#F1F5F9",borderRadius:8,padding:3}}>
              {["Filter","Sort"].map((t,i)=>(
                <button key={t} style={{padding:"6px 20px",borderRadius:6,border:"none",background:i===0?"white":"transparent",fontSize:13,fontWeight:i===0?700:500,cursor:"pointer",color:"#1E293B",fontFamily:"inherit"}}>{t}</button>
              ))}
            </div>
            <div style={{display:"flex",gap:8,alignItems:"center"}}>
              <button onClick={()=>{setFStatus("All");setFPhase("All");setFDelayed(false);setFToday(false);}} style={{padding:"6px 12px",borderRadius:6,background:"#FEE2E2",color:"#DC2626",border:"none",fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>{t("tasks.clear_all")}</button>
              <button onClick={()=>setShowFilters(false)} style={{width:30,height:30,borderRadius:8,border:"none",background:"#F1F5F9",cursor:"pointer",fontSize:18,display:"flex",alignItems:"center",justifyContent:"center",color:"#64748B",fontFamily:"inherit"}}>×</button>
            </div>
          </div>
          {/* Body */}
          <div style={{padding:"14px 16px"}}>
            {/* STATUS */}
            <div style={{marginBottom:18}}>
              <div style={{fontSize:10,fontWeight:700,color:"#94A3B8",textTransform:"uppercase",letterSpacing:".6px",marginBottom:8}}>STATUS</div>
              <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                {["All","Not Started","Ongoing","Completed","Hold"].map(s=>(
                  <button key={s} onClick={()=>setFStatus(s)}
                    style={{padding:"7px 14px",borderRadius:20,border:`1.5px solid ${fStatus===s?"#2563EB":"#E2E8F0"}`,background:fStatus===s?"#2563EB":"white",color:fStatus===s?"white":"#374151",fontSize:12.5,fontWeight:fStatus===s?700:400,cursor:"pointer",fontFamily:"inherit",transition:"all .15s"}}>
                    {s==="All"?t("common.all"):s}
                  </button>
                ))}
              </div>
            </div>
            {/* PHASE */}
            {tasks.length>0&&(
              <div style={{marginBottom:18}}>
                <div style={{fontSize:10,fontWeight:700,color:"#94A3B8",textTransform:"uppercase",letterSpacing:".6px",marginBottom:8}}>PHASE</div>
                <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                  {["All",...tasks.map(t=>t.name)].map(ph=>(
                    <button key={ph} onClick={()=>setFPhase(ph)}
                      style={{padding:"7px 14px",borderRadius:20,border:`1.5px solid ${fPhase===ph?"#2563EB":"#E2E8F0"}`,background:fPhase===ph?"#2563EB":"white",color:fPhase===ph?"white":"#374151",fontSize:12,fontWeight:fPhase===ph?700:400,cursor:"pointer",fontFamily:"inherit",maxWidth:130,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",transition:"all .15s"}}>
                      {ph==="All"?t("tasks.all_phases"):ph}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* SHOW ONLY */}
            <div>
              <div style={{fontSize:10,fontWeight:700,color:"#94A3B8",textTransform:"uppercase",letterSpacing:".6px",marginBottom:4}}>{t("tasks.show_only")}</div>
              {[
                {label:t("tasks.today_s_tasks"),sub:t("tasks.base_start_end_ke_beech_aaj"),v:fToday,fn:setFToday,ic:"⏰"},
                {label:t("tasks.delayed_tasks_late"),sub:t("tasks.end_date_nikal_gayi_abhi_bhi"),v:fDelayed,fn:setFDelayed,ic:"⚠️"},
              ].map(({label,sub,v,fn,ic})=>(
                <div key={label} onClick={()=>fn(s=>!s)} style={{display:"flex",alignItems:"center",gap:10,padding:"13px 0",borderBottom:"1px solid #F8FAFC",cursor:"pointer"}}>
                  <span style={{fontSize:18,flexShrink:0}}>{ic}</span>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:500,color:"#1E293B"}}>{label}</div>
                    <div style={{fontSize:11,color:"#94A3B8",marginTop:2}}>{sub}</div>
                  </div>
                  <div style={{width:44,height:24,borderRadius:12,background:v?"#2563EB":"#E2E8F0",position:"relative",transition:"background .2s",flexShrink:0}}>
                    <div style={{position:"absolute",top:2,left:v?20:2,width:20,height:20,borderRadius:"50%",background:"white",transition:"left .2s",boxShadow:"0 1px 3px rgba(0,0,0,.2)"}}/>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {/* Apply button */}
          <div style={{padding:"12px 16px 16px"}}>
            <button onClick={()=>setShowFilters(false)}
              style={{width:"100%",padding:"14px",borderRadius:10,background:"#2563EB",color:"white",fontSize:15,fontWeight:700,border:"none",cursor:"pointer",fontFamily:"inherit"}}>{t("tasks.applyactivef", { activeF: activeF>0?` (${activeF} active)`:"" })}</button>
          </div>
        </div>
        <style>{`@keyframes slideUp{from{transform:translateY(30px);opacity:0}to{transform:translateY(0);opacity:1}}`}</style>
      </>)}

      {/* LIST VIEW */}
      {view==="list"&&!loading&&(
        <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",position:"relative"}}>
          {/* Reset widths (only when customised) */}
          {isCustomWidths && (
            <button onClick={resetColWidths} title={t("tasks.reset_column_widths")}
              style={{position:"absolute",top:4,right:4,zIndex:3,background:"rgba(255,255,255,0.1)",border:"1px solid rgba(255,255,255,0.2)",color:"rgba(255,255,255,0.8)",fontSize:10,fontWeight:600,padding:"2px 7px",borderRadius:4,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}
              onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,0.2)"}
              onMouseLeave={e=>e.currentTarget.style.background="rgba(255,255,255,0.1)"}>
              <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M3 12a9 9 0 109-9M3 12l4-4M3 12l4 4"/></svg>
             {t("common.reset")}
            </button>
          )}
          {/* Header */}
          <div style={{display:"grid",gridTemplateColumns:GRID_TEMPLATE,background:"#0D1B2A"}}>
            {COL_KEYS.map((k,i)=>(
              <div key={k} style={{padding:"7px 5px",borderRight:i<COL_KEYS.length-1?"1px solid rgba(255,255,255,0.08)":"none",position:"relative",overflow:"hidden"}}>
                <span style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.5)",textTransform:"uppercase",letterSpacing:".4px",whiteSpace:"nowrap"}}>{COL_LABELS[k]}</span>
                {COL_RESIZABLE[k] && (
                  <div onMouseDown={startResize(k)} title={t("tasks.drag_to_resize_column")}
                    style={{position:"absolute",right:-4,top:4,bottom:4,width:9,cursor:"col-resize",zIndex:5,transition:"background .1s",display:"flex",alignItems:"center",justifyContent:"center"}}
                    onMouseEnter={e=>{e.currentTarget.style.background="rgba(59,130,246,0.7)";e.currentTarget.firstChild.style.background="white";}}
                    onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.firstChild.style.background="rgba(255,255,255,0.25)";}}>
                    <div style={{width:2,height:"60%",background:"rgba(255,255,255,0.25)",borderRadius:1,pointerEvents:"none",transition:"background .1s"}}/>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div style={{maxHeight:480,overflowY:"auto"}}>
            {fAsSchedule&&scheduleFlat
              /* ── SCHEDULE VIEW: flat, date-sorted ── */
              ? scheduleFlat.length===0
                ? <div style={{textAlign:"center",padding:"40px 0",color:T.t4,fontSize:13}}>{t("tasks.koi_task_nahi_mila_selected_filters")}</div>
                : scheduleFlat.map((t,i)=>{
                    const ss=STATUS_C[t.status]||STATUS_C["Not Started"];
                    const delay=ptDelayDays(t);
                    const pcd=phaseCodeMap[t.id]||{};
                    const codeLbl=pcd.code||t.no||"";
                    const prevDate=i>0?scheduleFlat[i-1].baseStart:null;
                    const showDateHdr=t.baseStart&&t.baseStart!==prevDate;
                    const fmtD=d=>d?new Date(d+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"";
                    return(
                      <div key={t.id}>
                        {showDateHdr&&(
                          <div style={{padding:"5px 14px 3px",background:"#F0F9FF",borderBottom:`1px solid ${T.bluL}`,
                            fontSize:10,fontWeight:700,color:T.blu,textTransform:"uppercase",letterSpacing:".5px",
                            display:"flex",alignItems:"center",gap:7,borderTop:`1px solid ${T.b1}`}}>
                            <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke={T.blu} strokeWidth={2}><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                            {fmtD(t.baseStart)}
                            {t.baseEnd&&t.baseEnd!==t.baseStart&&<span style={{color:T.t4,fontWeight:400,fontSize:9}}> → {fmtD(t.baseEnd)}</span>}
                          </div>
                        )}
                        <div style={{display:"grid",gridTemplateColumns:GRID_TEMPLATE,alignItems:"center",height:32,
                          borderBottom:`1px solid #F1F5F9`,background:"white",cursor:"pointer"}}
                          onClick={()=>{if(t.dhyanRakhen){setDhyanTask(t);setPendingTask(t);}else setOpenTask(t);}}
                          onMouseEnter={e=>e.currentTarget.style.background="#EFF6FF"}
                          onMouseLeave={e=>e.currentTarget.style.background="white"}>
                          <div style={{padding:"0 8px",display:"flex",alignItems:"center",gap:5,overflow:"hidden"}}>
                            {codeLbl&&<span style={{fontSize:9,fontWeight:700,color:"white",background:pcd.phaseColor||T.blu,
                              padding:"1px 5px",borderRadius:3,flexShrink:0,fontFamily:"monospace"}}>{codeLbl}</span>}
                            <span style={{fontSize:12,color:T.t1,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.name}</span>
                            {/* Yahan ped nahi hai, isliye tukde ka naam saath likhna padta hai */}
                            {(()=>{const tk=tukdaOf[t.id]; if(!tk) return null;
                              const ch=ptChSuffix(tk,alignById);
                              return <span style={{fontSize:10,color:T.t4,flexShrink:0,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:180}}>· {tk.name}{ch?" "+ch:""}</span>;})()}
                            {delay>0&&<span style={{fontSize:10,color:T.red,fontWeight:700,flexShrink:0,marginLeft:3}}>⚠{delay}d</span>}
                          </div>
                          {/* Status — colored dot only, no text (progress bar shows state) */}
                          <div style={{padding:"0 8px",display:"flex",alignItems:"center",gap:5}}>
                            <div style={{width:8,height:8,borderRadius:"50%",background:ss.c,flexShrink:0,boxShadow:`0 0 0 2px ${ss.bg}`}}/>
                            <span style={{fontSize:10,color:ss.c,fontWeight:600}}>{t.status==="Not Started"?"—":t.status}</span>
                          </div>
                          {/* Progress bar */}
                          <div style={{padding:"0 5px",display:"flex",alignItems:"center",gap:4}}>
                            <div style={{flex:1,height:6,borderRadius:3,background:T.b1,overflow:"hidden",minWidth:40}}>
                              <div style={{height:"100%",borderRadius:3,
                                background:t.status==="Completed"?T.grn:t.status==="Ongoing"?T.blu:T.b2,
                                width:`${t.progress||0}%`,transition:"width .3s"}}/>
                            </div>
                            <span style={{fontSize:10,color:T.t4,flexShrink:0,minWidth:24,textAlign:"right"}}>{t.progress||0}%</span>
                            {Number(t.scope_qty)>0&&(
                              <span style={{fontSize:8.5,color:T.t4,flexShrink:0,fontVariantNumeric:"tabular-nums"}}>
                                {Math.round(Number(t.done_qty)||0)}/{Math.round(Number(t.scope_qty))}{t.unit?" "+t.unit:""}
                              </span>
                            )}
                          </div>
                          <div style={{padding:"0 5px",fontSize:11,color:T.t2}}>{fmtD(t.baseStart)}</div>
                          <div style={{padding:"0 5px",fontSize:11,color:T.t2}}>{fmtD(t.baseEnd)}</div>
                          <div style={{padding:"0 5px",fontSize:11,color:T.t3}}>
                            {t.baseStart&&t.baseEnd?Math.round((new Date(t.baseEnd)-new Date(t.baseStart))/86400000)+1+"d":"—"}
                          </div>
                          <div style={{padding:"0 5px",fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.assignee||"—"}</div>
                        </div>
                      </div>
                    );
                  })
              /* ── NORMAL HIERARCHY VIEW ── */
              : filtered.map(t=>renderRow(t,0))
            }
          </div>
        </div>
      )}

      {/* GANTT VIEW */}
      {view==="gantt"&&(
        <div style={{overflowX:"auto",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
          <PTGantt
            tasks={filtered}
            cpm={cpmData}
            phaseCodeMap={phaseCodeMap}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapse}
            ganttScale={ganttScale}
            ganttRange={ganttRange}
            onRemoveDep={ganttRemoveDep}
            onAddDep={ganttAddDep}
            onCascadeFix={ganttCascadeFix}
          />
        </div>
      )}

      {/* DHYAN RAKHEN popup */}
      {dhyanTask&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.65)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center",backdropFilter:"blur(3px)"}}>
          <div style={{background:T.surface,borderRadius:14,width:440,boxShadow:"0 24px 64px rgba(0,0,0,0.4)",overflow:"hidden",animation:"slideIn .25s ease",fontFamily:"'Segoe UI',sans-serif"}}>
            <div style={{background:"linear-gradient(135deg,#DC2626,#B91C1C)",padding:"18px 22px",display:"flex",gap:14,alignItems:"center"}}>
              <div style={{width:44,height:44,borderRadius:10,background:"rgba(255,255,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>
              </div>
              <div>
                <div style={{fontSize:10,fontWeight:700,color:"rgba(255,255,255,0.7)",letterSpacing:"1.5px",textTransform:"uppercase",marginBottom:3}}>{t("tasks.dhyan_rakhen")}</div>
                <div style={{fontSize:14,fontWeight:700,color:"white"}}>{dhyanTask.name}</div>
                <div style={{fontSize:10.5,color:"rgba(255,255,255,0.6)",marginTop:2}}>{dhyanTask.no} · {dhyanTask.category}</div>
              </div>
            </div>
            <div style={{padding:"18px 22px"}}>
              <div style={{background:T.redL,border:`1px solid ${T.redM}`,borderLeft:`4px solid ${T.red}`,borderRadius:7,padding:"12px 14px",marginBottom:14}}>
                <div style={{fontSize:13.5,color:T.red,lineHeight:1.6,fontWeight:500}}>{dhyanTask.dhyanRakhen}</div>
              </div>
              <div style={{fontSize:11.5,color:T.t4,marginBottom:14,textAlign:"center"}}>{t("tasks.is_task_ko_kholne_se_pehle")}</div>
              <div style={{display:"flex",gap:8}}>
                <button onClick={()=>{setDhyanTask(null);setPendingTask(null);}}
                  style={{flex:1,padding:"10px",borderRadius:7,background:T.surfaceB,border:`1px solid ${T.b1}`,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("tasks.wapas_jao")}</button>
                <button onClick={()=>{setOpenTask(pendingTask);setDhyanTask(null);setPendingTask(null);}}
                  style={{flex:2,padding:"10px",borderRadius:7,background:`linear-gradient(135deg,${T.grn},#047857)`,color:"white",fontSize:12.5,fontWeight:700,border:"none",cursor:"pointer"}}>
                 {t("tasks.samajh_gaya_kholein")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Skeleton loader */}
      {loading && (
        <div style={{background:"white",borderRadius:8,border:"1px solid "+T.b1,overflow:"hidden",marginTop:4}}>
          <div style={{display:"grid",gridTemplateColumns:GRID_TEMPLATE,background:"#0D1B2A",padding:"7px 4px"}}>
            {COL_KEYS.map(k=>(
              <div key={k} style={{padding:"0 5px"}}><span style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,0.4)",textTransform:"uppercase"}}>{COL_LABELS[k]}</span></div>
            ))}
          </div>
          <TaskSkeleton gridTemplate={GRID_TEMPLATE}/>
        </div>
      )}
      {!loading && tasks.length===0 && <div style={{textAlign:"center",padding:"60px 0",color:T.t4,fontSize:14}}>
        <svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke={T.b2} strokeWidth={1.5} style={{margin:"0 auto 10px",display:"block"}}><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
       {t("tasks.no_tasks_yet_create_your_first")}
      </div>}

      {/* Context Menu */}
      {contextMenu && <>
        <div onClick={()=>setContextMenu(null)} style={{position:"fixed",inset:0,zIndex:998}}/>
        <div style={{position:"fixed",
          // Clamp into the viewport so a right-click near the bottom/right edge
          // doesn't open a menu that spills off-screen and gets clipped.
          left:Math.max(8,Math.min(contextMenu.x, window.innerWidth-218)),
          top:Math.max(8,Math.min(contextMenu.y, window.innerHeight-360)),
          zIndex:999,background:"white",borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,0.15)",border:"1px solid #E5E7EB",minWidth:200,overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
          <div style={{padding:"6px 0"}}>
            {/* Task info header */}
            <div style={{padding:"8px 14px 6px",borderBottom:"1px solid #F3F4F6",marginBottom:4}}>
              <div style={{fontSize:11,fontWeight:700,color:"#111827",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{contextMenu.task.name}</div>
              <div style={{fontSize:9.5,color:"#9CA3AF",fontFamily:"monospace"}}>{contextMenu.task.no}</div>
            </div>
            {[
              {icon:"M5 15l7-7 7 7",label:t("tasks.move_up"),action:()=>{moveTask(contextMenu.task.id,"up");setContextMenu(null);},ok:canEditTask},
              {icon:"M19 9l-7 7-7-7",label:t("tasks.move_down"),action:()=>{moveTask(contextMenu.task.id,"down");setContextMenu(null);},ok:canEditTask},
              null, // divider
              {icon:"M12 5v14M5 12h14",label:t("tasks.add_subtask"),action:()=>{setAddParent(contextMenu.task);setShowAdd(true);setContextMenu(null);},color:"#10B981",ok:canAddTask},
              {icon:"M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z",label:t("tasks.edit_task"),action:()=>{setEditTask(contextMenu.task);setContextMenu(null);},ok:canEditTask},
              // Leaf only — a parent's 100% has to come from its children (or a
              // reasoned override), never from a one-click shortcut. Qty wale
              // task ka % bhi haath se nahi — wo roz ki qty se banta hai; pehle
              // yahan 200 aata tha aur kuch nahi hota tha (TSK-23).
              {icon:"M20 6L9 17l-5-5",label:t("tasks.mark_complete"),hide:contextMenu.task.children?.length>0||ptIsQtyTask(contextMenu.task),ok:canEditTask,
                action:async()=>{const r=await api.put("/tasks/"+contextMenu.task.id,{progress:100});setContextMenu(null);if(r.success)await refetchTasks();else alert(r.message||"Update failed");}},
              {icon:"M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z",label:t("tasks.override_progress"),
                hide:!(contextMenu.task.children?.length>0),ok:canOverride,color:"#4B45C4",
                action:()=>{setOverrideTask(contextMenu.task);setContextMenu(null);}},
              {icon:"M12 3v18M5 7h14M5 7l-3 7a4 4 0 006 0L5 7zM19 7l-3 7a4 4 0 006 0l-3-7z",label:t("tasks.weight_menu"),
                hide:!(contextMenu.task.children?.length>0),ok:canOverride,
                action:()=>{setWeightFor({task:contextMenu.task});setContextMenu(null);}},
              {icon:"M3 12a9 9 0 019-9 9 9 0 016.36 2.64L21 8M21 3v5h-5",label:t("tasks.reset_to_auto"),
                hide:!(contextMenu.task.children?.length>0&&ptIsOverridden(contextMenu.task)),ok:canOverride,
                action:async()=>{const r=await api.del("/tasks/"+contextMenu.task.id+"/progress-override");setContextMenu(null);if(r.success)await refetchTasks();else alert(r.message||"Reset failed");}},
              null,
              {icon:"M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2",label:t("tasks.delete_task"),action:async()=>{
                const task=contextMenu.task;
                setContextMenu(null);
                // Poora faisla aur saare message runTaskDelete me — drawer ka
                // button bhi wahi bulata hai, isliye dono jagah ek hi baat.
                if(await runTaskDelete(task,{hasKids:(task.children?.length>0)})) await refetchTasks();
              },color:"#EF4444",ok:canDelTask},
            ].filter(item=>item===null||(!item.hide&&item.ok!==false)).map((item,i)=>
              item === null
              ? <div key={i} style={{height:1,background:"#F3F4F6",margin:"4px 0"}}/>
              : <button key={i} onClick={item.action}
                  style={{width:"100%",padding:"8px 14px",background:"none",border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:9,fontSize:13,color:item.color||"#374151",textAlign:"left"}}
                  onMouseEnter={e=>e.currentTarget.style.background="#F9FAFB"}
                  onMouseLeave={e=>e.currentTarget.style.background="none"}>
                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={item.color||"#6B7280"} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={item.icon}/></svg>
                  {item.label}
                </button>
            )}
          </div>
        </div>
      </>}

      {/* Task Detail drawer */}
      {openTask&&<PTTaskDetail task={openTask} allTasks={allFlat} onClose={()=>setOpenTask(null)} projectId={projectId}
        canDelete={canDelTask} onDeleted={refetchTasks}
        onUpdate={(id,u)=>{
          // A leaf's progress moves its whole ancestor chain — pull the tree
          // again so the phases above it don't sit on stale numbers.
          if(u&&u.progress!==undefined) refetchTasks();
          else setTasks(updateInTree(tasks,id,u));
        }} isMobile={isMobile}/>}
      {showTaskIssues&&<TaskIssueDrawer issues={taskIssues} loading={taskIssuesLoading} filter={taskIssueFilter} setFilter={setTaskIssueFilter} onClose={()=>setShowTaskIssues(false)} onStatusChange={(id,s)=>setTaskIssues(p=>p.map(x=>x.id===id?{...x,status:s}:x))}/>}

      {/* Parent progress override */}
      {overrideTask&&<PTOverrideModal task={overrideTask} onClose={()=>setOverrideTask(null)}
        onSaved={async()=>{setOverrideTask(null);await refetchTasks();}}/>}
      {weightFor&&<PTWeightModal projectId={projectId} task={weightFor.task} roots={tasks} projMode={projWeight.project_mode}
        onClose={()=>setWeightFor(null)}
        onSaved={async()=>{setWeightFor(null);loadProjWeight();await refetchTasks();}}/>}

      {/* Tasks CSV/Excel import — jaanch aur sudhaar ke saath */}
      <ImportFileModal open={showTaskImport} onClose={()=>setShowTaskImport(false)}
        title={t("tasks.imp_title")} sub={t("tasks.imp_sub")}
        importUrl="/tasks/import/rows" body={{project_id:projectId}}
        fields={TASK_IMPORT_FIELDS} template={TASK_IMPORT_TEMPLATE}
        rowTitle={(r)=>r.name} rowSub={(r)=>[r.category,r.base_start,r.base_end].filter(Boolean).join(" · ")}
        onDone={async()=>{ apiCache.invalidate("tasks"); apiCache.invalidate("projects"); await refetchTasks(); }}/>
      {/* BOQ Import wizard */}
      {showBoqWizard&&<BoqImportWizard projectId={projectId} existingTasks={allFlat}
        onClose={()=>setShowBoqWizard(false)}
        onCommitted={async()=>{ apiCache.invalidate("tasks"); apiCache.invalidate("projects"); await refetchTasks(); }}/>}

      {/* Tender ke package se site ka task plan */}
      {showTenderPlan&&<TenderPlanWizard projectId={projectId}
        onClose={()=>setShowTenderPlan(false)}
        onDone={async(msg)=>{ apiCache.invalidate("tasks"); apiCache.invalidate("projects"); await refetchTasks();
          loadPlans();
          if (msg) window.toast?.success?.(msg); }}/>}

      {showKalPlan&&<KalKaPlanModal projectId={projectId} onClose={()=>setShowKalPlan(false)}/>}
      {showMapPlan&&<MapPlanWizard projectId={projectId}
        onClose={()=>setShowMapPlan(false)}
        onDone={async(msg)=>{ apiCache.invalidate("tasks"); apiCache.invalidate("projects"); await refetchTasks();
          loadPlans();
          if (msg) window.toast?.success?.(msg); }}/>}

      {/* Edit Task drawer */}
      {editTask&&<PTEditTask task={editTask} allTasks={allFlat} projectId={projectId} team={team}
        depsMode={hasDeps} phaseCodeMap={phaseCodeMap} onDepsChanged={refetchTasks}
        onClose={()=>setEditTask(null)} onSave={async(id,u)=>{
        const orig = editTask;
        const pmChanged = u.pmode !== undefined && (u.pmode || "") !== (orig.progress_mode === "qty" || orig.progress_mode === "percent" ? orig.progress_mode : "");
        const r = await api.put("/tasks/"+id, { name:u.name, category:u.category, tag:u.tag, status:u.status, progress:u.progress,
          // Khaali tareekh par "" bhejna = server par 500 (MySQL date me ""
          // ja hi nahi sakta). null = "is khaane ko haath mat lagao".
          base_start:u.baseStart||null, base_end:u.baseEnd||null, actual_start:u.actualStart||null, actual_end:u.actualEnd||null, duration:u.duration, delay_reason:u.delayReason||"", delay_note:u.delayNote||"", dhyan_rakhen:u.dhyanRakhen,
          // Jod wale project me jodein "Pehle wale kaam" editor turant server par
          // likhta hai — yahan drawer khulte waqt ki purani list bhejna unhe
          // wapas palat deta tha (TSK-16). Bina jod wale project me list yahi se.
          ...(hasDeps ? {} : { dependencies: u.dependencies }),
          // Kaam kisko diya — user ki ID jaati hai, "" = kisi ko nahi.
          // (Ye pehle bheja hi nahi jaata tha, isliye chunav gum ho jaata tha.)
          assigned_to: u.assignedTo === "" || u.assignedTo == null ? "" : Number(u.assignedTo),
          // "" clears the link; undefined would leave it untouched.
          boq_item_id: u.boqItemId ?? "", alignment_id: u.alignId ?? "",
          // Progress ka tareeka sirf badla ho tabhi — "" = Auto (null).
          ...(pmChanged ? { progress_mode: u.pmode || null } : {}) });
        // Save fail hua to yahin ruko. Pehle hum aage badh kar list me naya
        // naam/assignee bitha dete the — screen par kaam hua dikhta tha aur
        // DB me kuchh gaya hi nahi hota tha. Ab: galti dikhao, list ko
        // server ke sach par le aao, aur box khula rehne do (edit bacha rahe).
        if (r && r.success === false) {
          window.toast?.error(r.message || t("tasks.save_nahi_hua"));
          await refetchTasks();
          return;
        }
        // Scope/unit budget-PATCH se jaate hain — tasks PUT inhe leta hi nahi.
        // Scope badla to completion ka MODE hi badla (qty ↔ %), isliye refetch.
        const scopeChanged = String(u.scopeQty ?? "") !== String(orig.scope_qty ?? "") || String(u.unit || "") !== String(orig.unit || "");
        if (scopeChanged) {
          const pr = await api.patch("/budget/task/"+id, { scope_qty: u.scopeQty === "" || u.scopeQty == null ? null : Number(u.scopeQty), unit: u.unit || null });
          if (pr && pr.success === false && pr.message) window.toast?.error(pr.message);
        }
        setEditTask(null);
        // Progress or duration moved → every ancestor's rolled-up number moved
        // with it, so patching this one node in the tree isn't enough.
        // Dependency wale project par server ne khud hi aage wale kaam khiska
        // diye (PUT ka jawab me `replan` aata hai) — isliye poori list dobara
        // laani padti hai, aur "cascade karein?" wala purana sawaal yahan
        // nahi poochha jaata (wo kaam ho chuka).
        const rp = r && r.success !== false ? r.data?.replan : null;
        if (rp) {
          await refetchTasks();
          if (rp.affected_count > 0) window.toast?.success?.(t("tasks.replan_toast", { n: rp.affected_count }));
          if (rp.pinned_count > 0)  window.toast?.info?.(t("tasks.replan_pinned_toast", { n: rp.pinned_count }));
        }
        // Status badla to server ne % bhi badla ho sakta hai (Completed → 100,
        // Not Started → 0) — list server se hi.
        else if (u.progress !== undefined || u.status !== orig.status || u.duration !== orig.duration || scopeChanged || pmChanged) await refetchTasks();
        else {
          // Poori list dobara nahi aa rahi — to yahin naam bitha do, warna
          // "Assigned" khaane me user ki id dikhne lagti hai. Jo khaana form ne
          // bheja hi nahi (qty / parent task ka %), wo row par se mite nahi.
          const who = team.find(m => String(m.id) === String(u.assignedTo));
          const sent = Object.fromEntries(Object.entries(u).filter(([, v]) => v !== undefined));
          setTasks(updateInTree(tasks,id,{...sent, assignee: who ? who.name : "",
            assigned_to: u.assignedTo || null, assignee_name: who ? who.name : null,
            delay_reason:u.delayReason||null, delay_note:u.delayNote||null}));
        }
        // P2e: if the dates moved AND other tasks depend on this one, offer to
        // cascade the shift. The task itself is already saved above; the
        // cascade (dependents) is an explicit, previewed, opt-in follow-up.
        const datesChanged = (u.baseStart||"") !== (orig.baseStart||"") || (u.baseEnd||"") !== (orig.baseEnd||"");
        const hasDependents = allFlat.some(t => (t.dependencies||[]).map(Number).includes(Number(id)));
        if (!rp && datesChanged && hasDependents) {
          try {
            const pv = await api.post(`/tasks/${id}/reschedule`, { base_start:u.baseStart||null, base_end:u.baseEnd||null, mode:"preview" });
            if (pv.success && pv.data?.affected?.length) {
              setCascadePreview({ taskId:id, base_start:u.baseStart||null, base_end:u.baseEnd||null, changed:pv.data.changed, affected:pv.data.affected });
            }
          } catch(_) { /* preview failed — task itself is already saved, no-op */ }
        }
      }}/>}

      {/* P4: delay-reason picker (floating) */}
      {reasonMenu && <>
        <div onClick={()=>setReasonMenu(null)} style={{position:"fixed",inset:0,zIndex:998}}/>
        <div style={{position:"fixed",left:Math.min(reasonMenu.x,window.innerWidth-210),top:Math.min(reasonMenu.y,window.innerHeight-330),zIndex:999,background:"white",borderRadius:9,boxShadow:"0 8px 28px rgba(0,0,0,0.18)",border:"1px solid #E5E7EB",width:200,overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
          <div style={{padding:"8px 12px",borderBottom:"1px solid #F3F4F6",fontSize:10.5,fontWeight:700,color:"#92400E",textTransform:"uppercase",letterSpacing:".3px"}}>{t("tasks.delay_ka_kaaron")}</div>
          <div style={{maxHeight:280,overflowY:"auto",padding:"4px 0"}}>
            {PT_DELAY_REASONS.map(r=>(
              <button key={r.key} onClick={()=>setDelayReason(reasonMenu.task,r.key)}
                style={{width:"100%",padding:"7px 12px",background:"none",border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:8,fontSize:12.5,color:"#374151",textAlign:"left"}}
                onMouseEnter={e=>e.currentTarget.style.background="#F9FAFB"} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                <span style={{width:9,height:9,borderRadius:"50%",background:r.color,flexShrink:0}}/>{r.label}
              </button>
            ))}
            {reasonMenu.task?.delay_reason&&<button onClick={()=>setDelayReason(reasonMenu.task,"")}
              style={{width:"100%",padding:"7px 12px",background:"none",border:"none",borderTop:"1px solid #F3F4F6",cursor:"pointer",fontSize:11.5,color:"#9CA3AF",textAlign:"left"}}>{t("tasks.kaaron_hatao")}</button>}
          </div>
        </div>
      </>}

      {/* Cascade reschedule preview (P2e) */}
      {cascadePreview && <CascadePreviewModal
        data={cascadePreview}
        applying={cascadeApplying}
        onClose={()=>setCascadePreview(null)}
        onApply={async()=>{
          setCascadeApplying(true);
          try {
            await api.post(`/tasks/${cascadePreview.taskId}/reschedule`, { base_start:cascadePreview.base_start, base_end:cascadePreview.base_end, mode:"apply" });
            await refetchTasks();
          } catch(e) { alert("Cascade failed: "+(e?.message||"error")); }
          setCascadeApplying(false);
          setCascadePreview(null);
        }}
      />}

      {/* Add Task modal */}
      {showAdd&&<PTAddTask parent={addParent} allTasks={allFlat} team={team} onClose={()=>{setShowAdd(false);setAddParent(null);}} onSave={async(form)=>{
        const res = await api.post("/tasks", {
          project_id: projectId,
          parent_id: addParent?.id || null,
          name: form.name,
          category: form.category,
          tag: form.tag || "",
          assigned_to: form.assignee ? Number(form.assignee) : null,
          base_start: form.baseStart || null,
          base_end: form.baseEnd || null,
          duration: form.duration || 0,
          dependencies: form.dependencies || [],
          dhyan_rakhen: form.dhyanRakhen || null,
          scope_qty: Number(form.scopeQty) > 0 ? Number(form.scopeQty) : null,
          unit: form.unit || null,
        });
        // Parent ka scope neeche khisak gaya ho to chupchaap mat karo —
        // user ko dikhna chahiye ki upar wale task se qty hat gayi.
        if (res.success && res.data && res.data.scope_note) window.toast?.success?.(res.data.scope_note);
        if (res.success) {
          // Reload tasks from backend
          const r2 = await api.get("/tasks?project_id=" + projectId);
          if (r2.success) {
            const flat = (r2.data || []).filter(t => !String(t.task_no || "").startsWith("TODO-"));
            const map = {};
            flat.forEach(t => { t.children=[]; t.no=t.task_no; t.baseStart=t.base_start; t.baseEnd=t.base_end; t.dhyanRakhen=t.dhyan_rakhen; t.assignee=t.assignee_name||""; map[t.id]=t; });
            const roots = [];
            flat.forEach(t => { if(t.parent_id&&map[t.parent_id]) map[t.parent_id].children.push(t); else roots.push(t); });
            setTasks(roots);
          }
        } else alert(res.message || "Save failed");
        setShowAdd(false); setAddParent(null);
      }}/>}

      {/* Rebaseline / Set Baseline modal */}
      {showRebaseModal && (
        <RebaselineModal
          mode={showRebaseModal}   /* "set" or "rebaseline" */
          projectId={projectId}
          onClose={()=>setShowRebaseModal(false)}
          onSuccess={async()=>{
            setShowRebaseModal(false);
            await loadBaselineStatus();
            // Reload tasks to get updated baseline fields
            const r = await api.get("/tasks?project_id=" + projectId);
            if (r.success) {
              const flat = (r.data || []).filter(t => !String(t.task_no || "").startsWith("TODO-"));
              const map = {};
              flat.forEach((t, idx) => {
                t.children = []; t.id=Number(t.id); t.no=t.task_no||String(t.id);
                t.baseStart=t.base_start; t.baseEnd=t.base_end;
                t.originalStart=t.original_start; t.originalEnd=t.original_end;
                t.currentBaselineStart=t.current_baseline_start; t.currentBaselineEnd=t.current_baseline_end;
                t.actualStart=t.actual_start; t.actualEnd=t.actual_end;
                t.dhyanRakhen=t.dhyan_rakhen; t.lastUpdate=t.last_update;
                t.assignee=t.assignee_name||t.assigned_to||""; t.serial=idx+1;
                map[t.id]=t;
              });
              const roots=[];
              flat.forEach(t => { if(t.parent_id&&map[t.parent_id]) map[t.parent_id].children.push(t); else roots.push(t); });
              setTasks(roots);
            }
          }}
        />
      )}

      {/* Task Template Picker modal */}
      {showTemplatePicker && (
        <TaskTemplatePickerModal
          projectId={projectId}
          onClose={()=>setShowTemplatePicker(false)}
          onApplied={async()=>{
            setShowTemplatePicker(false);
            // Reload tasks so new WBS shows
            const r = await api.get("/tasks?project_id=" + projectId);
            if (r.success) {
              const flat = (r.data || []).filter(t => !String(t.task_no || "").startsWith("TODO-"));
              const map = {};
              flat.forEach((t, idx) => {
                t.children=[]; t.id=Number(t.id); t.no=t.task_no||String(t.id);
                t.baseStart=t.base_start; t.baseEnd=t.base_end;
                t.originalStart=t.original_start; t.originalEnd=t.original_end;
                t.currentBaselineStart=t.current_baseline_start; t.currentBaselineEnd=t.current_baseline_end;
                t.actualStart=t.actual_start; t.actualEnd=t.actual_end;
                t.dhyanRakhen=t.dhyan_rakhen; t.lastUpdate=t.last_update;
                t.assignee=t.assignee_name||t.assigned_to||""; t.serial=idx+1;
                map[t.id]=t;
              });
              const roots=[];
              flat.forEach(t => { if(t.parent_id&&map[t.parent_id]) map[t.parent_id].children.push(t); else roots.push(t); });
              setTasks(roots);
            }
          }}
        />
      )}

      {/* Baseline History modal */}
      {showBaselineHistory && (
        <BaselineHistoryModal
          projectId={projectId}
          canBaseline={!!baselineStatus?.can_baseline}
          onClose={()=>setShowBaselineHistory(false)}
          onDeleted={async()=>{
            setShowBaselineHistory(false);
            await loadBaselineStatus();
            // reload tasks so cached baseline cols reset
            const r = await api.get("/tasks?project_id=" + projectId);
            if (r.success) {
              const flat = (r.data || []).filter(t => !String(t.task_no || "").startsWith("TODO-"));
              const map = {};
              flat.forEach((t, idx) => {
                t.children=[]; t.id=Number(t.id); t.no=t.task_no||String(t.id);
                t.baseStart=t.base_start; t.baseEnd=t.base_end;
                t.originalStart=t.original_start; t.originalEnd=t.original_end;
                t.currentBaselineStart=t.current_baseline_start; t.currentBaselineEnd=t.current_baseline_end;
                t.actualStart=t.actual_start; t.actualEnd=t.actual_end;
                t.dhyanRakhen=t.dhyan_rakhen; t.lastUpdate=t.last_update;
                t.assignee=t.assignee_name||t.assigned_to||""; t.serial=idx+1;
                map[t.id]=t;
              });
              const roots=[];
              flat.forEach(t => { if(t.parent_id&&map[t.parent_id]) map[t.parent_id].children.push(t); else roots.push(t); });
              setTasks(roots);
            }
          }}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// BASELINE STRIP — header card showing current baseline status
// ═══════════════════════════════════════════════════════════════
// ── Schedule lifecycle strip (Estimate → Plan Locked → Started) ──
// isAdmin = lock karne ka haq (role admin/PM + Projects Edit), canUnlock = kholna (role admin + Projects Edit) — server jaisa.
function ScheduleLifecycleStrip({ proj, isAdmin, canUnlock, onSetStart, onLockPlan, onUnlockPlan, onLockStart, onUnlockStart }){
  if(!proj) return null;
  const stage = proj.start_locked ? "started" : proj.plan_locked ? "plan_locked" : "estimate";
  const fmt = (d)=> d ? new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}) : "—";
  const stages = [{key:"estimate",label:t("common.estimate"),icon:"📝"},{key:"plan_locked",label:t("tasks.plan_locked"),icon:"📌"},{key:"started",label:t("tasks.started"),icon:"🚦"}];
  const curIdx = stages.findIndex(s=>s.key===stage);
  const Btn = ({onClick,bg,color,bd,children})=>(<button onClick={onClick} style={{padding:"6px 12px",borderRadius:6,background:bg,color,border:bd||"none",fontSize:11,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap"}}>{children}</button>);
  return(
    <div style={{background:"#FFFFFF",border:"1px solid #E2E8F0",borderRadius:8,padding:"9px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:14,flexWrap:"wrap"}}>
      <div style={{display:"flex",alignItems:"center",gap:6}}>
        {stages.map((s,i)=>(
          <React.Fragment key={s.key}>
            <div style={{display:"flex",alignItems:"center",gap:5,opacity:i<=curIdx?1:0.4}}>
              <span style={{width:20,height:20,borderRadius:"50%",background:i<curIdx?"#16A34A":i===curIdx?"#2563EB":"#E2E8F0",color:i<=curIdx?"white":"#94A3B8",fontSize:10,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:700}}>{i<curIdx?"✓":i+1}</span>
              <span style={{fontSize:11.5,fontWeight:i===curIdx?700:500,color:i===curIdx?"#1E293B":"#64748B"}}>{s.icon} {s.label}</span>
            </div>
            {i<stages.length-1 && <span style={{width:18,height:2,background:i<curIdx?"#16A34A":"#E2E8F0"}}/>}
          </React.Fragment>
        ))}
      </div>
      <div style={{flex:1,minWidth:200,fontSize:11,color:"#64748B"}}>
        {stage==="estimate" && <>{t("tasks.tentative_plan_client_ko_timeline_dikhao")}</>}
        {stage==="plan_locked" && <>{t("tasks.plan_locked_sirf_admin_schedule_badal")}</>}
        {stage==="started" && <><b style={{color:"#16A34A"}}>{t("tasks.started_fmt", { fmt: fmt(proj.start_date) })}</b> {t("tasks.dates_locked")}</>}
      </div>
      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
        {stage==="estimate" && isAdmin && <>
          <Btn onClick={onSetStart} bg="white" color="#1D4ED8" bd="1px solid #93C5FD">{t("tasks.set_start_date")}</Btn>
          <Btn onClick={onLockPlan} bg="white" color="#5B21B6" bd="1px solid #A78BFA">{t("tasks.lock_plan")}</Btn>
        </>}
        {stage==="plan_locked" && isAdmin && <>
          <Btn onClick={onLockStart} bg="linear-gradient(135deg,#EA580C,#C2410C)" color="white">{t("tasks.lock_start_date")}</Btn>
          {canUnlock && <Btn onClick={onUnlockPlan} bg="white" color="#64748B" bd="1px solid #CBD5E1">{t("tasks.unlock_plan")}</Btn>}
        </>}
        {stage==="started" && canUnlock && <Btn onClick={onUnlockStart} bg="white" color="#64748B" bd="1px solid #CBD5E1">{t("tasks.unlock_start")}</Btn>}
        {!isAdmin && stage!=="started" && <span style={{fontSize:10.5,color:"#94A3B8",fontStyle:"italic"}}>{t("tasks.admin_pm_only")}</span>}
      </div>
    </div>
  );
}

// ── Start-date modal: recalc (estimate) or lock (green flag) ──
function StartDateModal({ mode, projectId, currentStart, phaseList, onClose, onDone }){
  const isLock = mode==="lock";
  const [date,setDate] = useState(currentStart?String(currentStart).slice(0,10):"");
  const [preview,setPreview] = useState(null);
  const [loading,setLoading] = useState(false);
  const [err,setErr] = useState("");
  const endpoint = isLock?"lock-start":"anchor-schedule";
  const run = async (m)=>{
    if(!date){ setErr(t("tasks.date_select_karo")); return null; }
    setErr(""); setLoading(true);
    try{ const r=await api.post(`/projects/${projectId}/${endpoint}`,{start_date:date,mode:m});
      if(!r.success) throw new Error(r.message); return r.data;
    }catch(e){ setErr(e.message||"Failed"); return null; } finally{ setLoading(false); }
  };
  const doPreview = async ()=>{ const d=await run("preview"); if(d) setPreview(d); };
  const doApply = async ()=>{ const d=await run("apply"); if(d) onDone(); };
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.55)",zIndex:700,display:"flex",alignItems:"center",justifyContent:"center",backdropFilter:"blur(3px)"}} onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"white",borderRadius:14,width:520,maxWidth:"92%",boxShadow:"0 24px 64px rgba(0,0,0,0.4)",overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
        <div style={{background:isLock?"linear-gradient(135deg,#EA580C,#C2410C)":"linear-gradient(135deg,#2563EB,#1D4ED8)",padding:"16px 22px",color:"white"}}>
          <div style={{fontSize:16,fontWeight:700}}>{isLock?t("tasks.lock_project_start_date"):t("tasks.set_recalculate_start_date")}</div>
          <div style={{fontSize:11,opacity:0.9,marginTop:3}}>{isLock?t("tasks.green_flag_yeh_date_lock_karne"):t("tasks.saari_task_dates_is_start_se")}</div>
        </div>
        <div style={{padding:"18px 22px"}}>
          {err && <div style={{background:"#FEE2E2",color:"#991B1B",padding:"8px 12px",borderRadius:6,fontSize:12,marginBottom:12,border:"1px solid #FCA5A5"}}>{err}</div>}
          <label style={{fontSize:11,fontWeight:700,color:"#374151",textTransform:"uppercase",letterSpacing:".5px",display:"block",marginBottom:5}}>{isLock?t("tasks.real_start_date"):t("tasks.start_date")}</label>
          <input type="date" value={date} onChange={e=>{setDate(e.target.value);setPreview(null);}} style={{width:"100%",padding:"9px 12px",border:"1.5px solid #D1D5DB",borderRadius:7,fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box",marginBottom:12}}/>
          {!preview && <button onClick={doPreview} disabled={loading||!date} style={{width:"100%",padding:"10px",borderRadius:7,background:date?"#0F172A":"#CBD5E1",color:"white",fontSize:12.5,fontWeight:700,border:"none",cursor:loading||!date?"default":"pointer"}}>{loading?"…":t("tasks.preview_changes")}</button>}
          {preview && (()=>{
            const allChanges  = preview.changes||[];
            const totalChanged = preview.changed_count || allChanges.length;
            // Build a lookup: String(id) → change object from API
            const changeMap = {};
            allChanges.forEach(c=>{ changeMap[String(c.id)] = c; });
            const fmtD = d => d ? new Date(d+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}) : "—";
            const list = phaseList||[];
            // Compute shift from first changed task — backend omits cascaded tasks from preview
            const firstC = allChanges.find(c=>c.old_start&&c.new_start&&c.old_start!==c.new_start);
            const shiftDays = firstC ? Math.round((new Date(firstC.new_start)-new Date(firstC.old_start))/86400000) : 0;
            // "2026-09-07T00:00:00" LOCAL aadhi-raat banti hai; usi ko UTC me
            // likhne se IST me EK DIN peechhe chali jaati thi.
            const addDays = (ds,n)=>{ if(!ds)return null; const d=new Date(ds+"T00:00:00"); d.setDate(d.getDate()+n); return isoDate(d); };
            const subCount = Math.max(0, totalChanged - list.length);
            return(
              <div style={{background:"#F8FAFC",border:"1px solid #E2E8F0",borderRadius:8,padding:"10px 12px",marginBottom:4}}>
                <div style={{fontSize:11,fontWeight:700,color:"#374151",marginBottom:8,display:"flex",alignItems:"center",gap:6}}>
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth={2}><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2z"/></svg>{t("tasks.phase_wise_schedule_totalchanged_tasks_badlenge", { totalChanged })}{shiftDays!==0&&<span style={{fontSize:10,fontWeight:600,color:shiftDays<0?"#16A34A":"#DC2626",
                    background:shiftDays<0?"#DCFCE7":"#FEE2E2",padding:"1px 7px",borderRadius:10}}>
                    {shiftDays>0?"+":""}{shiftDays} din
                  </span>}
                </div>
                {list.length===0
                  ? <div style={{fontSize:11,color:"#94A3B8",textAlign:"center",padding:"10px 0"}}>{t("tasks.apply_karne_pe_sab_dates_update")}</div>
                  : list.map((ph,i)=>{
                      const c        = changeMap[String(ph.id)];
                      const oldStart = c?.old_start || ph.baseStart;
                      const newStart = c?.new_start || (shiftDays!==0&&ph.baseStart ? addDays(ph.baseStart,shiftDays) : null);
                      const changed  = newStart && oldStart && oldStart!==newStart;
                      const isEst    = !c && changed;
                      return(
                        <div key={ph.id||i} style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                          padding:"7px 9px",borderRadius:6,marginBottom:3,
                          background:changed?"white":"#F8FAFC",
                          border:`1px solid ${changed?"#BFDBFE":"#E2E8F0"}`}}>
                          <div style={{display:"flex",alignItems:"center",gap:7,minWidth:0,flex:1}}>
                            <div style={{width:8,height:8,borderRadius:2,background:changed?"#2563EB":"#CBD5E1",flexShrink:0}}/>
                            <span style={{fontSize:12,fontWeight:600,color:changed?"#1E293B":"#94A3B8",
                              overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{ph.name}</span>
                            {isEst&&<span style={{fontSize:9,color:"#94A3B8",flexShrink:0,fontStyle:"italic"}}>~</span>}
                          </div>
                          <div style={{display:"flex",alignItems:"center",gap:5,flexShrink:0,marginLeft:8,whiteSpace:"nowrap"}}>
                            {changed
                              ? <><span style={{fontSize:10.5,color:"#94A3B8",textDecoration:"line-through"}}>{fmtD(oldStart)}</span>
                                  <span style={{color:"#CBD5E1",fontSize:10,margin:"0 2px"}}>→</span>
                                  <span style={{fontSize:11.5,fontWeight:700,color:"#1D4ED8"}}>{fmtD(newStart)}</span></>
                              : <span style={{fontSize:10.5,color:"#CBD5E1"}}>—</span>}
                          </div>
                        </div>
                      );
                    })
                }
                {subCount>0&&<div style={{fontSize:10,color:"#94A3B8",marginTop:7,textAlign:"center",borderTop:"1px solid #F1F5F9",paddingTop:6}}>{t("tasks.subcount_sub_tasks_ki_dates_bhi", { subCount })}</div>}
              </div>
            );
          })()}
        </div>
        <div style={{padding:"0 22px 18px",display:"flex",gap:8}}>
          <button onClick={onClose} disabled={loading} style={{flex:1,padding:"10px",borderRadius:7,background:"#F1F5F9",color:"#475569",fontSize:12.5,fontWeight:700,border:"1px solid #E2E8F0",cursor:"pointer"}}>{t("common.cancel")}</button>
          <button onClick={doApply} disabled={loading||!preview} style={{flex:1.6,padding:"10px",borderRadius:7,background:preview?(isLock?"#C2410C":"#1D4ED8"):"#CBD5E1",color:"white",fontSize:12.5,fontWeight:700,border:"none",cursor:preview&&!loading?"pointer":"default"}}>{loading?"…":(isLock?t("tasks.lock_set_dates"):t("tasks.apply_dates"))}</button>
        </div>
      </div>
    </div>
  );
}

function BaselineStrip({ status, showCols, onToggleCols, onSet, onRebaseline, onHistory }) {
  if (!status) {
    return (
      <div style={{background:"#F8FAFC",border:"1px solid #E2E8F0",borderRadius:8,padding:"8px 12px",marginBottom:10,fontSize:11,color:"#64748B"}}>
       {t("tasks.loading_baseline_status")}
      </div>
    );
  }
  const canBaseline = !!status.can_baseline;
  if (!status.is_set) {
    return (
      <div style={{background:"#F8FAFC",border:"1px solid #E2E8F0",borderRadius:8,padding:"9px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:12}}>
        <div style={{flex:1}}>
          <div style={{fontSize:11.5,fontWeight:600,color:"#475569",marginBottom:2,display:"flex",alignItems:"center",gap:6}}>
            <span style={{fontSize:13}}>📋</span> {t("tasks.planned_schedule_active_no_baseline_yet")}
          </div>
          <div style={{fontSize:10.5,color:"#64748B"}}>{t("tasks.create_a_baseline_jab_delay_ho")}</div>
        </div>
        {canBaseline ? (
          <button onClick={onSet} style={{padding:"6px 12px",borderRadius:6,background:"white",color:"#5B21B6",fontSize:11,fontWeight:700,border:"1px solid #A78BFA",cursor:"pointer",whiteSpace:"nowrap"}}
            onMouseEnter={e=>{e.currentTarget.style.background="#F5F3FF";}}
            onMouseLeave={e=>{e.currentTarget.style.background="white";}}>
           {t("tasks.create_baseline")}
          </button>
        ) : (
          <span style={{fontSize:10.5,color:"#94A3B8",fontStyle:"italic"}}>{t("tasks.admin_pm_only")}</span>
        )}
      </div>
    );
  }
  const cur = status.current;
  const when = cur?.set_at ? new Date(cur.set_at).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}) : "—";
  return (
    <div style={{background:"linear-gradient(90deg,#EDE9FE,#DDD6FE)",border:"1px solid #A78BFA",borderRadius:8,padding:"10px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>
      <div style={{flex:1,minWidth:220}}>
        <div style={{fontSize:12,fontWeight:700,color:"#5B21B6",marginBottom:2,display:"flex",alignItems:"center",gap:8}}>{t("tasks.baseline_vversion_current", { version: cur?.version })}<span style={{background:"#7C3AED",color:"white",fontSize:9,fontWeight:700,padding:"2px 7px",borderRadius:10,letterSpacing:".4px"}}>{status.task_with_baseline}/{status.task_total} TASKS</span>
        </div>
        <div style={{fontSize:10.5,color:"#5B21B6"}}><Rich k="tasks.set_when_by_cur" params={{ when, cur: cur?.set_by_name||"—" }} /></div>
        {cur?.reason && <div style={{fontSize:10.5,color:"#6D28D9",marginTop:3,fontStyle:"italic"}}>"{cur.reason}"</div>}
      </div>
      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
        <button onClick={onToggleCols} title={showCols?t("tasks.hide_baseline_columns"):t("tasks.show_baseline_columns")}
          style={{padding:"6px 11px",borderRadius:6,background:showCols?"#7C3AED":"white",color:showCols?"white":"#5B21B6",fontSize:11,fontWeight:700,border:`1px solid #7C3AED`,cursor:"pointer"}}>
          {showCols?t("tasks.columns"):t("tasks.columns_2")}
        </button>
        <button onClick={onHistory} style={{padding:"6px 11px",borderRadius:6,background:"white",color:"#5B21B6",fontSize:11,fontWeight:700,border:`1px solid #7C3AED`,cursor:"pointer"}}>{t("tasks.history")}</button>
        {canBaseline && <button onClick={onRebaseline} style={{padding:"6px 11px",borderRadius:6,background:"linear-gradient(135deg,#7C3AED,#5B21B6)",color:"white",fontSize:11,fontWeight:700,border:"none",cursor:"pointer"}}>{t("tasks.rebaseline")}</button>}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// REBASELINE / SET BASELINE MODAL
// ═══════════════════════════════════════════════════════════════
function RebaselineModal({ mode, projectId, onClose, onSuccess }) {
  const isSet = mode === "set";
  const [reason, setReason] = useState("");
  const [baselineDate, setBaselineDate] = useState(todayISO());
  const [rbMode, setRbMode] = useState("auto");
  const [shiftDays, setShiftDays] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    if (reason.trim().length < 5) { setError(t("tasks.reason_must_be_at_least_5")); return; }
    setLoading(true);
    try {
      if (isSet) {
        const r = await api.baseline.set(projectId, { reason, baseline_date: baselineDate || null });
        if (!r.success) throw new Error(r.message);
      } else {
        const body = { reason, mode: rbMode, baseline_date: baselineDate || null };
        if (rbMode === "auto") body.shift_days = parseInt(shiftDays,10) || 0;
        else body.task_overrides = []; // UI for manual per-task is future work; submits empty to force validation
        const r = await api.baseline.rebaseline(projectId, body);
        if (!r.success) throw new Error(r.message);
      }
      onSuccess();
    } catch(e) { setError(e.message || "Failed"); }
    setLoading(false);
  };

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.55)",zIndex:700,display:"flex",alignItems:"center",justifyContent:"center",backdropFilter:"blur(3px)"}}>
      <div style={{background:"white",borderRadius:14,width:520,maxWidth:"92%",boxShadow:"0 24px 64px rgba(0,0,0,0.4)",overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
        <div style={{background:"linear-gradient(135deg,#7C3AED,#5B21B6)",padding:"16px 22px",color:"white"}}>
          <div style={{fontSize:10,fontWeight:700,letterSpacing:"1.5px",opacity:0.8,marginBottom:3}}>{isSet?t("tasks.create_baseline_2"):"REBASELINE"}</div>
          <div style={{fontSize:16,fontWeight:700}}>{isSet?t("tasks.create_baseline_v1"):t("tasks.create_new_baseline_version")}</div>
          <div style={{fontSize:11,opacity:0.85,marginTop:3}}>{isSet?t("tasks.typically_done_when_delay_hota_hai"):t("tasks.completed_tasks_keep_their_previous_baseline")}</div>
        </div>
        <div style={{padding:"18px 22px"}}>
          {error && <div style={{background:"#FEE2E2",color:"#991B1B",padding:"8px 12px",borderRadius:6,fontSize:12,marginBottom:12,border:"1px solid #FCA5A5"}}>{error}</div>}

          <div style={{marginBottom:14}}>
            <label style={{fontSize:11,fontWeight:700,color:"#374151",textTransform:"uppercase",letterSpacing:".5px",display:"block",marginBottom:5}}>{t("tasks.baseline_date")}</label>
            <input type="date" value={baselineDate} onChange={e=>setBaselineDate(e.target.value)}
              style={{width:"100%",padding:"9px 12px",border:"1.5px solid #D1D5DB",borderRadius:7,fontSize:12.5,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}}/>
            <div style={{fontSize:10,color:"#9CA3AF",marginTop:3}}>{t("tasks.is_snapshot_ki_pehchaan_tareekh_label", { isSet: isSet?"v1":"+1" })}</div>
          </div>

          <div style={{marginBottom:14}}>
            <label style={{fontSize:11,fontWeight:700,color:"#374151",textTransform:"uppercase",letterSpacing:".5px",display:"block",marginBottom:5}}>{t("common.reason")} <span style={{color:"#EF4444"}}>*</span></label>
            <textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder={isSet?t("tasks.e_g_project_kickoff_locking_initial"):t("tasks.e_g_monsoon_delay_client_scope")}
              rows={3} style={{width:"100%",padding:"9px 12px",border:"1.5px solid #D1D5DB",borderRadius:7,fontSize:12.5,fontFamily:"inherit",resize:"vertical",outline:"none",boxSizing:"border-box"}}/>
            <div style={{fontSize:10,color:"#9CA3AF",marginTop:3}}>{t("tasks.min_5_characters_audit_log_me")}</div>
          </div>

          {!isSet && (
            <div style={{marginBottom:14}}>
              <label style={{fontSize:11,fontWeight:700,color:"#374151",textTransform:"uppercase",letterSpacing:".5px",display:"block",marginBottom:5}}>{t("common.mode")}</label>
              <div style={{display:"flex",gap:8}}>
                <label style={{flex:1,padding:"10px 12px",border:`2px solid ${rbMode==="auto"?"#7C3AED":"#E5E7EB"}`,borderRadius:7,cursor:"pointer",background:rbMode==="auto"?"#F5F3FF":"white"}}>
                  <input type="radio" checked={rbMode==="auto"} onChange={()=>setRbMode("auto")} style={{marginRight:6}}/>
                  <span style={{fontSize:12,fontWeight:600}}>{t("tasks.auto_shift")}</span>
                  <div style={{fontSize:10,color:"#6B7280",marginLeft:20}}>{t("tasks.shift_all_remaining_tasks_by_n")}</div>
                </label>
                <label style={{flex:1,padding:"10px 12px",border:`2px solid ${rbMode==="manual"?"#7C3AED":"#E5E7EB"}`,borderRadius:7,cursor:"pointer",background:rbMode==="manual"?"#F5F3FF":"white",opacity:.5}}>
                  <input type="radio" checked={rbMode==="manual"} onChange={()=>{}} disabled style={{marginRight:6}}/>
                  <span style={{fontSize:12,fontWeight:600}}>{t("tasks.manual_coming_soon")}</span>
                  <div style={{fontSize:10,color:"#6B7280",marginLeft:20}}>{t("tasks.edit_each_task_individually")}</div>
                </label>
              </div>

              {rbMode==="auto" && (
                <div style={{marginTop:10,padding:"10px 12px",background:"#F9FAFB",borderRadius:7,border:"1px solid #E5E7EB"}}>
                  <label style={{fontSize:11,fontWeight:600,color:"#374151",display:"block",marginBottom:4}}>{t("tasks.shift_remaining_tasks_by")}</label>
                  <div style={{display:"flex",alignItems:"center",gap:6}}>
                    <input type="number" value={shiftDays} onChange={e=>setShiftDays(e.target.value)} style={{width:80,padding:"6px 10px",border:"1.5px solid #D1D5DB",borderRadius:6,fontSize:13,fontFamily:"inherit",outline:"none"}}/>
                    <span style={{fontSize:12,color:"#6B7280"}}>days</span>
                    <span style={{fontSize:10,color:"#9CA3AF",marginLeft:8}}>{t("tasks.delays_pulls_earlier")}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={{display:"flex",gap:8,marginTop:20}}>
            <button onClick={onClose} disabled={loading}
              style={{flex:1,padding:"10px",borderRadius:7,background:"#F3F4F6",border:"1px solid #D1D5DB",fontSize:12.5,fontWeight:600,color:"#374151",cursor:loading?"not-allowed":"pointer"}}>{t("common.cancel")}</button>
            <button onClick={submit} disabled={loading}
              style={{flex:2,padding:"10px",borderRadius:7,background:loading?"#C4B5FD":"linear-gradient(135deg,#7C3AED,#5B21B6)",color:"white",fontSize:12.5,fontWeight:700,border:"none",cursor:loading?"not-allowed":"pointer"}}>
              {loading?t("common.saving"):isSet?t("tasks.confirm_lock_baseline"):t("tasks.confirm_rebaseline")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// BASELINE HISTORY MODAL
// ═══════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════
// TASK TEMPLATE PICKER MODAL
// ═══════════════════════════════════════════════════════════════
function TaskTemplatePickerModal({ projectId, onClose, onApplied }) {
  const [list, setList] = useState(null);
  const [selected, setSelected] = useState(null);
  const [startDate, setStartDate] = useState("");
  const [includeBOQ, setIncludeBOQ] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  // Optional groups: template chunte hi uske saare groups tick hote hain —
  // "sab kuchh hai" default, user jo nahi hai use hataata hai.
  const [groups, setGroups] = useState([]);
  const [preview, setPreview] = useState(null);     // dry_run ka jawab
  const [previewing, setPreviewing] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const [items, setItems] = useState(null);         // read-only kaam ki list
  // "Is project me kaun si drawing chahiye" — section apna save yahan rakhta hai,
  // Apply ke baad hum use bulate hain taaki template lagte hi list bhi save ho.
  const needSaveRef = useRef(null);

  useEffect(() => {
    api.taskTemplates.list().then(r => {
      if (r.success) setList(r.data || []);
      else setError(r.message || "Could not load templates");
    }).catch(e => setError(e.message));
  }, []);

  const tpl = list ? list.find(x => x.id === selected) : null;
  const groupMap = (tpl && tpl.optional_groups) || {};
  // Ready templates ke group teeno bhasha me hain. Jo group pack me nahi
  // hai (aage koi tenant apna banaye) uska DB wala label hi dikhta hai —
  // angrezi sahi, khaali jagah galat.
  const groupLabel = (k) => {
    const key = "tasks.optgroup_" + String(k).toLowerCase();   // keys lowercase hi rehti hain
    const s = t(key);
    return s === key ? (groupMap[k] || k) : s;
  };
  // MySQL JSON keys ka apna kram deta hai (jo dekhne me bemaani lagta hai),
  // isliye jo naam screen par dikh raha hai usi se sort karte hain.
  const groupKeys = Object.keys(groupMap).sort((a, b) => groupLabel(a).localeCompare(groupLabel(b)));
  const isDbTpl = !!tpl && !String(tpl.id).startsWith("villa-");   // VILLA ka apna purana raasta hai

  const pickTemplate = (id) => {
    if (applying) return;
    setSelected(id);
    const nt = list.find(x => x.id === id);
    setGroups(Object.keys((nt && nt.optional_groups) || {}));
    setPreview(null); setItems(null); setShowItems(false);
  };
  const toggleGroup = (k) => setGroups(g => g.includes(k) ? g.filter(x => x !== k) : [...g, k]);

  // Preview — jab bhi template / start date / groups badle, dry_run se
  // ginti aur end date. Thoda ruk kar (350ms) taaki har tick par call na jaaye.
  useEffect(() => {
    if (!selected || !isDbTpl || result) return;
    let dead = false;
    setPreviewing(true);
    const h = setTimeout(async () => {
      try {
        const body = { template_id: selected, dry_run: true, selected_groups: groups };
        if (startDate) body.start_date = startDate;
        const r = await api.taskTemplates.apply(projectId, body);
        if (!dead) setPreview(r.success ? r.data : null);
      } catch (_) { if (!dead) setPreview(null); }
      if (!dead) setPreviewing(false);
    }, 350);
    return () => { dead = true; clearTimeout(h); };
  }, [selected, startDate, groups, isDbTpl, projectId, result]);

  const loadItems = async () => {
    if (items) { setShowItems(s => !s); return; }
    setShowItems(true);
    try {
      const r = await api.taskTemplates.items(selected);
      setItems(r.success ? (r.data || []) : []);
    } catch (_) { setItems([]); }
  };

  const apply = async () => {
    setError("");
    if (!selected) { setError(t("tasks.pick_a_template_first")); return; }
    // Confirm se pehle taaza ginti (dry_run): kitne purane task jaayenge, kis par
    // site ka kaam juda hai. Pehle confirm bina ginti ke tha aur server kaam wale
    // task bhi mita deta tha (TSK-10). Kaam juda ho to server unhe archive tabhi
    // karta hai jab hum saaf `archive_touched` bhejein — warna 409, kuch nahi mitta.
    let pv = null;
    try {
      const dry = { template_id: selected, dry_run: true };
      if (startDate) dry.start_date = startDate;
      if (isDbTpl) dry.selected_groups = groups;
      const pr = await api.taskTemplates.apply(projectId, dry);
      if (pr && pr.success) pv = pr.data;
    } catch (_) { /* ginti na mili — server phir bhi kaam wale task nahi mitayega (409) */ }
    const oldN = pv ? Number(pv.tasks_wiped) || 0 : 0;
    const msg = pv && pv.touched
      ? t("tasks.tpl_confirm_archive", { name: tpl?.name || "", n: oldN, reasons: (pv.touched_reasons || []).join(", ") })
      : oldN > 0 ? t("tasks.tpl_confirm_replace", { name: tpl?.name || "", n: oldN })
      : t("tasks.tpl_confirm_empty", { name: tpl?.name || "" });
    if (!await window.confirmAsync(msg)) return;
    setApplying(true);
    try {
      const body = { template_id: selected, wipe_existing: true, include_boq: includeBOQ };
      if (pv && pv.touched) body.archive_touched = true;
      if (startDate) body.start_date = startDate;
      if (isDbTpl) body.selected_groups = groups;
      const r = await api.taskTemplates.apply(projectId, body);
      if (!r.success) throw new Error(r.message || "Apply failed");
      // Template lag gaya — drawing ki zaroorat bhi save (fail ho to template nahi rukta;
      // section apni galti khud dikhata hai aur Design tab se dobara ho sakta hai).
      try { if (needSaveRef.current) await needSaveRef.current(); } catch (_) {}
      setResult(r.data);
      setTimeout(() => onApplied(), 1500);   // show success briefly
    } catch (e) { setError(e.message); }
    setApplying(false);
  };
  const IND = T.ind, INDL = T.indL;
  const fmtD = (d) => d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(17,24,39,0.45)",zIndex:700,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{background:"white",borderRadius:10,width:680,maxWidth:"94%",maxHeight:"88vh",overflow:"hidden",display:"flex",flexDirection:"column",boxShadow:"0 16px 48px rgba(0,0,0,0.22)",border:`1px solid ${T.b1}`,fontFamily:"'Segoe UI',sans-serif"}}>
        {/* Header — sober: hairline + indigo title, koi gradient nahi */}
        <div style={{padding:"14px 20px",borderBottom:`1px solid ${T.b1}`,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div>
            <div style={{fontSize:9.5,fontWeight:700,letterSpacing:"1.2px",color:T.t4,textTransform:"uppercase",marginBottom:2}}>{t("tasks.project_task_templates")}</div>
            <div style={{fontSize:15,fontWeight:700,color:T.t1}}>{t("tasks.load_task_template")}</div>
            <div style={{fontSize:11,color:T.t3,marginTop:2}}>{t("tasks.pre_built_wbs_with_dependencies_durations")}</div>
          </div>
          <button onClick={onClose} disabled={applying} style={{background:"none",border:`1px solid ${T.b1}`,color:T.t3,width:28,height:28,borderRadius:6,cursor:applying?"not-allowed":"pointer",fontSize:13}}>✕</button>
        </div>

        {/* Body */}
        <div style={{padding:"14px 20px",overflowY:"auto",flex:1}}>
          {error && <div style={{background:T.redL,color:"#991B1B",padding:"8px 12px",borderRadius:6,fontSize:12,marginBottom:12,border:`1px solid ${T.redM}`}}>{error}</div>}
          {result && <div style={{background:T.grnL,color:"#065F46",padding:"10px 14px",borderRadius:7,fontSize:12.5,marginBottom:12,border:`1px solid ${T.grnM}`,fontWeight:600}}>{t("tasks.template_applied_tasks_inserted_tasks_result", { tasks_inserted: result.task_count || result.tasks_inserted, result: result.boq_inserted || 0, total_duration_days: result.total_duration_days })}
            {Number(result.tasks_archived) > 0 && <div style={{fontWeight:400,marginTop:3}}>{t("tasks.tpl_result_archived", { n: result.tasks_archived })}</div>}</div>}

          {!list && !error && <div style={{padding:24,textAlign:"center",color:T.t4,fontSize:12}}>{t("tasks.loading_templates")}</div>}
          {list && list.length === 0 && <div style={{padding:24,textAlign:"center",color:T.t4,fontSize:12}}>{t("tasks.no_templates_available_yet")}</div>}

          {list && list.map(item2 => {
            const isSelected = selected === item2.id;
            const isDb = !String(item2.id).startsWith("villa-");
            return (
              <div key={item2.id} onClick={() => pickTemplate(item2.id)}
                style={{padding:"10px 12px",marginBottom:6,borderRadius:7,border:`1px solid ${isSelected?IND:T.b1}`,boxShadow:isSelected?`inset 3px 0 0 ${IND}`:"none",background:isSelected?INDL:"white",cursor:applying?"wait":"pointer",transition:"all .12s"}}>
                <div style={{display:"flex",alignItems:"flex-start",gap:10}}>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:2}}>
                      <span style={{fontSize:13,fontWeight:700,color:isSelected?IND:T.t1}}>{item2.name}</span>
                      {item2.is_system && <span style={{fontSize:9,fontWeight:700,color:T.t3,border:`1px solid ${T.b2}`,padding:"0 6px",borderRadius:9,letterSpacing:".3px"}}>{t("tasks.tpl_system_badge")}</span>}
                    </div>
                    <div style={{fontSize:11.5,color:T.t3,lineHeight:1.45,marginBottom:5}}>{item2.description}</div>
                    <div style={{display:"flex",gap:10,flexWrap:"wrap",fontSize:10.5,color:T.t3}}>
                      <span><b style={{color:T.t2}}>{item2.activity_count}</b> {t("tasks.tpl_tasks_badge", { n: "" }).trim()}</span>
                      <span>{item2.phase_count} phases · {item2.package_count} packages</span>
                      {isDb && item2.total_duration_days != null && <span style={{color:IND,fontWeight:700}}>{t("tasks.tpl_days_badge", { days: item2.total_duration_days })}</span>}
                      {!isDb && <span>{t("tasks.boq_count_boq_items", { boq_count: item2.boq_count })}</span>}
                    </div>
                  </div>
                  <div style={{width:16,height:16,borderRadius:"50%",border:`1.5px solid ${isSelected?IND:T.b2}`,background:isSelected?IND:"white",flexShrink:0,marginTop:2,display:"flex",alignItems:"center",justifyContent:"center"}}>
                    {isSelected && <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={3}><path d="M20 6L9 17l-5-5"/></svg>}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Options — start date, optional groups, preview */}
          {selected && !result && (
            <div style={{marginTop:14,paddingTop:12,borderTop:`1px solid ${T.b1}`}}>
              <div style={{display:"grid",gridTemplateColumns:"200px 1fr",gap:14,alignItems:"start"}}>
                <div>
                  <label style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.tpl_start_date")}</label>
                  <input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}
                    style={{width:"100%",padding:"7px 9px",border:`1.5px solid ${T.b2}`,borderRadius:6,fontSize:12.5,outline:"none",fontFamily:"inherit",boxSizing:"border-box",color:T.t1}}
                    onFocus={e=>e.target.style.borderColor=IND} onBlur={e=>e.target.style.borderColor=T.b2}/>
                  <div style={{fontSize:10,color:T.t4,marginTop:4,lineHeight:1.4}}>{t("tasks.tpl_start_date_hint")}</div>
                </div>
                {isDbTpl && groupKeys.length > 0 && (
                  <div>
                    <label style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.tpl_optional_groups")}</label>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"3px 12px"}}>
                      {groupKeys.map(k => {
                        const on = groups.includes(k);
                        return (
                          <label key={k} style={{display:"flex",alignItems:"center",gap:7,fontSize:12,color:on?T.t1:T.t3,cursor:"pointer",padding:"3px 0"}}>
                            <input type="checkbox" checked={on} onChange={()=>toggleGroup(k)} style={{accentColor:IND,margin:0}}/>
                            <span>{groupLabel(k)}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div style={{fontSize:10,color:T.t4,marginTop:4}}>{t("tasks.tpl_optional_hint")}</div>
                  </div>
                )}
              </div>

              {/* Preview line — dry_run se, DB ko chhue bina */}
              {isDbTpl && (
                <div style={{marginTop:12,padding:"9px 12px",background:INDL,border:`1px solid ${T.b1}`,borderLeft:`3px solid ${IND}`,borderRadius:6,display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}>
                  {previewing
                    ? <span style={{fontSize:12,color:T.t3}}>{t("tasks.tpl_preview_loading")}</span>
                    : !preview
                    ? <span style={{fontSize:12,color:T.t4}}>—</span>
                    : <>
                        <span style={{fontSize:12.5,fontWeight:700,color:IND}}>{t("tasks.tpl_preview_line", { count: preview.task_count, days: preview.total_duration_days, end: fmtD(preview.end_date) })}</span>
                        {preview.skipped_count > 0 && <span style={{fontSize:10.5,color:T.t3}}>{t("tasks.tpl_preview_skipped", { n: preview.skipped_count })}</span>}
                      </>}
                </div>
              )}
              {/* Purane task ka kya hoga — asli ginti (dry_run), kaam juda ho to archive (TSK-10) */}
              {isDbTpl && !previewing && preview && Number(preview.tasks_wiped) > 0 && (
                <div style={{marginTop:6,padding:"7px 12px",borderRadius:6,fontSize:11.5,lineHeight:1.45,
                  background:preview.touched?T.ambL:T.surfaceB,border:`1px solid ${preview.touched?T.ambM:T.b1}`,color:preview.touched?"#92400E":T.t3}}>
                  {t("tasks.tpl_preview_replace", { n: preview.tasks_wiped })}
                  {preview.touched && <> — {t("tasks.tpl_preview_touched", { reasons: (preview.touched_reasons || []).join(", ") })}</>}
                </div>
              )}

              {/* Is project me kaun si drawing chahiye — template ke hisaab se pehle se tick */}
              <TemplateNeedSection projectId={projectId} template={selected} groups={isDbTpl ? groups : undefined} saveRef={needSaveRef} />

              {/* Read-only: template ke kaam */}
              {isDbTpl && (
                <div style={{marginTop:10}}>
                  <button onClick={loadItems} style={{background:"none",border:"none",padding:0,cursor:"pointer",fontSize:11.5,fontWeight:600,color:IND,fontFamily:"inherit"}}>
                    {showItems ? t("tasks.tpl_hide_tasks") : t("tasks.tpl_view_tasks")} {showItems ? "▴" : "▾"}
                  </button>
                  {showItems && (
                    <div style={{marginTop:6,border:`1px solid ${T.b1}`,borderRadius:6,maxHeight:260,overflowY:"auto"}}>
                      {!items ? <div style={{padding:12,fontSize:11.5,color:T.t4,textAlign:"center"}}>{t("tasks.tpl_loading_tasks")}</div> : (
                        <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
                          <thead><tr style={{background:T.surfaceB,position:"sticky",top:0}}>
                            <th style={{textAlign:"left",padding:"5px 8px",fontWeight:700,color:T.t3,fontSize:9.5,textTransform:"uppercase",letterSpacing:".3px",borderBottom:`1px solid ${T.b1}`}}>#</th>
                            <th style={{textAlign:"left",padding:"5px 8px",fontWeight:700,color:T.t3,fontSize:9.5,textTransform:"uppercase",letterSpacing:".3px",borderBottom:`1px solid ${T.b1}`}}>{t("tasks.tpl_col_task")}</th>
                            <th style={{textAlign:"right",padding:"5px 8px",fontWeight:700,color:T.t3,fontSize:9.5,textTransform:"uppercase",letterSpacing:".3px",borderBottom:`1px solid ${T.b1}`}}>{t("tasks.tpl_col_days")}</th>
                            <th style={{textAlign:"left",padding:"5px 8px",fontWeight:700,color:T.t3,fontSize:9.5,textTransform:"uppercase",letterSpacing:".3px",borderBottom:`1px solid ${T.b1}`}}>{t("tasks.tpl_col_after")}</th>
                            <th style={{textAlign:"left",padding:"5px 8px",fontWeight:700,color:T.t3,fontSize:9.5,textTransform:"uppercase",letterSpacing:".3px",borderBottom:`1px solid ${T.b1}`}}>{t("tasks.tpl_col_role")}</th>
                          </tr></thead>
                          <tbody>
                            {items.map(it => {
                              const skipped = it.optional_group && !groups.includes(it.optional_group);
                              const parent = it.depth < 2;
                              return (
                                <tr key={it.no} style={{background:parent?(it.depth===0?INDL:T.surfaceB):"white",opacity:skipped?0.45:1}}>
                                  <td style={{padding:"3px 8px",fontFamily:"monospace",color:T.t3,whiteSpace:"nowrap",borderBottom:`1px solid ${T.sltL}`}}>{it.no}</td>
                                  <td style={{padding:"3px 8px",fontWeight:parent?700:400,color:T.t1,paddingLeft:8+it.depth*12,borderBottom:`1px solid ${T.sltL}`,textDecoration:skipped?"line-through":"none"}}>{it.name}{it.floor&&it.floor!=="ALL"&&<span style={{marginLeft:6,fontSize:9,color:T.t4,border:`1px solid ${T.b1}`,padding:"0 4px",borderRadius:3}}>{it.floor}</span>}</td>
                                  <td style={{padding:"3px 8px",textAlign:"right",color:T.t2,borderBottom:`1px solid ${T.sltL}`}}>{parent?"":it.duration_days}</td>
                                  <td style={{padding:"3px 8px",fontFamily:"monospace",color:T.t3,whiteSpace:"nowrap",borderBottom:`1px solid ${T.sltL}`}}>{(it.deps||[]).map(d=>d.predecessor_no+" "+d.dep_type+(d.lag_days>0?" +"+d.lag_days+"d":"")).join("; ")}</td>
                                  <td style={{padding:"3px 8px",color:T.t3,whiteSpace:"nowrap",borderBottom:`1px solid ${T.sltL}`}}>{parent?"":(it.role||"")}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!isDbTpl && (
                <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:T.t2,marginTop:10,cursor:"pointer"}}>
                  <input type="checkbox" checked={includeBOQ} onChange={e=>setIncludeBOQ(e.target.checked)} style={{accentColor:IND}}/>
                  <span>{t("tasks.include_boq_items_recommended")}</span>
                </label>
              )}
              <div style={{marginTop:10,fontSize:11,color:T.t3,borderLeft:`2px solid ${T.amb}`,paddingLeft:9}}>
                {t("tasks.template_load_karne_par_project_ke")} <b style={{color:T.t2}}>{t("tasks.maujooda_gantt_tasks_replace")}</b> {t("tasks.ho_jaayenge_sirf_yeh_template_rahega")}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{padding:"12px 20px",borderTop:`1px solid ${T.b1}`,display:"flex",justifyContent:"flex-end",gap:8}}>
          <button onClick={onClose} disabled={applying} style={{padding:"7px 14px",borderRadius:6,background:"white",border:`1px solid ${T.b2}`,fontSize:12.5,fontWeight:600,color:T.t2,cursor:applying?"not-allowed":"pointer",fontFamily:"inherit"}}>{t("common.cancel")}</button>
          <button onClick={apply} disabled={!selected || applying || result} style={{padding:"7px 16px",borderRadius:6,background:(!selected||applying||result)?T.b2:IND,color:"white",fontSize:12.5,fontWeight:700,border:"none",cursor:(!selected||applying||result)?"not-allowed":"pointer",fontFamily:"inherit"}}>
            {applying ? t("estimate.applying") : result ? t("tasks.done") : t("tasks.apply_template")}
          </button>
        </div>
      </div>
    </div>
  );
}

function BaselineHistoryModal({ projectId, canBaseline, onClose, onDeleted }) {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [showDelete, setShowDelete] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api.baseline.history(projectId).then(r => {
      if (r.success) setHistory(r.data || []);
      else setError(r.message || "Failed to load");
    }).catch(e => setError(e.message));
  }, [projectId]);

  const handleDelete = async () => {
    setError("");
    if (deleteReason.trim().length < 5) { setError(t("tasks.reason_must_be_at_least_5")); return; }
    setDeleting(true);
    try {
      const r = await api.baseline.clear(projectId, { reason: deleteReason });
      if (!r.success) throw new Error(r.message);
      if (onDeleted) onDeleted();
    } catch(e) { setError(e.message || "Delete failed"); }
    setDeleting(false);
  };

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.55)",zIndex:700,display:"flex",alignItems:"center",justifyContent:"center",backdropFilter:"blur(3px)"}}>
      <div style={{background:"white",borderRadius:14,width:640,maxWidth:"92%",maxHeight:"85vh",boxShadow:"0 24px 64px rgba(0,0,0,0.4)",overflow:"hidden",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif"}}>
        <div style={{background:"linear-gradient(135deg,#7C3AED,#5B21B6)",padding:"16px 22px",color:"white",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div>
            <div style={{fontSize:10,fontWeight:700,letterSpacing:"1.5px",opacity:0.8,marginBottom:3}}>{t("tasks.project_baseline")}</div>
            <div style={{fontSize:16,fontWeight:700}}>{t("tasks.history")}</div>
          </div>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.2)",border:"none",color:"white",width:30,height:30,borderRadius:6,cursor:"pointer",fontSize:14,fontWeight:700}}>✕</button>
        </div>
        <div style={{padding:"18px 22px",overflow:"auto"}}>
          {error && <div style={{padding:12,background:"#FEE2E2",color:"#991B1B",borderRadius:7,fontSize:12}}>{error}</div>}
          {!history && !error && <div style={{padding:24,textAlign:"center",color:"#94A3B8",fontSize:12}}>{t("common.loading_2")}</div>}
          {history && history.length === 0 && <div style={{padding:24,textAlign:"center",color:"#94A3B8",fontSize:12}}>{t("tasks.no_baselines_yet")}</div>}
          {history && history.map(b => (
            <div key={b.id} style={{padding:"12px 14px",marginBottom:8,background:b.is_current?"#F5F3FF":"#F9FAFB",border:`1px solid ${b.is_current?"#A78BFA":"#E5E7EB"}`,borderLeft:`4px solid ${b.is_current?"#7C3AED":"#9CA3AF"}`,borderRadius:7}}>
              <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:4}}>
                <span style={{fontSize:14,fontWeight:800,color:b.is_current?"#5B21B6":"#374151"}}>{t("tasks.baseline_vversion", { version: b.version })}</span>
                {b.is_current && <span style={{background:"#7C3AED",color:"white",fontSize:9,fontWeight:700,padding:"2px 7px",borderRadius:10,letterSpacing:".4px"}}>CURRENT</span>}
                <span style={{fontSize:10,color:"#6B7280",marginLeft:"auto"}}>{b.task_count} tasks</span>
              </div>
              <div style={{fontSize:11,color:"#6B7280",marginBottom:4}}>
                {b.set_at ? new Date(b.set_at).toLocaleString("en-IN",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—"}
                {t("estimate.by")}<b>{b.set_by_name || "—"}</b>
              </div>
              {b.reason && <div style={{fontSize:12,color:"#374151",fontStyle:"italic",background:"white",padding:"6px 10px",borderRadius:5,border:"1px solid #E5E7EB"}}>"{b.reason}"</div>}
            </div>
          ))}

          {/* Danger zone — admin/PM only, collapsed by default */}
          {canBaseline && history && history.length > 0 && (
            <div style={{marginTop:18,paddingTop:14,borderTop:"1px dashed #E5E7EB"}}>
              {!showDelete ? (
                <button onClick={()=>setShowDelete(true)} style={{fontSize:10.5,color:"#94A3B8",background:"none",border:"none",cursor:"pointer",textDecoration:"underline",padding:"4px 0"}}>
                 {t("tasks.need_to_delete_all_baselines_admin")}
                </button>
              ) : (
                <div style={{background:"#FEF2F2",border:"1px solid #FECACA",borderRadius:7,padding:"12px 14px"}}>
                  <div style={{fontSize:11.5,fontWeight:700,color:"#991B1B",marginBottom:6,display:"flex",alignItems:"center",gap:6}}>{t("tasks.delete_all_baselines")}</div>
                  <div style={{fontSize:10.5,color:"#7F1D1D",marginBottom:10}}><Rich k="tasks.ye_action_saari_baseline_versions_history" params={{ history: history.length }} /></div>
                  {error && <div style={{fontSize:11,color:"#991B1B",marginBottom:8,fontWeight:600}}>{error}</div>}
                  <label style={{fontSize:10,fontWeight:700,color:"#7F1D1D",textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("common.reason")} <span style={{color:"#DC2626"}}>*</span></label>
                  <input value={deleteReason} onChange={e=>setDeleteReason(e.target.value)} placeholder={t("tasks.why_deleting_baselines")}
                    style={{width:"100%",padding:"7px 10px",border:"1.5px solid #FCA5A5",borderRadius:6,fontSize:12,fontFamily:"inherit",outline:"none",boxSizing:"border-box",marginBottom:10}}/>
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={()=>{setShowDelete(false);setDeleteReason("");setError("");}} disabled={deleting}
                      style={{flex:1,padding:"7px",borderRadius:6,background:"white",border:"1px solid #D1D5DB",fontSize:11.5,fontWeight:600,color:"#374151",cursor:deleting?"not-allowed":"pointer"}}>{t("common.cancel")}</button>
                    <button onClick={handleDelete} disabled={deleting}
                      style={{flex:1,padding:"7px",borderRadius:6,background:deleting?"#FCA5A5":"linear-gradient(135deg,#DC2626,#991B1B)",color:"white",fontSize:11.5,fontWeight:700,border:"none",cursor:deleting?"not-allowed":"pointer"}}>
                      {deleting?t("common.deleting"):t("tasks.delete_all_baselines_2")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Inline Gantt for project detail ──────────────────────────────
function PTGantt({tasks, cpm, phaseCodeMap, collapsed, onToggleCollapse, ganttScale, ganttRange, onRemoveDep, onAddDep, onCascadeFix}){
  // HTML-overlay dep panel: hover shows preview, click PINS it so you can interact
  const [hoveredId, setHoveredId]   = React.useState(null);
  const [pinnedId,  setPinnedId]    = React.useState(null);
  const [panelPos,  setPanelPos]    = React.useState({x:0,y:0}); // locked when row entered
  const [addSearchQ, setAddSearchQ] = React.useState("");
  const mousePosRef = React.useRef({x:0,y:0}); // live ref, no re-render
  const leaveTimer  = React.useRef(null);
  const wrapRef     = React.useRef(null);

  const handleRowEnter = (id, clientY) => {
    clearTimeout(leaveTimer.current);
    setHoveredId(id);
    const rect = wrapRef.current?.getBoundingClientRect();
    const vw = typeof window!=="undefined"?window.innerWidth:1200;
    const vh = typeof window!=="undefined"?window.innerHeight:800;
    const idealX = rect ? rect.left + 245 : 245;
    setPanelPos({
      x: Math.min(idealX, vw - 270),
      y: Math.min((clientY||0) + 10, vh - 240),
    });
  };
  const handleRowLeave = () => {
    leaveTimer.current = setTimeout(()=>setHoveredId(null), 350);
  };
  const handlePanelEnter = () => clearTimeout(leaveTimer.current);
  const handlePanelLeave = () => { leaveTimer.current = setTimeout(()=>setHoveredId(null), 350); };
  const handleRowClick  = (id) => { setPinnedId(p=>p===id?null:id); setAddSearchQ(""); };

  const activeId = pinnedId ?? hoveredId; // pinned wins
  const cmap=(cpm&&cpm.map)||{};
  const pcm=phaseCodeMap||{};
  const hasCpm=cpm&&Object.keys(cmap).length>0;
  const scale = ganttScale || "month";
  // Flatten respecting the collapse map (level dropdown writes it; chevrons toggle it)
  const allFlat=(function flatD(list,depth=0,out=[]){
    list.forEach(t=>{
      out.push({...t,level:depth+1,_depth:depth});
      const isOpen = !(collapsed&&collapsed[t.id]);
      if(t.children?.length && isOpen) flatD(t.children,depth+1,out);
    });
    return out;
  })(tasks);

  // ── Date range computation ────────────────────────────────────
  const today = new Date();
  const todayStr = isoDate(today);
  const MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  const allDates = allFlat.flatMap(t=>[t.baseStart,t.baseEnd,t.actualStart].filter(Boolean)).map(d=>new Date(d).getTime()).filter(n=>!isNaN(n));
  allDates.push(today.getTime());
  const rawMin = allDates.length ? Math.min(...allDates) : today.getTime();
  const rawMax = allDates.length ? Math.max(...allDates) : today.getTime();

  // User date range override
  const rangeFrom = ganttRange?.from ? new Date(ganttRange.from).getTime() : null;
  const rangeTo   = ganttRange?.to   ? new Date(ganttRange.to).getTime()   : null;

  // pxPerDay by scale
  const PX_PER_DAY = {week:18, month:1.5, quarter:0.55, year:0.22}[scale] || 1.5;
  const pxPerMs = PX_PER_DAY / 86400000;

  // pStart / pEnd: user range > auto from data
  let pStart, pEnd;
  if(rangeFrom&&rangeTo){ pStart=new Date(rangeFrom); pEnd=new Date(rangeTo); }
  else {
    pStart=new Date(rawMin); pEnd=new Date(rawMax);
    if(scale==="week"){ pStart.setDate(pStart.getDate()-7);   pEnd.setDate(pEnd.getDate()+14); }
    else if(scale==="month"){ pStart.setDate(1); pStart.setMonth(pStart.getMonth()-1); pEnd.setDate(1); pEnd.setMonth(pEnd.getMonth()+2); }
    else if(scale==="quarter"){ pStart.setMonth(Math.floor(pStart.getMonth()/3)*3,1); pEnd.setMonth(Math.floor(pEnd.getMonth()/3)*3+6,1); }
    else { pStart.setMonth(0,1); pEnd.setMonth(12,1); }
  }

  // ── Build header CELLS based on scale ────────────────────────
  // Each cell = {key, label, start(Date), widthPx}
  const CELLS=[];
  if(scale==="week"){
    let d=new Date(pStart); d.setDate(d.getDate()-d.getDay()); // snap to Sunday
    while(d<=pEnd){
      const wNo = Math.ceil((d-new Date(d.getFullYear(),0,1))/604800000);
      const lbl=`W${wNo}`;
      CELLS.push({key:d.toISOString(),label:lbl,sublabel:`${MN[d.getMonth()]}`,start:new Date(d),widthPx:PX_PER_DAY*7,yr:d.getFullYear(),mo:d.getMonth()});
      d.setDate(d.getDate()+7);
    }
  } else if(scale==="month"){
    let d=new Date(pStart.getFullYear(),pStart.getMonth(),1);
    while(d<=pEnd){ const yr=d.getFullYear(),mo=d.getMonth(); CELLS.push({key:`${yr}-${mo}`,label:MN[mo],sublabel:String(yr),start:new Date(d),widthPx:PX_PER_DAY*new Date(yr,mo+1,0).getDate(),yr,mo}); d=new Date(yr,mo+1,1); }
  } else if(scale==="quarter"){
    let d=new Date(pStart.getFullYear(),Math.floor(pStart.getMonth()/3)*3,1);
    while(d<=pEnd){ const yr=d.getFullYear(),q=Math.floor(d.getMonth()/3); const qDays=[92,91,92,92][q]; CELLS.push({key:`${yr}-Q${q}`,label:`Q${q+1}`,sublabel:String(yr),start:new Date(d),widthPx:PX_PER_DAY*qDays,yr,mo:d.getMonth()}); d=new Date(yr,q*3+3,1); }
  } else { // year
    let d=new Date(pStart.getFullYear(),0,1);
    while(d<=pEnd){ const yr=d.getFullYear(); const leap=yr%4===0&&(yr%100!==0||yr%400===0); CELLS.push({key:`${yr}`,label:String(yr),sublabel:"",start:new Date(d),widthPx:PX_PER_DAY*(leap?366:365),yr,mo:0}); d=new Date(yr+1,0,1); }
  }
  if(!CELLS.length) CELLS.push({key:"empty",label:"",sublabel:"",start:new Date(pStart),widthPx:100,yr:today.getFullYear(),mo:today.getMonth()});

  // Build X-axis from cells
  const cellX=[];  // {start,x} for each cell start
  let cx=0; CELLS.forEach(c=>{ cellX.push({t:c.start.getTime(),x:cx}); cx+=c.widthPx; });
  const chartWidth = cx;
  const ROW_H=30, LBL_W=270, HDR_H=28, HDR2_H=18;
  const toX=(ds)=>{if(!ds)return null;const ms=new Date(ds).getTime()-pStart.getTime();if(isNaN(ms))return null;return LBL_W+ms*pxPerMs;};
  // End tareekh kaam ka AAKHRI din hai — bar us din ke khatam hone tak (TSK-17)
  const toXEnd=(ds)=>{const x=toX(ds);return x==null?null:x+PX_PER_DAY;};
  const todayX=toX(todayStr);
  const TOTAL_HEADER=HDR_H+HDR2_H;
  const TOTAL_W=LBL_W+chartWidth;
  const TOTAL_H=TOTAL_HEADER+allFlat.length*ROW_H;
  const pxPerDay=PX_PER_DAY;

  // ── Dependency maps (for hover highlight) ────────────────────
  // predsMap[id] = [dep ids this task depends on]
  // succMap[id]  = [ids that depend on this task]
  // Jodein server ke `deps` se (edge table; jahan edge nahi wahan purana JSON
  // FS+0) — list, editor aur re-plan wali hi jodein (TSK-16). Purana server
  // `deps` na bheje to JSON.
  const predsMap={}, succMap={};
  allFlat.forEach(t=>{
    const deps=Array.isArray(t.deps)?t.deps.map(d=>Number(d.id)):Array.isArray(t.dependencies)?t.dependencies.map(Number):[];
    predsMap[t.id]=deps;
    deps.forEach(d=>{ succMap[d]=succMap[d]||[]; succMap[d].push(t.id); });
  });
  // ── Broken dep detection — jod ka TYPE aur GAP dekh kar (TSK-03) ──
  // Pehle har jod FS maan kar `pred.end > succ.start` — har "saath" (SS) jod
  // ka teer laal '⚠' dikhta tha jabki tareekhein us jod ko maanti thin.
  //   FS: succ.start >= pred.end + gap   (usi din haath-badli chalti hai)
  //   SS: succ.start >= pred.start + gap
  const depInfo = {}; // "predId-succId" → {type, lag}
  allFlat.forEach(t=>{ (Array.isArray(t.deps)?t.deps:[]).forEach(d=>{ depInfo[`${Number(d.id)}-${t.id}`]={type:d.dep_type==="SS"?"SS":"FS",lag:Number(d.lag_days)||0}; }); });
  const dDiff=(a,b)=>Math.round((new Date(String(b).slice(0,10)+"T00:00:00Z")-new Date(String(a).slice(0,10)+"T00:00:00Z"))/86400000);
  const brokenSet = new Set(); // "predId-succId" keys
  allFlat.forEach(t=>{
    (predsMap[t.id]||[]).forEach(depId=>{
      const pred = allFlat.find(x=>x.id===depId);
      const info = depInfo[`${depId}-${t.id}`] || {type:"FS",lag:0};
      const anchor = info.type==="SS" ? pred?.baseStart : pred?.baseEnd;
      if(pred && anchor && t.baseStart && dDiff(anchor, t.baseStart) < info.lag)
        brokenSet.add(`${depId}-${t.id}`);
    });
  });

  const hovPreds = activeId ? (predsMap[activeId]||[]) : [];
  const hovSuccs = activeId ? (succMap[activeId]||[])  : [];

  // bar positions for arrows
  const pos={};
  allFlat.forEach((t,i)=>{ pos[t.id]={y:TOTAL_HEADER+i*ROW_H+ROW_H/2, bx1:toX(t.baseStart), bx2:toXEnd(t.baseEnd)}; });

  const phaseColors=["#1E3A5F","#1A4731","#4A1942","#3D2900","#1A2E4A","#2D1B4E","#1F3A2F"];

  const LG={display:"flex",alignItems:"center",gap:5,fontSize:11};
  return(
   <div ref={wrapRef}>
    {/* Legend */}
    <div style={{display:"flex",alignItems:"center",gap:14,padding:"8px 14px",fontSize:10.5,color:T.t3,borderBottom:`1px solid ${T.b1}`,flexWrap:"wrap",background:"#F8FAFC"}}>
      <span style={LG}><span style={{width:20,height:6,borderRadius:3,background:"#3B82F6",opacity:0.45,display:"inline-block"}}/>{t("tasks.planned")}</span>
      <span style={LG}><span style={{width:20,height:9,borderRadius:3,background:T.grn,opacity:0.9,display:"inline-block"}}/>{t("tasks.actual")}</span>
      <span style={LG}><span style={{width:20,height:6,borderRadius:3,background:"#DC2626",display:"inline-block"}}/><b style={{color:"#DC2626"}}>{t("tasks.critical")}</b></span>
      <span style={LG}><span style={{width:20,height:3,background:"#CBD5E1",display:"inline-block"}}/>{t("tasks.slack")}</span>
      <span style={LG}><svg width={22} height={10}><path d="M0,5 H14" stroke="#94A3B8" strokeWidth={1.5}/><path d="M14,2 L20,5 L14,8Z" fill="#94A3B8"/></svg>{t("tasks.dependency")}</span>
      {!hasCpm&&<span style={{color:"#F59E0B",fontSize:10,fontStyle:"italic"}}>{t("tasks.critical_path_load_ho_raha")}</span>}
      {allFlat.length===0&&<span style={{color:T.t4,fontSize:10,fontStyle:"italic"}}>{t("tasks.koi_task_nahi_dates_set_karo")}</span>}
    </div>

    <svg width={TOTAL_W} height={TOTAL_H} style={{display:"block",fontFamily:"'Segoe UI',sans-serif",minWidth:TOTAL_W}}>
      <defs>
        {/* Clip task names to label column — no overflow into bar area */}
        <clipPath id="gantt-lbl-clip">
          <rect x={0} y={0} width={LBL_W-6} height={TOTAL_H}/>
        </clipPath>
      </defs>
      {/* ── MONTH HEADER ── */}
      <rect x={0} y={0} width={TOTAL_W} height={TOTAL_HEADER} fill="#0D1B2A"/>
      <rect x={0} y={0} width={LBL_W} height={TOTAL_HEADER} fill="#0D1B2A"/>
      <text x={12} y={HDR_H/2+5} fontSize={10} fill="rgba(255,255,255,0.5)" fontWeight="600">{t("tasks.phase_code")}</text>
      <text x={12} y={HDR_H+HDR2_H/2+4} fontSize={9} fill="rgba(255,255,255,0.35)">{t("tasks.task_name")}</text>
      {/* Dynamic scale cells */}
      {(()=>{
        let cx=LBL_W;
        return CELLS.map((cell,i)=>{
          const x=cx; cx+=cell.widthPx;
          const isCurrentPeriod=cell.yr===today.getFullYear()&&(scale!=="week"?cell.mo===today.getMonth():Math.abs(cell.start-today)<7*86400000);
          return(<g key={cell.key}>
            <rect x={x} y={0} width={cell.widthPx} height={HDR_H} fill={i%2===0?"#0D1B2A":"#13223A"}/>
            <rect x={x} y={HDR_H} width={cell.widthPx} height={HDR2_H} fill={i%2===0?"#162032":"#111827"}/>
            {cell.widthPx>16&&<text x={x+cell.widthPx/2} y={HDR_H/2+5} textAnchor="middle" fontSize={Math.min(9,cell.widthPx/3.5)} fontWeight="700" fill={isCurrentPeriod?"#FCD34D":"rgba(255,255,255,0.7)"}>{cell.label}</text>}
            {cell.widthPx>20&&cell.sublabel&&<text x={x+cell.widthPx/2} y={HDR_H+HDR2_H/2+4} textAnchor="middle" fontSize={7.5} fill="rgba(255,255,255,0.4)">{cell.sublabel}</text>}
            <line x1={x} y1={0} x2={x} y2={TOTAL_HEADER} stroke="rgba(255,255,255,0.06)" strokeWidth={1}/>
          </g>);
        });
      })()}
      <line x1={LBL_W} y1={0} x2={LBL_W} y2={TOTAL_H} stroke="rgba(255,255,255,0.12)" strokeWidth={1}/>

      {/* ── CHART AREA CLICK-TO-DISMISS — clicking bars/chart closes panel ── */}
      <rect x={LBL_W} y={TOTAL_HEADER} width={chartWidth} height={Math.max(0,TOTAL_H-TOTAL_HEADER)}
        fill="transparent"
        onClick={()=>{setPinnedId(null);setHoveredId(null);}}
        onMouseEnter={handleRowLeave}/>

      {/* ── TASK ROWS ── */}
      {allFlat.map((t,i)=>{
        const y=TOTAL_HEADER+i*ROW_H;
        const isPhase=t._depth===0;
        const isPkg=t._depth===1;
        const hasKids=t.children?.length>0;
        const isOpen=!(collapsed&&collapsed[t.id]);
        const bx1=toX(t.baseStart), bx2=toXEnd(t.baseEnd);
        const ax1=toX(t.actualStart), ax2=t.actualEnd?toXEnd(t.actualEnd):todayX;
        // min 4px so 1-day tasks always visible
        const bw=bx1!=null&&bx2!=null?Math.max(4,bx2-bx1):0;
        const prog=Number(t.progress)||0;
        const aw=ax1!=null&&ax2!=null?Math.max(4,(ax2-ax1)*prog/100):0;
        const indent=t._depth*14;
        const crit=cmap[t.id]?.is_critical;
        const slack=cmap[t.id]?.slack;
        const pcd=pcm[t.id]||{};
        const rowBg=isPhase?(phaseColors[allFlat.filter((x,j)=>j<i&&x._depth===0).length%phaseColors.length]||"#1E3A5F"):i%2===0?"#FAFBFC":"white";
        const textFill=isPhase?"rgba(255,255,255,0.9)":crit?"#DC2626":"#1E293B";
        const barColor=isPhase?"#60A5FA":crit?"#DC2626":T.blu;
        const name=t.name||"";
        const codeLbl=pcd.code||t.no||"";

        return(<g key={t.id}>
          {/* row background — hover/click handlers; leave handled at wrapper level */}
          {(()=>{
            const isPred = hovPreds.includes(t.id);
            const isSucc = hovSuccs.includes(t.id);
            const isAct  = activeId===t.id;
            const isPinned = pinnedId===t.id;
            const hlBg = isPinned?"#DBEAFE":isPred?"#EFF6FF":isSucc?"#FFF7ED":isAct?"#F0F9FF":rowBg;
            // Full-width background only — no pointer events (trigger rect rendered LAST so it's on top)
            return <rect x={0} y={y} width={TOTAL_W} height={ROW_H} fill={hlBg} style={{pointerEvents:"none"}}/>;
          })()}
          {/* dep highlight left rail */}
          {hovPreds.includes(t.id)&&<rect x={0} y={y} width={4} height={ROW_H} fill="#3B82F6"/>}
          {hovSuccs.includes(t.id)&&<rect x={0} y={y} width={4} height={ROW_H} fill="#F59E0B"/>}
          {/* phase left accent */}
          {isPhase&&<rect x={0} y={y} width={4} height={ROW_H} fill={pcd.phaseColor||"#3B82F6"}/>}
          {!isPhase&&crit&&!hovPreds.includes(t.id)&&!hovSuccs.includes(t.id)&&<rect x={0} y={y} width={3} height={ROW_H} fill="#DC2626"/>}
          {/* pin indicator */}
          {pinnedId===t.id&&<rect x={0} y={y} width={TOTAL_W} height={ROW_H} fill="none" stroke="#2563EB" strokeWidth={1.5} opacity={0.7}/>}
          {/* row bottom border */}
          <line x1={0} y1={y+ROW_H} x2={TOTAL_W} y2={y+ROW_H} stroke={isPhase?"rgba(255,255,255,0.08)":"#F1F5F9"} strokeWidth={isPhase?1:0.5}/>
          {/* month grid lines */}
          {(()=>{let cx2=0;return CELLS.map((c,mi)=>{const lx=LBL_W+cx2;cx2+=c.widthPx;return <line key={mi} x1={lx} y1={y} x2={lx} y2={y+ROW_H} stroke={isPhase?"rgba(255,255,255,0.04)":"#F1F5F9"} strokeWidth={0.5}/>;});})()}

          {/* collapse/expand triangle (phase + package) */}
          {hasKids&&onToggleCollapse&&(
            <g onClick={()=>onToggleCollapse(t.id)} style={{cursor:"pointer"}}>
              <rect x={indent+4} y={y+ROW_H/2-7} width={14} height={14} rx={3} fill={isPhase?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.06)"}/>
              <path d={isOpen?`M${indent+7},${y+ROW_H/2-2} L${indent+11},${y+ROW_H/2+3} L${indent+15},${y+ROW_H/2-2}`:`M${indent+8},${y+ROW_H/2-3} L${indent+14},${y+ROW_H/2+1} L${indent+8},${y+ROW_H/2+5}`} fill={isPhase?"white":T.t3} strokeWidth={0}/>
            </g>
          )}
          {!hasKids&&<circle cx={indent+11} cy={y+ROW_H/2} r={3} fill={pcd.phaseColor||"#94A3B8"} opacity={0.6}/>}

          {/* Phase code pill */}
          {codeLbl&&<g>
            <rect x={indent+22} y={y+ROW_H/2-8} width={codeLbl.length*6.5+8} height={16} rx={4} fill={isPhase?(pcd.phaseColor||"#3B82F6"):(pcd.phaseColor||"#E2E8F0")} opacity={isPhase?0.9:0.7}/>
            <text x={indent+22+codeLbl.length*3.25+4} y={y+ROW_H/2+4} textAnchor="middle" fontSize={isPhase?9.5:8.5} fontWeight="700" fill="white">{codeLbl}</text>
          </g>}

          {/* Task name — full text, clipped to label column */}
          <text x={indent+22+codeLbl.length*6.5+14} y={y+ROW_H/2+4} fontSize={isPhase?11:isPkg?10.5:10} fontWeight={isPhase?700:isPkg?600:400} fill={textFill} clipPath="url(#gantt-lbl-clip)"><title>{name}</title>{name}</text>

          {/* BARS */}
          {/* slack tail */}
          {!crit&&slack>0&&bx2!=null&&pxPerDay>0&&<rect x={bx2} y={y+ROW_H/2-1.5} width={Math.max(3,Math.min(slack*pxPerDay,pxPerDay*240))} height={3} rx={1.5} fill="#CBD5E1" opacity={0.8}/>}
          {/* planned bar */}
          {bx1!=null&&bw>0&&<rect x={bx1} y={y+ROW_H/2-(isPhase?4:3)} width={bw} height={isPhase?8:6} rx={isPhase?3:2} fill={barColor} fillOpacity={crit?0.55:isPhase?0.5:0.38}/>}
          {/* actual/progress fill on planned bar */}
          {bx1!=null&&bw>0&&prog>0&&<rect x={bx1} y={y+ROW_H/2-(isPhase?4:3)} width={Math.max(3,bw*prog/100)} height={isPhase?8:6} rx={isPhase?3:2} fill={t.status==="Completed"?T.grn:barColor} fillOpacity={0.9}/>}
          {/* actual bar (separate, when actual dates differ) */}
          {ax1!=null&&aw>0&&t.actualStart&&<rect x={ax1} y={y+ROW_H/2+2} width={aw} height={4} rx={2} fill={t.status==="Completed"?T.grn:T.blu} fillOpacity={0.85}/>}
          {/* dhyan dot */}
          {t.dhyanRakhen&&bx1!=null&&<circle cx={bx1-6} cy={y+ROW_H/2} r={3.5} fill="#F59E0B" opacity={0.9}/>}
          {/* ── HOVER TRIGGER — rendered LAST so it sits on top of all text/pills ── */}
          <rect x={0} y={y} width={LBL_W} height={ROW_H} fill="transparent"
            onMouseEnter={e=>handleRowEnter(t.id, e.clientY)}
            onMouseLeave={handleRowLeave}
            onClick={()=>handleRowClick(t.id)}
            style={{cursor:"pointer"}}/>
        </g>);
      })}

      {/* ── DEPENDENCY ARROWS — highlighted when hovered ── */}
      {allFlat.map(t=>{
        const deps=predsMap[t.id]||[];
        return deps.map(dep=>{
          const a=pos[Number(dep)], b=pos[t.id];
          if(!a||!b||a.bx2==null||b.bx1==null) return null;
          // SS (saath) teer pred ki SHURUAAT se, FS pred ke khatam hone se
          const isSS=(depInfo[`${Number(dep)}-${t.id}`]||{}).type==="SS";
          const x1=isSS&&a.bx1!=null?a.bx1:a.bx2, y1=a.y, x2=b.bx1, y2=b.y;
          const mx=x1+Math.max(10,(x2-x1)*0.4);
          // highlight if either endpoint is hovered
          const isBroken = brokenSet.has(`${dep}-${t.id}`);
          const isHl = hoveredId===t.id || hoveredId===Number(dep);
          const clr = isBroken?"#EF4444":hoveredId===Number(dep)?"#F59E0B":hoveredId===t.id?"#3B82F6":"#64748B";
          return(<g key={`${t.id}-${dep}`} opacity={isHl||isBroken?1:0.38}>
            <path d={`M${x1},${y1} H${mx} V${y2} H${x2-4}`} fill="none" stroke={clr} strokeWidth={isHl||isBroken?2:1.2} strokeDasharray={isBroken?"4,2":undefined}/>
            <path d={`M${x2-5},${y2-3} L${x2},${y2} L${x2-5},${y2+3}Z`} fill={clr}/>
            {isBroken&&<text x={(x1+x2)/2} y={Math.min(y1,y2)-3} textAnchor="middle" fontSize={8} fill="#EF4444" fontWeight="700">⚠</text>}
          </g>);
        });
      })}
      {/* ── TODAY LINE ── */}
      {todayX!=null&&<g>
        <line x1={todayX} y1={TOTAL_HEADER} x2={todayX} y2={TOTAL_H} stroke="#EF4444" strokeWidth={1.5} strokeDasharray="5,3" opacity={0.8}/>
        <rect x={todayX-16} y={TOTAL_HEADER-14} width={32} height={13} rx={4} fill="#EF4444"/>
        <text x={todayX} y={TOTAL_HEADER-4} textAnchor="middle" fontSize={7.5} fill="white" fontWeight="800">TODAY</text>
      </g>}
    </svg>

    {/* ── HTML DEP PANEL — floats near cursor, stays alive on mouse-enter ── */}
    {(()=>{
      const tid = pinnedId ?? hoveredId;
      if(!tid) return null;
      const task = allFlat.find(t=>t.id===tid);
      if(!task) return null;
      const preds = (predsMap[tid]||[]).map(id=>allFlat.find(t=>t.id===id)).filter(Boolean);
      const succs = (succMap[tid]||[]).map(id=>allFlat.find(t=>t.id===id)).filter(Boolean);
      if(preds.length===0 && succs.length===0 && !pinnedId) return null;
      const isPinned = pinnedId===tid;
      const px = Math.min(panelPos.x+16, (typeof window!=="undefined"?window.innerWidth:1200)-290);
      const py = Math.min(panelPos.y+10,  (typeof window!=="undefined"?window.innerHeight:800)-220);
      const rmBtn = (onClick)=>(
        <button onClick={onClick} title={t("common.hatao")}
          style={{background:"rgba(239,68,68,0.15)",border:"1px solid rgba(239,68,68,0.35)",cursor:"pointer",color:"#F87171",padding:"1px 6px",borderRadius:4,fontSize:12,fontWeight:700,lineHeight:1,flexShrink:0}}>×</button>
      );
      return(
        <div onMouseEnter={handlePanelEnter} onMouseLeave={handlePanelLeave}
          style={{position:"fixed",left:px,top:py,zIndex:9999,background:"#1E293B",borderRadius:10,padding:"12px 14px",minWidth:248,maxWidth:300,
            boxShadow:"0 12px 36px rgba(0,0,0,0.5)",fontSize:12,color:"white",fontFamily:"'Segoe UI',sans-serif",pointerEvents:"all",
            border:isPinned?"1px solid rgba(59,130,246,0.5)":"1px solid rgba(255,255,255,0.08)"}}>
          {/* Header */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:9}}>
            <div style={{fontWeight:700,fontSize:12,color:"white",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1,marginRight:6}}>
              <span style={{opacity:.5,fontSize:10,fontFamily:"monospace",marginRight:4}}>{task.no||""}</span>{task.name}
            </div>
            {isPinned&&<button onClick={()=>setPinnedId(null)}
              style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.4)",display:"flex",padding:0,flexShrink:0}}>
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>}
            {!isPinned&&<span style={{fontSize:9,color:"rgba(255,255,255,0.3)",flexShrink:0}}>{t("tasks.click_pin")}</span>}
          </div>

          {/* Depends on */}
          <div style={{marginBottom:8}}>
            <div style={{fontSize:9.5,fontWeight:700,color:"#60A5FA",textTransform:"uppercase",letterSpacing:".6px",marginBottom:4}}>{t("tasks.depends_on_preds", { preds: preds.length })}</div>
            {preds.length===0
              ?<div style={{fontSize:11,color:"rgba(255,255,255,0.3)",fontStyle:"italic"}}>{t("tasks.koi_nahi")}</div>
              :preds.map(p=>(
                <div key={p.id} style={{display:"flex",alignItems:"center",gap:6,padding:"3px 0",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
                  <span style={{opacity:.45,fontSize:9,fontFamily:"monospace",flexShrink:0}}>{p.no||""}</span>
                  <span style={{flex:1,fontSize:11,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</span>
                  {rmBtn(()=>onRemoveDep&&onRemoveDep(tid,p.id))}
                </div>
              ))
            }
          </div>

          {/* Required by */}
          <div style={{marginBottom:isPinned?10:0}}>
            <div style={{fontSize:9.5,fontWeight:700,color:"#FB923C",textTransform:"uppercase",letterSpacing:".6px",marginBottom:4}}>{t("tasks.required_by_succs", { succs: succs.length })}</div>
            {succs.length===0
              ?<div style={{fontSize:11,color:"rgba(255,255,255,0.3)",fontStyle:"italic"}}>{t("tasks.koi_nahi")}</div>
              :succs.map(s=>(
                <div key={s.id} style={{display:"flex",alignItems:"center",gap:6,padding:"3px 0",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
                  <span style={{opacity:.45,fontSize:9,fontFamily:"monospace",flexShrink:0}}>{s.no||""}</span>
                  <span style={{flex:1,fontSize:11,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.name}</span>
                  {rmBtn(()=>onRemoveDep&&onRemoveDep(s.id,tid))}
                </div>
              ))
            }
          </div>

          {/* Quick-add dep — only when pinned */}
          {isPinned&&(
            <div style={{borderTop:"1px solid rgba(255,255,255,0.1)",paddingTop:9}}>
              <div style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".6px",marginBottom:5}}>
               {t("tasks.dependency_add_karo")}
              </div>
              <input value={addSearchQ} onChange={e=>setAddSearchQ(e.target.value)}
                placeholder={t("tasks.task_code_ya_naam_type_karo")}
                style={{width:"100%",padding:"6px 8px",borderRadius:6,border:"1px solid rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.07)",
                  color:"white",fontSize:11,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              {addSearchQ&&(
                <div style={{marginTop:4,maxHeight:130,overflowY:"auto"}}>
                  {allFlat
                    .filter(t=>t.id!==tid&&!(predsMap[tid]||[]).includes(t.id)
                      &&(t.name.toLowerCase().includes(addSearchQ.toLowerCase())||(t.no||"").toLowerCase().includes(addSearchQ.toLowerCase())))
                    .slice(0,8)
                    .map(t=>(
                      <div key={t.id} onClick={()=>{onAddDep&&onAddDep(tid,t.id);setAddSearchQ("");}}
                        style={{padding:"4px 7px",borderRadius:5,cursor:"pointer",fontSize:11,color:"rgba(255,255,255,0.85)",
                          display:"flex",alignItems:"center",gap:5}}
                        onMouseEnter={e=>e.currentTarget.style.background="rgba(59,130,246,0.25)"}
                        onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                        <span style={{opacity:.45,fontSize:9,fontFamily:"monospace",flexShrink:0}}>{t.no||""}</span>
                        <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.name}</span>
                      </div>
                    ))
                  }
                  {allFlat.filter(t=>t.id!==tid&&!(predsMap[tid]||[]).includes(t.id)
                    &&(t.name.toLowerCase().includes(addSearchQ.toLowerCase())||(t.no||"").toLowerCase().includes(addSearchQ.toLowerCase()))).length===0
                    &&<div style={{fontSize:11,color:"rgba(255,255,255,0.35)",padding:"6px 4px"}}>{t("tasks.koi_task_nahi_mila")}</div>
                  }
                </div>
              )}
            </div>
          )}
        </div>
      );
    })()}
   </div>
  );
}

// ── Task MR Modal ──────────────────────────────────────────────────
function TaskMRModal({task, prefill, projectId, onClose, onSaved}){
  const [form,setForm]=useState({
    item_name: prefill?.material_name||"",
    quantity: prefill?.required_qty||"",
    unit: prefill?.unit||"Bag",
    required_date:"",
    approx_amount:"",
    notes:"",
  });
  const [saving,setSaving]=useState(false);
  const submittingRef=useRef(false);
  const [matLib,setMatLib]=useState([]);
  const [showAddMat,setShowAddMat]=useState(false);
  const [newMatName,setNewMatName]=useState("");
  const [newMatUnit,setNewMatUnit]=useState("Nos");
  const [newMatSaving,setNewMatSaving]=useState(false);
  const unitOpts=usePtLibUnits();
  const [stockU]=usePtStockUnits(projectId);

  useEffect(()=>{
    // Fetch material library
    if(projectId){
      api.get("/library/materials").then(r=>{
        if(r.success){
          const lib=r.data||[];
          setMatLib(lib);
          // Prefill ki apni unit na ho to Library wali (10 Oct 2026, D — pehle
          // chip Library ki dikhata tha aur save prefill/"Bag" hota tha).
          if(!prefill?.unit) setForm(p=>{ const m=lib.find(x=>ptStockKey(x.name)===ptStockKey(p.item_name)); return m?.unit?{...p,unit:m.unit}:p; });
        }
      }).catch(()=>{});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[projectId]);

  return(<>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:400}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:"min(460px,95vw)",background:"white",borderRadius:12,zIndex:401,boxShadow:"0 20px 60px rgba(0,0,0,0.2)",fontFamily:"'Segoe UI',sans-serif",overflow:"hidden"}}>
      <div style={{background:"#1E3A5F",padding:"14px 18px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontSize:14,fontWeight:700,color:"white"}}>{t("tasks.new_material_request")}</div>
          <div style={{fontSize:10.5,color:"rgba(255,255,255,0.5)",marginTop:2}}>{t("tasks.task_name_no", { name: task.name, no: task.no })}</div>
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.6)",display:"flex"}}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div style={{padding:"16px 18px"}}>
        <div style={{background:"#FEF9C3",border:"1px solid #FDE047",borderRadius:7,padding:"8px 12px",marginBottom:14,fontSize:11.5,color:"#713F12"}}>
         {t("tasks.request_procurement_mein_jayegi_admin_approve")}
        </div>
        <div style={{marginBottom:10}}>
          <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("tasks.material_name")}</label>
          <LibrarySelect type="material" value={form.item_name}
            onChange={v=>{
              const found=matLib.find(m=>m.name===v);
              setForm(p=>({...p,item_name:v,unit:found?found.unit||"Bag":p.unit}));
            }}
            onAdded={(m)=>{setMatLib(prev=>[...prev,m].sort((a,b)=>(a.name||"").localeCompare(b.name||"")));}}/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
          <div>
            <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("mrdetail.quantity")}</label>
            <input type="number" inputMode="decimal" min={0} step="any" value={form.quantity}
              onKeyDown={e=>{if(e.key==="-"||e.key==="e"||e.key==="E"||e.key==="+") e.preventDefault();}}
              onChange={e=>{
                const v=e.target.value;
                if(v===""){setForm(p=>({...p,quantity:""}));return;}
                const n=parseFloat(v);
                if(!isNaN(n)&&n>=0) setForm(p=>({...p,quantity:v}));
              }}
              placeholder="0"
              style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
              onFocus={e=>e.target.style.borderColor="#3B82F6"} onBlur={e=>e.target.style.borderColor="#E2E8F0"}/>
          </div>
          <div>
            {(() => {
              // Unit khuli — default Library wali, user badal sakta hai (10 Oct 2026, D).
              const libUnit = (matLib.find(m => ptStockKey(m.name) === ptStockKey(form.item_name)) || {}).unit || "";
              return (
                <>
                  <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.unit")}</label>
                  <PickSelect value={form.unit} onChange={e=>setForm(p=>({...p,unit:e.target.value}))}
                    style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",fontFamily:"inherit",background:"white"}}>
                    {ptWithUnit(unitOpts,form.unit,libUnit).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                  </PickSelect>
                  {libUnit && form.unit && ptUnitKey(libUnit)!==ptUnitKey(form.unit) && (
                    <div style={{fontSize:10.5,color:"#94A3B8",marginTop:3}}>{t("unit.lib_hint",{material:form.item_name,unit:libUnit})}</div>
                  )}
                </>
              );
            })()}
          </div>
          <div>
            <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.required_by")}</label>
            <input type="date" value={form.required_date} onChange={e=>setForm(p=>({...p,required_date:e.target.value}))}
              style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
          </div>
          <div>
            <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("mrdetail.approx_amount")}</label>
            <input type="number" value={form.approx_amount} onChange={e=>setForm(p=>({...p,approx_amount:e.target.value}))} placeholder="₹"
              style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
          </div>
        </div>
        {(()=>{ const su=(stockU[ptStockKey(form.item_name)]||{}).unit; return su&&form.unit&&!ptSameStockUnit(su,form.unit)?(
          <div style={{marginBottom:10,padding:"6px 10px",borderRadius:6,background:"#FFFBEB",border:"1px solid #FDE68A",fontSize:11,color:"#92400E"}}>{t("unit.order_stock_hint",{material:form.item_name,stock:su,unit:form.unit})}</div>
        ):null; })()}
        <MrEstHint projectId={projectId} name={form.item_name} unit={form.unit} qty={form.quantity} style={{margin:"0 0 10px"}}/>
        <div style={{marginBottom:14}}>
          <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.notes")}</label>
          <textarea value={form.notes} onChange={e=>setForm(p=>({...p,notes:e.target.value}))} rows={2} placeholder={t("tasks.special_requirements")}
            style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"none"}}/>
        </div>
        <div style={{display:"flex",gap:8}}>
          <button onClick={onClose} style={{flex:1,padding:"10px",borderRadius:7,background:"#F1F5F9",color:"#64748B",border:"none",cursor:"pointer",fontSize:13,fontWeight:600}}>{t("common.cancel")}</button>
          <button onClick={async()=>{
            if(submittingRef.current) return; // hard guard
            if(!form.item_name.trim()||!form.quantity) return alert(t("tasks.material_name_and_quantity_required"));
            submittingRef.current=true;
            setSaving(true);
            const res=await api.post("/procurement/mrs",{
              project_id: projectId,
              item_name: form.item_name,
              quantity: Number(form.quantity),
              unit: form.unit,
              required_date: form.required_date||null,
              approx_amount: form.approx_amount||null,
              notes: form.notes ? form.notes+" [Task: "+task.name+"]" : "Task: "+task.name+" ("+task.no+")",
              task_id: task.id,
              task_name: task.name,
            });
            setSaving(false);
            submittingRef.current=false;
            if(res.success){
              api.post("/approvals/submit", {
                module: "Material Request",
                ref_id: res.data.id,
                ref_no: res.data.mr_number || "",
                title: form.item_name + " (" + form.quantity + " " + form.unit + ")",
                amount: Number(form.approx_amount) || 0,
                project_id: projectId,
                project_name: "",
              }).catch(e => console.error("Approval submit:", e));
              apiCache.refreshApprovals();  // pre-warm badge
              onSaved();
            }
            else alert(res.message||"Failed");
          }} disabled={saving}
            style={{flex:2,padding:"10px",borderRadius:7,background:saving?"#94A3B8":"#2563EB",color:"white",border:"none",cursor:saving?"default":"pointer",fontSize:13,fontWeight:700}}>
            {saving?t("common.submitting_2"):t("common.submit_request")}
          </button>
        </div>
      </div>
    </div>
  </>);
}

// ── Task GRN Modal ──────────────────────────────────────────────────
function TaskGRNModal({task, prefill, projectId, onClose, onSaved}){
  const [grnTab,setGrnTab]=useState("ordered"); // ordered | direct
  const [orderedMRs,setOrderedMRs]=useState([]);
  const [grnRows,setGrnRows]=useState({}); // {mrId: {challan, received_qty}}
  const [grnDone,setGrnDone]=useState([]);
  const [grnSaving,setGrnSaving]=useState(false);
  const [form,setForm]=useState({
    material_name: prefill?.material_name||"",
    received_qty:"",
    unit: prefill?.unit||"Bag",
    vendor_name:"",
    challan_no:"",
    received_date: todayISO(),
    quality:"Good",
    remark:"",
  });
  const [saving,setSaving]=useState(false);
  const [grnMatLib,setGrnMatLib]=useState([]);
  const unitOpts=usePtLibUnits();
  // Site ka stock kis unit me — Direct ki unit alag ho to "1 {unit} = kitne {stock}?" (D.4)
  const [stockU,setStockU,reloadStockU]=usePtStockUnits(projectId);
  const [factor,setFactor]=useState("");
  const [factorErr,setFactorErr]=useState(false);
  // Teen photo tile (10 Oct 2026, E) — dono tab ke neeche ek hi set; pehle is
  // modal me photo thi hi nahi aur naye tenant par "Vendor challan" Zaroori hai.
  const phRef=useRef(null);

  // Load ordered MRs + material library
  useEffect(()=>{
    if(!projectId) return;
    api.get("/library/materials").then(r=>{
      if(!r.success) return;
      const lib=r.data||[];
      setGrnMatLib(lib);
      // Prefill ki apni unit na ho to Library wali (10 Oct 2026, D).
      if(!prefill?.unit) setForm(p=>{ const m=lib.find(x=>ptStockKey(x.name)===ptStockKey(p.material_name)); return m?.unit?{...p,unit:m.unit}:p; });
    }).catch(()=>{});
    api.get("/procurement/mrs?project_id="+projectId+"&mr_status=Approved&mat_status=Ordered").then(r=>{
      if(r.success){
        const mrs=(r.data||[]).filter(m=>m.mat_status==="Ordered"||m.mat_status==="Pending");
        setOrderedMRs(mrs);
        const rows={};
        mrs.forEach(m=>{ rows[m.id]={challan:"",received_qty:m.quantity||0}; });
        setGrnRows(rows);
      }
    }).catch(()=>{});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[projectId]);

  const handleOrderedReceive=async(mr)=>{
    const row=grnRows[mr.id]||{};
    if(!row.challan) return alert(t("common.challan_number_required"));
    setGrnSaving(true);
    // Rec slip ka upload poora hone tak ruko; challan / gadi ki photo peeche chadh sakti hai (E).
    const ph=phRef.current;
    if(ph&&!(await ph.ready())){ setGrnSaving(false); return; }
    try{
      // Use mark-received which properly updates MR mat_status to Received
      const res=await api.patch("/procurement/mrs/"+mr.id+"/mark-received",{
        challan_no: row.challan,
        received_qty: Number(row.received_qty||mr.quantity),
        ...(ph?ph.body():{}),
      });
      if(res.success){
        const msg=ph?ph.done(res.grn_id,{dup:res.weighment?.rec_slip_dup,receivingIssue:res.weighment?.receiving_issue}):"";
        if(msg) alert(msg);
        setGrnDone(p=>[...p,mr.id]);
        onSaved();
      } else { if(ph) ph.fail(res); alert(res.message||t("grn.save_failed")); }
    }catch(e){alert(e.message);}
    setGrnSaving(false);
  };

  const conv=form.material_name.trim()?ptStockConv(stockU[ptStockKey(form.material_name)],form.unit,form.received_qty,factor):null;
  const handleDirectSave=async()=>{
    if(!form.material_name.trim()||!form.received_qty) return alert(t("tasks.material_name_and_received_qty_required"));
    // Unit stock wali se alag (wazan nahi) aur factor khaali → yahin rok (D.4).
    if(conv&&conv.need){ setFactorErr(true); return alert(t("unit.need_factor",{unit:form.unit,stock:conv.stock})); }
    setSaving(true);
    const ph=phRef.current;
    if(ph&&!(await ph.ready())){ setSaving(false); return; }
    const res=await api.post("/procurement/grns",{
      project_id: projectId,
      vendor_name: form.vendor_name||"Direct",
      received_by: "Site",
      received_date: form.received_date,
      challan_no: form.challan_no||null,
      quality: form.quality,
      remark: form.remark||null,
      task_id: task.id,
      items:[{
        description: form.material_name,
        received_qty: Number(form.received_qty),
        unit: form.unit,
        ordered_qty: Number(form.received_qty),
        ...(conv&&conv.factor?{stock_factor:conv.factor}:{}),
      }],
      ...(ph?ph.body():{}),
    });
    setSaving(false);
    if(res.success){
      const msg=ph?ph.done(res.grn_id,{dup:res.weighment?.rec_slip_dup,receivingIssue:res.weighment?.receiving_issue}):"";
      if(msg) alert(msg);
      reloadStockU(); onSaved(); return;
    }
    if(ph) ph.fail(res);
    // Server ne stock ki unit par roka — factor ka khaana kholo, message dikhao.
    if(res.code==="UNIT_NOT_STOCK_UNIT"&&res.data?.stock_unit){
      const k=ptStockKey(res.data.material||form.material_name);
      setStockU(m=>({...m,[k]:{...(m[k]||{}),unit:res.data.stock_unit}}));
      setFactorErr(true);
    }
    alert(res.message||t("grn.save_failed"));
  };

  return(<>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:400}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:"min(560px,96vw)",maxHeight:"85vh",background:"white",borderRadius:12,zIndex:401,boxShadow:"0 20px 60px rgba(0,0,0,0.2)",fontFamily:"'Segoe UI',sans-serif",display:"flex",flexDirection:"column",overflow:"hidden"}}>
      {/* Header */}
      <div style={{background:"#0F172A",padding:"13px 18px",display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
        <div>
          <div style={{fontSize:14,fontWeight:700,color:"white"}}>{t("tasks.record_grn_material_received")}</div>
          <div style={{fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:2}}>{t("tasks.task_name_no", { name: task.name, no: task.no })}</div>
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.6)",display:"flex"}}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>

      {/* Tabs */}
      <div style={{display:"flex",background:"white",borderBottom:"1px solid #E2E8F0",flexShrink:0}}>
        {[
          {id:"ordered",l:t("material.ordered_materials"),count:orderedMRs.filter(m=>!grnDone.includes(m.id)).length},
          {id:"direct",l:t("material.direct_receive"),count:0},
        ].map(t=>(
          <button key={t.id} onClick={()=>setGrnTab(t.id)}
            style={{flex:1,padding:"11px",border:"none",background:"none",fontSize:13,fontWeight:grnTab===t.id?700:400,color:grnTab===t.id?"#2563EB":"#64748B",borderBottom:grnTab===t.id?"2px solid #2563EB":"2px solid transparent",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
            {t.l}
            {t.count>0&&<span style={{background:"#2563EB",color:"white",fontSize:10,fontWeight:700,padding:"1px 6px",borderRadius:10}}>{t.count}</span>}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{flex:1,overflowY:"auto",padding:"14px 18px"}}>

        {/* Ordered Materials tab */}
        {grnTab==="ordered"&&(
          <div>
            {orderedMRs.length===0&&(
              <div style={{textAlign:"center",padding:"40px 0",color:"#94A3B8"}}>
                <div style={{fontSize:13,marginBottom:4}}>{t("tasks.no_ordered_materials_pending")}</div>
                <div style={{fontSize:11}}>{t("tasks.mr_raise_karo_aur_approve_order")}</div>
              </div>
            )}
            {orderedMRs.map(mr=>{
              const done=grnDone.includes(mr.id);
              const row=grnRows[mr.id]||{};
              return(
                <div key={mr.id} style={{background:done?"#F0FDF4":"white",borderRadius:10,padding:"12px 14px",border:"1px solid "+(done?"#BBF7D0":"#E2E8F0"),marginBottom:10,borderLeft:"3px solid "+(done?"#16A34A":"#F59E0B")}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
                    <div>
                      <div style={{fontSize:13,fontWeight:700,color:"#1E293B"}}>{mr.item_name}</div>
                      <div style={{fontSize:11,color:"#94A3B8",marginTop:2}}>{t("tasks.ordered_quantity_unit", { quantity: mr.quantity, unit: mr.unit })}{mr.project_name&&<span style={{color:"#64748B"}}> · {mr.project_name}</span>}
                      </div>
                    </div>
                    {done&&<span style={{fontSize:11,fontWeight:700,color:"#16A34A",background:"#DCFCE7",padding:"3px 9px",borderRadius:20}}>{t("common.received_2")}</span>}
                  </div>
                  {!done&&(
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr auto",gap:8,alignItems:"flex-end"}}>
                      <div>
                        <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:3,textTransform:"uppercase"}}>{t("tasks.challan_no")}</label>
                        <input value={row.challan||""} onChange={e=>setGrnRows(p=>({...p,[mr.id]:{...p[mr.id],challan:e.target.value}}))}
                          placeholder={t("material.e_g_ch_445")}
                          style={{width:"100%",padding:"8px 10px",borderRadius:6,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
                          onFocus={e=>e.target.style.borderColor="#2563EB"} onBlur={e=>e.target.style.borderColor="#E2E8F0"}/>
                      </div>
                      <div>
                        <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:3,textTransform:"uppercase"}}>{t("mrdetail.received_qty")}</label>
                        <input type="number" value={row.received_qty||""} onChange={e=>setGrnRows(p=>({...p,[mr.id]:{...p[mr.id],received_qty:e.target.value}}))}
                          style={{width:"100%",padding:"8px 10px",borderRadius:6,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                      </div>
                      <button onClick={()=>handleOrderedReceive(mr)} disabled={grnSaving}
                        style={{padding:"8px 14px",borderRadius:6,background:grnSaving?"#94A3B8":"#16A34A",color:"white",border:"none",cursor:grnSaving?"default":"pointer",fontSize:12,fontWeight:700,whiteSpace:"nowrap"}}>
                       {t("tasks.receive")}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Direct Receive tab */}
        {grnTab==="direct"&&(
          <div>
            <div style={{background:"#F0FDF4",border:"1px solid #BBF7D0",borderRadius:7,padding:"8px 12px",marginBottom:14,fontSize:11.5,color:"#14532D"}}>
             {t("tasks.direct_site_delivery_stock_register_mein")}
            </div>
            <div style={{marginBottom:10}}>
              <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("tasks.material_name")}</label>
              <input value={form.material_name} onChange={e=>{
                  // Naam Library se mile to unit wahi (pehle naam badalne par unit wahi purani "Bag" rehti thi — Bug 2, D).
                  const v=e.target.value; const m=grnMatLib.find(x=>ptStockKey(x.name)===ptStockKey(v));
                  setForm(p=>({...p,material_name:v,unit:m?.unit||p.unit})); setFactor(""); setFactorErr(false); // naam/unit badli to purana "1 unit = kitne" jhootha (10 Oct 2026, D review)
                }}
                placeholder={t("master_library.e_g_opc_cement_53_grade")} list="grn-mat-list"
                style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
                onFocus={e=>e.target.style.borderColor="#16A34A"} onBlur={e=>e.target.style.borderColor="#E2E8F0"}/>
              <datalist id="grn-mat-list">
                {grnMatLib.map(m=><option key={m.name} value={m.name}/>)}
              </datalist>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
              <div>
                <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("tasks.received_qty")}</label>
                <input type="number" value={form.received_qty} onChange={e=>setForm(p=>({...p,received_qty:e.target.value}))} placeholder="0"
                  style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              </div>
              <div>
                {/* Unit: Library → Units, default material ki Library unit; jo dikhe wahi save (Bug 2 — pehle 🔒 Library ki dikhti, save "Bag" hota). */}
                <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.unit")}</label>
                <PickSelect value={form.unit} onChange={e=>{ setForm(p=>({...p,unit:e.target.value})); setFactor(""); setFactorErr(false); }}
                  style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",fontFamily:"inherit",background:"white"}}>
                  {ptWithUnit(unitOpts,form.unit,(grnMatLib.find(m=>ptStockKey(m.name)===ptStockKey(form.material_name))||{}).unit).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                </PickSelect>
              </div>
              {conv&&(conv.weight?(
                <div style={{gridColumn:"1 / -1",fontSize:11,color:"#64748B",marginTop:-4}}>{t("unit.stock_preview",{qty:conv.qty,stock:conv.stock})}</div>
              ):(
                <div style={{gridColumn:"1 / -1",padding:"8px 10px",borderRadius:7,background:"#FFFBEB",border:"1px solid "+(factorErr&&conv.need?"#DC2626":"#FDE68A")}}>
                  <div style={{fontSize:11.5,color:"#92400E",fontWeight:600,marginBottom:6}}>{t("unit.stock_differs",{material:form.material_name.trim(),stock:conv.stock,unit:form.unit})}</div>
                  <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                    <input type="number" min="0" step="any" value={factor} onChange={e=>{ setFactor(e.target.value); setFactorErr(false); }}
                      style={{width:100,padding:"7px 9px",borderRadius:6,border:"1.5px solid "+(factorErr&&conv.need?"#DC2626":"#FDE68A"),fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:"white"}}/>
                    <span style={{fontSize:12,color:"#374151"}}>{conv.stock}</span>
                    <button type="button" onClick={()=>{ /* qty doosri unit ki thi — khaali, dobara likho (D review) */ setForm(p=>({...p,unit:conv.stock,received_qty:""})); setFactor(""); setFactorErr(false); }}
                      style={{padding:"5px 11px",borderRadius:14,border:"1px solid #FDE68A",background:"white",color:"#92400E",fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                      {t("unit.keep_stock",{stock:conv.stock})}
                    </button>
                  </div>
                  {conv.factor?<div style={{fontSize:11,color:"#64748B",marginTop:5}}>{t("unit.stock_preview",{qty:conv.qty,stock:conv.stock})}</div>:null}
                  {factorErr&&conv.need?<div style={{fontSize:11,color:"#DC2626",fontWeight:600,marginTop:5}}>{t("unit.need_factor",{unit:form.unit,stock:conv.stock})}</div>:null}
                </div>
              ))}
              <div>
                <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("tasks.vendor_name")}</label>
                <input value={form.vendor_name} onChange={e=>setForm(p=>({...p,vendor_name:e.target.value}))} placeholder={t("common.supplier_name")}
                  style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              </div>
              <div>
                <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("tasks.challan_no_2")}</label>
                <input value={form.challan_no} onChange={e=>setForm(p=>({...p,challan_no:e.target.value}))} placeholder={t("common.optional")}
                  style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              </div>
              <div>
                <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("tasks.received_date")}</label>
                <input type="date" value={form.received_date} onChange={e=>setForm(p=>({...p,received_date:e.target.value}))}
                  style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              </div>
              <div>
                <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("tasks.quality")}</label>
                <PickSelect value={form.quality} onChange={e=>setForm(p=>({...p,quality:e.target.value}))}
                  style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",fontFamily:"inherit",background:"white"}}>
                  {["Good","Average","Rejected"].map(q=><option key={q}>{q}</option>)}
                </PickSelect>
              </div>
            </div>
            <div style={{marginBottom:14}}>
              <label style={{fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.remark")}</label>
              <input value={form.remark} onChange={e=>setForm(p=>({...p,remark:e.target.value}))} placeholder={t("common.optional")}
                style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
            </div>
          </div>
        )}
        {/* Dono tab ki photo — ek hi set, tab badalne par lagi photo nahi mitti (E).
            Ordered me receive karne ko kuch na ho to sirf chhupao, hatao nahi. */}
        <div style={{display:grnTab==="ordered"&&!orderedMRs.some(m=>!grnDone.includes(m.id))?"none":"block"}}>
          <GrnPhotoTiles ref={phRef} dest={{projectId}}
            vendor={grnTab==="direct"?form.vendor_name:""} challan={grnTab==="direct"?form.challan_no:""}/>
        </div>
      </div>

      {/* Footer */}
      <div style={{padding:"12px 18px",borderTop:"1px solid #E2E8F0",flexShrink:0,display:"flex",gap:8}}>
        <button onClick={onClose} style={{flex:1,padding:"10px",borderRadius:7,background:"#F1F5F9",color:"#64748B",border:"none",cursor:"pointer",fontSize:13,fontWeight:600}}>{t("common.close")}</button>
        {grnTab==="direct"&&(
          <button onClick={handleDirectSave} disabled={saving}
            style={{flex:2,padding:"10px",borderRadius:7,background:saving?"#94A3B8":"#16A34A",color:"white",border:"none",cursor:saving?"default":"pointer",fontSize:13,fontWeight:700}}>
            {saving?t("common.saving"):t("common.record_grn")}
          </button>
        )}
      </div>
    </div>
  </>);
}

// ── Task Issue Drawer ────────────────────────────────────────────────
function TaskIssueDrawer({issues, loading, filter, setFilter, onClose, onStatusChange}){
  const priC={"Low":{c:"#64748B",bg:"#F1F5F9"},"Medium":{c:"#D97706",bg:"#FEF3C7"},"High":{c:"#DC2626",bg:"#FEE2E2"},"Critical":{c:"#7C3AED",bg:"#EDE9FE"}};
  const issC={"Open":{c:"#DC2626",bg:"#FEE2E2"},"In Progress":{c:"#2563EB",bg:"#DBEAFE"},"Resolved":{c:"#16A34A",bg:"#DCFCE7"},"Closed":{c:"#64748B",bg:"#F1F5F9"}};
  const FILTERS=["All","Open","In Progress","Resolved","Closed"];
  const filtered=filter==="All"?issues:issues.filter(i=>i.status===filter);
  const fmtD=d=>d?new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"";
  const [expandedChat,setExpandedChat]=useState(null);
  const [fullPhoto,setFullPhoto]=useState(null);
  const [closingId,setClosingId]=useState(null);

  // Group by task — bina task ka issue (9 Oct 2026, sirf project ka) apne
  // "Bina task" group me.
  const byTask = filtered.reduce((acc,i)=>{
    const key=i.task_id?(i.task_no||"")+" "+(i.task_name||"Unknown Task"):t("tasks.bina_task");
    if(!acc[key]) acc[key]=[];
    acc[key].push(i);
    return acc;
  },{});

  const handleClose=async(issueId)=>{
    setClosingId(issueId);
    const r=await api.put("/tasks/issues/"+issueId,{status:"Closed"}).catch(()=>null);
    if(r?.success) onStatusChange(issueId,"Closed");
    setClosingId(null);
  };

  return(<>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:400,backdropFilter:"blur(1px)"}}/>
    {fullPhoto&&(
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:600,display:"flex",alignItems:"center",justifyContent:"center",cursor:"zoom-out"}}>
        <img src={cld(fullPhoto, "full")} style={{maxWidth:"95vw",maxHeight:"90vh",objectFit:"contain",borderRadius:8}}/>
        <button onClick={()=>setFullPhoto(null)} style={{position:"absolute",top:16,right:16,background:"rgba(255,255,255,.15)",border:"none",borderRadius:"50%",width:36,height:36,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
    )}
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(520px,96vw)",background:"#F8FAFC",zIndex:401,boxShadow:"-6px 0 32px rgba(0,0,0,0.18)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .2s ease"}}>
      {/* Header */}
      <div style={{background:"#0F172A",padding:"13px 18px",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:"white"}}>{t("tasks.issues_this_project")}</div>
            <div style={{fontSize:11,color:"rgba(255,255,255,0.4)",marginTop:2}}>{t("tasks.filtered_issuefiltered2_task_wise", { filtered: filtered.length, filtered2: filtered.length!==1?"s":"" })}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}>
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
        {/* Filter tabs */}
        <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
          {FILTERS.map(f=>(
            <button key={f} onClick={()=>setFilter(f)}
              style={{padding:"4px 10px",borderRadius:20,border:"none",background:filter===f?"white":"rgba(255,255,255,0.1)",color:filter===f?"#0F172A":"rgba(255,255,255,0.6)",fontSize:11,fontWeight:filter===f?700:400,cursor:"pointer"}}>
              {f}{f!=="All"&&<span style={{marginLeft:4,fontSize:10,opacity:.8}}>{issues.filter(i=>i.status===f).length}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div style={{flex:1,overflowY:"auto",padding:"12px 14px"}}>
        {loading&&<div style={{textAlign:"center",padding:"60px 0",color:"#94A3B8"}}><div style={{width:28,height:28,border:"3px solid #E2E8F0",borderTopColor:"#3B82F6",borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 12px"}}></div>{t("common.loading")}</div>}
        {!loading&&filtered.length===0&&<div style={{textAlign:"center",padding:"50px 0",color:"#94A3B8",fontSize:13}}>{t("tasks.no_issues_found_for_this_project")}</div>}

        {Object.entries(byTask).map(([taskLabel,taskIssues])=>(
          <div key={taskLabel} style={{marginBottom:14}}>
            {/* Task header */}
            <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:7,padding:"5px 10px",background:"#1E293B",borderRadius:7}}>
              <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth={2}><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2"/></svg>
              <span style={{fontSize:11.5,fontWeight:700,color:"white"}}>{taskLabel.trim()||t("tasks.unknown_task")}</span>
              <span style={{marginLeft:"auto",fontSize:10,color:"#94A3B8"}}>{taskIssues.length} issue{taskIssues.length!==1?"s":""}</span>
            </div>

            {taskIssues.map(issue=>{
              const pc=priC[issue.priority]||priC["Medium"];
              const ic=issC[issue.status]||issC["Open"];
              const isClosed=issue.status==="Closed"||issue.status==="Resolved";
              return(
                <div key={issue.id} style={{background:"white",borderRadius:9,padding:"11px 13px",marginBottom:8,border:"1px solid #E2E8F0",borderLeft:`3px solid ${ic.c}`,opacity:isClosed?.7:1}}>
                  {/* Title + badges */}
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                    <div style={{fontSize:13,fontWeight:700,color:"#1E293B",flex:1,marginRight:8}}>{issue.title}</div>
                    <div style={{display:"flex",gap:4,flexShrink:0}}>
                      <span style={{background:pc.bg,color:pc.c,fontSize:9,fontWeight:700,padding:"2px 6px",borderRadius:4}}>{issue.priority}</span>
                      <span style={{background:ic.bg,color:ic.c,fontSize:9,fontWeight:700,padding:"2px 6px",borderRadius:4}}>{issue.status}</span>
                    </div>
                  </div>
                  {/* Photo + assigned + category */}
                  <div style={{display:"flex",gap:7,alignItems:"center",marginBottom:8,flexWrap:"wrap"}}>
                    {issue.photo_url&&(
                      <img src={cld(issue.photo_url, "thumb")} alt="issue" onClick={()=>setFullPhoto(issue.photo_url)}
                        style={{width:44,height:44,borderRadius:6,objectFit:"cover",border:"1px solid #E2E8F0",cursor:"zoom-in",flexShrink:0}}/>
                    )}
                    <div style={{flex:1,display:"flex",gap:5,flexWrap:"wrap",alignItems:"center"}}>
                      {issue.assigned_to&&<span style={{fontSize:10,color:"#2563EB",background:"#DBEAFE",borderRadius:4,padding:"1px 7px",fontWeight:600}}>👤 {issue.assigned_to}</span>}
                      {issue.work_category&&<span style={{fontSize:10,color:"#7C3AED",background:"#EDE9FE",borderRadius:4,padding:"1px 7px",fontWeight:600}}>🔧 {issue.work_category}</span>}
                      <span style={{fontSize:10,color:"#94A3B8",marginLeft:"auto"}}>{fmtD(issue.created_at)}</span>
                    </div>
                  </div>
                  {/* Action buttons */}
                  <div style={{display:"flex",gap:6}}>
                    <button onClick={()=>setExpandedChat(expandedChat===issue.id?null:issue.id)}
                      style={{display:"flex",alignItems:"center",gap:4,padding:"4px 10px",borderRadius:6,border:"1px solid #E2E8F0",background:expandedChat===issue.id?"#DBEAFE":"white",cursor:"pointer",fontSize:11,color:expandedChat===issue.id?"#2563EB":"#64748B",fontWeight:600}}>
                      <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
                     {t("tasks.message")}
                    </button>
                    {!isClosed&&can("Tasks","edit")&&(
                      <button onClick={()=>handleClose(issue.id)} disabled={closingId===issue.id}
                        style={{display:"flex",alignItems:"center",gap:4,padding:"4px 10px",borderRadius:6,border:"1px solid #D1FAE5",background:"#ECFDF5",cursor:"pointer",fontSize:11,color:"#16A34A",fontWeight:600,marginLeft:"auto"}}>
                        <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M20 6L9 17l-5-5"/></svg>
                        {closingId===issue.id?t("common.closing"):t("tasks.close_issue")}
                      </button>
                    )}
                  </div>
                  {/* Chat */}
                  {expandedChat===issue.id&&<div style={{marginTop:8}}><TaskIssueChat issueId={issue.id}/></div>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  </>);
}

// ── Issue Chat Component ─────────────────────────────────────────────
// ── Task hatane ka ek hi raasta ────────────────────────────────────────
// Niyam (14 Oct 2026): qty, billing, material used (stock) aur payment —
// jab tak ye ZERO na hon, task mitta nahi. Bina zero kiye hatana hai to
// sirf archive, aur wo bhi admin ki manzoori se. Faisla SERVER karta hai;
// yahan sirf poochhna aur batana hai.
const IMPACT_LABEL = {
  qty:      () => t("tasks.impact_qty"),
  material: () => t("tasks.impact_material"),
  billing:  () => t("tasks.impact_billing"),
  payment:  () => t("tasks.impact_payment"),
  unsure:   () => t("tasks.impact_unsure"),
};
const impactLine = (impact) => (impact?.blocks || []).map(k => (IMPACT_LABEL[k] || (() => k))()).join(", ");

// Lautata hai: true = list dobara padho (kuch badla).
async function runTaskDelete(task, { hasKids } = {}) {
  const ask = window.confirmAsync || (async (m) => window.confirm(m));
  const msg = hasKids ? t("tasks.del_confirm_kids", { name: task.name })
    : (Number(task.progress) > 0 || Number(task.done_qty) > 0) ? t("tasks.del_confirm_work", { name: task.name })
    : t("tasks.del_confirm", { name: task.name });
  if (!await ask(msg)) return false;

  const r = await api.del("/tasks/" + task.id);

  // Server ne rok lagayi — asar abhi zero nahi hai. Saaf batao ki KYA zero
  // karna hai, warna aadmi ko sirf "nahi hua" dikhta hai.
  if (!r.success) {
    const line = impactLine(r.impact);
    const text = r.code === "DELETE_NEEDS_APPROVAL"
      ? t("tasks.del_blocked", { what: line }) : (r.message || t("tasks.del_fail"));
    if (window.toast) window.toast.error(text); else alert(text);
    return false;
  }

  const d = r.data || {};
  if (d.mode === "pending_approval") {
    window.toast?.success(d.already ? t("tasks.del_approval_already") : t("tasks.del_approval_bheja"));
    return true;   // task par "faisla baaki" ka nishaan lagta hai
  }
  if (d.mode === "archived") {
    const why = impactLine(d.impact) || (d.reasons || []).join(", ");
    window.toast?.success(
      (why ? t("tasks.del_toast_archived", { reasons: why }) : t("tasks.del_toast_archived_plain"))
      + (d.affected > 1 ? " " + t("tasks.del_toast_rows", { n: d.affected }) : ""));
  } else {
    window.toast?.success(t("tasks.del_toast_deleted"));
  }
  return true;
}

// ── Issue ka title / byora / priority badlo (Entry Edit Phase 3, 29 Nov 2026) ──
// Issue khulte hi server se poochho (GET /entry-edit/mode?entity=task_issue&id=<issue>):
// Tasks Edit / admin = seedha, issue uthane wala samay ke andar seedha, baad me
// manzoori se. Status ka badlav neeche wale buttons se (Tasks Edit) — yahan nahi.
// Server jawab na de to Tasks Edit tick.
function TaskIssueEdit({taskId,issue,priorities,onSaved}){
  const [ee,setEe]=useState(null);
  const [rev,setRev]=useState(0);
  const [f,setF]=useState(null);
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState("");
  useEffect(()=>{
    let dead=false;
    fetchEditMode("task_issue",issue.id).then(m=>{ if(!dead) setEe(m); });
    return ()=>{ dead=true; };
  },[issue.id,rev]);
  const ui=ee?editUi(ee,t("entry_edit.btn_edit")):{show:can("Tasks","edit"),disabled:false,label:t("entry_edit.btn_edit"),hint:"",warn:"",note:""};
  const orig=()=>({title:issue.title||"",description:issue.description||"",priority:issue.priority||"Medium"});
  const save=async()=>{
    if(busy||!f) return;
    const o=orig(),body={};
    for(const k of Object.keys(o)){ const v=String(f[k]??"").trim(); if(v!==String(o[k]).trim()) body[k]=v; }
    if(body.title!==undefined&&!body.title){ setErr(t("entry_edit.title_required")); return; }
    if(!Object.keys(body).length){ setErr(t("entry_edit.no_change")); return; }
    setBusy(true); setErr("");
    const r=await saveWithEditRule(b=>api.put("/tasks/"+taskId+"/issues/"+issue.id,b),body);
    setBusy(false);
    if(r.cancelled) return;
    if(!r.success){ setErr(r.message||t("entry_edit.save_failed")); return; }
    const toast=window.toast;
    if(r.pending){ if(toast?.success) toast.success(r.message||t("entry_edit.sent")); else window.alert(r.message||t("entry_edit.sent")); }
    else { if(toast?.success) toast.success(t("entry_edit.saved")); onSaved&&onSaved(body); }
    setF(null); setRev(x=>x+1);
  };
  const inp={width:"100%",padding:"7px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:12.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit",color:"#1E293B",background:"white"};
  const lbl={fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"};
  if(!f) return (ui.show||ui.hint||ui.note)?(
    <div data-testid="issue-edit-bar" style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",margin:"9px 0"}}>
      <div style={{flex:"1 1 160px",fontSize:11,lineHeight:1.45,color:ui.disabled?"#B45309":"#64748B",fontWeight:ui.disabled?700:400}}>{ui.hint||ui.note}</div>
      {ui.show&&<button onClick={()=>{ setErr(""); setF(orig()); }} disabled={ui.disabled}
        style={{padding:"5px 12px",borderRadius:20,border:"1.5px solid "+(ui.disabled?"#E2E8F0":"#2563EB"),background:"white",color:ui.disabled?"#94A3B8":"#2563EB",fontSize:11,fontWeight:700,cursor:ui.disabled?"not-allowed":"pointer"}}>{ui.label}</button>}
    </div>
  ):null;
  return (
    <div data-testid="issue-edit-form" style={{margin:"9px 0",padding:"10px 12px",background:"#F8FAFC",border:"1px solid #E2E8F0",borderRadius:8}}>
      {ui.hint&&<div style={{fontSize:11,color:"#64748B",marginBottom:8}}>{ui.hint}</div>}
      {ui.warn&&<div style={{fontSize:11,color:"#B45309",fontWeight:700,marginBottom:8}}>⚠ {t("entry_edit.admin_lock",{lock:ui.warn})}</div>}
      <label style={lbl}>{t("common.title")}</label>
      <input value={f.title} onChange={e=>{const v=e.target.value;setF(p=>({...p,title:v}));}} style={{...inp,marginBottom:8}}/>
      <label style={lbl}>{t("common.description")}</label>
      <textarea value={f.description} rows={2} onChange={e=>{const v=e.target.value;setF(p=>({...p,description:v}));}} style={{...inp,resize:"vertical",marginBottom:8}}/>
      <label style={lbl}>{t("common.priority")}</label>
      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
        {priorities.map(p=>(
          <button key={p} type="button" onClick={()=>setF(x=>({...x,priority:p}))}
            style={{padding:"5px 11px",borderRadius:20,border:"1.5px solid "+(f.priority===p?"#2563EB":"#E2E8F0"),background:f.priority===p?"#EFF6FF":"white",color:f.priority===p?"#2563EB":"#64748B",fontSize:11,fontWeight:f.priority===p?700:400,cursor:"pointer"}}>{p}</button>
        ))}
      </div>
      {err&&<div style={{fontSize:11,color:"#DC2626",fontWeight:600,marginTop:8}}>{err}</div>}
      <div style={{display:"flex",gap:8,justifyContent:"flex-end",marginTop:10}}>
        <button type="button" onClick={()=>{ if(!busy){ setF(null); setErr(""); } }} style={{padding:"6px 12px",borderRadius:7,border:"1px solid #E2E8F0",background:"white",color:"#64748B",fontSize:11.5,fontWeight:600,cursor:"pointer"}}>{t("common.cancel")}</button>
        <button type="button" onClick={save} disabled={busy} style={{padding:"6px 14px",borderRadius:7,border:"none",background:busy?"#94A3B8":"#2563EB",color:"white",fontSize:11.5,fontWeight:700,cursor:busy?"not-allowed":"pointer"}}>
          {busy?t("common.saving"):(ee&&ee.mode==="request"?t("entry_edit.send_approval"):t("common.save"))}
        </button>
      </div>
    </div>
  );
}

function TaskIssueChat({issueId}){
  const [comments,setComments]=useState([]);
  const [text,setText]=useState("");
  const [sending,setSending]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const fmtT=d=>d?new Date(d).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",hour12:true}):"";
  const fmtD=d=>d?new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"";
  useEffect(()=>{
    api.get("/tasks/issues/"+issueId+"/comments").then(r=>{
      if(r.success)setComments(r.data||[]);
      setLoaded(true);
    }).catch(()=>setLoaded(true));
  },[issueId]);
  const send=async()=>{
    if(!text.trim())return;
    setSending(true);
    const r=await api.post("/tasks/issues/"+issueId+"/comments",{text});
    if(r.success){setComments(p=>[...p,r.data]);setText("");}
    setSending(false);
  };
  return(
    <div style={{background:"#F8FAFC",borderRadius:8,padding:"10px 12px",marginBottom:10,border:"1px solid #E2E8F0"}}>
      <div style={{fontSize:10,fontWeight:700,color:"#94A3B8",textTransform:"uppercase",letterSpacing:".5px",marginBottom:8,display:"flex",alignItems:"center",gap:5}}>
        <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth={2}><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>{t("tasks.chat_comments", { comments: comments.length })}</div>
      {!loaded&&<div style={{textAlign:"center",padding:"10px 0",color:"#94A3B8"}}><div style={{width:20,height:20,border:"2px solid #E2E8F0",borderTopColor:"#3B82F6",borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 6px"}}></div><span style={{fontSize:11}}>{t("common.loading")}</span></div>}
      {loaded&&comments.length===0&&<div style={{fontSize:11,color:"#CBD5E1",textAlign:"center",padding:"4px 0"}}>{t("tasks.no_messages_yet_start_the_conversation")}</div>}
      <div style={{maxHeight:160,overflowY:"auto",marginBottom:8}}>
        {comments.map(c=>(
          <div key={c.id} style={{display:"flex",gap:7,marginBottom:8}}>
            <div style={{width:26,height:26,borderRadius:"50%",background:"linear-gradient(135deg,#2563EB,#7C3AED)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,fontSize:10,fontWeight:700,color:"white"}}>
              {(c.user_name||"?").charAt(0).toUpperCase()}
            </div>
            <div style={{flex:1}}>
              <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:2}}>
                <span style={{fontSize:11,fontWeight:700,color:"#1E293B"}}>{c.user_name||"—"}</span>
                <span style={{fontSize:9.5,color:"#94A3B8"}}>{fmtD(c.created_at)} {fmtT(c.created_at)}</span>
              </div>
              <div style={{padding:"6px 9px",background:"white",borderRadius:"0 8px 8px 8px",border:"1px solid #E2E8F0",fontSize:12,color:"#334155",lineHeight:1.5}}>{c.text}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{display:"flex",gap:6}}>
        <input value={text} onChange={e=>setText(e.target.value)}
          onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&!sending&&send()}
          placeholder={t("tasks.type_message_enter_to_send")}
          style={{flex:1,padding:"7px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:12,color:"#1E293B",outline:"none",fontFamily:"inherit",background:"white"}}/>
        <button onClick={send} disabled={sending||!text.trim()}
          style={{padding:"7px 13px",borderRadius:7,background:!text.trim()?"#E2E8F0":"#2563EB",color:!text.trim()?"#94A3B8":"white",border:"none",cursor:text.trim()?"pointer":"default",fontSize:12,fontWeight:600,flexShrink:0}}>
          {sending?"...":t("common.send")}
        </button>
      </div>
    </div>
  );
}

/* ── QTY-PROGRESS — scope wale task par % nahi, QTY likhi jaati hai ──
   Prafull (2026-08-20): "completion wahi qty me mark hoga by typing, % nahi.
   Jisme qty input hua usme qty dikhegi, nahi to default %."

   Mobile par ye pehle se hai (TaskDetailScreen ka saveQty); web ab wahi
   raasta pakadta hai: entry /budget/task/:id/progress me jaati hai, % aur
   status server par done÷scope se nikalta hai (recomputeActuals), aur us
   din ki photos apne aap entry se jud jaati hain (A2). Neeche har entry ka
   geo-tag aur AI ka teen-cheez byora (qty + photo + note) bhi dikhta hai —
   AI sirf batata hai, rokta kuch nahi. */
// India ka din — apni entry "aaj" ki hai ya nahi (server ka ownFreshEntry bhi isi se).
const ptIstDay=(v)=>{ if(!v) return null; const s=String(v);
  const ms=new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s)?s:s.replace(" ","T")+"Z").getTime();
  return Number.isFinite(ms)?new Date(ms+5.5*3600*1000).toISOString().slice(0,10):null; };
// Roz ki progress = Tasks ENTRY (transition: Create bhi). Entry hatana = apni usi
// din (Entry) ya Tasks DELETE — hamesha wajah ke saath (server audit me rakhta hai).
// PM / Admin doosre ki galat entry bhi hata sakte hain (server utils/entryBoss.js —
// live role admin/super_admin/project_manager), wajah phir bhi zaroori.
const ptIsBoss=()=>["admin","super_admin","project_manager"].includes(String(currentUser().role||"").toLowerCase());
const ptCanDelEntry=(e)=>{ const me=currentUser();
  return can("Tasks","delete") || ptIsBoss()
    || (canEntry("Tasks") && e.created_by!=null && String(e.created_by)===String(me.id) && ptIstDay(e.created_at)===ptIstDay(new Date().toISOString())); };
function QtyProgressBox({task,meIsPriv,onProgress,projectId,showMic=true,showNote=true}){
  const canProgress=canEntry("Tasks");
  const canAiCheck=canAny(["Budget","Tasks"],"edit");
  const scope=Number(task.scope_qty)||0;
  const unit=task.unit||"";
  const [entries,setEntries]=useState(null);   // null = load ho raha
  const [qty,setQty]=useState("");
  const [note,setNote]=useState("");
  const [saving,setSaving]=useState(false);
  const [aiBusy,setAiBusy]=useState(null);     // entry id jiska AI chal raha
  // Bolkar entry (Sahayak d) — supervisor bolta hai, AI task+qty SUJHATA
  // hai, save phir bhi "Darj karo" se hi (faisla aadmi ka).
  const [recOn,setRecOn]=useState(false);
  const [vBusy,setVBusy]=useState(false);
  const [vSug,setVSug]=useState(null);          // voice ka sujhaav
  const [repDate,setRepDate]=useState(null);    // "kal" bola ho to wahi date
  // Kaam kahan hua — sirf tab poochho jab is kaam par 2+ line judi hon
  // (bina-bate sadak ke tukde). Web par GPS nahi, isliye khud nahi chunta.
  const [lines,setLines]=useState([]);
  const [lineId,setLineId]=useState("");
  useEffect(()=>{ let dead=false; (async()=>{
    if(!projectId)return;
    const r=await api.get("/tenders/by-project/"+projectId+"/alignments?task_id="+task.id).catch(()=>null);
    if(dead||!r?.success)return;
    const l=r.data?.alignments||[];
    setLines(r.data?.scoped&&l.length>=2?l:[]);
  })(); return()=>{dead=true;}; },[projectId,task.id]);
  const recRef=useRef(null);
  // Entries load na hon to "0 hua, koi entry nahi" jhooth hai — tab task ka
  // apna darj done_qty dikhao aur saaf batao ki entries nahi aayi.
  const [loadErr,setLoadErr]=useState(false);
  // Naap se thekedar ka bill (Billing v2, 2 Nov 2026): is task par 2+ thekedar
  // ki naap line ho to entry batati hai kaam kiska tha; ek ho to wahi apne aap.
  const [qtyWos,setQtyWos]=useState([]);
  const [woPick,setWoPick]=useState("");
  const [woErr,setWoErr]=useState(false);
  const load=useCallback(async()=>{
    const r=await api.get("/budget/task/"+task.id);
    setLoadErr(!r?.success);
    setEntries(r?.success?(r.data?.progress||[]):null);
    if(r?.success) setQtyWos(Array.isArray(r.data?.qty_wos)?r.data.qty_wos:[]);
  },[task.id]);
  useEffect(()=>{load();},[load]);

  const done=entries?entries.reduce((s,e)=>s+Number(e.done_qty||0),0):Number(task.done_qty||0);
  const pct=scope>0?Math.min(100,Math.round(done/scope*100)):0;
  const push=(nd)=>{const p=scope>0?Math.min(100,Math.round(nd/scope*100)):0;
    onProgress(p,{done_qty:nd,progress:p,status:p>=100?"Completed":p>0?"Ongoing":"Not Started"});};

  const save=async()=>{
    const q=Number(qty);
    if(!(q>0)||saving)return;
    const woIds=[...new Set(qtyWos.map(w=>w.wo_id))];
    if(woIds.length>=2&&!woPick){setWoErr(true);return;}
    const woId=woIds.length===1?woIds[0]:(woPick?Number(woPick):undefined);
    setSaving(true);
    const r=await api.post("/budget/task/"+task.id+"/progress",
      {report_date:repDate||todayISO(),done_qty:q,remarks:note.trim()||"Web se darj",
       alignment_id:lineId?Number(lineId):undefined, wo_id:woId});
    setSaving(false);
    if(!r?.success){window.alert(r?.message||"Save nahi hua");return;}
    setQty("");setNote("");setVSug(null);setRepDate(null);setWoPick("");setWoErr(false);
    push(done+q);
    load();
  };
  const del=async(e)=>{
    const ask=window.confirmAsync||(async(m)=>window.confirm(m));
    if(!await ask(`${e.done_qty} ${unit} ki entry (${new Date(e.report_date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"})}) hatayein? % apne aap peeche jayega.`))return;
    const reason=await window.promptAsync({message:t("tasks.entry_hatane_ki_wajah"),multiline:true,okLabel:t("tasks.entry_hatao")});
    if(reason==null)return;
    if(String(reason).trim().length<3){window.alert(t("tasks.wajah_kam_se_kam_3"));return;}
    const r=await api.del("/budget/progress/"+e.id,{reason:String(reason).trim()});
    if(!r?.success){window.alert(r?.message||"Hata nahi saki");return;}
    push(done-Number(e.done_qty||0));
    load();
  };
  const aiCheck=async(e)=>{
    setAiBusy(e.id);
    const r=await api.post("/budget/progress/"+e.id+"/ai-check",{},{timeoutMs:90000});
    setAiBusy(null);
    if(!r?.success){window.alert(r?.message||"Jaanch nahi chali");return;}
    setEntries(p=>(p||[]).map(x=>x.id===e.id?{...x,_ai:r.data}:x));
  };
  const micToggle=async()=>{
    if(recOn){ try{recRef.current?.stop();}catch(_){} return; }
    if(!navigator.mediaDevices?.getUserMedia){ window.alert(t("tasks.is_browser_me_mic_nahi_chalta")); return; }
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      const mr=new MediaRecorder(stream);
      const chunks=[];
      mr.ondataavailable=(e)=>{ if(e.data&&e.data.size) chunks.push(e.data); };
      mr.onstop=async()=>{
        stream.getTracks().forEach(t=>t.stop());
        setRecOn(false);
        const blob=new Blob(chunks,{type:mr.mimeType||"audio/webm"});
        if(blob.size<1500){ return; }              // bas chhua tha — kuch bola nahi
        const b64=await new Promise((res)=>{ const fr=new FileReader(); fr.onload=()=>res(fr.result); fr.readAsDataURL(blob); });
        setVBusy(true); setVSug(null);
        const r=await api.post("/tasks/project/"+projectId+"/voice-entry",
          {audio_base64:b64,mime_type:blob.type},{timeoutMs:120000});
        setVBusy(false);
        if(!r?.success){ window.alert(r?.message||"Sun nahi paya — dobara bolo"); return; }
        const d=r.data; setVSug(d);
        // Sujhaav isi task ka ho to form bhar do; save phir bhi aadmi dabata hai.
        if(d.found&&d.task&&Number(d.task.id)===Number(task.id)){
          if(d.qty)setQty(String(d.qty));
          if(d.note)setNote(d.note);
          setRepDate(d.din==="kal"?d.report_date:null);
        }
      };
      mr.start(); recRef.current=mr; setRecOn(true);
    }catch(_){ window.alert(t("tasks.mic_nahi_mila_browser_ko_ijazat")); }
  };
  const aiOf=(e)=>{
    if(e._ai)return e._ai;
    try{const mj=typeof e.measure_json==="string"?JSON.parse(e.measure_json):e.measure_json;return mj?.ai||null;}
    catch(_){return null;}
  };
  const GEO={verified:{t:t("tasks.line_par"),c:"#059669",bg:"#ECFDF5"},off_line:{t:t("tasks.line_se_hat_kar"),c:"#B45309",bg:"#FFFBEB"},
    no_geo:{t:t("tasks.jagah_darj_nahi"),c:"#64748B",bg:"#F1F5F9"},no_photo:{t:t("tasks.photo_nahi"),c:"#94A3B8",bg:"#F8FAFC"}};

  return(<div>
    {/* done/scope — asli number bade akshar me, % uska saaya */}
    <div style={{display:"flex",alignItems:"baseline",gap:8,marginBottom:6}}>
      <span style={{fontSize:22,fontWeight:800,color:pct>=100?"#10B981":"#2563EB"}}>{Math.round(done*100)/100}</span>
      <span style={{fontSize:13,color:"#64748B",fontWeight:600}}>/ {Math.round(scope*100)/100} {unit}</span>
      <span style={{marginLeft:"auto",fontSize:11,color:"#94A3B8"}}>{t("tasks.khud_nikalta_hai_done_scope")}</span>
    </div>
    {/* Ek hi patli line — qty ki. % ka apna bar wahi baat doosri baar keh
        raha tha (% upar bade akshar me hai, qty is line ke upar), aur do bar
        sirf jagah khaate the. */}
    <div style={{height:4,background:"#F1F5F9",borderRadius:2,overflow:"hidden"}}>
      <div style={{height:"100%",width:pct+"%",background:pct>=100?"#10B981":"#0EA5E9",borderRadius:2,transition:"width .3s"}}/>
    </div>
    <div style={{height:12}}/>

    {lines.length>=2&&(
      <div style={{marginBottom:8}}>
        <div style={{fontSize:11,color:"#64748B",marginBottom:4}}>{t("tasks.kaam_kahan_hua")}</div>
        <PickSelect value={lineId} onChange={e=>setLineId(e.target.value)}
          style={{width:"100%",padding:"8px 10px",borderRadius:8,border:"1px solid #E2E8F0",fontSize:12.5,background:"white"}}>
          <option value="">{t("tasks.nahi_bataya")}</option>
          {lines.map(l=>(<option key={l.id} value={l.id}>{l.name}{l.length_m?` · ${Math.round(l.length_m)} m`:""}</option>))}
        </PickSelect>
      </div>
    )}
    {[...new Set(qtyWos.map(w=>w.wo_id))].length>=2&&(
      <div style={{marginBottom:8}}>
        <div style={{fontSize:11,color:"#64748B",marginBottom:4}}>{t("task.kis_thekedar_ka")}</div>
        <PickSelect value={woPick} onChange={e=>{setWoPick(e.target.value);setWoErr(false);}}
          style={{width:"100%",padding:"8px 10px",borderRadius:8,border:"1px solid "+(woErr?"#FCA5A5":"#E2E8F0"),fontSize:12.5,background:"white"}}>
          <option value="">—</option>
          {[...new Map(qtyWos.map(w=>[w.wo_id,w])).values()].map(w=>(<option key={w.wo_id} value={w.wo_id}>{w.subcon_name}</option>))}
        </PickSelect>
        {woErr&&<div style={{fontSize:10.5,color:"#DC2626",marginTop:3}}>{t("task.thekedar_select_karo")}</div>}
      </div>
    )}
    {/* Aaj ka kaam — Tasks Entry */}
    {canProgress&&<div style={{display:"flex",gap:7,marginBottom:8}}>
      <input type="number" min="0" step="any" value={qty} onChange={e=>setQty(e.target.value)}
        placeholder={"Aaj kitna hua? ("+unit+")"}
        style={{flex:"0 0 150px",padding:"10px 11px",borderRadius:8,border:"1.5px solid #CBD5E1",fontSize:14,fontWeight:700,
          color:"#1E293B",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
      {showNote
        ? <input value={note} onChange={e=>setNote(e.target.value)} placeholder={t("tasks.note_kya_kaam_hua_ai_isse")}
            onKeyDown={e=>{if(e.key==="Enter")save();}}
            style={{flex:1,padding:"10px 11px",borderRadius:8,border:"1.5px solid #E2E8F0",fontSize:12.5,
              color:"#1E293B",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
        : <span style={{flex:1}}/>}
      {showMic&&(
        <button onClick={micToggle} disabled={vBusy} title={recOn?t("tasks.rok_kar_bhejo"):t("tasks.bolkar_entry_task_qty_note_bol")}
          style={{padding:"10px 13px",borderRadius:8,border:`1.5px solid ${recOn?"#DC2626":"#C7D2FE"}`,
            background:recOn?"#FEF2F2":"#EEF2FF",fontSize:14,cursor:"pointer",fontFamily:"inherit",
            animation:recOn?"pulse 1s infinite":"none"}}>
          {vBusy?"…":recOn?"⏹":"🎤"}
        </button>
      )}
      <button onClick={save} disabled={saving||!(Number(qty)>0)}
        style={{padding:"10px 16px",borderRadius:8,border:"none",background:Number(qty)>0?"#2563EB":"#CBD5E1",color:"white",
          fontSize:13,fontWeight:700,cursor:Number(qty)>0?"pointer":"default",fontFamily:"inherit"}}>
        {saving?"…":t("machinery.darj_karo")}
      </button>
    </div>}
    {recOn&&<div style={{fontSize:11,color:"#DC2626",marginBottom:8}}>{t("tasks.bol_rahe_ho_dabate_hi_sahayak")}</div>}
    {vBusy&&<div style={{fontSize:11,color:"#4B45C4",marginBottom:8}}>{t("tasks.sahayak_sun_raha_hai")}</div>}
    {vSug&&(
      <div style={{marginBottom:10,padding:"8px 11px",borderRadius:8,fontSize:11.5,lineHeight:1.6,
        background:vSug.found&&vSug.task&&Number(vSug.task.id)===Number(task.id)?"#F0FDF4":"#FFFBEB",
        border:"1px solid "+(vSug.found&&vSug.task&&Number(vSug.task.id)===Number(task.id)?"#BBF7D0":"#FDE68A"),
        color:vSug.found&&vSug.task&&Number(vSug.task.id)===Number(task.id)?"#166534":"#92400E"}}>
        <b>{t("tasks.suna")}</b> "{vSug.transcript}"
        {vSug.found?(
          vSug.task?(Number(vSug.task.id)===Number(task.id)
            ?<><Rich k="tasks.form_bhar_diyavsug_dekh_kar_t" params={{ vSug: vSug.din==="kal"?t("tasks.entry_kal_ki_jayegi"):"", t: t("machinery.darj_karo") }} /></>
            :<><Rich k="tasks.ye_name_ka_kaam_lag_raha" params={{ name: vSug.task.name, vSug: vSug.qty?` (${vSug.qty} ${vSug.task.unit||""})`:"" }} /></>)
          :<> {t("tasks.kaunsa_task_hai_samajh_nahi_aaya")}</>
        ):<> — {vSug.reason||t("tasks.samajh_nahi_aaya")}</>}
      </div>
    )}
    <div style={{fontSize:10.5,color:"#94A3B8",marginBottom:12,lineHeight:1.5}}>
     {t("tasks.us_din_ki_photos_entry_se")}
    </div>

    {/* Entries */}
    {entries===null&&!loadErr&&<div style={{fontSize:11.5,color:"#94A3B8",padding:"8px 0"}}>{t("tasks.entries_aa_rahi_hain")}</div>}
    {loadErr&&<div style={{fontSize:11.5,color:"#DC2626",padding:"8px 0"}}>{t("tasks.entries_load_nahi_hui")}</div>}
    {entries!==null&&!entries.length&&<div style={{fontSize:11.5,color:"#94A3B8",padding:"8px 0"}}>{t("tasks.abhi_koi_entry_nahi_pehli_aaj")}</div>}
    {(entries||[]).map(e=>{
      const g=GEO[e.geo_flag]||null;
      const ai=aiOf(e);
      return(
        <div key={e.id} style={{border:"1px solid #E2E8F0",borderRadius:9,padding:"8px 11px",marginBottom:6,background:"#FAFBFC"}}>
          <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            <span style={{fontSize:11,color:"#64748B",fontWeight:600}}>
              {new Date(e.report_date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"})}
            </span>
            <span style={{fontSize:12.5,fontWeight:800,color:"#1E293B"}}>+{Number(e.done_qty)} {unit}</span>
            {g&&<span style={{fontSize:9.5,fontWeight:700,color:g.c,background:g.bg,padding:"1px 7px",borderRadius:12}}>{g.t}{e.geo_flag==="verified"&&e.geo_m!=null?" · "+e.geo_m+" m":""}</span>}
            {Number(e.photo_n)>0&&<span style={{fontSize:10,color:"#64748B"}}>📷 {e.photo_n}</span>}
            <span style={{flex:1}}/>
            {Number(e.photo_n)>0&&canAiCheck&&(
              <button onClick={()=>aiCheck(e)} disabled={aiBusy===e.id}
                style={{fontSize:10,padding:"2px 9px",borderRadius:12,border:"1px solid #C7D2FE",background:"#EEF2FF",
                  color:"#4B45C4",fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                {aiBusy===e.id?t("tasks.jaanch_chal_rahi"):ai?t("tasks.ai_dobara"):t("tasks.ai_jaanch")}
              </button>
            )}
            {ptCanDelEntry(e)&&<button onClick={()=>del(e)} title={t("tasks.entry_hatao")}
              style={{border:"none",background:"none",cursor:"pointer",color:"#94A3B8",fontSize:13,padding:"0 2px",fontFamily:"inherit"}}>×</button>}
          </div>
          {e.remarks&&e.remarks!=="Web se darj"&&e.remarks!=="Site se darj"&&(
            <div style={{fontSize:10.5,color:"#64748B",marginTop:3}}>"{e.remarks}"</div>)}
          {ai&&(
            <div style={{marginTop:6,padding:"7px 9px",borderRadius:7,fontSize:11,lineHeight:1.55,
              background:ai.flags?.length?"#FFFBEB":"#F0FDF4",
              border:"1px solid "+(ai.flags?.length?"#FDE68A":"#BBF7D0"),
              color:ai.flags?.length?"#92400E":"#166534"}}>
              🤖 {ai.summary}
            </div>
          )}
        </div>
      );
    })}
  </div>);
}

function PTTaskDetail({task,allTasks,onClose,onUpdate,projectId,isMobile,canDelete,onDeleted}){
  // ── Scrollspy: active nav section ───────────────────────────────────
  const [activeSection,setActiveSection]=useState("progress");
  const scrollRef=useRef(null);
  const progressRef=useRef(null);
  const materialsRef=useRef(null);
  const labourRef=useRef(null);
  const photosRef=useRef(null);
  const issuesRef=useRef(null);

  // Current user (for owner-only delete on used entries)
  const meUser = (() => { try { return JSON.parse(localStorage.getItem("gb_user")) || {}; } catch { return {}; } })();
  const meId = Number(meUser?.id) || null;
  const meIsPriv = ["admin","super_admin","project_manager"].includes((meUser?.role || "").toLowerCase());
  // Maal-kharch entry hatana (SUPPLY, Roles & Access 5 Oct 2026 — routes/tasks.js):
  // apni aaj ki = Material Entry, kisi aur ki / purani = Material Delete; wajah zaroori.
  const canDeleteUsed = (createdById, createdAt) => canPerm("Material","delete") || meIsPriv
    || (canPermEntry("Material") && createdById != null && Number(createdById) === meId && !!createdAt && isoDate(createdAt) === todayISO());
  // Roles & Access (5 Oct 2026): progress / issue uthana = Tasks ENTRY (transition:
  // Create bhi); issue ka status + task photo hatana = Tasks EDIT; issue hatana =
  // Tasks DELETE, ya apna usi din (Entry).
  const canTaskEntry = canEntry("Tasks");
  const canTaskEdit  = can("Tasks","edit");
  const canDelIssue  = (iss) => can("Tasks","delete") || meIsPriv
    || (canTaskEntry && iss.created_by!=null && Number(iss.created_by)===meId && ptIstDay(iss.created_at)===ptIstDay(new Date().toISOString()));

  const [prog,setProg]=useState(task.progress||0);
  const [saving,setSaving]=useState(false);
  // Summary row: progress is rolled up from the subtree, so this drawer shows
  // it read-only instead of offering a slider that the backend would reject.
  const childCount=(allTasks||[]).filter(t=>Number(t.parent_id)===Number(task.id)).length||(task.children?.length||0);
  const isSummary=childCount>0;
  // Scope wala leaf: % ki jagah qty likhi jaati hai (mobile jaisa hi) — server
  // ka qty_mode hi (planning me % tay ho to scope hote hue bhi % box).
  const hasScope=!isSummary&&ptIsQtyTask(task);

  // Materials
  const [materials,setMaterials]=useState([]);
  const [showMRModal,setShowMRModal]=useState(false);
  const [showGRNModal,setShowGRNModal]=useState(false);
  const [mrMaterial,setMrMaterial]=useState(null);
  const [matLoading,setMatLoading]=useState(true);
  const [showUsedModal,setShowUsedModal]=useState(false);
  const [usedEntries,setUsedEntries]=useState({});
  const [matTab,setMatTab]=useState("summary");
  const [inventory,setInventory]=useState([]);
  const [invLoading,setInvLoading]=useState(true);
  const [usedLog,setUsedLog]=useState([]);
  const [usedLogLoading,setUsedLogLoading]=useState(true);
  const [showUsedLogForm,setShowUsedLogForm]=useState(false);
  const [usedLogForm,setUsedLogForm]=useState({material_name:"",used_qty:"",unit:"Nos",remark:"",used_date:todayISO()});
  const [usedLogSaving,setUsedLogSaving]=useState(false);
  const [matLib,setMatLib]=useState([]);
  useEffect(()=>{ api.get("/library/materials").then(r=>{ if(r.success) setMatLib(r.data||[]); }).catch(()=>{}); },[]);

  // Hazri — is site ki asli attendance ka din-bhar ka record. Task ka
  // apna labour store (task_labour) yahan se hata diya gaya: usme likhi
  // hazri na payroll me jaati thi, na DPR me, aur uski subcon/vendor list
  // poori company ki thi — is project ki nahi.
  const [dayAtt,setDayAtt]=useState([]);
  const [labLoading,setLabLoading]=useState(true);
  const [labDate,setLabDate]=useState(todayISO());

  // Is screen par kya-kya dikhega — company ki apni setting
  // (Settings → Task Screen). Server na mile to
  // wahi dikhta hai jo default hai — mic aur New MR default se band.
  // Wahi 6 switch jo mobile task screen maanta hai — ek setting, dono screen.
  const [ui,setUi]=useState({pctBar:true,notes:true,voice:false,markUsed:true,newMr:false,grn:true});
  useEffect(()=>{
    api.get("/settings/prefs").then(r=>{
      const rows=(r?.success&&Array.isArray(r.data))?r.data:[];
      const v=(k)=>(rows.find(x=>x.key===k)||{}).value;
      const on=(k,d=true)=>{const x=v(k);return x===undefined?d:x==="on";};
      setUi({pctBar:on("task_screen_pct_bar"),notes:on("task_screen_notes"),voice:on("task_screen_voice",false),
        markUsed:on("task_screen_mark_used"),newMr:on("task_screen_new_mr",false),grn:on("task_screen_grn")});
    }).catch(()=>{});
  },[]);
  // % wale task ka note — qty wale box me pehle se tha, yahan nahi.
  const [pctNote,setPctNote]=useState("");
  // Progress peeche jaa raha hai? Slider ki ek phisalan 70% ko 40% kar
  // deti thi aur kisi ko khabar tak nahi hoti thi. Kam karna band nahi
  // kiya — bas ab wajah ke saath, aur wajah admin/PM tak jaati hai.
  // 10 akshar wahi hain jo server (budget.js MIN_DROP_NOTE) maangta hai.
  const savedPct=Math.max(0,Math.min(100,Number(task.progress)||0));
  const isDrop=prog<savedPct;
  const dropNoteOk=pctNote.trim().length>=10;

  // Photos
  const [photos,setPhotos]=useState([]);
  const [phLoading,setPhLoading]=useState(true);
  const [fullPhoto,setFullPhoto]=useState(null);

  // Issues
  const [issues,setIssues]=useState([]);
  const [issLoading,setIssLoading]=useState(true);
  const [showIssueForm,setShowIssueForm]=useState(false);
  const [issueForm,setIssueForm]=useState({title:"",description:"",priority:"Medium",assigned_to:"",work_category:""});
  const [issueUploading,setIssueUploading]=useState(false);
  const [expandedIssue,setExpandedIssue]=useState(null);
  const [expandedIssueChat,setExpandedIssueChat]=useState(null);
  const [issueWorkCats,setIssueWorkCats]=useState([]);
  const [issueTeam,setIssueTeam]=useState([]);

  // Comments
  const [comments,setComments]=useState([]);
  const [commentText,setCommentText]=useState("");
  const [sendingComment,setSendingComment]=useState(false);

  const autoStatus=(p)=>{ if(p===0) return t("common.not_started"); if(p===100) return t("common.completed"); return t("projects.ongoing"); };
  const ss={"Completed":{c:T.grn,bg:T.grnL,brd:T.grnM},"Ongoing":{c:T.blu,bg:T.bluL,brd:T.bluM},"Not Started":{c:T.slt,bg:T.sltL,brd:T.b2},"Hold":{c:T.amb,bg:T.ambL,brd:T.ambM}};
  const sm=ss[autoStatus(prog)]||ss["Not Started"];
  const delay=ptDelayDays(task);

  // Used-log ki unit (Bug 3, 10 Oct 2026, D): material site ke stock me ho to
  // wahi stock wali unit, band ("Stock ki unit"); stock me nahi tabhi Library
  // → Units ki list. Pehle naam ke pehle akshar par hi Library ki unit par
  // taala lag jaata tha, aur Library ke bahar ke naam "Nos" par atak jaate.
  const unitOpts=usePtLibUnits();
  const [stockU]=usePtStockUnits(projectId);
  // Is naam ki stock wali unit(s): stock-units ki (pehli GRN wali pehle) + inventory ki.
  const stockUnitsOf=(n)=>{ const k=ptStockKey(n); if(!k) return [];
    const st=stockU[k]||{}; const inv=inventory.find(i=>ptStockKey(i.material_name)===k);
    return [...(st.units||(st.unit?[st.unit]:[])),...(inv&&inv.unit?[inv.unit]:[])]; };
  const stockOfName=(n)=>stockUnitsOf(n)[0]||null;
  // Save hone wali unit: stock me ho to chuni hui tabhi jab wo stock ki units me
  // ho (purana mila-jula data), warna stock wali; stock me nahi to jo chuni.
  // Unit card (19 Oct 2026): card ki unit (Mtr, Bundle) bhi chalti hai — server pul se stock me badalta.
  const stOfName=(n)=>stockU[ptStockKey(n)]||null;
  const usedUnitOf=(f)=>{ const ok=stockUnitsOf(f.material_name); if(!ok.length) return f.unit; if(cardUnitOptions(stOfName(f.material_name)).some(u=>ptSameStockUnit(u,f.unit))) return f.unit; return ok.some(u=>ptSameStockUnit(u,f.unit))?f.unit:ok[0]; };
  const PRIORITIES=["Low","Medium","High","Critical"];
  const ISSUE_STATUS=["Open","In Progress","Resolved","Closed"];
  const priC={"Low":{c:"#64748B",bg:"#F1F5F9"},"Medium":{c:"#D97706",bg:"#FEF3C7"},"High":{c:"#DC2626",bg:"#FEE2E2"},"Critical":{c:"#7C3AED",bg:"#EDE9FE"}};
  const issC={"Open":{c:"#DC2626",bg:"#FEE2E2"},"In Progress":{c:"#2563EB",bg:"#DBEAFE"},"Resolved":{c:"#16A34A",bg:"#DCFCE7"},"Closed":{c:"#64748B",bg:"#F1F5F9"}};

  // ── Load all data on mount ───────────────────────────────────────────
  useEffect(()=>{
    api.get("/tasks/"+task.id+"/comments").then(r=>{if(r.success)setComments(r.data||[]);}).catch(()=>{});
    // Materials
    api.get("/tasks/"+task.id+"/material-summary").then(r=>{if(r.success)setMaterials(r.data||[]);setMatLoading(false);}).catch(()=>setMatLoading(false));
    api.get("/tasks/project/"+projectId+"/inventory").then(r=>{if(r.success)setInventory(r.data||[]);setInvLoading(false);}).catch(()=>setInvLoading(false));
    api.get("/tasks/"+task.id+"/used-log").then(r=>{if(r.success)setUsedLog(r.data||[]);setUsedLogLoading(false);}).catch(()=>setUsedLogLoading(false));
    // Labour
    // Hazri — is site ki asli attendance (project_attendance), wahi jo
    // Attendance tab dikhata hai. Task ka apna labour log ab nahi padha
    // jaata: us table ko na payroll dekhta tha na DPR.
    api.get("/projects/"+projectId+"/attendance").then(r=>{if(r.success)setDayAtt(r.data||[]);setLabLoading(false);}).catch(()=>setLabLoading(false));
    // Photos
    api.get("/tasks/"+task.id+"/photos").then(r=>{if(r.success)setPhotos(r.data||[]);setPhLoading(false);}).catch(()=>setPhLoading(false));
    // Issues
    api.get("/tasks/"+task.id+"/issues").then(r=>{if(r.success)setIssues(r.data||[]);setIssLoading(false);}).catch(()=>setIssLoading(false));
    api.get("/library/work-categories").then(r=>{if(r.success)setIssueWorkCats((r.data||[]).map(c=>c.name));}).catch(()=>{});
    api.get("/settings/users").then(r=>{if(r.success)setIssueTeam((r.data||[]).map(u=>u.name));}).catch(()=>{});
  },[]);

  // ── Scrollspy via IntersectionObserver ──────────────────────────────
  useEffect(()=>{
    const root=scrollRef.current; if(!root) return;
    const refs=[
      {id:"progress",ref:progressRef},
      {id:"materials",ref:materialsRef},
      {id:"labour",ref:labourRef},
      {id:"photos",ref:photosRef},
      {id:"issues",ref:issuesRef},
    ];
    const observer=new IntersectionObserver((entries)=>{
      // pick the entry closest to top that is intersecting
      const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top);
      if(visible.length>0) setActiveSection(visible[0].target.dataset.section);
    },{root,threshold:0.15,rootMargin:"-10% 0px -60% 0px"});
    refs.forEach(({ref})=>{ if(ref.current) observer.observe(ref.current); });
    return()=>observer.disconnect();
  },[]);

  const sendComment=async()=>{
    if(!commentText.trim()) return;
    setSendingComment(true);
    const r=await api.post("/tasks/"+task.id+"/comments",{text:commentText});
    if(r.success){setComments(p=>[...p,r.data]);setCommentText("");}
    setSendingComment(false);
  };

  const uploadToCloudinary=async(file,folder)=>{
    const fd=new FormData(); fd.append("file",file); fd.append("upload_preset","gb_buildcon_drawings"); fd.append("folder",folder);
    const cr=await fetch("https://api.cloudinary.com/v1_1/dd632nqfm/image/upload",{method:"POST",body:fd});
    return await cr.json();
  };

  const scrollToSection=(id)=>{
    const refs={progress:progressRef,materials:materialsRef,labour:labourRef,photos:photosRef,issues:issuesRef};
    refs[id]?.current?.scrollIntoView({behavior:"smooth",block:"start"});
    setActiveSection(id);
  };

  return(<>
    {/* Backdrop — desktop only; on mobile the full-screen page has no click-outside-to-close */}
    {!isMobile&&<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:300,backdropFilter:"blur(2px)"}}/>}

    {/* Full photo viewer */}
    {fullPhoto&&(
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.9)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center",cursor:"zoom-out"}}>
        <img src={cld(fullPhoto.photo_url, "full")} style={{maxWidth:"95vw",maxHeight:"90vh",objectFit:"contain",borderRadius:8}}/>
        {(fullPhoto.lat||fullPhoto.lng)&&<div style={{position:"absolute",bottom:20,left:"50%",transform:"translateX(-50%)",background:"rgba(0,0,0,.7)",borderRadius:20,padding:"6px 14px",color:"white",fontSize:11,display:"flex",alignItems:"center",gap:6}}>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2}><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx={12} cy={10} r={3}/></svg>
          {Number(fullPhoto.lat).toFixed(6)}, {Number(fullPhoto.lng).toFixed(6)}
        </div>}
        <button onClick={()=>setFullPhoto(null)} style={{position:"absolute",top:16,right:16,background:"rgba(255,255,255,.15)",border:"none",borderRadius:"50%",width:40,height:40,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
    )}

    {/* ── DRAWER ── */}
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(600px,100vw)",background:"#F8FAFC",zIndex:301,boxShadow:"-8px 0 40px rgba(0,0,0,0.2)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .2s ease"}}>

      {/* ── HEADER ── */}
      {isMobile?(
        <div style={{background:"#1E293B",padding:"10px 16px 12px",flexShrink:0}}>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.7)",padding:"0 0 8px 0",display:"flex",alignItems:"center",gap:5}}>
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            <span style={{fontSize:11,color:"rgba(255,255,255,0.4)"}}>{t("common.back")}</span>
          </button>
          <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:10}}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:15.5,fontWeight:700,color:"white",lineHeight:1.3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{task.name}</div>
              <div style={{display:"flex",alignItems:"center",gap:6,marginTop:5,flexWrap:"wrap"}}>
                <span style={{background:sm.bg,color:sm.c,fontSize:10,fontWeight:700,padding:"2px 9px",borderRadius:20}}>{autoStatus(prog)}</span>
                {task.category&&<span style={{fontSize:10.5,color:"rgba(255,255,255,0.4)"}}>{task.category}</span>}
                {task.dhyanRakhen&&<span style={{background:"#FEF3C7",color:"#92400E",fontSize:9,fontWeight:700,padding:"2px 7px",borderRadius:4}}>{t("tasks.dhyan")}</span>}
                {delay>0&&<span style={{background:"#FEE2E2",color:"#DC2626",fontSize:9,fontWeight:700,padding:"2px 7px",borderRadius:4}}>{t("tasks.delayd_delay", { delay })}</span>}
              </div>
            </div>
            <span style={{fontSize:26,fontWeight:800,color:prog===100?"#10B981":prog>0?"#60A5FA":"#94A3B8",flexShrink:0,lineHeight:1,marginTop:2}}>{prog}%</span>
          </div>
          <div style={{marginTop:10,height:4,background:"rgba(255,255,255,0.15)",borderRadius:2,overflow:"hidden"}}>
            <div style={{height:"100%",width:prog+"%",background:prog===100?"#10B981":"#3B82F6",borderRadius:2,transition:"width .3s"}}/>
          </div>
        </div>
      ):(
        <div style={{background:"#0F172A",padding:"12px 16px",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"flex-start",gap:10}}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:4,flexWrap:"wrap"}}>
                <span style={{fontSize:9.5,color:"rgba(255,255,255,0.35)",fontFamily:"monospace"}}>{task.no}</span>
                <span style={{background:sm.bg,color:sm.c,fontSize:9,fontWeight:700,padding:"2px 8px",borderRadius:4}}>{autoStatus(prog)}</span>
                {task.dhyanRakhen&&<span style={{background:"#FEF3C7",color:"#92400E",fontSize:9,fontWeight:700,padding:"2px 8px",borderRadius:4}}>{t("tasks.dhyan")}</span>}
                {delay>0&&<span style={{background:"#FEE2E2",color:"#DC2626",fontSize:9,fontWeight:700,padding:"2px 8px",borderRadius:4}}>{t("tasks.delayd_delayed", { delay })}</span>}
              </div>
              <div style={{fontSize:15,fontWeight:700,color:"white",lineHeight:1.3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{task.name}</div>
              <div style={{fontSize:10,color:"rgba(255,255,255,0.4)",marginTop:3}}>{task.category}{task.assignee?" · "+task.assignee:""}</div>
            </div>
            {/* Galti se bana task yahin se hat sake — pehle sirf list par
                right-click se hatta tha, jo drawer khole hue dikhta hi nahi. */}
            {canDelete&&<button title={t("tasks.delete_task")}
              onClick={async()=>{ if(await runTaskDelete(task,{hasKids:(task.children?.length>0)})){ onDeleted&&onDeleted(); onClose(); } }}
              style={{background:"rgba(239,68,68,0.15)",border:"none",cursor:"pointer",color:"#FCA5A5",padding:8,display:"flex",borderRadius:8,flexShrink:0}}>
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
            </button>}
            <button onClick={onClose} style={{background:"rgba(255,255,255,0.1)",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.8)",padding:8,display:"flex",borderRadius:8,flexShrink:0}}>
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div style={{marginTop:10,display:"flex",alignItems:"center",gap:10}}>
            <div style={{flex:1,height:5,background:"rgba(255,255,255,0.15)",borderRadius:3,overflow:"hidden"}}>
              <div style={{height:"100%",width:prog+"%",background:prog===100?"#10B981":"#3B82F6",borderRadius:3,transition:"width .3s"}}/>
            </div>
            <span style={{fontSize:12,fontWeight:700,color:prog===100?"#10B981":"white",minWidth:34}}>{prog}%</span>
          </div>
        </div>
      )}

      {/* DHYAN banner */}
      {task.dhyanRakhen&&<div style={{padding:"8px 14px",background:"#FEF3C7",borderBottom:"1px solid #FDE68A",flexShrink:0,display:"flex",gap:7}}>
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="#92400E" strokeWidth={2} style={{marginTop:1,flexShrink:0}}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>
        <div style={{fontSize:11.5,color:"#92400E",lineHeight:1.5}}>{task.dhyanRakhen}</div>
      </div>}

      {/* ── SCROLLSPY NAV (sticky) ── */}
      <div style={{background:"white",borderBottom:"2px solid #E2E8F0",padding:"0 10px",flexShrink:0,display:"flex",overflowX:"auto",gap:2,WebkitOverflowScrolling:"touch",scrollbarWidth:"none"}}>
        {[
          {id:"progress", l:t("common.progress"),  ic:"M13 2L3 14h9l-1 8 10-12h-9l1-8z",       cnt:null},
          {id:"materials",l:t("common.materials"), ic:"M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4", cnt:materials.length||null},
          {id:"labour",   l:t("common.workers"),   ic:"M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8z"},
          {id:"photos",   l:t("common.photos"),    ic:"M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z", cnt:photos.length||null},
          {id:"issues",   l:t("common.issues"),    ic:"M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01", cnt:issues.filter(i=>i.status==="Open"||i.status==="In Progress").length||null},
        ].map(t=>{
          const active=activeSection===t.id;
          return(
            <button key={t.id} onClick={()=>scrollToSection(t.id)}
              style={{padding:"11px 10px",border:"none",background:"none",fontSize:12,fontWeight:active?700:500,
                color:active?"#2563EB":"#64748B",
                borderBottom:active?"3px solid #2563EB":"3px solid transparent",
                cursor:"pointer",whiteSpace:"nowrap",flexShrink:0,
                display:"flex",alignItems:"center",gap:5,
                minHeight:44,transition:"color .15s,border-color .15s"}}>
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d={t.ic}/></svg>
              {t.l}
              {t.cnt>0&&<span style={{background:active?"#2563EB":"#E2E8F0",color:active?"white":"#64748B",fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10,lineHeight:1.6,transition:"all .15s"}}>{t.cnt}</span>}
            </button>
          );
        })}
      </div>

      {/* ── SCROLLABLE CONTENT (all sections) ── */}
      <div ref={scrollRef} style={{flex:1,overflowY:"auto",WebkitOverflowScrolling:"touch"}}>

        {/* Modals (rendered inside scroll area to avoid z-index issues) */}
        {showMRModal&&(
          <TaskMRModal task={task} prefill={mrMaterial} projectId={projectId}
            onClose={()=>{setShowMRModal(false);setMrMaterial(null);}}
            onSaved={()=>{
              setShowMRModal(false);setMrMaterial(null);
              api.get("/tasks/"+task.id+"/material-summary").then(r=>{if(r.success)setMaterials(r.data||[]);});
            }}/>
        )}
        {showGRNModal&&(
          <TaskGRNModal task={task} prefill={mrMaterial} projectId={projectId}
            onClose={()=>{setShowGRNModal(false);setMrMaterial(null);}}
            onSaved={()=>{
              setShowGRNModal(false);setMrMaterial(null);
              api.get("/tasks/"+task.id+"/material-summary").then(r=>{if(r.success)setMaterials(r.data||[]);});
              api.get("/tasks/project/"+projectId+"/inventory").then(r=>{if(r.success)setInventory(r.data||[]);});
            }}/>
        )}

        {/* ════════════ PROGRESS SECTION ════════════ */}
        <div ref={progressRef} data-section="progress" style={{padding:"16px 14px 6px"}}>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
            <div style={{width:3,height:18,borderRadius:2,background:"#2563EB"}}/>
            <span style={{fontSize:12,fontWeight:700,color:"#1E293B",textTransform:"uppercase",letterSpacing:".5px"}}>{t("common.progress")}</span>
          </div>
          <div style={{background:"white",borderRadius:12,padding:16,border:"1px solid #E2E8F0",marginBottom:10,boxShadow:"0 1px 3px rgba(0,0,0,.04)"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:isSummary?10:14}}>
              {/* Baayen kaam ki haalat, daayen ankda — pehle "Completion"
                  likha aata tha aur haalat neeche ek alag patti me. */}
              <span style={{display:"flex",alignItems:"center",gap:8}}>
                <span style={{width:8,height:8,borderRadius:"50%",background:sm.c,flexShrink:0}}/>
                <span style={{fontSize:14,fontWeight:700,color:sm.c}}>{autoStatus(prog)}</span>
              </span>
              <span style={{fontSize:26,fontWeight:800,color:prog===100?"#10B981":prog>0?"#2563EB":"#94A3B8",lineHeight:1}}>
                {(hasScope&&!ui.pctBar)
                  ? <>{Math.round(Number(task.done_qty)||0)}<span style={{fontSize:13,color:"#94A3B8",fontWeight:600}}> {task.unit||""}</span></>
                  : prog+"%"}
              </span>
            </div>
            {isSummary?(<>
              {/* Summary row — the number belongs to the children, not this form */}
              <div style={{height:8,background:"#E2E8F0",borderRadius:4,overflow:"hidden",marginBottom:10}}>
                <div style={{height:"100%",width:prog+"%",background:prog===100?"#10B981":"#2563EB",borderRadius:4}}/>
              </div>
              {ptIsOverridden(task)?(
                <div style={{fontSize:11.5,color:"#475569",lineHeight:1.55}}>
                  <b style={{color:"#4B45C4"}}>{t("tasks.manually_pinned_at_progress_override", { progress_override: task.progress_override })}</b>
                  {task.progress_auto!=null&&<>{t("tasks.children_progress_auto_keh_rahe_hain", { progress_auto: task.progress_auto })}</>}
                  <br/>{PT_OVERRIDE_REASONS[task.override_reason]||task.override_reason}
                  {task.override_note&&<> — "{task.override_note}"</>}
                </div>
              ):(
                <div style={{fontSize:11.5,color:"#64748B",lineHeight:1.5}}>{t("tasks.yeh_parent_task_hai_progress_childcount", { childCount, childCount2: childCount===1?"":"s" })}</div>
              )}
            </>):hasScope?(
              <QtyProgressBox task={task} meIsPriv={meIsPriv} projectId={projectId} showMic={ui.voice} showNote={ui.notes}
                onProgress={(p,extra)=>{setProg(p);onUpdate(task.id,extra);}}/>
            ):(<>
              <input type="range" min={0} max={100} step={5} value={prog} onChange={e=>setProg(Number(e.target.value))}
                style={{width:"100%",accentColor:"#2563EB",cursor:"pointer",height:8}}/>
              <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}>
                <span style={{fontSize:9,color:"#94A3B8"}}>0%</span>
                <span style={{fontSize:9,color:"#94A3B8"}}>50%</span>
                <span style={{fontSize:9,color:"#94A3B8"}}>100%</span>
              </div>
            </>)}
          </div>
          {/* Quick % buttons + save — sirf bina-scope leaf par; qty task apni
              entry se chalta hai aur summary ka number derived hai */}
          {!isSummary&&!hasScope&&<>
            <div style={{display:"flex",gap:8,marginBottom:14}}>
              {[0,25,50,75,100].map(p=>(
                <button key={p} onClick={()=>setProg(p)}
                  style={{flex:1,padding:"12px 0",borderRadius:9,border:"1.5px solid "+(prog===p?"#2563EB":"#E2E8F0"),background:prog===p?"#2563EB":"white",color:prog===p?"white":"#64748B",fontSize:13,fontWeight:prog===p?700:500,cursor:"pointer",transition:"all .15s"}}>
                  {p}%
                </button>
              ))}
            </div>
            {isDrop&&(
              <div style={{display:"flex",alignItems:"flex-start",gap:9,padding:"11px 13px",borderRadius:10,
                background:"#FEF2F2",border:"1px solid #FECACA",marginBottom:14}}>
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#DC2626" strokeWidth={2.2}
                  strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,marginTop:1}}>
                  <path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/></svg>
                <div style={{minWidth:0}}>
                  <div style={{fontSize:12.5,fontWeight:700,color:"#991B1B"}}>
                    {t("tasks.progress_kam_ho_raha", { from: savedPct, to: prog })}
                  </div>
                  <div style={{fontSize:11,color:"#B91C1C",marginTop:2,lineHeight:1.45}}>
                    {t("tasks.ghatne_par_khabar")}
                  </div>
                </div>
              </div>
            )}
            {/* Note ka khaana company Settings se band ho sakta hai. Par
                progress peeche jaa raha ho to wajah ke bina server entry
                leta hi nahi — us haalat me khaana dikhna hi chahiye. */}
            {(ui.notes||isDrop)&&(
              <div style={{marginBottom:14}}>
                <label style={{fontSize:10,fontWeight:700,color:isDrop?"#DC2626":"#94A3B8",textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:5}}>
                  {isDrop?t("tasks.ghatne_ki_wajah"):t("tasks.note_optional")}
                </label>
                <textarea rows={2} value={pctNote} onChange={e=>setPctNote(e.target.value.slice(0,300))}
                  placeholder={isDrop?t("tasks.ghatne_ki_wajah_ph"):t("tasks.note_kya_kaam_hua_ai_isse")}
                  style={{width:"100%",padding:"9px 11px",borderRadius:8,
                    border:"1.5px solid "+((isDrop&&!dropNoteOk)?"#FCA5A5":"#E2E8F0"),
                    background:(isDrop&&!dropNoteOk)?"#FFFBFB":"white",fontSize:12.5,
                    color:"#1E293B",outline:"none",fontFamily:"inherit",boxSizing:"border-box",resize:"none",lineHeight:1.5}}/>
                {isDrop&&!dropNoteOk&&(
                  <div style={{fontSize:10.5,color:"#DC2626",marginTop:3}}>{t("tasks.ghatne_ki_wajah_hint", { n: 10 })}</div>
                )}
              </div>
            )}
            {/* % ka update bhi ab wahi raasta leta hai jo qty ka leta hai —
                dpr_task_actuals me ek nishaan, note ke saath. Isse pehle
                seedha progress badal jaata tha aur DPR/Sahayak ko us din ke
                % wale task ka pata hi nahi chalta tha. */}
            {canTaskEntry&&<button onClick={async()=>{
              setSaving(true);
              const res=await api.post("/budget/task/"+task.id+"/progress",{
                report_date:todayISO(),
                done_qty:0, pct:prog, remarks:pctNote.trim()||"Web se darj",
                // Alag khaana — `remarks` me hum khud "Web se darj" bhar dete
                // hain, to usse ye pata nahi chalta ki aadmi ne jaan-boojh
                // kar wajah likhi hai.
                drop_note:isDrop?pctNote.trim():undefined,
              });
              setSaving(false);
              if(res.success){setPctNote("");onUpdate(task.id,{progress:prog,status:autoStatus(prog)});onClose();}
              else alert(res.message||"Save failed");
            }} disabled={saving||(isDrop&&!dropNoteOk)}
              style={{width:"100%",padding:"14px",borderRadius:10,background:(saving||(isDrop&&!dropNoteOk))?"#94A3B8":"#2563EB",color:"white",fontSize:15,fontWeight:700,border:"none",cursor:(saving||(isDrop&&!dropNoteOk))?"default":"pointer",letterSpacing:".2px"}}>
              {saving?t("common.saving"):t("tasks.save_progress")}
            </button>}
          </>}
        </div>

        {/* ════════════ MATERIALS SECTION ════════════ */}
        <div ref={materialsRef} data-section="materials" style={{padding:"20px 14px 6px"}}>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
            <div style={{width:3,height:18,borderRadius:2,background:"#059669"}}/>
            <span style={{fontSize:12,fontWeight:700,color:"#1E293B",textTransform:"uppercase",letterSpacing:".5px"}}>{t("common.materials")}</span>
            {materials.length>0&&<span style={{background:"#D1FAE5",color:"#065F46",fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:20}}>{materials.length} items</span>}
          </div>
          {/* 3 action buttons — company jo band kare wo nahi dikhta (Settings →
              Task Screen); teeno band to patti hi nahi. New MR default se band. */}
          {(()=>{
            const btns=[
              ui.markUsed&&{id:"used",l:t("tasks.mark_used"),on:matTab==="usedlog",click:()=>setMatTab(matTab==="usedlog"?"none":"usedlog"),c:"#16A34A",brd:"#BBF7D0",bg:"#F0FDF4",onBg:"#DCFCE7",ic:"M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 12h6M9 16h4"},
              ui.newMr&&{id:"mr",l:t("tasks.new_mr"),on:false,click:()=>setShowMRModal(true),c:"#2563EB",brd:"#BFDBFE",bg:"#EFF6FF",onBg:"#EFF6FF",ic:"M12 5v14M5 12h14"},
              ui.grn&&{id:"grn",l:"GRN",on:false,click:()=>setShowGRNModal(true),c:"#059669",brd:"#A7F3D0",bg:"#ECFDF5",onBg:"#ECFDF5",ic:"M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"},
            ].filter(Boolean);
            if(!btns.length) return null;
            return (
              <div style={{display:"grid",gridTemplateColumns:`repeat(${btns.length},1fr)`,gap:8,marginBottom:14}}>
                {btns.map(b=>(
                  <button key={b.id} onClick={b.click}
                    style={{padding:"12px 6px",borderRadius:10,border:"1.5px solid "+(b.on?b.c:b.brd),background:b.on?b.onBg:b.bg,color:b.c,fontSize:12,fontWeight:700,cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d={b.ic}/></svg>
                    {b.l}
                  </button>
                ))}
              </div>
            );
          })()}
          {/* Mark Used panel */}
          {matTab==="usedlog"&&(
            <div style={{background:"#F0FDF4",border:"1px solid #BBF7D0",borderRadius:10,padding:"14px",marginBottom:12}}>
              <div style={{fontSize:12,fontWeight:700,color:"#15803D",marginBottom:10,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span>{t("tasks.mark_material_used")}</span>
                <button onClick={()=>setMatTab("none")} style={{background:"none",border:"none",cursor:"pointer",color:"#94A3B8",fontSize:22,lineHeight:1,padding:0}}>×</button>
              </div>
              {invLoading&&<div style={{textAlign:"center",padding:"12px 0",color:"#94A3B8",fontSize:12}}>{t("common.loading_inventory")}</div>}
              {!invLoading&&inventory.filter(i=>Number(i.balance||0)>0).length>0&&(
                <div style={{marginBottom:10}}>
                  <div style={{fontSize:10.5,color:"#64748B",fontWeight:600,marginBottom:6,textTransform:"uppercase",letterSpacing:".4px"}}>{t("tasks.select_from_stock")}</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,maxHeight:180,overflowY:"auto"}}>
                    {inventory.filter(i=>Number(i.balance||0)>0).map((item,i)=>{
                      const isSel=usedLogForm.material_name===item.material_name;
                      return(
                        <div key={i} onClick={()=>setUsedLogForm(f=>({...f,material_name:item.material_name,unit:item.unit||"Nos"}))}
                          style={{padding:"10px",borderRadius:8,border:"1.5px solid "+(isSel?"#16A34A":"#BBF7D0"),background:isSel?"#DCFCE7":"white",cursor:"pointer"}}>
                          <div style={{fontSize:12,fontWeight:700,color:isSel?"#15803D":"#1E293B"}}>{item.material_name}</div>
                          <div style={{fontSize:10.5,color:"#64748B"}}>{t("tasks.bal_balance_unit", { balance: item.balance, unit: item.unit })}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:8,marginBottom:10}}>
                <div>
                  <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("master_library.material_name")}</label>
                  <input value={usedLogForm.material_name} onChange={e=>{
                      const v=e.target.value;
                      const m=matLib.find(x=>(x.name||"").trim().toLowerCase()===v.trim().toLowerCase());
                      setUsedLogForm(f=>({...f,material_name:v,unit:stockOfName(v)||m?.unit||f.unit}));
                    }} placeholder={t("tasks.e_g_cement")} list="usedlog-matlib"
                    style={{width:"100%",padding:"9px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                  <datalist id="usedlog-matlib">{matLib.map(m=><option key={m.id} value={m.name}/>)}</datalist>
                </div>
                <div>
                  <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.qty")}</label>
                  <input type="number" value={usedLogForm.used_qty} onChange={e=>setUsedLogForm(f=>({...f,used_qty:e.target.value}))} placeholder="0"
                    style={{width:"100%",padding:"9px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                </div>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                <div>
                  {(() => {
                    const matName = usedLogForm.material_name || "";
                    const inStock = !!stockOfName(matName);
                    const libUnit = (matLib.find(m => ptStockKey(m.name) === ptStockKey(matName)) || {}).unit;
                    return (
                      <>
                        <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>
                          {t("common.unit")}{inStock && <span style={{marginLeft:5,fontSize:9,color:"#9CA3AF",textTransform:"none",fontWeight:500}}>· {t("unit.stock_unit")}</span>}
                        </label>
                        {inStock ? (
                          <UnitPickOrLock st={stOfName(matName)} unit={usedUnitOf(usedLogForm)}
                            onChange={u=>setUsedLogForm(f=>({...f,unit:u,stock_factor:""}))}
                            style={{width:"100%",padding:"9px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",fontFamily:"inherit"}}
                            lockStyle={{width:"100%",padding:"9px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,color:"#374151",background:"#F8F9FB",fontFamily:"inherit",fontWeight:600,display:"flex",alignItems:"center",gap:6,height:39,boxSizing:"border-box"}}/>
                        ) : (
                          <PickSelect value={usedLogForm.unit} onChange={e=>setUsedLogForm(f=>({...f,unit:e.target.value}))}
                            style={{width:"100%",padding:"9px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",fontFamily:"inherit"}}>
                            {ptWithUnit(unitOpts,usedLogForm.unit,libUnit).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                          </PickSelect>
                        )}
                      </>
                    );
                  })()}
                </div>
                <div>
                  <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.date")}</label>
                  <input type="date" value={usedLogForm.used_date} onChange={e=>setUsedLogForm(f=>({...f,used_date:e.target.value}))}
                    style={{width:"100%",padding:"9px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                </div>
              </div>
              {/* Unit card: "45 Mtr = 3.75 Nos", ya "1 Bundle = [5] Nos" (19 Oct 2026) */}
              <div style={{marginTop:-4,marginBottom:8}}>
                <StockConvLine st={stOfName(usedLogForm.material_name)} unit={usedUnitOf(usedLogForm)} qty={usedLogForm.used_qty}
                  factor={usedLogForm.stock_factor} onFactor={v=>setUsedLogForm(f=>({...f,stock_factor:v}))}/>
              </div>
              <input value={usedLogForm.remark} onChange={e=>setUsedLogForm(f=>({...f,remark:e.target.value}))} placeholder={t("common.remark_optional")}
                style={{width:"100%",padding:"9px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit",marginBottom:10}}/>
              {/* Material Zimmedari — kis store issue (zimmedar) se laga; pehli khuli line default */}
              <div style={{marginTop:-4,marginBottom:10}}>
                <CustodyLinePick projectId={task.project_id||projectId} material={usedLogForm.material_name}
                  value={usedLogForm.custody_line_id} onChange={v=>setUsedLogForm(f=>({...f,custody_line_id:v}))}/>
              </div>
              <button disabled={usedLogSaving||!usedLogForm.material_name||!usedLogForm.used_qty||needsFactor(stOfName(usedLogForm.material_name),usedUnitOf(usedLogForm),usedLogForm.used_qty,usedLogForm.stock_factor)} onClick={async()=>{
                if(!usedLogForm.material_name||!usedLogForm.used_qty) return;
                setUsedLogSaving(true);
                const uu=usedUnitOf(usedLogForm);
                const sf=factorOf(stOfName(usedLogForm.material_name),uu,usedLogForm.used_qty,usedLogForm.stock_factor);
                const {stock_factor:_sf,...uf}=usedLogForm;
                const res=await api.post("/tasks/"+task.id+"/used-log",{...uf,unit:uu,...(sf?{stock_factor:sf}:{})});
                if(res.success){
                  setUsedLog(p=>[res.data,...p]);
                  setUsedLogForm({material_name:"",used_qty:"",unit:"Nos",remark:"",used_date:todayISO()});
                  setMatTab("none");
                } else {
                  // Hissa B: kisi aur task ki zimmedari — manzoori maango.
                  const asked=await askCustodyApproval(res,{task_id:task.id,qty:uf.used_qty,unit:uu,...(sf?{stock_factor:sf}:{}),remark:uf.remark,used_date:uf.used_date,via:"task"});
                  if(!asked) alert(res.message||"Failed");
                  else if(asked.asked){ alert(asked.message); if(asked.ok){ setUsedLogForm({material_name:"",used_qty:"",unit:"Nos",remark:"",used_date:todayISO()}); setMatTab("none"); } }
                }
                setUsedLogSaving(false);
              }} style={{width:"100%",padding:"12px",borderRadius:8,background:usedLogSaving?"#94A3B8":"#16A34A",color:"white",fontSize:13,fontWeight:700,border:"none",cursor:"pointer"}}>
                {usedLogSaving?t("common.saving"):t("tasks.log_usage")}
              </button>
            </div>
          )}
          {/* Used log recent */}
          {usedLog.length>0&&matTab!=="usedlog"&&(
            <div style={{marginBottom:10}}>
              <div style={{fontSize:10,fontWeight:600,color:"#64748B",textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>{t("tasks.recent_usage")}</div>
              {usedLog.slice(0,3).map((u,i)=>{
                const showDel = u.id && canDeleteUsed(u.created_by, u.created_at);
                return (
                <div key={u.id||i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 11px",background:"#F0FDF4",borderRadius:7,marginBottom:5,border:"1px solid #BBF7D0",gap:8}}>
                  <span style={{fontSize:12,fontWeight:600,color:"#065F46",flex:1,minWidth:0,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{u.material_name}</span>
                  <span style={{fontSize:12,fontWeight:700,color:"#16A34A"}}>{u.used_qty} {u.unit}</span>
                  {showDel?(
                    <button title={t("tasks.delete_this_used_entry")}
                      onClick={async()=>{
                        const reason=await window.promptAsync(t("material.used_delete_reason_ask",{qty:u.used_qty,unit:u.unit||""}));
                        if(reason==null) return;
                        if(reason.trim().length<3){ alert(t("material.used_delete_reason_short")); return; }
                        const r=await api.del("/tasks/"+task.id+"/used-log/"+u.id,{reason:reason.trim()});
                        if(r.success){
                          setUsedLog(p=>p.filter(x=>x.id!==u.id));
                        } else {
                          alert(r.message||"Delete fail ho gaya");
                        }
                      }}
                      style={{background:"none",border:"none",cursor:"pointer",padding:3,borderRadius:4,color:"#DC2626",display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6"/></svg>
                    </button>
                  ):null}
                </div>
                );
              })}
              {usedLog.length>3&&<div style={{textAlign:"center",fontSize:11,color:"#64748B",padding:"4px 0"}}>+{usedLog.length-3} more</div>}
            </div>
          )}
          {/* Material activity list */}
          {matLoading&&<div style={{textAlign:"center",padding:"24px 0",color:"#94A3B8",fontSize:13}}>{t("tasks.loading_materials")}</div>}
          {!matLoading&&materials.length>0&&(isMobile?(
            /* ── Mobile: compact TABLE view ── */
            <div style={{background:"white",borderRadius:10,border:"1px solid #E2E8F0",overflow:"hidden",marginBottom:8}}>
              {/* Table header */}
              <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr 1fr",background:"#F8FAFC",borderBottom:"1px solid #E2E8F0",padding:"8px 12px"}}>
                {["ITEM","ALLOTTED","USED","LEFT"].map(h=>(
                  <span key={h} style={{fontSize:9.5,fontWeight:700,color:"#94A3B8",letterSpacing:".4px",textTransform:"uppercase"}}>{h}</span>
                ))}
              </div>
              {/* Table rows */}
              {materials.map((m,i)=>{
                const left=Number(m.required_qty||0)-Number(m.used_qty||0);
                const isOdd=i%2===1;
                return(
                  <div key={i} style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr 1fr",padding:"10px 12px",background:isOdd?"#FAFAFA":"white",borderBottom:i<materials.length-1?"1px solid #F1F5F9":"none",alignItems:"center"}}>
                    <div style={{fontSize:12.5,fontWeight:600,color:"#1E293B",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.material_name}</div>
                    <div style={{fontSize:12,color:"#475569"}}>{m.required_qty||0} <span style={{fontSize:9,color:"#94A3B8"}}>{m.unit}</span></div>
                    <div style={{fontSize:12,fontWeight:600,color:Number(m.used_qty)>0?"#D97706":"#94A3B8"}}>{m.used_qty||0} <span style={{fontSize:9,color:"#94A3B8"}}>{m.unit}</span></div>
                    <div style={{fontSize:12,fontWeight:600,color:left>0?"#059669":left<0?"#DC2626":"#94A3B8"}}>{left} <span style={{fontSize:9,color:"#94A3B8"}}>{m.unit}</span></div>
                  </div>
                );
              })}
            </div>
          ):(
            /* ── Desktop: card view ── */
            <div>
              <div style={{fontSize:10,fontWeight:600,color:"#64748B",textTransform:"uppercase",letterSpacing:".4px",marginBottom:8}}>{t("tasks.material_activity_materials", { materials: materials.length })}</div>
              {materials.map((m,i)=>{
                const mrC=m.mat_status==="Received"||m.mat_status==="PartialReceived"?"#16A34A":m.mat_status==="Ordered"?"#D97706":m.mr_status==="Approved"?"#2563EB":"#64748B";
                const mrL=m.mat_status==="Received"?"Received":m.mat_status==="PartialReceived"?"Partial Rcvd":m.mat_status==="Ordered"?"Ordered":m.mr_status==="Approved"?"Approved":m.mr_status||"Pending";
                return(
                  <div key={i} style={{background:"white",borderRadius:9,padding:"10px 12px",border:"1px solid #E2E8F0",marginBottom:7,borderLeft:"3px solid "+mrC}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                      <div style={{fontSize:13,fontWeight:700,color:"#1E293B"}}>{m.material_name}</div>
                      <span style={{fontSize:9.5,fontWeight:700,padding:"2px 8px",borderRadius:4,background:mrC+"22",color:mrC}}>{mrL}</span>
                    </div>
                    <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
                      {m.required_qty>0&&<span style={{fontSize:11,color:"#94A3B8"}}>{t("tasks.req")} <b style={{color:"#475569"}}>{m.required_qty} {m.unit}</b></span>}
                      {m.received_qty>0&&<span style={{fontSize:11,color:"#94A3B8"}}>{t("tasks.rcvd")} <b style={{color:"#16A34A"}}>{m.received_qty} {m.unit}</b></span>}
                      {m.used_qty>0&&<span style={{fontSize:11,color:"#94A3B8"}}>{t("tasks.used")} <b style={{color:"#D97706"}}>{m.used_qty} {m.unit}</b></span>}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {!matLoading&&materials.length===0&&usedLog.length===0&&(
            <div style={{textAlign:"center",padding:"32px 0",color:"#94A3B8"}}>
              <svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth={1.5} style={{margin:"0 auto 8px",display:"block"}}><path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
              <div style={{fontSize:13}}>{t("tasks.no_material_activity_yet")}</div>
            </div>
          )}
        </div>

        {/* ════════════ LABOUR ATTENDANCE SECTION ════════════
            Yahan pehle apna alag hazri form tha jo task_labour me likhta
            tha. Us table ko na payroll padhta hai na DPR, aur na hi wo
            Attendance tab me dikhta tha — matlab ek hi aadmi ki hazri do
            jagah lagti thi aur do me se ek kahin nahi pahunchti thi.
            Uske alawa uski subcon/vendor list poori company ki thi, is
            project ki nahi.

            Ab ye section us din ki ASLI hazri dikhata hai (wahi jo
            Attendance tab me hai), aur lagane ka kaam wahin hota hai —
            ek jagah. Phone par ye kaam task ke andar hi ho jaata hai,
            kyunki site wala aadmi wahin khada hota hai. */}
        <div ref={labourRef} data-section="labour" style={{padding:"20px 14px 6px"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{width:3,height:18,borderRadius:2,background:"#2563EB"}}/>
              <span style={{fontSize:12,fontWeight:700,color:"#1E293B",textTransform:"uppercase",letterSpacing:".5px"}}>{t("tasks.labour_attendance")}</span>
            </div>
            <input type="date" value={labDate} onChange={e=>setLabDate(e.target.value)}
              style={{padding:"6px 9px",borderRadius:7,border:"1px solid #E2E8F0",fontSize:12,outline:"none"}}/>
          </div>

          <div style={{background:"#EFF6FF",border:"1px solid #BFDBFE",borderRadius:9,padding:"9px 12px",marginBottom:12,fontSize:11.5,color:"#1E40AF",lineHeight:1.55}}>
            {t("tasks.hazri_site_ki_hai")}
          </div>

          {labLoading && <div style={{textAlign:"center",padding:"20px 0",color:"#94A3B8",fontSize:13}}>{t("common.loading")}</div>}

          {!labLoading && (()=>{
            const rows=(dayAtt||[]).filter(r=>String(r.date||"").slice(0,10)===labDate);
            if(!rows.length) return (
              <div style={{textAlign:"center",padding:"24px 0",color:"#94A3B8",fontSize:12}}>{t("tasks.us_din_ki_hazri_nahi_lagi")}</div>
            );
            const TYPE_META={company:{l:t("common.company"),ic:"👷",c:"#16A34A",bg:"#DCFCE7"},
                             subcon:{l:t("common.subcon"),ic:"🏗",c:"#2563EB",bg:"#DBEAFE"},
                             vendor:{l:t("common.vendor"),ic:"🏢",c:"#D97706",bg:"#FEF3C7"}};
            return rows.map(r=>{
              const entries=Array.isArray(r.entries)?r.entries:[];
              const m=TYPE_META[r.type]||TYPE_META.company;
              // Name-mode me P poore aur H aadhe — wahi formula jo Attendance
              // tab aur roz ka byora lagate hain, taaki teen jagah teen ginti
              // na dikhe.
              const head=r.mode==="count"
                ? entries.reduce((s,e)=>s+(Number(e.present)||Number(e.count)||0),0)
                : entries.reduce((s,e)=>s+(e.status==="P"?1:e.status==="H"?0.5:0),0);
              return (
                <div key={r.id} style={{background:"white",borderRadius:10,border:"1px solid #E2E8F0",padding:"10px 12px",marginBottom:7}}>
                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:entries.length?7:0}}>
                    <span style={{fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:20,background:m.bg,color:m.c}}>{m.ic} {m.l}</span>
                    {(r.subcon_name||r.vendor_name)&&(
                      <span style={{fontSize:11.5,fontWeight:600,color:"#1E293B"}}>{r.subcon_name||r.vendor_name}</span>
                    )}
                    <span style={{flex:1}}/>
                    <span style={{fontSize:13,fontWeight:800,color:"#1E293B"}}>{Math.round(head*10)/10}</span>
                    <span style={{fontSize:10,color:"#94A3B8"}}>{t("tasks.log_site_par")}</span>
                  </div>
                  {entries.slice(0,8).map((e,i)=>(
                    <div key={i} style={{display:"flex",alignItems:"center",gap:8,fontSize:11.5,color:"#475569",padding:"2px 0"}}>
                      <span style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.name||e.role||"—"}</span>
                      {r.mode==="count"
                        ? <b style={{color:"#1E293B"}}>{Number(e.present)||Number(e.count)||0}</b>
                        : <span style={{fontSize:9.5,fontWeight:700,padding:"1px 6px",borderRadius:4,
                            background:e.status==="P"?"#DCFCE7":e.status==="A"?"#FEE2E2":"#FEF3C7",
                            color:e.status==="P"?"#16A34A":e.status==="A"?"#DC2626":"#D97706"}}>{e.status}</span>}
                    </div>
                  ))}
                  {entries.length>8&&(
                    <div style={{fontSize:10.5,color:"#94A3B8",marginTop:3}}>{t("tasks.aur_n_aur", { n: entries.length-8 })}</div>
                  )}
                </div>
              );
            });
          })()}
        </div>

        {/* ════════════ PHOTOS SECTION ════════════ */}
        <div ref={photosRef} data-section="photos" style={{padding:"20px 14px 6px"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{width:3,height:18,borderRadius:2,background:"#EA580C"}}/>
              <span style={{fontSize:12,fontWeight:700,color:"#1E293B",textTransform:"uppercase",letterSpacing:".5px"}}>{t("common.photos")}</span>
              {photos.length>0&&<span style={{background:"#FEF3C7",color:"#92400E",fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:20}}>{photos.length}</span>}
            </div>
            {/* Yahan "Add Photo" ka button tha — 26 Sep 2026 ko hata diya
                (mobile se bhi usi din). Aise chhuti hui photo kisi kaam se
                judi nahi hoti thi: na pata chalta tha kis din ka kaam hai,
                na kis entry ka saboot. Ab photo progress, material used ya
                issue ke saath hi aati hai — aur company Settings → Photo
                Settings se tay karti hai ki wo zaroori hai ya nahi.
                Ye album wahi sab dikhata hai. */}
          </div>
          {phLoading&&<div style={{textAlign:"center",padding:"24px 0",color:"#94A3B8",fontSize:13}}>{t("tasks.loading_photos")}</div>}
          {!phLoading&&photos.length===0&&(
            <div style={{textAlign:"center",padding:"40px 0",color:"#94A3B8"}}>
              <svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth={1.5} style={{marginBottom:8}}><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx={12} cy={13} r={4}/></svg>
              <div style={{fontSize:13}}>{t("tasks.no_photos_yet")}</div>
              <div style={{fontSize:11,marginTop:4,color:"#CBD5E1"}}>{t("tasks.photo_kaam_ke_saath")}</div>
            </div>
          )}
          {!phLoading&&photos.length>0&&(
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              {photos.map(p=>(
                <div key={p.id} style={{borderRadius:12,overflow:"hidden",border:"1px solid #E2E8F0",background:"white",cursor:"zoom-in"}} onClick={()=>setFullPhoto(p)}>
                  <div style={{position:"relative"}}>
                    <img src={cld(p.photo_url, "tile")} alt="site" style={{width:"100%",height:130,objectFit:"cover",display:"block"}}/>
                    {(p.lat||p.lng)&&<div style={{position:"absolute",bottom:5,left:5,background:"rgba(0,0,0,.6)",borderRadius:10,padding:"2px 8px",display:"flex",alignItems:"center",gap:3}}>
                      <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2}><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx={12} cy={10} r={3}/></svg>
                      <span style={{fontSize:8,color:"white",fontWeight:600}}>GPS</span>
                    </div>}
                  </div>
                  <div style={{padding:"7px 10px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span style={{fontSize:10.5,color:"#94A3B8"}}>{new Date(p.created_at).toLocaleDateString("en-IN")}</span>
                    {canTaskEdit&&<button onClick={async e=>{e.stopPropagation();if(await window.confirmAsync(t("tasks.delete_photo"))){const r=await api.del("/tasks/"+task.id+"/photos/"+p.id);if(r.success)setPhotos(prev=>prev.filter(x=>x.id!==p.id));}}}
                      style={{background:"none",border:"none",cursor:"pointer",color:"#EF4444",padding:4,display:"flex"}}>
                      <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                    </button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ════════════ ISSUES SECTION ════════════ */}
        <div ref={issuesRef} data-section="issues" style={{padding:"20px 14px 20px"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{width:3,height:18,borderRadius:2,background:"#DC2626"}}/>
              <span style={{fontSize:12,fontWeight:700,color:"#1E293B",textTransform:"uppercase",letterSpacing:".5px"}}>{t("common.issues")}</span>
              {issues.length>0&&<span style={{background:"#FEE2E2",color:"#DC2626",fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:20}}>{issues.filter(i=>i.status==="Open"||i.status==="In Progress").length} open</span>}
            </div>
            {canTaskEntry&&<button onClick={()=>setShowIssueForm(s=>!s)}
              style={{padding:"9px 16px",borderRadius:8,background:showIssueForm?"#F1F5F9":"#DC2626",color:showIssueForm?"#64748B":"white",border:"none",fontSize:13,fontWeight:600,cursor:"pointer",minHeight:40}}>
              {showIssueForm?t("common.cancel"):t("grn_issue.issue")}
            </button>}
          </div>
          {showIssueForm&&(
            <div style={{background:"white",borderRadius:12,padding:"16px",border:"1.5px solid #FECACA",marginBottom:12}}>
              <div style={{marginBottom:10}}>
                <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.title")}</label>
                <input value={issueForm.title} onChange={e=>setIssueForm(p=>({...p,title:e.target.value}))} placeholder={t("tasks.describe_the_issue")}
                  style={{width:"100%",padding:"10px",borderRadius:8,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              </div>
              <div style={{marginBottom:10}}>
                <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.description")}</label>
                <textarea value={issueForm.description} onChange={e=>setIssueForm(p=>({...p,description:e.target.value}))} rows={2} placeholder={t("tasks.more_details")}
                  style={{width:"100%",padding:"10px",borderRadius:8,border:"1.5px solid #E2E8F0",fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"none"}}/>
              </div>
              <div style={{marginBottom:10}}>
                <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:6,textTransform:"uppercase"}}>{t("common.priority")}</label>
                <div style={{display:"flex",gap:6}}>
                  {PRIORITIES.map(p=>(
                    <button key={p} onClick={()=>setIssueForm(prev=>({...prev,priority:p}))}
                      style={{flex:1,padding:"8px",borderRadius:7,border:"1.5px solid "+(issueForm.priority===p?priC[p].c:"#E2E8F0"),background:issueForm.priority===p?priC[p].bg:"white",color:issueForm.priority===p?priC[p].c:"#64748B",fontSize:11,fontWeight:issueForm.priority===p?700:400,cursor:"pointer"}}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:12}}>
                <div>
                  <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("mom.assign_to")}</label>
                  <SearchSelect value={issueForm.assigned_to} options={issueTeam}
                    onChange={v=>setIssueForm(p=>({...p,assigned_to:v}))} placeholder={t("tasks.select")}/>
                </div>
                <div>
                  <label style={{fontSize:10,fontWeight:700,color:"#64748B",display:"block",marginBottom:4,textTransform:"uppercase"}}>{t("common.category")}</label>
                  <SearchSelect value={issueForm.work_category} options={issueWorkCats}
                    onChange={v=>setIssueForm(p=>({...p,work_category:v}))} placeholder={t("tasks.select")}/>
                </div>
              </div>
              {/* Photo upload */}
              <label style={{display:"flex",alignItems:"center",gap:7,padding:"9px 14px",borderRadius:8,border:"1.5px dashed #E2E8F0",cursor:"pointer",marginBottom:12,color:"#64748B",fontSize:12,fontWeight:500}}>
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#EA580C" strokeWidth={2}><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx={12} cy={13} r={4}/></svg>
                {issueUploading?t("common.uploading"):t("tasks.attach_a_photo_optional")}
                <input type="file" accept="image/*" style={{display:"none"}} disabled={issueUploading} onChange={async(e)=>{
                  const file=e.target.files[0]; if(!file) return;
                  setIssueUploading(true);
                  try{const cd=await uploadToCloudinary(file,"issue_photos");setIssueForm(p=>({...p,photo_url:cd.secure_url}));}catch{alert(t("common.upload_failed"));}
                  setIssueUploading(false);e.target.value="";
                }}/>
              </label>
              {issueForm.photo_url&&<img src={cld(issueForm.photo_url, "tile")} style={{width:"100%",borderRadius:8,marginBottom:12,maxHeight:160,objectFit:"cover"}}/>}
              <button onClick={async()=>{
                if(!issueForm.title.trim()) return alert(t("design.title_required"));
                const res=await api.post("/tasks/"+task.id+"/issues",issueForm);
                if(res.success){setIssues(p=>[res.data,...p]);setIssueForm({title:"",description:"",priority:"Medium",assigned_to:"",work_category:""});setShowIssueForm(false);}
                else alert(res.message||"Failed");
              }} style={{width:"100%",padding:"13px",borderRadius:9,background:"#DC2626",color:"white",fontSize:14,fontWeight:700,border:"none",cursor:"pointer"}}>
               {t("material_flow.create_issue")}
              </button>
            </div>
          )}
          {issLoading&&<div style={{textAlign:"center",padding:"24px 0",color:"#94A3B8",fontSize:13}}>{t("projects.loading_issues")}</div>}
          {!issLoading&&issues.length===0&&!showIssueForm&&(
            <div style={{textAlign:"center",padding:"32px 0",color:"#94A3B8"}}>
              <svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth={1.5} style={{marginBottom:8}}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>
              <div style={{fontSize:13}}>{t("tasks.no_issues_logged")}</div>
            </div>
          )}
          {issues.map(issue=>{
            const pc=priC[issue.priority]||priC["Medium"];
            const ic=issC[issue.status]||issC["Open"];
            const isExp=expandedIssue===issue.id;
            return(
              <div key={issue.id} style={{background:"white",borderRadius:10,border:"1px solid #E2E8F0",marginBottom:8,overflow:"hidden",borderLeft:"3px solid "+ic.c}}>
                <div style={{padding:"12px 13px",cursor:"pointer"}} onClick={()=>setExpandedIssue(isExp?null:issue.id)}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                    <div style={{flex:1,marginRight:8}}>
                      <div style={{fontSize:13,fontWeight:700,color:"#1E293B",marginBottom:3}}>{issue.title}</div>
                      {issue.description&&!isExp&&<div style={{fontSize:11,color:"#64748B",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{issue.description}</div>}
                      {!isExp&&(issue.assigned_to||issue.work_category)&&(
                        <div style={{display:"flex",gap:5,marginTop:5,flexWrap:"wrap"}}>
                          {issue.assigned_to&&<span style={{fontSize:10,color:"#2563EB",background:"#DBEAFE",borderRadius:4,padding:"2px 7px",fontWeight:600}}>👤 {issue.assigned_to}</span>}
                          {issue.work_category&&<span style={{fontSize:10,color:"#7C3AED",background:"#EDE9FE",borderRadius:4,padding:"2px 7px",fontWeight:600}}>🔧 {issue.work_category}</span>}
                        </div>
                      )}
                    </div>
                    <div style={{display:"flex",gap:5,alignItems:"center",flexShrink:0}}>
                      {issue.photo_url&&!isExp&&<img src={cld(issue.photo_url, "thumb")} style={{width:38,height:38,borderRadius:6,objectFit:"cover",border:"1px solid #E2E8F0"}} onClick={e=>{e.stopPropagation();setFullPhoto({photo_url:issue.photo_url,created_at:issue.created_at});}}/>}
                      <span style={{background:pc.bg,color:pc.c,fontSize:9,fontWeight:700,padding:"2px 7px",borderRadius:4}}>{issue.priority}</span>
                      <span style={{background:ic.bg,color:ic.c,fontSize:9,fontWeight:700,padding:"2px 7px",borderRadius:4}}>{issue.status}</span>
                      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth={2}><path d={isExp?"M18 15l-6-6-6 6":"M6 9l6 6 6-6"}/></svg>
                    </div>
                  </div>
                </div>
                {isExp&&(
                  <div style={{padding:"0 13px 14px",borderTop:"1px solid #F1F5F9"}}>
                    {issue.description&&<div style={{fontSize:12,color:"#475569",lineHeight:1.5,marginBottom:9,marginTop:9}}>{issue.description}</div>}
                    {(issue.assigned_to||issue.work_category)&&(
                      <div style={{display:"flex",gap:6,marginBottom:9,flexWrap:"wrap"}}>
                        {issue.assigned_to&&<span style={{fontSize:11,color:"#2563EB",background:"#DBEAFE",borderRadius:4,padding:"3px 9px",fontWeight:600}}>👤 {issue.assigned_to}</span>}
                        {issue.work_category&&<span style={{fontSize:11,color:"#7C3AED",background:"#EDE9FE",borderRadius:4,padding:"3px 9px",fontWeight:600}}>🔧 {issue.work_category}</span>}
                      </div>
                    )}
                    {issue.photo_url&&<img src={cld(issue.photo_url, "card")} style={{width:"100%",borderRadius:8,marginBottom:10,cursor:"zoom-in",maxHeight:180,objectFit:"cover"}} onClick={()=>setFullPhoto({photo_url:issue.photo_url})}/>}
                    <TaskIssueEdit taskId={task.id} issue={issue} priorities={PRIORITIES}
                      onSaved={b=>setIssues(p=>p.map(x=>x.id===issue.id?{...x,...b}:x))}/>
                    <TaskIssueChat issueId={issue.id}/>
                    {canTaskEdit&&<div style={{marginBottom:9}}>
                      <div style={{fontSize:10,fontWeight:600,color:"#94A3B8",marginBottom:6,textTransform:"uppercase",letterSpacing:".4px"}}>{t("tasks.change_status")}</div>
                      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                        {ISSUE_STATUS.map(s=>(
                          <button key={s} onClick={async()=>{const r=await api.put("/tasks/"+task.id+"/issues/"+issue.id,{status:s});if(r.success)setIssues(p=>p.map(x=>x.id===issue.id?{...x,status:s}:x));}}
                            style={{padding:"6px 12px",borderRadius:20,border:"1.5px solid "+(issue.status===s?issC[s].c:"#E2E8F0"),background:issue.status===s?issC[s].bg:"white",color:issue.status===s?issC[s].c:"#64748B",fontSize:11,fontWeight:issue.status===s?700:400,cursor:"pointer"}}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>}
                    {canDelIssue(issue)&&<button onClick={async()=>{if(await window.confirmAsync(t("tasks.delete_issue"))){const r=await api.del("/tasks/"+task.id+"/issues/"+issue.id);if(r.success){setIssues(p=>p.filter(x=>x.id!==issue.id));setExpandedIssue(null);}else window.alert(r.message||t("tasks.del_fail"));}}}
                      style={{fontSize:11,color:"#EF4444",background:"none",border:"none",cursor:"pointer",padding:0}}>{t("tasks.delete_issue_2")}</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>


      </div>{/* end scrollable body */}

      {/* ── COMMENTS — Fixed at bottom (mobile + desktop) ── */}
      <div style={{borderTop:"1px solid #E2E8F0",background:"white",flexShrink:0}}>
        {comments.length>0&&(
          <div style={{maxHeight:110,overflowY:"auto",padding:"8px 14px 4px"}}>
            {comments.slice(-20).map(c=>(
              <div key={c.id} style={{display:"flex",gap:8,marginBottom:7}}>
                <div style={{width:24,height:24,borderRadius:"50%",background:"linear-gradient(135deg,#2563EB,#7C3AED)",display:"flex",alignItems:"center",justifyContent:"center",color:"white",fontSize:10,fontWeight:700,flexShrink:0}}>
                  {(c.user_name||"?").charAt(0)}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <span style={{fontSize:11,fontWeight:600,color:"#1E293B"}}>{c.user_name||t("common.user")} </span>
                  <span style={{fontSize:10,color:"#94A3B8"}}>{new Date(c.created_at).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</span>
                  <div style={{fontSize:12.5,color:"#334155",marginTop:1,lineHeight:1.4}}>{c.text}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div style={{display:"flex",gap:8,padding:"8px 12px 10px",alignItems:"center"}}>
          <input value={commentText} onChange={e=>setCommentText(e.target.value)}
            placeholder={t("tasks.add_a_comment")}
            onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendComment();}}}
            style={{flex:1,padding:"10px 14px",borderRadius:22,border:"1.5px solid #E2E8F0",fontSize:13,color:"#1E293B",background:"#F8FAFC",outline:"none",fontFamily:"inherit"}}
            onFocus={e=>e.target.style.borderColor="#3B82F6"} onBlur={e=>e.target.style.borderColor="#E2E8F0"}/>
          <button onClick={sendComment} disabled={sendingComment||!commentText.trim()}
            style={{width:40,height:40,borderRadius:"50%",background:commentText.trim()?"#2563EB":"#E2E8F0",border:"none",cursor:commentText.trim()?"pointer":"default",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2.5}><path d="M22 2L11 13M22 2L15 22l-4-9-9-4 20-7z"/></svg>
          </button>
        </div>
      </div>
    </div>
  </>);
}

// ── Weightage: parent (ya project) ke sub-tasks ka wazan kis se ──────────
// task = null → project ka default tareeka (bachche = upar ke main tasks).
// Tareeka parent par hai, har sub-task par nahi: din aur rupaye aapas me jud
// nahi sakte. Amount / Khud bharo adhoora ho to server din par wapas aata hai
// — wahi yahan save se pehle peeli patti me dikhta hai.
function PTWeightModal({projectId,task,roots,projMode,onClose,onSaved}){
  const kids = task ? (task.children||[]) : (roots||[]);
  const own  = task && PT_WEIGHT_MODES.includes(task.weight_mode) ? task.weight_mode : "";
  const [mode,setMode] = useState(task ? own : (projMode||"days"));   // "" = project ka default
  const [wts,setWts]   = useState(()=>Object.fromEntries(kids.map(k=>[k.id,k.weightage!=null&&Number(k.weightage)>0?String(Number(k.weightage)):""])));
  const [busy,setBusy] = useState(false);
  const [error,setError]=useState("");

  const eff = mode||projMode||"days";
  const wOf = (k,m)=> m==="amount" ? ptSubtreeAmt(k) : m==="manual" ? ptPos(wts[k.id]) : ptSubtreeDays(k);
  const incomplete = eff!=="days" && kids.some(k=>!(wOf(k,eff)>0));
  const used = incomplete ? "days" : eff;
  const total = kids.reduce((a,k)=>a+wOf(k,used),0);
  const share = (k)=> total>0 ? Math.round((wOf(k,used)/total)*1000)/10 : 0;
  const badWt = eff==="manual" && kids.some(k=>{const v=String(wts[k.id]??"").trim(); return v!==""&&!(Number(v)>=0);});

  const save = async()=>{
    setBusy(true); setError("");
    let r = await api.put("/tasks/weight-mode",{project_id:projectId,task_id:task?task.id:null,mode:mode||null});
    if(r.success && eff==="manual"){
      r = await api.put("/tasks/weightages",{project_id:projectId,items:kids.map(k=>({id:k.id,weightage:String(wts[k.id]??"").trim()===""?null:Number(wts[k.id])}))});
    }
    setBusy(false);
    if(r.success) onSaved(); else setError(r.message||t("tasks.weight_save_failed"));
  };

  const L={fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:5};
  const TH={fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",padding:"6px 8px",textAlign:"right",whiteSpace:"nowrap"};
  const TD={fontSize:12,color:T.t1,padding:"7px 8px",textAlign:"right",borderTop:`1px solid ${T.b1}`,whiteSpace:"nowrap"};
  const inr=(n)=> n>0 ? "₹"+Math.round(n).toLocaleString("en-IN") : "—";
  return(<>
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:400,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",left:"50%",top:"50%",transform:"translate(-50%,-50%)",width:"min(620px,96vw)",maxHeight:"90vh",overflowY:"auto",background:T.bg,borderRadius:12,zIndex:401,boxShadow:"0 20px 60px rgba(0,0,0,0.3)"}}>
      <div style={{background:"#0D1B2A",padding:"12px 16px",borderRadius:"12px 12px 0 0",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div>
          <div style={{fontSize:13,fontWeight:700,color:"white"}}>{t("tasks.weight_title")}</div>
          <div style={{fontSize:10,color:"rgba(255,255,255,0.45)",fontFamily:task?"monospace":"inherit",marginTop:1}}>
            {task ? `${task.no} — ${String(task.name||"").slice(0,40)}` : t("tasks.weight_project_level")}
          </div>
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div style={{padding:"14px 16px"}}>
        <label style={L}>{t(task?"tasks.weight_q_task":"tasks.weight_q_project")}</label>
        <PickSelect value={mode} onChange={e=>setMode(e.target.value)}
          style={{width:"100%",padding:"8px 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:"white",cursor:"pointer"}}>
          {task&&<option value="">{t("tasks.weight_opt_default",{basis:t(ptWeightKey(projMode))})}</option>}
          <option value="days">{t("tasks.weight_opt_days")}</option>
          <option value="amount">{t("tasks.weight_opt_amount")}</option>
          <option value="manual">{t("tasks.weight_opt_manual")}</option>
        </PickSelect>
        <div style={{fontSize:10.5,color:T.t4,margin:"6px 0 12px",lineHeight:1.5}}>{t("tasks.weight_help_"+eff)}</div>

        {incomplete&&<div style={{padding:"8px 11px",borderRadius:6,background:"#FFFBEB",border:"1px solid #FCD34D",color:"#92400E",fontSize:11.5,marginBottom:10,lineHeight:1.5}}>
          {t(eff==="amount"?"tasks.weight_warn_amount":"tasks.weight_warn_manual")}
        </div>}

        <div className="gbf-box" style={{border:`1px solid ${T.b1}`,borderRadius:8,overflow:"hidden"}}>
          <table className="gbf" style={{width:"100%",borderCollapse:"collapse"}}>
            <thead><tr style={{background:T.surface}}>
              <th style={{...TH,textAlign:"left"}}>{t("tasks.weight_col_task")}</th>
              <th style={TH}>{t("tasks.weight_col_days")}</th>
              <th style={TH}>{t("tasks.weight_col_amount")}</th>
              {eff==="manual"&&<th style={TH}>{t("tasks.weight_col_weightage")}</th>}
              <th style={TH}>{t("tasks.weight_col_share")}</th>
            </tr></thead>
            <tbody>
              {kids.map(k=>{
                const missing = eff!=="days" && !(wOf(k,eff)>0);
                return(<tr key={k.id}>
                  <td style={{...TD,textAlign:"left",whiteSpace:"normal"}}><span style={{fontFamily:"monospace",fontSize:10.5,color:T.t4,marginRight:6}}>{k.no}</span>{k.name}</td>
                  <td style={TD}>{ptSubtreeDays(k)}</td>
                  <td style={{...TD,color:eff==="amount"&&missing?"#B45309":T.t1,fontWeight:eff==="amount"&&missing?700:400}}>{inr(ptSubtreeAmt(k))}</td>
                  {eff==="manual"&&<td style={TD}>
                    <input type="number" min="0" step="any" value={wts[k.id]??""} onChange={e=>setWts(p=>({...p,[k.id]:e.target.value}))}
                      style={{width:80,padding:"5px 7px",borderRadius:5,border:`1.5px solid ${missing?"#FCD34D":T.b1}`,fontSize:12,textAlign:"right",color:T.t1}}/>
                  </td>}
                  <td style={{...TD,fontWeight:700}}>{share(k)}%</td>
                </tr>);
              })}
            </tbody>
          </table>
        </div>
        <div style={{fontSize:10.5,color:T.t4,marginTop:6}}>{t("tasks.weight_share_note",{basis:t(ptWeightKey(used))})}</div>

        {error&&<div style={{marginTop:10,fontSize:11.5,color:"#B91C1C"}}>{error}</div>}
        <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:14}}>
          <button onClick={onClose} style={{padding:"7px 14px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:"white",fontSize:12,fontWeight:600,color:T.t2,cursor:"pointer"}}>{t("tasks.weight_cancel")}</button>
          <button onClick={save} disabled={busy||badWt}
            style={{padding:"7px 16px",borderRadius:6,border:"none",background:T.blu,color:"white",fontSize:12,fontWeight:700,cursor:busy||badWt?"not-allowed":"pointer",opacity:busy||badWt?0.5:1}}>
            {busy?t("tasks.weight_saving"):t("tasks.weight_save")}
          </button>
        </div>
      </div>
    </div>
  </>);
}

// ── Pin a manual % on a summary task ─────────────────────────────────────
// Deliberately heavier than a slider: the auto value is shown next to the
// manual one, and a reason + note are required, so an override is always
// explainable months later when someone asks why a phase read what it read.
function PTOverrideModal({task,onClose,onSaved}){
  const auto = (task.progress_auto===null||task.progress_auto===undefined) ? null : Number(task.progress_auto);
  const [pct,setPct]     = useState(ptIsOverridden(task)?Number(task.progress_override):(auto??(Number(task.progress)||0)));
  const [reason,setReason]= useState(task.override_reason||"");
  const [note,setNote]   = useState(task.override_note||"");
  const [busy,setBusy]   = useState(false);
  const [error,setError] = useState("");

  const noteShort = note.trim().length < PT_OVERRIDE_MIN_NOTE;
  const canSave   = !!reason && !noteShort && !busy;
  const drift     = auto===null ? 0 : Math.abs(pct-auto);

  const save = async()=>{
    setBusy(true); setError("");
    const r = await api.put("/tasks/"+task.id+"/progress-override",{progress:pct,reason,note:note.trim()});
    setBusy(false);
    if(r.success) onSaved(); else setError(r.message||"Save failed");
  };
  const reset = async()=>{
    setBusy(true); setError("");
    const r = await api.del("/tasks/"+task.id+"/progress-override");
    setBusy(false);
    if(r.success) onSaved(); else setError(r.message||"Reset failed");
  };

  const L={fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:5};
  return(<>
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:400,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",left:"50%",top:"50%",transform:"translate(-50%,-50%)",width:"min(440px,94vw)",maxHeight:"90vh",overflowY:"auto",background:T.bg,borderRadius:12,zIndex:401,boxShadow:"0 20px 60px rgba(0,0,0,0.28)",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{background:"#0D1B2A",padding:"12px 16px",borderRadius:"12px 12px 0 0",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div>
          <div style={{fontSize:13,fontWeight:700,color:"white"}}>{t("tasks.override_progress_2")}</div>
          <div style={{fontSize:10,color:"rgba(255,255,255,0.45)",fontFamily:"monospace",marginTop:1}}>{task.no} — {String(task.name||"").slice(0,32)}</div>
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div style={{padding:"14px 16px"}}>
        {/* What the children actually say */}
        <div style={{display:"flex",gap:10,marginBottom:14}}>
          <div style={{flex:1,padding:"10px 12px",borderRadius:8,background:T.surface,border:`1px solid ${T.b1}`}}>
            <div style={{fontSize:9,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("tasks.auto_children")}</div>
            <div style={{fontSize:20,fontWeight:800,color:T.t1,lineHeight:1}}>{auto===null?"—":auto+"%"}</div>
          </div>
          <div style={{flex:1,padding:"10px 12px",borderRadius:8,background:"#EEF2FF",border:"1px solid #C7D2FE"}}>
            <div style={{fontSize:9,color:"#4B45C4",textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("common.manual")}</div>
            <div style={{fontSize:20,fontWeight:800,color:"#4B45C4",lineHeight:1}}>{pct}%</div>
          </div>
        </div>

        <label style={L}>{t("tasks.manual_progress")}</label>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:4}}>
          <input type="range" min={0} max={100} step={1} value={pct} onChange={e=>setPct(Number(e.target.value))}
            style={{flex:1,accentColor:"#4B45C4"}}/>
          <input type="number" min={0} max={100} value={pct}
            onChange={e=>setPct(Math.max(0,Math.min(100,parseInt(e.target.value,10)||0)))}
            style={{width:56,padding:"6px 8px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:13,fontWeight:700,color:T.t1,background:T.surface,outline:"none",textAlign:"right",fontFamily:"inherit"}}/>
        </div>
        {drift>10&&(
          <div style={{fontSize:10.5,color:"#B45309",background:"#FEF3C7",border:"1px solid #FDE68A",borderRadius:6,padding:"6px 9px",marginBottom:12}}>{t("tasks.children_auto_keh_rahe_hain_drift", { auto, drift })}</div>
        )}
        {drift<=10&&<div style={{height:12}}/>}

        <label style={L}>{t("common.reason")} <span style={{color:"#DC2626"}}>*</span></label>
        <PickSelect value={reason} onChange={e=>setReason(e.target.value)}
          style={{width:"100%",padding:"8px 10px",borderRadius:6,border:`1.5px solid ${reason?T.b1:"#FCA5A5"}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",marginBottom:12}}>
          <option value="">{t("tasks.select_reason")}</option>
          {Object.entries(PT_OVERRIDE_REASONS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </PickSelect>

        <label style={L}>{t("common.note")} <span style={{color:"#DC2626"}}>*</span></label>
        <textarea value={note} onChange={e=>setNote(e.target.value)} rows={3}
          placeholder={t("tasks.kya_aur_kyun_e_g_footing")}
          style={{width:"100%",padding:"8px 10px",borderRadius:6,border:`1.5px solid ${noteShort?"#FCA5A5":T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical"}}/>
        <div style={{fontSize:10,color:noteShort?"#DC2626":T.t4,marginTop:4,marginBottom:12}}>
          {noteShort?`Kam se kam ${PT_OVERRIDE_MIN_NOTE} characters (${note.trim().length}/${PT_OVERRIDE_MIN_NOTE})`:t("tasks.yeh_note_audit_log_me_save")}
        </div>

        {error&&<div style={{fontSize:11,color:"#DC2626",background:"#FEF2F2",border:"1px solid #FECACA",borderRadius:6,padding:"7px 10px",marginBottom:10}}>{error}</div>}

        <div style={{display:"flex",gap:8}}>
          {ptIsOverridden(task)&&(
            <button onClick={reset} disabled={busy}
              style={{padding:"10px 12px",borderRadius:8,background:"white",color:T.t3,border:`1.5px solid ${T.b1}`,fontSize:12,fontWeight:600,cursor:busy?"default":"pointer",whiteSpace:"nowrap"}}>
             {t("tasks.reset_to_auto")}
            </button>
          )}
          <button onClick={onClose} disabled={busy}
            style={{flex:1,padding:"10px",borderRadius:8,background:"white",color:T.t3,border:`1.5px solid ${T.b1}`,fontSize:12.5,fontWeight:600,cursor:busy?"default":"pointer"}}>
           {t("common.cancel")}
          </button>
          <button onClick={save} disabled={!canSave}
            style={{flex:1,padding:"10px",borderRadius:8,background:canSave?"#4B45C4":"#C7D2FE",color:"white",border:"none",fontSize:12.5,fontWeight:700,cursor:canSave?"pointer":"default"}}>
            {busy?t("common.saving_2"):t("tasks.save_override")}
          </button>
        </div>
      </div>
    </div>
  </>);
}

// ── Predecessors editor (dependency wale project par) ────────────────
// Har jod turant server par jaati hai, form ke Save ka intezaar nahi karti:
// chakkar ("dono ek doosre ka intezaar") ka faisla server hi kar sakta hai,
// aur galat jod ko wahin rok dena behtar hai — Save ke baad batane se nahi.
function PTDepEditor({task,allTasks,phaseCodeMap,onChanged}){
  const [deps,setDeps]   = useState(null);
  const [srch,setSrch]   = useState("");
  const [busy,setBusy]   = useState(false);
  const [errMsg,setErr]  = useState("");
  const [depType,setDepType] = useState("FS");
  const [lag,setLag]     = useState(0);

  const load = async () => {
    try { const r = await api.get(`/tasks/${task.id}/deps`); setDeps(r?.success ? (r.data||[]) : []); }
    catch(_) { setDeps([]); }
  };
  useEffect(()=>{ load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ },[task.id]);

  const codeOf = (id, fallback) => phaseCodeMap?.[id]?.code || fallback || String(id);

  const add = async (predId) => {
    setBusy(true); setErr("");
    try {
      const r = await api.post(`/tasks/${task.id}/deps`, { predecessor_task_id: predId, dep_type: depType, lag_days: Number(lag)||0 });
      if (!r?.success) { setErr(r?.message || "Add failed"); }
      else { setSrch(""); await load(); window.toast?.success?.(t("tasks.dep_added")); onChanged?.(); }
    } catch(e) { setErr(e?.message || "Add failed"); }
    setBusy(false);
  };
  const remove = async (predId) => {
    setBusy(true); setErr("");
    try {
      const r = await api.del(`/tasks/${task.id}/deps/${predId}`);
      if (r && r.success === false) setErr(r.message || "Remove failed");
      else { await load(); window.toast?.success?.(t("tasks.dep_removed")); onChanged?.(); }
    } catch(e) { setErr(e?.message || "Remove failed"); }
    setBusy(false);
  };

  const chosen = new Set((deps||[]).map(d=>d.id));
  const matches = !srch ? [] : allTasks
    .filter(x => x.id !== task.id && !chosen.has(x.id))
    .filter(x => x.name.toLowerCase().includes(srch.toLowerCase()) || String(codeOf(x.id,x.no)).toLowerCase().includes(srch.toLowerCase()))
    .slice(0, 8);

  return (
    <div style={{marginBottom:10,padding:"9px 11px",background:T.surfaceB,border:`1px solid ${T.b1}`,borderLeft:`3px solid ${T.ind}`,borderRadius:7}}>
      <label style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:6}}>
        {t("tasks.dep_predecessors")}{deps&&deps.length>0&&<span style={{marginLeft:6,background:T.ind,color:"white",fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10}}>{deps.length}</span>}
      </label>

      {errMsg && <div style={{background:T.redL,border:`1px solid ${T.redM}`,color:"#991B1B",fontSize:11,padding:"6px 9px",borderRadius:5,marginBottom:6,lineHeight:1.4}}>{errMsg}</div>}

      {/* maujooda jodein */}
      {deps === null ? <div style={{fontSize:11,color:T.t4}}>…</div>
        : deps.length === 0 ? <div style={{fontSize:11,color:T.t4,marginBottom:7}}>{t("tasks.dep_none_yet")}</div>
        : <div style={{display:"flex",flexDirection:"column",gap:3,marginBottom:7}}>
            {deps.map(d=>(
              <div key={d.id} style={{display:"flex",alignItems:"center",gap:7,background:"white",border:`1px solid ${T.b1}`,borderRadius:5,padding:"4px 7px"}}>
                <span style={{fontSize:10,fontFamily:"monospace",fontWeight:700,color:T.ind,flexShrink:0}}>{codeOf(d.id,d.task_no)}</span>
                <span style={{fontSize:11.5,color:T.t2,flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{d.name}</span>
                <span style={{fontSize:10,color:d.dep_type==="SS"?T.ind:T.t3,whiteSpace:"nowrap",flexShrink:0}}>
                  {d.dep_type==="SS"?t("tasks.dep_ss_short"):t("tasks.dep_fs_short")}{d.lag_days>0?` +${d.lag_days}d`:""}
                </span>
                <button onClick={()=>remove(d.id)} disabled={busy} title={t("common.delete")}
                  style={{background:"none",border:"none",cursor:busy?"wait":"pointer",padding:0,display:"flex",flexShrink:0,color:T.t4}}>
                  <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>
            ))}
          </div>}

      {/* nayi jod — type + gap pehle chuno, phir kaam dhoondho */}
      <div style={{display:"flex",gap:6,marginBottom:5}}>
        <PickSelect value={depType} onChange={e=>setDepType(e.target.value)}
          style={{height:28,borderRadius:5,border:`1.5px solid ${T.b2}`,fontSize:11.5,color:T.t2,background:"white",outline:"none",fontFamily:"inherit",flex:1,padding:"0 6px"}}>
          <option value="FS">{t("tasks.dep_type_fs")}</option>
          <option value="SS">{t("tasks.dep_type_ss")}</option>
        </PickSelect>
        <div style={{display:"flex",alignItems:"center",gap:4}}>
          <span style={{fontSize:10.5,color:T.t4}}>{t("tasks.dep_lag")}</span>
          <input type="number" min={0} value={lag} onChange={e=>setLag(Math.max(0,parseInt(e.target.value,10)||0))}
            style={{width:52,height:28,borderRadius:5,border:`1.5px solid ${T.b2}`,fontSize:11.5,color:T.t2,textAlign:"center",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
          <span style={{fontSize:10.5,color:T.t4}}>d</span>
        </div>
      </div>
      <input value={srch} onChange={e=>{setSrch(e.target.value);setErr("");}} placeholder={t("tasks.dep_add_placeholder")} disabled={busy}
        style={{width:"100%",height:29,padding:"0 9px",borderRadius:5,border:`1.5px solid ${T.b2}`,fontSize:11.5,color:T.t1,background:"white",outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
        onFocus={e=>e.target.style.borderColor=T.ind} onBlur={e=>e.target.style.borderColor=T.b2}/>
      {matches.length>0 && (
        <div style={{marginTop:4,border:`1px solid ${T.b1}`,borderRadius:5,background:"white",maxHeight:150,overflowY:"auto"}}>
          {matches.map(m=>(
            <button key={m.id} onClick={()=>add(m.id)} disabled={busy}
              style={{width:"100%",display:"flex",alignItems:"center",gap:7,padding:"5px 8px",background:"none",border:"none",borderBottom:`1px solid ${T.sltL}`,cursor:busy?"wait":"pointer",textAlign:"left",fontFamily:"inherit"}}
              onMouseEnter={e=>e.currentTarget.style.background=T.indL} onMouseLeave={e=>e.currentTarget.style.background="none"}>
              <span style={{fontSize:10,fontFamily:"monospace",color:T.t4,flexShrink:0}}>{codeOf(m.id,m.no)}</span>
              <span style={{fontSize:11.5,color:T.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.name}</span>
            </button>
          ))}
        </div>
      )}
      <div style={{fontSize:10,color:T.t4,marginTop:6,lineHeight:1.45}}>{t("tasks.dep_mode_hint")}</div>
    </div>
  );
}

// Team ki list dropdown ke liye: value = user ki ID (DB me yahi jaati hai),
// dikhta hai naam + pad — 28 logon me "Aamir Khan" do bhi ho sakte hain.
// Pehli row "kisi ko nahi" — isi se assignment hataayi jaati hai.
const teamOpts=(team)=>[{id:"",name:t("tasks.kisi_ko_nahi")},
  ...((team||[]).map(m=>({id:m.id,
    name:m.name+(m.designation||m.role?" · "+String(m.designation||m.role).replace(/_/g," "):"")})))];

function PTEditTask({task,allTasks,projectId,team,depsMode,phaseCodeMap,onDepsChanged,onClose,onSave}){
  // End = kaam ka AAKHRI din, har project me (6 se 7 tarikh = 2 din). Pehle
  // dependency wale project me yahan exclusive ganit tha (end = start + din) aur
  // baaki me inclusive — ek hi task web par 1d, app par 2d dikhta (TSK-17).
  const DSPAN = 1;
  const [form,setForm]=useState({name:task.name,category:task.category,tag:task.tag||"",assignedTo:task.assigned_to??"",status:task.status,progress:task.progress,unit:task.unit||"",scopeQty:task.scope_qty??"",baseStart:task.baseStart||"",baseEnd:task.baseEnd||"",actualStart:task.actualStart||"",actualEnd:task.actualEnd||"",duration:(task.baseStart&&task.baseEnd)?Math.round((new Date(task.baseEnd)-new Date(task.baseStart))/86400000)+DSPAN:(task.duration||0),delayReason:task.delay_reason||"",delayNote:task.delay_note||"",dependencies:[...(task.dependencies||[])],dhyanRakhen:task.dhyanRakhen||"",pmode:task.progress_mode==="qty"||task.progress_mode==="percent"?task.progress_mode:""});
  // Tender links. A task made by hand ("Pipe line laying") carries no BOQ item,
  // so its daily quantity has nowhere to go. Linking it once here is what puts
  // that work into the measurement book and on the map — after which the
  // supervisor still only types a number.
  const [boqOpts,setBoqOpts]=useState([]);
  const [lineOpts,setLineOpts]=useState([]);
  const [boqItemId,setBoqItemId]=useState(task.boq_item_id||"");
  const [alignId,setAlignId]=useState(task.alignment_id||"");
  useEffect(()=>{
    if(!projectId) return;
    let dead=false;
    api.get("/tenders/by-project/"+projectId+"/boq")
      .then(r=>{ if(!dead && r?.success) setBoqOpts(r.data?.items||[]); }).catch(()=>{});
    api.get("/tenders/by-project/"+projectId+"/alignments")
      .then(r=>{ if(!dead && r?.success) setLineOpts(r.data?.alignments||[]); }).catch(()=>{});
    return ()=>{dead=true;};
  },[projectId]);

  const [showDhyan,setShowDhyan]=useState(!!task.dhyanRakhen);
  const [depSrch,setDepSrch]=useState("");
  const upd=(k)=>(e)=>setForm(p=>({...p,[k]:e.target.type==="range"?Number(e.target.value):e.target.value}));
  // Duration ↔ dates bidirectional sync (DSPAN: 0 = exclusive, 1 = inclusive)
  const _addD=(d,n)=>{if(!d)return"";const dt=new Date(d);dt.setDate(dt.getDate()+n);return dt.toISOString().slice(0,10);};
  const _span=(s,e)=>{if(!s||!e)return 0;return Math.round((new Date(e)-new Date(s))/86400000)+DSPAN;};
  const setStart=(v)=>setForm(p=>(p.duration>0&&v)?{...p,baseStart:v,baseEnd:_addD(v,p.duration-DSPAN)}:{...p,baseStart:v,duration:_span(v,p.baseEnd)});
  const setEnd=(v)=>setForm(p=>({...p,baseEnd:v,duration:_span(p.baseStart,v)}));
  const setDur=(v)=>{const n=Math.max(0,parseInt(v,10)||0);setForm(p=>({...p,duration:n,baseEnd:(p.baseStart&&n>0)?_addD(p.baseStart,n-DSPAN):p.baseEnd}));};
  const toggleDep=(id)=>setForm(p=>({...p,dependencies:p.dependencies.includes(id)?p.dependencies.filter(x=>x!==id):[...p.dependencies,id]}));
  const filteredForDep=allTasks.filter(t=>t.id!==task.id&&(!depSrch||t.name.toLowerCase().includes(depSrch.toLowerCase())||t.no.includes(depSrch)));
  // A row with children is a summary row: its progress/status are derived, so
  // this form must neither edit nor submit them.
  const isSummary=(task.children?.length>0)||allTasks.some(t=>Number(t.parent_id)===Number(task.id));
  // Qty wala leaf: % roz ki qty se banta hai — yahan sirf dikhta hai, jaata
  // nahi. Status (Hold) jaata hai; server jo badla wahi maanta hai (TSK-15).
  const isQty=!isSummary&&ptIsQtyTask(task);
  // Progress ka tareeka (Auto / Qty / %) — sirf jab tak task par kaam darj
  // nahi. Server bhi rokta hai (koi roz ki entry ho to bhi, jo yahan nahi
  // dikhti) — tab save par uska saaf message aata hai (9 Oct 2026).
  const pmLocked=Number(task.progress)>0||Number(task.done_qty)>0;
  const TEAM_PT=teamOpts(team);
  return(<>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:350,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(480px,95vw)",background:T.bg,zIndex:351,boxShadow:"-6px 0 32px rgba(0,0,0,0.2)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .2s ease"}}>
      <div style={{background:"#0D1B2A",padding:"12px 16px",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div><div style={{fontSize:13,fontWeight:700,color:"white"}}>{t("tasks.edit_task")}</div><div style={{fontSize:10,color:"rgba(255,255,255,0.4)",fontFamily:"monospace",marginTop:1}}>{task.no} — {task.name.slice(0,30)}</div></div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg></button>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"13px 16px"}}>
        {/* Name */}
        <div style={{marginBottom:10}}><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.task_name")}</label>
          <input value={form.name} onChange={upd("name")} style={{width:"100%",padding:"8px 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:13,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/></div>
        {/* Category + Tag */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:10}}>
          {[{l:t("common.category"),k:"category",type:"select",opts:["Civil","Electrical","Plumbing","Finishing","Custom"]},{l:t("tasks.tag"),k:"tag",type:"input",ph:"e.g. critical"}].map(f=>(
            <div key={f.k}><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{f.l}</label>
              {f.type==="select"
                ?<SearchSelect value={form[f.k]} options={f.opts} onChange={v=>setForm(p=>({...p,[f.k]:v}))} placeholder={`Select ${f.l.toLowerCase()}...`}/>
                :<input value={form[f.k]} onChange={upd(f.k)} placeholder={f.ph} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>}
            </div>
          ))}
        </div>
        {/* Assignee + Status */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:10}}>
          {[{l:t("common.assigned_to"),k:"assignedTo",opts:TEAM_PT},{l:t("common.status"),k:"status",opts:["Not Started","Ongoing","Hold","Completed"]}].map(f=>(
            <div key={f.k}><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{f.l}</label>
              <SearchSelect value={form[f.k]} options={f.opts} onChange={v=>setForm(p=>({...p,[f.k]:v}))} placeholder={`Select ${f.l.toLowerCase()}...`}/>
            </div>
          ))}
        </div>
        {/* Progress — derived on a summary row, so it is shown but not editable here */}
        <div style={{marginBottom:10}}><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:5}}>{t("tasks.progress_progress", { progress: form.progress })}</label>
          {isSummary?(
            <div style={{padding:"9px 11px",borderRadius:6,background:T.surface,border:`1px solid ${T.b1}`}}>
              <div style={{height:4,background:T.b1,borderRadius:2,overflow:"hidden",marginBottom:6}}><div style={{height:"100%",width:`${form.progress}%`,background:Number(form.progress)===100?T.grn:T.blu,borderRadius:2}}/></div>
              <div style={{fontSize:10.5,color:T.t4}}>
                {ptIsOverridden(task)
                  ? `Manually pinned at ${task.progress_override}%${task.progress_auto!=null?` (children ${task.progress_auto}%)`:""}. Right-click the row → Reset to Auto.`
                  : ptWeightTitle(task)+" "+t("tasks.weight_drawer_hint")}
              </div>
            </div>
          ):isQty?(
            <div style={{padding:"9px 11px",borderRadius:6,background:T.surface,border:`1px solid ${T.b1}`}}>
              <div style={{height:4,background:T.b1,borderRadius:2,overflow:"hidden",marginBottom:6}}><div style={{height:"100%",width:`${form.progress}%`,background:Number(form.progress)===100?T.grn:T.blu,borderRadius:2}}/></div>
              <div style={{fontSize:10.5,color:T.t4}}>{t("tasks.edit_pct_qty_se_banta")}</div>
            </div>
          ):(<>
            <div style={{display:"flex",gap:9,alignItems:"center"}}>
              <input type="range" min={0} max={100} step={5} value={form.progress} onChange={upd("progress")} style={{flex:1,accentColor:T.blu}}/>
              <span style={{fontSize:13,fontWeight:700,color:T.blu,minWidth:32,textAlign:"right"}}>{form.progress}%</span>
            </div>
            <div style={{height:4,background:T.b1,borderRadius:2,overflow:"hidden",marginTop:4}}><div style={{height:"100%",width:`${form.progress}%`,background:Number(form.progress)===100?T.grn:T.blu,borderRadius:2,transition:"width .3s"}}/></div>
          </>)}
        </div>
        {/* Scope qty — "task edit ka aakhiri faisla user ka". Scope likh do to
            completion qty me hoga (% khud niklega); hata do to wapas % par. */}
        {!isSummary&&(
          <div style={{display:"grid",gridTemplateColumns:"1fr 110px",gap:9,marginBottom:10}}>
            <div><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.scope_qty_khali_mode")}</label>
              <input type="number" min="0" step="any" value={form.scopeQty} onChange={upd("scopeQty")} placeholder={t("tasks.jaise_963")}
                style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
            <div><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("common.unit")}</label>
              <input value={form.unit} onChange={upd("unit")} placeholder="RMT"
                style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
          </div>
        )}
        {/* Progress ka tareeka — Auto (company ki setting) / Qty / %. Planning
            me chuna ho to wahi aata hai; kaam darj hone ke baad band. */}
        {!isSummary&&(
          <div style={{marginBottom:10}}>
            <label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.pm_tareeka")}</label>
            <PickSelect value={form.pmode} disabled={pmLocked} onChange={upd("pmode")}
              style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:pmLocked?T.t4:T.t1,background:pmLocked?T.surfaceB:T.surface,outline:"none",fontFamily:"inherit",cursor:pmLocked?"not-allowed":"pointer"}}>
              <option value="">{t("tasks.pm_auto")}</option>
              <option value="qty">{t("tasks.pm_qty")}</option>
              <option value="percent">{t("tasks.pm_pct")}</option>
            </PickSelect>
            <div style={{fontSize:10.5,color:T.t4,marginTop:4,lineHeight:1.5}}>{pmLocked?t("tasks.pm_locked"):t("tasks.pm_hint")}</div>
          </div>
        )}
        {/* Tender links — only for a site that belongs to a tender */}
        {!!boqOpts.length && (
          <div style={{marginBottom:12, padding:"11px 12px", borderRadius:8, background:T.indL, border:`1px solid ${T.ind}22`}}>
            <div style={{fontSize:9.5,fontWeight:700,color:T.ind,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>{t("tasks.tender_se_jodo_bill_aur_map")}</div>
            <div style={{marginBottom:8}}>
              <label style={{fontSize:10.5,color:T.t3,display:"block",marginBottom:3}}>{t("tasks.boq_item")}</label>
              <PickSelect value={boqItemId} onChange={e=>setBoqItemId(e.target.value)}
                style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:boqItemId?T.t1:T.t4,background:T.surface,outline:"none",fontFamily:"inherit"}}>
                <option value="">{t("tasks.nahi_juda")}</option>
                {boqOpts.map(b=>(<option key={b.id} value={b.id}>{b.item_no} · {String(b.description||"").slice(0,50)} ({b.unit})</option>))}
              </PickSelect>
            </div>
            {!!lineOpts.length && (
              <div>
                <label style={{fontSize:10.5,color:T.t3,display:"block",marginBottom:3}}>{t("tasks.pipeline_line_optional")}</label>
                <PickSelect value={alignId} onChange={e=>setAlignId(e.target.value)}
                  style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:alignId?T.t1:T.t4,background:T.surface,outline:"none",fontFamily:"inherit"}}>
                  <option value="">{t("tasks.koi_nahi_2")}</option>
                  {lineOpts.map(a=>(<option key={a.id} value={a.id}>{a.name}</option>))}
                </PickSelect>
              </div>
            )}
            <div style={{fontSize:10.5,color:T.t4,marginTop:7,lineHeight:1.5}}>
             {t("tasks.judne_ke_baad_is_task_par")}
            </div>
          </div>
        )}

        {/* Dates + Duration (bidirectional) */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 0.8fr",gap:9,marginBottom:5}}>
          <div><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.baseline_start")}</label>
            <input type="date" value={form.baseStart} onChange={e=>setStart(e.target.value)} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
          <div><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.baseline_end")}</label>
            <input type="date" value={form.baseEnd} onChange={e=>setEnd(e.target.value)} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
          <div><label style={{fontSize:9.5,fontWeight:600,color:T.blu,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.duration_din")}</label>
            <input type="number" min={0} value={form.duration||""} onChange={e=>setDur(e.target.value)} placeholder="0" style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.bluM}`,fontSize:12.5,fontWeight:700,color:T.blu,background:T.bluL,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
        </div>
        <div style={{fontSize:10,color:T.t4,marginBottom:10}}>{t("tasks.duration_daalo_end_apne_aap_ya")}</div>
        {/* Actual dates (P3) — auto-captured from progress, editable here */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:4}}>
          {[["Actual Start","actualStart"],["Actual End","actualEnd"]].map(([l,k])=>(
            <div key={k}><label style={{fontSize:9.5,fontWeight:600,color:"#0E7490",textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{l}</label>
              <input type="date" value={form[k]} onChange={upd(k)} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid #A5F3FC`,fontSize:12.5,color:T.t1,background:"#F0FDFF",outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
          ))}
        </div>
        <div style={{fontSize:10,color:T.t4,marginBottom:10}}>{t("tasks.actual_dates_progress_update_karne_pe")}</div>
        {/* P4: Delay reason + note */}
        <div style={{marginBottom:10,padding:"9px 11px",background:form.delayReason?"#FFF7ED":T.surfaceB,border:`1px solid ${form.delayReason?"#FED7AA":T.b1}`,borderRadius:7}}>
          <label style={{fontSize:9.5,fontWeight:600,color:form.delayReason?"#9A3412":T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:5}}>{t("tasks.delay_ka_kaaron_agar_late")}</label>
          <PickSelect value={form.delayReason} onChange={upd("delayReason")} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${form.delayReason?"#FDBA74":T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",fontFamily:"inherit",marginBottom:form.delayReason?7:0}}>
            <option value="">{t("tasks.koi_nahi_2")}</option>
            {PT_DELAY_REASONS.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
          </PickSelect>
          {form.delayReason&&<input value={form.delayNote} onChange={upd("delayNote")} placeholder={t("tasks.detail_note_optional_e_g_cement")} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:"1.5px solid #FDBA74",fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>}
        </div>
        {/* Predecessors — dependency wale project par (template se laga schedule).
            Yahan har jod apne type (baad / saath) aur gap ke saath rehti hai,
            aur turant save hoti hai — form ke Save ka intezaar nahi karti,
            kyunki chakkar ka check server par hi ho sakta hai. */}
        {depsMode && <PTDepEditor task={task} allTasks={allTasks} phaseCodeMap={phaseCodeMap} onChanged={onDepsChanged}/>}

        {/* Dependencies with search — purane (bina dependency wale) projects ke liye */}
        {!depsMode && <div style={{marginBottom:10}}>
          <label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:5}}>
            {t("tasks.dependencies")} {form.dependencies.length>0&&<span style={{marginLeft:5,background:T.blu,color:"white",fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10}}>{form.dependencies.length}</span>}
          </label>
          {/* Search box */}
          <div style={{position:"relative",marginBottom:5}}>
            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.t4} strokeWidth={1.8} style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><path d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/></svg>
            <input value={depSrch} onChange={e=>setDepSrch(e.target.value)} placeholder={t("tasks.search_task_to_link_as_dependency")}
              style={{width:"100%",height:30,padding:"0 8px 0 25px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
              onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
            {depSrch&&<button onClick={()=>setDepSrch("")} style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:T.t4,display:"flex"}}><svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg></button>}
          </div>
          <div style={{background:T.surfaceB,borderRadius:6,border:`1px solid ${T.b1}`,padding:"7px 9px",maxHeight:130,overflowY:"auto"}}>
            {filteredForDep.length===0?<div style={{fontSize:11,color:T.t4,textAlign:"center",padding:"6px 0"}}>{t("tasks.no_tasks_match_depsrch", { depSrch })}</div>
            :filteredForDep.map(t=>{
              const sel=form.dependencies.includes(t.id);
              return(<button key={t.id} onClick={()=>toggleDep(t.id)}
                style={{display:"inline-flex",alignItems:"center",gap:4,margin:"2px 2px",padding:"3px 8px",borderRadius:5,background:sel?T.blu:T.surface,color:sel?"white":T.t3,border:`1px solid ${sel?T.blu:T.b1}`,fontSize:11,fontWeight:sel?600:400,cursor:"pointer",transition:"all .1s"}}>
                {sel&&<svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2.5}><path d="M20 6L9 17l-5-5"/></svg>}
                <span style={{opacity:.6,fontSize:9,fontFamily:"monospace"}}>{t.no}</span>{t.name.slice(0,20)}{t.name.length>20?"…":""}
              </button>);
            })}
          </div>
          {form.dependencies.length>0&&<div style={{marginTop:5,display:"flex",flexWrap:"wrap",gap:4}}>
            {form.dependencies.map(depId=>{const dt=allTasks.find(t=>t.id===depId);if(!dt)return null;
              return(<div key={depId} style={{display:"flex",alignItems:"center",gap:4,background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:5,padding:"2px 7px"}}>
                <span style={{fontSize:11,color:T.blu,fontWeight:600}}>{dt.no}</span>
                <button onClick={()=>toggleDep(depId)} style={{background:"none",border:"none",cursor:"pointer",color:T.t4,display:"flex",padding:0}}>
                  <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke={T.blu} strokeWidth={2.5}><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>);
            })}
          </div>}
        </div>}
        {/* DHYAN RAKHEN */}
        <div style={{padding:"9px 11px",background:showDhyan?"#FEF3C7":T.surfaceB,border:`1px solid ${showDhyan?"#FDE68A":T.b1}`,borderRadius:7}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:showDhyan?8:0}}>
            <span style={{fontSize:12,fontWeight:600,color:showDhyan?"#92400E":T.t2}}>{t("tasks.dhyan_rakhen_alert")}</span>
            <button onClick={()=>{setShowDhyan(s=>!s);if(showDhyan)setForm(p=>({...p,dhyanRakhen:""}));}}
              style={{width:34,height:18,borderRadius:18,background:showDhyan?"#F59E0B":T.b2,border:"none",cursor:"pointer",position:"relative",transition:"background .2s"}}>
              <div style={{width:13,height:13,borderRadius:"50%",background:"white",position:"absolute",top:2.5,left:showDhyan?17:3,transition:"left .2s"}}/>
            </button>
          </div>
          {showDhyan&&<textarea value={form.dhyanRakhen} onChange={upd("dhyanRakhen")} placeholder={t("tasks.important_alert_shown_as_popup_when")} rows={3}
            style={{width:"100%",padding:"7px 9px",borderRadius:5,border:"1.5px solid #FDE68A",fontSize:12.5,color:"#92400E",background:"white",outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical"}}/>}
        </div>
      </div>
      <div style={{padding:"11px 16px",borderTop:`1px solid ${T.b1}`,background:T.surface,display:"flex",gap:7,flexShrink:0}}>
        <button onClick={onClose} style={{flex:1,padding:"9px",borderRadius:6,background:T.surfaceB,border:`1px solid ${T.b1}`,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
        <button onClick={()=>onSave(task.id,{...form,dhyanRakhen:showDhyan?form.dhyanRakhen:null,
            boqItemId, alignId,
            ...(isSummary?{progress:undefined,status:undefined}:isQty?{progress:undefined}:{progress:Number(form.progress)})})}
          style={{flex:2,padding:"9px",borderRadius:6,background:T.blu,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:"pointer"}}>{t("common.save_changes")}</button>
      </div>
    </div>
  </>);
}

// ── PT Add Task ───────────────────────────────────────────────────
function PTAddTask({parent,allTasks,team,onClose,onSave}){
  // ── Sub-task par qty ────────────────────────────────────────
  // Stretch ki qty hi shuruaati sujhav hai: "sec 30 me 780 m" hai to uske
  // har stage (excavation, laying…) me bhi 780 m — user ghata-badha sakta
  // hai. Agar parent par qty nahi bachi (pehle hi neeche khisak chuki hai)
  // to kisi bhai-behen stage se utha lete hain.
  const _sibQty=((parent&&parent.children)||[]).find(c=>Number(c.scope_qty)>0);
  const _pHas=Number(parent&&parent.scope_qty)>0;
  const _pQty=_pHas?Number(parent.scope_qty):(_sibQty?Number(_sibQty.scope_qty):0);
  const _pUnit=_pHas?(parent.unit||""):((_sibQty&&_sibQty.unit)||(parent&&parent.unit)||"");
  // Parent par qty darj ho chuki ho to scope neeche nahi khisak sakta —
  // purani entries bina scope wale task se lagi reh jaatin. Backend bhi
  // rokta hai; yahan field hi band rakhte hain taaki pata rahe kyun.
  const _pLocked=_pHas&&Number(parent&&parent.done_qty)>0;
  const _pMoves=_pHas&&!_pLocked;
  const [form,setForm]=useState({name:"",category:"Civil",tag:"",assignee:"",baseStart:"",baseEnd:"",duration:0,dependencies:[],dhyanRakhen:"",scopeQty:_pQty?String(_pQty):"",unit:_pUnit||""});
  const [showDhyan,setShowDhyan]=useState(false);
  const [depSrch,setDepSrch]=useState("");
  const upd=(k)=>(e)=>setForm(p=>({...p,[k]:e.target.value}));
  // Duration ↔ dates bidirectional sync (duration = inclusive days)
  const _addD=(d,n)=>{if(!d)return"";const dt=new Date(d);dt.setDate(dt.getDate()+n);return dt.toISOString().slice(0,10);};
  const _span=(s,e)=>{if(!s||!e)return 0;return Math.round((new Date(e)-new Date(s))/86400000)+1;};
  const setStart=(v)=>setForm(p=>(p.duration>0&&v)?{...p,baseStart:v,baseEnd:_addD(v,p.duration-1)}:{...p,baseStart:v,duration:_span(v,p.baseEnd)});
  const setEnd=(v)=>setForm(p=>({...p,baseEnd:v,duration:_span(p.baseStart,v)}));
  const setDur=(v)=>{const n=Math.max(0,parseInt(v,10)||0);setForm(p=>({...p,duration:n,baseEnd:(p.baseStart&&n>0)?_addD(p.baseStart,n-1):p.baseEnd}));};
  const toggleDep=(id)=>setForm(p=>({...p,dependencies:p.dependencies.includes(id)?p.dependencies.filter(x=>x!==id):[...p.dependencies,id]}));
  const filteredForDep=allTasks.filter(t=>!depSrch||t.name.toLowerCase().includes(depSrch.toLowerCase())||t.no.includes(depSrch));
  const TEAM_PT=teamOpts(team);
  const dur=form.duration||0;
  // P2d: suggested start = max(dependency end dates) + 1 day (Finish-to-Start)
  const autoStart=(()=>{
    if(!form.dependencies.length) return null;
    let mx=null;
    form.dependencies.forEach(id=>{
      const d=allTasks.find(t=>t.id===id);
      const end=d&&(d.baseEnd||d.base_end);
      if(end&&(!mx||new Date(end)>new Date(mx))) mx=end;
    });
    if(!mx) return null;
    const dt=new Date(mx); dt.setDate(dt.getDate()+1);
    return dt.toISOString().slice(0,10);
  })();
  // Gently auto-fill the start when a dependency is picked and start is still empty.
  // User can always edit; backend also fills this on save as a safety net.
  useEffect(()=>{ if(autoStart && !form.baseStart) setForm(p=>({...p,baseStart:autoStart,baseEnd:p.duration>0?_addD(autoStart,p.duration-1):p.baseEnd})); },[autoStart]);
  return(<>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:400,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:12,width:"min(480px,95vw)",maxHeight:"90vh",boxShadow:"0 24px 64px rgba(0,0,0,0.25)",zIndex:401,overflow:"hidden",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{background:"#0D1B2A",padding:"12px 16px",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div><div style={{fontSize:13,fontWeight:700,color:"white"}}>{parent?`Add subtask under "${parent.name.slice(0,25)}"`: t("tasks.add_new_task")}</div>{parent&&<div style={{fontSize:10,color:"rgba(255,255,255,0.4)",marginTop:1}}>{t("tasks.level_parent_task", { parent: parent.level+1 })}</div>}</div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg></button>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"13px 16px"}}>
        <div style={{marginBottom:10}}><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.task_name_2")}</label>
          <input value={form.name} onChange={upd("name")} placeholder={t("tasks.e_g_rcc_foundation_casting")} style={{width:"100%",padding:"8px 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:13,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/></div>
        {/* ── Qty (kitna kaam) — isi se aage task update me qty bhari jayegi ── */}
        <div style={{marginBottom:10,padding:"9px 11px",background:_pLocked?"#FEF2F2":T.bluL,border:`1px solid ${_pLocked?"#FECACA":T.bluM}`,borderRadius:7}}>
          <div style={{display:"grid",gridTemplateColumns:"1.5fr 1fr",gap:9}}>
            <div><label style={{fontSize:9.5,fontWeight:600,color:_pLocked?"#B91C1C":T.blu,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.qty_kitna_kaam")}</label>
              <input type="number" min={0} step="any" value={form.scopeQty} disabled={_pLocked} onChange={upd("scopeQty")} placeholder={_pQty?String(_pQty):"e.g. 780"}
                style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${_pLocked?"#FECACA":T.bluM}`,fontSize:13,fontWeight:700,color:_pLocked?T.t4:T.blu,background:_pLocked?T.surfaceB:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
            <div><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("common.unit")}</label>
              <input list="pt-unit-list" value={form.unit} disabled={_pLocked} onChange={upd("unit")} placeholder="RMT"
                style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:_pLocked?T.surfaceB:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              <datalist id="pt-unit-list">{["RMT","CUM","SQM","NOS","MT","KG","LTR","QTL"].map(u=><option key={u} value={u}/>)}</datalist></div>
          </div>
          {_pLocked
            ? <div style={{fontSize:10.5,color:"#B91C1C",marginTop:6,lineHeight:1.45}}>{t("tasks.upar_wale_task_par_pehle_se")} <b>{parent.done_qty} {parent.unit||""}</b> {t("tasks.darj_ho_chuki_hai_ab_qty")}</div>
            : _pMoves&&Number(form.scopeQty)>0
              ? <div style={{fontSize:10.5,color:"#92400E",marginTop:6,lineHeight:1.45,background:"#FEF3C7",border:"1px solid #FDE68A",borderRadius:5,padding:"5px 8px"}}>{t("tasks.upar_wale_task_ki_qty")}<b>{_pQty} {_pUnit}</b>{t("tasks.yahan_aa_jayegi_wo_ab_apne")} <b>jod</b> {t("tasks.ban_jayega_qty_hamesha_sabse_neeche")}</div>
              : <div style={{fontSize:10.5,color:T.t4,marginTop:6,lineHeight:1.45}}>{t("tasks.qty_bhar_doge_to_task_update")}</div>}
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginBottom:10}}>
          {[{l:t("common.category"),k:"category",type:"select",opts:["Civil","Electrical","Plumbing","Finishing","Custom"]},{l:t("tasks.tag"),k:"tag",type:"input",ph:"e.g. critical"},{l:t("common.assigned_to"),k:"assignee",type:"team",opts:TEAM_PT}].map(f=>(
            <div key={f.k}><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{f.l}</label>
              {/* Team ki list lambi hoti hai (28 log) — isliye khoj wala box */}
              {f.type==="team"?<SearchSelect value={form[f.k]} options={f.opts} onChange={v=>setForm(p=>({...p,[f.k]:v}))} placeholder={t("tasks.kisi_ko_nahi")}/>
              :f.type==="select"?<PickSelect value={form[f.k]} onChange={upd(f.k)} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",fontFamily:"inherit"}}>{f.opts.map(o=><option key={o}>{o}</option>)}</PickSelect>
              :<input value={form[f.k]} onChange={upd(f.k)} placeholder={f.ph} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>}
            </div>
          ))}
          <div><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.baseline_start")}</label>
            <input type="date" value={form.baseStart} onChange={e=>setStart(e.target.value)} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
          <div><label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.baseline_end")}</label>
            <input type="date" value={form.baseEnd} onChange={e=>setEnd(e.target.value)} style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
          <div><label style={{fontSize:9.5,fontWeight:600,color:T.blu,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{t("tasks.duration_din")}</label>
            <input type="number" min={0} value={form.duration||""} onChange={e=>setDur(e.target.value)} placeholder="0" style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.bluM}`,fontSize:12.5,fontWeight:700,color:T.blu,background:T.bluL,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/></div>
        </div>
        {autoStart&&<div style={{fontSize:11,color:"#0E7490",fontWeight:600,marginBottom:10,padding:"4px 10px",background:"#ECFEFF",border:"1px solid #A5F3FC",borderRadius:5,display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#0E7490" strokeWidth={2}><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg><Rich k="tasks.dependency_se_auto_start_autostart" params={{ autoStart }} />{form.baseStart!==autoStart&&<button onClick={()=>setForm(p=>({...p,baseStart:autoStart}))} style={{background:"#0E7490",color:"white",border:"none",borderRadius:4,fontSize:10,fontWeight:700,padding:"2px 7px",cursor:"pointer"}}>{t("tasks.use")}</button>}
          <span style={{color:T.t4,fontWeight:400,fontSize:10}}>{t("tasks.edit_kar_sakte_ho")}</span>
        </div>}
        {dur>0&&<div style={{fontSize:11,color:T.blu,fontWeight:600,marginBottom:10,padding:"3px 9px",background:T.bluL,borderRadius:5,display:"inline-block"}}>{t("tasks.duration_dur_days", { dur })}</div>}
        {/* Dependencies with search */}
        <div style={{marginBottom:10}}>
          <label style={{fontSize:9.5,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:5}}>{t("tasks.dependencies")} {form.dependencies.length>0&&<span style={{marginLeft:5,background:T.blu,color:"white",fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10}}>{form.dependencies.length}</span>}</label>
          <div style={{position:"relative",marginBottom:5}}>
            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.t4} strokeWidth={1.8} style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><path d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/></svg>
            <input value={depSrch} onChange={e=>setDepSrch(e.target.value)} placeholder={t("tasks.search_task_to_link")}
              style={{width:"100%",height:28,padding:"0 8px 0 24px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
              onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
          </div>
          <div style={{background:T.surfaceB,borderRadius:6,border:`1px solid ${T.b1}`,padding:"6px 8px",maxHeight:110,overflowY:"auto"}}>
            {filteredForDep.map(t=>{const sel=form.dependencies.includes(t.id);return(
              <button key={t.id} onClick={()=>toggleDep(t.id)}
                style={{display:"inline-flex",alignItems:"center",gap:4,margin:"2px",padding:"3px 8px",borderRadius:5,background:sel?T.blu:T.surface,color:sel?"white":T.t3,border:`1px solid ${sel?T.blu:T.b1}`,fontSize:11,fontWeight:sel?600:400,cursor:"pointer"}}>
                {sel&&<svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2.5}><path d="M20 6L9 17l-5-5"/></svg>}
                <span style={{opacity:.6,fontSize:9,fontFamily:"monospace"}}>{t.no}</span>{t.name.slice(0,20)}{t.name.length>20?"…":""}
              </button>
            );})}
          </div>
        </div>
        {/* DHYAN RAKHEN */}
        <div style={{padding:"9px 11px",background:showDhyan?"#FEF3C7":T.surfaceB,border:`1px solid ${showDhyan?"#FDE68A":T.b1}`,borderRadius:7}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <span style={{fontSize:12,fontWeight:600,color:showDhyan?"#92400E":T.t2}}>{t("tasks.add_dhyan_rakhen_alert")}</span>
            <button onClick={()=>setShowDhyan(s=>!s)} style={{width:34,height:18,borderRadius:18,background:showDhyan?"#F59E0B":T.b2,border:"none",cursor:"pointer",position:"relative",transition:"background .2s"}}>
              <div style={{width:13,height:13,borderRadius:"50%",background:"white",position:"absolute",top:2.5,left:showDhyan?17:3,transition:"left .2s"}}/>
            </button>
          </div>
          {showDhyan&&<textarea value={form.dhyanRakhen} onChange={upd("dhyanRakhen")} placeholder={t("tasks.important_instruction_for_this_task")} rows={3}
            style={{width:"100%",marginTop:7,padding:"7px 9px",borderRadius:5,border:"1.5px solid #FDE68A",fontSize:12.5,color:"#92400E",background:"white",outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical"}}/>}
        </div>
      </div>
      <div style={{padding:"11px 16px",borderTop:`1px solid ${T.b1}`,background:T.surface,display:"flex",gap:7,flexShrink:0}}>
        <button onClick={onClose} style={{flex:1,padding:"9px",borderRadius:6,background:T.surfaceB,border:`1px solid ${T.b1}`,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
        <button onClick={()=>{if(form.name.trim())onSave({...form,dhyanRakhen:showDhyan?form.dhyanRakhen:null});}} disabled={!form.name.trim()}
          style={{flex:2,padding:"9px",borderRadius:6,background:form.name.trim()?T.blu:T.b1,color:form.name.trim()?"white":T.t4,fontSize:12,fontWeight:700,border:"none",cursor:form.name.trim()?"pointer":"not-allowed"}}>{t("tasks.add_task")}</button>
      </div>
    </div>
  </>);
}

// ── Cascade reschedule preview (P2e) ──────────────────────────────
// Shows which dependent tasks will shift when a task's date changes, and
// lets the user apply the cascade or keep just the single-task edit.
function CascadePreviewModal({data,applying,onClose,onApply}){
  const {changed,affected}=data;
  const fmtD=(d)=>d?String(d).slice(0,10):"—";
  return(<>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:500,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:12,width:"min(540px,95vw)",maxHeight:"85vh",boxShadow:"0 24px 64px rgba(0,0,0,0.3)",zIndex:501,overflow:"hidden",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{background:"#92400E",padding:"13px 18px",flexShrink:0}}>
        <div style={{fontSize:14,fontWeight:700,color:"white",display:"flex",alignItems:"center",gap:7}}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2}><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
         {t("tasks.dependent_tasks_ko_bhi_shift_karein")}
        </div>
        <div style={{fontSize:11.5,color:"rgba(255,255,255,0.8)",marginTop:3,lineHeight:1.4}}>
          <b>{changed.task_no} {changed.name}</b> {t("tasks.ki_date_badalne_se")} <b>{affected.length}</b> {t("tasks.aage_wale_task_khisak_rahe_hain")}
        </div>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"14px 18px"}}>
        {/* changed task */}
        <div style={{background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:8,padding:"9px 12px",marginBottom:12}}>
          <div style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",marginBottom:4}}>{t("tasks.aapne_badla")}</div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <div style={{fontSize:12.5,fontWeight:600,color:T.t1}}><span style={{fontFamily:"monospace",fontSize:10,color:T.t4,marginRight:5}}>{changed.task_no}</span>{changed.name}</div>
            <div style={{fontSize:11.5,color:T.t2}}>{fmtD(changed.old_start)}–{fmtD(changed.old_end)} <span style={{color:"#92400E",fontWeight:700}}>→ {fmtD(changed.new_start)}–{fmtD(changed.new_end)}</span></div>
          </div>
        </div>
        {/* affected list */}
        <div style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>{t("tasks.yeh_affected_task_khisakenge", { affected: affected.length })}</div>
        <div style={{border:`1px solid ${T.b1}`,borderRadius:8,overflow:"hidden"}}>
          {affected.map((a,i)=>(
            <div key={a.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"9px 12px",background:i%2?T.surfaceB:T.surface,borderTop:i?`1px solid ${T.b1}`:"none"}}>
              <div style={{fontSize:12.5,color:T.t1,minWidth:0,flex:1}}>
                <span style={{fontFamily:"monospace",fontSize:10,color:T.t4,marginRight:5}}>{a.task_no}</span>
                {String(a.name).slice(0,34)}{String(a.name).length>34?"…":""}
              </div>
              <div style={{fontSize:11.5,color:T.t2,whiteSpace:"nowrap",marginLeft:8}}>
                {fmtD(a.old_start)} <span style={{color:T.t4}}>→</span> <b style={{color:"#B45309"}}>{fmtD(a.new_start)}</b>
                {a.delta_days?<span style={{marginLeft:5,background:"#FEF3C7",color:"#92400E",fontSize:9.5,fontWeight:700,padding:"1px 6px",borderRadius:9}}>+{a.delta_days}d</span>:null}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{padding:"12px 18px",borderTop:`1px solid ${T.b1}`,background:T.surface,display:"flex",gap:8,flexShrink:0}}>
        <button onClick={onClose} disabled={applying} style={{flex:1,padding:"10px",borderRadius:7,background:T.surfaceB,border:`1px solid ${T.b1}`,fontSize:12,fontWeight:600,color:T.t3,cursor:applying?"default":"pointer"}}>{t("tasks.sirf_yeh_task_rakhein")}</button>
        <button onClick={onApply} disabled={applying} style={{flex:1.6,padding:"10px",borderRadius:7,background:applying?T.b2:"#B45309",color:"white",fontSize:12,fontWeight:700,border:"none",cursor:applying?"default":"pointer"}}>{applying?t("tasks.shift_ho_raha_hai"):`Haan, ${affected.length} tasks shift karein`}</button>
      </div>
    </div>
  </>);
}

export default TabTasks;
// TabEstimate ka link-drawer isi form se naya task banata hai — tab-split ke
// waqt import chhoot gaya tha aur "Create Task" par ReferenceError crash hota.
export { PTAddTask };

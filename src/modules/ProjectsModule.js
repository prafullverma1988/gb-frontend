import React, { useState, useEffect, useRef } from "react";
import { setupMatch, setupOptions, SetupChips } from "./projectSetup";
import PickSelect from "../components/PickSelect";
import api from "../config/api";
import apiCache from "../utils/apiCache";
import DangerDelete from "./shared/DangerDelete";
import { can, canAny } from "../utils/perms";
import { fetchEditMode, editUi, saveWithEditRule } from "../utils/entryEdit";
import { Credit } from "../components/Credit";
import useDebounce from "../utils/useDebounce";
import SearchSelect from "../components/SearchSelect";
import LibrarySelect from "../components/LibrarySelect";
import CityPicker from "../components/CityPicker";
import ReceivingContacts, { hasReceivingContact } from "../components/ReceivingContacts";
import { t, Rich } from "../i18n";
import { isoDate } from "../utils/today";
import { BackClose } from "../utils/backNav";
import { cld } from "../utils/cloudinary";
import { GrnPhotoTiles, grnPhotosOff, GRN_NO_PHOTO_BODY } from "../components/grn/GrnPhotoBox";
import { itemName, specOf, photoLinks } from "../utils/vendorShare";
import uploadManager from "../utils/uploadManager";
import EstOverTag from "../components/EstOverTag";
import MrOpenTag, { confirmMrOpenApprove } from "../components/MrOpenTag";
import PunchPlaces from "../components/PunchPlaces";
import PlantOrderRows, { isPlantOrder } from "../components/PlantOrderRows";

const Ic=({d,size=18,color="currentColor",sw=1.8,fill="none"})=>(
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>
);

const IcHome  =(p)=><Ic {...p} d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z"/>;
const IcProj  =(p)=><Ic {...p} d="M3 7h18M3 12h18M3 17h18"/>;
const IcFin   =(p)=><Ic {...p} d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>;
const IcDes   =(p)=><Ic {...p} d="M12 19l7-7 3 3-7 7-3-3zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18z"/>;
const IcRep   =(p)=><Ic {...p} d="M9 17v-2m3 2v-4m3 4v-6M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z"/>;
const IcSet   =(p)=><Ic {...p} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0"/>;
const IcWH    =(p)=><Ic {...p} d="M3 21V8l9-5 9 5v13M9 21v-6h6v6"/>;
const IcProc  =(p)=><Ic {...p} d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0"/>;
const IcMenu  =(p)=><Ic {...p} d="M4 6h16M4 12h16M4 18h16"/>;
const IcBell  =(p)=><Ic {...p} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>;
const IcSrch  =(p)=><Ic {...p} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/>;
const IcLoc   =(p)=><Ic {...p} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0"/>;
const IcAdd   =(p)=><Ic {...p} d="M12 5v14M5 12h14"/>;
const IcEye   =(p)=><Ic {...p} d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0"/>;
const IcEyeX  =(p)=><Ic {...p} d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24M1 1l22 22"/>;
const IcTeam  =(p)=><Ic {...p} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75M9 7a4 4 0 100 8 4 4 0 000-8z"/>;
const IcCRM   =(p)=><Ic {...p} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM23 21v-2a3 3 0 00-3-3M16 3.13a4 4 0 010 7.75"/>;
const IcMOM   =(p)=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>;
const IcPay   =(p)=><Ic {...p} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>;
const IcLib   =(p)=><Ic {...p} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>;
const IcX     =(p)=><Ic {...p} d="M18 6L6 18M6 6l12 12"/>;
const IcCopy  =(p)=><Ic {...p} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>;
const IcChk   =(p)=><Ic {...p} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>;
const IcHeart =(p)=><Ic {...p} d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" fill="currentColor"/>;
const IcMsg   =(p)=><Ic {...p} d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>;
const IcWarn  =(p)=><Ic {...p} d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4m0 4h.01"/>;
const IcDown  =(p)=><Ic {...p} d="M6 9l6 6 6-6"/>;
const IcEdit2 =(p)=><Ic {...p} d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>;
const IcTrash =(p)=><Ic {...p} d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6"/>;
const IcArchive=(p)=><Ic {...p} d="M21 8v13H3V8M1 3h22v5H1zM10 12h4"/>;
const IcSave  =(p)=><Ic {...p} d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2zM17 21v-8H7v8M7 3v5h8"/>;
const IcBank  =(p)=><Ic {...p} d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 10v11M12 10v11M16 10v11"/>;
const IcWallet=(p)=><Ic {...p} d="M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 13a1 1 0 100 2 1 1 0 000-2zM2 9h20"/>;
const IcArrow =(p)=><Ic {...p} d="M5 12h14M12 5l7 7-7 7"/>;
const IcBack  =(p)=><Ic {...p} d="M19 12H5M12 19l-7-7 7-7"/>;
const IcFilter=(p)=><Ic {...p} d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>;
const IcUB    =(p)=><Ic {...p} d="M9 14l2 2 4-4M7 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V8l-5-5H7zM15 3v5h5"/>;
const IcGrid  =(p)=><Ic {...p} d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>;
const IcListV =(p)=><Ic {...p} d="M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01"/>;
const IcPulse =(p)=><Ic {...p} d="M22 12h-4l-3 9L9 3l-3 9H2"/>;
const IcClip  =(p)=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>;

// ── COLORS ───────────────────────────────────────────────────────────
const C={
  p:"#1565C0",p2:"#1976D2",a:"#FF6F00",a2:"#FFA726",
  sb:"#0D1B2A",sbH:"#1E2E42",
  w:"#FFFFFF",bg:"#F1F4F8",t:"#1A2332",tm:"#4A5568",tl:"#8896A6",b:"#E2E8F0",
  g:"#2E7D32",gl:"#E8F5E9",o:"#E65100",ol:"#FFF3E0",
  r:"#C62828",rl:"#FFEBEE",bl:"#E3F2FD",
  pur:"#6A1B9A",purl:"#F3E5F5",teal:"#00695C",tealL:"#E0F2F1",
  pink:"#AD1457",pinkL:"#FCE4EC",
};
const fmt=(n)=>n>=10000000?`${(n/10000000).toFixed(1)}Cr`:n>=100000?`${(n/100000).toFixed(1)}L`:`${(n/1000).toFixed(0)}K`;
const fmtN=(n)=>Math.abs(n).toLocaleString("en-IN");
// ── BALANCED THEME TOKENS (used in ProjectsPage + ProjectDetail) ───────
const T={
  bg:"#F4F6F9",surface:"#FFFFFF",surfaceB:"#F8F9FB",
  t1:"#111827",t2:"#374151",t3:"#6B7280",t4:"#9CA3AF",
  b1:"#E5E7EB",b2:"#D1D5DB",
  blu:"#2563EB",bluL:"#EFF6FF",bluM:"#BFDBFE",
  grn:"#059669",grnL:"#ECFDF5",grnM:"#A7F3D0",
  amb:"#D97706",ambL:"#FFFBEB",ambM:"#FDE68A",
  red:"#DC2626",redL:"#FEF2F2",redM:"#FECACA",
  slt:"#64748B",sltL:"#F1F5F9",
  pur:"#7C3AED",purL:"#F5F3FF",
};

// ── NAV GROUPS ───────────────────────────────────────────────────────
const NAV_GROUPS=[
  {section:null,items:[
    {id:"dashboard",get label() { return t("common.dashboard"); },Icon:IcHome},
    {id:"projects",get label() { return t("common.projects"); },Icon:IcProj},
    {id:"crm",label:"CRM",Icon:IcCRM},
    {id:"mom",label:"MOM",Icon:IcMOM},
    {id:"team",get label() { return t("common.team_schedule"); },Icon:IcTeam},
    {id:"design",get label() { return t("common.design"); },Icon:IcDes,badge:"NEW",bc:C.a},
  ]},
  {section:"FINANCE & OPS",items:[
    {id:"finance",get label() { return t("common.finance"); },Icon:IcFin},
    {id:"procurement",get label() { return t("common.procurement"); },Icon:IcProc,badge:11,bc:C.p},
    {id:"warehouse",get label() { return t("common.warehouse"); },Icon:IcWH},
    {id:"payroll",get label() { return t("common.payroll"); },Icon:IcPay},
  ]},
  {section:"REPORTS",items:[
    {id:"reports",get label() { return t("common.reports"); },Icon:IcRep},
    {id:"library",get label() { return t("common.library"); },Icon:IcLib},
    {id:"settings",get label() { return t("common.settings"); },Icon:IcSet},
  ]},
];

// ── PROJECTS DATA ────────────────────────────────────────────────────

const PROJECTS_DATA=[];
const TEAM=[];
const PULSE_FEED=[];
const STATUS_META={"Ongoing":{bg:C.gl,text:C.g},"Completed":{bg:C.bl,text:C.p},"Hold":{bg:C.ol,text:C.o},"Not Started":{bg:C.b,text:C.tl}};

// ── FINANCE DATA ─────────────────────────────────────────────────────
const ACCOUNTS=[];
const WALLETS=[];
const PARTIES=[];
const PARTY_TXNS={};
const TXN_TYPE_META={
  "Payment In":{color:C.g,bg:C.gl},
  "Payment Out":{color:C.r,bg:C.rl},
  "Material Purchase":{color:C.p,bg:C.bl},
  "Site Expense":{color:C.o,bg:C.ol},
  "Party Payment":{color:C.pur,bg:C.purl},
  "Sub-Con Expense":{color:C.teal,bg:C.tealL},
  "Material Return":{color:C.a,bg:"#FFF8E1"},
  "Sales Invoice":{color:C.g,bg:C.gl},
  "Unbilled Material":{color:C.pink,bg:C.pinkL},
};
const TRANSACTIONS_DATA=[];
const UNBILLED_PARTIES=[];
const PAY_REQS_DATA=[];
const PEND_PMTS_DATA=[];

// "trip" (27 Oct 2026, Prafull) — har trip, loading se unloading tak (app ke Pulse jaisa).
const PULSE_ALL_TYPES=["flag","progress","material","material_used","material_request","trip","approval","payment","photo","document","note"];

// Which project tab a pulse activity belongs to, so clicking a feed card lands
// the user exactly where the activity happened instead of a generic overview.
// Keyed on feed_type first, then narrowed by the row's `module` label (the
// backend sets both). Same tab vocabulary as ProjectDetailPage's TAB list.
const PULSE_TAB={
  material:"material",           // GRN — Material tab
  material_request:"material",
  material_used:"material",      // bina task ka material use
  payment:"transaction",         // Payment request — Fin Activity
  document:"files",
  progress:"solar_stages",       // stage completions come from solar_stages
};
// Module labels as they actually appear in the feed / approval_requests.module
// (verified against live data — e.g. "Purchase Order (PO)", not "Purchase Order").
const PULSE_TAB_BY_MODULE={
  "GRN":"material","Material Request":"material","Payment":"transaction",
  "Installation":"solar_install","Stage":"solar_stages",
  "Site Photo":"site","Document":"files","Tasks":"task",
  // approval rows carry their approval module here
  "Design Approval":"design","Purchase Order (PO)":"material",
  "Payment Request":"transaction","Customer Estimate Amendment":"estimate",
};
function pulseTab(f){
  return PULSE_TAB_BY_MODULE[f.module] || PULSE_TAB[f.feed_type] || "overview";
}

// Approval `_source` → project tab. This is the engine's own source vocabulary
// (material_request, purchase_order, …) and is more reliable than the display
// label, so both the Approvals drawer and the Pulse action strip use it.
const APPROVAL_SRC_TAB={
  ra_bill:"subcon", wo_amendment:"subcon",
  ce_amendment:"estimate", auto_invoice:"estimate",
  design:"design",
  material_request:"material", purchase_order:"material",
  payment_request:"transaction", labour_rate:"attendance",
};
function approvalTab(item){
  return APPROVAL_SRC_TAB[item&&item._source]
    || PULSE_TAB_BY_MODULE[item&&item.module]
    || "overview";
}

// initial = { projectId, projectName, task:{id,name} } — project ke Overview ke
// "Main task ka haal" se: drawer seedha us project + task par khulta hai.
export function SitePulseDrawer({onClose,onSelectProject,initial,onOpenApprovals}){
  const [site,setSite]=useState(initial&&initial.projectName?initial.projectName:"All");
  // Multi-select type filter — user tick-marks the activity types they care
  // about and Saves; the choice persists (per-device) and is applied on every
  // future open. Default = all types until the user saves a custom set.
  // 'note' (12 Oct 2026) purani saved list me nahi — jod do, warna Note kabhi na dikhe.
  // Naya type ('trip', 27 Oct 2026) saved list me ek hi baar judta hai ("gb_pulse_types_known" me na ho tab) —
  // baad me khud hataya to dobara nahi.
  const [selTypes,setSelTypes]=useState(()=>{ try{const s=JSON.parse(localStorage.getItem("gb_pulse_types_v2"));if(!Array.isArray(s)||!s.length)return PULSE_ALL_TYPES;let o=s.includes("note")?s:[...s,"note"];if(!o.includes("material_used"))o=[...o,"material_used"];
    let known=null;try{known=JSON.parse(localStorage.getItem("gb_pulse_types_known"));}catch{known=null;}
    if(!o.includes("trip")&&!(Array.isArray(known)&&known.includes("trip")))o=[...o,"trip"];
    try{localStorage.setItem("gb_pulse_types_known",JSON.stringify(PULSE_ALL_TYPES));}catch{}
    return o;}catch{return PULSE_ALL_TYPES;} });
  const [showTypeMenu,setShowTypeMenu]=useState(false);
  const [feed,setFeed]=useState([]);
  const [projects,setProjects]=useState([]);
  const [loading,setLoading]=useState(true);
  // ── Task se chhaanna (16 Oct 2026): ek project chuna ho to main task ki patti,
  // kisi bhi task ki khoj, card par rasta. Task chuna = server task_ids se chhaanta
  // hai (us task + neeche ke saare); GRN / payment / document is filter me nahi aate.
  const [sitePid,setSitePid]=useState(initial&&initial.projectName&&initial.projectId?initial.projectId:null);
  const [taskSel,setTaskSel]=useState(initial&&initial.projectName&&initial.task?initial.task:null);   // { id, name } | null
  // prefix = jin akele task se server apne aap neeche utra ("Sendh › Phase 1 ›")
  const [pTasks,setPTasks]=useState({pid:null,list:[],type:null,prefix:[]});
  const [taskTree,setTaskTree]=useState(null);
  const [taskQ,setTaskQ]=useState("");
  const [taskDd,setTaskDd]=useState(false);
  const pickSite=(name,pid,task)=>{
    setSite(name);
    setSitePid(name==="All"?null:(pid||(feed.find(f=>f.project_name===name)||{}).project_id||null));
    setTaskSel(task||null); setTaskTree(null); setTaskQ(""); setTaskDd(false);
  };
  useEffect(()=>{
    if(!sitePid){ setPTasks({pid:null,list:[],type:null,prefix:[]}); return undefined; }
    let alive=true;
    api.get(`/projects/${sitePid}/pulse-tasks`).then(r=>{ if(alive&&r&&r.success&&r.data) setPTasks({pid:sitePid,list:r.data.tasks||[],type:r.data.project_type||null,prefix:Array.isArray(r.data.prefix)?r.data.prefix.filter(x=>x&&x.id):[]}); }).catch(()=>{});
    return ()=>{ alive=false; };
  },[sitePid]);
  const showTasks=!!sitePid&&pTasks.pid===sitePid&&pTasks.list.length>0&&!/solar/i.test(String(pTasks.type||""));
  const openTaskDd=()=>{
    setTaskDd(true);
    if(taskTree||!sitePid) return;
    api.get(`/projects/${sitePid}/pulse-tasks?tree=1`).then(r=>setTaskTree(r&&r.success&&r.data&&Array.isArray(r.data.tree)?r.data.tree:[])).catch(()=>setTaskTree([]));
  };
  const treePath=(n)=>{ const by={}; for(const x of taskTree||[]) by[x.id]=x; const out=[]; let c=n; const seen={}; while(c&&!seen[c.id]){ seen[c.id]=1; out.unshift(c.name); c=c.parent_id==null?null:by[c.parent_id]; } return out.join(" › "); };
  // ── Chat (12 Oct 2026): tareekh ka daayra, khoj, comment, Dekh liya, Issue / To-do ──
  const [range,setRange]=useState({preset:"all",from:"",to:""});
  const [search,setSearch]=useState("");
  const [q,setQ]=useState("");
  useEffect(()=>{ const h=setTimeout(()=>setQ(search.trim()),400); return ()=>clearTimeout(h); },[search]);
  const [threads,setThreads]=useState({});
  const [openKey,setOpenKey]=useState(null);
  const [draftC,setDraftC]=useState("");
  const [sending,setSending]=useState(false);
  const [sheet,setSheet]=useState(null);       // { kind, item, title }
  const [sheetBusy,setSheetBusy]=useState(false);
  const [sheetErr,setSheetErr]=useState("");
  const [toast,setToast]=useState("");
  const flash=(m)=>{ setToast(m); setTimeout(()=>setToast(""),2400); };
  const me=(()=>{ try{ return JSON.parse(localStorage.getItem("gb_user"))||{}; }catch{ return {}; } })();
  const istDay=(off=0)=>new Date(Date.now()+5.5*3600*1000-off*86400000).toISOString().slice(0,10);
  const rangeQ=range.preset==="today"?{from:istDay(),to:istDay()}:range.preset==="7"?{from:istDay(6),to:istDay()}:range.preset==="30"?{from:istDay(29),to:istDay()}:range.preset==="custom"?{from:range.from,to:range.to}:{};
  const refKey=(f)=>(f.ref_type||f.feed_type)+"/"+f.id;
  const patchItem=(f,fn)=>setFeed(l=>l.map(x=>(x.feed_type===f.feed_type&&x.id===f.id?fn(x):x)));
  const toggleSeen=(f)=>{
    const on=!f.seen_by_me, name=me.name||t("pulse_chat.aap");
    patchItem(f,x=>({...x,seen_by_me:on,seen_count:Math.max(0,(Number(x.seen_count)||0)+(on?1:-1)),
      seen_by:on?[name,...(x.seen_by||[]).filter(n=>n!==name)].slice(0,3):(x.seen_by||[]).filter(n=>n!==name)}));
    api.post(`/projects/pulse/${f.ref_type||f.feed_type}/${f.id}/seen`,{on}).catch(()=>{});
  };
  const loadThread=(f)=>{
    const k=refKey(f);
    setThreads(p=>({...p,[k]:{list:(p[k]&&p[k].list)||[],loading:true}}));
    api.get(`/projects/pulse/${f.ref_type||f.feed_type}/${f.id}/comments`)
      .then(r=>setThreads(p=>({...p,[k]:{list:(r&&r.success&&Array.isArray(r.data))?r.data:[],loading:false}})))
      .catch(()=>setThreads(p=>({...p,[k]:{list:(p[k]&&p[k].list)||[],loading:false}})));
  };
  const toggleThread=(f)=>{ const k=refKey(f); if(openKey===k){setOpenKey(null);return;} setOpenKey(k); setDraftC(""); if(!threads[k])loadThread(f); };
  const sendComment=async(f)=>{
    const text=draftC.trim(); if(!text||sending)return;
    const k=refKey(f); setSending(true);
    const r=await api.post(`/projects/pulse/${f.ref_type||f.feed_type}/${f.id}/comments`,{text,about:String(f.text||"").slice(0,60)}).catch(()=>null);
    setSending(false);
    if(!r||!r.success){ flash((r&&r.message)||t("pulse_chat.bheja_nahi")); return; }
    setThreads(p=>({...p,[k]:{list:[...((p[k]&&p[k].list)||[]),r.data],loading:false}}));
    patchItem(f,x=>({...x,comment_count:(Number(x.comment_count)||0)+1}));
    setDraftC("");
  };
  const startSheet=(kind,f)=>{ setSheetErr(""); setSheet({kind,item:f,title:String(f.text||"").slice(0,120)}); };
  const createFromSheet=async()=>{
    if(!sheet||sheetBusy)return;
    const title=String(sheet.title||"").trim(); const f=sheet.item; const pid=Number(f.project_id);
    if(!title){setSheetErr(t("pulse_chat.title_likho"));return;}
    if(!pid){setSheetErr(t("pulse_chat.project_nahi"));return;}
    setSheetBusy(true); setSheetErr("");
    // Apna likha Description pehle, neeche khabar ka hawala (27 Oct 2026).
    const ctx=t("pulse_chat.pulse_se_desc",{text:f.text,who:f.user_name||"",when:timeAgo(f.activity_date||f.created_at)});
    const desc=[String(sheet.desc||"").trim(),ctx].filter(Boolean).join("\n\n");
    const photos=Array.isArray(f.photos)?f.photos:(f.photo_url?[f.photo_url]:[]);
    const r=sheet.kind==="issue"
      ?await api.post(`/tasks/project/${pid}/issues`,{title,description:desc,priority:"Medium",photo_url:photos[0]||undefined,photo_urls:photos.length?photos:undefined}).catch(()=>null)
      :await api.post("/projects/company-todos",{title,description:desc,project_id:pid,category:"Site"}).catch(()=>null);
    if(!r||!r.success||!r.data||!r.data.id){ setSheetBusy(false); setSheetErr((r&&r.message)||t("pulse_chat.bheja_nahi")); return; }
    const l=await api.post(`/projects/pulse/${f.ref_type||f.feed_type}/${f.id}/link`,{kind:sheet.kind,target_id:r.data.id}).catch(()=>null);
    if(l&&l.success&&l.data) patchItem(f,x=>({...x,links:[...(x.links||[]),l.data]}));
    setSheetBusy(false); setSheet(null);
    flash(sheet.kind==="issue"?t("pulse_chat.issue_ban_gaya",{n:r.data.id}):t("pulse_chat.todo_ban_gaya"));
  };
  const share=(f)=>{
    const photos=Array.isArray(f.photos)?f.photos:(f.photo_url?[f.photo_url]:[]);
    const lines=[f.project_name||"",(tagMeta[f.feed_type]||{}).label+": "+(f.text||""),f.amount?`₹${Number(f.amount).toLocaleString("en-IN")}`:"",(f.user_name||"")+" · "+timeAgo(f.activity_date||f.created_at),photos[0]||""].filter(Boolean);
    window.open("https://wa.me/?text="+encodeURIComponent(lines.join("\n")),"_blank","noopener");
  };
  // ── Actionable approvals (P3) ──────────────────────────────────────────
  // Straight from /approvals/pending?scope=my — the approval engine's OWN
  // whose-turn gating. We never re-derive "can I act?" here; scope=my already
  // means "current level, my role, my projects", and _canActNow confirms it.
  const [pending,setPending]=useState([]);
  const [acting,setActing]=useState({});     // request_id -> 'approving'|'rejecting'
  const [actErr,setActErr]=useState("");
  const [rejectId,setRejectId]=useState(null);
  // "View Full Details" (RKU-040, 19 Dec 2026): bina project wali approval (company ka
  // payment request / PO, Entry Edit…) par goTo kuch nahi karta tha — button mara hua.
  // Ab wahi card khul kar poori jaankari + "Approvals me kholo".
  const [detId,setDetId]=useState(null);
  const [rejectNote,setRejectNote]=useState("");

  const tagMeta={
    "progress":{c:C.g,b:C.gl,icon:"🏗️",label:t("common.progress")},
    "material":{c:C.p,b:C.bl,icon:"📦",label:t("projects.material_received")},
    "material_request":{c:"#0891B2",b:"#ECFEFF",icon:"📋",label:t("material_flow.material_request")},
    "approval":{c:C.teal,b:C.tealL,icon:"✅",label:t("common.approved")},
    "payment":{c:C.o,b:C.ol,icon:"💰",label:t("common.payment")},
    "photo":{c:"#7C3AED",b:"#EDE9FE",icon:"📸",label:t("projects.photo")},
    "document":{c:C.p,b:C.bl,icon:"📄",label:t("machinery.document")},
    // Jaanch maangne wali khabar. Pulse me ab tak sirf "kya hua" aata tha;
    // "kya gadbad lagti hai" kahin nahi aata tha — aur admin ko sabse pehle
    // wahi chahiye. Isliye chip sabse aage.
    "flag":{c:"#DC2626",b:"#FEE2E2",icon:"⚠️",label:t("projects.flag")},
    // Project ka Note — app ke Chat ke message bar se likha (12 Oct 2026).
    "note":{c:"#3730A3",b:"#EEF2FF",icon:"💬",label:t("pulse_chat.note")},
    // Bina task ka material use — filter me "Material" ke saath (alag chip nahi).
    "material_used":{c:C.p,b:C.bl,icon:"📦",label:t("pulse_chat.material_used_tag")},
    // Har trip (27 Oct 2026) — gaadi no. · Trip n · material qty · route, status "Raste me" / "Poori".
    "trip":{c:"#9A3412",b:"#FFEDD5",icon:"🚚",label:t("pulse_chat.trip_tag")},
  };
  const avatarColors=["#1565C0","#2E7D32","#6A1B9A","#AD1457","#E65100","#00838F","#4527A0","#C62828"];
  const getAC=(name)=>avatarColors[Math.abs([...name].reduce((a,c)=>a+c.charCodeAt(0),0))%avatarColors.length];

  useEffect(()=>{
    setLoading(true);
    const qs=(rangeQ.from?"&from="+rangeQ.from:"")+(rangeQ.to?"&to="+rangeQ.to:"")+(q?"&q="+encodeURIComponent(q):"")
      +(taskSel&&sitePid?"&project_id="+sitePid+"&task_ids="+taskSel.id:"");
    api.get("/projects/site-pulse?limit="+(rangeQ.from||q?200:60)+qs).then(r=>{
      if(r.success&&r.data){
        setFeed(r.data.feed||[]);
        // Task se chhaani feed me sirf ek project — dropdown ki list wahi rahe
        // (pehli baar task ke saath khula ho to jo aaya wahi).
        if(!taskSel||!projects.length) setProjects(r.data.projects||[]);
      }
    }).catch(()=>{}).finally(()=>setLoading(false));
    // Items waiting on THIS user right now. Failure is non-fatal — the feed is
    // still useful without the action strip.
    api.get("/approvals/pending?scope=my").then(r=>{
      const list=(r&&r.success&&Array.isArray(r.data))?r.data:[];
      setPending(list.filter(i=>i._canActNow!==false&&(i._request_id||i.id)));
    }).catch(()=>{});
  },[rangeQ.from,rangeQ.to,q,taskSel&&taskSel.id,sitePid]); // eslint-disable-line react-hooks/exhaustive-deps

  const timeAgo=(d)=>{
    if(!d) return "";
    const diff=Date.now()-new Date(d).getTime();
    const mins=Math.floor(diff/60000);
    if(mins<1) return t("common.just_now");
    if(mins<60) return mins+"m ago";
    const hrs=Math.floor(mins/60);
    if(hrs<24) return hrs+"h ago";
    const days=Math.floor(hrs/24);
    if(days<7) return days+"d ago";
    return new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"2-digit"});
  };

  const filtered=feed.filter(f=>(site==="All"||f.project_name===site)&&selTypes.includes(f.feed_type));
  const allSelected=selTypes.length>=PULSE_ALL_TYPES.length;
  const toggleType=(k)=>setSelTypes(p=>p.includes(k)?p.filter(x=>x!==k):[...p,k]);
  const saveFilter=()=>{ try{localStorage.setItem("gb_pulse_types_v2",JSON.stringify(selTypes));}catch(_){} setShowTypeMenu(false); };
  const resetFilter=()=>setSelTypes(PULSE_ALL_TYPES);

  // Respect the drawer's project filter so "All" shows everything but a chosen
  // site shows only its own pending items.
  const pendingShown=pending.filter(i=>site==="All"||i.project_name===site);

  // Jump to where an activity happened (P2). Works for feed cards and for the
  // "open full item" affordance on an approval row.
  const goTo=(projectId,projectName,tab)=>{
    if(!projectId||!onSelectProject) return;
    onClose();
    onSelectProject({id:projectId,name:projectName,initialTab:tab||"overview"});
  };

  // Approve / reject through the SAME central engine endpoint the Approvals
  // drawer uses (PATCH /approvals/:id/action) — no parallel approval path.
  const reqIdOf=(i)=>i._request_id||i.id;
  const decide=async(item,action,remarks)=>{
    const id=reqIdOf(item); if(!id) return;
    setActErr(""); setActing(p=>({...p,[id]:action==="approve"?"approving":"rejecting"}));
    try{
      const res=await api.patch("/approvals/"+id+"/action",
        action==="approve"?{action:"approve"}:{action:"reject",remarks:remarks||"Rejected"});
      if(res&&res.success){
        setPending(p=>p.filter(x=>reqIdOf(x)!==id));
        // Counts/drawer caches now stale.
        apiCache.invalidate("approval-drawer");
        apiCache.invalidate("approval-counts");
      } else setActErr((res&&res.message)||(action==="approve"?"Approve failed":"Reject failed"));
    }catch(e){ setActErr(e.message||"Action failed"); }
    setActing(p=>({...p,[id]:null}));
    setRejectId(null); setRejectNote("");
  };

  return(<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:220,backdropFilter:"blur(2px)",animation:"fadeIn .25s ease"}}/>
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(420px,96vw)",background:C.bg,zIndex:221,boxShadow:"-8px 0 48px rgba(0,0,0,0.22), -2px 0 8px rgba(0,0,0,0.08)",display:"flex",flexDirection:"column",animation:"slideIn .32s cubic-bezier(0.16,1,0.3,1)",fontFamily:"'Segoe UI',sans-serif",borderRadius:"16px 0 0 16px"}}>
      <div style={{background:C.w,padding:"12px 14px 10px",borderBottom:`1px solid ${C.b}`,flexShrink:0,borderRadius:"16px 0 0 0"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:9}}>
          <div style={{display:"flex",alignItems:"center",gap:7}}>
            <div style={{width:9,height:9,borderRadius:"50%",background:C.g,boxShadow:`0 0 0 3px ${C.gl}`,animation:"livePulse 1.5s infinite"}}/>
            <span style={{fontSize:14,fontWeight:800,color:C.t}}>{t("project_detail.site_pulse")}</span>
            <span style={{background:C.r,color:"white",fontSize:8,fontWeight:800,padding:"2px 5px",borderRadius:4,letterSpacing:"0.6px"}}>LIVE</span>
            {!loading&&<span style={{fontSize:10,color:C.tl}}>{filtered.length} activities</span>}
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:C.tl,display:"flex"}}><IcX size={15}/></button>
        </div>
        {/* Tareekh ka daayra + khoj (12 Oct 2026) */}
        <div style={{display:"flex",gap:5,alignItems:"center",marginBottom:6,flexWrap:"wrap"}}>
          {[["all",t("pulse_chat.range_sab")],["today",t("pulse_chat.aaj")],["7",t("pulse_chat.range_7")],["30",t("pulse_chat.range_30")],["custom",t("pulse_chat.range_custom")]].map(([k,l])=>{
            const on=range.preset===k;
            return <button key={k} onClick={()=>setRange(r=>({...r,preset:k,from:k==="custom"?(r.from||istDay(6)):r.from,to:k==="custom"?(r.to||istDay()):r.to}))}
              style={{height:24,padding:"0 9px",borderRadius:12,border:`1px solid ${on?C.p:C.b}`,background:on?C.bl:C.w,color:on?C.p:C.tl,fontSize:10.5,fontWeight:on?700:500,cursor:"pointer",fontFamily:"inherit"}}>{l}</button>;
          })}
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("pulse_chat.khoj_ph")} aria-label={t("pulse_chat.khoj")}
            style={{flex:"1 1 120px",minWidth:0,height:24,padding:"0 8px",borderRadius:12,border:`1px solid ${q?C.p:C.b}`,fontSize:11,fontFamily:"inherit",outline:"none",color:C.t,background:C.w}}/>
        </div>
        {range.preset==="custom"&&(
          <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:6}}>
            <input type="date" value={range.from} max={range.to||undefined} onChange={e=>setRange(r=>({...r,from:e.target.value}))} aria-label={t("pulse_chat.se")} style={{flex:1,padding:"4px 6px",borderRadius:7,border:`1.5px solid ${C.b}`,fontSize:11,fontFamily:"inherit"}}/>
            <span style={{fontSize:11,color:C.tl}}>{t("pulse_chat.tak")}</span>
            <input type="date" value={range.to} min={range.from||undefined} onChange={e=>setRange(r=>({...r,to:e.target.value}))} aria-label={t("pulse_chat.tak")} style={{flex:1,padding:"4px 6px",borderRadius:7,border:`1.5px solid ${C.b}`,fontSize:11,fontFamily:"inherit"}}/>
          </div>
        )}
        <div style={{display:"flex",gap:6}}>
          <PickSelect value={site} onChange={e=>pickSite(e.target.value)} style={{flex:1,padding:"6px 8px",borderRadius:7,border:`1.5px solid ${C.b}`,fontSize:11.5,background:C.bg,outline:"none",fontFamily:"inherit",color:C.t}}>
            <option value="All">{t("common.all_projects")}</option>
            {projects.map(s=><option key={s}>{s}</option>)}
          </PickSelect>
          <div style={{flex:1,position:"relative"}}>
            <button onClick={()=>setShowTypeMenu(v=>!v)} style={{width:"100%",padding:"6px 8px",borderRadius:7,border:`1.5px solid ${showTypeMenu?C.p:C.b}`,fontSize:11.5,background:C.bg,outline:"none",fontFamily:"inherit",color:C.t,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between",gap:5}}>
              <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{allSelected?t("common.all_types"):`${selTypes.length} type${selTypes.length!==1?"s":""}`}</span>
              <span style={{fontSize:9,color:C.tl,flexShrink:0}}>▼</span>
            </button>
            {showTypeMenu&&(
              <>
                <div onClick={()=>setShowTypeMenu(false)} style={{position:"fixed",inset:0,zIndex:202}}/>
                <div style={{position:"absolute",top:"calc(100% + 4px)",right:0,left:0,zIndex:203,background:C.w,border:`1px solid ${C.b}`,borderRadius:9,boxShadow:"0 8px 28px rgba(0,0,0,0.16)",padding:"6px",maxHeight:280,overflowY:"auto"}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"4px 6px 6px",borderBottom:`1px solid ${C.b}`,marginBottom:4}}>
                    <span style={{fontSize:10,fontWeight:800,color:C.tl,textTransform:"uppercase",letterSpacing:".4px"}}>{t("projects.show_types")}</span>
                    <button onClick={resetFilter} style={{background:"none",border:"none",color:C.p,fontSize:10.5,fontWeight:700,cursor:"pointer"}}>{t("projects.reset_all")}</button>
                  </div>
                  {PULSE_ALL_TYPES.map(k=>{
                    const on=selTypes.includes(k);
                    return(
                      <label key={k} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 6px",borderRadius:6,cursor:"pointer",fontSize:12,color:C.t}}
                        onMouseEnter={e=>e.currentTarget.style.background=C.bg} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                        <span style={{width:16,height:16,borderRadius:4,border:`1.5px solid ${on?C.p:C.b}`,background:on?C.p:C.w,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,color:"white",fontSize:11,fontWeight:800}}>{on?"✓":""}</span>
                        <span style={{fontSize:14}}>{(tagMeta[k]||{}).icon}</span>
                        <span style={{flex:1}}>{(tagMeta[k]||{}).label||k}</span>
                        <input type="checkbox" checked={on} onChange={()=>toggleType(k)} style={{display:"none"}}/>
                      </label>
                    );
                  })}
                  <button onClick={saveFilter} disabled={selTypes.length===0} style={{width:"100%",marginTop:5,padding:"8px",borderRadius:7,background:selTypes.length===0?C.b:C.p,color:"white",border:"none",fontSize:12,fontWeight:700,cursor:selTypes.length===0?"not-allowed":"pointer"}}>{t("projects.save_filter")}</button>
                  {selTypes.length===0&&<div style={{fontSize:10,color:C.o,textAlign:"center",marginTop:4}}>{t("projects.kam_se_kam_ek_type_select")}</div>}
                </div>
              </>
            )}
          </div>
        </div>
        {/* Task ki patti + kisi bhi task ki khoj — ek project chuna ho tab */}
        {showTasks&&(
          <div style={{display:"flex",gap:5,overflowX:"auto",marginTop:7,paddingBottom:2,scrollbarWidth:"thin"}}>
            {pTasks.prefix.length>0&&(
              <span style={{display:"inline-flex",alignItems:"center",flexShrink:0,whiteSpace:"nowrap",fontSize:10.5,color:C.tl}}>
                {pTasks.prefix.map(x=>{ const on=!!taskSel&&taskSel.id===x.id; return (
                  <span key={x.id} style={{display:"inline-flex",alignItems:"center"}}>
                    <button onClick={()=>setTaskSel(on?null:{id:x.id,name:x.name})}
                      style={{background:"none",border:"none",padding:"0 2px",font:"inherit",fontWeight:700,color:on?C.p:C.t,cursor:"pointer",textDecoration:on?"underline":"none"}}>{x.name}</button>
                    <span style={{padding:"0 2px"}}>›</span>
                  </span>); })}
              </span>
            )}
            {[{id:null,name:t("pulse_chat.task_sab")},...pTasks.list].map(x=>{
              const on=x.id==null?!taskSel:!!taskSel&&taskSel.id===x.id;
              return <button key={x.id||"sab"} onClick={()=>setTaskSel(x.id==null||on?null:{id:x.id,name:x.name})}
                style={{height:24,padding:"0 9px",borderRadius:12,border:`1px solid ${on?C.p:C.b}`,background:on?C.bl:C.w,color:on?C.p:C.tl,fontSize:10.5,fontWeight:on?700:500,cursor:"pointer",fontFamily:"inherit",whiteSpace:"nowrap",flexShrink:0,display:"inline-flex",alignItems:"center",gap:4}}>
                {x.name}
                {x.updates_today>0&&<span style={{background:C.r,color:"white",fontSize:9,fontWeight:800,padding:"0 5px",borderRadius:8}}>{x.updates_today}</span>}
              </button>;
            })}
          </div>
        )}
        {showTasks&&(
          <div style={{position:"relative",marginTop:6}}>
            <input value={taskQ} onChange={e=>{setTaskQ(e.target.value);openTaskDd();}} onFocus={openTaskDd} placeholder={t("pulse_chat.task_khojo")} aria-label={t("pulse_chat.task_khojo")}
              style={{width:"100%",boxSizing:"border-box",height:26,padding:"0 9px",borderRadius:7,border:`1.5px solid ${taskDd?C.p:C.b}`,fontSize:11,fontFamily:"inherit",outline:"none",color:C.t,background:C.w}}/>
            {taskDd&&(
              <>
                <div onClick={()=>setTaskDd(false)} style={{position:"fixed",inset:0,zIndex:202}}/>
                <div style={{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,zIndex:203,background:C.w,border:`1px solid ${C.b}`,borderRadius:9,boxShadow:"0 8px 28px rgba(0,0,0,0.16)",maxHeight:260,overflowY:"auto"}}>
                  {taskTree==null?<div style={{padding:10,fontSize:11,color:C.tl}}>{t("projects.loading_feed")}</div>:(()=>{
                    const s2=taskQ.trim().toLowerCase();
                    const hits=taskTree.filter(n=>!s2||String(n.name||"").toLowerCase().includes(s2)||String(n.task_no||"").toLowerCase().includes(s2)).slice(0,60);
                    if(!hits.length) return <div style={{padding:10,fontSize:11,color:C.tl}}>{t("pulse_chat.task_nahi_mila")}</div>;
                    return hits.map(n=>(
                      <button key={n.id} onClick={()=>{ setTaskSel({id:n.id,name:n.name}); setTaskDd(false); setTaskQ(""); }}
                        style={{display:"flex",alignItems:"center",gap:8,width:"100%",textAlign:"left",padding:"7px 10px",border:"none",borderBottom:`1px solid ${C.b}`,background:taskSel&&taskSel.id===n.id?C.bl:C.w,cursor:"pointer",fontFamily:"inherit"}}>
                        <span style={{flex:1,minWidth:0,fontSize:11.5,color:C.t,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{treePath(n)}</span>
                        {n.progress_pct!=null&&<span style={{fontSize:10.5,fontWeight:700,color:C.tl}}>{Math.round(Number(n.progress_pct))}%</span>}
                      </button>
                    ));
                  })()}
                </div>
              </>
            )}
          </div>
        )}
        {taskSel&&(
          <div style={{marginTop:6}}>
            <div style={{fontSize:11.5,fontWeight:700,color:C.t}}>📍 {site} · {taskSel.name}</div>
            <div style={{fontSize:10.5,color:C.tl,marginTop:2}}>{t("pulse_chat.task_filter_hint")}</div>
          </div>
        )}
      </div>

      <div style={{flex:1,overflowY:"auto",padding:"6px 8px"}}>
        {/* ── Aapke action ka intezaar — pending approvals where it is THIS
            user's turn. Amount + party are shown so nothing is approved blind. */}
        {pendingShown.length>0&&(
          <div style={{marginBottom:10}}>
            <div style={{display:"flex",alignItems:"center",gap:6,padding:"2px 4px 6px"}}>
              <span style={{fontSize:11.5,fontWeight:800,color:C.t}}>{t("projects.aapke_action_ka_intezaar")}</span>
              <span style={{background:C.a,color:"white",fontSize:9,fontWeight:800,padding:"1px 6px",borderRadius:10}}>{pendingShown.length}</span>
            </div>
            {actErr&&<div style={{margin:"0 2px 6px",padding:"7px 10px",background:C.rl,border:`1px solid ${C.r}44`,borderRadius:8,fontSize:11,color:C.r}}>{actErr}</div>}
            {pendingShown.map(it=>{
              const id=reqIdOf(it);
              const busy=acting[id];
              const amt=it.amount?`₹${Number(it.amount).toLocaleString("en-IN")}`:"";
              const who=it.party_name||it.vendor_name||it.submitted_by_name||"";
              return(
                <div key={"pend-"+id} style={{background:C.w,borderRadius:12,marginBottom:8,border:`1px solid ${C.a}55`,borderLeft:`3px solid ${C.a}`,boxShadow:"0 1px 6px rgba(0,0,0,0.06)",overflow:"hidden"}}>
                  <div style={{padding:"10px 12px 8px"}}>
                    <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}>
                      <span style={{background:"#FFF8E1",color:C.a,fontSize:9,fontWeight:800,padding:"2px 7px",borderRadius:20,whiteSpace:"nowrap"}}>{it.module||t("common.approval")}</span>
                      {it.ref_no&&<span style={{fontSize:10,color:C.tl}}>{it.ref_no}</span>}
                      <div style={{flex:1}}/>
                      {amt&&<span style={{fontSize:12.5,fontWeight:800,color:C.t}}>{amt}</span>}
                    </div>
                    <div style={{fontSize:12.5,fontWeight:600,color:C.t,lineHeight:1.4}}>{it.title||t("projects.approval_request")}</div>
                    <div style={{fontSize:10.5,color:C.tl,marginTop:2}}>
                      📍 {it.project_name||"—"}{who?` · ${who}`:""}
                    </div>
                    {it.module==="Entry Edit"&&it.notes&&(
                      <div style={{fontSize:11,color:C.tl,marginTop:5,lineHeight:1.5,whiteSpace:"pre-line",wordBreak:"break-word"}}>{it.notes}</div>
                    )}
                  </div>
                  {rejectId===id?(
                    <div style={{padding:"0 12px 10px",display:"flex",gap:6}}>
                      <input autoFocus value={rejectNote} onChange={e=>setRejectNote(e.target.value)}
                        placeholder={t("projects.reject_ka_reason")}
                        style={{flex:1,height:30,padding:"0 9px",borderRadius:7,border:`1.5px solid ${C.r}66`,fontSize:11.5,outline:"none",fontFamily:"inherit"}}/>
                      <button onClick={()=>decide(it,"reject",rejectNote)} disabled={!!busy}
                        style={{height:30,padding:"0 11px",borderRadius:7,border:"none",background:C.r,color:"white",fontSize:11.5,fontWeight:700,cursor:busy?"not-allowed":"pointer",fontFamily:"inherit",whiteSpace:"nowrap"}}>
                        {busy==="rejecting"?"...":t("common.confirm")}
                      </button>
                      <button onClick={()=>{setRejectId(null);setRejectNote("");}}
                        style={{height:30,padding:"0 9px",borderRadius:7,border:`1px solid ${C.b}`,background:C.w,color:C.tl,fontSize:11.5,cursor:"pointer",fontFamily:"inherit"}}>✕</button>
                    </div>
                  ):(
                    <div style={{padding:"0 12px 10px",display:"flex",gap:6,alignItems:"center"}}>
                      <button onClick={()=>decide(it,"approve")} disabled={!!busy}
                        style={{height:30,padding:"0 14px",borderRadius:7,border:"none",background:C.g,color:"white",fontSize:11.5,fontWeight:700,cursor:busy?"not-allowed":"pointer",fontFamily:"inherit",opacity:busy?0.6:1}}>
                        {busy==="approving"?"...":t("common.approve")}
                      </button>
                      <button onClick={()=>setRejectId(id)} disabled={!!busy}
                        style={{height:30,padding:"0 12px",borderRadius:7,border:`1.5px solid ${C.r}66`,background:C.w,color:C.r,fontSize:11.5,fontWeight:700,cursor:busy?"not-allowed":"pointer",fontFamily:"inherit"}}>
                       {t("common.reject_2")}
                      </button>
                      <div style={{flex:1}}/>
                      <button data-testid="pulse-full-details" onClick={()=>(it.project_id&&onSelectProject)?goTo(it.project_id,it.project_name,approvalTab(it)):setDetId(d=>d===id?null:id)}
                        style={{height:30,padding:"0 10px",borderRadius:7,border:`1px solid ${C.b}`,background:detId===id?C.bl:C.w,color:C.p,fontSize:11,fontWeight:600,cursor:"pointer",fontFamily:"inherit",whiteSpace:"nowrap"}}>
                       {detId===id?t("pulse_ad.hide"):t("projects.poora_dekhein")}
                      </button>
                    </div>
                  )}
                  {detId===id&&(
                    <div data-testid="pulse-appr-details" style={{borderTop:`1px solid ${C.b}`,padding:"9px 12px 10px",background:"#F8FAFC"}}>
                      {[
                        [t("pulse_ad.d_module"),it.module||""],
                        [t("pulse_ad.d_ref"),it.ref_no||""],
                        [t("pulse_ad.d_amount"),amt],
                        [t("pulse_ad.d_project"),it.project_name||t("pulse_ad.company_level")],
                        [t("pulse_ad.d_by"),it.submitted_by_name||who||""],
                        [t("pulse_ad.d_when"),it.created_at?new Date(it.created_at).toLocaleString("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):""],
                        [t("pulse_ad.d_level"),it.max_level?t("pulse_ad.level_n",{cur:it.current_level||1,max:it.max_level}):""],
                        [t("pulse_ad.d_note"),it.module==="Entry Edit"?"":(it.notes||it.description||"")],
                      ].filter(([,v])=>v!==""&&v!=null).map(([k,v])=>(
                        <div key={k} style={{display:"flex",gap:8,fontSize:11.5,lineHeight:1.5,marginBottom:2}}>
                          <span style={{color:C.tl,minWidth:92,flexShrink:0}}>{k}</span>
                          <span style={{color:C.t,fontWeight:600,whiteSpace:"pre-line",wordBreak:"break-word"}}>{v}</span>
                        </div>
                      ))}
                      {onOpenApprovals&&(
                        <button onClick={()=>onOpenApprovals(it._source==="material_request"||it._source==="purchase_order"||isPlantOrder(it)?"materials":"approvals")}
                          style={{marginTop:7,height:28,padding:"0 11px",borderRadius:7,border:`1px solid ${C.p}55`,background:C.w,color:C.p,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                          {t("pulse_ad.open_approvals")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div style={{height:1,background:C.b,margin:"2px 4px 10px"}}/>
          </div>
        )}
        {loading?(
          <div style={{textAlign:"center",padding:"50px 0",color:C.tl}}>
            <div style={{width:24,height:24,border:"3px solid "+C.b,borderTopColor:C.p,borderRadius:"50%",animation:"spin .7s linear infinite",margin:"0 auto 12px"}}/>
           {t("projects.loading_feed")}
          </div>
        ):filtered.length===0?(
          <div style={{textAlign:"center",padding:"50px 0",color:C.tl,fontSize:13}}>
            <div style={{fontSize:36,marginBottom:10}}>📡</div>
           {taskSel?t("pulse_chat.task_par_update_nahi",{task:taskSel.name}):t("projects.no_activities_yet")}
            {!taskSel&&<div style={{fontSize:11,marginTop:4,color:C.tl+"99"}}>{t("projects.activities_from_your_projects_will_appear")}</div>}
          </div>
        ):filtered.map((f,idx)=>{
          const tm=tagMeta[f.feed_type]||{c:C.tl,b:C.b,icon:"📌",label:f.feed_type};
          const ac=getAC(f.user_name||"U");
          const initials=(f.user_name||"U").split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase();
          const time=timeAgo(f.activity_date||f.created_at);
          const amt=f.amount?`₹${Number(f.amount).toLocaleString("en-IN")}`:"";

          const tab=pulseTab(f);
          const canGo=!!(f.project_id&&onSelectProject);
          return(
            <div key={`${f.feed_type}-${f.id}-${idx}`}
              onClick={canGo?()=>goTo(f.project_id,f.project_name,tab):undefined}
              title={canGo?`${f.project_name} → ${tab==="overview"?"Overview":tab} kholein`:undefined}
              style={{background:C.w,borderRadius:12,marginBottom:8,overflow:"hidden",boxShadow:"0 1px 6px rgba(0,0,0,0.06)",border:`1px solid ${C.b}`,cursor:canGo?"pointer":"default",transition:"box-shadow .12s, border-color .12s"}}
              onMouseEnter={canGo?e=>{e.currentTarget.style.boxShadow=`0 2px 10px ${C.p}22`;e.currentTarget.style.borderColor=`${C.p}55`;}:undefined}
              onMouseLeave={canGo?e=>{e.currentTarget.style.boxShadow="0 1px 6px rgba(0,0,0,0.06)";e.currentTarget.style.borderColor=C.b;}:undefined}>
              {/* User header */}
              <div style={{display:"flex",alignItems:"center",gap:9,padding:"10px 12px 7px"}}>
                <div style={{width:36,height:36,borderRadius:"50%",background:`linear-gradient(135deg,${ac},${ac}99)`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700,color:"white",flexShrink:0,boxShadow:`0 0 0 2px ${ac}33`}}>{initials}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:12,fontWeight:700,color:C.t}}>{f.user_name}</div>
                  <div style={{fontSize:10,color:C.tl,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>📍 {f.project_name} · {time}</div>
                </div>
                <span style={{background:tm.b,color:tm.c,fontSize:9,fontWeight:700,padding:"2px 7px",borderRadius:20,textTransform:"capitalize",whiteSpace:"nowrap",flexShrink:0}}>{tm.label}</span>
              </div>

              {/* Photo if available */}
              {f.photo_url&&(
                <img src={cld(f.photo_url, "card")} alt="site" style={{width:"100%",height:180,objectFit:"cover",display:"block"}}
                  onError={e=>{e.target.style.display="none";}}/>
              )}

              {/* Type-specific banner */}
              {!f.photo_url&&f.feed_type==="approval"&&(
                <div style={{margin:"0 12px 6px",background:C.tealL,borderRadius:8,padding:"8px 11px",borderLeft:`3px solid ${C.teal}`,display:"flex",gap:7,alignItems:"center"}}>
                  <IcChk size={13} color={C.teal}/><span style={{fontSize:11.5,color:C.teal,fontWeight:500}}>{f.feed_status==="Rejected"?t("common.rejected"):t("common.approved")}{amt?` — ${amt}`:""}</span>
                </div>
              )}
              {!f.photo_url&&f.feed_type==="material"&&(
                <div style={{margin:"0 12px 6px",background:C.bl,borderRadius:8,padding:"8px 11px",borderLeft:`3px solid ${C.p}`,display:"flex",gap:7,alignItems:"center"}}>
                  <span style={{fontSize:16}}>📦</span><span style={{fontSize:11.5,color:C.p,fontWeight:500}}>{t("projects.material_receivedamt", { amt: amt?` — ${amt}`:"" })}</span>
                </div>
              )}
              {!f.photo_url&&f.feed_type==="payment"&&(
                <div style={{margin:"0 12px 6px",background:C.ol,borderRadius:8,padding:"8px 11px",borderLeft:`3px solid ${C.o}`,display:"flex",gap:7,alignItems:"center"}}>
                  <span style={{fontSize:16}}>💰</span><span style={{fontSize:11.5,color:C.o,fontWeight:500}}>{f.feed_status}{amt?` — ${amt}`:""}</span>
                </div>
              )}
              {!f.photo_url&&f.feed_type==="progress"&&(
                <div style={{margin:"0 12px 6px",background:C.gl,borderRadius:8,padding:"8px 11px",borderLeft:`3px solid ${C.g}`,display:"flex",gap:7,alignItems:"center"}}>
                  <span style={{fontSize:16}}>🏗️</span><span style={{fontSize:11.5,color:C.g,fontWeight:500}}>{t("projects.stage_completed")}</span>
                </div>
              )}
              {!f.photo_url&&f.feed_type==="material_request"&&(
                <div style={{margin:"0 12px 6px",background:"#ECFEFF",borderRadius:8,padding:"8px 11px",borderLeft:"3px solid #0891B2",display:"flex",gap:7,alignItems:"center"}}>
                  <span style={{fontSize:16}}>📋</span><span style={{fontSize:11.5,color:"#0891B2",fontWeight:500}}>{f.feed_status}{amt?` — ${amt}`:""}</span>
                </div>
              )}
              {/* Trip (27 Oct 2026) — "Raste me" / "Poori"; photo ho tab bhi */}
              {f.feed_type==="trip"&&f.feed_status&&(
                <div style={{margin:"0 12px 6px",background:"#FFEDD5",borderRadius:8,padding:"8px 11px",borderLeft:"3px solid #9A3412",display:"flex",gap:7,alignItems:"center"}}>
                  <span style={{fontSize:16}}>🚚</span><span style={{fontSize:11.5,color:"#9A3412",fontWeight:500}}>{f.feed_status}</span>
                </div>
              )}

              {/* Task ka rasta — pehle hisse par click = us project + main task ki feed */}
              {f.task_path&&(()=>{ const segs=String(f.task_path).split(" › "); return (
                <div style={{padding:"5px 12px 0",fontSize:11,color:C.tl,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                  <button onClick={e=>{ e.stopPropagation(); pickSite(f.project_name,f.project_id,{id:f.main_task_id,name:f.main_task_name}); }}
                    style={{background:"none",border:"none",padding:0,font:"inherit",fontWeight:700,color:C.p,cursor:"pointer"}}>{segs[0]}</button>
                  {segs.length>1?" › "+segs.slice(1).join(" › "):""}
                </div>); })()}
              {/* Caption */}
              <div style={{padding:"5px 12px 4px"}}><span style={{fontSize:12,color:C.t,lineHeight:1.45}}><strong>{f.user_name}</strong> {f.text}</span></div>
              {f.progress_line&&<div style={{padding:"0 12px 3px",fontSize:11,color:C.tl}}>{f.progress_line}</div>}
              {f.materials_line&&<div style={{padding:"0 12px 3px",fontSize:11,color:C.tl}}>{f.materials_line}</div>}

              {/* Footer */}
              <div style={{padding:"5px 12px 6px",display:"flex",alignItems:"center",gap:6}}>
                <span style={{fontSize:10,color:C.tl,fontStyle:"italic"}}>{f.module}</span>
                <div style={{flex:1}}/>
                <span style={{fontSize:9.5,color:C.tl}}>{time}</span>
                {canGo&&<span style={{fontSize:10,color:C.p,fontWeight:700}}>→</span>}
              </div>
              {(f.links||[]).length>0&&(
                <div style={{display:"flex",gap:5,flexWrap:"wrap",padding:"0 12px 6px"}}>
                  {f.links.map((l,i)=><span key={i} style={{fontSize:10,fontWeight:700,color:C.p,background:C.bl,padding:"2px 7px",borderRadius:9}}>{l.kind==="issue"?t("pulse_chat.link_issue",{n:l.target_id}):t("pulse_chat.link_todo")}{l.title?": "+String(l.title).slice(0,40):""}</span>)}
                </div>
              )}
              {/* Dekh liya · Comment · Issue · To-do · WhatsApp (12 Oct 2026) — card ka click rokte hain */}
              {(()=>{ const k=refKey(f); const seen=!!f.seen_by_me; const th=threads[k];
                const ab={height:30,padding:"0 8px",border:"none",background:"none",display:"inline-flex",alignItems:"center",gap:4,fontSize:11,fontWeight:600,cursor:"pointer",fontFamily:"inherit",color:C.tl};
                return (<div onClick={e=>e.stopPropagation()} style={{borderTop:`1px solid ${C.b}`,background:"#FAFAF8"}}>
                  <div style={{display:"flex",alignItems:"center",gap:2,padding:"0 4px",flexWrap:"wrap"}}>
                    <button onClick={()=>toggleSeen(f)} title={t("pulse_chat.dekh_liya")} style={{...ab,color:seen?C.g:C.tl}}>✓ {seen?t("pulse_chat.dekh_liya_by",{who:(f.seen_by||[]).slice(0,2).join(", ")||t("pulse_chat.aap")}):t("pulse_chat.dekh_liya")}{!seen&&f.seen_count>0?" · "+f.seen_count:""}</button>
                    <button onClick={()=>toggleThread(f)} style={{...ab,color:openKey===k?C.p:C.tl}}>💬 {f.comment_count>0?t("pulse_chat.comment_n",{n:f.comment_count}):t("pulse_chat.comment")}</button>
                    <div style={{flex:1}}/>
                    <button onClick={()=>startSheet("issue",f)} title={t("pulse_chat.issue_banao")} style={ab}>⚠ {t("pulse_chat.issue")}</button>
                    <button onClick={()=>startSheet("todo",f)} title={t("pulse_chat.todo_banao")} style={ab}>☑ {t("pulse_chat.todo")}</button>
                    <button onClick={()=>share(f)} title={t("pulse_chat.wa_bhejo")} aria-label={t("pulse_chat.wa_bhejo")} style={{...ab,color:C.g}}>⤴</button>
                  </div>
                  {openKey===k&&(
                    <div style={{padding:"4px 12px 10px",display:"flex",flexDirection:"column",gap:4}}>
                      {th&&th.loading&&<div style={{fontSize:11,color:C.tl}}>{t("pulse_chat.loading_comments")}</div>}
                      {th&&!th.loading&&th.list.length===0&&<div style={{fontSize:11,color:C.tl}}>{t("pulse_chat.koi_comment_nahi")}</div>}
                      {(th?th.list:[]).map(c=>{ const mine=Number(c.user_id)===Number(me.id); return (
                        <div key={c.id} style={{display:"flex",justifyContent:mine?"flex-end":"flex-start"}}>
                          <div style={{maxWidth:"88%",background:mine?"#E4E6FA":C.w,border:`1px solid ${mine?"#C7CBF2":C.b}`,borderRadius:9,padding:"5px 9px"}}>
                            <div style={{fontSize:10,fontWeight:700,color:C.tl}}>{mine?t("pulse_chat.aap"):(c.user_name||t("pulse_chat.team"))} · {timeAgo(c.created_at)}</div>
                            <div style={{fontSize:12,color:C.t,lineHeight:1.4,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{c.text}</div>
                          </div>
                        </div>); })}
                      <div style={{display:"flex",gap:6,alignItems:"center",marginTop:2}}>
                        <input value={draftC} onChange={e=>setDraftC(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter")sendComment(f); }} placeholder={t("pulse_chat.jawab_likho")}
                          style={{flex:1,minWidth:0,height:30,borderRadius:15,border:`1px solid ${C.b}`,padding:"0 10px",fontSize:12,fontFamily:"inherit",outline:"none",color:C.t,background:C.w}}/>
                        <button onClick={()=>sendComment(f)} disabled={sending} style={{height:30,padding:"0 12px",borderRadius:15,border:"none",background:C.p,color:"#fff",fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit",opacity:sending?.6:1}}>{t("pulse_chat.bhejo")}</button>
                      </div>
                    </div>
                  )}
                </div>); })()}
            </div>
          );
        })}
      </div>

      <div style={{padding:"10px 12px",background:C.w,borderTop:`1px solid ${C.b}`,borderRadius:"0 0 0 16px"}}>
        <div style={{display:"flex",gap:8,alignItems:"center",justifyContent:"center"}}>
          <div style={{width:6,height:6,borderRadius:"50%",background:C.g,animation:"livePulse 1.5s infinite"}}/>
          <span style={{fontSize:11,color:C.tl,fontWeight:500}}>{t("projects.real_time_feed_from_all_projects")}</span>
        </div>
      </div>
      {toast&&<div style={{position:"absolute",left:12,right:12,bottom:52,display:"flex",justifyContent:"center",pointerEvents:"none"}}><span style={{background:"#1F1F23",color:"#fff",fontSize:11.5,fontWeight:600,padding:"7px 12px",borderRadius:9}}>{toast}</span></div>}
      {/* Issue / To-do ki chhoti sheet — khabar se (12 Oct 2026) */}
      {sheet&&(
        <div onClick={()=>!sheetBusy&&setSheet(null)} style={{position:"absolute",inset:0,background:"rgba(15,23,42,.35)",display:"flex",alignItems:"flex-end",zIndex:5}}>
          <div onClick={e=>e.stopPropagation()} style={{width:"100%",background:C.w,borderRadius:"14px 14px 0 16px",padding:"12px 14px 14px",display:"flex",flexDirection:"column",gap:8,boxSizing:"border-box"}}>
            <div style={{fontSize:13.5,fontWeight:800,color:C.t}}>{sheet.kind==="issue"?t("pulse_chat.issue_banao"):t("pulse_chat.todo_banao")}</div>
            <div style={{fontSize:11,color:C.tl,background:C.bg,borderRadius:7,padding:"5px 9px",borderLeft:`3px solid ${C.p}`,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t("pulse_chat.is_khabar_se")}: {sheet.item.text}</div>
            {/* Title + project khabar se — chhote akshar me (27 Oct 2026); likhne ki jagah Description */}
            <div style={{fontSize:11,color:C.tl,lineHeight:1.5}}>
              <div style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t("pulse_chat.title")}: <span style={{color:C.t}}>{sheet.title}</span></div>
              <div>{t("pulse_chat.project")}: <strong style={{color:C.t}}>{sheet.item.project_name||"—"}</strong>{(sheet.item.photo_url||(sheet.item.photos||[]).length)?" · "+t("pulse_chat.photo_saath"):""}</div>
            </div>
            <label style={{fontSize:10.5,fontWeight:700,color:C.tl}}>{t("pulse_chat.desc_label")}</label>
            <textarea value={sheet.desc||""} onChange={e=>setSheet({...sheet,desc:e.target.value})} maxLength={2000} rows={3} placeholder={t("pulse_chat.desc_ph")} style={{borderRadius:8,border:`1.5px solid ${C.b}`,padding:"8px 10px",fontSize:12.5,fontFamily:"inherit",color:C.t,resize:"vertical",lineHeight:1.45}}/>
            {sheetErr&&<div style={{fontSize:11,color:C.r}}>{sheetErr}</div>}
            <div style={{display:"flex",gap:8}}>
              <button onClick={()=>setSheet(null)} disabled={sheetBusy} style={{flex:1,height:36,borderRadius:8,border:`1px solid ${C.b}`,background:C.w,color:C.t,fontSize:12.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}>{t("common.cancel")}</button>
              <button onClick={createFromSheet} disabled={sheetBusy} style={{flex:1,height:36,borderRadius:8,border:"none",background:C.p,color:"#fff",fontSize:12.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit",opacity:sheetBusy?.6:1}}>{sheet.kind==="issue"?t("pulse_chat.issue_banao"):t("pulse_chat.todo_banao")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  </>);
}

// ── DUPLICATE MODAL ───────────────────────────────────────────────────

function NewProjectModal({onClose,onCreated}){
  const _pu = (() => { try { return JSON.parse(localStorage.getItem("gb_user")) || {}; } catch { return {}; } })();
  const _pd = _pu.company_domain || "construction_individual";
  const isSolarCompany = ["surya_ghar","surya_ghar_plus","solar_commercial"].includes(_pd);
  const isBoth = false; // reserved for future hybrid domains

  const [step, setStep] = useState(1); // Solar: step 1 = basic, step 2 = consumer docs
  const [projType, setProjType] = useState(isSolarCompany ? "solar_epc" : "construction");
  const isSolar = projType === "solar_epc";

  const [form, setForm] = useState({
    // Common
    name:"", phone:"", city:"Raipur",
    // FK fields — mandatory for construction projects.
    cityId:"", constructionTypeId:"",
    // Solar specific
    address:"", system_kw:"3", install_type:"residential",
    bp_number:"", aadhaar_no:"", pan_no:"",
    bank_name:"", bank_account:"", ifsc:"",
    // Construction specific
    client_name:"", type:"residential", boq_value:"", start_date:"", end_date:"",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const setF = (k,v) => setForm(p=>({...p,[k]:v}));

  // ── Library lookups for City + Construction Type dropdowns ─────
  // Construction projects MUST set city_id + construction_type_id so
  // the Estimate Builder can resolve the correct rate package later.
  const [libCities, setLibCities] = useState([]);
  const [libCTypes, setLibCTypes] = useState([]);
  useEffect(() => {
    if (isSolar) return;
    (async () => {
      try {
        const [cr, tr] = await Promise.all([
          api.get("/library/cities"),
          api.get("/library/construction-types"),
        ]);
        if (cr?.success) setLibCities(cr.data || []);
        if (tr?.success) setLibCTypes(tr.data || []);
      } catch (_) {}
    })();
  }, [isSolar]);

  const pickType = (tid) => {
    const t = libCTypes.find(x => String(x.id) === String(tid));
    setForm(p => ({ ...p, constructionTypeId: tid || "", type: (t?.name || "").toLowerCase() }));
  };

  const inp = (label, key, ph, type="text", full=false) => (
    <div style={{gridColumn:full?"1/3":"auto"}}>
      <label style={{fontSize:10.5,fontWeight:600,color:T.t3,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:".5px"}}>{label}</label>
      <input type={type} value={form[key]} onChange={e=>setF(key,e.target.value)} placeholder={ph||""}
        style={{width:"100%",padding:"9px 12px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:13,color:T.t1,background:T.bg,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
        onFocus={e=>e.target.style.borderColor=isSolar?"#E65100":T.blu}
        onBlur={e=>e.target.style.borderColor=T.b1}/>
    </div>
  );

  const sel = (label, key, opts, full=false) => (
    <div style={{gridColumn:full?"1/3":"auto"}}>
      <label style={{fontSize:10.5,fontWeight:600,color:T.t3,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:".5px"}}>{label}</label>
      <SearchSelect value={form[key]}
        options={opts.map(o=>({key:String(o.v||o),label:o.l||(typeof o==="string"?o.charAt(0).toUpperCase()+o.slice(1):String(o))}))}
        onChange={v=>setF(key,v)} placeholder={`Select ${label.toLowerCase()}...`}/>
    </div>
  );

  const handleCreate = async () => {
    if (!form.name.trim()) return setError(t("master_library.name_required"));
    if (isSolar && !form.address.trim()) return setError(t("projects.address_required"));
    // For construction projects, City + Type are mandatory (FK enforced on backend too)
    if (!isSolar && !form.cityId) return setError(t("projects.city_is_required"));
    if (!isSolar && !form.constructionTypeId) return setError(t("projects.construction_type_is_required"));
    setLoading(true); setError("");
    try {
      const projectName = isSolar
        ? `${form.name.trim()} — ${form.system_kw}kW Solar`
        : form.name.trim();

      // Step 1: Create project
      const res = await api.post("/projects", {
        name: projectName,
        client_name: isSolar ? form.name.trim() : form.client_name.trim(),
        client_phone: form.phone,
        city: form.city,
        cityId: !isSolar ? Number(form.cityId) || null : null,
        constructionTypeId: !isSolar ? Number(form.constructionTypeId) || null : null,
        site_address: isSolar ? form.address : "",
        type: isSolar ? form.install_type : form.type,
        project_type: isSolar ? "solar_epc" : "construction",
        status: "not_started",
        boq_value: Number(form.boq_value)||0,
        start_date: form.start_date||null,
        end_date: form.end_date||null,
      });

      if (!res.success || !res.data)
        return setError(res.message || "Failed to create project");

      const pid = res.data.id;

      if (isSolar) {
        // Step 2: Init stages (19 stages + 9 photo steps)
        await api.post(`/solar/projects/${pid}/init`, {});

        // Step 3: Save consumer details
        await api.put(`/solar/projects/${pid}`, {
          consumer_name: form.name.trim(),
          consumer_address: form.address,
          consumer_phone: form.phone,
          system_kw: parseFloat(form.system_kw) || 3,
          system_type: form.install_type,
          bp_number: form.bp_number || undefined,
        });
      }

      apiCache.invalidate("projects");
      onCreated(mapProject(res.data));
      onClose();
    } catch(err) {
      setError(t("projects.server_error_try_again"));
    }
    setLoading(false);
  };

  // ── Header config ───────────────────────────────────────────────
  const hdr = isSolar
    ? {grad:"linear-gradient(135deg,#E65100,#FF8F00)", icon:"☀️", title:t("projects.new_solar_epc_project"), sub:t("projects.consumer_details_aur_system_info")}
    : {grad:`linear-gradient(135deg,${T.blu},#1D4ED8)`,  icon:"🏗️", title:t("projects.new_project"),           sub:t("projects.add_a_new_construction_project")};

  return (<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:998}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:500,background:T.surface,borderRadius:14,boxShadow:"0 20px 60px rgba(0,0,0,.25)",zIndex:999,overflow:"hidden"}}>

      {/* Header */}
      <div style={{padding:"16px 20px",background:hdr.grad,color:"white"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:34,height:34,borderRadius:9,background:"rgba(255,255,255,0.18)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>{hdr.icon}</div>
            <div>
              <div style={{fontSize:15,fontWeight:700}}>{hdr.title}</div>
              <div style={{fontSize:11,opacity:0.7}}>{hdr.sub}</div>
            </div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"white",opacity:0.7}}><IcX size={18}/></button>
        </div>
      </div>

      {/* Module toggle — only for 'both' companies */}
      {isBoth && (
        <div style={{display:"flex",gap:6,padding:"12px 20px 0",background:T.surface}}>
          {[{id:"construction",l:t("projects.construction"),c:T.blu},{id:"solar_epc",l:t("projects.solar_epc"),c:"#E65100"}].map(opt=>(
            <button key={opt.id} onClick={()=>{setProjType(opt.id);setStep(1);setError("");}}
              style={{flex:1,padding:"8px",borderRadius:8,border:`2px solid ${projType===opt.id?opt.c:T.b1}`,background:projType===opt.id?opt.c+"15":"white",color:projType===opt.id?opt.c:T.t3,fontSize:12.5,fontWeight:projType===opt.id?700:400,cursor:"pointer",transition:"all .15s"}}>
              {opt.l}
            </button>
          ))}
        </div>
      )}

      {/* Step indicator — Solar only */}
      {isSolar && (
        <div style={{display:"flex",alignItems:"center",padding:"10px 20px 0",gap:6}}>
          {["Consumer Info","Document Details"].map((s,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:6,flex:i<1?1:"auto"}}>
              <div style={{width:22,height:22,borderRadius:"50%",background:step>i?"#E65100":step===i+1?"#FF8F00":T.b1,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:700,color:step>i||step===i+1?"white":T.t4,flexShrink:0}}>
                {step>i+1?"✓":i+1}
              </div>
              <span style={{fontSize:11,fontWeight:step===i+1?700:400,color:step===i+1?"#E65100":step>i+1?T.grn:T.t4,whiteSpace:"nowrap"}}>{s}</span>
              {i<1&&<div style={{flex:1,height:2,background:step>1?"#E65100":T.b1,borderRadius:2,margin:"0 4px"}}/>}
            </div>
          ))}
        </div>
      )}

      {/* Form body */}
      <div style={{padding:"14px 20px 10px",maxHeight:"62vh",overflowY:"auto"}}>
        {error && <div style={{background:T.redL,color:T.red,padding:"8px 12px",borderRadius:7,fontSize:12,marginBottom:10,border:`1px solid ${T.redM}`}}>{error}</div>}

        {/* ── SOLAR STEP 1: Consumer Info ── */}
        {isSolar && step===1 && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            {inp("Consumer Name *",    "name",         "e.g. Ramesh Kumar",         "text", true)}
            {inp("Mobile Number",      "phone",        "e.g. 9876543210")}
            {inp("City",               "city",         "City")}
            {sel("System Size",        "system_kw",    ["1","2","3","4","5","6","7","8","9","10"].map(v=>({v,l:v+" kW"})))}
            {sel("Installation Type",  "install_type", [{v:"residential",l:t("crm.residential")},{v:"commercial",l:t("crm.commercial")}], false)}
            {inp("Full Site Address *", "address",      "House no., Street, Area, District, Pin", "text", true)}
            {inp("BP Number (Ele Bill)","bp_number",    "e.g. 1008863630")}
          </div>
        )}

        {/* ── SOLAR STEP 2: Document Details ── */}
        {isSolar && step===2 && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div style={{gridColumn:"1/3",background:"#FFF8E1",borderRadius:8,padding:"9px 12px",border:"1px solid #FFD54F",fontSize:11.5,color:"#E65100"}}>
             {t("projects.actual_documents_files_tab_mein_upload")}
            </div>
            {inp("Aadhaar Number",   "aadhaar_no",   "12-digit Aadhaar")}
            {inp("PAN Number",       "pan_no",        "e.g. ABCDE1234F")}
            {inp("Bank Name",        "bank_name",     "e.g. SBI, PNB, HDFC")}
            {inp("Bank Account No.", "bank_account",  "Account number")}
            {inp("IFSC Code",        "ifsc",          "e.g. PUNB0053610")}
          </div>
        )}

        {/* ── CONSTRUCTION form ── */}
        {!isSolar && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div style={{gridColumn:"1/3"}}>
              <label style={{fontSize:10.5,fontWeight:600,color:T.t3,display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:".5px"}}>{t("common.project_name")}</label>
              <input value={form.name} onChange={e=>setF("name",e.target.value)} placeholder={t("projects.e_g_sharma_residence")}
                style={{width:"100%",padding:"9px 12px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:13,color:T.t1,background:T.bg,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
            </div>
            {inp("Client Name",  "client_name", "Client full name")}
            {/* City * — library-backed dropdown, mandatory */}
            <div>
              <label style={{fontSize:10.5,fontWeight:600,color:form.cityId?T.t3:"#DC2626",display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:".5px"}}>{t("common.city_2")}</label>
              {/* "+ New" yahin — warna khaali Library wali company me naya
                  project banana hi atak jaata tha (city zaroori hai). */}
              <CityPicker value={form.cityId} cities={libCities} setCities={setLibCities}
                onChange={(id, c) => setForm(p => ({ ...p, cityId: id || "", city: c?.name || "" }))}
                selectStyle={{width:"100%",padding:"9px 12px",borderRadius:7,
                        border:`1.5px solid ${form.cityId?T.b1:"#FCA5A5"}`,
                        background: form.cityId?T.bg:"#FEF2F2",
                        fontSize:13, color:T.t1, outline:"none", boxSizing:"border-box", fontFamily:"inherit"}}/>
            </div>
            {/* Type * — library-backed dropdown, mandatory */}
            <div>
              <label style={{fontSize:10.5,fontWeight:600,color:form.constructionTypeId?T.t3:"#DC2626",display:"block",marginBottom:4,textTransform:"uppercase",letterSpacing:".5px"}}>{t("projects.type")}</label>
              <PickSelect value={form.constructionTypeId} onChange={e => pickType(e.target.value)}
                style={{width:"100%",padding:"9px 12px",borderRadius:7,
                        border:`1.5px solid ${form.constructionTypeId?T.b1:"#FCA5A5"}`,
                        background: form.constructionTypeId?T.bg:"#FEF2F2",
                        fontSize:13, color:T.t1, outline:"none", boxSizing:"border-box", fontFamily:"inherit"}}>
                <option value="">{t("common.select_type")}</option>
                {libCTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </PickSelect>
            </div>
            {inp("BOQ Value (₹)","boq_value",    "e.g. 5000000", "number")}
            {inp("Start Date",   "start_date",   "", "date")}
            {inp("End Date",     "end_date",     "", "date")}
            {(!form.cityId || !form.constructionTypeId) && (
              <div style={{gridColumn:"1/3",padding:"8px 11px",background:"#FEF2F2",border:"1px solid #FECACA",borderRadius:6,fontSize:11.5,color:"#991B1B"}}>
               {t("projects.city_type_required_so_the_estimate")}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{padding:"12px 20px",borderTop:`1px solid ${T.b1}`,display:"flex",justifyContent:"flex-end",gap:10}}>
        {isSolar && step===2
          ? <button onClick={()=>setStep(1)} style={{padding:"9px 16px",borderRadius:7,border:`1px solid ${T.b1}`,background:"none",fontSize:13,color:T.t2,cursor:"pointer",fontFamily:"inherit"}}>{t("common.back_2")}</button>
          : <button onClick={onClose} style={{padding:"9px 16px",borderRadius:7,border:`1px solid ${T.b1}`,background:"none",fontSize:13,color:T.t2,cursor:"pointer",fontFamily:"inherit"}}>{t("common.cancel")}</button>
        }
        {isSolar && step===1
          ? <button onClick={()=>{if(!form.name.trim()||!form.address.trim())return setError(t("projects.name_aur_address_required"));setError("");setStep(2);}}
              style={{padding:"9px 22px",borderRadius:7,border:"none",background:"linear-gradient(135deg,#E65100,#FF8F00)",color:"white",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}>
             {t("projects.next_document_details")}
            </button>
          : <button onClick={handleCreate} disabled={loading}
              style={{padding:"9px 22px",borderRadius:7,border:"none",background:loading?T.t4:isSolar?"linear-gradient(135deg,#E65100,#FF8F00)":`linear-gradient(135deg,${T.blu},#1D4ED8)`,color:"white",fontSize:13,fontWeight:600,cursor:loading?"not-allowed":"pointer",fontFamily:"inherit"}}>
              {loading?t("app.creating"):isSolar?t("projects.create_solar_project"):t("projects.create_project")}
            </button>
        }
      </div>
    </div>
  </>);
}

function DuplicateModal({project,onClose,onConfirm}){
  const [step,setStep]=useState(1);const [done,setDone]=useState(false);
  const [form,setForm]=useState({name:`${project.name} — Copy`,city:project.city,boq:project.boq,start:"",end:""});
  const [saving,setSaving]=useState(false);const [error,setError]=useState("");
  const [tasksCopied,setTasksCopied]=useState(null);
  const setF=(k,v)=>setForm(p=>({...p,[k]:v}));
  // Real duplicate: POST /projects/:id/duplicate (copies task tree, resets execution)
  const handleCreate=async()=>{
    if(!form.name.trim()) return setError(t("projects.new_project_name_required"));
    setSaving(true);setError("");
    try{
      const res=await onConfirm({name:form.name.trim(),city:form.city,boq_value:Number(form.boq)||0,start_date:form.start||null,end_date:form.end||null});
      if(res&&res.success){ setTasksCopied(res.tasks_copied??null); setDone(true); setTimeout(onClose,1600); }
      else setError((res&&res.message)||"Duplicate failed");
    }catch(e){ setError(e.message||"Duplicate failed"); }
    setSaving(false);
  };
  return(<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.52)",zIndex:300,backdropFilter:"blur(3px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:C.w,borderRadius:16,width:500,maxWidth:"95vw",zIndex:301,boxShadow:"0 24px 70px rgba(0,0,0,0.32)",overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{background:`linear-gradient(135deg,${C.p},${C.p2})`,padding:"14px 18px",display:"flex",alignItems:"center",gap:10}}>
        <div style={{width:36,height:36,borderRadius:10,background:"rgba(255,255,255,0.18)",display:"flex",alignItems:"center",justifyContent:"center"}}><IcCopy size={17} color="white"/></div>
        <div style={{flex:1}}><div style={{fontSize:14,fontWeight:800,color:"white"}}>{t("finance.duplicate_project")}</div><div style={{fontSize:10.5,color:"rgba(255,255,255,0.72)"}}>{t("projects.tasks_schedule_dependencies_carry_over_automatically")}</div></div>
        <button onClick={onClose} style={{background:"rgba(255,255,255,0.15)",border:"none",cursor:"pointer",color:"white",padding:"5px 7px",borderRadius:7,display:"flex"}}><IcX size={14}/></button>
      </div>
      {/* Steps */}
      <div style={{display:"flex",alignItems:"center",padding:"10px 20px",borderBottom:`1px solid ${C.b}`,background:"#FAFBFF"}}>
        {["Project Details","Review"].map((s,i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",flex:i<1?1:"auto"}}>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <div style={{width:24,height:24,borderRadius:"50%",background:step>i+1?C.g:step===i+1?C.p:C.b,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:700,color:step>=i+1?"white":C.tl,transition:"all 0.3s",flexShrink:0}}>{step>i+1?"✓":i+1}</div>
              <span style={{fontSize:11,fontWeight:step===i+1?700:400,color:step===i+1?C.p:step>i+1?C.g:C.tl,whiteSpace:"nowrap"}}>{s}</span>
            </div>
            {i<1&&<div style={{flex:1,height:2,background:step>i+1?C.g:C.b,margin:"0 10px",borderRadius:2,transition:"background 0.3s"}}/>}
          </div>
        ))}
      </div>
      <div style={{padding:"16px 20px",maxHeight:340,overflowY:"auto"}}>
        {step===1&&<div>
          <div style={{background:C.bg,borderRadius:8,padding:"9px 12px",marginBottom:12,display:"flex",alignItems:"center",gap:8,border:`1px solid ${C.b}`}}>
            <span style={{fontSize:11,color:C.tl}}>{t("finance.copying_from")}</span><strong style={{fontSize:11.5,color:C.t,flex:1}}>{project.name}</strong>
            <span style={{background:C.bl,color:C.p,fontSize:9.5,fontWeight:700,padding:"2px 7px",borderRadius:20}}>{t("finance.template")}</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            {[["New Project Name *",form.name,"name","text",true],["City *",form.city,"city","text",false],["BOQ Value (₹) *",form.boq,"boq","number",false],["Type",project.type,"_type","text",false],["Start Date",form.start,"start","date",false],["End Date",form.end,"end","date",false]].map(([lbl,val,key,type,full])=>(
              <div key={key} style={{gridColumn:full?"1 / -1":"auto"}}>
                <label style={{fontSize:10,fontWeight:700,color:C.tm,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{lbl}</label>
                <input type={type} value={val} onChange={e=>setF(key,e.target.value)} style={{width:"100%",padding:"8px 10px",borderRadius:7,border:`1.5px solid ${C.b}`,fontSize:12.5,color:C.t,background:C.bg,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}} onFocus={e=>e.target.style.borderColor=C.p} onBlur={e=>e.target.style.borderColor=C.b}/>
              </div>
            ))}
          </div>
          <div style={{background:C.gl,borderRadius:8,padding:"8px 12px",fontSize:11,color:C.g,display:"flex",gap:6,marginTop:12}}><span>✅</span><span>{t("projects.saare_tasks_schedule_dependencies_copy_honge")}</span></div>
        </div>}
        {step===2&&(!done
          ?<div>
            <div style={{fontSize:12,fontWeight:700,color:C.t,marginBottom:10}}>{t("finance.review_before_creating")}</div>
            {[["Project Name",form.name],["City",form.city],["BOQ",`₹${Number(form.boq).toLocaleString("en-IN")}`],["Timeline",`${form.start||"TBD"} → ${form.end||"TBD"}`],["Initial Status","Not Started · 0%"],["Carry Over","Tasks · Schedule · Dependencies"]].map(([k,v])=>(
              <div key={k} style={{display:"flex",padding:"7px 0",borderBottom:`1px solid ${C.b}`}}><span style={{width:140,fontSize:11.5,color:C.tl,flexShrink:0}}>{k}</span><span style={{fontSize:11.5,fontWeight:600,color:C.t}}>{v}</span></div>
            ))}
            {error&&<div style={{marginTop:10,background:"#FEF2F2",border:"1px solid #FECACA",borderRadius:7,padding:"8px 11px",fontSize:11.5,color:"#DC2626"}}>{error}</div>}
          </div>
          :<div style={{textAlign:"center",padding:"28px 0"}}><div style={{fontSize:44,marginBottom:10}}>✅</div><div style={{fontSize:15,fontWeight:800,color:C.g}}>{t("finance.project_created")}</div><div style={{fontSize:12,color:C.tl,marginTop:4}}>{form.name} added{tasksCopied!=null?` · ${tasksCopied} tasks copied`:""}.</div></div>
        )}
      </div>
      {!done&&<div style={{padding:"12px 20px",borderTop:`1px solid ${C.b}`,display:"flex",gap:8,background:"#FAFBFF"}}>
        {step>1&&<button onClick={()=>setStep(s=>s-1)} style={{flex:1,padding:"9px",borderRadius:8,border:`1.5px solid ${C.b}`,background:C.bg,fontSize:12,fontWeight:600,color:C.tm,cursor:"pointer"}}>{t("common.back_2")}</button>}
        <button disabled={saving} onClick={step<2?()=>setStep(2):handleCreate} style={{flex:2,padding:"9px",borderRadius:8,background:step===2?`linear-gradient(135deg,${C.g},#388E3C)`:`linear-gradient(135deg,${C.p},${C.p2})`,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:saving?"wait":"pointer",opacity:saving?.7:1}}>
          {step===1?t("finance.next_review"):saving?t("app.creating"):t("finance.create_duplicate")}
        </button>
      </div>}
    </div>
  </>);
}


// ── Map API data to frontend format ──────────────────────────────────
const STATUS_MAP={"ongoing":"Ongoing","completed":"Completed","hold":"Hold","not_started":"Not Started"};
const TYPE_MAP={"residential":"Residential","commercial":"Commercial","industrial":"Industrial"};
const fmtDate=(iso)=>{if(!iso)return"";const d=new Date(iso);const m=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];return`${m[d.getMonth()]} ${d.getFullYear()}`;};
const mapProject=(p)=>({
  id:p.id, name:p.name, client:p.client_name||"", city:p.city||"",
  type:TYPE_MAP[p.type]||p.type||"Residential",
  progress:p.progress_pct||0,
  // Overview ka "Pipeline (MB se)" tile isi se jaanta hai ki site tender
  // wali hai — mapping me chhoot gaya to tile kabhi banta hi nahi.
  tender_id:p.tender_id||null,
  // Tender ka naam bhi saath rakhte hain: ek hi tender ki kai site hoti
  // hain (Sendh, Jhanjh, Riko…), aur card par sirf site ka naam dekh kar
  // yaad nahi aata ki kaam kis tender ka hai.
  tender_no:p.tender_no||"",
  tender_title:p.tender_title||"",
  // Kahin number bolne me chalta hai ("nit/4577"), kahin title ("UGR and
  // Pipeline") — dono jodkar rakhte hain aur jagah kam ho to ... ho jaata
  // hai; poora naam tooltip me rehta hai.
  tender_label:[p.tender_no,p.tender_title].filter(Boolean).join(" · "),
  status:STATUS_MAP[p.status]||p.status||"Not Started",
  boq:parseFloat(p.boq_value)||0,
  // Server ne null bheja = is user ko ye number dikhana mana hai (Budget VIEW /
  // Financial Reports VIEW nahi — 5 Oct 2026). Card par "—".
  boqHidden:p.boq_value===null,
  expenseHidden:(p.spent ?? p.total_expense)===null,
  // spent = server ki live laagat (projectPnl) — Finance P&L wala hi aankda.
  // total_expense ka purana counter bigda hua tha (PRJ-14); purane jawab me
  // spent na ho tabhi wo.
  expense:parseFloat(p.spent ?? p.total_expense)||0,
  pm:p.pm_name||"",
  start:fmtDate(p.start_date),
  end:fmtDate(p.end_date),
  // Overview ka "Days left" asli tareekh se ginta hai — "May 2027" se nahi (PRJ-03).
  end_date:p.end_date||null,
  project_type:p.project_type||"construction",
  _raw:p,
});


// ═══════════════════════════════════════════════════════════════════
// PROJECT SETTINGS MODAL
// ═══════════════════════════════════════════════════════════════════
const STATUS_OPTIONS = ["Not Started","Ongoing","Hold","Completed"];

function ProjectSettingsModal({project, onClose, onUpdated, onDeleted}){
  const [section, setSection] = useState("basic"); // basic | team | clients | status | danger
  // Client logins for this project — these people get the read-only customer
  // portal in the mobile app (progress / site photos / their billing).
  const [clients, setClients] = useState([]);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cBusy, setCBusy] = useState(false);
  const [cErr, setCErr] = useState("");
  const [newPw, setNewPw] = useState(null);   // {phone, password} — shown once
  const loadClients = React.useCallback(() => {
    if(!project?.id) return;
    api.get("/client/projects/"+project.id+"/clients")
      .then(r=>setClients(r&&r.success&&Array.isArray(r.data)?r.data:[]))
      .catch(()=>{});
  },[project?.id]);
  useEffect(()=>{ if(section==="clients") loadClients(); },[section,loadClients]);
  const addClient = async () => {
    setCErr("");
    const phone = cPhone.replace(/\D/g,"").slice(-10);
    if(!cName.trim()) { setCErr("Client ka naam likhein"); return; }
    if(phone.length!==10) { setCErr("10 digit ka mobile number daalein"); return; }
    setCBusy(true);
    const r = await api.post("/client/projects/"+project.id+"/clients",{name:cName.trim(),phone});
    setCBusy(false);
    if(r&&r.success){
      // Password comes back only for a NEW login — an existing client linked
      // to another project already has one.
      setNewPw(r.password?{phone,password:r.password}:null);
      setCName(""); setCPhone(""); loadClients();
    }
    else setCErr((r&&r.message)||"Add nahi hua");
  };
  const removeClient = async (uid) => {
    if(!window.confirm(t("project_detail.is_client_ka_access_hata_dein"))) return;
    await api.del("/client/projects/"+project.id+"/clients/"+uid);
    loadClients();
  };
  // The old password was never stored readably, so "forgot it" is only ever
  // solved by issuing a new one.
  const resetPw = async (uid) => {
    if(!window.confirm(t("project_detail.naya_password_banayein_purana_password_band"))) return;
    setCErr("");
    const r = await api.post("/client/projects/"+project.id+"/clients/"+uid+"/reset-password",{});
    if(r&&r.success) setNewPw({phone:r.data.phone,password:r.password});
    else setCErr((r&&r.message)||"Reset nahi hua");
  };
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState("");

  // City aur Project Type company ki apni Library se aate hain — New Project
  // modal bhi wahi karta hai. Yahan pehle ek jami hui list thi (Raipur/Bhilai…
  // aur Residential/Commercial/Industrial/Interior). Do nuksan the: company ke
  // apne type (Pipe line, Road, ugr & structure) us list me the hi nahi, aur
  // Save karte hi project ka library-link TOOT jaata tha — naam string me chala
  // jaata aur city_id / construction_type_id purane hi pade rehte the, jinse
  // Estimate Builder sahi rate package uthata hai.
  const [libCities, setLibCities] = useState([]);
  const [libCTypes, setLibCTypes] = useState([]);
  useEffect(() => {
    (async () => {
      try {
        const [cr, tr] = await Promise.all([
          api.get("/library/cities"),
          api.get("/library/construction-types"),
        ]);
        if (cr?.success) setLibCities(cr.data || []);
        if (tr?.success) setLibCTypes(tr.data || []);
      } catch (_) {}
    })();
  }, []);

  // Form state
  const [form, setForm] = useState({
    name:         project.name       || "",
    client_name:  project.client     || "",
    city:         project.city       || "",
    cityId:       project._raw?.city_id ? String(project._raw.city_id) : "",
    constructionTypeId: project._raw?.construction_type_id ? String(project._raw.construction_type_id) : "",
    type:         project._raw?.type || project.type || "Residential",
    pm_name:      project.pm         || "",
    start_date:   project._raw?.start_date ? project._raw.start_date.split("T")[0] : "",
    end_date:     project._raw?.end_date   ? project._raw.end_date.split("T")[0]   : "",
    boq_value:    String(project.boq   || ""),
    progress_pct: String(project.progress || ""),
    status:       project._raw?.status || project.status || "Not Started",
  });
  const upd = (k,v) => setForm(p=>({...p,[k]:v}));

  const handleSave = async () => {
    if(!form.name.trim()) return setError(t("project_detail.project_name_required"));
    setSaving(true); setError("");
    try {
      // Reverse map display values → DB values
      const STATUS_R={"Ongoing":"ongoing","Completed":"completed","Hold":"hold","Not Started":"not_started"};
      const payload = {
        name:         form.name,
        client_name:  form.client_name,
        // Sirf library ki id bhejte hain — naam server khud cities /
        // construction_types se uthata hai, taaki dono jagah ek hi sach rahe.
        ...(form.cityId ? { cityId: Number(form.cityId) } : {}),
        ...(form.constructionTypeId ? { constructionTypeId: Number(form.constructionTypeId) } : {}),
        pm_name:      form.pm_name,
        start_date:   form.start_date || null,
        end_date:     form.end_date   || null,
        boq_value:    form.boq_value  ? parseFloat(form.boq_value)  : null,
        progress_pct: form.progress_pct ? parseInt(form.progress_pct) : null,
        status:       STATUS_R[form.status]||form.status,
      };
      const res = await api.put("/projects/"+project.id, payload);
      if(res.success) {
        apiCache.invalidate("projects");
        onUpdated(mapProject(res.data));
        onClose();
      } else {
        setError(res.message || "Save failed");
      }
    } catch(e) { setError(e.message); }
    finally { setSaving(false); }
  };




  const SECTIONS = [
    {id:"basic",  label:t("project_detail.basic_info"),    icon:"M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"},
    {id:"team",   label:t("project_detail.team_roles"),  icon:"M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"},
    {id:"clients",label:t("project_detail.client_access"),  icon:"M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 3a4 4 0 100 8 4 4 0 000-8zM19 8v6M22 11h-6"},
    {id:"status", label:t("project_detail.status_dates"),icon:"M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"},
    {id:"danger", label:t("common.danger_zone"),   icon:"M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"},
  ];

  const inp = (k,ph,type="text",min,max) => (
    <input type={type} value={form[k]} onChange={e=>upd(k,e.target.value)}
      placeholder={ph} min={min} max={max}
      style={{width:"100%",padding:"9px 11px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:13,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
      onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
  );
  const sel = (k,opts) => (
    <SearchSelect value={form[k]} options={opts}
      onChange={v=>upd(k,v)} placeholder={`Select ${k}...`}/>
  );
  const lbl = (txt,req) => (
    <label style={{fontSize:10.5,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>
      {txt}{req&&<span style={{color:T.red}}> *</span>}
    </label>
  );

  return (<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:998,backdropFilter:"blur(2px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:12,boxShadow:"0 24px 64px rgba(0,0,0,0.22)",zIndex:999,width:640,maxHeight:"88vh",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",overflow:"hidden"}}>

      {/* Header */}
      <div style={{background:"#0D1B2A",padding:"14px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
        <div>
          <div style={{fontSize:14,fontWeight:700,color:"white"}}>{t("project_detail.project_settings")}</div>
          <div style={{fontSize:10.5,color:"rgba(255,255,255,0.45)",marginTop:2,maxWidth:400,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{project.name}</div>
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex",padding:4}}>
          <IcX size={15}/>
        </button>
      </div>

      <div style={{display:"flex",flex:1,overflow:"hidden"}}>
        {/* Left sidebar nav */}
        <div style={{width:160,background:"#F8F9FB",borderRight:"1px solid "+T.b1,flexShrink:0,padding:"10px 8px",display:"flex",flexDirection:"column",gap:2}}>
          {SECTIONS.map(s=>(
            <button key={s.id} onClick={()=>{setSection(s.id);setError("");}}
              style={{display:"flex",alignItems:"center",gap:8,padding:"9px 10px",borderRadius:7,border:"none",background:section===s.id?T.bluL:"none",color:section===s.id?T.blu:T.t3,fontSize:12,fontWeight:section===s.id?600:400,cursor:"pointer",textAlign:"left",width:"100%",transition:"all 0.12s",borderLeft:section===s.id?"3px solid "+T.blu:"3px solid transparent"}}>
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={s.icon}/></svg>
              {s.label}
            </button>
          ))}
        </div>

        {/* Right content */}
        <div style={{flex:1,overflowY:"auto",padding:"18px 20px"}}>

          {/* ── BASIC INFO ── */}
          {section==="basic"&&(
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              <div style={{fontSize:13,fontWeight:700,color:T.t1,marginBottom:4}}>{t("projects.basic_information")}</div>
              <div>
                {lbl("Project Name",true)}
                {inp("name","e.g. My Residence Project")}
              </div>
              <div>
                {lbl("Client Name",true)}
                {inp("client_name","e.g. Client Name")}
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <div>
                  {lbl("City")}
                  {/* "+ New" bhi yahin — warna jis company ki library khaali
                      hai wo city chun hi nahi paati. */}
                  <CityPicker value={form.cityId} cities={libCities} setCities={setLibCities}
                    onChange={(id, c) => setForm(p => ({ ...p, cityId: id || "", city: c?.name || "" }))}
                    selectStyle={{width:"100%",padding:"9px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,
                      fontSize:13,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                </div>
                <div>
                  {lbl("Project Type")}
                  <PickSelect value={form.constructionTypeId}
                    onChange={e=>{
                      const tid=e.target.value;
                      const ct=libCTypes.find(x=>String(x.id)===String(tid));
                      setForm(p=>({...p,constructionTypeId:tid,type:(ct?.name||"").toLowerCase()}));
                    }}
                    style={{width:"100%",padding:"9px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,
                      fontSize:13,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}>
                    <option value="">{t("common.select_type")}</option>
                    {libCTypes.map(ct=><option key={ct.id} value={ct.id}>{ct.name}</option>)}
                  </PickSelect>
                </div>
              </div>
              <div>
                {lbl("BOQ Value (₹)")}
                {inp("boq_value","e.g. 4250000","number")}
              </div>
            </div>
          )}

          {/* ── TEAM & ROLES ── */}
          {section==="team"&&(
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              <div style={{fontSize:13,fontWeight:700,color:T.t1,marginBottom:4}}>{t("project_detail.team_roles")}</div>
              <div>
                {lbl(t("sitef.pm_label"))}
                <div style={{display:"flex",flexDirection:"column",gap:6}}>
                  {TEAM.map(t=>(
                    <button key={t.id} onClick={()=>upd("pm_name",t.name)}
                      style={{display:"flex",alignItems:"center",gap:10,padding:"10px 12px",borderRadius:8,border:"1.5px solid "+(form.pm_name===t.name?t.color:T.b1),background:form.pm_name===t.name?t.color+"12":T.surface,cursor:"pointer",textAlign:"left",transition:"all 0.12s"}}>
                      <div style={{width:32,height:32,borderRadius:"50%",background:t.color,display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,color:"white",flexShrink:0}}>{t.initials}</div>
                      <div style={{flex:1}}>
                        <div style={{fontSize:13,fontWeight:600,color:form.pm_name===t.name?t.color:T.t1}}>{t.name}</div>
                        <div style={{fontSize:11,color:T.t4}}>{t.role}</div>
                      </div>
                      {form.pm_name===t.name&&<div style={{width:18,height:18,borderRadius:"50%",background:t.color,display:"flex",alignItems:"center",justifyContent:"center"}}><IcChk size={11} color="white"/></div>}
                    </button>
                  ))}
                  <div style={{marginTop:4}}>
                    {lbl("Or type custom name")}
                    <input value={form.pm_name} onChange={e=>upd("pm_name",e.target.value)} placeholder={t("projects.type_pm_name")}
                      style={{width:"100%",padding:"8px 11px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── CLIENT ACCESS ── */}
          {section==="clients"&&(
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              <div>
                <div style={{fontSize:13,fontWeight:700,color:T.t1,marginBottom:4}}>{t("project_detail.client_access")}</div>
                <div style={{fontSize:11.5,color:T.t3,lineHeight:1.5}}>
                 {t("projects.yahan_jode_gaye_client_mobile_app")} <b>sirf</b> {t("projects.is_project_ka_progress_site_photos")}
                </div>
              </div>

              {clients.length>0&&(
                <div style={{display:"flex",flexDirection:"column",gap:6}}>
                  {clients.map(c=>(
                    <div key={c.user_id} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 12px",borderRadius:8,border:"1px solid "+T.b1,background:T.surface}}>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:13,fontWeight:600,color:T.t1}}>{c.name}</div>
                        <div style={{fontSize:11,color:T.t4}}>{c.phone}{c.is_active===0?t("project_detail.inactive"):""}</div>
                      </div>
                      <button onClick={()=>resetPw(c.user_id)}
                        style={{background:"none",border:"none",color:T.blu,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}>
                       {t("project_detail.naya_password")}
                      </button>
                      <button onClick={()=>removeClient(c.user_id)}
                        style={{background:"none",border:"none",color:T.red,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}>
                       {t("common.hatao")}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{borderTop:"1px solid "+T.b1,paddingTop:12}}>
                {lbl("Naya client jodein")}
                <div style={{display:"flex",gap:8}}>
                  <input value={cName} onChange={e=>setCName(e.target.value)} placeholder={t("project_detail.client_ka_naam")}
                    style={{flex:1,padding:"9px 11px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                  <input value={cPhone} onChange={e=>setCPhone(e.target.value)} placeholder={t("projects.mobile_10_digit")} inputMode="numeric"
                    style={{width:150,padding:"9px 11px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                </div>
                {cErr&&<div style={{fontSize:11.5,color:T.red,marginTop:6,fontWeight:500}}>{cErr}</div>}
                <button onClick={addClient} disabled={cBusy}
                  style={{marginTop:9,background:T.blu,color:"white",border:"none",borderRadius:8,padding:"9px 16px",fontSize:12.5,fontWeight:700,cursor:cBusy?"wait":"pointer",fontFamily:"inherit"}}>
                  {cBusy?t("project_detail.jod_rahe_hain"):t("projects.client_jodein")}
                </button>

                {/* Shown once — the password is not stored readably, so this
                    is the only chance to pass it on. */}
                {newPw&&(
                  <div style={{marginTop:12,padding:"12px 14px",borderRadius:9,background:T.grnL,border:"1px solid "+T.grn}}>
                    <div style={{fontSize:11.5,fontWeight:700,color:T.grn,marginBottom:6}}>{t("project_detail.client_jud_gaya_ye_login_details")}</div>
                    <div style={{fontSize:12.5,color:T.t1,lineHeight:1.7}}>
                     {t("project_detail.mobile")} <b>{newPw.phone}</b><br/>
                     {t("project_detail.password")} <b style={{fontFamily:"monospace",fontSize:14,letterSpacing:".5px"}}>{newPw.password}</b>
                    </div>
                    <div style={{fontSize:10.5,color:T.t3,marginTop:7,lineHeight:1.45}}>
                     {t("project_detail.client_otp_se_bhi_login_kar")}
                      <b> {t("project_detail.ye_password_dobara_nahi_dikhega")}</b>{t("project_detail.isliye_abhi_copy_kar_lein")}
                    </div>
                  </div>
                )}
                <div style={{fontSize:10.5,color:T.t4,marginTop:8,lineHeight:1.45}}>
                 {t("projects.client_isi_mobile_number_se_app")}
                </div>
              </div>
            </div>
          )}

          {/* ── STATUS & DATES ── */}
          {section==="status"&&(
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              <div style={{fontSize:13,fontWeight:700,color:T.t1,marginBottom:4}}>{t("projects.status_timeline")}</div>
              <div>
                {lbl("Project Status")}
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  {STATUS_OPTIONS.map(s=>{
                    const sc={Ongoing:{c:T.grn,bg:T.grnL,brd:T.grnM},"Not Started":{c:T.slt,bg:T.sltL,brd:T.b2},Hold:{c:T.amb,bg:T.ambL,brd:T.ambM},Completed:{c:T.blu,bg:T.bluL,brd:T.bluM}}[s];
                    return(
                      <button key={s} onClick={()=>upd("status",s)}
                        style={{padding:"10px 12px",borderRadius:8,border:"1.5px solid "+(form.status===s?sc.brd:T.b1),background:form.status===s?sc.bg:T.surface,color:form.status===s?sc.c:T.t3,fontSize:12.5,fontWeight:form.status===s?700:400,cursor:"pointer",display:"flex",alignItems:"center",gap:7,transition:"all 0.12s"}}>
                        <div style={{width:8,height:8,borderRadius:"50%",background:form.status===s?sc.c:T.b2,flexShrink:0}}/>
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                {lbl("Progress (%)")}
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <input type="range" min={0} max={100} value={form.progress_pct||0} onChange={e=>upd("progress_pct",e.target.value)}
                    style={{flex:1,accentColor:T.blu}}/>
                  <div style={{width:48,textAlign:"center",fontSize:15,fontWeight:700,color:T.blu}}>{form.progress_pct||0}%</div>
                </div>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <div>
                  {lbl("Start Date")}
                  {inp("start_date","","date")}
                </div>
                <div>
                  {lbl("End Date")}
                  {inp("end_date","","date")}
                </div>
              </div>
            </div>
          )}

          {/* ── DANGER ZONE — archive ya permanent delete ── */}
          {section==="danger"&&(
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              <div style={{fontSize:13,fontWeight:700,color:T.red,marginBottom:4}}>{t("projects.danger_zone")}</div>
              <DangerDelete kind="project" id={project.id} name={project.name}
                onArchived={()=>{ apiCache.invalidate("projects"); onDeleted(project.id,"archived"); onClose(); }}
                onDeleted={()=>{ apiCache.invalidate("projects"); onDeleted(project.id,"deleted"); onClose(); }}/>
            </div>
          )}

          {error&&<div style={{padding:"8px 12px",background:T.redL,border:"1px solid "+T.redM,borderRadius:7,fontSize:12,color:T.red,marginTop:8}}>{error}</div>}
        </div>
      </div>

      {/* Footer — Save / Cancel */}
      {section!=="danger"&&(
        <div style={{padding:"12px 18px",borderTop:"1px solid "+T.b1,background:T.surfaceB,display:"flex",gap:8,flexShrink:0}}>
          <button onClick={onClose} style={{flex:1,padding:"9px",borderRadius:7,background:T.surface,border:"1px solid "+T.b1,fontSize:13,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
          <button onClick={handleSave} disabled={saving}
            style={{flex:2,padding:"9px",borderRadius:7,background:saving?T.b1:T.blu,border:"none",color:"white",fontSize:13,fontWeight:700,cursor:saving?"not-allowed":"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
            <IcSave size={14} color="white"/>
            {saving?t("common.saving"):t("common.save_changes")}
          </button>
        </div>
      )}
    </div>
  </>);
}


// ═══════════════════════════════════════════════════════════════════
// APPROVALS DRAWER
// ═══════════════════════════════════════════════════════════════════
// v2-fixed
// ── Reusable photo strip — surfaces request/GRN photos inline on cards ──
// Parses photo_urls JSON column and renders a thumbnail row + lightbox.
// Used by every MR card (approval / flow / warehouse) so admins can see
// what the site actually uploaded before approving.
function PhotoStrip({ photos, accent = "#2563EB" }) {
  const [zoom, setZoom] = useState(null);
  const list = (() => {
    if (!photos) return [];
    if (Array.isArray(photos)) return photos;
    try { const v = JSON.parse(photos); return Array.isArray(v) ? v : []; } catch { return []; }
  })();
  if (list.length === 0) return null;
  return (
    <>
      <div style={{display:"flex",gap:5,flexWrap:"wrap",marginTop:6}}>
        <span style={{fontSize:9.5,fontWeight:700,color:accent,padding:"2px 7px",borderRadius:10,background:accent+"15",alignSelf:"center"}}>
          📷 {list.length} photo{list.length>1?"s":""}
        </span>
        {list.map((url,i)=>(
          <img key={i} src={cld(url, "thumb")} alt="" onClick={()=>setZoom(url)}
            onError={e=>{e.target.style.display="none";}}
            style={{width:42,height:42,objectFit:"cover",borderRadius:5,border:"1px solid "+T.b1,cursor:"zoom-in"}}/>
        ))}
      </div>
      {zoom && (
        // Badi photo par kahin bhi click = band (pehle band hi nahi hoti thi, 28 Oct 2026).
        <div onClick={()=>setZoom(null)}
          style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",zIndex:2500,display:"flex",alignItems:"center",justifyContent:"center",cursor:"zoom-out"}}>
          <img src={cld(zoom, "full")} alt="" style={{maxWidth:"92vw",maxHeight:"92vh",borderRadius:8,boxShadow:"0 20px 60px rgba(0,0,0,0.5)"}}/>
        </div>
      )}
    </>
  );
}

function MRApprovalCard({mr, onApprove, onReject}){
  const [editQty,setEditQty]=useState(String(mr.quantity||""));
  const [showQtyEdit,setShowQtyEdit]=useState(false);
  const fmtAmt=n=>n>=100000?"₹"+(n/100000).toFixed(1)+"L":n>=1000?"₹"+(n/1000).toFixed(0)+"K":"₹"+n;
  const taskInfo=mr.notes&&mr.notes.includes("Task:")
    ?mr.notes.replace(/.*Task:\s*/,"").replace(/\s*\(TSK.*\)/,"").trim()
    :"";
  return(
    <div style={{background:T.surface,borderRadius:8,border:"1px solid "+T.b1,padding:"11px 13px",borderLeft:"3px solid "+T.amb}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
        <div style={{flex:1}}>
          <div style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{mr.item_name}</div>
          <div style={{fontSize:11,color:T.t4,marginTop:2}}>{mr.project_name||"—"} · {mr.quantity} {mr.unit}</div>
          {taskInfo&&<div style={{fontSize:10.5,color:T.blu,marginTop:2,fontWeight:600}}>📌 {taskInfo}</div>}
          <EstOverTag o={mr.est_over}/>
          <MrOpenTag o={mr.open_dup} more={mr.open_dup_more} ack={mr.open_ack}/>
          <div style={{display:"flex",alignItems:"center",gap:8,marginTop:3,flexWrap:"wrap"}}>
            <Credit label={t("projects.by")} name={mr.requested_by||"Site Team"} time={mr.created_at}/>
            <span style={{fontSize:10.5,color:T.t4,fontFamily:"monospace"}}>{mr.mr_number}</span>
          </div>
        </div>
        {mr.approx_amount>0&&<span style={{fontSize:12,fontWeight:700,color:T.amb,flexShrink:0}}>{fmtAmt(mr.approx_amount)}</span>}
      </div>
      {/* Photos attached at request time — admin can view before approving */}
      <PhotoStrip photos={mr.photo_urls} accent={T.amb}/>
      {/* Qty edit */}
      <div style={{display:"flex",alignItems:"center",gap:6,margin:"8px 0 4px"}}>
        <span style={{fontSize:10.5,color:T.t3}}>{t("projects.approve_qty")}</span>
        {showQtyEdit
          ?<input autoFocus type="number" value={editQty} onChange={e=>setEditQty(e.target.value)}
              style={{width:80,padding:"3px 7px",borderRadius:5,border:"1.5px solid "+T.blu,fontSize:12,fontWeight:700,textAlign:"center",outline:"none"}}/>
          :<span style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{editQty} {mr.unit}</span>
        }
        <button onClick={()=>setShowQtyEdit(s=>!s)}
          style={{fontSize:10,color:T.blu,background:"none",border:"none",cursor:"pointer",textDecoration:"underline"}}>
          {showQtyEdit?t("common.done"):t("projects.edit_qty")}
        </button>
      </div>
      <div style={{display:"flex",gap:8,marginTop:8}}>
        <button onClick={()=>onApprove(mr.id,Number(editQty)||mr.quantity)}
          style={{flex:2,padding:"7px",borderRadius:6,background:"#16A34A",color:"white",border:"none",cursor:"pointer",fontSize:12,fontWeight:700}}>
         {t("common.approve_2")}
        </button>
        <button onClick={()=>onReject(mr.id)}
          style={{flex:1,padding:"7px",borderRadius:6,background:"#FEE2E2",color:"#DC2626",border:"1px solid #FECACA",cursor:"pointer",fontSize:12,fontWeight:600}}>
         {t("common.reject_2")}
        </button>
      </div>
    </div>
  );
}

// ── MR Flow Card (mobile-style) ───────────────────────────────────────
const MR_STAGE_COLORS={
  Requested:{c:T.amb,bg:T.ambL,bdr:T.ambM,get label() { return t("procurement.pending"); }},
  Approved: {c:T.grn,bg:T.grnL,bdr:T.grnM,get label() { return t("common.approved"); }},
  Ordered:  {c:T.blu,bg:T.bluL,bdr:T.bluM,get label() { return t("common.ordered"); }},
  Received: {c:"#7C3AED",bg:"#F5F3FF",bdr:"#DDD6FE",get label() { return t("projects.delivered"); }},
  Rejected: {c:T.red,bg:T.redL,bdr:T.redM,get label() { return t("common.rejected"); }},
};
// ── "Waiting on" label — ek hi jagah, taki teeno card same bolein ──────────
// Backend /approvals/pending bhejta hai:
//   _waitingOn      role label, escalation LAGNE KE BAAD ("Admin", "Project Manager")
//   _waitingOnName  pehla approver ka naam · _waitingOnMore  baaki kitne (+N)
//   _escalated / _escalatedFrom  agar level apne-aap upar gaya (project me wo role hai hi nahi)
// Sirf role dikhana kaafi nahi tha — admin ko pata hi nahi chalta tha ki
// rukka kis par hai, aur kyun uske paas aaya.
// "project_manager" → "Project Manager". Backend pending_role pehle se
// saaf bhejta hai; ye sirf workflow settings se aaye kachche slug ke liye hai.
const rolesLabel=(v)=>{
  let arr=v;
  if(typeof v==="string"){ try{ arr=JSON.parse(v); }catch(_){ arr=[v]; } }
  if(!Array.isArray(arr)) arr=arr?[arr]:[];
  return arr.map(r=>String(r).replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase())).join(" / ");
};
const waitingText=(it)=>{
  if(!it) return null;
  const role=it._waitingOn||it.pending_role||"";
  if(!role) return null;
  const nm=it._waitingOnName;
  const more=Number(it._waitingOnMore)||0;
  return nm?`${role}: ${nm}${more>0?` +${more}`:""}`:role;
};
// Escalation ki wajah — "is project me koi Project Manager nahi".
const escalationNote=(it)=>
  (it&&it._escalated&&it._escalatedFrom)
    ?`is project me koi ${it._escalatedFrom} nahi — isliye ${it._waitingOn||"Admin"} ke paas`
    :null;

function MRFlowCard({mr, stage, onApprove, onReject, acting, rejectId, setRejectId, rejectNote, setRejectNote, onMarkOrdered, onMarkReceived, vendorList=[], onVendorAdded, waitingOn=null, waitingNote=null}){
  const [editQty,setEditQty]=useState(String(mr.quantity||""));
  const [showManual,setShowManual]=useState(false);
  const [manualVendor,setManualVendor]=useState("");
  const [manualDelivery,setManualDelivery]=useState(()=>{
    const d=new Date(); d.setDate(d.getDate()+3);
    return isoDate(d);
  });
  // Site par maal kise dena hai — vendor ko yahi naam/number jaate hain.
  const [contacts,setContacts]=useState([]);
  // (Add-new-vendor flow now handled inside <LibrarySelect type="supplier"/>)
  const sc=MR_STAGE_COLORS[stage]||MR_STAGE_COLORS.Requested;
  const act=acting[mr.id];
  const isReject=rejectId===mr.id;
  const fmtDate=d=>{if(!d)return"—";const dt=new Date(d);return dt.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"2-digit"});};
  // WhatsApp order = wahi manual order, bas bhejne ka zariya WhatsApp hai.
  // Pehle ye button seedha wa.me khol deta tha — vendor ko na receiving
  // person ka number jaata tha aur na MR "Ordered" hoti thi. Ab dono ek hi
  // form se hote hain (mobile OrderSheet jaisa), isliye message me contact
  // bhi jaata hai aur stage bhi sach bolta hai.
  // Maang ki photo ke link aur asset ka spec bhi — vendor ko dikhe kaunsa type
  // chahiye (Prafull, 2 Oct 2026).
  const waName=itemName(mr)||mr.item_name;
  const buildWaMsg=()=>encodeURIComponent(
    `*Material Order Request*\n\n`+
    `Item: ${waName}\n`+
    (specOf(waName,mr)?`Spec: ${specOf(waName,mr)}\n`:"")+
    `Qty: ${mr.quantity} ${mr.unit}\n`+
    // Asset ki kharid STORE ki hoti hai — "Project: —" ki jagah store (phone ke OrderSheet jaisa).
    (mr.asset_warehouse_id&&!mr.project_id
      ? (mr.asset_warehouse_name?`Store: ${mr.asset_warehouse_name}\n`:"")
      : `Project: ${mr.project_name||"—"}\n`)+
    `MR No: ${mr.mr_number||"—"}\n`+
    (manualDelivery?`Required by: ${fmtDate(manualDelivery)}\n`:(mr.required_date?`Required by: ${fmtDate(mr.required_date)}\n`:""))+
    (mr.notes?`Notes: ${mr.notes}\n`:"")+
    photoLinks(mr).map(u=>`Photo: ${u}\n`).join("")+
    (contacts.length
      ? `\nReceiving contact at site:\n`+contacts.map(c=>`• ${c.name}${(c.designation||c.role)?` (${c.designation||c.role})`:""} — ${c.phone}`).join("\n")+"\n"
      : "")
  );
  // Vendor + delivery + kam se kam ek receiving contact — teeno ke bina
  // server order maanta hi nahi, isliye button pehle hi band rakhte hain.
  const canOrder = !act && !!manualVendor.trim() && !!manualDelivery && hasReceivingContact(contacts);
  // Maal approval se aage nikal chuka hai? (site ne bina approve hue hi
  // order/receive mark kar diya). Approver ko ye dikhna zaroori hai — wo
  // ab ho chuke kaam par mohar laga raha hai, aage ke kaam par nahi.
  const _ahead = (stage==="Requested"&&mr.mat_status&&mr.mat_status!=="Pending")
    ? ({Ordered:"order ho chuka hai",Received:"maal aa chuka hai",PartialReceived:"maal thoda aa chuka hai",Used:"maal lag bhi chuka hai"}[mr.mat_status]||("maal "+mr.mat_status+" hai"))
    : null;
  return(
    <div style={{background:T.surface,borderRadius:10,border:"1px solid "+T.b1,overflow:"hidden",borderLeft:"4px solid "+sc.c}}>
      {_ahead&&(
        <div style={{background:"#FEF3C7",borderBottom:"1px solid #FDE68A",padding:"5px 12px",fontSize:10.5,color:"#92400E",lineHeight:1.45}}><Rich k="projects.dhyan_do_approval_abhi_baaki_hai" params={{ _ahead }} /></div>
      )}
      <div style={{padding:"11px 13px 8px"}}>
        {/* Top row: name + qty + status */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:4}}>
          <div style={{fontSize:13.5,fontWeight:700,color:T.t1,lineHeight:1.3}}>{mr.item_name}</div>
          <div style={{textAlign:"right",flexShrink:0}}>
            {/* Partial receipt: show what arrived against what was ordered —
                a plain "100 CFT · Delivered" read as fully delivered. */}
            <div style={{fontSize:13,fontWeight:800,color:T.t1}}>
              {mr.mat_status==="PartialReceived" ? `${parseFloat(mr.received_qty)||0} / ${mr.quantity}` : mr.quantity} {mr.unit}
            </div>
            <span style={{fontSize:9.5,fontWeight:700,color:sc.c,background:sc.bg,padding:"2px 7px",borderRadius:10,border:"1px solid "+sc.bdr}}>{sc.label}</span>
          </div>
        </div>
        {/* Project — asset ki kharid (Assets → "Kharid ki maang") kisi site ki nahi,
            STORE ki hoti hai; wahan "—" ki jagah store ka naam. */}
        <div style={{fontSize:11.5,color:T.t3,marginBottom:3,fontWeight:500}}>{mr.project_name||(mr.asset_warehouse_id?t("procurement.asset_for_store",{name:mr.asset_warehouse_name||""}):"—")}</div>
        {/* Meta row */}
        <div style={{display:"flex",gap:14,flexWrap:"wrap",marginBottom:mr.notes?4:0,alignItems:"center"}}>
          <Credit label={t("common.requested_by")} name={mr.requested_by||"Site Team"} time={mr.created_at}/>
          {mr.required_date&&<span style={{fontSize:11,color:T.t4}}>{t("projects.expected_fmtdate", { fmtDate: fmtDate(mr.required_date) })}</span>}
        </div>
        <EstOverTag o={mr.est_over}/>
        <MrOpenTag o={mr.open_dup} more={mr.open_dup_more} ack={mr.open_ack}/>
        {mr.notes&&<div style={{fontSize:11,color:T.t3,fontStyle:"italic",marginTop:2}}>"{mr.notes}"</div>}
        {mr.mr_number&&<div style={{fontSize:10,color:T.t4,marginTop:3}}>{mr.mr_number}</div>}
        <PhotoStrip photos={mr.photo_urls} accent={sc.c}/>
      </div>
      {/* Action row — only visible to approver role */}
      <div style={{padding:"8px 13px 11px",borderTop:"1px solid "+T.b1,background:T.bg}}>
        {stage==="Requested"&&!onApprove&&waitingOn&&(
          <div style={{padding:"5px 10px",borderRadius:6,background:T.ambL,border:"1px solid "+T.ambM,display:"flex",flexDirection:"column",gap:2}}>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <span style={{fontSize:11}}>⏳</span>
              <span style={{fontSize:11,color:T.t3}}>{t("projects.waiting_on")} <b style={{color:T.amb}}>{waitingOn}</b></span>
            </div>
            {waitingNote&&<span style={{fontSize:10,color:T.t3,paddingLeft:17}}>{waitingNote}</span>}
          </div>
        )}
        {stage==="Requested"&&onApprove&&(<>
          {isReject
            ?<div style={{display:"flex",flexDirection:"column",gap:5}}>
                <input value={rejectNote} onChange={e=>setRejectNote(e.target.value)} placeholder={t("projects.reject_reason")}
                  style={{width:"100%",padding:"6px 9px",borderRadius:6,border:"1.5px solid "+T.redM,fontSize:11.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                <div style={{display:"flex",gap:5}}>
                  <button onClick={()=>{setRejectId(null);setRejectNote("");}} style={{flex:1,padding:"5px",borderRadius:6,background:T.surface,border:"1px solid "+T.b1,fontSize:11,cursor:"pointer",color:T.t3}}>{t("common.cancel")}</button>
                  <button onClick={()=>onReject(mr.id)} style={{flex:2,padding:"5px",borderRadius:6,background:T.red,border:"none",color:"white",fontSize:11,fontWeight:700,cursor:"pointer"}}>{act==="rejecting"?"...":t("projects.confirm_reject")}</button>
                </div>
              </div>
            :<div>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:7}}>
                <span style={{fontSize:10.5,color:T.t3,flexShrink:0}}>{t("projects.approve_qty")}</span>
                <input type="number" value={editQty} onChange={e=>setEditQty(e.target.value)}
                  style={{width:70,padding:"3px 7px",borderRadius:5,border:"1.5px solid "+T.blu,fontSize:12,fontWeight:700,textAlign:"center",outline:"none"}}/>
                <span style={{fontSize:11,color:T.t3}}>{mr.unit}</span>
              </div>
              <div style={{display:"flex",gap:7}}>
                <button onClick={()=>setRejectId(mr.id)} disabled={!!act}
                  style={{flex:1,padding:"7px",borderRadius:7,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:11.5,fontWeight:600,cursor:"pointer"}}>{t("common.reject")}</button>
                <button onClick={()=>onApprove(mr.id,Number(editQty)||mr.quantity)} disabled={!!act}
                  style={{flex:2,padding:"7px",borderRadius:7,background:act?"#9CA3AF":T.grn,border:"none",color:"white",fontSize:11.5,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>
                  {act==="approving"?t("common.approving"):t("common.approve")}
                </button>
              </div>
            </div>
          }
        </>)}
        {stage==="Approved"&&!!onMarkOrdered&&(
          showManual ? (
            <div style={{background:T.surface,border:`1px solid ${T.b1}`,borderRadius:7,padding:"9px 11px"}}>
              <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>{t("procurement.manual_order")}</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
                <div>
                  <label style={{fontSize:9.5,fontWeight:600,color:T.t4,display:"block",marginBottom:3}}>{t("common.vendor_2")}</label>
                  <LibrarySelect type="supplier" value={manualVendor}
                    onChange={v=>setManualVendor(v||"")}
                    onAdded={onVendorAdded}
                    compact/>
                </div>
                <div>
                  <label style={{fontSize:9.5,fontWeight:600,color:T.t4,display:"block",marginBottom:3}}>{t("projects.delivery")}</label>
                  <input type="date" value={manualDelivery} onChange={e=>setManualDelivery(e.target.value)}
                    style={{width:"100%",padding:"5px 8px",borderRadius:5,border:`1.5px solid ${T.b1}`,fontSize:11.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                </div>
              </div>
              <div style={{marginBottom:7}}>
                <label style={{fontSize:9.5,fontWeight:600,color:T.t4,display:"block",marginBottom:3}}>{t("projects.receiving_person")}</label>
                <div style={{fontSize:9.5,color:T.t4,marginBottom:5,lineHeight:1.4}}>
                 {t("projects.maal_site_par_aane_par_vendor")}
                </div>
                <ReceivingContacts theme={T} compact projectIds={[mr.project_id]}
                  warehouseIds={[mr.store_warehouse_id||mr.asset_warehouse_id].filter(Boolean)}
                  value={contacts} onChange={setContacts}/>
              </div>
              <div style={{display:"flex",gap:5}}>
                <button onClick={()=>{setShowManual(false);setManualVendor("");}} disabled={!!act}
                  style={{flex:1,padding:"6px",borderRadius:5,background:T.surface,border:`1px solid ${T.b1}`,color:T.t3,fontSize:11,cursor:"pointer"}}>{t("common.cancel")}</button>
                <button onClick={async()=>{
                    // Order pehle server par, message baad me — mana ho jaye
                    // to vendor ko jhootha message na chala jaye.
                    const ok=await onMarkOrdered(mr.id, manualVendor.trim(), manualDelivery, contacts, "WhatsApp");
                    if(ok) window.open(`https://wa.me/?text=${buildWaMsg()}`,"_blank");
                  }}
                  disabled={!canOrder}
                  title={t("projects.mr_ordered_mark_hogi_aur_whatsapp")}
                  style={{flex:2,padding:"6px",borderRadius:5,background:canOrder?"#25D366":"#9CA3AF",border:"none",color:"white",fontSize:11,fontWeight:700,cursor:canOrder?"pointer":"not-allowed",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="white"><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></svg>
                  {act==="ordering"?t("common.saving"):t("projects.whatsapp_par_bhejo")}
                </button>
                <button onClick={()=>onMarkOrdered(mr.id, manualVendor.trim(), manualDelivery, contacts, "Manual")}
                  disabled={!canOrder}
                  title={t("projects.order_call_par_ho_chuka_hai")}
                  style={{flex:2,padding:"6px",borderRadius:5,background:canOrder?T.blu:"#9CA3AF",border:"none",color:"white",fontSize:11,fontWeight:700,cursor:canOrder?"pointer":"not-allowed"}}>
                  {act==="ordering"?t("common.saving"):t("projects.mark_as_ordered")}
                </button>
              </div>
            </div>
          ) : (
            <div style={{display:"flex",gap:6}}>
              <button onClick={()=>setShowManual(true)}
                style={{flex:1,padding:"9px",borderRadius:7,background:T.bluL||"#EFF6FF",border:`1px solid ${T.bluM||"#BFDBFE"}`,color:T.blu,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
               {t("projects.manual_order")}
              </button>
              <button onClick={()=>setShowManual(true)}
                style={{flex:1,padding:"9px",borderRadius:7,background:"#25D366",border:"none",color:"white",fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
                <svg width={13} height={13} viewBox="0 0 24 24" fill="white"><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></svg>
               {t("common.whatsapp")}
              </button>
            </div>
          )
        )}
        {stage==="Ordered"&&(
          <button onClick={()=>onMarkReceived(mr.id)} disabled={acting[mr.id]==="receiving"}
            style={{width:"100%",padding:"9px",borderRadius:7,background:"#7C3AED",border:"none",color:"white",fontSize:12,fontWeight:700,cursor:"pointer"}}>
            {acting[mr.id]==="receiving"?t("projects.marking"):t("projects.mark_as_delivered_received")}
          </button>
        )}
        {stage==="Received"&&(mr.mat_status==="PartialReceived" ? (
          <div style={{textAlign:"center",fontSize:12,color:T.amb,fontWeight:600}}>
            {t("procurement.partial_mr_unit_still_pending", {
              mr: Math.max(0, (parseFloat(mr.quantity)||0) - (parseFloat(mr.received_qty)||0)),
              unit: mr.unit || "",
            })}
          </div>
        ) : (
          <div style={{textAlign:"center",fontSize:12,color:T.grn,fontWeight:600}}>{t("projects.material_delivered_successfully")}</div>
        ))}
        {stage==="Rejected"&&(
          <div style={{textAlign:"center",fontSize:12,color:T.red,fontWeight:600}}>{t("projects.request_rejected")}</div>
        )}
      </div>
    </div>
  );
}

// ── PO Approval Card ──────────────────────────────────────────────────
function POApprovalCard({po, approved, acting, onApprove, onCancel, canAct=true, waitingOn=null, waitingNote=null}){
  const act=acting["po"+po.id];
  const fmtAmt=n=>n>=100000?`₹${(n/100000).toFixed(2)}L`:n>=1000?`₹${(n/1000).toFixed(0)}K`:`₹${Number(n||0).toLocaleString("en-IN")}`;
  const fmtDate=d=>{if(!d)return"—";return new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"2-digit"});};
  // "20.000" from the DB reads as noise on an approval card — show 20, but keep
  // real fractions (2.5 Ton) intact.
  const fmtQty=q=>{const n=Number(q)||0;return n%1===0?String(n):String(parseFloat(n.toFixed(3)));};
  const fmtMoney=n=>"₹"+Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:2});
  const ITEM_GRID="1fr 78px 74px 86px";
  // Several POs stack in the approvals drawer, so the rate table stays folded
  // until the approver opens it. A missing rate still surfaces while collapsed.
  const [showItems,setShowItems]=useState(false);
  const hasZeroRate=(po.items||[]).some(it=>!(Number(it.rate)>0));
  const borderColor=approved?T.grn:T.amb;
  return(
    <div style={{background:T.surface,borderRadius:10,border:"1px solid "+T.b1,overflow:"hidden",borderLeft:"4px solid "+borderColor}}>
      <div style={{padding:"11px 13px 10px"}}>
        {/* Header */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:5}}>
          <div>
            <div style={{fontSize:13.5,fontWeight:700,color:T.t1}}>{po.vendor_name||t("projects.unknown_vendor")}</div>
            <div style={{fontSize:11,color:T.t4,marginTop:1}}>{po.po_number} · {po.project_name||"—"}</div>
          </div>
          <div style={{textAlign:"right",flexShrink:0}}>
            <div style={{fontSize:14,fontWeight:800,color:T.t1}}>{fmtAmt(po.total_amount)}</div>
            <span style={{fontSize:9.5,fontWeight:700,color:approved?T.grn:T.amb,background:approved?T.grnL:T.ambL,padding:"2px 7px",borderRadius:10,border:"1px solid "+(approved?T.grnM:T.ambM)}}>
              {approved?t("common.approved"):t("common.pending_approval")}
            </span>
          </div>
        </div>
        {/* Materials — collapsed by default; the approver opens it to review
            every line + rate. A ₹0 rate is flagged red (and badged when shut). */}
        {po.items?.length>0&&(
          <div style={{border:"1px solid "+T.b1,borderRadius:8,overflow:"hidden",marginBottom:8}}>
            <button onClick={()=>setShowItems(s=>!s)}
              style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"7px 9px",background:T.bg,border:"none",borderBottom:showItems?"1px solid "+T.b1:"none",cursor:"pointer",fontFamily:"inherit",textAlign:"left"}}>
              <span style={{fontSize:9.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px"}}>{t("projects.materials_po_itempo2", { po: po.items.length, po2: po.items.length>1?"s":"" })}</span>
              <span style={{display:"flex",alignItems:"center",gap:6,flexShrink:0}}>
                {hasZeroRate&&!showItems&&(
                  <span style={{fontSize:8.5,fontWeight:700,color:T.red,background:T.redL,border:"1px solid "+T.redM,padding:"1px 6px",borderRadius:8,letterSpacing:".3px"}}>{t("projects.rate_missing")}</span>
                )}
                <span style={{fontSize:10.5,fontWeight:600,color:T.t4}}>{showItems?t("projects.hide"):t("projects.view_rates")}</span>
                <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={T.t4} strokeWidth={3} strokeLinecap="round"
                  style={{transform:showItems?"rotate(180deg)":"none",transition:"transform .15s"}}><path d="M6 9l6 6 6-6"/></svg>
              </span>
            </button>
            {showItems&&(<div className="gbf-box">
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:ITEM_GRID,gap:6,padding:"6px 9px",background:T.bg,borderBottom:"1px solid "+T.b1}}>
                {["Material","Qty","Rate","Amount"].map((h,i)=>(
                  <span key={i} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",textAlign:i===0?"left":"right"}}>{h}</span>
                ))}
              </div>
              {po.items.map((it,i)=>{
                const qty=Number(it.quantity)||0, rate=Number(it.rate)||0;
                return(
                  <div key={i} style={{display:"grid",gridTemplateColumns:ITEM_GRID,gap:6,padding:"7px 9px",alignItems:"center",borderBottom:i<po.items.length-1?"1px solid "+T.b1:"none"}}>
                    <span style={{fontSize:11.5,fontWeight:500,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.description}</span>
                    <span style={{fontSize:11,color:T.t3,textAlign:"right",whiteSpace:"nowrap"}}>{fmtQty(qty)} {it.unit||""}</span>
                    <span style={{fontSize:11,fontWeight:rate?500:700,color:rate?T.t3:T.red,textAlign:"right",whiteSpace:"nowrap"}}>{fmtMoney(rate)}</span>
                    <span style={{fontSize:11.5,fontWeight:700,color:T.t1,textAlign:"right",whiteSpace:"nowrap"}}>{fmtMoney(qty*rate)}</span>
                  </div>
                );
              })}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 9px",background:T.bg,borderTop:"1px solid "+T.b1}}>
                <span style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px"}}>{t("common.total")}</span>
                <span style={{fontSize:12.5,fontWeight:800,color:T.t1}}>{fmtMoney(po.total_amount)}</span>
              </div>
            </div>)}
          </div>
        )}
        {/* Meta */}
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          {po.expected_delivery&&<span style={{fontSize:11,color:T.t4}}>{t("projects.delivery_fmtdate", { fmtDate: fmtDate(po.expected_delivery) })}</span>}
          {approved&&po.approved_at&&<span style={{fontSize:11,color:T.grn}}>{t("projects.approved_fmtdate", { fmtDate: fmtDate(po.approved_at) })}</span>}
        </div>
      </div>
      {!approved&&canAct&&(
        <div style={{padding:"8px 13px 11px",borderTop:"1px solid "+T.b1,background:T.bg,display:"flex",gap:7}}>
          <button onClick={onCancel} disabled={!!act}
            style={{flex:1,padding:"7px",borderRadius:7,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:11.5,fontWeight:600,cursor:"pointer"}}>
           {t("projects.cancel_po")}
          </button>
          <button onClick={onApprove} disabled={!!act}
            style={{flex:2,padding:"7px",borderRadius:7,background:act?"#9CA3AF":"#16A34A",border:"none",color:"white",fontSize:12,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>
            {act==="approving"?t("common.approving"):t("projects.approve_po")}
          </button>
        </div>
      )}
      {!approved&&!canAct&&waitingOn&&(
        <div style={{padding:"8px 13px 11px",borderTop:"1px solid "+T.b1,background:T.bg,display:"flex",flexDirection:"column",gap:2}}>
          <div style={{display:"flex",alignItems:"center",gap:6}}>
            <span style={{fontSize:11}}>⏳</span>
            <span style={{fontSize:11,color:T.t3}}>{t("projects.waiting_on")} <b style={{color:T.amb}}>{waitingOn}</b></span>
          </div>
          {waitingNote&&<span style={{fontSize:10,color:T.t3,paddingLeft:17}}>{waitingNote}</span>}
        </div>
      )}
    </div>
  );
}

// ── GRN Card (Warehouse received from vendor) ─────────────────────────
function GRNCard({grn}){
  const fmtDate=d=>{if(!d)return"—";return new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"2-digit"});};
  return(
    <div style={{background:T.surface,borderRadius:10,border:"1px solid "+T.b1,overflow:"hidden",borderLeft:"4px solid "+T.grn}}>
      <div style={{padding:"11px 13px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:5}}>
          <div>
            <div style={{fontSize:13,fontWeight:700,color:T.t1}}>{grn.grn_no||`GRN-${grn.id}`}</div>
            <div style={{fontSize:11,color:T.t4,marginTop:1}}>{grn.project_name||t("projects.central_warehouse")} · {grn.po_no||grn.vendor||t("projects.direct")}</div>
          </div>
          <span style={{fontSize:9.5,fontWeight:700,color:T.grn,background:T.grnL,padding:"2px 7px",borderRadius:10,border:"1px solid "+T.grnM,flexShrink:0}}>{t("common.received")}</span>
        </div>
        {grn.items?.length>0
          ?grn.items.slice(0,3).map((it,i)=>(
              <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:11.5,color:T.t2,marginBottom:2}}>
                <span>{it.name||it.material_name||it.description}</span>
                <span style={{fontWeight:600,color:T.grn}}>{it.received_qty||it.qty||it.quantity} {it.unit}</span>
              </div>
            ))
          :<div style={{fontSize:11.5,color:T.t3}}>{t("projects.materials_received_on_fmtdate", { fmtDate: fmtDate(grn.date||grn.created_at) })}</div>
        }
        {grn.items?.length>3&&<div style={{fontSize:10.5,color:T.t4,fontStyle:"italic"}}>{t("projects.grn_more_items", { grn: grn.items.length-3 })}</div>}
        <div style={{fontSize:10.5,color:T.t4,marginTop:5}}>{t("projects.by_grn_fmtdate", { grn: grn.received_by_name||grn.received_by||"Store", fmtDate: fmtDate(grn.date||grn.created_at) })}</div>
      </div>
    </div>
  );
}

// ── Warehouse MR Card (site→warehouse request, needs approval) ─────────
function WHMRCard({mr, acting, onApprove, onReject, rejectId, setRejectId, rejectNote, setRejectNote}){
  const fmtDate=d=>{if(!d)return"—";return new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"2-digit"});};
  const PRIORITY_C={High:T.red,Medium:T.amb,Low:T.grn};
  const pc=PRIORITY_C[mr.priority]||T.amb;
  const act=acting["whmr"+mr.id];
  const isRej=rejectId==="whmr"+mr.id;
  const statusColors={Pending:{c:T.amb,bg:T.ambL},Approved:{c:T.grn,bg:T.grnL},Rejected:{c:T.red,bg:T.redL},Issued:{c:T.blu,bg:T.bluL}};
  const sc=statusColors[mr.status]||statusColors.Pending;
  return(
    <div style={{background:T.surface,borderRadius:10,border:"1px solid "+T.b1,overflow:"hidden",borderLeft:"4px solid "+sc.c}}>
      <div style={{padding:"11px 13px 8px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:4}}>
          <div>
            <div style={{fontSize:13,fontWeight:700,color:T.t1}}>{mr.mr_no||`WHMR-${mr.id}`}</div>
            <div style={{fontSize:11.5,color:T.t3,marginTop:1,fontWeight:500}}>{mr.project_name||"—"}</div>
          </div>
          <div style={{textAlign:"right",flexShrink:0}}>
            <span style={{fontSize:9.5,fontWeight:700,color:sc.c,background:sc.bg,padding:"2px 8px",borderRadius:10,display:"block",marginBottom:3}}>{mr.status||t("common.pending")}</span>
            <span style={{fontSize:9.5,fontWeight:600,color:pc}}>● {mr.priority||t("crm.medium")}</span>
          </div>
        </div>
        {/* Items */}
        {mr.items?.length>0&&(
          <div style={{background:T.bg,borderRadius:7,padding:"7px 9px",marginBottom:5}}>
            {mr.items.slice(0,3).map((it,i)=>(
              <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:11.5,color:T.t2,marginBottom:i<mr.items.length-1?3:0}}>
                <span>{it.material_name||it.name}</span>
                <span style={{fontWeight:600}}>{it.qty} {it.unit}</span>
              </div>
            ))}
            {mr.items.length>3&&<div style={{fontSize:10.5,color:T.t4,fontStyle:"italic",marginTop:2}}>{t("projects.mr_more_items", { mr: mr.items.length-3 })}</div>}
          </div>
        )}
        <Credit label={t("common.requested_by")} name={mr.requested_by_name||"Site Team"} time={mr.date||mr.created_at}/>
        <PhotoStrip photos={mr.photo_urls} accent={sc.c}/>
      </div>
      {(mr.status==="Pending"||!mr.status)&&!!onApprove&&(
        <div style={{padding:"8px 13px 11px",borderTop:"1px solid "+T.b1,background:T.bg}}>
          {isRej
            ?<div style={{display:"flex",flexDirection:"column",gap:5}}>
                <input value={rejectNote} onChange={e=>setRejectNote(e.target.value)} placeholder={t("projects.reject_reason")}
                  style={{width:"100%",padding:"6px 9px",borderRadius:6,border:"1.5px solid "+T.redM,fontSize:11.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                <div style={{display:"flex",gap:5}}>
                  <button onClick={()=>{setRejectId(null);setRejectNote("");}} style={{flex:1,padding:"5px",borderRadius:6,background:"white",border:"1px solid "+T.b1,fontSize:11,cursor:"pointer",color:T.t3}}>{t("common.cancel")}</button>
                  <button onClick={()=>onReject(mr.id)} style={{flex:2,padding:"5px",borderRadius:6,background:T.red,border:"none",color:"white",fontSize:11,fontWeight:700,cursor:"pointer"}}>{act==="rejecting"?"...":t("projects.confirm_reject")}</button>
                </div>
              </div>
            :<div style={{display:"flex",gap:7}}>
                <button onClick={()=>setRejectId("whmr"+mr.id)} disabled={!!act}
                  style={{flex:1,padding:"7px",borderRadius:7,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:11.5,fontWeight:600,cursor:"pointer"}}>{t("common.reject")}</button>
                <button onClick={()=>onApprove(mr.id)} disabled={!!act}
                  style={{flex:2,padding:"7px",borderRadius:7,background:act?"#9CA3AF":T.grn,border:"none",color:"white",fontSize:12,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>
                  {act==="approving"?t("common.approving"):t("projects.approve_dispatch")}
                </button>
              </div>
          }
        </div>
      )}
    </div>
  );
}

// ── Transfer Card ─────────────────────────────────────────────────────
function TransferCard({tr}){
  const fmtDate=d=>{if(!d)return"—";return new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"2-digit"});};
  return(
    <div style={{background:T.surface,borderRadius:10,border:"1px solid "+T.b1,overflow:"hidden",borderLeft:"4px solid "+T.blu}}>
      <div style={{padding:"11px 13px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:5}}>
          <div>
            <div style={{fontSize:13,fontWeight:700,color:T.t1}}>{tr.transfer_no||`TRF-${tr.id}`}</div>
            <div style={{fontSize:11,color:T.t4,marginTop:1}}>
              {tr.from_location||t("common.warehouse")} → {tr.to_location||t("common.site")}
            </div>
          </div>
          <span style={{fontSize:9.5,fontWeight:700,color:T.blu,background:T.bluL,padding:"2px 7px",borderRadius:10,border:"1px solid "+T.bluM,flexShrink:0}}>{tr.status||t("common.completed")}</span>
        </div>
        {tr.items?.length>0&&tr.items.slice(0,3).map((it,i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:11.5,color:T.t2,marginBottom:2}}>
            <span>{it.material_name||it.name}</span>
            <span style={{fontWeight:600,color:T.blu}}>{it.qty} {it.unit}</span>
          </div>
        ))}
        {tr.items?.length>3&&<div style={{fontSize:10.5,color:T.t4,fontStyle:"italic"}}>+{tr.items.length-3} more</div>}
        <div style={{fontSize:10.5,color:T.t4,marginTop:5}}>{t("projects.by_tr_fmtdate", { tr: tr.transferred_by_name||"Store", fmtDate: fmtDate(tr.date||tr.created_at) })}</div>
      </div>
    </div>
  );
}

// ── Ek-click "Mark as Delivered / Received" ki photo (10 Oct 2026, E) ──
// mark-received GRN banata hai; naye tenant par "Vendor challan" Zaroori hai,
// aur pehle yahan photo lagane ki jagah hi nahi thi (400). Teeno tile Photo
// Settings me Off hon to ye sheet khulta hi nahi — pehle jaisa ek click.
function MarkReceivedPhotoSheet({mr,busy,onClose,onConfirm}){
  const phRef=useRef(null);
  return(<>
    <BackClose onClose={onClose}/>
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:410}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:"min(560px,94vw)",maxHeight:"88vh",display:"flex",flexDirection:"column",background:T.surface,borderRadius:12,boxShadow:"0 20px 60px rgba(0,0,0,.25)",zIndex:411,overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{padding:"13px 18px",borderBottom:"1px solid "+T.b1}}>
        <div style={{fontSize:14,fontWeight:700,color:T.t1}}>{t("grn.receive_label")}</div>
        <div style={{fontSize:11.5,color:T.t3,marginTop:2}}>{[mr.item_name,mr.quantity!=null?`${mr.quantity} ${mr.unit||""}`.trim():"",mr.project_name].filter(Boolean).join(" · ")}</div>
      </div>
      <div style={{padding:"4px 18px 14px",overflowY:"auto"}}>
        <GrnPhotoTiles ref={phRef} dest={{projectId:mr.project_id}} vendor={mr.po_vendor_name||mr.linked_vendor||""}/>
      </div>
      <div style={{padding:"11px 18px",borderTop:"1px solid "+T.b1,display:"flex",gap:8,justifyContent:"flex-end",background:T.surfaceB}}>
        <button onClick={onClose} style={{padding:"8px 14px",borderRadius:7,border:"1px solid "+T.b1,background:T.surface,color:T.t2,fontSize:12,fontWeight:600,cursor:"pointer"}}>{t("common.cancel")}</button>
        <button onClick={()=>onConfirm(phRef.current)} disabled={busy}
          style={{padding:"8px 16px",borderRadius:7,border:"none",background:busy?T.b2:"#7C3AED",color:"white",fontSize:12,fontWeight:700,cursor:busy?"not-allowed":"pointer"}}>
          {busy?t("projects.marking"):t("projects.mark_as_delivered_received")}
        </button>
      </div>
    </div>
  </>);
}

function ApprovalsDrawer({onClose,mode="approvals",onSelectProject,onCountSync}){
  // mode: "approvals" → Design/Finance/Payment tabs
  //       "materials" → MR / PO / Warehouse tabs
  // Read logged-in user to gate Approve/Reject visibility
  const _cu=(()=>{try{return JSON.parse(localStorage.getItem("gb_user"))||{};}catch{return{};}})();
  // Legacy fallback gate — used only when the approval engine has no enrolled
  // items for a module (workflow disabled). Otherwise the engine's
  // role+level-filtered /approvals/pending list decides who sees buttons.
  const isAdminUser=["admin","super_admin"].includes(_cu?.role);
  // My Approvals / All toggle — admin/super_admin/PM/accountant get the
  // "All" view (matches backend scope gate). Default = "my" (actionable only).
  const canSeeAll=["admin","super_admin","project_manager","accountant"].includes(_cu?.role);
  // Wallet approvals (staff cash expenses) are surfaced in the Finance tab too.
  // Only the roles that can actually approve a wallet txn see them — server
  // Roles & Access ka Finance → APPROVE maangta hai, row na ho to nahi (SEC-02).
  // Accountant (seeded chain ka ₹5K–25K/50K level) ko bhi button isi tick se
  // milta hai — role naam se nahi: bina tick ke server /wallets/pending-approvals
  // aur approve/reject dono 403 dete, to button bekaar dikhta.
  const isWalletApprover=["admin","super_admin"].includes(_cu?.role)||!!_cu?.module_permissions?.Finance?.approve;
  const [apprScope,setApprScope]=useState("my"); // "my" | "all"
  const [activeTab,setActiveTab]=useState(mode==="approvals"?"design":"mr");
  const [mrStage,setMrStage]=useState("Requested");  // MR stage sub-tab
  const [poView,setPoView]=useState("pending");       // PO sub-tab
  const [whTab,setWhTab]=useState("mr");              // Warehouse sub-tab: mr|grn|transfer
  // MR filters
  const [mrSite,setMrSite]=useState("All");           // project filter
  const [mrSearch,setMrSearch]=useState("");          // material name search
  const [data,setData]=useState({mrs:[],pos:[],whmrs:[],grns:[],transfers:[],finance:[],centralized:[],wallet:[],walletPhotoPolicy:{}});
  const [vendorList,setVendorList]=useState([]);
  const [loading,setLoading]=useState(true);
  const [acting,setActing]=useState({});
  // "Mark as Delivered / Received" ka photo sheet — kis MR ke liye khula hai (E)
  const [recvMr,setRecvMr]=useState(null);
  const [walletAsked,setWalletAsked]=useState({}); // txn_id → counter; bumps to re-fetch clarification thread after Ask info
  const [rejectId,setRejectId]=useState(null);
  const [rejectNote,setRejectNote]=useState("");
  const [saveErr,setSaveErr]=useState("");
  const [expandedRa,setExpandedRa]=useState(null);          // bill id of the currently expanded RA card
  const [raItemsCache,setRaItemsCache]=useState({});        // {billId: {bill, items}}
  const [raItemsLoading,setRaItemsLoading]=useState(null);  // billId currently being fetched
  const loadRaDetail=async(billId)=>{
    if(raItemsCache[billId]) return;
    setRaItemsLoading(billId);
    try{
      const r=await api.get("/subcon/ra-bills/"+billId);
      if(r.success) setRaItemsCache(p=>({...p,[billId]:{bill:r.data,items:r.data.items||[]}}));
    }catch(_){/* ignore */}
    setRaItemsLoading(null);
  };
  // PO inline expand (same pattern as RA Bill)
  const [expandedPo,setExpandedPo]=useState(null);
  const [poCache,setPoCache]=useState({});
  const [poLoading,setPoLoading]=useState(null);
  const loadPoDetail=async(poId)=>{
    if(poCache[poId]) return;
    setPoLoading(poId);
    try{
      const r=await api.get("/procurement/pos/"+poId);
      if(r.success) setPoCache(p=>({...p,[poId]:r.data}));
    }catch(_){}
    setPoLoading(null);
  };

  // ── Customer Estimate Amendment expand-in-card detail ─────────
  // The drawer item already carries `notes` (the change reason) but
  // we need the proposed_data tree (sections + items) to render the
  // full diff. Fetched on first expand and cached.
  const [expandedCeAmend,setExpandedCeAmend]=useState(null);
  const [ceAmendCache,setCeAmendCache]=useState({});
  const [ceAmendLoading,setCeAmendLoading]=useState(null);
  const loadCeAmendDetail=async(estId, amendId)=>{
    if(ceAmendCache[amendId]) return;
    setCeAmendLoading(amendId);
    try{
      // /amendments?estimate_id=X returns all amendments for an estimate
      // (with inflated `proposed`). Pick the one we want.
      const r=await api.get("/customer-estimates/amendments?estimate_id="+estId);
      if(r.success){
        const row = (r.data||[]).find(a => a.id === amendId);
        if (row) setCeAmendCache(p=>({...p,[amendId]:row}));
      }
    }catch(_){}
    setCeAmendLoading(null);
  };

  // ── Auto-bill draft invoice — expand-in-card detail (PS-16) ───
  // Same UX as RA bill / CE amendment: chevron expand pulls the full
  // /invoices/:id/preview (invoice + items + trigger task with progress)
  // so admin can Approve/Reject without leaving the drawer.
  const [expandedAutoInv,setExpandedAutoInv]=useState(null);
  const [autoInvCache,setAutoInvCache]=useState({});
  const [autoInvLoading,setAutoInvLoading]=useState(null);
  const loadAutoInvDetail=async(invId)=>{
    if(autoInvCache[invId]) return;
    setAutoInvLoading(invId);
    try{
      const r=await api.get("/customer-estimates/invoices/"+invId+"/preview");
      if(r.success) setAutoInvCache(p=>({...p,[invId]:r.data}));
    }catch(_){}
    setAutoInvLoading(null);
  };

  // force=true → 30 s wala snapshot chhod kar seedha server se lao.
  // "↻ Refresh" ka matlab hi yahi hai; pehle wo bhi wahi cache padh leta
  // tha, isliye Settings me approval role badalne ke baad button dabane par
  // bhi kuch nahi badalta tha (server ka apna 15 s cache alag se upar).
  const load=async(force=false)=>{
    // Stale-while-revalidate: if we have a cached snapshot for this
    // mode, paint it INSTANTLY (no spinner), then silently refresh in
    // the background. Cache TTL is 30 s so the data is at most that
    // stale. Mutating actions (approve / reject) call
    // apiCache.invalidate("approval-drawer") below so cache is
    // dropped immediately on user action.
    const cacheKey = "approval-drawer:" + mode;
    if (force) apiCache.invalidate("approval-drawer");
    const cached = force ? null : apiCache.get(cacheKey);
    if (cached) {
      setData(cached);
      setLoading(false);  // skip the spinner — show stale data instantly
    } else {
      setLoading(true);
    }
    try{
      if(mode==="materials"){
        const [mrRes,poRes,whmrRes,grnRes,trRes,venRes,apRes,wfRes]=await Promise.all([
          api.get("/procurement/mrs"),
          api.get("/procurement/pos"),
          api.get("/warehouse/mr").catch(()=>({success:false})),
          api.get("/warehouse/grn").catch(()=>({success:false})),
          api.get("/warehouse/transfers").catch(()=>({success:false})),
          api.get("/procurement/vendors").catch(()=>({success:false})),
          // Engine's pending list — decides which MR/PO cards show Approve
          // buttons (multi-level workflows). Fetch full "all" scope when the
          // user is allowed so the My/All toggle can filter client-side.
          api.get("/approvals/pending?scope="+(canSeeAll?"all":"my")).catch(()=>({success:false})),
          // Workflow config — tells us which modules have an ENABLED workflow
          // (so "engine list is empty" can mean "not your turn", never falls
          // back to the legacy admin gate while a workflow is active).
          api.get("/approvals/workflows").catch(()=>({success:false})),
        ]);
        const wfOn={},wfRole={};
        if(wfRes.success&&Array.isArray(wfRes.data)) wfRes.data.forEach(w=>{
          wfOn[w.module]=!!w.enabled;
          // L1 ke role bhi rakho — engine ne abhi is item ko pakda na ho to
          // kam se kam "kaun approve karega" naam se bata sakein, "approver"
          // jaisa khokhla shabd nahi.
          const l1=(w.levels||[]).find(l=>Number(l.level_order)===1)||(w.levels||[])[0];
          if(l1) wfRole[w.module]=rolesLabel(l1.allowed_roles||l1.role);
        });
        const next = {
          mrs:    mrRes.success  ? mrRes.data   : [],
          pos:    poRes.success  ? poRes.data   : [],
          whmrs:  whmrRes.success? whmrRes.data : [],
          grns:   grnRes.success ? grnRes.data  : [],
          transfers: trRes.success ? trRes.data  : [],
          finance:[], centralized: apRes.success ? (apRes.data||[]) : [],
          wfOn, wfRole,
        };
        setData(next);
        apiCache.set(cacheKey, next, 30000);
        if(venRes.success&&Array.isArray(venRes.data)) setVendorList(venRes.data);
        // Sync MY actionable count back to parent KPI tile (not raw pending) —
        // so admin's tile is 0 when items are still on the PM's desk.
        if(onCountSync){
          const _mrMy=(next.centralized||[]).filter(i=>i._source==="material_request"&&i._canActNow!==false).length;
          const _poMy=(next.centralized||[]).filter(i=>i._source==="purchase_order"&&i._canActNow!==false).length;
          const _wh =(next.whmrs||[]).filter(m=>!m.status||m.status==="Pending").length;
          const _plMy=(next.centralized||[]).filter(i=>isPlantOrder(i)&&i._canActNow!==false).length;
          onCountSync(_mrMy+_poMy+_wh+_plMy);
        }
      } else {
        const [prRes,apRes,walRes,wpRes]=await Promise.all([
          api.get("/finance/payment-requests"),
          api.get("/approvals/pending?scope="+(canSeeAll?"all":"my")).catch(()=>({success:false})),
          // Wallet pending approvals — shown in the Finance tab (Option A: the
          // central drawer surfaces them; wallet keeps its own /wallets/* flow).
          isWalletApprover?api.get("/wallets/pending-approvals").catch(()=>({success:false})):Promise.resolve({success:false}),
          isWalletApprover?api.get("/wallets/photo-policy").catch(()=>({success:false})):Promise.resolve({success:false}),
        ]);
        const next = {
          mrs:[], pos:[], whmrs:[], grns:[], transfers:[],
          finance:(prRes.success?prRes.data:[]).filter(p=>p.status==="pending"||p.status==="Pending"),
          centralized:apRes.success?apRes.data||[]:[],
          wallet: walRes.success?(walRes.data||[]):[],
          walletPhotoPolicy: wpRes.success?(wpRes.data||{}):{},
        };
        setData(next);
        apiCache.set(cacheKey, next, 30000);
      }
    }catch(e){ setSaveErr("Data load failed"); }
    setLoading(false);
  };

  useEffect(()=>{load();},[]);

  // Smart default tab: if Requests tab would be empty but Warehouse has pending
  // items, jump straight to Warehouse tab so user isn't confused by 0
  useEffect(()=>{
    if(mode!=="materials"||loading)return;
    const mrReq=(data.mrs||[]).filter(m=>m.stage==="Requested").length+(data.centralized||[]).filter(isPlantOrder).length;
    const whP  =(data.whmrs||[]).filter(m=>!m.status||m.status==="Pending").length;
    if(mrReq===0&&whP>0&&activeTab==="mr") setActiveTab("warehouse");
  },[loading]);

  // Centralized approve/reject
  const approveItem=async(id)=>{
    const ci=(data.centralized||[]).find(c=>c.id===id);
    if(ci&&ci.open_dup&&!(await confirmMrOpenApprove(ci))) return;   // isi site par pehle se open MR (9 Dec 2026)
    setSaveErr("");setActing(p=>({...p,["c"+id]:"approving"}));
    try{
      const res=await api.patch("/approvals/"+id+"/action",{action:"approve"});
      if(res.success) {
        setData(p=>({...p,centralized:p.centralized.filter(c=>c.id!==id)}));
        // Cache is now stale — drop it so next drawer open refetches.
        apiCache.invalidate("approval-drawer");
        apiCache.invalidate("approval-counts");
      }
      else setSaveErr(res.message||"Approve failed");
    }catch(e){setSaveErr(e.message);}
    setActing(p=>({...p,["c"+id]:null}));
  };
  const rejectItem=async(id)=>{
    setSaveErr("");setActing(p=>({...p,["c"+id]:"rejecting"}));
    try{
      const res=await api.patch("/approvals/"+id+"/action",{action:"reject",remarks:rejectNote||"Rejected"});
      if(res.success){ setData(p=>({...p,centralized:p.centralized.filter(c=>c.id!==id)})); apiCache.refreshApprovals(); }
      else setSaveErr(res.message||"Reject failed");
    }catch(e){setSaveErr(e.message);}
    setActing(p=>({...p,["c"+id]:null}));
    setRejectId(null);setRejectNote("");
  };

  const approveMR=async(id,approvedQty)=>{
    const om=(data.mrs||[]).find(m=>m.id===id);
    if(om&&om.open_dup&&!(await confirmMrOpenApprove(om))) return;   // isi site par pehle se open MR (9 Dec 2026)
    setSaveErr(""); setActing(p=>({...p,[id]:"approving"}));
    try{
      const mr=(data.mrs||[]).find(m=>m.id===id);
      const qty=approvedQty||mr?.quantity||null;
      const res=await api.patch("/procurement/mrs/"+id+"/approve",{
        action:"Approved",
        approved_qty:qty,
      });
      if(res.success===false) { setSaveErr(res.message||"Approve failed"); }
      else {
        // Update MR in-place — moves to "Approved" tab via stage filter (NOT remove)
        setData(p=>({...p,mrs:(p.mrs||[]).map(m=>m.id===id?{...m,stage:"Approved",mr_status:"Approved",mat_status:"Pending",approved_qty:qty}:m)}));
      }
    }catch(e){ setSaveErr(e.message); }
    setActing(p=>({...p,[id]:null}));
  };
  const rejectMR=async(id)=>{
    setSaveErr(""); setActing(p=>({...p,[id]:"rejecting"}));
    try{
      const res=await api.patch("/procurement/mrs/"+id+"/approve",{
        action:"Rejected",
        rejected_reason:rejectNote||"Rejected by admin",
      });
      if(res.success===false) { setSaveErr(res.message||"Reject failed"); }
      else {
        // Update in-place — moves to "Rejected" tab
        setData(p=>({...p,mrs:(p.mrs||[]).map(m=>m.id===id?{...m,stage:"Rejected",mr_status:"Rejected",rejected_reason:rejectNote||"Rejected by admin"}:m)}));
      }
    }catch(e){ setSaveErr(e.message); }
    setActing(p=>({...p,[id]:null}));
    setRejectId(null); setRejectNote("");
  };
  const approvePR=async(id)=>{
    setSaveErr(""); setActing(p=>({...p,["pr"+id]:"approving"}));
    try{
      const res=await api.put("/finance/payment-requests/"+id+"/approve",{action:"approve"});
      if(res.success===false) { setSaveErr(res.message||"Approve failed"); }
      else { setData(p=>({...p,finance:p.finance.filter(f=>f.id!==id)})); }
    }catch(e){ setSaveErr(e.message); }
    setActing(p=>({...p,["pr"+id]:null}));
  };
  const rejectPR=async(id)=>{
    setSaveErr(""); setActing(p=>({...p,["pr"+id]:"rejecting"}));
    try{
      const res=await api.put("/finance/payment-requests/"+id+"/approve",{action:"reject",note:rejectNote});
      if(res.success===false) { setSaveErr(res.message||"Reject failed"); }
      else { setData(p=>({...p,finance:p.finance.filter(f=>f.id!==id)})); }
    }catch(e){ setSaveErr(e.message); }
    setActing(p=>({...p,["pr"+id]:null}));
    setRejectId(null); setRejectNote("");
  };

  // ── My/All scope filter ──────────────────────────────────────────────
  // "my"  → only items where it's the user's turn (_canActNow). Items without
  //         the flag (legacy finance PRs) default to actionable.
  // "all" → everything (read-only cards for items waiting on someone else).
  const inScope = (i) => apprScope === "all" ? true : (i._canActNow !== false);

  // ── Data splits by category ──────────────────────────────────────────
  // Design items can come from two paths:
  // 1. Source-table path: drawings not in approval_requests → addSrc sets _source="design"
  // 2. Centralized path: drawings submitted via POST /approvals/submit → _source undefined but module="Design Approval"
  const designItems   = data.centralized.filter(i=>(i._source==="design"||i.module==="Design Approval")&&inScope(i));
  // NOTE: purchase_order is NOT here — POs live in the Materials drawer (PO tab),
  // not the Pending Approvals (Finance) tab. Keeping it out prevents the same
  // PO being shown/counted in both drawers.
  // custody_use (24 Oct 2026): Material Zimmedari — doosre task me lagane ki manzoori (zimmedar / Admin).
  const financeItems  = data.centralized.filter(i=>["ra_bill","wo_amendment","ce_amendment","auto_invoice","labour_rate","salary_edit","attendance_review","custody_use"].includes(i._source)&&inScope(i));
  const paymentItems  = [
    ...data.centralized.filter(i=>i._source==="payment_request"&&inScope(i)),
    ...data.finance.filter(pf=>!data.centralized.some(c=>c._source_id===pf.id&&c._source==="payment_request")),
  ];
  // Wallet pending approvals — WHOSE TURN comes from the approval engine.
  // /wallets/pending-approvals lists every pending wallet txn of the company;
  // it used to be shown with buttons to every approver, so an accountant saw
  // Approve on a request waiting for the PM and got 403 on click. Each row now
  // carries engine_request_id; we match it to the /approvals/pending row
  // (_source "wallet_expense") and use that row's _canActNow / _waitingOn.
  //   engine row mine          → buttons
  //   engine row, not mine     → "Waiting on X" (only in All)
  //   no engine request at all → workflow OFF, legacy path = admin only
  const _walletEngine=new Map(data.centralized.filter(c=>c._source==="wallet_expense").map(c=>[String(c._source_id??c.ref_id),c]));
  const walletAll = mode==="approvals" ? (data.wallet||[]).map(w=>{
    const e=_walletEngine.get(String(w.txn_id))||null;
    const _canActNow = w.engine_request_id ? (!!e&&e._canActNow!==false) : isAdminUser;
    return {...w,_canActNow,_eng:e};
  }) : [];
  const walletItems = walletAll.filter(inScope);

  // ── MR filtered list (site + material search) ──
  //
  // "Requests" ka matlab hai APPROVAL abhi baaki hai — aur wo sirf mr_status
  // batata hai. Pehle yahan server ka `stage` dekha jaata tha, par `stage`
  // maal ki position hai (Ordered/Received) aur wo approval ko dhak deta tha:
  // bina approve hue MR ko site ne "Ordered" mark kar diya to drawer me wo
  // Requests se gayab ho jaata tha — Procurement page 7 pending dikhata aur
  // ye drawer 0, aur PM us par approve kar hi nahi paata tha.
  // Ab dono baatein alag: approval baaki = Requests, warna maal wala stage.
  const mrAwaitingAppr = m => m.mr_status==="Pending"||m.mr_status==="Requested";
  const mrAtStage = (m,s) => s==="Requested" ? mrAwaitingAppr(m) : (!mrAwaitingAppr(m)&&m.stage===s);
  // Plant order (Production Plant ka concrete / hot-mix) — MR ki Requests me sabse
  // upar (4 Dec 2026, Prafull). Engine me nahi; RMC ka Approve tick hi taala hai.
  const plantAll = data.centralized.filter(isPlantOrder);
  const mrSiteList = ["All",...Array.from(new Set([...data.mrs.map(m=>m.project_name||"—"),...plantAll.map(i=>i.project_name)].filter(Boolean)))];
  const plantShown = plantAll.filter(i=>inScope(i)&&(mrSite==="All"||i.project_name===mrSite)
    &&(!mrSearch||String(i.title||"").toLowerCase().includes(mrSearch.toLowerCase())));
  const mrFiltered = s => data.mrs.filter(m=>{
    if(!mrAtStage(m,s)) return false;
    if(mrSite!=="All"&&(m.project_name||"—")!==mrSite) return false;
    if(mrSearch&&!m.item_name.toLowerCase().includes(mrSearch.toLowerCase())) return false;
    return true;
  });
  const mrByStage  = s => data.mrs.filter(m=>mrAtStage(m,s)); // unfiltered count for badge

  // ── PO splits ──
  // POs awaiting sign-off carry approval_status='Draft' (ProcurementModule's
  // vocabulary) — legacy rows may use 'Pending'/NULL. Without 'Draft' here the
  // engine counted them in the tile while the drawer hid them (tile≠drawer).
  // Cancel/close ho chuka PO kabhi "approval ka intezar" nahi karta — uska
  // approval_status 'Draft' hi pada rehta hai, isliye wo drawer me hamesha
  // ke liye khada dikhta tha (engine use kabhi track nahi karta, isliye uspar
  // koi approver bhi nahi hota tha). Backend ka self-heal ye baat pehle se
  // jaanta hai; screen ab uske saath hai.
  const poDead = p => ["Cancelled","Closed"].includes(p.po_status||p.poStatus);
  const pendingPOs  = data.pos.filter(p=>!poDead(p)&&(!p.approval_status||p.approval_status==="Pending"||p.approval_status==="Draft"));
  const approvedPOs = data.pos.filter(p=>p.approval_status==="Approved");

  // ── Warehouse splits ──
  const whPendingMRs   = data.whmrs.filter(m=>!m.status||m.status==="Pending");
  const whApprovedMRs  = data.whmrs.filter(m=>m.status==="Approved"||m.status==="Issued");
  const recentGRNs     = data.grns.filter(g=>!g.cancelled_at).slice(0,20);   // hatayi gayi store GRN (12 Oct 2026) nahi
  const recentTransfers= data.transfers.slice(0,20);

  // ── Engine-driven approvability (materials mode) ──
  // /approvals/pending is already filtered by role AND current level on the
  // backend, so "this MR/PO id is in the list" === "this user may act now".
  // Sequential L1:PM → L2:Admin → PM sees buttons first; after PM approves,
  // only admin does. When a workflow is ENABLED the engine list is the ONLY
  // authority (an empty list means "not your turn", even for admin). The
  // legacy admin-only gate applies ONLY when the module has no enabled
  // workflow at all.
  // String()-normalize ids — engine ref_id and source row id can differ in
  // type (number vs string) across endpoints; loose-key the Set so .has works.
  // Two sets per module:
  //   *Known  = EVERY pending item the engine returned (actionable or waiting)
  //   *Act    = only items with _canActNow (truly my turn right now)
  const mrKnown=new Set(data.centralized.filter(i=>i._source==="material_request").map(i=>String(i._source_id)));
  const poKnown=new Set(data.centralized.filter(i=>i._source==="purchase_order").map(i=>String(i._source_id)));
  const mrAct=new Set(data.centralized.filter(i=>i._source==="material_request"&&i._canActNow!==false).map(i=>String(i._source_id)));
  const poAct=new Set(data.centralized.filter(i=>i._source==="purchase_order"&&i._canActNow!==false).map(i=>String(i._source_id)));
  const mrWfOn=!!(data.wfOn&&data.wfOn["Material Request"]);
  const poWfOn=!!(data.wfOn&&data.wfOn["Purchase Order (PO)"]);
  // If the engine knows this item, trust _canActNow EXCLUSIVELY — never fall
  // back to the admin gate (that would wrongly grant buttons on a PM-turn item
  // if the workflow fetch was stale/failed). The admin fallback applies ONLY
  // to items the engine doesn't track AND when no workflow is enabled.
  // Roles & Access (5 Oct 2026): MR approve = Procurement → APPROVE tick (server
  // PATCH /procurement/mrs/:id/approve) — chain ki baari ke saath dono chahiye.
  const canProcApprove=can("Procurement","approve");
  const canActOnMr=(id)=>canProcApprove&&(mrKnown.has(String(id))?mrAct.has(String(id)):(!mrWfOn&&isAdminUser));
  const canActOnPo=(id)=>poKnown.has(String(id))?poAct.has(String(id)):(!poWfOn&&isAdminUser);
  // Waiting-on label (for read-only cards in the All view).
  // Poora item rakhte hain, sirf _waitingOn string nahi — card ko naam
  // (_waitingOnName/+N) aur escalation ki wajah dono chahiye.
  const mrWaitMap=new Map(data.centralized.filter(i=>i._source==="material_request").map(i=>[String(i._source_id),i]));
  const poWaitMap=new Map(data.centralized.filter(i=>i._source==="purchase_order").map(i=>[String(i._source_id),i]));
  // My/All scope applied only to the pending-approval stage; status tabs
  // (Approved/Ordered/Delivered, approved POs) always show everything.
  const mrScoped=(s)=>mrFiltered(s).filter(m=>apprScope==="all"||s!=="Requested"||canActOnMr(m.id));
  const pendingPOsScoped=apprScope==="all"?pendingPOs:pendingPOs.filter(p=>canActOnPo(p.id));
  // Engine ne is item ko abhi tracked nahi kiya (ya karega hi nahi) to bhi
  // "Waiting on approver" likhna kuch nahi batata. Aise me Settings me
  // likha L1 ka role dikhate hain — "Waiting on Project Manager / Admin".
  const waitFor=(mod,it)=>waitingText(it)||(data.wfRole&&data.wfRole[mod])||"approver";

  // ── My/All toggle badge counts ──
  // Material sources (MR/PO) belong to the Materials drawer — exclude them from
  // the Pending Approvals (Design/Finance/Payment) counts so the badge matches
  // what this drawer actually shows.
  const _isMatSrc=(i)=>i._source==="material_request"||i._source==="purchase_order"||isPlantOrder(i);
  const _financePR=data.finance.filter(pf=>!data.centralized.some(c=>c._source_id===pf.id&&c._source==="payment_request")).length;
  // wallet_expense engine rows are shown as wallet cards (walletAll), so they
  // are left out of the centralized part — earlier one wallet txn counted twice.
  const myCount = mode==="approvals"
    ? data.centralized.filter(i=>!_isMatSrc(i)&&i._source!=="wallet_expense"&&i._canActNow!==false).length + _financePR + walletAll.filter(w=>w._canActNow).length
    : mrByStage("Requested").filter(m=>canActOnMr(m.id)).length + pendingPOs.filter(p=>canActOnPo(p.id)).length + whPendingMRs.length + plantAll.filter(i=>i._canActNow!==false).length;
  const allCount = mode==="approvals"
    ? data.centralized.filter(i=>!_isMatSrc(i)&&i._source!=="wallet_expense").length + _financePR + walletAll.length
    : mrByStage("Requested").length + pendingPOs.length + whPendingMRs.length + plantAll.length;

  const totalCount = mode==="approvals"
    ? designItems.length+financeItems.length+paymentItems.length+walletItems.length
    : mrByStage("Requested").length + pendingPOs.length + whPendingMRs.length + plantAll.length;

  const fmtAmt=n=>n>=100000?`₹${(n/100000).toFixed(1)}L`:n>=1000?`₹${(n/1000).toFixed(0)}K`:`₹${n}`;

  const SectionHead=({label,count,color,bg,bdr})=>(
    <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 16px",background:bg,borderBottom:"1px solid "+bdr,borderTop:"1px solid "+bdr,marginTop:8}}>
      <span style={{fontSize:11,fontWeight:700,color,textTransform:"uppercase",letterSpacing:"0.6px"}}>{label}</span>
      <span style={{background:color,color:"white",fontSize:10,fontWeight:700,padding:"1px 7px",borderRadius:20}}>{count}</span>
    </div>
  );

  const ApproveRejectBtns=({id,prefix="",onApprove,onReject})=>{
    const key=prefix+id;
    const act=acting[key];
    if(rejectId===key) return(
      <div style={{display:"flex",flexDirection:"column",gap:5,marginTop:8}}>
        <input value={rejectNote} onChange={e=>setRejectNote(e.target.value)} placeholder={t("projects.reject_karne_ka_reason")}
          style={{width:"100%",padding:"6px 9px",borderRadius:6,border:"1.5px solid "+T.redM,fontSize:11.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
        <div style={{display:"flex",gap:5}}>
          <button onClick={()=>{setRejectId(null);setRejectNote("");}} style={{flex:1,padding:"5px",borderRadius:6,background:T.surface,border:"1px solid "+T.b1,fontSize:11,cursor:"pointer",color:T.t3}}>{t("common.cancel")}</button>
          <button onClick={onReject} style={{flex:2,padding:"5px",borderRadius:6,background:T.red,border:"none",color:"white",fontSize:11,fontWeight:700,cursor:"pointer"}}>{act==="rejecting"?"...":t("projects.confirm_reject")}</button>
        </div>
      </div>
    );
    return(
      <div style={{display:"flex",gap:6,marginTop:8}}>
        <button onClick={()=>setRejectId(key)} disabled={!!act}
          style={{flex:1,padding:"6px",borderRadius:6,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:11,fontWeight:600,cursor:"pointer"}}>
         {t("common.reject")}
        </button>
        <button onClick={onApprove} disabled={!!act}
          style={{flex:2,padding:"6px",borderRadius:6,background:act==="approving"?T.b1:T.grn,border:"none",color:"white",fontSize:11,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>
          {act==="approving"?t("common.approving"):t("common.approve")}
        </button>
      </div>
    );
  };

  const CentralCard=({item})=>{
    const modColors={"Material Request":T.amb,"Design Approval":"#7C3AED","Purchase Order (PO)":T.blu,"RA Bill":"#0891B2","Subcon WO Amendment":"#EA580C","Payment Request":T.blu,"Material Site Transfer":"#059669","Material Issue":"#059669","Salary Edit":"#DB2777","Attendance Review":"#0D9488"};
    const mc=modColors[item.module]||T.slt;
    const act=acting["c"+item.id];
    const src=item._source;
    const srcAction=async(actionType)=>{
      const key="c"+item.id;
      const isRej=actionType==="reject"||actionType==="Rejected";
      const isRevise=actionType==="Revision"||actionType==="revise";
      if(!isRej&&!isRevise&&item.open_dup&&!(await confirmMrOpenApprove(item))) return;   // isi site par pehle se open MR (9 Dec 2026)
      // Revision (and reject) must capture a reason — sender and history both rely on it.
      // Cancel if user clears the prompt.
      // isDesign: both source AND centralized Design Approval items need the design prompts
      const isDesign = src==="design" || item.module==="Design Approval";
      let revisionNote=null, rejectNote=null;
      if((isDesign||src==="purchase_order")&&isRevise){
        const promptMsg=src==="purchase_order"
          ? "Revision note (compulsory) — procurement team ko kya badalna hai?\n\nExample: \"Vendor change karo — better rate available\""
          : "Revision note (compulsory) — designer ko kya badalna hai?\n\nExample: \"Footing depth 1.2m karein, parapet height 4ft tak badhaaye\"";
        revisionNote=await window.promptAsync(promptMsg);
        if(!revisionNote||!revisionNote.trim()){
          if(revisionNote!==null) window.alert(t("projects.revision_note_required"));
          return;
        }
      } else if((isDesign||src==="purchase_order")&&isRej){
        const promptMsg=src==="purchase_order"
          ? "Rejection reason (compulsory) — PO kyu reject ho rahi hai?"
          : "Rejection reason — drawing kyu reject ho rahi hai?";
        rejectNote=await window.promptAsync(promptMsg);
        if(!rejectNote||!rejectNote.trim()){
          if(rejectNote!==null) window.alert(t("projects.rejection_reason_required"));
          return;
        }
      } else if(src==="custody_use"&&isRej){
        // Material Zimmedari manzoori — Nahi par wajah zaroori (server bhi maangta hai).
        rejectNote=await window.promptAsync({ message: t("custody.use_reject_prompt"), multiline: true, cancelLabel: t("common.cancel") });
        if(rejectNote==null) return;
        if(!String(rejectNote).trim()){ window.alert(t("custody.use_reject_need")); return; }
      } else if(src==="auto_invoice"&&isRej){
        // Draft invoice hatana = delete — server wajah maangta hai (5 Oct 2026,
        // utils/deleteSnapshot needReason; kam se kam 3 akshar). Wahi prompt jo TabEstimate me hai.
        rejectNote=await window.promptAsync({ message: t("estimate.invoice_delete_reason_prompt", { no: item.ref_no || item.title || "" }), multiline: true, cancelLabel: t("common.cancel") });
        if(rejectNote==null) return;
        if(String(rejectNote).trim().length<3){ window.alert(t("estimate.reason_min_3")); return; }
      }
      setSaveErr("");setActing(p=>({...p,[key]:isRej?"rejecting":isRevise?"revising":"approving"}));
      try{
        let res;
        if(item._request_id){
          // UNIFIED ENGINE: item is enrolled in the central approval workflow —
          // always act through the engine so multi-level hierarchy is enforced.
          const centralAction=isRevise?"revise":isRej?"reject":"approve";
          const centralRemarks=isRevise?revisionNote?.trim():isRej?rejectNote?.trim():undefined;
          res=await api.patch("/approvals/"+item._request_id+"/action",{action:centralAction,remarks:centralRemarks});
        } else if(src==="design"){
          const status=isRevise?"Revision":isRej?"Rejected":"Approved";
          const note=status==="Revision"?revisionNote.trim():(status==="Rejected"?rejectNote.trim():undefined);
          res=await api.patch("/design/drawings/"+item._source_id+"/status",{status,note});
        } else if(src==="material_request"){
          res=await api.patch("/procurement/mrs/"+item._source_id+"/approve",{action:isRej?"Rejected":"Approved",approved_qty:item.quantity||null});
        } else if(src==="payment_request"){
          res=await api.put("/finance/payment-requests/"+item._source_id+"/approve",{action:isRej?"reject":"approve"});
        } else if(src==="purchase_order"){
          if (isRej) res=await api.patch("/procurement/pos/"+item._source_id+"/reject",{note:rejectNote.trim()});
          else if (isRevise) res=await api.patch("/procurement/pos/"+item._source_id+"/revise",{note:revisionNote.trim()});
          else res=await api.patch("/procurement/pos/"+item._source_id+"/approve",{approved_by:""});
        } else if(src==="ra_bill"){
          res=await api.patch("/subcon/ra-bills/"+item._source_id+"/status",{status:isRej?"Rejected":"Approved"});
        } else if(src==="wo_amendment"){
          res=await api.patch("/subcon/amendments/"+item._source_id+"/action",{status:isRej?"Rejected":"Approved"});
        } else if(src==="ce_amendment"){
          res=await api.patch("/customer-estimates/amendments/"+item._source_id+"/action",{status:isRej?"Rejected":"Approved"});
        } else if(src==="auto_invoice"){
          // Approve → /invoices/:id/confirm flips Draft→Submitted.
          // Reject → soft-delete (DELETE /invoices/:id). Both feed back into
          // the central drawer's "remove from list" finishing step.
          if (isRej) {
            res = await api.del("/customer-estimates/invoices/"+item._source_id+"?reason="+encodeURIComponent(String(rejectNote||"").trim()));
          } else {
            res = await api.patch("/customer-estimates/invoices/"+item._source_id+"/confirm");
          }
        } else if(src==="labour_rate"){
          res=await api.patch("/approvals/labour-rate/"+item._source_id+"/action",{action:isRej?"reject":"approve"});
        } else if(src==="salary_edit"){
          res=await api.patch("/payroll/salary-edit-requests/"+item._source_id,{status:isRej?"rejected":"approved"});
        } else if(src==="custody_use"){
          res=await api.post("/material-custody/use-requests/"+item._source_id+"/"+(isRej?"reject":"approve"),isRej?{note:String(rejectNote).trim()}:{});
        } else if(src==="attendance_review"){
          // Out-of-fence punch — approve keeps the session/Present; reject undoes it
          res=await api.patch("/attendance-sessions/sessions/"+item._source_id+"/review",{action:isRej?"reject":"approve"});
        } else {
          // Centralized engine path (approval_requests). For Design revise, send "revise" action.
          const centralAction = isRevise ? "revise" : isRej ? "reject" : "approve";
          const centralRemarks = isRevise ? revisionNote?.trim() : isRej ? rejectNote?.trim() : undefined;
          res=await api.patch("/approvals/"+item.id+"/action",{action:centralAction, remarks:centralRemarks});
        }
        if(res&&res.success!==false){
          setData(p=>({...p,centralized:p.centralized.filter(c=>c.id!==item.id)}));
          // 30 s wala snapshot bhi hatao — warna drawer dobara kholne par wahi item phir dikhta tha
          apiCache.refreshApprovals();
        }
        else setSaveErr((res&&res.message)||"Action failed");
      }catch(e){setSaveErr(e.message);}
      setActing(p=>({...p,["c"+item.id]:null}));
    };
    const isRaBill = src==="ra_bill";
    const isRaExpanded = isRaBill && expandedRa===item._source_id;
    const raDetail = isRaBill ? raItemsCache[item._source_id] : null;
    const isPO = src==="purchase_order";
    const isPoExpanded = isPO && expandedPo===item._source_id;
    const poDetail = isPO ? poCache[item._source_id] : null;
    const isCeAmend = src==="ce_amendment";
    const isCeAmendExpanded = isCeAmend && expandedCeAmend===item._source_id;
    const ceAmendDetail = isCeAmend ? ceAmendCache[item._source_id] : null;
    const toggleCeAmendExpand = ()=>{
      const next = isCeAmendExpanded ? null : item._source_id;
      setExpandedCeAmend(next);
      if (next && item.estimate_id) loadCeAmendDetail(item.estimate_id, item._source_id);
    };
    // Auto-bill draft expand state (PS-16)
    const isAutoInv = src==="auto_invoice";
    const isAutoInvExpanded = isAutoInv && expandedAutoInv===item._source_id;
    const autoInvDetail = isAutoInv ? autoInvCache[item._source_id] : null;
    const toggleAutoInvExpand = ()=>{
      const next = isAutoInvExpanded ? null : item._source_id;
      setExpandedAutoInv(next);
      if (next) loadAutoInvDetail(item._source_id);
    };
    const togglePoExpand = ()=>{
      const next = isPoExpanded ? null : item._source_id;
      setExpandedPo(next);
      if (next) loadPoDetail(next);
    };
    const goToProject = ()=>{
      if (!item.project_id || !onSelectProject) return;
      // Same source→tab map the Pulse action strip uses (module-level helper).
      onClose();
      onSelectProject({
        id:item.project_id, name:item.project_name,
        initialTab:approvalTab({_source:src,module:item.module}),
        // Estimate amendment: land on THAT estimate's Amendments tab rather
        // than the generic Estimate tab, so the approver sees what they are
        // approving without hunting for it.
        ...(isCeAmend && item.estimate_id
          ? { focusAmendment:{ estimate_id:item.estimate_id, amendment_id:item._source_id } }
          : {}),
      });
    };
    return(
      <div onClick={isPO ? (e)=>{ if(e.target===e.currentTarget||!e.target.closest("button")) togglePoExpand(); } : undefined}
        style={{background:T.surface,borderRadius:8,border:"1px solid "+T.b1,padding:"11px 13px",borderLeft:"3px solid "+mc,cursor:isPO?"pointer":"default",transition:"box-shadow .12s"}}
        onMouseEnter={isPO?(e)=>e.currentTarget.style.boxShadow=`0 2px 8px ${mc}33`:undefined}
        onMouseLeave={isPO?(e)=>e.currentTarget.style.boxShadow="none":undefined}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
          <div style={{flex:1}}>
            <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:3}}>
              <span style={{fontSize:9.5,fontWeight:700,color:mc,background:mc+"18",padding:"1px 7px",borderRadius:10,textTransform:"uppercase"}}>{item.module}</span>
              <span style={{fontSize:9.5,color:T.t4}}>{item.ref_no}</span>
              {src==="design"&&item.category&&<span style={{fontSize:9,color:T.t4}}>{item.category} · {item.drawing_type||"2D"}</span>}
            </div>
            <div style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{item.title}</div>
            <div style={{fontSize:10.5,color:T.t4,marginTop:2}}>{t("projects.item_by_submitted_by_namesrc", { item: item.project_name||"—", submitted_by_name: item.submitted_by_name, src: (!src||item._request_id)?" · L"+item.current_level+"/"+item.max_level:"" })}</div>
            <EstOverTag o={item.est_over}/>
            <MrOpenTag o={item.open_dup} more={item.open_dup_more} ack={item.open_ack}/>
            {/* Design — show drawing-status pill, view link, and last revision comment */}
            {src==="design"&&(
              <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:6,alignItems:"center"}}>
                {item.drawing_status==="Revision" && (
                  <span style={{fontSize:9.5,fontWeight:700,color:T.amb,background:T.ambL,border:`1px solid ${T.ambM}`,padding:"1px 7px",borderRadius:10,textTransform:"uppercase",letterSpacing:".3px"}}>{t("projects.revised")}</span>
                )}
                {item.file_url && (
                  <a href={item.file_url} target="_blank" rel="noreferrer"
                    style={{fontSize:11,fontWeight:700,color:T.blu,background:T.bluL,border:`1px solid ${T.bluM}`,padding:"3px 9px",borderRadius:6,textDecoration:"none",display:"inline-flex",alignItems:"center",gap:4}}>
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>{t("projects.view_drawingitem", { item: item.file_size ? ` (${item.file_size})` : "" })}</a>
                )}
              </div>
            )}
            {src==="design"&&item.last_revision_comment && (
              <div style={{marginTop:6,padding:"6px 10px",background:T.ambL,border:`1px solid ${T.ambM}`,borderLeft:`3px solid ${T.amb}`,borderRadius:6,fontSize:11,color:T.t2,lineHeight:1.5}}>
                <span style={{fontSize:9.5,fontWeight:700,color:T.amb,letterSpacing:".3px",textTransform:"uppercase",display:"block",marginBottom:2}}>{t("projects.last_revision_note")}</span>
                "{item.last_revision_comment}"
              </div>
            )}
            {src==="labour_rate"&&(
              <div style={{display:"flex",gap:8,alignItems:"center",marginTop:6,padding:"6px 10px",background:T.bluL,borderRadius:6,border:"1px solid "+T.bluM}}>
                <span style={{fontSize:11,color:T.t3}}>{t("projects.current")} <b style={{color:T.t2}}>₹{item.current_rate||0}/day</b></span>
                <span style={{fontSize:13,color:T.blu,fontWeight:700}}>→</span>
                <span style={{fontSize:11,color:T.t3}}>{t("projects.requested")} <b style={{color:T.blu}}>₹{item.requested_rate||0}/day</b></span>
                <span style={{fontSize:10,color:item.requested_rate>item.current_rate?T.amb:T.grn,fontWeight:700,marginLeft:"auto"}}>
                  {item.requested_rate>item.current_rate?"+":""}₹{(item.requested_rate||0)-(item.current_rate||0)}
                </span>
              </div>
            )}
            {src==="labour_rate"&&item.labour_type==="base_rate"&&(
              <div style={{marginTop:5,padding:"4px 9px",borderRadius:6,background:item.apply_scope==="all"?T.ambL:T.surfaceB,border:`1px solid ${item.apply_scope==="all"?T.ambM:T.b1}`,fontSize:10.5,color:item.apply_scope==="all"?T.amb:T.t3,fontWeight:600}}>
                {item.apply_scope==="all" ? t("projects.scope_apply_to_all_existing_workers") : t("projects.scope_new_appointments_only")}
              </div>
            )}
            {src==="labour_rate"&&item.notes&&<div style={{fontSize:11,color:T.t3,marginTop:4,fontStyle:"italic"}}>"{item.notes}"</div>}
            {src==="salary_edit"&&(
              <div style={{display:"flex",gap:8,alignItems:"center",marginTop:6,padding:"6px 10px",background:T.bluL,borderRadius:6,border:"1px solid "+T.bluM}}>
                <span style={{fontSize:11,color:T.t3}}>{t("projects.current")} <b style={{color:T.t2}}>{fmtAmt(item.old_amount||0)}</b></span>
                <span style={{fontSize:13,color:T.blu,fontWeight:700}}>→</span>
                <span style={{fontSize:11,color:T.t3}}>{t("projects.requested")} <b style={{color:T.blu}}>{fmtAmt(item.new_amount||0)}</b></span>
                <span style={{fontSize:10,color:item.new_amount<item.old_amount?T.amb:T.grn,fontWeight:700,marginLeft:"auto"}}>
                  {item.new_amount<item.old_amount?"−":"+"}{fmtAmt(Math.abs((item.new_amount||0)-(item.old_amount||0)))}
                </span>
              </div>
            )}
            {src==="salary_edit"&&item.notes&&<div style={{fontSize:11,color:T.t3,marginTop:4,fontStyle:"italic"}}>"{item.notes}"</div>}
            {/* Entry Edit (26 Nov 2026): notes me "Wajah: …" + har badlav ek line (Budget: 25L → 30L) */}
            {item.module==="Entry Edit"&&item.notes&&(
              <div data-testid="entry-edit-notes" style={{marginTop:6,padding:"6px 10px",background:T.surfaceB,border:"1px solid "+T.b1,borderRadius:6,fontSize:11,color:T.t2,lineHeight:1.55,whiteSpace:"pre-line",wordBreak:"break-word"}}>
                <span style={{fontSize:9.5,fontWeight:700,color:T.t4,letterSpacing:".3px",textTransform:"uppercase",display:"block",marginBottom:2}}>{t("entry_edit.notes_title")}</span>
                {item.notes}
              </div>
            )}
            {item.module==="Subcon WO Amendment"&&(item._amend_new!=null||item._amend_reason)&&(<>
              {item._amend_old!=null&&item._amend_new!=null&&(
                <div style={{display:"flex",gap:8,alignItems:"center",marginTop:6,padding:"6px 10px",background:T.bluL,borderRadius:6,border:"1px solid "+T.bluM,flexWrap:"wrap"}}>
                  <span style={{fontSize:11,color:T.t3}}>{t("projects.old_wo")} <b style={{color:T.t2}}>{fmtAmt(item._amend_old)}</b></span>
                  <span style={{fontSize:13,color:T.blu,fontWeight:700}}>→</span>
                  <span style={{fontSize:11,color:T.t3}}>{t("projects.new_wo")} <b style={{color:T.blu}}>{fmtAmt(item._amend_new)}</b></span>
                  {item._amend_delta!=null&&item._amend_delta!==0&&(
                    <span style={{fontSize:10,color:item._amend_delta>0?T.amb:T.grn,fontWeight:700,marginLeft:"auto"}}>
                      {item._amend_delta>0?"▲ +":"▼ −"}{fmtAmt(Math.abs(item._amend_delta))}
                    </span>
                  )}
                </div>
              )}
              {item._amend_reason&&<div style={{fontSize:11,color:T.t3,marginTop:4,fontStyle:"italic"}}>{t("projects.reason_amend_reason", { _amend_reason: item._amend_reason })}</div>}
            </>)}
            {src==="attendance_review"&&(
              <div style={{display:"flex",gap:8,alignItems:"center",marginTop:6,padding:"6px 10px",background:"#F0FDFA",borderRadius:6,border:"1px solid #99F6E4",flexWrap:"wrap"}}>
                <span style={{fontSize:11,color:T.t2}}>🕐 {item.punch_at?new Date(item.punch_at).toLocaleString("en-IN",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",year:"2-digit"}):"—"}</span>
                <PunchPlaces style={{fontSize:11}} s={{punch_in_at:item.punch_at,punch_in_lat:item.punch_lat,punch_in_lng:item.punch_lng,punch_out_at:item.punch_out_at,punch_out_lat:item.punch_out_lat,punch_out_lng:item.punch_out_lng}}/>
                <span style={{fontSize:10.5,color:T.amb,fontWeight:600,width:"100%"}}>{t("projects.geofence_ke_bahar_punch_approve_present")}</span>
              </div>
            )}
          </div>
          {item.amount>0&&src!=="labour_rate"&&src!=="salary_edit"&&<span style={{fontSize:13,fontWeight:700,color:mc,flexShrink:0}}>{fmtAmt(item.amount)}</span>}
        </div>
        {(!src||item._request_id)&&item.max_level>0&&(
          <div style={{display:"flex",gap:4,margin:"6px 0",alignItems:"center"}}>
            {Array.from({length:item.max_level},(_,i)=>{
              const lvl=i+1;const done=lvl<item.current_level;const pending=lvl===item.current_level;
              return <div key={i} style={{display:"flex",alignItems:"center",gap:3}}>
                <div style={{width:16,height:16,borderRadius:"50%",background:done?"#059669":pending?mc:"#E5E7EB",display:"flex",alignItems:"center",justifyContent:"center",fontSize:8,fontWeight:700,color:done||pending?"white":"#9CA3AF"}}>{done?"✓":"L"+(lvl)}</div>
                {i<item.max_level-1&&<div style={{width:16,height:2,background:done?"#059669":"#E5E7EB"}}/>}
              </div>;
            })}
            <span style={{fontSize:9.5,color:T.t4,marginLeft:4}}>{t("projects.pending_item", { item: item.pending_role||"—" })}</span>
          </div>
        )}
        {/* Escalation note — level had no eligible approver for this project */}
        {item._escalated&&(
          <div style={{margin:"4px 0 2px",padding:"5px 9px",borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,fontSize:10.5,color:T.amb,fontWeight:600,display:"flex",alignItems:"center",gap:5}}>
            <span>⚠</span>
            <span>{t("projects.is_project_pe_koi_item_assigned", { item: item._escalatedFrom||"approver" })}</span>
          </div>
        )}
        {/* Inline PO detail panel — expand on card click */}
        {isPO&&isPoExpanded&&(
          <div style={{marginTop:8,paddingTop:9,borderTop:`1px solid ${T.b1}`}} onClick={e=>e.stopPropagation()}>
            {poLoading===item._source_id&&!poDetail?(
              <div style={{textAlign:"center",padding:"14px 0",color:T.t4,fontSize:11.5}}>
                <div style={{width:16,height:16,border:`2px solid ${T.b1}`,borderTopColor:T.blu,borderRadius:"50%",animation:"spin .8s linear infinite",margin:"0 auto 5px"}}/>
               {t("projects.loading_po")}
              </div>
            ):poDetail?(<>
              {/* PO header row */}
              <div style={{display:"flex",gap:8,fontSize:10.5,color:T.t3,marginBottom:6,flexWrap:"wrap"}}>
                {poDetail.expected_delivery&&<span>{t("projects.delivery_2")} <b style={{color:T.t1}}>{String(poDetail.expected_delivery).split("T")[0]}</b></span>}
                {poDetail.delivery_site&&<span>📍 {poDetail.delivery_site}</span>}
                {poDetail.notes&&<span style={{fontStyle:"italic",color:T.t4}}>"{poDetail.notes}"</span>}
              </div>
              {/* Items list */}
              <div className="gbf-box" style={{border:`1px solid ${T.b1}`,borderRadius:6,overflow:"hidden",fontSize:10.5,background:T.surfaceB}}>
                <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1.7fr 36px 50px 60px 70px",background:"#1E293B",padding:"5px 8px",gap:4}}>
                  {["Description","Unit","Qty","Rate","Amount"].map((h,i)=>(
                    <div key={h} style={{fontSize:8.5,fontWeight:700,color:"rgba(255,255,255,.55)",textAlign:i>1?"right":"left",textTransform:"uppercase"}}>{h}</div>
                  ))}
                </div>
                {(poDetail.items||[]).length===0&&<div style={{padding:"12px 0",textAlign:"center",color:T.t4}}>{t("common.no_items_2")}</div>}
                {(poDetail.items||[]).map(it=>{
                  const amt = (Number(it.quantity)||0)*(Number(it.rate)||0);
                  return(
                    <div key={it.id} style={{display:"grid",gridTemplateColumns:"1.7fr 36px 50px 60px 70px",padding:"5px 8px",gap:4,borderTop:`1px solid ${T.b1}`,alignItems:"center",background:T.surface}}>
                      <div style={{color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.description}</div>
                      <div style={{color:T.t3}}>{it.unit}</div>
                      <div style={{color:T.t1,textAlign:"right",fontWeight:600}}>{Number(it.quantity)||0}</div>
                      <div style={{color:T.blu,textAlign:"right"}}>₹{Number(it.rate||0).toLocaleString("en-IN")}</div>
                      <div style={{color:T.grn,textAlign:"right",fontWeight:700}}>₹{amt.toLocaleString("en-IN")}</div>
                    </div>
                  );
                })}
                <div style={{display:"grid",gridTemplateColumns:"1.7fr 36px 50px 60px 70px",padding:"6px 8px",gap:4,borderTop:`2px solid ${T.b1}`,background:T.bluL,alignItems:"center"}}>
                  <div style={{gridColumn:"1 / 5",textAlign:"right",fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase"}}>{t("common.total")}</div>
                  <div style={{textAlign:"right",fontSize:11,fontWeight:800,color:T.blu}}>₹{Number(poDetail.total_amount||0).toLocaleString("en-IN")}</div>
                </div>
              </div>
            </>):null}
          </div>
        )}

        {/* Inline View detail toggle for PO — sits above action row */}
        {isPO&&(
          <button onClick={togglePoExpand}
            style={{marginTop:7,width:"100%",padding:"5px",borderRadius:6,background:isPoExpanded?T.bluL:"transparent",border:`1px solid ${isPoExpanded?T.bluM:T.b2}`,color:isPoExpanded?T.blu:T.t3,fontSize:10.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
            <span style={{fontSize:8}}>{isPoExpanded?"▲":"▼"}</span>
            {isPoExpanded?t("projects.hide_detail"):t("projects.view_detail")}
          </button>
        )}
        {/* Action buttons — only when it's the viewer's turn (_canActNow).
            In the "All" view, items waiting on someone else show a read-only
            badge instead of buttons. */}
        {item._canActNow===false
          ?<div style={{marginTop:8,padding:"7px 10px",borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,display:"flex",flexDirection:"column",gap:2}}>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                <span style={{fontSize:11.5}}>⏳</span>
                <span style={{fontSize:11,color:T.t3}}>{t("projects.waiting_on")} <b style={{color:T.amb}}>{waitingText(item)||"approver"}</b></span>
              </div>
              {escalationNote(item)&&<span style={{fontSize:10,color:T.t3,paddingLeft:17.5}}>{escalationNote(item)}</span>}
            </div>
          :<div style={{display:"flex",gap:6,marginTop:8}} onClick={e=>e.stopPropagation()}>
            <button onClick={()=>srcAction("reject")} disabled={!!act}
              style={{flex:1,padding:"6px",borderRadius:6,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:11,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>
              {act==="rejecting"?"...":t("common.reject")}
            </button>
            {(src==="design"||item.module==="Design Approval"||isPO)&&(
              <button onClick={()=>srcAction("Revision")} disabled={!!act}
                style={{flex:1,padding:"6px",borderRadius:6,background:"#DBEAFE",border:"1px solid #93C5FD",color:"#1D4ED8",fontSize:11,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>
                {act==="revising"?"...":t("projects.revise")}
              </button>
            )}
            <button onClick={()=>srcAction("approve")} disabled={!!act}
              style={{flex:isPO?1:2,padding:"6px",borderRadius:6,background:act==="approving"?T.b1:T.grn,border:"none",color:"white",fontSize:11,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>
              {act==="approving"?t("common.approving"):t("common.approve")}
            </button>
          </div>}
        {isRaBill&&(
          <button onClick={()=>{
              const next=isRaExpanded?null:item._source_id;
              setExpandedRa(next);
              if(next) loadRaDetail(next);
            }}
            style={{marginTop:7,width:"100%",padding:"6px 8px",borderRadius:6,background:isRaExpanded?T.bluL:"transparent",border:`1px solid ${isRaExpanded?T.bluM:T.b1}`,color:isRaExpanded?T.blu:T.t3,fontSize:10.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
            <span style={{fontSize:8}}>{isRaExpanded?"▲":"▼"}</span>
            {isRaExpanded?t("projects.hide_bill_detail"):t("projects.view_bill_detail")}
          </button>
        )}
        {isCeAmend&&(
          <button onClick={toggleCeAmendExpand}
            style={{marginTop:7,width:"100%",padding:"6px 8px",borderRadius:6,background:isCeAmendExpanded?T.bluL:"transparent",border:`1px solid ${isCeAmendExpanded?T.bluM:T.b1}`,color:isCeAmendExpanded?T.blu:T.t3,fontSize:10.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
            <span style={{fontSize:8}}>{isCeAmendExpanded?"▲":"▼"}</span>
            {isCeAmendExpanded?t("projects.hide_amendment_detail"):t("projects.view_amendment_detail")}
          </button>
        )}
        {isCeAmend&&isCeAmendExpanded&&(
          <div style={{marginTop:8,borderTop:`1px solid ${T.b1}`,paddingTop:10}}>
            {ceAmendLoading===item._source_id&&!ceAmendDetail?(
              <div style={{textAlign:"center",padding:"18px 0",color:T.t4,fontSize:12}}>
                <div style={{width:18,height:18,border:`2px solid ${T.b1}`,borderTopColor:T.blu,borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 6px"}}/>
               {t("projects.loading_amendment")}
              </div>
            ):ceAmendDetail?(()=>{
              const proposed   = ceAmendDetail.proposed || {};
              const form       = proposed.proposed_form || {};
              const sections   = proposed.proposed_sections || [];
              const grandTotal = sections.reduce((s,sec)=> s + (sec.items||[]).reduce((ss,it)=> ss + (parseFloat(it.qty)||0)*(parseFloat(it.rate)||0), 0), 0);
              const headerFields = [
                ["Retention %", form.retention_pct],
                ["TDS %",       form.tds_pct],
                ["Tax %",       form.tax_pct],
                ["Start",       form.start_date],
                ["End",         form.end_date],
                ["Description", form.description],
              ].filter(([_,v])=> v !== undefined && v !== null && v !== "");
              return (<>
                {/* Change reason — most important context for admin */}
                <div style={{background:"#FFFBEB",border:"1px solid #FCD34D",borderRadius:6,padding:"7px 10px",marginBottom:8}}>
                  <div style={{fontSize:8.5,fontWeight:700,color:"#92400E",textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("projects.change_reason")}</div>
                  <div style={{fontSize:11.5,color:"#78350F",lineHeight:1.4}}>{ceAmendDetail.reason||"—"}</div>
                </div>
                {/* Proposed header diffs */}
                {headerFields.length>0&&(
                  <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:4,marginBottom:8}}>
                    {headerFields.map(([l,v])=>(
                      <div key={l} style={{background:T.surfaceB,borderRadius:5,padding:"4px 6px"}}>
                        <div style={{fontSize:8,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{l}</div>
                        <div style={{fontSize:10.5,color:T.t1,marginTop:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{String(v)}</div>
                      </div>
                    ))}
                  </div>
                )}
                {/* Total tile */}
                <div style={{display:"grid",gridTemplateColumns:"1fr",gap:5,marginBottom:8}}>
                  <div style={{textAlign:"center",background:T.grnL,borderRadius:5,padding:"5px"}}>
                    <div style={{fontSize:8,color:T.grn,fontWeight:700,textTransform:"uppercase"}}>{t("projects.proposed_grand_total")}</div>
                    <div style={{fontSize:13,fontWeight:800,color:T.grn,marginTop:1}}>{"₹"+Number(grandTotal||0).toLocaleString("en-IN")}</div>
                  </div>
                </div>
                {/* Sections + items */}
                <div className="gbf-box" style={{border:`1px solid ${T.b1}`,borderRadius:6,overflow:"hidden",fontSize:11}}>
                  <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1.7fr 36px 50px 60px 70px",background:"#1E293B",padding:"5px 8px",gap:4}}>
                    {["Description","Unit","Qty","Rate","Amount"].map((h,i)=>(
                      <div key={h} style={{fontSize:8.5,fontWeight:700,color:"rgba(255,255,255,.55)",textAlign:i>1?"right":"left",textTransform:"uppercase"}}>{h}</div>
                    ))}
                  </div>
                  {sections.length===0&&<div style={{padding:"14px 0",textAlign:"center",color:T.t4,fontSize:11}}>{t("projects.no_sections")}</div>}
                  {sections.map((sec,si)=>{
                    // Mode is part of the proposed payload (round-tripped
                    // from the builder). Render section bar accordingly.
                    const secPerItem = !!Number(sec.per_item_qty);
                    const secItems   = sec.items || [];
                    const secQtySum  = secItems.reduce((s,i)=>s+(parseFloat(i.qty)||0),0);
                    const secArea    = parseFloat(secItems[0]?.qty)||0;
                    const secQtyShow = secPerItem ? secQtySum : secArea;
                    const secTotal   = secItems.reduce((s,i)=>s+((parseFloat(i.qty)||0)*(parseFloat(i.rate)||0)),0);
                    const secRateSum = secItems.reduce((s,i)=>s+(parseFloat(i.rate)||0),0);
                    return (
                      <React.Fragment key={si}>
                        <div style={{padding:"4px 8px",background:T.bluL,borderTop:`1px solid ${T.b1}`,fontSize:10,fontWeight:700,color:T.blu,display:"flex",alignItems:"center",gap:8}}>
                          <span style={{flex:1}}>
                            {sec.title||t("projects.section")}
                            {secPerItem && <span style={{marginLeft:6,padding:"0 5px",fontSize:8.5,fontWeight:700,background:"#FEF3C7",color:"#92400E",borderRadius:3}}>{t("projects.per_item")}</span>}
                          </span>
                          <span style={{fontVariantNumeric:"tabular-nums"}}>{t("projects.qty_math", { Math: Math.round(secQtyShow).toLocaleString("en-IN") })}</span>
                          {!secPerItem && <span style={{fontVariantNumeric:"tabular-nums"}}>{"₹"+Number(secRateSum||0).toLocaleString("en-IN")}/sqft</span>}
                          <span style={{color:T.grn,fontVariantNumeric:"tabular-nums",minWidth:70,textAlign:"right"}}>{"₹"+Number(secTotal||0).toLocaleString("en-IN")}</span>
                        </div>
                        {secItems.map((it,ii)=>{
                          const amt=(parseFloat(it.qty)||0)*(parseFloat(it.rate)||0);
                          return (
                            <div key={ii} style={{display:"grid",gridTemplateColumns:"1.7fr 36px 50px 60px 70px",padding:"5px 8px",gap:4,borderTop:`1px solid ${T.b1}`,alignItems:"center"}}>
                              <div style={{color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.description}</div>
                              <div style={{color:T.t3}}>{it.unit}</div>
                              <div style={{color:T.t1,textAlign:"right",fontWeight:600}}>{parseFloat(it.qty||0)}</div>
                              <div style={{color:T.blu,textAlign:"right"}}>{"₹"+Number(it.rate||0).toLocaleString("en-IN")}</div>
                              <div style={{color:T.grn,textAlign:"right",fontWeight:700}}>{"₹"+Number(amt||0).toLocaleString("en-IN")}</div>
                            </div>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </div>
              </>);
            })():null}
          </div>
        )}
        {/* Auto-bill draft — toggle + expand panel (PS-16) */}
        {isAutoInv&&(
          <button onClick={toggleAutoInvExpand}
            style={{marginTop:7,width:"100%",padding:"6px 8px",borderRadius:6,background:isAutoInvExpanded?"#EDE9FE":"transparent",border:`1px solid ${isAutoInvExpanded?"#C4B5FD":T.b1}`,color:isAutoInvExpanded?"#6D28D9":T.t3,fontSize:10.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
            <span style={{fontSize:8}}>{isAutoInvExpanded?"▲":"▼"}</span>
            {isAutoInvExpanded?t("projects.hide_invoice_detail"):t("projects.view_invoice_detail")}
          </button>
        )}
        {isAutoInv&&isAutoInvExpanded&&(
          <div style={{marginTop:8,borderTop:`1px solid ${T.b1}`,paddingTop:10}}>
            {autoInvLoading===item._source_id&&!autoInvDetail?(
              <div style={{textAlign:"center",padding:"18px 0",color:T.t4,fontSize:12}}>
                <div style={{width:18,height:18,border:`2px solid ${T.b1}`,borderTopColor:"#6D28D9",borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 6px"}}/>
               {t("projects.loading_invoice")}
              </div>
            ):autoInvDetail?(()=>{
              const inv = autoInvDetail.invoice || {};
              const items = autoInvDetail.items || [];
              const task = autoInvDetail.trigger_task;
              return (<>
                {/* Trigger audit panel — small purple callout */}
                {task && (
                  <div style={{padding:"7px 10px",background:"#F5F3FF",border:"1px solid #DDD6FE",borderRadius:6,marginBottom:8}}>
                    <div style={{fontSize:8.5,fontWeight:700,color:"#6D28D9",textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("projects.triggered_by_task")}</div>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:6}}>
                      <span style={{fontSize:11,fontWeight:700,color:T.t1,flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{task.title || task.name}</span>
                      <span style={{fontSize:11,fontWeight:800,color:T.grn,fontVariantNumeric:"tabular-nums"}}>{task.progress}%</span>
                    </div>
                  </div>
                )}
                {/* Invoice meta */}
                <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:5,marginBottom:8}}>
                  <div style={{background:T.surfaceB,borderRadius:5,padding:"4px 7px"}}>
                    <div style={{fontSize:8,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{t("common.customer")}</div>
                    <div style={{fontSize:10.5,color:T.t1,marginTop:1,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{inv.customer_name||"—"}</div>
                  </div>
                  <div style={{background:T.surfaceB,borderRadius:5,padding:"4px 7px"}}>
                    <div style={{fontSize:8,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{t("common.date")}</div>
                    <div style={{fontSize:10.5,color:T.t1,marginTop:1,fontWeight:600}}>{inv.invoice_date}</div>
                  </div>
                </div>
                {/* Items table */}
                <div className="gbf-box" style={{border:`1px solid ${T.b1}`,borderRadius:6,overflow:"hidden",fontSize:11,marginBottom:8}}>
                  <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1.4fr 1fr 50px 60px 70px",background:"#1E293B",padding:"5px 8px",gap:4}}>
                    {["Item","Milestone","Qty","Rate","Amount"].map((h,i)=>(
                      <div key={h} style={{fontSize:8.5,fontWeight:700,color:"rgba(255,255,255,.55)",textAlign:i>=2?"right":"left",textTransform:"uppercase"}}>{h}</div>
                    ))}
                  </div>
                  {items.map((it,ii)=>(
                    <div key={ii} style={{display:"grid",gridTemplateColumns:"1.4fr 1fr 50px 60px 70px",padding:"5px 8px",gap:4,borderTop:`1px solid ${T.b1}`,alignItems:"center"}}>
                      <div style={{color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.clean_description || it.description}</div>
                      <div style={{color:T.blu,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.milestone_name || "—"}</div>
                      <div style={{color:T.t1,textAlign:"right",fontWeight:600}}>{parseFloat(it.qty||0)}</div>
                      <div style={{color:T.blu,textAlign:"right"}}>{"₹"+Number(it.rate||0).toLocaleString("en-IN")}</div>
                      <div style={{color:T.grn,textAlign:"right",fontWeight:700}}>{"₹"+Number(it.this_invoice_amount||0).toLocaleString("en-IN")}</div>
                    </div>
                  ))}
                </div>
                {/* Tax breakdown — 4 mini tiles */}
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4}}>
                  {[
                    {l:t("common.gross"),v:inv.gross_amount,c:T.t1},
                    {l:"Ret "+(inv.retention_pct||0)+"%",v:inv.retention_amt,c:T.amb},
                    {l:"TDS "+(inv.tds_pct||0)+"%",v:inv.tds_amt,c:T.red},
                    {l:t("projects.net_rec"),v:inv.net_receivable,c:T.grn},
                  ].map(s=>(
                    <div key={s.l} style={{textAlign:"center",background:T.surfaceB,borderRadius:5,padding:"5px 4px"}}>
                      <div style={{fontSize:7.5,color:T.t4,fontWeight:700,textTransform:"uppercase",letterSpacing:".2px"}}>{s.l}</div>
                      <div style={{fontSize:10.5,fontWeight:700,color:s.c,marginTop:1,fontVariantNumeric:"tabular-nums"}}>{"₹"+Number(s.v||0).toLocaleString("en-IN")}</div>
                    </div>
                  ))}
                </div>
                {inv.remark && (
                  <div style={{marginTop:6,padding:"5px 8px",background:T.surfaceB,borderRadius:4,fontSize:9.5,color:T.t3,fontStyle:"italic",lineHeight:1.4}}>
                    {inv.remark}
                  </div>
                )}
              </>);
            })():null}
          </div>
        )}
        {isRaBill&&isRaExpanded&&(
          <div style={{marginTop:8,borderTop:`1px solid ${T.b1}`,paddingTop:10}}>
            {raItemsLoading===item._source_id&&!raDetail?(
              <div style={{textAlign:"center",padding:"18px 0",color:T.t4,fontSize:12}}>
                <div style={{width:18,height:18,border:`2px solid ${T.b1}`,borderTopColor:T.blu,borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 6px"}}/>
               {t("projects.loading_items")}
              </div>
            ):raDetail?(<>
              {/* KPI tiles — Material katauti ho to 5wa khaana (Phase B, 26 Oct 2026; Net = Gross − SD − TDS − Material) */}
              <div style={{display:"grid",gridTemplateColumns:"repeat("+(Math.abs(Number(raDetail.bill.material_amt)||0)>0.005?5:4)+",1fr)",gap:5,marginBottom:8}}>
                {[
                  {l:t("common.gross"),v:raDetail.bill.gross_amount,c:T.t1},
                  {l:t("common.retention_2"),v:raDetail.bill.retention_amt,c:T.amb},
                  {l:"TDS",v:raDetail.bill.tds_amt,c:T.red},
                  ...(Math.abs(Number(raDetail.bill.material_amt)||0)>0.005?[Number(raDetail.bill.material_amt)<0
                    ?{l:t("subcon.mat_tile_credit"),v:-Number(raDetail.bill.material_amt),c:T.grn}
                    :{l:t("subcon.mat_tile"),v:raDetail.bill.material_amt,c:T.amb}]:[]),
                  {l:t("common.net"),v:raDetail.bill.net_payable,c:T.grn},
                ].map(s=>(
                  <div key={s.l} style={{textAlign:"center",background:T.surfaceB,borderRadius:5,padding:"5px 4px"}}>
                    <div style={{fontSize:8,color:T.t4,fontWeight:700,textTransform:"uppercase"}}>{s.l}</div>
                    <div style={{fontSize:10.5,fontWeight:700,color:s.c,marginTop:1}}>{"₹"+Number(s.v||0).toLocaleString("en-IN")}</div>
                  </div>
                ))}
              </div>
              {/* Items list (compact) */}
              <div className="gbf-box" style={{border:`1px solid ${T.b1}`,borderRadius:6,overflow:"hidden",fontSize:11}}>
                <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1.7fr 36px 50px 60px 70px",background:"#1E293B",padding:"5px 8px",gap:4}}>
                  {["Description","Unit","Qty","Rate","Amount"].map((h,i)=>(
                    <div key={h} style={{fontSize:8.5,fontWeight:700,color:"rgba(255,255,255,.55)",textAlign:i>1?"right":"left",textTransform:"uppercase"}}>{h}</div>
                  ))}
                </div>
                {raDetail.items.length===0&&<div style={{padding:"14px 0",textAlign:"center",color:T.t4,fontSize:11}}>{t("common.no_items_2")}</div>}
                {raDetail.items.map(it=>(
                  <div key={it.id} style={{display:"grid",gridTemplateColumns:"1.7fr 36px 50px 60px 70px",padding:"5px 8px",gap:4,borderTop:`1px solid ${T.b1}`,alignItems:"center"}}>
                    <div style={{color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.description}</div>
                    <div style={{color:T.t3}}>{it.unit}</div>
                    <div style={{color:T.t1,textAlign:"right",fontWeight:600}}>{parseFloat(it.this_bill_qty||0)}</div>
                    <div style={{color:T.blu,textAlign:"right"}}>{"₹"+Number(it.rate||0).toLocaleString("en-IN")}</div>
                    <div style={{color:T.grn,textAlign:"right",fontWeight:700}}>{"₹"+Number(it.this_bill_amount||0).toLocaleString("en-IN")}</div>
                  </div>
                ))}
              </div>
            </>):null}
          </div>
        )}
        {/* View Details / Open in Project link — hidden for PO (whole card is clickable) */}
        {!isPO && item.project_id && onSelectProject && (
          <button onClick={goToProject}
            style={{marginTop:7,width:"100%",padding:"6px",borderRadius:6,background:"transparent",border:`1px dashed ${T.b2}`,color:T.t3,fontSize:10.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}
            onMouseEnter={e=>{e.currentTarget.style.background=T.bluL;e.currentTarget.style.borderColor=T.blu;e.currentTarget.style.color=T.blu;}}
            onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.borderColor=T.b2;e.currentTarget.style.color=T.t3;}}>
           {t("projects.open_in_project_full_details")}
          </button>
        )}
      </div>
    );
  };

  // ── Wallet approval actions (Option A: act via /wallets/* directly) ──
  // WAL-14: photo phone se upload hone me atki ho par staff ne "Ask for info" ke
  // jawab me photo bhej di ho to approve khula (server bhi yahi maanta hai).
  const walletPhotoBlocked=(it,clar)=>it.photo_pending && data.walletPhotoPolicy &&
    data.walletPhotoPolicy[it.is_transfer?"transfer":(it.wallet_category||"generic")]==="required" &&
    !(clar||[]).some(c=>c.photo_url);
  // Zaroori category + koi photo hi nahi (na entry par, na upload me, na "Ask for
  // info" ke jawab me) — server bhi approve nahi karta (WAL-06), button yahin band.
  const walletPhotoMissing=(it,clar)=>!it.photo_url && !it.photo_pending && data.walletPhotoPolicy &&
    data.walletPhotoPolicy[it.is_transfer?"transfer":(it.wallet_category||"generic")]==="required" &&
    !(clar||[]).some(c=>c.photo_url);
  const removeWallet=(id)=>setData(p=>({...p,wallet:(p.wallet||[]).filter(w=>w.txn_id!==id)}));
  const walApprove=async(it,clar)=>{
    if(walletPhotoBlocked(it,clar)){setSaveErr(t("projects.is_category_me_photo_zaroori_sync"));return;}
    setSaveErr("");setActing(p=>({...p,["w"+it.txn_id]:"approving"}));
    try{const r=await api.post("/wallets/approve/"+it.txn_id,{});if(r&&r.success!==false)removeWallet(it.txn_id);else setSaveErr((r&&r.message)||"Approve failed");}
    catch(e){setSaveErr(e.message);}
    setActing(p=>({...p,["w"+it.txn_id]:null}));
  };
  const walReject=async(it)=>{
    const reason=await window.promptAsync(t("projects.reject_ka_reason_optional"),"");
    if(reason===null)return;
    setSaveErr("");setActing(p=>({...p,["w"+it.txn_id]:"rejecting"}));
    try{const r=await api.post("/wallets/reject/"+it.txn_id,{reason:reason.trim()});if(r&&r.success!==false)removeWallet(it.txn_id);else setSaveErr((r&&r.message)||"Reject failed");}
    catch(e){setSaveErr(e.message);}
    setActing(p=>({...p,["w"+it.txn_id]:null}));
  };
  const walAsk=async(it)=>{
    const msg=await window.promptAsync(t("projects.staff_se_kya_clarification_chahiye"),"");
    if(msg===null)return;
    if(!msg.trim()){setSaveErr("Sawaal likhein.");return;}
    setSaveErr("");setActing(p=>({...p,["w"+it.txn_id]:"asking"}));
    try{
      const r=await api.post("/wallets/transaction/"+it.txn_id+"/ask-clarification",{message:msg.trim(),photo_url:null});
      if(r&&r.success!==false){
        // Keep the item in the list (DON'T remove) so the admin can see the
        // staff's reply in the conversation thread and then approve/reject.
        setWalletAsked(p=>({...p,[it.txn_id]:(p[it.txn_id]||0)+1}));
      } else setSaveErr((r&&r.message)||"Ask failed");
    }
    catch(e){setSaveErr(e.message);}
    setActing(p=>({...p,["w"+it.txn_id]:null}));
  };
  // WAL-16: category chip user ki bhasha me (pehle English map seedha likha tha)
  const WCAT_LBL={site_exp:t("projects.wcat_site_exp"),party_pay:t("projects.wcat_party_pay"),salary:t("projects.wcat_salary"),petrol:t("projects.wcat_petrol"),fuel:t("projects.wcat_fuel"),service:t("projects.wcat_service"),generic:t("projects.wcat_generic")};
  // "2026-10-18" → "18 Oct"; submitted_at (UTC datetime) ko local din me
  const wDay=(v,dt)=>{ if(!v)return "—"; let d; if(dt){d=new Date(v);}else{const s=String(v).slice(0,10);const p=s.split("-").map(Number);d=p.length===3?new Date(p[0],p[1]-1,p[2]):new Date(NaN);} return isNaN(d)?"—":d.toLocaleDateString("en-IN",{day:"2-digit",month:"short"}); };
  const WMOP={cash:t("wpay.mop_cash"),bank:t("wpay.mop_bank"),online:t("wpay.mop_bank"),upi:t("wpay.mop_upi")};
  const WalletApprovalCard=({item:it})=>{
    const act=acting["w"+it.txn_id];
    // Clarification thread — admin's "Ask info" question + staff's reply.
    // Re-fetches when walletAsked[txn_id] bumps (after the admin asks).
    const [clar,setClar]=useState([]);
    const noPhoto=walletPhotoMissing(it,clar);
    const blocked=walletPhotoBlocked(it,clar)||noPhoto;
    const [senderUid,setSenderUid]=useState(null); // submitter's user_id → green; approvers → blue
    const [showClar,setShowClar]=useState(false);   // conversation collapsed by default (clean)
    const askKey=walletAsked[it.txn_id]||0;
    useEffect(()=>{
      let alive=true;
      api.get("/wallets/transaction/"+it.txn_id+"/thread")
        .then(r=>{ if(alive&&r&&r.success){ setClar((r.data&&r.data.clarifications)||[]); setSenderUid(r.data&&r.data.transaction&&r.data.transaction.sender_user_id); } })
        .catch(()=>{});
      return()=>{alive=false;};
    },[it.txn_id,askKey]);
    return(
      <div style={{background:T.surface,borderRadius:8,border:"1px solid "+T.b1,padding:"11px 13px",borderLeft:"3px solid "+T.blu}}>
        <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:3,flexWrap:"wrap"}}>
          <span style={{fontSize:9.5,fontWeight:700,color:T.blu,background:T.bluL,padding:"1px 7px",borderRadius:10,textTransform:"uppercase"}}>{t("projects.wallet_wcat_lbl", { WCAT_LBL: WCAT_LBL[it.wallet_category]||WCAT_LBL.generic })}</span>
          {it.is_transfer&&<span style={{fontSize:9,fontWeight:700,color:"#7C3AED",background:"#F5F3FF",padding:"1px 7px",borderRadius:10}}>{t("projects.transfer")}</span>}
          {it.limit_exceeded&&<span style={{fontSize:9,fontWeight:700,color:T.red,background:T.redL,padding:"1px 7px",borderRadius:10}}>{t("projects.limit_breach")}</span>}
        </div>
        <div style={{fontSize:12.5,fontWeight:700,color:T.t1}}>₹{Number(it.amount||0).toLocaleString("en-IN")}</div>
        {/* Approver ko saaf: kisko gaya, note, kis din ka kharch (21 Oct 2026) */}
        <div style={{fontSize:12,color:T.t1,marginTop:3}}><span style={{fontSize:10.5,color:T.t4}}>{t("wpay.to")}: </span><b>{it.party_name}</b></div>
        <div style={{fontSize:11,color:it.note?T.t2:T.t4,marginTop:3,fontStyle:it.note?"normal":"italic"}}>{it.note?"“"+it.note+"”":t("wpay.no_note")}</div>
        <div style={{display:"grid",gridTemplateColumns:"auto 1fr",gap:"2px 8px",marginTop:5,fontSize:10.5,color:T.t3}}>
          <span style={{color:T.t4}}>{t("wpay.spent_on")}</span><b style={{color:T.t2}}>{wDay(it.txn_date)}{it.mop?" · "+(WMOP[String(it.mop).toLowerCase()]||it.mop):""}</b>
          <span style={{color:T.t4}}>{t("wpay.by")}</span><span>{it.sender_name} · {t("wpay.sent_on")} {wDay(it.submitted_at,true)}</span>
          {it.project_name&&<><span style={{color:T.t4}}>{t("wpay.site")}</span><span>{it.project_name}</span></>}
        </div>
        {(it.photo_url||it.photo_pending||(it.extra_photos||[]).length>0)&&(
          <div style={{display:"flex",gap:8,marginTop:5,alignItems:"center",flexWrap:"wrap"}}>
            {it.photo_url&&<a href={it.photo_url} target="_blank" rel="noreferrer" style={{fontSize:10.5,color:T.blu,fontWeight:600}}>{t("projects.photo_dekhein")}</a>}
            {/* Staff ne baad me jodi photo (bill turant paas nahi tha) — app se */}
            {(it.extra_photos||[]).map((u,i)=>(
              <a key={u} href={u} target="_blank" rel="noreferrer" style={{fontSize:10.5,color:T.blu,fontWeight:600}}>{t("projects.photo_n",{n:i+2})}</a>
            ))}
            {it.photo_pending&&<span style={{fontSize:9,fontWeight:700,color:T.amb,background:T.ambL,padding:"1px 7px",borderRadius:10}}>{t("projects.photo_pending")}</span>}
          </div>
        )}
        {blocked&&<div style={{marginTop:7,fontSize:10,color:T.amb,background:T.ambL,padding:"5px 9px",borderRadius:6}}>{noPhoto?t("projects.is_category_me_photo_zaroori_nahi_lagi"):t("projects.is_category_me_photo_zaroori_sync")}</div>}
        {clar.length>0&&(
          <div style={{marginTop:8,borderTop:"1px solid "+T.b1,paddingTop:7}}>
            {/* Collapsed by default — one compact row; click to expand the thread */}
            <button onClick={()=>setShowClar(s=>!s)}
              style={{display:"flex",alignItems:"center",gap:6,width:"100%",background:"none",border:"none",padding:0,cursor:"pointer",fontFamily:"inherit"}}>
              <span style={{fontSize:9.5,fontWeight:700,color:T.blu}}>{t("projects.conversation_clar", { clar: clar.length })}</span>
              {!showClar&&<span style={{fontSize:9.5,color:T.t4,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1,textAlign:"left"}}>— {(clar[clar.length-1]?.message)||""}</span>}
              <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={T.blu} strokeWidth={2.4} strokeLinecap="round" style={{marginLeft:"auto",flexShrink:0,transform:showClar?"rotate(180deg)":"none",transition:"transform .15s"}}><path d="M6 9l6 6 6-6"/></svg>
            </button>
            {showClar&&(
              <div style={{marginTop:7}}>
                {clar.map(c=>{
                  // Submitter (sender) = green; anyone else (approver/admin) = blue.
                  const isStaff = senderUid!=null ? (c.from_user_id===senderUid)
                    : !["admin","super_admin"].includes(String(c.from_role||"").toLowerCase());
                  return(
                    <div key={c.id} style={{marginBottom:6,paddingLeft:8,borderLeft:"2px solid "+(isStaff?T.grn:T.blu)}}>
                      <span style={{fontSize:10,fontWeight:700,color:isStaff?T.grn:T.blu}}>{c.from_name||c.from_role}{isStaff?t("projects.staff"):""}</span>
                      <div style={{fontSize:11,color:T.t2,marginTop:1}}>{c.message}</div>
                      {c.photo_url&&<a href={c.photo_url} target="_blank" rel="noreferrer" style={{fontSize:10,color:T.blu,fontWeight:600}}>{t("projects.photo")}</a>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {!it._canActNow
          ?<div style={{marginTop:8,padding:"7px 10px",borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,display:"flex",flexDirection:"column",gap:2}}>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                <span style={{fontSize:11.5}}>⏳</span>
                <span style={{fontSize:11,color:T.t3}}>{t("projects.waiting_on")} <b style={{color:T.amb}}>{waitingText(it._eng)||"approver"}</b></span>
              </div>
              {escalationNote(it._eng)&&<span style={{fontSize:10,color:T.t3,paddingLeft:17.5}}>{escalationNote(it._eng)}</span>}
            </div>
          :<div style={{display:"flex",gap:6,marginTop:8}}>
          <button onClick={()=>walReject(it)} disabled={!!act} style={{flex:1,padding:"6px",borderRadius:6,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:11,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>{act==="rejecting"?"...":t("common.reject")}</button>
          <button onClick={()=>walAsk(it)} disabled={!!act} style={{flex:1,padding:"6px",borderRadius:6,background:T.bluL,border:"1px solid "+T.blu,color:T.blu,fontSize:11,fontWeight:700,cursor:act?"not-allowed":"pointer"}}>{act==="asking"?"...":t("projects.ask_info")}</button>
          {/* Apna banaya kharcha khud approve nahi (server self_blocked deta hai) */}
          {!it.self_blocked&&<button onClick={()=>walApprove(it,clar)} disabled={!!act||blocked} style={{flex:1,padding:"6px",borderRadius:6,background:blocked?T.b1:T.grn,border:"none",color:blocked?T.t4:"white",fontSize:11,fontWeight:700,cursor:(act||blocked)?"not-allowed":"pointer"}}>{act==="approving"?"...":t("common.approve")}</button>}
        </div>}
      </div>
    );
  };

  const EmptyState=({msg,sub})=>(
    <div style={{textAlign:"center",padding:"60px 20px"}}>
      <div style={{fontSize:36,marginBottom:8}}>✅</div>
      <div style={{fontSize:14,fontWeight:700,color:T.t2}}>{msg}</div>
      <div style={{fontSize:12,color:T.t4,marginTop:4}}>{sub}</div>
    </div>
  );

  const APPROVAL_TABS=[
    {id:"design",  label:t("common.design"),  color:"#7C3AED", count:designItems.length},
    {id:"finance", label:t("common.finance"), color:T.blu,     count:financeItems.length+walletItems.length},
    {id:"payment", label:t("common.payment"), color:T.grn,     count:paymentItems.length},
  ];
  const MATERIAL_TABS=[
    {id:"mr",        label:t("common.material_requests"), color:T.blu, count:mrScoped("Requested").length+plantShown.length},
    {id:"po",        label:t("projects.po_approval"),       color:T.amb, count:pendingPOsScoped.length},
    {id:"warehouse", label:t("common.warehouse"),         color:T.grn, count:whPendingMRs.length},
  ];
  // Qty nahi bhejte — server MR ka BAAKI maal leta hai. Jawab padh kar hi
  // screen badalti hai: pehle error par bhi card "Received" ho jaata tha (MAT-08).
  // ph = photo sheet ki tiles (null = teeno Off, naye khaane khaali). true = ho gaya.
  const markReceived=async(id,ph)=>{
    setActing(p=>({...p,[id]:"receiving"}));
    // Rec slip ka upload poora hone tak ruko; challan / gadi ki photo peeche chadh sakti hai.
    if(ph&&!(await ph.ready())){ setActing(p=>({...p,[id]:null})); return false; }
    const res=await api.patch("/procurement/mrs/"+id+"/mark-received",ph?ph.body():GRN_NO_PHOTO_BODY).catch(e=>({success:false,message:e?.message}));
    if(res?.success===false){ if(ph) ph.fail(res); alert(res.message||t("common.something_went_wrong")); setActing(p=>({...p,[id]:null})); return false; }
    const dupMsg=ph?ph.done(res.grn_id,{dup:res.weighment?.rec_slip_dup,receivingIssue:res.weighment?.receiving_issue}):"";
    if(dupMsg) alert(dupMsg);
    const matStatus=res?.mat_status||"Received";
    setData(p=>({...p,mrs:p.mrs.map(m=>m.id===id?{...m,stage:"Received",mat_status:matStatus}:m)}));
    setActing(p=>({...p,[id]:null}));
    return true;
  };
  const tabs=mode==="approvals"?APPROVAL_TABS:MATERIAL_TABS;
  const drawerTitle=mode==="approvals"?"Pending Approvals":"Material Approvals";
  const headerAccent=mode==="approvals"?T.amb:T.blu;

  return(<>
    {recvMr&&<MarkReceivedPhotoSheet mr={recvMr} busy={acting[recvMr.id]==="receiving"} onClose={()=>setRecvMr(null)}
      onConfirm={async(ph)=>{ if(await markReceived(recvMr.id,ph)) setRecvMr(null); }}/>}
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.38)",zIndex:300,backdropFilter:"blur(2px)"}}/>
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:440,background:T.bg,zIndex:301,boxShadow:"-4px 0 28px rgba(0,0,0,0.18)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif"}}>

      {/* Header */}
      <div style={{background:"#0D1B2A",padding:"14px 18px",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
          <div style={{fontSize:15,fontWeight:700,color:"white"}}>{drawerTitle}</div>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <button onClick={()=>load(true)} disabled={loading} style={{background:"rgba(255,255,255,0.1)",border:"none",cursor:loading?"default":"pointer",color:loading?"rgba(255,255,255,0.35)":"rgba(255,255,255,0.7)",fontSize:10.5,padding:"3px 9px",borderRadius:5}}>{loading?"↻ …":t("common.refresh_2")}</button>
            <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex",padding:4}}><IcX size={15}/></button>
          </div>
        </div>
        <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:10}}>
          <span style={{background:headerAccent,color:"white",fontSize:11,fontWeight:700,padding:"2px 10px",borderRadius:20}}>{myCount} pending</span>
          <span style={{fontSize:10.5,color:"rgba(255,255,255,0.4)"}}>{mode==="approvals"?t("projects.design_finance_payment"):t("projects.procurement_mr_warehouse")}</span>
        </div>
        {/* My Approvals / All toggle — only admin/super_admin/PM */}
        {canSeeAll&&(
          <div style={{display:"flex",background:"rgba(255,255,255,0.08)",borderRadius:20,padding:3,gap:3,marginBottom:10}}>
            {[{v:"my",label:t("project_detail.my_approvals"),ic:"👤",n:myCount},{v:"all",label:t("common.all"),ic:"☰",n:allCount}].map(o=>(
              <button key={o.v} onClick={()=>setApprScope(o.v)}
                style={{flex:1,padding:"6px",border:"none",borderRadius:20,cursor:"pointer",fontSize:11.5,
                  fontWeight:apprScope===o.v?700:500,transition:"all .15s",
                  background:apprScope===o.v?headerAccent:"transparent",
                  color:apprScope===o.v?"white":"rgba(255,255,255,0.55)",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
                {o.label}
                <span style={{background:apprScope===o.v?"rgba(255,255,255,0.28)":"rgba(255,255,255,0.12)",color:"white",fontSize:9.5,fontWeight:700,padding:"1px 6px",borderRadius:10}}>{o.n}</span>
              </button>
            ))}
          </div>
        )}
        <div style={{display:"flex",borderRadius:8,overflow:"hidden",border:"1px solid rgba(255,255,255,0.12)"}}>
          {tabs.map(t=>(
            <button key={t.id} onClick={()=>setActiveTab(t.id)}
              style={{flex:1,padding:"8px 6px",border:"none",
                background:activeTab===t.id?"rgba(255,255,255,0.15)":"none",
                color:activeTab===t.id?"white":"rgba(255,255,255,0.5)",
                fontSize:11,fontWeight:activeTab===t.id?700:400,cursor:"pointer",
                borderBottom:activeTab===t.id?"2px solid "+t.color:"2px solid transparent",
                display:"flex",alignItems:"center",justifyContent:"center",gap:4,transition:"all .15s"}}>
              {t.label}
              {t.count>0&&<span style={{background:t.color,color:"white",fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10,lineHeight:1.6}}>{t.count}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div style={{flex:1,overflowY:"auto"}}>
        {saveErr&&<div style={{margin:"8px 14px",padding:"8px 12px",background:T.redL,border:"1px solid "+T.redM,borderRadius:7,fontSize:12,color:T.red}}>{saveErr}</div>}
        {loading&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("common.loading")}</div>}

        {/* ── APPROVALS MODE ── */}
        {!loading&&mode==="approvals"&&activeTab==="design"&&(
          designItems.length===0
            ?<EmptyState msg="Koi pending Design approval nahi!" sub={t("projects.sab_drawings_reviewed_hain")}/>
            :<><SectionHead label={t("projects.design_approvals")} count={designItems.length} color="#7C3AED" bg="#F5F3FF" bdr="#DDD6FE"/>
              <div style={{padding:"8px 14px",display:"flex",flexDirection:"column",gap:8}}>
                {designItems.map(item=><CentralCard key={item.id} item={item}/>)}
              </div></>
        )}
        {!loading&&mode==="approvals"&&activeTab==="finance"&&(
          (financeItems.length===0&&walletItems.length===0)
            ?<EmptyState msg="Koi pending Finance approval nahi!" sub={t("projects.po_ra_bills_subcon_wo_wallet")}/>
            :<>
              {financeItems.length>0&&<>
                <SectionHead label={t("projects.finance_approvals")} count={financeItems.length} color={T.blu} bg={T.bluL} bdr={T.bluM}/>
                <div style={{padding:"8px 14px",display:"flex",flexDirection:"column",gap:8}}>
                  {financeItems.map(item=><CentralCard key={item.id} item={item}/>)}
                </div>
              </>}
              {walletItems.length>0&&<>
                <SectionHead label={t("projects.wallet_approvals")} count={walletItems.length} color={T.blu} bg={T.bluL} bdr={T.bluM}/>
                <div style={{padding:"8px 14px",display:"flex",flexDirection:"column",gap:8}}>
                  {walletItems.map(item=><WalletApprovalCard key={item.txn_id} item={item}/>)}
                </div>
              </>}
            </>
        )}
        {!loading&&mode==="approvals"&&activeTab==="payment"&&(
          paymentItems.length===0
            ?<EmptyState msg="Koi pending Payment Request nahi!" sub={t("projects.sab_prs_clear_hain")}/>
            :<><SectionHead label={t("common.payment_requests")} count={paymentItems.length} color={T.grn} bg={T.grnL} bdr={T.grnM}/>
              <div style={{padding:"8px 14px",display:"flex",flexDirection:"column",gap:8}}>
                {data.centralized.filter(i=>i._source==="payment_request").map(item=><CentralCard key={item.id} item={item}/>)}
                {data.finance.filter(pf=>!data.centralized.some(c=>c._source_id===pf.id&&c._source==="payment_request")).map(pr=>(
                  <div key={pr.id} style={{background:T.surface,borderRadius:8,border:"1px solid "+T.b1,padding:"11px 13px",borderLeft:"3px solid "+T.grn}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
                      <div style={{flex:1}}>
                        <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:3}}>
                          <span style={{fontSize:9.5,fontWeight:700,color:T.grn,background:T.grnL,padding:"1px 7px",borderRadius:10,textTransform:"uppercase"}}>{t("projects.payment_request")}</span>
                          <span style={{fontSize:9.5,color:T.t4}}>{t("projects.pr_id", { id: pr.id })}</span>
                        </div>
                        <div style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{pr.party_name||pr.party||"—"}</div>
                        <div style={{fontSize:10.5,color:T.t4,marginTop:2}}>{pr.project_name||pr.project||"—"} · {pr.description||pr.note||"—"}</div>
                      </div>
                      <span style={{fontSize:13,fontWeight:700,color:T.grn,flexShrink:0}}>{fmtAmt(pr.amount||0)}</span>
                    </div>
                    <ApproveRejectBtns id={pr.id} prefix="pr" onApprove={()=>approvePR(pr.id)} onReject={()=>rejectPR(pr.id)}/>
                  </div>
                ))}
              </div></>
        )}

        {/* ══ MATERIALS MODE ══════════════════════════════════════════════ */}

        {/* ── MR TAB: full status flow with filters ── */}
        {!loading&&mode==="materials"&&activeTab==="mr"&&(<>
          {/* Filters: site + material search */}
          <div style={{padding:"10px 14px 6px",borderBottom:"1px solid "+T.b1,display:"flex",gap:8,flexWrap:"wrap"}}>
            <PickSelect value={mrSite} onChange={e=>setMrSite(e.target.value)}
              style={{flex:"1 1 130px",padding:"6px 9px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12,color:T.t2,background:"white",cursor:"pointer",fontFamily:"inherit"}}>
              {mrSiteList.map(s=><option key={s}>{s}</option>)}
            </PickSelect>
            <input value={mrSearch} onChange={e=>setMrSearch(e.target.value)} placeholder={t("common.search_material")}
              style={{flex:"2 1 150px",padding:"6px 9px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12,color:T.t2,background:"white",outline:"none",fontFamily:"inherit"}}/>
          </div>
          {/* Status sub-tabs */}
          <div style={{display:"flex",gap:0,padding:"8px 14px 5px",overflowX:"auto",borderBottom:"1px solid "+T.b1}}>
            {[
              {s:"Requested", label:t("common.requests"),  c:T.amb},
              {s:"Approved",  label:t("common.approved"),  c:T.grn},
              {s:"Ordered",   label:t("common.ordered"),   c:T.blu},
              {s:"Received",  label:t("projects.delivered"), c:"#7C3AED"},
              {s:"Rejected",  label:t("common.rejected"),  c:T.red},
            ].map(({s,label,c})=>{
              const cnt=mrByStage(s).length+(s==="Requested"?plantAll.length:0);
              return(
                <button key={s} onClick={()=>setMrStage(s)}
                  style={{flexShrink:0,padding:"5px 10px",border:"none",borderRadius:20,marginRight:6,cursor:"pointer",
                    background:mrStage===s?c:T.b1,color:mrStage===s?"white":T.t3,
                    fontSize:11,fontWeight:mrStage===s?700:500,transition:"all .15s",display:"flex",alignItems:"center",gap:4}}>
                  {label}
                  {cnt>0&&<span style={{background:mrStage===s?"rgba(255,255,255,0.3)":c,color:"white",fontSize:9.5,fontWeight:700,padding:"1px 5px",borderRadius:10}}>{cnt}</span>}
                </button>
              );
            })}
          </div>
          {/* MR cards */}
          <div style={{padding:"10px 14px",display:"flex",flexDirection:"column",gap:10}}>
            {mrStage==="Requested"&&<PlantOrderRows items={plantShown}
              onDone={(o)=>setData(p=>({...p,centralized:p.centralized.filter(c=>c.id!==o.id)}))}/>}
            {mrScoped(mrStage).length===0
              ?(mrStage==="Requested"&&plantShown.length>0)?null:<EmptyState
                  msg={mrStage==="Requested"?(apprScope==="my"?"Koi MR aapke approval ke liye nahi!":"Koi pending request nahi!"):"Koi "+mrStage.toLowerCase()+" MR nahi!"}
                  sub={(mrSite!=="All"||mrSearch)?t("projects.filter_change_karke_dekhein"):apprScope==="my"&&mrStage==="Requested"?t("projects.all_pe_switch_karke_poori_list"):t("projects.is_stage_mein_koi_item_nahi")}/>
              :mrScoped(mrStage).map(mr=><MRFlowCard key={mr.id} mr={mr} stage={mrStage}
                  waitingOn={!canActOnMr(mr.id)?waitFor("Material Request",mrWaitMap.get(String(mr.id))):null}
                  waitingNote={!canActOnMr(mr.id)?escalationNote(mrWaitMap.get(String(mr.id))):null}
                  onApprove={canActOnMr(mr.id)?approveMR:null} onReject={canActOnMr(mr.id)?rejectMR:null} acting={acting} rejectId={rejectId} setRejectId={setRejectId}
                  rejectNote={rejectNote} setRejectNote={setRejectNote}
                  // Mark ordered = Procurement → EDIT (server PATCH /mrs/:id/mark-ordered)
                  onMarkOrdered={!can("Procurement","edit")?null:async(id, vendor, expected_delivery, receiving_contacts=[], order_type="Manual")=>{
                    setActing(p=>({...p,[id]:"ordering"}));
                    try{
                      const res=await api.patch("/procurement/mrs/"+id+"/mark-ordered",{
                        vendor: vendor||null,
                        expected_delivery: expected_delivery||null,
                        order_type,
                        receiving_contacts,
                      });
                      if(res.success===false) throw new Error(res.message||"Failed");
                      setData(p=>({...p,mrs:p.mrs.map(m=>m.id===id?{...m,stage:"Ordered",mat_status:"Ordered",linked_vendor:vendor||m.linked_vendor,expected_delivery:expected_delivery||m.expected_delivery,receiving_contacts}:m)}));
                      setActing(p=>({...p,[id]:null}));
                      return true;
                    }catch(e){alert("Mark as ordered failed: "+e.message);}
                    setActing(p=>({...p,[id]:null}));
                    return false;
                  }}
                  vendorList={vendorList}
                  onVendorAdded={(v)=>setVendorList(prev=>[...prev, v].sort((a,b)=>(a.name||"").localeCompare(b.name||"")))}
                  onMarkReceived={async(id)=>{
                    // Teeno photo tile Off → pehle jaisa ek click; warna photo sheet (E).
                    if(await grnPhotosOff()){ await markReceived(id,null); return; }
                    setRecvMr(data.mrs.find(m=>m.id===id)||{id});
                  }}
                />)
            }
          </div>
        </>)}

        {/* ── PO TAB ── */}
        {!loading&&mode==="materials"&&activeTab==="po"&&(<>
          {/* PO sub-tabs */}
          <div style={{display:"flex",gap:6,padding:"10px 14px 6px",borderBottom:"1px solid "+T.b1}}>
            {[{v:"pending",label:t("common.pending_approval"),c:T.amb},{v:"approved",label:t("common.approved"),c:T.grn}].map(opt=>(
              <button key={opt.v} onClick={()=>setPoView(opt.v)}
                style={{padding:"5px 12px",borderRadius:20,border:"none",cursor:"pointer",fontSize:11,fontWeight:poView===opt.v?700:500,
                  background:poView===opt.v?opt.c:T.b1,color:poView===opt.v?"white":T.t3,display:"flex",alignItems:"center",gap:4}}>
                {opt.label}
                <span style={{background:"rgba(255,255,255,0.3)",color:"white",fontSize:9.5,fontWeight:700,padding:"1px 5px",borderRadius:10}}>
                  {poView===opt.v?(opt.v==="pending"?pendingPOs.length:approvedPOs.length):opt.v==="pending"?pendingPOs.length:approvedPOs.length}
                </span>
              </button>
            ))}
          </div>
          <div style={{padding:"10px 14px",display:"flex",flexDirection:"column",gap:10}}>
            {(poView==="pending"?pendingPOsScoped:approvedPOs).length===0
              ?<EmptyState msg={poView==="pending"?(apprScope==="my"?"Koi PO aapke approval ke liye nahi!":"Koi pending PO approval nahi!"):"Koi approved PO nahi!"} sub={apprScope==="my"&&poView==="pending"?t("projects.all_pe_switch_karke_poori_list"):t("projects.sab_pos_processed_hain")}/>
              :(poView==="pending"?pendingPOsScoped:approvedPOs).map(po=>(
                <POApprovalCard key={po.id} po={po} approved={poView==="approved"} acting={acting}
                  canAct={canActOnPo(po.id)}
                  waitingOn={poView==="pending"&&!canActOnPo(po.id)?waitFor("Purchase Order (PO)",poWaitMap.get(String(po.id))):null}
                  waitingNote={poView==="pending"&&!canActOnPo(po.id)?escalationNote(poWaitMap.get(String(po.id))):null}
                  onApprove={async()=>{
                    setActing(p=>({...p,["po"+po.id]:"approving"}));
                    const res=await api.patch("/procurement/pos/"+po.id+"/approve",{});
                    if(res.success) setData(p=>({...p,pos:p.pos.map(x=>x.id===po.id?{...x,approval_status:"Approved"}:x)}));
                    else setSaveErr(res.message||"Approve failed");
                    setActing(p=>({...p,["po"+po.id]:null}));
                  }}
                  onCancel={async()=>{
                    if(!await window.confirmAsync(t("projects.cancel_this_po"))) return;
                    setActing(p=>({...p,["po"+po.id]:"cancelling"}));
                    await api.patch("/procurement/pos/"+po.id+"/cancel",{});
                    setData(p=>({...p,pos:p.pos.filter(x=>x.id!==po.id)}));
                    setActing(p=>({...p,["po"+po.id]:null}));
                  }}
                />
              ))
            }
          </div>
        </>)}

        {/* ── WAREHOUSE TAB: Site MR | GRN | Transfers ── */}
        {!loading&&mode==="materials"&&activeTab==="warehouse"&&(<>
          {/* Warehouse sub-tabs */}
          <div style={{display:"flex",gap:6,padding:"10px 14px 6px",borderBottom:"1px solid "+T.b1,overflowX:"auto"}}>
            {[
              {v:"mr",       label:t("projects.site_requests"), c:T.amb, count:whPendingMRs.length},
              {v:"grn",      label:t("common.grn_received"),  c:T.grn, count:recentGRNs.length},
              {v:"transfer", label:t("common.transfers"),     c:T.blu, count:recentTransfers.length},
            ].map(opt=>(
              <button key={opt.v} onClick={()=>setWhTab(opt.v)}
                style={{flexShrink:0,padding:"5px 11px",borderRadius:20,border:"none",cursor:"pointer",fontSize:11,fontWeight:whTab===opt.v?700:500,
                  background:whTab===opt.v?opt.c:T.b1,color:whTab===opt.v?"white":T.t3,transition:"all .15s",display:"flex",alignItems:"center",gap:4}}>
                {opt.label}
                {opt.count>0&&<span style={{background:whTab===opt.v?"rgba(255,255,255,0.3)":opt.c,color:"white",fontSize:9.5,fontWeight:700,padding:"1px 5px",borderRadius:10}}>{opt.count}</span>}
              </button>
            ))}
          </div>

          {/* Site MR — warehouse material requests from site */}
          {whTab==="mr"&&(<>
            {/* Pending / Approved toggle */}
            <div style={{padding:"8px 14px 4px",display:"flex",gap:6}}>
              <button onClick={()=>setData(p=>p)} style={{display:"none"}}/>
              {[{v:"pending",l:t("common.pending"),items:whPendingMRs},{v:"approved",l:t("projects.approved_issued"),items:whApprovedMRs}].map(opt=>(
                <button key={opt.v} onClick={()=>{}}
                  style={{padding:"3px 10px",borderRadius:14,border:"1px solid "+T.b1,fontSize:11,cursor:"default",
                    background:T.bg,color:T.t3,display:"flex",alignItems:"center",gap:4,pointerEvents:"none"}}>
                  {opt.l} <span style={{background:T.b2,color:T.t4,fontSize:9.5,fontWeight:700,padding:"1px 5px",borderRadius:8}}>{opt.items.length}</span>
                </button>
              ))}
            </div>
            <div style={{padding:"6px 14px 10px",display:"flex",flexDirection:"column",gap:10}}>
              {whPendingMRs.length===0
                ?<EmptyState msg="Koi pending store request nahi!" sub={t("projects.site_se_koi_material_request_nahi")}/>
                :whPendingMRs.map(mr=>(
                    <WHMRCard key={mr.id} mr={mr} acting={acting}
                      rejectId={rejectId} setRejectId={setRejectId} rejectNote={rejectNote} setRejectNote={setRejectNote}
                      // Store MR approve/reject = Warehouse → APPROVE (transition: Edit bhi) — server PATCH /warehouse/mr/:id
                      onApprove={!(canAny("Warehouse","approve")||can("Warehouse","edit"))?null:async(id)=>{
                        setActing(p=>({...p,["whmr"+id]:"approving"}));
                        const res=await api.patch("/warehouse/mr/"+id,{status:"Approved"}).catch(()=>({success:false}));
                        if(res.success!==false) setData(p=>({...p,whmrs:p.whmrs.map(m=>m.id===id?{...m,status:"Approved"}:m)}));
                        else setSaveErr("Approve failed");
                        setActing(p=>({...p,["whmr"+id]:null}));
                      }}
                      onReject={async(id)=>{
                        setActing(p=>({...p,["whmr"+id]:"rejecting"}));
                        await api.patch("/warehouse/mr/"+id,{status:"Rejected"}).catch(()=>{});
                        setData(p=>({...p,whmrs:p.whmrs.map(m=>m.id===id?{...m,status:"Rejected"}:m)}));
                        setActing(p=>({...p,["whmr"+id]:null}));
                        setRejectId(null); setRejectNote("");
                      }}
                    />
                  ))
              }
              {whApprovedMRs.length>0&&(<>
                <div style={{fontSize:10.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.6px",marginTop:6}}>{t("projects.already_approved_issued")}</div>
                {whApprovedMRs.slice(0,5).map(mr=>(
                  <div key={mr.id} style={{background:T.surface,borderRadius:8,border:"1px solid "+T.b1,padding:"9px 12px",borderLeft:"3px solid "+T.grn}}>
                    <div style={{display:"flex",justifyContent:"space-between",fontSize:12,fontWeight:600,color:T.t1}}>
                      <span>{mr.mr_no||`WHMR-${mr.id}`} · {mr.project_name||"—"}</span>
                      <span style={{fontSize:10.5,color:T.grn,fontWeight:700}}>{mr.status}</span>
                    </div>
                    <div style={{fontSize:11,color:T.t4,marginTop:2}}>{t("projects.mr_items_mr2_priority", { mr: mr.items?.length||0, mr2: mr.priority||"Medium" })}</div>
                  </div>
                ))}
              </>)}
            </div>
          </>)}

          {/* GRN — received from vendor */}
          {whTab==="grn"&&(
            <div style={{padding:"10px 14px",display:"flex",flexDirection:"column",gap:10}}>
              {recentGRNs.length===0
                ?<EmptyState msg="Koi GRN nahi!" sub={t("projects.abhi_tak_koi_material_receive_nahi")}/>
                :recentGRNs.map(grn=><GRNCard key={grn.id} grn={grn}/>)
              }
            </div>
          )}

          {/* Transfers — inter-site */}
          {whTab==="transfer"&&(
            <div style={{padding:"10px 14px",display:"flex",flexDirection:"column",gap:10}}>
              {recentTransfers.length===0
                ?<EmptyState msg="Koi transfer nahi!" sub={t("projects.inter_site_material_transfers_yahaan_dikhenge")}/>
                :recentTransfers.map(tr=><TransferCard key={tr.id} tr={tr}/>)
              }
            </div>
          )}
        </>)}
      </div>
    </div>
  </>);
}

function ProjectsPage({onSelectProject,pulseIntent,onPulseIntentDone}){
  const currentUser = (() => { try { return JSON.parse(localStorage.getItem("gb_user")) || {}; } catch { return {}; } })();
  // admin / super_admin see ALL projects; everyone else sees only their assigned projects
  const isAdmin = ["admin","super_admin"].includes(currentUser.role);
  // Roles & Access (5 Oct 2026): naya project / duplicate = Projects → CREATE tick
  // (role ki shart hati — server bhi sirf tick maangta hai); list CSV = Projects → EXPORT.
  const canCreateProject = can("Projects","create");
  const canExportProjects = can("Projects","export");
  const money = (hidden, v) => hidden ? "—" : "₹"+fmt(v);
  const allowedProjectIds = isAdmin ? null : (currentUser.projects || []);

  // Inject keyframes once
  if(!document.getElementById("gb-spin-css")){const s=document.createElement("style");s.id="gb-spin-css";s.textContent=`
    @keyframes spin{to{transform:rotate(360deg)}}
    @keyframes slideIn{from{transform:translateX(100%);opacity:.7}to{transform:translateX(0);opacity:1}}
    @keyframes fadeIn{from{opacity:0}to{opacity:1}}
    @keyframes livePulse{0%,100%{opacity:1}50%{opacity:0.4}}
  `;document.head.appendChild(s);}

  const [allProjects,setAllProjects]=useState([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState(null);
  const [view,setView]=useState("tile");
  const [search,setSearch]=useState("");
  const dSearch=useDebounce(search,250);
  const [filterCity,setFilterCity]=useState("All");
  const [filterStatus,setFilterStatus]=useState("All");
  // Ek tender par kai site hoti hain (Sendh, Jhanjh, Riko…) aur bill tender
  // par bante hain — isliye "is tender ki saari site" ek nazar me chahiye.
  const [filterTender,setFilterTender]=useState("All");   // tender_id (string) ya "All"
  // Setup filter (1 Dec 2026, projectSetup.js): kis project me Estimate / Budget / Task / Subcon WO /
  // Stage Ledger bana hai ya nahi — "estimate:no" jaisa. setup = server ki ginti (null = abhi nahi aayi).
  const [filterSetup,setFilterSetup]=useState("All");
  const [setup,setSetup]=useState(null);
  const [hideCompleted,setHideCompleted]=useState(true);
  const [sortBy,setSortBy]=useState("Default");
  const [page,setPage]=useState(1); const PER_PAGE=20;
  const [showPulse,setShowPulse]=useState(false);
  // Project Overview ke "Main task ka haal" se aaye: Site Pulse us project + task par.
  const [pulseInit,setPulseInit]=useState(null);
  useEffect(()=>{
    if(!pulseIntent) return;
    setPulseInit(pulseIntent); setShowPulse(true);
    if(onPulseIntentDone) onPulseIntentDone();
  },[pulseIntent]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dupOf,setDupOf]=useState(null);
  const [showNew,setShowNew]=useState(false);
  const [cardMenu,setCardMenu]=useState(null); // project id with open menu
  const [settingsOf,setSettingsOf]=useState(null); // project object for settings
  const [showApprovals,setShowApprovals]=useState(false);
  const [approvalMode,setApprovalMode]=useState("approvals"); // "approvals" | "materials"
  const [showIssuesDrawer,setShowIssuesDrawer]=useState(false);
  const [allIssues,setAllIssues]=useState([]);
  const [issuesLoading,setIssuesLoading]=useState(false);
  const [issueFilter,setIssueFilter]=useState("Open"); // which tab to open
  const [approvalCount,setApprovalCount]=useState(0);
  const [mrPendingCount,setMrPendingCount]=useState(0);
  const [prPendingCount,setPrPendingCount]=useState(0);
  const [todoCount,setTodoCount]=useState(0);
  const [showTodoDrawer,setShowTodoDrawer]=useState(false);
  const [allTodos,setAllTodos]=useState([]);
  const [todosLoading,setTodosLoading]=useState(false);

  // Load real approval counts from centralized engine.
  // MR count: always from procurement+warehouse APIs (same source as Materials
  // drawer) so tile and drawer can never diverge.
  // SINGLE SOURCE OF TRUTH for the KPI tiles: the SAME engine list the drawer's
  // "My approvals" uses (/approvals/pending?scope=my). Counting that guarantees
  // the tile == the drawer count — no more drift between two code paths.
  //   Pending Approvals tile = my non-material items (Design/Finance/Payment)
  //   Material Requests tile  = my material_request + purchase_order + warehouse pending
  const loadApprovalCounts=async()=>{
    const cached = apiCache.get("approval-counts");
    if(cached){
      setMrPendingCount(cached.mrCount);
      setPrPendingCount(cached.prCount);
      setApprovalCount(cached.total);
      return;
    }
    try{
      // Wallet pending approvals now live in the Pending Approvals drawer
      // (Finance column), so the tile must count them too — keeps tile == drawer.
      const _isWalletApprover=["admin","super_admin"].includes(currentUser?.role)||!!currentUser?.module_permissions?.Finance?.approve;
      const [apRes,whmrRes,walRes]=await Promise.all([
        api.get("/approvals/pending?scope=my").catch(()=>({success:false})),
        api.get("/warehouse/mr").catch(()=>({success:false})),
        _isWalletApprover?api.get("/wallets/pending-approvals").catch(()=>({success:false})):Promise.resolve({success:false}),
      ]);
      const items=apRes.success?(apRes.data||[]):[];
      const isMat=i=>i._source==="material_request"||i._source==="purchase_order"||isPlantOrder(i);
      const whPending=(whmrRes.success?whmrRes.data:[]).filter(m=>!m.status||m.status==="Pending").length;
      // Wallet rows that have an engine request are already in `items` (scope=my
      // = only my turn). Adding the whole wallet queue on top counted others'
      // turns and double-counted mine. Only legacy rows (no engine request,
      // workflow OFF) are extra — and those are admin-only.
      const _tileAdmin=["admin","super_admin"].includes(currentUser?.role);
      const walletCount=(_tileAdmin&&walRes.success)?(walRes.data||[]).filter(w=>!w.engine_request_id).length:0;
      const mrCount=items.filter(isMat).length+whPending;          // Material tile
      const prCount=items.filter(i=>i._source==="payment_request").length;
      const total=items.filter(i=>!isMat(i)).length+walletCount;   // Pending Approvals tile (incl. wallet)
      apiCache.set("approval-counts",{mrCount,prCount,total},30000);
      setMrPendingCount(mrCount);
      setPrPendingCount(prCount);
      setApprovalCount(total);
    }catch(e){}
  };

  // Fetch projects from backend
  const fetchProjects=async()=>{
    // Check cache — show instantly if available
    const cached = apiCache.get("projects");
    if(cached){
      setAllProjects(cached);
      setLoading(false);
      setLoadError(null);
      // Silently refresh in background
      try{
        const res=await api.get("/projects");
        if(res.success&&res.data){
          const fresh=res.data.map(mapProject);
          apiCache.set("projects",fresh,60000);
          setAllProjects(fresh);
        }
      }catch(err){}
      return;
    }
    // No cache — normal fetch with loading spinner
    try{
      setLoading(true);setLoadError(null);
      const res=await api.get("/projects");
      if(res.success&&res.data){
        const mapped=res.data.map(mapProject);
        apiCache.set("projects",mapped,60000); // 60 sec cache
        setAllProjects(mapped);
      }else{
        setLoadError(res.message||"Failed to load projects");
        setAllProjects(PROJECTS_DATA);
      }
    }catch(err){
      console.error("Failed to fetch projects:",err);
      setLoadError("Failed to load projects. Using offline data.");
      setAllProjects(PROJECTS_DATA);
    }finally{
      setLoading(false);
    }
  };
  const loadSetup=()=>{
    const c=apiCache.get("project-setup");
    if(c){ setSetup(c); return; }
    api.get("/projects/setup-status").then(r=>{
      if(r&&r.success&&r.data){ apiCache.set("project-setup",r.data,60000); setSetup(r.data); }
    }).catch(()=>{});
  };
  useEffect(()=>{
    fetchProjects().then(()=>{ loadApprovalCounts(); loadSetup(); });
    // Load todo count
    api.get("/projects/my-todo-count").then(r=>{
      if(r.success&&r.data) setTodoCount(r.data.count||0);
    }).catch(()=>{});
    // Load issues independently — check cache first
    const cachedIssues = apiCache.get("all-issues");
    if(cachedIssues){
      setAllIssues(cachedIssues);
    }
    api.get("/tasks/all-issues").then(r=>{
      if(r.success){
        apiCache.set("all-issues",r.data||[],60000);
        setAllIssues(r.data||[]);
      }
    }).catch(()=>{});
  },[]);

  // ── L2: cross-user refresh on window focus ─────────────────────
  // L1 (mutation-site triggers) covers actions taken in THIS tab.
  // But if another teammate (or another tab) creates an approval,
  // this tab's badge stays stale until the user manually clicks.
  // When the window comes back into focus we silently invalidate the
  // approval cache and re-pull the badge — no spinner, no flash, just
  // a fresh number next time you glance. Cheap (one /counts call) and
  // throttled implicitly by how often the user tab-switches.
  useEffect(()=>{
    const onFocus = () => {
      apiCache.invalidate("approval-drawer");
      apiCache.invalidate("approval-counts");
      loadApprovalCounts();
    };
    window.addEventListener("focus", onFocus);
    // Same trigger on tab-visibility change for users who keep the tab
    // open but switch to another window (no "focus" event on some OSes).
    const onVis = () => { if (!document.hidden) onFocus(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  },[]);

  const cities=["All",...new Set(allProjects.map(p=>p.city))];
  // Sirf wahi tender jinki koi site hai — khali dropdown kisi kaam ka nahi.
  const tenderOpts=(()=>{
    const m=new Map();
    allProjects.forEach(p=>{ if(p.tender_id&&!m.has(String(p.tender_id))) m.set(String(p.tender_id),p.tender_label||("Tender #"+p.tender_id)); });
    return [...m.entries()].sort((a,b)=>a[1].localeCompare(b[1]));
  })();
  const progClr=pct=>pct===100?T.grn:pct>60?T.blu:pct>30?T.amb:T.red;

  const filtered=allProjects.filter(p=>{
    // Project access filter — non-admin users only see their assigned projects
    if(allowedProjectIds && !allowedProjectIds.includes(p.id)) return false;
    if(hideCompleted&&p.status==="Completed") return false;
    if(filterCity!=="All"&&p.city!==filterCity) return false;
    if(filterStatus!=="All"&&p.status!==filterStatus) return false;
    if(filterTender!=="All"&&String(p.tender_id||"")!==filterTender) return false;
    if(setup&&!setupMatch(filterSetup,setup.projects[p.id])) return false;
    if(dSearch&&!p.name.toLowerCase().includes(dSearch.toLowerCase())&&!p.client.toLowerCase().includes(dSearch.toLowerCase())) return false;
    return true;
  }).sort((a,b)=>{
    // "Tender" sort: ek tender ki saari site aas-paas aa jaati hain (bina
    // tender wali sabse neeche), aur andar naam se kram.
    if(sortBy==="Tender"){
      const ta=a.tender_label||"\uffff", tb=b.tender_label||"\uffff";
      return ta.localeCompare(tb)||a.name.localeCompare(b.name);
    }
    return sortBy==="A→Z"?a.name.localeCompare(b.name):sortBy==="End"?(a.end||"").localeCompare(b.end||""):sortBy==="↓%"?b.progress-a.progress:sortBy==="↑%"?a.progress-b.progress:0;
  });

  // Reset page when filters change
  useEffect(()=>{setPage(1);},[dSearch,filterCity,filterStatus,filterTender,filterSetup,hideCompleted,sortBy]);
  const showSetup=filterSetup!=="All"&&!!setup;
  const openTab=(p,tab)=>onSelectProject&&onSelectProject({...p,initialTab:tab});

  const totalPages=Math.ceil(filtered.length/PER_PAGE);
  const paginated=filtered.slice((page-1)*PER_PAGE, page*PER_PAGE);

  // CSV Export
  const exportCSV = () => {
    // Tender bhi — ab list tender-wise dekhi jaati hai, to export me bhi
    // wahi kram/jaankari honi chahiye jo screen par thi.
    const headers = ["Name","Tender","Client","City","Status","Progress","Start","End"];
    const rows = filtered.map(p => [p.name, p.tender_label||"", p.client, p.city, p.status, p.progress+"%", p.start||"", p.end||""]);
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], {type:"text/csv"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "projects_export.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  const stats={total:allProjects.length,ongoing:allProjects.filter(p=>p.status==="Ongoing").length,hold:allProjects.filter(p=>p.status==="Hold").length,notStarted:allProjects.filter(p=>p.status==="Not Started").length,completed:allProjects.filter(p=>p.status==="Completed").length};

  const SM={"Ongoing":{c:T.grn,bg:T.grnL},"Completed":{c:T.blu,bg:T.bluL},"Hold":{c:T.amb,bg:T.ambL},"Not Started":{c:T.slt,bg:T.sltL}};

  const ACTION_TILES=[
    {label:t("common.pending_approvals"),val:approvalCount,Icon:IcWarn,color:T.amb,bg:T.ambL,bdr:T.ambM,onClick:()=>{setApprovalMode("approvals");setShowApprovals(true);}},
    {label:t("common.material_requests"), val:mrPendingCount,Icon:IcProc,color:T.blu,bg:T.bluL,bdr:T.bluM,onClick:()=>{setApprovalMode("materials");setShowApprovals(true);}},
    {label:t("projects.my_to_do"),          val:todoCount,   Icon:IcClip,  color:T.grn,bg:T.grnL,bdr:T.grnM,onClick:()=>{
      setShowTodoDrawer(true);
      setTodosLoading(true);
      api.get("/projects/all-todos").then(r=>{
        if(r.success) setAllTodos(r.data||[]);
      }).catch(()=>{}).finally(()=>setTodosLoading(false));
    }},
    {label:t("projects.open_issues"), val:allIssues.filter(i=>i.status==="Open"||i.status==="In Progress").length, Icon:IcWarn, color:T.red,bg:T.redL,bdr:T.redM,
      onClick:()=>{
      setIssueFilter("Open");
      setShowIssuesDrawer(true);
      // Refresh on open
      api.get("/tasks/all-issues").then(r=>{ if(r.success) setAllIssues(r.data||[]); }).catch(()=>{});
    }},
    {label:t("project_detail.site_pulse"),        val:"LIVE",Icon:IcPulse,color:T.pur,bg:T.purL,bdr:"#C4B5FD",live:true,onClick:()=>setShowPulse(true)},
  ];

  const Pill=({label,c,bg})=>(
    <span style={{display:"inline-block",background:bg,color:c,fontSize:10,fontWeight:600,padding:"2px 7px",borderRadius:20,whiteSpace:"nowrap",border:`1px solid ${c}33`,lineHeight:1.5}}>{label}</span>
  );
  const PBar=({pct,color,h=3})=>(
    <div style={{height:h,background:T.b1,borderRadius:h,overflow:"hidden"}}>
      <div style={{height:"100%",width:`${Math.min(pct,100)}%`,background:color,borderRadius:h,transition:"width .5s"}}/>
    </div>
  );

  if(loading) return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100%",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{textAlign:"center",padding:"60px 0",color:"#94A3B8"}}>
        <div style={{width:28,height:28,border:"3px solid #E2E8F0",borderTopColor:"#3B82F6",borderRadius:"50%",animation:"spin 0.8s linear infinite",margin:"0 auto 12px"}}></div>
       {t("common.loading")}
      </div>
    </div>
  );
  if(loadError&&allProjects.length===0) return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100%",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{textAlign:"center",padding:"60px 0",color:"#EF4444",fontSize:13}}>{t("projects.failed_to_load_data")} <span style={{color:"#3B82F6",cursor:"pointer",textDecoration:"underline"}} onClick={()=>fetchProjects()}>{t("common.retry")}</span></div>
    </div>
  );

  return(
    <div style={{padding:"14px 18px",fontFamily:"'Segoe UI',system-ui,sans-serif",background:T.bg,minHeight:"100%"}} onClick={()=>setCardMenu(null)}>

      {/* ── COUNT PILLS ── */}
      <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:10,flexWrap:"wrap"}}>
        {[{l:t("common.total"),v:stats.total,c:T.blu},{l:t("projects.ongoing"),v:stats.ongoing,c:T.grn},{l:t("common.hold"),v:stats.hold,c:T.amb},{l:t("common.not_started"),v:stats.notStarted,c:T.slt},{l:t("common.completed"),v:stats.completed,c:T.t4}].map((p,i)=>(
          <div key={i} style={{display:"inline-flex",alignItems:"center",gap:5,background:T.surface,borderRadius:20,padding:"4px 11px 4px 8px",border:`1px solid ${T.b1}`,boxShadow:"0 1px 2px rgba(0,0,0,.04)",flexShrink:0,cursor:"default"}} onMouseEnter={e=>e.currentTarget.style.borderColor=p.c+"55"} onMouseLeave={e=>e.currentTarget.style.borderColor=T.b1}>
            <span style={{width:7,height:7,borderRadius:"50%",background:p.c,display:"inline-block",flexShrink:0}}/>
            <span style={{fontSize:14,fontWeight:800,color:T.t1}}>{p.v}</span>
            <span style={{fontSize:10.5,color:T.t3}}>{p.l}</span>
          </div>
        ))}
        <div style={{flex:1}}/>
        <button onClick={()=>setHideCompleted(h=>!h)} style={{display:"inline-flex",alignItems:"center",gap:5,padding:"5px 12px",borderRadius:20,border:`1.5px solid ${!hideCompleted?T.blu:T.b1}`,background:!hideCompleted?T.bluL:T.surface,fontSize:11,fontWeight:600,color:!hideCompleted?T.blu:T.t3,cursor:"pointer",transition:"all .18s"}}>
          {!hideCompleted?<IcEyeX size={13} color={T.blu}/>:<IcEye size={13} color={T.t4}/>}
          {!hideCompleted?t("design.hide_completed"):t("design.show_completed")}
          {hideCompleted&&stats.completed>0&&<span style={{background:T.bluL,color:T.blu,fontSize:9,fontWeight:700,padding:"0 5px",borderRadius:10}}>{stats.completed}</span>}
        </button>
      </div>

      {/* ── ACTION TILES ── */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:9,marginBottom:12}}>
        {ACTION_TILES.map((tile,i)=>(
          <div key={i} onClick={tile.onClick}
            style={{background:tile.bg,borderRadius:9,padding:"11px 13px 10px",border:`1px solid ${tile.bdr}`,cursor:tile.onClick?"pointer":"default",transition:"transform .15s,box-shadow .15s",position:"relative",overflow:"hidden"}}
            onMouseEnter={e=>{if(tile.onClick){e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow=`0 6px 16px ${tile.color}22`;}}}
            onMouseLeave={e=>{e.currentTarget.style.transform="none";e.currentTarget.style.boxShadow="none";}}>
            {/* ghost bg icon */}
            <div style={{position:"absolute",right:-6,top:-6,opacity:.06,transform:"scale(2.6) rotate(8deg)",pointerEvents:"none"}}><tile.Icon size={20} color={tile.color}/></div>
            <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5}}>
              <tile.Icon size={16} color={tile.color}/>
              {tile.live&&<span style={{background:T.red,color:"white",fontSize:7,fontWeight:800,padding:"1px 4px",borderRadius:3,letterSpacing:".5px"}}>LIVE</span>}
            </div>
            <div style={{fontSize:typeof tile.val==="number"?21:13,fontWeight:800,color:tile.color,lineHeight:1,marginBottom:2}}>{tile.val}</div>
            <div style={{fontSize:10.5,fontWeight:600,color:tile.color,opacity:.8,lineHeight:1.3}}>{tile.label}</div>
          </div>
        ))}
      </div>

      {/* ── TOOLBAR — single line, inline search ── */}
      <div style={{background:T.surface,borderRadius:8,padding:"7px 10px",marginBottom:8,border:`1px solid ${T.b1}`,display:"flex",gap:6,alignItems:"center",boxShadow:"0 1px 3px rgba(0,0,0,.04)"}}>

        {/* Search — icon inside input, perfectly inline */}
        <div style={{position:"relative",flex:1,minWidth:180}}>
          <div style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",pointerEvents:"none",display:"flex",alignItems:"center",lineHeight:0}}>
            <IcSrch size={13} color={T.t4}/>
          </div>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("projects.search_projects_or_clients")}
            style={{width:"100%",height:32,padding:"0 9px 0 28px",borderRadius:6,border:`1.5px solid ${search?T.blu:T.b1}`,fontSize:12.5,color:T.t1,background:search?T.bluL:T.surfaceB,outline:"none",boxSizing:"border-box",fontFamily:"inherit",transition:"border-color .15s,background .15s"}}
            onFocus={e=>{e.target.style.borderColor=T.blu;e.target.style.background=T.bluL;}}
            onBlur={e=>{if(!search){e.target.style.borderColor=T.b1;e.target.style.background=T.surfaceB;}}}/>
        </div>

        {/* City */}
        <div style={{position:"relative"}}>
          <PickSelect value={filterCity} onChange={e=>setFilterCity(e.target.value)}
            style={{height:32,padding:"0 24px 0 9px",borderRadius:6,border:`1.5px solid ${filterCity!=="All"?T.blu:T.b1}`,background:filterCity!=="All"?T.bluL:T.surfaceB,fontSize:12,color:filterCity!=="All"?T.blu:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit",fontWeight:filterCity!=="All"?600:400,minWidth:90,appearance:"none",WebkitAppearance:"none"}}>
            {cities.map(c=><option key={c} value={c}>{c==="All"?t("projects.all_cities"):c}</option>)}
          </PickSelect>
          <div style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><IcDown size={11} color={T.t4}/></div>
        </div>

        {/* Status */}
        <div style={{position:"relative"}}>
          <PickSelect value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}
            style={{height:32,padding:"0 24px 0 9px",borderRadius:6,border:`1.5px solid ${filterStatus!=="All"?T.blu:T.b1}`,background:filterStatus!=="All"?T.bluL:T.surfaceB,fontSize:12,color:filterStatus!=="All"?T.blu:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit",fontWeight:filterStatus!=="All"?600:400,minWidth:90,appearance:"none",WebkitAppearance:"none"}}>
            {["All","Ongoing","Hold","Not Started"].map(s=><option key={s} value={s}>{s==="All"?t("common.all_status"):s}</option>)}
          </PickSelect>
          <div style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><IcDown size={11} color={T.t4}/></div>
        </div>

        {/* Tender — tabhi jab kisi site par tender juda ho */}
        {!!tenderOpts.length&&(
        <div style={{position:"relative"}}>
          <PickSelect value={filterTender} onChange={e=>setFilterTender(e.target.value)}
            title={t("projects.ek_tender_ki_saari_site_ek")}
            style={{height:32,padding:"0 24px 0 9px",borderRadius:6,border:`1.5px solid ${filterTender!=="All"?T.ind:T.b1}`,background:filterTender!=="All"?T.indL:T.surfaceB,fontSize:12,color:filterTender!=="All"?T.ind:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit",fontWeight:filterTender!=="All"?600:400,minWidth:110,maxWidth:190,appearance:"none",WebkitAppearance:"none"}}>
            <option value="All">{t("projects.all_tenders")}</option>
            {tenderOpts.map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </PickSelect>
          <div style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><IcDown size={11} color={T.t4}/></div>
        </div>
        )}

        {/* Setup — kisme Estimate / Budget / Task / Subcon WO / Stage Ledger bana, kisme nahi */}
        {!!(setup&&setup.keys.length)&&(
        <div style={{position:"relative"}}>
          <PickSelect value={filterSetup} onChange={e=>setFilterSetup(e.target.value)} title={t("projects.setup_title")} aria-label={t("projects.setup_title")}
            style={{height:32,padding:"0 24px 0 9px",borderRadius:6,border:`1.5px solid ${filterSetup!=="All"?T.ind:T.b1}`,background:filterSetup!=="All"?T.indL:T.surfaceB,fontSize:12,color:filterSetup!=="All"?T.ind:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit",fontWeight:filterSetup!=="All"?600:400,minWidth:110,maxWidth:210,appearance:"none",WebkitAppearance:"none"}}>
            <option value="All">{t("projects.setup_all")}</option>
            {setupOptions(setup.keys)}
          </PickSelect>
          <div style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><IcDown size={11} color={T.t4}/></div>
        </div>
        )}

        {/* Sort */}
        <div style={{display:"flex",alignItems:"center",gap:3}}>
          <span style={{fontSize:10.5,color:T.t4}}>{t("projects.sort")}</span>
          {["Default","A→Z","End","↓%","↑%",...(tenderOpts.length?["Tender"]:[])].map(s=>(
            <button key={s} onClick={()=>setSortBy(s)}
              style={{height:32,padding:"0 8px",borderRadius:6,border:`1.5px solid ${sortBy===s?T.blu:T.b1}`,background:sortBy===s?T.bluL:T.surfaceB,fontSize:11.5,fontWeight:sortBy===s?700:400,color:sortBy===s?T.blu:T.t3,cursor:"pointer",transition:"all .12s"}}>
              {s}
            </button>
          ))}
        </div>

        {/* Divider */}
        <div style={{width:1,height:20,background:T.b1,flexShrink:0}}/>

        {/* View toggle */}
        <div style={{display:"flex",borderRadius:6,border:`1.5px solid ${T.b1}`,overflow:"hidden",flexShrink:0}}>
          {[["tile",<IcGrid size={14}/>],["list",<IcListV size={14}/>]].map(([id,icon])=>(
            <button key={id} onClick={()=>setView(id)}
              style={{width:32,height:32,border:"none",background:view===id?T.blu:T.surfaceB,color:view===id?"white":T.t3,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",transition:"all .15s"}}>
              {icon}
            </button>
          ))}
        </div>

        {/* Export CSV */}
        {canExportProjects&&<button onClick={exportCSV} style={{height:32,padding:"0 12px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12,fontWeight:600,color:T.t2,cursor:"pointer",display:"flex",alignItems:"center",gap:5,whiteSpace:"nowrap",flexShrink:0}}
          onMouseEnter={e=>{e.currentTarget.style.borderColor=T.grn;e.currentTarget.style.color=T.grn;e.currentTarget.style.background=T.grnL;}}
          onMouseLeave={e=>{e.currentTarget.style.borderColor=T.b1;e.currentTarget.style.color=T.t2;e.currentTarget.style.background=T.surfaceB;}}>
          <IcDown size={12} color="currentColor"/> {t("projects.export_csv")}
        </button>}

        {/* New Project */}
        {canCreateProject&&<button onClick={()=>setShowNew(true)} style={{height:32,padding:"0 14px",borderRadius:6,background:`linear-gradient(135deg,${T.blu},#1D4ED8)`,color:"white",fontSize:12.5,fontWeight:700,border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:5,boxShadow:`0 3px 8px ${T.blu}44`,whiteSpace:"nowrap",flexShrink:0}}
          onMouseEnter={e=>e.currentTarget.style.boxShadow=`0 5px 14px ${T.blu}55`}
          onMouseLeave={e=>e.currentTarget.style.boxShadow=`0 3px 8px ${T.blu}44`}>
          <IcAdd size={13} color="white"/> {t("projects.new_project")}
        </button>}
      </div>

      {/* Tender chuna ho to uski saari site ka jod — ek nazar me. Bill
          tender par banta hai, isliye BOQ/kharcha ka tender-level jod hi
          asli sawal hota hai ("is tender par ab tak kitna laga?"). */}
      {filterTender!=="All"&&(()=>{
        const label=(tenderOpts.find(([id])=>id===filterTender)||[,""])[1];
        const boq=filtered.reduce((s,p)=>s+(p.boq||0),0);
        const spent=filtered.reduce((s,p)=>s+(p.expense||0),0);
        const done=filtered.filter(p=>p.status==="Completed").length;
        // Progress ka SEEDHA average jhooth bolta hai: ek ₹8.5Cr ki site
        // aur ek ₹29L ki site barabar gin li jaati hain. Bill tender par
        // banta hai, aur BOQ hi site ka wazan hai — isliye BOQ se taula.
        // Kisi site par BOQ na ho to seedha average hi imandari hai.
        const wsum=filtered.reduce((s,p)=>s+(p.boq||0),0);
        const avg=!filtered.length?0
          : wsum>0 ? Math.round(filtered.reduce((s,p)=>s+(p.progress||0)*(p.boq||0),0)/wsum)
          : Math.round(filtered.reduce((s,p)=>s+(p.progress||0),0)/filtered.length);
        return (
          <div style={{background:T.indL,border:`1px solid ${T.ind}33`,borderRadius:9,
            padding:"9px 13px",marginBottom:9,display:"flex",alignItems:"center",gap:14,flexWrap:"wrap"}}>
            <div style={{minWidth:0,flex:1}}>
              <div style={{fontSize:9,fontWeight:800,color:T.ind,letterSpacing:".4px"}}>TENDER</div>
              <div style={{fontSize:12.5,fontWeight:700,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={label}>{label}</div>
            </div>
            {[["Sites",`${filtered.length}${done?` · ${done} poori`:""}`],
              [wsum>0?"Progress (BOQ-wise)":"Progress",avg+"%"],["BOQ",money(filtered.some(p=>p.boqHidden),boq)],["Kharcha",money(filtered.some(p=>p.expenseHidden),spent)]].map(([l,v])=>(
              <div key={l} style={{textAlign:"right",flexShrink:0}}>
                <div style={{fontSize:9,color:T.t4,textTransform:"uppercase",letterSpacing:".4px"}}>{l}</div>
                <div style={{fontSize:12.5,fontWeight:700,color:T.t1,fontVariantNumeric:"tabular-nums"}}>{v}</div>
              </div>
            ))}
            <button onClick={()=>setFilterTender("All")}
              style={{height:28,padding:"0 11px",borderRadius:6,border:`1px solid ${T.ind}44`,background:T.surface,
                color:T.ind,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",flexShrink:0}}>
             {t("projects.sab_sites")}
            </button>
          </div>
        );
      })()}

      {/* Results hint */}
      <div style={{fontSize:10.5,color:T.t4,marginBottom:9,display:"flex",alignItems:"center",gap:7}}>
        <span>{t("projects.filtered_projects_shown", { filtered: filtered.length })}</span>
        {hideCompleted&&stats.completed>0&&<span onClick={()=>setHideCompleted(false)} style={{background:T.bluL,color:T.blu,fontSize:9.5,fontWeight:700,padding:"1px 8px",borderRadius:20,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:3}}>
          <IcEye size={10} color={T.blu}/>{t("projects.completed_completed_hidden", { completed: stats.completed })}</span>}
      </div>

      {/* ── TILE VIEW ── */}
      {view==="tile"&&(
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))",gap:10}}>
          {paginated.map(p=>{
            const sm=SM[p.status]||SM["Ongoing"];
            const margin=p.boq-p.expense;
            const isOpen=cardMenu===p.id;
            return(
              <div key={p.id} onClick={()=>onSelectProject&&onSelectProject(p)}
                style={{background:T.surface,borderRadius:8,overflow:"visible",border:`1px solid ${T.b1}`,transition:"transform .14s,box-shadow .14s,border-color .14s",boxShadow:"0 1px 3px rgba(0,0,0,.05)",position:"relative",cursor:"pointer"}}
                onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 5px 16px rgba(0,0,0,.1)";e.currentTarget.style.borderColor=T.b2;}}
                onMouseLeave={e=>{e.currentTarget.style.transform="none";e.currentTarget.style.boxShadow="0 1px 3px rgba(0,0,0,.05)";e.currentTarget.style.borderColor=T.b1;}}>
                {/* Left accent border */}
                <div style={{position:"absolute",left:0,top:0,bottom:0,width:3,borderRadius:"8px 0 0 8px",background:sm.c}}/>
                {/* Top progress strip */}
                <div style={{height:3,background:T.b1,borderRadius:"0 8px 0 0",overflow:"hidden"}}>
                  <div style={{height:"100%",width:`${p.progress}%`,background:progClr(p.progress),transition:"width .6s"}}/>
                </div>

                <div style={{padding:"8px 10px 8px 14px"}}>
                  {/* Name + Status + menu */}
                  <div style={{display:"flex",alignItems:"flex-start",gap:5,marginBottom:3}}>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:12.5,fontWeight:700,color:T.t1,lineHeight:1.3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</div>
                      <div style={{fontSize:10.5,color:T.t4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.client}</div>
                      {!!p.tender_label&&(
                        <div onClick={e=>{e.stopPropagation();setFilterTender(String(p.tender_id));}}
                          title={"Tender: "+p.tender_label+" — is tender ki saari site dekhne ke liye click karo"}
                          style={{display:"inline-flex",alignItems:"center",gap:4,marginTop:3,maxWidth:"100%",
                            background:T.indL,border:`1px solid ${T.ind}33`,borderRadius:20,padding:"1px 7px",cursor:"pointer"}}>
                          <span style={{fontSize:8.5,fontWeight:800,color:T.ind,letterSpacing:".3px",flexShrink:0}}>TENDER</span>
                          <span style={{fontSize:9.5,color:T.ind,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                            {p.tender_label}
                          </span>
                        </div>
                      )}
                    </div>
                    <Pill label={p.status} c={sm.c} bg={sm.bg}/>
                    {/* 3-dot menu */}
                    <div style={{position:"relative",flexShrink:0}}>
                      <button onClick={e=>{e.stopPropagation();setCardMenu(isOpen?null:p.id);}}
                        style={{width:22,height:22,borderRadius:5,border:`1px solid ${isOpen?T.blu:T.b1}`,background:isOpen?T.bluL:T.surfaceB,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",transition:"all .12s"}}
                        onMouseEnter={e=>{e.currentTarget.style.borderColor=T.blu;e.currentTarget.style.background=T.bluL;}}
                        onMouseLeave={e=>{if(!isOpen){e.currentTarget.style.borderColor=T.b1;e.currentTarget.style.background=T.surfaceB;}}}>
                        <Ic d="M12 5h.01M12 12h.01M12 19h.01" size={13} sw={2.8} color={T.t3}/>
                      </button>
                      {isOpen&&(
                        <div onClick={e=>e.stopPropagation()} style={{position:"absolute",top:26,right:0,background:T.surface,border:`1px solid ${T.b1}`,borderRadius:7,boxShadow:"0 6px 18px rgba(0,0,0,.12)",zIndex:99,minWidth:135,overflow:"hidden"}}>
                          <button onClick={()=>{setCardMenu(null);onSelectProject&&onSelectProject(p);}}
                            style={{width:"100%",padding:"8px 12px",border:"none",background:"none",textAlign:"left",fontSize:12,color:T.t1,cursor:"pointer",display:"flex",alignItems:"center",gap:8,borderBottom:`1px solid ${T.b1}`}}
                            onMouseEnter={e=>e.currentTarget.style.background=T.bluL} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                            <IcArrow size={13} color={T.blu}/> {t("projects.open_project")}
                          </button>
                          {canCreateProject&&<button onClick={()=>{setCardMenu(null);setDupOf(p);}}
                            style={{width:"100%",padding:"8px 12px",border:"none",background:"none",textAlign:"left",fontSize:12,color:T.t1,cursor:"pointer",display:"flex",alignItems:"center",gap:8,borderBottom:"1px solid "+T.b1}}
                            onMouseEnter={e=>e.currentTarget.style.background=T.ambL} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                            <IcCopy size={13} color={T.amb}/> {t("projects.copy_project")}
                          </button>}
                          {isAdmin&&<button onClick={()=>{setCardMenu(null);setSettingsOf(p);}}
                            style={{width:"100%",padding:"8px 12px",border:"none",background:"none",textAlign:"left",fontSize:12,color:T.t1,cursor:"pointer",display:"flex",alignItems:"center",gap:8}}
                            onMouseEnter={e=>e.currentTarget.style.background=T.sltL} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                            <IcSet size={13} color={T.slt}/> {t("common.settings")}
                          </button>}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Meta */}
                  <div style={{display:"flex",gap:8,marginBottom:5}}>
                    <span style={{display:"flex",alignItems:"center",gap:3,fontSize:10.5,color:T.t3}}><IcLoc size={10} color={T.t4}/>{p.city}</span>
                    <span style={{fontSize:10.5,color:T.t3}}>{p.type}</span>
                    <span style={{fontSize:10.5,color:T.t3}}>{t("projects.pm")} <b style={{color:T.t2,fontWeight:600}}>{p.pm}</b></span>
                  </div>
                  {showSetup&&<SetupChips keys={setup.keys} s={setup.projects[p.id]} onOpen={tab=>openTab(p,tab)}/>}

                  {/* Progress */}
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                    <span style={{fontSize:10,color:T.t4}}>{t("common.progress")}</span>
                    <span style={{fontSize:10.5,fontWeight:700,color:progClr(p.progress)}}>{p.progress}%</span>
                  </div>
                  <PBar pct={p.progress} color={progClr(p.progress)} h={3}/>

                  {/* Finance */}
                  <div style={{display:"flex",gap:0,marginTop:7,paddingTop:7,borderTop:`1px solid ${T.b1}`,alignItems:"center"}}>
                    {[["BOQ",money(p.boqHidden,p.boq),T.t1],["Spent",money(p.expenseHidden,p.expense),T.amb],["Margin",(p.boqHidden||p.expenseHidden)?"—":`${margin>0?"+":""}₹${fmt(Math.abs(margin))}`,margin>0?T.grn:T.red]].map(([lbl,val,vc],i)=>(
                      <div key={lbl} style={{flex:1,paddingRight:6,borderRight:i<2?`1px solid ${T.b1}`:"none",paddingLeft:i>0?8:0}}>
                        <div style={{fontSize:8.5,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",marginBottom:1}}>{lbl}</div>
                        <div style={{fontSize:11,fontWeight:700,color:vc,fontVariantNumeric:"tabular-nums"}}>{val}</div>
                      </div>
                    ))}
                    <div style={{paddingLeft:8,flexShrink:0,textAlign:"right"}}>
                      <div style={{fontSize:9,color:T.t4,marginBottom:3,whiteSpace:"nowrap"}}>{p.end}</div>
                      <button onClick={e=>{e.stopPropagation();onSelectProject&&onSelectProject(p);}} style={{fontSize:10.5,fontWeight:600,color:T.blu,background:T.bluL,border:`1px solid ${T.bluM}`,cursor:"pointer",padding:"2px 8px",borderRadius:5,whiteSpace:"nowrap"}}>{t("projects.open")}</button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── LIST VIEW ── */}
      {view==="list"&&(
        <div className="gbf-box" style={{background:T.surface,border:`1px solid ${T.b1}`,borderRadius:8,overflow:"hidden"}}>
          <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"2.6fr 80px 110px 110px 150px 95px 95px 95px 80px",padding:"7px 16px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`,borderLeft:"3px solid transparent"}}>
            {["Project / Client","City","PM","Status","Progress","BOQ","Spent","Margin","End"].map((h,i)=>(
              <span key={i} style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".6px"}}>{h}</span>
            ))}
          </div>
          {paginated.map(p=>{
            const sm=SM[p.status]||SM["Ongoing"];
            const margin=p.boq-p.expense;
            return(
              <div key={p.id} onClick={()=>onSelectProject&&onSelectProject(p)}
                style={{display:"grid",gridTemplateColumns:"2.6fr 80px 110px 110px 150px 95px 95px 95px 80px",padding:"0 16px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",cursor:"pointer",minHeight:44,transition:"background .12s",borderLeft:`3px solid ${sm.c}55`}}
                onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB}
                onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <div style={{paddingRight:12,paddingTop:3,paddingBottom:3}}>
                  <div style={{fontSize:12.5,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p.name}</div>
                  <div style={{fontSize:10.5,color:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                    {p.client}
                    {!!p.tender_label&&(
                      <span onClick={e=>{e.stopPropagation();setFilterTender(String(p.tender_id));}}
                        title={"Tender: "+p.tender_label+" — is tender ki saari site"}
                        style={{color:T.ind,fontWeight:600,cursor:"pointer"}}>
                        {p.client?" · ":""}📄 {p.tender_label}
                      </span>
                    )}
                  </div>
                  {showSetup&&<SetupChips keys={setup.keys} s={setup.projects[p.id]} onOpen={tab=>openTab(p,tab)}/>}
                </div>
                <span style={{fontSize:12,color:T.t2}}>{p.city}</span>
                <span style={{fontSize:12,color:T.t2}}>{p.pm}</span>
                <div><span style={{display:"inline-block",background:sm.bg,color:sm.c,fontSize:10,fontWeight:600,padding:"2px 7px",borderRadius:20,border:`1px solid ${sm.c}33`}}>{p.status}</span></div>
                <div style={{paddingRight:8}}>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                    <span style={{fontSize:10.5,color:T.t4}}>{p.progress}%</span>
                  </div>
                  <div style={{height:4,background:T.b1,borderRadius:4,overflow:"hidden"}}><div style={{height:"100%",width:`${p.progress}%`,background:progClr(p.progress),borderRadius:4}}/></div>
                </div>
                <span style={{fontSize:12,fontWeight:600,color:T.t1,fontVariantNumeric:"tabular-nums"}}>{money(p.boqHidden,p.boq)}</span>
                <span style={{fontSize:12,fontWeight:600,color:T.amb,fontVariantNumeric:"tabular-nums"}}>{money(p.expenseHidden,p.expense)}</span>
                <span style={{fontSize:12,fontWeight:700,color:margin>0?T.grn:T.red,fontVariantNumeric:"tabular-nums"}}>{(p.boqHidden||p.expenseHidden)?"—":`${margin>0?"+":""}₹${fmt(Math.abs(margin))}`}</span>
                <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",gap:5}}>
                  <span style={{fontSize:10.5,color:T.t4}}>{p.end}</span>
                  {canCreateProject&&<button onClick={e=>{e.stopPropagation();setDupOf(p);}} style={{background:"none",border:`1px solid ${T.b1}`,borderRadius:5,padding:"2px 6px",cursor:"pointer",display:"flex",alignItems:"center",gap:3,fontSize:9.5,color:T.t3,transition:"all .12s"}} onMouseEnter={e=>{e.currentTarget.style.background=T.ambL;e.currentTarget.style.color=T.amb;e.currentTarget.style.borderColor=T.ambM;}} onMouseLeave={e=>{e.currentTarget.style.background="none";e.currentTarget.style.color=T.t3;e.currentTarget.style.borderColor=T.b1;}}><IcCopy size={10} color="currentColor"/> {t("mom.copy")}</button>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filtered.length===0&&!search&&filterCity==="All"&&filterStatus==="All"&&allProjects.length===0&&(
        <div style={{textAlign:"center",padding:"80px 0"}}><div style={{fontSize:36,marginBottom:8}}>📋</div><div style={{color:"#64748B",fontSize:14,fontWeight:600}}>{t("projects.no_projects_yet")}</div><div style={{color:"#94A3B8",fontSize:12,marginTop:4}}>{t("projects.create_your_first_project_to_get")}</div></div>
      )}
      {filtered.length===0&&(search||filterCity!=="All"||filterStatus!=="All"||allProjects.length>0)&&<div style={{textAlign:"center",padding:"60px 20px",color:T.t4}}><div style={{fontSize:38,marginBottom:10}}>🔍</div><div style={{fontSize:15,fontWeight:600,color:T.t2}}>{t("projects.no_projects_found")}</div><div style={{fontSize:12,marginTop:4,color:T.t4}}>{t("projects.try_changing_filters_or_search_term")}</div></div>}

      {/* ── PAGINATION ── */}
      {totalPages>1&&(
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:4,marginTop:14,padding:"10px 0"}}>
          <button onClick={()=>setPage(p=>Math.max(1,p-1))} disabled={page===1}
            style={{height:30,padding:"0 10px",borderRadius:6,border:`1.5px solid ${page===1?T.b1:T.blu}`,background:page===1?T.surfaceB:T.bluL,fontSize:12,fontWeight:600,color:page===1?T.t4:T.blu,cursor:page===1?"not-allowed":"pointer"}}>
           {t("projects.prev")}
          </button>
          {Array.from({length:totalPages},(_,i)=>i+1).filter(p=>p===1||p===totalPages||Math.abs(p-page)<=2).map((p,idx,arr)=>{
            const prev=arr[idx-1];
            const showEllipsis=prev&&p-prev>1;
            return(<span key={p}>
              {showEllipsis&&<span style={{padding:"0 4px",color:T.t4,fontSize:12}}>...</span>}
              <button onClick={()=>setPage(p)}
                style={{width:30,height:30,borderRadius:6,border:`1.5px solid ${page===p?T.blu:T.b1}`,background:page===p?T.blu:T.surface,color:page===p?"white":T.t2,fontSize:12,fontWeight:page===p?700:400,cursor:"pointer"}}>
                {p}
              </button>
            </span>);
          })}
          <button onClick={()=>setPage(p=>Math.min(totalPages,p+1))} disabled={page===totalPages}
            style={{height:30,padding:"0 10px",borderRadius:6,border:`1.5px solid ${page===totalPages?T.b1:T.blu}`,background:page===totalPages?T.surfaceB:T.bluL,fontSize:12,fontWeight:600,color:page===totalPages?T.t4:T.blu,cursor:page===totalPages?"not-allowed":"pointer"}}>
           {t("mom.next")}
          </button>
          <span style={{fontSize:11,color:T.t4,marginLeft:8}}>{t("projects.page_page_of_totalpages", { page, totalPages })}</span>
        </div>
      )}
      {showPulse&&<SitePulseDrawer initial={pulseInit} onClose={()=>{setShowPulse(false);setPulseInit(null);}} onSelectProject={onSelectProject}
        onOpenApprovals={(m)=>{setShowPulse(false);setPulseInit(null);setApprovalMode(m);setShowApprovals(true);}}/>}
      {showApprovals&&<ApprovalsDrawer onClose={()=>{setShowApprovals(false);apiCache.invalidate("approval-counts");loadApprovalCounts();}} mode={approvalMode} onSelectProject={onSelectProject}
        onCountSync={approvalMode==="materials"
          ? cnt=>{setMrPendingCount(cnt);apiCache.invalidate("approval-counts");}
          : undefined}
      />}
      {showIssuesDrawer&&<IssuesDrawer issues={allIssues} loading={issuesLoading} filter={issueFilter} setFilter={setIssueFilter} onClose={()=>setShowIssuesDrawer(false)} onIssueClose={(id)=>setAllIssues(p=>p.map(x=>x.id===id?{...x,status:"Closed"}:x))}/>}
      {showTodoDrawer&&<TodoDrawer todos={allTodos} loading={todosLoading} onClose={()=>{setShowTodoDrawer(false);api.get("/projects/my-todo-count").then(r=>{if(r.success&&r.data)setTodoCount(r.data.count||0);}).catch(()=>{});}} onSelectProject={onSelectProject}/>}
      {settingsOf&&<ProjectSettingsModal
        project={settingsOf}
        onClose={()=>setSettingsOf(null)}
        onUpdated={(updated)=>{
          setAllProjects(prev=>prev.map(p=>p.id===updated.id?updated:p));
          setSettingsOf(null);
        }}
        onDeleted={(id,action)=>{
          if(action==="deleted") setAllProjects(prev=>prev.filter(p=>p.id!==id));
          else setAllProjects(prev=>prev.filter(p=>p.id!==id)); // archived = hide
          setSettingsOf(null);
        }}
      />}
      {dupOf&&<DuplicateModal project={dupOf} onClose={()=>setDupOf(null)} onConfirm={async(payload)=>{
        // Real duplicate — backend copies the full task tree too.
        const res=await api.post(`/projects/${dupOf.id}/duplicate`,payload);
        if(res&&res.success&&res.data){
          setAllProjects(prev=>[...prev,mapProject(res.data)]);
          apiCache.invalidate("projects");
        }
        return res;
      }}/>}
      {showNew&&<NewProjectModal onClose={()=>setShowNew(false)} onCreated={np=>setAllProjects(prev=>[...prev,np])}/>}
    </div>
  );
}


// ── Issues Drawer ─────────────────────────────────────────────────────
function IssueChat({issueId}){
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
    <div style={{borderTop:"1px solid #F1F5F9",paddingTop:10,marginTop:8}}>
      <div style={{fontSize:9.5,fontWeight:700,color:"#94A3B8",textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>{t("projects.chat_comments", { comments: comments.length })}</div>
      {!loaded&&<div style={{fontSize:11,color:"#94A3B8",textAlign:"center",padding:"6px 0"}}>{t("common.loading")}</div>}
      {loaded&&comments.length===0&&<div style={{fontSize:11,color:"#CBD5E1",textAlign:"center",padding:"6px 0"}}>{t("projects.no_messages_yet")}</div>}
      <div style={{maxHeight:160,overflowY:"auto",marginBottom:8}}>
        {comments.map(c=>(
          <div key={c.id} style={{display:"flex",gap:7,marginBottom:7,alignItems:"flex-start"}}>
            <div style={{width:24,height:24,borderRadius:"50%",background:"linear-gradient(135deg,#2563EB,#7C3AED)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,fontSize:9,fontWeight:700,color:"white"}}>
              {(c.user_name||"?").charAt(0).toUpperCase()}
            </div>
            <div style={{flex:1}}>
              <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:2}}>
                <span style={{fontSize:10.5,fontWeight:700,color:"#1E293B"}}>{c.user_name||"—"}</span>
                <span style={{fontSize:9,color:"#94A3B8"}}>{fmtD(c.created_at)} {fmtT(c.created_at)}</span>
              </div>
              <div style={{padding:"6px 9px",background:"#F8FAFC",borderRadius:"0 7px 7px 7px",border:"1px solid #E2E8F0",fontSize:12,color:"#334155",lineHeight:1.5}}>{c.text}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{display:"flex",gap:6}}>
        <input value={text} onChange={e=>setText(e.target.value)}
          onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&send()}
          placeholder={t("projects.type_message")}
          style={{flex:1,padding:"7px 10px",borderRadius:7,border:"1.5px solid #E2E8F0",fontSize:12,color:"#1E293B",outline:"none",fontFamily:"inherit"}}/>
        <button onClick={send} disabled={sending||!text.trim()}
          style={{padding:"7px 12px",borderRadius:7,background:sending||!text.trim()?"#E2E8F0":"#2563EB",color:sending||!text.trim()?"#94A3B8":"white",border:"none",cursor:"pointer",fontSize:12,fontWeight:600}}>
         {t("common.send")}
        </button>
      </div>
    </div>
  );
}

function IssuesDrawer({issues, loading, filter, setFilter, onClose, onIssueClose}){
  const [expandedChat,setExpandedChat]=useState(null);
  const [fullPhoto,setFullPhoto]=useState(null);
  const [sortBy,setSortBy]=useState("date");      // date | project | assigned | category
  const [closingId,setClosingId]=useState(null);
  const [closeMsg,setCloseMsg]=useState("");
  const [showCloseFor,setShowCloseFor]=useState(null); // issue id
  const priC={"Low":{c:"#64748B",bg:"#F1F5F9"},"Medium":{c:"#D97706",bg:"#FEF3C7"},"High":{c:"#DC2626",bg:"#FEE2E2"},"Critical":{c:"#7C3AED",bg:"#EDE9FE"}};
  const issC={"Open":{c:"#DC2626",bg:"#FEE2E2"},"In Progress":{c:"#2563EB",bg:"#DBEAFE"},"Resolved":{c:"#16A34A",bg:"#DCFCE7"},"Closed":{c:"#64748B",bg:"#F1F5F9"}};
  const FILTERS=["All","Open","In Progress","Resolved","Closed"];
  const fmtDate=d=>d?new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"-";

  const filtered = (filter==="All"?issues:issues.filter(i=>i.status===filter)).slice().sort((a,b)=>{
    if(sortBy==="project")  return (a.project_name||"").localeCompare(b.project_name||"");
    if(sortBy==="assigned") return (a.assigned_to||"").localeCompare(b.assigned_to||"");
    if(sortBy==="category") return (a.work_category||"").localeCompare(b.work_category||"");
    return new Date(b.created_at)-new Date(a.created_at);
  });

  const handleCloseIssue=async(issueId)=>{
    setClosingId(issueId);
    try{
      // Post closing message first if any
      if(closeMsg.trim()){
        await api.post("/tasks/issues/"+issueId+"/comments",{text:"[Closed] "+closeMsg.trim()});
      }
      const r=await api.put("/tasks/issues/"+issueId,{status:"Closed"});
      if(r.success){ onIssueClose(issueId); setShowCloseFor(null); setCloseMsg(""); }
      else alert(r.message||"Failed");
    }catch(e){alert(e.message);}
    setClosingId(null);
  };

  return(<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:300,backdropFilter:"blur(2px)",animation:"fadeIn .25s ease"}}/>
    {fullPhoto&&(
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center",cursor:"zoom-out"}}>
        <img src={cld(fullPhoto, "full")} style={{maxWidth:"95vw",maxHeight:"90vh",objectFit:"contain",borderRadius:8}}/>
        <button onClick={()=>setFullPhoto(null)} style={{position:"absolute",top:16,right:16,background:"rgba(255,255,255,.15)",border:"none",borderRadius:"50%",width:36,height:36,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
    )}
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(520px,96vw)",background:"#F8FAFC",zIndex:301,boxShadow:"-8px 0 48px rgba(0,0,0,0.22), -2px 0 8px rgba(0,0,0,0.08)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .32s cubic-bezier(0.16,1,0.3,1)",borderRadius:"16px 0 0 16px"}}>
      {/* Header */}
      <div style={{background:"#0F172A",padding:"13px 18px",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:"white"}}>{t("projects.open_issues")}</div>
            <div style={{fontSize:11,color:"rgba(255,255,255,0.4)",marginTop:1}}>{t("projects.filtered_issuefiltered2_all_projects", { filtered: filtered.length, filtered2: filtered.length!==1?"s":"" })}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}>
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
        {/* Filter tabs */}
        <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:8}}>
          {FILTERS.map(f=>(
            <button key={f} onClick={()=>setFilter(f)}
              style={{padding:"4px 10px",borderRadius:20,border:"none",background:filter===f?"white":"rgba(255,255,255,0.1)",color:filter===f?"#0F172A":"rgba(255,255,255,0.6)",fontSize:11,fontWeight:filter===f?700:400,cursor:"pointer"}}>
              {f}{f!=="All"&&<span style={{marginLeft:4,fontSize:10,opacity:.8}}>{issues.filter(i=>i.status===f).length}</span>}
            </button>
          ))}
        </div>
        {/* Sort row */}
        <div style={{display:"flex",alignItems:"center",gap:6}}>
          <span style={{fontSize:10,color:"rgba(255,255,255,0.35)",whiteSpace:"nowrap"}}>{t("projects.sort")}</span>
          {[["date","Date"],["project","Project"],["assigned","Assigned"],["category","Category"]].map(([id,lbl])=>(
            <button key={id} onClick={()=>setSortBy(id)}
              style={{padding:"3px 9px",borderRadius:12,border:"none",background:sortBy===id?"rgba(255,255,255,.2)":"rgba(255,255,255,.07)",color:sortBy===id?"white":"rgba(255,255,255,.45)",fontSize:10.5,fontWeight:sortBy===id?700:400,cursor:"pointer"}}>
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div style={{flex:1,overflowY:"auto",padding:"12px 14px"}}>
        {loading&&<div style={{textAlign:"center",padding:"40px 0",color:"#94A3B8",fontSize:13}}>{t("projects.loading_issues")}</div>}
        {!loading&&filtered.length===0&&<div style={{textAlign:"center",padding:"50px 0",color:"#94A3B8",fontSize:13}}>{t("projects.no_issues_found")}</div>}
        {filtered.map(issue=>{
          const pc=priC[issue.priority]||priC["Medium"];
          const ic=issC[issue.status]||issC["Open"];
          const isClosed=issue.status==="Closed"||issue.status==="Resolved";
          return(
            <div key={issue.id} style={{background:"white",borderRadius:10,padding:"12px 14px",marginBottom:8,border:"1px solid #E2E8F0",borderLeft:`3px solid ${ic.c}`,opacity:isClosed?.7:1}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                <div style={{fontSize:13,fontWeight:700,color:"#1E293B",flex:1,marginRight:8}}>{issue.title}</div>
                <div style={{display:"flex",gap:4,flexShrink:0}}>
                  <span style={{background:pc.bg,color:pc.c,fontSize:9,fontWeight:700,padding:"2px 6px",borderRadius:4}}>{issue.priority}</span>
                  <span style={{background:ic.bg,color:ic.c,fontSize:9,fontWeight:700,padding:"2px 6px",borderRadius:4}}>{issue.status}</span>
                </div>
              </div>
              {/* Project + Task */}
              <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,flexWrap:"wrap"}}>
                <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth={2}><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>
                <span style={{fontSize:11,color:"#475569",fontWeight:600}}>{issue.project_name}</span>
                <span style={{fontSize:10,color:"#94A3B8"}}>·</span>
                <span style={{fontSize:11,color:"#64748B"}}>{issue.task_id?issue.task_name:t("tasks.bina_task")}</span>
                {issue.city&&<span style={{fontSize:10,color:"#94A3B8",marginLeft:2}}>· {issue.city}</span>}
              </div>
              {/* Photo + Assigned + Category + Chat + Date */}
              <div style={{display:"flex",gap:7,flexWrap:"wrap",alignItems:"center",marginBottom:issue.photo_url?8:0}}>
                {issue.photo_url&&(
                  <img src={cld(issue.photo_url, "thumb")} alt="issue"
                    onClick={()=>setFullPhoto(issue.photo_url)}
                    style={{width:44,height:44,borderRadius:6,objectFit:"cover",border:"1px solid #E2E8F0",cursor:"zoom-in",flexShrink:0}}/>
                )}
                <div style={{flex:1,display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
                  {issue.assigned_to&&<span style={{fontSize:10,color:"#2563EB",background:"#DBEAFE",borderRadius:4,padding:"1px 7px",fontWeight:600}}>👤 {issue.assigned_to}</span>}
                  {issue.work_category&&<span style={{fontSize:10,color:"#7C3AED",background:"#EDE9FE",borderRadius:4,padding:"1px 7px",fontWeight:600}}>🔧 {issue.work_category}</span>}
                  <span style={{fontSize:10,color:"#94A3B8",marginLeft:"auto"}}>{fmtDate(issue.created_at)}</span>
                  <button onClick={()=>setExpandedChat(expandedChat===issue.id?null:issue.id)}
                    style={{display:"flex",alignItems:"center",gap:4,padding:"2px 8px",borderRadius:5,border:"1px solid #E2E8F0",background:expandedChat===issue.id?"#DBEAFE":"white",cursor:"pointer",fontSize:10,color:expandedChat===issue.id?"#2563EB":"#64748B",fontWeight:600}}>
                    <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
                   {t("projects.chat")}
                  </button>
                  {!isClosed&&(
                    <button onClick={()=>{setShowCloseFor(showCloseFor===issue.id?null:issue.id);setCloseMsg("");}}
                      style={{display:"flex",alignItems:"center",gap:4,padding:"2px 8px",borderRadius:5,border:"1px solid #BBF7D0",background:showCloseFor===issue.id?"#DCFCE7":"white",cursor:"pointer",fontSize:10,color:"#16A34A",fontWeight:600}}>
                      <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M20 6L9 17l-5-5"/></svg>
                     {t("common.close")}
                    </button>
                  )}
                </div>
              </div>
              {expandedChat===issue.id&&<IssueChat issueId={issue.id}/>}
              {/* Close Issue section */}
              {!isClosed&&showCloseFor===issue.id&&(
                <div style={{marginTop:8,padding:"10px 12px",background:"#F0FDF4",borderRadius:8,border:"1px solid #BBF7D0"}}>
                  <div style={{fontSize:10.5,fontWeight:600,color:"#16A34A",marginBottom:6}}>{t("projects.closing_message_optional")}</div>
                  <textarea value={closeMsg} onChange={e=>setCloseMsg(e.target.value)} rows={2}
                    placeholder={t("projects.reason_for_closing_resolution_note")}
                    style={{width:"100%",padding:"7px 9px",borderRadius:6,border:"1.5px solid #BBF7D0",fontSize:12,color:"#1E293B",background:"white",outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"none"}}/>
                  <div style={{display:"flex",gap:6,marginTop:7}}>
                    <button onClick={()=>{setShowCloseFor(null);setCloseMsg("");}}
                      style={{flex:1,padding:"6px",borderRadius:6,background:"white",border:"1px solid #E2E8F0",fontSize:11.5,color:"#64748B",cursor:"pointer",fontWeight:500}}>{t("common.cancel")}</button>
                    <button onClick={()=>handleCloseIssue(issue.id)} disabled={closingId===issue.id}
                      style={{flex:2,padding:"6px",borderRadius:6,background:"#16A34A",border:"none",fontSize:11.5,color:"white",cursor:"pointer",fontWeight:700}}>
                      {closingId===issue.id?t("common.closing"):t("projects.confirm_close")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  </>);
}

// ── TODO DRAWER ─────────────────────────────────────────────────
// ── To-Do / Work poora karte waqt ki photo (29 Oct 2026) ──────────
// ── Kaam (work item) badlo (Entry Edit Phase 3, 29 Nov 2026) ──────
// Title / byora / tareekh / priority. Kaam dene wala samay ke andar seedha,
// baad me manzoori se; MOM / To Do / Tasks Edit tick = seedha. "✏" dabane par
// server se poochho (GET /entry-edit/mode). Kisko diya — yahan se nahi.
const WI_PRI=["High","Medium","Low"];
export function WorkItemEdit({w,onSaved}){
  const [open,setOpen]=useState(false);
  const [ee,setEe]=useState(null);
  const [loaded,setLoaded]=useState(false);
  const [f,setF]=useState(null);
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState("");
  const me=(()=>{ try{ return JSON.parse(localStorage.getItem("gb_user")||"{}")||{}; }catch(e){ return {}; } })();
  const mayTry=canAny(["MOM","To Do","Tasks"],"edit")||["admin","super_admin"].includes(me.role)||(w.assigned_by!=null&&String(w.assigned_by)===String(me.id));
  const orig=()=>({title:w.title||"",description:w.description||"",due_date:w.due_date?String(w.due_date).slice(0,10):"",priority:w.priority||"Medium"});
  useEffect(()=>{
    if(!open) return undefined;
    let dead=false;
    setLoaded(false); setErr(""); setF(orig());
    fetchEditMode("work_item",w.id).then(m=>{ if(!dead){ setEe(m); setLoaded(true); } });
    return ()=>{ dead=true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[open,w.id]);
  if(!mayTry||w.done) return null;
  if(!open) return <button data-testid={"wi-edit-"+w.id} onClick={()=>setOpen(true)} title={t("entry_edit.work_title")}
    style={{marginTop:6,padding:0,background:"none",border:"none",color:"#4B45C4",fontSize:11,fontWeight:700,cursor:"pointer"}}>✏ {t("entry_edit.btn_edit")}</button>;
  const ui=ee?editUi(ee,t("common.save")):{show:can("MOM","edit")||can("To Do","edit")||can("Tasks","edit"),disabled:false,label:t("common.save"),hint:"",warn:"",note:""};
  const editable=loaded&&ui.show&&!ui.disabled;
  const save=async()=>{
    if(busy||!f) return;
    const o=orig(),body={};
    for(const k of Object.keys(o)){ const v=String(f[k]??"").trim(); if(v!==String(o[k]).trim()) body[k]=v; }
    if(body.title!==undefined&&!body.title){ setErr(t("entry_edit.title_required")); return; }
    if(!Object.keys(body).length){ setErr(t("entry_edit.no_change")); return; }
    setBusy(true); setErr("");
    const r=await saveWithEditRule(b=>api.put("/work-items/"+w.id,b),body);
    setBusy(false);
    if(r.cancelled) return;
    if(!r.success){ setErr(r.message||t("entry_edit.save_failed")); return; }
    if(r.pending){ if(window.toast?.success) window.toast.success(r.message||t("entry_edit.sent")); else alert(r.message||t("entry_edit.sent")); }
    else { if(window.toast?.success) window.toast.success(t("entry_edit.saved")); onSaved&&onSaved(); }
    setOpen(false);
  };
  const inp={width:"100%",padding:"7px 9px",borderRadius:6,border:"1.5px solid #E2E8F0",fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",color:"#1E293B",background:"white"};
  const lbl={fontSize:9.5,fontWeight:700,color:"#64748B",display:"block",marginBottom:3,textTransform:"uppercase"};
  return (
    <div data-testid={"wi-edit-form-"+w.id} style={{marginTop:8,padding:"10px 11px",background:"#F8FAFC",border:"1px solid #E2E8F0",borderRadius:7}}>
      {!loaded&&<div style={{fontSize:11,color:"#94A3B8"}}>{t("common.loading")}</div>}
      {loaded&&(ui.hint||ui.note)&&<div style={{fontSize:11,lineHeight:1.45,marginBottom:7,color:ui.disabled||!ui.show?"#B45309":"#64748B",fontWeight:ui.disabled?700:400}}>{ui.hint||ui.note}</div>}
      {loaded&&ui.warn&&<div style={{fontSize:11,color:"#B45309",fontWeight:700,marginBottom:7}}>⚠ {t("entry_edit.admin_lock",{lock:ui.warn})}</div>}
      {loaded&&ui.show&&f&&(<>
        <label style={lbl}>{t("common.title")}</label>
        <input value={f.title} disabled={!editable} onChange={e=>{const v=e.target.value;setF(p=>({...p,title:v}));}} style={{...inp,marginBottom:7}}/>
        <label style={lbl}>{t("common.description")}</label>
        <textarea value={f.description} rows={2} disabled={!editable} onChange={e=>{const v=e.target.value;setF(p=>({...p,description:v}));}} style={{...inp,resize:"vertical",marginBottom:7}}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
          <div><label style={lbl}>{t("common.due_date")}</label>
            <input type="date" value={f.due_date} disabled={!editable} onChange={e=>{const v=e.target.value;setF(p=>({...p,due_date:v}));}} style={inp}/></div>
          <div><label style={lbl}>{t("common.priority")}</label>
            <PickSelect value={f.priority} disabled={!editable} onChange={e=>{const v=e.target.value;setF(p=>({...p,priority:v}));}} style={inp}>
              {WI_PRI.map(p=><option key={p} value={p}>{p}</option>)}
            </PickSelect></div>
        </div>
      </>)}
      {err&&<div style={{fontSize:11,color:"#DC2626",fontWeight:600,marginTop:6}}>{err}</div>}
      <div style={{display:"flex",gap:8,justifyContent:"flex-end",marginTop:8}}>
        <button onClick={()=>{ if(!busy) setOpen(false); }} style={{padding:"5px 11px",borderRadius:6,border:"1px solid #E2E8F0",background:"white",color:"#64748B",fontSize:11,fontWeight:600,cursor:"pointer"}}>{t("common.cancel")}</button>
        {loaded&&ui.show&&<button onClick={save} disabled={!editable||busy}
          style={{padding:"5px 13px",borderRadius:6,border:"none",background:!editable||busy?"#94A3B8":"#4B45C4",color:"white",fontSize:11,fontWeight:700,cursor:!editable||busy?"not-allowed":"pointer"}}>
          {busy?t("common.saving"):(ee&&ee.mode==="request"?t("entry_edit.send_approval"):t("common.save"))}
        </button>}
      </div>
    </div>
  );
}

// Photo Settings → "To-Do poora karne par photo" / "Work poora karne par photo".
// Cloudinary par chadhti hai (uploadManager), URL tick ke saath server ko.
function TodoPhotoPick({urls,onAdd,onRemove,uploading,onUploading,mode}){
  if(mode==="off") return null;
  const pick=e=>{
    const files=[...(e.target.files||[])].slice(0,Math.max(0,3-urls.length));
    e.target.value="";
    for(const file of files){
      onUploading(1);
      uploadManager.add({file,folder:"gb_buildcon/todo",label:file.name,
        onDone:url=>{ onUploading(-1); onAdd(url); },
        onError:()=>onUploading(-1)});
    }
  };
  return(
    <div style={{marginTop:10}} onClick={e=>e.stopPropagation()}>
      <div style={{fontSize:10,fontWeight:700,color:"#64748B",letterSpacing:".5px",marginBottom:5}}>
        {t("projects.todo_photo_label")} <span style={{fontWeight:600,color:mode==="required"?"#B91C1C":"#94A3B8"}}>{mode==="required"?t("projects.photo_zaroori"):t("projects.photo_marzi_se")}</span>
      </div>
      <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
        {urls.map(u=>(
          <div key={u} style={{position:"relative"}}>
            <img src={cld(u,"thumb")} alt="" style={{width:52,height:52,objectFit:"cover",borderRadius:6,border:"1px solid #E2E8F0"}}/>
            <button type="button" onClick={()=>onRemove(u)} aria-label={t("projects.photo_hatao")} style={{position:"absolute",top:-6,right:-6,width:18,height:18,borderRadius:9,border:"1px solid #E2E8F0",background:"white",fontSize:10,cursor:"pointer",padding:0}}>×</button>
          </div>
        ))}
        {urls.length<3&&(
          <label style={{padding:"6px 12px",borderRadius:6,border:"1px dashed #CBD5E1",background:"white",color:"#475569",fontSize:11,fontWeight:600,cursor:"pointer"}}>
            {uploading>0?t("projects.photo_upload_ho_rahi"):t("projects.photo_lagao")}
            <input type="file" accept="image/*" multiple onChange={pick} style={{display:"none"}}/>
          </label>
        )}
      </div>
    </div>
  );
}

export function TodoDrawer({todos,loading,onClose,onSelectProject}){
  const [filter,setFilter]=useState("Pending"); // Pending | Done | All | Work
  const [localTodos,setLocalTodos]=useState(todos);
  const [expandedId,setExpandedId]=useState(null);
  const [savingChk,setSavingChk]=useState(null);
  const [showAddForm,setShowAddForm]=useState(false);
  // Default project_id = null  (= "Company level", spec §5). User picks a
  // project to scope the new todo under it.
  const [newTodo,setNewTodo]=useState({title:"",priority:"Medium",category:"Admin",due_date:"",project_id:null});
  const [creating,setCreating]=useState(false);
  // Projects list for the scope selector — loaded once on mount.
  const [projects,setProjects]=useState([]);
  const [pinging,setPinging]=useState(null); // todo id currently being pinged
  // Photo (29 Oct 2026): key = source:id → [url]; uploading = chadh rahi ginti
  const [photos,setPhotos]=useState({});
  const [uploading,setUploading]=useState({});
  const [pol,setPol]=useState({});          // Photo Settings — todo / work ka mode
  const [works,setWorks]=useState(null);     // Work (GET /work-items?scope=mine|given)
  // "Mujhe mila" | "Maine diya" (29 Nov 2026, Prafull: "diya hua kaam bhi dikhao") —
  // backend scope=given pehle se tha, web sirf mine dikhata tha; phone jaisa.
  const [workScope,setWorkScope]=useState("mine");
  const [workMsg,setWorkMsg]=useState({});
  useEffect(()=>{ setLocalTodos(todos); },[todos]);
  const loadWorks=(sc)=>{
    const s=typeof sc==="string"?sc:workScope;
    return api.get("/work-items?scope="+s).then(r=>setWorks(r&&r.success&&Array.isArray(r.data)?r.data:[])).catch(()=>setWorks([]));
  };
  const pickScope=sc=>{ if(sc===workScope) return; setWorkScope(sc); setWorks(null); loadWorks(sc); };
  useEffect(()=>{
    api.get("/projects").then(r=>{
      if(r && r.success && Array.isArray(r.data)) setProjects(r.data);
    }).catch(()=>{});
    api.get("/settings/photo").then(r=>{ if(r&&r.success&&r.data&&r.data.settings) setPol(r.data.settings); }).catch(()=>{});
    loadWorks();
  },[]);
  const keyOf=t=>(t._source||"x")+":"+t.id;
  const addPhoto=(k,u)=>setPhotos(p=>({...p,[k]:[...(p[k]||[]),u]}));
  const delPhoto=(k,u)=>setPhotos(p=>({...p,[k]:(p[k]||[]).filter(x=>x!==u)}));
  const bump=(k,d)=>setUploading(p=>({...p,[k]:Math.max(0,(p[k]||0)+d)}));
  const modeOf=k=>(pol[k]&&pol[k].mode)||"optional";
  const workOpen=(works||[]).filter(w=>!w.done).length;
  const workDone=async(w,done)=>{
    const k="w:"+w.id;
    if(done&&(uploading[k]||0)>0){ alert(t("projects.photo_upload_ho_rahi")); return; }
    setWorkMsg(p=>({...p,[k]:""}));
    const r=done?await api.put("/work-items/"+w.id+"/done",{photo_urls:photos[k]||[]}):await api.put("/work-items/"+w.id+"/reopen",{});
    if(r&&r.success){ setPhotos(p=>({...p,[k]:[]})); loadWorks(); }
    else setWorkMsg(p=>({...p,[k]:(r&&r.message)||t("projects.save_nahi_hua")}));
  };
  const priC={"High":{c:"#DC2626",bg:"#FEE2E2"},"Medium":{c:"#D97706",bg:"#FEF3C7"},"Low":{c:"#64748B",bg:"#F1F5F9"}};
  const fmtDate=d=>d?new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"";

  const parsed=localTodos.map(t=>{
    let cl=[];
    try{ cl=typeof t.checklist==="string"?JSON.parse(t.checklist):(t.checklist||[]); }catch(e){}
    return {...t,done:t.status==="done"||t.status==="Completed",checklist:cl};
  });
  const filtered=filter==="All"?parsed:filter==="Pending"?parsed.filter(t=>!t.done):parsed.filter(t=>t.done);
  const pendingCount=parsed.filter(t=>!t.done).length;
  const doneCount=parsed.filter(t=>t.done).length;

  const goToProject = (t) => {
    onClose();
    if (t.project_id) onSelectProject && onSelectProject({ id: t.project_id, name: t.project_name, initialTab: "todo" });
  };

  // Source-aware routing — mobile-created project todos live in
  // company_todos (with project_id set), web-created live in project_tasks.
  // The `_source` discriminator from /projects/all-todos drives the path.
  const apiPathFor = (t) => {
    const useCompanyEndpoint = t._source === "company_todo"
      || (t._source !== "project_task" && !t.project_id);
    return useCompanyEndpoint
      ? `/projects/company-todos/${t.id}`
      : `/projects/${t.project_id}/tasks/${t.id}`;
  };

  // Inverse of progressFromStatus — given checklist completion %, derive
  // the task status so the checklist drives the bucket the todo lives in.
  const statusFromPct = (pct) => {
    if (pct >= 100) return t("common.completed");
    if (pct > 0)    return t("projects.in_progress");
    return t("common.not_started");
  };

  // Poora karte waqt photo saath (To-Do ki photo, key "todo"). Server mana kare
  // (photo zaroori, ijazat) to tick wapas aur wajah dikhao — pehle chupchaap laga rehta tha.
  const toggleDone = async (item, e) => {
    if (e) e.stopPropagation();
    const k = keyOf(item);
    if (!item.done && (uploading[k] || 0) > 0) { alert(t("projects.photo_upload_ho_rahi")); return; }
    const newStatus = item.done ? "Not Started" : "Completed";
    const body = { status: newStatus };
    if (!item.done) body.photo_urls = photos[k] || [];
    setLocalTodos(prev => prev.map(x => x.id === item.id && x._source === item._source ? { ...x, status: newStatus } : x));
    let res = null;
    try { res = await api.put(apiPathFor(item), body); } catch (err) { res = null; }
    if (res && res.success) {
      if (!item.done) {
        setPhotos(p => ({ ...p, [k]: [] }));
        setLocalTodos(prev => prev.map(x => x.id === item.id && x._source === item._source ? { ...x, photo_urls: [...(x.photo_urls || []), ...(body.photo_urls || [])] } : x));
      }
      return;
    }
    setLocalTodos(prev => prev.map(x => x.id === item.id && x._source === item._source ? { ...x, status: item.status } : x));
    alert((res && !res._networkError && res.message) || t("projects.save_nahi_hua"));
  };

  const toggleChecklistItem = async (t, idx, e) => {
    if (e) e.stopPropagation();
    setSavingChk(`${t.id}-${idx}`);
    const updatedChecklist = (t.checklist||[]).map((c,i) => i===idx ? {...c, done: !c.done} : c);
    // Auto-derive status from new checklist progress — send one combined
    // PUT (checklist + status) when status would change so we don't fire
    // two requests and risk a PUT-order race.
    const body = { checklist: updatedChecklist };
    let nextStatus = t.status;
    if (updatedChecklist.length > 0) {
      const pct = Math.round((updatedChecklist.filter(c=>c.done).length / updatedChecklist.length) * 100);
      const derived = statusFromPct(pct);
      if (derived !== t.status) { body.status = derived; nextStatus = derived; }
    }
    setLocalTodos(prev => prev.map(x => x.id === t.id
      ? { ...x, checklist: JSON.stringify(updatedChecklist), status: nextStatus }
      : x));
    try {
      await api.put(apiPathFor(t), body);
    } catch (err) {
      setLocalTodos(prev => prev.map(x => x.id === t.id
        ? { ...x, checklist: JSON.stringify(t.checklist), status: t.status }
        : x));
    }
    setSavingChk(null);
  };

  return(<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:300,backdropFilter:"blur(2px)",animation:"fadeIn .25s ease"}}/>
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(480px,96vw)",background:"#F8FAFC",zIndex:301,boxShadow:"-8px 0 48px rgba(0,0,0,0.22), -2px 0 8px rgba(0,0,0,0.08)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .32s cubic-bezier(0.16,1,0.3,1)",borderRadius:"16px 0 0 16px"}}>
      {/* Header */}
      <div style={{background:"#0F172A",padding:"13px 18px",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:"white"}}>{t("projects.my_to_do")}</div>
            <div style={{fontSize:11,color:"rgba(255,255,255,0.4)",marginTop:1}}>{t("projects.pendingcount_pending_donecount_done_all_projects", { pendingCount, doneCount })}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}>
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div style={{display:"flex",gap:4,alignItems:"center",justifyContent:"space-between"}}>
          <div style={{display:"flex",gap:4}}>
            {["Pending","Done","All"].map(f=>(
              <button key={f} onClick={()=>setFilter(f)}
                style={{padding:"4px 10px",borderRadius:20,border:"none",background:filter===f?"white":"rgba(255,255,255,0.1)",color:filter===f?"#0F172A":"rgba(255,255,255,0.6)",fontSize:11,fontWeight:filter===f?700:400,cursor:"pointer"}}>
                {f} {f==="Pending"?`(${pendingCount})`:f==="Done"?`(${doneCount})`:`(${parsed.length})`}
              </button>
            ))}
            {/* Meeting se mila roz ka Work (29 Oct 2026) — Meri Zimmedari jaisa, web par yahin */}
            <button onClick={()=>setFilter("Work")}
              style={{padding:"4px 10px",borderRadius:20,border:"none",background:filter==="Work"?"white":"rgba(255,255,255,0.1)",color:filter==="Work"?"#0F172A":"rgba(255,255,255,0.6)",fontSize:11,fontWeight:filter==="Work"?700:400,cursor:"pointer"}}>
              {t("projects.wk_filter",{n:workOpen})}
            </button>
          </div>
          <button onClick={()=>setShowAddForm(p=>!p)}
            style={{padding:"5px 11px",borderRadius:6,border:"1px solid rgba(255,255,255,0.2)",background:showAddForm?"#7C3AED":"rgba(255,255,255,0.1)",color:"white",fontSize:11,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}>
            {showAddForm?t("projects.cancel"):t("projects.company_todo")}
          </button>
        </div>
      </div>

      {/* Add Company Todo form */}
      {showAddForm && (
        <div style={{padding:"12px 14px",background:"#F5F3FF",borderBottom:"1px solid #DDD6FE",flexShrink:0}}>
          <div style={{fontSize:10.5,fontWeight:700,color:"#7C3AED",letterSpacing:".4px",marginBottom:8}}>{t("projects.new_todo")}</div>
          <input value={newTodo.title} onChange={e=>setNewTodo(p=>({...p,title:e.target.value}))}
            placeholder={t("projects.todo_title")} autoFocus
            style={{width:"100%",padding:"7px 10px",borderRadius:6,border:"1.5px solid #DDD6FE",fontSize:12.5,outline:"none",fontFamily:"inherit",boxSizing:"border-box",marginBottom:8}}/>
          {/* ── Scope selector — Company level vs a specific project. ── */}
          <div style={{marginBottom:8}}>
            <div style={{fontSize:9.5,fontWeight:700,color:"#7C3AED",letterSpacing:".4px",marginBottom:4}}>{t("projects.kahaan_banega")}</div>
            <PickSelect
              value={newTodo.project_id || ""}
              onChange={e=>setNewTodo(p=>({...p,project_id:e.target.value?Number(e.target.value):null}))}
              style={{width:"100%",padding:"7px 10px",borderRadius:6,border:"1.5px solid #DDD6FE",fontSize:12,outline:"none",fontFamily:"inherit",background:"white",boxSizing:"border-box"}}>
              <option value="">{t("projects.company_level_sabhi_projects_ke_liye")}</option>
              {projects.map(p=>(
                <option key={p.id} value={p.id}>📍 {p.name}{p.city?" · "+p.city:""}</option>
              ))}
            </PickSelect>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6,marginBottom:8}}>
            <SearchSelect value={newTodo.priority} options={["High","Medium","Low"]} compact
              onChange={v=>setNewTodo(p=>({...p,priority:v}))} placeholder={t("common.priority")}/>
            <SearchSelect value={newTodo.category} options={["Admin","Finance","HR","Compliance","Other"]} compact
              onChange={v=>setNewTodo(p=>({...p,category:v}))} placeholder={t("common.category")}/>
            <input type="date" value={newTodo.due_date} onChange={e=>setNewTodo(p=>({...p,due_date:e.target.value}))}
              style={{padding:"6px 8px",borderRadius:6,border:"1px solid #DDD6FE",fontSize:11,outline:"none"}}/>
          </div>
          <button onClick={async()=>{
            if(!newTodo.title.trim()) return;
            setCreating(true);
            const res = await api.post("/projects/company-todos", newTodo);
            if(res.success){
              // Lookup project_name from local list if project_id set.
              const proj = newTodo.project_id ? projects.find(p=>p.id===newTodo.project_id) : null;
              setLocalTodos(prev=>[{
                ...res.data,
                project_id: newTodo.project_id || null,
                project_name: proj ? proj.name : null,
              },...prev]);
              setNewTodo({title:"",priority:"Medium",category:"Admin",due_date:"",project_id:null});
              setShowAddForm(false);
            }
            setCreating(false);
          }} disabled={!newTodo.title.trim()||creating}
            style={{width:"100%",padding:"8px",borderRadius:6,border:"none",background:newTodo.title.trim()?"#7C3AED":"#ccc",color:"white",fontSize:12,fontWeight:700,cursor:newTodo.title.trim()?"pointer":"not-allowed"}}>
            {creating?t("common.adding"):(newTodo.project_id?t("projects.add_to_project_todo"):t("projects.add_company_todo"))}
          </button>
        </div>
      )}

      {/* Content */}
      <div style={{flex:1,overflow:"auto",padding:"10px 14px"}}>
        {filter==="Work"?(<>
          <div style={{display:"flex",gap:6,marginBottom:10}}>
            {[["mine","projects.wk_scope_mine"],["given","projects.wk_scope_given"]].map(([sc,k])=>(
              <button key={sc} onClick={()=>pickScope(sc)}
                style={{padding:"5px 12px",borderRadius:14,border:workScope===sc?"1.5px solid #4B45C4":"1px solid #E2E8F0",background:workScope===sc?"#EEF0FB":"white",color:workScope===sc?"#4B45C4":"#475569",fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
                {t(k)}
              </button>
            ))}
          </div>
          {works===null?<div style={{textAlign:"center",padding:"40px 0",color:"#94A3B8",fontSize:13}}>{t("common.loading")}</div>
          :works.length===0?<div style={{textAlign:"center",padding:"40px 0",color:"#94A3B8",fontSize:13}}>{t(workScope==="given"?"projects.wk_none_given":"projects.wk_none")}</div>
          :works.map(w=>{
            const k="w:"+w.id;
            return(
              <div key={w.id} style={{background:"white",borderRadius:8,border:`1px solid ${w.overdue?"#FECACA":"#E2E8F0"}`,marginBottom:8,borderLeft:`3px solid ${w.done?"#22C55E":w.overdue?"#DC2626":"#4B45C4"}`,padding:"10px 13px"}}>
                <div style={{display:"flex",alignItems:"flex-start",gap:8}}>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:13,fontWeight:600,color:w.done?"#94A3B8":"#1E293B",textDecoration:w.done?"line-through":"none",lineHeight:1.4}}>{w.title}</div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:4,fontSize:10.5,color:"#64748B"}}>
                      {w.source==="meeting"&&<span style={{fontWeight:600,color:"#4B45C4",background:"#EEF0FB",padding:"1px 7px",borderRadius:10}}>{t("projects.wk_meeting_se")}</span>}
                      {w.project_name&&<span>{w.project_name}</span>}
                      {workScope==="given"
                        ?(w.assigned_name&&<span>· {t("projects.wk_to",{name:w.assigned_name})}</span>)
                        :(w.assigned_by_name&&<span>· {t("projects.wk_by",{name:w.assigned_by_name})}</span>)}
                      {workScope==="given"&&w.done&&w.done_by_name&&<span>· {t("projects.wk_done_by",{name:w.done_by_name})}</span>}
                      {w.due_date&&<span>· {t("projects.due_fmtdate",{fmtDate:fmtDate(w.due_date)})}</span>}
                      {w.overdue&&<span style={{color:"#DC2626",fontWeight:700}}>· {t("projects.wk_overdue")}</span>}
                    </div>
                    {w.description&&<div style={{fontSize:11.5,color:"#475569",marginTop:5,lineHeight:1.45}}>{w.description}</div>}
                    {(w.photo_urls||[]).length>0&&<div style={{display:"flex",gap:6,marginTop:6}}>{w.photo_urls.map(u=><img key={u} src={cld(u,"thumb")} alt="" style={{width:44,height:44,objectFit:"cover",borderRadius:6,border:"1px solid #E2E8F0"}}/>)}</div>}
                    {!w.done&&<TodoPhotoPick urls={photos[k]||[]} onAdd={u=>addPhoto(k,u)} onRemove={u=>delPhoto(k,u)} uploading={uploading[k]||0} onUploading={d=>bump(k,d)} mode={modeOf("work")}/>}
                    {workMsg[k]&&<div style={{fontSize:11,color:"#DC2626",marginTop:5}}>{workMsg[k]}</div>}
                    <WorkItemEdit w={w} onSaved={loadWorks}/>
                  </div>
                  <button onClick={()=>workDone(w,!w.done)}
                    style={{padding:"6px 12px",borderRadius:6,border:w.done?"1px solid #E2E8F0":"none",background:w.done?"white":"#15803D",color:w.done?"#475569":"white",fontSize:11,fontWeight:700,cursor:"pointer",flexShrink:0}}>
                    {w.done?t("projects.wk_reopen"):t("projects.wk_ho_gaya")}
                  </button>
                </div>
              </div>
            );
          })}
        </>):loading?<div style={{textAlign:"center",padding:"40px 0",color:"#94A3B8",fontSize:13}}>{t("common.loading")}</div>
        :filtered.length===0?<div style={{textAlign:"center",padding:"40px 0",color:"#94A3B8",fontSize:13}}>{t("projects.no_todos_found")}</div>
        :filtered.map(item=>{
          const pr=priC[item.priority]||priC["Medium"];
          const clDone=(item.checklist||[]).filter(c=>c.done).length;
          const isExpanded = expandedId === item.id;
          const hasChecklist = item.checklist && item.checklist.length > 0;
          return(
            <div key={item.id}
              style={{background:"white",borderRadius:8,border:`1px solid ${isExpanded?"#3B82F6":"#E2E8F0"}`,marginBottom:8,borderLeft:`3px solid ${pr.c}`,transition:"all .15s",overflow:"hidden",boxShadow:isExpanded?"0 4px 14px rgba(59,130,246,0.15)":"none"}}>
              <div onClick={()=>setExpandedId(isExpanded?null:item.id)}
                style={{padding:"10px 13px",cursor:"pointer"}}
                onMouseEnter={e=>{if(!isExpanded){e.currentTarget.parentElement.style.boxShadow="0 4px 14px rgba(15,23,42,0.08)";e.currentTarget.parentElement.style.borderColor="#BFDBFE";}}}
                onMouseLeave={e=>{if(!isExpanded){e.currentTarget.parentElement.style.boxShadow="none";e.currentTarget.parentElement.style.borderColor="#E2E8F0";}}}>
                <div style={{display:"flex",alignItems:"flex-start",gap:8}}>
                  <div onClick={(e)=>toggleDone(item,e)} title={item.done?t("projects.mark_as_pending"):t("projects.mark_as_done")}
                    style={{width:18,height:18,borderRadius:4,border:item.done?`none`:`1.5px solid #CBD5E1`,background:item.done?"#22C55E":"transparent",flexShrink:0,marginTop:1,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer"}}>
                    {item.done&&<svg width={10} height={10} viewBox="0 0 10 10" fill="none" stroke="white" strokeWidth={2.2}><path d="M2 5l2.5 2.5L8 3"/></svg>}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:13,fontWeight:600,color:item.done?"#94A3B8":"#1E293B",textDecoration:item.done?"line-through":"none",marginBottom:4,lineHeight:1.4}}>{item.title}</div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
                      {item.project_name && <span onClick={(e)=>{e.stopPropagation();goToProject(item);}}
                        style={{fontSize:10,fontWeight:600,color:"#3B82F6",background:"#EFF6FF",padding:"1px 7px",borderRadius:10,cursor:"pointer",border:"1px solid #BFDBFE"}}>{item.project_name}</span>}
                      {!item.project_id&&<span style={{fontSize:10,fontWeight:600,color:"#7C3AED",background:"#F5F3FF",padding:"1px 7px",borderRadius:10,border:"1px solid #DDD6FE"}}>{t("projects.company")}</span>}
                      {item.category&&item.category!=="Other"&&<span style={{fontSize:10,color:"#64748B",background:"#F1F5F9",padding:"1px 6px",borderRadius:10}}>{item.category}</span>}
                      <span style={{fontSize:10,fontWeight:600,color:pr.c,background:pr.bg,padding:"1px 6px",borderRadius:10}}>{item.priority}</span>
                      {item.assigned_name&&<span style={{fontSize:10,color:"#64748B"}}>@{item.assigned_name.split(" ")[0]}</span>}
                      {item.due_date&&<span style={{fontSize:10,color:"#64748B"}}>{t("projects.due_fmtdate", { fmtDate: fmtDate(item.due_date) })}</span>}
                      {hasChecklist&&<span style={{fontSize:10,fontWeight:600,color:clDone===item.checklist.length?"#22C55E":"#94A3B8"}}>☑ {clDone}/{item.checklist.length}</span>}
                    </div>
                  </div>
                  <span style={{fontSize:11,color:"#94A3B8",flexShrink:0,marginTop:2,transition:"transform .2s",transform:isExpanded?"rotate(180deg)":"rotate(0)"}}>▼</span>
                </div>
              </div>

              {/* Expanded detail panel */}
              {isExpanded && (
                <div style={{padding:"0 13px 12px",borderTop:"1px dashed #E2E8F0",background:"#F8FAFC"}}>
                  {/* Raised-by row — created_by_name + created_at (matches mobile) */}
                  {(item.created_by_name || item.created_at) && (() => {
                    const stamp = (() => {
                      if (!item.created_at) return "";
                      try {
                        const d = new Date(item.created_at);
                        const date = d.toLocaleDateString("en-IN", { day:"2-digit", month:"short",year:"2-digit" });
                        const time = d.toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit", hour12: true });
                        return date + " · " + time;
                      } catch (_) { return ""; }
                    })();
                    return (
                      <div style={{paddingTop:10,fontSize:11,color:"#64748B"}}>
                        <span style={{fontWeight:600,color:"#475569"}}>{t("projects.raised_by")}</span>{" "}
                        {item.created_by_name || "—"}{stamp ? " · " + stamp : ""}
                      </div>
                    );
                  })()}

                  {hasChecklist ? (
                    <div style={{paddingTop:10}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                        <div style={{fontSize:10,fontWeight:700,color:"#64748B",letterSpacing:".5px"}}>{t("projects.checklist")}</div>
                        <span style={{fontSize:10,fontWeight:700,color:clDone===item.checklist.length?"#15803D":"#7C3AED"}}>{clDone}/{item.checklist.length}</span>
                      </div>
                      {/* Progress bar — drives task status via toggleChecklistItem */}
                      <div style={{height:4,background:"#E2E8F0",borderRadius:2,marginBottom:8,overflow:"hidden"}}>
                        <div style={{
                          height:"100%",
                          width: Math.round((clDone/item.checklist.length)*100)+"%",
                          background: clDone===item.checklist.length ? "#15803D" : "#7C3AED",
                          borderRadius:2,
                          transition:"width .3s",
                        }}/>
                      </div>
                      {item.checklist.map((c,idx)=>(
                        <div key={idx} onClick={(e)=>toggleChecklistItem(item,idx,e)}
                          style={{display:"flex",alignItems:"center",gap:9,padding:"7px 8px",borderRadius:6,cursor:"pointer",marginBottom:3,background:c.done?"#F0FDF4":"transparent",transition:"background .12s"}}
                          onMouseEnter={e=>{if(!c.done)e.currentTarget.style.background="#F1F5F9";}}
                          onMouseLeave={e=>{if(!c.done)e.currentTarget.style.background="transparent";}}>
                          <div style={{width:16,height:16,borderRadius:4,border:c.done?"none":"1.5px solid #CBD5E1",background:c.done?"#22C55E":"white",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",opacity:savingChk===`${item.id}-${idx}`?.5:1}}>
                            {c.done&&<svg width={9} height={9} viewBox="0 0 10 10" fill="none" stroke="white" strokeWidth={2.5}><path d="M2 5l2.5 2.5L8 3"/></svg>}
                          </div>
                          <span style={{flex:1,fontSize:12.5,color:c.done?"#94A3B8":"#1E293B",textDecoration:c.done?"line-through":"none"}}>{c.text||c.t||c.title||c.item||c.label||c.name||t("common.item")}</span>
                          {savingChk===`${item.id}-${idx}`&&<span style={{fontSize:9,color:"#94A3B8"}}>{t("projects.saving")}</span>}
                        </div>
                      ))}
                    </div>
                  ):(
                    <div style={{padding:"12px 4px",fontSize:11.5,color:"#94A3B8",fontStyle:"italic"}}>{t("projects.no_checklist_items")}</div>
                  )}
                  {item.description && (
                    <div style={{marginTop:10,paddingTop:8,borderTop:"1px dashed #E2E8F0",fontSize:11.5,color:"#475569",lineHeight:1.5}}>
                      <div style={{fontSize:9.5,fontWeight:700,color:"#64748B",letterSpacing:".5px",marginBottom:4}}>DESCRIPTION</div>
                      {item.description}
                    </div>
                  )}
                  {(item.photo_urls||[]).length>0&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:10}}>{item.photo_urls.map(u=><img key={u} src={cld(u,"thumb")} alt="" style={{width:52,height:52,objectFit:"cover",borderRadius:6,border:"1px solid #E2E8F0"}}/>)}</div>}
                  {!item.done&&<TodoPhotoPick urls={photos[keyOf(item)]||[]} onAdd={u=>addPhoto(keyOf(item),u)} onRemove={u=>delPhoto(keyOf(item),u)} uploading={uploading[keyOf(item)]||0} onUploading={d=>bump(keyOf(item),d)} mode={modeOf("todo")}/>}
                  <div style={{marginTop:10,display:"flex",gap:8,flexWrap:"wrap"}}>
                    {/* Ping the assignee — backend writes a todo_ping notification. */}
                    {item.assigned_to && (
                      <button onClick={async(e)=>{
                        e.stopPropagation();
                        if (pinging === item.id) return;
                        setPinging(item.id);
                        const path = item._source === "company_todo" || (item._source !== "project_task" && !item.project_id)
                          ? "/projects/company-todos/" + item.id + "/ping"
                          : "/tasks/" + item.id + "/ping";
                        try { await api.post(path, {}); } catch (_) {}
                        setPinging(null);
                      }}
                        disabled={pinging === item.id}
                        style={{padding:"6px 12px",borderRadius:6,border:"none",background:"#D97706",color:"white",fontSize:11,fontWeight:700,cursor:pinging===item.id?"wait":"pointer",display:"flex",alignItems:"center",gap:4,opacity:pinging===item.id?0.7:1}}>
                        <span>{pinging === item.id ? t("projects.pinging") : t("projects.ping")}</span>
                        {pinging !== item.id && <span>🔔</span>}
                      </button>
                    )}
                    {item.project_id && (
                      <button onClick={(e)=>{e.stopPropagation();goToProject(item);}}
                        style={{padding:"6px 12px",borderRadius:6,border:"1px solid #BFDBFE",background:"#EFF6FF",color:"#3B82F6",fontSize:11,fontWeight:600,cursor:"pointer"}}>
                       {t("projects.open_in_project")}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  </>);
}

// App.js ka deep-link (notification / Profit Dashboard se project) isi shakal me project banata hai.
export { mapProject };
export default ProjectsPage;

import { useState, useEffect, useRef, useCallback, lazy, Suspense, Fragment } from "react";
import PickSelect from "./components/PickSelect";
import api, { getUser, getToken, getCompanies, clearAuth, saveAuth, API_BASE } from "./config/api";
import { initDiag, recordScreen } from "./utils/diag";
import apiCache from "./utils/apiCache";
import { pushBackStep, resetBackSteps } from "./utils/backNav";
import { loadApprovalAuthority, clearApprovalAuthority } from "./utils/approvalAuthority";
import UploadToast from "./components/UploadToast";
import { ToastProvider } from "./components/Toast";
import { ConfirmProvider } from "./components/ConfirmDialog";
import { PromptProvider } from "./components/PromptDialog";
import NotificationBell from "./components/NotificationBell";
import { startPush, stopPush, dropStalePush, listenPush } from "./utils/push";
import AppErrorBoundary from "./components/AppErrorBoundary";
import UpdateBanner from "./components/UpdateBanner";
import SahayakFab from "./components/SahayakFab";
import ExpenseNudge from "./modules/tabs/ExpenseNudge";
import SalaryNudge from "./modules/tabs/SalaryNudge";
import { t, loadFullPack } from "./i18n";
import { visiblePoll } from "./utils/poll";
import { DESKS, deskOpen, hqOf, LEAD_STAGES } from "./modules/saas/desks";

// ── LAZY + PRELOAD: shared promise so prefetch & React.lazy use same cache ──
// When preload() resolves, React.lazy gets already-resolved promise = NO spinner
const _cache = {};
function lazyWithPreload(key, fn, needsPack = true) {
  // PERF-04: module ka JS chalne se PEHLE poora i18n pack aa chuka ho (entry me
  // sirf core hai) — module-level t() bhi poori pack dekhe. Pack aa chuka ho to
  // ye turant resolve hota hai, koi extra intezaar nahi.
  const load = () => { if (!_cache[key]) _cache[key] = needsPack ? loadFullPack().then(() => fn()) : fn(); return _cache[key]; };
  const Comp = lazy(load);
  Comp.preload = load;
  Comp.cacheKey = key;   // safePreload fail par yahi slot khaali karta hai
  return Comp;
}

// EChart pehle static import tha → poora echarts (~450KB) main bundle me
// ghus kar first paint slow karta tha. Ab lazy: dashboard render hote hi
// chunk fetch hota hai; tab tak same-height khali box (no layout jump).
const EChartInner = lazyWithPreload("echart", () => import("./components/EChart"), false);   // chart me koi text nahi — pack ka intezaar nahi
const EChart = (props) => (
  <Suspense fallback={<div style={{ height: props.height || 160 }} />}>
    <EChartInner {...props} />
  </Suspense>
);

const FinanceModule      = lazyWithPreload("finance",      () => import("./modules/FinanceModule"));
const ProcurementModule  = lazyWithPreload("procurement",  () => import("./modules/ProcurementModule"));
const DesignModule       = lazyWithPreload("design",       () => import("./modules/DesignModule"));
const ClientPreview3D    = lazyWithPreload("preview3d",    () => import("./pages/ClientPreview3D"));
const PublicDrawingPage  = lazyWithPreload("publicdrawing",() => import("./components/PublicDrawingPage"));
const PayrollModule      = lazyWithPreload("payroll",      () => import("./modules/PayrollModule"));
const SettingsModule     = lazyWithPreload("settings",     () => import("./modules/SettingsModule"));
const CRMModule          = lazyWithPreload("crm",          () => import("./modules/CRMModule"));
const TeamScheduleModule = lazyWithPreload("team",         () => import("./modules/TeamScheduleModule"));
const MOMModule          = lazyWithPreload("mom",          () => import("./modules/MOMModule"));
const MasterLibraryModule= lazyWithPreload("library",     () => import("./modules/MasterLibraryModule"));
const WarehouseModule    = lazyWithPreload("warehouse",    () => import("./modules/WarehouseModule"));
const FuelModule         = lazyWithPreload("fuel",         () => import("./modules/FuelModule"));
const MachineryModule    = lazyWithPreload("machinery",    () => import("./modules/MachineryModule"));
const AssetsModule       = lazyWithPreload("assets",       () => import("./modules/AssetsModule"));
const FlagCenterModule   = lazyWithPreload("flags",        () => import("./modules/FlagCenterModule"));
const RMCModule          = lazyWithPreload("rmc",          () => import("./modules/RMCModule"));
const MapLibraryModule   = lazyWithPreload("mapping",      () => import("./modules/MapLibraryModule"));
const TownshipCRMModule  = lazyWithPreload("township",     () => import("./modules/TownshipCRMModule"));
const ReportsModule      = lazyWithPreload("reports",      () => import("./modules/ReportsModule"));
const ProfitDashboardModule = lazyWithPreload("profit",    () => import("./modules/ProfitDashboardModule"));
const TendersModule      = lazyWithPreload("tenders",      () => import("./modules/TendersModule"));
const ProjectDetailPage  = lazyWithPreload("projectDetail",() => import("./modules/ProjectDetailPage"));
const ProjectsPage       = lazyWithPreload("projects",     () => import("./modules/ProjectsModule"));
const SaaSModule         = lazyWithPreload("saas",         () => import("./modules/SaaSModule"));
const SaaSLeadsModule    = lazyWithPreload("saas-leads",   () => import("./modules/SaaSLeadsModule"));
const SahayakModule      = lazyWithPreload("sahayak",      () => import("./modules/SahayakModule"));

// ── PREFETCH: Dashboard load hone ke baad background me sab load karo ──
// safePreload — wraps preload() so a chunk-load failure on flaky network
// doesn't (a) leave an unhandled promise rejection (which Sentry would
// log as an alert) or (b) cache a poisoned rejected promise that makes
// the real <Suspense> wait forever. On error we log + delete the cache
// slot so the next real navigation retries cleanly.
function safePreload(label, comp) {
  try {
    const p = comp?.preload?.();
    if (p && typeof p.catch === "function") {
      p.catch((err) => {
        console.warn(`[preload] ${label} failed (will retry on demand):`, err?.message);
        // Best-effort cache eviction — slot ka naam lazyWithPreload ki key hai
        // (label alag hota hai, isliye pehle ye kabhi khaali hi nahi hota tha).
        try { const k = comp.cacheKey || label; if (_cache[k]) delete _cache[k]; } catch (_) {}
      });
    }
    return p;
  } catch (err) {
    console.warn(`[preload] ${label} threw:`, err?.message);
  }
}

// Pehle: login ke 800 ms / 2 s baad SAARE 20 module ek saath import() hote the —
// har user ke liye, role aur enabled-modules dekhe bina (SaaS panel bhi tenant
// user ko) — 1-2 s tak tab atka rehta tha aur ~1.4 MB (gzip) data jaata tha.
// Ab (PERF-05): sirf wahi module jo Sidebar me is user ko dikhte hain
// (navAllowed), browser ke khaali waqt (requestIdleCallback) me ek-ek karke,
// aur Data Saver / 2G par bilkul nahi (3G par sirf Projects). Jo module abhi
// tak nahi aaya, wo click par pehle jaisa hi on-demand khulta hai.
const PREFETCH_LIST = [
  // [nav id, component, label] — jaldi kaam aane wale pehle
  ["projects",    ProjectsPage,      "ProjectsPage"],
  ["projects",    ProjectDetailPage, "ProjectDetailPage"],
  ["finance",     FinanceModule,     "FinanceModule"],
  ["procurement", ProcurementModule, "ProcurementModule"],
  ["design",      DesignModule,      "DesignModule"],
  ["crm",         CRMModule,         "CRMModule"],
  ["settings",    SettingsModule,    "SettingsModule"],
  ["payroll",     PayrollModule,     "PayrollModule"],
  ["team",        TeamScheduleModule,"TeamScheduleModule"],
  ["mom",         MOMModule,         "MOMModule"],
  ["library",     MasterLibraryModule,"MasterLibraryModule"],
  ["warehouse",   WarehouseModule,   "WarehouseModule"],
  ["fuel",        FuelModule,        "FuelModule"],
  ["machinery",   MachineryModule,   "MachineryModule"],
  ["assets",      AssetsModule,      "AssetsModule"],
  ["flags",       FlagCenterModule,  "FlagCenterModule"],
  ["rmc",         RMCModule,         "RMCModule"],
  ["mapping",     MapLibraryModule,  "MapLibraryModule"],
  ["township",    TownshipCRMModule, "TownshipCRMModule"],
  ["reports",     ReportsModule,     "ReportsModule"],
  ["profit",      ProfitDashboardModule, "ProfitDashboardModule"],
  ["saas",        SaaSModule,        "SaaSModule"],
  ["saas-leads",  SaaSLeadsModule,   "SaaSLeadsModule"],
];

// Kaun se module prefetch honge — pure function (test: tests/WP31).
function prefetchPlan(user, enabledModules, conn){
  const c = conn || {};
  if(c.saveData || /(^|-)2g$/.test(c.effectiveType||"")) return [];
  const list = PREFETCH_LIST.filter(([id])=>navAllowed(id,user,enabledModules));
  return c.effectiveType==="3g" ? list.filter(([id])=>id==="projects") : list;
}

// Cleanup function lautata hai (login/company badalne par pichhla queue band).
function prefetchModules(user, enabledModules){
  const queue = prefetchPlan(user, enabledModules, typeof navigator!=="undefined" ? navigator.connection : null);
  let dead = false, timer = null;
  const idle = (fn)=> (typeof window!=="undefined" && typeof window.requestIdleCallback==="function")
    ? window.requestIdleCallback(fn, {timeout:5000})
    : setTimeout(fn, 300);
  const next = ()=>{
    if(dead || !queue.length) return;
    const [, comp, label] = queue.shift();
    // Ek module ka chunk aa kar chal chuke, tab agla — download aur execute jama nahi hote.
    Promise.resolve(safePreload(label, comp)).catch(()=>{}).then(()=>{ if(!dead) idle(next); });
  };
  timer = setTimeout(()=>idle(next), 800);
  return ()=>{ dead = true; clearTimeout(timer); };
}

// ── ICONS ─────────────────────────────────────────────────────────────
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
const IcFuel  =(p)=><Ic {...p} d="M12 2.7s6 6.3 6 10.3a6 6 0 01-12 0c0-4 6-10.3 6-10.3z"/>;
const IcMach  =(p)=><Ic {...p} d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8zM5.5 19a2 2 0 100-4 2 2 0 000 4zM18.5 19a2 2 0 100-4 2 2 0 000 4z"/>;
const IcFlag  =(p)=><Ic {...p} d="M4 22V4M4 4h13l-2 4 2 4H4"/>;
const IcAsset =(p)=><Ic {...p} d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16zM3.27 6.96L12 12.01l8.73-5.05M12 22.08V12"/>;
const IcMap   =(p)=><Ic {...p} d="M9 20l-5.4-2.7A1 1 0 013 16.4V5.6a1 1 0 011.4-.9L9 7m0 13l6-3m-6 3V7m6 10l4.6 2.3a1 1 0 001.4-.9V7.6a1 1 0 00-.6-.9L15 4m0 13V4m0 0L9 7"/>;
const IcTown  =(p)=><Ic {...p} d="M3 21h18M5 21V7l6-4v18M19 21V11l-6-4M9 9v.01M9 13v.01M9 17v.01"/>;
const IcRMC   =(p)=><Ic {...p} d="M3 21h18M4 21V10l5 3V10l5 3V7l6 4v10M8 21v-4h3v4"/>;
const IcGavel =(p)=><Ic {...p} d="M3 21h9M6 15l6-6M4 11l6 6M14.5 3.5l6 6M17.5 6.5L11 13"/>;
const IcProc  =(p)=><Ic {...p} d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0"/>;
const IcMenu  =(p)=><Ic {...p} d="M4 6h16M4 12h16M4 18h16"/>;
const IcBell  =(p)=><Ic {...p} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>;
const IcTeam  =(p)=><Ic {...p} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>;
const IcCRM   =(p)=><Ic {...p} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM23 21v-2a3 3 0 00-3-3M16 3.13a4 4 0 010 7.75"/>;
const IcMOM   =(p)=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>;
const IcPay   =(p)=><Ic {...p} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>;
const IcLib   =(p)=><Ic {...p} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>;
const IcDown  =(p)=><Ic {...p} d="M6 9l6 6 6-6"/>;
const IcUp    =(p)=><Ic {...p} d="M18 15l-6-6-6 6"/>;
const IcAlert =(p)=><Ic {...p} d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/>;
const IcChk   =(p)=><Ic {...p} d="M20 6L9 17l-5-5"/>;
const IcX     =(p)=><Ic {...p} d="M18 6L6 18M6 6l12 12"/>;
const IcLoc   =(p)=><Ic {...p} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0"/>;
const IcTrend =(p)=><Ic {...p} d="M23 6l-9.5 9.5-5-5L1 18M17 6h6v6"/>;
const IcTrendD=(p)=><Ic {...p} d="M23 18l-9.5-9.5-5 5L1 6M17 18h6v-6"/>;
const IcCash  =(p)=><Ic {...p} d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>;
const IcPO    =(p)=><Ic {...p} d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8"/>;
const IcTruck =(p)=><Ic {...p} d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8zM5.5 21a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM18.5 21a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"/>;
const IcCalc  =(p)=><Ic {...p} d="M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zM16 8h-2m-4 0H8m8 4h-2m-4 0H8m8 4h-2m-4 0H8"/>;
const IcEye   =(p)=><Ic {...p} d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 100 6 3 3 0 000-6z"/>;
const IcEyeX  =(p)=><Ic {...p} d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24M1 1l22 22"/>;
const IcSearch=(p)=><Ic {...p} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/>;
const IcActivity=(p)=><Ic {...p} d="M22 12h-4l-3 9L9 3l-3 9H2"/>;
const IcSite  =(p)=><Ic {...p} d="M3 21V8l9-5 9 5v13M9 21v-6h6v6M12 3v18"/>;
const IcMargin=(p)=><Ic {...p} d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>;
const IcApprv =(p)=><Ic {...p} d="M22 11.08V12a10 10 0 11-5.93-9.14M22 4L12 14.01l-3-3"/>;
const IcCal   =(p)=><Ic {...p} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>;
const IcFilter=(p)=><Ic {...p} d="M22 3H2l8 9.46V19l4 2v-8.54L22 3"/>;
const IcGrid  =(p)=><Ic {...p} d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/>;
const IcStar  =(p)=><Ic {...p} d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
const IcLock  =(p)=><Ic {...p} d="M19 11H5a2 2 0 00-2 2v7a2 2 0 002 2h14a2 2 0 002-2v-7a2 2 0 00-2-2zM7 11V7a5 5 0 0110 0v4"/>;
const IcHelp  =(p)=><Ic {...p} d="M12 22a10 10 0 100-20 10 10 0 000 20zM9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01"/>;

// ── LAZY LOADING FALLBACK ─────────────────────────────────────────────
// Minimal fallback — spinner only shows after 300ms delay (avoids flash for cached modules)
function ModuleLoader(){
  const [show,setShow]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>setShow(true),300);return()=>clearTimeout(t);},[]);
  if(!show) return <div style={{height:"100%"}}/>;
  return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100%",minHeight:300,flexDirection:"column",gap:12}}>
      <div style={{width:36,height:36,border:"3px solid #E5E7EB",borderTopColor:"#2563EB",borderRadius:"50%",animation:"spin 0.7s linear infinite"}}/>
      <div style={{fontSize:13,color:"#9CA3AF",fontWeight:500}}>{t("app.loading_module")}</div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

// ── THEME ─────────────────────────────────────────────────────────────
const C={p:"#1565C0",p2:"#1976D2",a:"#FF6F00",sb:"#0D1B2A",sbH:"#1E2E42",w:"#FFFFFF",bg:"#F1F4F8",t:"#1A2332",tm:"#4A5568",tl:"#8896A6",b:"#E2E8F0"};
const T={bg:"#F4F6F9",surface:"#FFFFFF",surfaceB:"#F8F9FB",t1:"#111827",t2:"#374151",t3:"#6B7280",t4:"#9CA3AF",b1:"#E5E7EB",b2:"#D1D5DB",blu:"#2563EB",bluL:"#EFF6FF",bluM:"#BFDBFE",grn:"#059669",grnL:"#ECFDF5",grnM:"#A7F3D0",amb:"#D97706",ambL:"#FFFBEB",ambM:"#FDE68A",red:"#DC2626",redL:"#FEF2F2",redM:"#FECACA",slt:"#64748B",sltL:"#F1F5F9",pur:"#7C3AED",purL:"#F5F3FF",purM:"#DDD6FE"};
const fmt=(n)=>n>=10000000?`${(n/10000000).toFixed(1)}Cr`:n>=100000?`${(n/100000).toFixed(1)}L`:`${(n/1000).toFixed(0)}K`;
const fmtN=(n)=>Math.abs(n).toLocaleString("en-IN");

// ── MODULE ACCESS MAP ─────────────────────────────────────────────────
// GET /settings/modules returns company_modules rows straight from MySQL, so
// is_enabled arrives as the NUMBER 0/1 — not a boolean. Every gate below asks
// `=== false`, and `0 === false` is false in JS, so a module switched OFF in
// SaaS Admin stayed fully visible and openable. Normalise to real booleans
// here, at the single point where the map is built.
// A key that is absent still means ENABLED (same rule the backend documents).
const toModuleMap=(rows)=>{
  const map={};
  (rows||[]).forEach(m=>{ if(m&&m.key!=null) map[m.key]=!!Number(m.is_enabled); });
  return map;
};

// ── NAV GROUPS ────────────────────────────────────────────────────────
const NAV_GROUPS=[
  {section:null,items:[
    {id:"dashboard", get label() { return t("common.dashboard"); },    Icon:IcHome, sc:"H"},
    {id:"projects",  get label() { return t("common.projects"); },     Icon:IcProj, sc:"J"},
    {id:"crm",       label:"CRM",          Icon:IcCRM,  sc:"C"},
    {id:"mom",       label:"MOM",          Icon:IcMOM,  sc:"M"},
    {id:"team",      get label() { return t("app.my_team"); },      Icon:IcTeam, sc:"T"},
    {id:"sahayak",   get label() { return t("app.sahayak_ai"); },   Icon:IcHelp},
    {id:"flags",     get label() { return t("app.flags"); },        Icon:IcFlag},
  ]},
  {section:"FINANCE & OPS",items:[
    {id:"design",      get label() { return t("common.design"); },      Icon:IcDes,  sc:"D"},
    {id:"finance",     get label() { return t("common.finance"); },     Icon:IcFin,  sc:"F"},
    {id:"procurement", get label() { return t("common.procurement"); }, Icon:IcProc, sc:"P"},
    {id:"warehouse",   get label() { return t("common.warehouse"); },   Icon:IcWH,   sc:"W"},
    {id:"fuel",        get label() { return t("app.fuel"); },        Icon:IcFuel},
    {id:"machinery",   get label() { return t("app.machinery"); },   Icon:IcMach},
    {id:"assets",      get label() { return t("app.assets"); },      Icon:IcAsset},
    {id:"rmc",         get label() { return t("app.rmc"); },         Icon:IcRMC},
    {id:"mapping",     get label() { return t("app.site_mapping"); }, Icon:IcMap},
    {id:"township",    get label() { return t("app.township_crm"); },Icon:IcTown, sc:"G"},
    {id:"payroll",     get label() { return t("app.team_hr"); },   Icon:IcPay,  sc:"Y"},
    {id:"tenders",     get label() { return t("app.tenders"); },     Icon:IcGavel},
  ]},
  {section:"REPORTS",items:[
    {id:"reports",  get label() { return t("common.reports"); },    Icon:IcRep, sc:"B"},
    {id:"profit",   get label() { return t("app.profit_dashboard"); }, Icon:IcRep},
    {id:"library",  get label() { return t("common.library"); },    Icon:IcLib, sc:"L"},
    {id:"settings", get label() { return t("common.settings"); },   Icon:IcSet, sc:"S"},
    {id:"saas",     get label() { return t("app.saas_admin"); }, Icon:IcStar,badge:"SA",bc:"#7C3AED"},
    {id:"saas-leads", get label() { return t("app.saas_leads"); }, Icon:IcFilter, badge:"NEW", bc:"#0891B2"},
  ]},
];

// Modules that are always ON — cannot be toggled off
const ALWAYS_ON = ["dashboard","projects","finance","procurement","reports","library","settings"];

// ── NAV VISIBILITY (Sidebar + prefetch ek hi niyam) ─────────────────────
// Pehle ye Sidebar ke andar tha; ab prefetchModules() bhi yahi poochta hai,
// taaki jo module user ko sidebar me dikhta hi nahi uska JS background me
// download na ho (PERF-05).
const MODULE_MAP_NAV={
  dashboard:"Dashboard",projects:"Projects",design:"Design",
  finance:"Finance",procurement:"Procurement",warehouse:"Store",
  reports:"Reports",library:"Library",settings:"Settings",
  // Profit Dashboard = paisa ka vishleshan — server bhi "Financial Reports" VIEW maangta hai.
  profit:"Financial Reports",
  crm:"CRM",mom:"MOM",payroll:"Team & HR",team:"Team & HR",
  township:"Township CRM",tenders:"Tenders",
  // Iske bina machinery kisi bhi non-admin ko dikh hi nahi sakti (isVisible
  // ALWAYS_ON par gir jaata hai) — jabki kaagaz-expiry ki bell accountant ko
  // jaati hai aur uska link /machinery hai. Yahan hone se ye grantable ho jata hai.
  fuel:"Fuel",machinery:"Machinery",assets:"Assets",mapping:"Mapping",rmc:"RMC",
  flags:"Flags"
};
function navAllowed(id,user,enabledModules){
  // Sanchalan HQ panel: super_admin + HQ team (user.hq = backend saasAccess ka saar).
  if(id==="saas") return user?.role==="super_admin"||!!user?.hq;
  if(id==="saas-leads") return user?.role==="super_admin"||!!user?.hq?.owner||(user?.hq?.perms||[]).includes("leads.view");
  // Company-level module toggle FIRST. This is a SaaS entitlement — what the
  // company has actually bought — not a role permission, so a company admin
  // must not bypass it. It used to sit below the admin short-circuit, which
  // meant a module switched OFF in SaaS Admin still showed (and opened) for
  // every admin of that tenant.
  if(enabledModules && enabledModules[id]===false) return false;
  // Sanchalan Sahayak role-wise band (25 Oct 2026) — Settings → Roles & Access
  // → Mobile. Server admin ke liye hamesha true bhejta hai; band role ki chat
  // server bhi rokta hai (support-bot 403).
  if(id==="sahayak" && user?.sahayak_enabled===false) return false;
  // Admins see every module the company DOES have.
  if(["admin","super_admin"].includes(user?.role)) return true;
  // Flags (Flag Center): row hi na ho to BAND — baaki modules ki tarah "row nahi = khula" nahi
  // (server bhi strict: routes/flags.js). Tick de to hi dikhe.
  if(id==="flags") return !!(user?.module_permissions?.Flags?.view);
  // Role-based permission check from DB (Settings → Roles & Access)
  const perms = user?.module_permissions;
  const modName = MODULE_MAP_NAV[id];
  if(perms && modName){
    // Only gate modules actually configured in the matrix. A module with NO
    // row (not added to Settings yet) stays VISIBLE by default — unconfigured
    // is NOT blocked. An explicit row with view=0 still hides it.
    if(perms[modName] !== undefined) return !!(perms[modName].view);
    return true;
  }
  // Unmapped nav item → visible by default. Perms not loaded → ALWAYS_ON.
  if(!modName) return true;
  return ALWAYS_ON.includes(id);
}

// Primary tabs pinned to the mobile bottom bar
const BOTTOM_TABS = [
  {id:"dashboard",   get label() { return t("app.home"); },     Icon:IcHome},
  {id:"projects",    get label() { return t("common.projects"); }, Icon:IcProj},
  {id:"finance",     get label() { return t("common.finance"); },  Icon:IcFin },
  {id:"procurement", get label() { return t("app.purchase"); }, Icon:IcProc},
];


// ── DASHBOARD DATA (loaded from API, empty defaults) ──────────────────
const PROJECTS_DATA=[];
const CASHFLOW_DATA=[];
const ACTIVITY_FEED=[];
const PENDING_ACTIONS=[];
const ALERTS=[];
const MATERIAL_STATUS={pending:0,ordered:0,received:0,total:0};
const STATUS_META={"Ongoing":{c:T.grn,bg:T.grnL,brd:T.grnM},"Completed":{c:T.blu,bg:T.bluL,brd:T.bluM},"Hold":{c:T.amb,bg:T.ambL,brd:T.ambM},"Not Started":{c:T.slt,bg:T.sltL,brd:T.b2}};

// ── SHARED MINI COMPONENTS ────────────────────────────────────────────
const Pill=({label,c,bg,brd})=>(
  <span style={{display:"inline-block",background:bg,color:c,fontSize:10,fontWeight:600,padding:"2px 8px",borderRadius:20,border:`1px solid ${brd||c+"33"}`,whiteSpace:"nowrap"}}>{label}</span>
);
function KpiTile({label,value,sub,color,Icon,trend,trendVal,onClick}){
  return(
    <div onClick={onClick} style={{padding:"16px 18px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:12,cursor:onClick?"pointer":"default",transition:"all .15s",minWidth:0,display:"flex",flexDirection:"column",gap:10}}
      onMouseEnter={e=>{if(onClick){e.currentTarget.style.borderColor=T.b2; e.currentTarget.style.boxShadow="0 4px 12px rgba(0,0,0,0.06)";}}}
      onMouseLeave={e=>{if(onClick){e.currentTarget.style.borderColor=T.b1; e.currentTarget.style.boxShadow="none";}}}>
      <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:10}}>
        <div style={{flex:1,minWidth:0,fontSize:12.5,fontWeight:500,color:T.t2,lineHeight:1.3,marginTop:4}}>{label}</div>
        <div style={{width:40,height:40,borderRadius:9,background:color,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,boxShadow:`0 3px 8px ${color}33`}}>
          <Icon size={17} color="#fff"/>
        </div>
      </div>
      <div>
        <div style={{fontSize:24,fontWeight:700,color:T.t1,letterSpacing:"-0.5px",lineHeight:1.1,fontVariantNumeric:"tabular-nums"}}>{value}</div>
        <div style={{display:"flex",alignItems:"center",gap:8,marginTop:5,minHeight:14}}>
          {sub&&<span style={{fontSize:11.5,color:T.t4}}>{sub}</span>}
          {trend&&<span style={{display:"inline-flex",alignItems:"center",gap:3,fontSize:11,fontWeight:600,color:trend==="up"?T.grn:T.red,fontVariantNumeric:"tabular-nums"}}>
            {trend==="up"?<IcTrend size={10} color={T.grn}/>:<IcTrendD size={10} color={T.red}/>}{trendVal}
          </span>}
        </div>
      </div>
    </div>
  );
}
const Panel=({title,action,children,style})=>(
  <div style={{background:T.surface,borderRadius:10,border:`1px solid ${T.b1}`,overflow:"hidden",...style}}>
    <div style={{padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,background:T.surfaceB,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
      <span style={{fontSize:13,fontWeight:700,color:T.t1}}>{title}</span>{action}
    </div>
    {children}
  </div>
);
const Bar=({pct,color,h=5})=>(
  <div style={{height:h,background:T.b1,borderRadius:h,overflow:"hidden"}}>
    <div style={{height:"100%",width:`${Math.min(pct,100)}%`,background:color,borderRadius:h,transition:"width 0.5s"}}/>
  </div>
);

// ── CHARTS (unchanged from original) ──────────────────────────────────
function CashFlowChart({data,height=110}){
  if(!data||data.length<1) return (
    <div style={{padding:"24px 16px",textAlign:"center",display:"flex",flexDirection:"column",alignItems:"center",gap:7}}>
      <div style={{width:36,height:36,borderRadius:"50%",border:`1.5px dashed ${T.b2}`,display:"flex",alignItems:"center",justifyContent:"center"}}>
        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={T.t4} strokeWidth={1.8} strokeLinecap="round"><path d="M3 3v18h18M7 14l3-3 3 3 4-5"/></svg>
      </div>
      <div style={{fontSize:11.5,color:T.t3,fontWeight:600}}>{t("app.no_transactions_yet")}</div>
    </div>
  );
  const maxVal=Math.max(...data.flatMap(d=>[d.in,d.out]),1);
  const barW=28,gap=14,groupGap=28;
  const totalW=data.length*(barW*2+gap+groupGap);
  const pad={top:10,bottom:24,left:10,right:10};
  const chartH=height-pad.top-pad.bottom;
  const scaleY=(v)=>chartH-(v/maxVal)*chartH;
  let x=pad.left;
  return(
    <svg width="100%" viewBox={`0 0 ${totalW+pad.left+pad.right} ${height}`} style={{overflow:"visible"}}>
      {[0,0.5,1].map((pct,i)=>(<line key={i} x1={pad.left} y1={pad.top+chartH*pct} x2={totalW+pad.left} y2={pad.top+chartH*pct} stroke={T.b1} strokeWidth={0.8} strokeDasharray={i===2?"0":"3,3"}/>))}
      {data.map((d,i)=>{
        const xIn=x; const xOut=x+barW+gap;
        const inH=(d.in/maxVal)*chartH; const outH=(d.out/maxVal)*chartH;
        const net=d.in-d.out; const xLabel=x+barW+gap/2;
        x+=barW*2+gap+groupGap;
        return(<g key={i}><rect x={xIn} y={pad.top+scaleY(d.in)} width={barW} height={inH} rx={3} fill={T.grnM} opacity={0.9}/><rect x={xOut} y={pad.top+scaleY(d.out)} width={barW} height={outH} rx={3} fill={T.redM} opacity={0.9}/><text x={xLabel} y={height-5} textAnchor="middle" fontSize={9.5} fill={T.t4} fontFamily="'Segoe UI',sans-serif">{d.month}</text><circle cx={xLabel} cy={pad.top+scaleY(Math.max(d.in,d.out))-5} r={3} fill={net>=0?T.grn:T.red}/></g>);
      })}
    </svg>
  );
}
function ProjectMiniCard({p,onClick}){
  const sm=STATUS_META[p.status]||STATUS_META["Ongoing"];
  const margin=p.boq-p.expense; const marginPct=p.boq>0?((margin/p.boq)*100).toFixed(0):0;
  const progressColor=p.progress===100?T.grn:p.progress>60?T.blu:p.progress>30?T.amb:T.red;
  return(<div onClick={onClick} style={{background:T.surface,borderRadius:9,border:`1px solid ${T.b1}`,padding:"11px 13px",cursor:"pointer",transition:"box-shadow 0.15s",borderLeft:`3px solid ${sm.c}`}} onMouseEnter={e=>e.currentTarget.style.boxShadow="0 3px 12px rgba(0,0,0,0.1)"} onMouseLeave={e=>e.currentTarget.style.boxShadow="none"}><div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:7}}><div style={{flex:1,paddingRight:8}}><div style={{fontSize:12.5,fontWeight:600,color:T.t1,lineHeight:1.3,marginBottom:2}}>{p.name}</div><div style={{fontSize:10.5,color:T.t4}}>{p.client} · {p.city}</div></div><Pill label={p.status} c={sm.c} bg={sm.bg} brd={sm.brd}/></div><div style={{marginBottom:7}}><div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}><span style={{fontSize:10,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.4px"}}>{t("common.progress")}</span><span style={{fontSize:11,fontWeight:700,color:progressColor}}>{p.progress}%</span></div><Bar pct={p.progress} color={progressColor}/></div><div style={{display:"flex",gap:10}}><div style={{flex:1}}><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:1}}>BOQ</div><div style={{fontSize:12,fontWeight:600,color:T.t1}}>₹{fmt(p.boq)}</div></div><div style={{flex:1}}><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:1}}>{t("app.spent")}</div><div style={{fontSize:12,fontWeight:600,color:T.amb}}>₹{fmt(p.expense)}</div></div><div style={{flex:1}}><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:1}}>{t("common.margin")}</div><div style={{fontSize:12,fontWeight:700,color:margin>0?T.grn:T.red}}>{marginPct}%</div></div><div style={{textAlign:"right",flexShrink:0}}><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:1}}>PM</div><div style={{fontSize:11,fontWeight:500,color:T.t3}}>{p.pm.split(" ")[0]}</div></div></div></div>);
}


// ── MSG91 OTP widget (client-side OTP — uses MSG91's own DLT-registered sender,
// so NO DLT registration is needed on our side) ───────────────────────────────
const MSG91_WIDGET_ID="36667a653376393136333230";
const MSG91_TOKEN_AUTH="544869TnDCU60vsF0j6a3e1799P1";
let _otpWidgetReady=null;
function loadOtpWidget(){
  if(_otpWidgetReady)return _otpWidgetReady;
  _otpWidgetReady=new Promise((resolve)=>{
    let settled=false;
    const done=(v)=>{ if(settled)return; settled=true; if(!v)_otpWidgetReady=null; resolve(v); };
    setTimeout(()=>done(false),12000); // overall guard — don't hang forever
    const init=()=>{
      try{
        // Resolve ONLY when MSG91's success fires (window.sendOtp is set by then).
        // Poll as fallback in case success fires synchronously before our handler.
        window.initSendOTP({widgetId:MSG91_WIDGET_ID,tokenAuth:MSG91_TOKEN_AUTH,exposeMethods:true,
          success:()=>done(true), failure:()=>done(false)});
        const poll=setInterval(()=>{ if(window.sendOtp){clearInterval(poll);done(true);} },100);
        setTimeout(()=>clearInterval(poll),10000);
      }catch(_){done(false);}
    };
    if(window.initSendOTP)return init();
    const s=document.createElement("script");
    s.src="https://verify.msg91.com/otp-provider.js"; s.async=true;
    s.onload=init; s.onerror=()=>done(false);
    document.body.appendChild(s);
  });
  return _otpWidgetReady;
}
function widgetSendOtp(mobile){ return new Promise((resolve,reject)=>{ if(!window.sendOtp)return reject(new Error("OTP service not ready")); const t=setTimeout(()=>reject(new Error("OTP timed out — please use Password login")),15000); window.sendOtp("91"+mobile,(d)=>{clearTimeout(t);resolve(d);},(e)=>{clearTimeout(t);reject(e);}); }); }
function widgetVerifyOtp(otp){ return new Promise((resolve,reject)=>{ if(!window.verifyOtp)return reject(new Error("OTP service not ready")); const t=setTimeout(()=>reject(new Error("Verification timed out — please use Password login")),15000); window.verifyOtp(otp,(d)=>{clearTimeout(t);resolve(d);},(e)=>{clearTimeout(t);reject(e);}); }); }
function extractAccessToken(d){ if(!d)return ""; if(typeof d==="string")return d; return d.message||d["access-token"]||d.accessToken||d.token||""; }

// ── LOGIN ─────────────────────────────────────────────────────────────
function LoginScreen({onLogin}){
  // stage: 'mobile' | 'choose' | 'password' | 'otp'
  const [stage,setStage]=useState("mobile");
  const [mobile,setMobile]=useState("");
  const [pass,setPass]=useState("");
  const [otp,setOtp]=useState("");
  const [show,setShow]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [info,setInfo]=useState("");
  const [devOtp,setDevOtp]=useState("");
  const [otpMode,setOtpMode]=useState(null);   // 'widget' | 'dev'
  const [chgPending,setChgPending]=useState(null); // {user,companies} awaiting forced password change
  const [np1,setNp1]=useState(""); const [np2,setNp2]=useState("");
  const [pickerOptions,setPickerOptions]=useState([]); // multi-company picker
  const [pendingTok,setPendingTok]=useState("");
  const [pickerVia,setPickerVia]=useState("password"); // how the picker was reached: 'password' | 'otp'
  useEffect(()=>{loadOtpWidget();},[]);

  const resetMsgs=()=>{setError("");setInfo("");};
  const goBack=()=>{resetMsgs();setStage(stage==="password"||stage==="otp"?"choose":"mobile");};

  // Stage 1 → Stage 2: validate mobile
  const handleMobileNext=()=>{
    resetMsgs();
    if(!/^[6-9]\d{9}$/.test(mobile)){setError(t("app.enter_a_valid_10_digit_mobile"));return;}
    setStage("choose");
  };

  // Stage 2 → Stage 3: request OTP (if OTP path)
  const handleRequestOtp=async()=>{
    resetMsgs();setLoading(true);
    try{
      const res=await api.requestOtp(mobile);   // backend: account-exists check
      // Is pehli jaanch par net ki hichki OTP na roke (phone app jaisa, 5 Dec 2026):
      // MSG91 widget OTP bhejta hai, aur khaata /auth/login/otp par phir jaancha jaata hai.
      if(!res||(!res.success&&!res._network)){setError((res&&res.message)||"Could not send OTP");setLoading(false);return;}
      const mode=res.success?(res.otp_mode||(res.dev_otp?"dev":"widget")):"widget";
      setOtpMode(mode);
      if(mode==="widget"){
        await loadOtpWidget();
        await widgetSendOtp(mobile);   // MSG91 sends the real OTP
        setDevOtp("");
      }else{ setDevOtp(res.dev_otp||""); }
      setStage("otp");
      setInfo("OTP sent to your mobile");
    }catch(err){setError(t("app.otp_could_not_be_sent_please"));}
    setLoading(false);
  };

  // Stage 3a: password login
  const handlePasswordLogin=async()=>{
    resetMsgs();
    if(!pass){setError(t("app.enter_password"));return;}
    setLoading(true);
    try{
      const res=await api.loginPassword(mobile,pass);
      if(res.success&&res.multi_company){ setPickerOptions(res.options||[]); setPendingTok(res.pending); setPickerVia("password"); resetMsgs(); setStage("picker"); }
      else if(res.success){ completeLogin(res,"password"); }
      else{setError(res.message||"Login failed");}
    }catch(err){setError(t("app.server_not_reachable_please_try_again"));}
    setLoading(false);
  };

  // Stage 3b: OTP login
  // Cache the MSG91 access-token so a retry (backend hiccup) reuses the same
  // token instead of re-calling widgetVerifyOtp which fails with "already verified".
  const handleOtpLogin=async()=>{
    resetMsgs();
    if(!/^\d{4,6}$/.test(otp)){setError(t("app.enter_the_otp"));return;}
    setLoading(true);
    try{
      let res;
      if(otpMode==="widget"){
        if(!window.__otpTokenCache) window.__otpTokenCache={};
        let token = window.__otpTokenCache[mobile];
        if(!token){
          const d=await widgetVerifyOtp(otp);    // one-time MSG91 call
          token=extractAccessToken(d);
          if(!token){setError(t("app.invalid_otp"));setLoading(false);return;}
          window.__otpTokenCache[mobile]=token;   // cache for retry
        }
        res=await api.loginOtp(mobile,otp,token);
        if(res&&res.success) delete window.__otpTokenCache[mobile];
      }else{
        res=await api.loginOtp(mobile,otp);
      }
      if(res&&res.success&&res.multi_company){ setPickerOptions(res.options||[]); setPendingTok(res.pending); setPickerVia("otp"); resetMsgs(); setStage("picker"); }
      else if(res&&res.success){ completeLogin(res,"otp"); }
      else{setError((res&&res.message)||"Invalid OTP");}
    }catch(err){setError((err&&err.message)||"Invalid OTP");}
    setLoading(false);
  };

  // Forced first-login password change (after admin reset → must_change_password)
  const handleForceChange=async()=>{
    resetMsgs();
    if(np1.length<6){setError(t("app.new_password_kam_se_kam_6"));return;}
    if(np1!==np2){setError(t("app.dono_passwords_match_nahi_kar_rahe"));return;}
    setLoading(true);
    try{
      const res=await api.put("/auth/change-password",{current_password:pass,new_password:np1});
      if(res&&res.success){ const c=chgPending; setChgPending(null); onLogin(c.user,c.companies); }
      else{ setError((res&&res.message)||"Password change nahi hua"); }
    }catch(err){setError(t("app.server_not_reachable_please_try_again"));}
    setLoading(false);
  };

  // After a successful login (direct OR after company pick): force password
  // change ONLY for password logins. An OTP login already proved identity via
  // the one-time code, so forcing a password change there was a bug — OTP-only
  // users may never set a password. must_change_password stays set, so if they
  // later log in with the temp password they'll still be prompted then.
  const completeLogin=(res,via="password")=>{
    if(via!=="otp"&&res.user&&res.user.must_change_password){ resetMsgs(); setNp1("");setNp2(""); setChgPending({user:res.user,companies:res.companies}); setStage("change"); }
    else onLogin(res.user,res.companies);
  };
  const handleSelectCompany=async(opt)=>{
    resetMsgs();setLoading(true);
    try{
      const res=await api.loginSelect(pendingTok,opt.user_id,opt.company_id);
      if(res&&res.success&&res.token){ completeLogin(res,pickerVia); }
      else{ setError((res&&res.message)||"Company select nahi hua"); }
    }catch(err){setError(t("app.server_not_reachable_please_try_again"));}
    setLoading(false);
  };

  const inputStyle={width:"100%",padding:"11px 14px",borderRadius:9,border:`1.5px solid ${C.b}`,fontSize:13,color:C.t,background:T.sltL,outline:"none",boxSizing:"border-box",fontFamily:"inherit"};
  const labelStyle={fontSize:11,fontWeight:600,color:C.tm,letterSpacing:"0.6px",textTransform:"uppercase",display:"block",marginBottom:6};
  const primaryBtn=(disabled)=>({width:"100%",padding:"13px",borderRadius:9,background:disabled?C.tl:`linear-gradient(135deg,${C.p},${C.p2})`,color:"white",fontSize:14,fontWeight:700,border:"none",cursor:disabled?"not-allowed":"pointer"});
  const secondaryBtn={width:"100%",padding:"13px",borderRadius:9,background:"white",color:C.p,fontSize:14,fontWeight:700,border:`1.5px solid ${C.p}`,cursor:"pointer",marginTop:10};

  return(
    <div style={{minHeight:"100vh",background:`linear-gradient(135deg,${C.sb} 0%,#1B3A5C 50%,${C.p} 100%)`,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Segoe UI',system-ui,sans-serif"}}>
      <div style={{background:"rgba(255,255,255,0.97)",borderRadius:20,padding:"44px 40px",width:400,boxShadow:"0 32px 80px rgba(0,0,0,0.35)"}}>
        <div style={{textAlign:"center",marginBottom:32}}>
          <div style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:62,height:62,borderRadius:16,background:`linear-gradient(135deg,${C.p},${C.a})`,marginBottom:14}}><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><path d="M3 21V8l9-5 9 5v13M9 21v-6h6v6"/></svg></div>
          <div style={{fontSize:21,fontWeight:800,color:C.t}}>{t("app.sanchalan")}</div>
          <div style={{fontSize:12,color:C.tl,marginTop:3}}>{t("app.business_management_platform")}</div>
        </div>

        {error&&<div style={{background:T.redL,color:T.red,padding:"10px 14px",borderRadius:8,fontSize:12.5,marginBottom:16,border:`1px solid ${T.redM}`}}>{error}</div>}
        {info&&<div style={{background:"#E8F5E9",color:"#2E7D32",padding:"10px 14px",borderRadius:8,fontSize:12.5,marginBottom:16,border:"1px solid #A5D6A7"}}>{info}</div>}
        {devOtp&&stage==="otp"&&<div style={{background:"#FFF8E1",color:"#795548",padding:"10px 14px",borderRadius:8,fontSize:12,marginBottom:16,border:"1px dashed #FFB300"}}>{t("app.dev_otp")} <b>{devOtp}</b></div>}

        {stage==="mobile"&&(
          <>
            <div style={{marginBottom:26}}>
              <label style={labelStyle}>{t("app.mobile_number")}</label>
              <input type="tel" inputMode="numeric" maxLength={10} placeholder={t("app.10_digit_mobile")} value={mobile} onChange={e=>setMobile(e.target.value.replace(/\D/g,""))} style={inputStyle} onKeyDown={e=>e.key==="Enter"&&handleMobileNext()} autoFocus/>
            </div>
            <button onClick={handleMobileNext} style={primaryBtn(false)}>{t("app.next")}</button>
          </>
        )}

        {stage==="choose"&&(
          <>
            <div style={{fontSize:13,color:C.tm,textAlign:"center",marginBottom:20}}>+91 {mobile} <button onClick={()=>{setStage("mobile");resetMsgs();}} style={{background:"none",border:"none",color:C.p,fontSize:12,fontWeight:600,cursor:"pointer",marginLeft:6}}>{t("common.change")}</button></div>
            <button onClick={()=>{setStage("password");resetMsgs();}} style={primaryBtn(false)}>{t("app.login_with_password")}</button>
            <button onClick={handleRequestOtp} disabled={loading} style={secondaryBtn}>{loading?t("app.sending_otp"):t("app.login_with_otp")}</button>
          </>
        )}

        {stage==="password"&&(
          <>
            <div style={{fontSize:13,color:C.tm,textAlign:"center",marginBottom:20}}>+91 {mobile} <button onClick={goBack} style={{background:"none",border:"none",color:C.p,fontSize:12,fontWeight:600,cursor:"pointer",marginLeft:6}}>{t("common.change")}</button></div>
            <div style={{marginBottom:22}}>
              <label style={labelStyle}>{t("app.password")}</label>
              <div style={{position:"relative"}}>
                <input type={show?"text":"password"} value={pass} onChange={e=>setPass(e.target.value)} style={{...inputStyle,padding:"11px 40px 11px 14px"}} onKeyDown={e=>e.key==="Enter"&&handlePasswordLogin()} autoFocus/>
                <button onClick={()=>setShow(s=>!s)} style={{position:"absolute",right:11,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:C.tl,display:"flex"}}>{show?<IcEyeX size={17}/>:<IcEye size={17}/>}</button>
              </div>
            </div>
            <button onClick={handlePasswordLogin} disabled={loading} style={primaryBtn(loading)}>{loading?t("app.logging_in"):t("app.login")}</button>
          </>
        )}

        {stage==="change"&&(
          <>
            <div style={{fontSize:14,fontWeight:700,color:C.t,textAlign:"center",marginBottom:6}}>{t("app.set_a_new_password")}</div>
            <div style={{fontSize:11.5,color:C.tl,textAlign:"center",marginBottom:20}}>{t("app.aapka_password_abhi_default_hai_surakshit")}</div>
            <div style={{marginBottom:14}}>
              <label style={labelStyle}>{t("app.new_password")}</label>
              <input type={show?"text":"password"} value={np1} onChange={e=>setNp1(e.target.value)} placeholder={t("app.min_6_characters")} style={inputStyle} autoFocus/>
            </div>
            <div style={{marginBottom:20}}>
              <label style={labelStyle}>{t("app.confirm_password")}</label>
              <input type={show?"text":"password"} value={np2} onChange={e=>setNp2(e.target.value)} style={inputStyle} onKeyDown={e=>e.key==="Enter"&&handleForceChange()}/>
            </div>
            <button onClick={handleForceChange} disabled={loading} style={primaryBtn(loading)}>{loading?t("common.saving"):t("app.set_new_password_continue")}</button>
          </>
        )}

        {stage==="picker"&&(
          <>
            <div style={{fontSize:14,fontWeight:700,color:C.t,textAlign:"center",marginBottom:4}}>{t("app.select_company")}</div>
            <div style={{fontSize:11.5,color:C.tl,textAlign:"center",marginBottom:18}}>{t("app.aapka_mobile_in_companies_me_registered")}</div>
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {pickerOptions.map((o,i)=>(
                <button key={i} onClick={()=>handleSelectCompany(o)} disabled={loading}
                  style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"13px 16px",borderRadius:10,border:`1.5px solid ${C.b}`,background:T.sltL,cursor:"pointer",textAlign:"left",fontFamily:"inherit"}}>
                  <div>
                    <div style={{fontSize:14,fontWeight:700,color:C.t}}>{o.company_name||t("common.company")}</div>
                    <div style={{fontSize:11,color:C.tm,marginTop:2}}>{(o.role||"").replace(/_/g," ")}{o.domain_label?" · "+o.domain_label:""}</div>
                  </div>
                  <span style={{color:C.p,fontSize:20,fontWeight:700}}>›</span>
                </button>
              ))}
            </div>
            <button onClick={()=>{setStage("password");resetMsgs();}} style={{...secondaryBtn,marginTop:14}}>{t("common.back")}</button>
          </>
        )}

        {stage==="otp"&&(
          <>
            <div style={{fontSize:13,color:C.tm,textAlign:"center",marginBottom:20}}>+91 {mobile} <button onClick={goBack} style={{background:"none",border:"none",color:C.p,fontSize:12,fontWeight:600,cursor:"pointer",marginLeft:6}}>{t("common.change")}</button></div>
            <div style={{marginBottom:22}}>
              <label style={labelStyle}>{t("app.enter_otp_4_digit")}</label>
              <input type="tel" inputMode="numeric" maxLength={6} placeholder="••••••" value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,"").slice(0,6))} style={{...inputStyle,letterSpacing:"8px",textAlign:"center",fontSize:18,fontWeight:700}} onKeyDown={e=>e.key==="Enter"&&handleOtpLogin()} autoFocus/>
              {/* SMS MSG91 ke shared template se aata hai ("…signup… username: 123456… Team Dashanan") — pehchaan */}
              {!devOtp&&<div style={{fontSize:11.5,color:C.tm,marginTop:8,lineHeight:1.5}}>{t("app.otp_sms_pehchan")}</div>}
            </div>
            <button onClick={handleOtpLogin} disabled={loading} style={primaryBtn(loading)}>{loading?t("app.verifying"):t("app.verify_login")}</button>
            <div style={{textAlign:"center",marginTop:14}}>
              <button onClick={handleRequestOtp} disabled={loading} style={{background:"none",border:"none",color:C.p,fontSize:12,fontWeight:600,cursor:loading?"not-allowed":"pointer"}}>{t("app.resend_otp")}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── QUICK SEARCH (Ctrl+K) ─────────────────────────────────────────────
const SEARCH_ITEMS=[
  {id:"dashboard", get label() { return t("common.dashboard"); },     icon:"M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z", sc:"Alt+H", section:"Navigation"},
  {id:"projects",  get label() { return t("common.projects"); },      icon:"M3 7h18M3 12h18M3 17h18",                                 sc:"Alt+J", section:"Navigation"},
  {id:"finance",   get label() { return t("common.finance"); },       icon:"M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6",  sc:"Alt+F", section:"Finance & Ops"},
  {id:"procurement",get label() { return t("common.procurement"); },  icon:"M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18",  sc:"Alt+P", section:"Finance & Ops"},
  {id:"warehouse", get label() { return t("common.warehouse"); },     icon:"M3 21V8l9-5 9 5v13M9 21v-6h6v6",                          sc:"Alt+W", section:"Finance & Ops"},
  {id:"fuel",      get label() { return t("app.fuel"); },          icon:"M12 2.7s6 6.3 6 10.3a6 6 0 01-12 0c0-4 6-10.3 6-10.3z",   section:"Finance & Ops"},
  {id:"machinery", get label() { return t("app.machinery"); },     icon:"M1 3h15v13H1zM16 8h4l3 3v5h-7V8zM5.5 19a2 2 0 100-4 2 2 0 000 4zM18.5 19a2 2 0 100-4 2 2 0 000 4z", section:"Finance & Ops"},
  {id:"assets",    get label() { return t("app.assets"); },        icon:"M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16zM3.27 6.96L12 12.01l8.73-5.05M12 22.08V12", section:"Finance & Ops"},
  {id:"rmc",       get label() { return t("app.rmc"); },         icon:"M3 21h18M4 21V10l5 3V10l5 3V7l6 4v10M8 21v-4h3v4", section:"Finance & Ops"},
  {id:"mapping",   get label() { return t("app.site_mapping"); }, icon:"M9 20l-5.4-2.7A1 1 0 013 16.4V5.6a1 1 0 011.4-.9L9 7m0 13l6-3m-6 3V7m6 10l4.6 2.3a1 1 0 001.4-.9V7.6a1 1 0 00-.6-.9L15 4m0 13V4m0 0L9 7", section:"Finance & Ops"},
  {id:"township",  get label() { return t("app.township_crm"); },  icon:"M3 21h18M5 21V7l6-4v18M19 21V11l-6-4",                    sc:"Alt+G", section:"Finance & Ops"},
  {id:"payroll",   get label() { return t("app.team_hr"); },     icon:"M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2",    sc:"Alt+Y", section:"Finance & Ops"},
  {id:"crm",       label:"CRM",           icon:"M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2",                sc:"Alt+C", section:"Navigation"},
  {id:"design",    get label() { return t("common.design"); },        icon:"M12 19l7-7 3 3-7 7-3-3z",                                 sc:"Alt+D", section:"Navigation"},
  {id:"team",      get label() { return t("app.my_team"); }, icon:"M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2",                sc:"Alt+T", section:"Navigation"},
  {id:"mom",       label:"MOM",           icon:"M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7",    sc:"Alt+M", section:"Navigation"},
  {id:"reports",   get label() { return t("common.reports"); },       icon:"M9 17v-2m3 2v-4m3 4v-6M5 21h14a2 2 0 002-2V5",           sc:"Alt+B", section:"Reports"},
  {id:"profit",    get label() { return t("app.profit_dashboard"); }, icon:"M3 17l6-6 4 4 8-8M14 7h7v7",                              section:"Reports"},
  {id:"library",   get label() { return t("common.library"); },       icon:"M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5",            sc:"Alt+L", section:"Reports"},
  {id:"settings",  get label() { return t("common.settings"); },      icon:"M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0", sc:"Alt+S", section:"Reports"},
];

// Ctrl+K gaadi khoj (4 Oct 2026): 2+ akshar par fleet + trip gaadi bhi —
// gaadi number (space/dash ke bina) ya naam se (/machinery/lookup). Chunne par
// Machinery khulta hai: fleet machine → uski detail, trip gaadi → "Trip
// vehicles" tab khoj ke saath. Hand-off sessionStorage + event se — wahi do
// naam MachineryModule padhta hai (pehle se khula ho to event se). Gaadi
// sirf usko dikhti hai jo Machinery khol sakta hai (sidebar wala hi niyam,
// navAllowed) — warna Machinery khulti hi nahi aur hand-off atka rehta.
// Hand-off par samay (at) — module 15 s se purana hand-off nahi maanta.
const MACH_OPEN_KEY="sanchalan_machinery_open", MACH_OPEN_EVENT="sanchalan:machinery-open";
const TRUCK_ICON="M1 3h15v13H1zM16 8h4l3 3v5h-7V8zM5.5 19a2 2 0 100-4 2 2 0 000 4zM18.5 19a2 2 0 100-4 2 2 0 000 4z";

function QuickSearch({onNavigate, onClose, canMachinery}){
  const [q,setQ]=useState("");
  const [idx,setIdx]=useState(0);
  const [veh,setVeh]=useState([]);
  const inputRef=useRef(null);

  const filtered=q.trim()
    ?SEARCH_ITEMS.filter(i=>i.label.toLowerCase().includes(q.toLowerCase())||i.section.toLowerCase().includes(q.toLowerCase()))
    :SEARCH_ITEMS;

  useEffect(()=>{
    const s=q.trim();
    if(!canMachinery||s.length<2){setVeh([]);return;}
    let alive=true;
    const tm=setTimeout(()=>{
      api.get("/machinery/lookup?q="+encodeURIComponent(s))
        .then(r=>{if(alive)setVeh(r&&r.success&&Array.isArray(r.data)?r.data:[]);})
        .catch(()=>{if(alive)setVeh([]);});
    },250);
    return()=>{alive=false;clearTimeout(tm);};
  },[q,canMachinery]);

  const openVehicle=(v)=>{
    if(!canMachinery){try{sessionStorage.removeItem(MACH_OPEN_KEY);}catch(_){} return;}
    try{sessionStorage.setItem(MACH_OPEN_KEY,JSON.stringify({kind:v.kind,id:v.id,q:v.registration_no||v.name,at:Date.now()}));}catch(_){}
    onNavigate("machinery");
    setTimeout(()=>window.dispatchEvent(new Event(MACH_OPEN_EVENT)),0);
  };
  const total=filtered.length+veh.length;
  const pickAt=(i)=>{ if(i<filtered.length)onNavigate(filtered[i].id); else if(veh[i-filtered.length])openVehicle(veh[i-filtered.length]); };

  useEffect(()=>{
    inputRef.current?.focus();
    const handler=(e)=>{
      if(e.key==="ArrowDown"){e.preventDefault();setIdx(i=>Math.min(i+1,total-1));}
      if(e.key==="ArrowUp"){e.preventDefault();setIdx(i=>Math.max(i-1,0));}
      if(e.key==="Enter"&&idx<total){pickAt(idx);}
      if(e.key==="Escape"){onClose();}
    };
    window.addEventListener("keydown",handler);
    return()=>window.removeEventListener("keydown",handler);
  });

  useEffect(()=>setIdx(0),[q]);

  return(<>
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.55)",zIndex:1000,backdropFilter:"blur(4px)"}}/>
    <div style={{position:"fixed",top:"18%",left:"50%",transform:"translateX(-50%)",width:520,maxWidth:"92vw",background:"#1E293B",borderRadius:14,boxShadow:"0 24px 80px rgba(0,0,0,0.5)",zIndex:1001,overflow:"hidden",border:"1px solid rgba(255,255,255,0.1)"}}>
      {/* Search input */}
      <div style={{display:"flex",alignItems:"center",gap:10,padding:"14px 16px",borderBottom:"1px solid rgba(255,255,255,0.08)"}}>
        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={2} strokeLinecap="round"><path d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/></svg>
        <input ref={inputRef} value={q} onChange={e=>{setQ(e.target.value);}}
          placeholder={t("app.search_modules_navigate_enter_select")}
          style={{flex:1,background:"none",border:"none",outline:"none",color:"white",fontSize:14,fontFamily:"inherit",caretColor:"#3B82F6"}}/>
        <span style={{fontSize:10,color:"rgba(255,255,255,0.25)",background:"rgba(255,255,255,0.07)",padding:"2px 7px",borderRadius:5,fontWeight:600}}>ESC</span>
      </div>
      {/* Results */}
      <div style={{maxHeight:360,overflowY:"auto",padding:"6px 0"}}>
        {total===0&&<div style={{padding:"28px 0",textAlign:"center",color:"rgba(255,255,255,0.3)",fontSize:13}}>{t("app.no_results_for_q", { q })}</div>}
        {filtered.map((item,i)=>(
          <div key={item.id} onClick={()=>onNavigate(item.id)}
            style={{display:"flex",alignItems:"center",gap:12,padding:"10px 16px",cursor:"pointer",background:i===idx?"rgba(59,130,246,0.2)":"none",transition:"background 0.1s",borderLeft:i===idx?"3px solid #3B82F6":"3px solid transparent"}}
            onMouseEnter={()=>setIdx(i)}>
            <span style={{width:30,height:30,borderRadius:8,background:"rgba(255,255,255,0.07)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={i===idx?"#60A5FA":"rgba(255,255,255,0.45)"} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={item.icon}/></svg>
            </span>
            <div style={{flex:1}}>
              <div style={{fontSize:13,fontWeight:600,color:i===idx?"white":"rgba(255,255,255,0.75)"}}>{item.label}</div>
              <div style={{fontSize:10.5,color:"rgba(255,255,255,0.3)",marginTop:1}}>{item.section}</div>
            </div>
            <span style={{fontSize:9.5,color:"rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.06)",padding:"2px 7px",borderRadius:5}}>{item.sc}</span>
          </div>
        ))}
        {veh.length>0&&<div style={{padding:"8px 16px 4px",fontSize:10,fontWeight:700,letterSpacing:".5px",textTransform:"uppercase",color:"rgba(255,255,255,0.35)"}}>{t("app.qs_gaadi")}</div>}
        {veh.map((v,j)=>{
          const i=filtered.length+j;
          const sub=[v.kind==="trip"?(v.vendor_name||t("app.qs_trip_gaadi")):t("app.qs_fleet"),v.capacity].filter(Boolean).join(" · ");
          return(
            <div key={"v"+v.id} onClick={()=>openVehicle(v)}
              style={{display:"flex",alignItems:"center",gap:12,padding:"10px 16px",cursor:"pointer",background:i===idx?"rgba(59,130,246,0.2)":"none",transition:"background 0.1s",borderLeft:i===idx?"3px solid #3B82F6":"3px solid transparent"}}
              onMouseEnter={()=>setIdx(i)}>
              <span style={{width:30,height:30,borderRadius:8,background:"rgba(255,255,255,0.07)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={i===idx?"#60A5FA":"rgba(255,255,255,0.45)"} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={TRUCK_ICON}/></svg>
              </span>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,fontWeight:600,color:i===idx?"white":"rgba(255,255,255,0.75)"}}>{v.registration_no||v.name}{v.registration_no&&v.name&&v.name!==v.registration_no?<span style={{fontWeight:500,color:"rgba(255,255,255,0.4)"}}>{" · "+v.name}</span>:null}</div>
                <div style={{fontSize:10.5,color:"rgba(255,255,255,0.3)",marginTop:1}}>{sub}</div>
              </div>
              <span style={{fontSize:9.5,color:"rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.06)",padding:"2px 7px",borderRadius:5}}>{v.kind==="trip"?t("app.qs_trip_vehicles"):t("app.qs_detail")}</span>
            </div>
          );
        })}
      </div>
      {/* Footer */}
      <div style={{padding:"8px 16px",borderTop:"1px solid rgba(255,255,255,0.06)",display:"flex",gap:14,alignItems:"center"}}>
        {[["↑↓","Navigate"],["↵","Open"],["Esc","Close"]].map(([k,l])=>(
          <span key={k} style={{display:"flex",alignItems:"center",gap:5,fontSize:10.5,color:"rgba(255,255,255,0.3)"}}>
            <span style={{background:"rgba(255,255,255,0.08)",borderRadius:4,padding:"1px 6px",fontSize:10,fontWeight:600,color:"rgba(255,255,255,0.4)"}}>{k}</span>{l}
          </span>
        ))}
        <span style={{marginLeft:"auto",fontSize:10,color:"rgba(255,255,255,0.2)"}}>{t("app.ctrl_k_to_open_anytime")}</span>
      </div>
    </div>
  </>);
}

// ── SHORTCUT CHEATSHEET (? key) ──────────────────────────────────────
function ShortcutCheatsheet({onClose}){
  const GLOBAL=[
    ["Alt+H","Dashboard"],["Alt+J","Projects"],["Alt+F","Finance"],["Alt+P","Procurement"],
    ["Alt+W","Warehouse"],["Alt+Y","Payroll"],["Alt+C","CRM"],["Alt+D","Design"],
    ["Alt+T","My Team"],["Alt+M","MOM"],["Alt+B","Reports"],["Alt+L","Library"],["Alt+S","Settings"],
  ];
  const PROJ=[
    ["Ctrl+O","Overview"],["Ctrl+D","Design"],["Ctrl+E","Estimate"],["Ctrl+P","Party"],
    ["Ctrl+T","Transaction"],["Ctrl+K","To Do"],["Ctrl+J","Tasks"],["Ctrl+A","Attendance"],
    ["Ctrl+M","Material"],["Ctrl+B","Subcon"],["Ctrl+Q","Equipment"],["Ctrl+I","Files"],
    ["Ctrl+Y","Site/DPR"],["Ctrl+N","MOM"],
  ];
  const GENERAL=[
    ["Ctrl+K","Quick Search"],["?","This cheatsheet"],["Escape","Back / Close"],
  ];

  const KBD=({k})=>(
    <span style={{background:"rgba(255,255,255,0.12)",border:"1px solid rgba(255,255,255,0.2)",borderRadius:5,padding:"2px 8px",fontSize:10.5,fontWeight:700,color:"rgba(255,255,255,0.85)",fontFamily:"monospace",whiteSpace:"nowrap"}}>{k}</span>
  );
  const Section=({title,items,color})=>(
    <div>
      <div style={{fontSize:9,fontWeight:700,letterSpacing:"1px",textTransform:"uppercase",color,marginBottom:8}}>{title}</div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"4px 12px"}}>
        {items.map(([k,l])=>(
          <div key={k} style={{display:"flex",alignItems:"center",gap:8,padding:"4px 0"}}>
            <KBD k={k}/>
            <span style={{fontSize:12,color:"rgba(255,255,255,0.55)"}}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );

  return(<>
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.6)",zIndex:1000,backdropFilter:"blur(4px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:580,maxWidth:"94vw",background:"#0F172A",borderRadius:16,boxShadow:"0 30px 90px rgba(0,0,0,0.6)",zIndex:1001,overflow:"hidden",border:"1px solid rgba(255,255,255,0.1)"}}>
      {/* Header */}
      <div style={{padding:"16px 20px",borderBottom:"1px solid rgba(255,255,255,0.08)",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div>
          <div style={{fontSize:15,fontWeight:700,color:"white"}}>{t("app.keyboard_shortcuts")}</div>
          <div style={{fontSize:11,color:"rgba(255,255,255,0.35)",marginTop:2}}>{t("app.sanchalan_press_to_toggle")}</div>
        </div>
        <button onClick={onClose} style={{background:"rgba(255,255,255,0.08)",border:"1px solid rgba(255,255,255,0.12)",borderRadius:7,padding:"5px 10px",color:"rgba(255,255,255,0.5)",fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>ESC</button>
      </div>
      {/* Content */}
      <div style={{padding:"18px 20px",display:"flex",flexDirection:"column",gap:20,maxHeight:"70vh",overflowY:"auto"}}>
        <Section title={t("app.general")} items={GENERAL} color="#60A5FA"/>
        <div style={{height:1,background:"rgba(255,255,255,0.06)"}}/>
        <Section title={t("app.global_navigation_alt_key")} items={GLOBAL} color="#34D399"/>
        <div style={{height:1,background:"rgba(255,255,255,0.06)"}}/>
        <Section title={t("app.project_detail_tabs_ctrl_key")} items={PROJ} color="#F59E0B"/>
      </div>
      {/* Footer */}
      <div style={{padding:"10px 20px",borderTop:"1px solid rgba(255,255,255,0.06)",textAlign:"center"}}>
        <span style={{fontSize:10.5,color:"rgba(255,255,255,0.2)"}}>{t("app.shortcuts_are_disabled_when_typing_in")}</span>
      </div>
    </div>
  </>);
}

// ── SIDEBAR ───────────────────────────────────────────────────────────
// Sanchalan Admin (super admin) ka sidebar teen dropdown me: Modules (company
// ke module) / SaaS Admin (HQ ke desk) / SaaS Leads (pipeline stage). Pehle
// SaaS kholne par andar ek aur rail aata tha aur screen chhoti ho jaati thi.
const SAAS_NAV=["saas","saas-leads"];
const navGrpOf=(id)=>id==="saas"?"saas":id==="saas-leads"?"leads":"mods";
// Dropdown ka khulna/band — grid-rows 0fr→1fr se asli oonchai tak smooth.
// Band hisse ke button Tab se na pakde jaayen, isliye inert.
function NavCollapse({open,children}){
  return(
    <div style={{display:"grid",gridTemplateRows:open?"1fr":"0fr",opacity:open?1:0,transition:"grid-template-rows .3s cubic-bezier(.4,0,.2,1), opacity .22s ease"}}>
      <div inert={!open} style={{overflow:"hidden",minHeight:0}}>{children}</div>
    </div>
  );
}
function Sidebar({active,setActive,collapsed,setCollapsed,user,onLogout,enabledModules,isMobile,companies,onSwitchCompany,ticketCount,sahayakNotifCount=0,flagCount=0,saasDesk=null,onSaasDesk,leadStage=null,onLeadStage}){
  const [showSwitcher,setShowSwitcher]=useState(false);
  // Ek waqt me ek dropdown khula (accordion) — chalu page wala apne aap khulta hai.
  const [openGrp,setOpenGrp]=useState(()=>navGrpOf(active));
  useEffect(()=>{ setOpenGrp(navGrpOf(active)); },[active]);
  const [showCreateCo,setShowCreateCo]=useState(false);
  const [newCo,setNewCo]=useState({name:"",domain:"surya_ghar",city:""});
  const [creating,setCreating]=useState(false);
  const switcherRef=useRef(null);
  const profileMenuRef=useRef(null);

  // Close switcher on outside click
  useEffect(()=>{
    if(!showSwitcher) return;
    const handler=(e)=>{if(switcherRef.current&&!switcherRef.current.contains(e.target)) setShowSwitcher(false);};
    document.addEventListener("mousedown",handler);
    return()=>document.removeEventListener("mousedown",handler);
  },[showSwitcher]);

  // Close profile menu on outside click

  const domainIcons={"surya_ghar":"☀️","surya_ghar_plus":"☀️","solar_commercial":"⚡","construction_individual":"🏗️","housing_projects":"🏠","government_contractor":"🏛️"};
  const domainColors={"surya_ghar":"#E65100","surya_ghar_plus":"#FF8F00","solar_commercial":"#1565C0","construction_individual":"#2E7D32","housing_projects":"#6A1B9A","government_contractor":"#4B45C4"};
  const DOMAINS=[
    {id:"surya_ghar",label:t("app.surya_ghar_yojana")},
    {id:"surya_ghar_plus",label:t("app.surya_ghar_other_solar")},
    {id:"solar_commercial",label:t("app.commercial_solar")},
    {id:"construction_individual",label:t("app.individual_contractor")},
    {id:"housing_projects",label:t("app.housing_projects")},
    {id:"government_contractor",label:t("app.government_contractor")},
  ];
  const activeDomain = user?.company_domain || "construction_individual";
  const activeIcon = domainIcons[activeDomain] || "🏗️";
  const activeColor = domainColors[activeDomain] || C.p;
  // Sidebar brand: the logged-in company's uploaded logo, else a Company-Profile
  // style initials avatar (blue→amber gradient + company initials).
  const activeLogo = (companies||[]).find(c=>c.id===user?.company_id)?.logo_url;
  const initialsOf = (n) => (n||"CO").split(" ").filter(Boolean).map(w=>w[0]).join("").slice(0,2).toUpperCase();

  const handleCreate=async()=>{
    if(!newCo.name.trim()||creating) return;
    setCreating(true);
    try{
      const res=await api.post("/auth/create-company",newCo);
      if(res.success){
        setShowCreateCo(false);
        setNewCo({name:"",domain:"surya_ghar",city:""});
        // Switch to new company
        if(res.data?.company_id) onSwitchCompany(res.data.company_id);
      }
    }catch(e){}
    setCreating(false);
  };

  // Filter nav items — disabled modules hidden from sidebar (rule: navAllowed(), module level)
  const isVisible=(id)=>navAllowed(id,user,enabledModules);
  const mobileHidden = isMobile && collapsed;
  const handleNav=(id)=>{setActive(id); if(isMobile) setCollapsed(true);};
  const showLabel=isMobile||!collapsed;
  // ── nav ke tukde (Modules ki list, SaaS desk, lead stage — sab ek jaise button) ──
  const navBtn=({key,label,Icon,dot,isA,onClick,badge,bc,sc,inGroup})=>(
    <button key={key} onClick={onClick} title={sc?`${label}  (Alt+${sc})`:label}
      style={{width:"100%",display:"flex",alignItems:"center",gap:12,padding:(!isMobile&&collapsed)?"10px 0":isMobile?(inGroup?"11px 16px 11px 24px":"12px 16px"):(inGroup?"8px 14px 8px 22px":"9px 14px"),background:isA?"rgba(59,130,246,0.22)":"none",border:"none",cursor:"pointer",color:isA?"#fff":"rgba(255,255,255,0.65)",transition:"background .12s, color .12s",position:"relative",justifyContent:(!isMobile&&collapsed)?"center":"flex-start",borderLeft:isA&&showLabel?`3px solid #3B82F6`:"3px solid transparent",fontFamily:"inherit",textAlign:"left"}}
      onMouseEnter={e=>{if(!isA){e.currentTarget.style.background="rgba(255,255,255,0.05)";e.currentTarget.style.color="#fff";}}}
      onMouseLeave={e=>{if(!isA){e.currentTarget.style.background="none";e.currentTarget.style.color="rgba(255,255,255,0.65)";}}}
    >
      {Icon
        ? <Icon size={isMobile?19:(inGroup?16:17)} color="currentColor"/>
        : <span style={{width:isMobile?19:16,display:"flex",justifyContent:"center",flexShrink:0}}><span style={{width:8,height:8,borderRadius:4,background:dot}}/></span>}
      {showLabel&&<span style={{fontSize:isMobile?14:(inGroup?12.5:13),fontWeight:isA?600:450,flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",letterSpacing:".1px"}}>{label}</span>}
      {showLabel&&!isMobile&&sc&&!badge&&<span style={{fontSize:9,color:isA?"rgba(255,255,255,0.45)":"rgba(255,255,255,0.25)",fontWeight:500,fontVariantNumeric:"tabular-nums",flexShrink:0}}>{t("app.alt_sc", { sc })}</span>}
      {showLabel&&badge&&<span style={{background:bc,color:"white",fontSize:typeof badge==="number"?9.5:8.5,fontWeight:700,padding:"2px 7px",borderRadius:10,letterSpacing:typeof badge==="number"?0:".3px",fontVariantNumeric:"tabular-nums",flexShrink:0}}>{badge}</span>}
      {isA&&!showLabel&&<div style={{position:"absolute",right:0,top:"50%",transform:"translateY(-50%)",width:3,height:22,background:"#3B82F6",borderRadius:"2px 0 0 2px"}}/>}
    </button>
  );
  const modItem=(item0)=>{
    // Ticket badge, injected at render time because the nav array is
    // static while the count is live. Whose count depends on who is
    // looking: super_admin gets open cross-company BUGS on SaaS Admin,
    // a company admin gets their own open QUERIES on Sahayak — the
    // same ownership split the backend enforces.
    const badgeTarget = user?.role==="super_admin" ? "saas" : "sahayak";
    // Sahayak nav folds in the advisory Sahayak-stream count (nudges
    // + insight digests, now separated out of the main bell); SaaS
    // Admin keeps just the open-bug count.
    const badgeCount = item0.id==="sahayak" ? ticketCount + sahayakNotifCount : ticketCount;
    const item = (badgeCount>0 && item0.id===badgeTarget)
      ? {...item0, badge:badgeCount, bc:"#DC2626"}
      : (item0.id==="flags" && flagCount>0 ? {...item0, badge:flagCount, bc:"#DC2626"} : item0);
    return navBtn({key:item.id,label:item.label,Icon:item.Icon,sc:item.sc,badge:item.badge,bc:item.bc,
      isA:active===item.id,onClick:()=>handleNav(item.id),inGroup:saasMode});
  };
  const modGroups=(skip)=>NAV_GROUPS.map((grp,gi)=>{
    const visibleItems=grp.items.filter(item=>isVisible(item.id)&&!skip.includes(item.id));
    if(!visibleItems.length) return null;
    return(
      <div key={gi}>
        {grp.section&&showLabel&&(
          <div style={{color:"rgba(255,255,255,0.3)",fontSize:9,fontWeight:700,letterSpacing:"1.3px",textTransform:"uppercase",padding:saasMode?"12px 22px 5px":(gi>0?"16px 18px 6px":"6px 18px 6px")}}>{grp.section}</div>
        )}
        {visibleItems.map(modItem)}
      </div>
    );
  });
  // ── Sanchalan Admin: teen dropdown (icon-mode me purani seedhi list) ──
  const saasMode=showLabel&&isVisible("saas")&&typeof onSaasDesk==="function";
  const hqMe=hqOf(user);
  // "leads" desk = SaaS Leads module hi — wo apne dropdown me hai.
  const deskGroups=saasMode?DESKS.map(d=>({grp:d.grp,items:d.items.filter(it=>it.id!=="leads"&&deskOpen(hqMe,it))})).filter(d=>d.items.length):[];
  const effDesk=deskGroups.some(d=>d.items.some(it=>it.id===saasDesk))?saasDesk:(deskGroups[0]?.items[0]?.id||null);
  const pickDesk=(id)=>{onSaasDesk(id); if(isMobile) setCollapsed(true);};
  const pickStage=(st)=>{onLeadStage(st); if(isMobile) setCollapsed(true);};
  const subHead={color:"rgba(255,255,255,0.28)",fontSize:8.5,fontWeight:700,letterSpacing:"1.2px",textTransform:"uppercase",padding:"10px 22px 3px"};
  const grpHead=(g,label,Icon,badge)=>{
    const open=openGrp===g;
    const here=navGrpOf(active)===g;
    return(
      <button onClick={()=>setOpenGrp(o=>o===g?null:g)} aria-expanded={open}
        style={{width:"100%",display:"flex",alignItems:"center",gap:10,padding:isMobile?"12px 16px":"10px 14px",marginTop:g==="mods"?0:4,background:open?"rgba(255,255,255,0.04)":"none",border:"none",borderTop:g==="mods"?"none":"1px solid rgba(255,255,255,0.07)",borderLeft:"3px solid transparent",cursor:"pointer",color:here?"#fff":"rgba(255,255,255,0.8)",fontFamily:"inherit",textAlign:"left",transition:"background .15s"}}
        onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,0.07)";}}
        onMouseLeave={e=>{e.currentTarget.style.background=open?"rgba(255,255,255,0.04)":"none";}}>
        <Icon size={16} color={here?"#60A5FA":"currentColor"}/>
        <span style={{flex:1,fontSize:12.5,fontWeight:700,letterSpacing:".2px",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{label}</span>
        {badge>0&&!open&&<span style={{background:"#DC2626",color:"#fff",fontSize:9.5,fontWeight:700,padding:"2px 7px",borderRadius:10,fontVariantNumeric:"tabular-nums",flexShrink:0}}>{badge}</span>}
        <span style={{display:"flex",flexShrink:0,opacity:.55,transition:"transform .3s cubic-bezier(.4,0,.2,1)",transform:open?"rotate(0deg)":"rotate(-90deg)"}}><IcDown size={13} color="currentColor"/></span>
      </button>
    );
  };
  return(<>
    {isMobile&&!collapsed&&<div onClick={()=>setCollapsed(true)} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:199,transition:"opacity 0.2s"}}/>}
    <div style={{
      width:mobileHidden?0:(collapsed&&!isMobile)?60:220,
      minHeight:"100vh",background:"#1E293B",display:"flex",flexDirection:"column",
      transition:"all 0.25s cubic-bezier(.4,0,.2,1)",overflow:"hidden",flexShrink:0,
      boxShadow:"2px 0 16px rgba(0,0,0,0.18)",zIndex:200,
      ...(isMobile?{position:"fixed",left:mobileHidden?-240:0,top:0,bottom:0,width:mobileHidden?0:240}:{}),
    }}>
      {/* Company header with switcher — matches project sidebar style */}
      <div ref={switcherRef} style={{position:"relative"}}>
        <div onClick={()=>{if(showLabel) setShowSwitcher(!showSwitcher);}}
          style={{padding:(!isMobile&&collapsed)?"10px 0":"10px 12px",display:"flex",alignItems:"center",gap:10,borderBottom:"1px solid rgba(255,255,255,0.08)",minHeight:48,justifyContent:(!isMobile&&collapsed)?"center":"flex-start",cursor:showLabel?"pointer":"default",transition:"background .15s"}}
          onMouseEnter={e=>{if(showLabel) e.currentTarget.style.background="rgba(255,255,255,0.04)";}}
          onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}>
          <div style={{width:32,height:32,borderRadius:7,overflow:"hidden",background:"linear-gradient(135deg,#1565C0,#FF6F00)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,position:"relative"}}>
            <span style={{color:"#fff",fontWeight:800,fontSize:12.5,letterSpacing:"-.3px"}}>{initialsOf(user?.company_name)}</span>
            {activeLogo&&<img src={activeLogo} alt="" style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",background:"#fff"}} onError={e=>{e.currentTarget.style.display="none";}}/>}
          </div>
          {showLabel&&<div style={{flex:1,minWidth:0,display:"flex",flexDirection:"column",overflow:"hidden"}}>
            <span style={{color:"#fff",fontWeight:700,fontSize:13.5,letterSpacing:"-.1px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user?.company_name||t("common.company")}</span>
            <span style={{color:"rgba(255,255,255,0.4)",fontSize:9.5,fontWeight:600,letterSpacing:".5px",textTransform:"uppercase",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{(DOMAINS.find(d=>d.id===activeDomain)||{}).label||t("app.construction")}</span>
          </div>}
          {showLabel&&<svg width={12} height={12} viewBox="0 0 12 12" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={1.5}><path d={showSwitcher?"M2 8l4-4 4 4":"M2 4l4 4 4-4"}/></svg>}
        </div>

        {/* Company switcher dropdown */}
        {showSwitcher&&showLabel&&(
          <div style={{position:"absolute",top:"100%",left:8,right:8,background:"#1E293B",borderRadius:10,boxShadow:"0 12px 40px rgba(0,0,0,0.5)",zIndex:250,border:"1px solid rgba(255,255,255,0.1)",overflow:"hidden",animation:"fadeIn .15s ease"}}>
            <div style={{padding:"8px 10px 4px",fontSize:9,fontWeight:700,color:"rgba(255,255,255,0.3)",letterSpacing:"1px",textTransform:"uppercase"}}>{t("app.your_companies")}</div>
            {(companies||[]).map(co=>{
              const isActive=co.id===user?.company_id;
              const clr=domainColors[co.domain]||C.p;
              return(
                <div key={co.id} onClick={()=>{if(!isActive){onSwitchCompany(co.id);setShowSwitcher(false);}}}
                  style={{display:"flex",alignItems:"center",gap:9,padding:"9px 12px",cursor:isActive?"default":"pointer",background:isActive?"rgba(255,255,255,0.08)":"transparent",transition:"background .12s",borderLeft:isActive?`3px solid ${clr}`:"3px solid transparent"}}
                  onMouseEnter={e=>{if(!isActive) e.currentTarget.style.background="rgba(255,255,255,0.05)";}}
                  onMouseLeave={e=>{if(!isActive) e.currentTarget.style.background="transparent";}}>
                  <div style={{width:28,height:28,borderRadius:7,overflow:"hidden",background:"linear-gradient(135deg,#1565C0,#FF6F00)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,position:"relative"}}>
                    <span style={{color:"#fff",fontWeight:800,fontSize:11,letterSpacing:"-.3px"}}>{initialsOf(co.name)}</span>
                    {co.logo_url&&<img src={co.logo_url} alt="" style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",background:"#fff"}} onError={e=>{e.currentTarget.style.display="none";}}/>}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:12,fontWeight:isActive?700:500,color:"white",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{co.name}</div>
                    <div style={{fontSize:9,color:"rgba(255,255,255,0.35)"}}>{co.domain_label||co.domain} · {co.role}</div>
                  </div>
                  {isActive&&<div style={{width:7,height:7,borderRadius:"50%",background:"#22C55E",boxShadow:"0 0 0 2px rgba(34,197,94,0.3)",flexShrink:0}}/>}
                </div>
              );
            })}
            <div style={{borderTop:"1px solid rgba(255,255,255,0.08)",padding:"4px 6px"}}>
              {!showCreateCo?(
                <button onClick={()=>setShowCreateCo(true)}
                  style={{width:"100%",display:"flex",alignItems:"center",gap:8,padding:"8px 8px",background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",fontSize:12,fontWeight:500,borderRadius:6,transition:"all .12s"}}
                  onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,0.05)";e.currentTarget.style.color="white";}}
                  onMouseLeave={e=>{e.currentTarget.style.background="none";e.currentTarget.style.color="rgba(255,255,255,0.5)";}}>
                  <div style={{width:28,height:28,borderRadius:7,border:"1.5px dashed rgba(255,255,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14}}>+</div>
                 {t("app.create_new_company")}
                </button>
              ):(
                <div style={{padding:"8px 6px"}}>
                  <input value={newCo.name} onChange={e=>setNewCo(p=>({...p,name:e.target.value}))} placeholder={t("app.company_name")}
                    style={{width:"100%",padding:"7px 9px",borderRadius:6,border:"1px solid rgba(255,255,255,0.15)",background:"rgba(255,255,255,0.06)",color:"white",fontSize:12,outline:"none",boxSizing:"border-box",marginBottom:6,fontFamily:"inherit"}}/>
                  <PickSelect value={newCo.domain} onChange={e=>setNewCo(p=>({...p,domain:e.target.value}))}
                    style={{width:"100%",padding:"7px 9px",borderRadius:6,border:"1px solid rgba(255,255,255,0.15)",background:"rgba(255,255,255,0.06)",color:"white",fontSize:12,outline:"none",boxSizing:"border-box",marginBottom:6,fontFamily:"inherit"}}>
                    {DOMAINS.map(d=><option key={d.id} value={d.id}>{domainIcons[d.id]} {d.label}</option>)}
                  </PickSelect>
                  <input value={newCo.city} onChange={e=>setNewCo(p=>({...p,city:e.target.value}))} placeholder={t("app.city_optional")}
                    style={{width:"100%",padding:"7px 9px",borderRadius:6,border:"1px solid rgba(255,255,255,0.15)",background:"rgba(255,255,255,0.06)",color:"white",fontSize:12,outline:"none",boxSizing:"border-box",marginBottom:6,fontFamily:"inherit"}}/>
                  <div style={{display:"flex",gap:6}}>
                    <button onClick={()=>setShowCreateCo(false)} style={{flex:1,padding:"6px",borderRadius:6,background:"rgba(255,255,255,0.08)",border:"none",color:"rgba(255,255,255,0.5)",fontSize:11,cursor:"pointer"}}>{t("common.cancel")}</button>
                    <button onClick={handleCreate} disabled={creating} style={{flex:2,padding:"6px",borderRadius:6,background:"#3B82F6",border:"none",color:"white",fontSize:11,fontWeight:700,cursor:creating?"wait":"pointer"}}>{creating?t("app.creating"):t("common.create")}</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <nav style={{flex:1,padding:"8px 0 12px",overflowY:"auto"}}>
        {saasMode ? (<>
          {grpHead("mods",t("app.nav_modules"),IcGrid,0)}
          <NavCollapse open={openGrp==="mods"}>{modGroups(SAAS_NAV)}</NavCollapse>
          {deskGroups.length>0&&<>
            {grpHead("saas",t("app.saas_admin"),IcStar,ticketCount)}
            <NavCollapse open={openGrp==="saas"}>{deskGroups.map(d=>(
              <div key={d.grp||"top"}>
                {d.grp&&<div style={subHead}>{d.grp}</div>}
                {d.items.map(it=>navBtn({key:"d-"+it.id,label:it.label,Icon:it.Icon,inGroup:true,
                  isA:active==="saas"&&effDesk===it.id,onClick:()=>pickDesk(it.id),
                  badge:(it.badge==="tickets"&&ticketCount>0)?ticketCount:null,bc:"#DC2626"}))}
              </div>
            ))}<div style={{height:6}}/></NavCollapse>
          </>}
          {isVisible("saas-leads")&&<>
            {grpHead("leads",t("app.saas_leads"),IcFilter,0)}
            <NavCollapse open={openGrp==="leads"}>
              {[{id:null,label:t("app.nav_all_leads"),Icon:IcFilter},...LEAD_STAGES].map(st=>navBtn({key:"l-"+(st.id||"all"),label:st.label,Icon:st.Icon,dot:st.dot,inGroup:true,
                isA:active==="saas-leads"&&(leadStage||null)===st.id,onClick:()=>pickStage(st.id)}))}
              <div style={{height:6}}/>
            </NavCollapse>
          </>}
        </>) : modGroups([])}
      </nav>
    </div>
  </>);
}


// ── TOPBAR ────────────────────────────────────────────────────────────

// ── PROFILE MENU ────────────────────────────────────────────────────
// Pehle ye sidebar ke sabse neeche baithta tha aur poori chaudai gherta tha.
// Ab TopBar ke avatar se khulta hai — wahi jagah jahan log dhoondhte hain,
// aur sidebar me neeche ki jagah bach jaati hai.
function ProfileMenu({user,onNav,onLogout,close}){
  return(
          <div style={{position:"absolute",top:"100%",right:0,marginTop:8,width:260,zIndex:400,background:"#0F172A",borderRadius:9,boxShadow:"0 10px 34px rgba(0,0,0,0.32)",border:"1px solid rgba(255,255,255,0.08)",overflow:"hidden",animation:"fadeIn .12s ease"}}>
            <div style={{padding:"10px 12px 8px",borderBottom:"1px solid rgba(255,255,255,0.06)"}}>
              <div style={{color:"#fff",fontSize:12,fontWeight:700}}>{user?.name||t("common.user")}</div>
              <div style={{color:"rgba(255,255,255,0.45)",fontSize:10.5,marginTop:1}}>{user?.email||user?.phone||""}</div>
            </div>
            <button onClick={()=>{close();onNav("profile");}}
              style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"9px 12px",background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.75)",fontSize:12,fontFamily:"inherit",textAlign:"left",transition:"background .12s"}}
              onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,0.05)";e.currentTarget.style.color="#fff";}}
              onMouseLeave={e=>{e.currentTarget.style.background="none";e.currentTarget.style.color="rgba(255,255,255,0.75)";}}>
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              <span>{t("app.my_profile")}</span>
            </button>
            {onLogout&&<div style={{borderTop:"1px solid rgba(255,255,255,0.06)"}}>
              <button onClick={()=>{close();onLogout();}}
                style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"9px 12px",background:"none",border:"none",cursor:"pointer",color:"#F87171",fontSize:12,fontFamily:"inherit",fontWeight:600,textAlign:"left",transition:"background .12s"}}
                onMouseEnter={e=>{e.currentTarget.style.background="rgba(220,38,38,0.15)";}}
                onMouseLeave={e=>{e.currentTarget.style.background="none";}}>
                <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg>
                <span>{t("app.logout")}</span>
              </button>
            </div>}
          </div>
  );
}

// ↻ "Refresh" (10 Oct 2026, S — Prafull: web ki har screen par). Sirf andar ka
// module dobara banta hai (App ka refreshKey) — page reload nahi, login /
// sidebar / khula store wahi. Ghoomna thodi der, tab tak dobara nahi dabta.
function RefreshNow({onRefresh,isMobile}){
  const [spin,setSpin]=useState(false);
  const go=()=>{ if(spin) return; setSpin(true); onRefresh(); setTimeout(()=>setSpin(false),700); };
  const sz=isMobile?34:32;
  return(
    <button onClick={go} disabled={spin} title={t("common.refresh")} aria-label={t("common.refresh")}
      style={{width:sz,height:sz,borderRadius:8,border:`1px solid ${T.b1}`,background:T.bg,cursor:spin?"default":"pointer",color:T.t3,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,opacity:spin?0.7:1}}
      onMouseEnter={e=>{if(!spin)e.currentTarget.style.background=T.sltL;}}
      onMouseLeave={e=>e.currentTarget.style.background=T.bg}>
      <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"
        style={{animation:spin?"rfnow-spin .7s linear infinite":"none"}}>
        <path d="M21 12a9 9 0 1 1-6.2-8.5M21 3v6h-6"/>
      </svg>
      {spin&&<style>{`@keyframes rfnow-spin{to{transform:rotate(360deg)}}`}</style>}
    </button>
  );
}

function TopBar({title,sub,collapsed,setCollapsed,alertCount,user,onLogout,onNav,onSearch,onCheatsheet,onNotificationNav,onRefresh,isMobile}){
  const [showProfile,setShowProfile]=useState(false);
  const profileRef=useRef(null);
  // Bahar kahin bhi click karo to menu band ho jaye — warna wo khula reh
  // jaata hai aur agla click uske neeche wale button tak pahunchta hi nahi.
  useEffect(()=>{
    if(!showProfile) return;
    const h=(e)=>{if(profileRef.current&&!profileRef.current.contains(e.target)) setShowProfile(false);};
    document.addEventListener("mousedown",h);
    return()=>document.removeEventListener("mousedown",h);
  },[showProfile]);
  return(
    <div style={{height:60,position:"relative",zIndex:210,background:T.surface,borderBottom:`1px solid ${T.b1}`,display:"flex",alignItems:"center",padding:isMobile?"0 14px":"0 20px",gap:isMobile?10:14,flexShrink:0,boxShadow:"0 1px 4px rgba(0,0,0,0.06)"}}>
      {!isMobile&&<button onClick={()=>setCollapsed(!collapsed)} style={{background:"none",border:"none",cursor:"pointer",color:T.t3,padding:7,borderRadius:7,display:"flex"}} onMouseEnter={e=>e.currentTarget.style.background=T.sltL} onMouseLeave={e=>e.currentTarget.style.background="none"}><IcMenu size={19}/></button>}
      <div style={{flex:1}}><div style={{fontSize:isMobile?13.5:15,fontWeight:700,color:T.t1}}>{title}</div>{!isMobile&&sub&&<div style={{fontSize:11,color:T.t3}}>{sub}</div>}</div>
      {isMobile?(
        <button onClick={onSearch} title={t("app.search")} style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.b1}`,background:T.bg,cursor:"pointer",color:T.t3,display:"flex",alignItems:"center",justifyContent:"center"}} onMouseEnter={e=>e.currentTarget.style.background=T.sltL} onMouseLeave={e=>e.currentTarget.style.background=T.bg}><IcSearch size={17}/></button>
      ):(
        <button onClick={onSearch} title={t("app.quick_search_ctrl_k")}
          style={{display:"flex",alignItems:"center",gap:8,padding:"6px 12px",borderRadius:8,border:`1px solid ${T.b1}`,background:T.bg,cursor:"pointer",color:T.t3,transition:"all 0.15s"}}
          onMouseEnter={e=>{e.currentTarget.style.background=T.sltL;e.currentTarget.style.borderColor=T.b2;}}
          onMouseLeave={e=>{e.currentTarget.style.background=T.bg;e.currentTarget.style.borderColor=T.b1;}}>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={T.t4} strokeWidth={2} strokeLinecap="round"><path d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/></svg>
          <span style={{fontSize:12,color:T.t4,whiteSpace:"nowrap"}}>{t("common.search")}</span>
          <span style={{fontSize:9.5,background:T.b1,borderRadius:4,padding:"1px 6px",color:T.t4,fontWeight:600,letterSpacing:"0.3px"}}>{t("app.ctrl_k")}</span>
        </button>
      )}
      {!isMobile&&<button onClick={onCheatsheet} title={t("app.keyboard_shortcuts_2")}
        style={{width:32,height:32,borderRadius:8,border:`1px solid ${T.b1}`,background:T.bg,cursor:"pointer",color:T.t3,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,transition:"all 0.15s"}}
        onMouseEnter={e=>e.currentTarget.style.background=T.sltL}
        onMouseLeave={e=>e.currentTarget.style.background=T.bg}>?</button>}
      {onRefresh&&<RefreshNow onRefresh={onRefresh} isMobile={isMobile}/>}
      <NotificationBell onNavigate={onNotificationNav}/>
      <div ref={profileRef} style={{position:"relative"}}>

        <div onClick={()=>setShowProfile(v=>!v)} title={user?.name||""}

          style={{width:34,height:34,borderRadius:"50%",background:`linear-gradient(135deg,${C.a},#FF8F00)`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,color:"white",cursor:"pointer",outline:showProfile?`2px solid ${T.blu}`:"none",outlineOffset:2}}>

          {(user?.name||"U")[0].toUpperCase()}

        </div>

        {showProfile&&<ProfileMenu user={user} onNav={onNav} onLogout={onLogout} close={()=>setShowProfile(false)}/>}

      </div>
    </div>
  );
}

// ── MOBILE BOTTOM NAV ────────────────────────────────────────────────
function MobileBottomNav({active,setActive,enabledModules,user}){
  const [showMore,setShowMore]=useState(false);
  // (5 Oct 2026) Desktop sidebar wala hi niyam (navAllowed): matrix me row hi
  // nahi = DIKHE (unconfigured = blocked nahi; Viewer ko bhi dekhna milta hai).
  // Pehle yahan "row nahi = chhupa" tha, aur "payroll" ko "Payroll" naam ki row
  // se dhoondha jaata tha (asli row "Team & HR") — mobile browser par wo module
  // har non-admin se chhupa rehta tha.
  const isVisible=(id)=>navAllowed(id,user,enabledModules);
  const moreItems=NAV_GROUPS.flatMap(g=>g.items).filter(item=>!BOTTOM_TABS.find(t=>t.id===item.id)&&isVisible(item.id));
  const isMoreActive=!BOTTOM_TABS.find(t=>t.id===active);
  const handleNav=(id)=>{setActive(id);setShowMore(false);};
  return(<>
    {showMore&&(<>
      <div onClick={()=>setShowMore(false)} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:290}}/>
      <div style={{position:"fixed",bottom:"calc(60px + env(safe-area-inset-bottom,0px))",left:0,right:0,background:"#1E293B",borderRadius:"16px 16px 0 0",boxShadow:"0 -8px 32px rgba(0,0,0,0.4)",zIndex:291,animation:"slideUp .2s ease"}}>
        <div style={{padding:"12px 16px 8px",borderBottom:"1px solid rgba(255,255,255,0.08)",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <span style={{fontSize:11,fontWeight:700,color:"rgba(255,255,255,0.4)",letterSpacing:"1px",textTransform:"uppercase"}}>{t("app.more_modules")}</span>
          <button onClick={()=>setShowMore(false)} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.4)",display:"flex",padding:4}}><svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",padding:"8px 0 12px"}}>
          {moreItems.map(item=>{
            const isA=active===item.id;
            return(<button key={item.id} onClick={()=>handleNav(item.id)} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:5,padding:"14px 8px",background:isA?"rgba(59,130,246,0.15)":"none",border:"none",cursor:"pointer",color:isA?"#60A5FA":"rgba(255,255,255,0.6)",fontFamily:"inherit",transition:"color .12s"}}>
              <item.Icon size={22} color="currentColor"/>
              <span style={{fontSize:10,fontWeight:isA?700:500}}>{item.label}</span>
            </button>);
          })}
        </div>
      </div>
    </>)}
    <div style={{position:"fixed",bottom:0,left:0,right:0,zIndex:200,background:"#1E293B",borderTop:"1px solid rgba(255,255,255,0.1)",boxShadow:"0 -4px 20px rgba(0,0,0,0.3)",paddingBottom:"env(safe-area-inset-bottom,0px)",display:"flex"}}>
      {BOTTOM_TABS.map(tab=>{
        const isA=active===tab.id;
        return(<button key={tab.id} onClick={()=>handleNav(tab.id)} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:3,padding:"8px 0 10px",border:"none",cursor:"pointer",background:"none",color:isA?"#60A5FA":"rgba(255,255,255,0.45)",fontFamily:"inherit",borderTop:`2px solid ${isA?"#3B82F6":"transparent"}`,transition:"color .15s"}}>
          <tab.Icon size={21} color="currentColor"/>
          <span style={{fontSize:9.5,fontWeight:isA?700:500,letterSpacing:".2px"}}>{tab.label}</span>
        </button>);
      })}
      <button onClick={()=>setShowMore(s=>!s)} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:3,padding:"8px 0 10px",border:"none",cursor:"pointer",background:"none",color:(isMoreActive||showMore)?"#60A5FA":"rgba(255,255,255,0.45)",fontFamily:"inherit",borderTop:`2px solid ${(isMoreActive||showMore)?"#3B82F6":"transparent"}`,transition:"color .15s"}}>
        <IcMenu size={21} color="currentColor"/>
        <span style={{fontSize:9.5,fontWeight:(isMoreActive||showMore)?700:500,letterSpacing:".2px"}}>{t("app.more")}</span>
      </button>
    </div>
    <style>{`@keyframes slideUp{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}`}</style>
  </>);
}

// ── MODULE DISABLED SCREEN ────────────────────────────────────────────
function ModuleDisabled({name}){
  return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"70vh",fontFamily:"'Segoe UI',system-ui,sans-serif"}}>
      <div style={{textAlign:"center",maxWidth:380}}>
        <div style={{width:64,height:64,borderRadius:16,background:T.sltL,border:`1px solid ${T.b2}`,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px"}}>
          <IcLock size={28} color={T.slt}/>
        </div>
        <div style={{fontSize:17,fontWeight:700,color:T.t1,marginBottom:6}}>{t("app.name_module_disabled", { name })}</div>
        <div style={{fontSize:13,color:T.t3,lineHeight:1.6,marginBottom:20}}>{t("app.this_module_is_not_enabled_for")}</div>
        <div style={{display:"inline-flex",alignItems:"center",gap:6,padding:"8px 16px",borderRadius:8,background:T.bluL,border:`1px solid ${T.bluM}`,fontSize:12.5,color:T.blu,fontWeight:600}}>
          <IcSet size={14} color={T.blu}/>
         {t("app.settings_module_access")}
        </div>
      </div>
    </div>
  );
}

// ── DASHBOARD MODULE ──────────────────────────────────────────────────
// Project ka asli kharcha-bantwara (/dashboard/overview `breakdown`) → donut slices (PLT-08)
function projectSlices(bd){
  return [{label:t("common.material"),value:Number(bd&&bd.material)||0,color:T.blu},{label:t("app.sub_con"),value:Number(bd&&bd.subcon)||0,color:T.pur},{label:t("app.site_exp"),value:Number(bd&&bd.site)||0,color:T.amb},{label:t("app.equip"),value:Number(bd&&bd.equipment)||0,color:T.slt}].filter(s=>s.value>0);
}
function ProjectExpandedRow({p}){
  const margin=p.boq-p.expense; const marginPct=p.boq>0?((margin/p.boq)*100).toFixed(1):0;
  const spentPct=p.boq>0?((p.expense/p.boq)*100).toFixed(0):0;
  const sm=STATUS_META[p.status]||STATUS_META["Ongoing"];
  const progColor=p.progress===100?T.grn:p.progress>60?T.blu:p.progress>30?T.amb:T.red;
  // PLT-08: asli bantwara aur mahine /dashboard/overview se (utils/projectPnl
  // ka hi cost niyam). Pehle kul kharche ke fixed % (Material 46%, Sub-Con 30%…)
  // aur likhe hue Oct–Mar mahine the — bina subcon wale project par bhi lakhon Sub-Con.
  const bd=p.breakdown||{};
  const expSlices=projectSlices(bd);
  const trend=(p.monthly||[]).map(m=>({month:m.month,expense:Number(m.cost)||0}));
  const hasTrend=trend.some(m=>m.expense!==0);
  return(
    <tr><td colSpan={10} style={{padding:0,background:T.bluL,borderBottom:`2px solid ${T.bluM}`}}>
      <div style={{padding:"14px 16px",display:"grid",gridTemplateColumns:"1fr 1fr 1.2fr 1fr",gap:14}}>
        <div>
          <div style={{fontSize:11,fontWeight:700,color:T.blu,textTransform:"uppercase",letterSpacing:"0.5px",marginBottom:10}}>{t("app.project_overview")}</div>
          <div style={{display:"flex",gap:10,marginBottom:10}}>
            {[{l:t("app.boq_value"),v:`₹${fmt(p.boq)}`,c:T.slt},{l:t("app.spent"),v:`₹${fmt(p.expense)}`,c:T.amb},{l:t("common.margin"),v:`₹${fmt(margin)}`,c:margin>0?T.grn:T.red}].map((s,i)=>(
              <div key={i} style={{flex:1,padding:"8px 10px",background:T.surface,borderRadius:7,borderTop:`3px solid ${s.c}`}}><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:3}}>{s.l}</div><div style={{fontSize:14,fontWeight:700,color:s.c}}>{s.v}</div></div>
            ))}
          </div>
          <div style={{marginBottom:6}}><div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}><span style={{fontSize:11,color:T.t3}}>{t("common.progress")}</span><span style={{fontSize:12,fontWeight:700,color:progColor}}>{p.progress}%</span></div><div style={{height:8,background:T.b1,borderRadius:4,overflow:"hidden"}}><div style={{height:"100%",width:`${p.progress}%`,background:progColor,borderRadius:4}}/></div></div>
          <div><div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}><span style={{fontSize:11,color:T.t3}}>{t("app.budget_used")}</span><span style={{fontSize:12,fontWeight:700,color:Number(spentPct)>90?T.red:T.t1}}>{spentPct}%</span></div><div style={{height:8,background:T.b1,borderRadius:4,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min(spentPct,100)}%`,background:Number(spentPct)>90?T.red:Number(spentPct)>75?T.amb:T.blu,borderRadius:4}}/></div></div>
        </div>
        <div>
          <div style={{fontSize:11,fontWeight:700,color:T.blu,textTransform:"uppercase",letterSpacing:"0.5px",marginBottom:10}}>{t("app.expense_breakdown")}</div>
          <div style={{display:"flex",gap:12,alignItems:"center"}}>
            {expSlices.length?<div style={{width:104,height:104,flexShrink:0}}><EChart option={eDonutMini(expSlices)} height={104}/></div>:null}
            <div style={{flex:1}}>{expSlices.length?expSlices.map((s,i)=>(<div key={i} style={{display:"flex",alignItems:"center",gap:5,marginBottom:4}}><div style={{width:8,height:8,borderRadius:2,background:s.color,flexShrink:0}}/><span style={{fontSize:10.5,color:T.t3,flex:1}}>{s.label}</span><span style={{fontSize:10.5,fontWeight:600,color:T.t1}}>₹{fmt(s.value)}</span></div>)):<div style={{fontSize:11,color:T.t4}}>{t("app.no_expense_recorded")}</div>}</div>
          </div>
        </div>
        <div>
          <div style={{fontSize:11,fontWeight:700,color:T.blu,textTransform:"uppercase",letterSpacing:"0.5px",marginBottom:10}}>{t("app.monthly_spend_trend")}</div>
          {hasTrend?<EChart option={eBarMini(trend)} height={96}/>:<div style={{fontSize:11,color:T.t4}}>{t("app.no_spend_last_6_months")}</div>}
        </div>
        <div>
          <div style={{fontSize:11,fontWeight:700,color:T.blu,textTransform:"uppercase",letterSpacing:"0.5px",marginBottom:10}}>{t("app.details")}</div>
          {[[t("app.client"),p.client],[t("common.city"),p.city],[t("common.type"),p.type],[t("app.pm"),p.pm],[t("common.start"),p.start],[t("app.end"),p.end],[t("common.margin"),`${marginPct}% (${margin>=0?t("app.profit"):t("app.loss")})`]].map(([k,v])=>(<div key={k} style={{display:"flex",gap:8,padding:"4px 0",borderBottom:`1px solid ${T.bluM}`}}><span style={{width:52,fontSize:10.5,color:T.t4,flexShrink:0}}>{k}</span><span style={{fontSize:11,fontWeight:500,color:T.t1}}>{v||"—"}</span></div>))}
        </div>
      </div>
    </td></tr>
  );
}

// ══════════════════════════════════════════════════════════════════════
// DASHBOARD — two-view design: Finance vs Operations.
// Data comes from /dashboard/overview. When the API returns nothing we render
// an EMPTY dashboard (zeros / blank lists) — never sample data, so a user is
// never shown project names or amounts that are not theirs.
// ══════════════════════════════════════════════════════════════════════
const EMPTY_OPS = {
  kpis: [
    {get label() { return t("app.active_projects"); },   value:0, get sub() { return t("app.0_total"); },        color:T.pur, Icon:IcProj},
    {get label() { return t("app.present_today"); },     value:0, get sub() { return t("app.attendance_today"); }, color:T.grn, Icon:IcTeam},
    {get label() { return t("app.active_tasks"); },      value:0, get sub() { return t("app.0_overdue"); },       color:T.amb, Icon:IcChk},
    {get label() { return t("app.pending_approvals"); }, value:0, get sub() { return t("app.to_review"); },       color:T.red, Icon:IcApprv},
    {get label() { return t("app.material_requests"); }, value:0, sub:"pending",         color:T.blu, Icon:IcProc},
    {get label() { return t("app.low_stock_items"); },   value:0, get sub() { return t("app.reorder_needed"); },  color:T.amb, Icon:IcWH},
  ],
  projects: [], attendance: {present:0,absent:0,leave:0,total:0,byDept:[]}, team: [],
  pipeline: [], approvals: [], siteActivity: [], alerts: [],
};
const EMPTY_FIN_KPIS = [
  {get label() { return t("app.total_boq"); },      value:"₹0", get sub() { return t("app.0_projects"); }, color:T.slt, Icon:IcMargin},
  {get label() { return t("app.total_received"); }, value:"₹0", sub:"received",   color:T.grn, Icon:IcCash},
  {get label() { return t("app.total_spent"); },    value:"₹0", sub:"spent",      color:T.amb, Icon:IcTruck},
  {get label() { return t("app.gross_margin"); },   value:"₹0", get sub() { return t("app.0_margin"); },  color:T.grn, Icon:IcTrend},
  {get label() { return t("app.receivables"); },    value:"₹0", sub:"outstanding", color:T.blu, Icon:IcPay},
  {get label() { return t("app.payables"); },       value:"₹0", get sub() { return t("app.on_time"); },    color:T.red, Icon:IcAlert},
];

// ── ECharts option builders (GB theme) ───────────────────────────────
const _EAX={axisLine:{lineStyle:{color:T.b1}},axisTick:{show:false},axisLabel:{color:T.t4,fontSize:10}};
const _ETB={right:6,top:-3,feature:{saveAsImage:{get title() { return t("app.save"); }}},iconStyle:{borderColor:T.t4}};
function eBarOption(data){
  return {
    tooltip:{trigger:"axis",axisPointer:{type:"shadow"},valueFormatter:v=>"₹"+fmt(v)},
    legend:{data:["Revenue","Expense"],bottom:0,itemWidth:10,itemHeight:10,textStyle:{color:T.t3,fontSize:11}},
    toolbox:{..._ETB,feature:{magicType:{type:["bar","line"]},saveAsImage:{title:t("common.save")}}},
    grid:{left:46,right:12,top:18,bottom:34},
    xAxis:{type:"category",data:data.map(d=>d.month),..._EAX},
    yAxis:{type:"value",axisLabel:{color:T.t4,fontSize:10,formatter:v=>fmt(v)},splitLine:{lineStyle:{color:T.b1,type:"dashed"}}},
    series:[
      {name:"Revenue",type:"bar",data:data.map(d=>d.sales),itemStyle:{color:T.blu,borderRadius:[3,3,0,0]},barMaxWidth:18},
      {name:"Expense",type:"bar",data:data.map(d=>d.expense),itemStyle:{color:T.red,borderRadius:[3,3,0,0]},barMaxWidth:18},
    ],
  };
}
// Distinct construction-friendly palette so same-coloured slices never repeat,
// regardless of how the backend labelled them.
const EPALETTE=[T.blu,T.pur,T.grn,T.amb,"#0EA5E9","#DB2777",T.slt,"#CA8A04","#0D9488","#9333EA"];
const prettyLabel=(s)=>String(s||"").replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
function eDonutOption(slices){
  const total=slices.reduce((s,x)=>s+x.value,0);
  return {
    color:EPALETTE,
    tooltip:{trigger:"item",valueFormatter:v=>"₹"+fmt(v)},
    legend:{type:"scroll",orient:"vertical",right:0,top:"center",itemWidth:9,itemHeight:9,textStyle:{color:T.t3,fontSize:10.5}},
    title:{text:"Total\n₹"+fmt(total),left:"33%",top:"42%",textAlign:"center",textStyle:{color:T.t1,fontSize:14,fontWeight:700,lineHeight:16}},
    series:[{
      type:"pie",radius:["52%","74%"],center:["34%","50%"],avoidLabelOverlap:true,minAngle:6,
      itemStyle:{borderColor:"#fff",borderWidth:2},
      // hide labels for tiny (<4%) slices so leader lines don't clutter; legend still lists them
      label:{show:true,formatter:p=>p.percent<4?"":`${p.name}\n₹${fmt(p.value)}`,fontSize:9.5,color:T.t3,lineHeight:12},
      labelLine:{show:true,length:8,length2:8},
      data:slices.map((s,i)=>({value:s.value,name:prettyLabel(s.label),itemStyle:{color:EPALETTE[i%EPALETTE.length]}})),
    }],
  };
}
// Compact donut (no external legend — caller renders its own legend beside it)
function eDonutMini(slices){
  const total=slices.reduce((s,x)=>s+x.value,0);
  return {
    tooltip:{trigger:"item",valueFormatter:v=>"₹"+fmt(v)},
    title:{text:"₹"+fmt(total),left:"center",top:"center",textStyle:{color:T.t1,fontSize:13,fontWeight:700}},
    series:[{
      type:"pie",radius:["56%","80%"],center:["50%","50%"],avoidLabelOverlap:true,minAngle:5,
      itemStyle:{borderColor:"#fff",borderWidth:2},label:{show:false},labelLine:{show:false},
      data:slices.map((s,i)=>({value:s.value,name:prettyLabel(s.label),itemStyle:{color:s.color||EPALETTE[i%EPALETTE.length]}})),
    }],
  };
}
function eBarMini(data,color){
  return {
    tooltip:{trigger:"axis",valueFormatter:v=>"₹"+fmt(v)},
    grid:{left:38,right:8,top:10,bottom:20},
    xAxis:{type:"category",data:data.map(d=>d.month),axisTick:{show:false},axisLine:{lineStyle:{color:T.b1}},axisLabel:{color:T.t4,fontSize:8.5}},
    yAxis:{type:"value",axisLabel:{color:T.t4,fontSize:8.5,formatter:v=>fmt(v)},splitLine:{lineStyle:{color:T.b1,type:"dashed"}}},
    series:[{type:"bar",data:data.map(d=>d.expense),itemStyle:{color:color||T.amb,borderRadius:[2,2,0,0]},barMaxWidth:16}],
  };
}
function eLineOption(cf){
  return {
    tooltip:{trigger:"axis",valueFormatter:v=>"₹"+fmt(v)},
    legend:{data:["IN","OUT"],bottom:0,itemWidth:10,itemHeight:10,textStyle:{color:T.t3,fontSize:11}},
    toolbox:_ETB,
    grid:{left:46,right:12,top:14,bottom:30},
    xAxis:{type:"category",boundaryGap:false,data:cf.map(d=>d.month),..._EAX},
    yAxis:{type:"value",axisLabel:{color:T.t4,fontSize:10,formatter:v=>fmt(v)},splitLine:{lineStyle:{color:T.b1,type:"dashed"}}},
    series:[
      {name:"IN",type:"line",smooth:true,symbol:"circle",symbolSize:5,data:cf.map(d=>d.in),itemStyle:{color:T.grn},areaStyle:{color:T.grn,opacity:0.12}},
      {name:"OUT",type:"line",smooth:true,symbol:"circle",symbolSize:5,data:cf.map(d=>d.out),itemStyle:{color:T.red},areaStyle:{color:T.red,opacity:0.1}},
    ],
  };
}
const EChartEmpty=({msg})=>(<div style={{height:180,display:"flex",alignItems:"center",justifyContent:"center",color:T.t4,fontSize:12.5}}>{msg||t("app.no_data_yet")}</div>);

function DashboardModule(){
  const [view,setView]=useState("finance"); // finance | operations
  const [range,setRange]=useState("month");
  const [selProject,setSelProject]=useState("All");
  const [expandedProjId,setExpandedProjId]=useState(null);
  const [showAllActivity,setShowAllActivity]=useState(false);
  const [showAllActions,setShowAllActions]=useState(false);
  const [finProjView,setFinProjView]=useState("summary"); // summary | realtime
  const [ov,setOv]=useState(()=>apiCache.get("dashboard:overview"));

  // Real data — one call powers both views. Mock stays as the pre-load
  // placeholder so first paint isn't blank; replaced once /overview lands.
  useEffect(()=>{
    api.get("/dashboard/overview").then(r=>{
      if(r.success){ setOv(r.data); apiCache.set("dashboard:overview", r.data, 60_000); }
    }).catch(()=>{});
  },[]);
  const f=ov?.finance, o=ov?.operations;

  // ── Finance / Operations switch (shared header) ──
  const Switch=(
    <div style={{display:"inline-flex",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:10,padding:3,boxShadow:"0 1px 2px rgba(0,0,0,0.04)",marginBottom:14}}>
      {[{v:"finance",l:t("common.finance"),Icon:IcFin,c:T.blu},{v:"operations",l:t("app.operations_team"),Icon:IcProj,c:T.pur}].map(t=>(
        <button key={t.v} onClick={()=>setView(t.v)}
          style={{display:"flex",alignItems:"center",gap:7,padding:"8px 20px",border:"none",background:view===t.v?t.c:"transparent",color:view===t.v?"#fff":T.t3,borderRadius:8,fontSize:12.5,fontWeight:700,cursor:"pointer",transition:"all .15s"}}>
          <t.Icon size={15} color={view===t.v?"#fff":T.t3}/> {t.l}
        </button>
      ))}
    </div>
  );

  // ── Operations data: attach presentational icons/colours to server data ──
  const opsData = o ? {
    kpis: [
      {label:t("app.active_projects"),   value:o.kpis.activeProjects, sub:t("app.length_total", { length: o.projects.length }),            color:T.pur, Icon:IcProj},
      {label:t("app.present_today"),     value:o.kpis.presentToday,   sub:t("app.attendance_today"),                      color:T.grn, Icon:IcTeam},
      {label:t("app.active_tasks"),      value:o.kpis.openTasks,      sub:t("app.overduetasks_overdue", { overdueTasks: o.kpis.overdueTasks }),         color:T.amb, Icon:IcChk},
      {label:t("common.pending_approvals"), value:o.kpis.pendingApprovals, sub:t("app.to_review"),                           color:T.red, Icon:IcApprv},
      {label:t("common.material_requests"), value:o.kpis.materialRequests, sub:"pending",                             color:T.blu, Icon:IcProc},
      {label:t("app.low_stock_items"),   value:o.kpis.lowStock,       sub:t("app.reorder_needed"),                        color:T.amb, Icon:IcWH},
    ],
    projects:o.projects, attendance:o.attendance, team:o.team,
    pipeline:(o.pipeline||[]).map((s,i)=>({...s,color:[T.blu,T.pur,T.grn][i]||T.slt})),
    approvals:o.approvals, siteActivity:o.siteActivity, alerts:o.alerts,
  } : EMPTY_OPS;

  if(view==="operations"){
    return(
      <div style={{padding:"16px 20px",fontFamily:"'Segoe UI',system-ui,sans-serif"}}>
        {Switch}
        <OperationsDashboard ops={opsData}/>
      </div>
    );
  }

  // ===== FINANCE VIEW =====
  const finPayments = f ? (f.payments||[]).map(p=>({...p, color:p.dir==="in"?T.grn:T.red, Icon:p.dir==="in"?IcPay:IcTruck})) : [];
  const finActivityArr = f ? (f.activity||[]).map(a=>({...a, color:a.dir==="in"?T.grn:a.dir==="pending"?T.amb:T.red, icon:a.dir==="in"?IcCash:IcPay})) : [];
  const finProjData = f ? (f.projectFin||[]) : [];
  const dd = f ? {
    projects: f.summaryProjects||[], cashflow: f.cashflow||[], activities: finActivityArr, pending_actions: finPayments,
    expense_breakdown: (f.expense&&f.expense.length)?f.expense:undefined,
    cash_balance: 0, overdue_amount: f.kpis.payablesOverdue||0, alerts: [],
  } : {
    // No data from the API → show an honest EMPTY dashboard. (This used to fall
    // back to hardcoded sample projects/amounts, so users saw project names and
    // figures that were not theirs.)
    projects: [], cashflow: [], activities: [], pending_actions: [],
    alerts: [], material_status: MATERIAL_STATUS, expense_breakdown: undefined,
    cash_balance: 0, overdue_amount: 0,
  };
  // Finance KPI tiles from real data (icons/colours presentational)
  const k=f&&f.kpis;
  const finKpis = k ? [
    {label:t("app.total_boq"),      value:`₹${fmt(k.totalBOQ)}`,   sub:`${o?o.projects.length:0} projects`, color:T.slt, Icon:IcMargin},
    {label:t("app.total_received"), value:`₹${fmt(k.received)}`,    sub:k.totalBOQ>0?`${Math.round(k.received/k.totalBOQ*100)}% of BOQ`:"received", color:T.grn, Icon:IcCash},
    {label:t("app.total_spent"),    value:`₹${fmt(k.spent)}`,       sub:k.totalBOQ>0?`${Math.round(k.spent/k.totalBOQ*100)}% of BOQ`:"spent", color:T.amb, Icon:IcTruck},
    {label:t("app.gross_margin"),   value:`₹${fmt(k.grossMargin)}`, sub:`${k.totalBOQ>0?((k.grossMargin/k.totalBOQ)*100).toFixed(1):0}% margin`, color:k.grossMargin>=0?T.grn:T.red, Icon:IcTrend},
    {label:t("app.receivables"),    value:`₹${fmt(k.receivables)}`, sub:"outstanding", color:T.blu, Icon:IcPay},
    {label:t("app.payables"),       value:`₹${fmt(k.payables)}`,    sub:k.payablesOverdue>0?`₹${fmt(k.payablesOverdue)} overdue`:"on time", color:T.red, Icon:IcAlert},
  ] : EMPTY_FIN_KPIS;
  const projectsArr=dd.projects||PROJECTS_DATA;
  const cashflowArr=dd.cashflow||CASHFLOW_DATA;
  const activityArr=dd.activities||ACTIVITY_FEED;
  const pendingArr=dd.pending_actions||PENDING_ACTIONS;
  const projects=["All",...projectsArr.map(p=>p.name)];
  const filteredProjects=selProject==="All"?projectsArr:projectsArr.filter(p=>p.name===selProject);
  const num=(v)=>{const n=Number(v);return isFinite(n)?n:0;};
  const totalExp=filteredProjects.reduce((s,p)=>s+num(p.expense||p.total_expense),0);
  const pendingCount=pendingArr.length;
  // PLT-08: project chuna ho to USI project ke mahine (aaya paisa / cost) aur
  // bantwara — pehle company ka cashflow × 0.35 aur kharche ke fixed % the.
  const selP=selProject==="All"?null:filteredProjects[0]||null;
  const cfSeries=selP?(selP.monthly||[]).map(m=>({month:m.month,in:Number(m.in)||0,out:Number(m.cost)||0})):cashflowArr;
  const cfData=range==="week"?cfSeries.slice(-2):range==="month"?cfSeries.slice(-3):cfSeries;
  const totalIn=cfData.reduce((s,d)=>s+(d.in||0),0);
  const totalOut=cfData.reduce((s,d)=>s+(d.out||0),0);
  const financeBarData=cfSeries.some(d=>d.in||d.out)?cfSeries.map(d=>({month:d.month,sales:Math.round(d.in||0),expense:Math.round(d.out||0)})):[];
  const expSlices=selP?projectSlices(selP.breakdown):(dd.expense_breakdown||[]);
  const activityToShow=showAllActivity?activityArr:activityArr.slice(0,4);
  const actionsToShow=showAllActions?pendingArr:pendingArr.slice(0,4);

  return(
    <div style={{padding:"16px 20px",fontFamily:"'Segoe UI',system-ui,sans-serif"}}>
      {Switch}
      {/* KPI row — Finance */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:10,marginBottom:12}}>
        {finKpis.map((k,i)=>(<KpiTile key={i} label={k.label} value={k.value} sub={k.sub} color={k.color} Icon={k.Icon} trend={k.trend} trendVal={k.trendVal}/>))}
      </div>
      {/* Charts row */}
      <div style={{display:"grid",gridTemplateColumns:"1.5fr 1fr 1fr",gap:12,marginBottom:12}}>
        <Panel title={t("app.finance_overview")} action={<div style={{display:"flex",gap:4}}>{["week","month","quarter"].map(r=>(<button key={r} onClick={()=>setRange(r)} style={{padding:"3px 9px",borderRadius:5,border:`1px solid ${range===r?T.blu:T.b1}`,background:range===r?T.blu:"none",color:range===r?"white":T.t3,fontSize:10.5,cursor:"pointer",fontWeight:range===r?600:400}}>{r.charAt(0).toUpperCase()+r.slice(1)}</button>))}</div>}>
          <div style={{padding:"10px 10px 4px"}}>
            {financeBarData.length?<EChart option={eBarOption(financeBarData)} height={186}/>:<EChartEmpty msg="No revenue/expense data in range"/>}
            <div style={{display:"flex",gap:16,padding:"4px 8px 6px"}}>{[{l:t("app.revenue"),v:totalIn,c:T.blu},{l:t("app.expense"),v:totalOut,c:T.red},{l:t("common.net"),v:totalIn-totalOut,c:(totalIn-totalOut)>=0?T.grn:T.red}].map((s,i)=>(<div key={i}><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:2}}>{s.l}</div><div style={{fontSize:13.5,fontWeight:700,color:s.c}}>₹{fmt(s.v)}</div></div>))}</div>
          </div>
        </Panel>
        <Panel title={t("app.expense_breakdown")}>
          <div style={{padding:"8px 6px"}}>{expSlices.length?<EChart option={eDonutOption(expSlices)} height={212}/>:<EChartEmpty msg="No expenses recorded"/>}</div>
        </Panel>
        <Panel title={t("app.cash_flow_trend")}>
          <div style={{padding:"10px 10px 4px"}}>
            {cashflowArr.length?<EChart option={eLineOption(cashflowArr)} height={168}/>:<EChartEmpty msg="No cash-flow data yet"/>}
            <div style={{display:"flex",gap:16,padding:"4px 8px 6px"}}>{[{l:"IN",v:cashflowArr.reduce((s,d)=>s+(d.in||0),0),c:T.grn},{l:"OUT",v:cashflowArr.reduce((s,d)=>s+(d.out||0),0),c:T.red}].map((s,i)=>(<div key={i}><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:"0.4px",marginBottom:2}}>{s.l}</div><div style={{fontSize:13.5,fontWeight:700,color:s.c}}>₹{fmt(s.v)}</div></div>))}</div>
          </div>
        </Panel>
      </div>
      {/* Projects table */}
      <Panel title={t("app.projects_overview")} action={<div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{display:"inline-flex",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,padding:2}}>
            {[["summary","Summary"],["realtime","⚡ Real-time"]].map(([v,l])=>(
              <button key={v} onClick={()=>setFinProjView(v)} style={{padding:"4px 11px",borderRadius:5,border:"none",background:finProjView===v?T.blu:"none",color:finProjView===v?"#fff":T.t3,fontSize:11,fontWeight:finProjView===v?700:500,cursor:"pointer",fontFamily:"inherit"}}>{l}</button>
            ))}
          </div>
          <PickSelect value={selProject} onChange={e=>setSelProject(e.target.value)} style={{padding:"4px 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,color:T.t2,background:T.surface,outline:"none",fontFamily:"inherit"}}>{projects.map(p=>(<option key={p}>{p}</option>))}</PickSelect>
        </div>} style={{marginBottom:12}}>
        {finProjView==="realtime" ? <RealtimeFinancials projects={finProjData}/> : (
        <div className="gbf-box" style={{overflowX:"auto"}}>
          <table className="gbf" style={{width:"100%",borderCollapse:"collapse"}}>
            <thead><tr style={{display:"grid",gridTemplateColumns:"2fr 1.2fr 110px 80px 90px 90px 90px 70px 80px 40px",padding:"8px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}>
              {["Project","Client","Status","Progress","BOQ","Spent","Margin","Margin%","PM",""].map((h,i)=>(<th key={i} style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",textAlign:"left"}}>{h}</th>))}
            </tr></thead>
            <tbody>
              {filteredProjects.map(p=>{
                const fmtStatus = (s) => (s||"").replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
                const stLabel = fmtStatus(p.status);
                const sm=STATUS_META[stLabel]||STATUS_META[p.status]||STATUS_META["Ongoing"];
                const margin=p.boq-p.expense; const mPct=p.boq>0?((margin/p.boq)*100).toFixed(1):0;
                const spentPct=p.boq>0?((p.expense/p.boq)*100).toFixed(0):0;
                const pColor=p.progress>=100?T.grn:p.progress>60?T.blu:p.progress>30?T.amb:p.progress>0?T.slt:T.t4;
                const isExp=expandedProjId===p.id;
                const pmName = p.pm ? p.pm.split(" ")[0] : "—";
                return(<>
                  <tr key={p.id} onClick={()=>setExpandedProjId(isExp?null:p.id)} style={{display:"grid",gridTemplateColumns:"2fr 1.2fr 110px 80px 90px 90px 90px 70px 80px 40px",padding:"10px 14px",borderBottom:`1px solid ${isExp?T.bluM:T.b1}`,alignItems:"center",cursor:"pointer",background:isExp?T.bluL:"none",borderLeft:isExp?`3px solid ${T.blu}`:"3px solid transparent",transition:"all 0.1s"}} onMouseEnter={e=>{if(!isExp)e.currentTarget.style.background=T.surfaceB;}} onMouseLeave={e=>{if(!isExp)e.currentTarget.style.background="none";}}>
                    <td style={{display:"contents"}}>
                      <div style={{minWidth:0}}><div style={{fontSize:12.5,fontWeight:600,color:isExp?T.blu:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</div><div style={{fontSize:10.5,color:T.t4}}>{p.city} · {p.type}</div></div>
                      <span style={{fontSize:11.5,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{(p.client||"—").split(" ").slice(0,2).join(" ")}</span>
                      <span style={{display:"inline-block"}}><span style={{background:sm.bg,color:sm.c,fontSize:10,fontWeight:600,padding:"2px 8px",borderRadius:20,border:`1px solid ${sm.brd}`,whiteSpace:"nowrap"}}>{stLabel}</span></span>
                      <div><div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}><span style={{fontSize:10,fontWeight:700,color:pColor,fontVariantNumeric:"tabular-nums"}}>{p.progress}%</span></div><div style={{height:5,background:T.b1,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:`${p.progress}%`,background:pColor,borderRadius:3,transition:"width .3s"}}/></div></div>
                      <span style={{fontSize:12,fontWeight:600,color:T.t1,fontVariantNumeric:"tabular-nums"}}>₹{fmt(p.boq)}</span>
                      <div><span style={{fontSize:12,fontWeight:600,color:p.expense>0?T.amb:T.t4,fontVariantNumeric:"tabular-nums"}}>₹{fmt(p.expense)}</span><div style={{height:3,background:T.b1,borderRadius:2,marginTop:3,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min(spentPct,100)}%`,background:Number(spentPct)>90?T.red:T.amb,borderRadius:2}}/></div></div>
                      <span style={{fontSize:12,fontWeight:700,color:margin>=0?T.grn:T.red,fontVariantNumeric:"tabular-nums"}}>₹{fmt(Math.abs(margin))}</span>
                      <span style={{fontSize:12,fontWeight:700,color:Number(mPct)>=20?T.grn:Number(mPct)>=10?T.amb:T.red,fontVariantNumeric:"tabular-nums"}}>{mPct}%</span>
                      <span style={{fontSize:11.5,color:pmName==="—"?T.t4:T.t3}}>{pmName}</span>
                      <span style={{display:"flex",alignItems:"center",justifyContent:"center"}}><svg width={14} height={14} viewBox="0 0 14 14" fill="none" stroke={T.t4} strokeWidth={1.5}><path d={isExp?"M2 5l5 5 5-5":"M2 9l5-5 5 5"}/></svg></span>
                    </td>
                  </tr>
                  {isExp&&<ProjectExpandedRow key={"exp-"+p.id} p={p}/>}
                </>);
              })}
            </tbody>
          </table>
        </div>
        )}
      </Panel>
      {/* Actions + Activity */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1.4fr",gap:12,marginBottom:14}}>
        <Panel title={<span>{t("app.pending_actions")} <span style={{background:T.redL,color:T.red,fontSize:10,fontWeight:700,padding:"1px 7px",borderRadius:20,marginLeft:5,border:`1px solid ${T.redM}`}}>{pendingCount}</span></span>} action={<button onClick={()=>setShowAllActions(!showAllActions)} style={{fontSize:11,color:T.blu,background:"none",border:"none",cursor:"pointer",fontWeight:600}}>{showAllActions?t("app.less"):t("common.all")}</button>}>
          <div style={{overflowY:"auto",maxHeight:260}}>{actionsToShow.map((a,i)=>(<div key={a.id} style={{padding:"9px 14px",borderBottom:i<actionsToShow.length-1?`1px solid ${T.b1}`:"none",display:"flex",alignItems:"center",gap:10,cursor:"pointer",transition:"background 0.1s"}} onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}><div style={{width:26,height:26,borderRadius:6,background:`${a.color}12`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><a.Icon size={12} color={a.color}/></div><div style={{flex:1,minWidth:0}}><div style={{fontSize:11.5,fontWeight:600,color:T.t1,marginBottom:1}}>{a.label}</div><div style={{fontSize:10.5,color:T.t4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.desc}</div></div><div style={{textAlign:"right",flexShrink:0}}>{a.amount&&<div style={{fontSize:12,fontWeight:700,color:T.t1,fontVariantNumeric:"tabular-nums"}}>₹{fmtN(a.amount)}</div>}<div style={{width:6,height:6,borderRadius:"50%",background:a.color,marginLeft:"auto",marginTop:a.amount?4:0}}/></div></div>))}</div>
        </Panel>
        <Panel title={t("app.recent_activity")} action={<button onClick={()=>setShowAllActivity(!showAllActivity)} style={{fontSize:11,color:T.blu,background:"none",border:"none",cursor:"pointer",fontWeight:600}}>{showAllActivity?t("common.collapse"):t("app.view_all")}</button>}>
          <div style={{overflowY:"auto",maxHeight:260}}>{activityToShow.map((a,i)=>(<div key={a.id} style={{padding:"9px 14px",borderBottom:i<activityToShow.length-1?`1px solid ${T.b1}`:"none",display:"flex",alignItems:"center",gap:10,cursor:"pointer",transition:"background 0.1s"}} onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}><div style={{width:26,height:26,borderRadius:6,background:`${a.color}12`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><a.icon size={13} color={a.color}/></div><div style={{flex:1,minWidth:0}}><div style={{display:"flex",alignItems:"center",gap:6,marginBottom:2}}><span style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{a.title}</span>{a.dir&&<span style={{fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10,background:a.dir==="in"?T.grnL:a.dir==="pending"?T.ambL:T.redL,color:a.dir==="in"?T.grn:a.dir==="pending"?T.amb:T.red,border:`1px solid ${a.dir==="in"?T.grnM:a.dir==="pending"?T.ambM:T.redM}`,letterSpacing:".3px"}}>{a.dir==="in"?"IN":a.dir==="pending"?"PENDING":"OUT"}</span>}</div><div style={{fontSize:10.5,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",marginBottom:1}}>{a.desc}</div><div style={{fontSize:10,color:T.t4}}>{a.project} · {a.time}</div></div>{a.amount&&<div style={{fontSize:12.5,fontWeight:700,color:a.dir==="in"?T.grn:a.dir==="pending"?T.amb:T.red,flexShrink:0,fontVariantNumeric:"tabular-nums"}}>{a.dir==="in"?"+":"−"}₹{fmtN(a.amount)}</div>}</div>))}</div>
        </Panel>
      </div>
    </div>
  );
}

// ── OPERATIONS & TEAM DASHBOARD (mock vision) ─────────────────────────
function OperationsDashboard({ops}){
  const [expProj,setExpProj]=useState(null);
  const att=ops.attendance;
  const pColorOf=(p)=>p>=100?T.grn:p>60?T.blu:p>30?T.amb:p>0?T.slt:T.t4;
  const priMeta={high:{c:T.red,bg:T.redL,brd:T.redM,l:"HIGH"},med:{c:T.amb,bg:T.ambL,brd:T.ambM,l:"MED"},low:{c:T.slt,bg:T.sltL,brd:T.b2,l:"LOW"}};
  const stMeta={present:{c:T.grn,bg:T.grnL,l:t("common.present")},absent:{c:T.red,bg:T.redL,l:t("common.absent")},leave:{c:T.amb,bg:T.ambL,l:t("app.on_leave")}};
  return(
    <div>
      {/* KPI row */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:10,marginBottom:12}}>
        {ops.kpis.map((k,i)=>(<KpiTile key={i} label={k.label} value={k.value} sub={k.sub} color={k.color} Icon={k.Icon}/>))}
      </div>
      {/* Row 1: Project progress + Team attendance (named) */}
      <div style={{display:"grid",gridTemplateColumns:"1.6fr 1fr",gap:12,marginBottom:12}}>
        <Panel title={t("app.project_progress")} action={<span style={{fontSize:11,color:T.t4}}>{t("app.click_for_detail")}</span>}>
          <div style={{padding:"6px 0"}}>
            {ops.projects.map((p,i)=>{
              const isExp=expProj===p.id;
              return(
              <div key={p.id} style={{borderBottom:i<ops.projects.length-1?`1px solid ${T.b1}`:"none"}}>
                <div onClick={()=>setExpProj(isExp?null:p.id)} style={{display:"flex",alignItems:"center",gap:12,padding:"11px 16px",cursor:"pointer",background:isExp?T.bluL:"none",borderLeft:isExp?`3px solid ${T.blu}`:"3px solid transparent"}}
                  onMouseEnter={e=>{if(!isExp)e.currentTarget.style.background=T.surfaceB;}} onMouseLeave={e=>{if(!isExp)e.currentTarget.style.background="none";}}>
                  <svg width={12} height={12} viewBox="0 0 14 14" fill="none" stroke={T.t4} strokeWidth={1.6} style={{flexShrink:0}}><path d={isExp?"M2 5l5 5 5-5":"M5 2l5 5-5 5"}/></svg>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:"flex",alignItems:"center",gap:8}}>
                      <span style={{fontSize:12.5,fontWeight:600,color:isExp?T.blu:T.t1}}>{p.name}</span>
                      {p.delay&&<span style={{fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10,background:T.redL,color:T.red,border:`1px solid ${T.redM}`}}>{p.delay}</span>}
                      {p.issues&&p.issues.length>0&&<span style={{fontSize:9,fontWeight:700,padding:"1px 6px",borderRadius:10,background:T.ambL,color:T.amb}}>{p.issues.length} issue{p.issues.length>1?"s":""}</span>}
                    </div>
                    <div style={{fontSize:10.5,color:T.t4,marginTop:1}}>{t("app.city_tasks_pm_pm", { city: p.city, tasks: p.tasks, pm: p.pm })}</div>
                  </div>
                  <div style={{width:130}}>
                    <div style={{display:"flex",justifyContent:"flex-end",marginBottom:3}}><span style={{fontSize:10,fontWeight:700,color:pColorOf(p.progress)}}>{p.progress}%</span></div>
                    <div style={{height:6,background:T.b1,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:`${p.progress}%`,background:pColorOf(p.progress),borderRadius:3}}/></div>
                  </div>
                </div>
                {isExp&&(
                  <div style={{padding:"12px 16px 16px 31px",background:T.bluL,borderLeft:`3px solid ${T.blu}`}}>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:14}}>
                      {/* Last 7 days */}
                      <div>
                        <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:.4,marginBottom:6}}>{t("app.last_7_days")}</div>
                        {p.recent.length?p.recent.map((r,j)=>(
                          <div key={j} style={{display:"flex",gap:7,alignItems:"flex-start",marginBottom:6}}>
                            <IcChk size={12} color={T.grn} style={{marginTop:1,flexShrink:0}}/>
                            <div><div style={{fontSize:11.5,color:T.t1,fontWeight:500}}>{r.t}</div><div style={{fontSize:9.5,color:T.t4}}>{r.on} · {r.by}</div></div>
                          </div>
                        )):<div style={{fontSize:11,color:T.t4}}>{t("app.koi_recent_task_nahi")}</div>}
                        {/* Next task */}
                        <div style={{marginTop:8,padding:"7px 10px",background:T.surface,borderRadius:7,border:`1px solid ${T.b1}`}}>
                          <div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:.3}}>{t("app.next_task")}</div>
                          <div style={{fontSize:11.5,fontWeight:600,color:T.t1}}>{p.next.t}</div>
                          <div style={{fontSize:9.5,color:T.blu}}>due {p.next.due} · {p.next.by}</div>
                        </div>
                      </div>
                      {/* Pending issues + member + progress + hurdles */}
                      <div>
                        <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:.4,marginBottom:6}}>{t("app.pending_issues")}</div>
                        {p.issues.length?p.issues.map((is,j)=>(
                          <div key={j} style={{padding:"8px 10px",background:T.surface,borderRadius:7,border:`1px solid ${T.b1}`,marginBottom:7}}>
                            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
                              <span style={{fontSize:11.5,fontWeight:600,color:T.t1}}>{is.title}</span>
                              <span style={{fontSize:10,fontWeight:700,color:pColorOf(is.progress)}}>{is.progress}%</span>
                            </div>
                            <div style={{height:4,background:T.b1,borderRadius:2,overflow:"hidden",margin:"4px 0 5px"}}><div style={{height:"100%",width:`${is.progress}%`,background:pColorOf(is.progress),borderRadius:2}}/></div>
                            <div style={{display:"flex",alignItems:"center",gap:5,fontSize:10,color:T.t3}}><IcTeam size={10} color={T.t4}/>{is.member}</div>
                            {is.hurdle&&<div style={{display:"flex",alignItems:"center",gap:5,fontSize:10,color:T.red,marginTop:3}}><IcAlert size={10} color={T.red}/>{is.hurdle}</div>}
                          </div>
                        )):<div style={{fontSize:11,color:T.grn}}>{t("app.no_pending_issues")}</div>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );})}
          </div>
        </Panel>
        <Panel title={t("app.team_attendance_today")} action={<span style={{fontSize:11,fontWeight:700,color:T.grn}}>{att.present}/{att.total} present</span>}>
          <div style={{padding:"12px 14px 6px"}}>
            <div style={{display:"flex",gap:8,marginBottom:12}}>
              {[{l:t("common.present"),v:att.present,c:T.grn},{l:t("common.absent"),v:att.absent,c:T.red},{l:t("app.leave"),v:att.leave,c:T.amb}].map((s,i)=>(
                <div key={i} style={{flex:1,background:`${s.c}10`,border:`1px solid ${s.c}33`,borderRadius:9,padding:"8px 6px",textAlign:"center"}}>
                  <div style={{fontSize:18,fontWeight:800,color:s.c}}>{s.v}</div>
                  <div style={{fontSize:9,color:T.t3,fontWeight:600,textTransform:"uppercase",letterSpacing:.3}}>{s.l}</div>
                </div>
              ))}
            </div>
          </div>
          <div style={{maxHeight:200,overflowY:"auto"}}>
            {ops.team.map((m,i)=>{const s=stMeta[m.status];return(
              <div key={i} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 14px",borderTop:`1px solid ${T.b1}`}}>
                <div style={{width:26,height:26,borderRadius:"50%",background:`${s.c}1A`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,color:s.c,flexShrink:0}}>{m.name[0]}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:11.5,fontWeight:600,color:T.t1}}>{m.name}</div>
                  <div style={{fontSize:10,color:T.t4,display:"flex",alignItems:"center",gap:3}}><IcLoc size={9} color={T.t4}/>{m.loc}</div>
                </div>
                <span style={{fontSize:9.5,fontWeight:700,padding:"2px 8px",borderRadius:12,background:s.bg,color:s.c}}>{s.l}</span>
              </div>
            );})}
          </div>
        </Panel>
      </div>
      {/* Row 2: Procurement pipeline (compact — MR → PO → GRN, numbers only) */}
      <Panel title={t("app.procurement_pipeline")} style={{marginBottom:12}}>
        <div style={{padding:"14px 18px",display:"flex",alignItems:"center",gap:6}}>
          {ops.pipeline.map((s,i)=>(
            <Fragment key={i}>
              <div style={{flex:1,background:`${s.color}0D`,border:`1px solid ${s.color}33`,borderRadius:9,padding:"10px 14px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <div><div style={{fontSize:11.5,fontWeight:600,color:T.t2}}>{s.stage}</div><div style={{fontSize:9.5,color:T.t4}}>{s.sub}</div></div>
                <div style={{fontSize:24,fontWeight:800,color:s.color,lineHeight:1}}>{s.count}</div>
              </div>
              {i<ops.pipeline.length-1&&<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={T.t4} strokeWidth={2} style={{flexShrink:0}}><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
            </Fragment>
          ))}
          <div style={{flexShrink:0,paddingLeft:8,fontSize:10.5,color:T.amb,fontWeight:600,display:"flex",alignItems:"center",gap:4}}><IcWH size={12} color={T.amb}/>{t("app.3_low_stock")}</div>
        </div>
      </Panel>
      {/* Row 3: Site Activity (Pulse) + Pending Approvals */}
      <div style={{display:"grid",gridTemplateColumns:"1.4fr 1fr",gap:12,marginBottom:12}}>
        <Panel title={t("app.site_activity_pulse")} action={<span style={{fontSize:11,color:T.t4}}>{t("app.project_wise_updates")}</span>}>
          <div style={{overflowY:"auto",maxHeight:280}}>
            {ops.siteActivity.map((a,i)=>{const done=a.state==="done";return(
              <div key={a.id} style={{padding:"10px 14px",borderBottom:i<ops.siteActivity.length-1?`1px solid ${T.b1}`:"none",display:"flex",alignItems:"flex-start",gap:10}}>
                <div style={{width:26,height:26,borderRadius:6,background:done?T.grnL:T.bluL,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,marginTop:1}}>
                  {done?<IcChk size={13} color={T.grn}/>:<IcActivity size={13} color={T.blu}/>}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{a.task}</div>
                  <div style={{fontSize:10.5,color:T.t4,marginTop:1}}>{a.project} · {a.time}</div>
                </div>
                <span style={{fontSize:9,fontWeight:700,padding:"1px 7px",borderRadius:10,background:done?T.grnL:T.bluL,color:done?T.grn:T.blu,flexShrink:0}}>{done?"DONE":"ONGOING"}</span>
              </div>
            );})}
          </div>
        </Panel>
        <Panel title={<span>{t("common.pending_approvals")} <span style={{background:T.redL,color:T.red,fontSize:10,fontWeight:700,padding:"1px 7px",borderRadius:20,marginLeft:5,border:`1px solid ${T.redM}`}}>{ops.approvals.length}</span></span>}>
          <div style={{overflowY:"auto",maxHeight:280}}>
            {ops.approvals.map((a,i)=>{const pm=priMeta[a.pri]||priMeta.low;return(
              <div key={a.id} style={{padding:"9px 14px",borderBottom:i<ops.approvals.length-1?`1px solid ${T.b1}`:"none",display:"flex",alignItems:"center",gap:10}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:11.5,fontWeight:600,color:T.t1,marginBottom:1}}>{a.label}</div>
                  <div style={{fontSize:10.5,color:T.t4}}>{a.desc} · {a.time}</div>
                </div>
                <span style={{fontSize:9,fontWeight:700,padding:"1px 7px",borderRadius:10,background:pm.bg,color:pm.c,border:`1px solid ${pm.brd}`,flexShrink:0}}>{pm.l}</span>
              </div>
            );})}
          </div>
        </Panel>
      </div>
      {/* Row 4: Dhyaan chahiye (operational alerts) */}
      <Panel title={t("app.dhyaan_chahiye")} style={{marginBottom:14}}>
        <div style={{padding:"12px 14px",display:"flex",flexDirection:"column",gap:8}}>
          {ops.alerts.map(a=>{const c=a.level==="red"?T.red:T.amb;const bg=a.level==="red"?T.redL:T.ambL;return(
            <div key={a.id} style={{display:"flex",alignItems:"center",gap:10,padding:"9px 13px",background:bg,borderRadius:8,borderLeft:`3px solid ${c}`}}>
              <IcAlert size={14} color={c}/>
              <span style={{fontSize:12,color:T.t2,fontWeight:500}}>{a.msg}</span>
            </div>
          );})}
        </div>
      </Panel>
    </div>
  );
}

// ── REAL-TIME PROJECT FINANCIALS (Finance view toggle, mock vision) ───
// Compact list (like Summary) — small data per row; click to expand full
// financial detail WITH charts. Margin = invoiced − expense; health spots
// under-billing and cost-overrun at a glance.
function RealtimeFinancials({projects}){
  const [exp,setExp]=useState(null);
  const calc=(p)=>{
    const billedPct=p.boq>0?(p.invoiced/p.boq)*100:0;
    const costPct=p.boq>0?(p.expense/p.boq)*100:0;
    const realized=p.invoiced-p.expense;
    const mPct=p.invoiced>0?(realized/p.invoiced)*100:0;
    const health=costPct>p.progress+8?{c:T.red,bg:T.redL,l:t("app.cost_overrun")}
      :p.progress>billedPct+12?{c:T.amb,bg:T.ambL,l:t("app.under_billed")}
      :{c:T.grn,bg:T.grnL,l:t("common.on_track")};
    return {billedPct,costPct,realized,mPct,health};
  };
  const GC="2.2fr 130px 80px 80px 150px 110px 34px";
  const Bar=({label,pct,color})=>(
    <div style={{marginBottom:7}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
        <span style={{fontSize:10.5,color:T.t3}}>{label}</span>
        <span style={{fontSize:10.5,fontWeight:700,color}}>{Math.round(pct)}%</span>
      </div>
      <div style={{height:7,background:T.surface,borderRadius:4,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min(pct,100)}%`,background:color,borderRadius:4}}/></div>
    </div>
  );
  return(
    <div className="gbf-box" style={{overflowX:"auto"}}>
      {/* header */}
      <div className="gbf-head" style={{display:"grid",gridTemplateColumns:GC,padding:"8px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}>
        {["Project","Progress","Billed","Cost","Realized Margin","Health",""].map((h,i)=>(<span key={i} style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".5px",textAlign:i>=1&&i<=3?"center":"left"}}>{h}</span>))}
      </div>
      {projects.map(p=>{
        const c=calc(p); const isExp=exp===p.id;
        // cash position donut: received / outstanding (invoiced−received) / unbilled (boq−invoiced)
        const outstanding=Math.max(0,p.invoiced-p.received);
        const unbilled=Math.max(0,p.boq-p.invoiced);
        const cashSlices=[{label:t("common.received"),value:p.received,color:T.grn},{label:t("app.outstanding"),value:outstanding,color:T.amb},{label:t("common.unbilled"),value:unbilled,color:T.slt}].filter(s=>s.value>0);
        const cmpMax=Math.max(p.invoiced,p.received,p.expense,1);
        return(
          <Fragment key={p.id}>
            <div onClick={()=>setExp(isExp?null:p.id)} style={{display:"grid",gridTemplateColumns:GC,padding:"11px 14px",borderBottom:`1px solid ${isExp?T.bluM:T.b1}`,alignItems:"center",cursor:"pointer",background:isExp?T.bluL:"none",borderLeft:isExp?`3px solid ${T.blu}`:"3px solid transparent"}}
              onMouseEnter={e=>{if(!isExp)e.currentTarget.style.background=T.surfaceB;}} onMouseLeave={e=>{if(!isExp)e.currentTarget.style.background="none";}}>
              <div style={{minWidth:0}}><div style={{fontSize:12.5,fontWeight:600,color:isExp?T.blu:T.t1}}>{p.name}</div><div style={{fontSize:10.5,color:T.t4}}>{t("app.city_boq_fmt", { city: p.city, fmt: fmt(p.boq) })}</div></div>
              <div><div style={{display:"flex",justifyContent:"flex-end",marginBottom:2}}><span style={{fontSize:10,fontWeight:700,color:T.blu}}>{p.progress}%</span></div><div style={{height:5,background:T.b1,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:`${p.progress}%`,background:T.blu,borderRadius:3}}/></div></div>
              <span style={{fontSize:12,fontWeight:700,color:T.pur,textAlign:"center"}}>{Math.round(c.billedPct)}%</span>
              <span style={{fontSize:12,fontWeight:700,color:c.costPct>p.progress+8?T.red:T.amb,textAlign:"center"}}>{Math.round(c.costPct)}%</span>
              <span style={{fontSize:12,fontWeight:700,color:c.realized>=0?T.grn:T.red,textAlign:"center",fontVariantNumeric:"tabular-nums"}}>₹{fmt(c.realized)} ({c.mPct.toFixed(0)}%)</span>
              <span style={{textAlign:"center"}}><span style={{fontSize:9.5,fontWeight:700,padding:"2px 9px",borderRadius:12,background:c.health.bg,color:c.health.c,whiteSpace:"nowrap"}}>{c.health.l}</span></span>
              <span style={{display:"flex",justifyContent:"center"}}><svg width={14} height={14} viewBox="0 0 14 14" fill="none" stroke={T.t4} strokeWidth={1.5}><path d={isExp?"M2 5l5 5 5-5":"M2 9l5-5 5 5"}/></svg></span>
            </div>
            {isExp&&(
              <div style={{padding:"14px 16px",background:T.bluL,borderBottom:`1px solid ${T.b1}`,borderLeft:`3px solid ${T.blu}`,display:"grid",gridTemplateColumns:"1.1fr 0.9fr 1fr",gap:18}}>
                {/* Col 1 — progress vs billed vs cost bars */}
                <div>
                  <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:.4,marginBottom:8}}>{t("app.progress_vs_billing_vs_cost")}</div>
                  <Bar label={t("app.physical_progress")} pct={p.progress} color={T.blu}/>
                  <Bar label={t("app.billed_invoiced")} pct={c.billedPct} color={T.pur}/>
                  <Bar label={t("app.cost_incurred")}     pct={c.costPct} color={c.costPct>p.progress+8?T.red:T.amb}/>
                  {/* compare bars: invoiced / received / expense */}
                  <div style={{marginTop:12}}>
                    <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:.4,marginBottom:8}}>{t("app.invoiced_received_expense")}</div>
                    {[{l:t("app.invoiced"),v:p.invoiced,c:T.blu},{l:t("common.received"),v:p.received,c:T.grn},{l:t("app.expense"),v:p.expense,c:T.amb}].map((b,i)=>(
                      <div key={i} style={{display:"flex",alignItems:"center",gap:8,marginBottom:5}}>
                        <span style={{fontSize:10,color:T.t3,width:60,flexShrink:0}}>{b.l}</span>
                        <div style={{flex:1,height:9,background:T.surface,borderRadius:5,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.round((b.v/cmpMax)*100)}%`,background:b.c,borderRadius:5}}/></div>
                        <span style={{fontSize:10.5,fontWeight:700,color:b.c,width:48,textAlign:"right",flexShrink:0}}>₹{fmt(b.v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {/* Col 2 — cash position donut */}
                <div style={{display:"flex",flexDirection:"column",alignItems:"center"}}>
                  <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:.4,marginBottom:8,alignSelf:"flex-start"}}>{t("app.cash_position")}</div>
                  {cashSlices.length?<><div style={{width:128,height:128}}><EChart option={eDonutMini(cashSlices)} height={128}/></div>
                  <div style={{width:"100%",marginTop:10}}>{cashSlices.map((s,i)=>(<div key={i} style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}><div style={{width:9,height:9,borderRadius:2,background:s.color}}/><span style={{fontSize:10.5,color:T.t3,flex:1}}>{s.label}</span><span style={{fontSize:10.5,fontWeight:700,color:T.t1}}>₹{fmt(s.value)}</span></div>))}</div></>
                  :<div style={{fontSize:11.5,color:T.t4,padding:"30px 0"}}>{t("app.billing_abhi_shuru_nahi_hui")}</div>}
                </div>
                {/* Col 3 — key metrics + next invoice */}
                <div>
                  <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:.4,marginBottom:8}}>{t("app.financials")}</div>
                  {[
                    {l:t("app.invoiced_till_date"),v:`₹${fmt(p.invoiced)}`,c:T.t1},
                    {l:t("common.received"),v:`₹${fmt(p.received)}`,c:T.grn},
                    {l:t("app.expense_till_date"),v:`₹${fmt(p.expense)}`,c:T.amb},
                    {l:t("app.realized_margin"),v:`₹${fmt(c.realized)} (${c.mPct.toFixed(0)}%)`,c:c.realized>=0?T.grn:T.red},
                  ].map((m,i)=>(
                    <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"4px 0",borderBottom:i<3?`1px solid ${T.b1}`:"none"}}>
                      <span style={{fontSize:11,color:T.t3}}>{m.l}</span>
                      <span style={{fontSize:12,fontWeight:700,color:m.c,fontVariantNumeric:"tabular-nums"}}>{m.v}</span>
                    </div>
                  ))}
                  <div style={{marginTop:10,padding:"9px 11px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:8,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                    <div><div style={{fontSize:9.5,color:T.t4,textTransform:"uppercase",letterSpacing:.3}}>{t("app.next_invoice_milestone", { milestone: p.next.milestone })}</div><div style={{fontSize:10.5,color:T.t3}}>due {p.next.due}</div></div>
                    <div style={{fontSize:15,fontWeight:800,color:T.blu}}>₹{fmt(p.next.value)}</div>
                  </div>
                </div>
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

// ── PROJECTS WRAPPER ──────────────────────────────────────────────────
// Parse a notification link into {module, projectId, tab}. Two shapes are
// emitted by the backend today:
//   "/projects/59/estimate"  → project 59, Estimate tab
//   "/projects?id=104"       → project 104, default tab
// Anything else resolves to just its module segment.
function parseNotifLink(link){
  const raw=String(link||"").replace(/^\//,"");
  if(!raw) return null;
  const [path,query]=raw.split("?");
  const parts=path.split("/").filter(Boolean);
  const module=parts[0]; if(!module) return null;
  let projectId=null,tab=null,refId=null,incidentId=null;
  // "?id=<n>" on any other module ("/assets?id=12") → refId, the module
  // decides what to open with it (Assets: that voucher's drawer).
  if(query){ const m=/(?:^|&)id=(\d+)/.exec(query); if(m) refId=parseInt(m[1],10); }
  // Asset gum/kabad report ("/assets?incident=12") — Nuksan tab ka drawer.
  if(query){ const m=/(?:^|&)incident=(\d+)/.exec(query); if(m) incidentId=parseInt(m[1],10); }
  // Store GRN hatane ki ghanti ("/warehouse?grn=13&wh=9&mat=Cement", 13 Oct 2026) —
  // Stock tab, us material ka drawer, khaate me wo GRN line.
  let whLink=null;
  if(module==="warehouse"&&query){
    const q=new URLSearchParams(query);
    const grn=parseInt(q.get("grn"),10);
    if(grn) whLink={grn,wh:q.get("wh")||null,mat:q.get("mat")||""};
  }
  if(module==="projects"){
    if(parts[1]&&/^\d+$/.test(parts[1])){ projectId=parseInt(parts[1],10); tab=parts[2]||null; }
    else if(refId){ projectId=refId; }
  }
  return {module,projectId,tab,refId,incidentId,whLink};
}

function ProjectsWrapper({deepLink,onDeepLinkDone}){
  const [selectedProject,setSelectedProject]=useState(null);
  const [pulseIntent,setPulseIntent]=useState(null);   // { projectId, projectName, task }
  // Project khula = browser Back se wapas list par. Project badalna (switcher)
  // naya kadam nahi — wahi page hai, isliye sirf khule/band par entry.
  const projOpen=!!selectedProject;
  useEffect(()=>{
    if(!projOpen) return;
    return pushBackStep(()=>setSelectedProject(null));
  },[projOpen]);
  // Project switcher inside ProjectDetailPage calls this — we just swap the
  // project object. ProjectDetailPage's `tab` state survives the prop change
  // so the user lands on the same module of the new project.
  const switchProject = (p) => setSelectedProject(p);
  // A notification deep-link ("/projects/59/estimate") arrives as {projectId,tab}.
  // ProjectDetailPage needs a project object, so resolve the name first; if that
  // lookup fails we still open the page with a placeholder rather than dead-end.
  // 19 Dec 2026: pehle yahan cleanup me alive=false hota tha. onDeepLinkDone()
  // deepLink ko turant null kar deta hai → effect dobara chalta → cleanup →
  // jawab aane tak alive=false, aur project khulta hi nahi tha (sirf list dikhti
  // thi) jab tak jawab pehle se cache me na ho. Ab ginti se: sabse naya link hi
  // lagta hai; wrapper hat jaye to koi nahi.
  const dlSeq=useRef(0);
  useEffect(()=>()=>{ dlSeq.current=-1; },[]);
  useEffect(()=>{
    if(!deepLink||!deepLink.projectId) return;
    const my=++dlSeq.current;
    const {projectId,tab}=deepLink;
    if(onDeepLinkDone) onDeepLinkDone();   // consume once, so re-clicks re-fire
    // Project usi shakal me chahiye jaisi list deti hai (mapProject: boq / expense /
    // progress / pm …) — warna header me "₹NaN" / "undefined" aata tha. Pehle list se
    // (wahi aankde jo card par), na mile to akela project.
    (async()=>{
      const mod=await import("./modules/ProjectsModule").catch(()=>null);
      const shape=(raw)=>(raw&&mod&&mod.mapProject)?mod.mapProject(raw):raw;
      let raw=null;
      const list=await api.get("/projects").catch(()=>null);
      if(list&&list.success&&Array.isArray(list.data)) raw=list.data.find(x=>Number(x.id)===Number(projectId))||null;
      if(!raw){ const r=await api.get("/projects/"+projectId).catch(()=>null); raw=(r&&r.success&&r.data)?r.data:null; }
      if(dlSeq.current!==my) return;
      setSelectedProject({...(shape(raw)||{id:projectId,name:"Project"}),id:projectId,initialTab:tab||"overview"});
    })();
  },[deepLink,onDeepLinkDone]);
  // Overview ke "Main task ka haal" ki row → project band, list par Site Pulse
  // us project + task par khulta hai (drawer ProjectsModule me hai).
  if(selectedProject) return <ProjectDetailPage project={selectedProject} onBack={()=>setSelectedProject(null)} onSwitchProject={switchProject}
    onOpenPulse={(x)=>{ setPulseIntent(x); setSelectedProject(null); }}/>;
  return <ProjectsPage onSelectProject={setSelectedProject} pulseIntent={pulseIntent} onPulseIntentDone={()=>setPulseIntent(null)}/>;
}


// ── APP ───────────────────────────────────────────────────────────────
// Public-route gate ALAG component me hai, App se pehle. App ke andar ye
// early returns the aur uske 25 hooks unke BAAD aate the — rules-of-hooks
// violation. Path render ke beech badalta nahi isliye kabhi crash nahi hua,
// par hook-order ka bharosa path par tikana hi galat hai. Gate hook-free
// hai, saare hooks App me hain — dono apne aap me sahi.
export default function AppGate(){
  // Public route — 3D client preview (no login needed)
  // Wrapped in AppErrorBoundary so a failed lazy chunk shows the recover
  // UI instead of a white screen.
  if(window.location.pathname.startsWith("/3d-preview/")){
    return <AppErrorBoundary><Suspense fallback={<ModuleLoader/>}><ClientPreview3D/></Suspense></AppErrorBoundary>;
  }
  // Public route — drawing share link (no login needed)
  if(window.location.pathname.startsWith("/d/")){
    return <AppErrorBoundary><Suspense fallback={<ModuleLoader/>}><PublicDrawingPage/></Suspense></AppErrorBoundary>;
  }
  // Naya deploy aaya to upar patti "Reload karo" (7 Dec 2026, components/UpdateBanner.js)
  return <><UpdateBanner/><App/></>;
}

function App(){

  const [user,setUser]=useState(()=>getUser());
  // Hamesha taaza user — lambe chalne wale timer/effect isi ko padhein (PLT-04)
  const userRef=useRef(user);
  userRef.current=user;
  const [companies,setCompanies]=useState(()=>getCompanies());
  const [switching,setSwitching]=useState(false);
  // Sanchalan Admin (super admin / HQ team): khulte hi SaaS Admin (dropdown khula,
  // Modules band) — baaki sab ke liye Projects.
  const landingNav=(u)=>(u&&(u.role==="super_admin"||u.hq))?"saas":"projects";
  const [nav,setNav]=useState(()=>landingNav(getUser()));
  // Sanchalan Admin sidebar: SaaS Admin ka chuna desk + SaaS Leads ka stage (null = sab).
  // "leads" desk = SaaS Leads module (dashboard ka "aaj ka kaam" bhi wahan bhejta hai).
  const [saasDesk,setSaasDesk]=useState(null);
  const [leadStage,setLeadStage]=useState(null);
  const openSaasDesk=useCallback((id)=>{ if(id==="leads"){ setLeadStage(null); setNav("saas-leads"); return; } setSaasDesk(id); setNav("saas"); },[]);
  const openLeadStage=useCallback((st)=>{ setLeadStage(st); setNav("saas-leads"); },[]);
  // TopBar ka ↻ — badalne par chalu module dobara banta hai (apna data naya mangta hai).
  const [refreshKey,setRefreshKey]=useState(0);
  // Module badalna = ek kadam; browser Back pichhle module par le aata hai.
  // Back se aaya badlav khud naya kadam na bane, isliye navByBack.
  const prevNavRef=useRef(nav);
  const navByBack=useRef(false);
  useEffect(()=>{
    const prev=prevNavRef.current;
    prevNavRef.current=nav;
    if(navByBack.current){ navByBack.current=false; return; }
    if(prev===nav) return;
    pushBackStep(()=>{
      if(prevNavRef.current===prev) return;   // pehle se wahi — re-render nahi hoga, flag latka reh jaata
      navByBack.current=true; setNav(prev);
    });
  },[nav]);
  const [ticketCount,setTicketCount]=useState(0);   // sidebar Sahayak/SaaS badge
  const [flagCount,setFlagCount]=useState(0);        // sidebar Flags badge (naye laal flag)
  const [sahayakNotifCount,setSahayakNotifCount]=useState(0); // advisory Sahayak-stream unread (separate from main bell)
  const [projDeepLink,setProjDeepLink]=useState(null);        // {projectId,tab} from a notification click
  // Which module the user was on when they tapped the floating Sahayak button.
  // Needed because opening Sahayak itself becomes the "current screen" — without
  // this the context would always read "sahayak" instead of where they got stuck.
  const [sahayakFrom,setSahayakFrom]=useState(null);
  // Stable identity — ProjectsWrapper's deep-link effect depends on it.
  const clearProjDeepLink=useCallback(()=>setProjDeepLink(null),[]);
  // Asset voucher id from a notification link — AssetsModule opens its drawer
  // and clears it (same shape as projDeepLink).
  const [assetDeepLink,setAssetDeepLink]=useState(null);
  const clearAssetDeepLink=useCallback(()=>setAssetDeepLink(null),[]);
  // Settings ke "Kholo" card (3 Dec 2026) → module seedha us tab par (openAt). Module chhodte hi khatam.
  const [modGoto,setModGoto]=useState(null);         // { nav, to }
  const openModuleAt=(n,to)=>{ setModGoto({nav:n,to}); setNav(n); };
  useEffect(()=>{ setModGoto(g=>(g&&g.nav!==nav?null:g)); },[nav]);
  const openAt=(n)=>(modGoto&&modGoto.nav===n?modGoto.to:null);
  const [whDeepLink,setWhDeepLink]=useState(null);   // Store GRN hatane ki ghanti (13 Oct 2026)
  const clearWhDeepLink=useCallback(()=>setWhDeepLink(null),[]);
  const [collapsed,setCollapsed]=useState(()=>window.innerWidth<768);
  const [isMobile,setIsMobile]=useState(()=>window.innerWidth<768);
  const [showSearch,setShowSearch]=useState(false);
  const [showCheatsheet,setShowCheatsheet]=useState(false);
  // enabledModules: null=loading, {}=map of key→boolean
  const [enabledModules,setEnabledModules]=useState(null);

  // ── App shell visibility for project pages (sidebar layout mode) ──
  const [inProject,setInProject]=useState(()=>!!window.__gbInProject);
  const [projectLayoutMode,setProjectLayoutMode]=useState(()=>{
    try { return localStorage.getItem("gb_project_layout") || "horizontal"; }
    catch { return "horizontal"; }
  });
  useEffect(()=>{
    const onProjState=()=>setInProject(!!window.__gbInProject);
    const onLayout=(e)=>setProjectLayoutMode(e.detail||"horizontal");
    const onStorage=(e)=>{ if(e.key==="gb_project_layout") setProjectLayoutMode(e.newValue||"horizontal"); };
    window.addEventListener("gb-project-state-change",onProjState);
    window.addEventListener("gb-layout-change",onLayout);
    window.addEventListener("storage",onStorage);
    return()=>{
      window.removeEventListener("gb-project-state-change",onProjState);
      window.removeEventListener("gb-layout-change",onLayout);
      window.removeEventListener("storage",onStorage);
    };
  },[]);
  const hideAppShell = inProject && projectLayoutMode==="sidebar";

  const loggedIn=!!user&&!!getToken();

  // M1: Auto-collapse sidebar on mobile + listen for resize
  useEffect(()=>{
    let timeout;
    const onResize=()=>{
      clearTimeout(timeout);
      timeout=setTimeout(()=>{
        const mobile=window.innerWidth<768;
        setIsMobile(mobile);
        if(mobile) setCollapsed(true);
      },150);
    };
    window.addEventListener("resize",onResize);
    return()=>{window.removeEventListener("resize",onResize);clearTimeout(timeout);};
  },[]);

  // Wake up Railway backend on app load — prevents cold start delay
  useEffect(()=>{
    fetch(API_BASE + "/health").catch(()=>{});
  },[]);
  // Profile rename → update the sidebar immediately. Settings renders without
  // access to setUser, so MyProfile announces the change and we merge it here.
  // The 60s /auth/permissions poll would also correct it, but waiting up to a
  // minute after pressing Save reads as a bug.
  useEffect(()=>{
    const onProfileUpdated=(e)=>{
      const d=(e&&e.detail)||{};
      if(!d.name && !d.company_name) return;
      setUser(u=>{
        const updated={...u,
          ...(d.name?{name:d.name}:{}),
          ...(d.phone!==undefined?{phone:d.phone}:{}),
          ...(d.designation!==undefined?{designation:d.designation}:{}),
          ...(d.company_name?{company_name:d.company_name}:{})};
        try{ localStorage.setItem("gb_user", JSON.stringify(updated)); }catch(_){}
        return updated;
      });
      // The company switcher renders its own list, so rename the active entry
      // there too or the dropdown keeps showing the old name.
      if(d.company_name||d.logo_url!==undefined){
        setCompanies(list=>{
          const next=(list||[]).map(c=>String(c.id)===String(d.company_id)?{...c,...(d.company_name?{name:d.company_name}:{}),...(d.logo_url!==undefined?{logo_url:d.logo_url}:{})}:c);
          try{ localStorage.setItem("gb_companies", JSON.stringify(next)); }catch(_){}
          return next;
        });
      }
    };
    window.addEventListener("sanchalan:profile-updated", onProfileUpdated);
    return ()=>window.removeEventListener("sanchalan:profile-updated", onProfileUpdated);
  },[]);

  // Diagnostic ring buffers (utils/diag.js). Collects console errors, failed
  // API calls and the screens visited — in memory only. Nothing is ever sent
  // unless the user taps "Haan, bhej do" on Sahayak's consent card.
  useEffect(()=>{ initDiag(); },[]);
  useEffect(()=>{ recordScreen(nav); },[nav]);

  // Prefetch: enabledModules aane ke baad, sirf allowed modules (PERF-05)
  useEffect(()=>{
    if(!loggedIn || !enabledModules || user?.role==="hq_staff") return;
    return prefetchModules(user, enabledModules);
  },[loggedIn, enabledModules]);

  // Fetch module access config when logged in
  useEffect(()=>{
    if(!loggedIn){setEnabledModules(null);return;}
    // HQ staff kisi tenant ka ERP nahi kholte — sirf HQ panel (server bhi rokta hai).
    if(userRef.current?.role==="hq_staff"){setEnabledModules({});return;}
    api.get("/settings/modules")
      .then(res=>{
        if(res.success){
          setEnabledModules(toModuleMap(res.data));
        } else {
          setEnabledModules({}); // fallback: show all
        }
      })
      .catch(()=>setEnabledModules({})); // on error: show all
  },[loggedIn]);

  // Auto-refresh module permissions — no logout needed when admin changes role permissions.
  // Runs on app load + whenever the tab/window regains focus (covers mobile app-resume too).
  useEffect(()=>{
    const refreshPerms=async()=>{
      // Platform super_admin is not a tenant — never subject to subscription
      // enforcement. Every other logged-in user (incl. company admin) is
      // checked so a mid-session subscription lapse blocks them here.
      const asked=userRef.current;
      if(!loggedIn||asked?.role==="super_admin") return;
      try{
        const res=await api.get("/auth/permissions");
        if(!res) return;
        // Taaza user ref se, closure se nahi (PLT-04): ye effect sirf
        // [loggedIn, role] par banta hai — same role wali company me switch ke
        // baad closure ka `user` purani company ka rehta tha, aur har 60 s tick
        // uska id/company_id sidebar + localStorage me wapas likh deta tha.
        // Beech me switch ho gaya ho to ye jawab purani company ka hai — chhodo
        // (warna refreshed_token bhi purani company ka token wapas rakh deta).
        const user=userRef.current;
        if(!user||user.id!==asked?.id||user.company_id!==asked?.company_id) return;
        // Subscription lifecycle: company's access lapsed → block this session.
        if(res.subscription_blocked){
          try{ window.alert(res.subscription?.message||"Aapki subscription samaapt ho gayi hai. Access dobara shuru karne ke liye renew karein."); }catch(_){}
          handleLogout();
          return;
        }
        // Live role correction — backend returns the current role from
        // user_companies. If an admin changed this user's role, sync it here
        // so the sidebar + menu gating update without a re-login.
        const liveRole = res.role;
        const roleChanged = liveRole && liveRole !== user?.role;
        // Live project access — re-scope the projects list when an admin
        // changes this user's assignments, without a re-login.
        const liveProjects = Array.isArray(res.projects) ? res.projects : null;
        const projectsChanged = liveProjects &&
          JSON.stringify([...liveProjects].map(String).sort()) !== JSON.stringify([...(user?.projects||[])].map(String).sort());
        // Module-permission refresh: applies to any non-admin role. Recompute
        // "admin" against the live role, not the stale cached one.
        const effectiveRole = liveRole || user?.role;
        const permsChanged = res.module_permissions && effectiveRole!=="admin";
        // Live profile identity — a rename done in Settings > My Profile (here
        // or on another device) otherwise stayed stale in the sidebar until a
        // full page reload, because the cached user is only read at boot.
        const nameChanged = res.name && res.name !== user?.name;
        // Live company identity — a company rename (Settings > Company Profile
        // or the SaaS panel) otherwise left the old name in the sidebar for the
        // whole session, since companies are cached at login too.
        const companyNameChanged = res.company_name && res.company_name !== user?.company_name;
        // Sahayak chalu/band (Roles & Access → Mobile) — admin ne badla to bina re-login.
        const sahayakChanged = typeof res.sahayak_enabled === "boolean" && res.sahayak_enabled !== (user?.sahayak_enabled !== false);
        // Slip padhna (AI) — SaaS panel ka premium switch badla to bina re-login (sirf === true chalu).
        const slipReadChanged = typeof res.slip_read === "boolean" && res.slip_read !== (user?.slip_read === true);
        // Sanchalan HQ ka access (Team me tick badla / member hataya) — bina re-login.
        const hqChanged = res.hq !== undefined && JSON.stringify(res.hq || null) !== JSON.stringify(user?.hq || null);
        if(res.success && (roleChanged || projectsChanged || permsChanged || nameChanged || companyNameChanged || sahayakChanged || slipReadChanged || hqChanged)){
          const updated={...user,
            ...(roleChanged ? { role: liveRole } : {}),
            ...(projectsChanged ? { projects: liveProjects } : {}),
            ...(permsChanged ? { module_permissions: res.module_permissions } : {}),
            ...(nameChanged ? { name: res.name, phone: res.phone, designation: res.designation } : {}),
            ...(companyNameChanged ? { company_name: res.company_name } : {}),
            ...(sahayakChanged ? { sahayak_enabled: res.sahayak_enabled } : {}),
            ...(slipReadChanged ? { slip_read: res.slip_read } : {}),
            ...(hqChanged ? { hq: res.hq || null } : {}),
          };
          setUser(updated);
          try{ localStorage.setItem("gb_user", JSON.stringify(updated)); }catch(_){}
          // Role ya permission badli → "main kya approve kar sakta hoon" bhi
          // badal gaya. Approve buttons isi jawab par dikhte/chhupte hain.
          if(roleChanged||permsChanged) loadApprovalAuthority(true);
        }
        // Rolling refresh: backend re-issues the token once >7d old.
        if(res.refreshed_token){ try{ localStorage.setItem("gb_token", res.refreshed_token); }catch(_){} }
      }catch(_){}
    };
    // Sidebar ticket badge. Rides the SAME timer rather than adding one, but
    // cannot live inside refreshPerms: that function returns early for
    // super_admin, and super_admin is exactly who needs the bug count.
    // Admin-only endpoint, so anyone else is skipped instead of 403-ing.
    const refreshTickets=async()=>{
      if(!loggedIn||!["admin","super_admin"].includes(user?.role)){ setTicketCount(0); return; }
      try{
        const r=await api.get("/support-bot/escalations/unread-count");
        if(r&&r.success) setTicketCount(Number(r.count)||0);
      }catch(_){}
    };
    // Flag Center badge (naye laal flag) — sirf jise Flags ka View ho; baaki skip (403 nahi).
    const refreshFlags=async()=>{
      // Taaza user localStorage se (refreshPerms wahin likhta hai) — tick baad me mile to bhi badge aaye
      let u=user; try{ u=JSON.parse(localStorage.getItem("gb_user")||"null")||user; }catch(_){}
      if(!loggedIn||!navAllowed("flags",u,null)){ setFlagCount(0); return; }
      try{
        const r=await api.get("/flags/summary");
        if(r&&r.success&&r.data) setFlagCount(Number(r.data.new_red)||0);
      }catch(_){}
    };
    window.addEventListener("flags:changed",refreshFlags);
    // Advisory Sahayak-stream count (onboarding nudges + insight digests) — now
    // out of the main bell, surfaced on the Sahayak nav badge instead. All
    // logged-in users (site staff simply get 0).
    // (PERF-08) Ye ginti ab alag poll se nahi aati: NotificationBell ka
    // /notifications/counts ek call me bell + Sahayak dono deta hai aur
    // "sanchalan:notif-counts" event se yahan pahunchta hai (neeche wala effect).
    if(!loggedIn) setSahayakNotifCount(0);
    const tick=()=>{ refreshPerms(); refreshTickets(); refreshFlags(); };
    tick();
    // Page khulte hi approve-authority bhi taaza kar lo — Settings me
    // Approval Flow ke level badle to button turant sahi ho jaye.
    if(loggedIn) loadApprovalAuthority(true);
    // 60s poll (same cadence as the mobile app) — an admin's permission
    // change or a subscription lapse lands without waiting for a refocus.
    // (PERF-08) visiblePoll: chhupe tab me band (raat bhar khula tab ab 0
    // request), focus/wapas aane par turant, aur 10 min se kuch chhua na ho to
    // 5 min ki cadence — kaam karte user ko wahi 60 s wali taazgi.
    const stopPoll=visiblePoll(tick, 60_000, { idleAfter: 10*60_000, idleMs: 5*60_000 });
    return()=>{ stopPoll(); window.removeEventListener("flags:changed",refreshFlags); };
  },[loggedIn,user?.role]);

  // Bell ka /notifications/counts (30 s, sirf jab tab saamne ho) Sahayak badge
  // ki ginti bhi laata hai — alag poll ki jagah (PERF-08).
  useEffect(()=>{
    const onCounts=(e)=>{
      const n=Number(e&&e.detail&&e.detail.sahayak);
      if(Number.isFinite(n)) setSahayakNotifCount(n);
    };
    window.addEventListener("sanchalan:notif-counts", onCounts);
    return()=>window.removeEventListener("sanchalan:notif-counts", onCounts);
  },[]);

  // ── Global keyboard shortcuts ────────────────────────────────────────
  useEffect(()=>{
    const handler=(e)=>{
      const tag=document.activeElement?.tagName;
      const typing=tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT";

      // Ctrl+K → Quick Search (always works)
      if(e.ctrlKey&&e.key==="k"){e.preventDefault();setShowSearch(s=>!s);return;}

      // ? → Cheatsheet (only when not typing)
      if(!typing&&e.key==="?"&&!e.ctrlKey&&!e.altKey){setShowCheatsheet(s=>!s);return;}

      // Escape → close modals first
      if(e.key==="Escape"){
        if(showSearch){setShowSearch(false);return;}
        if(showCheatsheet){setShowCheatsheet(false);return;}
        return;
      }

      // Alt+key nav (only when not typing)
      if(!typing&&e.altKey){
        const map={
          h:"dashboard", j:"projects",  f:"finance",  p:"procurement",
          l:"library",   s:"settings",  c:"crm",      w:"warehouse",
          y:"payroll",   t:"team",      m:"mom",       d:"design",   b:"reports",
        };
        if(map[e.key]){e.preventDefault();setNav(map[e.key]);}
      }
    };
    window.addEventListener("keydown",handler);
    return()=>window.removeEventListener("keydown",handler);
  },[showSearch,showCheatsheet]);
  // Pehle is browser ka push token hatao (utils/push.js) — token abhi hai, server ko
  // bata sakte hain; warna logout ke baad is computer par pichhle user ki
  // notification aati. 3 s se zyada intezaar nahi.
  const handleLogout=async()=>{
    try{ await Promise.race([stopPush(),new Promise(r=>setTimeout(r,3000))]); }catch(_){ /* push na ho to bhi logout */ }
    apiCache.clear();clearApprovalAuthority();resetBackSteps();clearAuth();setUser(null);setCompanies([]);setEnabledModules(null);
  };

  // Notification / alert click → land the user where the thing actually is.
  // A project-scoped link also carries {projectId,tab} so ProjectsWrapper can
  // open that project on that tab instead of the module home.
  const handleNotifNav=(mod,link)=>{
    const parsed=link?parseNotifLink(link):null;
    if(parsed&&parsed.projectId){
      setProjDeepLink({projectId:parsed.projectId,tab:parsed.tab});
      setNav("projects");
      return;
    }
    // Asset voucher notification ("/assets?id=12") → module opens that voucher.
    if(parsed&&parsed.module==="assets"&&parsed.incidentId) setAssetDeepLink({incident:parsed.incidentId});
    else if(parsed&&parsed.module==="assets"&&parsed.refId) setAssetDeepLink(parsed.refId);
    if(parsed&&parsed.whLink) setWhDeepLink(parsed.whLink);
    // TDS / cash limit ki khabar ("/reports?tab=tds&month=2026-11") → wahi report, usi mahine ki (4 Dec 2026).
    const rq=mod==="reports"?new URLSearchParams(String(link||"").split("?")[1]||""):null;
    if(rq&&rq.get("tab")) setModGoto({nav:"reports",to:{tab:rq.get("tab"),month:rq.get("month")||null}});
    // Drawing par mark ki khabar ("/design?drawing=72") → wahi drawing review me (19 Oct 2026).
    const dm=mod==="design"&&/[?&]drawing=(\d+)/.exec(String(link||""));
    if(dm){ try{ sessionStorage.setItem("design_open_drawing",dm[1]); }catch(_){} setTimeout(()=>window.dispatchEvent(new CustomEvent("design:open-id",{detail:dm[1]})),0); }
    if(mod) setNav(mod);
  };

  // PC browser par push (30 Oct 2026, utils/push.js). Notification dabaayi → read +
  // wahi jagah jo ghanti se (handleNotifNav). Tab khula tha aur push aaya → ghanti
  // turant taaza. Ref se — listener ek hi baar lagta hai.
  const notifNavRef=useRef(handleNotifNav); notifNavRef.current=handleNotifNav;
  useEffect(()=>listenPush((n)=>{
    if(!getToken()) return;
    if(n.id) api.post("/notifications/"+n.id+"/read",{}).catch(()=>{});
    const seg=n.link?String(n.link).replace(/^\//,"").split(/[/?]/)[0]:"";
    if(seg) notifNavRef.current(seg,n.link);
  },()=>{ try{ window.dispatchEvent(new Event("sanchalan:push")); }catch(_){} }),[]);
  // Login par (pehle se Allow ho to) is browser ka token server ko; company badle to
  // dobara (token naye user par). Login nahi to pichhla token mita do.
  useEffect(()=>{ if(user) startPush(); else dropStalePush(); },[user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // password = same mobile wale doosre account ka (SEC-09) — server tabhi
  // maangta hai jab is login me us account ka saboot nahi (SWITCH_PROOF_*).
  const handleSwitchCompany=async(companyId,password)=>{
    if(switching||companyId===user?.company_id) return;
    setSwitching(true);
    let askMsg=null;
    try{
      const res=await api.switchCompany(companyId,password);
      if(res.code==="SWITCH_PROOF_REQUIRED"||res.code==="SWITCH_PROOF_WRONG") askMsg=res.message;
      else if(!res.success&&res.message&&window.toast) window.toast.error(res.message);
      if(res.success){
        apiCache.clear();
        resetBackSteps();   // doosri company — purane kadam bekaar
        // Doosri company = doosra workflow aur doosra role. Purana
        // approve-authority jawab yahan se kaam ka nahi raha.
        clearApprovalAuthority();
        setUser(res.user);
        setCompanies(res.companies||[]);
        setEnabledModules(null); // re-fetch
        loadApprovalAuthority(true);
        setNav("dashboard");
        // Re-fetch modules for new company
        // HQ login ke liye tenant modules ki call server par band hai — mat maango.
        if(res.user&&res.user.role==="hq_staff") setEnabledModules({});
        else{
          const modRes=await api.get("/settings/modules");
          if(modRes.success) setEnabledModules(toModuleMap(modRes.data));
          else setEnabledModules({});
        }
      }
    }catch(e){console.error("Switch company error:",e);}
    setSwitching(false);
    if(askMsg&&window.promptAsync){
      const pw=await window.promptAsync({message:askMsg,password:true,okLabel:t("app.switch_karo"),cancelLabel:t("common.cancel")});
      if(pw) handleSwitchCompany(companyId,pw);
    }
  };

  // Sanchalan HQ staff (support / sales team) — tenant ka ERP nahi, poori screen par sirf HQ panel.
  if(user?.role==="hq_staff") return <ToastProvider><ConfirmProvider><PromptProvider><AppErrorBoundary><Suspense fallback={<ModuleLoader/>}><SaaSModule hqStaff onLogout={handleLogout} companies={companies} onSwitchCompany={handleSwitchCompany} switching={switching}/></Suspense></AppErrorBoundary></PromptProvider></ConfirmProvider></ToastProvider>;
  if(!loggedIn) return <ToastProvider><ConfirmProvider><PromptProvider><LoginScreen onLogin={(u,cos)=>{setUser(u);setNav(landingNav(u));setCompanies(cos||getCompanies());clearApprovalAuthority();loadApprovalAuthority(true);}}/></PromptProvider></ConfirmProvider></ToastProvider>;

  const PAGES={
    dashboard:{title:t("common.dashboard"),sub:t("app.company_overview")},
    projects:{title:t("common.projects"),sub:t("app.all_construction_projects")},
    crm:{title:"CRM",sub:t("app.clients_leads")},
    mom:{title:"MOM",sub:t("app.minutes_of_meeting")},
    team:{title:t("app.my_team"),sub:t("app.gantt_timesheets")},
    design:{title:t("common.design"),sub:t("app.drawings_tasks")},
    finance:{title:t("common.finance"),sub:t("app.cash_book_transactions")},
    procurement:{title:t("common.procurement"),sub:t("app.po_rfq_materials")},
    warehouse:{title:t("common.warehouse"),sub:t("app.central_stock")},
    fuel:{title:t("app.fuel"),sub:t("app.diesel_barrel_stock_machine_consumption")},
    machinery:{title:t("app.machinery"),sub:t("app.fleet_health_service_documents_reminders")},
    assets:{title:t("app.assets"),sub:t("app.assets_sub")},
    rmc:{title:t("app.rmc"),sub:t("app.rmc_sub")},
    mapping:{title:t("app.site_mapping"),sub:t("app.site_mapping_sub")},
    township:{title:t("app.township_crm"),sub:t("app.real_estate_projects_sales")},
    payroll:{title:t("common.payroll"),sub:t("app.staff_payments")},
    tenders:{title:t("app.tenders"),sub:t("app.bid_emd_bg_agreement_dlp")},
    reports:{title:t("common.reports"),sub:t("app.all_reports")},
    profit:{title:t("app.profit_dashboard"),sub:t("app.profit_dashboard_sub")},
    library:{title:t("common.library"),sub:t("app.master_data")},
    settings:{title:t("common.settings"),sub:t("app.configuration")},
    profile:{title:t("app.my_profile"),sub:t("app.your_account")},
    saas:{title:t("app.saas_admin"),sub:t("app.platform_management")},
    "saas-leads":{title:t("app.saas_leads"),sub:t("app.sales_pipeline")},
    sahayak:{title:t("app.sahayak_ai"),sub:t("app.aapka_ai_assistant_live_data_ke")},
  };

  // Check if a module is enabled
  const isEnabled=(key)=>{
    if(ALWAYS_ON.includes(key)) return true;
    if(!enabledModules) return true; // still loading — allow access
    return enabledModules[key]!==false;
  };

  // Wrap module component — show disabled screen if turned off
  const guard=(key,name,comp)=>isEnabled(key)?comp:<ModuleDisabled name={name}/>;

  const MODULE_MAP={
    dashboard: <DashboardModule/>,
    projects:  <ProjectsWrapper deepLink={projDeepLink} onDeepLinkDone={clearProjDeepLink}/>,
    finance:   guard("finance",  "Finance",       <FinanceModule/>),
    procurement:guard("procurement","Procurement", <ProcurementModule/>),
    design:    guard("design",   "Design",        <DesignModule/>),
    payroll:   guard("payroll",  "Payroll",        <PayrollModule openAt={openAt("payroll")}/>),
    crm:       guard("crm",      "CRM",            <CRMModule openAt={openAt("crm")} onOpenProject={(pid,tab)=>handleNotifNav("projects","/projects/"+pid+"/"+(tab||"overview"))}/>),
    team:      guard("team",     "My Team",  <TeamScheduleModule/>),
    mom:       guard("mom",      "MOM",            <MOMModule/>),
    library:   guard("library",  "Library",        <MasterLibraryModule openAt={openAt("library")}/>),
    warehouse: guard("warehouse","Warehouse",      <WarehouseModule deepLink={whDeepLink} onDeepLinkDone={clearWhDeepLink}/>),
    fuel:      guard("fuel","Fuel",                <FuelModule/>),
    machinery: guard("machinery","Machinery",      <MachineryModule openAt={openAt("machinery")}/>),
    assets:    guard("assets",   "Assets",         <AssetsModule deepLink={assetDeepLink} onDeepLinkDone={clearAssetDeepLink}/>),
    flags:     <FlagCenterModule onNavigate={handleNotifNav}/>,
    rmc:       guard("rmc",      "Production Plant",      <RMCModule/>),
    mapping:   guard("mapping", "Site Mapping",   <MapLibraryModule/>),
    township:  guard("township", "Township CRM",   <TownshipCRMModule/>),
    reports:   guard("reports",  "Reports",        <ReportsModule openAt={openAt("reports")}/>),
    profit:    guard("profit",   "Profit Dashboard", <ProfitDashboardModule onOpenProject={(pid,tab)=>handleNotifNav("projects","/projects/"+pid+"/"+(tab||"overview"))}/>),
    tenders:   guard("tenders",  "Tenders",        <TendersModule onOpenProject={(pid,tab)=>handleNotifNav("projects","/projects/"+pid+"/"+(tab||"overview"))}/>),
    settings:  <SettingsModule onOpenModule={openModuleAt}/>,
    profile:   <SettingsModule initialSection="profile" onOpenModule={openModuleAt}/>,
    saas:     <SaaSModule desk={saasDesk} onDesk={openSaasDesk} rail={collapsed||isMobile}/>,
    "saas-leads": <SaaSLeadsModule stage={leadStage} onStage={openLeadStage}/>,
    sahayak:  <SahayakModule onNavigate={handleNotifNav} onNotifCount={setSahayakNotifCount} fromScreen={sahayakFrom}/>,
  };

  const page=PAGES[nav]||PAGES.dashboard;

  return(
    <ToastProvider>
    <ConfirmProvider>
    <PromptProvider>
    <div style={{display:"flex",height:"100vh",overflow:"hidden",background:T.bg,fontFamily:"'Segoe UI',system-ui,sans-serif"}}>
      <style>{`
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:4px;height:4px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:#CBD5E0;border-radius:10px}
        select,input{font-family:'Segoe UI',system-ui,sans-serif}
        img{loading:lazy}
        img[loading="lazy"]{content-visibility:auto}
        table{width:100%}
        /* Freeze pane (Excel jaisa) — lambi list me heading line ruki rahe, chaudi table me pehla column bhi.
           .gbf-box   = list ka apna scroll dabba (screen se lamba na ho), heading isi ke upar rukti hai
           .gbf-head  = div-grid list ki heading line (sticky)
           table.gbf  = <table> ki <thead> ruki rahe;  table.gbf-c1 = pehla column bhi ruka rahe
           Khaali background wali heading ke peeche safed, taaki rows aar-paar na dikhein. */
        .gbf-box{overflow:auto!important;max-height:calc(100vh - 150px)}
        .gbf-head{position:sticky!important;top:0;z-index:3}
        table.gbf>thead{position:sticky;top:0;z-index:3;background-color:#fff}
        table.gbf>thead>tr{background-color:inherit}
        table.gbf>thead>tr>th{background-color:inherit}
        table.gbf>thead>tr:last-child>th{box-shadow:inset 0 -1px 0 #E2E8F0}
        table.gbf-c1>tbody>tr{background-color:#fff}
        table.gbf-c1>tbody>tr>td:first-child:not([colspan]),table.gbf-c1>tfoot>tr>td:first-child:not([colspan]){position:sticky;left:0;z-index:2;background-color:inherit;box-shadow:inset -1px 0 0 #E2E8F0}
        table.gbf-c1>thead>tr>th:first-child{position:sticky;left:0;z-index:4;box-shadow:inset -1px -1px 0 #E2E8F0}
        @media print{.gbf-box{max-height:none;overflow:visible!important}.gbf-head,table.gbf>thead{position:static!important}}
        @media(max-width:768px){
          .hide-mobile{display:none!important}
          table{font-size:12px}
          td,th{padding:6px 8px!important}
        }
      `}</style>
      {switching&&<div style={{position:"fixed",inset:0,background:"rgba(15,23,42,0.85)",zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:12}}>
        <div style={{width:32,height:32,border:"3px solid rgba(255,255,255,0.15)",borderTopColor:"#3B82F6",borderRadius:"50%",animation:"spin .7s linear infinite"}}/>
        <div style={{color:"white",fontSize:14,fontWeight:600}}>{t("app.switching_company")}</div>
      </div>}
      {!hideAppShell && !isMobile && <Sidebar active={nav} setActive={setNav} collapsed={collapsed} setCollapsed={setCollapsed} user={user} onLogout={handleLogout} enabledModules={enabledModules} isMobile={isMobile} companies={companies} onSwitchCompany={handleSwitchCompany} ticketCount={ticketCount} sahayakNotifCount={sahayakNotifCount} flagCount={flagCount} saasDesk={saasDesk} onSaasDesk={openSaasDesk} leadStage={leadStage} onLeadStage={openLeadStage}/>}
      <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
        {!hideAppShell && <TopBar title={page.title} sub={page.sub} onNav={setNav} onRefresh={()=>setRefreshKey(k=>k+1)} collapsed={collapsed} setCollapsed={setCollapsed} alertCount={0} user={user} onLogout={handleLogout} onSearch={()=>setShowSearch(true)} onCheatsheet={()=>setShowCheatsheet(true)} onNotificationNav={handleNotifNav} isMobile={isMobile}/>}
        <div style={{flex:1,overflowY:"auto",paddingBottom:isMobile&&!hideAppShell?68:0}}>
          {/* Inner ErrorBoundary: if a single module's chunk fails or
              the module throws on mount, recover the module area only —
              the rest of the app shell (sidebar, top bar) stays usable.
              The outer ErrorBoundary in index.js catches anything that
              escapes this one. */}
          <AppErrorBoundary>
            <Suspense fallback={<ModuleLoader/>}>
              <Fragment key={nav+"-"+refreshKey}>{MODULE_MAP[nav]||<DashboardModule/>}</Fragment>
            </Suspense>
          </AppErrorBoundary>
        </div>
      </div>
      {/* Quick Search Modal */}
      {showSearch&&<QuickSearch canMachinery={navAllowed("machinery",user,enabledModules)} onNavigate={(id)=>{setNav(id);setShowSearch(false);}} onClose={()=>setShowSearch(false)}/>}
      {/* Shortcut Cheatsheet Modal */}
      {showCheatsheet&&<ShortcutCheatsheet onClose={()=>setShowCheatsheet(false)}/>}
      {/* Floating Sahayak AI — reachable from every module without hunting the
          sidebar. Remembers which screen the user came from so the bot can read
          a half-finished question in that module's context. Hidden while
          already inside Sahayak. */}
      {nav!=="sahayak"&&user?.sahayak_enabled!==false&&(
        <SahayakFab onOpen={()=>{setSahayakFrom(nav);setNav("sahayak");}}
          title={t("app.sahayak_ai_kuch_bhi_poochein")}
          colour={T.blu} badge={T.amb} surface={T.surface}
          defaultRight={isMobile?16:22} defaultBottom={isMobile&&!hideAppShell?84:22}/>
      )}
      {/* Mobile bottom navigation bar */}
      {isMobile&&!hideAppShell&&<MobileBottomNav active={nav} setActive={setNav} enabledModules={enabledModules} user={user}/>}
      {/* Background Upload Toast — always visible */}
      <UploadToast/>
      {/* Mahine ke kharche — zimmedaar ko checklist tareekh / nikli tareekh par popup */}
      <ExpenseNudge/>
      <SalaryNudge/>
    </div>
    </PromptProvider>
    </ConfirmProvider>
    </ToastProvider>
  );
}

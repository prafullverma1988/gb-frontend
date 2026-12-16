import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import PickSelect from "../components/PickSelect";
import api, { getWarehouseId, setWarehouseId } from "../config/api";
import SearchSelect from "../components/SearchSelect";
import GrnReceive from "../components/grn/GrnReceive";
import WeighbridgePanel from "../components/grn/WeighbridgePanel";
import DualUnitToggle from "../components/grn/DualUnitToggle";
import { GrnPhotoTiles } from "../components/grn/GrnPhotoBox";
import { loadPhotoPolicy, policyFor, fileInputProps } from "../utils/photoPolicy";
import uploadManager from "../utils/uploadManager";
import { cld } from "../utils/cloudinary";
import { canApproveAction } from "../utils/approvalAuthority";
import { t, Rich } from "../i18n";
import { BackClose } from "../utils/backNav";
import { MaterialLedgerHistory, StockUnitFixModal } from "./WarehouseLedger";
import { AllGodownsView } from "./WarehouseConsolidated";
import { WarehouseGintiTab, DisposalModal, DisposalsPanel } from "./WarehouseGinti";
import { ConversionTab } from "./WarehouseConversion";
import { can, canAny, canEntry } from "../utils/perms";
import { UnitPickOrLock, StockConvLine, cardUnitOptions, useUnitCards, stockQtyOf, factorOf, needsFactor, UnitViewChip } from "../components/UnitConv";
import SiteStockLine, { useSiteStock, siteStockKey } from "../components/SiteStockLine";
import IssueSlipNo, { useIssueSlip } from "../components/IssueSlipNo";
import { receiveWithSiteUnit } from "../utils/siteUnitAsk";
import { darjRowSuffix, darjDetailLine } from "../utils/darjTime";
import { fetchEditMode, editUi, saveWithEditRule } from "../utils/entryEdit";
import ExpenseStockDialog from "./ExpenseStockDialog";

// ── ICONS ──────────────────────────────────────────────────────────────
const Ic=({d,size=18,color="currentColor",sw=1.8,fill="none"})=>(
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>
);
const IcAdd   =(p)=><Ic {...p} d="M12 5v14M5 12h14"/>;
const IcX     =(p)=><Ic {...p} d="M18 6L6 18M6 6l12 12"/>;
const IcChk   =(p)=><Ic {...p} d="M20 6L9 17l-5-5"/>;
const IcSearch=(p)=><Ic {...p} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/>;
const IcAlert =(p)=><Ic {...p} d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/>;
const IcIn    =(p)=><Ic {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>;
const IcOut   =(p)=><Ic {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>;
const IcBox   =(p)=><Ic {...p} d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16zM3.27 6.96L12 12.01l8.73-5.05M12 22.08V12"/>;
const IcTrns  =(p)=><Ic {...p} d="M17 3l4 4-4 4M7 21l-4-4 4-4M21 7H3M21 17H3"/>;
const IcMR    =(p)=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>;
const IcEdit  =(p)=><Ic {...p} d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>;
const IcTrash =(p)=><Ic {...p} d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6"/>;
const IcHist  =(p)=><Ic {...p} d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8M3 3v5h5M12 7v5l3 3"/>;
const IcXc    =(p)=><Ic {...p} d="M15 9l-6 6M9 9l6 6M12 22a10 10 0 110-20 10 10 0 010 20z"/>;

// ── THEME ─────────────────────────────────────────────────────────
const T={
  bg:"#F4F6F9",surface:"#FFFFFF",surfaceB:"#F8F9FB",
  t1:"#111827",t2:"#374151",t3:"#6B7280",t4:"#9CA3AF",
  b1:"#E5E7EB",b2:"#D1D5DB",sb:"#0D1B2A",sbH:"#162032",
  blu:"#2563EB",bluL:"#EFF6FF",bluM:"#BFDBFE",
  grn:"#059669",grnL:"#ECFDF5",grnM:"#A7F3D0",
  amb:"#D97706",ambL:"#FFFBEB",ambM:"#FDE68A",
  red:"#DC2626",redL:"#FEF2F2",redM:"#FECACA",
  slt:"#64748B",sltL:"#F1F5F9",
  pur:"#7C3AED",purL:"#F5F3FF",purM:"#DDD6FE",
  cyn:"#0891B2",cynL:"#E0F2FE",cynM:"#BAE6FD",
};
const fmtN=(n)=>n==null?"-":Number(n).toLocaleString("en-IN",{maximumFractionDigits:2});
const fmt=(n)=>n>=10000000?`${(n/10000000).toFixed(1)}Cr`:n>=100000?`${(n/100000).toFixed(1)}L`:n>=1000?`${(n/1000).toFixed(0)}K`:String(n||0);
const today=()=>new Date().toLocaleDateString('en-CA');
const fmtDate=(d)=>{if(!d)return"—";const dt=new Date(d);return isNaN(dt)?"—":dt.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"});};
// Darj time (26 Oct 2026) — entry kab save hui (created_at, IST). Is module ka apna chhota helper.
const DarjTag=({at,biz})=>{const s=darjRowSuffix(at,biz);return s?<span style={{color:T.t4,fontWeight:400}}>{s}</span>:null;};
const DarjLine=({at,by,style})=>{const s=darjDetailLine(at,by);return s?<div style={{fontSize:11,color:T.t4,...style}}>{s}</div>:null;};

// ── CATALOG ───────────────────────────────────────────────────────
const CATEGORIES=["Cement & Concrete","Steel & Iron","Bricks & Blocks","Sand & Aggregate","Tiles & Flooring","Electrical","Plumbing","Paint & Finishing","Wood & Carpentry","Safety & Tools","Other"];
const UNITS=["Bags","MT","CuM","SqM","SqFt","Nos","Ltrs","Rft","Kg","Box","Set","Bundle","Roll","Pcs"];
const PRIORITIES=["Low","Medium","High"];

const getCategoryEmoji=(cat)=>{
  const map={"Cement & Concrete":"🏗️","Steel & Iron":"🔩","Bricks & Blocks":"🧱","Sand & Aggregate":"⛏️","Tiles & Flooring":"🟦","Electrical":"⚡","Plumbing":"🔧","Paint & Finishing":"🖌️","Wood & Carpentry":"🪵","Safety & Tools":"⛑️"};
  return map[cat]||"📦";
};

// ── LIBRARY → UNITS (10 Oct 2026, D.1) ────────────────────────────
// Unit ki list company ki Library → Units (uom_master) se — pehle upar wali
// likhi UNITS thi, jisme Library ki unit ("Cum", "GD") hoti hi nahi thi.
// Symbol save hota hai, "Kg — Kilogram" dikhta hai. Ek baar laakar sab
// jagah; Library khaali / na aaye to purani UNITS. (ProcurementModule ka
// useLibUnits jaisa — module apne me poora, isliye yahan apni copy.)
let _uomP=null;
const loadUoms=()=>{
  if(!_uomP) _uomP=api.get("/library/uom").then(r=>(r?.success&&Array.isArray(r.data))?r.data:[]).catch(()=>{ _uomP=null; return []; });
  return _uomP;
};
function useLibUnits(){
  const [uoms,setUoms]=useState([]);
  useEffect(()=>{ let alive=true; loadUoms().then(l=>{ if(alive) setUoms(l); }); return ()=>{ alive=false; }; },[]);
  return useMemo(()=>{
    const lib=uoms.map(u=>{
      const sym=String(u.symbol||u.name||"").trim(), nm=String(u.name||"").trim();
      return sym?{value:sym,label:nm&&nm.toLowerCase()!==sym.toLowerCase()?`${sym} — ${nm}`:sym}:null;
    }).filter(Boolean);
    return lib.length?lib:UNITS.map(u=>({value:u,label:u}));
  },[uoms]);
}
// Case / ant ka "s" dekhe bina ek hi unit (Kg = kg, Bag = Bags).
const unitKeyD=(u)=>{ let k=String(u||"").trim().toLowerCase().replace(/\./g,""); if(k.length>3&&k.endsWith("s")&&!k.endsWith("ss")) k=k.slice(0,-1); return k; };
// Stock ke liye "same unit" — server (utils/unitNorm.js) jaise pakke hamnaam bhi
// (No = Nos, M3 = Cum, MT = Ton), warna hint bina wajah dikhta.
const UNIT_SAME={kgs:"kg",kilo:"kg",kilogram:"kg",t:"ton",tons:"ton",tonne:"ton",mt:"ton",mts:"ton",q:"qtl",quintal:"qtl",no:"nos",number:"nos",
  m3:"cum",cbm:"cum",cumt:"cum",cuft:"cft",sft:"sqft",m2:"sqm",sqmt:"sqm",l:"ltr",lt:"ltr",ltrs:"ltr",litre:"ltr",liter:"ltr",boxe:"box"};
const sameStockU=(a,b)=>{ const c=(u)=>{ const k=unitKeyD(u).replace(/\s+/g,""); return UNIT_SAME[k]||k; }; return !!c(a)&&c(a)===c(b); };
// Chuni hui unit (aur material ki Library unit) list me ISI spelling me na ho
// to sabse upar — PickSelect me value na mile to pehla option dikhta aur save
// kuch aur hota ("screen par X, save Y" ki jad yahi thi).
const withUnit=(opts,...vals)=>{
  let out=opts;
  for(const v of vals.slice().reverse()){
    const s=v==null?"":String(v);
    if(!s.trim()||out.some(o=>o.value===s)) continue;
    out=[{value:s,label:s},...out.filter(o=>unitKeyD(o.value)!==unitKeyD(s))];
  }
  return out;
};

// ── UNIT LOCK ─────────────────────────────────────────────────────
// locked = read-only chip (unit saaf dikhe, badal na sake) — stock movement
// (Issue / Transfer / Return) me stock ki unit, Order / Receive me MR ki unit,
// aur stock row edit par. Baaki jagah Library → Units ki list (10 Oct 2026, D).
// title = chip par kis wajah se band hai (default "Stock ki unit").
const UnitLock=({unit,locked,onChange,compact,title})=>{
  const opts=useLibUnits();
  if(locked){
    return (
      <div title={title||t("unit.stock_unit")}
        style={{height:compact?32:38,padding:"0 8px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,display:"flex",alignItems:"center",justifyContent:"center",gap:5,fontSize:12.5,fontWeight:700,color:T.t1,fontFamily:"inherit",cursor:"not-allowed",boxSizing:"border-box"}}>
        <span style={{fontSize:9,opacity:.55}}>🔒</span>
        <span>{unit||"—"}</span>
      </div>
    );
  }
  return (
    <PickSelect value={unit||"Nos"} onChange={e=>onChange(e.target.value)}
      style={{height:compact?32:38,padding:"0 6px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,background:T.surface,fontFamily:"inherit",outline:"none"}}>
      {withUnit(opts,unit||"Nos").map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
    </PickSelect>
  );
};

// ── PRIMITIVES ────────────────────────────────────────────────────
const Pill=({label,c,bg,brd})=>(
  <span style={{display:"inline-block",background:bg,color:c,fontSize:10,fontWeight:600,padding:"2px 8px",borderRadius:20,border:`1px solid ${brd||c+"33"}`,whiteSpace:"nowrap"}}>{label}</span>
);
const PBar=({pct,color,h=5})=>(
  <div style={{height:h,background:T.b1,borderRadius:h,overflow:"hidden"}}>
    <div style={{height:"100%",width:`${Math.min(100,Math.max(0,pct))}%`,background:color,borderRadius:h,transition:"width .5s"}}/>
  </div>
);
const StatCard=({label,value,sub,color,icon:Icon})=>(
  <div style={{padding:"13px 15px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:9,borderTop:`3px solid ${color}`,boxShadow:"0 1px 3px rgba(0,0,0,0.04)",display:"flex",alignItems:"flex-start",gap:12}}>
    <div style={{width:36,height:36,borderRadius:8,background:color+"18",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
      <Icon size={16} color={color}/>
    </div>
    <div style={{flex:1,minWidth:0}}>
      <div style={{fontSize:9.5,color:T.t3,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{label}</div>
      <div style={{fontSize:20,fontWeight:700,color:T.t1,lineHeight:1}}>{value}</div>
      {sub&&<div style={{fontSize:10.5,color:T.t4,marginTop:3}}>{sub}</div>}
    </div>
  </div>
);
const Btn=({children,onClick,c=T.blu,bg,disabled,icon:Icon,size="md",style={}})=>{
  const padY=size==="sm"?6:9;const padX=size==="sm"?12:14;
  const fs=size==="sm"?11.5:12.5;
  return (
    <button onClick={onClick} disabled={disabled}
      style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6,padding:`${padY}px ${padX}px`,borderRadius:7,background:disabled?T.b1:(bg||c),color:disabled?T.t4:"white",fontSize:fs,fontWeight:700,border:"none",cursor:disabled?"not-allowed":"pointer",transition:"opacity .12s",fontFamily:"inherit",...style}}
      onMouseEnter={e=>{if(!disabled)e.currentTarget.style.opacity=".88";}}
      onMouseLeave={e=>{e.currentTarget.style.opacity="1";}}>
      {Icon&&<Icon size={size==="sm"?12:13} color={disabled?T.t4:"white"}/>}
      {children}
    </button>
  );
};
const GhostBtn=({children,onClick,c=T.t3,icon:Icon,style={}})=>(
  <button onClick={onClick}
    style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:5,padding:"7px 11px",borderRadius:7,background:T.surface,border:`1.5px solid ${T.b1}`,color:c,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",...style}}
    onMouseEnter={e=>{e.currentTarget.style.borderColor=c;e.currentTarget.style.background=c+"08";}}
    onMouseLeave={e=>{e.currentTarget.style.borderColor=T.b1;e.currentTarget.style.background=T.surface;}}>
    {Icon&&<Icon size={12} color={c}/>}{children}
  </button>
);
const Field=({label,children,style={}})=>(
  <div style={style}>
    <label style={{fontSize:10,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>{label}</label>
    {children}
  </div>
);
const Input=({value,onChange,placeholder,type="text",accent=T.blu,style={},...rest})=>(
  <input value={value??""} type={type} onChange={onChange} placeholder={placeholder}
    style={{width:"100%",padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",...style}}
    onFocus={e=>e.target.style.borderColor=accent}
    onBlur={e=>e.target.style.borderColor=T.b1}
    {...rest}/>
);
const Empty=({label,sub})=>(
  <div style={{padding:"40px 20px",textAlign:"center",color:T.t4}}>
    <div style={{fontSize:30,marginBottom:6,opacity:.4}}>📦</div>
    <div style={{fontSize:13,color:T.t3,fontWeight:600}}>{label}</div>
    {sub&&<div style={{fontSize:11,marginTop:3}}>{sub}</div>}
  </div>
);

// Kharab / Kabad / Repair me — kaam ke stock (qty) se alag ginti (3 Oct 2026).
// Sirf jo 0 se zyada hai wahi chip; issue in me se nahi hota.
const BucketChips=({m,style={}})=>{
  const list=[
    Number(m.qty_damaged)>0&&[t("warehouse.gt_chip_damaged",{n:fmtN(m.qty_damaged)}),T.amb,T.ambL],
    Number(m.qty_scrap)>0&&[t("warehouse.gt_chip_scrap",{n:fmtN(m.qty_scrap)}),T.slt,T.sltL],
    Number(m.qty_repair)>0&&[t("warehouse.gt_chip_repair",{n:fmtN(m.qty_repair)}),T.pur,T.purL],
  ].filter(Boolean);
  if(!list.length) return null;
  return(
    <span style={{display:"inline-flex",gap:4,flexWrap:"wrap",...style}}>
      {list.map(([l,c,bg])=><span key={l} style={{fontSize:9.5,fontWeight:700,color:c,background:bg,borderRadius:8,padding:"1px 6px",whiteSpace:"nowrap"}}>{l}</span>)}
    </span>
  );
};

// ── MODAL SHELL ───────────────────────────────────────────────────
const ModalShell=({title,sub,onClose,children,width=520,footer})=>(
  <>
    <BackClose onClose={onClose}/>{/* browser Back = band (form bhara ho to poochhe) */}
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:400,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:14,width:`min(${width}px,95vw)`,maxHeight:"92vh",boxShadow:"0 24px 64px rgba(0,0,0,0.25)",zIndex:401,overflow:"hidden",fontFamily:"'Segoe UI',sans-serif",display:"flex",flexDirection:"column"}}>
      <div style={{background:T.sb,padding:"13px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
        <div>
          <div style={{fontSize:14,fontWeight:700,color:"white"}}>{title}</div>
          {sub&&<div style={{fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:1}}>{sub}</div>}
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><IcX size={14}/></button>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"16px 18px"}}>{children}</div>
      {footer&&<div style={{borderTop:`1px solid ${T.b1}`,padding:"10px 18px",background:T.surfaceB,flexShrink:0,display:"flex",gap:8,justifyContent:"flex-end"}}>{footer}</div>}
    </div>
  </>
);

// ── ADD / EDIT MATERIAL MODAL ─────────────────────────────────────
// Naya material → Library se pick karo; unit Library → Units ki list se,
// default material ki Library unit (10 Oct 2026, D — pehle lock thi).
// Edit → unit locked ("Stock ki unit"): stock isi unit me gina gaya hai;
// server bhi stock / entry wali row ki unit badalne nahi deta (STOCK_UNIT_LOCKED).
function MaterialFormModal({material,library=[],onClose,onSaved}){
  const editing=!!material?.id;
  const [f,setF]=useState({
    name:material?.name||"",
    category:material?.category||"Other",
    unit:material?.unit||"Nos",
    qty:material?.qty??0,
    min_qty:material?.minQty??material?.min_qty??0,
    max_qty:material?.maxQty??material?.max_qty??0,
    rate:material?.rate??0,
    // Rack / Jagah zaroori (11 Oct 2026, T) — pehle "Main Godown" pehle se bhara aata tha,
    // isse har item usi jagah par chala jaata. Ab khaali; placeholder me misaal.
    location:material?.location||"",
  });
  // Lazy-load the library list when the parent's `library` prop is empty
  // (e.g. the initial /library/materials call failed during a backend
  // restart). Without this the dropdown shows "No options yet" until the
  // user reloads the whole page.
  const [localLib,setLocalLib]=useState([]);
  useEffect(()=>{
    if (editing && material?.material_master_id) return;
    if (library.length > 0) return;
    let cancelled = false;
    api.get("/library/materials").then(r=>{
      if (cancelled) return;
      if (r?.success && Array.isArray(r.data)) {
        setLocalLib(r.data.map(m=>({
          id: m.id,
          name: m.name,
          unit: m.unit || "Nos",
          category: m.category_name || "",
          rate: Number(m.last_rate || m.base_rate || 0),
        })));
      }
    }).catch(()=>{});
    return () => { cancelled = true; };
  }, [editing, library.length, material?.material_master_id]);
  const effectiveLib = library.length > 0 ? library : localLib;
  // "Library se link karo" (15 Oct 2026) — Store item ka naam Library se alag ho to judta nahi;
  // yahan se Library material chun kar jodo, server naam + category Library jaisi kar deta hai.
  const [linked,setLinked]=useState(material?.material_master_id?{id:material.material_master_id}:null);
  const [linkPick,setLinkPick]=useState(null);
  const [linkTouched,setLinkTouched]=useState(false);
  const [linking,setLinking]=useState(false);
  useEffect(()=>{
    // Sabse milta naam pehle se select: barabar > shuru/andar > bigram milaan (>=0.6)
    if(!editing||linked||linkTouched||linkPick||!effectiveLib.length) return;
    const nz=x=>String(x||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
    const bg=x=>{const o=new Map();for(let i=0;i<x.length-1;i++){const g=x.slice(i,i+2);o.set(g,(o.get(g)||0)+1);}return o;};
    const dice=(a,b)=>{if(a.length<2||b.length<2)return 0;const A=bg(a),B=bg(b);let n=0;A.forEach((c,g)=>{n+=Math.min(c,B.get(g)||0);});return 2*n/(a.length+b.length-2);};
    const me=nz(f.name);
    if(!me) return;
    let best=null,bs=0;
    for(const l of effectiveLib){
      const ln=nz(l.name);
      const sc=ln===me?3:(ln.startsWith(me)||me.startsWith(ln)?2:(ln.includes(me)||me.includes(ln)?1.5:dice(me,ln)));
      if(sc>bs){bs=sc;best=l;}
    }
    if(best&&bs>=0.6) setLinkPick(best.id);
  },[editing,linked,linkTouched,linkPick,effectiveLib,f.name]);
  const doLink=async()=>{
    if(!linkPick||linking) return;
    setLinking(true);
    try{
      const res=await api.post(`/warehouse/materials/${material.id}/link-library`,{material_master_id:Number(linkPick)});
      if(res.success){
        setLinked({id:linkPick,name:res.data?.name});
        setF(p=>({...p,name:res.data?.name||p.name,category:res.data?.category||p.category}));
        onSaved&&onSaved(res.data);
      } else alert(res.message||"Link failed");
    }catch(e){alert(e.message);}
    setLinking(false);
  };
  const [libPick,setLibPick]=useState(null);
  const [saving,setSaving]=useState(false);
  const upd=(k,v)=>setF(p=>({...p,[k]:v}));
  const onLibPick=(v)=>{
    setLibPick(v);
    // SearchSelect normalizes keys to strings; library id is number — compare loosely
    const m=effectiveLib.find(l=>String(l.id)===String(v));
    if(m) setF(p=>({...p,name:m.name,unit:m.unit||"Nos",rate:m.rate||p.rate,category:m.category||p.category}));
  };
  const submit=async()=>{
    if(!f.name.trim()){alert(t("warehouse.material_ka_naam_dalna_padega"));return;}
    // Rack / Jagah khaali nahi (11 Oct 2026, T) — server bhi LOCATION_REQUIRED se rokta hai.
    if(!String(f.location||"").trim()){alert(t("warehouse.location_required"));return;}
    setSaving(true);
    try{
      const body={...f,location:String(f.location).trim(),qty:Number(f.qty)||0,min_qty:Number(f.min_qty)||0,max_qty:Number(f.max_qty)||0,rate:Number(f.rate)||0};
      // Edit par qty nahi bhejte — stock sirf document (GRN / issue / transfer /
      // Ginti / nikasi) se badalta hai; form khulne ke waqt ki purani qty wapas
      // likhna beech ki entry mita deta (server bhi ab qty nahi leta).
      if(editing) delete body.qty;
      // Naya item sirf Library se (15 Oct 2026) — server Library ka id maangta hai.
      else body.material_master_id=libPick?Number(libPick)||libPick:null;
      const res=editing
        ?await api.patch(`/warehouse/materials/${material.id}`,body)
        :await api.post("/warehouse/materials",body);
      if(res.success){onSaved&&onSaved(res.data);onClose();}
      else alert(res.message||"Save failed");
    }catch(e){alert(e.message);}
    setSaving(false);
  };

  const libOpts=effectiveLib.map(m=>({id:m.id,name:`${m.name} · ${m.unit||"Nos"}`}));
  const fromLibrary=editing||!!libPick;
  // Chuni hui unit Library wali se alag ho to halka sa yaad dilao.
  const libUnitOf=!editing&&libPick?(effectiveLib.find(l=>String(l.id)===String(libPick))||{}).unit:null;

  return(
    <ModalShell title={editing?t("master_library.edit_material"):t("warehouse.new_material")}
      sub={editing?material.id||material.name:t("unit.lib_default_hint")}
      onClose={onClose} width={500}
      footer={<>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!f.name.trim()||saving} c={editing?T.blu:T.grn} icon={IcChk}>{saving?t("common.saving"):editing?t("common.save_changes"):t("master_library.add_material")}</Btn>
      </>}>
      {!editing&&(
        <Field label={t("warehouse.pick_from_material_library")} style={{marginBottom:11}}>
          <SearchSelect value={libPick} options={libOpts} onChange={onLibPick} placeholder={t("warehouse.library_se_material_chunein")}/>
          {effectiveLib.length===0&&<div style={{fontSize:10.5,color:T.amb,marginTop:3}}>{t("warehouse.library_khali_hai_library_materials_me")}</div>}
          {fromLibrary&&(
            <div style={{marginTop:6,padding:"6px 10px",background:T.grnL,border:`1px solid ${T.grnM}`,borderRadius:6,fontSize:11.5,color:T.grn,display:"flex",alignItems:"center",gap:5}}>
              <span style={{fontSize:11}}>🔒</span>
              <span style={{fontWeight:700}}>{f.name}</span>
              <span style={{color:T.t4,fontWeight:500,marginLeft:"auto"}}>{t("warehouse.name_locked_from_library")}</span>
            </div>
          )}
        </Field>
      )}
      {/* Edit mode: name is fixed (came from existing wh_materials row) */}
      {editing&&(
        <Field label={t("warehouse.material_name")} style={{marginBottom:11}}>
          <Input value={f.name} disabled
            style={{background:T.surfaceB,color:T.t2,cursor:"not-allowed"}}/>
        </Field>
      )}
      {editing&&(linked?(
        <div style={{marginTop:-4,marginBottom:11,padding:"6px 10px",background:T.grnL,border:`1px solid ${T.grnM}`,borderRadius:6,fontSize:11.5,color:T.grn,fontWeight:700}}>
          {t("warehouse.link_library_linked",{name:linked.name||f.name})}
          <div style={{color:T.t4,fontWeight:500,fontSize:10.5,marginTop:2}}>{t("warehouse.link_library_linked_hint")}</div>
        </div>
      ):(
        <Field label={t("warehouse.link_library_label")} style={{marginBottom:11}}>
          <div style={{display:"flex",gap:8,alignItems:"flex-start"}}>
            <div style={{flex:1}}><SearchSelect value={linkPick} options={libOpts} onChange={v=>{setLinkTouched(true);setLinkPick(v);}} placeholder={t("warehouse.library_se_material_chunein")}/></div>
            <Btn onClick={doLink} disabled={!linkPick||linking} c={T.grn}>{linking?t("common.saving"):t("warehouse.link_library_btn")}</Btn>
          </div>
          <div style={{fontSize:10.5,color:T.t4,marginTop:3}}>{t("warehouse.link_library_hint")}</div>
        </Field>
      ))}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11,marginBottom:11}}>
        <Field label={t("common.category")}>
          <PickSelect value={f.category} onChange={e=>upd("category",e.target.value)} disabled={fromLibrary}
            style={{width:"100%",padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:fromLibrary?T.t2:T.t1,background:fromLibrary?T.surfaceB:T.surface,outline:"none",fontFamily:"inherit",cursor:fromLibrary?"not-allowed":"pointer"}}>
            {CATEGORIES.map(c=><option key={c}>{c}</option>)}
            {fromLibrary&&!CATEGORIES.includes(f.category)&&<option>{f.category}</option>}
          </PickSelect>
        </Field>
        <Field label={<span>{t("common.unit")} {editing?<span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500}}>· {t("unit.stock_unit")}</span>:""}</span>}>
          <UnitLock unit={f.unit} locked={editing} onChange={u=>upd("unit",u)}/>
          {libUnitOf&&unitKeyD(libUnitOf)!==unitKeyD(f.unit)&&(
            <div style={{fontSize:10.5,color:T.t4,marginTop:3}}>{t("unit.lib_hint",{material:f.name,unit:libUnitOf})}</div>
          )}
        </Field>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:11,marginBottom:11}}>
        <Field label={t("warehouse.min_qty")}><Input value={f.min_qty} type="number" onChange={e=>upd("min_qty",e.target.value)}/></Field>
        <Field label={t("warehouse.max_qty")}><Input value={f.max_qty} type="number" onChange={e=>upd("max_qty",e.target.value)}/></Field>
        <Field label={t("warehouse.rate_unit")}><Input value={f.rate} type="number" onChange={e=>upd("rate",e.target.value)}/></Field>
      </div>
      <div style={{display:"grid",gridTemplateColumns:editing?"1fr":"1fr 1fr",gap:11}}>
        {!editing&&(
          <Field label={t("warehouse.opening_qty")}><Input value={f.qty} type="number" onChange={e=>upd("qty",e.target.value)}/></Field>
        )}
        <Field label={<span>{t("warehouse.location")} <span style={{color:T.red}}>*</span></span>}>
          <Input value={f.location} onChange={e=>upd("location",e.target.value)} placeholder={t("warehouse.location_placeholder")}/>
        </Field>
      </div>
    </ModalShell>
  );
}

// ── LINE-ITEM ROW (used by GRN, Issue, MR, Transfer modals) ───────
function LineItemRow({row,idx,stock,onChange,onRemove,mode,canRemove,lockMaterial,cards}){
  // SearchSelect returns string keys; stock may have number ids — compare loosely
  const findStock=(id)=>stock.find(m=>String(m.id)===String(id));
  const matSel=findStock(row.material_id);
  const avail=matSel?Number(matSel.qty)||0:0;
  // Unit card (19 Oct 2026): stock wali row par card ki doosri unit (2 Bundle,
  // 24 Mtr) — server pul se stock ki unit me badalta. MR wali (lockMaterial)
  // line par nahi — wo raasta unit nahi samajhta.
  const stockUnitOf=row._stockUnit||matSel?.unit||null;
  const ucard=cards?cards[String(row.name||"").trim().toLowerCase()]:null;
  const ust=stockUnitOf?{unit:stockUnitOf,card:ucard}:null;
  const unitFree=!lockMaterial&&cardUnitOptions(ust).length>1;
  const sq=ust?stockQtyOf(ust,row.unit||stockUnitOf,row.qty,row.stock_factor):Number(row.qty)||0;
  const overStock=mode==="issue"&&row.qty&&sq!=null&&sq>avail;
  const stockOpts=stock.map(m=>({id:m.id,name:`${m.name} (${m.qty} ${m.unit} avail)`}));

  // Pick material — auto-fills unit + rate
  const onPickMaterial=(v)=>{
    const m=findStock(v);
    // material_id should only be a real wh_materials.id (number).
    // If srcInv item explicitly has material_id field, prefer that (handles unmatched names).
    const matId = m && Object.prototype.hasOwnProperty.call(m,'material_id')
      ? m.material_id
      : (typeof m?.id === 'number' ? m.id : null);
    // _fromStock: row stock se chuni gayi — unit wahi stock wali, band. Pehle
    // lock material_id par tha; project se aayi rows (material_id null) ki unit
    // badal jaati thi aur server ko doosri unit me issue/transfer jaata (10 Oct 2026, D).
    onChange(idx,{material_id:matId,name:m?.name||v,unit:m?.unit||row.unit||"Nos",rate:m?.rate||row.rate||0,_fromStock:!!m,_stockUnit:m?.unit||null,stock_factor:""});
  };

  // Column templates per mode
  const cols = mode==="grn"     ? "2fr 60px 1fr 1fr 1fr 90px 24px"
             : mode==="issue"    ? "2fr 60px 1fr 100px 30px"
             : mode==="transfer" ? "2fr 60px 1fr 100px 90px 24px"
             :                     "2fr 60px 1fr 30px";

  return (
    <>
    <div style={{display:"grid",gridTemplateColumns:cols,gap:6,alignItems:"center",marginBottom:6}}>
      {lockMaterial?(
        // MR-driven flow: material is decided by the parent MR — no change allowed.
        // Show as a non-interactive locked chip so the user sees what's being issued.
        <div title={t("warehouse.mr_me_yahi_material_approve_hua")}
          style={{display:"flex",alignItems:"center",gap:6,padding:"7px 11px",borderRadius:6,background:T.surfaceB,border:`1.5px solid ${T.b1}`,fontFamily:"inherit",minHeight:32}}>
          <span style={{fontSize:11,opacity:.55}}>🔒</span>
          <span style={{fontSize:12.5,fontWeight:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
            {row.name||"—"}
          </span>
          {matSel&&<span style={{fontSize:10,color:T.t4,marginLeft:"auto",whiteSpace:"nowrap"}}>{matSel.qty} avail</span>}
        </div>
      ):mode==="issue"?(
        <SearchSelect compact value={row.material_id} options={stockOpts}
          onChange={onPickMaterial} placeholder={t("warehouse.pick_material_from_stock")}/>
      ):(
        <SearchSelect compact value={row.material_id||row.name} options={stockOpts}
          onChange={onPickMaterial} placeholder={t("warehouse.material_name_pick_or_type")}/>
      )}
      {unitFree?(
        <UnitPickOrLock st={ust} unit={row.unit||stockUnitOf} onChange={u=>onChange(idx,{unit:u,stock_factor:""})}
          style={{height:32,padding:"0 6px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit"}}/>
      ):(
        <UnitLock unit={row.unit||"Nos"} compact
          locked={!!(row._fromStock || row.material_id || row._unitLocked || lockMaterial)}
          onChange={u=>onChange(idx,{unit:u})}/>
      )}
      {mode==="grn"&&(
        <input type="number" value={row.ordered_qty||""} onChange={e=>onChange(idx,{ordered_qty:e.target.value})} placeholder={t("warehouse.ord")}
          style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit"}}/>
      )}
      <input type="number" value={row.qty||row.received_qty||""} onChange={e=>onChange(idx,mode==="grn"?{received_qty:e.target.value}:{qty:e.target.value})}
        placeholder={mode==="grn"?t("warehouse.rcvd"):t("common.qty")}
        style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${overStock?T.red:T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit",color:overStock?T.red:T.t1,background:overStock?T.redL:T.surface}}/>
      {(mode==="grn"||mode==="issue"||mode==="transfer")&&(
        <input type="number" value={row.rate||""} onChange={e=>onChange(idx,{rate:e.target.value})}
          placeholder={mode==="transfer"?t("warehouse.rate_auto"):t("common.rate")}
          title={mode==="transfer"?t("warehouse.last_purchase_rate_auto_filled_edit"):""}
          style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit",background:mode==="transfer"&&row.rate?T.cynL+"66":T.surface}}/>
      )}
      {(mode==="grn"||mode==="transfer")&&(
        <span style={{fontSize:11,color:mode==="transfer"?T.cyn:T.blu,fontWeight:700,textAlign:"right"}}>₹{fmt(Number(row.qty||row.received_qty||0)*Number(row.rate||0))}</span>
      )}
      {canRemove?(
        <button onClick={()=>onRemove(idx)}
          style={{width:24,height:24,border:"none",background:"none",cursor:"pointer",color:T.red,padding:0,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:5}}
          onMouseEnter={e=>e.currentTarget.style.background=T.redL}
          onMouseLeave={e=>e.currentTarget.style.background="none"}>
          <IcTrash size={12}/>
        </button>
      ):<span/>}
    </div>
    {unitFree&&(
      <div style={{margin:"-3px 0 8px 4px"}}>
        <StockConvLine st={ust} unit={row.unit||stockUnitOf} qty={row.qty} factor={row.stock_factor}
          onFactor={v=>onChange(idx,{stock_factor:v})} compact/>
      </div>
    )}
    </>
  );
}
// Unit card ki line ka payload — stock wali unit hi ho to kuch nahi (purana jaisa).
const unitPayloadOf=(it,cards)=>{
  const su=it._stockUnit;
  if(!su||!it.unit||it.unit===su) return {};
  const st={unit:su,card:(cards||{})[String(it.name||"").trim().toLowerCase()]||null};
  const sf=factorOf(st,it.unit,it.qty,it.stock_factor);
  return {unit:it.unit,...(sf?{stock_factor:sf}:{})};
};
const unitMissingIn=(list,cards)=>list.find(it=>it._stockUnit&&it.unit&&it.unit!==it._stockUnit&&Number(it.qty)>0
  &&needsFactor({unit:it._stockUnit,card:(cards||{})[String(it.name||"").trim().toLowerCase()]||null},it.unit,it.qty,it.stock_factor));

// ── NEW GRN MODAL ─────────────────────────────────────────────────
// New GRN modal — TABBED:
//   "Requested by Procurement" + "Direct GRN" → components/grn/GrnReceive.js
//       — wahi form jo site ke GRN (Project → Material) me hai. Pehle godown
//       ka apna alag form tha jisme na photo thi, na billing weight, na
//       challan ki rok; ab dono ek hain, farq sirf godown ka Rate (FIFO).
//   "⚖️ Dharam kata"         → gadi ki tolai (components/grn/WeighbridgePanel.js)
//   "Return from Project"    → record material wapas aaya project se
function NewGRNModal({stock,projects,users,library,warehouseId,warehouseName,onClose,onSaved,onPickMR}){
  const [tab,setTab]=useState("procurement");
  // Vendor ka maal — site wala hi form (components/grn/GrnReceive.js).
  const grnRef=useRef(null);
  const dest={type:"warehouse",warehouseId,warehouseName};
  const meUser=(()=>{ try { return JSON.parse(localStorage.getItem("gb_user"))||{}; } catch { return {}; } })();
  const [orderedCount,setOrderedCount]=useState(0);
  const [grnSaving,setGrnSaving]=useState(false);
  // Photo ki teen tile ab GrnReceive khud rakhta hai (10 Oct 2026, E).

  // Tab 2: return from project state
  const [retF,setRetF]=useState({date:today(),from_project_id:null,remark:""});
  const [retInv,setRetInv]=useState([]);
  const [retInvLoading,setRetInvLoading]=useState(false);
  const [retItems,setRetItems]=useState([{lib_id:null,material_id:null,name:"",unit:"",qty:"",rate:""}]);
  const retCards=useUnitCards(retItems.map(it=>it.name));   // unit card (19 Oct 2026)
  const [retSaving,setRetSaving]=useState(false);

  // Load source project's available inventory when picked
  useEffect(()=>{
    if(!retF.from_project_id){ setRetInv([]); return; }
    setRetInvLoading(true);
    setRetItems([{lib_id:null,material_id:null,name:"",unit:"",qty:"",rate:""}]);
    api.get(`/tasks/project/${retF.from_project_id}/material-ledger`).then(r=>{
      if(r.success){
        const inv=(r.data||[])
          .filter(m=>Number(m.balance||0)>0)
          .map(m=>{
            const whMat=stock.find(s=>s.name?.toLowerCase().trim()===m.material_name?.toLowerCase().trim());
            return {
              id: whMat?.id ?? `name:${(m.material_name||"").toLowerCase().trim()}`,
              name: m.material_name,
              qty: Number(m.balance)||0,
              unit: m.unit||"Nos",
              rate: whMat ? Number(whMat.rate)||0 : 0,
              material_id: whMat?.id || null,
            };
          });
        setRetInv(inv);
      } else setRetInv([]);
      setRetInvLoading(false);
    }).catch(()=>{ setRetInv([]); setRetInvLoading(false); });
  },[retF.from_project_id,stock]);

  const updRetItem=(i,patch)=>{
    setRetItems(p=>p.map((r,j)=>j===i?{...r,...patch}:r));
    const pickedName = patch.name && String(patch.name).trim();
    if(pickedName && !patch.rate){
      api.get(`/warehouse/last-rate?name=${encodeURIComponent(pickedName)}`).then(r=>{
        if(r.success && Number(r.data?.rate) > 0){
          setRetItems(p=>p.map((row,j)=>j===i&&!Number(row.rate)?{...row,rate:r.data.rate}:row));
        }
      }).catch(()=>{});
    }
  };
  const remRetItem=(i)=>setRetItems(p=>p.filter((_,j)=>j!==i));
  const addRetItem=()=>setRetItems(p=>[...p,{lib_id:null,material_id:null,name:"",unit:"",qty:"",rate:""}]);

  const overstockRow=retItems.find(it=>{
    if(!it.qty)return false;
    const inv=retInv.find(s=>String(s.id)===String(it.material_id)||s.name===it.name);
    // Card ki doosri unit (24 Mtr) — stock ki unit me badal kar milao (19 Oct 2026).
    const sq=inv&&it._stockUnit?stockQtyOf({unit:it._stockUnit,card:retCards[String(it.name||"").trim().toLowerCase()]||null},it.unit||it._stockUnit,it.qty,it.stock_factor):Number(it.qty);
    return inv && sq!=null && sq>Number(inv.qty);
  });
  const retValid=retF.from_project_id && !overstockRow && retItems.some(it=>(it.name||it.material_id)&&Number(it.qty)>0);
  const retTotal=retItems.reduce((s,it)=>s+Number(it.qty||0)*Number(it.rate||0),0);
  const fromName=projects.find(p=>p.id===retF.from_project_id)?.name;

  const submitReturn=async()=>{
    const um=unitMissingIn(retItems,retCards);
    if(um){ alert(t("unitcard.need_number",{unit:um.unit})); return; }
    setRetSaving(true);
    const cleanItems=retItems.filter(it=>(it.name||it.material_id)&&Number(it.qty)>0).map(it=>({
      material_id:it.material_id||null,
      name:it.name||(retInv.find(s=>String(s.id)===String(it.material_id))?.name)||"Item",
      unit:it.unit||"Nos",
      qty:Number(it.qty),
      rate:Number(it.rate)||0,
      ...(unitPayloadOf(it,retCards).stock_factor?{stock_factor:unitPayloadOf(it,retCards).stock_factor}:{}),
    }));
    const res=await api.post("/warehouse/returns",{
      date:retF.date,
      from_project_id:retF.from_project_id,
      items:cleanItems,
      remark:retF.remark||null,
    });
    setRetSaving(false);
    if(res.success){onSaved&&onSaved(res.data);onClose();}
    else alert(res.message||"Return save failed");
  };


  const tabs=[
    {id:"procurement",l:t("warehouse.requested_by_procurement"),c:T.pur,count:orderedCount},
    {id:"direct",     l:t("warehouse.direct_grn"),              c:T.blu,count:null},
    {id:"weigh",      l:t("weigh.tab"),                          c:T.amb,count:null},
    {id:"return",     l:t("warehouse.return_from_project"),     c:T.cyn,count:null},
  ];

  return (
    <ModalShell title={t("warehouse.new_grn_material_in")}
      sub={tab==="procurement"?t("warehouse.procurement_ordered_material_ko_receive_karein"):tab==="direct"?t("warehouse.vendor_walk_in_delivery_bina_prior"):tab==="weigh"?t("weigh.modal_sub"):t("warehouse.project_se_wapas_aaya_material_log")}
      onClose={onClose} width={820}
      footer={
        tab==="return"?<>
          <span style={{fontSize:12,color:T.t3,marginRight:"auto"}}>{t("warehouse.total_value")} <b style={{color:T.cyn}}>₹{fmtN(retTotal)}</b></span>
          <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
          <Btn onClick={submitReturn} disabled={!retValid||retSaving} c={T.cyn} icon={IcIn}>{retSaving?t("common.saving"):t("warehouse.save_return")}</Btn>
        </>:tab==="direct"?<>
          <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
          <Btn onClick={async()=>{ const ok=await (grnRef.current&&grnRef.current.submitDirect()); if(ok) onClose(); }} disabled={grnSaving} c={T.grn} icon={IcChk}>{grnSaving?t("common.saving"):t("warehouse.save_direct_grn")}</Btn>
        </>:<GhostBtn onClick={onClose}>{t("common.close")}</GhostBtn>
      }>

      {/* Sub-tabs */}
      <div style={{display:"flex",gap:6,padding:3,background:T.surfaceB,borderRadius:9,border:`1px solid ${T.b1}`,width:"fit-content",marginBottom:14}}>
        {tabs.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            style={{padding:"7px 16px",borderRadius:6,border:"none",background:tab===t.id?t.c:"none",color:tab===t.id?"white":T.t3,fontSize:12,fontWeight:tab===t.id?700:500,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6}}>
            {t.l}
            {t.count>0&&<span style={{background:tab===t.id?"rgba(255,255,255,0.25)":T.b1,color:tab===t.id?"white":T.t3,fontSize:10,fontWeight:800,padding:"1px 7px",borderRadius:10}}>{t.count}</span>}
          </button>
        ))}
      </div>

      {/* Requested by Procurement + Direct GRN — site ke GRN wala hi form.
          Ek hi jagah render taaki tab badalne par bhara hua na mite. */}
      {(tab==="procurement"||tab==="direct")&&(
        <GrnReceive ref={grnRef} mode={tab==="procurement"?"ordered":"direct"} dest={dest}
          meUser={meUser}
          onReceived={(info)=>{ onSaved&&onSaved(info); }}
          onSavingChange={setGrnSaving}
          onOrderedCount={setOrderedCount}/>
      )}
      {tab==="weigh"&&<WeighbridgePanel dest={dest} onChanged={()=>onSaved&&onSaved()}/>}

      {/* TAB 2: Return from Project */}
      {tab==="return"&&(
        <div>
          <div style={{padding:"9px 12px",background:T.cynL,border:`1px solid ${T.cynM}`,borderRadius:7,fontSize:11.5,color:T.cyn,marginBottom:13,lineHeight:1.5}}>
            🔄 <b>{t("warehouse.return_flow")}</b> {t("warehouse.kisi_project_me_extra_unused_material")}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"140px 1fr",gap:11,marginBottom:11}}>
            <Field label={t("common.date")}><Input type="date" value={retF.date} onChange={e=>setRetF(p=>({...p,date:e.target.value}))}/></Field>
            <Field label={t("warehouse.from_project")}>
              <SearchSelect compact value={retF.from_project_id} options={projects}
                onChange={v=>setRetF(p=>({...p,from_project_id:v}))} placeholder={t("warehouse.project_pick_karein")}/>
            </Field>
          </div>
          <Field label={t("common.remark")} style={{marginBottom:13}}>
            <Input value={retF.remark} onChange={e=>setRetF(p=>({...p,remark:e.target.value}))} placeholder={t("warehouse.e_g_surplus_from_foundation_work")}/>
          </Field>

          {!retF.from_project_id&&(
            <div style={{padding:"24px 14px",textAlign:"center",background:T.surfaceB,borderRadius:8,border:`1.5px dashed ${T.b1}`,color:T.t4,fontSize:12,marginBottom:8}}>
             {t("warehouse.from_project_select_karo_uska_available")}
            </div>
          )}
          {retF.from_project_id&&retInvLoading&&(
            <div style={{textAlign:"center",padding:"20px",color:T.t4,fontSize:12}}>{t("common.loading_inventory")}</div>
          )}
          {retF.from_project_id&&!retInvLoading&&retInv.length===0&&(
            <div style={{padding:"24px 14px",textAlign:"center",background:T.ambL,borderRadius:8,border:`1px solid ${T.ambM}`,color:T.amb,fontSize:12,marginBottom:8,fontWeight:600}}>{t("warehouse.fromname_me_koi_available_material_nahi", { fromName })}</div>
          )}
          {retF.from_project_id&&retInv.length>0&&(
            <>
              <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>
               {t("warehouse.items_returning")} <span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500}}>{t("warehouse.fromname_ke_ledger_se", { fromName })}</span>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"2fr 60px 1fr 100px 90px 24px",gap:6,marginBottom:5,fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",padding:"0 4px"}}>
                <span>{t("warehouse.material_avail")}</span><span>{t("common.unit")}</span><span>{t("common.qty")}</span><span>{t("warehouse.rate_u")}</span><span style={{textAlign:"right"}}>{t("fuel.value")}</span><span/>
              </div>
              {retItems.map((row,i)=>(
                <LineItemRow key={i} row={row} idx={i} stock={retInv} onChange={updRetItem} onRemove={remRetItem} mode="transfer" canRemove={retItems.length>1} cards={retCards}/>
              ))}
              <button onClick={addRetItem}
                style={{marginTop:6,padding:"7px 12px",borderRadius:6,border:`1.5px dashed ${T.b2}`,background:"none",color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:5,fontFamily:"inherit"}}>
                <IcAdd size={11}/> {t("procurement.add_row")}
              </button>
              {overstockRow&&(
                <div style={{marginTop:8,padding:"7px 11px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,fontSize:11.5,color:T.red,fontWeight:600}}>
                 {t("warehouse.project_me_itna_available_nahi_hai")}
                </div>
              )}
              <div style={{marginTop:8,fontSize:10.5,color:T.t4,fontStyle:"italic"}}>
               {t("warehouse.save_par_project_ledger_me_debit")}
              </div>
            </>
          )}
        </div>
      )}
    </ModalShell>
  );
}

// ── ISSUE CHALLAN PHOTO ───────────────────────────────────────────
// Lene wale ke sign kiye challan ki photo (photo policy key `wh_issue_challan`,
// Settings → Photo Settings). NewIssueModal aur QuickIssueModal dono me. Upload
// + thumbnail wahi jo GRN photo box (components/grn/GrnPhotoBox.js) me hai:
// uploadManager + fileInputProps. "off" = field chhupa hua, "required" = badge.
function useChallanPol(){
  const [d,setD]=useState(null);
  useEffect(()=>{ loadPhotoPolicy().then(setD); },[]);
  return policyFor(d,"wh_issue_challan");
}
// Challan photo abhi upload ho rahi ho to Save nahi (G review) — warna issue
// bina photo ke ban jaata aur photo chup-chaap kho jaati.
const CHALLAN_FOLDER="gb_buildcon/issue_challan";
const challanUploading=()=>uploadManager.getQueue().some(q=>q.folder===CHALLAN_FOLDER&&(q.status==="queued"||q.status==="uploading"));
function ChallanPhotoField({pol,photos,setPhotos}){
  if(pol.mode==="off") return null;
  const req=pol.mode==="required";
  const cam=pol.source==="camera";
  return (
    <div style={{marginTop:13}}>
      <div style={{fontSize:10.5,fontWeight:700,color:req&&photos.length===0?T.amb:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7,display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
        {t("warehouse.challan_photo")}
        <span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500}}>{t("warehouse.challan_photo_hint")}</span>
        {req&&(
          <span style={{textTransform:"none",letterSpacing:0,fontSize:9.5,fontWeight:700,color:photos.length===0?T.red:T.grn,background:photos.length===0?T.redL:T.grnL,padding:"2px 8px",borderRadius:10,border:`1px solid ${photos.length===0?T.redM:T.grnM}`}}>
            {photos.length===0?t("material.required"):t("material.attached")}
          </span>
        )}
      </div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        {photos.map((url,idx)=>(
          <div key={idx} style={{position:"relative",width:64,height:64,borderRadius:7,overflow:"hidden",border:`1px solid ${T.b1}`}}>
            <img src={cld(url,"thumb")} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>
            <button type="button" onClick={()=>setPhotos(p=>p.filter((_,i)=>i!==idx))}
              style={{position:"absolute",top:3,right:3,width:18,height:18,borderRadius:"50%",background:"rgba(0,0,0,0.65)",color:"white",border:"none",fontSize:10,cursor:"pointer",lineHeight:1,padding:0,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
          </div>
        ))}
        <label style={{width:64,height:64,borderRadius:7,border:`1.5px dashed ${T.b2}`,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexDirection:"column",gap:2}}>
          <span style={{fontSize:18}}>📷</span>
          <span style={{fontSize:10,color:T.t4,fontWeight:600}}>{t("common.add")}</span>
          <input {...fileInputProps({source:cam?"camera":"both"},{multiple:true})} style={{display:"none"}}
            onChange={e=>{
              Array.from(e.target.files||[]).forEach(file=>{
                uploadManager.add({
                  file, folder:CHALLAN_FOLDER,
                  label:t("warehouse.challan_photo_upload_label",{name:file.name}),
                  onDone:(url)=>setPhotos(p=>[...p,url]),
                });
              });
              e.target.value="";
            }}/>
        </label>
      </div>
      {cam&&<div style={{marginTop:5,fontSize:10,color:T.t4}}>{t("material.company_setting_sirf_live_camera_mobile")}</div>}
    </div>
  );
}

// ── NEW ISSUE MODAL ───────────────────────────────────────────────
// NewIssueModal mirrors the Transfer modal:
//   FROM = Warehouse (locked)
//   TO   = Project (picker)
//   Issued To = person (preserved)
// Source debit immediate, dest pending until site Receive (creates GRN at project)
export function NewIssueModal({stock,projects,users,onClose,onSaved,prefill,fromMR}){
  // 26 Oct 2026 (Prafull): "Site ka zimmedar" ZAROORI (MR se issue me bhi); "Le gaya (driver)"
  // = issued_to naam + driver_phone, optional — server driver_name / driver_phone me rakhta hai.
  const [f,setF]=useState({date:today(),project_id:prefill?.project_id||null,issued_to:"",driver_phone:"",remarks:prefill?.remarks||"",custodian_user_id:null,custody_party_id:null,task_id:null,wo_id:null});
  // Hissa B (24 Oct 2026): "Kis task ke liye" (marzi) — chune project ke task.
  const [ptasks,setPtasks]=useState([]);
  useEffect(()=>{
    if(fromMR||!f.project_id){ setPtasks([]); return; }
    api.get("/tasks?project_id="+f.project_id).then(r=>setPtasks(r.success?(r.data||[]).map(x=>({id:x.id,name:x.name||x.title||("#"+x.id)})):[])).catch(()=>setPtasks([]));
    setF(p=>(p.task_id?{...p,task_id:null}:p));
  },[f.project_id,fromMR]);
  // Material Zimmedari (14 Oct 2026) — zimmedar (login user) + subcontractor;
  // subcontractor chuna to zimmedar zaroori (backend bhi rokta hai).
  const [subcons,setSubcons]=useState([]);
  useEffect(()=>{ if(fromMR) return;
    api.get("/finance/parties?type=subcontractor").then(r=>{ if(r.success) setSubcons((r.data||[]).map(p=>({id:p.id,name:p.name}))); }).catch(()=>{});
  },[fromMR]);
  // Phase B (26 Oct 2026): subcon ko diya issue kis Work Order ka — us site par ek hi
  // chalu WO to apne aap, zyada ho to chunna zaroori (RA bill me material katauti isi se).
  const [subWos,setSubWos]=useState([]);
  useEffect(()=>{
    if(fromMR||!f.project_id||!f.custody_party_id){ setSubWos([]); setF(p=>(p.wo_id?{...p,wo_id:null}:p)); return; }
    api.get("/warehouse/subcon-wos?project_id="+f.project_id+"&party_id="+f.custody_party_id).then(r=>{
      const l=r.success?(r.data||[]):[];
      setSubWos(l);
      setF(p=>({...p,wo_id:l.length===1?l[0].id:(l.some(w=>w.id===p.wo_id)?p.wo_id:null)}));
    }).catch(()=>setSubWos([]));
  },[f.project_id,f.custody_party_id,fromMR]);
  const woLabel=(w)=>(w.description||t("warehouse.iswo_wo"))+" (#"+w.id+")"+(w.material_mode==="deduct"?" · "+t("warehouse.iswo_deduct"):"");
  const woMissing=subWos.length>1&&!f.wo_id;
  const initial=()=> (prefill?.items&&prefill.items.length>0)
    ?prefill.items.map(it=>{
      const m=stock.find(s=>s.name?.toLowerCase()===String(it.material_name||it.name||"").toLowerCase());
      return {material_id:m?.id||null,name:m?.name||it.name||it.material_name,unit:m?.unit||it.unit||"Nos",qty:Number(it.qty)||0,rate:m?.rate||0,selected_batches:null,_rateDirty:false};
    })
    :[{material_id:null,name:"",unit:"Nos",qty:"",rate:"",selected_batches:null,_rateDirty:false}];
  const [items,setItems]=useState(initial);
  // Zimmedari kis material ki (16 Dec 2026, Prafull): server har store row par zim_need (1/0) deta hai —
  // "Sirf keemti" me zimmedar tabhi zaroori jab issue me koi keemti material ho. Purana server (zim_need
  // nahi) ya "Har material" → hamesha zaroori (pehle jaisa).
  const keemtiMode=stock.some(s=>s.zim_need===0);
  const keemtiNames=[...new Set(items.map(it=>it.material_id&&stock.find(s=>s.id===it.material_id)).filter(m=>m&&m.zim_need!==0).map(m=>m.name))];
  const zimNeed=!keemtiMode||keemtiNames.length>0;
  const zimMissing=zimNeed&&!f.custodian_user_id;
  const subconNoZim=zimNeed&&!!f.custody_party_id&&!f.custodian_user_id;
  const ucards=useUnitCards(items.map(it=>it.name));   // unit card (19 Oct 2026)
  // D5 (24 Oct 2026): jis site ko de rahe ho, wahan isi material ka abhi ka stock.
  const siteStock=useSiteStock(f.project_id, items.map(it=>it.name));
  const [saving,setSaving]=useState(false);
  const chPol=useChallanPol();
  const [chPhotos,setChPhotos]=useState([]);
  const slip=useIssueSlip({urls:chPhotos});   // chhapi slip ka serial (RKU SL 36)
  // Batch picker — when user clicks "Choose batches" under rate field
  const [batchPickerIdx,setBatchPickerIdx]=useState(null);
  const [batchData,setBatchData]=useState(null); // {batches, fifo_rate, unit}
  // Per-row cached batch data + master fallback for weighted-rate breakdown.
  // Shape: { [rowIdx]: { batches:[...], fifo_rate, master_rate, unit } }
  const [batchesByIdx,setBatchesByIdx]=useState({});

  // Greedy FIFO consumption preview from cached batches.
  // Walks `selected` order if provided, else FIFO. Falls back to master
  // rate for any shortfall. Returns breakdown lines + weighted rate.
  const computeFifoPreview=(rowIdx,qty)=>{
    const want=Number(qty)||0;
    const cache=batchesByIdx[rowIdx];
    if(want<=0||!cache) return null;
    const selected=items[rowIdx]?.selected_batches;
    const orderedBatches = Array.isArray(selected) && selected.length>0
      ? selected.map(id=>cache.batches.find(b=>b.batch_id===id)).filter(Boolean)
      : [...cache.batches]; // already FIFO-ordered from backend
    let remaining=want, totalCost=0;
    const breakdown=[];
    for(const b of orderedBatches){
      if(remaining<=0.0001) break;
      const take=Math.min(remaining,Number(b.available_qty));
      if(take<=0) continue;
      totalCost += take * Number(b.rate||0);
      breakdown.push({grn_no:b.grn_no,take,rate:Number(b.rate||0),cost:take*Number(b.rate||0)});
      remaining -= take;
    }
    let shortfall=0;
    if(remaining>0.0001){
      shortfall=remaining;
      const fb=Number(cache.master_rate||0);
      totalCost += remaining * fb;
      breakdown.push({grn_no:"FALLBACK",take:remaining,rate:fb,cost:remaining*fb});
    }
    return { breakdown, totalCost, weightedRate: want>0?totalCost/want:0, shortfall };
  };

  const upd=(k,v)=>setF(p=>({...p,[k]:v}));
  const updItem=(i,patch)=>{
    // If user typed in the rate field manually, mark _rateDirty so the
    // auto-recomputation doesn't overwrite their value.
    if(Object.prototype.hasOwnProperty.call(patch,"rate")) patch._rateDirty=true;
    setItems(p=>p.map((r,j)=>j===i?{...r,...patch}:r));
    // Material picked? Fetch all batches into cache so weighted-rate
    // preview works without further round-trips on qty changes.
    const pickedName=patch.name&&String(patch.name).trim();
    if(pickedName){
      api.get(`/warehouse/material-batches?name=${encodeURIComponent(pickedName)}`).then(r=>{
        if(r.success){
          setBatchesByIdx(p=>({...p,[i]:r.data}));
          // Auto-fill rate from oldest batch if user hasn't typed one
          if(Number(r.data?.fifo_rate)>0){
            setItems(p=>p.map((row,j)=>j===i&&!row._rateDirty?{...row,rate:r.data.fifo_rate}:row));
          }
        }
      }).catch(()=>{
        // Fallback to last-purchase if batches endpoint fails
        api.get(`/warehouse/last-rate?name=${encodeURIComponent(pickedName)}`).then(r=>{
          if(r.success&&Number(r.data?.rate)>0){
            setItems(p=>p.map((row,j)=>j===i&&!row._rateDirty?{...row,rate:r.data.rate}:row));
          }
        }).catch(()=>{});
      });
    }
  };

  // Prefetch batch data for any row that already has a name but no
  // cached batches yet (covers prefill flows — Issue-against-MR opens
  // with material already populated, but updItem(.name) is never called,
  // so batchesByIdx stays empty and weighted-rate recompute can't run).
  useEffect(()=>{
    items.forEach((row,i)=>{
      const n=String(row.name||"").trim();
      if(!n) return;
      if(batchesByIdx[i]) return;
      api.get(`/warehouse/material-batches?name=${encodeURIComponent(n)}`).then(r=>{
        if(r.success) setBatchesByIdx(p=>({...p,[i]:r.data}));
      }).catch(()=>{});
    });
    // intentionally watching only the material names — fetching once per
    // (idx,name) is enough; further qty edits don't need re-fetches.
  },[items.map(r=>String(r.name||"").trim()).join("~")]);

  // Auto-recompute weighted rate whenever qty or batch-cache changes for
  // any row (unless user has manually overridden the rate field).
  // Prefill rows arrive with rate=master_rate from stock; we clear that
  // and let FIFO compute take over UNLESS the user has touched the field.
  useEffect(()=>{
    setItems(prev=>{
      let changed=false;
      const next=prev.map((row,i)=>{
        if(row._rateDirty) return row;
        const cache=batchesByIdx[i];
        if(!cache||!Number(row.qty)) return row;
        const preview=computeFifoPreview(i,row.qty);
        if(!preview||preview.weightedRate<=0) return row;
        if(Math.abs(Number(row.rate||0)-preview.weightedRate)<0.01) return row;
        changed=true;
        return {...row,rate:Number(preview.weightedRate.toFixed(2))};
      });
      return changed?next:prev;
    });
    // deps are derived from items[] + batchesByIdx — using a serialized
    // signature keeps the effect simple without referencing computeFifoPreview
    // (which itself closes over items + batchesByIdx, would loop forever).
  },[items.map(r=>`${r.material_id}|${r.qty}|${(r.selected_batches||[]).join(",")}`).join("~"),batchesByIdx]);

  // Open batch picker for row idx
  const openBatchPicker=async(idx)=>{
    const row=items[idx];
    if(!row?.name) return;
    setBatchPickerIdx(idx);
    setBatchData({loading:true});
    try{
      const r=await api.get(`/warehouse/material-batches?name=${encodeURIComponent(row.name)}`);
      if(r.success) setBatchData({...r.data,loading:false,selected:row.selected_batches||[]});
      else setBatchData({error:r.message||"Failed",loading:false});
    }catch(e){setBatchData({error:e.message,loading:false});}
  };
  const closeBatchPicker=()=>{setBatchPickerIdx(null);setBatchData(null);};
  const applyBatchSelection=(selectedIds,weightedRate)=>{
    if(batchPickerIdx==null) return;
    setItems(p=>p.map((row,j)=>j===batchPickerIdx?{
      ...row,
      selected_batches:selectedIds.length>0?selectedIds:null,
      rate:weightedRate>0?weightedRate:row.rate,
    }:row));
    closeBatchPicker();
  };
  const remItem=(i)=>setItems(p=>p.filter((_,j)=>j!==i));
  const addItem=()=>setItems(p=>[...p,{material_id:null,name:"",unit:"Nos",qty:"",rate:""}]);

  // (MAT-15) Ek material do line me ho to dono ka JOD stock se milao — pehle
  // har line akeli milti thi, 60 + 60 (stock 60) pass ho jaata tha.
  const wantByMat=items.reduce((acc,it)=>{
    if(it.material_id&&Number(it.qty)>0) acc[it.material_id]=(acc[it.material_id]||0)+Number(it.qty);
    return acc;
  },{});
  const stockErr=items.find(it=>{
    if(!it.material_id||!it.qty)return false;
    const m=stock.find(s=>s.id===it.material_id);
    return m&&wantByMat[it.material_id]>Number(m.qty);
  });
  const valid=!stockErr&&f.project_id&&!zimMissing&&!woMissing&&items.some(it=>it.material_id&&Number(it.qty)>0);
  const total=items.reduce((s,it)=>s+(Number(it.qty)||0)*(Number(it.rate)||0),0);
  const toName=projects.find(p=>p.id===f.project_id)?.name;

  const submit=async()=>{
    if(challanUploading()){ alert(t("warehouse.challan_photo_uploading")); return; }
    if(chPol.mode==="required"&&chPhotos.length===0){ alert(t("warehouse.challan_photo_required")); return; }
    const um=!fromMR&&unitMissingIn(items,ucards);
    if(um){ alert(t("unitcard.need_number",{unit:um.unit})); return; }
    if(zimMissing){ alert(keemtiMode?t("warehouse.isz_err_keemti",{items:keemtiNames.join(", ")}):t("warehouse.isz_err")); return; }
    if(woMissing){ alert(t("warehouse.iswo_err")); return; }
    const drvPh=String(f.driver_phone||"").replace(/[^\d+]/g,"");
    if(drvPh&&!f.issued_to.trim()){ alert(t("warehouse.drv_err_name")); return; }
    setSaving(true);
    try{
      const cleanItems=items.filter(it=>it.material_id&&Number(it.qty)>0).map(it=>({
        material_id:it.material_id,
        qty:Number(it.qty),
        ...(fromMR?{}:unitPayloadOf(it,ucards)),
        rate:Number(it.rate)||0,
        // selected_batches: if user manually picked specific batches via
        // the batch picker, send them so backend consumes in that order
        // instead of strict FIFO. null/undefined = default FIFO.
        selected_batches:Array.isArray(it.selected_batches)&&it.selected_batches.length>0?it.selected_batches:undefined,
      }));
      const url=fromMR?`/warehouse/mr/${fromMR}/issue`:"/warehouse/issues";
      const res=await api.post(url,{...f,driver_name:f.issued_to.trim()||null,driver_phone:drvPh||null,items:cleanItems,slip_no:slip.value,photo_urls:chPhotos.length?chPhotos:null,...(slip.unread?{slip_unread:["issue_slip"]}:{}),...(fromMR?{}:{unit_card:true})});
      if(res.success){onSaved&&onSaved(res.data);onClose();}
      else alert(res.message||"Issue failed");
    }catch(e){alert(e.message);}
    setSaving(false);
  };

  return (
    <ModalShell title={fromMR?`Issue against MR ${fromMR}`:t("warehouse.new_issue_material_out")}
      sub={t("warehouse.warehouse_project_source_debit_turant_dest")}
      onClose={onClose} width={780}
      footer={<>
        <span style={{fontSize:12,color:T.t3,marginRight:"auto"}}>{t("warehouse.total_value")} <b style={{color:T.amb}}>₹{fmtN(total)}</b></span>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!valid||saving} c={T.amb} icon={IcOut}>{saving?t("common.saving"):fromMR?t("warehouse.issue_material"):t("warehouse.save_issue_pending")}</Btn>
      </>}>
      {/* Route card — From locked, To picker */}
      <div style={{padding:"12px 14px",background:`linear-gradient(135deg, ${T.ambL} 0%, ${T.bluL} 100%)`,borderRadius:9,border:`1px solid ${T.ambM}`,marginBottom:13}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:14,alignItems:"center"}}>
          <div>
            <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("common.from")}</div>
            <div style={{display:"flex",alignItems:"center",gap:6,padding:"7px 11px",borderRadius:6,background:T.surfaceB,border:`1.5px solid ${T.b1}`,fontFamily:"inherit"}}>
              <span style={{fontSize:11,opacity:.55}}>🔒</span>
              <span style={{fontSize:13,fontWeight:700,color:T.t1}}>{t("common.warehouse")}</span>
              <span style={{fontSize:10,color:T.t4,marginLeft:"auto"}}>{t("warehouse.central_stock")}</span>
            </div>
            <div style={{fontSize:10.5,color:T.red,marginTop:3,fontWeight:600}}>{t("warehouse.debit_immediate")}</div>
          </div>
          <div style={{color:T.amb,fontSize:24,fontWeight:800}}>→</div>
          <div>
            <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("material_transfer.to_project")}</div>
            {fromMR?(
              // MR-driven flow: project is fixed by the parent MR
              <div title={t("warehouse.mr_me_yahi_project_decide_ho")}
                style={{display:"flex",alignItems:"center",gap:6,padding:"7px 11px",borderRadius:6,background:T.surfaceB,border:`1.5px solid ${T.b1}`,fontFamily:"inherit"}}>
                <span style={{fontSize:11,opacity:.55}}>🔒</span>
                <span style={{fontSize:13,fontWeight:700,color:T.t1}}>
                  {projects.find(p=>String(p.id)===String(f.project_id))?.name||"—"}
                </span>
                <span style={{fontSize:10,color:T.t4,marginLeft:"auto"}}>{t("warehouse.from_mr")}</span>
              </div>
            ):(
              <SearchSelect compact value={f.project_id} options={projects}
                onChange={v=>upd("project_id",v)} placeholder={t("design.project_select_karo")}/>
            )}
            <div style={{fontSize:10.5,color:T.amb,marginTop:3,fontWeight:600}}>{t("warehouse.pending_receive")}</div>
          </div>
        </div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"140px 1fr 1fr",gap:11,marginBottom:13}}>
        <Field label={t("common.date")}><Input type="date" value={f.date} onChange={e=>upd("date",e.target.value)}/></Field>
        <Field label={t("warehouse.drv_title")}>
          <div style={{display:"flex",gap:6}}>
            <div style={{flex:1.4,minWidth:0}}><Input value={f.issued_to} maxLength={100} onChange={e=>upd("issued_to",e.target.value)} placeholder={t("warehouse.drv_name_ph")}/></div>
            <div style={{flex:1,minWidth:0}}><Input type="tel" value={f.driver_phone} onChange={e=>upd("driver_phone",e.target.value)} placeholder={t("warehouse.drv_phone_ph")}/></div>
          </div>
        </Field>
        <Field label={t("common.remarks")}>
          <Input value={f.remarks} onChange={e=>upd("remarks",e.target.value)} placeholder={t("warehouse.e_g_gf_slab_casting")}/>
        </Field>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11,marginBottom:13}}>
          <Field label={t("warehouse.isz_title")+(zimNeed?" *":" — "+t("warehouse.isz_marzi"))}>
            <SearchSelect compact value={f.custodian_user_id} options={users} onChange={v=>upd("custodian_user_id",v)} placeholder={t("custody.zimmedar_ph")}/>
          </Field>
          {!fromMR&&(
          <Field label={t("custody.subcon_optional")}>
            <SearchSelect compact value={f.custody_party_id} options={subcons} onChange={v=>upd("custody_party_id",v)} placeholder={t("custody.subcon_ph")}/>
          </Field>
          )}
          <div style={{gridColumn:"1 / -1",fontSize:11,color:subconNoZim?T.red:T.t4,fontWeight:subconNoZim?700:500,marginTop:-4}}>
            {subconNoZim?t("custody.zimmedar_required"):!keemtiMode?t("warehouse.isz_hint"):zimNeed?t("warehouse.isz_hint_keemti",{items:keemtiNames.join(", ")}):t("warehouse.isz_hint_none")}
          </div>
          {!fromMR&&subWos.length>1&&(
            <Field label={t("warehouse.iswo_title")+" *"} style={{gridColumn:"1 / -1"}}>
              <SearchSelect compact value={f.wo_id} options={subWos.map(w=>({id:w.id,name:woLabel(w)}))} onChange={v=>upd("wo_id",v)} placeholder={t("warehouse.iswo_ph")}/>
              <div style={{fontSize:11,color:woMissing?T.red:T.t4,marginTop:3,fontWeight:woMissing?700:500}}>{t("warehouse.iswo_hint_many")}</div>
            </Field>
          )}
          {!fromMR&&subWos.length===1&&(
            <div style={{gridColumn:"1 / -1",fontSize:11.5,color:T.t2,padding:"6px 10px",borderRadius:6,background:T.surfaceB,border:`1px solid ${T.b1}`}}>
              {t("warehouse.iswo_auto",{wo:woLabel(subWos[0])})}
            </div>
          )}
          {!fromMR&&f.project_id&&ptasks.length>0&&(
            <Field label={t("custody.task_label")} style={{gridColumn:"1 / -1"}}>
              <SearchSelect compact value={f.task_id} options={ptasks} onChange={v=>upd("task_id",v)} placeholder={t("custody.task_ph")}/>
              <div style={{fontSize:11,color:T.t4,marginTop:3}}>{t("custody.task_hint")}</div>
            </Field>
          )}
      </div>
      {toName&&(
        <div style={{padding:"7px 11px",borderRadius:6,background:T.bluL,border:`1px solid ${T.bluM}`,fontSize:11.5,color:T.blu,marginBottom:13,lineHeight:1.5}}>
         {t("warehouse.warehouse_stock_turant_minus_hoga")} <b>{toName}</b> {t("warehouse.me_material_physically_pohonchne_par_site")}
        </div>
      )}

      <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>{t("common.items")} <span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500}}>{t("warehouse.warehouse_stock_se")}</span></div>
      <div style={{display:"grid",gridTemplateColumns:"2fr 60px 1fr 100px 90px 24px",gap:6,marginBottom:5,fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",padding:"0 4px"}}>
        <span>{t("warehouse.material_from_stock")}</span><span>{t("common.unit")}</span><span>{t("common.qty")}</span><span>{t("warehouse.rate_u")}</span><span style={{textAlign:"right"}}>{t("fuel.value")}</span><span/>
      </div>
      {items.map((row,i)=>{
        const preview=row.name&&Number(row.qty)>0?computeFifoPreview(i,row.qty):null;
        const usingFifo=preview&&preview.breakdown.length>1;
        return (
        <div key={i}>
          <LineItemRow row={row} idx={i} stock={stock} onChange={updItem} onRemove={remItem} cards={ucards}
            mode="transfer"
            canRemove={!fromMR && items.length>1}
            lockMaterial={!!fromMR}/>
          {f.project_id&&row.name&&<SiteStockLine info={siteStock.get(siteStockKey(row.name))} unit={row.unit} style={{paddingLeft:4}}/>}
          {row.name && (
            <div style={{display:"flex",alignItems:"center",gap:8,marginTop:-2,marginBottom:preview?2:6,paddingLeft:"calc(40% + 60px + 1fr + 6px)",fontSize:10.5,flexWrap:"wrap"}}>
              <button onClick={()=>openBatchPicker(i)}
                title={t("warehouse.manual_stock_batch_selection_override_fifo")}
                style={{background:row.selected_batches?T.purL:"none",color:row.selected_batches?T.pur:T.blu,border:`1px solid ${row.selected_batches?T.pur+"66":T.bluM}`,padding:"2px 9px",borderRadius:14,fontSize:10.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"inline-flex",alignItems:"center",gap:4}}>
                🗂 {row.selected_batches?`${row.selected_batches.length} batch picked`:t("warehouse.choose_batches")}
              </button>
              {row.selected_batches&&(
                <button onClick={()=>updItem(i,{selected_batches:null})}
                  style={{background:"none",color:T.t4,border:"none",fontSize:10,cursor:"pointer",fontFamily:"inherit",textDecoration:"underline"}}>
                 {t("warehouse.reset_to_fifo")}
                </button>
              )}
              {row._rateDirty&&preview&&(
                <button onClick={()=>setItems(p=>p.map((r,j)=>j===i?{...r,_rateDirty:false,rate:Number(preview.weightedRate.toFixed(2))}:r))}
                  title={t("warehouse.user_edited_rate_ko_clear_karke")}
                  style={{background:"none",color:T.amb,border:`1px solid ${T.ambM}`,padding:"2px 8px",borderRadius:14,fontSize:10,cursor:"pointer",fontFamily:"inherit",fontWeight:600}}>
                 {t("warehouse.reset_to_fifo_rate")}
                </button>
              )}
            </div>
          )}
          {/* FIFO breakdown — surfaces when qty spans multiple batches so
              the user sees exactly how the weighted rate was derived. */}
          {usingFifo&&(
            <div style={{margin:"2px 0 8px",marginLeft:"calc(40% + 60px + 1fr + 6px)",padding:"7px 10px",borderRadius:6,background:T.cynL+"55",border:`1px solid ${T.cynM||"#A7F3D0"}`,fontSize:10.5,color:T.t2,lineHeight:1.6}}>
              <div style={{fontWeight:700,color:T.cyn,marginBottom:3}}>{t("warehouse.fifo_breakdown_qty_qty_unit_spans", { qty: row.qty, unit: row.unit, preview: preview.breakdown.length, preview2: preview.breakdown.length>1?"es":"" })}</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:3}}>
                {preview.breakdown.map((b,k)=>(
                  <span key={k} style={{background:"white",border:`1px solid ${b.grn_no==="FALLBACK"?T.ambM:T.b1}`,borderRadius:14,padding:"2px 9px",fontSize:10.5,fontWeight:600,color:b.grn_no==="FALLBACK"?T.amb:T.t2}}>
                    {b.grn_no==="FALLBACK"?t("warehouse.master_fallback"):<span style={{color:T.blu,fontFamily:"monospace"}}>{b.grn_no}</span>} · {b.take} @ ₹{fmtN(b.rate)} = ₹{fmtN(b.cost)}
                  </span>
                ))}
              </div>
              <div style={{fontSize:10.5,color:T.t3}}><Rich k="warehouse.weighted_avg_fmtn_unit_vtotal_cost" params={{ fmtN: fmtN(preview.weightedRate), unit: row.unit, v: " · ", fmtN2: fmtN(preview.totalCost) }} />{preview.shortfall>0&&<span style={{color:T.amb,marginLeft:8,fontWeight:600}}>{t("warehouse.shortfall_unit_master_rate_se_cover", { shortfall: preview.shortfall, unit: row.unit })}</span>}
              </div>
            </div>
          )}
        </div>
        );
      })}
      {stockErr&&<div style={{marginTop:5,padding:"7px 11px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,fontSize:11.5,color:T.red,fontWeight:600}}>{t("warehouse.stock_se_zyada_qty_kisi_item")}</div>}
      {!fromMR&&(
        <button onClick={addItem}
          style={{marginTop:6,padding:"7px 12px",borderRadius:6,border:`1.5px dashed ${T.b2}`,background:"none",color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:5,fontFamily:"inherit"}}>
          <IcAdd size={11}/> {t("procurement.add_row")}
        </button>
      )}
      <div style={{marginTop:8,fontSize:10.5,color:T.t4,fontStyle:"italic"}}>
        {fromMR
          ? t("warehouse.project_material_mr_me_decide_ho")
          : t("warehouse.rate_auto_fill_fifo_oldest_batch")}
      </div>
      <ChallanPhotoField pol={chPol} photos={chPhotos} setPhotos={setChPhotos}/>
      <IssueSlipNo s={slip} style={{marginTop:13}}/>
      {batchPickerIdx!=null&&(
        <BatchPickerPanel data={batchData} onClose={closeBatchPicker} onApply={applyBatchSelection}
          requestedQty={Number(items[batchPickerIdx]?.qty)||0}
          materialName={items[batchPickerIdx]?.name||""}/>
      )}
    </ModalShell>
  );
}

// ── BATCH PICKER PANEL ────────────────────────────────────────────
// Manual override of FIFO — shows all available wh_grn_items batches
// for a material, lets the user tick which ones to consume (and in
// what order). Computes weighted rate based on selection.
function BatchPickerPanel({data,onClose,onApply,requestedQty,materialName}){
  const [selected,setSelected]=useState([]); // ordered list of batch_ids
  useEffect(()=>{
    if(data&&!data.loading&&!data.error&&data.selected) setSelected(data.selected);
  },[data]);

  if(!data) return null;
  const batches=data.batches||[];

  const toggle=(batchId)=>{
    setSelected(p=>p.includes(batchId)?p.filter(id=>id!==batchId):[...p,batchId]);
  };

  // Compute the active consumption plan:
  //   - selected.length > 0 → manual order (whatever user ticked)
  //   - else                → default FIFO (already date-sorted from backend)
  // Walk the order, greedily take min(remaining, avail) from each batch.
  const isManual = selected.length > 0;
  const consumeOrder = isManual
    ? selected.map(id => batches.find(b => b.batch_id === id)).filter(Boolean)
    : [...batches]; // FIFO default
  let remaining = requestedQty, totalCost = 0;
  const planMap = {}; // batch_id → { take, rate, cost, order }
  let posCounter = 0;
  for (const b of consumeOrder) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, b.available_qty);
    if (take <= 0) continue;
    posCounter += 1;
    planMap[b.batch_id] = { take, rate: b.rate, cost: take * b.rate, order: posCounter };
    totalCost += take * b.rate;
    remaining -= take;
  }
  const weightedRate = requestedQty > 0 ? totalCost / requestedQty : 0;
  const totalConsumed = requestedQty - Math.max(remaining, 0);
  const insufficient = requestedQty > 0 && remaining > 0.0001;

  return (
    <>
      <BackClose onClose={onClose}/>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:600,backdropFilter:"blur(2px)"}}/>
      <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:11,boxShadow:"0 24px 64px rgba(0,0,0,0.22)",zIndex:601,width:680,maxHeight:"85vh",display:"flex",flexDirection:"column",overflow:"hidden",fontFamily:"inherit"}}>
        <div style={{padding:"12px 16px",background:T.sb,color:"white",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div>
            <div style={{fontSize:13.5,fontWeight:700}}>{t("warehouse.choose_stock_batches_materialname", { materialName })}</div>
            <div style={{fontSize:10.5,opacity:.7,marginTop:1}}>{t("warehouse.manual_override_of_fifo_tick_in")}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,.6)",fontSize:20,lineHeight:1}}>×</button>
        </div>
        <div style={{flex:1,overflowY:"auto",padding:"12px 16px"}}>
          {data.loading?<div style={{textAlign:"center",padding:30,color:T.t4,fontSize:13}}>{t("warehouse.loading_batches")}</div>
          :data.error?<div style={{padding:"9px 12px",background:T.redL,color:T.red,borderRadius:6,fontSize:12}}>{data.error}</div>
          :batches.length===0?<div style={{textAlign:"center",padding:30,color:T.t4,fontSize:12.5}}>{t("warehouse.koi_batch_nahi_mila_material_legacy")}</div>
          :(
            <>
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"30px 90px 100px 1fr 70px 75px 75px 100px",gap:6,padding:"6px 10px",background:T.surfaceB,borderRadius:6,border:`1px solid ${T.b1}`,marginBottom:6}}>
                {["#","GRN","Date","Vendor / Source","Avail","Rate","Order","FIFO Take"].map((h,i)=><span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px"}}>{h}</span>)}
              </div>
              {batches.map(b=>{
                const manualOrder=selected.indexOf(b.batch_id);
                const isManualPicked=manualOrder>=0;
                const plan=planMap[b.batch_id]; // active plan (manual or FIFO default)
                const isInPlan=!!plan;
                // Visual states:
                //   isManualPicked → bold purple border (user explicitly ticked)
                //   isInPlan + !isManual → cyan tint (default FIFO will use this)
                //   neither → plain
                const borderC=isManualPicked?T.pur:(isInPlan?T.cyn:T.b1);
                const bgC=isManualPicked?T.purL+"66":(isInPlan?T.cynL+"55":T.surface);
                return(
                  <label key={b.batch_id}
                    style={{display:"grid",gridTemplateColumns:"30px 90px 100px 1fr 70px 75px 75px 100px",gap:6,padding:"8px 10px",borderRadius:6,border:`1.5px solid ${borderC}`,background:bgC,marginBottom:5,alignItems:"center",cursor:"pointer",transition:"background .1s"}}>
                    <input type="checkbox" checked={isManualPicked} onChange={()=>toggle(b.batch_id)}
                      style={{width:14,height:14,cursor:"pointer",accentColor:T.pur}}/>
                    <span style={{fontSize:11,color:T.blu,fontWeight:700,fontFamily:"monospace"}}>{b.grn_no}</span>
                    <span style={{fontSize:11,color:T.t3}}>{b.date?new Date(b.date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"—"}</span>
                    <div style={{minWidth:0}}>
                      <div style={{fontSize:11.5,color:T.t1,fontWeight:600,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{b.vendor}</div>
                      <div style={{fontSize:10,color:T.t4}}>{b.source}{b.remark?" · "+b.remark.substring(0,30):""}</div>
                    </div>
                    <span style={{fontSize:12,color:T.t1,fontWeight:600,textAlign:"right"}}>{b.available_qty} {b.unit}</span>
                    <span style={{fontSize:12,color:T.cyn,fontWeight:700,textAlign:"right"}}>₹{fmtN(b.rate)}</span>
                    {isManualPicked
                      ? <span style={{fontSize:11,fontWeight:700,color:T.pur,background:"white",border:`1px solid ${T.pur}55`,borderRadius:20,padding:"2px 6px",textAlign:"center"}}>#{manualOrder+1}</span>
                      : <span/>}
                    {isInPlan
                      ? <span style={{fontSize:11,fontWeight:700,color:isManualPicked?T.pur:T.cyn,textAlign:"right"}}>{plan.take} {b.unit} <span style={{fontSize:9.5,color:T.t4,fontWeight:500}}>= ₹{fmtN(plan.cost)}</span></span>
                      : <span style={{fontSize:10.5,color:T.t4,textAlign:"right",fontStyle:"italic"}}>{requestedQty>0?t("warehouse.not_used"):"—"}</span>}
                  </label>
                );
              })}
            </>
          )}
        </div>
        {/* Summary footer */}
        <div style={{padding:"11px 16px",borderTop:`1px solid ${T.b1}`,background:T.surfaceB,display:"flex",alignItems:"center",gap:10}}>
          <div style={{flex:1,fontSize:11.5}}>
            <div style={{color:T.t2}}>
              <span style={{padding:"1px 8px",borderRadius:10,background:isManual?T.purL:T.cynL,color:isManual?T.pur:T.cyn,fontSize:10,fontWeight:700,marginRight:6}}>
                {isManual?t("warehouse.manual_order"):t("warehouse.default_fifo")}
              </span>
             {t("tasks.req")} <b>{requestedQty||"—"}</b> {t("warehouse.will_consume")} <b>{totalConsumed} {data.unit||""}</b> {t("warehouse.cost")} <b>₹{fmtN(totalCost)}</b>
            </div>
            <div style={{color:weightedRate>0?T.cyn:T.t4,fontSize:11,marginTop:3}}><Rich k="warehouse.weighted_rate_fmtn_data" params={{ fmtN: fmtN(weightedRate), data: data.unit||"" }} />{insufficient?<span style={{color:T.amb,marginLeft:8,fontWeight:600}}>{t("warehouse.requestedqty_data_short_backend_master_rate", { requestedQty: (requestedQty-totalConsumed).toFixed(2), data: data.unit||"" })}</span>:null}
            </div>
          </div>
          <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
          <Btn onClick={()=>onApply(selected,weightedRate)} c={T.pur}>
            {isManual?t("warehouse.apply_selection"):t("warehouse.use_default_fifo")}
          </Btn>
        </div>
      </div>
    </>
  );
}

// ── NEW MR MODAL ──────────────────────────────────────────────────
// Warehouse → Material Request: warehouse apne liye material maangta hai
// Project = "Warehouse" (locked, not selectable)
// Material picker = Material Library only
// Unit = Library → Units ki list, default material ki Library unit; user badal
// sakta hai (10 Oct 2026, D — pehle lock thi). Jo chuni wahi save hoti hai.
function NewMRModal({library,onClose,onSaved,prefill,warehouse,stock=[]}){
  const unitOpts=useLibUnits();
  // Is store me ye material pehle se kis unit me pada hai — order doosri unit me
  // hua to receive par stock alag judega, isliye peela hint (D.4).
  const stockUnitOf=(name)=>{ const k=String(name||"").trim().toLowerCase(); return k?(stock.find(m=>String(m.name||"").trim().toLowerCase()===k)||{}).unit||null:null; };
  const [f,setF]=useState({date:today(),priority:"Medium"});
  // When opened from a stock row, pre-select that material by matching the library on name.
  const [items,setItems]=useState(()=>{
    if(prefill?.name){
      const lib=library.find(l=>String(l.name||"").trim().toLowerCase()===String(prefill.name).trim().toLowerCase());
      // Stock row se khula → wahi unit jisme stock pada hai (receive par stock usi me jude).
      return [{lib_id:lib?.id||null,name:lib?.name||prefill.name,unit:prefill.unit||lib?.unit||"",qty:"",note:""}];
    }
    return [{lib_id:null,name:"",unit:"",qty:"",note:""}];
  });
  const [saving,setSaving]=useState(false);
  // pipelineByIdx[i] = { entries:[], total_pending_qty, unit } | null
  const [pipelineByIdx,setPipelineByIdx]=useState({});
  const upd=(k,v)=>setF(p=>({...p,[k]:v}));
  const updItem=(i,patch)=>setItems(p=>p.map((r,j)=>j===i?{...r,...patch}:r));
  const remItem=(i)=>{
    setItems(p=>p.filter((_,j)=>j!==i));
    setPipelineByIdx(p=>{const n={...p};delete n[i];return n;});
  };
  const addItem=()=>setItems(p=>[...p,{lib_id:null,name:"",unit:"",qty:"",note:""}]);

  const valid=items.some(it=>it.lib_id&&Number(it.qty)>0);
  const libOpts=library.map(m=>({id:m.id,name:`${m.name}${m.unit?` · ${m.unit}`:""}`}));
  // SearchSelect normalizes keys to strings, so compare loosely
  const findLib=(id)=>library.find(l=>String(l.id)===String(id));

  // Pipeline check — warn if same material already in-flight for warehouse
  const checkPipeline=async(idx,matName)=>{
    if(!matName){setPipelineByIdx(p=>{const n={...p};delete n[idx];return n;});return;}
    try{
      const r=await api.get(`/warehouse/mr-pipeline-check?type=warehouse&name=${encodeURIComponent(matName)}`);
      if(r.success&&r.data?.in_pipeline){
        setPipelineByIdx(p=>({...p,[idx]:r.data}));
      }else{
        setPipelineByIdx(p=>{const n={...p};delete n[idx];return n;});
      }
    }catch(_){}
  };

  // Prefilled-from-stock: run the duplicate-pipeline check once on open.
  useEffect(()=>{
    if(prefill?.name) checkPipeline(0,items[0]?.name||prefill.name);
  },[]); // run once on mount

  const submit=async()=>{
    // If any picked material is already in pipeline, require explicit confirm
    const hits=Object.values(pipelineByIdx).filter(p=>p&&p.in_pipeline);
    if(hits.length>0){
      const lines=hits.flatMap(h=>h.entries.map(e=>`  • ${e.mr_no} — ${e.status} — ${e.pending_qty} ${e.unit||""}`));
      const ok=await window.confirmAsync(
        `⚠ Ye material(s) already pipeline me hai:\n\n${lines.join("\n")}\n\nFir bhi naya MR raise karna hai? (Continue = force, Cancel = wait)`
      );
      if(!ok) return;
    }
    setSaving(true);
    try{
      const cleanItems=items.filter(it=>it.lib_id&&Number(it.qty)>0).map(it=>{
        const lib=findLib(it.lib_id);
        return {
          name:lib?.name||it.name||"Item",
          // Jo screen par chuni wahi — pehle Library wali pehle jaati thi (D, A5).
          unit:it.unit||lib?.unit||"Nos",
          qty:Number(it.qty),
          note:it.note||null,
        };
      });
      const res=await api.post("/warehouse/mr",{
        date:f.date,
        priority:f.priority,
        project_id:null, // Warehouse-internal request
        items:cleanItems,
      });
      if(res.success){onSaved&&onSaved(res.data);onClose();}
      else alert(res.message||"MR save failed");
    }catch(e){alert(e.message);}
    setSaving(false);
  };

  return (
    <ModalShell title={prefill?.name?t("warehouse.quick_request_procurement"):t("tasks.new_material_request")}
      sub={prefill?.name?`"${prefill.name}" ke liye procurement ko request bhejein — qty daalein`:t("warehouse.warehouse_ke_liye_material_maango_library")}
      onClose={onClose} width={720}
      footer={<>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!valid||saving} c={T.pur} icon={IcChk}>{saving?t("common.saving"):t("warehouse.submit_mr")}</Btn>
      </>}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:11,marginBottom:14}}>
        <Field label={t("common.date")}><Input type="date" value={f.date} onChange={e=>upd("date",e.target.value)}/></Field>
        <Field label={t("common.project")}>
          <div style={{padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,fontFamily:"inherit",display:"flex",alignItems:"center",gap:6,height:38,boxSizing:"border-box"}}>
            <span style={{fontSize:10,opacity:.6}}>🔒</span>
            <span style={{fontWeight:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{warehouse?.name||t("common.warehouse")}</span>
            <span style={{fontSize:10,color:T.t4,flexShrink:0}}>{t("warehouse.internal_request")}</span>
          </div>
        </Field>
        <Field label={t("common.priority")}>
          <PickSelect value={f.priority} onChange={e=>upd("priority",e.target.value)}
            style={{width:"100%",padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",fontFamily:"inherit"}}>
            {PRIORITIES.map(p=><option key={p}>{p}</option>)}
          </PickSelect>
        </Field>
      </div>

      {library.length===0&&(
        <div style={{padding:"10px 13px",borderRadius:7,background:T.ambL,border:`1px solid ${T.ambM}`,fontSize:12,color:T.amb,fontWeight:600,marginBottom:11}}>
         {t("warehouse.material_library_khali_hai_pehle_library")}
        </div>
      )}

      <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>
       {t("common.items")} <span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500}}>{t("warehouse.library_se_pick_karein")}</span>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"2fr 70px 1fr 1.5fr 30px",gap:6,marginBottom:5,fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",padding:"0 4px"}}>
        <span>{t("warehouse.material_from_library")}</span><span>{t("common.unit")}</span><span>{t("common.qty")}</span><span>{t("common.note")}</span><span/>
      </div>
      {items.map((row,i)=>{
        const lib=findLib(row.lib_id);
        const pipe=pipelineByIdx[i];
        return (
          <div key={i} style={{marginBottom:6}}>
            <div style={{display:"grid",gridTemplateColumns:"2fr 70px 1fr 1.5fr 30px",gap:6,alignItems:"center"}}>
              <SearchSelect compact value={row.lib_id} options={libOpts}
                onChange={v=>{
                  const m=findLib(v);
                  updItem(i,{lib_id:v,name:m?.name||"",unit:m?.unit||""});
                  checkPipeline(i,m?.name||"");
                }}
                placeholder={t("warehouse.library_se_material_pick_karein")}/>
              <PickSelect value={row.unit||lib?.unit||"Nos"} onChange={e=>updItem(i,{unit:e.target.value})}
                style={{height:32,padding:"0 6px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,background:T.surface,fontFamily:"inherit",outline:"none",width:"100%"}}>
                {withUnit(unitOpts,row.unit||lib?.unit||"Nos",lib?.unit).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
              </PickSelect>
              <input type="number" value={row.qty||""} onChange={e=>updItem(i,{qty:e.target.value})} placeholder={t("common.qty")}
                style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit"}}/>
              <input value={row.note||""} onChange={e=>updItem(i,{note:e.target.value})} placeholder={t("warehouse.optional_remark")}
                style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit"}}/>
              {items.length>1?(
                <button onClick={()=>remItem(i)}
                  style={{width:24,height:24,border:"none",background:"none",cursor:"pointer",color:T.red,padding:0,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:5}}>
                  <IcTrash size={12}/>
                </button>
              ):<span/>}
            </div>
            {lib?.unit&&row.unit&&unitKeyD(row.unit)!==unitKeyD(lib.unit)&&(
              <div style={{marginTop:3,fontSize:10.5,color:T.t4}}>{t("unit.lib_hint",{material:lib.name,unit:lib.unit})}</div>
            )}
            {(()=>{ const su=stockUnitOf(lib?.name||row.name); return su&&row.unit&&!sameStockU(su,row.unit)?(
              <div style={{marginTop:4,padding:"5px 10px",borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,fontSize:11,color:T.amb}}>{t("unit.order_stock_hint_store",{material:lib?.name||row.name,stock:su,unit:row.unit})}</div>
            ):null; })()}
            {pipe&&pipe.in_pipeline&&(
              <div style={{marginTop:5,padding:"7px 11px",borderRadius:6,background:T.ambL,border:`1.5px solid ${T.ambM}`,fontSize:11.5,color:T.amb,lineHeight:1.5}}>
                <div style={{fontWeight:700,marginBottom:3,display:"flex",alignItems:"center",gap:5}}>
                 {t("warehouse.ye_material_already_pipeline_me_hai")} <b>{pipe.total_pending_qty} {pipe.unit||""}</b>
                </div>
                <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:3}}>
                  {pipe.entries.map((e,k)=>(
                    <span key={k} style={{background:"white",border:`1px solid ${T.ambM}`,borderRadius:20,padding:"2px 9px",fontSize:10.5,color:T.t2,fontWeight:600}}>
                      <span style={{color:T.pur,fontFamily:"monospace"}}>{e.mr_no}</span>
                      <span style={{color:T.t4,margin:"0 4px"}}>·</span>
                      <span>{e.status}</span>
                      <span style={{color:T.t4,margin:"0 4px"}}>·</span>
                      <b>{e.pending_qty} {e.unit||""}</b>
                    </span>
                  ))}
                </div>
                <div style={{fontSize:10.5,color:T.t3,marginTop:4,fontStyle:"italic"}}>
                 {t("warehouse.force_karoge_to_submit_ke_samay")}
                </div>
              </div>
            )}
          </div>
        );
      })}
      <button onClick={addItem} disabled={library.length===0}
        style={{marginTop:6,padding:"7px 12px",borderRadius:6,border:`1.5px dashed ${T.b2}`,background:"none",color:library.length===0?T.t4:T.t3,fontSize:11.5,fontWeight:600,cursor:library.length===0?"not-allowed":"pointer",display:"flex",alignItems:"center",gap:5,fontFamily:"inherit"}}>
        <IcAdd size={11}/> {t("procurement.add_row")}
      </button>
      <div style={{marginTop:8,fontSize:10.5,color:T.t4,fontStyle:"italic"}}>
       {t("unit.lib_default_hint")}
      </div>
    </ModalShell>
  );
}

// ── ORDER MODAL — assign vendor + expected date + per-item rates ──
function OrderModal({mr,onClose,onSaved}){
  const [vendor,setVendor]=useState(mr?.vendor||"");
  const [poNo,setPoNo]=useState(mr?.po_no||"");
  const [expDate,setExpDate]=useState(mr?.expected_date||today());
  const [items,setItems]=useState(()=>(mr?.items||[]).map(it=>({id:it.id,name:it.material_name,unit:it.unit,qty:it.qty,rate:Number(it.rate)||0})));
  const [saving,setSaving]=useState(false);
  const total=items.reduce((s,it)=>s+Number(it.qty||0)*Number(it.rate||0),0);
  const valid=vendor.trim()&&items.every(it=>Number(it.rate)>=0);

  const submit=async()=>{
    setSaving(true);
    const res=await api.patch(`/warehouse/mr/${mr.dbId}/order`,{
      vendor:vendor.trim(),
      po_no:poNo.trim()||null,
      expected_date:expDate||null,
      items:items.map(it=>({id:it.id,rate:Number(it.rate)||0})),
    });
    setSaving(false);
    if(res.success){onSaved&&onSaved();onClose();}
    else alert(res.message||"Failed");
  };

  return (
    <ModalShell title={t("warehouse.place_order")} sub={`${mr?.id} · ${mr?.items?.length||0} items`}
      onClose={onClose} width={620}
      footer={<>
        <span style={{fontSize:12,color:T.t3,marginRight:"auto"}}>{t("warehouse.total_value")} <b style={{color:T.pur}}>₹{fmtN(total)}</b></span>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!valid||saving} c={T.pur} icon={IcChk}>{saving?t("common.saving"):t("warehouse.mark_ordered")}</Btn>
      </>}>
      <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr",gap:10,marginBottom:12}}>
        <Field label={t("common.vendor_2")}>
          <Input value={vendor} onChange={e=>setVendor(e.target.value)} placeholder={t("common.supplier_name")}/>
        </Field>
        <Field label={t("warehouse.po_no")}>
          <Input value={poNo} onChange={e=>setPoNo(e.target.value)} placeholder={t("warehouse.po_2026")}/>
        </Field>
        <Field label={t("common.expected_delivery")}>
          <Input type="date" value={expDate} onChange={e=>setExpDate(e.target.value)}/>
        </Field>
      </div>
      <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>{t("warehouse.item_rates")}</div>
      <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"2fr 60px 80px 100px 100px",gap:6,marginBottom:5,fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",padding:"0 4px",background:T.surface}}>
        <span>{t("common.material")}</span><span>{t("unit.mr_unit")}</span><span style={{textAlign:"right"}}>{t("common.qty")}</span><span style={{textAlign:"right"}}>{t("warehouse.rate_u")}</span><span style={{textAlign:"right"}}>{t("fuel.value")}</span>
      </div>
      {items.map((it,i)=>(
        <div key={i} style={{display:"grid",gridTemplateColumns:"2fr 60px 80px 100px 100px",gap:6,alignItems:"center",marginBottom:6}}>
          <span style={{fontSize:12,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{it.name}</span>
          <UnitLock unit={it.unit} locked={true} compact title={t("unit.mr_unit")}/>
          <span style={{fontSize:12,fontWeight:600,color:T.t2,textAlign:"right"}}>{fmtN(it.qty)}</span>
          <input type="number" value={it.rate} onChange={e=>setItems(p=>p.map((x,j)=>j===i?{...x,rate:e.target.value}:x))}
            style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit",textAlign:"right"}}/>
          <span style={{fontSize:12,fontWeight:700,color:T.pur,textAlign:"right"}}>₹{fmt(Number(it.qty)*Number(it.rate||0))}</span>
        </div>
      ))}
    </ModalShell>
  );
}

// ── RECEIVE GRN MODAL — record material received against MR; updates stock ──
function ReceiveGRNModal({mr,onClose,onSaved}){
  const [challan,setChallan]=useState("");
  const [vendor,setVendor]=useState(mr?.vendor||"");
  const [items,setItems]=useState(()=>(mr?.items||[]).map(it=>{
    const pendingQty=Math.max(0,Number(it.qty||0)-Number(it.received_qty||0));
    return {id:it.id,name:it.material_name,unit:it.unit,qty:Number(it.qty||0),
            already:Number(it.received_qty||0),pending:pendingQty,
            received_qty:pendingQty,rate:Number(it.rate||0)};
  }));
  const [saving,setSaving]=useState(false);
  const total=items.reduce((s,it)=>s+Number(it.received_qty||0)*Number(it.rate||0),0);
  const valid=challan.trim()&&items.some(it=>Number(it.received_qty)>0);
  // Teen photo tile (10 Oct 2026, E) — pehle is modal me photo thi hi nahi, aur
  // naye tenant par "Vendor challan" Zaroori hai, to GRN 400 kha jaata.
  const phRef=useRef(null);

  const submit=async()=>{
    setSaving(true);
    const ph=phRef.current;
    // Rec slip ka upload poora hone tak ruko; challan / gadi ki photo peeche chadh sakti hai.
    if(ph&&!(await ph.ready())){ setSaving(false); return; }
    const res=await api.post(`/warehouse/mr/${mr.dbId}/grn`,{
      challan:challan.trim(),
      vendor:vendor.trim()||null,
      ...(ph?ph.body():{}),
      // Qty MR ki unit me hi (pending isi par); doosri unit me bill ke liye
      // "Billing unit alag?" → alt_qty / alt_unit (10 Oct 2026, D — A7).
      items:items.map(it=>{
        const d=it.dual, altOk=d?.altOn&&Number(d.alt_qty)>0&&d.alt_unit;
        return {id:it.id,received_qty:Number(it.received_qty)||0,rate:Number(it.rate)||0,name:it.name,unit:it.unit,
          alt_qty:altOk?parseFloat(d.alt_qty):null,alt_unit:altOk?d.alt_unit:null};
      }),
    });
    setSaving(false);
    if(res.success){
      // Peeche chadhti photo store GRN ki finance wali GRN par (data.grn_id = wh_grn).
      const w=res.data?.weighment;
      const msg=ph?ph.done(res.data?.finance_grn_id,{dup:w?.rec_slip_dup,receivingIssue:w?.receiving_issue}):"";
      if(msg) alert(msg);
      onSaved&&onSaved(res.data);onClose();
    }
    else { if(ph) ph.fail(res); alert(res.message||t("grn.save_failed")); }
  };

  return (
    <ModalShell title={t("tasks.record_grn_material_received")}
      sub={`${mr?.id}${mr?.vendor?` · ${mr.vendor}`:""}${mr?.po_no?` · ${mr.po_no}`:""}`}
      onClose={onClose} width={680}
      footer={<>
        <span style={{fontSize:12,color:T.t3,marginRight:"auto"}}>{t("common.total_2")} <b style={{color:T.grn}}>₹{fmtN(total)}</b></span>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!valid||saving} c={T.grn} icon={IcIn}>{saving?t("common.saving"):t("warehouse.record_grn_update_stock")}</Btn>
      </>}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11,marginBottom:14}}>
        <Field label={t("tasks.challan_no")}>
          <Input value={challan} onChange={e=>setChallan(e.target.value)} placeholder={t("warehouse.ch_2026")}/>
        </Field>
        <Field label={t("common.vendor")}>
          {mr?.vendor ? (
            // Locked — vendor was set by procurement when ordering. Receiving
            // team can't reassign; would break the PO → GRN audit chain.
            <div style={{display:"flex",alignItems:"center",gap:8,height:32,padding:"0 11px",borderRadius:6,border:`1.5px solid ${T.grnM}`,background:T.grnL}}>
              <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.grn} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}>
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/>
              </svg>
              <span style={{flex:1,fontSize:12.5,fontWeight:700,color:T.grn,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{vendor}</span>
              <span style={{fontSize:9.5,color:T.grn,fontWeight:600,letterSpacing:".3px"}}>{t("warehouse.from_order")}</span>
            </div>
          ) : (
            <Input value={vendor} onChange={e=>setVendor(e.target.value)} placeholder={t("warehouse.supplier_auto_from_mr")}/>
          )}
        </Field>
      </div>
      <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>
       {t("material.items_received")}
      </div>
      <div>
      <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"2fr 60px 70px 70px 90px 90px 100px",gap:6,marginBottom:5,fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",padding:"0 4px",background:T.surface}}>
        <span>{t("common.material")}</span><span>{t("common.unit")}</span><span style={{textAlign:"right"}}>{t("warehouse.ord_2")}</span><span style={{textAlign:"right"}}>{t("warehouse.already")}</span><span style={{textAlign:"right"}}>{t("tenders.receive")}</span><span style={{textAlign:"right"}}>{t("warehouse.rate")}</span><span style={{textAlign:"right"}}>{t("fuel.value")}</span>
      </div>
      {items.map((it,i)=>{
        const short=Number(it.received_qty)<it.pending;
        return(
          <div key={i} style={{display:"grid",gridTemplateColumns:"2fr 60px 70px 70px 90px 90px 100px",gap:6,alignItems:"center",marginBottom:6}}>
            <span style={{fontSize:12,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{it.name}</span>
            <UnitLock unit={it.unit} locked={true} compact title={t("unit.order_unit")}/>
            <span style={{fontSize:11,color:T.t3,textAlign:"right"}}>{fmtN(it.qty)}</span>
            <span style={{fontSize:11,color:it.already>0?T.blu:T.t4,textAlign:"right",fontWeight:it.already>0?700:400}}>{fmtN(it.already)}</span>
            <input type="number" value={it.received_qty} max={it.pending}
              onChange={e=>setItems(p=>p.map((x,j)=>j===i?{...x,received_qty:e.target.value}:x))}
              style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${short?T.amb:T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit",textAlign:"right",background:short?T.ambL:T.surface}}/>
            <input type="number" value={it.rate} onChange={e=>setItems(p=>p.map((x,j)=>j===i?{...x,rate:e.target.value}:x))}
              style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:11.5,outline:"none",fontFamily:"inherit",textAlign:"right"}}/>
            <span style={{fontSize:12,fontWeight:700,color:T.grn,textAlign:"right"}}>₹{fmt(Number(it.received_qty||0)*Number(it.rate||0))}</span>
            {Number(it.received_qty)>0&&(
              <DualUnitToggle primaryUnit={it.unit} itemName={it.name} qty={it.received_qty}
                value={it.dual} onChange={d=>setItems(p=>p.map((x,j)=>j===i?{...x,dual:d}:x))}/>
            )}
          </div>
        );
      })}
      </div>
      <GrnPhotoTiles ref={phRef} dest={{warehouseId:mr?.warehouse_id||getWarehouseId()}} vendor={vendor} challan={challan}/>
      <div style={{marginTop:10,padding:"9px 11px",background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,fontSize:11,color:T.blu}}>
       {t("warehouse.grn_record_karne_par_warehouse_stock")}
      </div>
    </ModalShell>
  );
}

// ── NEW TRANSFER MODAL ────────────────────────────────────────────
// ── NEW TRANSFER MODAL ────────────────────────────────────────────
// Pehle sirf project→project chalta tha. Multi-warehouse ke baad godown
// bhi transfer ka ek sira ban gaya, isliye dono taraf ek choti si toggle
// hai — Godown ya Project. Chaaron jodiyaan chalti hain:
//   godown → godown   (naya; ek godown se doosre godown maal)
//   godown → project
//   project → godown
//   project → project (purana behaviour, waise ka waisa)
//
// Source ka available stock kahan se aata hai wo sire par nirbhar hai:
// godown ka apna stock wh_materials se, project ka material-ledger se.
//
// `defaultFromWarehouseId` Warehouse module deta hai (jo godown khula hai
// wahi source ban jata hai). Company-level Transfers tab nahi deta, to
// wahan dono taraf pehle jaisa Project hi rehta hai.
export function NewTransferModal({stock,projects,onClose,onSaved,defaultFromWarehouseId=null}){
  const [f,setF]=useState({
    date:today(),
    from_type: defaultFromWarehouseId?"warehouse":"project",
    from_id:   defaultFromWarehouseId||null,
    to_type:"project", to_id:null,
  });
  const [items,setItems]=useState([{material_id:null,name:"",unit:"Nos",qty:"",rate:""}]);
  const ucards=useUnitCards(items.map(it=>it.name));   // unit card (19 Oct 2026)
  const [saving,setSaving]=useState(false);
  const [srcInv,setSrcInv]=useState([]);   // Source ka available stock
  const [srcLoading,setSrcLoading]=useState(false);
  const [warehouses,setWarehouses]=useState([]);

  useEffect(()=>{
    // scope=all: "Kahan bhejna hai" me koi bhi store chuna ja sakta hai;
    // "Kahan se" me sirf apne (can_access) — maal wahi se nikalta hai.
    api.get("/warehouse/warehouses?scope=all").then(r=>{
      if(r?.success) setWarehouses((r.data||[]).filter(w=>w.is_active));
    }).catch(()=>{});
  },[]);

  // Source badla to uska stock dobara lao. Godown ka stock seedha
  // wh_materials se, project ka uske material-ledger se.
  useEffect(()=>{
    if(!f.from_id){ setSrcInv([]); return; }
    setSrcLoading(true);
    setItems([{material_id:null,name:"",unit:"Nos",qty:"",rate:""}]); // reset items
    const url = f.from_type==="warehouse"
      ? `/warehouse/materials?warehouse_id=${f.from_id}`
      : `/tasks/project/${f.from_id}/material-ledger`;
    api.get(url).then(r=>{
      if(!r.success){ setSrcInv([]); setSrcLoading(false); return; }
      const inv = f.from_type==="warehouse"
        ? (r.data||[])
            .filter(m=>Number(m.qty||0)>0)
            .map(m=>({
              id:m.id, name:m.name, qty:Number(m.qty)||0, unit:m.unit||"Nos",
              rate:Number(m.rate)||0, material_id:m.id, category:m.category||"Other",
            }))
        : (r.data||[])
            .filter(m=>Number(m.balance||0)>0)
            .map(m=>{
              const whMat=stock.find(s=>s.name?.toLowerCase().trim()===m.material_name?.toLowerCase().trim());
              return {
                id: whMat?.id ?? `name:${(m.material_name||"").toLowerCase().trim()}`,
                name: m.material_name,
                qty: Number(m.balance)||0,
                unit: m.unit||"Nos",
                rate: whMat ? Number(whMat.rate)||0 : 0,
                material_id: whMat?.id || null,
                category: whMat?.category || "Other",
              };
            });
      setSrcInv(inv);
      setSrcLoading(false);
    }).catch(()=>{ setSrcInv([]); setSrcLoading(false); });
  },[f.from_type,f.from_id,stock]);

  const upd=(k,v)=>setF(p=>({...p,[k]:v}));
  // Side ka type badalte hi us side ka chuna hua id hata do — warna
  // project ka id godown ke id ki tarah chala jayega.
  const setSide=(side,type)=>setF(p=>({...p,[side+"_type"]:type,[side+"_id"]:null}));
  const updItem=(i,patch)=>{
    setItems(p=>p.map((r,j)=>j===i?{...r,...patch}:r));
    // After material pick, fetch last-rate by name (works for procurement-only
    // materials that don't exist in wh_materials master).
    const pickedName = patch.name && String(patch.name).trim();
    if(pickedName){
      const url = `/warehouse/last-rate?name=${encodeURIComponent(pickedName)}`;
      api.get(url).then(r=>{
        if(r.success && Number(r.data?.rate) > 0){
          setItems(p=>p.map((row,j)=>j===i&&!Number(row.rate)?{...row,rate:r.data.rate}:row));
        }
      }).catch(()=>{});
    }
  };
  const remItem=(i)=>setItems(p=>p.filter((_,j)=>j!==i));
  const addItem=()=>setItems(p=>[...p,{material_id:null,name:"",unit:"Nos",qty:"",rate:""}]);

  const whOpts = warehouses.map(w=>({id:w.id,name:w.name}));
  const whOwnOpts = warehouses.filter(w=>w.can_access!==false).map(w=>({id:w.id,name:w.name}));
  const sideOpts = (type, side)=> type==="warehouse" ? (side==="from" ? whOwnOpts : whOpts) : projects;
  const nameOf = (type,id)=> (type==="warehouse"?warehouses:projects).find(x=>String(x.id)===String(id))?.name;

  // Ek hi jagah se ek hi jagah par transfer ka matlab nahi.
  const sameSide=f.from_id&&f.to_id&&f.from_type===f.to_type&&Number(f.from_id)===Number(f.to_id);
  // Over-stock warning: any item qty > source's available qty for that material
  const overStockRow=items.find(it=>{
    if(!it.qty)return false;
    const inv=srcInv.find(s=>String(s.id)===String(it.material_id)||s.name===it.name);
    // Card ki doosri unit (36 Mtr) — stock ki unit me badal kar milao (19 Oct 2026).
    const sq=inv&&it._stockUnit?stockQtyOf({unit:it._stockUnit,card:ucards[String(it.name||"").trim().toLowerCase()]||null},it.unit||it._stockUnit,it.qty,it.stock_factor):Number(it.qty);
    return inv && sq!=null && sq>Number(inv.qty);
  });
  const valid=f.from_id&&f.to_id&&!sameSide&&!overStockRow&&items.some(it=>(it.name||it.material_id)&&Number(it.qty)>0);

  const totalValue=items.reduce((s,it)=>s+Number(it.qty||0)*Number(it.rate||0),0);
  const fromName=nameOf(f.from_type,f.from_id);
  const toName=nameOf(f.to_type,f.to_id);
  const wh2wh = f.from_type==="warehouse" && f.to_type==="warehouse";

  const submit=async()=>{
    setSaving(true);
    try{
      const um=unitMissingIn(items,ucards);
      if(um){ alert(t("unitcard.need_number",{unit:um.unit})); setSaving(false); return; }
      const cleanItems=items.filter(it=>(it.name||it.material_id)&&Number(it.qty)>0).map(it=>({
        material_id:it.material_id||null,
        name:it.name||(stock.find(s=>s.id===it.material_id)?.name)||"Item",
        unit:it.unit||"Nos",
        qty:Number(it.qty),
        rate:Number(it.rate||0),
        ...(unitPayloadOf(it,ucards).stock_factor?{stock_factor:unitPayloadOf(it,ucards).stock_factor}:{}),
      }));
      const res=await api.post("/warehouse/transfers",{
        date:f.date,
        from_project_id:   f.from_type==="project"   ? f.from_id : null,
        from_warehouse_id: f.from_type==="warehouse" ? f.from_id : null,
        to_project_id:     f.to_type==="project"     ? f.to_id   : null,
        to_warehouse_id:   f.to_type==="warehouse"   ? f.to_id   : null,
        items:cleanItems,
      });
      if(res.success){onSaved&&onSaved(res.data);onClose();}
      else alert(res.message||"Transfer save failed");
    }catch(e){alert(e.message);}
    setSaving(false);
  };

  // Godown / Project chunne ki chhoti toggle — dono taraf ek jaisi.
  const SideToggle=({side})=>(
    <div style={{display:"flex",gap:3,background:T.surfaceB,borderRadius:6,padding:2,marginBottom:5,width:"fit-content"}}>
      {[["warehouse",t("warehouse.godown_label")],["project",t("common.project")]].map(([v,label])=>{
        const on=f[side+"_type"]===v;
        return (
          <button key={v} type="button" onClick={()=>setSide(side,v)}
            style={{padding:"3px 11px",borderRadius:4,border:"none",background:on?T.cyn:"transparent",
                    color:on?"white":T.t3,fontSize:10.5,fontWeight:on?700:600,cursor:"pointer",fontFamily:"inherit"}}>
            {label}
          </button>
        );
      })}
    </div>
  );

  return (
    <ModalShell title={t("warehouse.new_transfer")} sub={t("warehouse.source_me_debit_dest_pending_receive")}
      onClose={onClose} width={780}
      footer={<>
        <span style={{fontSize:12,color:T.t3,marginRight:"auto"}}>{t("warehouse.total_value")} <b style={{color:T.cyn}}>₹{fmtN(totalValue)}</b></span>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!valid||saving} c={T.cyn} icon={IcTrns}>{saving?t("common.saving"):t("warehouse.save_transfer_pending")}</Btn>
      </>}>
      <div style={{display:"grid",gridTemplateColumns:"120px 1fr 1fr",gap:11,marginBottom:11,alignItems:"end"}}>
        <Field label={t("common.date")}><Input type="date" value={f.date} onChange={e=>upd("date",e.target.value)}/></Field>
        <div>
          <SideToggle side="from"/>
          <Field label={t("warehouse.from_where")}>
            <SearchSelect compact value={f.from_id} options={sideOpts(f.from_type, "from")}
              onChange={v=>upd("from_id",v)}
              placeholder={f.from_type==="warehouse"?t("warehouse.source_godown_select_karo"):t("warehouse.source_project_select_karo")}/>
          </Field>
        </div>
        <div>
          <SideToggle side="to"/>
          <Field label={t("warehouse.to_where")}>
            <SearchSelect compact value={f.to_id} options={sideOpts(f.to_type, "to")}
              onChange={v=>upd("to_id",v)}
              placeholder={f.to_type==="warehouse"?t("warehouse.destination_godown_select_karo"):t("material_transfer.destination_project_select_karo")}/>
          </Field>
        </div>
      </div>
      {sameSide&&(
        <div style={{padding:"7px 11px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,fontSize:11.5,color:T.red,fontWeight:600,marginBottom:11}}>
         {f.from_type==="warehouse"?t("warehouse.from_aur_to_godown_alag_hone"):t("warehouse.from_aur_to_project_alag_hone")}
        </div>
      )}
      {f.from_type==="warehouse"&&warehouses.length<2&&f.to_type==="warehouse"&&(
        <div style={{padding:"7px 11px",borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,fontSize:11.5,color:T.amb,fontWeight:600,marginBottom:11}}>
         {t("warehouse.godown_se_godown_ke_liye_do")}
        </div>
      )}
      {(f.from_type==="project"||f.to_type==="project")&&projects.length===0&&(
        <div style={{padding:"7px 11px",borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,fontSize:11.5,color:T.amb,fontWeight:600,marginBottom:11}}>
         {t("warehouse.koi_project_nahi_mila_pehle_projects")}
        </div>
      )}
      {fromName&&toName&&!sameSide&&(
        <div style={{padding:"8px 11px",borderRadius:6,background:T.bluL,border:`1px solid ${T.bluM}`,fontSize:11.5,color:T.blu,marginBottom:11,lineHeight:1.5}}>
          <b>{fromName}</b> {t("warehouse.ka_stock_expense_turant_minus_hoga")} <b>{toName}</b>{" "}
          {wh2wh?t("warehouse.godown_receive_karega_tab_stock_badhega"):t("warehouse.me_material_physically_pohonchne_par_site")}
        </div>
      )}

      <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span>{t("common.items")} {f.from_id?<span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500}}>{t("warehouse.from")} <b style={{color:T.cyn}}>{fromName}</b> inventory</span>:""}</span>
        {srcLoading&&<span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontSize:10.5}}>{t("common.loading_inventory")}</span>}
      </div>

      {!f.from_id&&(
        <div style={{padding:"24px 14px",textAlign:"center",background:T.surfaceB,borderRadius:8,border:`1.5px dashed ${T.b1}`,color:T.t4,fontSize:12,marginBottom:8}}>
         {f.from_type==="warehouse"?t("warehouse.source_godown_select_karo_uska_available"):t("warehouse.source_project_select_karo_uske_available")}
        </div>
      )}

      {f.from_id&&!srcLoading&&srcInv.length===0&&(
        <div style={{padding:"24px 14px",textAlign:"center",background:T.ambL,borderRadius:8,border:`1px solid ${T.ambM}`,color:T.amb,fontSize:12,marginBottom:8,fontWeight:600}}>{t("warehouse.fromname_me_koi_available_material_nahi", { fromName })}</div>
      )}

      {f.from_id&&srcInv.length>0&&(
        <>
          <div style={{display:"grid",gridTemplateColumns:"2fr 60px 1fr 100px 90px 24px",gap:6,marginBottom:5,fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",padding:"0 4px"}}>
            <span>{t("warehouse.material_avail_in_fromname", { fromName })}</span><span>{t("common.unit")}</span><span>{t("common.qty")}</span><span>{t("warehouse.rate_u")}</span><span style={{textAlign:"right"}}>{t("fuel.value")}</span><span/>
          </div>
          {items.map((row,i)=>(
            <LineItemRow key={i} row={row} idx={i} stock={srcInv} onChange={updItem} onRemove={remItem} mode="transfer" canRemove={items.length>1} cards={ucards}/>
          ))}
          <button onClick={addItem}
            style={{marginTop:6,padding:"7px 12px",borderRadius:6,border:`1.5px dashed ${T.b2}`,background:"none",color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:5,fontFamily:"inherit"}}>
            <IcAdd size={11}/> {t("procurement.add_row")}
          </button>
          {overStockRow&&(
            <div style={{marginTop:8,padding:"7px 11px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,fontSize:11.5,color:T.red,fontWeight:600}}>
             {t("warehouse.kisi_item_ki_qty_source_me")}
            </div>
          )}
          <div style={{marginTop:8,fontSize:10.5,color:T.t4,fontStyle:"italic"}}>
           {t("warehouse.material_pick_karte_hi_rate_auto")}
          </div>
        </>
      )}
    </ModalShell>
  );
}

// ── ADD STOCK MODAL (existing item top-up) ────────────────────────
function AddStockModal({material,onClose,onSaved}){
  const [f,setF]=useState({qty:"",rate:material?.rate||"",vendor:"",remarks:""});
  const [saving,setSaving]=useState(false);
  const upd=(k)=>e=>setF(p=>({...p,[k]:e.target.value}));
  const submit=async()=>{
    if(!f.qty||Number(f.qty)<=0) return;
    setSaving(true);
    try{
      const res=await api.post(`/warehouse/materials/${material.id}/add-stock`,{
        qty:Number(f.qty),
        rate:Number(f.rate)||material?.rate||0,
      });
      if(res.success){onSaved&&onSaved(res.data);onClose();}
      else{alert(res.message||"Failed");if(res.code==="OPENING_EXISTS"){onSaved&&onSaved();onClose();}}   // opening ban chuka — list taaza, "+" hat jaaye
    }catch(e){alert(e.message);}
    setSaving(false);
  };
  return (
    <ModalShell title={t("warehouse.add_stock")} sub={material?`${material.name} · Current: ${fmtN(material.qty)} ${material.unit}`:""}
      onClose={onClose} width={460}
      footer={<>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!f.qty||saving} c={T.grn} icon={IcIn}>{saving?t("common.adding_2"):t("warehouse.add_to_warehouse")}</Btn>
      </>}>
      {material&&<div style={{display:"flex",alignItems:"center",gap:10,padding:"9px 13px",background:T.grnL,border:`1px solid ${T.grnM}`,borderRadius:8,marginBottom:14}}>
        <span style={{fontSize:20}}>{getCategoryEmoji(material.category)}</span>
        <div><div style={{fontSize:13,fontWeight:700,color:T.grn}}>{material.name}</div>
          <div style={{fontSize:10.5,color:T.grn}}>{t("warehouse.current_fmtn_unit_location", { fmtN: fmtN(material.qty), unit: material.unit, location: material.location })}</div></div>
      </div>}
      <Field label={`Quantity (${material?.unit||"Units"}) *`} style={{marginBottom:11}}>
        <Input type="number" value={f.qty} onChange={upd("qty")} placeholder={t("warehouse.enter_quantity_received")}/>
        {material&&f.qty&&<div style={{fontSize:11,color:T.grn,marginTop:3}}>{t("warehouse.new_total_fmtn_unit", { fmtN: fmtN(Number(material.qty)+Number(f.qty)), unit: material.unit })}</div>}
      </Field>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11,marginBottom:11}}>
        <Field label={t("subcon.rate")}><Input type="number" value={f.rate} onChange={upd("rate")} placeholder={t("warehouse.per_unit_rate")}/></Field>
        <Field label={t("common.vendor")}><Input value={f.vendor} onChange={upd("vendor")} placeholder={t("common.optional")}/></Field>
      </div>
      <Field label={t("common.remarks")}>
        <Input value={f.remarks} onChange={upd("remarks")} placeholder={t("common.optional_note")}/>
      </Field>
    </ModalShell>
  );
}

// ── QUICK ISSUE MODAL (single material from stock) ────────────────
function QuickIssueModal({material,projects,users=[],onClose,onSaved}){
  // 26 Oct 2026: site par diya to "Site ka zimmedar" zaroori; "Le gaya (driver)" optional.
  const [f,setF]=useState({project_id:null,issued_to:"",driver_phone:"",custodian_user_id:null,qty:"",remarks:""});
  const zimNeed=material?.zim_need!==0;   // "Sirf keemti" me keemti nahi → marzi (16 Dec 2026)
  const needZim=!!f.project_id&&zimNeed&&!f.custodian_user_id;
  const siteStock=useSiteStock(f.project_id, [material?.name]);   // D5 (24 Oct 2026)
  const [saving,setSaving]=useState(false);
  const chPol=useChallanPol();
  const [chPhotos,setChPhotos]=useState([]);
  const slip=useIssueSlip({urls:chPhotos});   // chhapi slip ka serial (RKU SL 36)
  const max=Number(material?.qty)||0;
  const overStock=Number(f.qty)>max;
  const submit=async()=>{
    if(!f.qty||Number(f.qty)<=0||overStock) return;
    if(needZim){ alert(t("warehouse.isz_err")); return; }
    const drvPh=String(f.driver_phone||"").replace(/[^\d+]/g,"");
    if(drvPh&&!f.issued_to.trim()){ alert(t("warehouse.drv_err_name")); return; }
    if(challanUploading()){ alert(t("warehouse.challan_photo_uploading")); return; }
    if(chPol.mode==="required"&&chPhotos.length===0){ alert(t("warehouse.challan_photo_required")); return; }
    setSaving(true);
    try{
      const res=await api.post("/warehouse/issues",{
        date:today(),
        project_id:f.project_id||null,
        issued_to:f.issued_to.trim()||null,
        driver_name:f.issued_to.trim()||null, driver_phone:drvPh||null,
        custodian_user_id:f.custodian_user_id||null,
        items:[{material_id:material.id,qty:Number(f.qty),rate:material.rate}],
        remarks:f.remarks||null,
        slip_no:slip.value,
        photo_urls:chPhotos.length?chPhotos:null,
        ...(slip.unread?{slip_unread:["issue_slip"]}:{}),   // Slip padhna (AI): number nahi padha → Flag Center
      });
      if(res.success){onSaved&&onSaved(res.data);onClose();}
      else alert(res.message||"Issue failed");
    }catch(e){alert(e.message);}
    setSaving(false);
  };
  return (
    <ModalShell title={t("warehouse.quick_issue")} sub={`${material?.name} · Available: ${fmtN(max)} ${material?.unit}`}
      onClose={onClose} width={500}
      footer={<>
        <GhostBtn onClick={onClose}>{t("common.cancel")}</GhostBtn>
        <Btn onClick={submit} disabled={!f.qty||overStock||saving||needZim} c={T.amb} icon={IcOut}>{saving?t("warehouse.issuing"):t("warehouse.confirm_issue")}</Btn>
      </>}>
      <div style={{display:"flex",alignItems:"center",gap:10,padding:"10px 13px",background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,marginBottom:14}}>
        <span style={{fontSize:22}}>{getCategoryEmoji(material?.category)}</span>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:700,color:T.t1}}>{material?.name}</div>
          <div style={{fontSize:10.5,color:T.t4}}>{material?.location} · ₹{fmtN(material?.rate)}/{material?.unit}</div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontSize:9.5,color:T.t4,marginBottom:1}}>{t("common.available")}</div>
          <div style={{fontSize:18,fontWeight:800,color:T.grn}}>{fmtN(max)} <span style={{fontSize:11,fontWeight:400}}>{material?.unit}</span></div>
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11,marginBottom:11}}>
        <Field label={t("common.project")}>
          <SearchSelect compact value={f.project_id} options={projects} onChange={v=>setF(p=>({...p,project_id:v}))} placeholder={t("warehouse.select_project")}/>
          {f.project_id&&material?.name&&<SiteStockLine info={siteStock.get(siteStockKey(material.name))} unit={material.unit} style={{marginTop:4}}/>}
        </Field>
        <Field label={t("warehouse.isz_title")+(f.project_id?(zimNeed?" *":" — "+t("warehouse.isz_marzi")):"")}>
          <SearchSelect compact value={f.custodian_user_id} options={users} onChange={v=>setF(p=>({...p,custodian_user_id:v}))} placeholder={t("custody.zimmedar_ph")}/>
        </Field>
      </div>
      <Field label={t("warehouse.drv_title")} style={{marginBottom:11}}>
        <div style={{display:"flex",gap:6}}>
          <div style={{flex:1.4,minWidth:0}}><Input value={f.issued_to} maxLength={100} onChange={e=>setF(p=>({...p,issued_to:e.target.value}))} placeholder={t("warehouse.drv_name_ph")}/></div>
          <div style={{flex:1,minWidth:0}}><Input type="tel" value={f.driver_phone} onChange={e=>setF(p=>({...p,driver_phone:e.target.value}))} placeholder={t("warehouse.drv_phone_ph")}/></div>
        </div>
      </Field>
      <Field label={`Quantity (${material?.unit}) *`} style={{marginBottom:11}}>
        <Input type="number" value={f.qty} onChange={e=>setF(p=>({...p,qty:e.target.value}))} placeholder={`Max ${max}`} max={max}
          accent={overStock?T.red:T.amb}
          style={{borderColor:overStock?T.red:T.b1,color:overStock?T.red:T.t1}}/>
        {Number(f.qty)>0&&!overStock&&<div style={{fontSize:11,color:T.amb,marginTop:3}}>{t("warehouse.value_fmtn", { fmtN: fmtN(Number(f.qty)*(material?.rate||0)) })}</div>}
        {overStock&&<div style={{fontSize:11,color:T.red,marginTop:3}}>{t("warehouse.exceeds_available_stock")}</div>}
      </Field>
      <Field label={t("common.remarks")}>
        <Input value={f.remarks} onChange={e=>setF(p=>({...p,remarks:e.target.value}))} placeholder={t("warehouse.e_g_gf_slab_casting_2")}/>
      </Field>
      <ChallanPhotoField pol={chPol} photos={chPhotos} setPhotos={setChPhotos}/>
      <IssueSlipNo s={slip} style={{marginTop:13}}/>
    </ModalShell>
  );
}

// ── MATERIAL DETAIL DRAWER (movement history) ─────────────────────
// Movement History = store ka poora khaata (13 Oct 2026 — alag Ledger tab hata):
// chalta balance, Sab / Aaya / Gaya, line par click → detail (GRN hatao, Admin qty
// theek …). WarehouseLedger.js MaterialLedgerHistory. focusGrnId = ghanti se aaye.
// ════════════════════════════════════════════════════════════════
// "Asset me badlo" (TASK-29, 10 Dec 2026) — galti se asset Store material ban
// kar chadha. Asset category + wajah → request; Admin manzoori par server
// (utils/itemTypeChange.js) poora store stock ek bulk asset bana deta hai.
// Ulta ("Material me badlo") AssetsModule ke ItemDrawer me — apna alag code.
// ════════════════════════════════════════════════════════════════
const ITC_REASON_MIN = 5;
// Item ki khuli request + pichhla faisla; ver badle to dobara.
function useMatTypeChange(id, ver) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    api.get(`/warehouse/materials/${id}/type-change`).catch(() => null).then((r) => { if (alive) setData(r && r.success ? r.data : null); });
    return () => { alive = false; };
  }, [id, ver]);
  return data;
}
// Khuli request ya taaza faisla (ruka / namanzoor) — patti; kuch na ho to null.
const hasMatTypeChangeNote = (data) => !!data && (!!data.pending || ["failed", "rejected"].includes(((data.history || [])[0] || {}).status));
export function MatTypeChangeNote({ data }) {
  if (!hasMatTypeChangeNote(data)) return null;
  const box = (bg, c, b, children) => (
    <div style={{ fontSize: 11.5, lineHeight: 1.5, color: c, background: bg, border: `1px solid ${b}`, borderRadius: 8, padding: "7px 10px", margin: "8px 0" }}>{children}</div>
  );
  const p = data.pending;
  if (p) {
    return box(T.ambL, "#92400E", T.ambM, <>
      <div style={{ fontWeight: 700 }}>{t("itc.pending", { no: "ITC-" + p.id, by: p.requested_by_name || "—" })}</div>
      {p.reason ? <div>{t("itc.pending_reason", { reason: p.reason })}</div> : null}
    </>);
  }
  const last = data.history[0];
  if (last.status === "failed") return box(T.redL, T.red, T.redM, t("itc.last_failed", { note: last.result_note || "—" }));
  return box(T.surfaceB, T.t3, T.b1, t("itc.last_rejected", { note: last.result_note || "—" }));
}
// item = { id, name, unit, qty } (qty = abhi ka theek stock)
export function MatTypeChangeModal({ item, onClose, onDone }) {
  const [cats, setCats] = useState([]);
  const [catId, setCatId] = useState("");
  const qty = item.qty, label = item.name;
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  useEffect(() => {
    let alive = true;
    api.get("/assets/meta").catch(() => null).then((r) => {
      if (!alive) return;
      // Serial wali category me bulk item nahi banta — sirf bulk / bina tracking wali.
      const list = (r && r.success && r.data && r.data.categories) || [];
      setCats(list.filter((c) => c.tracking_mode !== "serialized"));
    });
    return () => { alive = false; };
  }, []);
  const send = async () => {
    if (busy) return;
    setErr("");
    if (!catId) { setErr(t("itc.err_category")); return; }
    if (reason.trim().length < ITC_REASON_MIN) { setErr(t("itc.err_reason", { n: ITC_REASON_MIN })); return; }
    setBusy(true);
    const r = await api.post(`/warehouse/materials/${item.id}/type-change`, { category_id: Number(catId), reason: reason.trim() }).catch(() => null);
    setBusy(false);
    if (r && r.success) setDone(r.message || t("itc.sent"));
    else setErr((r && r.message) || t("itc.fail"));
  };
  const close = () => { if (busy) return; if (done && onDone) onDone(); if (onClose) onClose(); };
  const inp = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 7, border: `1.5px solid ${T.b1}`, fontSize: 12.5, outline: "none", fontFamily: "inherit" };
  const lbl = { fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", margin: "10px 0 4px" };
  const btnS = (bg, c, b) => ({ padding: "8px 16px", borderRadius: 7, border: b ? `1px solid ${b}` : "none", background: bg, color: c, fontSize: 12.5, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1 });
  return (
    <>
      <div onClick={close} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1500 }}/>
      <div role="dialog" aria-label={t("itc.title_m2a")} style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "min(460px,94vw)", maxHeight: "90vh", overflowY: "auto",
        background: T.surface, borderRadius: 12, zIndex: 1501, boxShadow: "0 20px 50px rgba(0,0,0,0.25)", fontFamily: "'Segoe UI',system-ui,sans-serif" }}>
        <div style={{ padding: "14px 18px", borderBottom: `1px solid ${T.b1}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: T.t1 }}>{t("itc.title_m2a")}</div>
            <div style={{ fontSize: 11, color: T.t3, marginTop: 2 }}>{label}</div>
          </div>
          <button onClick={close} aria-label={t("itc.close")} style={{ border: "none", background: "none", fontSize: 18, color: T.t3, cursor: "pointer" }}>×</button>
        </div>
        <div style={{ padding: "12px 18px 16px" }}>
          {done ? (
            <div style={{ fontSize: 12.5, fontWeight: 600, color: T.grn, padding: "10px 0", lineHeight: 1.5 }}>{done}</div>
          ) : (<>
            <div style={{ fontSize: 11.5, color: T.t3, lineHeight: 1.5 }}>{t("itc.what_m2a")}</div>
            <div style={lbl}>{t("itc.moves_label")}</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: T.t1 }}>{Number(qty || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 })} <span style={{ fontSize: 11, fontWeight: 500, color: T.t3 }}>{item.unit || ""}</span></div>
            <div style={lbl}>{t("itc.category")}</div>
            <PickSelect value={catId} onChange={(e) => { setCatId(e.target.value); setErr(""); }} style={inp}>
              <option value="">{t("itc.category_ph")}</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </PickSelect>
            <div style={lbl}>{t("itc.reason")}</div>
            <textarea value={reason} onChange={(e) => { setReason(e.target.value); setErr(""); }} maxLength={500}
              placeholder={t("itc.reason_ph_m2a")} style={{ ...inp, minHeight: 64, resize: "vertical" }}/>
            <div style={{ fontSize: 11.5, color: "#92400E", background: T.ambL, borderRadius: 7, padding: "7px 10px", marginTop: 10, lineHeight: 1.45 }}>{t("itc.note_approval")}</div>
            {err ? <div role="alert" style={{ fontSize: 11.5, color: T.red, background: T.redL, borderRadius: 7, padding: "7px 10px", marginTop: 8, lineHeight: 1.45 }}>{err}</div> : null}
          </>)}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
            {done ? <button onClick={close} style={btnS(T.blu, "white")}>{t("itc.close")}</button> : (<>
              <button onClick={close} style={btnS("white", T.t2, T.b2)}>{t("itc.cancel")}</button>
              <button onClick={send} disabled={busy} style={btnS(T.blu, "white")}>{busy ? t("itc.sending") : t("itc.send")}</button>
            </>)}
          </div>
        </div>
      </div>
    </>
  );
}

function MaterialDetailDrawer({material,onClose,onEdit,onDelete,onIssue,onAddStock,isAdmin,focusGrnId,onChanged,canTypeChange}){
  const [led,setLed]=useState(null);   // khaate ka jawab — Aaya / Gaya / entry ki ginti
  const [unitFix,setUnitFix]=useState(false);   // "Stock ki unit theek karo" (Admin, 13 Oct 2026)
  // "Asset me badlo" (TASK-29) — galti se asset material ban kar chadha; request + Admin manzoori.
  const [tcOpen,setTcOpen]=useState(false);
  const [tcVer,setTcVer]=useState(0);
  const tc=useMatTypeChange(canTypeChange?material.id:null,tcVer);
  const totalIn=led?Number(led.total_in)||0:0;
  const totalOut=led?Number(led.total_out)||0:0;
  // Qty theek / GRN hatane ke baad stock khaate se taaza (list wala object purana rehta).
  const stockNow=led&&!led._err&&led.stock!=null?Number(led.stock)||0:material.qty;
  return (
    <>
      <BackClose onClose={onClose}/>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:400}}/>
      <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(560px,96vw)",background:T.surface,zIndex:401,boxShadow:"-6px 0 32px rgba(0,0,0,0.18)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .2s ease-out"}}>
        <div style={{background:T.sb,padding:"13px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:24}}>{getCategoryEmoji(material.category)}</span>
            <div>
              <div style={{fontSize:14,fontWeight:700,color:"white"}}>{material.name}</div>
              <div style={{fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:1}}>{material.category} · {material.location}</div>
            </div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><IcX size={14}/></button>
        </div>

        <div style={{padding:"14px 18px",borderBottom:`1px solid ${T.b1}`,flexShrink:0,background:T.surfaceB}}>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
            <div><div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",marginBottom:2}}>{t("common.stock")}</div>
              <div style={{fontSize:18,fontWeight:800,color:stockNow<=0?T.red:stockNow<material.minQty?T.amb:T.t1}}>{fmtN(stockNow)} <span style={{fontSize:10.5,fontWeight:400,color:T.t4}}>{material.unit}</span></div></div>
            <div><div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",marginBottom:2}}>{t("warehouse.total_in")}</div>
              <div style={{fontSize:18,fontWeight:700,color:T.grn}}>{fmtN(totalIn)}</div></div>
            <div><div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",marginBottom:2}}>{t("warehouse.total_out")}</div>
              <div style={{fontSize:18,fontWeight:700,color:T.amb}}>{fmtN(totalOut)}</div></div>
            <div><div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",marginBottom:2}}>{t("fuel.value")}</div>
              <div style={{fontSize:18,fontWeight:700,color:T.blu}}>₹{fmt(material.value)}</div></div>
          </div>
          {/* Teen alag ginti (3 Oct 2026): Theek = upar wala stock (issue isi se),
              Kharab / Kabad store me pade par kaam ke nahi, Repair me = vendor ke paas. */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10,marginTop:10,paddingTop:10,borderTop:`1px dashed ${T.b1}`}}>
            {[[t("warehouse.gt_b_good"),stockNow,T.grn],[t("warehouse.gt_b_damaged"),material.qty_damaged,T.amb],
              [t("warehouse.gt_b_scrap"),material.qty_scrap,T.slt],[t("warehouse.gt_b_repair_in"),material.qty_repair,T.pur]].map(([l,v,c])=>(
              <div key={l}><div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",marginBottom:2}}>{l}</div>
                <div style={{fontSize:14,fontWeight:700,color:Number(v)>0?c:T.t4}}>{fmtN(Number(v)||0)} <span style={{fontSize:10,fontWeight:400,color:T.t4}}>{material.unit}</span></div></div>
            ))}
          </div>
        </div>

        <div style={{padding:"10px 18px",borderBottom:`1px solid ${T.b1}`,flexShrink:0,display:"flex",gap:7,flexWrap:"wrap"}}>
          {onIssue&&<Btn onClick={()=>onIssue(material)} c={T.amb} icon={IcOut} size="sm">{t("mom.issue")}</Btn>}
          {onAddStock&&!material.has_opening&&<Btn onClick={()=>onAddStock(material)} c={T.grn} icon={IcIn} size="sm">{t("warehouse.add_stock")}</Btn>}
          {onEdit&&<GhostBtn onClick={()=>onEdit(material)} icon={IcEdit} c={T.blu}>{t("common.edit_2")}</GhostBtn>}
          {onDelete&&<GhostBtn onClick={()=>onDelete(material)} icon={IcTrash} c={T.red}>{t("warehouse.hatao")}</GhostBtn>}
          {canTypeChange&&stockNow>0&&!(tc&&tc.pending)&&<GhostBtn onClick={()=>setTcOpen(true)} c={T.t2}>{t("itc.btn_m2a")}</GhostBtn>}
          {isAdmin&&<GhostBtn onClick={()=>setUnitFix(true)} icon={IcEdit} c={T.pur}>{t("unit_fix.btn")}</GhostBtn>}
          {canTypeChange&&hasMatTypeChangeNote(tc)&&<div style={{flexBasis:"100%"}}><MatTypeChangeNote data={tc}/></div>}
        </div>

        <div style={{flex:1,overflowY:"auto",padding:"12px 18px"}}>
          <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:8,display:"flex",alignItems:"center",gap:5}}>
            <IcHist size={12} color={T.t3}/>{t("warehouse.movement_history_history", { history: led&&led.rows?led.rows.length:0 })}</div>
          <MaterialLedgerHistory material={{name:material.name,unit:material.unit,min_qty:material.minQty}} isAdmin={isAdmin}
            focusGrnId={focusGrnId} onData={setLed} onChanged={onChanged}/>
        </div>
      </div>
      {/* Unit badli to drawer ka material (unit, qty) purana — band karke list taaza */}
      {unitFix&&<StockUnitFixModal material={{id:material.id,name:material.name,unit:material.unit}}
        onClose={()=>setUnitFix(false)} onDone={()=>{onChanged&&onChanged();onClose&&onClose();}}/>}
      {/* Request gayi — drawer khula rahe, upar "pending" dikhe; stock Admin manzoori par hi badlega */}
      {tcOpen&&<MatTypeChangeModal item={{id:material.id,name:material.name,unit:material.unit,qty:stockNow}}
        onClose={()=>setTcOpen(false)} onDone={()=>setTcVer(v=>v+1)}/>}
    </>
  );
}

// ── STOCK TAB ─────────────────────────────────────────────────────
// ── SAB GODOWN EK NAZAR ME ─────────────────────────────────────
// Ek company ke kai godown alag jagah hote hain aur har ek ka apna
// incharge. Ye tab wahi ek sawaal ka jawab deta hai jo pehle kahin
// nahi milta tha: "kis godown me kitna maal pada hai, aur kahan
// dikkat hai" — bina har godown me ghus kar dekhe.
function WarehousesTab({data,activeId,onOpen}){
  if(!data) return <div style={{padding:"40px",textAlign:"center",color:T.t4,fontSize:12.5}}>{t("warehouse.loading_godown")}</div>;
  const list=data.warehouses||[];
  const tot=data.totals||{};
  if(list.length===0) return <div style={{padding:"40px",textAlign:"center",color:T.t4,fontSize:12.5}}>{t("warehouse.koi_godown_nahi")}</div>;
  return(
    <div style={{padding:"4px 0"}}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:12}}>
        {list.map(w=>{
          const on=String(w.id)===String(activeId);
          const hot=Number(w.low_stock_count)>0;
          return(
            <div key={w.id} onClick={()=>onOpen(w.id)}
              style={{background:"white",border:`1.5px solid ${on?T.blu:T.b1}`,borderLeft:`3px solid ${on?T.blu:hot?T.amb:T.grn}`,borderRadius:10,padding:"13px 15px",cursor:"pointer",boxShadow:on?"0 2px 8px rgba(37,99,235,.10)":"0 1px 3px rgba(0,0,0,.04)"}}>
              <div style={{display:"flex",alignItems:"flex-start",gap:8,marginBottom:9}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13.5,fontWeight:700,color:T.t1,display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}>
                    {w.name}
                    {/* "Default" ka nishaan nahi (3 Oct 2026) — user ke liye koi store pehle se chuna nahi jaata */}
                    {on?<span style={{fontSize:9,fontWeight:700,color:"white",background:T.blu,borderRadius:10,padding:"1px 7px"}}>{t("warehouse.khula_hua")}</span>:null}
                  </div>
                  <div style={{fontSize:10.5,color:T.t4,marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{w.address||"—"}</div>
                </div>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:9}}>
                <div><div style={{fontSize:9.5,color:T.t4,fontWeight:700,textTransform:"uppercase"}}>{t("common.total_value")}</div>
                  <div style={{fontSize:15,fontWeight:800,color:T.grn}}>₹{fmtN(w.total_value)}</div></div>
                <div><div style={{fontSize:9.5,color:T.t4,fontWeight:700,textTransform:"uppercase"}}>{t("team_schedule.total_items")}</div>
                  <div style={{fontSize:15,fontWeight:800,color:T.t1}}>{w.total_items}</div></div>
              </div>
              <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>
                {Number(w.low_stock_count)>0&&<span style={{fontSize:10,fontWeight:700,color:T.amb,background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:10,padding:"2px 8px"}}>{t("warehouse.low_stock")}: {w.low_stock_count}</span>}
                {Number(w.out_of_stock_count)>0&&<span style={{fontSize:10,fontWeight:700,color:T.red,background:T.redL,borderRadius:10,padding:"2px 8px"}}>{t("warehouse.khatam")}: {w.out_of_stock_count}</span>}
                {Number(w.pending_mrs)>0&&<span style={{fontSize:10,fontWeight:700,color:T.pur,background:T.purL,borderRadius:10,padding:"2px 8px"}}>{t("warehouse.pending_mrs")}: {w.pending_mrs}</span>}
              </div>
              <div style={{borderTop:`1px dashed ${T.b1}`,paddingTop:7,display:"flex",alignItems:"center",gap:6,fontSize:11,color:T.t3}}>
                <span style={{fontWeight:600}}>{t("warehouse.incharge")}:</span>
                {w.incharge_name
                  ? <span style={{color:T.t1,fontWeight:600}}>{w.incharge_name}{w.incharge_phone?<span style={{color:T.t4,fontWeight:400}}> · {w.incharge_phone}</span>:null}</span>
                  : <span style={{color:T.amb,fontWeight:600}}>{t("warehouse.incharge_nahi_laga")}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{marginTop:14,padding:"10px 14px",background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:9,display:"flex",gap:20,flexWrap:"wrap",fontSize:12,color:T.t3}}>
        <span>{t("warehouse.warehouses_tab")}: <b style={{color:T.t1}}>{tot.warehouses}</b></span>
        <span>{t("team_schedule.total_items")}: <b style={{color:T.t1}}>{tot.total_items}</b></span>
        <span>{t("common.total_value")}: <b style={{color:T.grn}}>₹{fmtN(tot.total_value)}</b></span>
        <span>{t("warehouse.low_stock")}: <b style={{color:Number(tot.low_stock_count)>0?T.amb:T.grn}}>{tot.low_stock_count}</b></span>
        <span>{t("warehouse.pending_mrs")}: <b style={{color:Number(tot.pending_mrs)>0?T.pur:T.grn}}>{tot.pending_mrs}</b></span>
      </div>
    </div>
  );
}

// "Hataye hue" — qty 0 par hataye item (soft delete). Delete se history nahi jaati,
// isliye yahin se item wapas laa sakte hain; warehouse_id api helper khud lagata hai.
function HiddenMaterialsModal({canRestore,onClose,onRestored}){
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(true);
  const [busyId,setBusyId]=useState(null);
  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const r=await api.get("/warehouse/materials?archived=1");
      setRows(r.success?(r.data||[]):[]);
    }catch(e){setRows([]);}
    setLoading(false);
  },[]);
  useEffect(()=>{load();},[load]);
  const restore=async(m)=>{
    setBusyId(m.id);
    try{
      const r=await api.post(`/warehouse/materials/${m.id}/restore`,{});
      if(r.success){
        if(r.message)alert(r.message);
        onRestored&&onRestored();   // main stock list dobara
        await load();               // hidden list se ye item hat jaaye
      }else alert(r.message||t("common.something_went_wrong"));
    }catch(e){alert(e.message);}
    setBusyId(null);
  };
  return (
    <ModalShell title={t("warehouse.hataye_hue")} sub={t("warehouse.hataye_hue_sub")} onClose={onClose} width={560}>
      {loading&&<div style={{textAlign:"center",padding:"20px",color:T.t4,fontSize:12}}>{t("common.loading")}</div>}
      {!loading&&rows.length===0&&<Empty label={t("warehouse.hataye_hue_khaali")}/>}
      {!loading&&rows.map(m=>(
        <div key={m.id} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 0",borderBottom:`1px solid ${T.b1}`}}>
          <span style={{fontSize:20}}>{getCategoryEmoji(m.category)}</span>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:13,fontWeight:700,color:T.t1}}>{m.name}</div>
            <div style={{fontSize:10.5,color:T.t4,marginTop:2}}>
              {[m.unit,m.category].filter(Boolean).join(" · ")} · {t("warehouse.hataya_kab",{date:fmtDate(m.archived_at)})}
            </div>
          </div>
          {canRestore&&<Btn size="sm" c={T.grn} disabled={busyId===m.id} onClick={()=>restore(m)}>{t("warehouse.wapas_laao")}</Btn>}
        </div>
      ))}
    </ModalShell>
  );
}

// Rack / Jagah (11 Oct 2026, T) — khaali ho to laal "Jagah likho" tag; kuch rokta nahi.
function LocLine({m,style}){
  const loc=String(m.location||"").trim();
  return loc
    ?<div title={loc} style={{fontSize:10,color:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",...style}}>📍 {loc}</div>
    :<div style={style}><span style={{fontSize:9.5,fontWeight:700,color:T.red,background:T.redL,border:`1px solid ${T.redM}`,padding:"1px 6px",borderRadius:9,whiteSpace:"nowrap"}}>{t("warehouse.location_add_tag")}</span></div>;
}
function StockTab({stock,grns,issues,onSelect,onAddMaterial,onAddStock,onIssue,onQuickRequest,onDispose,onHidden}){
  const [search,setSearch]=useState("");
  // Hissa D (19 Oct 2026): stock doosri unit me dekhna — unit card wale material par "⇄".
  const ucards=useUnitCards(stock.map(m=>m.name));
  const cardOf=(m)=>ucards[String(m.name||"").trim().toLowerCase()]||null;
  const anyCard=stock.some(m=>cardOf(m));
  const [allUnits,setAllUnits]=useState(false);
  const [cat,setCat]=useState("All");
  const [showLow,setShowLow]=useState(false);
  const [view,setView]=useState("group");
  const [sort,setSort]=useState("name");
  const [collapsed,setCollapsed]=useState({});

  // ── Movement velocity per material (from grns + issues transaction history) ──
  const velMap=useMemo(()=>{
    const m={};
    (grns||[]).forEach(g=>(g.items||[]).forEach(it=>{
      if(!it.matId) return;
      if(!m[it.matId]) m[it.matId]={inCount:0,outCount:0};
      m[it.matId].inCount++;
    }));
    (issues||[]).filter(i=>i.status!=="Cancelled").forEach(i=>(i.items||[]).forEach(it=>{
      if(!it.matId) return;
      if(!m[it.matId]) m[it.matId]={inCount:0,outCount:0};
      m[it.matId].outCount++;
    }));
    return m;
  },[grns,issues]);

  const getVel=(m)=>{
    const v=velMap[m.id]||{outCount:0};
    if(v.outCount>=5) return{label:t("warehouse.fast_moving"),icon:"🔥",c:"#DC2626",bg:"#FEF2F2"};
    if(v.outCount>=2) return{label:t("common.active"),icon:"⚡",c:T.blu,bg:T.bluL};
    return{label:t("warehouse.slow"),icon:"",c:T.t4,bg:T.surfaceB};
  };

  const getHealth=(m)=>{
    if(m.qty===0)              return{label:t("overview.out"),      c:"#EF4444",bg:"#FEF2F2",brd:"#FECACA",pri:0};
    if(m.qty<m.minQty)         return{label:t("fuel.low"),      c:T.amb,    bg:T.ambL,  brd:T.ambM,   pri:1};
    if(m.maxQty&&m.qty>m.maxQty*0.95) return{label:t("warehouse.high"),c:"#7C3AED",bg:"#F5F3FF",brd:"#DDD6FE",pri:3};
    return                            {label:"OK",       c:T.grn,    bg:T.grnL,  brd:T.grnM,   pri:2};
  };

  // Stock bar: shows fill vs max (or 3×min as proxy). Amber tick marks min threshold.
  const getBar=(m)=>{
    const cap=m.maxQty||(m.minQty*3)||(m.qty*2)||100;
    const pct=Math.min(100,(m.qty/cap)*100);
    const minPct=m.minQty?Math.min(100,(m.minQty/cap)*100):0;
    const color=m.qty===0?"#EF4444":m.qty<m.minQty?T.amb:T.grn;
    return{pct,minPct,color,cap};
  };

  // Filter ki category stock ki rows se hi — server Library wali category deta hai
  // (12 Oct 2026); pehle ye pakki list thi, Library ki category ("Steel") usme nahi thi.
  const catOptions=useMemo(()=>{
    // Ek category ek hi baar ("Other" / "OTHER" / "Pipe ") — server bhi ek naam deta hai (13 Oct 2026)
    const seen=new Map();
    (stock||[]).forEach(m=>{const l=String(m.category||"").trim();const k=l.toLowerCase();if(l&&!seen.has(k))seen.set(k,l);});
    if(cat!=="All"&&!seen.has(String(cat).trim().toLowerCase())) seen.set(String(cat).trim().toLowerCase(),cat);
    const s=new Set(seen.values());
    return ["All",...[...s].sort((a,b)=>a.localeCompare(b))];
  },[stock,cat]);

  const filtered=stock
    .filter(m=>{
      if(cat!=="All"&&String(m.category||"").trim().toLowerCase()!==String(cat).trim().toLowerCase()) return false;
      if(showLow&&m.qty>=m.minQty) return false;
      if(search&&!m.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    })
    .sort((a,b)=>{
      if(sort==="qty")   return a.qty-b.qty;
      if(sort==="value") return (b.value||0)-(a.value||0);
      if(sort==="low"){
        const [ah,bh]=[getHealth(a).pri,getHealth(b).pri];
        if(ah!==bh) return ah-bh;
      }
      return a.name.localeCompare(b.name);
    });

  // Category groups for group view (cheap — plain compute each render)
  const groups={};
  filtered.forEach(m=>{
    const k=m.category||"Uncategorized";
    if(!groups[k]) groups[k]=[];
    groups[k].push(m);
  });

  const toggleGroup=k=>setCollapsed(p=>({...p,[k]:!p[k]}));

  // Summary totals
  const totalVal=filtered.reduce((s,m)=>s+(m.value||0),0);
  const lowCount=filtered.filter(m=>m.qty>0&&m.qty<m.minQty).length;
  const outCount=filtered.filter(m=>m.qty===0).length;

  // ── Mini stock bar (used in group rows) ──
  const MiniBar=({m})=>{
    const {pct,minPct,color}=getBar(m);
    return(
      <div style={{position:"relative",height:4,background:T.b1,borderRadius:2,width:80,flexShrink:0}}>
        <div style={{position:"absolute",left:0,top:0,height:"100%",width:pct+"%",background:color,borderRadius:2}}/>
        {minPct>0&&<div style={{position:"absolute",left:minPct+"%",top:-2,height:8,width:2,background:"#94A3B8",borderRadius:1}} title={"Min: "+m.minQty}/>}
      </div>
    );
  };

  return(
    <div>
      {/* ── Toolbar ── */}
      <div style={{display:"flex",gap:8,marginBottom:14,alignItems:"center",flexWrap:"wrap"}}>
        <div style={{position:"relative",flex:1,minWidth:200}}>
          <span style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><IcSearch size={13} color={T.t4}/></span>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("common.search_material")}
            style={{width:"100%",height:33,padding:"0 9px 0 28px",borderRadius:7,border:`1.5px solid ${search?T.blu:T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
        </div>
        <PickSelect value={cat} onChange={e=>setCat(e.target.value)}
          style={{height:33,padding:"0 10px",borderRadius:7,border:`1.5px solid ${cat!=="All"?T.blu:T.b1}`,background:cat!=="All"?T.bluL:T.surface,fontSize:12,color:cat!=="All"?T.blu:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit"}}>
          {catOptions.map(c=><option key={c}>{c}</option>)}
        </PickSelect>
        <button onClick={()=>setShowLow(s=>!s)}
          style={{height:33,padding:"0 11px",borderRadius:7,border:`1.5px solid ${showLow?"#EF4444":T.b1}`,background:showLow?"#FEF2F2":T.surface,color:showLow?"#EF4444":T.t3,fontSize:12,fontWeight:showLow?700:400,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
          <IcAlert size={12} color={showLow?"#EF4444":T.t4}/> {t("warehouse.low_stock")}
        </button>
        {anyCard&&(
          <button onClick={()=>setAllUnits(s=>!s)} title={t("unitcard.view_other")}
            style={{height:33,padding:"0 11px",borderRadius:7,border:`1.5px solid ${allUnits?T.blu:T.b1}`,background:allUnits?T.bluL:T.surface,color:allUnits?T.blu:T.t3,fontSize:12,fontWeight:allUnits?700:500,cursor:"pointer",fontFamily:"inherit"}}>
            ⇄ {t("unitcard.view_all")}
          </button>
        )}
        <PickSelect value={sort} onChange={e=>setSort(e.target.value)}
          style={{height:33,padding:"0 10px",borderRadius:7,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,color:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit"}}>
          <option value="name">{t("warehouse.sort_name")}</option>
          <option value="qty">{t("warehouse.sort_qty")}</option>
          <option value="value">{t("warehouse.sort_value")}</option>
          <option value="low">{t("warehouse.sort_alerts_first")}</option>
        </PickSelect>
        <div style={{display:"flex",gap:2,background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,padding:3}}>
          {[["group","≡≡","Grouped by category"],["grid","⊞","Card grid"],["list","☰","Compact list"]].map(([id,ico,ttl])=>(
            <button key={id} onClick={()=>setView(id)} title={ttl}
              style={{width:30,height:27,borderRadius:5,border:"none",background:view===id?T.blu:"none",color:view===id?"white":T.t3,fontSize:12,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
              {ico}
            </button>
          ))}
        </div>
        {/* Kharab / Kabad / Repair maal nikalna — approval se (3 Oct 2026) */}
        {onDispose&&stock.some(m=>Number(m.qty_damaged)>0||Number(m.qty_scrap)>0||Number(m.qty_repair)>0)&&(
          <GhostBtn onClick={onDispose} c={T.amb}>{t("warehouse.gt_dispose_btn")}</GhostBtn>
        )}
        {/* Hataye hue item ki list — sabko dikhti hai, "Wapas laao" sirf Delete tick wale ko */}
        {onHidden&&<GhostBtn onClick={onHidden}>{t("warehouse.hataye_hue")}</GhostBtn>}
        {onAddMaterial&&<Btn onClick={onAddMaterial} c={T.blu} icon={IcAdd} size="sm">{t("warehouse.new_material")}</Btn>}
      </div>

      {/* ── Summary strip ── */}
      <div style={{display:"flex",gap:10,marginBottom:14,alignItems:"center",fontSize:11.5,color:T.t3,flexWrap:"wrap"}}>
        <span style={{fontWeight:600,color:T.t2}}>{filtered.length} item{filtered.length!==1?"s":""}</span>
        <span style={{color:T.b2}}>·</span>
        <span>{t("warehouse.fmt_total_value", { fmt: fmt(totalVal) })}</span>
        {outCount>0&&<><span style={{color:T.b2}}>·</span><span style={{color:"#EF4444",fontWeight:700,background:"#FEF2F2",padding:"2px 9px",borderRadius:20,border:"1px solid #FECACA",fontSize:11}}>{t("warehouse.outcount_out_of_stock", { outCount })}</span></>}
        {lowCount>0&&<><span style={{color:T.b2}}>·</span><span style={{color:T.amb,fontWeight:700,background:T.ambL,padding:"2px 9px",borderRadius:20,border:`1px solid ${T.ambM}`,fontSize:11}}>{t("warehouse.lowcount_low_stock", { lowCount })}</span></>}
        {cat!=="All"&&<span style={{background:T.bluL,color:T.blu,fontSize:10,fontWeight:600,padding:"2px 8px",borderRadius:20,border:`1px solid ${T.bluM}`}}>{cat}</span>}
      </div>

      {filtered.length===0&&(
        <Empty label={stock.length===0?t("warehouse.stock_me_kuch_nahi"):t("warehouse.filter_ke_andar_koi_item_nahi")}
          sub={stock.length===0?t("warehouse.new_material_se_sku_add_karke"):""}/>
      )}

      {/* ══════════════════════════════════════════════
          GROUP VIEW — default, grouped by category
          ══════════════════════════════════════════════ */}
      {view==="group"&&filtered.length>0&&(
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          {Object.entries(groups).map(([gKey,items])=>{
            const isCol=collapsed[gKey];
            const gVal=items.reduce((s,m)=>s+(m.value||0),0);
            const gLow=items.filter(m=>m.qty<m.minQty).length;
            const gOut=items.filter(m=>m.qty===0).length;
            return(
              <div key={gKey} style={{background:T.surface,borderRadius:10,border:`1px solid ${gOut>0?"#FECACA":gLow>0?T.ambM:T.b1}`,overflow:"hidden",boxShadow:"0 1px 4px rgba(0,0,0,0.04)"}}>

                {/* Group header */}
                <div onClick={()=>toggleGroup(gKey)}
                  style={{display:"flex",alignItems:"center",gap:10,padding:"10px 16px",background:T.surfaceB,cursor:"pointer",borderBottom:isCol?"none":`1px solid ${T.b1}`,userSelect:"none"}}>
                  <span style={{fontSize:17}}>{getCategoryEmoji(gKey)}</span>
                  <span style={{fontSize:12.5,fontWeight:700,color:T.t1,flex:1,letterSpacing:"-.2px"}}>{gKey}</span>
                  <span style={{fontSize:11,color:T.t4}}>{items.length} item{items.length!==1?"s":""}</span>
                  <span style={{color:T.b2,fontSize:10}}>·</span>
                  <span style={{fontSize:11,fontWeight:600,color:T.blu}}>₹{fmt(gVal)}</span>
                  {gOut>0&&<span style={{fontSize:10,color:"#EF4444",fontWeight:700,background:"#FEF2F2",padding:"2px 7px",borderRadius:10,border:"1px solid #FECACA"}}>🔴 {gOut} out</span>}
                  {gLow>0&&<span style={{fontSize:10,color:T.amb,fontWeight:700,background:T.ambL,padding:"2px 7px",borderRadius:10,border:`1px solid ${T.ambM}`}}>⚠ {gLow} low</span>}
                  <span style={{fontSize:13,color:T.t4,transform:isCol?"rotate(-90deg)":"rotate(0)",transition:"transform .2s",display:"inline-block"}}>▾</span>
                </div>

                {/* Material rows */}
                {!isCol&&items.map((m,idx)=>{
                  const h=getHealth(m);
                  const v=getVel(m);
                  const val=m.value||0;
                  return(
                    <div key={m.id}
                      style={{display:"grid",gridTemplateColumns:"4px 40px 1fr 96px 86px auto 112px",alignItems:"center",borderBottom:idx<items.length-1?`1px solid ${T.b1}`:"none",cursor:"pointer",minHeight:50,transition:"background .1s"}}
                      onClick={()=>onSelect(m)}
                      onMouseEnter={e=>e.currentTarget.style.background="#EFF6FF55"}
                      onMouseLeave={e=>e.currentTarget.style.background="transparent"}>

                      {/* Health strip */}
                      <div style={{alignSelf:"stretch",background:h.label==="OK"?T.grn+"40":h.c+"BB"}}/>

                      {/* Emoji */}
                      <div style={{textAlign:"center",fontSize:17,paddingLeft:2}}>{getCategoryEmoji(m.category)}</div>

                      {/* Name + mini bar */}
                      <div style={{padding:"8px 10px 8px 6px",minWidth:0}}>
                        <div style={{fontSize:12.5,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.name}</div>
                        <LocLine m={m} style={{marginTop:2}}/>
                        <div style={{marginTop:5,display:"flex",alignItems:"center",gap:7}}>
                          <MiniBar m={m}/>
                          <span style={{fontSize:9,color:T.t4,whiteSpace:"nowrap"}}>
                            {m.minQty?`min ${fmtN(m.minQty)}`:"—"}
                            {m.maxQty?` / ${fmtN(m.maxQty)}`:""}
                          </span>
                          <BucketChips m={m}/>
                        </div>
                      </div>

                      {/* Qty */}
                      <div style={{textAlign:"right",paddingRight:14}}>
                        <span style={{fontSize:16,fontWeight:600,color:h.label==="Out"?"#EF4444":h.label==="Low"?T.amb:T.t1,letterSpacing:"-0.1px",lineHeight:1}}>{fmtN(m.qty)}</span>
                        <span style={{fontSize:10,color:T.t4,marginLeft:3}}>{m.unit}</span>
                        <UnitViewChip card={cardOf(m)} qty={m.qty} unit={m.unit} open={allUnits}/>
                        {h.label!=="OK"&&<div style={{fontSize:8.5,color:h.c,fontWeight:700,marginTop:2,textTransform:"uppercase",letterSpacing:".3px"}}>{h.label==="Out"?t("warehouse.out_of_stock"):h.label==="Low"?t("warehouse.below_min"):h.label}</div>}
                      </div>

                      {/* Value */}
                      <div style={{textAlign:"right",paddingRight:14}}>
                        <div style={{fontSize:12,fontWeight:700,color:T.blu}}>₹{fmt(val)}</div>
                        <div style={{fontSize:9.5,color:T.t4}}>@₹{fmtN(m.rate)}/{m.unit}</div>
                      </div>

                      {/* Velocity (only fast/active) */}
                      <div style={{paddingRight:10,minWidth:70}}>
                        {v.label!=="Slow"&&(
                          <span style={{fontSize:9.5,fontWeight:700,color:v.c,background:v.bg,padding:"2px 7px",borderRadius:10,border:`1px solid ${v.c}33`,whiteSpace:"nowrap"}}>
                            {v.icon} {v.label}
                          </span>
                        )}
                      </div>

                      {/* Quick actions */}
                      <div style={{display:"flex",gap:5,paddingRight:12,justifyContent:"flex-end"}} onClick={e=>e.stopPropagation()}>
                        {onAddStock&&!m.has_opening&&(
                          <button onClick={()=>onAddStock(m)} title={t("warehouse.add_stock")}
                            style={{width:28,height:28,borderRadius:7,background:T.grnL,border:`1px solid ${T.grnM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,color:T.grn,fontWeight:700}}>+</button>
                        )}
                        {onIssue&&(
                          <button onClick={()=>onIssue(m)} title={t("warehouse.issue_to_project")}
                            style={{width:28,height:28,borderRadius:7,background:T.ambL,border:`1px solid ${T.ambM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:T.amb}}>↓</button>
                        )}
                        {onQuickRequest&&(
                          <button onClick={()=>onQuickRequest(m)} title={t("warehouse.request_to_procurement")}
                            style={{width:28,height:28,borderRadius:7,background:T.purL,border:`1px solid ${T.purM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:T.pur}}>
                            <IcMR size={13} color={T.pur}/>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* ══════════════════════════════════════════
          GRID VIEW — compact cards, grouped by category
          ══════════════════════════════════════════ */}
      {view==="grid"&&filtered.length>0&&(
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          {Object.entries(groups).map(([gKey,items])=>{
            const isCol=collapsed[gKey];
            const gVal=items.reduce((s,m)=>s+(m.value||0),0);
            const gLow=items.filter(m=>m.qty<m.minQty).length;
            const gOut=items.filter(m=>m.qty===0).length;
            return(
              <div key={gKey}>
                {/* Category header */}
                <div onClick={()=>toggleGroup(gKey)}
                  style={{display:"flex",alignItems:"center",gap:9,padding:"6px 4px 8px",cursor:"pointer",userSelect:"none",borderBottom:`1px solid ${T.b1}`,marginBottom:isCol?0:10}}>
                  <span style={{fontSize:15}}>{getCategoryEmoji(gKey)}</span>
                  <span style={{fontSize:12,fontWeight:700,color:T.t1,letterSpacing:"-.2px"}}>{gKey}</span>
                  <span style={{fontSize:10.5,color:T.t4}}>{items.length}</span>
                  <span style={{color:T.b2,fontSize:9}}>·</span>
                  <span style={{fontSize:10.5,fontWeight:600,color:T.blu}}>₹{fmt(gVal)}</span>
                  {gOut>0&&<span style={{fontSize:9.5,color:"#EF4444",fontWeight:700,background:"#FEF2F2",padding:"1px 6px",borderRadius:9,border:"1px solid #FECACA"}}>🔴 {gOut}</span>}
                  {gLow>0&&<span style={{fontSize:9.5,color:T.amb,fontWeight:700,background:T.ambL,padding:"1px 6px",borderRadius:9,border:`1px solid ${T.ambM}`}}>⚠ {gLow}</span>}
                  <span style={{flex:1}}/>
                  <span style={{fontSize:12,color:T.t4,transform:isCol?"rotate(-90deg)":"rotate(0)",transition:"transform .2s",display:"inline-block"}}>▾</span>
                </div>

                {/* Compact card grid */}
                {!isCol&&(
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(178px,1fr))",gap:9}}>
                    {items.map(m=>{
                      const h=getHealth(m);
                      const v=getVel(m);
                      const val=m.value||0;
                      const {pct,minPct,color:barColor}=getBar(m);
                      return(
                        <div key={m.id} onClick={()=>onSelect(m)}
                          style={{background:T.surface,borderRadius:9,border:`1px solid ${h.label!=="OK"?h.brd:T.b1}`,borderLeft:`3px solid ${h.c}`,padding:"10px 11px",cursor:"pointer",transition:"all .15s",boxShadow:"0 1px 3px rgba(0,0,0,0.04)",position:"relative"}}
                          onMouseEnter={e=>{e.currentTarget.style.boxShadow="0 3px 10px rgba(0,0,0,0.09)";e.currentTarget.style.transform="translateY(-1px)";}}
                          onMouseLeave={e=>{e.currentTarget.style.boxShadow="0 1px 3px rgba(0,0,0,0.04)";e.currentTarget.style.transform="";}}>

                          {/* name row */}
                          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:8,minWidth:0}}>
                            <span style={{fontSize:15,flexShrink:0}}>{getCategoryEmoji(m.category)}</span>
                            <div style={{fontSize:11.5,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",flex:1}}>{m.name}</div>
                            {v.label!=="Slow"&&<span title={v.label} style={{fontSize:11,flexShrink:0}}>{v.icon}</span>}
                          </div>

                          {/* qty — clean, not heavy */}
                          <div style={{display:"flex",alignItems:"baseline",gap:3,marginBottom:7}}>
                            <span style={{fontSize:19,fontWeight:700,color:h.label==="Out"?"#EF4444":h.label==="Low"?T.amb:T.t1,letterSpacing:"-.3px",lineHeight:1}}>{fmtN(m.qty)}</span>
                            <span style={{fontSize:10.5,color:T.t4}}>{m.unit}</span>
                            {h.label!=="OK"&&<span style={{fontSize:8.5,color:h.c,fontWeight:700,background:h.bg,padding:"1px 5px",borderRadius:5,marginLeft:"auto"}}>{h.label==="Out"?"OUT":h.label.toUpperCase()}</span>}
                          </div>
                          <UnitViewChip card={cardOf(m)} qty={m.qty} unit={m.unit} open={allUnits} align="left"/>

                          <LocLine m={m} style={{marginBottom:6}}/>
                          <BucketChips m={m} style={{marginBottom:6}}/>
                          {/* stock bar */}
                          <div style={{position:"relative",height:4,background:T.b1,borderRadius:2,marginBottom:8}}>
                            <div style={{position:"absolute",left:0,top:0,height:"100%",width:pct+"%",background:barColor,borderRadius:2}}/>
                            {minPct>0&&<div style={{position:"absolute",left:minPct+"%",top:-2.5,height:9,width:2,background:"#94A3B8",borderRadius:1}} title={"Min: "+m.minQty}/>}
                          </div>

                          {/* footer: value + quick actions */}
                          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",paddingTop:7,borderTop:`1px solid ${T.b1}`}}>
                            <span style={{fontSize:11.5,fontWeight:600,color:T.blu}}>₹{fmt(val)}</span>
                            <div style={{display:"flex",gap:4}} onClick={e=>e.stopPropagation()}>
                              {onAddStock&&!m.has_opening&&(
                                <button onClick={()=>onAddStock(m)} title={t("warehouse.add_stock")}
                                  style={{width:23,height:23,borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:T.grn,fontWeight:700}}>+</button>
                              )}
                              {onIssue&&(
                                <button onClick={()=>onIssue(m)} title={t("warehouse.issue_to_project")}
                                  style={{width:23,height:23,borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,color:T.amb}}>↓</button>
                              )}
                              {onQuickRequest&&(
                                <button onClick={()=>onQuickRequest(m)} title={t("warehouse.request_to_procurement")}
                                  style={{width:23,height:23,borderRadius:6,background:T.purL,border:`1px solid ${T.purM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:T.pur}}>
                                  <IcMR size={11} color={T.pur}/>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ══════════════════════════════════════════
          LIST VIEW — compact table
          ══════════════════════════════════════════ */}
      {view==="list"&&filtered.length>0&&(
        <div className="gbf-box" style={{background:T.surface,borderRadius:10,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
          <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"4px 50px 1fr 130px 120px 100px 100px 90px",padding:"8px 14px",background:T.sb,gap:8,alignItems:"center"}}>
            {["","Code","Material",t("warehouse.location"),"Category","Stock","Value","Status"].map((h,i)=>(
              <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px"}}>{h}</span>
            ))}
          </div>
          {filtered.map(m=>{
            const h=getHealth(m);
            const v=getVel(m);
            return(
              <div key={m.id} onClick={()=>onSelect(m)}
                style={{display:"grid",gridTemplateColumns:"4px 50px 1fr 130px 120px 100px 100px 90px",padding:"9px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",cursor:"pointer",transition:"background .1s",gap:8}}
                onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB}
                onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <div style={{alignSelf:"stretch",background:h.label==="OK"?T.grn+"44":h.c+"99",borderRadius:0}}/>
                <span style={{fontSize:10.5,color:T.t4,fontFamily:"monospace"}}>#{m.id}</span>
                <div style={{display:"flex",alignItems:"center",gap:7,minWidth:0}}>
                  <span style={{fontSize:15}}>{getCategoryEmoji(m.category)}</span>
                  <div style={{minWidth:0}}>
                    <div style={{fontSize:12.5,fontWeight:500,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.name}</div>
                    {v.label!=="Slow"&&<span style={{fontSize:9,color:v.c,fontWeight:700}}>{v.icon} {v.label}</span>}
                    <BucketChips m={m}/>
                  </div>
                </div>
                <LocLine m={m}/>
                <span style={{fontSize:11,color:T.t3}}>{m.category}</span>
                <div>
                  <span style={{fontSize:13,fontWeight:700,color:h.label==="Out"?"#EF4444":h.label==="Low"?T.amb:T.t1}}>{fmtN(m.qty)}</span>
                  <span style={{fontSize:10,color:T.t4,marginLeft:3}}>{m.unit}</span>
                  <UnitViewChip card={cardOf(m)} qty={m.qty} unit={m.unit} open={allUnits} align="left"/>
                </div>
                <span style={{fontSize:12.5,fontWeight:600,color:T.blu}}>₹{fmt(m.value||0)}</span>
                {h.label!=="OK"
                  ?<Pill label={h.label==="Out"?t("warehouse.out_of_stock_2"):t("fuel.low")} c={h.c} bg={h.bg} brd={h.brd}/>
                  :<span style={{fontSize:10,color:T.t4}}>—</span>
                }
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── GRN TAB ────────────────────────────────────────────────────────
function GrnTab({grns,onNew,onVerify,onChanged}){
  const [sel,setSel]=useState(null);
  const STATUS_S={"Verified":{c:T.grn,bg:T.grnL,brd:T.grnM},"Partial":{c:T.amb,bg:T.ambL,brd:T.ambM},"Pending":{c:T.slt,bg:T.sltL,brd:T.b2},"Cancelled":{c:T.red,bg:T.redL,brd:T.red}};
  return(
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
        <span style={{fontSize:12,fontWeight:600,color:T.t2}}>{t("warehouse.grns_receipts", { grns: grns.length })}</span>
        {onNew&&<Btn onClick={onNew} c={T.blu} icon={IcAdd} size="sm">{t("warehouse.new_grn")}</Btn>}
      </div>
      {grns.length===0?<Empty label={t("warehouse.koi_grn_nahi")} sub={t("warehouse.naya_grn_bana_ke_material_receive")}/>:(
        <div className="gbf-box" style={{background:T.surface,borderRadius:9,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
          <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"100px 90px 1fr 110px 100px 90px",padding:"7px 14px",background:T.sb,gap:8}}>
            {["GRN No","Date","Vendor","PO No","Total","Status"].map((h,i)=>(
              <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px"}}>{h}</span>
            ))}
          </div>
          {grns.map(g=>{
            const ss=STATUS_S[g.status]||STATUS_S["Pending"];
            const isReturn=g.source==="Return";
            return(
              <div key={g.id} onClick={()=>setSel(g)}
                style={{display:"grid",gridTemplateColumns:"100px 90px 1fr 110px 100px 90px",padding:"10px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",cursor:"pointer",transition:"background .1s",borderLeft:isReturn?`3px solid ${T.cyn}`:"3px solid transparent",gap:8}}
                onMouseEnter={e=>e.currentTarget.style.background=T.bluL+"77"}
                onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <span style={{fontSize:11.5,fontWeight:700,color:isReturn?T.cyn:T.blu,fontFamily:"monospace"}}>{g.id}</span>
                <span style={{fontSize:11.5,color:T.t3}}>{g.date}<DarjTag at={g.created_at} biz={g._biz}/></span>
                <div style={{minWidth:0,display:"flex",alignItems:"center",gap:6}}>
                  {isReturn&&<span style={{fontSize:10,padding:"1px 7px",borderRadius:10,background:T.cynL,color:T.cyn,fontWeight:600,border:`1px solid ${T.cynM}`,whiteSpace:"nowrap"}}>{t("warehouse.return")}</span>}
                  <span style={{fontSize:12,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{g.vendor}</span>
                </div>
                <span style={{fontSize:11,color:T.t4,fontFamily:"monospace"}}>{g.poNo}</span>
                <span style={{fontSize:12.5,fontWeight:600,color:T.t1}}>₹{fmt(g.total)}</span>
                <Pill label={g.cancelled_at?t("warehouse.grnc_cancelled_tag"):g.status} c={ss.c} bg={ss.bg} brd={ss.brd}/>
              </div>
            );
          })}
        </div>
      )}
      {sel&&<GRNDetailDrawer grn={sel} onClose={()=>setSel(null)} onVerify={onVerify} onChanged={onChanged}/>}
    </div>
  );
}

// ── UPAR KI JAANKARI BADLO (Entry Edit Phase 2, 26 Nov 2026) ─────────
// Store ki GRN / issue / transfer: sirf tareekh, vendor / PO, remark, kisko /
// driver. Matra / material / jagah nahi (stock aur zimmedari hilti hai) — wo
// badalna ho to cancel karke dobara. Button server ke niyam se (GET
// /entry-edit/mode): Store Edit tick / admin seedha, banane wala samay ke andar
// seedha, baad me manzoori se. Jawab na mile to Store Edit tick.
// fields: [{k, label, type: "date" | "text" | "tel" | "area"}]; values = abhi ki value.
const ymdOf=(v)=>(v?String(v).slice(0,10):"");
function StoreInfoEdit({entity,id,url,fields,values,cancelled,onSaved}){
  const [ee,setEe]=useState(null);
  const [rev,setRev]=useState(0);
  const [form,setForm]=useState(null);
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState("");
  useEffect(()=>{
    setForm(null); setErr("");
    if(!id||cancelled){ setEe(null); return undefined; }
    let dead=false;
    fetchEditMode(entity,id).then(m=>{ if(!dead) setEe(m); });
    return ()=>{ dead=true; };
  },[entity,id,rev,cancelled]);
  if(cancelled) return null;
  const ui=ee?editUi(ee,t("entry_edit.btn_edit")):{show:can("Warehouse","edit"),disabled:false,label:t("entry_edit.btn_edit"),hint:"",warn:"",note:""};
  if(!form&&!ui.show&&!ui.hint&&!ui.note) return null;
  const orig=()=>Object.fromEntries(fields.map(f=>[f.k,f.type==="date"?ymdOf(values[f.k]):(values[f.k]==null?"":String(values[f.k]))]));
  const save=async()=>{
    if(busy) return;
    setErr("");
    const o=orig(),body={};
    for(const f of fields){ const v=String(form[f.k]??"").trim(); if(v!==String(o[f.k]).trim()) body[f.k]=v; }
    if(body.date!==undefined&&!body.date){ setErr(t("entry_edit.date_required")); return; }
    if(!Object.keys(body).length){ setErr(t("entry_edit.no_change")); return; }
    setBusy(true);
    const r=await saveWithEditRule(b=>api.put(url,b),body);
    setBusy(false);
    if(r.cancelled) return;
    if(!r.success){ setErr(r.message||t("entry_edit.save_failed")); return; }
    const toast=window.toast;
    if(r.pending){ if(toast?.success) toast.success(r.message||t("entry_edit.sent")); else alert(r.message||t("entry_edit.sent")); }
    else { if(toast?.success) toast.success(r.message||t("entry_edit.saved")); onSaved&&onSaved(r.data||null); }
    setForm(null); setRev(x=>x+1);
  };
  const lbl={fontSize:10,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4};
  if(!form) return (
    <div data-testid="store-info-bar" style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:12}}>
      <div style={{flex:"1 1 200px",fontSize:11.5,lineHeight:1.45,color:ui.disabled?T.amb:T.t3,fontWeight:ui.disabled?700:400}}>{ui.hint||ui.note}</div>
      {ui.show&&(
        <button onClick={()=>{ setErr(""); setForm(orig()); }} disabled={ui.disabled}
          style={{padding:"7px 13px",borderRadius:7,background:T.surface,border:`1.5px solid ${ui.disabled?T.b1:T.blu}`,color:ui.disabled?T.t4:T.blu,fontSize:12,fontWeight:700,cursor:ui.disabled?"not-allowed":"pointer",fontFamily:"inherit"}}>
          {ui.label}
        </button>
      )}
    </div>
  );
  return (
    <div data-testid="store-info-form" style={{padding:"12px 14px",background:T.surface,border:`1px solid ${T.b1}`,borderLeft:`3px solid ${T.blu}`,borderRadius:8,marginBottom:14}}>
      <div style={{fontSize:12.5,fontWeight:700,color:T.t1,marginBottom:3}}>{t("entry_edit.store_title")}</div>
      <div style={{fontSize:11.5,color:T.t3,marginBottom:10,lineHeight:1.45}}>{ui.hint?ui.hint+" · ":""}{t("entry_edit.store_hint")}</div>
      {ui.warn&&<div style={{padding:"7px 10px",background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:6,fontSize:11.5,color:T.amb,fontWeight:600,marginBottom:10}}>⚠ {t("entry_edit.admin_lock",{lock:ui.warn})}</div>}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
        {fields.map(f=>(
          <div key={f.k} style={{gridColumn:f.type==="area"?"span 2":undefined,minWidth:0}}>
            <label style={lbl}>{f.label}</label>
            {f.type==="area"
              ?<textarea value={form[f.k]} rows={2} onChange={e=>{const v=e.target.value;setForm(p=>({...p,[f.k]:v}));}}
                  style={{width:"100%",padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical"}}/>
              :<Input type={f.type||"text"} value={form[f.k]} onChange={e=>{const v=e.target.value;setForm(p=>({...p,[f.k]:v}));}}/>}
          </div>
        ))}
      </div>
      {err&&<div style={{marginTop:8,padding:"7px 10px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:6,fontSize:11.5,color:T.red,fontWeight:600}}>{err}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:12}}>
        <GhostBtn onClick={()=>{ if(!busy){ setForm(null); setErr(""); } }}>{t("common.cancel")}</GhostBtn>
        <Btn size="sm" onClick={save} disabled={busy}>{busy?t("common.saving"):(ee&&ee.mode==="request"?t("entry_edit.send_approval"):t("common.save"))}</Btn>
      </div>
    </div>
  );
}

// ── CHALLAN / MATRA / ITEM BADLO (RKU-001, 7 Dec 2026) ───────────────
// Vendor se aayi store GRN me galat challan no., matra ya item — pehle poori GRN
// hata kar dobara chadhani padti thi. Ab yahin: PUT /warehouse/grn/:id/lines
// (store ka stock, order (MR / PO) aur Finance ki GRN server ek saath badalta hai).
// Button server ke niyam se (wh_grn_lines); kya badal sakta hai aur kyun nahi —
// GET /warehouse/grn/:id/edit-info. Rate yahan nahi badalta.
const sameUnit=(a,b)=>String(a||"").trim().toLowerCase()===String(b||"").trim().toLowerCase();
export function StoreGrnLinesEdit({id,cancelled,onSaved}){
  const [ee,setEe]=useState(null);
  const [rev,setRev]=useState(0);
  const [info,setInfo]=useState(null);
  const [form,setForm]=useState(null);   // { challan, lines: { [lineId]: { qty, mat } } }
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState("");
  useEffect(()=>{
    setForm(null); setInfo(null); setErr("");
    if(!id||cancelled){ setEe(null); return undefined; }
    let dead=false;
    fetchEditMode("wh_grn_lines",id).then(m=>{ if(!dead) setEe(m); });
    return ()=>{ dead=true; };
  },[id,rev,cancelled]);
  if(cancelled) return null;
  const label=t("entry_edit.grn_lines_btn");
  const ui=ee?editUi(ee,label):{show:can("Warehouse","edit"),disabled:false,label,hint:"",warn:"",note:""};
  if(!form&&!ui.show&&!ui.hint&&!ui.note) return null;
  const open=async()=>{
    if(busy) return;
    setErr(""); setBusy(true);
    let r=null;
    try{ r=await api.get(`/warehouse/grn/${id}/edit-info`); }catch(_){ r=null; }
    setBusy(false);
    if(!r||!r.success||!r.data){ setErr((r&&r.message)||t("entry_edit.save_failed")); return; }
    if(!r.data.editable){ setErr(r.data.block||t("entry_edit.save_failed")); return; }
    setInfo(r.data);
    setForm({challan:r.data.challan_no||"",lines:Object.fromEntries((r.data.lines||[]).map(l=>[l.id,{qty:String(l.received_qty),mat:l.material_id==null?"":String(l.material_id)}]))});
  };
  const setLine=(lid,patch)=>setForm(p=>({...p,lines:{...p.lines,[lid]:{...p.lines[lid],...patch}}}));
  const save=async()=>{
    if(busy) return;
    setErr("");
    const body={};
    const ch=String(form.challan||"").trim();
    if(!ch){ setErr(t("entry_edit.grn_lines_challan_required")); return; }
    if(ch!==String(info.challan_no||"").trim()) body.challan_no=ch;
    const items=[];
    for(const l of info.lines){
      const f=form.lines[l.id]||{};
      const q=Number(f.qty);
      if(!(q>0)){ setErr(t("entry_edit.grn_lines_qty_bad",{name:l.material_name})); return; }
      if(q+0.0005<Number(l.consumed_qty||0)){ setErr(l.material_name+": "+t("entry_edit.grn_lines_consumed",{n:l.consumed_qty,unit:l.unit})); return; }
      const it={id:l.id};
      if(Math.abs(q-Number(l.received_qty))>0.0005) it.received_qty=q;
      if(l.can_item&&f.mat&&Number(f.mat)!==Number(l.material_id)) it.material_id=Number(f.mat);
      if(Object.keys(it).length>1) items.push(it);
    }
    if(items.length) body.items=items;
    if(!Object.keys(body).length){ setErr(t("entry_edit.no_change")); return; }
    setBusy(true);
    const r=await saveWithEditRule(b=>api.put(`/warehouse/grn/${id}/lines`,b),body);
    setBusy(false);
    if(r.cancelled) return;
    if(!r.success){ setErr(r.message||t("entry_edit.save_failed")); return; }
    const toast=window.toast;
    if(r.pending){ if(toast?.success) toast.success(r.message||t("entry_edit.sent")); else alert(r.message||t("entry_edit.sent")); }
    else { if(toast?.success) toast.success(r.message||t("entry_edit.saved")); onSaved&&onSaved(r.data||null); }
    setForm(null); setInfo(null); setRev(x=>x+1);
  };
  const lbl={fontSize:10,fontWeight:600,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4};
  if(!form) return (
    <div data-testid="grn-lines-bar" style={{marginBottom:12}}>
      <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <div style={{flex:"1 1 200px",fontSize:11.5,lineHeight:1.45,color:ui.disabled?T.amb:T.t3,fontWeight:ui.disabled?700:400}}>{ui.hint||ui.note}</div>
        {ui.show&&(
          <button onClick={open} disabled={ui.disabled||busy}
            style={{padding:"7px 13px",borderRadius:7,background:T.surface,border:`1.5px solid ${ui.disabled?T.b1:T.blu}`,color:ui.disabled?T.t4:T.blu,fontSize:12,fontWeight:700,cursor:ui.disabled?"not-allowed":"pointer",fontFamily:"inherit"}}>
            {busy?t("common.loading"):(ee&&ee.mode==="request"?t("entry_edit.grn_lines_btn_request"):label)}
          </button>
        )}
      </div>
      {err&&<div data-testid="grn-lines-block" style={{marginTop:8,padding:"7px 10px",background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:6,fontSize:11.5,color:T.amb,fontWeight:600,lineHeight:1.45}}>{err}</div>}
    </div>
  );
  return (
    <div data-testid="grn-lines-form" style={{padding:"12px 14px",background:T.surface,border:`1px solid ${T.b1}`,borderLeft:`3px solid ${T.blu}`,borderRadius:8,marginBottom:14}}>
      <div style={{fontSize:12.5,fontWeight:700,color:T.t1,marginBottom:3}}>{t("entry_edit.grn_lines_title")}</div>
      <div style={{fontSize:11.5,color:T.t3,marginBottom:10,lineHeight:1.45}}>{ui.hint?ui.hint+" · ":""}{t("entry_edit.grn_lines_hint")}</div>
      <div style={{marginBottom:10}}>
        <label style={lbl}>{t("entry_edit.grn_lines_challan")}</label>
        <Input value={form.challan} onChange={e=>{const v=e.target.value;setForm(p=>({...p,challan:v}));}} data-testid="grn-lines-challan"/>
      </div>
      {info.lines.map(l=>{
        const f=form.lines[l.id]||{};
        const opts=l.can_item?(info.materials||[]).filter(m=>Number(m.id)===Number(l.material_id)||sameUnit(m.unit,l.unit)):[];
        return (
          <div key={l.id} data-testid={"grn-line-"+l.id} style={{padding:"9px 0",borderTop:`1px solid ${T.b1}`}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 110px",gap:10,alignItems:"end"}}>
              <div style={{minWidth:0}}>
                <label style={lbl}>{t("entry_edit.grn_lines_item")}</label>
                {l.can_item&&opts.length>1
                  ?<select value={f.mat} onChange={e=>setLine(l.id,{mat:e.target.value})}
                      style={{width:"100%",padding:"8px 9px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}>
                      {opts.map(m=><option key={m.id} value={String(m.id)}>{m.name}</option>)}
                    </select>
                  :<div style={{padding:"8px 0",fontSize:12.5,fontWeight:600,color:T.t1,overflowWrap:"anywhere"}}>{l.material_name}</div>}
              </div>
              <div>
                <label style={lbl}>{t("entry_edit.grn_lines_qty",{unit:l.unit||""})}</label>
                <Input type="number" value={f.qty} onChange={e=>setLine(l.id,{qty:e.target.value})} style={{textAlign:"right"}}/>
              </div>
            </div>
            {Number(l.consumed_qty)>0&&<div style={{fontSize:11,color:T.amb,marginTop:4}}>{t("entry_edit.grn_lines_consumed",{n:l.consumed_qty,unit:l.unit})}</div>}
            {!l.can_item&&l.item_block&&<div style={{fontSize:11,color:T.t4,marginTop:4,lineHeight:1.4}}>{l.item_block}</div>}
          </div>
        );
      })}
      {err&&<div style={{marginTop:8,padding:"7px 10px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:6,fontSize:11.5,color:T.red,fontWeight:600}}>{err}</div>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:12}}>
        <GhostBtn onClick={()=>{ if(!busy){ setForm(null); setInfo(null); setErr(""); } }}>{t("common.cancel")}</GhostBtn>
        <Btn size="sm" onClick={save} disabled={busy}>{busy?t("common.saving"):(ee&&ee.mode==="request"?t("entry_edit.send_approval"):t("common.save"))}</Btn>
      </div>
    </div>
  );
}

// ── GRN DETAIL DRAWER ─────────────────────────────────────────────
function GRNDetailDrawer({grn:grnIn,onClose,onVerify,onChanged}){
  // Upar ki jaankari badalne ke baad (StoreInfoEdit) wahi drawer naya dikhaye.
  const [over,setOver]=useState({});
  useEffect(()=>{ setOver({}); },[grnIn.dbId]);
  const grn={...grnIn,...over};
  const STATUS_S={"Verified":{c:T.grn,bg:T.grnL,brd:T.grnM},"Partial":{c:T.amb,bg:T.ambL,brd:T.ambM},"Pending":{c:T.slt,bg:T.sltL,brd:T.b2},"Cancelled":{c:T.red,bg:T.redL,brd:T.red}};
  const ss=STATUS_S[grn.status]||STATUS_S["Pending"];
  const isReturn=grn.source==="Return";
  const totalOrd=(grn.items||[]).reduce((s,it)=>s+Number(it.ordQty||0),0);
  const totalRecv=(grn.items||[]).reduce((s,it)=>s+Number(it.recQty||0),0);
  return (
    <>
      <BackClose onClose={onClose}/>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:400}}/>
      <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(540px,96vw)",background:T.surface,zIndex:401,boxShadow:"-6px 0 32px rgba(0,0,0,0.18)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .2s ease-out"}}>
        <div style={{background:T.sb,padding:"13px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:34,height:34,borderRadius:8,background:(isReturn?T.cyn:T.grn)+"33",display:"flex",alignItems:"center",justifyContent:"center"}}>
              <IcIn size={15} color="#fff"/>
            </div>
            <div>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                <span style={{fontSize:14,fontWeight:700,color:"white",fontFamily:"monospace"}}>{grn.id}</span>
                {isReturn&&<span style={{fontSize:10,padding:"1px 8px",borderRadius:10,background:"rgba(255,255,255,0.15)",color:"#fff",fontWeight:600}}>{t("warehouse.return")}</span>}
              </div>
              <div style={{fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:1}}>{grn.vendor} · {grn.date}</div>
            </div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><IcX size={14}/></button>
        </div>

        <div style={{flex:1,overflowY:"auto",padding:"14px 18px"}}>
          {/* Status banner */}
          <div style={{padding:"11px 14px",background:ss.bg,border:`1.5px solid ${ss.brd}`,borderRadius:8,marginBottom:14,display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:18}}>{grn.status==="Verified"?"✓":grn.status==="Partial"?"⚠":"⏳"}</span>
            <div style={{flex:1}}>
              <div style={{fontSize:12.5,fontWeight:700,color:ss.c}}>{t("warehouse.status_status", { status: grn.status })}</div>
              <div style={{fontSize:11,color:ss.c,marginTop:2}}>
                {grn.cancelled_at?t("warehouse.grnc_cancelled_line",{reason:grn.cancel_reason||"—"}):isReturn?`Return GRN — material project se store me wapas aaya`:`Vendor receipt — material store stock me add ho gaya`}
              </div>
            </div>
          </div>

          <DarjLine at={grn.created_at} by={grn.created_by_name} style={{marginBottom:10}}/>
          <StoreInfoEdit entity="wh_grn" id={grn.dbId} url={`/warehouse/grn/${grn.dbId}/info`} cancelled={!!grn.cancelled_at}
            fields={[
              {k:"date",label:t("common.date"),type:"date"},
              ...(isReturn?[]:[{k:"vendor",label:t("common.vendor")},{k:"po_no",label:t("warehouse.po_no")}]),
              {k:"remark",label:t("common.remark"),type:"area"},
            ]}
            values={{date:grn._biz,vendor:grn.vendor==="—"?"":grn.vendor,po_no:grn.poNo==="—"?"":grn.poNo,remark:grn.remark||""}}
            onSaved={(d)=>{ if(d) setOver(o=>({...o,_biz:d.date,date:fmtDate(d.date),vendor:d.vendor||"—",poNo:d.po_no||"—",remark:d.remark||""})); onChanged&&onChanged(); }}/>
          {/* Challan / matra / item — sirf vendor se aayi GRN (server baaki par rok ki wajah deta hai) */}
          {!isReturn&&(!grn.source||grn.source==="Procurement")&&(
            <StoreGrnLinesEdit id={grn.dbId} cancelled={!!grn.cancelled_at}
              onSaved={(d)=>{
                if(d&&Array.isArray(d.lines)){
                  const by=new Map(d.lines.map(l=>[Number(l.id),l]));
                  const items=(grn.items||[]).map(it=>{
                    const l=by.get(Number(it.id)); if(!l) return it;
                    const oldQ=Number(it.recQty)||0, newQ=Number(l.received_qty)||0;
                    return {...it,name:l.material_name||it.name,matId:l.material_id,unit:l.unit||it.unit,recQty:newQ,
                      ordQty:Math.abs(Number(it.ordQty)-oldQ)<0.001?newQ:it.ordQty,
                      amount:oldQ>0?Math.round(Number(it.amount||0)*(newQ/oldQ)*100)/100:it.amount};
                  });
                  setOver(o=>({...o,items,total:items.reduce((s,it)=>s+Number(it.amount||0),0)}));
                }
                onChanged&&onChanged();
              }}/>
          )}
          {/* Meta grid */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14}}>
            <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
              <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{isReturn?t("material_transfer.from_project"):t("common.vendor")}</div>
              <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{grn.vendor||"—"}</div>
            </div>
            <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
              <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{isReturn?t("common.date"):t("warehouse.po_no")}</div>
              <div style={{fontSize:12,fontWeight:600,color:T.t1,fontFamily:isReturn?"inherit":"monospace"}}>{isReturn?grn.date:(grn.poNo||"—")}</div>
            </div>
            <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
              <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("common.received_by")}</div>
              <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{grn.by||"—"}</div>
            </div>
            <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
              <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("common.total_value")}</div>
              <div style={{fontSize:13,fontWeight:700,color:isReturn?T.cyn:T.blu}}>₹{fmtN(grn.total)}</div>
            </div>
          </div>

          {/* Remark */}
          {grn.remark&&(
            <div style={{padding:"9px 12px",background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:7,marginBottom:13}}>
              <div style={{fontSize:9.5,color:T.t4,marginBottom:2,fontWeight:700,textTransform:"uppercase",letterSpacing:".4px"}}>{t("common.remark")}</div>
              <div style={{fontSize:12,color:T.t2,fontStyle:"italic"}}>"{grn.remark}"</div>
            </div>
          )}

          {/* Photo — challan / rec slip / gadi (server: attachGrnPhotos) */}
          {((grn.photos||[]).length>0||Number(grn.photos_pending)>0)&&(
            <div data-testid="grn-photos" style={{marginBottom:13}}>
              <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>{t("mtrail.photos")}</div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                {(grn.photos||[]).map((p,i)=>{ const label=t("mtrail.ph_"+p.kind); return (
                  <figure key={i} style={{margin:0,width:72}}>
                    <img src={cld(p.url,"thumb")} alt={label} onClick={()=>window.open(cld(p.url,"view"),"_blank")}
                      onError={e=>{ e.target.style.display="none"; }}
                      style={{display:"block",width:72,height:72,objectFit:"cover",borderRadius:7,border:`1px solid ${T.b1}`,cursor:"zoom-in"}}/>
                    <figcaption style={{fontSize:10,color:T.t3,marginTop:2,textAlign:"center"}}>{label}</figcaption>
                  </figure>
                );})}
              </div>
              {Number(grn.photos_pending)>0&&<div style={{fontSize:11,color:T.t4,marginTop:4}}>{t("grn_ph.uploading",{n:Number(grn.photos_pending)})}</div>}
            </div>
          )}

          {/* Items table */}
          <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7,display:"flex",justifyContent:"space-between"}}>
            <span>{t("warehouse.items_received_grn", { grn: (grn.items||[]).length })}</span>
            <span style={{textTransform:"none",letterSpacing:0,color:T.t1,fontWeight:700}}>{t("warehouse.totalordrecv_fmtn", { totalOrd: totalOrd>0?`Ord: ${fmtN(totalOrd)} · `:"", fmtN: fmtN(totalRecv) })}</span>
          </div>
          <div className="gbf-box" style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:12}}>
            <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 80px 90px",padding:"7px 11px",background:T.sb,gap:8}}>
              {["Material","Unit",isReturn?"Qty":"Ordered",isReturn?"Rate":"Received","Amount"].map((h,i)=>(
                <span key={i} style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,.5)",textTransform:"uppercase",letterSpacing:".3px",textAlign:i>=2?"right":"left"}}>{h}</span>
              ))}
            </div>
            {(grn.items||[]).map((it,i)=>{
              const short=Number(it.recQty)<Number(it.ordQty);
              return (
                <div key={i} style={{display:"grid",gridTemplateColumns:"1fr 70px 80px 80px 90px",padding:"9px 11px",gap:8,borderBottom:i<(grn.items||[]).length-1?`1px solid ${T.b1}`:"none",background:i%2?"#fff":T.surfaceB,alignItems:"center"}}>
                  <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{it.name}</span>
                  <span style={{fontSize:11,color:T.t3}}>{it.unit||"—"}</span>
                  {isReturn?(
                    <>
                      <span style={{fontSize:12,fontWeight:600,color:T.cyn,textAlign:"right"}}>{fmtN(it.recQty||it.ordQty)}</span>
                      <span style={{fontSize:11,color:T.t3,textAlign:"right"}}>₹{fmtN(it.rate||0)}</span>
                    </>
                  ):(
                    <>
                      <span style={{fontSize:12,color:T.t2,textAlign:"right"}}>{fmtN(it.ordQty)}</span>
                      <span style={{fontSize:12,fontWeight:700,color:short?T.amb:T.grn,textAlign:"right"}}>{fmtN(it.recQty)}</span>
                    </>
                  )}
                  <span style={{fontSize:12,fontWeight:700,color:isReturn?T.cyn:T.blu,textAlign:"right"}}>₹{fmt(it.amount||Number(it.recQty||it.ordQty||0)*Number(it.rate||0))}</span>
                </div>
              );
            })}
          </div>

          {/* Short notice for partial */}
          {(grn.items||[]).some(it=>Number(it.recQty)<Number(it.ordQty))&&!isReturn&&(
            <div style={{padding:"8px 11px",background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:7,fontSize:11.5,color:T.amb}}>
             {t("warehouse.kuch_items_ordered_se_kam_aaye")}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{padding:"11px 18px",borderTop:`1px solid ${T.b1}`,background:T.surfaceB,flexShrink:0,display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
          <span style={{fontSize:10.5,color:T.t4}}>{isReturn?t("warehouse.project_se_return"):t("warehouse.vendor_delivery")}</span>
          <div style={{display:"flex",gap:8}}>
            <GhostBtn onClick={onClose}>{t("common.close")}</GhostBtn>
            {grn.status!=="Verified"&&!grn.cancelled_at&&!isReturn&&onVerify&&(
              <Btn onClick={()=>{onVerify(grn.dbId);onClose();}} c={T.grn} icon={IcChk} size="sm">{t("warehouse.verify_accept")}</Btn>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ── ISSUE TAB ──────────────────────────────────────────────────────
// Issue ki lines — Material column, filter aur khoj ek hi tarah padhein.
const issueItemsOf=i=>(i.items||[]).map(it=>({name:it.name||it.material_name||"—",qty:it.qty,unit:it.unit||""}));
const issueLineOf=it=>`${it.name} ×${fmtN(it.qty)} ${it.unit}`.trim();
function IssueTab({issues,projects,onNew,onSelect}){
  const [fStatus,setFStatus]=useState("All");
  const [fProj,setFProj]=useState("");
  // Material / Zimmedar column + har jagah ki khoj (17 Oct 2026, Prafull):
  // project ke neeche dabe material ka alag column, zimmedar ka naam, aur
  // ek search box jo poori row me dhoondhe — saath me material / zimmedar filter.
  const [q,setQ]=useState("");
  const [fMat,setFMat]=useState("");
  const [fZim,setFZim]=useState("");
  const STATUS_S={
    "Pending":{c:T.amb,bg:T.ambL,brd:T.ambM},
    "Partial":{c:T.blu,bg:T.bluL,brd:T.bluM},
    "Received":{c:T.grn,bg:T.grnL,brd:T.grnM},
    "Cancelled":{c:T.t3,bg:T.surfaceB,brd:T.b2},
    // Machine me gaya oil (11 Oct 2026, AB) — receive nahi hota
    "Consumed":{c:T.blu,bg:T.bluL,brd:T.bluM},
  };
  const STATUS_L={All:"common.all",Pending:"common.pending",Partial:"common.partial",Received:"common.received",Cancelled:"common.cancelled"};
  const NO_ZIM="__none__";
  const matOpts=useMemo(()=>[...new Set(issues.flatMap(i=>issueItemsOf(i).map(it=>it.name)).filter(n=>n&&n!=="—"))]
    .sort((a,b)=>a.localeCompare(b)).map(n=>({id:n,name:n})),[issues]);
  const zimOpts=useMemo(()=>{
    const m=new Map();
    issues.forEach(i=>{ if(i.zimId) m.set(String(i.zimId),i.zimmedar||"—"); });
    return [...m].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=>({id,name}));
  },[issues]);
  // Har shabd row me kahin bhi ho (issue no, project, material, kisko diya,
  // zimmedar, subcontractor, By, note, value).
  const words=q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hay=i=>[i.id,i.slip_no,i.date,i.project,i.issuedTo,i.zimmedar,i.zimParty,i.by,i.remarks,i.status,String(Math.round(i.total||0)),
    ...issueItemsOf(i).map(issueLineOf)].join(" ").toLowerCase();
  const base=issues.filter(i=>
    (!fProj||String(i.project_id)===String(fProj))&&
    (!fMat||issueItemsOf(i).some(it=>it.name===fMat))&&
    (!fZim||(fZim===NO_ZIM?!i.zimId:String(i.zimId)===String(fZim)))&&
    (!words.length||(h=>words.every(w=>h.includes(w)))(hay(i))));
  // Cancel hue issue (11 Oct 2026, AA) — "Cancelled" chip me hi; "All" aur
  // ginti me nahi (stock wapas aa chuka, ab kuch gaya hi nahi).
  const live=base.filter(i=>i.status!=="Cancelled");
  let filtered=fStatus==="Cancelled"?base.filter(i=>i.status==="Cancelled"):live;
  if (fStatus!=="All"&&fStatus!=="Cancelled") filtered=filtered.filter(i=>(i.status||"Pending")===fStatus);
  const pendingCount=issues.filter(i=>(i.status||"Pending")==="Pending").length;
  const anyFilter=!!(q||fProj||fMat||fZim);
  const clearAll=()=>{setQ("");setFProj("");setFMat("");setFZim("");};
  const COLS="92px 74px minmax(130px,1.1fr) minmax(170px,1.5fr) 110px 130px 92px 100px 95px";
  const fieldBox=on=>({minWidth:170,maxWidth:220,flex:1,borderRadius:8,boxShadow:on?`0 0 0 1.5px ${T.blu}`:"none"});

  return(
    <div>
      {pendingCount>0&&(
        <div style={{padding:"10px 13px",background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:7,marginBottom:11,display:"flex",alignItems:"center",gap:10}}>
          <IcAlert size={14} color={T.amb}/>
          <span style={{fontSize:12,color:T.amb,fontWeight:700}}>{t("warehouse.pendingcount_issuependingcount2_pending_receive_destination_project", { pendingCount, pendingCount2: pendingCount>1?"s":"" })}</span>
        </div>
      )}
      <div style={{display:"flex",gap:8,marginBottom:8,alignItems:"center",flexWrap:"wrap"}}>
        <div style={{position:"relative",flex:2,minWidth:220}}>
          <span style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><IcSearch size={13} color={T.t4}/></span>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder={t("warehouse.out_search_ph")}
            style={{width:"100%",height:30,padding:"0 9px 0 28px",borderRadius:7,border:`1.5px solid ${q?T.blu:T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
        </div>
        <div style={fieldBox(!!fProj)}>
          <SearchSelect compact value={fProj} options={[{id:"",name:t("common.all_projects")},...projects]} onChange={v=>setFProj(v||"")} placeholder={t("warehouse.filter_by_project")}/>
        </div>
        <div style={fieldBox(!!fMat)}>
          <SearchSelect compact value={fMat} options={[{id:"",name:t("warehouse.out_all_materials")},...matOpts]} onChange={v=>setFMat(v||"")} placeholder={t("warehouse.out_filter_material")}/>
        </div>
        <div style={fieldBox(!!fZim)}>
          <SearchSelect compact value={fZim} options={[{id:"",name:t("warehouse.out_all_zimmedar")},{id:NO_ZIM,name:t("warehouse.out_no_zimmedar")},...zimOpts]} onChange={v=>setFZim(v||"")} placeholder={t("warehouse.out_filter_zimmedar")}/>
        </div>
        {anyFilter&&<button onClick={clearAll}
          style={{height:28,padding:"0 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,background:T.surface,color:T.t3,fontSize:11.5,cursor:"pointer",fontFamily:"inherit"}}>✕ {t("common.clear")}</button>}
      </div>
      <div style={{display:"flex",gap:8,marginBottom:11,alignItems:"center",flexWrap:"wrap"}}>
        {["All","Pending","Partial","Received","Cancelled"].map(s=>{
          const count = s==="All" ? live.length : base.filter(i=>(i.status||"Pending")===s).length;
          return (
            <button key={s} onClick={()=>setFStatus(s)}
              style={{padding:"5px 13px",borderRadius:20,border:`1.5px solid ${fStatus===s?(STATUS_S[s]?.brd||T.blu):T.b1}`,background:fStatus===s?(STATUS_S[s]?.bg||T.bluL):"none",color:fStatus===s?(STATUS_S[s]?.c||T.blu):T.t3,fontSize:11.5,fontWeight:fStatus===s?700:400,cursor:"pointer",fontFamily:"inherit"}}>
              {t(STATUS_L[s])} {s!=="All"&&<span style={{marginLeft:3,fontWeight:800}}>{count}</span>}
            </button>
          );
        })}
        {anyFilter&&<span style={{fontSize:11.5,color:T.t3}}>{t("warehouse.out_count",{shown:filtered.length,total:issues.length})}</span>}
        <div style={{flex:1}}/>
        {onNew&&<Btn onClick={onNew} c={T.amb} icon={IcOut} size="sm">{t("warehouse.issue_material")}</Btn>}
      </div>
      {filtered.length===0?(anyFilter
        ?<Empty label={t("warehouse.out_no_match")} sub={t("warehouse.out_no_match_sub")}/>
        :<Empty label={t("warehouse.koi_issue_nahi")} sub={t("warehouse.stock_se_material_project_ko_bhejne")}/>):(
        <div className="gbf-box" style={{background:T.surface,borderRadius:9,border:`1px solid ${T.b1}`,overflowX:"auto"}}>
          <div style={{minWidth:1040}}>
          <div className="gbf-head" style={{display:"grid",gridTemplateColumns:COLS,padding:"7px 14px",background:T.sb,gap:8}}>
            {[t("warehouse.out_col_issue_no"),t("common.date"),t("warehouse.out_col_to_project"),t("common.material"),t("warehouse.issued_to"),t("custody.zimmedar"),t("warehouse.out_col_value"),t("warehouse.out_col_by"),t("common.status")].map((h,i)=>(
              <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px",textAlign:i===6?"right":"left",paddingRight:i===6?10:0}}>{h}</span>
            ))}
          </div>
          {filtered.map(iss=>{
            const status=iss.status||"Pending";
            const ss=STATUS_S[status]||STATUS_S["Pending"];
            const its=issueItemsOf(iss);
            return (
              <div key={iss.id} onClick={()=>onSelect(iss)}
                style={{display:"grid",gridTemplateColumns:COLS,padding:"10px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",cursor:"pointer",transition:"background .1s",gap:8,borderLeft:`3px solid ${ss.c}`}}
                onMouseEnter={e=>e.currentTarget.style.background=T.bluL+"77"}
                onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <div style={{minWidth:0}}>
                  <div style={{fontSize:11.5,fontWeight:700,color:T.amb,fontFamily:"monospace"}}>{iss.id}</div>
                  {iss.slip_no&&<div title={t("warehouse.slipno_label")} style={{fontSize:10,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t("warehouse.slipno_short",{no:iss.slip_no})}</div>}
                </div>
                <span style={{fontSize:11.5,color:T.t3}}>{iss.date}<DarjTag at={iss.created_at} biz={iss._biz}/></span>
                <div style={{minWidth:0}}>
                  <div style={{fontSize:12,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{iss.project}</div>
                  {/* Issue ka note list me bhi (11 Oct 2026, O) */}
                  {iss.remarks&&<div title={iss.remarks} style={{fontSize:10,color:T.t4,fontStyle:"italic",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{t("material.issue_note",{note:iss.remarks})}</div>}
                  {/* Cancel ki wajah (11 Oct 2026, AA) */}
                  {status==="Cancelled"&&<div title={iss.cancel_reason||""} style={{fontSize:10,color:T.red,fontWeight:600,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{t("warehouse.issue_cancelled_line",{reason:iss.cancel_reason||"—",name:iss.cancelled_by_name||"—",date:fmtDate(iss.cancelled_at)})}</div>}
                  {/* Cancel ki request baaki (25 Oct 2026) */}
                  {status!=="Cancelled"&&iss.cancel_req_by&&<div title={iss.cancel_req_reason||""} style={{fontSize:10,color:T.amb,fontWeight:700,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{t("warehouse.issue_cancel_req_line",{name:iss.cancel_req_by_name||"—"})}</div>}
                </div>
                <div style={{minWidth:0}} title={its.map(issueLineOf).join("\n")}>
                  {its.length===0?<span style={{fontSize:11.5,color:T.t4}}>—</span>:its.slice(0,3).map((it,k)=>(
                    <div key={k} style={{fontSize:11.5,color:T.t2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                      <span style={{fontWeight:600,color:T.t1}}>{it.name}</span> <span style={{color:T.t3}}>×{fmtN(it.qty)} {it.unit}</span>
                    </div>
                  ))}
                  {its.length>3&&<div style={{fontSize:10,color:T.blu,fontWeight:600}}>{t("warehouse.out_more_items",{n:its.length-3})}</div>}
                </div>
                <span style={{fontSize:11.5,color:T.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{iss.issuedTo}</span>
                <div style={{minWidth:0}}>
                  <div style={{fontSize:11.5,fontWeight:iss.zimmedar?600:400,color:iss.zimmedar?T.t1:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{iss.zimmedar||"—"}</div>
                  {iss.zimParty&&<div title={iss.zimParty} style={{fontSize:10,color:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{iss.zimParty}</div>}
                  {iss.woLabel&&<div title={iss.woLabel} style={{fontSize:10,color:T.blu,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{iss.woLabel}</div>}
                </div>
                <span style={{fontSize:12,fontWeight:700,color:status==="Cancelled"?T.t4:T.amb,textAlign:"right",paddingRight:10,textDecoration:status==="Cancelled"?"line-through":"none"}}>₹{fmt(iss.total)}</span>
                <span style={{fontSize:11.5,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{iss.by}</span>
                <Pill label={status==="Consumed"?t("warehouse.issue_machine_tag"):t(STATUS_L[status]||"common.pending")} c={ss.c} bg={ss.bg} brd={ss.brd}/>
              </div>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── ISSUE DETAIL DRAWER ──────────────────────────────────────────
// Issue / transfer hatane ki wajah — server (routes/warehouse.js) kam se kam
// 3 akshar maangta hai aur audit_logs me poori tasveer ke saath rakhta hai.
async function askDeleteReason(){
  const r=await window.promptAsync(t("warehouse.delete_reason_ask"));
  if(r==null) return null;
  if(r.trim().length<3){ alert(t("warehouse.delete_reason_short")); return null; }
  return r.trim();
}

function IssueDetailDrawer({issue,onClose,canCancel,canReceive,onDeleted,onReceived}){
  const [detail,setDetail]=useState(issue);
  const [loading,setLoading]=useState(true);
  const [deleting,setDeleting]=useState(false);
  // Delete → Cancel (11 Oct 2026, AA), issue mitta nahi. 25 Oct 2026 se password
  // nahi: Store Approve tick / store incharge seedha (cancel_mode 'direct'), baaki
  // Store entry wale request bhejte hain ('request') — server batata hai.
  const [cancelOpen,setCancelOpen]=useState(false);
  const [cancelReason,setCancelReason]=useState("");
  const [cancelErr,setCancelErr]=useState("");
  const [reqBusy,setReqBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const [receiveOpen,setReceiveOpen]=useState(false);
  const [receiveItems,setReceiveItems]=useState([]);
  const [receiving,setReceiving]=useState(false);
  // Receive par do photo tile — Rec slip + Material (purani key material_issue),
  // site ke "Aa raha hai" card jaisa (10 Oct 2026, E). Pehle yahan photo thi hi nahi.
  const phRef=useRef(null);

  useEffect(()=>{
    if(!issue?.dbId)return;
    setLoading(true);
    api.get(`/warehouse/issues/${issue.dbId}`).then(r=>{
      if(r.success){
        const d={...r.data,id:r.data.issue_no,dbId:r.data.id,_biz:r.data.date,date:fmtDate(r.data.date),project:r.data.project_name,issuedTo:r.data.issued_to_name,by:r.data.issued_by_name};
        setDetail(d);
        setReceiveItems((r.data.items||[]).map(it=>({id:it.id,name:it.name||it.material_name,unit:it.unit,qty:Number(it.qty),received_qty:Number(it.qty)})));
      }
      setLoading(false);
    }).catch(()=>setLoading(false));
  },[issue?.dbId,reload]);

  // Cancel — server (POST /warehouse/issues/:id/cancel) seedha-wale ke liye stock
  // wapas karta hai aur issue Cancelled + wajah; baaki ke liye request (202).
  // Site par receive ho chuka / Zimmedari me Lag gaya ho to server mana karta hai.
  const cMode=detail?.cancel_mode!==undefined?detail.cancel_mode:(canCancel?"direct":null);
  const reqPending=!!detail?.cancel_req_by&&detail?.status!=="Cancelled";
  const handleCancel=async()=>{
    if(cancelReason.trim().length<3){ setCancelErr(t("warehouse.delete_reason_short")); return; }
    setDeleting(true); setCancelErr("");
    const r=await api.post(`/warehouse/issues/${detail.dbId}/cancel`,{reason:cancelReason.trim()}).catch(()=>({success:false}));
    setDeleting(false);
    if(!r.success){ setCancelErr(r.message||t("warehouse.issue_cancel_fail")); return; }
    if(r.message) alert(r.message);
    onDeleted&&onDeleted();
    if(r.data&&r.data.requested){ setCancelOpen(false); setCancelReason(""); setReload(x=>x+1); }
    else onClose();
  };
  const decideCancel=async(ok)=>{
    let why=null;
    if(!ok){ why=await askDeleteReason(); if(why==null) return; }
    setReqBusy(true); setCancelErr("");
    const r=await api.post(`/warehouse/issues/${detail.dbId}/cancel-request/${ok?"approve":"reject"}`,ok?{}:{reason:why}).catch(()=>({success:false}));
    setReqBusy(false);
    if(!r.success){ setCancelErr(r.message||t("warehouse.issue_cancel_fail")); return; }
    if(r.message) alert(r.message);
    onDeleted&&onDeleted();
    if(ok) onClose(); else setReload(x=>x+1);
  };

  const handleReceive=async()=>{
    setReceiving(true);
    // Rec slip ka upload poora hone tak ruko; material ki photo peeche chadh sakti hai.
    const ph=phRef.current;
    if(ph&&!(await ph.ready())){ setReceiving(false); return; }
    const items=receiveItems.map(it=>({id:it.id,received_qty:Number(it.received_qty||0)}));
    // Site ki unit alag (store Kg, site Bundle) → site wale se ginti poochh kar dobara (utils/siteUnitAsk).
    const r=await receiveWithSiteUnit((extra)=>api.post(`/warehouse/issues/${detail.dbId}/receive`,{items,...(ph?ph.body():{}),...extra}));
    setReceiving(false);
    if(r.success){
      // Peeche chadhti photo site ki GRN (data.grn_id) par; dohra rec slip ho to bata do.
      const msg=ph?ph.done(r.data?.grn_id,{dup:r.data?.rec_slip_dup,receivingIssue:r.data?.receiving_issue}):"";
      if(msg) alert(msg);
      onReceived&&onReceived();
      api.get(`/warehouse/issues/${detail.dbId}`).then(rr=>{
        if(rr.success){
          const d={...rr.data,id:rr.data.issue_no,dbId:rr.data.id,_biz:rr.data.date,date:fmtDate(rr.data.date),project:rr.data.project_name,issuedTo:rr.data.issued_to_name,by:rr.data.issued_by_name};
          setDetail(d);
          setReceiveOpen(false);
        }
      });
    } else { if(ph) ph.fail(r); alert(r.message||t("grn.save_failed")); }
  };

  const items=detail?.items||[];
  const totalQty=items.reduce((s,i)=>s+Number(i.qty||0),0);
  const totalValue=items.reduce((s,i)=>s+Number(i.qty||0)*Number(i.rate||0),0);
  const status=detail?.status||"Pending";
  const isPending=status==="Pending";
  const isPartial=status==="Partial";
  const isReceived=status==="Received";
  const isCancelled=status==="Cancelled";
  // Machine me gaya oil (11 Oct 2026, AB) — Machinery ka "🛢 Oil daala"
  const isConsumed=status==="Consumed";
  const STATUS_S={"Pending":{c:T.amb,bg:T.ambL,brd:T.ambM},"Partial":{c:T.blu,bg:T.bluL,brd:T.bluM},"Received":{c:T.grn,bg:T.grnL,brd:T.grnM},"Cancelled":{c:T.t3,bg:T.surfaceB,brd:T.b1},"Consumed":{c:T.blu,bg:T.bluL,brd:T.bluM}};
  const ss=STATUS_S[status]||STATUS_S["Pending"];

  return (
    <>
      <BackClose onClose={onClose}/>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:400}}/>
      <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(560px,96vw)",background:T.surface,zIndex:401,boxShadow:"-6px 0 32px rgba(0,0,0,0.18)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .2s ease-out"}}>
        <div style={{background:T.sb,padding:"13px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:34,height:34,borderRadius:8,background:T.amb+"33",display:"flex",alignItems:"center",justifyContent:"center"}}>
              <IcOut size={15} color="#fff"/>
            </div>
            <div>
              <div style={{fontSize:14,fontWeight:700,color:"white",fontFamily:"monospace"}}>{detail?.id||issue?.id}</div>
              <div style={{fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:1}}>{t("warehouse.material_out_warehouse_detail", { detail: detail?.project||"—" })}</div>
            </div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><IcX size={14}/></button>
        </div>

        {loading?(
          <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:T.t4,fontSize:13}}>{t("common.loading")}</div>
        ):(
          <div style={{flex:1,overflowY:"auto",padding:"14px 18px"}}>
            {isCancelled&&(
              <div style={{padding:"11px 14px",background:T.surfaceB,border:`1.5px solid ${T.b2}`,borderRadius:8,marginBottom:12}}>
                <div style={{fontSize:12.5,fontWeight:700,color:T.t2}}>{t("warehouse.issue_cancelled_tag")} — {t("warehouse.issue_cancelled_stock_back")}</div>
                <div style={{fontSize:11.5,color:T.t3,marginTop:3}}>{t("warehouse.issue_cancelled_line",{reason:detail.cancel_reason||"—",name:detail.cancelled_by_name||"—",date:fmtDate(detail.cancelled_at)})}</div>
              </div>
            )}
            {isPending&&(
              <div style={{padding:"11px 14px",background:T.ambL,border:`1.5px solid ${T.ambM}`,borderRadius:8,marginBottom:12,display:"flex",alignItems:"center",gap:10}}>
                <span style={{fontSize:18}}>⏳</span>
                <div style={{flex:1}}>
                  <div style={{fontSize:12.5,fontWeight:700,color:T.amb}}>{t("warehouse.pending_receive_at_project", { project: detail.project })}</div>
                  <div style={{fontSize:11,color:T.amb,marginTop:2}}>{t("warehouse.warehouse_stock_minus_ho_chuka_hai")}</div>
                </div>
              </div>
            )}
            {isPartial&&(
              <div style={{padding:"11px 14px",background:T.bluL,border:`1.5px solid ${T.bluM}`,borderRadius:8,marginBottom:12}}>
                <div style={{fontSize:12.5,fontWeight:700,color:T.blu}}>{t("warehouse.partially_received")}</div>
              </div>
            )}
            {isConsumed&&(
              <div style={{padding:"11px 14px",background:T.bluL,border:`1.5px solid ${T.bluM}`,borderRadius:8,marginBottom:12}}>
                <div style={{fontSize:12.5,fontWeight:700,color:T.blu}}>{t("warehouse.issue_machine_title")}</div>
                <div style={{fontSize:11,color:T.blu,marginTop:2}}>{t("warehouse.issue_machine_hint")}</div>
              </div>
            )}
            <DarjLine at={detail?.created_at} by={detail?.created_by_name} style={{marginBottom:10}}/>
            {detail?.slip_no&&<div style={{fontSize:12,color:T.t2,marginBottom:10}}>{t("warehouse.slipno_label")}: <b style={{color:T.t1}}>{detail.slip_no}</b></div>}
            {/* "Kisko diya" sirf tab jab wo naam likha gaya ho — user id (team ka aadmi) yahan nahi badalta */}
            <StoreInfoEdit entity="wh_issue" id={detail?.dbId} url={`/warehouse/issues/${detail?.dbId}/info`} cancelled={isCancelled}
              fields={[
                {k:"date",label:t("common.date"),type:"date"},
                {k:"slip_no",label:t("warehouse.slipno_label")},
                ...(detail?.issued_to&&!/^\d+$/.test(String(detail.issued_to))?[{k:"issued_to",label:t("entry_edit.f_issued_to")},{k:"issued_to_phone",label:t("entry_edit.f_issued_to_phone"),type:"tel"}]:[]),
                {k:"driver_name",label:t("entry_edit.f_driver_name")},
                {k:"driver_phone",label:t("entry_edit.f_driver_phone"),type:"tel"},
                {k:"remarks",label:t("common.remark"),type:"area"},
              ]}
              values={{date:detail?._biz,slip_no:detail?.slip_no,issued_to:detail?.issued_to,issued_to_phone:detail?.issued_to_phone,driver_name:detail?.driver_name,driver_phone:detail?.driver_phone,remarks:detail?.remarks}}
              onSaved={()=>{ setReload(x=>x+1); onReceived&&onReceived(); }}/>

            <div style={{padding:"14px 16px",background:`linear-gradient(135deg, ${T.ambL} 0%, ${T.bluL} 100%)`,borderRadius:10,border:`1px solid ${T.ambM}`,marginBottom:14}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:14,alignItems:"center"}}>
                <div>
                  <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("common.from")}</div>
                  <div style={{fontSize:14,fontWeight:700,color:T.t1,display:"flex",alignItems:"center",gap:5}}>
                    <span style={{fontSize:10,opacity:.6}}>🔒</span>{t("common.warehouse")}
                  </div>
                  <div style={{fontSize:10.5,color:T.red,marginTop:3,fontWeight:600}}>{t("warehouse.debit_immediate")}</div>
                </div>
                <div style={{color:T.amb,fontSize:24,fontWeight:800}}>→</div>
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("warehouse.to_project_2")}</div>
                  <div style={{fontSize:14,fontWeight:700,color:T.t1}}>{detail?.project||"—"}</div>
                  <div style={{fontSize:10.5,color:isReceived?T.grn:isPartial?T.blu:T.amb,marginTop:3,fontWeight:600}}>
                    {isReceived?t("warehouse.credited"):isPartial?t("warehouse.partial"):isConsumed?t("warehouse.issue_machine_tag"):t("warehouse.pending_receive")}
                  </div>
                </div>
              </div>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:14}}>
              <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
                <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("common.status")}</div>
                <Pill label={isCancelled?t("warehouse.issue_cancelled_tag"):isConsumed?t("warehouse.issue_machine_tag"):status} c={ss.c} bg={ss.bg} brd={ss.brd}/>
              </div>
              <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
                <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("warehouse.issued_to")}</div>
                <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{detail?.issuedTo||"—"}</div>
                {detail?.issued_to_phone&&<div style={{fontSize:11,color:T.t2,marginTop:1}}>{detail.issued_to_phone}</div>}
                {detail?.driver_name&&detail.driver_name!==detail.issuedTo&&<div style={{fontSize:11,color:T.t2,marginTop:1}}>{t("warehouse.drv_short")}: {detail.driver_name}{detail.driver_phone?" · "+detail.driver_phone:""}</div>}
                {detail?.driver_phone&&detail.driver_name===detail.issuedTo&&<div style={{fontSize:11,color:T.t2,marginTop:1}}>{detail.driver_phone}</div>}
                <div style={{fontSize:9.5,color:T.t4,marginTop:1}}>by {detail?.by||"—"}</div>
              </div>
              <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
                <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{detail?.received_at?t("common.received"):t("common.created")}</div>
                <div style={{fontSize:12,fontWeight:600,color:T.t1}}>
                  {detail?.received_at?(<>{detail.received_by_name||"—"}<div style={{fontSize:10,color:T.t4,fontWeight:400}}>{fmtDate(detail.received_at)}</div></>):fmtDate(detail?.created_at||detail?.date)}
                </div>
              </div>
            </div>

            {/* Material Zimmedari (14 Oct 2026) — sirf dikhana; kaam Project → Material me */}
            {detail?.custody&&(()=>{const c=detail.custody;
              const st=c.custody_status==="closed"?{l:t("custody.st_closed"),c:T.t3}:c.custody_status==="accept_pending"?{l:t("custody.st_accept_pending"),c:T.amb}:{l:t("custody.st_open"),c:T.blu};
              return(
              <div style={{padding:"10px 12px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,marginBottom:14}}>
                <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:6}}>
                  <span style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px"}}>{t("custody.zimmedar")}</span>
                  <span style={{fontSize:12,fontWeight:700,color:T.t1}}>{c.custodian_name||"—"}</span>
                  {c.party_name&&<span style={{fontSize:11,color:T.t3}}>· {c.party_name}</span>}
                  <span style={{marginLeft:"auto",fontSize:10.5,fontWeight:700,color:st.c}}>{st.l}</span>
                </div>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:11.5}}>
                  <thead><tr style={{color:T.t4,textAlign:"right"}}>
                    <th style={{textAlign:"left",fontWeight:600,padding:"3px 0"}}>{t("common.material")}</th>
                    {["custody.col_diya","custody.col_lag","custody.col_wapas","custody.col_kami","custody.col_baaki"].map(k=><th key={k} style={{fontWeight:600,padding:"3px 4px"}}>{t(k)}</th>)}
                  </tr></thead>
                  <tbody>{(c.lines||[]).map(l=>(
                    <tr key={l.id} style={{borderTop:`1px solid ${T.b1}`,textAlign:"right",color:T.t2}}>
                      <td style={{textAlign:"left",padding:"4px 0",fontWeight:600,color:T.t1}}>{l.material_name} <span style={{color:T.t4,fontWeight:400}}>{l.unit}</span></td>
                      <td style={{padding:"4px"}}>{fmtN(l.diya)}</td><td style={{padding:"4px"}}>{fmtN(l.lag_gaya)}</td>
                      <td style={{padding:"4px"}}>{fmtN(l.wapas)}</td><td style={{padding:"4px"}}>{fmtN(l.kami)}</td>
                      <td style={{padding:"4px",fontWeight:700,color:l.baaki>0?T.amb:T.t3}}>{fmtN(l.baaki)}</td>
                    </tr>))}</tbody>
                </table>
                <div style={{fontSize:10.5,color:T.t4,marginTop:6}}>{t("custody.store_detail_hint")}</div>
              </div>);})()}
            <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7,display:"flex",justifyContent:"space-between"}}>
              <span>{t("warehouse.items_items", { items: items.length })}</span>
              <span style={{textTransform:"none",letterSpacing:0,color:T.t1,fontWeight:700}}>{t("warehouse.qty_fmtn_value_fmtn2", { fmtN: fmtN(totalQty), fmtN2: fmtN(totalValue) })}</span>
            </div>
            <div className="gbf-box" style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:12}}>
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1fr 50px 70px 70px 80px 80px",padding:"7px 11px",background:T.sb,gap:8}}>
                {["Material","Unit","Qty","Rate","Value","Received"].map((h,i)=>(
                  <span key={i} style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,.5)",textTransform:"uppercase",letterSpacing:".3px",textAlign:i>=2?"right":"left"}}>{h}</span>
                ))}
              </div>
              {items.map((it,i)=>{
                const recvD=it.received_qty!=null?Number(it.received_qty):null;
                const short=recvD!=null&&recvD<Number(it.qty);
                return(
                <div key={i} style={{display:"grid",gridTemplateColumns:"1fr 50px 70px 70px 80px 80px",padding:"9px 11px",gap:8,borderBottom:i<items.length-1?`1px solid ${T.b1}`:"none",background:i%2?"#fff":T.surfaceB,alignItems:"center"}}>
                  <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{it.name||it.material_name}</span>
                  <span style={{fontSize:11,color:T.t3}}>{it.unit||"—"}</span>
                  <span style={{fontSize:12,fontWeight:600,color:T.amb,textAlign:"right"}}>{fmtN(it.qty)}</span>
                  <span style={{fontSize:11,color:T.t3,textAlign:"right"}}>₹{fmtN(it.rate||0)}</span>
                  <span style={{fontSize:12,fontWeight:600,color:T.amb,textAlign:"right"}}>₹{fmt(Number(it.qty||0)*Number(it.rate||0))}</span>
                  <span style={{fontSize:12,fontWeight:700,color:recvD==null?T.t4:short?T.amb:T.grn,textAlign:"right"}}>
                    {recvD==null?"—":short?`${fmtN(recvD)}/${fmtN(it.qty)}`:`✓ ${fmtN(recvD)}`}
                  </span>
                </div>
                );
              })}
            </div>

            {receiveOpen&&isPending&&(
              <div style={{padding:"12px 14px",background:T.grnL,border:`2px solid ${T.grnM}`,borderRadius:9,marginBottom:14}}>
                <div style={{fontSize:12,fontWeight:700,color:T.grn,marginBottom:8}}>{t("warehouse.receive_at_project", { project: detail.project })}</div>
                <div style={{fontSize:11,color:T.t3,marginBottom:10}}>{t("warehouse.actual_received_qty_edit_kar_sakte")}</div>
                {receiveItems.map((it,i)=>(
                  <div key={i} style={{display:"grid",gridTemplateColumns:"1fr 90px",gap:8,marginBottom:7,alignItems:"center"}}>
                    <div>
                      <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{it.name}</div>
                      <div style={{fontSize:10.5,color:T.t4}}>{t("warehouse.sent_fmtn_unit", { fmtN: fmtN(it.qty), unit: it.unit })}</div>
                    </div>
                    <input type="number" value={it.received_qty} max={it.qty}
                      onChange={e=>{const v=e.target.value;setReceiveItems(p=>p.map((x,j)=>j===i?{...x,received_qty:v}:x));}}
                      style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:12,outline:"none",fontFamily:"inherit",textAlign:"right"}}/>
                  </div>
                ))}
                <GrnPhotoTiles ref={phRef} inbound="material_issue" dest={{projectId:detail.project_id}}/>
                <div style={{display:"flex",gap:8,marginTop:10,justifyContent:"flex-end"}}>
                  <GhostBtn onClick={()=>setReceiveOpen(false)}>{t("common.cancel")}</GhostBtn>
                  <Btn onClick={handleReceive} disabled={receiving} c={T.grn} icon={IcChk} size="sm">
                    {receiving?t("common.saving"):t("warehouse.confirm_receive_creates_grn")}
                  </Btn>
                </div>
              </div>
            )}

            {/* Cancel ki request baaki — seedha-wale (Approve tick / incharge) yahin faisla (25 Oct 2026) */}
            {reqPending&&(
              <div style={{padding:"12px 14px",background:T.ambL,border:`1.5px solid ${T.amb}55`,borderRadius:9,marginBottom:14}}>
                <div style={{fontSize:12.5,fontWeight:700,color:T.amb}}>{t("warehouse.issue_cancel_req_box",{name:detail.cancel_req_by_name||"—",date:fmtDate(detail.cancel_req_at)})}</div>
                <div style={{fontSize:12,color:T.t2,marginTop:4}}>{t("warehouse.issue_cancel_req_why",{reason:detail.cancel_req_reason||"—"})}</div>
                {cMode==="direct"?(
                  <div style={{display:"flex",gap:8,marginTop:10,justifyContent:"flex-end"}}>
                    <GhostBtn onClick={()=>decideCancel(false)} disabled={reqBusy}>{t("warehouse.issue_cancel_req_reject")}</GhostBtn>
                    <Btn onClick={()=>decideCancel(true)} disabled={reqBusy} c={T.red} icon={IcTrash} size="sm">
                      {reqBusy?t("warehouse.issue_cancelling"):t("warehouse.issue_cancel_req_approve")}
                    </Btn>
                  </div>
                ):(
                  <div style={{fontSize:11,color:T.t3,marginTop:6}}>{t("warehouse.issue_cancel_req_wait")}</div>
                )}
                {cancelErr&&!cancelOpen&&<div style={{fontSize:11.5,color:T.red,fontWeight:600,marginTop:7}}>{cancelErr}</div>}
              </div>
            )}

            {cancelOpen&&(isPending||isConsumed)&&(
              <div style={{padding:"12px 14px",background:T.redL,border:`1.5px solid ${T.red}44`,borderRadius:9,marginBottom:14}}>
                <div style={{fontSize:12.5,fontWeight:700,color:T.red}}>{t(cMode==="request"?"warehouse.issue_cancel_req_title":"warehouse.issue_cancel_title",{no:detail?.id})}</div>
                <div style={{fontSize:11,color:T.t3,margin:"3px 0 9px"}}>{t(cMode==="request"?"warehouse.issue_cancel_req_hint":"warehouse.issue_cancel_hint")}</div>
                <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("warehouse.issue_cancel_reason")}</div>
                <textarea rows={2} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder={t("warehouse.issue_cancel_reason_ph")}
                  style={{width:"100%",boxSizing:"border-box",padding:"7px 9px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:12,outline:"none",fontFamily:"inherit",resize:"vertical",marginBottom:8}}/>
                {cancelErr&&<div style={{fontSize:11.5,color:T.red,fontWeight:600,marginTop:7}}>{cancelErr}</div>}
                <div style={{display:"flex",gap:8,marginTop:10,justifyContent:"flex-end"}}>
                  <GhostBtn onClick={()=>{setCancelOpen(false);setCancelErr("");}}>{t("common.close")}</GhostBtn>
                  <Btn onClick={handleCancel} disabled={deleting} c={T.red} icon={IcTrash} size="sm">
                    {deleting?t("warehouse.issue_cancelling"):t(cMode==="request"?"warehouse.issue_cancel_req_send":"warehouse.issue_cancel_confirm_btn")}
                  </Btn>
                </div>
              </div>
            )}

            {detail?.remarks&&(
              <div style={{padding:"9px 12px",background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:7,marginBottom:8}}>
                <div style={{fontSize:9.5,color:T.t4,marginBottom:2,fontWeight:700,textTransform:"uppercase",letterSpacing:".4px"}}>{t("common.remarks")}</div>
                <div style={{fontSize:12,color:T.t2,fontStyle:"italic"}}>"{detail.remarks}"</div>
              </div>
            )}
            {/* Bhejte waqt material ki photo (25 Oct 2026, phone se) */}
            {Array.isArray(detail?.send_photo_urls)&&detail.send_photo_urls.length>0&&(
              <div style={{padding:"9px 12px",background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:7,marginBottom:8}}>
                <div style={{fontSize:9.5,color:T.t4,marginBottom:6,fontWeight:700,textTransform:"uppercase",letterSpacing:".4px"}}>{t("warehouse.issue_send_material")}</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {detail.send_photo_urls.map((u,i)=>(
                    <a key={i} href={cld(u, "full")} target="_blank" rel="noopener noreferrer">
                      <img src={cld(u,"thumb")} alt="" style={{width:64,height:64,objectFit:"cover",borderRadius:6,border:`1px solid ${T.b1}`,display:"block"}}/>
                    </a>
                  ))}
                </div>
              </div>
            )}
            {Array.isArray(detail?.challan_photos)&&detail.challan_photos.length>0&&(
              <div style={{padding:"9px 12px",background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:7,marginBottom:8}}>
                <div style={{fontSize:9.5,color:T.t4,marginBottom:6,fontWeight:700,textTransform:"uppercase",letterSpacing:".4px"}}>{t("warehouse.challan_photo")}</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {detail.challan_photos.map((u,i)=>(
                    <a key={i} href={cld(u, "full")} target="_blank" rel="noopener noreferrer">
                      <img src={cld(u,"thumb")} alt="" style={{width:64,height:64,objectFit:"cover",borderRadius:6,border:`1px solid ${T.b1}`,display:"block"}}/>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{padding:"11px 18px",borderTop:`1px solid ${T.b1}`,background:T.surfaceB,flexShrink:0,display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
          <span style={{fontSize:10.5,color:T.t4}}>{isPending?t("warehouse.site_receive_baki"):isReceived?t("warehouse.all_received"):""}</span>
          <div style={{display:"flex",gap:8}}>
            <GhostBtn onClick={onClose}>{t("common.close")}</GhostBtn>
            {isPending&&canReceive&&!receiveOpen&&detail?.project_id&&(
              <Btn onClick={()=>setReceiveOpen(true)} c={T.grn} icon={IcIn} size="sm">{t("warehouse.receive_at_project", { project: detail.project })}</Btn>
            )}
            {/* Cancel sirf site par receive se pehle (Pending) — uske baad Return from Project */}
            {cMode&&(isPending||isConsumed)&&!cancelOpen&&!reqPending&&(
              <Btn onClick={()=>{setCancelOpen(true);setCancelErr("");}} c={T.red} icon={IcTrash} size="sm">
                {t(cMode==="request"?"warehouse.issue_cancel_req_btn":"warehouse.issue_cancel_btn")}
              </Btn>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ── MR TAB ────────────────────────────────────────────────────────
// MRTab supports two modes via `mode` prop:
//   "warehouse": Tab 1 — internal MRs (project_id NULL). Lifecycle: Pending →
//                Approved → Ordered (vendor) → Received (GRN, stock+).
//   "project":   Tab 2 — procurement-driven MRs for projects. Lifecycle:
//                Pending → Approved → Issued (from existing stock).
function MRTab({mrs,onNew,onIssue,onApprove,onReject,onClose,onOrder,onGrn,onSendToProc,onPassToProc,onCheckStock,mode="project",procMode="direct"}){
  const [fStatus,setFStatus]=useState("All");
  const STATUS_S={
    "Pending":        {c:T.amb,bg:T.ambL,brd:T.ambM},
    "Approved":       {c:T.blu,bg:T.bluL,brd:T.bluM},
    "Ordered":        {c:T.pur,bg:T.purL,brd:T.purM},
    "Received":       {c:T.grn,bg:T.grnL,brd:T.grnM},
    "PartialReceived":{c:T.blu,bg:T.bluL,brd:T.bluM},
    "Issued":         {c:T.grn,bg:T.grnL,brd:T.grnM},
    "Partial":        {c:T.blu,bg:T.bluL,brd:T.bluM},
    "Rejected":       {c:T.red,bg:T.redL,brd:T.redM},
    "Closed":         {c:T.slt||T.t3,bg:T.sltL||"#F3F4F6",brd:T.b2},
  };
  const PRIO_S={"High":{c:T.red,bg:T.redL},"Medium":{c:T.amb,bg:T.ambL},"Low":{c:T.slt,bg:T.sltL}};
  const statusFilters = mode==="warehouse"
    ? ["All","Pending","Approved","Ordered","Received","Rejected","Closed"]
    : ["All","Pending","Approved","Issued","Rejected","Closed"];
  const filtered=mrs.filter(m=>fStatus==="All"||m.status===fStatus||(fStatus==="Received"&&m.status==="PartialReceived"));
  // Shared column template — header + every row use this so columns stay aligned.
  const GRID="92px 74px minmax(120px,1fr) minmax(120px,1.1fr) 78px 80px 116px minmax(150px,1.5fr)";
  return(
    <div>
      <div style={{display:"flex",gap:8,marginBottom:12,alignItems:"center",flexWrap:"wrap"}}>
        {statusFilters.map(s=>{
          const count = s==="All"
            ? mrs.length
            : s==="Received"
              ? mrs.filter(m=>m.status==="Received"||m.status==="PartialReceived").length
              : mrs.filter(m=>m.status===s).length;
          return (
            <button key={s} onClick={()=>setFStatus(s)}
              style={{padding:"5px 13px",borderRadius:20,border:`1.5px solid ${fStatus===s?(STATUS_S[s]?.brd||T.blu):T.b1}`,background:fStatus===s?(STATUS_S[s]?.bg||T.bluL):"none",color:fStatus===s?(STATUS_S[s]?.c||T.blu):T.t3,fontSize:11.5,fontWeight:fStatus===s?700:400,cursor:"pointer",fontFamily:"inherit"}}>
              {s} {s!=="All"&&<span style={{marginLeft:3,fontWeight:800}}>{count}</span>}
            </button>
          );
        })}
        <div style={{flex:1}}/>
        {mode==="warehouse"&&onNew&&<Btn onClick={onNew} c={T.pur} icon={IcMR} size="sm">{t("tasks.new_mr")}</Btn>}
      </div>

      {filtered.length===0?<Empty
          label={mode==="warehouse"?t("warehouse.warehouse_ke_liye_koi_mr_nahi"):t("warehouse.project_ke_liye_koi_request_nahi")}
          sub={mode==="warehouse"
            ?t("warehouse.apne_stock_ko_replenish_karne_ke")
            :t("warehouse.procurement_team_issue_from_warehouse_choose")}/>:(
      <div className="gbf-box" style={{background:T.surface,borderRadius:9,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
        {/* Column header */}
        <div className="gbf-head" style={{display:"grid",gridTemplateColumns:GRID,padding:"8px 14px",background:T.sb,gap:10,alignItems:"center"}}>
          {[["MR No","left"],["Date","left"],[mode==="warehouse"?"Source / By":"Project / By","left"],["Material","left"],["Qty","right"],["Value","right"],["Status","left"],["Action","right"]].map(([h,al],i)=>(
            <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px",textAlign:al}}>{h}</span>
          ))}
        </div>
        {filtered.map(mr=>{
          const ss=STATUS_S[mr.status]||STATUS_S["Pending"];
          const ps=PRIO_S[mr.priority]||PRIO_S["Medium"];
          const totalValue = (mr.items||[]).reduce((s,it)=>s+Number(it.qty||0)*Number(it.rate||0),0);
          const shown=mr.items.slice(0,2);
          return(
            <div key={mr.id}
              style={{display:"grid",gridTemplateColumns:GRID,padding:"9px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",gap:10,borderLeft:`3px solid ${ss.c}`,transition:"background .1s"}}
              onMouseEnter={e=>e.currentTarget.style.background=T.bluL+"44"}
              onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              {/* MR No + priority */}
              <div style={{minWidth:0}}>
                <div style={{fontSize:11.5,fontWeight:700,color:T.blu,fontFamily:"monospace"}}>{mr.id}</div>
                <span style={{display:"inline-block",marginTop:3,fontSize:8.5,fontWeight:700,color:ps.c,background:ps.bg,padding:"1px 6px",borderRadius:5}}>{mr.priority}</span>
              </div>
              {/* Date */}
              <span style={{fontSize:11,color:T.t3,whiteSpace:"nowrap"}}>{mr.date}<DarjTag at={mr.created_at} biz={mr.created_at}/></span>
              {/* Project / Source + by */}
              <div style={{minWidth:0}}>
                <div style={{fontSize:12,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{mr.project}</div>
                <div style={{fontSize:10,color:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                  by {mr.requestedBy}
                  {mr.vendor&&<span style={{color:T.t3}}> · {mr.vendor}</span>}
                  {mr.linked_procurement_mr_id&&<span style={{color:T.cyn,fontWeight:600}}> {t("warehouse.from_proc")}</span>}
                </div>
              </div>
              {/* Material names */}
              <div style={{minWidth:0}}>
                {shown.map((it,i)=>(
                  <div key={i} style={{fontSize:11.5,color:T.t1,fontWeight:500,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",marginBottom:i<shown.length-1?3:0}}>{it.material_name||it.name}</div>
                ))}
                {mr.items.length>2&&<div style={{fontSize:10,color:T.t4,marginTop:2}}>+{mr.items.length-2} more</div>}
              </div>
              {/* Qty (aligns row-by-row with Material) */}
              <div style={{textAlign:"right"}}>
                {shown.map((it,i)=>(
                  <div key={i} style={{fontSize:11.5,fontWeight:700,color:T.t1,whiteSpace:"nowrap",marginBottom:i<shown.length-1?3:0}}>{fmtN(it.qty)} <span style={{fontWeight:500,color:T.t4,fontSize:10}}>{it.unit}</span></div>
                ))}
              </div>
              {/* Value */}
              <div style={{textAlign:"right"}}>
                {totalValue>0
                  ?<span style={{fontSize:12,fontWeight:700,color:T.blu}}>₹{fmtN(totalValue)}</span>
                  :<span style={{fontSize:12,color:T.b2}}>—</span>}
              </div>
              {/* Status */}
              <div><Pill label={mr.status} c={ss.c} bg={ss.bg} brd={ss.brd}/></div>
              {/* Action */}
              <div style={{display:"flex",gap:6,alignItems:"center",justifyContent:"flex-end",flexWrap:"wrap"}}>
                  {/* PENDING — admin/super_admin can act inline; everyone else
                      sees the "approval pending" badge as before. */}
                  {mr.status==="Pending"&&onApprove&&onReject&&(
                    <>
                      <Btn onClick={()=>onApprove(mr)} c={T.grn} size="sm" icon={IcChk}>{t("common.approve_2")}</Btn>
                      <button onClick={()=>onReject(mr)}
                        style={{padding:"6px 11px",borderRadius:7,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:4,whiteSpace:"nowrap"}}>
                       {t("common.reject")}
                      </button>
                    </>
                  )}
                  {mr.status==="Pending"&&!(onApprove&&onReject)&&(
                    <div style={{display:"flex",alignItems:"center",gap:5,padding:"6px 11px",borderRadius:7,background:T.ambL,border:`1px solid ${T.ambM}`,whiteSpace:"nowrap"}}>
                      <span style={{fontSize:13}}>⏳</span>
                      <span style={{fontSize:11,color:T.amb,fontWeight:600}}>{t("warehouse.admin_approval_pending")}</span>
                    </div>
                  )}

                  {/* WAREHOUSE MODE — only Order + GRN after approval */}
                  {mode==="warehouse"&&mr.status==="Approved"&&procMode==="direct"&&onOrder&&(
                    <Btn onClick={()=>onOrder(mr)} c={T.pur} size="sm" icon={IcMR}>{t("warehouse.place_order")}</Btn>
                  )}
                  {mode==="warehouse"&&mr.status==="Approved"&&procMode==="via_procurement"&&onSendToProc&&(
                    <Btn onClick={()=>onSendToProc(mr)} c={T.pur} size="sm" icon={IcOut}>{t("warehouse.send_to_procurement")}</Btn>
                  )}
                  {mode==="warehouse"&&mr.status==="Ordered"&&!mr.sent_to_procurement_at&&onGrn&&(
                    <Btn onClick={()=>onGrn(mr)} c={T.grn} size="sm" icon={IcIn}>{t("warehouse.receive_grn")}</Btn>
                  )}
                  {mode==="warehouse"&&mr.status==="Ordered"&&mr.sent_to_procurement_at&&(
                    <div style={{display:"flex",alignItems:"center",gap:5,padding:"6px 11px",borderRadius:7,background:T.purL,border:`1px solid ${T.purM}`,whiteSpace:"nowrap"}}>
                      <span style={{fontSize:13}}>📦</span>
                      <span style={{fontSize:11,color:T.pur,fontWeight:600}}>{t("warehouse.with_procurement_team")}</span>
                    </div>
                  )}
                  {mode==="warehouse"&&mr.status==="PartialReceived"&&onGrn&&(
                    <Btn onClick={()=>onGrn(mr)} c={T.grn} size="sm" icon={IcIn}>{t("warehouse.receive_rest")}</Btn>
                  )}
                  {mode==="warehouse"&&mr.status==="Received"&&(
                    <span style={{fontSize:12,color:T.b2}}>—</span>
                  )}

                  {/* PROJECT MODE — Approved row gets 3 actions + a
                      passive stock-check probe so warehouse staff can
                      make an informed decision:
                        1. Issue from Stock — fulfill directly
                        2. Send to Procurement — escape hatch, wapas
                           vendor PO route khol do
                        3. Stock check (🔍) — small probe, shows current
                           warehouse availability for this material */}
                  {mode==="project"&&mr.status==="Approved"&&(
                    <>
                      {onCheckStock&&(
                        <button onClick={()=>onCheckStock(mr)}
                          title={t("warehouse.warehouse_me_is_material_ka_current")}
                          style={{padding:"5px 9px",borderRadius:7,background:T.bluL,border:`1px solid ${T.bluM}`,color:T.blu,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:3,whiteSpace:"nowrap"}}>
                         {t("warehouse.stock")}
                        </button>
                      )}
                      {onIssue&&<Btn onClick={()=>onIssue(mr)} c={T.amb} size="sm" icon={IcOut}>{t("warehouse.issue_from_stock")}</Btn>}
                      {onPassToProc&&(
                        <button onClick={()=>onPassToProc(mr)}
                          title={t("warehouse.stock_kam_hai_fulfill_nahi_ho")}
                          style={{padding:"6px 11px",borderRadius:7,background:T.surface,border:`1.5px solid ${T.purM||"#DDD6FE"}`,color:T.pur,fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:4,whiteSpace:"nowrap"}}>
                         {t("warehouse.send_to_procurement_2")}
                        </button>
                      )}
                    </>
                  )}
                  {mode==="project"&&mr.status==="Issued"&&(
                    <span style={{fontSize:12,color:T.b2}}>—</span>
                  )}

                  {mr.status==="Rejected"&&(
                    <span style={{fontSize:12,color:T.b2}}>—</span>
                  )}
                  {mr.status==="Closed"&&(
                    <span title={mr.remark||""} style={{fontSize:12,color:T.b2,cursor:mr.remark?"help":"default"}}>—</span>
                  )}

                  {/* Manual close — visible on any non-terminal state.
                      Useful when site doesn't need the material anymore
                      (project on hold, design change, etc.). Requires a
                      mandatory closure reason. */}
                  {onClose && ["Pending","Approved","Ordered","PartialReceived"].includes(mr.status) && (
                    <button onClick={()=>onClose(mr)}
                      title={t("warehouse.manually_close_this_mr_compulsory_reason")}
                      style={{padding:"5px 10px",borderRadius:7,background:"none",border:`1px dashed ${T.b2}`,color:T.t3,fontSize:11,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:4,whiteSpace:"nowrap"}}
                      onMouseEnter={e=>{e.currentTarget.style.background=T.surfaceB;e.currentTarget.style.color=T.red;e.currentTarget.style.borderColor=T.redM;}}
                      onMouseLeave={e=>{e.currentTarget.style.background="none";e.currentTarget.style.color=T.t3;e.currentTarget.style.borderColor=T.b2;}}>
                     {t("warehouse.close")}
                    </button>
                  )}
                </div>
              </div>
          );
        })}
      </div>
      )}
    </div>
  );
}

// ── REQUESTS WRAPPER — splits Tab 1 (Warehouse MR) and Tab 2 (Project) ─
// ── REQUESTS TAB ────────────────────────────────────────────────────
// Standalone Requests mother tab — gives a unified view of all pending
// MRs in one place. Same data is ALSO accessible inside Material In
// (Warehouse MR sub-tab) + Material Out (Project Requests sub-tab) for
// lifecycle-grouped browsing. Two access paths, same source of truth.
function RequestsTab({mrs,projects,users,library,procMode="direct",onSubMR,onApprove,onReject,onClose,onCheckStock}){
  const [sub,setSub]=useState("warehouse");
  const whMrs   = mrs.filter(m=>!m.project_id);
  const projMrs = mrs.filter(m=>!!m.project_id);
  return (
    <div>
      <SubTabBar active={sub} onSelect={setSub} tabs={[
        {id:"warehouse",l:t("warehouse.warehouse_mr"),     count:whMrs.length,  c:T.pur},
        {id:"project",  l:t("warehouse.project_requests"), count:projMrs.length,c:T.cyn},
      ]}/>
      <div style={{padding:"9px 12px",background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,fontSize:11.5,color:T.blu,marginBottom:12,lineHeight:1.55}}><Rich k="warehouse.t_request_sub_admin_t2_drawer" params={{ t: t("warehouse.flow"), sub: sub==="warehouse"?t("warehouse.yahin_se_ya_site_se"):t("warehouse.procurement_se_aati"), t2: t("warehouse.material_approvals") }} />{sub==="warehouse"
          ?(procMode==="via_procurement"
            ?<><b>{t("warehouse.send_to_procurement")}</b> {t("warehouse.button_click_karein_procurement_queue_me")}</>
            :<>{t("warehouse.place_order_receive_grn_buttons_milenge")}</>)
          :<>{t("warehouse.issue_now_button_milega")}</>}
        {sub==="warehouse"&&<span style={{marginLeft:8,padding:"1px 8px",background:procMode==="via_procurement"?T.purL:T.grnL,color:procMode==="via_procurement"?T.pur:T.grn,borderRadius:10,fontSize:10,fontWeight:700}}>{t("warehouse.mode_procmode", { procMode: procMode==="via_procurement"?"Via Procurement":"Direct" })}</span>}
      </div>
      {sub==="warehouse"
        ? <MRTab mrs={whMrs} mode="warehouse" procMode={procMode}
            onNew={onSubMR.openNew?()=>onSubMR.openNew():undefined}
            onOrder={onSubMR.openOrder} onGrn={onSubMR.openGrn}
            onSendToProc={onSubMR.sendToProcurement}
            onApprove={onApprove} onReject={onReject} onClose={onClose}/>
        : <MRTab mrs={projMrs} mode="project" onIssue={onSubMR.openIssue}
            onPassToProc={onSubMR.passToProcurement}
            onApprove={onApprove} onReject={onReject} onClose={onClose}
            onCheckStock={onCheckStock}/>
      }
    </div>
  );
}

// ── SubTab bar — reused by Material In + Material Out + Requests ────
function SubTabBar({tabs,active,onSelect}){
  return (
    <div style={{display:"flex",gap:8,marginBottom:12,padding:3,background:T.surfaceB,borderRadius:9,border:`1px solid ${T.b1}`,width:"fit-content"}}>
      {tabs.map(t=>(
        <button key={t.id} onClick={()=>onSelect(t.id)}
          style={{padding:"7px 16px",borderRadius:6,border:"none",background:active===t.id?t.c:"none",color:active===t.id?"white":T.t3,fontSize:12,fontWeight:active===t.id?700:500,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6}}>
          {t.l}
          <span style={{background:active===t.id?"rgba(255,255,255,0.25)":T.b1,color:active===t.id?"white":T.t3,fontSize:10,fontWeight:800,padding:"1px 7px",borderRadius:10}}>{t.count}</span>
        </button>
      ))}
    </div>
  );
}

// ── MATERIAL IN TAB ─────────────────────────────────────────────────
// Lifecycle view of incoming material:
//   - Received: confirmed GRNs (history)
//   - Warehouse MR: requests warehouse raised that will become GRNs
// ── Site se wapsi aa rahi (28 Oct 2026) ──────────────────────────────
// Prafull: "material ko store me wapas bhejne pe store GRN me show nahi ho raha". Zimmedar ka
// "Wapas karo → Store" tab tak pending rehta hai jab tak store "Store me mila" na dabaye — tabhi
// Return GRN banti hai (neeche list me). Pehle ye button sirf project ke Zimmedari tab me tha, store
// ko raaste wali wapsi dikhti hi nahi thi. Ab GRN list ke upar; khaali ho to kuch nahi dikhta.
function StoreReturnsPanel({whId,canAct,onDone}){
  const [rows,setRows]=useState(null);
  const [busy,setBusy]=useState(0);
  const load=useCallback(()=>{
    api.get("/material-custody/store-returns"+(whId?"?warehouse_id="+encodeURIComponent(whId):""))
      .then(r=>setRows(r&&r.success?(r.data||[]):[])).catch(()=>setRows([]));
  },[whId]);
  useEffect(()=>{load();},[load]);
  if(!rows||!rows.length) return null;
  const decide=async(m,ok)=>{
    let body={};
    if(!ok){
      const ask=window.promptAsync||((msg)=>Promise.resolve(window.prompt(msg)));
      const note=String((await ask(t("warehouse.ret_reject_q")))||"").trim();
      if(!note) return;
      body={note};
    }
    setBusy(m.id);
    const r=await api.post(`/material-custody/move/${m.id}/${ok?"approve":"reject"}`,body).catch(()=>null);
    setBusy(0);
    if(!r||!r.success){ alert((r&&r.message)||t("warehouse.ret_fail")); return; }
    load(); onDone&&onDone();
  };
  return(
    <div style={{background:T.cynL+"66",border:`1px solid ${T.cynM}`,borderLeft:`3px solid ${T.cyn}`,borderRadius:9,padding:"10px 12px",marginBottom:12}}>
      <div style={{fontSize:12.5,fontWeight:700,color:T.cyn}}>{t("warehouse.ret_title",{n:rows.length})}</div>
      <div style={{fontSize:11,color:T.t3,margin:"2px 0 8px"}}>{t("warehouse.ret_hint")}</div>
      {rows.map(m=>(
        <div key={m.id} style={{display:"flex",alignItems:"center",gap:10,padding:"7px 0",borderTop:`1px solid ${T.cynM}`}}>
          {m.photo_urls&&m.photo_urls[0]&&(
            <a href={m.photo_urls[0]} target="_blank" rel="noreferrer"><img src={cld(m.photo_urls[0],"thumb")} alt="" style={{width:38,height:38,objectFit:"cover",borderRadius:6,display:"block"}}/></a>
          )}
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{m.material_name} · {Number(m.qty)} {m.unit}</div>
            <div style={{fontSize:11,color:T.t3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
              {t("warehouse.ret_from",{project:m.project_name||"—",by:m.by_name||"—"})} · {m.issue_no} · {fmtDate(m.created_at)}{m.note?" · "+m.note:""}
            </div>
          </div>
          {canAct&&m.can_decide?(
            <div style={{display:"flex",gap:6,flexShrink:0}}>
              <Btn onClick={()=>decide(m,false)} c={T.red} size="sm" disabled={busy===m.id}>{t("custody.btn_reject")}</Btn>
              <Btn onClick={()=>decide(m,true)} c={T.grn} size="sm" disabled={busy===m.id}>{busy===m.id?"…":t("custody.btn_store_received")}</Btn>
            </div>
          ):<span style={{fontSize:11,color:T.t4}}>{t("warehouse.ret_waiting")}</span>}
        </div>
      ))}
    </div>
  );
}

function MaterialInTab({grns,mrs,projects,users,library,procMode="direct",onNewGRN,onVerifyGRN,onSubMR,onApprove,onReject,onClose,whId,canReturnAct,onReturnDone}){
  const [sub,setSub]=useState("received");
  const whMrs = mrs.filter(m=>!m.project_id);
  const pendingCount = whMrs.filter(m=>["Pending","Approved","Ordered"].includes(m.status)).length;
  return (
    <div>
      <SubTabBar active={sub} onSelect={setSub} tabs={[
        {id:"received",l:t("warehouse.received_grn"),  count:grns.length,c:T.grn},
        {id:"requests",l:t("warehouse.warehouse_mr"),  count:whMrs.length,c:T.pur},
      ]}/>
      {sub==="requests"&&(
        <div style={{padding:"9px 12px",background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,fontSize:11.5,color:T.blu,marginBottom:12,lineHeight:1.55}}><Rich k="warehouse.t_request_yahin_se_ya_site" params={{ t: t("warehouse.flow"), t2: t("warehouse.material_approvals") }} />{procMode==="via_procurement"
            ?<><b>{t("warehouse.send_to_procurement")}</b> {t("warehouse.button_click_karein_procurement_queue_me")}</>
            :<>{t("warehouse.place_order_receive_grn_buttons_milenge")}</>}
          <span style={{marginLeft:8,padding:"1px 8px",background:procMode==="via_procurement"?T.purL:T.grnL,color:procMode==="via_procurement"?T.pur:T.grn,borderRadius:10,fontSize:10,fontWeight:700}}>{t("warehouse.mode_procmode", { procMode: procMode==="via_procurement"?"Via Procurement":"Direct" })}</span>
        </div>
      )}
      {sub==="received"
        ? <><StoreReturnsPanel key={whId||"x"} whId={whId} canAct={canReturnAct} onDone={onReturnDone}/>
            <GrnTab grns={grns} onNew={onNewGRN} onVerify={onVerifyGRN} onChanged={onReturnDone}/></>
        : <MRTab mrs={whMrs} mode="warehouse" procMode={procMode}
            onNew={onSubMR.openNew?()=>onSubMR.openNew():undefined}
            onOrder={onSubMR.openOrder} onGrn={onSubMR.openGrn}
            onSendToProc={onSubMR.sendToProcurement}
            onApprove={onApprove} onReject={onReject} onClose={onClose}/>
      }
    </div>
  );
}

// ── MATERIAL OUT TAB ────────────────────────────────────────────────
// Lifecycle view of outgoing material:
//   - Issued: physical Issue events (history)
//   - Project Requests: requests projects raised that will become Issues
function MaterialOutTab({issues,mrs,projects,onNewIssue,onSelectIssue,onSubMR,onApprove,onReject,onClose,onCheckStock}){
  const [sub,setSub]=useState("issued");
  const projMrs = mrs.filter(m=>!!m.project_id);
  return (
    <div>
      <SubTabBar active={sub} onSelect={setSub} tabs={[
        {id:"issued",  l:t("warehouse.issued"),          count:issues.filter(i=>i.status!=="Cancelled").length,c:T.amb},
        {id:"requests",l:t("warehouse.project_requests"),count:projMrs.length,c:T.cyn},
      ]}/>
      {sub==="requests"&&(
        <div style={{padding:"9px 12px",background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,fontSize:11.5,color:T.blu,marginBottom:12,lineHeight:1.55}}>
          <b>{t("warehouse.flow")}</b> {t("warehouse.request_procurement_se_aati_admin")} <b>{t("warehouse.material_approvals")}</b> {t("warehouse.drawer_me_approve_karega_issue_from")}
        </div>
      )}
      {sub==="issued"
        ? <IssueTab issues={issues} projects={projects} onNew={onNewIssue} onSelect={onSelectIssue}/>
        : <MRTab mrs={projMrs} mode="project" onIssue={onSubMR.openIssue}
            onPassToProc={onSubMR.passToProcurement}
            onApprove={onApprove} onReject={onReject} onClose={onClose}
            onCheckStock={onCheckStock}/>
      }
    </div>
  );
}

// ── TRANSFERS TAB ──────────────────────────────────────────────────
export function TransfersTab({transfers,onNew,onSelect}){
  const [fStatus,setFStatus]=useState("All");
  const STATUS_S={
    "Pending":  {c:T.amb,bg:T.ambL,brd:T.ambM},
    "Partial":  {c:T.blu,bg:T.bluL,brd:T.bluM},
    "Completed":{c:T.grn,bg:T.grnL,brd:T.grnM},
  };
  const filtered=fStatus==="All"?transfers:transfers.filter(t=>t.status===fStatus);
  const pendingCount=transfers.filter(t=>t.status==="Pending").length;
  const partialCount=transfers.filter(t=>t.status==="Partial").length;

  return(
    <div>
      {pendingCount>0&&(
        <div style={{padding:"10px 13px",background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:7,marginBottom:11,display:"flex",alignItems:"center",gap:10}}>
          <IcAlert size={14} color={T.amb}/>
          <span style={{fontSize:12,color:T.amb,fontWeight:700}}>{t("warehouse.pendingcount_transferpendingcount2_pending_receive_destination_site", { pendingCount, pendingCount2: pendingCount>1?"s":"" })}</span>
        </div>
      )}
      <div style={{display:"flex",gap:8,marginBottom:12,alignItems:"center",flexWrap:"wrap"}}>
        <span style={{fontSize:12,fontWeight:600,color:T.t2}}>{t("warehouse.filtered_transfers", { filtered: filtered.length })}</span>
        {["All","Pending","Partial","Completed"].map(s=>(
          <button key={s} onClick={()=>setFStatus(s)}
            style={{padding:"5px 13px",borderRadius:20,border:`1.5px solid ${fStatus===s?(STATUS_S[s]?.brd||T.blu):T.b1}`,background:fStatus===s?(STATUS_S[s]?.bg||T.bluL):"none",color:fStatus===s?(STATUS_S[s]?.c||T.blu):T.t3,fontSize:11.5,fontWeight:fStatus===s?700:400,cursor:"pointer",fontFamily:"inherit"}}>
            {s} {s!=="All"&&<span style={{marginLeft:3,fontWeight:800}}>{transfers.filter(t=>t.status===s).length}</span>}
          </button>
        ))}
        <div style={{flex:1}}/>
        {onNew&&<Btn onClick={onNew} c={T.cyn} icon={IcTrns} size="sm">{t("warehouse.new_transfer")}</Btn>}
      </div>
      {filtered.length===0?<Empty label={t("warehouse.koi_transfer_nahi")} sub={t("warehouse.ek_project_se_dusre_project_me")}/>:(
        <div className="gbf-box" style={{background:T.surface,borderRadius:9,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
          <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"100px 80px 1fr 1fr 100px 95px 100px",padding:"7px 14px",background:T.sb,gap:8}}>
            {["Transfer No","Date","From Project","To Project","Value","By","Status"].map((h,i)=>(
              <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px",textAlign:i===4?"right":"left"}}>{h}</span>
            ))}
          </div>
          {filtered.map(t=>{
            const ss=STATUS_S[t.status]||STATUS_S["Pending"];
            return(
            <div key={t.id} onClick={()=>onSelect(t)}
              style={{display:"grid",gridTemplateColumns:"100px 80px 1fr 1fr 100px 95px 100px",padding:"10px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",transition:"background .1s",cursor:"pointer",gap:8,borderLeft:`3px solid ${ss.c}`}}
              onMouseEnter={e=>e.currentTarget.style.background=T.bluL+"77"}
              onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              <span style={{fontSize:11.5,fontWeight:700,color:T.cyn,fontFamily:"monospace"}}>{t.id}</span>
              <span style={{fontSize:11.5,color:T.t3}}>{t.date}<DarjTag at={t.created_at} biz={t._biz}/></span>
              <div style={{minWidth:0}}>
                <div style={{fontSize:12,fontWeight:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.from}</div>
                <div style={{fontSize:10,color:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{(t.items||[]).map(i=>`${i.material_name||i.name} ×${fmtN(i.qty)} ${i.unit||""}`).join(", ")}</div>
              </div>
              <span style={{fontSize:12,fontWeight:600,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.to}</span>
              <span style={{fontSize:12,fontWeight:700,color:T.cyn,textAlign:"right"}}>₹{fmt(t.total_value||0)}</span>
              <span style={{fontSize:11.5,color:T.t3}}>{t.by}</span>
              <Pill label={t.status} c={ss.c} bg={ss.bg} brd={ss.brd}/>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── TRANSFER DETAIL DRAWER ────────────────────────────────────────
export function TransferDetailDrawer({transfer,onClose,canDelete,canReceive,onDeleted,onReceived}){
  const [detail,setDetail]=useState(transfer);
  const [loading,setLoading]=useState(true);
  const [deleting,setDeleting]=useState(false);
  const [receiveOpen,setReceiveOpen]=useState(false);
  const [receiveItems,setReceiveItems]=useState([]);
  const [receiving,setReceiving]=useState(false);
  // Receive par do photo tile — Rec slip + Material (purani key material_transfer)
  // (10 Oct 2026, E). Store me receive par GRN nahi banti: rok wahi lagti hai,
  // photo kahin judti nahi (server pehle bhi aisa hi tha).
  const phRef=useRef(null);
  const [infoRev,setInfoRev]=useState(0);   // upar ki jaankari badli (StoreInfoEdit) → dobara laao

  useEffect(()=>{
    if(!transfer?.dbId)return;
    setLoading(true);
    api.get(`/warehouse/transfers/${transfer.dbId}`).then(r=>{
      if(r.success){
        const d={...r.data,id:r.data.transfer_no,dbId:r.data.id,_biz:r.data.date,date:fmtDate(r.data.date),from:r.data.from_warehouse_name||r.data.from_project_name||r.data.from_location,to:r.data.to_warehouse_name||r.data.to_project_name||r.data.to_location,by:r.data.transferred_by_name};
        setDetail(d);
        setReceiveItems((r.data.items||[]).map(it=>({id:it.id,material_name:it.material_name,unit:it.unit,qty:Number(it.qty),received_qty:Number(it.qty)})));
      }
      setLoading(false);
    }).catch(()=>setLoading(false));
  },[transfer?.dbId,infoRev]);

  const handleDelete=async()=>{
    // (MAT-17) Ab server store wale sire bhi ulte karta hai — text wahi bataye jo sach me hota hai.
    if(!await window.confirmAsync(t("warehouse.transfer_delete_confirm", { id: detail.id }))) return;
    const reason=await askDeleteReason(); if(reason==null) return;
    setDeleting(true);
    const r=await api.del(`/warehouse/transfers/${detail.dbId}`,{reason});
    setDeleting(false);
    if(r.success){onDeleted&&onDeleted();onClose();}
    else alert(r.message||"Delete failed");
  };

  const handleReceive=async()=>{
    setReceiving(true);
    // Site par: rec slip ka intezaar, material ki photo peeche chadh sakti hai (GRN par
    // judti hai). Store me GRN nahi — wahan teeno upload poore hone ka intezaar.
    const ph=phRef.current;
    const toStore=!!detail?.to_warehouse_id;
    if(ph&&!(await ph.ready({wait:toStore}))){ setReceiving(false); return; }
    const items=receiveItems.map(it=>({id:it.id,received_qty:Number(it.received_qty||0)}));
    const r=await api.post(`/warehouse/transfers/${detail.dbId}/receive`,{items,...(ph?ph.body():{})});
    setReceiving(false);
    if(r.success){
      const msg=ph?ph.done(r.data?.grn_id||null,{dup:r.data?.rec_slip_dup,receivingIssue:r.data?.receiving_issue}):"";
      if(msg) alert(msg);
      onReceived&&onReceived();
      // refresh detail
      api.get(`/warehouse/transfers/${detail.dbId}`).then(rr=>{
        if(rr.success){
          const d={...rr.data,id:rr.data.transfer_no,dbId:rr.data.id,_biz:rr.data.date,date:fmtDate(rr.data.date),from:rr.data.from_warehouse_name||rr.data.from_project_name||rr.data.from_location,to:rr.data.to_warehouse_name||rr.data.to_project_name||rr.data.to_location,by:rr.data.transferred_by_name};
          setDetail(d);
          setReceiveOpen(false);
        }
      });
    }
    else { if(ph) ph.fail(r); alert(r.message||t("grn.save_failed")); }
  };

  const items=detail?.items||[];
  const totalQty=items.reduce((s,i)=>s+Number(i.qty||0),0);
  const totalValue=items.reduce((s,i)=>s+Number(i.qty||0)*Number(i.rate||0),0);
  const isPending=detail?.status==="Pending";
  const isPartial=detail?.status==="Partial";
  const isCompleted=detail?.status==="Completed";
  const STATUS_S={"Pending":{c:T.amb,bg:T.ambL,brd:T.ambM},"Partial":{c:T.blu,bg:T.bluL,brd:T.bluM},"Completed":{c:T.grn,bg:T.grnL,brd:T.grnM}};
  const ss=STATUS_S[detail?.status]||STATUS_S["Pending"];

  return (
    <>
      <BackClose onClose={onClose}/>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:400}}/>
      <div style={{position:"fixed",right:0,top:0,bottom:0,width:"min(560px,96vw)",background:T.surface,zIndex:401,boxShadow:"-6px 0 32px rgba(0,0,0,0.18)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",animation:"slideIn .2s ease-out"}}>
        <div style={{background:T.sb,padding:"13px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:34,height:34,borderRadius:8,background:T.cyn+"33",display:"flex",alignItems:"center",justifyContent:"center"}}>
              <IcTrns size={15} color="#fff"/>
            </div>
            <div>
              <div style={{fontSize:14,fontWeight:700,color:"white",fontFamily:"monospace"}}>{detail?.id||transfer?.id}</div>
              <div style={{fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:1}}>{t("warehouse.project_to_project_transfer_date", { date: detail?.date||transfer?.date })}</div>
            </div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><IcX size={14}/></button>
        </div>

        {loading?(
          <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:T.t4,fontSize:13}}>{t("common.loading")}</div>
        ):(
          <div style={{flex:1,overflowY:"auto",padding:"14px 18px"}}>
            {/* Status banner — pending dominant */}
            {isPending&&(
              <div style={{padding:"11px 14px",background:T.ambL,border:`1.5px solid ${T.ambM}`,borderRadius:8,marginBottom:12,display:"flex",alignItems:"center",gap:10}}>
                <span style={{fontSize:18}}>⏳</span>
                <div style={{flex:1}}>
                  <div style={{fontSize:12.5,fontWeight:700,color:T.amb}}>{t("warehouse.pending_receive_at_to", { to: detail.to })}</div>
                  <div style={{fontSize:11,color:T.amb,marginTop:2}}>{t("warehouse.source_from_ka_debit_ho_chuka", { from: detail.from })}</div>
                </div>
              </div>
            )}
            {isPartial&&(
              <div style={{padding:"11px 14px",background:T.bluL,border:`1.5px solid ${T.bluM}`,borderRadius:8,marginBottom:12}}>
                <div style={{fontSize:12.5,fontWeight:700,color:T.blu}}>{t("warehouse.partially_received")}</div>
                <div style={{fontSize:11,color:T.blu,marginTop:2}}>{t("warehouse.kuch_items_kam_aaye_received_qty")}</div>
              </div>
            )}

            {/* Route card */}
            <div style={{padding:"14px 16px",background:`linear-gradient(135deg, ${T.bluL} 0%, ${T.cynL} 100%)`,borderRadius:10,border:`1px solid ${T.cynM}`,marginBottom:14}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:14,alignItems:"center"}}>
                <div>
                  <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("material_transfer.from_project")}</div>
                  <div style={{fontSize:14,fontWeight:700,color:T.t1}}>{detail?.from||"—"}</div>
                  <div style={{fontSize:10.5,color:T.red,marginTop:3,fontWeight:600}}>{t("warehouse.debit_immediate")}</div>
                </div>
                <div style={{color:T.cyn,fontSize:24,fontWeight:800}}>→</div>
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("warehouse.to_project_2")}</div>
                  <div style={{fontSize:14,fontWeight:700,color:T.t1}}>{detail?.to||"—"}</div>
                  <div style={{fontSize:10.5,color:isCompleted?T.grn:isPartial?T.blu:T.amb,marginTop:3,fontWeight:600}}>
                    {isCompleted?t("warehouse.credited"):isPartial?t("warehouse.partial"):t("warehouse.pending_receive")}
                  </div>
                </div>
              </div>
            </div>

            <DarjLine at={detail?.created_at} by={detail?.created_by_name} style={{marginBottom:10}}/>
            <StoreInfoEdit entity="wh_transfer" id={detail?.dbId} url={`/warehouse/transfers/${detail?.dbId}/info`}
              cancelled={!!detail?.cancelled_at||detail?.status==="Cancelled"}
              fields={[
                {k:"date",label:t("common.date"),type:"date"},
                {k:"driver_name",label:t("entry_edit.f_driver_name")},
                {k:"driver_phone",label:t("entry_edit.f_driver_phone"),type:"tel"},
                {k:"notes",label:t("common.notes"),type:"area"},
              ]}
              values={{date:detail?._biz,driver_name:detail?.driver_name,driver_phone:detail?.driver_phone,notes:detail?.notes}}
              onSaved={()=>{ setInfoRev(x=>x+1); onReceived&&onReceived(); }}/>
            {/* Meta grid */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:14}}>
              <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
                <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("common.status")}</div>
                <Pill label={detail?.status||t("common.pending")} c={ss.c} bg={ss.bg} brd={ss.brd}/>
              </div>
              <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
                <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{t("warehouse.transferred_by")}</div>
                <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{detail?.by||"—"}</div>
              </div>
              <div style={{padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`}}>
                <div style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",marginBottom:3}}>{detail?.received_at?t("common.received"):t("common.created")}</div>
                <div style={{fontSize:12,fontWeight:600,color:T.t1}}>
                  {detail?.received_at?(<>{detail.received_by_name||"—"}<div style={{fontSize:10,color:T.t4,fontWeight:400}}>{fmtDate(detail.received_at)}</div></>):fmtDate(detail?.created_at)}
                </div>
              </div>
            </div>

            {/* Custodian — maal le ja raha (25 Oct 2026, mobile se) */}
            {detail?.custodian_name&&(
              <div style={{display:"flex",alignItems:"baseline",gap:8,padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,marginTop:-4,marginBottom:14}}>
                <span style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px"}}>{t("warehouse.tr_custodian")}</span>
                <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{detail.custodian_name}{detail.custodian_phone?" · "+detail.custodian_phone:""}</span>
              </div>
            )}
            {detail?.driver_name&&(
              <div style={{display:"flex",alignItems:"baseline",gap:8,padding:"9px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,marginTop:-4,marginBottom:14}}>
                <span style={{fontSize:9,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px"}}>{t("warehouse.drv_short")}</span>
                <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{detail.driver_name}{detail.driver_phone?" · "+detail.driver_phone:""}</span>
              </div>
            )}
            {detail?.status==="Cancelled"&&detail?.cancel_reason&&(
              <div style={{padding:"9px 11px",background:T.redL,borderRadius:7,border:`1px solid ${T.red}33`,fontSize:12,color:T.red,marginTop:-4,marginBottom:14}}>{t("warehouse.tr_cancel_was",{reason:detail.cancel_reason})}</div>
            )}

            {/* Items table */}
            <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7,display:"flex",justifyContent:"space-between"}}>
              <span>{t("warehouse.items_items", { items: items.length })}</span>
              <span style={{textTransform:"none",letterSpacing:0,color:T.t1,fontWeight:700}}>{t("warehouse.qty_fmtn_value_fmtn2", { fmtN: fmtN(totalQty), fmtN2: fmtN(totalValue) })}</span>
            </div>
            <div className="gbf-box" style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:14}}>
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"1fr 50px 70px 70px 80px 80px",padding:"7px 11px",background:T.sb,gap:8}}>
                {["Material","Unit","Qty","Rate","Value","Received"].map((h,i)=>(
                  <span key={i} style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,.5)",textTransform:"uppercase",letterSpacing:".3px",textAlign:i>=2?"right":"left"}}>{h}</span>
                ))}
              </div>
              {items.map((it,i)=>{
                const recvD=it.received_qty!=null?Number(it.received_qty):null;
                const short=recvD!=null&&recvD<Number(it.qty);
                return(
                <div key={i} style={{display:"grid",gridTemplateColumns:"1fr 50px 70px 70px 80px 80px",padding:"9px 11px",gap:8,borderBottom:i<items.length-1?`1px solid ${T.b1}`:"none",background:i%2?"#fff":T.surfaceB,alignItems:"center"}}>
                  <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{it.material_name||it.name}</span>
                  <span style={{fontSize:11,color:T.t3}}>{it.unit||"—"}</span>
                  <span style={{fontSize:12,fontWeight:600,color:T.cyn,textAlign:"right"}}>{fmtN(it.qty)}</span>
                  <span style={{fontSize:11,color:T.t3,textAlign:"right"}}>₹{fmtN(it.rate||0)}</span>
                  <span style={{fontSize:12,fontWeight:600,color:T.cyn,textAlign:"right"}}>₹{fmt(Number(it.qty||0)*Number(it.rate||0))}</span>
                  <span style={{fontSize:12,fontWeight:700,color:recvD==null?T.t4:short?T.amb:T.grn,textAlign:"right"}}>
                    {recvD==null?"—":short?`${fmtN(recvD)}/${fmtN(it.qty)}`:`✓ ${fmtN(recvD)}`}
                  </span>
                </div>
                );
              })}
            </div>

            {/* Bhejte waqt ki photo — slip / challan + material (25 Oct 2026, mobile se) */}
            {((detail?.send_slip_urls||[]).length>0||(detail?.send_photo_urls||[]).length>0)&&(
              <div style={{marginBottom:14}}>
                <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>{t("warehouse.tr_send_photos")}</div>
                {[
                  {title:t("warehouse.tr_send_slip"),urls:detail.send_slip_urls||[]},
                  {title:t("grn_ph.material"),urls:detail.send_photo_urls||[]},
                ].filter(g=>g.urls.length>0).map((g,gi)=>(
                  <div key={gi} style={{padding:"8px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,marginBottom:6}}>
                    <div style={{fontSize:11.5,fontWeight:700,color:T.t1}}>{g.title}</div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:6}}>
                      {g.urls.map((u,i)=>(
                        <a key={i} href={cld(u, "full")} target="_blank" rel="noopener noreferrer">
                          <img src={cld(u,"thumb")} alt="" style={{width:56,height:56,objectFit:"cover",borderRadius:6,border:`1px solid ${T.b1}`,display:"block"}}/>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Receive ki photo — store me receive par GRN nahi banti, isliye transfer par hi (13 Oct 2026) */}
            {(detail?.rec_slip_url||detail?.rec_slip_no||(detail?.site_photo_urls||[]).length>0)&&(
              <div style={{marginBottom:14}}>
                <div style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:7}}>{t("warehouse.transfer_rec_photos")}</div>
                {[
                  {title:t("grn_ph.rec_slip")+(detail.rec_slip_no?" · "+t("grn_ph.rec_slip_no")+" "+detail.rec_slip_no:""),urls:(detail.rec_slip_urls||[]).length?detail.rec_slip_urls:detail.rec_slip_url?[detail.rec_slip_url]:[],show:!!(detail.rec_slip_url||detail.rec_slip_no)},
                  {title:t("grn_ph.material"),urls:detail.site_photo_urls||[],show:(detail.site_photo_urls||[]).length>0},
                ].filter(g=>g.show).map((g,gi)=>(
                  <div key={gi} style={{padding:"8px 11px",background:T.surfaceB,borderRadius:7,border:`1px solid ${T.b1}`,marginBottom:6}}>
                    <div style={{fontSize:11.5,fontWeight:700,color:T.t1}}>{g.title}</div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:6}}>
                      {g.urls.map((u,i)=>(
                        <a key={i} href={cld(u, "full")} target="_blank" rel="noopener noreferrer">
                          <img src={cld(u,"thumb")} alt="" style={{width:56,height:56,objectFit:"cover",borderRadius:6,border:`1px solid ${T.b1}`,display:"block"}}/>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Receive editor */}
            {receiveOpen&&isPending&&(
              <div style={{padding:"12px 14px",background:T.grnL,border:`2px solid ${T.grnM}`,borderRadius:9,marginBottom:14}}>
                <div style={{fontSize:12,fontWeight:700,color:T.grn,marginBottom:8}}>{t("warehouse.receive_at_to", { to: detail.to })}</div>
                <div style={{fontSize:11,color:T.t3,marginBottom:10}}>{t("warehouse.actual_received_qty_edit_kar_sakte_2")}</div>
                {receiveItems.map((it,i)=>(
                  <div key={i} style={{display:"grid",gridTemplateColumns:"1fr 90px",gap:8,marginBottom:7,alignItems:"center"}}>
                    <div>
                      <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{it.material_name}</div>
                      <div style={{fontSize:10.5,color:T.t4}}>{t("warehouse.sent_fmtn_unit", { fmtN: fmtN(it.qty), unit: it.unit })}</div>
                    </div>
                    <input type="number" value={it.received_qty} max={it.qty}
                      onChange={e=>{const v=e.target.value;setReceiveItems(p=>p.map((x,j)=>j===i?{...x,received_qty:v}:x));}}
                      style={{height:32,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:12,outline:"none",fontFamily:"inherit",textAlign:"right"}}/>
                  </div>
                ))}
                <GrnPhotoTiles ref={phRef} inbound="material_transfer"
                  dest={detail?.to_project_id?{projectId:detail.to_project_id}:{warehouseId:detail?.to_warehouse_id}}/>
                <div style={{display:"flex",gap:8,marginTop:10,justifyContent:"flex-end"}}>
                  <GhostBtn onClick={()=>setReceiveOpen(false)}>{t("common.cancel")}</GhostBtn>
                  <Btn onClick={handleReceive} disabled={receiving} c={T.grn} icon={IcChk} size="sm">
                    {receiving?t("common.saving"):t("warehouse.confirm_receive_creates_grn")}
                  </Btn>
                </div>
              </div>
            )}

            {/* Ledger note */}
            {detail?.from_project_id&&detail?.to_project_id&&(
              <div style={{padding:"10px 12px",background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,fontSize:11.5,color:T.blu}}>
                <div style={{fontWeight:700,marginBottom:3}}>{t("warehouse.material_ledger_pe_asar")}</div>
                <div style={{fontSize:11,lineHeight:1.5}}><Rich k="warehouse.from_ke_ledger_me_ye_items" params={{ from: detail.from }} /><br/>
                  • <b>{detail.to}</b> me {isPending?<span><b>{t("warehouse.abhi_nahi")}</b> {t("warehouse.dikh_raha_receive_karne_par_grn")}</span>:<span><b>{detail.id}</b> {t("warehouse.ek_grn_ki_tarah_dikh_raha")}</span>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer actions */}
        <div style={{padding:"11px 18px",borderTop:`1px solid ${T.b1}`,background:T.surfaceB,flexShrink:0,display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
          <span style={{fontSize:10.5,color:T.t4}}>
            {isPending?t("warehouse.site_receive_baki"):isCompleted?t("warehouse.all_received"):""}
          </span>
          <div style={{display:"flex",gap:8}}>
            <GhostBtn onClick={onClose}>{t("common.close")}</GhostBtn>
            {isPending&&canReceive&&!receiveOpen&&(
              <Btn onClick={()=>setReceiveOpen(true)} c={T.grn} icon={IcIn} size="sm">{t("warehouse.receive_at_to", { to: detail?.to })}</Btn>
            )}
            {canDelete&&(
              <Btn onClick={handleDelete} disabled={deleting} c={T.red} icon={IcTrash} size="sm">
                {deleting?t("common.deleting"):t("warehouse.delete_reverse")}
              </Btn>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ── WAREHOUSE MODULE ──────────────────────────────────────────────
// deepLink (13 Oct 2026): ghanti "GRN hatani hai" → { grn, wh, mat } — wahi store,
// Stock tab, us material ka drawer aur khaate me wo GRN line (App.js parseNotifLink).
function WarehouseModule({deepLink,onDeepLinkDone}={}){
  const [tab,setTab]=useState("stock");
  const [stock,setStock]=useState([]);
  const [grns,setGrns]=useState([]);
  const [issues,setIssues]=useState([]);
  const [mrs,setMrs]=useState([]);
  const [transfers,setTransfers]=useState([]);
  const [projects,setProjects]=useState([]);
  const [users,setUsers]=useState([]);
  const [library,setLibrary]=useState([]);
  const [procMode,setProcMode]=useState("direct"); // direct | via_procurement
  const [loading,setLoading]=useState(true);

  // Modal state
  const [matModalOpen,setMatModalOpen]=useState(null); // { material? } or {} to create
  const [addStockTarget,setAddStockTarget]=useState(null);
  const [issueTarget,setIssueTarget]=useState(null);    // single material quick issue
  const [grnNewOpen,setGrnNewOpen]=useState(false);
  const [issueNewOpen,setIssueNewOpen]=useState(false);
  const [mrNewOpen,setMrNewOpen]=useState(false);
  const [mrPrefill,setMrPrefill]=useState(null);  // {name,unit} when MR raised from a stock row
  const [transferNewOpen,setTransferNewOpen]=useState(false);
  const [issueFromMR,setIssueFromMR]=useState(null);    // {mr} when issuing against MR
  const [matDetail,setMatDetail]=useState(null);
  const [expStock,setExpStock]=useState(null);   // { material, info } — stock kharche ki entry se bana tha
  const [grncPending,setGrncPending]=useState([]);   // [{material_name, cancel_pending}] — GRN hatane ki khuli request
  const [transferDetail,setTransferDetail]=useState(null);
  const [orderMR,setOrderMR]=useState(null);       // Tab 1: place order modal target
  const [grnMR,setGrnMR]=useState(null);           // Tab 1: receive GRN modal target
  const [issueDetail,setIssueDetail]=useState(null);
  const [disposeOpen,setDisposeOpen]=useState(false);   // Kharab / Kabad nikalo
  const [hiddenOpen,setHiddenOpen]=useState(false);     // "Hataye hue" item ki list
  const [dispSeq,setDispSeq]=useState(0);               // nikasi list dobara laao
  const [gintiPending,setGintiPending]=useState(0);     // approval baaki ginti — tab ka badge

  // Current user
  const meUser = (() => { try { return JSON.parse(localStorage.getItem("gb_user")) || {}; } catch { return {}; } })();
  // Roles & Access (5 Oct 2026) — har button wahi tick maange jo server
  // (routes/warehouse.js, warehouse-ginti.js) maangta hai:
  //   Create = store, naya material, add-stock
  //   Entry  = GRN (har tarah), issue, store MR, procurement ko bhejna,
  //            transfer, ginti bharna, nikasi (transition me Create bhi)
  //   Edit   = material sudhaar, GRN verify, MR order / band karna
  //   Delete = material, issue, transfer hatana (wajah ke saath) — admin/PM
  //            role ki shart hati, sirf tick
  const whCreate = can("Warehouse", "create", meUser);
  const whEntry = canEntry("Warehouse", meUser);
  const whEdit = can("Warehouse", "edit", meUser);
  const whDelete = can("Warehouse", "delete", meUser);
  // Admin-only (11 Oct 2026, AA): khaate ki line se qty theek karna aur issue
  // Cancel — dono par company ka Admin password bhi (server deleteGuard).
  const isAdmin = ["admin","super_admin"].includes((meUser?.role||"").toLowerCase());
  const whRecv = canEntry(["Warehouse", "Material"], meUser);
  // Store MR manzoori = PATCH /warehouse/mr/:id (Approved/Rejected) — server
  // Warehouse ka Approve maangta hai, transition me Edit bhi.
  const canApproveMR = canAny("Warehouse", "approve", {}, meUser) || whEdit;
  // Ginti / nikasi: bharna = Warehouse Entry; approve = admin ya
  // Warehouse ka Approve tick — STRICT (row hi nahi = nahi), server jaisa.
  const canGintiCreate = whEntry;
  const canGintiApprove = canApproveAction({ perm: ["Warehouse", "approve", { strict: true }] }, meUser);

  // Approve / Reject — inline buttons on Pending MR rows (shown when canApproveMR).
  // BOTH warehouse-internal (project_id=NULL) AND procurement-linked (project_id
  // is set) wh_material_requests rows live in wh_material_requests — their id
  // is mr.dbId. The procurement MR (when linked) was already approved by admin
  // earlier; what we're approving here is the warehouse-side dispatch.
  // → use PATCH /warehouse/mr/:id with status field in BOTH cases.
  const approveMR = async (mr) => {
    if (!mr?.dbId) return;
    try {
      const res = await api.patch(`/warehouse/mr/${mr.dbId}`, { status: "Approved" });
      if (res.success) await loadAll();
      else alert(res.message || "Approve failed");
    } catch (e) { alert(e.message); }
  };
  const rejectMR = async (mr) => {
    if (!mr?.dbId) return;
    const reason = await window.promptAsync(t("payroll.reject_reason_optional"), "");
    if (reason === null) return; // user cancelled
    try {
      const res = await api.patch(`/warehouse/mr/${mr.dbId}`, {
        status: "Rejected",
        rejected_reason: reason || "Rejected by admin",
      });
      if (res.success) await loadAll();
      else alert(res.message || "Reject failed");
    } catch (e) { alert(e.message); }
  };
  // Stock check probe — quick lookup so warehouse staff can decide
  // whether to issue from stock OR pass back to procurement BEFORE
  // committing. Shows current available qty (master) + pending pipeline.
  const checkStockMR = async (mr) => {
    const matName = mr.items?.[0]?.material_name || mr.items?.[0]?.name || mr.item_name;
    if (!matName) { alert(t("warehouse.material_name_nahi_mila")); return; }
    const need = Number(mr.items?.[0]?.qty || mr.quantity || 0);
    try {
      const [stockRes, pipeRes] = await Promise.all([
        api.get(`/warehouse/check-stock?name=${encodeURIComponent(matName)}&qty=${need}`),
        api.get(`/warehouse/mr-pipeline-check?type=warehouse&name=${encodeURIComponent(matName)}`),
      ]);
      const s = stockRes?.data || {};
      const p = pipeRes?.data || {};
      const lines = [];
      lines.push(`📦 ${matName} — stock check`);
      lines.push("");
      lines.push(`   This MR needs:    ${need} ${s.unit || mr.items?.[0]?.unit || ""}`);
      lines.push(`   Store stock:  ${s.available || 0} ${s.unit || ""}`);
      if (Number(s.rate) > 0) lines.push(`   Master rate:      ₹${Number(s.rate).toFixed(2)} / ${s.unit || ""}`);
      lines.push("");
      if (p.in_pipeline && p.entries?.length > 0) {
        lines.push(`⚠ Pending pipeline (other wh_mrs not yet issued):`);
        p.entries.forEach(e => lines.push(`     • ${e.mr_no} — ${e.status} — ${e.pending_qty} ${e.unit || ""}`));
        lines.push(`   Total pending: ${p.total_pending_qty} ${p.unit || ""}`);
        const free = Math.max(0, Number(s.available || 0) - Number(p.total_pending_qty || 0));
        lines.push(`   Net free to allocate: ${free} ${s.unit || ""}`);
      } else {
        lines.push(`✓ No other pending wh_mrs — full stock is free.`);
      }
      lines.push("");
      lines.push(s.sufficient
        ? "✅ Stock sufficient — Issue from Stock pe click karo."
        : "❌ Stock insufficient — Send to Procurement consider karo.");
      alert(lines.join("\n"));
    } catch (e) { alert("Stock check failed: " + e.message); }
  };

  // Manual close — any non-terminal MR (Pending / Approved / Ordered).
  // Reason is mandatory. Linked procurement MR also gets closed by backend.
  const closeMR = async (mr) => {
    if (!mr?.dbId) return;
    const reason = await window.promptAsync(
      `${mr.id || `MR-${mr.dbId}`} close karne ka reason (mandatory):\n` +
      "(e.g. site need cancel, design change, project on hold)",
      ""
    );
    if (reason === null) return; // user cancelled
    if (!reason.trim()) { alert(t("warehouse.closure_reason_zaroori_hai")); return; }
    try {
      const res = await api.patch(`/warehouse/mr/${mr.dbId}`, {
        status: "Closed",
        closure_reason: reason.trim(),
      });
      if (res.success) await loadAll();
      else alert(res.message || "Close failed");
    } catch (e) { alert(e.message); }
  };

  // ── Kaun sa godown khula hai ────────────────────────────────
  // Company ke kai godown ho sakte hain. Sab dikhte hain, khulta
  // wahi hai jiska user incharge hai (backend batata hai), warna
  // company ka default. Chunav api.js me chipak jata hai, isliye
  // niche ki har call apne aap usi godown ki ban jati hai.
  const [warehouses,setWarehouses]=useState([]);
  // List sach me aa gayi (network galti par "koi store nahi" na dikhe).
  const [whLoaded,setWhLoaded]=useState(false);
  const [whId,setWhId]=useState(()=>getWarehouseId());
  const [whOverview,setWhOverview]=useState(null);
  const activeWh = warehouses.find(w=>String(w.id)===String(whId)) || null;

  const loadWarehouses=useCallback(async()=>{
    const r=await api.get("/warehouse/warehouses").catch(()=>({success:false}));
    if(!r.success) return null;
    const list=r.data||[];
    setWarehouses(list);
    setWhLoaded(true);
    const current=getWarehouseId();
    // Band store kabhi na khule — pehle yaad rakha hua (ya list ka pehla) band
    // store bhi chun liya jaata tha, aur poora module ek chhupe store par chalta
    // (3 Oct 2026, Settings se store band hone ke baad).
    const live=list.filter(w=>Number(w.is_active??1)!==0);
    const valid=current&&live.some(w=>String(w.id)===String(current));
    const pick=valid?current:(r.my_warehouse_id||live[0]?.id||null);
    if(pick&&String(pick)!==String(current)) setWarehouseId(pick);
    setWhId(pick?String(pick):null);
    return pick;
  },[]);

  const loadOverview=useCallback(async()=>{
    const r=await api.get("/warehouse/warehouses/overview").catch(()=>({success:false}));
    if(r.success) setWhOverview(r.data||null);
  },[]);

  const loadAll=useCallback(async()=>{
    try{
      await loadWarehouses();
      const [sRes,gRes,iRes,mRes,tRes,pRes,uRes,libRes,settRes]=await Promise.all([
        api.get("/warehouse/materials"),
        api.get("/warehouse/grn"),
        api.get("/warehouse/issues"),
        api.get("/warehouse/mr"),
        api.get("/warehouse/transfers"),
        api.get("/projects").catch(()=>({success:false})),
        api.get("/projects/team-members").catch(()=>({success:false})),
        api.get("/library/materials").catch(()=>({success:false})),
        api.get("/settings/company").catch(()=>({success:false})),
      ]);
      if(settRes.success&&settRes.data) setProcMode(settRes.data.warehouse_procurement_mode||"direct");
      if(sRes.success) setStock((sRes.data||[]).map(m=>({...m,value:m.stock_value!=null?Number(m.stock_value)||0:(Number(m.qty)||0)*(Number(m.rate)||0),qty:Number(m.qty)||0,min_qty:Number(m.min_qty)||0,max_qty:Number(m.max_qty)||0,rate:Number(m.rate)||0,minQty:Number(m.min_qty)||0,maxQty:Number(m.max_qty)||0,qty_damaged:Number(m.qty_damaged)||0,qty_scrap:Number(m.qty_scrap)||0,qty_repair:Number(m.qty_repair)||0})));
      // Hatayi gayi GRN (12 Oct 2026, khaate se "GRN hatao") — status "Cancelled" dikhe.
      if(gRes.success) setGrns((gRes.data||[]).map(g=>({...g,status:g.cancelled_at?"Cancelled":g.status,id:g.grn_no||`GRN-${g.id}`,dbId:g.id,_biz:g.date,date:fmtDate(g.date),poNo:g.po_no||"—",vendor:g.vendor||"—",by:g.received_by_name||"—",total:Number(g.total)||0,items:(g.items||[]).map(it=>({...it,name:it.material_name||it.name||"—",matId:it.material_id,ordQty:Number(it.ordered_qty)||0,recQty:Number(it.received_qty)||0,rate:Number(it.rate)||0,amount:Number(it.amount)||0,unit:it.unit||""}))})));
      if(iRes.success) setIssues((iRes.data||[]).map(i=>({...i,id:i.issue_no||`ISS-${i.id}`,dbId:i.id,_biz:i.date,date:fmtDate(i.date),project:i.project_name||"—",issuedTo:i.issued_to_name||"—",by:i.issued_by_name||"—",zimmedar:i.custodian_name||"",zimParty:i.custody_party_name||"",woLabel:i.wo_label||"",zimId:i.custodian_user_id||null,total:Number(i.total)||0,remarks:i.remarks||"",status:i.status||"Pending",items:(i.items||[]).map(it=>({...it,name:it.material_name||it.name||"—",matId:it.material_id,qty:Number(it.qty)||0,rate:Number(it.rate)||0,unit:it.unit||""}))})));
      if(mRes.success) setMrs((mRes.data||[]).map(m=>({...m,project:m.project_name||(m.project_id?"—":(m.warehouse_name?`${m.warehouse_name} ${t("warehouse.internal_request")}`:"Store (internal)")),requestedBy:m.requested_by_name||"—",id:m.mr_no||`MR-${m.id}`,dbId:m.id,_biz:m.date,date:fmtDate(m.date),items:m.items||[]})));
      if(tRes.success) setTransfers((tRes.data||[]).map(t=>({...t,from:t.from_warehouse_name||t.from_project_name||t.from_location||"—",to:t.to_warehouse_name||t.to_project_name||t.to_location||"—",by:t.transferred_by_name||"—",id:t.transfer_no||`TRF-${t.id}`,dbId:t.id,_biz:t.date,date:fmtDate(t.date),items:t.items||[],total_value:Number(t.total_value)||0})));
      if(pRes.success) setProjects((pRes.data||[]).map(p=>({id:p.id,name:p.name})));
      if(uRes.success) setUsers((uRes.data||[]).map(u=>({id:u.id,name:u.name})));
      if(libRes.success) setLibrary((libRes.data||[]).map(m=>({id:m.id,name:m.name,unit:m.unit||"Nos",category:m.category_name||"",rate:Number(m.last_rate||m.base_rate||0)})));
      api.get("/warehouse/counts?status=pending").then(r=>setGintiPending(r.success?(r.data||[]).length:0)).catch(()=>{});
      // GRN hatane ki khuli request (13 Oct 2026) — Ledger tab hata, to Stock tab ke upar patti.
      api.get("/warehouse/material-ledger").then(r=>setGrncPending(r.success?(r.data||[]).filter(x=>Number(x.cancel_pending)>0):[])).catch(()=>{});
    }catch(e){console.error("Warehouse load error:",e);}
    setLoading(false);
  },[loadWarehouses]);

  useEffect(()=>{loadAll();loadOverview();},[loadAll,loadOverview]);


  const handleVerifyGRN=async(dbId)=>{
    const res=await api.patch(`/warehouse/grn/${dbId}`,{status:"Verified"});
    if(res.success) loadAll();
    else alert(res.message||"Verify failed");
  };
  const handleApproveMR=async(dbId)=>{
    const res=await api.patch(`/warehouse/mr/${dbId}`,{status:"Approved"});
    if(res.success) loadAll();
    else alert(res.message||"Approve failed");
  };
  const handleRejectMR=async(dbId)=>{
    if(!await window.confirmAsync(t("warehouse.yeh_mr_reject_kar_dein"))) return;
    const res=await api.patch(`/warehouse/mr/${dbId}`,{status:"Rejected"});
    if(res.success) loadAll();
    else alert(res.message||"Reject failed");
  };
  const handleDeleteMaterial=async(m)=>{
    if(!await window.confirmAsync(t("warehouse.name_ko_delete_karein_movements_hue", { name: m.name }))) return;
    const res=await api.del(`/warehouse/materials/${m.id}`);
    if(res.success){setMatDetail(null);loadAll();if(res.message)alert(res.message);} // soft delete — server batata hai "Hataye hue" se wapas aayega
    else if(res.code==="EXPENSE_STOCK"&&res.data) setExpStock({material:m,info:res.data});
    else alert(res.message||"Delete failed");
  };

  const lowStock=stock.filter(m=>m.qty<m.minQty);
  const outOfStock=stock.filter(m=>m.qty===0);
  // (MAT-21) Value FIFO batch ki asli keemat se (server ka stock_value) — pehle qty×master rate (RATNA: ₹0).
  const totalValue=stock.reduce((s,m)=>s+(m.value||0),0);
  const totalItems=stock.length;
  const pendingMRs=mrs.filter(m=>m.status==="Pending").length;
  // Per-tab pending counts so the badge sits on the right mother tab
  const pendingInMRs = mrs.filter(m=>!m.project_id && ["Pending","Approved","Ordered"].includes(m.status)).length;
  const pendingOutMRs= mrs.filter(m=>!!m.project_id && ["Pending","Approved"].includes(m.status)).length;

  // Godown badalne par poora module dobara load hota hai — stock, GRN,
  // issue, MR sab us godown ke hain. Chunav localStorage me jata hai
  // taki refresh ke baad bhi wahi godown khule.
  const switchWarehouse=useCallback((id)=>{
    if(String(id)===String(whId)) return;
    setWarehouseId(id); setWhId(String(id)); setLoading(true); setMatDetail(null);
    loadAll(); loadOverview();
  },[whId,loadAll,loadOverview]);

  // Ghanti se aaye (GRN hatane ki request) — pehle sahi store, phir uska stock
  // aate hi material ka drawer; material na mile to bas Stock tab.
  useEffect(()=>{
    if(!deepLink||!whLoaded) return;
    const want=deepLink.wh?String(deepLink.wh):null;
    if(want&&want!==String(whId)&&warehouses.some(w=>String(w.id)===want)){ switchWarehouse(want); return; }
    if(loading) return;
    const nm=String(deepLink.mat||"").trim().toLowerCase();
    const m=nm?stock.find(x=>String(x.name||"").trim().toLowerCase()===nm):null;
    setTab("stock");
    if(m) setMatDetail({...m,_focusGrn:deepLink.grn||null});
    onDeepLinkDone&&onDeepLinkDone();
  },[deepLink,whLoaded,whId,warehouses,loading,stock,switchWarehouse,onDeepLinkDone]);

  const TABS=[
    ...(warehouses.length>1?[{id:"godown", l:t("warehouse.warehouses_tab"), I:IcIn, badge:null, bc:T.blu}]:[]),
    {id:"stock",  l:t("common.stock"),         I:IcBox,  badge:lowStock.length>0?lowStock.length:null, bc:T.red},
    {id:"ginti",  l:t("warehouse.gt_tab"),     I:IcChk,  badge:gintiPending>0?gintiPending:null, bc:T.amb},
    {id:"grn",    l:t("material.material_in"),   I:IcIn,   badge:pendingInMRs>0?pendingInMRs:null, bc:T.pur},
    {id:"issue",  l:t("warehouse.material_out"),  I:IcOut,  badge:pendingOutMRs>0?pendingOutMRs:null, bc:T.cyn},
    // Conversion (20 Oct 2026, Conversion v2) — TMT se Ring: apni labour / subcon /
    // bahar ka vendor, ek hi flow (purana ek-step Conversion + Job Work isi me mile).
    {id:"conversion", l:t("jobwork.tab2"), I:IcTrns, badge:null},
    {id:"mr",     l:t("common.requests"),      I:IcMR,   badge:pendingMRs>0?pendingMRs:null, bc:T.amb},
    {id:"transfer",l:t("common.transfers"),    I:IcTrns, badge:null},
  ];

  const TILE_DATA=[
    {l:t("team_schedule.total_items"),    v:totalItems,       sub:t("warehouse.length_categories", { length: [...new Set(stock.map(s=>s.category))].length }),      c:T.blu, I:IcBox},
    {l:t("common.total_value"),    v:`₹${fmt(totalValue)}`,  sub:t("warehouse.current_stock_value"),         c:T.grn, I:IcIn},
    {l:t("warehouse.low_stock"),      v:lowStock.length,  sub:t("warehouse.length_out_of_stock", { length: outOfStock.length }), c:lowStock.length>0?T.red:T.grn, I:IcAlert},
    {l:t("warehouse.pending_mrs"),    v:pendingMRs, sub:t("warehouse.need_to_be_issued"), c:pendingMRs>0?T.amb:T.grn, I:IcMR},
  ];

  if(loading) return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100%",flexDirection:"column",gap:14}}>
      <div style={{width:36,height:36,border:"3px solid #E2E8F0",borderTopColor:"#1565C0",borderRadius:"50%",animation:"spin 0.7s linear infinite"}}/>
      <div style={{fontSize:13,color:"#8896A6"}}>{t("warehouse.loading_warehouse")}</div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // Store ab project ki tarah assign hote hain (Settings → Roles & Access).
  // Ek bhi na mila ho to har tab me galti dikhane ke bajaye ek saaf baat.
  if(whLoaded&&warehouses.length===0) return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100%",padding:24,background:T.bg}}>
      <div style={{maxWidth:380,textAlign:"center",background:"#FFFFFF",border:"1px solid #E2E8F0",borderRadius:12,padding:"26px 22px"}}>
        <div style={{display:"flex",justifyContent:"center",marginBottom:10}}><IcBox size={28} color="#94A3B8"/></div>
        <div style={{fontSize:13.5,color:"#334155",lineHeight:1.55}}>{t("warehouse.no_store_assigned")}</div>
      </div>
    </div>
  );

  return(
    <div style={{background:T.bg,height:"100%",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',system-ui,sans-serif"}}>

      {/* Kaun sa godown khula hai — ek se zyada hone par hi dikhta hai,
          taki single-warehouse walon ki screen waisi hi rahe. */}
      {warehouses.length>1&&(
        <div style={{padding:"10px 18px 0",flexShrink:0,display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
          <span style={{fontSize:10.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px"}}>
            {t("warehouse.godown_label")}
          </span>
          <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
            {warehouses.filter(w=>w.is_active).map(w=>{
              const on=String(w.id)===String(whId);
              return(
                <button key={w.id} onClick={()=>switchWarehouse(w.id)}
                  title={[w.address,w.incharge_name?`Incharge: ${w.incharge_name}`:null].filter(Boolean).join(" · ")}
                  style={{padding:"6px 14px",borderRadius:20,border:`1.5px solid ${on?T.blu:T.b1}`,background:on?T.bluL:"white",color:on?T.blu:T.t3,fontSize:12,fontWeight:on?700:600,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6}}>
                  {w.name}
                  {w.incharge_name&&<span style={{fontSize:10,fontWeight:500,color:on?T.blu:T.t4}}>· {w.incharge_name}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div style={{padding:"12px 18px 8px",flexShrink:0}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
          {TILE_DATA.map((s,i)=><StatCard key={i} label={s.l} value={s.v} sub={s.sub} color={s.c} icon={s.I}/>)}
        </div>
      </div>

      {lowStock.length>0&&(
        <div style={{margin:"0 18px 6px",padding:"8px 13px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:7,display:"flex",alignItems:"center",gap:10,flexShrink:0,flexWrap:"wrap"}}>
          <IcAlert size={13} color={T.red}/>
          <span style={{fontSize:12,fontWeight:700,color:T.red}}>{t("warehouse.low_stock_2")}</span>
          <div style={{display:"flex",gap:6,flex:1,flexWrap:"wrap"}}>
            {lowStock.slice(0,10).map(m=>(
              <button key={m.id} onClick={()=>{setTab("stock");setMatDetail(m);}}
                style={{background:T.red,color:"white",fontSize:10.5,fontWeight:600,padding:"2px 9px",borderRadius:20,border:"none",cursor:"pointer",whiteSpace:"nowrap"}}>
                {m.name} ({fmtN(m.qty)} {m.unit})
              </button>
            ))}
            {lowStock.length>10&&<span style={{fontSize:10.5,color:T.red,fontWeight:600}}>+{lowStock.length-10} more</span>}
          </div>
        </div>
      )}

      {tab==="stock"&&grncPending.length>0&&(
        <div style={{margin:"0 18px 6px",padding:"8px 13px",background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:7,display:"flex",alignItems:"center",gap:10,flexShrink:0,flexWrap:"wrap"}}>
          <span style={{fontSize:12,fontWeight:700,color:T.amb}}>{t("warehouse.grnc_banner")}</span>
          <div style={{display:"flex",gap:6,flex:1,flexWrap:"wrap"}}>
            {grncPending.map(x=>{
              const m=stock.find(s=>String(s.name||"").trim().toLowerCase()===String(x.material_name||"").trim().toLowerCase());
              return(
                <button key={x.material_name} disabled={!m} onClick={()=>m&&setMatDetail(m)}
                  style={{background:T.amb,color:"white",fontSize:10.5,fontWeight:600,padding:"2px 9px",borderRadius:20,border:"none",cursor:m?"pointer":"default",whiteSpace:"nowrap"}}>
                  {x.material_name} ({x.cancel_pending})
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div style={{margin:"0 18px",flexShrink:0}}>
        <div style={{background:T.sb,borderRadius:10,padding:"0 10px",display:"flex",alignItems:"center",gap:4,boxShadow:"0 2px 10px rgba(0,0,0,0.2)"}}>
          {TABS.map(t=>(
            <button key={t.id} onClick={()=>setTab(t.id)}
              style={{display:"flex",alignItems:"center",gap:6,padding:"11px 13px",border:"none",background:"none",fontSize:12.5,fontWeight:tab===t.id?600:400,color:tab===t.id?"white":"rgba(255,255,255,0.45)",cursor:"pointer",borderBottom:tab===t.id?"2px solid #2563EB":"2px solid transparent",transition:"all .15s",whiteSpace:"nowrap"}}>
              <t.I size={13} color="currentColor"/>{t.l}
              {t.badge>0&&<span style={{background:t.bc||T.red,color:"white",fontSize:9,fontWeight:800,padding:"1px 6px",borderRadius:10,minWidth:16,textAlign:"center"}}>{t.badge}</span>}
            </button>
          ))}
        </div>
      </div>

      <div style={{flex:1,overflowY:"auto",padding:"12px 18px 16px"}}>
        {tab==="godown"&&<AllGodownsView activeId={whId}
          godownsView={<WarehousesTab data={whOverview} activeId={whId} onOpen={switchWarehouse}/>}
          onGoto={id=>{switchWarehouse(id);setTab("stock");}}/>}
        {tab==="stock"&&<StockTab stock={stock} grns={grns} issues={issues} onSelect={m=>setMatDetail(m)} onAddMaterial={whCreate?()=>setMatModalOpen({}):undefined} onAddStock={whCreate?m=>setAddStockTarget(m):undefined} onIssue={whEntry?m=>setIssueTarget(m):undefined} onQuickRequest={whEntry?m=>{setMrPrefill({name:m.name,unit:m.unit});setMrNewOpen(true);}:undefined}
          onDispose={canGintiCreate?()=>setDisposeOpen(true):null} onHidden={()=>setHiddenOpen(true)}/>}
        {/* Kharab / Kabad nikasi ki list (approve yahin) + "Repair me" — key=whId: store badla to dobara */}
        {tab==="stock"&&<DisposalsPanel key={whId} refreshKey={dispSeq} canApprove={canGintiApprove} meId={meUser?.id}
          isAdmin={["admin","super_admin"].includes((meUser?.role||"").toLowerCase())} onChanged={()=>loadAll()}/>}
        {tab==="ginti"&&<WarehouseGintiTab key={whId} stock={stock} canCreate={canGintiCreate} canApprove={canGintiApprove} onStockChanged={()=>loadAll()}/>}
        {/* key=whId: godown badla to khaata usi godown ka dobara aaye */}
        {tab==="grn"&&<MaterialInTab grns={grns} mrs={mrs} projects={projects} users={users} library={library}
          procMode={procMode} whId={whId} canReturnAct={!!whEntry} onReturnDone={()=>loadAll()}
          onNewGRN={whEntry?()=>setGrnNewOpen(true):undefined} onVerifyGRN={whEdit?handleVerifyGRN:undefined}
          onApprove={canApproveMR?approveMR:undefined} onReject={canApproveMR?rejectMR:undefined} onClose={whEdit?closeMR:undefined}
          onSubMR={{
            openNew:whEntry?()=>setMrNewOpen(true):undefined,
            openOrder:whEdit?(mr)=>setOrderMR(mr):undefined,
            openGrn:whEntry?(mr)=>setGrnMR(mr):undefined,
            sendToProcurement:!whEntry?undefined:async(mr)=>{
              if(!await window.confirmAsync(t("warehouse.id_ko_procurement_team_ke_paas", { id: mr.id }))) return;
              const r=await api.post(`/warehouse/mr/${mr.dbId}/send-to-procurement`);
              if(r.success){ alert(r.message||"Sent to procurement"); loadAll(); }
              else alert(r.message||"Failed");
            },
            passToProcurement:!whEntry?undefined:async(mr)=>{
              const reason = await window.promptAsync(t("warehouse.id_ye_mr_procurement_ko_wapas", { id: mr.id }), "Stock kam hai / fulfill nahi ho sakta");
              if(reason===null) return;
              const r=await api.post(`/warehouse/mr/${mr.dbId}/pass-to-procurement`, {reason});
              if(r.success){ alert(r.message||"Wapas procurement ke paas bhej diya"); loadAll(); }
              else alert(r.message||"Pass-to-procurement failed");
            },
          }}/>}
        {tab==="issue"&&<MaterialOutTab issues={issues} mrs={mrs} projects={projects}
          onNewIssue={whEntry?()=>setIssueNewOpen(true):undefined} onSelectIssue={iss=>setIssueDetail(iss)}
          onApprove={canApproveMR?approveMR:undefined} onReject={canApproveMR?rejectMR:undefined} onClose={whEdit?closeMR:undefined}
          onCheckStock={checkStockMR}
          onSubMR={{
            openIssue:whEntry?(mr)=>setIssueFromMR(mr):undefined,
            passToProcurement:!whEntry?undefined:async(mr)=>{
              const reason = await window.promptAsync(t("warehouse.id_ye_mr_procurement_ko_wapas", { id: mr.id }), "Stock kam hai / fulfill nahi ho sakta");
              if(reason===null) return;
              const r=await api.post(`/warehouse/mr/${mr.dbId}/pass-to-procurement`, {reason});
              if(r.success){ alert(r.message||"Wapas procurement ke paas bhej diya"); loadAll(); }
              else alert(r.message||"Pass-to-procurement failed");
            },
          }}/>}
        {tab==="mr"&&<RequestsTab mrs={mrs} projects={projects} users={users} library={library}
          procMode={procMode}
          onApprove={canApproveMR?approveMR:undefined} onReject={canApproveMR?rejectMR:undefined} onClose={whEdit?closeMR:undefined}
          onCheckStock={checkStockMR}
          onSubMR={{
            openNew:whEntry?()=>setMrNewOpen(true):undefined,
            openIssue:whEntry?(mr)=>setIssueFromMR(mr):undefined,
            openOrder:whEdit?(mr)=>setOrderMR(mr):undefined,
            openGrn:whEntry?(mr)=>setGrnMR(mr):undefined,
            sendToProcurement:!whEntry?undefined:async(mr)=>{
              if(!await window.confirmAsync(t("warehouse.id_ko_procurement_team_ke_paas", { id: mr.id }))) return;
              const r=await api.post(`/warehouse/mr/${mr.dbId}/send-to-procurement`);
              if(r.success){ alert(r.message||"Sent to procurement"); loadAll(); }
              else alert(r.message||"Failed");
            },
            passToProcurement:!whEntry?undefined:async(mr)=>{
              const reason = await window.promptAsync(t("warehouse.id_ye_mr_procurement_ko_wapas", { id: mr.id }), "Stock kam hai / fulfill nahi ho sakta");
              if(reason===null) return;
              const r=await api.post(`/warehouse/mr/${mr.dbId}/pass-to-procurement`, {reason});
              if(r.success){ alert(r.message||"Wapas procurement ke paas bhej diya"); loadAll(); }
              else alert(r.message||"Pass-to-procurement failed");
            },
          }}/>}
        {tab==="conversion"&&<ConversionTab key={whId} whId={whId} whName={activeWh?.name} stock={stock}
          canEntry={whEntry} isAdmin={isAdmin} onStockChanged={()=>loadAll()}/>}
        {tab==="transfer"&&<TransfersTab transfers={transfers} onNew={whRecv?()=>setTransferNewOpen(true):undefined} onSelect={t=>setTransferDetail(t)}/>}
      </div>

      {matDetail&&(
        <MaterialDetailDrawer material={matDetail}
          onClose={()=>setMatDetail(null)}
          onEdit={whEdit?(m)=>{setMatDetail(null);setMatModalOpen({material:m});}:undefined}
          onDelete={whDelete?handleDeleteMaterial:undefined}
          canTypeChange={whEdit&&can("Assets","create",meUser)}
          onIssue={whEntry?(m)=>{setMatDetail(null);setIssueTarget(m);}:undefined}
          onAddStock={whCreate?(m)=>{setMatDetail(null);setAddStockTarget(m);}:undefined}
          isAdmin={isAdmin} focusGrnId={matDetail._focusGrn||null} onChanged={()=>loadAll()}/>
      )}
      {expStock&&(
        <ExpenseStockDialog T={T} material={expStock.material} info={expStock.info} onClose={()=>setExpStock(null)}
          onDone={(m)=>{setExpStock(null);setMatDetail(null);loadAll();if(m)alert(m);}}/>
      )}
      {matModalOpen&&(
        <MaterialFormModal material={matModalOpen.material} library={library} onClose={()=>setMatModalOpen(null)} onSaved={()=>loadAll()}/>
      )}
      {disposeOpen&&(
        <DisposalModal stock={stock} onClose={()=>setDisposeOpen(false)}
          onSaved={(m)=>{setDispSeq(n=>n+1);if(m)alert(m);}}/>
      )}
      {hiddenOpen&&(
        <HiddenMaterialsModal key={whId} canRestore={whDelete} onClose={()=>setHiddenOpen(false)} onRestored={()=>loadAll()}/>
      )}
      {addStockTarget&&(
        <AddStockModal material={addStockTarget} onClose={()=>setAddStockTarget(null)} onSaved={()=>loadAll()}/>
      )}
      {issueTarget&&(
        <QuickIssueModal material={issueTarget} projects={projects} users={users}
          onClose={()=>setIssueTarget(null)} onSaved={()=>loadAll()}/>
      )}
      {grnNewOpen&&(
        <NewGRNModal stock={stock} projects={projects} users={users} library={library}
          warehouseId={whId} warehouseName={activeWh?.name||""}
          onClose={()=>setGrnNewOpen(false)}
          onSaved={()=>loadAll()}
          onPickMR={(mr)=>setGrnMR(mr)}/>
      )}
      {issueNewOpen&&(
        <NewIssueModal stock={stock} projects={projects} users={users}
          onClose={()=>setIssueNewOpen(false)} onSaved={()=>loadAll()}/>
      )}
      {mrNewOpen&&(
        <NewMRModal library={library} prefill={mrPrefill} warehouse={activeWh} stock={stock}
          onClose={()=>{setMrNewOpen(false);setMrPrefill(null);}} onSaved={()=>loadAll()}/>
      )}
      {transferNewOpen&&(
        <NewTransferModal stock={stock} projects={projects} defaultFromWarehouseId={whId}
          onClose={()=>setTransferNewOpen(false)} onSaved={()=>loadAll()}/>
      )}
      {transferDetail&&(
        <TransferDetailDrawer transfer={transferDetail}
          canDelete={whDelete} canReceive={whRecv}
          onClose={()=>setTransferDetail(null)}
          onDeleted={()=>loadAll()}
          onReceived={()=>loadAll()}/>
      )}
      {issueDetail&&(
        <IssueDetailDrawer issue={issueDetail}
          canCancel={isAdmin} canReceive={whRecv}
          onClose={()=>setIssueDetail(null)}
          onDeleted={()=>loadAll()}
          onReceived={()=>loadAll()}/>
      )}
      {issueFromMR&&(
        <NewIssueModal stock={stock} projects={projects} users={users}
          fromMR={issueFromMR.dbId}
          prefill={{project_id:issueFromMR.project_id,remarks:`Against ${issueFromMR.id}`,items:issueFromMR.items}}
          onClose={()=>setIssueFromMR(null)} onSaved={()=>loadAll()}/>
      )}
      {orderMR&&(
        <OrderModal mr={orderMR} onClose={()=>setOrderMR(null)} onSaved={()=>loadAll()}/>
      )}
      {grnMR&&(
        <ReceiveGRNModal mr={grnMR} onClose={()=>setGrnMR(null)} onSaved={()=>loadAll()}/>
      )}

      <style>{`
        @keyframes slideIn{from{transform:translateX(100%)}to{transform:translateX(0)}}
        @keyframes spin{to{transform:rotate(360deg)}}
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:4px;height:4px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:#CBD5E0;border-radius:10px}
        select,input{font-family:'Segoe UI',system-ui,sans-serif}
      `}</style>
    </div>
  );
}

export default WarehouseModule;

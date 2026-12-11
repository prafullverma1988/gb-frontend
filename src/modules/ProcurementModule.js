import { useState, useEffect, useRef, useMemo } from "react";
import PickSelect from "../components/PickSelect";
import api from "../config/api";
import SearchSelect from "../components/SearchSelect";
import LibrarySelect from "../components/LibrarySelect";
import MRDetailDrawer from "../components/MRDetailDrawer";
import CompanyTransfersTab from "../components/CompanyTransfersTab";
import GrnIssueBlock from "../components/GrnIssueBlock";
import WeighChip from "../components/grn/WeighChip";
import { GrnPhotoTiles } from "../components/grn/GrnPhotoBox";
import { indexOpenLines, kgIn, kgPerUnit, loadWeighmentsForPo } from "../components/grn/weigh";
import ReceivingContacts, { hasReceivingContact } from "../components/ReceivingContacts";
import { canApproveAction, approverRolesFor, useApprovalAuthority } from "../utils/approvalAuthority";
import { can, canAny, canEntry } from "../utils/perms";
import { t, Rich } from "../i18n";
import { companyName } from "../utils/companyName";
import { todayISO } from "../utils/today";
import { darjTime, darjRowSuffix, darjDetailLine } from "../utils/darjTime";
import { BackClose } from "../utils/backNav";
import EstOverTag from "../components/EstOverTag";
import MrOpenTag, { confirmMrOpenApprove } from "../components/MrOpenTag";
import PlantOrderRows, { isPlantOrder } from "../components/PlantOrderRows";
import { itemName, vendorLines, photoList, waUrl, vendorPhone } from "../utils/vendorShare";

// Vendor ko jaane wale message ka contacts wala hissa — WhatsApp / Email /
// PO share, sab ek hi shakl me bhejein. Backend ka contactsWaBlock isi ka
// jodidaar hai (manual order ka whatsapp_text wahan banta hai).
const contactsText=(list)=>{
  const l=Array.isArray(list)?list:[];
  if(!l.length) return "";
  return "\nReceiving contact at site:\n"+l.map(c=>
    `• ${c.name}${(c.designation||c.role)?` (${c.designation||c.role})`:""} — ${c.phone}`
  ).join("\n")+"\n";
};

// ── ICONS ─────────────────────────────────────────────────────────────
const Ic=({d,size=18,color="currentColor",sw=1.8,fill="none"})=>(
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>
);
const IcPO    =(p)=><Ic {...p} d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8"/>;
const IcRFQ   =(p)=><Ic {...p} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>;
const IcMR    =(p)=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>;
const IcAdd   =(p)=><Ic {...p} d="M12 5v14M5 12h14"/>;
const IcX     =(p)=><Ic {...p} d="M18 6L6 18M6 6l12 12"/>;
const IcChk   =(p)=><Ic {...p} d="M20 6L9 17l-5-5"/>;
const IcDown  =(p)=><Ic {...p} d="M6 9l6 6 6-6"/>;
const IcSrch  =(p)=><Ic {...p} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/>;
const IcTruck =(p)=><Ic {...p} d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8zM5.5 21a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM18.5 21a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"/>;
const IcShare =(p)=><Ic {...p} d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13"/>;
const IcLock  =(p)=><Ic {...p} d="M19 11H5a2 2 0 00-2 2v7a2 2 0 002 2h14a2 2 0 002-2v-7a2 2 0 00-2-2zM7 11V7a5 5 0 0110 0v4"/>;
const IcWA    =(p)=><Ic {...p} d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/>;
const IcMail  =(p)=><Ic {...p} d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM22 6l-10 7L2 6"/>;
const IcEdit  =(p)=><Ic {...p} d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>;
const IcApprv =(p)=><Ic {...p} d="M22 11.08V12a10 10 0 11-5.93-9.14M22 4L12 14.01l-3-3"/>;
const IcGRN   =(p)=><Ic {...p} d="M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16"/>;
const IcPen   =(p)=><Ic {...p} d="M17 3a2.828 2.828 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>;
const IcCopy  =(p)=><Ic {...p} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>;
const IcGrid  =(p)=><Ic {...p} d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>;
const IcList  =(p)=><Ic {...p} d="M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01"/>;
const IcBan   =(p)=><Ic {...p} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"/>;
const IcHalf  =(p)=><Ic {...p} d="M12 2a10 10 0 010 20V2z" fill="currentColor" sw={0}/>;
const IcFlow  =(p)=><Ic {...p} d="M5 12h14M12 5l7 7-7 7"/>;
const IcAlert =(p)=><Ic {...p} d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/>;
const IcSMS   =(p)=><Ic {...p} d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>;

// ── THEME ─────────────────────────────────────────────────────────────
const T={
  bg:"#F4F6F9",surface:"#FFFFFF",surfaceB:"#F8F9FB",
  t1:"#111827",t2:"#374151",t3:"#6B7280",t4:"#9CA3AF",
  b1:"#E5E7EB",b2:"#D1D5DB",
  blu:"#2563EB",bluL:"#EFF6FF",bluM:"#BFDBFE",
  grn:"#059669",grnL:"#ECFDF5",grnM:"#A7F3D0",
  amb:"#D97706",ambL:"#FFFBEB",ambM:"#FDE68A",
  red:"#DC2626",redL:"#FEF2F2",redM:"#FECACA",
  slt:"#64748B",sltL:"#F1F5F9",
  pur:"#7C3AED",purL:"#F5F3FF",purM:"#DDD6FE",
};
const fmtN=(n)=>Math.abs(n).toLocaleString("en-IN");
const fmt=(n)=>n>=10000000?`${(n/10000000).toFixed(1)}Cr`:n>=100000?`${(n/100000).toFixed(1)}L`:`${(n/1000).toFixed(0)}K`;

// ── DATA ─────────────────────────────────────────────────────────────
const PROJECTS=[];
const VENDORS=[];
const UNITS=["Bags","MT","Nos","Loads","Sqft","Mtrs","Kg","Sheets","Ltrs","Cu.m","Ton","RFT"];

// Unit = Library → Units (uom_master) — har company ki apni list (jaise
// Ratna me "GD — Gaadi", "RMT", "Cum"). Pehle PO/RFQ me upar wali likhi
// hui UNITS list thi, library ki unit dikhti hi nahi thi (9 Oct 2026).
// Symbol save hota hai, "Kg — Kilogram" dikhta hai; poore naam se bhi
// khoj. UOM khaali / na aaye to purani UNITS.
function useLibUnits(){
  const [uoms,setUoms]=useState([]);
  useEffect(()=>{
    let alive=true;
    api.get("/library/uom").then(r=>{ if(alive&&r?.success&&Array.isArray(r.data)) setUoms(r.data); }).catch(()=>{});
    return ()=>{ alive=false; };
  },[]);
  return useMemo(()=>{
    const lib=uoms.map(u=>{
      const sym=String(u.symbol||u.name||"").trim(), nm=String(u.name||"").trim();
      return sym?{value:sym,label:nm&&nm.toLowerCase()!==sym.toLowerCase()?`${sym} — ${nm}`:sym,search:nm}:null;
    }).filter(Boolean);
    return lib.length?lib:UNITS.map(u=>({value:u,label:u}));
  },[uoms]);
}
// Purani PO/RFQ ki unit library me na ho to bhi option bane — warna khaali dikhe.
// ISI spelling me na ho to sabse upar (10 Oct 2026, D.1): Kg = kg ek hi unit,
// list me ek baar — jo line par likhi hai wahi.
const unitKeyD=(u)=>{ let k=String(u||"").trim().toLowerCase().replace(/\./g,""); if(k.length>3&&k.endsWith("s")&&!k.endsWith("ss")) k=k.slice(0,-1); return k; };
const withUnit=(opts,v)=>{ const s=v==null?"":String(v); return !s.trim()||opts.some(o=>o.value===s)?opts:[{value:s,label:s},...opts.filter(o=>unitKeyD(o.value)!==unitKeyD(s))]; };

const MR_DATA=[];

const PO_DATA=[];

const RFQ_DATA=[];

// ── STATUS META ───────────────────────────────────────────────────────
const PO_STATUS={
  Open:    {c:T.blu, bg:T.bluL, brd:T.bluM},
  Closed:  {c:T.grn, bg:T.grnL, brd:T.grnM},
  Cancelled:{c:T.red,bg:T.redL, brd:T.redM},
};
const APPR_STATUS={
  Approved:           {c:T.grn,bg:T.grnL,brd:T.grnM},
  Draft:              {c:T.amb,bg:T.ambL,brd:T.ambM},
  Revision:           {c:"#1D4ED8",bg:"#DBEAFE",brd:"#93C5FD"},
  Rejected:           {c:T.red,bg:T.redL,brd:T.redM},
  Ordered:            {c:"#7C3AED",bg:"#F5F3FF",brd:"#DDD6FE"},
  PartiallyReceived:  {c:"#0891B2",bg:"#ECFEFF",brd:"#A5F3FC"},
  Received:           {c:T.grn,bg:T.grnL,brd:T.grnM},
};
const PO_PILL_LABEL={ PartiallyReceived:"Partial Rcvd" };
// Combine approval + order status into single display label
const displayPOStatus = (po) => {
  if (po.approval !== "Approved") return po.approval;
  if (po.orderStatus === "Ordered") return t("common.ordered");
  if (po.orderStatus === "PartiallyReceived") return t("procurement.partiallyreceived");
  if (po.orderStatus === "Received") return t("common.received");
  return t("common.approved");
};
const RFQ_STATUS={
  Published:{c:T.blu,bg:T.bluL,brd:T.bluM},
  Draft:    {c:T.slt,bg:T.sltL,brd:T.b2},
};

const MR_TAB_META={
  Pending: {get label() { return t("procurement.pending"); },   c:T.amb, bg:T.ambL, brd:T.ambM},
  Approved:{get label() { return t("common.approved"); },  c:T.blu, bg:T.bluL, brd:T.bluM},
  Ordered: {get label() { return t("common.ordered"); },   c:T.pur, bg:T.purL, brd:T.purM},
  Received:{get label() { return t("common.received"); },  c:T.grn, bg:T.grnL, brd:T.grnM},
  Rejected:{get label() { return t("common.rejected"); },  c:T.red, bg:T.redL, brd:T.redM},
  Closed:  {get label() { return t("common.closed"); },    c:T.t3,  bg:"#F1F5F9", brd:"#CBD5E0"},
};

// ── SHARED COMPONENTS ─────────────────────────────────────────────────
const Pill=({label,c,bg,brd})=>(
  <span style={{display:"inline-block",background:bg,color:c,fontSize:10,fontWeight:600,padding:"2px 8px",borderRadius:20,border:`1px solid ${brd||c+"33"}`,whiteSpace:"nowrap"}}>{label}</span>
);

// ── MODAL SHELL ───────────────────────────────────────────────────────
function Modal({onClose,width=480,children}){
  return(<>
    <BackClose onClose={onClose}/>{/* browser Back = band (form bhara ho to poochhe) */}
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.38)",zIndex:300,backdropFilter:"blur(2px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:12,boxShadow:"0 24px 64px rgba(0,0,0,0.22)",zIndex:301,width,fontFamily:"'Segoe UI',sans-serif",overflow:"hidden",maxHeight:"90vh",display:"flex",flexDirection:"column"}}>
      {children}
    </div>
  </>);
}
const MHead=({title,sub,onClose})=>(
  <div style={{background:"#0D1B2A",padding:"14px 18px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
    <div><div style={{fontSize:14,fontWeight:700,color:"white"}}>{title}</div>{sub&&<div style={{fontSize:10.5,color:"rgba(255,255,255,0.5)",marginTop:2}}>{sub}</div>}</div>
    <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><IcX size={15}/></button>
  </div>
);
const MBody=({children})=>(<div style={{flex:1,overflowY:"auto",padding:"16px 18px"}}>{children}</div>);
const MFoot=({children})=>(<div style={{padding:"12px 18px",borderTop:`1px solid ${T.b1}`,background:T.surfaceB,display:"flex",gap:8,flexShrink:0}}>{children}</div>);
const Btn=({onClick,disabled,color=T.blu,outline,children,icon,full,small})=>{
  const base={display:"flex",alignItems:"center",justifyContent:"center",gap:5,padding:small?"5px 12px":"9px 16px",borderRadius:7,fontSize:small?11:12.5,fontWeight:600,cursor:disabled?"not-allowed":"pointer",opacity:disabled?0.5:1,border:"none",transition:"all 0.15s",width:full?"100%":undefined};
  if(outline)return<button onClick={onClick} disabled={disabled} style={{...base,background:color+"14",color,border:`1px solid ${color}44`}}>{icon&&<span style={{display:"flex"}}>{icon}</span>}{children}</button>;
  return<button onClick={onClick} disabled={disabled} style={{...base,background:disabled?T.b1:color,color:"white"}}>{icon&&<span style={{display:"flex"}}>{icon}</span>}{children}</button>;
};
const Fld=({label,children,required})=>(
  <div><label style={{fontSize:10.5,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{label}{required&&<span style={{color:T.red}}> *</span>}</label>{children}</div>
);
const Inp=({value,onChange,placeholder,type="text",min,max})=>(
  <input type={type} value={value} onChange={onChange} placeholder={placeholder} min={min} max={max}
    style={{width:"100%",padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
    onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
);
const Sel=({value,onChange,children})=>(
  <PickSelect value={value} onChange={onChange} style={{width:"100%",padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",cursor:"pointer"}}>{children}</PickSelect>
);

// Assets ki kharid wali MR par "Zaroorat" (7 Oct 2026) — Assets ki maang wale
// hi shabd. Normal par kuch nahi; sirf jo alag hai (Ho jaye to theek / Jaldi /
// Bahut jaldi) wahi dikhe, taaki jaldi wali MR list me alag chamke. Aam MR par
// priority hoti hi nahi (NULL).
const MR_PRIO={low:[T.slt,T.sltL],high:[T.amb,T.ambL],urgent:[T.red,T.redL]};
const MrPrio=({p})=>{
  const x=MR_PRIO[p];
  if(!x) return null;
  return <span style={{fontSize:9.5,fontWeight:700,color:x[0],background:x[1],padding:"1px 7px",borderRadius:9,whiteSpace:"nowrap"}}>{t("assets.prio_"+p)}</span>;
};

// Darj time (26 Oct 2026) — entry kab save hui (created_at, IST). Is module ka apna chhota helper.
const DarjTag=({at,biz})=>{const s=darjRowSuffix(at,biz);return s?<span style={{color:T.t4,fontWeight:400}}>{s}</span>:null;};

// Vertical date rail — "16 Apr" stacked, used in MR cards (at = created_at → neeche save time)
const DateRail=({date,at})=>{
  // date may be "16 Apr 2026" / "16/04/2026" / ISO; extract day + month
  let day="", mon="";
  if(date){
    const parsed = new Date(date);
    if(!isNaN(parsed)){
      day = String(parsed.getDate()).padStart(2,"0");
      mon = parsed.toLocaleString("en-IN",{month:"short"});
    } else {
      // fallback: split on space (e.g. "16 Apr 2026")
      const parts = String(date).split(" ");
      day = parts[0]||"";
      mon = parts[1]||"";
    }
  }
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",lineHeight:1.1}}>
      <span style={{fontSize:14,fontWeight:800,color:T.t1,letterSpacing:"-.3px"}}>{day||"--"}</span>
      <span style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".5px",marginTop:1}}>{mon||""}</span>
      {darjTime(at)&&<span style={{fontSize:9,fontWeight:400,color:T.t4,marginTop:2,whiteSpace:"nowrap"}}>{darjTime(at)}</span>}
    </div>
  );
};

// ── APPROVE MR MODAL (with qty edit) ─────────────────────────────────
function ApproveMRModal({mr,onSave,onClose}){
  const [qty,setQty]=useState(String(mr.qty));
  const [note,setNote]=useState("");
  return(
    <Modal onClose={onClose} width={400}>
      <MHead title={t("procurement.approve_material_request")} sub={`${mr.id} · ${mr.item}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,padding:"12px 14px",marginBottom:14}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
            <span style={{fontSize:11,color:T.t3}}>{t("common.requested_by")}</span>
            <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{mr.requestedBy}</span>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
            <span style={{fontSize:11,color:T.t3}}>{t("common.project")}</span>
            <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{mr.project}</span>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
            <span style={{fontSize:11,color:T.t3}}>{t("procurement.requested_qty")}</span>
            <span style={{fontSize:13,fontWeight:700,color:T.t1}}>{mr.qty} {mr.unit}</span>
          </div>
          {mr.inStock>0&&(
            <div style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderTop:`1px solid ${T.b1}`,marginTop:4}}>
              <span style={{fontSize:11,color:T.t3}}>{t("procurement.in_stock")}</span>
              <span style={{fontSize:12,fontWeight:600,color:T.grn}}>{mr.inStock} {mr.unit}</span>
            </div>
          )}
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          <Fld label={t("procurement.approved_quantity")} required>
            <Inp type="number" value={qty} onChange={e=>setQty(e.target.value)} min="0" max={String(mr.qty)} placeholder={String(mr.qty)}/>
            {qty&&Number(qty)<mr.qty&&(
              <div style={{marginTop:4,fontSize:10.5,color:T.amb,padding:"3px 8px",background:T.ambL,borderRadius:5,border:`1px solid ${T.ambM}`}}>{t("procurement.quantity_reduced_from_qty_to_qty2", { qty: mr.qty, qty2: qty, unit: mr.unit })}</div>
            )}
          </Fld>
          <Fld label={t("procurement.note_optional")}>
            <Inp value={note} onChange={e=>setNote(e.target.value)} placeholder={t("procurement.any_remarks_for_site_team")}/>
          </Fld>
        </div>
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={()=>onSave(mr.id,Number(qty)||mr.qty,note)} disabled={!qty||Number(qty)<=0} color={T.grn} full icon={<IcChk size={14} color="white"/>}>{t("procurement.approve_mr")}</Btn>
      </MFoot>
    </Modal>
  );
}

// ── REJECT MR MODAL ───────────────────────────────────────────────────
function RejectMRModal({mr,onSave,onClose}){
  const [reason,setReason]=useState("");
  return(
    <Modal onClose={onClose} width={380}>
      <MHead title={t("procurement.reject_material_request")} sub={`${mr.id} · ${mr.item}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.redL,border:`1px solid ${T.redM}`,borderRadius:7,padding:"9px 12px",marginBottom:14,fontSize:11.5,color:T.red}}>
         {t("procurement.this_mr_will_be_rejected_site")}
        </div>
        <Fld label={t("procurement.reason_for_rejection")} required>
          <textarea value={reason} onChange={e=>setReason(e.target.value)} rows={3} placeholder={t("procurement.e_g_item_not_in_boq")}
            style={{width:"100%",padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical"}}/>
        </Fld>
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={()=>onSave(mr.id,reason)} disabled={!reason.trim()} color={T.red} full icon={<IcBan size={14} color="white"/>}>{t("procurement.reject_mr")}</Btn>
      </MFoot>
    </Modal>
  );
}

// ── BULK ORDER MODAL (Checkbox selection → order medium) ──────────────
function BulkOrderModal({items,onSave,onClose,dbVendors=[],onWarehouseIssued}){
  const [medium,setMedium]=useState(""); // 'po' | 'rfq' | 'manual'
  const [vendor,setVendor]=useState("");
  const [delivery,setDelivery]=useState("");
  const [waMsg,setWaMsg]=useState("");
  // Site par maal kise dena hai — manual order me PO banta hi nahi, isliye
  // ye list yahin pakki hoti hai. PO waale raaste me Create PO modal poochta
  // hai, RFQ me abhi order hota hi nahi.
  const [contacts,setContacts]=useState([]);
  // Bulk order kai projects ki MR le sakta hai — team un sabki milti hai.
  const contactProjectIds=items.map(m=>m.project_id).filter(Boolean);
  // Asset ki kharid ki MR me project nahi, store hota hai — uske incharge wahan se.
  // store_warehouse_id = asset ka store YA store ke apne restock MR ka store;
  // sirf contacts ke liye (server ko asset_warehouse_id hi jaata hai).
  const contactWarehouseIds=items.map(m=>m.store_warehouse_id||m.asset_warehouse_id).filter(Boolean);
  // RFQ medium — multiple vendors invited to quote + optional bid end date
  const [rfqVendors,setRfqVendors]=useState([]);
  const [rfqVendorPick,setRfqVendorPick]=useState("");
  const addRfqVendor=(v)=>{
    const name=(v||"").trim();
    if(!name)return;
    setRfqVendors(p=>p.includes(name)?p:[...p,name]);
    setRfqVendorPick("");
  };

  // Company fulfillment mode — when set to 'warehouse_driven' the
  // procurement side should NOT suggest warehouse routing here: every
  // approved MR auto-routes to warehouse on approval, and warehouse
  // staff (not procurement) decides Issue-from-Stock vs Pass-to-Procurement.
  const [companyMode, setCompanyMode] = useState("procurement_driven");
  useEffect(() => {
    api.get("/settings/company").then(r => {
      if (r?.success && r.data?.mr_fulfillment_mode) setCompanyMode(r.data.mr_fulfillment_mode);
    }).catch(()=>{});
  }, []);
  const showWarehouseStep = companyMode !== "warehouse_driven";

  // Warehouse availability per item — checked on mount
  const [whCheck,setWhCheck]=useState({});  // {itemId: {available, sufficient, found, material_id, unit, rate}}
  const [whTake,setWhTake]=useState({});    // {itemId: qty user wants from warehouse}
  const [issuingFromWH,setIssuingFromWH]=useState(false);
  // Sync ref guard — useState lags one render so a fast double-click on
  // "Issue from Warehouse" was firing the POST twice and creating two
  // wh_material_requests for the same procurement row. Ref flips before
  // React sees it, so the second click bails immediately.
  const issuingRef = useRef(false);

  useEffect(()=>{
    // In warehouse-driven mode, MRs auto-route to warehouse on approval
    // — procurement doesn't decide. Skip the entire stock-check probe so
    // the "Warehouse stock available" recommended block stays hidden.
    if (!showWarehouseStep) return;
    items.forEach(it=>{
      // Skip the stock check for warehouse-restock MRs too — even if
      // wh_materials shows some stock, the warehouse asked for MORE.
      if (it.isWarehouseRestock) return;
      const reqQty = Number(it.approvedQty||it.qty)||0;
      api.get(`/warehouse/check-stock?name=${encodeURIComponent(it.item||"")}&qty=${reqQty}`).then(r=>{
        if(r.success){
          setWhCheck(p=>({...p,[it.id]:r.data}));
          const def = Math.min(reqQty, Number(r.data?.available||0));
          if(def>0) setWhTake(p=>({...p,[it.id]:def}));
        }
      }).catch(()=>{});
    });
  },[showWarehouseStep]); // refetch if mode flips mid-session

  // In warehouse-driven mode procurement doesn't decide stock routing —
  // the whole "Warehouse stock available" section is suppressed. We still
  // compute itemsWithWH for the procurement-driven flow, but force-empty
  // it here so the recommendation card + Issue-from-Warehouse button
  // disappear regardless of any earlier whCheck populates that may have
  // happened due to the mount-time race with the mode fetch.
  const itemsWithWH = showWarehouseStep
    ? items.filter(it=>{
        if (it.isWarehouseRestock) return false; // warehouse can't fulfill itself
        const c = whCheck[it.id];
        return c?.found && Number(c.available)>0;
      })
    : [];
  const totalWHTake = showWarehouseStep
    ? items.reduce((s,it)=>s+Number(whTake[it.id]||0),0)
    : 0;
  const anyWHTake = totalWHTake>0;

  const handleIssueFromWarehouse = async () => {
    if (!anyWHTake) return;
    if (issuingRef.current) return; // hard double-click guard
    issuingRef.current = true;
    setIssuingFromWH(true);
    let createdMRs = [];
    let dedupedMRs = []; // backend returned existing MR for items already requested
    let errors = [];
    for (const it of items) {
      const qty = Number(whTake[it.id]||0);
      if (qty <= 0) continue;
      try {
        const res = await api.post("/warehouse/issue-from-procurement", {
          procurement_mr_id: it.id,
          qty,
        });
        if (res.success) {
          if (res.duplicate) dedupedMRs.push(res.data?.wh_mr_no);
          else createdMRs.push(res.data?.wh_mr_no);
        } else errors.push(`${it.item}: ${res.message||"failed"}`);
      } catch(e) { errors.push(`${it.item}: ${e.message}`); }
    }
    setIssuingFromWH(false);
    issuingRef.current = false;
    if (errors.length) {
      alert("Kuch errors:\n"+errors.join("\n"));
    }
    if (createdMRs.length || dedupedMRs.length) {
      onWarehouseIssued && onWarehouseIssued([...createdMRs, ...dedupedMRs]);
      onClose();
    }
  };

  // Build WA message when manual selected. Har line ke neeche maang ki photo
  // ke link aur asset ka spec — vendor ko dikhe kaunsa type chahiye (Prafull,
  // 2 Oct 2026: "manual order me whatsapp ke sath chala jaye").
  const buildWA=()=>{
    const lines=items.map(i=>{
      const taken = Number(whTake[i.id]||0);
      const remaining = Math.max(0, Number(i.approvedQty||i.qty) - taken);
      if(!(remaining>0)) return null;
      const name=itemName(i)||i.item;
      return [`• ${name} — ${remaining} ${i.unit} (${i.project})`, ...vendorLines(name,i,"   ")].join("\n");
    }).filter(Boolean).join("\n");
    return `Order\n${lines}\nDelivery by: ${delivery||"TBD"}\n${contactsText(contacts)}\nPlease confirm. — Admin`;
  };

  // Items still needing a vendor order — i.e. requested qty exceeds what
  // the user is taking from warehouse. When zero, the vendor section is
  // hidden entirely (single-step flow: just Issue from Warehouse).
  const remainingForVendor = items.filter(m => {
    const taken = Number(whTake[m.id]||0);
    const req   = Number(m.approvedQty||m.qty)||0;
    return req - taken > 0;
  });
  const allCoveredByWarehouse = remainingForVendor.length === 0 && itemsWithWH.length > 0;

  return(
    <Modal onClose={onClose} width={560}>
      <MHead title={`Order ${items.length} item${items.length>1?"s":""}`}
        sub={itemsWithWH.length > 0
          ? (allCoveredByWarehouse ? t("procurement.sab_warehouse_se_issue_ho_jayenge") : t("procurement.step_1_warehouse_step_2_vendor"))
          : t("procurement.select_order_medium")}
        onClose={onClose}/>
      <MBody>
        {/* ── STEP 1 — Warehouse issue (highlighted primary action) ── */}
        {itemsWithWH.length>0&&(
          <div style={{background:`linear-gradient(135deg, ${T.grnL}, ${T.cynL})`,border:`2px solid ${T.grn}`,borderRadius:10,padding:"12px 14px",marginBottom:14,boxShadow:`0 4px 14px ${T.grn}22`}}>
            <div style={{display:"flex",alignItems:"flex-start",gap:9,marginBottom:9}}>
              <span style={{fontSize:22,lineHeight:1}}>🏬</span>
              <div style={{flex:1}}>
                <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}>
                  <span style={{fontSize:9.5,fontWeight:800,color:"white",background:T.grn,padding:"2px 8px",borderRadius:4,letterSpacing:".5px",textTransform:"uppercase"}}>{t("procurement.recommended")}</span>
                  <span style={{fontSize:13,fontWeight:800,color:T.grn}}>{t("procurement.warehouse_stock_available")}</span>
                </div>
                <div style={{fontSize:11.5,color:T.t2,marginTop:3,lineHeight:1.4}}>{t("procurement.itemswithwh_itemitemswithwh2_warehouse_se_issue_ho", { itemsWithWH: itemsWithWH.length, itemsWithWH2: itemsWithWH.length>1?"s":"" })}</div>
              </div>
            </div>
            <div style={{background:"white",borderRadius:7,padding:"6px 10px",border:`1px solid ${T.cynM}`}}>
              {items.map((it,i)=>{
                const c=whCheck[it.id];
                const reqQty=Number(it.approvedQty||it.qty)||0;
                const avail=Number(c?.available||0);
                const taken=Number(whTake[it.id]||0);
                const fromVendor=Math.max(0, reqQty-taken);
                if (!c?.found || avail<=0) return null;
                return (
                  <div key={i} style={{display:"grid",gridTemplateColumns:"1fr 110px 90px 90px",gap:6,alignItems:"center",padding:"5px 0",borderBottom:i<itemsWithWH.length-1?`1px solid ${T.b1}`:"none"}}>
                    <div style={{fontSize:11.5,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{it.item}</div>
                    <div style={{fontSize:10.5,color:T.t3}}><Rich k="procurement.avail_avail_unit" params={{ avail, unit: it.unit }} /></div>
                    <input type="number" value={whTake[it.id]||0} max={Math.min(reqQty,avail)} min={0}
                      onChange={e=>setWhTake(p=>({...p,[it.id]:e.target.value}))}
                      title={t("procurement.warehouse_se_kitna_lena_hai")}
                      style={{height:26,padding:"0 7px",borderRadius:5,border:`1px solid ${T.cynM}`,fontSize:11,outline:"none",fontFamily:"inherit",textAlign:"right",background:"white"}}/>
                    <div style={{fontSize:10,color:T.t4,textAlign:"right"}}>{fromVendor>0?`+ vendor: ${fromVendor} ${it.unit}`:<span style={{color:T.grn,fontWeight:700}}>{t("procurement.full")}</span>}</div>
                  </div>
                );
              })}
            </div>
            <button onClick={handleIssueFromWarehouse} disabled={!anyWHTake||issuingFromWH}
              style={{marginTop:11,width:"100%",padding:"11px",borderRadius:8,
                background:anyWHTake?`linear-gradient(135deg, ${T.grn}, #047857)`:T.b1,
                color:anyWHTake?"white":T.t4,border:"none",
                fontSize:13.5,fontWeight:800,cursor:anyWHTake?"pointer":"not-allowed",
                display:"flex",alignItems:"center",justifyContent:"center",gap:8,
                boxShadow:anyWHTake?`0 4px 12px ${T.grn}55`:"none",
                letterSpacing:".3px"}}>
              {issuingFromWH?t("procurement.creating_warehouse_mrs"):
                <><span style={{fontSize:16}}>📦</span>{t("procurement.issue_from_warehousetotalwhtakeallcoveredbywarehouse", { totalWHTake: totalWHTake>0?` · ${totalWHTake.toFixed(2)} units`:"", allCoveredByWarehouse: allCoveredByWarehouse?t("procurement.done"):"" })}</>}
            </button>
            <div style={{fontSize:10.5,color:T.t3,marginTop:7,textAlign:"center",lineHeight:1.4}}><Rich k="procurement.click_warehouse_requests_me_mr_generate" params={{ allCoveredByWarehouse: !allCoveredByWarehouse?` · ${remainingForVendor.length} bachay item ke liye neeche vendor order karo`:"" }} /></div>
          </div>
        )}

        {/* If everything is being issued from warehouse, vendor section
            is hidden — single-step flow. Otherwise show remaining items
            + vendor order picker as Step 2. */}
        {!allCoveredByWarehouse && (<>
        {/* Items summary */}
        <div style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,marginBottom:16,overflow:"hidden"}}>
          <div style={{padding:"8px 12px",background:T.b1,display:"flex",alignItems:"center",gap:7}}>
            {itemsWithWH.length>0 && (
              <span style={{fontSize:9,fontWeight:800,color:"white",background:T.blu,padding:"2px 7px",borderRadius:4,letterSpacing:".4px",textTransform:"uppercase"}}>{t("procurement.step_2")}</span>
            )}
            <span style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px"}}>{anyWHTake?t("procurement.remaining_for_vendor"):t("procurement.selected_items")}</span>
          </div>
          {items.map((m,i)=>{
            const taken=Number(whTake[m.id]||0);
            const reqQty=Number(m.approvedQty||m.qty)||0;
            const remaining=Math.max(0,reqQty-taken);
            if (anyWHTake && remaining<=0) return null;
            return (
            <div key={i} style={{padding:"8px 12px",borderBottom:`1px solid ${T.b1}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:12.5,fontWeight:600,color:T.t1,display:"flex",alignItems:"center",gap:7}}>
                  {m.item}
                  {m.isWarehouseRestock && (
                    <span title={t("procurement.warehouse_team_ne_yeh_stock_restock")}
                      style={{fontSize:9,fontWeight:800,color:T.amb,background:T.ambL,border:`1px solid ${T.ambM}`,padding:"1px 7px",borderRadius:10,textTransform:"uppercase",letterSpacing:".3px"}}>
                     {t("procurement.warehouse_restock")}
                    </span>
                  )}
                </div>
                <div style={{fontSize:11,color:T.t3}}>{m.project} · {m.id}{taken>0?<span style={{color:T.cyn,marginLeft:6}}>{t("procurement.taken_unit_from_warehouse", { taken, unit: m.unit })}</span>:""}</div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:13,fontWeight:700,color:T.t1}}>{remaining} <span style={{fontSize:10,color:T.t4}}>{m.unit}</span></div>
              </div>
            </div>
            );
          })}
        </div>

        {/* Medium selector */}
        <div style={{marginBottom:14}}>
          <label style={{fontSize:10.5,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:8}}>{t("procurement.order_via")}</label>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
            {[
              {key:"po",   label:t("procurement.create_po"),      sub:t("procurement.formal_order"),    icon:IcPO,    c:T.blu},
              {key:"rfq",  label:t("procurement.create_rfq"),     sub:t("procurement.compare_quotes"),  icon:IcRFQ,   c:T.pur},
              {key:"manual",label:t("procurement.manual_order"),  sub:t("procurement.call_whatsapp"), icon:IcWA,    c:T.grn},
            ].map(opt=>(
              <button key={opt.key} onClick={()=>setMedium(opt.key)}
                style={{padding:"12px 10px",borderRadius:8,border:`2px solid ${medium===opt.key?opt.c:T.b1}`,background:medium===opt.key?opt.c+"12":T.surface,cursor:"pointer",textAlign:"center",transition:"all 0.15s"}}>
                <opt.icon size={20} color={medium===opt.key?opt.c:T.t3}/>
                <div style={{fontSize:12,fontWeight:600,color:medium===opt.key?opt.c:T.t2,marginTop:5}}>{opt.label}</div>
                <div style={{fontSize:10,color:T.t4,marginTop:2}}>{opt.sub}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Info banners — minimal, no inline fields. Vendor + delivery
            fill hone ka step next modal me hota hai. */}
        {medium==="po"&&(
          <div style={{background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,padding:"9px 12px",fontSize:11.5,color:T.blu}}>
           {t("procurement.next_step_vendor_delivery_date_aur")}
          </div>
        )}
        {medium==="rfq"&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <div style={{background:T.purL,border:`1px solid ${T.purM}`,borderRadius:7,padding:"9px 12px",fontSize:11.5,color:T.pur}}>
             {t("procurement.rfq_draft_banega_vendors_select_karo")}
            </div>
            <Fld label={t("procurement.invite_vendors_2_recommended")} required>
              <SearchSelect value={rfqVendorPick}
                options={(dbVendors.length>0?dbVendors.map(v=>v.name||v):VENDORS).filter(n=>!rfqVendors.includes(n))}
                onChange={addRfqVendor} placeholder={t("procurement.vendor_add_karo")}/>
            </Fld>
            {rfqVendors.length>0&&(
              <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                {rfqVendors.map(n=>(
                  <span key={n} style={{display:"inline-flex",alignItems:"center",gap:6,padding:"4px 10px",borderRadius:14,background:T.purL,border:`1px solid ${T.purM}`,fontSize:11.5,fontWeight:600,color:T.pur}}>
                    {n}
                    <button onClick={()=>setRfqVendors(p=>p.filter(x=>x!==n))} style={{border:"none",background:"none",cursor:"pointer",color:T.pur,fontSize:12,lineHeight:1,padding:0}}>×</button>
                  </span>
                ))}
              </div>
            )}
            <Fld label={t("procurement.bid_end_date")}>
              <Inp type="date" value={delivery} onChange={e=>setDelivery(e.target.value)}/>
            </Fld>
          </div>
        )}
        {medium==="manual"&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <Fld label={t("common.vendor")} required>
              <SearchSelect value={vendor}
                options={(dbVendors.length>0?dbVendors.map(v=>v.name||v):VENDORS)}
                onChange={v=>setVendor(v)} placeholder={t("payment_request.select_vendor")}/>
            </Fld>
            <Fld label={t("common.expected_delivery")} required>
              <Inp type="date" value={delivery} onChange={e=>setDelivery(e.target.value)}/>
            </Fld>
            <Fld label={t("procurement.receiving_person")} required>
              <div style={{fontSize:10.5,color:T.t4,marginBottom:6,lineHeight:1.45}}>
               {t("procurement.site_par_maal_pahunchne_par_vendor")}
              </div>
              <ReceivingContacts projectIds={contactProjectIds} warehouseIds={contactWarehouseIds} value={contacts} onChange={setContacts} theme={T}/>
            </Fld>
            {vendor&&delivery&&hasReceivingContact(contacts)&&(
              <div style={{background:T.grnL,border:`1px solid ${T.grnM}`,borderRadius:7,padding:"10px 12px"}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
                  <span style={{fontSize:11,fontWeight:600,color:T.grn}}>{t("crm.whatsapp_template")}</span>
                  <button onClick={()=>{const num=prompt(t("procurement.vendor_phone_10_digits"),vendorPhone(dbVendors,vendor));if(num)window.open(waUrl(buildWA(),num));}}
                    style={{display:"flex",alignItems:"center",gap:4,padding:"3px 9px",borderRadius:5,background:"#25D366",border:"none",color:"white",fontSize:10.5,fontWeight:600,cursor:"pointer"}}>
                    <IcWA size={11} color="white"/> {t("common.send")}
                  </button>
                </div>
                <div style={{fontSize:10.5,color:T.grn,whiteSpace:"pre-line",lineHeight:1.6}}>{buildWA()}</div>
              </div>
            )}
          </div>
        )}
        </>)}
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        {allCoveredByWarehouse ? (
          // Single-step flow — Issue from Warehouse button up top is the
          // entire submit. Hide the duplicate vendor CTA.
          <span style={{flex:1}}/>
        ) : (
          <Btn
            onClick={()=>onSave(medium,medium==="rfq"?rfqVendors:vendor,delivery,items,contacts)}
            disabled={!medium||(medium==="manual"&&(!vendor||!delivery||!hasReceivingContact(contacts)))||(medium==="rfq"&&rfqVendors.length===0)}
            color={medium==="po"?T.blu:medium==="rfq"?T.pur:T.grn}
            full
            icon={medium==="po"?<IcPO size={14} color="white"/>:medium==="rfq"?<IcRFQ size={14} color="white"/>:<IcWA size={14} color="white"/>}>
            {medium==="po"?t("procurement.create_po"):medium==="rfq"?t("procurement.create_rfq"):t("procurement.mark_as_ordered")}
          </Btn>
        )}
      </MFoot>
    </Modal>
  );
}

// ── MARK RECEIVED MODAL ───────────────────────────────────────────────
function MarkReceivedModal({mr,onSave,onClose}){
  const [challan,setChallan]=useState("");
  // Default = MR par abhi BAAKI (server ka pending_qty) — poori MR qty nahi (MAT-08/22).
  const pendingQty=mr.pending_qty!=null ? Math.round(Number(mr.pending_qty)*1000)/1000 : (mr.approvedQty||mr.qty);
  const [rQty,setRQty]=useState(String(pendingQty));
  const [excess,setExcess]=useState(false);
  const [excessReason,setExcessReason]=useState("");
  const isPartial=parseFloat(rQty)<(mr.approvedQty||mr.qty);
  const isOver=parseFloat(rQty)>pendingQty+0.0005;
  // Teen photo tile (10 Oct 2026, E) — mark-received bhi GRN banata hai; naye
  // tenant par "Vendor challan" Zaroori hai, bina photo box ke 400 aata.
  const phRef=useRef(null);
  const [busy,setBusy]=useState(false);
  return(
    <Modal onClose={onClose} width={520}>
      <MHead title={t("procurement.mark_as_received")} sub={`${mr.id} · ${mr.item}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.grnL,border:`1px solid ${T.grnM}`,borderRadius:7,padding:"9px 12px",marginBottom:14}}>
          <div style={{fontSize:11,color:T.grn}}><Rich k="procurement.ordered_qty_unit_mr" params={{ qty: mr.approvedQty||mr.qty, unit: mr.unit, mr: mr.vendor?` from ${mr.vendor}`:"" }} /></div>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          <Fld label={t("procurement.quantity_received")} required>
            <Inp type="number" value={rQty} onChange={e=>setRQty(e.target.value)} max={String(mr.approvedQty||mr.qty)}/>
            {isPartial&&parseFloat(rQty)>0&&(
              <div style={{marginTop:4,fontSize:10.5,color:T.amb,padding:"3px 8px",background:T.ambL,borderRadius:5,border:`1px solid ${T.ambM}`}}>{t("procurement.partial_mr_unit_still_pending", { mr: (mr.approvedQty||mr.qty)-parseFloat(rQty), unit: mr.unit })}</div>
            )}
            {isOver&&(
              <div style={{marginTop:6,padding:"6px 8px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:6,display:"flex",flexDirection:"column",gap:6}}>
                <label style={{display:"flex",alignItems:"center",gap:6,fontSize:11,fontWeight:700,color:T.red,cursor:"pointer"}}>
                  <input type="checkbox" checked={excess} onChange={e=>setExcess(e.target.checked)}/>
                  {t("material.zyada_maal_aaya")}
                </label>
                {excess&&<Inp value={excessReason} onChange={e=>setExcessReason(e.target.value)} placeholder={t("material.zyada_maal_wajah_placeholder")}/>}
              </div>
            )}
          </Fld>
          <Fld label={t("procurement.challan_dc_no")} required>
            <Inp value={challan} onChange={e=>setChallan(e.target.value)} placeholder={t("procurement.supplier_delivery_challan_number")}/>
          </Fld>
        </div>
        <GrnPhotoTiles ref={phRef} dest={{projectId:mr.project_id}} vendor={mr.vendor||""} challan={challan}/>
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={async()=>{ setBusy(true); await onSave(mr.id,parseFloat(rQty),challan,isOver?{allow_excess:true,excess_reason:excessReason.trim()}:null,phRef.current); setBusy(false); }} disabled={busy||!rQty||!challan||(isOver&&!(excess&&excessReason.trim()))} color={T.grn} full icon={<IcChk size={14} color="white"/>}>
          {isPartial?t("procurement.mark_partial_received"):t("procurement.mark_fully_received")}
        </Btn>
      </MFoot>
    </Modal>
  );
}

// ── GRN MODAL ─────────────────────────────────────────────────────────
function GRNModal({po,onClose,onSave}){
  const [challan,setChallan]=useState("");
  const [vendorOverride,setVendorOverride]=useState(po.vendor||"");
  // Qty pehle se PENDING bharti hai, poori order qty nahi — aadhi aa chuki PO
  // par poori qty bhar dena zyada receive karwa deta tha.
  const pendingOf=(it)=>Math.max(0,(Number(it.qty)||0)-(Number(it.receivedQty)||0));
  const [rows,setRows]=useState(po.items.map(it=>({qty:String(pendingOf(it)),remark:""})));
  // Dharam kante ki tolai (components/grn/WeighbridgePanel) — jo truck is PO
  // ki line ke liye tula hai, uski row par ⚖️ chip; GRN ke saath tolai judti
  // hai aur net (empty weight ke baad) bill ka wazan banta hai.
  const [weigh,setWeigh]=useState({byMr:{},byWhItem:{},byName:{},byPoItem:{}});
  useEffect(()=>{ let alive=true; loadWeighmentsForPo(po.id).then(tr=>{ if(alive) setWeigh(indexOpenLines(tr)); }); return ()=>{ alive=false; }; },[po.id]);
  const hitOf=(it)=>weigh.byPoItem[it.id]||(it.linked_mr_id?weigh.byMr[it.linked_mr_id]:null)
    ||weigh.byName[String(it.desc||"").trim().toLowerCase()]||null;
  // Tolai aa jaye to qty pending nahi, KAANTE KA NET (23 Sep 2026) — ek gadi
  // 18.3 Ton laayi ho to order ke 40 Ton nahi, 18.3 hi bharna hai. Sirf un
  // rows par jinhe aadmi ne haath nahi lagaya (abhi bhi pending hi likha hai),
  // aur sirf wazan wali unit par — Nos/cft me net "kitna aaya" nahi hota.
  useEffect(()=>{
    setRows(rs=>rs.map((r,i)=>{
      const it=po.items[i]; if(!it) return r;
      const hit=weigh.byPoItem[it.id]||(it.linked_mr_id?weigh.byMr[it.linked_mr_id]:null)
        ||weigh.byName[String(it.desc||"").trim().toLowerCase()]||null;
      if(!hit) return r;
      const { line, trip }=hit;
      if(r.qty!==String(pendingOf(it))) return r;   // aadmi ne badal diya = haath mat lagao
      const closed=trip.status==="Closed"&&Number(line.net_kg_share)>0;
      if(closed&&kgPerUnit(it.unit)) return { ...r, qty:String(kgIn(line.net_kg_share, it.unit).qty) };
      // Order Nos/cft me ho to net "kitna aaya" nahi hota — tab is gadi ke
      // challan ki qty, agar wo usi unit me likhi gayi hai (2 gadi ka order,
      // 1 gadi aayi → 1).
      const cUnit=String(line.challan_unit||"").trim()||line.order_unit;
      if(Number(line.challan_qty)>0&&String(cUnit||"")===String(it.unit||"")) return { ...r, qty:String(Number(line.challan_qty)) };
      return r;
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[weigh]);
  // Problem seen while unloading — goes to grn_issues with the GRN, so the
  // material's flow drawer shows it afterwards.
  const [issues,setIssues]=useState([]);
  const isPartial=rows.some((r,i)=>parseFloat(r.qty)<pendingOf(po.items[i]));
  const effectiveVendor = (po.vendor && String(po.vendor).trim()) || vendorOverride.trim();
  const canSubmit = !!challan.trim() && !!effectiveVendor;
  // Teen photo tile (10 Oct 2026, E) — pehle is GRN me photo thi hi nahi.
  const phRef=useRef(null);
  const [busy,setBusy]=useState(false);
  return(
    <Modal onClose={onClose} width={500}>
      <MHead title={t("procurement.goods_receipt_note")} sub={`${po.id} · ${po.vendor||"— vendor missing —"}`} onClose={onClose}/>
      <MBody>
        {!po.vendor&&(
          <div style={{marginBottom:12,padding:"9px 11px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:7,fontSize:11.5,color:T.red}}>
           {t("procurement.source_po_has_no_vendor_set")}
          </div>
        )}
        {!po.vendor&&(
          <div style={{marginBottom:12}}>
            <Fld label={t("common.vendor_2")} required>
              <Inp value={vendorOverride} onChange={e=>setVendorOverride(e.target.value)} placeholder={t("procurement.vendor_name")}/>
            </Fld>
          </div>
        )}
        <div style={{marginBottom:12}}>
          <Fld label={t("procurement.challan_dc_number")} required>
            <Inp value={challan} onChange={e=>setChallan(e.target.value)} placeholder={t("procurement.supplier_challan_number")}/>
          </Fld>
        </div>
        {po.items.map((it,i)=>(
          <div key={i} style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,padding:"12px 14px",marginBottom:10}}>
            <div style={{fontSize:12.5,fontWeight:600,color:T.t1,marginBottom:10}}>{it.desc} <span style={{fontSize:11,color:T.t4,fontWeight:400}}>{t("procurement.qty_unit_ordered", { qty: it.qty, unit: it.unit })}</span>
              {it.receivedQty>0&&<span style={{fontSize:11,color:T.amb,fontWeight:500}}> · {t("procurement.grn_already_received", { qty: it.receivedQty, unit: it.unit })}</span>}</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 2fr",gap:10}}>
              <div>
                <label style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("procurement.qty_received")}</label>
                <input type="number" value={rows[i].qty} onChange={e=>{const r=[...rows];r[i]={...r[i],qty:e.target.value};setRows(r);}} max={it.qty}
                  style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:13,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                {parseFloat(rows[i].qty)<pendingOf(it)&&parseFloat(rows[i].qty)>0&&<div style={{fontSize:9.5,color:T.amb,marginTop:3}}>{t("procurement.partial_it_pending", { it: Math.round((pendingOf(it)-parseFloat(rows[i].qty))*1000)/1000 })}</div>}
              </div>
              <div>
                <label style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("common.remark")}</label>
                <input value={rows[i].remark} onChange={e=>{const r=[...rows];r[i]={...r[i],remark:e.target.value};setRows(r);}} placeholder={t("procurement.optional")}
                  style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              </div>
              {hitOf(it)&&<WeighChip hit={hitOf(it)} unit={it.unit} onUseNet={q=>{const r=[...rows];r[i]={...r[i],qty:String(q)};setRows(r);}}/>}
            </div>
          </div>
        ))}
        {isPartial&&<div style={{padding:"9px 12px",background:T.ambL,borderRadius:7,border:`1px solid ${T.ambM}`,display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
          <IcAlert size={14} color={T.amb}/>
          <span style={{fontSize:11.5,color:T.amb,fontWeight:500}}>{t("procurement.partial_grn_po_stays_open_for")}</span>
        </div>}
        <GrnIssueBlock value={issues} onChange={setIssues}/>
        <GrnPhotoTiles ref={phRef} dest={{projectId:po.project_id||po._raw?.project_id}} vendor={effectiveVendor} challan={challan}/>
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={async()=>{ setBusy(true); await onSave(po.id,challan,rows.map((r,i)=>({...r,weighLineId:(hitOf(po.items[i])||{line:{}}).line.id||null})),effectiveVendor,issues,phRef.current); setBusy(false); }} disabled={busy||!canSubmit} color={T.grn} full icon={<IcGRN size={14} color="white"/>}>
          {isPartial?t("procurement.confirm_partial_grn"):t("procurement.confirm_full_grn")}
        </Btn>
      </MFoot>
    </Modal>
  );
}

// ── PO DETAIL DRAWER ──────────────────────────────────────────────────
// ── PO ka agla kadam — list ki row aur drawer DONO isi se ──────────────
// Approve → Order (vendor ko bhejo) → Receive (GRN). Pehle list ki row
// order_status dekhti hi nahi thi: Approved hote hi seedha GRN ka button,
// jabki maal abhi manga hi nahi gaya. Aur drawer sirf "Ordered" par GRN
// deta tha — aadha maal aane ke baad (PartiallyReceived) baaki receive
// karne ka raasta hi band ho jaata tha. Server bhi yahi niyam maanta hai.
const poCanOrder=(p)=>p.approval==="Approved"&&p.poStatus==="Open"&&(p.orderStatus||"NotOrdered")==="NotOrdered";
const poCanReceive=(p)=>p.approval==="Approved"&&p.poStatus==="Open"&&["Ordered","PartiallyReceived"].includes(p.orderStatus);

function PODetailDrawer({po,onClose,onApprove,onShare,onGRN,onEdit,onCancel,onSendToVendor,onSplit,onDivert}){
  const [detail, setDetail] = useState(po);
  const [fetching, setFetching] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  // Fetch fresh PO with items from backend
  useEffect(()=>{
    if(!po.id) return;
    api.get("/procurement/pos")
      .then(res=>{
        if(res.success){
          const fresh=res.data.find(p=>String(p.id)===String(po.id));
          if(fresh){
            const mapped={
              ...po,
              poNum:   fresh.po_number||po.poNum,
              vendor:  fresh.vendor_name||po.vendor,
              project: fresh.project_name||po.project,
              deliverySite: fresh.delivery_site||po.deliverySite,
              delivery: fresh.expected_delivery||po.delivery,
              deliveryRaw: fresh.expected_delivery?String(fresh.expected_delivery).split("T")[0]:po.deliveryRaw,
              amount:  parseFloat(fresh.total_amount)||0,
              poStatus:fresh.po_status||po.poStatus,
              approval:fresh.approval_status||po.approval,
              orderStatus:fresh.order_status||po.orderStatus||"NotOrdered",
              sentAt:fresh.sent_to_vendor_at||po.sentAt,
              sentVia:fresh.sent_via||po.sentVia,
              receivingContacts:Array.isArray(fresh.receiving_contacts)?fresh.receiving_contacts:(po.receivingContacts||[]),
              date: fresh.created_at?new Date(fresh.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):po.date,
              items:(fresh.items||[]).map(it=>({
                id:it.id, desc:it.description, hsn:it.hsn_code||"—",
                qty:parseFloat(it.quantity)||0, unit:it.unit,
                rate:parseFloat(it.rate)||0,
                amount:(parseFloat(it.quantity)||0)*(parseFloat(it.rate)||0),
                receivedQty:parseFloat(it.received_qty)||0,
                // Line ki apni jagah (multi-site / order split) — neeche ka 📍 chip
                // isi se banta hai; pehle ye yahan gir jaate the aur chip kabhi nahi dikhta.
                project_id:it.project_id||null, project_name:it.project_name||"",
                delivery_site:it.delivery_site||"", linked_mr_id:it.linked_mr_id||null,
                asset_item_id:it.asset_item_id||null, asset_warehouse_id:it.asset_warehouse_id||null,
              })),
            };
            setDetail(mapped);
          }
        }
      })
      .catch(()=>{})
      .finally(()=>setFetching(false));
  },[po.id]);

  const d=detail;
  // Distinct project_names across line items — used to render "Multiple
  // (N sites)" in the header when the PO spans more than one project.
  const uniqueProjects = Array.from(new Set((d.items||[])
    .map(it => (it.delivery_site || it.project_name || "").trim())
    .filter(Boolean)));
  const ps=PO_STATUS[d.poStatus]||PO_STATUS.Open;
  const dispLbl=displayPOStatus(d);
  const as=APPR_STATUS[dispLbl]||APPR_STATUS.Draft;
  const totalAmt=d.items?.reduce((s,it)=>s+(it.amount||0),0)||d.amount||0;

  return(<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:220,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:520,background:T.bg,zIndex:221,boxShadow:"-4px 0 24px rgba(0,0,0,0.16)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif"}}>

      {/* Header */}
      <div style={{background:"#0D1B2A",padding:"16px 18px",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
          <div>
            <div style={{fontSize:16,fontWeight:700,color:"white",letterSpacing:"-.3px"}}>{d.poNum||("PO-"+d.id)}</div>
            <div style={{fontSize:11,color:"rgba(255,255,255,0.45)",marginTop:3}}>{d.date}</div>
            {darjDetailLine(d.createdAt,d.createdBy)&&<div style={{fontSize:10.5,color:"rgba(255,255,255,0.45)",marginTop:2}}>{darjDetailLine(d.createdAt,d.createdBy)}</div>}
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex",padding:4}}><IcX size={15}/></button>
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
          <Pill label={d.poStatus} c={ps.c} bg={ps.bg} brd={ps.brd}/>
          <Pill label={PO_PILL_LABEL[dispLbl]||dispLbl} c={as.c} bg={as.bg} brd={as.brd}/>
          <span style={{background:"rgba(255,255,255,0.12)",color:"white",fontSize:11,fontWeight:700,padding:"3px 10px",borderRadius:20}}>₹{fmtN(totalAmt)}</span>
          {fetching&&<span style={{fontSize:10,color:"rgba(255,255,255,0.4)"}}>{t("procurement.loading")}</span>}
        </div>
      </div>

      <div style={{flex:1,overflowY:"auto",padding:"14px 16px",display:"flex",flexDirection:"column",gap:12}}>

        {/* Compact PO details — 2-column grid (saves vertical space for items)
            Multi-site POs show "Multiple (N sites)" since project_name on
            the PO row reflects only the first MR's project. */}
        <div style={{background:T.surface,borderRadius:8,border:"1px solid "+T.b1,overflow:"hidden"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:0}}>
            {[
              ["Project",     uniqueProjects.length > 1 ? `Multiple (${uniqueProjects.length} sites)` : d.project],
              ["Vendor",      d.vendor],
              ["Site",        uniqueProjects.length > 1 ? uniqueProjects.join(" · ") : (d.deliverySite||d.project||"—")],
              ["Exp. Delivery",d.delivery||"—"],
            ].map(([k,v],i)=>(
              <div key={k} style={{padding:"7px 11px",borderBottom:i<2?"1px solid "+T.b1:"none",borderRight:i%2===0?"1px solid "+T.b1:"none",minWidth:0}}>
                <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px"}}>{k}</div>
                <div style={{fontSize:12,fontWeight:600,color:T.t1,marginTop:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={v||"—"}>{v||"—"}</div>
              </div>
            ))}
          </div>
          {/* Receiving persons — vendor ko yahi number diye gaye hain, isliye
              site team ko bhi saamne dikhna chahiye ki call kis par aayegi. */}
          {(d.receivingContacts||[]).length>0&&(
            <div style={{padding:"7px 11px",borderTop:"1px solid "+T.b1}}>
              <div style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px",marginBottom:4}}>{t("procurement.receiving_person")}</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                {(d.receivingContacts||[]).map((c,i)=>(
                  <span key={i} style={{display:"inline-flex",alignItems:"center",gap:6,padding:"3px 9px",borderRadius:13,background:T.bluL,border:`1px solid ${T.bluM}`,fontSize:11,color:T.blu}}>
                    <b>{c.name}</b>
                    <a href={`tel:${c.phone}`} style={{color:T.blu,textDecoration:"none",fontVariantNumeric:"tabular-nums"}}>{c.phone}</a>
                    {(c.designation||c.role)&&<span style={{fontSize:9.5,opacity:.7}}>· {c.designation||c.role}</span>}
                  </span>
                ))}
              </div>
            </div>
          )}
          {d.reviewNote&&(d.approval==="Revision"||d.approval==="Rejected")&&(
            <div style={{padding:"7px 11px",borderTop:"1px solid "+T.b1,background:d.approval==="Rejected"?T.redL:"#EFF6FF"}}>
              <span style={{fontSize:9.5,fontWeight:700,color:d.approval==="Rejected"?T.red:"#1D4ED8",textTransform:"uppercase",letterSpacing:".3px"}}>{d.approval==="Rejected"?t("procurement.rejected"):t("procurement.revision_requested")}</span>
              <div style={{fontSize:11.5,color:T.t2,fontStyle:"italic",marginTop:2}}>"{d.reviewNote}"</div>
            </div>
          )}
        </div>

        {/* Items table */}
        <div style={{background:T.surface,borderRadius:8,border:"1px solid "+T.b1,overflow:"hidden"}}>
          <div style={{padding:"9px 14px",background:T.surfaceB,borderBottom:"1px solid "+T.b1,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontSize:11,fontWeight:700,color:T.t2,textTransform:"uppercase",letterSpacing:".5px"}}>{t("procurement.items_d", { d: d.items?.length||0 })}</span>
            <span style={{fontSize:11,color:T.t4}}>{t("procurement.qty_rate_amount")}</span>
          </div>
          {(!d.items||d.items.length===0)&&(
            <div style={{padding:"24px",textAlign:"center",color:T.t4,fontSize:12}}>
              {fetching?t("procurement.loading_items"):t("procurement.no_items_found_enter_rate_while")}
            </div>
          )}
          {(d.items||[]).map((it,i)=>{
            // Surface per-item site only when it differs from PO header or
            // when the PO spans multiple projects — keeps single-site POs
            // visually unchanged.
            const lineSite = it.delivery_site || it.project_name || "";
            const showLineSite = lineSite && (uniqueProjects.length > 1 || lineSite !== d.project);
            return (
            <div key={i} style={{padding:"12px 14px",borderBottom:"1px solid "+T.b1,background:i%2===0?T.surface:T.surfaceB}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:13,fontWeight:600,color:T.t1}}>{it.desc}</div>
                  {showLineSite && (
                    <div style={{fontSize:10.5,fontWeight:600,color:T.blu,marginTop:3,display:"inline-flex",alignItems:"center",gap:4,background:T.bluL,padding:"2px 8px",borderRadius:10,border:`1px solid ${T.bluM}`}}>
                      <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      {lineSite}
                    </div>
                  )}
                  {it.hsn&&it.hsn!=="—"&&<div style={{fontSize:10.5,color:T.t4,marginTop:2}}>{t("procurement.hsn_hsn", { hsn: it.hsn })}</div>}
                </div>
                <div style={{textAlign:"right",flexShrink:0,marginLeft:12}}>
                  <div style={{fontSize:15,fontWeight:700,color:it.amount>0?T.t1:T.t4}}>
                    {it.amount>0?"₹"+fmtN(it.amount):t("procurement.rate_pending")}
                  </div>
                </div>
              </div>
              <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
                <div style={{background:T.bg,borderRadius:5,padding:"4px 10px",display:"inline-flex",gap:6,alignItems:"center"}}>
                  <span style={{fontSize:10,color:T.t4,fontWeight:500}}>QTY</span>
                  <span style={{fontSize:12,fontWeight:600,color:T.t1}}>{it.qty} {it.unit}</span>
                </div>
                <div style={{background:T.bg,borderRadius:5,padding:"4px 10px",display:"inline-flex",gap:6,alignItems:"center"}}>
                  <span style={{fontSize:10,color:T.t4,fontWeight:500}}>RATE</span>
                  <span style={{fontSize:12,fontWeight:600,color:it.rate>0?T.t1:T.amb}}>{it.rate>0?"₹"+fmtN(it.rate):"—"}</span>
                </div>
                {it.receivedQty>0&&(
                  <div style={{background:T.grnL,borderRadius:5,padding:"4px 10px",display:"inline-flex",gap:6,alignItems:"center",border:"1px solid "+T.grnM}}>
                    <span style={{fontSize:10,color:T.grn,fontWeight:500}}>RECEIVED</span>
                    <span style={{fontSize:12,fontWeight:600,color:T.grn}}>{it.receivedQty} {it.unit}</span>
                  </div>
                )}
              </div>
            </div>
            );
          })}
          {/* Total row */}
          <div style={{padding:"12px 14px",background:"#0D1B2A",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontSize:12,fontWeight:600,color:"rgba(255,255,255,0.6)"}}>{t("procurement.po_total")}</span>
            <span style={{fontSize:18,fontWeight:700,color:"white",letterSpacing:"-.5px"}}>₹{fmtN(totalAmt)}</span>
          </div>
        </div>

        {/* Rate notice if ₹0 */}
        {totalAmt===0&&!fetching&&(
          <div style={{background:T.ambL,border:"1px solid "+T.ambM,borderRadius:7,padding:"10px 13px",fontSize:12,color:T.amb}}>
           {t("procurement.rate_enter_nahi_ki_gayi_thi")}
          </div>
        )}
      </div>

      {/* Action footer — context-aware: Approve / Edit / SendToVendor / GRN / Close */}
      <div style={{padding:"10px 14px",borderTop:"1px solid "+T.b1,background:T.surface,display:"flex",gap:6,flexShrink:0,flexWrap:"wrap"}}>
        {/* onApprove null aata hai jab is user ke paas PO approve ki authority
            nahi (ya abhi uska turn nahi) — button hi nahi banta. */}
        {d.approval==="Draft"&&onApprove&&<button onClick={()=>onApprove(d.id)} style={{flex:"1 1 100px",padding:"8px",borderRadius:7,background:T.grnL,color:T.grn,border:"1px solid "+T.grnM,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}><IcApprv size={12} color={T.grn}/> {t("common.approve_2")}</button>}
        {/* Edit — for Draft / Revision / Rejected (not after sent) */}
        {d.poStatus!=="Cancelled"&&d.orderStatus!=="Ordered"&&d.orderStatus!=="Received"&&onEdit&&(
          <button onClick={()=>onEdit(d)} title={t("procurement.edit_po_change_vendor_items_rates")}
            style={{flex:"1 1 100px",padding:"8px",borderRadius:7,background:d.approval==="Revision"?"#DBEAFE":T.surfaceB,color:d.approval==="Revision"?"#1D4ED8":T.t2,border:`1px solid ${d.approval==="Revision"?"#93C5FD":T.b1}`,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
            ✏️ {d.approval==="Revision"?t("procurement.edit_resubmit"):t("common.edit_2")}
          </button>
        )}
        {/* Send to Vendor — Approved & not yet ordered */}
        {poCanOrder(d)&&onSendToVendor&&(
          <button onClick={()=>onSendToVendor(d)} style={{flex:"1 1 130px",padding:"8px",borderRadius:7,background:T.bluL,color:T.blu,border:"1.5px solid "+T.blu,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
           {t("procurement.send_to_vendor")}
          </button>
        )}
        {/* Record GRN — order hone ke baad hi; aadha aaya ho (PartiallyReceived) to baaki bhi */}
        {poCanReceive(d)&&onGRN&&(
          <button onClick={()=>onGRN(d)} style={{flex:"1 1 110px",padding:"8px",borderRadius:7,background:T.ambL,color:T.amb,border:"1.5px solid "+T.amb,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
            <IcGRN size={12} color={T.amb}/> {t("common.record_grn")}
          </button>
        )}
        {/* Order split — line ka hissa doosre project / store (Approved / Ordered, poora aaya nahi) */}
        {poCanSplit(d)&&onSplit&&(
          <button onClick={()=>onSplit(d)} style={{flex:"1 1 110px",padding:"8px",borderRadius:7,background:T.surfaceB,color:T.t2,border:"1px solid "+T.b1,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
            {t("procurement.split_title")}
          </button>
        )}
        {/* Project badlo (divert) — poora PO doosri jagah (28 Oct 2026), Procurement Edit */}
        {poCanSplit(d)&&onDivert&&(
          <button onClick={()=>onDivert(d)} style={{flex:"1 1 110px",padding:"8px",borderRadius:7,background:T.surfaceB,color:T.t2,border:"1px solid "+T.b1,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
            <IcTruck size={12} color={T.t2}/> {t("procurement.divert_title")}
          </button>
        )}
        {/* Share — secondary, available anytime for sharing PO copy */}
        <button onClick={()=>onShare(d)} title={t("procurement.share_po_link")} style={{flex:"0 0 38px",padding:"8px",borderRadius:7,background:T.surfaceB,color:T.t3,border:"1px solid "+T.b1,fontSize:11.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}><IcShare size={13} color={T.t3}/></button>
        {/* Close PO — cancel for any non-cancelled status */}
        {d.poStatus!=="Cancelled"&&onCancel&&(
          <button onClick={async()=>{
              if(cancelling) return;
              if(!await window.confirmAsync(`Close PO ${d.poNum||d.id}? This cancels the PO and cannot be undone.`)) return;
              setCancelling(true);
              await onCancel(d);
              setCancelling(false);
            }}
            disabled={cancelling}
            style={{flex:"0 0 38px",padding:"8px",borderRadius:7,background:T.redL,color:T.red,border:"1px solid "+T.redM,fontSize:11.5,fontWeight:700,cursor:cancelling?"wait":"pointer",display:"flex",alignItems:"center",justifyContent:"center",opacity:cancelling?.6:1}} title={t("procurement.close_cancel_po")}>
            ✕
          </button>
        )}
      </div>
    </div>
  </>);
}

// ── RFQ DETAIL DRAWER ─────────────────────────────────────────────────
function RFQDetailDrawer({rfq,onClose,onPunch,onLock,onPublish,onCreatePO}){
  const getMinMax=(idx)=>{const s=rfq.vendors.filter(v=>v.status==="Submitted"&&v.rates[idx]?.rate!=null);if(!s.length)return{min:null,max:null};const r=s.map(v=>v.rates[idx].rate);return{min:Math.min(...r),max:Math.max(...r)};};
  const totalByVendor=(v)=>rfq.items.reduce((s,it,i)=>s+(v.rates[i]?.rate||0)*it.qty,0);
  const allTotals=rfq.vendors.filter(v=>v.status==="Submitted").map(v=>totalByVendor(v));
  const minTotal=Math.min(...allTotals);const maxTotal=Math.max(...allTotals);
  const rs=RFQ_STATUS[rfq.status]||RFQ_STATUS.Draft;
  return(<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:220,backdropFilter:"blur(1px)"}}/>
    <div style={{position:"fixed",right:0,top:0,bottom:0,width:680,background:T.bg,zIndex:221,boxShadow:"-4px 0 24px rgba(0,0,0,0.16)",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{background:"#0D1B2A",padding:"14px 18px",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
          <div style={{fontSize:15,fontWeight:700,color:"white"}}>{rfq.id} · {rfq.project}</div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",display:"flex"}}><IcX size={15}/></button>
        </div>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <Pill label={rfq.status} c={rs.c} bg={rs.bg} brd={rs.brd}/>
          {rfq.bidEnd&&<span style={{fontSize:10.5,color:"rgba(255,255,255,0.5)"}}>{t("procurement.bidding_bidstart_bidend", { bidStart: rfq.bidStart, bidEnd: rfq.bidEnd })}</span>}
          {rfq.locked&&<span style={{background:"rgba(5,150,105,0.25)",color:"#6EE7B7",fontSize:10,fontWeight:700,padding:"2px 9px",borderRadius:20}}>{t("procurement.locked_locked", { locked: rfq.locked })}</span>}
        </div>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"12px 16px"}}>
        {/* Items */}
        <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:12}}>
          <div style={{padding:"9px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}><span style={{fontSize:11,fontWeight:700,color:T.t1}}>{t("procurement.items_requested")}</span></div>
          {rfq.items.map((it,i)=>(
            <div key={i} style={{display:"grid",gridTemplateColumns:"2fr 80px 60px 70px 110px",padding:"9px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center"}}>
              <span style={{fontSize:12.5,color:T.t1}}>{it.desc}</span>
              <span style={{fontSize:11,color:T.t4,fontFamily:"monospace"}}>{it.hsn}</span>
              <span style={{fontSize:12,color:T.t2,fontWeight:600}}>{it.qty}</span>
              <span style={{fontSize:11.5,color:T.t3}}>{it.unit}</span>
              <span style={{fontSize:11.5,color:T.t3}}>{it.deliveryDate}</span>
            </div>
          ))}
        </div>
        {/* Rate comparison */}
        <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:12}}>
          <div style={{padding:"9px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <span style={{fontSize:11,fontWeight:700,color:T.t1}}>{t("procurement.rate_comparison")}</span>
            <div style={{display:"flex",gap:8}}>
              <span style={{display:"flex",alignItems:"center",gap:3,fontSize:10,color:T.grn}}><span style={{width:8,height:8,borderRadius:2,background:T.grn,display:"inline-block"}}/>{t("procurement.cheapest")}</span>
              <span style={{display:"flex",alignItems:"center",gap:3,fontSize:10,color:T.red}}><span style={{width:8,height:8,borderRadius:2,background:T.red,display:"inline-block"}}/>{t("procurement.expensive")}</span>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:`140px repeat(${rfq.items.length},1fr) 100px`,padding:"6px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}>
            <span style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{t("common.vendor")}</span>
            {rfq.items.map((it,i)=><span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{it.desc.split(" ").slice(0,2).join(" ")}</span>)}
            <span style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:"right"}}>{t("common.total")}</span>
          </div>
          {rfq.vendors.map((v,vi)=>{
            const vTotal=totalByVendor(v);
            const isBest=v.status==="Submitted"&&vTotal===minTotal&&allTotals.length>0;
            const isWorst=v.status==="Submitted"&&vTotal===maxTotal&&allTotals.length>1;
            const isLocked=rfq.locked===v.name;
            return(<div key={vi} style={{display:"grid",gridTemplateColumns:`140px repeat(${rfq.items.length},1fr) 100px`,padding:"9px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:isLocked?"rgba(5,150,105,0.06)":"none",borderLeft:isLocked?`3px solid ${T.grn}`:"3px solid transparent"}}>
              <div><div style={{fontSize:12,fontWeight:600,color:isLocked?T.grn:T.t1}}>{v.name}{isLocked&&<span style={{background:T.grn,color:"white",fontSize:8,padding:"1px 5px",borderRadius:3,marginLeft:5}}>LOCKED</span>}</div>
                <Pill label={v.status} c={v.status==="Submitted"?T.grn:T.amb} bg={v.status==="Submitted"?T.grnL:T.ambL} brd={v.status==="Submitted"?T.grnM:T.ambM}/>
              </div>
              {rfq.items.map((item,ii)=>{
                const {min,max}=getMinMax(ii);const rate=v.rates[ii]?.rate;const remark=v.rates[ii]?.remarks;
                const isCheap=rate!=null&&rate===min&&min!==max;const isExp=rate!=null&&rate===max&&min!==max;
                return(<div key={ii} style={{padding:"2px 4px"}}>
                  {rate!=null?<div style={{fontSize:13,fontWeight:700,color:isCheap?T.grn:isExp?T.red:T.t1,background:isCheap?T.grnL:isExp?T.redL:"none",borderRadius:5,padding:"2px 6px",display:"inline-block"}}>₹{fmtN(rate)}</div>:<span style={{fontSize:11,color:T.t4}}>—</span>}
                  {remark&&<div style={{fontSize:9.5,color:T.t4,marginTop:1}}>{remark}</div>}
                </div>);
              })}
              <div style={{textAlign:"right"}}>{v.status==="Submitted"?<span style={{fontSize:13,fontWeight:700,color:isBest?T.grn:isWorst?T.red:T.t1,background:isBest?T.grnL:isWorst?T.redL:"none",padding:"2px 7px",borderRadius:5,display:"inline-block"}}>₹{fmtN(vTotal)}</span>:<span style={{fontSize:11,color:T.t4}}>{t("common.pending")}</span>}</div>
            </div>);
          })}
        </div>
        {/* Vendor actions */}
        <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
          <div style={{padding:"9px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}><span style={{fontSize:11,fontWeight:700,color:T.t1}}>{t("procurement.vendor_actions")}</span></div>
          {rfq.vendors.map((v,vi)=>(
            <div key={vi} style={{padding:"9px 14px",borderBottom:`1px solid ${T.b1}`,display:"flex",alignItems:"center",gap:10}}>
              <span style={{flex:1,fontSize:12.5,fontWeight:500,color:T.t1}}>{v.name}</span>
              {onPunch&&<button onClick={()=>onPunch(vi)} style={{display:"flex",alignItems:"center",gap:4,padding:"5px 11px",borderRadius:6,background:T.purL,border:`1px solid ${T.purM}`,color:T.pur,fontSize:11,fontWeight:600,cursor:"pointer"}}><IcPen size={12} color={T.pur}/> {t("procurement.punch_quote")}</button>}
              {!rfq.locked&&v.status==="Submitted"&&onLock&&<button onClick={()=>onLock(v.name)} style={{display:"flex",alignItems:"center",gap:4,padding:"5px 11px",borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:11,fontWeight:600,cursor:"pointer"}}><IcLock size={12} color={T.grn}/> {t("procurement.lock_quote")}</button>}
            </div>
          ))}
        </div>
      </div>
      <div style={{padding:"12px 16px",borderTop:`1px solid ${T.b1}`,background:T.surface,display:"flex",gap:7,flexShrink:0}}>
        {rfq.status==="Draft"&&onPublish&&<button onClick={()=>onPublish(rfq.id)} style={{flex:1,padding:"8px",borderRadius:7,background:T.bluL,color:T.blu,border:`1px solid ${T.bluM}`,fontSize:12,fontWeight:600,cursor:"pointer"}}>{t("procurement.publish_rfq")}</button>}
        {rfq.locked&&onCreatePO&&<button onClick={()=>onCreatePO(rfq)} style={{flex:1,padding:"8px",borderRadius:7,background:T.grn,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}><IcPO size={13} color="white"/> {t("procurement.create_po")}</button>}
        <button onClick={onClose} style={{flex:1,padding:"8px",borderRadius:7,background:T.surfaceB,color:T.t3,border:`1px solid ${T.b1}`,fontSize:12,fontWeight:600,cursor:"pointer"}}>{t("common.close")}</button>
      </div>
    </div>
  </>);
}

// ── PUNCH QUOTE MODAL ─────────────────────────────────────────────────
function PunchQuoteModal({rfq,vendorIndex,onSave,onClose}){
  const vendor=rfq.vendors[vendorIndex];
  const [rates,setRates]=useState(rfq.items.map((_,i)=>({rate:vendor?.rates[i]?.rate||"",remark:vendor?.rates[i]?.remarks||""})));
  return(
    <Modal onClose={onClose} width={460}>
      <MHead title={t("procurement.punch_quotation")} sub={`On behalf of: ${vendor?.name}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:7,padding:"8px 12px",marginBottom:12,fontSize:11.5,color:T.amb}}>{t("procurement.admin_entering_rates_on_vendor_s")}</div>
        {rfq.items.map((item,i)=>(
          <div key={i} style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,padding:"12px 14px",marginBottom:10}}>
            <div style={{fontSize:12.5,fontWeight:600,color:T.t1,marginBottom:2}}>{item.desc}</div>
            <div style={{fontSize:10.5,color:T.t4,marginBottom:10}}>{t("procurement.hsn_hsn_qty_unit", { hsn: item.hsn, qty: item.qty, unit: item.unit })}</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <div>
                <label style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("procurement.rate_per_unit", { unit: item.unit })}</label>
                <input type="number" value={rates[i].rate} onChange={e=>{const r=[...rates];r[i]={...r[i],rate:e.target.value};setRates(r);}} placeholder={t("procurement.enter_rate")}
                  style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:13,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                {rates[i].rate&&<div style={{fontSize:10.5,color:T.grn,marginTop:3}}>{t("procurement.total_fmtn", { fmtN: fmtN(Number(rates[i].rate)*item.qty) })}</div>}
              </div>
              <div>
                <label style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("common.remarks")}</label>
                <input value={rates[i].remark} onChange={e=>{const r=[...rates];r[i]={...r[i],remark:e.target.value};setRates(r);}} placeholder={t("procurement.optional")}
                  style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              </div>
            </div>
          </div>
        ))}
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={()=>onSave(vendorIndex,rates)} color={T.blu} full icon={<IcChk size={14} color="white"/>}>{t("procurement.save_quotation")}</Btn>
      </MFoot>
    </Modal>
  );
}

// ── CREATE RFQ MODAL — standalone RFQ (without going via MRs) ──────────
// PO / RFQ kis ke liye — project YA store (9 Oct 2026). Ek hi picker: key
// project ki id, ya "wh:<id>" store ke liye. Server par store = warehouse_id
// (project 0). Store ka maal Warehouse → Material In me receive hota hai.
const destOptions=(dbProjects,dbStores)=>[
  ...(dbProjects||[]).map(p=>({key:String(p.id),label:p.name})),
  ...(dbStores||[]).map(w=>({key:"wh:"+w.id,label:t("procurement.store_option",{name:w.name})})),
];
const storeIdOf=(key)=>String(key||"").startsWith("wh:")?Number(String(key).slice(3))||null:null;
const destPick=(key,dbProjects,dbStores)=>{
  const sid=storeIdOf(key);
  if(sid){ const w=(dbStores||[]).find(x=>Number(x.id)===sid); return {storeId:sid,name:w?.name||"",site:w?.address||w?.name||""}; }
  const p=(dbProjects||[]).find(x=>String(x.id)===String(key));
  return {storeId:null,name:p?.name||"",site:p?.name||""};
};

function CreateRFQModal({onClose,onSave,dbProjects,dbStores=[],dbVendors=[]}){
  const [form,setForm]=useState({projectId:"",project:"",bidEnd:"",items:[{desc:"",qty:"",unit:""}]});
  const [vendors,setVendors]=useState([]);
  const [vendorPick,setVendorPick]=useState("");
  const [saving,setSaving]=useState(false);
  const savingRef=useRef(false);
  const [matLib,setMatLib]=useState([]);
  useEffect(()=>{ api.get("/library/materials").then(r=>{ if(r.success) setMatLib(r.data||[]); }).catch(()=>{}); },[]);
  const unitOpts=useLibUnits();
  const updItem=(i,k,v)=>{
    const its=[...form.items];
    its[i]={...its[i],[k]:v};
    if(k==="desc"){
      const m=matLib.find(x=>(x.name||"").trim().toLowerCase()===String(v||"").trim().toLowerCase());
      if(m?.unit) its[i].unit=m.unit;
    }
    setForm(p=>({...p,items:its}));
  };
  const addVendor=(v)=>{const n=(v||"").trim();if(!n)return;setVendors(p=>p.includes(n)?p:[...p,n]);setVendorPick("");};
  const validItems=form.items.filter(it=>it.desc&&Number(it.qty)>0);
  const canSave=validItems.length>0&&vendors.length>0;
  return(
    <Modal onClose={onClose} width={620}>
      <MHead title={t("procurement.new_rfq")} sub={t("procurement.vendors_se_quotes_compare_karne_ke")} onClose={onClose}/>
      <MBody>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
          <Fld label={t("procurement.project_or_store")}>
            <SearchSelect value={form.projectId}
              options={destOptions(dbProjects,dbStores)}
              onChange={v=>{const d=destPick(v,dbProjects,dbStores);setForm(p=>({...p,projectId:v,project:d.name}));}}
              placeholder={t("procurement.select_project_or_store")}/>
          </Fld>
          <Fld label={t("procurement.bid_end_date")}>
            <Inp type="date" value={form.bidEnd} onChange={e=>setForm(p=>({...p,bidEnd:e.target.value}))}/>
          </Fld>
        </div>
        <div style={{padding:"10px 12px",background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,marginBottom:12}}>
          <div style={{fontSize:11,fontWeight:700,color:T.t2,textTransform:"uppercase",letterSpacing:".5px",marginBottom:8}}>{t("common.items")}</div>
          {form.items.map((it,i)=>(
            <div key={i} style={{display:"grid",gridTemplateColumns:"2.2fr 80px 90px 28px",gap:7,alignItems:"center",marginBottom:6}}>
              <LibrarySelect type="material" value={it.desc} onChange={v=>updItem(i,"desc",v||"")} placeholder={t("procurement.pick_material")} compact hideAddNew/>
              <input type="number" min="0" value={it.qty} onChange={e=>updItem(i,"qty",e.target.value)} placeholder={t("common.qty")}
                style={{padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              <SearchSelect value={it.unit} options={withUnit(unitOpts,it.unit)} compact onChange={v=>updItem(i,"unit",v)} placeholder={t("common.unit")}/>
              <button onClick={()=>{if(form.items.length===1)return;setForm(p=>({...p,items:p.items.filter((_,j)=>j!==i)}));}} disabled={form.items.length===1}
                style={{width:26,height:26,borderRadius:6,background:form.items.length===1?"transparent":T.redL,border:`1px solid ${form.items.length===1?T.b1:T.redM}`,cursor:form.items.length===1?"not-allowed":"pointer",display:"flex",alignItems:"center",justifyContent:"center",opacity:form.items.length===1?.4:1}}>
                <IcX size={12} color={T.red}/>
              </button>
            </div>
          ))}
          <button onClick={()=>setForm(p=>({...p,items:[...p.items,{desc:"",qty:"",unit:""}]}))}
            style={{marginTop:4,width:"100%",padding:"8px",borderRadius:7,background:"transparent",border:`1.5px dashed ${T.purM}`,color:T.pur,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
            <IcAdd size={13} color={T.pur}/> {t("procurement.add_item")}
          </button>
        </div>
        <Fld label={t("procurement.invite_vendors_2_recommended")} required>
          <SearchSelect value={vendorPick}
            options={(dbVendors.length>0?dbVendors.map(v=>v.name||v):VENDORS).filter(n=>!vendors.includes(n))}
            onChange={addVendor} placeholder={t("procurement.vendor_add_karo")}/>
        </Fld>
        {vendors.length>0&&(
          <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:8}}>
            {vendors.map(n=>(
              <span key={n} style={{display:"inline-flex",alignItems:"center",gap:6,padding:"4px 10px",borderRadius:14,background:T.purL,border:`1px solid ${T.purM}`,fontSize:11.5,fontWeight:600,color:T.pur}}>
                {n}
                <button onClick={()=>setVendors(p=>p.filter(x=>x!==n))} style={{border:"none",background:"none",cursor:"pointer",color:T.pur,fontSize:12,lineHeight:1,padding:0}}>×</button>
              </span>
            ))}
          </div>
        )}
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={async()=>{
          if(!canSave||savingRef.current)return;
          savingRef.current=true;setSaving(true);
          try{ await onSave(form,validItems,vendors); }
          finally{ savingRef.current=false;setSaving(false); }
        }} disabled={!canSave||saving} color={T.pur} full icon={<IcRFQ size={14} color="white"/>}>
          {saving?t("common.creating"):t("procurement.create_rfq_draft")}
        </Btn>
      </MFoot>
    </Modal>
  );
}

// ── CREATE PO MODAL — full layout, library-driven, polished ────────────
// ── Qty / Rate / Total three-way solver (PO lines) ────────────────────
// Same rule as the Finance bill modal: the last two fields the user typed
// are fixed, the third is derived (_d). Lets procurement enter "600 Sqft,
// total ₹15,000" without a calculator — rate auto-derives to 4 decimals.
// PO save still sends qty + rate only; total here is an entry aid.
const _poTouch=(prev,f)=>{const t=(prev||[]).filter(x=>x!==f);t.push(f);return t.slice(-2);};
const _poDerived=(t)=>{
  t=t||[];
  if(t.length<2) return t[0]==="total"?"rate":"total";
  return ["qty","rate","total"].find(f=>!t.includes(f))||"total";
};
const _poNum=v=>(v==null||!isFinite(v))?"":String(v);
// Absorber rule for TOTAL edits mirrors the Finance solver: adjusting Total
// changes RATE by default (qty is physical), qty only when empty or when the
// user clicked the Qty cell (_pick). Typing in a picked field un-picks it.
const solvePOLine=(it)=>{
  const t=it._t||[];
  const last=t[t.length-1];
  const q=parseFloat(it.qty),rate=parseFloat(it.rate),total=parseFloat(it.total);
  let d,pick=it._pick||null;
  if(last==="total"){
    d=(pick==="qty"||pick==="rate")?pick:(!(q>0)?"qty":"rate");
    pick=d;
  }else{
    d=_poDerived(t);
    if(last&&pick===last) pick=null;
  }
  const u={...it,_d:d,_pick:pick};
  if(d==="total")     u.total=(q>0&&rate>0)?_poNum(Math.round(q*rate*100)/100):"";
  else if(d==="rate") u.rate =(q>0&&total>0)?_poNum(Math.round((total/q)*10000)/10000):"";
  else                u.qty  =(rate>0&&total>0)?_poNum(Math.round((total/rate)*1000)/1000):"";
  return u;
};

function CreatePOModal({onClose,onSave,prefillItems,prefillVendor,editPo,dbProjects,dbStores=[],dbVendors=[]}){
  // Edit-mode prefill from existing PO
  const isEdit = !!editPo;
  // Auto-fill project from first MR item OR edit PO
  const firstMR = prefillItems?.[0];
  // Store wala PO / godown ki MR (9 Oct 2026) → "wh:<id>"
  const mrStore         = firstMR && !firstMR.project_id ? (firstMR.dest_warehouse_id||null) : null;
  const autoProjectId   = editPo?.warehouse_id ? "wh:"+editPo.warehouse_id : (editPo?.project_id || (mrStore ? "wh:"+mrStore : firstMR?.project_id) || "");
  const autoProjectName = editPo?.project    || firstMR?.project       || "";
  const autoSite        = editPo?.deliverySite || firstMR?.site || firstMR?.project || "";
  const fromMR          = !!prefillItems && !!autoProjectName;
  // Guard against double-submit (network delay → user double-click → duplicate PO)
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const [form,setForm]=useState({
    vendor:      editPo?.vendor || prefillVendor || "",
    projectId:   String(autoProjectId),
    project:     autoProjectName,
    deliverySite:autoSite,
    delivery:    editPo?.deliveryRaw || (editPo?.delivery && /^\d{4}-\d{2}-\d{2}/.test(String(editPo.delivery)) ? String(editPo.delivery).split("T")[0] : ""),
    notes:       editPo?.notes || "",
    items: editPo?.items?.length
      ? editPo.items.map(it=>solvePOLine({
          desc:it.desc||it.description||"",hsn:it.hsn||"",qty:String(it.qty||it.quantity||""),
          unit:it.unit||"",rate:String(it.rate||""),total:"",_t:[],
          // preserve per-item project info round-trip
          project_id: it.project_id||null, project_name: it.project_name||"",
          delivery_site: it.delivery_site||"", linked_mr_id: it.linked_mr_id||null,
          asset_warehouse_id: it.asset_warehouse_id||null,
          store_warehouse_id: it.store_warehouse_id||null,   // sirf receiving contacts ke liye
        }))
      : prefillItems
        ?prefillItems.map(m=>solvePOLine({
            // rate prefilled when the item came from a locked RFQ quote
            desc:m.item,hsn:"",qty:String(m.approvedQty||m.qty),unit:m.unit,
            rate:(m.rate!=null&&m.rate!=="")?String(m.rate):"",total:"",_t:[],
            // Each prefill row is a source MR — carry its project so the
            // PO can render per-line site even when items span multiple
            // projects (multi-site bulk order).
            project_id: m.project_id||null,
            project_name: m.project||m.project_name||"",
            delivery_site: m.delivery_site||m.project||"",
            linked_mr_id: m.id||null,
            asset_warehouse_id: m.asset_warehouse_id||null,
            // Store ke apne restock MR ka store bhi — sirf receiving contacts
            // ke liye; ise asset_warehouse_id mat banana (MR asset ban jaata).
            store_warehouse_id: m.store_warehouse_id||null,
          }))
        :[{desc:"",hsn:"",qty:"",unit:"",rate:"",total:"",_t:[],_d:"total",project_id:null,project_name:"",delivery_site:"",linked_mr_id:null}]
  });
  // Site par maal kise dena hai — PO ke saath vendor tak jaata hai. Edit
  // mode me purani list wapas dikhti hai taki dobara na bharni pade.
  const [contacts,setContacts]=useState(editPo?.receivingContacts||[]);
  const [matLib,setMatLib]=useState([]);
  const reloadMatLib=()=>api.get("/library/materials").then(r=>{ if(r.success) setMatLib(r.data||[]); }).catch(()=>{});
  useEffect(()=>{ reloadMatLib(); },[]);
  const unitOpts=useLibUnits();

  // Inline "Add new material to library" form (collapsible)
  const [showAddMat,setShowAddMat]=useState(false);
  const [newMat,setNewMat]=useState({name:"",unit:"",hsn:""});
  const [savingMat,setSavingMat]=useState(false);
  const saveNewMaterial=async()=>{
    const name=(newMat.name||"").trim();
    if(!name) return;
    if(matLib.some(m=>(m.name||"").trim().toLowerCase()===name.toLowerCase())){
      alert(t("procurement.yeh_material_library_me_already_hai"));
      return;
    }
    setSavingMat(true);
    const res=await api.post("/library/materials",{
      name, unit:(newMat.unit||"Nos").trim()||"Nos",
      hsn_code:(newMat.hsn||"").trim()||null,
    });
    setSavingMat(false);
    if(res.success){
      await reloadMatLib();
      // Also refresh LibrarySelect's material cache — the item pickers read
      // from it, not from matLib, so without this the new material won't be
      // pickable until a full reload.
      try { await LibrarySelect.refresh("material"); } catch(_){}
      setShowAddMat(false);
      setNewMat({name:"",unit:"",hsn:""});
    } else {
      alert(res.message||"Save failed");
    }
  };

  // Inline "Add new material vendor to library" form (collapsible, top-right)
  const [showAddVendor,setShowAddVendor]=useState(false);
  const [newVendor,setNewVendor]=useState({name:"",phone:"",city:""});
  const [savingVendor,setSavingVendor]=useState(false);
  const saveNewVendor=async()=>{
    const name=(newVendor.name||"").trim();
    if(!name) return;
    setSavingVendor(true);
    const res=await api.post("/finance/parties",{
      name, type:"Material Vendor",
      phone:(newVendor.phone||"").trim()||null,
      city:(newVendor.city||"").trim()||null,
      credit_days:7,
    });
    // Best-effort: also push to procurement vendor list (legacy)
    api.post("/procurement/vendors",{
      name, phone:(newVendor.phone||"").trim()||null,
      city:(newVendor.city||"").trim()||null,
      category:"Material",
    }).catch(()=>{});
    setSavingVendor(false);
    if(res?.success===false){ alert(res.message||"Save failed"); return; }
    // Refresh the LibrarySelect supplier cache so the new vendor appears in
    // the dropdown immediately (not just as a synthetic ghost of the value).
    try { await LibrarySelect.refresh("supplier"); } catch(_){}
    setForm(p=>({...p,vendor:name}));
    setShowAddVendor(false);
    setNewVendor({name:"",phone:"",city:""});
  };

  // Focus management: after "Add row" → cursor jumps to new row's material picker
  const matRefs = useRef({});
  const [pendingFocus, setPendingFocus] = useState(null);
  useEffect(() => {
    if (pendingFocus != null && matRefs.current[pendingFocus]) {
      matRefs.current[pendingFocus].focus();
      setPendingFocus(null);
    }
  }, [pendingFocus, form.items.length]);

  const upd=(k,v)=>setForm(p=>({...p,[k]:v}));
  const updItem=(i,k,v)=>{
    // Qty / rate / total kabhi minus nahi — spinner ka neeche wala teer ya
    // mouse-wheel pehle 0 ke paar seedha -1, -2… me le jaata tha.
    if((k==="qty"||k==="rate"||k==="total")&&String(v).trim().startsWith("-")) return;
    const its=[...form.items];
    its[i]={...its[i],[k]:v};
    if(k==="qty"||k==="rate"||k==="total"){
      its[i]._t=_poTouch(its[i]._t,k);
      its[i]=solvePOLine(its[i]);
    }
    if(k==="desc"){
      const m=matLib.find(x=>(x.name||"").trim().toLowerCase()===String(v||"").trim().toLowerCase());
      if(m){
        // MR se bani line ki unit MR wali hi rehti hai (D) — Library wali nahi.
        if(m.unit && !its[i].linked_mr_id) its[i].unit=m.unit;
        if(m.hsn_code && !its[i].hsn) its[i].hsn=m.hsn_code;
      }
    }
    setForm(p=>({...p,items:its}));
    if(k==="desc" && v && !its[i].rate){
      api.get(`/warehouse/last-rate?name=${encodeURIComponent(v)}`).then(r=>{
        if(r.success && Number(r.data?.rate)>0){
          // Auto-filled rate is a suggestion, not a user touch — re-solve so
          // total updates but the touch order (user's fixed fields) stays.
          setForm(p=>({...p,items:p.items.map((row,j)=>j===i&&!Number(row.rate)?solvePOLine({...row,rate:String(r.data.rate)}):row)}));
        }
      }).catch(()=>{});
    }
  };
  // Click-to-pick: focusing Qty/Rate marks it as the field a Total
  // adjustment will change (amber highlight). No recompute on pick.
  const pickItem=(i,f)=>setForm(p=>({...p,items:p.items.map((row,j)=>j!==i||row._pick===f?row:{...row,_pick:f})}));
  const addItem=()=>{
    const newIdx = form.items.length;
    setForm(p=>({...p,items:[...p.items,{desc:"",hsn:"",qty:"",unit:"",rate:"",total:"",_t:[],_d:"total"}]}));
    setPendingFocus(newIdx);
  };
  const removeItem=(i)=>{if(form.items.length===1)return;const its=[...form.items];its.splice(i,1);setForm(p=>({...p,items:its}));};
  // Entered/derived line totals are authoritative (solver) — not qty×rate.
  const total=form.items.reduce((s,it)=>s+(Number(it.total)||0),0);

  // Project picker handler (only used when no prefillItems)
  const handleProjectChange=(v)=>{
    const d=destPick(v,dbProjects,dbStores);
    upd("projectId",v);
    upd("project",d.name||v);
    if(!form.deliverySite||form.deliverySite===autoSite||form.deliverySite===form.project){
      upd("deliverySite",d.site||"");
    }
  };
  const poStoreId=storeIdOf(form.projectId);

  return(
    <Modal onClose={onClose} width={680}>
      <MHead title={isEdit?`Edit PO ${editPo?.poNum||""}`:t("procurement.create_purchase_order")}
        sub={isEdit?`${editPo?.approval==="Revision"?"Revision requested — change & resubmit":"Edit PO details"}`:(fromMR?`Direct PO · ${autoProjectName}`:t("procurement.direct_po_vendor_library_material_library"))}
        onClose={onClose}/>
      <MBody>
        {/* ── Top-right: Add new material vendor to Library ───────── */}
        {/* Naya vendor = nayi party (POST /finance/parties) — Party YA Finance YA Library ka CREATE (5 Oct 2026) */}
        {canAny(["Party","Finance","Library"], "create") && <div style={{display:"flex",justifyContent:"flex-end",marginBottom:8}}>
          <button onClick={()=>{ setShowAddVendor(s=>!s); if(!showAddVendor) setNewVendor({name:"",phone:"",city:""}); }}
            style={{display:"flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:7,background:T.purL,border:`1.5px solid ${T.purM}`,color:T.pur,fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}
            onMouseEnter={e=>e.currentTarget.style.background=T.purM+"66"}
            onMouseLeave={e=>e.currentTarget.style.background=T.purL}>
            <IcAdd size={12} color={T.pur}/> {showAddVendor?t("common.cancel"):t("procurement.add_new_material_vendor_to_library")}
          </button>
        </div>}
        {showAddVendor&&(
          <div style={{padding:"11px 12px",background:T.purL,border:`1.5px solid ${T.purM}`,borderRadius:8,marginBottom:11}}>
            <div style={{fontSize:11,fontWeight:700,color:T.pur,marginBottom:8,letterSpacing:".3px"}}>{t("procurement.add_new_material_vendor_to_library_2")}</div>
            <div style={{display:"grid",gridTemplateColumns:"2.5fr 110px 110px auto",gap:7,alignItems:"center"}}>
              <input value={newVendor.name} onChange={e=>setNewVendor(p=>({...p,name:e.target.value}))} placeholder={t("procurement.vendor_name_2")} autoFocus
                style={{padding:"7px 10px",borderRadius:6,border:`1.5px solid ${T.purM}`,fontSize:12.5,color:T.t1,background:"white",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
              <input value={newVendor.phone} onChange={e=>setNewVendor(p=>({...p,phone:e.target.value}))} placeholder={t("common.phone")}
                style={{padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.purM}`,fontSize:12,color:T.t1,background:"white",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
              <input value={newVendor.city} onChange={e=>setNewVendor(p=>({...p,city:e.target.value}))} placeholder={t("common.city")}
                style={{padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.purM}`,fontSize:12,color:T.t1,background:"white",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
              <button onClick={saveNewVendor} disabled={!newVendor.name.trim()||savingVendor}
                style={{padding:"7px 14px",borderRadius:6,background:newVendor.name.trim()?T.pur:T.b1,color:newVendor.name.trim()?"white":T.t4,border:"none",fontSize:12,fontWeight:700,cursor:newVendor.name.trim()?"pointer":"not-allowed",fontFamily:"inherit",whiteSpace:"nowrap"}}>
                {savingVendor?"...":t("common.save")}
              </button>
            </div>
            <div style={{fontSize:10,color:T.pur,marginTop:6,opacity:.75}}>{t("procurement.save_par_vendor_field_me_auto")}</div>
          </div>
        )}

        {/* ── Section 1: Vendor + Project ─────────────────────────── */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
          <Fld label={t("common.vendor_2")}>
            <LibrarySelect type="supplier" value={form.vendor}
              onChange={v=>upd("vendor",v||"")}
              placeholder={t("procurement.vendor_library_se_pick")}
              hideAddNew/>
          </Fld>
          <Fld label={t("procurement.project_or_store_req")}>
            {fromMR
              ? <div style={{padding:"8px 11px",borderRadius:7,border:`1.5px solid ${T.grnM}`,background:T.grnL,fontSize:12.5,color:T.grn,fontWeight:600,display:"flex",alignItems:"center",gap:6,height:36,boxSizing:"border-box"}}>
                  <span style={{fontSize:11,opacity:.7}}>🔒</span>
                  <span>{autoProjectName}</span>
                  <span style={{fontSize:10,fontWeight:500,color:T.grn,opacity:.7,marginLeft:"auto"}}>{t("procurement.from_mr")}</span>
                </div>
              : <SearchSelect value={form.projectId}
                  options={destOptions(dbProjects,dbStores)}
                  onChange={handleProjectChange} placeholder={t("procurement.select_project_or_store")}/>
            }
          </Fld>
        </div>

        {/* ── Section 2: Delivery Site + Expected Delivery ───────── */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:16}}>
          <Fld label={<>{t("procurement.delivery_site")} <span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500,marginLeft:4}}>{t("procurement.auto_filled")}</span></>}>
            <Inp value={form.deliverySite} onChange={e=>upd("deliverySite",e.target.value)} placeholder={t("procurement.delivery_site_name")}/>
          </Fld>
          <Fld label={t("common.expected_delivery")}>
            <Inp type="date" value={form.delivery} onChange={e=>upd("delivery",e.target.value)}/>
          </Fld>
        </div>

        {/* ── Section 2b: Receiving persons ─────────────────────────
            PO par site ka pata to hota hai, par gaadi pahunchne par driver
            kise call kare — wo yahan se jaata hai. Multi-site PO me team
            har line ke project ki milti hai. */}
        <div style={{marginBottom:16}}>
          <Fld label={t("procurement.receiving_person")} required>
            <div style={{fontSize:10.5,color:T.t4,marginBottom:6,lineHeight:1.45}}>
             {t("procurement.maal_site_par_aane_par_vendor")}
            </div>
            <ReceivingContacts theme={T} value={contacts} onChange={setContacts}
              projectIds={[poStoreId?null:form.projectId,...form.items.map(it=>it.project_id)].filter(Boolean)}
              warehouseIds={[poStoreId,...form.items.map(it=>it.store_warehouse_id||it.asset_warehouse_id)].filter(Boolean)}/>
            {poStoreId&&<div style={{fontSize:10.5,color:T.blu,marginTop:6,lineHeight:1.45}}>{t("procurement.store_po_note")}</div>}
          </Fld>
        </div>

        {/* ── Section 3: Items ──────────────────────────────────────── */}
        <div style={{padding:"11px 13px",background:T.surfaceB,borderRadius:9,border:`1px solid ${T.b1}`,marginBottom:12}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:9}}>
            <div>
              <div style={{fontSize:11,fontWeight:700,color:T.t2,textTransform:"uppercase",letterSpacing:".5px"}}>{t("common.items")}</div>
              <div style={{fontSize:10.5,color:T.t4,marginTop:1}}>{t("unit.lib_default_hint")}</div>
            </div>
            <button onClick={()=>{ setShowAddMat(s=>!s); if(!showAddMat) setNewMat({name:"",unit:"",hsn:""}); }}
              style={{display:"flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:7,background:showAddMat?T.purL:T.purL,border:`1.5px solid ${T.purM}`,color:T.pur,fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}
              onMouseEnter={e=>e.currentTarget.style.background=T.purM+"66"}
              onMouseLeave={e=>e.currentTarget.style.background=T.purL}>
              <IcAdd size={12} color={T.pur}/> {showAddMat?t("common.cancel"):t("procurement.add_new_material_to_library")}
            </button>
          </div>

          {/* Inline Add-new-material form */}
          {showAddMat&&(
            <div style={{padding:"11px 12px",background:T.purL,border:`1.5px solid ${T.purM}`,borderRadius:8,marginBottom:10}}>
              <div style={{fontSize:11,fontWeight:700,color:T.pur,marginBottom:8,letterSpacing:".3px"}}>{t("procurement.add_new_material_to_library_2")}</div>
              <div style={{display:"grid",gridTemplateColumns:"2.5fr 90px 110px auto",gap:7,alignItems:"center"}}>
                <input value={newMat.name} onChange={e=>setNewMat(p=>({...p,name:e.target.value}))} placeholder={t("common.material_name")} autoFocus
                  style={{padding:"7px 10px",borderRadius:6,border:`1.5px solid ${T.purM}`,fontSize:12.5,color:T.t1,background:"white",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
                <PickSelect value={newMat.unit} onChange={e=>setNewMat(p=>({...p,unit:e.target.value}))}
                  style={{width:"100%",padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.purM}`,fontSize:12,color:T.t1,background:"white",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}>
                  <option value="">{t("common.unit")}</option>
                  {unitOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                </PickSelect>
                <input value={newMat.hsn} onChange={e=>setNewMat(p=>({...p,hsn:e.target.value}))} placeholder={t("procurement.hsn_optional")}
                  style={{padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.purM}`,fontSize:12,color:T.t1,background:"white",outline:"none",fontFamily:"inherit",boxSizing:"border-box"}}/>
                <button onClick={saveNewMaterial} disabled={!newMat.name.trim()||savingMat}
                  style={{padding:"7px 14px",borderRadius:6,background:newMat.name.trim()?T.pur:T.b1,color:newMat.name.trim()?"white":T.t4,border:"none",fontSize:12,fontWeight:700,cursor:newMat.name.trim()?"pointer":"not-allowed",fontFamily:"inherit",whiteSpace:"nowrap"}}>
                  {savingMat?"...":t("common.save")}
                </button>
              </div>
              <div style={{fontSize:10,color:T.pur,marginTop:6,opacity:.75}}>{t("procurement.save_par_item_rows_me_bhi")}</div>
            </div>
          )}

          {/* Header */}
          <div style={{display:"grid",gridTemplateColumns:"2.2fr 80px 70px 80px 80px 90px 28px",gap:7,padding:"6px 8px",background:T.sb,borderRadius:6,marginBottom:5}}>
            {["Material (Library)","HSN","Qty","Unit","Rate ₹","Total ₹",""].map((h,i)=>(
              <span key={i} style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,0.55)",textTransform:"uppercase",letterSpacing:".4px",textAlign:i>=2&&i<=5?"left":"left"}}>{h}</span>
            ))}
          </div>

          {/* Rows */}
          {form.items.map((it,i)=>{
            // Bug 1 (10 Oct 2026, D): pehle naam bharte hi 🔒 Library ki unit
            // dikhti thi par save line ki unit hoti thi — MR "Bags" ki, screen
            // "🔒 MT", PO "Bags". Ab: MR se bani line ki unit MR wali hi (band,
            // "MR ki unit" — server bhi alag unit par PO_UNIT_NE_MR deta hai);
            // baaki line par Library → Units ki list, default Library unit.
            const fromMrLine = !!it.linked_mr_id;
            return (
              <div key={i} style={{display:"grid",gridTemplateColumns:"2.2fr 80px 70px 80px 80px 90px 28px",gap:7,padding:"6px 8px",alignItems:"center",borderBottom:i<form.items.length-1?`1px dashed ${T.b1}`:"none"}}>
                <LibrarySelect type="material" value={it.desc}
                  inputRef={el=>{ if(el) matRefs.current[i]=el; }}
                  onChange={v=>updItem(i,"desc",v||"")}
                  placeholder={t("procurement.pick_material")}
                  compact hideAddNew/>
                <input value={it.hsn} onChange={e=>updItem(i,"hsn",e.target.value)} placeholder="HSN"
                  style={{padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
                  onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
                <input type="number" min="0" value={it.qty} onChange={e=>updItem(i,"qty",e.target.value)} placeholder={t("common.qty")}
                  title={it._d==="qty"?t("finance.auto_total_rate_type_karke_fix"):(it._pick==="qty"?t("finance.selected_total_adjust_karoge_to_qty"):undefined)}
                  style={{padding:"7px 9px",borderRadius:6,border:`1.5px ${it._d==="qty"?"dashed":"solid"} ${T.b1}`,fontSize:12,color:it._d==="qty"?T.t2:T.t1,background:it._d==="qty"?T.surfaceB:(it._pick==="qty"?T.ambL:T.surface),boxShadow:it._pick==="qty"&&it._d!=="qty"?`inset 0 0 0 1.5px ${T.amb}`:"none",outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
                  onFocus={e=>{e.target.style.borderColor=T.blu;pickItem(i,"qty");}} onBlur={e=>e.target.style.borderColor=T.b1}/>
                {fromMrLine
                  ? <div title={t("unit.mr_unit")}
                      style={{padding:"7px 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surfaceB,fontFamily:"inherit",fontWeight:700,display:"flex",alignItems:"center",gap:5,justifyContent:"center",cursor:"not-allowed",boxSizing:"border-box"}}>
                      <span style={{fontSize:9,opacity:.55}}>🔒</span>{it.unit||"—"}
                    </div>
                  : <SearchSelect value={it.unit} options={withUnit(unitOpts,it.unit)} compact onChange={v=>updItem(i,"unit",v)} placeholder={t("common.unit")}/>
                }
                <input type="number" min="0" value={it.rate} onChange={e=>updItem(i,"rate",e.target.value)} placeholder={t("common.rate")}
                  title={it._d==="rate"?t("finance.auto_total_qty"):(it._pick==="rate"?t("finance.selected_total_adjust_karoge_to_rate"):undefined)}
                  style={{padding:"7px 9px",borderRadius:6,border:`1.5px ${it._d==="rate"?"dashed":"solid"} ${T.b1}`,fontSize:12,color:it._d==="rate"?T.t2:T.t1,background:it._d==="rate"?T.surfaceB:(it._pick==="rate"?T.ambL:T.surface),boxShadow:it._pick==="rate"&&it._d!=="rate"?`inset 0 0 0 1.5px ${T.amb}`:"none",outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
                  onFocus={e=>{e.target.style.borderColor=T.blu;pickItem(i,"rate");}} onBlur={e=>e.target.style.borderColor=T.b1}/>
                <input type="number" min="0" value={it.total} onChange={e=>updItem(i,"total",e.target.value)} placeholder={t("common.total")}
                  title={it._d==="total"?t("finance.auto_qty_rate_final_total_yahin"):t("procurement.entered_total")}
                  style={{padding:"7px 9px",borderRadius:6,border:`1.5px ${it._d==="total"?"dashed":"solid"} ${it._d==="total"?T.b1:T.bluM}`,fontSize:12,fontWeight:700,color:Number(it.total)>0?T.blu:T.t4,background:it._d==="total"?T.surfaceB:T.bluL,textAlign:"right",outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}
                  onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=it._d==="total"?T.b1:T.bluM}/>
                <button onClick={()=>removeItem(i)} disabled={form.items.length===1}
                  title={form.items.length===1?t("procurement.at_least_one_item_required"):t("procurement.remove_row")}
                  style={{width:26,height:26,borderRadius:6,background:form.items.length===1?"transparent":T.redL,border:`1px solid ${form.items.length===1?T.b1:T.redM}`,cursor:form.items.length===1?"not-allowed":"pointer",display:"flex",alignItems:"center",justifyContent:"center",opacity:form.items.length===1?.4:1}}>
                  <IcX size={12} color={T.red}/>
                </button>
              </div>
            );
          })}

          {/* Add row — below items list, full-width tab-friendly */}
          <button onClick={addItem}
            style={{marginTop:9,width:"100%",padding:"9px 12px",borderRadius:7,background:"transparent",border:`1.5px dashed ${T.bluM}`,color:T.blu,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:6,transition:"all .12s"}}
            onMouseEnter={e=>{e.currentTarget.style.background=T.bluL;e.currentTarget.style.borderStyle="solid";}}
            onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.borderStyle="dashed";}}>
            <IcAdd size={13} color={T.blu}/> {t("procurement.add_row")}
          </button>
        </div>

        {/* ── Total chip ─────────────────────────────────────────── */}
        {total>0&&(
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 14px",background:`linear-gradient(90deg, ${T.bluL} 0%, ${T.surface} 100%)`,borderRadius:9,border:`1.5px solid ${T.bluM}`,marginBottom:12}}>
            <div>
              <div style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px"}}>{t("procurement.po_total")}</div>
              <div style={{fontSize:10.5,color:T.t3,marginTop:1}}>{t("procurement.form_items_priced", { form: form.items.filter(it=>Number(it.qty)>0&&Number(it.rate)>0).length })}</div>
            </div>
            <div style={{fontSize:18,fontWeight:800,color:T.blu,letterSpacing:"-0.3px"}}>
              ₹{total.toLocaleString("en-IN")}
            </div>
          </div>
        )}

        {/* ── Section 4: Notes ─────────────────────────────────────── */}
        <Fld label={<>{t("common.notes")} <span style={{textTransform:"none",letterSpacing:0,color:T.t4,fontWeight:500,marginLeft:4}}>{t("procurement.optional_2")}</span></>}>
          <textarea value={form.notes} onChange={e=>upd("notes",e.target.value)} rows={2}
            placeholder={t("procurement.special_instructions_delivery_preferences")}
            style={{width:"100%",padding:"9px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical",lineHeight:1.45}}
            onFocus={e=>e.target.style.borderColor=T.blu}
            onBlur={e=>e.target.style.borderColor=T.b1}/>
        </Fld>
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={async()=>{
          if(!form.vendor||!form.project||!hasReceivingContact(contacts))return;
          // Kharid ki line par qty 0/minus ya rate minus ho to PO ka total ulta
          // ho jaata tha (server bhi ab yahi rokta hai).
          const badLine=form.items.filter(it=>it.desc).find(it=>!(Number(it.qty)>0)||Number(it.rate)<0);
          if(badLine){ window.alert(t("procurement.po_line_qty_positive",{item:badLine.desc})); return; }
          // Hard guard — prevents double-fire even before re-render
          if(submittingRef.current) return;
          submittingRef.current = true;
          setSubmitting(true);
          const newPO={
            id: isEdit ? editPo.id : "PO-new",
            editPoId: isEdit ? editPo.id : null,
            date:"Today",
            vendor:form.vendor,
            project:form.project,
            projectId:poStoreId?"":form.projectId,
            storeId:poStoreId,
            deliverySite:form.deliverySite||form.project,
            poStatus:"Open",approval:"Draft",amount:total,
            items:form.items.filter(it=>it.desc).map(it=>({
              desc:it.desc,hsn:it.hsn||"—",
              qty:Number(it.qty)||0,unit:it.unit,
              rate:Number(it.rate)||0,
              // Solver total is authoritative — qty×rounded-rate can drift
              // by paise when rate was derived from a fixed total.
              amount:Number(it.total)||((Number(it.qty)||0)*(Number(it.rate)||0)),
              // Line ki MR aur project (10 Oct 2026, D) — pehle yahan gir jaate
              // the, to save me linked_mr_id hamesha null jaata aur server naam
              // milaa kar MR dhoondhta tha.
              linked_mr_id:it.linked_mr_id||null,
              project_id:it.project_id||null,
              project_name:it.project_name||"",
              delivery_site:it.delivery_site||"",
            })),
            linkedMR:"—",delivery:form.delivery||"TBD",
            notes:form.notes||"",
            receivingContacts:contacts,
          };
          try {
            const r = await onSave(newPO);
            // Server ne line ki unit MR ki unit se alag paayi (PO_UNIT_NE_MR): us line ki unit
            // MR wali kar do taaki agli Save chale. Line pehle linked_mr_id se, warna naam se
            // (10 Oct 2026, D review).
            const fx = r && r.unitFix;
            if (fx && fx.mr_unit) {
              setForm(p=>{
                const nm=(x)=>String(x||"").trim().toLowerCase();
                let k=p.items.findIndex(it=>it.linked_mr_id && String(it.linked_mr_id)===String(fx.mr_id));
                if(k<0) k=p.items.findIndex(it=>nm(it.desc)===nm(fx.item));
                return k<0 ? p : {...p,items:p.items.map((it,j)=>j===k?{...it,unit:fx.mr_unit}:it)};
              });
            }
          }
          finally { submittingRef.current = false; setSubmitting(false); }
        }} disabled={!form.vendor||!form.project||!hasReceivingContact(contacts)||submitting} color={T.blu} full icon={<IcPO size={14} color="white"/>}>{submitting?(isEdit?t("common.saving_2"):t("common.creating")):(isEdit?t("procurement.save_resubmit"):t("procurement.create_po_draft"))}</Btn>
      </MFoot>
    </Modal>
  );
}

// ── SHARE MODAL ───────────────────────────────────────────────────────
// ── SEND TO VENDOR MODAL ─────────────────────────────────────────────
// PO ko vendor tak bhejne ke options (PDF / WhatsApp / Email / Copy)
// Confirm karne par PO order_status='Ordered' ban jata hai
function SendToVendorModal({po,onClose,onSent,srcMr,vendorPhone:vPhone=""}){
  const [copied,setCopied]=useState(false);
  const [sending,setSending]=useState(false);
  const [sentVia,setSentVia]=useState(null);
  const sendingRef = useRef(false);
  // (2 Oct 2026) Pehle message ke aakhir me "View/confirm: gbuildcon.in/po-view/<id>"
  // jaata tha — wo page kisi repo me hai hi nahi (purana domain), to vendor ko
  // har PO par toota link milta tha. Link hata diya; "Copy Link" ki jagah ab
  // poora message copy hota hai (kisi bhi app me paste karo).
  // Line ki MR par maang ki photo / asset ka spec ho to line ke neeche — WhatsApp
  // aur Email dono isi message se bante hain (Prafull, 2 Oct 2026: "PO mail pe bhi").
  const srcOf = (it) => (srcMr && it.linked_mr_id ? srcMr(it.linked_mr_id) : null);
  // Lines alag-alag jagah ki hon (multi-site / order split) to har line ke neeche
  // uski jagah — vendor ki gadi kahan utre, wo message me hi dikhe.
  const lineSite = (it) => String(it.delivery_site || it.project_name || "").trim();
  const sites = [...new Set((po.items||[]).map(lineSite).filter(Boolean))];
  const multiSite = sites.length > 1;
  const deliveryTxt = multiSite ? sites.join(" · ") : (po.deliverySite||po.project);
  const itemSummary = (po.items||[]).map(it=>[
    `${it.desc||"Item"} - ${it.qty}${it.unit?` ${it.unit}`:""} @ ₹${it.rate}`,
    ...(multiSite && lineSite(it) ? [`   📍 ${lineSite(it)}`] : []),
    ...vendorLines(it.desc||"", srcOf(it), "   "),
  ].join("\n")).join("\n");
  const reqPhotoN = (po.items||[]).reduce((n,it)=>{ const m=srcOf(it); return n+(m?photoList(m.photo_urls).length:0); },0);
  // Receiving contacts message me isliye ki vendor ka driver site pahunch kar
  // seedha call kar sake — yahi is poore feature ka asli output hai.
  const waMsg = `*Purchase Order ${po.poNum||"PO-"+po.id}*\nFrom: ${companyName()}\nProject: ${po.project}\nDelivery: ${deliveryTxt}\nExp Date: ${po.delivery||"TBD"}\n${contactsText(po.receivingContacts)}\nItems:\n${itemSummary}\n\nTotal: ₹${(po.amount||0).toLocaleString("en-IN")}`;
  const emailSubj = `Purchase Order ${po.poNum||"PO-"+po.id} — ${companyName()}`;
  const emailBody = waMsg.replace(/\*/g,"");

  const open = (url, via) => { window.open(url, "_blank", "noopener"); setSentVia(via); };
  const copyMsg = () => { navigator.clipboard?.writeText(emailBody); setCopied(true); setSentVia("copy_link"); setTimeout(()=>setCopied(false),1800); };

  const markSent = async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      const r = await api.patch(`/procurement/pos/${po.id}/mark-ordered`, { sent_via: sentVia || "manual" });
      if (r.success) { onSent?.(); onClose(); }
      else alert(r.message || "Mark as sent failed");
    } catch(e) { alert(e.message); }
    sendingRef.current = false;
    setSending(false);
  };

  const channels = [
    {label:t("common.whatsapp"),  via:"whatsapp", c:"#25D366", bg:"#E8FDF1", Icon:IcWA,
      action:()=>open(waUrl(waMsg,vPhone),"whatsapp")},
    {label:t("common.email"),     via:"email",    c:T.blu, bg:T.bluL, Icon:IcMail,
      action:()=>open(`mailto:?subject=${encodeURIComponent(emailSubj)}&body=${encodeURIComponent(emailBody)}`,"email")},
    {label:t("procurement.print_pdf"), via:"pdf",      c:T.pur, bg:T.purL, Icon:IcShare,
      action:()=>{ window.print(); setSentVia("pdf"); }},
    {label:copied?t("procurement.message_copied"):t("procurement.copy_message"), via:"copy_link", c:T.slt, bg:T.sltL, Icon:IcCopy, action:copyMsg},
  ];

  return(
    <Modal onClose={onClose} width={460}>
      <MHead title={t("procurement.send_po_to_vendor")} sub={`${po.poNum||"PO-"+po.id} · ${po.vendor||"Vendor"}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,padding:"9px 12px",marginBottom:12,fontSize:11.5,color:T.blu,lineHeight:1.5}}>
         {t("procurement.po_ko_whatsapp_email_pdf_se")} <b>{t("procurement.mark_as_sent")}</b> {t("procurement.click_karo_po_order_stage_me")}
        </div>
        {/* PO summary card */}
        <div style={{background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:8,padding:"10px 12px",marginBottom:12}}>
          <div style={{fontSize:11,color:T.t4,fontWeight:600,marginBottom:3}}>VENDOR</div>
          <div style={{fontSize:13,fontWeight:700,color:T.t1,marginBottom:8}}>{po.vendor||"—"}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,fontSize:11}}>
            <div><span style={{color:T.t4}}>{t("procurement.items")} </span><b style={{color:T.t1}}>{(po.items||[]).length}</b></div>
            <div><span style={{color:T.t4}}>{t("common.total_2")} </span><b style={{color:T.t1}}>₹{(po.amount||0).toLocaleString("en-IN")}</b></div>
            <div style={{gridColumn:"1 / 3"}}><span style={{color:T.t4}}>{t("procurement.delivery")} </span><b style={{color:T.t1}}>{deliveryTxt}</b> · <span style={{color:T.t4}}>by</span> <b style={{color:T.t1}}>{po.delivery||"TBD"}</b></div>
            {reqPhotoN>0&&(
              <div style={{gridColumn:"1 / 3",color:T.t3}}>{t("procurement.maang_ki_photo_saath_jaayegi",{n:reqPhotoN})}</div>
            )}
            <div style={{gridColumn:"1 / 3"}}>
              <span style={{color:T.t4}}>{t("procurement.receiving")} </span>
              {(po.receivingContacts||[]).length
                ? <b style={{color:T.t1}}>{(po.receivingContacts||[]).map(c=>`${c.name} (${c.phone})`).join(", ")}</b>
                : <span style={{color:T.amb}}>{t("procurement.koi_contact_nahi_edit_karke_jodo")}</span>}
            </div>
          </div>
        </div>
        {/* Channel buttons */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12}}>
          {channels.map((c,i)=>{
            const isSelected = sentVia===c.via;
            return(
              <button key={i} onClick={c.action}
                style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,padding:"10px 12px",borderRadius:7,background:isSelected?c.c:c.bg,border:`1.5px solid ${c.c}`,color:isSelected?"white":c.c,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                <c.Icon size={13} color={isSelected?"white":c.c}/> {c.label}
              </button>
            );
          })}
        </div>
        {sentVia&&(
          <div style={{padding:"7px 11px",background:T.grnL,border:`1px solid ${T.grnM}`,borderRadius:6,fontSize:11.5,color:T.grn,marginBottom:10}}>
           {t("procurement.sent_via")} <b>{channels.find(c=>c.via===sentVia)?.label}</b> {t("procurement.ab_mark_as_sent_click_karo")}
          </div>
        )}
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={markSent} disabled={sending} color={T.grn} full icon={<IcApprv size={14} color="white"/>}>
          {sending?t("procurement.marking"):t("procurement.mark_as_sent_order_stage")}
        </Btn>
      </MFoot>
    </Modal>
  );
}

// ── ORDER SPLIT (11 Oct 2026) ─────────────────────────────────────────
// Order ka hissa doosre project / store ko — PO ki line (POST /procurement/pos/:id/split)
// ya manual order ki MR (POST /procurement/mrs/:id/split, 12 Oct 2026).
// Pehli row = abhi ki jagah; nayi row ki qty bharte hi pehli row apne aap
// ghat-ti hai (pehli = kul − baaki). Pehli row 0 tak ja sakti hai (kuch aaya na
// ho) = poora order nayi jagah ("Jagah badlo"); aaya ho to usse kam nahi.
// Save tabhi jab jod = kul, nayi row ki qty 0 se zyada, koi jagah do baar nahi.
// Asset ki kharid sirf store me receive hoti hai — wahan sirf store. Server
// yahi sab dobara jaanchta hai. PO ka total wahi — dobara approval nahi.
const poCanSplit=(p)=>p.approval==="Approved"&&p.poStatus==="Open"&&p.orderStatus!=="Received";
const splitR3=(n)=>Math.round((Number(n)||0)*1000)/1000;
const splitDest=(k)=>k.startsWith("w:")?{warehouse_id:Number(k.slice(2))}:{project_id:Number(k.slice(2))};
// Store "chunne" wali list (?scope=all) — store ka access na ho tab bhi wahan maal bheja ja sakta hai
function useSplitStores(){
  const [stores,setStores]=useState([]);
  useEffect(()=>{
    let alive=true;
    api.get("/warehouse/warehouses?scope=all")
      .then(r=>{ if(alive&&r?.success&&Array.isArray(r.data)) setStores(r.data.filter(w=>Number(w.is_active)!==0)); })
      .catch(()=>{});
    return ()=>{ alive=false; };
  },[]);
  return stores;
}
// Kaante par tuli khadi gadi (GRN baaki) — utna maal pehli row me rehna zaroori
// (server bhi rokta hai: SPLIT_OPEN_TRUCK). q = "po_item_id=12" / "mr_id=8".
function useSplitTrucks(q){
  const [trk,setTrk]=useState({n:0,qty:0});
  useEffect(()=>{
    let alive=true;
    setTrk({n:0,qty:0});
    if(q) api.get("/procurement/split-trucks?"+q)
      .then(r=>{ if(alive&&r?.success&&r.data) setTrk({n:(r.data.trucks||[]).length,qty:Number(r.data.open_qty)||0}); })
      .catch(()=>{});
    return ()=>{ alive=false; };
  },[q]);
  return trk;
}
// Rows ki haalat ek jagah — dono modal isi se Save band / chalu karte hain
const splitStateOf=({total,recv,origKey,first,rows,withContacts})=>{
  const firstQty=parseFloat(first)||0;
  const sum=splitR3(firstQty+rows.reduce((s,r)=>s+(parseFloat(r.qty)||0),0));
  const keys=[origKey,...rows.map(r=>r.key)].filter(Boolean);
  const dup=keys.length!==new Set(keys).size;
  const belowRecv=firstQty<recv-0.001;
  const allPos=firstQty>=0&&rows.every(r=>(parseFloat(r.qty)||0)>0);
  const allDest=rows.every(r=>r.key);
  const contactsOk=!withContacts||rows.every(r=>hasReceivingContact(r.contacts));
  const match=Math.abs(sum-total)<=0.001;
  const destChange=firstQty<=0.0005&&rows.length>0;
  const ok=rows.length>0&&allPos&&allDest&&!dup&&!belowRecv&&match&&contactsOk;
  return {firstQty,sum,keys,dup,belowRecv,match,destChange,contactsOk,ok};
};

// Rows ka UI — pehli row (abhi ki jagah), nayi rows, "+ Aur jagah", jod.
// withContacts (manual order): har nayi row ke neeche receiving person (asli
// order ke contacts pehle se bhare, badal sakte ho).
function SplitRows({total,unit,recv,trk,origName,first,setFirst,rows,setRows,st,opts,storeOnly,withContacts,contactsDefault,onTouch}){
  const floor=splitR3(recv+(trk&&trk.n?trk.qty:0));
  const restOf=(list)=>splitR3(total-list.reduce((s,r)=>s+(parseFloat(r.qty)||0),0));
  const setRow=(i,patch)=>{
    const next=rows.map((r,j)=>j===i?{...r,...patch}:r);
    setRows(next); onTouch();
    if("qty" in patch) setFirst(String(Math.max(0,restOf(next))));
  };
  const addRow=()=>{ setRows([...rows,{key:"",qty:"",contacts:(contactsDefault||[]).map(c=>({...c}))}]); onTouch(); };
  const removeRow=(i)=>{ const next=rows.filter((_,j)=>j!==i); setRows(next); setFirst(String(Math.max(0,restOf(next)))); onTouch(); };
  const qtyInp={width:"100%",padding:"8px 10px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",textAlign:"right"};
  const destBox={padding:"8px 11px",borderRadius:7,border:`1px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t1,fontWeight:600,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"};
  return(<>
    {storeOnly&&<div style={{fontSize:11,color:T.t3,marginBottom:8}}>{t("procurement.split_asset_store_only")}</div>}
    {/* Row 1 — abhi ki jagah */}
    <div style={{display:"grid",gridTemplateColumns:"1fr 110px 28px",gap:6,alignItems:"center",marginBottom:4}}>
      <div style={destBox} title={origName}>{origName} <span style={{fontSize:10,fontWeight:500,color:T.t4}}>· {t("procurement.split_current")}</span></div>
      <input type="number" min={floor||0} value={first} onChange={e=>{setFirst(e.target.value);onTouch();}} style={{...qtyInp,borderColor:st.belowRecv?T.red:T.b1}}/>
      <span/>
    </div>
    {trk&&trk.n>0&&(
      <div style={{fontSize:10.5,fontWeight:600,color:st.belowRecv?T.red:T.amb,marginBottom:6}}>{t("procurement.split_open_trucks_hint",{n:trk.n,qty:floor,unit})}</div>
    )}
    {recv>0&&(
      <div style={{fontSize:10.5,color:st.belowRecv?T.red:T.amb,marginBottom:6}}>{t("procurement.split_received",{qty:recv,unit})}</div>
    )}
    {st.destChange&&(
      <div style={{fontSize:11,fontWeight:700,color:T.pur,marginBottom:6}}>{t("procurement.split_dest_change_hint")}</div>
    )}

    {/* Nayi jagah */}
    {rows.map((r,i)=>{
      const taken=new Set(st.keys.filter(k=>k!==r.key));
      const rowDest=r.key?splitDest(r.key):null;
      return(
        <div key={i} style={{marginTop:6,...(withContacts?{padding:8,border:`1px solid ${T.b1}`,borderRadius:8}:{})}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 110px 28px",gap:6,alignItems:"center"}}>
            <Sel value={r.key} onChange={e=>setRow(i,{key:e.target.value})}>
              <option value="">{storeOnly?t("procurement.split_pick_store"):t("procurement.split_pick_dest")}</option>
              {opts.map(g=>g.items.length>0&&(
                <optgroup key={g.grp} label={g.grp}>
                  {g.items.map(o=><option key={o.key} value={o.key} disabled={taken.has(o.key)}>{o.label}</option>)}
                </optgroup>
              ))}
            </Sel>
            <input type="number" min={0} value={r.qty} placeholder="0" onChange={e=>setRow(i,{qty:e.target.value})} style={qtyInp}/>
            <button onClick={()=>removeRow(i)} title={t("procurement.split_remove_row")}
              style={{width:28,height:28,borderRadius:6,border:`1px solid ${T.b1}`,background:T.surface,color:T.t3,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
              <IcX size={12} color={T.t3}/>
            </button>
          </div>
          {withContacts&&(
            <div style={{marginTop:6}}>
              <div style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:4}}>{t("procurement.split_contacts")}</div>
              <ReceivingContacts theme={T} compact value={r.contacts||[]} onChange={v=>setRow(i,{contacts:v})}
                projectIds={rowDest&&rowDest.project_id?[rowDest.project_id]:[]}
                warehouseIds={rowDest&&rowDest.warehouse_id?[rowDest.warehouse_id]:[]}/>
              {!hasReceivingContact(r.contacts)&&<div style={{fontSize:10.5,color:T.red,marginTop:3}}>{t("procurement.split_need_contact")}</div>}
            </div>
          )}
        </div>
      );
    })}
    <button onClick={addRow}
      style={{marginTop:10,display:"inline-flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:6,background:T.bluL,border:`1px dashed ${T.blu}`,color:T.blu,fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
      <IcAdd size={12} color={T.blu}/> {t("procurement.split_add_row")}
    </button>

    <div style={{marginTop:14,padding:"9px 12px",borderRadius:7,fontSize:12,fontWeight:700,
      background:st.match?T.grnL:T.redL,border:`1px solid ${st.match?T.grnM:T.redM}`,color:st.match?T.grn:T.red}}>
      {st.match?t("procurement.split_sum_ok",{sum:st.sum,total,unit}):t("procurement.split_sum_bad",{sum:st.sum,total,unit})}
    </div>
    {st.dup&&<div style={{marginTop:6,fontSize:11.5,color:T.red}}>{t("procurement.split_dup")}</div>}
    {st.belowRecv&&!(trk&&trk.n>0)&&<div style={{marginTop:6,fontSize:11.5,color:T.red}}>{t("procurement.split_below_recv",{qty:floor,unit})}</div>}
  </>);
}

const splitOpts=(dbProjects,stores,storeOnly)=>[
  ...(storeOnly?[]:[{grp:t("procurement.split_group_projects"),items:(dbProjects||[]).map(p=>({key:"p:"+p.id,label:p.name}))}]),
  {grp:t("procurement.split_group_stores"),items:stores.map(w=>({key:"w:"+w.id,label:w.name}))},
];
const splitSaveLbl=(saving,st)=>saving?t("procurement.split_saving"):st.destChange?t("procurement.split_dest_change_save"):t("procurement.split_save");

// "Order split karo" — poora order 2-4 jagah ek saath (28 Oct 2026, Prafull: "kai bar ek order
// aadha aadha 2 3 project me bhejna hota hai"). Pehle ek baar me ek hi line baant-ti thi. Ab
// jagah chuno + % (ya "Barabar baanto") → har line ki qty apne aap; haath se bhi badal sakte ho.
// "Yahin" = bacha hissa (kul − baanta) — aaya / kaante par tuli gadi / MR par aaya se kam nahi
// (GET /pos/:id/split-plan). Yahin 0 = wahi line + MR pehli nayi jagah par khisakti hai.
// Save: POST /pos/:id/split-order (har line par wahi split engine).
const SO_MAX=4;
const soOk=(list,l,i)=>{
  const k=list[i]&&list[i].key;
  if(!k||k===l.orig_key) return false;
  if(l.is_asset&&k.startsWith("p:")) return false;
  return l.floor<l.total-0.0005;
};
const soNum=(v)=>{ const n=parseFloat(v); return Number.isFinite(n)?n:0; };
const soWhy=(l)=>{
  const p={qty:l.floor,unit:l.unit};
  return l.why==="received"?t("procurement.divert_why_received",p)
    :l.why==="truck"?t("procurement.divert_why_truck",p)
    :l.why==="mr_received"?t("procurement.divert_why_mr",p)
    :null;
};
function SplitOrderModal({po,dbProjects,initLineId,onClose,onDone}){
  const stores=useSplitStores();
  const [plan,setPlan]=useState(null);
  const [dests,setDests]=useState([{key:"",pct:"",contacts:[]}]);
  const [cells,setCells]=useState({});     // `${line_id}:${i}` → qty (string)
  const [saving,setSaving]=useState(false);
  const [err,setErr]=useState("");
  useEffect(()=>{
    let alive=true;
    api.get(`/procurement/pos/${po.id}/split-plan`)
      .then(r=>{ if(!alive) return; if(r?.success) setPlan(r.data); else setErr(r?.message||t("procurement.split_failed")); })
      .catch(e=>{ if(alive) setErr(e?.message||t("procurement.split_failed")); });
    return ()=>{ alive=false; };
  },[po.id]);
  const lines=(plan?plan.lines:[]).filter(l=>l.total>0);
  const cellOf=(l,i)=>cells[l.line_id+":"+i]??"";
  const movedOf=(l)=>splitR3(dests.reduce((sum,_,i)=>sum+(soOk(dests,l,i)?soNum(cellOf(l,i)):0),0));
  const hereOf=(l)=>splitR3(l.total-movedOf(l));
  const overOf=(l)=>hereOf(l)<-0.0005;
  const belowOf=(l)=>!overOf(l)&&movedOf(l)>0&&(hereOf(l)<l.floor-0.001||(l.must_keep&&hereOf(l)<=0.0005));
  // % se bharo — kul ka %; "Yahin" aaye / kaante wale se kam ho jaaye to naye hisse utne ghatao
  // share = barabar baantne par seedha 1/n (33.33% se 1.666 jaisa ghisa hua nahi)
  const fillPct=(list,share)=>{
    const next={};
    for(const l of lines){
      const idx=list.map((_,i)=>i).filter(i=>soOk(list,l,i)&&soNum(list[i].pct)>0);
      if(!idx.length) continue;
      let qs=idx.map(i=>splitR3(share!=null?l.total*share:l.total*soNum(list[i].pct)/100));
      const sum=qs.reduce((a,b)=>a+b,0);
      const room=splitR3(l.total-l.floor);
      if(sum>room+0.0005&&sum>0) qs=qs.map(q=>splitR3(q*Math.max(0,room)/sum));
      idx.forEach((i,j)=>{ next[l.line_id+":"+i]=qs[j]>0?String(qs[j]):""; });
    }
    setCells(c=>({...c,...next}));
  };
  const upd=(i,patch,refill)=>{
    const list=dests.map((d,j)=>j===i?{...d,...patch}:d);
    setDests(list); setErr("");
    if(refill) fillPct(list);
  };
  const equal=()=>{
    const n=dests.length+1;
    const list=dests.map(d=>({...d,pct:String(Math.round(10000/n)/100)}));
    setDests(list); setErr(""); fillPct(list,1/n);
  };
  const addDest=()=>{ if(dests.length<SO_MAX) setDests([...dests,{key:"",pct:"",contacts:[]}]); };
  const removeDest=(i)=>{
    if(dests.length<=1) return;
    setDests(dests.filter((_,j)=>j!==i));
    const next={};
    for(const [k,v] of Object.entries(cells)){
      const [lid,ci]=k.split(":"); const c=Number(ci);
      if(c===i) continue;
      next[lid+":"+(c>i?c-1:c)]=v;
    }
    setCells(next);
  };
  const keys=dests.map(d=>d.key).filter(Boolean);
  const dup=keys.length!==new Set(keys).size;
  const taken=(i)=>new Set(dests.filter((_,j)=>j!==i).map(d=>d.key).filter(Boolean));
  const opts=splitOpts(dbProjects,stores,false);
  const nameOf=(k)=>{ for(const g of opts){ const o=g.items.find(x=>x.key===k); if(o) return o.label; } return ""; };
  const anyMove=lines.some(l=>movedOf(l)>0);
  const allPicked=dests.every(d=>d.key);
  const canSave=!!plan&&!plan.blocked&&poCanSplit(po)&&allPicked&&!dup&&anyMove&&!lines.some(l=>overOf(l)||belowOf(l))&&!saving;
  const save=async()=>{
    if(!canSave) return;
    setSaving(true); setErr("");
    const body={
      dests:dests.map(d=>({...splitDest(d.key),receiving_contacts:d.contacts})),
      lines:lines.map(l=>({po_item_id:l.line_id,qtys:dests.map((_,i)=>soOk(dests,l,i)?splitR3(soNum(cellOf(l,i))):0)}))
        .filter(x=>x.qtys.some(q=>q>0)),
    };
    try{
      const res=await api.post(`/procurement/pos/${po.id}/split-order`,body);
      if(res?.success){ onDone(res); return; }
      setErr(res?.message||t("procurement.split_failed"));
    }catch(e){ setErr(e?.message||t("procurement.split_failed")); }
    setSaving(false);
  };
  const qtyInp={width:"100%",padding:"7px 8px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit",textAlign:"right"};
  const gridCols=`minmax(190px,1fr) 92px ${dests.map(()=>"96px").join(" ")}`;
  const hint=!plan?null:!allPicked?t("procurement.so_pick_all"):dup?t("procurement.split_dup"):!anyMove?t("procurement.so_nothing"):null;
  return(
    <Modal onClose={onClose} width={800}>
      <MHead title={t("procurement.split_title")} sub={`${po.poNum||"PO-"+po.id} · ${po.vendor||"—"}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,padding:"9px 12px",marginBottom:12,fontSize:11.5,color:T.blu,lineHeight:1.5}}>
          {t("procurement.so_hint")}
        </div>
        {!poCanSplit(po)||(plan&&plan.blocked)?(
          <div style={{padding:"18px",textAlign:"center",color:T.t3,fontSize:12.5}}>{t("procurement.split_po_not_open",{status:displayPOStatus(po)})}</div>
        ):!plan?(
          <div style={{padding:"18px",textAlign:"center",color:err?T.red:T.t3,fontSize:12.5}}>{err||t("common.loading")}</div>
        ):(<>
          {/* Nayi jagah — 1 se 4 */}
          <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>{t("procurement.so_dests")}</div>
          {dests.map((d,i)=>{
            const dd=d.key?splitDest(d.key):null;
            return(
              <div key={i} style={{border:`1px solid ${T.b1}`,borderRadius:8,padding:8,marginBottom:6}}>
                <div style={{display:"grid",gridTemplateColumns:"64px 1fr 86px 28px",gap:6,alignItems:"center"}}>
                  <span style={{fontSize:11.5,fontWeight:700,color:T.t2}}>{t("procurement.so_dest_n",{n:i+1})}</span>
                  <Sel value={d.key} onChange={e=>upd(i,{key:e.target.value},soNum(d.pct)>0)}>
                    <option value="">{t("procurement.split_pick_dest")}</option>
                    {opts.map(g=>g.items.length>0&&(
                      <optgroup key={g.grp} label={g.grp}>
                        {g.items.map(o=><option key={o.key} value={o.key} disabled={taken(i).has(o.key)}>{o.label}</option>)}
                      </optgroup>
                    ))}
                  </Sel>
                  <div style={{position:"relative"}}>
                    <input type="number" min={0} max={100} value={d.pct} placeholder="0" title={t("procurement.so_pct_title")}
                      onChange={e=>upd(i,{pct:e.target.value},true)} style={{...qtyInp,paddingRight:22}}/>
                    <span style={{position:"absolute",right:9,top:8,fontSize:11.5,color:T.t4,pointerEvents:"none"}}>%</span>
                  </div>
                  <button onClick={()=>removeDest(i)} disabled={dests.length<=1} title={t("procurement.split_remove_row")}
                    style={{width:28,height:28,borderRadius:6,border:`1px solid ${T.b1}`,background:T.surface,color:T.t3,cursor:dests.length<=1?"not-allowed":"pointer",opacity:dests.length<=1?0.4:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
                    <IcX size={12} color={T.t3}/>
                  </button>
                </div>
                <div style={{marginTop:6}}>
                  <div style={{fontSize:10,fontWeight:600,color:T.t4,marginBottom:3}}>{t("procurement.so_contacts")}</div>
                  <ReceivingContacts theme={T} compact value={d.contacts} onChange={v=>upd(i,{contacts:v},false)}
                    projectIds={dd&&dd.project_id?[dd.project_id]:[]} warehouseIds={dd&&dd.warehouse_id?[dd.warehouse_id]:[]}/>
                </div>
              </div>
            );
          })}
          <div style={{display:"flex",gap:8,margin:"4px 0 12px",flexWrap:"wrap"}}>
            {dests.length<SO_MAX&&(
              <button onClick={addDest}
                style={{display:"inline-flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:6,background:T.bluL,border:`1px dashed ${T.blu}`,color:T.blu,fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
                <IcAdd size={12} color={T.blu}/> {t("procurement.split_add_row")}
              </button>
            )}
            <button onClick={equal}
              style={{padding:"6px 12px",borderRadius:6,background:T.surface,border:`1px solid ${T.b1}`,color:T.t1,fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
              {t("procurement.so_equal",{n:dests.length+1})}
            </button>
          </div>

          {/* Har line — Yahin + har jagah ki qty */}
          <div className="gbf-box" style={{border:`1px solid ${T.b1}`,borderRadius:8,overflowX:"auto"}}>
            <div style={{minWidth:300+(dests.length+1)*100}}>
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:gridCols,gap:6,padding:"6px 10px",background:T.surfaceB}}>
                <span style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{t("procurement.so_col_item")}</span>
                <span style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:"right"}}>{t("procurement.so_col_here")}</span>
                {dests.map((d,i)=>(
                  <span key={i} title={nameOf(d.key)} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:"right",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                    {nameOf(d.key)||t("procurement.so_dest_n",{n:i+1})}
                  </span>
                ))}
              </div>
              {lines.map(l=>{
                const full=l.floor>=l.total-0.0005;
                const over=overOf(l), below=belowOf(l);
                const why=soWhy(l);
                return(
                  <div key={l.line_id} style={{display:"grid",gridTemplateColumns:gridCols,gap:6,padding:"7px 10px",borderTop:`1px solid ${T.b1}`,alignItems:"center",
                    background:String(l.line_id)===String(initLineId)?T.bluL:T.surface}}>
                    <div style={{minWidth:0}}>
                      <div title={l.item} style={{fontSize:12,color:T.t1,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.item}</div>
                      <div style={{fontSize:10.5,color:T.t4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={l.orig_name}>{t("procurement.so_total",{qty:l.total,unit:l.unit})} · {l.orig_name}</div>
                      {full?<div style={{fontSize:10.5,color:T.amb,marginTop:1}}>{t("procurement.so_full")}</div>
                        :why?<div style={{fontSize:10.5,color:T.amb,marginTop:1}}>{why}</div>:null}
                      {over&&<div style={{fontSize:10.5,color:T.red,marginTop:1}}>{t("procurement.so_over")}</div>}
                      {below&&<div style={{fontSize:10.5,color:T.red,marginTop:1}}>{l.floor>0?t("procurement.so_below",{qty:l.floor,unit:l.unit}):t("procurement.so_must_keep")}</div>}
                    </div>
                    <span style={{fontSize:12.5,fontWeight:700,color:over||below?T.red:T.t1,textAlign:"right"}}>{`${hereOf(l)} ${l.unit}`}</span>
                    {dests.map((d,i)=>soOk(dests,l,i)?(
                      <input key={i} type="number" min={0} value={cellOf(l,i)} placeholder="0"
                        onChange={e=>{ const v=e.target.value; setCells(c=>({...c,[l.line_id+":"+i]:v})); setErr(""); }}
                        style={{...qtyInp,borderColor:over?T.red:T.b1}}/>
                    ):(
                      <span key={i} title={d.key?t("procurement.so_cell_na"):""} style={{fontSize:12,color:T.t4,textAlign:"right"}}>—</span>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
          {hint&&<div style={{marginTop:8,fontSize:11.5,color:dup?T.red:T.t3}}>{hint}</div>}
          {err&&<div style={{marginTop:8,padding:"8px 11px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,fontSize:11.5,color:T.red}}>{err}</div>}
        </>)}
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={save} disabled={!canSave} color={T.blu} full>{saving?t("procurement.split_saving"):t("procurement.so_save")}</Btn>
      </MFoot>
    </Modal>
  );
}

// "Project badlo (divert)" — poora PO doosre project / store (28 Oct 2026, Prafull: "kai bar
// order divert karna padta hai — wahi kare jisko Procurement me edit permission hai"). Server
// har line par wahi split / jagah badlo chalata hai: jo aa chuka / kaante par hai wo purani
// jagah rehta hai, baaki nayi jagah (line + MR saath). Nayi jagah ka receiving person zaroori
// (PO wala purani site ka hai). Dobara approval nahi.
const divertWhy=(l)=>{
  const p={qty:l.keep,unit:l.unit};
  return l.why==="received"?t("procurement.divert_why_received",p)
    :l.why==="truck"?t("procurement.divert_why_truck",p)
    :l.why==="mr_received"?t("procurement.divert_why_mr",p)
    :l.why==="same"?t("procurement.divert_why_same")
    :l.why==="asset_store_only"?t("procurement.divert_why_asset")
    :null;
};
function DivertPOModal({po,dbProjects,onClose,onDone}){
  const stores=useSplitStores();
  const curKey=po.warehouse_id?"w:"+po.warehouse_id:(po.project_id?"p:"+po.project_id:"");
  const [key,setKey]=useState("");
  const [contacts,setContacts]=useState([]);
  const [reason,setReason]=useState("");
  const [pv,setPv]=useState(null);          // GET divert-preview — har line kitna jayega / rahega
  const [saving,setSaving]=useState(false);
  const [err,setErr]=useState("");
  useEffect(()=>{
    let alive=true;
    setPv(null); setErr("");
    if(!key) return undefined;
    const d=splitDest(key);
    api.get(`/procurement/pos/${po.id}/divert-preview?${d.project_id?"project_id="+d.project_id:"warehouse_id="+d.warehouse_id}`)
      .then(r=>{ if(!alive) return; if(r?.success) setPv(r.data); else setErr(r?.message||t("procurement.divert_failed")); })
      .catch(e=>{ if(alive) setErr(e?.message||t("procurement.divert_failed")); });
    return ()=>{ alive=false; };
  },[key,po.id]);
  const dest=key?splitDest(key):null;
  const opts=splitOpts(dbProjects,stores,false).map(g=>({...g,items:g.items.filter(o=>o.key!==curKey)}));
  const moving=pv?pv.moving:0;
  const canSave=!!key&&!!pv&&!pv.blocked&&moving>0&&hasReceivingContact(contacts)&&!saving;
  const save=async()=>{
    if(!canSave) return;
    setSaving(true); setErr("");
    try{
      const res=await api.post(`/procurement/pos/${po.id}/divert`,{...dest,receiving_contacts:contacts,reason:reason.trim()});
      if(res?.success){ onDone(res); return; }
      setErr(res?.message||t("procurement.divert_failed"));
    }catch(e){ setErr(e?.message||t("procurement.divert_failed")); }
    setSaving(false);
  };
  const cols="1fr 96px 96px";
  return(
    <Modal onClose={onClose} width={560}>
      <MHead title={t("procurement.divert_title")} sub={`${po.poNum||"PO-"+po.id} · ${po.vendor||"—"} · ${t("procurement.divert_from",{from:po.project||"—"})}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,padding:"9px 12px",marginBottom:12,fontSize:11.5,color:T.blu,lineHeight:1.5}}>
          {t("procurement.divert_hint")}
        </div>
        {!poCanSplit(po)?(
          <div style={{padding:"18px",textAlign:"center",color:T.t3,fontSize:12.5}}>{t("procurement.divert_po_not_open",{status:displayPOStatus(po)})}</div>
        ):(<>
          <Fld label={t("procurement.divert_to")} required>
            <Sel value={key} onChange={e=>setKey(e.target.value)}>
              <option value="">{t("procurement.split_pick_dest")}</option>
              {opts.map(g=>g.items.length>0&&(
                <optgroup key={g.grp} label={g.grp}>
                  {g.items.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
                </optgroup>
              ))}
            </Sel>
          </Fld>
          {key&&!pv&&!err&&<div style={{marginTop:10,fontSize:11.5,color:T.t3}}>{t("common.loading")}</div>}
          {pv&&(
            <div className="gbf-box" style={{marginTop:12,border:`1px solid ${T.b1}`,borderRadius:8,overflow:"hidden"}}>
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:cols,gap:6,padding:"6px 10px",background:T.surfaceB}}>
                {[t("procurement.divert_col_item"),t("procurement.divert_col_go"),t("procurement.divert_col_stay")].map((h,i)=>(
                  <span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",textAlign:i?"right":"left"}}>{h}</span>
                ))}
              </div>
              {pv.lines.map(l=>(
                <div key={l.line_id} style={{display:"grid",gridTemplateColumns:cols,gap:6,padding:"7px 10px",borderTop:`1px solid ${T.b1}`,alignItems:"center"}}>
                  <div style={{minWidth:0}}>
                    <div title={l.item} style={{fontSize:12,color:T.t1,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.item}</div>
                    {divertWhy(l)&&<div style={{fontSize:10.5,color:T.amb,marginTop:1}}>{divertWhy(l)}</div>}
                  </div>
                  <span style={{fontSize:12,fontWeight:700,color:l.move>0?T.grn:T.t4,textAlign:"right"}}>{l.move>0?`${l.move} ${l.unit}`:"—"}</span>
                  <span style={{fontSize:12,color:l.keep>0?T.t2:T.t4,textAlign:"right"}}>{l.keep>0?`${l.keep} ${l.unit}`:"—"}</span>
                </div>
              ))}
              {moving===0&&<div style={{padding:"8px 10px",fontSize:11.5,color:T.red,borderTop:`1px solid ${T.b1}`}}>{t("procurement.divert_nothing_ui")}</div>}
            </div>
          )}
          {pv&&moving>0&&(<>
            <div style={{marginTop:12}}>
              <div style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:".4px",marginBottom:4}}>{t("procurement.divert_contacts")}</div>
              <ReceivingContacts theme={T} compact value={contacts} onChange={setContacts}
                projectIds={dest&&dest.project_id?[dest.project_id]:[]} warehouseIds={dest&&dest.warehouse_id?[dest.warehouse_id]:[]}/>
              {!hasReceivingContact(contacts)&&<div style={{fontSize:10.5,color:T.red,marginTop:3}}>{t("procurement.split_need_contact")}</div>}
            </div>
            <div style={{marginTop:12}}>
              <Fld label={t("procurement.divert_reason")}>
                <Inp value={reason} onChange={e=>setReason(e.target.value)} placeholder={t("procurement.divert_reason_ph")}/>
              </Fld>
            </div>
          </>)}
          {err&&<div style={{marginTop:10,padding:"8px 11px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,fontSize:11.5,color:T.red}}>{err}</div>}
        </>)}
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={save} disabled={!canSave} color={T.blu} full>{saving?t("procurement.split_saving"):t("procurement.divert_save")}</Btn>
      </MFoot>
    </Modal>
  );
}

// Manual order (MR seedha "Ordered", PO nahi) ka split — POST /procurement/mrs/:id/split.
// Har nayi jagah ka apna receiving person (asli MR ke contacts pehle se bhare).
// Kitna aa chuka = MR list ka received_qty (+ godown se aane wala hissa).
const mrCanSplit=(m)=>m&&m.mrStatus!=="Closed"&&m.mrStatus!=="Rejected"
  &&(m.matStatus==="Ordered"||(m.matStatus==="PartialReceived"&&!(m.pending_qty!=null&&Number(m.pending_qty)<=0.0005)));

function SplitMRModal({mr,dbProjects,onClose,onDone}){
  const stores=useSplitStores();
  const total=Number(mr.qty)||0;
  const unit=mr.unit||"";
  const recv=splitR3((Number(mr.received_qty)||0)+(Number(mr.warehouse_routed_qty)||0));
  const isAsset=!!(mr.asset_item_id||mr.asset_warehouse_id);
  const origWh=isAsset?mr.asset_warehouse_id:(!mr.project_id&&mr.restock_warehouse_id?mr.restock_warehouse_id:null);
  const origKey=origWh?"w:"+origWh:(mr.project_id?"p:"+mr.project_id:"");
  const whName=(id)=>(stores.find(w=>String(w.id)===String(id))||{}).name;
  const origName=origWh?(whName(origWh)||mr.store_warehouse_name||mr.asset_warehouse_name||"—"):(mr.project_name||"—");
  const contactsDefault=Array.isArray(mr.receiving_contacts)?mr.receiving_contacts:[];
  const [first,setFirst]=useState(String(total));
  const [rows,setRows]=useState([]);
  const [saving,setSaving]=useState(false);
  const [err,setErr]=useState("");
  const trk=useSplitTrucks("mr_id="+mr.id);
  const st=splitStateOf({total,recv:splitR3(recv+(trk.n?trk.qty:0)),origKey,first,rows,withContacts:true});
  const canSave=st.ok&&!saving;

  const save=async()=>{
    if(!canSave) return;
    setSaving(true); setErr("");
    const parts=[
      {...(origKey?splitDest(origKey):{}),qty:splitR3(st.firstQty)},
      ...rows.map(r=>({...splitDest(r.key),qty:splitR3(parseFloat(r.qty)),receiving_contacts:r.contacts||[]})),
    ];
    try{
      const res=await api.post(`/procurement/mrs/${mr.id}/split`,{parts});
      if(res?.success){ onDone(res); return; }
      setErr(res?.message||t("procurement.split_failed"));
    }catch(e){ setErr(e?.message||t("procurement.split_failed")); }
    setSaving(false);
  };

  return(
    <Modal onClose={onClose} width={560}>
      <MHead title={t("procurement.split_title")} sub={`${mr.mrNum||mr.mr_number||"MR-"+mr.id} · ${mr.vendor||"—"}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,padding:"9px 12px",marginBottom:12,fontSize:11.5,color:T.blu,lineHeight:1.5}}>
          {t("procurement.split_mr_hint")}
        </div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:8}}>
          <span style={{fontSize:13,fontWeight:600,color:T.t1}}>{mr.item}</span>
          <span style={{fontSize:13,fontWeight:700,color:T.t1}}>{t("procurement.split_total",{qty:total,unit})}</span>
        </div>
        <SplitRows total={total} unit={unit} recv={recv} trk={trk} origName={origName} first={first} setFirst={setFirst}
          rows={rows} setRows={setRows} st={st} opts={splitOpts(dbProjects,stores,isAsset)} storeOnly={isAsset}
          withContacts contactsDefault={contactsDefault} onTouch={()=>setErr("")}/>
        {err&&<div style={{marginTop:8,padding:"8px 11px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,fontSize:11.5,color:T.red}}>{err}</div>}
      </MBody>
      <MFoot>
        <Btn onClick={onClose} outline color={T.slt} full>{t("common.cancel")}</Btn>
        <Btn onClick={save} disabled={!canSave} color={T.blu} full>{splitSaveLbl(saving,st)}</Btn>
      </MFoot>
    </Modal>
  );
}

function ShareModal({rfq,onClose}){
  const [copied,setCopied]=useState(null);
  const fakeLink=`https://gbuildcon.in/rfq/${rfq.id}?token=xK9mP`;
  return(
    <Modal onClose={onClose} width={440}>
      <MHead title={t("procurement.share_vendor_link")} sub={`${rfq.id} · ${rfq.project}`} onClose={onClose}/>
      <MBody>
        <div style={{background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:7,padding:"9px 12px",marginBottom:14,fontSize:11.5,color:T.blu}}>{t("procurement.each_vendor_gets_a_unique_link")}</div>
        {rfq.vendors.length===0&&<div style={{fontSize:12,color:T.t4,textAlign:"center",padding:"20px"}}>{t("procurement.no_vendors_added_yet")}</div>}
        {rfq.vendors.map((v,i)=>(
          <div key={i} style={{background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,marginBottom:8,padding:"10px 12px"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
              <span style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{v.name}</span>
              <Pill label={v.status} c={v.status==="Submitted"?T.grn:T.amb} bg={v.status==="Submitted"?T.grnL:T.ambL} brd={v.status==="Submitted"?T.grnM:T.ambM}/>
            </div>
            <div style={{fontSize:10.5,color:T.t4,background:T.surface,borderRadius:5,padding:"6px 9px",fontFamily:"monospace",marginBottom:8,wordBreak:"break-all"}}>{fakeLink}&v={i+1}</div>
            <div style={{display:"flex",gap:6}}>
              {[{Icon:IcWA,label:t("common.whatsapp"),c:"#25D366",bg:"#E8FDF1"},{Icon:IcMail,label:t("common.email"),c:T.blu,bg:T.bluL},{Icon:IcSMS,label:"SMS",c:T.pur,bg:T.purL},{Icon:IcCopy,label:copied===i?"Copied!":"Copy",c:T.slt,bg:T.sltL}].map((btn,j)=>(
                <button key={j} onClick={()=>setCopied(i)} style={{display:"flex",alignItems:"center",gap:4,padding:"5px 10px",borderRadius:6,background:btn.bg,border:`1px solid ${btn.c}22`,color:btn.c,fontSize:10.5,fontWeight:600,cursor:"pointer"}}>
                  <btn.Icon size={12} color="currentColor"/> {btn.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <Btn onClick={onClose} color={T.blu} full>{t("common.done")}</Btn>
      </MBody>
    </Modal>
  );
}

// ── MAIN MODULE ───────────────────────────────────────────────────────
function ProcurementModule(){
  const [tab,setTab]=useState("mr");
  const [pos,setPOs]=useState([]);
  const [rfqs,setRFQs]=useState([]);
  const [mrs,setMRs]=useState([]);
  const [loading,setLoading]=useState(true);
  const [apiError,setApiError]=useState("");

  // ── Map backend fields to frontend shape ──────────────────────
  const fmtDate=d=>{try{return d?new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—"}catch{return d||"—"}};
  const mapMR=m=>({
    // Keep all backend snake_case fields available too — needed by MRDetailDrawer
    ...m,
    id:m.id, mrNum:m.mr_number,
    date:fmtDate(m.created_at),
    // Asset ki kharid (Assets → "Kharid ki maang") kisi site ke liye nahi, STORE
    // ke liye hoti hai — project khaali rehta hai. "—" dikhta to lagta MR adhoori
    // hai; isliye store ka naam, aur PO me delivery bhi wahi store.
    // Godown ki apni MR (Send to procurement) — kis store ki (9 Oct 2026); pehle sirf "Warehouse (internal)".
    project:(!m.project_id&&m.dest_warehouse_name&&!m.asset_warehouse_id)?t("procurement.store_option",{name:m.dest_warehouse_name})
      :(m.project_name||(m.asset_warehouse_id?t("procurement.asset_for_store",{name:m.asset_warehouse_name||""}):"—")),
    site:(!m.project_id&&m.dest_warehouse_name)?m.dest_warehouse_name:(m.project_name||m.asset_warehouse_name||"—"),
    isAsset: !!m.asset_warehouse_id,
    ...((m.asset_warehouse_id||(!m.project_id&&m.dest_warehouse_name)) ? { delivery_site: m.asset_warehouse_name || m.dest_warehouse_name || "" } : {}),
    project_id:m.project_id||null,
    item:m.item_name, qty:parseFloat(m.quantity)||0, approvedQty:parseFloat(m.quantity)||0,
    unit:m.unit, requestedBy:m.requested_by||"—",
    mrStatus:m.mr_status, matStatus:m.mat_status, stage:m.stage||"Requested",
    // Vendor display priority:
    //   1. PO vendor (when MR is linked to a vendor PO — most accurate)
    //   2. linked_vendor (legacy column, set on some Direct-PO flows)
    //   3. "Warehouse" — only when warehouse_mr_id IS set AND no PO is
    //      linked (i.e. fulfilled from warehouse stock, not via vendor)
    //   4. null → "—"
    // Note: when a warehouse PR is sent to procurement and procurement
    // places a PO with a vendor, BOTH warehouse_mr_id and po_id are set.
    // In that case we want the PO vendor, NOT "Warehouse".
    vendor: m.po_vendor_name
            || m.linked_vendor
            || (m.warehouse_mr_id && !m.po_id ? "Store" : null),
    isFromWarehouse: !!m.warehouse_mr_id && !m.po_id,
    // True when the MR was *originated* by the warehouse team to restock
    // their own stock (project_id NULL + warehouse_mr_id set). The bulk-
    // order modal must NOT suggest "Issue from Warehouse" for these —
    // warehouse asked for the stock, can't fulfill itself.
    isWarehouseRestock: (!m.project_id && !!m.warehouse_mr_id)
      || (m.project_name === "Warehouse (internal)"),
    expectedDelivery: m.po_expected_delivery
            ? fmtDate(m.po_expected_delivery)
            : (m.expected_delivery ? fmtDate(m.expected_delivery) : null),
    etaRaw: m.po_expected_delivery
            ? String(m.po_expected_delivery).split("T")[0]
            : (m.expected_delivery ? String(m.expected_delivery).split("T")[0] : null),
    challan:m.challan_no||null, rejectedReason:m.rejected_reason||null, closed_reason:m.closed_reason||null,
    receivedQty:parseFloat(m.received_qty)||null, inStock:0, approxAmount:m.approx_amount||0,
  });
  const mapPO=p=>({
    id:p.id, poNum:p.po_number,
    date:fmtDate(p.created_at),
    createdAt:p.created_at||null, createdBy:p.created_by_name||null,
    vendor:p.vendor_name||"—", project:p.project_name||"—",
    project_id:p.project_id||null,
    warehouse_id:p.warehouse_id||null,
    deliverySite:p.delivery_site||p.project_name||"—",
    poStatus:p.po_status, approval:p.approval_status,
    orderStatus:p.order_status||"NotOrdered",
    sentAt:p.sent_to_vendor_at||null,
    sentVia:p.sent_via||null,
    reviewNote:p.review_note||null,
    reviewedBy:p.reviewed_by||null,
    amount:parseFloat(p.total_amount)||0,
    delivery:p.expected_delivery?fmtDate(p.expected_delivery):"—",
    deliveryRaw:p.expected_delivery?String(p.expected_delivery).split("T")[0]:"",
    linked_mr_ids:p.linked_mr_ids?JSON.parse(p.linked_mr_ids||"[]"):[],
    // Backend already array bhejta hai; purane cached response par string bhi
    // aa sakti hai, isliye dono sambhaal lete hain.
    receivingContacts:Array.isArray(p.receiving_contacts)
      ? p.receiving_contacts
      : (()=>{try{const x=JSON.parse(p.receiving_contacts||"[]");return Array.isArray(x)?x:[];}catch(_){return [];}})(),
    items:(p.items||[]).map(it=>({
      id:it.id, desc:it.description, hsn:it.hsn_code||"—",
      qty:parseFloat(it.quantity)||0, unit:it.unit,
      rate:parseFloat(it.rate)||0,
      amount:(parseFloat(it.quantity)||0)*(parseFloat(it.rate)||0),
      receivedQty:parseFloat(it.received_qty)||0,
      // Per-line project info for multi-site POs (added in po_items migration)
      project_id:    it.project_id   || null,
      project_name:  it.project_name || "",
      delivery_site: it.delivery_site|| "",
      linked_mr_id:  it.linked_mr_id || null,
      // Asset ki kharid ka store — PO Edit me Receiving Person ka dropdown isi
      // se store ki team laata hai (asset PO ka project 0 hota hai; pehle Edit
      // par ye yahan girta tha aur dropdown khaali aata tha).
      asset_warehouse_id: it.asset_warehouse_id || null,
      asset_item_id: it.asset_item_id || null,
    })),
  });
  const mapRFQ=r=>{
    // Keep the REAL rfq_items.id on each item — punch-quote must post rates
    // against it (the old positional i+1 guess corrupted every RFQ after the
    // first). Vendor rates are likewise aligned to items by rfq_item_id, not
    // by array position (backend returns them in arbitrary order).
    const items=(r.items||[]).map(it=>({
      item_id:it.id, desc:it.description, hsn:it.hsn_code||"",
      qty:parseFloat(it.quantity)||0, unit:it.unit,
      linked_mr_id:it.linked_mr_id||null, deliveryDate:"—",
    }));
    return {
      id:r.id, rfqNum:r.rfq_number,
      date:r.created_at?new Date(r.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"—",
      project:r.project_name||"—", project_id:r.project_id||null, warehouse_id:r.warehouse_id||null, status:r.status,
      bidEnd:r.bid_end_date?new Date(r.bid_end_date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"—",
      locked:r.locked_vendor||null,
      items,
      vendors:(r.vendors||[]).map(v=>({
        name:v.vendor_name, status:v.status,
        rates:items.map(it=>{
          const rt=(v.rates||[]).find(x=>x.rfq_item_id===it.item_id);
          return rt?{rate:rt.rate,remarks:rt.remarks||""}:{rate:null,remarks:""};
        }),
      })),
    };
  };

  // Vendors from backend (for dropdowns).
  // Case-insensitive substring match — DB has mixed-case types like
  // "Supplier", "supplier", "Material Supplier", "Other Vendor", "vendor",
  // "Labour Vendor". The earlier strict whitelist missed all the
  // common "Supplier" / "Vendor" variants, leaving only EqVendor rows
  // visible in the manual-order dropdown.
  const [dbVendors, setDbVendors] = useState([]);
  useEffect(()=>{
    api.get("/finance/parties").then(res=>{
      if(res.success&&res.data){
        const isVendorType = (p) => {
          // Multi-role aware: check the roles field (comma-separated
          // canonical keys) first, then fall back to legacy `type`.
          // A party that is ALSO a material vendor shows here even if its
          // primary type is something else.
          const roleStr = String(p?.roles || "").toLowerCase();
          if (roleStr) {
            if (/(^|,)\s*(material_vendor|transporter)\s*(,|$)/.test(roleStr)) return true;
          }
          const t = String(p?.type || "").toLowerCase().trim();
          if (!t) return false;
          if (t === "client" || t === "staff" || t.includes("sub-con") || t.includes("subcon")) return false;
          return t.includes("vendor") || t.includes("supplier");
        };
        const vendors = res.data.filter(isVendorType);
        // If filter still returns empty (very edge case), fall back to
        // all non-client / non-staff rows rather than the entire list
        // — keeps the dropdown useful but not polluted.
        const fallback = res.data.filter(p => {
          const t = String(p?.type || "").toLowerCase().trim();
          return t !== "client" && t !== "staff";
        });
        setDbVendors(vendors.length > 0 ? vendors : fallback);
      }
    }).catch(()=>{});
  },[]);

  // ── Approve/Reject button kab dikhe ────────────────────────────
  // Ye screen approval engine se judi hi nahi thi — Pending tab me har MR
  // par ✓/✗ SABKO dikhte the, aur asli rok sirf server par thi (403
  // "approve karne ki permission nahi"). Do sawal ab yahin pooch lete hain:
  //   1. is module me mera role approver hai bhi? → /approvals/my-authority
  //   2. is record par ABHI mera turn hai?        → engine ka _canActNow
  // Engine ka jawab na mile to sirf pehla sawal lagta hai (button chhupega
  // to sirf uska jiska naam kisi level par hai hi nahi).
  const [apprMy,setApprMy]=useState(null);   // {mr:Set,po:Set} | null = pata nahi
  const [plantOrders,setPlantOrders]=useState([]);   // Production Plant ke order — faisla mera (4 Dec 2026)
  const [wfOn,setWfOn]=useState(null);       // {module:bool} | null = pata nahi
  useApprovalAuthority();                    // jawab aate hi dobara render
  const applyApprMy=(apRes)=>{
    if(!(apRes&&apRes.success&&Array.isArray(apRes.data))) return;
    const pick=(src)=>new Set(apRes.data
      .filter(i=>i._source===src&&i._canActNow!==false)
      .map(i=>String(i._source_id)));
    setApprMy({mr:pick("material_request"),po:pick("purchase_order")});
    setPlantOrders(apRes.data.filter(i=>isPlantOrder(i)&&i._canActNow!==false));
  };
  // Naya PO / MR bante hi uska turn bhi taaza chahiye — pehle ye list sirf
  // page khulte waqt aati thi, to naye PO par Approve ka faisla purani list
  // se hota tha (reload tak galat).
  const reloadApprMy=()=>api.get("/approvals/pending?scope=my")
    .then(applyApprMy).catch(()=>{});
  // ── Load all data from backend ─────────────────────────────────
  const loadAll=async()=>{
    setLoading(true); setApiError("");
    try{
      const [mRes,pRes,rRes,apRes,wfRes]=await Promise.all([
        api.get("/procurement/mrs"),
        api.get("/procurement/pos"),
        api.get("/procurement/rfqs"),
        api.get("/approvals/pending?scope=my").catch(()=>({success:false})),
        api.get("/approvals/workflows").catch(()=>({success:false})),
      ]);
      if(mRes.success)setMRs(mRes.data.map(mapMR));
      if(pRes.success)setPOs(pRes.data.map(mapPO));
      if(rRes.success)setRFQs(rRes.data.map(mapRFQ));
      applyApprMy(apRes);
      if(wfRes.success&&Array.isArray(wfRes.data)){
        const on={}; wfRes.data.forEach(w=>{on[w.module]=!!w.enabled;}); setWfOn(on);
      }
    }catch(e){setApiError("Load failed: "+e.message);}
    finally{setLoading(false);}
  };
  // scope=my ki list me sirf wahi item aate hain jinpar ABHI mera turn hai.
  // Workflow band ho (legacy raasta) to turn ka sawal hi nahi — authority hi
  // faisla hai, wahi backend ka checkWorkflowRole bhi dekhta hai.
  const _myTurn=(kind,wfModule,id)=>{
    if(!apprMy||!wfOn) return true;          // engine ka jawab nahi aaya
    if(!wfOn[wfModule]) return true;         // workflow band → legacy path
    return apprMy[kind].has(String(id));
  };
  // Server: MR/PO approve = Procurement ka Approve tick + chain ki baari.
  const canApproveMR=(id)=>canApproveAction({workflow:"Material Request",perm:["Procurement","approve"]})&&_myTurn("mr","Material Request",id);
  const canApprovePO=(id)=>canApproveAction({workflow:"Purchase Order (PO)",perm:["Procurement","approve"]})&&_myTurn("po","Purchase Order (PO)",id);
  // Roles & Access (5 Oct 2026) — har button wahi tick maange jo server maangta hai.
  //   Create  = PO / RFQ / quote punch            (routes/procurement.js)
  //   Entry   = maal aaya (mark-received), GRN    — Procurement YA Material (transition me Create bhi)
  //   Edit    = order dena, MR band, PO sudhaar, RFQ publish/lock
  //   Approve = MR/PO manzoori, PO cancel
  const pCreate=can("Procurement","create");
  const pEdit=can("Procurement","edit");
  const pApprove=can("Procurement","approve");
  const pReceive=canEntry(["Procurement","Material"]);
  // Projects from API (for dropdowns)
  const [dbProjects, setDbProjects] = useState([]);
  const [dbStores, setDbStores] = useState([]);
  const projLoaded = useRef(false);
  useEffect(()=>{
    if(!projLoaded.current){
      projLoaded.current=true;
      api.get("/projects").then(res=>{ if(res.success&&res.data) setDbProjects(res.data); }).catch(()=>{});
      // Store bhi PO / RFQ ka destination (9 Oct 2026) — company ke chalu store.
      api.get("/warehouse/warehouses?scope=all").then(res=>{ if(res.success&&Array.isArray(res.data)) setDbStores(res.data.filter(w=>Number(w.is_active)!==0)); }).catch(()=>{});
    }
  });

  // Load on mount
  const didLoad = useRef(false);
  useEffect(()=>{
    if(!didLoad.current){ didLoad.current=true; loadAll(); }
  });

  // PO state
  const [poSearch,setPoSearch]=useState("");
  const [poStatusF,setPoStatusF]=useState("All");
  const [poApprovalF,setPoApprovalF]=useState("All");
  const [selPO,setSelPO]=useState(null);
  const [shareTarget,setShareTarget]=useState(null);
  const [sendToVendorTarget,setSendToVendorTarget]=useState(null);
  const [grnTarget,setGrnTarget]=useState(null);
  const [splitTarget,setSplitTarget]=useState(null);   // "Order split karo" ka PO
  const [splitLine,setSplitLine]=useState(null);       // PO split me pehle se chuni line (MR se aaye to)
  const [divertTarget,setDivertTarget]=useState(null); // "Project badlo (divert)" ka PO (28 Oct 2026)
  const [mrSplitTarget,setMrSplitTarget]=useState(null); // manual order (bina PO) ki MR ka split
  const [poMenu,setPoMenu]=useState(null);             // PO row ka ⋮ menu (PO id)
  const [showCreatePO,setShowCreatePO]=useState(false);
  const [createPOPrefill,setCreatePOPrefill]=useState(null);
  const [editPo,setEditPo]=useState(null);

  // RFQ state
  const [selRFQ,setSelRFQ]=useState(null);
  const [punchTarget,setPunchTarget]=useState(null);
  const [punchVendorIdx,setPunchVendorIdx]=useState(null);
  const [showCreateRFQ,setShowCreateRFQ]=useState(false);

  // MR state
  const [mrTab,setMrTab]=useState("Pending");
  const [selMR,setSelMR]=useState(null);     // clicked MR for detail drawer
  const [mrProject,setMrProject]=useState("All");
  const [mrMaterial,setMrMaterial]=useState("All");
  const [mrSearch,setMrSearch]=useState("");
  const [selected,setSelected]=useState({});        // {mrId: bool}
  const [approveTgt,setApproveTgt]=useState(null);
  const [rejectTgt,setRejectTgt]=useState(null);
  const [markRecvTgt,setMarkRecvTgt]=useState(null);
  const [rowMenu,setRowMenu]=useState(null);   // ordered-row 3-dot menu open id
  const [showBulkOrder,setShowBulkOrder]=useState(false);
  const [etaChip,setEtaChip]=useState("All");   // Ordered-tab delivery-followup filter

  // ETA bucket in days from today: <0 overdue, 0 today, >0 upcoming, null if no ETA.
  const _etaDays=(raw)=>{ if(!raw) return null; const d=new Date(raw); if(isNaN(d.getTime())) return null; d.setHours(0,0,0,0); const t=new Date(); t.setHours(0,0,0,0); return Math.round((d-t)/86400000); };
  const _etaMatch=(raw,chip)=>{ const dd=_etaDays(raw);
    if(chip==="Overdue") return dd!=null&&dd<0;
    if(chip==="Today")   return dd===0;
    if(chip==="3d")      return dd!=null&&dd>=0&&dd<=3;
    if(chip==="7d")      return dd!=null&&dd>=0&&dd<=7;
    return true; };

  // ── Counts ── (Closed MRs are excluded from all active tabs)
  const isClosed = m => m.mrStatus === "Closed";
  // Aadhi aayi MR (50 me 40) ka BACHA hissa abhi bhi "order par" hai — wo
  // Ordered tab me bhi dikhe (Received me bhi rehti hai, aaya hua hissa wahan).
  // Pehle sirf Received me girti thi aur baaki 10 bag ka koi thikana nahi tha.
  const isPartialOpen = m => m.matStatus==="PartialReceived" && !(m.pending_qty!=null && Number(m.pending_qty)<=0.0005);
  const inOrdered = m => m.matStatus==="Ordered" || isPartialOpen(m);
  const mrTabCounts={
    Pending: mrs.filter(m=>!isClosed(m) && m.mrStatus==="Pending").length,
    Approved:mrs.filter(m=>!isClosed(m) && m.mrStatus==="Approved"&&m.matStatus==="Pending").length,
    Ordered: mrs.filter(m=>!isClosed(m) && inOrdered(m)).length,
    Received:mrs.filter(m=>!isClosed(m) && (m.matStatus==="Received"||m.matStatus==="PartialReceived")).length,
    Rejected:mrs.filter(m=>!isClosed(m) && m.mrStatus==="Rejected").length,
    Closed:  mrs.filter(isClosed).length,
  };
  const pendingMRs=mrTabCounts.Approved;

  // ── Filtered MRs ──
  const filteredMRs=mrs.filter(m=>{
    // Closed MRs only show in the Closed tab; everywhere else they're hidden
    if(mrTab!=="Closed" && isClosed(m)) return false;
    if(mrTab==="Closed"   &&!isClosed(m)) return false;
    if(mrTab==="Pending"  &&m.mrStatus!=="Pending") return false;
    if(mrTab==="Approved" &&!(m.mrStatus==="Approved"&&m.matStatus==="Pending")) return false;
    if(mrTab==="Ordered"  &&!inOrdered(m)) return false;
    if(mrTab==="Received" &&!(m.matStatus==="Received"||m.matStatus==="PartialReceived")) return false;
    if(mrTab==="Rejected" &&m.mrStatus!=="Rejected") return false;
    if(mrProject!=="All"){
      // Match by id (string) or by name
      const matchById = dbProjects.length>0 && m.project_id && String(m.project_id)===mrProject;
      const matchByName = m.project===mrProject;
      if(!matchById&&!matchByName) return false;
    }
    if(mrMaterial!=="All" && (m.item||"").trim().toLowerCase()!==mrMaterial.toLowerCase()) return false;
    if(mrTab==="Ordered" && etaChip!=="All" && !_etaMatch(m.etaRaw,etaChip)) return false;
    if(mrSearch){
      const q = mrSearch.toLowerCase();
      const hay = `${m.item||""} ${m.project||""} ${m.id||""} ${m.requestedBy||""}`.toLowerCase();
      if(!hay.includes(q)) return false;
    }
    return true;
  });
  // Distinct material names from currently visible tab (for the Material filter dropdown)
  const materialOptions = Array.from(new Set(
    mrs
      .filter(m=>{
        if(mrTab!=="Closed" && m.mrStatus==="Closed") return false;
        if(mrTab==="Closed"   &&m.mrStatus!=="Closed") return false;
        if(mrTab==="Pending"  &&m.mrStatus!=="Pending") return false;
        if(mrTab==="Approved" &&!(m.mrStatus==="Approved"&&m.matStatus==="Pending")) return false;
        if(mrTab==="Ordered"  &&!inOrdered(m)) return false;
        if(mrTab==="Received" &&!(m.matStatus==="Received"||m.matStatus==="PartialReceived")) return false;
        if(mrTab==="Rejected" &&m.mrStatus!=="Rejected") return false;
        return true;
      })
      .map(m=>(m.item||"").trim()).filter(Boolean)
  )).sort();

  // Group by project for approved tab
  const groupedMRs=filteredMRs.reduce((acc,m)=>{
    const key=m.project;
    if(!acc[key])acc[key]=[];
    acc[key].push(m);
    return acc;
  },{});

  const selectedItems=Object.entries(selected).filter(([,v])=>v).map(([id])=>mrs.find(m=>String(m.id)===String(id))).filter(Boolean);

  // ── Actions — API connected ──────────────────────────────────
  const approvePO=async(id)=>{
    const res = await api.patch("/procurement/pos/"+id+"/approve",{approved_by:"Admin"});
    if(res.success){
      // Update PO to Approved on frontend
      setPOs(p=>p.map(x=>x.id===id?{...x,approval:"Approved"}:x));
      // Now fetch fresh MR list — backend already updated linked MRs to Ordered
      const mRes = await api.get("/procurement/mrs");
      if(mRes.success) setMRs(mRes.data.map(mapMR));
    }
  };
  const resubmitPO=async(po)=>{
    if(!await window.confirmAsync(t("procurement.po_ponum_ko_revise_karke_fir", { poNum: po.poNum }))) return;
    const res = await api.patch("/procurement/pos/"+po.id+"/resubmit",{});
    if(res.success){
      setPOs(p=>p.map(x=>x.id===po.id?{...x,approval:"Draft",reviewNote:null,reviewedBy:null}:x));
      // Re-create centralized approval entry so admin sees it again
      try{
        await api.post("/approvals/submit",{
          module:"Purchase Order (PO)",
          ref_id:po.id,
          ref_no:po.poNum||"",
          title:po.vendor+" - "+(po.items||[]).length+" items (revised)",
          amount:po.amount||0,
          project_id:po.project_id||null,
          project_name:po.project||"",
        });
      }catch(_){}
      reloadApprMy();   // dobara bheja PO — turn phir L1 par, list taaza karo
    } else {
      alert(res.message||"Resubmit failed");
    }
  };
  // Locked RFQ → PO: prefill CreatePOModal with the RFQ items, the locked
  // vendor and that vendor's punched rates. Items carry linked_mr_id so the
  // PO links back to (and flips) the source MRs on creation.
  const [createPOVendor,setCreatePOVendor]=useState("");
  const createPOFromRFQ=(rfq)=>{
    if(!rfq?.locked){alert(t("procurement.pehle_ek_vendor_ka_quote_lock"));return;}
    const winner=rfq.vendors.find(v=>v.name===rfq.locked);
    const prefill=rfq.items.map((it,i)=>{
      // Asset ki kharid ki MR ka store (ya store ke restock MR ka store) — RFQ ki
      // line par nahi hota, MR par hota hai. Iske bina RFQ se bane PO me
      // Receiving Person ka dropdown khaali aata tha (asset MR ka project hi
      // nahi hota, to project ki team bhi nahi).
      const src=it.linked_mr_id?mrs.find(m=>String(m.id)===String(it.linked_mr_id)):null;
      return {
        id:it.linked_mr_id||null,           // MR back-link (null for manual RFQ items)
        item:it.desc, qty:it.qty, approvedQty:it.qty, unit:it.unit,
        project_id:rfq.warehouse_id?null:(rfq.project_id||null),
        dest_warehouse_id:rfq.warehouse_id||src?.dest_warehouse_id||null,
        project:rfq.warehouse_id?t("procurement.store_option",{name:rfq.project}):((rfq.project&&rfq.project!=="—")?rfq.project:""),
        rate:winner?.rates?.[i]?.rate??null,
        asset_warehouse_id:src?.asset_warehouse_id||null,
        store_warehouse_id:src?.store_warehouse_id||null,   // contacts ke liye (restock MR ka store bhi)
        ...(src?.asset_warehouse_id?{site:src.asset_warehouse_name||"",delivery_site:src.asset_warehouse_name||""}:{}),
      };
    });
    setCreatePOVendor(rfq.locked);
    setCreatePOPrefill(prefill);
    setShowCreatePO(true);
    setTab("po");
  };
  const lockRFQ=async(rfqId,vendorName)=>{
    await api.patch("/procurement/rfqs/"+rfqId+"/lock",{vendor_name:vendorName});
    setRFQs(p=>p.map(r=>r.id===rfqId?{...r,locked:vendorName}:r));
  };
  const publishRFQ=async(rfqId)=>{
    await api.patch("/procurement/rfqs/"+rfqId+"/publish",{});
    setRFQs(p=>p.map(r=>r.id===rfqId?{...r,status:"Published"}:r));
  };
  const savePunch=async(rfqId,vi,rates)=>{
    const rfq=rfqs.find(r=>r.id===rfqId);
    const vendor=rfq?.vendors[vi];
    if(vendor){
      // Real rfq_items.id (from mapRFQ) — positional i+1 was corrupting rates
      const items=rfq.items.map((it,i)=>({rfq_item_id:it.item_id,rate:Number(rates[i]?.rate)||null,remarks:rates[i]?.remark||""}));
      await api.post("/procurement/rfqs/"+rfqId+"/punch-quote",{vendor_name:vendor.name,rates:items});
    }
    setRFQs(prev=>prev.map(r=>{if(r.id!==rfqId)return r;const nv=[...r.vendors];nv[vi]={...nv[vi],status:"Submitted",rates:rates.map(rt=>({rate:Number(rt.rate)||null,remarks:rt.remark}))};return{...r,vendors:nv};}));
    setPunchTarget(null);setPunchVendorIdx(null);
  };
  // Server ka jawab padhna ZAROORI hai. Pehle ye teeno seedha screen par
  // maan lete the ki ho gaya — server "aapka turn nahi" keh kar mana kar de
  // to bhi row Approved dikhne lagti thi aur tab Approved par chhalaang laga
  // deti thi. Wahin se "Order" ka button milta tha, aur MR bina approval ke
  // Ordered/Received ho jaata tha (ratna khanij ke 7 MR isi tarah bane;
  // MR-5 to reject hone ke baad bhi order ho gaya). Ab mana hone par kuch
  // nahi badalta aur server ki wajah screen par dikhti hai.
  const _apiFail=(r,fallback)=>{
    if(r&&r.success===false){ window.alert(r.message||fallback); return true; }
    return false;
  };
  const saveApproveMR=async(id,qty,note)=>{
    const om=mrs.find(m=>m.id===id);
    if(om&&om.open_dup&&!(await confirmMrOpenApprove(om))) return;   // isi site par pehle se open MR (9 Dec 2026)
    const r=await api.patch("/procurement/mrs/"+id+"/approve",{action:"Approved",approved_qty:qty})
      .catch(e=>({success:false,message:e?.message||"Approve fail"}));
    if(_apiFail(r,"Approve nahi hua")) return;
    setMRs(p=>p.map(m=>m.id===id?{...m,mrStatus:"Approved",approvedQty:qty}:m));
    setApproveTgt(null);
    setMrTab("Approved");
  };
  const saveRejectMR=async(id,reason)=>{
    const r=await api.patch("/procurement/mrs/"+id+"/approve",{action:"Rejected",rejected_reason:reason})
      .catch(e=>({success:false,message:e?.message||"Reject fail"}));
    if(_apiFail(r,"Reject nahi hua")) return;
    setMRs(p=>p.map(m=>m.id===id?{...m,mrStatus:"Rejected",rejectedReason:reason}:m));
    setRejectTgt(null);
  };
  const saveMarkReceived=async(id,rQty,challan,excess,ph)=>{
    // Rec slip ka upload poora hone tak ruko; challan / gadi ki photo peeche chadh sakti hai (E).
    if(ph&&!(await ph.ready())) return;
    const res=await api.patch("/procurement/mrs/"+id+"/mark-received",{challan_no:challan,received_qty:rQty,...(excess||{}),...(ph?ph.body():{})})
      .catch(e=>({success:false,message:e?.message||"Receive fail"}));
    if(res&&res.success===false&&ph) ph.fail(res);
    if(_apiFail(res,"Received mark nahi hua")) return;
    const dupMsg=ph?ph.done(res.grn_id,{dup:res.weighment?.rec_slip_dup,receivingIssue:res.weighment?.receiving_issue}):"";
    if(dupMsg) window.alert(dupMsg);
    const newStatus=res.is_partial?"PartialReceived":"Received";
    setMRs(p=>p.map(m=>m.id===id?{...m,matStatus:newStatus,receivedQty:rQty,challan}:m));
    setMarkRecvTgt(null);
    setMrTab("Received");
  };
  // Close an ordered MR with a reason → moves to the Closed tab.
  const closeMR=async(m)=>{
    setRowMenu(null);
    const reason=await window.promptAsync(t("procurement.close_id_item_kis_reason_se", { id: m.id, item: m.item }));
    if(reason===null) return;
    if(!reason.trim()){ window.alert(t("payroll.reason_zaroori_hai")); return; }
    try{
      let r=await api.put("/procurement/mrs/"+m.id,{mr_status:"Closed",closed_reason:reason.trim()});
      // Is MR ki gadi kaante par tuli khadi hai (GRN nahi bana) → poochho: gadi bhi wapas?
      if(r?.code==="open_trucks"){
        if(!await window.confirmAsync(r.message)) return;
        r=await api.put("/procurement/mrs/"+m.id,{mr_status:"Closed",closed_reason:reason.trim(),cancel_trucks:true});
      }
      if(r?.success===false){ window.alert(r.message||"Close failed"); return; }
      setMRs(p=>p.map(x=>x.id===m.id?{...x,mrStatus:"Closed",closed_reason:reason.trim()}:x));
    }catch(e){ window.alert(e?.message||"Network error"); }
  };
  // Baaki band karo — sirf BACHA hissa (50 me 40 aaya, 10 nahi chahiye). Poori
  // MR ka "Close" aaya hua 40 bhi Closed tab me le jaata; ye nahi.
  const closeBalance=async(m)=>{
    setRowMenu(null);
    const left=Number(m.pending_qty)||0;
    const reason=await window.promptAsync(t("procurement.close_balance_prompt", { id: m.mrNum||m.id, item: m.item, qty: left, unit: m.unit||"" }));
    if(reason===null) return;
    if(!reason.trim()){ window.alert(t("payroll.reason_zaroori_hai")); return; }
    try{
      const r=await api.patch("/procurement/mrs/"+m.id+"/close-balance",{reason:reason.trim()});
      if(r?.success===false){ window.alert(r.message||"Close failed"); return; }
      const d=r?.data||{};
      setMRs(p=>p.map(x=>x.id===m.id?{...x,matStatus:"Received",mat_status:"Received",pending_qty:0,
        receivedQty:d.received_qty!=null?d.received_qty:x.receivedQty, received_qty:d.received_qty!=null?d.received_qty:x.received_qty,
        balance_closed_qty:d.closed_qty!=null?d.closed_qty:left, balance_closed_reason:reason.trim()}:x));
    }catch(e){ window.alert(e?.message||"Network error"); }
  };
  // MR ka "Order split karo": PO se judi ho (line ka linked_mr_id / PO ka MR) to
  // wahi PO ka split, wo line pehle se chuni; warna manual order ka split.
  const openMrSplit=(m)=>{
    const sid=String(m.id), key=(x)=>String(x||"").trim().toLowerCase();
    const po=pos.find(p=>p.poStatus!=="Cancelled"&&p.approval!=="Rejected"&&(
      (p.items||[]).some(it=>String(it.linked_mr_id)===sid)||String(p.id)===String(m.linked_po_id||"")||(p.linked_mr_ids||[]).map(String).includes(sid)));
    if(po){
      const ln=(po.items||[]).find(it=>String(it.linked_mr_id)===sid)||(po.items||[]).find(it=>key(it.desc)===key(m.item));
      setSplitLine(ln?ln.id:null); setSplitTarget(po); return;
    }
    setMrSplitTarget(m);
  };
  const saveGRN=async(poId,challan,rows,vendorOverride,issues,ph)=>{
    const po=pos.find(p=>p.id===poId);
    const vendor = (vendorOverride && vendorOverride.trim()) || po?.vendor || "";
    if(!vendor){alert(t("procurement.vendor_name_compulsory_hai"));return;}
    // Rec slip ka upload poora hone tak ruko; challan / gadi ki photo peeche chadh sakti hai (E).
    if(ph&&!(await ph.ready())) return;
    try{
      const grnPayload={
        po_id:       poId,
        vendor_name: vendor,
        project_id:  po?.project_id|| po?._raw?.project_id || null,
        project_name:po?.project   || "",
        challan_no:  challan,
        // (MAT-30) Apni (IST) tareekh — UTC se raat 00:00–05:30 ki GRN pichhle din ki banti thi
        received_date: todayISO(),
        items: rows.map((r,i)=>({
          po_item_id:   po?.items?.[i]?.id       || null,
          description:  r.desc || po?.items?.[i]?.desc || r.material || ("Item "+(i+1)),
          ordered_qty:  po?.items?.[i]?.qty      || parseFloat(r.qty)||0,
          received_qty: parseFloat(r.qty)        || 0,
          unit:         r.unit || po?.items?.[i]?.unit || "",
          remark:       (r.remark||"").trim()    || null,
          weighment_line_id: r.weighLineId || null,
        })).filter(it=>it.received_qty>0),
        issues: (issues||[]).length ? issues : null,
        ...(ph ? ph.body() : {}),
      };
      const res = await api.post("/procurement/grns", grnPayload);
      if(!res.success) { if(ph) ph.fail(res); alert(res.message||t("grn.save_failed")); return; }
      const dupMsg = ph ? ph.done(res.grn_id, { dup: res.weighment?.rec_slip_dup, receivingIssue: res.weighment?.receiving_issue }) : "";
      if(dupMsg) alert(dupMsg);
      const isPartial=rows.some((r,i)=>parseFloat(r.qty)<Math.max(0,(po?.items?.[i]?.qty||0)-(po?.items?.[i]?.receivedQty||0)));
      if(!isPartial) setPOs(p=>p.map(x=>x.id===poId?{...x,poStatus:"Closed"}:x));
    }catch(e){ alert(e?.message||t("grn.save_failed")); return; }
    setGrnTarget(null);
  };
  const saveBulkOrder=async(medium,vendor,delivery,items,contacts=[])=>{
    if(medium==="manual"){
      // Server ab bina approval wale MR par order rokta hai — jo ruk gaye
      // unhe Ordered dikhana jhooth hoga, isliye sirf jo sach me hue wahi.
      const done=[],failed=[];
      for(const m of items){
        const r=await api.patch("/procurement/mrs/"+m.id+"/mark-ordered",{vendor,expected_delivery:delivery,order_type:"Manual",receiving_contacts:contacts})
          .catch(e=>({success:false,message:e?.message||"Order fail"}));
        if(r&&r.success===false) failed.push((m.mrNum||("MR-"+m.id))+" "+(m.item||"")+": "+(r.message||"order nahi hua"));
        else done.push(m.id);
      }
      if(failed.length) window.alert((done.length?done.length+" order ho gaye. ":"")+"Ye nahi hue —\n"+failed.join("\n"));
      if(done.length){
        setMRs(p=>p.map(m=>done.includes(m.id)?{...m,matStatus:"Ordered",vendor,expectedDelivery:delivery}:m));
        setMrTab("Ordered");
      }
    } else if(medium==="po"){
      setCreatePOPrefill(items);
      setShowCreatePO(true);
    } else if(medium==="rfq"){
      // vendor param carries the selected vendor-name ARRAY for RFQ medium.
      // MRs stay in Approved until the locked RFQ becomes a PO (loop-back via
      // linked_mr_id on each rfq_item).
      const vendorNames=Array.isArray(vendor)?vendor:[];
      const first=items[0]||{};
      const res=await api.post("/procurement/rfqs",{
        project_id:first.project_id||null,
        project_name:(first.project&&first.project!=="—")?first.project:null,
        bid_end_date:delivery||null,
        vendor_names:vendorNames,
        items:items.map(m=>({
          description:m.item,
          quantity:m.approvedQty||m.qty,
          unit:m.unit,
          linked_mr_id:m.id,
        })),
      });
      if(res.success){
        const rRes=await api.get("/procurement/rfqs");
        if(rRes.success)setRFQs(rRes.data.map(mapRFQ));
        setTab("rfq");
      } else {
        alert(res.message||"RFQ create failed");
      }
    }
    setSelected({});
    setShowBulkOrder(false);
  };
  const toggleSelect=(id)=>setSelected(p=>({...p,[String(id)]:!p[String(id)]}));
  const toggleSelectAll=()=>{
    const allSelected=filteredMRs.every(m=>selected[m.id]);
    const next={};
    if(!allSelected)filteredMRs.forEach(m=>next[m.id]=true);
    setSelected(next);
  };

  const filteredPOs=pos.filter(p=>{
    if(poSearch&&!p.id.toLowerCase().includes(poSearch.toLowerCase())&&!p.vendor.toLowerCase().includes(poSearch.toLowerCase())&&!p.project.toLowerCase().includes(poSearch.toLowerCase()))return false;
    if(poStatusF!=="All"&&p.poStatus!==poStatusF)return false;
    if(poApprovalF!=="All"&&p.approval!==poApprovalF)return false;
    return true;
  });

  // ── Stat tiles ──
  const TILES={
    mr:[
      {l:t("common.pending_approval"),v:mrTabCounts.Pending+plantOrders.length,sub:t("procurement.awaiting_admin"),c:T.amb},
      {l:t("procurement.ready_to_order"),  v:mrTabCounts.Approved,sub:t("procurement.approved_mrs"),c:T.blu},
      {l:t("common.in_transit"),      v:mrTabCounts.Ordered,sub:t("common.ordered"),c:T.pur},
      {l:t("common.received"),        v:mrTabCounts.Received,sub:t("procurement.at_site"),c:T.grn},
    ],
    po:[
      {l:t("procurement.total_pos"),    v:pos.length,sub:t("procurement.length_open", { length: pos.filter(p=>p.poStatus==="Open").length }),c:T.blu},
      {l:t("procurement.pending_appr"),v:pos.filter(p=>p.approval==="Draft"||p.approval==="Revision").length,sub:t("procurement.need_sign_off_revise"),c:T.amb},
      {l:t("procurement.po_value"),     v:`₹${fmt(pos.reduce((s,p)=>s+p.amount,0))}`,sub:t("procurement.combined"),c:T.grn},
      {l:t("procurement.open_mrs"),     v:pendingMRs,sub:t("procurement.need_ordering"),c:T.red},
    ],
    rfq:[
      {l:t("procurement.active_rfqs"),    v:rfqs.filter(r=>r.status==="Published").length,sub:t("procurement.live_bidding"),c:T.blu},
      {l:t("procurement.draft_rfqs"),     v:rfqs.filter(r=>r.status==="Draft").length,sub:t("procurement.not_published"),c:T.slt},
      {l:t("procurement.locked_quotes"),  v:rfqs.filter(r=>r.locked).length,sub:t("procurement.ready_for_po"),c:T.grn},
      {l:t("procurement.pending_response"),v:rfqs.flatMap(r=>r.vendors).filter(v=>v.status==="Pending").length,sub:t("procurement.awaiting_rates"),c:T.amb},
    ],
  };
  const curTiles=TILES[tab]||TILES.mr;

  const MAIN_TABS=[
    {id:"mr", label:`Material Requests${pendingMRs>0?` (${pendingMRs})`:""}` },
    {id:"po", label:`Purchase Orders${pos.filter(p=>p.approval==="Draft").length>0?` (${pos.filter(p=>p.approval==="Draft").length})`:""}`},
    {id:"rfq",label:`RFQ${rfqs.filter(r=>r.status==="Published").length>0?` (${rfqs.filter(r=>r.status==="Published").length})`:""}`},
    {id:"transfer",label:t("common.transfers")},
  ];

  return(
    <div style={{background:T.bg,height:"100%",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',system-ui,sans-serif",overflow:"hidden"}}>
      {apiError&&<div style={{margin:"12px 18px",padding:"10px 14px",background:T.redL,border:"1px solid "+T.redM,borderRadius:7,fontSize:12,color:T.red}}>{apiError}</div>}

      {/* Stat tiles — compact single-row strip */}
      <div style={{padding:"10px 18px 6px",flexShrink:0}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
          {curTiles.map((s,i)=>(
            <div key={i} style={{padding:"8px 12px",background:T.surface,border:`1px solid ${T.b1}`,borderRadius:7,borderLeft:`3px solid ${s.c}`,display:"flex",alignItems:"center",gap:10,minHeight:0}}>
              <div style={{flex:1,minWidth:0,display:"flex",alignItems:"baseline",gap:7,flexWrap:"wrap"}}>
                <span style={{fontSize:9.5,color:T.t4,fontWeight:600,textTransform:"uppercase",letterSpacing:".3px",whiteSpace:"nowrap"}}>{s.l}</span>
                <span style={{fontSize:17,fontWeight:800,color:T.t1,lineHeight:1,letterSpacing:"-.3px"}}>{s.v}</span>
                <span style={{fontSize:10,color:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{s.sub}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main tab bar */}
      <div style={{margin:"0 18px",flexShrink:0}}>
        <div style={{background:"#0D1B2A",borderRadius:10,padding:"0 12px",display:"flex",alignItems:"center",justifyContent:"space-between",boxShadow:"0 2px 10px rgba(0,0,0,0.2)"}}>
          <div style={{display:"flex"}}>
            {MAIN_TABS.map(t=>(
              <button key={t.id} onClick={()=>{setTab(t.id);setSelected({});}}
                style={{padding:"12px 16px",border:"none",background:"none",fontSize:12.5,fontWeight:tab===t.id?600:400,color:tab===t.id?"white":"rgba(255,255,255,0.45)",cursor:"pointer",borderBottom:tab===t.id?"2px solid #2563EB":"2px solid transparent",transition:"all 0.15s",whiteSpace:"nowrap"}}>
                {t.label}
              </button>
            ))}
          </div>
          <div style={{display:"flex",gap:6}}>
            {tab==="po"&&pCreate&&<button onClick={()=>{setCreatePOPrefill(null);setShowCreatePO(true);}} style={{display:"flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:6,background:T.blu,color:"white",fontSize:11.5,fontWeight:700,border:"none",cursor:"pointer"}}><IcAdd size={13} color="white"/> {t("procurement.create_po")}</button>}
            {tab==="rfq"&&pCreate&&<button onClick={()=>setShowCreateRFQ(true)} style={{display:"flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:6,background:T.blu,color:"white",fontSize:11.5,fontWeight:700,border:"none",cursor:"pointer"}}><IcAdd size={13} color="white"/> {t("procurement.new_rfq")}</button>}
          </div>
        </div>
      </div>

      {/* Tab content */}
      <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",padding:"10px 18px 14px"}}>

        {loading&&<div style={{display:"flex",alignItems:"center",justifyContent:"center",flex:1,color:T.t4,fontSize:13}}>{t("common.loading")}</div>}

        {/* ═══════════ MR TAB ═══════════ */}
        {!loading&&tab==="mr"&&(
          <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>

            {/* 5-tab status bar */}
            <div style={{display:"flex",gap:0,marginBottom:10,flexShrink:0,background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
              {Object.entries(MR_TAB_META).map(([key,meta])=>{
                const cnt=mrTabCounts[key]+(key==="Pending"?plantOrders.length:0);
                const isAct=mrTab===key;
                return(
                  <button key={key} onClick={()=>{setMrTab(key);setSelected({});setEtaChip("All");}}
                    style={{flex:1,padding:"10px 8px",border:"none",background:isAct?meta.bg:"none",color:isAct?meta.c:T.t3,fontSize:12,fontWeight:isAct?700:400,cursor:"pointer",borderBottom:isAct?`2px solid ${meta.c}`:"2px solid transparent",transition:"all 0.15s",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
                    <span style={{width:7,height:7,borderRadius:"50%",background:isAct?meta.c:T.b2,flexShrink:0}}/>
                    {meta.label}
                    {cnt>0&&<span style={{background:isAct?meta.c:T.b1,color:isAct?"white":T.t3,fontSize:10,fontWeight:700,padding:"1px 7px",borderRadius:10,minWidth:20,textAlign:"center"}}>{cnt}</span>}
                  </button>
                );
              })}
            </div>

            {/* Filter row — search + Project + Material */}
            <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:8,flexShrink:0,flexWrap:"wrap"}}>
              <div style={{position:"relative",flex:1,minWidth:200}}>
                <span style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={13} color={T.t4}/></span>
                <input value={mrSearch} onChange={e=>setMrSearch(e.target.value)} placeholder={t("procurement.search_material_project_mr_or_requester")}
                  style={{width:"100%",height:32,padding:"0 8px 0 30px",borderRadius:6,border:`1.5px solid ${mrSearch?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:mrSearch?T.bluL:T.surface}}/>
              </div>
              <div style={{minWidth:160}}>
                <SearchSelect value={mrProject} compact
                  options={[{key:"All",label:t("common.all_projects")},
                    ...(dbProjects.length>0
                      ?dbProjects.map(p=>({key:String(p.id),label:p.name}))
                      :[...new Set(mrs.map(m=>m.project).filter(Boolean))].map(n=>({key:n,label:n})))]}
                  onChange={v=>setMrProject(v||"All")} placeholder={t("common.all_projects")}/>
              </div>
              <div style={{minWidth:160}}>
                <SearchSelect value={mrMaterial} compact
                  options={[{key:"All",label:t("procurement.all_materials")},
                    ...materialOptions.map(n=>({key:n,label:n}))]}
                  onChange={v=>setMrMaterial(v||"All")} placeholder={t("procurement.all_materials")}/>
              </div>
              <span style={{fontSize:11,color:T.t4,whiteSpace:"nowrap"}}>{filteredMRs.length} items</span>
              {(mrProject!=="All"||mrMaterial!=="All"||mrSearch)&&(
                <button onClick={()=>{setMrProject("All");setMrMaterial("All");setMrSearch("");}}
                  style={{padding:"5px 10px",borderRadius:6,background:T.surfaceB,border:`1px solid ${T.b1}`,color:T.t3,fontSize:11,fontWeight:600,cursor:"pointer"}}>
                 {t("common.clear")}
                </button>
              )}
              {/* Bulk order button */}
              {selectedItems.length>0&&pEdit&&(
                <button onClick={()=>setShowBulkOrder(true)}
                  style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:5,padding:"6px 14px",borderRadius:6,background:T.blu,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:"pointer",boxShadow:`0 2px 8px ${T.blu}44`}}>
                  <IcFlow size={13} color="white"/>{t("procurement.order_selecteditems_itemselecteditems2", { selectedItems: selectedItems.length, selectedItems2: selectedItems.length>1?"s":"" })}</button>
              )}
            </div>

            {/* Plant order (concrete / hot-mix) — approve yahin se. Project / material filter in par nahi. */}
            {mrTab==="Pending"&&plantOrders.length>0&&(
              <PlantOrderRows items={plantOrders} onDone={reloadApprMy} style={{marginBottom:10,flexShrink:0,maxHeight:260,overflowY:"auto"}}/>
            )}

            {/* Ordered tab — delivery (ETA) followup chips: Overdue / Today / 3d / 7d */}
            {mrTab==="Ordered"&&(()=>{
              const ordered=mrs.filter(m=>!isClosed(m)&&inOrdered(m));
              const cnt=chip=>ordered.filter(m=>_etaMatch(m.etaRaw,chip)).length;
              const chips=[
                {k:"All",     l:t("common.all"),         c:T.t3},
                {k:"Overdue", l:t("common.overdue"),     c:T.red},
                {k:"Today",   l:t("common.today"),       c:T.amb},
                {k:"3d",      l:t("procurement.next_3_days"), c:T.blu},
                {k:"7d",      l:t("procurement.next_7_days"), c:T.pur},
              ];
              return(
                <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:10,flexWrap:"wrap",flexShrink:0}}>
                  <span style={{fontSize:10.5,color:T.t4,fontWeight:600,marginRight:2}}>{t("procurement.delivery_2")}</span>
                  {chips.map(ch=>{
                    const act=etaChip===ch.k; const n=ch.k==="All"?ordered.length:cnt(ch.k);
                    return(
                      <button key={ch.k} onClick={()=>setEtaChip(ch.k)}
                        style={{display:"flex",alignItems:"center",gap:6,padding:"5px 12px",borderRadius:16,fontSize:11.5,fontWeight:act?700:500,cursor:"pointer",border:`1px solid ${act?ch.c:T.b1}`,background:act?ch.c+"14":T.surface,color:act?ch.c:T.t3,transition:"all .15s"}}>
                        {ch.l}
                        <span style={{fontSize:10,fontWeight:700,minWidth:14,textAlign:"center",color:act?ch.c:T.t4}}>{n}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {/* MR List — clean like screenshot */}
            <div style={{flex:1,overflowY:"auto",overflowX:"hidden",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>

              {/* Pending tab: simple list with approve/reject */}
              {mrTab==="Pending"&&(
                <>
                  {filteredMRs.length===0&&<div style={{textAlign:"center",padding:"48px",color:T.t4}}><IcMR size={30} color={T.b2}/><div style={{marginTop:10,fontSize:13,color:T.t3}}>{t("procurement.no_pending_requests")}</div></div>}
                  {filteredMRs.map((m,idx)=>(
                    <div key={m.id} style={{display:"grid",gridTemplateColumns:"54px 1fr 110px 130px 110px",padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",gap:12,transition:"background 0.1s",cursor:"pointer"}}
                      onClick={e=>{if(e.target.closest("button,input"))return;setSelMR(m);}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                      {/* Left date rail */}
                      <DateRail date={m.date} at={m.created_at}/>
                      {/* Material + MR# + project */}
                      <div style={{minWidth:0}}>
                        <div style={{fontSize:13,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.item}</div>
                        <div style={{fontSize:10.5,color:T.t4,marginTop:2,display:"flex",gap:8,flexWrap:"wrap"}}>
                          <span style={{fontWeight:700,color:T.blu,fontFamily:"monospace"}}>{m.id}</span>
                          <span>· {m.project}</span>
                          {m.requestedBy&&<span>· {m.requestedBy}</span>}
                          <MrPrio p={m.priority}/>
                        </div>
                        <EstOverTag o={m.est_over}/>
                        <MrOpenTag o={m.open_dup} more={m.open_dup_more} ack={m.open_ack}/>
                      </div>
                      {/* Total */}
                      <div style={{textAlign:"right"}}>
                        <div style={{fontSize:9.5,color:T.t4,fontWeight:600,letterSpacing:".3px",textTransform:"uppercase"}}>{t("common.total")}</div>
                        <div style={{fontSize:15,fontWeight:800,color:T.t1,letterSpacing:"-.3px",lineHeight:1.1}}>{m.qty}<span style={{fontSize:10,color:T.t4,fontWeight:600,marginLeft:3}}>{m.unit}</span></div>
                      </div>
                      {/* Stock pill */}
                      <div style={{textAlign:"center"}}>
                        {m.inStock>0
                          ?<span style={{fontSize:10.5,fontWeight:600,color:T.grn,background:T.grnL,padding:"3px 9px",borderRadius:10,border:`1px solid ${T.grnM}`}}>{t("procurement.in_stock_instock", { inStock: m.inStock })}</span>
                          :<span style={{fontSize:10.5,color:T.t4}}>{t("procurement.no_stock")}</span>}
                      </div>
                      <div style={{display:"flex",gap:5,justifyContent:"flex-end"}}>
                        {canApproveMR(m.id)?<>
                          <button onClick={()=>setApproveTgt(m)} title={t("common.approve_2")}
                            style={{width:28,height:28,borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
                            <IcChk size={13} color={T.grn}/>
                          </button>
                          <button onClick={()=>setRejectTgt(m)} title={t("common.reject_2")}
                            style={{width:28,height:28,borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
                            <IcX size={13} color={T.red}/>
                          </button>
                        </>:<span style={{fontSize:10,color:T.t4,whiteSpace:"nowrap"}}>
                          ⏳ {t("projects.waiting_on")} {approverRolesFor("Material Request")||t("common.approver")}
                        </span>}
                      </div>
                      <div/>
                    </div>
                  ))}
                </>
              )}

              {/* Approved tab: grouped by project, with checkboxes + Create PO button */}
              {mrTab==="Approved"&&(
                <>
                  {filteredMRs.length===0&&<div style={{textAlign:"center",padding:"48px",color:T.t4}}><IcMR size={30} color={T.b2}/><div style={{marginTop:10,fontSize:13,color:T.t3}}>{t("procurement.no_approved_mrs_pending_order")}</div></div>}
                  {filteredMRs.length>0&&(
                    // Select all header
                    <div style={{display:"flex",alignItems:"center",padding:"9px 14px",borderBottom:`1px solid ${T.b1}`,background:T.surfaceB}}>
                      <input type="checkbox" checked={filteredMRs.length>0&&filteredMRs.every(m=>selected[m.id])} onChange={toggleSelectAll}
                        style={{width:15,height:15,cursor:"pointer",marginRight:10,accentColor:T.blu}}/>
                      <span style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px"}}>{t("procurement.select_all_filteredmrs_items", { filteredMRs: filteredMRs.length })}</span>
                      {selectedItems.length>0&&<span style={{marginLeft:"auto",fontSize:11,color:T.blu,fontWeight:600}}>{selectedItems.length} selected</span>}
                    </div>
                  )}
                  {/* Grouped by project */}
                  {Object.entries(groupedMRs).map(([project,items])=>(
                    <div key={project}>
                      {/* Project group header — subtle */}
                      <div style={{padding:"8px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`,display:"flex",alignItems:"center",gap:10}}>
                        <span style={{width:6,height:6,borderRadius:"50%",background:T.blu,flexShrink:0}}/>
                        <span style={{fontSize:12,fontWeight:700,color:T.t1}}>{project}</span>
                        <span style={{fontSize:10,color:T.t4,background:T.surface,padding:"1px 7px",borderRadius:10,border:`1px solid ${T.b1}`}}>{items.length} item{items.length>1?"s":""}</span>
                        {pCreate&&<button onClick={()=>{setCreatePOPrefill(items);setShowCreatePO(true);}} style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:4,padding:"4px 10px",borderRadius:5,background:T.bluL,border:`1px solid ${T.bluM}`,color:T.blu,fontSize:10.5,fontWeight:600,cursor:"pointer"}}>
                          <IcPO size={11} color={T.blu}/> {t("procurement.create_po")}
                        </button>}
                      </div>
                      {items.map((m,idx)=>(
                        <div key={m.id} style={{display:"grid",gridTemplateColumns:"30px 54px 1fr 110px 130px 110px",padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",gap:12,background:selected[m.id]?"#EFF6FF":"none",transition:"background 0.1s",cursor:"pointer"}}
                          onClick={e=>{if(e.target.closest("button,input"))return;setSelMR(m);}}
                          onMouseEnter={e=>{if(!selected[m.id])e.currentTarget.style.background=T.surfaceB;}} onMouseLeave={e=>{if(!selected[m.id])e.currentTarget.style.background="none";}}>
                          <div style={{display:"flex",alignItems:"center",justifyContent:"center"}}>
                            <input type="checkbox" checked={!!selected[m.id]} onChange={()=>toggleSelect(m.id)}
                              style={{width:15,height:15,cursor:"pointer",accentColor:T.blu}}/>
                          </div>
                          <DateRail date={m.date} at={m.created_at}/>
                          <div style={{minWidth:0}}>
                            <div style={{fontSize:13,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.item}</div>
                            <div style={{fontSize:10.5,color:T.t4,marginTop:2,display:"flex",gap:8,flexWrap:"wrap"}}>
                              <span style={{fontWeight:700,color:T.blu,fontFamily:"monospace"}}>{m.id}</span>
                              {m.requestedBy&&<span>· {m.requestedBy}</span>}
                              <MrPrio p={m.priority}/>
                            </div>
                          </div>
                          <div style={{textAlign:"right"}}>
                            <div style={{fontSize:9.5,color:T.t4,fontWeight:600,letterSpacing:".3px",textTransform:"uppercase"}}>{t("common.total")}</div>
                            <div style={{fontSize:15,fontWeight:800,color:T.t1,letterSpacing:"-.3px",lineHeight:1.1}}>{m.approvedQty||m.qty}<span style={{fontSize:10,color:T.t4,fontWeight:600,marginLeft:3}}>{m.unit}</span></div>
                            {m.approvedQty&&m.approvedQty<m.qty&&<div style={{fontSize:9.5,color:T.amb}}>{t("procurement.req_qty", { qty: m.qty })}</div>}
                          </div>
                          <div style={{textAlign:"center"}}>
                            {m.inStock>0?<span style={{fontSize:10.5,fontWeight:600,color:T.grn,background:T.grnL,padding:"3px 9px",borderRadius:10,border:`1px solid ${T.grnM}`}}>{t("procurement.stock_instock", { inStock: m.inStock })}</span>:<span style={{fontSize:10.5,color:T.t4}}>{t("procurement.no_stock")}</span>}
                          </div>
                          <div style={{display:"flex",gap:5,justifyContent:"flex-end"}}>
                            {pEdit&&<button onClick={()=>{setSelected({[String(m.id)]:true});setShowBulkOrder(true);}} style={{display:"flex",alignItems:"center",gap:4,padding:"5px 11px",borderRadius:5,background:T.ambL,border:`1px solid ${T.ambM}`,color:T.amb,fontSize:11,fontWeight:700,cursor:"pointer"}}>
                              <IcTruck size={11} color={T.amb}/> {t("procurement.order")}
                            </button>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </>
              )}

              {/* Ordered tab */}
              {mrTab==="Ordered"&&(
                <>
                  {filteredMRs.length===0&&<div style={{textAlign:"center",padding:"48px",color:T.t4}}><IcTruck size={30} color={T.b2}/><div style={{marginTop:10,fontSize:13,color:T.t3}}>{t("procurement.no_ordered_items")}</div></div>}
                  <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"70px 1fr 90px 80px 1fr 120px",padding:"7px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}>
                    {["MR#","Material","Qty","Unit","Vendor · ETA","Action"].map((h,i)=><span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{h}</span>)}
                  </div>
                  {filteredMRs.map(m=>(
                    <div key={m.id} style={{display:"grid",gridTemplateColumns:"70px 1fr 90px 80px 1fr 120px",padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",transition:"background 0.1s",cursor:"pointer"}}
                      onClick={e=>{if(e.target.closest("button,input"))return;setSelMR(m);}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                      <div>
                        <div style={{fontSize:10,color:T.t4}}>{m.date}<DarjTag at={m.created_at} biz={m.created_at}/></div>
                        <div style={{fontSize:10.5,fontWeight:700,color:T.blu,fontFamily:"monospace"}}>{m.id}</div>
                      </div>
                      <div>
                        <div style={{fontSize:13,fontWeight:500,color:T.t1}}>{m.item}</div>
                        <div style={{fontSize:11,color:T.t3}}>{m.project}</div>
                      </div>
                      {isPartialOpen(m)?(
                        <div>
                          <div style={{fontSize:14,fontWeight:700,color:T.amb}}>{Number(m.pending_qty)||0}</div>
                          <div style={{fontSize:9.5,color:T.amb,lineHeight:1.3}}>{t("procurement.partial_recv_of", { recv: Number(m.receivedQty)||0, qty: m.approvedQty||m.qty })}</div>
                        </div>
                      ):(
                        <div style={{fontSize:14,fontWeight:700,color:T.t1}}>{m.approvedQty||m.qty}</div>
                      )}
                      <div style={{fontSize:12,color:T.t3}}>{m.unit}</div>
                      <div>
                        <div style={{fontSize:12,fontWeight:500,color:m.isFromWarehouse?T.cyn:T.pur,display:"flex",alignItems:"center",gap:4}}>
                          {m.isFromWarehouse&&<span style={{fontSize:10}}>🏭</span>}{m.vendor||"—"}
                        </div>
                        <div style={{fontSize:10.5,color:T.t4}}>{m.isFromWarehouse?t("procurement.from_warehouse_stock"):`ETA: ${m.expectedDelivery||"TBD"}`}</div>
                      </div>
                      <div style={{position:"relative",display:"flex",justifyContent:"flex-end"}}>
                        {(pReceive||pEdit)&&<button onClick={(e)=>{e.stopPropagation();setRowMenu(rowMenu===m.id?null:m.id);}} title={t("common.actions")}
                          style={{width:30,height:30,borderRadius:6,background:rowMenu===m.id?T.surfaceB:"none",border:`1px solid ${rowMenu===m.id?T.b1:"transparent"}`,color:T.t3,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,lineHeight:1,fontWeight:700}}>⋮</button>}
                        {rowMenu===m.id&&(<>
                          <div onClick={(e)=>{e.stopPropagation();setRowMenu(null);}} style={{position:"fixed",inset:0,zIndex:50}}/>
                          <div style={{position:"absolute",right:0,top:34,background:T.surface,border:`1px solid ${T.b1}`,borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,0.14)",zIndex:51,width:200,overflow:"hidden"}}>
                            {pReceive&&<button onClick={(e)=>{e.stopPropagation();setRowMenu(null);setMarkRecvTgt(m);}}
                              style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"10px 13px",border:"none",background:"none",color:T.grn,fontSize:12.5,fontWeight:600,cursor:"pointer",textAlign:"left"}}
                              onMouseEnter={e=>e.currentTarget.style.background=T.grnL} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                              <IcChk size={14} color={T.grn}/> {t("procurement.mark_received")}
                            </button>}
                            {pEdit&&mrCanSplit(m)&&<button onClick={(e)=>{e.stopPropagation();setRowMenu(null);openMrSplit(m);}}
                              style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"10px 13px",border:"none",background:"none",color:T.t1,fontSize:12.5,fontWeight:600,cursor:"pointer",textAlign:"left"}}
                              onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                              <IcFlow size={13} color={T.t2}/> {t("procurement.split_title")}
                            </button>}
                            {pReceive&&pEdit&&<div style={{height:1,background:T.b1}}/>}
                            {!pEdit?null:isPartialOpen(m)?(
                              <button onClick={(e)=>{e.stopPropagation();closeBalance(m);}}
                                style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"10px 13px",border:"none",background:"none",color:T.amb,fontSize:12.5,fontWeight:600,cursor:"pointer",textAlign:"left"}}
                                onMouseEnter={e=>e.currentTarget.style.background=T.ambL} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                                <IcX size={13} color={T.amb}/> {t("procurement.close_balance")}
                              </button>
                            ):(
                            <button onClick={(e)=>{e.stopPropagation();closeMR(m);}}
                              style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"10px 13px",border:"none",background:"none",color:T.red,fontSize:12.5,fontWeight:600,cursor:"pointer",textAlign:"left"}}
                              onMouseEnter={e=>e.currentTarget.style.background=T.redL} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                              <IcX size={13} color={T.red}/> {t("procurement.close_with_reason")}
                            </button>
                            )}
                          </div>
                        </>)}
                      </div>
                    </div>
                  ))}
                </>
              )}

              {/* Received tab — with partial color coding */}
              {mrTab==="Received"&&(
                <>
                  {filteredMRs.length===0&&<div style={{textAlign:"center",padding:"48px",color:T.t4}}><IcChk size={30} color={T.b2}/><div style={{marginTop:10,fontSize:13,color:T.t3}}>{t("procurement.no_received_items")}</div></div>}
                  <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"70px 1fr 90px 1fr 140px",padding:"7px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}>
                    {["MR#","Material","Qty","Project","Status"].map((h,i)=><span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{h}</span>)}
                  </div>
                  {filteredMRs.map(m=>{
                    const isPartial=m.matStatus==="PartialReceived";
                    // For partial: percent of approved qty actually received.
                    // For full: 100. Guard against divide-by-zero + null receivedQty.
                    const recd = isPartial ? (m.receivedQty || 0) : (m.qty || 0);
                    const pct = (m.qty && recd) ? Math.min(100, Math.round((recd/m.qty)*100)) : (isPartial ? 0 : 100);
                    const accentColor=isPartial?T.amb:T.grn;
                    return(
                      <div key={m.id} style={{display:"grid",gridTemplateColumns:"70px 1fr 90px 1fr 140px",padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",borderLeft:`3px solid ${accentColor}`,transition:"background 0.1s",cursor:"pointer"}}
                        onClick={e=>{if(e.target.closest("button,input"))return;setSelMR(m);}}
                        onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                        <div>
                          <div style={{fontSize:10,color:T.t4}}>{m.date}<DarjTag at={m.created_at} biz={m.created_at}/></div>
                          <div style={{fontSize:10.5,fontWeight:700,color:T.blu,fontFamily:"monospace"}}>{m.id}</div>
                        </div>
                        <div>
                          <div style={{fontSize:13,fontWeight:500,color:T.t1}}>{m.item}</div>
                          {m.vendor&&<div style={{fontSize:11,color:T.t3}}>{m.vendor}</div>}
                        </div>
                        <div>
                          <div style={{fontSize:14,fontWeight:700,color:isPartial?T.amb:T.grn}}>{isPartial ? recd : (m.receivedQty||m.qty)}</div>
                          <div style={{fontSize:10,color:T.t4}}>{m.unit}</div>
                          {isPartial&&<div style={{fontSize:9.5,color:T.amb}}>of {m.qty}</div>}
                          {!isPartial&&Number(m.balance_closed_qty)>0&&<div style={{fontSize:9.5,color:T.t4}}>{t("procurement.balance_closed_n", { qty: Number(m.balance_closed_qty), unit: m.unit||"" })}</div>}
                        </div>
                        <div>
                          <div style={{fontSize:12,color:T.t2}}>{m.project}</div>
                          {isPartial&&(
                            <div style={{marginTop:4}}>
                              <div style={{height:4,background:T.b1,borderRadius:2,width:100,overflow:"hidden"}}>
                                <div style={{height:"100%",width:`${pct}%`,background:T.amb,borderRadius:2}}/>
                              </div>
                              <div style={{fontSize:9.5,color:T.amb,marginTop:2}}>{t("procurement.pct_received", { pct })}</div>
                            </div>
                          )}
                        </div>
                        <div>
                          {isPartial?(
                            <span style={{display:"inline-flex",alignItems:"center",gap:5,padding:"3px 10px",borderRadius:20,background:T.ambL,border:`1px solid ${T.ambM}`,fontSize:11,fontWeight:600,color:T.amb}}>
                              <IcHalf size={11} color={T.amb}/>{t("procurement.partial_pct", { pct })}</span>
                          ):(
                            <span style={{display:"inline-flex",alignItems:"center",gap:5,padding:"3px 10px",borderRadius:20,background:T.grnL,border:`1px solid ${T.grnM}`,fontSize:11,fontWeight:600,color:T.grn}}>
                              <IcChk size={11} color={T.grn}/> {t("common.received")}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}

              {/* Rejected tab */}
              {mrTab==="Rejected"&&(
                <>
                  {filteredMRs.length===0&&<div style={{textAlign:"center",padding:"48px",color:T.t4}}><IcBan size={30} color={T.b2}/><div style={{marginTop:10,fontSize:13,color:T.t3}}>{t("procurement.no_rejected_requests")}</div></div>}
                  {filteredMRs.map(m=>(
                    <div key={m.id} style={{display:"grid",gridTemplateColumns:"70px 1fr 90px 1fr",padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",borderLeft:`3px solid ${T.red}`,transition:"background 0.1s",cursor:"pointer"}}
                      onClick={e=>{if(e.target.closest("button,input"))return;setSelMR(m);}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                      <div>
                        <div style={{fontSize:10,color:T.t4}}>{m.date}<DarjTag at={m.created_at} biz={m.created_at}/></div>
                        <div style={{fontSize:10.5,fontWeight:700,color:T.red,fontFamily:"monospace"}}>{m.id}</div>
                      </div>
                      <div>
                        <div style={{fontSize:13,fontWeight:500,color:T.t1}}>{m.item}</div>
                        <div style={{fontSize:11,color:T.t3}}>{m.project} · {m.requestedBy}</div>
                      </div>
                      <div>
                        <div style={{fontSize:14,fontWeight:700,color:T.t2}}>{m.qty}</div>
                        <div style={{fontSize:10,color:T.t4}}>{m.unit}</div>
                      </div>
                      <div style={{padding:"5px 10px",background:T.redL,borderRadius:6,border:`1px solid ${T.redM}`}}>
                        <div style={{fontSize:11,color:T.red}}>{m.rejectedReason||t("common.rejected")}</div>
                      </div>
                    </div>
                  ))}
                </>
              )}
              {mrTab==="Closed"&&(
                <>
                  {filteredMRs.length===0&&<div style={{textAlign:"center",padding:"48px",color:T.t4}}><div style={{fontSize:28,marginBottom:6}}>⊘</div><div style={{marginTop:6,fontSize:13,color:T.t3}}>{t("procurement.no_closed_requests")}</div><div style={{fontSize:11,color:T.t4,marginTop:4}}>{t("procurement.mrs_that_were_manually_closed_before")}</div></div>}
                  {filteredMRs.map(m=>(
                    <div key={m.id} style={{display:"grid",gridTemplateColumns:"70px 1fr 90px 1.5fr 90px",padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",borderLeft:`3px solid ${T.t3}`,transition:"background 0.1s",cursor:"pointer",gap:8}}
                      onClick={e=>{if(e.target.closest("button,input"))return;setSelMR(m);}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                      <div>
                        <div style={{fontSize:10,color:T.t4}}>{m.date}<DarjTag at={m.created_at} biz={m.created_at}/></div>
                        <div style={{fontSize:10.5,fontWeight:700,color:T.t3,fontFamily:"monospace"}}>{m.id}</div>
                      </div>
                      <div>
                        <div style={{fontSize:13,fontWeight:500,color:T.t1}}>{m.item}</div>
                        <div style={{fontSize:11,color:T.t3}}>{m.project} · {m.requestedBy}</div>
                      </div>
                      <div>
                        <div style={{fontSize:14,fontWeight:700,color:T.t2}}>{m.qty}</div>
                        <div style={{fontSize:10,color:T.t4}}>{m.unit}</div>
                      </div>
                      <div style={{padding:"6px 10px",background:"#FEF3C7",borderRadius:6,border:"1px solid #FDE68A"}}>
                        <div style={{fontSize:9,fontWeight:700,color:"#92400E",textTransform:"uppercase",letterSpacing:".3px",marginBottom:2}}>{t("common.reason")}</div>
                        <div style={{fontSize:11,color:"#92400E",lineHeight:1.4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.closed_reason || "—"}</div>
                      </div>
                      <div style={{textAlign:"right"}}>
                        {m.closed_at && <div style={{fontSize:10,color:T.t4}}>{t("common.closed")}</div>}
                        {m.closed_at && <div style={{fontSize:11,color:T.t3,fontWeight:500}}>{new Date(m.closed_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"})}</div>}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}

        {/* ═══════════ PO TAB ═══════════ */}
        {!loading&&tab==="po"&&(
          <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
            {/* Filter bar */}
            <div style={{background:T.surface,borderRadius:8,padding:"7px 10px",marginBottom:8,border:`1px solid ${T.b1}`,display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",flexShrink:0}}>
              <div style={{position:"relative",flex:1,minWidth:160}}>
                <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={13} color={T.t4}/></span>
                <input value={poSearch} onChange={e=>setPoSearch(e.target.value)} placeholder={t("procurement.search_po_vendor_project")}
                  style={{width:"100%",height:31,padding:"0 8px 0 27px",borderRadius:6,border:`1.5px solid ${poSearch?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:poSearch?T.bluL:T.surface}}/>
              </div>
              {[{val:poStatusF,set:setPoStatusF,opts:["All","Open","Closed"],def:"Status"},{val:poApprovalF,set:setPoApprovalF,opts:["All","Draft","Approved"],def:"Approval"}].map(({val,set,opts,def},i)=>(
                <div key={i} style={{position:"relative"}}>
                  <PickSelect value={val} onChange={e=>set(e.target.value)} style={{height:31,padding:"0 22px 0 9px",borderRadius:6,border:`1.5px solid ${val!=="All"?T.blu:T.b1}`,background:val!=="All"?T.bluL:T.surface,fontSize:11.5,color:val!=="All"?T.blu:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit",minWidth:100,appearance:"none",WebkitAppearance:"none"}}>
                    {opts.map(o=><option key={o} value={o}>{o==="All"?`All ${def}`:o}</option>)}
                  </PickSelect>
                  <IcDown size={10} color={T.t4} style={{position:"absolute",right:5,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}/>
                </div>
              ))}
              <span style={{fontSize:11,color:T.t4}}>{t("procurement.filteredpos_pos", { filteredPOs: filteredPOs.length })}</span>
            </div>
            {/* PO list */}
            <div style={{flex:1,overflowY:"auto",overflowX:"hidden",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"90px 160px 1fr 130px 90px 100px 110px 106px",padding:"7px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`,position:"sticky",top:0,zIndex:10}}>
                {["PO#","Vendor","Project","Site","Status","Approval","Amount","Actions"].map((h,i)=><span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{h}</span>)}
              </div>
              {filteredPOs.map(po=>{
                const ps=PO_STATUS[po.poStatus]||PO_STATUS.Open;
                const dispLbl=displayPOStatus(po);
                const as=APPR_STATUS[dispLbl]||APPR_STATUS.Draft;
                const borderC=po.approval==="Revision"?"#1D4ED8":po.approval==="Rejected"?T.red:po.approval==="Draft"?T.amb:dispLbl==="Ordered"?"#7C3AED":dispLbl==="PartiallyReceived"?"#0891B2":dispLbl==="Received"?T.grn:"transparent";
                return(<div key={po.id}>
                  <div onClick={()=>setSelPO(po)} style={{display:"grid",gridTemplateColumns:"90px 160px 1fr 130px 90px 100px 110px 106px",padding:"10px 14px",borderBottom:po.reviewNote?"none":`1px solid ${T.b1}`,alignItems:"center",cursor:"pointer",borderLeft:`3px solid ${borderC}`,transition:"background 0.1s"}}
                    onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                    <div style={{minWidth:0}}>
                      <div style={{fontSize:12,fontWeight:700,color:T.blu,fontFamily:"monospace"}}>{po.poNum||("PO-"+po.id)}</div>
                      <div style={{fontSize:10,color:T.t4}}>{po.date}<DarjTag at={po.createdAt} biz={po.createdAt}/></div>
                    </div>
                    <span style={{fontSize:12,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{po.vendor}</span>
                    <span style={{fontSize:11.5,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{po.project}</span>
                    <span style={{fontSize:11.5,color:T.t3}}>{po.deliverySite}</span>
                    <Pill label={po.poStatus} c={ps.c} bg={ps.bg} brd={ps.brd}/>
                    <Pill label={PO_PILL_LABEL[dispLbl]||dispLbl} c={as.c} bg={as.bg} brd={as.brd}/>
                    <span style={{fontSize:13,fontWeight:600,color:T.t1}}>₹{fmtN(po.amount)}</span>
                    <div style={{display:"flex",gap:4}}>
                      {po.approval==="Draft"&&canApprovePO(po.id)&&<button onClick={e=>{e.stopPropagation();approvePO(po.id);}} title={t("procurement.approve_po")} style={{width:26,height:26,borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}><IcChk size={13} color={T.grn}/></button>}
                      {po.approval==="Revision"&&pEdit&&<button onClick={e=>{e.stopPropagation();setEditPo(po);setShowCreatePO(true);}} title={t("procurement.edit_po_and_resubmit_for_approval")} style={{height:26,padding:"0 9px",borderRadius:6,background:"#DBEAFE",border:"1px solid #93C5FD",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:3,color:"#1D4ED8",fontSize:10.5,fontWeight:700}}>{t("procurement.edit_resubmit_2")}</button>}
                      {/* Approve ke baad agla kadam ORDER hai (vendor ko bhejo) — receive tab jab order ho chuka */}
                      {poCanOrder(po)&&pEdit&&<button onClick={e=>{e.stopPropagation();setSendToVendorTarget(po);}} title={t("procurement.send_to_vendor")} style={{height:26,padding:"0 9px",borderRadius:6,background:T.bluL,border:`1px solid ${T.blu}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4,color:T.blu,fontSize:10.5,fontWeight:700,whiteSpace:"nowrap"}}><IcTruck size={12} color={T.blu}/>{t("procurement.order_btn")}</button>}
                      {poCanReceive(po)&&pReceive&&<button onClick={e=>{e.stopPropagation();setGrnTarget(po);}} title={t("common.record_grn")} style={{width:26,height:26,borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}><IcGRN size={13} color={T.amb}/></button>}
                      {/* ⋮ — Order split (11 Oct 2026). Approved / Ordered PO, Procurement Edit. */}
                      {poCanSplit(po)&&pEdit&&<div style={{position:"relative"}}>
                        <button onClick={e=>{e.stopPropagation();setPoMenu(poMenu===po.id?null:po.id);}} title={t("common.actions")}
                          style={{width:26,height:26,borderRadius:6,background:poMenu===po.id?T.surfaceB:"none",border:`1px solid ${poMenu===po.id?T.b1:"transparent"}`,color:T.t3,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,lineHeight:1,fontWeight:700}}>⋮</button>
                        {poMenu===po.id&&(<>
                          <div onClick={e=>{e.stopPropagation();setPoMenu(null);}} style={{position:"fixed",inset:0,zIndex:50}}/>
                          <div style={{position:"absolute",right:0,top:30,background:T.surface,border:`1px solid ${T.b1}`,borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,0.14)",zIndex:51,width:190,overflow:"hidden"}}>
                            <button onClick={e=>{e.stopPropagation();setPoMenu(null);setSplitTarget(po);}}
                              style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"10px 13px",border:"none",background:"none",color:T.t1,fontSize:12.5,fontWeight:600,cursor:"pointer",textAlign:"left"}}
                              onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                              <IcFlow size={13} color={T.t2}/> {t("procurement.split_title")}
                            </button>
                            <button onClick={e=>{e.stopPropagation();setPoMenu(null);setDivertTarget(po);}}
                              style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"10px 13px",border:"none",borderTop:`1px solid ${T.b1}`,background:"none",color:T.t1,fontSize:12.5,fontWeight:600,cursor:"pointer",textAlign:"left"}}
                              onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                              <IcTruck size={13} color={T.t2}/> {t("procurement.divert_title")}
                            </button>
                          </div>
                        </>)}
                      </div>}
                    </div>
                  </div>
                  {po.reviewNote&&(po.approval==="Revision"||po.approval==="Rejected")&&(
                    <div style={{padding:"6px 14px 10px",borderBottom:`1px solid ${T.b1}`,borderLeft:`3px solid ${borderC}`,background:po.approval==="Rejected"?T.redL:"#EFF6FF"}}>
                      <span style={{fontSize:9.5,fontWeight:700,color:po.approval==="Rejected"?T.red:"#1D4ED8",textTransform:"uppercase",letterSpacing:".3px",marginRight:6}}>{po.approval==="Rejected"?t("procurement.rejected"):t("procurement.revision_requested")}</span>
                      <span style={{fontSize:11,color:T.t2,fontStyle:"italic"}}>"{po.reviewNote}"</span>
                      {po.reviewedBy&&<span style={{fontSize:10,color:T.t4,marginLeft:6}}>{t("procurement.by_reviewedby", { reviewedBy: po.reviewedBy })}</span>}
                    </div>
                  )}
                </div>);
              })}
              {filteredPOs.length===0&&<div style={{textAlign:"center",padding:"48px",color:T.t4}}><IcPO size={32} color={T.b2}/><div style={{marginTop:10,fontSize:13,color:T.t3}}>{t("procurement.no_pos_match_filters")}</div></div>}
            </div>
          </div>
        )}

        {/* ═══════════ RFQ TAB ═══════════ */}
        {!loading&&tab==="rfq"&&(
          <div style={{flex:1,overflowY:"auto"}}>
            {rfqs.map(rfq=>{
              const rs=RFQ_STATUS[rfq.status]||RFQ_STATUS.Draft;
              const submitted=rfq.vendors.filter(v=>v.status==="Submitted").length;
              return(<div key={rfq.id} style={{background:T.surface,borderRadius:8,border:`1px solid ${rfq.locked?T.grnM:T.b1}`,marginBottom:8,overflow:"hidden",boxShadow:rfq.locked?"0 2px 8px rgba(5,150,105,0.1)":"0 1px 3px rgba(0,0,0,0.04)"}}>
                <div style={{padding:"12px 16px",display:"flex",alignItems:"center",gap:12,cursor:"pointer",borderLeft:rfq.locked?`3px solid ${T.grn}`:"3px solid transparent"}} onClick={()=>setSelRFQ(rfq)}>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
                      <span style={{fontSize:13,fontWeight:700,color:T.t1}}>{rfq.id}</span>
                      <Pill label={rfq.status} c={rs.c} bg={rs.bg} brd={rs.brd}/>
                      {rfq.locked&&<span style={{background:T.grnL,color:T.grn,fontSize:9.5,fontWeight:700,padding:"1px 7px",borderRadius:20,border:`1px solid ${T.grnM}`}}>{t("procurement.locked_locked", { locked: rfq.locked })}</span>}
                    </div>
                    <div style={{fontSize:11.5,color:T.t3}}>{rfq.project} · {rfq.items.length} item{rfq.items.length>1?"s":""}</div>
                    {rfq.bidEnd&&<div style={{fontSize:10.5,color:T.t4}}>{t("procurement.bidding_bidstart_bidend", { bidStart: rfq.bidStart, bidEnd: rfq.bidEnd })}</div>}
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:11.5,color:T.t3}}>{submitted}/{rfq.vendors.length} responded</div>
                    <div style={{height:4,background:T.b1,borderRadius:2,width:80,marginTop:5,overflow:"hidden"}}>
                      <div style={{height:"100%",width:rfq.vendors.length?`${(submitted/rfq.vendors.length)*100}%`:"0%",background:T.blu,borderRadius:2}}/>
                    </div>
                    <div style={{display:"flex",gap:5,marginTop:6,justifyContent:"flex-end"}}>
                      {rfq.status==="Draft"&&pEdit&&<button onClick={e=>{e.stopPropagation();publishRFQ(rfq.id);}} style={{padding:"3px 10px",borderRadius:5,background:T.bluL,border:`1px solid ${T.bluM}`,color:T.blu,fontSize:10.5,fontWeight:600,cursor:"pointer"}}>{t("procurement.publish")}</button>}
                      {rfq.locked&&pCreate&&<button onClick={e=>{e.stopPropagation();createPOFromRFQ(rfq);}} style={{padding:"3px 10px",borderRadius:5,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:10.5,fontWeight:600,cursor:"pointer"}}>{t("procurement.create_po_2")}</button>}
                    </div>
                  </div>
                </div>
              </div>);
            })}
          </div>
        )}

        {/* ═══════════ TRANSFERS TAB (same as Warehouse) ═══════════ */}
        {!loading&&tab==="transfer"&&<CompanyTransfersTab/>}
      </div>

      {/* ═══ MODALS ═══ */}
      {selPO&&<PODetailDrawer po={selPO} onClose={()=>setSelPO(null)} onApprove={canApprovePO(selPO.id)?(id)=>{approvePO(id);setSelPO(p=>p?{...p,approval:"Approved"}:p);}:null} onShare={(po)=>{setShareTarget(po);setSelPO(null);}} onGRN={pReceive?(po)=>{setGrnTarget(po);setSelPO(null);}:null}
        onSendToVendor={pEdit?(po)=>{setSendToVendorTarget(po);}:null}
        onSplit={pEdit?(d)=>{setSplitTarget(pos.find(x=>String(x.id)===String(d.id))||d);setSelPO(null);}:null}
        onDivert={pEdit?(d)=>{setDivertTarget(pos.find(x=>String(x.id)===String(d.id))||d);setSelPO(null);}:null}
        onEdit={pEdit?(po)=>{setEditPo(po);setShowCreatePO(true);setSelPO(null);}:null}
        onCancel={!pApprove?null:async(po)=>{
          let res=await api.patch("/procurement/pos/"+po.id+"/cancel",{});
          // PO ki gadi kaante par tuli khadi ho to pehle poochho (server 409 open_trucks)
          if(res?.code==="open_trucks"){
            if(!await window.confirmAsync(res.message)) return;
            res=await api.patch("/procurement/pos/"+po.id+"/cancel",{cancel_trucks:true});
          }
          if(res.success){
            setPOs(p=>p.map(x=>x.id===po.id?{...x,poStatus:"Cancelled"}:x));
            setSelPO(p=>p?{...p,poStatus:"Cancelled"}:p);
          } else alert(res.message||"Cancel failed");
        }}/>}
      {shareTarget&&<ShareModal rfq={{id:shareTarget.id,project:shareTarget.project,vendors:VENDORS.slice(0,3).map(n=>({name:n,status:"Pending",rates:[]}))}} onClose={()=>setShareTarget(null)}/>}
      {/* srcMr: line ki MR (maang ki photo, asset ka spec); vendorPhone: party list se — dono message me jaate hain */}
      {sendToVendorTarget&&<SendToVendorModal po={sendToVendorTarget}
        srcMr={(id)=>mrs.find(m=>String(m.id)===String(id))||null}
        vendorPhone={vendorPhone(dbVendors,sendToVendorTarget.vendor)}
        onClose={()=>setSendToVendorTarget(null)}
        onSent={()=>{
          // Update local state — flip orderStatus to Ordered
          setPOs(p=>p.map(x=>x.id===sendToVendorTarget.id?{...x,orderStatus:"Ordered",sentAt:new Date().toISOString()}:x));
          setSelPO(p=>p&&p.id===sendToVendorTarget.id?{...p,orderStatus:"Ordered"}:p);
        }}/>}
      {grnTarget&&<GRNModal po={grnTarget} onClose={()=>setGrnTarget(null)} onSave={saveGRN}/>}
      {splitTarget&&<SplitOrderModal po={splitTarget} dbProjects={dbProjects} initLineId={splitLine} onClose={()=>{setSplitTarget(null);setSplitLine(null);}}
        onDone={(res)=>{
          // PO ki lines + nayi MR dono badle — poori list taaza
          setSplitTarget(null); setSplitLine(null);
          if(res?.data) setPOs(p=>p.map(x=>x.id===res.data.id?mapPO(res.data):x));
          loadAll();
          if(res?.message) window.alert(res.message);
        }}/>}
      {divertTarget&&<DivertPOModal po={divertTarget} dbProjects={dbProjects} onClose={()=>setDivertTarget(null)}
        onDone={(res)=>{
          // Lines + MR + PO ki jagah badli — poori list taaza
          setDivertTarget(null);
          if(res?.data) setPOs(p=>p.map(x=>x.id===res.data.id?mapPO(res.data):x));
          loadAll();
          if(res?.message) window.alert(res.message);
        }}/>}
      {mrSplitTarget&&<SplitMRModal mr={mrSplitTarget} dbProjects={dbProjects} onClose={()=>setMrSplitTarget(null)}
        onDone={(res)=>{
          setMrSplitTarget(null);
          loadAll();
          if(res?.message) window.alert(res.message);
        }}/>}
      {selRFQ&&<RFQDetailDrawer rfq={selRFQ} onClose={()=>setSelRFQ(null)} onPunch={pCreate?(vi)=>{setPunchTarget(selRFQ);setPunchVendorIdx(vi);setSelRFQ(null);}:null} onLock={pEdit?(vName)=>{lockRFQ(selRFQ.id,vName);setSelRFQ(r=>r?{...r,locked:vName}:r);}:null} onPublish={pEdit?(id)=>{publishRFQ(id);setSelRFQ(r=>r?{...r,status:"Published",bidStart:"Today",bidEnd:"+5 days"}:r);}:null} onCreatePO={pCreate?(r)=>{setSelRFQ(null);createPOFromRFQ(r);}:null}/>}
      {punchTarget&&punchVendorIdx!=null&&<PunchQuoteModal rfq={punchTarget} vendorIndex={punchVendorIdx} onSave={(vi,rates)=>savePunch(punchTarget.id,vi,rates)} onClose={()=>{setPunchTarget(null);setPunchVendorIdx(null);}}/>}
      {showCreateRFQ&&<CreateRFQModal dbProjects={dbProjects} dbStores={dbStores} dbVendors={dbVendors} onClose={()=>setShowCreateRFQ(false)} onSave={async(form,validItems,vendors)=>{
        const res=await api.post("/procurement/rfqs",{
          project_id:storeIdOf(form.projectId)?0:(form.projectId||null),
          warehouse_id:storeIdOf(form.projectId),
          project_name:form.project||null,
          bid_end_date:form.bidEnd||null,
          vendor_names:vendors,
          items:validItems.map(it=>({description:it.desc,quantity:Number(it.qty),unit:it.unit||"Nos"})),
        });
        if(res.success){
          const rRes=await api.get("/procurement/rfqs");
          if(rRes.success)setRFQs(rRes.data.map(mapRFQ));
          setShowCreateRFQ(false);
        } else alert(res.message||"RFQ create failed");
      }}/>}
      {approveTgt&&<ApproveMRModal mr={approveTgt} onSave={saveApproveMR} onClose={()=>setApproveTgt(null)}/>}
      {rejectTgt&&<RejectMRModal mr={rejectTgt} onSave={saveRejectMR} onClose={()=>setRejectTgt(null)}/>}
      {markRecvTgt&&<MarkReceivedModal mr={markRecvTgt} onSave={saveMarkReceived} onClose={()=>setMarkRecvTgt(null)}/>}
      {/* MR detail drawer — opens on row click in any MR tab. Admin can edit/delete. */}
      <MRDetailDrawer
        mr={selMR}
        vendors={dbVendors}
        onClose={()=>setSelMR(null)}
        onSplit={pEdit&&selMR&&mrCanSplit(selMR)?()=>{const m=selMR;setSelMR(null);openMrSplit(m);}:null}
        onChanged={async()=>{
          // Reload MRs from server so the row reflects changes
          try{
            const r=await api.get("/procurement/mrs");
            if(r.success) setMRs(r.data.map(mapMR));
          }catch(e){}
        }}
      />
      {showBulkOrder&&selectedItems.length>0&&<BulkOrderModal items={selectedItems} onSave={saveBulkOrder} onClose={()=>setShowBulkOrder(false)} dbVendors={dbVendors}
        onWarehouseIssued={async(mrNos)=>{
          alert(`${mrNos.length} store MR(s) created — Store → Requests tab me approve+issue karein:\n${mrNos.join(", ")}`);
          setShowBulkOrder(false);
          // Selection state is `selected` (object map), not `selectedIds` —
          // earlier reference threw: "setSelectedIds is not defined".
          setSelected({});
          const mRes = await api.get("/procurement/mrs");
          if (mRes.success) setMRs(mRes.data.map(mapMR));
        }}/>}
      {showCreatePO&&<CreatePOModal dbProjects={dbProjects} dbStores={dbStores} dbVendors={dbVendors} editPo={editPo} prefillVendor={createPOVendor} onClose={()=>{setShowCreatePO(false);setCreatePOPrefill(null);setCreatePOVendor("");setEditPo(null);}} onSave={async(newPO)=>{
        // EDIT mode — PUT existing PO + flip back to Draft + create fresh approval entry
        // Sanitize date: only valid YYYY-MM-DD reaches backend (no "TBD" / empty / formatted strings)
        const validDate = (d) => d && /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? d : null;
        // Send the party ID alongside the name so a later vendor rename can
        // never detach the PO from its party. The vendor field is a picker, so
        // an exact name match against the loaded party list is the id; a
        // hand-typed name yields null and the backend resolves by name as before.
        const vendorPartyId = (dbVendors.find(v =>
          String(v?.name||"").trim().toLowerCase() === String(newPO.vendor||"").trim().toLowerCase()
        )||{}).id || null;
        if (newPO.editPoId) {
          const res = await api.put("/procurement/pos/"+newPO.editPoId,{
            vendor_name: newPO.vendor,
            vendor_party_id: vendorPartyId,
            // Bina project (godown restock MR) = 0, "koi project nahi" — pehle 1 jaata tha,
            // jo kisi aur company ka project bhi ho sakta hai; server ab use rokta hai (MAT-02).
            project_id: newPO.storeId ? 0 : (newPO.projectId || 0),
            warehouse_id: newPO.storeId || null,
            project_name: newPO.project,
            delivery_site: newPO.deliverySite,
            expected_delivery: validDate(newPO.delivery),
            items: newPO.items.map(it=>({
              description:it.desc, hsn_code:it.hsn,
              quantity:it.qty, unit:it.unit, rate:it.rate,
              project_id: it.project_id||null,
              project_name: it.project_name||null,
              delivery_site: it.delivery_site||null,
              linked_mr_id: it.linked_mr_id||null,
            })),
            notes: newPO.notes||"",
            receiving_contacts: newPO.receivingContacts||[],
          });
          if (!res.success) {
            alert(res.message||"Update failed");
            // Line ki unit MR se alag (PO_UNIT_NE_MR) — modal us line ki unit MR wali kar de (10 Oct 2026, D review)
            return res.code==="PO_UNIT_NE_MR" ? {unitFix:res.data} : undefined;
          }
          // If was in Revision, flip to Draft + re-submit for approval
          const wasRevision = editPo?.approval === "Revision";
          if (wasRevision) {
            await api.patch("/procurement/pos/"+newPO.editPoId+"/resubmit",{});
            try {
              await api.post("/approvals/submit",{
                module:"Purchase Order (PO)",
                ref_id: newPO.editPoId,
                ref_no: editPo?.poNum||"",
                title: newPO.vendor + " - " + (newPO.items||[]).length + " items (revised)",
                amount: res.data.total_amount || 0,
                project_id: newPO.storeId ? null : (newPO.projectId || null),
                project_name: newPO.project || "",
              });
            } catch(_){}
          }
          setPOs(prev=>prev.map(x=>x.id===newPO.editPoId?{...mapPO(res.data),approval: wasRevision?"Draft":x.approval}:x));
          setShowCreatePO(false);
          setEditPo(null);
          return;
        }
        // CREATE mode — POST new PO
        const linked_mr_ids = (createPOPrefill||[]).map(m=>m.id).filter(Boolean);
        const res = await api.post("/procurement/pos",{
          vendor_name: newPO.vendor,
          vendor_party_id: vendorPartyId,
          // Bina project (godown restock MR) = 0 — 1 nahi (MAT-02).
          project_id: newPO.storeId ? 0 : (newPO.projectId || (createPOPrefill||[])[0]?.project_id || 0),
          warehouse_id: newPO.storeId || null,
          project_name: newPO.project,
          delivery_site: newPO.deliverySite,
          expected_delivery: validDate(newPO.delivery),
          linked_mr_ids,
          // Har line apni MR ke saath — pehle yahan sirf naam jaata tha aur server
          // naam milaa kar MR dhoondhta tha; line ka naam badla to jod toot jaata
          // (asset ki kharid me tab store incharge ko "order ho chuka" dikhta hi
          // nahi). Edit wala raasta ye pehle se bhejta hai.
          items: newPO.items.map(it=>({description:it.desc,hsn_code:it.hsn,quantity:it.qty,unit:it.unit,rate:it.rate,linked_mr_id:it.linked_mr_id||null,
            project_id:it.project_id||null,project_name:it.project_name||null,delivery_site:it.delivery_site||null})),
          notes: newPO.notes||"",
          receiving_contacts: newPO.receivingContacts||[],
        });
        if(res.success){
          // Submit for approval
          api.post("/approvals/submit", {
            module: "Purchase Order (PO)",
            ref_id: res.data.id,
            ref_no: res.data.po_number || "",
            title: newPO.vendor + " - " + (newPO.items||[]).length + " items",
            amount: res.data.total_amount || newPO.items.reduce((s,it)=>(s+(it.qty||0)*(it.rate||0)),0),
            project_id: newPO.storeId ? null : (newPO.projectId || (createPOPrefill||[])[0]?.project_id || null),
            project_name: newPO.project || "",
          }).catch(e => console.error("Approval submit:", e))
            .finally(reloadApprMy);   // is naye PO par kiska turn hai — ab pata chale
          // PO created as Draft — MRs stay in Approved tab until admin approves PO
          setPOs(prev=>[mapPO(res.data),...prev]);
        } else {
          // Server ne mana kiya (vendor/receiving contact/validation) — us PO
          // ko list me daalna jhooth hoga. Wajah dikhao aur modal khula rakho
          // taki user wahin theek kar sake.
          alert(res.message||"PO create failed");
          // Same: PO_UNIT_NE_MR par line ki unit MR wali (10 Oct 2026, D review)
          return res.code==="PO_UNIT_NE_MR" ? {unitFix:res.data} : undefined;
        }
        setShowCreatePO(false);
        setCreatePOPrefill(null);
        setCreatePOVendor("");
        setSelected({});
        setMrTab("Ordered");
      }} prefillItems={createPOPrefill}/>}
    </div>
  );
}

export default ProcurementModule;

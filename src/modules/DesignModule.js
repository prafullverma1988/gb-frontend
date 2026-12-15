import { useState, useEffect, useCallback } from "react";
import PickSelect from "../components/PickSelect";
import api from "../config/api";
import apiCache from "../utils/apiCache";
import uploadManager from "../utils/uploadManager";
import useDebounce from "../utils/useDebounce";
import SearchSelect from "../components/SearchSelect";
import { Avatar, Credit, fmtTimeAgo } from "../components/Credit";
import RevisionNoteModal from "../components/RevisionNoteModal";
import { canApproveAction } from "../utils/approvalAuthority";
import { can } from "../utils/perms";
import { t } from "../i18n";
import { companyName } from "../utils/companyName";
import { cld } from "../utils/cloudinary";
import DrawingReview from "../components/DrawingReview";
import DesignNeedsTab from "./DesignNeedsTab";
import { currentUser } from "../utils/perms";

// Drawing ka status badalna = approval ka faisla. Server ise
// requireRole(admin/super_admin/manager/project_manager) + requirePerm("Design","edit")
// se rokta hai (routes/design.js → PATCH /drawings/:id/status). Screen par
// bhi theek wahi jaanch, taaki jiske paas haq nahi use button hi na mile.
const canDecideDesign = () => canApproveAction({
  roles: ["admin", "super_admin", "manager", "project_manager"],
  perm: ["Design", "edit"],
});
// Drawing kholna = app ke andar dekhna + mark (DrawingReview, 19 Oct 2026).
// Is file ke kai hisson se khulta hai — ek event, ek jagah sunte hain.
const openReview = (d) => window.dispatchEvent(new CustomEvent("design:review", { detail: d }));
// DWG / DXF browser me nahi khulte — saath me PDF zaroori (server bhi rokta hai).
const isCadFile = (f) => !!f && /\.(dwg|dxf)$/i.test(f.name || "");
const isPdfFile = (f) => !!f && /\.pdf$/i.test(f.name || "");
// PDF pehle chadhao, phir asli file — dono ke url saath bhejne hain.
const uploadWithPdf = ({ file, pdf, label, onDone, onError }) => {
  const main = (pdfUrl) => uploadManager.add({ file, folder: "gb_buildcon/drawings", label, onDone: (url) => onDone(url, pdfUrl), onError });
  if (!pdf) { main(null); return; }
  uploadManager.add({ file: pdf, folder: "gb_buildcon/drawings", label: label + " (PDF)", onDone: (pdfUrl) => main(pdfUrl), onError });
};

// ── ICONS ────────────────────────────────────────────────────────────
const Ic = ({d,d2,size=18,color="currentColor",sw=1.8,fill="none"}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <path d={d}/>{d2&&<path d={d2}/>}
  </svg>
);
const IcDraw   = p=><Ic {...p} d="M2 20h20M5 20V8l7-6 7 6v12M9 20v-5h6v5"/>;
const IcReq    = p=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>;
const IcRevise = p=><Ic {...p} d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>;
const IcCal    = p=><Ic {...p} d="M8 7V3M16 7V3M3 11h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z"/>;
const IcUpload = p=><Ic {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>;
const IcSearch = p=><Ic {...p} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/>;
const IcFilter = p=><Ic {...p} d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>;
const IcCheck  = p=><Ic {...p} d="M20 6L9 17l-5-5"/>;
const IcX      = p=><Ic {...p} d="M18 6L6 18M6 6l12 12"/>;
const IcEye    = p=><Ic {...p} d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 100 6 3 3 0 000-6z"/>;
const IcDown   = p=><Ic {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>;
const IcHist   = p=><Ic {...p} d="M12 8v4l3 3M3.05 11A9 9 0 102 12M3 4v4l2.5 2.5"/>;
const IcPin    = p=><Ic {...p} d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0zM12 10m-1 0a1 1 0 102 0 1 1 0 10-2 0"/>;
const IcRefresh= p=><Ic {...p} d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.36-3.36L23 10M1 14l5.09 4.36A9 9 0 0020.49 15"/>;
const IcAlert  = p=><Ic {...p} d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/>;

// ── THEME ────────────────────────────────────────────────────────────
const T = {
  bg:"#F1F4F8", surface:"#FFFFFF", surfaceB:"#F8FAFC",
  blu:"#2563EB", bluL:"#EFF6FF", bluM:"#BFDBFE",
  grn:"#059669", grnL:"#ECFDF5", grnM:"#A7F3D0",
  red:"#DC2626", redL:"#FEF2F2", redM:"#FECACA",
  amb:"#D97706", ambL:"#FFFBEB", ambM:"#FDE68A",
  pur:"#7C3AED", purL:"#F5F3FF", purM:"#DDD6FE",
  t1:"#111827", t2:"#374151", t3:"#6B7280", t4:"#9CA3AF",
  b1:"#E5E7EB", b2:"#D1D5DB",
  sb:"#0D1B2A",
};

// Baar-baar aane wale inline styles — ek jagah, is file ke andar hi.
const S = {
  label: {fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:4},
  labelLg: {fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:5},
  colHead: {fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.3px"},
  hint: {fontSize:11,color:T.t4,marginBottom:8},
  sub: {fontSize:11,color:T.t4,marginTop:2},
  subEllipsis: {fontSize:10.5,color:T.t4,marginTop:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},
  metaEllipsis: {fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},
  metaRow: {fontSize:11,color:T.t4,marginTop:2,display:"flex",gap:10,flexWrap:"wrap"},
  title: {fontSize:13,fontWeight:700,color:T.t1},
  filterRow: {display:"flex",gap:8,marginBottom:14,flexWrap:"wrap",alignItems:"center"},
  searchWrap: {position:"relative",flex:1,minWidth:160},
  searchInput: {width:"100%",padding:"7px 10px 7px 30px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit"},
  searchIcon: {position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"},
  headRow: {display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:10},
  grid2: {display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12},
  card: {background:T.surface,borderRadius:10,border:"1px solid "+T.b1,overflow:"hidden"},
  empty40: {textAlign:"center",padding:"40px",color:T.t4},
  empty50: {textAlign:"center",padding:"50px",color:T.t4},
  empty60: {textAlign:"center",padding:"60px",color:T.t4},
  emptyTitle: {fontSize:14,fontWeight:600,color:T.t2},
  linkBlue: {padding:"5px 10px",borderRadius:6,background:T.bluL,border:"1px solid "+T.bluM,color:T.blu,fontSize:11,fontWeight:600,textDecoration:"none"},
  linkGrey: {padding:"5px 10px",borderRadius:6,background:T.surfaceB,border:"1px solid "+T.b1,color:T.t3,fontSize:11,fontWeight:600,textDecoration:"none"},
  btnGreen: {padding:"4px 10px",borderRadius:6,background:T.grnL,border:"1px solid "+T.grnM,color:T.grn,fontSize:11,fontWeight:600,cursor:"pointer"},
};

const fmt = n => n>=10000000?`₹${(n/10000000).toFixed(1)}Cr`:n>=100000?`₹${(n/100000).toFixed(1)}L`:n>=1000?`₹${(n/1000).toFixed(0)}K`:`₹${n||0}`;
const fmtDate = d => d ? new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}) : "—";

const Pill = ({label,c,bg,size=10.5}) => (
  <span style={{fontSize:size,fontWeight:700,color:c,background:bg,padding:"2px 8px",borderRadius:20,whiteSpace:"nowrap"}}>{label}</span>
);

const STATUS_META = {
  "Pending":     {c:T.t3,  bg:"#F3F4F6"},
  "Approved":    {c:T.grn, bg:T.grnL},
  "Revision":    {c:T.amb, bg:T.ambL},
  "Rejected":    {c:T.red, bg:T.redL},
  "In Progress": {c:T.blu, bg:T.bluL},
  "Uploaded":    {c:T.grn, bg:T.grnL},
};
const PRIO_META = {
  "Urgent":{c:T.red,bg:T.redL},
  "High":  {c:T.amb,bg:T.ambL},
  "Normal":{c:T.blu,bg:T.bluL},
  "Low":   {c:T.t4, bg:"#F3F4F6"},
};

const CATS   = ["Architectural","Structural","Electrical","Plumbing","Interior","HVAC","Landscape","Approval"];
const TYPES  = ["Plan","Elevation","Section","Detail","3D","Diagram","Schedule","Site Plan"];
const STAGES = ["Concept","Schematic","Working","GFC","As-Built"];
const FLOORS = ["Ground","First","Second","Third","Roof","Basement","All Floors"];

// ── UPLOAD MODAL (standalone) ─────────────────────────────────────────
function UploadModal({ show, onClose, projects, dbTitles, dbCats, dbTypes, prefill, onUploaded }) {
  const CLOUD_NAME = "dd632nqfm";
  const PRESET     = "gb_buildcon_drawings";
  const [form,     setForm]     = useState({ project_id:"", title:"", category:"Architectural", drawing_type:"Plan", stage:"Working", floor:"", approval_required:false, note:"" });
  const [file,     setFile]     = useState(null);
  const [pdfFile,  setPdfFile]  = useState(null);
  const [uploading,setUploading]= useState(false);
  const [pct,      setPct]      = useState(0);
  const [err,      setErr]      = useState("");
  const [titleSearch, setTitleSearch] = useState("");

  useEffect(()=>{
    if(prefill) setForm(p=>({...p,...prefill}));
  },[prefill]);

  const filteredTitles = dbTitles.filter(t =>
    (!form.category || t.category===form.category) &&
    (t.title.toLowerCase().includes(titleSearch.toLowerCase()))
  );

  if (!show) return null;

  const upload = async () => {
    // project_id optional when linked to a request (e.g. lead-only house plan)
    if (!form.project_id && !prefill?.linked_request_id) { setErr(t("design.project_select_karo")); return; }
    if (!form.title.trim()) { setErr(t("design.title_required")); return; }
    if (!file) { setErr(t("design.file_select_karo")); return; }
    if (isCadFile(file) && !isPdfFile(pdfFile)) { setErr(t("dmark.cad_pdf_zaroori")); return; }

    // Capture form values before closing modal
    const capturedForm = { ...form };
    const capturedFile = file;
    const capturedPdf = isCadFile(file) ? pdfFile : null;
    const linkedRequestId = prefill?.linked_request_id || null;
    const proj = projects.find(p => p.id === parseInt(capturedForm.project_id));
    const fileSize = Math.round(capturedFile.size / 1024) + " KB";

    // ── CLOSE MODAL IMMEDIATELY — upload runs in background ──
    onClose();
    setFile(null); setPdfFile(null);
    setForm({ project_id: "", title: "", category: "Architectural", drawing_type: "Plan", stage: "Working", floor: "", approval_required: false, note: "" });
    setPct(0);

    // ── BACKGROUND UPLOAD via uploadManager ──
    uploadWithPdf({
      file: capturedFile,
      pdf: capturedPdf,
      label: capturedForm.title || capturedFile.name,
      onDone: async (url, pdfUrl) => {
        try {
          const res = await api.post("/design/drawings", {
            pdf_url:      pdfUrl || null,
            project_id:   capturedForm.project_id || null,
            project_name: proj?.name || "",
            title:        capturedForm.title,
            category:     capturedForm.category,
            drawing_type: capturedForm.drawing_type,
            stage:        capturedForm.stage || null,
            floor:        capturedForm.floor || null,
            approval_required: !!capturedForm.approval_required,
            note:         capturedForm.note || null,
            file_url:     url,
            file_size:    fileSize,
            linked_request_id: linkedRequestId,
          });
          if (res.success) {
            // Approval queue me server khud daalta hai (POST /design/drawings) —
            // "Approval Required" wali client ke "Approved" ke baad. Yahan se
            // /approvals/submit bhejne par wo client se pehle hi queue me aa jaati thi.
            // Pre-warm the approval badge: drawer's next open paints instantly.
            apiCache.refreshApprovals();
            // Auto-learn site location from live-camera presence
            // (best-effort, silently no-ops if GPS denied)
            const pid = capturedForm.project_id || res.data.project_id;
            if (pid) {
              api.recordPhotoPresence({
                project_id: pid,
                photo_url: res.data.file_url || res.data.url || null,
                source: "drawing_photo",
              }).catch(() => {});
            }
            // POST ka jawab project ka naam nahi deta — list me "—" na dikhe
            onUploaded({ ...res.data, project_name: res.data.project_name || proj?.name || null });
          }
        } catch (e) {
          console.error("Save drawing error:", e);
        }
      },
      onError: (msg) => {
        console.error("Drawing upload failed:", msg);
      },
    });
  };

  return (
    <>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:500,backdropFilter:"blur(2px)"}}/>
      <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
        background:T.surface,borderRadius:12,boxShadow:"0 24px 64px rgba(0,0,0,0.22)",
        zIndex:501,width:560,maxHeight:"92vh",display:"flex",flexDirection:"column",overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
        <div style={{background:T.sb,padding:"13px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div style={{fontSize:14,fontWeight:700,color:"white"}}>{t("design.upload_drawing")}</div>
          {!uploading&&<button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",fontSize:20,lineHeight:1}}>×</button>}
        </div>
        <div style={{flex:1,overflowY:"auto",padding:"16px"}}>
          {/* Project — locked when this upload is satisfying a Site Drawing
              Request from a specific project (linked_request_id is set).
              The drawing must belong to the requesting project. */}
          <div style={{marginBottom:12}}>
            <label style={S.label}>{t("common.project_2")}</label>
            {prefill?.linked_request_id ? (
              <div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 12px",borderRadius:7,border:`1.5px solid ${T.grnM}`,background:T.grnL}}>
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={T.grn} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}>
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/>
                </svg>
                <span style={{flex:1,fontSize:13,fontWeight:700,color:T.grn,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                  {projects.find(p => String(p.id) === String(form.project_id))?.name || "—"}
                </span>
                <span style={{fontSize:10,color:T.grn,fontWeight:600}}>{t("design.locked_from_request")}</span>
              </div>
            ) : (
              <SearchSelect value={form.project_id}
                options={projects.map(p=>({value:p.id,label:p.name}))}
                onChange={v=>setForm(p=>({...p,project_id:v}))}
                placeholder={t("common.select_project")}/>
            )}
          </div>
          {/* Category + Type */}
          <div style={S.grid2}>
            <div>
              <label style={S.label}>{t("common.category")}</label>
              <SearchSelect value={form.category}
                options={Array.from(new Set(dbCats.length>0?dbCats.map(c=>c.name):CATS))}
                onChange={v=>setForm(p=>({...p,category:v,title:""}))}
                placeholder={t("common.select_category")}/>
            </div>
            <div>
              <label style={S.label}>{t("common.type")}</label>
              <SearchSelect value={form.drawing_type}
                options={Array.from(new Set(dbTypes.length>0?dbTypes.map(t=>t.name):TYPES))}
                onChange={v=>setForm(p=>({...p,drawing_type:v}))}
                placeholder={t("common.select_type")}/>
            </div>
          </div>
          {/* Stage + Floor */}
          <div style={S.grid2}>
            <div>
              <label style={S.label}>{t("common.stage")}</label>
              <SearchSelect value={form.stage}
                options={STAGES}
                onChange={v=>setForm(p=>({...p,stage:v}))}
                placeholder={t("design.concept_schematic_working_gfc_as_built")}/>
            </div>
            <div>
              <label style={S.label}>{t("design.floor")}</label>
              <SearchSelect value={form.floor}
                options={FLOORS}
                onChange={v=>setForm(p=>({...p,floor:v}))}
                placeholder={t("design.floor_level")}/>
            </div>
          </div>
          {/* Approval Required */}
          <div style={{marginBottom:8,padding:"9px 11px",background:T.surfaceB,border:`1px solid ${T.b1}`,borderRadius:7,display:"flex",alignItems:"center",gap:10}}>
            <input type="checkbox" id="approvalReq" checked={!!form.approval_required}
              onChange={e=>setForm(p=>({...p,approval_required:e.target.checked}))}
              style={{width:15,height:15,cursor:"pointer"}}/>
            <label htmlFor="approvalReq" style={{flex:1,fontSize:12,color:T.t2,cursor:"pointer"}}>
              <b>{t("design.approval_required")}</b> {t("design.drawing_client_consultant_approval_ke_liye")}
            </label>
          </div>
          {form.approval_required && (
            <div style={{marginBottom:12,padding:"9px 11px",background:T.bluL,border:`1px solid ${T.bluM}`,borderLeft:`3px solid ${T.blu}`,borderRadius:7,display:"flex",alignItems:"flex-start",gap:9}}>
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={T.blu} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,marginTop:1}}>
                <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/>
              </svg>
              <div style={{fontSize:11,color:T.t2,lineHeight:1.5}}>
               {t("design.upload_ke_baad_drawing")} <b>{t("design.client_approval")}</b> {t("design.tab_me_jayegi_site_team_whatsapp")}
              </div>
            </div>
          )}
          {/* Title — searchable from library */}
          <div style={{marginBottom:12}}>
            <label style={S.label}>{t("design.drawing_title")}</label>
            <input value={form.title} onChange={e=>{setForm(p=>({...p,title:e.target.value}));setTitleSearch(e.target.value);}}
              placeholder={t("design.search_or_type_title")}
              list="drawing_titles_list"
              style={{width:"100%",padding:"8px 10px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
            <datalist id="drawing_titles_list">
              {filteredTitles.map(t=><option key={t.id} value={t.title}>{t.title} ({t.type})</option>)}
            </datalist>
            {filteredTitles.length>0&&form.title===""&&(
              <div style={{background:T.surfaceB,border:"1px solid "+T.b1,borderRadius:7,marginTop:4,maxHeight:140,overflowY:"auto"}}>
                {filteredTitles.slice(0,8).map(t=>(
                  <div key={t.id} onClick={()=>{setForm(p=>({...p,title:t.title,drawing_type:t.type||p.drawing_type}));setTitleSearch("");}}
                    style={{padding:"7px 10px",cursor:"pointer",fontSize:12,borderBottom:"1px solid "+T.b1,display:"flex",justifyContent:"space-between"}}
                    onMouseEnter={e=>e.currentTarget.style.background=T.bluL}
                    onMouseLeave={e=>e.currentTarget.style.background="none"}>
                    <span style={{fontWeight:500,color:T.t1}}>{t.title}</span>
                    <span style={{fontSize:10,color:T.t4}}>{t.type}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {/* File */}
          <div style={{marginBottom:12}}>
            <label style={S.label}>{t("common.file")}</label>
            <label style={{display:"block",border:"2px dashed "+(file?T.grn:T.b2),borderRadius:9,padding:"18px",textAlign:"center",background:file?T.grnL:T.surfaceB,cursor:"pointer"}}>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf" style={{display:"none"}} onChange={e=>{if(e.target.files[0]){setFile(e.target.files[0]);setPdfFile(null);setErr("");}}}/>
              {file?<div><div style={{fontSize:13,fontWeight:700,color:T.grn}}>✓ {file.name}</div><div style={S.sub}>{(file.size/1024).toFixed(0)} KB</div></div>
                :<div><div style={{fontSize:13,fontWeight:600,color:T.t2}}>{t("design.choose_file_or_drop")}</div><div style={S.sub}>{t("design.pdf_png_jpg_dwg_max_50mb")}</div></div>}
            </label>
            {isCadFile(file) && (
              <label style={{display:"flex",alignItems:"center",gap:8,marginTop:8,padding:"9px 12px",border:"1.5px dashed "+(pdfFile?T.grnM:T.ambM),borderRadius:8,background:pdfFile?T.grnL:T.ambL,cursor:"pointer"}}>
                <input type="file" accept=".pdf" style={{display:"none"}} onChange={e=>{if(e.target.files[0]){setPdfFile(e.target.files[0]);setErr("");}}}/>
                <span style={{fontSize:12.5,fontWeight:700,color:pdfFile?T.grn:T.amb}}>{pdfFile?("✓ "+pdfFile.name):t("dmark.cad_pdf_chuno")}</span>
              </label>
            )}
          </div>
          {/* Note */}
          <div>
            <label style={S.label}>{t("common.notes")}</label>
            <textarea value={form.note} onChange={e=>setForm(p=>({...p,note:e.target.value}))} placeholder={t("design.reviewer_ke_liye")} rows={2}
              style={{width:"100%",padding:"8px 10px",borderRadius:7,border:"1.5px solid "+T.b1,fontSize:12.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"none"}}/>
          </div>
          {uploading&&<div style={{marginTop:10}}><div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}><span style={{fontSize:11,color:T.t3}}>{t("common.uploading")}</span><span style={{fontSize:11,fontWeight:700,color:T.blu}}>{pct}%</span></div><div style={{height:5,background:T.b1,borderRadius:4,overflow:"hidden"}}><div style={{height:"100%",width:pct+"%",background:T.blu,borderRadius:4,transition:"width 0.3s"}}/></div></div>}
          {err&&<div style={{marginTop:8,padding:"7px 10px",background:T.redL,border:"1px solid "+T.redM,borderRadius:6,fontSize:12,color:T.red}}>{err}</div>}
        </div>
        <div style={{padding:"11px 16px",borderTop:"1px solid "+T.b1,background:T.surfaceB,display:"flex",gap:8,flexShrink:0}}>
          <button onClick={onClose} disabled={uploading} style={{flex:1,padding:"9px",borderRadius:7,background:T.surface,border:"1px solid "+T.b1,fontSize:12.5,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
          {(() => {
            // Project_id optional when this upload is satisfying a Site
            // Drawing Request — the request itself carries the link (often
            // lead-only, before a project even exists).
            const needProject = !prefill?.linked_request_id;
            const blocked = uploading || !file || !form.title || (needProject && !form.project_id);
            return (
              <button onClick={upload} disabled={blocked}
                style={{flex:2,padding:"9px",borderRadius:7,background:blocked?T.b1:T.blu,border:"none",color:"white",fontSize:12.5,fontWeight:700,cursor:uploading?"not-allowed":"pointer"}}>
                {uploading?t("common.uploading"):t("design.upload_drawing_2")}
              </button>
            );
          })()}
        </div>
      </div>
    </>
  );
}

// ── MAIN DESIGN MODULE ────────────────────────────────────────────────
export default function DesignModule() {
  const [activeTab, setActiveTab] = useState("drawings");
  const [drawings,  setDrawings]  = useState([]);
  const [requests,  setRequests]  = useState([]);
  const [projects,  setProjects]  = useState([]);
  const [dbTitles,  setDbTitles]  = useState([]);
  const [dbCats,    setDbCats]    = useState([]);
  const [dbTypes,   setDbTypes]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [showUpload,setShowUpload]= useState(false);
  const [uploadPrefill, setUploadPrefill] = useState(null);
  const [acting,    setActing]    = useState({});
  const [actionErr, setActionErr] = useState("");

  // Drawing filters
  const [dSearch,   setDSearch]   = useState(""); const dSearchD=useDebounce(dSearch,250);
  const [dProject,  setDProject]  = useState("All");
  const [dCat,      setDCat]      = useState("All");
  const [dStatus,   setDStatus]   = useState("All");
  const [dType,     setDType]     = useState("All");
  const [selDraw,   setSelDraw]   = useState(null);
  const [review,    setReview]    = useState(null);   // DrawingReview khula
  useEffect(() => {
    const on = (e) => { if (e && e.detail) setReview(e.detail); };
    window.addEventListener("design:review", on);
    return () => window.removeEventListener("design:review", on);
  }, []);
  // Notification se: /design?drawing=ID (seedha URL) ya App ka "design:open-id" (bell).
  useEffect(() => {
    const open = (id) => { if (id) api.get("/design/drawings/"+id).then((r) => { if (r && r.success) setReview(r.data); }).catch(() => {}); };
    let id = new URLSearchParams(window.location.search).get("drawing");
    try { id = id || sessionStorage.getItem("design_open_drawing"); sessionStorage.removeItem("design_open_drawing"); } catch (_) {}
    open(id);
    const on = (e) => { try { sessionStorage.removeItem("design_open_drawing"); } catch (_) {} open(e && e.detail); };
    window.addEventListener("design:open-id", on);
    return () => window.removeEventListener("design:open-id", on);
  }, []);
  const [showVer,   setShowVer]   = useState(null);

  // Request filters
  const [rSearch,   setRSearch]   = useState(""); const rSearchD=useDebounce(rSearch,250);
  const [rProject,  setRProject]  = useState("All");
  const [rStatus,   setRStatus]   = useState("All");
  const [rCat,      setRCat]      = useState("All");
  const [rPrio,     setRPrio]     = useState("All");
  const [hideUploadedR, setHideUploadedR] = useState(true);

  // Revision queue filters
  const [revSearch,  setRevSearch]  = useState(""); const revSearchD=useDebounce(revSearch,250);
  const [revProject, setRevProject] = useState("All");
  const [revFile,    setRevFile]    = useState({});   // {drawingId: File}
  const [revUploading,setRevUploading]=useState({});

  // Due date filters
  const [ddView,    setDdView]    = useState("all"); // all|overdue|today|week
  const [ddProject, setDdProject] = useState("All");
  const [ddSource,  setDdSource]  = useState("all"); // all|site|house

  // Load all data
  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [drRes, rqRes, prRes, titRes, catRes, typRes] = await Promise.all([
        api.get("/design/drawings"),
        api.get("/design/requests"),
        api.get("/projects"),
        api.get("/design/titles"),
        api.get("/design/categories?type=category"),
        api.get("/design/categories?type=drawing_type"),
      ]);
      if (drRes.success) setDrawings(drRes.data||[]);
      if (rqRes.success) setRequests(rqRes.data||[]);
      if (prRes.success && prRes.data) setProjects(prRes.data);
      if (titRes.success) setDbTitles(titRes.data||[]);
      if (catRes.success && catRes.data.length) setDbCats(catRes.data);
      if (typRes.success && typRes.data.length) setDbTypes(typRes.data);
    } catch(e) {}
    setLoading(false);
  }, []);

  useEffect(()=>{ loadAll(); }, [loadAll]);

  // Approve / reject ke baad sirf drawings server se dobara (list chhupaye bina) —
  // multi-level me L1 ke baad drawing Pending hi rehti hai, aur approve par
  // client_status server tay karta hai.
  const reloadDrawings = useCallback(async () => {
    try {
      const r = await api.get("/design/drawings");
      if (r.success) setDrawings(r.data||[]);
    } catch(e) {}
  }, []);

  // "Approval Required" wali drawing client ke paas (share baaki / jawab baaki) —
  // tab tak andar ka Approve nahi (server bhi rokta hai).
  const inClientReview = (d) => d.status === "Pending"
    && (d.client_status === "PendingShare" || d.client_status === "SharedWithClient");

  const CATS_LIST  = dbCats.length  > 0 ? dbCats.map(c=>c.name)  : CATS;
  const TYPES_LIST = dbTypes.length > 0 ? dbTypes.map(t=>t.name) : TYPES;
  const projectNames = ["All", ...projects.map(p=>p.name)];

  // Status action
  const handleStatus = async (id, status, note) => {
    setActing(p=>({...p,[id]:status})); setActionErr("");
    try {
      const res = await api.patch("/design/drawings/"+id+"/status", {status, note:note||null});
      if (res.success) { await reloadDrawings(); setSelDraw(null); }
      else setActionErr(res.message||"Failed");
    } catch(e) { setActionErr(e.message); }
    setActing(p=>({...p,[id]:null}));
  };

  // Upload new version from revision queue — BACKGROUND
  const handleNewVersion = async (drawingId, files) => {
    const list = Array.from(files || []);
    const cad = list.find(isCadFile);
    const file = cad || list[0];
    if (!file) return;
    const pdf = cad ? list.find(isPdfFile) : null;
    if (cad && !pdf) { window.alert(t("dmark.cad_pdf_saath_chuno")); return; }
    setRevUploading(p=>({...p,[drawingId]:true}));
    const fileSize = Math.round(file.size/1024)+" KB";
    uploadWithPdf({
      file,
      pdf,
      label: t("design.revision_drawing_drawingid", { drawingId }),
      onDone: async (url, pdfUrl) => {
        try {
          const res = await api.post("/design/drawings/"+drawingId+"/versions", {
            file_url: url, file_size: fileSize, pdf_url: pdfUrl || null,
          });
          if (res.success) { await loadAll(); }
        } catch(e) { console.error("Version save error:", e); }
        setRevUploading(p=>({...p,[drawingId]:false}));
      },
      onError: () => {
        setRevUploading(p=>({...p,[drawingId]:false}));
      },
    });
  };

  // Update request status
  const updateReqStatus = async (id, status, assigned_to) => {
    try {
      const res = await api.patch("/design/requests/"+id, { status, assigned_to:assigned_to||undefined });
      if (res.success) setRequests(p=>p.map(r=>r.id===id?res.data:r));
    } catch(e) {}
  };

  // Filtered lists
  const filteredDrawings = drawings.filter(d=>{
    if (dProject!=="All" && (d.project_name||"")!==dProject) return false;
    if (dCat!=="All" && d.category!==dCat) return false;
    if (dStatus!=="All" && d.status!==dStatus) return false;
    if (dType!=="All" && (d.drawing_type||"")!==dType) return false;
    if (dSearchD && !d.title.toLowerCase().includes(dSearchD.toLowerCase())) return false;
    return true;
  });

  // Source split: site = project-linked (no lead), house = lead-linked (sales/CRM)
  const isSiteRequest  = (r) => !r.lead_id && r.project_id;
  const isHouseRequest = (r) => !!r.lead_id;

  const baseFilteredRequests = requests.filter(r=>{
    if (hideUploadedR && (r.status==="Uploaded"||r.status==="Rejected")) return false;
    if (rProject!=="All" && (r.project_name||"")!==rProject) return false;
    if (rStatus!=="All" && r.status!==rStatus) return false;
    if (rCat!=="All" && r.category!==rCat) return false;
    if (rPrio!=="All" && r.priority!==rPrio) return false;
    if (rSearchD) {
      const q = rSearchD.toLowerCase();
      const hay = `${r.title||""} ${r.lead_name||""} ${r.project_name||""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const filteredSiteRequests  = baseFilteredRequests.filter(isSiteRequest);
  const filteredHouseRequests = baseFilteredRequests.filter(isHouseRequest);
  const filteredRequests = baseFilteredRequests; // legacy (kept for any internal refs)

  const revQueue = drawings.filter(d=>d.status==="Revision").filter(d=>{
    if (revProject!=="All" && (d.project_name||"")!==revProject) return false;
    if (revSearchD && !d.title.toLowerCase().includes(revSearchD.toLowerCase())) return false;
    return true;
  });

  // Due date data — requests with due_date (both Site Drawings + House Plans)
  const today = new Date(); today.setHours(0,0,0,0);
  const dueDateItems = requests.filter(r=>r.due_date&&r.status!=="Uploaded"&&r.status!=="Rejected").filter(r=>{
    if (ddProject!=="All" && (r.project_name||"")!==ddProject) return false;
    if (ddSource==="site"  && !isSiteRequest(r))  return false;
    if (ddSource==="house" && !isHouseRequest(r)) return false;
    const d = new Date(r.due_date); d.setHours(0,0,0,0);
    const diff = Math.floor((d-today)/(1000*60*60*24));
    if (ddView==="overdue" && diff>=0) return false;
    if (ddView==="today"   && diff!==0) return false;
    if (ddView==="week"    && (diff<0||diff>7)) return false;
    return true;
  }).sort((a,b)=>new Date(a.due_date)-new Date(b.due_date));
  const siteDueCt  = requests.filter(r=>r.due_date&&r.status!=="Uploaded"&&r.status!=="Rejected"&&isSiteRequest(r)).length;
  const houseDueCt = requests.filter(r=>r.due_date&&r.status!=="Uploaded"&&r.status!=="Rejected"&&isHouseRequest(r)).length;

  const overdueCt = requests.filter(r=>{if(!r.due_date||r.status==="Uploaded"||r.status==="Rejected")return false;const d=new Date(r.due_date);d.setHours(0,0,0,0);return d<today;}).length;

  // ── TAB: DRAWINGS ─────────────────────────────────────────────────
  const DrawingsTab = () => (
    <div>
      {/* Filters */}
      <div style={S.filterRow}>
        <div style={S.searchWrap}>
          <input value={dSearch} onChange={e=>setDSearch(e.target.value)} placeholder={t("design.search_drawings")}
            style={S.searchInput}/>
          <span style={S.searchIcon}><IcSearch size={13} color={T.t4}/></span>
        </div>
        {[
          {val:dProject,set:setDProject,opts:projectNames,label:t("common.project")},
          {val:dCat,    set:setDCat,    opts:["All",...CATS_LIST],label:t("common.category")},
          {val:dStatus, set:setDStatus, opts:["All","Pending","Approved","Revision","Rejected"],label:t("common.status")},
          {val:dType,   set:setDType,   opts:["All",...TYPES_LIST],label:t("common.type")},
        ].map(f=>(
          <div key={f.label} style={{minWidth:140}}>
            <SearchSelect value={f.val} options={f.opts.map(o=>({value:o,label:o==="All"?`All ${f.label}s`:o}))} onChange={f.set} placeholder={`All ${f.label}s`}/>
          </div>
        ))}
        {can("Design","create")&&<button onClick={()=>setShowUpload(true)}
          style={{padding:"7px 14px",borderRadius:7,background:T.blu,border:"none",color:"white",fontSize:12,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",gap:5,whiteSpace:"nowrap"}}>
          <IcUpload size={13} color="white"/> {t("design.upload_drawing")}
        </button>}
      </div>

      <div style={S.hint}>{filteredDrawings.length} drawings</div>

      {/* Table */}
      <div className="gbf-box" style={S.card}>
        <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"2fr 120px 120px 60px 100px 100px 70px",padding:"8px 14px",background:T.surfaceB,borderBottom:"1px solid "+T.b1,gap:8}}>
          {["Title","Project","Category","Ver.","Type","Status","Size"].map((h,i)=>(
            <span key={i} style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.3px",textAlign:i===3?"center":"left"}}>{h}</span>
          ))}
        </div>
        {loading&&<div style={S.empty40}>{t("common.loading")}</div>}
        {!loading&&filteredDrawings.length===0&&<div style={S.empty40}>{t("design.no_drawings_found")}</div>}
        {filteredDrawings.map(d=>{
          const sm=STATUS_META[d.status]||STATUS_META["Pending"];
          const isSel=selDraw?.id===d.id;
          return(
            <div key={d.id}>
              <div onClick={()=>setSelDraw(isSel?null:d)}
                style={{display:"grid",gridTemplateColumns:"2fr 120px 120px 60px 100px 100px 70px",padding:"9px 14px",
                  borderBottom:"1px solid "+T.b1,alignItems:"center",cursor:"pointer",gap:8,
                  background:isSel?T.bluL:"none",borderLeft:isSel?"3px solid "+T.blu:"3px solid transparent",transition:"all .1s"}}
                onMouseEnter={e=>{if(!isSel)e.currentTarget.style.background=T.surfaceB;}}
                onMouseLeave={e=>{e.currentTarget.style.background=isSel?T.bluL:"none";}}>
                <div>
                  <div style={{fontSize:12.5,fontWeight:isSel?700:500,color:isSel?T.blu:T.t1}}>{d.title}</div>
                  {d.note&&<div style={S.subEllipsis}>{d.note}</div>}
                </div>
                <span style={S.metaEllipsis}>{d.project_name||"—"}</span>
                <span style={{fontSize:11,color:T.t2}}>{d.category||"—"}</span>
                <span style={{fontSize:11,color:T.t4,fontFamily:"monospace",textAlign:"center"}}>{d.current_version||"v1"}</span>
                <Pill label={d.drawing_type||"2D"} c={T.pur} bg={T.purL}/>
                <Pill label={d.status} c={sm.c} bg={sm.bg}/>
                <span style={{fontSize:11,color:T.t4}}>{d.file_size||"—"}</span>
              </div>
              {/* Action panel */}
              {isSel&&(
                <div style={{padding:"10px 14px",background:T.bluL,borderBottom:"1px solid "+T.bluM}}>
                  {actionErr&&<div style={{padding:"5px 9px",background:T.redL,border:"1px solid "+T.redM,borderRadius:6,fontSize:11.5,color:T.red,marginBottom:8}}>{actionErr}</div>}
                  <div style={{display:"flex",gap:7,flexWrap:"wrap",alignItems:"center"}}>
                    {d.file_url&&<button type="button" onClick={()=>openReview(d)} style={{...S.linkBlue,cursor:"pointer"}}>{t("dmark.dekho_mark")}{d.open_marks?" · "+d.open_marks:""}</button>}
                    {d.file_url&&<a href={d.file_url} download target="_blank" rel="noreferrer" style={S.linkGrey}>{t("design.download")}</a>}
                    <button onClick={()=>setShowVer(d)} style={{padding:"5px 10px",borderRadius:6,background:T.surfaceB,border:"1px solid "+T.b1,color:T.t3,fontSize:11,cursor:"pointer"}}><IcHist size={12}/> {t("common.history")}</button>
                    {canDecideDesign()&&d.status!=="Approved"&&!inClientReview(d)&&<button onClick={()=>handleStatus(d.id,"Approved")} disabled={!!acting[d.id]} style={{padding:"5px 11px",borderRadius:6,background:T.grn,border:"none",color:"white",fontSize:11,fontWeight:700,cursor:"pointer"}}>{t("common.approve")}</button>}
                    {canDecideDesign()&&d.status!=="Revision"&&<button onClick={()=>{ const r=prompt(t("design.revision_reason")); if(r) handleStatus(d.id,"Revision",r); }} style={{padding:"5px 11px",borderRadius:6,background:T.ambL,border:"1px solid "+T.ambM,color:T.amb,fontSize:11,fontWeight:600,cursor:"pointer"}}>{t("design.revision")}</button>}
                    {canDecideDesign()&&d.status!=="Rejected"&&<button onClick={()=>{ const r=prompt(t("design.rejection_reason")); if(r) handleStatus(d.id,"Rejected",r); }} style={{padding:"5px 11px",borderRadius:6,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:11,fontWeight:600,cursor:"pointer"}}>{t("common.reject")}</button>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  // ── TAB: DESIGN REQUESTS (mode: "site" | "house") ─────────────────
  const RequestsTab = ({ mode = "site" }) => {
    const [assignId,  setAssignId]  = useState(null);
    const [assignVal, setAssignVal] = useState("");
    const isHouse = mode === "house";
    const list   = isHouse ? filteredHouseRequests : filteredSiteRequests;
    const total  = requests.filter(isHouse ? isHouseRequest : isSiteRequest);
    const pending = total.filter(r => r.status === "Pending").length;
    const headerNote = isHouse
      ? "House plans requested via CRM / Sales (lead-linked)"
      : "Site drawings requested by site team (project-linked)";
    const emptyText = isHouse
      ? "Koi house plan request nahi. CRM se lead khol kar 🎨 Design Plan se request bhejo."
      : "Koi site drawing request nahi. Project ke andar se site team request bhej sakti hai.";
    return(
      <div>
        <div style={{fontSize:12,color:T.t3,marginBottom:10,padding:"7px 11px",background:isHouse?T.purL:T.bluL,border:`1px solid ${isHouse?T.purM:T.bluM}`,borderRadius:7,display:"inline-block"}}>
          {isHouse ? "🏠 " : "🏗️ "}{headerNote}
        </div>
        {/* Filters */}
        <div style={S.filterRow}>
          <div style={S.searchWrap}>
            <input value={rSearch} onChange={e=>setRSearch(e.target.value)} placeholder={isHouse?t("design.search_lead_title"):t("design.search_requests")}
              style={S.searchInput}/>
            <span style={S.searchIcon}><IcSearch size={13} color={T.t4}/></span>
          </div>
          {[
            ...(isHouse ? [] : [{val:rProject,set:setRProject,opts:projectNames,label:t("common.project")}]),
            {val:rCat,    set:setRCat,    opts:["All",...CATS_LIST],label:t("common.category")},
            {val:rStatus, set:setRStatus, opts:["All","Pending","In Progress","Uploaded","Rejected"],label:t("common.status")},
            {val:rPrio,   set:setRPrio,   opts:["All","Urgent","High","Normal","Low"],label:t("common.priority")},
          ].map(f=>(
            <div key={f.label} style={{minWidth:140}}>
              <SearchSelect value={f.val} options={f.opts.map(o=>({value:o,label:o==="All"?`All ${f.label}s`:o}))} onChange={f.set} placeholder={`All ${f.label}s`}/>
            </div>
          ))}
          <button onClick={()=>setHideUploadedR(!hideUploadedR)}
            style={{padding:"6px 11px",borderRadius:7,border:"1.5px solid "+(hideUploadedR?T.b1:T.grn),background:hideUploadedR?"none":T.grnL,color:hideUploadedR?T.t4:T.grn,fontSize:11,fontWeight:600,cursor:"pointer",whiteSpace:"nowrap"}}>
            {hideUploadedR?t("design.show_completed"):t("design.hide_completed")}
          </button>
        </div>
        <div style={S.hint}>{list.length} {isHouse?t("design.house_plans"):t("design.site_drawings")} · {pending} pending</div>

        {list.length===0&&<div style={S.empty50}><div style={{fontSize:32,marginBottom:8}}>{isHouse?"🏠":"🏗️"}</div><div style={{fontSize:13,color:T.t2}}>{emptyText}</div></div>}

        {list.map(req=>{
          const pm=PRIO_META[req.priority]||PRIO_META["Normal"];
          // Request ki files (photo / PDF / doc) + lead ki baaki files — designer ek jagah dekhe (13 Nov 2026).
          const reqFiles=(()=>{
            let r=[];
            try{r=Array.isArray(req.reference_images)?req.reference_images:JSON.parse(req.reference_images||"[]")||[];}catch(_){r=[];}
            r=r.filter(x=>x&&x.url).map(x=>({...x,kind:x.kind||(/\.pdf(\?|$)/i.test(x.url)?"pdf":"image")}));
            const seen=new Set(r.map(x=>x.url));
            return [...r,...(req.lead_files||[]).filter(f=>!seen.has(f.url))];
          })();
          const sm=STATUS_META[req.status]||STATUS_META["Pending"];
          return(
            <div key={req.id} style={{background:T.surface,borderRadius:9,border:"1px solid "+T.b1,padding:"12px 14px",marginBottom:8,borderLeft:"3px solid "+pm.c}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
                <div style={{flex:1}}>
                  <div style={S.title}>{req.title}</div>
                  <div style={S.metaRow}>
                    {isHouse && req.lead_name ? (
                      <span style={{color:T.pur,fontWeight:600}}>👤 {req.lead_name}{reqFiles.length ? <> · 📎 {reqFiles.length}</> : null}</span>
                    ) : (
                      <span>{req.project_name||"—"}</span>
                    )}
                    <span>{req.category}</span>
                    {req.due_date&&<span style={{color:new Date(req.due_date)<today?T.red:T.t4}}>{t("design.due_fmtdate", { fmtDate: fmtDate(req.due_date) })}</span>}
                  </div>
                  {req.description&&<div style={{fontSize:11.5,color:T.t2,marginTop:5}}>{req.description}</div>}
                  {/* Lead ke attachments (CRM, 13 Nov 2026) — designer yahin se dekhe. */}
                  {reqFiles.length>0&&(
                    <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:7}}>
                      {reqFiles.map((f,i)=>(
                        <a key={f.id||f.url||i} href={f.url} target="_blank" rel="noreferrer" title={f.name||""}
                          style={{display:"flex",alignItems:"center",gap:5,maxWidth:200,padding:f.kind==="image"?0:"5px 9px",borderRadius:6,border:"1px solid "+T.b1,background:T.surfaceB,textDecoration:"none",overflow:"hidden"}}>
                          {f.kind==="image"
                            ?<img src={cld(f.url,"thumb")} alt="" style={{width:48,height:48,objectFit:"cover",display:"block"}}/>
                            :<><span>{f.kind==="pdf"?"📄":"📎"}</span><span style={{fontSize:11,color:T.blu,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{f.name||t("design.lead_file")}</span></>}
                        </a>
                      ))}
                    </div>
                  )}
                  <div style={{display:"flex",gap:14,flexWrap:"wrap",marginTop:5}}>
                    {req.requested_by&&<Credit label={t("common.requested_by")} name={req.requested_by} time={req.created_at}/>}
                    {req.assigned_to&&<Credit label={t("design.assigned_to")} name={req.assigned_to}/>}
                  </div>
                </div>
                <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4}}>
                  <Pill label={req.priority} c={pm.c} bg={pm.bg}/>
                  <Pill label={req.status} c={sm.c} bg={sm.bg}/>
                </div>
              </div>
              <div style={{display:"flex",gap:6,marginTop:10,flexWrap:"wrap"}}>
                {req.status==="Pending"&&<>
                  {assignId===req.id?(
                    <div style={{display:"flex",gap:5}}>
                      <input value={assignVal} onChange={e=>setAssignVal(e.target.value)} placeholder={t("design.designer_naam")}
                        style={{padding:"4px 8px",borderRadius:6,border:"1.5px solid "+T.b1,fontSize:11.5,outline:"none",fontFamily:"inherit"}}/>
                      <button onClick={()=>{updateReqStatus(req.id,"In Progress",assignVal);setAssignId(null);setAssignVal("");}}
                        style={{padding:"4px 10px",borderRadius:6,background:T.blu,border:"none",color:"white",fontSize:11,fontWeight:600,cursor:"pointer"}}>{t("design.assign")}</button>
                      <button onClick={()=>setAssignId(null)} style={{padding:"4px 8px",borderRadius:6,background:T.surfaceB,border:"1px solid "+T.b1,fontSize:11,cursor:"pointer",color:T.t3}}>×</button>
                    </div>
                  ):(
                    <button onClick={()=>{setAssignId(req.id);setAssignVal(req.assigned_to||"");}}
                      style={{padding:"4px 10px",borderRadius:6,background:T.bluL,border:"1px solid "+T.bluM,color:T.blu,fontSize:11,fontWeight:600,cursor:"pointer"}}>
                     {t("design.assign_2")}
                    </button>
                  )}
                  {can("Design","create")&&<button onClick={()=>{setUploadPrefill({project_id:projects.find(p=>p.name===req.project_name)?.id||"",title:req.title,category:req.category,drawing_type:"2D",note:req.description||"",linked_request_id:req.id});setShowUpload(true);updateReqStatus(req.id,"In Progress");}}
                    style={S.btnGreen}>
                   {t("design.upload_direct")}
                  </button>}
                </>}
                {req.status==="In Progress"&&can("Design","create")&&(
                  <button onClick={()=>{setUploadPrefill({project_id:projects.find(p=>p.name===req.project_name)?.id||"",title:req.title,category:req.category,drawing_type:"2D",note:req.description||"",linked_request_id:req.id});setShowUpload(true);}}
                    style={S.btnGreen}>
                   {t("design.upload_drawing_2")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ── TAB: REVISION QUEUE ──────────────────────────────────────────
  const RevisionTab = () => (
    <div>
      <div style={S.filterRow}>
        <div style={S.searchWrap}>
          <input value={revSearch} onChange={e=>setRevSearch(e.target.value)} placeholder={t("common.search")}
            style={S.searchInput}/>
          <span style={S.searchIcon}><IcSearch size={13} color={T.t4}/></span>
        </div>
        <PickSelect value={revProject} onChange={e=>setRevProject(e.target.value)}
          style={{padding:"7px 10px",borderRadius:7,border:"1.5px solid "+(revProject!=="All"?T.blu:T.b1),fontSize:11.5,outline:"none",fontFamily:"inherit",cursor:"pointer",background:revProject!=="All"?T.bluL:T.surface}}>
          {projectNames.map(p=><option key={p}>{p}</option>)}
        </PickSelect>
      </div>
      <div style={S.hint}>{t("design.revqueue_drawings_in_revision", { revQueue: revQueue.length })}</div>
      {revQueue.length===0&&<div style={S.empty50}><div style={{fontSize:32,marginBottom:8}}>✅</div><div style={{fontSize:13,color:T.t2}}>{t("design.koi_revision_pending_nahi")}</div></div>}
      {revQueue.map(d=>{
        const latestRev = d.last_revision_comment || "";
        const isClientRev = latestRev.startsWith("[Client]") || latestRev.startsWith("[Client Feedback]");
        const revAtt = Array.isArray(d.last_revision_attachments) ? d.last_revision_attachments : [];
        return(
        <div key={d.id} style={{background:T.surface,borderRadius:9,border:"1px solid "+T.ambM,padding:"13px 14px",marginBottom:10,borderLeft:"3px solid "+T.amb}}>
          <div style={S.headRow}>
            <div style={{flex:1,minWidth:0}}>
              <div style={S.title}>{d.title}</div>
              <div style={S.sub}>{d.project_name||"—"} · {d.category} · {d.current_version}</div>
              {/* Client revision note (from CRM/Design Approval flow) */}
              {(d.client_note || latestRev) && (
                <div style={{marginTop:8,padding:"7px 11px",background:isClientRev?T.bluL:T.ambL,border:`1px solid ${isClientRev?T.bluM:T.ambM}`,borderLeft:`3px solid ${isClientRev?T.blu:T.amb}`,borderRadius:6}}>
                  <div style={{fontSize:9.5,fontWeight:700,color:isClientRev?T.blu:T.amb,textTransform:"uppercase",letterSpacing:".3px",marginBottom:3}}>
                    {isClientRev?t("design.client_revision_note"):t("design.admin_note")}
                  </div>
                  <div style={{fontSize:12,color:T.t2,fontStyle:"italic"}}>"{(d.client_note || latestRev.replace(/^\[Client(?: Feedback)?\]\s*/,"")).trim()}"</div>
                  {revAtt.length>0&&(
                    <div style={{marginTop:7,display:"flex",gap:6,flexWrap:"wrap"}}>
                      {revAtt.map((url,i)=>{
                        const isImg = /\.(jpe?g|png|gif|webp|svg)(\?|$)/i.test(url);
                        return isImg ? (
                          <a key={i} href={url} target="_blank" rel="noreferrer"
                            style={{display:"block",width:60,height:60,borderRadius:5,background:`url(${cld(url, "thumb")}) center/cover`,border:`1px solid ${T.b1}`,cursor:"pointer"}}/>
                        ) : (
                          <a key={i} href={url} target="_blank" rel="noreferrer"
                            style={{display:"inline-flex",alignItems:"center",gap:4,padding:"5px 9px",borderRadius:5,background:T.surface,border:`1px solid ${T.b1}`,color:T.blu,fontSize:11,textDecoration:"none"}}>{t("design.attachment_i", { i: i+1 })}</a>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {d.note&&!d.client_note&&!latestRev&&<div style={{fontSize:11.5,color:T.amb,marginTop:5,padding:"5px 8px",background:T.ambL,borderRadius:5}}>📝 {d.note}</div>}
              {d.pin_count>0&&<div style={{fontSize:11,color:T.t3,marginTop:4}}>{t("design.pin_count_revision_pin_s", { pin_count: d.pin_count })}</div>}
            </div>
            <div style={{display:"flex",gap:6,flexShrink:0}}>
              {d.file_url&&<button type="button" onClick={()=>openReview(d)} style={{padding:"4px 9px",borderRadius:6,background:T.bluL,border:"1px solid "+T.bluM,color:T.blu,fontSize:11,fontWeight:600,cursor:"pointer"}}>{t("design.view_current")}{d.open_marks?" · "+t("dmark.khule_n",{n:d.open_marks}):""}</button>}
            </div>
          </div>
          {/* Naya version — Design CREATE tick (server POST /drawings/:id/versions) */}
          {can("Design","create")&&<div style={{paddingTop:8,borderTop:"1px solid "+T.b1}}>
            <label style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:5}}>{t("design.upload_revised_version")}</label>
            <label style={{display:"flex",alignItems:"center",gap:8,padding:"8px 11px",border:"1.5px dashed "+(revUploading[d.id]?T.blu:T.b2),borderRadius:7,cursor:revUploading[d.id]?"not-allowed":"pointer",background:revUploading[d.id]?T.bluL:T.surfaceB}}>
              <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf" style={{display:"none"}} disabled={revUploading[d.id]}
                onChange={e=>{if(e.target.files&&e.target.files.length)handleNewVersion(d.id,e.target.files); e.target.value="";}}/>
              <span style={{fontSize:11.5,color:T.blu,fontWeight:600}}>{revUploading[d.id]?t("design.uploading"):t("design.upload_new_version")}</span>
            </label>
          </div>}
        </div>
      );})}
    </div>
  );

  // ── TAB: CLIENT APPROVAL ────────────────────────────────────────
  // Pre-stage for drawings flagged Approval Required. Site team shares
  // via WhatsApp, then captures the client's verbal/text response here.
  // Once Approved, the drawing rolls into the admin Approval tab.
  const ClientApprovalTab = () => {
    const [chip, setChip] = useState("PendingShare"); // PendingShare | SharedWithClient
    const [acting, setActing] = useState({});
    const [shareFor, setShareFor] = useState(null); // drawing currently in WhatsApp share dialog
    const [revModalFor, setRevModalFor] = useState(null); // {drawing, status:'Revision'|'Rejected'}

    const list = drawings.filter(d => d.client_status === chip);
    const pendingShareCt = drawings.filter(d => d.client_status === "PendingShare").length;
    const sharedCt       = drawings.filter(d => d.client_status === "SharedWithClient").length;

    const setStatusLocal = (id, patch) =>
      setDrawings(p => p.map(d => d.id === id ? { ...d, ...patch } : d));

    const markShared = async (d) => {
      setActing(p => ({ ...p, [d.id]: "marking" }));
      try {
        const res = await api.patch(`/design/drawings/${d.id}/mark-shared`, {});
        if (res?.success) setStatusLocal(d.id, { client_status: "SharedWithClient", client_shared_at: new Date().toISOString() });
      } catch(e) {}
      setActing(p => ({ ...p, [d.id]: null }));
    };

    // Send client status PATCH. For Revision/Rejected, note + attachments come from modal.
    const sendClientStatus = async (d, status, payload = {}) => {
      setActing(p => ({ ...p, [d.id]: status }));
      try {
        const res = await api.patch(`/design/drawings/${d.id}/client-status`, {
          client_status: status,
          client_note: payload.note || null,
          attachments: payload.attachments || [],
        });
        if (res?.success) {
          if (status === "Approved") setStatusLocal(d.id, { client_status: "Approved", client_approved_at: new Date().toISOString() });
          else if (status === "Revision") setStatusLocal(d.id, { client_status: null, status: "Revision", note: payload.note });
          else if (status === "Rejected") setStatusLocal(d.id, { client_status: "Rejected", client_note: payload.note });
        }
      } catch(e) {}
      setActing(p => ({ ...p, [d.id]: null }));
      setRevModalFor(null);
    };

    const setClientStatus = (d, status) => {
      // Approved → no prompt needed
      if (status === "Approved") return sendClientStatus(d, status);
      // Revision / Rejected → open rich modal (note required, attachments optional)
      setRevModalFor({ drawing: d, status });
    };

    return (
      <div>
        {/* Sub-chips */}
        <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>
          {[
            { id: "PendingShare",     label: t("design.awaiting_share"),       count: pendingShareCt, c: T.amb, bg: T.ambL, brd: T.ambM },
            { id: "SharedWithClient", label: t("design.shared_awaiting_reply"), count: sharedCt,      c: T.blu, bg: T.bluL, brd: T.bluM },
          ].map(c => (
            <button key={c.id} onClick={()=>setChip(c.id)}
              style={{padding:"7px 14px",borderRadius:8,border:`1.5px solid ${chip===c.id?c.c:T.b1}`,
                background:chip===c.id?c.bg:T.surface,color:chip===c.id?c.c:T.t3,
                fontSize:12,fontWeight:chip===c.id?700:500,cursor:"pointer",fontFamily:"inherit",
                display:"inline-flex",alignItems:"center",gap:7}}>
              {c.label}
              <span style={{background:chip===c.id?c.c:T.b1,color:chip===c.id?"white":T.t3,
                fontSize:10,fontWeight:700,padding:"1px 7px",borderRadius:10,minWidth:16,textAlign:"center"}}>{c.count}</span>
            </button>
          ))}
        </div>

        {list.length===0 && (
          <div style={S.empty60}>
            <div style={{fontSize:32,marginBottom:8}}>{chip==="PendingShare"?"📤":"⏳"}</div>
            <div style={S.emptyTitle}>
              {chip==="PendingShare"?t("design.sab_share_ho_gaye"):t("design.koi_drawing_client_se_reply_ka")}
            </div>
          </div>
        )}

        {list.map(d => (
          <div key={d.id} style={{background:T.surface,borderRadius:9,border:"1px solid "+T.b1,padding:"13px 14px",marginBottom:8,
            borderLeft:`3px solid ${chip==="PendingShare"?T.amb:T.blu}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,marginBottom:8}}>
              <div style={{flex:1,minWidth:0}}>
                <div style={S.title}>{d.title}</div>
                <div style={S.sub}>{t("design.d_categoryd2_d3_by_d4", { d: d.project_name||"—", category: d.category, d2: d.drawing_type?` / ${d.drawing_type}`:"", d3: d.current_version||"v1", d4: d.uploaded_by_name||"—" })}</div>
                {chip==="SharedWithClient" && d.client_shared_at && (
                  <div style={{fontSize:10.5,color:T.blu,marginTop:3}}>{t("design.shared_fmttimeagod", { fmtTimeAgo: fmtTimeAgo(d.client_shared_at), d: d.client_note?` · ${d.client_note}`:"" })}</div>
                )}
              </div>
              {d.file_url && (
                <button type="button" onClick={()=>openReview(d)}
                  style={{fontSize:11,color:T.blu,background:T.bluL,border:`1px solid ${T.bluM}`,padding:"3px 9px",borderRadius:6,cursor:"pointer",fontWeight:600,whiteSpace:"nowrap",flexShrink:0}}>
                 {t("dmark.dekho_mark")}
                </button>
              )}
            </div>
            <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
              {chip==="PendingShare" && (<>
                <button onClick={()=>setShareFor(d)}
                  style={{padding:"6px 12px",borderRadius:6,background:"#25D366",border:"none",color:"white",fontSize:11.5,fontWeight:700,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5}}>
                 {t("common.share_on_whatsapp")}
                </button>
                <button onClick={()=>markShared(d)} disabled={acting[d.id]==="marking"}
                  style={{padding:"6px 12px",borderRadius:6,background:T.bluL,border:`1px solid ${T.bluM}`,color:T.blu,fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
                  {acting[d.id]==="marking"?"…":t("common.mark_as_shared")}
                </button>
              </>)}
              {chip==="SharedWithClient" && (<>
                <button onClick={()=>setClientStatus(d,"Approved")} disabled={!!acting[d.id]}
                  style={{padding:"6px 12px",borderRadius:6,background:T.grn,border:"none",color:"white",fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
                  {acting[d.id]==="Approved"?"…":t("common.client_approved")}
                </button>
                <button onClick={()=>setClientStatus(d,"Revision")} disabled={!!acting[d.id]}
                  style={{padding:"6px 12px",borderRadius:6,background:T.ambL,border:`1px solid ${T.ambM}`,color:T.amb,fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
                 {t("lead_design.revision_requested")}
                </button>
                <button onClick={()=>setClientStatus(d,"Rejected")} disabled={!!acting[d.id]}
                  style={{padding:"6px 12px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:11.5,fontWeight:700,cursor:"pointer"}}>
                 {t("common.rejected_2")}
                </button>
                <button onClick={()=>setShareFor(d)}
                  style={{padding:"6px 12px",borderRadius:6,background:T.surface,border:`1px solid ${T.b2}`,color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5}}>
                 {t("common.re_share")}
                </button>
              </>)}
            </div>
          </div>
        ))}

        {shareFor && <WhatsAppShareModal drawing={shareFor} onClose={()=>setShareFor(null)} onShared={()=>{markShared(shareFor); setShareFor(null);}}/>}
        {revModalFor && <RevisionNoteModal
          mode={revModalFor.status}
          drawingTitle={revModalFor.drawing.title}
          onCancel={()=>setRevModalFor(null)}
          onSubmit={({note, attachments})=>sendClientStatus(revModalFor.drawing, revModalFor.status, {note, attachments})}/>}
      </div>
    );
  };

  // ── WhatsApp Share Dialog — phone (auto-fill from project/party) + editable msg
  const WhatsAppShareModal = ({ drawing, onClose, onShared }) => {
    const [phone, setPhone] = useState("");
    const [msg, setMsg]     = useState("");
    const [fileUrl, setFileUrl] = useState("");
    const [downloading, setDownloading] = useState(false);
    const [shareMode, setShareMode] = useState("link"); // 'link' | 'pdf'
    const [loadingContact, setLoadingContact] = useState(true);
    useEffect(() => {
      api.get(`/design/drawings/${drawing.id}/client-contact`).then(r => {
        const d = r?.data || {};
        setPhone((d.client_phone || "").replace(/[^\d+]/g, ""));
        const proj = d.project_name || drawing.project_name || "";
        const ttl  = d.title || drawing.title || "";
        const ver  = d.version || drawing.current_version || "v1";
        const link = d.file_url || drawing.file_url || "";
        setFileUrl(link);
        setMsg(
          `Namaste${d.client_name?` ${d.client_name} ji`:""},\n\n`+
          `${proj} ke liye "${ttl}" (${ver}) drawing ready hai. Kripya review karke approval/changes batayein:\n\n`+
          `${link}\n\nThanks,\n${companyName()} team`
        );
        setLoadingContact(false);
      }).catch(()=>setLoadingContact(false));
    }, []);
    // Both modes send the link in the message; PDF mode additionally lets user download the file
    const openWhatsApp = () => {
      const cleaned = (phone || "").replace(/[^\d]/g, "");
      const url = cleaned
        ? `https://wa.me/${cleaned}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(url, "_blank", "noopener");
    };
    const downloadPdf = async () => {
      if (!fileUrl) { alert(t("share_drawing.pdf_link_not_available")); return; }
      setDownloading(true);
      try {
        const r = await fetch(fileUrl);
        const blob = await r.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        const ttl = drawing.title || "drawing";
        const ver = drawing.current_version || "v1";
        a.download = `${ttl} ${ver}.pdf`.replace(/[^\w\s.-]/g, "_");
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (e) {
        // Fallback if CORS/fetch fails — open in new tab
        window.open(fileUrl, "_blank", "noopener");
      }
      setDownloading(false);
    };
    return (
      <>
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:600}}/>
        <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
          background:T.surface,borderRadius:12,zIndex:601,width:520,maxWidth:"92vw",maxHeight:"90vh",
          display:"flex",flexDirection:"column",boxShadow:"0 24px 60px rgba(0,0,0,0.22)"}}>
          <div style={{background:"#075E54",padding:"12px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",borderTopLeftRadius:12,borderTopRightRadius:12}}>
            <div style={{fontSize:14,fontWeight:700,color:"white",display:"flex",alignItems:"center",gap:8}}>
             {t("common.share_on_whatsapp")}
            </div>
            <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.7)",fontSize:18}}>×</button>
          </div>
          <div style={{flex:1,overflowY:"auto",padding:"14px 16px"}}>
            {/* Share Mode toggle — Link vs PDF */}
            <div style={{marginBottom:12}}>
              <label style={{fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",display:"block",marginBottom:6}}>{t("share_drawing.share_as")}</label>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                {[
                  {v:"link",l:t("share_drawing.link"),sub:t("design.cloudinary_url_in_message")},
                  {v:"pdf", l:t("share_drawing.pdf_link"),sub:t("share_drawing.download_pdf_send_link")},
                ].map(o=>{
                  const sel=shareMode===o.v;
                  return(
                    <button key={o.v} type="button" onClick={()=>setShareMode(o.v)}
                      style={{padding:"9px 11px",borderRadius:8,border:`1.5px solid ${sel?"#075E54":T.b1}`,background:sel?"#E8FDF1":T.surface,cursor:"pointer",textAlign:"left",fontFamily:"inherit"}}>
                      <div style={{fontSize:12.5,fontWeight:700,color:sel?"#075E54":T.t1}}>{o.l}</div>
                      <div style={{fontSize:10,color:T.t4,marginTop:2}}>{o.sub}</div>
                    </button>
                  );
                })}
              </div>
              {shareMode==="pdf"&&(
                <div style={{marginTop:7,padding:"6px 10px",fontSize:10.5,color:T.amb,background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:6,lineHeight:1.4}}>
                 {t("share_drawing.link_message_me_already_hai_pdf")}
                </div>
              )}
            </div>
            <div style={{marginBottom:12}}>
              <label style={S.labelLg}>{t("design.client_phone_phone", { phone: phone?"(auto-filled)":"(enter manually)" })}</label>
              <input value={phone} onChange={e=>setPhone(e.target.value)}
                placeholder={loadingContact?t("common.loading_2"):t("share_drawing.e_g_919876543210_with_country_code")}
                style={{width:"100%",padding:"9px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:13,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
              <div style={{fontSize:10.5,color:T.t4,marginTop:4}}>{t("share_drawing.country_code_zaroori_e_g_91")}</div>
            </div>
            <div>
              <label style={S.labelLg}>
               {t("share_drawing.message_editable")}
              </label>
              <textarea value={msg} onChange={e=>setMsg(e.target.value)} rows={8}
                style={{width:"100%",padding:"10px 11px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical",lineHeight:1.5}}/>
            </div>
          </div>
          <div style={{padding:"11px 16px",borderTop:`1px solid ${T.b1}`,background:T.surfaceB,display:"flex",gap:8,flexShrink:0,flexWrap:"wrap"}}>
            <button onClick={onClose}
              style={{flex:"1 1 80px",padding:"9px",borderRadius:7,background:T.surface,border:`1px solid ${T.b1}`,fontSize:12.5,fontWeight:600,color:T.t3,cursor:"pointer"}}>
             {t("common.cancel")}
            </button>
            {shareMode==="pdf"&&(
              <button onClick={downloadPdf} disabled={downloading||!fileUrl}
                style={{flex:"1 1 130px",padding:"9px",borderRadius:7,background:"#7C3AED",border:"none",color:"white",fontSize:12.5,fontWeight:700,cursor:(downloading||!fileUrl)?"not-allowed":"pointer",opacity:(downloading||!fileUrl)?0.6:1}}>
                {downloading?t("share_drawing.downloading"):t("common.download_pdf")}
              </button>
            )}
            <button onClick={openWhatsApp} disabled={!msg.trim()}
              style={{flex:"1 1 130px",padding:"9px",borderRadius:7,background:"#25D366",border:"none",color:"white",fontSize:12.5,fontWeight:700,cursor:msg.trim()?"pointer":"not-allowed",opacity:msg.trim()?1:0.6}}>
             {t("share_drawing.open_whatsapp")}
            </button>
            <button onClick={onShared}
              style={{flex:"1.4 1 140px",padding:"9px",borderRadius:7,background:T.blu,border:"none",color:"white",fontSize:12.5,fontWeight:700,cursor:"pointer"}}>
             {t("share_drawing.sent_mark_shared")}
            </button>
          </div>
        </div>
      </>
    );
  };

  // ── TAB: APPROVAL ───────────────────────────────────────────────
  const ApprovalTab = () => {
    const [aprvSearch, setAprvSearch] = useState("");
    const [aprvProject, setAprvProject] = useState("All");
    const [aprvCat, setAprvCat] = useState("All");
    const [aprvActing, setAprvActing] = useState({});

    // Skip drawings still in client review — they live in the Client
    // Approval tab and shouldn't show up here until the client signs off.
    const pendingDrawings = drawings.filter(d => {
      if (d.status !== "Pending") return false;
      if (d.client_status === "PendingShare" || d.client_status === "SharedWithClient") return false;
      if (aprvProject !== "All" && (d.project_name||"") !== aprvProject) return false;
      if (aprvCat !== "All" && d.category !== aprvCat) return false;
      if (aprvSearch && !d.title.toLowerCase().includes(aprvSearch.toLowerCase())) return false;
      return true;
    });

    const approveDrawing = async (id) => {
      setAprvActing(p=>({...p,[id]:"approving"}));
      try {
        const res = await api.patch("/design/drawings/"+id+"/status", {status:"Approved"});
        if (res.success) await reloadDrawings();
      } catch(e) {}
      setAprvActing(p=>({...p,[id]:null}));
    };

    const revisionDrawing = async (id) => {
      const reason = prompt(t("design.revision_reason_likhiye"));
      if (!reason) return;
      setAprvActing(p=>({...p,[id]:"revision"}));
      try {
        const res = await api.patch("/design/drawings/"+id+"/status", {status:"Revision", note:reason});
        if (res.success) {
          setDrawings(p=>p.map(d=>d.id===id?{...d,status:"Revision",note:reason}:d));
          // Revision flips drawing back into the approval queue.
          apiCache.refreshApprovals();
        }
      } catch(e) {}
      setAprvActing(p=>({...p,[id]:null}));
    };

    const rejectDrawing = async (id) => {
      const reason = prompt(t("design.rejection_reason_likhiye"));
      if (!reason) return;
      setAprvActing(p=>({...p,[id]:"rejecting"}));
      try {
        const res = await api.patch("/design/drawings/"+id+"/status", {status:"Rejected", note:reason});
        if (res.success) {
          setDrawings(p=>p.map(d=>d.id===id?{...d,status:"Rejected"}:d));
          // Removes from approval queue — keep badge in sync.
          apiCache.refreshApprovals();
        }
      } catch(e) {}
      setAprvActing(p=>({...p,[id]:null}));
    };

    return (
      <div>
        {/* Filters */}
        <div style={S.filterRow}>
          <div style={S.searchWrap}>
            <input value={aprvSearch} onChange={e=>setAprvSearch(e.target.value)} placeholder={t("design.search_drawings")}
              style={S.searchInput}/>
            <span style={S.searchIcon}><IcSearch size={13} color={T.t4}/></span>
          </div>
          <PickSelect value={aprvProject} onChange={e=>setAprvProject(e.target.value)}
            style={{padding:"7px 10px",borderRadius:7,border:"1.5px solid "+(aprvProject!=="All"?T.blu:T.b1),fontSize:11.5,outline:"none",fontFamily:"inherit",cursor:"pointer",background:aprvProject!=="All"?T.bluL:T.surface}}>
            {projectNames.map(p=><option key={p}>{p}</option>)}
          </PickSelect>
          <PickSelect value={aprvCat} onChange={e=>setAprvCat(e.target.value)}
            style={{padding:"7px 10px",borderRadius:7,border:"1.5px solid "+(aprvCat!=="All"?T.blu:T.b1),fontSize:11.5,outline:"none",fontFamily:"inherit",cursor:"pointer",background:aprvCat!=="All"?T.bluL:T.surface}}>
            {["All",...CATS_LIST].map(c=><option key={c}>{c}</option>)}
          </PickSelect>
        </div>

        <div style={S.hint}>{t("design.pendingdrawings_drawings_awaiting_approval", { pendingDrawings: pendingDrawings.length })}</div>

        {pendingDrawings.length===0&&(
          <div style={S.empty60}>
            <div style={{fontSize:32,marginBottom:8}}>✅</div>
            <div style={S.emptyTitle}>{t("design.sab_clear")}</div>
            <div style={{fontSize:12,marginTop:4}}>{t("design.koi_drawing_pending_approval_mein_nahi")}</div>
          </div>
        )}

        {pendingDrawings.map(d=>(
          <div key={d.id} style={{background:T.surface,borderRadius:9,border:"1px solid "+T.b1,padding:"13px 14px",marginBottom:8,borderLeft:"3px solid #E5E7EB"}}>
            <div style={S.headRow}>
              <div style={{flex:1}}>
                <div style={S.title}>{d.title}</div>
                <div style={S.metaRow}>
                  <span>{d.project_name||"—"}</span>
                  <span>{d.category}</span>
                  <span style={{fontFamily:"monospace"}}>{d.current_version||"v1"}</span>
                  <span>{d.drawing_type}</span>
                  {d.uploaded_by_name&&<Credit label={t("design.uploaded_by")} name={d.uploaded_by_name} time={d.created_at||d.updated_at}/>}
                </div>
                {d.note&&<div style={{fontSize:11.5,color:T.t3,marginTop:4,padding:"4px 8px",background:T.surfaceB,borderRadius:5}}>{d.note}</div>}
              </div>
              <div style={{display:"flex",gap:6}}>
                {d.file_url&&<button type="button" onClick={()=>openReview(d)}
                  style={{...S.linkBlue,cursor:"pointer"}}>{t("dmark.dekho_mark")}</button>}
                {d.file_url&&<a href={d.file_url} download target="_blank" rel="noreferrer"
                  style={S.linkGrey}>⬇</a>}
              </div>
            </div>
            {!canDecideDesign()?(
              <div style={{fontSize:11.5,color:T.t4,whiteSpace:"nowrap"}}>
                ⏳ {t("projects.waiting_on")} {t("projects.admin_or_pm")}
              </div>
            ):(
            <div style={{display:"flex",gap:7}}>
              <button onClick={()=>approveDrawing(d.id)} disabled={!!aprvActing[d.id]}
                style={{padding:"6px 18px",borderRadius:7,background:aprvActing[d.id]?T.b1:T.grn,border:"none",color:"white",fontSize:12,fontWeight:700,cursor:aprvActing[d.id]?"not-allowed":"pointer"}}>
                {aprvActing[d.id]==="approving"?"...":t("common.approve")}
              </button>
              <button onClick={()=>revisionDrawing(d.id)} disabled={!!aprvActing[d.id]}
                style={{padding:"6px 16px",borderRadius:7,background:T.ambL,border:"1px solid "+T.ambM,color:T.amb,fontSize:12,fontWeight:600,cursor:"pointer"}}>
               {t("design.revision")}
              </button>
              <button onClick={()=>rejectDrawing(d.id)} disabled={!!aprvActing[d.id]}
                style={{padding:"6px 16px",borderRadius:7,background:T.redL,border:"1px solid "+T.redM,color:T.red,fontSize:12,fontWeight:600,cursor:"pointer"}}>
               {t("common.reject")}
              </button>
            </div>)}
          </div>
        ))}
      </div>
    );
  };

  // ── TAB: HISTORY ─────────────────────────────────────────────────
  const HistoryTab = () => {
    const [histSearch,  setHistSearch]  = useState("");
    const [histProject, setHistProject] = useState("All");
    const [histStatus,  setHistStatus]  = useState("All");

    const histDrawings = [...drawings]
      .filter(d => {
        if (histProject !== "All" && (d.project_name||"") !== histProject) return false;
        if (histStatus  !== "All" && d.status !== histStatus) return false;
        if (histSearch && !d.title.toLowerCase().includes(histSearch.toLowerCase())) return false;
        return true;
      })
      .sort((a,b)=>new Date(b.updated_at||b.created_at)-new Date(a.updated_at||a.created_at));

    return(
      <div>
        <div style={S.filterRow}>
          <div style={S.searchWrap}>
            <input value={histSearch} onChange={e=>setHistSearch(e.target.value)} placeholder={t("design.search_drawings")}
              style={S.searchInput}/>
            <span style={S.searchIcon}><IcSearch size={13} color={T.t4}/></span>
          </div>
          <PickSelect value={histProject} onChange={e=>setHistProject(e.target.value)}
            style={{padding:"7px 10px",borderRadius:7,border:"1.5px solid "+(histProject!=="All"?T.blu:T.b1),fontSize:11.5,outline:"none",fontFamily:"inherit",cursor:"pointer",background:histProject!=="All"?T.bluL:T.surface}}>
            {projectNames.map(p=><option key={p}>{p}</option>)}
          </PickSelect>
          <PickSelect value={histStatus} onChange={e=>setHistStatus(e.target.value)}
            style={{padding:"7px 10px",borderRadius:7,border:"1.5px solid "+(histStatus!=="All"?T.blu:T.b1),fontSize:11.5,outline:"none",fontFamily:"inherit",cursor:"pointer",background:histStatus!=="All"?T.bluL:T.surface}}>
            {["All","Pending","Approved","Revision","Rejected"].map(s=><option key={s} value={s}>{s==="All"?t("common.all_status"):s}</option>)}
          </PickSelect>
        </div>

        <div style={S.hint}>{t("design.histdrawings_drawings_latest_changes_first", { histDrawings: histDrawings.length })}</div>

        <div className="gbf-box" style={S.card}>
          <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"2fr 130px 110px 60px 100px 100px 70px 90px",padding:"8px 14px",background:T.surfaceB,borderBottom:"1px solid "+T.b1,gap:8}}>
            {["Title","Project","Category","Ver.","Type","Status","Size","Last Updated"].map((h,i)=>(
              <span key={i} style={S.colHead}>{h}</span>
            ))}
          </div>
          {histDrawings.length===0&&<div style={S.empty40}>{t("design.no_drawings_found")}</div>}
          {histDrawings.map(d=>{
            const sm=STATUS_META[d.status]||STATUS_META["Pending"];
            return(
              <div key={d.id} style={{display:"grid",gridTemplateColumns:"2fr 130px 110px 60px 100px 100px 70px 90px",padding:"9px 14px",borderBottom:"1px solid "+T.b1,alignItems:"center",gap:8,transition:"background 0.1s"}}
                onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB}
                onMouseLeave={e=>e.currentTarget.style.background="none"}>
                <div>
                  <div style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{d.title}</div>
                  {d.note&&<div style={S.subEllipsis}>{d.note}</div>}
                </div>
                <span style={S.metaEllipsis}>{d.project_name||"—"}</span>
                <span style={{fontSize:11,color:T.t2}}>{d.category}</span>
                <span style={{fontSize:11,color:T.t4,fontFamily:"monospace"}}>{d.current_version||"v1"}</span>
                <Pill label={d.drawing_type||"2D"} c={T.pur} bg={T.purL}/>
                <Pill label={d.status} c={sm.c} bg={sm.bg}/>
                <span style={{fontSize:11,color:T.t4}}>{d.file_size||"—"}</span>
                <div>
                  {d.uploaded_by_name
                    ? <Credit name={d.uploaded_by_name} time={d.updated_at||d.created_at} compact/>
                    : <div style={{fontSize:11,color:T.t3}}>{fmtDate(d.updated_at||d.created_at)}</div>}
                </div>
              </div>
            );
          })}
        </div>

        {/* Stats summary */}
        <div style={{display:"flex",gap:10,marginTop:14,flexWrap:"wrap"}}>
          {Object.entries({Approved:T.grn,Pending:T.t4,Revision:T.amb,Rejected:T.red}).map(([s,c])=>{
            const cnt = drawings.filter(d=>d.status===s).length;
            return cnt>0?(
              <div key={s} style={{background:T.surface,border:"1px solid "+T.b1,borderRadius:8,padding:"8px 14px",display:"flex",gap:8,alignItems:"center"}}>
                <span style={{fontSize:18,fontWeight:800,color:c}}>{cnt}</span>
                <span style={{fontSize:11,color:T.t3}}>{s}</span>
              </div>
            ):null;
          })}
        </div>
      </div>
    );
  };

    // ── TAB: DUE DATES ───────────────────────────────────────────────
  const DueDatesTab = () => (
    <div>
      {/* View filters: All / Overdue / Today / This Week */}
      <div style={{display:"flex",gap:8,marginBottom:10,flexWrap:"wrap",alignItems:"center"}}>
        {[
          {id:"all",label:t("common.all")},
          {id:"overdue",label:`Overdue ${overdueCt>0?"("+overdueCt+")":""}`,color:overdueCt>0?T.red:null},
          {id:"today",label:t("common.today")},
          {id:"week",label:t("design.this_week")},
        ].map(v=>(
          <button key={v.id} onClick={()=>setDdView(v.id)}
            style={{padding:"5px 12px",borderRadius:20,border:"1.5px solid "+(ddView===v.id?(v.color||T.blu):T.b1),
              background:ddView===v.id?(v.color?v.color+"15":T.bluL):"none",
              color:ddView===v.id?(v.color||T.blu):T.t3,fontSize:11.5,fontWeight:ddView===v.id?700:400,cursor:"pointer"}}>
            {v.label}
          </button>
        ))}
        <PickSelect value={ddProject} onChange={e=>setDdProject(e.target.value)}
          style={{marginLeft:"auto",padding:"7px 10px",borderRadius:7,border:"1.5px solid "+(ddProject!=="All"?T.blu:T.b1),fontSize:11.5,outline:"none",fontFamily:"inherit",cursor:"pointer"}}>
          {projectNames.map(p=><option key={p}>{p}</option>)}
        </PickSelect>
      </div>

      {/* Source filter: All / Site Drawings / House Plans */}
      <div style={{display:"flex",gap:6,marginBottom:14,flexWrap:"wrap",alignItems:"center"}}>
        {[
          {id:"all",  label:`All (${siteDueCt+houseDueCt})`,    c:T.t2,  bg:T.surfaceB, brd:T.b1},
          {id:"site", label:t("design.site_drawings_siteduect", { siteDueCt }),  c:T.blu, bg:T.bluL,     brd:T.bluM},
          {id:"house",label:t("design.house_plans_houseduect", { houseDueCt }),    c:T.pur, bg:T.purL,     brd:T.purM},
        ].map(s=>(
          <button key={s.id} onClick={()=>setDdSource(s.id)}
            style={{padding:"5px 11px",borderRadius:20,border:`1.5px solid ${ddSource===s.id?s.c:s.brd}`,
              background:ddSource===s.id?s.bg:T.surface,
              color:ddSource===s.id?s.c:T.t3,fontSize:11.5,fontWeight:ddSource===s.id?700:600,cursor:"pointer"}}>
            {s.label}
          </button>
        ))}
      </div>

      <div style={S.hint}>{dueDateItems.length} items {ddSource!=="all"&&`· ${ddSource==="site"?"Site Drawings":"House Plans"}`}</div>
      {dueDateItems.length===0&&<div style={S.empty50}><div style={{fontSize:32,marginBottom:8}}>📅</div><div style={{fontSize:13,color:T.t2}}>{t("design.koi_due_date_nahi")}</div></div>}

      {/* Table */}
      <div className="gbf-box" style={S.card}>
        <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"60px 2fr 150px 110px 100px 100px 90px",padding:"7px 14px",background:T.surfaceB,borderBottom:"1px solid "+T.b1,gap:8}}>
          {["Source","Drawing Request","Project / Lead","Category","Due Date","Priority","Status"].map((h,i)=>(
            <span key={i} style={S.colHead}>{h}</span>
          ))}
        </div>
        {dueDateItems.map(r=>{
          const due = new Date(r.due_date); due.setHours(0,0,0,0);
          const diff = Math.floor((due-today)/(1000*60*60*24));
          const isOverdue = diff < 0;
          const isToday   = diff === 0;
          const pm=PRIO_META[r.priority]||PRIO_META["Normal"];
          const sm=STATUS_META[r.status]||STATUS_META["Pending"];
          const isHouse = isHouseRequest(r);
          const sourceLabel = isHouse ? "🏠 House" : "🏗️ Site";
          const sourceColor = isHouse ? T.pur : T.blu;
          const sourceBg    = isHouse ? T.purL : T.bluL;
          const sourceBrd   = isHouse ? T.purM : T.bluM;
          const partyLabel  = isHouse ? (r.lead_name||"—") : (r.project_name||"—");
          return(
            <div key={r.id} style={{display:"grid",gridTemplateColumns:"60px 2fr 150px 110px 100px 100px 90px",padding:"9px 14px",borderBottom:"1px solid "+T.b1,alignItems:"center",gap:8,
              background:isOverdue?"#FFF5F5":isToday?"#FFFBEB":"none"}}>
              <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",fontSize:9.5,fontWeight:800,padding:"2px 6px",borderRadius:4,background:sourceBg,color:sourceColor,border:`1px solid ${sourceBrd}`,whiteSpace:"nowrap"}}>{sourceLabel}</span>
              <div>
                <div style={{fontSize:12.5,fontWeight:600,color:isOverdue?T.red:T.t1}}>{r.title}</div>
                {r.assigned_to&&<div style={{fontSize:10.5,color:T.blu,marginTop:1}}>👤 {r.assigned_to}</div>}
              </div>
              <span style={{fontSize:11,color:isHouse?T.pur:T.t3,fontWeight:isHouse?600:400,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={partyLabel}>{partyLabel}</span>
              <span style={{fontSize:11,color:T.t2}}>{r.category}</span>
              <div>
                <div style={{fontSize:12,fontWeight:700,color:isOverdue?T.red:isToday?T.amb:T.t1}}>{fmtDate(r.due_date)}</div>
                <div style={{fontSize:10,color:isOverdue?T.red:isToday?T.amb:T.t4}}>{isOverdue?`${Math.abs(diff)}d overdue`:isToday?t("common.today"):`${diff}d left`}</div>
              </div>
              <Pill label={r.priority} c={pm.c} bg={pm.bg}/>
              <Pill label={r.status} c={sm.c} bg={sm.bg}/>
            </div>
          );
        })}
      </div>
    </div>
  );

  // ── VERSION HISTORY MODAL ────────────────────────────────────────
  const VersionModal = () => {
    const [versions, setVersions] = useState([]);
    const [vLoad, setVLoad] = useState(true);
    useEffect(()=>{
      api.get("/design/drawings/"+showVer.id).then(res=>{
        if(res.success) setVersions(res.data.versions||[]);
        setVLoad(false);
      });
    },[]);
    return(
      <>
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",zIndex:500}}/>
        <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:12,zIndex:501,width:460,maxHeight:"80vh",display:"flex",flexDirection:"column",boxShadow:"0 20px 60px rgba(0,0,0,0.2)"}}>
          <div style={{background:T.sb,padding:"12px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
            <div style={{fontSize:13,fontWeight:700,color:"white"}}>{t("design.version_history_title", { title: showVer.title })}</div>
            <button onClick={()=>setShowVer(null)} style={{background:"none",border:"none",cursor:"pointer",color:"rgba(255,255,255,0.5)",fontSize:18}}>×</button>
          </div>
          <div style={{flex:1,overflowY:"auto",padding:"12px"}}>
            {vLoad&&<div style={{textAlign:"center",padding:"30px",color:T.t4}}>{t("common.loading")}</div>}
            {versions.map((v,i)=>(
              <div key={v.id} style={{display:"flex",gap:10,marginBottom:8,alignItems:"flex-start"}}>
                <div style={{width:32,height:32,borderRadius:"50%",background:i===0?T.blu:T.b1,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <span style={{fontSize:11,fontWeight:700,color:i===0?"white":T.t3}}>{v.version_number}</span>
                </div>
                <div style={{flex:1,background:T.surfaceB,borderRadius:7,padding:"8px 10px",border:"1px solid "+T.b1}}>
                  <div style={{display:"flex",justifyContent:"space-between"}}>
                    <span style={{fontSize:11.5,fontWeight:600,color:T.t1}}>{v.uploaded_by_name||"—"}</span>
                    <span style={{fontSize:10,color:T.t4}}>{fmtDate(v.created_at)}</span>
                  </div>
                  {v.note&&<div style={{fontSize:11,color:T.t3,marginTop:3}}>{v.note}</div>}
                  {v.file_url&&<a href={v.file_url} target="_blank" rel="noreferrer" style={{fontSize:11,color:T.blu,textDecoration:"none",marginTop:4,display:"inline-block"}}>{t("design.view_file")}</a>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  };

  // Tab counts — every tab shows a badge (even at zero) so user knows the
  // workload at a glance. Pending/queue counts skip already-completed rows;
  // History shows total approved+rejected (closed work).
  const pendingApprovalCt = drawings.filter(d=>d.status==="Pending"
    && (!d.client_status || d.client_status==="NotRequired" || d.client_status==="Approved")).length;
  const revisionCt        = drawings.filter(d=>d.status==="Revision").length;
  const clientAprvCt      = drawings.filter(d=>d.client_status==="PendingShare"||d.client_status==="SharedWithClient").length;
  const historyCt         = drawings.filter(d=>d.status==="Approved"||d.status==="Rejected").length;
  const siteOpenCt        = requests.filter(r=>isSiteRequest(r)  && r.status!=="Uploaded" && r.status!=="Rejected").length;
  const houseOpenCt       = requests.filter(r=>isHouseRequest(r) && r.status!=="Uploaded" && r.status!=="Rejected").length;

  const TABS = [
    {id:"drawings",     label:t("design.all_drawings"),   Icon:IcDraw,   count:drawings.length,         badge:drawings.length>0?"blue":null},
    // Har project: kitni drawing chahiye, kitni aa gayi, kaun si baaki (Zaroori drawing).
    // Doosre number par — taaki chhoti screen par bhi hamesha saamne dikhe.
    {id:"needs",        label:t("dneed.tab"),             Icon:IcDraw,   count:null,                    badge:null},
    {id:"site_req",     label:t("design.site_drawings_2"),  Icon:IcReq,    count:siteOpenCt,              badge:siteOpenCt>0?"amber":null},
    {id:"house_req",    label:t("design.house_plans_2"),    Icon:IcReq,    count:houseOpenCt,             badge:houseOpenCt>0?"amber":null},
    {id:"revision",     label:t("design.revision_queue"), Icon:IcRevise, count:revisionCt,              badge:revisionCt>0?"amber":null},
    {id:"client_aprv",  label:t("design.client_approval_2"),Icon:IcReq,    count:clientAprvCt,            badge:clientAprvCt>0?"amber":null},
    {id:"approval",     label:t("common.approval"),       Icon:IcCheck,  count:pendingApprovalCt,       badge:pendingApprovalCt>0?"amber":null},
    {id:"history",      label:t("common.history"),        Icon:IcHist,   count:historyCt,               badge:null},
    {id:"duedate",      label:t("design.due_dates"),      Icon:IcCal,    count:overdueCt,               badge:overdueCt>0?"red":null},
  ];

  return (
    <div style={{padding:"20px 24px",fontFamily:"'Segoe UI',system-ui,sans-serif",minHeight:"100%",background:T.bg}}>
      {/* Header */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:20}}>
        <div>
          <div style={{fontSize:18,fontWeight:800,color:T.t1,letterSpacing:"-0.3px"}}>{t("common.design")}</div>
          <div style={{fontSize:12,color:T.t4,marginTop:2}}>{t("design.drawings_requests_revisions_deadlines")}</div>
        </div>
        <div style={{display:"flex",gap:8}}>
          <button onClick={loadAll} style={{padding:"7px 12px",borderRadius:7,background:T.surface,border:"1px solid "+T.b1,color:T.t3,fontSize:12,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
            <IcRefresh size={13}/> {t("common.refresh")}
          </button>
          {/* Drawing upload = Design CREATE tick (server POST /design/drawings) */}
          {can("Design","create")&&<button onClick={()=>{setUploadPrefill(null);setShowUpload(true);}}
            style={{padding:"7px 16px",borderRadius:7,background:T.blu,border:"none",color:"white",fontSize:12.5,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",gap:6}}>
            <IcUpload size={14} color="white"/> {t("design.upload_drawing")}
          </button>}
        </div>
      </div>

      {/* Tabs */}
      <div style={{display:"flex",gap:0,marginBottom:20,borderBottom:"2px solid "+T.b1}}>
        {TABS.map(tab=>(
          <button key={tab.id} onClick={()=>setActiveTab(tab.id)}
            style={{display:"flex",alignItems:"center",gap:6,padding:"9px 18px",border:"none",background:"none",
              color:activeTab===tab.id?T.blu:T.t3,fontSize:13,fontWeight:activeTab===tab.id?700:400,
              cursor:"pointer",borderBottom:activeTab===tab.id?"2px solid "+T.blu:"2px solid transparent",
              marginBottom:"-2px",whiteSpace:"nowrap"}}>
            <tab.Icon size={15} color="currentColor"/>
            {tab.label}
            {tab.count != null && (
              <span style={{
                background: activeTab===tab.id ? T.blu
                  : tab.count === 0 ? T.b1
                  : tab.badge === "red"   ? T.red
                  : tab.badge === "amber" ? T.amb
                  : tab.badge === "blue"  ? T.blu
                  : T.b1,
                color: activeTab===tab.id ? "white"
                  : tab.count === 0 ? T.t4
                  : tab.badge ? "white" : T.t4,
                fontSize:10, fontWeight:700, padding:"1px 6px", borderRadius:10, minWidth:14, textAlign:"center"}}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div>
        {activeTab==="drawings"  && <DrawingsTab/>}
        {activeTab==="site_req"  && <RequestsTab mode="site"/>}
        {activeTab==="house_req" && <RequestsTab mode="house"/>}
        {activeTab==="requests"  && <RequestsTab mode="site"/>}{/* legacy fallback */}
        {activeTab==="revision"   && <RevisionTab/>}
        {activeTab==="client_aprv" && <ClientApprovalTab/>}
        {activeTab==="approval"   && <ApprovalTab/>}
        {activeTab==="history"   && <HistoryTab/>}
        {activeTab==="duedate"   && <DueDatesTab/>}
        {activeTab==="needs"     && <DesignNeedsTab refreshKey={drawings.length}
          onUpload={(p,it)=>{setUploadPrefill({project_id:p.project_id,title:it.title,category:it.category||"",drawing_type:it.drawing_type||"2D",note:""});setShowUpload(true);}}/>}
      </div>

      {/* Modals */}
      {showUpload&&<UploadModal show={showUpload} onClose={()=>{setShowUpload(false);setUploadPrefill(null);}} projects={projects} dbTitles={dbTitles} dbCats={dbCats} dbTypes={dbTypes} prefill={uploadPrefill}
        onUploaded={(d)=>setDrawings(p=>[d,...p])}/>}
      {showVer&&<VersionModal/>}
      {review&&<DrawingReview drawing={review} me={(currentUser()||{}).id} canDecide={canDecideDesign()}
        onClose={()=>{setReview(null); if(new URLSearchParams(window.location.search).get("drawing")) window.history.replaceState(null,"",window.location.pathname);}}
        onChanged={()=>loadAll()}/>}
    </div>
  );
}

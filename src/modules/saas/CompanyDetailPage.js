// The company detail page and everything scoped to a single company:
// profile/admin editing, module access, data export, users, activity, CRM.
import { useState, useEffect, useCallback } from "react";
import PickSelect from "../../components/PickSelect";
import { API, tok, apiFetch, T, fmtDate, fmtDateTime, fmtNum, fmtMoney, DOMAIN_LABELS,
         IcBuilding, IcUsers, IcPuzzle, IcX, IcDownload, IcShield,
         IcActivity, IcDollar, IcEdit, IcClip, IcChevL, IcFolder, IcLock, IcPlus, IcCog } from "./tokens";
import { Toast, Toggle, StatCard, Badge, Btn, InputField, SelectField, EmptyState, TableHeader,
         Page, Card, KpiGrid, Tabs, Chips, Toolbar, Skeleton, Callout, Modal, Menu, tb, inputBase } from "./ui";
import { BundleView, TicketBadge, fmtTicketTime } from "../shared/TicketBundle";
import { AiModelsPanel, AiUsagePanel } from "./AiModels";
import { ClientBilling } from "./AiBilling";
import { CompanyGpsPanel } from "./CompanyGps";
import ClientDocuments from "./ClientDocuments";
import DeleteCompanyModal, { reqOpen } from "./DeleteCompany";
import { useHq, hqCan } from "./hq";

// Detail page ke chhote shared styles (sirf is file ke).
const kvLabel = { fontSize:11.5, color:T.t4, marginBottom:3 };
const kvValue = { fontSize:13, fontWeight:500, color:T.t1 };
const metaSx  = { fontSize:11.5, color:T.t4, marginTop:2 };
const credLbl = { fontSize:11.5, color:T.t4, marginBottom:4 };
// Sirf-icon button — kit: 28 height, radius 7, T.b2 border.
const iconBtn = { width:28, height:28, borderRadius:7, border:`1px solid ${T.b2}`, background:T.surface, cursor:"pointer",
  display:"flex", alignItems:"center", justifyContent:"center", padding:0, color:T.t2 };
const lastLine = (i, n) => (i < n - 1 ? {} : { borderBottom:"none" });

// ── Bugs raised by THIS company ────────────────────────────────────────
// The cross-tenant Bug Inbox answers "what is broken anywhere". A support
// person working one tenant needs the opposite cut, so this reuses the same
// ticket rendering against GET /escalations/saas?company_id=…, which also
// drops the inbox's open-bugs-only default: here you want the whole history,
// questions included, because a resolved ticket is often the answer.
function CompanyBugsTab({ companyId }) {
  const [rows, setRows] = useState(null);
  const [type, setType] = useState("bug");
  const [status, setStatus] = useState("open");
  const [openId, setOpenId] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setRows(null);
    apiFetch(`/support-bot/escalations/saas?company_id=${companyId}&type=${type}&status=${status}`)
      .then(r => setRows(r && r.success && Array.isArray(r.data) ? r.data : []))
      .catch(() => setRows([]));
  }, [companyId, type, status]);
  useEffect(() => { load(); }, [load]);

  const resolve = (id) => {
    setBusy(true);
    apiFetch(`/support-bot/escalations/${id}/resolve`, { method:"POST", body:{ resolution: note.trim() || undefined } })
      .then(r => { setBusy(false); if (r && r.success) { setOpenId(null); setNote(""); load(); } })
      .catch(() => setBusy(false));
  };

  return (
    <div>
      <Toolbar>
        <Chips value={type} onChange={(id) => { setType(id); setOpenId(null); }}
          options={[["bug","Bug"],["query","Sawaal"],["all","Sab"]].map(([id,label]) => ({ id, label }))}/>
        <span style={{ width:1, height:18, background:T.b1, margin:"0 4px" }}/>
        <Chips value={status} onChange={(id) => { setStatus(id); setOpenId(null); }}
          options={[["open","Open"],["resolved","Resolved"],["all","Sab"]].map(([id,label]) => ({ id, label }))}/>
      </Toolbar>

      {rows === null && <Skeleton rows={4}/>}
      {rows && !rows.length && <EmptyState Icon={IcShield} text="Is company se koi ticket nahi aaya."/>}

      {rows && rows.map(t => {
        const isBug = t.type === "bug";
        const expanded = openId === t.id;
        return (
          <div key={t.id} style={{ background:T.surface, border:`1px solid ${T.b1}`, borderRadius:10, marginBottom:8 }}>
            <button onClick={() => { setOpenId(expanded ? null : t.id); setNote(""); }}
              style={{ width:"100%", textAlign:"left", border:"none", background:"transparent", cursor:"pointer",
                padding:"11px 14px", display:"flex", gap:10, alignItems:"flex-start", fontFamily:"inherit" }}>
              <span style={{ flex:1, minWidth:0 }}>
                <span style={{ display:"flex", alignItems:"center", gap:7, marginBottom:4, flexWrap:"wrap" }}>
                  <TicketBadge text={isBug ? "Bug" : "Sawaal"} color={isBug ? T.red : T.slt} bg={isBug ? T.redL : T.sltL}/>
                  {t.status === "resolved" && <TicketBadge text="Resolved" color={T.grn} bg={T.grnL}/>}
                  <span style={{ fontSize:12, fontWeight:600, color:T.t1 }}>{t.ticket_no}</span>
                  <span style={{ fontSize:11.5, color:T.t3 }}>{t.user_name || "—"}{t.user_phone ? ` · ${t.user_phone}` : ""}</span>
                  <span style={{ fontSize:11, color:T.t4 }}>{fmtTicketTime(t.created_at)}</span>
                  {t.bundle_meta && <TicketBadge text="Diagnostics" color={T.blu} bg={T.bluL}/>}
                </span>
                <span style={{ display:"block", fontSize:12.5, color:T.t2, lineHeight:1.45,
                  overflow:"hidden", textOverflow:"ellipsis", whiteSpace: expanded ? "normal" : "nowrap" }}>
                  {t.question}
                </span>
              </span>
            </button>
            {expanded && (
              <div style={{ padding:"0 14px 14px", borderTop:`1px solid ${T.b1}` }}>
                {t.reason && <div style={{ fontSize:11, color:T.t4, margin:"10px 0" }}>Reason: {t.reason}</div>}
                {t.context && <div style={{ fontSize:11, color:T.t3, marginBottom:8 }}>Context: {t.context}</div>}
                <BundleView meta={t.bundle_meta} url={t.bundle_url}/>
                {t.status === "resolved"
                  ? <div style={{ fontSize:11.5, color:T.grn, marginTop:10 }}>Resolved: {t.resolution || "—"}</div>
                  : (
                    <div style={{ display:"flex", gap:8, marginTop:12 }}>
                      <InputField label="" value={note} onChange={setNote} placeholder="Kya fix kiya? (optional)" style={{ flex:1 }}/>
                      <Btn color={T.grn} disabled={busy} onClick={() => resolve(t.id)} style={{ alignSelf:"flex-end" }}>
                        {busy ? "..." : "Resolve"}
                      </Btn>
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


// ════════════════════════════════════════════════════════════════════════
// TAB 2: COMPANIES (Enhanced)
// ════════════════════════════════════════════════════════════════════════
// ── EDIT COMPANY ──────────────────────────────────────────────────────
// Two things live behind one "Edit": the COMPANY record (its own name /
// contact) and the ADMIN's LOGIN identity (name / email / mobile on the
// users row). They are separate tables and separate endpoints, so the
// modal keeps them visually separate too — changing the company phone
// must never look like it changed the login.
function EditCompanyModal({ company, onClose, onSaved, setToast }) {
  const [co, setCo] = useState({
    name: company.name || "", email: company.email || "", phone: company.phone || "",
    city: company.city || "", state: company.state || "",
  });
  const [admin, setAdmin]     = useState(null);   // {id,name,email,phone} — primary admin
  const [admins, setAdmins]   = useState([]);     // all admin users, for the picker
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);

  // Admin identity lives on the users row — pull it from the existing
  // full-details endpoint rather than adding a new one.
  useEffect(() => {
    let alive = true;
    apiFetch("/saas-admin/companies/" + company.id + "/full-details").then(res => {
      if (!alive) return;
      const list = ((res.success && res.data?.users) || []).filter(u => u.role === "admin" && u.is_active);
      setAdmins(list);
      const primary = list[0];
      if (primary) setAdmin({ id: primary.id, name: primary.name || "", email: primary.email || "", phone: primary.phone || "" });
      setLoading(false);
    }).catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [company.id]);

  const save = async () => {
    if (!co.name.trim()) return setToast({ msg: "Company name zaroori hai", type: "error" });
    if (admin && !admin.name.trim()) return setToast({ msg: "Admin ka naam zaroori hai", type: "error" });
    if (admin && admin.phone && !/^[6-9]\d{9}$/.test(admin.phone.trim())) {
      return setToast({ msg: "Admin mobile 10-digit hona chahiye — yahi login id hai", type: "error" });
    }
    setSaving(true);

    const r1 = await apiFetch("/saas-admin/companies/" + company.id, { method: "PUT", body: co });
    if (!r1.success) { setSaving(false); return setToast({ msg: r1.message || "Company update failed", type: "error" }); }

    // Admin row is a separate call — report it distinctly so a half-save is obvious.
    if (admin) {
      const r2 = await apiFetch("/saas-admin/companies/" + company.id + "/users/" + admin.id, {
        method: "PATCH", body: { name: admin.name, email: admin.email, phone: admin.phone },
      });
      if (!r2.success) {
        setSaving(false);
        return setToast({ msg: "Company save ho gayi, par admin login update nahi hua: " + (r2.message || "failed"), type: "error" });
      }
    }
    setSaving(false);
    setToast({ msg: "Company updated", type: "success" });
    onSaved();
  };

  return (
    <Modal title="Edit Company" sub={`${company.name} · /${company.slug}`} onClose={onClose} width={560}
      footer={<>
        <Btn onClick={onClose} variant="outline">Cancel</Btn>
        <Btn onClick={save} disabled={saving || loading}>{saving ? "Saving..." : "Save Changes"}</Btn>
      </>}>
      <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
        <div style={{ fontSize:13, fontWeight:600, color:T.t1 }}>Company details</div>
        <InputField label="Company Name" required value={co.name} onChange={v => setCo(p=>({...p,name:v}))} placeholder="Company ka naam"/>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
          <InputField label="Company Email" value={co.email} onChange={v => setCo(p=>({...p,email:v}))} placeholder="office@company.com"/>
          <InputField label="Company Phone" value={co.phone} onChange={v => setCo(p=>({...p,phone:v.replace(/\D/g,"").slice(0,10)}))} placeholder="9876543210"/>
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
          <InputField label="City" value={co.city} onChange={v => setCo(p=>({...p,city:v}))} placeholder="Raipur"/>
          <InputField label="State" value={co.state} onChange={v => setCo(p=>({...p,state:v}))} placeholder="Chhattisgarh"/>
        </div>
        <div style={{ fontSize:11.5, color:T.t4 }}>URL (/{company.slug}) rename par nahi badalta — purane links kaam karte rehte hain.</div>

        <div style={{ borderTop:`1px solid ${T.b1}`, paddingTop:14, display:"flex", alignItems:"center", justifyContent:"space-between", gap:10 }}>
          <div style={{ fontSize:13, fontWeight:600, color:T.t1 }}>Admin login</div>
          {admins.length > 1 && (
            <PickSelect value={admin?.id || ""} onChange={e => {
                const a = admins.find(x => String(x.id) === e.target.value);
                if (a) setAdmin({ id:a.id, name:a.name||"", email:a.email||"", phone:a.phone||"" });
              }}
              style={{ height:28, padding:"0 10px", borderRadius:7, border:`1px solid ${T.b2}`, fontSize:12, color:T.t1, background:T.surface, fontFamily:"inherit", cursor:"pointer", alignItems:"center" }}>
              {admins.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </PickSelect>
          )}
        </div>

        {loading && <Skeleton rows={2}/>}
        {!loading && !admin && (
          <Callout tone="danger" style={{ marginBottom:0 }}>
            Is company me koi active admin user nahi hai — Reset Admin Login se admin set karo.
          </Callout>
        )}
        {admin && (
          <>
            <InputField label="Admin Name" required value={admin.name} onChange={v => setAdmin(p=>({...p,name:v}))} placeholder="Full name"/>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
              <InputField label="Admin Email" value={admin.email} onChange={v => setAdmin(p=>({...p,email:v}))} placeholder="admin@company.com"/>
              <InputField label="Admin Mobile (login id)" value={admin.phone} onChange={v => setAdmin(p=>({...p,phone:v.replace(/\D/g,"").slice(0,10)}))} placeholder="9876543210"/>
            </div>
            <Callout tone="warn" style={{ marginBottom:0 }}>
              <strong>Admin Mobile hi login id hai</strong> — badalne par admin ko naye number se login karna hoga. Password yahan se nahi badalta; uske liye "Reset Admin Login".
            </Callout>
          </>
        )}
      </div>
    </Modal>
  );
}

function CompanyModulesTab({ companyId }) {
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(null);
  const [toast, setToast]     = useState(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    // NOTE: /companies/:id/modules (not full-details.modules) — this endpoint
    // returns the full catalogue with label/tier/canDisable, which the toggle
    // rows need. full-details only carries raw company_modules rows.
    apiFetch("/saas-admin/companies/" + companyId + "/modules").then(res => {
      if (!alive) return;
      if (res.success) setModules(res.data || []);
      setLoading(false);
    }).catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [companyId]);

  const toggle = async (key, newVal) => {
    setSaving(key);
    const res = await apiFetch("/saas-admin/companies/" + companyId + "/modules/" + key, {
      method: "PUT", body: { is_enabled: newVal },
    });
    if (res.success) {
      setModules(prev => prev.map(m => m.key === key ? { ...m, is_enabled: newVal } : m));
      setToast({ msg: res.message, type: "success" });
    } else {
      setToast({ msg: res.message, type: "error" });
    }
    setSaving(null);
  };

  if (loading) return <Skeleton rows={5}/>;
  if (!modules.length) return <EmptyState Icon={IcPuzzle} text="No modules configured for this company"/>;

  const core = modules.filter(m => !m.canDisable);
  const std  = modules.filter(m => m.canDisable);
  const groupHead = { marginBottom:8, fontSize:12, fontWeight:600, color:T.t3, display:"flex", alignItems:"center", gap:8 };

  return (
    <div>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
        <div style={{ fontSize:13.5, fontWeight:600, color:T.t1 }}>Module Access</div>
        <div style={{ fontSize:12.5, color:T.t3, fontVariantNumeric:"tabular-nums" }}>
          {modules.filter(m => m.is_enabled).length} / {modules.length} enabled
        </div>
      </div>
      <div style={groupHead}>
        Core Modules <div style={{ flex:1, height:1, background:T.b1 }}/> <Badge text="Always included" color={T.grn}/>
      </div>
      <div style={{ ...(core.length ? tb.wrap : null), marginBottom:20 }}>
        {core.map((m, i) => <ModAccessRow key={m.key} m={m} saving={saving} onToggle={toggle} last={i === core.length - 1}/>)}
      </div>
      <div style={groupHead}>
        Standard Modules <div style={{ flex:1, height:1, background:T.b1 }}/> <Badge text="Toggleable" color={T.amb}/>
      </div>
      <div style={std.length ? tb.wrap : undefined}>
        {std.map((m, i) => <ModAccessRow key={m.key} m={m} saving={saving} onToggle={toggle} last={i === std.length - 1}/>)}
      </div>
    </div>
  );
}

function ModAccessRow({ m, saving, onToggle, last }) {
  const isCore = !m.canDisable;
  return (
    <div className="hqk-row" style={{ display:"flex", alignItems:"center", gap:14, padding:"11px 16px", borderBottom: last ? "none" : `1px solid ${T.b1}`, opacity: isCore ? 1 : (m.is_enabled ? 1 : 0.65) }}>
      <div style={{ flex:1 }}>
        <div style={{ display:"flex", alignItems:"center", gap:7 }}>
          <span style={{ fontSize:13, fontWeight:600, color: m.is_enabled ? T.t1 : T.t3 }}>{m.label}</span>
          {/* Premium (jaise Slip padhna (AI)) = alag se bikne wala — neela, Standard ke amber se alag */}
          <Badge text={m.tier} tone={m.tier === "Premium" ? "info" : undefined} color={isCore ? T.grn : T.amb}/>
          {isCore && <span style={{ fontSize:11, color:T.t4 }}>-- locked</span>}
        </div>
      </div>
      <Badge text={m.is_enabled ? "ON" : "OFF"} color={m.is_enabled ? T.grn : T.slt}/>
      <Toggle value={m.is_enabled} disabled={isCore} onChange={v => onToggle(m.key, v)}/>
    </div>
  );
}


// ════════════════════════════════════════════════════════════════════════
// TAB 6: DATA EXPORT (NEW)
// ════════════════════════════════════════════════════════════════════════
const ADD_USER_ROLES = [
  { value: "admin",           label: "Admin" },
  { value: "project_manager", label: "Project Manager" },
  { value: "supervisor",      label: "Supervisor" },
  { value: "accountant",      label: "Accountant" },
  { value: "viewer",          label: "Viewer" },
];

// ── ADD A USER TO THIS COMPANY ────────────────────────────────────────
// The starter password is fixed (Welcome@123 + must_change_password), the same
// handshake company creation uses, so it is shown once here and never again.
function AddUserModal({ companyId, companyName, onClose, onSaved, setToast }) {
  const [f, setF] = useState({ name:"", phone:"", email:"", role:"supervisor" });
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  const save = async () => {
    if (!f.name.trim()) return setToast({ msg:"Naam zaroori hai", type:"error" });
    if (!/^[6-9]\d{9}$/.test(f.phone.trim()))
      return setToast({ msg:"Mobile 10-digit hona chahiye — yahi login id hai", type:"error" });
    setSaving(true);
    const res = await apiFetch("/saas-admin/companies/" + companyId + "/users", { method:"POST", body: f });
    setSaving(false);
    // Do NOT refresh the parent yet: its loading state would unmount this
    // modal before the one-time password could be read. Same trap as company
    // creation — the refresh moves to the Done button.
    if (res.success) setDone(res.data);
    else setToast({ msg: res.message || "User add nahi hua", type:"error" });
  };

  if (done) {
    // No onClose on purpose: the one-time password must not vanish on an
    // overlay click / Esc — only "Done" closes it (and refreshes the parent).
    return (
      <Modal title={`${done.name} add ho gaya`} sub={companyName} width={420}
        footer={<Btn onClick={() => { onSaved(); onClose(); }}>Done</Btn>}>
        <div style={{ background:T.surfaceB, border:`1px solid ${T.b1}`, borderRadius:10, padding:"14px 16px" }}>
          <div style={credLbl}>Login Mobile</div>
          <div style={{ fontSize:15, fontWeight:700, color:T.t1, fontFamily:"monospace" }}>{done.credentials.mobile}</div>
          <div style={{ ...credLbl, marginTop:12 }}>Password</div>
          <div style={{ fontSize:15, fontWeight:700, color:T.t1, fontFamily:"monospace", background:T.ambL, padding:"7px 11px", borderRadius:7, border:`1px solid ${T.ambM}` }}>{done.credentials.password}</div>
          <div style={{ fontSize:11.5, color:T.t4, marginTop:6 }}>Pehli login par badalna padega.</div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Naya user" sub={companyName} width={430} onClose={saving ? undefined : onClose}
      footer={<>
        <Btn variant="outline" onClick={onClose} disabled={saving}>Rehne do</Btn>
        <Btn onClick={save} disabled={saving}>{saving ? "Ruko..." : "Add karo"}</Btn>
      </>}>
      <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
        <InputField label="Naam" value={f.name} onChange={set("name")} placeholder="jaise: Ramesh Kumar" required/>
        <InputField label="Mobile (login id)" value={f.phone} onChange={set("phone")} placeholder="10 digit" required/>
        <InputField label="Email (optional)" value={f.email} onChange={set("email")} placeholder="name@company.com"/>
        <SelectField label="Role" value={f.role} onChange={set("role")} options={ADD_USER_ROLES}/>
        <div style={{ fontSize:11.5, color:T.t4, lineHeight:1.5 }}>
          Password apne aap banega aur next screen par ek baar dikhega. Ye seat customer ke licence me se jayegi.
        </div>
      </div>
    </Modal>
  );
}

function CompanyDetailPage({ companyId, onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("overview");
  // Role ke hisaab se: jo tab / button khulega wahi dikhe (server asli rok hai).
  const hq = useHq();
  const can = (k) => hqCan(hq, k);
  const owner = !!(hq && hq.owner);
  const [delOpen, setDelOpen] = useState(false);
  // Khuli delete request (2 manzoori) — page ke upar patti; modal badle to yahan bhi.
  const [delReq, setDelReq] = useState(null);
  useEffect(() => {
    if (!companyId) return;
    apiFetch("/saas-admin/companies/" + companyId + "/delete-request")
      .then(r => { if (r && r.success) setDelReq(r.data || null); }).catch(() => {});
  }, [companyId]);
  const [toast, setToast] = useState(null);
  const [noteText, setNoteText] = useState("");
  const [noteType, setNoteType] = useState("note");
  const [savingNote, setSavingNote] = useState(false);
  const [editUser, setEditUser] = useState(null);       // user row being edited
  const [showAddUser, setShowAddUser] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [newCreds, setNewCreds] = useState(null);       // {name,mobile,email,password} after reset
  const [resettingId, setResettingId] = useState(null);
  const [showEdit, setShowEdit] = useState(false);        // Edit Company modal
  const [showResetAdmin, setShowResetAdmin] = useState(false);
  const [resetMobile, setResetMobile] = useState("");
  const [resettingAdmin, setResettingAdmin] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showDelPw, setShowDelPw] = useState(false);
  const [delPw, setDelPw] = useState("");
  const [delPwMsg, setDelPwMsg] = useState("");
  const [delPwSet, setDelPwSet] = useState(null);
  useEffect(() => {
    if (!companyId || !owner) return;
    apiFetch("/saas-admin/companies/" + companyId + "/delete-password")
      .then(r => { if (r?.success) setDelPwSet(!!r.data.has_password); }).catch(() => {});
  }, [companyId, owner]);

  const load = useCallback(() => {
    setLoading(true);
    apiFetch("/saas-admin/companies/" + companyId + "/full-details").then(res => {
      if (res.success) setData(res.data); else setData(null);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [companyId]);

  useEffect(() => { load(); }, [load]);

  const addNote = async () => {
    if (!noteText.trim()) return;
    setSavingNote(true);
    const res = await apiFetch("/saas-admin/companies/" + companyId + "/crm-notes", {
      method:"POST", body:{ type: noteType, content: noteText }
    });
    setSavingNote(false);
    if (res.success) { setNoteText(""); load(); setToast({ msg:"Note added", type:"success" }); }
    else setToast({ msg:"Failed to add note", type:"error" });
  };

  const deleteNote = async (nid) => {
    if (!await window.confirmAsync("Delete this note?")) return;
    await apiFetch("/saas-admin/crm-notes/" + nid, { method:"DELETE" });
    load();
  };

  const saveUser = async () => {
    if (!editUser) return;
    setSavingUser(true);
    const res = await apiFetch("/saas-admin/companies/" + companyId + "/users/" + editUser.id, {
      method:"PATCH",
      body:{ name: editUser.name, email: editUser.email, phone: editUser.phone, role: editUser.role, is_active: editUser.is_active ? 1 : 0 },
    });
    setSavingUser(false);
    if (res.success) { setEditUser(null); load(); setToast({ msg:"User updated", type:"success" }); }
    else setToast({ msg: res.message || "Update failed", type:"error" });
  };

  const resetUserPassword = async (u) => {
    if (!await window.confirmAsync(`Reset password for ${u.name}? A new password will be generated and shown once.`)) return;
    setResettingId(u.id);
    const res = await apiFetch("/saas-admin/companies/" + companyId + "/users/" + u.id + "/reset-password", { method:"POST" });
    setResettingId(null);
    if (res.success && res.data) { setNewCreds(res.data.credentials); load(); }
    else setToast({ msg: res.message || "Reset failed", type:"error" });
  };

  // Regenerate the primary admin's login (and optionally set their mobile).
  // Moved here from the Companies tab — it is a company-scoped action.
  const resetAdminLogin = async () => {
    const m = (resetMobile || "").trim();
    if (m && !/^[6-9]\d{9}$/.test(m)) return setToast({ msg:"Enter a valid 10-digit mobile number", type:"error" });
    setResettingAdmin(true);
    const res = await apiFetch("/saas-admin/companies/" + companyId + "/reset-admin-login", {
      method:"POST", body: m ? { mobile: m } : {},
    });
    setResettingAdmin(false);
    if (res.success) { setShowResetAdmin(false); setResetMobile(""); setNewCreds(res.data?.credentials || null); load(); }
    else setToast({ msg: res.message || "Reset failed", type:"error" });
  };

  // Complete tenant export (information_schema-driven, same artifact the purge
  // flow uses for recovery). Was a top-level tab with a company picker.
  const doExport = async () => {
    setExporting(true);
    try {
      const res = await fetch(API + "/saas-admin/companies/" + companyId + "/export-data", {
        method: "POST",
        headers: { Authorization: "Bearer " + tok(), "Content-Type": "application/json" },
      });
      const out = await res.json();
      if (out.success) {
        const blob = new Blob([JSON.stringify(out.data, null, 2)], { type:"application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `export_${out.data.company?.slug || companyId}_${new Date().toISOString().slice(0,10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setToast({ msg: `Exported ${out.data.meta.table_count} tables · ${out.data.meta.total_rows} rows`, type:"success" });
      } else setToast({ msg: out.message || "Export failed", type:"error" });
    } catch (e) {
      setToast({ msg:"Export failed: " + e.message, type:"error" });
    }
    setExporting(false);
  };

  if (loading) return <Page><Skeleton rows={6}/></Page>;
  if (!data)   return <Page><Callout tone="danger" title="Failed to load." right={<Btn onClick={onBack} variant="outline" size="sm">← Back</Btn>}/></Page>;

  const { company, current_sub, subscriptions, users, modules, audit_logs, feature_requests, crm_notes, usage, health } = data;
  const healthColor = health.score >= 75 ? T.grn : health.score >= 50 ? T.amb : T.red;

  const TABS_DET = [
    { id:"overview",    label:"Overview",            Icon:IcBuilding },
    { id:"subscription",label:"Subscription",        Icon:IcDollar   },
    { id:"agreement",   label:"Agreement",           Icon:IcFolder,  perm:"customers.view" },
    { id:"users",       label:"Users",               Icon:IcUsers,   count: users.length },
    { id:"modules",     label:"Module Access",       Icon:IcPuzzle   },
    { id:"bugs",        label:"Bugs",                Icon:IcShield,  perm:"support.view" },
    { id:"audit",       label:"Activity",            Icon:IcActivity },
    { id:"features",    label:"Requests",            Icon:IcClip,    count: feature_requests.length },
    { id:"crm",         label:"Notes/CRM",           Icon:IcShield,  count: crm_notes.length },
    { id:"aimodels",    label:"AI Models",           Icon:IcCog,     perm:"platform.view" },
    { id:"aibilling",   label:"AI Billing",          Icon:IcDollar,  perm:"billing.view" },
    { id:"gps",         label:"GPS",                 Icon:IcActivity, perm:"onboarding.view" },
  ].filter(x => !x.perm || can(x.perm));
  const canDelete = owner || can("companies.toggle") || can("companies.delete") || reqOpen(delReq);

  return (
    <Page>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}
      {/* Band karne ke baad page taaza; delete ke baad company hi nahi rahi → list par wapas. */}
      {delOpen && <DeleteCompanyModal company={company} onClose={() => setDelOpen(false)} setToast={setToast}
        canToggle={owner || can("companies.toggle")} onChange={setDelReq}
        onDone={() => apiFetch("/saas-admin/companies/" + companyId + "/full-details")
          .then(r => { if (r && r.success) setData(r.data); else onBack(); }).catch(() => onBack())}/>}

      {/* Back — is page ka EKLAUTA back (shell ki "‹ Company" patti hat gayi) */}
      <Btn variant="ghost" size="sm" onClick={onBack} style={{ marginLeft:-10, marginBottom:10, color:T.t3 }}>
        <IcChevL size={14}/> Back
      </Btn>

      {/* Company header: avatar · naam + status · meta | actions · health */}
      <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:20, flexWrap:"wrap" }}>
        <div style={{ width:40, height:40, borderRadius:10, background:T.surfaceB, border:`1px solid ${T.b1}`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
          <span style={{ fontSize:15, fontWeight:700, color:T.t2 }}>{(company.name||"?")[0]}</span>
        </div>
        <div style={{ flex:1, minWidth:240 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
            <h1 style={{ margin:0, fontSize:20, fontWeight:700, color:T.t1, letterSpacing:"-0.2px", lineHeight:1.25 }}>{company.name}</h1>
            <Badge text={company.is_active ? "Active" : "Inactive"} color={company.is_active ? T.grn : T.red}/>
          </div>
          <div style={{ fontSize:12.5, color:T.t3, marginTop:4 }}>/{company.slug} · {DOMAIN_LABELS[company.module_type] || company.module_type || "--"} · Registered {fmtDate(company.created_at)}</div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:16, flexWrap:"wrap" }}>
          {/* Company-scoped actions — all of these used to live in the Companies tab
              or as their own top-level tab with a company picker. */}
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            {can("companies.work") && <Btn variant="outline" size="sm" onClick={() => setShowEdit(true)}><IcEdit size={13}/> Edit</Btn>}
            {can("companies.password") && <Btn variant="outline" size="sm" onClick={() => { setShowResetAdmin(true); setResetMobile(""); }}>Reset Admin Login</Btn>}
            {can("companies.export") && <Btn variant="outline" size="sm" onClick={doExport} disabled={exporting}>
              <IcDownload size={13}/> {exporting ? "Exporting..." : "Export Data"}
            </Btn>}
            {owner && <Btn variant="outline" size="sm" onClick={() => { setShowDelPw(true); setDelPw(""); setDelPwMsg(""); }}>
              🔑 Delete Password {delPwSet === null ? "" : delPwSet ? "· set hai" : "· set nahi"}
            </Btn>}
            {/* Company band / delete — roz ka kaam nahi, isliye list me nahi; yahan ⋯ me. */}
            {canDelete && <Menu label="Company ke aur kaam" items={[
              { label: "Band karo / Delete…", danger: true, onClick: () => setDelOpen(true),
                title: "Band karna (data safe) ya hamesha ke liye delete — dono ka byora agle panne par" },
            ]}/>}
          </div>
          <div style={{ paddingLeft:16, borderLeft:`1px solid ${T.b1}`, textAlign:"right" }}>
            <div style={{ fontSize:11.5, color:T.t4 }}>Health Score</div>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"flex-end", gap:6, marginTop:2 }}>
              <span style={{ width:7, height:7, borderRadius:"50%", background:healthColor }}/>
              <span style={{ fontSize:15, fontWeight:700, color:T.t1, fontVariantNumeric:"tabular-nums" }}>{health.score}/100</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── DELETE PASSWORD — company ke admin ko permanent delete ka taala ──
          Bina iske company ka admin apna project/tender permanently mita hi
          nahi sakta. Hash me jaata hai; yahan bhi kabhi wapas nahi aata —
          sirf "set hai / nahi hai". */}
      {showDelPw && (
        <Modal title="Delete Password" onClose={() => setShowDelPw(false)} width={430}
          footer={<>
            <Btn variant="outline" onClick={() => setShowDelPw(false)}>Band karo</Btn>
            {delPwSet && (
              <Btn variant="outline" color={T.red} onClick={async () => {
                const r = await apiFetch("/saas-admin/companies/" + companyId + "/delete-password",
                  { method:"PUT", body:{ password:"" } });
                setDelPwMsg(r?.message || "Hata diya"); if (r?.success) setDelPwSet(false);
              }}>Taala hatao</Btn>
            )}
            <Btn onClick={async () => {
              const r = await apiFetch("/saas-admin/companies/" + companyId + "/delete-password",
                { method:"PUT", body:{ password: delPw } });
              setDelPwMsg(r?.message || (r?.success ? "Set ho gaya" : "Nahi hua"));
              if (r?.success) { setDelPwSet(true); setDelPw(""); }
            }} disabled={!delPw || delPw.length < 6}>Set karo</Btn>
          </>}>
          <div style={{ fontSize:12.5, color:T.t2, lineHeight:1.6, marginBottom:14 }}>
            Is company ka admin project ya tender <b>permanently</b> tabhi mita sakega jab ye password set ho
            aur wo ise theek type kare. Password sirf aapke paas rehta hai — company ko batana aapka faisla hai.
            {delPwSet && <><br/><b style={{color:T.grn}}>Abhi set hai.</b> Naya likhne par purana badal jayega.</>}
          </div>
          <input type="password" value={delPw} onChange={e => setDelPw(e.target.value)}
            placeholder="naya delete password (kam se kam 6 akshar)" autoComplete="new-password" className="hqk-in"
            style={inputBase}/>
          {delPwMsg && <div style={{ fontSize:12.5, color: /gaya|hata/.test(delPwMsg) ? T.grn : T.red, marginTop:10 }}>{delPwMsg}</div>}
        </Modal>
      )}

      {/* Sub-tabs */}
      {reqOpen(delReq) && (
        <Callout tone={delReq.status === "ready" ? "danger" : "warn"}
          title={delReq.status === "ready" ? "Delete manzoor — Owner delete kar sakta hai" : `Delete ki request khuli — ${delReq.approvals}/${delReq.need} manzoori`}
          right={<Btn size="sm" variant="outline" onClick={() => setDelOpen(true)}>Dekho</Btn>}>
          {delReq.requested_by_name || "—"}: {delReq.reason}
        </Callout>
      )}
      <Tabs tabs={TABS_DET} value={tab} onChange={setTab}/>

      {/* TAB 1: Overview */}
      {tab === "overview" && (
        <div style={{ display:"grid", gridTemplateColumns:"1.2fr 1fr", gap:16 }}>
          <Card title="Company Info">
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
              {[
                { l:"Email", v: company.email || "--" },
                { l:"Phone", v: company.phone || "--" },
                { l:"City", v: company.city || "--" },
                { l:"State", v: company.state || "--" },
                { l:"Business Type", v: DOMAIN_LABELS[company.module_type] || company.module_type || "--" },
                { l:"Registered", v: fmtDate(company.created_at) },
                { l:"Users", v: company.user_count },
                { l:"Projects", v: company.project_count },
              ].map((x,i) => (
                <div key={i}>
                  <div style={kvLabel}>{x.l}</div>
                  <div style={kvValue}>{x.v}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Health Breakdown">
            {Object.entries(health.breakdown).map(([k, v]) => {
              const max = { login:30, features:25, payment:20, support:15, growth:10 }[k] || 20;
              const pct = (v / max) * 100;
              return (
                <div key={k} style={{ marginBottom:12 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", marginBottom:5 }}>
                    <span style={{ fontSize:12, color:T.t2, textTransform:"capitalize", fontWeight:500 }}>{k}</span>
                    <span style={{ fontSize:12, fontWeight:600, color:T.t1, fontVariantNumeric:"tabular-nums" }}>{Math.round(v)}/{max}</span>
                  </div>
                  <div style={{ height:6, background:T.b1, borderRadius:3, overflow:"hidden" }}>
                    <div style={{ height:"100%", width:`${pct}%`, background: pct >= 70 ? T.grn : pct >= 40 ? T.amb : T.red, borderRadius:3 }}/>
                  </div>
                </div>
              );
            })}
            <div style={{ marginTop:14, padding:"9px 12px", background:T.surfaceB, border:`1px solid ${T.b1}`, borderRadius:7, fontSize:12, color:T.t3 }}>
              Last login: <strong style={{ color:T.t1, fontWeight:600 }}>{health.days_since_login == null ? "Never" : health.days_since_login + "d ago"}</strong>
            </div>
          </Card>

          <Card title="Usage Stats">
            <KpiGrid min={120} style={{ marginBottom:0 }}>
              <StatCard label="Projects" value={fmtNum(usage.projects)} Icon={IcFolder}/>
              <StatCard label="Transactions" value={fmtNum(usage.transactions)} Icon={IcActivity}/>
              {/* Money received from the tenant's clients (receipts) — not the sum of every transaction (SAAS-07) */}
              <StatCard label="Received" value={"₹" + fmtMoney(usage.revenue)} sub="client receipts" Icon={IcDollar}/>
            </KpiGrid>
          </Card>

          {/* The CLIENT's contract — a company has no subscription of its own */}
          <Card title="Client Contract">
            {current_sub ? (
              <div>
                <div style={{ fontSize:20, fontWeight:700, color:T.t1, letterSpacing:"-0.2px", fontVariantNumeric:"tabular-nums" }}>₹{fmtMoney(current_sub.base_annual_value)}<span style={{ fontSize:12, fontWeight:500, color:T.t4 }}> / yr</span></div>
                <div style={{ fontSize:12, color:T.t3, margin:"4px 0 12px", display:"flex", alignItems:"center", gap:6 }}>{current_sub.billing_cycle} · <Badge text={current_sub.status} color={current_sub.status === "active" ? T.grn : T.amb}/></div>
                <div style={{ fontSize:12.5, color:T.t3, lineHeight:1.7 }}>Valid till <strong style={{ color:T.t1, fontWeight:600 }}>{fmtDate(current_sub.end_date)}</strong></div>
                <div style={{ fontSize:12.5, color:T.t3, lineHeight:1.7 }}>
                  {current_sub.committed_users} committed{current_sub.addon_users ? ` + ${current_sub.addon_users} add-on` : ""} users
                </div>
                <div style={{ fontSize:11.5, color:T.t4, marginTop:8 }}>{current_sub.client_name} · invoices under Customers</div>
              </div>
            ) : <div style={{ fontSize:12.5, color:T.t4 }}>No contract on this company's client</div>}
          </Card>
        </div>
      )}

      {/* TAB 2: Subscription */}
      {tab === "subscription" && (
        <Card title="Client Contract History" sub="billing is client-level — edit under Customers" pad={0} style={{ overflow:"hidden" }}>
          {subscriptions.length === 0 && <EmptyState Icon={IcDollar} text="No contract on this company's client"/>}
          {subscriptions.map((s, i) => (
            <div key={i} className="hqk-row" style={{ ...tb.line("1.5fr 1fr 1.2fr 1fr 1fr"), ...lastLine(i, subscriptions.length) }}>
              <div>
                <div style={tb.primary}>₹{fmtMoney(s.base_annual_value)}/yr</div>
                <div style={tb.meta}>{s.billing_cycle} · {s.term_months}mo term</div>
              </div>
              <div><Badge text={s.status} color={s.status === "active" ? T.grn : s.status === "pending" ? T.amb : T.slt}/></div>
              <div style={{ fontSize:12, color:T.t3 }}>{fmtDate(s.start_date)} → {fmtDate(s.end_date)}</div>
              <div style={{ fontSize:12.5, color:T.t2 }}>{s.committed_users}{s.addon_users ? ` + ${s.addon_users} add-on` : ""} users</div>
              <div style={{ fontSize:12, color:T.t4 }}>{s.order_ref || "--"}</div>
            </div>
          ))}
        </Card>
      )}

      {/* TAB 3: Users — edit / reset-password per user */}
      {tab === "users" && (
        <Card title={`Users (${users.length})`} pad={0} style={{ overflow:"hidden" }}
          right={<Btn size="sm" onClick={() => setShowAddUser(true)}><IcPlus size={12}/> Add User</Btn>}>
          {/* Adding a user lives here so support can do it without asking the
              company admin — previously a user could only be born with its
              company, and the workaround was handing out the admin login. */}
          <TableHeader columns={["Name / Mobile","Email","Role","Last Login","Status","Actions"]} gridCols="1.5fr 1.7fr 1fr 0.9fr 84px 88px"/>
          {users.length === 0 && <EmptyState Icon={IcUsers} text="No users"/>}
          {users.map((u, i) => (
            <div key={u.id || i} className="hqk-row" style={{ ...tb.line("1.5fr 1.7fr 1fr 0.9fr 84px 88px"), ...lastLine(i, users.length) }}>
              <div style={{ minWidth:0 }}>
                <div style={tb.primary}>{u.name}</div>
                <div style={{ ...metaSx, fontFamily:"monospace" }}>{u.phone || "no mobile"}</div>
              </div>
              <div style={{ fontSize:12.5, color:T.t3, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{u.email || "--"}</div>
              <div><Badge text={(u.role||"").replace(/_/g," ")} tone="neutral"/></div>
              <div style={{ fontSize:12, color:T.t3 }}>{u.last_login ? fmtDateTime(u.last_login) : "Never"}</div>
              <div><Badge text={u.is_active ? "Active" : "Inactive"} color={u.is_active ? T.grn : T.red}/></div>
              <div style={{ display:"flex", gap:6, justifyContent:"flex-end" }}>
                <button onClick={() => setEditUser({ id:u.id, name:u.name||"", email:u.email||"", phone:u.phone||"", role:u.role||"", is_active: !!u.is_active })} title="Edit user"
                  className="hqk-btn" style={iconBtn}>
                  <IcEdit size={13}/>
                </button>
                <button onClick={() => resetUserPassword(u)} disabled={resettingId === u.id} title="Reset password"
                  className="hqk-btn" style={{ ...iconBtn, cursor: resettingId===u.id ? "wait" : "pointer" }}>
                  <IcLock size={13}/>
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* TAB 4: Module Access — editable, was a separate top-level tab */}
      {tab === "modules" && (
        <Card>
          <CompanyModulesTab companyId={companyId}/>
        </Card>
      )}

      {/* TAB: Bugs raised by this company */}
      {tab === "bugs" && <CompanyBugsTab companyId={companyId}/>}

      {/* TAB 5: Activity / Audit */}
      {tab === "audit" && (
        <Card pad={0} style={{ overflow:"hidden" }} bodyStyle={{ maxHeight:500, overflowY:"auto" }}>
          {audit_logs.length === 0 && <EmptyState Icon={IcActivity} text="No activity logged"/>}
          {audit_logs.map((a, i) => (
            <div key={i} className="hqk-row" style={{ display:"flex", alignItems:"flex-start", gap:10, padding:"11px 16px", borderBottom:`1px solid ${T.b1}`, ...lastLine(i, audit_logs.length) }}>
              <div style={{ display:"flex", paddingTop:2, flexShrink:0 }}>
                <IcActivity size={14} color={T.t4}/>
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:12.5, color:T.t1 }}>
                  <strong style={{ fontWeight:600 }}>{a.user_name || "System"}</strong> <span style={{ color:T.t1, fontWeight:600 }}>{a.action}</span> <span style={{ color:T.t3 }}>{a.entity_type}</span>{a.entity_id && <span style={{ color:T.t4 }}> #{a.entity_id}</span>}
                </div>
                <div style={metaSx}>{fmtDateTime(a.created_at)}</div>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* TAB 6: Feature Requests */}
      {tab === "features" && (
        <Card title={`Feature Requests from ${company.name}`} pad={0} style={{ overflow:"hidden" }}>
          {feature_requests.length === 0 && <EmptyState Icon={IcClip} text="No feature requests yet"/>}
          {feature_requests.map((f, i) => (
            <div key={i} className="hqk-row" style={{ padding:"12px 16px", borderBottom:`1px solid ${T.b1}`, ...lastLine(i, feature_requests.length) }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, marginBottom:4 }}>
                <div style={tb.primary}>{f.title}</div>
                <div style={{ display:"flex", gap:6 }}>
                  <Badge text={f.priority} color={f.priority === "critical" ? T.red : f.priority === "high" ? T.amb : T.slt}/>
                  <Badge text={f.status} color={f.status === "shipped" ? T.grn : f.status === "in_development" ? T.blu : T.pur}/>
                </div>
              </div>
              <div style={{ fontSize:12.5, color:T.t3, marginBottom:4, lineHeight:1.5 }}>{f.description}</div>
              <div style={{ fontSize:11.5, color:T.t4 }}>Requested by {f.user_name} · {fmtDateTime(f.created_at)} {f.module && `· ${f.module}`}</div>
            </div>
          ))}
        </Card>
      )}

      {/* TAB 7: CRM / Notes */}
      {tab === "aimodels" && (
        <div style={{ padding:"4px 0" }}>
          <AiModelsPanel companyId={companyId}/>
          <AiUsagePanel companyId={companyId}/>
        </div>
      )}
      {/* AI ka bill CLIENT par banta hai — is company ke client ki sharten,
          hisaab aur invoice. Wahi panel jo AI Billing tab me hai. */}
      {tab === "aibilling" && (company.client_id
        ? <ClientBilling clientId={company.client_id} companyName={company.name}/>
        : <Card><EmptyState Icon={IcDollar} text="Ye company kisi client se judi nahi — AI billing client par hoti hai."/></Card>)}
      {tab === "gps" && <CompanyGpsPanel companyId={companyId}/>}

      {/* Agreement — the paying client's deal papers; same list on every
          company of that client and on the Customers page */}
      {tab === "agreement" && (company.client_id
        ? <ClientDocuments clientId={company.client_id} setToast={setToast}/>
        : <Card><EmptyState Icon={IcFolder} text="Ye company kisi paying customer (client) se judi nahi hai — pehle Customers me assign karo."/></Card>)}
      {tab === "crm" && (
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1.3fr", gap:16, alignItems:"start" }}>
          <Card title="Add Note / Log Activity">
            <Chips value={noteType} onChange={setNoteType} style={{ marginBottom:12 }}
              options={["note","call","email","whatsapp","meeting"].map(t => ({ id:t, label:<span style={{ textTransform:"capitalize" }}>{t}</span> }))}/>
            <textarea value={noteText} onChange={e => setNoteText(e.target.value)} placeholder="Write your note here..." className="hqk-in"
              style={{ ...inputBase, height:"auto", minHeight:100, padding:"10px 12px", lineHeight:1.5, resize:"vertical" }}/>
            <Btn onClick={addNote} disabled={savingNote || !noteText.trim()} style={{ marginTop:12, width:"100%" }}>
              {savingNote ? "Saving..." : "Add Note"}
            </Btn>
          </Card>

          <Card title="Activity Timeline" pad={0} style={{ overflow:"hidden" }} bodyStyle={{ maxHeight:450, overflowY:"auto" }}>
              {crm_notes.length === 0 && <EmptyState Icon={IcEdit} text="No notes yet. Start tracking customer interactions!"/>}
              {crm_notes.map((n, i) => {
                const typeColor = { note:T.slt, call:T.blu, email:T.pur, whatsapp:T.grn, meeting:T.amb }[n.type] || T.slt;
                return (
                  <div key={i} className="hqk-row" style={{ padding:"12px 16px", borderBottom:`1px solid ${T.b1}`, ...lastLine(i, crm_notes.length) }}>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                        <Badge text={n.type} color={typeColor}/>
                        <span style={{ fontSize:12, fontWeight:600, color:T.t2 }}>{n.author_name}</span>
                      </div>
                      <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                        <span style={{ fontSize:11.5, color:T.t4 }}>{fmtDateTime(n.created_at)}</span>
                        <Btn variant="ghost" size="sm" onClick={() => deleteNote(n.id)} aria-label="Delete note" style={{ width:28, padding:0, color:T.t4 }}><IcX size={13}/></Btn>
                      </div>
                    </div>
                    <div style={{ fontSize:12.5, color:T.t1, whiteSpace:"pre-wrap", lineHeight:1.5 }}>{n.content}</div>
                  </div>
                );
              })}
          </Card>
        </div>
      )}

      {/* Edit Company — profile + the admin's login identity */}
      {showEdit && (
        <EditCompanyModal company={company}
          onClose={() => setShowEdit(false)}
          onSaved={() => { setShowEdit(false); load(); }}
          setToast={setToast}/>
      )}

      {/* Reset Admin Login */}
      {showResetAdmin && (
        <Modal title="Reset Admin Login" sub={company.name} onClose={() => setShowResetAdmin(false)} width={440}
          footer={<>
            <Btn onClick={() => setShowResetAdmin(false)} variant="outline">Cancel</Btn>
            <Btn onClick={resetAdminLogin} disabled={resettingAdmin}>{resettingAdmin ? "Resetting..." : "Generate New Password"}</Btn>
          </>}>
          <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
            <InputField label="Login Mobile (leave blank to keep current)" value={resetMobile} onChange={v => setResetMobile(v.replace(/\D/g,"").slice(0,10))} placeholder="Set / change 10-digit mobile"/>
            <Callout tone="warn" style={{ marginBottom:0 }}>
              A new password will be generated and shown once. Share the <strong>mobile + password</strong> with the admin. (OTP login also works as a fallback.)
            </Callout>
          </div>
        </Modal>
      )}

      {/* Edit User Modal */}
      {showAddUser && <AddUserModal companyId={companyId} companyName={company.name} onClose={() => setShowAddUser(false)} onSaved={load} setToast={setToast}/>}
      {editUser && (
        <Modal title="Edit User" sub={company.name} onClose={() => setEditUser(null)} width={460}
          footer={<>
            <Btn onClick={() => setEditUser(null)} variant="outline">Cancel</Btn>
            <Btn onClick={saveUser} disabled={savingUser}>{savingUser ? "Saving..." : "Save Changes"}</Btn>
          </>}>
          <div style={{ display:"flex", flexDirection:"column", gap:13 }}>
            <InputField label="Name" value={editUser.name} onChange={v => setEditUser({ ...editUser, name:v })} placeholder="Full name"/>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
              <InputField label="Login Mobile" value={editUser.phone} onChange={v => setEditUser({ ...editUser, phone:v.replace(/\D/g,"").slice(0,10) })} placeholder="10-digit mobile"/>
              <SelectField label="Role" value={editUser.role} onChange={v => setEditUser({ ...editUser, role:v })}
                options={(() => {
                  const base = [
                    { value:"admin", label:"Admin" },
                    { value:"project_manager", label:"Project Manager" },
                    { value:"supervisor", label:"Site Supervisor" },
                    { value:"accountant", label:"Accountant" },
                    { value:"viewer", label:"Viewer" },
                  ];
                  return base.some(o => o.value === editUser.role) ? base : [{ value:editUser.role, label:(editUser.role||"—")+" (current)" }, ...base];
                })()}/>
            </div>
            <InputField label="Email (reference)" value={editUser.email} onChange={v => setEditUser({ ...editUser, email:v })} placeholder="name@example.com"/>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"4px 2px" }}>
              <div>
                <div style={{ fontSize:13, fontWeight:600, color:T.t1 }}>Account Active</div>
                <div style={metaSx}>Inactive users can't log in</div>
              </div>
              <Toggle value={editUser.is_active} onChange={v => setEditUser({ ...editUser, is_active:v })}/>
            </div>
            <Callout tone="warn" style={{ marginBottom:0 }}>
              Login is <strong>mobile + password</strong>. To hand a fresh password, use <strong>Reset password</strong> (🔒) on the user row.
            </Callout>
          </div>
        </Modal>
      )}

      {/* New-credentials Modal (after a user password reset). No onClose on
          purpose — the password is shown once, so only Copy / Done act here. */}
      {newCreds && (
        <Modal title="New Password" sub={`Share these with ${newCreds.name || "the user"}`} width={440}
          footer={<>
            <Btn variant="outline" onClick={() => {
              navigator.clipboard.writeText(`Login Mobile: ${newCreds.mobile || ""}\nPassword: ${newCreds.password}\nLogin with mobile + password.`);
              setToast({ msg:"Credentials copied!", type:"success" });
            }}><IcClip size={13}/> Copy</Btn>
            <Btn onClick={() => setNewCreds(null)}>Done</Btn>
          </>}>
          <div style={{ background:T.surfaceB, border:`1px solid ${T.b1}`, borderRadius:10, padding:"14px 16px", marginBottom:14 }}>
            <div style={{ marginBottom:12 }}>
              <div style={credLbl}>Login Mobile</div>
              <div style={{ fontSize:15, fontWeight:700, color:T.t1, fontFamily:"monospace", letterSpacing:"0.5px" }}>{newCreds.mobile || "— (set a mobile via Edit)"}</div>
              {newCreds.email && <div style={{ ...metaSx, marginTop:3 }}>Email (reference): {newCreds.email}</div>}
            </div>
            <div>
              <div style={credLbl}>New Password</div>
              <div style={{ fontSize:15, fontWeight:700, color:T.t1, fontFamily:"monospace", letterSpacing:"1px", background:T.ambL, padding:"8px 12px", borderRadius:7, border:`1px solid ${T.ambM}` }}>{newCreds.password}</div>
            </div>
          </div>
          <Callout tone="danger" style={{ marginBottom:0 }}>
            <strong>Shown once!</strong> Copy it now. The user must change it after first login.
          </Callout>
        </Modal>
      )}
    </Page>
  );
}

export default CompanyDetailPage;
export { EditCompanyModal };

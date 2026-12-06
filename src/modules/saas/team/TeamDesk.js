// Sanchalan HQ → Team: member, role, activity.
//
// Server: routes/saas-team.js (+ utils/saasAccess.js). Asli rok wahin hai —
// yahan button sirf unhe dikhte hain jinke paas "team.manage" hai, aur
// apne se bada role list me aata hi nahi.
//
// Member hamesha NAYA user banta hai ("Sanchalan HQ" company, role hq_staff);
// pehla password jodne wale ko dikhta hai, member pehle login par badalta hai.
import { useState, useEffect, useCallback, useMemo } from "react";
import { apiFetch, T, fmtDateTime, IcPlus, IcX, IcUsers, IcShield, IcActivity, IcRefresh, IcSearch, IcLock, IcChk, IcChevR } from "../tokens";
import { Toast, Btn, Badge, InputField, SelectField, EmptyState } from "../ui";
import { hqCan } from "../hq";
import { AREA_LABEL, keyLabel, DEPTS, deptLabel, cannotDo, userViewLevel, initials, ago } from "./labels";

const ask = async (m) => (window.confirmAsync ? window.confirmAsync(m) : window.confirm(m));

const S = {
  page: { padding: "20px 24px", maxWidth: 1240 },
  card: { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, overflow: "hidden" },
  th: { fontSize: 10.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: "0.5px", padding: "9px 12px", textAlign: "left", background: T.surfaceB, borderBottom: `1px solid ${T.b1}`, whiteSpace: "nowrap" },
  td: { fontSize: 12.5, color: T.t2, padding: "10px 12px", borderBottom: `1px solid ${T.b1}`, verticalAlign: "middle" },
  av: { width: 28, height: 28, borderRadius: "50%", background: T.bluL, color: T.blu, fontSize: 11, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  pill: (c, bg) => ({ display: "inline-block", fontSize: 11, fontWeight: 600, padding: "2px 9px", borderRadius: 20, color: c, background: bg, whiteSpace: "nowrap" }),
  sub: (on) => ({ padding: "9px 2px", marginRight: 22, border: "none", background: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 13, color: on ? T.t1 : T.t3, fontWeight: on ? 700 : 500, boxShadow: on ? `inset 0 -2px 0 ${T.blu}` : "none" }),
  label: { fontSize: 10.5, fontWeight: 600, color: T.t3, textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: 6 },
  drawer: { position: "fixed", top: 0, right: 0, width: "min(560px,100%)", height: "100vh", background: T.surface, zIndex: 1001, boxShadow: "-8px 0 30px rgba(0,0,0,.14)", display: "flex", flexDirection: "column" },
  shade: { position: "fixed", inset: 0, background: "rgba(14,27,36,0.35)", zIndex: 1000 },
  muted: { fontSize: 11.5, color: T.t4 },
  opt: (on) => ({ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 11px", borderRadius: 8, border: `1.5px solid ${on ? T.blu : T.b1}`, background: on ? T.bluL : T.surface, cursor: "pointer", fontSize: 12.5, color: T.t1 }),
};

const statusOf = (m) => {
  if (!Number(m.is_active)) return { t: "Band", c: T.t3, bg: T.sltL };
  if (m.must_change_password && !m.last_login) return { t: "Pehla login baaki", c: T.amb, bg: T.ambL };
  return { t: "Chalu", c: T.grn, bg: T.grnL };
};

export default function TeamDesk({ hq, meId }) {
  const [sub, setSub] = useState("members");
  const [toast, setToast] = useState(null);
  const [members, setMembers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [catalogue, setCatalogue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [drawer, setDrawer] = useState(null);   // { mode:"add"|"edit", member? }
  const canManage = hqCan(hq, "team.manage");
  const canAudit = hqCan(hq, "audit.view") && hq.scope === "all";

  const load = useCallback(async () => {
    setLoading(true);
    const [m, r] = await Promise.all([apiFetch("/saas-admin/team/members"), apiFetch("/saas-admin/team/roles")]);
    if (m.success) setMembers(m.members || []);
    if (r.success) { setRoles(r.roles || []); setCatalogue(r.catalogue || []); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const flash = (msg, type = "success") => setToast({ msg, type });

  return (
    <div style={S.page}>
      {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 6, gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: T.t1 }}>Team</div>
          <div style={{ fontSize: 12, color: T.t3, marginTop: 2 }}>Sanchalan HQ ke log — kaun kya kar sakta hai, kis company par, kise report karta hai.</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn variant="ghost" color={T.t2} onClick={load}><IcRefresh size={13} />Taaza karo</Btn>
          {canManage && sub === "members" && <Btn onClick={() => setDrawer({ mode: "add" })}><IcPlus size={14} />Member jodo</Btn>}
        </div>
      </div>
      <div style={{ borderBottom: `1px solid ${T.b1}`, marginBottom: 16, display: "flex" }}>
        <button style={S.sub(sub === "members")} onClick={() => setSub("members")}>Members ({members.length})</button>
        <button style={S.sub(sub === "roles")} onClick={() => setSub("roles")}>Roles ({roles.length})</button>
        {canAudit && <button style={S.sub(sub === "activity")} onClick={() => setSub("activity")}>Activity</button>}
      </div>

      {loading ? <div style={{ ...S.muted, padding: 30 }}>Load ho raha hai…</div> : (
        <>
          {sub === "members" && <Members members={members} roles={roles} meId={meId} canManage={canManage} onOpen={(m) => setDrawer({ mode: "edit", member: m })} />}
          {sub === "roles" && <Roles roles={roles} catalogue={catalogue} hq={hq} canManage={canManage} onSaved={(msg) => { flash(msg); load(); }} onError={(msg) => flash(msg, "error")} />}
          {sub === "activity" && canAudit && <Activity members={members} />}
        </>
      )}

      {drawer && (
        <MemberDrawer mode={drawer.mode} member={drawer.member} members={members} roles={roles} catalogue={catalogue} hq={hq} meId={meId} canManage={canManage}
          onClose={() => setDrawer(null)} onDone={(msg) => { flash(msg); load(); }} onError={(msg) => flash(msg, "error")} />
      )}
    </div>
  );
}

// ── MEMBERS ──────────────────────────────────────────────────────────
function Members({ members, roles, meId, canManage, onOpen }) {
  const [q, setQ] = useState("");
  const [view, setView] = useState("list");
  const roleById = useMemo(() => Object.fromEntries(roles.map((r) => [r.id, r])), [roles]);
  const list = members.filter((m) => !q.trim() || [m.name, m.phone, m.role_name, m.title].some((v) => String(v || "").toLowerCase().includes(q.toLowerCase())));

  if (!members.length) return <EmptyState Icon={IcUsers} text="Abhi team me koi nahi. Upar se pehla member jodo." />;

  return (
    <>
      <div style={{ display: "flex", gap: 10, marginBottom: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 360 }}>
          <span style={{ position: "absolute", left: 10, top: 9 }}><IcSearch size={14} color={T.t4} /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Naam, mobile, role…"
            style={{ width: "100%", padding: "8px 10px 8px 32px", borderRadius: 8, border: `1px solid ${T.b1}`, fontSize: 12.5, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
        </div>
        <div style={{ display: "flex", border: `1px solid ${T.b1}`, borderRadius: 8, overflow: "hidden" }}>
          {[["list", "List"], ["tree", "Hierarchy"]].map(([v, l]) => (
            <button key={v} onClick={() => setView(v)} style={{ padding: "7px 12px", border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 600, background: view === v ? T.bluL : T.surface, color: view === v ? T.blu : T.t3 }}>{l}</button>
          ))}
        </div>
      </div>
      {view === "list" ? (
        <div style={{ ...S.card, overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr>{["Naam", "Role", "Dept", "Kise report", "Kis company par", "User ki nazar", "Aakhri login", "Status", ""].map((h) => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
            <tbody>
              {list.map((m) => {
                const st = statusOf(m);
                const owner = !!(m.platform_owner || Number(m.is_owner));
                const role = roleById[m.role_id];
                return (
                  <tr key={m.id} onClick={() => onOpen(m)} style={{ cursor: "pointer" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = T.surfaceB)} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                    <td style={S.td}>
                      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                        <span style={S.av}>{initials(m.name)}</span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: T.t1 }}>{m.name}{m.id === meId && <span style={{ ...S.muted, marginLeft: 6 }}>(aap)</span>}</div>
                          <div style={S.muted}>{m.title || m.phone || "—"}</div>
                        </div>
                      </div>
                    </td>
                    <td style={S.td}><span style={owner ? S.pill(T.blu, T.bluL) : S.pill(T.t2, T.sltL)}>{m.role_name || "—"}</span></td>
                    <td style={S.td}>{deptLabel(m.dept)}</td>
                    <td style={S.td}>{m.reports_to_name || <span style={S.muted}>—</span>}</td>
                    <td style={S.td}>{m.scope === "picked" ? `${m.company_count} chuni hui` : "Sab"}</td>
                    <td style={S.td}>{userViewLevel(role && role.perms, owner)}</td>
                    <td style={S.td}>{ago(m.last_login)}</td>
                    <td style={S.td}><span style={S.pill(st.c, st.bg)}>{st.t}</span></td>
                    <td style={{ ...S.td, width: 24 }}>{canManage && <IcChevR size={14} color={T.t4} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <Tree members={list} onOpen={onOpen} />}
    </>
  );
}

// Upar se neeche: jinka boss list me nahi wo jad (root); baaki unke neeche.
function Tree({ members, onOpen }) {
  const ids = new Set(members.map((m) => m.id));
  const kids = {};
  members.forEach((m) => { const p = ids.has(m.reports_to) ? m.reports_to : 0; (kids[p] = kids[p] || []).push(m); });
  // Pehle seedhi list (gehraai ke saath) bana lo — render me koi side-effect
  // nahi (StrictMode do baar render kare to bhi wahi). Gol-gol reports_to
  // (server rokta hai) ho bhi to chhoota member aakhir me jad bankar dikhe.
  const rows = [];
  const seen = new Set();
  const walk = (p, depth) => (kids[p] || []).forEach((m) => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    rows.push({ m, depth });
    walk(m.id, depth + 1);
  });
  walk(0, 0);
  members.forEach((m) => { if (!seen.has(m.id)) { seen.add(m.id); rows.push({ m, depth: 0 }); walk(m.id, 1); } });
  return (
    <div style={S.card}>
      {rows.map(({ m, depth }) => {
        const st = statusOf(m);
        return (
          <div key={m.id} onClick={() => onOpen(m)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", paddingLeft: 12 + depth * 26, borderBottom: `1px solid ${T.b1}`, cursor: "pointer", position: "relative" }}>
            {depth > 0 && <span style={{ position: "absolute", left: depth * 26 - 6, top: 0, bottom: "50%", borderLeft: `1.5px solid ${T.b2}`, borderBottom: `1.5px solid ${T.b2}`, width: 10 }} />}
            <span style={S.av}>{initials(m.name)}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontWeight: 600, color: T.t1, fontSize: 13 }}>{m.name}</span>
              <span style={{ ...S.muted, marginLeft: 8 }}>{m.title || m.role_name}</span>
            </div>
            <span style={S.pill(T.t2, T.sltL)}>{m.role_name}</span>
            <span style={S.pill(st.c, st.bg)}>{st.t}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── MEMBER DRAWER (jodo / badlo) ─────────────────────────────────────
function MemberDrawer({ mode, member, members, roles, catalogue, hq, meId, canManage, onClose, onDone, onError }) {
  const isAdd = mode === "add";
  const isSelf = member && member.id === meId;
  const targetOwner = member && (member.platform_owner || Number(member.is_owner));
  // Apne se bade role wale ko sirf Owner chhu sakta hai (server bhi yahi rokta hai).
  const mineAll = new Set(hq.perms || []);
  const memberRole = member && roles.find((r) => r.id === member.role_id);
  const roleOk = hq.owner || !member || (memberRole && !Number(memberRole.is_owner) && memberRole.perms.every((k) => mineAll.has(k)));
  const editable = canManage && !isSelf && (!targetOwner || hq.owner) && roleOk && !(member && member.platform_owner && !member.role_id);
  const [f, setF] = useState({ name: "", phone: "", email: "", title: "", dept: "", role_id: "", reports_to: "", scope: "all", company_ids: [] });
  const [picked, setPicked] = useState([]);     // [{id,name}]
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState(null);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (isAdd || !member || !member.role_id) {
      if (member) setF((p) => ({ ...p, name: member.name || "", phone: member.phone || "", email: member.email || "" }));
      return;
    }
    apiFetch("/saas-admin/team/members/" + member.id).then((r) => {
      if (!r.success) return;
      const m = r.member;
      setF({ name: m.name || "", phone: m.phone || "", email: m.email || "", title: m.title || "", dept: m.dept || "", role_id: String(m.role_id || ""),
        reports_to: m.reports_to ? String(m.reports_to) : "", scope: m.scope || "all", company_ids: (m.companies || []).map((c) => c.id) });
      setPicked(m.companies || []);
    });
  }, [isAdd, member]);

  // Wahi role dikhao jo ye de sakta hai: Owner sab; baaki — role ki har tick apne paas ho, Owner role nahi.
  const mine = new Set(hq.perms || []);
  const grantable = roles.filter((r) => hq.owner || (!Number(r.is_owner) && r.perms.every((k) => mine.has(k))));
  const role = roles.find((r) => String(r.id) === String(f.role_id));
  const bosses = members.filter((m) => m.role_id && Number(m.is_active) && (!member || m.id !== member.id));

  const save = async () => {
    if (!f.name.trim()) return onError("Naam likho");
    if (!/^[6-9]\d{9}$/.test(f.phone.trim())) return onError("Mobile 10 digit ka sahi number ho");
    if (!f.role_id) return onError("Role select karo");
    if (f.scope === "picked" && !picked.length) return onError("Kam se kam ek company select karo");
    setBusy(true);
    const body = { name: f.name.trim(), phone: f.phone.trim(), title: f.title, dept: f.dept, role_id: Number(f.role_id),
      reports_to: f.reports_to ? Number(f.reports_to) : null, scope: f.scope, company_ids: picked.map((c) => c.id) };
    if (isAdd) body.email = f.email.trim();
    const r = await apiFetch(isAdd ? "/saas-admin/team/members" : "/saas-admin/team/members/" + member.id, { method: isAdd ? "POST" : "PATCH", body });
    setBusy(false);
    if (!r.success) return onError(r.message || "Save nahi hua");
    // Mobile ka Sanchalan Admin wala login pehle se tha → wahi juda; naya password nahi bana.
    if (isAdd && r.data && r.data.existing) { onDone(r.message || "Member jud gaya"); onClose(); }
    else if (isAdd) { setCreds({ ...r.data.credentials, name: r.data.name, others: r.data.others || 0 }); onDone(r.message || "Member jud gaya"); }
    else { onDone(r.message || "Save ho gaya"); onClose(); }
  };

  const act = async (path, confirmMsg, okMsg, body) => {
    if (confirmMsg && !(await ask(confirmMsg))) return;
    setBusy(true);
    const r = await apiFetch("/saas-admin/team/members/" + member.id + path, { method: path ? "POST" : "PATCH", body: body || {} });
    setBusy(false);
    if (!r.success) return onError(r.message || "Nahi hua");
    if (r.data && r.data.credentials) setCreds({ mobile: member.phone, password: r.data.credentials.password, name: member.name });
    else { onDone(okMsg || r.message); onClose(); }
    if (r.data && r.data.credentials) onDone(r.message);
  };

  return (
    <>
      <div style={S.shade} onClick={onClose} />
      <div style={S.drawer}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${T.b1}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: T.t1 }}>{isAdd ? "Naya member" : member.name}</div>
            <div style={S.muted}>{isAdd ? "Mobile ka Sanchalan Admin me login pehle se ho to wahi judega; warna naya login banega. Customer company ke login nahi badalte." : (member.role_name || "") + (member.phone ? " · " + member.phone : "")}</div>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", display: "flex" }}><IcX size={18} color={T.t3} /></button>
        </div>

        {creds ? (
          <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ ...S.card, padding: 16, borderColor: T.bluM, background: T.bluL }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.t1, marginBottom: 8 }}>{creds.name} ka login</div>
              <div style={{ fontSize: 13, color: T.t2, lineHeight: 1.8 }}>Mobile: <b>{creds.mobile}</b><br />Password: <b>{creds.password}</b></div>
              <div style={{ ...S.muted, marginTop: 8 }}>Ye member ko khud batao. Pehle login par naya password banana zaroori hai. Ye password dobara nahi dikhega.</div>
              {creds.others > 0 && <div style={{ ...S.muted, marginTop: 6 }}>Is mobile ke {creds.others} aur company me alag login hain — wo waise hi rahenge. Login ke baad company list me "Sanchalan Admin" select karein.</div>}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn onClick={() => { try { navigator.clipboard.writeText(`Sanchalan Admin login\nMobile: ${creds.mobile}\nPassword: ${creds.password}\nPehle login par naya password banana hoga.`); } catch (_) { /* clipboard band */ } }}><IcChk size={13} />Copy karo</Btn>
              <Btn variant="ghost" color={T.t2} onClick={onClose}>Band karo</Btn>
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            {!editable && !isAdd && (
              <div style={{ ...S.card, padding: "10px 12px", background: T.ambL, borderColor: T.ambM, fontSize: 12, color: T.t2 }}>
                <IcLock size={12} color={T.amb} /> {isSelf ? "Apna access khud nahi badal sakte — kisi aur se karwao." : targetOwner ? "Owner ko sirf Owner badal sakta hai." : !roleOk ? "Inka role aapse bada hai — sirf Owner badal sakta hai." : "Sirf dekh sakte ho — badalne ke liye 'Member aur role banana' chahiye."}
              </div>
            )}
            <fieldset disabled={!isAdd && !editable} style={{ border: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <InputField label="Naam" required value={f.name} onChange={(v) => set("name", v)} placeholder="Neha Sharma" />
                <InputField label="Mobile (login ID)" required value={f.phone} onChange={(v) => set("phone", v.replace(/\D/g, "").slice(0, 10))} placeholder="98xxxxxxxx" />
                {isAdd && <InputField label="Email (zaroori nahi)" value={f.email} onChange={(v) => set("email", v)} placeholder="neha@…" />}
                <InputField label="Pad (title)" value={f.title} onChange={(v) => set("title", v)} placeholder="Support Executive" />
                <SelectField label="Dept" value={f.dept} onChange={(v) => set("dept", v)} placeholder="— select karo —" options={DEPTS.map((d) => ({ value: d.v, label: d.l }))} />
                <SelectField label="Kise report karta hai" value={f.reports_to} onChange={(v) => set("reports_to", v)} placeholder="— koi nahi (top) —"
                  options={bosses.map((m) => ({ value: String(m.id), label: `${m.name} · ${m.role_name}` }))} />
              </div>

              <div>
                <span style={S.label}>Role *</span>
                <SelectField value={f.role_id} onChange={(v) => set("role_id", v)} placeholder="— role select karo —"
                  options={(isAdd || editable ? grantable : roles).map((r) => ({ value: String(r.id), label: r.name + (r.description ? " — " + r.description : "") }))} />
                {role && <RolePreview role={role} catalogue={catalogue} />}
              </div>

              <div>
                <span style={S.label}>Kis company par kaam karega</span>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={S.opt(f.scope === "all")} onClick={() => set("scope", "all")}><span>●</span><span><b>Sab companies</b><div style={S.muted}>Role ki har cheez har customer par.</div></span></div>
                  <div style={S.opt(f.scope === "picked")} onClick={() => set("scope", "picked")}><span>●</span><span><b>Sirf chuni hui companies</b><div style={S.muted}>Platform ke jod (Dashboard, Audit) nahi dikhenge.</div></span></div>
                </div>
                {f.scope === "picked" && <CompanyPicker picked={picked} setPicked={setPicked} />}
              </div>
            </fieldset>

            {!isAdd && editable && (
              <div style={{ borderTop: `1px solid ${T.b1}`, paddingTop: 14, display: "flex", flexWrap: "wrap", gap: 8 }}>
                <Btn variant="ghost" color={T.t2} disabled={busy} onClick={() => act("/reset-password", `${member.name} ka password reset karein? Naya password aapko dikhega; pehle login par badalna hoga.`)}>Password reset</Btn>
                <Btn variant="ghost" color={T.t2} disabled={busy} onClick={() => act("/reset-pin", `${member.name} ka support PIN hata dein? Agli baar wo naya PIN banayega.`, "PIN hata diya")}>Support PIN reset</Btn>
                {Number(member.is_active)
                  ? <Btn variant="ghost" color={T.red} disabled={busy} onClick={() => act("", `${member.name} ko band karein? Login aur HQ ka access usi pal band.`, "Band ho gaya", { is_active: false })}>Band karo</Btn>
                  : <Btn variant="ghost" color={T.grn} disabled={busy} onClick={() => act("", `${member.name} ko wapas chalu karein?`, "Chalu ho gaya", { is_active: true })}>Chalu karo</Btn>}
              </div>
            )}
          </div>
        )}

        {!creds && (isAdd || editable) && (
          <div style={{ padding: "12px 20px", borderTop: `1px solid ${T.b1}`, display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Btn variant="ghost" color={T.t2} onClick={onClose}>Rehne do</Btn>
            <Btn disabled={busy} onClick={save}>{busy ? "Save ho raha hai…" : isAdd ? "Member banao" : "Save karo"}</Btn>
          </div>
        )}
      </div>
    </>
  );
}

function RolePreview({ role, catalogue }) {
  const owner = Number(role.is_owner) === 1;
  const has = new Set(role.perms || []);
  const areas = catalogue.filter((a) => owner || has.has(a.area + ".view"));
  const nope = owner ? [] : cannotDo(catalogue, role.perms);
  return (
    <div style={{ marginTop: 8, padding: "10px 12px", borderRadius: 8, background: T.surfaceB, border: `1px solid ${T.b1}`, fontSize: 12 }}>
      <div style={{ color: T.t2, marginBottom: 6 }}><b>Kar sakta hai:</b> {owner ? "Sab kuch, Team aur roles bhi." : areas.map((a) => AREA_LABEL[a.area] || a.area).join(", ") || "Kuch nahi"}</div>
      {!!nope.length && <div style={{ color: T.t3 }}><b>Nahi kar sakta:</b> {nope.join(", ")}</div>}
      <div style={{ color: T.t3, marginTop: 6 }}><b>User ki nazar se:</b> {userViewLevel(role.perms, owner)}</div>
    </div>
  );
}

function CompanyPicker({ picked, setPicked }) {
  const [all, setAll] = useState(null);
  const [q, setQ] = useState("");
  useEffect(() => { apiFetch("/saas-admin/team/company-options").then((r) => setAll(r.success ? r.companies : [])); }, []);
  const sel = new Set(picked.map((c) => c.id));
  const shown = (all || []).filter((c) => !q.trim() || String(c.name).toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  const toggle = (c) => setPicked((p) => (sel.has(c.id) ? p.filter((x) => x.id !== c.id) : [...p, { id: c.id, name: c.name }]));
  return (
    <div style={{ marginTop: 10, ...S.card }}>
      <div style={{ padding: 8, borderBottom: `1px solid ${T.b1}`, display: "flex", flexWrap: "wrap", gap: 6 }}>
        {picked.map((c) => (
          <span key={c.id} style={{ ...S.pill(T.blu, T.bluL), display: "inline-flex", gap: 6, alignItems: "center" }}>{c.name}
            <button type="button" onClick={() => toggle(c)} style={{ border: "none", background: "none", cursor: "pointer", display: "flex", padding: 0 }}><IcX size={11} color={T.blu} /></button>
          </span>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company khojo…" style={{ flex: "1 1 160px", border: "none", outline: "none", fontSize: 12.5, fontFamily: "inherit", padding: 4 }} />
      </div>
      <div style={{ maxHeight: 200, overflowY: "auto" }}>
        {all === null ? <div style={{ ...S.muted, padding: 10 }}>Load ho raha hai…</div> : shown.map((c) => (
          <label key={c.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 10px", fontSize: 12.5, cursor: "pointer", borderBottom: `1px solid ${T.b1}` }}>
            <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c)} />
            <span style={{ color: T.t1 }}>{c.name}</span>{c.city && <span style={S.muted}>{c.city}</span>}
            {Number(c.is_internal) === 1 && <Badge text="internal" color={T.slt} />}
          </label>
        ))}
      </div>
    </div>
  );
}

// ── ROLES ────────────────────────────────────────────────────────────
function Roles({ roles, catalogue, hq, canManage, onSaved, onError }) {
  const [selId, setSelId] = useState(roles[0] ? roles[0].id : null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const sel = selId === "new" ? null : roles.find((r) => r.id === selId);
  const mine = new Set(hq.perms || []);

  useEffect(() => {
    if (selId === "new") setDraft({ name: "", description: "", perms: [] });
    else if (sel) setDraft({ name: sel.name, description: sel.description || "", perms: [...sel.perms] });
  }, [selId, sel]);

  const owner = sel && Number(sel.is_owner) === 1;
  const editable = canManage && !owner && (selId === "new" || hq.owner || (sel && sel.perms.every((k) => mine.has(k)) && Number(sel.id) !== Number(hq.role_id)));
  const has = new Set(draft ? draft.perms : []);
  const flip = (area, key, on) => {
    setDraft((d) => {
      const p = new Set(d.perms);
      if (on) { p.add(key); p.add(area + ".view"); }
      else if (key === area + ".view") { [...p].forEach((k) => { if (k.startsWith(area + ".")) p.delete(k); }); }
      else p.delete(key);
      return { ...d, perms: [...p].sort() };
    });
  };
  const canTick = (key) => hq.owner || mine.has(key);

  const save = async () => {
    if (!draft.name.trim()) return onError("Role ka naam likho");
    setBusy(true);
    const r = await apiFetch(selId === "new" ? "/saas-admin/team/roles" : "/saas-admin/team/roles/" + selId, { method: selId === "new" ? "POST" : "PUT", body: draft });
    setBusy(false);
    if (!r.success) return onError(r.message || "Save nahi hua");
    if (selId === "new" && r.id) setSelId(r.id);
    onSaved(r.message || "Save ho gaya");
  };
  const remove = async () => {
    if (!(await ask(`"${sel.name}" role hata dein?`))) return;
    const r = await apiFetch("/saas-admin/team/roles/" + sel.id, { method: "DELETE" });
    if (!r.success) return onError(r.message || "Nahi hata");
    setSelId(roles[0] ? roles[0].id : null);
    onSaved(r.message || "Hata diya");
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 16, alignItems: "start" }}>
      <div style={S.card}>
        {roles.map((r) => (
          <div key={r.id} onClick={() => setSelId(r.id)} style={{ padding: "10px 12px", borderBottom: `1px solid ${T.b1}`, cursor: "pointer", background: selId === r.id ? T.bluL : "transparent", boxShadow: selId === r.id ? `inset 3px 0 0 ${T.blu}` : "none" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: T.t1 }}>{r.name}</span>
              <span style={S.muted}>{r.member_count} log</span>
            </div>
            {r.description && <div style={{ ...S.muted, marginTop: 2 }}>{r.description}</div>}
          </div>
        ))}
        {canManage && <div onClick={() => setSelId("new")} style={{ padding: "10px 12px", cursor: "pointer", color: T.blu, fontSize: 12.5, fontWeight: 600, display: "flex", gap: 6, alignItems: "center", background: selId === "new" ? T.bluL : "transparent" }}><IcPlus size={13} />Naya role</div>}
      </div>

      {draft && (
        <div style={{ ...S.card, padding: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 12, marginBottom: 14 }}>
            <InputField label="Role ka naam" value={draft.name} onChange={(v) => editable && setDraft((d) => ({ ...d, name: v }))} />
            <InputField label="Ek line me kaam" value={draft.description} onChange={(v) => editable && setDraft((d) => ({ ...d, description: v }))} />
          </div>
          {owner ? (
            <div style={{ fontSize: 12.5, color: T.t2, padding: "10px 12px", background: T.bluL, borderRadius: 8 }}><IcShield size={13} color={T.blu} /> Owner sab kuch kar sakta hai — Team, roles, company hamesha ke liye hatana. Ye role badalta nahi; Owner sirf Owner bana sakta hai.</div>
          ) : (
            <>
              <table style={{ borderCollapse: "collapse", width: "100%" }}>
                <thead><tr>{["Kaam ki jagah", "Dekhna", "Kaam karna", "Naazuk kaam (alag tick)"].map((h) => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
                <tbody>
                  {catalogue.map((a) => {
                    const vk = a.area + ".view";
                    const wk = a.area + ".work";
                    const Tick = ({ k, label }) => (
                      <label style={{ display: "inline-flex", gap: 6, alignItems: "center", marginRight: 12, fontSize: 12, color: canTick(k) ? T.t2 : T.t4, cursor: editable && canTick(k) ? "pointer" : "default", whiteSpace: "nowrap" }}>
                        <input type="checkbox" checked={has.has(k)} disabled={!editable || !canTick(k)} onChange={(e) => flip(a.area, k, e.target.checked)} />{label}
                      </label>
                    );
                    return (
                      <tr key={a.area}>
                        <td style={{ ...S.td, fontWeight: 600, color: T.t1 }}>{AREA_LABEL[a.area] || a.area}</td>
                        <td style={S.td}>{a.levels.includes("view") && <Tick k={vk} label="" />}</td>
                        <td style={S.td}>{a.levels.includes("work") ? <Tick k={wk} label="" /> : <span style={S.muted}>—</span>}</td>
                        <td style={S.td}>{(a.sensitive || []).length ? a.sensitive.map((s) => <Tick key={s} k={a.area + "." + s} label={keyLabel(a.area + "." + s)} />) : <span style={S.muted}>—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ marginTop: 12, fontSize: 12, color: T.t3 }}><b>Ye role kya NAHI kar sakta:</b> {cannotDo(catalogue, draft.perms).join(", ") || "Sab kar sakta hai (Owner jaisa) — dhyan se"}</div>
              <div style={{ marginTop: 4, ...S.muted }}>Sirf Owner: company hamesha ke liye hatana, delete password, kisi ko Owner banana.</div>
            </>
          )}
          {editable && (
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, gap: 8 }}>
              <div>{sel && !Number(sel.is_system) && <Btn variant="ghost" color={T.red} onClick={remove} disabled={busy || sel.member_count > 0} title={sel.member_count > 0 ? "Is role me log hain" : ""}>Role hatao</Btn>}</div>
              <Btn onClick={save} disabled={busy}>{busy ? "Save ho raha hai…" : selId === "new" ? "Role banao" : "Save karo"}</Btn>
            </div>
          )}
          {!editable && !owner && <div style={{ ...S.muted, marginTop: 12 }}><IcLock size={11} /> {canManage ? "Apna role ya apne se bada role nahi badal sakte." : "Sirf dekh sakte ho."}</div>}
        </div>
      )}
    </div>
  );
}

// ── ACTIVITY ─────────────────────────────────────────────────────────
function Activity({ members }) {
  const [uid, setUid] = useState("");
  const [d, setD] = useState(null);
  useEffect(() => {
    setD(null);
    apiFetch("/saas-admin/team/activity" + (uid ? "?user_id=" + uid : "")).then((r) => setD(r.success ? r : { sessions: [], actions: [] }));
  }, [uid]);
  const short = (x) => {
    if (!x) return "";
    try { const o = typeof x === "string" ? JSON.parse(x) : x; return Object.entries(o).slice(0, 4).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · "); } catch (_) { return String(x).slice(0, 120); }
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ maxWidth: 320 }}>
        <SelectField label="Kiska kaam" value={uid} onChange={setUid} placeholder="Sab log" options={members.map((m) => ({ value: String(m.id), label: m.name }))} />
      </div>
      {!d ? <div style={S.muted}>Load ho raha hai…</div> : (
        <>
          <div style={S.card}>
            <div style={{ padding: "10px 14px", fontWeight: 700, fontSize: 13, borderBottom: `1px solid ${T.b1}`, display: "flex", gap: 8, alignItems: "center" }}><IcActivity size={14} color={T.blu} />User ki nazar se khole</div>
            {!d.sessions.length ? <div style={{ ...S.muted, padding: 14 }}>Koi session nahi.</div> : (
              <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%" }}>
                <thead><tr>{["Kab", "Kisne", "Kiski ID", "Company", "Mode", "Wajah", "Badlav"].map((h) => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
                <tbody>{d.sessions.map((s) => (
                  <tr key={s.id}>
                    <td style={S.td}>{fmtDateTime(s.started_at)}</td>
                    <td style={S.td}>{s.by_name}</td>
                    <td style={S.td}>{s.target_name} <span style={S.muted}>{s.target_role}</span></td>
                    <td style={S.td}>{s.company_name || s.target_company_id}</td>
                    <td style={S.td}>{s.mode === "edit" ? <span style={S.pill(T.amb, T.ambL)}>Edit</span> : "Dekhna"}</td>
                    <td style={S.td}>{s.reason || <span style={S.muted}>—</span>}</td>
                    <td style={S.td}>{s.writes_count ? `${s.writes_count} · ${s.revert_choice === "reverted" ? "wapas kiye" : "rakhe"}` : "—"}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
          <div style={S.card}>
            <div style={{ padding: "10px 14px", fontWeight: 700, fontSize: 13, borderBottom: `1px solid ${T.b1}` }}>Team ke kaam</div>
            {!d.actions.length ? <div style={{ ...S.muted, padding: 14 }}>Kuch nahi.</div> : (
              <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%" }}>
                <thead><tr>{["Kab", "Kisne", "Kya", "Kahan", "Detail"].map((h) => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
                <tbody>{d.actions.map((a) => (
                  <tr key={a.id}>
                    <td style={S.td}>{fmtDateTime(a.created_at)}</td>
                    <td style={S.td}>{a.user_name}</td>
                    <td style={S.td}>{a.action} <span style={S.muted}>{a.entity_type}{a.entity_id ? " #" + a.entity_id : ""}</span></td>
                    <td style={S.td}>{a.company_name || "—"}</td>
                    <td style={{ ...S.td, ...S.muted, maxWidth: 380, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={short(a.details)}>{short(a.details)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

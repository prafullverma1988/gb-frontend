// Company delete — the one place both the Customers page and the Companies
// service tab go through when a company is no longer needed.
//
// Why this exists: the old flow called /purge with only `confirm_name`. The
// endpoint refuses any company that is still active or inside its retention
// window unless it also gets `force` + `reason`, and nothing in the UI could
// send those — so "Purge" was a dead end for every live company, and the error
// it showed leaked API parameter names at a human.
//
// Two genuinely different actions, kept visibly apart:
//   Deactivate — reversible, data stays. The right answer almost every time.
//   Delete     — irreversible. Only for test/mistake companies.
//
// The recovery file is downloaded BEFORE anything is deleted, not after. The
// endpoint does return its own export in the purge response, but that arrives
// once the rows are already gone: if that download fails there is no second
// chance (binlog is off — see docs/diagnostics/pre-deploy-block-check.md).
import { useState } from "react";
import { apiFetch, T, IcX, IcDownload, IcUsers, IcFolder } from "./tokens";
import { Btn, Badge, Callout, inputBase } from "./ui";

// Throws instead of swallowing — the caller gates the delete button on this
// having actually succeeded, so a silent failure here would be dangerous.
function download(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

// Do-kadam modal — kit ke Modal jaisa dikhta hai (overlay, 12 radius, hairline
// header/footer), par apna shell rakhta hai kyunki beech me step badalta hai.
function Shell({ children }) {
  return (
    <>
      <div style={{ position:"fixed", inset:0, background:"rgba(15,23,42,0.45)", zIndex:600 }}/>
      <div role="dialog" aria-modal="true" style={{ position:"fixed", top:"50%", left:"50%", transform:"translate(-50%,-50%)", width:"min(96vw, 500px)", maxHeight:"88vh",
        background:T.surface, borderRadius:12, zIndex:601, boxShadow:"0 20px 48px rgba(16,24,40,0.22)",
        overflow:"hidden", display:"flex", flexDirection:"column" }}>
        {children}
      </div>
    </>
  );
}

const headSx = { padding:"16px 20px", borderBottom:`1px solid ${T.b1}` };
const footSx = { padding:"12px 20px", borderTop:`1px solid ${T.b1}`, background:T.surfaceB, display:"flex", gap:8 };
const stepSx = { fontSize:12.5, fontWeight:600, color:T.t1, marginBottom:6 };
const hintSx = { fontSize:11.5, color:T.t4, marginTop:5 };

function Row({ Icon, label, value }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
      <Icon size={13} color={T.t4}/>
      <span style={{ fontSize:12, color:T.t3 }}>{label}</span>
      <span style={{ fontSize:13, fontWeight:600, color:T.t1 }}>{value}</span>
    </div>
  );
}

export default function DeleteCompanyModal({ company, onClose, onDone, setToast }) {
  const [step, setStep] = useState("choose");   // choose | delete
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState(null); // row count once saved
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");

  const c = company;
  const nameOk = name.trim() === String(c.name).trim();

  const deactivate = async () => {
    setBusy(true);
    const res = await apiFetch(`/saas-admin/companies/${c.id}/toggle`, { method:"PUT" });
    setBusy(false);
    if (!res.success) return setToast({ msg: res.message || "Deactivate nahi hua", type:"error" });
    setToast({ msg:`"${c.name}" band kar di gayi — data safe hai, kabhi bhi wapas chalu kar sakte ho` });
    onDone(); onClose();
  };

  const takeExport = async () => {
    setBusy(true);
    const res = await apiFetch(`/saas-admin/companies/${c.id}/export-data`, { method:"POST" });
    setBusy(false);
    if (!res.success) return setToast({ msg: res.message || "Export fail hua — delete rok diya", type:"error" });
    try {
      download(res.data, `${c.slug || c.id}-recovery.json`);
      setExported(res.data.meta.total_rows);
      setToast({ msg:`Recovery file download ho gayi — ${res.data.meta.total_rows} rows` });
    } catch (e) {
      setToast({ msg:"Recovery file save nahi hui — delete rok diya", type:"error" });
    }
  };

  const purge = async () => {
    setBusy(true);
    // force is deliberate here: the operator has typed the name and written a
    // reason, and both land in the audit row alongside force:true.
    const res = await apiFetch(`/saas-admin/companies/${c.id}/purge`, {
      method:"DELETE",
      body: { confirm_name: name.trim(), reason: reason.trim(), force: true },
    });
    setBusy(false);
    if (!res.success) return setToast({ msg: res.message || "Delete fail hua", type:"error" });
    // Second copy — the server takes its own dump right before deleting.
    if (res.export) { try { download(res.export, `${c.slug || c.id}-recovery-final.json`); } catch (_) {} }
    setToast({ msg: res.message });
    onDone(); onClose();
  };

  // ── STEP 1: what is this company, and which of the two do you want ──
  if (step === "choose") {
    return (
      <Shell>
        <div style={headSx}>
          <div style={{ fontSize:15, fontWeight:700, color:T.t1 }}>{c.name} hatani hai?</div>
          <div style={{ fontSize:12.5, color:T.t3, marginTop:3 }}>/{c.slug}</div>
        </div>

        <div style={{ padding:"12px 20px", display:"flex", gap:18, flexWrap:"wrap", alignItems:"center",
          background:T.surfaceB, borderBottom:`1px solid ${T.b1}` }}>
          <Row Icon={IcUsers} label="Users" value={c.user_count ?? "—"}/>
          <Row Icon={IcFolder} label="Projects" value={c.project_count ?? "—"}/>
          <Badge text={c.is_active ? "ACTIVE" : "INACTIVE"} color={c.is_active ? T.grn : T.red}/>
        </div>

        <div style={{ padding:"18px 20px", display:"flex", flexDirection:"column", gap:10 }}>
          <button onClick={deactivate} disabled={busy || !c.is_active} className={c.is_active ? "hqk-click" : undefined}
            style={{ textAlign:"left", padding:"13px 15px", borderRadius:10, cursor: c.is_active ? "pointer" : "not-allowed",
              border:`1px solid ${T.b1}`, background:T.surface, opacity: c.is_active ? 1 : 0.5, fontFamily:"inherit" }}>
            <div style={{ fontSize:13, fontWeight:600, color:T.t1, marginBottom:3 }}>
              Band kar do {c.is_active && <span style={{ fontSize:11, fontWeight:500, color:T.grn }}>— recommended</span>}
            </div>
            <div style={{ fontSize:12, color:T.t3, lineHeight:1.5 }}>
              {c.is_active
                ? "Login turant band. Saara data waise ka waisa rehta hai aur kabhi bhi wapas chalu kar sakte ho."
                : "Ye company pehle se band hai."}
            </div>
          </button>

          <button onClick={() => setStep("delete")} disabled={busy}
            style={{ textAlign:"left", padding:"13px 15px", borderRadius:10, cursor:"pointer",
              border:`1px solid ${T.redM}`, background:T.redL, fontFamily:"inherit" }}>
            <div style={{ fontSize:13, fontWeight:600, color:T.red, marginBottom:3 }}>Hamesha ke liye delete karo</div>
            <div style={{ fontSize:12, color:T.t3, lineHeight:1.5 }}>
              Poora data mit jayega — wapas nahi aayega. Sirf test ya galti se bani company ke liye.
            </div>
          </button>
        </div>

        <div style={{ ...footSx, justifyContent:"flex-end" }}>
          <Btn variant="outline" onClick={onClose}>Rehne do</Btn>
        </div>
      </Shell>
    );
  }

  // ── STEP 2: three locks, in order ──────────────────────────────────
  const canDelete = !!exported && nameOk && reason.trim().length >= 3 && !busy;

  return (
    <Shell>
      <div style={headSx}>
        <div style={{ fontSize:15, fontWeight:700, color:T.red }}>"{c.name}" hamesha ke liye delete</div>
        <div style={{ fontSize:12.5, color:T.t3, marginTop:3, lineHeight:1.5 }}>
          {c.user_count ?? 0} users aur {c.project_count ?? 0} projects ka saara data mit jayega. Ye wapas nahi aata.
        </div>
      </div>

      <div style={{ padding:"18px 20px", overflowY:"auto", display:"flex", flexDirection:"column", gap:16 }}>
        {/* 1 — recovery file, before anything is destroyed */}
        <div>
          <div style={stepSx}>1. Recovery file apne paas rakho</div>
          {exported ? (
            <Callout tone="ok" style={{ marginBottom:0 }}>
              Download ho gayi — {exported} rows. Delete karne se pehle isko safe jagah rakh lo.
            </Callout>
          ) : (
            <>
              <Btn variant="outline" onClick={takeExport} disabled={busy}>
                <IcDownload size={13}/> {busy ? "Ban rahi hai…" : "Recovery file download karo"}
              </Btn>
              <div style={hintSx}>
                Delete tabhi khulega jab ye file save ho jaye — wapas laane ka yahi ekmatra raasta hai.
              </div>
            </>
          )}
        </div>

        {/* 2 — exact name. No hqk-in focus ring here: the green/red border IS
            the match signal and must stay visible while typing. */}
        <div>
          <div style={stepSx}>
            2. Company ka naam bilkul waisa hi likho — <span style={{ fontFamily:"monospace", color:T.red }}>{c.name}</span>
          </div>
          <input value={name} onChange={e => setName(e.target.value)} placeholder={c.name} disabled={!exported}
            style={{ ...inputBase, fontFamily:"monospace",
              border:`1px solid ${name ? (nameOk ? T.grnM : T.redM) : T.b2}`, background: exported ? T.surface : T.surfaceB }}/>
        </div>

        {/* 3 — reason: mandatory server-side with force, and it lands in audit_logs */}
        <div>
          <div style={stepSx}>3. Kyun delete kar rahe ho?</div>
          <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} disabled={!exported}
            placeholder="jaise: test company thi, galti se bani" className="hqk-in"
            style={{ ...inputBase, height:"auto", padding:"9px 11px", fontSize:13, resize:"vertical", lineHeight:1.5,
              background: exported ? T.surface : T.surfaceB }}/>
          <div style={hintSx}>Audit log me aapke naam ke saath save hoga.</div>
        </div>
      </div>

      <div style={{ ...footSx, justifyContent:"space-between" }}>
        <Btn variant="outline" onClick={() => setStep("choose")} disabled={busy}>Peeche</Btn>
        <div style={{ display:"flex", gap:8 }}>
          <Btn variant="outline" onClick={onClose} disabled={busy}>Rehne do</Btn>
          <Btn color={T.red} onClick={purge} disabled={!canDelete}>
            <IcX size={13}/> {busy ? "Delete ho raha…" : "Hamesha ke liye delete karo"}
          </Btn>
        </div>
      </div>
    </Shell>
  );
}

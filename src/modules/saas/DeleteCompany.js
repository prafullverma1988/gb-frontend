// Company delete — company page ke ⋯ menu se (6 Dec 2026 se list me button nahi).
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
// 6 Dec 2026 (Prafull): hamesha ka delete ab 2 MANZOORI ke baad hi —
//   request (wajah) → 2 alag log haan kahein (requester khud nahi; Owner zaroori,
//   ya Owner ne khud bheji ho to 2 aur) → Owner wahi 3-taala delete chalata hai.
//   Koi ek "na" = band. 48 ghante ki khidki. Niyam server par
//   (routes/saas-admin.js "COMPANY DELETE — 2 manzoori"); ye panna sirf dikhata hai.
//
// The recovery file is downloaded BEFORE anything is deleted, not after. The
// endpoint does return its own export in the purge response, but that arrives
// once the rows are already gone: if that download fails there is no second
// chance (binlog is off — see docs/diagnostics/pre-deploy-block-check.md).
import { useState, useEffect, useCallback } from "react";
import { apiFetch, T, IcX, IcDownload, IcUsers, IcFolder, IcChk, fmtDateTime } from "./tokens";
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
const metaSx = { fontSize:12, color:T.t3, lineHeight:1.55 };

function Row({ Icon, label, value }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
      <Icon size={13} color={T.t4}/>
      <span style={{ fontSize:12, color:T.t3 }}>{label}</span>
      <span style={{ fontSize:13, fontWeight:600, color:T.t1 }}>{value}</span>
    </div>
  );
}

// Request ki haalat — ek shabd + rang
const REQ_STATUS = {
  pending:   { text:"Manzoori baaki",      tone:"warn" },
  ready:     { text:"Manzoor",             tone:"danger" },
  rejected:  { text:"Na kaha gaya",        tone:"neutral" },
  cancelled: { text:"Wapas li gayi",       tone:"neutral" },
  expired:   { text:"Samay khatam",        tone:"neutral" },
  done:      { text:"Delete ho chuki",     tone:"neutral" },
};
export const reqOpen = (r) => !!r && (r.status === "pending" || r.status === "ready");

export default function DeleteCompanyModal({ company, onClose, onDone, setToast, canToggle = true, onChange }) {
  const [step, setStep] = useState("choose");   // choose | newreq | request | delete
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState(null); // row count once saved
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [req, setReq] = useState(undefined);      // undefined = load ho raha; null = koi request nahi
  const [me, setMe] = useState({});
  const [reqReason, setReqReason] = useState("");
  const [note, setNote] = useState("");

  const c = company;
  const nameOk = name.trim() === String(c.name).trim();

  const take = useCallback((res) => {
    setReq(res.data || null); setMe(res.me || {});
    if (onChange) onChange(res.data || null);
  }, [onChange]);
  useEffect(() => {
    apiFetch(`/saas-admin/companies/${c.id}/delete-request`)
      .then((res) => { if (res && res.success) take(res); else setReq(null); })
      .catch(() => setReq(null));
  }, [c.id, take]);

  const deactivate = async () => {
    setBusy(true);
    const res = await apiFetch(`/saas-admin/companies/${c.id}/toggle`, { method:"PUT" });
    setBusy(false);
    if (!res.success) return setToast({ msg: res.message || "Deactivate nahi hua", type:"error" });
    setToast({ msg:`"${c.name}" band kar di gayi — data safe hai, kabhi bhi wapas chalu kar sakte ho` });
    onDone(); onClose();
  };

  // ── 2 manzoori: request / haan-na / wapas ──
  const sendRequest = async () => {
    setBusy(true);
    const res = await apiFetch(`/saas-admin/companies/${c.id}/delete-request`, { method:"POST", body:{ reason: reqReason.trim() } });
    setBusy(false);
    if (!res.success) return setToast({ msg: res.message || "Request nahi gayi", type:"error" });
    take(res); setStep("request");
    setToast({ msg:"Delete ki request bhej di — 2 manzoori ke baad hi delete hoga" });
  };
  const castVote = async (decision) => {
    setBusy(true);
    const res = await apiFetch(`/saas-admin/delete-requests/${req.id}/vote`, { method:"POST", body:{ decision, note: note.trim() } });
    setBusy(false);
    if (!res.success) return setToast({ msg: res.message || "Faisla save nahi hua", type:"error" });
    take(res); setNote("");
    setToast({ msg: decision === "approve"
      ? (res.data.status === "ready" ? "Manzoori poori — ab Owner delete kar sakta hai" : "Aapki haan darj — aur manzoori baaki")
      : "Aapne na kaha — request band" });
  };
  const cancelRequest = async () => {
    setBusy(true);
    const res = await apiFetch(`/saas-admin/delete-requests/${req.id}/cancel`, { method:"POST" });
    setBusy(false);
    if (!res.success) return setToast({ msg: res.message || "Request wapas nahi hui", type:"error" });
    take(res); setStep("choose");
    setToast({ msg:"Delete request wapas le li" });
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

  const open = reqOpen(req);
  const head = (
    <div style={{ padding:"12px 20px", display:"flex", gap:18, flexWrap:"wrap", alignItems:"center",
      background:T.surfaceB, borderBottom:`1px solid ${T.b1}` }}>
      <Row Icon={IcUsers} label="Users" value={c.user_count ?? "—"}/>
      <Row Icon={IcFolder} label="Projects" value={c.project_count ?? "—"}/>
      <Badge text={c.is_active ? "ACTIVE" : "INACTIVE"} color={c.is_active ? T.grn : T.red}/>
    </div>
  );

  // ── STEP 1: what is this company, and which of the two do you want ──
  if (step === "choose") {
    const last = req && !open ? REQ_STATUS[req.status] : null;
    return (
      <Shell>
        <div style={headSx}>
          <div style={{ fontSize:15, fontWeight:700, color:T.t1 }}>{c.name} hatani hai?</div>
          <div style={{ fontSize:12.5, color:T.t3, marginTop:3 }}>/{c.slug}</div>
        </div>
        {head}

        <div style={{ padding:"18px 20px", display:"flex", flexDirection:"column", gap:10 }}>
          {canToggle && (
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
          )}

          {req === undefined ? (
            <div style={{ ...metaSx, padding:"13px 15px" }}>Delete ki haalat dekh rahe hain…</div>
          ) : open ? (
            <button onClick={() => setStep("request")} disabled={busy} className="hqk-click"
              style={{ textAlign:"left", padding:"13px 15px", borderRadius:10, cursor:"pointer",
                border:`1px solid ${T.redM}`, background:T.redL, fontFamily:"inherit" }}>
              <div style={{ fontSize:13, fontWeight:600, color:T.red, marginBottom:3, display:"flex", alignItems:"center", gap:8 }}>
                Delete request khuli hai <Badge text={`${req.approvals}/${req.need} manzoori`} tone={req.status === "ready" ? "danger" : "warn"}/>
              </div>
              <div style={{ fontSize:12, color:T.t3, lineHeight:1.5 }}>
                {req.requested_by_name || "—"} ne maangi · {req.status === "ready" ? "manzoori poori — Owner delete kar sakta hai" : "dekho, haan / na do"}
              </div>
            </button>
          ) : (
            <button onClick={() => setStep("newreq")} disabled={busy || !me.can_request}
              style={{ textAlign:"left", padding:"13px 15px", borderRadius:10, cursor: me.can_request ? "pointer" : "not-allowed",
                border:`1px solid ${T.redM}`, background:T.redL, fontFamily:"inherit", opacity: me.can_request ? 1 : 0.6 }}>
              <div style={{ fontSize:13, fontWeight:600, color:T.red, marginBottom:3 }}>Hamesha ke liye delete — request bhejo</div>
              <div style={{ fontSize:12, color:T.t3, lineHeight:1.5 }}>
                {me.can_request
                  ? "Poora data mit jayega. 2 logon ki manzoori (Owner zaroori) ke baad hi delete hoga."
                  : "Delete ki request bhejne ka haq aapke role me nahi hai."}
              </div>
              {last && <div style={{ fontSize:11.5, color:T.t4, marginTop:6 }}>Pichhli request: {last.text.toLowerCase()} · {fmtDateTime(req.decided_at || req.created_at)}</div>}
            </button>
          )}
        </div>

        <div style={{ ...footSx, justifyContent:"flex-end" }}>
          <Btn variant="outline" onClick={onClose}>Rehne do</Btn>
        </div>
      </Shell>
    );
  }

  // ── Nayi request: sirf wajah ──
  if (step === "newreq") {
    const ok = reqReason.trim().length >= 10 && !busy;
    return (
      <Shell>
        <div style={headSx}>
          <div style={{ fontSize:15, fontWeight:700, color:T.red }}>"{c.name}" delete ki request</div>
          <div style={{ ...metaSx, marginTop:3 }}>
            Abhi kuch delete nahi hoga. 2 log haan kahenge (aap khud nahi; Owner zaroori), tab Owner delete chalayega. 48 ghante me manzoori na mili to request khatam.
          </div>
        </div>
        <div style={{ padding:"18px 20px" }}>
          <div style={stepSx}>Kyun delete karni hai?</div>
          <textarea value={reqReason} onChange={e => setReqReason(e.target.value.slice(0, 500))} rows={3} autoFocus
            placeholder="jaise: test ke liye bani thi, customer ne mana kar diya, data nahi chahiye" className="hqk-in"
            style={{ ...inputBase, height:"auto", padding:"9px 11px", fontSize:13, resize:"vertical", lineHeight:1.5 }}/>
          <div style={hintSx}>Manzoori dene wale yahi padhenge. Kam se kam 10 akshar.</div>
        </div>
        <div style={{ ...footSx, justifyContent:"space-between" }}>
          <Btn variant="outline" onClick={() => setStep("choose")} disabled={busy}>Peeche</Btn>
          <Btn color={T.red} onClick={sendRequest} disabled={!ok}>{busy ? "Bhej rahe…" : "Request bhejo"}</Btn>
        </div>
      </Shell>
    );
  }

  // ── Request ka byora: kisne maangi, kisne haan / na kaha, mera button ──
  if (step === "request" && req) {
    const st = REQ_STATUS[req.status] || REQ_STATUS.pending;
    return (
      <Shell>
        <div style={headSx}>
          <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
            <div style={{ fontSize:15, fontWeight:700, color:T.t1 }}>Delete request — {c.name}</div>
            <Badge text={st.text} tone={st.tone}/>
          </div>
          <div style={{ ...metaSx, marginTop:4 }}>
            {req.requested_by_name || "—"}{req.requester_is_owner ? " (Owner)" : ""} · {fmtDateTime(req.created_at)}
            {open && <> · {req.status === "ready" ? "delete ki khidki" : "manzoori"} {fmtDateTime(req.expires_at)} tak</>}
          </div>
        </div>

        <div style={{ padding:"16px 20px", overflowY:"auto", display:"flex", flexDirection:"column", gap:14 }}>
          <div>
            <div style={stepSx}>Wajah</div>
            <div style={{ fontSize:13, color:T.t2, lineHeight:1.55, whiteSpace:"pre-wrap" }}>{req.reason}</div>
          </div>

          <div>
            <div style={{ ...stepSx, display:"flex", alignItems:"center", gap:8 }}>
              Manzoori <span style={{ fontWeight:700, color: req.approvals >= req.need && req.owner_ok ? T.grn : T.t1 }}>{req.approvals}/{req.need}</span>
              <span style={{ fontSize:11.5, fontWeight:500, color: req.owner_ok ? T.grn : T.amb }}>
                {req.requester_is_owner ? "· Owner ne khud bheji — 2 aur chahiye" : req.owner_ok ? "· Owner ne haan kaha" : "· Owner ki haan zaroori"}
              </span>
            </div>
            {req.votes.length === 0 ? (
              <div style={metaSx}>Abhi kisi ne faisla nahi diya.</div>
            ) : req.votes.map(v => (
              <div key={v.user_id} style={{ display:"flex", gap:8, alignItems:"flex-start", padding:"7px 0", borderTop:`1px solid ${T.b1}` }}>
                <span style={{ width:18, height:18, borderRadius:"50%", flexShrink:0, marginTop:1, display:"flex", alignItems:"center", justifyContent:"center",
                  background: v.decision === "approve" ? T.grnL : T.redL }}>
                  {v.decision === "approve" ? <IcChk size={11} color={T.grn}/> : <IcX size={11} color={T.red}/>}
                </span>
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:12.5, fontWeight:600, color:T.t1 }}>
                    {v.user_name || "—"}{Number(v.is_owner) === 1 ? " (Owner)" : ""} <span style={{ fontWeight:400, color:T.t4 }}>· {v.decision === "approve" ? "haan" : "na"} · {fmtDateTime(v.created_at)}</span>
                  </div>
                  {v.note && <div style={{ ...metaSx, marginTop:2 }}>{v.note}</div>}
                </div>
              </div>
            ))}
          </div>

          {me.can_vote && (
            <div>
              <div style={stepSx}>Aapka faisla</div>
              <input value={note} onChange={e => setNote(e.target.value.slice(0, 255))} placeholder="note (zaroori nahi) — na kehne par wajah likh do" className="hqk-in" style={inputBase}/>
            </div>
          )}
          {req.status === "ready" && !me.can_execute && (
            <Callout tone="info" style={{ marginBottom:0 }}>Manzoori poori — Owner final delete karega.</Callout>
          )}
          {req.status === "pending" && !me.can_vote && (
            <div style={metaSx}>
              {me.mine ? "Aapki request — baaki log haan / na denge." : me.voted ? "Aap faisla de chuke — baaki logon ka intezaar." : "Is request par faisla dene ka haq aapke role me nahi hai."}
            </div>
          )}
        </div>

        <div style={{ ...footSx, justifyContent:"space-between", flexWrap:"wrap" }}>
          <div style={{ display:"flex", gap:8 }}>
            <Btn variant="outline" onClick={() => setStep("choose")} disabled={busy}>Peeche</Btn>
            {me.can_cancel && <Btn variant="ghost" color={T.t2} onClick={cancelRequest} disabled={busy}>Request wapas lo</Btn>}
          </div>
          <div style={{ display:"flex", gap:8 }}>
            {me.can_vote && <>
              <Btn variant="outline" color={T.red} onClick={() => castVote("reject")} disabled={busy}>Na</Btn>
              <Btn onClick={() => castVote("approve")} disabled={busy}><IcChk size={13}/> Haan, manzoor</Btn>
            </>}
            {me.can_execute && (
              <Btn color={T.red} onClick={() => { setReason(r => r || req.reason || ""); setStep("delete"); }} disabled={busy}>
                Ab delete karo →
              </Btn>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  // ── STEP 2 (sirf Owner, manzoori ke baad): three locks, in order ──────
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
        <Btn variant="outline" onClick={() => setStep(req ? "request" : "choose")} disabled={busy}>Peeche</Btn>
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

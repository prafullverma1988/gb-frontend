// ════════════════════════════════════════════════════════════════
// Chhote theke — Work Order ka halka roop (RKU-003, 7 Dec 2026, Prafull)
//
// Site par aaya koi bhi aadmi, ek kaam, ek rakam (ya naap ka rate). Wo
// Subcontractor library ka aadmi nahi; bada WO is kaam ke liye bhaari hai.
// Asli kaam phone se hota hai (sanchalan-app src/chhotaTheka.js); web par wahi
// list, theka dena, "kaam hua" likhna aur company ki seema (sirf Admin).
// Paisa: Finance → Party Payment (web) ya phone ke card ka "Paisa do".
// Server: /api/chhota-theka (gb-backend routes/chhota-theka.js).
//   • ChhoteThekeRow — Subcon tab ke baayein panel ki ek line → modal
// ════════════════════════════════════════════════════════════════
import React, { useState, useEffect, useCallback, useRef } from "react";
import api from "../../config/api";
import { T, localYMD } from "../shared/tokens";
import { t } from "../../i18n";

const rs = (n) => "₹" + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN");
const q3 = (v) => String(+(Math.round((Number(v) || 0) * 1000) / 1000).toFixed(3));
const UNITS = ["sqft", "rft", "sqm", "cum", "rmt", "nos", "kg", "bag", "trip"];
const btn = (c, solid) => ({ padding: "5px 10px", borderRadius: 6, fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
  border: "1px solid " + c, background: solid ? c : T.surface, color: solid ? "white" : c });
const inp = { padding: "7px 10px", borderRadius: 6, border: "1.5px solid " + T.b1, fontSize: 12.5, outline: "none", fontFamily: "inherit", width: "100%", boxSizing: "border-box" };
const lbl = { fontSize: 10, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", display: "block", marginBottom: 3 };
const th = { textAlign: "left", fontSize: 10, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", padding: "7px 8px", borderBottom: "1px solid " + T.b1 };
const td = { fontSize: 12, color: T.t1, padding: "8px", borderBottom: "1px solid " + T.b1, verticalAlign: "top" };

// ── Theka do (form) ──────────────────────────────────────────────
function NewTheka({ projectId, limit, onSaved, onCancel }) {
  const [person, setPerson] = useState(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [people, setPeople] = useState([]);
  const [work, setWork] = useState("");
  const [mode, setMode] = useState("lump");
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("");
  const [unit, setUnit] = useState("sqft");
  const [qty, setQty] = useState("");
  const [crew, setCrew] = useState({ mistri: "", worker: "", reja: "" });
  const [same, setSame] = useState(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (person) return undefined;
    const my = ++seq.current;
    const s = (name.trim().length >= 2 ? name.trim() : "") || (phone.replace(/\D/g, "").length >= 3 ? phone.trim() : "");
    const timer = setTimeout(() => {
      api.get("/chhota-theka/people" + (s ? "?search=" + encodeURIComponent(s) : ""))
        .then((r) => { if (my === seq.current) setPeople(r && r.success && Array.isArray(r.data) ? r.data : []); }).catch(() => {});
    }, s ? 300 : 0);
    return () => clearTimeout(timer);
  }, [name, phone, person]);

  const total = mode === "lump" ? Number(amount) || 0 : (Number(rate) || 0) * (Number(qty) || 0);
  const save = async (extra) => {
    setErr("");
    if (!person && name.trim().length < 2) { setErr(t("theka.err_naam")); return; }
    if (work.trim().length < 2) { setErr(t("theka.err_kaam")); return; }
    if (mode === "lump" && !(Number(amount) > 0)) { setErr(t("theka.err_rakam")); return; }
    if (mode === "naap" && !(Number(rate) > 0)) { setErr(t("theka.err_rate")); return; }
    setSaving(true);
    const r = await api.post("/chhota-theka", {
      project_id: projectId, work: work.trim(), mode, date: localYMD(),
      ...(person ? { party_id: person.id } : { name: name.trim() }),
      phone: phone.trim() || undefined,
      ...(mode === "lump" ? { amount: Number(amount) } : { rate: Number(rate), unit, qty: Number(qty) || 0 }),
      crew: { mistri: Number(crew.mistri) || 0, worker: Number(crew.worker) || 0, reja: Number(crew.reja) || 0 },
      ...(extra || {}),
    }).catch((e) => (e && e.data) || null);
    setSaving(false);
    if (r && r.success) { onSaved(r); return; }
    if (r && r.code === "THEKA_SAME_NAME" && Array.isArray(r.matches)) { setSame(r.matches); return; }
    setErr((r && r.message) || t("theka.save_fail"));
  };
  const crewBox = (k, label) => (
    <div style={{ width: 80 }}>
      <label style={lbl}>{label}</label>
      <input type="number" min="0" value={crew[k]} aria-label={label} onChange={(e) => setCrew({ ...crew, [k]: e.target.value })} placeholder="0" style={inp} />
    </div>
  );

  return (
    <div style={{ padding: 12, background: T.surfaceB, border: "1px solid " + T.b1, borderRadius: 8, marginBottom: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.t1, marginBottom: 10 }}>{t("theka.new_title")}</div>
      {err && <div role="alert" style={{ color: T.red, fontSize: 12, marginBottom: 8 }}>{err}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr 1.6fr", gap: 10 }}>
        <div>
          <label style={lbl}>{t("theka.kisko")}</label>
          {person ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 9px", borderRadius: 6, border: "1px solid " + T.ind, background: T.indL }}>
              <b style={{ flex: 1, fontSize: 12.5 }}>{person.name}{person.phone ? " · " + person.phone : ""}</b>
              <button style={btn(T.t3)} onClick={() => { setPerson(null); setSame(null); }}>{t("theka.badlo")}</button>
            </div>
          ) : (
            <input value={name} onChange={(e) => { setName(e.target.value); setSame(null); }} placeholder={t("theka.naam_ph")} aria-label={t("theka.naam_ph")} style={inp} />
          )}
        </div>
        <div>
          <label style={lbl}>{t("theka.phone_ph")}</label>
          <input value={phone} disabled={!!person} onChange={(e) => setPhone(e.target.value)} maxLength={13} aria-label={t("theka.phone_ph")} style={inp} />
        </div>
        <div>
          <label style={lbl}>{t("theka.kaam")}</label>
          <input value={work} onChange={(e) => setWork(e.target.value)} maxLength={300} placeholder={t("theka.kaam_ph")} aria-label={t("theka.kaam")} style={inp} />
        </div>
      </div>
      {!person && people.length > 0 && (
        <div style={{ marginTop: 6, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 11, color: T.t4 }}>{t("theka.pehle_aaye")}:</span>
          {people.slice(0, 8).map((x) => (
            <button key={x.id} onClick={() => { setPerson(x); setSame(null); setErr(""); }} style={btn(T.ind)}>{x.name}{x.phone ? " · " + x.phone : ""}</button>
          ))}
        </div>
      )}
      {same && (
        <div style={{ marginTop: 8, padding: 9, background: T.ambL, border: "1px solid " + T.ambM, borderRadius: 6, fontSize: 12 }}>
          <b>{t("theka.same_q", { name: name.trim() })}</b>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
            {same.map((m) => <button key={m.id} disabled={saving} style={btn(T.ind, true)} onClick={() => save({ party_id: m.id, name: undefined })}>{t("theka.same_wahi", { name: m.name })}{m.phone ? " · " + m.phone : ""}</button>)}
            <button disabled={saving} style={btn(T.t3)} onClick={() => save({ force_new: true })}>{t("theka.same_naya")}</button>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
        <div style={{ width: 230 }}>
          <label style={lbl}>{t("theka.rakam_kaise")}</label>
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label={t("theka.rakam_kaise")} style={inp}>
            <option value="lump">{t("theka.mode_lump")}</option>
            <option value="naap">{t("theka.mode_naap")}</option>
          </select>
        </div>
        {mode === "lump" ? (
          <div style={{ width: 150 }}>
            <label style={lbl}>{t("theka.rakam")}</label>
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={t("theka.rakam")} style={inp} />
          </div>
        ) : (<>
          <div style={{ width: 100 }}>
            <label style={lbl}>{t("theka.rate")}</label>
            <input type="number" value={rate} onChange={(e) => setRate(e.target.value)} aria-label={t("theka.rate")} style={inp} />
          </div>
          <div style={{ width: 90 }}>
            <label style={lbl}>{t("theka.unit")}</label>
            <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={t("theka.unit")} style={inp}>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select>
          </div>
          <div style={{ width: 150 }}>
            <label style={lbl}>{t("theka.andaazan")}</label>
            <input type="number" value={qty} onChange={(e) => setQty(e.target.value)} aria-label={t("theka.andaazan")} style={inp} />
          </div>
        </>)}
        {crewBox("mistri", t("theka.mistri"))}
        {crewBox("worker", t("theka.worker"))}
        {crewBox("reja", t("theka.reja"))}
      </div>
      {total > Number(limit) + 0.005 && <div style={{ marginTop: 8, fontSize: 12, color: T.amb }}>{t("theka.seema_upar", { limit: rs(limit) })}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button disabled={saving} onClick={() => save()} style={{ ...btn(T.ind, true), padding: "7px 16px", opacity: saving ? 0.6 : 1 }}>
          {saving ? t("common.saving") : t("theka.btn_do") + (total > 0 ? " — " + rs(total) : "")}
        </button>
        <button onClick={onCancel} style={btn(T.t3)}>{t("common.cancel")}</button>
      </div>
    </div>
  );
}

// ── Modal: seema + form + list ───────────────────────────────────
function ChhoteThekeModal({ projectId, project, onClose, onCount }) {
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("open");
  const [limit, setLimit] = useState(5000);
  const [can, setCan] = useState({ create: false, set_limit: false });
  const [showNew, setShowNew] = useState(false);
  const [editLimit, setEditLimit] = useState(null);     // null = band; string = likha ja raha
  const [kaamFor, setKaamFor] = useState(null);         // row id
  const [qty, setQty] = useState("");
  const [close, setClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    api.get("/chhota-theka?project_id=" + projectId + "&status=" + tab).then((r) => {
      if (r && r.success) {
        setRows(Array.isArray(r.data) ? r.data : []);
        if (r.limit != null) setLimit(Number(r.limit));
        setCan(r.can || {});
        if (tab === "open" && onCount) onCount((r.data || []).length);
      } else setRows([]);
    }).catch(() => setRows([]));
  }, [projectId, tab, onCount]);
  useEffect(() => { load(); }, [load]);

  const run = async (call, okMsg) => {
    setBusy(true); setErr(""); setMsg("");
    const r = await call().catch((e) => (e && e.data) || null);
    setBusy(false);
    if (r && r.success) { setKaamFor(null); setQty(""); setClose(false); setMsg(typeof okMsg === "function" ? okMsg(r) : okMsg); load(); }
    else setErr((r && r.message) || t("theka.save_fail"));
    return r;
  };
  const saveLimit = async () => {
    const v = Number(editLimit);
    if (!Number.isFinite(v) || v < 0) { setErr(t("theka.seema_galat")); return; }
    const r = await run(() => api.put("/chhota-theka/setting", { limit: v }), t("theka.seema_saved"));
    if (r && r.success) setEditLimit(null);
  };
  const kaam = (row) => {
    const naap = row.mode === "naap";
    if (naap && !(Number(qty) > 0)) { setErr(t("theka.err_qty")); return; }
    run(() => api.post("/chhota-theka/" + row.id + "/kaam", naap ? { qty: Number(qty), close, date: localYMD() } : { done: true, date: localYMD() }),
      (r) => (r.approved ? t("theka.msg_pakka", { amt: rs(r.gross) }) : t("theka.msg_approval", { amt: rs(r.gross), limit: rs(limit) })));
  };
  const list = rows || [];
  const chip = (id, label) => (
    <button onClick={() => { setRows(null); setTab(id); }} aria-pressed={tab === id}
      style={{ padding: "4px 12px", borderRadius: 14, fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
        border: "1px solid " + (tab === id ? T.ind : T.b1), background: tab === id ? T.indL : T.surface, color: tab === id ? T.ind : T.t3 }}>{label}</button>
  );

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div role="dialog" aria-label={t("theka.title")} style={{ width: "min(1040px, 94vw)", maxHeight: "88vh", background: T.surface, borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "12px 16px", borderBottom: "1px solid " + T.b1, display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.t1 }}>{t("theka.title")}</div>
            <div style={{ fontSize: 11.5, color: T.t3 }}>{(project && project.name) || ""}</div>
          </div>
          <button onClick={onClose} style={btn(T.t3)}>{t("common.close")}</button>
        </div>

        <div style={{ padding: 16, overflowY: "auto" }}>
          {/* Seema */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "8px 10px", background: T.indL, borderRadius: 8, marginBottom: 12, fontSize: 12, color: T.t1 }}>
            <span style={{ flex: 1, minWidth: 260, lineHeight: 1.45 }}>{t("theka.seema_line", { limit: rs(limit) })}</span>
            {can.set_limit && editLimit === null && <button style={btn(T.ind)} onClick={() => setEditLimit(String(limit))}>{t("theka.seema_badlo")}</button>}
            {editLimit !== null && (<>
              <input type="number" min="0" value={editLimit} onChange={(e) => setEditLimit(e.target.value)} aria-label={t("theka.seema_label")} style={{ ...inp, width: 120 }} />
              <button disabled={busy} style={btn(T.ind, true)} onClick={saveLimit}>{t("common.save")}</button>
              <button style={btn(T.t3)} onClick={() => setEditLimit(null)}>{t("common.cancel")}</button>
            </>)}
          </div>

          {msg && <div role="status" style={{ color: T.grn, fontSize: 12.5, marginBottom: 8 }}>{msg}</div>}
          {err && <div role="alert" style={{ color: T.red, fontSize: 12.5, marginBottom: 8 }}>{err}</div>}

          <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10 }}>
            {chip("open", t("theka.tab_khule"))}
            {chip("closed", t("theka.tab_band"))}
            <span style={{ flex: 1 }} />
            {can.create && !showNew && <button style={btn(T.ind, true)} onClick={() => { setShowNew(true); setMsg(""); }}>{t("theka.btn_new")}</button>}
          </div>

          {showNew && <NewTheka projectId={projectId} limit={limit} onCancel={() => setShowNew(false)}
            onSaved={(r) => {
              setShowNew(false);
              setMsg(t(r.over_limit ? "theka.msg_diya_upar" : "theka.msg_diya", { name: (r.data && r.data.name) || "", limit: rs(limit) }));
              if (tab !== "open") { setRows(null); setTab("open"); } else load();
            }} />}

          {rows === null && <div style={{ padding: 20, textAlign: "center", color: T.t4, fontSize: 12 }}>{t("common.loading")}</div>}
          {rows && !list.length && <div style={{ padding: 20, textAlign: "center", color: T.t4, fontSize: 12.5 }}>{tab === "open" ? t("theka.empty", { limit: rs(limit) }) : t("theka.empty_band")}</div>}
          {list.length > 0 && (<div className="gbf-box">
            <table className="gbf gbf-c1" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>
                <th style={th}>{t("theka.col_aadmi")}</th><th style={th}>{t("theka.kaam")}</th><th style={th}>{t("theka.col_theka")}</th>
                <th style={{ ...th, textAlign: "right" }}>{t("theka.kaam_hua")}</th><th style={{ ...th, textAlign: "right" }}>{t("theka.diya")}</th>
                <th style={{ ...th, textAlign: "right" }}>{t("theka.baaki")}</th><th style={th} />
              </tr></thead>
              <tbody>
                {list.map((r) => {
                  const naap = r.mode === "naap", open = r.status === "open";
                  const untouched = !(r.done_amount > 0) && !(r.pending_amount > 0);
                  return (
                    <tr key={r.id}>
                      <td style={td}><b>{r.name}</b>{r.phone ? <div style={{ fontSize: 11, color: T.t4 }}>{r.phone}</div> : null}
                        {r.advance > 0 && <div style={{ fontSize: 11, color: T.t3 }}>{t("theka.advance", { amt: rs(r.advance) })}</div>}</td>
                      <td style={td}>{r.work}<div style={{ fontSize: 11, color: T.t4 }}>{[r.date, r.by_name, r.crew_total > 0 ? t("theka.line_log", { n: r.crew_total }) : ""].filter(Boolean).join(" · ")}</div></td>
                      <td style={td}>{naap ? t("theka.line_naap", { rate: rs(r.rate), unit: r.unit }) + (r.qty > 0 ? " · " + t("theka.line_andaazan", { qty: q3(r.qty), unit: r.unit }) : "") : t("theka.line_lump", { amt: rs(r.value) })}</td>
                      <td style={{ ...td, textAlign: "right" }}>{rs(r.done_amount)}{naap && r.done_qty > 0 ? <div style={{ fontSize: 11, color: T.t4 }}>{q3(r.done_qty)} {r.unit}</div> : null}
                        {r.pending_amount > 0 && <div style={{ fontSize: 11, color: T.amb }}>{t("theka.approval_me", { amt: rs(r.pending_amount) })}</div>}</td>
                      <td style={{ ...td, textAlign: "right" }}>{rs(r.paid)}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, color: r.due > 0 ? T.red : T.t1 }}>{rs(r.due)}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>
                        {kaamFor === r.id ? (
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                            {naap ? (<>
                              <input type="number" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={r.unit} aria-label={t("theka.kitna_hua", { unit: r.unit })} style={{ ...inp, width: 90 }} />
                              <label style={{ fontSize: 11.5, color: T.t3 }}><input type="checkbox" checked={close} onChange={(e) => setClose(e.target.checked)} /> {t("theka.btn_band")}</label>
                            </>) : <span style={{ fontSize: 11.5, color: T.t3 }}>{t("theka.bill_banega", { amt: rs(r.value) })}</span>}
                            <button disabled={busy} style={btn(T.ind, true)} onClick={() => kaam(r)}>{naap ? t("common.save") : t("theka.btn_pura_haan")}</button>
                            <button style={btn(T.t3)} onClick={() => { setKaamFor(null); setErr(""); }}>{t("common.cancel")}</button>
                          </div>
                        ) : can.create ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            {open && <button style={btn(T.ind, true)} onClick={() => { setKaamFor(r.id); setQty(""); setClose(false); setErr(""); setMsg(""); }}>{naap ? t("theka.btn_kaam") : t("theka.btn_pura")}</button>}
                            {open && naap && !untouched && <button disabled={busy} style={btn(T.t3)} onClick={() => run(() => api.post("/chhota-theka/" + r.id + "/status", { status: "closed" }), t("theka.msg_band"))}>{t("theka.btn_band")}</button>}
                            {!open && (naap || untouched) && <button disabled={busy} style={btn(T.t3)} onClick={() => run(() => api.post("/chhota-theka/" + r.id + "/status", { status: "open" }), t("theka.msg_khula"))}>{t("theka.btn_kholo")}</button>}
                            {untouched && <button disabled={busy} style={btn(T.red)} onClick={() => { if (window.confirm(t("theka.hatao_q"))) run(() => api.post("/chhota-theka/" + r.id + "/hatao", {}), t("theka.msg_hata")); }}>{t("theka.btn_hatao")}</button>}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>)}
          <div style={{ fontSize: 11.5, color: T.t4, marginTop: 12, lineHeight: 1.5 }}>{t("theka.pay_hint")}</div>
        </div>
      </div>
    </div>
  );
}

// Subcon tab ke baayein panel ki line — "Chhote theke · n khule ›"
export function ChhoteThekeRow({ projectId, project }) {
  const [n, setN] = useState(null);       // null = pata nahi; -1 = server par nahi / adhikar nahi
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    if (!projectId) return undefined;
    api.get("/chhota-theka?project_id=" + projectId + "&status=open")
      .then((r) => { if (live) setN(r && r.success ? (r.data || []).length : -1); })
      .catch(() => { if (live) setN(-1); });
    return () => { live = false; };
  }, [projectId]);
  if (n === null || n < 0) return null;
  return (<>
    <button onClick={() => setOpen(true)}
      style={{ width: "100%", textAlign: "left", padding: "9px 12px", border: "none", borderBottom: "1px solid " + T.b1, background: T.indL, cursor: "pointer",
        fontFamily: "inherit", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ fontSize: 11.5, fontWeight: 700, color: T.ind }}>{t("theka.title")}</span>
      <span style={{ fontSize: 11, color: T.ind }}>{t("theka.khule_n", { n })} ›</span>
    </button>
    {open && <ChhoteThekeModal projectId={projectId} project={project} onClose={() => setOpen(false)} onCount={setN} />}
  </>);
}

export default ChhoteThekeRow;

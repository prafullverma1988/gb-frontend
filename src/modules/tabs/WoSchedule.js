// Subcon Work Order banate waqt line ka payment schedule (29 Nov 2026, Prafull: "subcon me
// create from ya kis bhi se item ya section select karane se qnt aur item select hona chahiye,
// payment schedule us qnt ke anusar lage jaisa estimate me hota hai — schedule option like
// estimate har section ya category me alag laga ya fr ek sath").
//
// Line ka sched = { from: "estimate" | "library" | "manual", parts: [{ name, pct, group, estimate_item_id? }] }.
// Server (POST /subcon/work-orders, parts) line ko hisson me todta hai — estimate ke "Hisse lagao"
// jaisa: qty har hisse par poori, rate × %. Estimate se aayi stage wali line ka estSched = estimate
// ka hi schedule (hisse estimate ke stage se jude rehte hain — Stage Board par kharcha usi stage par).
import React, { useEffect, useMemo, useState } from "react";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import { loadLibs, matchLibItem, LibPicker } from "./StageLibrary";

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(num(n) * 100) / 100;
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim();
const inr = (n) => "₹" + r2(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

// "Plinth 30% · Slab 30% · Plaster 10%"
export const schedText = (parts) => (parts || []).map((p) => `${p.name} ${r2(p.pct)}%`).join(" · ");
export const schedOk = (parts) => Array.isArray(parts) && parts.length >= 2 && parts.every((p) => String(p.name || "").trim() && num(p.pct) > 0)
  && Math.abs(parts.reduce((s, p) => s + num(p.pct), 0) - 100) <= 0.01;

// Library / haath ka schedule estimate se aayi line par: jis stage ka naam estimate wala hi hai
// wo usi estimate stage se juda rahe (warna kisi se nahi).
export function linkEst(parts, estSched) {
  const by = new Map(((estSched && estSched.parts) || []).map((p) => [norm(p.name), p.estimate_item_id]));
  return parts.map((p) => ({ name: String(p.name).trim(), pct: r2(p.pct), group: String(p.group || "").trim() || null,
    ...(by.get(norm(p.name)) ? { estimate_item_id: by.get(norm(p.name)) } : {}) }));
}

// Server ko jaane wale hisse (2 se kam = schedule nahi)
export const partsBody = (sched) => (sched && schedOk(sched.parts)
  ? sched.parts.map((p) => ({ name: String(p.name).trim(), pct: r2(p.pct), group: p.group || null, ...(p.estimate_item_id ? { estimate_item_id: p.estimate_item_id } : {}) }))
  : undefined);

const btn = (kind, off) => ({
  padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: off ? "default" : "pointer", fontFamily: "inherit", opacity: off ? 0.55 : 1, whiteSpace: "nowrap",
  ...(kind === "primary" ? { background: T.ind, color: "white", border: `1px solid ${T.ind}` }
    : kind === "on" ? { background: T.indL, color: T.ind, border: `1px solid ${T.ind}` }
    : { background: T.surface, color: T.t2, border: `1px solid ${T.b2}` }),
});
const inp = { padding: "5px 8px", borderRadius: 6, border: `1px solid ${T.b2}`, fontSize: 12, fontFamily: "inherit", background: T.surface, color: T.t1, boxSizing: "border-box", width: "100%" };

function Preview({ parts, rate, unit }) {
  if (!parts || !parts.length) return null;
  return (
    <div style={{ fontSize: 10.5, color: T.t3, marginTop: 3, lineHeight: 1.5 }}>
      {parts.map((p, i) => (
        <span key={i}>{i ? " · " : ""}{p.name} {r2(p.pct)}%{num(rate) > 0 ? <b style={{ color: T.t2 }}> {inr(num(rate) * num(p.pct) / 100)}{unit ? "/" + unit : ""}</b> : null}</span>
      ))}
    </div>
  );
}

// lines = [{ key, label, section, unit, rate, sched, estSched }] (scope ki line); onApply(Map key → sched | null)
export function WoSchedModal({ lines, scopeLabel, onApply, onClose }) {
  const hasEst = lines.some((l) => l.estSched);
  const [tab, setTab] = useState("lib");
  const [libs, setLibs] = useState(null);
  const [libId, setLibId] = useState("");
  const [pick, setPick] = useState({});           // line key → library item key ("" = is line par nahi)
  const [parts, setParts] = useState(() => {
    const first = lines.find((l) => l.sched) || null;
    return first ? first.sched.parts.map((p) => ({ name: p.name, pct: String(p.pct), group: p.group || "" }))
      : [{ name: "", pct: "", group: "" }, { name: "", pct: "", group: "" }];
  });
  useEffect(() => { loadLibs(true).then((l) => { setLibs(l); if (l.length) setLibId(String(l[0].id)); }); }, []);
  const lib = (libs || []).find((l) => String(l.id) === String(libId)) || null;
  // Library badli → har line ka set naam se (section = category, jaise GF / FF / Septic)
  useEffect(() => {
    if (!lib) return;
    const nx = {};
    for (const l of lines) { const m = matchLibItem(lib.items, { category: l.section, name: l.label }); nx[l.key] = m ? m.key : ""; }
    setPick(nx);
  }, [lib, lines]);
  const libSet = (l) => (lib && pick[l.key] ? lib.items.find((it) => it.key === pick[l.key]) : null);

  const sum = r2(parts.reduce((s, p) => s + num(p.pct), 0));
  const oneOk = schedOk(parts);
  const setPart = (i, patch) => setParts((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const target = tab === "lib" ? lines.filter((l) => libSet(l))
    : tab === "est" ? lines.filter((l) => l.estSched)
    : tab === "none" ? lines.filter((l) => l.sched)
    : lines;
  const can = target.length > 0 && (tab !== "one" || oneOk);
  const apply = () => {
    const out = new Map();
    for (const l of target) {
      if (tab === "none") out.set(l.key, null);
      else if (tab === "est") out.set(l.key, l.estSched);
      else {
        const src = tab === "lib" ? libSet(l).parts : parts;
        // Library ka ek hi stage (Septic tank 100%) = poori line ek saath, schedule nahi
        out.set(l.key, src.length >= 2 ? { from: tab === "lib" ? "library" : "manual", parts: linkEst(src, l.estSched) } : null);
      }
    }
    onApply(out);
  };

  const TABS = [["lib", t("subcon.ws_tab_lib")], ["one", t("subcon.ws_tab_one")], ...(hasEst ? [["est", t("subcon.ws_tab_est")]] : []), ["none", t("subcon.ws_tab_none")]];
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 660, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("subcon.ws_title", { scope: scopeLabel })} data-testid="wo-sched-modal"
        style={{ background: T.surface, borderRadius: 10, width: "min(760px,94vw)", maxHeight: "86vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 50px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: "12px 16px", borderBottom: `1px solid ${T.b1}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: T.t1 }}>{t("subcon.ws_title", { scope: scopeLabel })}</div>
            <button onClick={onClose} aria-label={t("common.close")} style={{ background: "none", border: "none", fontSize: 20, color: T.t3, cursor: "pointer", lineHeight: 1 }}>×</button>
          </div>
          <div style={{ fontSize: 11.5, color: T.t3, marginTop: 4, lineHeight: 1.45 }}>{t("subcon.ws_hint")}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {TABS.map(([k, l]) => <button key={k} type="button" data-ws-tab={k} onClick={() => setTab(k)} style={btn(tab === k ? "on" : "plain")}>{l}</button>)}
          </div>
        </div>
        <div style={{ padding: "12px 16px", overflowY: "auto", flex: 1, display: "grid", gap: 8, alignContent: "start" }}>
          {tab === "lib" && (libs == null ? <div style={{ fontSize: 12, color: T.t3 }}>{t("common.loading")}</div> : !lib ? (
            <div data-testid="ws-no-lib" style={{ fontSize: 12.5, color: T.t3, lineHeight: 1.5 }}>{t("subcon.ws_no_lib")}</div>
          ) : (<>
            {libs.length > 1 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {libs.map((l) => <button key={l.id} type="button" onClick={() => setLibId(String(l.id))} style={btn(String(l.id) === String(libId) ? "primary" : "plain")}>{l.name}</button>)}
              </div>
            )}
            {lines.map((l) => {
              const s = libSet(l);
              return (
                <div key={l.key} data-ws-line={l.key} style={{ border: `1px solid ${T.b1}`, borderRadius: 8, padding: "7px 10px" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <b style={{ fontSize: 12.5, color: T.t1, flex: "1 1 220px", minWidth: 0 }}>{l.section ? l.section + " · " : ""}{l.label}</b>
                    <select value={pick[l.key] || ""} data-ws-pick={l.key} aria-label={l.label} onChange={(e) => setPick((p) => ({ ...p, [l.key]: e.target.value }))} style={{ ...inp, width: 200 }}>
                      <option value="">{t("subcon.ws_skip")}</option>
                      {lib.items.map((it) => <option key={it.key} value={it.key}>{it.label}</option>)}
                    </select>
                  </div>
                  {s && s.parts.length === 1 ? <div style={{ fontSize: 10.5, color: T.t3, marginTop: 3 }}>{t("subcon.ws_one_stage", { stage: s.parts[0].name })}</div>
                    : s ? <Preview parts={s.parts} rate={l.rate} unit={l.unit} /> : null}
                </div>
              );
            })}
            {lines.some((l) => !pick[l.key]) && <div style={{ fontSize: 10.5, color: T.t4 }}>{t("subcon.ws_unmatched")}</div>}
          </>))}

          {tab === "one" && (<>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11.5, color: T.t3 }}>{t("subcon.ws_lines_n", { n: lines.length })}</span>
              <LibPicker onPick={(ps) => setParts(ps.map((p) => ({ name: p.name, pct: String(p.pct), group: p.group || "" })))} />
            </div>
            {parts.map((p, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 80px 150px 28px", gap: 6 }}>
                <input value={p.name} data-ws-name={i} placeholder={t("subcon.ws_stage_ph")} aria-label={t("subcon.ws_stage_ph")} onChange={(e) => setPart(i, { name: e.target.value })} style={inp} />
                <input type="number" value={p.pct} data-ws-pct={i} placeholder="%" aria-label="%" onChange={(e) => setPart(i, { pct: e.target.value })} style={inp} />
                <input value={p.group} placeholder={t("subcon.ws_group_ph")} aria-label={t("subcon.ws_group_ph")} onChange={(e) => setPart(i, { group: e.target.value })} style={inp} />
                <button type="button" onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))} disabled={parts.length <= 1} aria-label={t("subcon.ws_stage_remove")}
                  style={{ background: "none", border: "none", color: T.red, cursor: parts.length <= 1 ? "default" : "pointer", fontSize: 15 }}>×</button>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <button type="button" data-testid="ws-add-stage" onClick={() => setParts((ps) => [...ps, { name: "", pct: "", group: "" }])} style={btn("plain")}>{t("subcon.ws_add_stage")}</button>
              <span data-testid="ws-sum" style={{ fontSize: 12, fontWeight: 600, color: Math.abs(sum - 100) <= 0.01 ? T.grn : T.amb }}>{t("subcon.ws_sum", { pct: sum })}</span>
            </div>
            {!oneOk && <div style={{ fontSize: 11, color: T.amb }}>{t("subcon.ws_bad")}</div>}
          </>)}

          {tab === "est" && lines.filter((l) => l.estSched).map((l) => (
            <div key={l.key} style={{ border: `1px solid ${T.b1}`, borderRadius: 8, padding: "7px 10px" }}>
              <b style={{ fontSize: 12.5, color: T.t1 }}>{l.section ? l.section + " · " : ""}{l.label}</b>
              <Preview parts={l.estSched.parts} rate={l.rate} unit={l.unit} />
            </div>
          ))}

          {tab === "none" && <div style={{ fontSize: 12.5, color: T.t2 }}>{t("subcon.ws_none_hint", { n: lines.filter((l) => l.sched).length })}</div>}
        </div>
        <div style={{ padding: "10px 16px", borderTop: `1px solid ${T.b1}`, display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" onClick={onClose} style={btn("plain")}>{t("common.cancel")}</button>
          <button type="button" data-testid="ws-apply" disabled={!can} onClick={apply} style={btn("primary", !can)}>{t("subcon.ws_apply", { n: target.length })}</button>
        </div>
      </div>
    </div>
  );
}

// Line ke neeche: "📅 Plinth 30% · Slab 30% …" + badlo / hatao (ya schedule lagao)
export function WoSchedChip({ sched, rate, unit, onEdit, onRemove, testId }) {
  const ps = useMemo(() => (sched && sched.parts) || [], [sched]);
  if (!ps.length) {
    return <button type="button" data-testid={testId} onClick={onEdit} style={{ background: "none", border: "none", padding: 0, color: T.blu, cursor: "pointer", fontSize: 10.5, fontWeight: 600 }}>{t("subcon.ws_line_add")}</button>;
  }
  return (
    <span data-testid={testId} style={{ display: "inline-flex", flexWrap: "wrap", gap: 6, alignItems: "center", color: T.t2 }}>
      <span title={ps.map((p) => `${p.name} ${r2(p.pct)}%${num(rate) > 0 ? " = " + inr(num(rate) * num(p.pct) / 100) + (unit ? "/" + unit : "") : ""}`).join("\n")}>
        📅 {schedText(ps)}{sched.from === "estimate" ? <span style={{ color: T.t4 }}> · {t("subcon.ws_from_est")}</span> : null}
      </span>
      <button type="button" onClick={onEdit} title={t("subcon.ws_line_edit")} aria-label={t("subcon.ws_line_edit")} style={{ background: "none", border: "none", padding: 0, color: T.blu, cursor: "pointer", fontSize: 11 }}>✎</button>
      <button type="button" onClick={onRemove} title={t("subcon.ws_line_remove")} aria-label={t("subcon.ws_line_remove")} style={{ background: "none", border: "none", padding: 0, color: T.red, cursor: "pointer", fontSize: 12 }}>×</button>
    </span>
  );
}

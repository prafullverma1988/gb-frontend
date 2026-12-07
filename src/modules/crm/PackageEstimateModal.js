// ════════════════════════════════════════════════════════════════
// Project → Estimate → "📦 Pick from Package" (16 Nov 2026, Prafull)
//
// Do source, EK hi bharne ka form:
//   • "📦 Package se" — Checked package → scope → har line ka area → payment schedule
//   • "🧾 CRM Quote se" — SAB quote (khoj ke saath; use ho chuka / kisi aur client ka
//     bhi) → uski lines + schedule form me copy, area / rate / hisse badal sakte ho.
//     Sent / Accepted aur jiska estimate abhi nahi bana → "Is quote se jodo" (Accepted +
//     juda); baaki sirf copy (ek quote kai site par).
// Payment schedule: "copy karo" tick (package ki yaad / quote se), "↺ Copy wala wapas",
// "Sab hisse hatao" (khud naya banao). Phir client + % → "Check karo" (server ka pakka
// hisaab, kuch likha nahi jaata) → "EST-n banao": lines + hisse EK SAATH.
// Section me nayi line (7 Dec 2026, Prafull: "3rd floor pe tower aur add karna hai same section me new line
// add ka option"): har section ke neeche "+ Is section me line" — naam + rate (package wale section me rate
// khaali = package rate). Line usi section me (estimate me bhi), area / rate / unit / hisse aam line jaise.
// Server: section_items. Neeche wala "Naye item" (apna alag fold) bhi waisa hi.
// Server: routes/sales-quotes.js (/project-packages, /project-estimate, GET / list + used).
// ════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useState } from "react";
import api from "../../config/api";
import { t } from "../../i18n";
import { can } from "../../utils/perms";
import SearchSelect from "../../components/SearchSelect";
import { PROJ_CLIENT, customerOptions, pickCustomer } from "../EstimateBuilderModal";
import { T, btn, inp, chip, card, Sheet, Spinner, ErrBox, Loading, Field } from "./pkgUi";
import { inr } from "./pkgUtil";
import { QBASE, QStatusChip, normLines, normSchedule, previewCompute, rupee, scopeLabel } from "./quoteUtil";
import { QuoteLinesTable } from "./QuoteLines";
import QuoteSchedule from "./QuoteSchedule";
import { useDefaultGst } from "../../utils/defaultGst";
import EstimateNewItems, { cleanItem, hasBadItem, validItems } from "./EstimateNewItems";

// Lead ka naam project ke naam se milta hai? ("Naveen & Prakash" ↔ lead "naveen")
const STOP = new Set(["sir", "shri", "ji", "new", "project", "the", "and", "ghar"]);
const words = (s) => String(s || "").toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter((w) => w.length >= 3 && !STOP.has(w));
export const nameHit = (a, b) => { const B = new Set(words(b)); return words(a).some((w) => B.has(w)); };

const pctNum = (v) => (v == null || String(v).trim() === "" ? 0 : Number(String(v).replace(/[%\s]/g, "")));
const pctBad = (v) => { const n = pctNum(v); return !Number.isFinite(n) || n < 0 || n > 100; };
const clone = (x) => JSON.parse(JSON.stringify(x == null ? {} : x));
const NEW_GROUP = "__new";

function Tabs({ value, onChange, items }) {
  return (
    <div role="tablist" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
      {items.map((it) => (
        <button key={it.key} type="button" role="tab" aria-selected={value === it.key} data-src={it.key} onClick={() => onChange(it.key)}
          style={{ ...btn(value === it.key ? "primary" : "plain"), flex: "1 1 160px" }}>{it.label}</button>
      ))}
    </div>
  );
}

export default function PackageEstimateModal({ project, projectId, customers, onClose, onSaved }) {
  const crmOk = can("CRM", "view");
  const [src, setSrc] = useState("package");
  // ── Client + % ──
  const [cust, setCust] = useState(() => {
    const cn = project && project.client_name ? String(project.client_name).trim() : "";
    if (!cn) return { id: "", name: "" };
    const hit = pickCustomer(customers, cn);
    return { id: hit.id === PROJ_CLIENT ? "" : hit.id, name: hit.name };
  });
  const [pct, setPct] = useState({ retention_pct: "", tds_pct: "", tax_pct: "" });
  // Company ka default GST % (4 Dec 2026) — khaali khaane me hi.
  const gstDef = useDefaultGst();
  useEffect(() => { if (gstDef != null) setPct((p) => (p.tax_pct === "" ? { ...p, tax_pct: String(gstDef) } : p)); }, [gstDef]);
  const [desc, setDesc] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");

  // ── Package source ──
  const [pkgs, setPkgs] = useState(null);
  const [pkgId, setPkgId] = useState("");
  const [P, setP] = useState(null);           // { package, content, schedules }
  const [loadingSrc, setLoadingSrc] = useState(false);
  // ── Quote source ──
  const [quotes, setQuotes] = useState(null);
  const [qSearch, setQSearch] = useState("");
  const [qid, setQid] = useState("");
  const [Q, setQ] = useState(null);
  const [link, setLink] = useState(false);

  // ── Bharne ka form (dono source ka ek) ──
  const [scope, setScope] = useState("");
  const [lines, setLines] = useState({});
  const [schedule, setSchedule] = useState({});
  const [copySched, setCopySched] = useState(true);
  const [schedTouched, setSchedTouched] = useState(false);
  const [check, setCheck] = useState(null);   // dry_run ka jawab
  const [newItems, setNewItems] = useState([]);   // sirf is estimate ke naye item
  const [secRows, setSecRows] = useState([]);     // usi section me nayi line [{ key: "x1", group, description, unit, rate }]
  const [secAdd, setSecAdd] = useState(null);     // { group, description, rate } — khula form

  const active = src === "package" ? P : Q;
  const added = useMemo(() => validItems(newItems).map(cleanItem), [newItems]);
  // Section ki nayi line sirf jinka section is package / quote me hai
  const secOk = useMemo(() => {
    const gs = new Set(((active && active.content && active.content.rate_schedule && active.content.rate_schedule.groups) || []).map((g) => g.key));
    return secRows.filter((x) => gs.has(x.group));
  }, [active, secRows]);
  // Naye item preview aur payment schedule me aam line jaise; server par new_items se judte hain
  const content = useMemo(() => {
    if (!active) return null;
    if (!added.length && !secOk.length) return active.content;
    const rs = active.content.rate_schedule;
    const groups = rs.groups.map((g) => {
      const add = secOk.filter((x) => x.group === g.key).map((x) => (x.rate === "" ? { key: x.key, description: x.description, unit: x.unit, kind: "package" }
        : { key: x.key, description: x.description, unit: x.unit, rate: Number(x.rate), kind: "rate" }));
      return add.length ? { ...g, rows: [...(g.rows || []), ...add] } : g;
    });
    if (added.length) groups.push({ key: NEW_GROUP, title: t("pkg_est.new_title"),
      rows: added.map((it) => ({ key: it.key, description: it.description, unit: it.unit, rate: it.rate, kind: "rate" })) });
    return { ...active.content, rate_schedule: { ...rs, groups } };
  }, [active, added, secOk]);
  const allLines = useMemo(() => {
    const o = { ...lines };
    for (const it of added) o[NEW_GROUP + "." + it.key] = { qty: it.qty, rate: null, description: null };
    return o;
  }, [lines, added]);
  // Source / scope badalne par naye item ke hisse bane rahen
  const keepNew = (s) => { const o = { ...s }; for (const k of Object.keys(schedule)) if (k.startsWith(NEW_GROUP + ".")) o[k] = schedule[k]; return o; };
  const qRow = useMemo(() => (quotes || []).find((x) => String(x.id) === String(qid)) || null, [quotes, qid]);
  const canLink = !!(Q && qRow && !qRow.used && ["sent", "accepted"].includes(Q.status));
  // Source ka schedule (copy): package → us scope ki yaad; quote → quote ka apna
  const srcSched = (sc) => (src === "package" ? (P && P.schedules[sc]) || {} : (Q && Q.schedule) || {});

  useEffect(() => {
    let alive = true;
    api.get(`${QBASE}/project-packages`).then((r) => {
      if (!alive) return;
      if (r && r.success) setPkgs(r.data || []);
      else { setPkgs([]); setErr((r && r.message) || t("pkg_est.load_failed")); }
    });
    return () => { alive = false; };
  }, []);
  // Quote list pehli baar tab khulne par (sab quote — use ho chuke bhi)
  useEffect(() => {
    if (src !== "quote" || quotes || !crmOk) return undefined;
    let alive = true;
    api.get(QBASE).then((r) => { if (alive) setQuotes(r && r.success ? r.data || [] : []); });
    return () => { alive = false; };
  }, [src, quotes, crmOk]);

  const loadPkg = async (id, keep) => {
    setLoadingSrc(true); setErr("");
    const r = await api.get(`${QBASE}/project-packages/${id}`);
    setLoadingSrc(false);
    if (!(r && r.success && r.data)) { setP(null); setErr((r && r.message) || t("pkg_est.load_failed")); return; }
    const d = r.data;
    const scopes = d.content.scopes || [];
    const sc = keep && scopes.some((s) => s.key === scope) ? scope : ((scopes.find((s) => s.key === "full") || scopes[0] || { key: "full" }).key);
    setP(d); setScope(sc);
    if (!keep || !schedTouched) setSchedule(keepNew(copySched ? clone(d.schedules[sc] || {}) : {}));
  };
  // Area package badalne par bhi bana rehta hai (do package ki tulna aasaan)
  const pickPkg = (id) => { setPkgId(id); setSchedTouched(false); if (id) loadPkg(id, false); else setP(null); };
  const pickQuote = async (id) => {
    setQid(id); setQ(null); setErr("");
    if (!id) return;
    setLoadingSrc(true);
    const r = await api.get(`${QBASE}/${id}`);
    setLoadingSrc(false);
    if (!(r && r.success && r.data)) { setErr((r && r.message) || t("pkg_est.load_failed")); return; }
    const d = r.data;
    const row = (quotes || []).find((x) => String(x.id) === String(id));
    setQ(d);
    setScope(d.scope);
    setLines(clone(d.lines));
    setSchedule(keepNew(copySched ? clone(d.schedule) : {}));
    setSchedTouched(false);
    setLink(!!(row && !row.used && ["sent", "accepted"].includes(d.status)));
  };
  const pickScope = (k) => { setScope(k); if (src === "package" && copySched && !schedTouched) setSchedule(keepNew(clone(srcSched(k)))); };
  const switchSrc = (k) => {
    setSrc(k); setErr("");
    // Us tab ka chuna hua source form me wapas
    if (k === "package" && P) { setSchedTouched(false); setSchedule(keepNew(copySched ? clone(P.schedules[scope] || {}) : {})); }
    if (k === "quote" && Q) { setScope(Q.scope); setLines(clone(Q.lines)); setSchedTouched(false); setSchedule(keepNew(copySched ? clone(Q.schedule) : {})); }
  };
  const toggleCopy = (on) => {
    setCopySched(on);
    setSchedule(keepNew(on ? clone(srcSched(scope)) : {}));
    setSchedTouched(!on);
  };
  const resetSched = () => { setCopySched(true); setSchedule(keepNew(clone(srcSched(scope)))); setSchedTouched(false); };
  const clearSched = () => { setSchedule({}); setSchedTouched(true); };

  const qList = useMemo(() => {
    const pn = (project && (project.name || "")) + " " + ((project && project.client_name) || "");
    const s = qSearch.trim().toLowerCase();
    return (quotes || [])
      .filter((q) => !s || [q.quote_no, q.lead_name, q.package_name].some((v) => String(v || "").toLowerCase().includes(s)))
      .map((q) => ({ ...q, hit: nameHit(q.lead_name, pn) }))
      .sort((a, b) => (b.hit ? 1 : 0) - (a.hit ? 1 : 0) || b.id - a.id);
  }, [quotes, project, qSearch]);

  // Kuch bhi badla → purana "Check" bekaar
  useEffect(() => { setCheck(null); }, [lines, schedule, scope, pkgId, qid, link, cust, pct, desc, src, newItems, secRows]);

  const C = useMemo(() => (content ? previewCompute(content, scope, allLines, schedule) : null), [content, scope, allLines, schedule]);
  const baseRows = useMemo(() => (C ? C.rows.filter((r) => r.group_key !== NEW_GROUP) : []), [C]);
  const baseTotal = useMemo(() => baseRows.reduce((a, r) => a + (Number(r.amount) || 0), 0), [baseRows]);
  const nl = useMemo(() => normLines(lines), [lines]);
  // Hata hua / adhoora naya item ka bacha schedule Check ko na roke
  const ns = useMemo(() => normSchedule(Object.fromEntries(Object.entries(schedule).filter(([k]) => !k.startsWith(NEW_GROUP + ".") || added.some((it) => NEW_GROUP + "." + it.key === k)))), [schedule, added]);
  const badKeys = useMemo(() => new Set([...nl.bad, ...ns.bad]), [nl, ns]);
  const baseDesc = useMemo(() => {
    const o = {};
    for (const g of (content && content.rate_schedule.groups) || []) for (const r of g.rows || []) o[g.key + "." + r.key] = r.description;
    return o;
  }, [content]);
  const badPct = ["retention_pct", "tds_pct", "tax_pct"].filter((k) => pctBad(pct[k]));
  const body = () => ({
    project_id: projectId, customer_id: cust.id || "", customer_name: cust.name || "", description: desc,
    retention_pct: pctNum(pct.retention_pct), tds_pct: pctNum(pct.tds_pct), tax_pct: pctNum(pct.tax_pct),
    scope, lines: nl.lines, schedule: ns.schedule, new_items: added,
    section_items: secOk.map((x) => ({ key: x.key, group: x.group, description: x.description, unit: x.unit, rate: x.rate === "" ? null : Number(x.rate) })),
    ...(src === "package" ? { package_id: P.package.id, version_id: P.package.version_id }
                          : { quote_id: Q.id, quote_seq: Q.edit_seq, link_quote: canLink && link }),
  });

  const fail = (r) => {
    setErr((r && r.message) || t("pkg_est.save_failed"));
    if (r && r.code === "PACKAGE_CHANGED" && pkgId) loadPkg(pkgId, true);
  };
  const doCheck = async () => {
    if (badKeys.size || hasBadItem(newItems)) { setErr(t("pkg_est.fix_red")); return; }
    if (badPct.length) { setErr(t("pkg_est.pct_bad")); return; }
    setBusy("check"); setErr("");
    const r = await api.post(`${QBASE}/project-estimate`, { ...body(), dry_run: true }, { timeoutMs: 30000 });
    setBusy("");
    if (r && r.success) setCheck(r.data); else fail(r);
  };
  const doCreate = async () => {
    setBusy("save"); setErr("");
    const r = await api.post(`${QBASE}/project-estimate`, body(), { timeoutMs: 30000 });
    setBusy("");
    if (r && r.success && r.data) {
      window.toast?.success?.(t("pkg_est.made", { no: r.data.estimate_no || "", total: inr(Math.round(r.data.total_value || 0)) }));
      onSaved && onSaved(r.data.estimate_id);
    } else fail(r);
  };

  const h2 = (txt) => <div style={{ fontSize: 14.5, fontWeight: 800, color: T.t1 }}>{txt}</div>;
  const sub = (txt) => <div style={{ fontSize: 12, color: T.t3, margin: "2px 0 10px", lineHeight: 1.45 }}>{txt}</div>;

  // ── 1. Source chuno ──
  const scopes = (content && content.scopes) || [];
  const scopeChips = content && scopes.length > 1 ? (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: T.t2, marginBottom: 6 }}>{t("pkg_est.scope")}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {scopes.map((s) => (
          <button key={s.key} type="button" data-scope={s.key} onClick={() => pickScope(s.key)} aria-pressed={scope === s.key}
            style={{ ...btn(scope === s.key ? "primary" : "plain") }}>{scopeLabel(s.key, scopes)}{s.rate != null ? " · ₹" + inr(s.rate) : ""}</button>
        ))}
      </div>
    </div>
  ) : null;

  const packagePick = (
    <div style={{ ...card, marginBottom: 12 }}>
      <div style={{ marginBottom: 8 }}>{h2(t("pkg_est.step_pkg"))}</div>
      {pkgs == null ? <Loading text={t("pkg_est.loading")} /> : !pkgs.length ? (
        <div style={{ fontSize: 13, color: T.t3, lineHeight: 1.5 }} data-testid="pe-no-pkg">{t("pkg_est.no_packages")}</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 8 }} data-testid="pe-pkgs">
          {pkgs.map((p) => {
            const on = String(pkgId) === String(p.id);
            return (
              <button key={p.id} type="button" data-pkg={p.id} onClick={() => pickPkg(p.id)} aria-pressed={on}
                style={{ textAlign: "left", padding: "10px 12px", borderRadius: 10, cursor: "pointer", border: "2px solid " + (on ? T.blu : T.b1), background: on ? T.bluL : T.surface }}>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: T.t1, overflowWrap: "anywhere" }}>{p.name}</div>
                <div style={{ fontSize: 11.5, color: T.t3, marginTop: 3 }}>
                  {p.rate_full != null ? t("sales_quote_ui.scope_full") + " ₹" + inr(p.rate_full) : ""}
                  {p.rate_structure != null ? " · " + t("sales_quote_ui.scope_structure") + " ₹" + inr(p.rate_structure) : ""}
                </div>
                <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>v{p.version_no}</div>
              </button>
            );
          })}
        </div>
      )}
      {src === "package" ? scopeChips : null}
    </div>
  );

  const quotePick = !crmOk ? <ErrBox tone="amber">{t("pkg_est.no_crm_perm")}</ErrBox> : (
    <div style={{ ...card, marginBottom: 12 }}>
      {h2(t("pkg_est.quote_title"))}
      {sub(t("pkg_est.quote_hint"))}
      <input value={qSearch} onChange={(e) => setQSearch(e.target.value)} placeholder={t("pkg_est.quote_search_ph")} data-testid="pe-qsearch"
        aria-label={t("pkg_est.quote_search_ph")} style={{ ...inp, marginBottom: 8 }} />
      {quotes == null ? <Loading text={t("pkg_est.loading")} /> : !quotes.length ? (
        <div style={{ fontSize: 13, color: T.t3 }} data-testid="pe-no-quote">{t("pkg_est.no_quotes")}</div>
      ) : !qList.length ? (
        <div style={{ fontSize: 13, color: T.t3 }}>{t("pkg_est.no_search_match")}</div>
      ) : (
        <div style={{ border: "1px solid " + T.b1, borderRadius: 10, overflow: "auto", maxHeight: 300 }} data-testid="pe-quotes">
          {qList.map((q, i) => {
            const on = String(qid) === String(q.id);
            return (
              <button key={q.id} type="button" data-quote={q.id} onClick={() => pickQuote(q.id)} aria-pressed={on}
                style={{ display: "flex", width: "100%", gap: 8, alignItems: "center", flexWrap: "wrap", textAlign: "left", padding: "10px 12px", border: "none",
                  borderTop: i ? "1px solid " + T.b1 : "none", background: on ? T.bluL : T.surface, cursor: "pointer" }}>
                <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <b style={{ fontSize: 13.5, color: T.t1 }}>{q.quote_no}</b>
                    <QStatusChip status={q.status} />
                    {q.used ? <span data-used={q.id} style={chip(T.sltL, T.slt)}>{t("pkg_est.used_chip")}</span> : null}
                    {q.hit ? <span style={chip(T.grnL, T.grn, T.grnM)}>{t("pkg_est.name_match")}</span> : null}
                  </div>
                  <div style={{ fontSize: 12, color: T.t3, marginTop: 2, overflowWrap: "anywhere" }}>
                    {(q.lead_name || "—") + " · " + (q.package_name || "") + " · " + scopeLabel(q.scope)}
                  </div>
                </div>
                <b style={{ fontSize: 13.5, color: T.t1, whiteSpace: "nowrap" }}>{rupee(Math.round(q.total))}</b>
              </button>
            );
          })}
        </div>
      )}
      {Q ? (
        <div style={{ marginTop: 10 }} data-testid="pe-quote-mode">
          {canLink ? (
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, color: T.t1, cursor: "pointer", padding: "8px 10px", background: T.bluL, border: "1px solid " + T.bluM, borderRadius: 10 }}>
              <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} data-testid="chk-link" style={{ width: 18, height: 18, flexShrink: 0, marginTop: 1 }} />
              <span><b>{t("pkg_est.link_label", { no: Q.quote_no })}</b><br /><span style={{ fontSize: 11.5, color: T.t3 }}>{t("pkg_est.link_hint")}</span></span>
            </label>
          ) : (
            <ErrBox tone="amber">{qRow && qRow.used ? t("pkg_est.copy_used") : t("pkg_est.copy_only")}</ErrBox>
          )}
        </div>
      ) : null}
      {src === "quote" ? scopeChips : null}
    </div>
  );

  // ── Section me nayi line ──
  const grpOf = (gk) => ((active && active.content.rate_schedule.groups) || []).find((g) => g.key === gk) || null;
  const pkgGroup = (gk) => { const g = grpOf(gk); return !!(g && (g.rows || []).some((r) => r.kind === "package")); };
  const scRate = (() => { const sc = (content && content.scopes) || []; const s = sc.find((x) => x.key === scope) || sc[0]; return s ? s.rate : null; })();
  const secRate = secAdd ? String(secAdd.rate || "").replace(/[₹,\s]/g, "") : "";
  const secBad = !!secAdd && (!String(secAdd.description || "").trim() || (secRate === "" ? !pkgGroup(secAdd.group) : !(Number(secRate) > 0)));
  const addSec = () => {
    if (!secAdd || secBad) return;
    const g = grpOf(secAdd.group);
    const n = secRows.reduce((m, x) => Math.max(m, Number(String(x.key).slice(1)) || 0), 0) + 1;
    const unit = (g && g.rows && g.rows[0] && g.rows[0].unit) || "";
    setSecRows((rs) => [...rs, { key: "x" + n, group: secAdd.group, description: String(secAdd.description).trim().slice(0, 300), unit, rate: secRate }]);
    setSecAdd(null);
  };
  const removeSec = (x) => {
    const k = x.group + "." + x.key;
    setSecRows((rs) => rs.filter((y) => !(y.group === x.group && y.key === x.key)));
    setLines((l) => { const o = { ...l }; delete o[k]; return o; });
    setSchedule((s) => { const o = { ...s }; delete o[k]; return o; });
  };
  const groupFooter = (gk) => {
    if (gk === NEW_GROUP) return null;
    if (!secAdd || secAdd.group !== gk) {
      return <button type="button" data-sec-add={gk} onClick={() => setSecAdd({ group: gk, description: "", rate: "" })} style={{ ...btn("soft"), minHeight: 30, padding: "3px 10px", fontSize: 12 }}>+ {t("pkg_est.sec_add")}</button>;
    }
    const pk = pkgGroup(gk);
    return (
      <div data-sec-form={gk} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        <input value={secAdd.description} autoFocus maxLength={300} onChange={(e) => setSecAdd((a) => ({ ...a, description: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter") addSec(); }} placeholder={t("pkg_est.sec_name_ph")} aria-label={t("pkg_est.sec_name_ph")} data-sec-name={gk}
          style={{ ...inp, minHeight: 34, fontSize: 13, flex: "1 1 220px", width: "auto", minWidth: 0 }} />
        <input value={secAdd.rate} inputMode="decimal" onChange={(e) => setSecAdd((a) => ({ ...a, rate: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter") addSec(); }} data-sec-rate={gk} aria-label={t("pkg_est.sec_rate")}
          placeholder={pk ? t("pkg_est.sec_rate_pkg", { rate: scRate != null ? inr(scRate) : "—" }) : t("pkg_est.sec_rate")}
          style={{ ...inp, minHeight: 34, fontSize: 13, flex: "0 1 190px", width: 190, textAlign: "right" }} />
        <button type="button" onClick={addSec} disabled={secBad} data-sec-ok={gk} style={{ ...btn("primary", secBad), minHeight: 32 }}>{t("pkg_est.sec_ok")}</button>
        <button type="button" onClick={() => setSecAdd(null)} style={{ ...btn(), minHeight: 32 }}>{t("pkg_est.sec_cancel")}</button>
        <div style={{ flexBasis: "100%", fontSize: 11, color: T.t3 }}>{pk ? t("pkg_est.sec_hint_pkg") : t("pkg_est.sec_hint")}</div>
      </div>
    );
  };
  const rowExtra = (r) => {
    const x = secOk.find((y) => y.group + "." + y.key === r.key);
    if (!x) return null;
    return (
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 3 }}>
        <span style={chip(T.grnL, T.grn, T.grnM)}>{t("pkg_est.sec_new_chip")}</span>
        <button type="button" onClick={() => removeSec(x)} data-sec-remove={r.key} aria-label={t("pkg_est.sec_remove")} title={t("pkg_est.sec_remove")}
          style={{ ...btn("danger"), minHeight: 24, padding: "1px 8px", fontSize: 11 }}>✕ {t("pkg_est.sec_remove")}</button>
      </div>
    );
  };

  // ── 2 + 3. Area aur payment schedule (dono source me editable) ──
  const fillBody = content && C ? (
    <>
      <div style={{ ...card, marginBottom: 12 }}>
        {h2(t("pkg_est.step_area"))}
        {sub(t("pkg_est.area_hint"))}
        <QuoteLinesTable rows={baseRows} lines={lines} editable onLines={setLines} badKeys={badKeys} total={baseTotal} preview baseDesc={baseDesc} unitEdit
          groupFooter={groupFooter} rowExtra={rowExtra} />
        <EstimateNewItems items={newItems} onChange={setNewItems} />
      </div>
      <div style={{ ...card, marginBottom: 8, background: T.surfaceB }} data-testid="pe-sched-tools">
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, color: T.t1, cursor: "pointer" }}>
          <input type="checkbox" checked={copySched} onChange={(e) => toggleCopy(e.target.checked)} data-testid="chk-copy-sched" style={{ width: 18, height: 18, flexShrink: 0, marginTop: 1 }} />
          <span><b>{src === "package" ? t("pkg_est.sched_copy_pkg") : t("pkg_est.sched_copy_quote")}</b><br />
            <span style={{ fontSize: 11.5, color: T.t3 }}>{t("pkg_est.sched_copy_hint")}</span></span>
        </label>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          <button type="button" onClick={resetSched} data-testid="btn-sched-reset" style={btn("soft")}>↺ {t("pkg_est.sched_reset")}</button>
          <button type="button" onClick={clearSched} data-testid="btn-sched-clear" style={btn()}>{t("pkg_est.sched_clear")}</button>
        </div>
      </div>
      <QuoteSchedule rows={C.rows} schedule={schedule} editable preview badKeys={badKeys} scope={scope}
        onSchedule={(s) => { setSchedule(s); setSchedTouched(true); }} />
    </>
  ) : null;

  // ── Client + % ──
  const clientBox = (
    <div style={{ ...card, marginBottom: 12 }} data-testid="pe-client">
      <div style={{ marginBottom: 8 }}>{h2(t("pkg_est.client_title"))}</div>
      <Field label={t("pkg_est.client")} hint={src === "quote" ? t("pkg_est.client_hint_quote") : t("pkg_est.client_hint")}>
        <SearchSelect
          value={cust.id || (cust.name ? PROJ_CLIENT : "")}
          options={customerOptions(customers, cust.name || (project && project.client_name))}
          onChange={(id) => {
            if (!id) { setCust({ id: "", name: "" }); return; }
            if (id === PROJ_CLIENT) { setCust((c) => ({ id: "", name: c.name || (project && project.client_name) || "" })); return; }
            const m = (customers || []).find((c) => String(c.id) === String(id));
            setCust({ id: m ? m.id : "", name: m ? m.name : "" });
          }}
          placeholder={t("pkg_est.client_ph")}
        />
      </Field>
      <Field label={t("pkg_est.desc")} hint={t("pkg_est.desc_hint")}>
        <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} style={inp} data-testid="pe-desc" />
      </Field>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 10 }}>
        {[["retention_pct", t("pkg_est.retention")], ["tds_pct", t("pkg_est.tds")], ["tax_pct", t("pkg_est.gst")]].map(([k, l]) => (
          <Field key={k} label={l} style={{ marginBottom: 0 }}>
            <input value={pct[k]} inputMode="decimal" placeholder="0" onChange={(e) => setPct((p) => ({ ...p, [k]: e.target.value }))} data-pct={k}
              style={{ ...inp, ...(badPct.includes(k) ? { borderColor: T.redM, background: T.redL } : {}) }} />
          </Field>
        ))}
      </div>
    </div>
  );

  const footer = (
    <>
      <div style={{ flex: "1 1 180px", alignSelf: "center", fontSize: 13, color: T.t2 }} data-testid="pe-total">
        {C ? <>{t("pkg_est.total")} <b style={{ color: T.t1, fontSize: 15 }}>≈ {rupee(C.total)}</b></> : null}
      </div>
      <button type="button" onClick={onClose} style={btn()}>{t("pkg_est.cancel")}</button>
      {check ? (
        <button type="button" onClick={doCreate} disabled={!!busy} data-testid="pe-create" style={btn("green", !!busy, true)}>
          {busy === "save" ? <Spinner size={13} color="white" /> : "✓"} {t("pkg_est.create", { no: check.estimate_no })}
        </button>
      ) : (
        <button type="button" onClick={doCheck} disabled={!!busy || !C || !(C.total > 0)} data-testid="pe-check" style={btn("primary", !!busy || !C || !(C.total > 0), true)}>
          {busy === "check" ? <Spinner size={13} color="white" /> : null} {t("pkg_est.check")}
        </button>
      )}
    </>
  );

  return (
    <Sheet heading={"📦 " + t("pkg_est.title")} subline={t("pkg_est.subline", { project: (project && project.name) || "" })} onClose={onClose} footer={footer} maxWidth={900}>
      <div data-testid="pkg-est">
        {crmOk ? <Tabs value={src} onChange={switchSrc} items={[{ key: "package", label: "📦 " + t("pkg_est.src_package") }, { key: "quote", label: "🧾 " + t("pkg_est.src_quote") }]} /> : null}
        {src === "package" ? packagePick : quotePick}
        {loadingSrc ? <Loading text={t("pkg_est.loading")} /> : null}
        {fillBody}
        {content ? clientBox : null}
        {check ? (
          <div data-testid="pe-check-box" style={{ background: T.grnL, border: "1px solid " + T.grnM, borderRadius: 12, padding: "10px 12px", marginBottom: 12, fontSize: 13, color: T.t1, lineHeight: 1.55 }}>
            <b>✓ {t("pkg_est.check_ok", { no: check.estimate_no, total: inr(Math.round(check.total)) })}</b>
            <div>{t("pkg_est.check_detail", { lines: check.lines, items: check.items, sched: check.scheduled, client: check.customer_name })}</div>
            {check.linked && Q ? <div style={{ color: T.blu, marginTop: 4 }}>🔗 {t("pkg_est.check_linked", { no: Q.quote_no })}</div> : null}
            {check.existing ? <div style={{ color: "#92400E", marginTop: 4 }}>⚠ {t("pkg_est.check_existing", { n: check.existing })}</div> : null}
          </div>
        ) : null}
        <ErrBox>{err}</ErrBox>
      </div>
    </Sheet>
  );
}

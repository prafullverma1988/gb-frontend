// SaaS Admin → AI Models
//
// Har kaam (Tender AI Plan / Sahayak / slip-bill padhna) kis LLM par chalega:
// provider + model + API key. Do jagah dikhta hai:
//   - "AI Models" tab      → sab company ka default (platform)
//   - company kholo → "AI Models" → sirf us company ka
// Kram (backend utils/llmConfig.js): company → platform → Railway env.
// Key kabhi poori wapas nahi aati — sirf ••••abcd.
//
// Model ka field DROPDOWN hai (19 Dec 2026): list server provider se khud
// laata hai (POST /saas-admin/llm-config/models) — haath se likhne me galti
// hoti thi ("fable 5.2"). List na aa sake (key nahi / provider band) ya naya
// model list me na ho to "haath se likho" ka raasta khula hai.
//
// Module-owned (module independence): SaaS ke apne tokens/ui hi.
import { useState, useEffect, useCallback } from "react";
import { apiFetch, T, fmtDateTime, fmtNum, IcRefresh } from "./tokens";
import { Btn, InputField, SelectField, Badge, Toast, Card, Callout, Chips, Skeleton, EmptyState, tb } from "./ui";

const PROVIDER_OPTS = [
  { value: "google",    label: "Google Gemini" },
  { value: "anthropic", label: "Anthropic Claude" },
  { value: "openai",    label: "OpenAI GPT" },
];
const PROVIDER_LABEL = Object.fromEntries(PROVIDER_OPTS.map((o) => [o.value, o.label]));
const MODEL_EG = { google: "gemini-3.5-flash", anthropic: "claude-sonnet-5", openai: "gpt-4o-mini" };
const MANUAL = "__manual__";
const linkBtn = { background: "none", border: "none", padding: 0, color: T.blu, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };

const SOURCE_LABEL = {
  company:  { text: "Is company ki apni", color: T.pur },
  platform: { text: "Sab company ka default", color: T.blu },
  env:      { text: "Railway env", color: T.slt },
};

function FeatureCard({ f, companyId, onSaved, toast }) {
  const s = f.saved;
  const [provider, setProvider] = useState(s ? s.provider : "");
  const [model, setModel] = useState(s ? s.model : "");
  const [apiKey, setApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState("");
  const [test, setTest] = useState(null);
  // Model ki list: null = abhi aa rahi / provider nahi chuna.
  const [ml, setMl] = useState(null);       // { ok, models:[{id,name}], error, key_from }
  const [manual, setManual] = useState(false);
  const [keyDeb, setKeyDeb] = useState("");  // likhi key, 0.7s ruk kar (har akshar par call nahi)
  const [tick, setTick] = useState(0);       // "list dobara lao"

  // Server se naya aaya (save/hatao ke baad) to form usi par.
  useEffect(() => {
    setProvider(s ? s.provider : ""); setModel(s ? s.model : "");
    setApiKey(""); setClearKey(false); setManual(false);
  }, [s && s.provider, s && s.model, s && s.key_mask]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => setKeyDeb(apiKey.trim()), 700);
    return () => clearTimeout(t);
  }, [apiKey]);

  // Provider badla / key likhi / "dobara lao" → us provider ke chalu models.
  useEffect(() => {
    if (!provider) { setMl(null); return undefined; }
    let dead = false;
    setMl(null);
    apiFetch("/saas-admin/llm-config/models", { method: "POST", body: {
      provider, api_key: keyDeb || undefined, company_id: companyId || 0, feature: f.feature, force: tick > 0 || undefined,
    }})
      .then((r) => { if (!dead) setMl(r && r.success ? r.data : { ok: false, models: [], error: (r && r.message) || "List nahi aayi" }); })
      .catch((e) => { if (!dead) setMl({ ok: false, models: [], error: e.message }); });
    return () => { dead = true; };
  }, [provider, keyDeb, tick, companyId, f.feature]);

  // Provider haath se badla → purane provider ka model naye par chalega hi nahi.
  const pickProvider = (v) => {
    if (v === provider) return;
    setProvider(v); setManual(false); setTest(null);
    setModel(s && v === s.provider ? s.model : "");
  };
  const listOk = !!(ml && ml.ok && ml.models.length);
  const inList = listOk && ml.models.some((m) => m.id === model.trim());
  const modelOpts = !listOk ? [] : [
    ...(model.trim() && !inList ? [{ value: model.trim(), label: model.trim() + " — list me nahi" }] : []),
    ...ml.models.map((m) => ({ value: m.id, label: m.name ? m.id + " — " + m.name : m.id })),
    { value: MANUAL, label: "Kuch aur — haath se likho" },
  ];

  const base = companyId ? `/saas-admin/companies/${companyId}/llm-config/${f.feature}` : `/saas-admin/llm-config/${f.feature}`;
  const providerChanged = s && provider && provider !== s.provider;

  const runTest = async () => {
    if (!provider || !model.trim()) { toast("Provider aur model dono chahiye", "error"); return; }
    setBusy("test"); setTest(null);
    try {
      const r = await apiFetch("/saas-admin/llm-config/test", { method: "POST", body: {
        provider, model: model.trim(), api_key: apiKey.trim() || undefined,
        company_id: companyId || 0, feature: f.feature,
      }});
      setTest(r && r.success ? r.data : { ok: false, error: (r && r.message) || "Test nahi chala" });
    } catch (e) { setTest({ ok: false, error: e.message }); }
    setBusy("");
  };

  const save = async () => {
    if (!provider || !model.trim()) { toast("Provider aur model dono chahiye", "error"); return; }
    setBusy("save");
    try {
      const r = await apiFetch(base, { method: "PUT", body: {
        provider, model: model.trim(), api_key: apiKey.trim() || undefined, clear_key: clearKey || undefined,
      }});
      if (r && r.success) { toast("Save ho gaya — 1 minute me dono server par lagu", "ok"); setTest(null); onSaved(); }
      else toast((r && r.message) || "Save nahi hua", "error");
    } catch (e) { toast(e.message, "error"); }
    setBusy("");
  };

  const remove = async () => {
    const msg = companyId
      ? "Is company ki setting hata dein? Phir ye kaam sab company wale default par chalega."
      : "Default hata dein? Jin company ki apni setting nahi hai, wo Railway env par chalengi.";
    if (!window.confirm(msg)) return;
    setBusy("del");
    try {
      const r = await apiFetch(base, { method: "DELETE" });
      if (r && r.success) { toast("Hata diya", "ok"); setTest(null); onSaved(); }
      else toast((r && r.message) || "Nahi hata", "error");
    } catch (e) { toast(e.message, "error"); }
    setBusy("");
  };

  const eff = f.effective || {};
  const src = SOURCE_LABEL[eff.source] || SOURCE_LABEL.env;
  const keyHint = s && s.key_set && !providerChanged
    ? (s.key_ok ? `Saved: ${s.key_mask} — badalni ho to nayi daalo` : "Saved key khul nahi rahi — dobara daalo")
    : (companyId ? "Khaali = default ki key (provider wahi ho) ya Railway env" : "Khaali = Railway env ki key");

  return (
    <Card title={f.label} sub={f.hint} style={{ marginBottom: 14 }} right={
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 11, color: T.t3 }}>Abhi chal raha</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.t1, fontFamily: "monospace", marginTop: 1 }}>
          {PROVIDER_LABEL[eff.provider] || eff.provider} · {eff.model || "—"}
        </div>
        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", marginTop: 5, flexWrap: "wrap" }}>
          <Badge text={src.text} color={src.color}/>
          {eff.key_source === "company"
            ? <Badge text="Company ki key — bill nahi" color={T.grn}/>
            : <Badge text="Sanchalan ki key — billable" color={T.amb}/>}
          {!eff.ready && <Badge text="Key nahi — kaam band" color={T.red}/>}
        </div>
      </div>
    }>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(160px,1fr) minmax(200px,1.4fr) minmax(220px,1.6fr)", gap: 12 }}>
        <SelectField label="Provider" value={provider} onChange={pickProvider} options={PROVIDER_OPTS} placeholder="— chuno —"/>
        <div>
          {listOk && !manual
            ? <SelectField label="Model" value={model.trim()} options={modelOpts} placeholder="— model select karo —"
                onChange={(v) => { if (v === MANUAL) { setManual(true); } else { setModel(v); setTest(null); } }}/>
            : <InputField label="Model" value={model} onChange={setModel} placeholder={"jaise " + (MODEL_EG[provider] || "gemini-3.5-flash")}/>}
          {provider && (
            <div style={{ fontSize: 11.5, color: T.t3, marginTop: 5, lineHeight: 1.5 }}>
              {!ml && "Models ki list aa rahi hai…"}
              {ml && listOk && !manual && <>{ml.models.length} model · {PROVIDER_LABEL[provider]} se abhi aayi list · <button type="button" style={linkBtn} onClick={() => setTick((n) => n + 1)}>dobara lao</button></>}
              {ml && listOk && manual && <>Haath se likh rahe ho · <button type="button" style={linkBtn} onClick={() => setManual(false)}>list se select karo</button></>}
              {ml && !listOk && <><span style={{ color: T.amb }}>List nahi aayi: {ml.error || "provider ne koi model nahi diya"}</span> — haath se likho ya <button type="button" style={linkBtn} onClick={() => setTick((n) => n + 1)}>dobara koshish</button></>}
            </div>
          )}
        </div>
        <InputField label="API key" type="password" value={apiKey} onChange={(v) => { setApiKey(v); if (v) setClearKey(false); }} placeholder={keyHint}/>
      </div>
      {listOk && model.trim() && !inList && (
        <Callout tone="warn" style={{ marginTop: 10, marginBottom: 0 }}>
          “{model.trim()}” {PROVIDER_LABEL[provider]} ki list me nahi hai — spelling galat ho sakti hai. List se select karo, ya naya model ho to pehle <b>Test</b> dabao.
        </Callout>
      )}
      {providerChanged && s.key_set && (
        <Callout tone="warn" style={{ marginTop: 10, marginBottom: 0 }}>
          Provider badla hai — purani {PROVIDER_LABEL[s.provider]} key is provider par nahi chalegi, save par hat jayegi. Nayi key daalo ya khaali chhodo.
        </Callout>
      )}
      {s && s.key_set && !providerChanged && !apiKey && (
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.t2, marginTop: 10, cursor: "pointer" }}>
          <input type="checkbox" checked={clearKey} onChange={(e) => setClearKey(e.target.checked)}/>
          Saved key hata do (upar wali key lagegi)
        </label>
      )}

      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
        <Btn variant="outline" size="sm" onClick={runTest} disabled={!!busy}>{busy === "test" ? "Test ho raha…" : "Test"}</Btn>
        <Btn size="sm" onClick={save} disabled={!!busy}>{busy === "save" ? "Save ho raha…" : "Save"}</Btn>
        {s && <Btn variant="outline" size="sm" color={T.red} onClick={remove} disabled={!!busy}>{companyId ? "Company setting hatao" : "Default hatao"}</Btn>}
        <div style={{ fontSize: 11.5, color: T.t3, marginLeft: "auto" }}>
          {/* Company ke liye khaali = PLATFORM default (env nahi). Server batata hai. */}
          {(() => { const fb = f.fallback || { ...f.env_default, source: "env" }; return (<>
            Kuch na bharo to: <span style={{ fontFamily: "monospace" }}>{(PROVIDER_LABEL[fb.provider] || fb.provider)} · {fb.model || "—"}</span> ({fb.source === "platform" ? "sab company ka default" : "Railway env"})
          </>); })()}
          {s && s.updated_at && <> · badla {fmtDateTime(s.updated_at)}</>}
        </div>
      </div>

      {test && (
        <Callout tone={test.ok ? "ok" : "danger"} style={{ marginTop: 12, marginBottom: 0 }}>
          {test.ok
            ? <>Chal gaya — {test.ms} ms, key: {test.key_from}. Jawab: “{test.sample}”</>
            : <>Nahi chala{test.key_from ? ` (key: ${test.key_from})` : ""}: {test.error}</>}
        </Callout>
      )}
    </Card>
  );
}

export function AiModelsPanel({ companyId }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [toastMsg, setToastMsg] = useState(null);
  const toast = (msg, type) => setToastMsg({ msg, type });

  const load = useCallback(() => {
    setErr("");
    apiFetch(companyId ? `/saas-admin/companies/${companyId}/llm-config` : "/saas-admin/llm-config")
      .then((r) => { if (r && r.success) setData(r.data); else setErr((r && r.message) || "Load nahi hua"); })
      .catch((e) => setErr(e.message));
  }, [companyId]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      {toastMsg && <Toast msg={toastMsg.msg} type={toastMsg.type} onClose={() => setToastMsg(null)}/>}
      <div style={{ fontSize: 12.5, color: T.t2, lineHeight: 1.6, marginBottom: 14, maxWidth: 820 }}>
        {companyId
          ? <>Sirf <b>is company</b> ke liye. Jo kaam yahan khaali hai wo <b>sab company ke default</b> (AI Models tab) par chalega, aur wo bhi khaali ho to Railway env par.
             Is company ki <b>apni key</b> daalne par uska kharch company ka — Sanchalan bill nahi karega.</>
          : <>Ye <b>sab company</b> ka default hai. Kisi ek company ke liye alag chahiye to Companies → company kholo → <b>AI Models</b>.
             Yahan kuch na bhara ho to bilkul wahi chalta hai jo aaj Railway env se chal raha hai.</>}
      </div>
      {err && <Callout tone="danger">{err}</Callout>}
      {!data && !err && <Skeleton rows={5}/>}
      {data && data.features.map((f) => (
        <FeatureCard key={f.feature} f={f} companyId={companyId} onSaved={load} toast={toast}/>
      ))}
    </div>
  );
}

// ── Kitna AI khaya — billing ki neenv (rate/bill abhi nahi) ─────
const FEATURE_NAME = {
  sahayak: "Sahayak AI", tender_plan: "Tender AI Plan", slip_read: "Slip / bill padhna",
  wallet_slip_read: "Wallet material slip", wallet_slip_match: "Wallet slip milaan",
  road_drawing: "Road drawing", road_columns: "Road columns", road_review: "Road review", road_whatif: "Road what-if",
  llm_test: "Test (SaaS)", other: "Baaki",
};

export function AiUsagePanel({ companyId }) {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setErr(""); setRows(null);
    apiFetch(`/saas-admin/companies/${companyId}/llm-usage?days=${days}`)
      .then((r) => { if (r && r.success) setRows(r.data.rows || []); else setErr((r && r.message) || "Load nahi hua"); })
      .catch((e) => setErr(e.message));
  }, [companyId, days]);
  useEffect(() => { load(); }, [load]);

  const sum = (list, k) => list.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const plat = (rows || []).filter((r) => r.key_source !== "company");
  const own = (rows || []).filter((r) => r.key_source === "company");

  const th = tb.th;
  const td = { ...tb.td, whiteSpace: "nowrap" };
  const num = { ...td, ...tb.num };
  const numTh = { ...tb.th, ...tb.num };

  return (
    <div style={{ marginTop: 22 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: T.t1 }}>Kitna AI khaya</div>
        <Chips options={[7, 30, 90].map((d) => ({ id: d, label: d + " din" }))} value={days} onChange={setDays}/>
        <Btn variant="outline" size="sm" onClick={load} title="Dobara" style={{ width: 28, padding: 0 }}><IcRefresh size={14}/></Btn>
        <div style={{ fontSize: 11.5, color: T.t3, marginLeft: "auto" }}>Abhi sirf ginti — rate aur bill baad me</div>
      </div>
      {err && <Callout tone="danger">{err}</Callout>}
      {rows && !rows.length && <div style={tb.wrap}><EmptyState text="Is dauraan koi AI call nahi."/></div>}
      {rows && rows.length > 0 && (
        <>
          <div style={{ display: "flex", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
            {[["Sanchalan ki key (billable)", plat], ["Company ki apni key", own]].map(([lbl, list]) => (
              <div key={lbl} style={{ border: `1px solid ${T.b1}`, borderRadius: 10, padding: "10px 14px", background: T.surface, minWidth: 220 }}>
                <div style={{ fontSize: 12, color: T.t3, fontWeight: 500 }}>{lbl}</div>
                <div style={{ fontSize: 13, color: T.t1, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
                  {fmtNum(sum(list, "calls"))} call · in {fmtNum(sum(list, "in_tokens"))} · out {fmtNum(sum(list, "out_tokens"))}
                </div>
              </div>
            ))}
          </div>
          <div className="gbf-box" style={{ ...tb.wrap, overflowX: "auto" }}>
            <table className="gbf gbf-c1" style={tb.table}>
              <thead><tr>
                <th style={th}>Kaam</th><th style={th}>Model</th><th style={th}>Key</th>
                <th style={numTh}>Call</th><th style={numTh}>Fail</th>
                <th style={numTh}>In token</th><th style={numTh}>Out token</th>
                <th style={numTh}>usme soch</th><th style={numTh}>Cache</th>
              </tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="hqk-row">
                    <td style={{ ...td, color: T.t1 }}>{FEATURE_NAME[r.feature] || r.feature}</td>
                    <td style={{ ...td, fontFamily: "monospace", fontSize: 12 }}>{r.provider ? r.provider + " · " : ""}{r.model || "—"}</td>
                    <td style={td}>{r.key_source === "company" ? <Badge text="Company" color={T.grn}/> : <Badge text="Sanchalan" color={T.amb}/>}</td>
                    <td style={num}>{fmtNum(Number(r.calls))}</td>
                    <td style={{ ...num, color: Number(r.fails) ? T.red : T.t3 }}>{fmtNum(Number(r.fails))}</td>
                    <td style={num}>{fmtNum(Number(r.in_tokens))}</td>
                    <td style={num}>{fmtNum(Number(r.out_tokens))}</td>
                    <td style={{ ...num, color: T.t3 }}>{fmtNum(Number(r.think_tokens))}</td>
                    <td style={{ ...num, color: T.t3 }}>{fmtNum(Number(r.cached_tokens))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11.5, color: T.t3, marginTop: 8 }}>
            Out token me Gemini ki "soch" shaamil hai (Google use output rate par leta hai). 18 Oct se pehle ki entries me soch nahi gini gayi thi.
          </div>
        </>
      )}
    </div>
  );
}

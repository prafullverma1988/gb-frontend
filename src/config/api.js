import { recordFailedCall } from "../utils/diag";
import { t, getLang } from "../i18n";
import { askBackdateReason, reasonHeader } from "../utils/backdateReason";
import { askMrOpen } from "../utils/mrOpenAsk";
import { askGrnMr, askMrGrnSame } from "../utils/grnMrAsk";
import { clientKind } from "../utils/clientKind";

// ── GB Buildcon API Configuration ──────────────────────────────
// Local dev → localhost:5000, else production.
//
// Production uses our own domain (api.sanchalanapp.com → Railway) instead of
// the raw *.up.railway.app host: some ISP resolvers (observed on Reliance
// broadband) REFUSE the up.railway.app zone outright, so every API call died
// with ERR_NAME_NOT_RESOLVED for users on those networks while the backend
// itself was perfectly healthy. sanchalanapp.com resolves fine there.
const API_BASE = (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname))
  ? "http://localhost:5000/api"
  : "https://api.sanchalanapp.com/api";

const getToken  = () => localStorage.getItem("gb_token");
const getUser   = () => { try { const u=localStorage.getItem("gb_user"); return u?JSON.parse(u):null; } catch{return null;} };
const getCompanies = () => { try { const c=localStorage.getItem("gb_companies"); return c?JSON.parse(c):[]; } catch{return [];} };
// Map company_domain → gb_company_module value used by CRM & Projects UI
const domainToModule = (domain) => {
  if (["surya_ghar", "solar_commercial"].includes(domain)) return "solar_epc";
  if (domain === "surya_ghar_plus") return "solar_epc";
  return "construction"; // construction_individual, housing_projects, default
};
const saveAuth  = (token,user,companies) => {
  localStorage.setItem("gb_token", token);
  localStorage.setItem("gb_user", JSON.stringify(user));
  if (companies) localStorage.setItem("gb_companies", JSON.stringify(companies));
  // Always refresh company module so stale localStorage values don't bleed through
  localStorage.setItem("gb_company_module", domainToModule(user?.company_domain));
};
// ── Chuna hua warehouse ────────────────────────────────────────
// Company ke ek se zyada godown ho sakte hain. Har warehouse API call
// me warehouse_id haath se jodna 50 jagah badalna hota, aur ek jagah
// chhoot jaati to us screen par doosre godown ka maal dikhne lagta.
// Isliye yahan ek hi jagah lag jata hai. Backend bina iske bhi chalta
// hai — tab wo user ke apne (ya default) godown par gir jata hai.
export const getWarehouseId = () => localStorage.getItem("gb_warehouse_id") || null;
export const setWarehouseId = (id) => {
  if (id) localStorage.setItem("gb_warehouse_id", String(id));
  else localStorage.removeItem("gb_warehouse_id");
};

const clearAuth = () => {
  localStorage.removeItem("gb_token");
  localStorage.removeItem("gb_user");
  localStorage.removeItem("gb_companies");
  localStorage.removeItem("gb_company_module");
  localStorage.removeItem("gb_warehouse_id");
};

// ── Hardening (P1) ────────────────────────────────────────────
// Request timeout: AbortController so flaky cell signals don't leave
// hung promises forever. 15s is generous for our heaviest endpoints
// (Finance txn list ~5k rows, GRN list, etc.).
const DEFAULT_TIMEOUT_MS = 15000;

// 401 reload de-dup: prefetchAllModules() fires ~12 parallel requests on
// boot — if the token expired, EACH would call window.location.reload()
// causing a stuck reload loop. Gate behind a one-shot flag.
let _isReloading = false;

// /warehouse/* calls par chuna hua godown chipka do. Jo call khud
// warehouse_id ya all_warehouses bhej rahi ho, use haath nahi lagate —
// aur warehouse master (godown ki apni list) hamesha company-level hai.
function withWarehouse(endpoint, config) {
  try {
    if (!endpoint.startsWith("/warehouse/")) return endpoint;
    if (endpoint.startsWith("/warehouse/warehouses")) return endpoint;
    const whId = getWarehouseId();
    if (!whId) return endpoint;
    if (/[?&](warehouse_id|all_warehouses)=/.test(endpoint)) return endpoint;
    const method = (config.method || "GET").toUpperCase();
    if (method === "POST" || method === "PATCH" || method === "PUT") {
      if (typeof config.body === "string") {
        const b = JSON.parse(config.body);
        if (b && typeof b === "object" && !Array.isArray(b) && b.warehouse_id == null) {
          b.warehouse_id = Number(whId);
          config.body = JSON.stringify(b);
        }
      }
      return endpoint;
    }
    return endpoint + (endpoint.includes("?") ? "&" : "?") + "warehouse_id=" + encodeURIComponent(whId);
  } catch (_) { return endpoint; }
}

const request = async (endpoint, options={}) => {
  const token = getToken();
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  // `...options` PEHLE, `headers` baad me. Ulta hone par caller ke apne
  // headers dete hi poora merge dhak jaata tha — Authorization aur X-Lang
  // dono gir jaate, yaani request bina login ke chali jaati. Abhi tak koi
  // caller headers deta hi nahi tha isliye ye kabhi dikha nahi; api.postRaw
  // (statement PDF) pehla aisa caller hai.
  const config = {
    ...options,
    headers: {
      "Content-Type": "application/json",
      // Backend apne messages isi header se chunta hai. Iske bina user ne
      // Hindi/English chuni ho to bhi API se jawab default (Hinglish) me hi
      // aata — aadhi screen ek bhasha me, aadhi doosri me. Mobile app ye
      // pehle se bhejta tha; web me chhoot gaya tha.
      "X-Lang": getLang(),
      // Computer ya phone ka browser — photo ke "sirf camera" niyam ke liye (utils/clientKind.js).
      "X-Client": clientKind(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    signal: ctrl.signal,
  };
  // Kachcha api(url, { body: {…} }) — fetch object ko "[object Object]" bhej
  // deta hai aur server JSON padh hi nahi paata (Feature Requests submit isi se
  // 5 mahine 500 deta raha, CON-02). Saada object/array ho to yahin JSON banao;
  // string, FormData, Blob, ArrayBuffer jaise ke waise jaate hain.
  if (config.body != null && (Array.isArray(config.body) || Object.prototype.toString.call(config.body) === "[object Object]")) {
    config.body = JSON.stringify(config.body);
  }
  endpoint = withWarehouse(endpoint, config);
  let res;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, config);
    // Diagnostics: status only, never bodies (see utils/diag.js).
    if (!res.ok) recordFailedCall(config.method, endpoint, res.status);
  } catch (err) {
    clearTimeout(timer);
    recordFailedCall(config.method, endpoint, 0);
    const isAbort = err?.name === "AbortError";
    return {
      success: false,
      message: isAbort
        ? "Request timed out — check your connection."
        : "Network error — check your connection.",
      _networkError: true,
      _aborted: isAbort,
    };
  }
  clearTimeout(timer);

  // 401 → token invalid. Clear and reload once (subsequent calls in the
  // same wave just return without firing reload again).
  if (res.status === 401) {
    if (!_isReloading) {
      _isReloading = true;
      clearAuth();
      // Allow in-flight responses to finish writing before reload.
      setTimeout(() => window.location.reload(), 50);
    }
    return { success: false, message: t("api.session_expired"), _unauthorized: true };
  }

  // Safe JSON parse — backend occasionally returns plain text on edge
  // cases (502 from Railway, HTML error pages, etc.). Without this guard
  // a non-JSON body throws and crashes the caller.
  let data;
  try {
    const text = await res.text();
    data = text ? JSON.parse(text) : {};
  } catch (parseErr) {
    return {
      success: false,
      message: t("api.bad_server_response_status", { status: res.status }),
      _parseError: true,
      _status: res.status,
    };
  }

  // If server returned a non-2xx but no explicit success flag, normalize.
  if (!res.ok && data && data.success !== false) {
    return { ...data, success: false, _status: res.status };
  }
  return data;
};

// Back-Date Control: server purani tareekh ki entry par wajah maange
// (BACKDATE_REASON_REQUIRED) to yahin box khol kar wahi request wajah ke
// saath dobara bhejo. Ek hi jagah — har module ka form alag se nahi badalna
// pada. User "Rehne do" dabaye to server ka message jaisa hai waisa lautta hai.
const api = async (endpoint, options={}) => {
  // Nayi MR: server ko batao ki ye client "pehle se open MR" ka box dikha sakta
  // hai (open_check), phir 409 MR_OPEN_EXISTS par wahi box (9 Dec 2026).
  const isMrCreate = options.method === "POST" && MR_CREATE_RE.test(String(endpoint || ""));
  if (isMrCreate) options = withMrBody(options, { open_check: 1 });
  // GRN ↔ khuli MR (16 Dec 2026, utils/grnMrAsk.js): seedhi GRN par mr_check ("ye
  // material kis MR ka?"), "Maal aa gaya" par dup_check ("pehle hi chadh to nahi gaya?").
  const ep = String(endpoint || "");
  const isGrnCreate = options.method === "POST" && GRN_CREATE_RE.test(ep);
  const isMrReceive = options.method === "PATCH" && MR_RECEIVE_RE.test(ep);
  if (isGrnCreate) options = withMrBody(options, { mr_check: 1 });
  if (isMrReceive) options = withMrBody(options, { dup_check: 1 });
  let data = await request(endpoint, options);
  if (data && data.code === "BACKDATE_REASON_REQUIRED" && !(options.headers && options.headers["X-Backdate-Reason"])) {
    const reason = await askBackdateReason(data.backdate);
    if (!reason) return data;
    options = { ...options, headers: { ...(options.headers || {}), ...reasonHeader(reason) } };
    data = await request(endpoint, options);
  }
  // Beech me MR badal jaaye (poori aayi / order hui) to server phir poochhta hai — 3 baar tak.
  for (let i = 0; i < 3 && isGrnCreate && data && data.code === "GRN_MR_OPEN" && data.data; i++) {
    const links = await askGrnMr(data.data);
    if (!links) return { ...data, _grnMrCancelled: true, message: t("grnmr.cancelled") };
    options = withMrBody(options, { mr_links: links });
    data = await request(endpoint, options);
  }
  if (isMrReceive && data && data.code === "MR_GRN_MAYBE_SAME" && data.data) {
    const ack = await askMrGrnSame(data.data);
    if (!ack) return { ...data, _mrGrnCancelled: true, message: t("grnmr.same_cancelled") };
    options = withMrBody(options, { dup_ack: ack });
    data = await request(endpoint, options);
  }
  if (isMrCreate && data && data.code === "MR_OPEN_EXISTS" && data.data) {
    const ack = await askMrOpen(data.data);
    if (ack) return request(endpoint, withMrBody(options, { open_ack: ack }));
    // User ne khud roka — server ka "app update karo" wala message galat lagega.
    return { ...data, _mrOpenCancelled: true, message: t("mropen.cancelled", { item: data.data.item || "" }) };
  }
  return data;
};
const MR_CREATE_RE = /^\/procurement\/mrs\/?(\?|$)/;
const GRN_CREATE_RE = /^\/procurement\/grns\/?(\?|$)/;
const MR_RECEIVE_RE = /^\/procurement\/mrs\/\d+\/mark-received\/?(\?|$)/;
function withMrBody(options, extra) {
  try { return { ...options, body: JSON.stringify({ ...JSON.parse(options.body || "{}"), ...extra }) }; }
  catch (_) { return options; }
}

api.get   = (endpoint, opts)        => api(endpoint, opts);
api.post  = (endpoint, body, opts)  => api(endpoint, { method:"POST",  body:JSON.stringify(body), ...(opts||{}) });
api.put   = (endpoint, body, opts)  => api(endpoint, { method:"PUT",   body:JSON.stringify(body), ...(opts||{}) });
api.patch = (endpoint, body, opts)  => api(endpoint, { method:"PATCH", body:JSON.stringify(body), ...(opts||{}) });
api.del   = (endpoint, body, opts)  => api(endpoint, body !== undefined ? { method:"DELETE", body:JSON.stringify(body), ...(opts||{}) } : { method:"DELETE", ...(opts||{}) });
// Raw bytes POST — file ka body jaisa ka waisa bhejna ho (bank statement PDF).
// Yahan JSON.stringify nahi lag sakta, aur Content-Type caller tay karta hai
// kyunki server usi se pehchanta hai ki body kis roop me aayi. Timeout bhi
// khula — 5 page ka PDF parse hone me default se zyada lag sakta hai.
api.postRaw = (endpoint, buffer, headers, opts) => api(endpoint, {
  method: "POST", body: buffer, timeoutMs: 120000,
  headers: { "Content-Type": "application/octet-stream", ...(headers || {}) },
  ...(opts || {}),
});

// ── Login ki request (5 Dec 2026, phone app jaisa) ───────────
// Pehle seedha fetch tha — na timeout, na dobara koshish; net toota to
// "Failed to fetch" (English) screen par aata, aur diagnostic me call darj
// nahi hoti thi. Ab 3 koshish (15 / 20 / 25 s), sirf net ki galti par; server
// ka jawab (401 / 404…) jaisa ka waisa. OTP ka MSG91 token App.js rakhta hai
// aur server 15 min yaad rakhta hai — dobara koshish me OTP phir nahi maangna.
const AUTH_TIMEOUTS = [15000, 20000, 25000];
const AUTH_WAITS = [800, 2000];
const offlineNow = () => typeof navigator !== "undefined" && navigator.onLine === false;
const authPost = async (path, body) => {
  const attempt = async (ms) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Lang": getLang() },
        body: JSON.stringify(body), signal: ctrl.signal,
      });
      if (!res.ok) recordFailedCall("POST", path, res.status);
      let data;
      try { data = await res.json(); }
      catch (_) { return { success: false, message: t("common.error.bad_response", { status: res.status }) }; }
      if (!res.ok && data && data.success === undefined) data.success = false;
      return data;
    } finally { clearTimeout(timer); }
  };
  let last = null;
  for (let i = 0; i < AUTH_TIMEOUTS.length; i++) {
    if (i) await new Promise((r) => setTimeout(r, AUTH_WAITS[i - 1]));
    try { return await attempt(AUTH_TIMEOUTS[i]); }
    catch (err) {
      last = err;
      recordFailedCall("POST", path, 0);
      if (offlineNow()) break;
    }
  }
  const offline = offlineNow();
  const aborted = !!(last && last.name === "AbortError");
  return { success: false, _network: true, _offline: offline, _aborted: aborted,
    message: offline ? t("login.net_band") : aborted ? t("login.net_slow") : t("login.net_fail") };
};
const authSave = (data) => { if (data && data.success && data.token) saveAuth(data.token, data.user, data.companies); return data; };

// ── Mobile + Password ────────────────────────────────────────
api.loginPassword = async (mobile, password) => authSave(await authPost("/auth/login/password", { mobile, password }));

// ── Mobile + OTP: request OTP ────────────────────────────────
api.requestOtp = async (mobile) => authPost("/auth/otp/request", { mobile });

// ── Mobile + OTP: verify OTP & login ─────────────────────────
api.loginOtp = async (mobile, otp, accessToken) => authSave(await authPost("/auth/login/otp", { mobile, otp, accessToken }));
// Multi-company login: after login returns multi_company, the user picks a
// company → exchange the pending token for a real auth token.
api.loginSelect = async (pending, user_id, company_id) => authSave(await authPost("/auth/login/select", { pending, user_id, company_id }));
// password = same mobile wale doosre account ka password — sirf tab jab server
// SWITCH_PROOF_REQUIRED bole (us account ka saboot, SEC-09).
api.switchCompany = async (companyId, password) => {
  const data = await api.post("/auth/switch-company", password ? { company_id: companyId, password } : { company_id: companyId });
  if (data.success && data.token) saveAuth(data.token, data.user, data.companies);
  return data;
};
api.logout = () => { clearAuth(); window.location.reload(); };

// ── Site presence — photo-driven auto-learn (Phase 5+) ─────
// Call after a live-camera photo is uploaded for a project. 3+
// presence events from the same coords trigger an auto-suggested
// geofence that admin can confirm from the Sites tab.
api.presence = {
  record: ({ project_id, lat, lng, accuracy, source, photo_url }) =>
    api.post("/geofences/presence", {
      project_id, lat, lng,
      accuracy: accuracy || null,
      source:   source   || "photo",
      photo_url: photo_url || null,
      captured_at: new Date().toISOString(),
    }),
};

// Convenience: capture browser GPS then ping presence. Silently
// no-ops if permission denied — auto-learn is best-effort.
api.recordPhotoPresence = async ({ project_id, photo_url, source }) => {
  if (!project_id) return null;
  try {
    if (typeof navigator === "undefined" || !navigator.geolocation) return null;
    const coords = await new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(
        (p) => resolve(p.coords), reject,
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      )
    );
    return await api.presence.record({
      project_id,
      lat: coords.latitude,
      lng: coords.longitude,
      accuracy: coords.accuracy ? Math.round(coords.accuracy) : null,
      source: source || "photo",
      photo_url,
    });
  } catch (_) { return null; }
};

// ── Project task templates ───────────────────────────────────
api.taskTemplates = {
  list:  ()                  => api.get("/project-task-templates"),
  // Library → Task Templates: sab template + `enabled`; aur tick (haq: Library → Edit)
  listAll: ()                => api.get("/project-task-templates?all=1"),
  setEnabled: (slug, enabled) => api.put("/project-task-templates/enabled", { slug, enabled }),
  // read-only: template ke kaam (WBS, duration, predecessors, role) — picker me "Kaam dekho"
  items: (slug)              => api.get(`/project-task-templates/${encodeURIComponent(slug)}/items`),
  // body: { template_id, start_date?, selected_groups?, dry_run?, include_boq? }
  apply: (projectId, body)   => api.post(`/project-task-templates/apply/${projectId}`, body),
};

// ── Zaroori drawing (project ki drawing requirement) ─────────
// options: tick wali list (Library ke naam; template do to uske tick `suggested`)
// template / saveTemplate: Library → Task Templates → "Drawing tay karo" (haq: Library → Edit)
// save: poori list badalti hai (haq: Design → Edit)
api.drawingNeeds = {
  options: (projectId, template, groups) => {
    let q = "/design/needs/options?project_id=" + encodeURIComponent(projectId);
    if (template) q += "&template=" + encodeURIComponent(template);
    if (groups !== undefined && groups !== null) q += "&groups=" + encodeURIComponent(groups);
    return api.get(q);
  },
  list:    (projectId)        => api.get("/design/needs?project_id=" + encodeURIComponent(projectId)),
  save:    (projectId, items) => api.put("/design/needs", { project_id: projectId, items }),
  summary: (all)              => api.get("/design/needs/summary" + (all ? "?all=1" : "")),
  template:     (slug)        => api.get("/design/needs/template?template=" + encodeURIComponent(slug)),
  saveTemplate: (slug, items) => api.put("/design/needs/template", { template: slug, items }),
};

// ── Baseline helpers ─────────────────────────────────────────
api.baseline = {
  status:    (projectId)               => api.get(`/projects/${projectId}/baseline/status`),
  history:   (projectId)               => api.get(`/projects/${projectId}/baseline/history`),
  version:   (projectId, v)            => api.get(`/projects/${projectId}/baseline/version/${v}`),
  set:       (projectId, body)         => api.post(`/projects/${projectId}/baseline/set`, body),
  rebaseline:(projectId, body)         => api.post(`/projects/${projectId}/baseline/rebaseline`, body),
  clear:     (projectId, body)         => api.post(`/projects/${projectId}/baseline/clear`, body),
};

export default api;
export { getToken, getUser, getCompanies, saveAuth, clearAuth, API_BASE };

// ══════════════════════════════════════════════════════════════════════
// ASSETS MODULE — chhote equipment, shuttering plate, props, scaffolding,
// tools: kahan hai, kiske paas hai, kab gaya, wapas aaya ya nahi.
//
// Machinery se alag: wahan meter wali machine hai (JCB, mixer), yahan wo sab
// jo wapas aata hai par meter nahi rakhta. Warehouse se alag: wahan consume
// hone wala material hai. Warehouse module se sirf godown ka id/naam liya
// hai — koi screen share nahi.
//
// Ledger ka rule (backend, routes/assets.js): voucher banate hi cheez SOURCE
// se nikal jaati hai, destination me ACCEPT par aati hai. Beech ka samay =
// pending. Reject/cancel par sab wapas source me. GRN aur "khud ko" wale
// voucher turant accepted. Ye module wahi dikhata hai — apna koi ganit nahi.
//
// Phase 2 me teen cheezein aur judi hain:
//   • Ginti (physical verification) — ek jagah ki asli ginti kholo, bharo,
//     band karo. Band karte hi antar ek 'adjust' voucher me chala jaata hai;
//     jo line gini hi nahi gayi wo chhu bhi nahi jaati.
//   • Repair — vendor ek alag tarah ki jagah hai (holder_type "repair"),
//     na godown na site. Vendor app par hai hi nahi, isliye repair_out
//     banate hi accepted hota hai.
//   • Rent report — sirf report hai, kisi ledger me nahi jaati.
//
// Self-contained (own theme/icons/helpers), same as MachineryModule.
// API contract: gb-backend/docs/plans/asset-api-phase1.md + asset-api-phase2.md
// ══════════════════════════════════════════════════════════════════════
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import PickSelect from "../components/PickSelect";
import api, { API_BASE, getToken, getUser } from "../config/api";
import SearchSelect from "../components/SearchSelect";
import GrnIssueBlock from "../components/GrnIssueBlock";
import ImportFixPanel, { useImportFix, impNorm } from "../components/ImportFix";
import { useToast } from "../components/Toast";
import IssueSlipNo, { useIssueSlip } from "../components/IssueSlipNo";
import { t } from "../i18n";
import { BackClose } from "../utils/backNav";
import { loadPhotoPolicy, policyFor, fileInputProps } from "../utils/photoPolicy";
import { cld } from "../utils/cloudinary";
import { can, canAny, canEntry } from "../utils/perms";
import { darjRowSuffix, darjWhen } from "../utils/darjTime";
import { fetchEditMode, editUi, saveWithEditRule } from "../utils/entryEdit";

// ── ICONS ─────────────────────────────────────────────────────────
const Ic = ({ d, size = 18, color = "currentColor", sw = 1.8, fill = "none" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color}
    strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
const IcBox    = (p) => <Ic {...p} d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16zM3.27 6.96L12 12.01l8.73-5.05M12 22.08V12" />;
const IcHome   = (p) => <Ic {...p} d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z" />;
const IcStore  = (p) => <Ic {...p} d="M3 21V8l9-5 9 5v13M9 21v-6h6v6" />;
const IcList   = (p) => <Ic {...p} d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />;
const IcIn     = (p) => <Ic {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />;
const IcOut    = (p) => <Ic {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />;
const IcTrns   = (p) => <Ic {...p} d="M17 3l4 4-4 4M7 21l-4-4 4-4M21 7H3M21 17H3" />;
const IcUser   = (p) => <Ic {...p} d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z" />;
const IcClock  = (p) => <Ic {...p} d="M12 22a10 10 0 100-20 10 10 0 000 20zM12 7v5l3 2" />;
const IcAlert  = (p) => <Ic {...p} d="M10.3 3.9L1.8 18a2 2 0 001.7 3h16.9a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01" />;
const IcAdd    = (p) => <Ic {...p} d="M12 5v14M5 12h14" />;
const IcX      = (p) => <Ic {...p} d="M18 6L6 18M6 6l12 12" />;
const IcChk    = (p) => <Ic {...p} d="M20 6L9 17l-5-5" />;
const IcTrash  = (p) => <Ic {...p} d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6" />;
const IcDown   = (p) => <Ic {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />;
const IcSheet  = (p) => <Ic {...p} d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M8 13h8M8 17h8" />;
const IcTag    = (p) => <Ic {...p} d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L2 12V2h10l8.6 8.6a2 2 0 010 2.8zM7 7h.01" />;
const IcChart  = (p) => <Ic {...p} d="M9 17v-2m3 2v-4m3 4v-6M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z" />;
const IcRefresh = (p) => <Ic {...p} d="M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15" />;
const IcHand   = (p) => <Ic {...p} d="M18 11V6a2 2 0 00-4 0v5M14 10V4a2 2 0 00-4 0v6M10 10.5V6a2 2 0 00-4 0v8M18 8a2 2 0 114 0v6a8 8 0 01-8 8h-2a8 8 0 01-8-8v-1a2 2 0 114 0" />;
const IcCart   = (p) => <Ic {...p} d="M3 3h2l2.4 12.1a2 2 0 002 1.6h7.7a2 2 0 002-1.6L21 7H6M9 21h.01M18 21h.01" />;
const IcCount  = (p) => <Ic {...p} d="M9 4H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V6a2 2 0 00-2-2h-2M9 4a2 2 0 002 2h2a2 2 0 002-2M9 4a2 2 0 012-2h2a2 2 0 012 2M9 14l2 2 4-4" />;
const IcTool   = (p) => <Ic {...p} d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />;
const IcRupee  = (p) => <Ic {...p} d="M6 4h11M6 9h11M15.5 4c0 4.2-2.8 5-5.5 5H6l8 10" />;
const IcDoc    = (p) => <Ic {...p} d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M15 13H9M15 17H9M10 9H9" />;

// ── THEME ─────────────────────────────────────────────────────────
const T = {
  bg: "#F4F6F9", surface: "#FFFFFF", surfaceB: "#F8F9FB",
  t1: "#111827", t2: "#374151", t3: "#6B7280", t4: "#9CA1B0",
  b1: "#E4E6EE", b2: "#D1D5DB", sb: "#0D1B2A",
  ind: "#4B45C4", indL: "#EEEDFB", indM: "#C7D2FE",
  blu: "#2563AC", bluL: "#E7F0FA",
  grn: "#1E8E5A", grnL: "#E4F5EC",
  amb: "#B27A0A", ambL: "#FBF3DF",
  red: "#C43A45", redL: "#FBE9EA",
  slt: "#64748B", sltL: "#F1F5F9",
};

// ── HELPERS ───────────────────────────────────────────────────────
const N = (v) => Number(v) || 0;
const fmtN = (n) => (n == null || n === "" ? "—" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
// Poora ankda (₹1,23,456) — store/accounts isi se milate hain, gol kiya hua kaam nahi aata.
const rupee = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Darj time (26 Oct 2026) — entry kab save hui (created_at, IST). Is module ka apna chhota helper.
const DarjTag = ({ at, biz }) => { const s = darjRowSuffix(at, biz); return s ? <span style={{ color: T.t4, fontWeight: 400 }}>{s}</span> : null; };
const fmtD = (raw) => {
  if (!raw) return "—";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return String(raw);
  return d.getDate() + " " + MONTHS[d.getMonth()] + " " + String(d.getFullYear()).slice(2);
};
const isoDate = (raw) => (raw ? String(raw).slice(0, 10) : "");
// Store pehle se tabhi chunte hain jab chunne ko EK hi ho (3 Oct 2026). Pehle
// har form company ka default (ya list ka pehla) store bhar deta tha — RATNA me
// default ek bina-location "orrange office" tha, aur site se lauti pipe chup-
// chaap wahin chali gayi. Ab "Select karo" se shuru; list wahi jo picker me dikhti hai.
const soleStoreId = (list) => ((list || []).length === 1 ? String(list[0].id) : "");
const todayStr = () => new Date().toLocaleDateString("en-CA");
const qs = (params) => Object.entries(params || {})
  .filter(([, v]) => v !== "" && v != null)
  .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

const typeLabel   = (ty) => (ty ? t("assets.type_" + ty) : "—");
const condLabel   = (c) => (c ? t("assets.cond_" + c) : "—");
// "repair" holder ki apni koi assets.holder_* key nahi hai — wo jagah vendor
// hai, holder nahi. Yahan na pakden to item drawer par raw key dikh jaati hai.
const holderLabel = (h) => (h === "repair" ? t("assets.repair_vendor") : h ? t("assets.holder_" + h) : "—");
const trackLabel  = (m) => t(m === "serialized" ? "assets.tracking_serialized" : "assets.tracking_bulk");
const itemStatusLabel = (s) => (s ? t("assets.istatus_" + s) : "—");

const UNITS = ["Nos", "Set", "Pcs", "Mtr", "Rft", "Sqm", "Sqft", "Kg", "Bundle", "Pair", "Box"];
const isMobileWidth = () => (typeof window !== "undefined" ? window.innerWidth < 768 : false);

// Unit Library (Library → Units, uom_master) se — 7 Oct 2026. Pehle har form me
// upar wali chhoti pakki list thi aur box me "Nos" pehle se likha rehta — browser
// sujhaav usi se chhaant deta, to list me sirf "Nos" dikhta aur lagta unit atki
// hai (Prafull: "unit nos me lock hai, library se le ke aao"). Ab dropdown: chhota
// roop (symbol) save hota hai, dikhta "Kg — Kilogram". Jo unit Library me nahi
// (purana data, jaise "Rft") wo bhi list me sabse upar rehti hai — chupchaap
// badalti nahi. Library na aaye to purani list.
let _uomPromise = null;
const loadUoms = () => {
  if (!_uomPromise) {
    _uomPromise = api.get("/library/uom")
      .then((r) => { if (r && r.success && Array.isArray(r.data)) return r.data; _uomPromise = null; return []; })
      .catch(() => { _uomPromise = null; return []; });
  }
  return _uomPromise;
};
function useUnits() {
  const [uoms, setUoms] = useState(null);
  useEffect(() => {
    let alive = true;
    loadUoms().then((u) => { if (alive) setUoms(u); });
    return () => { alive = false; };
  }, []);
  return useMemo(() => {
    const seen = new Map();
    for (const u of uoms || []) {
      const sym = String(u.symbol || u.name || "").trim();
      const nm = String(u.name || "").trim();
      if (sym && !seen.has(sym)) seen.set(sym, { value: sym, label: nm && nm.toLowerCase() !== sym.toLowerCase() ? `${sym} — ${nm}` : sym });
    }
    return seen.size ? [...seen.values()] : UNITS.map((u) => ({ value: u, label: u }));
  }, [uoms]);
}
const UnitSelect = ({ value, onChange, style }) => {
  const units = useUnits();
  const v = String(value || "");
  const opts = v && !units.some((o) => o.value === v) ? [{ value: v, label: v }, ...units] : units;
  return (
    <PickSelect value={v} onChange={(e) => onChange(e.target.value)} style={style}>
      {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </PickSelect>
  );
};

// Status ka rang ek hi jagah tay hota hai — list, drawer aur dashboard kabhi
// alag-alag na bolein.
const statusTone = (s) =>
  s === "pending" ? { c: T.amb, bg: T.ambL }
  : s === "accepted" ? { c: T.grn, bg: T.grnL }
  : { c: T.slt, bg: T.sltL };
const condTone = (c) =>
  c === "good" ? { c: T.grn, bg: T.grnL }
  : c === "damaged" ? { c: T.amb, bg: T.ambL }
  : c === "lost" ? { c: T.red, bg: T.redL }
  : { c: T.slt, bg: T.sltL };
// Ginti ka status voucher wale se alag hai (draft/closed/cancelled) — apna tone.
const verifTone = (s) =>
  s === "draft" ? { c: T.amb, bg: T.ambL }
  : s === "pending" ? { c: T.blu, bg: T.bluL }
  : s === "closed" ? { c: T.grn, bg: T.grnL }
  : { c: T.slt, bg: T.sltL };
const verifStatusLabel = (s) => t(s === "closed" ? "assets.verify_closed"
  : s === "cancelled" ? "assets.status_cancelled"
  : s === "pending" ? "assets.verify_pending_status" : "assets.verify_draft");

// Voucher ka ek sira (from / to) — jahan bhi voucher dikhta hai wahi shakl.
const sideText = (v, side) => {
  if (!v) return { main: "—", sub: "" };
  // Vendor ki jagah ka na godown hota hai na project — sirf holder_type "repair".
  if (v[side + "_holder_type"] === "repair") return { main: v[side + "_holder_name"] || t("assets.vendor"), sub: t("assets.repair_vendor") };
  if (v[side + "_warehouse_id"]) return { main: v[side + "_warehouse_name"] || t("assets.warehouse"), sub: t("assets.warehouse") };
  if (v[side + "_project_id"]) {
    return {
      main: v[side + "_holder_name"] || v[side + "_custodian_name"] || "—",
      sub: [v[side + "_project_name"], holderLabel(v[side + "_holder_type"])].filter(Boolean).join(" · "),
    };
  }
  if (side === "from" && v.type === "grn") return { main: v.vendor_name || t("assets.vendor"), sub: t("assets.vendor") };
  if (side === "from" && v.type === "opening") return { main: t("assets.type_opening"), sub: "" };
  // Adjust voucher ka koi "kahan se" nahi hota — wo ginti se paida hota hai.
  if (side === "from" && v.type === "adjust") return { main: t("assets.type_adjust"), sub: "" };
  // Gum / kabad register se bahar jaate hain (kahin "pahunchte" nahi); mil gaya kahin se "aata" nahi.
  if (side === "to" && (v.type === "lost" || v.type === "scrap")) return { main: typeLabel(v.type), sub: "" };
  if (side === "from" && v.type === "found") return { main: typeLabel(v.type), sub: "" };
  // Type badla (TASK-29): asset Store material se aaya / Store material me gaya — dusra sira Store ka register.
  if (v.type === "converted") return { main: t(side === "from" ? "itc.side_from_material" : "itc.side_to_material"), sub: typeLabel(v.type) };
  return { main: "—", sub: "" };
};
// Ginti ki jagah — list aur drawer dono me ek hi shakl.
const verifWhere = (v) => (v && v.warehouse_id
  ? { main: v.warehouse_name || t("assets.warehouse"), sub: t("assets.warehouse") }
  : { main: (v && (v.holder_name || v.custodian_name)) || "—", sub: [v && v.project_name, holderLabel(v && v.holder_type)].filter(Boolean).join(" · ") });
// Holding ki jagah — Custody table aur item drawer me.
const holdingWhere = (h) => (h.warehouse_id ? h.warehouse_name || t("assets.warehouse")
  : h.holder_type === "repair" ? (h.repair_party || h.holder_name || t("assets.repair_vendor"))
  : h.project_name || "—");
const rentText = (h) => (h.charge_mode === "rent" && h.rent_rate
  ? `${rupee(h.rent_rate)}/${t(h.rent_basis === "month" ? "assets.basis_month" : "assets.basis_day")}`
  : t("assets.charge_free"));

// Photo — wahi Cloudinary preset jo baaki app use karta hai, module ke andar
// rakha (MachineryModule jaisa). Issue/return par photo policy lag sakti hai
// (Settings › Photo Settings › "Asset issue / return"), isliye web par bhi
// upload ka raasta chahiye.
const uploadPhoto = (file) => new Promise((resolve, reject) => {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", "gb_buildcon_drawings");
  fd.append("folder", "gb_buildcon/assets");
  const xhr = new XMLHttpRequest();
  xhr.onload = () => {
    try {
      const d = JSON.parse(xhr.responseText);
      if (xhr.status === 200 && d.secure_url) resolve(d.secure_url);
      else reject(new Error((d.error && d.error.message) || t("assets.upload_failed")));
    } catch (_) { reject(new Error(t("assets.upload_failed"))); }
  };
  xhr.onerror = () => reject(new Error(t("assets.upload_failed")));
  xhr.open("POST", "https://api.cloudinary.com/v1_1/dd632nqfm/auto/upload");
  xhr.send(fd);
});

const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};
// File laane wale endpoints (xlsx template, challan PDF) fetch se aate hain —
// seedha <a href> par token nahi jaata, isliye Authorization header khud lagta hai.
const fetchBlob = async (path, failMsg) => {
  const res = await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error(failMsg);
  return await res.blob();
};

// ── SHARED BITS ───────────────────────────────────────────────────
const StatCard = ({ label, value, sub, color, icon: Icon, onClick }) => (
  <div onClick={onClick} style={{ padding: "13px 15px", background: T.surface, border: `1.5px solid ${T.b1}`, borderRadius: 12, borderTop: `3px solid ${color}`, display: "flex", alignItems: "flex-start", gap: 12, cursor: onClick ? "pointer" : "default" }}>
    <div style={{ width: 36, height: 36, borderRadius: 8, background: color + "18", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <Icon size={16} color={color} />
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 9.5, color: T.t3, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".5px", marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: T.t1, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 3 }}>{sub}</div>}
    </div>
  </div>
);

// Ek store ka ankda: theek + toota ek number, toota ho to halka "(N kharab)".
const StoreQty = ({ good, damaged }) => (
  <span style={{ fontWeight: 600, color: T.t1 }}>
    {fmtN(N(good) + N(damaged))}
    {N(damaged) > 0 && <span style={{ fontWeight: 400, fontSize: 11, color: T.t4, marginLeft: 5 }}>{t("assets.n_kharab", { n: fmtN(damaged) })}</span>}
  </span>
);
const Pill = ({ label, c, bg }) => (
  <span style={{ display: "inline-block", background: bg, color: c, fontSize: 9.5, fontWeight: 700, padding: "3px 8px", borderRadius: 8, whiteSpace: "nowrap" }}>{label}</span>
);
const StatusPill = ({ s }) => { const k = statusTone(s); return <Pill label={t("assets.status_" + (s || "pending"))} c={k.c} bg={k.bg} />; };
const CondPill = ({ c }) => { const k = condTone(c); return <Pill label={condLabel(c || "good")} c={k.c} bg={k.bg} />; };
const TypePill = ({ ty }) => (
  <Pill label={typeLabel(ty)}
    c={ty === "issue" ? T.ind : ty === "return" || ty === "repair_in" ? T.blu : ty === "grn" || ty === "found" ? T.grn : ty === "repair_out" || ty === "damage" ? T.amb : ty === "lost" ? T.red : T.t3}
    bg={ty === "issue" ? T.indL : ty === "return" || ty === "repair_in" ? T.bluL : ty === "grn" || ty === "found" ? T.grnL : ty === "repair_out" || ty === "damage" ? T.ambL : ty === "lost" ? T.redL : T.sltL} />
);

const Btn = ({ children, onClick, c = T.ind, disabled, icon: Icon, size = "md", ghost, style = {}, title }) => (
  <button onClick={onClick} disabled={disabled} type="button" title={title}
    style={{
      padding: size === "sm" ? "5px 10px" : "8px 14px", borderRadius: size === "sm" ? 7 : 9,
      border: ghost ? `1.5px solid ${T.b1}` : "none",
      background: disabled ? T.b1 : ghost ? T.surface : c,
      color: disabled ? T.t4 : ghost ? T.t2 : "#fff",
      fontSize: size === "sm" ? 11 : 12, fontWeight: 700,
      cursor: disabled ? "not-allowed" : "pointer", fontFamily: "inherit",
      display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", ...style,
    }}>{Icon && <Icon size={13} color="currentColor" />}{children}</button>
);

const Panel = ({ title, action, children, style }) => (
  <div style={{ background: T.surface, border: `1.5px solid ${T.b1}`, borderRadius: 12, overflow: "hidden", ...style }}>
    {(title || action) && (
      <div style={{ padding: "10px 15px", borderBottom: `1px solid ${T.b1}`, background: T.surfaceB, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{title}</span>
        {action}
      </div>
    )}
    {children}
  </div>
);

const Row = ({ cols, children, head, onClick, style }) => (
  <div className={head ? "gbf-head" : undefined} onClick={onClick}
    style={{
      display: "grid", gridTemplateColumns: cols, gap: 8, alignItems: "center",
      padding: head ? "9px 14px" : "10px 14px",
      borderBottom: `1px solid ${T.b1}`,
      background: head ? T.surface : "transparent",
      fontSize: head ? 10.5 : 12.5,
      fontWeight: head ? 700 : 400,
      color: head ? T.t3 : T.t2,
      textTransform: head ? "uppercase" : "none",
      letterSpacing: head ? ".4px" : "normal",
      cursor: onClick ? "pointer" : "default",
      ...(style || {}),
    }}>{children}</div>
);
// Table jo screen se chaudi ho to apne andar scroll kare — page kabhi side me na khisake.
const Scroll = ({ children, minWidth }) => (
  <div className="gbf-box" style={{ overflowX: "auto" }}><div style={{ minWidth: minWidth || 0 }}>{children}</div></div>
);

const Empty = ({ children }) => (
  <div style={{ textAlign: "center", padding: "34px 20px", color: T.t4, fontSize: 12.5, lineHeight: 1.6 }}>{children}</div>
);

const Notice = ({ children, tone }) => (
  <div style={{
    border: `1px solid ${tone === "warn" ? "#EAD3A3" : T.indM}`, background: tone === "warn" ? T.ambL : T.indL,
    borderRadius: 10, padding: "10px 13px", fontSize: 11.5, color: tone === "warn" ? "#7A5306" : "#3B369E", lineHeight: 1.55, marginBottom: 14,
  }}>{children}</div>
);

const ErrBox = ({ children }) => {
  const ref = useRef(null);
  // Drawer / form ka content scroll hota hai par footer ka Save nahi — galti (jaise "wajah likho")
  // niche chhup jaati thi aur lagta tha Save kaam hi nahi karta (15 Oct 2026, Ratna asset edit).
  // Sandesh badalte hi use nazar me le aao; "nearest" = dikh raha ho to hilta nahi.
  useEffect(() => {
    if (children && ref.current && ref.current.scrollIntoView) ref.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [children]);
  return children
    ? <div ref={ref} style={{ marginTop: 12, padding: "9px 12px", background: T.redL, color: T.red, fontSize: 12, borderRadius: 7, fontWeight: 600 }}>{children}</div>
    : null;
};

const inp = {
  width: "100%", padding: "9px 11px", borderRadius: 8, border: `1.5px solid ${T.b1}`,
  fontSize: 12.5, outline: "none", fontFamily: "inherit", color: T.t1,
  background: T.surface, boxSizing: "border-box",
};
const inpSm = { ...inp, padding: "6px 8px", fontSize: 12 };
const Field = ({ label, children, hint, span }) => (
  <div style={{ gridColumn: span ? `span ${span}` : undefined, minWidth: 0 }}>
    <div style={{ fontSize: 11, color: T.t3, marginBottom: 5, fontWeight: 600 }}>{label}</div>
    {children}
    {hint && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 4 }}>{hint}</div>}
  </div>
);
const KV = ({ k, v }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 10, color: T.t4, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".4px" }}>{k}</div>
    <div style={{ fontSize: 12.5, color: T.t1, fontWeight: 600, marginTop: 2, wordBreak: "break-word" }}>{v == null || v === "" ? "—" : v}</div>
  </div>
);

// Segmented switch — Custody ke views, tracking filter waghera.
const Seg = ({ value, onChange, options }) => (
  <div style={{ display: "inline-flex", border: `1.5px solid ${T.b1}`, borderRadius: 9, overflow: "hidden", background: T.surface }}>
    {options.map((o) => (
      <button key={o.k} type="button" onClick={() => onChange(o.k)}
        style={{ padding: "6px 12px", fontSize: 11.5, fontWeight: 700, border: "none", cursor: "pointer", fontFamily: "inherit",
          background: value === o.k ? T.indL : "transparent", color: value === o.k ? T.ind : T.t3 }}>
        {o.l}
      </button>
    ))}
  </div>
);

const Modal = ({ open, onClose, title, sub, width = 620, children, footer }) => {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>
      <BackClose onClose={onClose}/>{/* browser Back = band (form bhara ho to poochhe) */}
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)" }} />
      <div onClick={(e) => e.stopPropagation()}
        style={{ position: "relative", width, maxWidth: "94vw", maxHeight: "92vh", background: T.surface, borderRadius: 12, boxShadow: "0 12px 40px rgba(0,0,0,0.18)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "15px 20px", borderBottom: `1px solid ${T.b1}`, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: T.t1 }}>{title}</div>
            {sub && <div style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>{sub}</div>}
          </div>
          <button onClick={onClose} type="button" style={{ background: T.surfaceB, border: "none", borderRadius: 6, padding: 6, cursor: "pointer", display: "flex" }}>
            <IcX size={15} color={T.t3} />
          </button>
        </div>
        <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>{children}</div>
        {footer && <div style={{ padding: "12px 20px", borderTop: `1px solid ${T.b1}`, display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>{footer}</div>}
      </div>
    </div>
  );
};

// Detail ke liye daayi taraf ka slide-over — voucher/item kholte waqt peeche
// ki list dikhti rehti hai, aadmi apni jagah nahi bhoolta.
const Drawer = ({ open, onClose, title, sub, width = 640, children, footer, head }) => {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9998, display: "flex", justifyContent: "flex-end" }} onClick={onClose}>
      <BackClose onClose={onClose}/>{/* browser Back = band (form bhara ho to poochhe) */}
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)" }} />
      <div onClick={(e) => e.stopPropagation()}
        style={{ position: "relative", width, maxWidth: "100vw", height: "100%", background: T.surface, boxShadow: "-8px 0 32px rgba(0,0,0,0.16)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "15px 20px", borderBottom: `1px solid ${T.b1}`, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: T.t1, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>{title}{head}</div>
            {sub && <div style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>{sub}</div>}
          </div>
          <button onClick={onClose} type="button" style={{ background: T.surfaceB, border: "none", borderRadius: 6, padding: 6, cursor: "pointer", display: "flex", flexShrink: 0 }}>
            <IcX size={15} color={T.t3} />
          </button>
        </div>
        <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>{children}</div>
        {footer && <div style={{ padding: "12px 20px", borderTop: `1px solid ${T.b1}`, display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>{footer}</div>}
      </div>
    </div>
  );
};

const SubTabs = ({ tabs, value, onChange }) => (
  <div style={{ display: "flex", gap: 2, borderBottom: `1.5px solid ${T.b1}`, marginBottom: 14 }}>
    {tabs.map((x) => (
      <button key={x.id} type="button" onClick={() => onChange(x.id)}
        style={{ padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer", border: "none", background: "none", fontFamily: "inherit", marginBottom: "-1.5px", color: value === x.id ? T.ind : T.t3, borderBottom: `2px solid ${value === x.id ? T.ind : "transparent"}` }}>
        {x.l}
      </button>
    ))}
  </div>
);

const Spinner = ({ label }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 40, flexDirection: "column", gap: 14 }}>
    <div style={{ width: 32, height: 32, border: "3px solid #E2E8F0", borderTopColor: T.ind, borderRadius: "50%", animation: "assets-spin 0.7s linear infinite" }} />
    {label && <div style={{ fontSize: 12.5, color: "#8896A6" }}>{label}</div>}
    <style>{`@keyframes assets-spin{to{transform:rotate(360deg)}}`}</style>
  </div>
);

// Company ki photo policy "asset_move" (Settings › Photo Settings › "Asset issue /
// return"). Server ise har voucher par lagata hai jo GRN nahi — issue, return,
// transfer aur repair bhi. Web ke Repair form me photo ka box hi nahi tha, to
// jahan photo zaroori hai (RATNA KHANIJ) wahan web se repair ban hi nahi paata.
function useMovePhotoPolicy(open) {
  const [pol, setPol] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    loadPhotoPolicy().then((x) => { if (alive) setPol(policyFor(x, "asset_move")); });
    return () => { alive = false; };
  }, [open]);
  return pol;
}
const photoMissing = (pol, photo) => !!(pol && pol.mode === "required" && !photo);

// Koi bhi photo key ki policy — "mr" (kharid ki maang) aur "grn" (maal receive)
// yahan se; asset ke liye alag setting nahi, Procurement wali hi chalti hai.
function usePhotoPolicy(open, key) {
  const [pol, setPol] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    loadPhotoPolicy().then((x) => { if (alive) setPol(policyFor(x, key)); });
    return () => { alive = false; };
  }, [open, key]);
  return pol;
}

// Kai photo — Procurement ki MR / GRN jaisi. Thumbnail par click = poori photo;
// × se hatao. pol "off" ho to box hi nahi; "required" ho to label par *.
const PhotoStrip = ({ value, onChange, pol, max = 6, label, hint }) => {
  const list = Array.isArray(value) ? value : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (pol && pol.mode === "off") return null;
  const required = !!pol && pol.mode === "required";
  const pick = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setError(t("assets.photo_too_big")); return; }
    setError(""); setBusy(true);
    try { onChange([...list, await uploadPhoto(f)]); }
    catch (ex) { setError(ex.message || t("assets.upload_failed")); }
    setBusy(false);
  };
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>
        {label || t("assets.photo")}{required ? " *" : ""}
        {list.length > 0 && <span style={{ color: T.t4, fontWeight: 500, textTransform: "none" }}>{"  " + list.length + "/" + max}</span>}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {list.map((u, i) => (
          <span key={u + i} style={{ position: "relative", width: 48, height: 48 }}>
            <a href={u} target="_blank" rel="noreferrer">
              <img src={cld(u, "thumb")} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8, border: `1.5px solid ${T.b2}`, display: "block" }} />
            </a>
            <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} title={t("assets.remove")}
              style={{ position: "absolute", top: -6, right: -6, width: 18, height: 18, borderRadius: 9, border: `1px solid ${T.b2}`, background: T.surface, color: T.t3, fontSize: 11, lineHeight: 1, cursor: "pointer", padding: 0, fontFamily: "inherit" }}>×</button>
          </span>
        ))}
        {list.length < max && (
          <label style={{ width: 48, height: 48, borderRadius: 8, border: `1.5px dashed ${required && !list.length ? T.red : T.b2}`, display: "flex", alignItems: "center", justifyContent: "center", cursor: busy ? "wait" : "pointer", fontSize: 18, color: T.t3 }}>
            {busy ? "…" : "📷"}
            <input {...fileInputProps(pol || { source: "both" })} onChange={pick} disabled={busy} style={{ display: "none" }} />
          </label>
        )}
      </div>
      {hint && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 5, lineHeight: 1.45 }}>{hint}</div>}
      {error && <div style={{ fontSize: 10.5, color: T.red, marginTop: 4 }}>{error}</div>}
    </div>
  );
};

// Accept par line ki apni photo — "mujhe IS haalat me mila". Voucher wali
// photo bhejne waqt ki hai; ye lene waqt ki hai, isliye alag policy key.
function useAcceptPhotoPolicy(open) {
  const [pol, setPol] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    loadPhotoPolicy().then((x) => { if (alive) setPol(policyFor(x, "asset_accept")); });
    return () => { alive = false; };
  }, [open]);
  return pol;
}
// need = toota accept ho raha hai aur photo nahi lagi. Server bhi yahi rokta
// hai (assets.err_accept_photo_proof) — yahan laal isliye ki aadmi ko save
// dabane se pehle dikh jaaye.
const LinePhoto = ({ value, onChange, need, pol }) => {
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const pick = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setBad(true); return; }
    setBad(false); setBusy(true);
    try { onChange(await uploadPhoto(f)); } catch (_) { setBad(true); }
    setBusy(false);
  };
  if (value) {
    return (
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <a href={value} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: T.grn, fontWeight: 700, textDecoration: "none" }}>{t("assets.photo_view")}</a>
        <button type="button" onClick={() => onChange("")} style={{ background: "none", border: "none", color: T.t4, fontSize: 13, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>×</button>
      </span>
    );
  }
  return (
    <label style={{ ...inpSm, display: "flex", alignItems: "center", cursor: busy ? "wait" : "pointer",
      color: bad ? T.red : need ? T.red : T.t3, borderColor: need || bad ? "#F1C2C6" : T.b2 }}>
      {busy ? t("assets.uploading") : bad ? t("assets.upload_failed") : need ? t("assets.photo_required_label") : t("assets.photo_pick")}
      <input {...fileInputProps(pol || { source: "camera" })} onChange={pick} disabled={busy} style={{ display: "none" }} />
    </label>
  );
};

// pol: Band = box hi nahi; Zaroori = label "Photo *"; sirf camera = mobile browser
// seedha camera kholta hai (desktop par gallery rokne ka koi bharosemand tareeka
// nahi — asli rok server par hai).
const PhotoField = ({ value, onChange, pol }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pick = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setError(t("assets.photo_too_big")); return; }
    setError(""); setBusy(true);
    try { onChange(await uploadPhoto(f)); }
    catch (ex) { setError(ex.message || t("assets.upload_failed")); }
    setBusy(false);
  };
  if (pol && pol.mode === "off") return null;
  return (
    <Field label={pol && pol.mode === "required" ? t("assets.photo_required_label") : t("assets.photo_optional")} hint={t("assets.photo_hint")}>
      {value ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <a href={value} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, color: T.ind, fontWeight: 700, textDecoration: "none" }}>{t("assets.photo_view")}</a>
          <button type="button" onClick={() => onChange("")}
            style={{ background: "none", border: "none", color: T.t3, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>{t("assets.remove")}</button>
        </div>
      ) : (
        <label style={{ ...inp, display: "flex", alignItems: "center", cursor: busy ? "wait" : "pointer", color: busy ? T.t4 : T.t3 }}>
          {busy ? t("assets.uploading") : t("assets.photo_pick")}
          <input {...fileInputProps(pol || { source: "camera" })} onChange={pick} disabled={busy} style={{ display: "none" }} />
        </label>
      )}
      {error && <div style={{ fontSize: 10.5, color: T.red, marginTop: 4, fontWeight: 600 }}>{error}</div>}
    </Field>
  );
};

// Ek hi jagah: "kis project par, kiske paas, zimmedar kaun" — Issue aur
// Transfer dono isi ko use karte hain taaki dono me ek jaisa lage.
function ToSiteFields({ v, onChange, pickers, me }) {
  const upd = (k, val) => onChange({ ...v, [k]: val });
  const holderList = v.holder_type === "worker" ? pickers.workers : v.holder_type === "subcon" ? pickers.subcons : pickers.users;
  return (
    <>
      <Field label={t("assets.project")} span={2}>
        <SearchSelect value={v.project_id || ""} onChange={(k) => upd("project_id", k)} accent={T.ind}
          options={(pickers.projects || []).map((p) => ({ id: p.id, name: p.name }))} placeholder={t("assets.select_project")} />
      </Field>
      <Field label={t("assets.holder_type")}>
        <PickSelect value={v.holder_type || "user"} style={inp}
          onChange={(e) => onChange({ ...v, holder_type: e.target.value, holder_id: "", custodian_user_id: e.target.value === "user" ? "" : (v.custodian_user_id || String(me.id || "")) })}>
          <option value="user">{t("assets.holder_user")}</option>
          <option value="worker">{t("assets.holder_worker")}</option>
          <option value="subcon">{t("assets.holder_subcon")}</option>
        </PickSelect>
      </Field>
      <Field label={t("assets.holder")}>
        <SearchSelect value={v.holder_id || ""} accent={T.ind}
          onChange={(k) => onChange({ ...v, holder_id: k, custodian_user_id: (v.holder_type || "user") === "user" ? k : v.custodian_user_id })}
          options={(holderList || []).map((h) => ({ id: h.id, name: h.name + (h.trade ? ` · ${h.trade}` : h.role ? ` · ${h.role}` : "") }))}
          placeholder={t("assets.select_holder")} />
      </Field>
      <Field label={t("assets.custodian")} span={2}
        hint={(v.holder_type || "user") === "user" ? t("assets.custodian_auto_hint") : t("assets.custodian_hint")}>
        {(v.holder_type || "user") === "user" ? (
          <input value={((pickers.users || []).find((u) => String(u.id) === String(v.holder_id)) || {}).name || ""} readOnly style={{ ...inp, background: T.surfaceB, color: T.t3 }} placeholder={t("assets.custodian_same_as_holder")} />
        ) : (
          <SearchSelect value={v.custodian_user_id || ""} onChange={(k) => upd("custodian_user_id", k)} accent={T.ind}
            options={(pickers.users || []).map((u) => ({ id: u.id, name: u.name + (u.role ? ` · ${u.role}` : "") }))} placeholder={t("assets.select_custodian")} />
        )}
      </Field>
    </>
  );
}
const siteLocValid = (v) => !!(v.project_id && v.holder_type && v.holder_id && ((v.holder_type === "user") || v.custodian_user_id));
const siteLocBody = (v) => ({
  project_id: Number(v.project_id), holder_type: v.holder_type, holder_id: Number(v.holder_id),
  custodian_user_id: v.holder_type === "user" ? Number(v.holder_id) : Number(v.custodian_user_id),
});

// Rent sirf worker/subcon holder par — user ko apni company ka saaman
// kiraye par nahi milta. Field tabhi dikhti hai jab holder waisa ho.
function RentCell({ ln, onChange, enabled }) {
  if (!enabled) return <span style={{ fontSize: 11, color: T.t4 }}>{t("assets.charge_free")}</span>;
  return (
    <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
      <PickSelect value={ln.charge_mode || "free"} onChange={(e) => onChange({ ...ln, charge_mode: e.target.value })} style={{ ...inpSm, width: 74 }}>
        <option value="free">{t("assets.charge_free")}</option>
        <option value="rent">{t("assets.charge_rent")}</option>
      </PickSelect>
      {ln.charge_mode === "rent" && (
        <>
          <input value={ln.rent_rate || ""} inputMode="decimal" placeholder="₹"
            onChange={(e) => onChange({ ...ln, rent_rate: e.target.value.replace(/[^0-9.]/g, "") })} style={{ ...inpSm, width: 64 }} />
          <PickSelect value={ln.rent_basis || "day"} onChange={(e) => onChange({ ...ln, rent_basis: e.target.value })} style={{ ...inpSm, width: 78 }}>
            <option value="day">{t("assets.per_day")}</option>
            <option value="month">{t("assets.per_month")}</option>
          </PickSelect>
        </>
      )}
    </div>
  );
}

const lineLabel = (h) => [h.code, [h.name, h.spec].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
const isRepairType = (ty) => ty === "repair_out" || ty === "repair_in";
// Vendor ki jagah — na warehouse_id, na project_id; sirf party ki id.
const repairLoc = (partyId) => ({ holder_type: "repair", holder_id: Number(partyId) });

// ══════════════════════════════════════════════════════════════════
// DASHBOARD
// ══════════════════════════════════════════════════════════════════
function DashboardTab({ dash: companyDash, warehouses, onOpenVoucher, onGo }) {
  // Ek store chuna to server usi store ka dashboard bhejta hai
  // (GET /assets/dashboard?warehouse_id=). Site/subcon wale tile wahan aate hi
  // nahi — ledger sirf ye jaanta hai cheez ABHI kahan hai, "is store se gayi
  // thi" kahin darj nahi hota.
  const [whId, setWhId] = useState("");
  const [whDash, setWhDash] = useState(null);
  const [whBusy, setWhBusy] = useState(false);
  useEffect(() => {
    if (!whId) { setWhDash(null); return; }
    let alive = true;
    setWhBusy(true); setWhDash(null);
    api.get(`/assets/dashboard?warehouse_id=${whId}`)
      .then((r) => { if (alive) setWhDash(r && r.success ? r.data : null); })
      .catch(() => { if (alive) setWhDash(null); })
      .finally(() => { if (alive) setWhBusy(false); });
    return () => { alive = false; };
  }, [whId]);

  const scoped = !!whId && !!whDash;
  const view = whId ? whDash : companyDash;
  const picker = (warehouses || []).length > 1 ? (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
      <PickSelect value={whId} onChange={(e) => setWhId(e.target.value)} style={{ ...inp, width: 240 }}>
        <option value="">{t("assets.all_warehouses")}</option>
        {(warehouses || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </PickSelect>
      {scoped && <span style={{ fontSize: 11.5, color: T.t3 }}>{t("assets.wh_scope_hint")}</span>}
    </div>
  ) : null;

  if (!view) return <>{picker}{whBusy ? <Spinner /> : <Empty>{t("assets.dash_empty")}</Empty>}</>;
  const k = view.tiles || {};
  const totalItems = N(k.serialized_items) + N(k.bulk_items);
  const tiles = scoped ? [
    { l: t("assets.items"), v: fmtN(totalItems), sub: t("assets.tile_total_sub", { s: N(k.serialized_items), b: N(k.bulk_items) }), c: T.ind, I: IcBox, go: "register" },
    { l: t("assets.tile_wh_qty"), v: fmtN(k.in_store_qty), sub: t("assets.tile_wh_qty_sub"), c: T.blu, I: IcStore },
    { l: t("assets.good"), v: fmtN(k.good_qty), sub: t("assets.tile_wh_good_sub"), c: T.grn, I: IcChk },
    { l: t("assets.tile_damaged"), v: fmtN(k.damaged_qty), sub: t("assets.tile_wh_damaged_sub"), c: N(k.damaged_qty) ? T.amb : T.grn, I: IcAlert },
    { l: t("assets.tile_pending"), v: fmtN(k.awaiting_accept), sub: t("assets.tile_wh_pending_sub"), c: N(k.awaiting_accept) ? T.amb : T.grn, I: IcClock, go: "movements" },
    { l: t("assets.tile_overdue"), v: fmtN(k.overdue), sub: t("assets.tile_wh_overdue_sub"), c: N(k.overdue) ? T.red : T.grn, I: IcAlert },
    { l: t("assets.tile_verify"), v: fmtN(k.open_verifications), c: N(k.open_verifications) ? T.ind : T.grn, I: IcCount, go: "verify",
      sub: k.last_count_date ? t("assets.tile_wh_last_count", { d: fmtD(k.last_count_date) }) : t("assets.tile_wh_never_counted") },
    { l: t("assets.tile_lost"), v: fmtN(k.lost_qty_fy), c: N(k.lost_qty_fy) ? T.red : T.grn, I: IcTag, go: "loss",
      sub: N(k.loss_pending) ? t("assets.tile_lost_pending", { n: fmtN(k.loss_pending) }) : t("assets.tile_wh_lost_sub") },
  ] : [
    { l: t("assets.tile_total"), v: fmtN(totalItems), sub: t("assets.tile_total_sub", { s: N(k.serialized_items), b: N(k.bulk_items) }), c: T.ind, I: IcBox, go: "register" },
    { l: t("assets.tile_in_store"), v: fmtN(k.in_store_qty), sub: t("assets.tile_in_store_sub"), c: T.blu, I: IcStore, go: "custody" },
    { l: t("assets.tile_deployed"), v: fmtN(k.deployed_qty), sub: t("assets.tile_deployed_sub"), c: T.grn, I: IcHome, go: "custody" },
    { l: t("assets.tile_subcon"), v: fmtN(k.with_subcon_qty), sub: t("assets.tile_subcon_sub", { n: fmtN(k.on_rent_qty) }), c: T.slt, I: IcUser, go: "custody" },
    { l: t("assets.tile_pending"), v: fmtN(k.awaiting_accept), sub: t("assets.tile_pending_sub"), c: N(k.awaiting_accept) ? T.amb : T.grn, I: IcClock, go: "movements" },
    { l: t("assets.tile_overdue"), v: fmtN(k.overdue), sub: t("assets.tile_overdue_sub"), c: N(k.overdue) ? T.red : T.grn, I: IcAlert },
    { l: t("assets.tile_damaged"), v: fmtN(k.damaged_qty), sub: t("assets.tile_damaged_sub", { n: fmtN(k.under_repair) }), c: N(k.damaged_qty) ? T.amb : T.grn, I: IcAlert },
    // under_repair ab ginti nahi, qty hai (Phase 2) — vendor ke paas pada kul.
    { l: t("assets.tile_repair"), v: fmtN(k.under_repair), sub: t("assets.tile_repair_sub"), c: N(k.under_repair) ? T.amb : T.grn, I: IcTool, go: "movements" },
    { l: t("assets.tile_lost"), v: fmtN(k.lost_qty_fy), c: N(k.lost_qty_fy) ? T.red : T.grn, I: IcTag, go: "loss",
      sub: N(k.loss_pending) ? t("assets.tile_lost_pending", { n: fmtN(k.loss_pending) }) : t("assets.tile_lost_sub") },
    { l: t("assets.tile_verify"), v: fmtN(k.open_verifications), sub: t("assets.tile_verify_sub"), c: N(k.open_verifications) ? T.ind : T.grn, I: IcCount, go: "verify" },
  ];
  const two = { display: "grid", gridTemplateColumns: isMobileWidth() ? "1fr" : "1fr 1fr", gap: 12, marginBottom: 12 };
  const dash = view;   // neeche ki list dono view me ek jaisi shakl me aati hai

  return (
    <>
      {picker}
      <div style={{ display: "grid", gridTemplateColumns: isMobileWidth() ? "1fr 1fr" : "repeat(4,1fr)", gap: 12, marginBottom: 14 }}>
        {tiles.map((s, i) => <StatCard key={i} label={s.l} value={s.v} sub={s.sub} color={s.c} icon={s.I} onClick={s.go && onGo ? () => onGo(s.go) : undefined} />)}
      </div>

      <div style={two}>
        <Panel title={t("assets.pending_title")}>
          {(dash.pending || []).length === 0 && <Empty>{t("assets.pending_empty")}</Empty>}
          {(dash.pending || []).map((v) => {
            const f = sideText(v, "from"), to = sideText(v, "to");
            return (
              <Row key={v.id} cols="1.1fr 1.4fr 60px 70px" onClick={() => onOpenVoucher(v.id)}>
                {/* Naam pehle, number baad me — "kya pada hai" ek nazar me
                    dikhna chahiye (Prafull, 29 Sep 2026). */}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: T.t1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.item_names || v.voucher_no}</div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{v.voucher_no} · {typeLabel(v.type)} · {fmtD(v.date)}<DarjTag at={v.created_at} biz={v.date} /></div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: T.t2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.main} → <b>{to.main}</b></div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{to.sub || f.sub}</div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 600 }}>{fmtN(v.total_qty)}</span>
                <span><Pill label={t("assets.days_waiting", { n: N(v.days_waiting) })} c={N(v.days_waiting) >= 3 ? T.red : T.amb} bg={N(v.days_waiting) >= 3 ? T.redL : T.ambL} /></span>
              </Row>
            );
          })}
        </Panel>
        <Panel title={t("assets.overdue_title")}>
          {(dash.overdue || []).length === 0 && <Empty>{t("assets.overdue_empty")}</Empty>}
          {(dash.overdue || []).map((v) => {
            const to = sideText(v, "to");
            return (
              <Row key={v.id} cols="1.1fr 1.4fr 80px 80px" onClick={() => onOpenVoucher(v.id)}>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: T.t1 }}>{v.voucher_no}</div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{typeLabel(v.type)} · {fmtD(v.date)}<DarjTag at={v.created_at} biz={v.date} /></div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: T.t2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{to.main}</div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{to.sub}{v.to_custodian_name ? ` · ${v.to_custodian_name}` : ""}</div>
                  {/* Isi voucher ka jo abhi wapas nahi aaya — server voucher history se ginta hai */}
                  {v.outstanding_qty != null && <div style={{ fontSize: 10.5, color: T.red }}>{t("assets.overdue_left", { n: fmtN(v.outstanding_qty) })}</div>}
                </div>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(v.expected_return_date)}</span>
                <span><Pill label={t("assets.days_overdue", { n: N(v.days_overdue) })} c={T.red} bg={T.redL} /></span>
              </Row>
            );
          })}
        </Panel>
      </div>

      {scoped ? (
        <div style={two}>
          <Panel title={t("assets.wh_items_title")}>
            {(dash.by_item || []).length === 0 && <Empty>{t("assets.wh_items_empty")}</Empty>}
            {(dash.by_item || []).length > 0 && (
              <Scroll minWidth={460}>
                {/* Ek store chuna hai to EK hi ankda: is store me kitna (theek + toota),
                    toota ho to saath me halka "(N kharab)". Pehle Good · Damaged ·
                    Total the — aur Total poori company ka tha, to "1 · 0 · 83" padh
                    kar log samajhte 83 isi store me hai (RATNA, WeeFool pipe). */}
                <Row head cols="96px 1.5fr 120px">
                  <span>{t("assets.code")}</span><span>{t("assets.item")}</span><span>{t("assets.in_this_store")}</span>
                </Row>
                {(dash.by_item || []).map((r) => (
                  <Row key={r.id} cols="96px 1.5fr 120px">
                    <span style={{ fontSize: 11.5, color: T.t3, fontFamily: "monospace" }}>{r.code || "—"}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, color: T.t1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</div>
                      <div style={{ fontSize: 10.5, color: T.t4 }}>{[r.spec, r.unit, r.category].filter(Boolean).join(" · ")}</div>
                    </div>
                    <StoreQty good={r.qty_good} damaged={r.qty_damaged} />
                  </Row>
                ))}
              </Scroll>
            )}
          </Panel>
          <Panel title={t("assets.wh_cats_title")}>
            {(dash.by_category || []).length === 0 && <Empty>{t("assets.wh_items_empty")}</Empty>}
            {(dash.by_category || []).length > 0 && (
              <Row head cols="1.6fr 60px 70px 70px"><span>{t("assets.category")}</span><span>{t("assets.items")}</span><span>{t("assets.qty")}</span><span>{t("assets.damaged")}</span></Row>
            )}
            {(dash.by_category || []).map((r, i) => (
              <Row key={r.category_id || "x" + i} cols="1.6fr 60px 70px 70px">
                <span style={{ fontWeight: 600, color: T.t1 }}>{r.category || "—"}</span>
                <span>{fmtN(r.items)}</span><span>{fmtN(r.qty)}</span>
                <span style={{ color: N(r.damaged_qty) ? T.amb : T.t4 }}>{fmtN(r.damaged_qty)}</span>
              </Row>
            ))}
          </Panel>
        </div>
      ) : (<>
      <div style={two}>
        <Panel title={t("assets.by_project")}>
          {(dash.by_project || []).length === 0 && <Empty>{t("assets.nothing_on_site")}</Empty>}
          {(dash.by_project || []).length > 0 && (
            <Row head cols="1.6fr 60px 70px 70px 80px"><span>{t("assets.project")}</span><span>{t("assets.items")}</span><span>{t("assets.qty")}</span><span>{t("assets.damaged")}</span><span>{t("assets.custodians")}</span></Row>
          )}
          {(dash.by_project || []).map((r) => (
            <Row key={r.project_id} cols="1.6fr 60px 70px 70px 80px">
              <span style={{ fontWeight: 600, color: T.t1 }}>{r.project_name}</span>
              <span>{fmtN(r.items)}</span><span>{fmtN(r.qty)}</span>
              <span style={{ color: N(r.damaged_qty) ? T.amb : T.t4 }}>{fmtN(r.damaged_qty)}</span>
              <span>{fmtN(r.custodians)}</span>
            </Row>
          ))}
        </Panel>
        <Panel title={t("assets.by_custodian")}>
          {(dash.by_custodian || []).length === 0 && <Empty>{t("assets.nothing_on_site")}</Empty>}
          {(dash.by_custodian || []).length > 0 && (
            <Row head cols="1.6fr 60px 70px 90px 80px"><span>{t("assets.custodian")}</span><span>{t("assets.items")}</span><span>{t("assets.qty")}</span><span>{t("assets.via_others")}</span><span>{t("assets.since")}</span></Row>
          )}
          {(dash.by_custodian || []).map((r) => (
            <Row key={r.custodian_user_id} cols="1.6fr 60px 70px 90px 80px">
              <div><div style={{ fontWeight: 600, color: T.t1 }}>{r.custodian_name}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{r.role || ""}</div></div>
              <span>{fmtN(r.items)}</span><span>{fmtN(r.qty)}</span>
              <span style={{ color: T.t3 }}>{fmtN(r.via_others_qty)}</span>
              <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(r.since_date)}</span>
            </Row>
          ))}
        </Panel>
      </div>

      <div style={two}>
        <Panel title={t("assets.by_holder")}>
          {(dash.by_holder || []).length === 0 && <Empty>{t("assets.holder_empty")}</Empty>}
          {(dash.by_holder || []).length > 0 && (
            <Row head cols="1.6fr 80px 60px 70px 80px"><span>{t("assets.holder")}</span><span>{t("assets.type")}</span><span>{t("assets.items")}</span><span>{t("assets.qty")}</span><span>{t("assets.on_rent")}</span></Row>
          )}
          {(dash.by_holder || []).map((r) => (
            <Row key={r.holder_type + "-" + r.holder_id} cols="1.6fr 80px 60px 70px 80px">
              <span style={{ fontWeight: 600, color: T.t1 }}>{r.holder_name || "—"}</span>
              <span><Pill label={holderLabel(r.holder_type)} c={T.t3} bg={T.sltL} /></span>
              <span>{fmtN(r.items)}</span><span>{fmtN(r.qty)}</span>
              <span style={{ color: N(r.rent_qty) ? T.ind : T.t4 }}>{fmtN(r.rent_qty)}</span>
            </Row>
          ))}
        </Panel>
        <Panel title={t("assets.by_warehouse")}>
          {(dash.by_warehouse || []).length === 0 && <Empty>{t("assets.warehouse_empty")}</Empty>}
          {(dash.by_warehouse || []).length > 0 && (
            <Row head cols="1.6fr 60px 70px 70px"><span>{t("assets.warehouse")}</span><span>{t("assets.items")}</span><span>{t("assets.qty")}</span><span>{t("assets.damaged")}</span></Row>
          )}
          {(dash.by_warehouse || []).map((r) => (
            <Row key={r.warehouse_id} cols="1.6fr 60px 70px 70px" onClick={() => setWhId(String(r.warehouse_id))}>
              <span style={{ fontWeight: 600, color: T.t1 }}>{r.warehouse_name}</span>
              <span>{fmtN(r.items)}</span><span>{fmtN(r.qty)}</span>
              <span style={{ color: N(r.damaged_qty) ? T.amb : T.t4 }}>{fmtN(r.damaged_qty)}</span>
            </Row>
          ))}
        </Panel>
      </div>

      </>)}

      <Panel title={t("assets.recent_title")}>
        {(dash.recent || []).length === 0 && <Empty>{t("assets.recent_empty")}</Empty>}
        {(dash.recent || []).length > 0 && (
          <Scroll minWidth={620}>
            <Row head cols="120px 80px 90px 1.4fr 1.4fr 60px 90px"><span>{t("assets.voucher")}</span><span>{t("assets.date")}</span><span>{t("assets.type")}</span><span>{t("assets.from")}</span><span>{t("assets.to")}</span><span>{t("assets.qty")}</span><span>{t("assets.status")}</span></Row>
            {(dash.recent || []).map((v) => {
              const f = sideText(v, "from"), to = sideText(v, "to");
              return (
                <Row key={v.id} cols="120px 80px 90px 1.4fr 1.4fr 60px 90px" onClick={() => onOpenVoucher(v.id)}>
                  <span style={{ fontWeight: 600, color: T.t1 }}>{v.voucher_no}</span>
                  <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(v.date)}<DarjTag at={v.created_at} biz={v.date} /></span>
                  <span><TypePill ty={v.type} /></span>
                  <div style={{ minWidth: 0 }}><div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.main}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{f.sub}</div></div>
                  <div style={{ minWidth: 0 }}><div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{to.main}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{to.sub}</div></div>
                  <span>{fmtN(v.total_qty)}</span>
                  <span><StatusPill s={v.status} /></span>
                </Row>
              );
            })}
          </Scroll>
        )}
      </Panel>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════
// REGISTER
// ══════════════════════════════════════════════════════════════════
function RegisterTab({ items, cats, warehouses, canSetup, canCreate, canExport, refreshKey, onOpenItem, onCats, onIncharge, onImport, onExport, exportErr, onAddAsset }) {
  const [q, setQ] = useState("");
  const [tracking, setTracking] = useState("");
  const [cat, setCat] = useState("");
  // "Hataye hue" (soft delete, 9 Oct 2026) — register se hataye gaye asset,
  // kisne / kab / kyon ke saath. Asset kholo to Delete tick wale ko "Wapas laao".
  const [view, setView] = useState("live");
  const [goneRows, setGoneRows] = useState(null);
  useEffect(() => {
    if (view !== "deleted") { setGoneRows(null); return; }
    let alive = true;
    setGoneRows(null);
    api.get("/assets/items?deleted=1")
      .then((r) => { if (alive) setGoneRows(r && r.success ? r.data || [] : []); })
      .catch(() => { if (alive) setGoneRows([]); });
    return () => { alive = false; };
  }, [view, refreshKey]);
  const deletedView = view === "deleted";
  // Ek store chuna to server se usi store wali list aati hai — aur qty bhi usi
  // store ki (here_good / here_damaged). Do godown wali company me "220 pada
  // hai" dekh kar aadmi ye maan leta tha ki 220 isi store me hai.
  const [whId, setWhId] = useState("");
  const [whRows, setWhRows] = useState(null);
  useEffect(() => {
    if (!whId) { setWhRows(null); return; }
    let alive = true;
    setWhRows(null);
    api.get(`/assets/items?in_warehouse_id=${whId}`)
      .then((r) => { if (alive) setWhRows(r && r.success ? r.data || [] : []); })
      .catch(() => { if (alive) setWhRows([]); });
    return () => { alive = false; };
  }, [whId]);
  const scoped = !!whId && !deletedView;
  const base = deletedView ? goneRows : scoped ? whRows : items;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (base || []).filter((i) =>
      (!tracking || i.tracking_mode === tracking) &&
      (!cat || String(i.category_id) === String(cat)) &&
      (!s || [i.code, i.name, i.spec, i.category].some((x) => String(x || "").toLowerCase().includes(s))));
  }, [base, q, tracking, cat]);

  // Store chuna ho to ek hi ankda "Is store me"; poori company ka jod sirf
  // "Sab store" view me, "Poori company me" naam se (3 Oct 2026). Wo jod ab
  // server holdings se banata hai (store + site + repair + raaste me).
  const cols = deletedView ? "100px 1.5fr 1fr 60px 84px 150px 1.4fr 70px"
    : scoped ? "100px 1.6fr 1fr 60px 84px 96px 110px" : "100px 1.6fr 1fr 60px 84px 96px 96px 64px 64px 64px";
  return (
    <Panel title={t("assets.register_title", { n: rows.length })}
      action={
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          {canSetup && <Btn size="sm" ghost icon={IcTag} onClick={onCats}>{t("assets.btn_categories")}</Btn>}
          {canSetup && <Btn size="sm" ghost icon={IcUser} onClick={onIncharge}>{t("assets.btn_incharge")}</Btn>}
          {canCreate && <Btn size="sm" icon={IcAdd} onClick={onAddAsset}>{t("assets.btn_add_asset")}</Btn>}
          {canCreate && <Btn size="sm" ghost icon={IcDown} onClick={onImport}>{t("assets.btn_import")}</Btn>}
          {canExport && <Btn size="sm" ghost icon={IcSheet} onClick={onExport}>{t("assets.btn_export")}</Btn>}
        </div>}>
      <div style={{ display: "flex", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.b1}`, flexWrap: "wrap", alignItems: "center" }}>
        <Seg value={view} onChange={setView} options={[{ k: "live", l: t("assets.reg_view_live") }, { k: "deleted", l: t("assets.reg_view_deleted") }]} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("assets.search_ph")} style={{ ...inp, width: 240 }} />
        <Seg value={tracking} onChange={setTracking} options={[{ k: "", l: t("assets.all") }, { k: "serialized", l: t("assets.tracking_serialized") }, { k: "bulk", l: t("assets.tracking_bulk") }]} />
        <PickSelect value={cat} onChange={(e) => setCat(e.target.value)} style={{ ...inp, width: 180 }}>
          <option value="">{t("assets.all_categories")}</option>
          {(cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </PickSelect>
        {(warehouses || []).length > 1 && !deletedView && (
          <PickSelect value={whId} onChange={(e) => setWhId(e.target.value)} style={{ ...inp, width: 200 }}>
            <option value="">{t("assets.all_warehouses")}</option>
            {(warehouses || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </PickSelect>
        )}
        {scoped && <span style={{ fontSize: 11.5, color: T.t3 }}>{t("assets.reg_wh_hint")}</span>}
      </div>
      {exportErr && <div style={{ padding: "8px 14px" }}><Notice tone="warn">{exportErr}</Notice></div>}
      {deletedView && <div style={{ padding: "10px 14px 0" }}><Notice>{t("assets.reg_deleted_hint")}</Notice></div>}
      {((scoped && whRows == null) || (deletedView && goneRows == null)) && <Spinner />}
      {deletedView && goneRows != null && rows.length === 0 && (
        <Empty>{(goneRows || []).length === 0 ? t("assets.reg_deleted_empty") : t("assets.no_match")}</Empty>
      )}
      {deletedView && rows.length > 0 && (
        <Scroll minWidth={900}>
          <Row head cols={cols}>
            <span>{t("assets.code")}</span><span>{t("assets.item")}</span><span>{t("assets.spec")}</span><span>{t("assets.unit")}</span>
            <span>{t("assets.type")}</span><span>{t("assets.reg_col_deleted")}</span><span>{t("assets.reg_col_reason")}</span><span>{t("assets.in_store")}</span>
          </Row>
          {rows.map((i) => (
            <Row key={i.id} cols={cols} onClick={() => onOpenItem(i)}>
              <span style={{ fontSize: 11.5, color: T.t3, fontFamily: "monospace" }}>{i.code || "—"}</span>
              <div><div style={{ fontWeight: 600, color: T.t1 }}>{i.name}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{i.category || ""}</div></div>
              <span style={{ color: T.t3 }}>{i.spec || "—"}</span>
              <span style={{ color: T.t3 }}>{i.unit || "—"}</span>
              <span><Pill label={trackLabel(i.tracking_mode)} c={i.tracking_mode === "serialized" ? T.ind : T.t3} bg={i.tracking_mode === "serialized" ? T.indL : T.sltL} /></span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11.5 }}>{i.deleted_at ? fmtD(i.deleted_at) : "—"}</div>
                <div style={{ fontSize: 10.5, color: T.t4 }}>{i.deleted_by_name || ""}</div>
              </div>
              <span style={{ fontSize: 11.5, color: T.t3, minWidth: 0, wordBreak: "break-word" }}>{i.delete_reason || "—"}</span>
              <span>{fmtN(i.in_store_qty)}</span>
            </Row>
          ))}
        </Scroll>
      )}
      {!deletedView && rows.length === 0 && !(scoped && whRows == null) && (
        <Empty>
          {scoped ? t("assets.wh_items_empty")
            : (items || []).length === 0 ? t("assets.register_empty") : t("assets.no_match")}<br />
          {!scoped && (items || []).length === 0 && <span style={{ fontSize: 11.5 }}>{t("assets.register_empty_hint")}</span>}
        </Empty>
      )}
      {!deletedView && rows.length > 0 && (
        <Scroll minWidth={900}>
          <Row head cols={cols}>
            <span>{t("assets.code")}</span><span>{t("assets.item")}</span><span>{t("assets.spec")}</span><span>{t("assets.unit")}</span>
            <span>{t("assets.type")}</span><span>{t("assets.status")}</span>
            {scoped
              ? <span>{t("assets.in_this_store")}</span>
              : <><span>{t("assets.in_company")}</span><span>{t("assets.in_store")}</span><span>{t("assets.deployed")}</span><span>{t("assets.damaged")}</span></>}
          </Row>
          {rows.map((i) => (
            <Row key={i.id} cols={cols} onClick={() => onOpenItem(i)}>
              <span style={{ fontSize: 11.5, color: T.t3, fontFamily: "monospace" }}>{i.code || "—"}</span>
              <div><div style={{ fontWeight: 600, color: T.t1 }}>{i.name}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{i.category || ""}</div></div>
              <span style={{ color: T.t3 }}>{i.spec || "—"}</span>
              <span style={{ color: T.t3 }}>{i.unit || "—"}</span>
              <span><Pill label={trackLabel(i.tracking_mode)} c={i.tracking_mode === "serialized" ? T.ind : T.t3} bg={i.tracking_mode === "serialized" ? T.indL : T.sltL} /></span>
              <span>{i.tracking_mode === "serialized"
                ? <Pill label={itemStatusLabel(i.status)} c={["damaged", "lost", "scrapped"].includes(i.status) ? T.red : i.status === "repair" ? T.amb : i.status === "issued" ? T.blu : T.grn}
                    bg={["damaged", "lost", "scrapped"].includes(i.status) ? T.redL : i.status === "repair" ? T.ambL : i.status === "issued" ? T.bluL : T.grnL} />
                : <span style={{ color: T.t4 }}>—</span>}</span>
              {scoped ? (
                <StoreQty good={i.here_good} damaged={i.here_damaged} />
              ) : (
                <>
                  <span style={{ fontWeight: 600 }}>{fmtN(i.total_qty)}</span>
                  <span>{fmtN(i.in_store_qty)}</span>
                  <span>{fmtN(i.deployed_qty)}</span>
                  <span style={{ color: N(i.damaged_qty) ? T.amb : T.t4 }}>{fmtN(i.damaged_qty)}</span>
                </>
              )}
            </Row>
          ))}
        </Scroll>
      )}
    </Panel>
  );
}

// ── ITEM DRAWER — details (edit), kahan hai, history ─────────────
// Badlav ke itihaas me khaane ka naam aur value — server field ke naam bhejta hai.
const editFieldLabel = (f) => ({
  name: t("assets.item_name"), spec: t("assets.spec"), unit: t("assets.unit"), category: t("assets.category"),
  purchase_date: t("assets.purchase_date"), purchase_cost: t("assets.purchase_cost"), vendor_name: t("assets.vendor"),
  notes: t("assets.notes"), photo_url: t("assets.photo"), is_active: t("assets.edit_field_active"),
})[f] || f;
// is_active = register se hataya / wapas laaya (soft delete, 9 Oct 2026).
const editVal = (field, v) => (field === "is_active" ? t(Number(v) ? "assets.edit_val_active" : "assets.edit_val_deleted")
  : v == null || v === "" ? "—"
  : field === "purchase_date" ? fmtD(v) : field === "purchase_cost" ? "₹" + fmtN(v) : String(v));
const fmtDT = (raw) => {
  const d = new Date(raw);
  return isNaN(d.getTime()) ? "—" : fmtD(raw) + " · " + d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
};
// Sirf padhne ka khaana — input jaisa dikhe par likha na ja sake.
const ViewBox = ({ label, v, span }) => (
  <Field label={label} span={span}>
    <div style={{ ...inp, background: T.surfaceB, color: v ? T.t1 : T.t4, minHeight: 36, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{v || "—"}</div>
  </Field>
);

// Register ke item ka drawer. Pehle Details seedha form tha — Edit tick wale ke
// liye har khaana khula aur Save bina kisi wajah ke (Prafull, 7 Oct 2026: "asset
// click pe side slide pe sidha edit option hai ye dikkat hai"). Ab khulte hi sirf
// dekhna; "Edit karo" sirf Assets ke Edit tick wale ko, aur badlav wajah ke bina
// save nahi hota — server bhi rokta hai. Har badlav (purana → naya, kisne, kab,
// kyon) History me "Badlav" ke neeche.
const itemForm = (it) => ({
  name: it.name || "", spec: it.spec || "", unit: it.unit || "", category_id: it.category_id ? String(it.category_id) : "",
  purchase_date: isoDate(it.purchase_date), purchase_cost: it.purchase_cost == null ? "" : String(Number(it.purchase_cost)),
  vendor_name: it.vendor_name || "", notes: it.notes || "",
});

// ── Asset ka poora log (17 Oct 2026) ──────────────────────────────
// Prafull: "asset incharge asset ka pura log dekh sake with date filter — kab
// kisake pas tha, kahan kahan gaya, kisako issue hua, damage ya repair bhi".
// Item ke History tab me: tareekh ka filter, "Kab kiske paas tha" (har jagah
// kitna, kab se kab tak) aur har ghatna (voucher, ginti, register ka badlav)
// naye se purane. Server: GET /assets/items/:id/log (niyam utils/assetLog.js).
const logKindLabel = (k) => ({
  store: t("assets.log_kind_store"), site: t("assets.log_kind_site"), repair: t("assets.log_kind_repair"),
  transit: t("assets.log_kind_transit"), loss_pending: t("assets.log_kind_loss_pending"),
})[k] || k;
const LOG_TONE = { store: [T.ind, T.indL], site: [T.grn, T.grnL], repair: [T.amb, T.ambL], transit: [T.slt, T.sltL], loss_pending: [T.red, T.redL] };
const logPlace = (pl) => {
  if (!pl) return { main: "—", sub: "" };
  if (pl.kind === "transit") return { main: t("assets.log_transit", { no: pl.voucher_no || "" }), sub: pl.to_place ? pl.to_place.name || "" : "" };
  if (pl.kind === "loss_pending") return { main: t("assets.log_loss_pending", { no: pl.voucher_no || "" }), sub: "" };
  if (pl.kind === "repair") return { main: pl.name || "—", sub: t("assets.repair_vendor") };
  if (pl.kind === "store") return { main: pl.name || "—", sub: t("assets.warehouse") };
  const who = pl.holder_name ? pl.holder_name + (pl.holder_type && pl.holder_type !== "user" ? " · " + holderLabel(pl.holder_type) : "") : "";
  const cust = pl.custodian_name && pl.custodian_name !== pl.holder_name ? t("assets.log_custodian_x", { name: pl.custodian_name }) : "";
  return { main: pl.name || "—", sub: [who, cust].filter(Boolean).join(" · ") };
};
const placeLine = (pl) => { const p = logPlace(pl); return p.sub ? `${p.main} (${p.sub})` : p.main; };
// Line ki ginti aur haalat: "18 Good · 2 Good → Damaged".
const logLines = (e) => (e.lines || []).map((l) => {
  const q = l.accepted_qty != null && e.status === "accepted" ? l.accepted_qty : l.qty;
  const c = l.accepted_condition || l.item_condition;
  const was = l.from_condition && c && l.from_condition !== c ? condLabel(l.from_condition) + " → " : "";
  return `${fmtN(q)} ${was}${c ? condLabel(c) : ""}`.trim();
}).join(" · ");
const logWho = (e) => {
  const when = e.accepted_ts ? fmtDT(e.accepted_ts.replace(" ", "T") + "Z") : "";
  if (e.status === "pending") return t("assets.log_waiting");
  if (!e.accepted_by_name) return "";
  if (e.status === "rejected") return t("assets.log_rejected_x", { name: e.accepted_by_name, when });
  if (e.status === "cancelled") return t("assets.log_cancelled_x", { name: e.accepted_by_name, when });
  return t("assets.log_accepted_x", { name: e.accepted_by_name, when });
};

function LogEvent({ e, unit, onOpenVoucher }) {
  const row = { display: "flex", gap: 12, padding: "10px 14px", borderBottom: `1px solid ${T.b1}` };
  const line = { fontSize: 12, color: T.t2, marginTop: 4, wordBreak: "break-word" };
  const muted = { fontSize: 11, color: T.t4, marginTop: 3 };
  const date = <div style={{ width: 70, flexShrink: 0, fontSize: 11.5, color: T.t3, paddingTop: 2 }}>{fmtD(e.date)}<DarjTag at={e.created_ts} biz={e.date} /></div>;
  if (e.kind === "count") {
    const gap = N(e.counted) - N(e.system);
    return (
      <div style={row}>{date}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <Pill label={t("assets.log_count")} c={T.slt} bg={T.sltL} /><b style={{ fontSize: 12, color: T.t1 }}>{e.voucher_no}</b>
            <Pill label={verifStatusLabel(e.status)} {...verifTone(e.status)} />
          </div>
          <div style={line}>
            {e.place ? e.place + " · " : ""}{t("assets.log_count_x", { system: fmtN(e.system), counted: fmtN(e.counted) })}
            {gap !== 0 && <b style={{ color: gap < 0 ? T.red : T.grn }}> ({gap > 0 ? "+" : ""}{fmtN(gap)})</b>}
          </div>
          {(e.remarks || e.count_note) && <div style={muted}>{[e.remarks, e.count_note].filter(Boolean).join(" · ")}</div>}
          <div style={muted}>{[e.created_by_name, e.closed_by_name && t("assets.log_closed_by_x", { name: e.closed_by_name }), e.adjust_voucher_no].filter(Boolean).join(" · ")}</div>
        </div>
      </div>
    );
  }
  if (e.kind === "edit") {
    return (
      <div style={row}>{date}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <Pill label={t("assets.log_edit")} c={T.pur || T.ind} bg={T.purL || T.indL} /><b style={{ fontSize: 12, color: T.t1 }}>{e.created_by_name || "—"}</b>
          </div>
          {(e.changes || []).map((c, i) => (
            <div key={i} style={line}>
              <span style={{ color: T.t3 }}>{editFieldLabel(c.field)}: </span>
              <span style={{ color: T.t4, textDecoration: "line-through" }}>{editVal(c.field, c.old)}</span>{" → "}<b style={{ color: T.t1 }}>{editVal(c.field, c.new)}</b>
            </div>
          ))}
          {e.reason && <div style={muted}>{t("assets.edit_reason_x", { reason: e.reason })}</div>}
        </div>
      </div>
    );
  }
  // Voucher — kahan se → kahan, kitna, kis haalat me, kisne kiya, kisne liya.
  const same = e.from && e.to && JSON.stringify(e.from) === JSON.stringify(e.to);
  const route = same || !e.to ? placeLine(e.from) : !e.from ? "→ " + placeLine(e.to) : `${placeLine(e.from)} → ${placeLine(e.to)}`;
  const inc = e.incident;
  return (
    <div style={row}>{date}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <TypePill ty={e.type} />
          <button type="button" onClick={() => onOpenVoucher(e.id)}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12, fontWeight: 700, color: T.ind, fontFamily: "inherit" }}>{e.voucher_no}</button>
          <StatusPill s={e.status} />
        </div>
        <div style={line}>{route}</div>
        <div style={line}>
          <b>{fmtN(e.status === "accepted" && e.accepted_qty != null ? e.accepted_qty : e.qty)} {unit || ""}</b>
          {logLines(e) && <span style={{ color: T.t3 }}> — {logLines(e)}</span>}
        </div>
        {inc && (inc.reason || inc.note) && (
          <div style={line}>{[inc.reason && t("assets.inc_reason_" + inc.reason), inc.note].filter(Boolean).join(" · ")}</div>
        )}
        {e.repair_cost != null && <div style={line}>{t("assets.log_repair_cost_x", { amt: rupee(e.repair_cost) })}</div>}
        {e.remarks && <div style={muted}>{e.remarks}</div>}
        {e.reject_reason && <div style={{ ...muted, color: T.red }}>{e.reject_reason}</div>}
        <div style={muted}>{[e.created_by_name && t("assets.log_by_x", { name: e.created_by_name }), logWho(e),
          e.expected_return_date && e.status !== "cancelled" && t("assets.log_return_by", { date: fmtD(e.expected_return_date) })].filter(Boolean).join(" · ")}</div>
      </div>
    </div>
  );
}

function ItemLog({ id, unit, version, onOpenVoucher }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [xlsErr, setXlsErr] = useState("");
  useEffect(() => {
    let alive = true;
    setData(null); setErr("");
    api.get(`/assets/items/${id}/log?` + qs({ from, to })).then((r) => {
      if (!alive) return;
      if (r && r.success) setData(r.data);
      else { setData({ events: [], periods: [] }); setErr((r && r.message) || t("assets.log_load_failed")); }
    }).catch(() => { if (alive) { setData({ events: [], periods: [] }); setErr(t("assets.log_load_failed")); } });
    return () => { alive = false; };
  }, [id, from, to, version]);
  const doExport = async () => {
    setXlsErr("");
    try { saveBlob(await fetchBlob(`/assets/items/${id}/log/export?` + qs({ from, to }), t("assets.export_failed")), `asset-log-${id}.xlsx`); }
    catch (e) { setXlsErr(e.message || t("assets.export_failed")); }
  };
  const lastDays = (n) => { setFrom(new Date(Date.now() - n * 864e5).toLocaleDateString("en-CA")); setTo(""); };
  const periods = (data && data.periods) || [];
  const events = (data && data.events) || [];
  const pc = "1.7fr 90px 1.3fr 50px 1.2fr";
  return (
    <>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 6 }}>
        <Field label={t("assets.log_from")}><input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} style={{ ...inp, width: 150 }} /></Field>
        <Field label={t("assets.log_to")}><input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={{ ...inp, width: 150 }} /></Field>
        <Btn size="sm" ghost onClick={() => lastDays(30)}>{t("assets.log_last_30")}</Btn>
        <Btn size="sm" ghost onClick={() => lastDays(90)}>{t("assets.log_last_90")}</Btn>
        <Btn size="sm" ghost onClick={() => { setFrom(""); setTo(""); }}>{t("assets.log_all")}</Btn>
        <span style={{ flex: 1 }} />
        <Btn size="sm" ghost onClick={doExport}>{t("assets.log_excel")}</Btn>
      </div>
      <div style={{ fontSize: 10.5, color: T.t4, marginBottom: 10 }}>{t("assets.log_hint")}</div>
      <ErrBox>{xlsErr || err}</ErrBox>
      {data == null && <Spinner />}
      {data && (
        <>
          <Panel title={t("assets.log_periods_title")} style={{ marginBottom: 14 }}>
            {periods.length === 0 ? <Empty>{t("assets.log_periods_empty")}</Empty> : (
              <Scroll minWidth={660}>
                <Row head cols={pc}><span>{t("assets.log_where")}</span><span>{t("assets.qty")}</span><span>{t("assets.log_when")}</span><span>{t("assets.log_days")}</span><span>{t("assets.voucher")}</span></Row>
                {periods.map((p, i) => {
                  const pl = logPlace(p.place);
                  const [c, bg] = LOG_TONE[p.place.kind] || LOG_TONE.store;
                  return (
                    <Row key={i} cols={pc}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}>
                          <span style={{ flexShrink: 0 }}><Pill label={logKindLabel(p.place.kind)} c={c} bg={bg} /></span>
                          <span style={{ fontWeight: 600, color: T.t1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pl.main}</span>
                        </div>
                        {pl.sub && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>{pl.sub}</div>}
                      </div>
                      <span style={{ fontWeight: 700 }}>{fmtN(p.qty)} <span style={{ fontSize: 10.5, color: T.t4, fontWeight: 400 }}>{unit || ""}</span></span>
                      <span style={{ fontSize: 11.5 }}>{fmtD(p.in_date)} → {p.out_date ? fmtD(p.out_date) : <b style={{ color: T.grn }}>{t("assets.log_till_now")}</b>}</span>
                      <span style={{ fontSize: 11.5, color: T.t3 }}>{p.days == null ? "—" : p.days}</span>
                      <span style={{ fontSize: 10.5, color: T.t4 }}>{[p.in_voucher_no, p.out_voucher_no].filter(Boolean).join(" → ")}</span>
                    </Row>
                  );
                })}
              </Scroll>
            )}
          </Panel>
          <Panel title={t("assets.log_events_title", { n: events.length })}>
            {events.length === 0 ? <Empty>{t("assets.log_events_empty")}</Empty>
              : events.map((e) => <LogEvent key={e.kind + ":" + e.id} e={e} unit={unit} onOpenVoucher={onOpenVoucher} />)}
          </Panel>
        </>
      )}
    </>
  );
}

// ════════════════════════════════════════════════════════════════
// "Material me badlo" (TASK-29, 10 Dec 2026) — galti se material Asset ban kar
// chadha. Store me naam / unit / Rack + wajah → request; Admin manzoori par
// server (utils/itemTypeChange.js) store me pada poora qty Store material bana
// deta hai aur asset hat jaata hai. Ulta ("Asset me badlo") WarehouseModule ke
// material drawer me — apna alag code. zIndex Drawer (9998) ke upar.
// ════════════════════════════════════════════════════════════════
const ITC_REASON_MIN = 5;
// Item ki khuli request + pichhla faisla; ver badle to dobara.
function useAssetTypeChange(id, ver) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    api.get(`/assets/items/${id}/type-change`).catch(() => null).then((r) => { if (alive) setData(r && r.success ? r.data : null); });
    return () => { alive = false; };
  }, [id, ver]);
  return data;
}
// Khuli request ya taaza faisla (ruka / namanzoor) — patti; kuch na ho to null.
const hasAssetTypeChangeNote = (data) => !!data && (!!data.pending || ["failed", "rejected"].includes(((data.history || [])[0] || {}).status));
export function AssetTypeChangeNote({ data }) {
  if (!hasAssetTypeChangeNote(data)) return null;
  const box = (bg, c, b, children) => (
    <div style={{ fontSize: 11.5, lineHeight: 1.5, color: c, background: bg, border: `1px solid ${b}`, borderRadius: 8, padding: "7px 10px", margin: "8px 0" }}>{children}</div>
  );
  const p = data.pending;
  if (p) {
    return box(T.ambL, "#92400E", T.b1, <>
      <div style={{ fontWeight: 700 }}>{t("itc.pending", { no: "ITC-" + p.id, by: p.requested_by_name || "—" })}</div>
      {p.reason ? <div>{t("itc.pending_reason", { reason: p.reason })}</div> : null}
    </>);
  }
  const last = data.history[0];
  if (last.status === "failed") return box(T.redL, T.red, T.redL, t("itc.last_failed", { note: last.result_note || "—" }));
  return box(T.surfaceB, T.t3, T.b1, t("itc.last_rejected", { note: last.result_note || "—" }));
}
// item = { id, name, spec, unit, in_store_qty }
export function AssetTypeChangeModal({ item, onClose, onDone }) {
  const [name, setName] = useState([item.name, item.spec].filter(Boolean).join(" "));
  const [unit, setUnit] = useState(item.unit || "");
  const [loc, setLoc] = useState("");
  const qty = item.in_store_qty, label = [item.name, item.spec].filter(Boolean).join(" ");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  const send = async () => {
    if (busy) return;
    setErr("");
    if (!name.trim()) { setErr(t("itc.err_name")); return; }
    if (reason.trim().length < ITC_REASON_MIN) { setErr(t("itc.err_reason", { n: ITC_REASON_MIN })); return; }
    setBusy(true);
    const r = await api.post(`/assets/items/${item.id}/type-change`, { name: name.trim(), unit: unit.trim() || undefined, location: loc.trim() || undefined, reason: reason.trim() }).catch(() => null);
    setBusy(false);
    if (r && r.success) setDone(r.message || t("itc.sent"));
    else setErr((r && r.message) || t("itc.fail"));
  };
  const close = () => { if (busy) return; if (done && onDone) onDone(); if (onClose) onClose(); };
  const inp = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 7, border: `1.5px solid ${T.b1}`, fontSize: 12.5, outline: "none", fontFamily: "inherit" };
  const lbl = { fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", margin: "10px 0 4px" };
  const btnS = (bg, c, b) => ({ padding: "8px 16px", borderRadius: 7, border: b ? `1px solid ${b}` : "none", background: bg, color: c, fontSize: 12.5, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1 });
  return (
    <>
      <div onClick={close} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 10000 }}/>
      <div role="dialog" aria-label={t("itc.title_a2m")} style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "min(460px,94vw)", maxHeight: "90vh", overflowY: "auto",
        background: T.surface, borderRadius: 12, zIndex: 10001, boxShadow: "0 20px 50px rgba(0,0,0,0.25)", fontFamily: "'Segoe UI',system-ui,sans-serif" }}>
        <div style={{ padding: "14px 18px", borderBottom: `1px solid ${T.b1}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: T.t1 }}>{t("itc.title_a2m")}</div>
            <div style={{ fontSize: 11, color: T.t3, marginTop: 2 }}>{label}</div>
          </div>
          <button onClick={close} aria-label={t("itc.close")} style={{ border: "none", background: "none", fontSize: 18, color: T.t3, cursor: "pointer" }}>×</button>
        </div>
        <div style={{ padding: "12px 18px 16px" }}>
          {done ? (
            <div style={{ fontSize: 12.5, fontWeight: 600, color: T.grn, padding: "10px 0", lineHeight: 1.5 }}>{done}</div>
          ) : (<>
            <div style={{ fontSize: 11.5, color: T.t3, lineHeight: 1.5 }}>{t("itc.what_a2m")}</div>
            <div style={lbl}>{t("itc.moves_label")}</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: T.t1 }}>{Number(qty || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 })} <span style={{ fontSize: 11, fontWeight: 500, color: T.t3 }}>{item.unit || ""}</span></div>
            <div style={lbl}>{t("itc.mat_name")}</div>
            <input value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} maxLength={200} style={inp}/>
            <div style={{ fontSize: 10.5, color: T.t4, marginTop: 3 }}>{t("itc.mat_name_hint")}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><div style={lbl}>{t("itc.unit")}</div>
                <input value={unit} onChange={(e) => { setUnit(e.target.value); setErr(""); }} maxLength={30} style={inp}/></div>
              <div><div style={lbl}>{t("itc.location")}</div>
                <input value={loc} onChange={(e) => setLoc(e.target.value)} maxLength={100} style={inp}/></div>
            </div>
            <div style={lbl}>{t("itc.reason")}</div>
            <textarea value={reason} onChange={(e) => { setReason(e.target.value); setErr(""); }} maxLength={500}
              placeholder={t("itc.reason_ph_a2m")} style={{ ...inp, minHeight: 64, resize: "vertical" }}/>
            <div style={{ fontSize: 11.5, color: "#92400E", background: T.ambL, borderRadius: 7, padding: "7px 10px", marginTop: 10, lineHeight: 1.45 }}>{t("itc.note_approval")}</div>
            {err ? <div role="alert" style={{ fontSize: 11.5, color: T.red, background: T.redL, borderRadius: 7, padding: "7px 10px", marginTop: 8, lineHeight: 1.45 }}>{err}</div> : null}
          </>)}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
            {done ? <button onClick={close} style={btnS(T.blu, "white")}>{t("itc.close")}</button> : (<>
              <button onClick={close} style={btnS("white", T.t2, T.b2)}>{t("itc.cancel")}</button>
              <button onClick={send} disabled={busy} style={btnS(T.blu, "white")}>{busy ? t("itc.sending") : t("itc.send")}</button>
            </>)}
          </div>
        </div>
      </div>
    </>
  );
}

function ItemDrawer({ item, cats, canEdit, canDelete, canTypeChange, onClose, onChanged, onOpenVoucher }) {
  const toast = useToast();
  // "Material me badlo" (TASK-29) — galti se material asset ban kar chadha; request + Admin manzoori.
  const [tcOpen, setTcOpen] = useState(false);
  const [tcVer, setTcVer] = useState(0);
  const tcOk = !!canTypeChange && !!item && item.tracking_mode !== "serialized" && !(item.is_active != null && !Number(item.is_active));
  const tc = useAssetTypeChange(tcOk ? item.id : null, tcVer);
  const [tab, setTab] = useState("details");
  const [editing, setEditing] = useState(false);
  // Hatana (soft delete, 9 Oct 2026): sirf Assets ke Delete tick wale ko, wajah
  // ke saath. Server rokta hai agar saamaan store ke bahar ho / voucher pending
  // ho / ginti khuli ho — wahi message yahan dikhta hai.
  const [deleting, setDeleting] = useState(false);
  const [delReason, setDelReason] = useState("");
  const [f, setF] = useState({});
  const [reason, setReason] = useState("");
  const reasonRef = useRef(null);
  const [holdings, setHoldings] = useState(null);
  // History tab ka poora log (ItemLog) — badlav save hote hi dobara aaye.
  const [logVersion, setLogVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = item && item.id;

  // Tab aur edit sirf item badalne par reset ho — background refresh (voucher
  // accept ke baad list dobara aayi) par aadmi History se Details par na gire,
  // aur aadha bhara edit na mite.
  useEffect(() => { setTab("details"); setEditing(false); setDeleting(false); setDelReason(""); }, [id]);
  useEffect(() => {
    if (!item || editing) return;
    setError("");
    setF(itemForm(item));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setHoldings(null);
    api.get(`/assets/items/${id}/holdings`).catch(() => null).then((h) => {
      if (alive) setHoldings(h && h.success ? h.data || [] : []);
    });
    return () => { alive = false; };
  }, [id]);

  if (!item) return null;
  const removed = item.is_active != null && !Number(item.is_active);
  const upd = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const startEdit = () => { setF(itemForm(item)); setReason(""); setError(""); setEditing(true); };
  const cancelEdit = () => { setF(itemForm(item)); setReason(""); setError(""); setEditing(false); };

  const save = async () => {
    setError("");
    if (!String(f.name || "").trim()) { setError(t("assets.err_name_required")); return; }
    // Kuch badla hi nahi to wajah kyon maangein — bas edit band.
    if (JSON.stringify(itemForm(item)) === JSON.stringify(f)) { toast.success(t("assets.edit_no_change")); cancelEdit(); return; }
    if (!reason.trim()) {
      setError(t("assets.edit_reason_required"));
      // Wajah ka khaana form ke bilkul neeche hai — wahin cursor (scroll ErrBox sambhalta hai, dono dikhte hain)
      setTimeout(() => { if (reasonRef.current) reasonRef.current.focus({ preventScroll: true }); }, 0);
      return;
    }
    setBusy(true);
    const r = await api.put(`/assets/items/${id}`, {
      name: f.name.trim(), spec: f.spec, unit: f.unit || null, category_id: f.category_id || null,
      purchase_date: f.purchase_date || null, purchase_cost: f.purchase_cost === "" ? null : Number(f.purchase_cost),
      vendor_name: f.vendor_name, reason: reason.trim(),
    });
    setBusy(false);
    if (r && r.success) {
      toast.success(r.message || t("assets.saved"));
      setEditing(false); setReason("");
      setLogVersion((v) => v + 1); onChanged();
    } else setError((r && r.message) || t("assets.save_failed"));
  };

  const startDelete = () => { setTab("details"); setEditing(false); setDelReason(""); setError(""); setDeleting(true); };
  const doDelete = async () => {
    setError("");
    if (delReason.trim().length < 3) { setError(t("assets.item_del_reason_short")); return; }
    setBusy(true);
    const r = await api.del(`/assets/items/${id}`, { reason: delReason.trim() });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); setDeleting(false); onChanged(); onClose(); }
    else setError((r && r.message) || t("assets.action_failed"));
  };
  const doRestore = async () => {
    setError("");
    const ask = window.confirmAsync || ((m) => Promise.resolve(window.confirm(m)));
    if (!(await ask(t("assets.item_restore_confirm")))) return;
    setBusy(true);
    const r = await api.post(`/assets/items/${id}/restore`, {});
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); onChanged(); onClose(); }
    else setError((r && r.message) || t("assets.action_failed"));
  };

  const TABS = [
    { id: "details", l: t("assets.item_tab_details") },
    { id: "where", l: t("assets.item_tab_where") },
    { id: "history", l: t("assets.item_tab_history") },
  ];

  return (
    <Drawer open onClose={onClose} width={680}
      title={[item.code, item.name].filter(Boolean).join(" · ")}
      sub={[item.spec, item.category, trackLabel(item.tracking_mode)].filter(Boolean).join(" · ")}
      head={item.tracking_mode === "serialized" ? <Pill label={itemStatusLabel(item.status)} c={T.ind} bg={T.indL} /> : null}
      footer={tab === "details" && deleting
        ? <><Btn ghost onClick={() => { setDeleting(false); setError(""); }} disabled={busy}>{t("assets.cancel")}</Btn>
            <Btn c={T.red} onClick={doDelete} disabled={busy}>{busy ? t("assets.saving") : t("assets.item_del_confirm")}</Btn></>
        : tab === "details" && editing
        ? <><Btn ghost onClick={cancelEdit} disabled={busy}>{t("assets.cancel")}</Btn><Btn onClick={save} disabled={busy}>{busy ? t("assets.saving") : t("assets.save")}</Btn></>
        : removed
          ? <><Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
              {canDelete && <Btn onClick={doRestore} disabled={busy}>{busy ? t("assets.saving") : t("assets.item_restore_btn")}</Btn>}</>
        : tab === "details" && (canEdit || canDelete)
          ? <><Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
              {canDelete && <Btn ghost onClick={startDelete} style={{ color: T.red }}>{t("assets.item_del_btn")}</Btn>}
              {tcOk && !(tc && tc.pending) && <Btn ghost onClick={() => setTcOpen(true)}>{t("itc.btn_a2m")}</Btn>}
              {canEdit && <Btn onClick={startEdit}>{t("assets.edit_item")}</Btn>}</>
          : <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>}>
      {removed && (
        <Notice tone="warn">{t("assets.item_deleted_notice", {
          by: item.deleted_by_name || "—", date: item.deleted_at ? fmtD(item.deleted_at) : "—", reason: item.delete_reason || "—" })}</Notice>
      )}
      {removed && error && <ErrBox>{error}</ErrBox>}
      {tcOk && <AssetTypeChangeNote data={tc} />}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, padding: "10px 12px", background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, marginBottom: 14 }}>
        <KV k={t("assets.total")} v={fmtN(item.total_qty)} />
        <KV k={t("assets.in_store")} v={fmtN(item.in_store_qty)} />
        <KV k={t("assets.deployed")} v={fmtN(item.deployed_qty)} />
        <KV k={t("assets.damaged")} v={fmtN(item.damaged_qty)} />
        {N(item.loss_pending_qty) > 0 && <KV k={t("assets.loss_pending_kv")} v={<span style={{ color: T.amb }}>{fmtN(item.loss_pending_qty)}</span>} />}
      </div>
      <SubTabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === "details" && deleting && (
        <div>
          <Notice tone="warn">{t("assets.item_del_notice")}</Notice>
          <Field label={t("assets.item_del_reason")} hint={t("assets.item_del_reason_hint")}>
            <textarea value={delReason} onChange={(e) => setDelReason(e.target.value)} maxLength={300}
              style={{ ...inp, minHeight: 64, resize: "vertical" }} placeholder={t("assets.item_del_reason_ph")} />
          </Field>
          <ErrBox>{error}</ErrBox>
        </div>
      )}

      {tab === "details" && !editing && !deleting && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <ViewBox label={t("assets.item_name")} v={item.name} span={2} />
          <ViewBox label={t("assets.spec")} v={item.spec} />
          <ViewBox label={t("assets.unit")} v={item.unit} />
          <ViewBox label={t("assets.category")} v={item.category} />
          <ViewBox label={t("assets.tracking")} v={trackLabel(item.tracking_mode)} />
          <ViewBox label={t("assets.purchase_date")} v={item.purchase_date ? fmtD(item.purchase_date) : ""} />
          <ViewBox label={t("assets.purchase_cost")} v={item.purchase_cost != null && item.purchase_cost !== "" ? "₹" + fmtN(item.purchase_cost) : ""} />
          <ViewBox label={t("assets.vendor")} v={item.vendor_name} span={2} />
          <ViewBox label={t("assets.notes")} v={item.notes} span={2} />
          {item.photo_url && (
            <Field label={t("assets.photo")} span={2}>
              <a href={item.photo_url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: T.ind, fontWeight: 700 }}>{t("assets.photo_view")}</a>
            </Field>
          )}
          {!canEdit && !removed && <div style={{ gridColumn: "span 2", fontSize: 11, color: T.t4 }}>{t("assets.edit_no_access")}</div>}
        </div>
      )}

      {tab === "details" && editing && (
        // Ek screen, bina scroll (16 Oct 2026): 3-3 khaane ek line me. Item ka Notes yahan nahi —
        // Add me bharta hai aur Details me dikhta hai; edit me sirf "Badlav ki wajah" (History ke liye).
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
          <div style={{ gridColumn: "span 3" }}><Notice>{t("assets.edit_notice")}</Notice></div>
          <Field label={t("assets.item_name")} span={3}>
            <input value={f.name || ""} onChange={(e) => upd("name", e.target.value)} style={inp} />
          </Field>
          <Field label={t("assets.spec")}>
            <input value={f.spec || ""} onChange={(e) => upd("spec", e.target.value)} style={inp} />
          </Field>
          <Field label={t("assets.unit")}>
            <UnitSelect value={f.unit} onChange={(v) => upd("unit", v)} style={inp} />
          </Field>
          <Field label={t("assets.category")}>
            <PickSelect value={f.category_id || ""} onChange={(e) => upd("category_id", e.target.value)} style={inp}>
              <option value="">—</option>
              {(cats || []).map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </PickSelect>
          </Field>
          <Field label={t("assets.tracking")}>
            <input value={trackLabel(item.tracking_mode)} readOnly style={{ ...inp, background: T.surfaceB, color: T.t3 }} />
          </Field>
          <Field label={t("assets.purchase_date")}>
            <input type="date" value={f.purchase_date || ""} onChange={(e) => upd("purchase_date", e.target.value)} style={inp} />
          </Field>
          <Field label={t("assets.purchase_cost")}>
            <input value={f.purchase_cost || ""} inputMode="decimal" onChange={(e) => upd("purchase_cost", e.target.value.replace(/[^0-9.]/g, ""))} style={inp} />
          </Field>
          <Field label={t("assets.vendor")} span={3}>
            <input value={f.vendor_name || ""} onChange={(e) => upd("vendor_name", e.target.value)} style={inp} />
          </Field>
          <Field label={t("assets.edit_reason")} span={3} hint={t("assets.edit_reason_hint")}>
            <textarea ref={reasonRef} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500}
              style={{ ...inp, minHeight: 48, resize: "none", ...(error === t("assets.edit_reason_required") && !reason.trim() ? { borderColor: T.red } : {}) }} placeholder={t("assets.edit_reason_ph")} />
          </Field>
          <div style={{ gridColumn: "span 3" }}><ErrBox>{error}</ErrBox></div>
        </div>
      )}

      {tab === "where" && (
        <Panel>
          {holdings == null && <Spinner />}
          {holdings && holdings.length === 0 && <Empty>{t("assets.item_where_empty")}</Empty>}
          {holdings && holdings.length > 0 && (
            <>
              <Row head cols="1.3fr 1.1fr 1.1fr 60px 70px 80px 90px"><span>{t("assets.where")}</span><span>{t("assets.holder")}</span><span>{t("assets.custodian")}</span><span>{t("assets.good")}</span><span>{t("assets.damaged")}</span><span>{t("assets.since")}</span><span>{t("assets.rent")}</span></Row>
              {holdings.map((h) => (
                <Row key={h.id} cols="1.3fr 1.1fr 1.1fr 60px 70px 80px 90px">
                  <div><div style={{ fontWeight: 600, color: T.t1 }}>{holdingWhere(h)}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{h.warehouse_id ? t("assets.warehouse") : h.holder_type === "repair" ? t("assets.repair_vendor") : t("assets.site")}</div></div>
                  <span>{h.warehouse_id ? t("assets.holder_store") : h.holder_type === "repair" ? holderLabel(h.holder_type) : `${h.holder_name || "—"} · ${holderLabel(h.holder_type)}`}</span>
                  <span>{h.custodian_name || "—"}</span>
                  <span style={{ fontWeight: 600 }}>{fmtN(h.qty_good)}</span>
                  <span style={{ color: N(h.qty_damaged) ? T.amb : T.t4 }}>{fmtN(h.qty_damaged)}</span>
                  <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(h.since_date)}</span>
                  <span style={{ fontSize: 11.5 }}>{h.warehouse_id ? "—" : rentText(h)}</span>
                </Row>
              ))}
            </>
          )}
        </Panel>
      )}

      {/* Poora log — kab kiske paas tha + har ghatna, tareekh ke filter ke saath (17 Oct 2026). */}
      {tab === "history" && <ItemLog id={id} unit={item.unit} version={logVersion} onOpenVoucher={onOpenVoucher} />}
      {/* Drawer (zIndex 9998) ke upar; request gayi to drawer me "pending" — asset Admin manzoori par hi badlega */}
      {tcOpen && <AssetTypeChangeModal item={{ id: item.id, name: item.name, spec: item.spec, unit: item.unit, in_store_qty: item.in_store_qty }}
        onClose={() => setTcOpen(false)} onDone={() => setTcVer((v) => v + 1)} />}
    </Drawer>
  );
}

// ── CATEGORIES ────────────────────────────────────────────────────
function CategoriesModal({ open, cats, onClose, onChanged }) {
  const toast = useToast();
  const [add, setAdd] = useState({ name: "", tracking_mode: "bulk", default_unit: "Nos" });
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (open) { setEdit(null); setError(""); setAdd({ name: "", tracking_mode: "bulk", default_unit: "Nos" }); } }, [open]);

  const create = async () => {
    setError("");
    if (!add.name.trim()) { setError(t("assets.err_name_required")); return; }
    setBusy(true);
    const r = await api.post("/assets/categories", { name: add.name.trim(), tracking_mode: add.tracking_mode, default_unit: add.default_unit || "Nos" });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); setAdd({ name: "", tracking_mode: "bulk", default_unit: "Nos" }); onChanged(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };
  const saveEdit = async () => {
    if (!edit) return;
    setError("");
    if (!String(edit.name || "").trim()) { setError(t("assets.err_name_required")); return; }
    setBusy(true);
    const r = await api.put(`/assets/categories/${edit.id}`, { name: edit.name.trim(), tracking_mode: edit.tracking_mode, default_unit: edit.default_unit || "Nos" });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); setEdit(null); onChanged(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };
  const deactivate = async (c) => {
    if (!window.confirm(t("assets.cat_remove_confirm", { name: c.name }))) return;
    const r = await api.put(`/assets/categories/${c.id}`, { is_active: false });
    if (r && r.success) { toast.success(r.message || t("assets.saved")); onChanged(); }
    else toast.error((r && r.message) || t("assets.save_failed"));
  };

  return (
    <Modal open={open} onClose={onClose} width={640} title={t("assets.cats_title")} sub={t("assets.cats_sub")}
      footer={<Btn ghost onClick={onClose}>{t("assets.close")}</Btn>}>
      <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 80px auto", gap: 8, alignItems: "end", marginBottom: 14 }}>
        <Field label={t("assets.cat_name")}><input value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} style={inp} placeholder={t("assets.cat_name_ph")} /></Field>
        <Field label={t("assets.tracking")}>
          <PickSelect value={add.tracking_mode} onChange={(e) => setAdd({ ...add, tracking_mode: e.target.value })} style={inp}>
            <option value="bulk">{t("assets.tracking_bulk")}</option>
            <option value="serialized">{t("assets.tracking_serialized")}</option>
          </PickSelect>
        </Field>
        <Field label={t("assets.unit")}><UnitSelect value={add.default_unit} onChange={(v) => setAdd({ ...add, default_unit: v })} style={inp} /></Field>
        <Btn icon={IcAdd} onClick={create} disabled={busy}>{t("assets.add")}</Btn>
      </div>
      <Panel>
        {(cats || []).length === 0 && <Empty>{t("assets.cats_empty")}</Empty>}
        {(cats || []).map((c) => (
          edit && edit.id === c.id ? (
            <Row key={c.id} cols="1.6fr 1fr 80px auto">
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} style={inpSm} />
              <PickSelect value={edit.tracking_mode} onChange={(e) => setEdit({ ...edit, tracking_mode: e.target.value })} style={inpSm}>
                <option value="bulk">{t("assets.tracking_bulk")}</option>
                <option value="serialized">{t("assets.tracking_serialized")}</option>
              </PickSelect>
              <UnitSelect value={edit.default_unit || ""} onChange={(v) => setEdit({ ...edit, default_unit: v })} style={inpSm} />
              <div style={{ display: "flex", gap: 5 }}>
                <Btn size="sm" onClick={saveEdit} disabled={busy}>{t("assets.save")}</Btn>
                <Btn size="sm" ghost onClick={() => setEdit(null)}>{t("assets.cancel")}</Btn>
              </div>
            </Row>
          ) : (
            <Row key={c.id} cols="1.6fr 1fr 80px auto">
              <span style={{ fontWeight: 600, color: T.t1 }}>{c.name}</span>
              <span><Pill label={trackLabel(c.tracking_mode)} c={c.tracking_mode === "serialized" ? T.ind : T.t3} bg={c.tracking_mode === "serialized" ? T.indL : T.sltL} /></span>
              <span style={{ color: T.t3 }}>{c.default_unit || "—"}</span>
              <div style={{ display: "flex", gap: 5 }}>
                <Btn size="sm" ghost onClick={() => setEdit({ id: c.id, name: c.name, tracking_mode: c.tracking_mode, default_unit: c.default_unit })}>{t("assets.edit")}</Btn>
                <Btn size="sm" ghost onClick={() => deactivate(c)} title={t("assets.cat_remove_title")}><IcTrash size={12} color={T.red} /></Btn>
              </div>
            </Row>
          )
        ))}
      </Panel>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// ── WAREHOUSE ASSET INCHARGE ──────────────────────────────────────
function InchargesModal({ open, meta, users, onClose, onChanged }) {
  const toast = useToast();
  const [pick, setPick] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setPick({}); }, [open]);

  const add = async (wid) => {
    const uid = pick[wid];
    if (!uid) { toast.warning(t("assets.select_user_first")); return; }
    setBusy(true);
    const r = await api.post("/assets/incharges", { warehouse_id: wid, user_id: Number(uid) });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); setPick((p) => ({ ...p, [wid]: "" })); onChanged(); }
    else toast.error((r && r.message) || t("assets.save_failed"));
  };
  const remove = async (row) => {
    if (!window.confirm(t("assets.incharge_remove_confirm", { name: row.user_name }))) return;
    setBusy(true);
    const r = await api.del(`/assets/incharges/${row.id}`);
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); onChanged(); }
    else toast.error((r && r.message) || t("assets.save_failed"));
  };

  const list = (meta && meta.incharges) || [];
  return (
    <Modal open={open} onClose={onClose} width={640} title={t("assets.incharge_title")} sub={t("assets.incharge_sub")}
      footer={<Btn ghost onClick={onClose}>{t("assets.close")}</Btn>}>
      <Notice>{t("assets.incharge_hint")}</Notice>
      {((meta && meta.warehouses) || []).map((w) => {
        const mine = list.filter((i) => i.warehouse_id === w.id);
        return (
          <Panel key={w.id} style={{ marginBottom: 12 }}
            title={w.name}
            action={<span style={{ fontSize: 11, color: T.t3 }}>{t("assets.storekeeper")}: <b>{w.incharge_name || "—"}</b></span>}>
            {mine.length === 0 && <div style={{ padding: "10px 14px", fontSize: 11.5, color: T.t4 }}>{t("assets.incharge_none")}</div>}
            {mine.map((i) => (
              <Row key={i.id} cols="1fr 120px auto">
                <span style={{ fontWeight: 600, color: T.t1 }}>{i.user_name}</span>
                <span style={{ color: T.t3, fontSize: 11.5 }}>{i.phone || ""}</span>
                <Btn size="sm" ghost onClick={() => remove(i)} disabled={busy}>{t("assets.remove")}</Btn>
              </Row>
            ))}
            <div style={{ display: "flex", gap: 8, padding: "10px 14px", alignItems: "center" }}>
              <div style={{ flex: 1 }}>
                <SearchSelect value={pick[w.id] || ""} onChange={(k) => setPick((p) => ({ ...p, [w.id]: k }))} accent={T.ind} compact
                  options={(users || []).filter((u) => !mine.some((m) => m.user_id === u.id)).map((u) => ({ id: u.id, name: u.name + (u.role ? ` · ${u.role}` : "") }))}
                  placeholder={t("assets.select_user")} />
              </div>
              <Btn size="sm" icon={IcAdd} onClick={() => add(w.id)} disabled={busy}>{t("assets.add")}</Btn>
            </div>
          </Panel>
        );
      })}
    </Modal>
  );
}

// ── OPENING STOCK IMPORT ──────────────────────────────────────────
// Teen kadam: file select → preview (galat rows yahin theek karo) → ho gaya.
// Pehli jaanch Excel file par hoti hai (server padhta hai). Uske baad har
// "Dobara check karo" aur aakhri import /assets/import/opening/rows par jaate
// hain — wahi rows jo screen par hain, badlav ke saath — taaki ek galti ke liye
// Excel dobara na banani pade. Server har baar poori jaanch khud karta hai;
// yahan ki jaanch sirf dikhane ki hai.
//
// Sudhaar wali screen ab sabhi import ki ek hi hai (components/ImportFix.js).
// Assets sirf apni cheezein deta hai: Excel ke column jaise box, table me
// Qty/Kahan/Kiske paas, aur example row wala shortcut.
// Value wahi rehti hai jo template ki list me hai (server unhi ko pehchanta
// hai) — sirf dikhaya bhasha me jaata hai.
const IMP_ENUMS = {
  tracking: [["Bulk", () => t("assets.tracking_bulk")], ["Serialized", () => t("assets.tracking_serialized")]],
  loc_type: [["Warehouse", () => t("assets.warehouse")], ["Site", () => t("assets.site")]],
  holder_type: [["Store", () => t("assets.holder_store")], ["User", () => t("assets.holder_user")], ["Worker", () => t("assets.holder_worker")], ["Subcon", () => t("assets.holder_subcon")]],
  condition: [["Good", () => t("assets.cond_good")], ["Damaged", () => t("assets.cond_damaged")]],
  charge_mode: [["Free", () => t("assets.charge_free")], ["Rent", () => t("assets.charge_rent")]],
  rent_basis: [["Day", () => t("assets.per_day")], ["Month", () => t("assets.per_month")]],
};
// Warehouse ki row me holder/charge ka koi matlab nahi (server Store maan leta
// hai) — wo box tabhi dikhte hain jab site ho, ya unhi par galti ho.
const impSite = (v) => impNorm(v.loc_type) === "site";
const impExt = (v) => impSite(v) && ["worker", "subcon"].includes(impNorm(v.holder_type));
const impRent = (v) => impExt(v) && impNorm(v.charge_mode) === "rent";
const impEnumOpts = (k) => () => IMP_ENUMS[k].map(([val]) => val);
const impEnumLabel = (k) => (val) => {
  const hit = IMP_ENUMS[k].find(([x]) => impNorm(x) === impNorm(val));
  return hit ? hit[1]() : val;
};
// Box ka label Excel ke column ka naam hi hai — user ko apni file me wahi
// dhoondhna hota hai. Qty ya item ka naam har row ka apna hota hai, is liye
// un par "sab rows me lagao" wala button kabhi nahi (same).
const assetImportFields = () => {
  const F = (key, extra) => ({ key, col: t("assets.xl_" + key), ...(extra || {}) });
  const pick = (key, extra) => F(key, { type: "select", options: impEnumOpts(key), optionLabel: impEnumLabel(key), same: true, ...(extra || {}) });
  return [
    F("name"),
    F("spec"),
    F("category", { type: "list", options: (L) => L.categories || [], same: true }),
    pick("tracking"),
    F("qty", { type: "number" }),
    F("unit", { type: "list", options: () => UNITS, same: true }),
    F("code", { clearable: true, showIf: (v) => impNorm(v.tracking) === "serialized" || String(v.code || "").trim() !== "" }),
    pick("condition"),
    pick("loc_type"),
    F("loc_name", { type: "select", same: true,
      options: (L, v) => (impNorm(v.loc_type) === "warehouse" ? L.warehouses : impSite(v) ? L.projects : [...(L.warehouses || []), ...(L.projects || [])]) || [] }),
    pick("holder_type", { showIf: impSite }),
    F("holder_name", { type: "select", same: true, showIf: impSite,
      options: (L, v) => ({ user: L.users, worker: L.workers, subcon: L.subcons }[impNorm(v.holder_type)] || []) }),
    F("custodian", { type: "select", same: true, showIf: impExt, options: (L) => L.users || [] }),
    pick("charge_mode", { showIf: impExt }),
    F("rent_rate", { type: "number", showIf: impRent }),
    pick("rent_basis", { showIf: impRent }),
    F("purchase_date", { type: "date" }),
    F("purchase_cost", { type: "number" }),
    F("vendor"),
    F("remarks", { wide: true }),
  ];
};
// Jagah ka type badla to purana naam/holder us type ka nahi rehta.
const assetImportAdjust = (raw, k, value, L) => {
  if (k === "loc_type") {
    const lt = impNorm(value);
    const pool = lt === "warehouse" ? L.warehouses : lt === "site" ? L.projects : null;
    if (pool && !pool.some((n) => impNorm(n) === impNorm(raw.loc_name))) raw.loc_name = "";
    if (lt === "warehouse") raw.holder_type = "Store";
    else if (impNorm(raw.holder_type) === "store") raw.holder_type = "";
  }
  if (k === "holder_type") {
    const pool = { user: L.users, worker: L.workers, subcon: L.subcons }[impNorm(value)];
    if (!pool || !pool.some((n) => impNorm(n) === impNorm(raw.holder_name))) raw.holder_name = "";
  }
  return raw;
};

function ImportModal({ open, onClose, onDone }) {
  const [step, setStep] = useState(1);
  const [fileName, setFileName] = useState("");
  const [b64, setB64] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fx = useImportFix();
  useEffect(() => {
    if (open) { setStep(1); setFileName(""); setB64(""); setResult(null); setError(""); fx.reset(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const template = async () => {
    setError("");
    try {
      saveBlob(await fetchBlob("/assets/import/template", t("assets.template_failed")), "asset-opening-stock-template.xlsx");
    } catch (e) { setError(e.message || t("assets.template_failed")); }
  };

  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    const rd = new FileReader();
    rd.onload = () => { setB64(String(rd.result || "")); setFileName(f.name); };
    rd.onerror = () => setError(t("assets.file_read_failed"));
    rd.readAsDataURL(f);
  };

  // Galti par server 422 + wahi rows/summary bhejta hai — api() use
  // { success:false, data } bana kar deta hai, isliye preview dono haal me dikhta hai.
  const check = async () => {
    setBusy(true); setError("");
    const r = await api.post("/assets/import/opening", { file_b64: b64, dry_run: true }, { timeoutMs: 120000 });
    setBusy(false);
    if (r && r.data && r.data.rows) { fx.take(r.data, r.message, true); setStep(2); return; }
    setError((r && r.message) || t("assets.import_failed"));
  };

  const sendRows = async (dryRun) => {
    const list = fx.payload();
    if (!list.length) { setError(t("assets.imp_none_left")); return; }
    setBusy(true); setError("");
    const r = await api.post("/assets/import/opening/rows", { rows: list, dry_run: dryRun }, { timeoutMs: dryRun ? 120000 : 180000 });
    setBusy(false);
    if (!dryRun && r && r.success && r.data && r.data.committed) { setResult(r); setStep(3); onDone(); return; }
    if (r && r.data && r.data.rows) { fx.take(r.data, r.message, false); return; }
    setError((r && r.message) || t("assets.import_failed"));
  };

  const twoLine = (a, b) => (<>
    <div>{a || "—"}</div>
    {b ? <div style={{ fontSize: 10.5, color: T.t4 }}>{b}</div> : null}
  </>);

  return (
    <Modal open={open} onClose={onClose} width={step === 2 ? 1060 : 900} title={t("assets.import_title")} sub={fileName || t("assets.import_sub")}
      footer={
        step === 1 ? <><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn><Btn onClick={check} disabled={busy || !b64}>{busy ? t("assets.checking") : t("assets.check_file")}</Btn></>
        : step === 2 ? <><Btn ghost onClick={() => setStep(1)}>{t("assets.back")}</Btn>
            {fx.stale
              ? <Btn onClick={() => sendRows(true)} disabled={busy}>{busy ? t("assets.checking") : t("assets.imp_recheck")}</Btn>
              : <Btn onClick={() => sendRows(false)} disabled={busy || !fx.canImport}>{busy ? t("assets.importing") : t("assets.import_go", { n: fx.counts.ok })}</Btn>}</>
        : <Btn onClick={onClose}>{t("assets.ok")}</Btn>
      }>
      {step === 1 && (
        <>
          <Notice>{t("assets.import_notice")}</Notice>
          <label style={{ display: "block", border: `2px dashed ${T.b2}`, borderRadius: 12, padding: "34px 20px", textAlign: "center", cursor: "pointer" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.t2 }}>{fileName || t("assets.import_pick")}</div>
            <div style={{ fontSize: 11.5, color: T.t4, marginTop: 5 }}>{t("assets.import_pick_hint")}</div>
            <input type="file" accept=".xlsx" onChange={onFile} style={{ display: "none" }} />
          </label>
          <div style={{ textAlign: "center", marginTop: 12 }}>
            <Btn ghost size="sm" icon={IcDown} onClick={template}>{t("assets.template_download")}</Btn>
          </div>
          <ErrBox>{error}</ErrBox>
        </>
      )}
      {step === 2 && (
        <>
          <ImportFixPanel fx={fx} fields={assetImportFields()} adjust={assetImportAdjust}
            title={(v) => (v.name ? v.name + (v.code ? " · " + v.code : "") : "")}
            sub={(v) => [v.spec, v.category, v.tracking].filter(Boolean).join(" · ")}
            cols={[
              { head: t("assets.qty"), cell: (v) => (v.qty ? `${v.qty} ${v.unit || ""}` : "—") },
              { head: t("assets.where"), cell: (v) => twoLine(v.loc_type, v.loc_name) },
              { head: t("assets.holder"), cell: (v) => twoLine(v.holder_type, v.holder_name) },
            ]}
            rowAction={(r) => (r.status === "skipped"
              ? { label: t("assets.imp_use_example"), onClick: () => fx.setRaw(r.row, "remarks", "") }
              : null)}
            skippedHint={fx.counts.skipped ? t("assets.imp_skipped_warn", { n: fx.counts.skipped }) : ""} />
          <ErrBox>{error}</ErrBox>
        </>
      )}
      {step === 3 && result && (
        <div style={{ textAlign: "center", padding: "26px 10px" }}>
          <div style={{ width: 44, height: 44, borderRadius: 22, background: T.grnL, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}><IcChk size={22} color={T.grn} /></div>
          <div style={{ fontSize: 14, fontWeight: 700, color: T.t1 }}>{result.message || t("assets.import_done")}</div>
          {result.data && result.data.committed && (
            <div style={{ fontSize: 12, color: T.t3, marginTop: 6 }}>
              {t("assets.import_done_detail", { rows: N(result.data.committed.rows), items: N(result.data.committed.items), vouchers: N(result.data.committed.vouchers) })}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

// Naye asset ki line me category → tracking (6 Dec 2026, RKU sheet). Category ki
// tracking sirf tab lagti hai jab aadmi ne khud na chuni ho — pehle Bulk chun kar
// category badalte hi chupchaap "Serialized" ho jaata tha. Category se lagi ho to
// khaane ke neeche likha aata hai (track_cat). track_set / track_cat server ko nahi jaate.
export const pickTracking = (l, v) => ({ ...l, tracking_mode: v, track_set: true, track_cat: null });
export const pickCategory = (l, id, c) => ({
  ...l, category_id: id, unit: c && c.default_unit ? c.default_unit : l.unit,
  ...(c && !l.track_set ? { tracking_mode: c.tracking_mode, track_cat: c.name } : {}),
});
const trackCatHint = (l) => (l.track_cat ? t("assets.tracking_from_cat", { name: l.track_cat }) : undefined);

// ══════════════════════════════════════════════════════════════════
// GRN — vendor se naya asset
// ══════════════════════════════════════════════════════════════════
const newGrnLine = () => ({ mode: "existing", asset_item_id: "", name: "", spec: "", unit: "Nos", tracking_mode: "bulk", category_id: "", code: "", qty: "", rate: "" });

function GrnForm({ open, meta, pickers, cats, canAll, onClose, onSaved }) {
  const toast = useToast();
  // Photo + "issue marker" — material GRN jaisa (Settings → Photo Settings → "Maal receive (GRN)").
  const polGrn = usePhotoPolicy(open, "grn");
  const [photos, setPhotos] = useState([]);
  const [issues, setIssues] = useState([]);
  const [f, setF] = useState({});
  const [lines, setLines] = useState([newGrnLine()]);
  const [bulkItems, setBulkItems] = useState([]);
  const [vendorMode, setVendorMode] = useState("party");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // GRN sirf apne store me — server bhi yahi rokta hai (asset incharge /
  // storekeeper, ya admin/approve ko sab). Issue form jaisa hi filter.
  const allWh = (meta && meta.warehouses) || [];
  const myWhIds = (meta && meta.my_warehouse_ids) || [];
  const whOptions = canAll ? allWh : allWh.filter((w) => myWhIds.includes(w.id));

  useEffect(() => {
    if (!open) return;
    setF({ warehouse_id: soleStoreId(whOptions), date: todayStr(), party_id: "", vendor_name: "", invoice_no: "", invoice_date: "", remarks: "" });
    setLines([newGrnLine()]); setError(""); setVendorMode("party"); setPhotos([]); setIssues([]);
    api.get("/assets/items?tracking=bulk").then((r) => setBulkItems(r && r.success ? r.data || [] : [])).catch(() => setBulkItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meta, canAll]);

  const upd = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const updLine = (i, v) => setLines((p) => p.map((l, j) => (j === i ? v : l)));
  const total = lines.reduce((s, l) => s + N(l.qty) * N(l.rate), 0);

  const save = async () => {
    setError("");
    if (!f.warehouse_id) { setError(t("assets.err_warehouse_required")); return; }
    // Vendor zaroori — GRN Finance ke Unbilled me jaata hai aur wahan bill vendor
    // se hi judta hai. App aur server bhi bina vendor ka GRN nahi lete.
    const party = (pickers.parties || []).find((p) => String(p.id) === String(f.party_id));
    const vendorName = vendorMode === "party" ? (party ? party.name : "") : String(f.vendor_name || "").trim();
    if (!vendorName) { setError(t("assets.err_vendor_required")); return; }
    const items = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const qty = Number(l.qty);
      if (l.mode === "existing" && !l.asset_item_id) { setError(t("assets.err_line_item", { n: i + 1 })); return; }
      if (l.mode === "new" && !l.name.trim()) { setError(t("assets.err_line_name", { n: i + 1 })); return; }
      if (!(qty > 0)) { setError(t("assets.err_line_qty", { n: i + 1 })); return; }
      if (l.mode === "new" && l.tracking_mode === "serialized" && !Number.isInteger(qty)) { setError(t("assets.err_line_serial_int", { n: i + 1 })); return; }
      const base = { qty, rate: l.rate === "" ? null : Number(l.rate), condition: "good" };
      if (l.mode === "existing") items.push({ ...base, asset_item_id: Number(l.asset_item_id) });
      else items.push({
        ...base, name: l.name.trim(), spec: l.spec.trim() || null, unit: l.unit || "Nos", tracking_mode: l.tracking_mode,
        category_id: l.category_id || null, code: l.tracking_mode === "serialized" && qty === 1 && l.code.trim() ? l.code.trim() : null,
      });
    }
    if (polGrn && polGrn.mode === "required" && !photos.length) { setError(t("assets.err_grn_photo")); return; }
    const body = {
      type: "grn", date: f.date || todayStr(), to: { warehouse_id: Number(f.warehouse_id) }, items,
      photo_urls: photos, photos_pending: 0, issues,
      party_id: vendorMode === "party" && f.party_id ? Number(f.party_id) : null,
      vendor_name: vendorName,
      invoice_no: f.invoice_no || null, invoice_date: f.invoice_date || null, remarks: f.remarks || null,
    };
    setBusy(true);
    const r = await api.post("/assets/vouchers", body);
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.grn_done", { no: (r.data && r.data.voucher_no) || "" })); onSaved(r.data); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  const catOf = (id) => (cats || []).find((c) => String(c.id) === String(id));

  return (
    <Modal open={open} onClose={onClose} width={920} title={t("assets.grn_new")} sub={t("assets.grn_new_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn><Btn onClick={save} disabled={busy || !whOptions.length}>{busy ? t("assets.saving") : t("assets.grn_save")}</Btn></>}>
      {!whOptions.length && <Notice tone="warn">{t("assets.issue_no_warehouse")}</Notice>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 14 }}>
        <Field label={t("assets.warehouse")}>
          <PickSelect value={f.warehouse_id || ""} onChange={(e) => upd("warehouse_id", e.target.value)} style={inp}>
            <option value="">{t("assets.select")}</option>
            {whOptions.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("assets.date")}><input type="date" value={f.date || ""} onChange={(e) => upd("date", e.target.value)} style={inp} /></Field>
        <Field label={t("assets.invoice_no")}><input value={f.invoice_no || ""} onChange={(e) => upd("invoice_no", e.target.value)} style={inp} /></Field>
        <Field label={t("assets.invoice_date")}><input type="date" value={f.invoice_date || ""} onChange={(e) => upd("invoice_date", e.target.value)} style={inp} /></Field>
        <Field label={t("assets.vendor_required_label")} span={2}>
          {vendorMode === "party" ? (
            <SearchSelect value={f.party_id || ""} onChange={(k) => upd("party_id", k)} accent={T.ind}
              options={(pickers.parties || []).map((p) => ({ id: p.id, name: p.name + (p.type ? ` · ${p.type}` : "") }))} placeholder={t("assets.select_vendor")} />
          ) : (
            <input value={f.vendor_name || ""} onChange={(e) => upd("vendor_name", e.target.value)} style={inp} placeholder={t("assets.vendor_name_ph")} />
          )}
          <button type="button" onClick={() => setVendorMode((m) => (m === "party" ? "text" : "party"))}
            style={{ background: "none", border: "none", color: T.t3, fontSize: 10.5, cursor: "pointer", padding: "4px 0 0", fontFamily: "inherit" }}>
            {vendorMode === "party" ? t("assets.vendor_new_toggle") : t("assets.vendor_party_toggle")}
          </button>
        </Field>
        <Field label={t("assets.remarks")} span={2}><input value={f.remarks || ""} onChange={(e) => upd("remarks", e.target.value)} style={inp} /></Field>
      </div>

      <Panel title={t("assets.lines")} action={<Btn size="sm" ghost icon={IcAdd} onClick={() => setLines((p) => [...p, newGrnLine()])}>{t("assets.add_line")}</Btn>}>
        {lines.map((l, i) => (
          <div key={i} style={{ padding: "10px 14px", borderBottom: `1px solid ${T.b1}` }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.t3 }}>#{i + 1}</span>
              <Seg value={l.mode} onChange={(m) => updLine(i, { ...l, mode: m })} options={[{ k: "existing", l: t("assets.grn_existing") }, { k: "new", l: t("assets.grn_new_item") }]} />
              <span style={{ flex: 1 }} />
              {lines.length > 1 && <Btn size="sm" ghost onClick={() => setLines((p) => p.filter((_, j) => j !== i))}><IcTrash size={12} color={T.red} /></Btn>}
            </div>
            {l.mode === "existing" ? (
              <div style={{ display: "grid", gridTemplateColumns: "2fr 90px 110px 110px", gap: 8 }}>
                <Field label={t("assets.item")}>
                  <SearchSelect value={l.asset_item_id || ""} onChange={(k) => updLine(i, { ...l, asset_item_id: k })} accent={T.ind}
                    options={bulkItems.map((b) => ({ id: b.id, name: `${lineLabel(b)} (${fmtN(b.total_qty)} ${b.unit || ""})` }))} placeholder={t("assets.select_bulk_item")} />
                </Field>
                <Field label={t("assets.qty")}><input value={l.qty} inputMode="decimal" onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} /></Field>
                <Field label={t("assets.rate")}><input value={l.rate} inputMode="decimal" onChange={(e) => updLine(i, { ...l, rate: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} placeholder="₹" /></Field>
                <Field label={t("assets.amount")}><input value={rupee(N(l.qty) * N(l.rate))} readOnly style={{ ...inp, background: T.surfaceB, color: T.t3 }} /></Field>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 80px 110px 1fr 90px 110px", gap: 8 }}>
                <Field label={t("assets.item_name")}><input value={l.name} onChange={(e) => updLine(i, { ...l, name: e.target.value })} style={inp} placeholder={t("assets.item_name_ph")} /></Field>
                <Field label={t("assets.spec")}><input value={l.spec} onChange={(e) => updLine(i, { ...l, spec: e.target.value })} style={inp} placeholder={t("assets.spec_ph")} /></Field>
                <Field label={t("assets.unit")}><UnitSelect value={l.unit} onChange={(v) => updLine(i, { ...l, unit: v })} style={inp} /></Field>
                <Field label={t("assets.tracking")} hint={trackCatHint(l)}>
                  <PickSelect value={l.tracking_mode} onChange={(e) => updLine(i, pickTracking(l, e.target.value))} style={inp}>
                    <option value="bulk">{t("assets.tracking_bulk")}</option>
                    <option value="serialized">{t("assets.tracking_serialized")}</option>
                  </PickSelect>
                </Field>
                <Field label={t("assets.category")}>
                  <PickSelect value={l.category_id} style={inp}
                    onChange={(e) => updLine(i, pickCategory(l, e.target.value, catOf(e.target.value)))}>
                    <option value="">—</option>
                    {(cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </PickSelect>
                </Field>
                <Field label={t("assets.qty")}><input value={l.qty} inputMode="decimal" onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} /></Field>
                <Field label={t("assets.rate")}><input value={l.rate} inputMode="decimal" onChange={(e) => updLine(i, { ...l, rate: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} placeholder="₹" /></Field>
                {l.tracking_mode === "serialized" && (
                  <Field label={t("assets.code")} span={2} hint={Number(l.qty) === 1 ? t("assets.code_hint_single") : t("assets.code_hint_multi")}>
                    <input value={l.code} onChange={(e) => updLine(i, { ...l, code: e.target.value })} style={inp} disabled={Number(l.qty) !== 1} placeholder={t("assets.code_ph")} />
                  </Field>
                )}
              </div>
            )}
          </div>
        ))}
        <div style={{ padding: "10px 14px", display: "flex", justifyContent: "flex-end", gap: 12, fontSize: 12.5 }}>
          <span style={{ color: T.t3 }}>{t("assets.total_amount")}</span><b style={{ color: T.t1 }}>{rupee(total)}</b>
        </div>
      </Panel>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 14, marginTop: 14, alignItems: "start" }}>
        <PhotoStrip value={photos} onChange={setPhotos} pol={polGrn} label={t("assets.grn_photo_label")} hint={t("assets.grn_photo_hint")} />
        <GrnIssueBlock value={issues} onChange={setIssues} title={t("assets.grn_issue_title")} />
      </div>
      <div style={{ fontSize: 11, color: T.t4, marginTop: 10 }}>{t("assets.grn_finance_note")}</div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════
// ASSET KI KHARID — store incharge se procurement tak
//
// Prafull (29 Sep 2026): store incharge procurement se naya asset maange —
// register se chun kar ya naya banakar; approval procurement ka; order bhi
// wahin se; aur phir store incharge ko GRN par "order ho chuka" dikhe, ya
// seedha receive bhi ho jaye.
//
// Screen Assets me hai par kaam Procurement ka hai: ye maang wahi purani
// Material Request banti hai (bas us par "kaunsa asset" aur "kis store ke
// liye" likha hota hai). Isliye yahan koi approve/order ka button nahi —
// approval, PO, RFQ, receiving contact, billing sab Procurement me hi.
// ══════════════════════════════════════════════════════════════════
const newBuyLine = () => ({ mode: "existing", asset_item_id: "", name: "", spec: "", unit: "Nos", tracking_mode: "bulk", category_id: "", qty: "", rate: "", photos: [] });

// MR ki haalat ek shabd me — wahi seedhi (mr_status + mat_status) jo
// Procurement dikhata hai.
const buyStage = (r) => {
  if (r.mr_status === "Rejected") return { l: t("assets.buy_stage_rejected"), c: T.red, bg: T.redL };
  if (r.mr_status === "Closed") return { l: t("assets.buy_stage_closed"), c: T.slt, bg: T.sltL };
  if (r.mat_status === "Received") return { l: t("assets.buy_stage_received"), c: T.grn, bg: T.grnL };
  if (r.mat_status === "PartialReceived") return { l: t("assets.buy_stage_partial"), c: T.amb, bg: T.ambL };
  if (r.mat_status === "Ordered" || r.linked_po_id) return { l: t("assets.buy_stage_ordered"), c: T.ind, bg: T.indL };
  if (r.mr_status === "Approved") return { l: t("assets.buy_stage_approved"), c: T.blu, bg: T.bluL };
  return { l: t("assets.buy_stage_pending"), c: T.amb, bg: T.ambL };
};

function NewPurchaseModal({ open, meta, pickers, cats, canAll, onClose, onSaved }) {
  const toast = useToast();
  // Har cheez ki apni MR, isliye photo bhi cheez ke saath — "kaunsa type chahiye"
  // photo se saaf hota hai. Setting: Photo Settings → "Material request (MR)".
  const polMr = usePhotoPolicy(open, "mr");
  const [f, setF] = useState({});
  const [lines, setLines] = useState([newBuyLine()]);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const allWh = (meta && meta.warehouses) || [];
  const myWhIds = (meta && meta.my_warehouse_ids) || [];
  const whOptions = canAll ? allWh : allWh.filter((w) => myWhIds.includes(w.id));

  useEffect(() => {
    if (!open) return;
    setF({ warehouse_id: soleStoreId(whOptions), project_id: "", required_date: "", priority: "normal", notes: "" });
    setLines([newBuyLine()]); setError("");
    api.get("/assets/items").then((r) => setItems(r && r.success ? r.data || [] : [])).catch(() => setItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meta, canAll]);

  const upd = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const updLine = (i, v) => setLines((p) => p.map((l, j) => (j === i ? v : l)));
  const total = lines.reduce((s, l) => s + N(l.qty) * N(l.rate), 0);
  const catOf = (id) => (cats || []).find((c) => String(c.id) === String(id));

  const save = async () => {
    setError("");
    if (!f.warehouse_id) { setError(t("assets.err_pr_warehouse")); return; }
    const body = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const qty = Number(l.qty);
      if (l.mode === "existing" && !l.asset_item_id) { setError(t("assets.err_line_item", { n: i + 1 })); return; }
      if (l.mode === "new" && !String(l.name).trim()) { setError(t("assets.err_line_name", { n: i + 1 })); return; }
      if (!(qty > 0)) { setError(t("assets.err_line_qty", { n: i + 1 })); return; }
      if (polMr && polMr.mode === "required" && !(l.photos || []).length) { setError(t("assets.err_line_photo", { n: i + 1 })); return; }
      const shots = { photo_urls: l.photos || [], photos_pending: 0 };
      body.push(l.mode === "existing"
        ? { ...shots, asset_item_id: Number(l.asset_item_id), qty, rate: l.rate === "" ? null : Number(l.rate) }
        : { ...shots, name: String(l.name).trim(), spec: String(l.spec || "").trim() || null, unit: l.unit || "Nos",
            tracking_mode: l.tracking_mode, category_id: l.category_id || null, qty, rate: l.rate === "" ? null : Number(l.rate) });
    }
    setBusy(true);
    const r = await api.post("/assets/purchase-requests", {
      warehouse_id: Number(f.warehouse_id), project_id: f.project_id ? Number(f.project_id) : null,
      required_date: f.required_date || null, priority: f.priority || "normal", notes: f.notes || null, items: body,
    });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.buy_sent_ok")); onSaved(); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  return (
    <Modal open={open} onClose={onClose} width={920} title={t("assets.buy_new")} sub={t("assets.buy_new_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn><Btn onClick={save} disabled={busy || !whOptions.length} icon={IcCart}>{busy ? t("assets.saving") : t("assets.buy_save")}</Btn></>}>
      {!whOptions.length && <Notice tone="warn">{t("assets.issue_no_warehouse")}</Notice>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12, marginBottom: 14 }}>
        <Field label={t("assets.buy_for_store")}>
          <PickSelect value={f.warehouse_id || ""} onChange={(e) => upd("warehouse_id", e.target.value)} style={inp}>
            <option value="">{t("assets.select")}</option>
            {whOptions.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("assets.buy_for_project")} hint={t("assets.buy_project_hint")}>
          <SearchSelect value={f.project_id || ""} onChange={(k) => upd("project_id", k)} accent={T.ind}
            options={[{ id: "", name: t("assets.buy_no_project") }, ...(pickers.projects || []).map((p) => ({ id: p.id, name: p.name }))]}
            placeholder={t("assets.buy_no_project")} />
        </Field>
        {/* Maang wali hi zaroorat (7 Oct 2026) — Procurement ki MR list aur detail me dikhti hai. */}
        <Field label={t("assets.req_priority")}>
          <PickSelect value={f.priority || "normal"} onChange={(e) => upd("priority", e.target.value)} style={inp}>
            {["low", "normal", "high", "urgent"].map((k) => <option key={k} value={k}>{prioLabel(k)}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("assets.buy_needed_by")}><input type="date" value={f.required_date || ""} onChange={(e) => upd("required_date", e.target.value)} style={inp} /></Field>
        <Field label={t("assets.remarks")}><input value={f.notes || ""} onChange={(e) => upd("notes", e.target.value)} style={inp} /></Field>
      </div>

      <Panel title={t("assets.buy_what")} action={<Btn size="sm" ghost icon={IcAdd} onClick={() => setLines((p) => [...p, newBuyLine()])}>{t("assets.add_line")}</Btn>}>
        {lines.map((l, i) => (
          <div key={i} style={{ padding: "10px 14px", borderBottom: `1px solid ${T.b1}` }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.t3 }}>#{i + 1}</span>
              <Seg value={l.mode} onChange={(m) => updLine(i, { ...l, mode: m })}
                options={[{ k: "existing", l: t("assets.buy_from_register") }, { k: "new", l: t("assets.buy_new_item") }]} />
              <span style={{ flex: 1 }} />
              {lines.length > 1 && <Btn size="sm" ghost onClick={() => setLines((p) => p.filter((_, j) => j !== i))}><IcTrash size={12} color={T.red} /></Btn>}
            </div>
            {l.mode === "existing" ? (
              <div style={{ display: "grid", gridTemplateColumns: "2fr 90px 110px 110px", gap: 8 }}>
                <Field label={t("assets.item")}>
                  <SearchSelect value={l.asset_item_id || ""} onChange={(k) => updLine(i, { ...l, asset_item_id: k })} accent={T.ind}
                    options={(items || []).map((b) => ({ id: b.id, name: lineLabel(b) }))} placeholder={t("assets.select_item")} />
                </Field>
                <Field label={t("assets.qty")}><input value={l.qty} inputMode="decimal" onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} /></Field>
                <Field label={t("assets.buy_rate")}><input value={l.rate} inputMode="decimal" onChange={(e) => updLine(i, { ...l, rate: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} placeholder="₹" /></Field>
                <Field label={t("assets.amount")}><input value={rupee(N(l.qty) * N(l.rate))} readOnly style={{ ...inp, background: T.surfaceB, color: T.t3 }} /></Field>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 80px 110px 1fr 90px 110px", gap: 8 }}>
                <Field label={t("assets.item_name")}><input value={l.name} onChange={(e) => updLine(i, { ...l, name: e.target.value })} style={inp} placeholder={t("assets.item_name_ph")} /></Field>
                <Field label={t("assets.spec")}><input value={l.spec} onChange={(e) => updLine(i, { ...l, spec: e.target.value })} style={inp} placeholder={t("assets.spec_ph")} /></Field>
                <Field label={t("assets.unit")}><UnitSelect value={l.unit} onChange={(v) => updLine(i, { ...l, unit: v })} style={inp} /></Field>
                <Field label={t("assets.tracking")} hint={trackCatHint(l)}>
                  <PickSelect value={l.tracking_mode} onChange={(e) => updLine(i, pickTracking(l, e.target.value))} style={inp}>
                    <option value="bulk">{t("assets.tracking_bulk")}</option>
                    <option value="serialized">{t("assets.tracking_serialized")}</option>
                  </PickSelect>
                </Field>
                <Field label={t("assets.category")}>
                  <PickSelect value={l.category_id} style={inp}
                    onChange={(e) => updLine(i, pickCategory(l, e.target.value, catOf(e.target.value)))}>
                    <option value="">—</option>
                    {(cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </PickSelect>
                </Field>
                <Field label={t("assets.qty")}><input value={l.qty} inputMode="decimal" onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} /></Field>
                <Field label={t("assets.buy_rate")}><input value={l.rate} inputMode="decimal" onChange={(e) => updLine(i, { ...l, rate: e.target.value.replace(/[^0-9.]/g, "") })} style={inp} placeholder="₹" /></Field>
              </div>
            )}
            <div style={{ marginTop: 10 }}>
              <PhotoStrip value={l.photos} onChange={(p) => updLine(i, { ...l, photos: p })} pol={polMr} max={3}
                label={t("assets.buy_line_photo")} hint={t("assets.buy_line_photo_hint")} />
            </div>
          </div>
        ))}
        <div style={{ padding: "10px 14px", display: "flex", justifyContent: "flex-end", gap: 12, fontSize: 12.5 }}>
          <span style={{ color: T.t3 }}>{t("assets.buy_approx_total")}</span><b style={{ color: T.t1 }}>{rupee(total)}</b>
        </div>
      </Panel>
      <Notice>{t("assets.buy_note")}</Notice>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// Procurement ka order aaya — store me utaarna (phone ka AssetOrderReceive
// jaisa). Aam GRN form me order bharne se vendor/store badle ja sakte the,
// "+ Line" dikhta tha aur har line par naye item wale khaane — order se receive
// me sirf ye chahiye: kya maanga tha, kitna aa chuka, ab kitna utra.
// PO se (po_id + har line ka po_item_id) ya manual order se (mr_id, ek line).
function OrderReceiveModal({ order, onClose, onSaved }) {
  const toast = useToast();
  // Material GRN jaisa: challan/saamaan ki photo aur "issue marker" (kam aaya,
  // toota, galat cheez...). Setting: Photo Settings → "Maal receive (GRN)".
  const polGrn = usePhotoPolicy(!!order, "grn");
  const [photos, setPhotos] = useState([]);
  const [issues, setIssues] = useState([]);
  const [f, setF] = useState({});
  const [lines, setLines] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!order) return;
    setF({ date: todayStr(), invoice_no: "", invoice_date: "" }); setError(""); setPhotos([]); setIssues([]);
    setLines(order.lines.map((x) => ({
      // Jo photo maang ke saath lagi thi — receive karne wale ko dikhe ki kaunsa type maanga tha.
      reqPhotos: x.req_photos || [],
      key: x.po_item_id || "mr" + x.mr_id,
      name: x.asset_name ? lineLabel({ code: x.asset_code, name: x.asset_name, spec: x.asset_spec }) : x.description,
      // Order par register ki entry nahi = serialized piece, jiska code abhi banega.
      fresh: !x.asset_item_id, description: x.description, unit: x.unit || x.item_unit || "Nos",
      ordered: N(x.quantity), got: N(x.received_qty), left: N(x.pending_qty),
      recv: String(N(x.pending_qty)),
      rate: x.rate != null && N(x.rate) > 0 ? String(Math.round(N(x.rate) * 100) / 100) : "",
      asset_item_id: x.asset_item_id, po_item_id: x.po_item_id,
    })));
  }, [order]);

  const upd = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setLine = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const over = (l) => N(l.recv) > l.left + 0.0005;
  const take = lines.filter((l) => N(l.recv) > 0);
  const anyOver = lines.some(over);
  const total = take.reduce((s, l) => s + N(l.recv) * N(l.rate), 0);

  if (!order) return null;

  const save = async () => {
    setError("");
    if (!take.length) { setError(t("assets.recv_kuch_to_likho")); return; }
    if (polGrn && polGrn.mode === "required" && !photos.length) { setError(t("assets.err_grn_photo")); return; }
    const bad = lines.find(over);
    if (bad) { setError(t("assets.recv_zyada", { item: bad.name, n: fmtN(bad.left) })); return; }
    setBusy(true);
    const r = await api.post("/assets/vouchers", {
      type: "grn", date: f.date || todayStr(), to: { warehouse_id: Number(order.warehouse_id) },
      party_id: order.vendor_party_id || null, vendor_name: order.vendor_name || "",
      invoice_no: f.invoice_no || null, invoice_date: f.invoice_date || null,
      ...(order.kind === "mr" ? { mr_id: order.mr_id } : { po_id: order.po_id }),
      remarks: t("assets.grn_from_order", { no: order.label }),
      photo_urls: photos, photos_pending: 0, issues,
      items: take.map((l) => ({
        ...(l.asset_item_id ? { asset_item_id: Number(l.asset_item_id) } : { name: l.description, unit: l.unit, tracking_mode: "serialized" }),
        qty: N(l.recv), rate: l.rate === "" ? null : Number(l.rate), condition: "good",
        po_item_id: l.po_item_id ? Number(l.po_item_id) : undefined,
      })),
    });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.grn_done", { no: (r.data && r.data.voucher_no) || "" })); onSaved(r.data); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  const cols = "1.7fr 70px 80px 70px 1.3fr 110px 110px";
  return (
    <Modal open onClose={onClose} width={900} title={t("assets.recv_title")} sub={`${order.label} · ${order.vendor_name || ""}`}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn>
        <Btn onClick={save} disabled={busy || !take.length || anyOver} icon={IcIn}>{busy ? t("assets.saving") : t("assets.recv_save", { n: take.length })}</Btn></>}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, padding: "12px 14px", background: T.indL, border: `1px solid ${T.indM}`, borderRadius: 10, marginBottom: 14 }}>
        <KV k={order.kind === "mr" ? t("assets.recv_manual") : t("assets.recv_po")} v={order.label} />
        <KV k={t("assets.vendor")} v={order.vendor_name} />
        <KV k={t("assets.recv_store")} v={order.warehouse_name} />
        <KV k={t("assets.recv_kab_tak")} v={order.expected_delivery ? fmtD(order.expected_delivery) : null} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 14 }}>
        <Field label={t("assets.recv_date")}><input type="date" value={f.date || ""} onChange={(e) => upd("date", e.target.value)} style={inp} /></Field>
        <Field label={t("assets.recv_challan_no")}><input value={f.invoice_no || ""} onChange={(e) => upd("invoice_no", e.target.value)} style={inp} /></Field>
        <Field label={t("assets.invoice_date")}><input type="date" value={f.invoice_date || ""} onChange={(e) => upd("invoice_date", e.target.value)} style={inp} /></Field>
      </div>
      <Panel title={t("assets.recv_kya_aaya")}>
        <Scroll minWidth={780}>
          <Row head cols={cols}>
            <span>{t("assets.item")}</span><span>{t("assets.recv_order")}</span><span>{t("assets.recv_aa_chuka")}</span><span>{t("assets.recv_baaki")}</span>
            <span>{t("assets.recv_abhi_aaya")}</span><span>{t("assets.recv_rate")}</span><span>{t("assets.amount")}</span>
          </Row>
          {lines.map((l) => (
            <Row key={l.key} cols={cols}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: T.t1 }}>{l.name}</div>
                <div style={{ fontSize: 10.5, color: T.t4 }}>{l.fresh ? t("assets.recv_naya_piece") : l.unit}</div>
                {(l.reqPhotos || []).length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 4 }} title={t("assets.recv_req_photo")}>
                    {l.reqPhotos.slice(0, 3).map((u) => (
                      <a key={u} href={u} target="_blank" rel="noreferrer"><img src={cld(u, "thumb")} alt="" style={{ width: 26, height: 26, objectFit: "cover", borderRadius: 5, border: `1px solid ${T.b2}`, display: "block" }} /></a>
                    ))}
                    <span style={{ fontSize: 10, color: T.t4 }}>{t("assets.recv_req_photo")}</span>
                  </div>
                )}
              </div>
              <span style={{ fontWeight: 600 }}>{fmtN(l.ordered)}</span>
              <span style={{ fontWeight: 600, color: T.grn }}>{fmtN(l.got)}</span>
              <span style={{ fontWeight: 700, color: T.amb }}>{fmtN(l.left)}</span>
              <div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input value={l.recv} inputMode="decimal" onChange={(e) => setLine(l.key, { recv: e.target.value.replace(/[^0-9.]/g, "") })}
                    style={{ ...inpSm, width: 80, fontWeight: 700, borderColor: over(l) ? T.red : T.b2 }} />
                  <Btn size="sm" ghost onClick={() => setLine(l.key, { recv: String(l.left) })}>{t("assets.recv_poora", { n: fmtN(l.left) })}</Btn>
                </div>
                {over(l) && <div style={{ fontSize: 10.5, color: T.red, marginTop: 3 }}>{t("assets.recv_zyada_short", { n: fmtN(l.left) })}</div>}
                {N(l.recv) === 0 && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 3 }}>{t("assets.recv_nahi_aaya")}</div>}
              </div>
              <input value={l.rate} inputMode="decimal" placeholder="₹" onChange={(e) => setLine(l.key, { rate: e.target.value.replace(/[^0-9.]/g, "") })} style={inpSm} />
              <span style={{ fontWeight: 600 }}>{rupee(N(l.recv) * N(l.rate))}</span>
            </Row>
          ))}
          <div style={{ padding: "10px 14px", display: "flex", justifyContent: "flex-end", gap: 12, fontSize: 12.5 }}>
            <span style={{ color: T.t3 }}>{t("assets.total_amount")}</span><b style={{ color: T.t1 }}>{rupee(total)}</b>
          </div>
        </Scroll>
      </Panel>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 14, marginTop: 14, alignItems: "start" }}>
        <PhotoStrip value={photos} onChange={setPhotos} pol={polGrn} label={t("assets.grn_photo_label")} hint={t("assets.grn_photo_hint")} />
        <GrnIssueBlock value={issues} onChange={setIssues} title={t("assets.grn_issue_title")} />
      </div>
      {order.kind === "mr" && <Notice>{t("assets.recv_manual_hint")}</Notice>}
      <div style={{ fontSize: 11, color: T.t4, marginTop: 10 }}>{t("assets.grn_finance_note")}</div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// "Order ho chuka — aana baaki" + "Meri kharid ki maang". Dono GRN wale tab me
// hain kyunki kaam wahi hai: maal aane ka intezaar aur aane par receive.
function PurchasePanels({ refreshKey, canCreate, onNewBuy, onReceive }) {
  const toast = useToast();
  const [ordered, setOrdered] = useState(null);
  const [mine, setMine] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get("/assets/purchase-requests/ordered?mine=1").then((r) => setOrdered(r && r.success ? r.data || [] : [])).catch(() => setOrdered([]));
    api.get("/assets/purchase-requests?mine=1&limit=100").then((r) => setMine(r && r.success ? r.data || [] : [])).catch(() => setMine([]));
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const close = async (r) => {
    const reason = window.prompt(t("assets.buy_close_reason"), "");
    if (reason == null) return;
    if (!String(reason).trim()) { toast.error(t("assets.err_pr_reason")); return; }
    setBusy(true);
    const x = await api.post(`/assets/purchase-requests/${r.id}/cancel`, { reason: String(reason).trim() });
    setBusy(false);
    if (x && x.success) { toast.success(x.message || t("assets.buy_closed_ok")); load(); }
    else toast.error((x && x.message) || t("assets.action_failed"));
  };

  // Ek order = ek GRN. PO ka saara baaki saamaan ek saath (vendor aur challan
  // wahi); MANUAL order (procurement ka bina-PO "Mark as Ordered") me har MR
  // alag — procurement bhi har aisi MR ki apni GRN banata hai.
  const byPo = useMemo(() => {
    const m = new Map();
    for (const x of (ordered || [])) {
      const key = x.kind === "mr" ? "mr:" + x.mr_id : "po:" + x.po_id;
      if (!m.has(key)) {
        m.set(key, {
          key, kind: x.kind, po_id: x.po_id, mr_id: x.mr_id, label: x.kind === "mr" ? x.mr_number : x.po_number,
          vendor_name: x.vendor_name, vendor_party_id: x.vendor_party_id, expected_delivery: x.expected_delivery,
          warehouse_id: x.asset_warehouse_id, warehouse_name: x.warehouse_name, lines: [],
        });
      }
      m.get(key).lines.push(x);
    }
    return [...m.values()];
  }, [ordered]);

  const oCols = "120px 1.6fr 1fr 90px 90px 110px 96px";
  const mCols = "110px 1.6fr 1fr 90px 100px 110px 110px";
  return (
    <>
      <Panel title={t("assets.buy_ordered_title")}
        action={canCreate && <Btn size="sm" icon={IcCart} onClick={onNewBuy}>{t("assets.buy_new")}</Btn>}>
        {ordered == null && <Spinner />}
        {ordered && ordered.length === 0 && <Empty>{t("assets.buy_ordered_empty")}<br /><span style={{ fontSize: 11.5 }}>{t("assets.buy_ordered_hint")}</span></Empty>}
        {ordered && ordered.length > 0 && (
          <Scroll minWidth={900}>
            <Row head cols={oCols}>
              <span>{t("assets.buy_po")}</span><span>{t("assets.item")}</span><span>{t("assets.vendor")}</span>
              <span>{t("assets.buy_ordered_qty")}</span><span>{t("assets.buy_pending")}</span><span>{t("assets.buy_expected")}</span><span></span>
            </Row>
            {byPo.map((po) => po.lines.map((x, i) => (
              <Row key={x.po_item_id || "mr" + x.mr_id} cols={oCols}>
                <div>
                  {i === 0 && <div style={{ fontWeight: 600, color: T.t1 }}>{po.label}</div>}
                  {i === 0 && po.kind === "mr" && <div style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.recv_manual")}</div>}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.asset_name ? lineLabel({ code: x.asset_code, name: x.asset_name, spec: x.asset_spec }) : x.description}</div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{[x.warehouse_name, x.mr_number].filter(Boolean).join(" · ")}</div>
                </div>
                <span style={{ fontSize: 11.5 }}>{i === 0 ? (po.vendor_name || "—") : ""}</span>
                <span>{fmtN(x.quantity)} <span style={{ fontSize: 10.5, color: T.t4 }}>{x.unit || ""}</span></span>
                <span style={{ fontWeight: 600, color: T.amb }}>{fmtN(x.pending_qty)}</span>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{i === 0 ? (po.expected_delivery ? fmtD(po.expected_delivery) : "—") : ""}</span>
                <span>{i === 0 && <Btn size="sm" onClick={() => onReceive(po)}>{t("assets.buy_receive")}</Btn>}</span>
              </Row>
            )))}
          </Scroll>
        )}
      </Panel>

      <div style={{ height: 14 }} />
      <Panel title={t("assets.buy_my_title")}>
        {mine == null && <Spinner />}
        {mine && mine.length === 0 && <Empty>{t("assets.buy_my_empty")}</Empty>}
        {mine && mine.length > 0 && (
          <Scroll minWidth={940}>
            <Row head cols={mCols}>
              <span>{t("assets.req_no")}</span><span>{t("assets.item")}</span><span>{t("assets.buy_for_store")}</span>
              <span>{t("assets.qty")}</span><span>{t("assets.req_priority")}</span><span>{t("assets.buy_stage")}</span><span></span>
            </Row>
            {mine.map((r) => {
              const st = buyStage(r);
              return (
                <Row key={r.id} cols={mCols}>
                  <div>
                    <div style={{ fontWeight: 600, color: T.t1 }}>{r.mr_number}</div>
                    <div style={{ fontSize: 10.5, color: T.t4 }}>{fmtD(r.created_at)}</div>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.item_name}</div>
                    <div style={{ fontSize: 10.5, color: T.t4 }}>{[r.po_number, r.po_vendor].filter(Boolean).join(" · ") || (r.rejected_reason || r.closed_reason || "")}</div>
                    {(r.photos || []).length > 0 && (
                      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                        {r.photos.slice(0, 3).map((u) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer"><img src={cld(u, "thumb")} alt="" style={{ width: 24, height: 24, objectFit: "cover", borderRadius: 5, border: `1px solid ${T.b2}`, display: "block" }} /></a>
                        ))}
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: 11.5 }}>{r.warehouse_name || "—"}</span>
                  <span>{fmtN(r.quantity)} <span style={{ fontSize: 10.5, color: T.t4 }}>{r.unit || ""}</span>
                    {N(r.received_qty) > 0 && <div style={{ fontSize: 10.5, color: T.grn }}>{t("assets.buy_came_n", { n: fmtN(r.received_qty) })}</div>}
                  </span>
                  <span><PrioPill p={r.priority} /></span>
                  <span><Pill label={st.l} c={st.c} bg={st.bg} /></span>
                  <span>{["Pending", "Requested"].includes(r.mr_status) && (
                    <Btn size="sm" ghost disabled={busy} style={{ color: T.red }} onClick={() => close(r)}>{t("assets.buy_close")}</Btn>
                  )}</span>
                </Row>
              );
            })}
          </Scroll>
        )}
      </Panel>
      <div style={{ height: 14 }} />
    </>
  );
}

function GrnTab({ refreshKey, canCreate, canEntry: canGrn, onNew, onNewBuy, onReceive, onOpenVoucher }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let alive = true;
    setRows(null);
    api.get("/assets/vouchers?type=grn&limit=300").then((r) => { if (alive) setRows(r && r.success ? r.data || [] : []); }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [refreshKey]);

  const cols = "120px 80px 1.4fr 1fr 1fr 80px 1fr";
  return (
    <>
    {/* Kharid ka raasta GRN ke saath hi — dono ka kaam ek hai: maal aane ka
        intezaar, aur aane par uthana. */}
    <PurchasePanels refreshKey={refreshKey} canCreate={canCreate} onNewBuy={onNewBuy} onReceive={onReceive} />
    <Panel title={t("assets.grn_title")} action={canGrn && <Btn size="sm" icon={IcAdd} onClick={onNew}>{t("assets.grn_new")}</Btn>}>
      {rows == null && <Spinner />}
      {rows && rows.length === 0 && <Empty>{t("assets.grn_empty")}<br /><span style={{ fontSize: 11.5 }}>{t("assets.grn_empty_hint")}</span></Empty>}
      {rows && rows.length > 0 && (
        <Scroll minWidth={820}>
          <Row head cols={cols}><span>{t("assets.voucher")}</span><span>{t("assets.date")}</span><span>{t("assets.vendor")}</span><span>{t("assets.invoice")}</span><span>{t("assets.warehouse")}</span><span>{t("assets.lines_qty")}</span><span>{t("assets.created_by")}</span></Row>
          {rows.map((v) => (
            <Row key={v.id} cols={cols} onClick={() => onOpenVoucher(v.id)}>
              <span style={{ fontWeight: 600, color: T.t1 }}>{v.voucher_no}</span>
              <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(v.date)}<DarjTag at={v.created_at} biz={v.date} /></span>
              <span>{v.vendor_name || "—"}</span>
              <span style={{ fontSize: 11.5, color: T.t3 }}>{v.invoice_no || "—"}{v.invoice_date ? ` · ${fmtD(v.invoice_date)}` : ""}</span>
              <span>{v.to_warehouse_name || "—"}</span>
              <span>{N(v.line_count)} / {fmtN(v.total_qty)}</span>
              <span style={{ fontSize: 11.5, color: T.t3 }}>{v.created_by_name || "—"}</span>
            </Row>
          ))}
        </Scroll>
      )}
    </Panel>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════
// VOUCHER DRAWER — detail + accept / reject / cancel
// ══════════════════════════════════════════════════════════════════
function VoucherDrawer({ id, me, onClose, onChanged }) {
  const toast = useToast();
  const [v, setV] = useState(null);
  const [failed, setFailed] = useState("");
  const [mode, setMode] = useState(null);        // null | accept | reject
  const [acc, setAcc] = useState({});             // line id → { accepted_qty, accepted_condition, remarks }
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const accPol = useAcceptPhotoPolicy(!!id);
  const photoCol = !(accPol && accPol.mode === "off");

  const load = useCallback(async () => {
    setFailed("");
    const r = await api.get(`/assets/vouchers/${id}`).catch(() => null);
    if (r && r.success) setV(r.data);
    else { setV(null); setFailed((r && r.message) || t("assets.voucher_load_failed")); }
  }, [id]);
  useEffect(() => { setV(null); setMode(null); setError(""); setReason(""); load(); }, [load]);

  // ── Voucher ki upar ki jaankari badlo (Entry Edit, 26 Nov 2026) ──
  // Sirf tareekh / remark / wapsi ki tareekh / invoice / repair ka kharch —
  // item, matra, jagah nahi (server bhi nahi leta). Button server ke niyam se
  // (GET /entry-edit/mode); jawab na mile to Assets Edit tick.
  const [ee, setEe] = useState(null);
  const [eeRev, setEeRev] = useState(0);
  const [vf, setVf] = useState({});
  useEffect(() => {
    let dead = false;
    fetchEditMode("asset_voucher", id).then((m) => { if (!dead) setEe(m); });
    return () => { dead = true; };
  }, [id, eeRev]);
  const eeUi = ee ? editUi(ee, t("entry_edit.btn_edit"))
    : { show: can("Assets", "edit"), disabled: false, label: t("entry_edit.btn_edit"), hint: "", warn: "", note: "" };
  const vEditable = !!(v && !["cancelled", "rejected"].includes(v.status));
  const showRet = !!(v && (["issue", "transfer"].includes(v.type) || v.expected_return_date));
  const showInv = !!(v && (v.type === "grn" || isRepairType(v.type)));
  const showSlip = !!(v && (v.type === "issue" || v.slip_no));
  const vfOrig = () => ({
    date: isoDate(v.date), remarks: v.remarks || "",
    ...(showRet ? { expected_return_date: isoDate(v.expected_return_date) } : {}),
    ...(showSlip ? { slip_no: v.slip_no || "" } : {}),
    ...(showInv ? { invoice_no: v.invoice_no || "" } : {}),
    ...(v.type === "grn" ? { invoice_date: isoDate(v.invoice_date) } : {}),
    ...(isRepairType(v.type) ? { repair_cost: v.repair_cost == null ? "" : String(Number(v.repair_cost)) } : {}),
  });
  const startEdit = () => { setVf(vfOrig()); setMode("edit"); setError(""); };
  const doEdit = async () => {
    setError("");
    if (!vf.date) { setError(t("entry_edit.date_required")); return; }
    const o = vfOrig(), body = {};
    for (const k of Object.keys(o)) {
      const val = String(vf[k] ?? "").trim();
      if (val === String(o[k]).trim()) continue;
      body[k] = k === "repair_cost" ? (val === "" ? "" : Number(val)) : val;
    }
    if (!Object.keys(body).length) { setError(t("entry_edit.no_change")); return; }
    setBusy(true);
    const r = await saveWithEditRule((b) => api.put(`/assets/vouchers/${v.id}`, b), body);
    setBusy(false);
    if (r.cancelled) return;
    if (!r.success) { setError(r.message || t("entry_edit.save_failed")); return; }
    if (r.pending) toast.success(r.message || t("entry_edit.sent"));
    else { toast.success(r.message || t("entry_edit.saved")); load(); onChanged(); }
    setMode(null);
    setEeRev((x) => x + 1);
  };

  const startAccept = () => {
    const m = {};
    for (const ln of v.items || []) m[ln.id] = { accepted_qty: String(ln.qty), accepted_condition: ln.item_condition || "good", remarks: "", photo_url: "" };
    setAcc(m); setMode("accept"); setError("");
  };
  const doAccept = async () => {
    setError("");
    const items = [];
    for (const ln of v.items || []) {
      const a = acc[ln.id] || {};
      const q = Number(a.accepted_qty);
      if (!(q >= 0) || q > N(ln.qty)) { setError(t("assets.err_accept_qty", { item: lineLabel(ln) })); return; }
      const cond = a.accepted_condition || ln.item_condition || "good";
      // Toote ka proof — server bhi rokta hai, par yahan roken to aadmi ka
      // bhara hua form waapas nahi aata.
      if (photoCol && cond === "damaged" && q > 0 && !a.photo_url) { setError(t("assets.err_accept_photo_proof", { item: lineLabel(ln) })); return; }
      items.push({ id: ln.id, accepted_qty: q, accepted_condition: cond, remarks: a.remarks || undefined, photo_url: a.photo_url || undefined });
    }
    setBusy(true);
    const r = await api.post(`/assets/vouchers/${v.id}/accept`, { items });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.accepted_ok")); setMode(null); setV(r.data); onChanged(); }
    else setError((r && r.message) || t("assets.action_failed"));
  };
  const doReject = async () => {
    setError("");
    if (!reason.trim()) { setError(t("assets.err_reason_required")); return; }
    setBusy(true);
    const r = await api.post(`/assets/vouchers/${v.id}/reject`, { reason: reason.trim() });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.rejected_ok")); setMode(null); setV(r.data); onChanged(); }
    else setError((r && r.message) || t("assets.action_failed"));
  };
  const doCancel = async () => {
    if (!window.confirm(t("assets.cancel_confirm", { no: v.voucher_no }))) return;
    // Kisi aur ka voucher = Assets Delete tick, wajah zaroori (server: 3 akshar).
    let reason = "";
    if (me && v.created_by !== me.id) {
      const ask = window.promptAsync || ((m) => Promise.resolve(window.prompt(m)));
      const x = await ask(t("assets.cancel_reason_ask"));
      if (x == null) return;
      if (x.trim().length < 3) { toast.error(t("assets.cancel_reason_short")); return; }
      reason = x.trim();
    }
    setBusy(true);
    const r = await api.post(`/assets/vouchers/${v.id}/cancel`, reason ? { reason } : {});
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.cancelled_ok")); setV(r.data); onChanged(); }
    else toast.error((r && r.message) || t("assets.action_failed"));
  };
  // Gate par yahi kaagaz dikhta hai. Token header me chahiye, isliye blob la kar
  // download — seedha link par Authorization nahi jaata.
  const doChallan = async () => {
    try { saveBlob(await fetchBlob(`/assets/vouchers/${v.id}/challan`, t("assets.challan_failed")), `${v.voucher_no}.pdf`); }
    catch (e) { toast.error(e.message || t("assets.challan_failed")); }
  };
  // Yaad dilao (TASK-30) — lene wale ko dobara ghanti; server 4 ghante me ek baar.
  const doRemind = async () => {
    setBusy(true);
    const r = await api.post(`/assets/vouchers/${v.id}/remind`, {}).catch(() => null);
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.remind_done")); load(); }
    else toast.error((r && r.message) || t("assets.action_failed"));
  };

  const f = sideText(v, "from"), to = sideText(v, "to");
  const showAccepted = v && v.status === "accepted";
  const external = v && ["worker", "subcon"].includes(v.to_holder_type);
  const accCols = photoCol ? "1.4fr 62px 84px 84px 104px 104px 1fr" : "1.6fr 70px 90px 90px 110px 1fr";

  const footer = !v ? <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
    : mode === "accept" ? <><Btn ghost onClick={() => setMode(null)}>{t("assets.back")}</Btn><Btn c={T.grn} icon={IcChk} onClick={doAccept} disabled={busy}>{busy ? t("assets.working") : t("assets.accept_confirm")}</Btn></>
    : mode === "reject" ? <><Btn ghost onClick={() => setMode(null)}>{t("assets.back")}</Btn><Btn c={T.red} onClick={doReject} disabled={busy}>{busy ? t("assets.working") : t("assets.reject_confirm")}</Btn></>
    : mode === "edit" ? <><Btn ghost onClick={() => { setMode(null); setError(""); }} disabled={busy}>{t("assets.back")}</Btn><Btn onClick={doEdit} disabled={busy}>{busy ? t("assets.working") : (ee && ee.mode === "request" ? t("entry_edit.send_approval") : t("common.save"))}</Btn></>
    : <>
        <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
        <Btn ghost icon={IcDoc} onClick={doChallan}>{t("assets.challan")}</Btn>
        {vEditable && eeUi.show && <Btn ghost onClick={startEdit} disabled={eeUi.disabled || busy} title={eeUi.hint || undefined}>{eeUi.label}</Btn>}
        {v.can_cancel && <Btn ghost onClick={doCancel} disabled={busy} style={{ color: T.red }}>{t("assets.cancel_voucher")}</Btn>}
        {v.can_remind && <Btn ghost onClick={doRemind} disabled={busy} style={{ color: T.ind }} title={t("assets.remind_hint", { h: v.remind_hours || 4 })}>{t("assets.remind_btn")}</Btn>}
        {v.can_accept && <Btn c={T.red} ghost onClick={() => { setMode("reject"); setError(""); }} style={{ color: T.red, borderColor: "#F1C2C6" }}>{t("assets.reject")}</Btn>}
        {v.can_accept && <Btn c={T.grn} icon={IcChk} onClick={startAccept}>{t("assets.accept")}</Btn>}
      </>;

  return (
    <Drawer open onClose={onClose} width={720}
      title={v ? v.voucher_no : t("assets.voucher")}
      head={v ? <><TypePill ty={v.type} /><StatusPill s={v.status} /></> : null}
      sub={v ? `${fmtD(v.date)} · ${t("assets.created_by")}: ${v.created_by_name || "—"}${v.accepted_by_name ? ` · ${t(v.status === "accepted" ? "assets.accepted_by" : "assets.closed_by")}: ${v.accepted_by_name}` : ""}` : ""}
      footer={footer}>
      {!v && !failed && <Spinner />}
      {failed && <Empty>{failed}</Empty>}
      {v && (
        <>
          {v.status === "pending" && (
            <Notice tone="warn">
              {v.can_accept ? t("assets.pending_you_accept") : t("assets.pending_note", { name: v.to_warehouse_id ? (v.to_warehouse_name || t("assets.warehouse")) : (v.to_custodian_name || "—") })}
              {/* Kitne din se, aur aakhri yaad kab (TASK-30) */}
              {pendingDaysOf(v) != null && <span data-testid="voucher-pending-age"> · {pendingAge(pendingDaysOf(v))}</span>}
              {v.last_reminded_at && <span> · {t("assets.last_reminded", { time: darjWhen(v.last_reminded_at) })}</span>}
            </Notice>
          )}
          {v.status === "rejected" && <Notice tone="warn">{t("assets.rejected_note", { reason: v.reject_reason || "—" })}</Notice>}
          {v.status === "cancelled" && <Notice>{t("assets.cancelled_note")}</Notice>}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 24px 1fr", gap: 10, alignItems: "center", padding: "12px 14px", background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 10, color: T.t4, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".4px" }}>{t("assets.from")}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.t1, marginTop: 2 }}>{f.main}</div>
              <div style={{ fontSize: 11, color: T.t3 }}>{f.sub}{v.from_custodian_name && v.from_project_id ? ` · ${t("assets.custodian")}: ${v.from_custodian_name}` : ""}</div>
            </div>
            <div style={{ textAlign: "center", color: T.t4 }}>→</div>
            <div>
              <div style={{ fontSize: 10, color: T.t4, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".4px" }}>{t("assets.to")}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.t1, marginTop: 2 }}>{to.main}</div>
              <div style={{ fontSize: 11, color: T.t3 }}>{to.sub}{v.to_custodian_name && v.to_project_id ? ` · ${t("assets.custodian")}: ${v.to_custodian_name}` : ""}</div>
            </div>
          </div>

          {vEditable && !mode && (eeUi.hint || eeUi.note) && (
            <div data-testid="voucher-edit-note" style={{ fontSize: 11.5, lineHeight: 1.45, marginBottom: 12, color: eeUi.disabled ? "#7A5306" : T.t3, fontWeight: eeUi.disabled ? 700 : 400 }}>{eeUi.hint || eeUi.note}</div>
          )}
          {mode === "edit" && (
            <div data-testid="voucher-edit-form" style={{ border: `1px solid ${T.b1}`, borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.t1, marginBottom: 4 }}>{t("entry_edit.voucher_title")}</div>
              <div style={{ fontSize: 11.5, color: T.t3, marginBottom: 10 }}>{eeUi.hint ? eeUi.hint + " · " : ""}{t("entry_edit.voucher_hint")}</div>
              {eeUi.warn && <Notice tone="warn">⚠ {t("entry_edit.admin_lock", { lock: eeUi.warn })}</Notice>}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <Field label={t("assets.date")}>
                  <input type="date" value={vf.date || ""} style={inp} onChange={(e) => { const x = e.target.value; setVf((p) => ({ ...p, date: x })); }} />
                </Field>
                {showRet && (
                  <Field label={t("assets.expected_return")}>
                    <input type="date" value={vf.expected_return_date || ""} style={inp} onChange={(e) => { const x = e.target.value; setVf((p) => ({ ...p, expected_return_date: x })); }} />
                  </Field>
                )}
                {showSlip && (
                  <Field label={t("warehouse.slipno_label")}>
                    <input value={vf.slip_no || ""} maxLength={60} style={inp} onChange={(e) => { const x = e.target.value; setVf((p) => ({ ...p, slip_no: x })); }} />
                  </Field>
                )}
                {showInv && (
                  <Field label={t("assets.invoice_no")}>
                    <input value={vf.invoice_no || ""} style={inp} onChange={(e) => { const x = e.target.value; setVf((p) => ({ ...p, invoice_no: x })); }} />
                  </Field>
                )}
                {v.type === "grn" && (
                  <Field label={t("assets.invoice_date")}>
                    <input type="date" value={vf.invoice_date || ""} style={inp} onChange={(e) => { const x = e.target.value; setVf((p) => ({ ...p, invoice_date: x })); }} />
                  </Field>
                )}
                {isRepairType(v.type) && (
                  <Field label={t("assets.repair_cost")}>
                    <input value={vf.repair_cost || ""} inputMode="decimal" style={inp} onChange={(e) => { const x = e.target.value.replace(/[^0-9.]/g, ""); setVf((p) => ({ ...p, repair_cost: x })); }} />
                  </Field>
                )}
                <Field label={t("assets.remarks")} span={2}>
                  <textarea value={vf.remarks || ""} style={{ ...inp, minHeight: 60, resize: "vertical" }} onChange={(e) => { const x = e.target.value; setVf((p) => ({ ...p, remarks: x })); }} />
                </Field>
              </div>
            </div>
          )}

          {mode !== "edit" && <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 14 }}>
            {darjWhen(v.created_at) && <KV k={t("darj.tag").charAt(0).toUpperCase() + t("darj.tag").slice(1)} v={darjWhen(v.created_at) + (v.created_by_name ? " — " + v.created_by_name : "")} />}
            {v.type === "grn" && <KV k={t("assets.vendor")} v={v.vendor_name} />}
            {v.type === "grn" && <KV k={t("assets.invoice")} v={[v.invoice_no, v.invoice_date ? fmtD(v.invoice_date) : null].filter(Boolean).join(" · ")} />}
            {isRepairType(v.type) && <KV k={t("assets.repair_cost")} v={v.repair_cost == null ? null : rupee(v.repair_cost)} />}
            {isRepairType(v.type) && <KV k={t("assets.invoice")} v={v.invoice_no} />}
            {v.slip_no && <KV k={t("warehouse.slipno_label")} v={v.slip_no} />}
            {v.expected_return_date && <KV k={t("assets.expected_return")} v={fmtD(v.expected_return_date)} />}
            {v.accepted_at && <KV k={t("assets.accepted_at")} v={fmtD(v.accepted_at)} />}
            <KV k={t("assets.remarks")} v={v.remarks} />
            {v.photo_url && !(v.type === "grn" && (v.grn_photos || []).length) && !(v.type !== "grn" && ((v.photos || []).length > 1 || N(v.photos_pending) > 0)) && <KV k={t("assets.photo")} v={<a href={v.photo_url} target="_blank" rel="noreferrer" style={{ color: T.ind }}>{t("assets.photo_view")}</a>} />}
          </div>}

          <Panel title={t("assets.lines")}>
            <Scroll minWidth={mode === "accept" ? (photoCol ? 780 : 640) : 520}>
              <Row head cols={mode === "accept" ? accCols : `1.6fr 70px 90px ${external ? "110px " : ""}${showAccepted ? "110px" : ""}`}>
                <span>{t("assets.item")}</span><span>{t("assets.qty")}</span><span>{t("assets.condition")}</span>
                {mode !== "accept" && external && <span>{t("assets.rent")}</span>}
                {mode !== "accept" && showAccepted && <span>{t("assets.accepted")}</span>}
                {mode === "accept" && <><span>{t("assets.accept_qty")}</span><span>{t("assets.accept_cond")}</span>{photoCol && <span>{t("assets.photo")}</span>}<span>{t("assets.remarks")}</span></>}
              </Row>
              {(v.items || []).map((ln) => (
                <Row key={ln.id} cols={mode === "accept" ? accCols : `1.6fr 70px 90px ${external ? "110px " : ""}${showAccepted ? "110px" : ""}`}>
                  <div>
                    <div style={{ fontWeight: 600, color: T.t1 }}>{[ln.name, ln.spec].filter(Boolean).join(" ")}</div>
                    <div style={{ fontSize: 10.5, color: T.t4 }}>{[ln.code, trackLabel(ln.tracking_mode), ln.rate != null ? `${rupee(ln.rate)}/${ln.unit || ""}` : null, ln.remarks].filter(Boolean).join(" · ")}</div>
                  </div>
                  <span style={{ fontWeight: 600 }}>{fmtN(ln.qty)} <span style={{ fontSize: 10.5, color: T.t4 }}>{ln.unit || ""}</span></span>
                  <span><CondPill c={ln.item_condition} /></span>
                  {mode !== "accept" && external && <span style={{ fontSize: 11.5 }}>{rentText(ln)}</span>}
                  {mode !== "accept" && showAccepted && (
                    <div>
                      <div style={{ fontWeight: 600, color: N(ln.accepted_qty) < N(ln.qty) ? T.amb : T.t1 }}>{fmtN(ln.accepted_qty)}</div>
                      {ln.accepted_condition && ln.accepted_condition !== ln.item_condition && <div style={{ fontSize: 10.5 }}><CondPill c={ln.accepted_condition} /></div>}
                      {/* Lene wale ne jo photo lagayi thi — toote ka saboot. */}
                      {ln.accept_photo_url && <a href={ln.accept_photo_url} target="_blank" rel="noreferrer" style={{ fontSize: 10.5, color: T.ind, fontWeight: 700, textDecoration: "none" }}>{t("assets.accept_photo_view")}</a>}
                    </div>
                  )}
                  {mode === "accept" && (
                    <>
                      {ln.tracking_mode === "serialized" ? (
                        <PickSelect value={(acc[ln.id] || {}).accepted_qty || "1"} onChange={(e) => setAcc((p) => ({ ...p, [ln.id]: { ...p[ln.id], accepted_qty: e.target.value } }))} style={inpSm}>
                          <option value="1">1</option><option value="0">0</option>
                        </PickSelect>
                      ) : (
                        <input value={(acc[ln.id] || {}).accepted_qty || ""} inputMode="decimal" style={inpSm}
                          onChange={(e) => setAcc((p) => ({ ...p, [ln.id]: { ...p[ln.id], accepted_qty: e.target.value.replace(/[^0-9.]/g, "") } }))} />
                      )}
                      <PickSelect value={(acc[ln.id] || {}).accepted_condition || "good"} onChange={(e) => setAcc((p) => ({ ...p, [ln.id]: { ...p[ln.id], accepted_condition: e.target.value } }))} style={inpSm}>
                        <option value="good">{t("assets.cond_good")}</option>
                        <option value="damaged">{t("assets.cond_damaged")}</option>
                        <option value="lost">{t("assets.cond_lost")}</option>
                      </PickSelect>
                      {photoCol && (
                        <LinePhoto pol={accPol} value={(acc[ln.id] || {}).photo_url || ""}
                          need={(acc[ln.id] || {}).accepted_condition === "damaged" && N((acc[ln.id] || {}).accepted_qty) > 0}
                          onChange={(u) => setAcc((p) => ({ ...p, [ln.id]: { ...p[ln.id], photo_url: u } }))} />
                      )}
                      <input value={(acc[ln.id] || {}).remarks || ""} style={inpSm} placeholder={t("assets.remarks")}
                        onChange={(e) => setAcc((p) => ({ ...p, [ln.id]: { ...p[ln.id], remarks: e.target.value } }))} />
                    </>
                  )}
                </Row>
              ))}
            </Scroll>
          </Panel>

          {mode === "accept" && <Notice>{t("assets.accept_hint")}{photoCol ? " " + t("assets.accept_photo_hint") : ""}</Notice>}
          {mode === "reject" && (
            <div style={{ marginTop: 12 }}>
              <Field label={t("assets.reject_reason")} hint={t("assets.reject_hint")}>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ ...inp, minHeight: 70, resize: "vertical" }} placeholder={t("assets.reject_reason_ph")} />
              </Field>
            </div>
          )}
          {v.type === "grn" && ((v.grn_photos || []).length > 0 || N(v.grn_photos_pending) > 0) && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>{t("assets.grn_photo_label")}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(v.grn_photos || []).map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer"><img src={cld(u, "thumb")} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, border: `1.5px solid ${T.b2}`, display: "block" }} /></a>
                ))}
              </div>
              {N(v.grn_photos_pending) > 0 && <div style={{ fontSize: 10.5, color: T.amb, marginTop: 5 }}>{t("assets.grn_photos_pending", { n: N(v.grn_photos_pending) })}</div>}
            </div>
          )}
          {/* Issue / move / repair me 3 photo tak (17 Oct 2026) — ek se zyada ho ya peeche chadh rahi ho to sab chhote me. */}
          {v.type !== "grn" && ((v.photos || []).length > 1 || N(v.photos_pending) > 0) && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>{t("assets.photo")}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(v.photos || []).map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer"><img src={cld(u, "thumb")} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, border: `1.5px solid ${T.b2}`, display: "block" }} /></a>
                ))}
              </div>
              {N(v.photos_pending) > 0 && <div style={{ fontSize: 10.5, color: T.amb, marginTop: 5 }}>{t("assets.grn_photos_pending", { n: N(v.photos_pending) })}</div>}
            </div>
          )}
          {v.type === "grn" && (v.grn_issues || []).length > 0 && (
            <div style={{ marginTop: 12 }}>
              <Panel title={t("assets.grn_issues_title")}>
                {v.grn_issues.map((iss) => (
                  <Row key={iss.id} cols="90px 1fr 90px 50px">
                    <span><Pill label={iss.issue_type} c={T.red} bg={T.redL} /></span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: T.t1, wordBreak: "break-word" }}>{iss.note}</div>
                      <div style={{ fontSize: 10.5, color: T.t4 }}>{[iss.raised_by_name, fmtD(iss.created_at)].filter(Boolean).join(" · ")}{iss.resolution_note ? " · " + iss.resolution_note : ""}</div>
                    </div>
                    <span><Pill label={iss.status === "Resolved" ? t("assets.issue_resolved") : t("assets.issue_open")} c={iss.status === "Resolved" ? T.grn : T.amb} bg={iss.status === "Resolved" ? T.grnL : T.ambL} /></span>
                    <span>{iss.photo_url && <a href={iss.photo_url} target="_blank" rel="noreferrer" style={{ color: T.ind, fontSize: 11.5, fontWeight: 700, textDecoration: "none" }}>{t("assets.photo_view")}</a>}</span>
                  </Row>
                ))}
              </Panel>
              <div style={{ fontSize: 10.5, color: T.t4, marginTop: 6 }}>{t("assets.grn_issue_hint")}</div>
            </div>
          )}
          {v.type === "grn" && <div style={{ fontSize: 11, color: T.t4, marginTop: 10 }}>{t("assets.grn_finance_note")}</div>}
          <ErrBox>{error}</ErrBox>
        </>
      )}
    </Drawer>
  );
}

// ══════════════════════════════════════════════════════════════════
// ISSUE — warehouse se site par
// ══════════════════════════════════════════════════════════════════
const newMoveLine = () => ({ key: "", qty: "", condition: "good", charge_mode: "free", rent_rate: "", rent_basis: "day", remarks: "" });

// preset = maang se khula hua form: { request_id, request_no, warehouse_id,
// project_id, holder_id, lines: [{ asset_item_id, qty }] }. Line uss store ki
// holding se judti hai, isliye stock aane ke baad bharti hai.
function IssueForm({ open, meta, pickers, me, canAll, preset, onClose, onSaved }) {
  const toast = useToast();
  const [wh, setWh] = useState("");
  const [date, setDate] = useState(todayStr());
  const [to, setTo] = useState({ holder_type: "user" });
  const [lines, setLines] = useState([newMoveLine()]);
  const [stock, setStock] = useState(null);
  const [ret, setRet] = useState("");
  const [remarks, setRemarks] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pol = useMovePhotoPolicy(open);
  // Chhapi slip ka serial (RKU SL 36). Photo saaman ki bhi ho sakti hai, isliye quiet.
  const slip = useIssueSlip({ urls: [photo], whId: wh, quiet: true, open: !!open });

  const all = (meta && meta.warehouses) || [];
  const myIds = (meta && meta.my_warehouse_ids) || [];
  const whOptions = canAll ? all : all.filter((w) => myIds.includes(w.id));

  useEffect(() => {
    if (!open) return;
    const pw = preset && preset.warehouse_id && whOptions.some((w) => String(w.id) === String(preset.warehouse_id)) ? preset.warehouse_id : null;
    setWh(pw ? String(pw) : soleStoreId(whOptions)); setDate(todayStr());
    setTo(preset ? { holder_type: "user", project_id: preset.project_id, holder_id: preset.holder_id, custodian_user_id: preset.holder_id } : { holder_type: "user" });
    setLines([newMoveLine()]);
    setRet(preset && N(preset.days) ? new Date(Date.now() + N(preset.days) * 864e5).toLocaleDateString("en-CA") : "");
    setRemarks(preset ? t("assets.req_from_request", { no: preset.request_no }) : ""); setPhoto(""); setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset]);

  // Maang ki lines — jo is store me hai utni hi bharti hai, baaki aadmi khud
  // chun lega (store me nahi hai to line dikhani bekaar hai).
  useEffect(() => {
    if (!open || !preset || !Array.isArray(preset.lines) || stock == null) return;
    const rows = [];
    for (const pl of preset.lines) {
      const h = (stock || []).find((s) => Number(s.asset_item_id) === Number(pl.asset_item_id) && N(s.qty_good) > 0);
      if (!h) continue;
      const q = Math.min(N(pl.qty), N(h.qty_good));
      rows.push({ ...newMoveLine(), key: String(h.id), qty: h.tracking_mode === "serialized" ? "1" : String(q) });
    }
    if (rows.length) setLines(rows);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset, stock]);

  useEffect(() => {
    if (!open || !wh) { setStock(null); return; }
    let alive = true;
    setStock(null);
    api.get(`/assets/holdings?warehouse_id=${wh}`).then((r) => { if (alive) setStock(r && r.success ? r.data || [] : []); }).catch(() => { if (alive) setStock([]); });
    return () => { alive = false; };
  }, [open, wh]);

  const external = ["worker", "subcon"].includes(to.holder_type);
  const stockOf = (key) => (stock || []).find((h) => String(h.id) === String(key));
  const updLine = (i, v) => setLines((p) => p.map((l, j) => (j === i ? v : l)));

  const save = async () => {
    setError("");
    if (!wh) { setError(t("assets.err_warehouse_required")); return; }
    if (!siteLocValid(to)) { setError(t("assets.err_to_required")); return; }
    const items = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], h = stockOf(l.key);
      if (!h) { setError(t("assets.err_line_item", { n: i + 1 })); return; }
      const qty = h.tracking_mode === "serialized" ? 1 : Number(l.qty);
      if (!(qty > 0)) { setError(t("assets.err_line_qty", { n: i + 1 })); return; }
      const have = l.condition === "damaged" ? N(h.qty_damaged) : N(h.qty_good);
      if (qty > have) { setError(t("assets.err_line_stock", { n: i + 1, have: fmtN(have) })); return; }
      const rent = external && l.charge_mode === "rent";
      if (rent && !(Number(l.rent_rate) > 0)) { setError(t("assets.err_rent_rate", { n: i + 1 })); return; }
      items.push({
        // Yahan haalat hi bucket hai (theek wala ya toota wala stock) — server
        // usi se nikaalta hai (from_condition), kami doosre bucket se nahi bharta.
        asset_item_id: h.asset_item_id, qty, condition: l.condition || "good", from_condition: l.condition || "good",
        charge_mode: rent ? "rent" : "free", rent_rate: rent ? Number(l.rent_rate) : null, rent_basis: rent ? (l.rent_basis || "day") : null,
        remarks: l.remarks || null,
      });
    }
    if (photoMissing(pol, photo)) { setError(t("assets.err_photo_required")); return; }
    setBusy(true);
    const r = await api.post("/assets/vouchers", {
      type: "issue", date, from: { warehouse_id: Number(wh) }, to: siteLocBody(to), items,
      request_id: preset ? preset.request_id : null, slip_no: slip.value,
      expected_return_date: ret || null, remarks: remarks || null, photo_url: photo || null,
      ...(slip.unread ? { slip_unread: ["issue_slip"] } : {}),   // Slip padhna (AI): number nahi padha → Flag Center
    });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.voucher_done", { no: (r.data && r.data.voucher_no) || "" })); onSaved(r.data); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  const lineCols = external ? "1.8fr 80px 100px 1.6fr 1fr auto" : "1.8fr 80px 100px 1fr auto";
  return (
    <Modal open={open} onClose={onClose} width={960} title={t("assets.issue_title")}
      sub={preset ? t("assets.req_from_request", { no: preset.request_no }) : t("assets.issue_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn><Btn onClick={save} disabled={busy || !whOptions.length} icon={IcOut}>{busy ? t("assets.saving") : t("assets.issue_save")}</Btn></>}>
      {!whOptions.length && <Notice tone="warn">{t("assets.issue_no_warehouse")}</Notice>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
        <Field label={t("assets.from_warehouse")}>
          <PickSelect value={wh} onChange={(e) => { setWh(e.target.value); setLines([newMoveLine()]); }} style={inp}>
            <option value="">{t("assets.select")}</option>
            {whOptions.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("assets.date")}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inp} /></Field>
        <div style={{ gridColumn: "span 2", fontSize: 11, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginTop: 4 }}>{t("assets.to_site")}</div>
        <ToSiteFields v={to} onChange={setTo} pickers={pickers} me={me} />
      </div>

      <Panel title={t("assets.items")} action={<Btn size="sm" ghost icon={IcAdd} onClick={() => setLines((p) => [...p, newMoveLine()])} disabled={!wh}>{t("assets.add_line")}</Btn>}>
        {wh && stock == null && <Spinner />}
        {wh && stock && stock.length === 0 && <Empty>{t("assets.issue_stock_empty")}</Empty>}
        {!wh && <Empty>{t("assets.issue_pick_warehouse")}</Empty>}
        {wh && stock && stock.length > 0 && (
          <>
            <Row head cols={lineCols}><span>{t("assets.item")}</span><span>{t("assets.qty")}</span><span>{t("assets.condition")}</span>{external && <span>{t("assets.charge")}</span>}<span>{t("assets.remarks")}</span><span></span></Row>
            {lines.map((l, i) => {
              const h = stockOf(l.key);
              return (
                <Row key={i} cols={lineCols}>
                  <div>
                    <SearchSelect value={l.key} accent={T.ind} compact
                      onChange={(k) => { const hh = stockOf(k); updLine(i, { ...l, key: k, qty: hh && hh.tracking_mode === "serialized" ? "1" : l.qty }); }}
                      options={stock.map((s) => ({ id: s.id, name: `${lineLabel(s)} — ${fmtN(s.qty_good)} ${t("assets.good").toLowerCase()}${N(s.qty_damaged) ? `, ${fmtN(s.qty_damaged)} ${t("assets.damaged").toLowerCase()}` : ""}` }))}
                      placeholder={t("assets.select_item")} />
                    {h && <div style={{ fontSize: 10, color: T.t4, marginTop: 3 }}>{t("assets.in_store_n", { n: fmtN(N(h.qty_good) + N(h.qty_damaged)), unit: h.unit || "" })}</div>}
                  </div>
                  <input value={h && h.tracking_mode === "serialized" ? "1" : l.qty} inputMode="decimal" style={inpSm} disabled={!!(h && h.tracking_mode === "serialized")}
                    onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} />
                  <PickSelect value={l.condition} onChange={(e) => updLine(i, { ...l, condition: e.target.value })} style={inpSm}>
                    <option value="good">{t("assets.cond_good")}</option>
                    <option value="damaged">{t("assets.cond_damaged")}</option>
                  </PickSelect>
                  {external && <RentCell ln={l} onChange={(nl) => updLine(i, nl)} enabled />}
                  <input value={l.remarks} onChange={(e) => updLine(i, { ...l, remarks: e.target.value })} style={inpSm} />
                  <Btn size="sm" ghost onClick={() => setLines((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : [newMoveLine()]))}><IcTrash size={12} color={T.red} /></Btn>
                </Row>
              );
            })}
          </>
        )}
      </Panel>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 14 }}>
        <Field label={t("assets.expected_return")} hint={t("assets.expected_return_hint")}><input type="date" value={ret} onChange={(e) => setRet(e.target.value)} style={inp} /></Field>
        <Field label={t("assets.remarks")}><input value={remarks} onChange={(e) => setRemarks(e.target.value)} style={inp} /></Field>
        <PhotoField value={photo} onChange={setPhoto} pol={pol} />
        <IssueSlipNo s={slip} />
      </div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════
// TRANSFER / RETURN — meri custody se
// ══════════════════════════════════════════════════════════════════
// "From" ki list holdings se banti hai — jo cheez sach me is custodian ke
// paas hai (ya mere warehouse me) wahi dikhti hai; aur har line par ye bhi
// ki wahan kitni padi hai.
const groupKey = (h) => (h.warehouse_id ? `w:${h.warehouse_id}` : `s:${h.project_id}:${h.holder_type}:${h.holder_id}:${h.custodian_user_id}`);
// Ek holding → theek aur toote ki alag row (app ke Return/Transfer jaisa).
// Line jis row se chuni usi bucket se nikalti hai (from_condition): toote me se
// "Lost" likhne par theek stock nahi katta, aur reject/cancel par usi me wapas.
const bucketRows = (rows) => rows.flatMap((s) => ["good", "damaged"]
  .map((b) => ({ ...s, key: `${s.id}:${b}`, bucket: b, have: N(b === "good" ? s.qty_good : s.qty_damaged) }))
  .filter((x) => x.have > 0));

// ══════════════════════════════════════════════════════════════════
// EK ASSET HAATH SE — opening stock, Excel ke bina
// ══════════════════════════════════════════════════════════════════
// Excel ki ek row jaisa hi: kya hai, kitna, kahan pada hai, kiske paas.
// Server wahi niyam aur wahi commitOpening chalata hai jo import chalata hai,
// isliye yahan sirf pehli jaanch hai — asli faisla wahan hota hai.
// GRN se alag: ye purana saamaan hai, Finance me kuch nahi jaata.
const newRent = () => ({ charge_mode: "free", rent_rate: "", rent_basis: "day" });
function AddAssetForm({ open, meta, pickers, cats, me, onClose, onSaved }) {
  const toast = useToast();
  const [mode, setMode] = useState("new");
  const [f, setF] = useState({});
  const [where, setWhere] = useState("store");
  const [site, setSite] = useState({ holder_type: "user" });
  const [rent, setRent] = useState(newRent());
  const [bulkItems, setBulkItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const stores = (meta && meta.warehouses) || [];
  useEffect(() => {
    if (!open) return;
    setMode("new"); setWhere("store"); setSite({ holder_type: "user" }); setRent(newRent()); setError("");
    setF({
      name: "", spec: "", unit: "Nos", tracking_mode: "bulk", category_id: "", code: "", asset_item_id: "",
      qty: "", condition: "good", warehouse_id: soleStoreId(stores),
      purchase_date: "", purchase_cost: "", vendor_name: "", remarks: "",
    });
    api.get("/assets/items?tracking=bulk").then((r) => setBulkItems(r && r.success ? r.data || [] : [])).catch(() => setBulkItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const upd = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const catOf = (id) => (cats || []).find((c) => String(c.id) === String(id));
  const serial = mode === "new" && f.tracking_mode === "serialized";
  const many = Number(f.qty) > 1;
  const external = where === "site" && ["worker", "subcon"].includes(site.holder_type);

  const save = async () => {
    setError("");
    if (mode === "existing" && !f.asset_item_id) { setError(t("assets.err_pick_item")); return; }
    if (mode === "new" && !String(f.name || "").trim()) { setError(t("assets.err_name_required")); return; }
    const qty = Number(f.qty);
    if (!(qty > 0)) { setError(t("assets.err_qty_positive")); return; }
    if (serial && !Number.isInteger(qty)) { setError(t("assets.err_serial_int")); return; }
    if (where === "store" && !f.warehouse_id) { setError(t("assets.err_warehouse_required")); return; }
    if (where === "site" && !siteLocValid(site)) { setError(t("assets.err_to_required")); return; }
    const useRent = external && rent.charge_mode === "rent";
    if (useRent && !(Number(rent.rent_rate) > 0)) { setError(t("assets.err_rent_rate_add")); return; }

    const body = {
      qty, condition: f.condition,
      location: where === "store" ? { warehouse_id: Number(f.warehouse_id) } : siteLocBody(site),
      charge_mode: useRent ? "rent" : "free",
      rent_rate: useRent ? Number(rent.rent_rate) : null,
      rent_basis: useRent ? (rent.rent_basis || "day") : null,
      remarks: f.remarks || null,
    };
    if (mode === "existing") body.asset_item_id = Number(f.asset_item_id);
    else Object.assign(body, {
      name: f.name.trim(), spec: f.spec || null, unit: f.unit || "Nos",
      tracking_mode: f.tracking_mode, category_id: f.category_id ? Number(f.category_id) : null,
      code: serial && qty === 1 && f.code ? f.code.trim() : null,
      // Kharid ki baatein item ki hain — register ke purane item par wo pehle se likhi hain.
      purchase_date: f.purchase_date || null,
      purchase_cost: f.purchase_cost === "" ? null : Number(f.purchase_cost),
      vendor_name: f.vendor_name || null,
    });

    setBusy(true);
    const r = await api.post("/assets/items/opening", body);
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.add_done")); onSaved(r.data); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  const condSelect = (
    <PickSelect value={f.condition || "good"} onChange={(e) => upd("condition", e.target.value)} style={inp}>
      <option value="good">{t("assets.cond_good")}</option>
      <option value="damaged">{t("assets.cond_damaged")}</option>
    </PickSelect>
  );
  const qtyInput = (
    <input value={f.qty || ""} inputMode="decimal" onChange={(e) => upd("qty", e.target.value.replace(/[^0-9.]/g, ""))} style={inp} />
  );

  return (
    <Modal open={open} onClose={onClose} width={780} title={t("assets.add_title")} sub={t("assets.add_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn><Btn onClick={save} disabled={busy} icon={IcAdd}>{busy ? t("assets.saving") : t("assets.add_save")}</Btn></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Seg value={mode} onChange={(k) => { setMode(k); upd("asset_item_id", ""); }}
          options={[{ k: "new", l: t("assets.add_mode_new") }, { k: "existing", l: t("assets.add_mode_existing") }]} />

        {mode === "existing" ? (
          <div style={{ display: "grid", gridTemplateColumns: "2fr 100px 130px", gap: 10 }}>
            <Field label={t("assets.item")}>
              <SearchSelect value={f.asset_item_id || ""} onChange={(k) => upd("asset_item_id", k)} accent={T.ind}
                options={bulkItems.map((b) => ({ id: b.id, name: `${lineLabel(b)} (${fmtN(b.total_qty)} ${b.unit || ""})` }))}
                placeholder={t("assets.select_bulk_item")} />
            </Field>
            <Field label={t("assets.qty")}>{qtyInput}</Field>
            <Field label={t("assets.condition")}>{condSelect}</Field>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 90px 120px", gap: 10 }}>
            <Field label={t("assets.item_name")}><input value={f.name || ""} onChange={(e) => upd("name", e.target.value)} style={inp} placeholder={t("assets.item_name_ph")} /></Field>
            <Field label={t("assets.spec")}><input value={f.spec || ""} onChange={(e) => upd("spec", e.target.value)} style={inp} placeholder={t("assets.spec_ph")} /></Field>
            <Field label={t("assets.unit")}><UnitSelect value={f.unit} onChange={(v) => upd("unit", v)} style={inp} /></Field>
            <Field label={t("assets.tracking")} hint={trackCatHint(f)}>
              <PickSelect value={f.tracking_mode || "bulk"} onChange={(e) => setF((p) => pickTracking(p, e.target.value))} style={inp}>
                <option value="bulk">{t("assets.tracking_bulk")}</option>
                <option value="serialized">{t("assets.tracking_serialized")}</option>
              </PickSelect>
            </Field>
            <Field label={t("assets.category")}>
              <PickSelect value={f.category_id || ""} style={inp}
                onChange={(e) => {
                  const id = e.target.value;
                  setF((p) => pickCategory(p, id, catOf(id)));
                }}>
                <option value="">—</option>
                {(cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </PickSelect>
            </Field>
            <Field label={t("assets.qty")}>{qtyInput}</Field>
            <Field label={t("assets.condition")}>{condSelect}</Field>
            {serial ? (
              // Code apna purana tag hai — ek piece par hi. Qty abhi likhi na ho to band mat karo.
              <Field label={t("assets.code")} hint={many ? t("assets.code_hint_multi") : t("assets.code_hint_single")}>
                <input value={many ? "" : f.code || ""} onChange={(e) => upd("code", e.target.value)} style={inp} disabled={many} placeholder={t("assets.code_ph")} />
              </Field>
            ) : <div />}
          </div>
        )}

        <Seg value={where} onChange={setWhere}
          options={[{ k: "store", l: t("assets.add_where_store") }, { k: "site", l: t("assets.add_where_site") }]} />
        {where === "store" ? (
          <Field label={t("assets.add_store")}>
            <PickSelect value={f.warehouse_id || ""} onChange={(e) => upd("warehouse_id", e.target.value)} style={inp}>
              <option value="">{t("assets.select")}</option>
              {stores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </PickSelect>
          </Field>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <ToSiteFields v={site} onChange={setSite} pickers={pickers} me={me} />
          </div>
        )}
        {external && (
          <Field label={t("assets.charge")}>
            <RentCell ln={rent} onChange={setRent} enabled />
          </Field>
        )}

        {mode === "new" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1.4fr", gap: 10 }}>
            <Field label={t("assets.purchase_date_opt")}><input type="date" value={f.purchase_date || ""} onChange={(e) => upd("purchase_date", e.target.value)} style={inp} /></Field>
            <Field label={t("assets.purchase_cost_opt")}><input value={f.purchase_cost || ""} inputMode="decimal" onChange={(e) => upd("purchase_cost", e.target.value.replace(/[^0-9.]/g, ""))} style={inp} placeholder="₹" /></Field>
            <Field label={t("assets.vendor_opt")}><input value={f.vendor_name || ""} onChange={(e) => upd("vendor_name", e.target.value)} style={inp} /></Field>
          </div>
        )}
        <Field label={t("assets.remarks")}><input value={f.remarks || ""} onChange={(e) => upd("remarks", e.target.value)} style={inp} /></Field>
        <div style={{ fontSize: 11, color: T.t4 }}>{t("assets.add_note")}</div>
      </div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

function MoveForm({ open, kind, meta, pickers, me, canAll, onClose, onSaved }) {
  const toast = useToast();
  const isReturn = kind === "return";
  // Transfer ke do raaste — store se store, ya kisi ki custody se. Pehle dono
  // ek hi form me ghule the: store tabhi dikhta jab usme maal pada ho, aur
  // "kahan bhejna" tab tak Project hi dikhata jab tak source store na chuna
  // jaaye. Isliye lagta tha ki store se store hota hi nahi.
  const [src, setSrc] = useState("store");
  const [cust, setCust] = useState(String(me.id || ""));
  const [hold, setHold] = useState(null);
  const [from, setFrom] = useState("");
  const [date, setDate] = useState(todayStr());
  const [toWh, setToWh] = useState("");
  const [toSite, setToSite] = useState({ holder_type: "user" });
  const [lines, setLines] = useState([newMoveLine()]);
  const [ret, setRet] = useState("");
  const [remarks, setRemarks] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pol = useMovePhotoPolicy(open);

  const all = (meta && meta.warehouses) || [];
  const myIds = (meta && meta.my_warehouse_ids) || [];
  const myWh = canAll ? all : all.filter((w) => myIds.includes(w.id));
  const storeMode = !isReturn && src === "store";

  useEffect(() => {
    if (!open) return;
    // Wapsi ka store bhi khud chuno — AST-RET-001 (RATNA) isi pehle se bhare
    // default se bina-location store me chala gaya tha.
    setCust(String(me.id || "")); setFrom(""); setDate(todayStr()); setToWh(kind === "return" ? soleStoreId(all) : ""); setToSite({ holder_type: "user" });
    setSrc(kind !== "return" && myWh.length ? "store" : "custody");
    setLines([newMoveLine()]); setRet(""); setRemarks(""); setPhoto(""); setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind]);

  // Site holdings us custodian ke; warehouse holdings sirf transfer me (godown → godown).
  useEffect(() => {
    if (!open || !cust) return;
    let alive = true;
    setHold(null);
    const calls = [api.get(`/assets/holdings?custodian_user_id=${cust}`).catch(() => null)];
    if (!isReturn) for (const w of myWh) calls.push(api.get(`/assets/holdings?warehouse_id=${w.id}`).catch(() => null));
    Promise.all(calls).then((rs) => {
      if (!alive) return;
      const rows = [];
      rs.forEach((r) => { if (r && r.success) rows.push(...(r.data || [])); });
      setHold(rows.filter((h) => (isReturn ? !!h.project_id : true)));
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cust, isReturn]);

  const groups = useMemo(() => {
    const m = new Map();
    for (const h of hold || []) {
      // Transfer me dono tarah ki holding aati hai; jo raasta chuna hai sirf wahi dikhe.
      if (!isReturn && (storeMode ? !h.warehouse_id : !h.project_id)) continue;
      const k = groupKey(h);
      if (!m.has(k)) m.set(k, {
        key: k, warehouse_id: h.warehouse_id, project_id: h.project_id, holder_type: h.holder_type, holder_id: h.holder_id, custodian_user_id: h.custodian_user_id,
        label: h.warehouse_id ? (storeMode ? h.warehouse_name || "" : `${t("assets.warehouse")} · ${h.warehouse_name || ""}`) : `${h.project_name || ""} · ${h.holder_name || ""} (${holderLabel(h.holder_type)})`,
        rows: [],
      });
      m.get(k).rows.push(h);
    }
    return [...m.values()];
  }, [hold, storeMode, isReturn]);
  const g = groups.find((x) => x.key === from);
  const fromIsWh = !!(g && g.warehouse_id);
  const bRows = bucketRows(g ? g.rows : []);
  const stockOf = (key) => bRows.find((h) => h.key === String(key)) || null;
  const updLine = (i, v) => setLines((p) => p.map((l, j) => (j === i ? v : l)));
  const external = !isReturn && !storeMode && ["worker", "subcon"].includes(toSite.holder_type);

  const save = async () => {
    setError("");
    if (!g) { setError(t("assets.err_from_required")); return; }
    let toLoc;
    if (isReturn || storeMode) {
      if (!toWh) { setError(t("assets.err_warehouse_required")); return; }
      if (fromIsWh && Number(toWh) === Number(g.warehouse_id)) { setError(t("assets.err_same_place")); return; }
      toLoc = { warehouse_id: Number(toWh) };
    } else {
      if (!siteLocValid(toSite)) { setError(t("assets.err_to_required")); return; }
      toLoc = siteLocBody(toSite);
    }
    const items = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], h = stockOf(l.key);
      if (!h) { setError(t("assets.err_line_item", { n: i + 1 })); return; }
      const qty = h.tracking_mode === "serialized" ? 1 : Number(l.qty);
      if (!(qty > 0)) { setError(t("assets.err_line_qty", { n: i + 1 })); return; }
      if (qty > h.have) { setError(t("assets.err_line_stock", { n: i + 1, have: fmtN(h.have) })); return; }
      const rent = external && l.charge_mode === "rent";
      if (rent && !(Number(l.rent_rate) > 0)) { setError(t("assets.err_rent_rate", { n: i + 1 })); return; }
      const cond = h.bucket === "damaged" && (l.condition || "good") === "good" ? "damaged" : (l.condition || "good");
      items.push({
        asset_item_id: h.asset_item_id, qty, condition: cond, from_condition: h.bucket,
        charge_mode: rent ? "rent" : "free", rent_rate: rent ? Number(l.rent_rate) : null, rent_basis: rent ? (l.rent_basis || "day") : null,
        remarks: l.remarks || null,
      });
    }
    const fromLoc = g.warehouse_id ? { warehouse_id: g.warehouse_id }
      : { project_id: g.project_id, holder_type: g.holder_type, holder_id: g.holder_id, custodian_user_id: g.custodian_user_id };
    if (photoMissing(pol, photo)) { setError(t("assets.err_photo_required")); return; }
    setBusy(true);
    const r = await api.post("/assets/vouchers", {
      type: isReturn ? "return" : "transfer", date, from: fromLoc, to: toLoc, items,
      expected_return_date: !isReturn && !storeMode && ret ? ret : null, remarks: remarks || null, photo_url: photo || null,
    });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.voucher_done", { no: (r.data && r.data.voucher_no) || "" })); onSaved(r.data); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  const lineCols = external ? "1.8fr 80px 100px 1.6fr 1fr auto" : "1.8fr 80px 100px 1fr auto";
  return (
    <Modal open={open} onClose={onClose} width={960}
      title={isReturn ? t("assets.return_title") : t("assets.transfer_title")}
      sub={isReturn ? t("assets.return_sub") : t("assets.transfer_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn><Btn onClick={save} disabled={busy} icon={isReturn ? IcIn : IcTrns}>{busy ? t("assets.saving") : isReturn ? t("assets.return_save") : t("assets.transfer_save")}</Btn></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
        {!isReturn && myWh.length > 0 && (
          <div style={{ gridColumn: "span 2" }}>
            <Seg value={src} onChange={(k) => { setSrc(k); setFrom(""); setLines([newMoveLine()]); setToWh(""); }}
              options={[{ k: "store", l: t("assets.src_store") }, { k: "custody", l: t("assets.src_custody") }]} />
          </div>
        )}
        {canAll && !storeMode && (
          <Field label={t("assets.custodian")} span={2} hint={t("assets.custodian_admin_hint")}>
            <SearchSelect value={cust} onChange={(k) => { setCust(k); setFrom(""); setLines([newMoveLine()]); }} accent={T.ind}
              options={(pickers.users || []).map((u) => ({ id: u.id, name: u.name + (u.role ? ` · ${u.role}` : "") }))} placeholder={t("assets.select_custodian")} />
          </Field>
        )}
        <Field label={storeMode ? t("assets.from_store") : t("assets.from")} hint={hold && groups.length === 0 ? (storeMode ? t("assets.from_store_empty") : t("assets.from_empty_hint")) : undefined}>
          <PickSelect value={from} onChange={(e) => { setFrom(e.target.value); setLines([newMoveLine()]); }} style={inp} disabled={hold == null}>
            <option value="">{hold == null ? t("assets.loading") : t("assets.select")}</option>
            {groups.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("assets.date")}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inp} /></Field>

        {(isReturn || storeMode) ? (
          <Field label={storeMode ? t("assets.to_store") : t("assets.to_warehouse")} span={2}>
            <PickSelect value={toWh} onChange={(e) => setToWh(e.target.value)} style={inp}>
              <option value="">{t("assets.select")}</option>
              {all.filter((w) => !(g && g.warehouse_id && w.id === g.warehouse_id)).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </PickSelect>
          </Field>
        ) : (
          <>
            <div style={{ gridColumn: "span 2", fontSize: 11, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginTop: 4 }}>{t("assets.to_site")}</div>
            <ToSiteFields v={toSite} onChange={setToSite} pickers={pickers} me={me} />
          </>
        )}
      </div>

      <Panel title={t("assets.items")} action={<Btn size="sm" ghost icon={IcAdd} onClick={() => setLines((p) => [...p, newMoveLine()])} disabled={!g}>{t("assets.add_line")}</Btn>}>
        {!g && <Empty>{t("assets.move_pick_from")}</Empty>}
        {g && (
          <>
            <Row head cols={lineCols}><span>{t("assets.item")}</span><span>{t("assets.qty")}</span><span>{t("assets.condition")}</span>{external && <span>{t("assets.charge")}</span>}<span>{t("assets.remarks")}</span><span></span></Row>
            {lines.map((l, i) => {
              const h = stockOf(l.key);
              return (
                <Row key={i} cols={lineCols}>
                  <div>
                    <SearchSelect value={l.key} accent={T.ind} compact
                      onChange={(k) => { const hh = stockOf(k); updLine(i, { ...l, key: k, condition: hh ? hh.bucket : l.condition, qty: hh && hh.tracking_mode === "serialized" ? "1" : l.qty }); }}
                      options={bRows.map((s) => ({ id: s.key, name: `${lineLabel(s)} — ${fmtN(s.have)} ${(s.bucket === "damaged" ? t("assets.damaged") : t("assets.good")).toLowerCase()}` }))}
                      placeholder={t("assets.select_item")} />
                    {h && <div style={{ fontSize: 10, color: h.bucket === "damaged" ? T.amb : T.t4, marginTop: 3 }}>{t("assets.with_you_n", { n: fmtN(h.have), unit: h.unit || "" })}{h.bucket === "damaged" ? ` · ${t("assets.damaged").toLowerCase()}` : ""}</div>}
                  </div>
                  <input value={h && h.tracking_mode === "serialized" ? "1" : l.qty} inputMode="decimal" style={inpSm} disabled={!!(h && h.tracking_mode === "serialized")}
                    onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} />
                  <PickSelect value={l.condition} onChange={(e) => updLine(i, { ...l, condition: e.target.value })} style={inpSm}>
                    {!(h && h.bucket === "damaged") && <option value="good">{t("assets.cond_good")}</option>}
                    <option value="damaged">{t("assets.cond_damaged")}</option>
                    <option value="lost">{t("assets.cond_lost")}</option>
                  </PickSelect>
                  {external && <RentCell ln={l} onChange={(nl) => updLine(i, nl)} enabled />}
                  <input value={l.remarks} onChange={(e) => updLine(i, { ...l, remarks: e.target.value })} style={inpSm} />
                  <Btn size="sm" ghost onClick={() => setLines((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : [newMoveLine()]))}><IcTrash size={12} color={T.red} /></Btn>
                </Row>
              );
            })}
          </>
        )}
      </Panel>
      {isReturn && <div style={{ fontSize: 11, color: T.t4, marginTop: 8 }}>{t("assets.lost_hint")}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 14 }}>
        {!isReturn && !storeMode && <Field label={t("assets.expected_return")} hint={t("assets.expected_return_hint")}><input type="date" value={ret} onChange={(e) => setRet(e.target.value)} style={inp} /></Field>}
        <Field label={t("assets.remarks")}><input value={remarks} onChange={(e) => setRemarks(e.target.value)} style={inp} /></Field>
        <PhotoField value={photo} onChange={setPhoto} pol={pol} />
      </div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════
// REPAIR — vendor ke paas bhejna, aur wahan se wapas laana
// ══════════════════════════════════════════════════════════════════
// Vendor apni tarah ki jagah hai: na godown, na site — sirf
// { holder_type:"repair", holder_id:<party id> }. Vendor app par hai hi nahi,
// isliye repair_out banate hi accepted ho jaata hai (koi accept nahi karega).
// Wapas laane ka haq us godown ka hai jisme cheez aa rahi hai, isliye "kahan"
// wali list bhi wahi warehouses jinka main incharge hoon.
function RepairForm({ open, kind, meta, pickers, me, canAll, onClose, onSaved }) {
  const toast = useToast();
  const isOut = kind === "out";
  const [party, setParty] = useState("");
  const [from, setFrom] = useState("");
  const [toWh, setToWh] = useState("");
  const [date, setDate] = useState(todayStr());
  const [hold, setHold] = useState(null);
  const [lines, setLines] = useState([newMoveLine()]);
  const [cost, setCost] = useState("");
  const [invoice, setInvoice] = useState("");
  const [remarks, setRemarks] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pol = useMovePhotoPolicy(open);

  const all = (meta && meta.warehouses) || [];
  const myIds = (meta && meta.my_warehouse_ids) || [];
  const myWh = canAll ? all : all.filter((w) => myIds.includes(w.id));

  useEffect(() => {
    if (!open) return;
    setParty(""); setFrom(""); setToWh(soleStoreId(myWh)); setDate(todayStr());
    setLines([newMoveLine()]); setCost(""); setInvoice(""); setRemarks(""); setPhoto(""); setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind]);

  // Bhejte waqt: mere godown + meri custody. Laate waqt: jo vendor ke paas pada hai.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setHold(null);
    const calls = isOut
      ? [api.get(`/assets/holdings?custodian_user_id=${me.id}`).catch(() => null),
         ...myWh.map((w) => api.get(`/assets/holdings?warehouse_id=${w.id}`).catch(() => null))]
      : [api.get("/assets/holdings?holder_type=repair").catch(() => null)];
    Promise.all(calls).then((rs) => {
      if (!alive) return;
      const rows = [];
      rs.forEach((r) => { if (r && r.success) rows.push(...(r.data || [])); });
      setHold(rows);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind]);

  // Bhejte waqt source ke groups (godown / kisi ki custody) — Transfer jaisa hi.
  const groups = useMemo(() => {
    if (!isOut) return [];
    const m = new Map();
    for (const h of hold || []) {
      const k = groupKey(h);
      if (!m.has(k)) m.set(k, {
        key: k, warehouse_id: h.warehouse_id, project_id: h.project_id, holder_type: h.holder_type,
        holder_id: h.holder_id, custodian_user_id: h.custodian_user_id,
        label: h.warehouse_id ? `${t("assets.warehouse")} · ${h.warehouse_name || ""}` : `${h.project_name || ""} · ${h.holder_name || ""} (${holderLabel(h.holder_type)})`,
        rows: [],
      });
      m.get(k).rows.push(h);
    }
    return [...m.values()];
  }, [hold, isOut]);

  // Laate waqt sirf wahi vendor dikhte hain jinke paas sach me kuch pada hai.
  const vendors = useMemo(() => {
    if (isOut) return [];
    const m = new Map();
    for (const h of hold || []) {
      if (h.holder_type !== "repair") continue;
      if (!m.has(String(h.holder_id))) m.set(String(h.holder_id), { id: h.holder_id, name: h.repair_party || h.holder_name || "—" });
    }
    return [...m.values()];
  }, [hold, isOut]);

  const g = groups.find((x) => x.key === from);
  const atVendor = useMemo(() => (hold || []).filter((h) => h.holder_type === "repair" && String(h.holder_id) === String(party)), [hold, party]);
  const srcRows = isOut ? (g ? g.rows : []) : atVendor;
  const srcReady = isOut ? !!g : !!party;
  const stockOf = (key) => srcRows.find((h) => String(h.id) === String(key));
  const updLine = (i, v) => setLines((p) => p.map((l, j) => (j === i ? v : l)));

  const save = async () => {
    setError("");
    if (!party) { setError(t("assets.select_repair_vendor")); return; }
    if (isOut && !g) { setError(t("assets.err_from_required")); return; }
    if (!isOut && !toWh) { setError(t("assets.err_warehouse_required")); return; }
    const items = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], h = stockOf(l.key);
      if (!h) { setError(t("assets.err_line_item", { n: i + 1 })); return; }
      const qty = h.tracking_mode === "serialized" ? 1 : Number(l.qty);
      if (!(qty > 0)) { setError(t("assets.err_line_qty", { n: i + 1 })); return; }
      const have = N(h.qty_good) + N(h.qty_damaged);
      if (qty > have) { setError(t("assets.err_line_stock", { n: i + 1, have: fmtN(have) })); return; }
      items.push({ asset_item_id: h.asset_item_id, qty, condition: l.condition || "good", remarks: l.remarks || null });
    }
    const fromLoc = isOut
      ? (g.warehouse_id ? { warehouse_id: g.warehouse_id }
        : { project_id: g.project_id, holder_type: g.holder_type, holder_id: g.holder_id, custodian_user_id: g.custodian_user_id })
      : repairLoc(party);
    if (photoMissing(pol, photo)) { setError(t("assets.err_photo_required")); return; }
    setBusy(true);
    const r = await api.post("/assets/vouchers", {
      type: isOut ? "repair_out" : "repair_in", date, from: fromLoc,
      to: isOut ? repairLoc(party) : { warehouse_id: Number(toWh) }, items,
      repair_cost: cost === "" ? null : Number(cost), invoice_no: invoice || null, remarks: remarks || null,
      photo_url: photo || null,
    });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.voucher_done", { no: (r.data && r.data.voucher_no) || "" })); onSaved(r.data); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  const lineCols = "1.8fr 80px 100px 1fr auto";
  return (
    <Modal open={open} onClose={onClose} width={920}
      title={isOut ? t("assets.repair_out_title") : t("assets.repair_in_title")}
      sub={isOut ? t("assets.repair_out_sub") : t("assets.repair_in_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn>
        <Btn onClick={save} disabled={busy} icon={IcTool}>{busy ? t("assets.saving") : isOut ? t("assets.btn_repair_out") : t("assets.repair_in_save")}</Btn></>}>
      {isOut && hold && hold.length === 0 && <Notice tone="warn">{t("assets.from_empty_hint")}</Notice>}
      {!isOut && hold && vendors.length === 0 && <Notice tone="warn">{t("assets.repair_none_at_vendor")}</Notice>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
        {isOut ? (
          <Field label={t("assets.from")} hint={hold && hold.length === 0 ? t("assets.from_empty_hint") : undefined}>
            <PickSelect value={from} onChange={(e) => { setFrom(e.target.value); setLines([newMoveLine()]); }} style={inp} disabled={hold == null}>
              <option value="">{hold == null ? t("assets.loading") : t("assets.select")}</option>
              {groups.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </PickSelect>
          </Field>
        ) : (
          <Field label={t("assets.repair_vendor")}>
            <SearchSelect value={party} accent={T.ind} onChange={(k) => { setParty(k); setLines([newMoveLine()]); }}
              options={vendors.map((v) => ({ id: v.id, name: v.name }))} placeholder={t("assets.select_repair_vendor")} />
          </Field>
        )}
        <Field label={t("assets.date")}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inp} /></Field>
        {isOut ? (
          <Field label={t("assets.repair_vendor")} span={2}>
            <SearchSelect value={party} onChange={(k) => setParty(k)} accent={T.ind}
              options={(pickers.parties || []).map((p) => ({ id: p.id, name: p.name + (p.type ? ` · ${p.type}` : "") }))} placeholder={t("assets.select_repair_vendor")} />
          </Field>
        ) : (
          <Field label={t("assets.to_warehouse")} span={2} hint={myWh.length ? undefined : t("assets.issue_no_warehouse")}>
            <PickSelect value={toWh} onChange={(e) => setToWh(e.target.value)} style={inp}>
              <option value="">{t("assets.select")}</option>
              {myWh.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </PickSelect>
          </Field>
        )}
      </div>

      <Panel title={t("assets.items")} action={<Btn size="sm" ghost icon={IcAdd} onClick={() => setLines((p) => [...p, newMoveLine()])} disabled={!srcReady}>{t("assets.add_line")}</Btn>}>
        {hold == null && <Spinner />}
        {hold != null && !srcReady && <Empty>{isOut ? t("assets.move_pick_from") : t("assets.repair_in_pick_vendor")}</Empty>}
        {hold != null && srcReady && srcRows.length === 0 && <Empty>{isOut ? t("assets.from_empty_hint") : t("assets.repair_in_empty")}</Empty>}
        {hold != null && srcReady && srcRows.length > 0 && (
          <>
            <Row head cols={lineCols}><span>{t("assets.item")}</span><span>{t("assets.qty")}</span><span>{t("assets.condition")}</span><span>{t("assets.remarks")}</span><span></span></Row>
            {lines.map((l, i) => {
              const h = stockOf(l.key);
              return (
                <Row key={i} cols={lineCols}>
                  <div>
                    <SearchSelect value={l.key} accent={T.ind} compact
                      onChange={(k) => { const hh = stockOf(k); updLine(i, { ...l, key: k, qty: hh && hh.tracking_mode === "serialized" ? "1" : l.qty }); }}
                      options={srcRows.map((s) => ({ id: s.id, name: `${lineLabel(s)} — ${fmtN(s.qty_good)} ${t("assets.good").toLowerCase()}${N(s.qty_damaged) ? `, ${fmtN(s.qty_damaged)} ${t("assets.damaged").toLowerCase()}` : ""}` }))}
                      placeholder={t("assets.select_item")} />
                    {h && <div style={{ fontSize: 10, color: T.t4, marginTop: 3 }}>
                      {t(isOut ? "assets.with_you_n" : "assets.repair_at_n", { n: fmtN(N(h.qty_good) + N(h.qty_damaged)), unit: h.unit || "" })}
                    </div>}
                  </div>
                  <input value={h && h.tracking_mode === "serialized" ? "1" : l.qty} inputMode="decimal" style={inpSm} disabled={!!(h && h.tracking_mode === "serialized")}
                    onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} />
                  <PickSelect value={l.condition} onChange={(e) => updLine(i, { ...l, condition: e.target.value })} style={inpSm}>
                    <option value="good">{t("assets.cond_good")}</option>
                    <option value="damaged">{t("assets.cond_damaged")}</option>
                    {!isOut && <option value="lost">{t("assets.cond_lost")}</option>}
                  </PickSelect>
                  <input value={l.remarks} onChange={(e) => updLine(i, { ...l, remarks: e.target.value })} style={inpSm} />
                  <Btn size="sm" ghost onClick={() => setLines((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : [newMoveLine()]))}><IcTrash size={12} color={T.red} /></Btn>
                </Row>
              );
            })}
          </>
        )}
      </Panel>
      <div style={{ fontSize: 11, color: T.t4, marginTop: 8 }}>{isOut ? t("assets.repair_out_hint") : t("assets.repair_in_hint")}</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12, marginTop: 14 }}>
        <Field label={t("assets.repair_cost")} hint={t("assets.repair_cost_hint")}>
          <input value={cost} inputMode="decimal" placeholder="₹" onChange={(e) => setCost(e.target.value.replace(/[^0-9.]/g, ""))} style={inp} />
        </Field>
        <Field label={t("assets.invoice_no")}><input value={invoice} onChange={(e) => setInvoice(e.target.value)} style={inp} /></Field>
        <Field label={t("assets.remarks")}><input value={remarks} onChange={(e) => setRemarks(e.target.value)} style={inp} /></Field>
        <PhotoField value={photo} onChange={setPhoto} pol={pol} />
      </div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════
// MOVEMENTS — voucher log
// ══════════════════════════════════════════════════════════════════
// Issue History (TASK-30, 10 Dec 2026): itne din se zyada pending = der ho rahi
// hai (server ka STALE_DAYS bhi 2; summary.stale_days se aata hai).
const STALE_DAYS = 2;
// "3 din se pending" / "Aaj se pending" — list me server ka days_pending.
const pendingAge = (days) => (N(days) ? t("assets.pending_age", { n: N(days) }) : t("assets.pending_today"));
// Drawer me: bhejne ke din (IST) se aaj tak.
const pendingDaysOf = (v) => {
  const ms = v && v.created_at ? new Date(v.created_at).getTime() : NaN;
  if (!Number.isFinite(ms)) return null;
  const ist = (x) => { const d = new Date(x + 330 * 60000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  return Math.max(0, Math.round((ist(Date.now()) - ist(ms)) / 864e5));
};
const MOVE_FL = { type: "", status: "", project_id: "", warehouse_id: "", from: "", to: "", for_me: "", by_me: "", stale: "" };

export function MovementsTab({ refreshKey, meta, pickers, canCreate, onIssue, onTransfer, onReturn, onRepairOut, onRepairIn, onOpenVoucher }) {
  // Clear sab hataata hai — for_me / by_me / stale bhi (pehle for_me reh jaata tha).
  const [fl, setFl] = useState(MOVE_FL);
  const [rows, setRows] = useState(null);
  const [summary, setSummary] = useState(null);
  const [next, setNext] = useState(null);          // page.next_before
  const [more, setMore] = useState(false);
  const upd = (k, v) => setFl((p) => ({ ...p, [k]: v }));
  // Bina type ke GRN Movements me nahi (apna tab hai) — server ko bhi yahi
  // batao, taaki ginti (summary) aur page list se mile.
  const query = (extra) => `/assets/vouchers?${qs({ ...fl, no_grn: fl.type ? "" : 1, limit: 300, ...extra })}`;
  const dropGrn = (list) => (fl.type ? list : list.filter((v) => v.type !== "grn"));

  useEffect(() => {
    let alive = true;
    setRows(null); setNext(null);
    api.get(query({ summary: 1 })).then((r) => {
      if (!alive) return;
      const list = r && r.success ? r.data || [] : [];
      setRows(dropGrn(list));
      setSummary(r && r.success ? r.summary || null : null);
      setNext(r && r.page && r.page.has_more ? r.page.next_before : null);
    }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fl, refreshKey]);
  const loadMore = async () => {
    if (!next || more) return;
    setMore(true);
    const r = await api.get(query({ before: next })).catch(() => null);
    setMore(false);
    if (!r || !r.success) return;
    setRows((old) => [...(old || []), ...dropGrn(r.data || [])]);
    setNext(r.page && r.page.has_more ? r.page.next_before : null);
  };
  const box = fl.for_me ? "for_me" : fl.by_me ? "by_me" : "";
  const anyFilter = Object.keys(MOVE_FL).some((k) => fl[k]);
  const sm = summary || {};
  const staleN = N(sm.stale_pending);

  // Voucher number se kisi ko kuch pata nahi chalta — "kya bheja hai" ka
  // apna column (Prafull, 29 Sep 2026).
  const cols = "118px 76px 84px 1.1fr 1.1fr 0.9fr 1.5fr 112px 0.9fr";
  return (
    <Panel title={t("assets.movements_title")}
      action={canCreate && (
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          <Btn size="sm" icon={IcOut} onClick={onIssue}>{t("assets.btn_issue")}</Btn>
          <Btn size="sm" ghost icon={IcTrns} onClick={onTransfer}>{t("assets.btn_transfer")}</Btn>
          <Btn size="sm" ghost icon={IcIn} onClick={onReturn}>{t("assets.btn_return")}</Btn>
          <Btn size="sm" ghost icon={IcTool} onClick={onRepairOut}>{t("assets.btn_repair_out")}</Btn>
          <Btn size="sm" ghost icon={IcTool} onClick={onRepairIn}>{t("assets.btn_repair_in")}</Btn>
        </div>)}>
      <div style={{ display: "flex", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.b1}`, flexWrap: "wrap", alignItems: "center" }}>
        {/* Accept sirf jiske naam voucher hai uska haq hai — wo yahan se apne
            voucher seedha dhoondh leta hai (phone na chale to web par). */}
        {/* "Maine bheja" (TASK-30) — sirf jo maine banaya, kiska accept baaki. */}
        <Seg value={box} onChange={(k) => setFl((p) => ({ ...p, for_me: k === "for_me" ? "1" : "", by_me: k === "by_me" ? "1" : "" }))}
          options={[{ k: "", l: t("assets.all") }, { k: "for_me", l: t("assets.for_me_accept") }, { k: "by_me", l: t("assets.by_me") }]} />
        <PickSelect value={fl.type} onChange={(e) => upd("type", e.target.value)} style={{ ...inp, width: 130 }}>
          <option value="">{t("assets.all_types")}</option>
          <option value="issue">{t("assets.type_issue")}</option>
          <option value="return">{t("assets.type_return")}</option>
          <option value="transfer">{t("assets.type_transfer")}</option>
          <option value="repair_out">{t("assets.type_repair_out")}</option>
          <option value="repair_in">{t("assets.type_repair_in")}</option>
          <option value="adjust">{t("assets.type_adjust")}</option>
          <option value="opening">{t("assets.type_opening")}</option>
          <option value="converted">{t("assets.type_converted")}</option>
          <option value="lost">{t("assets.type_lost")}</option>
          <option value="damage">{t("assets.type_damage")}</option>
          <option value="scrap">{t("assets.type_scrap")}</option>
          <option value="found">{t("assets.type_found")}</option>
        </PickSelect>
        <PickSelect value={fl.status} onChange={(e) => setFl((p) => ({ ...p, status: e.target.value, stale: "" }))} style={{ ...inp, width: 130 }}>
          <option value="">{t("assets.all_status")}</option>
          <option value="pending">{t("assets.status_pending")}</option>
          <option value="accepted">{t("assets.status_accepted")}</option>
          <option value="rejected">{t("assets.status_rejected")}</option>
          <option value="cancelled">{t("assets.status_cancelled")}</option>
        </PickSelect>
        <div style={{ width: 200 }}>
          <SearchSelect value={fl.project_id} onChange={(k) => upd("project_id", k)} accent={T.ind}
            options={[{ id: "", name: t("assets.all_projects") }, ...(pickers.projects || []).map((p) => ({ id: p.id, name: p.name }))]} placeholder={t("assets.all_projects")} />
        </div>
        <PickSelect value={fl.warehouse_id} onChange={(e) => upd("warehouse_id", e.target.value)} style={{ ...inp, width: 160 }}>
          <option value="">{t("assets.all_warehouses")}</option>
          {((meta && meta.warehouses) || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </PickSelect>
        <input type="date" value={fl.from} onChange={(e) => upd("from", e.target.value)} style={{ ...inp, width: 140 }} title={t("assets.from_date")} />
        <input type="date" value={fl.to} onChange={(e) => upd("to", e.target.value)} style={{ ...inp, width: 140 }} title={t("assets.to_date")} />
        {anyFilter && (
          <Btn size="sm" ghost onClick={() => setFl(MOVE_FL)}>{t("assets.clear")}</Btn>
        )}
      </div>
      {/* Ginti — status chhod kar wahi filter. Tap = us status ki list. */}
      {summary && (
        <div data-testid="move-summary" style={{ display: "flex", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.b1}`, flexWrap: "wrap", alignItems: "center" }}>
          {[["pending", T.amb], ["accepted", T.grn], ["rejected", T.red], ["cancelled", T.slt]].map(([k, c]) => {
            const on = fl.status === k && !fl.stale;
            return (
              <button key={k} type="button" onClick={() => setFl((p) => ({ ...p, status: on ? "" : k, stale: "" }))}
                style={{ display: "flex", alignItems: "baseline", gap: 6, padding: "5px 11px", borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
                  border: `1px solid ${on ? c : T.b1}`, background: T.surface }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: N(sm[k]) ? c : T.t4 }}>{fmtN(N(sm[k]))}</span>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{t("assets.status_" + k)}</span>
              </button>
            );
          })}
          <button type="button" data-testid="move-stale" disabled={!staleN && !fl.stale}
            onClick={() => setFl((p) => ({ ...p, status: "", stale: p.stale ? "" : "1" }))}
            style={{ padding: "6px 11px", borderRadius: 8, fontFamily: "inherit", fontSize: 11.5, fontWeight: 700, cursor: staleN || fl.stale ? "pointer" : "default",
              border: `1px solid ${staleN || fl.stale ? T.amb : T.b1}`, background: fl.stale ? T.ambL : T.surface, color: staleN ? T.amb : T.t4 }}>
            {t("assets.stale_pending", { n: N(sm.stale_days) || STALE_DAYS, count: staleN })}
          </button>
        </div>
      )}
      {rows == null && <Spinner />}
      {rows && rows.length === 0 && <Empty>{t("assets.movements_empty")}</Empty>}
      {rows && rows.length > 0 && (
        <Scroll minWidth={1140}>
          <Row head cols={cols}><span>{t("assets.voucher")}</span><span>{t("assets.date")}</span><span>{t("assets.type")}</span><span>{t("assets.from")}</span><span>{t("assets.to")}</span><span>{t("assets.custodian")}</span><span>{t("assets.what_moved")}</span><span>{t("assets.status")}</span><span>{t("assets.created_by")}</span></Row>
          {rows.map((v) => {
            const f = sideText(v, "from"), to = sideText(v, "to");
            return (
              <Row key={v.id} cols={cols} onClick={() => onOpenVoucher(v.id)}>
                <span style={{ fontWeight: 600, color: T.t1 }}>{v.voucher_no}</span>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(v.date)}<DarjTag at={v.created_at} biz={v.date} /></span>
                <span><TypePill ty={v.type} /></span>
                <div style={{ minWidth: 0 }}><div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.main}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{f.sub}</div></div>
                <div style={{ minWidth: 0 }}><div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{to.main}</div><div style={{ fontSize: 10.5, color: T.t4 }}>{to.sub}</div></div>
                <span style={{ fontSize: 11.5 }}>{v.to_custodian_name || v.to_warehouse_name || "—"}</span>
                <div style={{ minWidth: 0 }}>
                  <div title={v.item_summary || v.item_names || ""} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.t2 }}>{v.item_summary || v.item_names || "—"}</div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.req_n_cheez", { n: N(v.line_count) })} · {fmtN(v.total_qty)}</div>
                </div>
                <div>
                  <StatusPill s={v.status} />
                  {/* Kitne din se accept baaki — 2 din se zyada ho to amber. Aadha accept bhi. */}
                  {v.status === "pending" && v.days_pending != null && (
                    <div style={{ fontSize: 10.5, marginTop: 3, color: N(v.days_pending) > STALE_DAYS ? T.amb : T.t4, fontWeight: N(v.days_pending) > STALE_DAYS ? 700 : 400 }}>{pendingAge(v.days_pending)}</div>
                  )}
                  {v.status === "accepted" && v.accepted_qty_total != null && N(v.accepted_qty_total) < N(v.total_qty) && (
                    <div style={{ fontSize: 10.5, marginTop: 3, color: T.amb, fontWeight: 700 }}>{t("assets.accepted_part", { a: fmtN(v.accepted_qty_total), b: fmtN(v.total_qty) })}</div>
                  )}
                </div>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{v.created_by_name || "—"}</span>
              </Row>
            );
          })}
        </Scroll>
      )}
      {rows && rows.length > 0 && next && (
        <div style={{ padding: "10px 14px", textAlign: "center" }}>
          <Btn size="sm" ghost onClick={loadMore} disabled={more}>{more ? t("assets.working") : t("assets.show_more")}</Btn>
        </div>
      )}
    </Panel>
  );
}

// ══════════════════════════════════════════════════════════════════
// GINTI — physical verification
// ══════════════════════════════════════════════════════════════════
// Ledger sirf wahi jaanta hai jo kisi ne likha. Plate toot kar, dab kar ya
// bina voucher ke idhar-udhar ho jaate hain — isliye samay-samay par asli
// ginti karke ledger se milaya jaata hai.
//
// Ek jagah par ek hi khuli ginti reh sakti hai. Kholte hi system ka snapshot
// bandh jaata hai. Band karte waqt sirf gini hui line ka antar adjust voucher
// me jaata hai — bina gini line ko haath nahi lagta.

// Kya ginna hai — store ki ginti jaisa (28 Oct 2026): Saare / Ek category / Chune
// hue. Category aur "Chune hue" ki list us jagah ke asset se banti hai (server ka
// /verifications/scope-items — wahi niyam jo ginti kholte waqt), isliye wahi
// category dikhti hai jiska yahan kuch pada hai.
const verifScopeLabel = (v) => (v.scope === "category" ? t("assets.verify_scope_cat_x", { name: v.scope_value || "—" })
  : v.scope === "items" ? t("assets.verify_scope_items_n", { n: N(v.line_count) }) : t("assets.verify_scope_all"));
const ScopeOpt = ({ on, label, sub, onPick }) => (
  <label style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "9px 11px", borderRadius: 8, cursor: "pointer",
    border: `1.5px solid ${on ? T.ind : T.b1}`, background: on ? T.indL : T.surface, marginBottom: 7 }}>
    <input type="radio" checked={on} onChange={onPick} style={{ marginTop: 2 }} />
    <div><div style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{label}</div><div style={{ fontSize: 11, color: T.t3 }}>{sub}</div></div>
  </label>
);

function NewVerificationModal({ open, meta, pickers, me, onClose, onCreated, onOpenExisting }) {
  const toast = useToast();
  const [where, setWhere] = useState("warehouse");
  const [wh, setWh] = useState("");
  const [site, setSite] = useState({ holder_type: "user" });
  const [date, setDate] = useState(todayStr());
  const [remarks, setRemarks] = useState("");
  const [scope, setScope] = useState("all");
  const [cat, setCat] = useState("");
  const [picked, setPicked] = useState(() => new Set());
  const [q, setQ] = useState("");
  const [placeItems, setPlaceItems] = useState(null);   // null = jagah nahi chuni / load ho raha
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [existing, setExisting] = useState(null);

  const all = (meta && meta.warehouses) || [];
  useEffect(() => {
    if (!open) return;
    setWhere("warehouse"); setWh(soleStoreId(all)); setSite({ holder_type: "user" });
    setDate(todayStr()); setRemarks(""); setError(""); setExisting(null);
    setScope("all"); setCat(""); setPicked(new Set()); setQ("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meta]);

  const locOf = () => (where === "warehouse" ? (wh ? { warehouse_id: Number(wh) } : null)
    : siteLocValid(site) ? siteLocBody(site) : null);
  const locKey = JSON.stringify(locOf());
  // Jagah badli to us jagah ke asset dobara — purani category / chune hue mit jaate hain.
  useEffect(() => {
    setCat(""); setPicked(new Set()); setPlaceItems(null);
    const loc = JSON.parse(locKey);
    if (!open || !loc) return undefined;
    let alive = true;
    api.get(`/assets/verifications/scope-items?${qs(loc)}`)
      .then((r) => { if (alive) setPlaceItems(r && r.success ? r.data || [] : []); })
      .catch(() => { if (alive) setPlaceItems([]); });
    return () => { alive = false; };
  }, [open, locKey]);

  const cats = useMemo(() => {
    const m = new Map();
    for (const i of placeItems || []) if (i.category_id) m.set(i.category_id, { id: i.category_id, name: i.category, n: (m.get(i.category_id)?.n || 0) + 1 });
    return [...m.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [placeItems]);
  const ql = q.trim().toLowerCase();
  const shown = (placeItems || []).filter((i) => !ql
    || [i.name, i.spec, i.code].some((x) => String(x || "").toLowerCase().includes(ql)));
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const save = async () => {
    setError(""); setExisting(null);
    let loc;
    if (where === "warehouse") {
      if (!wh) { setError(t("assets.err_warehouse_required")); return; }
      loc = { warehouse_id: Number(wh) };
    } else {
      if (!siteLocValid(site)) { setError(t("assets.err_to_required")); return; }
      loc = siteLocBody(site);
    }
    if (scope === "category" && !cat) { setError(t("assets.verify_pick_cat_err")); return; }
    if (scope === "items" && !picked.size) { setError(t("assets.verify_pick_items_err")); return; }
    setBusy(true);
    const r = await api.post("/assets/verifications", { ...loc, date, remarks: remarks || null, scope,
      category_id: scope === "category" ? Number(cat) : undefined,
      item_ids: scope === "items" ? [...picked] : undefined });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); onCreated(r.data); onClose(); return; }
    setError((r && r.message) || t("assets.save_failed"));
    // 409 — is jagah ki ek ginti pehle se khuli hai; server uska id bhejta hai.
    if (r && r.data && r.data.id) setExisting(r.data.id);
  };

  return (
    <Modal open={open} onClose={onClose} width={640} title={t("assets.verify_new")} sub={t("assets.verify_new_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn>
        {existing && <Btn ghost onClick={() => { onOpenExisting(existing); onClose(); }}>{t("assets.verify_open_existing")}</Btn>}
        <Btn onClick={save} disabled={busy} icon={IcCount}>{busy ? t("assets.saving") : t("assets.verify_start")}</Btn></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label={t("assets.verify_pick_place")} span={2}>
          <Seg value={where} onChange={(k) => { setWhere(k); setError(""); setExisting(null); }}
            options={[{ k: "warehouse", l: t("assets.warehouse") }, { k: "site", l: t("assets.site") }]} />
        </Field>
        {where === "warehouse" ? (
          <Field label={t("assets.warehouse")} span={2}>
            <PickSelect value={wh} onChange={(e) => setWh(e.target.value)} style={inp}>
              <option value="">{t("assets.select")}</option>
              {all.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </PickSelect>
          </Field>
        ) : <ToSiteFields v={site} onChange={setSite} pickers={pickers} me={me} />}
        <Field label={t("assets.date")}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inp} /></Field>
        <Field label={t("assets.remarks")}><input value={remarks} onChange={(e) => setRemarks(e.target.value)} style={inp} /></Field>
      </div>

      <div style={{ fontSize: 11, color: T.t3, fontWeight: 600, margin: "14px 0 6px" }}>{t("assets.verify_scope_q")}</div>
      {placeItems == null ? (
        <div style={{ fontSize: 11.5, color: T.t4, marginBottom: 8 }}>{locOf() ? t("assets.verify_items_loading") : t("assets.verify_place_first")}</div>
      ) : placeItems.length === 0 ? (
        <div style={{ fontSize: 11.5, color: T.amb, marginBottom: 8 }}>{t("assets.verify_place_empty")}</div>
      ) : null}
      <ScopeOpt on={scope === "all"} onPick={() => setScope("all")} label={t("assets.verify_scope_all")}
        sub={placeItems && placeItems.length ? t("assets.verify_scope_all_sub_n", { n: placeItems.length }) : t("assets.verify_scope_all_sub")} />
      <ScopeOpt on={scope === "category"} onPick={() => setScope("category")} label={t("assets.verify_scope_cat")} sub={t("assets.verify_scope_cat_sub")} />
      {scope === "category" && (
        <PickSelect value={cat} onChange={(e) => setCat(e.target.value)} style={{ ...inp, marginBottom: 10 }}>
          <option value="">{t("assets.verify_pick_cat")}</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{t("assets.verify_cat_opt", { name: c.name, n: c.n })}</option>)}
        </PickSelect>
      )}
      <ScopeOpt on={scope === "items"} onPick={() => setScope("items")} label={t("assets.verify_scope_items")} sub={t("assets.verify_scope_items_sub")} />
      {scope === "items" && (
        <div style={{ border: `1px solid ${T.b1}`, borderRadius: 8, marginBottom: 10 }}>
          <div style={{ padding: 8, borderBottom: `1px solid ${T.b1}`, display: "flex", gap: 8, alignItems: "center" }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("assets.verify_search_item")} style={{ ...inpSm, flex: 1 }} />
            <span style={{ fontSize: 11, color: T.t3, whiteSpace: "nowrap" }}>{t("assets.verify_picked_n", { n: picked.size })}</span>
          </div>
          <div style={{ maxHeight: 220, overflowY: "auto" }}>
            {(placeItems || []).length > 0 && shown.length === 0 && <div style={{ padding: 12, fontSize: 12, color: T.t4, textAlign: "center" }}>{t("assets.verify_no_match")}</div>}
            {shown.map((i) => (
              <label key={i.asset_item_id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 10px", borderTop: `1px solid ${T.b1}`, cursor: "pointer", fontSize: 12 }}>
                <input type="checkbox" checked={picked.has(i.asset_item_id)} onChange={() => toggle(i.asset_item_id)} />
                <span style={{ flex: 1, minWidth: 0, color: T.t1 }}>
                  {i.name}{i.spec ? <span style={{ color: T.t3 }}> {i.spec}</span> : null}
                  {i.code ? <span style={{ fontSize: 10.5, color: T.t4, fontFamily: "monospace" }}> · {i.code}</span> : null}
                </span>
                <span style={{ color: T.t4, whiteSpace: "nowrap" }}>
                  {fmtN(i.qty_good)}{N(i.qty_damaged) ? <span style={{ color: T.amb }}> · {t("assets.verify_n_toota", { n: fmtN(i.qty_damaged) })}</span> : null} {i.unit || ""}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
      <div style={{ marginTop: 14 }}><Notice>{t("assets.verify_snapshot_hint")}</Notice></div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

function VerificationDrawer({ id, me, isAdmin, canApprove, onClose, onChanged, onOpenVoucher }) {
  const toast = useToast();
  const [v, setV] = useState(null);
  const [failed, setFailed] = useState("");
  const [edit, setEdit] = useState({});          // line id → { g, d, r } — sirf jo haath se badla
  const [note, setNote] = useState("");          // poori ginti ka note (kya kam/zyada aur kyun)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");                // store ki ginti jaisa: khoj + "Sirf farak wale" (28 Oct 2026)
  const [onlyDiff, setOnlyDiff] = useState(false);

  const load = useCallback(async () => {
    setFailed("");
    const r = await api.get(`/assets/verifications/${id}`).catch(() => null);
    if (r && r.success) { setV(r.data); setNote(r.data.remarks || ""); }
    else { setV(null); setFailed((r && r.message) || t("assets.verify_load_failed")); }
  }, [id]);
  useEffect(() => { setV(null); setEdit({}); setError(""); load(); }, [load]);

  const draft = v && v.status === "draft";
  const pending = v && v.status === "pending";
  const canCount = !!(v && v.can_count);
  // Approve / wapas bhejna = Assets ka Approve tick (5 Oct 2026 se Edit ki
  // shart hati). Wahi jaanch server par bhi; yahan sirf button chhupane ke liye.
  const canDecide = !!(pending && canApprove);
  const canCancel = !!((draft || pending) && v && (isAdmin || v.created_by === me.id));

  // Line ki abhi ki value: pehle jo haath se bhara, warna server se aayi.
  const cellOf = (ln) => {
    const e = edit[ln.id] || {};
    return {
      g: e.g !== undefined ? e.g : (ln.counted_good == null ? "" : String(Number(ln.counted_good))),
      d: e.d !== undefined ? e.d : (ln.counted_damaged == null ? "" : String(Number(ln.counted_damaged))),
      r: e.r !== undefined ? e.r : (ln.remarks || ""),
    };
  };
  const setCell = (ln, k, val) => setEdit((p) => ({ ...p, [ln.id]: { ...cellOf(ln), ...(p[ln.id] || {}), [k]: val } }));

  // Server aur app wala hi niyam: do me se ek bhi box bhara = line gini gayi,
  // khaali doosra = 0. Dono khaali = abhi gina nahi. Pehle yahan "Theek" khaali
  // hote hi dono null jaate — sirf "Toota: 2" bharne wale ki ginti web par
  // chupchaap "gini nahi" reh jaati, jabki app par wahi ginti lag jaati.
  const blank = (x) => x === "" || x === undefined || x === null;
  const itemsPayload = () => Object.keys(edit).map((lid) => {
    const e = edit[lid];
    const counted = !blank(e.g) || !blank(e.d);
    return { id: Number(lid), counted_good: counted ? (blank(e.g) ? 0 : Number(e.g)) : null,
             counted_damaged: counted ? (blank(e.d) ? 0 : Number(e.d)) : null, remarks: e.r };
  });
  const took = (r) => { toast.success(r.message || t("assets.saved")); setEdit({}); setV(r.data); setNote((r.data && r.data.remarks) || ""); onChanged(); };

  const saveCount = async () => {
    setError("");
    if (!Object.keys(edit).length && note === (v.remarks || "")) { setError(t("assets.verify_nothing_changed")); return; }
    setBusy(true);
    const r = await api.put(`/assets/verifications/${v.id}/count`, { items: itemsPayload(), remarks: note });
    setBusy(false);
    if (r && r.success) took(r);
    else setError((r && r.message) || t("assets.save_failed"));
  };

  // Bhejne se pehle jo screen par bhara hai wo save ho jaata hai — aadmi ko do
  // button dabane ki zaroorat na pade.
  const doSubmit = async () => {
    setError("");
    setBusy(true);
    if (Object.keys(edit).length) {
      const saved = await api.put(`/assets/verifications/${v.id}/count`, { items: itemsPayload(), remarks: note });
      if (!(saved && saved.success)) { setBusy(false); setError((saved && saved.message) || t("assets.save_failed")); return; }
      setEdit({});
    }
    const r = await api.post(`/assets/verifications/${v.id}/submit`, { remarks: note });
    setBusy(false);
    if (r && r.success) took(r);
    else setError((r && r.message) || t("assets.action_failed"));
  };

  const doApprove = async () => {
    const ask = window.confirmAsync || ((m) => Promise.resolve(window.confirm(m)));
    if (!(await ask(t("assets.verify_approve_confirm")))) return;
    setBusy(true);
    const r = await api.post(`/assets/verifications/${v.id}/approve`, {});
    setBusy(false);
    if (r && r.success) took(r);
    else toast.error((r && r.message) || t("assets.action_failed"));
  };

  const doReject = async () => {
    const ask = window.promptAsync || ((m) => Promise.resolve(window.prompt(m)));
    const reason = await ask(t("assets.verify_reject_ask"));
    if (!reason || !String(reason).trim()) return;
    setBusy(true);
    const r = await api.post(`/assets/verifications/${v.id}/reject`, { reason: String(reason).trim() });
    setBusy(false);
    if (r && r.success) took(r);
    else toast.error((r && r.message) || t("assets.action_failed"));
  };
  const doCancel = async () => {
    if (!window.confirm(t("assets.verify_cancel_confirm"))) return;
    setBusy(true);
    const r = await api.post(`/assets/verifications/${v.id}/cancel`, {});
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); onChanged(); onClose(); }
    else toast.error((r && r.message) || t("assets.action_failed"));
  };

  const w = verifWhere(v);
  const cols = "1.6fr 112px 76px 76px 78px 1.3fr";
  // Har line ka hisaab ek jagah — upar ka counter, "Sirf farak wale" aur row teeno isi se.
  const lineInfo = (ln) => {
    const c = cellOf(ln);
    // System: save ho chuki line par wahi jo save ke waqt ledger me tha; bina
    // gini ya abhi badli line par ledger ka abhi ka stock — save hote hi server
    // wahi likhta hai. Isliye ginti ke beech hua issue/return farq nahi banata.
    const hasCur = draft && ln.current_good != null;
    const saved = ln.counted_good != null, edited = !!edit[ln.id];
    const useCur = hasCur && (edited || !saved);
    const sg = useCur ? N(ln.current_good) : N(ln.system_good), sd = useCur ? N(ln.current_damaged) : N(ln.system_damaged);
    const movedAfter = hasCur && saved && !edited && (N(ln.current_good) !== N(ln.system_good) || N(ln.current_damaged) !== N(ln.system_damaged));
    const counted = c.g !== "" || c.d !== "";
    const cg = counted ? (c.g === "" ? 0 : Number(c.g)) : 0, cd = counted ? (c.d === "" ? 0 : Number(c.d)) : 0;
    const net = counted ? (cg + cd) - (sg + sd) : null;
    const condChanged = counted && net === 0 && cg !== sg;
    const off = counted && (net !== 0 || condChanged);
    // Jiski ginti alag mili uspar wajah bina ginti bheji nahi jaati.
    const needNote = !!draft && canCount && off && !String(c.r || "").trim();
    return { c, sg, sd, movedAfter, counted, net, condChanged, off, needNote };
  };
  const lines = v ? (v.items || []).map((ln) => [ln, lineInfo(ln)]) : [];
  const countedN = lines.filter(([, x]) => x.counted).length;
  const diffN = lines.filter(([, x]) => x.off).length;
  const ql = q.trim().toLowerCase();
  const shownLines = lines.filter(([ln, x]) => (!ql || [ln.name, ln.spec, ln.code].some((s) => String(s || "").toLowerCase().includes(ql)))
    && (!onlyDiff || x.off));
  const cell = (ln, k, val) => (
    <input value={val} inputMode="decimal" placeholder="—" readOnly={!canCount}
      title={t(k === "g" ? "assets.verify_h_good" : "assets.verify_h_damaged")}
      onChange={(e) => setCell(ln, k, e.target.value.replace(/[^0-9.]/g, ""))}
      style={{ ...inpSm, textAlign: "right", background: canCount ? T.surface : T.surfaceB }} />
  );
  const footer = !v ? <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
    : <>
        <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
        {canCancel && <Btn ghost onClick={doCancel} disabled={busy} style={{ color: T.red }}>{t("assets.verify_cancel_btn")}</Btn>}
        {draft && canCount && <Btn ghost onClick={saveCount} disabled={busy}>{busy ? t("assets.saving") : t("assets.verify_save_count")}</Btn>}
        {draft && canCount && <Btn c={T.blu} onClick={doSubmit} disabled={busy}>{busy ? t("assets.saving") : t("assets.verify_submit_btn")}</Btn>}
        {canDecide && <Btn ghost onClick={doReject} disabled={busy} style={{ color: T.red }}>{t("assets.verify_reject_btn")}</Btn>}
        {canDecide && <Btn c={T.grn} icon={IcChk} onClick={doApprove} disabled={busy}>{t("assets.verify_approve_btn")}</Btn>}
      </>;

  return (
    <Drawer open onClose={onClose} width={940}
      title={v ? v.verification_no : t("assets.tab_verify")}
      head={v ? <Pill label={verifStatusLabel(v.status)} {...verifTone(v.status)} /> : null}
      sub={v ? `${fmtD(v.date)} · ${t("assets.created_by")}: ${v.created_by_name || "—"}${v.closed_by_name ? ` · ${t("assets.closed_by")}: ${v.closed_by_name}` : ""}` : ""}
      footer={footer}>
      {!v && !failed && <Spinner />}
      {failed && <Empty>{failed}</Empty>}
      {v && (
        <>
          {draft && canCount && <Notice>{t("assets.verify_null_hint")}</Notice>}
          {draft && !canCount && <Notice tone="warn">{t("assets.verify_readonly")}</Notice>}
          {draft && v.reject_reason && <Notice tone="warn">{t("assets.verify_rejected_note", { reason: v.reject_reason })}</Notice>}
          {pending && <Notice tone="warn">{t("assets.verify_pending_note", { by: v.submitted_by_name || "—" })}</Notice>}
          {v.status === "closed" && (
            <Notice>{v.adjust_voucher_no ? t("assets.verify_closed_diff_note", { no: v.adjust_voucher_no }) : t("assets.verify_closed_ok_note")}</Notice>
          )}
          {v.status === "cancelled" && <Notice tone="warn">{t("assets.verify_cancelled_note")}</Notice>}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, padding: "12px 14px", background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, marginBottom: 14 }}>
            <KV k={t("assets.verify_place")} v={<span>{w.main}{w.sub ? <span style={{ display: "block", fontSize: 11, color: T.t3, fontWeight: 400 }}>{w.sub}</span> : null}</span>} />
            <KV k={t("assets.custodian")} v={v.custodian_name} />
            <KV k={t("assets.verify_scope")} v={verifScopeLabel(v)} />
            <KV k={t("assets.verify_pending")} v={<span style={{ color: N(v.pending_count) ? T.amb : T.t1 }}>{fmtN(v.pending_count)}</span>} />
            <KV k={t("assets.verify_diff")} v={<span style={{ color: N(v.diff_count) ? T.red : T.t1 }}>
              {fmtN(v.diff_count)}
              {N(v.net_qty) !== 0 && <span style={{ display: "block", fontSize: 11, fontWeight: 400, color: T.t3 }}>
                {t("assets.verify_net")}: {N(v.net_qty) > 0 ? "+" : ""}{fmtN(v.net_qty)}
              </span>}
            </span>} />
            <KV k={t("assets.verify_adjust_voucher")} v={v.adjust_voucher_no
              ? <span onClick={() => onOpenVoucher(v.adjust_voucher_id)} style={{ color: T.ind, cursor: "pointer" }}>{v.adjust_voucher_no}</span>
              : null} />
          </div>

          {/* Store ki ginti jaisa (28 Oct 2026): khoj, "Sirf farak wale", aur kitne gine / kitno me farak. */}
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("assets.verify_search_item")} style={{ ...inpSm, width: 240 }} />
            <label style={{ fontSize: 12, color: T.t2, display: "flex", gap: 5, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> {t("assets.verify_only_diff")}
            </label>
            <div style={{ flex: 1 }} />
            <span style={{ fontSize: 12, color: T.t3 }}>{t("assets.verify_counter", { done: countedN, total: lines.length })}</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: diffN ? T.amb : T.t4 }}>{t("assets.verify_diff_n", { n: diffN })}</span>
          </div>
          <div style={{ border: `1px solid ${T.b1}`, borderRadius: 10, overflow: "hidden", background: T.surface }}>
            <Scroll minWidth={760}>
              <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: cols, gap: 6, padding: "8px 14px", background: "#1E293B" }}>
                {[t("assets.item"), t("assets.verify_h_system"), t("assets.verify_h_good"), t("assets.verify_h_damaged"), t("assets.verify_h_diff"), t("assets.verify_h_note")].map((h, i) => (
                  <div key={i} style={{ fontSize: 9.5, fontWeight: 700, color: "rgba(255,255,255,.6)", textTransform: "uppercase", letterSpacing: ".3px", textAlign: i >= 2 && i <= 4 ? "right" : "left" }}>{h}</div>
                ))}
              </div>
              {shownLines.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 12, color: T.t4 }}>{t("assets.verify_no_match")}</div>}
              {shownLines.map(([ln, x], idx) => (
                <div key={ln.id} style={{ display: "grid", gridTemplateColumns: cols, gap: 6, padding: "8px 14px", alignItems: "start",
                  borderBottom: `1px solid ${T.b1}`, background: idx % 2 ? T.surfaceB : T.surface,
                  borderLeft: `3px solid ${!x.counted ? "transparent" : x.needNote ? T.red : x.off ? T.amb : T.grn}` }}>
                  <div style={{ minWidth: 0, paddingTop: 3 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{ln.name}{ln.spec ? <span style={{ fontWeight: 400, color: T.t3 }}> {ln.spec}</span> : null}</div>
                    <div style={{ fontSize: 10, color: T.t4 }}>{[ln.code, ln.unit, trackLabel(ln.tracking_mode)].filter(Boolean).join(" · ")}</div>
                    {/* Dono box khaali = abhi gina nahi. Ek bhi bhara to khaali doosra 0 (server aur app jaisa). */}
                    {!x.counted && draft && canCount && <span style={{ fontSize: 9.5, fontWeight: 700, color: T.amb }}>{t("assets.verify_not_counted")}</span>}
                  </div>
                  <div style={{ fontSize: 11.5, color: T.t2, paddingTop: 6 }}>
                    {fmtN(x.sg)} · <span style={{ color: T.amb }}>{fmtN(x.sd)}</span>
                    {x.movedAfter && <div style={{ fontSize: 10, color: T.amb }}>{t("assets.verify_moved_after_count", { n: fmtN(N(ln.current_good) + N(ln.current_damaged)) })}</div>}
                  </div>
                  {cell(ln, "g", x.c.g)}
                  {cell(ln, "d", x.c.d)}
                  <div style={{ textAlign: "right", paddingTop: 5 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: x.net == null ? T.t4 : x.net < 0 ? T.red : x.net > 0 ? T.blu : x.condChanged ? T.amb : T.grn }}>
                      {x.net == null ? "—" : x.net > 0 ? `+${fmtN(x.net)}` : fmtN(x.net)}
                    </div>
                    {x.condChanged && <div style={{ fontSize: 10, color: T.amb }}>{t("assets.verify_cond_changed")}</div>}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <input value={x.c.r} readOnly={!draft || !canCount}
                      placeholder={x.off ? t("assets.verify_line_note_ph") : ""}
                      style={{ ...inpSm, borderColor: x.needNote ? T.red : T.b1, background: draft && canCount ? T.surface : T.surfaceB }}
                      onChange={(e) => setCell(ln, "r", e.target.value)} />
                    {x.needNote && <div style={{ fontSize: 10, color: T.red, marginTop: 2 }}>{t("assets.verify_line_note_req")}</div>}
                    {/* Ginti ki kami sudhaar maani jaati hai, gum nahi — sach me gum hai to Gum report pehle. */}
                    {draft && canCount && x.net != null && x.net < 0 && <div style={{ fontSize: 10, color: T.t4, marginTop: 2 }}>{t("assets.verify_lost_hint")}</div>}
                  </div>
                </div>
              ))}
            </Scroll>
          </div>
          {draft && canCount ? (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: N(v.diff_count) && !String(note || "").trim() ? T.red : T.t2, marginBottom: 4 }}>
                {t("assets.verify_note_label")}
              </div>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("assets.verify_note_ph")}
                style={{ ...inp, minHeight: 58, resize: "vertical" }} />
            </div>
          ) : v.remarks ? (
            <div style={{ fontSize: 11.5, color: T.t3, marginTop: 10 }}>{t("assets.verify_note_label")}: {v.remarks}</div>
          ) : null}

          {/* Ginti ka permanent record — kab bheji, kisne approve/wapas ki, kya wajah thi. */}
          {(v.log || []).length > 0 && (
            <div style={{ marginTop: 14 }}>
              <Panel title={t("assets.verify_trail")}>
                {v.log.map((e, i) => (
                  <div key={i} style={{ padding: "9px 14px", fontSize: 11.5, borderBottom: i < v.log.length - 1 ? `1px solid ${T.b1}` : "none" }}>
                    <div style={{ fontWeight: 700, color: T.t2 }}>
                      {t("assets.verify_log_" + e.action)}
                      <span style={{ fontWeight: 400, color: T.t4 }}> · {e.by_name || "—"} · {fmtD(e.created_at)}</span>
                    </div>
                    <div style={{ color: T.t3, marginTop: 2 }}>
                      {t("assets.verify_log_diff", { n: fmtN(e.diff_count), net: `${N(e.net_qty) > 0 ? "+" : ""}${fmtN(e.net_qty)}` })}
                      {e.note ? ` · ${e.note}` : ""}
                    </div>
                  </div>
                ))}
              </Panel>
            </div>
          )}
          <ErrBox>{error}</ErrBox>
        </>
      )}
    </Drawer>
  );
}

function VerificationsTab({ refreshKey, meta, pickers, canCreate, onNew, onOpen, onOpenVoucher }) {
  const [fl, setFl] = useState({ status: "", warehouse_id: "", project_id: "", mine: "" });
  const [rows, setRows] = useState(null);
  const upd = (k, v) => setFl((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    let alive = true;
    setRows(null);
    api.get(`/assets/verifications?${qs(fl)}`).then((r) => { if (alive) setRows(r && r.success ? r.data || [] : []); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [fl, refreshKey]);

  const cols = "118px 78px 1.3fr 1fr 1.1fr 84px 56px 56px 70px 112px";
  return (
    <Panel title={t("assets.verify_title")} action={canCreate && <Btn size="sm" icon={IcAdd} onClick={onNew}>{t("assets.verify_new")}</Btn>}>
      <div style={{ display: "flex", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.b1}`, flexWrap: "wrap", alignItems: "center" }}>
        <Seg value={fl.mine} onChange={(k) => upd("mine", k)} options={[{ k: "", l: t("assets.all") }, { k: "1", l: t("assets.verify_mine") }]} />
        <PickSelect value={fl.status} onChange={(e) => upd("status", e.target.value)} style={{ ...inp, width: 140 }}>
          <option value="">{t("assets.all_status")}</option>
          <option value="draft">{t("assets.verify_draft")}</option>
          <option value="pending">{t("assets.verify_pending_status")}</option>
          <option value="closed">{t("assets.verify_closed")}</option>
          <option value="cancelled">{t("assets.status_cancelled")}</option>
        </PickSelect>
        <PickSelect value={fl.warehouse_id} onChange={(e) => upd("warehouse_id", e.target.value)} style={{ ...inp, width: 160 }}>
          <option value="">{t("assets.all_warehouses")}</option>
          {((meta && meta.warehouses) || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </PickSelect>
        <div style={{ width: 200 }}>
          <SearchSelect value={fl.project_id} onChange={(k) => upd("project_id", k)} accent={T.ind}
            options={[{ id: "", name: t("assets.all_projects") }, ...(pickers.projects || []).map((p) => ({ id: p.id, name: p.name }))]} placeholder={t("assets.all_projects")} />
        </div>
        {(fl.status || fl.warehouse_id || fl.project_id || fl.mine) && (
          <Btn size="sm" ghost onClick={() => setFl({ status: "", warehouse_id: "", project_id: "", mine: "" })}>{t("assets.clear")}</Btn>
        )}
      </div>
      {rows == null && <Spinner />}
      {rows && rows.length === 0 && (
        <Empty>{t("assets.verify_empty")}<br /><span style={{ fontSize: 11.5 }}>{t("assets.verify_empty_hint")}</span></Empty>
      )}
      {rows && rows.length > 0 && (
        <Scroll minWidth={1100}>
          <Row head cols={cols}>
            <span>{t("assets.verify_no")}</span><span>{t("assets.date")}</span><span>{t("assets.verify_place")}</span><span>{t("assets.verify_scope")}</span><span>{t("assets.verify_owner")}</span>
            <span>{t("assets.status")}</span><span>{t("assets.lines")}</span><span>{t("assets.verify_pending")}</span><span>{t("assets.verify_diff")}</span><span>{t("assets.verify_adjust_voucher")}</span>
          </Row>
          {rows.map((v) => {
            const w = verifWhere(v);
            return (
              <Row key={v.id} cols={cols} onClick={() => onOpen(v.id)}>
                <span style={{ fontWeight: 600, color: T.t1 }}>{v.verification_no}</span>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(v.date)}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{w.main}</div>
                  <div style={{ fontSize: 10.5, color: T.t4 }}>{w.sub}</div>
                </div>
                <span style={{ fontSize: 11.5, color: T.t2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{verifScopeLabel(v)}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.custodian_name || v.created_by_name || "—"}</div>
                  {v.custodian_name && v.created_by_name && <div style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.created_by")}: {v.created_by_name}</div>}
                </div>
                <span><Pill label={verifStatusLabel(v.status)} {...verifTone(v.status)} /></span>
                <span>{fmtN(v.line_count)}</span>
                <span style={{ color: N(v.pending_count) ? T.amb : T.t4 }}>{fmtN(v.pending_count)}</span>
                <span style={{ color: N(v.diff_count) ? T.red : T.t4 }}>{fmtN(v.diff_count)}</span>
                {v.adjust_voucher_no
                  ? <span style={{ color: T.ind, fontWeight: 600 }} onClick={(e) => { e.stopPropagation(); onOpenVoucher(v.adjust_voucher_id); }}>{v.adjust_voucher_no}</span>
                  : <span style={{ color: T.t4 }}>—</span>}
              </Row>
            );
          })}
        </Scroll>
      )}
    </Panel>
  );
}

// ══════════════════════════════════════════════════════════════════
// RENT — worker/subcon ke paas jo rent par pada hai
// ══════════════════════════════════════════════════════════════════
// SIRF REPORT. Yahan se koi entry kisi ledger me nahi jaati aur kisi ke
// paise apne aap nahi kate — kaatna hai to Finance se haath se karna hoga.
const monthStart = () => todayStr().slice(0, 8) + "01";

function RentTab({ refreshKey }) {
  const [range, setRange] = useState({ from: monthStart(), to: todayStr() });
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    api.get(`/assets/rent-report?${qs(range)}`).then((r) => { if (alive) setData(r && r.success ? r.data || {} : {}); })
      .catch(() => { if (alive) setData({}); });
    return () => { alive = false; };
  }, [range, refreshKey]);

  const cols = "1.5fr 1fr 60px 110px 56px 100px 1.2fr 1fr 80px";
  const holders = (data && data.by_holder) || [];
  return (
    <>
      <Panel title={t("assets.rent_title")} style={{ marginBottom: 14 }}
        action={
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <input type="date" value={range.from} title={t("assets.from_date")} style={{ ...inp, width: 148 }}
              onChange={(e) => setRange((p) => ({ ...p, from: e.target.value }))} />
            <input type="date" value={range.to} title={t("assets.to_date")} style={{ ...inp, width: 148 }}
              onChange={(e) => setRange((p) => ({ ...p, to: e.target.value }))} />
          </div>}>
        <div style={{ padding: "13px 15px", display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, color: T.t4, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".5px" }}>{t("assets.rent_total")}</span>
          <b style={{ fontSize: 22, color: T.t1, lineHeight: 1 }}>{data ? rupee(N(data.total)) : "—"}</b>
          {data && data.from && <span style={{ fontSize: 11.5, color: T.t3 }}>{t("assets.rent_period", { from: fmtD(data.from), to: fmtD(data.to) })}</span>}
        </div>
      </Panel>
      <Notice>{t("assets.rent_note")}</Notice>

      {data == null && <Spinner />}
      {data && holders.length === 0 && <Panel><Empty>{t("assets.rent_empty")}</Empty></Panel>}
      {holders.map((g) => (
        <Panel key={`${g.holder_type}:${g.holder_id}`} style={{ marginBottom: 12 }}
          title={<span>{g.holder_name || "—"} <span style={{ fontSize: 10.5, color: T.t3, fontWeight: 600 }}>· {holderLabel(g.holder_type)}</span></span>}
          action={<b style={{ fontSize: 13.5, color: T.t1 }}>{rupee(N(g.amount))}</b>}>
          <Scroll minWidth={980}>
            <Row head cols={cols}>
              <span>{t("assets.item")}</span><span>{t("assets.spec")}</span><span>{t("assets.qty")}</span><span>{t("assets.rate")}</span>
              <span>{t("assets.rent_days")}</span><span>{t("assets.amount")}</span><span>{t("assets.project")}</span><span>{t("assets.custodian")}</span><span>{t("assets.since")}</span>
            </Row>
            {(g.lines || []).map((l, i) => (
              <Row key={`${l.asset_item_id}-${i}`} cols={cols}>
                <div>
                  <div style={{ fontWeight: 600, color: T.t1 }}>{l.name}</div>
                  {l.code && <div style={{ fontSize: 10.5, color: T.t4, fontFamily: "monospace" }}>{l.code}</div>}
                </div>
                <span style={{ color: T.t3 }}>{l.spec || "—"}</span>
                <span>{fmtN(l.qty)} <span style={{ fontSize: 10.5, color: T.t4 }}>{l.unit || ""}</span></span>
                <span style={{ fontSize: 11.5 }}>{rupee(l.rate)}/{t(l.rent_basis === "month" ? "assets.basis_month" : "assets.basis_day")}</span>
                <span>{fmtN(l.days)}</span>
                <span style={{ fontWeight: 700, color: T.t1 }}>{rupee(l.amount)}</span>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{l.project_name || "—"}</span>
                <span style={{ fontSize: 11.5, color: T.t3 }}>{l.custodian_name || "—"}</span>
                <div style={{ fontSize: 11.5, color: T.t3 }}>
                  {fmtD(l.since_date)}
                  {/* Rent ab har lot ka alag — period me wapas/aage gaya ho to kab tak raha */}
                  {l.out_date && <div style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.rent_left_on", { date: fmtD(l.out_date) })}</div>}
                </div>
              </Row>
            ))}
          </Scroll>
        </Panel>
      ))}
    </>
  );
}

// ══════════════════════════════════════════════════════════════════
// CUSTODY — kahan kya, kiske paas
// ══════════════════════════════════════════════════════════════════
function CustodyTab({ refreshKey, meta, pickers, onOpenItem }) {
  const [view, setView] = useState("project");
  const [pick, setPick] = useState("");
  const [holderType, setHolderType] = useState("");
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let alive = true;
    setRows(null);
    api.get("/assets/holdings").then((r) => { if (alive) setRows(r && r.success ? r.data || [] : []); }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [refreshKey]);

  const keyOf = (h) => view === "project" ? (h.project_id ? `${h.project_id}` : "")
    : view === "custodian" ? (h.custodian_user_id ? `${h.custodian_user_id}` : "")
    : view === "holder" ? (["worker", "subcon"].includes(h.holder_type) ? `${h.holder_type}:${h.holder_id}` : "")
    : (h.warehouse_id ? `${h.warehouse_id}` : "");
  const nameOf = (h) => view === "project" ? h.project_name : view === "custodian" ? h.custodian_name
    : view === "holder" ? `${h.holder_name || "—"} · ${holderLabel(h.holder_type)}` : h.warehouse_name;

  const groups = useMemo(() => {
    const m = new Map();
    for (const h of rows || []) {
      const k = keyOf(h);
      if (!k) continue;
      if (view === "holder" && holderType && h.holder_type !== holderType) continue;
      if (pick && k !== pick) continue;
      if (!m.has(k)) m.set(k, { key: k, name: nameOf(h) || "—", rows: [], qty: 0, damaged: 0 });
      const gg = m.get(k);
      gg.rows.push(h); gg.qty += N(h.qty_good) + N(h.qty_damaged); gg.damaged += N(h.qty_damaged);
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, view, pick, holderType]);

  const pickOptions = view === "project" ? (pickers.projects || []).map((p) => ({ id: p.id, name: p.name }))
    : view === "custodian" ? (pickers.users || []).map((u) => ({ id: u.id, name: u.name }))
    : view === "holder" ? [...(holderType !== "subcon" ? (pickers.workers || []).map((w) => ({ id: `worker:${w.id}`, name: `${w.name} · ${t("assets.holder_worker")}` })) : []),
                          ...(holderType !== "worker" ? (pickers.subcons || []).map((s) => ({ id: `subcon:${s.id}`, name: `${s.name} · ${t("assets.holder_subcon")}` })) : [])]
    : ((meta && meta.warehouses) || []).map((w) => ({ id: w.id, name: w.name }));

  const cols = "1.5fr 90px 1fr 1.1fr 1fr 1fr 60px 70px 80px 90px";
  return (
    <Panel title={t("assets.custody_title")}>
      <div style={{ display: "flex", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.b1}`, flexWrap: "wrap", alignItems: "center" }}>
        <Seg value={view} onChange={(v) => { setView(v); setPick(""); setHolderType(""); }}
          options={[{ k: "project", l: t("assets.view_project") }, { k: "custodian", l: t("assets.view_custodian") }, { k: "holder", l: t("assets.view_holder") }, { k: "warehouse", l: t("assets.view_warehouse") }]} />
        {view === "holder" && (
          <PickSelect value={holderType} onChange={(e) => { setHolderType(e.target.value); setPick(""); }} style={{ ...inp, width: 120 }}>
            <option value="">{t("assets.all")}</option>
            <option value="worker">{t("assets.holder_worker")}</option>
            <option value="subcon">{t("assets.holder_subcon")}</option>
          </PickSelect>
        )}
        <div style={{ width: 240 }}>
          <SearchSelect value={pick} onChange={(k) => setPick(k)} accent={T.ind} options={[{ id: "", name: t("assets.all") }, ...pickOptions]} placeholder={t("assets.all")} />
        </div>
      </div>
      {rows == null && <Spinner />}
      {rows && groups.length === 0 && <Empty>{t("assets.custody_empty")}</Empty>}
      {rows && groups.length > 0 && (
        <Scroll minWidth={1040}>
          <Row head cols={cols}><span>{t("assets.item")}</span><span>{t("assets.code")}</span><span>{t("assets.spec")}</span><span>{t("assets.where")}</span><span>{t("assets.holder")}</span><span>{t("assets.custodian")}</span><span>{t("assets.good")}</span><span>{t("assets.damaged")}</span><span>{t("assets.since")}</span><span>{t("assets.rent")}</span></Row>
          {groups.map((gg) => (
            <div key={gg.key}>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 14px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}`, fontSize: 12, fontWeight: 700, color: T.t1 }}>
                <span>{gg.name}</span>
                <span style={{ color: T.t3, fontWeight: 600 }}>{t("assets.group_sum", { items: gg.rows.length, qty: fmtN(gg.qty) })}{gg.damaged ? ` · ${t("assets.damaged")} ${fmtN(gg.damaged)}` : ""}</span>
              </div>
              {gg.rows.map((h) => (
                <Row key={h.id} cols={cols} onClick={() => onOpenItem({ id: h.asset_item_id, code: h.code, name: h.name, spec: h.spec, unit: h.unit, tracking_mode: h.tracking_mode, status: h.status, category_id: h.category_id, category: h.category })}>
                  <span style={{ fontWeight: 600, color: T.t1 }}>{h.name}</span>
                  <span style={{ fontSize: 11.5, color: T.t3, fontFamily: "monospace" }}>{h.code || "—"}</span>
                  <span style={{ color: T.t3 }}>{h.spec || "—"}</span>
                  <span>{holdingWhere(h)}</span>
                  <span style={{ fontSize: 11.5 }}>{h.warehouse_id ? t("assets.holder_store") : `${h.holder_name || "—"} · ${holderLabel(h.holder_type)}`}</span>
                  <span style={{ fontSize: 11.5 }}>{h.custodian_name || "—"}</span>
                  <span style={{ fontWeight: 600 }}>{fmtN(h.qty_good)}</span>
                  <span style={{ color: N(h.qty_damaged) ? T.amb : T.t4 }}>{fmtN(h.qty_damaged)}</span>
                  <span style={{ fontSize: 11.5, color: T.t3 }}>{fmtD(h.since_date)}</span>
                  <span style={{ fontSize: 11.5, color: h.charge_mode === "rent" ? T.ind : T.t4 }}>{h.warehouse_id ? "—" : rentText(h)}</span>
                </Row>
              ))}
            </div>
          ))}
        </Scroll>
      )}
    </Panel>
  );
}

// ══════════════════════════════════════════════════════════════════
// MODULE
// ══════════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════════
// MAANG (asset request) — site se store ko "ye chahiye"
//
// Prafull (29 Sep 2026): "site supervisor ya engineer store incharge se asset
// ka request kar sake — kya saman, kis site ke liye, kitne din ke liye, kab
// chahiye, priority."
//
// Maang voucher NAHI hai — isse stock nahi hilta. Ye "chahiye" ka likha hua
// parcha hai. Store ka incharge isi par se Issue banata hai (voucher par
// request_id lag jaata hai), aur tab dikhta hai "maanga kitna tha, gaya
// kitna". Poora chala gaya to maang apne aap band; voucher cancel/reject hua
// to dobara khul jaati hai.
// ══════════════════════════════════════════════════════════════════
const PRIO_TONE = { low: [T.slt, T.sltL], normal: [T.ind, T.indL], high: [T.amb, T.ambL], urgent: [T.red, T.redL] };
const prioLabel = (k) => t("assets.prio_" + (PRIO_TONE[k] ? k : "normal"));
const PrioPill = ({ p }) => { const [c, bg] = PRIO_TONE[p] || PRIO_TONE.normal; return <Pill label={prioLabel(p)} c={c} bg={bg} />; };
const REQ_TONE = { open: [T.amb, T.ambL], partial: [T.ind, T.indL], done: [T.grn, T.grnL], rejected: [T.red, T.redL], cancelled: [T.slt, T.sltL] };
const ReqPill = ({ s }) => { const [c, bg] = REQ_TONE[s] || REQ_TONE.open; return <Pill label={t("assets.req_st_" + (REQ_TONE[s] ? s : "open"))} c={c} bg={bg} />; };
const reqWhen = (r) => [r.needed_from ? fmtD(r.needed_from) : "", N(r.days) ? t("assets.req_days_n", { n: N(r.days) }) : ""].filter(Boolean).join(" · ") || "—";

const newReqLine = () => ({ mode: "existing", asset_item_id: "", item_text: "", qty: "", unit: "", remarks: "" });

function NewRequestModal({ open, meta, pickers, items, me, onClose, onCreated }) {
  const toast = useToast();
  const [f, setF] = useState({});
  const [lines, setLines] = useState([newReqLine()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setF({ project_id: "", warehouse_id: "", needed_from: todayStr(), days: "", priority: "normal", purpose: "" });
    setLines([newReqLine()]); setError("");
  }, [open]);

  const upd = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const updLine = (i, v) => setLines((p) => p.map((l, j) => (j === i ? v : l)));

  const save = async () => {
    setError("");
    if (!f.project_id) { setError(t("assets.err_req_project")); return; }
    const body = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const qty = Number(l.qty);
      if (l.mode === "existing" && !l.asset_item_id) { setError(t("assets.err_req_line_item", { n: i + 1 })); return; }
      if (l.mode === "new" && !String(l.item_text).trim()) { setError(t("assets.err_req_line_item", { n: i + 1 })); return; }
      if (!(qty > 0)) { setError(t("assets.err_req_line_qty", { n: i + 1 })); return; }
      body.push(l.mode === "existing"
        ? { asset_item_id: Number(l.asset_item_id), qty, remarks: l.remarks || null }
        : { item_text: String(l.item_text).trim(), qty, unit: l.unit || null, remarks: l.remarks || null });
    }
    setBusy(true);
    const r = await api.post("/assets/requests", {
      project_id: Number(f.project_id), warehouse_id: f.warehouse_id ? Number(f.warehouse_id) : null,
      needed_from: f.needed_from || null, days: f.days ? Number(f.days) : null,
      priority: f.priority, purpose: f.purpose || null, items: body,
    });
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.req_sent_ok")); onCreated(r.data); onClose(); }
    else setError((r && r.message) || t("assets.save_failed"));
  };

  const cols = "1.8fr 80px 90px 1.2fr auto";
  return (
    <Modal open={open} onClose={onClose} width={900} title={t("assets.req_new")} sub={t("assets.req_new_sub")}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn><Btn onClick={save} disabled={busy} icon={IcOut}>{busy ? t("assets.saving") : t("assets.req_save")}</Btn></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 14 }}>
        <Field label={t("assets.req_for_site")}>
          <SearchSelect value={f.project_id} onChange={(k) => upd("project_id", k)} accent={T.ind}
            options={(pickers.projects || []).map((p) => ({ id: p.id, name: p.name }))} placeholder={t("assets.select")} />
        </Field>
        <Field label={t("assets.req_from_store")} hint={t("assets.req_hint_store")}>
          <PickSelect value={f.warehouse_id} onChange={(e) => upd("warehouse_id", e.target.value)} style={inp}>
            <option value="">{t("assets.req_any_store")}</option>
            {((meta && meta.warehouses) || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("assets.req_priority")}>
          <PickSelect value={f.priority} onChange={(e) => upd("priority", e.target.value)} style={inp}>
            {["low", "normal", "high", "urgent"].map((k) => <option key={k} value={k}>{prioLabel(k)}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("assets.req_when")}><input type="date" value={f.needed_from || ""} onChange={(e) => upd("needed_from", e.target.value)} style={inp} /></Field>
        <Field label={t("assets.req_days")} hint={t("assets.req_days_hint")}>
          <input value={f.days || ""} inputMode="numeric" style={inp} placeholder="15"
            onChange={(e) => upd("days", e.target.value.replace(/[^0-9]/g, ""))} />
        </Field>
        <Field label={t("assets.req_purpose")}>
          <input value={f.purpose || ""} onChange={(e) => upd("purpose", e.target.value)} style={inp} placeholder={t("assets.req_purpose_ph")} />
        </Field>
      </div>

      <Panel title={t("assets.req_what")} action={<Btn size="sm" ghost icon={IcAdd} onClick={() => setLines((p) => [...p, newReqLine()])}>{t("assets.add_line")}</Btn>}>
        <Row head cols={cols}><span>{t("assets.item")}</span><span>{t("assets.qty")}</span><span>{t("assets.unit")}</span><span>{t("assets.remarks")}</span><span></span></Row>
        {lines.map((l, i) => (
          <Row key={i} cols={cols}>
            <div>
              {l.mode === "existing" ? (
                <SearchSelect value={l.asset_item_id} accent={T.ind} compact
                  onChange={(k) => updLine(i, { ...l, asset_item_id: k })}
                  options={(items || []).map((s) => ({ id: s.id, name: [s.name, s.spec].filter(Boolean).join(" ") }))}
                  placeholder={t("assets.select_item")} />
              ) : (
                <input value={l.item_text} onChange={(e) => updLine(i, { ...l, item_text: e.target.value })} style={inpSm} placeholder={t("assets.req_item_text_ph")} />
              )}
              <button type="button" onClick={() => updLine(i, { ...newReqLine(), mode: l.mode === "existing" ? "new" : "existing", qty: l.qty, remarks: l.remarks })}
                style={{ background: "none", border: "none", padding: "3px 0 0", color: T.ind, fontSize: 10.5, cursor: "pointer", fontFamily: "inherit" }}>
                {l.mode === "existing" ? t("assets.req_item_new") : t("assets.req_item_existing")}
              </button>
            </div>
            <input value={l.qty} inputMode="decimal" style={inpSm} onChange={(e) => updLine(i, { ...l, qty: e.target.value.replace(/[^0-9.]/g, "") })} />
            <input value={l.mode === "new" ? l.unit : ((items || []).find((s) => String(s.id) === String(l.asset_item_id)) || {}).unit || ""}
              disabled={l.mode === "existing"} style={inpSm} onChange={(e) => updLine(i, { ...l, unit: e.target.value })} />
            <input value={l.remarks} onChange={(e) => updLine(i, { ...l, remarks: e.target.value })} style={inpSm} />
            <Btn size="sm" ghost onClick={() => setLines((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : [newReqLine()]))}><IcTrash size={12} color={T.red} /></Btn>
          </Row>
        ))}
      </Panel>
      <Notice>{t("assets.req_new_note")}</Notice>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

function RequestDrawer({ id, canIssue = true, onClose, onChanged, onIssue, onOpenVoucher }) {
  const toast = useToast();
  const [r, setR] = useState(null);
  const [failed, setFailed] = useState("");
  const [mode, setMode] = useState(null);      // null | reject
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setFailed("");
    const x = await api.get(`/assets/requests/${id}`).catch(() => null);
    if (x && x.success) setR(x.data);
    else { setR(null); setFailed((x && x.message) || t("assets.req_load_failed")); }
  }, [id]);
  useEffect(() => { setR(null); setMode(null); setReason(""); setError(""); load(); }, [load]);

  const act = async (path, body, okMsg) => {
    setBusy(true); setError("");
    const x = await api.post(`/assets/requests/${r.id}/${path}`, body || {});
    setBusy(false);
    if (x && x.success) { toast.success(x.message || okMsg); setMode(null); setR(x.data); onChanged(); }
    else setError((x && x.message) || t("assets.action_failed"));
  };
  const doReject = () => {
    if (!reason.trim()) { setError(t("assets.err_req_reason")); return; }
    act("reject", { reason: reason.trim() }, t("assets.req_rejected_ok"));
  };

  const footer = !r ? <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
    : mode === "reject" ? <><Btn ghost onClick={() => setMode(null)}>{t("assets.back")}</Btn><Btn c={T.red} onClick={doReject} disabled={busy}>{busy ? t("assets.working") : t("assets.req_reject_btn")}</Btn></>
    : <>
        <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
        {r.can_cancel && <Btn ghost disabled={busy} style={{ color: T.red }}
          onClick={() => { if (window.confirm(t("assets.req_cancel_confirm", { no: r.request_no }))) act("cancel", {}, t("assets.req_cancelled_ok")); }}>{t("assets.req_cancel_btn")}</Btn>}
        {r.can_close && <Btn ghost disabled={busy}
          onClick={() => { if (window.confirm(t("assets.req_close_confirm", { no: r.request_no }))) act("close", {}, t("assets.req_closed_ok")); }}>{t("assets.req_close_btn")}</Btn>}
        {r.can_reject && <Btn c={T.red} ghost style={{ color: T.red, borderColor: "#F1C2C6" }} onClick={() => { setMode("reject"); setError(""); }}>{t("assets.req_reject_btn")}</Btn>}
        {r.can_issue && canIssue && <Btn icon={IcOut} onClick={() => onIssue(r)}>{t("assets.req_issue_btn")}</Btn>}
      </>;

  const cols = "1.7fr 90px 90px 1.3fr";
  return (
    <Drawer open onClose={onClose} width={700}
      title={r ? r.request_no : t("assets.req_no")}
      head={r ? <><PrioPill p={r.priority} /><ReqPill s={r.status} /></> : null}
      sub={r ? `${fmtD(r.created_at)} · ${t("assets.req_by")}: ${r.created_by_name || "—"}` : ""}
      footer={footer}>
      {!r && !failed && <Spinner />}
      {failed && <Empty>{failed}</Empty>}
      {r && (
        <>
          {r.status === "open" && <Notice tone="warn">{t("assets.req_open_note")}</Notice>}
          {r.status === "partial" && <Notice tone="warn">{t("assets.req_partial_note")}</Notice>}
          {r.status === "done" && <Notice>{t("assets.req_done_note")}</Notice>}
          {r.status === "rejected" && <Notice tone="warn">{t("assets.req_rejected_note", { reason: r.reject_reason || "—" })}</Notice>}
          {r.status === "cancelled" && <Notice>{t("assets.req_cancelled_note")}</Notice>}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 14 }}>
            <KV k={t("assets.req_for_site")} v={r.project_name} />
            <KV k={t("assets.req_from_store")} v={r.warehouse_name || t("assets.req_any_store")} />
            <KV k={t("assets.req_when")} v={r.needed_from ? fmtD(r.needed_from) : null} />
            <KV k={t("assets.req_days")} v={N(r.days) ? t("assets.req_days_n", { n: N(r.days) }) : null} />
            <KV k={t("assets.req_purpose")} v={r.purpose} />
          </div>

          <Panel title={t("assets.req_what")}>
            <Scroll minWidth={520}>
              <Row head cols={cols}><span>{t("assets.item")}</span><span>{t("assets.req_asked")}</span><span>{t("assets.req_issued_qty")}</span><span>{t("assets.remarks")}</span></Row>
              {(r.items || []).map((ln) => {
                const short = N(ln.issued_qty) < N(ln.qty);
                return (
                  <Row key={ln.id} cols={cols}>
                    <div>
                      <div style={{ fontWeight: 600, color: T.t1 }}>{ln.name ? [ln.name, ln.spec].filter(Boolean).join(" ") : ln.item_text}</div>
                      <div style={{ fontSize: 10.5, color: T.t4 }}>{ln.name ? [ln.code, trackLabel(ln.tracking_mode)].filter(Boolean).join(" · ") : t("assets.req_item_new")}</div>
                    </div>
                    <span style={{ fontWeight: 600 }}>{fmtN(ln.qty)} <span style={{ fontSize: 10.5, color: T.t4 }}>{ln.unit || ln.item_unit || ""}</span></span>
                    <span style={{ fontWeight: 600, color: short ? T.amb : T.grn }}>{fmtN(ln.issued_qty)}</span>
                    <span style={{ fontSize: 11.5, color: T.t3 }}>{ln.remarks || "—"}</span>
                  </Row>
                );
              })}
            </Scroll>
          </Panel>

          {(r.vouchers || []).length > 0 && (
            <Panel title={t("assets.req_vouchers")} style={{ marginTop: 12 }}>
              {r.vouchers.map((v) => (
                <Row key={v.id} cols="110px 1fr 1.4fr 90px" onClick={() => onOpenVoucher(v.id)}>
                  <span style={{ fontWeight: 600, color: T.t1 }}>{v.voucher_no}</span>
                  <span style={{ fontSize: 11.5, color: T.t3 }}>{typeLabel(v.type)} · {fmtD(v.date)}</span>
                  <span style={{ fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.item_names || "—"}</span>
                  <span><StatusPill s={v.status} /></span>
                </Row>
              ))}
            </Panel>
          )}

          {mode === "reject" && (
            <div style={{ marginTop: 12 }}>
              <Field label={t("assets.req_reject_reason")} hint={t("assets.req_reject_hint")}>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ ...inp, minHeight: 70, resize: "vertical" }} placeholder={t("assets.req_reject_ph")} />
              </Field>
            </div>
          )}
          <ErrBox>{error}</ErrBox>
        </>
      )}
    </Drawer>
  );
}

function RequestsTab({ refreshKey, meta, pickers, onNew, onOpen }) {
  const [box, setBox] = useState("");            // "" | mine | for_me
  const [fl, setFl] = useState({ status: "open", project_id: "", priority: "" });
  const [rows, setRows] = useState(null);
  const upd = (k, v) => setFl((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    let alive = true;
    setRows(null);
    api.get(`/assets/requests?${qs({ ...fl, mine: box === "mine" ? 1 : "", for_me: box === "for_me" ? 1 : "", limit: 300 })}`).then((x) => {
      if (alive) setRows(x && x.success ? x.data || [] : []);
    }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [fl, box, refreshKey]);

  const cols = "1.5fr 1.1fr 1.6fr 130px 96px 96px 1fr";
  return (
    <Panel title={t("assets.req_title")} action={<Btn size="sm" icon={IcAdd} onClick={onNew}>{t("assets.req_new")}</Btn>}>
      <div style={{ display: "flex", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.b1}`, flexWrap: "wrap", alignItems: "center" }}>
        <Seg value={box} onChange={setBox}
          options={[{ k: "", l: t("assets.req_all") }, { k: "mine", l: t("assets.req_mine") }, { k: "for_me", l: t("assets.req_for_me") }]} />
        <PickSelect value={fl.status} onChange={(e) => upd("status", e.target.value)} style={{ ...inp, width: 150 }}>
          <option value="open">{t("assets.req_st_open_filter")}</option>
          <option value="">{t("assets.all_status")}</option>
          <option value="done">{t("assets.req_st_done")}</option>
          <option value="rejected">{t("assets.req_st_rejected")}</option>
          <option value="cancelled">{t("assets.req_st_cancelled")}</option>
        </PickSelect>
        <PickSelect value={fl.priority} onChange={(e) => upd("priority", e.target.value)} style={{ ...inp, width: 150 }}>
          <option value="">{t("assets.req_priority_all")}</option>
          {["urgent", "high", "normal", "low"].map((k) => <option key={k} value={k}>{prioLabel(k)}</option>)}
        </PickSelect>
        <div style={{ width: 200 }}>
          <SearchSelect value={fl.project_id} onChange={(k) => upd("project_id", k)} accent={T.ind}
            options={[{ id: "", name: t("assets.all_projects") }, ...(pickers.projects || []).map((p) => ({ id: p.id, name: p.name }))]} placeholder={t("assets.all_projects")} />
        </div>
      </div>
      {rows == null && <Spinner />}
      {rows && rows.length === 0 && <Empty>{t("assets.req_empty")}</Empty>}
      {rows && rows.length > 0 && (
        <Scroll minWidth={1060}>
          <Row head cols={cols}>
            <span>{t("assets.req_no")}</span><span>{t("assets.req_for_site")}</span><span>{t("assets.req_what")}</span>
            <span>{t("assets.req_when")}</span><span>{t("assets.req_priority")}</span><span>{t("assets.status")}</span><span>{t("assets.req_by")}</span>
          </Row>
          {rows.map((r) => (
            <Row key={r.id} cols={cols} onClick={() => onOpen(r.id)}>
              <div>
                <div style={{ fontWeight: 600, color: T.t1 }}>{r.request_no}</div>
                <div style={{ fontSize: 10.5, color: T.t4 }}>{fmtD(r.created_at)}</div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.project_name || "—"}</div>
                <div style={{ fontSize: 10.5, color: T.t4 }}>{r.warehouse_name || t("assets.req_any_store")}</div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.t2 }}>{r.item_names || "—"}</div>
                <div style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.req_n_cheez", { n: N(r.line_count) })} · {fmtN(r.total_qty)}</div>
              </div>
              <span style={{ fontSize: 11.5, color: T.t3 }}>{reqWhen(r)}</span>
              <span><PrioPill p={r.priority} /></span>
              <span><ReqPill s={r.status} /></span>
              <span style={{ fontSize: 11.5, color: T.t3 }}>{r.created_by_name || "—"}</span>
            </Row>
          ))}
        </Scroll>
      )}
    </Panel>
  );
}

// ══════════════════════════════════════════════════════════════════
// NUKSAN — Gum (lost) · Toota (damage) · Kabad (scrap) — 6 Oct 2026
// ══════════════════════════════════════════════════════════════════
// Prafull: "koi saman site pe ya store me guma to lost report kaise generate
// kare ... lost, damage aur kabad ka alag alag report". Report wahi bharta hai
// jiske paas cheez hai — site par custodian, store me uska asset incharge;
// admin/PM kahin ka bhi. Gum aur Kabad report bhejte hi us jagah se nikal
// jaata hai aur Admin/PM ke approve par register se ghatta hai; "Wapas bhejo"
// par wahin laut aata hai. Toota turant (photo ke saath). Ganit server ka
// (routes/assets.js "Gum / Toota / Kabad") — yahan sirf dikhana aur bharna.
const LOSS_FORM_REASONS = {
  lost: ["misplaced", "theft", "unknown", "other"],
  damage: ["wear", "accident", "misuse", "other"],
  scrap: ["beyond_repair", "obsolete", "other"],
};
const incTone = (s) => (s === "pending" ? { c: T.amb, bg: T.ambL } : s === "accepted" ? { c: T.grn, bg: T.grnL } : { c: T.slt, bg: T.sltL });
const IncStatusPill = ({ s, kind }) => {
  const k = incTone(s);
  return <Pill label={kind === "damage" && s === "accepted" ? t("assets.inc_status_done") : t("assets.inc_status_" + (s || "pending"))} c={k.c} bg={k.bg} />;
};
const reasonLabel = (r) => (r ? t("assets.inc_reason_" + r) : "—");
const fyStartStr = () => {
  const d = new Date();
  return `${d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1}-04-01`;
};
// Report ki jagah — store ka naam, ya site + kiske paas.
const incPlace = (r) => r.from_warehouse_name
  || [r.from_project_name, r.from_holder_name].filter(Boolean).join(" · ") || "—";
const itemText = (r) => [r.name, r.spec].filter(Boolean).join(" ");

function LossTab({ refreshKey, meta, pickers, canReport, onNew, onOpen }) {
  const [kind, setKind] = useState("lost");
  const [from, setFrom] = useState(fyStartStr());
  const [to, setTo] = useState(todayStr());
  const [wh, setWh] = useState("");
  const [pj, setPj] = useState("");
  const [status, setStatus] = useState("");
  const [rep, setRep] = useState(null);
  const [failed, setFailed] = useState("");
  const [mine, setMine] = useState([]);          // mujhe approve karni hai
  const [xlsErr, setXlsErr] = useState("");

  useEffect(() => {
    let alive = true;
    setRep(null); setFailed("");
    api.get("/assets/incident-report?" + qs({ kind, from, to, warehouse_id: wh, project_id: pj }))
      .then((r) => { if (!alive) return; if (r && r.success) setRep(r.data); else setFailed((r && r.message) || t("assets.loss_load_failed")); })
      .catch(() => { if (alive) setFailed(t("assets.loss_load_failed")); });
    return () => { alive = false; };
  }, [kind, from, to, wh, pj, refreshKey]);
  useEffect(() => {
    let alive = true;
    api.get("/assets/incidents?for_me=1").then((r) => { if (alive) setMine(r && r.success ? r.data || [] : []); }).catch(() => {});
    return () => { alive = false; };
  }, [refreshKey]);

  const doExport = async () => {
    setXlsErr("");
    try {
      saveBlob(await fetchBlob("/assets/incident-report/export?" + qs({ kind, from, to, warehouse_id: wh, project_id: pj }), t("assets.export_failed")),
        `asset-${kind}-${from}-${to}.xlsx`);
    } catch (e) { setXlsErr(e.message || t("assets.export_failed")); }
  };

  const stores = (meta && meta.warehouses) || [];
  const projects = (pickers && pickers.projects) || [];
  // Kind badalte hi ek render tak purani report rehti hai — use nayi table me mat daalo.
  const view = rep && rep.kind === kind ? rep : null;
  const s = (view && view.summary) || {};
  const rows = ((view && view.rows) || []).filter((r) => kind === "damage" || !status || r.status === status);
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10, marginBottom: 14 };

  return (
    <div>
      <Notice>{t("assets.loss_guide")}</Notice>
      {mine.length > 0 && (
        <Panel title={t("assets.loss_pending_title", { n: mine.length })} style={{ marginBottom: 14, borderColor: "#EAD3A3" }}>
          <div style={{ padding: "8px 15px", fontSize: 11.5, color: T.t3 }}>{t("assets.loss_pending_hint")}</div>
          {mine.map((x) => (
            <Row key={x.id} cols="110px 90px 1.2fr 1.4fr 110px" onClick={() => onOpen(x.id)}>
              <span style={{ fontWeight: 700, color: T.t1 }}>{x.voucher_no}</span>
              <span><TypePill ty={x.type} /></span>
              <span>{incPlace(x)}</span>
              <span style={{ color: T.t3 }}>{x.item_names || "—"}</span>
              <span style={{ fontSize: 11, color: T.t4 }}>{x.created_by_name || ""} · {fmtD(x.date)}</span>
            </Row>
          ))}
        </Panel>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <Seg value={kind} onChange={(k) => { setKind(k); setStatus(""); }}
          options={[{ k: "lost", l: t("assets.loss_kind_lost") }, { k: "damage", l: t("assets.loss_kind_damage") }, { k: "scrap", l: t("assets.loss_kind_scrap") }]} />
        <span style={{ flex: 1 }} />
        {canReport && <>
          <Btn size="sm" c={T.red} icon={IcAlert} onClick={() => onNew("lost")}>{t("assets.loss_new_lost")}</Btn>
          <Btn size="sm" c={T.amb} icon={IcTool} onClick={() => onNew("damage")}>{t("assets.loss_new_damage")}</Btn>
          <Btn size="sm" c={T.slt} icon={IcTrash} onClick={() => onNew("scrap")}>{t("assets.loss_new_scrap")}</Btn>
        </>}
        <Btn size="sm" ghost icon={IcDown} onClick={doExport}>{t("assets.loss_excel")}</Btn>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={{ ...inpSm, width: 140 }} title={t("assets.loss_from_date")} />
        <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={{ ...inpSm, width: 140 }} title={t("assets.loss_to_date")} />
        {stores.length > 1 && (
          <PickSelect value={wh} onChange={(e) => { setWh(e.target.value); if (e.target.value) setPj(""); }} style={{ ...inpSm, width: 170 }}>
            <option value="">{t("assets.loss_all_stores")}</option>
            {stores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </PickSelect>
        )}
        <PickSelect value={pj} onChange={(e) => { setPj(e.target.value); if (e.target.value) setWh(""); }} style={{ ...inpSm, width: 190 }}>
          <option value="">{t("assets.loss_all_sites")}</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </PickSelect>
        {kind !== "damage" && (
          <PickSelect value={status} onChange={(e) => setStatus(e.target.value)} style={{ ...inpSm, width: 150 }}>
            <option value="">{t("assets.loss_all_status")}</option>
            {["pending", "accepted", "rejected"].map((x) => <option key={x} value={x}>{t("assets.inc_status_" + x)}</option>)}
          </PickSelect>
        )}
      </div>
      <ErrBox>{xlsErr}</ErrBox>
      {failed && <ErrBox>{failed}</ErrBox>}
      {!view && !failed && <Spinner />}

      {view && kind === "lost" && (
        <>
          <div style={grid}>
            <StatCard label={t("assets.loss_sum_reports")} value={fmtN(s.reports)} sub={t("assets.loss_sum_reports_sub", { n: fmtN(s.pending) })} color={T.ind} icon={IcDoc} />
            <StatCard label={t("assets.loss_sum_lost_qty")} value={fmtN(s.qty)} sub={t("assets.loss_sum_value_sub", { v: rupee(s.value) })} color={T.red} icon={IcAlert} />
            <StatCard label={t("assets.loss_sum_found")} value={fmtN(s.found_qty)} sub={s.found_value ? rupee(s.found_value) : ""} color={T.grn} icon={IcChk} />
            <StatCard label={t("assets.loss_sum_pending_qty")} value={fmtN(s.pending_qty)} sub={t("assets.loss_sum_pending_qty_sub")} color={T.amb} icon={IcClock} />
          </div>
          <LossTable kind="lost" rows={rows} onOpen={onOpen} empty={t("assets.loss_empty_lost")} />
          {(s.by_holder || []).length > 0 && (
            <Panel title={t("assets.loss_by_holder_title")} style={{ marginTop: 14 }}>
              <div style={{ padding: "8px 15px", fontSize: 11, color: T.t4 }}>{t("assets.loss_by_holder_hint")}</div>
              {s.by_holder.map((h, i) => (
                <Row key={i} cols="1.6fr 1fr 80px 110px 80px">
                  <span style={{ fontWeight: 600, color: T.t1 }}>{h.holder}</span>
                  <span style={{ color: T.t3 }}>{h.custodian || "—"}</span>
                  <span>{fmtN(h.qty)}</span>
                  <span>{h.value ? rupee(h.value) : "—"}</span>
                  <span style={{ fontSize: 11, color: T.t4 }}>{t("assets.loss_n_reports", { n: h.reports })}</span>
                </Row>
              ))}
            </Panel>
          )}
        </>
      )}

      {view && kind === "scrap" && (
        <>
          <div style={grid}>
            <StatCard label={t("assets.loss_sum_reports")} value={fmtN(s.reports)} sub={t("assets.loss_sum_reports_sub", { n: fmtN(s.pending) })} color={T.ind} icon={IcDoc} />
            <StatCard label={t("assets.loss_sum_scrap_qty")} value={fmtN(s.qty)} sub={t("assets.loss_sum_value_sub", { v: rupee(s.value) })} color={T.slt} icon={IcTrash} />
            <StatCard label={t("assets.loss_sum_sale")} value={rupee(s.sale_amount)} sub={t("assets.loss_sum_sale_sub")} color={T.grn} icon={IcRupee} />
          </div>
          <LossTable kind="scrap" rows={rows} onOpen={onOpen} empty={t("assets.loss_empty_scrap")} />
        </>
      )}

      {view && kind === "damage" && (
        <>
          <div style={grid}>
            <StatCard label={t("assets.loss_sum_damaged_now")} value={fmtN(s.damaged_qty)} sub={t("assets.loss_sum_places", { n: fmtN(s.places) })} color={T.amb} icon={IcAlert} />
            <StatCard label={t("assets.loss_sum_damaged_value")} value={s.damaged_value ? rupee(s.damaged_value) : "—"} sub={t("assets.loss_sum_damaged_value_sub")} color={T.amb} icon={IcRupee} />
            <StatCard label={t("assets.loss_sum_dmg_events")} value={fmtN(s.events)} sub={t("assets.loss_sum_dmg_events_sub", { n: fmtN(s.events_qty) })} color={T.ind} icon={IcClock} />
          </div>
          <Panel title={t("assets.loss_damage_now_title")}>
            <Scroll minWidth={840}>
              <Row head cols="1.5fr 1fr 1.6fr 70px 90px 100px 90px">
                <span>{t("assets.loss_col_place")}</span><span>{t("assets.loss_col_custodian")}</span><span>{t("assets.loss_col_item")}</span>
                <span>{t("assets.loss_col_damaged")}</span><span>{t("assets.loss_col_since")}</span><span>{t("assets.loss_col_value")}</span><span />
              </Row>
              {rows.length === 0 && <Empty>{t("assets.loss_empty_damage_now")}</Empty>}
              {rows.map((r) => (
                <Row key={r.id} cols="1.5fr 1fr 1.6fr 70px 90px 100px 90px">
                  <span style={{ color: T.t1, fontWeight: 600 }}>{holdingWhere(r)}{r.project_id ? <span style={{ fontWeight: 400, color: T.t3 }}> · {r.holder_name}</span> : null}</span>
                  <span style={{ color: T.t3 }}>{r.custodian_name || "—"}</span>
                  <span>{itemText(r)} {r.code ? <span style={{ fontSize: 10.5, color: T.t4 }}>{r.code}</span> : null}</span>
                  <span style={{ fontWeight: 700, color: T.amb }}>{fmtN(r.qty_damaged)}</span>
                  <span style={{ color: T.t3 }}>{fmtD(r.since)}</span>
                  <span>{r.value ? rupee(r.value) : "—"}</span>
                  <span>{canReport && <Btn size="sm" ghost onClick={() => onNew("scrap", { placeKey: groupKey(r), rowKey: r.id + ":damaged", qty: N(r.qty_damaged) })}>{t("assets.loss_act_scrap")}</Btn>}</span>
                </Row>
              ))}
            </Scroll>
            {rows.length > 0 && <div style={{ padding: "8px 15px", fontSize: 11, color: T.t4 }}>{t("assets.loss_damage_now_hint")}</div>}
          </Panel>
          <Panel title={t("assets.loss_damage_events_title")} style={{ marginTop: 14 }}>
            <Scroll minWidth={760}>
              <Row head cols="90px 110px 1.2fr 1.6fr 60px 1.4fr">
                <span>{t("assets.loss_col_date")}</span><span>{t("assets.loss_col_no")}</span><span>{t("assets.loss_col_how")}</span>
                <span>{t("assets.loss_col_item")}</span><span>{t("assets.loss_col_qty")}</span><span>{t("assets.loss_col_place")}</span>
              </Row>
              {(view.events || []).length === 0 && <Empty>{t("assets.loss_empty_damage_events")}</Empty>}
              {(view.events || []).map((e, i) => (
                <Row key={e.voucher_id + ":" + i} cols="90px 110px 1.2fr 1.6fr 60px 1.4fr" onClick={e.type === "damage" ? () => onOpen(e.voucher_id) : undefined}>
                  <span style={{ color: T.t3 }}>{fmtD(e.date)}</span>
                  <span style={{ fontWeight: 600 }}>{e.voucher_no}</span>
                  <span>{t(e.type === "damage" ? "assets.loss_how_marked" : e.type === "repair_in" ? "assets.loss_how_repair" : "assets.loss_how_arrived")}</span>
                  <span>{itemText(e)}</span>
                  <span>{fmtN(e.qty)}</span>
                  <span style={{ color: T.t3 }}>{e.to_warehouse_name || [e.to_project_name, e.to_holder_name].filter(Boolean).join(" · ") || "—"}</span>
                </Row>
              ))}
            </Scroll>
          </Panel>
        </>
      )}
    </div>
  );
}

// Gum / Kabad ki report — ek row = report ki ek cheez.
function LossTable({ kind, rows, onOpen, empty }) {
  const cols = "110px 80px 1.4fr 1.5fr 55px 95px 1fr 80px 120px";
  return (
    <Panel>
      <Scroll minWidth={980}>
        <Row head cols={cols}>
          <span>{t("assets.loss_col_no")}</span><span>{t("assets.loss_col_date")}</span><span>{t("assets.loss_col_place")}</span>
          <span>{t("assets.loss_col_item")}</span><span>{t("assets.loss_col_qty")}</span><span>{t("assets.loss_col_value")}</span>
          <span>{t("assets.loss_col_reason")}</span>
          <span>{t(kind === "lost" ? "assets.loss_col_found" : "assets.loss_col_sale")}</span>
          <span>{t("assets.loss_col_status")}</span>
        </Row>
        {rows.length === 0 && <Empty>{empty}</Empty>}
        {rows.map((r) => (
          <Row key={r.line_id} cols={cols} onClick={() => onOpen(r.voucher_id)}>
            <span style={{ fontWeight: 700, color: T.t1 }}>{r.voucher_no}</span>
            <span style={{ color: T.t3 }}>{fmtD(r.noticed_on || r.date)}</span>
            <span>
              {incPlace(r)}
              {r.from_custodian_name && r.from_project_id ? <div style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.loss_custodian_of", { name: r.from_custodian_name })}</div> : null}
            </span>
            <span>{itemText(r)}{r.from_condition === "damaged" ? <span style={{ fontSize: 10.5, color: T.amb }}> · {t("assets.loss_bucket_damaged")}</span> : null}</span>
            <span style={{ fontWeight: 700 }}>{fmtN(r.qty)}</span>
            <span>{r.amount != null ? rupee(r.amount) : "—"}</span>
            <span style={{ color: T.t3 }}>
              {reasonLabel(r.reason)}
              {r.source_voucher_no ? <div style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.loss_d_source", { no: r.source_voucher_no })}</div> : null}
            </span>
            <span>{kind === "lost" ? (N(r.found_qty) ? fmtN(r.found_qty) : "—") : (r.first_line && r.sale_amount != null ? rupee(r.sale_amount) : "—")}</span>
            <span><IncStatusPill s={r.status} kind={kind} /></span>
          </Row>
        ))}
      </Scroll>
    </Panel>
  );
}

// Report bharna. Jagah ki list holdings se banti hai — jo cheez sach me is
// aadmi ke paas hai (uski custody, uske store) wahi; admin/PM ko har jagah.
// Har cheez theek aur toote ki alag row me (Return/Transfer jaisa).
function LossForm({ open, kind, preset, meta, me, canAll, items, onClose, onSaved }) {
  const toast = useToast();
  const [hold, setHold] = useState(null);
  const [place, setPlace] = useState("");
  const [qty, setQty] = useState({});
  const [rate, setRate] = useState({});
  const [reason, setReason] = useState("");
  const [noticed, setNoticed] = useState(todayStr());
  const [lastSeen, setLastSeen] = useState("");
  const [police, setPolice] = useState("");
  const [note, setNote] = useState("");
  const [saleAmt, setSaleAmt] = useState("");
  const [saleTo, setSaleTo] = useState("");
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pol = usePhotoPolicy(open, "asset_loss");

  const all = (meta && meta.warehouses) || [];
  const myIds = (meta && meta.my_warehouse_ids) || [];
  useEffect(() => {
    if (!open) return;
    setPlace((preset && preset.placeKey) || ""); setQty(preset && preset.rowKey ? { [preset.rowKey]: String(preset.qty || "") } : {});
    setRate({}); setReason(""); setNoticed(todayStr()); setLastSeen(""); setPolice(""); setNote("");
    setSaleAmt(""); setSaleTo(""); setPhotos([]); setError("");
  }, [open, kind, preset]);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setHold(null);
    const calls = canAll
      ? [api.get("/assets/holdings").catch(() => null)]
      : [api.get(`/assets/holdings?custodian_user_id=${me.id}`).catch(() => null),
         ...all.filter((w) => myIds.includes(w.id)).map((w) => api.get(`/assets/holdings?warehouse_id=${w.id}`).catch(() => null))];
    Promise.all(calls).then((rs) => {
      if (!alive) return;
      const rows = [];
      rs.forEach((r) => { if (r && r.success) rows.push(...(r.data || [])); });
      setHold(rows.filter((h) => h.holder_type !== "repair"));
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, canAll]);

  const groups = useMemo(() => {
    const m = new Map();
    for (const h of hold || []) {
      const k = groupKey(h);
      if (!m.has(k)) m.set(k, {
        key: k, warehouse_id: h.warehouse_id, project_id: h.project_id, holder_type: h.holder_type, holder_id: h.holder_id, custodian_user_id: h.custodian_user_id,
        label: h.warehouse_id ? `${t("assets.warehouse")} · ${h.warehouse_name || ""}`
          : `${h.project_name || ""} · ${h.holder_name || ""} (${holderLabel(h.holder_type)})${h.custodian_name && h.holder_type !== "user" ? " · " + t("assets.loss_custodian_of", { name: h.custodian_name }) : ""}`,
        rows: [],
      });
      m.get(k).rows.push(h);
    }
    return [...m.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [hold]);
  const g = groups.find((x) => x.key === place);
  const rows = useMemo(() => {
    const b = bucketRows(g ? g.rows : []).filter((r) => (kind === "damage" ? r.bucket === "good" : true));
    // Kabad aksar toote ka hota hai — toote wali rows upar.
    return kind === "scrap" ? [...b.filter((r) => r.bucket === "damaged"), ...b.filter((r) => r.bucket === "good")] : b;
  }, [g, kind]);
  // Holding ki row me item ki kharid rate aati hai (purane server par na aaye to register se).
  const costOf = (r) => {
    if (N(r.purchase_cost) > 0) return N(r.purchase_cost);
    const it = (items || []).find((x) => x.id === r.asset_item_id);
    return it && N(it.purchase_cost) > 0 ? N(it.purchase_cost) : 0;
  };
  const needRate = kind !== "damage";
  const photoReq = pol && pol.mode !== "off" && (kind !== "lost" || pol.mode === "required");

  const save = async () => {
    setError("");
    if (!g) { setError(t("assets.loss_err_place")); return; }
    const lines = [];
    for (const r of rows) {
      const q = N(qty[r.key]);
      if (!(q > 0)) continue;
      if (q > r.have + 0.0001) { setError(t("assets.loss_err_qty_have", { item: itemText(r), have: fmtN(r.have) })); return; }
      const line = { asset_item_id: r.asset_item_id, qty: q, from_condition: r.bucket };
      if (needRate && !costOf(r)) {
        const rt = N(rate[r.asset_item_id]);
        if (!(rt > 0)) { setError(t("assets.loss_err_rate", { item: itemText(r) })); return; }
        line.rate = rt;
      }
      lines.push(line);
    }
    if (!lines.length) { setError(t("assets.loss_err_items")); return; }
    if (!reason) { setError(t("assets.loss_err_reason")); return; }
    if (!note.trim()) { setError(t("assets.loss_err_note")); return; }
    if (photoReq && !photos.length) { setError(t("assets.loss_err_photo")); return; }
    const place_ = g.warehouse_id ? { warehouse_id: g.warehouse_id }
      : { project_id: g.project_id, holder_type: g.holder_type, holder_id: g.holder_id, custodian_user_id: g.custodian_user_id };
    setBusy(true);
    const r = await api.post("/assets/incidents", {
      kind, place: place_, items: lines, reason, noticed_on: noticed, last_seen_on: kind === "lost" ? lastSeen || null : null,
      police_ref: kind === "lost" && reason === "theft" ? police : null, note: note.trim(),
      sale_amount: kind === "scrap" && saleAmt !== "" ? Number(saleAmt) : null, sale_to: kind === "scrap" ? saleTo : null,
      photo_urls: photos,
    }).catch(() => null);
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); onSaved(r.data); onClose(); return; }
    setError((r && r.message) || t("assets.save_failed"));
  };

  const cols = needRate ? "1.8fr 80px 90px 150px" : "1.8fr 80px 90px";
  return (
    <Modal open={open} onClose={onClose} width={760} title={t("assets.loss_form_title_" + kind)} sub={t("assets.loss_form_sub_" + kind)}
      footer={<><Btn ghost onClick={onClose}>{t("assets.cancel")}</Btn>
        <Btn c={kind === "lost" ? T.red : kind === "damage" ? T.amb : T.slt} onClick={save} disabled={busy}>{busy ? t("assets.saving") : t("assets.loss_submit_" + kind)}</Btn></>}>
      <Notice tone={kind === "damage" ? undefined : "warn"}>{t("assets.loss_flow_" + kind)}</Notice>
      <Field label={t("assets.loss_place")}>
        {hold === null ? <Spinner /> : groups.length === 0 ? <div style={{ fontSize: 12, color: T.t3 }}>{t("assets.loss_no_places")}</div> : (
          <PickSelect value={place} onChange={(e) => { setPlace(e.target.value); setQty({}); setRate({}); }} style={inp}>
            <option value="">{t("assets.loss_place_ph")}</option>
            {groups.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </PickSelect>
        )}
      </Field>
      {g && (
        <div style={{ marginTop: 12, border: `1px solid ${T.b1}`, borderRadius: 10, overflow: "hidden" }}>
          <Row head cols={cols}>
            <span>{t("assets.loss_col_item")}</span><span>{t("assets.loss_have_head")}</span><span>{t("assets.loss_col_qty")}</span>
            {needRate && <span>{t("assets.loss_rate")}</span>}
          </Row>
          {rows.length === 0 && <Empty>{t(kind === "damage" ? "assets.loss_no_good_rows" : "assets.loss_no_rows")}</Empty>}
          {rows.map((r) => {
            const cost = costOf(r);
            return (
              <Row key={r.key} cols={cols}>
                <span>
                  <span style={{ fontWeight: 600, color: T.t1 }}>{itemText(r)}</span>
                  <span style={{ fontSize: 10.5, color: r.bucket === "damaged" ? T.amb : T.t4 }}> · {t(r.bucket === "damaged" ? "assets.loss_bucket_damaged" : "assets.loss_bucket_good")}</span>
                  {r.code ? <div style={{ fontSize: 10.5, color: T.t4 }}>{r.code}</div> : null}
                </span>
                <span style={{ color: T.t3 }}>{fmtN(r.have)} {r.unit || ""}</span>
                <input value={qty[r.key] || ""} inputMode="decimal" placeholder="0"
                  onChange={(e) => setQty((p) => ({ ...p, [r.key]: e.target.value.replace(/[^0-9.]/g, "") }))} style={inpSm} />
                {needRate && (cost
                  ? <span style={{ fontSize: 11, color: T.t3 }}>{t("assets.loss_rate_from_register", { r: rupee(cost) })}</span>
                  : <input value={rate[r.asset_item_id] || ""} inputMode="decimal" placeholder={t("assets.loss_rate_ph")}
                      onChange={(e) => setRate((p) => ({ ...p, [r.asset_item_id]: e.target.value.replace(/[^0-9.]/g, "") }))} style={inpSm} />)}
              </Row>
            );
          })}
          {needRate && rows.some((r) => !costOf(r)) && <div style={{ padding: "7px 14px", fontSize: 10.5, color: T.t4 }}>{t("assets.loss_rate_hint")}</div>}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 14 }}>
        <Field label={t("assets.loss_reason")} span={2}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {LOSS_FORM_REASONS[kind].map((x) => (
              <button key={x} type="button" onClick={() => setReason(x)}
                style={{ padding: "6px 12px", borderRadius: 16, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                  border: `1.5px solid ${reason === x ? T.ind : T.b1}`, background: reason === x ? T.indL : T.surface, color: reason === x ? T.ind : T.t2 }}>
                {reasonLabel(x)}
              </button>
            ))}
          </div>
        </Field>
        <Field label={t("assets.loss_noticed")}><input type="date" value={noticed} max={todayStr()} onChange={(e) => setNoticed(e.target.value)} style={inp} /></Field>
        {kind === "lost"
          ? <Field label={t("assets.loss_last_seen")}><input type="date" value={lastSeen} max={noticed} onChange={(e) => setLastSeen(e.target.value)} style={inp} /></Field>
          : <span />}
        {kind === "lost" && reason === "theft" && (
          <Field label={t("assets.loss_police")} span={2}><input value={police} maxLength={80} onChange={(e) => setPolice(e.target.value)} style={inp} /></Field>
        )}
        {kind === "scrap" && <>
          <Field label={t("assets.loss_sale_amount")}><input value={saleAmt} inputMode="decimal" onChange={(e) => setSaleAmt(e.target.value.replace(/[^0-9.]/g, ""))} style={inp} /></Field>
          <Field label={t("assets.loss_sale_to")} hint={t("assets.loss_sale_hint")}><input value={saleTo} maxLength={160} onChange={(e) => setSaleTo(e.target.value)} style={inp} /></Field>
        </>}
        <Field label={t("assets.loss_note")} span={2}>
          <textarea value={note} maxLength={500} rows={3} placeholder={t("assets.loss_note_ph")} onChange={(e) => setNote(e.target.value)} style={{ ...inp, resize: "vertical" }} />
        </Field>
        <div style={{ gridColumn: "span 2" }}>
          <PhotoStrip value={photos} onChange={setPhotos} pol={pol ? { ...pol, mode: photoReq ? "required" : pol.mode } : pol}
            label={t("assets.loss_photo")} hint={t(kind === "lost" ? "assets.loss_photo_hint_lost" : "assets.loss_photo_hint_" + kind)} />
        </div>
      </div>
      <ErrBox>{error}</ErrBox>
    </Modal>
  );
}

// Ek report — kya, kahan, kisne, kyun; aur faisla (approve / wapas) ya mil gaya.
function IncidentDrawer({ id, onClose, onChanged, onOpenVoucher }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState("");
  const [mode, setMode] = useState(null);      // approve | reject | cancel | found
  const [text, setText] = useState("");
  const [rates, setRates] = useState({});
  const [found, setFound] = useState({});      // item id → { q, c }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setFailed("");
    const r = await api.get(`/assets/incidents/${id}`).catch(() => null);
    if (r && r.success) setD(r.data); else { setD(null); setFailed((r && r.message) || t("assets.loss_load_failed")); }
  }, [id]);
  useEffect(() => { setD(null); setMode(null); setText(""); setRates({}); setFound({}); setError(""); load(); }, [load]);

  const act = async (path, body) => {
    setBusy(true); setError("");
    const r = await api.post(`/assets/incidents/${id}/${path}`, body).catch(() => null);
    setBusy(false);
    if (r && r.success) { toast.success(r.message || t("assets.saved")); setMode(null); setText(""); setD(r.data || null); if (!r.data) load(); onChanged(); return; }
    setError((r && r.message) || t("assets.save_failed"));
  };
  const submit = () => {
    if (mode === "approve") {
      act("approve", { note: text || null, rates: Object.fromEntries(Object.entries(rates).filter(([, v]) => N(v) > 0).map(([k, v]) => [k, N(v)])) });
    } else if (mode === "reject") {
      if (!text.trim()) { setError(t("assets.loss_reject_reason")); return; }
      act("reject", { reason: text.trim() });
    } else if (mode === "cancel") {
      act("cancel", { reason: text.trim() || null });
    } else if (mode === "found") {
      const list = Object.entries(found).filter(([, v]) => N(v.q) > 0).map(([k, v]) => ({ asset_item_id: Number(k), qty: N(v.q), condition: v.c || "good" }));
      if (!list.length) { setError(t("assets.loss_err_found_qty")); return; }
      act("found", { items: list, note: text.trim() || null });
    }
  };

  const kind = d ? d.type : "";
  const noRate = d ? (d.items || []).filter((ln) => ln.rate == null) : [];
  return (
    <Drawer open onClose={onClose} width={700}
      title={d ? d.voucher_no : t("assets.loading")}
      head={d ? <><TypePill ty={d.type} /><IncStatusPill s={d.status} kind={d.type} /></> : null}
      sub={d ? incPlace(d) : ""}
      footer={d && !mode ? <>
        <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>
        {d.can_cancel && <Btn ghost onClick={() => { setMode("cancel"); setError(""); }}>{t("assets.loss_cancel")}</Btn>}
        {d.can_found && <Btn c={T.grn} icon={IcChk} onClick={() => { setMode("found"); setError(""); }}>{t("assets.loss_found")}</Btn>}
        {d.can_approve && <Btn ghost onClick={() => { setMode("reject"); setError(""); }}>{t("assets.loss_reject")}</Btn>}
        {d.can_approve && <Btn c={T.red} icon={IcChk} onClick={() => { setMode("approve"); setError(""); }}>{t("assets.loss_approve")}</Btn>}
      </> : d && mode ? <>
        <Btn ghost onClick={() => { setMode(null); setError(""); }}>{t("assets.cancel")}</Btn>
        <Btn c={mode === "approve" ? T.red : mode === "found" ? T.grn : T.ind} onClick={submit} disabled={busy}>
          {busy ? t("assets.saving") : t("assets.loss_do_" + mode)}
        </Btn>
      </> : <Btn ghost onClick={onClose}>{t("assets.close")}</Btn>}>
      {failed && <ErrBox>{failed}</ErrBox>}
      {!d && !failed && <Spinner />}
      {d && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12, padding: "10px 12px", background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 10, marginBottom: 14 }}>
            <KV k={t("assets.loss_d_place")} v={incPlace(d)} />
            <KV k={t("assets.loss_d_custodian")} v={d.from_custodian_name} />
            <KV k={t("assets.loss_d_by")} v={d.created_by_name} />
            <KV k={t("assets.loss_d_date")} v={fmtD(d.date)} />
            <KV k={t("assets.loss_d_noticed")} v={fmtD(d.noticed_on)} />
            <KV k={t("assets.loss_d_reason")} v={reasonLabel(d.reason)} />
            {d.type === "lost" && d.last_seen_on && <KV k={t("assets.loss_d_last_seen")} v={fmtD(d.last_seen_on)} />}
            {d.police_ref && <KV k={t("assets.loss_d_police")} v={d.police_ref} />}
            {d.type === "scrap" && <KV k={t("assets.loss_d_sale")} v={d.sale_amount != null ? rupee(d.sale_amount) : "—"} />}
            {d.type === "scrap" && <KV k={t("assets.loss_d_sale_to")} v={d.sale_to} />}
            {d.total_value != null && <KV k={t("assets.loss_col_value")} v={rupee(d.total_value)} />}
            {d.status !== "pending" && d.type !== "damage" && (
              <KV k={t("assets.loss_d_decided")} v={t("assets.loss_d_decided_by", { by: d.accepted_by_name || "—", at: fmtD(d.accepted_at) })} />
            )}
          </div>
          {d.source_voucher_no && (
            <Notice>
              <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => onOpenVoucher(d.source_voucher_id)}>
                {t("assets.loss_d_source", { no: d.source_voucher_no })}
              </span>
            </Notice>
          )}
          <Field label={t("assets.loss_d_note")}><div style={{ fontSize: 12.5, color: T.t1, whiteSpace: "pre-wrap" }}>{d.note || d.remarks || "—"}</div></Field>
          {d.decision_note && <div style={{ marginTop: 10 }}><Field label={t("assets.loss_d_decision_note")}><div style={{ fontSize: 12.5 }}>{d.decision_note}</div></Field></div>}
          {d.reject_reason && <div style={{ marginTop: 10 }}><Field label={t(d.status === "cancelled" ? "assets.loss_d_cancel_reason" : "assets.loss_d_reject_reason")}><div style={{ fontSize: 12.5, color: T.red }}>{d.reject_reason}</div></Field></div>}

          <Panel title={t("assets.loss_d_lines")} style={{ marginTop: 14 }}>
            <Row head cols="1.8fr 90px 70px 100px 110px">
              <span>{t("assets.loss_col_item")}</span><span>{t("assets.loss_d_bucket")}</span><span>{t("assets.loss_col_qty")}</span>
              <span>{t("assets.loss_rate")}</span><span>{t("assets.loss_col_value")}</span>
            </Row>
            {(d.items || []).map((ln) => (
              <Row key={ln.id} cols="1.8fr 90px 70px 100px 110px">
                <span><span style={{ fontWeight: 600, color: T.t1 }}>{itemText(ln)}</span>{ln.code ? <div style={{ fontSize: 10.5, color: T.t4 }}>{ln.code}</div> : null}</span>
                <span style={{ color: (ln.from_condition || "good") === "damaged" ? T.amb : T.t3 }}>{t((ln.from_condition || "good") === "damaged" ? "assets.loss_bucket_damaged" : "assets.loss_bucket_good")}</span>
                <span style={{ fontWeight: 700 }}>{fmtN(ln.qty)} {ln.unit || ""}</span>
                <span>{ln.rate != null ? rupee(ln.rate) : "—"}</span>
                <span>{ln.amount != null ? rupee(ln.amount) : "—"}</span>
              </Row>
            ))}
          </Panel>

          {(d.photos || []).length > 0 && (
            <div style={{ marginTop: 14 }}>
              <Field label={t("assets.loss_d_photos")}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {d.photos.map((u) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer"><img src={cld(u, "thumb")} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: `1.5px solid ${T.b2}`, display: "block" }} /></a>
                  ))}
                </div>
                {d.photos_pending > 0 && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 4 }}>{t("assets.grn_photos_pending", { n: d.photos_pending })}</div>}
              </Field>
            </div>
          )}

          {d.type === "lost" && (d.found_items || []).some((x) => N(x.found_qty) > 0) && (
            <Panel title={t("assets.loss_d_found_title")} style={{ marginTop: 14 }}>
              {(d.found_items || []).map((x) => (
                <div key={x.asset_item_id} style={{ padding: "8px 15px", fontSize: 12, borderBottom: `1px solid ${T.b1}` }}>
                  {t("assets.loss_d_found_line", { item: itemText(x), lost: fmtN(x.lost_qty), found: fmtN(x.found_qty), left: fmtN(x.left) })}
                </div>
              ))}
              {(d.found || []).map((f) => (
                <div key={f.id} style={{ padding: "6px 15px", fontSize: 11, color: T.t3 }}>
                  {f.voucher_no} · {fmtD(f.date)} · {f.created_by_name || ""}{f.note ? " · " + f.note : ""}
                </div>
              ))}
            </Panel>
          )}

          {mode && (
            <div style={{ marginTop: 16, padding: 14, border: `1.5px solid ${mode === "approve" ? "#EAD3A3" : T.b1}`, borderRadius: 10, background: T.surfaceB }}>
              {mode === "approve" && <>
                <div style={{ fontSize: 12, color: T.t2, marginBottom: 10 }}>{t("assets.loss_approve_confirm")}</div>
                {noRate.map((ln) => (
                  <div key={ln.id} style={{ marginBottom: 8 }}>
                    <Field label={t("assets.loss_approve_rate", { item: itemText(ln) })}>
                      <input value={rates[ln.asset_item_id] || ""} inputMode="decimal" style={inpSm}
                        onChange={(e) => setRates((p) => ({ ...p, [ln.asset_item_id]: e.target.value.replace(/[^0-9.]/g, "") }))} />
                    </Field>
                  </div>
                ))}
                <Field label={t("assets.loss_approve_note")}><input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} style={inp} /></Field>
              </>}
              {mode === "reject" && <>
                <div style={{ fontSize: 12, color: T.t2, marginBottom: 10 }}>{t("assets.loss_reject_hint")}</div>
                <Field label={t("assets.loss_reject_reason")}><input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} style={inp} /></Field>
              </>}
              {mode === "cancel" && <>
                <div style={{ fontSize: 12, color: T.t2, marginBottom: 10 }}>{t("assets.loss_cancel_confirm")}</div>
                <Field label={t("assets.loss_cancel_reason")}><input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} style={inp} /></Field>
              </>}
              {mode === "found" && <>
                <div style={{ fontSize: 12, color: T.t2, marginBottom: 10 }}>{t("assets.loss_found_hint", { place: incPlace(d) })}</div>
                {(d.found_items || []).filter((x) => N(x.left) > 0).map((x) => (
                  <div key={x.asset_item_id} style={{ display: "grid", gridTemplateColumns: "1.6fr 90px 130px", gap: 8, alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontSize: 12.5 }}>{itemText(x)} <span style={{ fontSize: 10.5, color: T.t4 }}>{t("assets.loss_found_left", { n: fmtN(x.left) })}</span></span>
                    <input value={(found[x.asset_item_id] || {}).q || ""} inputMode="decimal" placeholder="0" style={inpSm}
                      onChange={(e) => setFound((p) => ({ ...p, [x.asset_item_id]: { ...(p[x.asset_item_id] || {}), q: e.target.value.replace(/[^0-9.]/g, "") } }))} />
                    <PickSelect value={(found[x.asset_item_id] || {}).c || "good"} style={inpSm}
                      onChange={(e) => setFound((p) => ({ ...p, [x.asset_item_id]: { ...(p[x.asset_item_id] || {}), c: e.target.value } }))}>
                      <option value="good">{t("assets.loss_bucket_good")}</option>
                      <option value="damaged">{t("assets.loss_bucket_damaged")}</option>
                    </PickSelect>
                  </div>
                ))}
                <Field label={t("assets.loss_found_note")}><input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} style={inp} /></Field>
              </>}
            </div>
          )}
          <ErrBox>{error}</ErrBox>
        </>
      )}
    </Drawer>
  );
}

function AssetsModule({ deepLink, onDeepLinkDone }) {
  const me = useMemo(() => getUser() || {}, []);
  const isAdmin = ["admin", "super_admin"].includes(String(me.role || "").toLowerCase());
  // Roles & Access (5 Oct 2026): shared helper (utils/perms) — server jaisa.
  // Row na ho to khula, par Viewer sirf dekhta hai (pehle yahan Viewer ko bhi
  // har button milta tha aur server 403 deta tha).
  //   Create = opening / naya asset / import / kharid ki maang
  //   Entry  = voucher (GRN, issue, transfer, return, repair), ginti (transition me Create bhi)
  //   Ginti = Entry / Create / Edit — 9 Oct 2026 se Edit wala bhi gin sakta hai (server ASSET_COUNT)
  //   category / incharge = Create (transition me Edit bhi)
  //   Edit = asset sudhaar · Approve = ginti manzoor · Export = poori list ki Excel
  //   Delete = asset hatana / wapas laana (soft, strict — server jaisa) + kisi aur ka voucher cancel
  const canCreate = can("Assets", "create", me), canEdit = can("Assets", "edit", me), canApprove = can("Assets", "approve", me);
  const canEntryA = canEntry("Assets", me);
  const canGinti = canEntryA || canEdit;
  const canDelete = canAny("Assets", "delete", { strict: true }, me);
  const canSetup = canAny("Assets", "create", {}, me) || canEdit;
  const canExport = can("Assets", "export", me);

  const [tab, setTab] = useState("dashboard");
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState(null);
  const [pickers, setPickers] = useState({});
  const [dash, setDash] = useState(null);
  const [items, setItems] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [voucherId, setVoucherId] = useState(null);
  const [openItem, setOpenItem] = useState(null);
  const [grnOpen, setGrnOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [moveKind, setMoveKind] = useState(null);      // transfer | return
  const [repairKind, setRepairKind] = useState(null);  // out | in
  const [verifyId, setVerifyId] = useState(null);
  const [newVerify, setNewVerify] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const [inchOpen, setInchOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // Kharid: nayi maang, aur kisi order ka baaki maal receive karna.
  const [buyOpen, setBuyOpen] = useState(false);
  const [recvOrder, setRecvOrder] = useState(null);
  const [requestId, setRequestId] = useState(null);
  const [newRequest, setNewRequest] = useState(false);
  // Maang se "Issue karo" — form usi maang ke saath khulta hai.
  const [issuePreset, setIssuePreset] = useState(null);
  const [openReqCount, setOpenReqCount] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  // Nuksan: report bharna (gum / toota / kabad) aur ek report kholna.
  const [lossKind, setLossKind] = useState(null);
  const [lossPreset, setLossPreset] = useState(null);
  const [incidentId, setIncidentId] = useState(null);
  // Export "abhi kya kahan pada hai" ki Excel deta hai. Ise wapas import nahi
  // karna — server bhi rok deta hai; qty sudhaarne ka rasta Ginti hai.
  const [exportErr, setExportErr] = useState("");
  const doExport = async () => {
    setExportErr("");
    try {
      saveBlob(await fetchBlob("/assets/export/opening", t("assets.export_failed")),
        `asset-stock-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (e) { setExportErr(e.message || t("assets.export_failed")); }
  };

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    const [m, p, d, it] = await Promise.all([
      api.get("/assets/meta").catch(() => null),
      api.get("/assets/pickers").catch(() => null),
      api.get("/assets/dashboard").catch(() => null),
      api.get("/assets/items").catch(() => null),
    ]);
    api.get("/assets/requests?status=open&limit=300")
      .then((r) => setOpenReqCount(r && r.success ? (r.data || []).length : 0)).catch(() => {});
    setMeta(m && m.success ? m.data : { categories: [], warehouses: [], incharges: [], my_warehouse_ids: [] });
    setPickers(p && p.success ? p.data || {} : {});
    setDash(d && d.success ? d.data : null);
    setItems(it && it.success ? it.data || [] : []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const refresh = useCallback(() => { load(true); setRefreshKey((k) => k + 1); }, [load]);

  // Notification ka link (/assets?id=<voucher>) — App.js se deepLink aata hai;
  // seedha URL se khula ho to query bhi dekh lo.
  useEffect(() => {
    if (!deepLink) return;
    // Gum/kabad ki notification (/assets?incident=<id>) — App.js object bhejta hai.
    if (typeof deepLink === "object" && deepLink.incident) { setIncidentId(Number(deepLink.incident)); setTab("loss"); }
    else { setVoucherId(Number(deepLink)); setTab("movements"); }
    if (onDeepLinkDone) onDeepLinkDone();
  }, [deepLink, onDeepLinkDone]);
  useEffect(() => {
    try {
      if (!/^\/assets/.test(window.location.pathname)) return;
      const q = new URLSearchParams(window.location.search);
      const id = q.get("id");
      if (id && /^\d+$/.test(id)) { setVoucherId(Number(id)); setTab("movements"); }
      // Maang ki notification /assets?req=<id> par aati hai — wo voucher nahi
      // hai, isliye alag param.
      const rq = q.get("req");
      if (rq && /^\d+$/.test(rq)) { setRequestId(Number(rq)); setTab("requests"); }
      const inc = q.get("incident");
      if (inc && /^\d+$/.test(inc)) { setIncidentId(Number(inc)); setTab("loss"); }
    } catch (_) { /* URL na padh paaye to kuch nahi */ }
  }, []);

  // Custody row se khula item register list se poora hota hai (GET /items/:id nahi hai).
  const itemFull = useMemo(() => {
    if (!openItem) return null;
    return items.find((i) => i.id === openItem.id) || openItem;
  }, [openItem, items]);

  // Ginti list se "sudhaar voucher" par click — voucher Movements ka hai,
  // isliye tab bhi wahi khul jaata hai, warna aadmi Ginti par khada rehta
  // hai aur drawer band karte hi wo voucher dobara nahi milta.
  const openVoucherInMovements = useCallback((id) => { setTab("movements"); setVoucherId(id); }, []);

  const cats = (meta && meta.categories) || [];
  const pendingCount = dash && dash.tiles ? N(dash.tiles.awaiting_accept) : 0;
  const openVerifCount = dash && dash.tiles ? N(dash.tiles.open_verifications) : 0;
  const lossPendingCount = dash && dash.tiles ? N(dash.tiles.loss_pending) : 0;
  const TABS = [
    { id: "dashboard", l: t("assets.tab_dashboard"), I: IcChart },
    { id: "register", l: t("assets.tab_register"), I: IcList },
    { id: "grn", l: t("assets.tab_grn"), I: IcIn },
    { id: "requests", l: t("assets.tab_requests"), I: IcHand, badge: openReqCount || null },
    { id: "movements", l: t("assets.tab_movements"), I: IcTrns, badge: pendingCount || null },
    { id: "verify", l: t("assets.tab_verify"), I: IcCount, badge: openVerifCount || null },
    { id: "loss", l: t("assets.tab_loss"), I: IcAlert, badge: lossPendingCount || null },
    { id: "custody", l: t("assets.tab_custody"), I: IcUser },
    { id: "rent", l: t("assets.tab_rent"), I: IcRupee },
  ];

  if (loading) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", flexDirection: "column", gap: 14 }}>
      <div style={{ width: 36, height: 36, border: "3px solid #E2E8F0", borderTopColor: T.ind, borderRadius: "50%", animation: "assets-spin 0.7s linear infinite" }} />
      <div style={{ fontSize: 13, color: "#8896A6" }}>{t("assets.loading")}</div>
      <style>{`@keyframes assets-spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  return (
    <div style={{ background: T.bg, height: "100%", display: "flex", flexDirection: "column", fontFamily: "'Segoe UI',system-ui,sans-serif" }}>
      <div style={{ flex: 1, overflowY: "auto", padding: "14px 18px 20px" }}>
        <div style={{ display: "flex", gap: 2, borderBottom: `1.5px solid ${T.b1}`, marginBottom: 16, overflowX: "auto" }}>
          {TABS.map((x) => (
            <button key={x.id} type="button" onClick={() => setTab(x.id)}
              style={{ padding: "9px 15px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", border: "none", background: "none", fontFamily: "inherit", marginBottom: "-1.5px", display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", color: tab === x.id ? T.ind : T.t3, borderBottom: `2px solid ${tab === x.id ? T.ind : "transparent"}` }}>
              <x.I size={13} color="currentColor" />{x.l}
              {x.badge > 0 && <span style={{ fontSize: 10, background: T.ambL, color: T.amb, borderRadius: 8, padding: "1px 6px", fontWeight: 700 }}>{x.badge}</span>}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <button type="button" onClick={refresh} title={t("assets.refresh")}
            style={{ border: "none", background: "none", cursor: "pointer", color: T.t3, fontFamily: "inherit", fontSize: 11.5, padding: "9px 6px", display: "flex", alignItems: "center", gap: 5 }}>
            <IcRefresh size={12} color="currentColor" />{t("assets.refresh")}
          </button>
        </div>

        {tab === "dashboard" && <DashboardTab dash={dash} warehouses={(meta && meta.warehouses) || []} onOpenVoucher={setVoucherId} onGo={setTab} />}
        {tab === "register" && (
          <RegisterTab items={items} cats={cats} warehouses={(meta && meta.warehouses) || []} canSetup={canSetup} canCreate={canCreate} canExport={canExport} refreshKey={refreshKey} onOpenItem={setOpenItem}
            onCats={() => setCatsOpen(true)} onIncharge={() => setInchOpen(true)} onImport={() => setImportOpen(true)} onAddAsset={() => setAddOpen(true)}
            onExport={doExport} exportErr={exportErr} />
        )}
        {tab === "requests" && (
          <RequestsTab refreshKey={refreshKey} meta={meta} pickers={pickers}
            onNew={() => setNewRequest(true)} onOpen={setRequestId} />
        )}
        {tab === "grn" && (
          <GrnTab refreshKey={refreshKey} canCreate={canCreate} canEntry={canEntryA} onOpenVoucher={setVoucherId}
            onNew={() => setGrnOpen(true)}
            onNewBuy={() => setBuyOpen(true)}
            onReceive={setRecvOrder} />
        )}
        {tab === "movements" && (
          <MovementsTab refreshKey={refreshKey} meta={meta} pickers={pickers} canCreate={canEntryA}
            onIssue={() => setIssueOpen(true)} onTransfer={() => setMoveKind("transfer")} onReturn={() => setMoveKind("return")}
            onRepairOut={() => setRepairKind("out")} onRepairIn={() => setRepairKind("in")} onOpenVoucher={setVoucherId} />
        )}
        {tab === "verify" && (
          <VerificationsTab refreshKey={refreshKey} meta={meta} pickers={pickers} canCreate={canGinti}
            onNew={() => setNewVerify(true)} onOpen={setVerifyId} onOpenVoucher={openVoucherInMovements} />
        )}
        {tab === "loss" && (
          <LossTab refreshKey={refreshKey} meta={meta} pickers={pickers} canReport={String(me.role || "").toLowerCase() !== "viewer"}
            onNew={(k, p) => { setLossPreset(p || null); setLossKind(k); }} onOpen={setIncidentId} />
        )}
        {tab === "custody" && <CustodyTab refreshKey={refreshKey} meta={meta} pickers={pickers} onOpenItem={setOpenItem} />}
        {tab === "rent" && <RentTab refreshKey={refreshKey} />}
      </div>

      {voucherId && <VoucherDrawer id={voucherId} me={me} onClose={() => setVoucherId(null)} onChanged={refresh} />}
      {incidentId && (
        <IncidentDrawer id={incidentId} onClose={() => setIncidentId(null)} onChanged={refresh}
          onOpenVoucher={(vid) => { setIncidentId(null); openVoucherInMovements(vid); }} />
      )}
      <LossForm open={!!lossKind} kind={lossKind || "lost"} preset={lossPreset} meta={meta} me={me} canAll={isAdmin || canApprove} items={items}
        onClose={() => { setLossKind(null); setLossPreset(null); }} onSaved={(d) => { refresh(); if (d && d.id) setIncidentId(d.id); }} />
      {verifyId && (
        <VerificationDrawer id={verifyId} me={me} isAdmin={isAdmin} canApprove={canApprove}
          onClose={() => setVerifyId(null)} onChanged={refresh}
          onOpenVoucher={(vid) => { setVerifyId(null); openVoucherInMovements(vid); }} />
      )}
      {requestId && (
        <RequestDrawer id={requestId} canIssue={canEntryA} onClose={() => setRequestId(null)} onChanged={refresh}
          onOpenVoucher={(vid) => { setRequestId(null); openVoucherInMovements(vid); }}
          onIssue={(r) => {
            setRequestId(null);
            setIssuePreset({
              request_id: r.id, request_no: r.request_no, warehouse_id: r.warehouse_id,
              project_id: r.project_id, holder_id: r.created_by, days: r.days,
              lines: (r.items || []).filter((x) => x.asset_item_id && N(x.qty) > N(x.issued_qty))
                .map((x) => ({ asset_item_id: x.asset_item_id, qty: N(x.qty) - N(x.issued_qty) })),
            });
            setIssueOpen(true);
          }} />
      )}
      <NewRequestModal open={newRequest} meta={meta} pickers={pickers} items={items} me={me}
        onClose={() => setNewRequest(false)} onCreated={(d) => { refresh(); if (d && d.id) setRequestId(d.id); }} />
      {itemFull && <ItemDrawer item={itemFull} cats={cats} canEdit={canEdit} canDelete={canDelete} canTypeChange={canEdit && can("Warehouse", "create", me)} onClose={() => setOpenItem(null)} onChanged={refresh} onOpenVoucher={setVoucherId} />}

      <GrnForm open={grnOpen} meta={meta} pickers={pickers} cats={cats} canAll={isAdmin || canApprove} onClose={() => setGrnOpen(false)} onSaved={refresh} />
      <OrderReceiveModal order={recvOrder} onClose={() => setRecvOrder(null)} onSaved={refresh} />
      <NewPurchaseModal open={buyOpen} meta={meta} pickers={pickers} cats={cats} canAll={isAdmin || canApprove}
        onClose={() => setBuyOpen(false)} onSaved={refresh} />
      <IssueForm open={issueOpen} meta={meta} pickers={pickers} me={me} canAll={isAdmin || canApprove} preset={issuePreset}
        onClose={() => { setIssueOpen(false); setIssuePreset(null); }} onSaved={refresh} />
      <MoveForm open={!!moveKind} kind={moveKind || "transfer"} meta={meta} pickers={pickers} me={me} canAll={isAdmin || canApprove} onClose={() => setMoveKind(null)} onSaved={refresh} />
      <AddAssetForm open={addOpen} meta={meta} pickers={pickers} cats={cats} me={me} onClose={() => setAddOpen(false)} onSaved={refresh} />
      <RepairForm open={!!repairKind} kind={repairKind || "out"} meta={meta} pickers={pickers} me={me} canAll={isAdmin || canApprove} onClose={() => setRepairKind(null)} onSaved={refresh} />
      <NewVerificationModal open={newVerify} meta={meta} pickers={pickers} me={me}
        onClose={() => setNewVerify(false)} onCreated={(d) => { refresh(); if (d && d.id) setVerifyId(d.id); }} onOpenExisting={setVerifyId} />
      <CategoriesModal open={catsOpen} cats={cats} onClose={() => setCatsOpen(false)} onChanged={() => load(true)} />
      <InchargesModal open={inchOpen} meta={meta} users={pickers.users || []} onClose={() => setInchOpen(false)} onChanged={() => load(true)} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} onDone={refresh} />
    </div>
  );
}

export default AssetsModule;
// Test ke liye (Entry Edit — voucher badlo: EntryEdit.surfaces.test.js)
export { VoucherDrawer };

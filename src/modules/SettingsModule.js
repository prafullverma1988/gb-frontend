import { useState, useEffect, useMemo, useRef, Fragment } from "react";
import PickSelect from "../components/PickSelect";
import api, { getUser } from "../config/api";
import { clearPhotoPolicyCache } from "../utils/photoPolicy";
import MapPicker from "../components/MapPicker";
import RecycleBin from "./shared/RecycleBin";
import { t, getLang, setLang, LANGS } from "../i18n";
import { BackClose } from "../utils/backNav";
import { canAny } from "../utils/perms";
import BrowserPush from "../components/BrowserPush";
import { buildIndex, searchSettings, revealSetting } from "./settings/searchIndex";
import { SearchBox, SearchResults } from "./settings/SettingsSearch";

// ─── ICON COMPONENT ──────────────────────────────────────────────────
const Icon = ({ d, size = 20, color = "currentColor", fill = "none", strokeWidth = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

// ─── SVG ICONS ───────────────────────────────────────────────────────
const IcBuilding   = (p) => <Icon {...p} d="M3 21V8l9-5 9 5v13M9 21v-6h6v6M12 3v18" />;
const IcShield     = (p) => <Icon {...p} d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />;
const IcLayers     = (p) => <Icon {...p} d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />;
const IcCalendar   = (p) => <Icon {...p} d="M19 4H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2zM16 2v4M8 2v4M3 10h18" />;
const IcBank       = (p) => <Icon {...p} d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3" />;
const IcBox        = (p) => <Icon {...p} d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />;
const IcStore      = (p) => <Icon {...p} d="M3 21V9l9-6 9 6v12M7 21v-8h10v8M7 17h10" />;
// Roles & Access me store ke column project se alag dikhein — halki "stone"
// zameen aur dheema rang. Rang sajawat nahi, sirf pehchaan.
const STORE_UI = { tint: "#F7F6F2", head: "#57534E", line: "#E7E5E4" };
const IcCamera     = (p) => <Icon {...p} d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2zM12 17a4 4 0 100-8 4 4 0 000 8z" />;
const IcDollar     = (p) => <Icon {...p} d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />;
const IcBell       = (p) => <Icon {...p} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />;
const IcHash       = (p) => <Icon {...p} d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />;
const IcClipboard  = (p) => <Icon {...p} d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2M9 2h6a1 1 0 011 1v2a1 1 0 01-1 1H9a1 1 0 01-1-1V3a1 1 0 011-1z" />;
const IcCheck      = (p) => <Icon {...p} d="M20 6L9 17l-5-5" />;
const IcChevR      = (p) => <Icon {...p} d="M9 18l6-6-6-6" />;
const IcEdit       = (p) => <Icon {...p} d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />;
const IcTrash      = (p) => <Icon {...p} d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6" />;
const IcPlus       = (p) => <Icon {...p} d="M12 5v14M5 12h14" />;
const IcUsers      = (p) => <Icon {...p} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75M9 7a4 4 0 100 8 4 4 0 000-8z" />;
const IcLock       = (p) => <Icon {...p} d="M19 11H5a2 2 0 00-2 2v7a2 2 0 002 2h14a2 2 0 002-2v-7a2 2 0 00-2-2zM7 11V7a5 5 0 0110 0v4" />;
const IcGlobe      = (p) => <Icon {...p} d="M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10A15.3 15.3 0 0112 2z" />;
const IcTool       = (p) => <Icon {...p} d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />;
const IcSave       = (p) => <Icon {...p} d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2zM17 21v-8H7v8M7 3v5h8" />;
const IcX          = (p) => <Icon {...p} d="M18 6L6 18M6 6l12 12" />;
const IcPhone      = (p) => <Icon {...p} d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.362 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0122 16.92z" />;
const IcFolder     = (p) => <Icon {...p} d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />;
const IcLayout     = (p) => <Icon {...p} d="M3 3h18v18H3zM3 9h18M9 21V9" />;
const IcScale      = (p) => <Icon {...p} d="M12 3v18M7 21h10M5 7h14M5 7l-3 6a3 3 0 006 0zM19 7l-3 6a3 3 0 006 0z" />;

// ─── BALANCED THEME TOKENS ───────────────────────────────────────────
const T = {
  bg: "#F4F6F9",
  card: "#FFFFFF",
  cardHover: "#FAFBFC",
  blue: "#2563EB",
  blueSoft: "#EFF6FF",
  blueMid: "#3B82F6",
  green: "#059669",
  greenSoft: "#ECFDF5",
  amber: "#D97706",
  amberSoft: "#FFFBEB",
  red: "#DC2626",
  redSoft: "#FEF2F2",
  purple: "#7C3AED",
  purpleSoft: "#F5F3FF",
  teal: "#0D9488",
  tealSoft: "#F0FDFA",
  text: "#111827",
  textMid: "#4B5563",
  textLight: "#9CA3AF",
  border: "#E5E7EB",
  borderLight: "#F3F4F6",
  shadow: "0 1px 3px rgba(0,0,0,0.08)",
  shadowMd: "0 4px 12px rgba(0,0,0,0.1)",
  shadowLg: "0 12px 40px rgba(0,0,0,0.18)",
  radius: 10,
  radiusSm: 6,
  font: "'Segoe UI', system-ui, -apple-system, sans-serif",
  whatsapp: "#25D366",
  whatsappSoft: "#E8FFF0",
};

// ─── PROJECTS DATA (for project access) ──────────────────────────────
// allProjects loaded dynamically in RolesAccess component
const allProjects = []; // fallback — real data from API

// ─── REUSABLE COMPONENTS ─────────────────────────────────────────────

function Toggle({ value, onChange, disabled = false }) {
  return (
    <button onClick={() => !disabled && onChange(!value)}
      style={{ width: 44, height: 24, borderRadius: 12, border: "none", background: value ? T.blue : "#D1D5DB", position: "relative", cursor: disabled ? "not-allowed" : "pointer", transition: "background 0.2s", opacity: disabled ? 0.5 : 1, flexShrink: 0 }}>
      <div style={{ width: 18, height: 18, borderRadius: "50%", background: "white", position: "absolute", top: 3, left: value ? 23 : 3, transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />
    </button>
  );
}

function ToggleRow({ icon, label, desc, value, onChange }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 0", borderBottom: `1px solid ${T.borderLight}` }}>
      <div style={{ width: 36, height: 36, borderRadius: 8, background: T.blueSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{icon}</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{label}</div>
        {desc && <div style={{ fontSize: 12, color: T.textLight, marginTop: 2 }}>{desc}</div>}
      </div>
      <Toggle value={value} onChange={onChange} />
    </div>
  );
}


// ─── PERMISSION KA MATLAB (hover par dikhta hai) ─────────────────────
// Har box ka matlab admin ko saaf hona chahiye — warna wo tick hata kar
// samajhta hai ki rok lag gayi, aur asal me lagi hi nahi hoti.
//
// PERM_LIVE batati hai ki kaunsi rok kahan tak SACH ME lagti hai:
//   "server" — API bhi rokti hai (asli rok)
//   "app"    — sirf screen (web/mobile) ka button chhupta hai, API khuli hai
//   (nadaarad) — abhi kuch nahi rokta, sirf record hai
// Ye list asli code se banayi gayi hai (scripts/gen-perm-reference.js wahi
// routes padhta hai). Roles & Access v2 (5 Oct 2026) ke baad:
//   • Entry 16 row par server padhta hai — transition me "Entry YA Create"
//     (middleware/auth.js entryOrCreate), isliye Create wale ka kaam nahi rukta.
//     Design (17 Oct 2026): Entry = sirf Design Request bhejna.
//   • Overview / Reports ka View ab sirf tab/screen kholta hai — data apne
//     source module ki View se (finance ki lists se "Overview"/"Reports" hate).
//   • Fin Activity (Transaction) ka View server par finance list kholta hai;
//     baaki box bujhe — kaam Finance row se.
//   • Export: jahan file server banata hai (DPR PDF, ledger, Fuel/Machinery
//     report, sheet, KML, opening XLSX, salary sheet) wahan "server"; jahan
//     browser/phone banata hai (CSV, print) wahan "app".
//   • Approve: Approvals drawer bhi ab matrix ka Approve tick maangta hai
//     (routes/approvals.js), isliye Design ka Approve bhi "server".
const PERM_LIVE = {
  view:    { "*": "app", "Flags": "server", "CRM": "server", "Township CRM": "server", "Tenders": "server", "Team & HR": "server", "Machinery": "server", "Equipment": "server", "Subcon": "server", "Estimate": "server", "Finance": "server", "Fuel": "server", "Procurement": "server", "Warehouse": "server", "Material": "server", "Assets": "server", "Financial Reports": "server", "Users & Roles": "server", "Attendance": "server", "Transaction": "server", "Mapping": "server", "Pulse": "server", "RMC": "server", "Road Levels": "server", "Budget": "server" },
  create:  { "Attendance": "server", "CRM": "server", "Design": "server", "Equipment": "server", "Estimate": "server", "Finance": "server", "Fuel": "server", "Library": "server", "MOM": "server", "Machinery": "server", "Procurement": "server", "Projects": "server", "Subcon": "server", "Team & HR": "server", "Tenders": "server", "Township CRM": "server", "Users & Roles": "server", "Warehouse": "server", "Material": "server", "Mapping": "server", "Assets": "server", "Tasks": "server", "To Do": "server", "Budget": "server", "Site / DPR": "server", "RMC": "server", "Road Levels": "server", "Party": "server" },
  entry:   { "Site / DPR": "server", "Tasks": "server", "Material": "server", "Attendance": "server", "Equipment": "server", "Files": "server", "Procurement": "server", "Warehouse": "server", "Fuel": "server", "Machinery": "server", "Assets": "server", "RMC": "server", "Tenders": "server", "Mapping": "server", "Finance": "server", "Design": "server" },
  edit:    { "Flags": "server", "Attendance": "server", "CRM": "server", "Design": "server", "Equipment": "server", "Estimate": "server", "Finance": "server", "Fuel": "server", "Library": "server", "MOM": "server", "Machinery": "server", "Procurement": "server", "Projects": "server", "Subcon": "server", "Team & HR": "server", "Tenders": "server", "Township CRM": "server", "Users & Roles": "server", "Warehouse": "server", "Mapping": "server", "Assets": "server", "Tasks": "server", "To Do": "server", "Budget": "server", "RMC": "server", "Road Levels": "server", "Party": "server", "Material": "server", "Site / DPR": "server" },
  delete:  { "Attendance": "server", "CRM": "server", "Design": "server", "Equipment": "server", "Estimate": "server", "Finance": "server", "Fuel": "server", "Library": "server", "MOM": "server", "Machinery": "server", "Projects": "server", "Subcon": "server", "Team & HR": "server", "Tenders": "server", "Township CRM": "server", "Users & Roles": "server", "Warehouse": "server", "Mapping": "server", "Tasks": "server", "To Do": "server", "RMC": "server", "Road Levels": "server", "Party": "server", "Budget": "server", "Files": "server", "Material": "server", "Procurement": "server", "Assets": "server", "Site / DPR": "server" },
  approve: { "Attendance": "server", "Finance": "server", "Procurement": "server", "Team & HR": "server", "Warehouse": "server", "Mapping": "server", "Assets": "server", "Site / DPR": "server", "Equipment": "server", "RMC": "server", "Fuel": "server", "Subcon": "server", "Estimate": "server", "CRM": "server", "Budget": "server", "Design": "server" },
  export:  { "Site / DPR": "server", "Finance": "server", "Financial Reports": "app", "Party": "server", "Fuel": "server", "Machinery": "server", "Road Levels": "server", "Tenders": "server", "Assets": "server", "Team & HR": "server",
             "Mapping": "app", "Projects": "app", "Estimate": "app", "Tasks": "app", "Subcon": "app", "Reports": "app", "Library": "app", "CRM": "app", "MOM": "app", "Procurement": "app", "Warehouse": "app" },
};
// Module ka apna naam pehle, "*" sirf tab jab uske liye kuch likha na ho.
const permLive = (mod, act) => (PERM_LIVE[act] || {})[mod] || (PERM_LIVE[act] || {})["*"] || null;

// Jahan server "row hi nahi" ko BAND maanta hai (strict) — matrix ka "Row save
// nahi — default" isi se banta hai, aur hover par chetavni bhi.
const PERM_STRICT = {
  "Users & Roles": ["view", "create", "edit", "delete"],
  "Flags": ["view", "edit"],   // Flag Center (28 Oct 2026): row na ho to server band rakhta hai
  "Road Levels": ["create", "edit", "delete"],
  "Site / DPR": ["approve"],
  "Budget": ["approve"],
  "Attendance": ["approve"],
  "Team & HR": ["approve"],
  "Fuel": ["approve", "delete"],
  "Equipment": ["approve"],
  "Finance": ["delete"],
  // Review fix (5 Oct 2026): pehle sirf Admin ke delete — ab tick se, par row na ho to BAND.
  "Procurement": ["delete"],   // MR / GRN delete
  "Warehouse": ["delete"],     // issue / transfer delete
  "Projects": ["delete"],      // project archive
};

// Har row/box ka matlab — teeno bhasha me (t()). Box ke teen roop:
//   () => t(key)  — box chalta hai, ye uska matlab
//   NA            — is row par lagoo nahi ("–" bujha box)
//   naTip(key)    — bujha box, par hover par wajah (Settings: sirf Admin;
//                   Fin Activity: kaam Finance row se)
// Entry sirf 16 row par khulta hai (Site / DPR, Tasks, Material, Attendance,
// Equipment, Files, Procurement, Warehouse, Fuel, Machinery, Assets, RMC,
// Tenders, Mapping, Finance, Design) — baaki sab par NA.
const NA = "—";
const naTip = (key) => ({ na: true, tip: () => t(key) });
const PERM_HELP = {
  "Projects": {
    view: () => t("settings.perm_projects_view"), create: () => t("settings.perm_projects_create"), entry: NA, edit: () => t("settings.perm_projects_edit"),
    delete: () => t("settings.perm_projects_delete"), approve: NA, export: () => t("settings.perm_projects_export"),
  },
  "Design": {
    view: () => t("settings.perm_design_view"), create: () => t("settings.perm_design_create"), entry: () => t("settings.perm_design_entry"), edit: () => t("settings.perm_design_edit"),
    delete: () => t("settings.perm_design_delete"), approve: () => t("settings.perm_design_approve"), export: NA,   // koi design export button/route tick nahi padhta
  },
  "Finance": {
    view: () => t("settings.perm_finance_view"), create: () => t("settings.perm_finance_create"), entry: () => t("settings.perm_finance_entry"), edit: () => t("settings.perm_finance_edit"),
    delete: () => t("settings.perm_finance_delete"), approve: () => t("settings.perm_finance_approve"), export: () => t("settings.perm_finance_export"),
  },
  "Financial Reports": {
    view: () => t("settings.perm_finrep_view"), create: NA, entry: NA, edit: NA,
    delete: NA, approve: NA, export: () => t("settings.perm_finrep_export"),
  },
  "Pulse": {
    view: () => t("settings.perm_pulse_view"), create: NA, entry: NA, edit: NA,
    delete: NA, approve: NA, export: NA,
  },
  "Flags": {
    view: () => t("settings.perm_flags_view"), create: NA, entry: NA, edit: () => t("settings.perm_flags_edit"),
    delete: NA, approve: NA, export: NA,
  },
  "Mapping": {
    view: () => t("settings.perm_mapping_view"), create: () => t("settings.perm_mapping_create"), entry: () => t("settings.perm_mapping_entry"), edit: () => t("settings.perm_mapping_edit"),
    delete: () => t("settings.perm_mapping_delete"), approve: () => t("settings.perm_mapping_approve"), export: () => t("settings.perm_mapping_export"),
  },
  "Procurement": {
    view: () => t("settings.perm_procurement_view"), create: () => t("settings.perm_procurement_create"), entry: () => t("settings.perm_procurement_entry"), edit: () => t("settings.perm_procurement_edit"),
    delete: () => t("settings.perm_procurement_delete"), approve: () => t("settings.perm_procurement_approve"), export: () => t("settings.perm_procurement_export"),
  },
  "Warehouse": {
    view: () => t("settings.perm_warehouse_view"), create: () => t("settings.perm_warehouse_create"), entry: () => t("settings.perm_warehouse_entry"), edit: () => t("settings.perm_warehouse_edit"),
    delete: () => t("settings.perm_warehouse_delete"), approve: () => t("settings.perm_warehouse_approve"), export: () => t("settings.perm_warehouse_export"),
  },
  "Fuel": {
    view: () => t("settings.perm_fuel_view"), create: () => t("settings.perm_fuel_create"), entry: () => t("settings.perm_fuel_entry"), edit: () => t("settings.perm_fuel_edit"),
    delete: () => t("settings.perm_fuel_delete"), approve: () => t("settings.perm_fuel_approve"), export: () => t("settings.perm_fuel_export"),
  },
  "Machinery": {
    view: () => t("settings.perm_machinery_view"), create: () => t("settings.perm_machinery_create"), entry: () => t("settings.perm_machinery_entry"), edit: () => t("settings.perm_machinery_edit"),
    delete: () => t("settings.perm_machinery_delete"), approve: NA, export: () => t("settings.perm_machinery_export"),
  },
  "Assets": {
    view: () => t("settings.perm_assets_view"), create: () => t("settings.perm_assets_create"), entry: () => t("settings.perm_assets_entry"), edit: () => t("settings.perm_assets_edit"),
    delete: () => t("settings.perm_assets_delete"), approve: () => t("settings.perm_assets_approve"), export: () => t("settings.perm_assets_export"),
  },
  "RMC": {
    view: () => t("settings.perm_rmc_view"), create: () => t("settings.perm_rmc_create"), entry: () => t("settings.perm_rmc_entry"), edit: () => t("settings.perm_rmc_edit"),
    delete: () => t("settings.perm_rmc_delete"), approve: () => t("settings.perm_rmc_approve"), export: NA,
  },
  "Road Levels": {
    view: () => t("settings.perm_road_view"), create: () => t("settings.perm_road_create"), entry: NA, edit: () => t("settings.perm_road_edit"),
    delete: () => t("settings.perm_road_delete"), approve: NA, export: () => t("settings.perm_road_export"),
  },
  "Team & HR": {
    view: () => t("settings.perm_teamhr_view"), create: () => t("settings.perm_teamhr_create"), entry: NA, edit: () => t("settings.perm_teamhr_edit"),
    delete: () => t("settings.perm_teamhr_delete"), approve: () => t("settings.perm_teamhr_approve"), export: () => t("settings.perm_teamhr_export"),
  },
  "CRM": {
    view: () => t("settings.perm_crm_view"), create: () => t("settings.perm_crm_create"), entry: NA, edit: () => t("settings.perm_crm_edit"),
    delete: () => t("settings.perm_crm_delete"), approve: () => t("settings.perm_crm_approve"), export: () => t("settings.perm_crm_export"),
  },
  "MOM": {
    view: () => t("settings.perm_mom_view"), create: () => t("settings.perm_mom_create"), entry: NA, edit: () => t("settings.perm_mom_edit"),
    delete: () => t("settings.perm_mom_delete"), approve: NA, export: () => t("settings.perm_mom_export"),
  },
  "Township CRM": {
    view: () => t("settings.perm_township_view"), create: () => t("settings.perm_township_create"), entry: NA, edit: () => t("settings.perm_township_edit"),
    delete: () => t("settings.perm_township_delete"), approve: NA, export: NA,
  },
  "Tenders": {
    view: () => t("settings.perm_tenders_view"), create: () => t("settings.perm_tenders_create"), entry: () => t("settings.perm_tenders_entry"), edit: () => t("settings.perm_tenders_edit"),
    delete: () => t("settings.perm_tenders_delete"), approve: NA, export: () => t("settings.perm_tenders_export"),
  },
  "Reports": {
    view: () => t("settings.perm_reports_view"), create: NA, entry: NA, edit: NA,
    delete: NA, approve: NA, export: () => t("settings.perm_reports_export"),
  },
  "Library": {
    view: () => t("settings.perm_library_view"), create: () => t("settings.perm_library_create"), entry: NA, edit: () => t("settings.perm_library_edit"),
    delete: () => t("settings.perm_library_delete"), approve: NA, export: () => t("settings.perm_library_export"),
  },
  "Settings": {
    view: () => t("settings.perm_settings_view"), create: naTip("settings.perm_settings_admin_only"), entry: NA, edit: naTip("settings.perm_settings_admin_only"),
    delete: naTip("settings.perm_settings_admin_only"), approve: NA, export: NA,
  },
  "Users & Roles": {
    view: () => t("settings.perm_users_view"), create: () => t("settings.perm_users_create"), entry: NA, edit: () => t("settings.perm_users_edit"),
    delete: () => t("settings.perm_users_delete"), approve: NA, export: NA,
  },
  "Overview": {
    view: () => t("settings.perm_overview_view"), create: NA, entry: NA, edit: NA,
    delete: NA, approve: NA, export: NA,
  },
  "Estimate": {
    view: () => t("settings.perm_estimate_view"), create: () => t("settings.perm_estimate_create"), entry: NA, edit: () => t("settings.perm_estimate_edit"),
    delete: () => t("settings.perm_estimate_delete"), approve: () => t("settings.perm_estimate_approve"), export: () => t("settings.perm_estimate_export"),
  },
  "Budget": {
    view: () => t("settings.perm_budget_view"), create: () => t("settings.perm_budget_create"), entry: NA, edit: () => t("settings.perm_budget_edit"),
    delete: () => t("settings.perm_budget_delete"), approve: () => t("settings.perm_budget_approve"), export: NA,   // budget ka koi download abhi nahi
  },
  "Party": {
    view: () => t("settings.perm_party_view"), create: () => t("settings.perm_party_create"), entry: NA, edit: () => t("settings.perm_party_edit"),
    delete: () => t("settings.perm_party_delete"), approve: NA, export: () => t("settings.perm_party_export"),
  },
  "Transaction": {
    view: () => t("settings.perm_txn_view"), create: naTip("settings.perm_txn_via_finance"), entry: naTip("settings.perm_txn_via_finance"), edit: naTip("settings.perm_txn_via_finance"),
    delete: naTip("settings.perm_txn_via_finance"), approve: naTip("settings.perm_txn_via_finance"), export: naTip("settings.perm_txn_via_finance"),
  },
  "To Do": {
    view: () => t("settings.perm_todo_view"), create: () => t("settings.perm_todo_create"), entry: NA, edit: () => t("settings.perm_todo_edit"),
    delete: () => t("settings.perm_todo_delete"), approve: NA, export: NA,
  },
  "Tasks": {
    view: () => t("settings.perm_tasks_view"), create: () => t("settings.perm_tasks_create"), entry: () => t("settings.perm_tasks_entry"), edit: () => t("settings.perm_tasks_edit"),
    delete: () => t("settings.perm_tasks_delete"), approve: NA, export: () => t("settings.perm_tasks_export"),
  },
  "Material": {
    view: () => t("settings.perm_material_view"), create: () => t("settings.perm_material_create"), entry: () => t("settings.perm_material_entry"), edit: () => t("settings.perm_material_edit"),
    delete: () => t("settings.perm_material_delete"), approve: NA, export: NA,
  },
  "Subcon": {
    view: () => t("settings.perm_subcon_view"), create: () => t("settings.perm_subcon_create"), entry: NA, edit: () => t("settings.perm_subcon_edit"),
    delete: () => t("settings.perm_subcon_delete"), approve: () => t("settings.perm_subcon_approve"), export: () => t("settings.perm_subcon_export"),
  },
  "Attendance": {
    view: () => t("settings.perm_attendance_view"), create: () => t("settings.perm_attendance_create"), entry: () => t("settings.perm_attendance_entry"), edit: () => t("settings.perm_attendance_edit"),
    delete: () => t("settings.perm_attendance_delete"), approve: () => t("settings.perm_attendance_approve"), export: NA,
  },
  "Equipment": {
    view: () => t("settings.perm_eq_view"), create: () => t("settings.perm_eq_create"), entry: () => t("settings.perm_eq_entry"), edit: () => t("settings.perm_eq_edit"),
    delete: () => t("settings.perm_eq_delete"), approve: () => t("settings.perm_eq_approve"), export: NA,
  },
  "Files": {
    view: () => t("settings.perm_files_view"), create: NA, entry: () => t("settings.perm_files_entry"), edit: NA,
    delete: () => t("settings.perm_files_delete"), approve: NA, export: NA,
  },
  "Site / DPR": {
    view: () => t("settings.perm_dpr_view"), create: () => t("settings.perm_dpr_create"), entry: () => t("settings.perm_dpr_entry"), edit: () => t("settings.perm_dpr_edit"),
    delete: () => t("settings.perm_dpr_delete"), approve: () => t("settings.perm_dpr_approve"), export: () => t("settings.perm_dpr_export"),
  },
};
// Matrix me row ka naam — DB ki key (jaise "Transaction") wahi rehti hai, sirf
// dikhne wala naam badalta hai: Transaction → "Fin Activity" (5 Oct 2026).
const PERM_ROW_LABEL = {
  "Projects": () => t("settings.perm_row_projects"),
  "Design": () => t("settings.perm_row_design"),
  "Finance": () => t("settings.perm_row_finance"),
  "Financial Reports": () => t("settings.perm_row_finrep"),
  "Pulse": () => t("settings.perm_row_pulse"),
  "Flags": () => t("settings.perm_row_flags"),
  "Mapping": () => t("settings.perm_row_mapping"),
  "Procurement": () => t("settings.perm_row_procurement"),
  "Warehouse": () => t("settings.perm_row_warehouse"),
  "Fuel": () => t("settings.perm_row_fuel"),
  "Machinery": () => t("settings.perm_row_machinery"),
  "Assets": () => t("settings.perm_row_assets"),
  "RMC": () => t("settings.perm_row_rmc"),
  "Road Levels": () => t("settings.perm_row_road"),
  "Team & HR": () => t("settings.perm_row_teamhr"),
  "CRM": () => t("settings.perm_row_crm"),
  "MOM": () => t("settings.perm_row_mom"),
  "Township CRM": () => t("settings.perm_row_township"),
  "Tenders": () => t("settings.perm_row_tenders"),
  "Reports": () => t("settings.perm_row_reports"),
  "Library": () => t("settings.perm_row_library"),
  "Settings": () => t("settings.perm_row_settings"),
  "Users & Roles": () => t("settings.perm_row_users"),
  "Overview": () => t("settings.perm_row_overview"),
  "Estimate": () => t("settings.perm_row_estimate"),
  "Budget": () => t("settings.perm_row_budget"),
  "Party": () => t("settings.perm_row_party"),
  "Transaction": () => t("settings.perm_row_txn"),
  "To Do": () => t("settings.perm_row_todo"),
  "Tasks": () => t("settings.perm_row_tasks"),
  "Material": () => t("settings.perm_row_material"),
  "Subcon": () => t("settings.perm_row_subcon"),
  "Attendance": () => t("settings.perm_row_attendance"),
  "Equipment": () => t("settings.perm_row_eq"),
  "Files": () => t("settings.perm_row_files"),
  "Site / DPR": () => t("settings.perm_row_dpr"),
};
// "New role" ke shuruaati ticks (5 Oct 2026). DB me koi seed nahi — role banne
// ke turant baad yahi ticks PUT /settings/roles/:id/permissions se save hote
// hain (wahi raasta jo matrix ka "Update Permissions" leta hai).
const ROLE_PRESETS = {
  store_keeper: { Warehouse: ["view", "entry"], Material: ["view", "entry"], Assets: ["view", "entry"], Procurement: ["view"] },
};
const permRowLabel = (name) => (PERM_ROW_LABEL[name] ? PERM_ROW_LABEL[name]() : name);
const permText = (name, action) => {
  const v = (PERM_HELP[name] || {})[action];
  return typeof v === "function" ? v() : null;
};

// Ek box ka poora hover text — matlab + wo saaf chetavni ki rok abhi sach me
// lagti hai ya nahi.
function permTip(moduleName, action) {
  const v = (PERM_HELP[moduleName] || {})[action];
  const ACT = action.toUpperCase();
  if (v === NA || (v === undefined && action === "entry")) return `${ACT} — ${t("settings.perm_tip_na")}`;
  if (v && v.na) return `${ACT} — ${v.tip()}`;
  const head = permText(moduleName, action) || `${permRowLabel(moduleName)} — ${action}`;
  const live = permLive(moduleName, action);
  const strict = (PERM_STRICT[moduleName] || []).includes(action) ? `\n\n${t("settings.perm_tip_strict")}` : "";
  if (live === "server") return `${ACT}: ${head}${strict}`;
  if (live === "app")    return `${ACT}: ${head}\n\n${t("settings.perm_tip_app")}${strict}`;
  return `${ACT}: ${head}\n\n${t("settings.perm_tip_record")}`;
}

function SectionCard({ title, desc, children, action }) {
  return (
    <div data-card="" style={{ background: T.card, borderRadius: T.radius, border: `1px solid ${T.border}`, boxShadow: T.shadow, marginBottom: 20 }}>
      <div style={{ padding: "18px 22px", borderBottom: `1px solid ${T.borderLight}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: T.text }}>{title}</div>
          {desc && <div style={{ fontSize: 12, color: T.textLight, marginTop: 2 }}>{desc}</div>}
        </div>
        {action}
      </div>
      <div style={{ padding: "10px 22px 18px" }}>{children}</div>
    </div>
  );
}

// Designation — Library ki list se, free text nahi.
//
// Designation ek hi aadmi ke teen record par rehta hai (users, Party Library,
// Team & HR). Jab tak wo har jagah free text tha, ek hi kaam do-teen naam se
// likha jaata tha — "ENGINEER" aur "Engineer", "Supervisor" aur "Site
// Supervisor" — aur "kaunse designation ke kitne log" ka jawab kabhi sahi
// nahi aata tha. Ab har jagah yahi list hai: Library → Staff Designation.
//
// Purana naam jo list me nahi hai wo bhi dropdown me rehta hai, warna kisi
// ka record edit karte hi uska designation chupchaap gayab ho jaata.
// "+ New" se naam wahin Library me jud jaata hai — form chhod kar jaana
// na pade.
function DesignationField({ value, onChange, disabled = false, half = true, label = "Designation" }) {
  const [list, setList] = useState([]);
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState("");

  const load = async () => {
    try { const r = await api.get("/library/designations"); if (r.success) setList(r.data || []); } catch (e) {}
  };
  useEffect(() => { load(); }, []);

  const saveNew = async () => {
    const nm = fresh.trim();
    if (!nm) return;
    try {
      const r = await api.post("/library/designations", { name: nm });
      if (r.success) await load();
      // Naam pehle se ho (ya Library me jodne ka adhikar na ho) to bhi wahi
      // chun lo — user ka kaam yahan ruke nahi.
      onChange(r.success ? (r.data?.name || nm) : nm);
    } catch (e) { onChange(nm); }
    setAdding(false);
  };

  const box = { width: "100%", padding: "10px 14px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`,
    fontSize: 13.5, color: T.text, background: disabled ? T.borderLight : "white", outline: "none",
    boxSizing: "border-box", fontFamily: T.font };
  const btn = (dashed) => ({ padding: "0 12px", borderRadius: T.radiusSm, fontSize: 12.5, fontWeight: 600,
    cursor: "pointer", whiteSpace: "nowrap", fontFamily: T.font,
    border: dashed ? `1.5px dashed ${T.border}` : "none",
    background: dashed ? "white" : T.blue, color: dashed ? T.textMid : "white" });

  return (
    <div style={{ flex: half ? 1 : undefined, minWidth: half ? 200 : undefined }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, letterSpacing: "0.3px", display: "block", marginBottom: 6 }}>{label}</label>
      {adding ? (
        <div style={{ display: "flex", gap: 6 }}>
          <input autoFocus value={fresh} onChange={e => setFresh(e.target.value)} placeholder="e.g. Site Engineer"
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); saveNew(); } if (e.key === "Escape") setAdding(false); }}
            style={{ ...box, borderColor: T.blue }} />
          <button type="button" onClick={saveNew} style={btn(false)}>Add</button>
          <button type="button" onClick={() => setAdding(false)} style={btn(true)}>Cancel</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 6 }}>
          <PickSelect value={value || ""} onChange={e => onChange(e.target.value)} disabled={disabled}
            style={{ ...box, flex: 1, cursor: disabled ? "not-allowed" : "pointer" }}>
            <option value="">Select designation...</option>
            {list.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
            {!!value && !list.some(d => d.name === value) && <option value={value}>{value}</option>}
          </PickSelect>
          {!disabled && (
            <button type="button" onClick={() => { setFresh(""); setAdding(true); }} style={btn(true)}>+ New</button>
          )}
        </div>
      )}
    </div>
  );
}

function FormField({ label, value, onChange, placeholder, type = "text", half = false, disabled = false }) {
  return (
    <div style={{ flex: half ? 1 : undefined, minWidth: half ? 200 : undefined }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, letterSpacing: "0.3px", display: "block", marginBottom: 6 }}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} disabled={disabled}
        style={{ width: "100%", padding: "10px 14px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`, fontSize: 13.5, color: T.text, background: disabled ? T.borderLight : "white", outline: "none", boxSizing: "border-box", fontFamily: T.font, transition: "border 0.2s" }}
        onFocus={e => { if (!disabled) e.target.style.borderColor = T.blue; }}
        onBlur={e => e.target.style.borderColor = T.border}
      />
    </div>
  );
}

function FormSelect({ label, value, onChange, options, half = false }) {
  return (
    <div style={{ flex: half ? 1 : undefined, minWidth: half ? 200 : undefined }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, letterSpacing: "0.3px", display: "block", marginBottom: 6 }}>{label}</label>
      <PickSelect value={value} onChange={e => onChange(e.target.value)}
        style={{ width: "100%", padding: "10px 14px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`, fontSize: 13.5, color: T.text, background: "white", outline: "none", cursor: "pointer", fontFamily: T.font, boxSizing: "border-box" }}>
        {options.map(o => <option key={o.value || o} value={o.value || o}>{o.label || o}</option>)}
      </PickSelect>
    </div>
  );
}

function Badge({ text, color = T.blue, bg = T.blueSoft }) {
  return <span style={{ fontSize: 11, fontWeight: 600, color, background: bg, padding: "3px 10px", borderRadius: 20, whiteSpace: "nowrap" }}>{text}</span>;
}

function SaveBtn({ onClick, label = "Save Changes" }) {
  return (
    <button onClick={onClick}
      style={{ padding: "10px 24px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, boxShadow: `0 3px 10px ${T.blue}33`, transition: "transform 0.1s" }}
      onMouseDown={e => e.currentTarget.style.transform = "scale(0.97)"}
      onMouseUp={e => e.currentTarget.style.transform = "scale(1)"}>
      <IcSave size={15} color="white" /> {label}
    </button>
  );
}

// ─── MODAL OVERLAY ───────────────────────────────────────────────────
function Modal({ open, onClose, title, desc, width = 560, children }) {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: T.font }}>
      <BackClose onClose={onClose}/>{/* browser Back = band (form bhara ho to poochhe) */}
      {/* backdrop — click-to-close removed so a stray outside click can't wipe a half-filled form; use the × / Cancel button */}
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }} />
      {/* panel */}
      <div style={{ position: "relative", width, maxWidth: "92vw", maxHeight: "88vh", background: T.card, borderRadius: 14, boxShadow: T.shadowLg, display: "flex", flexDirection: "column", overflow: "hidden" }}
        onClick={e => e.stopPropagation()}>
        {/* header */}
        <div style={{ padding: "20px 24px", borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.text }}>{title}</div>
            {desc && <div style={{ fontSize: 12, color: T.textLight, marginTop: 2 }}>{desc}</div>}
          </div>
          <button onClick={onClose} style={{ background: T.borderLight, border: "none", cursor: "pointer", padding: 6, borderRadius: 8, display: "flex" }}>
            <IcX size={18} color={T.textMid} />
          </button>
        </div>
        {/* body */}
        <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// COMPANY SETTINGS (unchanged from before)
// ═══════════════════════════════════════════════════════════════════════
// ─── OFFICE & WAREHOUSE LOCATIONS (company-level geofences) ──────────
// Each row is a company geofence (project_id NULL) with kind office/warehouse.
// Mobile punch-in geofence check honors these alongside project sites.
// ── Store ↔ Site (24 Oct 2026, Prafull: "store wahi feasible hai jo site ke paas ho") ──
// Har store kin site ko maal deta hai. MR me "Kahan se aaye → Store" par sirf
// isi site se jude store dikhte hain (utils/mrDest.js). PUT /warehouse/warehouses/:id/projects.
function StoreSitesLine({ wh, projects, linked, onSaved }) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const names = (linked || []).map(id => (projects.find(p => String(p.id) === String(id)) || {}).name).filter(Boolean);
  const start = () => { setSel((linked || []).map(String)); setQ(""); setErr(""); setOpen(true); };
  const ql = q.trim().toLowerCase();
  const list = projects.filter(p => !ql || String(p.name || "").toLowerCase().includes(ql));
  const save = async () => {
    setBusy(true); setErr("");
    const r = await api.put("/warehouse/warehouses/" + wh.id + "/projects", { project_ids: sel.map(Number) }).catch(() => ({ success: false }));
    setBusy(false);
    if (!r || r.success === false) { setErr((r && r.message) || t("settings.wh_sites_fail")); return; }
    setOpen(false); onSaved && onSaved();
  };
  return (
    <div style={{ marginTop: 3 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11.5, color: names.length ? T.textMid : T.textLight }}>
        <span>{names.length ? t("settings.wh_sites_list", { list: names.join(", ") }) : t("settings.wh_sites_none")}</span>
        {!open && (
          <button type="button" onClick={start}
            style={{ padding: "2px 9px", borderRadius: 6, background: "white", color: T.blue, border: `1px solid ${T.blue}55`, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
            {t("settings.wh_sites_edit")}
          </button>
        )}
      </div>
      {open && (
        <div style={{ marginTop: 6, padding: "10px 12px", border: `1px solid ${T.border}`, borderRadius: 8, background: T.bg }}>
          <div style={{ fontSize: 11.5, color: T.textMid, marginBottom: 6, lineHeight: 1.45 }}>{t("settings.wh_sites_help")}</div>
          {projects.length > 8 && (
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={t("settings.wh_sites_search")} aria-label={t("settings.wh_sites_search")}
              style={{ width: "100%", padding: "7px 10px", borderRadius: 7, border: `1.5px solid ${T.border}`, fontSize: 12.5, marginBottom: 6, boxSizing: "border-box", fontFamily: "inherit" }}/>
          )}
          <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
            {list.map(p => {
              const on = sel.includes(String(p.id));
              return (
                <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 4px", fontSize: 12.5, color: T.text, cursor: "pointer" }}>
                  <input type="checkbox" checked={on} onChange={() => setSel(x => on ? x.filter(i => i !== String(p.id)) : [...x, String(p.id)])} style={{ accentColor: T.blue }}/>
                  {p.name}
                </label>
              );
            })}
            {list.length === 0 && <div style={{ fontSize: 12, color: T.textLight, padding: 6 }}>{t("settings.wh_sites_no_project")}</div>}
          </div>
          {err && <div style={{ fontSize: 11.5, color: T.red, marginTop: 6 }}>{err}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button type="button" onClick={save} disabled={busy}
              style={{ padding: "6px 14px", borderRadius: 7, background: T.blue, color: "white", border: "none", fontSize: 12, fontWeight: 700, cursor: busy ? "wait" : "pointer", fontFamily: "inherit" }}>
              {busy ? t("common.saving") : t("settings.wh_sites_save", { n: sel.length })}
            </button>
            <button type="button" onClick={() => setOpen(false)}
              style={{ padding: "6px 12px", borderRadius: 7, background: "white", color: T.textMid, border: `1px solid ${T.border}`, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LocationsSettings() {
  const KINDS = [
    { v: "office",    label: "🏢 Office",    c: T.blue },
    { v: "warehouse", label: "📦 Store", c: T.amber },
  ];
  // whId = wo stock-side godown jise jagah di ja rahi hai (uska geofence
  // abhi nahi hai). Isse save naya godown nahi banata, purane ko jodta hai.
  const blank = { id: null, whId: null, kind: "office", label: "", address: "", lat: "", lng: "", radius: 100, incharges: [], city: "" };
  const [rows, setRows] = useState([]);
  // City Library — office / store kis city ka (company kharche ki city isi se, 21 Oct 2026)
  const [cities, setCities] = useState([]);
  // Location list sach me aayi ya nahi — na aayi ho to har store "bina
  // location" na dikhe (neeche orphanWhs).
  const [geoLoaded, setGeoLoaded] = useState(false);
  // Store ↔ Site (24 Oct 2026) — { warehouse_id: [project_id] } + projects ki list.
  const [siteLinks, setSiteLinks] = useState({});
  const [projList, setProjList] = useState([]);
  // Warehouse ka stock-side jodidar (wh_warehouses) — yahin se uska
  // incharge tay hota hai. Geofence attendance ke liye hai, incharge
  // stock ke liye; add dono ka ek hi jagah se hota hai.
  const [whs, setWhs] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showMap, setShowMap] = useState(false);

  const load = () => {
    setLoading(true);
    api.get("/geofences?include_inactive=1").then(r => {
      // Company-level locations only (no project) — offices + warehouses
      const list = (r.success ? r.data : []).filter(g => !g.project_id && (g.kind === "office" || g.kind === "warehouse"));
      setRows(list);
      setGeoLoaded(!!r.success);
    }).catch(()=>{}).finally(()=>setLoading(false));
    // scope=all: ye company ki config hai — saare store (Roles & Access wala niyam yahan nahi).
    api.get("/warehouse/warehouses?scope=all").then(r => { if (r.success) setWhs(r.data || []); }).catch(()=>{});
    api.get("/projects/team-members").then(r => { if (r.success) setStaff(r.data || []); }).catch(()=>{});
    api.get("/library/cities").then(r => { if (r && r.success) setCities((r.data || []).filter(c => Number(c.is_active) !== 0)); }).catch(()=>{});
    api.get("/warehouse/store-projects").then(r => { if (r && r.success) setSiteLinks(r.data || {}); }).catch(()=>{});
    api.get("/projects").then(r => { if (r && r.success) setProjList((r.data || []).map(p => ({ id: p.id, name: p.name }))); }).catch(()=>{});
  };
  const reloadLinks = () => api.get("/warehouse/store-projects").then(r => { if (r && r.success) setSiteLinks(r.data || {}); }).catch(()=>{});
  useEffect(load, []);

  // Geofence row ka warehouse jodidar (backend boot par khud jod deta hai).
  // Chalu store pehle — ek hi location se pehle koi band store bhi juda ho sakta hai.
  const whFor = (g) => whs.find(w => String(w.geofence_id) === String(g.id) && Number(w.is_active) !== 0)
    || whs.find(w => String(w.geofence_id) === String(g.id)) || null;

  // Jo godown Settings me kabhi nahi dikhte the: multi-warehouse ke backfill
  // ne purane `location` naamon se ye bana diye the, inka koi geofence nahi
  // hai — aur aksar company ka DEFAULT yahi hota hai, yaani asli stock isi me
  // pada rehta hai. Inhe chhupa dena hi wo dikkat thi jise ye list theek karti
  // hai: aadmi Settings dekh kar samajhta tha sab theek hai.
  //
  // 3 Oct 2026: wo store bhi jinki location thi par HAT gayi (ya band hai, ya
  // is list me hai hi nahi) — geofence_id bhara hai par aisi koi chalu location
  // yahan nahi. Location hatane par pehle store chalu reh jaata tha, aksar
  // default bankar; RATNA ka "orrange office" yahi tha — har form use pehle se
  // chun leta tha aur Settings me wo kahin nahi dikhta tha.
  const liveGeo = new Set(rows.filter(g => Number(g.active) !== 0).map(g => String(g.id)));
  const orphanWhs = (whs || []).filter(w => Number(w.is_active) !== 0
    && (!w.geofence_id || (geoLoaded && !liveGeo.has(String(w.geofence_id)))));
  const rowsFor = (w) => (Number(w.stock_items) || 0) + (Number(w.grn_count) || 0)
    + (Number(w.issue_count) || 0) + (Number(w.mr_count) || 0);
  // Store ko ABHI kya pakde hue hai — server ginta hai (hold_*: stock wali
  // material line, asset, pending entry). Purani history (kabhi GRN bani thi)
  // store ko band hone se nahi rokti. Purana backend ye nahi bhejta — tab
  // pehle wali history ginti hi rok hai.
  const holdsKnown = (w) => w.holds_anything !== undefined;
  const blocked = (w) => (holdsKnown(w) ? !!w.holds_anything : rowsFor(w) > 0);
  const holdsText = (w) => [
    Number(w.hold_stock_lines) > 0 ? t("settings.wh_hold_stock_lines", { n: Number(w.hold_stock_lines) }) : "",
    Number(w.hold_asset_qty) > 0 ? t("settings.wh_hold_asset_qty", { n: Number(w.hold_asset_qty) }) : "",
    Number(w.hold_wh_docs) > 0 ? t("settings.wh_hold_wh_docs", { n: Number(w.hold_wh_docs) }) : "",
    Number(w.hold_asset_docs) > 0 ? t("settings.wh_hold_asset_docs", { n: Number(w.hold_asset_docs) }) : "",
  ].filter(Boolean).join(", ");

  const useCurrentLoc = () => {
    if (!navigator.geolocation) { setMsg("GPS not available"); return; }
    setMsg("📍 Getting location…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setForm(f => ({ ...f, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) })); setMsg("✓ Location captured"); },
      () => setMsg("GPS denied — enter manually"),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const save = async () => {
    if (!form.label.trim()) { setMsg("Name required"); return; }
    const lat = parseFloat(form.lat), lng = parseFloat(form.lng);
    if (isNaN(lat) || isNaN(lng)) { setMsg("Valid lat/lng required (or use current location)"); return; }
    setBusy(true); setMsg("");
    try {
      const body = { project_id: null, kind: form.kind, label: form.label.trim(),
                     address: form.address || null, center_lat: lat, center_lng: lng, radius_m: Number(form.radius) || 100,
                     city_id: form.city ? Number(form.city) : null };
      const r = form.id ? await api.put("/geofences/" + form.id, body) : await api.post("/geofences", body);
      // Purana godown ko jagah mili — naya godown mat banao, usi ko jod do,
      // warna wahi stock do godown me bat jaata.
      if (r.success && form.whId) {
        await api.patch("/warehouse/warehouses/" + form.whId, {
          geofence_id: r.data?.id || form.id || null,
          name: form.label.trim(), address: form.address || null,
          incharge_user_ids: form.incharges.map(Number),
          // Purana server sirf ek incharge_user_id samajhta hai — naya list ko hi maanta hai.
          incharge_user_id: form.incharges.length ? Number(form.incharges[0]) : null,
        }).catch(()=>{});
      }
      // Warehouse hai to uska incharge bhi save karo. Naya warehouse abhi
      // bana ho to backend ne wh_warehouses row abhi tak nahi jodi —
      // isliye pehle naam se bana/dhoondh kar incharge lagate hain.
      if (r.success && form.kind === "warehouse" && !form.whId) {
        const existing = form.id ? whFor({ id: form.id }) : null;
        const inch = form.incharges.map(Number);
        if (existing) {
          await api.patch("/warehouse/warehouses/" + existing.id,
            { name: form.label.trim(), address: form.address || null, incharge_user_ids: inch, incharge_user_id: inch[0] || null }).catch(()=>{});
        } else {
          await api.post("/warehouse/warehouses", {
            name: form.label.trim(), address: form.address || null,
            geofence_id: r.data?.id || form.id || null, incharge_user_ids: inch, incharge_user_id: inch[0] || null,
          }).catch(()=>{});
        }
      }
      if (r.success) { setMsg("✓ Saved"); setForm(blank); load(); setTimeout(()=>setMsg(""), 2500); }
      else setMsg(r.message || "Save failed");
    } catch (e) { setMsg(e.message || "Network error"); }
    setBusy(false);
  };

  // Store ke saare incharge — purana server array nahi bhejta to akela
  // incharge_user_id hi uski list hai.
  const inchargeIds = (w) => (Array.isArray(w?.incharge_user_ids) ? w.incharge_user_ids : (w?.incharge_user_id ? [w.incharge_user_id] : [])).map(String);
  // Chip ka naam — staff list me na mile (jaise hataya hua user) to store ki
  // apni incharges list se.
  const inchargeName = (id) => staff.find(u => String(u.id) === String(id))?.name
    || whs.flatMap(w => w.incharges || []).find(i => String(i.user_id) === String(id))?.name || "#" + id;
  const edit = (g) => setForm({ id: g.id, kind: g.kind || "office", label: g.label || "", address: g.address || "",
                                lat: String(g.center_lat), lng: String(g.center_lng), radius: g.radius_m || 100,
                                incharges: inchargeIds(whFor(g)), city: g.city_id ? String(g.city_id) : "" });
  // Stock-side godown ko jagah dena — naam/incharge wahi rehta hai.
  const editWh = (w) => setForm({ id: null, whId: w.id, kind: "warehouse", label: w.name || "",
                                  address: w.address || "", lat: "", lng: "", radius: 100,
                                  incharges: inchargeIds(w), city: "" });

  // Hataana nahi, band karna — jisme stock ka kaam pada ho use haath nahi lagate.
  // Server bhi yahi rokta hai (409, saath me kya pada hai).
  const closeWh = async (w) => {
    if (blocked(w)) { setMsg(t("settings.wh_cant_close")); return; }
    if (!await window.confirmAsync(t("settings.wh_close_confirm", { name: w.name }))) return;
    const r = await api.patch("/warehouse/warehouses/" + w.id, { is_active: 0 }).catch(()=>({success:false}));
    if (r.success) load(); else setMsg(r.message || t("settings.wh_close_failed"));
  };

  // Location hatane par uska store bhi band hota hai (server, ek saath). Store me
  // abhi stock / asset / pending entry ho to server mana karta hai — wahi
  // message dikhao; pehle ye chup-chaap kuch nahi karta tha.
  const del = async (g) => {
    const wf = whFor(g);
    const ask = wf && Number(wf.is_active) !== 0
      ? t("settings.loc_delete_confirm_store", { name: g.label, store: wf.name })
      : t("settings.loc_delete_confirm", { name: g.label });
    if (!await window.confirmAsync(ask)) return;
    const r = await api.del("/geofences/" + g.id + "?hard=1").catch(()=>({success:false}));
    if (r.success) load(); else alert(r.message || t("settings.loc_delete_failed"));
  };

  const L = { fontSize:10, fontWeight:700, color:T.textLight, textTransform:"uppercase", letterSpacing:".4px", display:"block", marginBottom:4 };
  const I = { width:"100%", padding:"8px 10px", borderRadius:7, border:`1.5px solid ${T.border}`, fontSize:12.5, color:T.text, background:"white", outline:"none", boxSizing:"border-box", fontFamily:"inherit" };

  return (
    <SectionCard title="Office & Store Locations" desc="Add company offices and stores with geo-location. Mobile punch-in is geofenced to these sites (alongside project locations).">
      {/* Existing list */}
      {loading ? <div style={{ padding:"14px 0", color:T.textLight, fontSize:12.5 }}>Loading…</div> :
        rows.length === 0 && orphanWhs.length === 0 ? <div style={{ padding:"18px", textAlign:"center", color:T.textLight, fontSize:12.5, background:T.bg, borderRadius:9, marginBottom:16 }}>Koi office/store location nahi — niche se add karo.</div> :
        <div style={{ marginBottom:18 }}>
          {orphanWhs.length > 0 && (
            <div style={{ fontSize:11.5, color:T.amber, fontWeight:600, background:T.amber+"12", border:`1px solid ${T.amber}33`, borderRadius:8, padding:"9px 12px", marginBottom:8 }}>
              {t("settings.wh_stock_only_note")}
            </div>
          )}
          {orphanWhs.map(w => (
            <div key={"wh" + w.id} style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 13px", border:`1px solid ${T.amber}55`, borderRadius:9, marginBottom:8, background:"white" }}>
              <span style={{ fontSize:11, fontWeight:700, color:T.amber, background:T.amber+"15", padding:"3px 9px", borderRadius:12, whiteSpace:"nowrap" }}>📦 Store</span>
              <div style={{ flex:1, minWidth:0 }}>
                {/* "Default" ka nishaan ab nahi dikhate (3 Oct 2026, Prafull): koi
                    form ya dashboard store pehle se nahi chunta, to user ke liye
                    iska koi matlab nahi bacha. is_default backend ka andar ka
                    fallback hai (utils/warehouseMaster.js). */}
                <div style={{ fontSize:13, fontWeight:700, color:T.text }}>{w.name}</div>
                <div style={{ fontSize:11, color:T.textMid, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{w.address || "—"}</div>
                <div style={{ fontSize:10.5, color:T.amber, fontWeight:600, marginTop:1 }}>⚠ {t("settings.wh_no_location")}</div>
                <div style={{ fontSize:10.5, color:T.textLight, marginTop:1 }}>
                  {holdsKnown(w)
                    ? (w.holds_anything ? t("settings.wh_holds_now", { what: holdsText(w) }) : t("settings.wh_empty"))
                    : (rowsFor(w) > 0 ? t("settings.wh_has_work", { n: rowsFor(w) }) : t("settings.wh_empty"))}
                  {w.incharge_name ? " · 👤 " + w.incharge_name : ""}
                </div>
                <StoreSitesLine wh={w} projects={projList} linked={siteLinks[w.id] || []} onSaved={reloadLinks}/>
              </div>
              <button onClick={()=>editWh(w)} style={{ padding:"5px 11px", borderRadius:6, background:T.blueSoft, color:T.blue, border:`1px solid ${T.blue}33`, fontSize:11, fontWeight:700, cursor:"pointer" }}>{t("settings.wh_add_location")}</button>
              <button onClick={()=>closeWh(w)} title={t("settings.wh_close")} style={{ padding:"5px 9px", borderRadius:6, background:T.redSoft, color:T.red, border:`1px solid ${T.red}33`, fontSize:11, fontWeight:700, cursor:"pointer" }}>✕</button>
            </div>
          ))}
          {rows.map(g => {
            const k = KINDS.find(x => x.v === g.kind) || KINDS[0];
            return (
              <div key={g.id} style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 13px", border:`1px solid ${T.border}`, borderRadius:9, marginBottom:8, background:"white" }}>
                <span style={{ fontSize:11, fontWeight:700, color:k.c, background:k.c+"15", padding:"3px 9px", borderRadius:12, whiteSpace:"nowrap" }}>{k.label}</span>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:13, fontWeight:700, color:T.text }}>{g.label}{g.city_name ? <span style={{ fontSize:11, fontWeight:600, color:T.textMid }}> · {g.city_name}</span> : null}</div>
                  <div style={{ fontSize:11, color:T.textMid, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{g.address || "—"}</div>
                  <div style={{ fontSize:10.5, color:T.textLight, marginTop:1 }}>📍 {Number(g.center_lat).toFixed(5)}, {Number(g.center_lng).toFixed(5)} · {g.radius_m}m</div>
                  {g.kind === "warehouse" && (
                    <div style={{ fontSize:10.5, marginTop:2, color: whFor(g)?.incharge_name ? T.textMid : T.amber, fontWeight:600 }}>
                      👤 {whFor(g)?.incharge_name || "Incharge nahi laga — Edit karke lagao"}
                    </div>
                  )}
                  {g.kind === "warehouse" && whFor(g) && Number(whFor(g).is_active) !== 0 && (
                    <StoreSitesLine wh={whFor(g)} projects={projList} linked={siteLinks[whFor(g).id] || []} onSaved={reloadLinks}/>
                  )}
                </div>
                <button onClick={()=>edit(g)} style={{ padding:"5px 11px", borderRadius:6, background:T.blueSoft, color:T.blue, border:`1px solid ${T.blue}33`, fontSize:11, fontWeight:700, cursor:"pointer" }}>Edit</button>
                <button onClick={()=>del(g)} style={{ padding:"5px 9px", borderRadius:6, background:T.redSoft, color:T.red, border:`1px solid ${T.red}33`, fontSize:11, fontWeight:700, cursor:"pointer" }}>✕</button>
              </div>
            );
          })}
        </div>
      }

      {/* Add / edit form */}
      <div style={{ background:T.bg, border:`1px solid ${T.border}`, borderRadius:10, padding:"14px 16px" }}>
        <div style={{ fontSize:12.5, fontWeight:800, color:T.text, marginBottom:12 }}>{form.id ? "✏️ Edit Location" : "➕ Add Office / Store"}</div>
        <div style={{ display:"flex", gap:8, marginBottom:12 }}>
          {KINDS.map(k => (
            <button key={k.v} onClick={()=>setForm(f=>({...f,kind:k.v}))}
              style={{ flex:1, padding:"9px", borderRadius:8, border:`1.5px solid ${form.kind===k.v?k.c:T.border}`, background:form.kind===k.v?k.c+"12":"white", color:form.kind===k.v?k.c:T.textMid, fontSize:12.5, fontWeight:700, cursor:"pointer" }}>
              {k.label}
            </button>
          ))}
        </div>
        <div style={{ marginBottom:10 }}><label style={L}>Name *</label><input value={form.label} onChange={e=>setForm(f=>({...f,label:e.target.value}))} placeholder={form.kind==="office"?"e.g. Head Office":"e.g. Main Store"} style={I}/></div>
        <div style={{ marginBottom:10 }}><label style={L}>Address</label><input value={form.address} onChange={e=>setForm(f=>({...f,address:e.target.value}))} placeholder="Full address" style={I}/></div>
        <div style={{ marginBottom:10 }}>
          <label style={L}>{t("settings.loc_city")}</label>
          <PickSelect value={form.city} onChange={e=>setForm(f=>({...f,city:String(e.target.value||"")}))} style={{...I, cursor:"pointer"}}>
            <option value="">{t("settings.loc_city_none")}</option>
            {cities.map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? ` · ${c.state}` : ""}</option>)}
          </PickSelect>
          <div style={{ fontSize:10.5, color:T.textLight, marginTop:4 }}>{t("settings.loc_city_help")}</div>
        </div>
        {form.kind === "warehouse" && (
          <div style={{ marginBottom:10 }}>
            <label style={L}>{t("settings.wh_incharges_label")}</label>
            {/* Ek store ke kai incharge — chune hue chips me, naya jodne ko niche picker. */}
            <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:6 }}>
              {form.incharges.length === 0 && <span style={{ fontSize:11.5, color:T.textLight }}>{t("settings.wh_incharge_none")}</span>}
              {form.incharges.map(id => (
                <span key={id} style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:12, fontWeight:600, color:T.text, background:"white", border:`1px solid ${T.border}`, borderRadius:12, padding:"3px 4px 3px 10px" }}>
                  {inchargeName(id)}
                  <button type="button" onClick={()=>setForm(f=>({...f,incharges:f.incharges.filter(x=>x!==id)}))} title={t("common.hatao")}
                    style={{ border:"none", background:"transparent", color:T.textMid, fontSize:14, lineHeight:1, cursor:"pointer", padding:"0 5px" }}>×</button>
                </span>
              ))}
            </div>
            <PickSelect value="" onChange={e=>{ const v = String(e.target.value); if (v) setForm(f=>({...f,incharges:f.incharges.includes(v)?f.incharges:[...f.incharges,v]})); }} style={{...I, cursor:"pointer"}}>
              <option value="">{t("settings.wh_incharge_add")}</option>
              {staff.filter(u => !form.incharges.includes(String(u.id))).map(u => <option key={u.id} value={u.id}>{u.name}{u.role ? ` · ${u.role}` : ""}</option>)}
            </PickSelect>
            <div style={{ fontSize:10.5, color:T.textLight, marginTop:4 }}>
              {t("settings.wh_incharge_help")}
            </div>
          </div>
        )}
        <div style={{ display:"flex", gap:8, marginBottom:10 }}>
          <button onClick={useCurrentLoc} style={{ flex:1, padding:"9px", borderRadius:7, background:"white", border:`1.5px solid ${T.blue}`, color:T.blue, fontSize:12.5, fontWeight:700, cursor:"pointer" }}>📍 Current Location</button>
          <button onClick={()=>setShowMap(true)} style={{ flex:1, padding:"9px", borderRadius:7, background:"white", border:`1.5px solid ${T.green}`, color:T.green, fontSize:12.5, fontWeight:700, cursor:"pointer" }}>🗺️ Pick from Map</button>
        </div>
        {showMap && <MapPicker initial={{lat:form.lat, lng:form.lng}} onClose={()=>setShowMap(false)}
          onPick={({lat,lng})=>{ setForm(f=>({...f,lat:String(lat),lng:String(lng)})); setMsg("✓ Location captured from map"); }}/>}
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10, marginBottom:12 }}>
          <div><label style={L}>Latitude</label><input value={form.lat} onChange={e=>setForm(f=>({...f,lat:e.target.value}))} placeholder="21.25" style={I}/></div>
          <div><label style={L}>Longitude</label><input value={form.lng} onChange={e=>setForm(f=>({...f,lng:e.target.value}))} placeholder="81.63" style={I}/></div>
          <div><label style={L}>Radius (m)</label><input type="number" value={form.radius} onChange={e=>setForm(f=>({...f,radius:e.target.value}))} placeholder="100" style={I}/></div>
        </div>
        {msg && <div style={{ fontSize:12, fontWeight:600, color:msg.startsWith("✓")?T.green:msg.startsWith("📍")?T.blue:T.amber, marginBottom:10 }}>{msg}</div>}
        <div style={{ display:"flex", gap:8 }}>
          {form.id && <button onClick={()=>{setForm(blank);setMsg("");}} style={{ flex:1, padding:"10px", borderRadius:8, background:"white", border:`1px solid ${T.border}`, color:T.textMid, fontSize:12.5, fontWeight:700, cursor:"pointer" }}>Cancel</button>}
          <button onClick={save} disabled={busy} style={{ flex:2, padding:"10px", borderRadius:8, background:busy?T.textLight:T.blue, color:"white", border:"none", fontSize:12.5, fontWeight:700, cursor:busy?"not-allowed":"pointer" }}>{busy?"Saving…":(form.id?"💾 Update Location":"💾 Add Location")}</button>
        </div>
      </div>
    </SectionCard>
  );
}

function CompanySettings() {
  const [company, setCompany] = useState({
    name: "", legalName: "", gstin: "", pan: "",
    address: "", city: "", state: "", pincode: "",
    phone: "", email: "", website: "",
  });
  const [loading, setLoading] = useState(true);
  const upd = (k, v) => setCompany(p => ({ ...p, [k]: v }));
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  // This form had NO save handler at all — <SaveBtn /> was rendered without
  // an onClick, so every edit here was silently discarded. PUT /settings/company
  // already accepted these fields; only the call was missing.
  const saveCompany = async () => {
    if (!company.name.trim()) { setSaveMsg("Company name required"); return; }
    setSaving(true); setSaveMsg("");
    try {
      const r = await api.put("/settings/company", {
        name: company.name.trim(), legal_name: company.legalName, gstin: company.gstin,
        pan: company.pan, address: company.address, city: company.city,
        state: company.state, pincode: company.pincode, phone: company.phone,
        email: company.email, website: company.website,
      });
      if (r && r.success) {
        setSaveMsg("✓ Saved");
        // Sidebar + company switcher cache the name from login; tell App so the
        // rename shows immediately instead of after the next permissions poll.
        try {
          const u = JSON.parse(localStorage.getItem("gb_user") || "{}");
          u.company_name = company.name.trim();
          localStorage.setItem("gb_user", JSON.stringify(u));
          window.dispatchEvent(new CustomEvent("sanchalan:profile-updated", {
            detail: { company_name: company.name.trim(), company_id: u.company_id },
          }));
        } catch (e) { /* */ }
        setTimeout(() => setSaveMsg(""), 2500);
      } else setSaveMsg((r && r.message) || "Save failed");
    } catch (e) { setSaveMsg("Network error"); }
    setSaving(false);
  };

  useEffect(() => {
    api.get("/settings/company").then(res => {
      if (res.success && res.data) {
        const d = res.data;
        setCompany({
          name: d.name || "", legalName: d.legal_name || "", gstin: d.gstin || "", pan: d.pan || "",
          address: d.address || "", city: d.city || "", state: d.state || "", pincode: d.pincode || "",
          phone: d.phone || "", email: d.email || "", website: d.website || "", logo_url: d.logo_url || "",
        });
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  return (
    <div>
      <SectionCard title="Company Profile" desc="Basic company information visible on invoices and reports" action={<>{saveMsg && <span style={{ fontSize: 12, color: saveMsg.startsWith("✓") ? T.green : T.red, marginRight: 8 }}>{saveMsg}</span>}<SaveBtn onClick={saveCompany} label={saving ? "Saving…" : "Save Changes"} /></>}>
        <div style={{ display: "flex", gap: 20, alignItems: "center", padding: "14px 0 20px", borderBottom: `1px solid ${T.borderLight}`, marginBottom: 16 }}>
          <div style={{ width: 80, height: 80, borderRadius: 14, background: "linear-gradient(135deg, #1565C0, #FF6F00)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 14px rgba(21,101,192,0.3)" }}>
            <span style={{ color: "white", fontSize: 28, fontWeight: 800 }}>{(company.name || "CO").split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase()}</span>
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>Company Logo</div>
            <div style={{ fontSize: 12, color: T.textLight, marginTop: 2, marginBottom: 10 }}>PNG, JPG up to 2MB. Recommended 200x200px.</div>
            <button style={{ padding: "6px 16px", borderRadius: 6, border: `1.5px solid ${T.border}`, background: "white", fontSize: 12, fontWeight: 600, color: T.textMid, cursor: "pointer" }}>Upload New Logo</button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <FormField label="Company Name (Display)" value={company.name} onChange={v => upd("name", v)} half />
          <FormField label="Legal Name" value={company.legalName} onChange={v => upd("legalName", v)} half />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <FormField label="GSTIN" value={company.gstin} onChange={v => upd("gstin", v)} half />
          <FormField label="PAN" value={company.pan} onChange={v => upd("pan", v)} half />
        </div>
        <FormField label="Address" value={company.address} onChange={v => upd("address", v)} />
        <div style={{ height: 14 }} />
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <FormField label="City" value={company.city} onChange={v => upd("city", v)} half />
          <FormField label="State" value={company.state} onChange={v => upd("state", v)} half />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <FormField label="Pincode" value={company.pincode} onChange={v => upd("pincode", v)} half />
          <FormField label="Phone" value={company.phone} onChange={v => upd("phone", v)} half />
        </div>
        <div style={{ height: 14 }} />
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <FormField label="Email" value={company.email} onChange={v => upd("email", v)} half />
          <FormField label="Website" value={company.website} onChange={v => upd("website", v)} half />
        </div>
      </SectionCard>
      <SectionCard title="Regional Settings" desc="Currency, date format, and locale preferences">
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", paddingTop: 8 }}>
          <FormSelect label="Currency" value="INR" onChange={() => {}} options={[{ value: "INR", label: "INR (Rs.)" }, { value: "USD", label: "USD ($)" }]} half />
          <FormSelect label="Date Format" value="DD/MM/YYYY" onChange={() => {}} options={["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"]} half />
        </div>
        <div style={{ height: 14 }} />
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <FormSelect label="Financial Year Start" value="April" onChange={() => {}} options={["January", "April"]} half />
          <FormSelect label="Timezone" value="IST" onChange={() => {}} options={[{ value: "IST", label: "IST (UTC+5:30)" }, { value: "UTC", label: "UTC" }]} half />
        </div>
      </SectionCard>

    </div>
  );
}

// ── Module Type Card — standalone so it has its own state + API ───


// ═══════════════════════════════════════════════════════════════════════
// ROLES & ACCESS — Full rewrite with modals, custom roles, project access
// ═══════════════════════════════════════════════════════════════════════
// ── Roles & Access → Mobile: phone par kis role ko kya dikhe ─────────────
// Patti ke 3 button (app aur project), aur Hub/More ke kaunse tile chhupane
// hain. Item ki list server se aati hai (utils/mobileLayout.js) — yahan
// hardcode nahi, warna phone, server aur web teeno ki list alag ho jaati.
//
// Permission sabse upar: jiska View band hai wo yahan chuna hi nahi ja
// sakta, aur phone par bhi nahi dikhta. Ye screen sirf sajati hai.
// Jo cheez patti me nahi aati uska tile More/Hub me apne aap banta hai.
//
// 9 Oct 2026 (AE — Prafull): ADMIN KA CHHUPAYA AAKHRI. More ka jo tile is role
// ke liye chhupaya, wo cheez is role ke log phone par KAHIN nahi dekhte — na
// More, na Home ke dabbe / Quick Actions, na patti ("apne aap" wali bharai se
// bhi bahar), na unke "Mera Home sajao" me. Hub ka chhupaya project ki patti par
// bhi. Bas admin ne khud yahin us role ki patti / Home me rakha ho to wahan
// dikhta hai. Neeche ki peeli patti ab chetavni nahi, sirf yaad dilati hai ki
// kaun si cheez is role ko kahin nahi dikhegi. Server: utils/mobileLayout.js
// adminHidden; phone: utils/navLayout.js adminHidden.
// Kaanta (weigh) ab patti (sirf chunne par) aur Hub me bhi; uska More tile Home
// YA patti — dono me se kahin ho to nahi (overflow ab list bhi ho sakta hai).
//
// 9 Oct 2026 (fix — Prafull): ye "kahin nahi" wala niyam sirf naye layout par.
// Server har save par layout me `v: 2` lagata hai. Purana layout (bina v, AE se
// pehle save hua) — chhupao sirf More / Hub ka TILE hatata hai, patti / Home
// par wo cheez aati rehti hai (admin ne aksar tile isliye chhupaya tha ki cheez
// pehle se patti me thi). Ye screen wahi dikhati hai jo phone par abhi chal
// raha hai; purane layout par upar ek line — save karte hi naya niyam, aur save
// ke baad kya is role ko kahin nahi dikhega.
//
// 9 Oct 2026 (B2): app ke Home ke do hisse bhi yahin — upar ke dabbe (4 tak)
// aur Quick Actions (8 tak). Wahi chunav/kram wala tareeka jo patti ka. Kuch
// set nahi = aaj jaisa Home. Saath me switch: is role ke log app me apna Home
// khud badal sakte hain ya nahi (default haan).
const MLAY_LABEL_KEY = (surface, id) => {
  if (surface === "home_quick") return "settings.mlay_q_" + id;
  if (surface === "home_tiles") return "settings.mlay_t_" + id;
  if (surface === "more" && id === "tasks") return "settings.mlay_i_my_tasks";
  if (surface === "more" && id === "rmc") return "settings.mlay_i_rmc_plant";
  if (surface === "top_tabs" && id === "attendance") return "settings.mlay_i_tab_attendance";
  if (id === "roadLevels") return "settings.mlay_i_road_levels";   // key me bada akshar nahi chalta
  return "settings.mlay_i_" + id;
};
const mlayLabel = (surface, id) => {
  const k = MLAY_LABEL_KEY(surface, id);
  const v = t(k);
  return v === k ? id : v;
};
// Patti ke item ka tile kis list me hai. Home ke hisson ka bhi More me.
const MLAY_TILES_OF = { app_nav: "more", project_nav: "hub", home_quick: "more", home_tiles: "more" };
const MLAY_HIDE_KEY = { more: "hide_more", hub: "hide_hub" };
// overflow ek jagah ya list (server CATALOG).
const mlayOverflow = (item) => [].concat((item && item.overflow) || []);
// Layout ka version — server (utils/mobileLayout.js LAYOUT_V) har save par lagata hai.
const MLAY_V = 2;
// Purana server `slots` na bheje to.
const MLAY_SLOTS_DEFAULT = { home_quick: 8, home_tiles: 4 };

function MobileLayoutTab({ roleName, dbRole, perms, isAdmin, isViewer, coModules }) {
  const [data, setData] = useState(null);      // { catalog, nav_slots, layouts }
  const [loadErr, setLoadErr] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/settings/mobile-layout").then(r => {
      if (r && r.success && r.data && r.data.catalog) setData(r.data);
      else setLoadErr(true);
    }).catch(() => setLoadErr(true));
  }, []);

  const blank = { app_nav: [], project_nav: [], hide_hub: [], hide_more: [], home_quick: [], home_tiles: [] };
  const saved = (data && dbRole && data.layouts && data.layouts[dbRole.id]) || null;
  // Role badla ya data aaya — draft wahi jo server par hai.
  useEffect(() => {
    setDraft({ ...blank, ...(saved || {}) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dbRole && dbRole.id]);

  if (loadErr) return <div style={{ padding: 14, color: T.red, fontSize: 12.5 }}>{t("settings.mlay_load_failed")}</div>;
  if (!data || !draft) return <div style={{ padding: 14, color: T.textLight, fontSize: 12.5 }}>…</div>;

  const cat = data.catalog;
  const SLOTS = Number(data.nav_slots) || 3;
  const slotsOf = (key) => Number(data.slots && data.slots[key]) || MLAY_SLOTS_DEFAULT[key] || SLOTS;

  // Phone ka hi niyam (server utils/mobileLayout.js): admin sab dekhta hai.
  // perm ek module ya list (koi ek chale). act na ho = view: row nahi = khula,
  // row hai to view. act "entry" = Entry ya Create, "create" = Create — jin
  // module ki row hai unme koi ek; ek bhi row nahi to khula (Viewer ko nahi).
  const permOk = (item) => {
    if (isAdmin || !item || !item.perm) return true;
    const mods = Array.isArray(item.perm) ? item.perm : [item.perm];
    const rowOf = (m) => (perms ? perms[m] : undefined);
    const act = item.act || "view";
    if (act === "view") return mods.some(m => { const row = rowOf(m); return row === undefined || row.includes("view"); });
    const rows = mods.map(rowOf).filter(r => r !== undefined);
    if (!rows.length) return !isViewer;
    return rows.some(r => (act === "entry" ? (r.includes("entry") || r.includes("create")) : r.includes(act)));
  };
  // Kyun nahi dikhega — null = dikhega.
  const blockReason = (item) => {
    if (item.company_module && !(coModules && coModules[item.company_module] === true)) return t("settings.mlay_company_off");
    if (item.admin_only && !isAdmin) return t("settings.mlay_admin_only");
    if (!permOk(item)) return t("settings.mlay_perm_off");
    return null;
  };
  const allowed = (item) => !blockReason(item);
  // Phone par abhi kaunsa matlab chal raha hai: naya (v: 2, ya layout hi nahi —
  // save hote hi v: 2) ya purana (sirf tile). Neeche har hisaab `rule2` leta hai;
  // na diya to yahi (9 Oct 2026, fix).
  const newRule = !saved || Number(saved.v) >= MLAY_V;
  // Sanchalan Sahayak (25 Oct 2026): role ke liye band? Admin ke liye kabhi
  // nahi — server bhi Admin role par `sahayak: false` gira deta hai.
  const sahayakOff = !isAdmin && draft.sahayak === false;
  // Admin ne chhupaya (AE): patti / Home ke hisse More ke chhupaye se, project
  // ki patti Hub ke chhupaye se. hide_as = More ka id jab Home ka alag ho.
  // Purane matlab me patti / Home par kuch nahi chhupta.
  const hiddenIn = (key, item, rule2) => {
    if (!rule2) return false;
    const list = draft[key === "project_nav" ? "hide_hub" : "hide_more"] || [];
    return list.includes((item && item.hide_as) || (item && item.id));
  };

  // Patti: chuna hua (band wale chhod kar), kuchh na bache to apne aap.
  // Apne aap me `extra` item nahi aate (Home ke naye Quick Actions, patti ka
  // Kaanta) — taaki bina set kiye Home aaj jaisa hi rahe — aur admin ka
  // chhupaya bhi nahi. Admin ne khud chuna ho to chhupa hone par bhi chalta hai.
  const navOf = (key, rule2 = newRule) => {
    const n = slotsOf(key);
    const ok = (cat[key] || []).filter(allowed);
    const pick = draft[key] || [];
    if (pick.length) {
      const out = pick.map(id => ok.find(x => x.id === id)).filter(Boolean).slice(0, n);
      if (out.length) return { items: out, auto: false };
    }
    return { items: ok.filter(x => !x.extra && !hiddenIn(key, x, rule2)).slice(0, n), auto: true };
  };
  const navIds = (key, rule2 = newRule) => new Set(navOf(key, rule2).items.map(x => x.id));

  // Tick = is role ko ye cheez dikhe (admin ne chhupayi nahi). Admin ne khud
  // patti / Home me rakhi ho to tick band (wahan dikh rahi hai). "Apne aap" se
  // patti / Home par ho to tick khula — hatao to wahan se bhi hat'ti hai (AE).
  // Purane matlab me "apne aap" wali bhi band — chhupane se wahan se nahi hat'ti.
  const tileState = (surface, item, rule2 = newRule) => {
    const why = blockReason(item);
    if (why) return { show: false, locked: true, why };
    // Sahayak upar ke box se band ho to tile ka tick bematlab — band hi dikhao.
    if (item.id === "sahayak" && sahayakOff) return { show: false, locked: true, why: t("settings.mlay_sahayak_tile_off") };
    const ov = mlayOverflow(item);
    const placedIn = ov.find(k => (draft[k] || []).includes(item.id) && navIds(k, rule2).has(item.id));
    const autoIn = ov.find(k => navIds(k, rule2).has(item.id));
    const whyOf = (k) => t(k === "home_quick" || k === "home_tiles" ? "settings.mlay_in_home" : "settings.mlay_in_nav");
    if (placedIn || (autoIn && !rule2)) return { show: false, locked: true, why: whyOf(placedIn || autoIn) };
    const hidden = (draft[MLAY_HIDE_KEY[surface]] || []).includes(item.id);
    if (autoIn) return { show: !hidden, locked: false, why: whyOf(autoIn) };
    const onHome = ov.some(k => k === "home_quick" || k === "home_tiles");
    return { show: !hidden, locked: false, why: ov.length ? t(onHome ? "settings.mlay_home_overflow_hint" : "settings.mlay_overflow_hint") : null };
  };

  const setSlot = (key, slot, id) => {
    const n = slotsOf(key);
    const cur = navOf(key).items.map(x => x.id);          // abhi jo dikh raha hai, wahi aadhar
    const next = cur.slice(0, n);
    while (next.length < n) next.push("");
    const dup = next.indexOf(id);
    if (id && dup >= 0 && dup !== slot) next[dup] = next[slot];  // adla-badli
    next[slot] = id;
    setDraft(d => ({ ...d, [key]: next.filter(Boolean) }));
  };
  const toggleTile = (surface, id) => {
    const k = MLAY_HIDE_KEY[surface];
    setDraft(d => {
      const cur = d[k] || [];
      return { ...d, [k]: cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id] };
    });
  };

  // Jo cheez adhikar hote hue bhi na patti/Home me hai na tile me — 9 Oct 2026
  // se ye admin ke chhupane ka asar hai, galti nahi (is role ko kahin nahi
  // dikhegi). Home ke hisson me sirf wo dekhte hain jinka More tile isi hisse
  // ke liye hai (Wallet, ER, Kaanta, Approvals, Issues, My Tasks) — baaki ka
  // darwaza kahin aur hai (MR patti/More me, Fuel ka tile, Issue raise → Issues…).
  const unreachableOf = (rule2) => {
    const out = [];
    for (const key of ["app_nav", "project_nav", "home_quick", "home_tiles"]) {
      if (!cat[key]) continue;
      const inNav = navIds(key, rule2);
      const surface = MLAY_TILES_OF[key];
      for (const item of cat[key].filter(allowed)) {
        if (inNav.has(item.id)) continue;
        const tile = (cat[surface] || []).find(x => x.id === item.id);
        if (key.startsWith("home_") && !(tile && mlayOverflow(tile).includes(key))) continue;
        if (tile && tileState(surface, tile, rule2).show) continue;
        const name = mlayLabel(key, item.id);
        if (!out.includes(name)) out.push(name);
      }
    }
    return out;
  };
  const unreachable = unreachableOf(newRule);
  // Purana layout: save karte hi naya niyam — tab kya NAYA kahin nahi dikhega.
  const lostOnSave = newRule ? [] : unreachableOf(true).filter(n => !unreachable.includes(n));

  const save = async () => {
    if (!dbRole || saving) { if (!dbRole) alert(t("settings.mlay_no_db_role")); return; }
    setSaving(true);
    try {
      const r = await api.put(`/settings/roles/${dbRole.id}/mobile-layout`, { layout: draft });
      if (r && r.success) {
        const lay = r.data ? r.data.layout : null;
        setData(d => {
          const layouts = { ...(d.layouts || {}) };
          if (lay) layouts[dbRole.id] = lay; else delete layouts[dbRole.id];
          return { ...d, layouts };
        });
        alert(t("settings.mlay_saved"));
      } else alert((r && r.message) || t("settings.mlay_save_failed"));
    } catch (e) { alert(t("settings.mlay_save_failed")); }
    setSaving(false);
  };

  const box = { border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px", marginTop: 12 };
  const head = { fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 8 };
  const fixedBtn = { flex: "0 0 auto", padding: "8px 10px", borderRadius: 8, background: T.borderLight, color: T.textMid, fontSize: 12, fontWeight: 600 };

  // Render ke andar component banane par har tap par naya mount hota — isliye saade function.
  // first / last = patti ke pakke button (Home · More); Home ke hisson me nahi.
  const renderNav = (navKey, first, last) => {
    const nav = navOf(navKey);
    const shown = nav.items.map(x => x.id);
    const options = cat[navKey] || [];
    return (
      <div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {first && <span style={fixedBtn}>{first}</span>}
          {Array.from({ length: slotsOf(navKey) }).map((_, i) => (
            <PickSelect key={i} value={shown[i] || ""} onChange={e => setSlot(navKey, i, e.target.value)}
              style={{ flex: "1 1 120px", minWidth: 110, padding: "7px 8px", borderRadius: 8, fontSize: 12.5, fontFamily: "inherit",
                border: `1.5px solid ${nav.auto ? T.border : T.blue}`, color: nav.auto ? T.textMid : T.text, background: T.card }}>
              <option value="">{t("settings.mlay_empty_slot")}</option>
              {options.map(it => {
                const why = blockReason(it);
                return <option key={it.id} value={it.id} disabled={!!why}>{mlayLabel(navKey, it.id)}{why ? ` (${why})` : ""}</option>;
              })}
            </PickSelect>
          ))}
          {last && <span style={fixedBtn}>{last}</span>}
        </div>
        <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 6, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span>{nav.auto ? t("settings.mlay_auto_note") : t("settings.mlay_manual_note")}</span>
          {!nav.auto && (
            <button onClick={() => setDraft(d => ({ ...d, [navKey]: [] }))}
              style={{ border: "none", background: "none", color: T.blue, fontSize: 11.5, fontWeight: 600, cursor: "pointer", padding: 0 }}>
              {t("settings.mlay_auto")}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderTiles = (surface) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 6 }}>
      {(cat[surface] || []).map(item => {
        const st = tileState(surface, item);
        return (
          <label key={item.id} title={st.why || ""}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 9px", borderRadius: 8, fontSize: 12.5,
              border: `1px solid ${T.borderLight}`, cursor: st.locked ? "not-allowed" : "pointer",
              color: st.locked ? T.textLight : T.text, background: st.show ? T.card : T.borderLight }}>
            <input type="checkbox" checked={st.show} disabled={st.locked} onChange={() => toggleTile(surface, item.id)} />
            <span style={{ flex: 1, minWidth: 0 }}>
              {mlayLabel(surface, item.id)}
              {st.why && <span style={{ display: "block", fontSize: 10.5, color: T.textLight }}>{st.why}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );

  return (
    <SectionCard title={t("settings.mlay_title", { name: roleName || "" })} desc={t("settings.mlay_desc")}
      action={<div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button onClick={() => setDraft({ ...blank })}
          style={{ padding: "9px 14px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.card, color: T.textMid, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
          {t("settings.mlay_reset_all")}
        </button>
        <SaveBtn label={saving ? t("settings.mlay_saving") : t("settings.mlay_save")} onClick={save} />
      </div>}>
      {!newRule && (
        <div style={{ ...box, borderColor: T.blue + "55", background: T.blueSoft }}>
          <div style={{ fontSize: 12.5, color: T.blue }}>{t("settings.mlay_old_rule")}</div>
          {lostOnSave.length > 0 && (
            <div style={{ fontSize: 12.5, color: T.amber, fontWeight: 600, marginTop: 4 }}>
              {t("settings.mlay_old_rule_lost", { names: lostOnSave.join(", ") })}
            </div>
          )}
        </div>
      )}
      <div style={box}>
        <div style={head}>{t("settings.mlay_app_nav")}</div>
        {renderNav("app_nav", t("settings.mlay_home"), t("settings.mlay_more"))}
      </div>

      {cat.home_quick && cat.home_tiles && (
        <div style={box}>
          <div style={head}>{t("settings.mlay_home_title")}</div>
          <div style={{ fontSize: 12, color: T.textMid, marginBottom: 6 }}>{t("settings.mlay_home_tiles")}</div>
          {renderNav("home_tiles", null, null)}
          <div style={{ fontSize: 12, color: T.textMid, margin: "14px 0 6px" }}>{t("settings.mlay_home_quick")}</div>
          {renderNav("home_quick", null, null)}
          <label style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 14, fontSize: 12.5, color: T.text, cursor: "pointer" }}>
            <input type="checkbox" checked={draft.user_custom !== false} style={{ marginTop: 2 }}
              onChange={e => setDraft(d => {
                const next = { ...d };
                if (e.target.checked) delete next.user_custom; else next.user_custom = false;
                return next;
              })} />
            <span>
              {t("settings.mlay_user_custom")}
              <span style={{ display: "block", fontSize: 11.5, color: T.textLight, marginTop: 2 }}>{t("settings.mlay_user_custom_hint")}</span>
            </span>
          </label>
        </div>
      )}

      <div style={box}>
        <div style={head}>{t("settings.mlay_project")}</div>
        <div style={{ fontSize: 12, color: T.textMid, marginBottom: 6 }}>{t("settings.mlay_top_tabs")}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
          {(cat.top_tabs || []).map(it => {
            const on = permOk(it);
            return (
              <span key={it.id} style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600,
                background: on ? T.greenSoft : T.borderLight, color: on ? T.green : T.textLight,
                textDecoration: on ? "none" : "line-through" }}>{mlayLabel("top_tabs", it.id)}</span>
            );
          })}
        </div>
        <div style={{ fontSize: 11.5, color: T.textLight, marginBottom: 12 }}>{t("settings.mlay_top_tabs_note")}</div>
        <div style={{ fontSize: 12, color: T.textMid, marginBottom: 6 }}>{t("settings.mlay_project_nav")}</div>
        {renderNav("project_nav", t("settings.mlay_phome"), t("settings.mlay_hub"))}
        <div style={{ fontSize: 12, color: T.textMid, margin: "14px 0 6px" }}>{t("settings.mlay_hub_tiles")}</div>
        {renderTiles("hub")}
      </div>

      <div style={box}>
        <div style={head}>{t("settings.mlay_sahayak_title")}</div>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12.5, color: isAdmin ? T.textLight : T.text, cursor: isAdmin ? "not-allowed" : "pointer" }}>
          <input type="checkbox" checked={!sahayakOff} disabled={isAdmin} style={{ marginTop: 2 }}
            onChange={e => setDraft(d => {
              const next = { ...d };
              if (e.target.checked) delete next.sahayak; else next.sahayak = false;
              return next;
            })} />
          <span>
            {t("settings.mlay_sahayak_on")}
            <span style={{ display: "block", fontSize: 11.5, color: T.textLight, marginTop: 2 }}>
              {isAdmin ? t("settings.mlay_sahayak_admin") : t("settings.mlay_sahayak_hint")}
            </span>
          </span>
        </label>
      </div>

      <div style={box}>
        <div style={head}>{t("settings.mlay_more_tiles")}</div>
        {renderTiles("more")}
      </div>

      {unreachable.length > 0 && (
        <div style={{ ...box, borderColor: T.amber + "55", background: T.amberSoft }}>
          {unreachable.map(name => (
            <div key={name} style={{ fontSize: 12.5, color: T.amber, padding: "2px 0" }}>
              {t(newRule ? "settings.mlay_unreachable" : "settings.mlay_unreachable_old", { name })}
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}

function RolesAccess({ focus } = {}) {
  const [allProjects, setAllProjects] = useState([]);
  useEffect(() => {
    api.get("/projects").then(r => {
      if (r.success) setAllProjects(r.data.map(p => ({
        id: p.id,
        name: p.project_name || p.name,
        // city_name cities table se join hoke aata hai; p.city purana text
        // column hai. Dono dekhne padte hain warna aadhe project "bina city"
        // wale dabbe me chale jaate hain.
        city: p.city_name || p.city || "",
        tender: p.tender_no || "",
        tenderTitle: p.tender_title || "",
        status: p.status || ""
      })));
    }).catch(() => {});
  }, []);

  const [roles, setRoles] = useState([
    { id: "admin", name: "Admin", desc: "Full access to everything", color: T.red, colorBg: T.redSoft, isSystem: true },
    { id: "project_manager", name: "Project Manager", desc: "Manage assigned projects", color: T.blue, colorBg: T.blueSoft, isSystem: true },
    { id: "supervisor", name: "Site Supervisor", desc: "On-site task management", color: T.green, colorBg: T.greenSoft, isSystem: true },
    { id: "accountant", name: "Accountant", desc: "Finance & billing access", color: T.amber, colorBg: T.amberSoft, isSystem: true },
    { id: "viewer", name: "Viewer", desc: "Read-only access", color: T.purple, colorBg: T.purpleSoft, isSystem: true },
  ]);

  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);

  // 403 aane par pehle users [] hi reh jaata tha aur har role card "0 users"
  // dikhata tha — admin ko lagta tha users gayab ho gaye. Ab saaf bataate hain.
  const [usersDenied, setUsersDenied] = useState(false);
  // Company ke store — /settings/users ke saath aate hain. null = purana
  // backend (stores bheja hi nahi) → store ka hissa na dikhe, na save ho.
  const [allStores, setAllStores] = useState(null);
  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await api.get("/settings/users");
      if (res.success) { setUsers(res.data || []); setAllStores(Array.isArray(res.stores) ? res.stores : null); setUsersDenied(false); }
      else setUsersDenied(true);
    } catch(e) { setUsersDenied(true); }
    setUsersLoading(false);
  };

  useEffect(() => { loadUsers(); }, []);

  const [selectedRole, setSelectedRole] = useState("project_manager");
  const [tab, setTab] = useState("permissions"); // permissions | mobile | users | projects
  // Settings ki khoj se aaye (2 Dec 2026): andar ka tab kholo. Permissions / Mobile
  // ek role ke hote hain — "All Users" chuna ho to wahan kuch dikhta hi nahi.
  useEffect(() => {
    if (!focus || !focus.sub) return;
    setTab(focus.sub);
    if (focus.sub === "permissions" || focus.sub === "mobile") setSelectedRole(r => (r === "all" ? "project_manager" : r));
    if (focus.sub === "permissions") setCollapsedGroups({});
  }, [focus]);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  // Role form
  const [roleForm, setRoleForm] = useState({ name: "", desc: "", color: T.teal });
  const roleColors = [T.red, T.blue, T.green, T.amber, T.purple, T.teal, "#E11D48", "#DB2777", "#0891B2", "#CA8A04"];

  const openCreateRole = () => { setEditingRole(null); setRoleForm({ name: "", desc: "", color: T.teal, preset: "" }); setShowRoleModal(true); };
  const openEditRole = (r) => { setEditingRole(r); setRoleForm({ name: r.name, desc: r.desc, color: r.color }); setShowRoleModal(true); };
  // Custom roles persist via /settings/roles — system roles keep only
  // local desc/color edits (their names are wired into permission mapping).
  const [roleSaving, setRoleSaving] = useState(false);
  const reloadDbRoles = () => api.get("/settings/roles").then(r => { if (r.success) setDbRoles(r.data || []); }).catch(() => {});
  const saveRole = async () => {
    if (!roleForm.name.trim() || roleSaving) return;
    setRoleSaving(true);
    try {
      if (editingRole) {
        if (editingRole.isSystem) {
          // System role: naam DB/permission mapping se juda hai — sirf desc/color local.
          setRoles(prev => prev.map(r => r.id === editingRole.id ? { ...r, desc: roleForm.desc, color: roleForm.color, colorBg: roleForm.color + "15" } : r));
        } else {
          const res = await api.put("/settings/roles/" + editingRole.dbId, { name: roleForm.name, description: roleForm.desc });
          if (!res?.success) { alert(res?.message || "Role update failed"); setRoleSaving(false); return; }
          const slug = res.data?.slug || editingRole.id;
          setRoles(prev => prev.map(r => r.id === editingRole.id ? { ...r, id: slug, name: roleForm.name, desc: roleForm.desc, color: roleForm.color, colorBg: roleForm.color + "15" } : r));
          if (selectedRole === editingRole.id) setSelectedRole(slug);
          reloadDbRoles(); loadUsers();
        }
      } else {
        const res = await api.post("/settings/roles", { name: roleForm.name, description: roleForm.desc });
        if (!res?.success) { alert(res?.message || "Role create failed"); setRoleSaving(false); return; }
        const slug = res.data?.slug || roleForm.name.toLowerCase().replace(/\s+/g, "_");
        setRoles(prev => [...prev, { id: slug, dbId: res.data?.id, name: roleForm.name, desc: roleForm.desc, color: roleForm.color, colorBg: roleForm.color + "15", isSystem: false }]);
        // Preset chuna ho to uske ticks turant save (role 0-rows se shuru hota hai).
        const preset = ROLE_PRESETS[roleForm.preset];
        if (preset && res.data?.id) {
          const bit = (list, b) => (list.includes(b) ? 1 : 0);
          const permissions = Object.entries(preset).map(([module, list]) => ({
            module, can_view: bit(list, "view"), can_create: bit(list, "create"), can_entry: bit(list, "entry"),
            can_edit: bit(list, "edit"), can_delete: bit(list, "delete"), can_approve: bit(list, "approve"), can_export: bit(list, "export"),
          }));
          const pr = await api.put(`/settings/roles/${res.data.id}/permissions`, { permissions }).catch(() => null);
          if (!pr?.success) alert(t("settings.role_preset_fail"));
        }
        setPermMatrix(prev => ({ ...prev, [slug]: preset ? { ...preset } : (prev[slug] || {}) }));
        setSelectedRole(slug);
        reloadDbRoles();
      }
      setShowRoleModal(false);
    } finally { setRoleSaving(false); }
  };
  const deleteRole = async () => {
    if (!editingRole || editingRole.isSystem || roleSaving) return;
    if (!window.confirm(`"${editingRole.name}" role delete karein? (Users pe laga role pehle badalna hoga)`)) return;
    setRoleSaving(true);
    try {
      const res = await api.del("/settings/roles/" + editingRole.dbId);
      if (!res?.success) { alert(res?.message || "Role delete failed"); return; }
      setRoles(prev => prev.filter(r => r.id !== editingRole.id));
      if (selectedRole === editingRole.id) setSelectedRole("project_manager");
      reloadDbRoles();
      setShowRoleModal(false);
    } finally { setRoleSaving(false); }
  };

  // User form
  const [userForm, setUserForm] = useState({ name: "", email: "", phone: "", role: "viewer", designation: "", password: "", projects: [], warehouses: [] });
  // Store: admin ko saare apne aap; incharge ko uska store hamesha (server
  // bhi yahi maanta hai — utils/warehouseAccess.js). Isliye ye tick badle nahi ja sakte.
  // Store ke kai incharge ho sakte hain — purana server incharge_user_ids nahi bhejta to akela incharge_user_id.
  const isStoreIncharge = (st, u) => !!u && (st.incharge_user_ids || [st.incharge_user_id]).map(Number).includes(Number(u.id));
  const activeStores = (allStores || []).filter(st => Number(st.is_active) !== 0);
  const isAdminUser = (u) => ["admin", "super_admin"].includes(String(u?.role || "").toLowerCase());
  const storeLocked = (u, st) => isAdminUser(u) || isStoreIncharge(st, u);
  const storeLockTip = (u, st) => isAdminUser(u) ? "Admin ko saare store apne aap milte hain" : "Store incharge — is store ka access hamesha rehta hai";
  const hasStore = (u, st) => storeLocked(u, st) || (u.warehouses || []).includes(st.id);
  // Reverse-flow: search + link an existing unlinked staff-party.
  const [staffSearch, setStaffSearch] = useState("");
  const [staffResults, setStaffResults] = useState([]);
  const [linkedParty, setLinkedParty] = useState(null);
  const openCreateUser = () => {
    setEditingUser(null); setLinkedParty(null); setStaffSearch(""); setStaffResults([]);
    setUserForm({ name: "", email: "", phone: "", role: selectedRole === "all" ? "viewer" : selectedRole, designation: "", password: "Welcome@123", projects: [], warehouses: [], status: "Active" });
    setShowUserModal(true);
  };
  const openEditUser = (u) => {
    setEditingUser(u); setLinkedParty(null); setStaffSearch(""); setStaffResults([]);
    setUserForm({
      name: u.name, email: u.email, phone: u.phone || "", role: u.role,
      designation: u.designation || "", password: "", projects: u.projects || [], warehouses: u.warehouses || [],
      // status MUST be seeded — saveUser maps it to is_active. Without this
      // every edit silently sent is_active=0 and deactivated the user.
      status: (u.is_active === 0 || u.is_active === false) ? "Inactive" : "Active",
    });
    setShowUserModal(true);
  };

  // Debounced live search for unlinked staff-parties
  useEffect(() => {
    if (editingUser || linkedParty) { setStaffResults([]); return; }
    const q = staffSearch.trim();
    if (!q) { setStaffResults([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await api.get("/finance/parties/staff-unlinked?q=" + encodeURIComponent(q));
        if (res.success) setStaffResults(res.data || []);
      } catch (e) { /* silent */ }
    }, 300);
    return () => clearTimeout(t);
  }, [staffSearch, editingUser, linkedParty]);

  const selectStaffToLink = (p) => {
    setLinkedParty(p);
    setUserForm(f => ({ ...f, name: p.name, designation: p.designation || "" }));
    setStaffSearch(""); setStaffResults([]);
  };
  const clearLinkedStaff = () => {
    setLinkedParty(null);
    setUserForm(f => ({ ...f, name: "", designation: "" }));
  };

  const [userSaving, setUserSaving] = useState(false);
  const saveUser = async () => {
    if (!userForm.name.trim()) return alert("Name required");
    // Mobile is the compulsory identifier now — email is optional.
    if (!editingUser && !String(userForm.phone || "").trim()) return alert("Mobile number required");
    setUserSaving(true);
    let res;
    if (editingUser) {
      res = await api.put("/settings/users/" + editingUser.id, {
        name: userForm.name, email: userForm.email,
        phone: userForm.phone,
        role: userForm.role,
        designation: userForm.designation || "",
        is_active: userForm.status === "Active" ? 1 : 0,
        projects: userForm.projects || [],
        ...(allStores ? { warehouses: userForm.warehouses || [] } : {}),
      });
    } else {
      const body = {
        name: userForm.name, email: userForm.email,
        phone: userForm.phone,
        role: userForm.role,
        designation: userForm.designation || "",
        password: userForm.password || "Welcome@123",
        projects: userForm.projects || [],
        ...(allStores ? { warehouses: userForm.warehouses || [] } : {}),
      };
      // Reverse-flow — link to a pre-selected staff-party
      if (linkedParty) body.linked_party_id = linkedParty.id;
      res = await api.post("/settings/users", body);
    }
    setUserSaving(false);
    if (res.success) { await loadUsers(); setShowUserModal(false); }
    else alert(res.message || "Save failed");
  };
  const toggleUserProject = (pid) => {
    setUserForm(p => ({ ...p, projects: (p.projects||[]).includes(pid) ? (p.projects||[]).filter(x => x !== pid) : [...(p.projects||[]), pid] }));
  };
  const toggleUserStore = (wid) => {
    setUserForm(p => ({ ...p, warehouses: (p.warehouses||[]).includes(wid) ? (p.warehouses||[]).filter(x => x !== wid) : [...(p.warehouses||[]), wid] }));
  };

  // ── Users tab: khoj + tarteeb ────────────────────────────────────────
  const [uSearch, setUSearch]         = useState("");
  const [uSort, setUSort]             = useState("az");   // "az" | "proj"
  const [uActiveOnly, setUActiveOnly] = useState(false);
  const [openProjUser, setOpenProjUser] = useState(null); // kis user ka project list khula hai

  // ── Project Access: filter + grouping + per-project panel ────────────
  const [pSearch, setPSearch]   = useState("");
  const [pCity, setPCity]       = useState("All");
  const [pTender, setPTender]   = useState("All");
  const [groupBy, setGroupBy]   = useState("city");       // "city" | "tender" | "none"
  const [openGroup, setOpenGroup] = useState(null);       // null = pehla khula, "" = sab band
  const [projPanel, setProjPanel] = useState(null);
  const [panelSearch, setPanelSearch] = useState("");

  // Project Access matrix. Pehle Save sirf us waqt dikh rahe role ke users
  // ko bhejta tha — ab project panel se doosre role ke user bhi badal sakte
  // hain, isliye jo-jo chhua gaya (dirty) unhi ko bhejte hain.
  const [accessSaving, setAccessSaving] = useState(false);
  const [dirtyUsers, setDirtyUsers] = useState(() => new Set());

  const toggleAccess = (userId, projectId) => {
    setUsers(prev => prev.map(u => {
      if (u.id !== userId) return u;
      const has = (u.projects || []).includes(projectId);
      return { ...u, projects: has ? (u.projects || []).filter(x => x !== projectId) : [...(u.projects || []), projectId] };
    }));
    setDirtyUsers(prev => { const n = new Set(prev); n.add(userId); return n; });
  };
  const toggleStore = (userId, whId) => {
    setUsers(prev => prev.map(u => {
      if (u.id !== userId) return u;
      const has = (u.warehouses || []).includes(whId);
      return { ...u, warehouses: has ? (u.warehouses || []).filter(x => x !== whId) : [...(u.warehouses || []), whId] };
    }));
    setDirtyUsers(prev => { const n = new Set(prev); n.add(userId); return n; });
  };

  const saveProjectAccess = async () => {
    const targets = users.filter(u => dirtyUsers.has(u.id));
    if (!targets.length) { alert("Koi badlav nahi hai"); return; }
    setAccessSaving(true);
    try {
      for (const u of targets) {
        await api.put("/settings/users/" + u.id, { projects: u.projects || [], ...(allStores ? { warehouses: u.warehouses || [] } : {}) });
      }
      await loadUsers();
      setDirtyUsers(new Set());
      alert(`Access save ho gaya — ${targets.length} user`);
    } catch (e) {
      alert("Save failed — dobara try karein");
    }
    setAccessSaving(false);
  };

  // Har matrix row ka nav module-key. Sidebar jis key se module chhupata hai,
  // wahi key yahan bhi — warna admin us module ki permissions set karta rehta
  // hai jo uski company me hai hi nahi (ratna me CRM aur Township CRM aise hi
  // dikh rahe the). "Financial Reports" ka koi nav module nahi, wo hamesha dikhta hai.
  const MODULE_NAV_KEY = {
    "Projects": "projects", "Design": "design", "Finance": "finance",
    "Procurement": "procurement", "Warehouse": "warehouse", "Fuel": "fuel",
    "Machinery": "machinery", "Team & HR": "payroll", "CRM": "crm",
    "MOM": "mom", "Township CRM": "township", "Tenders": "tenders",
    "Reports": "reports", "Library": "library", "Settings": "settings",
    "RMC": "rmc", "Road Levels": "road_levels",
  };
  // null = abhi load ho raha; tab tak sab dikhao taaki rows blink na karein.
  const [coModules, setCoModules] = useState(null);
  useEffect(() => {
    api.get("/settings/modules").then(r => {
      if (r && r.success && Array.isArray(r.data)) {
        const m = {};
        r.data.forEach(x => { if (x && x.key != null) m[x.key] = !!Number(x.is_enabled); });
        setCoModules(m);
      } else setCoModules({});
    }).catch(() => setCoModules({}));
  }, []);
  // App.js wala hi niyam: sirf explicit false par chhupao.
  const moduleOn = (label) => {
    const k = MODULE_NAV_KEY[label];
    if (!k || !coModules) return true;
    return coModules[k] !== false;
  };

  // Permission matrix — grouped: top-level Modules + per-project Tabs.
  // "Financial Reports" — paisa ka vishleshan, rozana ke Finance kaam se alag.
  // Fuel aur Machinery backend ki list me pehle se the par yahan chhoot gaye
  // the, isliye unki row DB me hoti thi par admin kabhi badal hi nahi paata tha.
  // "Users & Roles" — user aur role ka prashasan. "Settings" row apni jagah
  // rehti hai (My Profile, password), warna Settings.view hataate hi wo apna
  // password bhi nahi badal paata.
  // RMC / Road Levels backend ki list (PERM_TOP) me the par yahan nahi — har
  // save par unki row ud jaati aur wo module us role ke liye chupchaap khul
  // jaata; admin unhe kabhi set bhi nahi kar sakta tha. (2026-09-22)
  const ALL_MODULE_ITEMS = ["Projects","Design","Finance","Financial Reports","Pulse","Flags","Mapping","Procurement","Warehouse","Fuel","Machinery","Assets","RMC","Road Levels","Team & HR","CRM","MOM","Township CRM","Tenders","Reports","Library","Settings","Users & Roles"];
  // Project ke ANDAR ke saare tabs. Budget/Party/To Do/Tasks/Files/Site-DPR
  // pehle yahan the hi nahi, isliye unhe kabhi rok hi nahi sakte the — wo har
  // role ko hamesha dikhte the. (Design aur MOM upar "Modules" me hain, isliye
  // yahan dobara nahi.)
  const PROJECT_TAB_ITEMS = ["Overview","Estimate","Budget","Party","Transaction","To Do","Tasks","Material","Subcon","Attendance","Equipment","Files","Site / DPR"];
  const MODULE_GROUPS = [
    { title: "Modules", items: ALL_MODULE_ITEMS.filter(moduleOn) },
    { title: "Project Tabs", items: PROJECT_TAB_ITEMS },
  ];
  // Save par HAR module jaana chahiye — chhupe hue bhi. Backend poori list
  // DELETE karke dobara INSERT karta hai, to sirf dikhne wale bhejne se
  // disabled module ki permissions chup-chaap mit jaatin, aur module wapas
  // ON karne par sab zero milta.
  const modules = [...ALL_MODULE_ITEMS, ...PROJECT_TAB_ITEMS].map(name => ({ name }));

  // "entry" = rozana ka kaam darj karna (create = naya master/setup banana).
  // Column create ke turant baad, taaki dono ka farak saath dikhe.
  const allPerms = ["view", "create", "entry", "edit", "delete", "approve", "export"];
  // In rows par sirf dekhna aur nikalna hota hai — create/edit/delete/approve
  // ka koi matlab nahi.
  // Kaunsa box is row par lagoo hi nahi hota — yahi PERM_HELP me NA (ya
  // naTip) se likha hai, to wahi ek jagah se dono cheezein chalti hain: bujha
  // box aur uska hover text.
  // Entry ulta chalta hai: jis row ke PERM_HELP me `entry` likha hi nahi,
  // wahan wo lagoo nahi — naye module apne aap bujhe rehte hain jab tak koi
  // jaan-boojh kar unka Entry na jode.
  const permNA = (name, p) => {
    const v = (PERM_HELP[name] || {})[p];
    if (v === undefined) return p === "entry";
    return v === NA || !!(v && v.na);
  };
  const permColors = {
    view: { bg: T.blueSoft, text: T.blue }, create: { bg: T.greenSoft, text: T.green },
    entry: { bg: T.tealSoft, text: T.teal },
    edit: { bg: T.amberSoft, text: T.amber }, delete: { bg: T.redSoft, text: T.red },
    approve: { bg: T.purpleSoft, text: T.purple }, export: { bg: "#F0FDF4", text: "#166534" },
  };

  // Shuruaati (DB load hone se pehle) ticks — gb-backend utils/permDefaults.js
  // ke DEFAULT_PERMS ki copy (5 Oct 2026 — Role Presets). Wahan badlo to yahan bhi.
  const [permMatrix, setPermMatrix] = useState({
    admin: Object.fromEntries(modules.map(m => [m.name, allPerms])),
    project_manager: {
      Fuel:["view","create","entry","edit","export"], Machinery:["view","create","entry","edit","export"],
      Assets:["view","create","entry","edit","approve","export"], RMC:["view","create","entry","edit","approve"],
      Projects:["view","create","edit","export"], Design:["view","create","edit","approve"], Finance:["view","create","entry","approve"], Pulse:["view"],
      Mapping:["view","create","entry","edit","delete","approve","export"],
      Procurement:["view","create","entry","edit","approve","export"], Warehouse:["view","create","entry","edit","export"], "Team & HR":["view"],
      CRM:["view","create","edit","approve","export"], MOM:["view","create","edit","export"], "Township CRM":["view","create","edit"],
      Tenders:["view","create","entry","edit","export"], Reports:["view","export"], Library:["view","export"], Settings:[],
      Overview:["view"], Estimate:["view","create","edit","approve","export"], Transaction:["view"], Material:["view","create","entry","edit"],
      Subcon:["view","create","edit","approve","export"], Attendance:["view","create","entry","edit","approve"], Equipment:["view","create","entry","edit"],
      Budget:["view","create","edit","approve"], Party:["view","create","edit","export"], "To Do":["view","create","edit"], Tasks:["view","create","entry","edit","export"],
      Files:["view","entry","delete"], "Site / DPR":["view","create","entry","edit","approve","export"],
    },
    supervisor: {
      Fuel:["view","entry"], Machinery:["view","entry"], Assets:["view","create","entry"], RMC:["view","create","entry"],
      Projects:["view"], Design:["view"], Finance:["view","entry"], Pulse:["view"], Mapping:["view","create","entry","edit","export"],
      Procurement:["view","create","entry"], Warehouse:["view","create","entry","edit"],
      "Team & HR":["view"], CRM:[], MOM:["view"], "Township CRM":["view"], Tenders:["view"], Reports:["view"], Library:["view"], Settings:[],
      Overview:["view"], Estimate:[], Transaction:[], Material:["view","create","entry"], Subcon:["view"], Attendance:["view","entry"], Equipment:["view","entry"],
      Budget:[], Party:["view"], "To Do":["view","create","edit"], Tasks:["view","entry"], Files:["view","entry"], "Site / DPR":["view","entry","export"],
    },
    accountant: {
      Fuel:["view"], Machinery:["view"], Assets:["view"], RMC:["view"], "Road Levels":["view"],
      Projects:["view"], Design:[], Finance:["view","create","entry","edit","approve","export"], Pulse:["view"], Mapping:["view"],
      Procurement:["view","approve"], Warehouse:["view"],
      "Team & HR":["view","create","edit","export"], CRM:["view"], MOM:["view"], "Township CRM":["view"], Tenders:["view","create","edit"], Reports:["view","export"], Library:["view"], Settings:[],
      Overview:["view"], Estimate:["view","approve"], Transaction:["view"], Material:["view"], Subcon:[], Attendance:["view"], Equipment:[],
      Budget:["view"], Party:["view","create","edit","export"], "To Do":["view"], Tasks:["view"], Files:["view"], "Site / DPR":["view"],
    },
    viewer: {
      Fuel:["view"], Machinery:["view"], Assets:["view"], RMC:["view"],
      Projects:["view"], Design:["view"], Finance:["view"], Pulse:["view"], Mapping:["view"], Procurement:["view"], Warehouse:["view"], "Team & HR":[],
      CRM:["view"], MOM:["view"], "Township CRM":["view"], Tenders:["view"], Reports:["view"], Library:["view"], Settings:[],
      Overview:["view"], Estimate:["view"], Transaction:["view"], Material:["view"], Subcon:["view"], Attendance:["view"], Equipment:["view"],
      Budget:["view"], Party:["view"], "To Do":["view"], Tasks:["view"], Files:["view"], "Site / DPR":["view"],
    },
  });

  // ── DB roles (numeric ids needed for PUT /roles/:id/permissions) ──────
  const [dbRoles, setDbRoles] = useState([]);
  const [permSaving, setPermSaving] = useState(false);
  // Collapsible matrix sections (Modules / Project Tabs) — fold to fit one screen.
  const [collapsedGroups, setCollapsedGroups] = useState({});

  useEffect(() => {
    api.get("/settings/roles").then(res => {
      if (!res.success || !res.data?.length) return;
      setDbRoles(res.data);
      const slugOf = (n) => (n || "").toLowerCase().replace(/[\s&]+/g, "_").replace(/_+/g, "_");
      const SYSTEM_SLUGS = ["admin", "project_manager", "supervisor", "site_supervisor", "accountant", "viewer", "super_admin", "staff"];
      // ── Custom roles → role cards (persisted via POST /settings/roles) ──
      const rolePalette = [T.teal, "#E11D48", "#DB2777", "#0891B2", "#CA8A04", T.purple];
      const customs = res.data.filter(r => !SYSTEM_SLUGS.includes(slugOf(r.name)));
      if (customs.length) {
        setRoles(prev => {
          const have = new Set(prev.map(r => r.id));
          const added = customs
            .filter(c => !have.has(slugOf(c.name)))
            .map((c, i) => {
              const col = rolePalette[i % rolePalette.length];
              return { id: slugOf(c.name), dbId: c.id, name: c.name, desc: c.description || "", color: col, colorBg: col + "15", isSystem: false };
            });
          return added.length ? [...prev, ...added] : prev;
        });
      }
      // Pre-populate permMatrix from DB — overrides hardcoded defaults.
      // Custom roles (unknown keys) start empty so the matrix is editable.
      setPermMatrix(prev => {
        const next = { ...prev };
        for (const dbRole of res.data) {
          // Match by slug: "Project Manager" → "project_manager". DB me
          // supervisor ka role "Site Supervisor" naam se hai (slug
          // site_supervisor) par card ki id "supervisor" hai — pehle uski DB
          // ticks kabhi card tak nahi pahunchti thin: matrix hardcoded default
          // dikhata aur Save wahi default DB me likh deta (asli ticks mit jaate).
          const raw = slugOf(dbRole.name);
          const key = raw === "site_supervisor" && !res.data.some(r => slugOf(r.name) === "supervisor") ? "supervisor" : raw;
          if (next[key] === undefined) next[key] = {};
          const modMap = {};
          for (const p of (dbRole.permissions || [])) {
            const perms = [];
            if (p.can_view)    perms.push("view");
            if (p.can_create)  perms.push("create");
            if (p.can_entry)   perms.push("entry");
            if (p.can_edit)    perms.push("edit");
            if (p.can_delete)  perms.push("delete");
            if (p.can_approve) perms.push("approve");
            if (p.can_export)  perms.push("export");
            // Naam ka milaan case-insensitive (server bhi aise padhta hai) —
            // purani lowercase row ("equipment") warna matrix me khaali dikhti.
            // Dohri row ho to pehli jeetti hai, middleware jaisa.
            const canon = (modules.find(m => m.name.toLowerCase() === String(p.module).toLowerCase()) || {}).name || p.module;
            if (!(canon in modMap)) modMap[canon] = perms;
          }
          if (Object.keys(modMap).length) next[key] = modMap;
        }
        return next;
      });
    }).catch(() => {});
  }, []);

  const dbRoleOf = (roleId) => dbRoles.find(r => {
    const slug = (r.name || "").toLowerCase().replace(/[\s&]+/g, "_").replace(/_+/g, "_");
    return slug === roleId || r.name === activeRole?.name;
  });
  // Jis module ki row DB me hai hi nahi, server wahan apna default maanta hai
  // (row nahi = khula; Viewer sirf dekhna; Users & Roles band). Pehle matrix
  // use khaali (band) dikhata tha aur Save sab khaali rows ko 0 likh deta tha —
  // module chupchaap band ho jaata (PLT-09). Ab default ko halke (dashed) tick
  // se dikhate hain, aur bina chhue save me nahi bhejte.
  const [touchedPerm, setTouchedPerm] = useState({});
  const rowMissing = (roleKey, mod) => {
    if (roleKey === "admin" || touchedPerm[roleKey]?.[mod]) return false;
    const r = dbRoleOf(roleKey);
    if (!r) return false;
    return !(r.permissions || []).some(p => String(p.module).toLowerCase() === mod.toLowerCase());
  };
  // Server ka "row nahi" niyam: khula — par strict box (PERM_STRICT: Users &
  // Roles, Road Levels ka likhna, DPR / Budget / Attendance / Team & HR ka
  // Approve) band, aur Viewer ko sirf dekhna.
  const rowDefault = (roleKey, mod) => {
    const strict = PERM_STRICT[mod] || [];
    if (roleKey === "viewer") return strict.includes("view") ? [] : ["view"];
    return allPerms.filter(p => !permNA(mod, p) && !strict.includes(p));
  };
  // "Row save nahi — default: …" ka label: kuch nahi = band; sirf dekhna /
  // nikalna = sirf dekhna; koi likhne wala box = khula.
  const rowDefaultLabel = (perms) => perms.length === 0 ? "settings.perm_row_default_closed"
    : perms.every(p => p === "view" || p === "export") ? "settings.perm_row_default_view" : "settings.perm_row_default_open";
  // ── Permission ka Itihaas (5 Oct 2026) — kisne, kab, kya se kya ──────
  // Server har save ki ek audit row likhta hai (sirf badli rows). Panel band
  // rehta hai; kholne par us role ka naya 50 aata hai.
  const [histOpen, setHistOpen] = useState(false);
  const [hist, setHist] = useState({ roleId: null, rows: [], loading: false, error: false });
  const loadHistory = (dbId) => {
    if (!dbId) return;
    setHist({ roleId: dbId, rows: [], loading: true, error: false });
    api.get(`/settings/roles/${dbId}/permission-history`)
      .then(r => setHist({ roleId: dbId, rows: (r && r.success && r.data) || [], loading: false, error: !(r && r.success) }))
      .catch(() => setHist({ roleId: dbId, rows: [], loading: false, error: true }));
  };
  const PERM_BIT_NAME = { view: "View", create: "Create", entry: "Entry", edit: "Edit", delete: "Delete", approve: "Approve", export: "Export" };
  const histChangeText = (c) => {
    const bits = Object.keys(PERM_BIT_NAME);
    if (!c.from) {
      const on = bits.filter(b => c.to && c.to[b]).map(b => `${PERM_BIT_NAME[b]} ✓`);
      return `${t("settings.perm_hist_new_row")} ${on.join(", ") || "—"}`;
    }
    return bits.filter(b => !!c.from[b] !== !!(c.to && c.to[b]))
      .map(b => `${PERM_BIT_NAME[b]} ${c.from[b] ? "✓" : "✗"}→${c.to && c.to[b] ? "✓" : "✗"}`).join(", ");
  };

  const savePermissions = async () => {
    if (selectedRole === "admin") return;
    // Find DB role by name-slug match
    const dbRole = dbRoleOf(selectedRole);
    if (!dbRole) { alert("Role DB record not found. Check /settings/roles API."); return; }
    const perms = permMatrix[selectedRole] || {};
    const permissions = modules.filter(m => !rowMissing(selectedRole, m.name)).map(m => ({
      module: m.name,
      can_view:    (perms[m.name]||[]).includes("view")    ? 1 : 0,
      can_create:  (perms[m.name]||[]).includes("create")  ? 1 : 0,
      // ENTRY — purana backend is field ko chhod deta hai, naya padhta hai.
      can_entry:   (perms[m.name]||[]).includes("entry")   ? 1 : 0,
      can_edit:    (perms[m.name]||[]).includes("edit")    ? 1 : 0,
      can_delete:  (perms[m.name]||[]).includes("delete")  ? 1 : 0,
      can_approve: (perms[m.name]||[]).includes("approve") ? 1 : 0,
      // EXPORT ka tick pehle chupchaap gir jaata tha — column hi nahi tha.
      can_export:  (perms[m.name]||[]).includes("export")  ? 1 : 0,
    }));
    setPermSaving(true);
    const res = await api.put(`/settings/roles/${dbRole.id}/permissions`, { permissions });
    setPermSaving(false);
    if (res.success) {
      const k = selectedRole; reloadDbRoles().then(() => setTouchedPerm(p => ({ ...p, [k]: {} })));
      if (histOpen) loadHistory(dbRole.id);
      alert("Permissions saved!");
    }
    else alert(res.message || "Failed to save permissions");
  };

  const togglePerm = (mod, perm) => {
    if (selectedRole === "admin") return;
    // Default wali row pe pehla click: jo default abhi chal raha hai wahi se
    // shuru karo, phir ye badlaav — taaki ek click baaki ticks na gira de.
    const fromDefault = rowMissing(selectedRole, mod) ? rowDefault(selectedRole, mod) : null;
    if (fromDefault) setTouchedPerm(p => ({ ...p, [selectedRole]: { ...(p[selectedRole] || {}), [mod]: true } }));
    setPermMatrix(prev => {
      const cur = fromDefault || prev[selectedRole]?.[mod] || [];
      const has = cur.includes(perm);
      // Har tick alag (Prafull, 7 Oct 2026): View = module / screen dikhna.
      // Entry / Create / … dene se View apne aap nahi lagta, aur View hatane se
      // baaki tick nahi hatte — jaise supervisor ko sirf wallet ka kharcha
      // (Finance ENTRY) dena ho par Finance module na dikhe. Server bhi har
      // tick alag hi padhta hai (middleware/auth.js permDecision).
      const next = has ? cur.filter(p => p !== perm) : [...cur, perm];
      return { ...prev, [selectedRole]: { ...prev[selectedRole], [mod]: next } };
    });
  };

  const isAllUsers = selectedRole === "all";
  const activeRole = roles.find(r => r.id === selectedRole);
  // Itihaas ka role — activeRole ke baad (dbRoleOf usse padhta hai).
  const histDbId = (dbRoleOf(selectedRole) || {}).id;
  useEffect(() => { if (histOpen && histDbId && hist.roleId !== histDbId) loadHistory(histDbId); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [histOpen, histDbId]);
  // A super_admin user is grouped under the "Admin" role card — there
  // is no separate Super Admin card, so without this they show nowhere.
  const userInRole = (u, roleId) => u.role === roleId || (roleId === "admin" && u.role === "super_admin");
  const roleUsers = isAllUsers ? users : users.filter(u => userInRole(u, selectedRole));

  const projName = (id) => (allProjects.find(p => p.id === id) || {}).name || `#${id}`;

  // Users tab me jo list sach me dikhti hai
  const visibleUsers = useMemo(() => {
    const q = uSearch.trim().toLowerCase();
    let list = roleUsers;
    if (q) list = list.filter(u => [u.name, u.email, u.phone, u.designation]
      .some(v => String(v || "").toLowerCase().includes(q)));
    if (uActiveOnly) list = list.filter(u => u.is_active !== 0);
    const out = [...list];
    if (uSort === "az") out.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "en", { sensitivity: "base" }));
    else out.sort((a, b) => (b.projects || []).length - (a.projects || []).length);
    return out;
  }, [roleUsers, uSearch, uSort, uActiveOnly]);

  // Project Access ke columns — filter ke baad
  const filteredProjects = useMemo(() => {
    const q = pSearch.trim().toLowerCase();
    return allProjects.filter(p =>
      (!q || String(p.name || "").toLowerCase().includes(q)) &&
      (pCity === "All" || (p.city || "") === pCity) &&
      (pTender === "All" || (p.tender || "") === pTender));
  }, [allProjects, pSearch, pCity, pTender]);

  const cityOpts   = useMemo(() => [...new Set(allProjects.map(p => p.city).filter(Boolean))].sort(), [allProjects]);
  const tenderOpts = useMemo(() => [...new Set(allProjects.map(p => p.tender).filter(Boolean))].sort(), [allProjects]);

  // City/tender ke hisaab se tukde — ek bade table ki jagah chhote table,
  // taaki 28 user x saare project wala grid dono taraf na phaile.
  const projectGroups = useMemo(() => {
    if (groupBy === "none") return [{ key: "__all__", label: "", list: filteredProjects }];
    const keyOf = p => ((groupBy === "city" ? p.city : p.tender) || "").trim() || "— koi nahi —";
    const map = new Map();
    for (const p of filteredProjects) {
      const k = keyOf(p);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(p);
    }
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, list]) => ({ key, label: key, list }));
  }, [filteredProjects, groupBy]);

  // Role chip ka look — chune hue par role ka apna rang, warna saada.
  const roleChip = (on, color, bg) => ({
    display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 9px",
    borderRadius: 8, fontSize: 12, fontWeight: 600, fontFamily: "inherit", whiteSpace: "nowrap",
    background: on ? bg : T.card, border: `1.5px solid ${on ? color : T.border}`,
    color: on ? color : T.text, cursor: "pointer", transition: "all 0.15s", userSelect: "none",
  });
  const chipCount = (on, color) => ({
    fontSize: 10.5, fontWeight: 700, lineHeight: "14px", padding: "0 5px", borderRadius: 5,
    minWidth: 16, textAlign: "center",
    background: on ? color + "22" : T.borderLight, color: on ? color : T.textLight,
  });

  const tabs = [
    { id: "permissions", label: "Permissions" },
    { id: "mobile", label: t("settings.mlay_tab") },
    { id: "users", label: `Users (${roleUsers.length})` },
    { id: "projects", label: allStores && allStores.length ? "Project & Store Access" : "Project Access" },
  ];

  return (
    <div>
      {/* ── Role chips ──
          Pehle yahan 14 bade card the — teen line ghere ke baithe the aur asli
          kaam (permission table) screen se neeche chala jaata tha. Ab ek-line
          chip: naam + user ki ginti, aur pencil sirf chune hue ya custom role
          par. Chhoti screen par khud wrap ho jaate hain. */}
      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap", alignItems: "center" }}>
        {/* All Users — shows every user across roles (Project Access matrix) */}
        <button onClick={() => { setSelectedRole("all"); setTab("projects"); }}
          style={roleChip(isAllUsers, T.blue, T.blueSoft)}>
          All Users
          <span style={chipCount(isAllUsers, T.blue)}>{users.length}</span>
        </button>
        {roles.map(r => {
          const on = selectedRole === r.id;
          return (
            <div key={r.id} onClick={() => setSelectedRole(r.id)} title={r.desc || r.name}
              style={roleChip(on, r.color, r.colorBg)}>
              {!r.isSystem && <span style={{ width: 6, height: 6, borderRadius: "50%", background: r.color, flexShrink: 0 }} />}
              {r.name}
              <span style={chipCount(on, r.color)}>{users.filter(u => userInRole(u, r.id)).length}</span>
              {(!r.isSystem || on) && (
                <span onClick={(e) => { e.stopPropagation(); openEditRole(r); }} title="Role edit karo"
                  style={{ display: "inline-flex", cursor: "pointer", opacity: 0.75 }}>
                  <IcEdit size={12} color={on ? r.color : T.textLight} />
                </span>
              )}
            </div>
          );
        })}
        <button onClick={openCreateRole} title="Naya role banao"
          style={{ ...roleChip(false, T.blue, T.blueSoft), border: `1.5px dashed ${T.border}`, color: T.textLight }}>
          <IcPlus size={13} color={T.textLight} /> New
        </button>
      </div>

      {/* ── Tabs ── */}
      <div style={{ display: "flex", gap: 0, marginBottom: 16, background: T.card, borderRadius: 10, border: `1px solid ${T.border}`, overflow: "hidden" }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{
              flex: 1, padding: "9px 16px", fontSize: 12.5, fontWeight: tab === t.id ? 700 : 500,
              color: tab === t.id ? T.blue : T.textMid,
              background: tab === t.id ? T.blueSoft : "transparent",
              border: "none", cursor: "pointer", borderBottom: tab === t.id ? `2.5px solid ${T.blue}` : "2.5px solid transparent",
              transition: "all 0.15s",
            }}>{t.label}</button>
        ))}
      </div>

      {/* ── TAB: Permissions ── */}
      {tab === "permissions" && isAllUsers && (
        <SectionCard title="Module Permissions" desc="Permissions har role ke liye alag hote hain">
          <div style={{ background: T.blueSoft, borderRadius: 8, padding: "12px 14px", marginTop: 8, fontSize: 12.5, color: T.blue, display: "flex", gap: 8, alignItems: "center" }}>
            <IcShield size={15} color={T.blue} /> Permissions ek specific role ke liye set hote hain. Upar se koi ek role card chunein.
          </div>
        </SectionCard>
      )}
      {tab === "permissions" && !isAllUsers && (
        <SectionCard title={`Module Permissions — ${activeRole?.name || ""}`} desc={activeRole?.desc}
          action={<SaveBtn label={permSaving ? "Saving..." : "Update Permissions"} onClick={savePermissions} />}>
          {selectedRole === "admin" && (
            <div style={{ background: T.amberSoft, borderRadius: 8, padding: "10px 14px", marginTop: 8, marginBottom: 12, fontSize: 12, color: T.amber, display: "flex", gap: 8, alignItems: "center" }}>
              <IcShield size={15} color={T.amber} /> Admin role has full access. Permissions cannot be modified.
            </div>
          )}
          <div style={{ overflowX: "auto", marginTop: 8 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: 12, fontWeight: 600, color: T.textLight, borderBottom: `2px solid ${T.border}`, minWidth: 130 }}>Module</th>
                  {allPerms.map(p => (
                    <th key={p} style={{ textAlign: "center", padding: "10px 6px", fontSize: 10.5, fontWeight: 700, color: T.textMid, borderBottom: `2px solid ${T.border}`, textTransform: "uppercase", letterSpacing: "0.5px", minWidth: 60 }}>{p}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MODULE_GROUPS.flatMap(group => {
                  const collapsed = !!collapsedGroups[group.title];
                  return [
                  <tr key={group.title + "__hdr"} onClick={() => setCollapsedGroups(p => ({ ...p, [group.title]: !p[group.title] }))} style={{ cursor: "pointer", userSelect: "none" }}>
                    <td colSpan={allPerms.length + 1} style={{ padding: "14px 12px 4px", fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: "0.6px" }}>
                      <span style={{ display: "inline-block", width: 14, transform: collapsed ? "rotate(-90deg)" : "none", transition: "transform .15s" }}>▼</span>
                      {group.title} <span style={{ fontWeight: 500, textTransform: "none" }}>({group.items.length})</span>
                    </td>
                  </tr>,
                  ...(collapsed ? [] : group.items.map(name => {
                    const dflt = rowMissing(selectedRole, name);
                    // Admin har rok se bahar hai (server middleware/auth.js, app utils/perms.js) —
                    // DB ki purani row nahi, asli adhikar dikhao: har chalu box tick. Warna naya
                    // box (jaise Design ka Entry, 17 Oct 2026) Admin par khaali dikhta tha.
                    const perms = selectedRole === "admin" ? allPerms.filter(p => !permNA(name, p))
                      : dflt ? rowDefault(selectedRole, name) : (permMatrix[selectedRole]?.[name] || []);
                    return (
                      <tr key={name} style={{ borderBottom: `1px solid ${T.borderLight}` }}>
                        <td style={{ padding: "12px", fontWeight: 600, color: T.text }}
                            title={permText(name, "view") || name}>{permRowLabel(name)}
                          {dflt && <div style={{ fontSize: 10.5, fontWeight: 500, color: T.amber, marginTop: 2 }}
                            title={t("settings.perm_row_default_tip")}>{t(rowDefaultLabel(perms))}</div>}</td>
                        {allPerms.map(p => {
                          const has = perms.includes(p);
                          // Report "banayi" ya "delete" nahi jaati — us row par
                          // sirf view/export ka matlab hai. Baaki bujhe rakho,
                          // warna wahi purani bimari: tick hai par kuch nahi karta.
                          const na = permNA(name, p);
                          return (
                            <td key={p} style={{ textAlign: "center", padding: "8px 6px" }}>
                              <button onClick={() => { if (!na) togglePerm(name, p); }}
                                title={permTip(name, p)}
                                style={{ width: 28, height: 28, borderRadius: 6, background: na ? "transparent" : (has ? (dflt ? "transparent" : permColors[p].bg) : T.borderLight), border: `1.5px ${dflt && has ? "dashed" : "solid"} ${na ? T.borderLight : (has ? permColors[p].text + (dflt ? "99" : "44") : "transparent")}`, cursor: (na || selectedRole === "admin") ? "not-allowed" : "pointer", opacity: na ? 0.4 : 1, display: "inline-flex", alignItems: "center", justifyContent: "center", transition: "all 0.15s" }}>
                                {na ? <span style={{ fontSize: 12, color: T.textLight }}>–</span> : (has && <IcCheck size={14} color={permColors[p].text} strokeWidth={2.5} />)}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  }))
                  ];
                })}
              </tbody>
            </table>
          </div>
          {/* ── Itihaas — kab · kisne · module: View ✓→✗ ── */}
          {histDbId && (
            <div style={{ marginTop: 14, borderTop: `1px solid ${T.borderLight}`, paddingTop: 10 }}>
              <button onClick={() => setHistOpen(o => !o)}
                style={{ background: "none", border: "none", padding: "4px 0", cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: T.textMid, fontFamily: "inherit", display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ display: "inline-block", width: 12, transform: histOpen ? "none" : "rotate(-90deg)", transition: "transform .15s" }}>▼</span>
                {t("settings.perm_hist_title")}
              </button>
              {histOpen && (
                <div style={{ marginTop: 6, maxHeight: 320, overflowY: "auto" }}>
                  {hist.loading && <div style={{ fontSize: 12, color: T.textLight, padding: "6px 0" }}>{t("settings.perm_hist_loading")}</div>}
                  {!hist.loading && hist.error && <div style={{ fontSize: 12, color: T.red, padding: "6px 0" }}>{t("settings.perm_hist_load_fail")}</div>}
                  {!hist.loading && !hist.error && hist.rows.length === 0 && (
                    <div style={{ fontSize: 12, color: T.textLight, padding: "6px 0" }}>{t("settings.perm_hist_empty")}</div>
                  )}
                  {!hist.loading && hist.rows.map(h => (
                    <div key={h.id} style={{ padding: "7px 0", borderBottom: `1px solid ${T.borderLight}`, fontSize: 12, lineHeight: 1.55 }}>
                      {(h.changes || []).map((c, i) => (
                        <div key={i} style={{ color: T.text }}>
                          <span style={{ color: T.textLight }}>{auditTime(h.at)} · {h.by || t("settings.perm_hist_someone")} · </span>
                          <b>{permRowLabel(c.module)}</b>: {histChangeText(c)}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </SectionCard>
      )}

      {/* ── TAB: Mobile — phone par kis role ko kya dikhe ── */}
      {tab === "mobile" && isAllUsers && (
        <SectionCard title={t("settings.mlay_tab")} desc={t("settings.mlay_desc")}>
          <div style={{ background: T.blueSoft, borderRadius: 8, padding: "12px 14px", marginTop: 8, fontSize: 12.5, color: T.blue, display: "flex", gap: 8, alignItems: "center" }}>
            <IcShield size={15} color={T.blue} /> {t("settings.mlay_all_users")}
          </div>
        </SectionCard>
      )}
      {tab === "mobile" && !isAllUsers && (
        <MobileLayoutTab roleName={activeRole?.name} dbRole={dbRoleOf(selectedRole)}
          perms={permMatrix[selectedRole] || {}} coModules={coModules}
          isAdmin={selectedRole === "admin" || selectedRole === "super_admin"} isViewer={selectedRole === "viewer"} />
      )}

      {/* ── TAB: Users ── */}
      {tab === "users" && (
        <SectionCard title={isAllUsers ? "Users — All Users" : `Users — ${activeRole?.name || ""}`} desc={isAllUsers ? `${roleUsers.length} total users` : `${roleUsers.length} members in this role`}
          action={
            <button onClick={openCreateUser} style={{ padding: "8px 16px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
              <IcPlus size={15} color="white" /> Add User
            </button>
          }>
          {/* Khoj + tarteeb — 28 users me se kisi ek ko dhoondhna. */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "10px 0 12px", borderBottom: `1px solid ${T.borderLight}` }}>
            <input value={uSearch} onChange={e => setUSearch(e.target.value)} placeholder="Search name, phone or email..."
              style={{ flex: 1, minWidth: 180, padding: "8px 11px", borderRadius: 7, border: `1.5px solid ${uSearch ? T.blue : T.border}`, fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "inherit", background: uSearch ? T.blueSoft : T.card }} />
            {[["az", "A–Z"], ["proj", "Projects"]].map(([mode, label]) => (
              <button key={mode} onClick={() => setUSort(mode)}
                style={{ padding: "8px 12px", borderRadius: 7, cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: "inherit",
                         border: `1.5px solid ${uSort === mode ? T.blue : T.border}`,
                         background: uSort === mode ? T.blue : T.card,
                         color: uSort === mode ? "white" : T.textMid }}>{label}</button>
            ))}
            <button onClick={() => setUActiveOnly(v => !v)}
              style={{ padding: "8px 12px", borderRadius: 7, cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: "inherit",
                       border: `1.5px solid ${uActiveOnly ? T.green : T.border}`,
                       background: uActiveOnly ? T.greenSoft : T.card,
                       color: uActiveOnly ? T.green : T.textMid }}>Active only</button>
          </div>
          {usersDenied && (
            <div style={{ padding: "14px 16px", margin: "12px 0", borderRadius: 8, background: T.amberSoft, border: `1.5px solid ${T.amber}55`, fontSize: 13, color: T.text }}>
              Aapke role ko user list dekhne ki ijazat nahi hai. Ye <strong>Users & Roles</strong> permission se milti hai —
              admin us role ki us row me tick laga de. (Users yahan se gaye nahi hain, sirf dikh nahi rahe.)
            </div>
          )}
          {usersLoading && <div style={{ padding: "30px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>Loading...</div>}
          {!usersLoading && roleUsers.length === 0 && <div style={{ padding: "30px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>No users in this role yet</div>}
          {!usersLoading && roleUsers.length > 0 && visibleUsers.length === 0 && <div style={{ padding: "30px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>Koi user nahi mila</div>}
          {visibleUsers.map((u, i) => {
            const projIds = u.projects || [];
            const isOpen = openProjUser === u.id;
            return (
            <Fragment key={u.id}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: (isOpen || i < visibleUsers.length - 1) ? `1px solid ${T.borderLight}` : "none" }}>
              <div style={{ width: 38, height: 38, borderRadius: "50%", background: `linear-gradient(135deg, ${activeRole?.color || T.blue}, ${activeRole?.color || T.blue}88)`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, color: "white", flexShrink: 0 }}>
                {u.name.charAt(0)}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{u.name}</div>
                <div style={{ fontSize: 12, color: T.textLight, display: "flex", gap: 12 }}>
                  <span>{u.email}</span>
                  <span>{u.phone}</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                {/* Chip par click — kaunse project hain, wahi khul jaate hain */}
                <button onClick={() => setOpenProjUser(isOpen ? null : u.id)} disabled={!projIds.length}
                  style={{ padding: "3px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 600, fontFamily: "inherit",
                           border: `1px solid ${isOpen ? T.blue : "transparent"}`,
                           background: isOpen ? T.blueSoft : T.borderLight,
                           color: isOpen ? T.blue : T.textMid,
                           cursor: projIds.length ? "pointer" : "default" }}>
                  {projIds.length} projects{projIds.length ? (isOpen ? " ▴" : " ▾") : ""}
                </button>
                <Badge text={u.is_active===0?"Inactive":"Active"} color={u.is_active===0?T.amber:T.green} bg={u.is_active===0?T.amberSoft:T.greenSoft} />
                <button onClick={() => openEditUser(u)} style={{ background: T.borderLight, border: "none", cursor: "pointer", padding: 6, borderRadius: 6, display: "flex" }}>
                  <IcEdit size={14} color={T.textMid} />
                </button>
              </div>
            </div>
            {isOpen && (
              <div style={{ padding: "10px 0 12px 50px", borderBottom: i < visibleUsers.length - 1 ? `1px solid ${T.borderLight}` : "none" }}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {projIds.map(pid => (
                    <span key={pid} style={{ fontSize: 12, padding: "4px 10px", borderRadius: 6, background: T.card, border: `1px solid ${T.border}`, color: T.textMid }}>{projName(pid)}</span>
                  ))}
                </div>
                <button onClick={() => openEditUser(u)}
                  style={{ marginTop: 8, background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                  Project access badlo →
                </button>
              </div>
            )}
            </Fragment>
            );
          })}
        </SectionCard>
      )}

      {/* ── TAB: Project Access ── */}
      {tab === "projects" && (() => {
        // Ek hi bade grid ki jagah city/tender ke tukde. Har tukde me sirf
        // usi group ke project columns — isse chaudai aur lambai dono kam.
        const curOpen = openGroup !== null ? openGroup : (projectGroups[0]?.key ?? "");
        const renderUserRow = (u, roleColor, cols) => (
          <tr key={u.id} style={{ borderBottom: `1px solid ${T.borderLight}` }}>
            <td style={{ padding: "6px 8px", fontWeight: 600, color: T.text, position: "sticky", left: 0, background: T.card, zIndex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 26, height: 26, borderRadius: "50%", background: `linear-gradient(135deg, ${roleColor}, ${roleColor}88)`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "white", flexShrink: 0 }}>{u.name.charAt(0)}</div>
                <span style={{ fontSize: 12 }}>{u.name}</span>
              </div>
            </td>
            {cols.map(p => {
              const has = (u.projects||[]).includes(p.id);
              return (
                <td key={p.id} style={{ textAlign: "center", padding: "5px 2px" }}>
                  <button onClick={() => toggleAccess(u.id, p.id)}
                    style={{ width: 26, height: 26, borderRadius: 6, background: has ? T.greenSoft : T.borderLight, border: `1.5px solid ${has ? T.green + "55" : "transparent"}`, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", transition: "all 0.15s" }}>
                    {has && <IcCheck size={13} color={T.green} strokeWidth={2.5} />}
                  </button>
                </td>
              );
            })}
            {activeStores.length > 0 && <td style={{ width: 12, padding: 0 }} />}
            {activeStores.map(st => {
              const locked = storeLocked(u, st);
              const has = hasStore(u, st);
              return (
                <td key={"st" + st.id} style={{ textAlign: "center", padding: "5px 2px", background: STORE_UI.tint }}>
                  <button onClick={() => { if (!locked) toggleStore(u.id, st.id); }} title={locked ? storeLockTip(u, st) : undefined}
                    style={{ width: 26, height: 26, borderRadius: 6, background: has ? T.greenSoft : T.card, border: `1.5px solid ${has ? T.green + "55" : STORE_UI.line}`, cursor: locked ? "default" : "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", transition: "all 0.15s", position: "relative" }}>
                    {has && <IcCheck size={13} color={T.green} strokeWidth={2.5} />}
                    {locked && <span style={{ position: "absolute", right: -5, bottom: -5, background: T.card, borderRadius: 4, lineHeight: 0, padding: 1 }}><IcLock size={9} color={STORE_UI.head} strokeWidth={2.2} /></span>}
                  </button>
                </td>
              );
            })}
          </tr>
        );
        // "All Users" card => har role ka block; warna sirf selected role.
        const groups = isAllUsers
          ? roles.map(r => ({ role: r, list: users.filter(u => userInRole(u, r.id)) })).filter(g => g.list.length > 0)
          : [{ role: activeRole, list: roleUsers }];
        const totalShown = groups.reduce((n, g) => n + g.list.length, 0);
        const selStyle = (on) => ({ height: 34, padding: "0 9px", borderRadius: 7, border: `1.5px solid ${on ? T.blue : T.border}`, fontSize: 12, color: on ? T.blue : T.textMid, background: on ? T.blueSoft : T.card, outline: "none", cursor: "pointer", fontFamily: "inherit" });
        return (
        // SectionCard yahan se hata diya. Uska "Project Access Matrix" title
        // aur "Which user can access which project — <role>" wali line dono
        // pehle se upar likhi hain (tab ka naam + chuna hua role chip), aur
        // wo header akela ~70px kha raha tha. Save ka button filter patti ke
        // daayin kinare aa gaya — utna hi saamne, bina alag line ke.
        <div style={{ background: T.card, borderRadius: T.radius, border: `1px solid ${T.border}`, boxShadow: T.shadow, marginBottom: 20, padding: "4px 16px 16px" }}>

          {/* Filter + grouping + Save — sab ek hi patti me. */}
          <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", padding: "10px 0", borderBottom: `1px solid ${T.borderLight}` }}>
            <input value={pSearch} onChange={e => setPSearch(e.target.value)} placeholder="Search project..."
              style={{ flex: "1 1 150px", minWidth: 130, height: 34, padding: "0 11px", borderRadius: 7, border: `1.5px solid ${pSearch ? T.blue : T.border}`, fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "inherit", background: pSearch ? T.blueSoft : T.card }} />
            <PickSelect value={pCity} onChange={e => setPCity(e.target.value)} style={selStyle(pCity !== "All")}>
              <option value="All">All cities</option>
              {cityOpts.map(c => <option key={c} value={c}>{c}</option>)}
            </PickSelect>
            <PickSelect value={pTender} onChange={e => setPTender(e.target.value)} style={selStyle(pTender !== "All")}>
              <option value="All">All tenders</option>
              {tenderOpts.map(tn => <option key={tn} value={tn}>{tn}</option>)}
            </PickSelect>
            <span style={{ width: 1, height: 20, background: T.borderLight, flexShrink: 0 }} />
            <span style={{ fontSize: 11.5, color: T.textLight, fontWeight: 600 }}>Group by</span>
            {/* "Koi nahi" ka matlab tha "grouping mat karo" — par padhne wale ko
                ye nahi dikhta ki isse SAARE project ek saath aa jaate hain.
                Isliye ab wahi option "All" hai. */}
            {[["city", "City"], ["tender", "Tender"], ["none", "All"]].map(([mode, label]) => (
              <button key={mode} onClick={() => { setGroupBy(mode); setOpenGroup(null); }}
                style={{ height: 34, padding: "0 11px", borderRadius: 7, cursor: "pointer", fontSize: 11.5, fontWeight: 600, fontFamily: "inherit",
                         border: `1.5px solid ${groupBy === mode ? T.blue : T.border}`,
                         background: groupBy === mode ? T.blue : T.card,
                         color: groupBy === mode ? "white" : T.textMid }}>{label}</button>
            ))}
            <span style={{ marginLeft: "auto", fontSize: 11.5, color: T.textLight, whiteSpace: "nowrap" }}>
              {filteredProjects.length} of {allProjects.length} projects{activeStores.length ? ` · ${activeStores.length} store` : ""}
            </span>
            <SaveBtn label={accessSaving ? "Saving..." : (dirtyUsers.size ? `Save Access (${dirtyUsers.size})` : "Save Access")} onClick={saveProjectAccess} />
          </div>

          {filteredProjects.length === 0 && <div style={{ padding: "30px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>Koi project nahi mila</div>}

          {projectGroups.map(g => {
            // Ek hi group bacha ho (sab project ek hi city ke, ya filter ne ek
            // hi chhoda) to uska header sirf jagah khata hai — ginti to upar
            // "N of M projects" me likhi hi hai. Aisi soorat me seedha khol do.
            const oneGroup = groupBy === "none" || projectGroups.length === 1;
            const isOpen = oneGroup ? true : curOpen === g.key;
            return (
              <div key={g.key} style={{ marginTop: oneGroup ? 4 : 8 }}>
                {!oneGroup && (
                  <button onClick={() => setOpenGroup(isOpen ? "" : g.key)}
                    style={{ width: "100%", textAlign: "left", padding: "9px 12px", borderRadius: isOpen ? "8px 8px 0 0" : 8, cursor: "pointer", fontFamily: "inherit",
                             border: `1.5px solid ${isOpen ? T.blue : T.border}`,
                             background: isOpen ? T.blueSoft : T.card,
                             color: isOpen ? T.blue : T.text, fontSize: 12, fontWeight: 700, letterSpacing: 0.3 }}>
                    {isOpen ? "▾" : "▸"} {g.label} <span style={{ fontWeight: 500, color: T.textLight }}>· {g.list.length} project</span>
                  </button>
                )}
                {isOpen && (() => {
                  const tallHead = g.list.length > 6;   // khada naam sirf bhare hue matrix me
                  return (
                  <div style={{ overflowX: "auto", border: oneGroup ? "none" : `1.5px solid ${T.blue}`, borderTop: "none", borderRadius: "0 0 8px 8px", padding: oneGroup ? 0 : "0 8px 8px" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                      <thead>
                        {activeStores.length > 0 && (
                          <tr>
                            <th colSpan={1 + g.list.length} style={{ padding: 0, border: "none" }} />
                            <th style={{ width: 12, padding: 0, border: "none" }} />
                            <th colSpan={activeStores.length} style={{ textAlign: "left", padding: "6px 8px 2px", background: STORE_UI.tint, borderRadius: "8px 8px 0 0", fontSize: 10.5, fontWeight: 700, color: STORE_UI.head, letterSpacing: 0.5, textTransform: "uppercase" }}>
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><IcStore size={13} color={STORE_UI.head} /> Store</span>
                            </th>
                          </tr>
                        )}
                        <tr>
                          <th style={{ textAlign: "left", padding: "8px", fontSize: 11, fontWeight: 700, color: T.textLight, borderBottom: `2px solid ${T.border}`, minWidth: 140, position: "sticky", left: 0, background: T.card, zIndex: 1 }}>User / Project</th>
                          {/* Naam khada (vertical) sirf tab jab project zyada hon.
                              Khada naam 86px lamba header banata hai; 6 ya usse kam
                              project me utni jagah lene ka koi matlab nahi, aur
                              sidha naam padhna bhi aasan hai. */}
                          {g.list.map(p => (
                            <th key={p.id} style={{ textAlign: "center", padding: "8px 2px", borderBottom: `2px solid ${T.border}`, minWidth: tallHead ? 48 : 96 }}>
                              {/* Project ke naam par click — us project ka apna panel */}
                              <button onClick={() => { setProjPanel(p); setPanelSearch(""); }} title={`${p.name} — kaun-kaun hai`}
                                style={tallHead
                                  ? { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 10, fontWeight: 600, color: T.blue, writingMode: "vertical-rl", transform: "rotate(180deg)", height: 86, fontFamily: "inherit" }
                                  : { background: "none", border: "none", padding: "0 4px", cursor: "pointer", fontSize: 11, fontWeight: 600, color: T.blue, fontFamily: "inherit", lineHeight: "14px", maxWidth: 110, whiteSpace: "normal" }}>
                                {p.name.length > 20 ? p.name.substring(0, 20) + ".." : p.name}
                              </button>
                            </th>
                          ))}
                          {activeStores.length > 0 && <th style={{ width: 12, padding: 0, borderBottom: `2px solid ${T.border}` }} />}
                          {activeStores.map(st => (
                            <th key={"st" + st.id} style={{ textAlign: "center", padding: "8px 2px", borderBottom: `2px solid ${STORE_UI.line}`, minWidth: tallHead ? 48 : 96, background: STORE_UI.tint }}>
                              <button onClick={() => { setProjPanel({ ...st, kind: "store" }); setPanelSearch(""); }} title={`${st.name} — kaun-kaun hai`}
                                style={tallHead
                                  ? { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 10, fontWeight: 600, color: STORE_UI.head, writingMode: "vertical-rl", transform: "rotate(180deg)", height: 86, fontFamily: "inherit" }
                                  : { background: "none", border: "none", padding: "0 4px", cursor: "pointer", fontSize: 11, fontWeight: 600, color: STORE_UI.head, fontFamily: "inherit", lineHeight: "14px", maxWidth: 110, whiteSpace: "normal" }}>
                                {st.name.length > 20 ? st.name.substring(0, 20) + ".." : st.name}
                              </button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {groups.map(gr => {
                          const rc = gr.role?.color || T.blue;
                          return (
                            <Fragment key={gr.role?.id || "grp"}>
                              <tr>
                                <td colSpan={1 + g.list.length + (activeStores.length ? activeStores.length + 1 : 0)} style={{ padding: "6px 10px", background: (gr.role?.colorBg || T.blueSoft), borderBottom: `1.5px solid ${T.border}`, position: "sticky", left: 0 }}>
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 11, fontWeight: 700, color: rc, textTransform: "uppercase", letterSpacing: 0.4 }}>
                                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: rc }} />
                                    {gr.role?.name || "Role"} — {gr.list.length} {gr.list.length === 1 ? "user" : "users"}
                                  </span>
                                </td>
                              </tr>
                              {gr.list.map(u => renderUserRow(u, rc, g.list))}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  );
                })()}
              </div>
            );
          })}
          {totalShown === 0 && <div style={{ padding: "30px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>No users found</div>}
        </div>
        );
      })()}

      {/* ── Panel: ek project ke log ── */}
      {/* Poore matrix me ghoomne ke bajaye ek project ka pura list ek jagah:
          role ke hisaab se, khoj ke saath, aur har role par "sab chuno". */}
      <Modal open={!!projPanel} onClose={() => { setProjPanel(null); setPanelSearch(""); }}
        title={projPanel?.name || ""}
        desc={projPanel?.kind === "store"
          ? "Store — is store ke log"
          : ([projPanel?.city, projPanel?.tender && `Tender ${projPanel.tender}`].filter(Boolean).join(" · ") || "Is project ke log")}
        width={520}>
        {projPanel && (() => {
          const q = panelSearch.trim().toLowerCase();
          // Ek hi panel project aur store dono ke liye; store me admin/incharge
          // ka tick badla nahi ja sakta.
          const isStore = projPanel.kind === "store";
          const hasAccess = u => isStore ? hasStore(u, projPanel) : (u.projects || []).includes(projPanel.id);
          const isLocked = u => isStore && storeLocked(u, projPanel);
          const flip = (u) => { if (isLocked(u)) return; isStore ? toggleStore(u.id, projPanel.id) : toggleAccess(u.id, projPanel.id); };
          const total = users.filter(hasAccess).length;
          const roleGroups = roles
            .map(r => ({ role: r, list: users.filter(u => userInRole(u, r.id) && (!q || String(u.name || "").toLowerCase().includes(q))) }))
            .filter(g => g.list.length > 0);
          return (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <Badge text={`${total} users have access`} color={T.blue} bg={T.blueSoft} />
                {dirtyUsers.size > 0 && <Badge text={`${dirtyUsers.size} unsaved`} color={T.amber} bg={T.amberSoft} />}
              </div>
              <input value={panelSearch} onChange={e => setPanelSearch(e.target.value)} placeholder="Search user..."
                style={{ width: "100%", padding: "8px 11px", borderRadius: 7, border: `1.5px solid ${panelSearch ? T.blue : T.border}`, fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "inherit", marginBottom: 12, background: panelSearch ? T.blueSoft : T.card }} />
              {roleGroups.length === 0 && <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>Koi user nahi mila</div>}
              {roleGroups.map(g => {
                // Taale wale (store ka admin/incharge) "sab chuno" me nahi ginte.
                const free = g.list.filter(u => !isLocked(u));
                const allOn = free.length ? free.every(hasAccess) : true;
                return (
                  <div key={g.role.id} style={{ marginBottom: 14 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: `1px solid ${T.borderLight}` }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: g.role.color }} />
                      <span style={{ fontSize: 11, fontWeight: 700, color: g.role.color, textTransform: "uppercase", letterSpacing: 0.4, flex: 1 }}>{g.role.name}</span>
                      {free.length > 0 && <button onClick={() => free.forEach(u => { if (hasAccess(u) === allOn) flip(u); })}
                        style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                        {allOn ? "sab hatao" : "sab chuno"}
                      </button>}
                    </div>
                    {g.list.map(u => {
                      const on = hasAccess(u);
                      return (
                        <button key={u.id} onClick={() => flip(u)} title={isLocked(u) ? storeLockTip(u, projPanel) : undefined}
                          style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "8px 0", background: "none", border: "none", borderBottom: `1px solid ${T.borderLight}`, cursor: isLocked(u) ? "default" : "pointer", textAlign: "left", fontFamily: "inherit" }}>
                          <span style={{ width: 22, height: 22, borderRadius: 6, flexShrink: 0, background: on ? T.greenSoft : T.borderLight, border: `1.5px solid ${on ? T.green + "55" : "transparent"}`, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                            {on && <IcCheck size={12} color={T.green} strokeWidth={2.5} />}
                          </span>
                          <span style={{ fontSize: 13, color: on ? T.text : T.textMid, flex: 1 }}>{u.name}</span>
                          {isLocked(u) && <IcLock size={12} color={STORE_UI.head} />}
                          <span style={{ fontSize: 11, color: T.textLight }}>{isStore ? `${activeStores.filter(st => hasStore(u, st)).length} store` : `${(u.projects || []).length} projects`}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6, paddingTop: 14, paddingBottom: 4, borderTop: `1px solid ${T.borderLight}`, position: "sticky", bottom: -20, background: T.card }}>
                <button onClick={() => { setProjPanel(null); setPanelSearch(""); }}
                  style={{ padding: "9px 18px", borderRadius: 8, border: `1.5px solid ${T.border}`, background: T.card, fontSize: 13, fontWeight: 600, color: T.textMid, cursor: "pointer", fontFamily: "inherit" }}>Band karo</button>
                <SaveBtn label={accessSaving ? "Saving..." : (dirtyUsers.size ? `Save Access (${dirtyUsers.size})` : "Save Access")} onClick={saveProjectAccess} />
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ── Modal: Create / Edit Role ── */}
      <Modal open={showRoleModal} onClose={() => setShowRoleModal(false)} title={editingRole ? "Edit Role" : "Create Custom Role"} desc="Define role name, description, and color" width={480}>
        <FormField label="Role Name" value={roleForm.name} onChange={v => setRoleForm(p => ({ ...p, name: v }))} placeholder="e.g. Site Engineer" disabled={!!(editingRole && editingRole.isSystem)} />
        <div style={{ height: 14 }} />
        <FormField label="Description" value={roleForm.desc} onChange={v => setRoleForm(p => ({ ...p, desc: v }))} placeholder="What can this role do?" />
        <div style={{ height: 16 }} />
        {!editingRole && (
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, display: "block", marginBottom: 6 }}>{t("settings.role_preset_label")}</label>
            <PickSelect value={roleForm.preset || ""} onChange={e => setRoleForm(p => ({ ...p, preset: e.target.value }))}
              style={{ width: "100%", padding: "9px 12px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`, fontSize: 13, color: T.text, background: "white", fontFamily: "inherit" }}>
              <option value="">{t("settings.role_preset_none")}</option>
              <option value="store_keeper">{t("settings.role_preset_store_keeper")}</option>
            </PickSelect>
            {roleForm.preset && <div style={{ fontSize: 11, color: T.textLight, marginTop: 4 }}>{t("settings.role_preset_hint")}</div>}
          </div>
        )}
        <div>
          <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, display: "block", marginBottom: 8 }}>Role Color</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {roleColors.map(c => (
              <button key={c} onClick={() => setRoleForm(p => ({ ...p, color: c }))}
                style={{ width: 32, height: 32, borderRadius: 8, background: c, border: roleForm.color === c ? "3px solid #111" : "3px solid transparent", cursor: "pointer", transition: "all 0.15s" }} />
            ))}
          </div>
        </div>
        <div style={{ height: 20 }} />
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", alignItems: "center" }}>
          {editingRole && !editingRole.isSystem && (
            <button onClick={deleteRole} disabled={roleSaving}
              style={{ marginRight: "auto", padding: "10px 16px", borderRadius: 8, border: "1.5px solid #FECACA", background: "#FEF2F2", fontSize: 13, fontWeight: 600, color: "#DC2626", cursor: "pointer" }}>
              Delete Role
            </button>
          )}
          {editingRole && editingRole.isSystem && (
            <span style={{ marginRight: "auto", fontSize: 11, color: T.textLight }}>System role — naam change nahi hota</span>
          )}
          <button onClick={() => setShowRoleModal(false)} style={{ padding: "10px 20px", borderRadius: 8, border: `1.5px solid ${T.border}`, background: "white", fontSize: 13, fontWeight: 600, color: T.textMid, cursor: "pointer" }}>Cancel</button>
          <button onClick={saveRole} disabled={roleSaving} style={{ padding: "10px 24px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: roleSaving ? "wait" : "pointer", opacity: roleSaving ? .7 : 1 }}>
            {roleSaving ? "Saving..." : editingRole ? "Update Role" : "Create Role"}
          </button>
        </div>
      </Modal>

      {/* ── Modal: Create / Edit User ── */}
      <Modal open={showUserModal} onClose={() => setShowUserModal(false)} title={editingUser ? "Edit User" : "Add New User"} desc="User details and project access" width={600}>
        {/* ── Reverse-flow: search & link existing staff ── */}
        {!editingUser && (
          <div style={{ background: T.tealSoft || "#F0FDFA", border: `1px solid ${(T.teal||"#0D9488")}33`, borderRadius: 10, padding: "12px 14px", marginBottom: 16 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: T.teal || "#0D9488", marginBottom: 4 }}>
              🔍 Existing staff se add karein? (optional)
            </div>
            {linkedParty ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, background: "white", border: `1.5px solid ${(T.teal||"#0D9488")}`, borderRadius: 8, padding: "8px 12px", marginTop: 6 }}>
                <div style={{ flex: 1, fontSize: 12.5 }}>
                  <b>Linking to existing staff: {linkedParty.name}</b>
                  {linkedParty.designation ? <span style={{ color: T.textMid }}> — {linkedParty.designation}</span> : null}
                </div>
                <button onClick={clearLinkedStaff}
                  style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16, color: T.textMid, lineHeight: 1, padding: 2 }}>×</button>
              </div>
            ) : (
              <>
                <input value={staffSearch} onChange={e => setStaffSearch(e.target.value)}
                  placeholder="Search by name or designation..."
                  style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: `1.5px solid ${T.border}`, fontSize: 13, boxSizing: "border-box", outline: "none", marginTop: 6 }} />
                {staffResults.length > 0 && (
                  <div style={{ marginTop: 6, background: "white", border: `1px solid ${T.border}`, borderRadius: 8, maxHeight: 160, overflowY: "auto" }}>
                    {staffResults.map(p => (
                      <div key={p.id} onClick={() => selectStaffToLink(p)}
                        style={{ padding: "8px 12px", cursor: "pointer", borderBottom: `1px solid ${T.borderLight}`, fontSize: 12.5 }}
                        onMouseEnter={e => e.currentTarget.style.background = T.borderLight}
                        onMouseLeave={e => e.currentTarget.style.background = "white"}>
                        <b>{p.name}</b>{p.designation ? <span style={{ color: T.textMid }}> — {p.designation}</span> : null}
                        <div style={{ fontSize: 10.5, color: T.textLight, marginTop: 1 }}>
                          {p.staff_subtype === "wages" ? "Daily wages" : "Office staff"} · Not linked yet
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ fontSize: 10.5, color: T.textMid, marginTop: 6 }}>
                  Agar staff Library ya Payroll me already add hai, search karke link kar dein — duplicate nahi hoga.
                </div>
              </>
            )}
          </div>
        )}
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <FormField label="Full Name *" value={userForm.name} onChange={v => setUserForm(p => ({ ...p, name: v }))} placeholder="Full name" half disabled={!!linkedParty} />
          <FormField label="Mobile Number *" value={userForm.phone} onChange={v => setUserForm(p => ({ ...p, phone: v }))} placeholder="10-digit mobile" half />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <FormField label="Email (optional)" value={userForm.email} onChange={v => setUserForm(p => ({ ...p, email: v }))} placeholder="email@company.com — optional" half />
          <FormSelect label="Role" value={userForm.role} onChange={v => setUserForm(p => ({ ...p, role: v }))} options={roles.map(r => ({ value: r.id, label: r.name }))} half />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <DesignationField value={userForm.designation||""} onChange={v => setUserForm(p => ({ ...p, designation: v }))} disabled={!!linkedParty} />
          {!editingUser && <FormField label="Password" value={userForm.password||""} onChange={v => setUserForm(p => ({ ...p, password: v }))} placeholder="Default: Welcome@123" half />}
        </div>

        {/* Status toggle — edit mode only */}
        {editingUser && (
          <div style={{ marginBottom: 16, padding: "12px 14px", borderRadius: 8, border: `1.5px solid ${T.border}`, background: T.bgSoft || "#F8FAFC" }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, display: "block", marginBottom: 8 }}>User Status</label>
            <div style={{ display: "flex", gap: 8 }}>
              {["Active", "Inactive"].map(s => {
                const sel = (userForm.status || "Active") === s;
                const on = s === "Active";
                const accent = on ? T.green : T.red;
                const accentSoft = on ? T.greenSoft : (T.redSoft || "#FEE2E2");
                return (
                  <button key={s} type="button" onClick={() => setUserForm(p => ({ ...p, status: s }))}
                    style={{ flex: 1, padding: "9px 12px", borderRadius: 7, border: `1.5px solid ${sel ? accent : T.border}`, background: sel ? accentSoft : "white", fontSize: 12.5, fontWeight: 600, color: sel ? accent : T.textMid, cursor: "pointer", transition: "all 0.15s" }}>
                    {s === "Active" ? "Active" : "Inactive"}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 11, color: T.textLight, marginTop: 8 }}>
              Inactive user login nahi kar sakta. Active karne par staff wallet party bhi auto-restore ho jayegi.
            </div>
          </div>
        )}

        {/* Project access */}
        <div style={{ marginTop: 8 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, display: "block", marginBottom: 10 }}>Project Access</label>
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            <button onClick={() => setUserForm(p => ({ ...p, projects: allProjects.map(pr => pr.id) }))}
              style={{ padding: "5px 12px", borderRadius: 6, border: `1.5px solid ${T.blue}`, background: T.blueSoft, fontSize: 11, fontWeight: 600, color: T.blue, cursor: "pointer" }}>Select All</button>
            <button onClick={() => setUserForm(p => ({ ...p, projects: [] }))}
              style={{ padding: "5px 12px", borderRadius: 6, border: `1.5px solid ${T.border}`, background: "white", fontSize: 11, fontWeight: 600, color: T.textMid, cursor: "pointer" }}>Clear All</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {allProjects.map(p => {
              const sel = userForm.projects.includes(p.id);
              return (
                <button key={p.id} onClick={() => toggleUserProject(p.id)}
                  style={{ padding: "10px 12px", borderRadius: 8, border: `1.5px solid ${sel ? T.green : T.border}`, background: sel ? T.greenSoft : "white", cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 10, transition: "all 0.15s" }}>
                  <div style={{ width: 20, height: 20, borderRadius: 5, background: sel ? T.green : T.borderLight, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    {sel && <IcCheck size={12} color="white" strokeWidth={3} />}
                  </div>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: T.text }}>{p.name.length > 28 ? p.name.substring(0, 28) + ".." : p.name}</div>
                    <div style={{ fontSize: 11, color: T.textLight }}>{p.city} — {p.status}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Store access — project se alag, halki zameen par */}
        {allStores && activeStores.length > 0 && (
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${T.borderLight}` }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: STORE_UI.head, display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
              <IcStore size={14} color={STORE_UI.head} /> Store Access
            </label>
            {isAdminUser(userForm) ? (
              <div style={{ fontSize: 12, color: T.textMid, background: STORE_UI.tint, border: `1px solid ${STORE_UI.line}`, borderRadius: 8, padding: "10px 12px" }}>
                Admin ko saare store apne aap milte hain.
              </div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                  <button onClick={() => setUserForm(p => ({ ...p, warehouses: activeStores.map(st => st.id) }))}
                    style={{ padding: "5px 12px", borderRadius: 6, border: `1.5px solid ${T.blue}`, background: T.blueSoft, fontSize: 11, fontWeight: 600, color: T.blue, cursor: "pointer" }}>Select All</button>
                  <button onClick={() => setUserForm(p => ({ ...p, warehouses: [] }))}
                    style={{ padding: "5px 12px", borderRadius: 6, border: `1.5px solid ${T.border}`, background: "white", fontSize: 11, fontWeight: 600, color: T.textMid, cursor: "pointer" }}>Clear All</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {activeStores.map(st => {
                    const incharge = isStoreIncharge(st, editingUser);
                    const sel = incharge || (userForm.warehouses || []).includes(st.id);
                    return (
                      <button key={st.id} onClick={() => { if (!incharge) toggleUserStore(st.id); }} title={incharge ? "Store incharge — is store ka access hamesha rehta hai" : undefined}
                        style={{ padding: "10px 12px", borderRadius: 8, border: `1.5px solid ${sel ? T.green : STORE_UI.line}`, background: sel ? T.greenSoft : STORE_UI.tint, cursor: incharge ? "default" : "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 10, transition: "all 0.15s" }}>
                        <div style={{ width: 20, height: 20, borderRadius: 5, background: sel ? T.green : T.card, border: sel ? "none" : `1px solid ${STORE_UI.line}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          {sel && <IcCheck size={12} color="white" strokeWidth={3} />}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: T.text }}>{st.name.length > 28 ? st.name.substring(0, 28) + ".." : st.name}</div>
                          <div style={{ fontSize: 11, color: T.textLight }}>{incharge ? "Incharge — hamesha" : "Store"}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        <div style={{ height: 20 }} />
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={() => setShowUserModal(false)} style={{ padding: "10px 20px", borderRadius: 8, border: `1.5px solid ${T.border}`, background: "white", fontSize: 13, fontWeight: 600, color: T.textMid, cursor: "pointer" }}>Cancel</button>
          <button onClick={saveUser} style={{ padding: "10px 24px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer" }}>
            {userSaving ? "Saving..." : editingUser ? "Update User" : "Add User"}
          </button>
        </div>
      </Modal>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// MULTI-LEVEL APPROVAL — Expanded with all 12 transaction types + edit/create
// ═══════════════════════════════════════════════════════════════════════
// Khoj (settings/searchIndex.js) bhi yahi naam aur heading padhti hai.
const APPROVAL_DEFAULTS = [
  { id: 0,  module: "Design Approval",       cat: "DESIGN",       enabled: true,  levels: [{ role: "Project Manager", limit: null }] },
  { id: 0,  module: "Material Request",      cat: "PROCUREMENT",  enabled: true,  levels: [{ role: "Project Manager", limit: 100000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Purchase Order (PO)",    cat: "PROCUREMENT",  enabled: true,  levels: [{ role: "Accountant", limit: 50000 }, { role: "Project Manager", limit: 100000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "RFQ",                    cat: "PROCUREMENT",  enabled: true,  levels: [{ role: "Project Manager", limit: 100000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Material Purchase",      cat: "PROCUREMENT",  enabled: true,  levels: [{ role: "Site Supervisor", limit: 30000 }, { role: "Project Manager", limit: null }] },
  { id: 0,  module: "GRN (Goods Received)",   cat: "PROCUREMENT",  enabled: true,  levels: [{ role: "Site Supervisor", limit: null }] },
  { id: 0,  module: "Material Site Transfer", cat: "WAREHOUSE",    enabled: true,  levels: [{ role: "Project Manager", limit: null }] },
  { id: 0,  module: "Material Issue",         cat: "WAREHOUSE",    enabled: true,  levels: [{ role: "Project Manager", limit: null }] },
  { id: 0,  module: "Site Expense",           cat: "FINANCE",      enabled: true,  levels: [{ role: "Site Supervisor", limit: 25000 }, { role: "Project Manager", limit: 100000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Subcontractor Bill",     cat: "FINANCE",      enabled: true,  levels: [{ role: "Project Manager", limit: 300000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Subcon WO Amendment",    cat: "FINANCE",      enabled: true,  levels: [{ role: "Project Manager", limit: null }, { role: "Admin", limit: null }] },
  { id: 0,  module: "RA Bill",                cat: "FINANCE",      enabled: true,  levels: [{ role: "Project Manager", limit: 500000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Customer Invoice",       cat: "FINANCE",      enabled: true,  levels: [{ role: "Accountant", limit: 500000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Retention Release",      cat: "FINANCE",      enabled: true,  levels: [{ role: "Accountant", limit: 100000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Detention Charges",      cat: "FINANCE",      enabled: false, levels: [{ role: "Project Manager", limit: null }] },
  { id: 0,  module: "Payment Entry",               cat: "PAYMENTS",  enabled: true,  levels: [{ role: "Accountant", limit: 100000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Payment Request",             cat: "PAYMENTS",  enabled: true,  levels: [{ role: "Project Manager", limit: 200000 }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Customer Estimate Amendment", cat: "FINANCE",   enabled: true,  levels: [{ role: "Project Manager", limit: null }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Labour Rate Change",          cat: "HR",        enabled: true,  levels: [{ role: "Project Manager", limit: null }, { role: "Admin", limit: null }] },
  { id: 0,  module: "Salary Edit",                 cat: "HR",        enabled: true,  levels: [{ role: "Admin", limit: null }] },
  // DPR ka approval-hierarchy (28 Sep 2026). Default BAND: jab tak admin yahan
  // chalu na kare, DPR pehle jaisi seedhe "Site / DPR" ke approve wale se
  // approve hoti hai. Chalu karne par supervisor ke "Bhej do" ke baad level-wise
  // approve — approver ko ye DPR apne DPR tab me dikhti hai (Approvals inbox me nahi).
  { id: 0,  module: "DPR",                         cat: "SITE",      enabled: false, levels: [{ role: "Project Manager", limit: null }] },
  // Task hatane ki manzoori (14 Oct 2026). Default BAND: jab tak admin
  // yahan chalu na kare, jis task par qty / bill / maal / payment ka asar
  // hai use sirf admin/PM hi archive kar sakte hain (seedhe, bina request
  // ke). Chalu karne par wahi kaam ek approval request banta hai, aur
  // manzoori milne par task archive hota hai.
  { id: 0,  module: "Task Delete",                 cat: "SITE",      enabled: false, levels: [{ role: "Admin", limit: null }] },
  // Bank statement se entry (16 Oct 2026) — HAMESHA approval se: band karne par bhi
  // server chalu kar deta hai, aur daalne wala approver ho tab bhi pending.
  { id: 0,  module: "Bank Statement Import",       cat: "FINANCE",   enabled: true,  levels: [{ role: "Admin", limit: null }] },
  { id: 0,  module: "Bank Statement Change",       cat: "FINANCE",   enabled: true,  levels: [{ role: "Admin", limit: null }] },
  { id: 0,  module: "Company Expense",             cat: "FINANCE",   enabled: true,  levels: [{ role: "Admin", limit: null }] },
  { id: 0,  module: "Fuel Entry Delete",           cat: "FINANCE",   enabled: true,  levels: [{ role: "Admin", limit: null }] },
  // Entry Edit (26 Nov 2026): banane wala apni entry company ke samay (Other
  // Settings → "Entry edit") ke baad badle to ye manzoori. Band karne par bhi
  // server chalu kar deta hai — samay ke baad bina manzoori badlav nahi.
  { id: 0,  module: "Entry Edit",                  cat: "SITE",      enabled: true,  levels: [{ role: "Admin", limit: null }] },
];
const APPROVAL_CATS = ["SITE", "DESIGN", "PROCUREMENT", "WAREHOUSE", "FINANCE", "PAYMENTS", "HR"];
const approvalCatTitle = (cat) => cat.charAt(0) + cat.slice(1).toLowerCase() + " Approvals";

function ApprovalSettings() {
  // Role options: value = slug (matches req.user.role), label = display name.
  // (PLT-13) Pehle sirf ye 4 jami hui option thi aur "Site Supervisor" ka value
  // "site_supervisor" tha — users.role "supervisor" hai, to wo level kabhi kisi
  // supervisor ko nahi dikhta (chupchaap Admin par jaata). Ab system role sahi
  // slug se, aur company ke custom role (Settings → Roles & Access) bhi.
  const SYSTEM_ROLE_OPTIONS = [
    { value: "supervisor",       get label() { return t("settings.wallet_limits_role_supervisor"); } },
    { value: "project_manager",  get label() { return t("settings.wallet_limits_role_pm"); } },
    { value: "accountant",       get label() { return t("settings.wallet_limits_role_accountant"); } },
    { value: "admin",            get label() { return t("settings.wallet_limits_role_admin"); } },
  ];
  const [customRoleOptions, setCustomRoleOptions] = useState([]);
  const ROLE_OPTIONS = [...SYSTEM_ROLE_OPTIONS, ...customRoleOptions];
  // Purana save hua "site_supervisor" bhi naam se dikhe (server use supervisor maanta hai).
  const roleLabel = (v) => ROLE_OPTIONS.find(r => r.value === v)?.label
    || (v === "site_supervisor" ? t("settings.wallet_limits_role_supervisor") : v);

  const [approvals, setApprovals] = useState(APPROVAL_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  // "ok" | "warn" | "err" — drives the message colour. Was inferred from the
  // text (`saveMsg.includes("Failed")`), which cannot express a partial save.
  const [saveTone, setSaveTone] = useState("ok");

  const [showEditModal, setShowEditModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [editLevels, setEditLevels] = useState([]);
  // Company switch: auto-approve the requester's own approval level
  const [autoApproveSelf, setAutoApproveSelf] = useState(false);
  // Company switch (5 Oct 2026): "Apna banaya khud approve kar sake" — default band
  const [allowSelf, setAllowSelf] = useState(false);

  // Load from API on mount
  useEffect(() => {
    (async () => {
      try {
        api.get("/approvals/settings").then(r => {
          if (r.success && r.data) { setAutoApproveSelf(!!r.data.auto_approve_self); setAllowSelf(!!r.data.allow_self_approval); }
        }).catch(() => {});
        // Custom roles (RATNA: Head Engineer, Site Engineer, Store Keeper …) —
        // slug wahi jo server users.role me rakhta hai (routes/settings.js roleSlug).
        api.get("/settings/roles").then(r => {
          if (!r.success || !Array.isArray(r.data)) return;
          const slugOf = (n) => String(n || "").toLowerCase().trim().replace(/[\s&]+/g, "_").replace(/_+/g, "_");
          const SYSTEM = ["admin", "super_admin", "project_manager", "supervisor", "site_supervisor", "accountant", "viewer", "staff", "client"];
          setCustomRoleOptions(r.data
            .filter(x => x && x.name && !SYSTEM.includes(slugOf(x.name)))
            .map(x => ({ value: slugOf(x.name), label: x.name })));
        }).catch(() => {});
        const res = await api.get("/approvals/workflows");
        if (res.success && res.data && res.data.length > 0) {
          const mapped = res.data.map(wf => ({
            id: wf.id,
            module: wf.module,
            cat: wf.category,
            enabled: !!wf.enabled,
            escalation_hours: wf.escalation_hours || 24,
            notify_channel: wf.notify_channel || "all",
            levels: (wf.levels || []).map(lv => {
              // New: allowed_roles JSON array; legacy: single role string
              let roles = [];
              if (lv.allowed_roles) {
                try { roles = typeof lv.allowed_roles === "string" ? JSON.parse(lv.allowed_roles) : lv.allowed_roles; } catch(_){}
              }
              if (!roles.length && lv.role) roles = [lv.role];
              // Preserve 0 distinctly (mandatory checkpoint) — only null/"" = Unlimited.
              // `amount_limit ? ... : null` would collapse 0 → null and wipe dual-control on save.
              return { roles, limit: (lv.amount_limit === null || lv.amount_limit === undefined || lv.amount_limit === "") ? null : Number(lv.amount_limit) };
            }),
          }));
          // Merge: keep API data, add any DEFAULTS not in API
          const apiModules = new Set(mapped.map(m => m.module));
          const merged = [...mapped, ...APPROVAL_DEFAULTS.filter(d => !apiModules.has(d.module))];
          setApprovals(merged);
        }
      } catch (e) { console.error("Load approval workflows:", e); }
      setLoading(false);
    })();
  }, []);

  // Save to API
  const saveAll = async () => {
    setSaving(true); setSaveMsg(""); setSaveTone("ok");
    // Mirrors saveTone in a local, because the auto-clear decision at the end
    // of this function runs before React has committed the state update.
    let tone = "ok";
    try {
      const payload = approvals.map(a => ({
        id: a.id > 0 ? a.id : undefined,
        module: a.module,
        category: a.cat,
        enabled: a.enabled,
        escalation_hours: a.escalation_hours || 24,
        notify_channel: a.notify_channel || "all",
        levels: a.levels,
      }));
      const res = await api.put("/approvals/workflows", { workflows: payload });
      if (res.success) {
        // A 200 does NOT mean every workflow landed. The API skips ids that
        // don't belong to this company (stale ids kept across a company switch)
        // and reports them in `skipped` — announcing "Saved successfully!" there
        // left the admin believing a chain was updated when nothing was written.
        // An ABSENT `res.data` is not "saved 0" — `Number(undefined || 0)` would
        // collapse the two and report a false failure. Unknown counts stay green.
        const counts = res.data || {};
        const saved = typeof counts.saved === "number" ? counts.saved : null;
        const skipped = typeof counts.skipped === "number" ? counts.skipped : 0;
        if (payload.length > 0 && saved === 0) {
          tone = "err"; setSaveMsg("Kuch save nahi hua — page refresh karke dobara try karein");
        } else if (skipped > 0) {
          tone = "warn"; setSaveMsg(`${saved} save hue, ${skipped} nahi — page refresh karke dobara try karein`);
        } else {
          setSaveMsg("Saved successfully!");
        }
        setSaveTone(tone);
        // Reload to get IDs
        const r2 = await api.get("/approvals/workflows");
        if (r2.success && r2.data) {
          const mapped = r2.data.map(wf => ({
            id: wf.id, module: wf.module, cat: wf.category, enabled: !!wf.enabled,
            escalation_hours: wf.escalation_hours || 24, notify_channel: wf.notify_channel || "all",
            levels: (wf.levels || []).map(lv => {
              let roles = [];
              if (lv.allowed_roles) {
                try { roles = typeof lv.allowed_roles === "string" ? JSON.parse(lv.allowed_roles) : lv.allowed_roles; } catch(_){}
              }
              if (!roles.length && lv.role) roles = [lv.role];
              // Preserve 0 distinctly (mandatory checkpoint) — only null/"" = Unlimited.
              // `amount_limit ? ... : null` would collapse 0 → null and wipe dual-control on save.
              return { roles, limit: (lv.amount_limit === null || lv.amount_limit === undefined || lv.amount_limit === "") ? null : Number(lv.amount_limit) };
            }),
          }));
          const apiModules = new Set(mapped.map(m => m.module));
          setApprovals([...mapped, ...APPROVAL_DEFAULTS.filter(d => !apiModules.has(d.module))]);
        }
      } else { tone = "err"; setSaveMsg("Failed to save: " + (res.message || "Unknown error")); setSaveTone(tone); }
    } catch (e) { console.error("Save approvals:", e); tone = "err"; setSaveMsg("Failed to save"); setSaveTone(tone); }
    setSaving(false);
    // Only a clean success auto-clears. Red and amber tell the user to reload
    // and redo the setting — 3s is not long enough to read that, and a warning
    // that vanishes is the same dishonesty as not showing one.
    if (tone === "ok") setTimeout(() => setSaveMsg(""), 3000);
  };

  const categories = APPROVAL_CATS;
  const catColors = { SITE: T.blue, DESIGN: T.purple, PROCUREMENT: T.teal, WAREHOUSE: T.blue, FINANCE: T.amber, PAYMENTS: T.green, HR: T.red };

  const openEdit = (a) => {
    setEditItem(a);
    // Ensure every level has a `roles` array
    setEditLevels(a.levels.map(l => ({
      ...l,
      roles: Array.isArray(l.roles) && l.roles.length ? l.roles : (l.role ? [l.role] : ["admin"]),
    })));
    setShowEditModal(true);
  };

  const saveEdit = () => {
    setApprovals(prev => prev.map(a => a.id === editItem.id ? { ...a, levels: editLevels } : a));
    setShowEditModal(false);
  };

  const addLevel = () => setEditLevels(p => [...p, { roles: ["supervisor"], limit: null }]);
  const removeLevel = (i) => setEditLevels(p => p.filter((_, idx) => idx !== i));
  const updateLevel = (i, k, v) => setEditLevels(p => p.map((l, idx) => idx === i ? { ...l, [k]: v } : l));
  // Parallel role helpers — add/remove a role within a single level
  const addRoleToLevel = (levelIdx, role) => setEditLevels(p =>
    p.map((l, idx) => idx === levelIdx ? { ...l, roles: [...(l.roles||[]), role] } : l)
  );
  const removeRoleFromLevel = (levelIdx, roleIdx) => setEditLevels(p =>
    p.map((l, idx) => idx === levelIdx ? { ...l, roles: l.roles.filter((_, ri) => ri !== roleIdx) } : l)
  );

  const toggleApproval = (id) => setApprovals(prev => prev.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a));

  // Persist the auto-approve-self switch immediately on toggle
  const toggleAutoApproveSelf = async (v) => {
    setAutoApproveSelf(v);
    try { await api.put("/approvals/settings", { auto_approve_self: v }); }
    catch (e) { setAutoApproveSelf(!v); }
  };
  // Server sirf bheja hua switch badalta hai — ek toggle doosre ko nahi chhoota.
  const toggleAllowSelf = async (v) => {
    setAllowSelf(v);
    try { const r = await api.put("/approvals/settings", { allow_self_approval: v }); if (!r?.success) setAllowSelf(!v); }
    catch (e) { setAllowSelf(!v); }
  };

  if (loading) return <div style={{textAlign:"center",padding:"60px 0",color:T.textLight,fontSize:13}}>Loading approval workflows...</div>;

  return (
    <div>
      {/* Info banner */}
      <div style={{ background: T.blueSoft, borderRadius: 10, padding: "14px 18px", marginBottom: 20, display: "flex", gap: 12, alignItems: "flex-start", boxShadow: T.shadow }}>
        <IcShield size={20} color={T.blue} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: 13, color: T.blue, lineHeight: 1.6 }}>
          Configure multi-level approval chains for each transaction type. Transactions exceeding the set amount limit will require approval from the next level. Click edit to customize approval levels for any workflow.
        </div>
      </div>

      {/* Company switch: auto-approve the requester's own level */}
      <div style={{ background: T.card, borderRadius: T.radius, border: `1px solid ${T.border}`, boxShadow: T.shadow, marginBottom: 20, padding: "4px 22px" }}>
        <ToggleRow
          icon={<IcShield size={18} color={T.blue} />}
          label="Auto-approve requester's own level"
          desc="Jab approval chain us role tak pahunche jo request banane wale ka hai, wo level apne aap approve ho jata hai (eg: Admin ne banaya, PM check kare, fir Admin ka level auto-approve). OFF = har level pe alag click (double-check)."
          value={autoApproveSelf}
          onChange={toggleAutoApproveSelf}
        />
        <ToggleRow
          icon={<IcShield size={18} color={T.blue} />}
          label={t("settings.appr_self_label")}
          desc={t("settings.appr_self_desc")}
          value={allowSelf}
          onChange={toggleAllowSelf}
        />
      </div>

      {categories.map(cat => {
        const catApprovals = approvals.filter(a => a.cat === cat);
        return (
          <SectionCard key={cat} title={approvalCatTitle(cat)}
            desc={`${catApprovals.filter(a => a.enabled).length} of ${catApprovals.length} workflows active`}
            action={<>{saveMsg&&<span style={{fontSize:12,color:saveTone==="ok"?T.green:saveTone==="warn"?T.amber:T.red,marginRight:8,maxWidth:260,textAlign:"right",lineHeight:1.4}}>{saveMsg}</span>}<SaveBtn onClick={saveAll} label={saving?"Saving...":"Save Changes"}/></>}>

            {catApprovals.map((a, ai) => (
              <div key={a.id} style={{ borderBottom: ai < catApprovals.length - 1 ? `1px solid ${T.borderLight}` : "none", padding: "14px 0" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: a.enabled ? 10 : 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 8, background: a.enabled ? catColors[cat] + "18" : T.borderLight, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <IcLayers size={17} color={a.enabled ? catColors[cat] : T.textLight} />
                    </div>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{a.module}</div>
                      <div style={{ fontSize: 11.5, color: T.textLight }}>{a.levels.length} level{a.levels.length > 1 ? "s" : ""}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <button onClick={() => openEdit(a)}
                      style={{ padding: "5px 12px", borderRadius: 6, border: `1.5px solid ${T.border}`, background: "white", fontSize: 12, fontWeight: 600, color: T.textMid, cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
                      <IcEdit size={13} color={T.textMid} /> Edit
                    </button>
                    <Toggle value={a.enabled} onChange={() => toggleApproval(a.id)} />
                  </div>
                </div>

                {a.enabled && (
                  <div style={{ marginLeft: 48, display: "flex", flexDirection: "column" }}>
                    {a.levels.map((l, li) => (
                      <div key={li} style={{ display: "flex", alignItems: "center", gap: 10, position: "relative", paddingLeft: 24, paddingBottom: li < a.levels.length - 1 ? 10 : 0 }}>
                        {li < a.levels.length - 1 && <div style={{ position: "absolute", left: 10, top: 10, bottom: -2, width: 2, background: T.border }} />}
                        <div style={{ position: "absolute", left: 4, top: 4, width: 14, height: 14, borderRadius: "50%", background: T.card, border: `2.5px solid ${catColors[cat]}`, zIndex: 1 }} />
                        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, padding: "7px 12px", borderRadius: 8, background: T.borderLight }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: T.textMid }}>L{li + 1}:</span>
                          <span style={{ fontSize: 12, color: T.text, flex: 1 }}>
                            {(l.roles||[l.role]).filter(Boolean).map(r => roleLabel(r)).join(" / ")}
                            {(l.roles||[]).length > 1 && <span style={{ fontSize: 10, color: T.amber, marginLeft: 4, fontWeight: 600 }}>(any)</span>}
                          </span>
                          <Badge text={l.limit === 0 ? "Always approves" : l.limit ? `Up to Rs.${l.limit >= 100000 ? (l.limit / 100000).toFixed(0) + "L" : (l.limit / 1000).toFixed(0) + "K"}` : "Unlimited"} color={l.limit === 0 ? T.purple : l.limit ? T.amber : T.green} bg={l.limit === 0 ? T.purpleSoft : l.limit ? T.amberSoft : T.greenSoft} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </SectionCard>
        );
      })}

      {/* Escalation — (PLT-13) pehle yahan "Auto-Escalation ON, 24 hours, Email + Push +
          WhatsApp" ke nakli control the (onChange khaali, server kuch padhta hi nahi).
          Aisa koi kaam hota hi nahi, isliye sach likha hai. */}
      <SectionCard title={t("settings.appr_escalation_title")}>
        <div style={{ paddingTop: 8, display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12.5, color: T.textMid, lineHeight: 1.6 }}>
          <IcBell size={17} color={T.blue} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{t("settings.appr_escalation_note")}</span>
        </div>
      </SectionCard>

      {/* ── Edit Approval Levels Modal ── */}
      <Modal open={showEditModal} onClose={() => setShowEditModal(false)}
        title={`Edit Approval — ${editItem?.module || ""}`}
        desc="Add, remove, or modify approval levels and their limits" width={560}>

        {editLevels.map((l, i) => {
          const lvRoles = l.roles || [];
          const isParallel = lvRoles.length > 1;
          const unusedRoles = ROLE_OPTIONS.filter(o => !lvRoles.includes(o.value));
          return (
            <div key={i} style={{ marginBottom: 14, padding: "14px", borderRadius: 10, background: T.borderLight, border: `1.5px solid ${isParallel ? T.amber : T.border}` }}>
              {/* Level header */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: T.blue, background: T.blueSoft, padding: "2px 8px", borderRadius: 20 }}>L{i + 1}</span>
                  {isParallel && (
                    <span style={{ fontSize: 10.5, fontWeight: 600, color: T.amber, background: "#FFF8E1", padding: "2px 8px", borderRadius: 20, border: "1px solid #FFD54F" }}>
                      ⚡ Koi bhi approve kar sakta hai
                    </span>
                  )}
                </div>
                <button onClick={() => removeLevel(i)} disabled={editLevels.length <= 1}
                  style={{ padding: "4px 8px", borderRadius: 6, border: "none", background: editLevels.length <= 1 ? T.borderLight : T.redSoft, cursor: editLevels.length <= 1 ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: 4 }}>
                  <IcTrash size={13} color={editLevels.length <= 1 ? T.textLight : T.red} />
                  <span style={{ fontSize: 11, color: editLevels.length <= 1 ? T.textLight : T.red }}>Remove level</span>
                </button>
              </div>

              <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
                {/* Role chips + add-role selector */}
                <div style={{ flex: 2, minWidth: 200 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, display: "block", marginBottom: 6 }}>
                    Approver Role(s) {isParallel && <span style={{ color: T.amber, fontWeight: 700 }}>— Parallel (OR)</span>}
                  </label>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    {lvRoles.map((r, ri) => (
                      <span key={ri} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: 20, background: T.blueSoft, border: "1.5px solid "+(T.blueMid||T.blue), fontSize: 12.5, fontWeight: 600, color: T.blue }}>
                        {roleLabel(r)}
                        {lvRoles.length > 1 && (
                          <button onClick={() => removeRoleFromLevel(i, ri)}
                            style={{ background: "none", border: "none", cursor: "pointer", color: T.red, fontSize: 14, lineHeight: 1, padding: 0, marginLeft: 2 }}>×</button>
                        )}
                      </span>
                    ))}
                    {/* Add-role dropdown (shows only roles not already in this level) */}
                    {unusedRoles.length > 0 && (
                      <PickSelect value="" onChange={e => { if(e.target.value) addRoleToLevel(i, e.target.value); e.target.value=""; }}
                        style={{ padding: "4px 8px", borderRadius: 20, border: "1.5px dashed "+T.border, fontSize: 12, color: T.textMid, background: "white", cursor: "pointer", fontFamily: "inherit" }}>
                        <option value="">+ Role add karo</option>
                        {unusedRoles.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </PickSelect>
                    )}
                  </div>
                  {isParallel && (
                    <div style={{ fontSize: 11, color: T.amber, marginTop: 5 }}>
                      ℹ️ In me se koi bhi ek approve kare to kafi hai
                    </div>
                  )}
                </div>

                {/* Amount limit */}
                <div style={{ flex: 1, minWidth: 140 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: T.textMid, display: "block", marginBottom: 6 }}>Amount Limit (Rs.)</label>
                  <input type="number" min="0" value={l.limit ?? ""} onChange={e => updateLevel(i, "limit", e.target.value === "" ? null : parseInt(e.target.value))} placeholder="No limit"
                    style={{ width: "100%", padding: "9px 12px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`, fontSize: 13, color: T.text, background: "white", outline: "none", boxSizing: "border-box", fontFamily: T.font }}
                    onFocus={e => e.target.style.borderColor = T.blue}
                    onBlur={e => e.target.style.borderColor = T.border}
                  />
                  <div style={{ fontSize: 10.5, color: T.textLight, marginTop: 4, lineHeight: 1.4 }}>
                    <b>0</b> = always approves (mandatory — forces dual) · <b>blank</b> = unlimited (top of chain)
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        <button onClick={addLevel}
          style={{ width: "100%", padding: "10px", borderRadius: 8, border: `2px dashed ${T.border}`, background: "transparent", fontSize: 13, fontWeight: 600, color: T.textLight, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 20 }}>
          <IcPlus size={16} color={T.textLight} /> Add Approval Level
        </button>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={() => setShowEditModal(false)} style={{ padding: "10px 20px", borderRadius: 8, border: `1.5px solid ${T.border}`, background: "white", fontSize: 13, fontWeight: 600, color: T.textMid, cursor: "pointer" }}>Cancel</button>
          <button onClick={saveEdit} style={{ padding: "10px 24px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer" }}>Save Levels</button>
        </div>
      </Modal>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// BACK DATE CONTROL — asli (19 Nov 2026). Pehle ye sirf dikhawa tha: toggles
// screen par badalte the, Save kuch save nahi karta tha, server par koi niyam
// nahi. Ab settings /settings/backdate me save hoti hain aur niyam server par
// lagta hai (gb-backend utils/backDate.js) — web, mobile, sab par ek jaisa.
// ═══════════════════════════════════════════════════════════════════════
function BackDateControl() {
  const [cfg, setCfg] = useState(null);
  const [meta, setMeta] = useState({ modules: [], day_choices: [], lock_day_choices: [], roles: [] });
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const isAdmin = ["admin", "super_admin"].includes(getUser()?.role);

  useEffect(() => {
    api.get("/settings/backdate").then(r => {
      if (r?.success && r.data?.config) { setCfg(r.data.config); setMeta(r.data); }
      else setErr(r?.message || t("backdate.load_failed"));
    });
  }, []);

  if (err && !cfg) return <div style={{ padding: 20, color: T.red, fontSize: 13 }}>{err}</div>;
  if (!cfg) return <div style={{ padding: 20, color: T.textLight, fontSize: 13 }}>{t("backdate.loading")}</div>;

  const upd = (k, v) => { setCfg(p => ({ ...p, [k]: v })); setSavedTick(false); };
  const updMod = (key, k, v) => { setCfg(p => ({ ...p, modules: { ...p.modules, [key]: { ...p.modules[key], [k]: v } } })); setSavedTick(false); };
  const updLock = (k, v) => { setCfg(p => ({ ...p, month_lock: { ...p.month_lock, [k]: v } })); setSavedTick(false); };
  const toggleRole = (slug) => upd("override_roles", cfg.override_roles.includes(slug) ? cfg.override_roles.filter(x => x !== slug) : [...cfg.override_roles, slug]);
  const save = async () => {
    setSaving(true); setErr("");
    const r = await api.put("/settings/backdate", cfg);
    setSaving(false);
    if (r?.success) { setCfg(r.data.config); setSavedTick(true); }
    else setErr(r?.message || t("backdate.save_failed"));
  };
  const off = !cfg.enabled;
  const dim = { opacity: off ? 0.5 : 1, pointerEvents: off ? "none" : "auto" };
  const chosen = meta.roles.filter(r => cfg.override_roles.includes(r.slug)).map(r => r.name);
  const selStyle = { padding: "6px 10px", borderRadius: 6, border: `1.5px solid ${T.border}`, fontSize: 12.5, color: T.text, background: "white", cursor: "pointer", fontFamily: T.font };

  return (
    <div>
      {!isAdmin && <div style={{ marginBottom: 14, padding: "10px 14px", borderRadius: 8, background: T.blueSoft, color: T.text, fontSize: 12.5 }}>{t("backdate.admin_only")}</div>}
      <SectionCard title={t("backdate.sec_main")} desc={t("backdate.sec_main_desc")}
        action={isAdmin ? <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {savedTick && <span style={{ fontSize: 12.5, color: T.green, fontWeight: 600 }}>{t("backdate.saved")}</span>}
          <SaveBtn onClick={saving ? undefined : save} label={saving ? t("backdate.saving") : t("backdate.save")} />
        </div> : null}>
        {err && <div style={{ margin: "8px 0", color: T.red, fontSize: 12.5 }}>{err}</div>}
        <ToggleRow icon={<IcCalendar size={17} color={T.blue} />} label={t("backdate.enabled")} desc={t("backdate.enabled_desc")} value={cfg.enabled} onChange={v => upd("enabled", v)} />
        <div style={dim}>
          <ToggleRow icon={<IcClipboard size={17} color={T.blue} />} label={t("backdate.require_reason")} desc={t("backdate.require_reason_desc")} value={cfg.require_reason} onChange={v => upd("require_reason", v)} />
          <ToggleRow icon={<IcLock size={17} color={T.blue} />} label={t("backdate.lock_approved")} desc={t("backdate.lock_approved_desc")} value={cfg.lock_after_approval} onChange={v => upd("lock_after_approval", v)} />
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "16px 0" }}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: T.blueSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><IcShield size={17} color={T.blue} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{t("backdate.override_roles")}</div>
              <div style={{ fontSize: 12, color: T.textLight, marginTop: 2 }}>{t("backdate.override_roles_desc")}</div>
            </div>
            <div style={{ position: "relative", width: 260, flexShrink: 0 }}>
              <button type="button" onClick={() => setRolesOpen(o => !o)}
                style={{ ...selStyle, width: "100%", textAlign: "left", padding: "8px 12px", display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: chosen.length ? T.text : T.textLight }}>
                  {chosen.length ? chosen.join(", ") : t("backdate.override_none")}
                </span>
                <span style={{ color: T.textLight }}>▾</span>
              </button>
              {rolesOpen && (
                <div style={{ position: "absolute", top: "100%", left: 0, right: 0, marginTop: 4, background: "white", border: `1px solid ${T.border}`, borderRadius: 8, boxShadow: T.shadow, zIndex: 20, maxHeight: 240, overflowY: "auto", padding: 6 }}>
                  {meta.roles.map(r => (
                    <label key={r.slug} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 8px", fontSize: 13, color: T.text, cursor: "pointer", borderRadius: 6 }}>
                      <input type="checkbox" checked={cfg.override_roles.includes(r.slug)} onChange={() => toggleRole(r.slug)} />
                      {r.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </SectionCard>
      <div style={dim}>
        <SectionCard title={t("backdate.sec_modules")} desc={t("backdate.sec_modules_desc")}>
          <div style={{ marginTop: 8 }}>
            {meta.modules.map((m, i) => {
              const mod = cfg.modules[m.key] || { on: false, days: meta.day_choices[0] };
              return (
                <div key={m.key} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 0", borderBottom: i < meta.modules.length - 1 ? `1px solid ${T.borderLight}` : "none" }}>
                  <div style={{ flex: 1 }}><div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{m.label}</div></div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <PickSelect value={mod.days} onChange={e => updMod(m.key, "days", parseInt(e.target.value, 10))} disabled={!mod.on}
                      style={{ ...selStyle, opacity: mod.on ? 1 : 0.4 }}>
                      {meta.day_choices.map(d => <option key={d} value={d}>{t("backdate.n_days", { n: d })}</option>)}
                    </PickSelect>
                    <Toggle value={mod.on} onChange={v => updMod(m.key, "on", v)} />
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
        <SectionCard title={t("backdate.sec_month")} desc={t("backdate.sec_month_desc")}>
          <ToggleRow icon={<IcLock size={17} color={T.blue} />} label={t("backdate.month_lock")} desc={t("backdate.month_lock_desc", { day: cfg.month_lock.day })} value={cfg.month_lock.on} onChange={v => updLock("on", v)} />
          {cfg.month_lock.on && (
            <div style={{ marginTop: 8, marginLeft: 50 }}>
              <FormSelect label={t("backdate.lock_day")} value={String(cfg.month_lock.day)} onChange={v => updLock("day", parseInt(v, 10))}
                options={meta.lock_day_choices.map(d => ({ value: String(d), label: t("backdate.lock_day_opt", { day: d }) }))} half />
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// BANK DETAILS — Persisted via /finance/accounts. Each account is
// debited/credited by Payment Made / Payment Received transactions.
// ═══════════════════════════════════════════════════════════════════════
const BANK_SUBTYPES = ["Current", "Savings", "Escrow", "OD (Overdraft)", "CC (Cash Credit)"];
// Map from DB row → form shape
const rowToForm = (a) => ({
  id: a.id,
  bankName: a.bank_name || (String(a.type||"").toLowerCase() === "cash" ? a.name : ""),
  category: (a.type || "").toLowerCase() === "cash" ? "Cash" : "Bank",
  // Sub-type lives in either `sub_type` (post-migration) or legacy `type` field
  type: BANK_SUBTYPES.includes(a.sub_type) ? a.sub_type
      : BANK_SUBTYPES.includes(a.type) ? a.type
      : "Current",
  accNo: a.account_number || "",
  accHolder: a.account_holder || "",
  ifsc: a.ifsc || "",
  branch: a.branch || "",
  upi: a.upi_id || "",
  swiftCode: a.swift_code || "",
  isPrimary: !!a.is_primary,
  openingBalance: parseFloat(a.opening_balance) || 0,
  currentBalance: parseFloat(a.current_balance) || 0,
  label: a.name || "",
});

function BankDetails() {
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editBank, setEditBank] = useState(null);
  const emptyBank = { bankName: "", category: "Bank", type: "Current", accNo: "", accHolder: "", ifsc: "", branch: "", isPrimary: false, upi: "", swiftCode: "", openingBalance: 0 };
  const [bankForm, setBankForm] = useState(emptyBank);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.get("/finance/accounts");
      if (r?.success && Array.isArray(r.data)) setBanks(r.data.map(rowToForm));
    } catch (e) { setErr(e?.message || "Failed to load accounts"); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditBank(null); setBankForm(emptyBank); setErr(""); setShowModal(true); };
  const openEdit = (b) => { setEditBank(b); setBankForm({ ...b }); setErr(""); setShowModal(true); };

  const saveBank = async () => {
    const isCash = bankForm.category === "Cash";
    if (!isCash && !bankForm.bankName.trim()) { setErr("Bank name is required"); return; }
    if (!isCash && !bankForm.accNo.trim())    { setErr("Account number is required"); return; }
    setSaving(true); setErr("");
    const labelName = isCash
      ? (bankForm.bankName.trim() || "Cash on Hand")
      : `${bankForm.bankName.trim()} · ${bankForm.type}`;
    const payload = {
      name: labelName,
      type: isCash ? "Cash" : "Bank",          // top-level enum bucket
      sub_type: isCash ? null : bankForm.type, // Current/Savings/...
      bank_name: isCash ? null : bankForm.bankName.trim(),
      account_number: bankForm.accNo.trim() || null,
      ifsc: bankForm.ifsc.trim() || null,
      account_holder: bankForm.accHolder.trim() || null,
      branch: bankForm.branch.trim() || null,
      upi_id: bankForm.upi.trim() || null,
      swift_code: bankForm.swiftCode.trim() || null,
      is_primary: !!bankForm.isPrimary,
      opening_balance: parseFloat(bankForm.openingBalance) || 0,
    };
    try {
      const res = editBank
        ? await api.put("/finance/accounts/" + editBank.id, payload)
        : await api.post("/finance/accounts", payload);
      if (res?.success === false) {
        setErr(res.message || "Save failed");
        setSaving(false);
        return;
      }
      setShowModal(false);
      await load();
    } catch (e) { setErr(e?.message || "Network error"); }
    setSaving(false);
  };

  const deleteBank = async (id) => {
    if (!await window.confirmAsync("Remove this account? Transactions already posted to it stay intact.")) return;
    try {
      const res = await api.del("/finance/accounts/" + id);
      if (res?.success === false) { window.alert(res.message || "Delete failed"); return; }
      await load();
    } catch (e) { window.alert(e?.message || "Network error"); }
  };
  const updF = (k, v) => setBankForm(p => ({ ...p, [k]: v }));

  return (
    <div>
      <SectionCard title="Bank Accounts" desc="Manage company bank accounts for payments and receipts"
        action={
          <button onClick={openCreate} style={{ padding: "8px 16px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
            <IcPlus size={15} color="white" /> Add Bank Account
          </button>
        }>
        {banks.map((b, i) => (
          <div key={b.id} style={{ padding: "16px", borderRadius: 10, border: `1.5px solid ${b.isPrimary ? T.blue + "33" : T.border}`, background: b.isPrimary ? T.blueSoft + "66" : T.card, marginTop: i > 0 ? 12 : 8 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: b.isPrimary ? T.blue : T.borderLight, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <IcBank size={19} color={b.isPrimary ? "white" : T.textMid} />
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{b.label}</div>
                  <div style={{ fontSize: 12, color: T.textLight, marginTop: 1 }}>{b.branch}</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {b.isPrimary && <Badge text="Primary" color={T.blue} bg={T.blueSoft} />}
                <Badge text={b.type} color={T.textMid} bg={T.borderLight} />
                <button onClick={() => openEdit(b)} style={{ background: T.borderLight, border: "none", cursor: "pointer", padding: 6, borderRadius: 6, display: "flex" }}>
                  <IcEdit size={14} color={T.textMid} />
                </button>
                {!b.isPrimary && (
                  <button onClick={() => deleteBank(b.id)} style={{ background: T.redSoft, border: "none", cursor: "pointer", padding: 6, borderRadius: 6, display: "flex" }}>
                    <IcTrash size={14} color={T.red} />
                  </button>
                )}
              </div>
            </div>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
              {[{ label: "Account Holder", value: b.accHolder }, { label: "Account No.", value: b.accNo }, { label: "IFSC Code", value: b.ifsc }, { label: "UPI ID", value: b.upi || "—" }].map((f, fi) => (
                <div key={fi}>
                  <div style={{ fontSize: 10.5, fontWeight: 600, color: T.textLight, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 3 }}>{f.label}</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: f.label !== "Account Holder" ? "monospace" : T.font }}>{f.value}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </SectionCard>

      <SectionCard title="Payment Methods" desc="Configure accepted payment methods">
        <div style={{ paddingTop: 8 }}>
          <ToggleRow icon={<IcBank size={17} color={T.blue} />} label="Bank Transfer (NEFT/RTGS/IMPS)" desc="Accept direct bank transfers" value={true} onChange={() => {}} />
          <ToggleRow icon={<IcGlobe size={17} color={T.blue} />} label="UPI Payments" desc="Accept UPI-based payments" value={true} onChange={() => {}} />
          <ToggleRow icon={<IcDollar size={17} color={T.blue} />} label="Cheque Payments" desc="Accept cheque with clearance tracking" value={true} onChange={() => {}} />
          <ToggleRow icon={<IcDollar size={17} color={T.blue} />} label="Cash Payments" desc="Accept cash with mandatory receipt generation" value={false} onChange={() => {}} />
        </div>
      </SectionCard>

      {/* ── Edit / Create Bank Modal ── */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title={editBank ? "Edit Account" : "Add Account"} desc="Bank or Cash account — used for Payment Made / Received" width={580}>
        {/* Category — Bank vs Cash */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.textMid, marginBottom: 7, textTransform: "uppercase", letterSpacing: ".4px" }}>Account Category</div>
          <div style={{ display: "flex", gap: 8 }}>
            {["Bank", "Cash"].map(c => (
              <button key={c} type="button" onClick={() => updF("category", c)}
                style={{ flex: 1, padding: "10px 14px", borderRadius: 8, border: `1.5px solid ${bankForm.category === c ? T.blue : T.border}`,
                  background: bankForm.category === c ? T.blueSoft : "white", color: bankForm.category === c ? T.blue : T.textMid,
                  fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{c}</button>
            ))}
          </div>
        </div>
        {bankForm.category === "Bank" ? (<>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
            <FormField label="Bank Name" value={bankForm.bankName} onChange={v => updF("bankName", v)} placeholder="e.g. HDFC Bank" half />
            <FormSelect label="Account Type" value={bankForm.type} onChange={v => updF("type", v)} options={BANK_SUBTYPES} half />
          </div>
          <FormField label="Account Holder Name" value={bankForm.accHolder} onChange={v => updF("accHolder", v)} placeholder="As per bank records" />
          <div style={{ height: 14 }} />
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
            <FormField label="Account Number" value={bankForm.accNo} onChange={v => updF("accNo", v)} placeholder="Account number" half />
            <FormField label="IFSC Code" value={bankForm.ifsc} onChange={v => updF("ifsc", v)} placeholder="e.g. HDFC0001234" half />
          </div>
          <FormField label="Branch" value={bankForm.branch} onChange={v => updF("branch", v)} placeholder="Branch name and city" />
          <div style={{ height: 14 }} />
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
            <FormField label="UPI ID (optional)" value={bankForm.upi} onChange={v => updF("upi", v)} placeholder="e.g. company@upi" half />
            <FormField label="SWIFT Code (optional)" value={bankForm.swiftCode} onChange={v => updF("swiftCode", v)} placeholder="For international" half />
          </div>
        </>) : (<>
          <FormField label="Cash Account Label" value={bankForm.bankName} onChange={v => updF("bankName", v)} placeholder="e.g. Petty Cash, Site Cash" />
          <div style={{ height: 14 }} />
        </>)}
        <FormField label="Opening Balance (₹)" value={bankForm.openingBalance} onChange={v => updF("openingBalance", v)} placeholder="0" />
        <div style={{ padding: "12px 0", display: "flex", alignItems: "center", gap: 12 }}>
          <Toggle value={bankForm.isPrimary} onChange={v => updF("isPrimary", v)} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>Set as Primary Account</div>
            <div style={{ fontSize: 11.5, color: T.textLight }}>Used as default for payments and receipts</div>
          </div>
        </div>
        {err && <div style={{ padding: "8px 12px", background: T.redSoft, border: `1px solid ${T.red}33`, borderRadius: 7, color: T.red, fontSize: 12.5, fontWeight: 500, marginBottom: 10 }}>{err}</div>}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={() => setShowModal(false)} disabled={saving} style={{ padding: "10px 20px", borderRadius: 8, border: `1.5px solid ${T.border}`, background: "white", fontSize: 13, fontWeight: 600, color: T.textMid, cursor: "pointer" }}>Cancel</button>
          <button onClick={saveBank} disabled={saving} style={{ padding: "10px 24px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : "pointer", opacity: saving ? 0.7 : 1 }}>
            {saving ? "Saving..." : editBank ? "Update Account" : "Add Account"}
          </button>
        </div>
      </Modal>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// MATERIAL SETTINGS (unchanged)
// ═══════════════════════════════════════════════════════════════════════
function MaterialSettings() {
  const [m, setM] = useState({ restrictUsage: true, restrictSubcontractor: true, restrictTransfer: true, restrictProduction: false, mrRestriction: false, poRestriction: false, lowStockAlert: true, lowStockThreshold: 10, requireGRN: true, trackBatches: true, wasteTracking: true, wasteThreshold: 5 });
  const upd = (k, v) => setM(p => ({ ...p, [k]: v }));
  return (
    <div>
      <SectionCard title="Negative Stock Restrictions" desc="Prevent using materials beyond available stock" action={<SaveBtn />}>
        <ToggleRow icon={<IcBox size={17} color={T.blue} />} label="Restrict Material Usage" desc="Cannot issue materials exceeding current stock" value={m.restrictUsage} onChange={v => upd("restrictUsage", v)} />
        <ToggleRow icon={<IcUsers size={17} color={T.blue} />} label="Restrict Subcontractor Material Issue" desc="Cannot issue to subcontractors beyond stock" value={m.restrictSubcontractor} onChange={v => upd("restrictSubcontractor", v)} />
        <ToggleRow icon={<IcLayers size={17} color={T.blue} />} label="Restrict Material Transfer" desc="Cannot transfer between sites if stock insufficient" value={m.restrictTransfer} onChange={v => upd("restrictTransfer", v)} />
        <ToggleRow icon={<IcTool size={17} color={T.blue} />} label="Restrict Production Material" desc="Cannot use in production beyond stock" value={m.restrictProduction} onChange={v => upd("restrictProduction", v)} />
      </SectionCard>
      <SectionCard title="Request & PO Restrictions" desc="Prevent exceeding estimated quantities">
        <ToggleRow icon={<IcClipboard size={17} color={T.blue} />} label="Material Request Restriction" desc="Cannot request more than BOQ estimated quantity" value={m.mrRestriction} onChange={v => upd("mrRestriction", v)} />
        <ToggleRow icon={<IcClipboard size={17} color={T.blue} />} label="Material PO Restriction" desc="Cannot create PO exceeding approved request quantity" value={m.poRestriction} onChange={v => upd("poRestriction", v)} />
      </SectionCard>
      <SectionCard title="Inventory Alerts & Tracking" desc="Smart stock management features">
        <ToggleRow icon={<IcBell size={17} color={T.blue} />} label="Low Stock Alerts" desc="Get notified when material stock falls below threshold" value={m.lowStockAlert} onChange={v => upd("lowStockAlert", v)} />
        {m.lowStockAlert && <div style={{ marginLeft: 50, marginBottom: 8 }}><FormSelect label="Alert threshold" value={String(m.lowStockThreshold)} onChange={v => upd("lowStockThreshold", parseInt(v))} options={[{value:"5",label:"5%"},{value:"10",label:"10%"},{value:"15",label:"15%"},{value:"20",label:"20%"}]} half /></div>}
        <ToggleRow icon={<IcClipboard size={17} color={T.blue} />} label="Require GRN" desc="Mandatory GRN before stock update" value={m.requireGRN} onChange={v => upd("requireGRN", v)} />
        <ToggleRow icon={<IcHash size={17} color={T.blue} />} label="Batch/Lot Tracking" desc="Track materials by batch numbers" value={m.trackBatches} onChange={v => upd("trackBatches", v)} />
      </SectionCard>
      <SectionCard title="Waste Tracking" desc="Monitor material wastage against estimates">
        <ToggleRow icon={<IcTrash size={17} color={T.blue} />} label="Enable Waste Tracking" desc="Track and categorize material wastage" value={m.wasteTracking} onChange={v => upd("wasteTracking", v)} />
        {m.wasteTracking && <div style={{ marginLeft: 50, marginBottom: 8 }}><FormSelect label="Flag when waste exceeds" value={String(m.wasteThreshold)} onChange={v => upd("wasteThreshold", parseInt(v))} options={[{value:"3",label:"3%"},{value:"5",label:"5%"},{value:"8",label:"8%"},{value:"10",label:"10%"}]} half /></div>}
      </SectionCard>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// FINANCE SETTINGS (unchanged)
// ═══════════════════════════════════════════════════════════════════════
function FinanceSettings() {
  const [f, setF] = useState({ gstEnabled: true, gstRate: "18", tdsEnabled: true, tdsRate: "2", autoInvoiceNum: true, invoicePrefix: "GB-INV", retentionEnabled: true, retentionPct: "5", advanceTracking: true, budgetWarning: true, budgetThreshold: 90, cashLimit: 10000 });
  const upd = (k, v) => setF(p => ({ ...p, [k]: v }));

  // Duplicate Payment Detection — real, company-level setting.
  const [dupEnabled, setDupEnabled] = useState(true);
  const [dupDays, setDupDays] = useState(4);
  const [dupSaving, setDupSaving] = useState(false);
  const [dupTick, setDupTick] = useState(false);
  // Negative-balance policy — OFF (default) hard-blocks any payment that
  // would push the source account below 0. ON lets it through with a
  // soft confirm on the frontend. Wallets are exempt (own overdraft).
  const [negEnabled, setNegEnabled] = useState(false);
  const [negSaving, setNegSaving] = useState(false);
  const [negTick, setNegTick] = useState(false);
  // Customer invoice over-billing policy (PS-17) — sibling of negEnabled.
  // OFF (default) = qty inputs hard-clamped to remaining qty per milestone.
  // ON = over-bill allowed; UI shows red warning chip but lets admin proceed.
  const [overbillEnabled, setOverbillEnabled] = useState(false);
  const [overbillSaving, setOverbillSaving] = useState(false);
  const [overbillTick, setOverbillTick] = useState(false);
  useEffect(() => {
    api.get("/settings/company").then(r => {
      if (r?.success && r.data) {
        setDupEnabled(r.data.dup_payment_check_enabled !== 0);
        setDupDays(parseInt(r.data.dup_payment_window_days) || 4);
        setNegEnabled(r.data.allow_negative_balance === 1);
        setOverbillEnabled(r.data.allow_overbill === 1);
      }
    }).catch(() => {});
  }, []);
  const saveDup = async () => {
    setDupSaving(true);
    try {
      await api.put("/settings/company", {
        dup_payment_check_enabled: dupEnabled,
        dup_payment_window_days: parseInt(dupDays) || 4,
      });
      setDupTick(true);
      setTimeout(() => setDupTick(false), 1800);
    } catch (e) { window.alert(e?.message || "Save failed"); }
    setDupSaving(false);
  };
  const saveNeg = async () => {
    setNegSaving(true);
    try {
      await api.put("/settings/company", { allow_negative_balance: negEnabled });
      setNegTick(true);
      setTimeout(() => setNegTick(false), 1800);
    } catch (e) { window.alert(e?.message || "Save failed"); }
    setNegSaving(false);
  };
  const saveOverbill = async () => {
    setOverbillSaving(true);
    try {
      await api.put("/settings/company", { allow_overbill: overbillEnabled });
      setOverbillTick(true);
      setTimeout(() => setOverbillTick(false), 1800);
    } catch (e) { window.alert(e?.message || "Save failed"); }
    setOverbillSaving(false);
  };

  return (
    <div>
      <SectionCard title="Duplicate Payment Detection"
        desc="Same vendor + same amount within the chosen window pe save karne se pehle confirm prompt aata hai. Genuine duplicate entries roakta hai."
        action={
          <button onClick={saveDup} disabled={dupSaving}
            style={{ padding: "8px 18px", borderRadius: 8, background: dupTick ? T.green : `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: dupSaving ? "wait" : "pointer", opacity: dupSaving ? 0.7 : 1 }}>
            {dupTick ? "✓ Saved" : dupSaving ? "Saving..." : "Save"}
          </button>
        }>
        <ToggleRow icon={<IcShield size={17} color={T.blue} />}
          label="Enable duplicate detection on payment entries"
          desc="On save, agar same vendor ko same amount ka payment hal hi me record hua hai to system warning dega"
          value={dupEnabled} onChange={setDupEnabled} />
        <div style={{ paddingTop: 6 }}>
          <FormField label="Look-back window (days, ± from entry date)"
            value={dupDays}
            onChange={v => setDupDays(v.replace(/[^0-9]/g, ""))}
            placeholder="e.g. 4" />
          <div style={{ fontSize: 11, color: T.textLight, marginTop: 6 }}>
            Default: 4 days. Set 0 to effectively disable (or use the toggle above).
          </div>
        </div>
      </SectionCard>
      <SectionCard title="Tax Configuration" desc="GST, TDS settings" action={<SaveBtn />}>
        <ToggleRow icon={<IcDollar size={17} color={T.blue} />} label="GST Enabled" desc="Apply GST on invoices and POs" value={f.gstEnabled} onChange={v => upd("gstEnabled", v)} />
        {f.gstEnabled && <div style={{ marginLeft: 50, marginBottom: 12, display: "flex", gap: 16 }}><FormSelect label="Default GST Rate" value={f.gstRate} onChange={v => upd("gstRate", v)} options={[{value:"5",label:"5%"},{value:"12",label:"12%"},{value:"18",label:"18%"},{value:"28",label:"28%"}]} half /></div>}
        <ToggleRow icon={<IcDollar size={17} color={T.blue} />} label="TDS Deduction" desc="Auto-calculate TDS on payments" value={f.tdsEnabled} onChange={v => upd("tdsEnabled", v)} />
        {f.tdsEnabled && <div style={{ marginLeft: 50, marginBottom: 8 }}><FormSelect label="Default TDS Rate" value={f.tdsRate} onChange={v => upd("tdsRate", v)} options={[{value:"1",label:"1% (194C - Ind)"},{value:"2",label:"2% (194C - Others)"},{value:"10",label:"10% (194J - Prof)"}]} half /></div>}
      </SectionCard>
      <SectionCard title="Invoice & Billing" desc="Auto-numbering and billing preferences">
        <ToggleRow icon={<IcHash size={17} color={T.blue} />} label="Auto Invoice Numbering" desc="System-generated sequential numbers" value={f.autoInvoiceNum} onChange={v => upd("autoInvoiceNum", v)} />
        {f.autoInvoiceNum && <div style={{ marginLeft: 50, marginBottom: 12 }}><FormField label="Invoice Prefix" value={f.invoicePrefix} onChange={v => upd("invoicePrefix", v)} half /><div style={{ fontSize: 11, color: T.textLight, marginTop: 4 }}>Preview: {f.invoicePrefix}-2026-0001</div></div>}
        <ToggleRow icon={<IcDollar size={17} color={T.blue} />} label="Retention Money Tracking" desc="Auto-hold retention from running bills" value={f.retentionEnabled} onChange={v => upd("retentionEnabled", v)} />
        {f.retentionEnabled && <div style={{ marginLeft: 50, marginBottom: 8 }}><FormSelect label="Retention %" value={f.retentionPct} onChange={v => upd("retentionPct", v)} options={[{value:"3",label:"3%"},{value:"5",label:"5%"},{value:"10",label:"10%"}]} half /></div>}
      </SectionCard>
      <SectionCard title="Negative Balance Policy"
        desc="Bank / cash account negative jaane par kya ho. Default OFF — hard block (recommended). ON karne par soft warning aati hai aur admin override karke aage badh sakta hai. Wallets ka apna alag overdraft rule hai — yeh setting unko affect nahi karti."
        action={
          <button onClick={saveNeg} disabled={negSaving}
            style={{ padding: "8px 18px", borderRadius: 8, background: negTick ? T.green : `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: negSaving ? "wait" : "pointer", opacity: negSaving ? 0.7 : 1 }}>
            {negTick ? "✓ Saved" : negSaving ? "Saving..." : "Save"}
          </button>
        }>
        <ToggleRow icon={<IcShield size={17} color={T.blue} />}
          label={"Allow negative balance on accounts" + (negEnabled ? " — ON (soft warning)" : " — OFF (hard block)")}
          desc={negEnabled
            ? "Account ka balance negative ja sakta hai. Frontend confirm prompt dikhayega, admin OK karke aage badh sakta hai."
            : "Insufficient balance par payment block ho jayega. Real bank pe paisa nahi hai to entry record nahi hogi."}
          value={negEnabled} onChange={setNegEnabled} />
      </SectionCard>
      <SectionCard title="Customer Invoice — Over-billing Policy"
        desc="Jab admin manual invoice banaye via + Invoice flow, kya wo planned qty se zyada bill kar sakta hai? Default OFF — hard clamp (recommended, RA-bill discipline). ON karne par red warning ke saath allow ho jaata hai for reconciliation / claim cases."
        action={
          <button onClick={saveOverbill} disabled={overbillSaving}
            style={{ padding: "8px 18px", borderRadius: 8, background: overbillTick ? T.green : `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: overbillSaving ? "wait" : "pointer", opacity: overbillSaving ? 0.7 : 1 }}>
            {overbillTick ? "✓ Saved" : overbillSaving ? "Saving..." : "Save"}
          </button>
        }>
        <ToggleRow icon={<IcDollar size={17} color={T.blue} />}
          label={"Allow over-billing on customer invoices" + (overbillEnabled ? " — ON (red flag, allowed)" : " — OFF (hard clamp)")}
          desc={overbillEnabled
            ? "Qty input remaining se zyada accept karta hai with a red warning chip. Use case: scope-creep claims, reconciliation entries."
            : "Qty input remaining qty pe clamp ho jata hai. Over-bill block. Strict RA-bill semantics."}
          value={overbillEnabled} onChange={setOverbillEnabled} />
      </SectionCard>
      <SectionCard title="Budget & Controls" desc="Financial safeguards">
        <ToggleRow icon={<IcBell size={17} color={T.blue} />} label="Budget Overrun Warning" desc="Alert when spending approaches budget" value={f.budgetWarning} onChange={v => upd("budgetWarning", v)} />
        {f.budgetWarning && <div style={{ marginLeft: 50, marginBottom: 12 }}><FormSelect label="Warn at" value={String(f.budgetThreshold)} onChange={v => upd("budgetThreshold", parseInt(v))} options={[{value:"80",label:"80%"},{value:"85",label:"85%"},{value:"90",label:"90%"},{value:"95",label:"95%"}]} half /></div>}
        <ToggleRow icon={<IcCheck size={17} color={T.blue} />} label="Advance Payment Tracking" desc="Track advances to suppliers/contractors" value={f.advanceTracking} onChange={v => upd("advanceTracking", v)} />
      </SectionCard>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// NOTIFICATIONS — apni settings + Role-wise (30 Oct 2026)
// ═══════════════════════════════════════════════════════════════════════
// Role-wise tab sirf Users & Roles wale ko dikhta hai — server bhi wahi tick
// (strict) maangta hai. Niyam backend utils/notify.js me (roleDefault).
function NotificationSettings({ focus } = {}) {
  const canRoles = canAny("Users & Roles", "view", { strict: true });
  const [tab, setTab] = useState("mine");
  useEffect(() => { if (focus && focus.sub) setTab(focus.sub); }, [focus]);
  const tabs = [["mine", t("settings.notif_tab_mine")], ["roles", t("settings.notif_tab_roles")]];
  return (
    <div>
      {canRoles && (
        <div style={{ display: "flex", gap: 4, borderBottom: `1px solid ${T.border}`, marginBottom: 18 }}>
          {tabs.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              style={{ padding: "8px 14px", border: "none", background: "transparent", cursor: "pointer", fontSize: 13, fontWeight: tab === id ? 650 : 500, color: tab === id ? T.blue : T.textMid, borderBottom: `2px solid ${tab === id ? T.blue : "transparent"}`, marginBottom: -1 }}>
              {label}
            </button>
          ))}
        </div>
      )}
      {canRoles && tab === "roles" ? <NotificationRoleSettings /> : <MyNotificationPrefs focus={focus} />}
    </div>
  );
}

function MyNotificationPrefs({ focus } = {}) {
  const [catalog, setCatalog] = useState([]);
  const [prefs, setPrefs] = useState({});       // notif_type -> bool
  const [locked, setLocked] = useState(() => new Set()); // role ke liye admin ne band kiya
  const [expanded, setExpanded] = useState({}); // module key -> bool
  useEffect(() => { if (focus && focus.module) setExpanded(e => ({ ...e, [focus.module]: true })); }, [focus]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  // Catalog + this user's current on/off settings come in one call.
  useEffect(() => {
    api.get("/notifications/preferences")
      .then(r => {
        if (r && r.success) {
          setCatalog(r.catalog || []);
          setPrefs(r.preferences || {});
          setLocked(new Set(r.locked || []));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const isOn = (type) => prefs[type] !== false && !locked.has(type);
  const setType = (type, val) => setPrefs(p => ({ ...p, [type]: val }));
  const setModule = (mod, val) => setPrefs(p => {
    const next = { ...p };
    (mod.events || []).forEach(e => { if (!locked.has(e.type)) next[e.type] = val; });
    return next;
  });
  const toggleExpand = (key) => setExpanded(e => ({ ...e, [key]: !e[key] }));

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.put("/notifications/preferences", { preferences: prefs });
      if (r && r.success) { setSavedTick(true); setTimeout(() => setSavedTick(false), 2000); }
    } catch (_) {}
    setSaving(false);
  };

  // "Test notification bhejo" (30 Oct 2026) — apne aap ko ghanti + phone par.
  // Server Google ka jawab aane tak rukta hai: devices = kitne phone / browser
  // jude, sent = kitne tak gaya. Isi se saaf line: pahuncha / koi phone juda
  // nahi / juda hai par nahi pahuncha.
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState(null);   // { ok, text }
  const sendTest = async () => {
    setTesting(true); setTestMsg(null);
    try {
      const r = await api.post("/notifications/test", {});
      if (!r || !r.success) setTestMsg({ ok: false, text: (r && r.message) || t("settings.notif_test_failed") });
      else if (r.push_on === false) setTestMsg({ ok: false, text: t("settings.notif_test_off") });
      else if (!r.devices) setTestMsg({ ok: false, text: t("settings.notif_test_no_device") });
      else if (!r.sent) setTestMsg({ ok: false, text: t("settings.notif_test_not_delivered") });
      else setTestMsg({ ok: true, text: t("settings.notif_test_sent", { n: r.sent }) });
    } catch (_) { setTestMsg({ ok: false, text: t("settings.notif_test_failed") }); }
    setTesting(false);
  };

  if (loading) {
    return (
      <SectionCard title="Notification Preferences" desc="Loading your notification settings...">
        <div style={{ padding: 24, textAlign: "center", color: T.textLight, fontSize: 13 }}>Loading...</div>
      </SectionCard>
    );
  }

  const totalOn = Object.keys(prefs).filter(isOn).length;
  const totalAll = Object.keys(prefs).length;

  return (
    <div>
      <SectionCard
        title="Notification Preferences"
        desc="Choose which notifications you receive. Turn off anything you don't need — these settings apply to your account only."
        action={
          <button onClick={save} disabled={saving}
            style={{ padding: "8px 18px", borderRadius: 8, background: savedTick ? T.green : `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : "pointer", opacity: saving ? 0.7 : 1 }}>
            {savedTick ? "✓ Saved" : saving ? "Saving..." : "Save"}
          </button>
        }>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 0 2px" }}>
          <div style={{ width: 38, height: 38, borderRadius: 9, background: T.blueSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <IcBell size={18} color={T.blue} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{totalOn} of {totalAll} notification types are on</div>
            <div style={{ fontSize: 12, color: T.textLight, marginTop: 1 }}>Expand a module below to fine-tune individual events.</div>
          </div>
          <button onClick={sendTest} disabled={testing}
            style={{ padding: "7px 14px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.card, color: T.text, fontSize: 12.5, fontWeight: 600, cursor: testing ? "wait" : "pointer", flexShrink: 0 }}>
            {testing ? t("settings.notif_test_sending") : t("settings.notif_test_btn")}
          </button>
        </div>
        {testMsg && (
          <div style={{ fontSize: 12.5, marginTop: 10, color: testMsg.ok ? T.green : T.amber }}>{testMsg.text}</div>
        )}
        <BrowserPush variant="settings"/>
      </SectionCard>

      {catalog.map(mod => {
        const evs = mod.events || [];
        const free = evs.filter(e => !locked.has(e.type));
        const onCount = evs.filter(e => isOn(e.type)).length;
        // Module ka switch = "is module ke notification chalu hain": ek bhi ON
        // ho to ON. Pehle sab ON hone par hi ON dikhta tha, to neeche ek band
        // karte hi upar wala bhi band dikhne lagta (30 Oct 2026). Kitne ON hain
        // wo "x of y on" batata hai; switch band karo to poora module band.
        const anyOn = free.some(e => isOn(e.type));
        const isOpen = !!expanded[mod.module];
        return (
          <div key={mod.module} style={{ background: T.card, borderRadius: T.radius, border: `1px solid ${T.border}`, boxShadow: T.shadow, marginBottom: 14 }}>
            {/* module header — master toggle + expand */}
            <div onClick={() => toggleExpand(mod.module)}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 20px", cursor: "pointer", borderBottom: isOpen ? `1px solid ${T.borderLight}` : "none" }}>
              <div style={{ transform: isOpen ? "rotate(90deg)" : "none", transition: "transform 0.15s", display: "flex" }}>
                <IcChevR size={15} color={T.textLight} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{mod.label}</div>
                <div style={{ fontSize: 11.5, color: onCount ? T.textMid : T.textLight, marginTop: 1 }}>{onCount} of {evs.length} on</div>
              </div>
              <div onClick={e => e.stopPropagation()} style={{ display: "flex" }}>
                <Toggle value={anyOn} onChange={v => setModule(mod, v)} disabled={!free.length} />
              </div>
            </div>
            {/* per-event toggles */}
            {isOpen && (
              <div style={{ padding: "2px 20px 8px" }}>
                {evs.map((ev, i) => (
                  <div key={ev.type}
                    style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderBottom: i < evs.length - 1 ? `1px solid ${T.borderLight}` : "none" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{ev.label}</div>
                      {ev.desc && <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 1 }}>{ev.desc}</div>}
                      {locked.has(ev.type) && <div style={{ fontSize: 11.5, color: T.amber, marginTop: 2 }}>{t("settings.notif_locked")}</div>}
                    </div>
                    <Toggle value={isOn(ev.type)} onChange={v => setType(ev.type, v)} disabled={locked.has(ev.type)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Role-wise grid: line me notification, column me role. Khaana = admin ka
// badla ?? default. Draft me sirf wo khaane jo save hue se alag hain; server
// default ke barabar wale ki row khud hata deta hai.
function NotificationRoleSettings() {
  const canEdit = canAny("Users & Roles", "edit", { strict: true });
  const [data, setData] = useState(null);   // { roles, catalog, overrides, defaultOff: {roleId: Set} }
  const [draft, setDraft] = useState({});   // "roleId|type" -> bool
  const [open, setOpen] = useState({});     // module -> bool
  const [loadErr, setLoadErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);     // { ok, text }

  const apply = (r) => setData({
    roles: r.roles || [], catalog: r.catalog || [], overrides: r.overrides || {},
    defaultOff: Object.fromEntries(Object.entries(r.defaultOff || {}).map(([k, v]) => [k, new Set(v)])),
  });
  useEffect(() => {
    api.get("/notifications/role-settings")
      .then(r => { if (r && r.success) apply(r); else setLoadErr((r && r.message) || t("settings.notif_roles_load_failed")); })
      .catch(() => setLoadErr(t("settings.notif_roles_load_failed")));
  }, []);

  if (loadErr || !data) {
    return (
      <SectionCard title={t("settings.notif_roles_title")}>
        <div style={{ padding: 20, textAlign: "center", fontSize: 13, color: loadErr ? T.red : T.textLight }}>{loadErr || t("common.loading")}</div>
      </SectionCard>
    );
  }

  const { roles, catalog } = data;
  const def = (rid, type) => !(data.defaultOff[rid] && data.defaultOff[rid].has(type));
  const saved = (rid, type) => {
    const o = data.overrides[rid] && data.overrides[rid][type];
    return o === undefined ? def(rid, type) : o;
  };
  const cur = (rid, type) => {
    const k = rid + "|" + type;
    return k in draft ? draft[k] : saved(rid, type);
  };
  const putCells = (cells) => setDraft(d => {
    const next = { ...d };
    for (const [rid, type, v] of cells) {
      const k = rid + "|" + type;
      if (v === saved(rid, type)) delete next[k]; else next[k] = v;
    }
    return next;
  });
  const resetAll = () => {
    const cells = [];
    for (const r of roles) for (const m of catalog) for (const e of m.events || []) cells.push([r.id, e.type, def(r.id, e.type)]);
    setDraft({});
    putCells(cells);
  };
  const dirty = Object.keys(draft).length;
  let differs = 0;
  for (const r of roles) for (const m of catalog) for (const e of m.events || []) if (cur(r.id, e.type) !== def(r.id, e.type)) differs++;

  const save = async () => {
    const changes = Object.entries(draft).map(([k, v]) => {
      const [rid, type] = k.split("|");
      return { role_id: Number(rid), type, enabled: v };
    });
    setSaving(true); setMsg(null);
    try {
      const r = await api.put("/notifications/role-settings", { changes });
      if (r && r.success) { apply(r); setDraft({}); setMsg({ ok: true, text: t("settings.notif_roles_saved", { n: r.changed || 0 }) }); }
      else setMsg({ ok: false, text: (r && r.message) || t("settings.notif_roles_save_failed") });
    } catch (_) { setMsg({ ok: false, text: t("settings.notif_roles_save_failed") }); }
    setSaving(false);
  };

  const COLW = 96;
  const stickyTd = { position: "sticky", left: 0, zIndex: 1, minWidth: 300, maxWidth: 360, padding: "10px 14px", borderBottom: `1px solid ${T.borderLight}`, borderRight: `1px solid ${T.border}`, textAlign: "left" };
  const tdCell = { width: COLW, minWidth: COLW, padding: "8px 4px", borderBottom: `1px solid ${T.borderLight}`, textAlign: "center" };
  // Ek khaana: ✓ / – (module me kuch) / khaali. Amber bindu = default se alag,
  // halka amber = abhi save nahi hua.
  const box = ({ on, mixed, changed, differ, title, onClick, key }) => (
    <td key={key} style={{ ...tdCell, background: changed ? T.amberSoft : undefined }}>
      <button type="button" title={title} disabled={!canEdit} onClick={onClick}
        style={{ position: "relative", width: 20, height: 20, borderRadius: 5, border: `1.5px solid ${on || mixed ? T.blue : "#CBD5E1"}`, background: on ? T.blue : mixed ? T.blueSoft : "white", color: on ? "white" : T.blue, fontSize: 13, fontWeight: 700, lineHeight: "16px", padding: 0, cursor: canEdit ? "pointer" : "default" }}>
        {on ? "✓" : mixed ? "–" : ""}
        {differ && <span style={{ position: "absolute", top: -4, right: -4, width: 7, height: 7, borderRadius: "50%", background: T.amber, border: "1.5px solid white" }} />}
      </button>
    </td>
  );

  return (
    <div>
      <SectionCard
        title={t("settings.notif_roles_title")}
        desc={t("settings.notif_roles_desc")}
        action={canEdit && (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {dirty > 0 && <button onClick={() => setDraft({})} disabled={saving}
              style={{ padding: "8px 12px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.card, color: T.textMid, fontSize: 12.5, cursor: "pointer" }}>{t("settings.notif_roles_discard")}</button>}
            <button onClick={save} disabled={saving || !dirty}
              style={{ padding: "8px 18px", borderRadius: 8, background: T.blue, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : dirty ? "pointer" : "default", opacity: saving || !dirty ? 0.5 : 1 }}>
              {saving ? t("common.saving") : t("common.save")}
            </button>
          </div>
        )}>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16, fontSize: 12, color: T.textMid, padding: "4px 0" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: T.amber }} />{t("settings.notif_roles_differs", { n: differs })}
          </span>
          {dirty > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: T.amberSoft, border: `1px solid ${T.amber}` }} />{t("settings.notif_roles_unsaved", { n: dirty })}
          </span>}
          {canEdit && differs > 0 && <button onClick={resetAll} disabled={saving}
            style={{ border: "none", background: "transparent", color: T.blue, fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0 }}>{t("settings.notif_roles_reset")}</button>}
          {!canEdit && <span style={{ color: T.textLight }}>{t("settings.notif_roles_readonly")}</span>}
          {msg && <span style={{ color: msg.ok ? T.green : T.red, fontWeight: 600 }}>{msg.text}</span>}
        </div>
      </SectionCard>

      {!roles.length ? (
        <div style={{ padding: 20, textAlign: "center", fontSize: 13, color: T.textLight }}>{t("settings.notif_roles_no_roles")}</div>
      ) : (
        <div style={{ background: T.card, borderRadius: T.radius, border: `1px solid ${T.border}`, boxShadow: T.shadow, overflow: "auto", maxHeight: "calc(100vh - 330px)" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ ...stickyTd, zIndex: 3, top: 0, background: T.card, fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: "0.5px", borderBottom: `1px solid ${T.border}` }}>
                  {t("settings.notif_roles_col_notif")}
                </th>
                {roles.map(r => (
                  <th key={r.id} style={{ ...tdCell, position: "sticky", top: 0, zIndex: 2, background: T.card, fontSize: 11.5, fontWeight: 650, color: T.textMid, borderBottom: `1px solid ${T.border}` }}>{r.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {catalog.map(mod => {
                const evs = mod.events || [];
                const isOpen = !!open[mod.module];
                return (
                  <Fragment key={mod.module}>
                    <tr>
                      <td onClick={() => setOpen(o => ({ ...o, [mod.module]: !o[mod.module] }))}
                        style={{ ...stickyTd, background: T.bg, cursor: "pointer" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ display: "flex", transform: isOpen ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}><IcChevR size={13} color={T.textLight} /></span>
                          <span style={{ fontWeight: 700, color: T.text }}>{mod.label}</span>
                          <span style={{ fontSize: 11.5, color: T.textLight }}>{evs.length}</span>
                        </div>
                      </td>
                      {roles.map(r => {
                        const on = evs.filter(e => cur(r.id, e.type)).length;
                        const all = on === evs.length && on > 0;
                        return box({
                          key: r.id, on: all, mixed: on > 0 && !all,
                          changed: evs.some(e => (r.id + "|" + e.type) in draft),
                          differ: evs.some(e => cur(r.id, e.type) !== def(r.id, e.type)),
                          title: `${r.name} · ${mod.label}: ${on}/${evs.length}`,
                          onClick: () => putCells(evs.map(e => [r.id, e.type, !all])),
                        });
                      })}
                    </tr>
                    {isOpen && evs.map(ev => {
                      const selfOff = ev.byRole ? [] : roles.filter(r => !cur(r.id, ev.type));
                      return (
                        <tr key={ev.type}>
                          <td style={{ ...stickyTd, background: T.card, paddingLeft: 35 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span style={{ fontWeight: 600, color: T.text }}>{ev.label}</span>
                              {!ev.byRole && <span style={{ fontSize: 10.5, fontWeight: 600, color: T.teal, background: T.tealSoft, borderRadius: 4, padding: "1px 6px" }}>{t("settings.notif_roles_self_chip")}</span>}
                            </div>
                            {ev.desc && <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 2 }}>{ev.desc}</div>}
                            {selfOff.length > 0 && <div style={{ fontSize: 11.5, color: T.amber, marginTop: 3 }}>{t("settings.notif_roles_self_off_warn", { roles: selfOff.map(r => r.name).join(", ") })}</div>}
                          </td>
                          {roles.map(r => {
                            const d = def(r.id, ev.type);
                            const tip = !ev.byRole ? t("settings.notif_roles_tip_self") : d ? t("settings.notif_roles_tip_def_on") : t("settings.notif_roles_tip_def_off");
                            const v = cur(r.id, ev.type);
                            return box({
                              key: r.id, on: v, mixed: false,
                              changed: (r.id + "|" + ev.type) in draft,
                              differ: v !== d,
                              title: `${r.name} — ${tip}`,
                              onClick: () => putCells([[r.id, ev.type, !v]]),
                            });
                          })}
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// NUMBER SEQUENCES (unchanged)
// ═══════════════════════════════════════════════════════════════════════
function NumberSequences() {
  const sequences = [
    { module: "Purchase Order", prefix: "GB-PO", year: true, digits: 4, next: "GB-PO-2026-0047", reset: "Yearly" },
    { module: "Material Request", prefix: "GB-MR", year: true, digits: 4, next: "GB-MR-2026-0112", reset: "Yearly" },
    { module: "Invoice", prefix: "GB-INV", year: true, digits: 4, next: "GB-INV-2026-0023", reset: "Yearly" },
    { module: "RFQ", prefix: "GB-RFQ", year: false, digits: 5, next: "GB-RFQ-00089", reset: "Never" },
    { module: "Expense Voucher", prefix: "GB-EXP", year: true, digits: 4, next: "GB-EXP-2026-0201", reset: "Yearly" },
    { module: "Challan", prefix: "GB-CH", year: true, digits: 4, next: "GB-CH-2026-0034", reset: "Yearly" },
    { module: "Payment Receipt", prefix: "GB-REC", year: true, digits: 4, next: "GB-REC-2026-0015", reset: "Yearly" },
  ];
  return (
    <SectionCard title="Auto Number Sequences" desc="Configure automatic numbering for all transaction types" action={<SaveBtn />}>
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>
            {["Module","Prefix","Year","Digits","Reset","Next"].map(h => <th key={h} style={{ textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 700, color: T.textLight, borderBottom: `2px solid ${T.border}`, textTransform: "uppercase", letterSpacing: "0.5px" }}>{h}</th>)}
            <th style={{ width: 40, borderBottom: `2px solid ${T.border}` }} />
          </tr></thead>
          <tbody>{sequences.map((s, i) => (
            <tr key={i} style={{ borderBottom: `1px solid ${T.borderLight}` }}>
              <td style={{ padding: "12px", fontWeight: 600, color: T.text }}>{s.module}</td>
              <td style={{ padding: "12px" }}><code style={{ fontSize: 12, background: T.borderLight, padding: "3px 8px", borderRadius: 4, color: T.blue, fontWeight: 600 }}>{s.prefix}</code></td>
              <td style={{ padding: "12px", textAlign: "center" }}>{s.year ? <IcCheck size={16} color={T.green} /> : <span style={{ color: T.textLight }}>—</span>}</td>
              <td style={{ padding: "12px", color: T.textMid }}>{s.digits}</td>
              <td style={{ padding: "12px" }}><Badge text={s.reset} color={s.reset === "Yearly" ? T.blue : T.textMid} bg={s.reset === "Yearly" ? T.blueSoft : T.borderLight} /></td>
              <td style={{ padding: "12px" }}><code style={{ fontSize: 12.5, fontWeight: 600, color: T.green, fontFamily: "monospace" }}>{s.next}</code></td>
              <td style={{ padding: "12px" }}><button style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }}><IcEdit size={14} color={T.textLight} /></button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </SectionCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// AUDIT SETTINGS (unchanged)
// ═══════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════
// AUDIT TRAIL — company ka apna log (admin ke liye)
//
// Pehle yahan sirf DIKHAWE ke 4 toggle the (onChange khali, value hardcoded
// true) aur ek retention dropdown — koi asli log kahin nahi. Log to hamesha
// se ban raha tha (audit_logs), par dikhta sirf SaaS-admin panel me tha,
// jahan company ka admin ja hi nahi sakta. Ab wahi log yahan hai — apni hi
// company ka, filter/khoj ke saath, aur click par poora byora.
// ═══════════════════════════════════════════════════════════════════════
const ACTION_COLOUR = {
  CREATE: [T.green, T.greenSoft], UPDATE: [T.blue, T.blueSoft],
  DELETE: [T.red, T.redSoft], LOGIN: [T.purple, T.purpleSoft],
  IMPORT: [T.teal, T.blueSoft], EXPORT: [T.teal, T.blueSoft],
};
const actionStyle = (a) => ACTION_COLOUR[String(a || "").toUpperCase()] || [T.amber, T.amberSoft];
const auditTime = (v) => {
  if (!v) return "--";
  const d = new Date(v);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: true });
};
// details JSON ko padhne layak banao — "type: material_purchase, amount: 22800"
const detailBits = (d) => {
  let o = d;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch (e) { return [["", o]]; } }
  if (!o || typeof o !== "object") return [];
  return Object.entries(o).map(([k, v]) => [k,
    v === null || v === undefined ? "--"
      : typeof v === "object" ? JSON.stringify(v) : String(v)]);
};

// Log kis JAGAH ka hai — "role #73" se kisi ko pata nahi chalta, par
// "Settings > Roles" se turant. entity_type ka pehla milta-julta tukda
// dekhte hain; na mile to entity_type hi (jhooth nahi bolna).
const AUDIT_WHERE = [
  [/^tender_alignment|^alignment/, "Tenders > Map"],
  [/^tender_boq|^boq/, "Tenders > BOQ"],
  [/^tender_measurement|^ra_bill|^measurement/, "Tenders > MB / RA Bill"],
  [/^tender/, "Tenders"],
  [/^project_task|^task/, "Projects > Task"],
  [/^dpr/, "Projects > DPR"],
  [/^project/, "Projects"],
  [/^transaction|^payment|^wallet|^settlement/, "Finance"],
  [/^party|^client|^vendor/, "Finance > Party"],
  [/^customer_invoice|^invoice|^estimate/, "Billing"],
  [/^mr\b|^material_request|^po\b|^purchase|^rfq|^quotation/, "Procurement"],
  [/^grn|^wh_|^warehouse|^stock|^material/, "Store"],
  [/^attendance|^punch|^geofence/, "Attendance"],
  [/^payroll|^salary|^advance/, "Payroll"],
  [/^staff|^user|^role|^permission/, "Team & HR"],
  [/^equipment|^machinery|^fuel/, "Machinery & Fuel"],
  [/^subcon|^wo_/, "Sub-Con"],
  [/^design|^drawing/, "Design"],
  [/^lead|^crm/, "CRM"],
  [/^trip/, "Trips"],
  [/^mom|^meeting/, "MOM"],
  [/^structure/, "Tenders > Map"],
  [/^item$|^pending_pr/, "Store"],
  [/^ra-bill|^mb-commit/, "Tenders > MB / RA Bill"],
  [/^change-route/, "Trips"],
  [/^practice/, "Settings"],
  [/^chat|^bot_|^kb_gap/, "Sahayak AI"],
  [/^expense|^p2p|^topup|^account|^pending_bill|^mark-deposited|^receive-payment/, "Finance"],
  [/^ping|^presence/, "Live Location"],
  [/^fleet|^truck|^route|^load|^unload/, "Trips"],
  [/^service|^meter/, "Machinery & Fuel"],
  [/^store|^bundle|^batche|^add-stock|^reservation|^uom|^item/, "Store"],
  [/^worker|^labour_vendor/, "Sub-Con"],
  [/^categorie|^work-categorie|^master|^construction-type|^citie|^template/, "Master / Library"],
  [/^document/, "Documents"],
  [/^photo/, "Photos"],
  [/^customer-estimate/, "Billing"],
  [/^saas|^subscription|^client_subscription/, "SaaS Admin"],
  [/^rate|^labour-rate|^quoted-rate/, "Rates"],
  [/^company|^switch-company|^setting/, "Settings"],
];
// Bahut jagah logAudit me entity ki jagah URL ka tukda chala gaya hai —
// "submit", "approve", "read" koi JAGAH nahi, kaam ka naam hai. Aise par
// chip dikhana jhooth hoga, isliye khali lautate hain (UI chip chhod deta).
const AUDIT_ACTIONISH = /^(submit|approve|approve-rate|reject|reject-rate|confirm|confirm-receivable|reject-receivable|read|read-all|apply|apply-template|apply-library-stage|cancel|cancel-booking|execute|resolve|snooze|transfer|revert|revert-paid|edit|rename|new|duplicate|sync|sync-task|run|commit|preview|ignore|accept|activate|load-photo|unload-photo|pay|mark-paid|review|request|request-change|receive|issue|link|link-project|import|import-kml|extract|analyze|transcribe|ai-suggest|ai-apply|ai-plan|auto|auto-bill|auto-bill-sweep|seed|seed-demo|test|snapshot|percent|progres|statu|action|bulk|usage|discus|feedback|profile|pref|preference|language|user_language|change-password|assign-company|create-company|check-merger-eligibility|complete-sale|log-visit|job-cancel|factory-reset|recycle-bin|permanent-delete|relink-bill|send-to-procurement|pass-to-procurement|issue-from-procurement|ask-clarification|reply-clarification|billing-method|photo-policy|feature-type|line|stage|order|customer|prospect|premium|customization|amendment|addon|package|workflow|return|instrument)$/;
const auditWhere = (et) => {
  const s = String(et || "").toLowerCase();
  for (const [re, label] of AUDIT_WHERE) if (re.test(s)) return label;
  if (AUDIT_ACTIONISH.test(s)) return "";        // ye jagah hai hi nahi
  return s.replace(/[_-]/g, " ") || "";
};
function AuditSettings() {
  const [rows, setRows] = useState([]);
  const [facets, setFacets] = useState({ actions: [], entities: [], users: [] });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ action: "", entity_type: "", user_id: "", q: "", from_date: "", to_date: "" });
  const [open, setOpen] = useState(null);   // { log, timeline, same_day_by_user }
  const [openBusy, setOpenBusy] = useState(false);

  const load = (p = page) => {
    setLoading(true); setErr("");
    const qs = new URLSearchParams({ page: String(p), limit: "50" });
    Object.entries(f).forEach(([k, v]) => { if (v) qs.set(k, v); });
    api("/saas-admin/my-audit-logs?" + qs.toString()).then(res => {
      setLoading(false);
      if (!res?.success) { setErr(res?.message || "Log nahi mila"); return; }
      setRows(res.data || []); setTotal(res.total || 0); setPages(res.pages || 1);
      if (res.facets) setFacets(res.facets);
    }).catch(() => { setLoading(false); setErr("Log nahi mila"); });
  };
  useEffect(() => { setPage(1); load(1); /* eslint-disable-next-line */ }, [f.action, f.entity_type, f.user_id, f.from_date, f.to_date]);
  useEffect(() => { load(page); /* eslint-disable-next-line */ }, [page]);

  const openLog = async (id) => {
    setOpenBusy(true);
    const res = await api("/saas-admin/my-audit-logs/" + id).catch(() => null);
    setOpenBusy(false);
    if (res?.success) setOpen(res.data);
  };

  const sel = (label, key, options, ph) => (
    <PickSelect value={f[key]} onChange={e => setF(x => ({ ...x, [key]: e.target.value }))}
      style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid " + T.border, fontSize: 12.5,
        fontFamily: "inherit", background: T.card, color: T.text, minWidth: 130 }}>
      <option value="">{ph}</option>
      {options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
    </PickSelect>
  );

  return (
    <div>
      <SectionCard title="Audit Trail" desc={total ? (total.toLocaleString("en-IN") + " kaam darj hain — kisne, kab, kya kiya") : "Kisne, kab, kya kiya"}
        action={<button onClick={() => load(page)} style={{ padding: "7px 13px", borderRadius: 8, border: "1px solid " + T.border, background: T.card, fontSize: 12.5, fontWeight: 600, color: T.text, cursor: "pointer", fontFamily: "inherit" }}>Refresh</button>}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", paddingBottom: 12 }}>
          {sel("Kaam", "action", facets.actions.map(a => ({ v: a, l: a })), "Sab kaam")}
          {sel("Cheez", "entity_type", facets.entities.map(e => ({ v: e, l: e })), "Sab cheezein")}
          {sel("Kisne", "user_id", facets.users.map(u => ({ v: String(u.id), l: u.name + " (" + u.n + ")" })), "Sab log")}
          <input type="date" value={f.from_date} onChange={e => setF(x => ({ ...x, from_date: e.target.value }))}
            style={{ padding: "6px 9px", borderRadius: 8, border: "1px solid " + T.border, fontSize: 12.5, fontFamily: "inherit", background: T.card, color: T.text }} />
          <span style={{ fontSize: 12, color: T.textLight }}>se</span>
          <input type="date" value={f.to_date} onChange={e => setF(x => ({ ...x, to_date: e.target.value }))}
            style={{ padding: "6px 9px", borderRadius: 8, border: "1px solid " + T.border, fontSize: 12.5, fontFamily: "inherit", background: T.card, color: T.text }} />
          <input value={f.q} onChange={e => setF(x => ({ ...x, q: e.target.value }))}
            onKeyDown={e => { if (e.key === "Enter") { setPage(1); load(1); } }}
            placeholder="dhoondo — naam, cheez, id, byora…"
            style={{ flex: 1, minWidth: 190, padding: "7px 11px", borderRadius: 8, border: "1px solid " + T.border, fontSize: 12.5, fontFamily: "inherit", background: T.card, color: T.text }} />
          {(f.action || f.entity_type || f.user_id || f.q || f.from_date || f.to_date) && (
            <button onClick={() => { setF({ action: "", entity_type: "", user_id: "", q: "", from_date: "", to_date: "" }); }}
              style={{ padding: "7px 11px", borderRadius: 8, border: "1px solid " + T.border, background: T.card, fontSize: 12.5, color: T.textLight, cursor: "pointer", fontFamily: "inherit" }}>Saaf karo</button>
          )}
        </div>

        {err && <div style={{ padding: "10px 12px", background: T.redSoft, color: T.red, borderRadius: 8, fontSize: 12.5, marginBottom: 10 }}>{err}</div>}
        {loading && <div style={{ padding: "26px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>Load ho raha hai…</div>}
        {!loading && !rows.length && <div style={{ padding: "26px 0", textAlign: "center", fontSize: 13, color: T.textLight }}>Is chhaan-been par kuchh nahi mila.</div>}

        {!loading && rows.map(r => {
          const [c, bg] = actionStyle(r.action);
          const bits = detailBits(r.details);
          return (
            <div key={r.id} onClick={() => openLog(r.id)}
              style={{ display: "flex", alignItems: "center", gap: 11, padding: "9px 4px", borderBottom: "1px solid " + T.border, cursor: "pointer" }}
              onMouseEnter={e => e.currentTarget.style.background = T.cardHover}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: c, background: bg, padding: "3px 8px", borderRadius: 5, minWidth: 62, textAlign: "center", flexShrink: 0 }}>{r.action}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: T.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {!!auditWhere(r.entity_type) && <span style={{ fontSize: 10.5, fontWeight: 700, color: T.blue, background: T.blueSoft, padding: "2px 7px", borderRadius: 5, marginRight: 7 }}>{auditWhere(r.entity_type)}</span>}
                  {r.entity_type}{r.entity_id ? " #" + r.entity_id : ""}
                </div>
                <div style={{ fontSize: 11.5, color: T.textLight, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {bits.slice(0, 3).map(([k, v]) => (k ? k + ": " + v : v)).join(" · ") || "--"}
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 12.5, color: T.text, fontWeight: 600 }}>{r.user_name || ("User #" + r.user_id)}</div>
                <div style={{ fontSize: 11, color: T.textLight }}>{auditTime(r.created_at)}</div>
              </div>
            </div>
          );
        })}

        {!loading && pages > 1 && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, paddingTop: 14 }}>
            <button disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid " + T.border, background: T.card, fontSize: 12.5, cursor: page <= 1 ? "not-allowed" : "pointer", opacity: page <= 1 ? 0.5 : 1, fontFamily: "inherit", color: T.text }}>Pichhla</button>
            <span style={{ fontSize: 12.5, color: T.textLight }}>{page} / {pages}</span>
            <button disabled={page >= pages} onClick={() => setPage(p => Math.min(pages, p + 1))}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid " + T.border, background: T.card, fontSize: 12.5, cursor: page >= pages ? "not-allowed" : "pointer", opacity: page >= pages ? 0.5 : 1, fontFamily: "inherit", color: T.text }}>Agla</button>
          </div>
        )}
      </SectionCard>

      <Modal open={!!open} onClose={() => setOpen(null)} width={640}
        title={open ? (open.log.action + " — " + open.log.entity_type + (open.log.entity_id ? " #" + open.log.entity_id : "")) : ""}
        desc={open ? (open.log.user_name || ("User #" + open.log.user_id)) + " · " + auditTime(open.log.created_at) : ""}>
        {open && (<div style={{ padding: "4px 2px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
            {[["Kis jagah", auditWhere(open.log.entity_type) || "--"],
              ["Kisne", open.log.user_name || ("User #" + open.log.user_id)],
              ["Kab", auditTime(open.log.created_at)],
              ["Kahan se (IP)", open.log.ip_address || "--"],
              ["Us din isi aadmi ke kaam", String(open.same_day_by_user || 0)]].map(([k, v]) => (
              <div key={k} style={{ background: T.bg, borderRadius: 8, padding: "8px 11px" }}>
                <div style={{ fontSize: 10.5, color: T.textLight, textTransform: "uppercase", letterSpacing: ".4px", fontWeight: 700 }}>{k}</div>
                <div style={{ fontSize: 13, color: T.text, fontWeight: 600, wordBreak: "break-all" }}>{v}</div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 11.5, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px", marginBottom: 7 }}>Byora</div>
          {detailBits(open.log.details).length ? (
            <div style={{ border: "1px solid " + T.border, borderRadius: 9, overflow: "hidden", marginBottom: 16 }}>
              {detailBits(open.log.details).map(([k, v], i) => (
                <div key={k + i} style={{ display: "flex", gap: 10, padding: "7px 11px", borderTop: i ? "1px solid " + T.border : "none" }}>
                  <span style={{ fontSize: 12, color: T.textLight, minWidth: 130, flexShrink: 0 }}>{k || "value"}</span>
                  <span style={{ fontSize: 12.5, color: T.text, fontWeight: 600, wordBreak: "break-word" }}>{v}</span>
                </div>
              ))}
            </div>
          ) : <div style={{ fontSize: 12.5, color: T.textLight, marginBottom: 16 }}>Is kaam ka koi alag byora darj nahi hua.</div>}

          {open.timeline && open.timeline.length > 1 && (<>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px", marginBottom: 7 }}>
              Isi cheez par aur kya hua ({open.timeline.length})
            </div>
            <div style={{ border: "1px solid " + T.border, borderRadius: 9, overflow: "hidden", maxHeight: 260, overflowY: "auto" }}>
              {open.timeline.map((tl, i) => {
                const [c2, bg2] = actionStyle(tl.action);
                return (
                  <div key={tl.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 11px",
                    borderTop: i ? "1px solid " + T.border : "none", background: tl.id === open.log.id ? T.blueSoft : "transparent" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: c2, background: bg2, padding: "2px 7px", borderRadius: 5, minWidth: 58, textAlign: "center" }}>{tl.action}</span>
                    <span style={{ fontSize: 12.5, color: T.text, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tl.user_name || "--"}</span>
                    <span style={{ fontSize: 11.5, color: T.textLight, flexShrink: 0 }}>{auditTime(tl.created_at)}</span>
                  </div>
                );
              })}
            </div>
          </>)}
        </div>)}
      </Modal>
      {openBusy && <div style={{ position: "fixed", inset: 0, zIndex: 9998 }} />}
    </div>
  );
}
// ═══════════════════════════════════════════════════════════════════════
// FEATURE REQUESTS (Phase 3 — customer side)
// ═══════════════════════════════════════════════════════════════════════
function FeatureRequests() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title:"", description:"", module:"", priority:"medium" });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const load = () => {
    setLoading(true);
    api("/saas-admin/my-feature-requests").then(res => {
      if (res.success) setRows(res.data || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!form.title.trim()) { setToast({ msg:"Title required", ok:false }); return; }
    setSaving(true);
    // api.post — body JSON banke jaata hai. Kachcha api() object ko
    // "[object Object]" bana deta tha aur har submit 500 par girta tha (CON-02).
    const res = await api.post("/saas-admin/my-feature-requests", form);
    setSaving(false);
    if (res.success) {
      setShowForm(false);
      setForm({ title:"", description:"", module:"", priority:"medium" });
      load();
      setToast({ msg:"Feature request submitted! We'll review it soon.", ok:true });
    } else {
      setToast({ msg: res.message || "Failed to submit", ok:false });
    }
  };

  const statusLabel = {
    new:"New", under_review:"Under Review", planned:"Planned",
    in_development:"In Development", shipped:"Shipped ✓", rejected:"Rejected"
  };
  const statusColor = {
    new:"#64748B", under_review:"#7C3AED", planned:"#0891B2",
    in_development:"#2563EB", shipped:"#059669", rejected:"#DC2626"
  };
  const priorityColor = { critical:"#DC2626", high:"#D97706", medium:"#2563EB", low:"#64748B" };

  return (
    <div>
      {toast && (
        <div style={{ position:"fixed", top:20, right:20, zIndex:600, padding:"12px 18px", borderRadius:10,
          background: toast.ok ? "#ECFDF5" : "#FEF2F2", border:`1px solid ${toast.ok ? "#A7F3D0" : "#FECACA"}`,
          color: toast.ok ? "#059669" : "#DC2626", fontSize:12, fontWeight:600, boxShadow:"0 8px 24px rgba(0,0,0,0.08)" }}
          onClick={() => setToast(null)}>
          {toast.msg}
        </div>
      )}

      <SectionCard
        title="Request a Feature"
        desc="Tell us what you'd like to see in Construction Manager. We review every request."
        action={
          <button onClick={() => setShowForm(true)}
            style={{ padding:"8px 14px", background: T.blue, color:"white", border:"none", borderRadius:8, fontSize:12, fontWeight:600, cursor:"pointer", display:"flex", alignItems:"center", gap:6, fontFamily:"inherit" }}>
            <IcPlus size={14} color="white"/> New Request
          </button>
        }
      >
        {loading && <div style={{ padding:30, textAlign:"center", color:T.textLight, fontSize:12 }}>Loading your requests...</div>}
        {!loading && rows.length === 0 && (
          <div style={{ padding:"40px 20px", textAlign:"center" }}>
            <div style={{ fontSize:40, marginBottom:8 }}>💡</div>
            <div style={{ fontSize:14, fontWeight:600, color:T.text, marginBottom:4 }}>No requests yet</div>
            <div style={{ fontSize:12, color:T.textLight }}>Click "New Request" to submit your first feature idea.</div>
          </div>
        )}
        {!loading && rows.map(r => (
          <div key={r.id} style={{ padding:"14px 16px", borderBottom:`1px solid ${T.border}`, display:"flex", alignItems:"flex-start", gap:12 }}>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:13, fontWeight:700, color:T.text, marginBottom:3 }}>{r.title}</div>
              {r.description && <div style={{ fontSize:11.5, color:T.textMid, marginBottom:6, whiteSpace:"pre-wrap" }}>{r.description}</div>}
              <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:10, color:T.textLight, flexWrap:"wrap" }}>
                <span>By {r.user_name}</span>
                <span>·</span>
                <span>{new Date(r.created_at).toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" })}</span>
                {r.module && <><span>·</span><span style={{ textTransform:"capitalize" }}>{r.module}</span></>}
              </div>
              {r.admin_notes && (
                <div style={{ marginTop:8, padding:"8px 10px", background:"#F0F9FF", border:"1px solid #BAE6FD", borderRadius:6, fontSize:11, color:"#075985" }}>
                  <strong>Admin reply:</strong> {r.admin_notes}
                </div>
              )}
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:5, alignItems:"flex-end", flexShrink:0 }}>
              <span style={{ fontSize:10, fontWeight:700, padding:"3px 9px", borderRadius:10, background: statusColor[r.status]+"18", color: statusColor[r.status] }}>
                {statusLabel[r.status]}
              </span>
              <span style={{ fontSize:9, fontWeight:600, padding:"2px 7px", borderRadius:8, background: priorityColor[r.priority]+"15", color: priorityColor[r.priority], textTransform:"uppercase" }}>
                {r.priority}
              </span>
            </div>
          </div>
        ))}
      </SectionCard>

      <Modal open={showForm} onClose={() => setShowForm(false)} title="New Feature Request" desc="Describe what you'd like us to build" width={560}>
        <div style={{ display:"flex", flexDirection:"column", gap:14, padding:"4px 0" }}>
          <FormField label="Title *" value={form.title} onChange={v => setForm(p=>({...p, title:v}))} placeholder="e.g. Bulk import materials from Excel"/>
          <div>
            <label style={{ display:"block", fontSize:11, fontWeight:600, color:T.textMid, marginBottom:6 }}>Description</label>
            <textarea value={form.description} onChange={e => setForm(p=>({...p, description:e.target.value}))}
              placeholder="Explain the use case, the problem it solves, and any ideas for how it should work..."
              style={{ width:"100%", minHeight:110, padding:"10px 12px", border:`1px solid ${T.border}`, borderRadius:8, fontSize:12.5, color:T.text, background:T.card, outline:"none", fontFamily:"inherit", resize:"vertical", boxSizing:"border-box" }}/>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
            <FormSelect label="Module" value={form.module} onChange={v => setForm(p=>({...p, module:v}))}
              options={[
                { value:"", label:"— Any / General —" },
                { value:"projects", label:"Projects" },
                { value:"finance", label:"Finance" },
                { value:"procurement", label:"Procurement" },
                { value:"warehouse", label:"Store" },
                { value:"payroll", label:"Payroll" },
                { value:"crm", label:"CRM" },
                { value:"reports", label:"Reports" },
                { value:"mom", label:"Meetings/MOM" },
                { value:"settings", label:"Settings" },
              ]}/>
            <FormSelect label="Priority" value={form.priority} onChange={v => setForm(p=>({...p, priority:v}))}
              options={[
                { value:"low", label:"Low — nice to have" },
                { value:"medium", label:"Medium — would help" },
                { value:"high", label:"High — important" },
                { value:"critical", label:"Critical — blocker" },
              ]}/>
          </div>
          <div style={{ display:"flex", gap:10, marginTop:6 }}>
            <button onClick={() => setShowForm(false)}
              style={{ flex:1, padding:"10px", background:T.card, border:`1px solid ${T.border}`, borderRadius:8, fontSize:12.5, fontWeight:600, color:T.textMid, cursor:"pointer", fontFamily:"inherit" }}>
              Cancel
            </button>
            <button onClick={submit} disabled={saving}
              style={{ flex:2, padding:"10px", background:T.blue, border:"none", borderRadius:8, fontSize:12.5, fontWeight:700, color:"white", cursor: saving ? "not-allowed" : "pointer", fontFamily:"inherit", opacity: saving ? 0.7 : 1 }}>
              {saving ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// ATTENDANCE SETTINGS
// ═══════════════════════════════════════════════════════════════════════
const ATT_KEY = "gb_att_settings";
const ATT_DEFAULT = {
  company: { mode: "name", paymentCycle: "monthly" },
  subcon:  { mode: "count" },
  vendor:  { mode: "count", trackPayment: true },
};

function AttendanceSettings() {
  const [s, setS] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem(ATT_KEY)||"{}");
      return { company:{...ATT_DEFAULT.company,...(saved.company||{})}, subcon:{...ATT_DEFAULT.subcon,...(saved.subcon||{})}, vendor:{...ATT_DEFAULT.vendor,...(saved.vendor||{})} };
    } catch { return { ...ATT_DEFAULT }; }
  });
  const [saved, setSaved] = useState(false);

  // Teeno mode ab company_prefs me rehte hain. localStorage sirf pehla
  // rang bharne ke liye bacha hai (screen turant dikh jaye) — sach server
  // ka hai, kyunki phone ko browser ka localStorage kabhi nahi milta aur
  // wahi wajah thi ki app aur web alag-alag tareeke se hazri maangte the.
  useEffect(() => {
    api.get("/settings/prefs").then(r => {
      const rows = (r?.success && Array.isArray(r.data)) ? r.data : [];
      const v = (k) => (rows.find(x => x.key === k) || {}).value;
      if (!v("att_company_mode")) return;
      setS(p => ({
        company: { ...p.company, mode: v("att_company_mode") },
        subcon:  { ...p.subcon,  mode: v("att_subcon_mode")  },
        vendor:  { ...p.vendor,  mode: v("att_vendor_mode")  },
      }));
    }).catch(() => {});
  }, []);

  const updC = (k,v) => setS(p=>({...p,company:{...p.company,[k]:v}}));
  const updS = (k,v) => setS(p=>({...p,subcon:{...p.subcon,[k]:v}}));
  const updV = (k,v) => setS(p=>({...p,vendor:{...p.vendor,[k]:v}}));

  const saveSettings = async () => {
    // Mode server par. Payment cycle aur "track vendor payment" abhi
    // localStorage me hi hain — unka koi server-side catalogue nahi hai,
    // aur unhe bhi bina zaroorat ke uthana is kaam ka hissa nahi tha.
    localStorage.setItem(ATT_KEY, JSON.stringify(s));
    const r = await api.put("/settings/prefs", {
      att_company_mode: s.company.mode,
      att_subcon_mode:  s.subcon.mode,
      att_vendor_mode:  s.vendor.mode,
    }).catch(() => null);
    if (!r?.success) { window.alert(r?.message || "Setting server par save nahi hui — dobara try karo"); return; }
    setSaved(true); setTimeout(()=>setSaved(false), 2000);
  };

  const ModeToggle = ({ value, onChange }) => (
    <div style={{display:"flex",gap:6}}>
      {[{v:"name",l:"👤 Name-wise"},{v:"count",l:"🔢 Count"}].map(opt=>(
        <button key={opt.v} onClick={()=>onChange(opt.v)}
          style={{padding:"9px 18px",borderRadius:8,border:`1.5px solid ${value===opt.v?T.blue:T.border}`,background:value===opt.v?T.blueSoft:"white",color:value===opt.v?T.blue:T.textMid,fontSize:13,fontWeight:value===opt.v?700:400,cursor:"pointer",fontFamily:T.font}}>
          {opt.l}
        </button>
      ))}
    </div>
  );

  return (
    <div>
      {/* Company Labour */}
      <SectionCard title="Company Labour" desc="Workers directly employed and paid by the company">
        <div style={{marginBottom:20}}>
          <div style={{fontSize:12,fontWeight:600,color:T.textMid,marginBottom:8}}>Attendance Mode</div>
          <ModeToggle value={s.company.mode} onChange={v=>updC("mode",v)} />
          <div style={{fontSize:11,color:T.textLight,marginTop:6}}>
            {s.company.mode==="name" ? "Mark P / A / H for each registered worker with hours and overtime" : "Enter total count per skill type each day"}
          </div>
        </div>
        <div>
          <div style={{fontSize:12,fontWeight:600,color:T.textMid,marginBottom:8}}>Payment Cycle</div>
          <div style={{display:"flex",gap:6}}>
            {[{v:"weekly",l:"Weekly"},{v:"15day",l:"15-Day"},{v:"monthly",l:"Monthly"}].map(opt=>(
              <button key={opt.v} onClick={()=>updC("paymentCycle",opt.v)}
                style={{padding:"9px 18px",borderRadius:8,border:`1.5px solid ${s.company.paymentCycle===opt.v?T.blue:T.border}`,background:s.company.paymentCycle===opt.v?T.blueSoft:"white",color:s.company.paymentCycle===opt.v?T.blue:T.textMid,fontSize:13,fontWeight:s.company.paymentCycle===opt.v?700:400,cursor:"pointer",fontFamily:T.font}}>
                {opt.l}
              </button>
            ))}
          </div>
          <div style={{fontSize:11,color:T.textLight,marginTop:6}}>
            Payment summary will group by {s.company.paymentCycle==="weekly"?"week (Mon–Sun)":s.company.paymentCycle==="15day"?"fortnight (1–15 & 16–month-end)":"calendar month"}
          </div>
        </div>
      </SectionCard>

      {/* Subcon Labour */}
      <SectionCard title="Subcontractor Labour" desc="Workers deployed by subcontractors — no direct payment by company">
        <div>
          <div style={{fontSize:12,fontWeight:600,color:T.textMid,marginBottom:8}}>Attendance Mode</div>
          <ModeToggle value={s.subcon.mode} onChange={v=>updS("mode",v)} />
          <div style={{fontSize:11,color:T.textLight,marginTop:6}}>
            {s.subcon.mode==="name" ? "Register workers under each subcontractor, mark P / A / H daily" : "Enter total headcount by skill type per subcontractor"}
          </div>
        </div>
        <div style={{marginTop:14,padding:"10px 14px",borderRadius:8,background:"#FFF7ED",border:"1px solid #FED7AA",fontSize:12,color:"#92400E"}}>
          💡 No payment tracking for subcon labour — subcontractor handles worker wages.
        </div>
      </SectionCard>

      {/* Labour Vendor */}
      <SectionCard title="Labour Vendor" desc="Workers supplied by a vendor — company pays vendor directly">
        <div style={{marginBottom:16}}>
          <div style={{fontSize:12,fontWeight:600,color:T.textMid,marginBottom:8}}>Attendance Mode</div>
          <ModeToggle value={s.vendor.mode} onChange={v=>updV("mode",v)} />
          <div style={{fontSize:11,color:T.textLight,marginTop:6}}>
            {s.vendor.mode==="name" ? "Register workers under vendor, mark attendance — rate auto-calculates payment" : "Enter count per skill × agreed rate = daily payment due to vendor"}
          </div>
        </div>
        <ToggleRow icon={<IcDollar size={17} color={T.blue}/>} label="Track Vendor Payment" desc="Record payment due and mark as paid after releasing amount" value={s.vendor.trackPayment} onChange={v=>updV("trackPayment",v)} />
      </SectionCard>

      <div style={{display:"flex",justifyContent:"flex-end",alignItems:"center",gap:12,marginTop:4}}>
        {saved&&<span style={{fontSize:12,color:T.green,fontWeight:600}}>✓ Settings saved</span>}
        <button onClick={saveSettings}
          style={{padding:"11px 32px",borderRadius:8,background:T.blue,color:"white",fontSize:13,fontWeight:700,border:"none",cursor:"pointer",fontFamily:T.font}}>
          Save Attendance Settings
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// UI PREFERENCES (Appearance)
// ═══════════════════════════════════════════════════════════════════════
const LAYOUT_KEY = "gb_project_layout";
const LAYOUT_DEFAULT = "horizontal";

function UIPreferences() {
  const [layout, setLayout] = useState(() => {
    try { return localStorage.getItem(LAYOUT_KEY) || LAYOUT_DEFAULT; }
    catch { return LAYOUT_DEFAULT; }
  });
  const [savedFlag, setSavedFlag] = useState(false);

  const apply = (v) => {
    setLayout(v);
    try { localStorage.setItem(LAYOUT_KEY, v); } catch {}
    window.dispatchEvent(new CustomEvent("gb-layout-change", { detail: v }));
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1500);
  };

  const TopPreview = () => (
    <svg width="100%" height="84" viewBox="0 0 200 84" preserveAspectRatio="none">
      <rect x="0" y="0" width="200" height="84" fill="#FFFFFF"/>
      <rect x="0" y="0" width="200" height="22" fill="#1E293B"/>
      <rect x="6" y="7" width="40" height="3" rx="1" fill="#FFFFFF"/>
      <rect x="6" y="13" width="60" height="2" rx="1" fill="#FFFFFF" opacity="0.4"/>
      <rect x="0" y="22" width="200" height="14" fill="#F8F9FB"/>
      <rect x="6" y="27" width="20" height="4" rx="1" fill="#2563EB"/>
      <rect x="30" y="27" width="20" height="4" rx="1" fill="#9CA3AF"/>
      <rect x="54" y="27" width="20" height="4" rx="1" fill="#9CA3AF"/>
      <rect x="78" y="27" width="20" height="4" rx="1" fill="#9CA3AF"/>
      <rect x="102" y="27" width="20" height="4" rx="1" fill="#9CA3AF"/>
      <rect x="126" y="27" width="20" height="4" rx="1" fill="#9CA3AF"/>
      <rect x="150" y="27" width="20" height="4" rx="1" fill="#9CA3AF"/>
      <rect x="6" y="42" width="188" height="38" rx="2" fill="#F4F6F9"/>
    </svg>
  );

  const SidePreview = () => (
    <svg width="100%" height="84" viewBox="0 0 200 84" preserveAspectRatio="none">
      <rect x="0" y="0" width="200" height="84" fill="#FFFFFF"/>
      <rect x="0" y="0" width="56" height="84" fill="#1E293B"/>
      <rect x="6" y="6" width="44" height="4" rx="1" fill="#FFFFFF" opacity="0.85"/>
      <rect x="6" y="13" width="36" height="3" rx="1" fill="#FFFFFF" opacity="0.4"/>
      <rect x="3" y="22" width="50" height="6" rx="1" fill="#2563EB"/>
      <rect x="6" y="32" width="44" height="4" rx="1" fill="#FFFFFF" opacity="0.5"/>
      <rect x="6" y="40" width="44" height="4" rx="1" fill="#FFFFFF" opacity="0.5"/>
      <rect x="6" y="48" width="44" height="4" rx="1" fill="#FFFFFF" opacity="0.5"/>
      <rect x="6" y="56" width="44" height="4" rx="1" fill="#FFFFFF" opacity="0.5"/>
      <rect x="6" y="64" width="44" height="4" rx="1" fill="#FFFFFF" opacity="0.5"/>
      <rect x="62" y="6" width="132" height="14" rx="2" fill="#F8F9FB"/>
      <rect x="62" y="24" width="132" height="56" rx="2" fill="#F4F6F9"/>
    </svg>
  );

  const Option = ({ v, title, desc, preview }) => {
    const active = layout === v;
    return (
      <button onClick={() => apply(v)}
        style={{ flex: 1, textAlign: "left", padding: 0, border: `2px solid ${active ? T.blue : T.border}`, borderRadius: T.radius, background: T.card, cursor: "pointer", overflow: "hidden", transition: "all .15s", fontFamily: T.font, boxShadow: active ? `0 0 0 4px ${T.blue}15` : "none" }}>
        <div style={{ padding: "12px 14px", borderBottom: `1px solid ${T.borderLight}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: active ? T.blue : T.text }}>{title}</div>
          <div style={{ width: 18, height: 18, borderRadius: "50%", border: `2px solid ${active ? T.blue : T.border}`, background: active ? T.blue : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {active && <div style={{ width: 6, height: 6, borderRadius: "50%", background: "white" }} />}
          </div>
        </div>
        <div style={{ padding: 12, background: T.borderLight, lineHeight: 0 }}>{preview}</div>
        <div style={{ padding: "10px 14px 12px", fontSize: 11.5, color: T.textLight, lineHeight: 1.4 }}>{desc}</div>
      </button>
    );
  };

  return (
    <div>
      <SectionCard title="Project Page Layout" desc="Choose how project navigation tabs are displayed">
        <div style={{ display: "flex", gap: 14, marginTop: 4 }}>
          <Option v="horizontal" title="Top Tabs" desc="Tabs appear horizontally at the top of the project page. Default for existing users." preview={<TopPreview />} />
          <Option v="sidebar" title="Side Bar" desc="Tabs appear in a collapsible left sidebar with icons. Cleaner for projects with many tabs." preview={<SidePreview />} />
        </div>
        <div style={{ marginTop: 16, padding: "10px 14px", borderRadius: 8, background: T.blueSoft, border: `1px solid ${T.blue}22`, fontSize: 12, color: T.textMid, display: "flex", alignItems: "center", gap: 8 }}>
          <span>💡</span>
          <span>Change applies immediately. Open any project to see the new layout. Keyboard shortcuts (Ctrl+key) work in both modes.</span>
        </div>
      </SectionCard>
      {savedFlag && <div style={{ fontSize: 12, color: T.green, fontWeight: 600, textAlign: "right", marginTop: -8 }}>✓ Saved</div>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// MAIN SETTINGS MODULE
// ═══════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════
// WAREHOUSE SETTINGS — procurement mode, GRN photo policy, MR flow
// ═══════════════════════════════════════════════════════════════════════
// ── MR banane wala Store / Procurement chun sake (24 Oct 2026, Prafull) ──
// company_prefs.mr_dest_choice (default band). Chalu ho to MR form me "Kahan se
// aaye" (Apne aap / Store / Procurement); Store me sirf site se jude store.
function MrDestChoiceCard({ onGoto }) {
  const [val, setVal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api.get("/settings/prefs").then(r => {
      const row = r?.success && Array.isArray(r.data) ? r.data.find(p => p.key === "mr_dest_choice") : null;
      setVal(row ? row.value : "off");
    }).catch(() => setVal("off"));
  }, []);
  const pick = async (v) => {
    if (v === val || busy) return;
    setBusy(true); setMsg("");
    const r = await api.put("/settings/prefs", { mr_dest_choice: v }).catch(() => ({ success: false }));
    setBusy(false);
    if (r && r.success !== false) { setVal(v); setMsg(t("mrd.set_saved")); setTimeout(() => setMsg(""), 2000); }
    else setMsg((r && r.message) || t("mrd.set_fail"));
  };
  return (
    <SectionCard title={t("mrd.set_title")} desc={t("mrd.set_desc")}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
        {[{ v: "off", label: t("mrd.set_off"), sub: t("mrd.set_off_sub") }, { v: "on", label: t("mrd.set_on"), sub: t("mrd.set_on_sub") }].map(opt => (
          <label key={opt.v} style={{ display: "flex", gap: 10, padding: "12px 14px", borderRadius: 9, border: `1.5px solid ${val===opt.v ? "#2563EB" : "#E5E7EB"}`, background: val===opt.v ? "#EFF6FF" : "white", cursor: "pointer", alignItems: "flex-start" }}>
            <input type="radio" checked={val===opt.v} disabled={val === null || busy} onChange={() => pick(opt.v)} style={{ marginTop: 3, accentColor: "#2563EB" }}/>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: val===opt.v ? "#1D4ED8" : "#111827" }}>{opt.label}</div>
              <div style={{ fontSize: 11.5, color: "#6B7280", marginTop: 3, lineHeight: 1.5 }}>{opt.sub}</div>
            </div>
          </label>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 12, padding: "9px 12px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 7 }}>
        <span style={{ fontSize: 11.5, color: "#374151", lineHeight: 1.5 }}>{t("mrd.set_link_note")}</span>
        <button type="button" onClick={() => onGoto && onGoto("locations")}
          style={{ padding: "6px 12px", borderRadius: 7, background: T.blueSoft, color: T.blue, border: `1px solid ${T.blue}33`, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
          {t("mrd.set_link_open")}
        </button>
      </div>
      {msg && <div style={{ fontSize: 12, color: T.textMid, marginTop: 8 }}>{msg}</div>}
    </SectionCard>
  );
}

// ── Material Zimmedari kab tak (26 Oct 2026, Prafull) ──
// company_prefs.custody_scope: "use" (lagne / wapas hone tak, default) ya "transit"
// (sirf raaste tak — site par receive hote hi band). Naam / samjhaana / option server
// ke PREFS se (routes/settings.js) — user ki bhasha me. Sirf naye store issue par.
function CustodyScopeCard() {
  const [row, setRow] = useState(null);       // null = aa raha hai, false = server par ye setting nahi
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api.get("/settings/prefs").then(r => {
      const p = r?.success && Array.isArray(r.data) ? r.data.find(x => x.key === "custody_scope") : null;
      setRow(p || false);
    }).catch(() => setRow(false));
  }, []);
  if (!row) return null;
  const pick = async (v) => {
    if (v === row.value || busy) return;
    setBusy(true); setMsg("");
    const r = await api.put("/settings/prefs", { custody_scope: v }).catch(() => ({ success: false }));
    setBusy(false);
    if (r && r.success !== false) { setRow(p => ({ ...p, value: v })); setMsg(t("mrd.set_saved")); setTimeout(() => setMsg(""), 2000); }
    else setMsg((r && r.message) || t("mrd.set_fail"));
  };
  return (
    <SectionCard title={row.label} desc={row.hint}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
        {(row.options || []).map(opt => {
          const on = row.value === opt.v;
          return (
            <label key={opt.v} style={{ display: "flex", gap: 10, padding: "12px 14px", borderRadius: 9, border: `1.5px solid ${on ? "#2563EB" : "#E5E7EB"}`, background: on ? "#EFF6FF" : "white", cursor: "pointer", alignItems: "flex-start" }}>
              <input type="radio" name="custody_scope" checked={on} disabled={busy} onChange={() => pick(opt.v)} style={{ marginTop: 3, accentColor: "#2563EB" }}/>
              <div style={{ flex: 1, fontSize: 13, fontWeight: on ? 700 : 500, color: on ? "#1D4ED8" : "#111827", lineHeight: 1.5 }}>{opt.l}</div>
            </label>
          );
        })}
      </div>
      {msg && <div style={{ fontSize: 12, color: T.textMid, marginTop: 8 }}>{msg}</div>}
    </SectionCard>
  );
}

function WarehouseSettings({ onGoto }) {
  const [whProcMode, setWhProcMode] = useState("direct"); // direct | via_procurement
  const [mrFlow, setMrFlow] = useState("procurement_driven"); // procurement_driven | warehouse_driven
  const [holdTtl, setHoldTtl] = useState(2);
  // Dharam kaante (weighbridge) ki settings 2 Oct 2026 ko yahan se apne tab
  // "Weighbridge (Kaanta)" me gayin — neeche WeighbridgeSettings. Yahan sirf
  // wahan jaane ka link, taaki purani jagah dhoondhne wala bhatke nahi.
  // Photo policy yahan se nikal gayi — ab apna Photo Settings tab hai,
  // jahan har jagah ke teen control (zaroori / camera-only / location)
  // ek saath hain.
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  useEffect(() => {
    api.get("/settings/company").then(r => {
      if (r?.success && r.data) {
        setWhProcMode(r.data.warehouse_procurement_mode || "direct");
        setMrFlow(r.data.mr_fulfillment_mode || "procurement_driven");
        setHoldTtl(Number(r.data.mr_soft_hold_ttl_days) || 2);
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await api.put("/settings/company", {
        warehouse_procurement_mode: whProcMode,
        mr_fulfillment_mode: mrFlow,
        mr_soft_hold_ttl_days: holdTtl,
      });
      setSavedTick(true);
      setTimeout(() => setSavedTick(false), 1800);
    } catch (e) { window.alert(e?.message || "Save failed"); }
    setSaving(false);
  };

  if (loading) return <div style={{ padding: 30, fontSize: 13, color: T.textLight }}>Loading…</div>;

  return (
    <div>
      <SectionCard title="Store Procurement Mode"
        desc="Store MR admin se Approve hone ke baad order kaise place hoga — store khud kare ya procurement team ke through."
        action={
          <button onClick={save} disabled={saving}
            style={{ padding: "8px 18px", borderRadius: 8, background: savedTick ? T.green : `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : "pointer", opacity: saving ? 0.7 : 1 }}>
            {savedTick ? "✓ Saved" : saving ? "Saving..." : "Save"}
          </button>
        }>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
          {[
            { v: "direct",          label: "Direct — Store khud orders place karta hai",
              sub: "Approved → Store module me 'Place Order' button → Ordered → Receive (GRN) → stock update. Procurement team involve nahi hoti." },
            { v: "via_procurement", label: "Via Procurement Team",
              sub: "Approved → 'Send to Procurement' button → procurement queue me MR aata hai → procurement PO place karti hai → vendor delivery par procurement Mark Received karta hai → store stock automatically update ho jaata hai." },
          ].map(opt => (
            <label key={opt.v} style={{ display: "flex", gap: 10, padding: "12px 14px", borderRadius: 9, border: `1.5px solid ${whProcMode===opt.v ? "#2563EB" : "#E5E7EB"}`, background: whProcMode===opt.v ? "#EFF6FF" : "white", cursor: "pointer", alignItems: "flex-start" }}>
              <input type="radio" checked={whProcMode===opt.v} onChange={() => setWhProcMode(opt.v)}
                style={{ marginTop: 3, accentColor: "#2563EB" }}/>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: whProcMode===opt.v ? "#1D4ED8" : "#111827" }}>{opt.label}</div>
                <div style={{ fontSize: 11.5, color: "#6B7280", marginTop: 3, lineHeight: 1.5 }}>{opt.sub}</div>
              </div>
            </label>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="MR Fulfillment Flow"
        desc="Project se aaye MRs ko store se fulfill karne ka decision kaun lega — procurement team ya store staff.">
        <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
          {[
            { v: "procurement_driven",
              label: "Procurement-driven — Procurement team decide karti hai (default)",
              sub: "Approved MR → Procurement deklhti hai store stock available hai ya nahi → 'Issue from Store' click karke wh_mr banata hai → store issue karta hai. Net-available check + soft-hold TTL same stock ko double-allocate hone se rokte hain." },
            { v: "warehouse_driven",
              label: "Store-driven — Store staff decide karta hai (recommended for central store setups)",
              sub: "Approved MR auto-route ho ke store queue me aata hai → store staff [Issue from Stock] OR [Pass to Procurement] decide karta hai. Single decision-maker = race conditions structurally impossible." },
          ].map(opt => (
            <label key={opt.v} style={{ display: "flex", gap: 10, padding: "12px 14px", borderRadius: 9, border: `1.5px solid ${mrFlow===opt.v ? "#2563EB" : "#E5E7EB"}`, background: mrFlow===opt.v ? "#EFF6FF" : "white", cursor: "pointer", alignItems: "flex-start" }}>
              <input type="radio" checked={mrFlow===opt.v} onChange={() => setMrFlow(opt.v)}
                style={{ marginTop: 3, accentColor: "#2563EB" }}/>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: mrFlow===opt.v ? "#1D4ED8" : "#111827" }}>{opt.label}</div>
                <div style={{ fontSize: 11.5, color: "#6B7280", marginTop: 3, lineHeight: 1.5 }}>{opt.sub}</div>
              </div>
            </label>
          ))}
        </div>
        {mrFlow === "procurement_driven" && (
          <div style={{ marginTop: 12, padding: "10px 13px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 7 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: "#374151", marginBottom: 6 }}>Soft-Hold TTL (days)</div>
            <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 8 }}>Procurement ne store pe stock reserve kiya — kitne din me store use issue karna chahiye? TTL expire hone par reservation auto-release, stock wapas open ho jata hai.</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {[1, 2, 3, 5, 7].map(d => (
                <button key={d} onClick={() => setHoldTtl(d)}
                  style={{ padding: "6px 14px", borderRadius: 6, border: `1.5px solid ${holdTtl===d ? "#2563EB" : "#E2E8F0"}`, background: holdTtl===d ? "#EFF6FF" : "white", fontSize: 12, fontWeight: holdTtl===d ? 700 : 500, color: holdTtl===d ? "#1D4ED8" : "#6B7280", cursor: "pointer", fontFamily: "inherit" }}>
                  {d} day{d>1?"s":""}
                </button>
              ))}
            </div>
          </div>
        )}
        <div style={{ marginTop: 12, padding: "9px 12px", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 7, fontSize: 11, color: "#92400E", lineHeight: 1.5 }}>
          <b>⚠ Note:</b> Mode flip karne par <b>in-flight MRs apne original mode me hi complete</b> honge (har MR pe creation-time mode snapshot hota hai). Naye MRs current mode follow karenge. Drastic break-changes nahi honge.
        </div>
      </SectionCard>

      <MrDestChoiceCard onGoto={onGoto}/>

      <CustodyScopeCard/>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 16px", borderRadius: T.radius, border: `1px solid ${T.border}`, background: T.card, marginBottom: 20 }}>
        <div style={{ fontSize: 12.5, color: T.textMid, lineHeight: 1.5 }}>{t("weigh.settings_moved")}</div>
        <button onClick={() => onGoto && onGoto("weighbridge")}
          style={{ padding: "7px 14px", borderRadius: 8, background: T.blueSoft, color: T.blue, border: `1px solid ${T.blue}33`, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
          {t("weigh.settings_open")}
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// WEIGHBRIDGE (KAANTA) SETTINGS — kaante ki entry ke company niyam
// ═══════════════════════════════════════════════════════════════════════
// 2 Oct 2026 tak ye ek card tha "Warehouse Settings" ke andar (Short
// tolerance + teen switch). Prafull (2 Oct): "kaanta setting me weighbridge ka
// setting banao. 1) usame challan qty tab on or off ka option — ... SaaS ke
// liye jaroori". Ab apna tab, aur do naye switch:
//   challan qty   Band / Marzi (default) / Zaroori — kaante ki entry ka
//                 "Challan par likha" khaana (app + web; Zaroori server bhi rokta)
//   stale hours   khali wazan kitne ghante baad purana (⚠) — khaali = 12
// Baaki wahi purane: Short ka %, Short issue apne aap, stored tare.
// "Gadi ki number plate" (plate zaroori) ka switch 9 Oct 2026 ko hata: plate
// na dikhe to ab Save kabhi nahi rukta — entry par nishaan, jo bill tak jaata
// hai (Prafull: AI ki galti se kaanta nahi rukna chahiye).
// Server: PUT /settings/company (sirf admin) → companies.weigh_*; padhta hai
// routes/weighments.js weighSettings(), aur app/web ka kaante wala form
// GET /weighments ke saath ye settings paata hai.
function WeighbridgeSettings() {
  const [cq, setCq] = useState("optional");          // off | optional | required
  const [tol, setTol] = useState("1");
  const [shortAuto, setShortAuto] = useState(false);
  const [tareMode, setTareMode] = useState("each");   // each | stored
  const [staleH, setStaleH] = useState("");           // "" = server ka default (12)
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  useEffect(() => {
    api.get("/settings/company").then(r => {
      if (r?.success && r.data) {
        const d = r.data;
        setCq(["off", "optional", "required"].includes(d.weigh_challan_qty) ? d.weigh_challan_qty : "optional");
        setTol(d.weigh_short_tol_pct != null ? String(Number(d.weigh_short_tol_pct)) : "1");
        setShortAuto(Number(d.weigh_short_auto) === 1);
        setTareMode(d.weigh_tare_mode === "stored" ? "stored" : "each");
        setStaleH(d.weigh_stale_tare_hours != null ? String(d.weigh_stale_tare_hours) : "");
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const save = async () => {
    const tolN = Number(tol);
    if (tol === "" || !isFinite(tolN) || tolN < 0 || tolN > 50) { window.alert(t("weigh.tol_range")); return; }
    const h = String(staleH).trim() === "" ? null : Number(staleH);
    if (h != null && (!Number.isInteger(h) || h < 1 || h > 168)) { window.alert(t("weigh.stale_range")); return; }
    setSaving(true);
    try {
      const r = await api.put("/settings/company", {
        weigh_challan_qty: cq,
        weigh_short_tol_pct: tolN,
        weigh_short_auto: shortAuto,
        weigh_tare_mode: tareMode,
        weigh_stale_tare_hours: h,
      });
      if (r?.success === false) window.alert(r.message || t("common.something_went_wrong"));
      else { setSavedTick(true); setTimeout(() => setSavedTick(false), 1800); }
    } catch (e) { window.alert(e?.message || t("common.something_went_wrong")); }
    setSaving(false);
  };

  if (loading) return <div style={{ padding: 30, fontSize: 13, color: T.textLight }}>{t("common.loading")}</div>;

  const SaveBtn = (
    <button onClick={save} disabled={saving}
      style={{ padding: "8px 18px", borderRadius: 8, background: savedTick ? T.green : T.blue, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : "pointer", opacity: saving ? 0.7 : 1 }}>
      {savedTick ? t("weigh.saved") : saving ? t("common.saving") : t("common.save")}
    </button>
  );
  // Ek sawaal, kai jawab — har jawab ke neeche ek line me uska matlab.
  const choices = (value, set, opts) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {opts.map((o) => (
        <label key={o.v} style={{ display: "flex", gap: 10, padding: "10px 12px", borderRadius: 9, border: `1.5px solid ${value === o.v ? T.blue : T.border}`, background: value === o.v ? T.blueSoft : T.card, cursor: "pointer", alignItems: "flex-start" }}>
          <input type="radio" checked={value === o.v} onChange={() => set(o.v)} style={{ marginTop: 3, accentColor: T.blue }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: value === o.v ? T.blue : T.text }}>{o.label}</div>
            {o.sub && <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 2, lineHeight: 1.5 }}>{o.sub}</div>}
          </div>
        </label>
      ))}
    </div>
  );
  const numInput = (value, set, attrs) => (
    <input type="number" value={value} onChange={e => set(e.target.value)} {...attrs}
      style={{ width: 80, padding: "7px 9px", borderRadius: 7, border: `1.5px solid ${T.border}`, fontSize: 13, outline: "none", fontFamily: "inherit" }} />
  );

  return (
    <div>
      <SectionCard title={t("weigh.set_cq_title")} desc={t("weigh.set_cq_desc")} action={SaveBtn}>
        <div style={{ paddingTop: 4 }}>
          {choices(cq, setCq, [
            { v: "off", label: t("weigh.set_cq_off"), sub: t("weigh.set_cq_off_sub") },
            { v: "optional", label: t("weigh.set_cq_optional"), sub: t("weigh.set_cq_optional_sub") },
            { v: "required", label: t("weigh.set_cq_required"), sub: t("weigh.set_cq_required_sub") },
          ])}
        </div>
      </SectionCard>

      <SectionCard title={t("weigh.settings_title")} desc={t("weigh.settings_desc")} action={SaveBtn}>
        {/* Band me challan ki qty hi nahi, to Short ka % ban hi nahi sakta — settings rehti hain, asar nahi. */}
        {cq === "off" && (
          <div style={{ margin: "4px 0 10px", padding: "9px 12px", borderRadius: 8, background: T.amberSoft, border: `1px solid ${T.amber}33`, fontSize: 12, color: T.textMid, lineHeight: 1.5 }}>
            {t("weigh.set_cq_short_note")}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 10, paddingTop: 4, flexWrap: "wrap" }}>
          <label style={{ fontSize: 12.5, fontWeight: 600, color: T.text }}>{t("weigh.settings_label")}</label>
          {numInput(tol, setTol, { min: "0", max: "50", step: "0.1" })}
          <span style={{ fontSize: 12.5, color: T.textMid }}>%</span>
        </div>
        <div style={{ fontSize: 11.5, color: T.textMid, marginTop: 8, lineHeight: 1.5 }}>{t("weigh.settings_hint")}</div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text, margin: "14px 0 6px" }}>{t("weigh.set_short_title")}</div>
        {choices(shortAuto ? "auto" : "tick", (v) => setShortAuto(v === "auto"), [
          { v: "tick", label: t("weigh.set_short_tick"), sub: null },
          { v: "auto", label: t("weigh.set_short_auto"), sub: t("weigh.set_short_auto_sub") },
        ])}
      </SectionCard>

      <SectionCard title={t("weigh.set_tare_title")} action={SaveBtn}>
        <div style={{ paddingTop: 4 }}>
          {choices(tareMode, setTareMode, [
            { v: "each", label: t("weigh.set_tare_each"), sub: t("weigh.set_tare_each_sub") },
            { v: "stored", label: t("weigh.set_tare_stored"), sub: t("weigh.set_tare_stored_sub") },
          ])}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
          <label style={{ fontSize: 12.5, fontWeight: 600, color: T.text }}>{t("weigh.set_stale_label")}</label>
          {numInput(staleH, setStaleH, { min: "1", max: "168", step: "1", placeholder: "12" })}
        </div>
        <div style={{ fontSize: 11.5, color: T.textMid, marginTop: 8, lineHeight: 1.5 }}>{t("weigh.set_stale_hint")}</div>
      </SectionCard>

    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TRIP SE AAYA MATERIAL (15 Oct 2026, Prafull) — "In" wali trip unload hote hi
// project stock me GRN (TG-…) banta hai. Auto used = usi waqt utna hi "used"
// bhi (balance 0, par aaya / laga dono ginti me); Mark used = stock me rahe,
// supervisor Mark Used kare. Route apni pasand alag rakh sakta hai (Trip
// Tracking → Routes). Paisa kahin nahi judta — trip ka bhada sirf Machinery
// ke trip bill se kharch me aata hai.
// Server: PUT /settings/company → companies.trip_material_use (utils/tripStock.js).
// ═══════════════════════════════════════════════════════════════════════
function TripMaterialSettings() {
  const [mode, setMode] = useState("auto");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  useEffect(() => {
    api.get("/settings/company").then(r => {
      if (r?.success && r.data) setMode(r.data.trip_material_use === "mark" ? "mark" : "auto");
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  // Chunte hi save — ek hi sawaal hai.
  const pick = async (v) => {
    if (v === mode || saving) return;
    const prev = mode;
    setMode(v); setSaving(true);
    try {
      const r = await api.put("/settings/company", { trip_material_use: v });
      if (r?.success === false) { setMode(prev); window.alert(r.message || t("common.something_went_wrong")); }
      else { setSavedTick(true); setTimeout(() => setSavedTick(false), 1800); }
    } catch (e) { setMode(prev); window.alert(e?.message || t("common.something_went_wrong")); }
    setSaving(false);
  };

  if (loading) return <div style={{ padding: 30, fontSize: 13, color: T.textLight }}>{t("common.loading")}</div>;
  const opts = [
    { v: "auto", label: t("trip_stock.auto"), sub: t("trip_stock.auto_sub") },
    { v: "mark", label: t("trip_stock.mark"), sub: t("trip_stock.mark_sub") },
  ];
  return (
    <div>
      <SectionCard title={t("trip_stock.title")} desc={t("trip_stock.desc")}
        action={savedTick ? <span style={{ fontSize: 12, fontWeight: 700, color: T.green }}>{t("trip_stock.saved")}</span> : null}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
          {opts.map((o) => (
            <label key={o.v} style={{ display: "flex", gap: 10, padding: "10px 12px", borderRadius: 9, border: `1.5px solid ${mode === o.v ? T.blue : T.border}`, background: mode === o.v ? T.blueSoft : T.card, cursor: saving ? "wait" : "pointer", alignItems: "flex-start" }}>
              <input type="radio" checked={mode === o.v} disabled={saving} onChange={() => pick(o.v)} style={{ marginTop: 3, accentColor: T.blue }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: mode === o.v ? T.blue : T.text }}>{o.label}</div>
                <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 2, lineHeight: 1.5 }}>{o.sub}</div>
              </div>
            </label>
          ))}
        </div>
        <div style={{ fontSize: 11.5, color: T.textMid, marginTop: 12, lineHeight: 1.6 }}>{t("trip_stock.route_note")}</div>
        <div style={{ fontSize: 11.5, color: T.textMid, marginTop: 6, lineHeight: 1.6 }}>{t("trip_stock.money_note")}</div>
      </SectionCard>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// WALLET SETTINGS — staff-wallet photo policy (per category)
// ═══════════════════════════════════════════════════════════════════════
function WalletSettings({ onGoto }) {
  const CATS = [
    { key: "site_exp",  label: "Site expense",  desc: "Site par hua kharch — receipt / material photo" },
    { key: "party_pay", label: "Party payment", desc: "Vendor / labour ko wallet se payment" },
    { key: "salary",    label: "Salary",        desc: "Staff salary wallet se" },
    { key: "petrol",    label: "Petrol",        desc: "Staff ka travel kharch" },
    { key: "fuel",      label: "Diesel",        desc: "Machine ka diesel — pump ki slip" },
    { key: "service",   label: "Service",       desc: "Machine ki service / repair ka bill" },
    { key: "transfer",  label: "Wallet transfer", desc: "Ek staff wallet se doosre wallet me" },
  ];
  // Sirf dikhane ke liye — badalna Photo Settings tab se hota hai.
  const [policy, setPolicy] = useState({ site_exp: "required", party_pay: "required", salary: "optional", petrol: "optional", fuel: "required", service: "required", transfer: "optional" });
  const [loading, setLoading] = useState(true);

  // ── Wallet kharch kitne tak apne aap approve — sirf DIKHANA (WAL-07) ──
  // Pehle yahan bharne wali matrix thi jo companies.wallet_auto_limits me save
  // hoti thi, par kharche ka faisla (POST /wallets/expense) Multi-Level Approval
  // ke levels se hota hai — matrix ka koi asar nahi tha, aur Site Supervisor
  // ₹0 dikhta jabki ₹5,000 tak apne aap approve hota tha. Ab server wahi limit
  // bhejta hai jo sach me lagti hai; badalna Multi-Level Approval se.
  const [limits, setLimits] = useState(null);   // { workflows, roles, ceilings }
  // ── Wallet ke niyam (WAL-19): auto-cancel ke din + naye wallet ki negative
  // limit — API (GET/PUT /wallets/settings) pehle se thi, par koi screen nahi.
  const [rules, setRules] = useState({ days: "7", neg: "0" });
  const [rulesSaving, setRulesSaving] = useState(false);
  const [rulesTick, setRulesTick] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get("/wallets/photo-policy").then(r => { if (r?.success && r.data) setPolicy(p => ({ ...p, ...r.data })); }).catch(() => {}),
      api.get("/wallets/auto-limits").then(r => { if (r?.success && r.data?.ceilings) setLimits(r.data); }).catch(() => {}),
      api.get("/wallets/settings").then(r => { if (r?.success && r.data) setRules({ days: String(r.data.wallet_auto_cancel_days ?? 7), neg: String(r.data.wallet_default_negative_limit ?? 0) }); }).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);
  const saveRules = async () => {
    const days = parseInt(rules.days, 10), neg = Number(rules.neg);
    if (!(days >= 1 && days <= 60)) { window.alert(t("settings.wallet_rules_days_1_60")); return; }
    if (!(neg >= 0)) { window.alert(t("settings.wallet_rules_neg_zero")); return; }
    setRulesSaving(true);
    try {
      const r = await api.put("/wallets/settings", { wallet_auto_cancel_days: days, wallet_default_negative_limit: neg });
      if (r && r.success === false) window.alert(r.message || t("settings.wallet_rules_save_failed"));
      else { setRulesTick(true); setTimeout(() => setRulesTick(false), 1800); }
    } catch (e) { window.alert(t("settings.wallet_rules_save_failed")); }
    setRulesSaving(false);
  };

  const ROLE_LABEL = {
    supervisor: t("settings.wallet_limits_role_supervisor"), project_manager: t("settings.wallet_limits_role_pm"),
    accountant: t("settings.wallet_limits_role_accountant"), admin: t("settings.wallet_limits_role_admin"),
  };
  const WF_COLS = [
    { module: "Staff Site Expense",  label: t("settings.wallet_limits_col_site") },
    { module: "Staff Party Payment", label: t("settings.wallet_limits_col_party") },
  ];
  const limitText = (module, v) => {
    const wf = (limits?.workflows || []).find(w => w.module === module);
    if (!wf || !wf.enabled) return t("settings.wallet_limits_workflow_off");
    if (v == null) return t("settings.wallet_limits_no_limit");
    if (Number(v) <= 0) return t("settings.wallet_limits_always_approval");
    return t("settings.wallet_limits_upto", { amt: Number(v).toLocaleString("en-IN") });
  };

  if (loading) return <div style={{ padding: 30, fontSize: 13, color: T.textLight }}>Loading…</div>;

  return (
    <div>
      {/* Photo policy ab yahan nahi hai — poori company ki ek hi jagah
          Settings → Photo Settings. Ye card sirf abhi ka haal batata hai
          taaki koi purani jagah dhoondhta na reh jaaye. */}
      <SectionCard title="Photo required for approval"
        desc='Ye ab "Photo Settings" tab me chala gaya hai — "Paisa" heading ke neeche. Wahan har category ko photo-zaroori ke saath camera-only aur location ka control bhi milta hai.'>
        {CATS.map(c => (
          <div key={c.key} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderBottom: `1px solid ${T.borderLight}` }}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: T.blueSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <IcShield size={17} color={T.blue} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text }}>{c.label}</div>
              <div style={{ fontSize: 12, color: T.textLight, marginTop: 2 }}>{c.desc}</div>
            </div>
            <span style={{ fontSize: 11.5, fontWeight: 700, padding: "4px 10px", borderRadius: 20,
              background: policy[c.key] === "required" ? T.amberSoft : T.borderLight,
              color: policy[c.key] === "required" ? T.amber : T.textLight }}>
              {policy[c.key] === "required" ? "Zaroori" : policy[c.key] === "off" ? "Band" : "Marzi"}
            </span>
          </div>
        ))}
      </SectionCard>

      <SectionCard title={t("settings.wallet_rules_title")} desc={t("settings.wallet_rules_desc")}
        action={
          <button onClick={saveRules} disabled={rulesSaving}
            style={{ padding: "8px 18px", borderRadius: 8, background: rulesTick ? T.green : `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: rulesSaving ? "wait" : "pointer", opacity: rulesSaving ? 0.7 : 1 }}>
            {rulesTick ? t("settings.wallet_rules_saved") : rulesSaving ? t("common.saving") : t("common.save")}
          </button>
        }>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", paddingTop: 6 }}>
          <FormField label={t("settings.wallet_rules_days_label")} value={rules.days} half
            onChange={v => setRules(s => ({ ...s, days: v.replace(/[^0-9]/g, "") }))} placeholder="7" />
          <FormField label={t("settings.wallet_rules_neg_label")} value={rules.neg} half
            onChange={v => setRules(s => ({ ...s, neg: v.replace(/[^0-9.]/g, "") }))} placeholder="0" />
        </div>
        <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 8 }}>{t("settings.wallet_rules_hint")}</div>
      </SectionCard>

      {/* ── Asli auto-approve limit (Multi-Level Approval se) — sirf dekhna ── */}
      <SectionCard title={t("settings.wallet_limits_title")} desc={t("settings.wallet_limits_desc")}
        action={onGoto ? (
          <button onClick={() => onGoto("approval")}
            style={{ padding: "8px 16px", borderRadius: 8, background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer" }}>
            {t("settings.wallet_limits_open_approval")}
          </button>
        ) : null}>
        {!limits ? (
          <div style={{ fontSize: 12.5, color: T.textLight }}>{t("settings.wallet_limits_load_failed")}</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "8px 10px", color: T.textLight, fontWeight: 600, borderBottom: `1px solid ${T.borderLight}` }}>{t("settings.wallet_limits_role")}</th>
                  {WF_COLS.map(c => (
                    <th key={c.module} style={{ textAlign: "right", padding: "8px 10px", color: T.textLight, fontWeight: 600, borderBottom: `1px solid ${T.borderLight}` }}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(limits.roles || []).map(r => (
                  <tr key={r}>
                    <td style={{ padding: "8px 10px", fontWeight: 600, color: T.text, borderBottom: `1px solid ${T.borderLight}` }}>{ROLE_LABEL[r] || r}</td>
                    {WF_COLS.map(c => (
                      <td key={c.module} style={{ padding: "8px 10px", textAlign: "right", color: T.text, borderBottom: `1px solid ${T.borderLight}` }}>
                        {limitText(c.module, limits.ceilings?.[r]?.[c.module])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// PHOTO SETTINGS — poori company ki photo policy, ek jagah
// ═══════════════════════════════════════════════════════════════════════
// Pehle ye teen sawaal teen alag tabs me bikhre the (Warehouse me GRN +
// hazri + issue, Wallet me paise wali categories) aur zyadatar toggle
// kahin lagta hi nahi tha. Ab har photo-wali jagah ki ek row, aur har
// row me wahi teen jawab jo backend maanta hai:
//   mode   Band / Marzi / Zaroori
//   source Camera + Gallery / Sirf camera
//   geo    location saath me ya nahi
//
// Rows ki list SERVER se aati hai (GET /settings/photo → locations), isliye
// backend me nayi jagah jodne par yahan kuch badalna nahi padta.
function PhotoSettings() {
  const [locations, setLocations] = useState([]);
  const [settings, setSettings] = useState({});
  const [dirty, setDirty] = useState({});        // sirf badli hui keys bhejte hain
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  useEffect(() => {
    api.get("/settings/photo").then(r => {
      if (r?.success && r.data) {
        setLocations(r.data.locations || []);
        setSettings(r.data.settings || {});
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const patch = (key, field, value) => {
    setSettings(s => ({ ...s, [key]: { ...s[key], [field]: value } }));
    setDirty(d => ({ ...d, [key]: true }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = {};
      Object.keys(dirty).forEach(k => { if (settings[k]) body[k] = settings[k]; });
      const r = await api.put("/settings/photo", { settings: body });
      clearPhotoPolicyCache();   // baaki screens agli baar taaza policy padhein
      if (r?.success && r.data?.settings) setSettings(r.data.settings);
      setDirty({});
      setSavedTick(true);
      setTimeout(() => setSavedTick(false), 1800);
    } catch (e) { window.alert(e?.message || "Save failed"); }
    setSaving(false);
  };

  if (loading) return <div style={{ padding: 30, fontSize: 13, color: T.textLight }}>Loading…</div>;

  const changed = Object.keys(dirty).length;
  const groups = [];
  locations.forEach(l => {
    const g = groups.find(x => x.name === l.group);
    if (g) g.rows.push(l); else groups.push({ name: l.group, rows: [l] });
  });

  const SaveBtn = (
    <button onClick={save} disabled={saving || !changed}
      style={{ padding: "8px 18px", borderRadius: 8, background: savedTick ? T.green : (changed ? `linear-gradient(135deg, ${T.blue}, ${T.blueMid})` : T.border), color: changed || savedTick ? "white" : T.textLight, fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : (changed ? "pointer" : "default"), opacity: saving ? 0.7 : 1 }}>
      {savedTick ? "✓ Saved" : saving ? "Saving..." : changed ? `Save (${changed})` : "Save"}
    </button>
  );

  return (
    <div>
      <SectionCard
        title="Photo Settings"
        desc="Har jagah ke liye teen faisle: photo lagani zaroori hai ya nahi, gallery se lag sakti hai ya sirf live camera se, aur photo ke saath location darj ho ya nahi. Ye poori company par lagu hote hain."
        action={SaveBtn}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingTop: 4 }}>
          {[
            { t: "Band", d: "Photo ka option hi nahi dikhega." },
            { t: "Marzi", d: "Option dikhega, lagana zaroori nahi." },
            { t: "Zaroori", d: "Bina photo ke entry save nahi hogi." },
          ].map(x => (
            <div key={x.t} style={{ flex: "1 1 200px", padding: "10px 12px", borderRadius: 8, background: T.bg, border: `1px solid ${T.border}` }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text }}>{x.t}</div>
              <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 2, lineHeight: 1.45 }}>{x.d}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 12, padding: "10px 14px", borderRadius: 8, background: T.amberSoft, border: `1px solid ${T.amber}22`, fontSize: 12, color: T.textMid, lineHeight: 1.55 }}>
          <b>Sirf camera</b> chunne par gallery ka button gayab ho jaata hai — purani ya kisi aur ki bheji hui photo nahi lag sakti. Backdating rokne ka yahi control hai.
          <br />
          <b>Location</b> ON hone par app photo ke saath GPS maangta hai. Site par signal na mile to photo phir bhi lag jaati hai, bas location khali reh jaati hai — kaam kabhi rukta nahi.
        </div>
      </SectionCard>

      {groups.map(g => (
        <SectionCard key={g.name} title={g.name} action={SaveBtn}>
          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: 620 }}>
              <div style={{ display: "flex", gap: 12, padding: "0 0 8px", borderBottom: `1px solid ${T.borderLight}` }}>
                <div style={{ flex: "1 1 220px", fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Jagah</div>
                <div style={{ width: 186, fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Photo</div>
                <div style={{ width: 168, fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Kahan se</div>
                <div style={{ width: 86, fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Location</div>
              </div>
              {g.rows.map(l => {
                const s = settings[l.key] || { mode: "optional", source: "both", geo: true };
                const off = s.mode === "off";
                return (
                  <div key={l.key} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderBottom: `1px solid ${T.borderLight}` }}>
                    <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: off ? T.textLight : T.text }}>{l.label}</div>
                      {l.hint && <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 2, lineHeight: 1.45 }}>{l.hint}</div>}
                    </div>
                    <Segmented width={186} value={s.mode} disabled={false}
                      options={[
                        { v: "off", l: "Band" },
                        { v: "optional", l: "Marzi" },
                        { v: "required", l: "Zaroori", tone: T.amber },
                      ]}
                      onChange={v => patch(l.key, "mode", v)} />
                    <Segmented width={168} value={s.source} disabled={off}
                      options={[
                        { v: "both", l: "Gallery bhi" },
                        { v: "camera", l: "Sirf camera", tone: T.amber },
                      ]}
                      onChange={v => patch(l.key, "source", v)} />
                    <div style={{ width: 86, display: "flex", justifyContent: "flex-start", opacity: off ? 0.4 : 1, pointerEvents: off ? "none" : "auto" }}>
                      <Toggle value={!!s.geo} onChange={v => patch(l.key, "geo", v)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </SectionCard>
      ))}
    </div>
  );
}

// ── Task screen ke chaar step ki photo policy ───────────────────────
// Prafull (2026-09-09): "task screen setting me sabko photo policy set
// karane ka option dedo." Poori list Settings → Photo Settings me hai
// (25 jagah); yahan sirf wo chaar jo task kholne par saamne aate hain,
// taaki ek hi screen ke sab faisle ek jagah milein. Data dono jagah ek
// hi API se aata-jaata hai, isliye kahin bhi badlo — dono me dikhega.
const TASK_PHOTO_KEYS = ["task_progress", "task_material", "attendance", "grn"];

function TaskPhotoPolicy() {
  const [locations, setLocations] = useState([]);
  const [settings, setSettings] = useState({});
  const [dirty, setDirty] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  useEffect(() => {
    api.get("/settings/photo").then(r => {
      if (r?.success && r.data) {
        const byKey = new Map((r.data.locations || []).map(l => [l.key, l]));
        // Kram wahi jo task screen par hai — pehle progress, phir material,
        // phir hazri, phir GRN. Server ka apna kram alag hai (Maal pehle).
        setLocations(TASK_PHOTO_KEYS.map(k => byKey.get(k)).filter(Boolean));
        setSettings(r.data.settings || {});
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const patch = (key, field, value) => {
    setSettings(s => ({ ...s, [key]: { ...s[key], [field]: value } }));
    setDirty(d => ({ ...d, [key]: true }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = {};
      Object.keys(dirty).forEach(k => { if (settings[k]) body[k] = settings[k]; });
      const r = await api.put("/settings/photo", { settings: body });
      clearPhotoPolicyCache();
      if (r?.success && r.data?.settings) setSettings(r.data.settings);
      setDirty({});
      setSavedTick(true);
      setTimeout(() => setSavedTick(false), 1800);
    } catch (e) { window.alert(e?.message || "Save failed"); }
    setSaving(false);
  };

  if (loading || !locations.length) return null;
  const changed = Object.keys(dirty).length;

  return (
    <SectionCard
      title="Photo — kis step par kya"
      desc="Task kholne par jo chaar kaam hote hain, unme photo lagani zaroori hai ya nahi, gallery se lag sakti hai ya sirf live camera se, aur photo ke saath location darj ho ya nahi. Yahi settings Photo Settings page par bhi hain."
      action={
        <button onClick={save} disabled={saving || !changed}
          style={{ padding: "8px 18px", borderRadius: 8, background: savedTick ? T.green : (changed ? `linear-gradient(135deg, ${T.blue}, ${T.blueMid})` : T.border), color: changed || savedTick ? "white" : T.textLight, fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : (changed ? "pointer" : "default"), opacity: saving ? 0.7 : 1 }}>
          {savedTick ? "✓ Saved" : saving ? "Saving..." : changed ? `Save (${changed})` : "Save"}
        </button>
      }>
      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: 620 }}>
          <div style={{ display: "flex", gap: 12, padding: "0 0 8px", borderBottom: `1px solid ${T.borderLight}` }}>
            <div style={{ flex: "1 1 220px", fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Jagah</div>
            <div style={{ width: 186, fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Photo</div>
            <div style={{ width: 168, fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Kahan se</div>
            <div style={{ width: 86, fontSize: 11, fontWeight: 700, color: T.textLight, textTransform: "uppercase", letterSpacing: ".5px" }}>Location</div>
          </div>
          {locations.map(l => {
            const st = settings[l.key] || { mode: "optional", source: "both", geo: true };
            const off = st.mode === "off";
            return (
              <div key={l.key} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderBottom: `1px solid ${T.borderLight}` }}>
                <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: off ? T.textLight : T.text }}>{l.label}</div>
                  {l.hint && <div style={{ fontSize: 11.5, color: T.textLight, marginTop: 2, lineHeight: 1.45 }}>{l.hint}</div>}
                </div>
                <Segmented width={186} value={st.mode} disabled={false}
                  options={[
                    { v: "off", l: "Band" },
                    { v: "optional", l: "Marzi" },
                    { v: "required", l: "Zaroori", tone: T.amber },
                  ]}
                  onChange={v => patch(l.key, "mode", v)} />
                <Segmented width={168} value={st.source} disabled={off}
                  options={[
                    { v: "both", l: "Gallery bhi" },
                    { v: "camera", l: "Sirf camera", tone: T.amber },
                  ]}
                  onChange={v => patch(l.key, "source", v)} />
                <div style={{ width: 86, display: "flex", justifyContent: "flex-start", opacity: off ? 0.4 : 1, pointerEvents: off ? "none" : "auto" }}>
                  <Toggle value={!!st.geo} onChange={v => patch(l.key, "geo", v)} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SectionCard>
  );
}

// Chhota segmented control — do ya teen vikalp, ek hi patti me.
function Segmented({ value, options, onChange, width, disabled }) {
  return (
    <div style={{ width, display: "flex", borderRadius: 7, border: `1px solid ${T.border}`, overflow: "hidden", opacity: disabled ? 0.4 : 1, pointerEvents: disabled ? "none" : "auto", flexShrink: 0 }}>
      {options.map((o, i) => {
        const on = value === o.v;
        const tone = o.tone || T.blue;
        return (
          <button key={o.v} onClick={() => onChange(o.v)} type="button"
            style={{ flex: 1, padding: "7px 4px", border: "none", borderRight: i === options.length - 1 ? "none" : `1px solid ${T.border}`, background: on ? tone : "white", color: on ? "white" : T.textMid, fontSize: 11.5, fontWeight: on ? 700 : 500, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
            {o.l}
          </button>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// MY PROFILE — self-service personal account (name / phone / designation
// + password). Email & role are read-only (admin-managed identity).
// ═══════════════════════════════════════════════════════════════════════
function MyProfile() {
  const [prof, setProf] = useState(null);
  const [form, setForm] = useState({ name: "", phone: "", designation: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    api.get("/auth/profile").then(r => {
      if (r.success) {
        const d = r.data;
        setProf(d);
        setForm({ name: d.name || "", phone: d.phone || "", designation: d.designation || "" });
      }
    }).catch(() => {});
  }, []);

  const ROLE_LABEL = { admin: "Admin", super_admin: "Super Admin", project_manager: "Project Manager", supervisor: "Site Supervisor", accountant: "Accountant", viewer: "Viewer" };

  const save = async () => {
    if (!form.name.trim()) { setMsg("Name required"); return; }
    setBusy(true); setMsg("");
    try {
      const r = await api.put("/auth/profile", { name: form.name.trim(), phone: form.phone || null, designation: form.designation || null });
      if (r.success) {
        setMsg("✓ Profile updated");
        // keep the locally-cached user in sync so the sidebar reflects the new name
        try {
          const u = JSON.parse(localStorage.getItem("gb_user") || "{}");
          localStorage.setItem("gb_user", JSON.stringify({ ...u, name: form.name.trim(), phone: form.phone, designation: form.designation }));
          if (localStorage.getItem("gb_user_name") !== null) localStorage.setItem("gb_user_name", form.name.trim());
        } catch (e) { /* */ }
        // localStorage alone is not enough — the sidebar renders from App state,
        // which is only seeded from storage at boot. Announce the change so the
        // header/sidebar update without a reload.
        try {
          window.dispatchEvent(new CustomEvent("sanchalan:profile-updated", {
            detail: { name: form.name.trim(), phone: form.phone, designation: form.designation },
          }));
        } catch (e) { /* */ }
        setTimeout(() => setMsg(""), 2500);
      } else setMsg(r.message || "Update failed");
    } catch (e) { setMsg(e.message || "Network error"); }
    setBusy(false);
  };

  const changePw = async () => {
    if (!pw.current_password || !pw.new_password) { setPwMsg("Both fields required"); return; }
    if (pw.new_password.length < 6) { setPwMsg("New password min 6 characters"); return; }
    if (pw.new_password !== pw.confirm) { setPwMsg("New password and confirm don't match"); return; }
    setPwBusy(true); setPwMsg("");
    try {
      const r = await api.put("/auth/change-password", { current_password: pw.current_password, new_password: pw.new_password });
      if (r.success) { setPwMsg("✓ Password changed"); setPw({ current_password: "", new_password: "", confirm: "" }); setTimeout(() => setPwMsg(""), 2500); }
      else setPwMsg(r.message || "Change failed");
    } catch (e) { setPwMsg(e?.response?.data?.message || e.message || "Current password galat hai"); }
    setPwBusy(false);
  };

  if (!prof) return <div style={{ padding: "20px", color: T.textLight, fontSize: 13 }}>Loading profile…</div>;

  return (
    <div>
      <SectionCard title="My Profile" desc="Apni personal details aur password manage karein" action={<SaveBtn onClick={save} label={busy ? "Saving…" : "Save Changes"} />}>
        {/* avatar + identity strip */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 800, color: "white", flexShrink: 0 }}>{(prof.name || "U")[0].toUpperCase()}</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.text }}>{prof.name}</div>
            <div style={{ fontSize: 12.5, color: T.textLight, marginTop: 2 }}>{prof.company_name || ""}</div>
            <div style={{ marginTop: 5 }}><Badge text={ROLE_LABEL[prof.role] || prof.role} /></div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <FormField label="Full Name" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} placeholder="Your name" half />
          <FormField label="Phone" value={form.phone} onChange={v => setForm(f => ({ ...f, phone: v }))} placeholder="Mobile number" half />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <DesignationField value={form.designation} onChange={v => setForm(f => ({ ...f, designation: v }))} />
          <FormField label="Email (login — admin managed)" value={prof.email || ""} onChange={() => {}} disabled half />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <FormField label="Role (admin managed)" value={ROLE_LABEL[prof.role] || prof.role || ""} onChange={() => {}} disabled half />
          <FormField label="Company (admin managed)" value={prof.company_name || ""} onChange={() => {}} disabled half />
        </div>
        {msg && <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 600, color: msg.startsWith("✓") ? T.green : T.red }}>{msg}</div>}
      </SectionCard>

      {/* Language user ki apni setting hai (admin config nahi), isliye is
          English-only file me bhi iske labels t() se aate hain — Hindi user ko
          apni bhasha ka naam apni bhasha me dikhna chahiye. Chunte hi
          setLang() reload karta hai (module-level constants aur apiCache
          sirf re-render se nahi badalte), aur backend par save hota hai
          taaki setting naye device / dobara login par saath chale. Backend
          call fail ho to bhi local setting lag chuki hoti hai. */}
      <SectionCard title={t("more.language")} desc={t("settings.language.hint")}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {LANGS.map(l => {
            const on = l.code === getLang();
            return (
              <button key={l.code}
                onClick={async () => {
                  if (on) return;
                  try { await api.put("/auth/language", { language: l.code }); } catch (_) {}
                  setLang(l.code);
                }}
                style={{ flex: "1 1 140px", padding: "13px 16px", borderRadius: 10, cursor: "pointer",
                  fontFamily: "inherit", fontSize: 13.5, fontWeight: on ? 700 : 500, textAlign: "left",
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  background: on ? T.blueSoft : "white",
                  color: on ? T.blue : T.text,
                  border: `1.5px solid ${on ? T.blue : T.border}` }}>
                <span>{l.label}</span>
                {on && <span style={{ fontSize: 15 }}>✓</span>}
              </button>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard title="Change Password" desc="Apna login password update karein" action={<SaveBtn onClick={changePw} label={pwBusy ? "Updating…" : "Update Password"} />}>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <FormField label="Current Password" type="password" value={pw.current_password} onChange={v => setPw(p => ({ ...p, current_password: v }))} placeholder="••••••" half />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <FormField label="New Password" type="password" value={pw.new_password} onChange={v => setPw(p => ({ ...p, new_password: v }))} placeholder="Min 6 characters" half />
          <FormField label="Confirm New Password" type="password" value={pw.confirm} onChange={v => setPw(p => ({ ...p, confirm: v }))} placeholder="Re-type new password" half />
        </div>
        {pwMsg && <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 600, color: pwMsg.startsWith("✓") ? T.green : T.red }}>{pwMsg}</div>}
      </SectionCard>
    </div>
  );
}

// ─── COMPANY PRACTICES ───────────────────────────────────────────────
// Ye company settings nahi hain — ye wo sawaal hain jinka jawab app me kahin
// set nahi hota, aur is liye Sahayak ab tak "apne admin se poochein" bolkar
// taal deta tha. Admin ek baar likh de, bot wahi jawab dene lagta hai.
// Sawaalon ki list backend (services/companyPractices.js) se aati hai, yahan
// hardcode NAHI hai — warna screen ka sawaal aur bot ka sawaal alag ho jaate.
function CompanyPractices() {
  const [fields, setFields] = useState([]);
  const [vals, setVals] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get("/settings/practices").then(r => {
      if (r?.success && Array.isArray(r.data)) {
        setFields(r.data);
        setVals(Object.fromEntries(r.data.map(f => [f.key, f.value || ""])));
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const filled = fields.filter(f => (vals[f.key] || "").trim()).length;

  const save = async () => {
    setSaving(true); setErr("");
    try {
      // Poora set bhejte hain, sirf badle hue nahi — backend khali value ko
      // "row hata do" maanta hai, to khali karna bhi save hona chahiye.
      const r = await api.put("/settings/practices", vals);
      if (r?.success === false) throw new Error(r.message || "Save failed");
      setSavedTick(true);
      setTimeout(() => setSavedTick(false), 1800);
    } catch (e) { setErr(e?.message || "Save failed"); }
    setSaving(false);
  };

  if (loading) return <div style={{ padding: 30, fontSize: 13, color: T.textLight }}>Loading…</div>;

  const groups = [];
  for (const f of fields) {
    const g = groups.find(x => x.name === f.group);
    if (g) g.items.push(f); else groups.push({ name: f.group, items: [f] });
  }

  const saveBtn = (
    <button onClick={save} disabled={saving}
      style={{ padding: "8px 18px", borderRadius: 8, background: savedTick ? T.green : `linear-gradient(135deg, ${T.blue}, ${T.blueMid})`, color: "white", fontSize: 13, fontWeight: 600, border: "none", cursor: saving ? "wait" : "pointer", opacity: saving ? 0.7 : 1 }}>
      {savedTick ? "✓ Saved" : saving ? "Saving..." : "Save"}
    </button>
  );

  return (
    <div>
      <SectionCard
        title="Sahayak ke liye aapki practice"
        desc="Ye sawaal app ki setting se nahi nikalte — ye aapki company ka apna tareeka hai. Jo aap yahan likhenge, Sahayak (AI) wahi jawab staff ko dega. Khaali chhodna theek hai — us sawaal par bot pehle jaisa 'apne admin se poochein' hi kahega."
        action={saveBtn}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, paddingTop: 6 }}>
          <div style={{ flex: 1, height: 6, background: T.borderLight, borderRadius: 4, overflow: "hidden" }}>
            <div style={{ width: `${fields.length ? Math.round((filled / fields.length) * 100) : 0}%`, height: "100%", background: T.blue, transition: "width 0.2s" }}/>
          </div>
          <div style={{ fontSize: 12, color: T.textMid, fontWeight: 600, whiteSpace: "nowrap" }}>{filled} / {fields.length} bhare</div>
        </div>
        {err && <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 600, color: T.red }}>{err}</div>}
      </SectionCard>

      {groups.map(g => (
        <SectionCard key={g.name} title={g.name}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 6 }}>
            {g.items.map(f => (
              <div key={f.key}>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: T.textMid, display: "block", marginBottom: 6 }}>{f.q}</label>
                {f.options ? (
                  <PickSelect value={vals[f.key] || ""} onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))}
                    style={{ width: "100%", maxWidth: 420, padding: "10px 12px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`, fontSize: 13.5, color: T.text, background: "white", outline: "none", fontFamily: T.font, boxSizing: "border-box" }}>
                    <option value="">— chuna nahi —</option>
                    {f.options.map(o => <option key={o} value={o}>{o}</option>)}
                  </PickSelect>
                ) : f.long ? (
                  <textarea value={vals[f.key] || ""} onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))}
                    placeholder={f.hint || ""} rows={3} maxLength={300}
                    style={{ width: "100%", padding: "10px 12px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`, fontSize: 13.5, color: T.text, background: "white", outline: "none", fontFamily: T.font, boxSizing: "border-box", resize: "vertical" }}/>
                ) : (
                  <input value={vals[f.key] || ""} onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))}
                    placeholder={f.hint || ""} maxLength={300}
                    style={{ width: "100%", maxWidth: 420, padding: "10px 12px", borderRadius: T.radiusSm, border: `1.5px solid ${T.border}`, fontSize: 13.5, color: T.text, background: "white", outline: "none", fontFamily: T.font, boxSizing: "border-box" }}/>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      ))}

      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 20 }}>{saveBtn}</div>
    </div>
  );
}

// ── OTHER SETTINGS ────────────────────────────────────────────────
// Functional switches that change how the app behaves — kept apart from
// Company Practices, which are free-text answers feeding the support bot.
// The catalogue lives on the server; this screen only renders what it sends,
// so adding a switch later needs no change here.
function OtherSettings() {
  const [prefs, setPrefs]   = useState([]);
  const [loading, setLoad]  = useState(true);
  const [saving, setSaving] = useState("");
  const [toast, setToast]   = useState(null);
  const flash = (m, t = "ok") => { setToast({ m, t }); setTimeout(() => setToast(null), 2400); };

  useEffect(() => {
    api.get("/settings/prefs").then(r => {
      // Hazri ke mode (att_*) isi catalogue me rehte hain par unka ghar
      // "Attendance Settings" tab hai — yahan dobara dikhana bhram tha.
      // Ye page sirf task screen ki baat karta hai.
      const rows = r?.success && Array.isArray(r.data) ? r.data : [];
      setPrefs(rows.filter(x => !String(x.key).startsWith("att_")));
    }).finally(() => setLoad(false));
  }, []);

  const save = async (key, value) => {
    setPrefs(p => p.map(x => x.key === key ? { ...x, value, is_default: false } : x));
    setSaving(key);
    const r = await api.put("/settings/prefs", { [key]: value });
    setSaving("");
    if (!r?.success) { flash(r?.message || "Save nahi hua", "error"); return; }
    flash("Setting save ho gayi");
  };

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#6B7280", fontSize: 13 }}>Loading…</div>;

  return (
    <div style={{ maxWidth: 760 }}>
      {toast && (
        <div style={{ position: "fixed", top: 18, right: 22, zIndex: 9999, padding: "10px 16px", borderRadius: 9,
          fontSize: 13, fontWeight: 600, background: toast.t === "error" ? "#FEF2F2" : "#ECFDF5",
          color: toast.t === "error" ? "#DC2626" : "#059669",
          border: `1px solid ${toast.t === "error" ? "#FECACA" : "#A7F3D0"}` }}>{toast.m}</div>
      )}
      {!prefs.length && (
        <div style={{ padding: 30, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Abhi koi setting nahi.</div>
      )}
      {/* Server har pref ke saath uska group bhejta hai. Ek group ke andar
          "on/off" wali settings ek hi card me patti-patti karke baithti hain
          — chhe alag card me chhe do-option wale radio jode padhne me thak
          dete hain, aur ye sab ek hi screen ke switch hain. */}
      {groupsOf(prefs).map(g => (
        <div key={g.name || "_"} style={{ marginBottom: 22 }}>
          {g.name && (
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase",
              letterSpacing: ".6px", marginBottom: 8 }}>{g.name}</div>
          )}
          {g.bools.length > 0 && (
            <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, marginBottom: g.choices.length ? 12 : 0 }}>
              {g.bools.map((p, i) => {
                const on = p.value !== "off";
                return (
                  <div key={p.key} style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "13px 18px",
                    borderTop: i ? "1px solid #F3F4F6" : "none" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: "#111827" }}>{p.label}</div>
                      {p.hint && <div style={{ fontSize: 12, color: "#6B7280", marginTop: 3, lineHeight: 1.5 }}>{p.hint}</div>}
                    </div>
                    <button onClick={() => save(p.key, on ? "off" : "on")} disabled={saving === p.key}
                      title={on ? "Dikh raha hai" : "Chhupa hai"}
                      style={{ width: 44, height: 25, borderRadius: 13, border: "none", flexShrink: 0, marginTop: 2,
                        background: on ? "#4B45C4" : "#D1D5DB", cursor: saving === p.key ? "wait" : "pointer",
                        padding: 0, position: "relative", transition: "background .15s" }}>
                      <span style={{ position: "absolute", top: 3, left: on ? 22 : 3, width: 19, height: 19,
                        borderRadius: "50%", background: "#fff", transition: "left .15s", display: "block" }}/>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {g.choices.map(p => (
            <div key={p.key} style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: "16px 18px", marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{p.label}</div>
              {p.hint && <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4, lineHeight: 1.55 }}>{p.hint}</div>}
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                {(p.options || []).map(o => {
                  const on = p.value === o.v;
                  return (
                    <label key={o.v} style={{ display: "flex", alignItems: "flex-start", gap: 9, padding: "10px 12px",
                      borderRadius: 9, cursor: "pointer",
                      border: `1.5px solid ${on ? "#4B45C4" : "#E5E7EB"}`, background: on ? "#EEF0FB" : "#fff" }}>
                      <input type="radio" name={p.key} checked={on} onChange={() => save(p.key, o.v)}
                        disabled={saving === p.key} style={{ marginTop: 2, accentColor: "#4B45C4" }}/>
                      <span style={{ fontSize: 13, color: on ? "#111827" : "#374151", fontWeight: on ? 600 : 400 }}>{o.l}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
      {/* Photo ki policy usi screen ke saath — switch upar, photo neeche.
          Ye Photo Settings page se alag copy nahi hai, wahi API hai. */}
      <TaskPhotoPolicy/>
    </div>
  );
}

// Server ke bheje kram me hi group banate hain — catalogue ka kram hi
// screen ka kram hai, isliye yahan koi apni sorting nahi.
function groupsOf(prefs) {
  const out = [];
  for (const p of prefs) {
    const name = p.group || null;
    let g = out.find(x => x.name === name);
    if (!g) { g = { name, bools: [], choices: [] }; out.push(g); }
    (p.type === "bool" ? g.bools : g.choices).push(p);
  }
  return out;
}

// ════════════════════════════════════════════════════════════════
// Integrations → GPS / Telematics (P4, 17 Oct 2026)
// Company ke GPS vendor account — ek se zyada bhi (alag vendor, ya ek hi
// vendor ke do resource). Dashboard Machinery → GPS me hai; yahan setup,
// token, "vendor kya deta hai" aur har sync ka log. Token server par BAND
// (encrypted) rehta hai — screen par sirf aakhri 4 akshar.
// Setup / sync / band-chalu = Machinery CREATE (server: routes/telematics.js).
// ════════════════════════════════════════════════════════════════
const TG_AUTO = [0, 5, 10, 15, 30, 60];
const tgDT = (v) => (v ? new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const tgInp = { width: "100%", padding: "8px 10px", borderRadius: 8, border: `1.5px solid ${T.border}`, fontSize: 13, outline: "none", fontFamily: "inherit", boxSizing: "border-box", background: T.card, color: T.text };
const tgLbl = { fontSize: 11.5, fontWeight: 600, color: T.textMid, margin: "12px 0 5px" };
const tgBtn = (kind) => ({
  padding: "7px 14px", borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  border: kind === "primary" ? "none" : `1.5px solid ${T.border}`,
  background: kind === "primary" ? T.blue : kind === "danger" ? T.redSoft : T.card,
  color: kind === "primary" ? "#fff" : kind === "danger" ? T.red : T.textMid,
});
const tgPill = (txt, c, bg) => (
  <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 10, color: c, background: bg, whiteSpace: "nowrap" }}>{txt}</span>
);
const TG_CAPS = ["daily", "fuel_events", "parking", "trips", "live_position", "tank_level", "odometer", "unit_id", "push"];
const tgBlank = (vendor) => ({ vendor, name: "", base_url: "", api_token: "", resource_id: "", groups: [{ objectId: "", label: "" }], report_id: 2, auto_sync_min: 15 });

function GpsIntegrations() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [form, setForm] = useState(null);          // { id?, ...fields }
  const [busy, setBusy] = useState("");
  const [test, setTest] = useState(null);
  const [logFor, setLogFor] = useState(null);
  const [log, setLog] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = async () => {
    const r = await api.get("/telematics/accounts").catch(() => null);
    if (r && r.success) { setData(r.data); setErr(null); } else setErr((r && r.message) || t("common.something_went_wrong"));
  };
  useEffect(() => { load(); }, []);

  const vendors = (data && data.vendors) || [];
  const vendorOf = (k) => vendors.find((v) => v.key === k) || null;
  const capsOf = (k) => (vendorOf(k) || {}).caps || {};
  const fieldsOf = (k) => (vendorOf(k) || {}).fields || ["base_url", "api_token", "resource_id", "groups", "report_id"];

  const openNew = () => { setForm(tgBlank((vendors[0] && vendors[0].key) || "technoton")); setTest(null); setMsg(null); };
  const openEdit = (a) => {
    setForm({
      id: a.id, vendor: a.vendor, name: a.name || "", base_url: a.base_url || "", api_token: a.api_token_masked || "",
      resource_id: a.resource_id || "", groups: (a.groups && a.groups.length ? a.groups : [{ objectId: "", label: "" }]).map((g) => ({ objectId: String(g.objectId || ""), label: g.label || "" })),
      report_id: a.report_id || 2, auto_sync_min: a.auto_sync_min != null ? Number(a.auto_sync_min) : 15,
    });
    setTest(null); setMsg(null);
  };
  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const body = () => ({
    ...(form.id ? { account_id: form.id } : { create: true, vendor: form.vendor }),
    name: form.name, base_url: form.base_url, api_token: form.api_token, resource_id: form.resource_id,
    groups: form.groups.filter((g) => String(g.objectId).trim()), report_id: Number(form.report_id) || 2,
    auto_sync_min: Number(form.auto_sync_min),
  });

  const doTest = async () => {
    setBusy("test"); setTest(null);
    const r = await api.post("/telematics/config/test", body()).catch((e) => ({ success: false, message: e.message }));
    setBusy("");
    setTest(r && r.success ? { ok: true, d: r.data } : { ok: false, m: (r && r.message) || "—" });
  };
  const doSave = async () => {
    setBusy("save");
    const r = await api.post("/telematics/config", body()).catch((e) => ({ success: false, message: e.message }));
    setBusy("");
    if (!r || r.success === false) { setMsg({ ok: false, t: (r && r.message) || "—" }); return; }
    setForm(null); setTest(null); setMsg({ ok: true, t: t("settings.tg_saved") });
    load();
  };
  const doSync = async (a) => {
    setBusy("sync" + a.id);
    const r = await api.post("/telematics/sync", { account_id: a.id }).catch((e) => ({ success: false, message: e.message }));
    setBusy("");
    setMsg(r && r.success ? { ok: true, t: t("settings.tg_sync_shuru") } : { ok: false, t: (r && r.message) || "—" });
    setTimeout(load, 1500);
  };
  const doActive = async (a, active) => {
    if (!active && !window.confirm(t("settings.tg_band_q", { name: a.name || a.vendor_label }))) return;
    setBusy("act" + a.id);
    const r = await api.post(`/telematics/accounts/${a.id}/active`, { active }).catch((e) => ({ success: false, message: e.message }));
    setBusy("");
    if (!r || r.success === false) { setMsg({ ok: false, t: (r && r.message) || "—" }); return; }
    load();
  };
  const openLog = async (a) => {
    if (logFor === a.id) { setLogFor(null); return; }
    setLogFor(a.id); setLog(null);
    const r = await api.get(`/telematics/accounts/${a.id}/log`).catch(() => null);
    setLog(r && r.success ? r.data : []);
  };

  if (err) return <div style={{ padding: 20, color: T.red, fontSize: 13 }}>{err}</div>;
  if (!data) return <div style={{ padding: 30, fontSize: 13, color: T.textLight }}>{t("common.loading")}</div>;
  const accounts = data.accounts || [];

  const fieldInput = (k) => {
    if (k === "groups") {
      return (
        <div key={k}>
          <div style={tgLbl}>{t("settings.tg_f_groups")}</div>
          {form.groups.map((g, i) => (
            <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
              <input value={g.objectId} placeholder="objectId" onChange={(e) => setF("groups", form.groups.map((x, j) => (j === i ? { ...x, objectId: e.target.value } : x)))} style={{ ...tgInp, flex: 1 }} />
              <input value={g.label} placeholder={t("settings.tg_group_naam_ph")} onChange={(e) => setF("groups", form.groups.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} style={{ ...tgInp, flex: 1 }} />
              {form.groups.length > 1 && <button type="button" onClick={() => setF("groups", form.groups.filter((_, j) => j !== i))} style={tgBtn("danger")}>×</button>}
            </div>
          ))}
          <button type="button" onClick={() => setF("groups", [...form.groups, { objectId: "", label: "" }])} style={tgBtn()}>{t("settings.tg_group_add")}</button>
          <div style={{ fontSize: 11, color: T.textLight, marginTop: 4 }}>{t("settings.tg_f_groups_hint")}</div>
        </div>
      );
    }
    const type = k === "api_token" ? "password" : k === "report_id" ? "number" : "text";
    return (
      <div key={k}>
        <div style={tgLbl}>{t("settings.tg_f_" + k)}</div>
        <input type={type} value={form[k] == null ? "" : form[k]} onChange={(e) => setF(k, e.target.value)}
          onFocus={(e) => { if (k === "api_token" && String(form.api_token).startsWith("••••")) { setF("api_token", ""); e.target.value = ""; } }}
          placeholder={k === "base_url" ? "https://…" : ""} style={tgInp} autoComplete="off" />
        {k === "api_token" && form.id ? <div style={{ fontSize: 11, color: T.textLight, marginTop: 4 }}>{t("settings.tg_token_hint")}</div> : null}
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 920 }}>
      <SectionCard title={t("settings.tg_title")} desc={t("settings.tg_desc")}
        action={!form ? <button type="button" onClick={openNew} style={tgBtn("primary")}>{t("settings.tg_naya")}</button> : null}>
        <div style={{ fontSize: 12, color: T.textMid, background: T.blueSoft, borderRadius: 8, padding: "9px 12px", margin: "8px 0 4px", lineHeight: 1.55 }}>
          {t("settings.tg_note")}
        </div>
        {msg && <div style={{ fontSize: 12.5, fontWeight: 600, color: msg.ok ? T.green : T.red, margin: "8px 0" }}>{msg.t}</div>}

        {form && (
          <div style={{ border: `1.5px solid ${T.blue}`, borderRadius: 10, padding: "12px 16px 16px", margin: "12px 0" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{form.id ? t("settings.tg_edit") : t("settings.tg_naya_title")}</div>
            {!form.id && (
              <>
                <div style={tgLbl}>{t("settings.tg_vendor")}</div>
                <PickSelect value={form.vendor} onChange={(e) => setForm({ ...tgBlank(e.target.value), name: form.name })} style={tgInp}>
                  {vendors.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
                </PickSelect>
              </>
            )}
            <div style={tgLbl}>{t("settings.tg_f_name")}</div>
            <input value={form.name} onChange={(e) => setF("name", e.target.value)} placeholder={t("settings.tg_name_ph")} style={tgInp} />
            {fieldsOf(form.vendor).map(fieldInput)}
            <div style={tgLbl}>{t("settings.tg_auto")}</div>
            <PickSelect value={String(form.auto_sync_min)} onChange={(e) => setF("auto_sync_min", Number(e.target.value))} style={tgInp}>
              {TG_AUTO.map((n) => <option key={n} value={String(n)}>{n ? t("settings.tg_auto_n", { n }) : t("settings.tg_auto_band")}</option>)}
            </PickSelect>
            <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
              <button type="button" onClick={doTest} disabled={!!busy} style={tgBtn()}>{busy === "test" ? t("settings.tg_test_chal") : t("settings.tg_test")}</button>
              <button type="button" onClick={doSave} disabled={!!busy} style={tgBtn("primary")}>{busy === "save" ? t("common.saving") : t("common.save")}</button>
              <button type="button" onClick={() => { setForm(null); setTest(null); }} disabled={!!busy} style={tgBtn()}>{t("common.cancel")}</button>
            </div>
            {test && (
              <div style={{ marginTop: 12, fontSize: 12, lineHeight: 1.6, color: test.ok ? T.text : T.red }}>
                {!test.ok ? test.m : (
                  <>
                    <div style={{ fontWeight: 700, color: T.green }}>{t("settings.tg_test_ok", { day: test.d.day })}</div>
                    {test.d.groups.map((g) => (
                      <div key={g.group}>
                        <b>{g.group}</b>: {t("settings.tg_test_units", { n: g.units.length })}
                        <span style={{ color: T.textLight }}> — {g.units.slice(0, 6).map((u) => u.name).join(", ")}{g.units.length > 6 ? " …" : ""}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {accounts.length === 0 && !form && (
          <div style={{ padding: "20px 0", fontSize: 13, color: T.textLight }}>{t("settings.tg_koi_nahi")}</div>
        )}
        {accounts.map((a) => {
          const caps = capsOf(a.vendor);
          const s = a.sync || {};
          const active = Number(a.is_active) === 1;
          return (
            <div key={a.id} style={{ borderTop: `1px solid ${T.borderLight}`, padding: "14px 0", opacity: active ? 1 : 0.6 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{a.name || a.vendor_label}</span>
                {a.name && tgPill(a.vendor_label, T.textMid, T.borderLight)}
                {active ? tgPill(t("settings.tg_chalu"), T.green, T.greenSoft) : tgPill(t("settings.tg_band"), T.textMid, T.borderLight)}
                {!a.api_token_ok && tgPill(t("settings.tg_token_kharab"), T.red, T.redSoft)}
                {a.api_token_sealed ? tgPill("🔒 " + t("settings.tg_token_band"), T.purple, T.purpleSoft) : null}
              </div>
              <div style={{ fontSize: 12, color: T.textMid, marginTop: 5 }}>
                {t("settings.tg_ginti", { u: a.units, l: a.linked, p: a.pending })}
                {" · "}{Number(a.auto_sync_min) > 0 ? t("settings.tg_auto_n", { n: a.auto_sync_min }) : t("settings.tg_auto_band")}
                {" · "}{t("settings.tg_token", { m: a.api_token_masked || "—" })}
              </div>
              <div style={{ fontSize: 12, marginTop: 3, color: s.status === "error" ? T.red : T.textLight }}>
                {s.running ? t("settings.tg_sync_chal") : s.last_at
                  ? t("settings.tg_last_sync", { time: tgDT(s.last_at) }) + (s.status === "error" ? " — " + (s.error || "") : " ✓")
                  : t("settings.tg_sync_kabhi_nahi")}
              </div>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 7 }}>
                {TG_CAPS.filter((k) => k in caps).map((k) => (
                  <span key={k} title={t("settings.tg_cap_hint")} style={{ fontSize: 10.5, padding: "2px 8px", borderRadius: 10, border: `1px solid ${caps[k] ? T.green + "55" : T.border}`, color: caps[k] ? T.green : T.textLight }}>
                    {(caps[k] ? "✓ " : "✗ ") + t("settings.tg_cap_" + k)}
                  </span>
                ))}
              </div>
              <div style={{ display: "flex", gap: 7, marginTop: 10, flexWrap: "wrap" }}>
                <button type="button" onClick={() => openEdit(a)} disabled={!!busy} style={tgBtn()}>{t("settings.tg_edit_btn")}</button>
                {active && <button type="button" onClick={() => doSync(a)} disabled={!!busy || s.running} style={tgBtn()}>{busy === "sync" + a.id ? "…" : t("settings.tg_sync_now")}</button>}
                <button type="button" onClick={() => openLog(a)} style={tgBtn()}>{logFor === a.id ? t("settings.tg_log_band") : t("settings.tg_log")}</button>
                <button type="button" onClick={() => doActive(a, !active)} disabled={!!busy} style={tgBtn(active ? "danger" : undefined)}>
                  {active ? t("settings.tg_band_karo") : t("settings.tg_chalu_karo")}
                </button>
              </div>
              {logFor === a.id && (
                <div style={{ marginTop: 10, border: `1px solid ${T.border}`, borderRadius: 8, overflow: "hidden" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "130px 80px 50px 60px 60px 60px 70px 1fr", gap: 8, padding: "7px 10px", background: T.borderLight, fontSize: 10.5, fontWeight: 700, color: T.textMid, textTransform: "uppercase" }}>
                    <span>{t("settings.tg_l_samay")}</span><span>{t("settings.tg_l_kism")}</span><span></span>
                    <span>{t("settings.tg_l_call")}</span><span>{t("settings.tg_l_unit")}</span><span>{t("settings.tg_l_event")}</span>
                    <span>{t("settings.tg_l_der")}</span><span>{t("settings.tg_l_galti")}</span>
                  </div>
                  {log == null && <div style={{ padding: 10, fontSize: 12, color: T.textLight }}>{t("common.loading")}</div>}
                  {log != null && log.length === 0 && <div style={{ padding: 10, fontSize: 12, color: T.textLight }}>{t("settings.tg_log_khali")}</div>}
                  {(log || []).map((l) => (
                    <div key={l.id} style={{ display: "grid", gridTemplateColumns: "130px 80px 50px 60px 60px 60px 70px 1fr", gap: 8, padding: "6px 10px", borderTop: `1px solid ${T.borderLight}`, fontSize: 11.5, color: T.textMid }}>
                      <span>{tgDT(l.started_at)}</span>
                      <span>{t("settings.tg_kind_" + l.kind)}</span>
                      <span style={{ fontWeight: 700, color: l.ok == null ? T.amber : Number(l.ok) ? T.green : T.red }}>{l.ok == null ? "…" : Number(l.ok) ? "✓" : "✗"}</span>
                      <span>{l.calls ?? "—"}</span><span>{l.units ?? "—"}</span><span>{l.events ?? "—"}</span>
                      <span>{l.ms != null ? Math.round(l.ms / 1000) + " s" : "—"}</span>
                      <span style={{ color: T.red, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={l.error || ""}>{l.error || ""}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </SectionCard>
    </div>
  );
}

const settingsSections = [
  { id: "profile",       label: "My Profile",           Icon: IcUsers,     Comp: MyProfile,              section: "ACCOUNT" },
  { id: "company",       label: "Company Profile",      Icon: IcBuilding,  Comp: CompanySettings,        section: "GENERAL" },
  { id: "roles",         label: "Roles & Access",       Icon: IcShield,    Comp: RolesAccess,            section: null },
  { id: "approval",      label: "Multi-Level Approval", Icon: IcLayers,    Comp: ApprovalSettings,       section: null },
  { id: "practices",     label: "Company Practices",    Icon: IcClipboard, Comp: CompanyPractices,       section: null },
  { id: "other",         label: "Task Screen",          Icon: IcLayers,    Comp: OtherSettings,          section: null },
  { id: "backdate",      labelKey: "backdate.tab",      Icon: IcCalendar,  Comp: BackDateControl,        section: null },
  { id: "photo",         label: "Photo Settings",       Icon: IcCamera,    Comp: PhotoSettings,          section: null },
  { id: "attendance",    label: "Attendance Settings",  Icon: IcCalendar,  Comp: AttendanceSettings,     section: null },
  { id: "locations",     label: "Office & Store",   Icon: IcBuilding,  Comp: LocationsSettings,      section: null },
  { id: "appearance",    label: "Appearance",           Icon: IcLayout,    Comp: UIPreferences,          section: "PERSONALIZATION" },
  { id: "bank",          label: "Bank Details",         Icon: IcBank,      Comp: BankDetails,            section: "FINANCE & MATERIAL" },
  { id: "material",      label: "Material Settings",    Icon: IcBox,       Comp: MaterialSettings,       section: null },
  { id: "finance",       label: "Finance Settings",     Icon: IcDollar,    Comp: FinanceSettings,        section: null },
  { id: "warehouse",     label: "Store Settings",   Icon: IcBox,       Comp: WarehouseSettings,      section: null },
  // Kaante ki settings apne tab me (2 Oct 2026) — naam t() se, baaki sidebar abhi English hai.
  { id: "weighbridge",   labelKey: "weigh.settings_tab", Icon: IcScale,     Comp: WeighbridgeSettings,    section: null },
  { id: "tripmaterial",  labelKey: "trip_stock.settings_tab", Icon: IcBox,  Comp: TripMaterialSettings,   section: null },
  { id: "wallet",        label: "Wallet Settings",      Icon: IcDollar,    Comp: WalletSettings,         section: null },
  // GPS / telematics vendor account (P4, 17 Oct 2026) — dashboard Machinery → GPS me
  { id: "integrations",  labelKey: "settings.tg_tab",   Icon: IcGlobe,     Comp: GpsIntegrations,        section: "INTEGRATIONS" },
  { id: "notifications", label: "Notifications",        Icon: IcBell,      Comp: NotificationSettings,   section: "SYSTEM" },
  { id: "sequences",     label: "Number Sequences",     Icon: IcHash,      Comp: NumberSequences,        section: null },
  { id: "audit",         label: "Audit Trail",          Icon: IcClipboard, Comp: AuditSettings,          section: null },
  { id: "recyclebin",    label: "Recycle Bin",          Icon: IcClipboard, Comp: RecycleBin,             section: null },
  { id: "features",      label: "Feature Requests",     Icon: IcEdit,      Comp: FeatureRequests,        section: "FEEDBACK" },
];

export default function SettingsModule({ initialSection = "company" } = {}) {
  const [activeSection, setActiveSection] = useState(initialSection);
  const ActiveComp = settingsSections.find(s => s.id === activeSection)?.Comp || CompanySettings;
  const labelOf = (s) => (s.labelKey ? t(s.labelKey) : s.label);
  const activeSec = settingsSections.find(s => s.id === activeSection);
  const activeLabel = activeSec ? labelOf(activeSec) : "Settings";
  const descMap = {
    recyclebin: "Permanently hataye gaye project/tender — 30 din tak wapas laye ja sakte hain",
    profile: "Manage your personal account and password",
    company: "Manage your company profile and regional settings", roles: "Configure user roles, permissions and project access",
    approval: "Set up multi-level approval workflows", backdate: t("backdate.tab_desc"),
    practices: "Aapki company ka apna tareeka — Sahayak inhi jawabon se madad karta hai",
    other: "Task kholne par kya dikhe — % bar, note, mic, Mark Used / MR / GRN ke button; aur progress qty me ya % me",
    attendance: "Configure attendance mode and payment cycle for each labour type",
    appearance: "Choose layout style and other visual preferences",
    bank: "Manage bank accounts and payment methods", material: "Configure material stock and inventory rules",
    finance: "Tax, invoicing, duplicate-payment guard and financial controls",
    warehouse: "Procurement mode, GRN photo policy and MR fulfillment flow",
    weighbridge: t("weigh.settings_tab_desc"),
    tripmaterial: t("trip_stock.settings_tab_desc"),
    wallet: "Staff wallet photo policy + auto-approve limits",
    integrations: t("settings.tg_tab_desc"),
    notifications: "Choose which in-app notifications you receive",
    sequences: "Configure auto-numbering for transactions", audit: "Audit trail and data retention settings",
    features: "Request new features and track their status",
  };

  // ── Khoj (2 Dec 2026, Prafull: "kaunsi setting kahan hai dhundhna mushkil") ──
  // Server wali list pehli baar khoj par hi aati hai — jo na mile (haq nahi) wo
  // chup-chaap chhoot jaati hai, baaki khoj chalti rehti hai.
  const [q, setQ] = useState("");
  const [srv, setSrv] = useState({});
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState(null);   // { n, id, tab, sub, module, at }
  const srvAsked = useRef(false);
  const searchRef = useRef(null);
  const contentRef = useRef(null);
  const loadSrv = () => {
    if (srvAsked.current) return;
    srvAsked.current = true;
    const get = (url, name, pick) => Promise.resolve(api.get(url)).then(r => {
      const rows = r && r.success ? pick(r) : null;
      if (Array.isArray(rows)) setSrv(s => ({ ...s, [name]: rows }));
    }).catch(() => {});
    get("/settings/prefs", "prefs", r => r.data);
    get("/settings/photo", "photo", r => r.data && r.data.locations);
    get("/settings/practices", "practices", r => r.data);
    get("/notifications/preferences", "notif", r => r.catalog);
    get("/approvals/workflows", "workflows", r => r.data);
  };
  const searching = q.trim() !== "";
  const index = useMemo(() => (searching ? buildIndex({
    t, srv,
    tabs: settingsSections.map(s => ({ id: s.id, name: labelOf(s), desc: descMap[s.id] })),
    approvals: APPROVAL_DEFAULTS,
    approvalGroup: cat => (APPROVAL_CATS.includes(cat) ? approvalCatTitle(cat) : null),
    perms: Object.keys(PERM_ROW_LABEL).map(name => ({ name, text: permRowLabel(name) })),
    canRoles: canAny("Users & Roles", "view", { strict: true }),
  }) : []), [searching, srv]); // eslint-disable-line react-hooks/exhaustive-deps
  const results = useMemo(() => searchSettings(index, q), [index, q]);
  const changeQ = (v) => { loadSrv(); setQ(v); setCursor(0); };
  const pick = (r, i) => {
    setCursor(i);
    setActiveSection(r.tab);
    setPicked(p => ({ n: (p ? p.n : 0) + 1, id: r.id, tab: r.tab, sub: r.sub, module: r.module, at: r.isTab ? null : r.at }));
  };
  // Tab badalne ke baad us setting tak scroll + ghera (apne aap hat jaata hai).
  useEffect(() => {
    if (!picked || !contentRef.current) return undefined;
    if (!picked.at) { contentRef.current.scrollTop = 0; return undefined; }
    return revealSetting(contentRef.current, picked.at);
  }, [picked]);
  // Menu se haath se tab kholna = khoj ka nishaan khatam (andar ka tab bhi na badle).
  const openTab = (id) => { setPicked(null); setActiveSection(id); };

  return (
    <div style={{ display: "flex", height: "100vh", background: T.bg, fontFamily: T.font, overflow: "hidden" }}>
      {/* Settings Sidebar */}
      <div style={{ width: 260, background: T.card, borderRight: `1px solid ${T.border}`, display: "flex", flexDirection: "column", overflow: "hidden", flexShrink: 0 }}>
        <div style={{ padding: "20px 20px 16px", borderBottom: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: T.text, letterSpacing: "-0.3px" }}>Settings</div>
          <div style={{ fontSize: 12, color: T.textLight, marginTop: 3 }}>Company Configuration</div>
          <SearchBox T={T} value={q} inputRef={searchRef} onChange={changeQ} onFocus={loadSrv}
            onMove={d => setCursor(c => Math.max(0, Math.min(results.length - 1, c + d)))}
            onEnter={() => { if (results[cursor]) pick(results[cursor], cursor); }} />
        </div>
        <nav style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
          {searching && <SearchResults T={T} q={q} results={results} cursor={cursor} pickedId={picked && picked.tab === activeSection ? picked.id : null}
            onPick={pick} iconOf={id => settingsSections.find(s => s.id === id)?.Icon} />}
          {!searching && settingsSections.map(item => {
            const isActive = activeSection === item.id;
            return (
              <div key={item.id}>
                {item.section && <div style={{ fontSize: 10, fontWeight: 700, color: T.textLight, letterSpacing: "1.2px", textTransform: "uppercase", padding: "16px 20px 6px" }}>{item.section}</div>}
                <button onClick={() => openTab(item.id)}
                  style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "10px 20px", border: "none", cursor: "pointer", background: isActive ? T.blueSoft : "transparent", borderRight: isActive ? `3px solid ${T.blue}` : "3px solid transparent", transition: "all 0.15s" }}
                  onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = T.borderLight; }}
                  onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = "transparent"; }}>
                  <div style={{ width: 30, height: 30, borderRadius: 7, background: isActive ? T.blue + "15" : T.borderLight, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <item.Icon size={16} color={isActive ? T.blue : T.textLight} />
                  </div>
                  <span style={{ fontSize: 13, fontWeight: isActive ? 650 : 450, color: isActive ? T.blue : T.textMid }}>{labelOf(item)}</span>
                </button>
              </div>
            );
          })}
        </nav>
        <div style={{ padding: "14px 20px", borderTop: `1px solid ${T.border}`, fontSize: 11, color: T.textLight }}>Construction Manager v2.1</div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "18px 28px", background: T.card, borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, color: T.text }}>{activeLabel}</div>
            <div style={{ fontSize: 12, color: T.textLight, marginTop: 2 }}>{descMap[activeSection]}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.textLight }}>
            <span>Settings</span><IcChevR size={12} color={T.textLight} /><span style={{ color: T.blue, fontWeight: 600 }}>{activeLabel}</span>
          </div>
        </div>
        <div ref={contentRef} style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
          <ActiveComp onGoto={openTab} focus={picked && picked.tab === activeSection ? picked : null} />
        </div>
      </div>
    </div>
  );
}

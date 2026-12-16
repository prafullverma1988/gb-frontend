// ════════════════════════════════════════════════════════════════
// Settings ka naksha (3 Dec 2026, Prafull: "sab idhar udhar ho gaya hai, user ko
// easily pata chale kaunsa setting kahan hoga"). Sirf data — kaunsa hissa, kaunsa
// page, kaun dekhe. Page ka andar SettingsModule me, khoj searchIndex.js me.
//
// Niyam:
//   1. Ek setting ka ek hi ghar; doosri jagah sirf link (LinkCards.js).
//   2. Page ka naam kaam ka naam — "Other" / "General" jaisa mila-jula page nahi.
//   3. Jo badal sako wahi dikhe (who).
// Naya page: yahan + SettingsModule ke pageBody + searchIndex TAB_WORDS + KB 00-general.
// ════════════════════════════════════════════════════════════════

// who — server ki rok jaisa (kisi page ka GET khula ho tab bhi, badal sakne wale ko hi):
//   all       har koi                 admin   sirf Admin (requireRole("admin"))
//   people    Users & Roles ka View   places  Office = Projects Edit, Store = Warehouse Create / Edit
//   machine   Admin, ya Machinery ka Create (GPS account), ya Settings ka Edit (machine setting ka link)
export const GROUPS = [
  { id: "account", k: "settings.mg_account", pages: [
    { id: "profile",       who: "all" },
    { id: "notifications", who: "all" },
  ] },
  { id: "company", k: "settings.mg_company", pages: [
    { id: "company",   who: "admin" },
    { id: "locations", who: "places" },
    { id: "bank",      who: "admin" },
  ] },
  { id: "people", k: "settings.mg_people", pages: [
    { id: "users",  who: "people" },
    { id: "roles",  who: "people" },
    { id: "access", who: "people" },
  ] },
  { id: "control", k: "settings.mg_control", pages: [
    { id: "approval",  who: "admin" },
    { id: "entrydate", who: "admin" },
    { id: "photo",     who: "admin" },
  ] },
  { id: "work", k: "settings.mg_work", pages: [
    { id: "task",        who: "admin" },
    { id: "attendance",  who: "admin" },
    { id: "material",    who: "admin" },
    { id: "weighbridge", who: "admin" },
    { id: "machine",     who: "machine" },
    { id: "money",       who: "admin" },
  ] },
  { id: "record", k: "settings.mg_record", pages: [
    { id: "practices",  who: "admin" },
    { id: "audit",      who: "admin" },
    { id: "recyclebin", who: "admin" },
  ] },
];
// Menu ke sabse neeche chhota link — setting nahi, madad hai.
export const FOOT_PAGES = [{ id: "features", who: "all" }];

// Naam / ek line: settings.mp_<id>, settings.mp_<id>_d (teeno bhasha)
export const nameKey = (id) => "settings.mp_" + id;
export const descKey = (id) => "settings.mp_" + id + "_d";

// Purane page → naya ghar (purana link / andar ka jump toote nahi).
export const ALIAS = {
  other: "task", backdate: "entrydate", appearance: "profile", finance: "money", wallet: "money",
  warehouse: "material", tripmaterial: "machine", integrations: "machine", sequences: "home",
};
export const resolvePage = (id) => ALIAS[id] || id;

// Server ki pasand (GET /settings/prefs) ka ghar. Jo yahan nahi wo Task aur Site —
// server par nayi pasand jodo to apne aap wahan dikhti hai; kahin aur honi chahiye to yahan likho.
const PREF_HOME = { entry_edit_hours: "entrydate", mr_dest_choice: "material", custody_scope: "material", custody_items: "material",
  site_stock_block: "material", po_mr_limit: "material", low_stock_alert: "material", site_low_stock_mr: "material", budget_alert_pct: "money",
  mr_estimate_limit: "material", default_gst_pct: "money", tds_alert: "money", tds_cut: "money", cash_day_limit: "money",
  photo_computer_block: "photo" };
// Inka apna card hai (WarehouseSettings, AttendanceSettings) — PrefCards dobara na dikhaye.
// Hazri page par PrefCards sirf "Hazri me kaun se mazdoor" (att_show_*) dikhata hai.
export const OWN_CARD = new Set(["mr_dest_choice", "custody_scope", "custody_items", "att_company_mode", "att_subcon_mode", "att_vendor_mode"]);
export const prefHome = (key) => (String(key).startsWith("att_") ? "attendance" : PREF_HOME[key] || "task");

// can = { isAdmin, canAny } — utils/perms se, test me nakli
export function canSee(who, { isAdmin, canAny }) {
  if (who === "all" || isAdmin) return true;
  const S = { strict: true };
  if (who === "people") return canAny("Users & Roles", "view", S);
  if (who === "places") return canAny("Projects", "edit", S) || canAny("Warehouse", "edit", S) || canAny("Warehouse", "create", S);
  if (who === "machine") return canAny("Machinery", "create", S) || canAny("Settings", "edit", S);
  return false;
}
export function visibleGroups(can) {
  return GROUPS.map((g) => ({ ...g, pages: g.pages.filter((p) => canSee(p.who, can)) })).filter((g) => g.pages.length);
}

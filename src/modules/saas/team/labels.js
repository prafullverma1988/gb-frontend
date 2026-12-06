// Team → Roles ke label. Area/key ki list server se aati hai
// (GET /saas-admin/team/catalogue = utils/saasAccess.js CATALOGUE);
// yahan sirf unke aam bolchaal wale naam. Naya area server me jode to yahan
// naam bhi do — warna key hi dikhegi (toot-ta kuch nahi).

export const AREA_LABEL = {
  dashboard:  "Dashboard (platform ke number)",
  leads:      "Leads (sales)",
  customers:  "Customers aur contract",
  companies:  "Companies aur unke users",
  billing:    "Invoices aur AI Billing",
  partners:   "Partners",
  support:    "Tickets (bug / query)",
  kb:         "KB gaps (bot ki seekh)",
  requests:   "Feature requests",
  onboarding: "Go-Live aur GPS setup",
  demo:       "Demo companies",
  userview:   "User ki nazar se dekho (phone)",
  platform:   "AI Models aur platform settings",
  audit:      "Audit aur Team activity",
  team:       "Team aur roles",
};

export const KEY_LABEL = {
  view: "Dekhna",
  work: "Kaam karna",
  "customers.contract": "Contract, limit, plan",
  "customers.suspend": "Customer band / chalu",
  "companies.password": "User ka password reset",
  "companies.modules": "Module on / off",
  "companies.toggle": "Company band / chalu",
  "companies.export": "Data export",
  "companies.internal": "Internal / demo nishaan",
  "companies.delete": "Company delete — request / manzoori",
  "billing.paid": "Paid / revert / cancel",
  "billing.rates": "Rate card aur AI terms",
  "partners.payout": "Payout, bank details",
  "demo.reset": "Demo data bharna / reset",
  "userview.edit": "Edit bhi kar sake",
  "platform.work": "Badalna (settings, scheduler)",
  "team.manage": "Member aur role banana",
};

export const keyLabel = (key) => {
  const lvl = key.split(".")[1];
  return KEY_LABEL[key] || KEY_LABEL[lvl] || key;
};

export const DEPTS = [
  { v: "management", l: "Management" },
  { v: "support",    l: "Support" },
  { v: "sales",      l: "Sales" },
  { v: "onboarding", l: "Onboarding" },
  { v: "accounts",   l: "Accounts" },
  { v: "tech",       l: "Tech" },
];
export const deptLabel = (v) => (DEPTS.find((d) => d.v === v) || {}).l || v || "—";

// Catalogue ki saari key (area.view, area.work, area.<naazuk>)
export const allKeys = (catalogue) =>
  (catalogue || []).flatMap((a) => [...a.levels, ...(a.sensitive || [])].map((k) => a.area + "." + k));

// "Ye role kya NAHI kar sakta" — jin area me kuch bhi nahi, unke naam.
export const cannotDo = (catalogue, perms) => {
  const has = new Set(perms || []);
  return (catalogue || []).filter((a) => !has.has(a.area + ".view")).map((a) => AREA_LABEL[a.area] || a.area);
};

export const userViewLevel = (perms, isOwner) => {
  if (isOwner) return "Edit bhi";
  const p = new Set(perms || []);
  return p.has("userview.edit") ? "Edit bhi" : p.has("userview.view") ? "Sirf dekhna" : "Nahi";
};

export const initials = (name) =>
  String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase();

export const ago = (d) => {
  if (!d) return "Kabhi nahi";
  const ms = Date.now() - new Date(d).getTime();
  const m = Math.round(ms / 60000);
  if (m < 2) return "Abhi";
  if (m < 60) return m + " min pehle";
  const h = Math.round(m / 60);
  if (h < 24) return h + " ghante pehle";
  const days = Math.round(h / 24);
  return days === 1 ? "Kal" : days + " din pehle";
};

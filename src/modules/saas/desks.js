// Sanchalan HQ ke desk — ek hi jagah. Do jagah padhe jaate hain:
//   • HQ staff (hq_staff login) — SaaSModule ka apna bayan rail
//   • super admin — app ke sidebar ka "SaaS Admin" dropdown (App.js)
// Har item ki ek permission (backend utils/saasAccess.js CATALOGUE); jo nahi
// khulta wo dikhta hi nahi. `global` = poore platform ka jod, sirf "sab
// companies" wale member ko.
import { IcTrend, IcFilter, IcUsers, IcDollar, IcBuilding, IcChk, IcLock,
         IcShield, IcClip, IcCog, IcActivity } from "./tokens";

export const DESKS = [
  { grp: null, items: [
    { id:"stats",     label:"Dashboard",        Icon:IcTrend,    perm:"dashboard.view", global:true },
  ]},
  { grp: "SALES", items: [
    { id:"leads",     label:"Leads",            Icon:IcFilter,   perm:"leads.view" },
    { id:"partners",  label:"Partners",         Icon:IcUsers,    perm:"partners.view" },
  ]},
  { grp: "CUSTOMERS", items: [
    { id:"customers", label:"Customers",        Icon:IcDollar,   perm:"customers.view" },
    { id:"companies", label:"Companies",        Icon:IcBuilding, perm:"companies.view" },
    { id:"users",     label:"All Users",        Icon:IcUsers,    perm:"companies.view" },
  ]},
  { grp: "BILLING", items: [
    { id:"aibilling", label:"AI Billing",       Icon:IcDollar,   perm:"billing.view", global:true },
  ]},
  { grp: "ONBOARDING", items: [
    { id:"golive",    label:"Go-Live",          Icon:IcChk,      perm:"onboarding.view" },
    { id:"sanchalan", label:"Demo / Internal",  Icon:IcLock,     perm:"demo.view" },
  ]},
  { grp: "SUPPORT", items: [
    { id:"bugs",      label:"Tickets",          Icon:IcShield,   perm:"support.view", badge:"tickets" },
    { id:"kbgaps",    label:"KB Gaps",          Icon:IcClip,     perm:"kb.view" },
    { id:"features",  label:"Feature Requests", Icon:IcClip,     perm:"requests.view" },
  ]},
  { grp: "PLATFORM", items: [
    { id:"aimodels",  label:"AI Models",        Icon:IcCog,      perm:"platform.view" },
    { id:"audit",     label:"Audit Logs",       Icon:IcActivity, perm:"audit.view", global:true },
  ]},
  { grp: "TEAM", items: [
    { id:"team",      label:"Team",             Icon:IcUsers,    perm:"team.view" },
  ]},
];
export const ALL_DESK_ITEMS = DESKS.flatMap((d) => d.items);

// Ye desk is aadmi ke liye khulega? (permission + global ho to "sab companies")
export const deskOpen = (hq, it) =>
  !!hq && (!!hq.owner || (hq.perms || []).includes(it.perm)) && (!it.global || hq.scope === "all");

// Login ke `user.hq` se; purane login (hq block se pehle) ka super_admin = Owner.
export const hqOf = (user) =>
  (user && user.hq) || (user && user.role === "super_admin" ? { owner: true, perms: [], scope: "all", role: "Owner" } : null);

// SaaS Leads ki pipeline — SaaSLeadsModule (rang ke saath) aur sidebar ka
// "SaaS Leads" dropdown dono isi se. Naya stage = yahan + backend saas-leads.
export const LEAD_STAGES = [
  { id:"new",       label:"New",       dot:"#0F766E" },
  { id:"contacted", label:"Contacted", dot:"#7C3AED" },
  { id:"demo",      label:"Demo",      dot:"#D97706" },
  { id:"trial",     label:"Trial",     dot:"#0891B2" },
  { id:"won",       label:"Won",       dot:"#059669" },
  { id:"lost",      label:"Lost",      dot:"#64748B" },
];

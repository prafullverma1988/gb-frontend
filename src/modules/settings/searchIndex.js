// ════════════════════════════════════════════════════════════════
// Settings ki khoj (2 Dec 2026, Prafull: "kaunsi setting kahan hai dhundhna
// mushkil — setting me universal search") — sirf hisaab, koi React nahi.
//
// Index teen jagah se banta hai:
//   1. page ke naam           — settings/menu.js (sirf wo page jo is aadmi ko dikhte hain)
//   2. server ki apni list    — Task Screen (prefs), Photo, Company Practices,
//                               Notifications, approval workflows. Nayi setting
//                               server par jodte hi khoj me apne aap aati hai.
//   3. ITEMS (neeche)         — jo card / switch code me likhe hain.
// Page khud kahan hai: settings/menu.js. Naya SectionCard / ToggleRow jodo to uska naam ITEMS me daalo (ya NOT_LISTED
// me wajah ke saath) — searchIndex.test.js warna laal ho jaata hai.
// ════════════════════════════════════════════════════════════════
import { prefHome, OWN_CARD } from "./menu";

// Har page ke doosre naam — log jis shabd se dhoondhte hain. Ye UI par nahi dikhte.
// 3 Dec 2026 se pehle ke page ka naam bhi yahin (task screen, store settings, back-date
// control…) — purani aadat wala bhi nayi jagah pahunche.
export const TAB_WORDS = {
  profile:       "my profile mera account naam photo login password bhasha language appearance layout look प्रोफाइल पासवर्ड भाषा",
  notifications: "notifications ghanti alert push suchna सूचना घंटी",
  company:       "company naam gst pan pata address logo website phone firm कंपनी पता",
  locations:     "office store warehouse godown jagah pata map geofence radius incharge locations स्टोर ऑफिस गोदाम",
  bank:          "bank details khata khaata cash account upi ifsc opening balance बैंक खाता",
  users:         "add user naya user banao staff login account mobile number password reset deactivate band karo यूजर स्टाफ",
  roles:         "permission adhikar haq ijazat tick access role admin supervisor custom role अधिकार रोल",
  access:        "project access store access assign kis user ko kaunsa project प्रोजेक्ट एक्सेस",
  approval:      "manzoori manjuri approve approver level limit chain kaun approve kare मंजूरी अप्रूवल",
  entrydate:     "back date control backdate purani tareekh pichhli date lock mahina band month lock entry edit तारीख एंट्री",
  photo:         "photo camera gallery tasveer gps location zaroori marzi band फोटो कैमरा",
  // Yahan ke switch (Pulse, Mark Used…) server ki list se khud aate hain — unke naam
  // yahan mat likho, warna setting se pehle ye page upar aata hai.
  task:          "task screen other settings progress kaam ki screen टास्क साइट",
  attendance:    "attendance settings hazri hajri haziri labour mazdoor punch name wise count ginti salary हाजिरी सैलरी",
  material:      "store settings warehouse settings store godown mr order procurement stock hold स्टोर गोदाम मटेरियल",
  weighbridge:   "weighbridge kaanta kanta dharam kaanta tolai wazan challan short tare weigh कांटा तौल",
  machine:       "integrations trip gadi gaadi gps telematics sensor vendor token tracking machinery unload ट्रिप मशीन",
  money:         "finance settings wallet settings paisa payment bill invoice negative balance duplicate wallet kharch imprest petty cash पैसा वॉलेट बिल",
  practices:     "company practices sahayak ai jawab company ka tareeka niyam सहायक",
  audit:         "log history kisne kiya kab record badlav इतिहास",
  recyclebin:    "delete hataya wapas restore undo project wapas laao डिलीट वापस",
  features:      "feature requests naya feature maango demand request",
};

// Server ki pasand ke doosre naam (naam / hint server se aata hai).
const PREF_WORDS = {
  site_stock_block: "restrict usage transfer minus negative stock mark used rok limit मटेरियल स्टॉक रोक",
  po_mr_limit:      "restrict po limit purchase order mr se zyada rok पीओ रोक",
  low_stock_alert:  "low stock alert minimum min qty khatam notification स्टॉक अलर्ट",
  site_low_stock_mr: "site low stock min stock library reorder mr link material used kam स्टॉक कम MR",
  budget_alert_pct: "budget overrun warning alert over budget project tender kharch zyada बजट अलर्ट",
  mr_estimate_limit: "material request restriction mr boq estimate quantity se zyada rok limit एस्टीमेट रोक",
  default_gst_pct:  "gst enabled default gst tax percent bill estimate 18 जीएसटी",
  tds_alert:        "tds deduction tax 194c thekedar subcontractor labour pan challan टीडीएस ठेकेदार",
  tds_cut:          "tds kaato cut deduct asli challan bsr itns 281 form 140 26q 393 thekedar payment bill टीडीएस काटो चालान",
  cash_day_limit:   "cash payments cash limit 10000 10,000 40a(3) ek din nakad income tax नकद कैश लिमिट",
};

// [page, naam, { g: card, kw: doosre naam, sub: andar ka tab, at: screen par isko dhoondho }]
// naam / g / at:  "screen par likha text"  ya  { k: "i18n.key" }
const k = (key) => ({ k: key });
export const ITEMS = [
  ["profile", "My Profile", { kw: "naam phone designation" }],
  ["profile", k("more.language"), { kw: "bhasha hindi hinglish english भाषा हिंदी" }],
  ["profile", "Change Password", { kw: "password badlo naya password पासवर्ड बदलो" }],

  ["company", "Company Profile", { kw: "company naam" }],
  ["company", k("settings.logo_title"), { g: "Company Profile", kw: "logo photo upload nishaan लोगो" }],
  ["company", k("settings.co_letterhead_title"), { g: "Company Profile", kw: "letterhead quotation package invoice dpr pdf header rang colour लेटरहेड" }],
  ["company", "Legal Name", { g: "Company Profile" }],
  ["company", "GSTIN", { g: "Company Profile", kw: "gst number" }],
  ["company", "PAN", { g: "Company Profile", kw: "pan number" }],
  ["company", "TAN", { g: "Company Profile", kw: "tan number tds challan deductor टैन" }],
  ["company", "Address", { g: "Company Profile", kw: "pata city state pincode पता" }],
  ["company", "Phone", { g: "Company Profile", kw: "company mobile number" }],
  ["company", "Email", { g: "Company Profile", kw: "company mail" }],
  ["company", "Website", { g: "Company Profile" }],

  ["roles", "Permissions", { sub: "permissions", at: "Module Permissions", kw: "adhikar haq view create entry edit delete approve export tick custom role naya role" }],
  ["roles", k("settings.mlay_tab"), { sub: "mobile", kw: "phone app home button tile more nav neeche ki patti sahayak band hub layout" }],
  ["roles", k("settings.notif_roles_title"), { sub: "notif", at: k("settings.notif_roles_title"), kw: "kis role ko kaunsi notification" }],

  ["approval", "Auto-approve requester's own level", { kw: "apna level apne aap" }],
  ["approval", k("settings.appr_self_label"), { kw: "self approve khud manzoor" }],
  ["approval", k("settings.appr_escalation_title"), { kw: "escalation der reminder" }],

  ["practices", "Sahayak ke liye aapki practice", { kw: "ai bot" }],
  ["task", k("settings.lk_taskphoto"), { kw: "task photo progress hazri grn" }],

  ["entrydate", k("backdate.sec_main"), { kw: "purani tareekh entry" }],
  ["entrydate", k("backdate.enabled"), { g: k("backdate.sec_main"), kw: "chalu band" }],
  ["entrydate", k("backdate.require_reason"), { g: k("backdate.sec_main"), kw: "wajah reason", at: k("backdate.sec_main") }],
  ["entrydate", k("backdate.lock_approved"), { g: k("backdate.sec_main"), kw: "approve ke baad lock", at: k("backdate.sec_main") }],
  ["entrydate", k("backdate.override_roles"), { g: k("backdate.sec_main"), kw: "kaun role chhoot", at: k("backdate.sec_main") }],
  ["entrydate", k("backdate.sec_modules"), { kw: "kitne din purani module wise" }],
  ["entrydate", k("backdate.sec_month"), { kw: "mahina band" }],
  ["entrydate", k("backdate.month_lock"), { g: k("backdate.sec_month"), kw: "mahina lock tareekh", at: k("backdate.sec_month") }],

  ["photo", "Photo Settings", { kw: "zaroori marzi band sirf camera gallery location" }],

  ["attendance", "Company Labour", { kw: "attendance mode name wise count hazri ka tareeka company mazdoor" }],
  ["attendance", "Payment Cycle", { g: "Company Labour", kw: "weekly 15 day monthly labour payment hafta mahina" }],
  ["attendance", "Subcontractor Labour", { kw: "attendance mode subcon name wise count" }],
  ["attendance", "Labour Vendor", { kw: "attendance mode vendor name wise count" }],
  ["attendance", "Track Vendor Payment", { g: "Labour Vendor" }],
  ["attendance", k("settings.lk_payroll"), { kw: "salary day date tareekh working days auto punch out shift ghante सैलरी" }],
  ["attendance", k("settings.lk_daily"), { kw: "daily wages dihadi labour rate दिहाड़ी" }],

  ["locations", k("settings.lk_geofence"), { adm: 1, kw: "geofence punch in daayra site" }],
  ["locations", "Office & Store Locations", { kw: "naya store banao geofence punch in radius map latitude longitude incharge store band karo" }],
  ["profile", "Project Page Layout", { kw: "top tabs side bar project ke tab" }],
  ["bank", "Bank Accounts", { kw: "naya khaata jodo cash account opening balance ifsc upi" }],

  ["money", "Duplicate Payment Detection", { kw: "dohra payment do baar same vendor same amount" }],
  ["money", "Enable duplicate detection on payment entries", { g: "Duplicate Payment Detection", kw: "dohra payment" }],
  ["money", "Look-back window (days, ± from entry date)", { g: "Duplicate Payment Detection", kw: "kitne din dohra" }],
  ["money", "Negative Balance Policy", { kw: "minus balance khaata khaali" }],
  ["money", "Allow negative balance on accounts", { g: "Negative Balance Policy", kw: "minus" }],
  ["money", "Customer Invoice — Over-billing Policy", { kw: "zyada bill client invoice" }],
  ["money", "Allow over-billing on customer invoices", { g: "Customer Invoice — Over-billing Policy", kw: "zyada bill" }],

  ["material", "Store Procurement Mode", { kw: "order kaun kare store khud direct via procurement" }],
  ["material", "MR Fulfillment Flow", { kw: "mr kaun pura kare procurement driven store driven" }],
  ["material", "Soft-Hold TTL (days)", { g: "MR Fulfillment Flow", at: "MR Fulfillment Flow", kw: "stock reserve hold kitne din" }],
  ["material", k("mrd.set_title"), { kw: "mr kahan se aaye store ya procurement" }],

  ["weighbridge", k("weigh.set_cq_title"), { kw: "challan qty matra zaroori marzi band" }],
  ["weighbridge", k("weigh.settings_title"), { kw: "kam maal short percent tolerance chhoot" }],
  ["weighbridge", k("weigh.settings_label"), { g: k("weigh.settings_title"), kw: "percent" }],
  ["weighbridge", k("weigh.set_short_title"), { g: k("weigh.settings_title"), kw: "short issue apne aap" }],
  ["weighbridge", k("weigh.set_tare_title"), { kw: "khali gadi wazan tare" }],
  ["weighbridge", k("weigh.set_stale_label"), { g: k("weigh.set_tare_title"), kw: "purana khali wazan ghante" }],

  ["machine", k("trip_stock.title"), { adm: 1, kw: "auto used mark used" }],

  ["money", k("settings.dn_title"), { kw: "auto invoice numbering bill number invoice number prefix series serial po number agla number tally बिल नंबर" }],

  ["money", k("settings.wallet_rules_title"), { kw: "kitne din minus wallet" }],
  ["money", k("settings.wallet_rules_days_label"), { g: k("settings.wallet_rules_title"), kw: "din" }],
  ["money", k("settings.wallet_rules_neg_label"), { g: k("settings.wallet_rules_title"), kw: "minus overdraft" }],
  ["money", k("settings.wallet_limits_title"), { kw: "auto approve limit kitne tak bina manzoori" }],

  ["machine", k("settings.lk_machinery"), { kw: "start stop machine ghante site rate reminder" }],
  ["machine", k("settings.tg_title"), { kw: "vendor account token sync technoton" }],
  ["notifications", "Notification Preferences", { sub: "mine", kw: "meri notification chalu band" }],
  ["notifications", k("settings.notif_test_btn"), { sub: "mine", g: "Notification Preferences", kw: "phone par aa raha ya nahi jaanch test" }],
  ["money", k("settings.lk_expense"), { kw: "expense kharch checklist company har mahine din" }],
  ["audit", "Audit Trail", { kw: "kisne kab kya kiya log" }],
  ["features", "Request a Feature", { kw: "naya feature maango" }],
];

// Card jo jaan-boojh kar khoj me nahi (wajah ke saath).
export const NOT_LISTED = {
  "Module Permissions": "sub-tab 'Permissions' se",
  "k:settings.mlay_title": "sub-tab 'Mobile' se",
  "k:settings.nl_title": "abhi chalu nahi — khoj log ko nakli switch par na le jaaye (settings/notLive.js)",
};

// ── Text ko milane layak banana ──────────────────────────────────
// plain: chhote akshar, nishaan ki jagah space. fold: Hinglish ki alag-alag
// spelling ek — hazri/hajri, manzoori/manjuri, photo/foto, approval/aproval.
export function plain(s) {
  return String(s == null ? "" : s).toLowerCase().normalize("NFD")
    .replace(/[̀-़ͯ]/g, "").normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}
export function fold(s) {
  return plain(s).replace(/ph/g, "f").replace(/z/g, "j").replace(/w/g, "v")
    .replace(/ee/g, "i").replace(/oo/g, "u").replace(/([a-z])\1+/g, "$1");
}

// "entry edit ki setting kahan hai" → [entry, edit]
const FILLER = new Set(["setting", "settings", "kahan", "kaha", "hai", "ka", "ki", "ke", "me", "mein", "ko", "se", "kaise", "kare", "karo", "karna", "sirf", "only", "chahiye", "option", "the", "of", "for", "to"]);
export function tokens(q) {
  const all = plain(q).split(" ").filter(Boolean);
  const kept = all.filter((w) => !FILLER.has(w));
  return kept.length ? kept : all;
}

// ── Index ─────────────────────────────────────────────────────────
const field = (s) => ({ p: " " + plain(s), f: " " + fold(s) });
function entry(e) {
  return { ...e, F: { name: field(e.name), kw: field(e.kw), group: field(e.weakGroup ? "" : e.group), hint: field(e.hint), tab: field((e.tabName || "") + " " + (TAB_WORDS[e.tab] || "")) } };
}

// tabs: [{ id, name, desc }] · srv: { prefs, photo, practices, notif, workflows }
// approvals: [{ module, group }] (code ke default) · perms: [{ name, text }]
export function buildIndex({ tabs = [], srv = {}, approvals = [], approvalGroup = () => null, perms = [], isAdmin = true, t }) {
  const out = [];
  const seen = new Set();
  const nameOf = Object.fromEntries(tabs.map((x) => [x.id, x.name]));
  const txt = (v) => (v && v.k ? t(v.k) : v || "");
  const add = (e) => {
    if (!nameOf[e.tab] || !e.name) return;
    const id = [e.tab, e.sub || "", plain(e.group), plain(e.name)].join("|");
    if (seen.has(id)) return;
    seen.add(id);
    out.push(entry({ ...e, id, tabName: nameOf[e.tab] }));
  };

  for (const x of tabs) {
    add({ tab: x.id, name: x.name, kw: TAB_WORDS[x.id], hint: x.desc, isTab: true });
  }
  for (const [tab, name, o = {}] of ITEMS) {
    if (o.adm && !isAdmin) continue;                 // page dikhta hai par ye card sirf Admin ko
    const n = txt(name);
    // Tab aur card ka naam ek hi (jaise "Photo Settings") — ek hi nateeja kaafi.
    if (plain(n) === plain(nameOf[tab]) && !o.sub) continue;
    // Roles & Access ke andar ke tab: khulna hi kaafi hai, tab ki patti par ghera nahi.
    const at = tab === "roles" ? (o.at ? [txt(o.at)] : null) : [n, txt(o.at), txt(o.g)].filter(Boolean);
    add({ tab, name: n, group: txt(o.g), kw: o.kw, sub: o.sub, at });
  }
  // Server ki pasand apne ghar ke page par (menu.js prefHome). Hazri ke mode (att_*_mode) aur
  // MR ka raasta apne card ke naam se ITEMS me hain; "Hazri me kaun se mazdoor" (att_show_*) yahin se.
  for (const p of srv.prefs || []) {
    const home = prefHome(p.key);
    if ((home === "attendance" && OWN_CARD.has(p.key)) || p.key === "mr_dest_choice") continue;
    add({ tab: home, name: p.label, group: OWN_CARD.has(p.key) ? "" : p.group, kw: PREF_WORDS[p.key],
      hint: [p.hint, ...(p.options || []).map((o) => o.l)].filter(Boolean).join(" "), at: [p.label, p.group].filter(Boolean) });
  }
  for (const l of srv.photo || []) add({ tab: "photo", name: l.label, group: l.group, hint: l.hint, kw: "photo", long: true, at: [l.label, l.group].filter(Boolean) });
  for (const f of srv.practices || []) add({ tab: "practices", name: f.q, group: f.group, hint: f.hint, long: true, at: [f.q, f.group].filter(Boolean) });
  for (const m of srv.notif || []) {
    add({ tab: "notifications", sub: "mine", name: m.label, kw: "notification", long: true, module: m.module, at: [m.label] });
    for (const e of m.events || []) add({ tab: "notifications", sub: "mine", name: e.label, group: m.label, hint: e.desc, kw: "notification", long: true, module: m.module, at: [e.label, m.label] });
  }
  // Company ke workflow pehle (server), phir code ke default jo server par nahi.
  for (const w of [...(srv.workflows || []).map((x) => ({ module: x.module, cat: x.category })), ...approvals]) {
    const group = approvalGroup(w.cat);
    if (group) add({ tab: "approval", name: w.module, group, weakGroup: true, at: [w.module, group] });
  }
  for (const p of perms) add({ tab: "roles", sub: "permissions", name: p.text, kw: p.name, group: "Permissions", weakGroup: true, long: true, at: [p.text, "Module Permissions"] });
  return out;
}

// ── Khoj ──────────────────────────────────────────────────────────
const W = { name: 100, kw: 60, group: 45, hint: 20, tab: 12 };
// Kram: page ka naam mila to page sabse upar; page sirf doosre naam se mila to usi naam
// ki seedhi setting pehle ("bhasha" → Language, phir My Profile). Photo / notification /
// adhikar / Company Practices ke sawaal ki lambi list peeche — "hazri" par pehle Attendance Settings, phir hazri ki photo.
const LONG_LIST = 0.5;
function rank(e, sum, byName) {
  if (e.isTab) return byName ? sum + 15 : sum * 0.9;
  return e.long ? sum * LONG_LIST : sum;
}
function hit(F, tk, where) {
  const one = (hay, w) => {
    if (!w) return 0;
    const i = hay.indexOf(" " + w);
    if (i === 0) return 1.2;                       // sabse shuru me
    if (i > 0) return 1;                           // kisi shabd ki shuruaat
    return where !== "hint" && where !== "tab" && w.length >= 3 && hay.includes(w) ? 0.5 : 0;
  };
  return Math.max(one(F.p, tk.p), one(F.f, tk.f));
}
function score(e, tks) {
  let sum = 0, own = false, byName = false;
  for (const tk of tks) {
    let best = 0;
    for (const where of Object.keys(W)) {
      const s = hit(e.F[where], tk, where) * W[where];
      if (s > best) best = s;
      if (s && where !== "tab") own = true;
      if (s && where === "name") byName = true;
    }
    if (!best) return 0;                           // har shabd kahin na kahin mile
    sum += best;
  }
  // Sirf tab ka naam mila to us tab ki saari setting mat gino — tab khud kaafi.
  if (!own) return 0;
  return rank(e, sum / tks.length, byName);
}

// Ek-do akshar galat ho (aproval → approval, notifcation) — sirf jab seedha kuch na mile.
export function near(a, b) {
  const max = a.length >= 7 ? 2 : a.length >= 4 ? 1 : 0;
  if (!max || Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length] <= max;
}
function nearScore(e, tks) {
  let sum = 0;
  for (const tk of tks) {
    let best = 0;
    for (const where of ["name", "kw", "group"]) {
      if (hit(e.F[where], tk, where) || e.F[where].f.split(" ").some((w) => near(tk.f, w))) best = Math.max(best, W[where]);
    }
    if (!best) return 0;
    sum += best;
  }
  return rank(e, sum / tks.length, true);
}

export function searchSettings(index, q, limit = 60) {
  const tks = tokens(q).map((w) => ({ p: w, f: fold(w) }));
  if (!tks.length) return [];
  const run = (fn) => index.map((e, i) => ({ e, i, s: fn(e, tks) })).filter((x) => x.s > 0);
  let r = run(score);
  if (!r.length) r = run(nearScore);
  return r.sort((a, b) => b.s - a.s || a.i - b.i).slice(0, limit).map((x) => x.e);
}

// Naam me mila hua hissa mota dikhane ke liye → [{ text, on }]
export function marks(name, q) {
  const s = String(name || "");
  const low = s.toLowerCase();
  const on = new Array(s.length).fill(false);
  if (low.length !== s.length) return [{ text: s, on: false }];
  for (const w of tokens(q)) {
    const i = low.indexOf(w);
    if (i >= 0) for (let j = i; j < i + w.length; j++) on[j] = true;
  }
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const last = out[out.length - 1];
    if (last && last.on === on[i]) last.text += s[i]; else out.push({ text: s[i], on: on[i] });
  }
  return out;
}

// ── Screen par setting tak le jaana ──────────────────────────────
// Tab khulne par list server se der se aati hai, isliye ~3 s tak dhoondhte hain.
// targets: pehla = setting khud; baaki = uska card (setting band / chhupi ho to).
function findText(root, target) {
  const want = plain(target);
  if (!want) return null;
  let starts = null;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement;
    if (!el || el.tagName === "OPTION") continue;
    const got = plain(n.nodeValue);
    if (got === want) return el;
    if (!starts && got.startsWith(want + " ")) starts = el;   // "Allow negative balance… — OFF"
  }
  return starts;
}
// Sirf isi dabbe ko scroll karo. scrollIntoView bahar ke dabbe bhi khiska deta hai —
// Settings ka panel header ke neeche 100vh ka hai, to uska upar ka hissa kat jaata tha.
export function scrollInside(box, el, centre) {
  const b = box.getBoundingClientRect(); const r = el.getBoundingClientRect();
  if (centre) box.scrollTop += (r.top - b.top) - Math.max(16, (box.clientHeight - r.height) / 2);
  else if (r.top < b.top) box.scrollTop -= b.top - r.top;
  else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
}
// Naam ke saath uska switch / khaana bhi — sabse chhota dabba jisme dono hon.
function rowOf(el, root) {
  const max = Math.max(280, root.clientHeight * 0.75);
  let cur = el;
  for (let i = 0; i < 7 && cur && cur !== root; i++) {
    if (cur.offsetHeight > max) break;
    // data-card = SectionCard: card se bahar kabhi nahi (list aate waqt card me button nahi hota).
    if (cur.hasAttribute("data-card") || cur.querySelector("input,button,select,textarea")) return cur;
    cur = cur.parentElement;
  }
  return el;
}
export function revealSetting(root, targets, { tries = 25, gap = 120, onHit } = {}) {
  if (!root || !targets || !targets.length) return () => {};
  let timer = null, left = tries, best = targets.length, unmark = null, shown = null;
  const stop = () => { clearTimeout(timer); timer = null; root.removeEventListener("wheel", stop); root.removeEventListener("pointerdown", stop); };
  const show = (el) => {
    if (unmark) unmark();
    const row = rowOf(el, root);
    shown = row;
    const keep = { outline: row.style.outline, outlineOffset: row.style.outlineOffset };
    row.style.outline = "2px solid #2563EB"; row.style.outlineOffset = "4px";
    row.setAttribute("data-setting-hit", "1");
    scrollInside(root, row, true);
    const t = setTimeout(() => unmark && unmark(), 2600);
    unmark = () => { clearTimeout(t); unmark = null; row.style.outline = keep.outline; row.style.outlineOffset = keep.outlineOffset; row.removeAttribute("data-setting-hit"); };
    if (onHit) onHit(row);
  };
  const look = () => {
    // "Loading…" wala card asli card se badal gaya = ghera bhi gaya → dobara dhoondho.
    if (shown && !root.contains(shown)) { shown = null; best = targets.length; }
    for (let i = 0; i < best; i++) {
      const el = findText(root, targets[i]);
      if (el) { best = i; show(el); break; }
    }
    // Card mila to setting ka intezaar chalu; setting mil gayi to bas dekho ki wo tiki rahe.
    if (--left <= 0) { stop(); return; }
    timer = setTimeout(look, gap);
  };
  // Aadmi khud scroll / click kare to peechhe mat bhaago.
  root.addEventListener("wheel", stop, { passive: true });
  root.addEventListener("pointerdown", stop);
  timer = setTimeout(look, 0);
  return () => { stop(); if (unmark) unmark(); };
}

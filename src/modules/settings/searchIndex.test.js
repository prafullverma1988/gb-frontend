// Settings ki khoj (2 Dec 2026, Prafull: "kaunsi setting kahan hai dhundhna mushkil").
// 1. pehredaar — SettingsModule ka har card / switch khoj me ho (ya wajah ke saath bahar)
// 2. khoj — Hinglish spelling, doosre naam, galat spelling, kram
// 3. screen — likho → nateeja → click → sahi tab + andar ka tab + setting par ghera
import { act } from "react";
import { createRoot } from "react-dom/client";
import SettingsModule from "../SettingsModule";
import api from "../../config/api";
import uploadManager from "../../utils/uploadManager";
import { t, loadFullPack } from "../../i18n";
import { GROUPS, FOOT_PAGES, nameKey } from "./menu";
import { NOT_LIVE } from "./notLive";
import { ITEMS, NOT_LISTED, TAB_WORDS, buildIndex, searchSettings, fold, tokens, near, marks, revealSetting } from "./searchIndex";

const fs = require("fs");
const path = require("path");

jest.mock("../../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "Admin" }) };
});
jest.mock("../../components/PickSelect", () => ({ __esModule: true, default: () => null }));
jest.mock("../../components/MapPicker", () => ({ __esModule: true, default: () => null }));
jest.mock("../../components/BrowserPush", () => ({ __esModule: true, default: () => null }));
jest.mock("../../utils/uploadManager", () => ({ __esModule: true, default: { add: jest.fn() } }));
jest.mock("../shared/RecycleBin", () => ({ __esModule: true, default: () => null }));
let mockRoles = true; let mockRole = "admin";
jest.mock("../../utils/perms", () => ({ can: () => true, canAny: () => mockRoles, canEntry: () => true, currentUser: () => ({ id: 1, role: mockRole, company_id: 8 }) }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SRC = fs.readFileSync(path.join(__dirname, "..", "SettingsModule.js"), "utf8");

const ONOFF = [{ v: "on", l: "Chalu" }, { v: "off", l: "Band" }];
// Server ke jawab — asli shakl (routes/settings.js, notifications, approvals)
const SRV = {
  "/settings/prefs": { success: true, data: [
    { key: "entry_edit_hours", label: "Apni entry khud kitni der tak badal sake?", hint: "Admin har entry badal sakta hai.", group: "Entry edit", type: "choice", value: "2", options: [{ v: "2", l: "2 ghante" }, { v: "today", l: "Usi din (raat 12 tak)" }] },
    { key: "pulse_payments", label: "Pulse me payment kise dikhe", hint: "", group: "Pulse", type: "choice", value: "finance", options: [{ v: "off", l: "Kisi ko nahi" }] },
    { key: "att_company_mode", label: "Company labour ki hazri", group: "Hazri", value: "name", options: [] },
    { key: "mr_dest_choice", label: "MR me Kahan se aaye", group: "MR", type: "bool", value: "off", options: [] },
    { key: "custody_scope", label: "Material ki zimmedari kab tak", hint: "x", group: "Zimmedari", value: "use", options: [{ v: "use", l: "Use hone tak" }] },
    { key: "site_stock_block", label: "Site ke stock se zyada na nikle", hint: "Used, transfer", group: "Stock ki rok", type: "bool", value: "off", options: ONOFF },
    { key: "low_stock_alert", label: "Store me stock kam ho to notification", hint: "Min qty", group: "Stock ki rok", type: "bool", value: "on", options: ONOFF },
    { key: "budget_alert_pct", label: "Expense budget ke paas pahunche to notification", hint: "subah 8", group: "Budget ki notification", type: "choice", value: "off", options: [{ v: "off", l: "Band" }, { v: "80", l: "80% par" }] },
    { key: "mr_estimate_limit", label: "MR material ke estimate se zyada ki na ho", hint: "Project me Estimate", group: "Stock ki rok", type: "choice", value: "off", options: [{ v: "off", l: "Band" }, { v: "flag", l: "Banne do, approver ko dikhao" }, { v: "block", l: "Rok do" }] },
    { key: "default_gst_pct", label: "Naye estimate aur bill me GST %", hint: "", group: "GST", type: "choice", value: "off", options: [{ v: "off", l: "Band (jaisa abhi)" }, { v: "18", l: "18%" }] },
    { key: "tds_alert", label: "Thekedar ka TDS batao", hint: "saal me ₹1,00,000", group: "TDS aur cash ki limit", type: "bool", value: "off", options: ONOFF },
    { key: "cash_day_limit", label: "Ek party ko ek din me zyada cash par batao", hint: "₹10,000", group: "TDS aur cash ki limit", type: "bool", value: "off", options: ONOFF },
  ] },
  "/settings/doc-numbers": { success: true, data: [
    { key: "inv_milestone", label: "Milestone / schedule ka bill", hint: "Estimate se bane bill.", max: 5, def: "INV", yearly: true, prefix: "INV", last: 2, next: 3, sample: "INV/26-27/003", fy: "26-27" },
    { key: "po", label: "Purchase Order (PO)", hint: "Ginti lagataar", max: 10, def: "PO", yearly: false, pad: 0, prefix: "PO", last: 41, next: 42, sample: "PO-42" },
  ] },
  "/settings/prefs/status?keys=site_stock_block,low_stock_alert,mr_estimate_limit": { success: true, data: { low_stock_alert: { text: "Abhi kisi item me Min qty nahi bhari", warn: true }, site_stock_block: { text: "Koi site minus me nahi", warn: false } } },
  "/settings/prefs/status?keys=budget_alert_pct,default_gst_pct,tds_alert,tds_cut": { success: true, data: { budget_alert_pct: { text: "Abhi 2 tender ka budget likha hai.", warn: false }, tds_alert: { text: "52 thekedar me se 0 ka PAN likha hai.", warn: true } } },
  "/settings/photo": { success: true, data: { locations: [{ key: "weigh_challan", group: "Maal", label: "Vendor ka challan (kaante par)", hint: "Bhari gadi ke saath" }], settings: {} } },
  "/settings/practices": { success: true, data: [{ key: "tds", group: "Subcontractor", q: "Subcontractor par TDS rate kya lagta hai?", value: "" }] },
  "/notifications/preferences": { success: true, preferences: {}, locked: [], catalog: [{ module: "wallets", label: "Wallet & Finance", events: [{ type: "wallet_rejected", label: "Expense rejected", desc: "Your wallet expense was rejected" }] }] },
  "/approvals/workflows": { success: true, data: [{ id: 5, module: "Road Level Change", category: "SITE", enabled: 1, levels: [] }, { id: 6, module: "Chhupa hua", category: "OLDCAT", enabled: 1, levels: [] }] },
};
const srvAll = () => ({ prefs: SRV["/settings/prefs"].data, photo: SRV["/settings/photo"].data.locations, practices: SRV["/settings/practices"].data, notif: SRV["/notifications/preferences"].catalog, workflows: SRV["/approvals/workflows"].data });

const TABS = [...GROUPS.flatMap((g) => g.pages), ...FOOT_PAGES];
const index = (over = {}) => buildIndex({
  t, srv: srvAll(), tabs: TABS.map((x) => ({ id: x.id, name: t(nameKey(x.id)), desc: "" })),
  approvals: [{ module: "Fuel Entry Delete", cat: "FINANCE" }, { module: "Entry Edit", cat: "SITE" }],
  approvalGroup: (c) => ({ FINANCE: "Finance Approvals", SITE: "Site Approvals" }[c] || null),
  perms: [{ name: "Fuel", text: "Fuel (diesel)" }], ...over,
});
const top = (q, n = 1, over) => searchSettings(index(over), q).slice(0, n).map((e) => e.tab + ": " + e.name);

beforeAll(async () => { await loadFullPack(); });

describe("pehredaar — nayi setting khoj me aaye", () => {
  const listed = new Set(ITEMS.flatMap(([, n, o]) => [n, o && o.at, o && o.g]).filter(Boolean).map((v) => (v.k ? "k:" + v.k : v)));
  // Naam tag ka pehla prop hi (key / icon ke baad): title="…" | title={t("…")} | label={"…" + haal}.
  // title={row.label}, title={g.name} server se aate hain — wo `dynamic` me, ginti pakki.
  const VAL = /^(?:"([^"]+)"|\{t\("([^"]+)"|\{"([^"]+)" \+)/;
  const names = (tag, prop) => {
    const all = SRC.split(new RegExp("<" + tag + "\\b")).slice(1);
    const got = []; const dynamic = [];
    for (const x of all) {
      const v = x.slice(x.indexOf(prop + "=") + prop.length + 1);
      const m = VAL.exec(v);
      if (m) got.push(m[1] || m[3] || "k:" + m[2]); else dynamic.push(v.slice(0, 24));
    }
    return { got: [...new Set(got)], dynamic };
  };
  test("har SectionCard ka title aur har ToggleRow ka label ITEMS / NOT_LISTED me hai", () => {
    const cards = names("SectionCard", "title"); const rows = names("ToggleRow", "label");
    expect(cards.got.length).toBeGreaterThan(30);      // jaanch khokhli na ho
    expect(rows.got.length).toBeGreaterThan(8);
    expect(rows.dynamic).toEqual([]);
    // Server / role ke naam wale card — naya aaye to yahan rukega: khoj me kaise aayega, tay karo.
    expect(cards.dynamic.map((x) => x.split("}")[0])).toEqual([
      "{`Module Permissions — $", "{isAllUsers ? \"Users — A", "{approvalCatTitle(cat)", "{row.label", "{g.name", "{g.name",
    ]);
    expect([...cards.got, ...rows.got].filter((x) => !listed.has(x) && !NOT_LISTED[x])).toEqual([]);
  });
  test("har tab ke doosre naam likhe hain, aur index ka har tab asli hai", () => {
    expect(TABS.length).toBe(21);                      // 20 page + feature maangne ka link
    expect(TABS.map((x) => x.id).filter((id) => !(id in TAB_WORDS))).toEqual([]);
    expect(Object.keys(TAB_WORDS).filter((id) => !TABS.some((x) => x.id === id))).toEqual([]);
    expect(ITEMS.filter(([id]) => !TABS.some((x) => x.id === id))).toEqual([]);
  });
  test("ITEMS ka har naam screen ke code me aaj bhi hai (purana naam na reh jaaye)", () => {
    const LINKS = fs.readFileSync(path.join(__dirname, "LinkCards.js"), "utf8");
    const gone = ITEMS.flatMap(([, n, o]) => [n, o && o.at, o && o.g]).filter(Boolean).filter((v) => !(v.k && LINKS.includes('"' + v.k + '"')))
      .filter((v) => !(v.k ? SRC.includes('t("' + v.k + '"') || SRC.includes('"' + v.k + '"') : SRC.includes(v)));
    expect(gone).toEqual([]);
    // i18n chaabi ka text sach me ho (chaabi ka naam na dikhe)
    expect(ITEMS.filter(([, n]) => n.k && t(n.k) === n.k)).toEqual([]);
  });
});

describe("khoj", () => {
  test("Hinglish ki alag spelling ek hi", () => {
    expect(fold("Hazri")).toBe(fold("hajri"));
    expect(fold("manzoori")).toBe(fold("manjuri"));
    expect(fold("Photo")).toBe(fold("foto"));
    expect(fold("Approval")).toBe(fold("aproval"));
    expect(fold("हाज़िरी")).toBe(fold("हाजिरी"));
  });
  test("bekaar shabd hat jaate hain, par sirf wahi ho to rehte hain", () => {
    expect(tokens("entry edit ki setting kahan hai")).toEqual(["entry", "edit"]);
    expect(tokens("settings")).toEqual(["settings"]);
    expect(tokens("sirf camera")).toEqual(["camera"]);
  });
  test("Prafull wale asli sawaal", () => {
    expect(top("entry edit setting kahan hai", 2).sort()).toEqual(["approval: Entry Edit", "entrydate: " + t("settings.mp_entrydate")]);
    expect(top("apni entry")).toEqual(["entrydate: Apni entry khud kitni der tak badal sake?"]);
    expect(top("pulse payment")).toEqual(["task: Pulse me payment kise dikhe"]);
    expect(top("hazri")).toEqual(["attendance: Hazri aur Salary"]);
    expect(top("manzoori")).toEqual(["approval: Multi-Level Approval"]);
    expect(top("photo")).toEqual(["photo: Photo Settings"]);
    expect(top("password")).toEqual(["profile: Change Password"]);
    expect(top("naya user")).toEqual(["users: Users"]);
    expect(top("dohra payment")[0]).toMatch(/^money: /);
    expect(top("logo")).toEqual(["company: Company ka logo"]);
    expect(top("salary date", 3).join()).toContain("attendance: Salary aur auto punch-out");
    expect(top("kaanta challan", 3).join()).toMatch(/weighbridge|photo/);
    expect(top("हाजिरी")).toEqual(["attendance: Hazri aur Salary"]);
  });
  test("purane page ka naam likho to nayi jagah (3 Dec 2026 se pehle ke naam)", () => {
    const old = { "task screen": "task", "back date control": "entrydate", "back-date control": "entrydate", "finance settings": "money", "wallet settings": "money",
      "store settings": "material", "attendance settings": "attendance", "company practices": "practices", "integrations": "machine", "bank details": "bank",
      "weighbridge": "weighbridge", "notifications": "notifications", "appearance": "profile", "feature requests": "features", "project access": "access" };
    const got = Object.fromEntries(Object.keys(old).map((q) => [q, (searchSettings(index(), q)[0] || {}).tab]));
    expect(got).toEqual(old);
  });
  test("kram: photo / notification ki lambi list se pehle asli setting; page se pehle seedha hissa", () => {
    const photo = [{ key: "attendance", group: "Site ka kaam", label: "Hazri (attendance)", hint: "" }];
    expect(top("hazri", 2, { srv: { ...srvAll(), photo } })[0]).toBe("attendance: Hazri aur Salary");
    expect(top("bhasha", 2)).toEqual(["profile: " + t("more.language"), "profile: Meri profile"]);
    const practices = [{ key: "grn", group: "Procurement", q: "GRN ke waqt photo me kya dikhna chahiye?", hint: "jaise: challan" }];
    expect(top("challan photo", 1, { srv: { ...srvAll(), practices } })).toEqual(["photo: Vendor ka challan (kaante par)"]);
    expect(top("expense rejected")).toEqual(["notifications: Expense rejected"]);
  });
  test("do shabd alag jagah se: fuel + approval", () => {
    expect(top("fuel manzoori")).toEqual(["approval: Fuel Entry Delete"]);
  });
  test("tab ka naam likha to pehle tab khud; uske 30 workflow ka dher nahi", () => {
    const r = searchSettings(index(), "approval");
    expect(r[0].isTab).toBe(true);
    expect(r.filter((e) => e.tab === "approval" && e.name === "Entry Edit")).toHaveLength(0);
  });
  test("galat spelling par bhi mile, par bekaar shabd par khaali", () => {
    expect(near("notifcation", "notification")).toBe(true);
    expect(top("notifcation")[0]).toMatch(/^notifications: /);
    expect(top("atendence")[0]).toMatch(/^attendance: /);
    expect(searchSettings(index(), "xqzwv")).toEqual([]);
    expect(searchSettings(index(), "   ")).toEqual([]);
  });
  test("jo switch abhi kuch nahi karte wo khoj me nahi — aur code me asli ban kar bhi nahi", () => {
    const all = index();
    const names = Object.values(NOT_LIVE).flat().map((r) => r[0]);
    expect(names).toHaveLength(3);                                 // 20 the; 8 asli bane, 5 ki jagah TDS + cash limit, 4 hataye (4 Dec 2026)
    for (const n of names) { expect(all.filter((e) => e.name === n)).toEqual([]); expect(SRC.includes(n)).toBe(false); }
    expect(SRC.includes("{<SaveBtn />}")).toBe(false);             // bina onClick ka Save button dobara na aaye
  });
  test("server wali: hazri ke mode dobara nahi, zimmedari Material aur Store me, anjaan heading ka workflow nahi", () => {
    const all = index();
    expect(all.filter((e) => e.name === "Company labour ki hazri" || e.name === "MR me Kahan se aaye")).toEqual([]);
    expect(all.find((e) => e.name === "Material ki zimmedari kab tak").tab).toBe("material");
    expect(all.find((e) => e.name === "Site ke stock se zyada na nikle")).toMatchObject({ tab: "material", group: "Stock ki rok" });
    // purane nakli switch ke naam / shabd se bhi asli setting
    expect(top("low stock alert")[0]).toContain("Store me stock kam ho to notification");
    expect(top("restrict material usage").slice(0, 3).join()).toContain("Site ke stock se zyada na nikle");
    expect(top("budget overrun")[0]).toContain("Expense budget ke paas pahunche to notification");
    expect(all.filter((e) => e.name === "Chhupa hua")).toEqual([]);
    expect(all.filter((e) => e.name === "Road Level Change")).toHaveLength(1);
  });
  test("jo page is aadmi ko nahi dikhta uski setting khoj me nahi; sirf-Admin card bhi nahi", () => {
    const tabs = ["profile", "machine"].map((id) => ({ id, name: t(nameKey(id)), desc: "" }));
    const few = index({ tabs, isAdmin: false });
    expect([...new Set(few.map((e) => e.tab))].sort()).toEqual(["machine", "profile"]);
    expect(few.some((e) => e.name === t("trip_stock.title"))).toBe(false);
    expect(index().some((e) => e.name === t("trip_stock.title"))).toBe(true);
  });
  test("mila hua hissa mota", () => {
    expect(marks("Entry Edit", "edit")).toEqual([{ text: "Entry ", on: false }, { text: "Edit", on: true }]);
  });
});

describe("screen par", () => {
  let box, root;
  const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
  const input = () => box.querySelector("input[type=text]");
  const type = async (v) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input(), v);
      input().dispatchEvent(new Event("input", { bubbles: true }));
    });
    await tick();
  };
  const key = (k) => act(async () => { input().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); });
  const rowBtn = (txt) => [...box.querySelectorAll("nav button")].find((b) => b.textContent.includes(txt));
  const title = () => box.querySelector("nav").parentElement.nextElementSibling.firstElementChild.textContent;
  const hitBox = () => box.querySelector("[data-setting-hit]");

  beforeEach(async () => {
    mockRoles = true; mockRole = "admin";
    api.get.mockImplementation(async (u) => SRV[u] || { success: true, data: [] });
    api.put.mockResolvedValue({ success: true });
    box = document.createElement("div"); document.body.appendChild(box);
    root = createRoot(box);
    await act(async () => { root.render(<SettingsModule />); });
    await tick();
  });
  afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

  test("khoj khaali = poora menu; likho = nateeje; Esc = menu wapas", async () => {
    expect(rowBtn("Recycle Bin")).toBeTruthy();
    await type("apni entry");
    expect(rowBtn("Recycle Bin")).toBeFalsy();
    expect(rowBtn("Apni entry khud kitni der").textContent).toContain("Entry badalna aur purani tareekh › Entry edit");
    await key("Escape");
    expect(input().value).toBe("");
    expect(rowBtn("Recycle Bin")).toBeTruthy();
  });
  test("server list khoj se pehle nahi, aur ek hi baar", async () => {
    const n = () => api.get.mock.calls.filter(([u]) => u === "/settings/practices").length;
    expect(n()).toBe(0);
    await type("a"); await type("ab"); await type("abc");
    expect(n()).toBe(1);
  });
  test("ek list na mile (403 / network) to baaki khoj chalti hai", async () => {
    api.get.mockImplementation(async (u) => { if (u === "/settings/photo") throw new Error("net"); if (u === "/settings/practices") return { success: false }; return SRV[u] || { success: true, data: [] }; });
    await type("pulse");
    expect(rowBtn("Pulse me payment kise dikhe")).toBeTruthy();
  });
  test("click → sahi tab + setting par ghera; nateeje bane rehte hain", async () => {
    await type("entry edit");
    await act(async () => rowBtn("Apni entry khud").click());
    await tick(200);
    expect(title()).toContain("Entry badalna aur purani tareekh");
    expect(hitBox().textContent).toContain("Apni entry khud kitni der tak badal sake?");
    expect(hitBox().querySelector("input")).toBeTruthy();
    expect(rowBtn("Apni entry khud").getAttribute("aria-current")).toBe("true");
  });
  test("naya user → Users page (All Users); adhikar ki line → Roles & Access ka Permissions", async () => {
    await type("naya user");
    await act(async () => rowBtn("Users").click());
    await tick(50);
    expect(title()).toContain("Users");
    expect(box.textContent).toMatch(/Users — All Users/);
    await type("fuel");
    await act(async () => [...box.querySelectorAll("nav button")].find((b) => b.textContent.includes("Roles & Access › Permissions")).click());
    await tick(200);
    expect(box.textContent).toMatch(/Module Permissions — /);
    expect(hitBox() && hitBox().tagName).toBe("TR");
  });
  test("notification ka event band list me ho to list khul kar wahin jaata hai", async () => {
    await type("expense rejected");
    await act(async () => rowBtn("Expense rejected").click());
    await tick(400);
    expect(title()).toContain("Meri notification");
    expect(hitBox().textContent).toContain("Expense rejected");
  });
  test("↓ ↓ Enter keyboard se; menu se tab kholo to ghera / andar ka tab nahi chipakta", async () => {
    await type("photo");
    const first = [...box.querySelectorAll("nav button")].map((b) => b.textContent);
    await key("ArrowDown"); await key("Enter");
    await tick(50);
    expect(box.querySelector("[aria-current]").textContent).toBe(first[1]);
    await key("Escape");
    await act(async () => rowBtn("Company Profile").click());
    await tick(50);
    expect(title()).toContain("Company Profile");
    expect(hitBox()).toBeFalsy();
  });
  test("Settings kholte hi 6 hisse; page par click → raasta upar; Settings par click → wapas", async () => {
    const heads = [...box.querySelectorAll("section h3")].map((h) => h.textContent);
    expect(heads).toEqual(GROUPS.map((g) => t(g.k)));
    expect(box.querySelectorAll("section button")).toHaveLength(20);
    await act(async () => [...box.querySelectorAll("section button")].find((b) => b.textContent.startsWith("Material aur Store")).click());
    await tick(20);
    expect(title()).toContain("Kaam ke rules");
    expect(box.textContent).toContain("MR Fulfillment Flow");
    expect(box.textContent).toContain(t("settings.nl_title"));
    await act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === t("common.settings")).click());
    expect(box.querySelectorAll("section h3")).toHaveLength(6);
  });
  test("stock ki rok / kam stock: apne page par, abhi ka haal, save; save na ho to switch wapas", async () => {
    await act(async () => rowBtn("Material aur Store").click()); await tick(20);
    const sw = (label) => [...box.querySelectorAll("button[aria-pressed]")].find((b) => b.getAttribute("aria-label") === label);
    const site = "Site ke stock se zyada na nikle", low = "Store me stock kam ho to notification";
    expect(sw(site).getAttribute("aria-pressed")).toBe("false"); expect(sw(site).title).toBe("Band");
    expect(sw(low).getAttribute("aria-pressed")).toBe("true"); expect(sw(low).title).toBe("Chalu");
    expect(box.textContent).toContain("Abhi kisi item me Min qty nahi bhari");
    expect(box.textContent.split("Material ki zimmedari kab tak").length - 1).toBeLessThan(2);   // apna card hai — dobara nahi
    expect(box.textContent).not.toContain("Expense budget ke paas pahunche");
    api.put.mockClear();
    await act(async () => sw(site).click()); await tick(5);
    expect(api.put).toHaveBeenCalledWith("/settings/prefs", { site_stock_block: "on" });
    expect(sw(site).getAttribute("aria-pressed")).toBe("true");
    api.put.mockResolvedValueOnce({ success: false, message: "Haq nahi" });
    await act(async () => sw(low).click()); await tick(5);
    expect(sw(low).getAttribute("aria-pressed")).toBe("true");
    expect(box.textContent).toContain("Haq nahi");
  });
  test("budget ki notification Paisa aur Wallet me — vikalp aur abhi ka haal", async () => {
    await type("budget overrun");
    await act(async () => rowBtn("Expense budget ke paas").click()); await tick(200);
    expect(title()).toContain("Paisa aur Wallet");
    expect(hitBox().textContent).toContain("Expense budget ke paas pahunche to notification");
    expect(box.textContent).toContain("Abhi 2 tender ka budget likha hai.");
    api.put.mockClear();
    await act(async () => [...box.querySelectorAll("input[name=budget_alert_pct]")][1].click()); await tick(5);
    expect(api.put).toHaveBeenCalledWith("/settings/prefs", { budget_alert_pct: "80" });
  });
  test("purane khaali switch ka naam likho to asli setting (4 Dec 2026)", () => {
    expect(top("material request restriction")).toEqual(["material: MR material ke estimate se zyada ki na ho"]);
    expect(top("gst enabled")).toEqual(["money: Naye estimate aur bill me GST %"]);
    expect(top("auto invoice numbering")).toEqual(["money: " + t("settings.dn_title")]);
    expect(top("po prefix")).toEqual(["money: " + t("settings.dn_title")]);
    expect(top("tds deduction")[0]).toBe("money: Thekedar ka TDS batao");
    expect(top("cash payments")[0]).toBe("money: Ek party ko ek din me zyada cash par batao");
    const off = Object.values(NOT_LIVE).flat().map(([n]) => n);
    expect(off).toEqual(["Restrict Subcontractor Material Issue", "Batch/Lot Tracking", "Enable Waste Tracking"]);
  });
  test("TDS ka switch Paisa aur Wallet me, neeche abhi ka haal; Bank page par khaali switch nahi (4 Dec 2026)", async () => {
    await type("tds deduction");
    await act(async () => rowBtn("Thekedar ka TDS batao").click()); await tick(200);
    expect(title()).toContain("Paisa aur Wallet");
    expect(box.textContent).toContain("52 thekedar me se 0 ka PAN likha hai.");
    expect(box.textContent).not.toContain(t("settings.nl_title"));
    api.put.mockClear();
    await act(async () => box.querySelector('button[aria-label="Thekedar ka TDS batao"]').click()); await tick(5);
    expect(api.put).toHaveBeenCalledWith("/settings/prefs", { tds_alert: "on" });
  });
  test("bill ka number: prefix likhte hi namoona, save, server ki wajah, khaali prefix nahi", async () => {
    await type("bill number");
    await act(async () => rowBtn(t("settings.dn_title")).click()); await tick(200);
    expect(title()).toContain("Paisa aur Wallet");
    const row = box.querySelector('[data-doc-no="inv_milestone"]');
    const [pre, next] = row.querySelectorAll("input"); const save = row.querySelector("button");
    const put = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); }); };
    expect(row.textContent).toContain("INV/26-27/003"); expect(next.placeholder).toBe("3"); expect(save.disabled).toBe(true);
    await put(pre, "gb/c "); expect(pre.value).toBe("GBC"); expect(row.textContent).toContain("GBC/26-27/001");
    await put(next, "151"); expect(row.textContent).toContain("GBC/26-27/151");
    api.put.mockClear(); api.put.mockResolvedValueOnce({ success: false, message: "Agla number 200 ya usse aage" });
    await act(async () => save.click()); await tick(5);
    expect(api.put).toHaveBeenCalledWith("/settings/doc-numbers", { key: "inv_milestone", prefix: "GBC", next: "151" });
    expect(row.textContent).toContain("Agla number 200 ya usse aage"); expect(pre.value).toBe("GBC");
    api.put.mockResolvedValueOnce({ success: true, data: { key: "inv_milestone", prefix: "GBC", last: 150, next: 151, sample: "GBC/26-27/151", fy: "26-27" } });
    await act(async () => save.click()); await tick(5);
    expect(row.textContent).toContain(t("settings.dn_saved", { no: "GBC/26-27/151" }));
    await put(pre, ""); expect(save.disabled).toBe(true);
    const po = box.querySelector('[data-doc-no="po"]'); await put(po.querySelector("input"), "gb-po"); expect(po.textContent).toContain("GB-PO-1");
  });
  test("bina haq wala: home nahi, seedha Meri profile; purana / band page maange to bhi", async () => {
    mockRoles = false; mockRole = "supervisor";
    for (const start of [undefined, "company", "finance", "profile"]) {
      const b2 = document.createElement("div"); document.body.appendChild(b2); const r2 = createRoot(b2);
      await act(async () => { r2.render(<SettingsModule initialSection={start} />); });
      expect([...b2.querySelectorAll("nav button")].map((x) => x.textContent)).toEqual(["Meri profile", "Meri notification"]);
      expect(b2.querySelector("[aria-current=page]").textContent).toBe("Meri profile");
      await act(async () => r2.unmount()); b2.remove();
    }
  });
  test("bahar wali setting ka card: abhi kya set hai + Kholo seedha us module ke tab par", async () => {
    const onOpen = jest.fn();
    const b2 = document.createElement("div"); document.body.appendChild(b2); const r2 = createRoot(b2);
    api.get.mockImplementation(async (u) => (u === "/payroll/settings" ? { success: true, data: { salary_day: 5, working_days: 26 } } : SRV[u] || { success: true, data: [] }));
    await act(async () => { r2.render(<SettingsModule initialSection="attendance" onOpenModule={onOpen} />); });
    await tick(20);
    expect(b2.textContent).toContain("Salary ki tareekh: 5 · Kaam ke din: 26");
    const opens = [...b2.querySelectorAll("button")].filter((x) => x.textContent === "Kholo");
    await act(async () => opens[0].click()); await act(async () => opens[1].click());
    expect(onOpen.mock.calls).toEqual([["payroll", "config"], ["payroll", "daily"]]);
    await act(async () => r2.unmount()); b2.remove();
  });
  test("logo: galat file / badi file ruke; sahi file upload → turant save + App ko khabar; Hatao = ''", async () => {
    api.get.mockImplementation(async (u) => (u === "/settings/company" ? { success: true, data: { name: "Green Box", logo_url: "" } } : SRV[u] || { success: true, data: [] }));
    await act(async () => rowBtn("Company Profile").click()); await tick(20);
    const heard = []; const on = (e) => heard.push(e.detail); window.addEventListener("sanchalan:profile-updated", on);
    const put = async (name, type, size) => {
      const f = new File(["x"], name, { type }); Object.defineProperty(f, "size", { value: size });
      const el = box.querySelector("input[type=file]"); Object.defineProperty(el, "files", { value: [f], configurable: true });
      await act(async () => { el.dispatchEvent(new Event("change", { bubbles: true })); });
    };
    uploadManager.add.mockClear(); api.put.mockClear();
    await put("a.pdf", "application/pdf", 10);
    expect(box.querySelector("[role=alert]").textContent).toBe(t("settings.logo_err_image"));
    await put("a.png", "image/png", 3 * 1024 * 1024);
    expect(box.querySelector("[role=alert]").textContent).toBe(t("settings.logo_err_size"));
    expect(uploadManager.add).not.toHaveBeenCalled();
    await put("a.png", "image/png", 1000);
    expect(box.textContent).toContain(t("settings.logo_uploading"));
    await act(async () => { await uploadManager.add.mock.calls[0][0].onDone("https://res.cloudinary.com/x/logo.png"); });
    expect(api.put).toHaveBeenCalledWith("/settings/company", { logo_url: "https://res.cloudinary.com/x/logo.png" });
    expect(heard).toEqual([{ logo_url: "https://res.cloudinary.com/x/logo.png", company_id: 8 }]);
    expect(box.querySelector("img").getAttribute("src")).toContain("logo.png");
    await act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === t("settings.logo_remove")).click()); await tick(10);
    expect(api.put).toHaveBeenLastCalledWith("/settings/company", { logo_url: "" });
    expect(box.querySelector("img")).toBeNull();
    api.put.mockResolvedValueOnce({ success: false, message: "Haq nahi" });
    await put("b.png", "image/png", 1000);
    await act(async () => { await uploadManager.add.mock.calls[1][0].onDone("https://x/y.png"); });
    expect(box.querySelector("[role=alert]").textContent).toBe("Haq nahi");
    expect(box.querySelector("img")).toBeNull();
    window.removeEventListener("sanchalan:profile-updated", on);
  });
  test("Roles → Users → Roles par wapas: bina save kiya tick bacha rehta hai", async () => {
    await act(async () => rowBtn("Roles & Access").click()); await tick(20);
    const cell = () => [...box.querySelectorAll("tr")].find((r) => r.textContent.startsWith("Machinery")).querySelectorAll("button")[0];
    const before = cell().innerHTML;
    await act(async () => cell().click());
    const after = cell().innerHTML;
    expect(after).not.toBe(before);
    await act(async () => rowBtn("Users").click()); await tick(10);
    expect(box.textContent).toContain("Users — All Users");
    await act(async () => rowBtn("Roles & Access").click()); await tick(10);
    expect(cell().innerHTML).toBe(after);
  });
  test("kuch na mile to saaf sandesh", async () => {
    await type("xqzwv");
    expect(box.querySelector("nav").textContent).toContain("xqzwv");
    expect(box.querySelectorAll("nav button")).toHaveLength(0);
  });
});

describe("naksha — har setting ka ek hi ghar", () => {
  const BODY = SRC.slice(SRC.indexOf("function PageBody("), SRC.indexOf("export default function SettingsModule"));
  test("har page ka andar hai, aur har settings component ek hi baar", () => {
    const { ALIAS, resolvePage } = require("./menu");
    for (const p of TABS) expect(BODY).toContain('case "' + p.id + '":');
    const used = [...BODY.matchAll(/<([A-Z]\w+)/g)].map((m) => m[1]).filter((c) => !["LinkCards", "LinkCard", "NotLiveCard", "PrefCards"].includes(c));
    expect(used.filter((c, i) => used.indexOf(c) !== i)).toEqual([]);
    for (const c of ["MyProfile", "UIPreferences", "MyNotificationPrefs", "CompanySettings", "LocationsSettings", "BankDetails", "RolesAccess", "ApprovalSettings", "BackDateControl",
      "PhotoSettings", "AttendanceSettings", "WarehouseSettings", "WeighbridgeSettings", "TripMaterialSettings", "GpsIntegrations", "FinanceSettings", "WalletSettings",
      "CompanyPractices", "AuditSettings", "RecycleBin", "FeatureRequests"]) expect(used).toContain(c);
    expect((SRC.match(/<NotificationRoleSettings \/>/g) || []).length).toBe(1);
    // purane id ka jump kahin na kahin pahunche
    for (const to of Object.values(ALIAS)) expect(to === "home" || TABS.some((p) => p.id === to)).toBe(true);
    for (const m of SRC.matchAll(/onGoto\("(\w+)"\)/g)) expect(TABS.some((p) => p.id === resolvePage(m[1]))).toBe(true);
  });
  test("server ki pasand ka ghar — nayi pasand apne aap Task aur Site me", () => {
    const { prefHome } = require("./menu");
    expect(["entry_edit_hours", "mr_dest_choice", "custody_scope", "att_company_mode", "pulse_payments", "kal_ki_nayi"].map(prefHome))
      .toEqual(["entrydate", "material", "material", "attendance", "task", "task"]);
    expect(["site_stock_block", "po_mr_limit", "low_stock_alert", "budget_alert_pct", "mr_estimate_limit", "default_gst_pct", "tds_alert", "cash_day_limit"].map(prefHome)).toEqual(["material", "material", "material", "money", "material", "money", "money", "money"]);
  });
  test("kaun kya dekhe", () => {
    const { visibleGroups } = require("./menu");
    const can = (ticks) => ({ isAdmin: false, canAny: (m, a) => ticks.includes(m + ":" + a) });
    const ids = (c) => visibleGroups(c).flatMap((g) => g.pages.map((p) => p.id));
    expect(ids({ isAdmin: true, canAny: () => false })).toHaveLength(20);
    expect(ids(can([]))).toEqual(["profile", "notifications"]);
    expect(ids(can(["Settings:view"]))).toEqual(["profile", "notifications"]);
    expect(ids(can(["Users & Roles:view"]))).toEqual(["profile", "notifications", "users", "roles", "access"]);
    expect(ids(can(["Warehouse:edit"]))).toEqual(["profile", "notifications", "locations"]);
    expect(ids(can(["Machinery:create"]))).toEqual(["profile", "notifications", "machine"]);
  });
});

describe("revealSetting", () => {
  test("loading wala card asli card se badle to ghera naye card par lagta hai", async () => {
    const d = document.createElement("div"); document.body.appendChild(d);
    d.innerHTML = '<div data-card="1" id="old"><b>Role-wise notification</b></div>';
    revealSetting(d, ["Role-wise notification"], { gap: 5 });
    await new Promise((r) => setTimeout(r, 20));
    expect(d.querySelector("#old").hasAttribute("data-setting-hit")).toBe(true);
    d.innerHTML = '<div data-card="1" id="naya"><b>Role-wise notification</b></div>';
    await new Promise((r) => setTimeout(r, 40));
    expect(d.querySelector("#naya").hasAttribute("data-setting-hit")).toBe(true);
    d.remove();
  });
  const mk = (html) => { const d = document.createElement("div"); d.innerHTML = html; document.body.appendChild(d); return d; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  test("setting der se aaye to pehle card, phir setting; aadmi ne chhua to ruk jao", async () => {
    const d = mk("<section><h3>Card</h3><button>x</button></section>");
    const hits = [];
    revealSetting(d, ["Andar wali", "Card"], { gap: 10, onHit: (el) => hits.push(el.textContent) });
    await wait(30);
    expect(hits).toEqual(["Cardx"]);
    d.insertAdjacentHTML("beforeend", "<p><b>Andar wali</b><input></p>");
    await wait(40);
    expect(hits).toEqual(["Cardx", "Andar wali"]);
    d.remove();
    const e = mk("<p>kuch</p>");
    const h2 = [];
    revealSetting(e, ["Baad me"], { gap: 10, onHit: () => h2.push(1) });
    await wait(15);
    e.dispatchEvent(new Event("wheel"));
    e.insertAdjacentHTML("beforeend", "<b>Baad me</b>");
    await wait(40);
    expect(h2).toEqual([]);
    e.remove();
  });
  test("card me abhi koi button nahi (list aa rahi hai) to ghera card tak hi, bahar nahi", async () => {
    const d = mk("<main><nav><button>tab</button></nav><section data-card=''><h3>Notification Preferences</h3><i>Loading</i></section></main>");
    let el = null;
    revealSetting(d, ["Notification Preferences"], { gap: 5, onHit: (x) => { el = x; } });
    await wait(20);
    expect(el.tagName).toBe("SECTION");
    d.remove();
  });
  test("switch ke haal wala lamba label bhi (\"… — OFF\")", async () => {
    const d = mk("<div><span>Allow negative balance on accounts — OFF (hard block)</span><button>t</button></div>");
    let el = null;
    revealSetting(d, ["Allow negative balance on accounts"], { gap: 5, onHit: (x) => { el = x; } });
    await wait(20);
    expect(el.textContent).toContain("OFF (hard block)");
    d.remove();
  });
});

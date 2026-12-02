// Settings ki khoj (2 Dec 2026, Prafull: "kaunsi setting kahan hai dhundhna mushkil").
// 1. pehredaar — SettingsModule ka har card / switch khoj me ho (ya wajah ke saath bahar)
// 2. khoj — Hinglish spelling, doosre naam, galat spelling, kram
// 3. screen — likho → nateeja → click → sahi tab + andar ka tab + setting par ghera
import { act } from "react";
import { createRoot } from "react-dom/client";
import SettingsModule from "../SettingsModule";
import api from "../../config/api";
import { t, loadFullPack } from "../../i18n";
import { ITEMS, NOT_LISTED, TAB_WORDS, TABS_NOT_WORKING, buildIndex, searchSettings, fold, tokens, near, marks, revealSetting } from "./searchIndex";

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
jest.mock("../shared/RecycleBin", () => ({ __esModule: true, default: () => null }));
let mockRoles = true;
jest.mock("../../utils/perms", () => ({ can: () => true, canAny: () => mockRoles, canEntry: () => true, currentUser: () => ({ id: 1, role: "admin" }) }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SRC = fs.readFileSync(path.join(__dirname, "..", "SettingsModule.js"), "utf8");

// Server ke jawab — asli shakl (routes/settings.js, notifications, approvals)
const SRV = {
  "/settings/prefs": { success: true, data: [
    { key: "entry_edit_hours", label: "Apni entry khud kitni der tak badal sake?", hint: "Admin har entry badal sakta hai.", group: "Entry edit", type: "choice", value: "2", options: [{ v: "2", l: "2 ghante" }, { v: "today", l: "Usi din (raat 12 tak)" }] },
    { key: "pulse_payments", label: "Pulse me payment kise dikhe", hint: "", group: "Pulse", type: "choice", value: "finance", options: [{ v: "off", l: "Kisi ko nahi" }] },
    { key: "att_company_mode", label: "Company labour ki hazri", group: "Hazri", value: "name", options: [] },
    { key: "mr_dest_choice", label: "MR me Kahan se aaye", group: "MR", type: "bool", value: "off", options: [] },
    { key: "custody_scope", label: "Material ki zimmedari kab tak", hint: "x", group: "Zimmedari", value: "use", options: [{ v: "use", l: "Use hone tak" }] },
  ] },
  "/settings/photo": { success: true, data: { locations: [{ key: "weigh_challan", group: "Maal", label: "Vendor ka challan (kaante par)", hint: "Bhari gadi ke saath" }], settings: {} } },
  "/settings/practices": { success: true, data: [{ key: "tds", group: "Subcontractor", q: "Subcontractor par TDS rate kya lagta hai?", value: "" }] },
  "/notifications/preferences": { success: true, preferences: {}, locked: [], catalog: [{ module: "wallets", label: "Wallet & Finance", events: [{ type: "wallet_rejected", label: "Expense rejected", desc: "Your wallet expense was rejected" }] }] },
  "/approvals/workflows": { success: true, data: [{ id: 5, module: "Road Level Change", category: "SITE", enabled: 1, levels: [] }, { id: 6, module: "Chhupa hua", category: "OLDCAT", enabled: 1, levels: [] }] },
};
const srvAll = () => ({ prefs: SRV["/settings/prefs"].data, photo: SRV["/settings/photo"].data.locations, practices: SRV["/settings/practices"].data, notif: SRV["/notifications/preferences"].catalog, workflows: SRV["/approvals/workflows"].data });

const TABS = [...SRC.matchAll(/^ {2}\{ id: "(\w+)", +(?:label: "([^"]+)"|labelKey: "([^"]+)"), +Icon:/gm)].map((m) => ({ id: m[1], label: m[2], key: m[3] }));
const index = (over = {}) => buildIndex({
  t, srv: srvAll(), tabs: TABS.map((x) => ({ id: x.id, name: x.key ? t(x.key) : x.label, desc: "" })),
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
    expect(cards.got.length).toBeGreaterThan(40);      // jaanch khokhli na ho
    expect(rows.got.length).toBeGreaterThan(20);
    expect(rows.dynamic).toEqual([]);
    // Server / role ke naam wale card — naya aaye to yahan rukega: khoj me kaise aayega, tay karo.
    expect(cards.dynamic.map((x) => x.split("}")[0])).toEqual([
      "{`Module Permissions — $", "{isAllUsers ? \"Users — A", "{approvalCatTitle(cat)", "{row.label", "{g.name", "{g.name",
    ]);
    expect([...cards.got, ...rows.got].filter((x) => !listed.has(x) && !NOT_LISTED[x])).toEqual([]);
  });
  test("har tab ke doosre naam likhe hain, aur index ka har tab asli hai", () => {
    expect(TABS.length).toBeGreaterThan(22);
    expect(TABS.map((x) => x.id).filter((id) => !(id in TAB_WORDS))).toEqual([]);
    expect(Object.keys(TAB_WORDS).filter((id) => !TABS.some((x) => x.id === id))).toEqual([]);
    expect(ITEMS.filter(([id]) => !TABS.some((x) => x.id === id))).toEqual([]);
  });
  test("ITEMS ka har naam screen ke code me aaj bhi hai (purana naam na reh jaaye)", () => {
    const gone = ITEMS.flatMap(([, n, o]) => [n, o && o.at, o && o.g]).filter(Boolean)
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
    expect(top("entry edit setting kahan hai", 2).sort()).toEqual(["approval: Entry Edit", "other: Apni entry khud kitni der tak badal sake?"]);
    expect(top("pulse payment")).toEqual(["other: Pulse me payment kise dikhe"]);
    expect(top("hazri")).toEqual(["attendance: Attendance Settings"]);
    expect(top("manzoori")).toEqual(["approval: Multi-Level Approval"]);
    expect(top("photo")).toEqual(["photo: Photo Settings"]);
    expect(top("password")).toEqual(["profile: Change Password"]);
    expect(top("naya user")).toEqual(["roles: Users"]);
    expect(top("dohra payment")[0]).toMatch(/^finance: /);
    expect(top("kaanta challan", 3).join()).toMatch(/weighbridge|photo/);
    expect(top("हाजिरी")).toEqual(["attendance: Attendance Settings"]);
  });
  test("kram: photo / notification ki lambi list se pehle asli setting; page se pehle seedha hissa", () => {
    const photo = [{ key: "attendance", group: "Site ka kaam", label: "Hazri (attendance)", hint: "" }];
    expect(top("hazri", 2, { srv: { ...srvAll(), photo } })[0]).toBe("attendance: Attendance Settings");
    expect(top("bhasha", 2)).toEqual(["profile: " + t("more.language"), "profile: My Profile"]);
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
  test("nakli (save na hone wale) switch aur tab khoj me nahi", () => {
    const all = index();
    expect(all.filter((e) => TABS_NOT_WORKING.includes(e.tab))).toEqual([]);
    for (const n of Object.keys(NOT_LISTED)) expect(all.filter((e) => e.name === n)).toEqual([]);
  });
  test("server wali: hazri ke mode dobara nahi, zimmedari Store Settings me, anjaan heading ka workflow nahi", () => {
    const all = index();
    expect(all.filter((e) => e.name === "Company labour ki hazri" || e.name === "MR me Kahan se aaye")).toEqual([]);
    expect(all.find((e) => e.name === "Material ki zimmedari kab tak").tab).toBe("warehouse");
    expect(all.filter((e) => e.name === "Chhupa hua")).toEqual([]);
    expect(all.filter((e) => e.name === "Road Level Change")).toHaveLength(1);
  });
  test("Role-wise notification sirf jise Users & Roles dikhta hai", () => {
    expect(index().filter((e) => e.sub === "roles")).toHaveLength(1);
    expect(index({ canRoles: false }).filter((e) => e.sub === "roles")).toHaveLength(0);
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
    mockRoles = true;
    api.get.mockImplementation(async (u) => SRV[u] || { success: true, data: [] });
    api.put.mockResolvedValue({ success: true });
    box = document.createElement("div"); document.body.appendChild(box);
    root = createRoot(box);
    await act(async () => { root.render(<SettingsModule />); });
    await tick();
  });
  afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

  test("khoj khaali = poora menu; likho = nateeje; Esc = menu wapas", async () => {
    expect(rowBtn("Number Sequences")).toBeTruthy();
    await type("entry edit");
    expect(rowBtn("Number Sequences")).toBeFalsy();
    expect(rowBtn("Apni entry khud kitni der").textContent).toContain("Task Screen › Entry edit");
    await key("Escape");
    expect(input().value).toBe("");
    expect(rowBtn("Number Sequences")).toBeTruthy();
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
    expect(title()).toContain("Task Screen");
    expect(hitBox().textContent).toContain("Apni entry khud kitni der tak badal sake?");
    expect(hitBox().querySelector("input")).toBeTruthy();
    expect(rowBtn("Apni entry khud").getAttribute("aria-current")).toBe("true");
  });
  test("Users → Roles & Access ka Users tab; adhikar ki line → Permissions", async () => {
    await type("naya user");
    await act(async () => rowBtn("Users").click());
    await tick(50);
    expect(title()).toContain("Roles & Access");
    expect(box.textContent).toMatch(/Users — /);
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
    expect(title()).toContain("Notifications");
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
  test("kuch na mile to saaf sandesh", async () => {
    await type("xqzwv");
    expect(box.querySelector("nav").textContent).toContain("xqzwv");
    expect(box.querySelectorAll("nav button")).toHaveLength(0);
  });
});

describe("revealSetting", () => {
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

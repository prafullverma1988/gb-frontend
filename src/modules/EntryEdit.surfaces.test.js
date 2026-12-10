// Entry Edit (26 Nov 2026) — Fuel pump entry + Asset voucher ka "badlo".
// Server ka mode button tay karta hai; sirf badle hue field jaate hain; admin ko
// rok ki chetavni; samay ke baad 428 → wajah → manzoori.
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { FuelEntryDrawer } from "./FuelModule";
import { VoucherDrawer } from "./AssetsModule";
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "Admin" }) };
});
jest.mock("../utils/perms", () => ({ can: () => false, canAny: () => false, canEntry: () => true, currentUser: () => ({ id: 1, role: "site_engineer" }) }));
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style, disabled }) => <select value={value} onChange={onChange} style={style} disabled={disabled}>{children}</select> }));
const mockToast = { success: jest.fn(), error: jest.fn(), warning: jest.fn() };
jest.mock("../components/Toast", () => ({ useToast: () => mockToast }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root, box;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const mount = async (el) => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(el); });
  await flush();
};
const btn = (txt) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === txt);
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };
const type = async (el, v) => {
  const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
  await act(async () => { setter.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const text = () => document.body.textContent;

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
afterEach(() => { act(() => root.unmount()); box.remove(); jest.clearAllMocks(); delete window.toast; delete window.promptAsync; });

const PUMP = { kind: "purchase", id: 5, route: "pump_machine", at: "2026-11-26T04:30:00.000Z", created_at: "2026-11-26T04:31:00.000Z",
  litres: 50, rate: 90, amount: 4500, fuel_type: "diesel", slip_no: "S-1", meter_reading: 1200, note: "", photos: [],
  vendor_name: "HP Pump", equipment_name: "JCB", payment_mode: "credit", payable_status: "unbilled", entered_by_name: "Ramesh" };

test("Fuel: admin ko rok ki chetavni, sirf litre jaata, amount = litre × rate, server chetavni dikhe", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/fuel/entries/purchase/5") return { success: true, data: PUMP };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "direct", why: "admin", window: "2", window_label: "2 ghante", lock: "Bill FB-3 me hai", pending: null } };
    return { success: true, data: [] };
  });
  api.put.mockResolvedValue({ success: true, data: { id: 5, edit_warning: "Bill ki rakam alag se theek karo" } });
  window.toast = { success: jest.fn(), warning: jest.fn() };
  const onChanged = jest.fn();
  await mount(<FuelEntryDrawer entry={{ kind: "purchase", id: 5 }} onClose={() => {}} onChanged={onChanged} />);
  expect(api.get.mock.calls.some((c) => c[0] === "/entry-edit/mode?entity=fuel_purchase&id=5")).toBe(true);
  await click(btn("Edit karo"));
  const form = document.querySelector("[data-testid='fuel-edit-form']");
  expect(form.textContent).toContain("Baaki ke liye band: Bill FB-3 me hai");
  const litres = [...form.querySelectorAll("input")].find((i) => i.value === "50");
  await type(litres, "60");
  expect(form.textContent).toContain("₹5,400");
  await click(btn("Save karo"));
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(api.put.mock.calls[0][0]).toBe("/fuel/purchases/5");
  expect(api.put.mock.calls[0][1]).toEqual({ litres: 60 });   // filled_at na badla to nahi jaata
  expect(window.toast.warning).toHaveBeenCalledWith("Bill ki rakam alag se theek karo");
  expect(onChanged).toHaveBeenCalled();
  expect(document.querySelector("[data-testid='fuel-edit-form']")).toBeNull();
});

// RKU-012 (7 Dec 2026): drum se APNI machine me diya ab badalta hai — pehle is par Edit hi nahi tha.
const OWN = { kind: "issue", id: 8, route: "store_machine", at: "2026-11-26T04:30:00.000Z", created_at: "2026-11-26T04:31:00.000Z",
  litres: 50, rate: 90, amount: 4500, meter_reading: 1200, note: "", photos: [], store_name: "Drum A",
  equipment_id: 21, equipment_name: "JCB", equipment_code: "JCB-21", project_id: 11, project_name: "Site A", entered_by_name: "Ramesh" };

test("Fuel: drum se apni machine — litre, machine, project badle; sirf badle field jaate hain", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/fuel/entries/issue/8") return { success: true, data: OWN };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "direct", why: "own_fresh", window: "2", window_label: "2 ghante", lock: null, pending: null } };
    return { success: true, data: [] };
  });
  api.put.mockResolvedValue({ success: true, data: { id: 8, rerated_issues: 2 } });
  window.toast = { success: jest.fn(), warning: jest.fn() };
  const onChanged = jest.fn();
  await mount(<FuelEntryDrawer entry={{ kind: "issue", id: 8 }} onClose={() => {}} onChanged={onChanged}
    equipment={[{ id: 21, name: "JCB", code: "JCB-21" }, { id: 23, name: "Tipper", code: "TP-23" }]}
    projects={[{ id: 11, name: "Site A" }, { id: 12, name: "Site B" }]} />);
  expect(api.get.mock.calls.some((c) => c[0] === "/entry-edit/mode?entity=fuel_store_issue&id=8")).toBe(true);
  await click(btn("Edit karo"));
  const form = document.querySelector("[data-testid='fuel-edit-form']");
  expect(form.textContent).toContain("Barrel se machine — entry badlo");
  expect(form.textContent).toContain("Drum A ka stock aur baad ki entries ka amount dobara ginega.");
  // bina kuch badle → kuch nahi jaata
  await click(btn("Save karo"));
  expect(api.put).not.toHaveBeenCalled();
  const litres = [...form.querySelectorAll("input")].find((i) => i.value === "50");
  await type(litres, "80");
  const sels = [...form.querySelectorAll("select")];
  const setSel = async (el, v) => { await act(async () => { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }); };
  await setSel(sels[0], "23");   // machine
  await setSel(sels[1], "");     // project → company level
  await click(btn("Save karo"));
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(api.put.mock.calls[0][0]).toBe("/fuel/issues/8");
  expect(api.put.mock.calls[0][1]).toEqual({ litres: 80, equipment_id: 23, project_id: null });   // samay / meter / note na badle to nahi jaate
  expect(onChanged).toHaveBeenCalled();
  expect(document.querySelector("[data-testid='fuel-edit-form']")).toBeNull();
});

test("Fuel: drum se apni machine — litre khaali to save nahi; mode none par button nahi", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/fuel/entries/issue/8") return { success: true, data: OWN };
    if (url === "/fuel/entries/purchase/5") return { success: true, data: PUMP };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: url.includes("fuel_store_issue")
      ? { mode: "direct", why: "admin", window: "2", window_label: "2 ghante", lock: null, pending: null }
      : { mode: "none", why: "not_own", lock: null, pending: null } };
    return { success: true, data: [] };
  });
  await mount(<FuelEntryDrawer entry={{ kind: "issue", id: 8 }} onClose={() => {}} />);
  await click(btn("Edit karo"));
  const form = document.querySelector("[data-testid='fuel-edit-form']");
  await type([...form.querySelectorAll("input")].find((i) => i.value === "50"), "");
  await click(btn("Save karo"));
  expect(api.put).not.toHaveBeenCalled();
  expect(form.textContent).toContain("Litres bharo");
  act(() => root.unmount()); box.remove();
  await mount(<FuelEntryDrawer entry={{ kind: "purchase", id: 5 }} onClose={() => {}} />);
  expect(btn("Edit karo")).toBeUndefined();
});

const VOUCHER = { id: 9, voucher_no: "AV-0009", type: "issue", status: "accepted", date: "2026-11-20", remarks: "", expected_return_date: null,
  items: [], created_by: 1, created_by_name: "Ramesh", created_at: "2026-11-20T05:00:00.000Z" };

test("Voucher: samay nikal gaya — 'manzoori se', 428 par wajah, manzoori me gaya", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/assets/vouchers/9") return { success: true, data: VOUCHER };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "request", why: "own_old", window: "2", window_label: "2 ghante", lock: null, pending: null } };
    return { success: true, data: {} };
  });
  api.put
    .mockResolvedValueOnce({ success: false, code: "EDIT_REASON_REQUIRED", message: "Wajah likho" })
    .mockResolvedValueOnce({ success: true, data: { mode: "pending_approval" }, message: "Manzoori ke liye gaya" });
  window.promptAsync = jest.fn(() => Promise.resolve("galat tareekh"));
  await mount(<VoucherDrawer id={9} me={{ id: 1 }} onClose={() => {}} onChanged={() => {}} />);
  expect(document.querySelector("[data-testid='voucher-edit-note']").textContent).toContain("Samay (2 ghante) nikal gaya");
  await click(btn("Edit (manzoori se)"));
  const form = document.querySelector("[data-testid='voucher-edit-form']");
  expect(form.textContent).toContain("Item, matra aur jagah yahan nahi badalte");
  const date = [...form.querySelectorAll("input[type='date']")].find((i) => i.value === "2026-11-20");
  await type(date, "2026-11-21");
  await click(btn("Manzoori ke liye bhejo"));
  expect(api.put.mock.calls.map((c) => c[1])).toEqual([{ date: "2026-11-21" }, { date: "2026-11-21", _edit_reason: "galat tareekh" }]);
  expect(api.put.mock.calls[0][0]).toBe("/assets/vouchers/9");
  expect(mockToast.success).toHaveBeenCalledWith("Manzoori ke liye gaya");
  expect(document.querySelector("[data-testid='voucher-edit-form']")).toBeNull();
});

test("Voucher: badlav manzoori me — button band + line; cancelled par Edit nahi", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/assets/vouchers/9") return { success: true, data: VOUCHER };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "request", window_label: "2 ghante", pending: { id: 3 } } };
    return { success: true, data: {} };
  });
  await mount(<VoucherDrawer id={9} me={{ id: 1 }} onClose={() => {}} onChanged={() => {}} />);
  expect(btn("Edit karo").disabled).toBe(true);
  expect(text()).toContain("Ek badlav manzoori me hai");
  act(() => root.unmount()); box.remove();
  api.get.mockImplementation(async (url) => {
    if (url === "/assets/vouchers/9") return { success: true, data: { ...VOUCHER, status: "cancelled" } };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "direct", why: "own_fresh" } };
    return { success: true, data: {} };
  });
  await mount(<VoucherDrawer id={9} me={{ id: 1 }} onClose={() => {}} onChanged={() => {}} />);
  expect(btn("Edit karo")).toBeUndefined();
});

// Subcon ka naam badlo (3 Dec 2026) — pump se diya aur drum se diya, dono
const SUBS = [{ id: 71, name: "RAM" }, { id: 72, name: "SHYAM" }];
const pick = async (el, v) => { await act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("change", { bubbles: true })); }); };
const subEntry = (over) => ({ ...PUMP, subcon_party_id: 71, subcon_name: "RAM", equipment_text: "JCB", recovery: { id: 900, amount: 4500, adjusted: 0 }, ...over });
const mockSub = (kind, id, d) => api.get.mockImplementation(async (url) => {
  if (url === `/fuel/entries/${kind}/${id}`) return { success: true, data: d };
  if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "direct", why: "admin", window: "2", lock: null, pending: null } };
  return { success: true, data: [] };
});

test("Fuel: Pump → Subcon me subcon badla → sirf subcon_party_id, katauti ki line dikhe", async () => {
  mockSub("purchase", 5, subEntry({ route: "pump_subcon" }));
  api.put.mockResolvedValue({ success: true, data: { id: 5 } });
  await mount(<FuelEntryDrawer entry={{ kind: "purchase", id: 5 }} onClose={() => {}} subcons={SUBS} />);
  await click(btn("Edit karo"));
  const form = document.querySelector("[data-testid='fuel-edit-form']");
  expect(form.textContent).not.toContain("diesel katauti");
  await pick([...form.querySelectorAll("select")].find((x) => x.value === "71"), "72");
  expect(form.textContent).toContain("₹4,500 ki diesel katauti bhi purane subcon ke ledger se hatkar");
  await click(btn("Save karo"));
  expect(api.put.mock.calls).toEqual([["/fuel/purchases/5", { subcon_party_id: 72 }]]);
});

test("Fuel: Barrel → Subcon me Edit — subcon, machine, note; litre / rate nahi; list se bahar wala subcon bhi dikhe", async () => {
  const entry = { kind: "issue", id: 8 };
  mockSub("issue", 8, subEntry({ kind: "issue", id: 8, route: "store_subcon", subcon_party_id: 99, subcon_name: "PURANA" }));
  api.put.mockResolvedValue({ success: true, data: { id: 8 } });
  await mount(<FuelEntryDrawer entry={entry} onClose={() => {}} subcons={SUBS} />);
  expect(api.get.mock.calls.some((c) => c[0] === "/entry-edit/mode?entity=fuel_issue&id=8")).toBe(true);
  await click(btn("Edit karo"));
  const form = document.querySelector("[data-testid='fuel-edit-form']");
  expect(form.querySelectorAll("select").length).toBe(1);
  expect(form.querySelector("select").selectedOptions[0].textContent).toBe("PURANA");
  expect(form.querySelectorAll("input").length).toBe(1);
  await pick(form.querySelector("select"), "71");
  await click(btn("Save karo"));
  expect(api.put.mock.calls).toEqual([["/fuel/subcon-issues/8", { subcon_party_id: 71 }]]);
});

// TASK-28 (10 Dec 2026): Pump → Machine me machine badal sakti hai — barrel wale form jaisa picker
test("Fuel: Pump → Machine me machine badli → sirf equipment_id; kiraye wali (rent me diesel) list me nahi", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/fuel/entries/purchase/5") return { success: true, data: { ...PUMP, equipment_id: 21, equipment_code: "JCB-21" } };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "direct", why: "admin", window: "2", lock: null, pending: null } };
    return { success: true, data: [] };
  });
  api.put.mockResolvedValue({ success: true, data: { id: 5 } });
  const EQ = [{ id: 21, code: "JCB-21", name: "JCB", ownership: "Owned" }, { id: 22, code: "RL-22", name: "Roller", ownership: "Owned" },
    { id: 23, code: "KR-23", name: "Kiraye", ownership: "Rented", fuel_responsibility: "rent_included" }];
  await mount(<FuelEntryDrawer entry={{ kind: "purchase", id: 5 }} onClose={() => {}} equipment={EQ} />);
  await click(btn("Edit karo"));
  const form = document.querySelector("[data-testid='fuel-edit-form']");
  const sel = [...form.querySelectorAll("select")].find((x) => x.value === "21");
  expect([...sel.options].map((o) => o.value)).toEqual(["21", "22"]);
  await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set.call(sel, "22");
    sel.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(form.textContent).toContain("nayi machine ki pichhli reading");
  await click(btn("Save karo"));
  expect(api.put.mock.calls).toEqual([["/fuel/purchases/5", { equipment_id: 22 }]]);
});

// RKU-036: machine se wapas wali entry — ulta raasta, wajah, Edit nahi
test("Fuel: Machine → Barrel (wapas) drawer — machine se drum, wajah dikhe, Edit button nahi", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/fuel/entries/issue/9") return { success: true, data: { ...OWN, id: 9, route: "machine_store", litres: -40, amount: -3600,
      store_name: "Drum A", entry_kind: "return", return_reason: "wrong_fill" } };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "direct", why: "admin", window: "2", lock: null, pending: null } };
    return { success: true, data: [] };
  });
  await mount(<FuelEntryDrawer entry={{ kind: "issue", id: 9 }} onClose={() => {}} />);
  expect(text()).toContain("Machine → Barrel (wapas)");
  expect(text()).toContain("Galat machine me dala");
  expect(text()).toContain("Drum A");
  expect(btn("Edit karo")).toBeUndefined();
});

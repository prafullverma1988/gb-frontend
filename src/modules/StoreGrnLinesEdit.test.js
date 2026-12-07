// Store GRN: challan / matra / item badlo (RKU-001, 7 Dec 2026).
// Button server ke mode se; form GET edit-info se; sirf badli cheez PUT /lines par.
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { StoreGrnLinesEdit } from "./WarehouseModule";
import api from "../config/api";
import { t, loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 7, role: "storekeeper", name: "Store Wala" }),
    getWarehouseId: () => null, setWarehouseId: () => {} };
});
jest.mock("../utils/perms", () => ({ can: () => false, canAny: () => false, canEntry: () => true, currentUser: () => ({ id: 7, role: "storekeeper" }) }));
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style, disabled }) => <select value={value} onChange={onChange} style={style} disabled={disabled}>{children}</select> }));
jest.mock("../components/ActivityLog", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/LibrarySelect", () => ({ __esModule: true, default: () => null }));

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
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  await act(async () => { setter.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const pick = async (el, v) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
  await act(async () => { setter.call(el, v); el.dispatchEvent(new Event("change", { bubbles: true })); });
};

const DIRECT = { mode: "direct", why: "own_fresh", window: "2", window_label: "2 ghante", lock: null, pending: null };
const INFO = { id: 15, grn_no: "GRN-15", editable: true, block: null, challan_no: "CH-2",
  lines: [
    { id: 105, material_id: 42, material_name: "Sand", unit: "Cft", received_qty: 10, consumed_qty: 4, rate: 40, can_qty: true, can_item: false, item_block: "Is line se 4 Cft Sand aage ja chuka hai" },
    { id: 108, material_id: 41, material_name: "Cement", unit: "Bag", received_qty: 20, consumed_qty: 0, rate: 320, can_qty: true, can_item: true, item_block: null },
  ],
  materials: [{ id: 41, name: "Cement", unit: "Bag" }, { id: 43, name: "Cement PPC", unit: "bag" }, { id: 44, name: "Steel 10mm", unit: "Kg" }, { id: 42, name: "Sand", unit: "Cft" }] };
const serve = (mode, info) => async (url) => (url.startsWith("/entry-edit/mode") ? { success: true, data: mode }
  : url === "/warehouse/grn/15/edit-info" ? { success: true, data: info } : { success: true, data: [] });

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
afterEach(() => { act(() => root.unmount()); box.remove(); delete window.toast; delete window.promptAsync; jest.clearAllMocks(); });

test("form: challan + lines; item sirf usi unit ke; sirf badli cheez jaati hai; baad me onSaved", async () => {
  api.get.mockImplementation(serve(DIRECT, INFO));
  api.put.mockResolvedValue({ success: true, data: { ...INFO, challan_no: "CH-22" }, message: "Save ho gaya" });
  window.toast = { success: jest.fn() };
  const onSaved = jest.fn();
  await mount(<StoreGrnLinesEdit id={15} cancelled={false} onSaved={onSaved} />);
  expect(api.get.mock.calls.some((c) => c[0] === "/entry-edit/mode?entity=wh_grn_lines&id=15")).toBe(true);
  await click(btn("Challan / matra / item badlo"));
  const form = document.querySelector("[data-testid='grn-lines-form']");
  expect(form.textContent).toContain("Rate yahan nahi badalta");
  expect(form.textContent).toContain("Is line se 4 Cft nikal chuka hai — isse kam nahi hoga");
  // Sand ki line: item nahi badalta (wajah dikhe); Cement ki line: sirf Bag wale material
  expect(document.querySelector("[data-testid='grn-line-105']").querySelector("select")).toBeNull();
  expect(document.querySelector("[data-testid='grn-line-105']").textContent).toContain("aage ja chuka hai");
  const sel = document.querySelector("[data-testid='grn-line-108']").querySelector("select");
  expect([...sel.options].map((o) => o.textContent)).toEqual(["Cement", "Cement PPC"]);
  await type(document.querySelector("[data-testid='grn-lines-challan']"), "CH-22");
  await pick(sel, "43");
  await type(document.querySelector("[data-testid='grn-line-108']").querySelector("input"), "25");
  await click(btn(t("common.save")));
  expect(api.put).toHaveBeenCalledWith("/warehouse/grn/15/lines", { challan_no: "CH-22", items: [{ id: 108, received_qty: 25, material_id: 43 }] });
  expect(window.toast.success).toHaveBeenCalledWith("Save ho gaya");
  expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ challan_no: "CH-22" }));
  expect(document.querySelector("[data-testid='grn-lines-form']")).toBeNull();
});

test("kuch nahi badla / nikle se kam / khaali challan — server tak nahi jaata", async () => {
  api.get.mockImplementation(serve(DIRECT, INFO));
  await mount(<StoreGrnLinesEdit id={15} cancelled={false} />);
  await click(btn("Challan / matra / item badlo"));
  await click(btn(t("common.save")));
  expect(document.querySelector("[data-testid='grn-lines-form']").textContent).toContain(t("entry_edit.no_change"));
  await type(document.querySelector("[data-testid='grn-line-105']").querySelector("input"), "3");
  await click(btn(t("common.save")));
  expect(document.querySelector("[data-testid='grn-lines-form']").textContent).toContain("Sand: Is line se 4 Cft nikal chuka hai");
  await type(document.querySelector("[data-testid='grn-line-105']").querySelector("input"), "10");
  await type(document.querySelector("[data-testid='grn-lines-challan']"), "  ");
  await click(btn(t("common.save")));
  expect(document.querySelector("[data-testid='grn-lines-form']").textContent).toContain("Challan no. likho");
  expect(api.put).not.toHaveBeenCalled();
});

test("bill ban chuka — form nahi khulta, server ki wajah dikhe", async () => {
  api.get.mockImplementation(serve(DIRECT, { id: 15, editable: false, block: "Is GRN ka bill (INV-77) ban chuka hai — pehle Finance me bill hatao, fir edit karo", lines: [] }));
  await mount(<StoreGrnLinesEdit id={15} cancelled={false} />);
  await click(btn("Challan / matra / item badlo"));
  expect(document.querySelector("[data-testid='grn-lines-form']")).toBeNull();
  expect(document.querySelector("[data-testid='grn-lines-block']").textContent).toContain("INV-77");
});

test("samay nikal gaya — 'manzoori se' button, 428 par wajah, pending par onSaved nahi", async () => {
  api.get.mockImplementation(serve({ mode: "request", why: "own_old", window: "2", window_label: "2 ghante", lock: null, pending: null }, INFO));
  api.put.mockImplementation(async (url, b) => (b._edit_reason
    ? { success: true, data: { mode: "pending_approval", request_id: 9 }, message: "Manzoori ke liye bhej diya" }
    : { success: false, code: "EDIT_REASON_REQUIRED", message: "Wajah likho" }));
  window.toast = { success: jest.fn() };
  window.promptAsync = jest.fn().mockResolvedValue("challan galat chadha");
  const onSaved = jest.fn();
  await mount(<StoreGrnLinesEdit id={15} cancelled={false} onSaved={onSaved} />);
  await click(btn("Challan / matra / item badlo (manzoori se)"));
  await type(document.querySelector("[data-testid='grn-lines-challan']"), "CH-9");
  await click(btn(t("entry_edit.send_approval")));
  expect(api.put).toHaveBeenLastCalledWith("/warehouse/grn/15/lines", { challan_no: "CH-9", _edit_reason: "challan galat chadha" });
  expect(window.toast.success).toHaveBeenCalledWith("Manzoori ke liye bhej diya");
  expect(onSaved).not.toHaveBeenCalled();
});

test("hat chuki GRN / jise haq nahi — button hi nahi", async () => {
  api.get.mockImplementation(serve({ mode: "none", why: "not_own", window: "2", window_label: "2 ghante", lock: null, pending: null }, INFO));
  await mount(<StoreGrnLinesEdit id={15} cancelled={false} />);
  expect(document.querySelector("[data-testid='grn-lines-bar']")).toBeNull();
  act(() => root.unmount()); box.remove();
  jest.clearAllMocks();
  await mount(<StoreGrnLinesEdit id={15} cancelled />);
  expect(document.querySelector("[data-testid='grn-lines-bar']")).toBeNull();
  expect(api.get).not.toHaveBeenCalled();
});

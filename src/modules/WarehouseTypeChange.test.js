// "Asset me badlo" (TASK-29, 10 Dec 2026) — Store ka apna form aur ruki request ki patti.
// Serial category list me nahi; category + wajah ke bina request nahi; body server ke
// requestFromMaterial jaisa.
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MatTypeChangeModal, MatTypeChangeNote } from "./WarehouseModule";
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin" }),
    getWarehouseId: () => "1", setWarehouseId: () => {} };
});
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style }) => <select value={value} onChange={onChange} style={style}>{children}</select> }));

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
const setVal = async (el, v) => {
  const proto = el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLTextAreaElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
  await flush();
};
const text = () => document.body.textContent;

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
afterEach(() => { act(() => root.unmount()); box.remove(); jest.clearAllMocks(); });

test("serial category nahi; category + wajah ke saath hi request", async () => {
  api.get.mockResolvedValue({ success: true, data: { categories: [
    { id: 3, name: "Power Tools", tracking_mode: "bulk" }, { id: 4, name: "Vehicles", tracking_mode: "serialized" }] } });
  api.post.mockResolvedValue({ success: true, message: "Request Admin ke paas gayi" });
  await mount(<MatTypeChangeModal item={{ id: 41, name: "Drill machine", unit: "Nos", qty: 4 }} onClose={() => {}} />);
  expect(api.get).toHaveBeenCalledWith("/assets/meta");
  const opts = [...document.querySelectorAll("option")].map((o) => o.textContent);
  expect(opts).toContain("Power Tools");
  expect(opts).not.toContain("Vehicles");
  await setVal(document.querySelector("textarea"), "Drill asset hai");
  await click(btn("Approval ke liye bhejo"));
  expect(api.post).not.toHaveBeenCalled();
  expect(text()).toContain("Asset category select karo.");
  await setVal(document.querySelector("select"), "3");
  await click(btn("Approval ke liye bhejo"));
  expect(api.post).toHaveBeenCalledWith("/warehouse/materials/41/type-change", { category_id: 3, reason: "Drill asset hai" });
  expect(text()).toContain("Request Admin ke paas gayi");
});

test("manzoor par ruki request: laal patti me wajah", async () => {
  await mount(<MatTypeChangeNote data={{ pending: null, history: [{ status: "failed", result_note: "stock badal gaya" }] }} />);
  expect(text()).toContain("Pichhli request manzoor hui par type nahi badla: stock badal gaya");
});

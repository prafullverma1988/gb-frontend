// Naya WO form (29 Nov 2026): "Estimate se" stage wala kaam ek line + estimate ka schedule chip;
// section ka 📅 → Library ka set; save par server ko line ke parts (estimate stage jude).
import { act } from "react";
import { createRoot } from "react-dom/client";
import api from "../../config/api";
import { loadFullPack, setLang, t } from "../../i18n";
import { NewWOModal } from "./TabSubcon";

jest.mock("../../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "http://x", getToken: () => "tok" };
});
global.IS_REACT_ACT_ENVIRONMENT = true;
window.alert = jest.fn();
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};

let root, box;
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => {}); };
const mount = async (el) => { box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box); await act(async () => { root.render(el); }); await flush(); };
afterEach(() => { if (root) act(() => root.unmount()); if (box) box.remove(); root = null; box = null; });
beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
const $ = (sel) => document.querySelector(sel);
const btnText = (txt) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === txt || b.textContent.includes(txt));
const click = async (el) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await flush(); };
const setVal = async (el, v) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  await act(async () => { el.dispatchEvent(new Event("input", { bubbles: true })); });
  await flush();
};

const STAGES = [
  { id: 11, name: "Plinth", pct: 30, group: "Structure", given: 0 }, { id: 12, name: "GF lintel", pct: 30, group: "Structure", given: 0 },
  { id: 13, name: "gf slab", pct: 30, group: "Structure", given: 0 }, { id: 14, name: "gf plaster", pct: 10, group: "Finishing", given: 0 },
];
const EST = { city: { city_id: 1, city_name: "Bhilai" }, estimates: [{ id: 5, estimate_no: "EST-1", customer_name: "X", groups: [
  { name: "gf structure work", work_category_id: 7, lines: [{ id: 11, name: "GF strcture work", unit: "Square Feet", qty: 1650, given: 0, balance: 1650, stages: STAGES }] },
] }] };
const LIB = { id: 3, name: "Ghar", edit_seq: 1, items: [
  { key: "gf", label: "GF", also: "Ground Floor", parts: [{ name: "Plinth", pct: 40, group: "Structure" }, { name: "Slab casting", pct: 60, group: "Structure" }] },
] };

test("WO form: estimate ka stage kaam → ek line + schedule; section 📅 se library; save par parts", async () => {
  api.get.mockImplementation(async (url) => {
    if (url.startsWith("/subcon/wo-pick/estimate")) return { success: true, data: EST };
    if (url.startsWith("/subcon/wo-pick/categories")) return { success: true, data: { categories: [{ id: 7, name: "gf structure work", unit: "Sqft", rate: 25 }] } };
    if (url === "/stage-libraries") return { success: true, data: [LIB] };
    return { success: true, data: [] };
  });
  api.post.mockResolvedValue({ success: true, data: { id: 99 } });
  const onSaved = jest.fn();
  await mount(<NewWOModal subcons={[]} setSubcons={() => {}} projectId={9} project={{ id: 9, name: "P" }} fmtC={(v) => "₹" + v}
    inpStyle={{}} lblStyle={{}} saving={false} setSaving={() => {}} onClose={() => {}} onSaved={onSaved} />);

  await click(btnText(t("subcon.way_estimate")));
  await click([...document.querySelectorAll("button")].find((b) => b.textContent.includes("gf structure work")));
  await click($("input[aria-label='GF strcture work']"));
  await click(btnText(t("subcon.pick_add")));
  // Ek line, rate card ka poora ₹25 (Square Feet = Sqft), estimate ka schedule chip
  expect($("[data-testid=wo-sched-line-0-0]").textContent).toContain("Plinth 30% · GF lintel 30% · gf slab 30% · gf plaster 10%");
  expect(document.querySelectorAll("[data-testid^=wo-sched-line-]").length).toBe(1);
  expect(document.body.textContent).not.toMatch(/subcon\.[a-z_]+/);

  // Section ka 📅 → library (section "gf structure work" ↔ GF) → Plinth 40 / Slab casting 60
  await click($("[data-testid=wo-sched-sec-0]"));
  expect($("[data-testid=wo-sched-modal]")).not.toBeNull();
  expect($("[data-ws-pick='0:0']").value).toBe("gf");
  await click($("[data-testid=ws-apply]"));
  expect($("[data-testid=wo-sched-modal]")).toBeNull();
  expect($("[data-testid=wo-sched-line-0-0]").textContent).toContain("Plinth 40% · Slab casting 60%");

  await setVal($("input[list=sc-list-wo]"), "RK Builders");
  await click(btnText(t("subcon.create_work_order")));
  expect(api.post).toHaveBeenCalledTimes(1);
  const [url, body] = api.post.mock.calls[0];
  expect(url).toBe("/subcon/work-orders");
  const it = body.sections[0].items[0];
  expect(it).toMatchObject({ description: "GF strcture work", qty: 1650, rate: 25, source: "estimate", estimate_item_id: 11 });
  expect(it.parts).toEqual([{ name: "Plinth", pct: 40, group: "Structure", estimate_item_id: 11 }, { name: "Slab casting", pct: 60, group: "Structure" }]);
  expect(onSaved).toHaveBeenCalled();
});

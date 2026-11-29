// Subcon WO "Estimate se" (29 Nov 2026): stage wala kaam EK line (qty ek baar, rate card ka poora
// rate) + estimate ka payment schedule; WO form me schedule — library se har kaam apna / ek sab par.
import { act } from "react";
import { createRoot } from "react-dom/client";
import api from "../../config/api";
import { loadFullPack, setLang } from "../../i18n";
import WoLinePicker from "./WoLinePicker";
import { WoSchedModal, linkEst, partsBody, schedOk, schedText } from "./WoSchedule";

jest.mock("../../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "http://x", getToken: () => "tok" };
});
global.IS_REACT_ACT_ENVIRONMENT = true;

let root, box;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const mount = async (el) => { box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box); await act(async () => { root.render(el); }); await flush(); };
afterEach(() => { if (root) act(() => root.unmount()); if (box) box.remove(); root = null; box = null; });
beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
const $ = (sel) => document.querySelector(sel);
const noKeys = () => expect(document.body.textContent).not.toMatch(/subcon\.[a-z_]+/);
const click = async (el) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await flush(); };
const setVal = async (el, v) => {
  const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
  await act(async () => { el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
  await flush();
};

const STAGES = [
  { id: 11, name: "Plinth", pct: 30, group: "Structure", given: 0 }, { id: 12, name: "GF lintel", pct: 30, group: "Structure", given: 0 },
  { id: 13, name: "gf slab", pct: 30, group: "Structure", given: 0 }, { id: 14, name: "gf plaster", pct: 10, group: "Finishing", given: 0 },
];
const EST = { city: { city_id: 1, city_name: "Bhilai" }, estimates: [{ id: 5, estimate_no: "EST-1", customer_name: "X", groups: [
  { name: "gf structure work", work_category_id: 7, lines: [
    { id: 11, name: "GF strcture work", unit: "Square Feet", qty: 1650, given: 0, balance: 1650, stages: STAGES },
    { id: 20, name: "Boundary", unit: "Square Feet", qty: 100, given: 0, balance: 100, stages: [] },
  ] },
] }] };

test("helpers: schedText / schedOk / partsBody / linkEst", () => {
  expect(schedText(STAGES)).toBe("Plinth 30% · GF lintel 30% · gf slab 30% · gf plaster 10%");
  expect(schedOk([{ name: "A", pct: 70 }, { name: "B", pct: 30 }])).toBe(true);
  expect(schedOk([{ name: "A", pct: 70 }, { name: "B", pct: 20 }])).toBe(false);    // jod 90
  expect(schedOk([{ name: "A", pct: 100 }])).toBe(false);                          // ek stage = schedule nahi
  expect(partsBody({ parts: [{ name: "A", pct: 100 }] })).toBeUndefined();
  const est = { parts: STAGES.map((x) => ({ name: x.name, pct: x.pct, estimate_item_id: x.id })) };
  // Library ka set estimate wali line par: jis stage ka naam wahi, wo usi estimate stage se juda
  expect(linkEst([{ name: "plinth", pct: 40 }, { name: "Slab casting", pct: 60 }], est))
    .toEqual([{ name: "plinth", pct: 40, group: null, estimate_item_id: 11 }, { name: "Slab casting", pct: 60, group: null }]);
});

test("Estimate se: stage wala kaam EK line + schedule; rate card ka poora rate, 4 alag line nahi", async () => {
  api.get.mockImplementation(async (url) => {
    if (url.startsWith("/subcon/wo-pick/estimate")) return { success: true, data: EST };
    if (url.startsWith("/subcon/wo-pick/categories")) return { success: true, data: { categories: [{ id: 7, name: "gf structure work", unit: "Sqft", rate: 25 }] } };
    return { success: false };
  });
  const onAdd = jest.fn();
  await mount(<WoLinePicker mode="estimate" projectId={9} onAdd={onAdd} onClose={() => {}} />);
  await click([...document.querySelectorAll("button")].find((b) => b.textContent.includes("gf structure work")));
  expect($("[data-testid=pick-sched-11]").textContent).toContain("Plinth 30% · GF lintel 30% · gf slab 30% · gf plaster 10%");
  expect(document.querySelectorAll("tbody tr").length).toBe(2);   // kaam + Boundary — stage alag line nahi
  await click($("input[aria-label='GF strcture work']"));
  await click([...document.querySelectorAll("button")].find((b) => b.textContent === "WO me daalo"));
  noKeys();
  expect(onAdd).toHaveBeenCalledTimes(1);
  const items = onAdd.mock.calls[0][0][0].items;
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ description: "GF strcture work", qty: "1650", rate: "25", source: "estimate", estimate_item_id: 11 });
  expect(items[0].sched.from).toBe("estimate");
  expect(items[0].sched.parts.map((p) => [p.name, p.pct, p.estimate_item_id])).toEqual([["Plinth", 30, 11], ["GF lintel", 30, 12], ["gf slab", 30, 13], ["gf plaster", 10, 14]]);
  expect(items[0].estSched).toBe(items[0].sched);
});

const LINES = [
  { key: "0:0", label: "GF strcture work", section: "GF", unit: "Sqft", rate: "25", sched: null,
    estSched: { from: "estimate", parts: STAGES.map((x) => ({ name: x.name, pct: x.pct, group: x.group, estimate_item_id: x.id })) } },
  { key: "1:0", label: "Septic", section: "Septic tank", unit: "LS", rate: "5000", sched: null, estSched: null },
  { key: "2:0", label: "Safai", section: "Other", unit: "LS", rate: "100", sched: null, estSched: null },
];
const LIB = { id: 3, name: "Ghar", edit_seq: 1, items: [
  { key: "gf", label: "GF", also: "Ground Floor", parts: [{ name: "Plinth", pct: 40, group: "Structure" }, { name: "Slab casting", pct: 60, group: "Structure" }] },
  { key: "septic", label: "Septic tank", also: "", parts: [{ name: "Completion", pct: 100 }] },
] };

test("Schedule box — Library se: section ke naam se har kaam apna set; ek stage = schedule nahi; estimate stage juda", async () => {
  api.get.mockImplementation(async (url) => (url === "/stage-libraries" ? { success: true, data: [LIB] } : { success: false }));
  const onApply = jest.fn();
  await mount(<WoSchedModal lines={LINES} scopeLabel="poora WO" onApply={onApply} onClose={() => {}} />);
  noKeys();
  expect($("[data-ws-pick='0:0']").value).toBe("gf");
  expect($("[data-ws-pick='1:0']").value).toBe("septic");
  expect($("[data-ws-pick='2:0']").value).toBe("");          // na mila = chhoda
  expect($("[data-testid=ws-apply]").textContent).toContain("2");
  await click($("[data-testid=ws-apply]"));
  const m = onApply.mock.calls[0][0];
  expect(m.size).toBe(2);
  expect(m.get("0:0")).toEqual({ from: "library", parts: [{ name: "Plinth", pct: 40, group: "Structure", estimate_item_id: 11 }, { name: "Slab casting", pct: 60, group: "Structure" }] });
  expect(m.get("1:0")).toBeNull();
  expect(m.has("2:0")).toBe(false);
});

test("Schedule box — Ek schedule sab par: jod 100 hone tak band; lagao par har line par wahi; Estimate jaisa wapas", async () => {
  api.get.mockImplementation(async () => ({ success: true, data: [] }));
  const onApply = jest.fn();
  await mount(<WoSchedModal lines={LINES} scopeLabel="poora WO" onApply={onApply} onClose={() => {}} />);
  expect($("[data-testid=ws-no-lib]")).not.toBeNull();
  await click($("[data-ws-tab=one]"));
  await setVal($("[data-ws-name='0']"), "Brick");
  await setVal($("[data-ws-pct='0']"), "70");
  await setVal($("[data-ws-name='1']"), "Plaster");
  await setVal($("[data-ws-pct='1']"), "20");
  expect($("[data-testid=ws-apply]").disabled).toBe(true);
  await setVal($("[data-ws-pct='1']"), "30");
  expect($("[data-testid=ws-sum]").textContent).toContain("100");
  expect($("[data-testid=ws-apply]").disabled).toBe(false);
  await click($("[data-testid=ws-apply]"));
  const m = onApply.mock.calls[0][0];
  expect(m.size).toBe(3);
  expect(m.get("2:0")).toEqual({ from: "manual", parts: [{ name: "Brick", pct: 70, group: null }, { name: "Plaster", pct: 30, group: null }] });

  await click($("[data-ws-tab=est]"));
  await click($("[data-testid=ws-apply]"));
  const m2 = onApply.mock.calls[1][0];
  expect([...m2.keys()]).toEqual(["0:0"]);
  expect(m2.get("0:0")).toBe(LINES[0].estSched);
  noKeys();
});

/* Plant order ka approval — MR drawer / Procurement ki list me (4 Dec 2026). */
import React from "react";
import { createRoot } from "react-dom/client";

let mockRes = { success: true };
const mockPatch = jest.fn();
jest.mock("../config/api", () => ({ __esModule: true, default: { patch: (...a) => mockPatch(...a) } }));
jest.mock("../i18n", () => ({ t: (k, p) => k + (p ? ":" + Object.values(p).join(",") : "") }));

const PlantOrderRows = require("./PlantOrderRows").default;
global.IS_REACT_ACT_ENVIRONMENT = true;

const item = { id: "rmcord_12", _source: "rmc_order", ref_no: "RMC-014", title: "M25 · 24 cum — Slab, grid A–D", notes: "Pump subah",
  project_name: "Surana Office Tower", submitted_by_name: "Rahul", _canActNow: true,
  _plant_order: { pour_at: "2026-12-05T04:30:00Z", pump: true, task: "Slab 3rd floor", plant: "Bhilai Plant 1" } };
const flush = () => new Promise((r) => setTimeout(r, 0));
const btn = (el, l) => [...el.querySelectorAll("button")].find((b) => b.textContent.trim() === l);
const click = (b) => React.act(async () => { b.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });

async function show(items) {
  const el = document.createElement("div"); document.body.appendChild(el);
  const onDone = jest.fn();
  await React.act(async () => { createRoot(el).render(<PlantOrderRows items={items} onDone={onDone} />); });
  return { el, onDone };
}
// CRA resetMocks: har test se pehle mock ka jawab mit jaata hai — yahin dobara.
beforeEach(() => { mockPatch.mockImplementation(() => Promise.resolve(mockRes)); mockRes = { success: true }; window.alert = jest.fn(); window.promptAsync = jest.fn(() => Promise.resolve("Kal")); });

test("Approve / Reject apni id se; card par pour, pump, task, plant", async () => {
  const { el, onDone } = await show([item]);
  ["RMC-014", "M25 · 24 cum", "plant_order.pour:05 Dec", "plant_order.pump", "Slab 3rd floor", "Bhilai Plant 1"].forEach((s) => expect(el.textContent).toContain(s));
  await click(btn(el, "common.approve"));
  expect(mockPatch).toHaveBeenCalledWith("/approvals/rmcord_12/action", { action: "approve", remarks: null });
  expect(onDone).toHaveBeenCalledWith(item);
  await click(btn(el, "common.reject"));
  expect(mockPatch).toHaveBeenLastCalledWith("/approvals/rmcord_12/action", { action: "reject", remarks: "Kal" });
});

test("Reject par Cancel ya khaali wajah = kuch nahi jaata", async () => {
  const { el } = await show([item]);
  window.promptAsync = jest.fn(() => Promise.resolve(null)); await click(btn(el, "common.reject"));
  window.promptAsync = jest.fn(() => Promise.resolve("  ")); await click(btn(el, "common.reject"));
  expect(mockPatch).not.toHaveBeenCalled();
  expect(window.alert).toHaveBeenCalledWith("plant_order.reject_need");
});

test("kisi aur ne pehle faisla kar diya → list se hata, sandesh dikha; asli galti par item rehta hai", async () => {
  mockRes = { success: false, code: "ALREADY_REVIEWED", message: "ho chuka hai" };
  let r = await show([item]); await click(btn(r.el, "common.approve"));
  expect(r.onDone).toHaveBeenCalled(); expect(r.el.textContent).toContain("ho chuka hai");
  mockRes = { success: false, message: "ijazat nahi" };
  r = await show([item]); await click(btn(r.el, "common.approve"));
  expect(r.onDone).not.toHaveBeenCalled(); expect(r.el.textContent).toContain("ijazat nahi");
});

test("doosre ki baari: button nahi, kiska wait; khaali list = kuch nahi", async () => {
  let r = await show([{ ...item, _canActNow: false, _waitingOn: "Head Engineer / Admin", _waitingOnName: "Priya", _waitingOnMore: 2 }]);
  expect(btn(r.el, "common.approve")).toBeUndefined();
  expect(r.el.textContent).toContain("plant_order.waiting:Head Engineer / Admin: Priya +2");
  r = await show([]); expect(r.el.innerHTML).toBe("");
});

// Material trail drawer (27 Oct 2026) — asli jaisa data, render karke:
// kram, highlight, IST time, photo bada + band, ₹ sirf jab server rakam de,
// koi key ka naam / English label nahi, Store khaate se (trail) GRN ke kaam nahi.
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import MaterialFlowDrawer, { trailLines, trailWhen } from "./MaterialFlowDrawer";
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api };
});
jest.mock("./ActivityLog", () => ({ __esModule: true, default: () => null }));
jest.mock("./LibrarySelect", () => ({ __esModule: true, default: () => null }));
jest.mock("../utils/perms", () => ({ can: () => true, canAny: () => true, canEntry: () => true }));

global.IS_REACT_ACT_ENVIRONMENT = true;

const STEPS = [
  { key: "mr:40", type: "mr", at: "2026-10-10T04:00:00.000Z", by_name: "Suresh", title: "MR-0040",
    details: { items: [{ name: "Cement", qty: 100, unit: "Bag" }], project: "Bhilai Road", note: "jaldi" }, photos: [{ url: "https://x/mr.jpg", kind: "mr" }] },
  { key: "appr:mr:40", type: "approval", at: "2026-10-11T06:00:00.000Z", by_name: "Admin A", title: "MR-0040", details: { status: "approved", qty: 100, unit: "Bag" }, photos: [] },
  { key: "order:po:12", type: "order", at: "2026-10-12T05:00:00.000Z", by_name: "Admin A", title: "PO-0012", details: { vendor: "ACC", po_no: "PO-0012", expected: "2026-10-19" }, photos: [] },
  { key: "weigh:5", type: "weigh", at: "2026-10-15T03:00:00.000Z", by_name: "Suresh", title: "RST-9",
    details: { vehicle_no: "CG04AB1234", gross_kg: 25000, tare_kg: 15000, net_kg: 10000 }, photos: [{ url: "https://x/g.jpg", kind: "weigh_slip" }] },
  { key: "grn:300", type: "grn", at: "2026-10-15T03:30:00.000Z", date: "2026-10-15", by_name: "Suresh", title: "GRN-300", highlight: true,
    details: { items: [{ name: "Cement", qty: 100, unit: "Bag" }], vendor: "ACC", challan: "CH-1", rec_slip: "R-77", project: "Bhilai Road" },
    photos: [{ url: "https://x/c.jpg", kind: "challan" }, { url: "https://x/r.jpg", kind: "rec_slip" }] },
  { key: "use:1000", type: "use", at: null, date: "2026-10-16", by_name: "Suresh", title: "T-01", approx: true,
    details: { items: [{ name: "Cement", qty: 20, unit: "Bag" }], task: "Base course" }, photos: [] },
];
const DATA = (extra = {}) => ({ kind: "grn", id: 300, material: null, finance: false, hidden: 0, approx: false, steps: STEPS,
  doc: { grn: { id: 300, grn_number: "GRN-300", project_id: 116, grn_type: "Full" }, items: [{ id: 700, description: "Cement", received_qty: "100.000", unit: "Bag" }],
    mr: null, issues: [{ id: 1, issue_type: "WrongItem", note: "galat grade", status: "Open", created_at: "2026-10-15T04:00:00.000Z" }] }, ...extra });

let root, box;
const mount = async (props) => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  await act(async () => { root.render(<MaterialFlowDrawer onClose={() => {}} {...props}/>); });
  await act(async () => {});
};
const text = () => document.body.textContent;
beforeAll(() => loadFullPack());
beforeEach(() => {
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: { cancellable: false } } : { success: true, data: DATA() }));
});
afterEach(() => { act(() => root.unmount()); box.remove(); jest.clearAllMocks(); });

test("naya endpoint, kram, highlight, IST time", async () => {
  await mount({ grnId: 300 });
  expect(api.get.mock.calls[0][0]).toBe("/procurement/material-trail?kind=grn&id=300");
  const types = [...document.querySelectorAll("[data-testid^='trail-step-']")].map(e => e.getAttribute("data-testid").replace("trail-step-", ""));
  expect(types).toEqual(["mr", "approval", "order", "weigh", "grn", "use"]);
  // 03:30 UTC = 9:00 AM IST
  expect(text()).toContain("15 Oct 2026, 9:00 AM · Suresh");
  // sirf date wala use — din jaisa ka waisa
  expect(text()).toContain("16 Oct 2026 · Suresh");
  expect(text()).toContain("Yahan se khola");
  expect(text()).toContain("Gross: 25,000 kg · Tare: 15,000 kg · Net: 10,000 kg");
  expect(text()).toContain("6 step");
  // koi key ka naam / English data label nahi
  expect(text()).not.toMatch(/mtrail\.|material_flow\.|Requested By|Expected Delivery|events?\b/);
  // issue type bhasha me (pehle "WrongItem" seedha dikhta tha)
  expect(text()).toContain("Galat item");
  expect(text()).not.toContain("WrongItem");
  // server ne rakam nahi di → ₹ kahin nahi
  expect(text()).not.toContain("₹");
});

test("purani GRN: MR ka andaaza (mr_guess) dikhta hai", async () => {
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: {} }
    : { success: true, data: DATA({ steps: STEPS.slice(4), doc: { ...DATA().doc, mr_guess: { id: 2, mr_number: "MR-2", item_name: "test 1", quantity: "12.00", unit: "Nos", created_at: "2026-04-13T05:00:00.000Z" } } }) }));
  await mount({ grnId: 300 });
  expect(text()).toContain("Shayad MR-2 (test 1 · 12 Nos, 13 Apr 2026)");
});

test("photo bada khulta hai aur × se band hota hai", async () => {
  await mount({ grnId: 300 });
  const thumb = document.querySelector("[data-testid='trail-step-grn'] img");
  await act(async () => { thumb.click(); });
  expect(document.querySelector("[data-testid='trail-zoom']")).not.toBeNull();
  await act(async () => { document.querySelector("[data-testid='trail-zoom'] button").click(); });
  expect(document.querySelector("[data-testid='trail-zoom']")).toBeNull();
});

test("Finance wale ko server rakam deta hai to ₹ dikhta hai", async () => {
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: {} }
    : { success: true, data: DATA({ finance: true, steps: [...STEPS, { key: "bill:900", type: "bill", at: "2026-10-16T06:00:00.000Z", title: "B-12", details: { vendor: "ACC", amount: 30000 }, photos: [] }] }) }));
  await mount({ grnId: 300 });
  expect(text()).toContain("Rakam: ₹30,000");
});

test("Store khaate se (trail): GRN ke kaam / footer nahi, hidden note", async () => {
  api.get.mockResolvedValue({ success: true, data: { kind: "wh_issue", id: 20, material: "sariya", finance: false, hidden: 1, approx: false,
    steps: [{ key: "issue:20", type: "issue", at: "2026-10-18T04:00:00.000Z", by_name: "Ramesh", title: "ISS-0007", highlight: true,
      details: { items: [{ name: "Sariya", qty: 50, unit: "Kg" }], store: "Main Store", project: "Bhilai Road", custodian: "Zimmedar Z", issued_to: "Suresh" }, photos: [] }] } });
  await mount({ trail: { kind: "wh_issue", id: 20, material: "Sariya" } });
  expect(api.get.mock.calls[0][0]).toBe("/procurement/material-trail?kind=wh_issue&id=20&material=Sariya");
  expect(text()).toContain("Store se diya");
  expect(text()).toContain("Zimmedar: Zimmedar Z");
  expect(text()).toContain("1 step aapke access me nahi");
  expect(text()).not.toContain("Edit GRN");
  expect(api.get.mock.calls.some(c => /cancel-info/.test(c[0]))).toBe(false);
});

test("trailLines / trailWhen — English pack", async () => {
  await setLang("en", { reload: false });
  const L = trailLines({ type: "receive", details: { items: [{ name: "Sand", qty: 5, unit: "Cum" }], from: "Main Store", project: "Bhilai Road", status: "received" } });
  expect(L.items).toBe("Sand 5 Cum");
  expect(L.rest).toBe("Received · From: Main Store · Project: Bhilai Road");
  expect(trailWhen({ at: "2026-10-21T05:00:00.000Z" })).toBe("21 Oct 2026, 10:30 AM");
  await setLang("hi-Latn", { reload: false });
});

// Trip se aayi GRN (28 Oct 2026, Prafull — "Road Work Nava Raipur City", TG-0033):
// MR / Manzoori / Order ke khaali card nahi, ek line; Trip step me gaadi / trip no /
// route / challan / driver / unload + photo naam ke saath; Aaya / Laga / Baaki;
// Received by me id nahi (naam), form me bhi naam; "—" kahin nahi.
const TRIP_STEPS = [
  { key: "trip:500", type: "trip", at: "2026-10-22T04:00:00.000Z", date: "2026-10-22", by_name: "Ramesh Supervisor", title: "RJ19GH6367",
    details: { items: [{ name: "Bc- soil", qty: 12, unit: "Cum" }], trip_no: 3, route: "Khadan → Nava Raipur", from: "Shiv Khadan", challan: "1377", driver: "Mohan",
      unload_at: "2026-10-22T05:30:00.000Z", unload_by: "Ramesh Supervisor" },
    photos: [{ url: "https://x/tl.jpg", kind: "loading" }, { url: "https://x/tu.jpg", kind: "unloading" }, { url: "https://x/ts.jpg", kind: "slip" }] },
  { key: "grn:33", type: "grn", at: "2026-10-22T06:00:00.000Z", date: "2026-10-22", by_name: "Ramesh Supervisor", title: "TG-0033", highlight: true,
    details: { items: [{ name: "Bc- soil", qty: 12, unit: "Cum" }], project: "Road Work Nava Raipur City" }, photos: [] },
  { key: "use:900", type: "use", at: "2026-10-22T06:00:00.000Z", by_name: "Ramesh Supervisor", details: { items: [{ name: "Bc- soil", qty: 12, unit: "Cum" }], note: "Trip se (auto) · trip #3" },
    photos: [{ url: "https://x/used.jpg", kind: "used" }] },
];
const TRIP_DATA = { kind: "grn", id: 33, material: null, finance: false, hidden: 0, approx: false, no_mr: "trip", steps: TRIP_STEPS,
  summary: { name: "Bc- soil", unit: "Cum", in: 12, used: 12, left: 0, approx: false },
  doc: { grn: { id: 33, grn_number: "TG-0033", project_id: 116, grn_type: "Trip", source: "Trip", received_by: "1000242", received_by_name: "Ramesh Supervisor" },
    items: [{ id: 720, description: "Bc- soil", received_qty: "12.000", unit: "Cum" }], mr: null, issues: [] } };

test("trip se aayi GRN: ek line (MR nahi), Trip step, photo naam, Aaya / Laga / Baaki, id / — nahi", async () => {
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: { cancellable: false } } : { success: true, data: TRIP_DATA }));
  await mount({ grnId: 33 });
  const types = [...document.querySelectorAll("[data-testid^='trail-step-']")].map(e => e.getAttribute("data-testid").replace("trail-step-", ""));
  expect(types).toEqual(["trip", "grn", "use"]);
  expect(document.querySelector("[data-testid='trail-no-mr']").textContent).toBe("Trip se aaya — MR nahi");
  const trip = document.querySelector("[data-testid='trail-step-trip']").textContent;
  expect(trip).toContain("Trip");
  expect(trip).toContain("RJ19GH6367");
  // 04:00 UTC = 9:30 AM IST (load) · 05:30 UTC = 11:00 AM IST (unload)
  expect(trip).toContain("22 Oct 2026, 9:30 AM · Ramesh Supervisor");
  expect(trip).toContain("Trip #3 · Route: Khadan → Nava Raipur · Kahan se: Shiv Khadan · Driver: Mohan · Challan: 1377");
  expect(trip).toContain("Unloading: 22 Oct 2026, 11:00 AM · Ramesh Supervisor");
  expect(trip).toContain("Loading");
  expect([...document.querySelectorAll("[data-testid='trail-step-trip'] figcaption")].map(f => f.textContent)).toEqual(["Loading", "Unloading", "Slip"]);
  expect(document.querySelector("[data-testid='trail-step-use'] figcaption").textContent).toBe("Kaam par");
  expect(document.querySelector("[data-testid='trail-summary']").textContent).toBe("Aaya 12 CumLaga 12 CumBaaki 0 Cum");
  // header: material + maatra + project + steps
  expect(text()).toContain("Bc- soil12 Cum");
  expect(text()).toContain("Road Work Nava Raipur City · 3 step");
  expect(text()).not.toContain("1000242");
  // khaali jagah ka "—" nahi (na ": —", na akela "—")
  expect(text()).not.toMatch(/:\s*—/);
  expect([...document.querySelectorAll("div,span,b")].some(e => e.textContent.trim() === "—")).toBe(false);
  expect(text()).toContain("Edit GRN🗑");
  expect(text()).not.toMatch(/mtrail\.|material_flow\./);
  // trip photo bada + Back / × se band
  await act(async () => { document.querySelector("[data-testid='trail-step-trip'] img").click(); });
  expect(document.querySelector("[data-testid='trail-zoom']")).not.toBeNull();
  await act(async () => { document.querySelector("[data-testid='trail-zoom'] button").click(); });
  expect(document.querySelector("[data-testid='trail-zoom']")).toBeNull();
});

test("GRN sudhaar: Received by me naam (id nahi); na badla to purana value hi jaata", async () => {
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: { cancellable: false } } : { success: true, data: TRIP_DATA }));
  api.put.mockResolvedValue({ success: true });
  window.promptAsync = jest.fn();
  await mount({ grnId: 33 });
  const editBtn = [...document.querySelectorAll("button")].find(b => b.textContent.startsWith("Edit GRN"));
  await act(async () => { editBtn.click(); });
  const vals = [...document.querySelectorAll("input")].map(i => i.value);
  expect(vals).toContain("Ramesh Supervisor");
  expect(vals).not.toContain("1000242");
  const ta = document.querySelector("textarea");
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
  await act(async () => { setter.call(ta, "qty theek"); ta.dispatchEvent(new Event("input", { bubbles: true })); });
  const save = [...document.querySelectorAll("button")].find(b => b.textContent.includes("Save GRN"));
  await act(async () => { save.click(); });
  expect(api.put).toHaveBeenCalled();
  expect(api.put.mock.calls[0][1].received_by).toBe("1000242");
});

test("direct GRN (MR nahi) — ek line; MR wali GRN par line nahi", async () => {
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: {} }
    : { success: true, data: DATA({ no_mr: "direct", steps: STEPS.slice(4) }) }));
  await mount({ grnId: 300 });
  expect(document.querySelector("[data-testid='trail-no-mr']").textContent).toBe("Direct GRN — MR nahi");
  act(() => root.unmount()); box.remove();
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: {} } : { success: true, data: DATA({ no_mr: null }) }));
  await mount({ grnId: 300 });
  expect(document.querySelector("[data-testid='trail-no-mr']")).toBeNull();
});

// Entry Edit (26 Nov 2026): server ka mode button tay karta hai.
const withMode = (mode) => (url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: { cancellable: false } }
  : /entry-edit\/mode/.test(url) ? { success: true, data: mode } : { success: true, data: TRIP_DATA });

test("Entry Edit: samay nikal gaya — 'manzoori se' button, likhi wajah hi _edit_reason, manzoori me gaya", async () => {
  api.get.mockImplementation(withMode({ mode: "request", why: "own_old", window: "2", window_label: "2 ghante", lock: null, pending: null }));
  api.put.mockResolvedValue({ success: true, data: { mode: "pending_approval" }, message: "Manzoori ke liye gaya" });
  window.toast = { success: jest.fn() };
  await mount({ grnId: 33 });
  expect(api.get.mock.calls.some(c => c[0] === "/entry-edit/mode?entity=site_grn&id=33")).toBe(true);
  expect(document.querySelector("[data-testid='grn-edit-note']").textContent).toContain("2 ghante");
  const editBtn = [...document.querySelectorAll("button")].find(b => b.textContent === "Edit (manzoori se)");
  expect(editBtn).toBeTruthy();
  await act(async () => { editBtn.click(); });
  const ta = document.querySelector("textarea");
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
  await act(async () => { setter.call(ta, "qty galat"); ta.dispatchEvent(new Event("input", { bubbles: true })); });
  const send = [...document.querySelectorAll("button")].find(b => b.textContent === "Manzoori ke liye bhejo");
  await act(async () => { send.click(); });
  expect(api.put.mock.calls[0][1]._edit_reason).toBe("qty galat");
  expect(window.toast.success).toHaveBeenCalledWith("Manzoori ke liye gaya");
  expect(document.querySelector("textarea")).toBeNull();
  delete window.toast;
});

test("Entry Edit: badlav manzoori me — button band; mode none — button nahi, rok ka note", async () => {
  api.get.mockImplementation(withMode({ mode: "request", window_label: "2 ghante", pending: { id: 4 } }));
  await mount({ grnId: 33 });
  const btn = [...document.querySelectorAll("button")].find(b => b.textContent === "Edit GRN");
  expect(btn.disabled).toBe(true);
  expect(text()).toContain("Ek badlav manzoori me hai");
  act(() => root.unmount()); box.remove();
  api.get.mockImplementation(withMode({ mode: "none", why: "locked", lock: "GRN TG-0033 ka bill ban chuka" }));
  await mount({ grnId: 33 });
  expect([...document.querySelectorAll("button")].some(b => b.textContent.startsWith("Edit"))).toBe(false);
  expect(document.querySelector("[data-testid='grn-edit-note']").textContent).toBe("GRN TG-0033 ka bill ban chuka");
});

// TASK-32 (19 Dec 2026, RKU): GRN sudhaar me Gadi no. — kaante wala "CG 04 HT 7443" bina badle
// nahi jaata; badla to bade akshar me jaata hai.
test("GRN sudhaar: Gadi no. — na badla to nahi jaata, badla to jaata", async () => {
  const withVeh = () => { const d = DATA(); d.doc.grn = { ...d.doc.grn, vehicle_no: "CG 04 HT 7443" }; return d; };
  api.get.mockImplementation((url) => Promise.resolve(/cancel-info/.test(url) ? { success: true, data: { cancellable: false } } : { success: true, data: withVeh() }));
  api.put.mockResolvedValue({ success: true });
  window.promptAsync = jest.fn();
  const setIn = async (el, v, proto) => { const s = Object.getOwnPropertyDescriptor(proto, "value").set; await act(async () => { s.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); }); };
  const run = async (veh) => {
    await mount({ grnId: 300 });
    const editBtn = [...document.querySelectorAll("button")].find(b => b.textContent.startsWith("Edit GRN"));
    await act(async () => { editBtn.click(); });
    const vin = [...document.querySelectorAll("input")].find(i => i.value === "CG 04 HT 7443");
    expect(vin).toBeTruthy();
    if (veh != null) await setIn(vin, veh, window.HTMLInputElement.prototype);
    await setIn(document.querySelector("textarea"), "gadi theek", window.HTMLTextAreaElement.prototype);
    const save = [...document.querySelectorAll("button")].find(b => b.textContent.includes("Save GRN"));
    await act(async () => { save.click(); });
    const body = api.put.mock.calls[api.put.mock.calls.length - 1][1];
    await act(async () => { root.unmount(); }); box.remove();
    return body;
  };
  const same = await run("cg04 ht 7443");
  expect("vehicle_no" in same).toBe(false);
  const changed = await run("cg07ab1234");
  expect(changed.vehicle_no).toBe("CG07AB1234");
});

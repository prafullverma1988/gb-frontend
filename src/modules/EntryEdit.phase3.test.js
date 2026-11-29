// Entry Edit Phase 3 (29 Nov 2026) — Machine log, MOM (poori body), Work item, Kaanta slip.
// Server ka mode button tay karta hai; sirf badle field jaate hain (MOM me poori MOM).
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { UsageEditModal } from "./tabs/TabEquipment";
import { MOMDetailDrawer, momFullBody } from "./MOMModule";
import { WorkItemEdit } from "./ProjectsModule";
import { SlipFix } from "../components/grn/WeighbridgePanel";
import api from "../config/api";
import { t, loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 5, role: "site_engineer", name: "Ramesh" }),
    getWarehouseId: () => null, setWarehouseId: () => {} };
});
// Entry wala, kisi module ka Edit tick nahi
jest.mock("../utils/perms", () => ({ can: () => false, canAny: () => false, canEntry: () => true, currentUser: () => ({ id: 5, role: "site_engineer" }) }));
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style, disabled }) => <select value={value} onChange={onChange} style={style} disabled={disabled}>{children}</select> }));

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
const modeOf = (mode) => async (url) => (url.startsWith("/entry-edit/mode") ? { success: true, data: mode } : { success: true, data: [] });

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
beforeEach(() => { localStorage.setItem("gb_user", JSON.stringify({ id: 5, role: "site_engineer", name: "Ramesh" })); });
afterEach(() => { act(() => root.unmount()); box.remove(); delete window.toast; delete window.promptAsync; });

const USAGE = { id: 77, equipment_name: "JCB 3DX", usage_date: "2026-11-28", hours_or_days: "6.00", meter_start: "1200.0", meter_end: "1206.0",
  rate_used: "900.00", operator_name: "Mohan", sector: "", remark: "", run_status: "ran", idle_reason: null };

test("Machine log: apni entry samay ke andar — sirf badle ghante jaate, rate ka khaana nahi", async () => {
  api.get.mockImplementation(modeOf({ mode: "direct", why: "own_fresh", window: "2", window_label: "2 ghante", lock: null, pending: null }));
  api.put.mockResolvedValue({ success: true, data: { id: 77 } });
  window.toast = { success: jest.fn() };
  const onSaved = jest.fn(), onClose = jest.fn();
  await mount(<UsageEditModal usage={USAGE} onClose={onClose} onSaved={onSaved} />);
  expect(api.get).toHaveBeenCalledWith("/entry-edit/mode?entity=machine_log&id=77");
  const box1 = document.querySelector("[data-testid='usage-edit']");
  expect(box1.textContent).not.toContain(t("equipment.rate_used"));
  const hrs = [...box1.querySelectorAll("input")].find((i) => i.value === "6");
  await type(hrs, "7.5");
  await click(btn(t("common.save")));
  expect(api.put).toHaveBeenCalledWith("/equipment/usage/77", { hours_or_days: 7.5 });
  expect(onSaved).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test("Machine log: Finance confirm (mode none + rok) — form band, Save nahi", async () => {
  api.get.mockImplementation(modeOf({ mode: "none", why: "locked", lock: "Finance ne confirm kar diya — sirf Admin", pending: null }));
  await mount(<UsageEditModal usage={USAGE} onClose={() => {}} onSaved={() => {}} />);
  expect(document.querySelector("[data-testid='usage-edit-note']").textContent).toBe("Finance ne confirm kar diya — sirf Admin");
  expect(btn(t("common.save"))).toBeUndefined();
  expect([...document.querySelectorAll("[data-testid='usage-edit'] input")].every((i) => i.disabled)).toBe(true);
});

const MOM = { id: "MOM-12", _id: 12, title: "Site review", type: "Site Review", site: "Bhilai Road", project_id: 116, venue: "Site office",
  date: "2026-11-27", time: "10:30", conductedBy: "Prafull", attendees: ["Ramesh", "Suresh"], agenda: "Slab", discussion: [{ point: "Shuttering" }],
  actionItems: [{ id: 501, task: "Cement mangao", assignee: "Ramesh", dueDate: "2026-11-30", status: "Pending", priority: "High" }],
  nextMeeting: { date: "2026-12-04", time: "10:00", agenda: "Review" }, notes: "", status: "Finalized" };

test("momFullBody: poori MOM + badle khaane (title kabhi khaali nahi)", () => {
  const b = momFullBody(MOM, MOM.actionItems, { venue: "Head office" });
  expect(b).toEqual({ title: "Site review", type: "Site Review", site: "Bhilai Road", project_id: 116, venue: "Head office", date: "2026-11-27",
    time: "10:30", conductedBy: "Prafull", attendees: ["Ramesh", "Suresh"], agenda: "Slab", discussion: [{ point: "Shuttering" }],
    actionItems: [{ task: "Cement mangao", assignee: "Ramesh", dueDate: "2026-11-30", status: "Pending", priority: "High" }],
    nextMeeting: { date: "2026-12-04", time: "10:00", agenda: "Review" }, notes: "", status: "Finalized" });
});

test("MOM: samay nikal gaya — 'manzoori se', PUT me poori MOM, 428 par wajah ke saath dobara", async () => {
  api.get.mockImplementation(modeOf({ mode: "request", why: "own_old", window: "2", window_label: "2 ghante", lock: null, pending: null }));
  api.put
    .mockResolvedValueOnce({ success: false, code: "EDIT_REASON_REQUIRED", message: "Wajah likho" })
    .mockResolvedValueOnce({ success: true, data: { mode: "pending_approval" }, message: "Manzoori ke liye gaya" });
  window.promptAsync = jest.fn(() => Promise.resolve("venue galat"));
  window.toast = { success: jest.fn() };
  const onUpdate = jest.fn();
  await mount(<MOMDetailDrawer mom={MOM} onClose={() => {}} onUpdate={onUpdate} />);
  expect(api.get).toHaveBeenCalledWith("/entry-edit/mode?entity=mom&id=12");
  expect(document.querySelector("[data-testid='mom-edit-note']").textContent).toContain("2 ghante");
  await click(btn("✏ Edit (manzoori se)"));
  const form = document.querySelector("[data-testid='mom-edit-form']");
  const venue = [...form.querySelectorAll("input")].find((i) => i.value === "Site office");
  await type(venue, "Head office");
  await click(btn("Manzoori ke liye bhejo"));
  expect(api.put).toHaveBeenCalledTimes(2);
  expect(api.put.mock.calls[0][0]).toBe("/mom/12");
  expect(api.put.mock.calls[0][1]).toEqual(momFullBody(MOM, MOM.actionItems, { venue: "Head office" }));
  expect(api.put.mock.calls[1][1]._edit_reason).toBe("venue galat");
  expect(api.put.mock.calls[1][1].title).toBe("Site review");
  expect(window.toast.success).toHaveBeenCalledWith("Manzoori ke liye gaya");
  expect(onUpdate).not.toHaveBeenCalled();   // manzoori tak MOM waisi hi
});

const WI = { id: 9, title: "Shuttering check", description: "", due_date: "2026-12-01", priority: "Medium", done: false, assigned_by: 5 };

test("Work item: kaam dene wala — ✏ par mode, sirf badli tareekh jaati", async () => {
  api.get.mockImplementation(modeOf({ mode: "direct", why: "own_fresh", window: "2", window_label: "2 ghante", lock: null, pending: null }));
  api.put.mockResolvedValue({ success: true, data: { id: 9 } });
  window.toast = { success: jest.fn() };
  const onSaved = jest.fn();
  await mount(<WorkItemEdit w={WI} onSaved={onSaved} />);
  expect(api.get).not.toHaveBeenCalled();     // khulne se pehle server nahi poochha
  await click(document.querySelector("[data-testid='wi-edit-9']"));
  expect(api.get).toHaveBeenCalledWith("/entry-edit/mode?entity=work_item&id=9");
  const due = document.querySelector("[data-testid='wi-edit-form-9'] input[type='date']");
  await type(due, "2026-12-05");
  await click(btn(t("common.save")));
  expect(api.put).toHaveBeenCalledWith("/work-items/9", { due_date: "2026-12-05" });
  expect(onSaved).toHaveBeenCalled();
});

test("Work item: kisi aur ka diya kaam (Edit tick nahi) — ✏ hi nahi", async () => {
  await mount(<WorkItemEdit w={{ ...WI, assigned_by: 99 }} onSaved={() => {}} />);
  expect(document.querySelector("[data-testid='wi-edit-9']")).toBeNull();
});

test("Kaanta slip: gadi no. sudhaaro — PATCH sirf badla field (upper case)", async () => {
  api.get.mockImplementation(modeOf({ mode: "direct", why: "own_fresh", window: "2", window_label: "2 ghante", lock: null, pending: null }));
  api.patch.mockResolvedValue({ success: true, data: {} });
  const onSaved = jest.fn();
  await mount(<SlipFix w={{ id: 41, status: "Closed", vehicle_no: "CG04AB1234", challan_no: "77", note: "" }} onSaved={onSaved} />);
  await click(document.querySelector("[data-testid='slip-fix-41']"));
  const veh = [...document.querySelectorAll("[data-testid='slip-fix-form-41'] input")].find((i) => i.value === "CG04AB1234");
  await type(veh, "cg04ab1243");
  await click(btn(t("common.save")));
  expect(api.patch).toHaveBeenCalledWith("/weighments/41", { vehicle_no: "CG04AB1243" });
  expect(onSaved).toHaveBeenCalled();
});

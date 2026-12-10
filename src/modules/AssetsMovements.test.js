// Assets → Movements (Issue History, TASK-30, 10 Dec 2026): "Maine bheja"
// (by_me) server tak, ginti (summary), 2 din se purana pending amber, aadha
// accept, Clear sab hataata hai (for_me bhi), aur drawer me "Yaad dilao".
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MovementsTab, VoucherDrawer } from "./AssetsModule";
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "Admin" }) };
});
jest.mock("../utils/perms", () => ({ can: () => false, canAny: () => false, canEntry: () => true, currentUser: () => ({ id: 1, role: "storekeeper" }) }));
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
const text = () => document.body.textContent;
const listCalls = () => api.get.mock.calls.map((c) => c[0]).filter((u) => u.startsWith("/assets/vouchers?"));
const params = (u) => Object.fromEntries(new URLSearchParams(u.split("?")[1]));

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
afterEach(() => { act(() => root.unmount()); box.remove(); jest.clearAllMocks(); });

const ROWS = [
  { id: 41, voucher_no: "AST-ISS-041", type: "issue", status: "pending", date: "2026-12-07", created_at: "2026-12-07T04:30:00.000Z",
    item_summary: "Drill machine ×2, Helmet ×10", item_names: "Drill machine, Helmet", line_count: 2, total_qty: "12.00",
    accepted_qty_total: "0.00", days_pending: 3, to_project_id: 118, to_project_name: "Nandini Road", created_by_name: "Store Wala" },
  { id: 40, voucher_no: "AST-ISS-040", type: "issue", status: "accepted", date: "2026-12-06", created_at: "2026-12-06T04:30:00.000Z",
    item_summary: "Prop ×10", line_count: 1, total_qty: "10.00", accepted_qty_total: "8.00", days_pending: null,
    to_project_id: 119, to_project_name: "Kamla Nagar", created_by_name: "Store Wala" },
  { id: 39, voucher_no: "AST-GRN-001", type: "grn", status: "accepted", date: "2026-12-05", line_count: 1, total_qty: "5" },
];
const listOk = () => api.get.mockImplementation(async (url) => {
  if (url.startsWith("/assets/vouchers?")) {
    const p = params(url);
    if (p.before) return { success: true, data: [], page: { has_more: false } };
    return { success: true, data: ROWS, page: { has_more: true, next_before: "2026-12-05_39" },
      summary: { pending: 5, accepted: 11, rejected: 1, cancelled: 2, total: 19, stale_pending: 2, stale_days: 2 } };
  }
  return { success: true, data: {} };
});
const tab = () => <MovementsTab refreshKey={0} meta={{ warehouses: [] }} pickers={{ projects: [] }} canCreate={false} onOpenVoucher={() => {}} />;

test("Movements: Maine bheja, ginti, pending ki umar, aadha accept, Clear sab hataye, page", async () => {
  listOk();
  await mount(tab());
  let p = params(listCalls().pop());
  expect(p.summary).toBe("1");
  expect(p.no_grn).toBe("1");
  expect(p.by_me).toBeUndefined();

  const sum = document.querySelector("[data-testid='move-summary']").textContent;
  expect(sum).toContain("5");
  expect(sum).toContain("11");
  expect(text()).toContain("2 din se zyada pending: 2");

  expect(text()).toContain("Drill machine ×2, Helmet ×10");
  expect(text()).not.toContain("AST-GRN-001");                  // GRN ka apna tab
  const age = [...document.querySelectorAll("div")].find((d) => d.textContent === "3 din se pending");
  expect(age).toBeTruthy();
  expect(age.style.fontWeight).toBe("700");                      // 2 din se zyada → amber, bold
  expect(text()).toContain("Accept 8/10");

  // Maine bheja → by_me=1, for_me nahi
  await click(btn("Maine bheja"));
  p = params(listCalls().pop());
  expect(p.by_me).toBe("1");
  expect(p.for_me).toBeUndefined();
  // Mere accept ka intezaar → for_me, by_me hata
  await click(btn("Mere accept ka intezaar"));
  p = params(listCalls().pop());
  expect(p.for_me).toBe("1");
  expect(p.by_me).toBeUndefined();

  // 2 din se zyada pending → stale=1
  await click(document.querySelector("[data-testid='move-stale']"));
  expect(params(listCalls().pop()).stale).toBe("1");

  // Clear → for_me / stale bhi hata (pehle for_me reh jaata tha)
  await click(btn("Clear"));
  p = params(listCalls().pop());
  expect(p.for_me).toBeUndefined();
  expect(p.stale).toBeUndefined();
  expect(p.by_me).toBeUndefined();

  // Aur dikhao → before
  await click(btn("Aur dikhao"));
  expect(params(listCalls().pop()).before).toBe("2026-12-05_39");
  expect(btn("Aur dikhao")).toBeUndefined();
});

const PENDING = { id: 41, voucher_no: "AST-ISS-041", type: "issue", status: "pending", date: "2026-12-07", items: [],
  created_by: 1, created_by_name: "Store Wala", created_at: new Date(Date.now() - 3 * 864e5).toISOString(),
  to_project_id: 118, to_project_name: "Nandini Road", to_custodian_name: "Ramesh",
  can_accept: false, can_cancel: true, can_remind: true, remind_hours: 4, last_reminded_at: null };

test("Drawer: pending par umar + Yaad dilao → POST remind, toast; 429 ka sandesh", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/assets/vouchers/41") return { success: true, data: PENDING };
    return { success: true, data: {} };
  });
  api.post.mockResolvedValueOnce({ success: true, message: "AST-ISS-041 ki yaad 2 logon ko bhej di", data: { sent: 2 } });
  await mount(<VoucherDrawer id={41} me={{ id: 1 }} onClose={() => {}} onChanged={() => {}} />);
  expect(document.querySelector("[data-testid='voucher-pending-age']").textContent).toContain("3 din se pending");
  await click(btn("Yaad dilao"));
  expect(api.post).toHaveBeenCalledWith("/assets/vouchers/41/remind", {});
  expect(mockToast.success).toHaveBeenCalledWith("AST-ISS-041 ki yaad 2 logon ko bhej di");

  api.post.mockResolvedValueOnce({ success: false, code: "REMIND_TOO_SOON", message: "Ek voucher ki yaad 4 ghante me ek hi baar — 7:30 PM ke baad dobara dilao" });
  await click(btn("Yaad dilao"));
  expect(mockToast.error).toHaveBeenCalledWith("Ek voucher ki yaad 4 ghante me ek hi baar — 7:30 PM ke baad dobara dilao");
});

test("Drawer: can_remind nahi to Yaad dilao nahi", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/assets/vouchers/41") return { success: true, data: { ...PENDING, can_remind: false } };
    return { success: true, data: {} };
  });
  await mount(<VoucherDrawer id={41} me={{ id: 1 }} onClose={() => {}} onChanged={() => {}} />);
  expect(btn("Yaad dilao")).toBeUndefined();
});

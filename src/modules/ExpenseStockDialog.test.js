// Kharche se bana stock hatana (15 Dec 2026) — list, head ke saath / bina bhejna, fail par wajah.
import { act } from "react";
import { createRoot } from "react-dom/client";
import ExpenseStockDialog from "./ExpenseStockDialog";
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children }) => <select value={value} onChange={onChange}>{children}</select> }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const T = { surface: "#fff", b1: "#eee", b2: "#ddd", t1: "#111", t2: "#333", t3: "#777", red: "#c00", redL: "#fee" };
const info = { qty: 2, amount: 41000, entries: [
  { txn_id: 1, date: "2026-12-10", party: "Salary Param", amount: 16000, qty: 1 },
  { txn_id: 2, date: "2026-12-10", party: "Salary Sunny", amount: 25000, qty: 1 }] };
let root, box, onDone;
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => {}); };
const btn = (re) => [...box.querySelectorAll("button")].find((b) => re.test(b.textContent));

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
beforeEach(async () => {
  api.get.mockResolvedValue({ success: true, data: [{ id: 95, name: "Majdoori / Labour", is_active: 1 }, { id: 96, name: "Purana", is_active: 0 }] });
  api.post.mockReset(); onDone = jest.fn();
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<ExpenseStockDialog T={T} material={{ id: 2697, name: "SALARY", unit: "Pcs" }} info={info} onClose={() => {}} onDone={onDone} />); });
  await flush();
});
afterEach(() => { act(() => root.unmount()); box.remove(); });

test("kaun si entry, kitni rakam — sab dikhta hai; band head list me nahi", () => {
  expect(box.textContent).toContain("Salary Param");
  expect(box.textContent).toContain("₹41,000");
  expect(box.textContent).toContain("10-12-2026");
  expect([...box.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Jaisa hai waisa rehne do", "Majdoori / Labour"]);
});

test("head chun kar hatao", async () => {
  api.post.mockResolvedValue({ success: true, message: "hata diya" });
  const s = box.querySelector("select");
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "95"); s.dispatchEvent(new Event("change", { bubbles: true })); });
  await act(async () => { btn(/expense tha/).click(); }); await flush();
  expect(api.post).toHaveBeenCalledWith("/warehouse/materials/2697/remove-expense-stock", { expense_head_id: 95 });
  expect(onDone).toHaveBeenCalledWith("hata diya");
});

test("fail ho to wajah dikhe, dialog khula rahe", async () => {
  api.post.mockResolvedValue({ success: false, message: "Ye stock ab sirf expense se nahi bana" });
  await act(async () => { btn(/expense tha/).click(); }); await flush();
  expect(api.post).toHaveBeenCalledWith("/warehouse/materials/2697/remove-expense-stock", {});
  expect(box.querySelector('[role="alert"]').textContent).toContain("sirf expense se nahi");
  expect(onDone).not.toHaveBeenCalled();
});

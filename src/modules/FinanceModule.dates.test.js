// Fin Activity ka tareekh filter (3 Dec 2026, Ratna Khanij: "date filter not working on
// fin activity") — box server tak date_from / date_to bhejte hain, Clear dono hatata hai.
import { act } from "react";
import { createRoot } from "react-dom/client";
import FinanceModule from "./FinanceModule";
import api from "../config/api";
import { t, loadFullPack } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "Admin" }),
    getWarehouseId: () => null, setWarehouseId: () => {} };
});
jest.mock("../utils/perms", () => ({ ...jest.requireActual("../utils/perms"), can: () => true, canAny: () => true, canEntry: () => true, currentUser: () => ({ id: 1, role: "admin" }) }));

window.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async (n = 8) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const listUrls = () => api.get.mock.calls.map((c) => String(c[0])).filter((u) => u.startsWith("/finance/transactions?") && u.includes("limit=100"));
const setDate = async (id, v) => {
  const el = host.querySelector(`[data-testid="${id}"]`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
};

beforeAll(() => loadFullPack());
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("se / tak list par lagte hain, Clear se hat jaate hain", async () => {
  api.get.mockImplementation(async (url) => (String(url).startsWith("/finance/transactions?")
    ? { success: true, data: [], total: 0, dir_in: 0, dir_out: 0 } : { success: true, data: [] }));
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<FinanceModule />); });
  await flush();
  if (!host.querySelector('[data-testid="txn-from"]')) {
    const tab = [...host.querySelectorAll("button,div")].filter((b) => /^Fin Activity/.test(b.textContent.trim())).pop();
    await act(async () => { tab.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    await flush();
  }
  expect(listUrls().every((u) => !u.includes("date_"))).toBe(true);
  await setDate("txn-from", "2026-11-01");
  expect(listUrls().pop()).toContain("date_from=2026-11-01");
  expect(listUrls().pop()).not.toContain("date_to");
  await setDate("txn-to", "2026-11-30");
  expect(listUrls().pop()).toContain("date_from=2026-11-01&date_to=2026-11-30");
  const clear = [...host.querySelector('[data-testid="txn-to"]').parentElement.querySelectorAll("button")].find((b) => b.textContent === t("common.clear"));
  await act(async () => { clear.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  await flush();
  expect(listUrls().pop()).not.toContain("date_");
});

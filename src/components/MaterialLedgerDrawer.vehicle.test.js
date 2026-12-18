// TASK-32 (19 Dec 2026, RKU): Material ledger drawer — GRN line par "🚚 gadi", aur khoj gadi
// no. se mili ho (vehQ) to sirf us gadi ki GRN; "Show all" se poori, phir "Only vehicle".
import { act } from "react";
import { createRoot } from "react-dom/client";
import MaterialLedgerDrawer from "./MaterialLedgerDrawer";
import { loadFullPack } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn(() => Promise.resolve({ success: true, data: [] }));
  api.get = jest.fn(() => Promise.resolve({ success: true, data: [] }));
  api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api };
});
jest.mock("../utils/perms", () => ({ ...jest.requireActual("../utils/perms"), can: () => true, canAny: () => true, canEntry: () => true, currentUser: () => ({ id: 1, role: "admin" }) }));

global.IS_REACT_ACT_ENVIRONMENT = true;
const MAT = { material_name: "Cement", unit: "Bag", total_received: 100, total_used: 0, balance: 100, usage: [], receipts: [
  { grn_id: 1, grn_number: "GRN-1", vendor_name: "Ram Traders", challan_no: "RT-1", vehicle_no: "CG04HT7443", qty: 50, received_date: "2026-12-10" },
  { grn_id: 2, grn_number: "GRN-2", vendor_name: "Ram Traders", challan_no: "RT-2", vehicle_no: "CG 07 AB 1234", qty: 30, received_date: "2026-12-11" },
  { grn_id: 3, grn_number: "GRN-3", vendor_name: "Ram Traders", challan_no: "RT-3", vehicle_no: null, qty: 20, received_date: "2026-12-12" },
] };
let root, box;
beforeAll(() => loadFullPack());
afterEach(async () => { await act(async () => { root.unmount(); }); box.remove(); });
const mount = async (props) => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<MaterialLedgerDrawer material={MAT} projectId={116} onClose={() => {}} {...props}/>); });
  await act(async () => {});
};
const refs = () => ["GRN-1", "GRN-2", "GRN-3"].filter((r) => document.body.textContent.includes(r));

test("bina khoj: teeno GRN, gadi wali line par 🚚", async () => {
  await mount({});
  expect(refs()).toEqual(["GRN-1", "GRN-2", "GRN-3"]);
  expect(document.body.textContent).toContain("Challan RT-1 · 🚚 CG04HT7443");
  expect(document.querySelector('[data-testid="ledger-veh-filter"]')).toBeNull();
});

test("gadi se khoj: sirf us gadi ki GRN, Show all / Only vehicle", async () => {
  await mount({ vehQ: "CG07" });
  expect(refs()).toEqual(["GRN-2"]);
  const bar = document.querySelector('[data-testid="ledger-veh-filter"]');
  expect(bar.textContent).toContain("CG07");
  await act(async () => { bar.querySelector("button").click(); });
  expect(refs()).toEqual(["GRN-1", "GRN-2", "GRN-3"]);
  await act(async () => { document.querySelector('[data-testid="ledger-veh-filter"] button').click(); });
  expect(refs()).toEqual(["GRN-2"]);
});

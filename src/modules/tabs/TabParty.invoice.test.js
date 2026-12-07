// Project → Party tab: client ki invoice bhi khaate me (8 Dec 2026, Prafull: "invoice party ke ledger me
// nahi dikh raha … full proof banao"). Pehle ye tab sirf Finance ki entries se banta tha — jis client ko
// Estimate se bill kata uska project-khaata sirf receipt dikhata tha ("Advance Received").
//  • GET /finance/projects/:id/invoice-rows ki invoice + seedha payment party ke khaate me
//  • jis party ki sirf invoice hai (koi Finance entry nahi) wo bhi list me
//  • row dabao → drawer ko wahi row (source_kind customer_invoice) — wahan se asli invoice khulti hai
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import TabParty from "./TabParty";
import { loadFullPack, setLang } from "../../i18n";

// CRA resetMocks ki wajah se plain function (jest.fn ka implementation ud jaata hai)
let mockReply = {};
jest.mock("../../config/api", () => {
  const ok = () => Promise.resolve({ success: true, data: [] });
  const api = () => ok();
  api.get = (url) => Promise.resolve(mockReply[url] || { success: false, _status: 404 });
  api.post = ok; api.patch = ok; api.del = ok; api.put = ok;
  return { __esModule: true, default: api };
});
jest.mock("../FinanceModule", () => ({ CreateTransactionModal: () => null }));
jest.mock("../../components/PickSelect", () => ({ __esModule: true, default: () => null }));
jest.mock("../../components/TransactionDetailDrawer", () => ({
  __esModule: true,
  default: ({ txn }) => (txn ? <div data-testid="drawer-stub" data-kind={txn.source_kind || ""} data-ref={String(txn.ref_id || txn.id)} /> : null),
}));
jest.mock("../../utils/partyCategories", () => ({
  loadPartyCategories: () => Promise.resolve({ ok: false, list: [] }), partyCategoryKeys: () => [], catLabel: (k) => k,
}));
jest.mock("../../utils/perms", () => ({ can: () => true, canAny: () => true }));

global.IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });

let root, box;
const mount = async () => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  await act(async () => { root.render(<TabParty projectId={31} projectName="Rahul Patel" />); });
  for (let i = 0; i < 4; i++) await act(async () => {});
};
afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  if (box) box.remove();
  root = box = null;
});
const pick = async (name) => {
  const el = [...document.querySelectorAll("span")].find((s) => s.textContent === name);
  await act(async () => { el.parentElement.parentElement.click(); });
};
const rows = () => [...document.querySelectorAll("div")].filter((d) => d.style && d.style.cursor === "pointer" && /Sales Invoice|Receipt|Material Purchase/.test(d.textContent) && d.children.length === 7);

const PARTIES = [
  { id: 5109, name: "RAHUL PATEL", type: "Customer" },
  { id: 77, name: "Sharma Traders", type: "Material Supplier" },
  { id: 88, name: "Naya Client", type: "Client" },
];
const TXNS = [
  { id: 900, type: "receipt", amount: 300000, date: "2026-11-20T00:00:00.000Z", party_id: 5109, status: "paid", is_active: 1, project_name: "Rahul Patel" },
  { id: 901, type: "material_purchase", amount: 50000, date: "2026-11-21T00:00:00.000Z", party_id: 77, status: "unpaid", is_active: 1, project_name: "Rahul Patel" },
];
const DOCS = [
  { id: "inv_243", ref_id: 243, party_id: 5109, type: "sales_invoice", amount: 1666238, date: "2026-12-07T00:00:00.000Z", status: "unpaid", source_kind: "customer_invoice", invoice_no: "INV/26-27/004", note: "", project_name: "Rahul Patel" },
  { id: "inv_242", ref_id: 242, party_id: 5109, type: "sales_invoice", amount: 63000, date: "2026-12-07T00:00:00.000Z", status: "partial", source_kind: "customer_invoice", invoice_no: "MINV/26-27/001", note: "lintel", project_name: "Rahul Patel" },
  { id: "pay_9", ref_id: 9, party_id: 5109, type: "receipt", amount: 13000, date: "2026-12-08T00:00:00.000Z", status: "paid", source_kind: "customer_payment", invoice_id: 242, invoice_no: "MINV/26-27/001", note: "", project_name: "Rahul Patel" },
  { id: "inv_250", ref_id: 250, party_id: 88, type: "sales_invoice", amount: 20000, date: "2026-12-05T00:00:00.000Z", status: "unpaid", source_kind: "customer_invoice", invoice_no: "INV/26-27/009", note: "", project_name: "Rahul Patel" },
];
const reply = (docs) => {
  mockReply = {
    "/finance/parties": { success: true, data: PARTIES },
    "/finance/transactions?project_id=31&limit=2000": { success: true, data: TXNS },
    "/finance/accounts": { success: true, data: [] },
    "/projects": { success: true, data: [{ id: 31, name: "Rahul Patel" }] },
  };
  if (docs) mockReply["/finance/projects/31/invoice-rows"] = { success: true, data: docs };
};

test("client ke khaate me invoice + seedha payment: 4 line, kram tareekh se, invoice number Note me; sirf-invoice wali party bhi list me", async () => {
  reply(DOCS);
  await mount();
  const txt = document.body.textContent;
  expect(txt).toContain("RAHUL PATEL");
  expect(txt).toContain("Naya Client");                       // koi Finance entry nahi, sirf invoice
  await pick("RAHUL PATEL");
  const r = rows();
  expect(r.length).toBe(4);
  expect(r[0].textContent).toContain("Receipt");               // 20 Nov
  expect(r[1].textContent).toContain("MINV/26-27/001 · lintel"); // 7 Dec — inv_242 phir inv_243
  expect(r[2].textContent).toContain("INV/26-27/004");
  expect(r[3].textContent).toContain("MINV/26-27/001");         // 8 Dec — seedha payment
  // 16,66,238 + 63,000 − 3,00,000 − 13,000 = 14,16,238 → party hume degi (Dr)
  expect(r[3].lastChild.textContent).toMatch(/Dr$/);
  expect(r[0].lastChild.textContent).toMatch(/Cr$/);           // invoice se pehle sirf receipt = Cr
  expect(document.body.textContent).not.toMatch(/(party|finance|common)\.[a-z_]+/);
});

test("invoice ki line dabao → drawer ko wahi invoice row (customer_invoice, id 243)", async () => {
  reply(DOCS);
  await mount();
  await pick("RAHUL PATEL");
  await act(async () => { rows()[2].click(); });
  const d = document.querySelector('[data-testid="drawer-stub"]');
  expect(d.getAttribute("data-kind")).toBe("customer_invoice");
  expect(d.getAttribute("data-ref")).toBe("243");
});

test("purana server (invoice-rows 404) → tab pehle jaisa chale: sirf Finance ki entries", async () => {
  reply(null);
  await mount();
  expect(document.body.textContent).not.toContain("Naya Client");
  await pick("RAHUL PATEL");
  expect(rows().length).toBe(1);
});

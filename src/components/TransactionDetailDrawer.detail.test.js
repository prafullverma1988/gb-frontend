// Ledger ki row dabao → poora byora (7 Dec 2026, Prafull: "invoice … click pe invoice detail khulna chahiye aur
// vendor aur subcon ke bills detail bhi click pe nahi dikh rahe — full proof banao").
//  • client invoice ki row (sourceKind customer_invoice) → asli invoice: lines, net, aaya / baaki, PDF
//  • bill ki row → GET /finance/transactions/:id/detail se lines (row me na hon to), bill ki photo, GRN, subcon RA bill
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import TransactionDetailDrawer from "./TransactionDetailDrawer";
import { loadFullPack, setLang } from "../i18n";

// url → jawab; CRA resetMocks ki wajah se plain function (jest.fn ka implementation ud jaata hai)
const mockGets = [];
let mockReply = {};
jest.mock("../config/api", () => {
  const ok = () => Promise.resolve({ success: true, data: {} });
  const api = () => ok();
  api.get = (url) => { mockGets.push(url); const r = mockReply[url]; return Promise.resolve(r || { success: true, data: {} }); };
  api.post = ok; api.patch = ok; api.del = ok; api.put = ok;
  return { __esModule: true, default: api };
});
jest.mock("./ActivityLog", () => ({ __esModule: true, default: () => null }));
jest.mock("./PickSelect", () => ({ __esModule: true, default: () => null }));
jest.mock("../utils/backNav", () => ({ BackClose: () => null }));
jest.mock("../utils/perms", () => ({ can: () => true, canAny: () => true, canEntry: () => true }));

global.IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });

let root, box;
const mount = async (txn, extra = {}) => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  await act(async () => { root.render(<TransactionDetailDrawer txn={txn} onClose={() => {}} onChanged={() => {}} {...extra} />); });
  for (let i = 0; i < 4; i++) await act(async () => {});
};
beforeEach(() => { mockGets.length = 0; mockReply = {}; });
afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  if (box) box.remove();
  root = box = null;
});
const $ = (s) => document.querySelector(s);
const noKeys = () => expect(document.body.textContent).not.toMatch(/(inv_detail|transaction_detail|estimate)\.[a-z_]+/);

// Party ledger ki invoice row (FinanceModule.loadPartyLedger ka mapping)
const INV_ROW = { id: "inv_242", refId: 242, sourceKind: "customer_invoice", invoiceNo: "MINV/26-27/001", amount: 63000, status: "unpaid",
  txnType: "sales_invoice", type: "Sales Invoice", date: "07 Dec 26", dateRaw: "2026-12-07", party: "RAHUL PATEL", items: [] };
const INV = { id: 242, invoice_no: "MINV/26-27/001", invoice_date: "2026-12-07", status: "Submitted", source: "manual", project_name: "Rahul Patel",
  customer_name: "rahul patel", created_by_name: "prafull verma", estimate_no: null, gross_amount: 63000, retention_pct: 0, retention_amt: 0,
  tds_pct: 0, tds_amt: 0, tax_pct: 0, tax_amt: 0, net_receivable: 63000,
  items: [{ clean_description: "9 inch lintel beam extra", qty: 180, unit: "Rft", rate: 350, this_invoice_amount: 63000 }],
  payments: [{ id: 1, payment_date: "2026-12-08", payment_mode: "Bank", amount_received: 13000 }] };

test("client invoice ki row → asli invoice: line (180 Rft · ₹350 · ₹63,000), Net, aaya ₹13,000 / baaki ₹50,000; PDF button", async () => {
  mockReply["/customer-estimates/invoices/242"] = { success: true, data: INV };
  const dl = [];
  await mount(INV_ROW, { onDownloadInvoice: (x) => dl.push(x.refId) });
  expect(mockGets).toContain("/customer-estimates/invoices/242");
  expect(mockGets.some((u) => /\/finance\/transactions\//.test(u))).toBe(false);          // "inv_242" Finance ki entry nahi
  const d = $('[data-testid="cust-inv-drawer"]');
  expect(d.textContent).toContain("MINV/26-27/001");
  expect(d.textContent).toContain("Manual Invoice");
  const line = $('[data-inv-line="0"]').textContent;
  expect(line).toContain("9 inch lintel beam extra");
  expect(line).toContain("180 Rft");
  expect(line).toContain("₹350");
  expect(line).toContain("₹63,000");
  const net = $('[data-testid="inv-detail-net"]').textContent;
  expect(net).toContain("₹13,000");
  expect(net).toContain("₹50,000");
  noKeys();
  await act(async () => { $('[data-testid="cust-inv-pdf"]').click(); });
  expect(dl).toEqual([242]);
});

test("invoice hat chuki ho (404) → saaf sandesh, drawer girta nahi", async () => {
  mockReply["/customer-estimates/invoices/242"] = { success: false, _status: 404, message: "x" };
  await mount(INV_ROW);
  expect($('[data-testid="cust-inv-missing"]').textContent).toContain("Ye invoice ab nahi mili");
  expect($('[data-testid="inv-detail-body"]')).toBeNull();
});

// Vendor ka bill — ledger ki row me lines / photo nahi aate
const BILL_ROW = { id: 89740, dateRaw: "2026-12-07", date: "07 Dec 26", note: "", sub: "", project: "Rahul Patel", amount: 23000, status: "unpaid",
  txnType: "material_purchase", type: "Material Purchase", party: "Verma Traders", party_display: "Verma Traders", items: null };
const DETAIL = { id: 89740, type: "material_purchase", bill_no: "B-77", challan_no: "CH-12", created_by_name: "Priya",
  items: [{ item_name: "Cement OPC", name: "Cement OPC", qty: 50, unit: "Bag", rate: 400, amount: 20000 }, { item_name: "Sand", name: "Sand", qty: 10, unit: "CFT", rate: 300, amount: 3000 }],
  photos: ["https://x.test/p1.jpg", "https://x.test/bill.pdf"],
  grn: { id: 9, grn_number: "GRN-0042", received_date: "2026-12-07", challan_no: "CH-12", vehicle_no: "CG04 AB 1234", cancelled: false,
    lines: [{ description: "Cement OPC", qty: 50, unit: "Bag", rate: 400, amount: 20000 }], photos: ["https://x.test/g1.jpg"] },
  subcon_bill: null };

test("vendor bill ki row → server se lines, Bill no. / Challan, bill ki photo (2), GRN (number, gaadi, line, photo)", async () => {
  mockReply["/finance/transactions/89740/detail"] = { success: true, data: DETAIL };
  await mount(BILL_ROW);
  expect(mockGets).toContain("/finance/transactions/89740/detail");
  const lines = $('[data-testid="txn-lines"]').textContent;
  expect(lines).toContain("Cement OPC");
  expect(lines).toContain("Sand");
  const body = document.body.textContent;
  expect(body).toContain("Bill no.");
  expect(body).toContain("B-77");
  expect(body).toContain("Kisne banaya");
  expect(body).toContain("Bill ki photo (2)");
  expect($('[data-testid="txn-photos"]').querySelectorAll("a").length).toBe(2);
  expect($('[data-testid="txn-photos"]').querySelectorAll("img").length).toBe(1);          // PDF = link, photo nahi
  const g = $('[data-testid="txn-grn"]').textContent;
  expect(g).toContain("GRN GRN-0042");
  expect(g).toContain("Gaadi CG04 AB 1234");
  expect($('[data-testid="txn-grn-lines"]').textContent).toContain("50 Bag");
  expect($('[data-testid="txn-grn-photos"]').querySelectorAll("img").length).toBe(1);
  expect($('[data-testid="txn-subcon-bill"]')).toBeNull();
  noKeys();
});

test("subcon bill ki row → RA bill: line, katauti (retention / TDS / material), Net dena", async () => {
  mockReply["/finance/transactions/89741/detail"] = { success: true, data: { id: 89741, type: "subcon_expense", items: [], photos: [], grn: null,
    subcon_bill: { id: 126, bill_no: "RA-3", bill_date: "2026-12-07", status: "Approved", gross: 40000, retention: 2000, tds: 400, material: 1600, other: 0, net: 36000,
      lines: [{ description: "Brick work", qty: 200, unit: "Sqft", rate: 200, amount: 40000 }] } } };
  await mount({ ...BILL_ROW, id: 89741, txnType: "subcon_expense", type: "Sub-Con Expense", amount: 36000, party: "Hemu contractor", party_display: "Hemu contractor" });
  const b = $('[data-testid="txn-subcon-bill"]').textContent;
  expect(b).toContain("Subcon bill RA-3");
  expect($('[data-testid="txn-subcon-lines"]').textContent).toContain("Brick work");
  expect($('[data-testid="txn-subcon-lines"]').textContent).toContain("200 Sqft");
  expect(b).toContain("Retention");
  expect(b).toContain("Material / diesel ki katauti");
  expect(b).not.toContain("Doosri katauti");                                               // 0 wali katauti nahi
  expect(b).toContain("Net dena");
  expect(b).toContain("36,000");
  expect($('[data-testid="txn-lines"]')).toBeNull();                                        // Finance ki line nahi thi
  noKeys();
});

test("row me lines pehle se hon to wahi (server ki nahi); byora na aaye to bhi drawer chale", async () => {
  mockReply["/finance/transactions/89740/detail"] = { success: false, message: "x" };
  await mount({ ...BILL_ROW, items: [{ item_name: "TMT 12mm", qty: 2, unit: "Ton", rate: 55000, amount: 110000 }] });
  expect($('[data-testid="txn-lines"]').textContent).toContain("TMT 12mm");
  expect($('[data-testid="txn-photos"]')).toBeNull();
  expect(document.body.textContent).toContain("Verma Traders");
});

// Project → Party tab seedhi API wali row deta hai (source_kind / ref_id), Finance camelCase
test("API wali invoice row (source_kind / ref_id — project ka Party tab) → wahi invoice drawer", async () => {
  mockReply["/customer-estimates/invoices/242"] = { success: true, data: INV };
  await mount({ id: "inv_242", ref_id: 242, source_kind: "customer_invoice", type: "sales_invoice", amount: 63000, invoice_no: "MINV/26-27/001" });
  expect(mockGets).toContain("/customer-estimates/invoices/242");
  expect($('[data-testid="cust-inv-drawer"]').textContent).toContain("MINV/26-27/001");
  expect($('[data-testid="cust-inv-pdf"]')).toBeNull();          // tab PDF ka handler nahi deta
});

test("Estimate se seedha liya payment (pay_…) → uski invoice khule; PDF usi invoice ka, Share nahi", async () => {
  mockReply["/customer-estimates/invoices/242"] = { success: true, data: INV };
  const dl = [], sh = [];
  await mount({ id: "pay_9", refId: 9, sourceKind: "customer_payment", invoiceId: 242, invoiceNo: "MINV/26-27/001", amount: 13000, txnType: "receipt" },
    { onDownloadInvoice: (x) => dl.push(x.refId), onShareInvoice: (x) => sh.push(x) });
  expect(mockGets).toContain("/customer-estimates/invoices/242");
  expect(mockGets.some((u) => /\/finance\/transactions\//.test(u))).toBe(false);
  expect($('[data-testid="inv-detail-net"]').textContent).toContain("₹13,000");
  expect($('[data-testid="cust-inv-share"]')).toBeNull();
  await act(async () => { $('[data-testid="cust-inv-pdf"]').click(); });
  expect(dl).toEqual([242]);                                      // payment ki id (9) nahi
});

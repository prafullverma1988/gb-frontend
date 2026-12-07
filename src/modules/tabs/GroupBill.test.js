// Group-wise bill (24 Nov 2026) — sab invoice jod kar har kaam ka haal + kis invoice me; PDF / Excel
import { act } from "react";
import { createRoot } from "react-dom/client";
import api from "../../config/api";
import { loadFullPack, setLang } from "../../i18n";
import GroupBillModal, { groupBillCsvRows, gbQuery, withExtra } from "./GroupBill";
import { chaluCsvRows } from "./ChaluBill";

jest.mock("../../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "http://x", getToken: () => "tok" };
});
global.IS_REACT_ACT_ENVIRONMENT = true;
let root, box;
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => {}); };
const mount = async (el) => { box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box); await act(async () => { root.render(el); }); await flush(); };
afterEach(() => { if (root) act(() => root.unmount()); if (box) box.remove(); root = null; box = null; });
beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
const $ = (s) => document.querySelector(s);
const noKeys = () => expect(document.body.textContent).not.toMatch(/(group_bill|chalu_bill)\.[a-z_]+/);

const INV = (id, no, date, gross, status = "Submitted", included = true) => ({ id, invoice_no: no, invoice_date: date, status, gross, net: gross, received: 0, included });
const GB = (incl) => ({
  estimate: { id: 74, estimate_no: "EST-1" }, bill_date: "2026-11-24",
  invoices: [INV(3, "INV/26-27/003", "2026-11-24", 659250, "Submitted", incl.includes(3)), INV(7, "AINV/26-27/007", "2026-11-24", 371505, "Submitted", incl.includes(7))],
  groups: [{ key: "GF¦Ground Floor", title: "GF · Ground Floor", qty: 1465, unit: "sq.ft.", rate: 1500, amount: 2197500, done_amt: 1098750, billed_amt: 659250,
    unbilled_done: 439500, remaining: 1098750, sthiti: "Slab level chal raha 85%",
    stages: [
      { item_id: 1, name: "Plinth", pct: 20, amount: 439500, done_amt: 439500, billed_amt: 439500, opening_amt: 0, status: "billed", status_label: "Bill bana",
        invoices: [{ invoice_id: 3, invoice_no: "INV/26-27/003", invoice_date: "2026-11-24", amount: 439500 }] },
      { item_id: 2, name: "Slab level", pct: 5, amount: 109875, done_amt: 0, billed_amt: 0, opening_amt: 0, status: "prog", status_label: "Chal raha 85%", invoices: [] }] }],
  extras: [],
  totals: { contract: 4956900, done: 1098750, billed: 659250, unbilled_done: 439500, received: 0, net_due: 1030755, remaining: 3858150, all_included: incl.length === 2, included_count: incl.length },
});

test("Group bill: har kaam ka card — area × rate, stage ka haal, kis invoice me; invoice tick hatao → dobara (sirf bachi invoice)", async () => {
  api.get.mockImplementation(async (url) => ({ success: true, data: /invoice_ids=7$/.test(url) ? GB([7]) : GB([3, 7]) }));
  await mount(<GroupBillModal estimateId={74} onClose={() => {}} />);
  expect(api.get.mock.calls[0][0]).toBe("/customer-estimates/74/group-bill");
  const g = $('[data-gb-group="GF¦Ground Floor"]');
  expect(g.textContent).toContain("1,465 sq.ft. × ₹1,500 = ₹21,97,500");
  expect($('[data-gb-stage="1"]').textContent).toContain("Bill bana");
  expect($('[data-gb-stage="1"]').textContent).toContain("INV/26-27/003");
  expect($('[data-gb-stage="2"]').textContent).toContain("Chal raha 85%");
  expect(g.textContent).toContain("Kaam hua, bill baaki ₹4,39,500");
  expect($('[data-testid="gb-summary"]').textContent).toContain("Baaki dena₹10,30,755");
  noKeys();
  await act(async () => { $('[data-gb-inv="3"] input').click(); });
  await flush();
  expect(api.get.mock.calls[api.get.mock.calls.length - 1][0]).toBe("/customer-estimates/74/group-bill?invoice_ids=7");
  expect($('[data-testid="gb-summary"]').textContent).not.toContain("Baaki dena₹");
  expect($('[data-testid="gb-summary"]').textContent).toContain("Aaya / Baaki dena tab dikhta hai");
});

test("Excel rows (group bill) + query; Chalu Bill Excel me Bill hua + invoice", () => {
  const rows = groupBillCsvRows(GB([3, 7]));
  expect(rows[0]).toEqual(["Kaam", "Area / Qty", "Unit", "Rate (₹)", "Stage", "%", "Rakam", "Haal", "Kaam hua ₹", "Bill hua ₹", "Kis invoice me"]);
  expect(rows[1]).toEqual(["GF · Ground Floor", 1465, "sq.ft.", 1500, "Plinth", 20, 439500, "Bill bana", 439500, 439500, "INV/26-27/003 (24 Nov 26) 439500"]);
  expect(rows.some((r) => r[9] === "Baaki dena" && r[10] === 1030755)).toBe(true);
  expect(gbQuery(null)).toBe("");
  expect(gbQuery({ ids: [] })).toBe("?invoice_ids=0");
  expect(gbQuery({ upto: "2026-11-20" })).toBe("?upto=2026-11-20");
  const cr = chaluCsvRows({ rows: [{ key: "k", section: "GF", category: "GF", name: "Ground Floor", qty: 1465, unit: "sq.ft.", rate: 1500, amount: 2197500, done_amt: 1098750,
    billed_amt: 659250, inv_nos: ["INV/26-27/003"], sthiti: "Slab level chal raha 85%", split: false, parts: [] }], extras: [], totals: { grand: 2197500, done: 1098750 } });
  expect(cr[0][8]).toBe("Bill hua ₹");
  expect(cr[1].slice(7, 10)).toEqual([1098750, 659250, "INV/26-27/003"]);
});

// Working advance (7 Dec 2026, Prafull): estimate par ek baar, har bill me wahi; Ab dena = Baaki dena + advance
const GBW = (wa) => { const g = GB([3, 7]); g.totals = { ...g.totals, working_advance: wa, pay_now: Math.max(0, g.totals.net_due + wa) }; return g; };

test("Working advance: KUL me rakam + 'Ab dena hai (advance ke saath)'; ✎ se badlo → PUT, dobara load", async () => {
  let wa = 200000;
  api.get.mockImplementation(async () => ({ success: true, data: GBW(wa) }));
  api.put.mockImplementation(async (url, body) => { wa = Number(String(body.amount).replace(/,/g, "")); return { success: true, data: { working_advance: wa } }; });
  await mount(<GroupBillModal estimateId={74} canEdit onClose={() => {}} />);
  const sum = () => $('[data-testid="gb-summary"]').textContent;
  expect($('[data-testid="gb-wa-amt"]').textContent).toBe("₹2,00,000");
  expect($('[data-testid="gb-pay-now"]').textContent).toBe("Ab dena hai (advance ke saath)₹12,30,755");     // 10,30,755 + 2,00,000
  expect(sum()).toContain("Har bill me yahi rehta hai");
  noKeys();
  await act(async () => { $('[data-testid="gb-wa-edit"]').click(); });
  const inp = $('[data-testid="gb-wa-input"]');
  expect(inp.value).toBe("200000");                                                                     // pichhli rakam bhari hui
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(inp, "2,50,000"); inp.dispatchEvent(new Event("input", { bubbles: true })); });
  await act(async () => { $('[data-testid="gb-wa-save"]').click(); });
  await flush();
  expect(api.put).toHaveBeenCalledWith("/customer-estimates/74/working-advance", { amount: "2,50,000" });
  expect($('[data-testid="gb-wa-input"]')).toBeNull();
  expect($('[data-testid="gb-pay-now"]').textContent).toBe("Ab dena hai (advance ke saath)₹12,80,755");
  const rows = groupBillCsvRows(GBW(250000));
  expect(rows.some((r) => r[9] === "Working advance" && r[10] === 250000)).toBe(true);
  expect(rows.some((r) => r[9] === "Ab dena hai (advance ke saath)" && r[10] === 1280755)).toBe(true);
});

test("Working advance: na likha ho → EDIT wale ko '+ Likho', bina EDIT ko kuch nahi; Ab dena ki line nahi", async () => {
  api.get.mockImplementation(async () => ({ success: true, data: GBW(0) }));
  await mount(<GroupBillModal estimateId={74} canEdit onClose={() => {}} />);
  expect($('[data-testid="gb-wa-edit"]').textContent).toBe("+ Likho");
  expect($('[data-testid="gb-pay-now"]')).toBeNull();
  act(() => root.unmount()); box.remove(); root = null;
  await mount(<GroupBillModal estimateId={74} onClose={() => {}} />);
  expect($('[data-testid="gb-wa"]')).toBeNull();
  expect(groupBillCsvRows(GBW(0)).some((r) => r[9] === "Working advance")).toBe(false);
});

// Alag bill (7 Dec 2026, Prafull): estimate ke bahar wala manual bill — tick karo to group bill me jud jaaye
const GBX = (xIncl) => {
  const g = GB([3, 7]);
  g.extra_invoices = [{ id: 51, invoice_no: "MINV/26-27/001", invoice_date: "2026-12-06", status: "Submitted", gross: 63000, net: 63000, received: 0, included: xIncl }];
  g.extra_bills = xIncl ? [{ ...g.extra_invoices[0], lines: [{ description: "9 inch lintel beam extra", unit: "Rft", qty: 180, rate: 350, amount: 63000 }] }] : [];
  if (xIncl) g.totals = { ...g.totals, extra_bills: 63000, extra_bills_gross: 63000, extra_bills_count: 1, net_due: g.totals.net_due + 63000 };
  return g;
};

test("Alag bill: chip pehle bina tick; tick → extra_ids, apna hissa (line) + KUL 'Alag bill'; invoice tick badlo to bhi bacha rahe", async () => {
  api.get.mockImplementation(async (url) => ({ success: true, data: GBX(/extra_ids=51/.test(url)) }));
  await mount(<GroupBillModal estimateId={74} onClose={() => {}} />);
  expect($('[data-gb-xinv="51"]').textContent).toContain("MINV/26-27/001");
  expect($('[data-gb-xinv="51"] input').checked).toBe(false);
  expect($("[data-gb-xbills]")).toBeNull();
  expect($('[data-testid="gb-xb-total"]')).toBeNull();
  await act(async () => { $('[data-gb-xinv="51"] input').click(); });
  await flush();
  expect(api.get.mock.calls[api.get.mock.calls.length - 1][0]).toBe("/customer-estimates/74/group-bill?extra_ids=51");
  const sec = $("[data-gb-xbills]").textContent;
  expect(sec).toContain("Alag bill (estimate ke bahar)");
  expect(sec).toContain("9 inch lintel beam extra");
  expect(sec).toContain("180 Rft");
  expect(sec).toContain("₹350");
  expect($('[data-testid="gb-xb-total"]').textContent).toBe("Alag bill₹63,000");
  expect($('[data-testid="gb-summary"]').textContent).toContain("Baaki dena₹10,93,755");      // 10,30,755 + 63,000
  noKeys();
  // invoice ki tick hatao → alag bill ki tick bachi rahe
  await act(async () => { $('[data-gb-inv="3"] input').click(); });
  await flush();
  expect(api.get.mock.calls[api.get.mock.calls.length - 1][0]).toBe("/customer-estimates/74/group-bill?invoice_ids=7&extra_ids=51");
  const rows = groupBillCsvRows(GBX(true));
  expect(rows.some((r) => r[0] === "Alag bill (estimate ke bahar)" && r[4] === "9 inch lintel beam extra" && r[6] === 63000 && r[10] === "MINV/26-27/001 (06 Dec 26)")).toBe(true);
  expect(rows.some((r) => r[9] === "Alag bill" && r[10] === 63000)).toBe(true);
});

test("gbQuery / withExtra: extra bacha rahe, khaali ho to default", () => {
  expect(gbQuery({ extra: [51, 52] })).toBe("?extra_ids=51%2C52");
  expect(gbQuery({ upto: "2026-12-01", extra: [51] })).toBe("?upto=2026-12-01&extra_ids=51");
  expect(withExtra(null, [])).toBeNull();
  expect(withExtra({ ids: [3] }, [])).toEqual({ ids: [3] });
  expect(withExtra(null, [51])).toEqual({ extra: [51] });
});

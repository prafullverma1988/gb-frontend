// Thekedar ka TDS + ek din me cash ki limit (4 Dec 2026) — sujhaav, dono report, tab, notification ka link
import { createRoot } from "react-dom/client";
import { act } from "react";
import api from "../../config/api";
import { t, setLang, loadFullPack } from "../../i18n";
import PayWatchHint, { payWatchLines } from "../../components/PayWatchHint";
import { resetTaxPrefs, taxPrefs } from "../../utils/taxPrefs";
import TdsReport from "./TdsReport";
import CashLimitReport from "./CashLimitReport";
import ReportsModule from "../ReportsModule";

jest.mock("../../config/api", () => { const f = jest.fn(); f.get = jest.fn(); f.put = jest.fn(); f.del = jest.fn(); f.post = jest.fn(); return { __esModule: true, default: f, getUser: () => ({ id: 1, role: "admin" }), getToken: () => "x" }; });
let mockCan = () => true;
jest.mock("../../utils/perms", () => ({ can: (m, a) => mockCan(m, a), canAny: (m, a) => mockCan([].concat(m)[0], a), canEntry: () => true, canSeeFinancials: () => false, currentUser: () => ({ id: 1, role: "accountant" }) }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const DUE = { state: "due", crossing: true, before: 73000, after: 113000, limit: 100000, base: 113000, rate: 20, has_pan: false, tds: 22600 };
const TDS = { month: "2026-11", fy: 2026, fy_label: "2026-27", due: "2026-12-07", today: "2026-12-04", deposit: null, no_pan: 1, rules: {},
  rows: [{ party_id: 5, name: "Ramesh", pan: null, rate: 20, base: 113000, tds: 22600, cut: 0, year: 113000, over: true }, { party_id: 6, name: "Suresh", pan: "ABCPK1234F", from_gstin: true, rate: 1, base: 45000, tds: 450, cut: 450, year: 45000 }],
  year: [{ party_id: 5, name: "Ramesh", pan: null, rate: 20, liable: 113000, base: 113000, tds: 22600, cut: 0, left: 0, state: "over" }, { party_id: 7, name: "Paas Wala", pan: null, rate: 20, liable: 85000, base: 0, tds: 0, cut: 0, left: 15000, state: "near" }],
  months: [{ month: "2026-10", parties: 1, base: 1000, tds: 10, cut: 0, due: "2026-11-07", deposit: null }, { month: "2026-11", parties: 2, base: 158000, tds: 23050, cut: 450, due: "2026-12-07", deposit: { amount: 23050, paid_on: "2026-12-04" } }] };
const CASH = { month: "2026-12", total: 26857, parties: 1, limit: 10000, transport_limit: 35000, days: [{ party_id: 9, name: "Anand", date: "2026-12-01", total: 26857, limit: 10000, entries: [{ id: 1, type: "site_expense", amount: 26857, staff_name: "Priya", project_name: "Site A", description: "Cement", by_name: "Priya" }] }] };
let prefs, box, root;
const get = (u) => {
  if (u === "/settings/prefs") return Promise.resolve({ success: true, data: prefs });
  if (u.startsWith("/tax-watch/pay-check")) return Promise.resolve({ success: true, data: { tds: DUE, cash: { before: 6000, total: 46000, limit: 10000 } } });
  if (u.startsWith("/tax-watch/tds/party/")) return Promise.resolve({ success: true, data: { rows: [{ id: 1, date: "2026-11-10", type: "payment", amount: 60000, counted: 60000, due: 113000, note: "baaki" }] } });
  if (u.startsWith("/tax-watch/tds")) return Promise.resolve({ success: true, data: TDS });
  if (u.startsWith("/tax-watch/cash")) return Promise.resolve({ success: true, data: CASH });
  return Promise.resolve({ success: true, data: [] });
};
const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const show = async (el, ms = 0) => { await act(async () => root.render(el)); await tick(ms); };
const calls = (p) => api.get.mock.calls.map((c) => c[0]).filter((u) => u.startsWith(p));
const btn = (text) => [...box.querySelectorAll("button")].find((b) => b.textContent.includes(text));
const type = (input, v) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, v); input.dispatchEvent(new Event("input", { bubbles: true })); });

beforeAll(() => loadFullPack());
beforeEach(() => {
  mockCan = () => true; resetTaxPrefs();
  prefs = [{ key: "tds_alert", value: "on" }, { key: "cash_day_limit", value: "on" }];
  for (const k of ["get", "put", "del"]) api[k].mockReset();
  api.get.mockImplementation(get); api.put.mockResolvedValue({ success: true, data: {} }); api.del.mockResolvedValue({ success: true });
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

describe("payment form ka sujhaav", () => {
  test("switch band → server se poochhta bhi nahi", async () => {
    prefs = [{ key: "tds_alert", value: "off" }];
    await show(<PayWatchHint partyId={5} amount="60000" date="2026-11-10" />, 450);
    expect(calls("/tax-watch")).toEqual([]);
    expect(box.textContent).toBe("");
  });
  test("chalu → TDS aur cash dono, sahi sawaal; party / amount na ho to kuch nahi", async () => {
    await show(<PayWatchHint partyId={5} amount="60000" date="2026-11-10" accountId={3} mop="cash" />, 450);
    expect(calls("/tax-watch")).toEqual(["/tax-watch/pay-check?party_id=5&amount=60000&date=2026-11-10&account_id=3&mop=cash"]);
    expect(box.textContent).toContain("TDS ₹22,600 kaat kar do");
    expect(box.textContent).toContain(t("paywatch.no_pan"));
    expect(box.textContent).toContain("₹46,000");
    await show(<PayWatchHint partyId={undefined} amount="60000" />, 450);
    expect(box.textContent).toBe("");
    await show(<PayWatchHint partyId={5} amount="" />, 450);
    expect(box.textContent).toBe("");
    expect(calls("/tax-watch")).toHaveLength(1);
  });
  test("har haal ka apna text, koi {khaali} nahi", async () => {
    const L = (d) => payWatchLines(d).map((l) => l.text + (l.sub || ""));
    for (const lang of ["en", "hi-Latn", "hi"]) {
      await setLang(lang, { reload: false });
      const all = [{ tds: { ...DUE, state: "near", left: 5 } }, { tds: DUE }, { tds: { ...DUE, crossing: false } }, { tds: { ...DUE, crossing: false, after: 40000 } }, { tds: { ...DUE, state: "billed", has_pan: true } },
        { cash: { total: 11000, limit: 10000 } }, { cash: { limit: 10000 } }].map((d) => L(d).join());
      expect(new Set(all).size).toBe(7);
      for (const s of all) expect(s).not.toMatch(/[{}]|paywatch\.|undefined/);
    }
    await setLang("hi-Latn", { reload: false });
    // pehle ki rakam par TDS ban chuka ho to "poore saal par" nahi kehna; TDS payment se zyada ho to alag line
    expect(L({ tds: { ...DUE, before: 45000, after: 105000, base: 60000, rate: 1, tds: 600, has_pan: true } })).toEqual([expect.stringContaining("₹45,000 pehle hi")]);
    expect(payWatchLines({ tds: DUE }, 20000)[0].sub).toMatch(/agle payment/);
    expect(payWatchLines({ tds: DUE }, 40000)[0].sub).not.toMatch(/agle payment/);
    expect(payWatchLines({ tds: null, cash: null })).toEqual([]);
    expect(payWatchLines(null)).toEqual([]);
  });
  test("server na mile to chup", async () => {
    api.get.mockImplementation((u) => (u.startsWith("/tax-watch") ? Promise.reject(new Error("net")) : get(u)));
    await show(<PayWatchHint partyId={5} amount="60000" />, 450);
    expect(box.textContent).toBe("");
    api.get.mockImplementation(() => Promise.reject(new Error("net"))); resetTaxPrefs();
    expect(await taxPrefs()).toEqual({ tds: false, cash: false, cut: false });
  });
});

describe("Reports", () => {
  test("TDS: mahina, PAN likhna, entry-wise, jama ka nishaan", async () => {
    await show(<TdsReport startMonth="2026-11" />);
    expect(calls("/tax-watch/tds")[0]).toBe("/tax-watch/tds?month=2026-11");
    expect(box.textContent).toContain("₹23,050");
    expect(box.textContent).toContain(t("tdsr.no_pan", { n: 1 }));
    expect(box.textContent).toContain("GSTIN se");
    // PAN
    await act(async () => btn("Likho").click());
    const pan = box.querySelector('input[aria-label="Ramesh ka PAN"]');
    await type(pan, "abcpk1234f");
    api.put.mockResolvedValueOnce({ success: false, message: "PAN galat" });
    await act(async () => btn(t("common.save")).click()); await tick();
    expect(box.textContent).toContain("PAN galat");
    await act(async () => btn(t("common.save")).click()); await tick();
    expect(api.put).toHaveBeenLastCalledWith("/tax-watch/tds/pan/5", { pan: "ABCPK1234F" });
    expect(box.querySelector('input[aria-label="Ramesh ka PAN"]')).toBe(null);
    // entry
    await act(async () => btn("Ramesh").click()); await tick();
    expect(calls("/tax-watch/tds/party/")).toEqual(["/tax-watch/tds/party/5?fy=2026"]);
    expect(box.textContent).toContain("₹1,13,000");
    // jama
    await act(async () => btn("Jama ho gaya").click());
    const amt = box.querySelector('input[type="number"]');
    expect(amt.value).toBe("23050");
    await act(async () => btn(t("common.save")).click()); await tick();
    expect(api.put.mock.calls.at(-1)[0]).toBe("/tax-watch/tds/deposit");
    expect(api.put.mock.calls.at(-1)[1]).toMatchObject({ month: "2026-11", amount: 23050 });
  });
  test("TDS: poora saal — jama, baaki, limit ke paas", async () => {
    await show(<TdsReport startMonth="2026-11" />);
    await act(async () => btn("Poora saal 2026-27").click());
    expect(box.textContent).toContain(t("tdsr.late"));
    expect(box.textContent).toContain("₹15,000 baaki");
    expect(box.textContent).toContain(t("tdsr.s_over"));
  });
  test("sirf dekhne wala: PAN aur jama ke button nahi", async () => {
    mockCan = (m, a) => a === "view";
    await show(<TdsReport startMonth="2026-11" />);
    expect(btn("Likho")).toBe(undefined);
    expect(btn("Jama ho gaya")).toBe(undefined);
    expect(btn(t("common.excel"))).toBe(undefined);
  });
  test("cash: party-din, kholo to entry", async () => {
    await show(<CashLimitReport startMonth="2026-12" />);
    expect(box.textContent).toContain("₹26,857");
    expect(box.textContent).not.toContain("Cement");
    await act(async () => btn("Anand").click());
    expect(box.textContent).toContain("Priya ka wallet · Site A · Cement · Priya ne daali");
  });
  test("tab switch ke hisaab se; notification ka link sahi tab aur mahine par", async () => {
    prefs = [{ key: "tds_alert", value: "on" }];
    await show(<ReportsModule />, 5);
    expect(btn("TDS")).toBeTruthy();
    expect(btn("Cash limit")).toBe(undefined);
    await act(async () => root.render(<ReportsModule openAt={{ tab: "tds", month: "2026-10" }} />)); await tick(5);
    expect(calls("/tax-watch/tds").at(-1)).toBe("/tax-watch/tds?month=2026-10");
    mockCan = (m) => m !== "Finance";
    await act(async () => root.render(<ReportsModule />)); await tick(5);
    expect(btn("TDS")).toBe(undefined);
  });
});

// Asli kata TDS (tds_cut, 8 Dec 2026) — Bakaya → Jama karo (slip → challan darj)
describe("TDS kaatna chalu", () => {
  const PAY = { fy: 2026, fy_label: "2026-27", today: "2026-12-08", tan: null, section: "393(1)",
    months: [{ month: "2026-11", due_date: "2026-12-07", deducted: 1000, deposited: 0, balance: 1000, overdue: true, entries_count: 1 }],
    totals: { deducted: 1000, deposited: 0, balance: 1000, overdue: 1000, entries_count: 1 } };
  const SLIP = { company: { name: "GB", tan: null }, tan_missing: true, challan_form: "ITNS 281", tax_year: "2026-27", fy: 2026, payment_type: "TDS/TCS payable by taxpayer (200)",
    minor_head: "200", section: "393(1)", nature: "Thekedar ko payment", month: "2026-11", due_date: "2026-12-07", overdue: true,
    amount: { tax: 1000, interest: 0, fee: 0, total: 1000 }, entries_count: 1, entry_ids: [41], pan_missing: [],
    annexure: [{ party_id: 5, name: "Ramesh", pan: "ABCPK1234F", base: 100000, tds: 1000, entries: [{ id: 41, date: "2026-11-10", kind: "payment", ref: "TXN-9", base: 100000, rate: 1, tds: 1000 }] }], steps: ["a", "b"] };
  beforeEach(() => {
    prefs = [{ key: "tds_cut", value: "on" }];
    api.get.mockImplementation((u) => {
      if (u.startsWith("/tax-watch/tds/payable")) return Promise.resolve({ success: true, data: PAY });
      if (u.startsWith("/tax-watch/tds/parchi")) return Promise.resolve({ success: true, data: SLIP });
      if (u === "/finance/accounts") return Promise.resolve({ success: true, data: [{ id: 3, name: "HDFC", type: "bank" }, { id: 4, name: "Petty", type: "cash" }] });
      return get(u);
    });
    api.post.mockReset();
  });
  test("Bakaya, Jama karo: slip, phir challan darj; bank kam ho to puchh kar force", async () => {
    await show(<TdsReport startMonth="2026-11" cut />);
    expect(calls("/tax-watch/tds/payable")[0]).toBe("/tax-watch/tds/payable?fy=2026&k=0");
    expect(box.textContent).toContain(t("tdsc.tan_missing"));
    expect(btn("Jama ho gaya")).toBe(undefined);
    await act(async () => btn(t("tdsc.jama_btn")).click()); await tick();
    expect(calls("/tax-watch/tds/parchi")).toEqual(["/tax-watch/tds/parchi?month=2026-11"]);
    expect(box.textContent).toContain("ITNS 281");
    expect(box.textContent).toContain("Ramesh");
    await act(async () => btn(t("tdsc.j_next")).click()); await tick();
    const acc = box.querySelector("#tdsj-acc");
    expect([...acc.options].map((o) => o.textContent)).toEqual([t("tdsc.j_account_pick"), "HDFC"]);
    expect(acc.value).toBe("3");
    expect(box.querySelector("#tdsj-tax").value).toBe("1000");
    await act(async () => btn(t("tdsc.j_save")).click());
    expect(box.textContent).toContain(t("tdsc.e_bsr"));
    await type(box.querySelector("#tdsj-bsr"), "0510001");
    await type(box.querySelector("#tdsj-serial"), "00012");
    window.confirmAsync = jest.fn(() => Promise.resolve(true));
    api.post.mockResolvedValueOnce({ success: false, code: "INSUFFICIENT_BALANCE", message: "HDFC me sirf ₹500" })
      .mockResolvedValueOnce({ success: true, data: { id: 1, display: "0510001 08/12/2026 00012", amount_total: 1000 } });
    await act(async () => btn(t("tdsc.j_save")).click()); await tick(); await tick();
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(api.post.mock.calls[0][0]).toBe("/tax-watch/tds/challans");
    expect(api.post.mock.calls[0][1]).toMatchObject({ bsr_code: "0510001", challan_serial: "00012", amount_tax: 1000, account_id: 3, entry_ids: [41], mop: "online" });
    expect(api.post.mock.calls[0][1].force_negative).toBe(undefined);
    expect(api.post.mock.calls[1][1].force_negative).toBe(true);
    expect(box.querySelector('[role="dialog"]')).toBe(null);
    expect(calls("/tax-watch/tds/payable").at(-1)).toBe("/tax-watch/tds/payable?fy=2026&k=1");
  });
  test("sirf andaza chalu → pehle jaisa, sub-tab nahi", async () => {
    await show(<TdsReport startMonth="2026-11" />);
    expect(btn(t("tdsc.sub_bakaya"))).toBe(undefined);
    expect(calls("/tax-watch/tds/payable")).toEqual([]);
  });
  test("sirf tds_cut chalu → Reports me TDS tab", async () => {
    await show(<ReportsModule />, 5);
    expect(btn("TDS")).toBeTruthy();
  });
});

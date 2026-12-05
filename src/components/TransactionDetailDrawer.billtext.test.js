// Transaction drawer — purane import ka bill (na note na line items) (20 Nov 2026, Prafull: "kisi bhi vendor
// ka bill show nahi kar raha"): item ka naam description me hota hai, drawer me "Note / Description" me dikhna chahiye.
// Asli row jaisa (party ledger ka mapping: description `sub` naam se aata hai).
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import TransactionDetailDrawer from "./TransactionDetailDrawer";
import { gstDerive, gstInit } from "./GstBillStrip";
import { t } from "../i18n";

// PUT ki body yahan aati hai (GST Phase E ke test isi se dekhte hain kya gaya)
const mockPuts = [];
jest.mock("../config/api", () => {
  const ok = () => Promise.resolve({ success: true, data: {} });
  // CRA me resetMocks:true — jest.fn ka implementation har test se pehle ud jaata hai, isliye plain function
  const api = () => ok();
  api.get = ok; api.post = ok; api.patch = ok; api.del = ok;
  api.put = (url, body) => { mockPuts.push({ url, body }); return ok(); };
  return { __esModule: true, default: api };
});
jest.mock("./ActivityLog", () => ({ __esModule: true, default: () => null }));
jest.mock("./PickSelect", () => ({ __esModule: true, default: () => null }));
jest.mock("../utils/backNav", () => ({ BackClose: () => null }));
jest.mock("../utils/perms", () => ({ can: () => true, canAny: () => true, canEntry: () => true }));

global.IS_REACT_ACT_ENVIRONMENT = true;

// Party ledger ki row (FinanceModule.loadPartyLedger ka mapping): note "" , sub = description, items null
const IMPORTED = {
  id: 76910, dateRaw: "2026-06-04", date: "04 Jun 26", note: "", sub: "Jali Door", project: "", amount: 24500, status: "paid",
  txnType: "material_purchase", type: "Material Purchase", party: "Mahadev Febrication", party_display: "Mahadev Febrication", items: null,
};

let root, box;
const mount = async (txn) => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  await act(async () => { root.render(<TransactionDetailDrawer txn={txn} onClose={() => {}} onChanged={() => {}} />); });
  await act(async () => {});
};
afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  if (box) box.remove();
  root = box = null;
});
const text = () => document.body.textContent;

describe("TransactionDetailDrawer — bill ka byora", () => {
  test("purane import ka bill: description ('Jali Door') Note / Description me dikhta hai", async () => {
    await mount(IMPORTED);
    expect(text()).toContain("Jali Door");
    expect(text()).toContain("Mahadev Febrication");
  });

  test("Note likha ho to wahi (description nahi)", async () => {
    await mount({ ...IMPORTED, note: "Darwaza fitting", sub: "Jali Door" });
    expect(text()).toContain("Darwaza fitting");
    expect(text()).not.toContain("Jali Door");
  });

  test("line items hon to byora wahi — description alag se nahi dohrata", async () => {
    await mount({ ...IMPORTED, sub: "Cement", items: [{ item_name: "Cement", qty: 30, unit: "Bag", rate: 295, amount: 8850 }] });
    expect(text()).toContain("Cement");
    expect(document.body.innerHTML.match(/Cement/g).length).toBe(1);   // sirf items table me, Note block me nahi
  });

  test("auto-text description ('Type — Party') kabhi Note ki jagah nahi aata", async () => {
    await mount({ ...IMPORTED, sub: "Material Purchase — Mahadev Febrication" });
    expect(text()).not.toContain("Material Purchase — Mahadev Febrication");
  });

  test("bill nahi (payment) — description pehle jaisa chhupi rehti hai", async () => {
    await mount({ ...IMPORTED, txnType: "payment", type: "Payment Made", sub: "Cash diya" });
    expect(text()).not.toContain("Cash diya");
  });
});

// ── GST Phase E: material bill ke saath juda vendor ka GST bill ──────────────
const GST_BILL = {
  id: 91001, dateRaw: "2026-12-04", date: "04 Dec 26", note: "", amount: 11800, status: "unpaid",
  txnType: "material_purchase", type: "Material Purchase", party: "Shree Cement", party_id: 5, party_display: "Shree Cement",
  items: [{ item_name: "Cement", qty: 10, unit: "Bag", rate: 1000, amount: 10000 }],
  gst_invoice: {
    id: 7, invoice_no: "INV-77", invoice_date: "2026-12-04", party_gstin: "22ABCDE1234F1Z5", tax_mode: "total",
    rate_includes_gst: 0, intra_state: 1, gst_rate: 18, line_rates: [18], taxable_amount: 10000, cgst_amount: 900,
    sgst_amount: 900, igst_amount: 0, round_off: 0, total_amount: 11800, itc_eligible: 1, itc_status: "pending",
  },
};
const btn = (label) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
const click = async (el) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await act(async () => {}); };
const typeInto = async (el, v) => {
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  await act(async () => { set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const lastPut = () => mockPuts[mockPuts.length - 1].body;

describe("TransactionDetailDrawer — GST bill (Phase E)", () => {
  beforeEach(() => { mockPuts.length = 0; });

  test("juda GST bill: sirf-dekhne wala saar (taxable, CGST/SGST, total)", async () => {
    await mount(GST_BILL);
    expect(document.querySelector("[data-testid='txn-gst-summary']")).not.toBeNull();
    // (test me poora pack nahi — t() key lautata hai, isliye rakam se dekhte hain)
    expect(text()).toContain("₹10,000.00");
    expect(text()).toContain("₹900.00");
    expect(text()).toContain("CGST");
    expect(text()).not.toContain("IGST");
    expect(text()).toContain("11,800.00");
  });

  test("GST bill nahi juda — saar nahi dikhta", async () => {
    await mount({ ...GST_BILL, gst_invoice: undefined });
    expect(document.querySelector("[data-testid='txn-gst-summary']")).toBeNull();
  });

  test("IGST wala bill IGST dikhata hai", async () => {
    await mount({ ...GST_BILL, gst_invoice: { ...GST_BILL.gst_invoice, intra_state: 0, cgst_amount: 0, sgst_amount: 0, igst_amount: 1800 } });
    expect(text()).toContain("IGST");
  });

  test("Edit me kuch GST nahi badla — gst_invoice nahi jaata, rakam wahi", async () => {
    await mount(GST_BILL);
    await click(btn(t("common.edit")));
    expect(document.querySelector("[data-testid='gst-bill-strip']")).not.toBeNull();
    await click(btn(t("mrdetail.save_changes")));
    expect(mockPuts.length).toBe(1);
    expect("gst_invoice" in lastPut()).toBe(false);
    expect(lastPut().amount).toBe(11800);
  });

  test("Edit me GST bill Nahi — gst_invoice: null, rakam = lines ka jod", async () => {
    await mount(GST_BILL);
    await click(btn(t("common.edit")));
    await click(btn(t("fin_gst.no")));
    await click(btn(t("mrdetail.save_changes")));
    expect(lastPut().gst_invoice).toBeNull();
    expect(lastPut().amount).toBe(10000);
  });

  test("Edit me GST % badla — naya gst_invoice (tax ki rakam nahi), rakam GST ke saath", async () => {
    await mount(GST_BILL);
    await click(btn(t("common.edit")));
    await typeInto(document.getElementById("gstb-rate"), "12");
    await click(btn(t("mrdetail.save_changes")));
    const b = lastPut();
    expect(b.amount).toBe(11200);
    expect(b.gst_invoice).toMatchObject({ invoice_no: "INV-77", party_gstin: "22ABCDE1234F1Z5", tax_mode: "total", rate_includes_gst: 0, gst_rate: 12, line_rates: [18] });
    for (const k of ["taxable_amount", "cgst_amount", "sgst_amount", "igst_amount", "total_amount", "round_off"]) expect(b.gst_invoice).not.toHaveProperty(k);
  });
});

describe("gstDerive — GST patti ka hisaab aur payload", () => {
  const lines = [{ key: 1, name: "Cement", amount: 10000, defRate: 18 }, { key: 2, name: "Sand", amount: 2000, defRate: null }];
  const on = (over) => gstInit({ on: true, no: "B-1", gstin: "22ABCDE1234F1Z5", ...over });

  test("bill-wise default: Library % alag-alag ho to 0, sab ek jaise to wahi", () => {
    expect(gstDerive(on(), lines, { billDate: "2026-12-05" }).billRate).toBe("0");
    expect(gstDerive(on(), [lines[0], { ...lines[1], defRate: "18.00" }]).billRate).toBe("18");
  });

  test("material-wise: line ka default Library % ya 0; 0 par amber hint (zero)", () => {
    const d = gstDerive(on({ mode: "items", includes: false }), lines, { billDate: "2026-12-05" });
    expect(d.items).toBe(true);
    expect(d.calc.tax).toBe(1800);
    expect(d.calc.total).toBe(13800);
    expect(d.zero).toBe(true);
    expect(d.payload).toMatchObject({ tax_mode: "items", rate_includes_gst: 0, line_rates: [18, 0], invoice_date: "2026-12-05" });
    expect(d.payload).not.toHaveProperty("base_amount");
  });

  test("Petty Cash Quick (bina line): base_amount jaata hai, Alag se me Diya = base + GST", () => {
    const d = gstDerive(on({ includes: false, rate: "5" }), [], { base: 1000 });
    expect(d.calc.total).toBe(1050);
    expect(d.payload).toMatchObject({ tax_mode: "total", base_amount: 1000, gst_rate: 5, line_rates: [] });
  });

  test("galat GSTIN / bill no khaali — missing message", () => {
    expect(gstDerive(on({ gstin: "ABC" }), lines).missing).toBe(t("gsti.bad_gstin"));
    expect(gstDerive(on({ no: " " }), lines).missing).toBe(t("gsti.need_no"));
    expect(gstDerive(on({ rate: "" }), lines).missing).toBe(t("gsti.need_rate"));
    expect(gstDerive(on({ rate: "18" }), lines).missing).toBe("");
  });

  test("Composition vendor band; purana juda bill (keep) chalta rahe", () => {
    const g = on({ ctx: { gst_type_eff: "composition" } });
    expect(gstDerive(g, lines).typeBlocked).toBe(true);
    expect(gstDerive(g, lines, { keep: true }).typeBlocked).toBe(false);
  });

  test("hamara state pata ho to GSTIN se CGST+SGST / IGST", () => {
    expect(gstDerive(on({ ctx: { company_state_code: "22" }, intra: false }), lines).intra).toBe(true);
    expect(gstDerive(on({ ctx: { company_state_code: "27" } }), lines).intra).toBe(false);
  });

  test("Nahi = koi payload nahi", () => {
    expect(gstDerive(gstInit(), lines).payload).toBeNull();
  });
});

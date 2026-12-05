// GST bill ka screen wala ganit (GST Phase E) — backend utils/gstInvoice.js jaisa hi hona chahiye.
// Material bill / Petty Cash ki GST patti (components/GstBillStrip.js) isi preview() se
// "Vendor ko dena" / "Diya" dikhati hai.
import { preview, lineBase, r2, MAX_ROUND } from "./gstInvoiceMath";

describe("preview — Shamil (Include) vs Alag se (Exclude)", () => {
  test("Alag se: likha amount base hai, GST upar se — 10,000 @18% = 11,800", () => {
    const c = preview([{ base: 10000, pct: 18 }], false, true, null);
    expect(c).toEqual({ taxable: 10000, tax: 1800, half: 900, gross: 11800, total: 11800, round: 0 });
  });

  test("Shamil: likha amount GST ke saath — 11,800 @18% me taxable 10,000", () => {
    const c = preview([{ base: 11800, pct: 18 }], true, true, null);
    expect(c).toEqual({ taxable: 10000, tax: 1800, half: 900, gross: 11800, total: 11800, round: 0 });
  });

  test("Shamil: jod hamesha likhe amount ke barabar (paise taxable me)", () => {
    const c = preview([{ base: 1000, pct: 18 }], true, true, null);
    expect(c.half).toBe(76.27);
    expect(c.tax).toBe(152.54);
    expect(c.taxable).toBe(847.46);
    expect(c.gross).toBe(1000);
    expect(c.total).toBe(1000);
    expect(c.round).toBe(0);
  });

  test("ek hi amount: Alag se me dena zyada, Shamil me utna hi", () => {
    const ex = preview([{ base: 1000, pct: 18 }], false, true, null);
    const inc = preview([{ base: 1000, pct: 18 }], true, true, null);
    expect(ex.total).toBe(1180);
    expect(inc.total).toBe(1000);
  });

  test("IGST (doosra state): tax ek baar gol, half sirf dikhane ke liye", () => {
    const c = preview([{ base: 1000, pct: 18 }], true, false, null);
    expect(c.tax).toBe(152.54);
    expect(c.taxable).toBe(847.46);
  });

  test("Alag se par round-off: 999.50 @5% → 1,049.48 → dena 1,049 (round −0.48)", () => {
    const c = preview([{ base: 999.5, pct: 5 }], false, true, null);
    expect(c.half).toBe(24.99);
    expect(c.tax).toBe(49.98);
    expect(c.gross).toBe(1049.48);
    expect(c.total).toBe(1049);
    expect(c.round).toBe(-0.48);
  });

  test("likha total (Petty Cash ka 'Diya') wahi rehta hai, farak round-off me", () => {
    const c = preview([{ base: 1000, pct: 18 }], false, true, 1181);
    expect(c.total).toBe(1181);
    expect(c.round).toBe(1);
    expect(Math.abs(preview([{ base: 1000, pct: 18 }], false, true, 1190).round)).toBeGreaterThan(MAX_ROUND);
  });

  test("khaali likha total = apne aap round", () => {
    expect(preview([{ base: 1000, pct: 18 }], false, true, "").total).toBe(1180);
    expect(preview([{ base: 1000, pct: 18 }], false, true, "  ").total).toBe(1180);
  });
});

describe("preview — 0%", () => {
  test("0% par koi tax nahi — Shamil aur Alag se dono me rakam wahi", () => {
    for (const inc of [true, false]) {
      const c = preview([{ base: 5000, pct: 0 }], inc, true, null);
      expect(c).toEqual({ taxable: 5000, tax: 0, half: 0, gross: 5000, total: 5000, round: 0 });
    }
  });

  test("khaali % = 0 (Library me GST % nahi bhara)", () => {
    expect(preview([{ base: 5000, pct: "" }], false, true, null).tax).toBe(0);
    expect(preview([{ base: 5000, pct: null }], false, true, null).tax).toBe(0);
  });
});

describe("preview — Material-wise (items)", () => {
  test("har line ka apna % — Alag se", () => {
    const c = preview([{ base: 1000, pct: 18 }, { base: 500, pct: 5 }], false, true, null);
    expect(c).toEqual({ taxable: 1500, tax: 205, half: 102.5, gross: 1705, total: 1705, round: 0 });
  });

  test("har line ka apna % — Shamil (wahi bill, GST ke saath likha)", () => {
    const c = preview([{ base: 1180, pct: 18 }, { base: 525, pct: 5 }], true, true, null);
    expect(c).toEqual({ taxable: 1500, tax: 205, half: 102.5, gross: 1705, total: 1705, round: 0 });
  });

  test("ek line 0% — baaki par hi GST", () => {
    const c = preview([{ base: 1000, pct: 18 }, { base: 300, pct: 0 }], false, true, null);
    expect(c.tax).toBe(180);
    expect(c.total).toBe(1480);
  });

  test("line-wise gol karna total-wise se paise me alag ho sakta hai (server bhi line-wise karta hai)", () => {
    const lines = [{ base: 333.33, pct: 18 }, { base: 333.33, pct: 18 }, { base: 333.34, pct: 18 }];
    const items = preview(lines, false, true, null);
    const total = preview([{ base: 1000, pct: 18 }], false, true, null);
    expect(items.taxable).toBe(1000);
    expect(Math.abs(items.tax - total.tax)).toBeLessThanOrEqual(0.03);
  });
});

describe("helpers", () => {
  test("r2: 1.005 jaisi float galti nahi", () => {
    expect(r2(1.005)).toBe(1.01);
    expect(r2("12.345")).toBe(12.35);
    expect(r2("abc")).toBe(0);
  });
  test("lineBase: qty × rate, warna likha amount", () => {
    expect(lineBase({ qty: 2, rate: 10.5 })).toBe(21);
    expect(lineBase({ qty: "", rate: "", base_amount: "100" })).toBe(100);
  });
});

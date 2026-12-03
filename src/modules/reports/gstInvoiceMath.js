// ── GST bill ka ganit — SIRF dikhane ke liye (GST Phase B, 4 Dec 2026) ─────
// Backend utils/gstInvoice.js ka hubahu hisaab. Save hamesha server ka hisaab
// hota hai; ye isliye ki likhte waqt taxable / CGST / SGST / total dikhe.
// Wahan badlo to yahan bhi.

const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);
export const r2 = (n) => Math.round(Number((num(n) * 100).toFixed(6))) / 100;
export const MAX_ROUND = 5;

function splitTax(base, pct, includes, intra) {
  const b = r2(base), p = num(pct);
  const raw = includes ? b - b / (1 + p / 100) : (b * p) / 100;
  const half = r2(raw / 2);
  const tax = intra ? r2(half * 2) : r2(raw);
  return { taxable: includes ? r2(b - tax) : b, tax };
}

const rd = (n, d) => Number(num(n).toFixed(d));
export const lineBase = (l) => { const q = rd(l.qty, 3), r = rd(l.rate, 4); return q > 0 && r > 0 ? r2(q * r) : r2(l.base_amount); };

// list: [{ base, pct }] → { taxable, tax, half, gross, total, round }
export function preview(list, includes, intra, billTotal) {
  let taxable = 0, tax = 0;
  for (const x of list) {
    const s = splitTax(x.base, x.pct, includes, intra);
    taxable = r2(taxable + s.taxable); tax = r2(tax + s.tax);
  }
  const gross = r2(taxable + tax);
  const total = String(billTotal == null ? "" : billTotal).trim() !== "" ? r2(billTotal) : Math.round(gross);
  return { taxable, tax, half: r2(tax / 2), gross, total, round: r2(total - gross) };
}

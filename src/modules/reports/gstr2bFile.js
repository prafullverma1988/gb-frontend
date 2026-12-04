// ── GSTR-2B ki file padhna (GST Phase D, 4 Dec 2026) ───────────────────────
// Portal se 2B do tarah milti hai: Excel (kai sheet, 2-3 line ka header) aur JSON.
// Dono se ek jaisi rows banti hain, jo POST /gstr2b par jaati hain.
//
// Column apni JAGAH se nahi, NAAM se pehchane jaate hain — portal column jodta /
// hatata rehta hai (Rate(%), Source, IRN …). Purani file me har GST rate ki alag
// line hoti thi: ek bill ki sab line ka jod banta hai.
//
// Padhte hain: B2B, B2BA (vendor ne baad me badla), credit / debit note. Baaki sheet
// (ISD, import, ITC Reversal, Rejected) sirf ginte hain, taaki user ko pata rahe.
//
// Galti code me aati hai (Gstr2bError.code) — line screen banati hai.

export class Gstr2bError extends Error {
  constructor(code, vars) { super(code); this.code = code; this.vars = vars || {}; }
}

const low = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const GSTIN = /^\d{2}[A-Z0-9]{13}$/;
const asGstin = (v) => { const s = String(v ?? "").trim().toUpperCase(); return GSTIN.test(s) && /[A-Z]/.test(s) ? s : ""; };
const r2 = (n) => Math.round(Number((n * 100).toFixed(6))) / 100;
const num = (v) => {
  if (typeof v === "number") return v;
  const s = String(v ?? "").replace(/[₹,\s]/g, "");
  if (!s || s === "-") return 0;
  return Number(s);
};
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const iso = (y, m, d) => {
  const yy = y < 100 ? 2000 + y : y, dt = new Date(Date.UTC(yy, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : "";
};
// 05/12/2026 · 05-12-2026 · 05-Dec-26 · 2026-12-05 · Excel ka number (46361)
export function toDate(v) {
  if (typeof v === "number") return v > 30000 && v < 80000 ? new Date(Math.round((Math.floor(v) - 25569) * 864e5)).toISOString().slice(0, 10) : "";
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[\s/-]([A-Za-z]{3})[a-z]*[\s/,-]+(\d{4}|\d{2})\b/);
  if (m && MON.includes(m[2].toLowerCase())) return iso(+m[3], MON.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  return "";
}
// "112026" · "Nov-26" · "November" + financial year "2026-27" → "2026-11"
export function toMonth(v, fy) {
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{2})[-/]?(20\d{2})$/) || (/^\d{5}$/.test(s) ? [s, `0${s[0]}`, s.slice(1)] : null);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1]}`;
  m = s.match(/^([A-Za-z]{3})[a-z]*[\s'-]*(\d{4}|\d{2})?$/);
  const i = m ? MON.indexOf(m[1].toLowerCase()) : -1;
  if (i < 0) return "";
  let y = m[2] ? (+m[2] < 100 ? 2000 + +m[2] : +m[2]) : 0;
  if (!y) {
    const f = String(fy ?? "").match(/20\d{2}/);
    if (!f) return "";
    y = +f[0] + (i < 3 ? 1 : 0);
  }
  return `${y}-${String(i + 1).padStart(2, "0")}`;
}

const LABELS = [
  ["supplier_gstin", (h) => h.startsWith("gstinofsupplier") || h === "suppliergstin"],
  ["supplier_name", (h) => h.startsWith("tradelegalname") || h.startsWith("tradename") || h.startsWith("legalname")],
  ["doc_no", (h) => /^(invoice|note|document)(number|no)$/.test(h)],
  ["doc_date", (h) => /^(invoice|note|document)date$/.test(h)],
  ["note_type", (h) => h === "notetype"],
  ["doc_value", (h) => /^(invoice|note|document)value/.test(h)],
  ["taxable_amount", (h) => h.startsWith("taxablevalue")],
  ["igst_amount", (h) => h.startsWith("integratedtax")],
  ["cgst_amount", (h) => h.startsWith("centraltax")],
  ["sgst_amount", (h) => h.startsWith("stateuttax") || h.startsWith("statetax")],
  ["cess_amount", (h) => h === "cess" || h.startsWith("cessamount") || h.startsWith("cessrs")],
  ["itc", (h) => h.startsWith("itcavailab")],
  ["itc_reason", (h) => h === "reason"],
  ["rcm", (h) => h.includes("reversecharge")],
];
const labelOf = (cell) => { const h = low(cell); const f = h && LABELS.find(([, ok]) => ok(h)); return f ? f[0] : ""; };
const MONEY = ["taxable_amount", "igst_amount", "cgst_amount", "sgst_amount", "cess_amount"];

// Ek sheet → rows. kind: 'inv' ya 'note'
function readRows(aoa, kind, amended, sheet) {
  const hr = aoa.findIndex((r) => (r || []).some((c) => labelOf(c) === "supplier_gstin"));
  const anyRow = aoa.some((r) => (r || []).some((c) => asGstin(c)));
  if (hr < 0) { if (anyRow) throw new Gstr2bError("layout", { sheet }); return []; }
  const gc = aoa[hr].findIndex((c) => labelOf(c) === "supplier_gstin");
  const first = aoa.findIndex((r, i) => i > hr && asGstin((r || [])[gc]));
  if (first < 0) return [];
  // Header 2-3 line ka hai: har column ka sabse neeche wala pehchana naam
  const width = Math.max(...aoa.slice(Math.max(0, hr - 1), first).map((r) => (r || []).length));
  const cols = {}, orig = {}, seen = {};
  for (let c = 0; c < width; c++) {
    let key = "";
    for (let r = Math.max(0, hr - 1); r < first; r++) key = labelOf((aoa[r] || [])[c]) || key;
    if (key) (seen[key] = seen[key] || []).push(c);
  }
  // B2BA: pehla number / date purane bill ka, aakhri badle hue ka
  for (const [k, list] of Object.entries(seen)) {
    cols[k] = amended ? list[list.length - 1] : list[0];
    if (amended && list.length > 1) orig[k] = list[0];
  }
  const need = ["doc_no", "doc_date", "taxable_amount", "igst_amount", "cgst_amount", "sgst_amount", ...(kind === "inv" ? ["itc", "rcm"] : [])].filter((k) => cols[k] === undefined);
  if (need.length) throw new Gstr2bError("layout", { sheet });

  const out = new Map();
  for (const r of aoa.slice(first)) {
    const at = (k) => (cols[k] === undefined ? "" : (r || [])[cols[k]]);
    const g = asGstin((r || [])[gc]), no = String(at("doc_no") ?? "").trim();
    if (/-\s*total$/i.test(no)) continue;
    if (!g || !no) {
      // Amount wali line chhod di to GST kam judta — chup rehne se achha ruk jaana
      if (MONEY.some((k) => num(at(k))) && !(r || []).some((c) => /total/i.test(String(c)))) throw new Gstr2bError("row", { no: no || g || "?", sheet });
      continue;
    }
    const date = toDate(at("doc_date"));
    const x = {
      kind: kind === "inv" ? "inv" : /^d/i.test(String(at("note_type")).trim()) ? "dn" : "cn", amended: amended ? 1 : 0,
      supplier_gstin: g, supplier_name: String(at("supplier_name") ?? "").trim(), doc_no: no, doc_date: date,
      orig_no: orig.doc_no === undefined ? "" : String(r[orig.doc_no] ?? "").trim(), orig_date: orig.doc_date === undefined ? "" : toDate(r[orig.doc_date]),
      doc_value: num(at("doc_value")), itc_available: /^n/i.test(String(at("itc")).trim()) ? 0 : 1, itc_reason: String(at("itc_reason") ?? "").trim(),
      reverse_charge: /^y/i.test(String(at("rcm")).trim()) ? 1 : 0,
    };
    for (const k of MONEY) x[k] = num(at(k));
    if (!date || [x.doc_value, ...MONEY.map((k) => x[k])].some((n) => !Number.isFinite(n))) throw new Gstr2bError("row", { no, sheet });
    const key = `${x.kind}|${g}|${no.toUpperCase()}|${date}`, had = out.get(key);
    if (had) { for (const k of MONEY) had[k] = r2(had[k] + x[k]); had.doc_value = Math.max(had.doc_value, x.doc_value); } else out.set(key, x);
  }
  return [...out.values()];
}

const beside = (aoa, names) => {
  for (const r of aoa.slice(0, 25)) for (let c = 0; c < (r || []).length; c++) {
    if (names.includes(low(r[c]))) { const v = r.slice(c + 1).find((x) => String(x ?? "").trim() !== ""); if (v !== undefined) return v; }
  }
  return "";
};
const finish = (o) => {
  if (!o.rows.length) throw new Gstr2bError("empty");
  return { ...o, other_sheets: o.other.map((x) => `${x.name} (${x.count})`).join(", ") };
};
// "112026_09AAAAA1111A1Z5_GSTR2B_14122026.xlsx"
const fromName = (name) => { const m = String(name || "").toUpperCase().match(/(\d{2}20\d{2})_(\d{2}[A-Z0-9]{13})/); return m ? { month: toMonth(m[1]), gstin: m[2] } : { month: "", gstin: "" }; };

// sheets = [{ name, aoa }]
export function parseSheets(sheets, fileName) {
  const by = new Map(sheets.map((s) => [low(s.name), s]));
  const b2b = by.get("b2b");
  const head = sheets.flatMap((s) => s.aoa.slice(0, 4)).map((r) => (r || []).join(" ")).join(" ");
  if (!b2b) throw new Gstr2bError("not_2b");
  const b2bHead = b2b.aoa.slice(0, 10).map((r) => (r || []).join(" ")).join(" ");
  if (!/gstr\W*2b/i.test(head) && (/gstr\W*2a/i.test(head) || !/itc\s*availab/i.test(b2bHead))) throw new Gstr2bError("is_2a");

  const rows = [], other = [];
  for (const s of sheets) {
    const n = low(s.name), cut = /reversal|reject/.test(n);
    if (!cut && (n === "b2b" || n === "b2ba")) rows.push(...readRows(s.aoa, "inv", n === "b2ba", s.name));
    else if (!cut && /^(b2b)?(cdnr|dnr|cdn)a?$/.test(n)) {
      const list = readRows(s.aoa, "note", /a$/.test(n), s.name);
      if (/dnra?$/.test(n) && !/cdnr/.test(n)) list.forEach((x) => { x.kind = "dn"; });
      rows.push(...list);
    } else if (!/readme|itcavailable|itcnotavailable|summary|^itcreversal$|^itcrejected$/.test(n)) {
      const count = s.aoa.filter((r) => (r || []).some((c) => asGstin(c)) || (/impg/.test(n) && (r || []).filter((c) => num(c) > 0).length >= 3)).length;
      if (count) other.push({ name: s.name, count });
    }
  }
  const info = sheets.filter((s) => /readme/.test(low(s.name))).flatMap((s) => s.aoa);
  const nm = fromName(fileName);
  return finish({
    rows, other,
    month: toMonth(beside(info, ["taxperiod", "returnperiod"]), beside(info, ["financialyear"])) || nm.month,
    gstin: asGstin(beside(info, ["gstin"])) || nm.gstin, generated_on: toDate(beside(info, ["dateofgeneration", "generationdate"])) || null,
  });
}

export function parseJson(json, fileName) {
  const d = (json && json.data) || json || {}, doc = d.docdata;
  if (!doc || typeof doc !== "object") throw new Gstr2bError("not_2b");
  // 1000 se zyada bill par portal JSON ke tukde karta hai — aadhi file se "nahi mila" galat aata
  if (Number(d.fc) > 1) throw new Gstr2bError("parts", { n: Number(d.fc) });
  const rows = [], other = [];
  const take = (list, amended, note) => (list || []).forEach((s) => ((note ? s.nt : s.inv) || []).forEach((v) => {
    const sum = (k) => r2(v[k] !== undefined && v[k] !== null ? num(v[k]) : (v.items || []).reduce((n, i) => n + num(i[k]), 0));
    const no = String((note ? v.ntnum : v.inum) ?? "").trim();
    const x = {
      kind: note ? (/^d/i.test(String(v.typ || "")) ? "dn" : "cn") : "inv", amended: amended ? 1 : 0, supplier_gstin: asGstin(s.ctin), supplier_name: String(s.trdnm || "").trim(),
      doc_no: no, doc_date: toDate(v.dt), orig_no: String((note ? v.ontnum : v.oinum) ?? "").trim(), orig_date: toDate(note ? v.ontdt : v.oidt),
      doc_value: num(v.val), taxable_amount: sum("txval"), igst_amount: sum("igst"), cgst_amount: sum("cgst"), sgst_amount: sum("sgst"), cess_amount: sum("cess"),
      itc_available: /^n/i.test(String(v.itcavl || "")) ? 0 : 1, itc_reason: String(v.rsn || "").trim(), reverse_charge: /^y/i.test(String(v.rev || "")) ? 1 : 0,
    };
    if (!x.supplier_gstin || !no || !x.doc_date || [x.doc_value, ...MONEY.map((k) => x[k])].some((n) => !Number.isFinite(n))) throw new Gstr2bError("row", { no: no || s.ctin || "?", sheet: note ? "CDNR" : "B2B" });
    rows.push(x);
  }));
  take(doc.b2b, false, false); take(doc.b2ba, true, false); take(doc.cdnr, false, true); take(doc.cdnra, true, true);
  for (const [k, v] of Object.entries(doc)) if (!["b2b", "b2ba", "cdnr", "cdnra"].includes(k) && Array.isArray(v) && v.length) other.push({ name: k.toUpperCase(), count: v.length });
  const rej = Object.values(d.docRejdata || {}).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0);
  if (rej) other.push({ name: "Rejected", count: rej });
  const nm = fromName(fileName);
  return finish({ rows, other, month: toMonth(d.rtnprd) || nm.month, gstin: asGstin(d.gstin) || nm.gstin, generated_on: toDate(d.gendt) || null });
}

// File → { month, gstin, generated_on, rows, other_sheets }
export async function readGstr2b(file) {
  const name = String((file && file.name) || "");
  if (/\.json$/i.test(name)) {
    let j;
    try { j = JSON.parse((await file.text()).replace(/^﻿/, "")); } catch { throw new Gstr2bError("not_2b"); }
    return parseJson(j, name);
  }
  if (!/\.xlsx?$/i.test(name)) throw new Gstr2bError("type");
  let sheets;
  try {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
    sheets = wb.SheetNames.map((n) => ({ name: n, aoa: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "", blankrows: true }) }));
  } catch { throw new Gstr2bError("not_2b"); }
  return parseSheets(sheets, name);
}

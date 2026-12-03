// GSTR-2B ki file padhna — portal jaisi asli .xlsx bana kar (2-3 line ka header) aur JSON
import * as XLSX from "xlsx";
import { readGstr2b, parseSheets, toDate, toMonth } from "./gstr2bFile";

const G1 = "09BBBBB2222B1Z5", G2 = "07DDDDD4444D1Z5", US = "09AAAAA1111A1Z5";
const README = [["Goods and Services Tax - GSTR-2B"], ["Financial Year", "", "2026-27"], ["Tax Period", "", "November"], ["GSTIN", "", US], ["Legal Name", "", "TEST"], ["Date of generation", "", "14-12-2026"],
  ["How GSTR-2B differs from GSTR-2A ..."]];
const TOP = ["GSTIN of supplier", "Trade/Legal name", "Invoice Details", "", "", "", "Place of supply", "Supply Attract Reverse Charge", "Taxable Value (₹)", "Tax Amount", "", "", "", "GSTR-1/IFF/GSTR-5 Period", "GSTR-1/IFF/GSTR-5 Filing Date", "ITC Availability", "Reason", "Applicable % of Tax Rate", "Source", "IRN", "IRN Date"];
const SUB = ["", "", "Invoice number", "Invoice type", "Invoice Date", "Invoice Value(₹)", "", "", "", "Integrated Tax(₹)", "Central Tax(₹)", "State/UT Tax(₹)", "Cess(₹)", "", "", "", "", "", "", "", ""];
const inv = (g, no, date, val, tx, i, c, s, o = {}) => [g, o.name || "SHARMA CEMENT", no, "Regular", date, val, "Uttar Pradesh", o.rcm || "No", tx, i, c, s, 0, "Nov'26", "11/12/2026", o.itc || "Yes", o.why || "", "100%", "e-Invoice", "x", ""];
const B2B = (rows) => [["Goods and Services Tax  - GSTR-2B"], [], ["Taxable inward supplies received from registered persons"], [], TOP, SUB, ...rows];
const BA = (rows) => [["Goods and Services Tax  - GSTR-2B"], [], ["Amendments"], [], ["Original Details", "", "Revised Details"], ["Invoice number", "Invoice Date", ...TOP], ["", "", ...SUB], ...rows];
const CN = (rows) => [["Goods and Services Tax  - GSTR-2B"], [], ["Debit/Credit notes"], [],
  ["GSTIN of supplier", "Trade/Legal name", "Credit note/Debit note details", "", "", "", "", "Place of supply", "Supply Attract Reverse Charge", "Taxable Value (₹)", "Tax Amount", "", "", "", "ITC Availability", "Reason"],
  ["", "", "Note number", "Note type", "Note Supply type", "Note date", "Note Value (₹)", "", "", "", "Integrated Tax(₹)", "Central Tax(₹)", "State/UT Tax(₹)", "Cess(₹)", "", ""], ...rows];
const file = (name, sheets) => {
  const wb = XLSX.utils.book_new();
  for (const [n, a] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n);
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  return { name, arrayBuffer: async () => buf };
};
const json = (name, o) => ({ name, text: async () => JSON.stringify(o) });
const code = async (p) => { try { await p; return "ok"; } catch (e) { return e.code || String(e); } };

test("portal ki Excel", async () => {
  const r = await readGstr2b(file("x.xlsx", [["Read me", README], ["ITC Available", [["GSTIN", US]]],
    ["B2B", B2B([inv(G1, "SC/001", "05/11/2026", 118000, 100000, 0, 9000, 9000), inv(G2, "00017", "30/11/2026", "59,000.50", "50,000.50", "9,000.09", 0, 0, { itc: "No", why: "POS and supplier state are same", rcm: "Yes" })])],
    ["B2BA", BA([["SC/9", "01/10/2026", ...inv(G1, "SC/9A", "02/10/2026", 1180, 1000, 0, 90, 90)]])],
    ["B2B-CDNR", CN([[G1, "SHARMA CEMENT", "CN/1", "Credit Note", "Regular", "20/11/2026", 118, "UP", "No", 100, 0, 9, 9, 0, "Yes", ""], [G1, "SHARMA CEMENT", "DN/1", "Debit Note", "Regular", "21/11/2026", 118, "UP", "No", 100, 0, 9, 9, 0, "Yes", ""]])],
    ["ISD", [["x"], ["GSTIN of ISD"], [G2, 1]]], ["B2B (ITC Reversal)", B2B([inv(G1, "R1", "05/11/2026", 1, 1, 0, 0, 0)])]]));
  expect([r.month, r.gstin, r.generated_on, r.rows.length]).toEqual(["2026-11", US, "2026-12-14", 5]);
  expect(r.rows[0]).toMatchObject({ kind: "inv", amended: 0, supplier_gstin: G1, supplier_name: "SHARMA CEMENT", doc_no: "SC/001", doc_date: "2026-11-05", doc_value: 118000, taxable_amount: 100000, igst_amount: 0, cgst_amount: 9000, sgst_amount: 9000, itc_available: 1, reverse_charge: 0 });
  expect(r.rows[1]).toMatchObject({ doc_no: "00017", taxable_amount: 50000.5, igst_amount: 9000.09, doc_value: 59000.5, itc_available: 0, itc_reason: "POS and supplier state are same", reverse_charge: 1 });
  expect(r.rows[2]).toMatchObject({ amended: 1, doc_no: "SC/9A", doc_date: "2026-10-02", orig_no: "SC/9", orig_date: "2026-10-01", cgst_amount: 90 });
  expect(r.rows.slice(3).map((x) => [x.kind, x.doc_no, x.doc_date, x.taxable_amount])).toEqual([["cn", "CN/1", "2026-11-20", 100], ["dn", "DN/1", "2026-11-21", 100]]);
  expect(r.other_sheets).toBe("ISD (1), B2B (ITC Reversal) (1)");
});

test("ek bill ki rate-wise lines judti hain, Total wali nahi ginti", () => {
  const r = parseSheets([{ name: "B2B", aoa: B2B([inv(G1, "7", 46331, 2000, 1000, 0, 90, 90), inv(G1, "7", 46331, 2000, 500, 0, 12.5, 12.5), inv(G1, "7-Total", 46331, 2000, 1500, 0, 102.5, 102.5)]) }], "112026_09AAAAA1111A1Z5_GSTR2B_14122026.xlsx");
  expect(r.rows).toHaveLength(1);
  expect(r.rows[0]).toMatchObject({ doc_no: "7", doc_date: toDate(46331), taxable_amount: 1500, cgst_amount: 102.5, doc_value: 2000 });
  expect([r.month, r.gstin]).toEqual(["2026-11", US]);
});

test("JSON", async () => {
  const d = { gstin: US, rtnprd: "112026", gendt: "14-12-2026", docdata: {
    b2b: [{ ctin: G1, trdnm: "SHARMA", inv: [{ inum: "SC/001", dt: "05-11-2026", val: 118000, rev: "N", itcavl: "Y", txval: 100000, igst: 0, cgst: 9000, sgst: 9000, cess: 0 }, { inum: "SC/2", dt: "06-11-2026", val: 10, rev: "Y", itcavl: "N", rsn: "P", items: [{ txval: 5, igst: 1 }, { txval: 4, igst: 0.5 }] }] }],
    b2ba: [{ ctin: G1, inv: [{ oinum: "A", oidt: "01-10-2026", inum: "B", dt: "02-10-2026", val: 1, txval: 1 }] }],
    cdnr: [{ ctin: G1, nt: [{ ntnum: "C1", typ: "C", dt: "07-11-2026", val: 118, txval: 100, cgst: 9, sgst: 9 }] }], impg: [{}, {}] } };
  const r = await readGstr2b(json("a.json", { data: d }));
  expect([r.month, r.gstin, r.generated_on, r.other_sheets]).toEqual(["2026-11", US, "2026-12-14", "IMPG (2)"]);
  expect(r.rows.map((x) => [x.kind, x.amended, x.doc_no, x.doc_date, x.taxable_amount, x.igst_amount, x.cgst_amount, x.itc_available, x.reverse_charge, x.orig_no])).toEqual([
    ["inv", 0, "SC/001", "2026-11-05", 100000, 0, 9000, 1, 0, ""], ["inv", 0, "SC/2", "2026-11-06", 9, 1.5, 0, 0, 1, ""], ["inv", 1, "B", "2026-10-02", 1, 0, 0, 1, 0, "A"], ["cn", 0, "C1", "2026-11-07", 100, 0, 9, 1, 0, ""]]);
  expect(await code(readGstr2b(json("a.json", { data: { ...d, fc: 3 } })))).toBe("parts");
});

test("galat file", async () => {
  expect(await code(readGstr2b({ name: "a.pdf" }))).toBe("type");
  expect(await code(readGstr2b(file("a.xlsx", [["Sheet1", [["a"]]]])))).toBe("not_2b");
  expect(await code(readGstr2b(json("a.json", { b2b: [] })))).toBe("not_2b");
  const a2 = B2B([inv(G1, "1", "05/11/2026", 1, 1, 0, 0, 0)]).map((r, i) => (i === 0 ? ["Goods and Services Tax - GSTR-2A"] : r));
  expect(await code(readGstr2b(file("a.xlsx", [["B2B", a2]])))).toBe("is_2a");
  expect(await code(readGstr2b(file("a.xlsx", [["Read me", README], ["B2B", B2B([])]])))).toBe("empty");
  expect(await code(readGstr2b(file("a.xlsx", [["Read me", README], ["B2B", B2B([inv(G1, "1", "31/02/2026", 1, 1, 0, 0, 0)])]])))).toBe("row");
  expect(await code(readGstr2b(file("a.xlsx", [["Read me", README], ["B2B", B2B([inv(G1, "1", "05/11/2026", 1, "abc", 0, 0, 0)])]])))).toBe("row");
  const noG = inv("", "9", "05/11/2026", 1, 150, 0, 1, 1), tot = ["", "Total", "", "", "", "", "", "", 150, 0, 1, 1];
  expect(await code(readGstr2b(file("a.xlsx", [["Read me", README], ["B2B", B2B([inv(G1, "1", "05/11/2026", 1, 1, 0, 0, 0), noG])]])))).toBe("row");
  expect(await code(readGstr2b(file("a.xlsx", [["Read me", README], ["B2B", B2B([inv(G1, "1", "05/11/2026", 1, 1, 0, 0, 0), tot])]])))).toBe("ok");
  const noItc = B2B([inv(G1, "1", "05/11/2026", 1, 1, 0, 0, 0)]).map((r) => r.map((c) => (c === "ITC Availability" ? "Kuch aur" : c)));
  expect(await code(readGstr2b(file("a.xlsx", [["Read me", README], ["B2B", noItc]])))).toBe("layout");
  expect(await code(readGstr2b(file("a.xlsx", [["Read me", README], ["B2B", [["GSTIN of supplier", "Kuch"], [G1, 5]]]])))).toBe("layout");
});

test("date aur mahina", () => {
  expect([toDate("05-Dec-26"), toDate("5/12/2026"), toDate("2026-12-05"), toDate("31/02/2026"), toDate(""), toDate(12)]).toEqual(["2026-12-05", "2026-12-05", "2026-12-05", "", "", ""]);
  expect([toMonth("112026"), toMonth("Nov-26"), toMonth("February", "2026-27"), toMonth("012027"), toMonth(12027), toMonth("November"), toMonth("132026")]).toEqual(["2026-11", "2026-11", "2027-02", "2027-01", "2027-01", "", ""]);
});

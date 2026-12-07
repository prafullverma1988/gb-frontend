// Payment Schedule (client) ka PDF + Excel (24 Nov 2026) — screen jaisa hi data
import { loadFullPack, setLang } from "../../i18n";
import { scheduleCsvRows, scheduleHtml } from "./scheduleExport";

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });

const L = (id, cat, part, rate, extra = {}) => ({ item_id: id, description: (part ? "Ground Floor · " + part : "Septic tank"), category: cat, unit: "sq.ft.",
  planned_qty: 1465, rate, billed_qty: 0, remaining_qty: 1465, opening_qty: 0, part_of: part ? "Ground Floor" : null, item_type: "boq", linked_task: null, ...extra });
const ITEMS = [
  L(1, "GF", "Plinth (40%)", 300, { billed_qty: 1465 }),
  L(2, "GF", "Lintel (20%)", 150, { linked_task: { task_id: 5, progress: 85, trigger_pct: 100, eligible: false } }),
  L(3, "GF", "Slab casting (40%)", 300, { manual_done: { pct: 100, at: "2026-11-24" }, ready: true }),
  L(4, "GF", "Tile (100%)", 750, { part_group: "Finishing", part_together: true }),
  { ...L(9, "SEPTIC TANK", null, 50000), planned_qty: 1, unit: "LS" },
  L(7, "EXTRA", null, 999, { item_type: "extra" }),
];

test("Excel rows: har stage ek row — kaam, qty, rate, stage, %, ₹, yahan tak, haal; ek-saath wala card; kul", () => {
  const rows = scheduleCsvRows(ITEMS);
  expect(rows[0]).toEqual(["Kaam", "Qty", "Unit", "Rate (₹)", "Stage", "Kahan", "%", "Rakam (₹)", "Yahan tak (₹)", "Status"]);
  const gf = rows.filter((r) => r[0] === "GF · Ground Floor");
  expect(gf.slice(0, 3).map((r) => [r[4], r[6], r[7], r[8], r[9]])).toEqual([
    ["1. Plinth poora hone par", 40, 439500, 439500, "Bill bana"],
    ["2. Lintel poora hone par", 20, 219750, 659250, "Chal raha 85%"],
    ["3. Slab casting poora hone par", 40, 439500, 1098750, "Kaam hua"]]);
  expect(gf[0].slice(1, 4)).toEqual([1465, "sq.ft.", 750]);
  expect(rows.some((r) => r[0] === "Septic tank" && r[6] === 100 && r[7] === 50000)).toBe(true);
  const tg = rows.find((r) => /Tile/.test(r[4]) && r[5] === "GF");
  expect(tg && tg[7]).toBe(1098750);
  expect(rows.some((r) => r[0] === "EXTRA" || /999/.test(String(r[7])))).toBe(false);   // extra kaam nahi
  expect(rows[rows.length - 1]).toEqual(["", "", "", "", "", "", "", "", "Kul contract", 1098750 + 50000 + 1098750]);
  expect(rows[rows.length - 2].slice(8)).toEqual(["Ab tak bill bana", 439500]);
});

test("PDF HTML: title, estimate / client / project, har kaam ka head, stage, kul; key ka naam nahi; HTML escape", () => {
  const html = scheduleHtml(ITEMS, { estimate_no: "EST-1", customer: "Tikendra <banchhor>", project: "Tikendra banchhor", company: "greenbox" });
  expect(html).toContain("<h1>Payment Schedule</h1>");
  expect(html).toContain("EST-1");
  expect(html).toContain("Tikendra &lt;banchhor&gt;");
  expect(html).toContain("1,465 sq.ft. × ₹750 = ₹10,98,750");
  expect(html).toContain("1. Plinth poora hone par");
  expect(html).toContain("Bill bana");
  expect(html).toContain("Kul contract");
  expect(html).toContain("₹22,47,500");
  expect(html).not.toMatch(/schedule\.[a-z_]+/);
});

// 7 Dec 2026 (Prafull): "Finishing — sab floor ek saath" card me kul area aur rate ka byora
const F = (id, cat, floor, qty, part, rate) => ({ item_id: id, description: floor + " · " + part, category: cat, unit: "sq.ft.", planned_qty: qty, rate,
  billed_qty: 0, remaining_qty: qty, opening_qty: 0, part_of: floor, part_group: "Finishing", part_together: true, item_type: "boq", linked_task: null });
const floors = (ffRate) => [
  F(1, "GF", "Ground Floor", 1735, "Plumbing (50%)", 371.25), F(2, "GF", "Ground Floor", 1735, "Painting (50%)", 371.25),
  F(3, "FF", "First Floor", 1735, "Plumbing (50%)", ffRate / 2), F(4, "FF", "First Floor", 1735, "Painting (50%)", ffRate / 2),
  F(5, "HEAD ROOM", "Head Room", 210, "Plumbing (50%)", 371.25), F(6, "HEAD ROOM", "Head Room", 210, "Painting (50%)", 371.25)];

test("Ek saath card: sab floor ka rate ek → kul area × rate (paise ke saath) + kis floor ka kitna area", () => {
  const html = scheduleHtml(floors(742.5), {});
  expect(html).toContain("3,680 sq.ft. × ₹742.5 = ₹27,32,400");             // 1735 + 1735 + 210
  expect(html).toContain("Area: GF 1,735 + FF 1,735 + HEAD ROOM 210 = 3,680 sq.ft. · Rate ₹742.5/sq.ft.");
  const rows = scheduleCsvRows(floors(742.5));
  const card = rows.filter((r) => r[0] === "Finishing — sab floor ek saath");
  expect(card[0][4]).toBe("Area: GF 1,735 + FF 1,735 + HEAD ROOM 210 = 3,680 sq.ft. · Rate ₹742.5/sq.ft.");   // byora stage se pehle
  expect(card[1].slice(1, 4)).toEqual([3680, "sq.ft.", 742.5]);
  expect(card[1][7]).toBe(1366200);
});

test("Ek saath card: floor ka rate alag → har floor ki apni line, head me sirf jod", () => {
  const html = scheduleHtml(floors(800), {});
  expect(html).toContain("Sab floor ka jod ₹28,32,163");                     // 1735×742.5 + 1735×800 + 210×742.5
  expect(html).toContain("GF: 1,735 sq.ft. × ₹742.5 = ₹12,88,238 · FF: 1,735 sq.ft. × ₹800 = ₹13,88,000 · HEAD ROOM: 210 sq.ft. × ₹742.5 = ₹1,55,925");
  expect(html).not.toMatch(/schedule\.[a-z_]+/);
});

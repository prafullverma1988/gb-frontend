// GRN ↔ khuli MR ke box (16 Dec 2026). grnmr.* keys core pack me (api.js se entry chunk).
import { askGrnMr, askMrGrnSame } from "./grnMrAsk";
import { t } from "../i18n";

const A = { id: 60, mr_no: "MR-60", qty: 20, left: 20, unit: "Bag", by: "Harsh", at: "2026-11-20T03:40:00Z", stage: "approved", link_ok: true, why: null };
const P = { id: 61, mr_no: "MR-61", qty: 500, left: 500, unit: "Kg", by: "Param", at: "2026-11-21T03:40:00Z", stage: "ordered", link_ok: false, why: "po", po_no: "PO-12" };
const lines = [
  { idx: 0, item: "Cement", qty: 20, unit: "Bag", open: [A] },
  { idx: 2, item: "TMT", qty: 500, unit: "Kg", open: [P] },
];
const ask = () => document.querySelector("[data-grn-mr-ask]");
const same = () => document.querySelector("[data-mr-grn-same]");
const btnText = (root, txt) => [...root.querySelectorAll("button")].find((b) => b.textContent === txt);

afterEach(() => { document.body.innerHTML = ""; });

test("har line ka jawab chahiye; PO wali MR band (wajah ke saath); [{idx, mr_id}] lautta hai", async () => {
  const p = askGrnMr({ lines });
  const box = ask();
  expect(box.textContent).toContain("MR-60");
  expect(box.textContent).toContain(t("grnmr.why_po", { po: "PO-12" }));
  const save = btnText(box, t("grnmr.save"));
  expect(save.disabled).toBe(true);
  const radios = [...box.querySelectorAll("input[type=radio]")];
  expect(radios.map((r) => [r.value, r.disabled])).toEqual([["60", false], ["0", false], ["61", true], ["0", false]]);
  radios[0].click();
  expect(save.disabled).toBe(true);          // TMT ka jawab baaki
  radios[3].click();                         // TMT alag
  expect(save.disabled).toBe(false);
  save.click();
  await expect(p).resolves.toEqual([{ idx: 0, mr_id: 60 }, { idx: 2, mr_id: 0 }]);
  expect(ask()).toBeNull();
});

test("Wapas / Escape = null", async () => {
  const p1 = askGrnMr({ lines });
  btnText(ask(), t("grnmr.cancel")).click();
  await expect(p1).resolves.toBeNull();
  const p2 = askGrnMr({ lines });
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await expect(p2).resolves.toBeNull();
});

test("'pehle hi chadh gaya?': link / naya / wapas; kai line wali GRN par link button nahi", async () => {
  const recent = [
    { grn_id: 352, grn_no: "GRN-352", qty: 30, unit: "Nos", at: "2026-12-15T07:00:00Z", vendor: "Shree", challan: "77", by: "Harsh", can_link: true },
    { grn_id: 353, grn_no: "GRN-353", qty: 30, unit: "Nos", at: "2026-12-15T08:00:00Z", can_link: false },
  ];
  const data = { mr: "MR-7", item: "Plywood", recent };
  const p1 = askMrGrnSame(data);
  expect(same().textContent).toContain(t("grnmr.same_multi"));
  expect(btnText(same(), t("grnmr.same_link", { grn: "GRN-353", mr: "MR-7" }))).toBeUndefined();
  btnText(same(), t("grnmr.same_link", { grn: "GRN-352", mr: "MR-7" })).click();
  await expect(p1).resolves.toEqual({ link_grn_id: 352 });
  const p2 = askMrGrnSame(data);
  btnText(same(), t("grnmr.same_fresh")).click();
  await expect(p2).resolves.toEqual({ fresh: 1 });
  const p3 = askMrGrnSame(data);
  btnText(same(), t("grnmr.cancel")).click();
  await expect(p3).resolves.toBeNull();
});

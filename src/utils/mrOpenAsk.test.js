// mropen.* keys core pack me hain (api.js se entry chunk) — test me asli hi-Latn text aata hai.
import { askMrOpen } from "./mrOpenAsk";
import { openLines } from "./mrOpenText";

const open = [
  { id: 93, mr_no: "MR-93", qty: 20, left: 20, unit: "Bag", by: "Harsh", at: "2026-12-07T05:09:00Z", stage: "ordered",
    vendor: "Shree Traders", appr_by: "prafull verma", appr_by_id: 7, appr_at: "2026-12-07T05:42:00Z" },
];
const box = () => document.querySelector("[data-mr-open-ask]");
const buttons = () => [...box().querySelectorAll("button")];

afterEach(() => { document.body.innerHTML = ""; localStorage.clear(); });

test("openLines: mera approve kiya = 'aapne', vendor bhi", () => {
  localStorage.setItem("gb_user", JSON.stringify({ id: 7 }));
  const L = openLines(open[0]);
  expect(L.mine).toBe(true);
  expect(L.head).toContain("MR-93");
  expect(L.sub.join(" ")).toContain("aapne");
  expect(L.sub.join(" ")).toContain("Shree Traders");
  const other = openLines(open[0], 8);
  expect(other.mine).toBe(false);
  expect(other.sub.join(" ")).toContain("prafull verma");
});

test("wajah zaroori: bina chune button band, 'other' me note chahiye", async () => {
  const p = askMrOpen({ item: "Cement", can_go: true, need_reason: true, open, more: 0, stock: { qty: 5, unit: "Bag" } });
  const [, go] = buttons();
  expect(box().textContent).toContain("MR-93");
  expect(go.disabled).toBe(true);
  const radios = box().querySelectorAll("input[type=radio]");
  radios[3].click();                       // other
  expect(go.disabled).toBe(true);
  const note = box().querySelector("input[type=text]");
  note.value = "slab ke liye"; note.dispatchEvent(new Event("input"));
  expect(go.disabled).toBe(false);
  go.click();
  await expect(p).resolves.toEqual({ reason: "other", note: "slab ke liye" });
  expect(box()).toBeNull();
});

test("chetavani: bina wajah bhi banao; Ruko = null", async () => {
  const p1 = askMrOpen({ item: "Cement", can_go: true, need_reason: false, open, more: 2 });
  expect(box().textContent).toContain("+2 aur");
  buttons()[1].click();
  await expect(p1).resolves.toEqual({ reason: null, note: "" });
  const p2 = askMrOpen({ item: "Cement", can_go: true, need_reason: false, open });
  buttons()[0].click();
  await expect(p2).resolves.toBeNull();
});

test("rok (can_go false): sirf ek button, null", async () => {
  const p = askMrOpen({ item: "Cement", can_go: false, need_reason: true, open });
  expect(buttons().length).toBe(1);
  expect(box().querySelectorAll("input").length).toBe(0);
  buttons()[0].click();
  await expect(p).resolves.toBeNull();
});

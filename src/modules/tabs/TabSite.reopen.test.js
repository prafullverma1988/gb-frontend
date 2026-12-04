// DPR wapas kholna, web (4 Dec 2026, RKU SL 11): server ka approval.reopen hi
// batata hai kaunsa button dikhe; approved par wajah ke bina kuch nahi jaata.
import { createRoot } from "react-dom/client";
import { act } from "react";
import TabSite from "./TabSite";
import api from "../../config/api";

const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };
let day, posts, host, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  posts = [];
  jest.spyOn(api, "get").mockImplementation(async (p) => {
    if (p.startsWith("/dpr/day?")) return { success: true, data: day };
    return { success: true, data: [] };
  });
  jest.spyOn(api, "post").mockImplementation(async (p, b) => { posts.push([p, b]); return { success: true, message: "ok" }; });
});
afterEach(() => { act(() => root.unmount()); host.remove(); jest.restoreAllMocks(); });
const D = (status, reopen, trail = []) => ({
  status, dpr: { id: 9, status, submitted_by_name: "Ravi" }, approval: { can_act: false, trail, reopen },
  assembled: { tasks: [], machines: [], trips: [], photos: { items: [] }, hindrances: [], grn: [], issues: [],
    labour: { total: 0, skilled: 0, semi_skilled: 0, unskilled: 0, staff: 0, items: [], firms: [] }, unassigned: { material_used: [] } },
  topup: {}, completeness: { score: "3/6" }, share: { client: [], day: [], sections: [] },
});
const open = async () => { await act(async () => { root.render(<TabSite project={{ id: 5, name: "Sendh road" }} />); }); await flush(); };
const btns = (re) => [...host.querySelectorAll("button")].filter((b) => re.test(b.textContent.trim()));
const btn = (re) => btns(re)[0] || null;
const click = (b) => act(async () => { b.click(); });
const type = (v) => act(async () => { const i = host.querySelector("input[maxlength='300']"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); });

test("approver: approved DPR par wajah likhe bina nahi khulti", async () => {
  day = D("approved", { direct: true, ask: false, pending: null });
  await open();
  await click(btn(/^site.wapas_kholo$/));
  const go = btns(/^site.wapas_kholo$/).slice(-1)[0];
  expect(go.disabled).toBe(true);
  await type(" qty galat ");
  await click(go); await flush();
  expect(posts).toEqual([["/dpr/9/reopen", { reason: "qty galat" }]]);
});

test("bina approve wala: button request bhejta hai", async () => {
  day = D("approved", { direct: false, ask: true, pending: null });
  await open();
  await click(btn(/^site.wapas_kholo$/));
  await type("photo galat");
  await click(btn(/^site.request_bhejo$/)); await flush();
  expect(posts[0]).toEqual(["/dpr/9/reopen", { reason: "photo galat" }]);
});

test("request aayi ho: approver khole ya wajah ke saath mana kare", async () => {
  day = D("approved", { direct: true, ask: false, pending: { by_name: "Ravi", reason: "photo galat" } });
  await open();
  expect(host.textContent).toContain("site.reopen_request_x");
  await click(btn(/^site.mana_karo$/));
  await type("client ko ja chuki");
  await click(btns(/^site.mana_karo$/).slice(-1)[0]); await flush();
  expect(posts[0]).toEqual(["/dpr/9/reopen-refuse", { remark: "client ko ja chuki" }]);
});

test("haq nahi ya purana server: button hi nahi", async () => {
  day = D("approved", { direct: false, ask: false, pending: null });
  await open();
  expect(btn(/^site.wapas_kholo$/)).toBeNull();
});

test("bheji hui DPR: bina wajah seedha khulti hai", async () => {
  day = D("submitted", { direct: true, ask: false, pending: null });
  await open();
  await click(btn(/^site.wapas_kholo$/)); await flush();
  expect(posts).toEqual([["/dpr/9/reopen", {}]]);
});

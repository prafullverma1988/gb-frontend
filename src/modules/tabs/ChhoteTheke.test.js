// Chhote theke (RKU-003, 7 Dec 2026) — WO ka halka roop, web par.
//  • Subcon tab ki line "Chhote theke · n khule" → modal: seema, list (kaam hua / diya / baaki)
//  • theka do (ek rakam / naap), wahi naam → "wahi ya naya?"
//  • kaam pura / kaam hua (qty) → bill; seema badlo (Admin)
//  • server par abhi nahi → line hi nahi
import { act } from "react";
import { createRoot } from "react-dom/client";
import api from "../../config/api";
import { loadFullPack, setLang } from "../../i18n";
import { ChhoteThekeRow } from "./ChhoteTheke";

jest.mock("../../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "http://x", getToken: () => "tok" };
});
global.IS_REACT_ACT_ENVIRONMENT = true;

const LUMP = { id: 7, party_id: 41, name: "Ramu Kumar", phone: "9876543210", work: "Shuttering saaf karna", mode: "lump", status: "open",
  value: 1000, rate: 1000, unit: "LS", qty: 1, done_qty: 0, done_amount: 0, pending_amount: 0, paid: 0, due: 0, advance: 0, crew_total: 0, date: "2026-12-07", by_name: "Sunny" };
const NAAP = { id: 8, party_id: 42, name: "Sukhram", phone: null, work: "Plaster", mode: "naap", status: "open",
  value: 2400, rate: 12, unit: "sqft", qty: 200, done_qty: 120, done_amount: 1440, pending_amount: 0, paid: 1000, due: 440, advance: 0, crew_total: 0 };

let root, box, can, posts;
const flush = async (ms = 0) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); for (let i = 0; i < 4; i++) await act(async () => {}); };
const mount = async () => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<ChhoteThekeRow projectId={3} project={{ id: 3, name: "Naya Raipur Tower" }} />); });
  await flush();
};
const btn = (txt) => [...document.querySelectorAll("button")].find((b) => (typeof txt === "string" ? b.textContent === txt : txt.test(b.textContent)));
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };
const type = async (label, value, wait = 0) => {
  const el = document.querySelector(`[aria-label="${label}"]`);
  const proto = el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  await act(async () => { el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
  await flush(wait);
};

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
beforeEach(() => {
  can = { create: true, set_limit: true, pay: true }; posts = [];
  api.get.mockImplementation((url) => {
    if (url.startsWith("/chhota-theka/people")) return Promise.resolve({ success: true, data: /search=/.test(url) ? [{ id: 41, name: "Ramu Kumar", phone: "9876543210", thekas: 2 }] : [] });
    if (url.startsWith("/chhota-theka?")) return Promise.resolve({ success: true, data: /status=open/.test(url) ? [LUMP, NAAP] : [], limit: 5000, can });
    return Promise.resolve({ success: true, data: [] });
  });
  api.post.mockImplementation((url, body) => {
    posts.push([url, body]);
    if (url === "/chhota-theka") {
      return Promise.resolve(body.party_id || body.force_new
        ? { success: true, data: { id: 9, name: "Ramu Kumar" }, over_limit: false }
        : { success: false, code: "THEKA_SAME_NAME", message: "x", matches: [{ id: 41, name: "Ramu Kumar", phone: "9876543210" }] });
    }
    if (/\/kaam$/.test(url)) return Promise.resolve({ success: true, data: {}, approved: !body.qty, gross: body.qty ? body.qty * 12 : 1000 });
    return Promise.resolve({ success: true, data: {} });
  });
  api.put.mockImplementation((url, body) => { posts.push([url, body]); return Promise.resolve({ success: true, data: { limit: body.limit } }); });
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

test("line → modal: seema, list ka hisaab; theka do me wahi naam → wahi aadmi", async () => {
  await mount();
  expect(box.textContent).toMatch(/Chhote theke/);
  expect(box.textContent).toMatch(/2 khule/);
  await click(btn(/Chhote theke/));
  const dlg = document.querySelector('[role="dialog"]');
  expect(dlg.textContent).toMatch(/Seema: ₹5,000 per theka/);
  expect(dlg.textContent).toMatch(/Poore kaam ke ₹1,000/);
  expect(dlg.textContent).toMatch(/₹12 per sqft · andaazan 200 sqft/);
  expect(dlg.textContent).toMatch(/₹1,440/);
  expect(dlg.textContent).toMatch(/₹440/);
  expect(dlg.textContent).toMatch(/Finance → Party Payment/);

  await click(btn("＋ Chhota theka"));
  await click(btn("Theka do"));
  expect(document.querySelector('[role="alert"]').textContent).toBe("Aadmi ka naam likho.");
  await type("Aadmi ka naam", "Ramu Kumar", 350);
  await type("Kya kaam?", "Shuttering saaf karna");
  await type("Poore kaam ki rakam (₹)", "1000");
  await click(btn("Theka do — ₹1,000"));
  expect(posts[0][1]).toMatchObject({ project_id: 3, name: "Ramu Kumar", work: "Shuttering saaf karna", mode: "lump", amount: 1000 });
  expect(dlg.textContent).toMatch(/"Ramu Kumar" naam ka aadmi pehle aa chuka hai\. Wahi hai\?/);
  await click(btn(/Haan, wahi aadmi: Ramu Kumar/));
  expect(posts[1][1].party_id).toBe(41);
  expect(document.querySelector('[role="status"]').textContent).toBe("Ramu Kumar ko theka de diya. Kaam ho jaaye to card par likh dena.");
});

test("kaam pura (ek rakam) aur kaam hua (naap qty) → bill; seema badlo", async () => {
  await mount();
  await click(btn(/Chhote theke/));
  await click(btn("Kaam pura"));
  await click(btn("Haan, kaam pura"));
  expect(posts[0][0]).toBe("/chhota-theka/7/kaam");
  expect(posts[0][1].done).toBe(true);
  expect(document.querySelector('[role="status"]').textContent).toBe("₹1,000 ka bill ban gaya. Ab paisa de sakte ho.");

  await click(btn("Kaam hua likho"));
  await click(btn("Save karo"));
  expect(document.querySelector('[role="alert"]').textContent).toBe("Kitna kaam hua, wo likho.");
  await type("Kitna kaam hua? (sqft)", "400");
  await click(btn("Save karo"));
  expect(posts[1]).toEqual(["/chhota-theka/8/kaam", expect.objectContaining({ qty: 400, close: false })]);
  expect(document.querySelector('[role="status"]').textContent).toBe("₹4,800 ka bill approval me gaya (seema ₹5,000 se upar).");

  await click(btn("Seema badlo"));
  await type("Seema per theka (₹)", "2500");
  await click(btn("Save karo"));
  expect(posts[2]).toEqual(["/chhota-theka/setting", { limit: 2500 }]);
});

test("server par abhi nahi → line nahi; entry ka adhikar nahi → button nahi", async () => {
  api.get.mockImplementation(() => Promise.resolve({ success: false, code: "CHHOTA_THEKA_PENDING", message: "x" }));
  await mount();
  expect(box.textContent).toBe("");
  await act(async () => root.unmount()); box.remove();
  can = { create: false, set_limit: false };
  api.get.mockImplementation((url) => Promise.resolve({ success: true, data: /status=open/.test(url) ? [LUMP] : [], limit: 5000, can }));
  await mount();
  await click(btn(/Chhote theke/));
  expect(btn("＋ Chhota theka")).toBeUndefined();
  expect(btn("Kaam pura")).toBeUndefined();
  expect(btn("Seema badlo")).toBeUndefined();
});

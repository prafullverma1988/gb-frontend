// RKU-005 (6 Dec 2026, Prafull: "PM hi incharge") — Company ka din me Location / Incharge (PM) ka filter.
// Chuno → usi ?city= &pm= se din dobara; WhatsApp text bhi wahi; "Filter hatao"; browser me yaad.
import { act } from "react";
import { createRoot } from "react-dom/client";
import api from "../../config/api";
import { loadFullPack, setLang } from "../../i18n";
import CompanyDay from "./CompanyDay";

jest.mock("../../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "http://x", getToken: () => "tok" };
});
jest.mock("../../components/PdfModal", () => () => null);
global.IS_REACT_ACT_ENVIRONMENT = true;

const FACETS = { cities: [{ value: "Durg", n: 1 }, { value: "Naya Raipur", n: 2 }, { value: "__none", n: 1 }], pms: [{ value: "Kapil", n: 2 }, { value: "Ramesh", n: 1 }] };
const dayData = (filter) => ({ date: "2026-12-05", projects_active: 0, projects_total: 4, totals: {}, projects: [], quiet_projects: [], offsite: {}, facets: FACETS, filter });

let root, box;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const mount = async () => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<CompanyDay />); });
  await flush();
};
const change = async (el, value) => {
  const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
  set.call(el, value);
  await act(async () => { el.dispatchEvent(new Event("change", { bubbles: true })); });
  await flush();
};

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
beforeEach(() => {
  localStorage.clear();
  api.get.mockImplementation((url) => {
    if (url.startsWith("/dpr/company/day/text")) return Promise.resolve({ success: true, data: { text: "x" } });
    const f = /[?&](city|pm)=/.test(url);
    return Promise.resolve({ success: true, data: dayData(f ? { city: "Naya Raipur", pm: null } : null) });
  });
  Object.assign(navigator, { clipboard: { writeText: () => Promise.resolve() } });
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

test("Location chuno → ?city= se dobara; WhatsApp text bhi wahi; note; Filter hatao", async () => {
  await mount();
  expect(api.get.mock.calls[0][0]).toMatch(/^\/dpr\/company\/day\?date=\d{4}-\d{2}-\d{2}$/);
  const loc = box.querySelector('select[aria-label="Location"]');
  expect([...loc.options].map((o) => o.textContent)).toEqual(["Sab location", "Durg (1)", "Naya Raipur (2)", "Likha nahi (1)"]);
  await change(loc, "Naya Raipur");
  const last = api.get.mock.calls.map((c) => c[0]).filter((u) => u.startsWith("/dpr/company/day?")).pop();
  expect(last).toMatch(/&city=Naya%20Raipur$/);
  expect(box.textContent).toMatch(/Sirf chuni hui site dikh rahi hain/);
  expect(JSON.parse(localStorage.getItem("coday_site_filter"))).toEqual({ city: "Naya Raipur", pm: "" });

  const wa = [...box.querySelectorAll("button")].find((b) => /WhatsApp/i.test(b.textContent));
  await act(async () => { wa.click(); });
  await flush();
  expect(api.get.mock.calls.map((c) => c[0])).toContainEqual(expect.stringMatching(/^\/dpr\/company\/day\/text\?date=.*&city=Naya%20Raipur$/));

  const clear = [...box.querySelectorAll("button")].find((b) => b.textContent === "Filter hatao");
  await act(async () => { clear.click(); });
  await flush();
  expect(api.get.mock.calls.map((c) => c[0]).filter((u) => u.startsWith("/dpr/company/day?")).pop()).toMatch(/\?date=[\d-]+$/);
});

test("Incharge (PM) — pichhla filter browser se yaad", async () => {
  localStorage.setItem("coday_site_filter", JSON.stringify({ city: "", pm: "Kapil" }));
  await mount();
  expect(api.get.mock.calls[0][0]).toMatch(/&pm=Kapil$/);
  expect(box.querySelector('select[aria-label="Incharge (PM)"]').value).toBe("Kapil");
});

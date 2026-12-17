// Design → "Project-wise drawing" (17 Dec 2026): bina list wale project bhi,
// aur Design → Edit wala yahin Library ki list se tick (ek-ek / sab / category).
import { act } from "react";
import { createRoot } from "react-dom/client";
import DesignNeedsTab from "./DesignNeedsTab";
import api from "../config/api";
import { loadFullPack } from "../i18n";

jest.mock("../config/api", () => ({ __esModule: true, default: { drawingNeeds: { options: jest.fn(), save: jest.fn(), summary: jest.fn() } } }));
let mockEdit = true, mockCreate = true;
jest.mock("../utils/perms", () => ({ can: (m, a) => (a === "edit" ? mockEdit : mockCreate) }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const LISTED = { project_id: 7, project_name: "Pawan ji raheja ambara", city: "Raipur", project_status: "ongoing", saved: true,
  total: 3, pending: 1, uploaded: 1, revision: 0, approved: 1, items: [
    { title: "GF PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", status: "approved", drawing_id: 9, version: "v1" },
    { title: "FF PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", status: "uploaded", drawing_id: 10, version: "v1" },
    { title: "TOWER DETAIL", category: "civil structure", drawing_type: "2D PLAN", status: "pending", drawing_id: null, version: null },
  ] };
const UNSET = (id, name, city = "Bhilai") => ({ project_id: id, project_name: name, city, project_status: "ongoing", saved: false,
  total: 0, pending: 0, uploaded: 0, revision: 0, approved: 0, items: [] });
const ROWS = [LISTED, UNSET(8, "Sharma ji house"), UNSET(9, "Verma villa", "Durg")];
const IT = (title, category, o = {}) => ({ key: title, title, category, drawing_type: "2D PLAN", title_id: 1, required: false, suggested: false, ...o });
const OPTS = (pid, required = []) => ({ success: true, data: { project_id: pid, saved: required.length > 0, items: [
  IT("GF PLAN", "HOUSE PLAN"), IT("FF PLAN", "HOUSE PLAN"), IT("COLUMN LAYOUT", "civil structure"), IT("TOWER DETAIL", "civil structure"),
].map((i) => ({ ...i, required: required.includes(i.title) })) } });

let root, host;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const tick = (name) => [...host.querySelectorAll('input[type="checkbox"]')].find((el) => el.getAttribute("aria-label") === name);
const btns = (re) => [...host.querySelectorAll("button")].filter((b) => re.test(b.textContent));
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };
const rowOf = (name) => [...host.querySelectorAll('[data-testid="dneed-prow"]')].find((r) => r.textContent.includes(name));
const names = () => [...host.querySelectorAll('[data-testid="dneed-prow"]')].map((r) => r.textContent);
const show = async () => { await act(async () => { root.render(<DesignNeedsTab refreshKey={1} onUpload={jest.fn()} />); }); await flush(); };
const type = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); }); await flush(); };

beforeAll(() => loadFullPack());
beforeEach(() => {
  mockEdit = true; mockCreate = true; jest.clearAllMocks();
  api.drawingNeeds.summary.mockResolvedValue({ success: true, data: ROWS });
  api.drawingNeeds.save.mockImplementation(async (pid, items) => ({ success: true, data: { project_id: pid, saved: items.length > 0, items } }));
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("server se bina list wale project bhi maange jaate hain; chip: Baaki wale / List nahi bani / Sab", async () => {
  await show();
  expect(api.drawingNeeds.summary).toHaveBeenCalledWith(true);
  expect(host.querySelector('[data-testid="dneed-f-pending"]').textContent).toBe("Baaki wale · 1");
  expect(host.querySelector('[data-testid="dneed-f-unset"]').textContent).toBe("List nahi bani · 2");
  expect(host.querySelector('[data-testid="dneed-f-all"]').textContent).toBe("Sab · 3");
  expect(names().length).toBe(1);                                  // shuru me sirf baaki wale
  await click(host.querySelector('[data-testid="dneed-f-unset"]'));
  expect(names().length).toBe(2);
  expect(host.querySelectorAll('[data-testid="dneed-unset"]').length).toBe(2);
  await click(host.querySelector('[data-testid="dneed-f-all"]'));
  expect(names().length).toBe(3);
});

test("project khojo + city chip", async () => {
  await show();
  await click(host.querySelector('[data-testid="dneed-f-all"]'));
  await type(host.querySelector('input[aria-label="Project khojo"]'), "verma");
  expect(names().length).toBe(1);
  expect(names()[0]).toContain("Verma villa");
  await type(host.querySelector('input[aria-label="Project khojo"]'), "");
  await click(btns(/^Durg$/)[0]);
  expect(names().length).toBe(1);
  await type(host.querySelector('input[aria-label="Project khojo"]'), "zzz");
  expect(host.textContent).toContain("Is naam ka koi project nahi.");
});

test("bina list wala project kholte hi Library ki poori list — ek tick, category tick, Sab tick / Sab hatao, phir save", async () => {
  api.drawingNeeds.options.mockResolvedValue(OPTS(8));
  await show();
  await click(host.querySelector('[data-testid="dneed-f-unset"]'));
  await click(rowOf("Sharma ji house"));
  expect(api.drawingNeeds.options).toHaveBeenCalledWith(8);
  const count = () => host.querySelector('[data-testid="dneed-ed-count"]').textContent;
  expect(count()).toBe("0 tick · kul 4");
  await click(tick("GF PLAN"));
  expect(count()).toBe("1 tick · kul 4");
  const cat = tick("civil structure me sab tick");
  expect(cat.checked).toBe(false);
  await click(cat);                                             // poori category
  expect(tick("COLUMN LAYOUT").checked).toBe(true);
  expect(tick("TOWER DETAIL").checked).toBe(true);
  expect(count()).toBe("3 tick · kul 4");
  expect(tick("HOUSE PLAN me sab tick").indeterminate).toBe(true);   // aadha
  await click(tick("civil structure me sab tick"));            // dobara = category hat
  expect(tick("TOWER DETAIL").checked).toBe(false);
  await click(btns(/^Sab tick$/)[0]);
  expect(count()).toBe("4 tick · kul 4");
  await click(btns(/^Sab hatao$/)[0]);
  expect(count()).toBe("0 tick · kul 4");
  await click(tick("GF PLAN"));
  await click(tick("TOWER DETAIL"));
  api.drawingNeeds.summary.mockResolvedValue({ success: true, data: [LISTED, { ...UNSET(8, "Sharma ji house"), saved: true, total: 2, pending: 2, items: [] }, UNSET(9, "Verma villa", "Durg")] });
  await click(btns(/Drawing ki zaroorat save karo/)[0]);
  expect(api.drawingNeeds.save).toHaveBeenCalledWith(8, [
    { title: "GF PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", title_id: 1 },
    { title: "TOWER DETAIL", category: "civil structure", drawing_type: "2D PLAN", title_id: 1 },
  ]);
  expect(host.querySelector('[data-testid="dneed-flash"]').textContent).toBe("Sharma ji house — Save ho gaya — 2 drawing");
  expect(api.drawingNeeds.summary).toHaveBeenCalledTimes(2);     // list taaza
  expect(rowOf("Sharma ji house")).toBeTruthy();                  // save ke baad bhi dikhta rahe
});

test("list wale project me 'List badlo' — pehle se tay wali tick, apna naam bhi", async () => {
  api.drawingNeeds.options.mockResolvedValue(OPTS(7, ["GF PLAN", "FF PLAN", "TOWER DETAIL"]));
  await show();
  await click(rowOf("Pawan ji"));
  expect(host.textContent).toContain("3 chahiye · 1 approved · 1 upload hui · 0 wapas · 1 baaki");
  expect(host.querySelectorAll('[data-testid="dneed-pitem"]').length).toBe(1);   // Baaki wale chip → sirf baaki
  await click(btns(/^List badlo$/)[0]);
  expect(tick("GF PLAN").checked).toBe(true);
  expect(tick("COLUMN LAYOUT").checked).toBe(false);
  expect(tick("HOUSE PLAN me sab tick").checked).toBe(true);
  await click(tick("FF PLAN"));
  await type(host.querySelector('input[aria-label="Apna naam likho (Library me nahi hai)"]'), "  Elevation  3D ");
  await click(btns(/List me lo/)[0]);
  await click(btns(/Drawing ki zaroorat save karo/)[0]);
  expect(api.drawingNeeds.save).toHaveBeenCalledWith(7, [
    { title: "GF PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", title_id: 1 },
    { title: "TOWER DETAIL", category: "civil structure", drawing_type: "2D PLAN", title_id: 1 },
    { title: "Elevation 3D", category: null, drawing_type: null, title_id: null },
  ]);
});

test("Cancel: bina list wala project band ho jaata hai, kuch save nahi", async () => {
  api.drawingNeeds.options.mockResolvedValue(OPTS(9));
  await show();
  await click(host.querySelector('[data-testid="dneed-f-unset"]'));
  await click(rowOf("Verma villa"));
  expect(host.querySelector('[data-testid="dneed-editor"]')).toBeTruthy();
  await click(btns(/^Cancel$/)[0]);
  expect(host.querySelector('[data-testid="dneed-editor"]')).toBeNull();
  expect(api.drawingNeeds.save).not.toHaveBeenCalled();
});

test("Design → Edit nahi: tick ke button nahi, sirf haal; bina list wale par likha aata hai", async () => {
  mockEdit = false;
  await show();
  await click(rowOf("Pawan ji"));
  expect(btns(/^List badlo$/).length).toBe(0);
  await click(host.querySelector('[data-testid="dneed-f-unset"]'));
  await click(rowOf("Sharma ji house"));
  expect(api.drawingNeeds.options).not.toHaveBeenCalled();
  expect(host.textContent).toContain("Is project ki zaroori drawing abhi tay nahi hui.");
  expect(btns(/Library se tay karo/).length).toBe(0);
  expect(host.querySelectorAll('input[type="checkbox"]').length).toBe(0);
});

test("koi project list wala nahi → Baaki wale me rasta batata hai", async () => {
  api.drawingNeeds.summary.mockResolvedValue({ success: true, data: [UNSET(8, "Sharma ji house")] });
  await show();
  expect(host.textContent).toContain("Upar 'List nahi bani' dabao");
});

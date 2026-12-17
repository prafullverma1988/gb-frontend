// Zaroori drawing (16 Dec 2026): template load ka section + Design tab ka card.
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { TemplateNeedSection, ProjectNeedCard } from "./DrawingNeed";
import api from "../../config/api";
import { loadFullPack } from "../../i18n";

jest.mock("../../config/api", () => ({ __esModule: true, default: { drawingNeeds: { options: jest.fn(), list: jest.fn(), save: jest.fn() } } }));
let mockEdit = true, mockCreate = true;
jest.mock("../../utils/perms", () => ({ can: (m, a) => (a === "edit" ? mockEdit : mockCreate) }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const IT = (title, o = {}) => ({ key: title, title, category: "HOUSE PLAN", drawing_type: "2D PLAN", title_id: 1, required: false, suggested: false, ...o });
const OPTS = (saved, extra = {}) => ({ success: true, data: { project_id: 7, saved, template_set: true, ...extra, items: [
  IT("G.F PLAN", { suggested: true, required: saved }), IT("F.F PLAN", { suggested: true }), IT("TOWER DETAIL", { category: "civil structure", required: saved }),
] } });
const LISTED = { success: true, data: { project_id: 7, saved: true, counts: { total: 3, pending: 1, uploaded: 1, revision: 0, approved: 1 }, items: [
  { id: 1, title: "G.F PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", status: "approved", drawing_id: 9, version: "v1" },
  { id: 2, title: "F.F PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", status: "uploaded", drawing_id: 10, version: "v1" },
  { id: 3, title: "TOWER DETAIL", category: "civil structure", drawing_type: "2D PLAN", status: "pending", drawing_id: null, version: null },
] } };
let root, host;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const tick = (name) => [...host.querySelectorAll('input[type="checkbox"]')].find((el) => el.getAttribute("aria-label") === name);
const btns = (re) => [...host.querySelectorAll("button")].filter((b) => re.test(b.textContent));
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };
const show = async (el) => { await act(async () => { root.render(el); }); await flush(); };

beforeAll(() => loadFullPack());
beforeEach(() => {
  mockEdit = true; mockCreate = true; jest.clearAllMocks();
  api.drawingNeeds.save.mockImplementation(async (pid, items) => ({ success: true, data: { ...LISTED.data, items: items.map((x, i) => ({ id: i + 1, ...x, status: "pending" })) } }));
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("template load: template wali drawing pehle se tick, Apply par wahi save hoti hain", async () => {
  api.drawingNeeds.options.mockResolvedValue(OPTS(false));
  const ref = createRef();
  await show(<TemplateNeedSection projectId={7} template="house-g-plus-1" groups={["TOWER"]} saveRef={ref} />);
  expect(api.drawingNeeds.options).toHaveBeenCalledWith(7, "house-g-plus-1", "TOWER");
  expect(host.textContent).toContain("Is project me kaun si drawing chahiye");
  expect(host.textContent).toContain("2 tick · kul 3");
  expect(host.textContent).toContain("Library → Task Templates me is template ke liye tay hain");
  await click(btns(/List dekho/)[0]);
  expect(tick("G.F PLAN").checked).toBe(true);
  expect(tick("TOWER DETAIL").checked).toBe(false);
  await click(tick("TOWER DETAIL"));            // user ne badla
  await click(tick("F.F PLAN"));
  await act(async () => { await ref.current(); });   // "Apply Template" yahi bulata hai
  expect(api.drawingNeeds.save).toHaveBeenCalledWith(7, [
    { title: "G.F PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", title_id: 1 },
    { title: "TOWER DETAIL", category: "civil structure", drawing_type: "2D PLAN", title_id: 1 },
  ]);
});

test("template load: 'Drawing ki zaroorat save karo' button se bhi save", async () => {
  api.drawingNeeds.options.mockResolvedValue(OPTS(false, { template_set: false }));
  await show(<TemplateNeedSection projectId={7} template="house-g-plus-1" saveRef={createRef()} />);
  expect(host.textContent).toContain("Library me abhi tay nahi");
  await click(btns(/Drawing ki zaroorat save karo/)[0]);
  expect(api.drawingNeeds.save).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain("Save ho gaya — 2 drawing");
});

test("template load: project ki list pehle se save ho to wahi tick; template badalne par user ke tick nahi mit'te jab tak haath na lagaye", async () => {
  api.drawingNeeds.options.mockResolvedValue(OPTS(true));
  await show(<TemplateNeedSection projectId={7} template="house-g-plus-1" saveRef={createRef()} />);
  await click(btns(/List dekho/)[0]);
  expect(tick("G.F PLAN").checked).toBe(true);
  expect(tick("TOWER DETAIL").checked).toBe(true);
  expect(tick("F.F PLAN").checked).toBe(false);
  await click(btns(/Template wale tick lagao/)[0]);
  expect(tick("F.F PLAN").checked).toBe(true);
  expect(tick("TOWER DETAIL").checked).toBe(false);
});

test("template load: Design → Edit na ho to tick band, Save nahi, Apply par kuch save nahi", async () => {
  mockEdit = false;
  api.drawingNeeds.options.mockResolvedValue(OPTS(false));
  const ref = createRef();
  await show(<TemplateNeedSection projectId={7} template="house-g-plus-1" saveRef={ref} />);
  expect(host.textContent).toContain("Design → Edit tick hai");
  expect(btns(/Drawing ki zaroorat save karo/).length).toBe(0);
  await act(async () => { await ref.current(); });
  expect(api.drawingNeeds.save).not.toHaveBeenCalled();
});

test("Design tab ka card: ginti, haal, aur sirf baaki wali par Upload", async () => {
  api.drawingNeeds.list.mockResolvedValue(LISTED);
  const onUpload = jest.fn();
  await show(<ProjectNeedCard projectId={7} refreshKey="a" onUpload={onUpload} />);
  expect(host.querySelector('[data-testid="dneed-card-line"]').textContent).toBe("3 chahiye · 1 approved · 1 upload hui · 0 wapas · 1 baaki");
  await click(btns(/List dekho/)[0]);
  expect(host.querySelectorAll('[data-testid="dneed-row"]').length).toBe(3);
  const up = btns(/^Upload$/);
  expect(up.length).toBe(1);
  await click(up[0]);
  expect(onUpload).toHaveBeenCalledWith(expect.objectContaining({ title: "TOWER DETAIL", category: "civil structure" }));
});

test("Design tab ka card: List badlo — tick hatao, apna naam lo, save", async () => {
  api.drawingNeeds.list.mockResolvedValue(LISTED);
  api.drawingNeeds.options.mockResolvedValue(OPTS(true));
  await show(<ProjectNeedCard projectId={7} refreshKey="a" />);
  await click(btns(/List badlo/)[0]);
  expect(api.drawingNeeds.options).toHaveBeenCalledWith(7);
  expect(tick("G.F PLAN").checked).toBe(true);
  await click(tick("TOWER DETAIL"));
  const input = host.querySelector('input[aria-label="Apna naam likho (Library me nahi hai)"]');
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "  Elevation  3D "); input.dispatchEvent(new Event("input", { bubbles: true })); });
  await click(btns(/List me lo/)[0]);
  await click(btns(/Drawing ki zaroorat save karo/)[0]);
  expect(api.drawingNeeds.save).toHaveBeenCalledWith(7, [
    { title: "G.F PLAN", category: "HOUSE PLAN", drawing_type: "2D PLAN", title_id: 1 },
    { title: "Elevation 3D", category: null, drawing_type: null, title_id: null },
  ]);
});

test("Design tab ka card (17 Dec): Sab tick / Sab hatao + category ki heading ka tick", async () => {
  api.drawingNeeds.list.mockResolvedValue(LISTED);
  api.drawingNeeds.options.mockResolvedValue(OPTS(false));
  await show(<ProjectNeedCard projectId={7} refreshKey="a" />);
  await click(btns(/List badlo/)[0]);
  expect(host.textContent).toContain("0 tick · kul 3");
  await click(tick("HOUSE PLAN me sab tick"));
  expect(tick("G.F PLAN").checked).toBe(true);
  expect(tick("F.F PLAN").checked).toBe(true);
  expect(tick("TOWER DETAIL").checked).toBe(false);
  expect(host.textContent).toContain("2 tick · kul 3");
  await click(btns(/^Sab tick$/)[0]);
  expect(host.textContent).toContain("3 tick · kul 3");
  await click(btns(/^Sab hatao$/)[0]);
  expect(host.textContent).toContain("0 tick · kul 3");
});

test("template load: category ki heading ka tick sirf Design → Edit wale ko", async () => {
  api.drawingNeeds.options.mockResolvedValue(OPTS(false));
  await show(<TemplateNeedSection projectId={7} template="house-g-plus-1" saveRef={createRef()} />);
  await click(btns(/List dekho/)[0]);
  await click(tick("civil structure me sab tick"));
  expect(tick("TOWER DETAIL").checked).toBe(true);
  expect(host.textContent).toContain("3 tick · kul 3");
  mockEdit = false;
  await show(<TemplateNeedSection projectId={8} template="house-g-plus-1" saveRef={createRef()} />);
  expect(tick("civil structure me sab tick")).toBeUndefined();
});

test("Design tab ka card: tay nahi + Edit nahi → card nahi dikhta; Edit ho to 'Library se tay karo'", async () => {
  api.drawingNeeds.list.mockResolvedValue({ success: true, data: { project_id: 7, saved: false, items: [], counts: { total: 0 } } });
  mockEdit = false;
  await show(<ProjectNeedCard projectId={7} refreshKey="a" />);
  expect(host.querySelector('[data-testid="dneed-card"]')).toBeNull();
  mockEdit = true;
  await show(<ProjectNeedCard projectId={7} refreshKey="b" />);
  expect(host.textContent).toContain("Is project ki zaroori drawing abhi tay nahi hui");
  expect(btns(/Library se tay karo/).length).toBe(1);
});

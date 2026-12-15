// Library → Task Templates (16 Dec 2026): tick se template chalu / band.
import { act } from "react";
import { createRoot } from "react-dom/client";
import TaskTemplateLibrary from "./TaskTemplateLibrary";
import api from "../../config/api";
import { loadFullPack } from "../../i18n";

jest.mock("../../config/api", () => ({ __esModule: true, default: { taskTemplates: { listAll: jest.fn(), setEnabled: jest.fn(), items: jest.fn() } } }));
let mockMayEdit = true;
jest.mock("../../utils/perms", () => ({ can: () => mockMayEdit }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const G1 = "Residential House G+1";
const GTS = "Residential House G + Tower — Structure";
const LIST = [
  { id: "house-g-plus-1", name: G1, category: "Residential Construction", tags: ["house"], is_system: true, enabled: true, activity_count: 242, total_duration_days: 263, description: "Poora ghar" },
  { id: "house-g-tower-structure", name: GTS, category: "Residential Construction", tags: ["house", "structure"], is_system: true, enabled: false, activity_count: 113, total_duration_days: 119 },
  { id: "villa-4bhk", name: "Villa 4BHK", category: "Villa", tags: [], enabled: true, activity_count: 80 },
];
let root, host;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const tick = (name) => [...host.querySelectorAll('input[type="checkbox"]')].find((el) => el.getAttribute("aria-label") === name);
const btns = (re) => [...host.querySelectorAll("button")].filter((b) => re.test(b.textContent));
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };
const mount = async () => { await act(async () => { root.render(<TaskTemplateLibrary />); }); await flush(); };

beforeAll(() => loadFullPack());
beforeEach(() => {
  mockMayEdit = true;
  jest.clearAllMocks();
  api.taskTemplates.listAll.mockResolvedValue({ success: true, data: LIST.map((x) => ({ ...x })) });
  api.taskTemplates.setEnabled.mockResolvedValue({ success: true });
  api.taskTemplates.items.mockResolvedValue({ success: true, data: [
    { no: "1", name: "Civil", depth: 0 }, { no: "1.1", name: "Footing", depth: 1 },
    { no: "1.1.1", name: "Excavation", depth: 2, duration_days: 3, deps: [], role: "Site Engineer" },
    { no: "1.1.2", name: "PCC", depth: 2, duration_days: 1, deps: [{ predecessor_no: "1.1.1", dep_type: "FS", lag_days: 2 }], optional_group: "RWH" },
  ] });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("list aati hai — chalu / band, ginti aur Structure ka nishaan", async () => {
  await mount();
  expect(tick(G1).checked).toBe(true);
  expect(tick(GTS).checked).toBe(false);
  const text = host.textContent;
  expect(text).toContain("2 chalu · kul 3");
  expect(text).toContain("113 kaam · ~119 din");
  expect(text).toContain("Sirf structure (plaster tak)");
  expect(text).toContain("Individual builder — ghar");
  expect(text).toContain("Aur template");
});

test("tick lagane par server ko sahi slug jaata hai", async () => {
  await mount();
  await click(tick(GTS));
  expect(api.taskTemplates.setEnabled).toHaveBeenCalledWith("house-g-tower-structure", true);
  expect(tick(GTS).checked).toBe(true);
  expect(host.textContent).toContain("3 chalu · kul 3");
});

test("server mana kare to tick wapas aur galti dikhe", async () => {
  api.taskTemplates.setEnabled.mockResolvedValue({ success: false, message: "Iski permission nahi hai" });
  await mount();
  await click(tick(G1));
  expect(api.taskTemplates.setEnabled).toHaveBeenCalledWith("house-g-plus-1", false);
  expect(host.querySelector('[data-testid="tlib-err"]').textContent).toBe("Iski permission nahi hai");
  expect(tick(G1).checked).toBe(true);
});

test("Library Edit na ho to tick band", async () => {
  mockMayEdit = false;
  await mount();
  expect(tick(G1).disabled).toBe(true);
  await click(tick(G1));
  expect(api.taskTemplates.setEnabled).not.toHaveBeenCalled();
  expect(host.textContent).toContain("Library → Edit ka adhikar");
});

test("Kaam dekho — kaam, din aur 'kiske baad' naam se", async () => {
  await mount();
  // hardcoded template (is_system nahi) par button nahi — uska items route nahi hai
  expect(btns(/Kaam dekho/)).toHaveLength(2);
  await click(btns(/Kaam dekho/)[0]);
  expect(api.taskTemplates.items).toHaveBeenCalledWith("house-g-plus-1");
  const list = host.querySelector('[data-testid="tlib-items-house-g-plus-1"]').textContent;
  expect(list).toContain("PCC");
  expect(list).toContain("Excavation +2");
  expect(list).toContain("Optional");
  expect(list).toContain("Site Engineer");
});

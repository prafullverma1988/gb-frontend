// Projects list ka "Setup" filter (1 Dec 2026): kisme Estimate / Budget / Task / Subcon WO / Stage
// Ledger bana hai ya nahi; chip par click = project usi tab par.
import { act } from "react";
import { createRoot } from "react-dom/client";
import api from "../config/api";
import { t, loadFullPack, setLang } from "../i18n";
import ProjectsPage from "./ProjectsModule";
import { setupMatch } from "./projectSetup";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "A" }),
    getWarehouseId: () => null, setWarehouseId: () => {} };
});
jest.mock("../utils/perms", () => ({ can: () => true, canAny: () => true, canEntry: () => true, currentUser: () => ({ id: 1, role: "admin" }) }));
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style, disabled, title }) => <select value={value} onChange={onChange} style={style} disabled={disabled} aria-label={title}>{children}</select> }));
// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root, box;
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => {}); };
const mount = async (el) => { box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box); await act(async () => { root.render(el); }); await flush(); };
afterEach(() => { if (root) act(() => root.unmount()); if (box) box.remove(); root = null; box = null; });
beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); localStorage.setItem("gb_user", JSON.stringify({ id: 1, role: "admin" })); });

test("setupMatch: bana / nahi bana; stage me juda / nahi / bina stage line", () => {
  expect(setupMatch("All", {})).toBe(true);
  expect(setupMatch("estimate:yes", { estimate: 2 })).toBe(true);
  expect(setupMatch("estimate:no", { estimate: 2 })).toBe(false);
  expect(setupMatch("estimate:no", undefined)).toBe(true);            // server row nahi = kuch nahi bana
  expect(setupMatch("stage:yes", { stage_lines: 10, stage_linked: 4 })).toBe(true);
  expect(setupMatch("stage:no", { stage_lines: 10, stage_linked: 0 })).toBe(true);
  expect(setupMatch("stage:part", { stage_lines: 10, stage_linked: 4 })).toBe(true);
  expect(setupMatch("stage:part", { stage_lines: 10, stage_linked: 10 })).toBe(false);
});

const P = (id, name) => ({ id, name, client_name: "C" + id, city: "Bhilai", status: "ongoing", progress_pct: 0, boq_value: 0, spent: 0 });
test("Projects: Setup dropdown — 'Estimate nahi bana' par sirf wahi; chip se project Budget tab par", async () => {
  api.get.mockImplementation(async (url) => {
    if (url === "/projects") return { success: true, data: [P(1, "Ajay Agrawal"), P(2, "Manish Ghughwa"), P(3, "Rahul Patel")] };
    if (url === "/projects/setup-status") return { success: true, data: { keys: ["estimate", "budget", "task", "wo", "stage"], projects: {
      2: { estimate: 1, budget: 4, task: 60, wo: 2, stage_lines: 20, stage_linked: 12 },
      3: { task: 15 },
    } } };
    if (url === "/projects/my-todo-count") return { success: true, data: { count: 0 } };
    return { success: true, data: [] };
  });
  const onSel = jest.fn();
  await mount(<ProjectsPage onSelectProject={onSel} />);
  const names = () => ["Ajay Agrawal", "Manish Ghughwa", "Rahul Patel"].filter((n) => document.body.textContent.includes(n));
  expect(names()).toHaveLength(3);
  expect(document.querySelector("[data-testid=setup-chips]")).toBeNull();      // filter nahi = chip nahi

  const sel = document.querySelector(`select[aria-label="${t("projects.setup_title")}"]`);
  expect(sel).not.toBeNull();
  expect([...sel.options].map((o) => o.value)).toEqual(["All", "estimate:yes", "estimate:no", "budget:yes", "budget:no", "task:yes", "task:no",
    "wo:yes", "wo:no", "stage:yes", "stage:no", "stage:part"]);
  const choose = async (v) => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, v);
    await act(async () => { sel.dispatchEvent(new Event("change", { bubbles: true })); });
    await flush();
  };
  await choose("estimate:no");
  expect(names()).toEqual(["Ajay Agrawal", "Rahul Patel"]);
  expect(document.querySelectorAll("[data-testid=setup-chips]").length).toBe(2);
  expect(document.body.textContent).not.toMatch(/projects\.setup_[a-z_]+/);

  await choose("stage:part");
  expect(names()).toEqual(["Manish Ghughwa"]);
  expect(document.querySelector("[data-setup-chip=stage]").textContent).toContain("12/20");

  // Chip par click = project usi tab par (card ka click nahi)
  await act(async () => { document.querySelector("[data-setup-chip=budget]").dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  expect(onSel).toHaveBeenCalledTimes(1);
  expect(onSel.mock.calls[0][0]).toMatchObject({ id: 2, initialTab: "budget" });
});

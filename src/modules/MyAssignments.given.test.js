// My Assignments → Work: "Mujhe mila" | "Maine diya" (29 Nov 2026). Backend scope=given pehle se tha.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { TodoDrawer } from "./ProjectsModule";
import api from "../config/api";
import { t, loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 5, role: "site_engineer", name: "Ramesh" }),
    getWarehouseId: () => null, setWarehouseId: () => {} };
});
jest.mock("../utils/perms", () => ({ can: () => false, canAny: () => false, canEntry: () => true, currentUser: () => ({ id: 5, role: "site_engineer" }) }));
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style }) => <select value={value} onChange={onChange} style={style}>{children}</select> }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root, box;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const btn = (txt) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === txt);
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };

const MINE = [{ id: 1, title: "Cement mangao", assigned_by: 9, assigned_by_name: "Sunny", assigned_to: 5, assigned_name: "Ramesh", done: false, photo_urls: [] }];
const GIVEN = [{ id: 2, title: "Shuttering check", assigned_by: 5, assigned_by_name: "Ramesh", assigned_to: 7, assigned_name: "Mohan", done: false, photo_urls: [] }];

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
beforeEach(() => {
  localStorage.setItem("gb_user", JSON.stringify({ id: 5, role: "site_engineer", name: "Ramesh" }));
  api.get.mockImplementation(async (url) => {
    if (url === "/work-items?scope=mine") return { success: true, data: MINE };
    if (url === "/work-items?scope=given") return { success: true, data: GIVEN };
    if (url.startsWith("/entry-edit/mode")) return { success: true, data: { mode: "none", why: "not_own", window: "2", window_label: "2 ghante", lock: null, pending: null } };
    return { success: true, data: [] };
  });
});
afterEach(() => { act(() => root.unmount()); box.remove(); });

test("Work: pehle 'Mujhe mila' (scope=mine); 'Maine diya' par scope=given + 'Kisko diya'", async () => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<TodoDrawer todos={[]} loading={false} onClose={() => {}} onSelectProject={() => {}} />); });
  await flush();
  expect(api.get).toHaveBeenCalledWith("/work-items?scope=mine");
  const workTab = [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("Work ("));
  await click(workTab);
  expect(btn(t("projects.wk_scope_mine"))).toBeTruthy();
  expect(document.body.textContent).toContain("Cement mangao");
  expect(document.body.textContent).toContain(t("projects.wk_by", { name: "Sunny" }));

  await click(btn(t("projects.wk_scope_given")));
  expect(api.get).toHaveBeenCalledWith("/work-items?scope=given");
  expect(document.body.textContent).toContain("Shuttering check");
  expect(document.body.textContent).toContain(t("projects.wk_to", { name: "Mohan" }));
  expect(document.body.textContent).not.toContain("Cement mangao");

  await click(btn(t("projects.wk_scope_mine")));
  expect(document.body.textContent).toContain("Cement mangao");
});

test("Maine diya: khaali ho to apna sandesh", async () => {
  api.get.mockImplementation(async (url) => (url === "/work-items?scope=given" ? { success: true, data: [] } : { success: true, data: url.includes("scope=mine") ? MINE : [] }));
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<TodoDrawer todos={[]} loading={false} onClose={() => {}} onSelectProject={() => {}} />); });
  await flush();
  await click([...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("Work (")));
  await click(btn(t("projects.wk_scope_given")));
  expect(document.body.textContent).toContain(t("projects.wk_none_given"));
});

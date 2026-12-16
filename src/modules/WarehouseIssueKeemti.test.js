// Store issue: "Zimmedari kis material ki" = "Sirf keemti" (16 Dec 2026, Prafull).
// Server har store row par zim_need (1/0) deta hai — Site ka zimmedar sirf keemti par zaroori.
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { NewIssueModal } from "./WarehouseModule";
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 7, role: "admin", name: "Store Wala" }),
    getWarehouseId: () => null, setWarehouseId: () => {} };
});
jest.mock("../utils/perms", () => ({ can: () => true, canAny: () => true, canEntry: () => true, currentUser: () => ({ id: 7, role: "admin" }) }));
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style, disabled }) => <select value={value} onChange={onChange} style={style} disabled={disabled}>{children}</select> }));
jest.mock("../components/ActivityLog", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/LibrarySelect", () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root, box;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const mount = async (el) => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(el); });
  await flush();
};
const text = () => document.body.textContent;

const STOCK = [
  { id: 11, name: "Cement OPC 53", unit: "Bag", qty: 100, rate: 380, zim_need: 1 },
  { id: 12, name: "Sand", unit: "CFT", qty: 500, rate: 40, zim_need: 0 },
];
const PROJECTS = [{ id: 116, name: "Kurud Road" }];
const USERS = [{ id: 33, name: "Ramesh Sahu" }];
const modal = (items, stock = STOCK) => <NewIssueModal stock={stock} projects={PROJECTS} users={USERS} onClose={() => {}} onSaved={() => {}}
  prefill={{ project_id: 116, items }} />;

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
beforeEach(() => { api.get.mockImplementation(async (url) => (String(url).includes("material-batches")
  ? { success: true, data: { batches: [], fifo_rate: 0, unit: "" } } : { success: true, data: [] })); api.post.mockResolvedValue({ success: false, message: "" }); });
afterEach(() => { act(() => root.unmount()); box.remove(); jest.clearAllMocks(); });

test("Sirf keemti: sirf Sand → zimmedar marzi", async () => {
  await mount(modal([{ material_name: "Sand", qty: 5 }]));
  expect(text()).toContain("Site ka zimmedar — marzi");
  expect(text()).toContain("Marzi — is issue me koi keemti material nahi");
  expect(text()).not.toContain("Site ka zimmedar *");
});

test("Sirf keemti: Cement + Sand → zimmedar zaroori, Cement ka naam", async () => {
  await mount(modal([{ material_name: "Cement OPC 53", qty: 5 }, { material_name: "Sand", qty: 5 }]));
  expect(text()).toContain("Site ka zimmedar *");
  expect(text()).toContain("Zaroori — Cement OPC 53 keemti hai");
});

test("Har material / purana server (zim_need nahi) → pehle jaisa zaroori", async () => {
  await mount(modal([{ material_name: "Sand", qty: 5 }], STOCK.map(({ zim_need, ...m }) => m)));
  expect(text()).toContain("Site ka zimmedar *");
  expect(text()).toContain("Zaroori — receive ke baad material isi ke zimme");
});

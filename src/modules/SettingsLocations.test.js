// Settings → Office & Store (14 Dec 2026, greenbox bhilai: "office me edit kaam nahi
// kar raha, aur office me asset / material bhi rehta hai").
// 1) Edit ka form usi row ke neeche khulta hai (pehle page ke sabse neeche tha).
// 2) Office par "Yahan saamaan bhi rehta hai" → office se juda ek store banta / band hota hai.
// 3) Store wala kadam fail ho to chup nahi — wajah dikhti hai, doosri location nahi banti.
import { act } from "react";
import { createRoot } from "react-dom/client";
import SettingsModule from "./SettingsModule";
import api from "../config/api";
import { loadFullPack } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "Admin" }) };
});
jest.mock("../components/PickSelect", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/MapPicker", () => ({ __esModule: true, default: () => null }));
jest.mock("./shared/RecycleBin", () => ({ __esModule: true, default: () => null }));
jest.mock("../utils/perms", () => ({ can: () => true, canAny: () => true, canEntry: () => true, currentUser: () => ({ id: 1, role: "admin" }) }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const G = (id, label, kind = "office") => ({ id, label, kind, project_id: null, active: 1, address: "pata", center_lat: "21.16", center_lng: "81.33", radius_m: 200, city_id: 84 });
let geo, whs, host, root;
beforeAll(() => loadFullPack());

beforeEach(() => {
  geo = [G(55, "Bhilai office"), G(56, "Raipur Office")];
  whs = [{ id: 71, name: "Main Store", geofence_id: null, is_active: 1, incharges: [], incharge_user_ids: [] }];
  api.get.mockImplementation((u) => Promise.resolve(
    u.startsWith("/geofences") ? { success: true, data: geo }
      : u.startsWith("/warehouse/warehouses") ? { success: true, data: whs }
        : u.startsWith("/warehouse/store-projects") ? { success: true, data: {} }
          : { success: true, data: [] }));
  for (const m of ["post", "put", "patch", "del"]) { api[m].mockReset(); api[m].mockResolvedValue({ success: true, data: { id: 900 } }); }
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const open = async () => { await act(async () => { root.render(<SettingsModule initialSection="locations" />); }); await flush(); };
const row = (id) => host.querySelector(`[data-testid="loc-row-${id}"]`);
const btn = (el, re) => [...el.querySelectorAll("button")].find((b) => re.test(b.textContent));
const click = async (el) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await flush(); };
const forms = () => host.querySelectorAll('[data-testid="loc-form"]');
const tick = () => host.querySelector('[data-testid="loc-stock"]');

test("Edit: form usi row ke andar khulta hai, dobara dabane par band", async () => {
  await open();
  expect(row(55).querySelector('[data-testid="loc-form"]')).toBeNull();
  await click(btn(row(55), /^Edit$/));
  expect(forms()).toHaveLength(1);
  expect(row(55).contains(forms()[0])).toBe(true);
  expect(forms()[0].querySelector("input:not([type=checkbox])").value).toBe("Bhilai office");
  await click(btn(row(56), /^Edit$/));
  expect(forms()).toHaveLength(1);
  expect(row(56).contains(forms()[0])).toBe(true);
  await click(btn(row(56), /^Edit$/));
  expect(row(56).contains(forms()[0])).toBe(false);
});

test("Office bina tick: sirf location badalti hai, store nahi banta", async () => {
  await open();
  await click(btn(row(55), /^Edit$/));
  expect(tick().checked).toBe(false);
  await click(btn(forms()[0], /Update Location/));
  expect(api.put).toHaveBeenCalledWith("/geofences/55", expect.objectContaining({ kind: "office", label: "Bhilai office" }));
  expect(api.post).not.toHaveBeenCalled();
  expect(api.patch).not.toHaveBeenCalled();
  expect(row(55).textContent).toContain("✓ Saved");
});

test("Office par saamaan ka tick: usi location se juda store banta hai", async () => {
  await open();
  await click(btn(row(55), /^Edit$/));
  await click(tick());
  await click(btn(forms()[0], /Update Location/));
  expect(api.post).toHaveBeenCalledWith("/warehouse/warehouses", expect.objectContaining({ name: "Bhilai office", geofence_id: 55 }));
});

test("Tick pehle se laga dikhta hai; hatane par stock ho to kuch save nahi hota", async () => {
  whs.push({ id: 80, name: "Bhilai office", geofence_id: 55, is_active: 1, incharges: [], incharge_user_ids: [] });
  api.patch.mockResolvedValue({ success: false, message: "Isme 3 asset pade hain" });
  await open();
  expect(host.querySelector('[data-testid="loc-stock-55"]')).not.toBeNull();
  expect(host.querySelector('[data-testid="loc-stock-56"]')).toBeNull();
  await click(btn(row(55), /^Edit$/));
  expect(tick().checked).toBe(true);
  await click(tick());
  await click(btn(forms()[0], /Update Location/));
  expect(api.patch).toHaveBeenCalledWith("/warehouse/warehouses/80", { is_active: 0 });
  expect(api.put).not.toHaveBeenCalled();
  expect(forms()[0].textContent).toContain("Isme 3 asset pade hain");
});

test("Band kiya hua office-store dobara tick par wahi chalu hota hai, naya nahi banta", async () => {
  whs.push({ id: 80, name: "Bhilai office", geofence_id: 55, is_active: 0, incharges: [], incharge_user_ids: [] });
  await open();
  await click(btn(row(55), /^Edit$/));
  expect(tick().checked).toBe(false);
  await click(tick());
  await click(btn(forms()[0], /Update Location/));
  expect(api.patch).toHaveBeenCalledWith("/warehouse/warehouses/80", expect.objectContaining({ is_active: 1 }));
  expect(api.post).not.toHaveBeenCalled();
});

test("Nayi location par store fail: wajah dikhe, dobara save par doosri location na bane", async () => {
  await open();
  const set = async (el, v) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const inp = (ph) => forms()[0].querySelector(`input[placeholder="${ph}"]`);
  await set(inp("e.g. Head Office"), "Durg office");
  await set(inp("21.25"), "21.1"); await set(inp("81.63"), "81.2");
  await click(tick());
  api.post.mockImplementation((u) => Promise.resolve(u === "/geofences" ? { success: true, data: { id: 900 } } : { success: false, message: "Is naam ka store pehle se hai" }));
  await click(btn(forms()[0], /Add Location/));
  expect(forms()[0].textContent).toContain("Is naam ka store pehle se hai");
  await click(btn(forms()[0], /Update Location/));
  expect(api.post.mock.calls.filter((c) => c[0] === "/geofences")).toHaveLength(1);
  expect(api.put).toHaveBeenCalledWith("/geofences/900", expect.anything());
});

test("Main Store par Jagah lagao: form usi ke neeche, purana store hi judta hai", async () => {
  await open();
  const b = [...host.querySelectorAll("button")].find((x) => /Jagah lagao|Add location/.test(x.textContent));
  await click(b);
  expect(b.parentElement.parentElement.contains(forms()[0])).toBe(true);
  expect(forms()).toHaveLength(1);
});

describe("Sites badlo: city filter + sab select", () => {
  const P = [[1, "Dev Ashish", "Raipur"], [2, "Ajay", "Raipur"], [3, "Rahul", "Bhilai"], [4, "Saurabh", "Bhilai"], [5, "test", null]]
    .map(([id, name, city_name]) => ({ id, name, city_name }));
  const start = async (projects = P) => {
    const base = api.get.getMockImplementation();
    api.get.mockImplementation((u) => (u === "/projects" ? Promise.resolve({ success: true, data: projects })
      : u.startsWith("/warehouse/store-projects") ? Promise.resolve({ success: true, data: { 80: [3] } }) : base(u)));
    whs.push({ id: 80, name: "Bhilai office", geofence_id: 55, is_active: 1, incharges: [], incharge_user_ids: [] });
    await open();
    await click(btn(row(55), /^Sites badlo$/));
  };
  const chipBtn = (re) => btn(host.querySelector('[data-testid="site-cities"]'), re);
  const all = () => host.querySelector('[data-testid="site-all"]');
  const save = () => click(btn(row(55), /^Save \(/));
  const sent = () => api.put.mock.calls.find((c) => c[0] === "/warehouse/warehouses/80/projects")[1].project_ids.sort();

  test("chip ginti ke saath, bina city wala aakhir me", async () => {
    await start();
    expect([...host.querySelectorAll('[data-testid="site-cities"] button')].map((b) => b.textContent))
      .toEqual(["Sab city (5)", "Bhilai (2)", "Raipur (2)", "City nahi lagi (1)"]);
    expect(all().indeterminate).toBe(true);
  });

  test("Raipur + sab select: Bhilai ka purana tick bana rehta hai", async () => {
    await start();
    await click(chipBtn(/^Raipur/));
    expect(row(55).textContent).not.toContain("Saurabh");
    await click(all());
    expect(all().checked).toBe(true);
    await save();
    expect(sent()).toEqual([1, 2, 3]);
  });

  test("sab select dobara: sirf dikh rahi city ke tick hatte hain", async () => {
    await start();
    await click(all());
    await click(chipBtn(/^Bhilai/));
    await click(all());
    await save();
    expect(sent()).toEqual([1, 2, 5]);
  });

  test("ek hi city ho to chip nahi", async () => {
    await start(P.slice(2, 4));
    expect(host.querySelector('[data-testid="site-cities"]')).toBeNull();
    expect(all()).not.toBeNull();
  });
});

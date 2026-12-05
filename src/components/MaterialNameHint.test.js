// Material ka naam likhte waqt sujhaav (5 Dec 2026, Prafull: "auto suggestion aaye
// taaki same naam dobara na bane"). Server ka jawab mock — yahan sirf dikhana,
// Save ki rok (onState) aur Wapas chalu karo dekhte hain.
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import MaterialNameHint from "./MaterialNameHint";
import api from "../config/api";
import { loadFullPack } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "Admin" }) };
});

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host, root;
const wait = async (ms) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
const click = async (el) => { if (!el) throw new Error("click: element nahi mila"); await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await wait(0); };
const btn = (re) => [...host.querySelectorAll("button")].find((b) => re.test(b.textContent.trim()));
const render = async (props) => { await act(async () => { root.render(<MaterialNameHint {...props} />); }); await wait(350); };

const TMT = { id: 7, name: "Tmt 16mm", unit: "Kg", category_name: "Steel", code: "MAT-007" };
beforeAll(() => loadFullPack());
beforeEach(() => {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  window.alert = jest.fn();
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("pehle se hai → laal dabba, Save band, 'Wahi kholo' wahi material deta hai", async () => {
  api.get.mockResolvedValue({ success: true, data: { same: TMT, hidden: null, similar: [] } });
  const onState = jest.fn(); const onPick = jest.fn();
  await render({ name: "tmt 16 mm", onState, onPick, pickLabel: "Wahi kholo" });
  expect(api.get).toHaveBeenCalledWith(expect.stringContaining("/library/materials/similar?name=tmt%2016%20mm"));
  expect(host.textContent).toContain("Tmt 16mm");
  expect(host.textContent).toContain("Library me pehle se hai");
  expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({ blocked: true }));
  await click(btn(/Wahi kholo/));
  expect(onPick).toHaveBeenCalledWith(TMT);
});

test("milte-julte sirf dikhte hain — Save nahi rukta", async () => {
  api.get.mockResolvedValue({ success: true, data: { same: null, hidden: null, similar: [TMT, { id: 8, name: "Tmt 12mm", unit: "Kg" }] } });
  const onState = jest.fn();
  await render({ name: "tmt", onState, onPick: () => {}, pickLabel: "Yahi lo" });
  expect(host.textContent).toContain("Tmt 16mm");
  expect(host.textContent).toContain("Tmt 12mm");
  expect(host.textContent).toContain("Similar material");
  expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({ blocked: false }));
});

test("hataya hua → 'Wapas chalu karo' restore bulata hai aur row deta hai", async () => {
  api.get.mockResolvedValue({ success: true, data: { same: null, hidden: TMT, similar: [] } });
  api.post.mockResolvedValue({ success: true, data: { ...TMT, base_rate: 60 } });
  const onState = jest.fn(); const onRestored = jest.fn();
  await render({ name: "Tmt 16mm", onState, onRestored });
  expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({ blocked: true }));
  await click(btn(/Wapas chalu karo/));
  expect(api.post).toHaveBeenCalledWith("/library/materials/7/restore", {});
  expect(onRestored).toHaveBeenCalledWith(expect.objectContaining({ id: 7, base_rate: 60 }));
});

test("1 akshar par server nahi bulate; edit me apna id bhejte hain", async () => {
  api.get.mockResolvedValue({ success: true, data: { same: null, hidden: null, similar: [] } });
  await render({ name: "t" });
  expect(api.get).not.toHaveBeenCalled();
  await render({ name: "Tmt 16mm", exceptId: 7 });
  expect(api.get).toHaveBeenCalledWith(expect.stringContaining("except_id=7"));
  expect(host.querySelector("[data-testid=mat-name-hint]")).toBeNull();
});

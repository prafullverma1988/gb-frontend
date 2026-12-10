// Fuel list me subcontractor ka naam (3 Dec 2026, Ratna Khanij) — entry khole bina.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { RefuelingTab, ReturnForm, refuelTotals } from "./FuelModule";
import api from "../config/api";
import { loadFullPack } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn(); api.get = jest.fn(); api.post = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin" }) };
});

// PickSelect (khojne wala dropdown) → seedha <select>, taaki test value set kar sake.
jest.mock("../components/PickSelect", () => ({ __esModule: true,
  default: ({ value, onChange, children, style, disabled }) => <select value={value} onChange={onChange} style={style} disabled={disabled}>{children}</select> }));

window.IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => loadFullPack());

test("pump se aur barrel se — dono me naam; machine wali entry waisi hi", async () => {
  const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host);
  // Aaj ka samay — Refuelling tab ab default is mahine ki entries dikhata hai (RKU-037).
  const at = new Date().toISOString();
  await act(async () => { root.render(<RefuelingTab onRefuel={() => {}}
    purchases={[{ id: 1, destination: "subcon", issued_to_party_id: 7, subcon_name: "Buddharam", equipment_text: "JCB 4532", vendor_name: "HP Pump", litres: 20, filled_at: at },
      { id: 2, destination: "equipment", equipment_name: "Roller 8111", vendor_name: "HP Pump", litres: 30, filled_at: at }]}
    issues={[{ id: 3, issued_to_party_id: 8, subcon_name: "Arvind Sahani", store_name: "Drum A", litres: 10, issued_at: at }]} />); });
  expect(host.textContent).toContain("Buddharam — JCB 4532");
  expect(host.textContent).toContain("Arvind Sahani");
  expect(host.textContent).toContain("Roller 8111");
  await act(async () => { root.unmount(); }); host.remove();
});

// ── RKU-036 / RKU-037 (10 Dec 2026): Machine se wapas + tareekh + jod ──

const mount = async (el) => {
  const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host);
  await act(async () => { root.render(el); });
  return { host, done: async () => { await act(async () => { root.unmount(); }); host.remove(); } };
};
const setVal = async (el, v) => {
  const proto = el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
};
const btnByText = (host, txt) => [...host.querySelectorAll("button")].find((b) => b.textContent.trim() === txt);

test("refuelTotals: machine me net (wapas minus), barrel alag, ginti", () => {
  const rows = [
    { _k: "purchase", destination: "equipment", litres: 50 },
    { _k: "purchase", destination: "store", litres: 200 },
    { _k: "purchase", destination: "subcon", litres: 20 },
    { _k: "issue", litres: 30 },
    { _k: "issue", litres: 10, issued_to_party_id: 8 },
    { _k: "issue", litres: -40, entry_kind: "return" },
  ];
  expect(refuelTotals(rows)).toEqual({ machine: 70, barrel: 200, n: 6 });
});

test("Refuelling: is mahine ki entries + jod; purani bahar; wapas wali amber −40 L, wajah ke saath", async () => {
  const now = new Date().toISOString();
  const old = "2020-01-05T05:00:00.000Z";
  const { host, done } = await mount(<RefuelingTab onRefuel={() => {}} onReturn={() => {}}
    purchases={[{ id: 1, destination: "equipment", equipment_name: "JCB 1", vendor_name: "HP", litres: 50, rate: 90, amount: 4500, filled_at: now },
      { id: 2, destination: "store", store_name: "Drum A", vendor_name: "HP", litres: 1000, rate: 90, amount: 90000, filled_at: now },
      { id: 9, destination: "equipment", equipment_name: "Purani JCB", vendor_name: "HP", litres: 77, filled_at: old }]}
    issues={[{ id: 3, store_name: "Drum A", equipment_name: "Roller 2", litres: 30, rate_used: 90, amount: 2700, issued_at: now },
      { id: 4, store_name: "Drum A", equipment_name: "JCB 1", litres: -40, rate_used: 90, amount: -3600, entry_kind: "return", return_reason: "breakdown", issued_at: now }]} />);
  const tot = host.querySelector("[data-testid='refuel-totals']").textContent;
  expect(tot).toContain("Machine me kul: 40 L");          // 50 + 30 − 40
  expect(tot).toContain("Barrel me aaya: 1,000 L");
  expect(tot).toContain("4 entry");
  expect(host.textContent).not.toContain("Purani JCB");
  expect(host.textContent).toContain("Machine → Barrel (wapas)");
  expect(host.textContent).toContain("−40 L");
  expect(host.textContent).toContain("Breakdown");
  // Sirf "Purchased" (fuel.kharida) — jod bhi usi ka
  await act(async () => { btnByText(host, "Purchased").click(); });
  expect(host.querySelector("[data-testid='refuel-totals']").textContent).toContain("Machine me kul: 50 L");
  // Tareekh peeche le jao → purani entry bhi
  const [fromIn] = host.querySelectorAll("input[type='date']");
  await setVal(fromIn, "2020-01-01");
  expect(host.textContent).toContain("Purani JCB");
  await done();
});

test("ReturnForm: wajah lazmi, 'Aur kuch' par note lazmi, phir POST /fuel/returns", async () => {
  api.get.mockResolvedValue({ success: true, data: { settings: {}, locations: [] } });   // photo policy
  api.post.mockResolvedValue({ success: true, data: { id: 50 } });
  const onSaved = jest.fn(), onClose = jest.fn();
  const { host, done } = await mount(<ReturnForm open onClose={onClose} onSaved={onSaved} storeId={5}
    stores={[{ id: 5, name: "Drum A", project_id: 1, project_name: "Site A", litres: 100 }]}
    equipment={[{ id: 21, name: "JCB 21", ownership: "Owned" }, { id: 24, name: "Kiraye wali", ownership: "Rented", fuel_responsibility: "rent_included" }]} />);
  const form = host.querySelector("[data-testid='fuel-return-form']");
  const [mSel, sSel] = form.querySelectorAll("select");
  expect([...mSel.options].map((o) => o.textContent)).not.toContain("Kiraye wali");
  expect(sSel.value).toBe("5");                              // ledger se aaye to drum pehle se
  await setVal(mSel, "21");
  await setVal(form.querySelector("input[inputmode='decimal']"), "40");
  await act(async () => { btnByText(host, "Wapas darj karo").click(); });
  expect(host.textContent).toContain("Wajah select karo");
  expect(api.post).not.toHaveBeenCalled();
  await act(async () => { btnByText(host, "Aur kuch").click(); });
  await act(async () => { btnByText(host, "Wapas darj karo").click(); });
  expect(host.textContent).toContain("note me likho");
  expect(api.post).not.toHaveBeenCalled();
  await setVal(form.querySelector("input[maxlength='300']"), "machine site se gayi");
  await act(async () => { btnByText(host, "Wapas darj karo").click(); });
  expect(api.post).toHaveBeenCalledTimes(1);
  const [url, body] = api.post.mock.calls[0];
  expect(url).toBe("/fuel/returns");
  expect(body).toMatchObject({ store_id: 5, equipment_id: 21, litres: 40, reason: "other", note: "machine site se gayi" });
  expect(body.issued_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:00$/);
  expect(onSaved).toHaveBeenCalled(); expect(onClose).toHaveBeenCalled();
  await done();
});

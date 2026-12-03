// Fuel list me subcontractor ka naam (3 Dec 2026, Ratna Khanij) — entry khole bina.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { RefuelingTab } from "./FuelModule";
import { loadFullPack } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn(); api.get = jest.fn(); api.post = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin" }) };
});

window.IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => loadFullPack());

test("pump se aur barrel se — dono me naam; machine wali entry waisi hi", async () => {
  const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host);
  const at = "2026-12-01T05:00:00.000Z";
  await act(async () => { root.render(<RefuelingTab onRefuel={() => {}}
    purchases={[{ id: 1, destination: "subcon", issued_to_party_id: 7, subcon_name: "Buddharam", equipment_text: "JCB 4532", vendor_name: "HP Pump", litres: 20, filled_at: at },
      { id: 2, destination: "equipment", equipment_name: "Roller 8111", vendor_name: "HP Pump", litres: 30, filled_at: at }]}
    issues={[{ id: 3, issued_to_party_id: 8, subcon_name: "Arvind Sahani", store_name: "Drum A", litres: 10, issued_at: at }]} />); });
  expect(host.textContent).toContain("Buddharam — JCB 4532");
  expect(host.textContent).toContain("Arvind Sahani");
  expect(host.textContent).toContain("Roller 8111");
  await act(async () => { root.unmount(); }); host.remove();
});

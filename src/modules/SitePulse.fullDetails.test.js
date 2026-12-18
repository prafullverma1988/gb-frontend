// RKU-040 (19 Dec 2026): Pulse ki "Aapke action ka intezaar" strip me "View Full Details" —
// project wali approval par project khule; bina project wali (company ka payment request)
// par button pehle kuch nahi karta tha — ab wahi card me poori jaankari + "Open in Approvals".
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SitePulseDrawer } from "./ProjectsModule";
import { loadFullPack } from "../i18n";

const PENDING = [
  { id: 11, _request_id: 11, _source: "payment_request", module: "Payment Request", ref_no: "PR-11", title: "Office rent", amount: 25000,
    project_id: null, project_name: "", submitted_by_name: "Ajit", notes: "December ka kiraya", current_level: 1, max_level: 2, created_at: "2026-12-18T10:00:00Z" },
  { id: 12, _request_id: 12, _source: "material_request", module: "Material Request", ref_no: "MR-12", title: "Cement", amount: 0,
    project_id: 116, project_name: "Ratna Road", submitted_by_name: "Ramesh" },
];
jest.mock("../config/api", () => {
  const api = jest.fn(() => Promise.resolve({ success: true, data: [] }));
  api.get = (u) => Promise.resolve(String(u).startsWith("/approvals/pending")
    ? { success: true, data: PENDING }
    : { success: true, data: { feed: [], projects: [] } });
  api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api };
});

global.IS_REACT_ACT_ENVIRONMENT = true;
let root, box;
beforeAll(() => loadFullPack());
afterEach(async () => { await act(async () => { root.unmount(); }); box.remove(); });
const mount = async (props) => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(<SitePulseDrawer onClose={() => {}} {...props}/>); });
  await act(async () => {}); await act(async () => {});
};
const btns = () => [...document.querySelectorAll('[data-testid="pulse-full-details"]')];
const click = async (el) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };

test("project wali approval: View Full Details us project ka tab kholta hai", async () => {
  const onSelectProject = jest.fn();
  await mount({ onSelectProject });
  expect(btns()).toHaveLength(2);
  await click(btns()[1]);
  expect(onSelectProject).toHaveBeenCalledWith({ id: 116, name: "Ratna Road", initialTab: "material" });
});

test("bina project wali approval: button details kholta hai aur Approvals tak le jaata hai", async () => {
  const onSelectProject = jest.fn(); const onOpenApprovals = jest.fn();
  await mount({ onSelectProject, onOpenApprovals });
  expect(document.querySelector('[data-testid="pulse-appr-details"]')).toBeNull();
  await click(btns()[0]);
  expect(onSelectProject).not.toHaveBeenCalled();
  const det = document.querySelector('[data-testid="pulse-appr-details"]');
  expect(det).not.toBeNull();
  expect(det.textContent).toContain("PR-11");
  expect(det.textContent).toContain("December ka kiraya");
  expect(det.textContent).toContain("Ajit");
  const open = [...det.querySelectorAll("button")].find((b) => /Approvals/.test(b.textContent));
  await click(open);
  expect(onOpenApprovals).toHaveBeenCalledWith("approvals");

});

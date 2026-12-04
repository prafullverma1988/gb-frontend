/* Issue slip ka serial (RKU SL 36) + Punch In / Out ke map link (SL 28). */
import React, { act } from "react";
import { createRoot } from "react-dom/client";

let mockPost = [];
let mockAns = {};
let mockDup = null;
jest.mock("../config/api", () => ({ __esModule: true, default: {
  post: (u, b) => { mockPost.push([u, b]); return Promise.resolve(mockAns[b.photo_url] || null); },
  get: () => Promise.resolve({ success: true, data: { dup: mockDup } }),
} }));
import IssueSlipNo, { useIssueSlip } from "./IssueSlipNo";
import PunchPlaces from "./PunchPlaces";
import { t } from "../i18n";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let out, el, root;
function Box(p) { const s = useIssueSlip(p); out = s; return <IssueSlipNo s={s} />; }
const show = async (node) => { await act(async () => { root.render(node); }); await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); };
beforeEach(() => { mockPost = []; mockAns = {}; mockDup = null; el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); });
afterEach(async () => { await act(async () => root.unmount()); el.remove(); });

test("photo se number, dohra ho to hint; modal dobara khule to saaf", async () => {
  mockAns = { a: { success: true, data: { read: { slip_no: "195" }, dup: { no: "ISS-9" } } } };
  await show(<Box urls={["a"]} whId="3" />);
  expect(mockPost).toEqual([["/warehouse/read-issue-slip", { photo_url: "a", warehouse_id: 3 }]]);
  expect(out.value).toBe("195");
  expect(el.textContent).toContain(t("warehouse.slipno_dup", { no: "195", ref: "ISS-9" }));
  await show(<Box urls={["a"]} whId="3" open={false} />);
  await show(<Box urls={[]} whId="3" open />);
  expect(out.value).toBe(null);
});

test("haath ka likha nahi badalta; asset me saaman ki photo par chup", async () => {
  await show(<Box urls={[]} />);
  await act(async () => { out.setNo("77"); });
  await show(<Box urls={["a"]} />);
  expect(mockPost).toHaveLength(0);
  await act(async () => { out.setNo(""); });
  mockAns = { b: { success: false, not_slip: true, message: "slip nahi" } };
  await show(<Box urls={["b"]} quiet />);
  expect(el.textContent).not.toContain("slip nahi");
});

test("In aur Out dono ka link; jagah na ho to likha aaye, duty chalu ho to link nahi", async () => {
  const s = { punch_in_at: "2026-12-04T03:30:00Z", punch_in_lat: "21.1", punch_in_lng: "81.2", punch_out_at: "2026-12-04T12:30:00Z", punch_out_lat: "21.3", punch_out_lng: "81.4" };
  await show(<PunchPlaces s={s} />);
  expect([...el.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["https://www.google.com/maps?q=21.1,81.2", "https://www.google.com/maps?q=21.3,81.4"]);
  expect(el.textContent.toLowerCase()).toContain("09:00 am");
  await show(<PunchPlaces s={{ ...s, punch_out_lat: null, punch_out_lng: null }} />);
  expect(el.querySelectorAll("a")).toHaveLength(1);
  expect(el.textContent).toContain(t("payroll.punch_jagah_nahi"));
  await show(<PunchPlaces s={{ ...s, punch_out_at: null, punch_out_lat: null }} />);
  expect(el.textContent).toContain(t("payroll.punch_chalu"));
});

// api.js: seedhi GRN par mr_check + 409 GRN_MR_OPEN par box, "Maal aa gaya" par dup_check
// + 409 MR_GRN_MAYBE_SAME par box (16 Dec 2026). Box mock — DOM utils/grnMrAsk.test.js me.
import api from "./api";
import { t } from "../i18n";
import { askGrnMr, askMrGrnSame } from "../utils/grnMrAsk";

jest.mock("../utils/grnMrAsk", () => ({ askGrnMr: jest.fn(), askMrGrnSame: jest.fn() }));

const json = (status, data) => () => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(data), text: () => Promise.resolve(JSON.stringify(data)) });
let replies, calls;
beforeEach(() => {
  calls = []; localStorage.clear();
  global.fetch = jest.fn((url, cfg) => { calls.push({ url, method: cfg.method, body: cfg.body ? JSON.parse(cfg.body) : null }); return replies.shift()(); });
});
afterEach(() => { jest.clearAllMocks(); });

const OPEN = { success: false, code: "GRN_MR_OPEN", message: "x", data: { lines: [{ idx: 0, item: "Cement", open: [{ id: 60 }] }] } };

test("seedhi GRN: mr_check jaata hai; 409 par box, jawab mr_links ke saath dobara", async () => {
  askGrnMr.mockResolvedValue([{ idx: 0, mr_id: 60 }]);
  replies = [json(409, OPEN), json(201, { success: true, grn_number: "GRN-9" })];
  const r = await api.post("/procurement/grns", { project_id: 5, items: [{ description: "Cement" }] });
  expect(r).toMatchObject({ success: true, grn_number: "GRN-9" });
  expect(calls).toHaveLength(2);
  expect(calls[0].body.mr_check).toBe(1);
  expect(calls[1].body).toMatchObject({ mr_check: 1, mr_links: [{ idx: 0, mr_id: 60 }], project_id: 5 });
  expect(askGrnMr).toHaveBeenCalledWith(OPEN.data);
});

test("box me Wapas → request nahi, apna sandesh", async () => {
  askGrnMr.mockResolvedValue(null);
  replies = [json(409, OPEN)];
  const r = await api.post("/procurement/grns", { items: [] });
  expect(calls).toHaveLength(1);
  expect(r).toMatchObject({ success: false, _grnMrCancelled: true, message: t("grnmr.cancelled") });
});

test("Maal aa gaya: dup_check; 409 par box, dup_ack ke saath dobara; doosre PATCH par kuch nahi", async () => {
  askMrGrnSame.mockResolvedValue({ link_grn_id: 352 });
  const SAME = { success: false, code: "MR_GRN_MAYBE_SAME", data: { mr: "MR-7", recent: [{ grn_id: 352 }] } };
  replies = [json(409, SAME), json(200, { success: true, linked_existing: { grn_id: 352 } })];
  const r = await api.patch("/procurement/mrs/7/mark-received", { received_qty: 30 });
  expect(r.success).toBe(true);
  expect(calls[0].body).toMatchObject({ received_qty: 30, dup_check: 1 });
  expect(calls[1].body).toMatchObject({ dup_check: 1, dup_ack: { link_grn_id: 352 } });
  replies = [json(200, { success: true })];
  await api.patch("/procurement/mrs/7/mark-ordered", { vendor: "x" });
  expect(calls[2].body.dup_check).toBeUndefined();
  expect(calls[2].body.mr_check).toBeUndefined();
});

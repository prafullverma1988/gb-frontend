// Web login kamzor net par (5 Dec 2026, phone app jaisa): 3 koshish, fail call
// diagnostic me, English "Failed to fetch" ki jagah apna sandesh; TraceIQ ka shor nahi.
import api from "./api";
import { t } from "../i18n";
import { getDiagBundle, recordError } from "../utils/diag";
const calls0 = () => getDiagBundle().failed_calls.length;

const json = (status, data) => () => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(data) });
const down = () => Promise.reject(new TypeError("Failed to fetch"));
const slow = () => Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
let replies, calls, timeouts;
const realTimeout = global.setTimeout;
const setOnline = (v) => Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => v });
beforeEach(() => {
  calls = []; timeouts = []; localStorage.clear(); setOnline(true);
  jest.spyOn(global, "setTimeout").mockImplementation((fn, ms) => { if (ms >= 10000) { timeouts.push(ms); return 0; } return realTimeout(fn, 0); });
  global.fetch = jest.fn((url, cfg) => { calls.push({ url, body: JSON.parse(cfg.body) }); return (replies.length > 1 ? replies.shift() : replies[0])(); });
});
afterEach(() => { jest.restoreAllMocks(); setOnline(true); });

test("OTP login: do baar net toota, teesri baar chala — wahi token, token save, fail call darj", async () => {
  replies = [down, slow, json(200, { success: true, token: "tok", user: { id: 1 }, companies: [] })];
  const before = calls0();
  const r = await api.loginOtp("9926496951", "592160", "msg91tok");
  expect(r.success).toBe(true);
  expect(calls.map((c) => c.body.accessToken)).toEqual(["msg91tok", "msg91tok", "msg91tok"]);
  expect(timeouts).toEqual([15000, 20000, 25000]);
  expect(localStorage.getItem("gb_token")).toBe("tok");
  expect(getDiagBundle().failed_calls.slice(before).map((c) => [c.path, c.status])).toEqual([["/auth/login/otp", 0], ["/auth/login/otp", 0]]);
});

test("teeno baar fail → apna sandesh, English 'Failed to fetch' nahi", async () => {
  replies = [down];
  const r = await api.loginPassword("9926496951", "x");
  expect(r).toMatchObject({ success: false, _network: true, message: t("login.net_fail") });
  expect(calls).toHaveLength(3);
  replies = [slow];
  expect((await api.loginOtp("9926496951", "1", "a")).message).toBe(t("login.net_slow"));
});

test("internet band → ek hi koshish, 'Internet band hai'", async () => {
  setOnline(false);
  replies = [down];
  const r = await api.requestOtp("9926496951");
  expect(calls).toHaveLength(1);
  expect(r).toMatchObject({ _offline: true, message: t("login.net_band") });
});

test("server ka jawab (401) — dobara nahi, sandesh wahi", async () => {
  replies = [json(401, { success: false, message: "OTP verify nahi hua" })];
  expect(await api.loginOtp("9926496951", "1", "bad")).toEqual({ success: false, message: "OTP verify nahi hua" });
  expect(calls).toHaveLength(1);
});

test("MSG91 TraceIQ ki RSA line diagnostic me nahi", () => {
  recordError("❌ RSA encryption failed: OperationError");
  recordError(" - Data too large for RSA (max ~190-245 bytes for 2048-bit key)");
  recordError("TypeError: x is undefined");
  const msgs = getDiagBundle().errors.map((e) => e.msg);
  expect(msgs[msgs.length - 1]).toBe("TypeError: x is undefined");
  expect(msgs.some((m) => /RSA/.test(m))).toBe(false);
});

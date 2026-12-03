import { defaultGst, resetDefaultGst } from "./defaultGst";
import api from "../config/api";
jest.mock("../config/api", () => ({ __esModule: true, default: { get: jest.fn() } }));
const ask = async (r) => { resetDefaultGst(); api.get.mockReset(); api.get.mockImplementation(() => r); return defaultGst(); };
const pref = (value) => Promise.resolve({ success: true, data: [{ key: "x", value: "5" }, { key: "default_gst_pct", value }] });
test("chuna % hi; band / setting nahi / server fail → null (form jaisa pehle)", async () => {
  expect(await ask(pref("18"))).toBe(18);
  expect(await ask(pref("5"))).toBe(5);
  expect(await ask(pref("off"))).toBe(null);
  expect(await ask(Promise.resolve({ success: true, data: [] }))).toBe(null);
  expect(await ask(Promise.resolve({ success: false }))).toBe(null);
  expect(await ask(Promise.reject(new Error("net")))).toBe(null);
  expect(await ask(undefined)).toBe(null);
});
test("ek minute tak dobara nahi poochhta", async () => {
  await ask(pref("18")); await defaultGst(); await defaultGst();
  expect(api.get).toHaveBeenCalledTimes(1);
});

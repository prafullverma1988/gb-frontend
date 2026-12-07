// Computer par "sirf camera" ki rok (RKU-002, 7 Dec 2026, Prafull).
//  • company ka switch (GET /settings/photo → computer_block) chalu + jagah "sirf camera"
//    + web computer par → file ka dialog nahi khulta, message aata hai
//  • switch band / "gallery bhi" / phone ka browser → pehle jaisa
//  • har request me X-Client (web-desktop / web-mobile)
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";
import { clientKind, onComputer } from "./clientKind";
import { clearPhotoPolicyCache, computerBlocked, fileInputProps, loadPhotoPolicy, policyFor } from "./photoPolicy";

jest.mock("../config/api", () => {
  const api = jest.fn(); api.get = jest.fn();
  return { __esModule: true, default: api };
});

const UA = navigator.userAgent;
const setUA = (ua, touch = 0) => {
  Object.defineProperty(window.navigator, "userAgent", { value: ua, configurable: true });
  Object.defineProperty(window.navigator, "maxTouchPoints", { value: touch, configurable: true });
};
const serve = (computer_block, source = "camera", mode = "required") => {
  clearPhotoPolicyCache();
  api.get.mockImplementation(() => Promise.resolve({ success: true, data: { settings: { fuel_entry: { mode, source, geo: true } }, locations: [], computer_block } }));
  return loadPhotoPolicy();
};

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
afterEach(() => { setUA(UA, 0); });

test("computer / phone ki pehchaan", () => {
  setUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0");
  expect(onComputer()).toBe(true); expect(clientKind()).toBe("web-desktop");
  setUA("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0 Mobile Safari/537.36");
  expect(onComputer()).toBe(false); expect(clientKind()).toBe("web-mobile");
  setUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148");
  expect(onComputer()).toBe(false);
  setUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5);   // iPadOS
  expect(onComputer()).toBe(false);
  setUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0);   // asli Mac
  expect(onComputer()).toBe(true);
});

test("switch chalu + sirf camera + computer → file ka dialog nahi, message", async () => {
  setUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0");
  const pol = policyFor(await serve(true), "fuel_entry");
  expect(computerBlocked(pol)).toBe(true);
  const p = fileInputProps(pol);
  expect(p.capture).toBe("environment");
  const alertSpy = jest.spyOn(window, "alert").mockImplementation(() => {});
  const e = { preventDefault: jest.fn() };
  p.onClick(e);
  expect(e.preventDefault).toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith("Ye photo sirf camera se li jaati hai. Computer se select ki hui file nahi chalegi — ye entry phone app se karo.");
  // jo form sirf { source } dete hain (GRN, warehouse) — wahan bhi
  expect(typeof fileInputProps({ source: "camera" }).onClick).toBe("function");
  alertSpy.mockRestore();
});

test("switch band / gallery bhi / photo band / phone ka browser → pehle jaisa", async () => {
  setUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0");
  let pol = policyFor(await serve(false), "fuel_entry");
  expect(computerBlocked(pol)).toBe(false);
  expect(fileInputProps(pol)).toEqual({ type: "file", accept: "image/*", capture: "environment" });
  pol = policyFor(await serve(true, "both"), "fuel_entry");
  expect(fileInputProps(pol)).toEqual({ type: "file", accept: "image/*" });
  pol = policyFor(await serve(true, "camera", "off"), "fuel_entry");
  expect(computerBlocked(pol)).toBe(false);
  pol = policyFor(await serve(true), "fuel_entry");
  setUA("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0 Mobile Safari/537.36");
  expect(computerBlocked(pol)).toBe(false);
  expect(fileInputProps(pol, { multiple: true })).toEqual({ type: "file", accept: "image/*", multiple: true, capture: "environment" });
});

test("server ne computer_block bheja hi nahi (purana backend) → rok nahi", async () => {
  setUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0");
  clearPhotoPolicyCache();
  api.get.mockImplementation(() => Promise.resolve({ success: true, data: { settings: { fuel_entry: { mode: "required", source: "camera" } }, locations: [] } }));
  expect(computerBlocked(policyFor(await loadPhotoPolicy(), "fuel_entry"))).toBe(false);
});

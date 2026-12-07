// Naya deploy aaya to "Reload karo" patti (7 Dec 2026): chal raha main.<hash>.js vs server ka
// asset-manifest — focus par jaanch; "Baad me" = isi version par chup; apne aap reload nahi.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { loadFullPack, setLang } from "../i18n";
import UpdateBanner, { loadedMain, serverMain } from "./UpdateBanner";

global.IS_REACT_ACT_ENVIRONMENT = true;
let root, box, script;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const mount = async (el) => { box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box); await act(async () => { root.render(el); }); await flush(); };
const manifest = (main) => jest.fn(async () => ({ ok: true, json: async () => ({ files: { "main.js": main, "main.css": "/static/css/main.x.css" } }) }));
const focus = async () => { await act(async () => { window.dispatchEvent(new Event("focus")); }); await flush(); };
const $ = (sel) => document.querySelector(sel);

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
beforeEach(() => {
  script = document.createElement("script");
  script.setAttribute("src", "/static/js/main.aaaa1111.js");
  document.head.appendChild(script);
});
afterEach(() => {
  if (root) act(() => root.unmount());
  if (box) box.remove();
  script.remove();
  root = null; box = null;
  delete global.fetch;
});

test("loadedMain / serverMain: script tag ka hash, manifest ka main.js (no-store)", async () => {
  expect(loadedMain()).toBe("/static/js/main.aaaa1111.js");
  const f = manifest("/static/js/main.bbbb2222.js");
  expect(await serverMain(f)).toBe("/static/js/main.bbbb2222.js");
  expect(f.mock.calls[0][0]).toMatch(/^\/asset-manifest\.json\?ts=\d+$/);
  expect(f.mock.calls[0][1]).toEqual({ cache: "no-store" });
  expect(await serverMain(async () => ({ ok: false }))).toBeNull();
});

test("Naya bundle: focus par patti; Reload = reload(); Baad me = chup (isi version par)", async () => {
  global.fetch = manifest("/static/js/main.bbbb2222.js");
  const reload = jest.fn();
  await mount(<UpdateBanner reload={reload} />);
  expect($("[data-testid=update-banner]")).toBeNull();          // load par nahi — tab par wapas aane par
  await focus();
  const b = $("[data-testid=update-banner]");
  expect(b.textContent).toContain("Naya update aa gaya hai");
  expect(b.textContent).toContain("Reload karo");
  expect(document.body.textContent).not.toMatch(/app_update\./);
  await act(async () => { $("[data-testid=update-reload]").click(); });
  expect(reload).toHaveBeenCalledTimes(1);
  await act(async () => { $("[data-testid=update-later]").click(); });
  expect($("[data-testid=update-banner]")).toBeNull();
  await focus();                                                  // wahi version — phir nahi
  expect($("[data-testid=update-banner]")).toBeNull();
  global.fetch = manifest("/static/js/main.cccc3333.js");        // aur naya — phir dikhe
  await focus();
  expect($("[data-testid=update-banner]")).not.toBeNull();
});

test("Wahi bundle / network fail / dev (hash nahi) = kuch nahi", async () => {
  global.fetch = manifest("/static/js/main.aaaa1111.js");
  await mount(<UpdateBanner reload={jest.fn()} />);
  await focus();
  expect($("[data-testid=update-banner]")).toBeNull();
  global.fetch = jest.fn(async () => { throw new Error("offline"); });
  await focus();
  expect($("[data-testid=update-banner]")).toBeNull();
  act(() => root.unmount()); box.remove(); root = null; box = null;
  script.setAttribute("src", "/static/js/bundle.js");             // dev server
  global.fetch = manifest("/static/js/main.bbbb2222.js");
  await mount(<UpdateBanner reload={jest.fn()} />);
  await focus();
  expect(global.fetch).not.toHaveBeenCalled();
  expect($("[data-testid=update-banner]")).toBeNull();
});

// Project ka material estimate + MR form ka sujhaav (4 Dec 2026)
import { act } from "react";
import { createRoot } from "react-dom/client";
import api from "../../config/api";
import MaterialEstimateTab, { MrEstHint, parsePaste, resetEstMode } from "./MaterialEstimate";
import { t, loadFullPack } from "../../i18n";

jest.mock("../../config/api", () => ({ __esModule: true, default: { get: jest.fn(), put: jest.fn() } }));
jest.mock("../../components/LibrarySelect", () => ({ __esModule: true, default: ({ value, onChange }) => <input data-lib value={value} onChange={(e) => onChange(e.target.value)} /> }));
jest.mock("../../components/PickSelect", () => ({ __esModule: true, default: ({ value, onChange, children }) => <select value={value} onChange={onChange}>{children}</select> }));
// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const UNITS = ["Bag", "Ton", "Cum", "Nos"].map((value) => ({ value, label: value }));
const DATA = () => ({ mode: "block", can_edit: true,
  rows: [
    { name: "Cement", unit: "Bag", qty: 100, source: "estimate", asked: 120, other: [], left: -20, received: 60, used: 40, site: null },
    { name: "Ret", unit: "Cum", qty: 25, source: "budget", asked: 5, other: [{ unit: "Gadi", qty: 2 }], left: 20, received: 0, used: 0, site: { unit: "Cft", received: 300, used: 100 } },
  ],
  missing: [{ name: "TMT", unit: "Ton", asked: [{ unit: "Ton", qty: 4 }] }] });
let box, root, data, check, mode;
const tick = async (ms = 0) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
const type = async (el, v) => { await act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }); };
const btn = (txt) => [...box.querySelectorAll("button")].find((b) => b.textContent.includes(txt));
const click = async (el) => { await act(async () => { el.click(); }); await tick(); };

beforeAll(() => loadFullPack());
beforeEach(() => {
  data = DATA(); mode = "block"; check = null; resetEstMode();
  api.get.mockReset(); api.put.mockReset();
  api.get.mockImplementation((u) => Promise.resolve({ success: true, data:
    u === "/settings/prefs" ? [{ key: "mr_estimate_limit", value: mode }] : u.startsWith("/material-estimates/check") ? check : data }));
  api.put.mockResolvedValue({ success: true, saved: 1, removed: 0 });
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });
const show = async () => { await act(async () => root.render(<MaterialEstimateTab projectId={7} unitOpts={UNITS} library={[{ name: "Gitti", unit: "Cum" }]} />)); await tick(); };

describe("Excel se paste", () => {
  test("naam, unit, qty — sr no, rate, amount, comma, ulta kram sab", () => {
    expect(parsePaste("Cement\tBag\t1,500\nTMT 12mm\tTon\t8.5")).toEqual({ rows: [{ name: "Cement", unit: "Bag", qty: 1500 }, { name: "TMT 12mm", unit: "Ton", qty: 8.5 }], skipped: 0 });
    expect(parsePaste("1\tCement OPC 43\tBag\t500\t380\t190000").rows).toEqual([{ name: "Cement OPC 43", unit: "Bag", qty: 500 }]);
    expect(parsePaste("Ret\t25\tCum").rows).toEqual([{ name: "Ret", unit: "Cum", qty: 25 }]);
    expect(parsePaste("Gitti 20mm  40 Cum\r\nPaint | 12 | Ltr").rows).toEqual([{ name: "Gitti 20mm", unit: "Cum", qty: 40 }, { name: "Paint", unit: "Ltr", qty: 12 }]);
  });
  test("heading aur bina qty ki line chhooti, khaali line nahi ginti", () => {
    expect(parsePaste("Material\tUnit\tQty\n\nCement\tBag\t\nRet\tCum\t0\nTMT\tTon\t2")).toEqual({ rows: [{ name: "TMT", unit: "Ton", qty: 2 }], skipped: 3 });
  });
});

describe("Estimate tab", () => {
  test("zyada laal, Budget se, alag unit, bina estimate wali line", async () => {
    await show();
    const row = (k) => box.querySelector(`[data-row="${k}"]`);
    expect(row("cement").textContent).toContain(t("matest.over_n", { n: "20" }));
    expect(row("ret").textContent).toContain(t("matest.src_budget"));
    expect(row("ret").textContent).toContain("2 Gadi");
    expect(row("ret").textContent).toContain("300 Cft");
    expect(row("tmt").textContent).toContain(t("matest.src_none"));
    expect(btn(t("common.save")).disabled).toBe(true);
  });
  test("sirf badli line jaati hai; wahi number dobara likha = badla nahi", async () => {
    await show();
    const q = (k) => box.querySelector(`[data-row="${k}"] input`);
    await type(q("cement"), "150"); await type(q("ret"), "25"); await type(q("tmt"), "10");
    await click(btn(t("matest.save_n", { n: 2 })));
    expect(api.put).toHaveBeenCalledWith("/material-estimates/project/7", { items: [{ name: "Cement", unit: "Bag", qty: "150" }, { name: "TMT", unit: "Ton", qty: "10" }] });
    expect(box.textContent).toContain(t("matest.saved"));
  });
  test("qty khaali = hatane ko jaati hai", async () => {
    await show();
    await type(box.querySelector('[data-row="cement"] input'), "");
    await click(btn(t("matest.save_n", { n: 1 })));
    expect(api.put.mock.calls[0][1].items).toEqual([{ name: "Cement", unit: "Bag", qty: "" }]);
  });
  test("paste: purane par qty badli, naya line me, unit list ke roop me", async () => {
    await show();
    await click(btn(t("matest.paste")));
    await type(box.querySelector("textarea"), "cement\tbag\t130\nGitti\t\t40\nBolt\tPkt\t5\nkhaali");
    await click(btn(t("matest.paste_apply")));
    expect(box.textContent).toContain(t("matest.paste_skip", { n: 3, skipped: 1 }));
    await click(btn(t("matest.save_n", { n: 3 })));
    expect(api.put.mock.calls[0][1].items).toEqual([{ name: "Cement", unit: "Bag", qty: "130" }, { name: "Gitti", unit: "Cum", qty: 40 }, { name: "Bolt", unit: "Pkt", qty: 5 }]);
  });
  test("nayi line: qty bina ya pehle se maujood naam par save nahi", async () => {
    await show();
    await click(btn("+ " + t("common.material")));
    await type(box.querySelector("[data-lib]"), "Gitti");
    await click(btn(t("matest.save_n", { n: 1 })));
    expect(api.put).not.toHaveBeenCalled();
    expect(box.textContent).toContain(t("matest.need_qty", { name: "Gitti" }));
    await type(box.querySelector("[data-lib]"), " CEMENT");
    await type(box.querySelector('input[type="number"]'), "5");
    await click(btn(t("matest.save_n", { n: 1 })));
    expect(api.put).not.toHaveBeenCalled();
  });
  test("save fail → likha hua bana rehta hai, server ki wajah dikhti hai", async () => {
    api.put.mockResolvedValue({ success: false, message: "Permission nahi" });
    await show();
    await type(box.querySelector('[data-row="cement"] input'), "150");
    await click(btn(t("matest.save_n", { n: 1 })));
    expect(box.textContent).toContain("Permission nahi");
    expect(box.querySelector('[data-row="cement"] input').value).toBe("150");
  });
  test("edit ka haq nahi → sirf number", async () => {
    data.can_edit = false;
    await show();
    expect(box.querySelectorAll("[data-row] input, [data-row] select").length).toBe(0);
    expect(btn(t("common.save"))).toBeUndefined();
  });
});

describe("MR form ka sujhaav", () => {
  const hint = async (p) => { await act(async () => root.render(<MrEstHint projectId={7} name="Cement" unit="Bag" qty={10} {...p} />)); await tick(300); return box.querySelector("[data-mr-est]"); };
  const D = { name: "Cement", unit: "Bag", est: 100, asked: 80, left: 20, factor: 1, other: [], mode: "block" };
  test("andar → saada, zyada → laal aur kitna zyada", async () => {
    check = D;
    expect((await hint()).getAttribute("data-mr-est")).toBe("ok");
    const el = await hint({ qty: 25 });
    expect(el.getAttribute("data-mr-est")).toBe("over");
    expect(el.textContent).toContain(t("matest.over_block", { n: "5", unit: "Bag" }));
  });
  test("doosri unit: Kg me likha, Ton ke estimate se", async () => {
    check = { ...D, unit: "Ton", est: 10, asked: 4, left: 6, factor: 0.001, mode: "flag" };
    expect((await hint({ unit: "Kg", qty: 6000 })).getAttribute("data-mr-est")).toBe("ok");
    expect((await hint({ unit: "Kg", qty: 7000 })).textContent).toContain(t("matest.over_flag", { n: "1", unit: "Ton" }));
  });
  test("setting band → server se poochha hi nahi", async () => {
    mode = "off"; check = D;
    expect(await hint()).toBe(null);
    expect(api.get.mock.calls.some(([u]) => u.startsWith("/material-estimates"))).toBe(false);
  });
  test("estimate nahi → kuch nahi", async () => { expect(await hint()).toBe(null); });
});

// "TDS kaatna hai?" patti (8 Dec 2026) — hisaab ke helper aur patti ka bartaav
import { createRoot } from "react-dom/client";
import { act, useState } from "react";
import api from "../config/api";
import { t, loadFullPack } from "../i18n";
import { resetTaxPrefs } from "../utils/taxPrefs";
import TdsStrip, { tdsInit, tdsDerive, resetTdsRates } from "./TdsStrip";

jest.mock("../config/api", () => { const f = jest.fn(); f.get = jest.fn(); return { __esModule: true, default: f }; });

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const INFO = { party_id: 5, name: "Ramesh", pan: "ABCPK1234F", kind: "individual", suggested_tds_rate: 1, is_contractor: true, tds_cut_on: true };
beforeAll(() => loadFullPack());
const on = (over = {}, info = INFO) => tdsInit({ on: true, info, infoFor: 5, ...over });

describe("tdsInit / tdsDerive", () => {
  test("hamesha Nahi se — payload null", () => {
    const d = tdsDerive(tdsInit({ info: INFO }), { base: 100000 });
    expect(d.eligible).toBe(true);
    expect(d.active).toBe(false);
    expect(d.payload).toBe(null);
    expect(d.amount).toBe(0);
  });
  test("thekedar nahi / switch band → eligible nahi", () => {
    expect(tdsDerive(on({}, { ...INFO, is_contractor: false }), { base: 1000 }).eligible).toBe(false);
    expect(tdsDerive(on({}, { ...INFO, tds_cut_on: false }), { base: 1000 }).eligible).toBe(false);
    expect(tdsDerive(on({}, null), { base: 1000 }).active).toBe(false);
  });
  test("₹1,00,000 par 1% → ₹1,000, payload me rate / base / amount", () => {
    const d = tdsDerive(on(), { base: 100000 });
    expect(d.active).toBe(true);
    expect(d.missing).toBe("");
    expect(d.payload).toEqual({ rate: 1, base: 100000, amount: 1000 });
  });
  test("% badla → TDS apne aap; haath se ₹1 tak farak chalta hai, zyada par rok", () => {
    expect(tdsDerive(on({ rate: "2" }), { base: 50000 }).payload).toEqual({ rate: 2, base: 50000, amount: 1000 });
    expect(tdsDerive(on({ amount: "1001" }), { base: 100000 }).missing).toBe("");
    const off = tdsDerive(on({ amount: "1500" }), { base: 100000 });
    expect(off.off).toBe(true);
    expect(off.missing).toBe(t("tdsc.amount_off", { auto: "₹1,000" }));
  });
  test("galat % / base / rakam", () => {
    expect(tdsDerive(on({ rate: "0" }), { base: 1000 }).missing).toBe(t("tdsc.need_rate", { max: 20 }));
    expect(tdsDerive(on({ rate: "25" }), { base: 1000 }).missing).toBe(t("tdsc.need_rate", { max: 20 }));
    expect(tdsDerive(on({ base: "" }), { base: 0 }).missing).toBe(t("tdsc.need_base"));
    expect(tdsDerive(on({ base: "2000" }), { base: 1000 }).missing).toContain("₹1,000");
  });
  test("PAN party me nahi → maangta hai; sahi ho tabhi payload me", () => {
    const np = { ...INFO, pan: null, suggested_tds_rate: 20 };
    const a = tdsDerive(on({ pan: "abc" }, np), { base: 10000 });
    expect(a.needPan).toBe(true);
    expect(a.missing).toBe(t("tdsc.bad_pan"));
    const b = tdsDerive(on({ pan: "abcpk1234f", rate: "1" }, np), { base: 10000 });
    expect(b.payload).toEqual({ rate: 1, base: 10000, amount: 100, pan: "ABCPK1234F" });
  });
  test("cash → active nahi", () => {
    expect(tdsDerive(on(), { base: 100000, cashBlocked: true }).payload).toBe(null);
  });
});

describe("TdsStrip", () => {
  let box, root, last;
  const Host = ({ mode = "payment", cash = false, pid = 5, base = 100000 }) => {
    const [v, setV] = useState(() => tdsInit());
    last = v;
    return <TdsStrip value={v} onChange={setV} partyId={pid} mode={mode} base={base} cashBlocked={cash} />;
  };
  const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const show = async (el) => { await act(async () => root.render(el)); await tick(); await tick(); };
  beforeEach(() => {
    resetTaxPrefs(); resetTdsRates();
    api.get.mockReset();
    api.get.mockImplementation((u) => Promise.resolve(u === "/settings/prefs" ? { success: true, data: [{ key: "tds_cut", value: "on" }] } : { success: true, data: INFO }));
    box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  });
  afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

  test("Nahi se khulti hai; Haan par % sujhaav, bank se jayega ₹99,000", async () => {
    await show(<Host />);
    expect(api.get).toHaveBeenCalledWith("/tax-watch/tds/rate?party_id=5");
    const radios = box.querySelectorAll('[role="radio"]');
    expect(radios[1].getAttribute("aria-checked")).toBe("true");
    expect(last.on).toBe(false);
    await act(async () => radios[0].click());
    expect(box.querySelector("#tds-rate").value).toBe("1");
    expect(box.querySelector("#tds-amt").value).toBe("1000");
    expect(box.textContent).toContain("₹99,000");
  });
  test("switch band → server se rate nahi poochhta, patti nahi", async () => {
    api.get.mockImplementation((u) => Promise.resolve(u === "/settings/prefs" ? { success: true, data: [] } : { success: true, data: INFO }));
    await show(<Host />);
    expect(api.get.mock.calls.map((c) => c[0])).toEqual(["/settings/prefs"]);
    expect(box.textContent).toBe("");
  });
  test("payment cash se → sirf ek line", async () => {
    await show(<Host cash />);
    expect(box.querySelector('[data-testid="tds-cash-note"]').textContent).toBe(t("tdsc.cash_note"));
    expect(box.querySelector('[role="radio"]')).toBe(null);
  });
});

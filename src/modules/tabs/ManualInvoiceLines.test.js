// Manual Invoice (7 Dec 2026, Prafull): customer Party library se, unit Library se, har line ka ₹ + jod
import { act } from "react";
import { createRoot } from "react-dom/client";
import { loadFullPack, setLang } from "../../i18n";
import { ManualInvoiceCustomer, ManualInvoiceLines, ManualInvoiceTotals, manualTotals, invCustomerPick, invCustomerOf, blankManualLine } from "./ManualInvoiceLines";
import { PROJ_CLIENT } from "../EstimateBuilderModal";
import api from "../../config/api";

jest.mock("../../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn();
  return { __esModule: true, default: api, API_BASE: "http://x", getToken: () => "tok" };
});
// Picker ki jagah saada select — yahan list aur value dekhni hai, khoj wala panel nahi
jest.mock("../../components/PickSelect", () => {
  const React = require("react");
  return { __esModule: true, default: ({ value, onChange, children, title, ...rest }) => React.createElement("select", { value, onChange, title, "data-unit": rest["data-unit"] }, children) };
});
jest.mock("../../components/SearchSelect", () => {
  const React = require("react");
  return { __esModule: true, default: ({ value, options, onChange }) => React.createElement("select", { "data-cust": "1", value: value == null ? "" : String(value), onChange: (e) => onChange(e.target.value) },
    [React.createElement("option", { key: "", value: "" }, "—"), ...options.map((o) => React.createElement("option", { key: o.id, value: String(o.id) }, o.name))]) };
});
global.IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
let host, root;
const mount = async (el) => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); await act(async () => { root.render(el); }); };
afterEach(() => { if (root) act(() => root.unmount()); if (host) host.remove(); root = host = null; });
const change = async (el, v) => {
  const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v); el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
};

const CUST = [{ id: 11, name: "Rahul Patel" }, { id: 12, name: "Tikendra Banchhor" }];

test("jod server jaisa: line r2(qty × rate), Gross par Retention / TDS / Tax, Net = Gross − Ret − TDS + Tax; adhoori line jod me nahi", () => {
  const items = [{ description: "9 inch lintel beam extra", unit: "Running Feet", qty: "180", rate: "350" },
    { description: "Grill", unit: "Number", qty: "3", rate: "1250.555" },
    { description: "", unit: "Number", qty: "5", rate: "100" }];                    // naam nahi → bill me nahi jaati
  expect(manualTotals(items, { retention_pct: 5, tds_pct: 1, tax_pct: 18 })).toEqual({
    gross: 66751.67, ret: 3337.58, tds: 667.52, tax: 12015.3, net: 74761.87 });      // 63,000 + 3,751.67
});

test("customer picker: Party library ki list, estimate ka customer chuna hua; purana likha naam bhi list me", () => {
  let p = invCustomerPick(CUST, "Rahul Patel", { customer_id: 11, customer_name: "Rahul Patel" });
  expect(p.value).toBe(11);
  expect(p.options.map((o) => o.name)).toEqual(["Rahul Patel", "Tikendra Banchhor"]);
  p = invCustomerPick(CUST, "Ramesh Ji", { customer_id: "", customer_name: "rahul patel" });
  expect(p.value).toBe(11);                                                          // naam se library wali party
  expect(p.options[0]).toEqual({ id: PROJ_CLIENT, name: "Ramesh Ji" });                // project ka client upar
  p = invCustomerPick(CUST, "", { customer_id: "", customer_name: "Purana Naam" });
  expect(p.options[0].name).toBe("Purana Naam");
  expect(invCustomerOf(p.options, p.value)).toEqual({ customer_id: "", customer_name: "Purana Naam" });
  expect(invCustomerOf(p.options, 12)).toEqual({ customer_id: 12, customer_name: "Tikendra Banchhor" });
});

test("screen: customer chuno → id + naam; unit Library se; line ka ₹ aur Net turant", async () => {
  let form = { customer_id: 11, customer_name: "Rahul Patel", retention_pct: 0, tds_pct: 0, tax_pct: 18,
    manualItems: [{ ...blankManualLine(), description: "9 inch lintel beam extra" }] };
  const render = async () => {
    await act(async () => {
      root.render(<>
        <ManualInvoiceCustomer customers={CUST} clientName="Rahul Patel" form={form} lblS={{}} onChange={(c) => { form = { ...form, ...c }; }} />
        <ManualInvoiceLines items={form.manualItems} inpS={{}} onChange={(arr) => { form = { ...form, manualItems: arr }; }} />
        <ManualInvoiceTotals items={form.manualItems} form={form} />
      </>);
    });
  };
  // CRA resetMocks har test se pehle mock saaf karta hai — isliye yahin
  api.get.mockImplementation(() => Promise.resolve({ success: true, data: [{ name: "Running Feet" }, { name: "Square Feet" }, { name: "Number" }] }));
  await mount(<div />);
  await render();
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(host.textContent).not.toMatch(/estimate\.[a-z_]+/);
  expect(host.textContent).toContain("Party library ke client");
  const cust = host.querySelector("[data-cust]");
  expect(cust.value).toBe("11");
  await change(cust, "12");
  expect(form.customer_id).toBe(12);
  expect(form.customer_name).toBe("Tikendra Banchhor");

  const unit = host.querySelector('[data-unit="0"]');
  expect(unit.value).toBe("Sq.Ft");                                                  // naya line = Sq.Ft
  expect([...unit.options].map((o) => o.value)).toContain("Running Feet");          // Library ki unit
  await change(unit, "Running Feet");
  expect(form.manualItems[0].unit).toBe("Running Feet");
  await render();
  const [desc, qty, rate] = host.querySelectorAll('[data-minv-line="0"] input');
  expect(desc.value).toBe("9 inch lintel beam extra");
  await change(qty, "180"); await render();
  await change(host.querySelectorAll('[data-minv-line="0"] input')[2], "350"); await render();
  expect(host.querySelector("[data-minv-amt]").textContent).toBe("₹63,000");
  expect(host.querySelector('[data-minv-total="gross"]').textContent).toBe("Gross₹63,000");
  expect(host.querySelector('[data-minv-total="tax"]').textContent).toBe("Tax 18%+₹11,340");
  expect(host.querySelector('[data-minv-total="ret"]')).toBeNull();                 // 0% wali row nahi
  expect(host.querySelector('[data-minv-total="net"]').textContent).toBe("Net Receivable₹74,340");
});

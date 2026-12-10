// "Material me badlo" (TASK-29, 10 Dec 2026) — Assets ka apna form aur pending patti.
// Naam (asset naam + spec) pehle se bhara, wajah ke bina request nahi; body server ke
// requestFromAsset jaisa. Pending ho to patti me ITC no.
// (web me @testing-library nahi — seedha react-dom/client + act)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { AssetTypeChangeModal, AssetTypeChangeNote } from "./AssetsModule";
import api from "../config/api";
import { loadFullPack, setLang } from "../i18n";

jest.mock("../config/api", () => {
  const api = jest.fn();
  api.get = jest.fn(); api.post = jest.fn(); api.put = jest.fn(); api.patch = jest.fn(); api.del = jest.fn();
  return { __esModule: true, default: api, API_BASE: "", getToken: () => "x", getUser: () => ({ id: 1, role: "admin", name: "Admin" }) };
});
jest.mock("../utils/perms", () => ({ can: () => false, canAny: () => false, canEntry: () => true, currentUser: () => ({ id: 1, role: "storekeeper" }) }));
jest.mock("../components/Toast", () => ({ useToast: () => ({ success: jest.fn(), error: jest.fn(), warning: jest.fn() }) }));

// eslint-disable-next-line no-undef
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root, box;
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => {}); };
const mount = async (el) => {
  box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box);
  await act(async () => { root.render(el); });
  await flush();
};
const btn = (txt) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === txt);
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };
const type = async (el, v) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
};
const text = () => document.body.textContent;

beforeAll(async () => { setLang("hi-Latn"); await loadFullPack("hi-Latn"); });
afterEach(() => { act(() => root.unmount()); box.remove(); jest.clearAllMocks(); });

test("wajah zaroori; body me naam / unit / jagah", async () => {
  api.post.mockResolvedValue({ success: true, message: "Request Admin ke paas gayi" });
  const onDone = jest.fn();
  await mount(<AssetTypeChangeModal item={{ id: 12, name: "Binding wire", spec: "18 g", unit: "kg", in_store_qty: 25 }} onClose={() => {}} onDone={onDone} />);
  expect(document.querySelector("input").value).toBe("Binding wire 18 g");
  await click(btn("Approval ke liye bhejo"));
  expect(api.post).not.toHaveBeenCalled();
  expect(text()).toContain("Wajah likhna zaroori hai");
  await type(document.querySelector("textarea"), "Ye material hai, asset nahi");
  await click(btn("Approval ke liye bhejo"));
  expect(api.post).toHaveBeenCalledWith("/assets/items/12/type-change",
    { name: "Binding wire 18 g", unit: "kg", location: undefined, reason: "Ye material hai, asset nahi" });
  expect(text()).toContain("Request Admin ke paas gayi");
  await click(btn("Band karo"));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test("pending patti: ITC no + kisne maanga; kuch na ho to kuch nahi", async () => {
  await mount(<AssetTypeChangeNote data={{ pending: { id: 9, requested_by_name: "Ravi", reason: "galti" }, history: [] }} />);
  expect(text()).toContain("Type badalne ki request pending — ITC-9 · Ravi");
  await act(async () => { root.render(<AssetTypeChangeNote data={{ pending: null, history: [{ status: "approved" }] }} />); });
  expect(box.innerHTML).toBe("");
});

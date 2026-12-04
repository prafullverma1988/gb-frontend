// Category chunne par tracking (6 Dec 2026, RKU sheet): khud chuna Bulk category
// se nahi badalta; na chuna ho to category ki tracking lage aur likha dikhe.
import { pickTracking, pickCategory } from "./AssetsModule";

const CAT = { id: 4, name: "Power tools", tracking_mode: "serialized", default_unit: "Pcs" };
const L = { tracking_mode: "bulk", unit: "Nos", category_id: "" };

test("khud chuna Bulk category badalne par Bulk hi rahta hai", () => {
  const r = pickCategory(pickTracking(L, "bulk"), "4", CAT);
  expect(r).toMatchObject({ tracking_mode: "bulk", category_id: "4", unit: "Pcs", track_cat: null });
});
test("haath nahi lagaya → category ki tracking, naam ke saath; baad me khud badla to naam hata", () => {
  const r = pickCategory(L, "4", CAT);
  expect(r).toMatchObject({ tracking_mode: "serialized", track_cat: "Power tools" });
  expect(pickTracking(r, "bulk")).toMatchObject({ tracking_mode: "bulk", track_cat: null });
});
test("category hatayi → tracking aur unit wahi", () => {
  expect(pickCategory(L, "", undefined)).toMatchObject({ tracking_mode: "bulk", unit: "Nos", category_id: "" });
});

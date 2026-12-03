// Aam GST slab. Sirf sujhaav — sarkar naya slab laaye to bhi 0–40 ke beech koi
// bhi rate chalta hai. Server: gb-backend utils/materialGst.js SLABS.
export const GST_SLABS = [0, 0.25, 3, 5, 12, 18, 28, 40];
export const GST_MAX = 40;

// "18.00" → "18", null → "" (GST bhara hi nahi — 0% se alag)
export const gstText = (v) => (v == null || v === "" ? "" : String(Number(v)));
export const gstLabel = (v) => (gstText(v) === "" ? "—" : `${gstText(v)}%`);

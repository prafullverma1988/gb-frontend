// ── Slip padhna (AI) — company ka premium switch (8 Dec 2026) ──────────
// SaaS Admin → company → Module Access → "Slip padhna (AI)". Band company me
// har screen par sirf photo + haath se bharna: padhne ka call nahi, aur
// "Slip read ho rahi hai… / read nahi hui / Slip se bharo / Padho" kuch nahi.
// Photo pehle jahan judti thi wahin judti hai.
//
// Login / company switch ka `user.slip_read` gb_user me aata hai, aur App.js
// har 60 s /auth/permissions se use taaza rakhta hai. Sirf `=== true` = chalu;
// na mile = band (premium). /settings/modules mat dekho — wahan gayab key chalu
// maani jaati hai.
//
// Chalu company me padhna fail ho to kaam nahi rukta; save ke saath
// `slip_unread: ["slot"]` jaata hai aur server Flag Center me "Slip" flag
// banata hai. Backend: gb-backend utils/slipRead.js.
import { getUser } from "../config/api";

export function slipReadOn() {
  try { return (getUser() || {}).slip_read === true; } catch (_) { return false; }
}

// Purana gb_user (beech me band hua): server 200 + code SLIP_READ_OFF deta hai.
// Ise "band" maano — padhne ka UI chhupao, flag nahi.
export function slipReadOff(r) {
  return !!(r && (r.slip_read_off === true || r.code === "SLIP_READ_OFF"));
}

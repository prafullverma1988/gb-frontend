// ── Ye web kis par khula hai: computer ya phone ka browser ──────────
// Server ko har request me "X-Client" jaata hai (config/api.js):
//   "web-desktop" = computer, "web-mobile" = phone / tablet ka browser.
// Kaam (RKU-002, 7 Dec 2026): jahan Photo Settings me "sirf camera" hai aur
// company ne "Computer par 'sirf camera' ki rok" chalu ki hai, wahan computer
// se chuni hui file nahi lagti — utils/photoPolicy.js aur backend
// utils/photoPolicy.computerUploadReason.
// Phone ke browser par <input capture> sach me camera kholta hai, isliye wahan rok nahi.
export function onComputer() {
  try {
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    if (/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua)) return false;
    // iPadOS apne aap ko Mac batata hai — touch se pehchaan.
    if (/Macintosh/i.test(ua) && Number(navigator.maxTouchPoints) > 1) return false;
    return true;
  } catch (_) { return true; }
}
export const clientKind = () => (onComputer() ? "web-desktop" : "web-mobile");

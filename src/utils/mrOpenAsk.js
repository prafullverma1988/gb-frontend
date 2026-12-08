// MR banate waqt: "Is site par {item} ki MR pehle se open hai" ka box (9 Dec 2026).
//
// Server (gb-backend utils/mrOpen.js) naye client ki MR par, jab usi site par
// usi material ki MR khuli ho, 409 MR_OPEN_EXISTS deta hai. config/api.js wahi
// pakad kar ye box kholta hai aur wajah ke saath request dobara bhejta hai —
// isliye Material tab, Tasks, MOM, Road kisi form ko badalna nahi pada.
// Saada DOM (backdateReason.js jaisa): kisi bhi modal ke upar se khul sake.
//
// data: { item, can_go, need_reason, open: [...], more, stock }
// → { reason, note } (banao) ya null (mat banao).
import { t } from "../i18n";
import { REASONS, openLines, reasonText, stockText } from "./mrOpenText";

const el = (tag, css, text) => {
  const n = document.createElement(tag);
  if (css) n.style.cssText = css;
  if (text != null) n.textContent = text;
  return n;
};

export function askMrOpen(data) {
  if (typeof document === "undefined" || !data) return Promise.resolve(null);
  return new Promise((resolve) => {
    const wrap = el("div", "position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("data-mr-open-ask", "");
    const card = el("div", "background:#fff;border-radius:12px;width:100%;max-width:480px;max-height:90vh;overflow:auto;padding:20px;box-shadow:0 20px 50px rgba(15,23,42,.25)");
    card.append(el("div", "font-size:16px;font-weight:700;color:#0F172A;margin-bottom:10px", "⚠ " + t("mropen.title", { item: data.item || "" })));

    const list = el("div", "border:1px solid #FDE68A;background:#FFFBEB;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:8px");
    for (const o of data.open || []) {
      const L = openLines(o);
      const box = el("div");
      box.append(el("div", "font-size:13px;font-weight:700;color:#92400E", L.head));
      for (const s of L.sub) box.append(el("div", "font-size:12px;color:#78350F;margin-top:1px", s));
      list.append(box);
    }
    if (data.more > 0) list.append(el("div", "font-size:12px;color:#92400E", t("mropen.more", { n: data.more })));
    card.append(list);
    const st = stockText(data.stock);
    if (st) card.append(el("div", "font-size:12.5px;color:#166534;margin-top:8px;font-weight:600", st));

    const row = el("div", "display:flex;justify-content:flex-end;gap:10px;margin-top:16px;flex-wrap:wrap");
    const btn = (label, primary) => {
      const b = el("button", "", label);
      b.type = "button";
      b.style.cssText = primary
        ? "padding:9px 16px;border-radius:8px;border:none;background:#B45309;color:#fff;font-size:13px;font-weight:600;font-family:inherit;cursor:pointer"
        : "padding:9px 16px;border-radius:8px;border:1.5px solid #CBD5E1;background:#fff;color:#334155;font-size:13px;font-weight:600;font-family:inherit;cursor:pointer";
      return b;
    };
    const done = (val) => {
      document.removeEventListener("keydown", onKey, true);
      wrap.remove();
      resolve(val);
    };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(null); } };
    document.addEventListener("keydown", onKey, true);

    if (!data.can_go) {
      card.append(el("div", "font-size:13px;color:#B91C1C;margin-top:12px;line-height:1.5", t("mropen.blocked")));
      const ok = btn(t("mropen.ok"), true);
      ok.addEventListener("click", () => done(null));
      row.append(ok);
      card.append(row);
      wrap.append(card);
      document.body.append(wrap);
      ok.focus();
      return;
    }

    const need = !!data.need_reason;
    card.append(el("div", "font-size:13px;font-weight:700;color:#0F172A;margin:14px 0 6px", need ? t("mropen.why") : t("mropen.why_optional")));
    let pick = null;
    const radios = el("div", "display:flex;flex-direction:column;gap:6px");
    const name = "mropen-" + Date.now();
    const onPick = (e) => { pick = e.target.value; paint(); };
    for (const code of REASONS) {
      const lab = el("label", "display:flex;gap:8px;align-items:center;font-size:13px;color:#1E293B;cursor:pointer");
      const r = document.createElement("input");
      r.type = "radio"; r.name = name; r.value = code;
      r.addEventListener("change", onPick);
      lab.append(r, el("span", "", reasonText(code)));
      radios.append(lab);
    }
    card.append(radios);
    const note = document.createElement("input");
    note.type = "text";
    note.maxLength = 300;
    note.placeholder = t("mropen.note_ph");
    note.style.cssText = "width:100%;box-sizing:border-box;margin-top:8px;border:1.5px solid #CBD5E1;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit;color:#0F172A;outline:none";
    note.addEventListener("input", () => paint());
    card.append(note);

    const cancel = btn(t("mropen.cancel"), false);
    const go = btn(t("mropen.go"), true);
    const ready = () => {
      if (pick === "other" && note.value.trim().length < 3) return false;
      return need ? !!pick : true;
    };
    function paint() {
      const on = ready();
      go.disabled = !on;
      go.style.opacity = on ? "1" : "0.5";
      go.style.cursor = on ? "pointer" : "not-allowed";
    }
    paint();
    cancel.addEventListener("click", () => done(null));
    go.addEventListener("click", () => { if (ready()) done({ reason: pick, note: note.value.replace(/\s+/g, " ").trim() }); });
    row.append(cancel, go);
    card.append(row);
    wrap.append(card);
    document.body.append(wrap);
    cancel.focus();
  });
}

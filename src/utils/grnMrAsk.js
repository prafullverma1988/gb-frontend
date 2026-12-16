// GRN ↔ khuli MR ke do box (16 Dec 2026). sanchalan-app me bhi yahi file hai —
// dono ko saath badalna.
//
// Server (gb-backend utils/grnMrLink.js):
//  1) Seedhi GRN (bina PO / MR) par, jab is site par usi material ki MR khuli ho
//     → 409 GRN_MR_OPEN { lines: [{ idx, item, qty, unit, open: [...] }] }.
//     askGrnMr() har line ke liye MR ya "alag material" puchhta hai →
//     [{ idx, mr_id }] (mr_id 0 = alag) ya null (wapas).
//  2) "Maal aa gaya" (mark-received) se pehle, MR ke baad bina-MR GRN chadh chuki
//     ho → 409 MR_GRN_MAYBE_SAME { mr, item, recent: [...] }. askMrGrnSame() →
//     { link_grn_id } (wahi hai) / { fresh: 1 } (naya) / null (wapas).
// config/api.js dono ko pakad kar request dobara bhejta hai — kisi form ko
// badalna nahi pada. Saada DOM (mrOpenAsk.js jaisa): kisi bhi modal ke upar khule.
import { t } from "../i18n";
import { openLines } from "./mrOpenText";

const num = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
const day = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x) ? "" : x.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
const el = (tag, css, text) => {
  const n = document.createElement(tag);
  if (css) n.style.cssText = css;
  if (text != null) n.textContent = text;
  return n;
};
const BTN = "padding:9px 16px;border-radius:8px;font-size:13px;font-weight:600;font-family:inherit;cursor:pointer;";
const btn = (label, primary) => {
  const b = el("button", BTN + (primary
    ? "border:none;background:#4B45C4;color:#fff"
    : "border:1.5px solid #CBD5E1;background:#fff;color:#334155"), label);
  b.type = "button";
  return b;
};
// Ek modal: card banao, done(val) se band. build(card, done) andar ka hissa bharta hai.
function modal(tag, build) {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const wrap = el("div", "position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute(tag, "");
    const card = el("div", "background:#fff;border-radius:12px;width:100%;max-width:520px;max-height:90vh;overflow:auto;padding:20px;box-shadow:0 20px 50px rgba(15,23,42,.25);box-sizing:border-box");
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(null); } };
    function done(val) {
      document.removeEventListener("keydown", onKey, true);
      wrap.remove();
      resolve(val);
    }
    document.addEventListener("keydown", onKey, true);
    const focusEl = build(card, done);
    wrap.append(card);
    document.body.append(wrap);
    if (focusEl) focusEl.focus();
  });
}

function whyText(o) {
  if (o.why === "po") return t("grnmr.why_po", { po: o.po_no || "PO" });
  if (o.why === "store") return t("grnmr.why_store");
  if (o.why === "unit") return t("grnmr.why_unit", { unit: o.unit || "" });
  return "";
}

// 1) Seedhi GRN — har line: kaunsi MR, ya alag.
export function askGrnMr(data) {
  const lines = (data && data.lines) || [];
  if (!lines.length) return Promise.resolve(null);
  return modal("data-grn-mr-ask", (card, done) => {
    card.append(el("div", "font-size:16px;font-weight:700;color:#0F172A;margin-bottom:6px", t("grnmr.title")));
    card.append(el("div", "font-size:12.5px;color:#475569;line-height:1.5;margin-bottom:12px", t("grnmr.hint")));
    const pick = new Map();
    const save = btn(t("grnmr.save"), true);
    const paint = () => {
      const ok = lines.every((l) => pick.has(l.idx));
      save.disabled = !ok;
      save.style.opacity = ok ? "1" : "0.5";
      save.style.cursor = ok ? "pointer" : "not-allowed";
    };
    lines.forEach((l, n) => {
      const sec = el("div", "border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;margin-bottom:10px");
      sec.append(el("div", "font-size:13.5px;font-weight:700;color:#0F172A;margin-bottom:6px",
        t("grnmr.line", { item: l.item || "", qty: num(l.qty), unit: l.unit || "" })));
      const name = "grnmr-" + Date.now() + "-" + n;
      const opt = (value, head, subs, disabled, note) => {
        const lab = el("label", "display:flex;gap:8px;align-items:flex-start;padding:6px 4px;border-radius:6px;cursor:" + (disabled ? "not-allowed" : "pointer") + ";opacity:" + (disabled ? ".6" : "1"));
        const r = document.createElement("input");
        r.type = "radio"; r.name = name; r.value = String(value); r.disabled = !!disabled;
        r.style.marginTop = "3px";
        r.addEventListener("change", () => { pick.set(l.idx, value); paint(); });
        const txt = el("div", "flex:1;min-width:0");
        txt.append(el("div", "font-size:13px;font-weight:600;color:#1E293B", head));
        for (const s of subs) txt.append(el("div", "font-size:11.5px;color:#64748B;margin-top:1px", s));
        if (note) txt.append(el("div", "font-size:11.5px;color:#B45309;margin-top:2px", note));
        lab.append(r, txt);
        return lab;
      };
      for (const o of l.open || []) {
        const L = openLines(o);
        sec.append(opt(o.id, L.head, L.sub, !o.link_ok, o.link_ok ? "" : whyText(o)));
      }
      sec.append(opt(0, t("grnmr.alag"), [], false, ""));
      card.append(sec);
    });
    const row = el("div", "display:flex;justify-content:flex-end;gap:10px;margin-top:6px;flex-wrap:wrap");
    const back = btn(t("grnmr.cancel"), false);
    back.addEventListener("click", () => done(null));
    save.addEventListener("click", () => {
      if (!lines.every((l) => pick.has(l.idx))) return;
      done(lines.map((l) => ({ idx: l.idx, mr_id: pick.get(l.idx) })));
    });
    paint();
    row.append(back, save);
    card.append(row);
    return back;
  });
}

// 2) "Maal aa gaya" — kahin wahi material pehle se to nahi chadha?
export function askMrGrnSame(data) {
  const recent = (data && data.recent) || [];
  if (!recent.length) return Promise.resolve(null);
  return modal("data-mr-grn-same", (card, done) => {
    card.append(el("div", "font-size:16px;font-weight:700;color:#0F172A;margin-bottom:6px", "⚠ " + t("grnmr.same_title")));
    card.append(el("div", "font-size:12.5px;color:#475569;line-height:1.5;margin-bottom:10px",
      t("grnmr.same_hint", { mr: data.mr || "", item: data.item || "" })));
    const list = el("div", "border:1px solid #FDE68A;background:#FFFBEB;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:10px");
    for (const g of recent) {
      const box = el("div");
      box.append(el("div", "font-size:13px;font-weight:700;color:#92400E",
        t("grnmr.same_row", { grn: g.grn_no || "", qty: num(g.qty), unit: g.unit || "", date: day(g.at || g.date) })));
      const sub = [g.vendor, g.challan ? t("grnmr.challan", { no: g.challan }) : "", g.by].filter(Boolean).join(" · ");
      if (sub) box.append(el("div", "font-size:12px;color:#78350F;margin-top:1px", sub));
      if (g.can_link) {
        const b = btn(t("grnmr.same_link", { grn: g.grn_no || "", mr: data.mr || "" }), true);
        b.style.marginTop = "6px";
        b.style.background = "#B45309";
        b.addEventListener("click", () => done({ link_grn_id: g.grn_id }));
        box.append(b);
      } else {
        box.append(el("div", "font-size:11.5px;color:#92400E;margin-top:2px", t("grnmr.same_multi")));
      }
      list.append(box);
    }
    card.append(list);
    const row = el("div", "display:flex;justify-content:flex-end;gap:10px;margin-top:14px;flex-wrap:wrap");
    const back = btn(t("grnmr.cancel"), false);
    const fresh = btn(t("grnmr.same_fresh"), false);
    back.addEventListener("click", () => done(null));
    fresh.addEventListener("click", () => done({ fresh: 1 }));
    row.append(back, fresh);
    card.append(row);
    return back;
  });
}

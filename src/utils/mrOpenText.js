// MR — isi site par isi material ki khuli MR (9 Dec 2026). Server ki list
// (gb-backend utils/mrOpen.js) ke ek-ek item ko padhne layak line banata hai.
// Do jagah kaam aata hai: MR banate waqt ka box (utils/mrOpenAsk.js, saada DOM)
// aur approver ki patti (components/MrOpenTag.js, React).
//
// item: { mr_no, qty, left, unit, by, at, stage, vendor, expected,
//         appr_by, appr_by_id, appr_at }
import { t } from "../i18n";

export const REASONS = ["extra", "other_work", "late", "other"];

const num = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
const when = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x) ? "" : x.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
};
const day = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x) ? "" : x.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

export const myId = () => {
  try { const u = JSON.parse(localStorage.getItem("gb_user") || "null"); return u && u.id ? Number(u.id) : null; }
  catch (_) { return null; }
};

const STAGES = ["pending", "approved", "ordered", "partial"];
export function stageText(o) {
  return o && STAGES.includes(o.stage) ? t("mropen.st_" + o.stage) : "";
}

// [mukhya line, chhoti lines...]
export function openLines(o, me = myId()) {
  const head = `${o.mr_no} · ${t("mropen.left", { qty: num(o.left), unit: o.unit || "" })} · ${stageText(o)}`;
  const sub = [t("mropen.asked_by", { name: o.by || "—", date: when(o.at) })];
  if (o.appr_by) {
    sub.push(me && Number(o.appr_by_id) === me
      ? t("mropen.appr_you", { date: when(o.appr_at) })
      : t("mropen.appr_by", { name: o.appr_by, date: when(o.appr_at) }));
  }
  const ord = [];
  if (o.vendor) ord.push(t("mropen.vendor", { name: o.vendor }));
  if (o.expected) ord.push(t("mropen.expected", { date: day(o.expected) }));
  if (ord.length) sub.push(ord.join(", "));
  return { head, sub, mine: !!(me && Number(o.appr_by_id) === me) };
}

export function reasonText(code) {
  return REASONS.includes(code) ? t("mropen.r_" + code) : "";
}

export const stockText = (s) => (s && Number(s.qty) > 0 ? t("mropen.stock", { qty: num(s.qty), unit: s.unit || "" }) : "");

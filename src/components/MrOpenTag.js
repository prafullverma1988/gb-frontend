// MR par "Isi site par pehle se open" ki patti (9 Dec 2026) — approver ke liye.
// Server faisla-baaki MR par row.open_dup = [...] (wahi site, wahi material ki
// doosri khuli MR), row.open_dup_more aur row.open_ack = { of, reason, note }
// (banane wale ne list dekh kar kya wajah di) bhejta hai — gb-backend
// utils/mrOpen.js. Pehli MR aapne hi approve ki ho to "aapne" likha aata hai.
import React from "react";
import { t } from "../i18n";
import { openLines, reasonText } from "../utils/mrOpenText";

export default function MrOpenTag({ o, more, ack, style }) {
  if (!o || !o.length) return null;
  const why = ack ? [reasonText(ack.reason), ack.note].filter(Boolean).join(" — ") : "";
  return (
    <div data-mr-open style={{ marginTop: 4, padding: "5px 9px", borderRadius: 6, background: "#FFFBEB", border: "1px solid #FDE68A", fontSize: 11, color: "#92400E", lineHeight: 1.45, ...style }}>
      <div style={{ fontWeight: 700 }}>⚠ {t("mropen.tag_title")}</div>
      {o.map((x) => {
        const L = openLines(x);
        return (
          <div key={x.id || x.mr_no} style={{ marginTop: 2 }}>
            <span style={{ fontWeight: 700 }}>{L.head}</span>
            <span style={{ color: "#78350F" }}> — {L.sub.join(" · ")}</span>
            {L.mine && <span style={{ marginLeft: 4, fontWeight: 700, color: "#B91C1C" }}>●</span>}
          </div>
        );
      })}
      {more > 0 && <div>{t("mropen.more", { n: more })}</div>}
      {ack && <div style={{ marginTop: 3, color: "#1E3A8A" }}>{why ? t("mropen.ack", { why }) : t("mropen.ack_none")}</div>}
    </div>
  );
}

// Approve dabane se pehle — pehle se open MR ho to ek baar poochho.
// item: server row (open_dup ke saath). true = approve karo.
export async function confirmMrOpenApprove(item, name) {
  const list = item && item.open_dup;
  if (!list || !list.length) return true;
  const n = list.length + (Number(item.open_dup_more) || 0);
  const lines = list.map((x) => { const L = openLines(x); return "• " + L.head + "\n   " + L.sub.join(" · "); });
  const msg = {
    title: t("mropen.appr_q_title", { item: name || item.item_name || item.title || "", n }),
    desc: lines.join("\n") + "\n\n" + t("mropen.appr_q_hint"),
    confirmLabel: t("mropen.appr_q_go"),
    variant: "primary",
  };
  if (typeof window !== "undefined" && typeof window.confirmAsync === "function") return !!(await window.confirmAsync(msg));
  return typeof window !== "undefined" ? window.confirm(msg.title + "\n\n" + msg.desc) : true;
}

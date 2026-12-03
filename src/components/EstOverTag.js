// MR par "Estimate se zyada" ka nishaan (4 Dec 2026) — server row.est_over = { est, asked, unit }
// bhejta hai (utils/mrEstimate.js), sirf faisla-baaki MR par aur setting chalu ho tabhi.
import React from "react";
import { t } from "../i18n";

export const qtyText = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });

export default function EstOverTag({ o, style }) {
  if (!o) return null;
  return (
    <div data-est-over style={{ display: "inline-block", marginTop: 3, fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 5,
      background: "#FEF2F2", color: "#B91C1C", border: "1px solid #FECACA", ...style }}>
      {t("matest.over_tag", { est: qtyText(o.est), asked: qtyText(o.asked), unit: o.unit })}
    </div>
  );
}

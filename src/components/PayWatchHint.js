// ── Payment form ka sujhaav: TDS kitna kaatna hai, aaj kitna cash ho jaayega ──
// (4 Dec 2026, GET /tax-watch/pay-check). Sirf batata hai — save kabhi nahi rokta.
// Switch band ho, party Library ki na ho, ya kahne ko kuch na ho to kuch nahi dikhta.
import { useEffect, useState } from "react";
import api from "../config/api";
import { T } from "../modules/shared/tokens";
import { t } from "../i18n";
import { useTaxPrefs } from "../utils/taxPrefs";

const inr = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");

// ({ tds, cash }, rakam) → [{ k, text, sub }] — phone (components/PayWatchHint.js) me bhi yahi baat.
// crossing = is payment se saal ki limit paar, aur pehle ki rakam par TDS bana hi nahi tha.
export function payWatchLines(d, amount) {
  const out = [];
  const x = d && d.tds, c = d && d.cash;
  if (x && x.state === "near") out.push({ k: "near", text: t("paywatch.near", { after: inr(x.after), left: inr(x.left) }) });
  if (x && x.state === "due") {
    const p = { rate: x.rate, tds: inr(x.tds), base: inr(x.base), before: inr(x.before), after: inr(x.after) };
    const all = x.crossing && x.base >= x.after - 1;
    out.push({ k: "tds", text: t(all ? "paywatch.crossing" : x.after > x.limit ? "paywatch.over" : "paywatch.single", p), sub: [amount > 0 && x.tds > amount && t("paywatch.more"), !x.has_pan && t("paywatch.no_pan")].filter(Boolean).join(" ") });
  }
  if (x && x.state === "billed") out.push({ k: "billed", text: t("paywatch.billed", { rate: x.rate, tds: inr(x.tds), base: inr(x.base) }), sub: x.has_pan ? "" : t("paywatch.no_pan") });
  if (c) out.push({ k: "cash", text: c.total == null ? t("paywatch.cash_plain", { limit: inr(c.limit) }) : t("paywatch.cash", { total: inr(c.total), limit: inr(c.limit) }), sub: t("paywatch.cash_sub") });
  return out;
}

export default function PayWatchHint({ partyId, amount, date, accountId, mop, via, kind, style }) {
  const on = useTaxPrefs();
  const [d, setD] = useState(null);
  const amt = Number(amount) || 0;
  const ask = (on.tds || on.cash) && partyId && amt > 0;
  useEffect(() => {
    setD(null);
    if (!ask) return undefined;
    let alive = true;
    const q = new URLSearchParams({ party_id: partyId, amount: amt });
    if (date) q.set("date", date);
    if (accountId) q.set("account_id", accountId);
    if (mop) q.set("mop", mop);
    if (via) q.set("via", via);
    if (kind) q.set("kind", kind);
    const h = setTimeout(() => {
      Promise.resolve(api.get("/tax-watch/pay-check?" + q)).then((r) => { if (alive && r?.success) setD(r.data); }).catch(() => {});
    }, 400);
    return () => { alive = false; clearTimeout(h); };
  }, [ask, partyId, amt, date, accountId, mop, via, kind]);

  const lines = payWatchLines(d, amt);
  if (!lines.length) return null;
  return (
    <div role="status" style={{ padding: "8px 12px", borderRadius: 8, background: T.ambL, border: `1px solid ${T.ambM}`, display: "flex", flexDirection: "column", gap: 6, ...style }}>
      {lines.map((l) => (
        <div key={l.k} style={{ fontSize: 12, lineHeight: 1.45 }}>
          <div style={{ fontWeight: 600, color: T.amb }}>{l.text}</div>
          {l.sub && <div style={{ fontSize: 11.5, color: T.t3 }}>{l.sub}</div>}
        </div>
      ))}
    </div>
  );
}

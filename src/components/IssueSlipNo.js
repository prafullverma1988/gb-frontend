// ── Chhapi issue slip ka serial no. (RKU SL 36) ───────────────────
// Store saaman dete waqt apni chhapi book ki slip bharta hai; har panne par
// alag laal number. Slip ki photo lagte hi server AI se number padhta hai aur
// khaana bhar deta hai — dekh kar Save karo, ya haath se likho. Wahi number isi
// store me pehle aa chuka ho to peela hint (rok nahi). App me yahi niyam:
// sanchalan-app/src/components/IssueSlip.js.
import { useState, useEffect, useRef } from "react";
import api from "../config/api";
import { t } from "../i18n";
import { T } from "../modules/shared/tokens";

const trim = (v) => String(v == null ? "" : v).trim();

// urls = lagi hui photo. whId = store (na do to /warehouse/* par chuna hua store
// api helper khud lagata hai). quiet = usi khaane me saaman ki photo bhi aati hai
// (asset) — "ye slip nahi" mat kaho. open = modal khula: band hote hi sab saaf.
export function useIssueSlip({ urls, whId, quiet = false, open = true }) {
  const [no, setNoRaw] = useState("");
  const [msg, setMsg] = useState(null);      // { ok, no?, text? }
  const [dup, setDup] = useState(null);
  const [reading, setReading] = useState(false);
  const tried = useRef(new Set());
  const cur = useRef({}); cur.current = { no, whId };
  const run = useRef(0);                     // modal band / component hata → purana jawab chhodo
  useEffect(() => {
    if (!open) return undefined;
    tried.current = new Set(); setNoRaw(""); setMsg(null); setDup(null); setReading(false);
    return () => { run.current++; };
  }, [open]);

  const next = open && !trim(no) && !reading ? (urls || []).find((u) => u && !tried.current.has(u)) : null;
  useEffect(() => {
    if (!next) return;
    tried.current.add(next);
    const my = run.current;
    setReading(true); setMsg(null);
    const body = { photo_url: next };
    if (cur.current.whId) body.warehouse_id = Number(cur.current.whId);
    api.post("/warehouse/read-issue-slip", body, { timeoutMs: 120000 }).catch(() => null).then((r) => {
      if (my !== run.current) return;
      setReading(false);
      const d = r && r.success ? r.data || {} : null;
      const got = d && d.read ? d.read.slip_no : null;
      if (got) {
        if (trim(cur.current.no)) return;    // padhte-padhte haath se likh diya
        setNoRaw(got); setDup(d.dup || null); setMsg({ ok: true, no: got });
      } else if (d) setMsg({ ok: false, text: t("warehouse.slipno_unread") });
      else if (!quiet) setMsg({ ok: false, text: (r && r.message) || t("warehouse.slipno_unread") });
    });
  }, [next, quiet]);

  const count = (urls || []).filter(Boolean).length;
  useEffect(() => { if (!count) { tried.current = new Set(); setMsg(null); } }, [count]);

  const check = async () => {
    const v = trim(cur.current.no), my = run.current;
    if (!v) { setDup(null); return; }
    const wh = cur.current.whId ? "&warehouse_id=" + encodeURIComponent(cur.current.whId) : "";
    const r = await api.get("/warehouse/issue-slip-check?no=" + encodeURIComponent(v) + wh).catch(() => null);
    if (my === run.current && trim(cur.current.no) === v) setDup((r && r.success && r.data && r.data.dup) || null);
  };
  // Store badla — doosre store ki book alag hai.
  useEffect(() => { if (trim(cur.current.no)) check(); }, [whId]); // eslint-disable-line react-hooks/exhaustive-deps

  return { no, value: trim(no) || null, setNo: (v) => { setNoRaw(v); setDup(null); setMsg(null); }, msg, dup, reading, check };
}

export default function IssueSlipNo({ s, style }) {
  const line = s.reading ? { c: T.t3, x: t("warehouse.slipno_reading") }
    : s.dup ? { c: T.amb, x: t("warehouse.slipno_dup", { no: trim(s.no) || "—", ref: s.dup.no || "—" }) }
    : s.msg ? (s.msg.ok ? { c: T.t3, x: t("warehouse.slipno_read", { no: s.msg.no }) } : { c: T.amb, x: s.msg.text })
    : { c: T.t4, x: t("warehouse.slipno_hint") };
  return (
    <div style={style}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 5 }}>{t("warehouse.slipno_label")}</div>
      <input value={s.no} onChange={(e) => s.setNo(e.target.value)} onBlur={s.check} maxLength={60} aria-label={t("warehouse.slipno_label")} placeholder={t("warehouse.slipno_ph")}
        style={{ width: "100%", maxWidth: 260, padding: "7px 10px", borderRadius: 7, border: `1.5px solid ${s.dup ? T.amb : T.b1}`, fontSize: 12.5, outline: "none", boxSizing: "border-box", fontFamily: "inherit", color: T.t1, background: T.surface }} />
      <div style={{ fontSize: 10.5, color: line.c, marginTop: 4, fontWeight: line.c === T.amb ? 700 : 400 }}>{line.x}</div>
    </div>
  );
}

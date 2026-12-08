// ── Chhapi issue slip ka serial no. (RKU SL 36) ───────────────────
// Store saaman dete waqt apni chhapi book ki slip bharta hai; har panne par
// alag laal number. Slip ki photo lagte hi server AI se number padhta hai aur
// khaana bhar deta hai — dekh kar Save karo, ya haath se likho. Wahi number isi
// store me pehle aa chuka ho to peela hint (rok nahi). App me yahi niyam:
// sanchalan-app/src/components/IssueSlip.js.
// Slip padhna (AI) premium (8 Dec 2026): company me band ho to padhna hi nahi —
// number sirf haath se. Chalu ho aur photo se number na padha jaaye to `unread`
// = true → save ke saath slip_unread: ["issue_slip"] (Flag Center me "Slip").
import { useState, useEffect, useRef } from "react";
import api from "../config/api";
import { t } from "../i18n";
import { T } from "../modules/shared/tokens";
import { slipReadOn, slipReadOff } from "../utils/slipRead";

const trim = (v) => String(v == null ? "" : v).trim();

// urls = lagi hui photo. whId = store (na do to /warehouse/* par chuna hua store
// api helper khud lagata hai). quiet = usi khaane me saaman ki photo bhi aati hai
// (asset) — "ye slip nahi" mat kaho. open = modal khula: band hote hi sab saaf.
export function useIssueSlip({ urls, whId, quiet = false, open = true }) {
  const [no, setNoRaw] = useState("");
  const [msg, setMsg] = useState(null);      // { ok, no?, text? }
  const [dup, setDup] = useState(null);
  const [reading, setReading] = useState(false);
  const [offSeen, setOffSeen] = useState(false);     // server ne SLIP_READ_OFF kaha
  const slipOn = !offSeen && slipReadOn();          // Slip padhna (AI) — company ka switch
  const [outcome, setOutcome] = useState({});        // photo url → "ok" | "fail" (padhne ka nateeja)
  const tried = useRef(new Set());
  const cur = useRef({}); cur.current = { no, whId };
  const run = useRef(0);                     // modal band / component hata → purana jawab chhodo
  useEffect(() => {
    if (!open) return undefined;
    tried.current = new Set(); setNoRaw(""); setMsg(null); setDup(null); setReading(false); setOutcome({});
    return () => { run.current++; };
  }, [open]);

  const next = slipOn && open && !trim(no) && !reading ? (urls || []).find((u) => u && !tried.current.has(u)) : null;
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
      if (slipReadOff(r)) { setOffSeen(true); setMsg(null); return; }   // band company — sirf haath se
      const d = r && r.success ? r.data || {} : null;
      const got = d && d.read ? d.read.slip_no : null;
      // quiet (asset): usi khaane me saaman ki photo bhi — "ye slip nahi" ko na-padhi slip mat gino.
      const fail = !got && !(quiet && r && r.not_slip);
      if (got || fail) setOutcome((o) => ({ ...o, [next]: got ? "ok" : "fail" }));
      if (got) {
        if (trim(cur.current.no)) return;    // padhte-padhte haath se likh diya
        setNoRaw(got); setDup(d.dup || null); setMsg({ ok: true, no: got });
      } else if (d) setMsg({ ok: false, text: t("warehouse.slipno_unread") });
      else if (!quiet) setMsg({ ok: false, text: (r && r.message) || t("warehouse.slipno_unread") });
    });
  }, [next, quiet]);

  const count = (urls || []).filter(Boolean).length;
  useEffect(() => { if (!count) { tried.current = new Set(); setMsg(null); setOutcome({}); } }, [count]);
  // Padhne ki koshish hui aur lagi hui kisi photo se number nahi mila (padhai chal rahi ho to abhi nahi).
  const live = (urls || []).filter(Boolean);
  const unread = slipOn && !reading && !live.some((u) => outcome[u] === "ok") && live.some((u) => outcome[u] === "fail");

  const check = async () => {
    const v = trim(cur.current.no), my = run.current;
    if (!v) { setDup(null); return; }
    const wh = cur.current.whId ? "&warehouse_id=" + encodeURIComponent(cur.current.whId) : "";
    const r = await api.get("/warehouse/issue-slip-check?no=" + encodeURIComponent(v) + wh).catch(() => null);
    if (my === run.current && trim(cur.current.no) === v) setDup((r && r.success && r.data && r.data.dup) || null);
  };
  // Store badla — doosre store ki book alag hai.
  useEffect(() => { if (trim(cur.current.no)) check(); }, [whId]); // eslint-disable-line react-hooks/exhaustive-deps

  return { no, value: trim(no) || null, setNo: (v) => { setNoRaw(v); setDup(null); setMsg(null); }, msg, dup, reading, check, unread, auto: slipOn };
}

export default function IssueSlipNo({ s, style }) {
  const line = s.reading ? { c: T.t3, x: t("warehouse.slipno_reading") }
    : s.dup ? { c: T.amb, x: t("warehouse.slipno_dup", { no: trim(s.no) || "—", ref: s.dup.no || "—" }) }
    : s.msg ? (s.msg.ok ? { c: T.t3, x: t("warehouse.slipno_read", { no: s.msg.no }) } : { c: T.amb, x: s.msg.text })
    : { c: T.t4, x: t(s.auto === false ? "warehouse.slipno_hint_manual" : "warehouse.slipno_hint") };
  return (
    <div style={style}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 5 }}>{t("warehouse.slipno_label")}</div>
      <input value={s.no} onChange={(e) => s.setNo(e.target.value)} onBlur={s.check} maxLength={60} aria-label={t("warehouse.slipno_label")} placeholder={t("warehouse.slipno_ph")}
        style={{ width: "100%", maxWidth: 260, padding: "7px 10px", borderRadius: 7, border: `1.5px solid ${s.dup ? T.amb : T.b1}`, fontSize: 12.5, outline: "none", boxSizing: "border-box", fontFamily: "inherit", color: T.t1, background: T.surface }} />
      <div style={{ fontSize: 10.5, color: line.c, marginTop: 4, fontWeight: line.c === T.amb ? 700 : 400 }}>{line.x}</div>
    </div>
  );
}

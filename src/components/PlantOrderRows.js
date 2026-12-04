// Plant ke order (Production Plant — concrete / hot-mix) jinka faisla baaki hai,
// MR ke saath. 4 Dec 2026, Prafull: "rmc order ka approval MR me show hona chahiye".
//
// Item GET /approvals/pending se aata hai (_source "rmc_order", gb-backend
// utils/rmcOrders.js). Faisla PATCH /approvals/rmcord_<id>/action — server RMC ka
// Approve tick dekhta hai. Plant / arrangement chunna ho to Production Plant ›
// Orders se; yahan sirf haan / na.
import { useRef, useState } from "react";
import api from "../config/api";
import apiCache from "../utils/apiCache";
import { t } from "../i18n";

export const isPlantOrder = (i) => !!i && i._source === "rmc_order";

const C = { b: "#E2E8F0", t1: "#0F172A", t2: "#374151", t3: "#64748B", t4: "#94A3B8", ind: "#4B45C4", indL: "#EEF0FB",
  grn: "#15803D", red: "#DC2626", redB: "#FECACA", ambB: "#FDE68A", ambL: "#FFFBEB", amb: "#B45309" };

const when = (v) => {
  const d = v ? new Date(v) : null;
  if (!d || isNaN(d)) return "";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
};

// "Pour: 18 Oct, 10:00 am · Pump chahiye · Slab 3rd floor · Plant: Bhilai Plant 1"
export const plantOrderLine = (p) => (!p ? "" : [
  p.pour_at ? t("plant_order.pour", { when: when(p.pour_at) }) : "",
  p.pump ? t("plant_order.pump") : "",
  p.task || "",
  p.plant ? t("plant_order.plant", { name: p.plant }) : "",
].filter(Boolean).join(" · "));

// Reject ki wajah zaroori (server bhi maangta hai). null = Cancel / khaali.
export async function askPlantRejectReason() {
  const why = await window.promptAsync({ message: t("plant_order.reject_why"), multiline: true, cancelLabel: t("common.cancel") });
  if (why == null) return null;
  if (!String(why).trim()) { window.alert(t("plant_order.reject_need")); return null; }
  return String(why).trim();
}

const waiting = (i) => {
  const role = i._waitingOn || i.pending_role || "";
  const more = Number(i._waitingOnMore) || 0;
  return i._waitingOnName ? `${role}: ${i._waitingOnName}${more > 0 ? ` +${more}` : ""}` : role;
};

export default function PlantOrderRows({ items, onDone, style }) {
  const [busyId, setBusyId] = useState(null);
  const [err, setErr] = useState("");
  const lock = useRef(false);
  if (!items || !items.length) return null;

  const act = async (item, action) => {
    if (lock.current) return;
    lock.current = true; setErr("");
    try {
      const why = action === "reject" ? await askPlantRejectReason() : null;
      if (action === "reject" && !why) return;
      setBusyId(item.id);
      const r = await api.patch("/approvals/" + item.id + "/action", { action, remarks: why });
      // Kisi aur ne (phone se) pehle faisla kar diya — wo bhi "ho gaya" hi hai.
      if (r && (r.success || r.code === "ALREADY_REVIEWED")) { apiCache.refreshApprovals(); onDone(item); }
      if (!r || !r.success) setErr((r && r.message) || t("common.something_went_wrong"));
    } finally { lock.current = false; setBusyId(null); }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, ...(style || {}) }}>
      {err && <div style={{ padding: "8px 12px", background: "#FEF2F2", border: "1px solid " + C.redB, borderRadius: 7, fontSize: 12, color: C.red }}>{err}</div>}
      {items.map((i) => {
        const busy = busyId === i.id;
        const line = plantOrderLine(i._plant_order);
        return (
          <div key={i.id} style={{ background: "white", border: "1px solid " + C.b, borderLeft: "3px solid " + C.ind, borderRadius: 8, padding: "10px 13px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 3 }}>
                <span style={{ fontSize: 9.5, fontWeight: 700, color: C.ind, background: C.indL, padding: "1px 7px", borderRadius: 10 }}>{t("plant_order.label")}</span>
                <span style={{ fontSize: 10, color: C.t4 }}>{i.ref_no}</span>
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: C.t1 }}>{i.title}</div>
              {line && <div style={{ fontSize: 11.5, color: C.t2, marginTop: 2 }}>{line}</div>}
              {i.notes && <div style={{ fontSize: 11, color: C.t3, marginTop: 2 }}>{i.notes}</div>}
              <div style={{ fontSize: 10.5, color: C.t4, marginTop: 2 }}>{[i.project_name, i.submitted_by_name].filter(Boolean).join(" · ")}</div>
            </div>
            {i._canActNow !== false ? (
              <div style={{ display: "flex", gap: 6, flex: "0 1 auto" }}>
                <button onClick={() => act(i, "reject")} disabled={busy}
                  style={{ padding: "6px 14px", borderRadius: 6, background: "white", border: "1px solid " + C.redB, color: C.red, fontSize: 11.5, fontWeight: 600, cursor: busy ? "default" : "pointer", opacity: busy ? .5 : 1, fontFamily: "inherit" }}>
                  {t("common.reject")}
                </button>
                <button onClick={() => act(i, "approve")} disabled={busy}
                  style={{ padding: "6px 18px", borderRadius: 6, background: C.grn, border: "none", color: "white", fontSize: 11.5, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy ? .6 : 1, fontFamily: "inherit" }}>
                  {busy ? t("common.approving") : t("common.approve")}
                </button>
              </div>
            ) : (
              <span style={{ fontSize: 10.5, color: C.amb, background: C.ambL, border: "1px solid " + C.ambB, borderRadius: 7, padding: "4px 9px" }}>
                ⏳ {t("plant_order.waiting", { who: waiting(i) })}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

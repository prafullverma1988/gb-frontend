// Settings ke page me "ye setting doosre module me hai" wale card (3 Dec 2026, Prafull:
// "team and hr setting link de, dono jagah sahi rahega"). Setting apne module me hi
// rehti hai — yahan sirf abhi kya set hai (jahan server batata hai) aur "Kholo".
// onOpen(nav, to) = App ka openModuleAt → module seedha usi tab par khulta hai.
import { useEffect, useState } from "react";
import api from "../../config/api";
import { t } from "../../i18n";
import { canAny } from "../../utils/perms";

const ok = (r) => (r && r.success ? r.data : null);
// nav / to: App.js openModuleAt; module apne openAt prop se padhta hai.
export const LINKS = {
  letterhead: { k: "settings.lk_letterhead", nav: "crm", to: "letterhead", inK: "settings.lk_in_crm" },
  geofence:   { k: "settings.lk_geofence", nav: "payroll", to: "sites", inK: "settings.lk_in_hr" },
  payroll:    { k: "settings.lk_payroll", nav: "payroll", to: "config", inK: "settings.lk_in_hr",
    load: () => api.get("/payroll/settings").then(ok),
    value: (d) => (d.salary_day ? t("settings.lk_payroll_v", { d: d.salary_day, w: d.working_days || 26 }) : t("settings.lk_payroll_v0", { w: d.working_days || 26 })) },
  daily:      { k: "settings.lk_daily", nav: "payroll", to: "daily", inK: "settings.lk_in_hr" },
  machinery:  { k: "settings.lk_machinery", nav: "machinery", to: "msettings", inK: "settings.lk_in_machinery",
    show: () => canAny("Settings", "edit", { strict: true }),
    load: () => api.get("/equipment/settings").then(ok),
    value: (d) => t(Number(d.start_stop) ? "settings.lk_machinery_on" : "settings.lk_machinery_off") },
  expense:    { k: "settings.lk_expense", nav: "library", to: "expense_library", inK: "settings.lk_in_library",
    load: () => api.get("/company-expenses/templates").then((r) => (r && r.success ? { day: r.checklist_day } : null)),
    value: (d) => (d.day ? t("settings.lk_expense_v", { d: d.day }) : "") },
};

// Ek card — andar ke link (Photo Settings) ke liye bhi yahi.
export function LinkCard({ T, title, desc, value, onOpen }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", padding: "14px 22px", borderRadius: T.radius, border: `1px solid ${T.border}`, background: T.card, marginBottom: 12 }}>
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 650, color: T.text }}>{title}</div>
        <div style={{ fontSize: 12.5, color: T.textMid, marginTop: 2, lineHeight: 1.5 }}>{desc}</div>
        {value ? <div style={{ fontSize: 12.5, color: T.text, marginTop: 4, fontWeight: 600 }}>{value}</div> : null}
      </div>
      <button type="button" onClick={onOpen}
        style={{ padding: "8px 16px", borderRadius: 8, background: T.blueSoft, color: T.blue, border: `1px solid ${T.blue}33`, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
        {t("settings.lk_open")}
      </button>
    </div>
  );
}

export default function LinkCards({ T, ids, onOpen }) {
  const shown = ids.filter((id) => !LINKS[id].show || LINKS[id].show());
  const [vals, setVals] = useState({});
  const key = shown.join(",");
  useEffect(() => {
    let alive = true;
    shown.forEach((id) => {
      const L = LINKS[id];
      if (!L.load) return;
      // Haq na ho / network na ho to sirf value nahi dikhti — link chalta rehta hai.
      Promise.resolve().then(L.load).then((d) => { if (alive && d) setVals((v) => ({ ...v, [id]: L.value(d) })); }).catch(() => {});
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown.length || !onOpen) return null;
  return (
    <div style={{ marginTop: 4 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.textLight, margin: "0 2px 8px" }}>{t("settings.lk_head")}</div>
      {shown.map((id) => {
        const L = LINKS[id];
        return <LinkCard key={id} T={T} title={t(L.k)} desc={t(L.k + "_d") + " " + t(L.inK)} value={vals[id]} onOpen={() => onOpen(L.nav, L.to)} />;
      })}
    </div>
  );
}

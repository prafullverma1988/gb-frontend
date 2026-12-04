// Punch In / Out ka samay aur jagah, ek line me — jagah dabao to Google Maps
// (RKU SL 28). Jagah na mili ho (GPS band, ya system ne punch-out kiya) to saaf
// likha aata hai, link nahi. App me sanchalan-app/src/components/PunchPlaces.js.
import { t } from "../i18n";
import { T } from "../modules/shared/tokens";

const hm = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

function One({ label, at, lat, lng }) {
  const has = lat != null && lng != null;
  return (
    <span style={{ whiteSpace: "nowrap" }}>
      <b style={{ color: T.t3 }}>{label}</b> {at ? hm(at) : t("payroll.punch_chalu")}
      {at && (has
        ? <> <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
            title={`${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`} style={{ color: T.ind, fontWeight: 700, textDecoration: "none" }}>{t("payroll.map")}</a></>
        : <span style={{ color: T.t4 }}> · {t("payroll.punch_jagah_nahi")}</span>)}
    </span>
  );
}

// s = attendance_sessions ki row (punch_in_at / _lat / _lng, punch_out_at / _lat / _lng)
export default function PunchPlaces({ s, style }) {
  return (
    <span style={{ display: "inline-flex", gap: 12, flexWrap: "wrap", fontSize: 10.5, color: T.t2, ...style }}>
      <One label={t("payroll.punch_in_short")} at={s.punch_in_at} lat={s.punch_in_lat} lng={s.punch_in_lng} />
      <One label={t("payroll.punch_out_short")} at={s.punch_out_at} lat={s.punch_out_lat} lng={s.punch_out_lng} />
    </span>
  );
}

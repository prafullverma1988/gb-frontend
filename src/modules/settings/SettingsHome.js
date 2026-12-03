// Settings kholte hi pehla page (3 Dec 2026): 6 hisse, har page ka naam + ek line.
// Pehle seedha Company Profile ka form khulta tha — kya kahan hai, pata hi nahi chalta tha.
import { t } from "../../i18n";
import { nameKey, descKey } from "./menu";

export default function SettingsHome({ T, groups, iconOf, onOpen }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 20, alignItems: "start", maxWidth: 1180 }}>
      {groups.map((g) => (
        <section key={g.id} aria-label={t(g.k)} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: T.radius }}>
          <h3 style={{ margin: 0, padding: "14px 20px 10px", fontSize: 15, fontWeight: 700, color: T.text }}>{t(g.k)}</h3>
          {g.pages.map((p) => {
            const Ic = iconOf(p.id);
            return (
              <button key={p.id} type="button" onClick={() => onOpen(p.id)}
                onMouseEnter={(e) => { e.currentTarget.style.background = T.borderLight; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                style={{ display: "flex", gap: 14, alignItems: "flex-start", width: "100%", textAlign: "left", padding: "11px 20px", border: "none", borderTop: `1px solid ${T.borderLight}`, background: "transparent", cursor: "pointer", fontFamily: "inherit" }}>
                <span style={{ marginTop: 2, flexShrink: 0 }}>{Ic && <Ic size={17} color={T.textLight} />}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: T.text }}>{t(nameKey(p.id))}</span>
                  <span style={{ display: "block", fontSize: 12.5, color: T.textMid, marginTop: 1, lineHeight: 1.45 }}>{t(descKey(p.id))}</span>
                </span>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

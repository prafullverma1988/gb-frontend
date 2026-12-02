// Settings ke baayein menu ki khoj (2 Dec 2026, Prafull). Likhte hi menu ki jagah
// nateeje: setting ka naam + kis tab › kis hisse me. Click → SettingsModule wahi
// tab kholta hai. Nateeje baayein hi rehte hain, taaki ek ke baad doosra dekh sako.
// Hisaab searchIndex.js me. Keyboard: "/" = khoj, ↑ ↓ Enter, Esc = saaf.
import { useEffect, useRef } from "react";
import { t } from "../../i18n";
import { marks, scrollInside } from "./searchIndex";

export function SearchBox({ T, value, onChange, onFocus, onMove, onEnter, inputRef }) {
  // "/" — jab aadmi kahin aur likh na raha ho aur koi dabba (modal) upar na khula ho.
  useEffect(() => {
    const h = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = document.activeElement;
      if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
      if (!inputRef.current) return;
      e.preventDefault();
      inputRef.current.focus();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [inputRef]);

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); onMove(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); onMove(-1); }
    else if (e.key === "Enter") { e.preventDefault(); onEnter(); }
    else if (e.key === "Escape" && value) { e.preventDefault(); e.stopPropagation(); onChange(""); }
  };
  return (
    <div style={{ position: "relative", marginTop: 12 }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={T.textLight} strokeWidth="2" strokeLinecap="round" aria-hidden="true"
        style={{ position: "absolute", left: 10, top: 10, pointerEvents: "none" }}>
        <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.5" y2="16.5" />
      </svg>
      <input ref={inputRef} type="text" value={value} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} onKeyDown={onKey}
        placeholder={t("settings.srch_ph")} aria-label={t("settings.srch_ph")} autoComplete="off" spellCheck={false}
        style={{ width: "100%", height: 34, boxSizing: "border-box", padding: "0 30px 0 31px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.bg, fontSize: 13, fontFamily: "inherit", color: T.text }} />
      {value && (
        <button type="button" onClick={() => { onChange(""); if (inputRef.current) inputRef.current.focus(); }} aria-label={t("settings.srch_clear")} title={t("settings.srch_clear")}
          style={{ position: "absolute", right: 3, top: 3, width: 28, height: 28, border: "none", background: "transparent", color: T.textLight, fontSize: 17, lineHeight: 1, cursor: "pointer", padding: 0 }}>×</button>
      )}
    </div>
  );
}

export function SearchResults({ T, q, results, cursor, pickedId, onPick, iconOf }) {
  const listRef = useRef(null);
  useEffect(() => {
    const el = listRef.current && listRef.current.querySelector("[data-cursor='1']");
    if (el) scrollInside(listRef.current.parentElement, el);   // parent = menu ka scroll dabba
  }, [cursor, q]);

  if (!results.length) {
    return (
      <div style={{ padding: "22px 20px", fontSize: 13, color: T.textMid, lineHeight: 1.5 }}>
        <div style={{ fontWeight: 600, color: T.text, overflowWrap: "anywhere" }}>{t("settings.srch_none", { q: q.trim() })}</div>
        <div style={{ fontSize: 12, color: T.textLight, marginTop: 4 }}>{t("settings.srch_none_hint")}</div>
      </div>
    );
  }
  return (
    <div ref={listRef}>
      <div style={{ fontSize: 11.5, color: T.textLight, padding: "8px 20px 6px" }}>{t("settings.srch_count", { n: results.length })}</div>
      {results.map((r, i) => {
        const on = r.id === pickedId;
        const Ic = iconOf(r.tab);
        const path = r.isTab ? t("settings.srch_tab") : [r.tabName, r.group !== r.tabName && r.group].filter(Boolean).join(" › ");
        return (
          <button key={r.id} type="button" onClick={() => onPick(r, i)} data-cursor={i === cursor ? "1" : undefined} aria-current={on ? "true" : undefined}
            style={{ width: "100%", display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 14px 8px 20px", border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit",
              background: on ? T.blueSoft : i === cursor ? T.borderLight : "transparent", borderRight: `3px solid ${on ? T.blue : "transparent"}` }}>
            <span style={{ marginTop: 2, flexShrink: 0 }}>{Ic && <Ic size={15} color={on ? T.blue : T.textLight} />}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 13, lineHeight: 1.35, color: on ? T.blue : T.text, overflowWrap: "anywhere" }}>
                {marks(r.name, q).map((m, j) => (m.on ? <b key={j} style={{ fontWeight: 700 }}>{m.text}</b> : <span key={j}>{m.text}</span>))}
              </span>
              <span style={{ display: "block", fontSize: 11.5, lineHeight: 1.35, color: T.textLight, marginTop: 2, overflowWrap: "anywhere" }}>{path}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

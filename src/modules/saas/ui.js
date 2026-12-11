// Sanchalan HQ design kit — SaaS Admin module ka apna (module-owned, tokens.js dekho).
//
// Niyam (Dec 2026 redesign — saada, Stripe/Linear jaisa):
//   • Har desk = <Page title sub actions> → PageHeader (20/700) + content. Ek hi title.
//   • Rang sirf signal (status, alert). Sajavat ke rang nahi: KPI tile, card,
//     header sab safed + hairline (T.b1). Gradient / rangeen top-border nahi.
//   • Ek type scale (TY): 11 · 12 · 13 · 13.5 · 15 · 20 · 22. Naya size mat banao.
//   • Button: primary (teal) / outline (neutral) / ghost — color={T.red} = danger.
//     Height md 32 / sm 28, radius 7.
//   • Filter = <Chips>, sub-view = <Tabs>, khoj = <SearchBox>, line = <Toolbar>.
//   • Table: `tb` styles (th/td/num) + className "hqk-row" (hover).
//   • Loading = <Skeleton>, khaali = <EmptyState>, chetavni = <Callout tone>.
import { useEffect, useState, useRef, Children } from "react";
import PickSelect from "../../components/PickSelect";
// IcX / IcChk are used as JSX tags inside Toast. Base ESLint's no-undef does
// NOT treat <Foo/> as a reference to Foo, so these went missing in the file
// split, compiled clean, and threw the moment the first toast rendered.
import { T, IcX, IcChk, IcSearch } from "./tokens";

// ── TYPE SCALE ─────────────────────────────────────────────────────────
const TY = { xs: 11, sm: 12, md: 13, lg: 13.5, h2: 15, title: 20, kpi: 22 };

// Hover / focus / skeleton — inline style me nahi hote, isliye ek chhoti
// stylesheet (sirf ek baar, module ki apni class "hqk-*").
(function ensureKitCss() {
  if (typeof document === "undefined" || document.getElementById("hqk-css")) return;
  const s = document.createElement("style");
  s.id = "hqk-css";
  s.textContent = [
    ".hqk-btn:hover:not(:disabled){filter:brightness(0.95)}",
    ".hqk-btn:focus-visible,.hqk-chip:focus-visible,.hqk-tab:focus-visible{outline:2px solid " + T.bluM + ";outline-offset:1px}",
    ".hqk-chip:hover{border-color:" + T.b2 + "}",
    ".hqk-tab:hover{color:" + T.t1 + "}",
    ".hqk-row:hover{background:" + T.surfaceB + "}",
    "tr.hqk-row:last-child > td{border-bottom:none}",
    ".hqk-click{cursor:pointer;transition:border-color .15s, box-shadow .15s}",
    ".hqk-click:hover{border-color:" + T.b2 + ";box-shadow:0 1px 3px rgba(16,24,40,0.06)}",
    ".hqk-in:focus{border-color:" + T.blu + " !important;box-shadow:0 0 0 3px " + T.blu + "1F}",
    ".hqk-skel{animation:hqk-pulse 1.2s ease-in-out infinite}",
    "@keyframes hqk-pulse{0%,100%{opacity:.5}50%{opacity:1}}",
  ].join("\n");
  document.head.appendChild(s);
})();

// ── TONES (sirf signal ke liye) ────────────────────────────────────────
const TONES = {
  info:    [T.blu, T.bluL, T.bluM],
  ok:      [T.grn, T.grnL, T.grnM],
  warn:    [T.amb, T.ambL, T.ambM],
  danger:  [T.red, T.redL, T.redM],
  neutral: [T.t2,  T.surfaceB, T.b1],
};
const toneColor = (tone) => (tone && (TONES[tone] ? TONES[tone][0] : (T[tone] || tone))) || T.t1;

// ── TABLE STYLES ───────────────────────────────────────────────────────
// <table style={tb.table}> · <th style={tb.th}> · <td style={tb.td}> ·
// <tr className="hqk-row">. Grid-wali list ke liye tb.head(cols) + tb.line(cols).
const tb = {
  wrap:  { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, overflow: "hidden" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th:    { padding: "9px 14px", textAlign: "left", fontSize: 11, fontWeight: 600, color: T.t3, textTransform: "uppercase",
           letterSpacing: "0.4px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}`, whiteSpace: "nowrap" },
  td:    { padding: "11px 14px", color: T.t2, borderBottom: `1px solid ${T.b1}`, verticalAlign: "middle" },
  num:   { textAlign: "right", fontVariantNumeric: "tabular-nums" },
  head:  (cols) => ({ display: "grid", gridTemplateColumns: cols, gap: 12, padding: "9px 16px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}`,
           fontSize: 11, fontWeight: 600, color: T.t3, textTransform: "uppercase", letterSpacing: "0.4px" }),
  line:  (cols) => ({ display: "grid", gridTemplateColumns: cols, gap: 12, padding: "11px 16px", borderBottom: `1px solid ${T.b1}`, alignItems: "center", fontSize: 13, color: T.t2 }),
  primary: { fontSize: 13, fontWeight: 600, color: T.t1 },
  meta:    { fontSize: 11.5, color: T.t4, marginTop: 2 },
};

// Form label (sentence case — uppercase label padhne me bhaari).
const lbl = { fontSize: 12, fontWeight: 600, color: T.t2, display: "block", marginBottom: 6 };
const inputBase = { width: "100%", height: 34, padding: "0 11px", borderRadius: 7, border: `1px solid ${T.b2}`, fontSize: 13, color: T.t1,
  background: T.surface, outline: "none", boxSizing: "border-box", fontFamily: "inherit" };

// ── FEEDBACK ───────────────────────────────────────────────────────────
function Toast({ msg, type, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 3000); return () => clearTimeout(t); }, []);
  const err = type === "error";
  return (
    <div role="status" style={{ position:"fixed", top:20, right:24, zIndex:9999, padding:"10px 14px", borderRadius:8, maxWidth:420,
      background: T.surface, border:`1px solid ${err ? T.redM : T.b1}`, color: T.t1,
      fontSize:13, fontWeight:500, boxShadow:"0 8px 24px rgba(16,24,40,0.12)", display:"flex", alignItems:"center", gap:10 }}>
      <span style={{ width:20, height:20, borderRadius:"50%", background: err ? T.redL : T.grnL, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
        {err ? <IcX size={12} color={T.red}/> : <IcChk size={12} color={T.grn}/>}
      </span>
      <span style={{ flex:1 }}>{msg}</span>
      <button onClick={onClose} aria-label="Close" style={{ background:"none", border:"none", cursor:"pointer", color:T.t4, display:"flex", padding:2 }}><IcX size={12}/></button>
    </div>
  );
}

function Callout({ tone = "info", title, children, right, style: sx }) {
  const [c, l, m] = TONES[tone] || TONES.info;
  return (
    <div style={{ display:"flex", gap:10, alignItems:"flex-start", padding:"10px 14px", borderRadius:8, background:l, border:`1px solid ${m}`, marginBottom:14, ...sx }}>
      <span style={{ width:6, height:6, borderRadius:"50%", background:c, marginTop:7, flexShrink:0 }}/>
      <div style={{ flex:1, minWidth:0, fontSize:12.5, color:T.t2, lineHeight:1.55 }}>
        {title && <div style={{ fontWeight:600, color:c, marginBottom: children ? 2 : 0 }}>{title}</div>}
        {children}
      </div>
      {right && <div style={{ flexShrink:0, display:"flex", gap:8, alignItems:"center" }}>{right}</div>}
    </div>
  );
}

function Skeleton({ rows = 4, height = 14, style: sx }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12, padding:"12px 0", ...sx }} aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="hqk-skel" style={{ height, borderRadius:6, background:T.b1, width:`${94 - (i % 3) * 16}%` }}/>
      ))}
    </div>
  );
}

function EmptyState({ Icon, text, title, hint, action }) {
  return (
    <div style={{ textAlign:"center", padding:"44px 16px", color:T.t3 }}>
      {Icon && <div style={{ width:40, height:40, borderRadius:10, background:T.surfaceB, border:`1px solid ${T.b1}`, display:"inline-flex", alignItems:"center", justifyContent:"center" }}><Icon size={18} color={T.t4}/></div>}
      <div style={{ marginTop:10, fontSize:13.5, fontWeight:600, color:T.t2 }}>{title || text}</div>
      {hint && <div style={{ marginTop:4, fontSize:12.5, color:T.t3 }}>{hint}</div>}
      {action && <div style={{ marginTop:14, display:"inline-flex" }}>{action}</div>}
    </div>
  );
}

// ── CONTROLS ───────────────────────────────────────────────────────────
function Toggle({ value, onChange, disabled }) {
  const on = disabled || value;
  return (
    <div role="switch" aria-checked={!!on} onClick={() => !disabled && onChange(!value)}
      style={{ width:36, height:20, borderRadius:20, background: on ? T.blu : T.b2, opacity: disabled ? 0.6 : 1,
        cursor: disabled ? "not-allowed" : "pointer", position:"relative", transition:"background 0.2s", flexShrink:0 }}>
      <div style={{ width:16, height:16, borderRadius:"50%", background:"white", position:"absolute",
        top:2, left: on ? 18 : 2, transition:"left 0.2s", boxShadow:"0 1px 3px rgba(0,0,0,0.2)" }}/>
    </div>
  );
}

// variant: primary | outline (= secondary) | ghost. color={T.red} → danger.
// Baaki `color` (purane hare/baingani button) ab teal/neutral — ek hi primary rang.
function Btn({ children, onClick, color, variant = "primary", size = "md", disabled, style: sx, className, ...rest }) {
  const danger = color === T.red;
  const sm = size === "sm";
  let bg, fg, bd;
  if (variant === "primary") { bg = danger ? T.red : T.blu; fg = "#fff"; bd = "1px solid transparent"; }
  else if (variant === "ghost") { bg = "transparent"; fg = danger ? T.red : T.t2; bd = "1px solid transparent"; }
  else { bg = T.surface; fg = danger ? T.red : T.t1; bd = `1px solid ${danger ? T.redM : T.b2}`; }
  if (disabled) { if (variant === "primary") { bg = T.b2; fg = "#fff"; } else { fg = T.t4; } }
  return (
    <button onClick={onClick} disabled={disabled} className={"hqk-btn" + (className ? " " + className : "")} {...rest}
      style={{ display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6, height: sm ? 28 : 32, padding: sm ? "0 10px" : "0 13px",
        borderRadius:7, background:bg, color:fg, border:bd, fontSize: sm ? 12 : 12.5, fontWeight:600, whiteSpace:"nowrap", flexShrink:0,
        cursor: disabled ? "not-allowed" : "pointer", fontFamily:"inherit", transition:"filter 0.15s", boxSizing:"border-box", ...sx }}>
      {children}
    </button>
  );
}

function InputField({ label, value, onChange, placeholder, type = "text", required, endIcon, style: sx }) {
  return (
    <div style={sx}>
      {label && <label style={lbl}>{label}{required && <span style={{ color:T.red }}> *</span>}</label>}
      <div style={{ position:"relative" }}>
        <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="hqk-in"
          style={{ ...inputBase, paddingRight: endIcon ? 36 : 11 }}/>
        {endIcon && <div style={{ position:"absolute", right:10, top:"50%", transform:"translateY(-50%)", display:"flex" }}>{endIcon}</div>}
      </div>
    </div>
  );
}

function SelectField({ label, value, onChange, options, placeholder }) {
  return (
    <div>
      {label && <label style={lbl}>{label}</label>}
      <PickSelect value={value} onChange={e => onChange(e.target.value)} style={{ ...inputBase, cursor:"pointer" }}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </PickSelect>
    </div>
  );
}

function SearchBox({ value, onChange, placeholder = "Search…", width = 260, style: sx }) {
  return (
    <div style={{ position:"relative", width, maxWidth:"100%", ...sx }}>
      <span style={{ position:"absolute", left:10, top:"50%", transform:"translateY(-50%)", display:"flex", pointerEvents:"none" }}><IcSearch size={14} color={T.t4}/></span>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="hqk-in"
        style={{ ...inputBase, height:32, fontSize:12.5, paddingLeft:30 }}/>
    </div>
  );
}

// Filter (ek chuno): [{ id, label, count?, dot?, title? }]
function Chips({ options, value, onChange, style: sx }) {
  return (
    <div style={{ display:"flex", gap:6, flexWrap:"wrap", ...sx }}>
      {options.map(o => {
        const on = o.id === value;
        return (
          <button key={String(o.id)} onClick={() => onChange(o.id)} className="hqk-chip" aria-pressed={on} title={o.title}
            style={{ height:28, padding:"0 11px", borderRadius:999, border:`1px solid ${on ? T.bluM : T.b1}`, background: on ? T.bluL : T.surface,
              color: on ? T.blu : T.t2, fontSize:12, fontWeight: on ? 600 : 500, cursor:"pointer", fontFamily:"inherit",
              display:"inline-flex", alignItems:"center", gap:6, whiteSpace:"nowrap" }}>
            {o.dot && <span style={{ width:7, height:7, borderRadius:"50%", background:o.dot }}/>}
            {o.label}
            {o.count != null && <span style={{ fontSize:11, fontWeight:600, color: on ? T.blu : T.t4 }}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// Sub-view (underline, sirf text — icon sajavat hai aur 10+ tab ko ek line me nahi aane deta): [{ id, label, count? }]
function Tabs({ tabs, value, onChange, style: sx }) {
  return (
    <div role="tablist" style={{ display:"flex", gap:18, borderBottom:`1px solid ${T.b1}`, marginBottom:16, overflowX:"auto", ...sx }}>
      {tabs.map(t => {
        const on = t.id === value;
        return (
          <button key={String(t.id)} role="tab" aria-selected={on} onClick={() => onChange(t.id)} className="hqk-tab"
            style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"8px 0 10px", marginBottom:-1, border:"none",
              borderBottom:`2px solid ${on ? T.blu : "transparent"}`, background:"none", cursor:"pointer", fontFamily:"inherit",
              fontSize:13, fontWeight: on ? 600 : 500, color: on ? T.t1 : T.t3, whiteSpace:"nowrap", flexShrink:0 }}>
            {t.label}
            {t.count != null && <span style={{ fontSize:11, fontWeight:600, padding:"1px 6px", borderRadius:999, background: on ? T.bluL : T.sltL, color: on ? T.blu : T.t3 }}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// "⋯" menu — row ke kam-istemaal / khatarnak kaam ek jagah. items: [{ label, onClick, danger?, disabled?, title? }]
// Popover position:fixed — card/table ka overflow:hidden ise kaat nahi sakta.
function Menu({ items, label = "More actions" }) {
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!pos) return undefined;
    const close = () => setPos(null);
    const onDown = (e) => { if (!(e.target.closest && e.target.closest("[data-hqk-menu]"))) close(); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);
  const open = () => {
    if (pos) { setPos(null); return; }
    const r = btn.current.getBoundingClientRect();
    const up = r.bottom + 8 + items.length * 34 > window.innerHeight;
    setPos({ right: Math.max(8, window.innerWidth - r.right), top: up ? undefined : r.bottom + 4, bottom: up ? window.innerHeight - r.top + 4 : undefined });
  };
  return (
    <span data-hqk-menu="" style={{ display:"inline-flex" }}>
      <button ref={btn} onClick={open} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={!!pos} className="hqk-btn"
        style={{ width:28, height:28, borderRadius:7, border:`1px solid ${pos ? T.b2 : "transparent"}`, background: pos ? T.surfaceB : "transparent",
          cursor:"pointer", display:"inline-flex", alignItems:"center", justifyContent:"center", padding:0, color:T.t3, flexShrink:0 }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
      </button>
      {pos && (
        <div role="menu" style={{ position:"fixed", right:pos.right, top:pos.top, bottom:pos.bottom, zIndex:1100, minWidth:180, padding:4,
          background:T.surface, border:`1px solid ${T.b1}`, borderRadius:8, boxShadow:"0 10px 30px rgba(16,24,40,0.14)" }}>
          {items.filter(Boolean).map((it, i) => (
            <button key={i} role="menuitem" disabled={it.disabled} title={it.title} className="hqk-row"
              onClick={() => { setPos(null); if (!it.disabled && it.onClick) it.onClick(); }}
              style={{ display:"block", width:"100%", textAlign:"left", padding:"7px 10px", border:"none", borderRadius:6, background:"transparent",
                fontSize:12.5, fontWeight:500, fontFamily:"inherit", cursor: it.disabled ? "not-allowed" : "pointer",
                color: it.disabled ? T.t4 : it.danger ? T.red : T.t1, whiteSpace:"nowrap" }}>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

function Toolbar({ children, right, style: sx }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", marginBottom:14, ...sx }}>
      {children}
      {right && <div style={{ marginLeft:"auto", display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>{right}</div>}
    </div>
  );
}

// ── DATA DISPLAY ───────────────────────────────────────────────────────
// KPI tile — safed, rang sirf `tone` (jab number khud chetavni ho). `color`
// purane call-site se aata hai, ab sajavat ke liye istemaal nahi hota.
function StatCard({ label, value, sub, Icon, tone, onClick }) {
  return (
    <div onClick={onClick} className={onClick ? "hqk-click" : undefined}
      style={{ padding:"14px 16px", background:T.surface, border:`1px solid ${T.b1}`, borderRadius:10, minWidth:0 }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, marginBottom:8 }}>
        <div style={{ fontSize:12, fontWeight:500, color:T.t3, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{label}</div>
        {Icon && <Icon size={15} color={T.t4}/>}
      </div>
      <div style={{ fontSize:TY.kpi, fontWeight:700, color: tone ? toneColor(tone) : T.t1, letterSpacing:"-0.3px", lineHeight:1.15, fontVariantNumeric:"tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize:11.5, color:T.t4, marginTop:5, lineHeight:1.4 }}>{sub}</div>}
    </div>
  );
}

// 5 tak tile = ek hi line (auto-fit me aakhri tile akela neeche latakta tha); zyada = auto-fit.
function KpiGrid({ children, min = 190, style: sx }) {
  const n = Children.toArray(children).length;
  const cols = n > 0 && n <= 5 ? `repeat(${n}, minmax(0, 1fr))` : `repeat(auto-fit, minmax(${min}px, 1fr))`;
  return <div style={{ display:"grid", gridTemplateColumns:cols, gap:12, marginBottom:20, ...sx }}>{children}</div>;
}

// Status pill — `color` hex (T.grn …) ya `tone` (ok/warn/danger/info/neutral).
function Badge({ text, color, tone, style: sx }) {
  const c = tone ? toneColor(tone) : (color || T.t3);
  return (
    <span style={{ display:"inline-flex", alignItems:"center", fontSize:11, fontWeight:600, lineHeight:"16px", padding:"1px 8px", borderRadius:999,
      background: c + "14", color: c, whiteSpace:"nowrap", ...sx }}>
      {text}
    </span>
  );
}

function Card({ title, sub, right, children, pad = 16, style: sx, bodyStyle }) {
  return (
    <div style={{ background:T.surface, border:`1px solid ${T.b1}`, borderRadius:10, minWidth:0, ...sx }}>
      {(title || right) && (
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, padding:"12px 16px", borderBottom:`1px solid ${T.b1}` }}>
          <div style={{ minWidth:0 }}>
            <div style={{ fontSize:TY.lg, fontWeight:600, color:T.t1 }}>{title}</div>
            {sub && <div style={{ fontSize:12, color:T.t3, marginTop:2 }}>{sub}</div>}
          </div>
          {right && <div style={{ display:"flex", gap:8, alignItems:"center", flexShrink:0 }}>{right}</div>}
        </div>
      )}
      <div style={{ padding: pad, ...bodyStyle }}>{children}</div>
    </div>
  );
}

function TableHeader({ columns, gridCols }) {
  return (
    <div className="gbf-head" style={tb.head(gridCols)}>
      {columns.map((h, i) => <div key={i}>{h}</div>)}
    </div>
  );
}

// ── PAGE SHELL ─────────────────────────────────────────────────────────
function PageHeader({ title, sub, right }) {
  return (
    <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:16, marginBottom:20, flexWrap:"wrap" }}>
      <div style={{ minWidth:0 }}>
        <h1 style={{ margin:0, fontSize:TY.title, fontWeight:700, color:T.t1, letterSpacing:"-0.2px", lineHeight:1.25 }}>{title}</h1>
        {sub && <div style={{ fontSize:13, color:T.t3, marginTop:4, maxWidth:760, lineHeight:1.5 }}>{sub}</div>}
      </div>
      {right && <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>{right}</div>}
    </div>
  );
}

// Har desk isi me: ek padding, ek max-width, ek header.
function Page({ title, sub, actions, children, wide, style: sx }) {
  return (
    <div style={{ padding:"24px 28px 56px", maxWidth: wide ? "none" : 1240, boxSizing:"border-box", ...sx }}>
      {title && <PageHeader title={title} sub={sub} right={actions}/>}
      {children}
    </div>
  );
}

// Modal shell — overlay + panel + header + (footer). Body tumhara.
// Default: sirf X / Cancel se band — bahar ka click ya Esc form ka bhara data na udaaye.
// Sirf padhne wale modal (byora, picker) closeOnOverlay dete hain.
function Modal({ title, sub, onClose, children, footer, width = 560, closeOnOverlay = false }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape" && onClose && closeOnOverlay) onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, closeOnOverlay]);
  return (
    <div onClick={closeOnOverlay ? onClose : undefined} style={{ position:"fixed", inset:0, background:"rgba(15,23,42,0.45)", zIndex:1000, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true"
        style={{ width:`min(96vw, ${width}px)`, maxHeight:"88vh", display:"flex", flexDirection:"column", background:T.surface, borderRadius:12, boxShadow:"0 20px 48px rgba(16,24,40,0.22)", overflow:"hidden" }}>
        <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:12, padding:"16px 20px", borderBottom:`1px solid ${T.b1}` }}>
          <div style={{ minWidth:0 }}>
            <div style={{ fontSize:TY.h2, fontWeight:700, color:T.t1 }}>{title}</div>
            {sub && <div style={{ fontSize:12.5, color:T.t3, marginTop:3 }}>{sub}</div>}
          </div>
          {onClose && <button onClick={onClose} aria-label="Close" style={{ border:"none", background:"none", cursor:"pointer", padding:4, display:"flex", color:T.t4 }}><IcX size={16}/></button>}
        </div>
        <div style={{ padding:"18px 20px", overflowY:"auto", flex:1 }}>{children}</div>
        {footer && <div style={{ display:"flex", justifyContent:"flex-end", gap:8, padding:"12px 20px", borderTop:`1px solid ${T.b1}`, background:T.surfaceB }}>{footer}</div>}
      </div>
    </div>
  );
}

export {
  TY, TONES, toneColor, tb, lbl, inputBase,
  Toast, Callout, Skeleton, EmptyState,
  Toggle, Btn, InputField, SelectField, SearchBox, Chips, Tabs, Toolbar, Menu,
  StatCard, KpiGrid, Badge, Card, TableHeader,
  PageHeader, Page, Modal,
};

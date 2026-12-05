// ── LIBRARY SELECT — system-wide library picker with inline Add-New ──
// Anywhere in the app where a value comes from a library (party,
// supplier, vendor, subcon, material, labour), use this component
// instead of a free-text input. It enforces "library-only" picking
// AND provides an inline "+ Add New" form so the user can add a
// missing entry without leaving the current screen.
//
// Props:
//   type      — one of:
//                 "supplier"   — Material Supplier (parties)
//                 "subcon"     — Sub-Con / contractor (parties)
//                 "client"     — Client (parties)
//                 "labour"     — Labour Contractor (parties)
//                 "any-party"  — any party type (parties)
//                 "material"   — material master (library/materials)
//   value     — current selected name (string)
//   onChange  — (name) => void
//   onAdded   — optional: (newItem) => void  (caller can refresh its own cache)
//   placeholder
//   compact
//   accent    — override accent color
//   inputRef  — caller can attach a ref
//   disabled
//   filter    — optional fn(items) => items  (extra client-side filter)

import { useState, useEffect, useCallback } from "react";
import PickSelect from "./PickSelect";
import api from "../config/api";
import SearchSelect from "./SearchSelect";
import MaterialNameHint from "./MaterialNameHint";
import { t } from "../i18n";
import { canAny } from "../utils/perms";

// "+ Add New" usi tick se dikhe jo server maangta hai (Roles & Access, 5 Oct
// 2026): party (/finance/parties) = Party YA Finance YA Library ka CREATE;
// material / worker (/library/...) = Library CREATE.
const PARTY_ROWS = ["Party", "Finance", "Library"];
const ADD_PERM = { material: "Library", worker: "Library" };

// Module-level cache so multiple instances on the same page reuse the result
const _cache = {
  supplier: { items: null, loading: false, listeners: new Set() },
  subcon:   { items: null, loading: false, listeners: new Set() },
  client:   { items: null, loading: false, listeners: new Set() },
  labour:   { items: null, loading: false, listeners: new Set() },
  "any-party": { items: null, loading: false, listeners: new Set() },
  material: { items: null, loading: false, listeners: new Set() },
  worker:   { items: null, loading: false, listeners: new Set() },
};

const TYPE_CONFIG = {
  supplier: {
    get label() { return t("library_select.material_vendor"); },
    addTitle: "Add new Material Vendor (saved to Party Master)",
    fields: [
      { key: "name",  get label() { return t("library_select.material_vendor_name"); }, flex: 2, autoFocus: true, required: true },
      { key: "phone", get label() { return t("library_select.phone"); },                  flex: 1 },
      { key: "city",  get label() { return t("library_select.city"); },                   flex: 1 },
    ],
    fetch: async () => {
      const r = await api.get("/finance/parties");
      if (!r.success || !Array.isArray(r.data)) return [];
      return r.data
        .filter(p => {
          // Canonical stored key is `material_vendor` (parties.type / roles).
          // Match that first, then all legacy display labels. Check `roles`
          // too so multi-role parties (vendor + subcon etc.) still surface.
          const t = String(p.type || "").toLowerCase().trim();
          const roles = String(p.roles || "").toLowerCase();
          return t === "material_vendor" || roles.includes("material_vendor") ||
                 t === "material vendor" || t === "material supplier" ||
                 t === "material_supplier" || t === "supplier" ||
                 t === "other vendor" || t === "vendor";
        })
        .map(p => ({ id: p.id, name: p.name, city: p.city, phone: p.phone }));
    },
    save: async (form) => {
      // New parties saved as "Material Vendor" — the canonical UI label.
      // Legacy "Material Supplier" / "Supplier" rows continue to work via
      // the loose filter above.
      const r = await api.post("/finance/parties", {
        name: form.name, type: "Material Vendor",
        phone: form.phone || null, city: form.city || null,
        credit_days: 7,
      });
      // Best-effort: also push to procurement vendor list
      api.post("/procurement/vendors", {
        name: form.name, phone: form.phone || null, city: form.city || null,
        category: "Material",
      }).catch(() => {});
      return r;
    },
  },
  subcon: {
    label: "subcontractor",
    addTitle: "Add new subcontractor (saved to Party Master)",
    fields: [
      { key: "name",  get label() { return t("library_select.subcon_name"); },  flex: 2, autoFocus: true, required: true },
      { key: "phone", get label() { return t("library_select.phone"); },          flex: 1 },
      { key: "city",  get label() { return t("library_select.city"); },           flex: 1 },
    ],
    fetch: async () => {
      const r = await api.get("/finance/parties");
      if (!r.success || !Array.isArray(r.data)) return [];
      return r.data
        .filter(p => {
          // Canonical key is `subcontractor`. Check roles too so a party that
          // holds subcon as a secondary role still shows in this picker.
          const t = String(p.type || "").toLowerCase().trim();
          const roles = String(p.roles || "").toLowerCase();
          return t === "subcontractor" || roles.includes("subcontractor") ||
                 t === "sub-con" || t === "subcon" || t === "contractor";
        })
        .map(p => ({ id: p.id, name: p.name, city: p.city, phone: p.phone }));
    },
    save: async (form) => {
      return await api.post("/finance/parties", {
        name: form.name, type: "Sub-Con",
        phone: form.phone || null, city: form.city || null,
        credit_days: 7,
      });
    },
  },
  client: {
    label: "client",
    addTitle: "Add new client (saved to Party Master)",
    fields: [
      { key: "name",  get label() { return t("library_select.client_name"); }, flex: 2, autoFocus: true, required: true },
      { key: "phone", get label() { return t("library_select.phone"); },         flex: 1 },
      { key: "city",  get label() { return t("library_select.city"); },          flex: 1 },
    ],
    fetch: async () => {
      const r = await api.get("/finance/parties");
      if (!r.success || !Array.isArray(r.data)) return [];
      return r.data
        .filter(p => {
          const t = String(p.type || "").toLowerCase().trim();
          const roles = String(p.roles || "").toLowerCase();
          return t === "client" || roles.includes("client");
        })
        .map(p => ({ id: p.id, name: p.name, city: p.city, phone: p.phone }));
    },
    save: async (form) => {
      return await api.post("/finance/parties", {
        name: form.name, type: "Client",
        phone: form.phone || null, city: form.city || null,
        credit_days: 30,
      });
    },
  },
  labour: {
    get label() { return t("library_select.labour_contractor"); },
    addTitle: "Add new labour contractor (saved to Party Master)",
    fields: [
      { key: "name",  get label() { return t("library_select.contractor_name"); }, flex: 2, autoFocus: true, required: true },
      { key: "phone", get label() { return t("library_select.phone"); },             flex: 1 },
      { key: "city",  get label() { return t("library_select.city"); },              flex: 1 },
    ],
    fetch: async () => {
      const r = await api.get("/finance/parties");
      if (!r.success || !Array.isArray(r.data)) return [];
      return r.data
        .filter(p => {
          // Canonical stored key is `labour_vendor`; also accept legacy labels.
          const t = String(p.type || "").toLowerCase().trim();
          const roles = String(p.roles || "").toLowerCase();
          return t === "labour_vendor" || roles.includes("labour_vendor") ||
                 t === "labour" || t === "labour contractor" || t === "labour vendor";
        })
        .map(p => ({ id: p.id, name: p.name, city: p.city, phone: p.phone }));
    },
    save: async (form) => {
      return await api.post("/finance/parties", {
        name: form.name, type: "Labour Contractor",
        phone: form.phone || null, city: form.city || null,
      });
    },
  },
  "any-party": {
    label: "party",
    addTitle: "Add new party (saved to Party Master)",
    fields: [
      { key: "name",  get label() { return t("library_select.party_name"); }, flex: 2, autoFocus: true, required: true },
      { key: "type",  get label() { return t("common.type"); },         flex: 1, type: "select",
        options: ["Client", "Material Supplier", "Sub-Con", "Labour Contractor", "Other Vendor"] },
      { key: "phone", get label() { return t("library_select.phone"); },        flex: 1 },
    ],
    fetch: async () => {
      const r = await api.get("/finance/parties");
      if (!r.success || !Array.isArray(r.data)) return [];
      return r.data.map(p => ({ id: p.id, name: p.name, city: p.city, type: p.type }));
    },
    save: async (form) => {
      return await api.post("/finance/parties", {
        name: form.name, type: form.type || "Other Vendor",
        phone: form.phone || null,
      });
    },
  },
  material: {
    label: "material",
    addTitle: "Add new material (saved to Library)",
    fields: [
      { key: "name", get label() { return t("library_select.material_name"); }, flex: 2, autoFocus: true, required: true },
      // Unit Library ke UOM se (6 Oct 2026) — symbol save, "Kg — Kilogram" dikhe.
      // UOM khaali / na aaye to purani list (options).
      { key: "unit", get label() { return t("common.unit"); },            flex: 1, type: "select",
        options: ["Bags", "MT", "Nos", "Sqft", "Mtrs", "Kg", "Sheets", "Ltrs", "Cu.m", "Ton", "RFT", "Brass", "CFT"],
        optionsFrom: async () => {
          const r = await api.get("/library/uom");
          if (!r || !r.success || !Array.isArray(r.data)) return null;
          const out = r.data.map((u) => {
            const sym = String(u.symbol || u.name || "").trim(); const nm = String(u.name || "").trim();
            return sym ? { value: sym, label: nm && nm.toLowerCase() !== sym.toLowerCase() ? sym + " — " + nm : sym } : null;
          }).filter(Boolean);
          return out.length ? out : null;
        } },
    ],
    fetch: async () => {
      const r = await api.get("/library/materials");
      if (!r.success || !Array.isArray(r.data)) return [];
      return r.data.map(m => ({ id: m.id, name: m.name, unit: m.unit }));
    },
    save: async (form) => {
      return await api.post("/library/materials", {
        name: form.name, unit: form.unit || "Nos",
      });
    },
  },
  worker: {
    // Company/site labour (daily-wage workers). Reads the Worker Library
    // (payroll_workers). Used e.g. by the Site Labour payment request.
    label: "worker",
    addTitle: "Add new worker (saved to Library)",
    fields: [
      { key: "name",  get label() { return t("library_select.worker_name"); }, flex: 2, autoFocus: true, required: true },
      { key: "phone", get label() { return t("library_select.phone"); },         flex: 1 },
    ],
    fetch: async () => {
      const r = await api.get("/library/workers");
      if (!r.success || !Array.isArray(r.data)) return [];
      return r.data.map(w => ({ id: w.id, name: w.name, phone: w.phone, city: w.city }));
    },
    save: async (form) => {
      return await api.post("/library/workers", {
        name: form.name, phone: form.phone || null,
      });
    },
  },
};

export default function LibrarySelect({
  type = "supplier",
  value,
  onChange,
  onAdded,
  placeholder,
  compact = false,
  accent,
  inputRef,
  disabled = false,
  filter,
  style = {},
  hideAddNew = false,
}) {
  const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.supplier;
  const canAddNew = canAny(ADD_PERM[type] || PARTY_ROWS, "create");
  const cacheEntry = _cache[type] || (_cache[type] = { items: null, loading: false, listeners: new Set() });
  const [items, setItems] = useState(cacheEntry.items || []);
  const [showAdd, setShowAdd] = useState(false);
  // Field ki apni options (jaise material ki unit UOM library se) — form khulte hi.
  const [dynOpts, setDynOpts] = useState({});
  useEffect(() => {
    if (!showAdd) return undefined;
    let alive = true;
    (cfg.fields || []).filter((fd) => typeof fd.optionsFrom === "function").forEach((fd) => {
      fd.optionsFrom().then((list) => { if (alive && list) setDynOpts((p) => ({ ...p, [fd.key]: list })); }).catch(() => {});
    });
    return () => { alive = false; };
  }, [showAdd, cfg]);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  // Material: naam pehle se hai / hataya hua → Save band (5 Dec 2026, MaterialNameHint).
  const [nameBlocked, setNameBlocked] = useState(false);

  // Subscribe to cache updates so all instances refresh together
  useEffect(() => {
    const refresh = () => setItems(cacheEntry.items || []);
    cacheEntry.listeners.add(refresh);
    // Show whatever is already cached instantly (no flicker)...
    refresh();
    // ...then ALWAYS revalidate in the background on mount. Without this the
    // module-level cache was fetched only once per page-load, so a vendor
    // added on another screen (Party Master, PO modal, etc.) never appeared
    // in this dropdown until a full reload — the recurring "added vendor
    // nahi aa raha" bug. Stale-while-revalidate; the loading guard stops
    // overlapping fetches when many instances mount together.
    if (!cacheEntry.loading) {
      cacheEntry.loading = true;
      cfg.fetch().then((data) => {
        cacheEntry.items = data;
        cacheEntry.loading = false;
        cacheEntry.listeners.forEach((fn) => fn());
      }).catch(() => {
        cacheEntry.loading = false;
        if (cacheEntry.items == null) cacheEntry.items = [];
        cacheEntry.listeners.forEach((fn) => fn());
      });
    }
    return () => cacheEntry.listeners.delete(refresh);
    // eslint-disable-next-line
  }, [type]);

  const visibleItems = filter ? filter(items) : items;
  const options = visibleItems.map((it) => ({
    key: it.name,
    label: it.city ? `${it.name} — ${it.city}` : (it.unit ? `${it.name} (${it.unit})` : it.name),
    _raw: it,
  }));
  // If the current value isn't represented in the library yet (legacy data
  // entered before this component existed, or library still loading), surface
  // it as a synthetic option so the field shows the saved value instead of
  // looking blank. The user can re-pick or just keep it.
  if (value && !options.some((o) => (o.key || "").toLowerCase() === String(value).toLowerCase())) {
    options.unshift({ key: value, label: value, _raw: { name: value, _ghost: true } });
  }

  // Sujhaav se purana material liya / hataya hua wapas chalu kiya → wahi select.
  const takeExisting = (m, restored) => {
    if (!m || !m.name) return;
    if (restored || !items.some((it) => it.id === m.id)) {
      cacheEntry.items = [...(cacheEntry.items || []).filter((it) => it.id !== m.id), { id: m.id, name: m.name, unit: m.unit }]
        .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      cacheEntry.listeners.forEach((fn) => fn());
    }
    onChange && onChange(m.name);
    if (restored) onAdded && onAdded(m);
    setShowAdd(false);
    setForm({});
  };

  const handleAdd = async () => {
    const name = (form.name || "").trim();
    if (!name || saving || nameBlocked) return;
    if (items.some((it) => (it.name || "").toLowerCase() === name.toLowerCase())) {
      alert(t("library_select.this_label_already_exists_in_library", { label: cfg.label }));
      return;
    }
    setSaving(true);
    try {
      const res = await cfg.save({ ...form, name });
      if (res?.success === false) {
        alert(res.message || "Save failed");
        setSaving(false);
        return;
      }
      const newItem = res?.data || { name, ...form };
      // Update cache + notify all subscribers
      cacheEntry.items = [...(cacheEntry.items || []), newItem]
        .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      cacheEntry.listeners.forEach((fn) => fn());
      // Auto-select the new item
      onChange && onChange(name);
      onAdded && onAdded(newItem);
      // Reset form
      setShowAdd(false);
      setForm({});
    } catch (e) {
      alert("Network error: " + e.message);
    }
    setSaving(false);
  };

  return (
    <div style={style}>
      <SearchSelect
        value={value}
        options={options}
        onChange={(v) => onChange && onChange(v || "")}
        placeholder={placeholder || `Search ${cfg.label}...`}
        compact={compact}
        accent={accent}
        inputRef={inputRef}
        disabled={disabled}
      />
      {(hideAddNew || !canAddNew) ? null : !showAdd ? (
        <button
          type="button"
          onClick={() => { setShowAdd(true); setForm({}); }}
          disabled={disabled}
          style={{
            marginTop: 5,
            padding: "3px 10px",
            borderRadius: 5,
            background: "transparent",
            border: "1px dashed #D1D5DB",
            color: "#6B7280",
            fontSize: 10.5,
            fontWeight: 600,
            cursor: disabled ? "not-allowed" : "pointer",
            fontFamily: "inherit",
            opacity: disabled ? 0.5 : 1,
          }}
        >{t("library_select.add_new_cfg_to_library", { cfg: cfg.label.replace(/^\w/, (c) => c.toUpperCase()) })}</button>
      ) : (
        <div
          style={{
            marginTop: 6,
            padding: "10px 11px",
            borderRadius: 7,
            border: "1px solid #BFDBFE",
            background: "#EFF6FF",
          }}
        >
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#2563EB", marginBottom: 7 }}>
            🆕 {cfg.addTitle}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: cfg.fields.map((f) => `${f.flex || 1}fr`).join(" "),
              gap: 6,
              marginBottom: 7,
            }}
          >
            {cfg.fields.map((f) => (
              <div key={f.key}>
                {f.type === "select" ? (
                  <PickSelect
                    value={form[f.key] || ""}
                    onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                    style={fldStyle}
                  >
                    <option value="">{f.label}</option>
                    {(dynOpts[f.key] || f.options || []).map((o) => (typeof o === "string"
                      ? <option key={o} value={o}>{o}</option>
                      : <option key={o.value} value={o.value}>{o.label}</option>))}
                  </PickSelect>
                ) : (
                  <input
                    autoFocus={f.autoFocus}
                    value={form[f.key] || ""}
                    onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.label}
                    style={fldStyle}
                  />
                )}
              </div>
            ))}
          </div>
          {type === "material" && (
            <div style={{ marginTop: -2, marginBottom: 7 }}>
              <MaterialNameHint name={form.name || ""} pickLabel={t("matdup.use")} onState={(s) => setNameBlocked(!!s.blocked)}
                onPick={(m) => takeExisting(m, false)} onRestored={(row) => takeExisting(row, true)} />
            </div>
          )}
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              onClick={() => { setShowAdd(false); setForm({}); }}
              style={btnCancel}
            >
             {t("common.cancel")}
            </button>
            <button
              type="button"
              disabled={saving || nameBlocked || !(form.name || "").trim()}
              onClick={handleAdd}
              style={{
                ...btnPrimary,
                background: saving || nameBlocked || !(form.name || "").trim() ? "#94A3B8" : "#2563EB",
                cursor: saving || nameBlocked || !(form.name || "").trim() ? "not-allowed" : "pointer",
              }}
            >
              {saving ? t("common.saving") : t("library_select.save_use")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const fldStyle = {
  width: "100%",
  padding: "5px 8px",
  borderRadius: 5,
  border: "1.5px solid #E5E7EB",
  fontSize: 11.5,
  outline: "none",
  boxSizing: "border-box",
  fontFamily: "inherit",
  background: "#FFFFFF",
};
const btnCancel = {
  padding: "5px 10px",
  borderRadius: 5,
  border: "1px solid #E5E7EB",
  background: "white",
  color: "#6B7280",
  fontSize: 11,
  cursor: "pointer",
  fontFamily: "inherit",
};
const btnPrimary = {
  flex: 1,
  padding: "5px 10px",
  borderRadius: 5,
  border: "none",
  color: "white",
  fontSize: 11,
  fontWeight: 700,
  fontFamily: "inherit",
};

// Helper: imperatively invalidate / refetch a cache entry (e.g. after external add)
LibrarySelect.refresh = async (type) => {
  const e = _cache[type];
  if (!e) return;
  const cfg = TYPE_CONFIG[type];
  if (!cfg) return;
  e.loading = true;
  try {
    e.items = await cfg.fetch();
  } catch { e.items = e.items || []; }
  e.loading = false;
  e.listeners.forEach((fn) => fn());
};

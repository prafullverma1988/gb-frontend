// ── TRANSACTION DETAIL DRAWER ────────────────────────────────────────
// Slide-in drawer showing full details of a single transaction (bill,
// payment, transfer, etc.) with inline Edit + Delete.
//
// Used from:
//   • Finance → Fin Activity tab (row click)
//   • Finance → Party Ledger tab (row click on a party's transaction)
//
// Props:
//   txn       — transaction object (or null = drawer closed)
//   onClose   — close drawer
//   onChanged — called after a successful edit / delete so the parent
//               can refresh its lists
//
// Inline edit covers the most common fields:
//   amount, date, due_date, status, note, party_name, project_name
// Anything more (line items, account changes) — user should delete + recreate.

import { useState, useEffect } from "react";
import PickSelect from "./PickSelect";
import api from "../config/api";
import ActivityLog from "./ActivityLog";
import { t } from "../i18n";
import { BackClose } from "../utils/backNav";
import { cld } from "../utils/cloudinary";
import { can, canAny } from "../utils/perms";
import { billDetailText } from "../utils/billDetailText";
import { fetchEditMode, editUi, saveWithEditRule } from "../utils/entryEdit";
import GstBillStrip, { gstFromSummary, gstDerive } from "./GstBillStrip";
import { taxPrefs } from "../utils/taxPrefs";
import CustomerInvoiceDrawer from "./CustomerInvoiceDrawer";

// GRN issue ka type — wire value English hi rehti hai. "Weighbridge" (9 Oct
// 2026) server khud banata hai: kaante / site ke nishaan (plate nahi dikhi, AI
// ka padha badla, gadi no. badla …) bill se pehle dikhein — iska naam bhasha me.
// "Receiving" (10 Oct 2026, E) — bina gadi wali GRN par dohra rec slip, server ka.
const issueTypeLabel = (ty) => (ty === "Weighbridge" ? t("grn_issue.type_weighbridge") : ty === "Receiving" ? t("grn_issue.type_receiving") : ty);

// Bill ki bina-GRN line ki unit — Library → Units ki list (10 Oct 2026, D.6).
// Pehle khula text tha. Ek baar laakar sab drawer me. Line par likhi unit list
// me na ho to bhi sabse upar (PickSelect value na mile to pehla dikhata).
let uomP = null;
const loadUoms = () => {
  if (!uomP) uomP = api.get("/library/uom").then(r => (r?.success && Array.isArray(r.data) ? r.data : [])).catch(() => { uomP = null; return []; });
  return uomP;
};
const uomOpts = (uoms, v) => {
  const opts = uoms.map(u => {
    const sym = String(u.symbol || u.name || "").trim(), nm = String(u.name || "").trim();
    return sym ? { value: sym, label: nm && nm.toLowerCase() !== sym.toLowerCase() ? sym + " — " + nm : sym } : null;
  }).filter(Boolean);
  const s = v == null ? "" : String(v);
  return !s.trim() || opts.some(o => o.value === s) ? opts : [{ value: s, label: s }, ...opts.filter(o => o.value.toLowerCase() !== s.trim().toLowerCase())];
};
const T = {
  surface: "#FFFFFF", surfaceB: "#F8F9FB",
  t1: "#111827", t2: "#374151", t3: "#6B7280", t4: "#9CA3AF",
  b1: "#E5E7EB", b2: "#D1D5DB",
  blu: "#2563EB", bluL: "#EFF6FF", bluM: "#BFDBFE",
  grn: "#059669", grnL: "#ECFDF5", grnM: "#A7F3D0",
  red: "#DC2626", redL: "#FEF2F2", redM: "#FECACA",
  amb: "#D97706", ambL: "#FFFBEB", ambM: "#FDE68A",
  pur: "#7C3AED", purL: "#F5F3FF",
  ind: "#4B45C4", indL: "#EEF0FB", indM: "#C7C9F0",
};

// Thekedar ka TDS (8 Dec 2026, gb-backend utils/tdsCut). tds_cut / tds_deposit apne
// aap bante hain — khud edit / delete nahi (server 409 TDS_LINKED): bill / payment
// badlo, ya Reports → TDS me challan hatao.
const TDS_INTERNAL = ["tds_cut", "tds_deposit"];
const TDS_SRC_TYPES = ["subcon_expense", "payment", "party_payment"];
// Register ki row (GET /tax-watch/tds/register) → wahi shakl jo list ka `tds` deta hai
const tdsFromReg = (r) => ({ entry_id: r.id, kind: r.kind, rate: r.rate, base: r.base, amount: r.tds, pan: r.pan || null,
  cut_txn_id: r.cut_txn_id, deposited: r.status === "deposited", challan_id: r.challan ? r.challan.id : null, cin: r.challan ? r.challan.display || r.challan.cin : null });

// ── Bill / voucher ka print-friendly PDF ─────────────────────────────
// Zero-dependency: ek naye window me saaf-suthra bill likhte hain aur
// window.print() chala dete hain — user "Save as PDF" chun leta hai.
// Wahi tareeka jo Reports aur party ledger export me pehle se chal raha hai.
function escP(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function downloadTxnPDF(txn, meta) {
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) { window.alert(t("transaction_detail.pdf_ke_liye_pop_up_allow")); return; }
  let company = "";
  try { company = (JSON.parse(localStorage.getItem("gb_user") || "{}") || {}).company_name || ""; } catch (_) {}

  const rs = (n) => "₹" + (Math.round((parseFloat(n) || 0) * 100) / 100).toLocaleString("en-IN");
  const dd = (d) => d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
  const items = Array.isArray(txn.items) ? txn.items
              : (Array.isArray(txn.line_items) ? txn.line_items : []);

  const rows = items.map((it) => {
    const qty = parseFloat(it.qty) || 0;
    const rate = parseFloat(it.rate) || 0;
    const amt = it.amount != null ? (parseFloat(it.amount) || 0) : qty * rate;
    return "<tr><td>" + escP(it.item_name || it.item || it.name || "") + "</td>"
      + "<td class='r'>" + (qty || "") + "</td>"
      + "<td>" + escP(it.unit || "") + "</td>"
      + "<td class='r'>" + rs(rate) + "</td>"
      + "<td class='r'>" + rs(amt) + "</td></tr>";
  }).join("");

  const itemBlock = items.length
    ? "<table><thead><tr><th>Material</th><th class='r'>Qty</th><th>Unit</th>"
      + "<th class='r'>Rate</th><th class='r'>Amount</th></tr></thead><tbody>" + rows
      + "</tbody><tfoot><tr><td colspan='4' class='r'>Total</td><td class='r'>"
      + rs(txn.amount) + "</td></tr></tfoot></table>"
    : "";

  const field = (l, v) => "<div class='f'><span>" + escP(l) + "</span><b>" + escP(v) + "</b></div>";

  const css = "*{box-sizing:border-box}"
    + "body{font-family:-apple-system,'Segoe UI',system-ui,sans-serif;color:#111827;margin:0;padding:28px}"
    + ".co{font-size:16px;font-weight:800;letter-spacing:-.3px}"
    + "h1{font-size:15px;margin:14px 0 2px;letter-spacing:-.2px}"
    + ".sub{font-size:11px;color:#6B7280;margin-bottom:16px}"
    + ".amt{font-size:26px;font-weight:800;letter-spacing:-.6px;margin:10px 0 18px}"
    + ".grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;margin-bottom:18px}"
    + ".f{border-bottom:1px solid #F3F4F6;padding-bottom:5px}"
    + ".f span{display:block;font-size:9.5px;color:#9CA3AF;text-transform:uppercase;letter-spacing:.4px;font-weight:700}"
    + ".f b{font-size:12.5px;font-weight:600}"
    + "table{width:100%;border-collapse:collapse;font-size:11.5px;margin-top:6px}"
    + "th{background:#F8F9FB;text-align:left;padding:7px 9px;border-bottom:2px solid #E5E7EB;font-size:9.5px;text-transform:uppercase;letter-spacing:.3px;color:#374151}"
    + "td{padding:7px 9px;border-bottom:1px solid #F3F4F6}"
    + "tfoot td{font-weight:800;border-top:2px solid #E5E7EB;border-bottom:none;background:#F8F9FB}"
    + ".r{text-align:right}"
    + ".note{margin-top:16px;font-size:11.5px;color:#374151}"
    + ".foot{margin-top:26px;font-size:10px;color:#9CA3AF;text-align:center}"
    + "@media print{body{padding:14px}@page{margin:14mm}}";

  const html = "<!DOCTYPE html><html><head><meta charset='utf-8'/><title>"
    + escP((meta.label || "Transaction") + " TXN-" + txn.id) + "</title><style>" + css + "</style></head><body>"
    + (company ? "<div class='co'>" + escP(company) + "</div>" : "")
    + "<h1>" + escP(meta.label || "Transaction") + "</h1>"
    + "<div class='sub'>TXN-" + escP(txn.id) + " &middot; " + escP(dd(txn.date)) + "</div>"
    + "<div class='amt'>" + rs(txn.amount) + "</div>"
    + "<div class='grid'>"
      + field("Party", txn.party_display || txn.party_name || txn.party || "—")
      + field("Project", txn.project_name || txn.project || "—")
      + field("Account", txn.account_display || txn.account_name || "—")
      + field("Status", txn.status || "—")
      + (txn.reference_no ? field("Reference", txn.reference_no) : "")
      + (txn.due_date ? field("Payment due", dd(txn.due_date)) : "")
    + "</div>"
    + itemBlock
    + ((txn.note || "").trim() ? "<div class='note'><b>Note:</b> " + escP(txn.note.trim()) + "</div>" : "")
    + "<div class='foot'>Generated on " + escP(dd(new Date())) + "</div>"
    + "</body></html>";

  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { try { win.print(); } catch (_) {} }, 300);
}

const TYPE_META = {
  receipt:           { get label() { return t("transaction_detail.payment_in"); },     c: T.grn, bg: T.grnL, in: true  },
  payment:           { get label() { return t("transaction_detail.payment_out"); },    c: T.red, bg: T.redL, in: false },
  material_purchase: { get label() { return t("transaction_detail.material_bill"); },  c: T.red, bg: T.redL, in: false },
  site_expense:      { get label() { return t("payment_request.site_expense"); },   c: T.red, bg: T.redL, in: false },
  party_payment:     { get label() { return t("transaction_detail.party_payment"); },  c: T.red, bg: T.redL, in: false },
  subcon_expense:    { get label() { return t("transaction_detail.sub_con_bill"); },   c: T.red, bg: T.redL, in: false },
  bank_transfer:     { get label() { return t("transaction_detail.bank_transfer"); },  c: T.t3,  bg: T.b1,   in: null  },
  sales_invoice:     { get label() { return t("transaction_detail.sales_invoice"); },  c: T.grn, bg: T.grnL, in: true  },
  material_return:   { get label() { return t("transaction_detail.material_return"); }, c: T.grn, bg: T.grnL, in: true },
  unbilled_material: { get label() { return t("transaction_detail.unbilled"); },       c: T.pur, bg: T.purL, in: false },
  wallet_payment:    { get label() { return t("transaction_detail.wallet_out"); },     c: T.red, bg: T.redL, in: false },
  wallet_topup:      { get label() { return t("transaction_detail.wallet_top_up"); },  c: T.t3,  bg: T.b1,   in: null  },
  tds_cut:           { get label() { return t("tdsc.ty_cut"); },                      c: T.ind, bg: T.indL, in: null  },
  tds_deposit:       { get label() { return t("tdsc.ty_deposit"); },                  c: T.red, bg: T.redL, in: false },
};

const fmtN = (n) => {
  const v = Number(n) || 0;
  if (v >= 10000000) return (v / 10000000).toFixed(2) + "Cr";
  if (v >= 100000)  return (v / 100000).toFixed(2) + "L";
  if (v >= 1000)    return (v / 1000).toFixed(1) + "K";
  return Math.round(v).toLocaleString("en-IN");
};

const fmtDate = (d) => {
  if (!d) return "—";
  // JS ka parser bina saal wali string par 2001 maan leta hai
  // (new Date("12 May") -> 12 May 2001). Aisi string ko chhed-chhad ke
  // bajaye jaisi hai waisi hi dikhao — galat saal dikhane se behtar hai.
  if (typeof d === "string" && !/\d{4}/.test(d)) return d;
  try {
    return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch { return d; }
};

// Tareekh "YYYY-MM-DD" — apne (IST) din ki. Pehle toISOString() se banti thi,
// jo UTC hai: list se dikhane wali string ("16 Nov 26") aati to IST aadhi raat
// = UTC pichhla din → form me 15 Nov, aur Save par wahi DB me (19 Nov 2026,
// Greenbox Bhilai TXN-85148). Ab: pehle se "YYYY-MM-DD" ho to waisa hi, warna
// us pal ka apna (local) din.
const isoDate = (d) => {
  if (!d) return "";
  const s = String(d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  try {
    const dt = d instanceof Date ? d : new Date(s);
    if (isNaN(dt.getTime())) return "";
    const p = (n) => String(n).padStart(2, "0");
    return dt.getFullYear() + "-" + p(dt.getMonth() + 1) + "-" + p(dt.getDate());
  } catch { return ""; }
};

// `highlightItem` — when caller clicked a specific line item (e.g. on the
// Billed Material tab where each row maps to one txn.items[i]), pass an
// identifier { item_name, amount } and the drawer will highlight + auto-
// scroll to that row so the user knows which one they clicked.
function TxnDetailDrawer({ txn, onClose, onChanged, highlightItem = null, onDownloadInvoice = null, onShareInvoice = null }) {
  const open = !!txn;
  // List se aane wale row me `date` sirf dikhane wali string hoti hai
  // ("12 May"). Asli ISO date dateRaw/date_iso me hai — tareekh hamesha
  // wahi se lo, warna saal galat ban jaata hai.
  const rawDate = txn ? (txn.date_iso || txn.dateRaw || txn.date) : null;
  const rawDue  = txn ? (txn.due_date || txn.dueDateRaw) : null;
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState("");
  const [editItems, setEditItems] = useState([]);
  const [expHeads, setExpHeads] = useState(null);
  const isSiteExp = !!txn && (txn.txnType || txn.type_back || txn.type) === "site_expense";
  useEffect(() => {
    if (!editing || !isSiteExp || expHeads) return;
    api.get("/library/expense-heads").then(r => setExpHeads(r && r.success ? (r.data || []).filter(h => Number(h.is_active) !== 0) : [])).catch(() => setExpHeads([]));
  }, [editing, isSiteExp, expHeads]);
  const [uoms, setUoms] = useState([]);
  useEffect(() => { if (!editing) return; let alive = true; loadUoms().then(l => { if (alive) setUoms(l); }); return () => { alive = false; }; }, [editing]);
  // Vendor ka GST bill (Phase E): material bill ke Edit me wahi patti jo bill banate waqt.
  // gst0 = khulte waqt ki value — badla ho tabhi gst_invoice bhejte hain.
  const [gst, setGst] = useState(() => gstFromSummary(null));
  const [gst0, setGst0] = useState(null);
  // Petty Cash / wallet ki entry: GST patti yahan nahi, bas "GST bill hatao" (review 5 Dec)
  const [gstDrop, setGstDrop] = useState(false);
  const [matLib, setMatLib] = useState(null);
  const isMatBillTxn = !!txn && (txn.txnType || txn.type_back || txn.type) === "material_purchase";
  useEffect(() => {
    if (!editing || !isMatBillTxn || matLib) return;
    api.get("/library/materials").then(r => setMatLib(r && r.success && Array.isArray(r.data) ? r.data : [])).catch(() => setMatLib([]));
  }, [editing, isMatBillTxn, matLib]);
  // Roles & Access (5 Oct 2026) — wahi tick jo server maangta hai:
  // badalna = Finance EDIT, hatana = Finance DELETE (strict — row na ho to band).
  const canEditTxn = can("Finance", "edit");
  const canDeleteTxn = canAny("Finance", "delete", { strict: true });
  // Entry Edit (Phase 2, 26 Nov 2026): Edit button server ke niyam se —
  // admin / Finance Edit = seedha; banane wala samay ke andar seedha (type /
  // status / khaata nahi), baad me ya manzoor ho chuki entry = manzoori se;
  // manzoori chal rahi = band. Server jawab na de to purana Finance Edit tick.
  const [ee, setEe] = useState(null);
  const [eeRev, setEeRev] = useState(0);
  const eeTxnId = txn?.id;
  useEffect(() => {
    setEe(null);
    if (!eeTxnId) return undefined;
    let dead = false;
    fetchEditMode("fin_txn", eeTxnId).then((m) => { if (!dead) setEe(m); });
    return () => { dead = true; };
  }, [eeTxnId, eeRev]);
  const eeUi = ee ? editUi(ee, t("common.edit"))
    : { show: canEditTxn, disabled: false, label: t("common.edit"), hint: "", warn: "", note: "" };
  // Status sirf Finance Edit / admin badle — banane wale ke liye server rokta hai.
  const canStatus = canEditTxn || !!(ee && ee.why === "admin");

  // Kata TDS (8 Dec 2026): list ki row me `tds` (bill / payment) ya tds_source_txn_id
  // (tds_cut) aata hai. Na ho (party ledger se khula, ya list ke us page par server
  // ne joda hi nahi) aur TDS kaatna chalu ho to register se usi din ki entry dhoondho.
  const [tdsInfo, setTdsInfo] = useState(null);      // { tds, src } | null
  const [tdsDrop, setTdsDrop] = useState(false);     // Edit: "TDS hatao" → tds: null
  const tdsTxnId = txn?.id;
  const tdsTxnType = txn ? (txn.txnType || txn.type_back || txn.type) : "";
  const tdsKey = txn ? JSON.stringify(txn.tds || null) + "|" + (txn.tds_source_txn_id || "") + "|" + (txn.amount ?? "") : "";
  useEffect(() => {
    setTdsInfo(null); setTdsDrop(false);
    if (!tdsTxnId || !(TDS_SRC_TYPES.includes(tdsTxnType) || tdsTxnType === "tds_cut")) return undefined;
    if (txn.tds || txn.tds_source_txn_id) { setTdsInfo({ tds: txn.tds || null, src: txn.tds_source_txn_id || null }); return undefined; }
    let alive = true;
    const day = isoDate(txn.date_iso || txn.dateRaw || txn.date);
    Promise.resolve(taxPrefs()).then((p) => {
      if (!p || !p.cut || !day) return null;
      const q = new URLSearchParams({ from: day, to: day });
      if (txn.party_id) q.set("party_id", txn.party_id);
      return api.get("/tax-watch/tds/register?" + q);
    }).then((r) => {
      if (!alive || !r || !r.success || !r.data) return;
      const rows = Array.isArray(r.data.rows) ? r.data.rows : [];
      const hit = tdsTxnType === "tds_cut" ? rows.find((x) => Number(x.cut_txn_id) === Number(tdsTxnId))
        : rows.find((x) => Number(x.source_txn_id) === Number(tdsTxnId) && x.kind !== "ra_bill");
      if (hit) setTdsInfo(tdsTxnType === "tds_cut" ? { tds: tdsFromReg(hit), src: hit.source_txn_id } : { tds: tdsFromReg(hit), src: null });
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tdsTxnId, tdsTxnType, tdsKey]);

  // Poora byora server se (7 Dec 2026, Prafull: "vendor aur subcon ke bills detail bhi click pe nahi dikh
  // rahe — full proof banao"). List / ledger ki row me lines, bill ki photo, GRN, subcon RA bill nahi aate —
  // drawer khud GET /finance/transactions/:id/detail se laata hai, chahe kisi bhi screen se khula ho.
  const [detail, setDetail] = useState(null);
  const detailId = txn && /^\d+$/.test(String(txn.id)) ? Number(txn.id) : null;
  useEffect(() => {
    setDetail(null);
    if (!detailId) return;
    let alive = true;
    api.get("/finance/transactions/" + detailId + "/detail")
      .then(r => { if (alive && r?.success) setDetail(r.data); })
      .catch(() => {});
    return () => { alive = false; };
  }, [detailId]);

  // Company kharcha kis city ka — wahin dikhe, aur galat ho to wahin badle.
  // Finance ki list ke rows chune hue field ke saath map hote hain (city_id
  // un tak nahi pahunchta), isliye drawer seedha server se poochta hai. Project
  // wali entry par nahi — uski city project se aati hai.
  const [cityInfo, setCityInfo] = useState(null);     // { applicable, city_id, cities }
  const [citySaving, setCitySaving] = useState(false);
  const [cityMsg, setCityMsg] = useState(null);       // { ok, text }
  const cityTxnId = txn?.id;
  const cityTxnProject = txn?.project_name || txn?.project || "";
  useEffect(() => {
    setCityInfo(null); setCityMsg(null);
    if (!cityTxnId || cityTxnProject) return;
    let alive = true;
    api.get("/finance/transactions/" + cityTxnId + "/city")
      .then(r => { if (alive && r?.success) setCityInfo(r.data); })
      .catch(() => {});
    return () => { alive = false; };
  }, [cityTxnId, cityTxnProject]);
  const saveCity = async (val) => {
    setCitySaving(true); setCityMsg(null);
    try {
      const res = await api.patch("/finance/transactions/" + txn.id + "/city",
        { city_id: val === "central" ? null : Number(val) });
      if (res.success) {
        setCityInfo(p => ({ ...p, city_id: res.data?.city_id ?? null }));
        setCityMsg({ ok: true, text: t("finance.city_saved") });
        if (onChanged) onChanged();
      } else setCityMsg({ ok: false, text: res.message || t("common.something_went_wrong") });
    } catch (e) { setCityMsg({ ok: false, text: t("common.something_went_wrong") }); }
    setCitySaving(false);
  };
  // Project ab free-text nahi, dropdown hai. Pehle sirf project_name jaata
  // tha aur backend use exact naam se dhoondhta tha — naam zara bhi alag
  // hua to Save chupchaap kuch nahi badalta tha (COALESCE purana id rakh
  // leta hai). Ab asli project_id bhejte hain.
  const [projects, setProjects] = useState([]);
  // Party bhi dropdown hai — wahi wajah jo project ki thi: pehle sirf
  // party_name (text) jaata tha aur backend exact naam dhoondhta tha.
  const [parties, setParties] = useState([]);

  // Project aur party ki list — drawer pehli baar khulne par ek hi baar.
  useEffect(() => {
    if (!open) return;
    if (!projects.length) {
      api.get("/projects").then(r => {
        if (r?.success && Array.isArray(r.data)) {
          setProjects(r.data.map(p => ({ id: p.id, name: p.name })).filter(p => p.id && p.name));
        }
      }).catch(() => {});
    }
    if (!parties.length) {
      // Poori list — type se filter nahi karte. Edit ka kaam hi galti sudharna
      // hai, aur galat type par bani entry filter ke peeche chhup jaati.
      api.get("/finance/parties").then(r => {
        if (r?.success && Array.isArray(r.data)) {
          setParties(r.data.map(p => ({ id: p.id, name: p.name })).filter(p => p.id && p.name)
            .sort((a, b) => String(a.name).localeCompare(String(b.name), "en", { sensitivity: "base" })));
        }
      }).catch(() => {});
    }
    // eslint-disable-next-line
  }, [open]);

  // Kuch caller mapped row bhejte hain jisme project_id hota hi nahi (sirf
  // naam). Aisi haalat me list aane par naam se ek baar mila kar id bhar do,
  // warna dropdown "koi project nahi" dikhata rahega jabki project laga hai.
  useEffect(() => {
    if (!open || form.project_id || !form.project_name || !projects.length) return;
    const want = String(form.project_name).trim().toLowerCase();
    const hit = projects.find(p => String(p.name).trim().toLowerCase() === want);
    if (hit) setForm(f => ({ ...f, project_id: hit.id }));
    // eslint-disable-next-line
  }, [projects, form.project_name, form.project_id, open]);

  useEffect(() => {
    if (!open || form.party_id || !form.party_name || !parties.length) return;
    const want = String(form.party_name).trim().toLowerCase();
    const hit = parties.find(p => String(p.name).trim().toLowerCase() === want);
    if (hit) setForm(f => ({ ...f, party_id: hit.id }));
    // eslint-disable-next-line
  }, [parties, form.party_name, form.party_id, open]);

  useEffect(() => {
    if (!expHeads || form.expense_head_id || !(txn && (txn.expense_head_name || txn.expenseHead))) return;
    const want = String(txn.expense_head_name || txn.expenseHead).trim().toLowerCase();
    const hit = expHeads.find(h => String(h.name).trim().toLowerCase() === want);
    if (hit) setForm(f => ({ ...f, expense_head_id: hit.id }));
    // eslint-disable-next-line
  }, [expHeads]);

  // Reset state whenever a different txn is opened
  useEffect(() => {
    if (txn) {
      setEditing(false); setSaving(false); setDeleting(false); setErr("");
      setForm({
        amount:       txn.amount ?? "",
        date:         isoDate(txn.date_iso || txn.dateRaw || txn.date),
        due_date:     isoDate(txn.due_date || txn.dueDateRaw),
        status:       txn.status || "paid",
        note:         txn.note || "",
        party_id:     txn.party_id ?? "",
        party_name:   txn.party_name || txn.party || "",
        project_id:   txn.project_id ?? "",
        project_name: txn.project_name || txn.project || "",
        reference_no: txn.reference_no || "",
        expense_head_id: txn.expense_head_id ?? "",
      });
      // Seed editable line items. When the bill is anchored to a REAL GRN
      // (txn.grn_locked), existing rows keep material+qty locked and count as
      // fromGRN (their stock came from that GRN); new rows added here are
      // direct and re-enter inventory on save.
      const grnLocked = !!txn.grn_locked;
      const src = Array.isArray(txn.items) ? txn.items : (Array.isArray(txn.line_items) ? txn.line_items : []);
      const g0 = gstFromSummary(txn.gst_invoice || null, txn.party_id ?? null);
      setGst(g0); setGst0(g0); setGstDrop(false);
      setEditItems(src.map((it, i) => ({
        _k: i,   // GST patti ki line key — server ke line_rates[i] se milta hai
        item: it.item_name || it.item || it.name || it.description || "",
        qty: it.qty ?? it.quantity ?? "",
        unit: it.unit || "",
        rate: it.rate ?? "",
        head: it.head || "",
        description: it.description || "",
        _fromGRN: grnLocked,
        _locked: grnLocked,
        // Bill par likha line total (GST jodkar bhi ho sakta hai) — qty/rate
        // na badle to yahi rehta hai, qty×rate se dobara nahi banta (FIN-26).
        _amt0: it.amount != null && it.amount !== "" && Number.isFinite(Number(it.amount)) ? Number(it.amount) : null,
        _qty0: it.qty ?? it.quantity ?? "",
        _rate0: it.rate ?? "",
        _item0: it.item_name || it.item || it.name || it.description || "",
        _unit0: it.unit || "",
        // "Billing unit alag?" wali line ka aaya hua maap — server GET deta hai,
        // Edit wapas bhejta hai, warna save par kho jaata tha (10 Oct 2026, D review).
        primary_qty: it.primary_qty ?? null,
        primary_unit: it.primary_unit ?? null,
        weight_source: it.weight_source ?? null,
      })));
    }
  }, [txn]);

  if (!open) return null;

  const backendType = txn.txnType || txn.type_back || txn.type || "";
  const baseMeta = TYPE_META[backendType] || { label: txn.type || "Transaction", c: T.t3, bg: T.b1, in: null };
  // Subcon ko diya diesel — fuel module ki katauti (material_return + fuel).
  // Party ledger se khula wallet ka "Material" kharida (display_type) — ledger jaisa naam.
  const meta = (backendType === "material_return" && (txn.wallet_category === "fuel" || txn.display_type === "fuel_given" || txn.displayType === "fuel_given"))
    ? { ...baseMeta, label: t("finance.fuel_given_label") }
    : (backendType === "site_expense" && (txn.display_type === "wallet_material" || txn.displayType === "wallet_material"))
      ? { ...baseMeta, label: TYPE_META.material_purchase.label } : baseMeta;
  const isBill = ["material_purchase", "subcon_expense", "site_expense", "sales_invoice"].includes(backendType);
  // tds_cut / tds_deposit — apne aap bani entry, yahan se edit / delete nahi
  const isTdsInternal = TDS_INTERNAL.includes(backendType);
  const tdsSum = tdsInfo && tdsInfo.tds && TDS_SRC_TYPES.includes(backendType) ? tdsInfo.tds : null;
  // hasDueDate: only true bills/invoices carry a separate due_date.
  // site_expense is a petty-cash event (immediate), not a credit-bill —
  // it goes through cash like receipt/payment. Cash events (receipt,
  // payment, party_payment, bank_transfer, wallet_*) also have no
  // "due date" concept — the txn date IS the cash date.
  const hasDueDate = ["material_purchase", "subcon_expense", "sales_invoice"].includes(backendType);
  const items = Array.isArray(txn.items) ? txn.items : (Array.isArray(txn.line_items) ? txn.line_items : []);
  // Dikhane ke liye: row me lines na hon (ledger / purani list) to server ki (detail) — edit wahi purani row se
  const viewItems = items.length ? items : ((detail && detail.items) || []);
  const amtSign = meta.in === true ? "+" : meta.in === false ? "−" : "";
  const amtColor = meta.in === true ? T.grn : meta.in === false ? T.red : T.t2;

  // Material Purchase Bill supports full line-item editing (add/edit/delete).
  // Amount is derived from the rows, so the manual amount box is hidden.
  // Fuel → Unbilled se bana bill: lines fuel entries se bani hain, yahan badli
  // nahi ja sakti (server bhi rokta hai) — isliye material wala items editor nahi.
  const isFuelBill = Array.isArray(txn.fuel_entries) && txn.fuel_entries.length > 0;
  // Bina line wale bill (purana import / migration) par items editor nahi —
  // khaali list save karne se bill ki rakam 0 ho jaati thi. Wahan seedha Amount.
  const isMaterialBill = backendType === "material_purchase" && !isFuelBill && items.length > 0;
  // Petty Cash / site kharcha ki material lines (28 Nov 2026): lines badal sakte ho,
  // par rakam "Actual paid" alag rehti hai (round-off / chhoot) — material bill ki
  // tarah lines se apne aap nahi banti. Server stock dobara banata hai.
  const isPettyMat = backendType === "site_expense" && !isFuelBill && items.length > 0;
  // Line ki rakam: qty/rate wahi hain to bill par likha total, warna qty×rate.
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const lineAmt = (it) => (it._amt0 != null && String(it.qty) === String(it._qty0) && String(it.rate) === String(it._rate0))
    ? it._amt0 : r2((parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0));
  // Bill amount − lines ka jod = header ka farq (freight/GST jo kisi line me nahi) — waisa hi rehta hai.
  const seedLines = items.map(it => (it.amount != null && Number.isFinite(Number(it.amount)) ? Number(it.amount) : 0));
  // Jude GST bill wale bill me (amount − lines) = GST + round-off — wo neeche GST patti se banta hai
  const hadGst = !!txn.gst_invoice;
  const headerExtra = isMaterialBill && !hadGst ? r2((parseFloat(txn.amount) || 0) - seedLines.reduce((s, a) => s + a, 0)) : 0;
  const itemsChanged = editItems.length !== items.length || editItems.some(it =>
    it._new || String(it.item) !== String(it._item0) || String(it.qty) !== String(it._qty0)
    || String(it.rate) !== String(it._rate0) || String(it.unit) !== String(it._unit0));
  // GST patti ki line = wahi jo line_items me jaati hai (naam wali), usi kram me
  const libRate = (name) => { const m = (matLib || []).find(x => String(x.name || "").trim().toLowerCase() === String(name || "").trim().toLowerCase()); return m ? m.gst_rate : null; };
  const gstLines = isMaterialBill ? editItems.filter(it => (it.item || "").trim()).map(it => ({ key: it._k, name: it.item, amount: lineAmt(it), defRate: libRate(it.item) })) : [];
  const gstKeep = hadGst && String(form.party_id ?? "") === String(txn.party_id ?? "");
  const gstD = editing && isMaterialBill && gst.on ? gstDerive(gst, gstLines, { billDate: form.date, keep: gstKeep }) : null;
  const gstPick = (g) => (g ? JSON.stringify([g.on, g.mode, g.includes, g.rate, g.no, g.date, g.gstin, g.intra, g.itc, g.lineRates]) : "");
  // undefined = mat bhejo (server purani settings rakhta hai) · null = GST bill hatao · {…} = dobara banao
  const gstSend = !isMaterialBill ? (isSiteExp && hadGst && gstDrop ? null : undefined)
    : gst.on ? ((!hadGst || itemsChanged || gstPick(gst) !== gstPick(gst0)) && gstD ? gstD.payload : undefined)
    : hadGst ? null : undefined;
  const linesSum = r2(editItems.reduce((s, it) => s + lineAmt(it), 0));
  const editItemsTotal = gstD ? gstD.calc.total : hadGst && isMaterialBill ? linesSum : r2(linesSum + headerExtra);
  // Unit ya material badle to purana "1 {unit} = kitne {stock}" aur stock ki unit
  // dono jhoothe ho jaate hain — saaf karo, server agli save par dobara poochhega
  // (10 Oct 2026, D review).
  const updItem = (i, k, v) => setEditItems(p => p.map((it, idx) => idx === i ? { ...it, [k]: v, ...((k === "unit" || k === "item") ? { stock_factor: "", _stock: null } : {}) } : it));
  const addItem = () => setEditItems(p => [...p, { _k: "n" + Date.now() + "_" + p.length, item: "", qty: "", unit: "", rate: "", head: "", description: "", _fromGRN: false, _locked: false, _amt0: null, _new: true }]);
  const delItem = (i) => setEditItems(p => p.filter((_, idx) => idx !== i));
  const miniInp = (align = "left") => ({ width: "100%", padding: "4px 6px", borderRadius: 4, border: `1px solid ${T.b1}`, fontSize: 11.5, outline: "none", boxSizing: "border-box", fontFamily: "inherit", textAlign: align, background: "#fff" });

  const handleSave = async () => {
    if (saving) return;
    if (gstD && gstD.missing) { setErr(gstD.missing); return; }
    setSaving(true); setErr("");
    try {
      const payload = {
        // Material bill: lines na badli hon to bill ki apni rakam hi jaaye —
        // note/date badalne par rakam kabhi nahi badalti (FIN-26).
        // GST bill badla / juda / hata to rakam bhi (server calc.total_amount se pakka karta hai).
        amount: isMaterialBill ? (itemsChanged || gstSend !== undefined ? editItemsTotal : (parseFloat(txn.amount) || 0)) : (parseFloat(form.amount) || 0),
        // Tareekh sirf tab bhejo jab user ne sach me badli — warna kisi bhi
        // edit (rakam / note) par tareekh ka koi bhi galat roop chupchaap DB me
        // chala jaata tha (19 Nov 2026).
        date: form.date && form.date !== isoDate(txn.date_iso || txn.dateRaw || txn.date) ? form.date : undefined,
        // due_date only relevant for bills/invoices — clear it for
        // cash-event types so the column doesn't carry stale values.
        due_date: hasDueDate ? (form.due_date === isoDate(txn.due_date || txn.dueDateRaw) ? undefined : (form.due_date || null)) : null,
        // Status sirf badla ho to (server COALESCE rakhta hai) — banane wale ki
        // entry par na badla status bhi "type/status nahi" niyam se na takraye.
        status: form.status !== (txn.status || "paid") ? form.status : undefined,
        note: form.note,
        // party_id pehle — backend isi ko pehle dekhta hai. Isse "ek se zyada
        // party hai" wala error bhi nahi aata, kyunki naam se guess karne ki
        // naubat hi nahi aati.
        party_id: form.party_id ? Number(form.party_id) : undefined,
        party_name: form.party_name,
        // project_id pehle bhejo — backend isi ko pehle dekhta hai. Khali ho
        // to undefined, taaki backend ka COALESCE purana project chhod na de.
        project_id: form.project_id ? Number(form.project_id) : undefined,
        project_name: form.project_name,
        reference_no: form.reference_no,
        // Vendor ka GST bill: {…} = dobara banao · null = hatao · na bheja = jaisa hai
        ...(gstSend !== undefined ? { gst_invoice: gstSend } : {}),
        // Kata TDS: na bheja = jaisa hai (server rakhta hai) · null = TDS hatao
        ...(tdsDrop && tdsInfo && tdsInfo.tds && !tdsInfo.tds.deposited ? { tds: null } : {}),
      };
      if (isSiteExp && String(form.expense_head_id ?? "") !== String(txn.expense_head_id ?? "")
          && !(form.expense_head_id === "" && !txn.expense_head_id)) {
        payload.expense_head_id = form.expense_head_id === "" ? "" : Number(form.expense_head_id);
      }
      // Petty Cash ki lines: badli hon, ya project/party badla (stock saath jaaye)
      if (isPettyMat && itemsChanged) {
        // Rakam pehle lines ke jod ke barabar thi aur haath se nahi badli → naye jod ke saath chale
        const oldSum = r2(seedLines.reduce((s, a) => s + a, 0));
        if (Math.abs((parseFloat(txn.amount) || 0) - oldSum) < 0.01 && String(form.amount) === String(txn.amount ?? "")) payload.amount = editItemsTotal;
        payload.line_items = editItems
          .filter(it => (it.item || "").trim())
          .map(it => ({ item: (it.item || "").trim(), qty: parseFloat(it.qty) || 0, unit: it.unit || "", rate: parseFloat(it.rate) || 0,
            amount: lineAmt(it), head: it.head || "Material", description: it.description || "" }));
      }
      // Material bill → send the edited rows; backend rebuilds transaction_items,
      // recomputes amount and reconciles inventory. fromGRN rows re-use the
      // real GRN's stock (not re-added); direct rows re-enter inventory.
      // Lines tabhi bhejo jab sach me badli hon, aur har line ka apna amount
      // saath — server wahi rakhta hai (qty×rate se dobara nahi banata).
      if (isMaterialBill && itemsChanged) {
        payload.line_items = editItems
          .filter(it => (it.item || "").trim())
          .map(it => ({
            item: (it.item || "").trim(), qty: parseFloat(it.qty) || 0,
            unit: it.unit || "", rate: parseFloat(it.rate) || 0,
            amount: lineAmt(it),
            head: it.head || "", description: it.description || "",
            fromGRN: !!it._fromGRN,
            // Server ne stock ki unit par roka tha aur "1 {unit} = kitne {stock}" bhara (D.4)
            ...(!it._fromGRN && it._stock && parseFloat(it.stock_factor) > 0 ? { stock_factor: parseFloat(it.stock_factor) } : {}),
            // Aaya hua maap jaisa mila waisa wapas — null ho to bhejo hi mat (10 Oct 2026, D review)
            ...(it.primary_qty != null ? { primary_qty: it.primary_qty } : {}),
            ...(it.primary_unit != null ? { primary_unit: it.primary_unit } : {}),
            ...(it.weight_source != null ? { weight_source: it.weight_source } : {}),
          }));
      }
      // Entry Edit: samay ke baad / manzoor ho chuki entry par server wajah maange
      // (428) to poochh kar wahi payload dobara; manzoori me gaya to entry waisi hi.
      const res = await saveWithEditRule((b) => api.put("/finance/transactions/" + txn.id, b), payload);
      if (res.cancelled) { setSaving(false); return; }
      if (res.pending) {
        if (window.toast?.success) window.toast.success(res.message || t("entry_edit.sent"));
        setEditing(false); setSaving(false);
        setEeRev((x) => x + 1);
        return;
      }
      // Bina-GRN line ki unit site ke stock se alag — usi line ke neeche
      // "1 {unit} = kitne {stock}?" kholo; message server ka (10 Oct 2026, D.4).
      if (res?.success === false && res.code === "UNIT_NOT_STOCK_UNIT" && res.data?.stock_unit) {
        const k = String(res.data.material || "").trim().toLowerCase();
        setEditItems(p => p.map(it => (!it._fromGRN && String(it.item || "").trim().toLowerCase() === k ? { ...it, _stock: res.data.stock_unit } : it)));
      }
      if (res?.success === false) {
        // Ghost row (deleted in another tab/session) — refresh + close
        if (/not found/i.test(res.message || "")) {
          setErr(t("transaction_detail.yeh_transaction_ab_exist_nahi_karti"));
          setSaving(false);
          setTimeout(() => { onChanged && onChanged(); onClose && onClose(); }, 1400);
          return;
        }
        setErr(res.message || "Save failed"); setSaving(false); return;
      }
      setEditing(false);
      setEeRev((x) => x + 1);
      if (payload.tds === null) { setTdsInfo(null); setTdsDrop(false); }
      onChanged && onChanged();
    } catch (e) {
      if (/404|not found/i.test(e?.message || "")) {
        setErr(t("transaction_detail.yeh_transaction_ab_exist_nahi_karti_2"));
        setSaving(false);
        setTimeout(() => { onChanged && onChanged(); onClose && onClose(); }, 1400);
        return;
      }
      setErr(e?.message || "Network error");
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (deleting) return;
    // Hatane se pehle: aur kya-kya hilega (9 Oct 2026) — server wahi niyam
    // padhta hai jo DELETE chalata hai. Na mile to purana prompt hi.
    const imp = await api.get("/finance/transactions/" + txn.id + "/delete-impact")
      .then((r) => (r?.success ? r.data : null)).catch(() => null);
    if (imp?.blocked) {
      setErr(t(imp.blocked === "TRIP_BILL_LOCKED" ? "txn_impact.blocked_trip"
        : imp.blocked === "TDS_DEPOSITED" ? "txn_impact.blocked_tds_deposited"
        : imp.blocked === "TDS_LINKED" ? "txn_impact.blocked_tds_linked" : "txn_impact.blocked_subcon"));
      return;
    }
    const ask = t("transaction_detail.delete_reason_prompt", { label: meta.label, amount: fmtN(txn.amount) });
    // Wajah zaroori (server 3 akshar se kam par 400) — poori entry audit me rehti hai.
    const reason = window.promptAsync
      ? await window.promptAsync({
          message: imp ? <div>{ask}<DeleteImpact imp={imp} /></div> : ask,
          multiline: true, okLabel: t("transaction_detail.delete"), cancelLabel: t("common.cancel"),
        })
      : null;
    if (reason == null) return;
    if (String(reason).trim().length < 3) { setErr(t("transaction_detail.delete_reason_short")); return; }
    setDeleting(true); setErr("");
    try {
      const res = await api.del("/finance/transactions/" + txn.id + "?reason=" + encodeURIComponent(String(reason).trim()));
      if (res?.success === false) {
        // "Transaction not found" → it's a ghost row (never persisted, or
        // already deleted elsewhere). Treat as success: refresh the list
        // so the stale entry disappears instead of leaving the user stuck.
        const notFound = /not found/i.test(res.message || "")
          || res.code === "TXN_NOT_FOUND";
        if (notFound) {
          onChanged && onChanged();
          onClose && onClose();
          return;
        }
        setErr(res.message || "Delete failed"); setDeleting(false); return;
      }
      // Bill / expense hatne par jo wapas khula (fuel entry Unbilled me,
      // settlement Pending me) wo backend sandesh me batata hai — dikhao.
      const released = res?.released;
      if (released && (released.fuel || released.settlement || released.pr) && window.toast) window.toast.success(res.message);
      // Transfer / settlement ki jodi: dono leg saath hate — batao, warna doosre account ki entry "gayab" lagti hai.
      else if (Number(res?.legs_deleted) > 1 && window.toast) window.toast.success(res.message);
      onChanged && onChanged();
      onClose && onClose();
    } catch (e) {
      // 404 from the network layer = ghost row; refresh + close
      if (/404|not found/i.test(e?.message || "")) {
        onChanged && onChanged();
        onClose && onClose();
        return;
      }
      setErr(e?.message || "Network error");
      setDeleting(false);
    }
  };

  return (
    <>
      <BackClose onClose={onClose}/>
      <div 
        style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", zIndex: 1500, backdropFilter: "blur(2px)" }}/>
      <div style={{
        position: "fixed", top: 0, right: 0, height: "100vh", width: "min(540px, 100vw)",
        background: T.surface, zIndex: 1501, display: "flex", flexDirection: "column",
        boxShadow: "-12px 0 40px rgba(0,0,0,0.18)", animation: "txnSlideIn .25s ease",
        fontFamily: "'Segoe UI', system-ui, sans-serif",
      }}>
        {/* Header */}
        <div style={{ background: "#0D1B2A", padding: "16px 20px", color: "#fff", flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", marginBottom: 3, fontWeight: 600, letterSpacing: ".4px", textTransform: "uppercase" }}>{t("transaction_detail.label_txn_id", { label: meta.label, id: txn.id })}</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: amtColor, letterSpacing: "-.5px" }}>
                {amtSign}₹{Math.round(txn.amount).toLocaleString("en-IN")}
              </div>
              <div style={{ fontSize: 11.5, color: "rgba(255,255,255,0.55)", marginTop: 3 }}>
                {fmtDate(rawDate)} · {txn.status || "—"}
              </div>
            </div>
            <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
              {/* Bill / voucher PDF me save karo — print dialog me "Save as PDF" */}
              <button onClick={() => downloadTxnPDF(txn, meta)} title={t("transaction_detail.download_pdf")}
                style={{ width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)",
                  background: "rgba(255,255,255,0.07)", color: "#fff", cursor: "pointer", lineHeight: 1,
                  display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
              </button>
              <button onClick={onClose}
                style={{ width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)",
                  background: "rgba(255,255,255,0.07)", color: "#fff", fontSize: 16, cursor: "pointer", lineHeight: 1 }}>×</button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>
          {err && (
            <div style={{ padding: "8px 11px", background: T.redL, border: `1px solid ${T.redM}`, borderRadius: 6, color: T.red, fontSize: 12, marginBottom: 12 }}>
              {err}
            </div>
          )}

          {/* Invoice attached → Download / Share (moved here from the inline row) */}
          {!editing && txn.sourceKind === "customer_invoice" && (onDownloadInvoice || onShareInvoice) && (
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              {onDownloadInvoice && (
                <button onClick={() => onDownloadInvoice(txn)}
                  style={{ flex: 1, padding: "9px", borderRadius: 8, background: T.redL, border: `1px solid ${T.redM}`, color: T.red, fontSize: 12.5, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                 {t("transaction_detail.download_pdf")}
                </button>
              )}
              {onShareInvoice && (
                <button onClick={() => onShareInvoice(txn)}
                  style={{ flex: 1, padding: "9px", borderRadius: 8, background: T.grnL, border: `1px solid ${T.grnM}`, color: T.grn, fontSize: 12.5, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13"/></svg>
                 {t("transaction_detail.share")}
                </button>
              )}
            </div>
          )}

          {/* Top tile: amount status, dates */}
          {!editing && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
              <Tile label={t("common.date")}     value={fmtDate(rawDate)}/>
              <Tile label={t("common.status")}   value={txn.status || "—"} c={txn.status === "paid" ? T.grn : T.amb}/>
              <Tile label={t("common.party")}    value={txn.party_display || txn.party_name || txn.party || "—"}/>
              {(txn.expense_head_name || txn.expenseHead) && <Tile label={t("common.category")} value={txn.expense_head_name || txn.expenseHead}/>}
              {(txn.stock_grn || txn.stockGrn) && <Tile label={t("fin_mb.stock_tile")} value={t((txn.stock_in_store || txn.stockInStore) ? "fin_mb.stock_val_store" : "fin_mb.stock_val_proj", { grn: txn.stock_grn || txn.stockGrn })}/>}
              <Tile label={t("common.project")}  value={txn.project_name || txn.project || "—"}/>
              {cityInfo?.applicable && cityInfo.cities?.length > 0 && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 4 }}>{t("finance.city_label")}</div>
                  <PickSelect value={cityInfo.city_id ? String(cityInfo.city_id) : "central"} disabled={citySaving || !canEditTxn}
                    onChange={e => saveCity(e.target.value)}
                    style={{ width: "100%", height: 34, padding: "0 10px", borderRadius: 7, border: `1.5px solid ${T.b1}`, fontSize: 13, background: "#fff", color: "#111827", outline: "none", cursor: citySaving ? "wait" : "pointer", fontFamily: "inherit" }}>
                    {cityInfo.cities.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                    <option value="central">{t("finance.central_whole_company")}</option>
                  </PickSelect>
                  {cityMsg && <div style={{ fontSize: 11.5, marginTop: 4, color: cityMsg.ok ? T.grn : T.red }}>{cityMsg.text}</div>}
                </div>
              )}
              {hasDueDate && rawDue && <Tile label={t("transaction_detail.payment_due")} value={fmtDate(rawDue)} c={T.amb}/>}
              {txn.reference_no && !/^https?:\/\//.test(String(txn.reference_no)) && <Tile label={t("transaction_detail.reference")} value={txn.reference_no}/>}
              {detail && detail.bill_no && <Tile label={t("transaction_detail.x_bill_no")} value={detail.bill_no}/>}
              {detail && detail.challan_no && detail.challan_no !== detail.bill_no && <Tile label={t("transaction_detail.x_challan_no")} value={detail.challan_no}/>}
              {detail && detail.created_by_name && <Tile label={t("transaction_detail.x_created_by")} value={detail.created_by_name}/>}
              {(txn.account_display || txn.account_name) && <Tile label={t("transaction_detail.account")} value={txn.account_display || txn.account_name}/>}
              {txn.paid_via_staff_name && <Tile label={t("transaction_detail.paid_by")} value={t("transaction_detail.name_wallet", { name: txn.paid_via_staff_name })} c={T.pur}/>}
              {txn.to_account_name && <Tile label={t("transaction_detail.to_account")} value={txn.to_account_name}/>}
            </div>
          )}

          {/* Kata TDS — bill / payment ka saar, ya tds_cut / tds_deposit ki asli entry */}
          {!editing && tdsSum && <TdsSummary s={tdsSum} isPay={backendType !== "subcon_expense"} amount={txn.amount} />}
          {!editing && isTdsInternal && (
            <div data-testid="txn-tds-internal" style={{ padding: "9px 11px", background: T.indL, border: `1px solid ${T.indM}`, borderRadius: 8, marginBottom: 14, fontSize: 12, color: T.t2, lineHeight: 1.5 }}>
              {backendType === "tds_cut"
                ? <><div style={{ fontWeight: 700, color: T.ind }}>{tdsInfo && tdsInfo.src ? t("tdsc.d_cut_of", { id: tdsInfo.src }) : t("tdsc.ty_cut")}</div><div>{t("tdsc.d_cut_note")}</div></>
                : <><div style={{ fontWeight: 700, color: T.ind }}>{t("tdsc.ty_deposit")}</div><div>{t("tdsc.d_deposit_note")}</div></>}
            </div>
          )}

          {/* Edit form */}
          {editing && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
              {eeUi.hint && <div data-testid="txn-edit-hint" style={{ fontSize: 11.5, color: T.t3, lineHeight: 1.45 }}>{eeUi.hint}</div>}
              {eeUi.warn && (
                <div style={{ padding: "7px 10px", background: T.ambL, border: `1px solid ${T.ambM}`, borderRadius: 6, fontSize: 11.5, color: T.amb, fontWeight: 600 }}>
                  ⚠ {t("entry_edit.admin_lock", { lock: eeUi.warn })}
                </div>
              )}
              {(isMaterialBill || isPettyMat) ? (
                <>
                  {isMaterialBill && txn.status === "paid" && (
                    <div style={{ padding: "8px 11px", background: T.ambL, border: `1px solid ${T.ambM}`, borderRadius: 6, color: T.amb, fontSize: 11.5, lineHeight: 1.4 }}>
                     {t("transaction_detail.yeh_bill_already")} <b>paid</b> {t("transaction_detail.hai_items_badalne_se_amount_change")}
                    </div>
                  )}
                  <div>
                    <label style={lblStyle}>{t("transaction_detail.line_items")} {txn.grn_locked && <span style={{ fontWeight: 600, color: T.t4 }}>{t("transaction_detail.grn_rows_locked_rate_editable")}</span>}</label>
                    <div className="gbf-box" style={{ border: `1px solid ${T.b1}`, borderRadius: 8, overflow: "hidden" }}>
                      <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: "1fr 54px 64px 66px 24px", gap: 5, padding: "6px 8px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}` }}>
                        {["Material", "Qty", "UOM", "Rate", ""].map((h, i) => (
                          <span key={i} style={{ fontSize: 8.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", textAlign: (i >= 1 && i <= 3) ? "right" : "left" }}>{h}</span>
                        ))}
                      </div>
                      {editItems.map((it, i) => (
                        <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 54px 64px 66px 24px", gap: 5, padding: "5px 8px", borderBottom: `1px solid ${T.b1}`, alignItems: "center" }}>
                          {it._locked
                            ? <span title={t("transaction_detail.grn_se_locked")} style={{ fontSize: 11.5, color: T.t1, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>🔒 {it.item || "—"}</span>
                            : <input value={it.item} onChange={e => updItem(i, "item", e.target.value)} placeholder={t("common.material")} style={miniInp()}/>}
                          {it._locked
                            ? <span style={{ fontSize: 11.5, color: T.t2, textAlign: "right" }}>{it.qty || 0}</span>
                            : <input type="number" value={it.qty} onChange={e => updItem(i, "qty", e.target.value)} placeholder="0" style={miniInp("right")}/>}
                          {/* GRN wali line band; baaki Library → Units ki list (D.6) */}
                          {it._locked
                            ? <input value={it.unit} placeholder="—" disabled style={{ ...miniInp("center"), background: T.surfaceB, color: T.t3 }}/>
                            : <PickSelect value={it.unit || ""} onChange={e => updItem(i, "unit", e.target.value)} style={{ ...miniInp("center"), width: "100%", cursor: "pointer" }}>
                                <option value="">—</option>
                                {uomOpts(uoms, it.unit).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                              </PickSelect>}
                          <input type="number" value={it.rate} onChange={e => updItem(i, "rate", e.target.value)} placeholder="0" style={miniInp("right")}/>
                          {it._locked
                            ? <span style={{ color: T.b2, textAlign: "center", fontSize: 11 }}>🔒</span>
                            : <button onClick={() => delItem(i)} title={t("common.remove")} style={{ background: "none", border: "none", color: T.red, cursor: "pointer", fontSize: 15, padding: 0, lineHeight: 1 }}>×</button>}
                          {!it._locked && it._stock && String(it.unit || "").trim().toLowerCase() !== String(it._stock).trim().toLowerCase() && (
                            <div style={{ gridColumn: "1 / -1", padding: "6px 8px", borderRadius: 5, background: T.ambL, border: `1px solid ${T.ambM}` }}>
                              <div style={{ fontSize: 11, color: T.amb, fontWeight: 600, marginBottom: 4 }}>{t("unit.stock_differs", { material: it.item, stock: it._stock, unit: it.unit })}</div>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <input type="number" min="0" step="any" value={it.stock_factor || ""} onChange={e => updItem(i, "stock_factor", e.target.value)} style={{ ...miniInp("right"), width: 80 }}/>
                                <span style={{ fontSize: 11, color: T.t2 }}>{it._stock}</span>
                                {/* "{stock} me hi likho" chip hataya: drawer me ye qty badle bina unit ka naam badalta tha (600 CFT → "600 Cum") — 10 Oct 2026, D review */}
                              </div>
                              {parseFloat(it.stock_factor) > 0 && (
                                <div style={{ fontSize: 10.5, color: T.t3, marginTop: 3 }}>{t("unit.stock_preview", { qty: Math.round((parseFloat(it.qty) || 0) * parseFloat(it.stock_factor) * 1000) / 1000, stock: it._stock })}</div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                      {Math.abs(headerExtra) > 0.005 && (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "5px 9px", borderBottom: `1px solid ${T.b1}`, fontSize: 11.5, color: T.t2 }}>
                          <span>{t("transaction_detail.bill_level_extra")}</span>
                          <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{headerExtra < 0 ? "−" : "+"} ₹{Math.abs(headerExtra).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 9px", background: T.bluL }}>
                        <button onClick={addItem} style={{ background: "none", border: `1px dashed ${T.b2}`, color: T.blu, borderRadius: 5, fontSize: 11, fontWeight: 700, padding: "3px 10px", cursor: "pointer" }}>{t("common.add_item")}</button>
                        <span style={{ fontSize: 13, fontWeight: 800, color: T.blu }}>{t("transaction_detail.total_math", { Math: editItemsTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 }) })}</span>
                      </div>
                    </div>
                    {isMaterialBill
                      ? <div style={{ fontSize: 10, color: T.t4, marginTop: 4 }}>{t("transaction_detail.amount_rows_se_auto_calculate_hota")}</div>
                      : <div style={{ fontSize: 10, color: T.t4, marginTop: 4 }}>{t("fin_pe.edit_stock_note")}</div>}
                  </div>
                  {isMaterialBill && (
                    <div style={{ border: `1px solid ${T.b1}`, borderRadius: 8, padding: "9px 11px" }}>
                      <GstBillStrip value={gst} onChange={setGst} lines={gstLines} billDate={form.date} keep={gstKeep}
                        partyId={form.party_id ? Number(form.party_id) : null} payLabel={t("fin_gstb.pay_vendor")} />
                      {hadGst && !gst.on && <div style={{ fontSize: 11, color: T.amb, marginTop: 6 }}>{t("fin_gstb.will_unlink")}</div>}
                    </div>
                  )}
                  {isPettyMat && (
                    <div>
                      <Field label={t("fin_pe.actual_paid_edit")} type="number" value={form.amount} onChange={v => setForm(p => ({ ...p, amount: v }))}/>
                      {itemsChanged && Math.abs((parseFloat(form.amount) || 0) - editItemsTotal) > 0.005 && (
                        <div style={{ fontSize: 10.5, color: T.amb, marginTop: 3 }}>{t("fin_pe.edit_diff", { amt: editItemsTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 }) })}</div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <Field label={t("transaction_detail.amount")} type="number" value={form.amount} onChange={v => setForm(p => ({ ...p, amount: v }))}/>
              )}
              {/* Date row: bills get two-column "Bill Date + Due Date";
                  cash events get a single "Transaction Date". The
                  due_date concept only makes sense for credit
                  bills/invoices. */}
              {hasDueDate ? (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <Field label={t("common.bill_date")} type="date" value={form.date} onChange={v => setForm(p => ({ ...p, date: v }))}/>
                  <Field label={t("transaction_detail.payment_due_date")} type="date" value={form.due_date} onChange={v => setForm(p => ({ ...p, due_date: v }))}/>
                </div>
              ) : (
                <Field label={t("transaction_detail.transaction_date")} type="date" value={form.date} onChange={v => setForm(p => ({ ...p, date: v }))}/>
              )}
              <div>
                <label style={lblStyle}>{t("common.party")}</label>
                <PickSelect value={String(form.party_id ?? "")}
                  onChange={e => {
                    const id = e.target.value;
                    const hit = parties.find(x => String(x.id) === id);
                    setForm(p => ({ ...p, party_id: id, party_name: hit ? hit.name : "" }));
                  }}
                  style={inpStyle}>
                  {/* Wallet ke kharche me party library se nahi, dukaan ka naam
                      free text me hota hai (koi party_id nahi). Aise me wahi naam
                      dikhao — "koi party nahi" likhna jhooth hoga. */}
                  <option value="">{(!form.party_id && form.party_name) ? form.party_name : t("transaction_detail.koi_party_nahi")}</option>
                  {(form.party_id && !parties.some(x => String(x.id) === String(form.party_id))
                      ? [{ id: form.party_id, name: form.party_name || `#${form.party_id}` }, ...parties]
                      : parties
                  ).map(p => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                </PickSelect>
              </div>
              <div>
                <label style={lblStyle}>{t("common.project")}</label>
                <PickSelect value={String(form.project_id ?? "")}
                  onChange={e => {
                    const id = e.target.value;
                    const hit = projects.find(x => String(x.id) === id);
                    setForm(p => ({ ...p, project_id: id, project_name: hit ? hit.name : "" }));
                  }}
                  style={inpStyle}>
                  <option value="">{t("transaction_detail.koi_project_nahi")}</option>
                  {/* Agar is txn ka project list me nahi hai (archive/delete ho gaya)
                      to use bhi dikhao, warna Save par wo chupchaap badal jaata. */}
                  {(form.project_id && !projects.some(x => String(x.id) === String(form.project_id))
                      ? [{ id: form.project_id, name: form.project_name || `#${form.project_id}` }, ...projects]
                      : projects
                  ).map(p => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                </PickSelect>
              </div>
              {isSiteExp && (
                <div>
                  <label style={lblStyle}>{t("fin_pe.head_label")}</label>
                  <PickSelect value={String(form.expense_head_id ?? "")} onChange={e => setForm(p => ({ ...p, expense_head_id: e.target.value }))} style={inpStyle}>
                    <option value="">{t("fin_pe.head_none")}</option>
                    {(form.expense_head_id && !(expHeads || []).some(h => String(h.id) === String(form.expense_head_id))
                      ? [{ id: form.expense_head_id, name: txn.expense_head_name || txn.expenseHead || "#" + form.expense_head_id }, ...(expHeads || [])]
                      : (expHeads || [])
                    ).map(h => <option key={h.id} value={String(h.id)}>{h.name}</option>)}
                  </PickSelect>
                </div>
              )}
              <Field label={t("common.reference_no")} value={form.reference_no} onChange={v => setForm(p => ({ ...p, reference_no: v }))}/>
              <div>
                <label style={lblStyle}>{t("common.status")}</label>
                <PickSelect value={form.status} disabled={!canStatus} onChange={e => setForm(p => ({ ...p, status: e.target.value }))} style={inpStyle}>
                  <option value="paid">paid</option>
                  <option value="unpaid">unpaid</option>
                  <option value="approved">approved</option>
                  <option value="pending">pending</option>
                </PickSelect>
              </div>
              <Field label={t("common.note")} value={form.note} onChange={v => setForm(p => ({ ...p, note: v }))}/>
              {/* Kata TDS: rakam badli to server khud dekhta hai; hatana ho to yahan. Challan se jama → band */}
              {tdsSum && (
                <div data-testid="txn-tds-edit" style={{ padding: "9px 11px", background: tdsSum.deposited ? T.ambL : T.indL, border: `1px solid ${tdsSum.deposited ? T.ambM : T.indM}`, borderRadius: 8, fontSize: 12, color: T.t2, lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 700, color: tdsSum.deposited ? T.amb : T.ind }}>{t("tdsc.d_line", { rate: tdsSum.rate, base: "₹" + fmtN(tdsSum.base), amt: "₹" + fmtN(tdsSum.amount) })}</div>
                  {tdsSum.deposited
                    ? <div>{t("tdsc.d_locked")}</div>
                    : <>
                        {backendType !== "subcon_expense" && <div>{t("tdsc.d_edit_pay")}</div>}
                        <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", marginTop: 4 }}>
                          <input type="checkbox" checked={tdsDrop} onChange={(e) => setTdsDrop(e.target.checked)} />
                          {t("tdsc.d_drop")}
                        </label>
                        {tdsDrop && <div style={{ fontSize: 11, color: T.amb, marginTop: 2 }}>{t("tdsc.d_drop_hint")}</div>}
                      </>}
                </div>
              )}
            </div>
          )}

          {/* Note (read-only mode) */}
          {/* Purane import ke bill (na note na line items) me item ka naam description me hota hai —
              list ki row `sub` naam se laati hai, isliye billDetailText (20 Nov 2026). */}
          {!editing && (txn.note || txn.description || billDetailText(txn)) && (
            <div style={{ padding: "10px 12px", background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 8, marginBottom: 14 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 4 }}>{t("transaction_detail.note_description")}</div>
              <div style={{ fontSize: 12.5, color: T.t1, lineHeight: 1.5 }}>{txn.note || txn.description || billDetailText(txn)}</div>
            </div>
          )}

          {/* Line items */}
          {!editing && isBill && viewItems.length > 0 && (
            <div data-testid="txn-lines" style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>{t("common.line_items")}</div>
              <div className="gbf-box" style={{ background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 8, overflow: "hidden" }}>
                <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: "1fr 70px 60px 80px 90px", padding: "7px 10px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}`, gap: 5 }}>
                  {["Material", "Qty", "Unit", "Rate", "Amount"].map((h, i) => (
                    <span key={i} style={{ fontSize: 9, fontWeight: 700, color: T.t4, textTransform: "uppercase", textAlign: i >= 1 ? "right" : "left" }}>{h}</span>
                  ))}
                </div>
                {viewItems.map((it, i) => {
                  const itemName = it.item_name || it.item || it.name || it.description || "";
                  const itAmt = parseFloat(it.amount) || 0;
                  const hAmt = highlightItem ? (parseFloat(highlightItem.amount) || 0) : -1;
                  const isHighlighted = highlightItem &&
                    (itemName.toLowerCase().trim() === String(highlightItem.item_name || "").toLowerCase().trim()) &&
                    Math.abs(itAmt - hAmt) < 0.01;
                  return (
                    <div key={i}
                      ref={el => { if (el && isHighlighted) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "center" }), 100); }}
                      style={{
                        display: "grid", gridTemplateColumns: "1fr 70px 60px 80px 90px",
                        padding: "7px 10px",
                        borderBottom: i < viewItems.length - 1 ? `1px solid ${T.b1}` : "none",
                        gap: 5, alignItems: "center",
                        background: isHighlighted ? T.ambL : "transparent",
                        borderLeft: isHighlighted ? `3px solid ${T.amb}` : "3px solid transparent",
                        animation: isHighlighted ? "highlightPulse 1.6s ease-out" : "none",
                      }}>
                      <span style={{ fontSize: 12, color: T.t1, fontWeight: isHighlighted ? 700 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {isHighlighted && <span style={{ fontSize: 9, fontWeight: 700, color: T.amb, marginRight: 5 }}>{t("transaction_detail.you_clicked")}</span>}
                        {itemName || "—"}
                      </span>
                      <span style={{ fontSize: 11.5, color: T.t2, textAlign: "right" }}>{it.qty || it.quantity || "—"}</span>
                      <span style={{ fontSize: 11, color: T.t3, textAlign: "right" }}>{it.unit || "—"}</span>
                      <span style={{ fontSize: 11.5, color: T.t2, textAlign: "right" }}>₹{fmtX(it.rate)}</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: T.t1, textAlign: "right" }}>₹{fmtX(it.amount)}</span>
                    </div>
                  );
                })}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 70px 60px 80px 90px", padding: "8px 10px", background: T.bluL, borderTop: `2px solid ${T.bluM}`, gap: 5 }}>
                  <span style={{ gridColumn: "1 / 5", fontSize: 12, fontWeight: 700, color: T.t1 }}>TOTAL</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: T.blu, textAlign: "right" }}>₹{fmtX(txn.amount)}</span>
                </div>
              </div>
            </div>
          )}

          {!editing && detail && <BillSource d={detail} />}

          {/* Is entry ke saath bana vendor ka GST bill (Phase E) */}
          {!editing && txn.gst_invoice && <GstSummary s={txn.gst_invoice} />}
          {/* Petty Cash: rakam badli to server GST bill nayi "diya" rakam par dobara banata hai */}
          {editing && isSiteExp && hadGst && (
            <div style={{ marginBottom: 14 }}>
              <GstSummary s={txn.gst_invoice} />
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.t2, cursor: "pointer", marginTop: 6 }}>
                <input type="checkbox" checked={gstDrop} onChange={(e) => setGstDrop(e.target.checked)} />
                {t("fin_gstb.drop")}
              </label>
              <div style={{ fontSize: 11, color: T.t4, marginTop: 4 }}>{gstDrop ? t("fin_gstb.will_unlink") : t("fin_gstb.petty_edit_hint")}</div>
            </div>
          )}

          {/* Fuel → Unbilled se bana bill / cash expense: har fill ka poora byora
              aur uski slip photo — bilkul Unbilled jaisa (utils/fuelBillDetail.js). */}
          {!editing && Array.isArray(txn.fuel_entries) && txn.fuel_entries.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>
                {t("transaction_detail.fuel_entries", { n: txn.fuel_entries.length })}
              </div>
              {txn.fuel_entries.map((e) => (
                <div key={e.id} style={{ background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 8, padding: "9px 11px", marginBottom: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: T.t1 }}>
                      {e.fuel_type === "petrol" ? t("fuel.petrol") : t("fuel.diesel")} · {fmtN(e.litres)} L × ₹{fmtN(e.rate)}
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: T.t1 }}>₹{fmtN(e.amount)}</span>
                  </div>
                  <div style={{ fontSize: 11, color: T.t3, marginTop: 3 }}>
                    {/* Kahan se gaya (drum ya pump), kise, kis machine me, kis project
                        par, parchi, aur kisne diya — subcon ko diye diesel par yahi
                        teen sawaal sabse pehle aate hain. */}
                    {[fmtDate(e.filled_at), e.source_label || e.barrel, e.machine,
                      e.subcon_name ? "→ " + e.subcon_name : null, e.project_name,
                      e.slip_no ? `${t("fuel.parchi")} ${e.slip_no}` : null, e.entered_by_name].filter(Boolean).join(" · ")}
                  </div>
                  {e.purpose && <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>{e.purpose}</div>}
                  {e.slip_flag === "mismatch" && (
                    <div style={{ fontSize: 10.5, color: T.amb, fontWeight: 700, marginTop: 3 }}>
                      {t("fuel.slip_se_alag")}{e.slip_note ? ` — ${e.slip_note}` : ""}
                    </div>
                  )}
                  {(e.photos || []).length > 0 && (
                    <div style={{ marginTop: 7 }}>
                      <span style={{ display: "inline-block", fontSize: 10, fontWeight: 700, color: T.ind,
                        background: T.indL, border: `1px solid ${T.indM}`, borderRadius: 999, padding: "2px 8px" }}>
                        {t("transaction_detail.n_photo", { n: (e.photos || []).length })}
                      </span>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 6, marginTop: 7, flexWrap: "wrap" }}>
                    {(e.photos || []).map((u, i) => (
                      <a key={i} href={u} target="_blank" rel="noreferrer" title={t("transaction_detail.photo_proof")}>
                        <img src={cld(u, "thumb")} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 6, border: `1px solid ${T.b1}` }} />
                      </a>
                    ))}
                    {!(e.photos || []).length && (
                      <span style={{ fontSize: 10.5, color: e.photos_pending ? T.amb : T.t4 }}>
                        {e.photos_pending ? t("transaction_detail.photo_aa_rahi_hai") : t("transaction_detail.photo_nahi_lagi")}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {/* Delivery issues finance ne is bill par flag kiye the — 6 mahine
              baad bhi pata rahe ki deduction kis wajah se hua tha. */}
          {!editing && Array.isArray(txn.grn_issues) && txn.grn_issues.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: T.red, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>{t("transaction_detail.delivery_issues_txn", { txn: txn.grn_issues.length })}</div>
              <div style={{ background: T.redL, border: `1px solid ${T.redM}`, borderLeft: `3px solid ${T.red}`, borderRadius: 8, padding: "9px 11px" }}>
                <div style={{ fontSize: 10.5, color: T.t3, marginBottom: 7 }}>
                 {t("transaction_detail.maal_receive_karte_waqt_site_ne")}
                </div>
                {txn.grn_issues.map((iss, i) => (
                  <div key={iss.id || i}
                    style={{ display: "flex", alignItems: "flex-start", gap: 7, background: T.surface, border: `1px solid ${T.redM}`, borderRadius: 6, padding: "7px 8px", marginBottom: i < txn.grn_issues.length - 1 ? 5 : 0 }}>
                    <span style={{ fontSize: 9, fontWeight: 700, padding: "2px 6px", borderRadius: 8, background: iss.status === "Resolved" ? T.t3 : T.red, color: "white", flexShrink: 0, marginTop: 1 }}>{issueTypeLabel(iss.issue_type)}</span>
                    <span style={{ fontSize: 11.5, color: T.t1, flex: 1, wordBreak: "break-word" }}>
                      {iss.note || "—"}
                      <span style={{ color: T.t4, fontSize: 10 }}> · {iss.raised_by_name || "—"}</span>
                    </span>
                    {iss.photo_url && (
                      <a href={iss.photo_url} target="_blank" rel="noreferrer" title={t("transaction_detail.photo_proof")} style={{ flexShrink: 0, textDecoration: "none", fontSize: 12 }}>📎</a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bill bina naye payment ke paid kyon hua — vendor ko pehle diya
              paisa (advance) is bill se juda. Ye naya paisa nahi hai. */}
          {!editing && Array.isArray(txn.advance_adjust) && txn.advance_adjust.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: T.grn, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>{t("finance.advance_se_adjust")}</div>
              <div style={{ background: T.grnL, border: `1px solid ${T.grnM}`, borderLeft: `3px solid ${T.grn}`, borderRadius: 8, padding: "9px 11px" }}>
                {txn.advance_adjust.map((a, i) => (
                  <div key={`${a.payment_txn_id}-${i}`} style={{ fontSize: 11.5, color: T.t1, padding: "3px 0" }}>
                    {t("finance.advance_adjust_row", { amt: "₹" + fmtN(a.amount), date: fmtDate(a.date) })}
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Activity Log — full kisne kya kab kiya trail from audit_logs */}
          {txn.id && (
            <div style={{ marginTop: 12 }}>
              <ActivityLog entity_type="transaction" entity_id={txn.id}/>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div style={{ padding: "12px 20px", borderTop: `1px solid ${T.b1}`, background: T.surfaceB, flexShrink: 0, display: "flex", gap: 8 }}>
          {editing ? (
            <>
              <button onClick={() => setEditing(false)} disabled={saving}
                style={{ flex: 1, padding: "9px", borderRadius: 7, background: T.surface, border: `1px solid ${T.b1}`, color: T.t3, fontSize: 12, fontWeight: 600, cursor: saving ? "not-allowed" : "pointer" }}>
               {t("common.cancel")}
              </button>
              <button onClick={handleSave} disabled={saving}
                style={{ flex: 2, padding: "9px", borderRadius: 7, background: saving ? "#9CA3AF" : T.blu, border: "none", color: "#fff", fontSize: 12, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer" }}>
                {saving ? t("common.saving") : (ee && ee.mode === "request" ? t("entry_edit.send_approval") : t("mrdetail.save_changes"))}
              </button>
            </>
          ) : (
            <>
              {canDeleteTxn && !isTdsInternal && (
              <button onClick={handleDelete} disabled={deleting}
                style={{ padding: "9px 14px", borderRadius: 7, background: T.redL, border: `1px solid ${T.redM}`, color: T.red, fontSize: 12, fontWeight: 700, cursor: deleting ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: 5 }}>
                {deleting ? t("common.deleting") : t("transaction_detail.delete")}
              </button>
              )}
              <div data-testid="txn-edit-note" style={{ flex: 1, alignSelf: "center", fontSize: 11, lineHeight: 1.4, color: eeUi.disabled ? T.amb : T.t3, fontWeight: eeUi.disabled ? 700 : 400 }}>
                {eeUi.hint || eeUi.note}
              </div>
              {eeUi.show && !isTdsInternal && (
              <button onClick={() => setEditing(true)} disabled={eeUi.disabled}
                style={{ padding: "9px 18px", borderRadius: 7, background: eeUi.disabled ? T.b1 : T.blu, border: "none", color: eeUi.disabled ? T.t4 : "#fff", fontSize: 12, fontWeight: 700, cursor: eeUi.disabled ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: 5 }}>
               {eeUi.label}
              </button>
              )}
            </>
          )}
        </div>
      </div>
      <style>{`
        @keyframes txnSlideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
        @keyframes highlightPulse {
          0%   { background: #FDE68A; }
          60%  { background: #FFFBEB; }
          100% { background: #FFFBEB; }
        }
      `}</style>
    </>
  );
}

// ── Helpers ────────────────────────────────────────────────────────
const lblStyle = { fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", display: "block", marginBottom: 4 };
const inpStyle = { width: "100%", padding: "8px 10px", borderRadius: 6, border: `1.5px solid ${T.b1}`, fontSize: 12.5, color: T.t1, background: T.surface, outline: "none", boxSizing: "border-box", fontFamily: "inherit" };

function Tile({ label, value, c }) {
  return (
    <div style={{ padding: "8px 10px", background: T.surfaceB, borderRadius: 7, border: `1px solid ${T.b1}` }}>
      <div style={{ fontSize: 9, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 12, fontWeight: 600, color: c || T.t1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value || "—"}</div>
    </div>
  );
}

function Field({ label, value, onChange, type = "text" }) {
  return (
    <div>
      <label style={lblStyle}>{label}</label>
      <input type={type} value={value || ""} onChange={e => onChange(e.target.value)} style={inpStyle}/>
    </div>
  );
}

// ── Jude GST bill ka saar (sirf dekhna) — rakam server ki ginti hai ──
function GstSummary({ s }) {
  const n2 = (v) => "₹" + (Number(v) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const inter = Number(s.igst_amount) > 0 || (s.intra_state != null && Number(s.intra_state) === 0);
  const cell = (l, v, strong) => (
    <div>
      <div style={{ fontSize: 9, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px" }}>{l}</div>
      <div style={{ fontSize: strong ? 13 : 12, fontWeight: strong ? 800 : 600, color: strong ? "#4B45C4" : T.t1, fontVariantNumeric: "tabular-nums" }}>{v}</div>
    </div>
  );
  const how = [
    t("fin_gstb.d_gstin", { gstin: s.party_gstin || "—" }),
    s.tax_mode === "items" ? t("fin_gstb.d_items_mode") : t("fin_gstb.d_total_mode", { rate: Number(s.gst_rate) || 0 }),
    Number(s.rate_includes_gst) ? t("fin_gstb.d_incl") : t("fin_gstb.d_excl"),
    ...(s.itc_eligible != null && Number(s.itc_eligible) === 0 ? [t("fin_gstb.d_no_itc")] : []),
  ].join(" · ");
  return (
    <div data-testid="txn-gst-summary" style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>{t("fin_gstb.d_title")}</div>
      <div style={{ background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 8, padding: "9px 11px" }}>
        <div style={{ fontSize: 12, color: T.t1, fontWeight: 600 }}>{t("fin_gstb.d_line", { no: s.invoice_no || "—", date: fmtDate(s.invoice_date ? String(s.invoice_date).slice(0, 10) : "") })}</div>
        <div style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>{how}</div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
          {cell(t("gsti.s_taxable"), n2(s.taxable_amount))}
          {inter ? cell("IGST", n2(s.igst_amount)) : <>{cell("CGST", n2(s.cgst_amount))}{cell("SGST", n2(s.sgst_amount))}</>}
          {cell(t("gsti.s_round"), n2(s.round_off))}
          {cell(t("gsti.s_total"), n2(s.total_amount), true)}
        </div>
      </div>
    </div>
  );
}

// ── Kata TDS ka saar (sirf dekhna) — server ki ginti (utils/tdsCut) ──
// isPay: payment ki rakam = bank se gaya (NET); thekedar ko kul = NET + TDS
function TdsSummary({ s, isPay, amount }) {
  const n = (v) => "₹" + (Number(v) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const cell = (l, v, strong, c) => (
    <div>
      <div style={{ fontSize: 9, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px" }}>{l}</div>
      <div style={{ fontSize: strong ? 13 : 12, fontWeight: strong ? 800 : 600, color: c || (strong ? T.ind : T.t1), fontVariantNumeric: "tabular-nums" }}>{v}</div>
    </div>
  );
  const amt = Number(amount) || 0;
  return (
    <div data-testid="txn-tds-summary" style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 }}>{t("tdsc.d_title")}</div>
      <div style={{ background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 8, padding: "9px 11px" }}>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {cell(t("tdsc.rate"), (Number(s.rate) || 0) + "%")}
          {cell(t("tdsc.d_base"), n(s.base))}
          {cell("TDS", n(s.amount), true)}
          {cell("PAN", s.pan || t("tdsc.pan_none"), false, s.pan ? T.t1 : T.red)}
          {isPay ? cell(t("tdsc.d_gross"), n(amt + (Number(s.amount) || 0))) : cell(t("tdsc.s_to_contractor"), n(amt - (Number(s.amount) || 0)))}
        </div>
        <div style={{ fontSize: 11.5, marginTop: 6, fontWeight: 600, color: s.deposited ? T.grn : T.amb }}>
          {s.deposited ? (s.cin ? t("tdsc.d_deposited_cin", { cin: s.cin }) : t("tdsc.d_deposited")) : t("tdsc.d_open")}
        </div>
      </div>
    </div>
  );
}

// ── Delete ka asar — "saath me hatega" / "rahega, bas link khulega" ──
function DeleteImpact({ imp }) {
  const amt = (a) => (a ? " — ₹" + Number(a).toLocaleString("en-IN", { maximumFractionDigits: 0 }) : "");
  const line = (x) => t("txn_impact." + x.key, { n: x.count, amt: amt(x.amount), name: x.name || "" });
  const box = (head, list, color, bg) => list.length > 0 && (
    <div style={{ marginTop: 8, background: bg, borderRadius: 7, padding: "7px 10px" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: ".3px", marginBottom: 3 }}>{head}</div>
      {list.map((x) => <div key={x.key} style={{ fontSize: 12.5, fontWeight: 500, color: "#374151", lineHeight: 1.5 }}>• {line(x)}</div>)}
    </div>
  );
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: "#6B7280" }}>{t("txn_impact.title")}</div>
      {!imp.goes.length && !imp.stays.length
        ? <div style={{ fontSize: 12.5, fontWeight: 500, color: "#374151", marginTop: 4 }}>{t("txn_impact.nothing")}</div>
        : <>
            {box(t("txn_impact.goes"), imp.goes, "#B91C1C", "#FEF2F2")}
            {box(t("txn_impact.stays"), imp.stays, "#92400E", "#FFFBEB")}
          </>}
    </div>
  );
}

// ── Bill ka source (7 Dec 2026): photo, GRN, subcon RA bill — GET /finance/transactions/:id/detail ──
// Bill ke byore me poori rakam (fmtN chhota karta hai: 36.0K)
const fmtX = (n) => (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const xHead = { fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 6 };
function PhotoStrip({ urls, testid }) {
  if (!(urls || []).length) return null;
  return (
    <div data-testid={testid} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {urls.map((u, i) => (/\.pdf($|\?)/i.test(u)
        ? <a key={i} href={u} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, color: T.blu, fontWeight: 600, padding: "6px 9px", border: `1px solid ${T.b1}`, borderRadius: 6, textDecoration: "none" }}>📄 {t("transaction_detail.x_file", { n: i + 1 })}</a>
        : <a key={i} href={u} target="_blank" rel="noreferrer" title={t("transaction_detail.photo_proof")}>
            <img src={cld(u, "thumb")} alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 6, border: `1px solid ${T.b1}` }} />
          </a>))}
    </div>
  );
}
function XLines({ rows, testid }) {
  const cols = "1fr 90px 80px 90px";
  return (
    <div data-testid={testid} className="gbf-box" style={{ border: `1px solid ${T.b1}`, borderRadius: 8, overflow: "hidden", background: T.surface }}>
      <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: cols, gap: 5, padding: "6px 10px", background: T.surfaceB, borderBottom: `1px solid ${T.b1}` }}>
        {[t("transaction_detail.x_col_work"), t("transaction_detail.x_col_qty"), t("transaction_detail.x_col_rate"), t("transaction_detail.x_col_amount")].map((h, i) => (
          <span key={i} style={{ fontSize: 9, fontWeight: 700, color: T.t4, textTransform: "uppercase", textAlign: i ? "right" : "left" }}>{h}</span>
        ))}
      </div>
      {rows.map((l, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: cols, gap: 5, padding: "6px 10px", borderBottom: i < rows.length - 1 ? `1px solid ${T.b1}` : "none", fontSize: 11.5, alignItems: "center" }}>
          <span style={{ color: T.t1, fontWeight: 500 }}>{l.description || "—"}</span>
          <span style={{ color: T.t2, textAlign: "right" }}>{l.qty != null ? `${Number(l.qty).toLocaleString("en-IN", { maximumFractionDigits: 3 })} ${l.unit || ""}` : "—"}</span>
          <span style={{ color: T.t2, textAlign: "right" }}>{l.rate != null ? "₹" + fmtX(l.rate) : "—"}</span>
          <span style={{ color: T.t1, fontWeight: 700, textAlign: "right" }}>{l.amount != null ? "₹" + fmtX(l.amount) : "—"}</span>
        </div>
      ))}
    </div>
  );
}
function BillSource({ d }) {
  const g = d.grn, b = d.subcon_bill;
  if (!(d.photos || []).length && !g && !b) return null;
  return (<>
    {(d.photos || []).length > 0 && (
      <div style={{ marginBottom: 14 }}>
        <div style={xHead}>{t("transaction_detail.x_photos", { n: d.photos.length })}</div>
        <PhotoStrip urls={d.photos} testid="txn-photos" />
      </div>
    )}
    {g && (
      <div data-testid="txn-grn" style={{ marginBottom: 14, padding: "10px 12px", border: `1px solid ${T.b1}`, borderRadius: 8, background: T.surfaceB }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", marginBottom: 6 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{t("transaction_detail.x_grn", { no: g.grn_number || "#" + g.id })}</span>
          <span style={{ fontSize: 11, color: T.t3 }}>{g.received_date || ""}</span>
        </div>
        {g.cancelled && <div style={{ fontSize: 11, fontWeight: 700, color: T.red, marginBottom: 6 }}>{t("transaction_detail.x_grn_cancelled")}</div>}
        <div style={{ fontSize: 11, color: T.t3, marginBottom: 8 }}>
          {[g.challan_no && t("transaction_detail.x_challan", { no: g.challan_no }), g.vehicle_no && t("transaction_detail.x_vehicle", { no: g.vehicle_no })].filter(Boolean).join(" · ")}
        </div>
        {(g.lines || []).length > 0 && <XLines rows={g.lines} testid="txn-grn-lines" />}
        {(g.photos || []).length > 0 && <div style={{ marginTop: 8 }}><PhotoStrip urls={g.photos} testid="txn-grn-photos" /></div>}
      </div>
    )}
    {b && (
      <div data-testid="txn-subcon-bill" style={{ marginBottom: 14, padding: "10px 12px", border: `1px solid ${T.b1}`, borderRadius: 8, background: T.surfaceB }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", marginBottom: 8 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: T.t1 }}>{t("transaction_detail.x_subcon_bill", { no: b.bill_no || "#" + b.id })}</span>
          <span style={{ fontSize: 11, color: T.t3 }}>{[b.bill_date, b.status].filter(Boolean).join(" · ")}</span>
        </div>
        {(b.lines || []).length > 0 && <XLines rows={b.lines} testid="txn-subcon-lines" />}
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "3px 10px", marginTop: 8, fontSize: 11.5 }}>
          {[["g", t("transaction_detail.x_gross"), b.gross, ""], ["r", t("transaction_detail.x_retention"), b.retention, "−"], ["d", t("transaction_detail.x_tds"), b.tds, "−"],
            ["m", t("transaction_detail.x_material"), b.material, "−"], ["o", t("transaction_detail.x_other") + (b.other_note ? " (" + b.other_note + ")" : ""), b.other, "−"]]
            .filter(([k, , v]) => k === "g" || Number(v) > 0)
            .map(([k, label, v, sg]) => (<FragmentRow key={k} label={label} value={sg + "₹" + fmtX(v)} />))}
          <span style={{ fontWeight: 800, color: T.t1, borderTop: `1px solid ${T.b1}`, paddingTop: 4 }}>{t("transaction_detail.x_net")}</span>
          <span style={{ fontWeight: 800, color: T.t1, textAlign: "right", borderTop: `1px solid ${T.b1}`, paddingTop: 4 }}>₹{fmtX(b.net)}</span>
        </div>
        {b.remark && <div style={{ fontSize: 11, color: T.t3, fontStyle: "italic", marginTop: 6 }}>"{b.remark}"</div>}
      </div>
    )}
  </>);
}
function FragmentRow({ label, value }) {
  return (<><span style={{ color: T.t3 }}>{label}</span><span style={{ color: T.t2, textAlign: "right" }}>{value}</span></>);
}

// Client invoice (customer_invoices) ki row — asli invoice ka poora byora (7 Dec 2026). Baaki sab purana drawer.
export default function TransactionDetailDrawer(props) {
  const { txn } = props;
  // Finance ki row camelCase (sourceKind / refId); project ke Party tab ki row seedhi API wali (source_kind / ref_id).
  const kind = txn ? (txn.sourceKind || txn.source_kind) : null;
  // Invoice ki row → wahi invoice. Estimate se seedha liya payment ("pay_…", Finance ki entry nahi —
  // purane drawer me uska Edit / Delete server par girta) → uski invoice; payment usi me likha dikhta hai.
  const isInv = kind === "customer_invoice";
  const invId = isInv ? (txn.refId || txn.ref_id) : kind === "customer_payment" ? (txn.invoiceId || txn.invoice_id) : null;
  if (invId) {
    const asInv = { ...txn, sourceKind: "customer_invoice", refId: invId, ref_id: invId };
    return <CustomerInvoiceDrawer invoiceId={invId} onClose={props.onClose}
      onDownload={props.onDownloadInvoice ? () => props.onDownloadInvoice(asInv) : null}
      onShare={isInv && props.onShareInvoice ? () => props.onShareInvoice(txn) : null} />;
  }
  return <TxnDetailDrawer {...props} />;
}

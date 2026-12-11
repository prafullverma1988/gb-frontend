import React, { useState, useEffect, useMemo, useCallback } from "react";
import PickSelect from "../../components/PickSelect";
import api from "../../config/api";
import { CreateTransactionModal } from "../FinanceModule";
import TransactionDetailDrawer from "../../components/TransactionDetailDrawer";
import { T, fmt, fmtN } from "../shared/tokens";
import { Pill, Panel, PHead, THead, AddBtn, SecBtn } from "../shared/ui";
import { t } from "../../i18n";

import { companyName } from "../../utils/companyName";
import { txnIsCleared, partyRowSign, isWalletCashPurchase, isWalletMaterialBuy, balanceLabel, isVendorType, round2 } from "../../utils/moneyRules";
import { loadPartyCategories, partyCategoryKeys, catLabel } from "../../utils/partyCategories";
import { can, canAny } from "../../utils/perms";

// Roles & Access (5 Oct 2026) — server (/finance/parties) party banana
// "Party" YA Finance YA Library row ke CREATE se maanta hai; ledger PDF = Party
// YA Finance ka EXPORT; Receipt / Payment / Bill paise ka kaam = Finance CREATE.
const PARTY_ROWS = ["Party", "Finance", "Library"];

// Neeche ledger ke loop me `t` transaction ka naam hai, jo i18n ke t() ko
// chhupa deta hai — isliye ye label bahar se.
const paidSameTimeLabel = (name) => t("finance.paid_same_time_from_wallet", { name: name || "" });

// balLabel ek CODE hai ("To Pay" | "To Receive" | "Advance Paid" | "Advance Received"
// | "Settled" — utils/moneyRules.balanceLabel); screen par label t() se (FIN-31).
const balLabelText = (l) => (l === "To Pay" ? t("finance.to_pay") : l === "To Receive" ? t("finance.to_receive")
  : l === "Advance Paid" ? t("finance.advance_paid") : l === "Advance Received" ? t("finance.advance_received") : t("finance.settled"));

function AddPartyModal({ open, onClose, onSaved }) {
  // Sirf name + type compulsory; baki sabhi optional. Backend
  // /finance/parties POST handles full payload (phone, email, gstin,
  // pan, address, city, bank fields, opening_balance, credit_days).
  const blank = {
    name: "", type: "Supplier",
    phone: "", email: "", gstin: "", pan: "",
    address: "", city: "",
    bank_name: "", bank_account: "", ifsc: "",
    opening_balance: "", credit_days: "",
  };
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [showOptional, setShowOptional] = useState(false);

  useEffect(() => {
    if (open) { setForm(blank); setErr(""); setSaving(false); setShowOptional(false); }
  }, [open]);

  if (!open) return null;

  const set = (k) => (e) => setForm(p => ({...p, [k]: e.target.value}));

  const submit = async () => {
    if (!form.name.trim()) { setErr(t("party.party_name_zaroori_hai")); return; }
    setSaving(true); setErr("");
    try {
      const payload = {
        name: form.name.trim(),
        type: form.type,
        // Optional fields — null when blank so backend keeps defaults
        phone:        form.phone.trim()        || null,
        email:        form.email.trim()        || null,
        gstin:        form.gstin.trim()        || null,
        pan:          form.pan.trim()          || null,
        address:      form.address.trim()      || null,
        city:         form.city.trim()         || null,
        bank_name:    form.bank_name.trim()    || null,
        bank_account: form.bank_account.trim() || null,
        ifsc:         form.ifsc.trim()         || null,
        opening_balance: form.opening_balance ? parseFloat(form.opening_balance) : 0,
        credit_days:     form.credit_days     ? parseInt(form.credit_days)       : 7,
      };
      let r = await api.post("/finance/parties", payload);
      // Same-name party is blocked by default (one person = one party, extra
      // roles go on the roles field). If it's genuinely a different person who
      // happens to share the name, the user can confirm and force it.
      if (r?.code === "duplicate_party") {
        const ok = window.confirm(t("party.message_kya_yeh_alag_insaan_firm", { message: r.message }));
        if (!ok) { setErr(r.message); setSaving(false); return; }
        r = await api.post("/finance/parties", { ...payload, force: true });
      }
      if (!r?.success) { setErr(r?.message || "Save failed"); setSaving(false); return; }
      onSaved && onSaved();
      onClose();
    } catch (e) { setErr(e?.message || "Save failed"); setSaving(false); }
  };

  const lbl = (txt) => (
    <label style={{fontSize:10.5, fontWeight:600, color:T.t4, textTransform:"uppercase", letterSpacing:.4, display:"block", marginBottom:4}}>{txt}</label>
  );
  const ip = {width:"100%", padding:"8px 10px", borderRadius:7, border:`1.5px solid ${T.b1}`, fontSize:12.5, outline:"none", boxSizing:"border-box", fontFamily:"inherit"};

  return (
    <div 
      style={{position:"fixed", inset:0, background:"rgba(15,23,42,0.5)", zIndex:300,
        display:"flex", alignItems:"center", justifyContent:"center", padding:14}}>
      <div onClick={e=>e.stopPropagation()}
        style={{background:T.surface, borderRadius:12, padding:"18px 20px", width:560, maxWidth:"96vw",
          maxHeight:"90vh", overflowY:"auto",
          boxShadow:"0 12px 40px rgba(0,0,0,0.25)", borderTop:`4px solid ${T.blu}`}}>
        <div style={{display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14}}>
          <div>
            <div style={{fontSize:15, fontWeight:700, color:T.t1}}>{t("finance.add_new_party")}</div>
            <div style={{fontSize:11, color:T.t4, marginTop:2}}>{t("party.sirf_name_type_compulsory_baki_sab")}</div>
          </div>
          <button onClick={onClose} style={{background:"none", border:"none", cursor:"pointer", fontSize:20, color:T.t4, lineHeight:1}}>×</button>
        </div>

        {/* Required basics */}
        <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:12}}>
          <div>
            {lbl("Party Name *")}
            <input value={form.name} onChange={set("name")} placeholder={t("party.e_g_abhay_traders")} autoFocus style={ip}/>
          </div>
          <div>
            {lbl("Type *")}
            <PickSelect value={form.type} onChange={set("type")} style={{...ip, background:T.surface}}>
              {["Client","Supplier","Material Supplier","Sub-Con","Labour Vendor","Other Vendor"].map(t =>
                <option key={t} value={t}>{t}</option>)}
            </PickSelect>
          </div>
        </div>

        {/* Toggle optional sections */}
        <button onClick={()=>setShowOptional(s=>!s)}
          style={{width:"100%", padding:"7px 10px", marginBottom:12, borderRadius:7, border:`1px dashed ${T.b1}`, background:T.surfaceB, color:T.blu, fontSize:11.5, fontWeight:600, cursor:"pointer", fontFamily:"inherit"}}>
          {showOptional ? t("party.hide_optional_details") : t("party.add_optional_details_contact_gst_bank")}
        </button>

        {showOptional && (
          <>
            <div style={{fontSize:10.5, fontWeight:700, color:T.t3, textTransform:"uppercase", letterSpacing:.5, marginBottom:6}}>{t("party.contact_tax")}</div>
            <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:8}}>
              <div>{lbl("Phone")}<input value={form.phone} onChange={set("phone")} placeholder={t("payroll.10_digit")} style={ip}/></div>
              <div>{lbl("Email")}<input value={form.email} onChange={set("email")} placeholder="optional" style={ip}/></div>
              <div>{lbl("GSTIN")}<input value={form.gstin} onChange={set("gstin")} placeholder={t("party.15_char_gstin")} style={ip}/></div>
              <div>{lbl("PAN")}<input value={form.pan} onChange={set("pan")} placeholder="optional" style={ip}/></div>
            </div>
            <div style={{display:"grid", gridTemplateColumns:"2fr 1fr", gap:10, marginBottom:14}}>
              <div>{lbl("Address")}<input value={form.address} onChange={set("address")} placeholder={t("party.street_locality")} style={ip}/></div>
              <div>{lbl("City")}<input value={form.city} onChange={set("city")} placeholder="optional" style={ip}/></div>
            </div>

            <div style={{fontSize:10.5, fontWeight:700, color:T.t3, textTransform:"uppercase", letterSpacing:.5, marginBottom:6}}>{t("party.bank_optional")}</div>
            <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10, marginBottom:14}}>
              <div>{lbl("Bank Name")}<input value={form.bank_name} onChange={set("bank_name")} placeholder={t("party.e_g_hdfc")} style={ip}/></div>
              <div>{lbl("Account No.")}<input value={form.bank_account} onChange={set("bank_account")} placeholder="account" style={ip}/></div>
              <div>{lbl("IFSC")}<input value={form.ifsc} onChange={set("ifsc")} placeholder={t("party.branch_ifsc")} style={ip}/></div>
            </div>

            <div style={{fontSize:10.5, fontWeight:700, color:T.t3, textTransform:"uppercase", letterSpacing:.5, marginBottom:6}}>{t("party.finance_optional")}</div>
            <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:12}}>
              <div>
                {lbl("Opening Balance (₹)")}
                <input type="number" value={form.opening_balance} onChange={set("opening_balance")} placeholder="0" style={ip}/>
                <div style={{fontSize:10, color:T.t4, marginTop:3}}>{t("party.pichla_owed_amount_live_balance")}</div>
              </div>
              <div>
                {lbl("Credit Days")}
                <input type="number" value={form.credit_days} onChange={set("credit_days")} placeholder="7" style={ip}/>
                <div style={{fontSize:10, color:T.t4, marginTop:3}}>{t("party.default_7_din_bill_ka_due")}</div>
              </div>
            </div>
          </>
        )}

        <div style={{fontSize:10.5, color:T.t4, background:T.surfaceB, padding:"7px 10px", borderRadius:6, border:`1px solid ${T.b1}`, marginBottom:12}}>
         {t("party.party_banane_ke_baad_iss_tab")}
        </div>

        {err && <div style={{marginBottom:10, padding:"8px 10px", borderRadius:6, background:T.redL, border:`1px solid ${T.redM}`, color:T.red, fontSize:11.5}}>{err}</div>}

        <div style={{display:"flex", gap:8}}>
          <button onClick={onClose} disabled={saving}
            style={{flex:1, padding:"9px", border:`1px solid ${T.b2}`, borderRadius:7, background:T.surface, color:T.t3, fontSize:12.5, fontWeight:600, cursor:"pointer", fontFamily:"inherit"}}>{t("common.cancel")}</button>
          <button onClick={submit} disabled={saving}
            style={{flex:2, padding:"9px", border:"none", borderRadius:7, background:T.blu, color:"#fff", fontSize:12.5, fontWeight:700, cursor:saving?"wait":"pointer", fontFamily:"inherit", opacity:saving?0.7:1}}>
            {saving ? t("common.saving") : t("master_library.add_party")}
          </button>
        </div>
      </div>
    </div>
  );
}

function TabParty({ projectId, projectName }) {
  // ── Live data: parties + this-project's transactions ─────────
  // Party tab on a project detail page shows only parties that have
  // activity (any txn) on this project. Balance + ledger entries are
  // computed from project-scoped transactions, not the party's
  // company-wide balance.
  const [selP, setSelP] = useState(null);
  const [allParties, setAllParties] = useState([]);
  const [projTxns, setProjTxns] = useState([]);
  // Is project ki client invoice + Estimate se seedha liya payment (party_id ke saath) —
  // GET /finance/projects/:id/invoice-rows. Finance ki entries me ye hoti hi nahi, isliye
  // pehle client ka project-khaata sirf receipt dikhata tha ("Advance Received").
  const [projDocs, setProjDocs] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [loading, setLoading] = useState(true);
  // Two distinct modals:
  //  - txnModal {type, partyName}  → full CreateTransactionModal with
  //                                  party + project locked
  //  - showAddParty (bool)         → inline AddPartyModal
  const [txnModal, setTxnModal] = useState(null);
  // Ledger row par click — wahi detail drawer jo Finance module me hai.
  const [selTxn, setSelTxn] = useState(null);
  const [showAddParty, setShowAddParty] = useState(false);
  // Party list ki khoj aur tarteeb. Default A-Z — list dhoondhne ke liye
  // hai, isliye naam se lagana sabse aasan hai; "₹" par balance-wali
  // purani tarteeb (sabse zyada bakaya pehle) ek click door hai.
  const [pSearch, setPSearch] = useState("");
  const [pSort,   setPSort]   = useState("az");   // "az" | "bal"
  const typeS = {
    "Client":{c:T.grn,bg:T.grnL},
    "client":{c:T.grn,bg:T.grnL},
    "Material Supplier":{c:T.blu,bg:T.bluL},
    "Supplier":{c:T.blu,bg:T.bluL},
    "supplier":{c:T.blu,bg:T.bluL},
    "Sub-Contractor":{c:T.slt,bg:T.sltL},
    "Sub-Con":{c:T.slt,bg:T.sltL},
    "Subcon":{c:T.slt,bg:T.sltL},
    "subcon":{c:T.slt,bg:T.sltL},
    "Labour Vendor":{c:T.pur,bg:T.purL},
    "staff":{c:T.amb,bg:T.ambL},
  };

  const reload = useCallback(() => {
    if (!projectId) return;
    setLoading(true);
    Promise.all([
      api.get("/finance/parties"),
      api.get("/finance/transactions?project_id=" + projectId + "&limit=2000"),
      api.get("/finance/accounts"),
      api.get("/projects"),
      api.get("/finance/projects/" + projectId + "/invoice-rows"),
    ]).then(([pRes, tRes, aRes, prRes, dRes]) => {
      setProjDocs(dRes?.success && Array.isArray(dRes.data) ? dRes.data : []);
      if (pRes?.success && Array.isArray(pRes.data)) setAllParties(pRes.data);
      if (tRes?.success && Array.isArray(tRes.data)) setProjTxns(tRes.data);
      if (aRes?.success && Array.isArray(aRes.data)) setAccounts(aRes.data);
      if (prRes?.success && Array.isArray(prRes.data)) setProjectsList(prRes.data.map(p=>p.name));
    }).catch(()=>{}).finally(()=>setLoading(false));
  }, [projectId]);

  useEffect(() => { reload(); }, [reload]);

  // Party ka naam ke neeche type = company ki Party Category (Library → Party
  // Category — badla hua naam / apni category). List na aaye to purana type.
  const [pCats, setPCats] = useState([]);
  useEffect(() => {
    let alive = true;
    loadPartyCategories().then(r => { if (alive && r.ok) setPCats(r.list); });
    return () => { alive = false; };
  }, []);

  // FIN-21: party ka bakaya WAHI niyam jo Finance ka party card, uska ledger aur
  // bot lagate hain — har row ka sign party ki nazar se (utils/moneyRules
  // partyRowSign = backend GET /finance/parties/:id/ledger ka ledger_sign):
  //   +1 = party hum par aur udhaar hui (DR), −1 = hum party ko aur dene wale (CR)
  // Balance = Σ sign·rakam (>0 party hume degi, <0 hum party ko denge), label
  // balanceLabel se. Pehle yahan apna isVendorType (vendor|supplier|sub-con|staff)
  // tha aur har "non-vendor" party ki bill ko "unhe hume dena" maan leta tha —
  // 'other' / 'client' type ki material bill ulti (Hitech Solution: "To Receive
  // ₹4,30,300" jabki hum ₹3,78,300 dene wale), staff "To Pay" jabki Finance me
  // "Advance Received".

  // Per-party project-scoped data
  const partyRows = useMemo(() => {
    return allParties.map(p => {
      // A staff is a party to this project through their WALLET too: money they
      // paid out for it (paid_via_staff_id) belongs on their ledger, exactly as
      // the company-level party account already does. Without this a staff who
      // bought material for the project never appears here at all.
      const myTxns = projTxns.filter(t =>
        Number(t.party_id) === Number(p.id) ||
        (p.is_staff === 1 && Number(t.paid_via_staff_id) === Number(p.id) && Number(t.party_id) !== Number(p.id)))
        .concat(projDocs.filter(d => Number(d.party_id) === Number(p.id)));
      if (myTxns.length === 0) return null; // skip parties with no activity on this project
      // Type ka fallback Finance ke party card (mapParty) jaisa — label wahan se mile
      const pType = p.type || p.party_type || p.category || "Other Vendor";
      const isVendor = isVendorType(pType);
      // Sort chronologically OLDEST first so running balance accumulates
      // naturally top-down (proper ledger view).
      const sortedTxns = [...myTxns].sort((a,b) => {
        const da = a.date ? new Date(a.date).getTime() : 0;
        const db = b.date ? new Date(b.date).getTime() : 0;
        if (da !== db) return da - db;
        // Ek hi din: Finance ki entry id se; invoice / seedha payment ("inv_5", "pay_3") unke
        // baad — backend ledgerRowOrder jaisa. ("inv_5" − 3 = NaN, isliye seedha ghatana nahi.)
        const na = /^\d+$/.test(String(a.id)), nb = /^\d+$/.test(String(b.id));
        if (na && nb) return Number(a.id) - Number(b.id);
        if (na !== nb) return na ? -1 : 1;
        return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
      });
      // Signed running balance (backend convention): >0 = party hume degi (Dr),
      // <0 = hum party ko denge (Cr). Project-scoped ledger 0 se shuru hota hai.
      let running = 0;
      const txnRows = [];
      for (const t of sortedTxns) {
        // Rejected / pending / cancelled row balance me nahi ginti — wahi
        // niyam jo utils/partyBalance aur party-ledger endpoint chalate hain.
        if (!txnIsCleared(t)) continue;
        const amt = parseFloat(t.amount) || 0;
        const type = t.type || "";
        // Staff ke wallet se gaya paisa (kisi ko bhi, khud ko bhi) −1; baaki
        // type ke hisaab se — partyRowSign dekho.
        // Vendor se wallet par usi waqt kharida: pehle bill (CR), phir usi
        // rakam ki payment (DR) — jod 0, khaata settled. DB me ek hi row hai.
        const cashBuy = p.is_staff !== 1 && isWalletCashPurchase(t);
        const sgn = cashBuy ? -1 : partyRowSign(t, p);
        running = round2(running + sgn * amt);
        txnRows.push({
          id: t.id,
          // Poori raw txn — isi se wahi detail drawer khulta hai jo Finance
          // module me khulta hai (line items, edit, delete, download).
          raw: t,
          date: t.date ? new Date(t.date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}) : "",
          project: t.project_name || "",         // project tag for ledger column
          // Only show the USER-typed note. `description` is auto-generated
          // ("Payment Made — party — project") which would duplicate the
          // Type / Project / (party-already-selected) columns. Empty → "—".
          // Invoice / seedha payment: invoice number hi pehchaan hai (Finance ledger jaisa)
          note: t.source_kind ? [t.invoice_no, (t.note || "").trim()].filter(Boolean).join(" · ") : (t.note || "").trim(),
          // Wallet ke "Material" tab ka kharida → "Material Purchase" (Finance ledger jaisa)
          type: (type === "settle_in" || type === "settle_out") ? "Settlement"
            : (isWalletMaterialBuy(t) ? "material_purchase" : type).replace(/_/g," ").replace(/\b\w/g, c=>c.toUpperCase()),
          amount: amt,
          sgn,                // +1 DR column, −1 CR column, 0 dono "—"
          cr: sgn < 0,
          runBal: running,    // signed: >0 = party hume degi (Dr), <0 = hum denge (Cr)
        });
        if (cashBuy) {
          running = round2(running + amt);
          txnRows.push({
            id: `wp_${t.id}`, raw: t,
            date: t.date ? new Date(t.date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}) : "",
            project: t.project_name || "",
            note: paidSameTimeLabel(t.paid_via_staff_name),
            type: "Party Payment",
            amount: amt, sgn: 1, cr: false, runBal: running,
          });
        }
      }
      const net = running;
      const balance = Math.abs(net);
      const balPositive = net >= 0;   // hara = party par baaki / barabar; laal = hum par
      const balLabel = net === 0 ? "Settled" : balanceLabel(pType, net);
      return {
        id: p.id,
        name: p.name,
        type: p.type || "Other",
        catText: pCats.length ? partyCategoryKeys(p, pCats).map(k => catLabel(k, pCats)).join(" / ") : "",
        isVendor,
        balance, balPositive, balLabel,
        txnRows,   // already chronological — oldest first for ledger
      };
    }).filter(Boolean).sort((a,b)=>b.balance-a.balance);
  }, [allParties, projTxns, projDocs, pCats]);

  // Khoj + tarteeb ke baad jo list screen par dikhti hai.
  const visibleParties = useMemo(() => {
    const q = pSearch.trim().toLowerCase();
    const list = q
      ? partyRows.filter(p => String(p.name||"").toLowerCase().includes(q)
                           || String(p.type||"").toLowerCase().includes(q))
      : partyRows;
    const out = [...list];
    if (pSort === "az") out.sort((a,b) => String(a.name||"").localeCompare(String(b.name||""), "en", { sensitivity:"base" }));
    else                out.sort((a,b) => b.balance - a.balance);
    return out;
  }, [partyRows, pSearch, pSort]);

  // Keep selection in sync when partyRows recompute. Dep on partyRows
  // (not just .length) so the ledger refreshes after a new txn is added
  // to an EXISTING party — otherwise selP.txnRows would stay stale.
  useEffect(() => {
    if (!selP) return;
    const match = partyRows.find(p => p.id === selP.id);
    if (!match) setSelP(null);
    else if (match !== selP) setSelP(match);
  }, [partyRows]);

  // Small HTML-entity escaper for safe template-literal injection
  // (party names, types, descriptions can contain quotes / brackets).
  const escapeHTML = (s) => String(s||"").replace(/[&<>"']/g, c =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  // ── PDF export: open print window with project-party ledger ─────
  // Self-contained — no Reports module dependency. Sender / receiver
  // direction (CR / DR) already computed on selP.txnRows.
  const exportPartyLedgerPDF = (party, project) => {
    if (!party) return;
    const today = new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"});
    // Per-row CR / DR / Running Balance — sign convention matches the UI
    // (FIN-21: backend jaisa — runBal >0 Dr / hara, <0 Cr / laal).
    const rows = party.txnRows.map(t => {
      const balAbs = Math.abs(t.runBal||0);
      const balGood= (t.runBal||0) >= 0;
      const balSfx = (t.runBal||0)===0 ? "" : (t.runBal>0 ? "Dr" : "Cr");
      const proj   = t.project || project || "";
      const hasNote= !!(t.note && t.note.trim());
      return `
      <tr>
        <td>${t.date}</td>
        <td style="color:#6B7280">${escapeHTML(proj) || "—"}</td>
        <td style="${hasNote ? "" : "color:#9CA3AF;font-style:italic"}">${hasNote ? escapeHTML(t.note) : "—"}</td>
        <td><span style="font-size:9.5px;padding:2px 7px;border-radius:10px;background:#F8F9FB;color:#4B5563">${escapeHTML(t.type)}</span></td>
        <td style="text-align:right;font-weight:600;color:${t.sgn<0 ? "#059669" : "#CBD5E1"};font-variant-numeric:tabular-nums">
          ${t.sgn<0 ? `₹${(t.amount||0).toLocaleString("en-IN")}` : "—"}
        </td>
        <td style="text-align:right;font-weight:600;color:${t.sgn>0 ? "#DC2626" : "#CBD5E1"};font-variant-numeric:tabular-nums">
          ${t.sgn>0 ? `₹${(t.amount||0).toLocaleString("en-IN")}` : "—"}
        </td>
        <td style="text-align:right;font-weight:700;color:${balAbs===0?"#9CA3AF":(balGood?"#059669":"#DC2626")};font-variant-numeric:tabular-nums">
          ${balAbs===0 ? "₹0.00" : `₹${balAbs.toLocaleString("en-IN")} ${balSfx}`}
        </td>
      </tr>`;
    }).join("");
    const totalCR = party.txnRows.filter(t=>t.sgn<0).reduce((s,t)=>s+(t.amount||0),0);
    const totalDR = party.txnRows.filter(t=>t.sgn>0).reduce((s,t)=>s+(t.amount||0),0);
    const lastBal = party.txnRows.length ? (party.txnRows[party.txnRows.length-1].runBal||0) : 0;
    const closeAbs= Math.abs(lastBal);
    const closeGood= lastBal >= 0;
    const closeSfx = lastBal===0 ? "" : (lastBal>0 ? "Dr" : "Cr");
    const w = window.open("", "_blank");
    if (!w) { window.alert(t("party.print_window_blocked_allow_pop_ups")); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"/>
      <title>${escapeHTML(party.name)} — ${escapeHTML(project||t("common.project"))}</title>
      <style>
        body{font-family:'Segoe UI',system-ui,sans-serif;color:#111827;margin:24px;font-size:13px}
        h1{font-size:18px;margin:0 0 4px}
        .sub{font-size:11px;color:#6B7280;margin-bottom:16px}
        .meta{display:flex;gap:24px;margin-bottom:14px;padding:10px 14px;background:#F8F9FB;border-radius:6px;border:1px solid #E5E7EB}
        .meta div{display:flex;gap:5px;align-items:center}
        .meta .l{font-size:10.5px;color:#6B7280;text-transform:uppercase;letter-spacing:.3px}
        .meta .v{font-size:12.5px;font-weight:600}
        table{width:100%;border-collapse:collapse;font-size:11.5px}
        th{background:#F8F9FB;color:#374151;font-weight:600;text-align:left;padding:8px 10px;border-bottom:2px solid #E5E7EB;font-size:10.5px;text-transform:uppercase;letter-spacing:.3px}
        td{padding:8px 10px;border-bottom:1px solid #F3F4F6}
        tr:last-child td{border-bottom:none}
        .totals{margin-top:14px;display:flex;justify-content:flex-end;gap:30px;font-size:11.5px;padding:10px 14px;background:#F8F9FB;border-radius:6px;border:1px solid #E5E7EB}
        .totals .cr{color:#059669;font-weight:700}
        .totals .dr{color:#DC2626;font-weight:700}
        .totals .net{color:${party.balPositive?"#059669":"#DC2626"};font-weight:800}
        .footer{margin-top:24px;font-size:10px;color:#9CA3AF;text-align:center}
        @media print { body{margin:12mm} }
      </style></head><body>
        <h1>${escapeHTML(party.name)}</h1>
        <div class="sub">${escapeHTML(t("party.pdf_sub", { project: project||t("common.project"), date: today }))}</div>
        <div class="meta">
          <div><span class="l">${t("common.type")}:</span> <span class="v">${escapeHTML(party.type)}</span></div>
          <div><span class="l">${t("common.status")}:</span> <span class="v">${escapeHTML(balLabelText(party.balLabel))}</span></div>
          <div><span class="l">${t("common.balance")}:</span> <span class="v" style="color:${party.balPositive?"#059669":"#DC2626"}">₹${(party.balance||0).toLocaleString("en-IN")}</span></div>
          <div><span class="l">${t("reports.entries")}:</span> <span class="v">${party.txnRows.length}</span></div>
        </div>
        <table>
          <tr>
            <th style="width:70px">${t("common.date")}</th>
            <th style="width:110px">${t("common.project")}</th>
            <th>${t("common.note")}</th>
            <th style="width:100px">${t("common.type")}</th>
            <th style="text-align:right;width:85px">CR ₹</th>
            <th style="text-align:right;width:85px">DR ₹</th>
            <th style="text-align:right;width:115px">${t("common.balance")}</th>
          </tr>
          ${party.txnRows.length ? `<tr style="background:#F8F9FB"><td colspan="6" style="font-style:italic;color:#6B7280">${t("common.opening_balance")}</td><td style="text-align:right;font-weight:600;color:#6B7280">₹0.00</td></tr>` : ""}
          ${rows || `<tr><td colspan="7" style="text-align:center;padding:30px;color:#9CA3AF">${t("party.no_transactions_on_this_project")}</td></tr>`}
          ${party.txnRows.length ? `<tr style="background:#F8F9FB;border-top:2px solid #D1D5DB">
            <td colspan="4" style="font-weight:700;text-transform:uppercase;letter-spacing:.3px;font-size:10.5px">${t("finance.closing_balance")}</td>
            <td style="text-align:right;font-weight:700;color:#059669">₹${totalCR.toLocaleString("en-IN")}</td>
            <td style="text-align:right;font-weight:700;color:#DC2626">₹${totalDR.toLocaleString("en-IN")}</td>
            <td style="text-align:right;font-weight:800;color:${closeAbs===0?"#9CA3AF":(closeGood?"#059669":"#DC2626")}">
              ${closeAbs===0 ? "₹0.00" : `₹${closeAbs.toLocaleString("en-IN")} ${closeSfx}`}
            </td>
          </tr>` : ""}
        </table>
        <div class="totals">
          <div>${t("party.pdf_total_credits")}: <span class="cr">₹${totalCR.toLocaleString("en-IN")}</span></div>
          <div>${t("party.pdf_total_debits")}: <span class="dr">₹${totalDR.toLocaleString("en-IN")}</span></div>
          <div>${t("reports.net_balance")}: <span class="net">${party.balPositive?"":"−"}₹${party.balance.toLocaleString("en-IN")} (${escapeHTML(balLabelText(party.balLabel))})</span></div>
        </div>
        <div class="footer">${escapeHTML(t("party.pdf_footer", { company: companyName() }))}</div>
      </body></html>`);
    w.document.close();
    setTimeout(()=>w.print(), 400);
  };

  // Map button kind → the actual transaction "type" string that
  // CreateTransactionModal expects. Vendor / client direction is
  // resolved INSIDE the modal based on the party's library type,
  // so we just need the right top-level type per button kind.
  const txnTypeFor = (kind, party) => {
    const isVendor = String(party?.type||"").toLowerCase();
    const isSupplier = isVendor.includes("supplier") || (isVendor.includes("material") && !isVendor.includes("subcon"));
    const isSubcon = isVendor.includes("subcon") || isVendor.includes("sub-con");
    if (kind === "receipt") return t("common.payment_received");
    if (kind === "payment") return t("common.payment_made");
    // bill kind → choose between Material Purchase Bill / Sub-Con Bill / Sales Invoice
    if (kind === "bill") {
      if (isSubcon) return t("common.sub_con_bill");
      if (isSupplier) return t("common.material_purchase_bill");
      return t("common.sales_invoice");  // client → invoice
    }
    return t("common.payment_made");
  };

  return (
    <div style={{padding:"16px 18px", display:"flex", gap:14, height:"100%"}}>
      {/* + Add Party modal */}
      <AddPartyModal open={showAddParty} onClose={()=>setShowAddParty(false)} onSaved={reload}/>
      {/* Full Create Transaction modal — same one Finance tab uses,
          with party + project pinned to the current context. */}
      {txnModal && (
        <CreateTransactionModal
          type={txnModal.type}
          preParty={txnModal.partyName}
          preProject={projectName}
          lockParty={true}
          lockProject={true}
          onClose={()=>setTxnModal(null)}
          dbParties={allParties}
          dbAccounts={accounts}
          dbProjects={projectsList}
          onSaved={()=>{ setTxnModal(null); reload(); }}
        />
      )}
      <div style={{width:290, flexShrink:0}}>
        <Panel style={{overflow:"hidden"}}>
          <PHead title={`Parties (${partyRows.length})`} action={canAny(PARTY_ROWS,"create")?<AddBtn label={t("master_library.add_party")} onClick={()=>setShowAddParty(true)}/>:null}/>
          {!loading && partyRows.length > 0 && (
            <div style={{display:"flex", gap:6, alignItems:"center", padding:"8px 12px", borderBottom:`1px solid ${T.b1}`, background:T.surfaceB}}>
              <input value={pSearch} onChange={e=>setPSearch(e.target.value)} placeholder={t("party.search_party")}
                style={{flex:1, minWidth:0, padding:"6px 9px", borderRadius:6, border:`1.5px solid ${T.b1}`, fontSize:11.5, color:T.t1, background:T.surface, outline:"none", boxSizing:"border-box", fontFamily:"inherit"}}/>
              {[["az", t("party.sort_a_z")], ["bal", "₹"]].map(([mode, label])=>(
                <button key={mode} onClick={()=>setPSort(mode)}
                  title={mode==="az" ? t("party.sort_a_z") : t("common.balance")}
                  style={{padding:"6px 8px", borderRadius:6, cursor:"pointer", fontSize:10.5, fontWeight:700, flexShrink:0,
                          border:`1.5px solid ${pSort===mode?T.blu:T.b1}`,
                          background:pSort===mode?T.blu:T.surface,
                          color:pSort===mode?"white":T.t3}}>{label}</button>
              ))}
            </div>
          )}
          {loading && (
            <div style={{padding:"30px 16px", textAlign:"center", color:T.t4, fontSize:12}}>{t("party.loading_parties")}</div>
          )}
          {!loading && partyRows.length === 0 && (
            <div style={{padding:"30px 16px", textAlign:"center", color:T.t4, fontSize:12}}>
             {t("party.no_parties_with_activity_on_this")}
              <div style={{fontSize:10.5, marginTop:4}}>{t("party.create_a_transaction_tagged_to_this")}</div>
            </div>
          )}
          {!loading && partyRows.length > 0 && visibleParties.length === 0 && (
            <div style={{padding:"26px 16px", textAlign:"center", color:T.t4, fontSize:12}}>{t("party.no_party_matched")}</div>
          )}
          {visibleParties.map(p=>{
            const ts = typeS[p.type]||{c:T.slt,bg:T.sltL};
            const isS = selP?.id===p.id;
            return (
              <div key={p.id} onClick={()=>setSelP(p)}
                style={{padding:"10px 14px", cursor:"pointer", borderBottom:`1px solid ${T.b1}`, background:isS?T.bluL:"transparent", borderLeft:isS?`3px solid ${T.blu}`:"3px solid transparent", transition:"all .12s"}}
                onMouseEnter={e=>{if(!isS)e.currentTarget.style.background=T.surfaceB;}} onMouseLeave={e=>{if(!isS)e.currentTarget.style.background="transparent";}}>
                <div style={{display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:5}}>
                  <span style={{fontSize:12.5, fontWeight:isS?700:500, color:isS?T.blu:T.t1, flex:1, paddingRight:6, lineHeight:1.3}}>{p.name}</span>
                  <span style={{fontSize:13, fontWeight:700, color:p.balPositive?T.grn:T.red, flexShrink:0, fontVariantNumeric:"tabular-nums"}}>₹{fmt(p.balance)}</span>
                </div>
                <div style={{display:"flex", justifyContent:"space-between", alignItems:"center"}}>
                  <Pill label={p.catText || p.type} c={ts.c} bg={ts.bg}/>
                  <span style={{fontSize:10.5, color:T.t4}}>{balLabelText(p.balLabel)}</span>
                </div>
              </div>
            );
          })}
        </Panel>
      </div>

      <div style={{flex:1}}>
        <Panel style={{height:"100%", overflow:"hidden", display:"flex", flexDirection:"column"}}>
          {selP?(
            <>
              <PHead title={`${selP.name}  ·  ${projectName||t("common.project")}`} action={canAny(["Party","Finance"],"export")?<SecBtn label={t("mom.export_pdf")} onClick={()=>exportPartyLedgerPDF(selP, projectName)}/>:null}/>
              <div style={{padding:"8px 15px", borderBottom:`1px solid ${T.b1}`, background:T.surfaceB, display:"flex", gap:20}}>
                {[[t("common.type"),selP.catText || selP.type],[t("common.balance"),`₹${fmtN(selP.balance)}`],[t("common.status"),balLabelText(selP.balLabel)]].map(([l,v])=>(
                  <div key={l} style={{display:"flex", gap:6, alignItems:"center"}}>
                    <span style={{fontSize:11, color:T.t4}}>{l}:</span>
                    <span style={{fontSize:12.5, fontWeight:600, color:T.t1}}>{v}</span>
                  </div>
                ))}
                <div style={{marginLeft:"auto", fontSize:10.5, color:T.t4, fontStyle:"italic"}}>{t("party.ledger_for_this_project_only_selp", { selP: selP.txnRows.length })}</div>
              </div>
              <div className="gbf-box" style={{flex:1, overflowY:"auto"}}>
                {(() => {
                  // 7-column grid: Date | Project | Note | Type | CR | DR | Balance
                  const COLS = "72px 110px 1fr 105px 92px 92px 118px";
                  return (
                    <>
                      <THead cols={COLS} headers={[t("common.date"),t("common.project"),t("common.note"),t("common.type"),"CR ₹","DR ₹",t("common.balance")]}/>
                      {/* Opening balance row — project-scoped ledger always starts at 0 */}
                      {selP.txnRows.length>0 && (
                        <div style={{display:"grid", gridTemplateColumns:COLS, padding:"7px 15px", borderBottom:`1px solid ${T.b1}`, alignItems:"center", background:T.surfaceB}}>
                          <span style={{fontSize:11, color:T.t4, fontStyle:"italic"}}>—</span>
                          <span style={{fontSize:11, color:T.t4, fontStyle:"italic"}}>—</span>
                          <span style={{fontSize:12, color:T.t3, fontStyle:"italic", fontWeight:500}}>{t("common.opening_balance")}</span>
                          <span style={{fontSize:10.5, color:T.t4, fontStyle:"italic"}}>—</span>
                          <span style={{fontSize:12, color:T.t4, textAlign:"right"}}>—</span>
                          <span style={{fontSize:12, color:T.t4, textAlign:"right"}}>—</span>
                          <span style={{fontSize:12, fontWeight:600, color:T.t4, fontVariantNumeric:"tabular-nums", textAlign:"right"}}>₹0.00</span>
                        </div>
                      )}
                      {selP.txnRows.map((txn,i)=>{
                        // Ledger sign convention (FIN-21, Finance ledger jaisa, har party ke liye):
                        //   runBal > 0 → "Dr" (party hume degi)   → green
                        //   runBal < 0 → "Cr" (hum party ko denge) → red
                        const balAbs = Math.abs(txn.runBal||0);
                        const balGood = (txn.runBal||0) >= 0;
                        const balSfx  = txn.runBal===0 ? "" : (txn.runBal>0 ? "Dr" : "Cr");
                        const proj = txn.project || projectName || "";
                        const hasNote = !!txn.note;
                        return (
                          <div key={i} onClick={()=>txn.raw&&setSelTxn(txn.raw)}
                            style={{display:"grid", gridTemplateColumns:COLS, padding:"9px 15px", borderBottom:`1px solid ${T.b1}`, alignItems:"center", borderLeft:`3px solid ${txn.cr?T.grn:T.red}33`, transition:"background .1s", cursor:txn.raw?"pointer":"default"}} onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                            <span style={{fontSize:11.5, color:T.t4}}>{txn.date}</span>
                            <span style={{fontSize:11.5, color:T.t3, fontWeight:500, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}} title={proj}>{proj || "—"}</span>
                            <span style={{fontSize:12.5, color:hasNote?T.t1:T.t4, fontWeight:hasNote?500:400, fontStyle:hasNote?"normal":"italic", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}} title={txn.note}>
                              {hasNote ? txn.note : "—"}
                            </span>
                            <Pill label={txn.type} c={T.slt} bg={T.sltL}/>
                            <span style={{fontSize:12.5, fontWeight:600, color:txn.sgn<0?T.grn:T.b2, fontVariantNumeric:"tabular-nums", textAlign:"right"}}>
                              {txn.sgn<0 ? `₹${fmtN(txn.amount)}` : "—"}
                            </span>
                            <span style={{fontSize:12.5, fontWeight:600, color:txn.sgn>0?T.red:T.b2, fontVariantNumeric:"tabular-nums", textAlign:"right"}}>
                              {txn.sgn>0 ? `₹${fmtN(txn.amount)}` : "—"}
                            </span>
                            <span style={{fontSize:12.5, fontWeight:700, color:balAbs===0?T.t4:(balGood?T.grn:T.red), fontVariantNumeric:"tabular-nums", textAlign:"right"}}>
                              {balAbs===0 ? "₹0.00" : `₹${fmtN(balAbs)} ${balSfx}`}
                            </span>
                          </div>
                        );
                      })}
                      {/* Closing total row */}
                      {selP.txnRows.length>0 && (()=>{
                        const lastBal = selP.txnRows[selP.txnRows.length-1].runBal||0;
                        const totalCR = selP.txnRows.filter(t=>t.sgn<0).reduce((s,t)=>s+(t.amount||0),0);
                        const totalDR = selP.txnRows.filter(t=>t.sgn>0).reduce((s,t)=>s+(t.amount||0),0);
                        const closeAbs = Math.abs(lastBal);
                        const closeGood = lastBal >= 0;
                        const closeSfx  = lastBal===0 ? "" : (lastBal>0 ? "Dr" : "Cr");
                        return (
                          <div style={{display:"grid", gridTemplateColumns:COLS, padding:"10px 15px", borderTop:`2px solid ${T.b2}`, alignItems:"center", background:T.surfaceB, fontWeight:700}}>
                            <span/>
                            <span/>
                            <span style={{fontSize:12, color:T.t2, fontWeight:700, textTransform:"uppercase", letterSpacing:.3}}>{t("finance.closing_balance")}</span>
                            <span/>
                            <span style={{fontSize:12.5, color:T.grn, fontVariantNumeric:"tabular-nums", textAlign:"right"}}>₹{fmtN(totalCR)}</span>
                            <span style={{fontSize:12.5, color:T.red, fontVariantNumeric:"tabular-nums", textAlign:"right"}}>₹{fmtN(totalDR)}</span>
                            <span style={{fontSize:13, fontWeight:800, color:closeAbs===0?T.t4:(closeGood?T.grn:T.red), fontVariantNumeric:"tabular-nums", textAlign:"right"}}>
                              {closeAbs===0 ? "₹0.00" : `₹${fmtN(closeAbs)} ${closeSfx}`}
                            </span>
                          </div>
                        );
                      })()}
                      {selP.txnRows.length===0&&<div style={{padding:"40px 20px", textAlign:"center", color:T.t4, fontSize:13}}>{t("party.no_transactions_on_this_project")}</div>}
                    </>
                  );
                })()}
              </div>
              {can("Finance","create")&&<div style={{padding:"9px 15px", borderTop:`1px solid ${T.b1}`, display:"flex", gap:8}}>
                <button onClick={()=>setTxnModal({type:txnTypeFor("receipt", selP), partyName:selP.name})}
                  style={{flex:1, padding:"7px", border:`1px solid ${T.grnM}`, borderRadius:6, background:T.grnL, color:T.grn, fontSize:12, fontWeight:600, cursor:"pointer"}}>{t("party.receipt")}</button>
                <button onClick={()=>setTxnModal({type:txnTypeFor("payment", selP), partyName:selP.name})}
                  style={{flex:1, padding:"7px", border:`1px solid ${T.redM}`, borderRadius:6, background:T.redL, color:T.red, fontSize:12, fontWeight:600, cursor:"pointer"}}>{t("party.payment")}</button>
                <button onClick={()=>setTxnModal({type:txnTypeFor("bill", selP), partyName:selP.name})}
                  style={{flex:1, padding:"7px", border:`1px solid ${T.b2}`, borderRadius:6, background:T.surface, color:T.t2, fontSize:12, fontWeight:600, cursor:"pointer"}}>{t("party.bill")}</button>
              </div>}
            </>
          ):(
            <div style={{display:"flex", alignItems:"center", justifyContent:"center", flex:1, color:T.t4, fontSize:13}}>
              {partyRows.length === 0 ? t("party.add_a_party_to_start") : t("party.select_a_party_to_view_its")}
            </div>
          )}
        </Panel>
      </div>

      <TransactionDetailDrawer
        txn={selTxn}
        onClose={()=>setSelTxn(null)}
        onChanged={()=>reload()}
      />
    </div>
  );
}

export default TabParty;

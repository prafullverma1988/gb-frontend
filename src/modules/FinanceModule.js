import { useState, useEffect, useMemo, useRef, useLayoutEffect, Fragment } from "react";
import { MeasureQueue } from "./tabs/BillingV2";
import SearchSelect from "../components/SearchSelect";
import PickSelect from "../components/PickSelect";
import PayWatchHint from "../components/PayWatchHint";
import TransactionDetailDrawer from "../components/TransactionDetailDrawer";
import LibrarySelect from "../components/LibrarySelect";
import GstBillStrip, { gstInit, gstDerive } from "../components/GstBillStrip";
import TdsStrip, { tdsInit, tdsDerive } from "../components/TdsStrip";
import { MAX_ROUND } from "./reports/gstInvoiceMath";
import api from "../config/api";
import apiCache from "../utils/apiCache";
import useDebounce from "../utils/useDebounce";
import { t, Rich } from "../i18n";
import { companyName, companyNameHtml } from "../utils/companyName";
import { downloadLedgerExcel, downloadLedgerPdf, fromScreenRow } from "../utils/partyLedgerDownload";
import { canSeeFinancials, can, canAny, canEntry, currentUser } from "../utils/perms";
import { canApproveAction } from "../utils/approvalAuthority";
import TabAccounts from "./tabs/TabAccounts";
import TabWallet from "./tabs/TabWallet";
import AccountAccessModal from "./tabs/AccountAccessModal";
import { isoDate, todayISO, daysAgoISO } from "../utils/today";
import { cashMoveOf, isTransferIn, round2, partyTypeBucket, PARTY_TYPE_BUCKETS } from "../utils/moneyRules";
import { BackClose } from "../utils/backNav";
import CompanyExpenseModal from "./tabs/CompanyExpenseModal";
import CompanyKharchaModal from "./tabs/CompanyKharchaModal";
import StaffPayModal from "./tabs/StaffPayModal";
import PartyChargeModal from "./tabs/PartyChargeModal";
import LoanRegisterModal from "./tabs/LoanRegisterModal";
import { cld } from "../utils/cloudinary";
import uploadManager from "../utils/uploadManager";
import { slipReadOn, slipReadOff } from "../utils/slipRead";
import { billDetailText } from "../utils/billDetailText";
import { loadPartyCategories, defaultCategories, partyCategoryKeys, catLabel, selectionToPayload } from "../utils/partyCategories";

// Roles & Access (5 Oct 2026) — har button usi tick se chhupta hai jo server
// maangta hai (routes/finance.js): party = Party YA Finance YA Library row;
// ledger PDF/Excel = Party YA Finance ka EXPORT.
const PARTY_ROWS = ["Party", "Finance", "Library"];
const PARTY_EXPORT_ROWS = ["Party", "Finance"];

// A party holds multiple roles: `roles` is the canonical comma list and
// `type` is only the primary one. Matching on `type` alone dropped equipment
// vendors (stored as type "equipment") out of every picker.
const equipHasRole = (p, wanted) => {
  const bag = (String(p.roles || "") + "," + String(p.type || ""))
    .toLowerCase().split(",").map(s => s.trim());
  return wanted.some(w => bag.includes(w));
};

// ── ICON BASE ────────────────────────────────────────────────────────
// Accounts menu ke andar `t` map me shadow hota hai — label yahan se
const accessBtnLabel=()=>t("acctaccess.menu_btn");
const Ic=({d,size=18,color="currentColor",sw=1.8,fill="none",style})=>(
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={style}><path d={d}/></svg>
);
const IcHome  =(p)=><Ic {...p} d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z"/>;
const IcProj  =(p)=><Ic {...p} d="M3 7h18M3 12h18M3 17h18"/>;
const IcFin   =(p)=><Ic {...p} d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>;
const IcDes   =(p)=><Ic {...p} d="M12 19l7-7 3 3-7 7-3-3zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18z"/>;
const IcRep   =(p)=><Ic {...p} d="M9 17v-2m3 2v-4m3 4v-6M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z"/>;
const IcSet   =(p)=><Ic {...p} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0"/>;
const IcWH    =(p)=><Ic {...p} d="M3 21V8l9-5 9 5v13M9 21v-6h6v6"/>;
const IcProc  =(p)=><Ic {...p} d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0"/>;
const IcMenu  =(p)=><Ic {...p} d="M4 6h16M4 12h16M4 18h16"/>;
const IcBell  =(p)=><Ic {...p} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>;
const IcSrch  =(p)=><Ic {...p} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/>;
const IcLoc   =(p)=><Ic {...p} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0"/>;
const IcAdd   =(p)=><Ic {...p} d="M12 5v14M5 12h14"/>;
const IcEye   =(p)=><Ic {...p} d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0"/>;
const IcEyeX  =(p)=><Ic {...p} d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24M1 1l22 22"/>;
const IcTeam  =(p)=><Ic {...p} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75M9 7a4 4 0 100 8 4 4 0 000-8z"/>;
const IcCRM   =(p)=><Ic {...p} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM23 21v-2a3 3 0 00-3-3M16 3.13a4 4 0 010 7.75"/>;
const IcMOM   =(p)=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>;
const IcPay   =(p)=><Ic {...p} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>;
const IcLib   =(p)=><Ic {...p} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>;
const IcX     =(p)=><Ic {...p} d="M18 6L6 18M6 6l12 12"/>;
const IcCopy  =(p)=><Ic {...p} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>;
const IcChk   =(p)=><Ic {...p} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>;
const IcDown  =(p)=><Ic {...p} d="M6 9l6 6 6-6"/>;
const IcBank  =(p)=><Ic {...p} d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 10v11M12 10v11M16 10v11"/>;
const IcWallet=(p)=><Ic {...p} d="M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 13a1 1 0 100 2 1 1 0 000-2zM2 9h20"/>;
const IcArrow =(p)=><Ic {...p} d="M5 12h14M12 5l7 7-7 7"/>;
const IcBack  =(p)=><Ic {...p} d="M19 12H5M12 19l-7-7 7-7"/>;
const IcFilter=(p)=><Ic {...p} d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>;
const IcUB    =(p)=><Ic {...p} d="M9 14l2 2 4-4M7 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V8l-5-5H7zM15 3v5h5"/>;
const IcGrid  =(p)=><Ic {...p} d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>;
const IcListV =(p)=><Ic {...p} d="M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01"/>;
const IcPulse =(p)=><Ic {...p} d="M22 12h-4l-3 9L9 3l-3 9H2"/>;
const IcClip  =(p)=><Ic {...p} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>;
const IcTrendUp  =(p)=><Ic {...p} d="M23 6l-9.5 9.5-5-5L1 18M17 6h6v6"/>;
const IcTrendDn  =(p)=><Ic {...p} d="M23 18l-9.5-9.5-5 5L1 6M17 18h6v-6"/>;
const IcRecv     =(p)=><Ic {...p} d="M12 2v10m0 0l-3-3m3 3l3-3M3 17a9 9 0 0018 0"/>;
const IcSend     =(p)=><Ic {...p} d="M12 22V12m0 0l-3 3m3-3l3 3M21 7a9 9 0 00-18 0"/>;
const IcFileInv  =(p)=><Ic {...p} d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8"/>;
const IcCalDue   =(p)=><Ic {...p} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>;
const IcThumbUp  =(p)=><Ic {...p} d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3zM7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3"/>;
const IcBillDue  =(p)=><Ic {...p} d="M9 14l2 2 4-4M7 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V8l-5-5H7zM15 3v5h5"/>;
const IcOverdue  =(p)=><Ic {...p} d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/>;
const IcClock7   =(p)=><Ic {...p} d="M12 2a10 10 0 100 20A10 10 0 0012 2zM12 6v6l4 2"/>;
const IcEdit     =(p)=><Ic {...p} d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>;
const IcPendClk  =(p)=><Ic {...p} d="M22 12h-4l-3 3-4-6-3 3H2M12 2a10 10 0 100 20A10 10 0 0012 2"/>;
const IcPayOut   =(p)=><Ic {...p} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>;

// ── COLORS ───────────────────────────────────────────────────────────
const C={
  p:"#1565C0",p2:"#1976D2",a:"#FF6F00",a2:"#FFA726",
  sb:"#0D1B2A",sbH:"#1E2E42",
  w:"#FFFFFF",bg:"#F1F4F8",t:"#1A2332",tm:"#4A5568",tl:"#8896A6",b:"#E2E8F0",
  g:"#2E7D32",gl:"#E8F5E9",o:"#E65100",ol:"#FFF3E0",
  r:"#C62828",rl:"#FFEBEE",bl:"#E3F2FD",
  pur:"#6A1B9A",purl:"#F3E5F5",teal:"#00695C",tealL:"#E0F2F1",
  pink:"#AD1457",pinkL:"#FCE4EC",
  ind:"#4B45C4",indL:"#EEF0FB",
};
const fmt=(n)=>n>=10000000?`${(n/10000000).toFixed(1)}Cr`:n>=100000?`${(n/100000).toFixed(1)}L`:`${(n/1000).toFixed(0)}K`;
const fmtN=(n)=>Math.abs(n).toLocaleString("en-IN");
// Signed currency — keeps the minus sign so a negative balance isn't
// shown as a positive number (fmtN strips the sign via Math.abs).
const fmtS=(n)=>`${Number(n)<0?"-₹":"₹"}${fmtN(n)}`;

// ── Party-type classifier ───────────────────────────────────────────
// Single source of truth for "is this party a vendor (we pay them) or a
// client (they pay us)". Earlier this was hardcoded in 3 places with an
// incomplete list — plain "Supplier" and "Labour Vendor" were missing,
// so those parties were misclassified as clients: their purchase bills
// landed in the DR column and the header showed "Advance Received"
// instead of "To Pay". Substring match covers every naming variant.
const isVendorType=(type)=>{
  const t=String(type||"").trim().toLowerCase();
  if(!t) return false;
  if(t==="client"||t==="customer") return false;
  return t.includes("supplier")||t.includes("vendor")
       ||t.includes("labour")||t.includes("labor")
       ||t.includes("contractor")||t.includes("sub-con")||t.includes("subcon");
};
// ── Party-ledger signed delta — MIRRORS backend utils/partyBalance ──────
// Tally convention: DR the party = they owe us more (or we owe them less);
// CR the party = we owe them more. Running balance = Σ(sign·amount) = the
// backend's signed live_balance (>0 = they owe us). Keeps the ledger drawer,
// the party card and the bot in exact agreement.
// emd_forfeit yahan JAAN-BOOJH KAR nahi hai — EMD ka jama hona party ledger
// me likha hi nahi jata, to zabt hone par leg daalne se department ka jhootha
// balance ban jayega (poori wajah utils/partyBalance.js me).
// tds_cut = thekedar ka kata TDS — payment jaisa (8 Dec 2026, backend utils/partyBalance)
const LEDGER_PLUS  = new Set(["sales_invoice","ra_bill","payment","party_payment","settle_out","material_return","contra","tds_cut"]);
const LEDGER_MINUS = new Set(["material_purchase","subcon_expense","site_expense","receipt","settle_in"]);
const ledgerSign = (rawType) => {
  const t = String(rawType||"");
  return LEDGER_PLUS.has(t) ? 1 : LEDGER_MINUS.has(t) ? -1 : 0;
};
// Label from the signed balance — same rule as mapParty / backend balanceLabel.
const balanceLabelOf = (partyType, bal) => isVendorType(partyType)
  ? (bal <= 0 ? "To Pay" : "Advance Paid")
  : (bal >= 0 ? "To Receive" : "Advance Received");
// balType ek CODE hai ("To Pay" / "To Receive" / "Advance Paid" / "Advance Received" /
// "Settled") — rang aur jod usi se; screen par label t() se (FIN-31, TabParty jaisa).
const balTypeText = (b) => (b === "To Pay" ? t("finance.to_pay") : b === "To Receive" ? t("finance.to_receive")
  : b === "Advance Paid" ? t("finance.advance_paid") : b === "Advance Received" ? t("finance.advance_received")
  : b === "Settled" ? t("finance.settled") : (b || ""));
const T={
  bg:"#F4F6F9",surface:"#FFFFFF",surfaceB:"#F8F9FB",
  t1:"#111827",t2:"#374151",t3:"#6B7280",t4:"#9CA3AF",
  b1:"#E5E7EB",b2:"#D1D5DB",
  blu:"#2563EB",bluL:"#EFF6FF",bluM:"#BFDBFE",
  grn:"#059669",grnL:"#ECFDF5",grnM:"#A7F3D0",
  amb:"#D97706",ambL:"#FFFBEB",ambM:"#FDE68A",
  red:"#DC2626",redL:"#FEF2F2",redM:"#FECACA",
  slt:"#64748B",sltL:"#F1F5F9",
  pur:"#7C3AED",purL:"#F5F3FF",
  ind:"#4B45C4",indL:"#EEF0FB",indM:"#C7C9F0",
};

// ── SHARED DOWNLOAD HELPERS ───────────────────────────────────────────
const downloadCSV=(filename,rows)=>{
  const csv=rows.map(r=>r.map(c=>`"${String(c==null?"":c).replace(/"/g,'""')}"`).join(",")).join("\n");
  const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=filename;
  document.body.appendChild(a);a.click();document.body.removeChild(a);URL.revokeObjectURL(url);
};
const printHTML=(title,bodyHTML)=>{
  const w=window.open("","_blank");
  w.document.write(`<html><head><title>${title}</title><style>
    *{font-family:Arial,sans-serif;font-size:12px;margin:0;padding:0}
    body{padding:20px}h2{color:#1565C0;margin-bottom:6px}p{color:#555;margin-bottom:14px}
    table{width:100%;border-collapse:collapse;margin-top:10px}
    th{background:#E3F2FD;color:#1565C0;padding:8px 10px;text-align:left;border:1px solid #BFDBFE;font-size:11px;text-transform:uppercase;letter-spacing:0.4px}
    td{padding:7px 10px;border:1px solid #E5E7EB;vertical-align:top}
    tr:nth-child(even) td{background:#FAFAFA}
    .cr{color:#059669;font-weight:700}.dr{color:#DC2626;font-weight:700}
    .footer{margin-top:16px;font-size:11px;color:#9CA3AF;border-top:1px solid #E5E7EB;padding-top:8px}
    @media print{button{display:none}}
  </style></head><body>${bodyHTML}</body></html>`);
  w.document.close();setTimeout(()=>w.print(),400);
};

// ════════════════════════════════════════════════════════════════
// TRIP BILLING v2 — office screens (7 Oct 2026)
//
// Server: GET /trips/office/*, /trips/:id/detail, /trips/bills*. Trip ka
// "bill_state" server nikalta hai (in_transit · cancelled · rejected ·
// flagged · own · monthly · rate_pending · ready · billed) — screen sirf
// dikhati hai, khud kuch tay nahi karti.
// Finance me sirf bill ka drawer (party ledger ki trip-bill row se). Ye hissa (Tb…) har module me apni alag copy hai — module independence:
// koi shared component nahi. Paisa (amount) jise Finance VIEW nahi usko
// server null bhejta hai — null "—" dikhta hai, ₹0 nahi.
// ════════════════════════════════════════════════════════════════
const TB_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const tbParse = (raw) => {
  if (!raw) return null;
  const s = String(raw);
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T00:00:00" : s.replace(" ", "T"));
  return isNaN(d.getTime()) ? null : d;
};
const tbDate = (raw) => {
  const d = tbParse(raw);
  return d ? d.getDate() + " " + TB_MON[d.getMonth()] + " " + String(d.getFullYear()).slice(2) : (raw ? String(raw).slice(0, 10) : "—");
};
const tbDT = (raw) => {
  const d = tbParse(raw);
  if (!d) return "—";
  let h = d.getHours(); const m = d.getMinutes(); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return tbDate(raw) + ", " + h + ":" + String(m).padStart(2, "0") + " " + ap;
};
const tbYmd = (raw) => { const d = tbParse(raw); return d ? d.toLocaleDateString("en-CA") : ""; };
const tbToday = () => new Date().toLocaleDateString("en-CA");
const tbMoney = (v) => (v == null || v === "" ? "—" : "₹" + (Number(v) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
const tbNum = (v) => (v == null || v === "" ? "—" : (Number(v) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
// Naye endpoint ka jawab { success, data } ya seedha body — dono chalte hain.
const tbBody = (r) => (r && r.success !== false ? (r.data !== undefined ? r.data : r) : null);
const tbEsc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const tbLbl = { fontSize: 10, color: T.t4, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 2 };

function TbPill({ label, c, bg }) {
  return <span style={{ display: "inline-block", background: bg, color: c, fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 20, border: `1px solid ${c}33`, whiteSpace: "nowrap" }}>{label}</span>;
}
// Bill ka haal: unpaid (normal) · partial · paid; due nikal gayi aur paid nahi = laal.
function TbBillStatus({ status, due }) {
  const over = !!due && status !== "paid" && tbYmd(due) !== "" && tbYmd(due) < tbToday();
  const m = status === "paid" ? { l: t("tripbill.bs_paid"), c: T.grn, bg: T.grnL }
    : status === "partial" ? { l: t("tripbill.bs_partial"), c: T.amb, bg: T.ambL }
    : { l: t("tripbill.bs_unpaid"), c: T.slt, bg: T.sltL };
  return (
    <span style={{ display: "inline-flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
      <TbPill label={m.l} c={m.c} bg={m.bg} />
      {over && <TbPill label={t("tripbill.bs_overdue")} c={T.red} bg={T.redL} />}
    </span>
  );
}

const tbBtn = (primary) => ({ padding: "7px 14px", borderRadius: 8, border: primary ? "none" : `1.5px solid ${T.b1}`, background: primary ? T.ind : T.surface,
  color: primary ? "#fff" : T.t2, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" });

// Photo bade size me — kahin bhi click par band.
function TbZoom({ photo, onClose }) {
  if (!photo || !photo.url) return null;
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 10050, background: "rgba(0,0,0,0.85)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 16, cursor: "zoom-out" }}>
      <img src={cld(photo.url, "full")} alt={photo.label || ""} style={{ maxWidth: "96vw", maxHeight: "82vh", objectFit: "contain", borderRadius: 8 }} />
      {photo.label && <div style={{ color: "#fff", fontSize: 12.5, marginTop: 10, fontWeight: 600 }}>{photo.label}</div>}
      <a href={photo.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "#C7D2FE", fontSize: 11.5, marginTop: 6 }}>{t("tripbill.open_original")}</a>
    </div>
  );
}
function TbThumb({ url, label, size = 34, onZoom }) {
  if (!url) return <span style={{ width: size, height: size, borderRadius: 6, border: `1px dashed ${T.b1}`, display: "inline-block" }} />;
  return (
    <img src={cld(url, "thumb")} alt={label || ""} title={label || ""}
      onClick={onZoom ? (e) => { e.stopPropagation(); onZoom({ url, label }); } : undefined}
      style={{ width: size, height: size, objectFit: "cover", borderRadius: 6, border: `1px solid ${T.b1}`, cursor: onZoom ? "zoom-in" : "inherit", display: "block" }} />
  );
}

// Bill ka print — naya window, browser ka print.
function tbPrint(title, body) {
  const w = window.open("", "_blank");
  if (!w) { window.alert(t("tripbill.print_blocked")); return; }
  w.document.write(`<html><head><title>${tbEsc(title)}</title><style>
    *{font-family:Arial,sans-serif;font-size:12px;margin:0;padding:0}
    body{padding:22px;color:#111827}h2{font-size:17px;margin-bottom:4px}p{color:#4B5563;margin-bottom:4px}
    table{width:100%;border-collapse:collapse;margin-top:12px}
    th{background:#EEEDFB;color:#3B369E;padding:7px 9px;text-align:left;border:1px solid #D1D5DB;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px}
    td{padding:6px 9px;border:1px solid #E5E7EB;vertical-align:top}.r{text-align:right}h3{font-size:13px;margin-top:16px}
    .tot td{font-weight:700;background:#F8F9FB}
  </style></head><body>${body}</body></html>`);
  w.document.close();
  setTimeout(() => w.print(), 400);
}

// ── Trip bill ka drawer (Finance → party ledger → "Trip bill" row) ──────
// Daayein se slide hone wala poora bill (GET /trips/bills/:id): bill no, vendor,
// dates, status, Total / Paid / Baaki, project-wise total, bill ki trips (photo
// thumb), note. Neeche "Edit karo" (Finance EDIT) · "Bill hatao" (Finance DELETE) ·
// "Ledger entry". Server ke gate jaisa: payment ho chuki ho to trip badalna aur
// bill hatana band (sirf date / due / note), purana (settlement wala) bill dono band.
// PATCH / DELETE /trips/bills/:id — server ka 409 sandesh waisa hi dikhta hai.
function TbBillDrawer({ id, onClose, onLedgerEntry, onChanged }) {
  const [st, setSt] = useState({ loading: true });
  const [zoom, setZoom] = useState(null);
  const [mode, setMode] = useState("view");          // view | edit | delete
  const [flash, setFlash] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [fDate, setFDate] = useState("");
  const [fDue, setFDue] = useState("");
  const [fNote, setFNote] = useState("");
  const [keep, setKeep] = useState(() => new Set()); // bill ki trips jo rakhni hain (untick = hatao)
  const [add, setAdd] = useState(() => new Set());   // taiyaar trips jo bill me judengi
  const [ready, setReady] = useState(null);          // null | {loading} | {rows} | {err}
  const [reason, setReason] = useState("");
  const canEditBill = canAny("Finance", "edit", { strict: true });
  const canDelBill = canAny("Finance", "delete", { strict: true });

  const load = () => api.get(`/trips/bills/${id}`).then((r) => {
    const d = tbBody(r);
    setSt(d && typeof d === "object" && d.id != null ? { d } : { err: (r && r.message) || t("tripbill.load_fail") });
  }).catch(() => setSt({ err: t("tripbill.load_fail") }));
  useEffect(() => { setSt({ loading: true }); load(); }, [id]);

  const d = st.d;
  const trips = (d && Array.isArray(d.trips)) ? d.trips : [];
  const byProject = (() => {
    if (!d) return [];
    if (Array.isArray(d.by_project) && d.by_project.length) return d.by_project;
    const m = new Map();
    trips.forEach((tr) => {
      const k = tr.project_id == null ? "0" : String(tr.project_id);
      const o = m.get(k) || { project_id: tr.project_id, project_name: tr.project_name || "—", trips: 0, amount: 0 };
      o.trips += 1; o.amount += Number(tr.amount) || 0; m.set(k, o);
    });
    return [...m.values()];
  })();
  const total = d && d.total_amount != null ? Number(d.total_amount) : null;
  const paid = d && d.paid_amount != null ? Number(d.paid_amount) : null;
  const balance = total != null && paid != null ? Math.max(0, total - paid) : null;
  const isOld = !!(d && d.is_old);
  const canTrips = !!d && !isOld && (d.can_change_trips != null ? !!d.can_change_trips : !(paid > 0));
  const lockMsg = isOld ? t("tripbill.ed_old_msg") : (d && !canTrips ? t("tripbill.ed_paid_msg") : "");
  const bn = d ? (d.bill_no || "#" + d.id) : "";

  const loadReady = () => {
    if (!d) return;
    setReady({ loading: true });
    api.get("/trips/bills/ready?vendor_id=" + d.vendor_id).then((r) => {
      const b = tbBody(r);
      setReady(b && Array.isArray(b.ready) ? { rows: b.ready } : { err: (r && r.message) || t("tripbill.load_fail") });
    }).catch(() => setReady({ err: t("tripbill.load_fail") }));
  };
  const startEdit = () => {
    setFDate(tbYmd(d.bill_date)); setFDue(tbYmd(d.due_date)); setFNote(d.note || "");
    setKeep(new Set(trips.map((x) => x.id))); setAdd(new Set()); setReady(null);
    setErr(""); setTried(false); setFlash(""); setMode("edit");
    if (canTrips) loadReady();
  };
  const startDelete = () => { setReason(""); setErr(""); setTried(false); setFlash(""); setMode("delete"); };
  const toggle = (setter, tid) => setter((s) => { const n = new Set(s); if (n.has(tid)) n.delete(tid); else n.add(tid); return n; });

  const readyRows = (ready && ready.rows) || [];
  const keptTrips = trips.filter((x) => keep.has(x.id));
  const addedTrips = readyRows.filter((x) => add.has(x.id));
  const newCount = keptTrips.length + addedTrips.length;
  const newTotal = [...keptTrips, ...addedTrips].reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const tripsChanged = canTrips && (keep.size !== trips.length || add.size > 0);

  const save = async () => {
    setTried(true); setErr("");
    if (!fDate) { setErr(t("tripbill.bf_err_bill_date")); return; }
    if (!fDue) { setErr(t("tripbill.bf_err_due")); return; }
    if (fDue < fDate) { setErr(t("tripbill.bf_err_due_before")); return; }
    if (canTrips && newCount === 0) { setErr(t("tripbill.bf_err_none")); return; }
    const body = { bill_date: fDate, due_date: fDue, note: fNote.trim() };
    if (tripsChanged) body.trip_ids = [...keptTrips, ...addedTrips].map((x) => x.id);
    setBusy(true);
    const r = await api.patch(`/trips/bills/${id}`, body);
    setBusy(false);
    if (!r || r.success === false) { setErr((r && r.message) || t("tripbill.load_fail")); if (tripsChanged) loadReady(); return; }
    const nd = tbBody(r);
    if (nd && nd.id != null && Array.isArray(nd.trips)) setSt({ d: nd }); else await load();
    setMode("view");
    setFlash(t("tripbill.ed_saved", { no: (nd && nd.bill_no) || d.bill_no || "#" + d.id }));
    if (onChanged) onChanged();
  };
  const del = async () => {
    setTried(true); setErr("");
    if (reason.trim().length < 3) { setErr(t("tripbill.ed_reason_min")); return; }
    setBusy(true);
    const r = await api.del(`/trips/bills/${id}`, { reason: reason.trim() });
    setBusy(false);
    if (!r || r.success === false) { setErr((r && r.message) || t("tripbill.load_fail")); return; }
    const b = tbBody(r) || {};
    if (onChanged) onChanged(t("tripbill.ed_deleted", { no: b.bill_no || d.bill_no || "#" + d.id, n: b.trips_freed != null ? b.trips_freed : trips.length }));
    onClose();
  };
  const print = () => {
    if (!d) return;
    const head = `<h2>${tbEsc(bn)} · ${tbEsc(d.vendor_name || "")}</h2>`
      + `<p>${tbEsc(t("tripbill.bd_bill_date"))}: ${tbEsc(tbDate(d.bill_date))} · ${tbEsc(t("tripbill.bd_due_date"))}: ${tbEsc(tbDate(d.due_date))}</p>`
      + `<p>${tbEsc(t("tripbill.bd_total"))}: ${tbEsc(tbMoney(total))} · ${tbEsc(t("tripbill.bd_paid"))}: ${tbEsc(tbMoney(paid))} · ${tbEsc(t("tripbill.bd_balance"))}: ${tbEsc(tbMoney(balance))}</p>`
      + (d.note ? `<p>${tbEsc(d.note)}</p>` : "");
    const proj = `<h3>${tbEsc(t("tripbill.bd_by_project"))}</h3><table><tr><th>${tbEsc(t("common.project"))}</th><th class="r">${tbEsc(t("tripbill.col_trips"))}</th><th class="r">${tbEsc(t("tripbill.col_amount"))}</th></tr>`
      + byProject.map((p) => `<tr><td>${tbEsc(p.project_name || "—")}</td><td class="r">${tbEsc(p.trips)}</td><td class="r">${tbEsc(tbMoney(p.amount))}</td></tr>`).join("")
      + `<tr class="tot"><td>${tbEsc(t("tripbill.bd_total"))}</td><td class="r">${tbEsc(trips.length || d.trip_count || "")}</td><td class="r">${tbEsc(tbMoney(total))}</td></tr></table>`;
    const rows = `<h3>${tbEsc(t("tripbill.bd_trips"))}</h3><table><tr><th>${tbEsc(t("common.date"))}</th><th>${tbEsc(t("tripbill.col_vehicle"))}</th><th>${tbEsc(t("common.project"))}</th><th>${tbEsc(t("tripbill.col_route"))}</th><th class="r">${tbEsc(t("tripbill.col_km"))}</th><th class="r">${tbEsc(t("tripbill.col_amount"))}</th></tr>`
      + trips.map((tr) => `<tr><td>${tbEsc(tbDate(tr.trip_date))} #${tbEsc(tr.trip_no)}</td><td>${tbEsc(tr.registration_no || "")}</td><td>${tbEsc(tr.project_name || "")}</td><td>${tbEsc(tr.route_name || "")}</td><td class="r">${tbEsc(tr.km_billed != null ? tbNum(tr.km_billed) : "")}</td><td class="r">${tbEsc(tbMoney(tr.amount))}</td></tr>`).join("")
      + `</table>`;
    tbPrint(t("tripbill.bd_title", { no: bn }), head + proj + rows);
  };

  const tile = (label, value) => (
    <div style={{ border: `1px solid ${T.b1}`, borderRadius: 9, padding: "8px 11px", background: T.surface }}>
      <div style={tbLbl}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 800, color: T.t1, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
  const sec = (label) => <div style={{ fontSize: 11, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", margin: "14px 0 6px" }}>{label}</div>;
  const inpS = (bad) => ({ width: "100%", height: 32, padding: "0 9px", borderRadius: 7, border: `1.5px solid ${bad ? T.red : T.b1}`, fontSize: 12.5, color: T.t1, background: T.surface, outline: "none", boxSizing: "border-box", fontFamily: "inherit" });
  const errBox = err ? <div style={{ border: `1px solid ${T.red}33`, background: T.redL, color: T.red, borderRadius: 8, padding: "9px 12px", fontSize: 12, fontWeight: 600, lineHeight: 1.5, marginTop: 12 }}>{err}</div> : null;
  const lockBox = lockMsg ? <div style={{ border: `1px solid ${T.amb}44`, background: T.ambL, color: T.t1, borderRadius: 8, padding: "9px 12px", fontSize: 12, lineHeight: 1.5, marginTop: 12 }}>{lockMsg}</div> : null;
  // Trip ki ek line (bill ki trips + taiyaar trips dono me) — optional checkbox.
  const tripLine = (tr, check) => (
    <label key={tr.id} style={{ display: "grid", gridTemplateColumns: (check ? "22px " : "") + "74px minmax(86px,1fr) minmax(86px,1fr) minmax(86px,1fr) 52px 84px", gap: 8, padding: "7px 12px", borderTop: `1px solid ${T.b1}`, alignItems: "center", fontSize: 12, color: T.t2, cursor: check ? "pointer" : "default" }}>
      {check && <input type="checkbox" checked={check.on} onChange={check.onChange} style={{ accentColor: T.ind }} />}
      <span style={{ whiteSpace: "nowrap" }}>{tbDate(tr.trip_date)}<span style={{ display: "block", fontSize: 10, color: T.t4 }}>#{tr.trip_no}</span></span>
      <span style={{ fontWeight: 700, color: T.t1 }}>{tr.registration_no || tr.vehicle_name || "—"}</span>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr.project_name || "—"}</span>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr.route_name || "—"}</span>
      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{tr.km_billed != null ? tbNum(tr.km_billed) : "—"}</span>
      <span style={{ textAlign: "right", fontWeight: 700, color: T.t1, fontVariantNumeric: "tabular-nums" }}>{tbMoney(tr.amount)}</span>
    </label>
  );
  const btn = (primary, danger, disabled) => ({ ...tbBtn(primary), ...(danger ? { background: disabled ? T.b1 : T.red, color: "#fff", border: "none" } : null), ...(disabled ? { opacity: 0.45, cursor: "not-allowed" } : null) });

  return (
    <>
      <BackClose onClose={onClose} />
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", zIndex: 1500, backdropFilter: "blur(2px)" }} />
      <style>{`@keyframes tbSlideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }`}</style>
      <div style={{ position: "fixed", top: 0, right: 0, height: "100vh", width: "min(640px, 100vw)", background: T.surface, zIndex: 1501, display: "flex", flexDirection: "column",
        boxShadow: "-12px 0 40px rgba(0,0,0,0.18)", animation: "tbSlideIn .25s ease", fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
        <div style={{ background: "#0D1B2A", padding: "15px 20px", color: "#fff", flexShrink: 0, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", fontWeight: 600, letterSpacing: ".4px", textTransform: "uppercase", marginBottom: 3 }}>{t("tripbill.ledger_label")}</div>
            <div style={{ fontSize: 21, fontWeight: 800, letterSpacing: "-.3px" }}>{d ? bn : "…"}</div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 3 }}>
              {d ? [d.vendor_name || t("tripbill.vendor_nahi"), t("tripbill.bd_n_trips", { n: Number(d.trip_count) || trips.length })].join(" · ") : ""}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} style={{ width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)", background: "rgba(255,255,255,0.08)", color: "#fff", cursor: "pointer", fontSize: 18, lineHeight: 1, flexShrink: 0 }}>×</button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "14px 20px 18px" }}>
          {st.loading && <div style={{ textAlign: "center", padding: 30, color: T.t4, fontSize: 12.5 }}>{t("common.loading_2")}</div>}
          {st.err && <div style={{ border: `1px solid ${T.red}33`, background: T.redL, color: T.red, borderRadius: 8, padding: "9px 12px", fontSize: 12, fontWeight: 600 }}>{st.err}</div>}
          {flash && <div style={{ border: `1px solid ${T.grn}44`, background: T.grnL, borderRadius: 8, padding: "8px 12px", marginBottom: 12, fontSize: 12, color: T.grn, fontWeight: 600 }}>{flash}</div>}
          {d && mode !== "edit" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8, marginBottom: 12 }}>
                {tile(t("tripbill.bd_total"), tbMoney(total))}
                {tile(t("tripbill.bd_paid"), tbMoney(paid))}
                {tile(t("tripbill.bd_balance"), tbMoney(balance))}
              </div>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", fontSize: 12, color: T.t2, marginBottom: 4 }}>
                <TbBillStatus status={d.status} due={d.due_date} />
                <span>{t("tripbill.bd_bill_date")}: <b>{tbDate(d.bill_date)}</b></span>
                <span>{t("tripbill.bd_due_date")}: <b style={{ color: d.status !== "paid" && tbYmd(d.due_date) && tbYmd(d.due_date) < tbToday() ? T.red : T.t1 }}>{tbDate(d.due_date)}</b></span>
              </div>
              {d.from_date && <div style={{ fontSize: 12, color: T.t3 }}>{t("tripbill.bd_period")}: <b style={{ color: T.t2 }}>{tbDate(d.from_date)} – {tbDate(d.to_date)}</b>{d.created_by_name ? " · " + t("tripbill.bd_made_by") + ": " + d.created_by_name : ""}</div>}
              {d.note && <div style={{ fontSize: 12, color: T.t2, background: T.surfaceB, border: `1px solid ${T.b1}`, borderRadius: 8, padding: "8px 11px", marginTop: 10 }}>{d.note}</div>}
              {mode === "view" && lockBox}

              {sec(t("tripbill.bd_by_project"))}
              <div style={{ border: `1px solid ${T.b1}`, borderRadius: 8, overflow: "hidden" }}>
                {byProject.map((p, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 12px", borderTop: i ? `1px solid ${T.b1}` : "none", fontSize: 12.5 }}>
                    <span style={{ color: T.t1, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.project_name || "—"}</span>
                    <span style={{ color: T.t3, whiteSpace: "nowrap" }}>{t("tripbill.n_trips", { n: Number(p.trips) || 0 })}</span>
                    <span style={{ color: T.t1, fontWeight: 700, fontVariantNumeric: "tabular-nums", minWidth: 90, textAlign: "right" }}>{tbMoney(p.amount)}</span>
                  </div>
                ))}
              </div>

              {sec(t("tripbill.bd_trips"))}
              <div style={{ overflowX: "auto", border: `1px solid ${T.b1}`, borderRadius: 8 }}>
                <div style={{ minWidth: 560 }}>
                  {trips.map((tr) => (
                    <div key={tr.id} style={{ display: "grid", gridTemplateColumns: "74px minmax(86px,1fr) minmax(86px,1fr) minmax(86px,1fr) 52px 84px 38px", gap: 8, padding: "7px 12px", borderTop: `1px solid ${T.b1}`, alignItems: "center", fontSize: 12, color: T.t2 }}>
                      <span style={{ whiteSpace: "nowrap" }}>{tbDate(tr.trip_date)}<span style={{ display: "block", fontSize: 10, color: T.t4 }}>#{tr.trip_no}</span></span>
                      <span style={{ fontWeight: 700, color: T.t1 }}>{tr.registration_no || "—"}</span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr.project_name || "—"}</span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr.route_name || "—"}</span>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{tr.km_billed != null ? tbNum(tr.km_billed) : "—"}</span>
                      <span style={{ textAlign: "right", fontWeight: 700, color: T.t1, fontVariantNumeric: "tabular-nums" }}>{tbMoney(tr.amount)}</span>
                      <span><TbThumb url={tr.unload_photo_url || tr.load_photo_url} label={tr.registration_no} onZoom={setZoom} /></span>
                    </div>
                  ))}
                  {trips.length === 0 && <div style={{ padding: 16, textAlign: "center", fontSize: 12, color: T.t4 }}>{t("tripbill.bd_no_trips")}</div>}
                </div>
              </div>

              {mode === "delete" && (
                <div style={{ marginTop: 16, border: `1px solid ${T.red}44`, background: T.redL, borderRadius: 10, padding: "12px 14px" }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: T.red }}>{t("tripbill.ed_del_title", { no: bn })}</div>
                  <div style={{ fontSize: 12, color: T.t2, lineHeight: 1.55, margin: "5px 0 10px" }}>{t("tripbill.ed_del_text", { n: trips.length || Number(d.trip_count) || 0, amt: tbMoney(total) })}</div>
                  <div style={tbLbl}>{t("tripbill.ed_reason")}</div>
                  <input value={reason} autoFocus maxLength={300} onChange={(e) => setReason(e.target.value)} style={inpS(tried && reason.trim().length < 3)} />
                  {errBox}
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12, flexWrap: "wrap" }}>
                    <button type="button" onClick={() => { setMode("view"); setErr(""); }} disabled={busy} style={btn(false)}>{t("common.cancel")}</button>
                    <button type="button" onClick={del} disabled={busy} style={btn(true, true)}>{busy ? t("tripbill.ed_deleting") : t("tripbill.ed_del_go")}</button>
                  </div>
                </div>
              )}
            </>
          )}

          {d && mode === "edit" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
                <div><div style={tbLbl}>{t("tripbill.bf_bill_date")}</div>
                  <input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} style={inpS(tried && !fDate)} /></div>
                <div><div style={tbLbl}>{t("tripbill.bf_due_date")} *</div>
                  <input type="date" value={fDue} min={fDate || undefined} onChange={(e) => setFDue(e.target.value)} style={inpS(tried && !fDue)} /></div>
              </div>
              <div style={{ marginTop: 10 }}><div style={tbLbl}>{t("common.note")}</div>
                <input value={fNote} maxLength={300} onChange={(e) => setFNote(e.target.value)} placeholder={t("tripbill.bf_note_ph")} style={inpS(false)} /></div>
              {lockBox}

              {sec(t("tripbill.ed_trips_in"))}
              <div style={{ overflowX: "auto", border: `1px solid ${T.b1}`, borderRadius: 8 }}>
                <div style={{ minWidth: 540 }}>
                  {trips.map((tr) => tripLine(tr, canTrips ? { on: keep.has(tr.id), onChange: () => toggle(setKeep, tr.id) } : null))}
                </div>
              </div>

              {canTrips && (
                <>
                  {sec(t("tripbill.ed_add_trips", { n: readyRows.length }))}
                  {ready && ready.loading && <div style={{ fontSize: 12, color: T.t4, padding: 6 }}>{t("common.loading_2")}</div>}
                  {ready && ready.err && <div style={{ fontSize: 12, color: T.red, padding: 6 }}>{ready.err}</div>}
                  {ready && ready.rows && readyRows.length === 0 && <div style={{ fontSize: 12, color: T.t4, padding: 6 }}>{t("tripbill.ed_add_none")}</div>}
                  {readyRows.length > 0 && (
                    <div style={{ overflow: "auto", maxHeight: 280, border: `1px solid ${T.b1}`, borderRadius: 8 }}>
                      <div style={{ minWidth: 540 }}>
                        {readyRows.map((tr) => tripLine(tr, { on: add.has(tr.id), onChange: () => toggle(setAdd, tr.id) }))}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 14, fontSize: 13.5, fontWeight: 800, color: T.t1 }}>
                <span>{t("tripbill.ed_new_total", { amt: tbMoney(canTrips ? newTotal : total), n: canTrips ? newCount : trips.length })}</span>
              </div>
              {errBox}
            </>
          )}
        </div>

        <div style={{ borderTop: `1px solid ${T.b1}`, padding: "11px 20px", display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", flexShrink: 0, background: T.surface }}>
          {d && mode === "view" && (
            <>
              {onLedgerEntry && <button type="button" onClick={onLedgerEntry} style={btn(false)}>{t("tripbill.fn_ledger_entry")}</button>}
              <button type="button" onClick={print} style={btn(false)}>{t("tripbill.print")}</button>
              {canDelBill && <button type="button" onClick={startDelete} disabled={!!lockMsg} title={lockMsg} style={btn(false, true, !!lockMsg)}>{t("tripbill.ed_delete")}</button>}
              {canEditBill && <button type="button" onClick={startEdit} disabled={isOld} title={isOld ? lockMsg : ""} style={btn(true, false, isOld)}>{t("common.edit_2")}</button>}
            </>
          )}
          {d && mode === "edit" && (
            <>
              <button type="button" onClick={() => { setMode("view"); setErr(""); }} disabled={busy} style={btn(false)}>{t("common.cancel")}</button>
              <button type="button" onClick={save} disabled={busy} style={btn(true)}>{busy ? t("common.saving") : t("tripbill.ed_save")}</button>
            </>
          )}
          {(!d || mode === "delete") && <button type="button" onClick={onClose} style={btn(false)}>{t("common.close")}</button>}
        </div>
      </div>
      <TbZoom photo={zoom} onClose={() => setZoom(null)} />
    </>
  );
}

// ── NAV GROUPS ───────────────────────────────────────────────────────
const NAV_GROUPS=[
  {section:null,items:[
    {id:"dashboard",get label() { return t("common.dashboard"); },Icon:IcHome},
    {id:"projects",get label() { return t("common.projects"); },Icon:IcProj},
    {id:"crm",label:"CRM",Icon:IcCRM},
    {id:"mom",label:"MOM",Icon:IcMOM},
    {id:"team",get label() { return t("common.team_schedule"); },Icon:IcTeam},
    {id:"design",get label() { return t("common.design"); },Icon:IcDes,badge:"NEW",bc:C.a},
  ]},
  {section:"FINANCE & OPS",items:[
    {id:"finance",get label() { return t("common.finance"); },Icon:IcFin},
    {id:"procurement",get label() { return t("common.procurement"); },Icon:IcProc,badge:11,bc:C.p},
    {id:"warehouse",get label() { return t("common.warehouse"); },Icon:IcWH},
    {id:"payroll",get label() { return t("common.payroll"); },Icon:IcPay},
  ]},
  {section:"REPORTS",items:[
    {id:"reports",get label() { return t("common.reports"); },Icon:IcRep},
    {id:"library",get label() { return t("common.library"); },Icon:IcLib},
    {id:"settings",get label() { return t("common.settings"); },Icon:IcSet},
  ]},
];

// ── PROJECTS DATA ────────────────────────────────────────────────────
const PROJECTS_DATA=[];
const TEAM=[];
const STATUS_META={"Ongoing":{bg:C.gl,text:C.g},"Completed":{bg:C.bl,text:C.p},"Hold":{bg:C.ol,text:C.o},"Not Started":{bg:C.b,text:C.tl}};

// ── FINANCE DATA ─────────────────────────────────────────────────────
const ACCOUNTS=[];
const WALLETS=[];
const WALLET_TXNS=[];

const PARTIES=[];
const PARTY_TXNS={};
const TXN_TYPE_META={"Payment In":{color:C.g,bg:C.gl},"Payment Out":{color:C.r,bg:C.rl},"Material Purchase":{color:C.p,bg:C.bl},"Site Expense":{color:C.o,bg:C.ol},"Party Payment":{color:C.pur,bg:C.purl},"Sub-Con Expense":{color:C.teal,bg:C.tealL},"Material Return":{color:C.a,bg:"#FFF8E1"},"Sales Invoice":{color:C.g,bg:C.gl},"RA Bill":{color:C.g,bg:C.gl},"EMD Forfeit":{color:C.r,bg:C.rl},"Unbilled Material":{color:C.pink,bg:C.pinkL},"Wallet Payment":{color:"#00695C",bg:"#E0F2F1"},"Wallet Top-up":{color:C.p,bg:C.bl},"Settlement":{color:C.ind,bg:C.indL}};
const TRANSACTIONS_DATA=[];
const UNBILLED_PARTIES=[];
const PAY_REQS_DATA=[];
const PEND_PMTS_DATA=[];


// ── DUPLICATE MODAL ───────────────────────────────────────────────────
function DuplicateModal({project,onClose,onConfirm}){
  const [step,setStep]=useState(1);const [done,setDone]=useState(false);
  const [form,setForm]=useState({name:`${project.name} — Copy`,city:project.city,boq:project.boq,start:"",end:""});
  const [pm,setPM]=useState(project.pm);const [sup,setSup]=useState("");
  const setF=(k,v)=>setForm(p=>({...p,[k]:v}));
  const handleCreate=()=>{setDone(true);setTimeout(()=>{onConfirm({...project,id:Date.now(),name:form.name,city:form.city,boq:Number(form.boq),pm,progress:0,status:"Not Started",expense:0,start:form.start||"TBD",end:form.end||"TBD"});onClose();},1400);};
  return(<>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.52)",zIndex:300,backdropFilter:"blur(3px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",background:T.surface,borderRadius:12,width:500,maxWidth:"95vw",zIndex:301,boxShadow:"0 24px 70px rgba(0,0,0,0.32)",overflow:"hidden",fontFamily:"'Segoe UI',sans-serif"}}>
      <div style={{background:T.blu,padding:"14px 18px",display:"flex",alignItems:"center",gap:10}}>
        <div style={{width:36,height:36,borderRadius:10,background:"rgba(255,255,255,0.18)",display:"flex",alignItems:"center",justifyContent:"center"}}><IcCopy size={17} color="white"/></div>
        <div style={{flex:1}}><div style={{fontSize:14,fontWeight:800,color:"white"}}>{t("finance.duplicate_project")}</div><div style={{fontSize:10.5,color:"rgba(255,255,255,0.72)"}}>{t("finance.tasks_dependencies_boq_carry_over_automatically")}</div></div>
        <button onClick={onClose} style={{background:"rgba(255,255,255,0.15)",border:"none",cursor:"pointer",color:"white",padding:"5px 7px",borderRadius:7,display:"flex"}}><IcX size={14}/></button>
      </div>
      <div style={{display:"flex",alignItems:"center",padding:"10px 20px",borderBottom:`1px solid ${T.b1}`,background:T.surfaceB}}>
        {["Project Details","Team Assignment","Review"].map((s,i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",flex:i<2?1:"auto"}}>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <div style={{width:24,height:24,borderRadius:"50%",background:step>i+1?T.grn:step===i+1?T.blu:T.b1,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:700,color:step>=i+1?"white":T.t4,transition:"all 0.3s",flexShrink:0}}>{step>i+1?"✓":i+1}</div>
              <span style={{fontSize:11,fontWeight:step===i+1?700:400,color:step===i+1?T.blu:step>i+1?T.grn:T.t4,whiteSpace:"nowrap"}}>{s}</span>
            </div>
            {i<2&&<div style={{flex:1,height:2,background:step>i+1?T.grn:T.b1,margin:"0 10px",borderRadius:2,transition:"background 0.3s"}}/>}
          </div>
        ))}
      </div>
      <div style={{padding:"16px 20px",maxHeight:340,overflowY:"auto"}}>
        {step===1&&<div>
          <div style={{background:T.sltL,borderRadius:8,padding:"9px 12px",marginBottom:12,display:"flex",alignItems:"center",gap:8,border:`1px solid ${T.b1}`}}>
            <span style={{fontSize:11,color:T.t3}}>{t("finance.copying_from")}</span><strong style={{fontSize:11.5,color:T.t1,flex:1}}>{project.name}</strong>
            <span style={{background:T.bluL,color:T.blu,fontSize:9.5,fontWeight:700,padding:"2px 7px",borderRadius:20}}>{t("finance.template")}</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            {[["New Project Name *",form.name,"name","text",true],["City *",form.city,"city","text",false],["BOQ Value (₹) *",form.boq,"boq","number",false],["Type",project.type,"_type","text",false],["Start Date",form.start,"start","date",false],["End Date",form.end,"end","date",false]].map(([lbl,val,key,type,full])=>(
              <div key={key} style={{gridColumn:full?"1 / -1":"auto"}}>
                <label style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{lbl}</label>
                <input type={type} value={val} onChange={e=>setF(key,e.target.value)} style={{width:"100%",padding:"8px 10px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,color:T.t1,background:T.sltL,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
              </div>
            ))}
          </div>
          <div style={{background:T.grnL,borderRadius:8,padding:"8px 12px",fontSize:11,color:T.grn,display:"flex",gap:6,marginTop:12}}><span>✅</span><span>{t("finance.all_tasks_boq_items_dependencies_phases")}</span></div>
        </div>}
        {step===2&&<div>
          <p style={{fontSize:11.5,color:T.t4,margin:"0 0 14px"}}>{t("finance.click_to_assign_team_for_the")}</p>
          {[{role:"Project Manager",val:pm,setter:setPM,prev:project.pm},{role:"Site Supervisor",val:sup,setter:setSup,prev:""}].map(({role,val,setter,prev})=>(
            <div key={role} style={{marginBottom:14}}>
              <div style={{fontSize:10,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",marginBottom:7}}>{role}</div>
              <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                {TEAM.map(item=><button key={item.id} onClick={()=>setter(item.name)} style={{padding:"6px 11px",borderRadius:7,border:`1.5px solid ${val===item.name?item.color:T.b1}`,background:val===item.name?item.color+"14":T.sltL,fontSize:11.5,color:val===item.name?item.color:T.t2,fontWeight:val===item.name?700:400,cursor:"pointer",display:"flex",alignItems:"center",gap:6}}>
                  <div style={{width:20,height:20,borderRadius:"50%",background:val===item.name?item.color:T.b2,display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:700,color:val===item.name?"white":T.t4}}>{item.initials}</div>
                  {item.name}{prev===item.name&&<span style={{fontSize:8.5,color:T.t4}}>{t("finance.prev")}</span>}
                </button>)}
              </div>
            </div>
          ))}
        </div>}
        {step===3&&(!done
          ?<div>
            <div style={{fontSize:12,fontWeight:700,color:T.t1,marginBottom:10}}>{t("finance.review_before_creating")}</div>
            {[["Project Name",form.name],["City",form.city],["BOQ",`₹${Number(form.boq).toLocaleString("en-IN")}`],["PM",pm],["Supervisor",sup],["Timeline",`${form.start||"TBD"} → ${form.end||"TBD"}`],["Initial Status","Not Started · 0%"],["Carry Over","Tasks · BOQ · Phases · Dependencies"]].map(([k,v])=>(
              <div key={k} style={{display:"flex",padding:"7px 0",borderBottom:`1px solid ${T.b1}`}}><span style={{width:140,fontSize:11.5,color:T.t3,flexShrink:0}}>{k}</span><span style={{fontSize:11.5,fontWeight:600,color:T.t1}}>{v}</span></div>
            ))}
          </div>
          :<div style={{textAlign:"center",padding:"28px 0"}}><div style={{fontSize:44,marginBottom:10}}>✅</div><div style={{fontSize:15,fontWeight:800,color:T.grn}}>{t("finance.project_created")}</div><div style={{fontSize:12,color:T.t4,marginTop:4}}>{t("finance.name_added", { name: form.name })}</div></div>
        )}
      </div>
      {!done&&<div style={{padding:"12px 20px",borderTop:`1px solid ${T.b1}`,display:"flex",gap:8,background:T.surfaceB}}>
        {step>1&&<button onClick={()=>setStep(s=>s-1)} style={{flex:1,padding:"9px",borderRadius:8,border:`1.5px solid ${T.b1}`,background:T.sltL,fontSize:12,fontWeight:600,color:T.t2,cursor:"pointer"}}>{t("common.back_2")}</button>}
        <button onClick={step<3?()=>setStep(s=>s+1):handleCreate} style={{flex:2,padding:"9px",borderRadius:8,background:step===3?T.grn:T.blu,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:"pointer"}}>
          {step===1?t("finance.next_team"):step===2?t("finance.next_review"):t("finance.create_duplicate")}
        </button>
      </div>}
    </div>
  </>);
}


// ─── SEARCHABLE SELECT COMBOBOX ───────────────────────────────
// Uses position:fixed for the dropdown so it is never clipped by overflow:hidden parents
// SearchSelect — shared (components/SearchSelect, app jaisa picker), 6 Oct 2026

// ─── BILL CONFLICT WARNING MODAL ─────────────────────────────────
// Pops up before the bill modal when /finance/check-bill-conflict reports
// the same GRN has already been billed OR the same vendor+challan combo
// already exists. User has 3 paths: Cancel / View Existing / Force New
// (with compulsory reason — admin gets a notification when forced).
function BillConflictModal({data, onCancel, onViewExisting, onForceNew}){
  const [showForce,setShowForce]=useState(false);
  const [reason,setReason]=useState("");
  const [submitting,setSubmitting]=useState(false);
  const conflicts=data.challan_conflicts||[];
  const grnLocked=!!data.grn_already_billed;
  const grnTxnId =data.grn_billed_txn_id||null;
  return (
    <>
      <div onClick={onCancel} style={{position:"fixed",inset:0,background:"rgba(15,23,42,0.55)",zIndex:3000,backdropFilter:"blur(2px)"}}/>
      <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:"min(520px,92vw)",background:"white",borderRadius:12,zIndex:3001,boxShadow:"0 20px 60px rgba(0,0,0,0.3)",overflow:"hidden"}}>
        {/* Header */}
        <div style={{background:"#FEE2E2",borderBottom:"2px solid #FCA5A5",padding:"14px 18px",display:"flex",alignItems:"center",gap:10}}>
          <span style={{fontSize:22}}>⚠️</span>
          <div style={{flex:1}}>
            <div style={{fontSize:14,fontWeight:800,color:"#991B1B"}}>{t("finance.duplicate_bill_warning")}</div>
            <div style={{fontSize:11.5,color:"#7F1D1D",marginTop:1}}>
              {grnLocked && conflicts.length>0 ? t("finance.ye_grn_aur_vendor_challan_dono")
              : grnLocked                       ? t("finance.ye_grn_pehle_se_bill_ho")
              :                                   t("finance.same_vendor_challan_pehle_bill_ho")}
            </div>
          </div>
        </div>
        {/* Body */}
        <div style={{padding:"14px 18px",maxHeight:"60vh",overflowY:"auto"}}>
          {grnLocked && (
            <div style={{padding:"10px 12px",background:"#FEF3C7",border:"1px solid #FDE68A",borderRadius:8,marginBottom:10}}>
              <div style={{fontSize:11,fontWeight:700,color:"#92400E",marginBottom:3}}>{t("finance.grn_already_locked")}</div>
              <div style={{fontSize:12.5,color:"#78350F"}}>
               {t("finance.linked_transaction")} <strong>{t("finance.txn_grntxnid", { grnTxnId: grnTxnId||"?" })}</strong>
              </div>
            </div>
          )}
          {conflicts.length>0 && (
            <div style={{marginBottom:10}}>
              <div style={{fontSize:10.5,fontWeight:700,color:"#6B7280",textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>{t("finance.existing_bills_with_same_vendor_challan", { conflicts: conflicts.length })}</div>
              {conflicts.map(c=>(
                <div key={c.id} style={{padding:"8px 11px",background:"#F8F9FB",border:"1px solid #E5E7EB",borderRadius:7,marginBottom:5,display:"flex",alignItems:"center",gap:10}}>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:11.5,fontWeight:700,color:"#111827"}}>{t("finance.txn_id_c", { id: c.id, c: c.party_name||"—" })}</div>
                    <div style={{fontSize:10.5,color:"#6B7280"}}>{c.date?new Date(c.date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—"} · ₹{Number(c.amount).toLocaleString("en-IN")}</div>
                  </div>
                  <button onClick={()=>onViewExisting(c.id)} style={{padding:"4px 10px",borderRadius:5,background:"white",border:"1px solid #BFDBFE",color:"#2563EB",fontSize:10.5,fontWeight:700,cursor:"pointer"}}>{t("common.view_2")}</button>
                </div>
              ))}
            </div>
          )}

          {!showForce ? (
            <div style={{display:"flex",gap:8}}>
              <button onClick={onCancel}
                style={{flex:1,padding:"10px",borderRadius:7,background:"white",border:"1px solid #E5E7EB",color:"#374151",fontSize:12.5,fontWeight:700,cursor:"pointer"}}>
               {t("common.cancel")}
              </button>
              {grnLocked && grnTxnId && (
                <button onClick={()=>onViewExisting(grnTxnId)}
                  style={{flex:1.5,padding:"10px",borderRadius:7,background:"#EFF6FF",border:"1px solid #BFDBFE",color:"#2563EB",fontSize:12.5,fontWeight:700,cursor:"pointer"}}>
                 {t("finance.view_existing_bill")}
                </button>
              )}
              <button onClick={()=>setShowForce(true)}
                style={{flex:1.5,padding:"10px",borderRadius:7,background:"#FEE2E2",border:"1px solid #FCA5A5",color:"#991B1B",fontSize:12.5,fontWeight:700,cursor:"pointer"}}>
               {t("finance.force_new_bill")}
              </button>
            </div>
          ) : (
            <div style={{padding:"11px",background:"#FEF2F2",border:"1px solid #FECACA",borderRadius:8}}>
              <div style={{fontSize:11,fontWeight:700,color:"#991B1B",marginBottom:6}}>
               {t("finance.force_karne_ke_liye_reason_batao")} <span style={{fontWeight:500}}>{t("finance.admin_ko_notification_jayega")}</span>
              </div>
              <textarea value={reason} onChange={e=>setReason(e.target.value)} autoFocus rows={3}
                placeholder={t("finance.e_g_vendor_ne_2nd_partial")}
                style={{width:"100%",padding:"8px 10px",borderRadius:6,border:"1.5px solid #FCA5A5",fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical",marginBottom:8,background:"white"}}/>
              <div style={{display:"flex",gap:7}}>
                <button onClick={()=>{setShowForce(false);setReason("");}} disabled={submitting}
                  style={{flex:1,padding:"8px",borderRadius:6,background:"white",border:"1px solid #E5E7EB",color:"#6B7280",fontSize:11.5,fontWeight:600,cursor:submitting?"not-allowed":"pointer"}}>
                 {t("common.back")}
                </button>
                <button onClick={()=>{setSubmitting(true);onForceNew(reason.trim());}}
                  disabled={submitting||!reason.trim()}
                  style={{flex:2,padding:"8px",borderRadius:6,background:submitting||!reason.trim()?"#9CA3AF":"#DC2626",border:"none",color:"white",fontSize:11.5,fontWeight:700,cursor:submitting||!reason.trim()?"not-allowed":"pointer"}}>
                  {submitting?t("finance.opening_bill"):t("finance.force_new_bill_2")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── CREATE TRANSACTION MODAL ─────────────────────────────────
// ── P4 #68: Hoisted constants ──────────────────────────────────────
// Static option lists used by CreateTransactionModal. Moving them out
// of the component body so they're allocated once at module load
// instead of recreated on every render (~50 strings × every keystroke
// in the modal). Identity-stable references also let downstream
// SearchSelect / autocomplete components rely on `===` checks.
const MAT_HEADS_CONST   = Object.freeze(["Civil","Electrical","Plumbing","Finishing","Structural","Mechanical","Safety","General"]);
const UNITS_CONST       = Object.freeze(["Bag","MT","CuM","Sqft","Nos","Ltr","Kg","RFt","Set","Box","Day","Lumpsum"]);
const INV_UNITS_CONST   = Object.freeze(["Sqft","Nos","RFt","CuM","Sqm","Day","Lumpsum","Set"]);
const MATERIAL_LIBRARY_CONST = Object.freeze([
  "TMT Steel Fe500 8mm","TMT Steel Fe500 10mm","TMT Steel Fe500 12mm","TMT Steel Fe500 16mm",
  "TMT Steel Fe550 12mm","Binding Wire",
  "OPC 53 Grade Cement","OPC 43 Grade Cement","PPC Cement","White Cement",
  "River Sand","M-Sand","P-Sand",
  "20mm Aggregate","10mm Aggregate","Gravel",
  "Red Clay Brick 9x4x3","Fly Ash Brick","AAC Block 4\"","AAC Block 6\"",
  "Waterproofing Dr. Fixit","Waterproofing Fosroc","Waterproofing Membrane",
  "PVC Pipe 1\"","PVC Pipe 2\"","CPVC Pipe","GI Pipe 1\"",
  "PVC Conduit 25mm","PVC Conduit 32mm","FR Wiring 1.5mm","FR Wiring 2.5mm","FR Wiring 4mm",
  "MCB 6A","MCB 16A","MCB 32A","DB Box 8 Way","DB Box 16 Way",
  "Vitrified Tile 600x600","Vitrified Tile 800x800","Wall Tile 300x450","Anti-Skid Tile",
  "Granite Slab","Marble Slab","Kota Stone",
  "Asian Paints Apex","Berger WeatherCoat","Asian Paints Tractor","Putty",
  "Door Frame Teak","Door Frame Steel","Flush Door","PVC Door",
  "UPVC Window","Aluminium Window","Glass 5mm",
  "Plywood 18mm","Plywood 12mm","GI Sheet",
  "Diesel","Petrol","Safety Helmet","Safety Harness","Gloves",
  "Centering Plate","Prop Stand","Shuttering Oil",
]);

// ── Qty / Rate / Total three-way solver ────────────────────────────────
// "Koi bhi do bharo, teesra khud" — each line tracks the last two fields
// the user actually typed in (_t); the remaining one is auto-derived (_d).
//   qty + rate  → total (default, works like before)
//   qty + total → rate  (sand 600 sqft @ ₹15,000 — no calculator needed)
//   rate + total→ qty   (direct rows only; GRN qty is inventory-locked and
//                        alt_qty is a weighbridge reading — never derived)
// The typed Total is the authoritative bill amount: rate is only a derived
// record (₹25.8333) so qty×rounded-rate can no longer leak ₹1-2 off the bill.
//
// Absorber rule for TOTAL edits: adjusting Total changes RATE by default —
// qty is physical reality (600 sqft laga hai to laga hai), rate is money.
// Qty absorbs only when it's empty (rate+total→qty flow) or when the user
// clicked the Qty cell to pick it (_pick, amber highlight = "Total adjust
// karoge to YE badlega"). Typing in a picked field un-picks it — typing
// always wins.
const _touch=(prev,f)=>{const t=(prev||[]).filter(x=>x!==f);t.push(f);return t.slice(-2);};
const _derivedOf=(t,qtyLocked)=>{
  t=t||[];
  if(qtyLocked){
    // Only rate↔total can flip; a locked/weighbridge qty edit must not
    // steal the user's typed total (it just refreshes the derived side).
    const rt=t.filter(f=>f!=="qty");
    return rt[rt.length-1]==="total"?"rate":"total";
  }
  if(t.length<2) return t[0]==="total"?"rate":"total";
  return ["qty","rate","total"].find(f=>!t.includes(f))||"total";
};
const _r=(v,p)=>Math.round(v*p)/p;
const _numStr=v=>(v==null||!isFinite(v))?"":String(v);
// Solves the derived member in place. Operates on the BILLING basis qty
// (alt_qty when the dual-unit switch is on).
const solveLine=(r)=>{
  const qtyLocked=!!r.fromGRN||!!r.altOn;
  const t=r._t||[];
  const last=t[t.length-1];
  const qKey=r.altOn?"alt_qty":"qty";
  const q=parseFloat(r[qKey]),rate=parseFloat(r.rate),total=parseFloat(r.total);
  let d,pick=r._pick||null;
  if(last==="total"){
    // Total adjusted — absorber: locked rows always rate; else the picked
    // field; else qty only when empty (rate+total flow), otherwise rate.
    d = qtyLocked ? "rate" : (pick==="qty"||pick==="rate") ? pick : (!(q>0)?"qty":"rate");
    pick = d; // sticky — next Total tweaks keep adjusting the same field
  } else {
    d=_derivedOf(t,qtyLocked);
    if(last&&pick===last) pick=null; // typed the picked field → it's fixed now
  }
  const u={...r,_d:d,_pick:pick};
  if(d==="total")      u.total=(q>0&&rate>0)?_numStr(_r(q*rate,100)):"";
  else if(d==="rate")  u.rate =(q>0&&total>0)?_numStr(_r(total/q,10000)):"";
  else                 u[qKey]=(rate>0&&total>0)?_numStr(_r(total/rate,1000)):"";
  return u;
};
// True when qty×rate doesn't exactly reproduce the entered total (rate got
// rounded to 4 dp) — UI shows a soft "≈" hint on the rate cell.
const lineApprox=(r)=>{
  const q=parseFloat(r.altOn?r.alt_qty:r.qty),rate=parseFloat(r.rate),total=parseFloat(r.total);
  if(!(q>0)||!(rate>0)||!(total>0)) return false;
  return Math.abs(q*rate-total)>0.005;
};

// ── Dual-unit billing strip (bill line) ────────────────────────────────
// Some materials are received by count (TMT = bundle) but billed by weight
// (kg). When the source GRN already carried that weight the switch is auto-ON
// with the weight prefilled; otherwise the accountant flips it on and enters
// the weight (auto-learning the unit + a proportional suggestion from this
// material's last GRN). Primary (bundle) stays locked; alt (kg) is editable.
// Switch OFF = a normal single-unit bill line, unchanged.
// Band (locked) field ka nishaan — saada, halka, text ke rang ka. Pehle 🔒
// emoji tha jo har OS par peela / chamkila dikhta tha (Prafull: "funcy hai,
// clean and sober chahiye").
const LockIc=({size=11,color=T.t4})=>(
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{flexShrink:0}}>
    <rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>
  </svg>
);

// Billing unit ki list Library → Units (UOM) se (uom_master). Value symbol
// (Kg / Nos / MT / Bag) — wahi jo material, GRN aur bill me pehle se likha
// jaata hai; naam ("Kilogram") sirf padhne ke liye. Ek baar laakar sab
// bill lines me baanti jaati hai. Library khaali / na aaye to purani list.
let _uomPromise=null;
const loadLibraryUoms=()=>{
  if(!_uomPromise){
    _uomPromise=api.get("/library/uom")
      .then(r=>(r&&r.success&&Array.isArray(r.data))?r.data:[])
      .catch(()=>{ _uomPromise=null; return []; });
  }
  return _uomPromise;
};

// ── Bill ki bina-GRN row: unit aur site ka stock (10 Oct 2026, D — A12) ──
// Ye row project par auto-GRN banati hai, aur site ka stock NAAM se judta hai,
// unit dekhe bina (100 Bag ke baad "500 Kg" = "Cement 600"). Isliye unit site
// ke stock se alag ho to "1 {unit} = kitne {stock}?" (stock_factor). "Same
// unit" server (utils/unitNorm.js) jaisa; wazan se wazan server khud badalta.
const FIN_UNIT_ALIAS={kg:["kg","kgs","kilo","kilos","kilogram","kilograms"],ton:["t","ton","tons","tonne","tonnes","mt","mts","metricton","metrictonne","metrictons"],
  qtl:["q","qtl","qtls","quintal","quintals"],nos:["no","nos","number","numbers"],cum:["cum","cumt","cumtr","cmtr","m3","cbm","cubicmeter","cubicmetre","cubicmeters","cubicmetres"],
  cft:["cft","cuft","ft3","cubicfeet","cubicfoot"],sqft:["sqft","sft","ft2","squarefeet","squarefoot"],sqm:["sqm","sqmt","sqmtr","m2","squaremeter","squaremetre","squaremeters","squaremetres"],
  ltr:["l","lt","ltr","ltrs","litre","litres","liter","liters"],box:["box","boxes"],
  // Server ke saath barabar (10 Oct 2026, D review): purani fix list ke naam. RMT ≠ Mtr abhi bhi alag.
  mtr:["mtr","mtrs","meter","meters","metre","metres"],rft:["rft","runningft","runningfeet","runningfoot"],pcs:["pc","pcs","piece","pieces"]};
const FIN_ALIAS_OF={}; for(const [c,l] of Object.entries(FIN_UNIT_ALIAS)) for(const a of l) FIN_ALIAS_OF[a]=c;
const finCanonUnit=(u)=>{ const k=String(u||"").trim().toLowerCase().replace(/\./g,"").replace(/\s+/g,""); if(!k) return ""; if(FIN_ALIAS_OF[k]) return FIN_ALIAS_OF[k]; return k.length>3&&k.endsWith("s")&&!k.endsWith("ss")?k.slice(0,-1):k; };
// Wazan wali unit: server (utils/unitNorm.js kgPerUnit) jaisa regex — alias table se nahi (10 Oct 2026, D review).
const finKgPerUnit=(u)=>{
  const k=String(u||"").trim().toLowerCase().replace(/\./g,"");
  if(/^(kg|kgs|kilo|kilogram|kilograms)$/.test(k)) return 1;
  if(/^(t|ton|tons|tonne|tonnes|mt|mts|metric ton|metric tonne)$/.test(k)) return 1000;
  if(/^(q|qtl|qtls|quintal|quintals)$/.test(k)) return 100;
  return null;
};
// null = koi sawaal nahi; {weight} apne aap; {factor} bhara hua; {need} factor chahiye.
function finStockConv(st,unit,qty,factor){
  const stock=String((st&&st.unit)||"").trim(), u=String(unit||"").trim();
  if(!stock||!u||(finCanonUnit(u)&&finCanonUnit(u)===finCanonUnit(stock))) return null;
  const q=Number(qty)||0, ka=finKgPerUnit(u), kb=finKgPerUnit(stock), r3=(n)=>Math.round(n*1000)/1000;
  if(ka&&kb) return {stock,weight:true,qty:r3(q*ka/kb)};
  const f=parseFloat(factor);
  return f>0?{stock,factor:f,qty:r3(q*f)}:{stock,need:true};
}

function DualBillStrip({ row, onFields }){
  const [learned,setLearned]=useState(null);      // {alt_unit, ratio, source: bill|grn}
  const [uoms,setUoms]=useState([]);              // Library → Units
  useEffect(()=>{ let alive=true; loadLibraryUoms().then(l=>{ if(alive) setUoms(l); }); return ()=>{alive=false;}; },[]);
  const on=!!row.altOn;
  const nameKey=(row.material||"").trim();
  const primaryQty=Number(row.qty)||0;
  const primaryUnit=row.unit||"";
  // Learn only when the GRN didn't already supply the weight (fallback case).
  useEffect(()=>{
    if(!nameKey||row.grnHadAlt){ setLearned(null); return; }
    let alive=true;
    // Receiving unit bhi bhejo — ratio sirf usi unit ki pichhli GRN line ka (MAT-28)
    api.get("/procurement/grns/last-alt?name="+encodeURIComponent(nameKey)+"&unit="+encodeURIComponent(primaryUnit))
      .then(r=>{ if(alive&&r&&r.success) setLearned(r.data||null); }).catch(()=>{});
    return ()=>{alive=false;};
  },[nameKey,row.grnHadAlt,primaryUnit]);

  // Alag unit ki pichhli line (Bundle→Kg) ka ratio Kg par nahi lagta (MAT-28)
  const learnedRatio=(learned&&String(learned.unit||"").trim().toLowerCase()===primaryUnit.trim().toLowerCase()&&String(learned.alt_unit||"").trim().toLowerCase()!==primaryUnit.trim().toLowerCase())?learned.ratio:null;
  const ratio=row.alt_ratio ?? learnedRatio ?? null;
  // Library ke symbol (dohre hata kar, received unit chhod kar). Library
  // khaali ho to purani list. Line par pehle se lagi unit list me na ho to
  // bhi dikhe, warna select chup-chaap pehla option dikha deta.
  const lo=(x)=>String(x||"").trim().toLowerCase();
  const unitOpts=useMemo(()=>{
    const seen=new Set([lo(primaryUnit)]);
    const out=[];
    const push=(value,label)=>{ const k=lo(value); if(!k||seen.has(k)) return; seen.add(k); out.push({value,label}); };
    if(uoms.length) uoms.forEach(u=>{ const sym=(u.symbol||u.name||"").trim(); const nm=(u.name||"").trim();
      push(sym, nm&&lo(nm)!==lo(sym)?`${sym} — ${nm}`:sym); });
    else UNITS_CONST.forEach(u=>push(u,u));
    if(row.alt_unit) push(row.alt_unit,row.alt_unit);
    if(learned?.alt_unit) push(learned.alt_unit,learned.alt_unit);
    return out;
  },[uoms,primaryUnit,row.alt_unit,learned]);
  const units=unitOpts.map(o=>o.value);
  const suggest=(ratio&&primaryQty>0)?Math.round(primaryQty*ratio*100)/100:null;

  // Pehle pichhli baar is material ki billing unit (bill, warna GRN), phir Kg,
  // phir list ki pehli.
  const kgOpt=units.find(u=>lo(u)==="kg");
  const defUnit=row.alt_unit||learned?.alt_unit||kgOpt||units[0]||"";
  // Switch ON ho aur unit khaali ho to wahi bhar do. Pehle select khaali
  // value par bhi "Bag" dikhata tha, aur save par line chup-chaap received
  // unit me chali jaati ("2 Nos × Bag ka rate").
  useEffect(()=>{
    if(on&&!row.alt_unit&&defUnit) onFields({altOn:true,alt_unit:defUnit});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[on,row.alt_unit,defUnit]);

  const toggle=()=>{
    if(on){ onFields({altOn:false,alt_qty:"",alt_unit:"",weight_source:null}); return; }
    onFields({
      altOn:true,
      alt_unit:defUnit,
      alt_qty:row.alt_qty||(suggest!=null?String(suggest):""),
      alt_ratio:learnedRatio ?? row.alt_ratio ?? null,
    });
  };

  // Authoritative line total comes from the solver (row.total) — the user may
  // have typed the total directly with rate derived from it.
  const altTotal=Number(row.total)||0;
  const sInp=(extra={})=>({padding:"6px 9px",borderRadius:6,border:`1.5px solid ${T.bluM}`,fontSize:12.5,
    outline:"none",boxSizing:"border-box",fontFamily:"inherit",textAlign:"right",background:T.surface,...extra});

  return (
    <div style={{padding:"2px 12px 8px",background:on?T.bluL:"transparent",borderBottom:on?`1px solid ${T.b1}`:"none"}}>
      <button type="button" onClick={toggle}
        style={{display:"flex",alignItems:"center",gap:7,background:"none",border:"none",cursor:"pointer",padding:0,fontFamily:"inherit"}}>
        <span style={{width:30,height:17,borderRadius:9,background:on?T.blu:T.b2,position:"relative",transition:"background .15s",flexShrink:0}}>
          <span style={{position:"absolute",top:2,left:on?15:2,width:13,height:13,borderRadius:"50%",background:"#fff",transition:"left .15s",boxShadow:"0 1px 2px rgba(0,0,0,.25)"}}/>
        </span>
        <span style={{fontSize:11,fontWeight:600,color:on?T.blu:T.t3}}>{t("finance.billing_unit_alag")}</span>
        {row.grnHadAlt&&on&&<span style={{fontSize:9,fontWeight:700,color:T.grn,background:T.grnL,border:`1px solid ${T.grnM}`,padding:"1px 6px",borderRadius:8}}>{row.altSource==="weighbridge"?t("weigh.bill_badge"):t("finance.grn_weight")}</span>}
        {!on&&learned?.alt_unit&&<span style={{fontSize:10,color:T.t4}}>{t("finance.pichhli_baar_alt_unit_me_bill", { alt_unit: learned.alt_unit })}</span>}
      </button>
      {on&&(
        <div style={{display:"flex",alignItems:"center",gap:9,marginTop:7,flexWrap:"wrap"}}>
          <span style={{fontSize:10.5,color:T.t3,display:"inline-flex",alignItems:"center",gap:4}}>{t("finance.received")} <b style={{color:T.t2}}>{primaryQty} {primaryUnit}</b><LockIc size={10}/></span>
          <span style={{fontSize:11,color:T.t4}}>{t("finance.bill_on")}</span>
          {/* The billing line lives here, not in the row above: on a dual-unit
              line the row's Qty column still shows the RECEIVED measure, so the
              full qty × rate = total triple is editable in this strip with the
              same any-two-drive-the-third solver. Qty never derives — it's a
              weighbridge reading, so Total edits always land on Rate. */}
          <input type="number" value={row.alt_qty||""}
            onChange={e=>onFields({altOn:true,alt_qty:e.target.value},"qty")}
            placeholder={suggest!=null?String(suggest):"weight"} title={t("finance.weighbridge_parchi_ka_weight_editable")}
            style={sInp({width:100})}/>
          <PickSelect value={row.alt_unit||""} onChange={e=>onFields({altOn:true,alt_unit:e.target.value})}
            style={{padding:"6px 9px",borderRadius:6,border:`1.5px solid ${T.bluM}`,fontSize:12.5,outline:"none",fontFamily:"inherit",cursor:"pointer",background:T.surface}}>
            {!row.alt_unit&&<option value="">—</option>}
            {unitOpts.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
          </PickSelect>
          <span style={{fontSize:11,color:T.t3}}>× ₹</span>
          <input type="number" value={row.rate||""}
            onChange={e=>onFields({rate:e.target.value},"rate")}
            placeholder="rate" title={row._d==="rate"?t("finance.auto_total_billing_qty"):t("finance.rate_per_billing_unit")}
            style={sInp(row._d==="rate"?{width:92,borderStyle:"dashed",background:T.surfaceB,color:T.t2}:{width:92})}/>
          <span style={{fontSize:11,color:T.t3}}>=</span>
          <input type="number" value={row.total||""}
            onChange={e=>onFields({total:e.target.value},"total")}
            placeholder="total" title={row._d==="total"?t("finance.auto_billing_qty_rate_total_seedha"):t("finance.entered_total_yahi_bill_amount_banega")}
            style={sInp(row._d==="total"
              ?{width:110,fontWeight:800,borderStyle:"dashed",background:T.surfaceB,color:altTotal>0?T.grn:T.t4}
              :{width:110,fontWeight:800,borderColor:T.grnM,background:T.grnL,color:T.grn})}/>
          {suggest!=null&&!row.alt_qty&&<span style={{fontSize:10,color:T.t4}}>{t("finance.suggest_suggested_ratio", { suggest, ratio })}</span>}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// PARTY-TO-PARTY (P2P) SETTLEMENT MODAL
// Ek party ka paisa doosri party ki dues chukata hai — no cash / bank
// movement, sirf do party ledger legs (backend POST /finance/p2p-settlements).
// Lean standalone modal (CreateTransactionModal bahut bada hai; ye alag flow
// hai — do party selects, impact preview, koi account/mop nahi).
// ══════════════════════════════════════════════════════════════════
function P2PSettlementModal({onClose,dbParties,dbProjects,pendingBills,onSaved,onGoStaffWallets}){
  const PARTY_NAMES=dbParties?.length?dbParties.map(p=>p.name):[];
  const PROJECTS=dbProjects?.length?dbProjects:[];
  const byName=(n)=>(dbParties||[]).find(p=>(p.name||"").toLowerCase().trim()===String(n||"").toLowerCase().trim())||null;

  const [payer,setPayer]=useState("");
  const [payee,setPayee]=useState("");
  const [amount,setAmount]=useState("");
  const [date,setDate]=useState(todayISO());
  const [project,setProject]=useState("");
  const [note,setNote]=useState("");
  const [linkedBill,setLinkedBill]=useState(null);   // {id, no, amount}
  const [ackAdvance,setAckAdvance]=useState(false);
  const [saving,setSaving]=useState(false);
  const [err,setErr]=useState("");
  const [done,setDone]=useState(false);
  const savingRef=useRef(false);

  const payerObj=byName(payer), payeeObj=byName(payee);
  const bothStaff=payerObj?.is_staff===1 && payeeObj?.is_staff===1;
  const amt=parseFloat(amount)||0;
  const samePartyErr=payer&&payee&&payerObj&&payeeObj&&payerObj.id===payeeObj.id;

  // Payee ke unpaid bills (Pending Payments source) — link karne par amount lock.
  const payeeBills=(pendingBills||[]).filter(b=>b.type==="bill" && (b.party||"").toLowerCase().trim()===String(payee||"").toLowerCase().trim());

  // Soft warning: payer ke paas itna balance nahi to advance me chala jayega.
  const payerBal=payerObj?Number(payerObj.balance)||0:0;        // display magnitude
  const overBalance=payerObj&&amt>0&&amt>payerBal;
  const canPreview=payerObj&&payeeObj&&!samePartyErr&&amt>0;

  const pickBill=(b)=>{
    if(linkedBill&&linkedBill.id===b.id){ setLinkedBill(null); return; }
    setLinkedBill({id:b.id,no:b.no,amount:b.amount});
    setAmount(String(b.amount));          // bill linked → amount locked (full settle)
  };

  const submit=async(force)=>{
    if(savingRef.current) return;
    if(!payerObj||!payeeObj){ setErr(t("finance.payer_aur_payee_dono_select_karein")); return; }
    if(samePartyErr){ setErr(t("finance.payer_aur_payee_alag_hone_chahiye")); return; }
    if(!(amt>0)){ setErr(t("finance.amount_daalein_positive")); return; }
    if(overBalance&&!ackAdvance){ setErr(t("finance.balance_advance_me_jaayega_confirm_checkbox")); return; }
    savingRef.current=true; setSaving(true); setErr("");
    try{
      const body={
        payer_party_id:payerObj.id, payee_party_id:payeeObj.id,
        amount:amt, date,
        project_id:null, project_name:project||null,
        settles_bill_id:linkedBill?linkedBill.id:null,
        note:note||null,
      };
      // project_id resolve — dbProjects is a name list, backend accepts name too;
      // send name only (project is reference-only on a settlement).
      if(force){ body.force_duplicate=true; body.force_reason="User confirmed possible duplicate settlement"; }
      const res=await api.post("/finance/p2p-settlements",body);
      if(res?.success===false){
        // Soft duplicate — reuse the app's force-confirm pattern.
        if(res.code==="DUPLICATE_SETTLEMENT"){
          savingRef.current=false; setSaving(false);
          const ok=await window.confirmAsync(res.message||"Ye settlement pehle ho chuka hai. Phir bhi banayein?");
          if(ok) return submit(true);
          return;
        }
        setErr(res.message||"Save failed"); setSaving(false); savingRef.current=false; return;
      }
      setDone(true);
      onSaved&&onSaved();
      setTimeout(()=>{ onClose&&onClose(); }, 1100);
    }catch(e){ setErr(e?.message||"Network error"); setSaving(false); savingRef.current=false; }
  };

  const inp={height:34,padding:"0 10px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:T.surface,color:T.t1,width:"100%"};
  const lbl=(t)=><label style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{t}</label>;

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:9000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <BackClose onClose={onClose}/>
      <div style={{background:T.surface,borderRadius:14,width:560,maxWidth:"96vw",maxHeight:"92vh",display:"flex",flexDirection:"column",boxShadow:"0 20px 60px rgba(0,0,0,0.3)",overflow:"hidden"}}>
        {/* Header */}
        <div style={{padding:"14px 20px",background:T.ind,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:"white"}}>{t("finance.party_to_party_settlement")}</div>
            <div style={{fontSize:11,color:"rgba(255,255,255,0.75)",marginTop:2}}>{t("finance.ek_party_ka_paisa_doosri_ki")}</div>
          </div>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.15)",border:"none",borderRadius:6,cursor:"pointer",color:"white",padding:"4px 8px",fontSize:13}}>✕</button>
        </div>

        {done?(
          <div style={{padding:"40px 20px",textAlign:"center"}}>
            <div style={{fontSize:34,marginBottom:8}}>✓</div>
            <div style={{fontSize:15,fontWeight:700,color:T.grn}}>{t("finance.settlement_save_ho_gaya")}</div>
          </div>
        ):(
        <div style={{padding:"16px 20px",display:"flex",flexDirection:"column",gap:14,overflowY:"auto"}}>
          {/* No-cash pill */}
          <div style={{display:"flex",alignItems:"center",gap:7,alignSelf:"flex-start",padding:"5px 12px",borderRadius:20,background:T.indL,border:`1px solid ${T.indM}`}}>
            <IcArrow size={13} color={T.ind}/>
            <span style={{fontSize:11,fontWeight:700,color:T.ind}}>{t("finance.no_cash_bank_movement")}</span>
          </div>

          {/* Payer + Payee */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div>
              {lbl("Payer — jiska paisa use hua")}
              <SearchSelect options={PARTY_NAMES} value={payer} onChange={setPayer} placeholder={t("finance.client_investor_staff")} accent={T.ind} compact/>
              <div style={{fontSize:10,color:T.t4,marginTop:4,lineHeight:1.35}}>{t("finance.client_investor_staff_advance_wala_vendor")}</div>
            </div>
            <div>
              {lbl("Payee — jisko paisa mila")}
              <SearchSelect options={PARTY_NAMES} value={payee} onChange={v=>{setPayee(v);setLinkedBill(null);}} placeholder={t("finance.vendor_sub_con")} accent={T.ind} compact/>
              <div style={{fontSize:10,color:T.t4,marginTop:4,lineHeight:1.35}}>{t("finance.jisko_paisa_mila_hamari_taraf_se")}</div>
            </div>
          </div>
          {samePartyErr&&<div style={{padding:"7px 11px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:7,color:T.red,fontSize:11.5,fontWeight:600}}>{t("finance.payer_aur_payee_alag_hone_chahiye")}</div>}

          {/* STATE 4 — staff↔staff → Wallet Transfer */}
          {bothStaff&&!samePartyErr?(
            <div style={{padding:"12px 14px",background:T.indL,border:`1px solid ${T.indM}`,borderRadius:9}}>
              <div style={{fontSize:12.5,fontWeight:700,color:T.ind,marginBottom:4}}>{t("finance.ye_entry_wallet_transfer_se_hogi")}</div>
              <div style={{fontSize:11.5,color:T.t2,lineHeight:1.45}}>{t("finance.dono_parties_staff_hain_wallet_balances")}</div>
              <button onClick={()=>{ onClose&&onClose(); onGoStaffWallets&&onGoStaffWallets(); }}
                style={{marginTop:10,padding:"8px 16px",borderRadius:7,background:T.ind,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:"pointer"}}>
               {t("finance.staff_wallets_me_jaayein")}
              </button>
            </div>
          ):(<>
          {/* Amount + Date */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div>
              {lbl("Amount (₹)")}
              <input type="number" value={amount} disabled={!!linkedBill}
                onChange={e=>setAmount(e.target.value)} placeholder="0"
                style={{...inp,background:linkedBill?T.surfaceB:T.surface,color:linkedBill?T.t3:T.t1}}
                onFocus={e=>{if(!linkedBill)e.target.style.borderColor=T.ind;}} onBlur={e=>e.target.style.borderColor=T.b1}/>
              {linkedBill&&<div style={{fontSize:10,color:T.ind,marginTop:4,fontWeight:600}}>{t("finance.bill_linked_amount_locked_full_settle")}</div>}
            </div>
            <div>
              {lbl("Date")}
              <input type="date" value={date} onChange={e=>setDate(e.target.value)} style={inp}
                onFocus={e=>e.target.style.borderColor=T.ind} onBlur={e=>e.target.style.borderColor=T.b1}/>
            </div>
          </div>

          {/* Project (optional) */}
          <div>
            {lbl("Project (optional)")}
            <SearchSelect options={PROJECTS} value={project} onChange={setProject} placeholder={t("finance.reference_project")} accent={T.ind} compact/>
          </div>

          {/* Settle against pending bill (payee) */}
          {payeeObj&&payeeBills.length>0&&(
            <div style={{border:`1px solid ${T.b1}`,borderRadius:9,overflow:"hidden"}}>
              <div style={{padding:"7px 12px",background:T.surfaceB,fontSize:10.5,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:"0.4px",borderBottom:`1px solid ${T.b1}`}}>{t("finance.settle_against_pending_bill_optional")}</div>
              {payeeBills.slice(0,6).map(b=>{
                const on=linkedBill&&linkedBill.id===b.id;
                return(
                  <button key={b.id} onClick={()=>pickBill(b)}
                    style={{width:"100%",display:"flex",alignItems:"center",gap:10,padding:"9px 12px",border:"none",borderBottom:`1px solid ${T.b1}`,background:on?T.indL:T.surface,cursor:"pointer",textAlign:"left"}}>
                    <span style={{width:16,height:16,borderRadius:4,border:`2px solid ${on?T.ind:T.b2}`,background:on?T.ind:"white",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",color:"white",fontSize:10,fontWeight:800}}>{on?"✓":""}</span>
                    <div style={{flex:1}}>
                      <div style={{fontSize:12,fontWeight:600,color:T.t1}}>{b.no}</div>
                      <div style={{fontSize:10.5,color:T.t4}}>{b.project||"—"}{b.date?` · ${b.date}`:""}</div>
                    </div>
                    <div style={{fontSize:12.5,fontWeight:700,color:T.t2}}>₹{Number(b.amount).toLocaleString("en-IN")}</div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Note */}
          <div>
            {lbl("Note (optional)")}
            <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder={t("finance.kyun_kaise_settle_hua")}
              style={{width:"100%",height:56,padding:"8px 10px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:T.surface,color:T.t1,resize:"none"}}
              onFocus={e=>e.target.style.borderColor=T.ind} onBlur={e=>e.target.style.borderColor=T.b1}/>
          </div>

          {/* Impact preview */}
          {canPreview&&(
            <div style={{border:`1px solid ${T.indM}`,borderRadius:9,overflow:"hidden"}}>
              <div style={{padding:"7px 12px",background:T.indL,fontSize:10.5,fontWeight:700,color:T.ind,textTransform:"uppercase",letterSpacing:"0.4px"}}>{t("finance.iska_asar")}</div>
              <div style={{padding:"4px 12px"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:`1px solid ${T.b1}`}}>
                  <span style={{fontSize:12,color:T.t2}}><b>{payerObj.name}</b> <span style={{color:T.t4}}>{t("finance.payer")}</span> {t("finance.receivable")}</span>
                  <span style={{fontSize:12.5,fontWeight:700,color:T.grn}}>−₹{amt.toLocaleString("en-IN")}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:`1px solid ${T.b1}`}}>
                  <span style={{fontSize:12,color:T.t2}}>
                    <b>{payeeObj.name}</b> <span style={{color:T.t4}}>{t("finance.payee")}</span> {t("finance.dash_payable")}
                    {linkedBill&&<span style={{marginLeft:6,fontSize:10,fontWeight:700,color:T.ind,background:T.indL,border:`1px solid ${T.indM}`,padding:"1px 6px",borderRadius:8}}>{t("finance.no_paid", { no: linkedBill.no })}</span>}
                  </span>
                  <span style={{fontSize:12.5,fontWeight:700,color:T.grn}}>−₹{amt.toLocaleString("en-IN")}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0"}}>
                  <span style={{fontSize:12,color:T.t4}}>{t("finance.company_cash_bank")}</span>
                  <span style={{fontSize:12,fontWeight:600,color:T.t4}}>{t("finance.no_change")}</span>
                </div>
              </div>
            </div>
          )}

          {/* TDS — paisa hamare khaate se nahi gaya, par thekedar ko mila to ginti hai */}
          {canPreview&&<PayWatchHint partyId={payeeObj.id} amount={amt} date={date} mop="adjust"/>}

          {/* Soft balance warning */}
          {overBalance&&(
            <div style={{padding:"10px 12px",background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:9}}>
              <div style={{fontSize:11.5,color:T.amb,fontWeight:600,lineHeight:1.45}}>{t("finance.name_ka_balance_sirf_payerbal_hai", { name: payerObj.name, payerBal: payerBal.toLocaleString("en-IN"), amt: amt.toLocaleString("en-IN") })}</div>
              <label style={{display:"flex",alignItems:"center",gap:8,marginTop:8,cursor:"pointer"}}>
                <input type="checkbox" checked={ackAdvance} onChange={e=>setAckAdvance(e.target.checked)} style={{width:15,height:15,cursor:"pointer",accentColor:T.amb}}/>
                <span style={{fontSize:11.5,fontWeight:600,color:T.t2}}>{t("finance.samajh_gaya_phir_bhi_continue")}</span>
              </label>
            </div>
          )}

          {err&&<div style={{padding:"8px 12px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:7,color:T.red,fontSize:12,fontWeight:600}}>{err}</div>}
          </>)}
        </div>
        )}

        {/* Footer */}
        {!done&&!bothStaff&&(
          <div style={{padding:"12px 20px",borderTop:`1px solid ${T.b1}`,display:"flex",justifyContent:"flex-end",gap:8,background:T.surfaceB,flexShrink:0}}>
            <button onClick={onClose} style={{padding:"8px 18px",borderRadius:7,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
            <button onClick={()=>submit(false)} disabled={saving||!canPreview||(overBalance&&!ackAdvance)}
              style={{padding:"8px 22px",borderRadius:7,background:(saving||!canPreview||(overBalance&&!ackAdvance))?T.t4:T.ind,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:(saving||!canPreview||(overBalance&&!ackAdvance))?"not-allowed":"pointer"}}>
              {saving?t("common.saving"):t("finance.save_settlement")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Search jo rakam aur tareekh dono samajhti hai ──────────────────
// Pehle Fin Activity / Cash Book ki search sirf party + narration par
// chalti thi. "5000" likhne par ₹5,000 wali entry nahi milti thi (sirf wo
// milti jiske note me "5000" likha ho), aur "4/6/25" par kuch bhi nahi.
//
// Ab teen tarah se dhoondhti hai:
//   1. RAKAM  — sirf ank (₹ , . space chalega): amount se exact ya shuruaat
//      se milaan. "5000" → ₹5,000 aur ₹5,00,000 (prefix), par ₹45,000 nahi.
//      Typing ke saath dayra apne aap chhota hota jaata hai.
//   2. TAREEKH — 4/6/25, 04-06-2025, 2025-06-04, "4 jun", "jun 2026".
//   3. TEXT    — pehle jaisa: party, narration, note, project...
// Ank wali query text me bhi mil sakti hai ("Bobcat 5000 sqft"), isliye
// rakam na milne par text bhi dekha jaata hai — purana vyavhaar bacha rehta.
const MONTHS_SHORT = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];

// "₹5,000.00" / "5000" → "5000". Ank ke alawa kuch ho to null.
function amountNeedle(raw) {
  const s = String(raw).trim().replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return s.replace(/\.0*$/, "");
}

function looksLikeDate(raw) {
  const s = String(raw).trim();
  return /^\d{1,4}[/\-.]\d{1,2}([/\-.]\d{1,4})?$/.test(s)      // 4/6/25, 2025-06-04, 4/6
      || /^\d{1,2}\s+[a-z]{3,9}(\s+\d{2,4})?$/i.test(s)          // 4 jun 2026
      || /^[a-z]{3,9}\s+\d{2,4}$/i.test(s);                      // jun 2026
}

// ds = YYYYMMDD integer (mapTxn isi ko sort key banata hai).
function dateHaystack(ds) {
  const n = Number(ds) || 0;
  if (n < 10000000) return "";
  const Y = Math.floor(n / 10000), M = Math.floor(n / 100) % 100, D = n % 100;
  if (M < 1 || M > 12) return "";
  const p = (x) => String(x).padStart(2, "0");
  const yy = String(Y).slice(-2), mon = MONTHS_SHORT[M - 1];
  return [
    `${Y}/${p(M)}/${p(D)}`,
    `${D}/${M}/${Y}`, `${p(D)}/${p(M)}/${Y}`,
    `${D}/${M}/${yy}`, `${p(D)}/${p(M)}/${yy}`,
    `${D} ${mon} ${Y}`, `${p(D)} ${mon} ${Y}`, `${mon} ${Y}`, `${mon} ${yy}`,
  ].join(" | ");
}

// Ek row is search se milti hai ya nahi. `texts` = jin field me text dhoondhna hai.
function txnMatchesSearch(raw, { texts = [], amount = null, ds = null }) {
  const needle = String(raw || "").trim().toLowerCase();
  if (!needle) return true;

  const amt = amountNeedle(needle);
  if (amt !== null && amount != null) {
    const n = Math.abs(Number(amount) || 0);
    const plain = String(Math.round(n * 100) / 100);
    if (plain === amt || plain.startsWith(amt)) return true;
  }

  if (ds != null && looksLikeDate(needle)) {
    const norm = (s) => s.replace(/[-.]/g, "/");
    if (norm(dateHaystack(ds)).includes(norm(needle))) return true;
  }

  return texts.some((v) => v && String(v).toLowerCase().includes(needle));
}

// ── Party ledger ki chhanni — EK jagah ──────────────────────────────
// Screen ka footer, CSV aur PDF teeno isi se chalte hain. Pehle chhanni
// sirf render ke andar thi: filter lagane par CR/DR wahi poore ledger ke
// dikhte rehte the, aur export hamesha saari entry de deta tha.
// GRN issue ka type — wire value English hi rehti hai. "Weighbridge" (9 Oct
// 2026) server khud banata hai: kaante / site ke nishaan (plate nahi dikhi, AI
// ka padha badla, gadi no. badla …) bill se pehle dikhein — iska naam bhasha me.
// "Receiving" (10 Oct 2026, E) — bina gadi wali GRN par dohra rec slip, server ka.
const issueTypeLabel=(ty)=>ty==="Weighbridge"?t("grn_issue.type_weighbridge"):ty==="Receiving"?t("grn_issue.type_receiving"):ty;
const LEDGER_TYPE_LABELS={"material_purchase":"Material Purchase","payment":"Payment Made","party_payment":"Payment Made","receipt":"Payment Received","subcon_expense":"Sub-Con Bill","site_expense":"Site Expense","sales_invoice":"Sales Invoice","ra_bill":"RA Bill","emd_forfeit":"EMD Forfeit","bank_transfer":"Bank Transfer","advance_payment":"Advance","petty_cash":"Petty Cash","settle_in":"Settlement","settle_out":"Settlement"};
// Subcon ko diya diesel (fuel ki katauti) — type material_return, par "Material
// Return" padhna galat lagta; server display_type="fuel_given" bhejta hai.
// Wallet ke mobile "Material" tab se kharida material — type site_expense, par
// khaate me "Material Purchase" (server display_type="wallet_material").
// Ledger ki row, Type filter aur Excel — teeno yahi label padhte hain.
const ledgerLabelOf=(txn)=>txn.tripBillId!=null?t("tripbill.ledger_label")
  :txn.expenseMode==="party_charge"?t("pch.label")
  :txn.expenseMode?t("cexp.label")
  :txn.displayType==="fuel_given"?t("finance.fuel_given_label")
  // Thekedar ka TDS (8 Dec 2026): bill / payment par kata, challan se jama
  :txn.txnType==="tds_cut"?t("tdsc.ty_cut"):txn.txnType==="tds_deposit"?t("tdsc.ty_deposit")
  :(LEDGER_TYPE_LABELS[txn.displayType==="wallet_material"?"material_purchase":txn.txnType]||txn.type||txn.txnType||"Transaction");
const ledgerProjOf=(txn)=>txn.project||txn.project_name||"";
// f = {q, type, proj, from, to}
const ledgerFilterOn=(f)=>!!((f.q||"").trim()||f.type!=="All"||f.proj!=="All"||f.from||f.to);
const applyLedgerFilter=(rows,f)=>{
  const lq=(f.q||"").trim().toLowerCase();
  const fromT=f.from?new Date(f.from).getTime():null;
  const toT=f.to?new Date(f.to+"T23:59:59").getTime():null;
  return rows.filter(txn=>{
    if(f.type!=="All"&&ledgerLabelOf(txn)!==f.type) return false;
    if(f.proj!=="All"&&ledgerProjOf(txn)!==f.proj) return false;
    if(fromT||toT){const d=new Date(txn.dateRaw||txn.date).getTime(); if(!isNaN(d)){ if(fromT&&d<fromT) return false; if(toT&&d>toT) return false; }}
    if(lq){const hay=[txn.date,ledgerProjOf(txn),txn.note,ledgerLabelOf(txn),String(txn.amount||""),fmtN(txn.amount||0)].join(" ").toLowerCase(); if(!hay.includes(lq)) return false;}
    return true;
  });
};
// CR = hum unpar (ledSign<0), DR = wo hum par (ledSign>0)
const ledgerCRDR=(rows)=>({
  cr: rows.reduce((s,r)=>s+((r.ledSign||0)<0?(r.amount||0):0),0),
  dr: rows.reduce((s,r)=>s+((r.ledSign||0)>0?(r.amount||0):0),0),
});

// "party nahi mili?" escape hatch on the payment pickers. Dropdown ke
// theek pehle ek chhota square "+" — text link neeche latakne se form ki
// line toot jati thi.
function AddPartyBtn({onClick}){
  // Server (/finance/parties) jise mana karega use "+" dikhana hi kyun.
  if(!canAny(PARTY_ROWS,"create")) return null;
  return (
    <button type="button" onClick={onClick} title={t("finance.nayi_party_library_me_add")}
      style={{width:32,height:32,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",
        borderRadius:6,border:`1.5px solid ${T.bluM}`,background:T.bluL,color:T.blu,
        fontSize:17,fontWeight:700,lineHeight:1,cursor:"pointer",fontFamily:"inherit",padding:0}}
      onMouseEnter={e=>e.currentTarget.style.background=T.blu+"22"}
      onMouseLeave={e=>e.currentTarget.style.background=T.bluL}>
      +
    </button>
  );
}

function CreateTransactionModal({type,onClose,preParty,dbParties,dbAccounts,dbProjects,projectIdByName,onSaved,onPartyAdded,prefillGRN,settlesRef,lockParty,lockProject,preProject,projectId,preRaBillId}){
  // Reference the module-scope constants (renamed to keep call sites
  // unchanged — saves dozens of touch-ups below).
  const MAT_HEADS = MAT_HEADS_CONST;
  const UNITS     = UNITS_CONST;
  const INV_UNITS = INV_UNITS_CONST;
  const ACCOUNTS_LIST=dbAccounts?.length?dbAccounts.map(a=>a.name):[];
  const MOPS_LIST=["Cash","Cheque","Bank Transfer","UPI","NEFT"];
  const WORK_TYPES=["Plastering","Brickwork","Concrete Casting","Tile Laying","Electrical Work","Plumbing","Bar Bending","Painting","Waterproofing","Flooring","Carpentry","False Ceiling","Other"];
  const PROJECTS_LIST=dbProjects?.length?dbProjects:[];
  // Case-insensitive type matching — DB has mixed casing ("client", "Supplier", "subcontractor", "Labour Vendor")
  const _ptype = (p) => String(p?.type||"").toLowerCase().trim();
  // ── Multi-role aware membership ──────────────────────────────────
  // A party can hold several roles (parties.roles = comma-separated
  // canonical keys). A material vendor that's ALSO a subcontractor must
  // appear in BOTH the material-bill AND the sub-con picker. Check the
  // roles field first, fall back to legacy `type` for un-migrated rows.
  const _ROLE_ALIAS = {
    "material vendor":"material_vendor","material supplier":"material_vendor","material_supplier":"material_vendor","supplier":"material_vendor","vendor":"material_vendor","other vendor":"material_vendor",
    "client":"client","subcontractor":"subcontractor","sub-contractor":"subcontractor","sub-con":"subcontractor","subcon":"subcontractor","contractor":"subcontractor",
    "labour vendor":"labour_vendor","labor vendor":"labour_vendor","transporter":"transporter","consultant":"consultant","staff":"staff",
    // Onsite ke baaki shabd — greenbox bhilai ka data wahin se aaya hai
    "customer":"client","labour contractor":"subcontractor","labor contractor":"subcontractor","equipment supplier":"equipment_vendor",
    // Machine hire — kept out of material_vendor on purpose: an equipment
    // vendor must not show up in the material-bill picker.
    "equipment":"equipment_vendor","equipment vendor":"equipment_vendor","machinery":"equipment_vendor",
  };
  const _canon = (v) => { const k=String(v||"").toLowerCase().trim(); return _ROLE_ALIAS[k]||k; };
  const _phasRole = (p, roleKey) => {
    const want = _canon(roleKey);
    if (p?.roles) {
      for (const r of String(p.roles).split(",")) if (_canon(r) === want) return true;
    }
    return _canon(p?.type) === want;
  };
  const CLIENT_LIST=dbParties?.length?dbParties.filter(p=>_phasRole(p,"client")).map(p=>p.name):[];
  const SUPPLIER_LIST=dbParties?.length?dbParties.filter(p=>_phasRole(p,"material_vendor")).map(p=>p.name):[];
  const SUBCON_LIST=dbParties?.length?dbParties.filter(p=>_phasRole(p,"subcontractor")).map(p=>p.name):[];
  // Staff parties — internal users with a wallet row (parties.is_staff=1).
  // Treated as party-equivalent for both inflow (Payment Received = admin
  // receives from a staff wallet, e.g. reimbursement / wallet drain) and
  // outflow (Payment Made = admin tops up staff wallet). Sourced primarily
  // from dbParties; /payroll/staff is the legacy fallback for users
  // whose party row hasn't been backfilled yet.
  const STAFF_PARTY_LIST = dbParties?.length
    ? dbParties.filter(p=>p.is_staff===1).map(p=>p.name)
    : [];
  const [staffList,setStaffList]=useState([]);
  useEffect(()=>{ api.get("/payroll/staff").then(r=>{ if(r?.success&&Array.isArray(r.data)) setStaffList(r.data.map(s=>s.name)); }).catch(()=>{}); },[]);
  const STAFF_MERGED = [...new Set([...STAFF_PARTY_LIST, ...staffList])];
  const ALL_PARTIES=dbParties?.length?dbParties.map(p=>p.name):[...CLIENT_LIST,...SUPPLIER_LIST,...SUBCON_LIST];

  // Pre-defined material library — now reference the module-scope copy.
  const MATERIAL_LIBRARY = MATERIAL_LIBRARY_CONST;

  const isBankTransfer=type==="Bank Transfer";
  const isPayment=["Payment Received","Payment Made","Petty Cash Expense","Advance Payment","Journal Entry","Credit Note"].includes(type);
  const isMaterial=type==="Material Purchase Bill";
  const isSubcon=type==="Sub-Con Bill";
  const isInvoice=type==="Sales Invoice";
  // Site Expense (Petty Cash) — no fixed party master, recipient is free-text.
  // Bill heads to Site Expense regardless of who received the cash.
  const isSiteExpense=type==="Petty Cash Expense";
  // Company kharcha kis city ka. Project ka paisa apne aap city me aata hai
  // (project → city); poochna sirf tab jab project nahi aur entry asli
  // bill/kharcha ho. Payment/receipt/transfer par nahi — unki city unke bill
  // se nikalti hai. Default server deta hai (ek hi city / pichhli baar wali /
  // user ke project ki city); kuch pakka na ho to khud chunna padta hai.
  const [cityList,setCityList]=useState([]);
  const [cityChoice,setCityChoice]=useState("");    // "" = chuna nahi · "central" · city id
  const [cityErr,setCityErr]=useState(false);
  useEffect(()=>{
    let alive=true;
    api.get("/library/cities/my-default").then(r=>{
      if(!alive||!r?.success) return;
      setCityList(r.data?.cities||[]);
      if(r.data?.default_city_id) setCityChoice(String(r.data.default_city_id));
    }).catch(()=>{});
    return ()=>{alive=false;};
  },[]);

  // Paid To list (or Received From for inflows):
  //  - Payment Received → Clients + Staff (admin can receive money back
  //                       from a staff wallet — reimbursement / drain)
  //  - Sales Invoice    → Clients only (only clients get billed)
  //  - Material Purchase Bill → Vendors (Supplier)
  //  - Sub-Con Bill           → Subcontractors
  //  - Payment Made / Advance Payment → Vendor + Subcon + Staff
  //  - Site Expense → free text, no dropdown
  //  - else → all parties (legacy fallback)
  // STAFF_MERGED prefers dbParties.is_staff=1 (live), falls back to
  // /payroll/staff for staff without a party row yet.
  // Payment Received / Made are generic cash movements — money can come from
  // or go to ANY party (client, vendor, subcon, staff), not just the "expected"
  // type. Restricting these hid valid counterparties (e.g. a company with no
  // clients saw only staff under "Received From"). Show all parties + staff.
  // Party added from inside this modal — money can arrive from someone who
  // isn't in the library yet, and making the user abandon a half-typed entry
  // to go create them is where receipts get skipped. Saved to the library like
  // any other party; also held locally so the dropdown shows it at once.
  const [showNewParty,setShowNewParty]=useState(false);
  const [extraParties,setExtraParties]=useState([]);
  const saveNewParty=async(p)=>{
    const payload={name:p.name,type:p.type,roles:p.roles,phone:p.phone||null,
      ...(p.category_ids?{category_ids:p.category_ids}:{}),
      opening_balance:p.balance||0,balance_type:p.balType||null};
    try{
      let r=await api.post("/finance/parties",payload);
      if(r?.code==="duplicate_party"){
        const ok=await window.confirmAsync(r.message+" — kya yeh ALAG insaan/firm hai jiska naam same hai?");
        if(!ok) return;
        r=await api.post("/finance/parties",{...payload,force:true});
      }
      if(r?.success===false){ window.alert(r.message||"Party save nahi hui"); return; }
      setExtraParties(prev=>[...new Set([...prev,p.name])]);
      setParty(p.name);
      onPartyAdded&&onPartyAdded();
    }catch(e){ window.alert(e?.message||"Party save nahi hui"); }
  };
  const PAYABLE_LIST=[...new Set([...ALL_PARTIES,...STAFF_MERGED,...extraParties])];
  const RECEIVABLE_LIST=[...new Set([...ALL_PARTIES,...STAFF_MERGED,...extraParties])];
  const partyOptions=type==="Payment Received"?RECEIVABLE_LIST
    :isInvoice?CLIENT_LIST
    :isMaterial?SUPPLIER_LIST
    :isSubcon?SUBCON_LIST
    :(type==="Payment Made"||type==="Advance Payment")?PAYABLE_LIST
    :isSiteExpense?[] // free-text input — dropdown disabled
    :ALL_PARTIES;

  // ── core state ──────────────────────────────────────────────
  const _today = todayISO();
  const [billDate,setBillDate]=useState(_today);
  const [delivDate,setDelivDate]=useState(prefillGRN?.deliveryDate||_today);
  // Delivery issues jo is bill ke GRNs par khule hain. Default sab TICKED —
  // jo problem hum pakadne ki koshish kar rahe hain wahi ye hai ki issue
  // chhoot jaaye; chhupane ke liye finance ko jaanbujh kar untick karna pade.
  const grnIssueList = prefillGRN?.issues || [];
  const [flaggedIssues,setFlaggedIssues]=useState(()=>new Set(grnIssueList.map(i=>i.id)));
  // prefillGRN = {grnId, grnNumber, vendor, deliveryDate, project, items:[{name,qty,unit,head}]}
  const [party,setParty]=useState(prefillGRN?.vendor||preParty||"");
  // Project default: bills / GRN-prefilled forms keep project-level (their
  // semantics demand project attribution); pure payments default to
  // company-level ("" = no project). Staff payee → forced company-level
  // (handled in render + payload below). preProject prop wins when set
  // (used when modal is opened from inside a specific project context).
  const _projectDefault = preProject
    || prefillGRN?.project
    || (isMaterial || isSubcon ? (PROJECTS_LIST[0] || "") : "");
  const [project,setProject]=useState(_projectDefault);
  // Company ki koi city hi na ho to poochne ko kuch nahi — Central.
  const showCity=!project&&(isMaterial||isSubcon||isSiteExpense)&&cityList.length>0;
  // GRN-prefilled fields are locked (vendor / project / delivery date / material+qty).
  // When opened from Project Detail's Party tab, lockParty + lockProject
  // pin those same fields without the GRN link — same readonly UI.
  const isFromGRN = !!prefillGRN;
  const partyLocked = isFromGRN || !!lockParty;
  const projectLocked = isFromGRN || !!lockProject;
  const lockTag = (locked) => locked && !isFromGRN ? " (locked)" : isFromGRN ? " (from GRN)" : "";
  const grnItemCount = (prefillGRN?.items?.length)||0;
  const [account,setAccount]=useState(ACCOUNTS_LIST[0]);
  const [toAccount,setToAccount]=useState(ACCOUNTS_LIST[1]);
  const [mop,setMop]=useState(MOPS_LIST[0]);
  const [note,setNote]=useState("");
  // Pre-fill amount from settlesRef (e.g. "Pay" button on Pending Payments)
  const [payAmt,setPayAmt]=useState(settlesRef?.amount?String(settlesRef.amount):"");
  // GST bill (3 Dec 2026) — vendor mahine me jitna PAID hua uska GST bill deta hai.
  // Sirf party ko paisa bahar (Payment Made / Advance Payment). Jab tak user ne
  // Haan/Nahi ya amount nahi chhua, default niyam chalta hai (server wala hi):
  // vendor Regular ya type tay nahi ('unset') + khaata bank + mode cash nahi →
  // poora amount, warna 0.
  const isGstPayOut=type==="Payment Made"||type==="Advance Payment";
  const [gstTouched,setGstTouched]=useState(false);
  const [gstOnPick,setGstOnPick]=useState(false);
  const [gstAmtPick,setGstAmtPick]=useState(null);   // null = poora payment amount
  // GST Phase E (5 Dec 2026): vendor ka GST bill isi entry ke saath — Material
  // Purchase Bill aur Petty Cash. Patti + hisaab components/GstBillStrip.js me.
  const [gstInv,setGstInv]=useState(()=>gstInit());
  // Thekedar ka TDS (8 Dec 2026) — Sub-Con Bill aur thekedar ko bank payment. Hamesha "Nahi"
  // se; patti + hisaab components/TdsStrip.js me. Server: utils/tdsCut.js.
  const [tdsV,setTdsV]=useState(()=>tdsInit());
  // Petty Cash (28 Nov 2026) — mobile wallet ke "Site kharch" jaisa: Quick / Material
  // tab, party Library se YA likha naam, material ki line (stock me jaati hain),
  // "Actual paid" (round-off / discount) aur dukaan ki parchi ki photo se bharna.
  const [peTab,setPeTab]=useState("quick");
  const [pePartyMode,setPePartyMode]=useState("text");   // text = likha naam · lib = Library party
  const [peLines,setPeLines]=useState(()=>[{k:1,material:"",material_id:null,qty:"",unit:"Nos",rate:""}]);
  const [peActual,setPeActual]=useState("");
  const [peSlip,setPeSlip]=useState({busy:false,msg:"",err:false});
  const peSlipRef=useRef(null);
  // Slip padhna (AI) premium — band company me "Slip ki photo se bharo" ki poori patti hi nahi (lines haath se).
  const [peSlipOffSeen,setPeSlipOffSeen]=useState(false);   // server ne SLIP_READ_OFF kaha
  const peSlipOn=!peSlipOffSeen&&slipReadOn();
  const peLive=peLines.filter(l=>String(l.material||"").trim()&&Number(l.qty)>0);
  const peTotal=Math.round(peLive.reduce((a,l)=>a+(Number(l.qty)||0)*(Number(l.rate)||0),0)*100)/100;
  const peMat=type==="Petty Cash Expense"&&peTab==="material";
  // Kharcha head (Library → Expense Heads) — optional, dono tab me
  const [peHeads,setPeHeads]=useState(null);
  const [peHead,setPeHead]=useState("");
  useEffect(()=>{
    if(type!=="Petty Cash Expense"||peHeads) return;
    api.get("/library/expense-heads").then(r=>setPeHeads(r&&r.success?(r.data||[]).filter(h=>Number(h.is_active)!==0):[])).catch(()=>setPeHeads([]));
  },[type,peHeads]);
  const [saved,setSaved]=useState(false);

  // ── Payment allocation (settle against outstanding bills) ─────
  // For "Payment Made", once a party is chosen we fetch their outstanding
  // payables (vendor bills / staff reimbursements). Default = auto-FIFO the
  // amount over the oldest; user can switch to manual and tick/edit per bill.
  const [outstanding,setOutstanding]=useState([]);      // [{target_type,target_id,label,date,remaining,...}]
  const [allocAuto,setAllocAuto]=useState(true);
  const [allocPick,setAllocPick]=useState({});          // target_id → typed amount (manual mode)
  const isPaymentMade = type==="Payment Made";
  const isPaymentReceived = type==="Payment Received";
  // A payment settles what we OWE (vendor bills / staff reimbursements); a
  // receipt settles what they owe US (client invoices). Same picker, both ways.
  const allocEnabled = isPaymentMade || isPaymentReceived;
  const allocSide = isPaymentReceived ? "receivable" : "payable";
  const payPartyObj = useMemo(()=>(dbParties||[]).find(p=>(p.name||"").toLowerCase().trim()===String(party||"").toLowerCase().trim()),[dbParties,party]);
  useEffect(()=>{
    if(!(allocEnabled && payPartyObj?.id)){ setOutstanding([]); setAllocPick({}); return; }
    let alive=true;
    api.get(`/finance/parties/${payPartyObj.id}/outstanding?side=${allocSide}`)
      .then(r=>{ if(alive&&r?.success) setOutstanding(r.data?.items||[]); })
      .catch(()=>{ if(alive) setOutstanding([]); });
    return ()=>{alive=false;};
  },[allocEnabled,allocSide,payPartyObj?.id]);
  // Auto-FIFO preview: how much of `payAmt` lands on each outstanding bill.
  const allocPreview = useMemo(()=>{
    const amt=Number(payAmt)||0;
    if(!outstanding.length) return {map:{},allocated:0,advance:amt};
    const map={};
    if(allocAuto){
      let left=amt;
      for(const it of outstanding){ if(left<=0.005) break; const take=Math.min(left,it.remaining); if(take>0.005){ map[it.target_id]=Math.round(take*100)/100; left=Math.round((left-take)*100)/100; } }
      const allocated=Object.values(map).reduce((s,v)=>s+v,0);
      return {map,allocated:Math.round(allocated*100)/100,advance:Math.round((amt-allocated)*100)/100};
    }
    // manual: clamp each typed amount to its remaining
    let allocated=0;
    for(const it of outstanding){ const v=Math.min(Number(allocPick[it.target_id])||0,it.remaining); if(v>0.005){ map[it.target_id]=Math.round(v*100)/100; allocated+=v; } }
    return {map,allocated:Math.round(allocated*100)/100,advance:Math.round((amt-allocated)*100)/100};
  },[payAmt,outstanding,allocAuto,allocPick]);

  // ── invoice state ────────────────────────────────────────────
  const [invMode,setInvMode]=useState("fresh");
  const [invoiceNo,setInvoiceNo]=useState(t("finance.inv_no_auto"));  // asli number save par backend deta hai
  const _today15 = (() => { const d = new Date(); d.setDate(d.getDate()+15); return isoDate(d); })();
  const [dueDate,setDueDate]=useState(_today15);

  // ── Material Bill: payment due date (default = bill_date + party.credit_days) ──
  const partyObj = useMemo(()=>(dbParties||[]).find(p=>(p.name||"").toLowerCase().trim()===String(party||"").toLowerCase().trim()),[dbParties,party]);
  // Safety: if user switches the payee to a staff after picking a project,
  // auto-clear the project — wallet ops are always company-level.
  useEffect(()=>{
    if (partyObj?.is_staff===1 && project) setProject("");
  }, [partyObj, project]);
  // ── Tender RA bill attribution (Payment Received only) ──────────
  // A receipt against a tender is linked to the RA bill it settles by id, so
  // the tender's Received/Balance is a real join — not a guess from the
  // description text. Purely optional: plain receipts leave it unset.
  const [raBills,setRaBills]=useState([]);
  const [raBillId,setRaBillId]=useState(preRaBillId||null);
  useEffect(()=>{
    if(type!=="Payment Received"||!partyObj?.id){ setRaBills([]); return; }
    let dead=false;
    api.get(`/tenders/ra-bills/open?party_id=${partyObj.id}`)
      .then(r=>{ if(!dead&&r?.success&&Array.isArray(r.data)) setRaBills(r.data); })
      .catch(()=>{ if(!dead) setRaBills([]); });
    return ()=>{ dead=true; };
  },[type,partyObj?.id]);
  // Party changed away from the preselected bill's party → drop the stale link.
  useEffect(()=>{
    if(raBillId&&raBills.length&&!raBills.some(b=>b.id===raBillId)) setRaBillId(null);
  },[raBills,raBillId]);

  const partyCreditDays = parseInt(partyObj?.credit_days)||7;
  const [payDueDate,setPayDueDate]=useState(()=>{
    const d=new Date(); d.setDate(d.getDate()+7);
    return isoDate(d);
  });
  const [payDueDirty,setPayDueDirty]=useState(false);
  // Auto-recompute payDueDate when bill date or party credit_days change (unless user edited it)
  useEffect(()=>{
    if(payDueDirty) return;
    if(!billDate) return;
    const d=new Date(billDate);
    if(isNaN(d.getTime())) return;
    d.setDate(d.getDate()+partyCreditDays);
    setPayDueDate(isoDate(d));
  // eslint-disable-next-line
  },[billDate,partyCreditDays,party]);

  // ── linked Payment IN (invoice → received same time) ─────────
  const [payInLinked,setPayInLinked]=useState(false);
  const [payInAcc,setPayInAcc]=useState(ACCOUNTS_LIST[0]);
  const [payInMop,setPayInMop]=useState("Bank Transfer");
  const [payInAmt,setPayInAmt]=useState("");
  const [payInDate,setPayInDate]=useState(_today);

  // ── linked Payment OUT (subcon bill → paid same time) ────────
  const [payOutLinked,setPayOutLinked]=useState(false);
  const [payOutAcc,setPayOutAcc]=useState(ACCOUNTS_LIST[0]);
  const [payOutMop,setPayOutMop]=useState(MOPS_LIST[0]);
  const [payOutAmt,setPayOutAmt]=useState("");
  const [payOutDesc,setPayOutDesc]=useState("");
  const [payOutDate,setPayOutDate]=useState(_today);

  // ── BOQ items (invoice) ───────────────────────────────────────
  // When projectId is provided (project-level Transaction tab), fetch real
  // estimate items via API. Otherwise fall back to mock data for company-level.
  const _MOCK_BOQ_ITEMS=[
    {id:1,work:"Foundation Work",desc:t("finance.pcc_m15_rcc_m25_footings"),unit:"Sqft",boqQty:1500,rate:220,billed:0},
    {id:2,work:"Column & Beam",desc:t("finance.rcc_columns_gf_to_ff_m25"),unit:"Nos",boqQty:24,rate:8500,billed:0},
    {id:3,work:"Brickwork GF",desc:t("finance.9_inch_brick_wall_ground_floor"),unit:"Sqft",boqQty:2400,rate:160,billed:0},
    {id:4,work:"Roof Slab GF",desc:t("finance.rcc_m25_slab_5_inch_thick"),unit:"Sqft",boqQty:1500,rate:180,billed:1500},
    {id:5,work:"Plaster External",desc:t("finance.cm_1_4_external_walls"),unit:"Sqft",boqQty:3200,rate:55,billed:0},
    {id:6,work:"Plaster Internal",desc:t("finance.cm_1_5_internal_walls_all"),unit:"Sqft",boqQty:5800,rate:45,billed:0},
    {id:7,work:"Flooring GF",desc:t("finance.vitrified_tiles_60x60_with_bedding"),unit:"Sqft",boqQty:1500,rate:85,billed:0},
    {id:8,work:"Electrical Works",desc:t("finance.point_wiring_db_mains"),unit:"Point",boqQty:42,rate:2200,billed:0},
  ];
  // null = still loading, [] = no estimate on project, [...] = real items
  const [realBoqItems, setRealBoqItems] = useState(null);

  // BOQ-linked invoicing is not offered from this modal any more — it belongs to
  // the Estimate flow, which tracks cumulative billed qty and blocks over-billing.
  // Flipping this back on also re-enables the mode toggle option below.
  const BOQ_INVOICING_HERE = false;

  useEffect(()=>{
    if(!BOQ_INVOICING_HERE || !isInvoice || !projectId){ setRealBoqItems(null); return; }
    setRealBoqItems(null); // loading
    api.get("/customer-estimates?project_id=" + projectId)
      .then(async r=>{
        if(!r?.success || !Array.isArray(r.data) || !r.data.length){
          setRealBoqItems([]); return;
        }
        // Fetch full detail for all estimates on this project, flatten items
        const details = await Promise.all(
          r.data.map(est =>
            api.get("/customer-estimates/" + est.id)
              .then(d => d?.success ? d.data : null)
              .catch(()=>null)
          )
        );
        const mapped = [];
        for(const est of details.filter(Boolean)){
          const allItems = [...(est.unsectioned||[])];
          for(const sec of (est.sections||[])) allItems.push(...(sec.items||[]));
          for(const it of allItems){
            if(it.is_active === 0 || it.is_active === false) continue;
            mapped.push({
              id:      it.id,
              work:    it.description || "",
              desc:    "",
              unit:    it.unit || "",
              boqQty:  parseFloat(it.qty  || 0),
              rate:    parseFloat(it.rate || 0),
              billed:  0,
            });
          }
        }
        setRealBoqItems(mapped);
      })
      .catch(()=>setRealBoqItems([]));
  },[isInvoice, projectId]); // eslint-disable-line

  // When project has no estimate → force fresh mode
  useEffect(()=>{
    if(isInvoice && projectId && Array.isArray(realBoqItems) && realBoqItems.length === 0){
      setInvMode("fresh");
    }
  },[isInvoice, projectId, realBoqItems]); // eslint-disable-line

  // Active BOQ: real items when project is known, mock otherwise
  const BOQ_ITEMS = (isInvoice && projectId)
    ? (realBoqItems || [])
    : _MOCK_BOQ_ITEMS;
  const SUBCON_BOQ=[
    {id:1,work:"Foundation Work",desc:t("finance.pcc_m15_rcc_m25_footings"),unit:"Sqft",boqQty:1500,subRate:150,prevBilled:0},
    {id:2,work:"Column & Beam",desc:t("finance.rcc_columns_gf_to_ff_m25"),unit:"Nos",boqQty:24,subRate:5500,prevBilled:0},
    {id:3,work:"Brickwork GF",desc:t("finance.9_inch_brick_wall_ground_floor"),unit:"Sqft",boqQty:2400,subRate:105,prevBilled:0},
    {id:4,work:"Roof Slab GF",desc:t("finance.rcc_m25_slab_5_inch_thick"),unit:"Sqft",boqQty:1500,subRate:120,prevBilled:1500},
    {id:5,work:"Plaster External",desc:t("finance.cm_1_4_external_walls"),unit:"Sqft",boqQty:3200,subRate:35,prevBilled:0},
    {id:6,work:"Plaster Internal",desc:t("finance.cm_1_5_internal_walls_all"),unit:"Sqft",boqQty:5800,subRate:28,prevBilled:0},
    {id:7,work:"Flooring GF",desc:t("finance.vitrified_tiles_60x60_with_bedding"),unit:"Sqft",boqQty:1500,subRate:55,prevBilled:0},
    {id:8,work:"Electrical Works",desc:t("finance.point_wiring_db_mains"),unit:"Point",boqQty:42,subRate:1400,prevBilled:0},
  ];
  const [boqSelected,setBoqSelected]=useState({});
  const [boqQty,setBoqQty]=useState({});
  const toggleBoq=id=>setBoqSelected(p=>({...p,[id]:!p[id]}));
  const boqGrandTotal=BOQ_ITEMS.filter(b=>boqSelected[b.id]).reduce((s,b)=>s+Number(boqQty[b.id]||b.boqQty)*b.rate,0);

  const [subBoqSel,setSubBoqSel]=useState({});
  const [subBoqQty,setSubBoqQty]=useState({});
  const toggleSubBoq=id=>setSubBoqSel(p=>({...p,[id]:!p[id]}));
  const subBoqTotal=SUBCON_BOQ.filter(b=>subBoqSel[b.id]).reduce((s,b)=>s+Number(subBoqQty[b.id]||b.boqQty)*b.subRate,0);

  // ── sub-con mode ─────────────────────────────────────────────
  const [subMode,setSubMode]=useState("fresh");

  // ── invoice fresh rows — with auto-focus after addInvRow ─────
  const blankInvRow=()=>({id:Date.now()+Math.random(),work:"",desc:"",qty:"",unit:"Sqft",rate:"",total:"",_t:[],_d:"total"});
  const [invRows,setInvRows]=useState([blankInvRow()]);
  const invRowRefs=useRef({});
  const [focusInvId,setFocusInvId]=useState(null);
  const addInvRow=()=>{const r=blankInvRow();setInvRows(p=>[...p,r]);setFocusInvId(r.id);};
  const removeInvRow=id=>invRows.length>1&&setInvRows(p=>p.filter(r=>r.id!==id));
  const updInvRow=(id,k,v)=>setInvRows(p=>p.map(r=>{
    if(r.id!==id) return r;
    let u={...r,[k]:v};
    if(k==="qty"||k==="rate"||k==="total"){ u._t=_touch(u._t,k); u=solveLine(u); }
    return u;
  }));
  useEffect(()=>{
    if(focusInvId&&invRowRefs.current[focusInvId]){
      invRowRefs.current[focusInvId].focus();setFocusInvId(null);
    }
  },[invRows,focusInvId]);
  const invFreshTotal=invRows.reduce((s,r)=>s+(Number(r.total)||0),0);
  const invTotal=invMode==="boq"?boqGrandTotal:invFreshTotal;

  // ── material / subcon rows — with auto-focus after addRow ────
  const blankRow=()=>({id:Date.now()+Math.random(),material:"",head:MAT_HEADS[0],desc:"",qty:"",unit:UNITS[0],rate:"",total:"",_t:[],_d:"total",
    altOn:false,alt_qty:"",alt_unit:"",alt_ratio:null,grnHadAlt:false});
  const [rows,setRows]=useState(()=>{
    if(prefillGRN?.items?.length){
      return prefillGRN.items.map((it,i)=>{
        // Dual-unit: if this GRN line was received with a billing-basis weight
        // (bundle → kg), the switch is auto-ON, weight prefilled + editable.
        const hadAlt = it.alt_qty!=null && Number(it.alt_qty)>0 && !!it.alt_unit;
        const pQty = Number(it.qty||it.received_qty||0);
        return solveLine({
          id:Date.now()+i+Math.random(),
          material:it.name||it.description||"",
          head:it.head||MAT_HEADS[0],
          desc:it.desc||"",
          qty:String(it.qty||it.received_qty||""),
          unit:it.unit||UNITS[0],
          rate:String(it.rate||""),
          total:"",_t:[],
          fromGRN:true, // material name + qty + unit locked, only rate / head editable
          grn_id:it.grn_id||null,         // source GRN per row (multi-GRN bills)
          grn_number:it.grn_number||null,
          altOn:!!hadAlt,
          alt_qty:hadAlt?String(it.alt_qty):"",
          alt_unit:hadAlt?it.alt_unit:"",
          alt_ratio:it.alt_ratio!=null?Number(it.alt_ratio):(hadAlt&&pQty>0?Math.round((Number(it.alt_qty)/pQty)*10000)/10000:null),
          grnHadAlt:!!hadAlt,
          altSource:it.alt_source||null,
        });
      });
    }
    return [blankRow()];
  });
  const matRowRefs=useRef({});
  const [focusMatId,setFocusMatId]=useState(null);
  const addRow=()=>{const r=blankRow();setRows(p=>[...p,r]);setFocusMatId(r.id);};
  const removeRow=id=>rows.length>1&&setRows(p=>p.filter(r=>r.id!==id));
  // Material library — used to auto-lock unit when material is picked
  const [matLib,setMatLib]=useState([]);
  useEffect(()=>{ api.get("/library/materials").then(r=>{ if(r.success) setMatLib(r.data||[]); }).catch(()=>{}); },[]);
  // Bina-GRN row ki unit: Library → Units (10 Oct 2026, D — A12). Line par
  // likhi unit list me na ho to bhi sabse upar.
  const [libUoms,setLibUoms]=useState([]);
  useEffect(()=>{ let alive=true; loadLibraryUoms().then(l=>{ if(alive) setLibUoms(l); }); return ()=>{alive=false;}; },[]);
  const libUnitOpts=useMemo(()=>{
    const lib=libUoms.map(u=>{ const sym=String(u.symbol||u.name||"").trim(), nm=String(u.name||"").trim();
      return sym?{value:sym,label:nm&&nm.toLowerCase()!==sym.toLowerCase()?`${sym} — ${nm}`:sym}:null; }).filter(Boolean);
    return lib.length?lib:UNITS.map(u=>({value:u,label:u}));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[libUoms]);
  const unitOptsFor=(v)=>{ const s=v==null?"":String(v); return !s.trim()||libUnitOpts.some(o=>o.value===s)?libUnitOpts:[{value:s,label:s},...libUnitOpts.filter(o=>finCanonUnit(o.value)!==finCanonUnit(s))]; };
  // Site ke stock ki unit (D.4) — project badle tab ek baar.
  const stockProjId=isMaterial?(projectId||(projectIdByName||{})[String(project||"").trim().toLowerCase()]||null):null;
  const [stockU,setStockU]=useState({});
  useEffect(()=>{
    if(!stockProjId){ setStockU({}); return; }
    let alive=true;
    api.get("/tasks/project/"+stockProjId+"/stock-units").then(r=>{ if(alive&&r?.success&&r.data&&typeof r.data==="object") setStockU(r.data); }).catch(()=>{});
    return ()=>{alive=false;};
  },[stockProjId]);
  // Stock me AAYA hua maap jaata hai (row ka qty/unit) — "Billing unit alag?" ON
  // ho tab bhi; billing wala auto-GRN ke alt me (server finance.js recvOf).
  const rowRecv=(r)=>({qty:r.qty,unit:r.unit});
  const convOf=(r)=>{ if(r.fromGRN||!r.material) return null; const b=rowRecv(r); return finStockConv(stockU[String(r.material).trim().toLowerCase()],b.unit,b.qty,r.stock_factor); };
  // Line math lives in solveLine (module scope): the last two touched
  // fields are fixed, the third is derived. Rate is per billing unit
  // (alt_qty basis when the dual-unit switch is on).
  const updRow=(id,k,v)=>setRows(p=>p.map(r=>{
    if(r.id!==id) return r;
    let u={...r,[k]:v};
    // Unit ya material badli to purana "1 {unit} = kitne {stock}" jhootha — saaf (10 Oct 2026, D review)
    if(k==="unit"||k==="material"){ u.stock_factor=""; u._factorErr=false; }
    if(k==="qty"||k==="rate"||k==="total"||k==="alt_qty"||k==="altOn"){
      // alt_qty plays the qty role in the solver's touch order
      if(k!=="altOn") u._t=_touch(u._t,k==="alt_qty"?"qty":k);
      u=solveLine(u);
    }
    // Material chunte hi unit Library wali (default — badal sakte ho, D)
    if(k==="material" && v){
      const m=matLib.find(x=>(x.name||"").trim().toLowerCase()===String(v||"").trim().toLowerCase());
      if(m?.unit) u.unit=m.unit;
    }
    return u;
  }));
  // Multi-field update (dual-unit strip sets altOn/alt_qty/alt_unit together).
  // touchField names which solver member the user edited — the strip carries
  // the whole qty/rate/total triple, so it can touch any of them.
  const updRowFields=(id,obj,touchField)=>setRows(p=>p.map(r=>{
    if(r.id!==id) return r;
    let u={...r,...obj};
    if(touchField) u._t=_touch(u._t,touchField);
    else if(obj.alt_qty!==undefined&&obj.alt_qty!==r.alt_qty) u._t=_touch(u._t,"qty");
    u=solveLine(u);
    return u;
  }));
  // Click-to-pick: focusing the Qty/Rate cell marks it as the field that a
  // Total adjustment will change (amber highlight). No recompute on pick.
  const updPick=(id,f)=>setRows(p=>p.map(r=>r.id!==id?r:(r._pick===f?r:{...r,_pick:f})));
  const updInvPick=(id,f)=>setInvRows(p=>p.map(r=>r.id!==id?r:(r._pick===f?r:{...r,_pick:f})));
  useEffect(()=>{
    if(focusMatId&&matRowRefs.current[focusMatId]){
      matRowRefs.current[focusMatId].focus();setFocusMatId(null);
    }
  },[rows,focusMatId]);
  const grandTotal=rows.reduce((s,r)=>s+(Number(r.total)||0),0);
  const subTotal=subMode==="boq"?subBoqTotal:grandTotal;
  // Bill banne se pehle: is vendor ko pehle diya paisa is bill me kitna judega
  // (GET /finance/parties/:id/advance). Save par backend khud jodta hai.
  const [advPreview,setAdvPreview]=useState(null);
  const [savedNote,setSavedNote]=useState("");
  // Bill ki line ki rakam — payload ki line_items aur GST patti dono yahi lete hain
  const matBillAmt=(r)=>{ const useAlt=r.altOn&&Number(r.alt_qty)>0&&!!r.alt_unit; return Number(r.total)||(useAlt?parseFloat(r.alt_qty):(parseFloat(r.qty)||0))*(parseFloat(r.rate)||0); };
  // GST patti: line = wahi jo line_items me jaati hai, usi kram me. Default % = Library ke material ka (khaali = 0).
  const libGst=(name)=>{ const m=matLib.find(x=>(x.name||"").trim().toLowerCase()===String(name||"").trim().toLowerCase()); return m?m.gst_rate:null; };
  const gstShow=isMaterial||isSiteExpense;
  const gstLines=isMaterial?rows.filter(r=>r.material&&r.qty&&r.rate).map(r=>({key:r.id,name:r.material,amount:Math.round(matBillAmt(r)*100)/100,defRate:libGst(r.material)}))
    :peMat?peLive.map(l=>({key:l.k,name:String(l.material).trim(),amount:Math.round((Number(l.qty)||0)*(Number(l.rate)||0)*100)/100,defRate:libGst(l.material)})):[];
  // Petty Cash Material: patti me bill ka total (GST ke saath, rupaye me gol); "Kitna diya" patti ke
  // NEECHE alag (owner, 6 Dec). Quick: likha amount hi bill (Shamil) / base (Alag se).
  const gstBillTotal=!isSiteExpense||peMat?null:(gstInv.includes&&Number(payAmt)>0?Number(payAmt):null);
  const gstPartyId=isMaterial||(isSiteExpense&&pePartyMode==="lib")?(partyObj?.id||null):null;
  const gstD=gstShow&&gstInv.on?gstDerive(gstInv,gstLines,{base:peMat?0:Number(payAmt)||0,billTotal:gstBillTotal,billDate}):null;
  // Diya: likha ho to wahi, warna bill ka total. Server ±₹5 (round-off) tak hi maanta hai.
  const gstPeMat=!!gstD&&peMat;
  const gstPaid=gstPeMat?(Number(peActual)>0?Number(peActual):gstD.calc.total):null;
  const gstPaidFar=gstPeMat&&gstD.sumBase>0&&Math.abs(gstPaid-gstD.calc.gross)>MAX_ROUND;
  // Payment Made: allocation ka jo hissa GST-bill wale bill par jaa raha hai (GST Bill report me apne aap ginta hai)
  const gstCovered=isPaymentMade?Math.round(outstanding.filter(it=>it.has_gst_invoice).reduce((s,it)=>s+(allocPreview.map[it.target_id]||0),0)*100)/100:0;
  const advBillAmt=isMaterial?(gstD?gstD.calc.total:grandTotal):isSubcon?subTotal:0;
  useEffect(()=>{
    setAdvPreview(null);
    if(!(advBillAmt>0&&payPartyObj?.id)) return undefined;
    let alive=true;
    const h=setTimeout(()=>{
      api.get(`/finance/parties/${payPartyObj.id}/advance?amount=${advBillAmt}&date=${billDate||""}`)
        .then(r=>{ if(alive&&r?.success) setAdvPreview(r.data); })
        .catch(()=>{});
    },400);
    return ()=>{ alive=false; clearTimeout(h); };
  },[advBillAmt,payPartyObj?.id,billDate]);

  // ── GRN auto-suggest for non-prefill Material Bill flow ───────
  // P1 fix: when user opens Material Bill modal from Party Ledger / Create
  // Transaction (no prefillGRN), auto-detect unbilled GRNs for the selected
  // vendor and suggest linking. Without this, bills save with grn_id=null →
  // GRN stays in Unbilled list + opens door to silent duplicate billing.
  //
  // Context-aware filtering:
  //   - If projectLocked + project set (e.g. opened from Project Detail's
  //     Party tab): show ONLY the GRNs that belong to THIS project. A
  //     vendor's GRNs for other projects are irrelevant in that context
  //     and the dropdown would only invite a wrong-project linkage.
  //   - Company-level (no lock): show all vendor's unbilled GRNs (legacy
  //     behaviour — user picks which project the GRN belongs to anyway).
  const [availableGRNs,setAvailableGRNs]=useState([]);
  const [selectedGRNId,setSelectedGRNId]=useState(null); // when user picks from dropdown
  useEffect(()=>{
    if(!isMaterial||isFromGRN||!party){ setAvailableGRNs([]); return; }
    let cancelled=false;
    api.get("/procurement/grns?unbilled=1").then(res=>{
      if(cancelled||!res?.success) return;
      const partyL=String(party).toLowerCase().trim();
      let matches=(res.data||[]).filter(g=>(g.vendor_name||"").toLowerCase().trim()===partyL);
      // Project-locked context → only this project's unbilled GRNs
      if (projectLocked && project) {
        const projL = String(project).toLowerCase().trim();
        matches = matches.filter(g => String(g.project_name||"").toLowerCase().trim() === projL);
      }
      setAvailableGRNs(matches);
    }).catch(()=>{});
    return ()=>{ cancelled=true; };
  },[party,project,projectLocked,isMaterial,isFromGRN]);

  // Pick a GRN from the dropdown — replaces current rows with GRN items + locks them
  const pickGRN=(grnId)=>{
    if(!grnId){
      // user chose "None — direct purchase"
      setSelectedGRNId(null);
      // restore one blank row if all current rows are GRN-locked
      setRows(p=>p.some(r=>!r.fromGRN)?p.filter(r=>!r.fromGRN):[blankRow()]);
      return;
    }
    const grn=availableGRNs.find(g=>g.id===grnId);
    if(!grn) return;
    setSelectedGRNId(grnId);
    if(grn.received_date){
      try{ setDelivDate(grn.received_date.split("T")[0]); }catch(_){}
    }
    if(grn.project_name) setProject(grn.project_name);
    setRows((grn.items||[]).map((it,i)=>{
      const hadAlt=it.alt_qty!=null&&Number(it.alt_qty)>0&&!!it.alt_unit;
      const pQty=Number(it.received_qty||0);
      return {
        id:Date.now()+i+Math.random(),
        material:it.description||"",
        head:MAT_HEADS[0],
        desc:"",
        qty:String(it.received_qty||""),
        unit:it.unit||UNITS[0],
        rate:"",
        total:0,
        fromGRN:true,
        grn_id:grn.id||null,
        grn_number:grn.grn_number||null,
        altOn:!!hadAlt,
        alt_qty:hadAlt?String(it.alt_qty):"",
        alt_unit:hadAlt?it.alt_unit:"",
        alt_ratio:it.alt_ratio!=null?Number(it.alt_ratio):(hadAlt&&pQty>0?Math.round((Number(it.alt_qty)/pQty)*10000)/10000:null),
        grnHadAlt:!!hadAlt,
        altSource:it.alt_source||null,
      };
    }));
  };

  // ── helpers ──────────────────────────────────────────────────
  const typeColor={"Material Purchase Bill":T.blu,"Sub-Con Bill":T.slt,"Payment Received":T.grn,"Payment Made":T.red,"Bank Transfer":T.blu,"Petty Cash Expense":T.amb,"Advance Payment":T.pur,"Sales Invoice":T.grn,"Journal Entry":T.slt,"Credit Note":T.pur};
  const tc=typeColor[type]||T.slt;
  const inp=(extra={})=>({height:30,padding:"0 7px",borderRadius:5,border:`1.5px solid ${T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:T.surface,width:"100%",...extra});
  const lbl=(text,color)=>(
    <label style={{fontSize:9.5,fontWeight:700,color:color||T.t4,textTransform:"uppercase",letterSpacing:".3px",display:"block",marginBottom:3}}>{text}</label>
  );
  // GST bill row — derived values (state upar payAmt ke paas)
  const gstParty=isGstPayOut&&payPartyObj&&Number(payPartyObj.is_staff)!==1?payPartyObj:null;
  // 'unset' = type kisi ne chuna nahi aur GSTIN bhi nahi — bank payment par bill maano
  const gstTypeEff=gstParty?(gstParty.gst_type_eff||gstParty.gst_type||(gstParty.gstin?"regular":"unset")):"none";
  const gstAccObj=(dbAccounts||[]).find(a=>String(a.name||"").toLowerCase().trim()===String(account||"").toLowerCase().trim());
  const gstAccType=gstAccObj?(gstAccObj.acType||gstAccObj.type||gstAccObj.account_type||""):"";
  const gstAuto=(gstTypeEff==="regular"||gstTypeEff==="unset")&&gstAccType==="bank"&&mop!=="Cash";
  const gstOn=gstTouched?gstOnPick:gstAuto;
  // ── Thekedar ka TDS (8 Dec 2026) ──
  // Sub-Con Bill: base = bill (is form me GST nahi). Payment Made / Advance: TDS Haan par
  // Amount = kitna chukaana (TDS samet, GROSS) — jod (allocation) isi par; server ko
  // amount = NET (bank se gaya) + tds. Cash khaata / mode cash = patti nahi (TDS_CASH).
  const isTdsPay=isGstPayOut&&!!payPartyObj&&Number(payPartyObj.is_staff)!==1;
  const tdsCash=String(mop||"")==="Cash"||!gstAccObj||String(gstAccType).toLowerCase()==="cash";
  const tdsPartyId=(isSubcon||isTdsPay)?(payPartyObj?.id||null):null;
  const tdsD=tdsDerive(tdsV,{base:isSubcon?grandTotal:(Number(payAmt)||0),cashBlocked:isTdsPay&&tdsCash});
  const tdsOn=!!tdsPartyId&&tdsD.active;
  const payNet=isTdsPay&&tdsOn?round2((Number(payAmt)||0)-tdsD.amount):(Number(payAmt)||0);
  const gstAmt=gstAmtPick==null?String(isTdsPay&&tdsOn?payNet:(payAmt||"")):gstAmtPick;
  const gstOver=gstOn&&Number(gstAmt)>payNet+0.005;
  // TDS / ek din me cash ki limit ka sujhaav (4 Dec 2026) — paisa bahar jaaye tabhi; likhe naam par nahi
  const watchOut=isGstPayOut||(isSiteExpense&&pePartyMode!=="text");
  const watch=watchOut?{amount:gstPeMat?gstPaid:gstD?gstD.calc.total:peMat?(Number(peActual)||peTotal):payAmt,accountId:gstAccObj?.id,mop:String(mop||"").toLowerCase()}
    :isSubcon?{amount:subTotal,kind:"bill"}:null;
  const [saveErr,setSaveErr]=useState("");
  const [savingTxn,setSavingTxn]=useState(false);
  const savingRef = useRef(false); // ref-based guard against rapid double-click (state lags)
  const handleSave=async()=>{
    if(savingRef.current||savingTxn) return;       // ← idempotent: ignore subsequent clicks
    // Sales Invoice keeps its total in invTotal (its own line rows); material /
    // sub-con bills use grandTotal. Reading grandTotal for an invoice always
    // gave 0 and blocked the save on "Amount required." while the footer
    // showed the correct figure.
    // Petty Cash Material: diya hua = "Actual paid" warna line ka jod
    // GST bill Haan: material bill = vendor ko dena (GST + round-off ke saath), Petty Cash = diya
    const amt=isInvoice?invTotal:gstPeMat&&gstD.sumBase>0?gstPaid:gstD&&gstD.sumBase>0?gstD.calc.total:(isMaterial||isSubcon?grandTotal:peMat?(Number(peActual)||peTotal):Number(payAmt)||0);
    if(peMat&&!peLive.length){setSaveErr(t("fin_pe.need_line"));return;}
    if(!(amt>0)){setSaveErr(isMaterial?"Rate enter karo — Grand Total 0 hai.":isInvoice?"Invoice me kam se kam ek line (qty + rate) bharein.":"Amount 0 se zyada honi chahiye.");return;}
    // Party COMPULSORY for supplier bills — no vendor, no material purchase.
    // (Site Expense is the exception; it has no party dropdown.)
    if((isMaterial||isSubcon)&&!(party&&String(party).trim())){
      setSaveErr(isSubcon?"Subcontractor (party) select karein — bina party ke Sub-Con bill nahi ho sakta.":"Vendor (party) select karein — bina party ke Material Purchase nahi ho sakta.");
      return;
    }
    // Future-proof: a name can only ever resolve to ONE party. If two active
    // parties share this name (only possible via a force-override), block the
    // save rather than silently picking one — the entry would hit the wrong
    // ledger. The user must open the right party from Party Ledger and pay there.
    if(party&&String(party).trim()&&!(isSiteExpense&&pePartyMode==="text")){
      const pl=String(party).toLowerCase().trim();
      const matches=(dbParties||[]).filter(p=>String(p.name||"").toLowerCase().trim()===pl);
      if(matches.length>1){
        setSaveErr(`"${party}" naam ki ek se zyada party hai — kis ki entry hai clear nahi. Party Ledger me sahi party khol ke wahi se payment/bill karein (ya ek ko rename karein).`);
        return;
      }
    }
    // City ya Central chunna zaroori. Apne aap "Central" maan lete to sab
    // aalas me wahi chhod dete aur city ka hisaab phir khaali reh jaata.
    if(showCity&&!cityChoice){ setCityErr(true); setSaveErr(t("finance.city_ya_central_zaroori")); return; }
    if(gstParty&&gstOn&&(gstOver||!(Number(gstAmt)>=0)||String(gstAmt).trim()==="")){ setSaveErr(t("fin_gst.amt_invalid")); return; }
    if(gstD&&gstD.missing){ setSaveErr(gstD.missing); return; }
    if(gstPaidFar){ setSaveErr(t("fin_gstb.paid_far",{max:MAX_ROUND})); return; }
    if(tdsOn&&tdsD.missing){ setSaveErr(tdsD.missing); return; }
    if(isTdsPay&&tdsOn&&!(payNet>0)){ setSaveErr(t("tdsc.amount_big")); return; }
    // Bina-GRN row ki unit site ke stock se alag (wazan nahi) aur factor khaali →
    // yahin rok, row par laal (10 Oct 2026, D.4). Server bhi yahi rokta hai.
    if(isMaterial){
      const live=(r)=>r.material&&r.qty&&r.rate;
      const bad=rows.find(r=>live(r)&&(convOf(r)||{}).need);
      if(bad){
        setRows(p=>p.map(r=>live(r)&&(convOf(r)||{}).need?{...r,_factorErr:true}:r));
        setSaveErr(t("unit.need_factor",{unit:rowRecv(bad).unit,stock:convOf(bad).stock}));
        return;
      }
    }
    setSaveErr("");
    savingRef.current=true; setSavingTxn(true);    // ← lock immediately
    try{
      // ── Sales Invoice → customer_invoices, NOT transactions ──────────────
      // A client invoice is earned revenue and already has a home: the
      // customer_invoices table, which project P&L, company P&L, Reports and
      // Sahayak all read. Writing it as a transaction would create a SECOND
      // revenue source and the two would disagree. The backend endpoint below
      // is the same one the Estimate → milestone flow uses (source='manual'
      // here, since this invoice is not tied to an estimate).
      if(isInvoice){
        const projId = projectId
          || (projectIdByName||{})[String(project||"").trim().toLowerCase()]
          || null;
        if(!projId){
          setSaveErr("Project select karein — invoice kisi project par hi ban sakti hai.");
          savingRef.current=false; setSavingTxn(false); return;
        }
        if(!(party&&String(party).trim())){
          setSaveErr("Client (party) select karein — bina client ke invoice nahi ban sakti.");
          savingRef.current=false; setSavingTxn(false); return;
        }
        const clientObj=dbParties?.find(p=>p.name.toLowerCase().trim()===(party||"").toLowerCase().trim());
        const items=invRows
          .filter(r=>(r.work||r.desc)&&Number(r.qty)>0&&Number(r.rate)>0)
          .map(r=>({
            description:[r.work,r.desc].filter(Boolean).join(" — "),
            qty:Number(r.qty)||0,
            rate:Number(r.rate)||0,
            unit:r.unit||"",
          }));
        if(!items.length){
          setSaveErr("Har line me Work Item, Qty aur Rate bharein.");
          savingRef.current=false; setSavingTxn(false); return;
        }
        const invRes=await api.post("/customer-estimates/invoices",{
          project_id:projId,
          source:"manual",
          invoice_date:billDate||todayISO(),
          customer_id:clientObj?.id||null,
          customer_name:party||null,
          remark:note||null,
          items,
        });
        if(!invRes||invRes.success===false){
          setSaveErr((invRes&&(invRes.message||invRes.error))||"Invoice save nahi hui.");
          savingRef.current=false; setSavingTxn(false); return;
        }
        if(onSaved) onSaved();
        setSaved(true);
        setTimeout(()=>{setSaved(false);onClose();},900);
        return;
      }

      // Map type to backend enum
      const TXN_TYPE_BACK={
        "Payment Received":"receipt","Payment In":"receipt",
        "Payment Made":"payment","Petty Cash Expense":"site_expense",
        "Advance Payment":"party_payment","Material Purchase Bill":"material_purchase",
        "Sub-Con Bill":"subcon_expense","Bank Transfer":"bank_transfer",
        "Journal Entry":"payment","Credit Note":"material_return",
      };
      const mopMap={"Cash":"cash","Cheque":"cheque","Bank Transfer":"neft","UPI":"upi","NEFT":"neft"};
      const backType=TXN_TYPE_BACK[type]||(type==="Payment Received"?"receipt":"payment");

      // Case-insensitive ID resolution
      const partyLower=(party||"").toLowerCase().trim();
      const partyObj=dbParties?.find(p=>p.name.toLowerCase().trim()===partyLower);
      const accLower=(account||"").toLowerCase().trim();
      const accObj=dbAccounts?.find(a=>a.name.toLowerCase().trim()===accLower);

      const payload={
        type:backType,
        // TDS wala payment: bank se gaya (NET); jod GROSS par (allocPreview payAmt = TDS samet)
        amount:isTdsPay&&tdsOn?payNet:amt,
        date:billDate||todayISO(),
        // Project is carried in its own project_name field (and has its own
        // column everywhere it's shown) — keeping it in the description just
        // repeated it. Format now matches the backend fallback exactly:
        //   "Type — Party" or "Type — Party — Note"
        description:`${type} — ${party||"N/A"}${note?" — "+note:""}`,
        mop:mopMap[mop]||"cash",
        // Petty Cash: likha naam = sirf naam (kisi khaate me nahi); Library = party
        party_id:isSiteExpense&&pePartyMode==="text"?null:(partyObj?.id||null),
        ...(isSiteExpense&&pePartyMode==="text"?{party_name_text:party||null}:{}),
        party_name:party||null,
        account_id:accObj?.id||null,
        account_name:account||null,
        project_name:project||null,
        // null = Central. Project ho to city project se aati hai.
        city_id:showCity&&cityChoice&&cityChoice!=="central"?Number(cityChoice):null,
        note:note||null,
        // Bills (material_purchase / subcon) start as 'unpaid' so they land
        // in Pending Payments per due_date until user records a settlement.
        // Direct money movements (payments, transfers, receipts) are 'paid'.
        status:(isMaterial||isSubcon)?"unpaid":"paid",
        // When this txn settles a Pending Payment row, link the source so
        // the backend can mark it paid in the same request.
        settles_bill_id: settlesRef?.kind==="bill"?settlesRef.id:null,
        settles_pr_id:   settlesRef?.kind==="pr"  ?settlesRef.id:null,
        // Payment allocation — which outstanding bills this payment settles.
        // Explicit list from the picker (auto-FIFO preview or manual amounts).
        ...(allocEnabled && outstanding.length ? {
          allocations: outstanding
            .map(it=>({ target_type: it.target_type, target_id: it.target_id, amount: allocPreview.map[it.target_id]||0 }))
            .filter(a=>a.amount>0.005),
        } : {}),
        // DR = money going OUT (expense), CR = money coming IN (receipt)
        dr: ["material_purchase","subcon_expense","site_expense","party_payment","bank_transfer","payment"].includes(backType),
        // Bank Transfer: destination account (always include, null for non-transfer)
        to_account_id:(()=>{
          if(type!=="Bank Transfer"||!toAccount) return null;
          const toLower=toAccount.toLowerCase().trim();
          const found=dbAccounts?.find(a=>a.name.toLowerCase().trim()===toLower);
          console.log("[BankTransfer] from:",account,"(id:",accObj?.id,") to:",toAccount,"(id:",found?.id,")");
          return found?.id||null;
        })(),
        to_account_name:type==="Bank Transfer"?toAccount:null,
        // Tender RA bill this receipt settles (optional). Backend validates the
        // bill is ours, submitted, and billed to this same party.
        ...(backType==="receipt"&&raBillId?{ra_bill_id:raBillId}:{}),
        // GST bill kitne ka lena hai (Payment Made / Advance Payment, party chuni ho).
        // User ne chhua hi nahi → mat bhejo: server NULL rakhta hai = "auto" (wahi
        // niyam jo upar dikha), aur baad me vendor ka type badle to auto dobara lagta hai.
        ...(gstParty&&gstTouched?{gst_bill_amount:gstOn?Math.round((Number(gstAmt)||0)*100)/100:0}:{}),
        // Vendor ka GST bill (Phase E) — bill no / date / GSTIN / % / mode hi; tax server ginta hai
        ...(gstD?{gst_invoice:gstD.payload}:{}),
        // Thekedar ka TDS — sirf jab Haan (bina iske entry pehle jaisi)
        ...(tdsOn?{tds:tdsD.payload}:{}),
      };

      // Material bill — payment due date (from party credit days, user-overridable)
      if(isMaterial){
        if(payDueDate) payload.due_date = payDueDate;
        // grn_id source: prefill (Unbilled tab → "+Bill"), or dropdown selection (Path B)
        if(prefillGRN?.grnId)       payload.grn_id = prefillGRN.grnId;
        else if(selectedGRNId)      payload.grn_id = selectedGRNId;
        // challan_no — backend uses this for the duplicate guard
        if(prefillGRN?.challan)     payload.challan_no = prefillGRN.challan;
        // Force-duplicate path — set when user clicked "Force New Bill" on
        // the conflict warning modal. Backend requires force_reason too.
        if(prefillGRN?.forceDuplicate) {
          payload.force_duplicate = true;
          payload.force_reason    = prefillGRN.forceReason || "";
        }
        // Jo delivery issues finance ne bill par dikhane ke liye ticked
        // chhode — backend inhe is txn se jod deta hai.
        if(grnIssueList.length) payload.flagged_issue_ids=[...flaggedIssues];
      }

      if(isSiteExpense&&peHead) payload.expense_head_id=Number(peHead);
      // Petty Cash Material — line items (server stock me daalta hai)
      if(peMat){
        payload.line_items=peLive.map(l=>({
          item:String(l.material).trim(), material_id:l.material_id||null,
          qty:Number(l.qty)||0, unit:l.unit||"Nos", rate:Number(l.rate)||0,
          amount:Math.round((Number(l.qty)||0)*(Number(l.rate)||0)*100)/100, head:"Material",
        }));
      }
      // Line items for material/subcon/invoice
      if(isMaterial&&rows?.length){
        payload.line_items=rows.filter(r=>r.material&&r.qty&&r.rate).map(r=>{
          const primaryQty=parseFloat(r.qty)||0;
          const rate=parseFloat(r.rate)||0;
          // Dual-unit line: bill in the alt (weight) unit, but keep the
          // receiving qty/unit as primary_* + record where the weight came
          // from so the GRN can be backfilled / audited consistently.
          const useAlt=r.altOn&&Number(r.alt_qty)>0&&!!r.alt_unit;
          const billQty=useAlt?parseFloat(r.alt_qty):primaryQty;
          const billUnit=useAlt?r.alt_unit:(r.unit||"");
          const cv=convOf(r);
          return {
            item:r.material,           // row field is 'material' not 'item'
            description:r.desc||"",
            qty:billQty,
            unit:billUnit,
            rate,
            // The line total as entered/derived is authoritative — NOT
            // billQty×rate, which can differ by paise when rate was derived
            // from a fixed total (₹15,000 ÷ 600 = 25 vs 25.8333-type cases).
            amount:matBillAmt(r),
            head:r.head||"",
            fromGRN: !!r.fromGRN,       // marker so backend can route new rows to inventory
            grn_id: r.grn_id || null,   // per-row source GRN — used by backend
                                        // validator when bill spans multi-GRNs
            // Auto-GRN site ke stock ki unit me: "1 {unit} = kitne {stock}" (D.4)
            ...(cv&&cv.factor?{stock_factor:cv.factor}:{}),
            ...(useAlt?{
              primary_qty:primaryQty,
              primary_unit:r.unit||"",
              weight_source:r.altSource==="weighbridge"?"weighbridge":(r.grnHadAlt?"grn_verified":"billing_entered"),
            }:{}),
          };
        });
      }
      if(isSubcon&&Object.keys(subBoqSel).length){
        payload.subcon_items=Object.keys(subBoqSel).map(bid=>{
          const b=BOQ_ITEMS.find(x=>x.id===parseInt(bid));
          const qty=Number(subBoqQty[bid]||b?.boqQty||0);
          return {work:b?.work,qty,unit:b?.unit,rate:b?.subRate,amount:qty*(b?.subRate||0)};
        });
      }

      // Debug log — visible in browser console
      // Extra debug for bank transfer
      if(isBankTransfer){
        console.log("[BankTransfer] account state:", account, "→ id:", accObj?.id);
        console.log("[BankTransfer] toAccount state:", toAccount, "→ id:", dbAccounts?.find(a=>a.name.toLowerCase().trim()===toAccount.toLowerCase().trim())?.id);
        console.log("[BankTransfer] dbAccounts available:", dbAccounts?.map(a=>({id:a.id,name:a.name})));
      }
      console.log("[FinanceModule] Saving transaction:", JSON.stringify(payload,null,2));

      let res=await api.post("/finance/transactions",payload);

      // Soft duplicate prompt — same vendor + same amount within ±N days.
      // Show user a confirm; on OK, retry with force_duplicate so backend
      // bypasses the guard.
      if(res&&res.success===false&&res.code==="DUPLICATE_PAYMENT"){
        const prevDate=res.existing_date?String(res.existing_date).slice(0,10):"earlier";
        const ok=await window.confirmAsync(
          `⚠ Possible duplicate payment\n\n`+
          `Same vendor ko ₹${Number(res.existing_amount||amt).toLocaleString("en-IN")} ka payment ${prevDate} ko TXN-${res.existing_txn_id} me already entry ho chuka hai.\n`+
          `Window: ±${res.window_days||4} days\n\n`+
          `Phir bhi save karna hai?`
        );
        if(!ok){
          savingRef.current=false; setSavingTxn(false);
          return;
        }
        res=await api.post("/finance/transactions",{
          ...payload,
          force_duplicate:true,
          force_reason:"User confirmed possible duplicate payment",
        });
      }

      // Insufficient balance — backend's negative-balance guard fired.
      // When company's allow_negative_balance is OFF this is a HARD block
      // (no override). When ON, the backend wouldn't return this code at
      // all. So if we see this, the answer is "fix Settings or fix data" —
      // we show a clear actionable message and stop. No retry-with-force
      // because the policy at the company level is no-negative.
      if(res&&res.success===false&&res.code==="INSUFFICIENT_BALANCE"){
        savingRef.current=false; setSavingTxn(false);
        setSaveErr(
          `⚠ Insufficient balance\n\n${res.message}\n\n`+
          `Option 1: Settings → ${t("settings.mp_money")} → "Allow negative balance" ON karein.\n`+
          `Option 2: Pehle is account me Bank Transfer karke balance laaye, phir payment karein.`
        );
        return;
      }

      // Check server response explicitly
      if(res&&res.success===false){
        // Map specific backend error codes to friendlier messages (P0 fix)
        let errMsg=res.message||res.error||"Server rejected the entry.";
        if(res.code==="QTY_EXCEEDS_GRN"){
          errMsg=`⚠ Quantity zyaada hai\n\n${res.message}`;
        } else if(res.code==="GRN_ALREADY_BILLED"){
          errMsg=`⚠ Yeh GRN already bill ho chuka hai\n\n${res.message}\n\nTXN-${res.existing_txn_id||"?"} me bill exist karta hai. Fin Activity tab me check karein.`;
        } else if(res.code==="ITEM_NOT_IN_GRN"){
          errMsg=`⚠ Item GRN me match nahi hua\n\n${res.message}`;
        } else if(res.code==="GRN_NOT_FOUND"){
          errMsg=`⚠ GRN nahi mila\n\n${res.message}`;
        } else if(res.code==="UNIT_NOT_STOCK_UNIT"&&res.data?.material){
          // Usi row ka "1 {unit} = kitne {stock}" kholo (D.4) — message server ka.
          const k=String(res.data.material).trim().toLowerCase();
          if(res.data.stock_unit) setStockU(m=>({...m,[k]:{...(m[k]||{}),unit:res.data.stock_unit}}));
          setRows(p=>p.map(r=>!r.fromGRN&&String(r.material||"").trim().toLowerCase()===k?{...r,_factorErr:true}:r));
        }
        console.error("[FinanceModule] Server error:", res.code||"NO_CODE", errMsg, res);
        setSaveErr(errMsg);
        savingRef.current=false; setSavingTxn(false);   // ← release lock so user can retry
        return; // ← DO NOT close modal on failure
      }

      console.log("[FinanceModule] Save success:", res);
      if(onSaved) onSaved(); // refresh parent
      setSaved(true);
      // Advance se kuch juda ho to user ko dikhe — isliye modal thoda der khula rehta hai.
      const adjAmt=Number(res?.advance_adjusted)||0;
      if(adjAmt>0) setSavedNote(t("finance.advance_se_adjust_hua",{amt:"₹"+fmtN(adjAmt)}));
      // TDS kata → batao kahan dikhega (Reports → TDS); PAN party me gaya to wo bhi
      const tdsNote=res?.tds_cut_txn_id?t(res.pan_saved?"tdsc.saved_pan":"tdsc.saved",{amt:"₹"+fmtN(tdsD.amount)}):"";
      if(tdsNote) setSavedNote(n=>n?n+" · "+tdsNote:tdsNote);
      setTimeout(()=>{setSaved(false);onClose();},adjAmt>0||tdsNote?2200:900);
      // savingRef stays locked until modal closes — prevents any post-success double-click

    }catch(e){
      console.error("[FinanceModule] Save exception:", e);
      // Backend may throw 4xx with a response body containing code+message
      const respData=e?.response?.data||{};
      const code=respData.code||"";
      let msg=respData.message||e?.message||"Network error. Check connection.";
      if(code==="QTY_EXCEEDS_GRN")        msg=`⚠ Quantity zyaada hai\n\n${msg}`;
      else if(code==="GRN_ALREADY_BILLED") msg=`⚠ Yeh GRN already bill ho chuka hai\n\n${msg}`;
      else if(code==="ITEM_NOT_IN_GRN")    msg=`⚠ Item GRN me match nahi hua\n\n${msg}`;
      else if(code==="GRN_NOT_FOUND")      msg=`⚠ GRN nahi mila\n\n${msg}`;
      setSaveErr(msg);
      savingRef.current=false; setSavingTxn(false);     // ← release lock so user can retry
      // ← Modal stays open so user can retry
    }
  };

  const colTpl="28px 1fr 95px 1fr 70px 70px 80px 88px 22px";
  const invColTpl="28px 1fr 1fr 80px 70px 85px 92px 22px";
  const subColTpl="28px 130px 95px 1fr 70px 70px 80px 88px 22px";

  // grid cols per type
  const hdrCols=isMaterial?"115px 115px 1fr 130px 130px"
    :isSubcon?"115px 1fr 130px"
    :isBankTransfer?"115px 1fr 22px 1fr"
    :isInvoice?"130px 115px 115px 1fr 130px"
    :"110px minmax(0,1fr) 130px 130px 110px";

  // ── subcon BOQ selector row ───────────────────────────────────
  const SubBoqRow=({b})=>{
    const isSel=!!subBoqSel[b.id];
    const qty=Number(subBoqQty[b.id]||b.boqQty);
    const amt=qty*b.subRate;
    const prev=b.prevBilled>0;
    return(
      <div style={{display:"grid",gridTemplateColumns:"28px 1fr 1fr 80px 60px 100px 95px 95px",
        padding:"8px 12px",borderBottom:`1px solid ${T.b1}`,gap:7,alignItems:"center",
        background:isSel?"#F5F0FF":prev?"#FAFAFA":"transparent",
        opacity:prev&&!isSel?0.5:1,transition:"background .1s"}}>
        <div onClick={()=>!prev&&toggleSubBoq(b.id)}
          style={{width:18,height:18,borderRadius:4,border:`2px solid ${isSel?T.slt:T.b2}`,
            background:isSel?T.slt:"white",cursor:prev?"not-allowed":"pointer",
            display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          {isSel&&<IcChk size={10} color="white"/>}
        </div>
        <div>
          <div style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{b.work}</div>
          {prev&&<span style={{fontSize:9,background:T.ambL,color:T.amb,padding:"1px 5px",borderRadius:20,fontWeight:700}}>{t("finance.previously_billed")}</span>}
        </div>
        <div style={{fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{b.desc}</div>
        <div style={{fontSize:11.5,color:T.t3,textAlign:"right"}}>{b.boqQty.toLocaleString("en-IN")}</div>
        <div style={{fontSize:11,color:T.t3}}>{b.unit}</div>
        <div style={{fontSize:12,fontWeight:600,color:T.t2,textAlign:"right"}}>{t("finance.rs_b", { b: b.subRate.toLocaleString("en-IN") })}<div style={{fontSize:9,color:T.t4,fontWeight:400}}>/{b.unit}</div>
        </div>
        <div>
          {isSel?(
            <input type="number"
              value={subBoqQty[b.id]!==undefined?subBoqQty[b.id]:b.boqQty}
              onChange={e=>setSubBoqQty(p=>({...p,[b.id]:e.target.value}))}
              style={{width:"100%",height:28,padding:"0 6px",borderRadius:5,
                border:`1.5px solid ${T.slt}`,fontSize:12,outline:"none",
                textAlign:"right",boxSizing:"border-box",fontFamily:"inherit",background:T.surface}}/>
          ):(
            <span style={{fontSize:11.5,color:T.t4,textAlign:"right",display:"block"}}>—</span>
          )}
        </div>
        <div style={{fontSize:13,fontWeight:700,color:isSel?T.slt:T.t4,textAlign:"right"}}>
          {isSel?`Rs.${amt.toLocaleString("en-IN")}`:"—"}
        </div>
      </div>
    );
  };

  // ── BOQ selector row (invoice) ────────────────────────────────
  const BoqRow=({b})=>{
    const isSel=!!boqSelected[b.id];
    const qty=Number(boqQty[b.id]||b.boqQty);
    const amt=qty*b.rate;
    const prev=b.billed>0;
    return(
      <div style={{display:"grid",gridTemplateColumns:"28px 1fr 1fr 85px 72px 85px 90px 90px",
        padding:"8px 12px",borderBottom:`1px solid ${T.b1}`,gap:7,alignItems:"center",
        background:isSel?T.grnL:prev?"#FAFAFA":"transparent",
        opacity:prev&&!isSel?0.5:1,transition:"background .1s"}}>
        <div onClick={()=>!prev&&toggleBoq(b.id)}
          style={{width:18,height:18,borderRadius:4,border:`2px solid ${isSel?T.grn:T.b2}`,
            background:isSel?T.grn:"white",cursor:prev?"not-allowed":"pointer",
            display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          {isSel&&<IcChk size={10} color="white"/>}
        </div>
        <div>
          <div style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{b.work}</div>
          {prev&&<span style={{fontSize:9,background:T.ambL,color:T.amb,padding:"1px 5px",borderRadius:20,fontWeight:700}}>{t("finance.already_billed")}</span>}
        </div>
        <div style={{fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{b.desc}</div>
        <div style={{fontSize:11.5,color:T.t3,textAlign:"right"}}>{b.boqQty.toLocaleString("en-IN")}</div>
        <div style={{fontSize:11,color:T.t3}}>{b.unit}</div>
        <div style={{fontSize:11.5,fontWeight:600,color:T.t2,textAlign:"right"}}>{t("finance.rs_b", { b: b.rate.toLocaleString("en-IN") })}</div>
        <div>
          {isSel?(
            <input type="number"
              value={boqQty[b.id]!==undefined?boqQty[b.id]:b.boqQty}
              onChange={e=>setBoqQty(p=>({...p,[b.id]:e.target.value}))}
              style={{width:"100%",height:28,padding:"0 6px",borderRadius:5,
                border:`1.5px solid ${T.grn}`,fontSize:12,outline:"none",
                textAlign:"right",boxSizing:"border-box",fontFamily:"inherit",background:T.surface}}/>
          ):(
            <span style={{fontSize:11.5,color:T.t4,textAlign:"right",display:"block"}}>—</span>
          )}
        </div>
        <div style={{fontSize:13,fontWeight:700,color:isSel?T.grn:T.t4,textAlign:"right"}}>
          {isSel?`Rs.${amt.toLocaleString("en-IN")}`:"—"}
        </div>
      </div>
    );
  };

  // ── mode toggle renderer ──────────────────────────────────────
  const ModeToggle=({mode,setMode,c,opts})=>(
    <div style={{display:"flex",gap:0,marginBottom:12,background:T.surfaceB,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
      {opts.map(([id,label,sub],i)=>(
        <button key={id} onClick={()=>setMode(id)}
          style={{flex:1,padding:"10px 14px",border:"none",cursor:"pointer",textAlign:"left",
            background:mode===id?c:"none",
            borderRight:i<opts.length-1?`1px solid ${T.b1}`:"none",transition:"background .15s"}}>
          <div style={{fontSize:12.5,fontWeight:700,color:mode===id?"white":T.t2}}>{label}</div>
          <div style={{fontSize:10.5,color:mode===id?"rgba(255,255,255,0.72)":T.t4,marginTop:1}}>{sub}</div>
        </button>
      ))}
    </div>
  );

  // ── total bar renderer ────────────────────────────────────────
  const TotalBar=({total,c,bg,brd,label})=>(
    <div style={{padding:"7px 16px",background:bg,borderRadius:7,border:`1.5px solid ${brd}`,display:"flex",gap:8,alignItems:"center"}}>
      <span style={{fontSize:10,fontWeight:600,color:c,textTransform:"uppercase",letterSpacing:".4px"}}>{label||t("common.total")}</span>
      <span style={{fontSize:16,fontWeight:800,color:c}}>{t("finance.rs_total", { total: total.toLocaleString("en-IN") })}</span>
    </div>
  );

  return(
    <>
      <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.52)",zIndex:400,backdropFilter:"blur(3px)"}}/>
      <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
        background:T.bg,borderRadius:12,
        width:isMaterial||isSubcon||isInvoice?900:700,
        maxWidth:"97vw",maxHeight:"91vh",zIndex:401,
        boxShadow:"0 24px 70px rgba(0,0,0,0.3)",
        display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',sans-serif",overflow:"hidden"}}>

        {/* ── Modal header bar ── */}
        <div style={{background:tc,padding:"12px 16px",display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
          <div style={{width:34,height:34,borderRadius:9,background:"rgba(255,255,255,0.18)",display:"flex",alignItems:"center",justifyContent:"center"}}>
            {isMaterial?<IcBillDue size={16} color="white"/>:isSubcon?<IcTeam size={16} color="white"/>:isInvoice?<IcFileInv size={16} color="white"/>:<IcWallet size={16} color="white"/>}
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:14,fontWeight:800,color:"white"}}>{type}</div>
            <div style={{fontSize:10.5,color:"rgba(255,255,255,0.7)"}}>
              {isMaterial?t("finance.qty_x_rate_total_per_item"):isSubcon?t("finance.link_with_boq_or_enter_work"):isInvoice?t("finance.raise_invoice_link_with_boq_or"):""}
            </div>
          </div>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.15)",border:"none",cursor:"pointer",color:"white",padding:"5px 7px",borderRadius:6,display:"flex"}}>
            <IcX size={14}/>
          </button>
        </div>

        <div style={{flex:1,overflowY:"auto",padding:"14px 16px"}}>

          {/* ════════════════════════════════════════════════════
              TOP HEADER FIELDS — type-aware grid
          ════════════════════════════════════════════════════ */}
          <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,
            padding:"11px 13px",marginBottom:12,
            display:"grid",gridTemplateColumns:hdrCols,gap:9,alignItems:"end"}}>

            {/* Invoice: invoiceNo + dueDate + billDate + client + project */}
            {isInvoice&&(
              <>
                <div>
                  {lbl("Invoice No.")}
                  {/* Read-only: the backend assigns MINV/26-27/001, 002 … (prefix Settings → Paisa aur Wallet; company-wide,
                      har financial year 001 se) inside the insert transaction, so
                      anything typed here would be silently replaced. */}
                  <input value={t("finance.inv_no_auto")} readOnly title={t("finance.save_karte_hi_apne_aap_ban")}
                    style={inp({fontFamily:"monospace",fontSize:12.5,fontWeight:700,background:T.surfaceB,color:T.t4,cursor:"not-allowed"})}/>
                </div>
                <div>
                  {lbl("Invoice Date *")}
                  <input type="date" value={billDate} onChange={e=>setBillDate(e.target.value)}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=T.b1}/>
                </div>
                <div>
                  {lbl("Due Date")}
                  <input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=T.b1}/>
                </div>
                <div>
                  {lbl("Client / Billed To *"+lockTag(partyLocked),T.grn)}
                  {partyLocked
                    ? <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,fontWeight:600,display:"flex",alignItems:"center",gap:6}}><LockIc/>{party||"—"}</div>
                    : <LibrarySelect type="client" value={party} onChange={setParty} placeholder={t("finance.select_client")} accent={T.grn}/>}
                </div>
                <div>
                  {lbl("Project"+lockTag(projectLocked))}
                  {projectLocked
                    ? <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,display:"flex",alignItems:"center",gap:6}}><LockIc/>{project||"—"}</div>
                    : <SearchSelect options={PROJECTS_LIST} value={project} onChange={setProject} placeholder={t("common.select_project")}/>}
                </div>
              </>
            )}

            {/* Material: billDate + delivDate + supplier + project + payDueDate */}
            {isMaterial&&(
              <>
                <div>
                  {lbl("Bill Date *")}
                  <input type="date" value={billDate} onChange={e=>setBillDate(e.target.value)}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
                </div>
                <div>
                  {lbl("Delivery Date"+(isFromGRN?" (from GRN)":""))}
                  {isFromGRN
                    ? <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,display:"flex",alignItems:"center",gap:6}}><LockIc/>{delivDate||"—"}</div>
                    : <input type="date" value={delivDate} onChange={e=>setDelivDate(e.target.value)}
                        style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>}
                </div>
                <div>
                  {lbl("Supplier / Party *"+lockTag(partyLocked))}
                  {partyLocked
                    ? <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,fontWeight:600,display:"flex",alignItems:"center",gap:6}}><LockIc/>{party||"—"}</div>
                    : <LibrarySelect type="supplier" value={party} onChange={setParty} placeholder={t("finance.select_supplier")}/>}
                </div>
                <div>
                  {lbl("Project"+lockTag(projectLocked))}
                  {projectLocked
                    ? <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,display:"flex",alignItems:"center",gap:6}}><LockIc/>{project||t("finance.company_office")}</div>
                    // Company ka apna maal (office / store / sab site ke liye) — 25 Oct 2026.
                    // Khaali project = company level; tab neeche City poochhta hai.
                    : <SearchSelect options={["Company / Office", ...PROJECTS_LIST]} value={project || "Company / Office"}
                        onChange={(v)=>setProject(v==="Company / Office"?"":v)} placeholder={t("common.select_project")}/>}
                </div>
                <div>
                  {lbl(`Payment Due Date — ${partyCreditDays}d credit`)}
                  <input type="date" value={payDueDate} onChange={e=>{setPayDueDate(e.target.value);setPayDueDirty(true);}}
                    style={{...inp(),borderColor:payDueDirty?T.amb:T.b1}} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=payDueDirty?T.amb:T.b1}/>
                  <div style={{fontSize:10,color:payDueDirty?T.amb:T.t4,marginTop:2}}>
                    {payDueDirty?t("finance.custom_overridden_by_user"):`Auto: bill date + ${partyCreditDays} days credit`}
                  </div>
                </div>
              </>
            )}

            {/* Sub-Con: billDate + contractor + project (no account — in linked payment) */}
            {isSubcon&&(
              <>
                <div>
                  {lbl("Bill Date *")}
                  <input type="date" value={billDate} onChange={e=>setBillDate(e.target.value)}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.slt} onBlur={e=>e.target.style.borderColor=T.b1}/>
                </div>
                <div>
                  {lbl("Contractor / Party *"+lockTag(partyLocked))}
                  {partyLocked
                    ? <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,fontWeight:600,display:"flex",alignItems:"center",gap:6}}><LockIc/>{party||"—"}</div>
                    : <LibrarySelect type="subcon" value={party} onChange={setParty} placeholder={t("finance.select_contractor")} accent={T.slt}/>}
                </div>
                <div>
                  {lbl("Project"+lockTag(projectLocked))}
                  {projectLocked
                    ? <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,display:"flex",alignItems:"center",gap:6}}><LockIc/>{project||"—"}</div>
                    : <SearchSelect options={PROJECTS_LIST} value={project} onChange={setProject} placeholder={t("common.select_project")}/>}
                </div>
              </>
            )}

            {/* Bank Transfer: date + from → to */}
            {isBankTransfer&&(
              <>
                <div>
                  {lbl("Date *")}
                  <input type="date" value={billDate} onChange={e=>setBillDate(e.target.value)}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
                </div>
                <div>
                  {lbl("From Account *",T.red)}
                  <SearchSelect options={ACCOUNTS_LIST} value={account} onChange={setAccount} placeholder={t("finance.from")} accent={T.red}/>
                </div>
                <div style={{display:"flex",alignItems:"flex-end",paddingBottom:4,justifyContent:"center"}}>
                  <IcArrow size={18} color={T.t3}/>
                </div>
                <div>
                  {lbl("To Account *",T.grn)}
                  <SearchSelect options={ACCOUNTS_LIST.filter(a=>a!==account)} value={toAccount} onChange={setToAccount} placeholder={t("finance.to")} accent={T.grn}/>
                </div>
              </>
            )}

            {/* Payment types: billDate + party + project + account + mop */}
            {isPayment&&(
              <>
                <div>
                  {lbl("Date *")}
                  <input type="date" value={billDate} onChange={e=>setBillDate(e.target.value)}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
                </div>
                <div>
                  {lbl((type==="Payment Received"?"Received From *":type==="Payment Made"?"Paid To *":isSiteExpense?t("fin_pe.party_label"):"Party *")+lockTag(partyLocked))}
                  {partyLocked ? (
                    <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,fontWeight:600,display:"flex",alignItems:"center",gap:6}}><LockIc/>{party||"—"}</div>
                  ) : isSiteExpense ? (
                    <div style={{display:"flex",gap:6,alignItems:"center"}}>
                      <div style={{flex:1,minWidth:0}}>
                        {pePartyMode==="lib" ? (
                          <SearchSelect options={(dbParties||[]).filter(p=>Number(p.is_staff)!==1).map(p=>p.name)} value={party} onChange={setParty}
                            placeholder={t("fin_pe.lib_ph")}/>
                        ) : (
                          <input value={party} onChange={e=>setParty(e.target.value)}
                            placeholder={t("fin_pe.text_ph")}
                            style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
                        )}
                      </div>
                      <button type="button" onClick={()=>{setPePartyMode(m=>m==="lib"?"text":"lib");setParty("");}}
                        title={pePartyMode==="lib"?t("fin_pe.to_text_tip"):t("fin_pe.to_lib_tip")}
                        style={{flexShrink:0,height:32,padding:"0 10px",borderRadius:6,border:`1px solid ${T.blu}`,background:pePartyMode==="lib"?T.blu:T.bluL,color:pePartyMode==="lib"?"#fff":T.blu,fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                        {pePartyMode==="lib"?t("fin_pe.btn_text"):t("fin_pe.btn_lib")}
                      </button>
                    </div>
                  ) : (type==="Payment Made"||type==="Advance Payment") ? (
                    <div style={{display:"flex",gap:6,alignItems:"center"}}>
                      <AddPartyBtn onClick={()=>setShowNewParty(true)}/>
                      <div style={{flex:1,minWidth:0}}>
                        <SearchSelect options={PAYABLE_LIST} value={party} onChange={setParty}
                            placeholder={t("finance.vendor_subcon_staff")}/>
                      </div>
                    </div>
                  ) : type==="Payment Received" ? (
                    // Inflow can come from a client OR a staff wallet (e.g.
                    // staff reimbursing the company / returning unused cash).
                    // SearchSelect on the merged list — LibrarySelect would
                    // restrict to type="client" and exclude staff.
                    <div style={{display:"flex",gap:6,alignItems:"center"}}>
                      <AddPartyBtn onClick={()=>setShowNewParty(true)}/>
                      <div style={{flex:1,minWidth:0}}>
                        <SearchSelect options={RECEIVABLE_LIST} value={party} onChange={setParty}
                            placeholder={t("finance.client_staff")}/>
                      </div>
                    </div>
                  ) : (
                    <LibrarySelect
                      type={isInvoice?"client":isMaterial?"supplier":isSubcon?"subcon":"any-party"}
                      value={party} onChange={setParty} placeholder={t("finance.select_party")}/>
                  )}
                </div>
                {/* Tender RA bill — only when this party actually has open ones.
                    Optional: chhodne par receipt normal party ledger me hi
                    jayegi, bas kisi RA bill ke Received me nahi giney gi. */}
                {type==="Payment Received" && raBills.length>0 && (
                  <div>
                    {lbl("RA Bill (optional)")}
                    <PickSelect value={raBillId||""} onChange={e=>setRaBillId(e.target.value?Number(e.target.value):null)}
                      style={{...inp(),cursor:"pointer"}}
                      onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}>
                      <option value="">{t("finance.kisi_ra_bill_se_link_nahi")}</option>
                      {raBills.map(b=>(
                        <option key={b.id} value={b.id}>
                          {`RA-${b.bill_no} · ${b.tender_no} · Net ₹${Number(b.net_payable).toLocaleString("en-IN")} · Balance ₹${Number(b.balance).toLocaleString("en-IN")}`}
                        </option>
                      ))}
                    </PickSelect>
                  </div>
                )}
                <div>
                  {lbl("Project"+lockTag(projectLocked))}
                  {/* Project locked when invoked from Project Detail OR GRN;
                      Staff payee → wallet operations are inherently company-
                      level (wallet sits at the company, not a project) and
                      locks to "Company / Office". Otherwise editable
                      SearchSelect with "Company / Office" + project list. */}
                  {projectLocked ? (
                    <div style={{height:32,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surfaceB,fontSize:12.5,color:T.t2,display:"flex",alignItems:"center",gap:6}}><LockIc/>{project||t("finance.company_office")}</div>
                  ) : partyObj?.is_staff===1 ? (
                    <div style={{padding:"7px 9px",borderRadius:6,background:T.surfaceB,border:`1px solid ${T.b1}`,fontSize:12,color:T.t3,display:"flex",alignItems:"center",gap:6}}>
                      <IcBank size={12} color={T.t4}/>
                      <span>{t("finance.company_office")}</span>
                      <span style={{fontSize:10,color:T.t4,marginLeft:"auto"}}>{t("finance.wallet_ops")}</span>
                    </div>
                  ) : (
                    <SearchSelect
                      options={["Company / Office", ...PROJECTS_LIST]}
                      value={project || "Company / Office"}
                      onChange={(v)=>setProject(v==="Company / Office"?"":v)}
                      placeholder={t("finance.project")}/>
                  )}
                </div>
                <div>
                  {lbl("Account *",T.red)}
                  <SearchSelect options={ACCOUNTS_LIST} value={account} onChange={setAccount} placeholder={t("finance.account")} accent={T.red}/>
                </div>
                <div>
                  {lbl("MOP")}
                  <SearchSelect options={MOPS_LIST} value={mop} onChange={setMop} placeholder={t("finance.mode")}/>
                </div>
              </>
            )}
          </div>

          {/* ── Company kharcha kis city ka — sirf jab project nahi chuna ──
              Choice zaroori hai (Save par rok hai); default server bhar deta
              hai jab pakka pata ho. Central sabse neeche, taaki aalas me pehla
              option wahi na ban jaye. */}
          {showCity&&(
            <div style={{background:cityErr?"#FEF2F2":T.surface,borderRadius:8,border:`1.5px solid ${cityErr?T.red:T.b1}`,padding:"10px 14px",marginBottom:12,display:"flex",gap:14,alignItems:"center",flexWrap:"wrap"}}>
              <div style={{flex:"1 1 260px",minWidth:220}}>
                <div style={{fontSize:12.5,fontWeight:700,color:T.t1}}>{t("finance.kis_city_ka_expense")}</div>
                <div style={{fontSize:11.5,color:T.t3,marginTop:2}}>{t("finance.city_hint_no_project")}</div>
              </div>
              <div style={{flex:"1 1 240px",minWidth:220}}>
                <PickSelect value={cityChoice} onChange={e=>{setCityChoice(e.target.value);setCityErr(false);}}
                  style={{...inp(),cursor:"pointer",...(cityErr?{borderColor:T.red}:{})}}>
                  <option value="">{t("finance.city_select_placeholder")}</option>
                  {cityList.map(c=><option key={c.id} value={String(c.id)}>{c.name}</option>)}
                  <option value="central">{t("finance.central_whole_company")}</option>
                </PickSelect>
              </div>
            </div>
          )}

          {/* ════════════════════════════════════════════════════
              BANK TRANSFER — preview + amount
          ════════════════════════════════════════════════════ */}
          {isBankTransfer&&(
            <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"12px 14px",marginBottom:12}}>
              <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12,padding:"10px 14px",background:T.bluL,borderRadius:8,border:`1px solid ${T.bluM}`}}>
                <div style={{flex:1,textAlign:"center"}}>
                  {lbl("From")}
                  <div style={{fontSize:14,fontWeight:800,color:T.red}}>{account||"—"}</div>
                </div>
                <IcArrow size={22} color={T.blu}/>
                <div style={{flex:1,textAlign:"center"}}>
                  {lbl("To")}
                  <div style={{fontSize:14,fontWeight:800,color:T.grn}}>{toAccount||"—"}</div>
                </div>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                <div>
                  {lbl("Transfer Amount (Rs.) *")}
                  <input type="number" min="0" step="any" inputMode="decimal" value={payAmt}
                    onChange={e=>{const v=e.target.value; if(v===""||Number(v)>=0) setPayAmt(v);}}
                    onKeyDown={e=>{if(e.key==="-"||e.key==="e"||e.key==="E") e.preventDefault();}}
                    onWheel={e=>e.currentTarget.blur()} placeholder={t("finance.enter_amount")}
                    style={inp({fontSize:15,fontWeight:700,color:T.blu,borderColor:T.blu+"66",borderWidth:"2px"})}
                    onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.blu+"66"}/>
                </div>
                <div>
                  {lbl("Reference / Note")}
                  <input value={note} onChange={e=>setNote(e.target.value)} placeholder={t("finance.transfer_ref_reason")}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
                </div>
              </div>
            </div>
          )}

          {/* Settling banner — when "Pay" was clicked on a Pending Payment row.
              Shows which bill / PR will be marked paid by this transaction. */}
          {settlesRef&&isPayment&&(
            <div style={{background:T.bluL,border:`1px solid ${T.bluM}`,borderLeft:`3px solid ${T.blu}`,borderRadius:7,padding:"9px 12px",marginBottom:10,display:"flex",alignItems:"center",gap:9}}>
              <IcSend size={13} color={T.blu}/>
              <div style={{flex:1,fontSize:11.5,color:T.t2}}><Rich k="finance.settling_label_on_save_the_source" params={{ label: settlesRef.label, settlesRef: settlesRef.kind==="pr"?"payment request":"bill" }} /></div>
            </div>
          )}

          {/* ════════════════════════════════════════════════════
              PAYMENT TYPES — amount + note
          ════════════════════════════════════════════════════ */}
          {isSiteExpense&&(
            <div role="tablist" style={{display:"flex",gap:6,marginBottom:10}}>
              {[["quick",t("fin_pe.tab_quick")],["material",t("fin_pe.tab_material")]].map(([k,l])=>(
                <button key={k} type="button" role="tab" aria-selected={peTab===k} onClick={()=>setPeTab(k)}
                  style={{flex:1,padding:"8px 10px",borderRadius:7,cursor:"pointer",fontFamily:"inherit",fontSize:12.5,fontWeight:700,
                    border:`1.5px solid ${peTab===k?tc:T.b1}`,background:peTab===k?tc+"14":T.surface,color:peTab===k?tc:T.t3}}>{l}</button>
              ))}
            </div>
          )}
          {isSiteExpense&&(
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10,flexWrap:"wrap"}}>
              <label style={{fontSize:11,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".3px",whiteSpace:"nowrap"}}>{t("fin_pe.head_label")}</label>
              <div style={{flex:1,minWidth:200,maxWidth:340}}>
                <SearchSelect value={peHead} onChange={k=>setPeHead(k||"")}
                  options={[{key:"",label:t("fin_pe.head_none")},...(peHeads||[]).map(h=>({key:String(h.id),label:h.name,sub:h.type||""}))]}
                  placeholder={t("fin_pe.head_ph")}/>
              </div>
              <span style={{fontSize:11,color:T.t4}}>{t("fin_pe.head_hint")}</span>
            </div>
          )}
          {peMat&&(
            <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"12px 14px",marginBottom:12}}>
              {/* Dukaan ki parchi ki photo → line apne aap (mobile wala hi POST /wallets/read-slip) */}
              {peSlipOn&&(<div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBottom:10}}>
                <input ref={peSlipRef} type="file" accept="image/*" style={{display:"none"}} onChange={e=>{
                  const file=e.target.files&&e.target.files[0]; e.target.value=""; if(!file) return;
                  setPeSlip({busy:true,msg:t("fin_pe.slip_uploading"),err:false});
                  uploadManager.add({file,folder:"gb_buildcon/petty_slips",label:file.name,
                    onError:()=>setPeSlip({busy:false,msg:t("fin_pe.slip_upload_fail"),err:true}),
                    onDone:async(url)=>{
                      setPeSlip({busy:true,msg:t("fin_pe.slip_reading"),err:false});
                      const r=await api.post("/wallets/read-slip",{photo_url:url}).catch(()=>null);
                      if(slipReadOff(r)){setPeSlipOffSeen(true);setPeSlip({busy:false,msg:"",err:false});return;}
                      if(!r||!r.success||!r.data){setPeSlip({busy:false,msg:(r&&r.message)||t("fin_pe.slip_unread"),err:true});return;}
                      const items=(r.data.items||[]).map((it,i)=>{const m=it.match||{};return {k:Date.now()+i,
                        material:m.material_id?m.material_name:(it.name||it.text||""),material_id:m.material_id||null,
                        qty:it.qty!=null?String(it.qty):"",unit:m.material_id?(m.unit||"Nos"):(it.unit_raw||it.unit_on_slip||"Nos"),rate:it.rate!=null?String(it.rate):""};});
                      if(items.length) setPeLines(items);
                      const shop=r.data.read&&r.data.read.shop_name;
                      if(shop&&!String(party||"").trim()){setPePartyMode("text");setParty(shop);}
                      const tot=r.data.totals&&r.data.totals.final_total;
                      if(tot&&!peActual) setPeActual(String(tot));
                      setPeSlip({busy:false,msg:t("fin_pe.slip_done",{n:items.length}),err:false});
                    }});
                }}/>
                <button type="button" disabled={peSlip.busy} onClick={()=>peSlipRef.current&&peSlipRef.current.click()}
                  style={{padding:"7px 12px",borderRadius:7,border:`1.5px solid ${T.blu}`,background:T.bluL,color:T.blu,fontSize:12,fontWeight:700,cursor:peSlip.busy?"wait":"pointer",fontFamily:"inherit"}}>
                  {t("fin_pe.slip_btn")}
                </button>
                <span style={{fontSize:11.5,color:peSlip.err?T.red:T.t3,flex:1,minWidth:180}}>{peSlip.msg||t("fin_pe.slip_help")}</span>
              </div>)}
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:"minmax(0,2.4fr) 80px 90px 100px 100px 28px",gap:6,alignItems:"center",fontSize:10.5,fontWeight:700,color:T.t4,textTransform:"uppercase",marginBottom:4,background:T.surface}}>
                <span>{t("fin_pe.c_mat")}</span><span>{t("fin_pe.c_qty")}</span><span>{t("fin_pe.c_unit")}</span><span>{t("fin_pe.c_rate")}</span><span style={{textAlign:"right"}}>{t("fin_pe.c_amt")}</span><span/>
              </div>
              {peLines.map(l=>{
                const upd=(p)=>setPeLines(ls=>ls.map(x=>x.k===l.k?{...x,...p}:x));
                const amtL=Math.round((Number(l.qty)||0)*(Number(l.rate)||0)*100)/100;
                return (
                  <div key={l.k} style={{display:"grid",gridTemplateColumns:"minmax(0,2.4fr) 80px 90px 100px 100px 28px",gap:6,alignItems:"center",marginBottom:6}}>
                    <LibrarySelect type="material" value={l.material} onChange={v=>upd({material:v||"",material_id:null})} placeholder={t("common.search_material")} compact={true}/>
                    <input type="number" min="0" step="any" value={l.qty} onChange={e=>upd({qty:e.target.value})} onWheel={e=>e.currentTarget.blur()} aria-label={t("fin_pe.c_qty")} style={inp()}/>
                    <input value={l.unit} onChange={e=>upd({unit:e.target.value})} aria-label={t("fin_pe.c_unit")} style={inp()}/>
                    <input type="number" min="0" step="any" value={l.rate} onChange={e=>upd({rate:e.target.value})} onWheel={e=>e.currentTarget.blur()} aria-label={t("fin_pe.c_rate")} style={inp()}
                      onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();setPeLines(ls=>[...ls,{k:Date.now(),material:"",material_id:null,qty:"",unit:"Nos",rate:""}]);}}}/>
                    <span style={{textAlign:"right",fontSize:12.5,fontWeight:700,color:T.t1}}>{amtL?"₹"+amtL.toLocaleString("en-IN"):"—"}</span>
                    <button type="button" aria-label={t("fin_pe.remove")} onClick={()=>setPeLines(ls=>ls.length>1?ls.filter(x=>x.k!==l.k):[{k:Date.now(),material:"",material_id:null,qty:"",unit:"Nos",rate:""}])}
                      style={{border:"none",background:"none",color:T.t4,cursor:"pointer",fontSize:16}}>×</button>
                  </div>
                );
              })}
              <button type="button" onClick={()=>setPeLines(ls=>[...ls,{k:Date.now(),material:"",material_id:null,qty:"",unit:"Nos",rate:""}])}
                style={{width:"100%",padding:"7px",borderRadius:7,border:`1.5px dashed ${T.blu}`,background:T.surface,color:T.blu,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit",marginBottom:10}}>
                {t("fin_pe.add_line")}
              </button>
              <div style={{display:"grid",gridTemplateColumns:gstInv.on?"1fr 2.4fr":"1fr 1fr 1.4fr",gap:10,alignItems:"end"}}>
                <div>
                  {lbl(t("fin_pe.total"))}
                  <div style={{height:32,display:"flex",alignItems:"center",fontSize:15,fontWeight:800,color:tc}}>₹{peTotal.toLocaleString("en-IN")}</div>
                </div>
                {/* GST bill Haan: "Actual paid" GST patti ke neeche "Kitna diya" ban jaata hai */}
                {!gstInv.on&&<div>
                  {lbl(t("fin_pe.actual"))}
                  <input type="number" min="0" step="any" value={peActual} onChange={e=>setPeActual(e.target.value)} onWheel={e=>e.currentTarget.blur()}
                    placeholder={peTotal?String(peTotal):"0"} style={inp({fontWeight:700})}/>
                </div>}
                <div>
                  {lbl("Description / Note")}
                  <input value={note} onChange={e=>setNote(e.target.value)} placeholder={t("fin_pe.note_ph")} style={inp()}/>
                </div>
              </div>
              {!gstInv.on&&Number(peActual)>0&&peTotal>0&&Math.abs(Number(peActual)-peTotal)>=0.01&&(
                <div style={{marginTop:6,fontSize:11.5,color:T.amb}}>{t("fin_pe.actual_diff",{actual:"₹"+Number(peActual).toLocaleString("en-IN"),diff:"₹"+Math.abs(Number(peActual)-peTotal).toLocaleString("en-IN")})}</div>
              )}
              <div style={{marginTop:6,fontSize:11,color:T.t4}}>{t("fin_pe.stock_note")}</div>
            </div>
          )}
          {isPayment&&!peMat&&(
            <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"12px 14px",marginBottom:12,display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <div>
                {/* TDS Haan: yahan TDS samet rakam (GROSS); bank se utna kam jaata hai */}
                {lbl(isTdsPay&&tdsOn?t("tdsc.amt_gross_label"):"Amount (Rs.) *")}
                <input type="number" min="0" step="any" inputMode="decimal" autoFocus value={payAmt}
                  onChange={e=>{const v=e.target.value; if(v===""||Number(v)>=0) setPayAmt(v);}}
                  onKeyDown={e=>{if(e.key==="-"||e.key==="e"||e.key==="E") e.preventDefault();}}
                  onWheel={e=>e.currentTarget.blur()} placeholder={t("finance.enter_amount")}
                  style={inp({fontSize:15,fontWeight:700,color:tc,borderColor:tc+"66",borderWidth:"2px"})}
                  onFocus={e=>e.target.style.borderColor=tc} onBlur={e=>e.target.style.borderColor=tc+"66"}/>
                {isTdsPay&&tdsOn&&Number(payAmt)>0&&<div style={{fontSize:11.5,fontWeight:700,color:T.ind,marginTop:4}}>{t("tdsc.bank_net",{net:"₹"+payNet.toLocaleString("en-IN"),tds:"₹"+tdsD.amount.toLocaleString("en-IN")})}</div>}
              </div>
              <div>
                {lbl("Description / Note")}
                <input value={note} onChange={e=>setNote(e.target.value)} placeholder={t("finance.what_is_this_payment_for")}
                  style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
              </div>
            </div>
          )}
          {/* Thekedar ka TDS (8 Dec 2026) — Payment Made / Advance; cash par sirf ek line */}
          {isTdsPay&&(
            <TdsStrip value={tdsV} onChange={setTdsV} partyId={tdsPartyId} mode="payment" base={Number(payAmt)||0} cashBlocked={tdsCash}
              style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"10px 14px",marginBottom:12}}/>
          )}
          {/* Petty Cash: dukaan ka GST bill (Phase E) — Quick tab me sirf poore bill par ek % */}
          {isSiteExpense&&(
            <GstBillStrip value={gstInv} onChange={setGstInv} lines={gstLines} base={peMat?0:Number(payAmt)||0} billTotal={gstBillTotal}
              billDate={billDate} partyId={gstPartyId} allowItems={peMat} payLabel={peMat?t("fin_gstb.bill_total"):t("fin_gstb.paid")}
              style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"10px 14px",marginBottom:gstPeMat?0:12,
                ...(gstPeMat?{borderBottomLeftRadius:0,borderBottomRightRadius:0}:{})}}/>
          )}
          {/* Kitne ka bill, kitna diya — GST patti ke theek neeche (owner, 6 Dec) */}
          {gstPeMat&&(
            <div style={{display:"flex",alignItems:"flex-end",gap:16,flexWrap:"wrap",padding:"10px 14px",marginBottom:12,
              border:`1px solid ${T.b1}`,borderTop:"none",borderRadius:"0 0 8px 8px",background:T.surfaceB}}>
              <div>
                {lbl(t("fin_gstb.bill_total"))}
                <div style={{fontSize:16,fontWeight:800,color:T.t1,fontVariantNumeric:"tabular-nums",lineHeight:"32px"}}>₹{gstD.calc.total.toLocaleString("en-IN")}</div>
              </div>
              <div style={{width:200}}>
                {lbl(t("wallet_web.kitna_diya"))}
                <input type="number" min="0" step="any" value={peActual} onChange={e=>setPeActual(e.target.value)} onWheel={e=>e.currentTarget.blur()}
                  placeholder={String(gstD.calc.total)} style={inp({textAlign:"right",fontWeight:700,fontSize:15})}/>
              </div>
              <div style={{fontSize:11.5,paddingBottom:9,color:gstPaidFar?T.red:T.t3,fontWeight:gstPaidFar?700:500}}>
                {gstPaidFar?t("fin_gstb.paid_far",{max:MAX_ROUND})
                  :Math.abs(gstPaid-gstD.calc.total)>=0.005
                    ?t(gstPaid<gstD.calc.total?"fin_gstb.paid_less":"fin_gstb.paid_more",{amt:"₹"+Math.abs(gstPaid-gstD.calc.total).toLocaleString("en-IN")})
                    :t("fin_gstb.paid_same")}
              </div>
            </div>
          )}
          {/* GST bill lena hai? — ek chhoti line, sirf party ko paisa bahar */}
          {gstParty&&!peMat&&(
            <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",margin:"-4px 0 12px",padding:"0 2px",fontSize:12,color:T.t2}}>
              <span style={{fontWeight:600}}>{t("fin_gst.q")}</span>
              <div role="radiogroup" aria-label={t("fin_gst.q")} style={{display:"inline-flex",border:`1px solid ${T.b1}`,borderRadius:6,overflow:"hidden"}}>
                {[[true,t("fin_gst.yes")],[false,t("fin_gst.no")]].map(([v,l])=>(
                  <button key={l} type="button" role="radio" aria-checked={gstOn===v}
                    onClick={()=>{setGstTouched(true);setGstOnPick(v);}}
                    style={{padding:"3px 12px",border:"none",fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",
                      background:gstOn===v?T.indL:T.surface,color:gstOn===v?T.ind:T.t3}}>{l}</button>
                ))}
              </div>
              {gstOn&&(
                <label style={{display:"inline-flex",alignItems:"center",gap:6,color:T.t3}}>
                  {t("fin_gst.amt_label")}
                  <input type="number" min="0" step="any" inputMode="decimal" value={gstAmt}
                    onChange={e=>{const v=e.target.value; if(v===""||Number(v)>=0){setGstTouched(true);setGstOnPick(true);setGstAmtPick(v);}}}
                    onKeyDown={e=>{if(e.key==="-"||e.key==="e"||e.key==="E") e.preventDefault();}}
                    onWheel={e=>e.currentTarget.blur()}
                    style={inp({width:120,height:26,borderColor:gstOver?T.red:T.b1})}/>
                </label>
              )}
              {!gstTouched&&<span style={{fontSize:11,color:T.t4}}>{t("fin_gst.auto_hint")}</span>}
              {gstOver&&<span style={{fontSize:11,color:T.red}}>{t("fin_gst.amt_over")}</span>}
              {gstCovered>0.005&&<span style={{flexBasis:"100%",fontSize:11,color:T.ind}}>{t("fin_gstb.covered_hint",{amt:"₹"+gstCovered.toLocaleString("en-IN")})}</span>}
            </div>
          )}

          {/* ════════════════════════════════════════════════════
              PAYMENT ALLOCATION — settle this payment against outstanding bills
          ════════════════════════════════════════════════════ */}
          {allocEnabled && outstanding.length>0 && (
            <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,marginBottom:12,overflow:"hidden"}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 12px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}>
                <span style={{fontSize:11,fontWeight:700,color:T.t3,textTransform:"uppercase",letterSpacing:".4px"}}>
                  {isPaymentReceived?t("finance.kis_invoice_ke_against"):t("finance.kis_bill_ke_against")} — {party} ke {outstanding.length} outstanding
                </span>
                <div style={{display:"flex",gap:4,background:T.b1+"55",borderRadius:6,padding:2}}>
                  {[["auto","Auto (FIFO)"],["manual","Manual"]].map(([m,l])=>(
                    <button key={m} type="button" onClick={()=>setAllocAuto(m==="auto")}
                      style={{padding:"3px 10px",borderRadius:5,border:"none",fontSize:10.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit",background:(allocAuto===(m==="auto"))?T.surface:"transparent",color:(allocAuto===(m==="auto"))?T.blu:T.t3,boxShadow:(allocAuto===(m==="auto"))?"0 1px 2px rgba(0,0,0,.12)":"none"}}>{l}</button>
                  ))}
                </div>
              </div>
              <div style={{maxHeight:190,overflowY:"auto"}}>
                {outstanding.map(it=>{
                  const alloc=allocPreview.map[it.target_id]||0;
                  const on=alloc>0.005;
                  const dt=it.date?new Date(it.date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"";
                  const isReimb=it.target_type==="reimbursement";
                  return(
                    <div key={it.target_id} style={{display:"grid",gridTemplateColumns:"22px 1fr 96px 104px",gap:8,alignItems:"center",padding:"8px 12px",borderBottom:`1px solid ${T.b1}`,background:on?T.grnL+"55":"transparent"}}>
                      <span style={{display:"flex",justifyContent:"center"}}>
                        {allocAuto
                          ? <span style={{width:15,height:15,borderRadius:4,border:`1.5px solid ${on?T.grn:T.b2}`,background:on?T.grn:"transparent",display:"flex",alignItems:"center",justifyContent:"center",color:"white",fontSize:10,fontWeight:800}}>{on?"✓":""}</span>
                          : <input type="checkbox" checked={on} onChange={e=>setAllocPick(p=>({...p,[it.target_id]:e.target.checked?it.remaining:0}))} style={{width:15,height:15,cursor:"pointer",accentColor:T.grn}}/>}
                      </span>
                      <div style={{minWidth:0}}>
                        <div style={{fontSize:12,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                          {isReimb?t("finance.on_behalf_paid"):(it.label||`Bill #${it.target_id}`)}
                          {isReimb&&<span style={{marginLeft:6,fontSize:9,fontWeight:700,color:T.ind,background:T.indL,padding:"1px 5px",borderRadius:7}}>REIMBURSE</span>}
                        </div>
                        <div style={{fontSize:10,color:T.t4}}>{t("finance.dtit_remaining_it2", { dt, it: it.project_name?` · ${it.project_name}`:"", it2: it.remaining.toLocaleString("en-IN") })}</div>
                      </div>
                      <div style={{fontSize:11,color:T.t4,textAlign:"right"}}>{t("finance.of_it", { it: it.amount.toLocaleString("en-IN") })}</div>
                      {allocAuto
                        ? <div style={{fontSize:12.5,fontWeight:700,color:on?T.grn:T.t4,textAlign:"right"}}>{on?`₹${alloc.toLocaleString("en-IN")}`:"—"}</div>
                        : <input type="number" min="0" step="any" inputMode="decimal" value={allocPick[it.target_id]||""} placeholder="0"
                            onChange={e=>{const v=e.target.value; if(v===""||Number(v)>=0) setAllocPick(p=>({...p,[it.target_id]:v}));}}
                            onKeyDown={e=>{if(e.key==="-"||e.key==="e"||e.key==="E") e.preventDefault();}}
                            onWheel={e=>e.currentTarget.blur()}
                            style={inp({textAlign:"right",fontSize:12,height:28,fontWeight:700,color:T.grn})}/>}
                    </div>
                  );
                })}
              </div>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 12px",background:T.surfaceB,borderTop:`1px solid ${T.b1}`}}>
                <span style={{fontSize:11,color:T.t3}}>{t("finance.allocated")} <b style={{color:T.grn}}>₹{allocPreview.allocated.toLocaleString("en-IN")}</b></span>
                {allocPreview.advance>0.5
                  ? <span style={{fontSize:11,fontWeight:700,color:T.amb}}>{t("finance.advance_bacha_allocpreview", { allocPreview: allocPreview.advance.toLocaleString("en-IN") })}</span>
                  : <span style={{fontSize:11,color:T.t4}}>{t("finance.poora_allocate_ho_gaya")}</span>}
              </div>
            </div>
          )}

          {/* ════════════════════════════════════════════════════
              MATERIAL PURCHASE BILL — Excel rows
          ════════════════════════════════════════════════════ */}
          {isMaterial&&(
            <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
              {/* GRN prefill notice */}
              {prefillGRN&&<div style={{padding:"7px 12px",background:T.grnL,borderBottom:"1px solid "+T.grnM,fontSize:11.5,color:T.grn,display:"flex",gap:6,alignItems:"center"}}>
                <span style={{fontWeight:700}}>{t("finance.grn_se_linked")}</span> {t("finance.material_qty_locked_rate_aur_notes")}
              </div>}
              {/* GRN ka bill line-wise: jo cheez is bill me nahi wo Unbilled me rehti hai */}
              {prefillGRN?.leftOver?.length>0&&<div style={{padding:"6px 12px",background:T.ambL,borderBottom:"1px solid "+T.ambM,fontSize:11.5,color:T.amb}}>
                {t("finance.bill_left_unbilled",{n:prefillGRN.leftOver.length,names:prefillGRN.leftOver.slice(0,4).join(", ")+(prefillGRN.leftOver.length>4?" …":"")})}
              </div>}
              {(()=>{
                const gr=rows.filter(r=>r.fromGRN&&r.material&&r.qty);
                const blank=gr.filter(r=>!r.rate).length;
                return blank>0&&blank<gr.length
                  ?<div style={{padding:"6px 12px",background:T.ambL,borderBottom:"1px solid "+T.ambM,fontSize:11.5,color:T.amb}}>{t("finance.bill_blank_rate_left",{n:blank})}</div>
                  :null;
              })()}
              {/* P1: GRN auto-suggest dropdown (only when modal opened WITHOUT prefill + vendor has unbilled GRNs) */}
              {!prefillGRN&&availableGRNs.length>0&&(
                <div style={{padding:"9px 12px",background:T.ambL,borderBottom:`1px solid ${T.ambM}`,display:"flex",gap:9,alignItems:"center",flexWrap:"wrap"}}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={T.amb} strokeWidth="2.2" strokeLinecap="round" style={{flexShrink:0}}><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
                  <div style={{flex:1,minWidth:200}}>
                    <div style={{fontSize:11.5,fontWeight:700,color:T.amb}}>{t("finance.party_ke_projectlocked_availablegrns_unbilled_grn", { party, projectLocked: projectLocked && project ? `${project} project me ` : "", availableGRNs: availableGRNs.length, availableGRNs2: availableGRNs.length===1?"hai":"hain" })}</div>
                    <div style={{fontSize:10.5,color:T.t3,marginTop:1}}>
                      {projectLocked && project
                        ? t("finance.sirf_is_project_ke_grns_filter")
                        : t("finance.bill_ko_grn_se_link_karne")}
                    </div>
                  </div>
                  <PickSelect value={selectedGRNId||""} onChange={e=>pickGRN(e.target.value?parseInt(e.target.value):null)}
                    style={{height:32,padding:"0 9px",borderRadius:6,border:`1.5px solid ${selectedGRNId?T.grn:T.amb}`,background:selectedGRNId?T.grnL:T.surface,fontSize:12,fontWeight:600,color:selectedGRNId?T.grn:T.amb,outline:"none",cursor:"pointer",fontFamily:"inherit",minWidth:200}}>
                    <option value="">{t("finance.direct_purchase_no_grn")}</option>
                    {availableGRNs.map(g=>{
                      const dt=g.received_date?new Date(g.received_date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"";
                      const itemCount=(g.items||[]).length;
                      return <option key={g.id} value={g.id}>{g.grn_number} · {dt} · {itemCount} item{itemCount!==1?"s":""}</option>;
                    })}
                  </PickSelect>
                  {selectedGRNId&&(
                    <span style={{fontSize:10.5,fontWeight:700,color:T.grn,padding:"3px 8px",background:T.grnL,borderRadius:12,border:`1px solid ${T.grnM}`}}>{t("finance.linked")}</span>
                  )}
                </div>
              )}
              {/* Delivery issues — site ne receive karte waqt darj kiye the.
                  Rate bharne se PEHLE dikhte hain taki deduction ka faisla
                  ho sake. Ticked = bill par dikhega, untick = nahi. */}
              {grnIssueList.length>0&&(
                <div style={{margin:"0 0 10px",padding:"10px 12px",background:T.redL,border:`1px solid ${T.redM}`,borderLeft:`3px solid ${T.red}`,borderRadius:7}}>
                  <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:7}}>
                    <span style={{fontSize:13}}>⚠️</span>
                    <span style={{fontSize:11.5,fontWeight:700,color:T.red}}>{t("finance.is_delivery_me_grnissuelist_issue_tha", { grnIssueList: grnIssueList.length })}</span>
                    <div style={{flex:1}}/>
                    <span style={{fontSize:10,color:T.t3}}>
                      {flaggedIssues.size} of {grnIssueList.length} ticked
                    </span>
                  </div>
                  <div style={{fontSize:10.5,color:T.t3,marginBottom:8}}>
                   {t("finance.ticked_issue_bill_ke_saath_judega")}
                  </div>
                  {grnIssueList.map(iss=>{
                    const on=flaggedIssues.has(iss.id);
                    return(
                      <label key={iss.id}
                        style={{display:"flex",alignItems:"flex-start",gap:8,padding:"7px 9px",marginBottom:5,background:on?T.surface:"transparent",border:`1px solid ${on?T.redM:T.b1}`,borderRadius:6,cursor:"pointer"}}>
                        <input type="checkbox" checked={on}
                          onChange={()=>setFlaggedIssues(prev=>{
                            const next=new Set(prev);
                            if(next.has(iss.id)) next.delete(iss.id); else next.add(iss.id);
                            return next;
                          })}
                          style={{cursor:"pointer",width:14,height:14,accentColor:T.red,marginTop:2,flexShrink:0}}/>
                        <span style={{fontSize:9,fontWeight:700,padding:"2px 6px",borderRadius:8,background:T.red,color:"white",flexShrink:0,marginTop:1}}>{issueTypeLabel(iss.issue_type)}</span>
                        <span style={{fontSize:11.5,color:T.t1,flex:1,wordBreak:"break-word"}}>
                          {iss.note||"—"}
                          <span style={{color:T.t4,fontSize:10}}> · {iss.raised_by_name||"—"}</span>
                        </span>
                        {iss.photo_url&&(
                          <a href={iss.photo_url} target="_blank" rel="noreferrer" onClick={e=>e.stopPropagation()}
                            title={t("finance.photo_proof_kholo")} style={{flexShrink:0,textDecoration:"none",fontSize:12}}>📎</a>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
              <div className="gbf-box">
              <div className="gbf-head" style={{display:"grid",gridTemplateColumns:colTpl,padding:"9px 12px",background:T.sb,gap:7,borderBottom:`2px solid ${T.sbH}`}}>
                {["#","Material Name","Category","Description","Qty","UOM","Rate","Total",""].map((h,i)=>(
                  <span key={i} style={{fontSize:10,fontWeight:700,color:"rgba(255,255,255,0.82)",textTransform:"uppercase",letterSpacing:".4px",textAlign:(i===4||i===6||i===7)?"right":(i===0||i===5)?"center":"left"}}>{h}</span>
                ))}
              </div>
              {rows.map((row,idx)=>(
                <div key={row.id} style={{background:idx%2===0?T.surface:T.surfaceB,borderBottom:`1px solid ${T.b1}`}}>
                <div style={{display:"grid",gridTemplateColumns:colTpl,gap:7,padding:"7px 12px",alignItems:"center"}}>
                  <span style={{fontSize:11.5,color:T.t4,textAlign:"center",fontWeight:600}}>{idx+1}{row.fromGRN&&<span title={t("finance.locked_from_grn")} style={{marginLeft:3,display:"inline-flex",verticalAlign:"middle"}}><LockIc size={9}/></span>}</span>
                  {/* Material — locked only for rows from GRN, new added rows editable */}
                  {row.fromGRN
                    ?<div style={{padding:"5px 8px",borderRadius:5,background:T.surfaceB,border:"1px solid "+T.b1,fontSize:12,color:T.t1,fontWeight:600,height:30,display:"flex",alignItems:"center",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{row.material||"—"}</div>
                    :<LibrarySelect type="material" inputRef={el=>{if(el) matRowRefs.current[row.id]=el;}} value={row.material} onChange={v=>updRow(row.id,"material",v)} placeholder={t("common.search_material")} compact={true}/>
                  }
                  <SearchSelect options={MAT_HEADS} value={row.head} onChange={v=>updRow(row.id,"head",v)} compact={true}/>
                  <input data-field="desc" value={row.desc} onChange={e=>updRow(row.id,"desc",e.target.value)} placeholder={t("finance.grade_spec_brand")}
                    style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
                  {/* Qty — locked only for GRN rows; derived (dashed) when Rate+Total were typed.
                      On dual-unit rows this column is the RECEIVED measure, not the billing
                      basis — the strip below carries the qty that Rate/Total multiply. */}
                  {row.fromGRN
                    ?<div title={row.altOn?t("finance.received_qty_bill_neeche_wali_billing"):undefined}
                      style={{padding:"5px 8px",borderRadius:5,background:T.surfaceB,border:"1px solid "+T.b1,fontSize:12,color:row.altOn?T.t3:T.t1,fontWeight:600,height:30,display:"flex",alignItems:"center",justifyContent:"flex-end"}}>{row.qty}</div>
                    :<input type="number" value={row.qty} onChange={e=>updRow(row.id,"qty",e.target.value)} placeholder="0"
                      title={row.altOn?t("finance.received_qty_bill_neeche_wali_billing"):(row._d==="qty"?t("finance.auto_total_rate_type_karke_fix"):(row._pick==="qty"?t("finance.selected_total_adjust_karoge_to_qty"):undefined))}
                      style={inp(row._d==="qty"
                        ?{textAlign:"right",borderStyle:"dashed",background:T.surfaceB,color:T.t2}
                        :row._pick==="qty"?{textAlign:"right",background:T.ambL,boxShadow:`inset 0 0 0 1.5px ${T.amb}`}:{textAlign:"right"})}
                      onFocus={e=>{e.target.style.borderColor=T.blu;updPick(row.id,"qty");}} onBlur={e=>e.target.style.borderColor=T.b1}/>
                  }
                  {(()=>{
                    const lib=matLib.find(m=>(m.name||"").trim().toLowerCase()===(row.material||"").trim().toLowerCase());
                    // GRN se aayi line: qty GRN ki unit me hai, to wahi dikhe —
                    // band (GRN me hi badlo). Baaki row: Library → Units ki list,
                    // default material ki Library unit; jo dikhe wahi save (D, A12).
                    // Pehle material bharte hi Library ki unit par taala tha.
                    const u=row.unit||lib?.unit||"—";
                    return row.fromGRN
                      ?<div title={t("finance.locked_from_grn")} style={{padding:"5px 8px",borderRadius:5,background:T.surfaceB,border:"1px solid "+T.b1,fontSize:11.5,color:T.t2,fontWeight:600,height:30,display:"flex",alignItems:"center",justifyContent:"center",gap:3}}><LockIc size={10}/>{u}</div>
                      :<SearchSelect options={unitOptsFor(row.unit)} value={row.unit} onChange={v=>updRow(row.id,"unit",v)} compact={true}/>;
                  })()}
                  <input type="number" value={row.rate} onChange={e=>updRow(row.id,"rate",e.target.value)} placeholder="0"
                    title={row._d==="rate"?(lineApprox(row)?t("finance.auto_total_qty_approx_bill_amount"):t("finance.auto_total_qty")):(row._pick==="rate"?t("finance.selected_total_adjust_karoge_to_rate"):undefined)}
                    style={inp(row._d==="rate"
                      ?{textAlign:"right",borderStyle:"dashed",borderColor:T.amb,background:T.surfaceB,color:T.t2}
                      :row._pick==="rate"?{textAlign:"right",borderColor:T.amb,background:T.ambL,boxShadow:`inset 0 0 0 1.5px ${T.amb}`}:{textAlign:"right",borderColor:T.amb,background:T.ambL})}
                    onFocus={e=>{e.target.style.borderColor=T.amb;updPick(row.id,"rate");}} onBlur={e=>e.target.style.borderColor=T.amb}
                    onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addRow();}}}/>
                  <input type="number" value={row.total} onChange={e=>updRow(row.id,"total",e.target.value)} placeholder="0"
                    title={row._d==="total"?t("finance.auto_qty_rate_bill_ka_final"):t("finance.entered_total_yahi_bill_amount_banega")}
                    style={inp(row._d==="total"
                      ?{textAlign:"right",fontWeight:700,borderStyle:"dashed",background:T.surfaceB,color:Number(row.total)>0?T.grn:T.t4}
                      :{textAlign:"right",fontWeight:700,borderColor:T.grnM,background:T.grnL,color:T.grn})}
                    onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=row._d==="total"?T.b1:T.grnM}
                    onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addRow();}}}/>
                  <button onClick={()=>removeRow(row.id)} style={{background:"none",border:"none",cursor:rows.length>1?"pointer":"not-allowed",color:rows.length>1?T.red:T.b2,display:"flex",padding:0,alignItems:"center",justifyContent:"center"}}>
                    <IcX size={12} color="currentColor"/>
                  </button>
                </div>
                {(()=>{
                  // Site ke stock ki unit se alag — wazan ho to sirf preview, warna "1 {unit} = kitne {stock}?" (D.4)
                  const cv=convOf(row); if(!cv) return null;
                  const bu=rowRecv(row).unit;
                  if(cv.weight) return <div style={{padding:"0 12px 6px 47px",fontSize:10.5,color:T.t3}}>{t("unit.stock_preview",{qty:cv.qty,stock:cv.stock})}</div>;
                  const err=row._factorErr&&cv.need;
                  return (
                    <div style={{margin:"0 12px 7px 47px",padding:"6px 10px",borderRadius:6,background:T.ambL,border:"1px solid "+(err?T.red:T.ambM)}}>
                      <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                        <span style={{fontSize:11.5,color:T.amb,fontWeight:600,flex:"1 1 240px"}}>{t("unit.stock_differs",{material:String(row.material).trim(),stock:cv.stock,unit:bu})}</span>
                        <input type="number" min="0" step="any" value={row.stock_factor||""} onChange={e=>setRows(p=>p.map(r=>r.id===row.id?{...r,stock_factor:e.target.value,_factorErr:false}:r))}
                          style={inp({width:90,borderColor:err?T.red:T.ambM})}/>
                        <span style={{fontSize:11.5,color:T.t2}}>{cv.stock}</span>
                        <button type="button" onClick={()=>setRows(p=>p.map(r=>r.id===row.id?{...r,unit:cv.stock,qty:"",stock_factor:"",_factorErr:false}:r))/* qty doosri unit ki thi — khaali, dobara likho (D review) */}
                          style={{padding:"3px 10px",borderRadius:14,border:"1px solid "+T.ambM,background:T.surface,color:T.amb,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                          {t("unit.keep_stock",{stock:cv.stock})}
                        </button>
                      </div>
                      {cv.factor?<div style={{fontSize:10.5,color:T.t3,marginTop:3}}>{t("unit.stock_preview",{qty:cv.qty,stock:cv.stock})}</div>:null}
                      {err?<div style={{fontSize:10.5,color:T.red,fontWeight:600,marginTop:3}}>{t("unit.need_factor",{unit:bu,stock:cv.stock})}</div>:null}
                    </div>
                  );
                })()}
                {(row.grnHadAlt||row.material)&&<DualBillStrip row={row} onFields={(obj,touchField)=>updRowFields(row.id,obj,touchField)}/>}
                </div>
              ))}
              </div>
              <div style={{padding:"8px 12px",background:T.surfaceB,borderTop:`1px solid ${T.b1}`,display:"flex",alignItems:"center",gap:10}}>
                <button onClick={addRow}
                  style={{display:"flex",alignItems:"center",gap:5,padding:"5px 12px",borderRadius:6,background:T.surface,border:`1.5px dashed ${T.b2}`,color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer"}}
                  onMouseEnter={e=>{e.currentTarget.style.borderColor=T.blu;e.currentTarget.style.color=T.blu;}}
                  onMouseLeave={e=>{e.currentTarget.style.borderColor=T.b2;e.currentTarget.style.color=T.t3;}}>
                  <IcAdd size={12} color="currentColor"/> {t("finance.add_row")}
                </button>
                <span style={{fontSize:10.5,color:T.t4}}>{rows.length} item{rows.length>1?"s":""}</span>
                <div style={{flex:1}}/>
                <TotalBar total={grandTotal} c={T.grn} bg={T.grnL} brd={T.grnM} label={t("common.grand_total")}/>
              </div>
              {/* Vendor ka GST bill isi bill ke saath (Phase E) — GRN wali line par bhi GST % badal sakte ho */}
              <GstBillStrip value={gstInv} onChange={setGstInv} lines={gstLines} billDate={billDate} partyId={gstPartyId}
                payLabel={t("fin_gstb.pay_vendor")} style={{padding:"10px 12px",borderTop:`1px solid ${T.b1}`}}/>
              <div style={{padding:"8px 12px 11px",borderTop:`1px solid ${T.b1}`}}>
                {lbl("Remark / Note (optional)")}
                <input value={note} onChange={e=>setNote(e.target.value)} placeholder={t("finance.any_additional_remarks")}
                  style={{...inp(),marginTop:3}}
                  onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
              </div>
            </div>
          )}

          {/* ════════════════════════════════════════════════════
              SUB-CON BILL — mode toggle + BOQ / Fresh
          ════════════════════════════════════════════════════ */}
          {isSubcon&&(
            <div>
              <ModeToggle mode={subMode} setMode={setSubMode} c={T.slt}
                opts={[["boq","Link with BOQ","Pick work items from project BOQ"],["fresh","Fresh Entry","Enter work items manually"]]}/>

              {subMode==="boq"&&(
                <div className="gbf-box" style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:10}}>
                  <div style={{display:"grid",gridTemplateColumns:"28px 1fr 1fr 80px 60px 100px 95px 95px",padding:"7px 12px",background:T.sb,gap:7}} className="gbf-head">
                    {["","Work Item","Description","BOQ Qty","Unit","Subcon Rate","Claim Qty","Amount"].map((h,i)=>(
                      <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px"}}>{h}</span>
                    ))}
                  </div>
                  {SUBCON_BOQ.map(b=><SubBoqRow key={b.id} b={b}/>)}
                  <div style={{padding:"9px 12px",background:T.surfaceB,borderTop:`2px solid ${T.b2}`,display:"flex",alignItems:"center",gap:12}}>
                    <span style={{fontSize:11,color:T.t3}}>{Object.values(subBoqSel).filter(Boolean).length} item{Object.values(subBoqSel).filter(Boolean).length!==1?"s":""} selected</span>
                    <div style={{flex:1}}/>
                    <TotalBar total={subBoqTotal} c={T.slt} bg={T.sltL} brd={T.b2} label={t("finance.bill_total")}/>
                  </div>
                </div>
              )}

              {subMode==="fresh"&&(
                <div className="gbf-box" style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:10}}>
                  <div style={{display:"grid",gridTemplateColumns:subColTpl,padding:"7px 12px",background:T.sb,gap:7}} className="gbf-head">
                    {["#","Work Type","Head","Description","Qty","Unit","Rate","Total",""].map((h,i)=>(
                      <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px"}}>{h}</span>
                    ))}
                  </div>
                  {rows.map((row,idx)=>(
                    <div key={row.id} style={{display:"grid",gridTemplateColumns:subColTpl,gap:7,padding:"7px 12px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:idx%2===0?T.surface:T.surfaceB}}>
                      <span style={{fontSize:11.5,color:T.t4,textAlign:"center",fontWeight:600}}>{idx+1}</span>
                      <SearchSelect
                        inputRef={el=>{if(el) matRowRefs.current[row.id]=el;}}
                        options={WORK_TYPES} value={row.material} onChange={v=>updRow(row.id,"material",v)}
                        compact={true} accent={T.slt} placeholder={t("finance.work_type")}/>
                      <SearchSelect options={MAT_HEADS} value={row.head} onChange={v=>updRow(row.id,"head",v)} compact={true}/>
                      <input value={row.desc} onChange={e=>updRow(row.id,"desc",e.target.value)} placeholder={t("finance.area_location_floor")}
                        style={inp()} onFocus={e=>e.target.style.borderColor=T.slt} onBlur={e=>e.target.style.borderColor=T.b1}/>
                      <input type="number" value={row.qty} onChange={e=>updRow(row.id,"qty",e.target.value)} placeholder="0"
                        title={row._d==="qty"?t("finance.auto_total_rate_type_karke_fix"):(row._pick==="qty"?t("finance.selected_total_adjust_karoge_to_qty"):undefined)}
                        style={inp(row._d==="qty"
                          ?{textAlign:"right",borderStyle:"dashed",background:T.surfaceB,color:T.t2}
                          :row._pick==="qty"?{textAlign:"right",background:T.ambL,boxShadow:`inset 0 0 0 1.5px ${T.amb}`}:{textAlign:"right"})}
                        onFocus={e=>{e.target.style.borderColor=T.slt;updPick(row.id,"qty");}} onBlur={e=>e.target.style.borderColor=T.b1}/>
                      <SearchSelect options={UNITS} value={row.unit} onChange={v=>updRow(row.id,"unit",v)} compact={true}/>
                      <input type="number" value={row.rate} onChange={e=>updRow(row.id,"rate",e.target.value)} placeholder="0"
                        title={row._d==="rate"?t("finance.auto_total_qty"):(row._pick==="rate"?t("finance.selected_total_adjust_karoge_to_rate"):undefined)}
                        style={inp(row._d==="rate"
                          ?{textAlign:"right",borderStyle:"dashed",background:T.surfaceB,color:T.t2}
                          :row._pick==="rate"?{textAlign:"right",background:T.ambL,boxShadow:`inset 0 0 0 1.5px ${T.amb}`}:{textAlign:"right"})}
                        onFocus={e=>{e.target.style.borderColor=T.slt;updPick(row.id,"rate");}} onBlur={e=>e.target.style.borderColor=T.b1}
                        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addRow();}}}/>
                      <input type="number" value={row.total} onChange={e=>updRow(row.id,"total",e.target.value)} placeholder="0"
                        title={row._d==="total"?t("finance.auto_qty_rate_final_total_yahin"):t("finance.entered_total_yahi_bill_amount_banega")}
                        style={inp(row._d==="total"
                          ?{textAlign:"right",fontWeight:700,borderStyle:"dashed",background:T.surfaceB,color:Number(row.total)>0?T.slt:T.t4}
                          :{textAlign:"right",fontWeight:700,borderColor:T.b2,background:T.sltL,color:T.slt})}
                        onFocus={e=>e.target.style.borderColor=T.slt} onBlur={e=>e.target.style.borderColor=row._d==="total"?T.b1:T.b2}
                        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addRow();}}}/>
                      <button onClick={()=>removeRow(row.id)} style={{background:"none",border:"none",cursor:rows.length>1?"pointer":"not-allowed",color:rows.length>1?T.red:T.b2,display:"flex",padding:0,alignItems:"center",justifyContent:"center"}}>
                        <IcX size={12} color="currentColor"/>
                      </button>
                    </div>
                  ))}
                  <div style={{padding:"8px 12px",background:T.surfaceB,borderTop:`1px solid ${T.b1}`,display:"flex",alignItems:"center",gap:10}}>
                    <button onClick={addRow}
                      style={{display:"flex",alignItems:"center",gap:5,padding:"5px 12px",borderRadius:6,background:T.surface,border:`1.5px dashed ${T.b2}`,color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer"}}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor=T.slt;e.currentTarget.style.color=T.slt;}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor=T.b2;e.currentTarget.style.color=T.t3;}}>
                      <IcAdd size={12} color="currentColor"/> {t("finance.add_row")}
                    </button>
                    <span style={{fontSize:10.5,color:T.t4}}>{rows.length} item{rows.length>1?"s":""}</span>
                    <div style={{flex:1}}/>
                    <TotalBar total={grandTotal} c={T.slt} bg={T.sltL} brd={T.b2} label={t("finance.bill_total")}/>
                  </div>
                </div>
              )}

              {/* Thekedar ka TDS (8 Dec 2026) — bill GROSS rehta hai, thekedar ko bill − TDS */}
              <TdsStrip value={tdsV} onChange={setTdsV} partyId={tdsPartyId} mode="bill" base={grandTotal}
                style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"10px 14px",marginBottom:12}}/>

              {/* Remark */}
              <div style={{marginBottom:12}}>
                {lbl("Remark / Note (optional)")}
                <input value={note} onChange={e=>setNote(e.target.value)} placeholder={t("finance.any_remarks")}
                  style={{...inp(),marginTop:3}}
                  onFocus={e=>e.target.style.borderColor=T.slt} onBlur={e=>e.target.style.borderColor=T.b1}/>
              </div>

              {/* ── LINKED PAYMENT OUT ── */}
              <div style={{borderRadius:9,border:`1.5px solid ${payOutLinked?T.slt:T.b1}`,overflow:"hidden",
                background:payOutLinked?T.sltL:T.surface,transition:"all .2s"}}>
                <button onClick={()=>{setPayOutLinked(p=>!p);if(!payOutLinked)setPayOutAmt(String(subTotal));}}
                  style={{width:"100%",padding:"11px 14px",display:"flex",alignItems:"center",gap:10,
                    background:"none",border:"none",cursor:"pointer",textAlign:"left"}}>
                  <div style={{width:22,height:22,borderRadius:5,border:`2px solid ${payOutLinked?T.slt:T.b2}`,
                    background:payOutLinked?T.slt:"white",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                    {payOutLinked&&<IcChk size={12} color="white"/>}
                  </div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:12.5,fontWeight:700,color:payOutLinked?T.slt:T.t2}}>{t("finance.payment_made_to_contractor")}</div>
                    <div style={{fontSize:10.5,color:T.t4}}>{t("finance.mark_payment_as_done_at_the")}</div>
                  </div>
                  {payOutLinked&&subTotal>0&&(
                    <span style={{fontSize:12,fontWeight:700,color:T.slt}}>{t("finance.rs_subtotal", { subTotal: subTotal.toLocaleString("en-IN") })}</span>
                  )}
                </button>
                {payOutLinked&&(
                  <div style={{padding:"0 14px 14px",display:"grid",gridTemplateColumns:"1fr 1fr 140px 130px 130px",gap:9}}>
                    <div>
                      {lbl("Pay Date *")}
                      <input type="date" value={payOutDate} onChange={e=>setPayOutDate(e.target.value)}
                        style={inp()} onFocus={e=>e.target.style.borderColor=T.slt} onBlur={e=>e.target.style.borderColor=T.b1}/>
                    </div>
                    <div>
                      {lbl("Description")}
                      <input value={payOutDesc} onChange={e=>setPayOutDesc(e.target.value)} placeholder={t("finance.e_g_march_work_payment")}
                        style={inp()} onFocus={e=>e.target.style.borderColor=T.slt} onBlur={e=>e.target.style.borderColor=T.b1}/>
                    </div>
                    <div>
                      {lbl("Amount (Rs.) *",T.slt)}
                      <input type="number" value={payOutAmt} onChange={e=>setPayOutAmt(e.target.value)}
                        style={inp({fontSize:13,fontWeight:700,color:T.slt,borderColor:T.slt+"66"})}
                        onFocus={e=>e.target.style.borderColor=T.slt} onBlur={e=>e.target.style.borderColor=T.slt+"66"}/>
                    </div>
                    <div>
                      {lbl("Account *",T.red)}
                      <SearchSelect options={ACCOUNTS_LIST} value={payOutAcc} onChange={setPayOutAcc} placeholder={t("finance.account")} accent={T.red}/>
                    </div>
                    <div>
                      {lbl("MOP")}
                      <SearchSelect options={MOPS_LIST} value={payOutMop} onChange={setPayOutMop} placeholder={t("finance.mode")}/>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ════════════════════════════════════════════════════
              SALES INVOICE — mode toggle + BOQ / Fresh
          ════════════════════════════════════════════════════ */}
          {isInvoice&&(
            <div>
              {/* BOQ tab only shown when: no project context (mock/free), or project has real items.
                  When projectId given but no estimate found → only "Fresh Invoice" is offered. */}
              {/* BOQ-linked billing deliberately NOT offered here. BOQ items belong
                  to an estimate, and the Estimate flow is what tracks cumulative
                  billed qty and blocks over-billing. Raising them as a manual
                  invoice from this modal would bypass both of those silently.
                  Estimate-based billing lives in: project → Estimate tab. */}
              <ModeToggle mode="fresh" setMode={()=>{}} c={T.grn}
                opts={[["fresh","Fresh Invoice","Enter work items manually"]]}/>
              <div style={{fontSize:11,color:T.t4,margin:"-2px 0 8px",lineHeight:1.5}}>
               {t("finance.boq_milestone_ke_hisaab_se_bill")} <b>{t("common.estimate")}</b> {t("finance.tab_se_karein_wahan_pichhla_billed")}
              </div>

              {invMode==="boq"&&(
                <div className="gbf-box" style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:10}}>
                  <div style={{display:"grid",gridTemplateColumns:"28px 1fr 1fr 85px 72px 85px 90px 90px",padding:"7px 12px",background:T.sb,gap:7}} className="gbf-head">
                    {["","Work Item","Description","BOQ Qty","Unit","Rate","Bill Qty","Amount"].map((h,i)=>(
                      <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px"}}>{h}</span>
                    ))}
                  </div>
                  {realBoqItems === null && projectId
                    ? <div style={{padding:"24px",textAlign:"center",color:T.t4,fontSize:13}}>{t("finance.loading_boq_items")}</div>
                    : BOQ_ITEMS.length === 0
                      ? <div style={{padding:"24px",textAlign:"center",color:T.t4,fontSize:13}}>{t("finance.no_boq_items_found_for_this")}</div>
                      : BOQ_ITEMS.map(b=><BoqRow key={b.id} b={b}/>)
                  }
                  <div style={{padding:"9px 12px",background:T.surfaceB,borderTop:`2px solid ${T.b2}`,display:"flex",alignItems:"center",gap:12}}>
                    <span style={{fontSize:11,color:T.t3}}>{Object.values(boqSelected).filter(Boolean).length} item{Object.values(boqSelected).filter(Boolean).length!==1?"s":""} selected</span>
                    <div style={{flex:1}}/>
                    <TotalBar total={boqGrandTotal} c={T.grn} bg={T.grnL} brd={T.grnM} label={t("finance.invoice_total")}/>
                  </div>
                </div>
              )}

              {invMode==="fresh"&&(
                <div className="gbf-box" style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,overflow:"hidden",marginBottom:10}}>
                  <div style={{display:"grid",gridTemplateColumns:invColTpl,padding:"7px 12px",background:T.sb,gap:7}} className="gbf-head">
                    {["#","Work Item","Description","Qty","Unit","Rate Rs.","Total Rs.",""].map((h,i)=>(
                      <span key={i} style={{fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,0.45)",textTransform:"uppercase",letterSpacing:".3px"}}>{h}</span>
                    ))}
                  </div>
                  {invRows.map((row,idx)=>(
                    <div key={row.id} style={{display:"grid",gridTemplateColumns:invColTpl,gap:7,padding:"7px 12px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:idx%2===0?T.surface:T.surfaceB}}>
                      <span style={{fontSize:11.5,color:T.t4,textAlign:"center",fontWeight:600}}>{idx+1}</span>
                      <input ref={el=>{if(el) invRowRefs.current[row.id]=el;}}
                        value={row.work} onChange={e=>updInvRow(row.id,"work",e.target.value)} placeholder={t("finance.e_g_foundation_work")}
                        style={inp()} onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=T.b1}/>
                      <input value={row.desc} onChange={e=>updInvRow(row.id,"desc",e.target.value)} placeholder={t("finance.scope_location")}
                        style={inp()} onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=T.b1}/>
                      <input type="number" value={row.qty} onChange={e=>updInvRow(row.id,"qty",e.target.value)} placeholder="0"
                        title={row._d==="qty"?t("finance.auto_total_rate_type_karke_fix"):(row._pick==="qty"?t("finance.selected_total_adjust_karoge_to_qty"):undefined)}
                        style={inp(row._d==="qty"
                          ?{textAlign:"right",borderStyle:"dashed",background:T.surfaceB,color:T.t2}
                          :row._pick==="qty"?{textAlign:"right",background:T.ambL,boxShadow:`inset 0 0 0 1.5px ${T.amb}`}:{textAlign:"right"})}
                        onFocus={e=>{e.target.style.borderColor=T.grn;updInvPick(row.id,"qty");}} onBlur={e=>e.target.style.borderColor=T.b1}/>
                      <SearchSelect options={INV_UNITS} value={row.unit} onChange={v=>updInvRow(row.id,"unit",v)} compact={true} accent={T.grn}/>
                      <input type="number" value={row.rate} onChange={e=>updInvRow(row.id,"rate",e.target.value)} placeholder="0"
                        title={row._d==="rate"?t("finance.auto_total_qty"):(row._pick==="rate"?t("finance.selected_total_adjust_karoge_to_rate"):undefined)}
                        style={inp(row._d==="rate"
                          ?{textAlign:"right",borderStyle:"dashed",background:T.surfaceB,color:T.t2}
                          :row._pick==="rate"?{textAlign:"right",background:T.ambL,boxShadow:`inset 0 0 0 1.5px ${T.amb}`}:{textAlign:"right"})}
                        onFocus={e=>{e.target.style.borderColor=T.grn;updInvPick(row.id,"rate");}} onBlur={e=>e.target.style.borderColor=T.b1}
                        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addInvRow();}}}/>
                      <input type="number" value={row.total} onChange={e=>updInvRow(row.id,"total",e.target.value)} placeholder="0"
                        title={row._d==="total"?t("finance.auto_qty_rate_final_total_yahin"):t("finance.entered_total_yahi_invoice_amount_banega")}
                        style={inp(row._d==="total"
                          ?{textAlign:"right",fontWeight:700,borderStyle:"dashed",background:T.surfaceB,color:Number(row.total)>0?T.grn:T.t4}
                          :{textAlign:"right",fontWeight:700,borderColor:T.grnM,background:T.grnL,color:T.grn})}
                        onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=row._d==="total"?T.b1:T.grnM}
                        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addInvRow();}}}/>
                      <button onClick={()=>removeInvRow(row.id)} style={{background:"none",border:"none",cursor:invRows.length>1?"pointer":"not-allowed",color:invRows.length>1?T.red:T.b2,display:"flex",padding:0,alignItems:"center",justifyContent:"center"}}>
                        <IcX size={12} color="currentColor"/>
                      </button>
                    </div>
                  ))}
                  <div style={{padding:"8px 12px",background:T.surfaceB,borderTop:`1px solid ${T.b1}`,display:"flex",alignItems:"center",gap:10}}>
                    <button onClick={addInvRow}
                      style={{display:"flex",alignItems:"center",gap:5,padding:"5px 12px",borderRadius:6,background:T.surface,border:`1.5px dashed ${T.b2}`,color:T.t3,fontSize:11.5,fontWeight:600,cursor:"pointer"}}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor=T.grn;e.currentTarget.style.color=T.grn;}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor=T.b2;e.currentTarget.style.color=T.t3;}}>
                      <IcAdd size={12} color="currentColor"/> {t("finance.add_work_item")}
                    </button>
                    <span style={{fontSize:10.5,color:T.t4}}>{invRows.length} item{invRows.length>1?"s":""}</span>
                    <div style={{flex:1}}/>
                    <TotalBar total={invFreshTotal} c={T.grn} bg={T.grnL} brd={T.grnM} label={t("finance.invoice_total")}/>
                  </div>
                </div>
              )}

              {/* Note */}
              <div style={{marginBottom:12}}>
                {lbl("Note / Terms (optional)")}
                <input value={note} onChange={e=>setNote(e.target.value)} placeholder={t("finance.payment_terms_notes_for_client")}
                  style={{...inp(),marginTop:3}}
                  onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=T.b1}/>
              </div>

              {/* ── LINKED PAYMENT IN ── */}
              <div style={{borderRadius:9,border:`1.5px solid ${payInLinked?T.grn:T.b1}`,overflow:"hidden",
                background:payInLinked?T.grnL:T.surface,transition:"all .2s"}}>
                <button onClick={()=>{setPayInLinked(p=>!p);if(!payInLinked)setPayInAmt(String(invTotal));}}
                  style={{width:"100%",padding:"11px 14px",display:"flex",alignItems:"center",gap:10,
                    background:"none",border:"none",cursor:"pointer",textAlign:"left"}}>
                  <div style={{width:22,height:22,borderRadius:5,border:`2px solid ${payInLinked?T.grn:T.b2}`,
                    background:payInLinked?T.grn:"white",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                    {payInLinked&&<IcChk size={12} color="white"/>}
                  </div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:12.5,fontWeight:700,color:payInLinked?T.grn:T.t2}}>{t("finance.payment_received_at_same_time")}</div>
                    <div style={{fontSize:10.5,color:T.t4}}>{t("finance.client_paid_immediately_record_payment_along")}</div>
                  </div>
                  {payInLinked&&invTotal>0&&(
                    <span style={{fontSize:12,fontWeight:700,color:T.grn}}>{t("finance.rs_invtotal", { invTotal: invTotal.toLocaleString("en-IN") })}</span>
                  )}
                </button>
                {payInLinked&&(
                  <div style={{padding:"0 14px 14px",display:"grid",gridTemplateColumns:"1fr 140px 130px 130px",gap:9}}>
                    <div>
                      {lbl("Payment Date *")}
                      <input type="date" value={payInDate} onChange={e=>setPayInDate(e.target.value)}
                        style={inp()} onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=T.b1}/>
                    </div>
                    <div>
                      {lbl("Amount Received *",T.grn)}
                      <input type="number" value={payInAmt} onChange={e=>setPayInAmt(e.target.value)}
                        style={inp({fontSize:13,fontWeight:700,color:T.grn,borderColor:T.grn+"66"})}
                        onFocus={e=>e.target.style.borderColor=T.grn} onBlur={e=>e.target.style.borderColor=T.grn+"66"}/>
                    </div>
                    <div>
                      {lbl("Account *",T.red)}
                      <SearchSelect options={ACCOUNTS_LIST} value={payInAcc} onChange={setPayInAcc} placeholder={t("finance.account")} accent={T.red}/>
                    </div>
                    <div>
                      {lbl("MOP")}
                      <SearchSelect options={MOPS_LIST} value={payInMop} onChange={setPayInMop} placeholder={t("finance.mode")}/>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {watch&&!saved&&<PayWatchHint partyId={payPartyObj?.id} date={billDate} {...watch} style={{margin:"0 16px 10px",flexShrink:0}}/>}
        {/* ── Footer ── */}
        <div style={{padding:"11px 16px",borderTop:`1px solid ${T.b1}`,display:"flex",gap:8,background:T.surfaceB,flexShrink:0,alignItems:"center"}}>
          <div style={{flex:1,fontSize:13,fontWeight:700}}>
            {isMaterial&&grandTotal>0&&<span style={{color:T.grn}}>{t("finance.rs_grandtotal_rows_itemrows2", { grandTotal: (gstD?gstD.calc.total:grandTotal).toLocaleString("en-IN"), rows: rows.filter(r=>r.total>0).length, rows2: rows.filter(r=>r.total>0).length!==1?"s":"" })}</span>}
            {isSubcon&&<span style={{color:T.slt}}>{t("finance.rs_subtotal", { subTotal: subTotal.toLocaleString("en-IN") })}{payOutLinked?<span style={{color:T.t4,fontWeight:400,fontSize:11}}>{t("finance.payment_out_rs_number", { Number: Number(payOutAmt||0).toLocaleString("en-IN") })}</span>:null}
              {tdsOn&&<span style={{color:T.ind,fontWeight:600,fontSize:11.5}}>{" · "+t("tdsc.footer_bill",{tds:"₹"+fmtN(tdsD.amount),net:"₹"+fmtN(round2(grandTotal-tdsD.amount))})}</span>}
            </span>}
            {(isMaterial||isSubcon)&&!saved&&advPreview?.on_new_bill?.adjust>0&&(
              <div style={{fontSize:11,fontWeight:600,color:T.grn,marginTop:2}}>
                {t("finance.advance_adjust_preview",{advance:"₹"+fmtN(advPreview.advance),adjust:"₹"+fmtN(advPreview.on_new_bill.adjust),pending:"₹"+fmtN(advPreview.on_new_bill.pending)})}
              </div>
            )}
            {saved&&savedNote&&<div style={{fontSize:11,fontWeight:600,color:T.grn,marginTop:2}}>{savedNote}</div>}
            {isInvoice&&invTotal>0&&<span style={{color:T.grn}}>{t("finance.invoiceno_rs_invtotal", { invoiceNo, invTotal: invTotal.toLocaleString("en-IN") })}{payInLinked?<span style={{color:T.t4,fontWeight:400,fontSize:11}}>{t("finance.received_rs_number", { Number: Number(payInAmt||0).toLocaleString("en-IN") })}</span>:null}
            </span>}
            {isPayment&&(payAmt||(gstD&&gstD.sumBase>0))&&<span style={{color:tc}}>{t("finance.rs_numbertype", { Number: Number(gstD&&gstD.sumBase>0?gstD.calc.total:isTdsPay&&tdsOn?payNet:payAmt).toLocaleString("en-IN"), type: type==="Payment Received"?" received":type==="Payment Made"?" paid out":"" })}{isTdsPay&&tdsOn&&<span style={{color:T.ind,fontWeight:600,fontSize:11.5}}>{" · "+t("tdsc.footer_pay",{tds:"₹"+fmtN(tdsD.amount)})}</span>}</span>}
            {isBankTransfer&&payAmt&&<span style={{color:T.blu}}>{t("finance.rs_number_account_toaccount", { Number: Number(payAmt).toLocaleString("en-IN"), account, toAccount })}</span>}
          </div>
          {/* Error message — supports multi-line for backend code-based errors */}
          {saveErr&&(
            <div style={{flex:1,padding:"7px 12px",borderRadius:7,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:11.5,fontWeight:600,display:"flex",alignItems:"flex-start",gap:6,whiteSpace:"pre-line",lineHeight:1.45}}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{flexShrink:0,marginTop:2}}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>
              <span style={{flex:1}}>{saveErr}</span>
              <span onClick={()=>setSaveErr("")} style={{cursor:"pointer",opacity:0.6,fontSize:13,flexShrink:0}}>✕</span>
            </div>
          )}
          <button onClick={onClose} style={{padding:"8px 16px",borderRadius:7,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
          {!saved?(
            <button onClick={handleSave} disabled={savingTxn}
              style={{padding:"8px 22px",borderRadius:7,background:savingTxn?"#9CA3AF":tc,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:savingTxn?"not-allowed":"pointer",display:"flex",alignItems:"center",gap:6,opacity:saveErr?0.85:1}}>
              {savingTxn ? (
                <>
                  <span style={{width:12,height:12,border:"2px solid rgba(255,255,255,0.4)",borderTopColor:"white",borderRadius:"50%",display:"inline-block",animation:"spin 0.6s linear infinite"}}/>
                 {t("common.saving")}
                </>
              ) : (
                <>
                  <IcChk size={14} color="white"/> {t("finance.save_entry")}
                </>
              )}
            </button>
          ):(
            <div style={{padding:"8px 22px",borderRadius:7,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:12,fontWeight:700,display:"flex",alignItems:"center",gap:6}}>
              <IcChk size={14} color={T.grn}/> {t("finance.saved")}
            </div>
          )}
        </div>
      </div>
      {showNewParty&&(
        <AddPartyModal onClose={()=>setShowNewParty(false)} onAdd={saveNewParty}/>
      )}
    </>
  );
}


// ─── ADD PARTY MODAL ─────────────────────────────────────────
function AddPartyModal({onClose,onAdd}){
  // Party Type = company ki chalu Party Category (Library → Party Category),
  // Staff ke bina (staff Library ke Staff form se banta hai). Apni category
  // chuno to uska base type roles me jaata hai — Sales Invoice / Material Bill
  // ke picker usi se party dhoondhte hain. List na aaye to purane 9 default.
  const [cats,setCats]=useState(defaultCategories);
  const [catsOk,setCatsOk]=useState(false);
  useEffect(()=>{
    let alive=true;
    loadPartyCategories().then(r=>{ if(alive){ setCats(r.list); setCatsOk(r.ok); } });
    return ()=>{alive=false;};
  },[]);
  const PARTY_TYPES=cats.filter(c=>c.is_active&&c.base_role!=="staff");
  const BAL_TYPES=["To Receive","To Pay","Advance Paid","Advance Received","Nil"];
  const [name,setName]=useState("");
  const [type,setType]=useState("client");
  const [balType,setBalType]=useState(BAL_TYPES[0]);
  const [balance,setBalance]=useState("");
  const [phone,setPhone]=useState("");
  const [saved,setSaved]=useState(false);
  const inp=(extra={})=>({height:32,padding:"0 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,
    fontSize:12.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit",
    background:T.surface,width:"100%",...extra});
  const lbl=t=><label style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",
    letterSpacing:".3px",display:"block",marginBottom:4}}>{t}</label>;
  const handleSave=()=>{
    if(!name.trim()) return;
    // Chuni category list me na rahi ho (hata di gayi) to pehli chalu wali.
    const key=PARTY_TYPES.some(c=>c.key===type)?type:(PARTY_TYPES[0]?.key||"client");
    const pick=selectionToPayload([key],cats);
    const newParty={id:Date.now(),name:name.trim(),type:pick.roles[0]||"client",roles:pick.roles,
      ...(catsOk?{category_ids:pick.category_ids}:{}),
      balType,balance:Number(balance)||0,phone};
    onAdd(newParty);
    setSaved(true);
    setTimeout(()=>{setSaved(false);onClose();},800);
  };
  return(<>
    <BackClose onClose={onClose}/>
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.48)",zIndex:400,backdropFilter:"blur(3px)"}}/>
    <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
      background:T.bg,borderRadius:12,width:460,maxWidth:"95vw",zIndex:401,
      boxShadow:"0 24px 70px rgba(0,0,0,0.28)",display:"flex",flexDirection:"column",
      fontFamily:"'Segoe UI',sans-serif",overflow:"visible"}}>
      <div style={{background:T.blu,padding:"12px 16px",display:"flex",alignItems:"center",gap:10,borderRadius:"12px 12px 0 0"}}>
        <div style={{width:32,height:32,borderRadius:8,background:"rgba(255,255,255,0.18)",display:"flex",alignItems:"center",justifyContent:"center"}}>
          <IcAdd size={16} color="white"/>
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:14,fontWeight:800,color:"white"}}>{t("finance.add_new_party")}</div>
          <div style={{fontSize:10.5,color:"rgba(255,255,255,0.7)"}}>{t("finance.saved_to_master_party_library")}</div>
        </div>
        <button onClick={onClose} style={{background:"rgba(255,255,255,0.15)",border:"none",cursor:"pointer",color:"white",padding:"5px 7px",borderRadius:6,display:"flex"}}><IcX size={14}/></button>
      </div>
      <div style={{padding:"16px",display:"flex",flexDirection:"column",gap:11}}>
        <div>
          {lbl("Party / Company Name *")}
          <input value={name} onChange={e=>setName(e.target.value)} placeholder={t("finance.e_g_vendor_name")}
            style={inp({fontSize:13,fontWeight:600})}
            onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}
            autoFocus/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
          <div>
            {lbl("Party Type *")}
            <PickSelect value={PARTY_TYPES.some(c=>c.key===type)?type:(PARTY_TYPES[0]?.key||"")} onChange={e=>setType(e.target.value)}
              style={inp({cursor:"pointer"})}>
              {PARTY_TYPES.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}
            </PickSelect>
          </div>
          <div>
            {lbl("Balance Type")}
            <PickSelect value={balType} onChange={e=>setBalType(e.target.value)}
              style={inp({cursor:"pointer"})}>
              {BAL_TYPES.map(b=><option key={b}>{b}</option>)}
            </PickSelect>
          </div>
          <div>
            {lbl("Opening Balance (Rs.)")}
            <input type="number" value={balance} onChange={e=>setBalance(e.target.value)} placeholder="0"
              style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
          </div>
          <div>
            {lbl("Phone / Contact")}
            <input value={phone} onChange={e=>setPhone(e.target.value)} placeholder={t("finance.mobile_number")}
              style={inp()} onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
          </div>
        </div>
        <div style={{background:T.bluL,borderRadius:8,padding:"8px 11px",fontSize:11,color:T.blu,border:`1px solid ${T.bluM}`,display:"flex",gap:6,alignItems:"center"}}>
          <IcChk size={13} color={T.blu}/>
         {t("finance.party_will_be_added_to_the")}
        </div>
      </div>
      <div style={{padding:"11px 16px",borderTop:`1px solid ${T.b1}`,display:"flex",gap:8,background:T.surfaceB,borderRadius:"0 0 12px 12px"}}>
        <button onClick={onClose} style={{flex:1,padding:"8px",borderRadius:7,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
        {!saved?(
          <button onClick={handleSave} style={{flex:2,padding:"8px",borderRadius:7,background:!name.trim()?T.b1:T.blu,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:!name.trim()?"not-allowed":"pointer"}}>
           {t("finance.save_to_library")}
          </button>
        ):(
          <div style={{flex:2,padding:"8px",borderRadius:7,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:12,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
            <IcChk size={14} color={T.grn}/>{t("finance.name_added", { name })}</div>
        )}
      </div>
    </div>
  </>);
}

// ══════════════════════════════════════════════════════════════
// FINANCE MODULE — with integrated Create Transaction Modal
// ══════════════════════════════════════════════════════════════
// ─── NEW PAYMENT REQUEST MODAL ───────────────────────────────
function NewPRModal({onClose,onSave,dbParties,dbProjects}){
  const PROJECTS=dbProjects?.length?dbProjects:[];
  const ALL_PARTIES=dbParties?.length?dbParties.map(p=>p.name):[];
  const PRIORITIES=["Low","Medium","High","Urgent"];
  const [party,setParty]=useState("");
  const [project,setProject]=useState(PROJECTS[0]||"");
  const [purpose,setPurpose]=useState("");
  const [note,setNote]=useState("");
  const [amount,setAmount]=useState("");
  const [priority,setPriority]=useState("Medium");
  const [saving,setSaving]=useState(false);
  const [err,setErr]=useState("");
  const PRIC={
    "Low":   {c:T.grn, bg:T.grnL, brd:T.grnM},
    "Medium":{c:T.amb, bg:T.ambL, brd:T.ambM},
    "High":  {c:T.red, bg:T.redL, brd:T.redM},
    "Urgent":{c:"#7C3AED",bg:"#F5F3FF",brd:"#DDD6FE"},
  };
  const savingRef=useRef(false);
  const handleSave=async()=>{
    if(savingRef.current) return; // hard guard against double-fire
    if(!party||!purpose||!amount){setErr(t("finance.party_purpose_amount_are_required"));return;}
    savingRef.current=true;
    setSaving(true);setErr("");
    try{
      const res=await api.post("/finance/payment-requests",{
        party_id:dbParties?.find(p=>p.name===party)?.id||null,
        party_name:party,
        project_name:project,
        amount:parseFloat(amount)||0,
        purpose,
        description:purpose+(note?" — "+note:""),
        priority,
        note:note||null,
      });
      if(res?.success===false){setErr(res.message||"Save failed");setSaving(false);savingRef.current=false;return;}
      apiCache.refreshApprovals();  // pre-warm badge — new PR is now pending
      onSave&&onSave();
      onClose();
    }catch(e){setErr(e?.message||"Network error");setSaving(false);}
    savingRef.current=false;
  };
  const inp={height:34,padding:"0 10px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:T.surface,color:T.t1,width:"100%"};
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:9000,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <BackClose onClose={onClose}/>
      <div style={{background:T.surface,borderRadius:14,width:520,boxShadow:"0 20px 60px rgba(0,0,0,0.3)",overflow:"hidden"}}>
        {/* Header */}
        <div style={{padding:"14px 20px",background:T.blu,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:"white"}}>{t("payment_request.new_payment_request")}</div>
            <div style={{fontSize:11,color:"rgba(255,255,255,0.7)",marginTop:2}}>{t("finance.request_will_be_sent_for_admin")}</div>
          </div>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.15)",border:"none",borderRadius:6,cursor:"pointer",color:"white",padding:"4px 8px",fontSize:13}}>✕</button>
        </div>
        {/* Body */}
        <div style={{padding:"18px 20px",display:"flex",flexDirection:"column",gap:14}}>
          {/* Party + Project */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div>
              <label style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{t("finance.party_vendor")}</label>
              <LibrarySelect type="any-party" value={party} onChange={setParty} placeholder={t("finance.select_party")} accent={T.blu} compact/>
            </div>
            <div>
              <label style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{t("finance.project_site")}</label>
              <SearchSelect options={PROJECTS} value={project} onChange={setProject} placeholder={t("common.select_project")} accent={T.blu} compact/>
            </div>
          </div>
          {/* Purpose */}
          <div>
            <label style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{t("finance.purpose")}</label>
            <input value={purpose} onChange={e=>setPurpose(e.target.value)} placeholder={t("finance.what_is_this_payment_for_e")} style={{...inp}}
              onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
          </div>
          {/* Amount + Priority */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div>
              <label style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{t("common.amount")}</label>
              <input type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0" style={{...inp}}
                onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
            </div>
            <div>
              <label style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{t("finance.priority_level")}</label>
              <div style={{display:"flex",gap:6,marginTop:2}}>
                {PRIORITIES.map(p=>{
                  const pc=PRIC[p];const sel=priority===p;
                  return(
                    <button key={p} onClick={()=>setPriority(p)}
                      style={{flex:1,padding:"5px 0",borderRadius:7,border:`1.5px solid ${sel?pc.brd:T.b1}`,background:sel?pc.bg:T.surface,color:sel?pc.c:T.t4,fontSize:10.5,fontWeight:sel?700:500,cursor:"pointer",transition:"all 0.15s"}}>
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {/* Note */}
          <div>
            <label style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:5}}>{t("finance.additional_note_optional")}</label>
            <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder={t("finance.any_additional_details_urgency_reason_specifications")}
              style={{width:"100%",height:70,padding:"8px 10px",borderRadius:7,border:`1.5px solid ${T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:T.surface,color:T.t1,resize:"none"}}
              onFocus={e=>e.target.style.borderColor=T.blu} onBlur={e=>e.target.style.borderColor=T.b1}/>
          </div>
          {/* Error */}
          {err&&<div style={{padding:"8px 12px",background:T.redL,border:`1px solid ${T.redM}`,borderRadius:7,color:T.red,fontSize:12,fontWeight:600}}>{err}</div>}
        </div>
        {/* Footer */}
        <div style={{padding:"12px 20px",borderTop:`1px solid ${T.b1}`,display:"flex",justifyContent:"flex-end",gap:8,background:T.surfaceB}}>
          <button onClick={onClose} style={{padding:"8px 18px",borderRadius:7,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
          <button onClick={handleSave} disabled={saving}
            style={{padding:"8px 22px",borderRadius:7,background:saving?T.t4:T.blu,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:saving?"not-allowed":"pointer",display:"flex",alignItems:"center",gap:6}}>
            {saving?t("common.submitting_2"):t("common.submit_request")}
          </button>
        </div>
      </div>
    </div>
  );
}
// Staff ko paisa dena ("Send ₹") ab tabs/StaffPayModal.js me — pehle "Kis liye" (Salary / Petrol / Wallet).

// ── Khaate (bank/cash) par asli asar — cashMoveOf (utils/moneyRules) ──
// FIN-10: Cash Book, Day Book aur unke tiles wahi niyam lagate hain jo Accounts
// screen ka live_balance, Khaata Ledger aur bot lagate hain (backend
// utils/accountBalance + utils/txnCleared ki copy utils/moneyRules me). Pehle
// Cash Book staff wallet wali har row (paid_via_staff_id) hata deta tha — account
// wali jama bhi — aur transfer ka IN leg bhi payment ginta tha; balance 0 se
// shuru hota tha.
const r2c = round2;

// ══════════════════════════════════════════════════════════════
// CASH BOOK + DAY BOOK  (self-contained — Finance module owns its
// own copy; nothing imported from Reports, per module-independence)
// Mirrors the Reports cash/day book: date-wise receipts & payments,
// running ledger balance, plus a per-day "Day Balance" (net in−out).
// Negative balances render in red WITH a leading minus sign (fmtS).
// ══════════════════════════════════════════════════════════════
function CashDayBook({ accounts=[], view="cashbook", mapRow, reloadKey=0 }){ // view driven by parent sub-tab (cashbook | daybook)
  const [chip,setChip]   = useState("All");      // All | Receipts | Payments
  const [fSite,setFSite] = useState("All");
  const [fHead,setFHead] = useState("All");
  const [fMOP,setFMOP]   = useState("All");
  const [fAcc,setFAcc]   = useState("All");
  const [fParty,setFParty]=useState("All");
  const [search,setSearch]=useState("");
  // FIN-30: sirf chune daur ki entries server se (GET /finance/cashbook — Khaata
  // Ledger wala hi niyam: opening + har row ke baad khaate ka asli balance).
  // Pehle company ki POORI history browser me aakar yahan chhanti jaati thi.
  // Default pichhle 30 din — Reports → Cash Book jaisa; tareekh badlo to wahi daur.
  const [defFrom]=useState(()=>daysAgoISO(30));
  const [defTo]=useState(()=>todayISO());
  const [fFrom,setFFrom] = useState(defFrom);
  const [fTo,setFTo]     = useState(defTo);
  const EMPTY_CB={rows:[],accounts:[],opening:0,closing:0,balances:false};
  const [cb,setCb]=useState(EMPTY_CB);
  const [cbLoading,setCbLoading]=useState(false);
  useEffect(()=>{
    // adhoori tareekh (picker me type ho rahi) par call nahi; khaali = us taraf koi seema nahi
    const ok=(x)=>!x||/^\d{4}-\d{2}-\d{2}$/.test(x);
    if(!ok(fFrom)||!ok(fTo)) return;
    let dead=false; setCbLoading(true);
    const q=[fFrom&&`from=${fFrom}`,fTo&&`to=${fTo}`].filter(Boolean).join("&");
    api.get("/finance/cashbook"+(q?"?"+q:""))
      .then(r=>{ if(dead) return; const d=r&&r.success?r.data:null;
        setCb(d&&Array.isArray(d.rows)?{rows:d.rows,accounts:Array.isArray(d.accounts)?d.accounts:[],opening:Number(d.opening)||0,closing:Number(d.closing)||0,balances:!!d.balances}:EMPTY_CB); })
      .catch(()=>{ if(!dead) setCb(EMPTY_CB); })
      .finally(()=>{ if(!dead) setCbLoading(false); });
    return ()=>{ dead=true; };
  },[fFrom,fTo,reloadKey]);
  // FIN-10: har row ka Receipt/Payment aur rakam uske khaate par asli asar
  // (server ka movement, utils/accountBalance) se — list wala `dr` nahi.
  const txns = useMemo(()=>cb.rows.map(r=>{ const mv=Number(r.movement)||0;
    return {...mapRow(r), cashMove:mv, dr:mv<0, amount:Math.abs(mv), bal:r.balance, cbal:r.combined_balance}; }),[cb,mapRow]);

  const uniq=(arr)=>Array.from(new Set(arr.filter(Boolean))).sort();
  const SITES  = useMemo(()=>uniq(txns.map(t=>t.project)),[txns]);
  const HEADS  = useMemo(()=>uniq(txns.map(t=>t.type)),[txns]);
  const MOPS   = useMemo(()=>uniq(txns.map(t=>t.mop)),[txns]);
  // Company ke saare khaate + jo entries me dikhe (wallet jaise) — sirf
  // entries se banane par bina-entry ya purani-entry wala khaata gayab tha.
  const ACCTS  = useMemo(()=>uniq([...accounts.map(a=>a.name),...txns.map(t=>t.account)]),[txns,accounts]);
  const PARTIES= useMemo(()=>uniq(txns.map(t=>t.party)),[txns]);

  // date inputs ("2026-05-22") → numeric YYYYMMDD to compare against txn.ds
  const toNum=(iso)=>iso?parseInt(iso.replace(/-/g,""),10):null;
  const fromN=toNum(fFrom), toN=toNum(fTo);

  const filtered=useMemo(()=>txns.filter(t=>{
    if(fSite!=="All"&&t.project!==fSite) return false;
    if(fHead!=="All"&&t.type!==fHead)    return false;
    if(fMOP!=="All"&&t.mop!==fMOP)        return false;
    if(fAcc!=="All"&&t.account!==fAcc)    return false;
    if(fParty!=="All"&&t.party!==fParty)  return false;
    if(chip==="Receipts"&&t.dr) return false;
    if(chip==="Payments"&&!t.dr) return false;
    if(fromN&&t.ds<fromN) return false;
    if(toN&&t.ds>toN)     return false;
    // Rakam / tareekh / text — teeno ek hi box se (txnMatchesSearch dekho).
    if(search && !txnMatchesSearch(search,{texts:[t.sub,t.party,t.note,t.project,t.account],amount:t.amount,ds:t.ds})) return false;
    return true;
  }).sort((a,b)=>(a.ds-b.ds)||((a.id||0)-(b.id||0))),
  [txns,fSite,fHead,fMOP,fAcc,fParty,chip,fromN,toN,search]);

  // Cash Book — running ledger balance row-by-row
  // FIN-10: balance khaate (ya sab khaaton) ki OPENING se shuru hota hai, aur
  // "Se" tareekh se pehle ki entries opening me jud jaati hain — Khaata Ledger
  // jaisa. Party/site/head/MOP/search/chip sirf row chhupate hain, Balance
  // column hamesha us khaate ka asli balance rehta hai (chhupi row samet).
  // FIN-30: opening / har row ka balance / closing server ka (daur se pehle ki
  // entries opening me already judi). Finance VIEW na ho to server balance nahi
  // bhejta — tab daur ka chalta jod 0 se.
  const book=useMemo(()=>{
    const accSel=fAcc==="All"?null:cb.accounts.find(a=>a.name===fAcc);
    let b=cb.balances?r2c(Number(accSel?accSel.opening:cb.opening)||0):0;
    const opening=b, after=new Map(), dayEnd={};
    txns.forEach(t=>{
      if(fAcc!=="All"&&t.account!==fAcc) return;
      b=cb.balances?r2c(Number(fAcc==="All"?t.cbal:t.bal)||0):r2c(b+t.cashMove);
      after.set(t,b); dayEnd[t.ds]=b;
    });
    const closing=cb.balances?r2c(Number(accSel?accSel.closing:cb.closing)||0):b;
    return {opening, closing, after, dayEnd};
  },[txns,cb,fAcc]);
  const withBal=filtered.map(t=>({...t,runBal:book.after.get(t)??book.opening}));

  // Day Book — group by day; per-day net + cumulative ledger
  const daybook=useMemo(()=>{
    const map={};
    filtered.forEach(t=>{
      if(!map[t.ds]) map[t.ds]={ds:t.ds,date:t.date,entries:[],rec:0,pay:0};
      map[t.ds].entries.push(t);
      if(t.dr) map[t.ds].pay+=t.amount; else map[t.ds].rec+=t.amount;
    });
    // din ke aakhir ka asli balance (us din ki chhupi row samet)
    return Object.values(map).sort((a,b)=>a.ds-b.ds).map(d=>({...d,runBal:book.dayEnd[d.ds]??book.opening}));
  },[filtered,book]);

  const totalRec=filtered.filter(t=>!t.dr).reduce((s,t)=>s+t.amount,0);
  const totalPay=filtered.filter(t=>t.dr).reduce((s,t)=>s+t.amount,0);
  const balance=totalRec-totalPay;
  const closing=book.closing;   // FIN-10: khaate ka asli closing (opening + saari entries)

  // ── Exports ──────────────────────────────────────────────────
  const dlExcel=()=>{
    if(view==="cashbook"){
      downloadCSV(`CashBook_${fFrom||"all"}_${fTo||"all"}.csv`,[
        ["Company — Cash Book"],[`Generated: ${new Date().toLocaleDateString("en-IN")}`],[],
        ["Date","Party","Description","Account","Head","MOP","Receipt","Payment","Balance"],
        ["","",t("common.opening_balance"),"","","","","",book.opening],
        ...withBal.map(e=>[e.date,e.party||"",e.sub,e.account,e.type,e.mop,!e.dr?e.amount:"",e.dr?e.amount:"",e.runBal]),
        [],["","","","","","TOTAL",totalRec,totalPay,closing],
      ]);
    }else{
      downloadCSV(`DayBook_${fFrom||"all"}_${fTo||"all"}.csv`,[
        ["Company — Day Book"],[`Generated: ${new Date().toLocaleDateString("en-IN")}`],[],
        ["Date","Receipts","Payments","Day Balance","Ledger Balance","Entries"],
        [t("common.opening_balance"),"","","",book.opening,""],
        ...daybook.map(d=>[d.date,d.rec,d.pay,d.rec-d.pay,d.runBal,d.entries.map(e=>e.sub).join(" | ")]),
        [],["TOTAL",totalRec,totalPay,balance,closing,""],
      ]);
    }
  };
  const printOut=()=>{
    if(view==="cashbook"){
      const rows=withBal.map(e=>`<tr><td>${e.date}</td><td style="font-weight:600">${e.party||"—"}</td><td>${e.sub||""}</td><td>${e.account||""}</td><td>${e.type||""}</td><td>${e.mop||""}</td><td class="r" style="color:#059669">${!e.dr?"₹"+fmtN(e.amount):""}</td><td class="r" style="color:#DC2626">${e.dr?"₹"+fmtN(e.amount):""}</td><td class="r" style="font-weight:700;color:${e.runBal>=0?"#2563EB":"#DC2626"}">${fmtS(e.runBal)}</td></tr>`).join("");
      printHTML("Cash Book — Company",`<h2>Cash Book</h2><table><tr><th>Date</th><th>Party</th><th>Description</th><th>Account</th><th>Head</th><th>MOP</th><th class="r">Receipt ₹</th><th class="r">Payment ₹</th><th class="r">Balance ₹</th></tr><tr style="background:#F8F9FB"><td colspan="8" style="font-style:italic;color:#6B7280">${t("common.opening_balance")}</td><td class="r" style="font-weight:700;color:${book.opening>=0?"#2563EB":"#DC2626"}">${fmtS(book.opening)}</td></tr>${rows}<tr style="font-weight:800;background:#F1F5F9"><td colspan="6" style="text-align:right">TOTAL</td><td class="r" style="color:#059669">₹${fmtN(totalRec)}</td><td class="r" style="color:#DC2626">₹${fmtN(totalPay)}</td><td class="r" style="color:${closing>=0?"#2563EB":"#DC2626"}">${fmtS(closing)}</td></tr></table>`);
    }else{
      const rows=daybook.map(d=>`<tr style="background:#F0F4FF;font-weight:700"><td>${d.date}</td><td>${d.entries.length} entr${d.entries.length>1?"ies":"y"}</td><td class="r" style="color:#059669">${d.rec>0?"₹"+fmtN(d.rec):"—"}</td><td class="r" style="color:#DC2626">${d.pay>0?"₹"+fmtN(d.pay):"—"}</td><td class="r" style="color:${(d.rec-d.pay)>=0?"#059669":"#DC2626"}">${fmtS(d.rec-d.pay)}</td><td class="r" style="color:${d.runBal>=0?"#2563EB":"#DC2626"}">${fmtS(d.runBal)}</td></tr>`+d.entries.map(e=>`<tr><td></td><td style="padding-left:20px">${e.sub||""}</td><td class="r" style="color:#059669">${!e.dr?"₹"+fmtN(e.amount):""}</td><td class="r" style="color:#DC2626">${e.dr?"₹"+fmtN(e.amount):""}</td><td></td><td></td></tr>`).join("")).join("");
      printHTML("Day Book — Company",`<h2>Day Book</h2><table><tr><th>Date</th><th>Summary</th><th class="r">Receipt ₹</th><th class="r">Payment ₹</th><th class="r">Day Bal ₹</th><th class="r">Ledger Bal ₹</th></tr><tr style="background:#F8F9FB"><td colspan="5" style="font-style:italic;color:#6B7280">${t("common.opening_balance")}</td><td class="r" style="font-weight:700;color:${book.opening>=0?"#2563EB":"#DC2626"}">${fmtS(book.opening)}</td></tr>${rows}<tr style="font-weight:800;background:#F1F5F9"><td colspan="2" style="text-align:right">TOTAL</td><td class="r" style="color:#059669">₹${fmtN(totalRec)}</td><td class="r" style="color:#DC2626">₹${fmtN(totalPay)}</td><td class="r" style="color:${balance>=0?"#059669":"#DC2626"}">${fmtS(balance)}</td><td class="r" style="color:${closing>=0?"#2563EB":"#DC2626"}">${fmtS(closing)}</td></tr></table>`);
    }
  };

  const HEAD_BG="#1E293B";
  const selStyle={height:30,padding:"0 9px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surface,fontSize:12,color:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit"};
  const CB_COLS="70px 120px 1fr 95px 100px 78px 90px 90px 100px";
  const DB_COLS="85px 110px 1fr 150px 90px 90px 95px 105px";
  const chips=[["All","All"],["Receipts","Receipts"],["Payments","Payments"]];

  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      {/* Toolbar */}
      <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"9px 11px",marginBottom:8,flexShrink:0}}>
        {/* Row 1: in/out chips + dropdown filters (filters on top — same order as Fin Activity, so switching tabs doesn't shift the layout) */}
        <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:8,minHeight:30}}>
          {chips.map(([id,l])=>{const on=chip===id;const col=id==="Receipts"?T.grn:id==="Payments"?T.red:T.slt;return(
            <button key={id} onClick={()=>setChip(id)}
              style={{padding:"4px 12px",borderRadius:20,border:`1.5px solid ${on?col:T.b1}`,background:on?(id==="Receipts"?T.grnL:id==="Payments"?T.redL:T.sltL):T.surfaceB,color:on?col:T.t3,fontSize:11.5,fontWeight:on?700:500,cursor:"pointer"}}>{l}</button>
          );})}
          <div style={{width:1,height:20,background:T.b1,margin:"0 3px"}}/>
          <PickSelect value={fSite}  onChange={e=>setFSite(e.target.value)}  style={{...selStyle,borderColor:fSite!=="All"?T.blu:T.b1,background:fSite!=="All"?T.bluL:T.surface,color:fSite!=="All"?T.blu:T.t2}}><option value="All">{t("common.all_sites")}</option>{SITES.map(s=><option key={s}>{s}</option>)}</PickSelect>
          <PickSelect value={fHead}  onChange={e=>setFHead(e.target.value)}  style={{...selStyle,borderColor:fHead!=="All"?T.blu:T.b1,background:fHead!=="All"?T.bluL:T.surface,color:fHead!=="All"?T.blu:T.t2}}><option value="All">{t("finance.all_heads")}</option>{HEADS.map(h=><option key={h}>{h}</option>)}</PickSelect>
          <PickSelect value={fMOP}   onChange={e=>setFMOP(e.target.value)}   style={{...selStyle,borderColor:fMOP!=="All"?T.blu:T.b1,background:fMOP!=="All"?T.bluL:T.surface,color:fMOP!=="All"?T.blu:T.t2}}><option value="All">{t("finance.all_mop")}</option>{MOPS.map(m=><option key={m}>{m}</option>)}</PickSelect>
          <PickSelect value={fAcc}   onChange={e=>setFAcc(e.target.value)}   style={{...selStyle,borderColor:fAcc!=="All"?T.blu:T.b1,background:fAcc!=="All"?T.bluL:T.surface,color:fAcc!=="All"?T.blu:T.t2}}><option value="All">{t("finance.all_accounts")}</option>{ACCTS.map(a=><option key={a}>{a}</option>)}</PickSelect>
          <PickSelect value={fParty} onChange={e=>setFParty(e.target.value)} style={{...selStyle,borderColor:fParty!=="All"?T.pur:T.b1,background:fParty!=="All"?T.purL:T.surface,color:fParty!=="All"?T.pur:T.t2}}><option value="All">{t("finance.all_parties")}</option>{PARTIES.map(p=><option key={p}>{p}</option>)}</PickSelect>
          {(fSite!=="All"||fHead!=="All"||fMOP!=="All"||fAcc!=="All"||fParty!=="All"||chip!=="All"||search||fFrom!==defFrom||fTo!==defTo)&&(
            <button onClick={()=>{setFSite("All");setFHead("All");setFMOP("All");setFAcc("All");setFParty("All");setChip("All");setSearch("");setFFrom(defFrom);setFTo(defTo);}}
              style={{marginLeft:"auto",padding:"3px 9px",borderRadius:20,border:`1px solid ${T.b1}`,background:"none",color:T.t4,fontSize:11,cursor:"pointer"}}>{t("common.clear")}</button>
          )}
        </div>
        {/* Row 2: search + date range + exports (below the filters — same order as Fin Activity) */}
        <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
          <div style={{position:"relative",flex:1,minWidth:150}}>
            <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={12} color={T.t4}/></span>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("finance.search_description_or_party")}
              style={{...selStyle,width:"100%",paddingLeft:25,boxSizing:"border-box"}}/>
          </div>
          <input type="date" value={fFrom} onChange={e=>setFFrom(e.target.value)} style={{...selStyle,width:130}}/>
          <span style={{fontSize:11,color:T.t4}}>to</span>
          <input type="date" value={fTo} onChange={e=>setFTo(e.target.value)} style={{...selStyle,width:130}}/>
          {/* Cash / Day Book ka Excel / print = Finance EXPORT (5 Oct 2026) */}
          {can("Finance","export")&&<div style={{display:"flex",gap:6}}>
            <button onClick={dlExcel} style={{display:"flex",alignItems:"center",gap:4,padding:"5px 11px",borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:11.5,fontWeight:600,cursor:"pointer"}}>{t("common.excel")}</button>
            <button onClick={printOut} style={{display:"flex",alignItems:"center",gap:4,padding:"5px 11px",borderRadius:6,background:T.bluL,border:`1px solid ${T.bluM}`,color:T.blu,fontSize:11.5,fontWeight:600,cursor:"pointer"}}>{t("finance.pdf_print")}</button>
          </div>}
        </div>
      </div>

      {/* ── CASH BOOK ── */}
      {view==="cashbook"&&(
        <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
          <div style={{display:"grid",gridTemplateColumns:CB_COLS,padding:"8px 14px",background:HEAD_BG,flexShrink:0,gap:6}}>
            {/* FIN-31: column heads t() se — pehle Hindi / Hinglish me bhi English */}
            {[t("common.date"),t("common.party"),t("common.description"),t("finance.cb_account"),t("finance.cb_head"),t("finance.cb_mop"),t("finance.cb_receipt_rs"),t("finance.cb_payment_rs"),t("finance.cb_balance_rs")].map((h,i)=>(
              <span key={i} style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,0.5)",textTransform:"uppercase",letterSpacing:".3px",textAlign:i>=6?"right":"left"}}>{h}</span>
            ))}
          </div>
          <div style={{flex:1,overflowY:"auto"}}>
            {/* FIN-10: shuruaati balance — khaate ka opening (+ "Se" tareekh se pehle ki entries) */}
            {(withBal.length>0||book.opening!==0)&&(
              <div style={{display:"grid",gridTemplateColumns:CB_COLS,padding:"8px 14px",gap:6,borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:T.surfaceB}}>
                <span style={{gridColumn:"1/9",fontSize:12,fontStyle:"italic",fontWeight:600,color:T.t3}}>{t("common.opening_balance")}</span>
                <span style={{fontSize:12,fontWeight:700,color:book.opening>=0?T.blu:T.red,textAlign:"right"}}>{fmtS(book.opening)}</span>
              </div>
            )}
            {withBal.map((e,i)=>(
              <div key={e.id||i} style={{display:"grid",gridTemplateColumns:CB_COLS,padding:"8px 14px",gap:6,borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:i%2===0?T.surface:T.surfaceB,borderLeft:`3px solid ${!e.dr?T.grn:T.red}55`}}>
                <span style={{fontSize:11,color:T.t4,fontWeight:500,whiteSpace:"nowrap"}}>{e.date}</span>
                <span style={{fontSize:11.5,color:T.pur,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.party||"—"}</span>
                <span style={{fontSize:12,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.sub||"—"}</span>
                <span style={{fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.account||"—"}</span>
                <span style={{fontSize:10.5,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.type||"—"}</span>
                <span style={{fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.mop||"—"}</span>
                <span style={{fontSize:12.5,fontWeight:!e.dr?700:400,color:!e.dr?T.grn:T.t4,textAlign:"right"}}>{!e.dr?"₹"+fmtN(e.amount):"—"}</span>
                <span style={{fontSize:12.5,fontWeight:e.dr?700:400,color:e.dr?T.red:T.t4,textAlign:"right"}}>{e.dr?"₹"+fmtN(e.amount):"—"}</span>
                <span style={{fontSize:12,fontWeight:700,color:e.runBal>=0?T.blu:T.red,textAlign:"right"}}>{fmtS(e.runBal)}</span>
              </div>
            ))}
            {filtered.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{cbLoading?t("common.loading"):t("finance.no_cash_entries_for_these_filters")}</div>}
          </div>
          <div style={{display:"grid",gridTemplateColumns:CB_COLS,padding:"9px 14px",gap:6,background:T.surfaceB,borderTop:`2px solid ${T.b2}`,flexShrink:0}}>
            <span style={{gridColumn:"1/6",fontSize:12.5,fontWeight:700,color:T.t1}}>{t("finance.total_filtered_entries", { filtered: filtered.length })}</span>
            <span/>
            <span style={{fontSize:13,fontWeight:800,color:T.grn,textAlign:"right"}}>₹{fmtN(totalRec)}</span>
            <span style={{fontSize:13,fontWeight:800,color:T.red,textAlign:"right"}}>₹{fmtN(totalPay)}</span>
            <span style={{fontSize:13,fontWeight:800,color:closing>=0?T.blu:T.red,textAlign:"right"}}>{fmtS(closing)}</span>
          </div>
        </div>
      )}

      {/* ── DAY BOOK ── */}
      {view==="daybook"&&(
        <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
          <div style={{display:"grid",gridTemplateColumns:DB_COLS,padding:"8px 14px",background:HEAD_BG,flexShrink:0,gap:6}}>
            {[t("common.date"),t("common.party"),t("common.description"),t("finance.cb_account_mop"),t("finance.cb_receipt_rs"),t("finance.cb_payment_rs"),t("finance.cb_day_bal_rs"),t("finance.cb_ledger_bal_rs")].map((h,i)=>(
              <span key={i} style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,0.5)",textTransform:"uppercase",letterSpacing:".3px",textAlign:i>=4?"right":"left"}}>{h}</span>
            ))}
          </div>
          <div style={{flex:1,overflowY:"auto"}}>
            {(daybook.length>0||book.opening!==0)&&(
              <div style={{display:"grid",gridTemplateColumns:DB_COLS,padding:"8px 14px",gap:6,borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:T.surfaceB}}>
                <span style={{gridColumn:"1/8",fontSize:12,fontStyle:"italic",fontWeight:600,color:T.t3}}>{t("common.opening_balance")}</span>
                <span style={{fontSize:12.5,fontWeight:800,color:book.opening>=0?T.blu:T.red,textAlign:"right"}}>{fmtS(book.opening)}</span>
              </div>
            )}
            {daybook.map((day,di)=>(
              <div key={day.ds}>
                <div style={{display:"grid",gridTemplateColumns:DB_COLS,padding:"8px 14px",gap:6,background:di%2===0?"#F0F4FF":"#E8F5E9",borderBottom:`1px solid ${T.b1}`,borderLeft:`4px solid ${T.blu}`}}>
                  <span style={{fontSize:12,fontWeight:800,color:T.t1}}>{day.date}</span>
                  <span/>
                  <span style={{fontSize:11.5,fontWeight:600,color:T.t2}}>{day.entries.length} entr{day.entries.length>1?"ies":"y"}</span>
                  <span/>
                  <span style={{fontSize:12.5,fontWeight:700,color:T.grn,textAlign:"right"}}>{day.rec>0?"₹"+fmtN(day.rec):"—"}</span>
                  <span style={{fontSize:12.5,fontWeight:700,color:T.red,textAlign:"right"}}>{day.pay>0?"₹"+fmtN(day.pay):"—"}</span>
                  <span style={{fontSize:12.5,fontWeight:800,color:(day.rec-day.pay)>=0?T.grn:T.red,textAlign:"right"}}>{fmtS(day.rec-day.pay)}</span>
                  <span style={{fontSize:12.5,fontWeight:800,color:day.runBal>=0?T.blu:T.red,textAlign:"right"}}>{fmtS(day.runBal)}</span>
                </div>
                {day.entries.map((e,i)=>(
                  <div key={e.id||i} style={{display:"grid",gridTemplateColumns:DB_COLS,padding:"6px 14px 6px 28px",gap:6,borderBottom:`1px solid ${T.b1}`,background:i%2===0?T.surface:T.surfaceB,alignItems:"center"}}>
                    <span style={{fontSize:10,color:T.t4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.type}</span>
                    <span style={{fontSize:11,color:T.pur,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.party||"—"}</span>
                    <span style={{fontSize:11.5,color:T.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.sub||"—"}</span>
                    <span style={{fontSize:10.5,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.account||"—"} · {e.mop||"—"}</span>
                    <span style={{fontSize:11.5,color:!e.dr?T.grn:T.t4,textAlign:"right"}}>{!e.dr?"₹"+fmtN(e.amount):"—"}</span>
                    <span style={{fontSize:11.5,color:e.dr?T.red:T.t4,textAlign:"right"}}>{e.dr?"₹"+fmtN(e.amount):"—"}</span>
                    <span/>
                    <span/>
                  </div>
                ))}
              </div>
            ))}
            {daybook.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{cbLoading?t("common.loading"):t("finance.no_cash_entries_for_these_filters")}</div>}
          </div>
          <div style={{display:"grid",gridTemplateColumns:DB_COLS,padding:"9px 14px",gap:6,background:T.surfaceB,borderTop:`2px solid ${T.b2}`,flexShrink:0}}>
            <span style={{fontSize:12,fontWeight:700,color:T.t1}}>TOTAL</span>
            <span/>
            <span style={{fontSize:11.5,color:T.t3}}>{t("finance.daybook_days_filtered_entries", { daybook: daybook.length, filtered: filtered.length })}</span>
            <span/>
            <span style={{fontSize:13,fontWeight:800,color:T.grn,textAlign:"right"}}>₹{fmtN(totalRec)}</span>
            <span style={{fontSize:13,fontWeight:800,color:T.red,textAlign:"right"}}>₹{fmtN(totalPay)}</span>
            <span style={{fontSize:13,fontWeight:800,color:balance>=0?T.grn:T.red,textAlign:"right"}}>{fmtS(balance)}</span>
            <span style={{fontSize:13,fontWeight:800,color:closing>=0?T.blu:T.red,textAlign:"right"}}>{fmtS(closing)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function FinanceModule(){
  const [tab,setTab]=useState("party");
  // Mera wallet (PC se wallet kharch) aur Account Access — tab nahi, upar ke button se khulte hain
  const [showWallet,setShowWallet]=useState(false);
  const [showAcctAccess,setShowAcctAccess]=useState(false);
  // Roles & Access (5 Oct 2026): Create = transaction (role ke naam ki shart
  // nahi), Entry = payment request, Edit = Extend/Close, Approve = PR manzoori,
  // Export = har Excel / PDF / CSV.
  const cFinCreate=can("Finance","create");
  const cFinEdit=can("Finance","edit");
  const cFinExport=can("Finance","export");
  const cPrNew=canEntry("Finance");
  const cPartyCreate=canAny(PARTY_ROWS,"create");
  const cLedgerExport=canAny(PARTY_EXPORT_ROWS,"export");
  // Animated sliding indicator for the group-toggle (Level-1 nav)
  const groupBarRef=useRef(null);
  const [grpInd,setGrpInd]=useState({left:0,width:0});
  // Party tab
  const [masterParties,setMasterParties]=useState(PARTIES);
  const [showAddParty,setShowAddParty]=useState(false);
  const [selParty,setSelParty]=useState(null);const [partySearch,setPartySearch]=useState("");const [selBill,setSelBill]=useState(null);
  // Party-ledger detail filters (search + date range + project + type)
  const [ledgerSearch,setLedgerSearch]=useState("");
  const [ledgerType,setLedgerType]=useState("All");
  const [ledgerProj,setLedgerProj]=useState("All");
  const [ledgerFrom,setLedgerFrom]=useState("");
  const [ledgerTo,setLedgerTo]=useState("");
  const [ledgerDl,setLedgerDl]=useState("");   // "excel" | "pdf" jab file ban rahi ho
  // Reset ledger filters whenever a different party is opened
  useEffect(()=>{setLedgerSearch("");setLedgerType("All");setLedgerProj("All");setLedgerFrom("");setLedgerTo("");setTripBillFlash("");},[selParty?.id]);
  const [apiLedger,setApiLedger]=useState({});
  // Transaction tab
  const [txnSearch,setTxnSearch]=useState("");const [fProject,setFProject]=useState("All");const [fType,setFType]=useState("All");const [fAcc,setFAcc]=useState("All");const [fStatus,setFStatus]=useState("All");
  // ── P4 #67: Debounced search so every keystroke doesn't re-filter
  // the 5000-row activeTxns chain. 250ms feels instant while batching
  // a fast typer's keystrokes into a single filter pass.
  const dbTxnSearch = useDebounce(txnSearch, 250);
  // ── P4 #67: Paginate Fin Activity table — page size 100 — prevents
  // 5000-row DOM blowup when user opens the tab. Reset to page 0
  // whenever a filter / search changes so they always land on row 1.
  const [txnPage, setTxnPage] = useState(0);
  // Fin Activity ki tareekh (entry ki date) — khaali = saari
  const [txnFrom, setTxnFrom] = useState("");
  const [txnTo, setTxnTo] = useState("");
  const TXN_PAGE_SIZE = 100;
  // Panels
  const [showUB,setShowUB]=useState(false);const [selUBParty,setSelUBParty]=useState(null);
  const [showAccPanel,setShowAccPanel]=useState(false);const [accTab,setAccTab]=useState("accounts");
  const [showCreateTxn,setShowCreateTxn]=useState(false);
  const [showP2P,setShowP2P]=useState(false);   // Party-to-Party Settlement modal
  const [showCExp,setShowCExp]=useState(false); // Company Expense modal (21 Oct 2026)
  // Company ke kharche ka ghar (18 Nov 2026) — staff ka paisa + har mahine ke kharche + head-wise.
  // "Mahine ke kharche" ki list ab isi ke andar; button par is mahine ke baaki ki ginti wahi.
  const [showKharcha,setShowKharcha]=useState(false);
  const [showPCharge,setShowPCharge]=useState(false); // Party par charge (H4)
  const [showLoans,setShowLoans]=useState(false);     // Udhaar register (H5a)
  const [expPending,setExpPending]=useState(0);
  useEffect(()=>{
    if(showKharcha) return;
    api.get("/company-expenses/checklist").then(r=>{ if(r&&r.success&&r.data) setExpPending((r.data.summary&&r.data.summary.pending)||0); }).catch(()=>{});
  },[showKharcha]);
  // ── CREATE TRANSACTION MODAL state ──────────────────────────
  const [createTxnType,setCreateTxnType]=useState(null);
  const [createTxnParty,setCreateTxnParty]=useState("");
  const [grnList,setGrnList]=useState([]);
  const [grnLoading,setGrnLoading]=useState(false);
  const [grnFilter,setGrnFilter]=useState({project:"All",material:"",head:"All"});
  const [prefillGRNData,setPrefillGRNData]=useState(null);
  // Unbilled UI: which vendor card is expanded, and which items are ticked.
  // selectedUBItems is a Set of stable keys "grnId-itemIdx".
  const [expandedVendor,setExpandedVendor]=useState(null);
  const [selectedUBItems,setSelectedUBItems]=useState(()=>new Set());
  // Bill-conflict warning state — populated by the +Bill pre-flight check
  // when the same GRN or same vendor+challan has been billed already.
  const [conflictData,setConflictData]=useState(null);
  // When user clicks a row in the Billed Material tab (each row = one
  // line item of a parent bill), we pass this hint to TransactionDetailDrawer
  // so the matching line gets highlighted + scrolled-to. Cleared on close.
  const [selTxnHighlight,setSelTxnHighlight]=useState(null);
  // Transaction detail drawer (used from Fin Activity + Party Ledger)
  const [selTxn,setSelTxn]=useState(null);
  // Party ledger ki "Trip bill" row → bill ki detail (GET /trips/bills/:id).
  const [tripBill,setTripBill]=useState(null);   // {id, txn}
  const [tripBillFlash,setTripBillFlash]=useState("");   // bill hatne par hari line
  // Staff wallets — live data (Phase 2; replaces the old mock array)
  const [walletList,setWalletList]=useState([]);
  // Salary bucket: outstanding due per staff party (separate ledger — imprest
  // untouched). Drives the red "Salary due" chip + send-modal default bucket.
  const [salaryDues,setSalaryDues]=useState({});
  // WAL-11: pending "Salary me settle karo" requests (inbox neeche wallets tab me)
  const [settleReqs,setSettleReqs]=useState([]);
  const [settleReqBusy,setSettleReqBusy]=useState(null);
  // "Cash mere paas" (17 Nov 2026): staff ne client ka cash company khaate me jama
  // bataya — yahan "Mil gaya" (usi khaate me chadhta hai) / "Nahi mila".
  const [cashDeps,setCashDeps]=useState([]);
  const [cashDepBusy,setCashDepBusy]=useState(null);
  const [cashDepAcct,setCashDepAcct]=useState({});
  const loadWallets=()=>{
    api.get("/wallets/staff").then(res=>{
      if(res&&res.success){
        setWalletList((res.data||[]).map(w=>({
          id:w.party_id, name:w.name, role:"Staff",
          // WAL-18: server sirf asli staff bhejta hai; viewer / band / hata hua login
          // tabhi aata hai jab wallet me paisa ya salary baaki ho — use sirf Salary.
          userState:w.user_state||"staff", canTopup:w.can_topup!==false,
          balance:Number(w.posted_balance)||0,
          pending:Number(w.pending_amount)||0,
          cash:Number(w.cash_with_staff)||0,
          limit:Number(w.wallet_limit)||0,
          color:"#2563EB",
          initials:(w.name||"?").split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase(),
        })));
      }
    }).catch(()=>{});
    api.get("/wallets/salary/dues").then(res=>{
      if(res&&res.success) setSalaryDues(res.data||{});
    }).catch(()=>{});
    api.get("/wallets/salary/settle-requests").then(res=>{
      if(res&&res.success) setSettleReqs(res.data||[]);
    }).catch(()=>{});
    // Finance → Approve na ho to server 403 deta hai — tab box dikhta hi nahi.
    api.get("/wallets/cash/deposits?status=pending").then(res=>{
      setCashDeps(res&&res.success?(res.data||[]):[]);
    }).catch(()=>setCashDeps([]));
  };
  const confirmCashDep=async(d)=>{
    const accId=Number(cashDepAcct[d.id]||d.account_id);
    const acc=(apiAccounts||[]).find(a=>Number(a.id)===accId);
    const ok=await window.confirmAsync(t("finance.cash_dep_confirm_q",{amt:fmtN(d.amount),name:d.staff_name,account:(acc&&acc.name)||d.account_name||""}));
    if(!ok) return;
    setCashDepBusy(d.id);
    try{
      const res=await api.post(`/wallets/cash/deposit/${d.id}/confirm`,{account_id:accId});
      window.alert((res&&res.message)||t("finance.cash_dep_failed"));
    }catch(e){ window.alert(t("finance.cash_dep_failed")); }
    setCashDepBusy(null); loadWallets(); refreshAccounts(); refreshTxns();
  };
  const rejectCashDep=async(d)=>{
    const reason=await window.promptAsync(t("finance.cash_dep_reject_reason"));
    if(reason===null||reason===undefined) return;
    if(String(reason).trim().length<3){ window.alert(t("finance.cash_dep_reject_need")); return; }
    setCashDepBusy(d.id);
    try{
      const res=await api.post(`/wallets/cash/deposit/${d.id}/reject`,{reason:String(reason).trim()});
      window.alert((res&&res.message)||t("finance.cash_dep_failed"));
    }catch(e){ window.alert(t("finance.cash_dep_failed")); }
    setCashDepBusy(null); loadWallets();
  };
  useEffect(()=>{ loadWallets(); },[]);
  // WAL-11: staff ki "Salary me settle karo" requests (wallet ka paisa → salary).
  // Pehle koi screen inhe dikhati hi nahi thi — request hamesha pending rehti.
  const confirmSettleReq=async(r)=>{
    const ok=await window.confirmAsync(t("finance.settle_req_confirm_q",{amt:fmtN(r.amount),name:r.staff_name}));
    if(!ok) return;
    setSettleReqBusy(r.id);
    try{
      const res=await api.post(`/wallets/salary/settle-request/${r.id}/confirm`,{});
      window.alert(res&&res.success?t("finance.settle_req_confirmed"):((res&&res.message)||t("finance.settle_req_failed")));
    }catch(e){ window.alert(t("finance.settle_req_failed")); }
    setSettleReqBusy(null); loadWallets(); refreshTxns();
  };
  const rejectSettleReq=async(r)=>{
    const reason=await window.promptAsync(t("finance.settle_req_reject_reason"));
    if(reason===null||reason===undefined) return;
    setSettleReqBusy(r.id);
    try{
      const res=await api.post(`/wallets/salary/settle-request/${r.id}/reject`,{reason:String(reason).trim()||undefined});
      window.alert(res&&res.success?t("finance.settle_req_rejected"):((res&&res.message)||t("finance.settle_req_failed")));
    }catch(e){ window.alert(t("finance.settle_req_failed")); }
    setSettleReqBusy(null); loadWallets();
  };
  // Send-to-staff modal (3-bucket allocation: salary | imprest | petrol)
  const [sendStaff,setSendStaff]=useState(null); // wallet row being sent to
  // Wallet approval queue + photo policy yahan load hote the par Finance me
  // kahin dikhte nahi the — har Finance khulne par 3 bekaar query (WAL-19).
  // Wallet approvals Projects ke approvals panel me hain.

  // ── EQUIPMENT REVIEW (new section) ────────────────────────────
  const [equipReview,setEquipReview]=useState([]);
  const [equipReviewLoading,setEquipReviewLoading]=useState(false);
  const [equipParties,setEquipParties]=useState([]);
  const [equipRouteEdit,setEquipRouteEdit]=useState(null); // {usageId, route, vendor_id, subcon_id}
  const [equipActing,setEquipActing]=useState(null); // id currently being acted on
  const loadEquipReview=()=>{
    setEquipReviewLoading(true);
    api.get("/equipment/usage?needs_review=1").then(res=>{
      if(res&&res.success) setEquipReview(res.data||[]);
    }).catch(()=>{}).finally(()=>setEquipReviewLoading(false));
  };
  useEffect(()=>{ loadEquipReview(); },[]);
  useEffect(()=>{
    // load parties for route-change picker (vendors + subcons)
    api.get("/finance/parties").then(res=>{
      if(res&&res.success) setEquipParties(res.data||[]);
    }).catch(()=>{});
  },[]);
  const equipReviewCount = equipReview.length;

  // Load GRN data when tab opens (or refresh requested)
  const loadUnbilledGRNs=()=>{
    setGrnLoading(true);
    api.get("/procurement/grns?unbilled=1").then(res=>{
      if(res.success) setGrnList(res.data||[]);
    }).catch(()=>{}).finally(()=>setGrnLoading(false));
  };
  useEffect(()=>{
    if(tab==="unbilled_grn"&&grnList.length===0) loadUnbilledGRNs();
  // eslint-disable-next-line
  },[tab]);

  // settlesRef = { kind: 'bill'|'pr', id, amount, label }
  // Set when "Pay" is clicked on a Pending Payments row so the resulting
  // payment txn links back to its source and marks it paid.
  const [settlesRef,setSettlesRef]=useState(null);
  const openTxn=(type,party="",grnPrefill=null,settlesRefObj=null)=>{
    if(grnPrefill) setPrefillGRNData(grnPrefill);
    else setPrefillGRNData(null);
    setSettlesRef(settlesRefObj);
    setCreateTxnType(type);
    setCreateTxnParty(party);
  };
  const closeTxn=()=>{
    setCreateTxnType(null);setCreateTxnParty("");setPrefillGRNData(null);setSettlesRef(null);
  };
  const handleTxnSaved=async()=>{
    // Capture prefill BEFORE closeTxn clears it
    const savedPrefill=prefillGRNData;
    closeTxn(); // close modal immediately
    await refreshAll();
    // Re-fetch unbilled list so a server-side check confirms what's still pending.
    // (Backend ?unbilled=1 query excludes anything with transactions.grn_id linked +
    // Auto-Bill GRNs, so the bill we just saved drops off automatically.)
    if(savedPrefill){
      // Optimistic local removal first so UI feels instant
      // (GRN ki kuch cheez baaki ho to GRN list me rehta hai — server ki list hi sahi)
      const grnNum=savedPrefill.grnNumber;
      if(grnNum&&!(savedPrefill.leftOver||[]).length) setGrnList(p=>p.filter(g=>g.grn_number!==grnNum));
      // Then authoritative refresh from server
      loadUnbilledGRNs();
    }
  };
  // Filter chips (one per tab)
  const [chipParty,setChipParty]=useState("All");
  // Party Category (Library → Party Category) — party ke neeche ka naam aur
  // type filter company ki category se. List na aaye (purana backend) to
  // filter purane bucket (Client / Vendor / …) par chalta hai.
  const [pCats,setPCats]=useState([]);
  const [pCatsOk,setPCatsOk]=useState(false);
  useEffect(()=>{
    let alive=true;
    loadPartyCategories(true).then(r=>{ if(alive){ setPCats(r.list); setPCatsOk(r.ok); } });
    return ()=>{alive=false;};
  },[]);
  const partyCatText=(p)=>{
    const keys=partyCategoryKeys(p,pCats);
    return keys.length?keys.map(k=>catLabel(k,pCats)).join(" / "):(p.type||"");
  };
  // Party list ki tarteeb — project ke Party tab jaisi hi. "az" default hai
  // (list pehle se naam-wise aati thi), "bal" par sabse zyada bakaya upar.
  const [partySort,setPartySort]=useState("az");   // "az" | "bal"
  const [chipTxn,setChipTxn]=useState("All");
  const [chipPR,setChipPR]=useState("All");
  const [chipPend,setChipPend]=useState("All");
  // Settlement Pay (Issue & Settlement engine) — simple modal: pick account → pay.
  const [settlePay,setSettlePay]=useState(null);   // the settlement row being paid
  const [settleAcct,setSettleAcct]=useState("");
  const [settleDate,setSettleDate]=useState("");
  const [settleMop,setSettleMop]=useState("Cash");
  const [settleNote,setSettleNote]=useState("");
  const [settleBusy,setSettleBusy]=useState(false);
  // Universal search — single box, matches ANY column value (no, type, party, amount, priority, date, status...)
  const [searchPend,setSearchPend]=useState("");
  const [searchPR,setSearchPR]=useState("");
  // Sort states for each tab
  const [sortPend,setSortPend]=useState({col:"overdue",dir:"desc"});
  const [sortPR,setSortPR]=useState({col:"date",dir:"desc"});
  const [sortCB,setSortCB]=useState({col:"date",dir:"desc"});
  // PR / Pending
  const [editReqId,setEditReqId]=useState(null);const [editAmt,setEditAmt]=useState("");
  // FIN-09: modify panel ka Reason / Note bhi ab server tak jaata hai
  const [editReason,setEditReason]=useState("");const [editNote,setEditNote]=useState("");const [editBusy,setEditBusy]=useState(false);
  const [payReqs,setPayReqs]=useState(PAY_REQS_DATA);
  // pendBills holds only non-PR bills (from backend). Approved PRs are derived from payReqs.
  const [pendBills,setPendBills]=useState(PEND_PMTS_DATA);
  // Derived list: approved (unpaid) PRs from payReqs + pending bills — always in sync
  const pendPmts = (()=>{
    const today = new Date(); today.setHours(0,0,0,0);
    const fromPRs = payReqs
      .filter(r=>r.status==="approved" && !r.paid)
      .map(r=>({
        id:`pr-${r.id}`,
        type:"pr",
        no:r.no,
        party:r.party||"",
        project:r.project||"",
        amount:Number(r.amount)||0,
        date:r.date||"",
        priority:r.priority||"Medium",
        subType:r.subType,
        overdue:false,
        _src:r,
      }));
    return [...fromPRs, ...pendBills];
  })();
  const setPendPmts = setPendBills; // legacy compat — only bill mutations should use this now
  const [showNewPR,setShowNewPR]=useState(false);
  // API data
  const [apiAccounts,setApiAccounts]=useState(null);
  const [apiTransactions,setApiTransactions]=useState(null);
  // FIN-30 / PERF-11: Fin Activity ka ek page + usi chhanni ka jod server se;
  // company bhar ke tiles GET /transactions/totals se; Party patti ka jod
  // (list ke +/−, bina chhanni) — pehle ye sab poori history browser me judta tha.
  const [txnMeta,setTxnMeta]=useState({total:0,dir_in:0,dir_out:0});
  const [coTotals,setCoTotals]=useState(null);
  const [partyDir,setPartyDir]=useState({dir_in:0,dir_out:0});
  const [txnReload,setTxnReload]=useState(0);
  const [billedRows,setBilledRows]=useState(null);   // Billed Material — apne tab par hi
  const [apiPartyTxns,setApiPartyTxns]=useState(null);
  // Real projects list — drives the Project picker in Create-Transaction
  // / Payment modals. Previously project options were derived from
  // existing transactions, so a fresh company with no transactions had
  // an empty Project dropdown ("No match found").
  const [apiProjects,setApiProjects]=useState([]);
  const [projectIdByName,setProjectIdByName]=useState({}); // lowercased name → id
  const [loading,setLoading]=useState({parties:false,txns:false,accounts:false,payreqs:false,pendpmts:false});
  const [apiError,setApiError]=useState({});

  // ── TYPE MAP: backend type string → frontend display type ─────
  const TXN_TYPE_MAP={
    "receipt":"Payment In","payment":"Payment Out",
    "material_purchase":"Material Purchase","site_expense":"Site Expense",
    "party_payment":"Party Payment","subcon_expense":"Sub-Con Expense",
    "material_return":"Material Return","sales_invoice":"Sales Invoice","ra_bill":"RA Bill","emd_forfeit":"EMD Forfeit",
    "unbilled_material":"Unbilled Material","wallet_payment":"Wallet Payment",
    "wallet_topup":"Wallet Top-up","bank_transfer":"Bank Transfer",
    "settle_in":"Settlement","settle_out":"Settlement",
    // Thekedar ka TDS (8 Dec 2026): tds_cut = bill / payment par kata (khaata nahi hilta),
    // tds_deposit = challan se bank se jama (Reports → TDS)
    "tds_cut":"TDS Cut","tds_deposit":"TDS Deposit",
  };

  // ── MAP HELPERS ───────────────────────────────────────────────
  const mapParty=p=>{
    // Backend now computes live_balance from transactions table — it's
    // the authoritative current balance. opening_balance is just the
    // immutable true opening (typically 0). balance is the same as
    // live_balance, kept for backwards-compat with older clients.
    const rawBal=parseFloat(p.live_balance ?? p.balance ?? p.opening_balance ?? 0)||0;
    const pType=p.type||(p.party_type)||(p.category)||"Other Vendor";
    // Displayed label is ALWAYS derived from the current live balance's sign —
    // NOT from p.balance_type, which is the OPENING direction (stale once any
    // transaction lands). Backend signs live_balance so: >0 = party owes us,
    // <0 = we owe them.  Vendor ≤0 → "To Pay", client ≥0 → "To Receive".
    const isVendor=isVendorType(pType);
    const balType = isVendor ? (rawBal<=0?"To Pay":"Advance Paid")
                             : (rawBal>=0?"To Receive":"Advance Received");
    return {
      id:p.id, name:p.name, type:pType,
      balance:Math.abs(rawBal),          // always positive display
      rawBalance:rawBal,                 // keep original for calculations
      balType,
      openingBalType:p.balance_type||"", // opening direction — for the edit dialog only
      opening_balance:p.opening_balance,
      phone:p.phone||p.mobile||"",city:p.city||"",
      // Preserve staff flag so Payment Made/Received dropdowns can
      // include internal users (their wallet party row is_staff=1).
      is_staff: p.is_staff === 1 ? 1 : 0,
      user_id: p.user_id || null,
      // roles ke bina CreateTransactionModal ka _phasRole sirf primary `type`
      // dekhta tha — vendor + subcon wali party Sub-Con Bill me aati hi nahi
      // thi. category_ids = Party Category ka naam/filter.
      roles: p.roles || null,
      category_ids: p.category_ids || null,
      // GST bill ka default (Payment Made / Advance Payment form) — 3 Dec 2026
      gstin: p.gstin || null,
      gst_type: p.gst_type || null,
      gst_type_eff: p.gst_type_eff || null,
    };
  };

  // Legacy rows stored the description as "Type — Party — Project[ — Note]".
  // The project has its own column wherever the description is shown, so drop
  // exactly that one segment (index 2, where the old generator put it). We
  // match it against the row's real project name instead of blind-parsing the
  // last segment, so a party that shares the project's name — or a genuine
  // note — is never eaten.
  const stripProjectSeg=(desc,projectName)=>{
    if(!desc) return "";
    if(!projectName) return desc;
    const parts=desc.split(" — ");
    if(parts.length>=3 && parts[2].trim().toLowerCase()===String(projectName).trim().toLowerCase()) parts.splice(2,1);
    return parts.join(" — ");
  };

  const mapTxn=t=>{
    const rawDate=t.date||t.transaction_date||t.created_at||"";
    const d=rawDate?new Date(rawDate):new Date();
    const ds=parseInt(rawDate.replace(/\D/g,"").slice(0,8))||
      (d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate());
    const frontType=TXN_TYPE_MAP[t.type]||(t.dr?"Payment Out":"Payment In");
    // All expense/purchase types are debit (money going out)
    const BACK_DEBIT=["payment","material_purchase","site_expense","party_payment",
      "subcon_expense","wallet_payment","wallet_topup","bank_transfer","tds_deposit"];
    // settle_out mirrors party_payment (out-like −), settle_in mirrors receipt
    // (in-like +) — only for the list's +/− display; no cash is actually moved.
    // FIN-10: bank transfer ka IN leg ("Bank Transfer IN…", jis khaate me paisa
    // aaya) + hai — pehle dono leg − (payment) dikhte the.
    const isDebit=(BACK_DEBIT.includes(t.type)&&!(t.type==="bank_transfer"&&isTransferIn(t)))||t.type==="settle_out"||t.dr===true||(!t.type&&t.dr);
    return {
      id:t.id,
      date:d.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}),
      // Asli tareekh (YYYY-MM-DD) — drawer isi se form bharta hai; sirf "16 Nov 26"
      // jaati thi to edit par ek din peeche ho jaati (19 Nov 2026).
      dateRaw:t.date||null,
      ds,
      party:t.party_display||t.party_name||t.party||"",
      // Drawer ka party dropdown asli id par chalta hai — project jaisa hi.
      party_id:t.party_id??null,
      sub:stripProjectSeg(t.description||t.note||t.narration||"", t.project_name||t.project||""),
      project:t.project_name||t.project||"",
      // Detail drawer ka project dropdown asli id par chalta hai — sirf naam
      // se kaam nahi banta (do project ka naam ek jaisa ho sakta hai).
      project_id:t.project_id??null,
      type:frontType,
      // tds_cut ka koi khaata nahi — server "TDS (no cash)" bhejta hai
      account:t.account_name||t.account||(t.type==="tds_cut"?t.account_display||"":""),
      // Wallet-origin spends (party_pay / site_exp via a staff wallet) have no
      // company account — money left a staff wallet. paidViaStaff carries that
      // payer name so the Account column can show WHO/WHERE the cash came from.
      paidViaStaff:t.paid_via_staff_name||null,
      amount:parseFloat(t.amount)||0,
      dr:isDebit,
      status:t.status||"paid",
      txnType:t.type||"",
      note:t.note||null,
      // Kis cheez ke liye — Library → Expense Heads (party payment par bhi)
      expenseHead:t.expense_head_name||null,
      // Site kharcha / Petty Cash me material (2 Dec 2026): "Material Purchase" + stock GRN
      displayType:t.display_type||null,
      stockGrn:t.stock_grn||null,
      stockInStore:!!t.stock_in_store,
      // Company Expense (21 Oct 2026) — kisne bhara + kis office / store ka
      expenseMode:t.expense_mode||null,
      location:t.location_name||null,
      to_account_name:t.to_account_name||null,
      mop:t.mop||"",
      entryBy:t.created_by_name||t.entry_by||"",
      // Line items — Billed Material tab reads `items` to show one row per material.
      // Backend GET /finance/transactions now returns line_items[] for bill-type txns.
      items:t.items||t.line_items||null,
      grn_id:t.grn_id||null,
      // Delivery issues jo finance ne is bill par flag kiye — detail drawer
      // inhe "⚠ Delivery Issues" section me dikhata hai.
      grn_issues:t.grn_issues||null,
      // Vendor ko pehle diya paisa jo is bill se juda (advance adjust) — drawer
      // "Advance se adjust" me dikhata hai.
      advance_adjust:t.advance_adjust||null,
      // Fuel → Unbilled se bana bill: har fill ka byora aur slip photo.
      fuel_entries:t.fuel_entries||null,
      // Is bill / petty cash ke saath bana vendor ka GST bill (Phase E) — drawer dikhata / badalta hai
      gst_invoice:t.gst_invoice||null,
      // Kata TDS (8 Dec 2026) — bill / payment par saar; tds_cut row par uski asli entry
      tds:t.tds||null,
      tds_source_txn_id:t.tds_source_txn_id||null,
      reference_no:t.reference_no||null,
      account_display:t.account_display||null,
      // Wallet-origin spend (staff paid from their imprest wallet). The cash
      // already left the company at TOP-UP time, so these rows must NOT hit
      // the company Cash Book / Day Book again (double-count).
      walletSpend:!!t.paid_via_staff_id,
      // FIN-10: company khaate par asli asar (utils/accountBalance ka niyam) —
      // Cash Book / Day Book / unke tiles isi se. 0 = koi khaata nahi hila.
      account_id:t.account_id??null,
      cashMove:cashMoveOf(t),
    };
  };

  // FIN-08: PR ka status DB wali English key hi rehta hai (pending / approved /
  // rejected / paid / cancelled) — button, Pending Payments, tiles, chips sab
  // isi se chalte hain. Tarjuma sirf dikhane ke liye (statusLabel). Pehle status
  // me hi t() ka label rakha tha: Hindi me "पेंडिंग" !== "Pending", to ✓/✗ button,
  // approved PR aur tiles sab gayab ho jaate the.
  const prStatusLabel=(st)=>{const s=String(st||"").toLowerCase();
    return s==="approved"?t("common.approved"):s==="rejected"?t("common.rejected"):s==="paid"?t("common.paid"):s==="cancelled"?t("common.cancelled"):t("common.pending");};
  const mapPayReq=r=>{
    const rawDate=r.created_at||r.date||"";
    const d=rawDate?new Date(rawDate):new Date();
    // FIN-09: approver ne rakam badal kar approve kiya (approved_amount) to wahi
    // rakam chalti hai — server ka /pending-payments bhi wahi deta hai; maangi
    // hui rakam kati hui (originalAmt) dikhti hai. Reject/cancel par maangi hui.
    const reqAmt=parseFloat(r.amount)||0, apprAmt=parseFloat(r.approved_amount)||0;
    const amtChanged=apprAmt>0&&Math.abs(apprAmt-reqAmt)>=0.005&&!["rejected","cancelled"].includes(String(r.status||"").toLowerCase());
    return {
      id:r.id,
      no:r.pr_number||`PR-${r.id}`,
      date:d.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}),
      ds:parseInt(rawDate.replace(/\D/g,"").slice(0,8))||
        (d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()),
      party:r.party_name||r.party||"",
      project:r.project_name||r.project||"",
      amount:amtChanged?apprAmt:reqAmt,
      // Map EVERY backend status — earlier this fell through to "Pending" for
      // 'paid'/'cancelled', so a paid PR reappeared as "Pending" in the list +
      // pending-approval count (the "regenerated request" bug).
      status:(()=>{const s=String(r.status||"").toLowerCase();
        return ["approved","rejected","paid","cancelled"].includes(s)?s:"pending";})(),
      statusLabel:prStatusLabel(r.status),
      paid:String(r.status||"").toLowerCase()==="paid",
      by:r.requested_by_name||r.requested_by||r.created_by_name||"",
      purpose:r.purpose||r.description||r.note||"",
      // PR type is encoded as a "[Type]" prefix on the purpose (Site Labour /
      // Subcontractor / Site Expense / Other) — the beneficiary may be a
      // free-text worker not in party master, so DON'T guess type from there.
      prType:(()=>{const m=String(r.purpose||r.description||"").match(/^\[([^\]]+)\]/);return m?m[1].trim():"";})(),
      approvedBy:r.approved_by_name||r.approved_by||"",
      approvedDate:r.approved_at?new Date(r.approved_at).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"",
      originalAmt:amtChanged?reqAmt:undefined,
      modified:amtChanged,
    };
  };

  const mapPendPmt=p=>{
    const dueDateRaw = p.due_date || p.date || null;
    let daysToDue = p.days_to_due;
    if (daysToDue == null && dueDateRaw) {
      const d = new Date(dueDateRaw);
      const today = new Date(); today.setHours(0,0,0,0);
      d.setHours(0,0,0,0);
      daysToDue = Math.floor((d - today) / (1000*60*60*24));
    }
    return {
      id:p.id,
      type:p.type==="payment_request"||p.type==="pr"?"pr":(p.type==="settlement"?"settlement":"bill"),
      no:p.reference_no||p.pr_number||`PP-${p.id}`,
      party:p.party_name||p.party||"",
      project:p.project_name||p.project||"",
      amount:parseFloat(p.amount||p.balance)||0,
      date:dueDateRaw?new Date(dueDateRaw).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"",
      dueDateRaw,
      daysToDue: daysToDue ?? null,
      overdue:p.overdue===true||(dueDateRaw&&new Date(dueDateRaw)<new Date(new Date().setHours(0,0,0,0))),
      // Issue & Settlement engine extras (settlement rows only)
      against: p.against_name||null,            // jiske ledger pe charge hoga
      itemType: p.item_type||null,              // equipment|material|service
      payToType: p.pay_to_type||null,           // vendor|subcon|none
      costAgainstType: p.cost_against_type||null,
      source: p.source||null, paidBy: p.paid_by||null,
    };
  };

  const mapAccount=a=>({
    id:a.id,name:a.name||a.account_name||"",
    no:a.account_number?("••"+String(a.account_number).slice(-4)):null,
    // live_balance is backend-computed from transactions (drift-proof).
    // ?? not || so a genuine 0 / negative balance isn't discarded.
    balance:parseFloat(a.live_balance ?? a.current_balance ?? a.balance ?? 0)||0,
    // FIN-10: khaate ka asli opening (Settings → Bank) — Cash Book yahin se shuru
    opening:parseFloat(a.opening_balance)||0,
    // bank / cash — GST bill ka default isi se (CreateTransactionModal)
    acType:a.type||a.account_type||null,
    color:a.type==="bank"||a.account_type==="bank"?C.p:
          a.type==="cash"||a.account_type==="cash"?C.g:C.teal,
  });

  // ── REFRESH FUNCTIONS (called after mutations) ────────────────
  // FIN-30 / PERF-11: pehle yahan company ki POORI history page-by-page aati
  // thi (greenbox bhilai: 6 request ek ke baad ek, ~8 MB JSON) — har khulne aur
  // har save par — aur saare tiles / list / Cash Book browser me judte the.
  // Ab: Fin Activity sirf dikhne wala page (100 row, halke khaane) + usi chhanni
  // ka jod (GET /transactions?with_total=1 — chip = type/unpaid, khoj = q, Khaata
  // Ledger wala khoj niyam); tiles GET /transactions/totals se; Cash/Day Book
  // apne daur ke liye GET /finance/cashbook se; Billed Material apne tab par.
  const TXN_CHIP_QS={"Payment In":"type=receipt","Payment Out":"type=payment","Material":"type=material_purchase,material_buy",
    "Site Expense":"type=site_expense","Sub-Con":"type=subcon_expense","Party Payment":"type=party_payment",
    "Settlement":"type=settle_in,settle_out","Unpaid":"unpaid=1"};
  const txnQs=(chip,q)=>[TXN_CHIP_QS[chip]||"",q?`q=${encodeURIComponent(q)}`:"",
    txnFrom?`date_from=${txnFrom}`:"",txnTo?`date_to=${txnTo}`:""].filter(Boolean).join("&");
  const txnSeq=useRef(0);
  const loadTxnPage=async(page,chip,q)=>{
    const seq=++txnSeq.current;
    try{
      setLoading(l=>({...l,txns:true}));
      const qs=txnQs(chip,q);
      const r=await api.get(`/finance/transactions?fields=list&with_total=1&limit=${TXN_PAGE_SIZE}&offset=${page*TXN_PAGE_SIZE}${qs?"&"+qs:""}`);
      if(seq!==txnSeq.current) return;          // beech me doosri chhanni/page maang li gayi
      if(r?.success&&Array.isArray(r.data)){
        setApiTransactions(r.data.map(mapTxn));
        const meta={total:Number(r.total)||0,dir_in:Number(r.dir_in)||0,dir_out:Number(r.dir_out)||0};
        setTxnMeta(meta);
        if(!qs) setPartyDir({dir_in:meta.dir_in,dir_out:meta.dir_out});   // bina chhanni = poori company
      }
    }catch(e){console.error("Load txns:",e);}
    finally{ if(seq===txnSeq.current) setLoading(l=>({...l,txns:false})); }
  };
  const refreshTotals=async()=>{
    try{
      const filtered=!!txnQs(chipTxn,(dbTxnSearch||"").trim());
      const [tot,all]=await Promise.all([
        api.get("/finance/transactions/totals"),
        // chhanni lagi ho to Party patti ke liye bina chhanni ka jod alag se (sirf 1 row)
        filtered?api.get("/finance/transactions?fields=list&with_total=1&limit=1"):Promise.resolve(null),
      ]);
      if(tot?.success&&tot.data) setCoTotals(tot.data);
      if(all?.success) setPartyDir({dir_in:Number(all.dir_in)||0,dir_out:Number(all.dir_out)||0});
    }catch(e){console.error("Refresh totals:",e);}
  };
  // save / delete / Refresh ke baad: dikhne wala page, tiles, Cash Book aur (khula ho to) Billed Material dobara
  const refreshTxns=async()=>{ setTxnReload(n=>n+1); await refreshTotals(); };
  // Excel / PDF: isi chhanni ki SAARI row (sirf button dabane par)
  const fetchTxnFilteredAll=async()=>{
    const qs=txnQs(chipTxn,(dbTxnSearch||"").trim());
    let all=[];
    for(let i=0;i<30;i++){
      const r=await api.get(`/finance/transactions?fields=list&limit=1000&offset=${i*1000}${qs?"&"+qs:""}`);
      if(!r?.success||!Array.isArray(r.data)) break;
      all=all.concat(r.data);
      if(r.data.length<1000) break;
    }
    return all.map(mapTxn);
  };
  // Billed Material — sirf material bill (line items samet), sab page ek saath
  const loadBilledMat=async()=>{
    try{
      const first=await api.get("/finance/transactions?fields=list&with_total=1&type=material_purchase&limit=1000&offset=0");
      if(!first?.success||!Array.isArray(first.data)){ setBilledRows([]); return; }
      const pages=Math.ceil((Number(first.total)||0)/1000);
      const rest=await Promise.all(Array.from({length:Math.max(0,pages-1)},(_,i)=>
        api.get(`/finance/transactions?fields=list&type=material_purchase&limit=1000&offset=${(i+1)*1000}`)));
      setBilledRows(first.data.concat(...rest.map(r=>(r?.success&&Array.isArray(r.data))?r.data:[])).map(mapTxn));
    }catch(e){ console.error("Billed material:",e); setBilledRows([]); }
  };

  const refreshPayReqs=async()=>{
    try{
      setLoading(l=>({...l,payreqs:true}));
      const r=await api.get("/finance/payment-requests");
      if(r.success&&r.data?.length) setPayReqs(r.data.map(mapPayReq));
    }catch(e){console.error("Refresh payreqs:",e);}
    finally{setLoading(l=>({...l,payreqs:false}));}
  };

  const refreshPendPmts=async()=>{
    // pendPmts is now derived from payReqs (PR portion) + pendBills (from backend).
    // We only fetch the BILLS portion here; PRs are computed live from payReqs so
    // amounts always match what's shown in Payment Requests.
    try{
      setLoading(l=>({...l,pendpmts:true}));
      const r=await api.get("/finance/pending-payments");
      if(r.success&&Array.isArray(r.data)){
        // Drop any "pr" rows from the API response — those are derived elsewhere
        const billsOnly = r.data.map(mapPendPmt).filter(p=>p.type!=="pr");
        setPendBills(billsOnly);
      }
    }catch(e){
      // 404 expected on installs without the bills endpoint — leave pendBills as-is
      if(!e?.message?.includes("404")) console.error("Refresh pending:",e);
    }
    finally{setLoading(l=>({...l,pendpmts:false}));}
  };

  const refreshParties=async()=>{
    try{
      setLoading(l=>({...l,parties:true}));
      const r=await api.get("/finance/parties");
      if(r.success&&r.data?.length) setMasterParties(r.data.map(mapParty));
    }catch(e){console.error("Refresh parties:",e);}
    finally{setLoading(l=>({...l,parties:false}));}
  };

  const refreshAccounts=async()=>{
    try{
      setLoading(l=>({...l,accounts:true}));
      const r=await api.get("/finance/accounts");
      if(r.success&&r.data?.length) setApiAccounts(r.data.map(mapAccount));
    }catch(e){console.error("Refresh accounts:",e);}
    finally{setLoading(l=>({...l,accounts:false}));}
  };

  const refreshProjects=async()=>{
    try{
      const r=await api.get("/projects");
      if(r.success&&Array.isArray(r.data)){
        setApiProjects(r.data.map(p=>p.name).filter(Boolean));
        // name → id, for flows that need a real project_id (manual customer
        // invoice). dbProjects stays a plain name list because every picker
        // in this module is built on names.
        setProjectIdByName(Object.fromEntries(
          r.data.filter(p=>p.name).map(p=>[String(p.name).trim().toLowerCase(), p.id])
        ));
      }
    }catch(e){console.error("Refresh projects:",e);}
  };

  // Reload ONE party's ledger detail. Shared by the party-list click and by
  // refreshAll — earlier the ledger fetch lived only inside the onClick, so the
  // top-bar Refresh never updated an already-open ledger; the user had to
  // click another party and back to force a re-fetch.
  const loadPartyLedger=async(partyId)=>{
    if(partyId==null) return;
    try{
      const res=await api.get(`/finance/parties/${partyId}/ledger`);
      if(res.success&&res.data){
        const BACK_DEBIT_L=["payment","material_purchase","site_expense",
          "party_payment","subcon_expense","wallet_payment","wallet_topup"];
        setApiLedger(prev=>({...prev,[partyId]:res.data.map(t=>({
          id:t.id,
          dateRaw:t.date||null,
          date:t.date?new Date(t.date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}):"",
          note:t.note||t.narration||"",
          sub:t.description||"",
          project:t.project_name||t.project||"",
          project_id:t.project_id??null,
          party_id:t.party_id??null,
          amount:parseFloat(t.amount)||0,
          dr:BACK_DEBIT_L.includes(t.type)||t.dr===true,
          status:t.status||"approved",
          txnType:t.type||"",
          paidBy:t.paid_by||null,
          displayType:t.display_type||null,
          walletSpend:t.wallet_spend===1||t.wallet_spend===true,
          // Server ab har row ka sign + 'ginti me hai ya nahi' bhejta hai —
          // card, drawer, bot sab ek niyam par. Purane response (bina in
          // fields ke) par neeche wala fallback chalta hai.
          ledgerSign:(t.ledger_sign===0||t.ledger_sign)?Number(t.ledger_sign):null,
          // Wallet se kiya kharida: server bill ke saath uski "usi waqt
          // chukaaya" line bhi bhejta hai (synthetic_of = asli row). sort_id
          // se wo bill ke theek baad aati hai; click par asli row khulti hai.
          syntheticOf:t.synthetic_of??null,
          sortId:t.sort_id!=null?Number(t.sort_id):null,
          expenseHead:t.expense_head_name||null,
          counted:t.counted===0?false:true,
          notCountedReason:t.not_counted_reason||null,
          items:t.line_items||null,
          // Drawer ke liye: party ka naam (warna "—" dikhta tha) aur fuel bill
          // ka byora — har fill aur uski slip photo.
          party_display:t.party_display||t.row_party_name||null,
          fuel_entries:t.fuel_entries||null,
          gst_invoice:t.gst_invoice||null,
          sourceKind:t.source_kind||null,
          refId:t.ref_id||null,
          invoiceNo:t.invoice_no||null,
          invoiceId:t.invoice_id||null,
          invoiceSource:t.invoice_source||null,
          grossAmount:t.gross_amount!=null?parseFloat(t.gross_amount):null,
          retentionAmt:t.retention_amt!=null?parseFloat(t.retention_amt):null,
          tdsAmt:t.tds_amt!=null?parseFloat(t.tds_amt):null,
          taxAmt:t.tax_amt!=null?parseFloat(t.tax_amt):null,
          referenceNo:t.reference_no||null,
          mop:t.mop||null,
          // Trip bill (7 Oct 2026): bill banate hi vendor ledger me ek row/project — dabane par bill ki detail.
          tripBillId:t.trip_bill_id??null,
        }))}));
      }
    }catch(e){console.log("Ledger fetch error");}
  };

  // Refresh all at once (parallel)
  const refreshAll=async(opts)=>{
    const initial=!!(opts&&opts.initial===true);   // pehli baar page apne effect se aata hai
    await Promise.allSettled([
      refreshParties(),initial?refreshTotals():refreshTxns(),refreshAccounts(),
      refreshPayReqs(),refreshPendPmts(),refreshProjects(),
      // Also reload Unbilled GRN list (the in-tab green Refresh was removed —
      // the single top-bar Refresh now covers it too).
      (typeof loadUnbilledGRNs==="function"?loadUnbilledGRNs():Promise.resolve()),
      // ...and the currently-open party ledger, so Refresh updates the detail
      // panel too — not just the master party/txn lists.
      (selParty?.id!=null?loadPartyLedger(selParty.id):Promise.resolve()),
    ]);
  };

  // ── INITIAL LOAD ──────────────────────────────────────────────
  useEffect(()=>{ refreshAll({initial:true}); },[]);
  // Fin Activity ka page: page / chip / khoj badle to (aur save ke baad txnReload).
  // Chhanni badli aur page 0 nahi tha to pehle page 0 — ek hi request jaati hai.
  const txnFilterKey=useRef(null);
  useEffect(()=>{
    const q=(dbTxnSearch||"").trim(), key=[chipTxn,q,txnFrom,txnTo].join("|");
    if(txnFilterKey.current!==null&&key!==txnFilterKey.current&&txnPage!==0){ txnFilterKey.current=key; setTxnPage(0); return; }
    txnFilterKey.current=key;
    loadTxnPage(txnPage,chipTxn,q);
  },[txnPage,chipTxn,dbTxnSearch,txnFrom,txnTo,txnReload]);
  useEffect(()=>{ if(tab==="billed_mat") loadBilledMat(); },[tab,txnReload]);

  // Use API data if available, fallback to hardcoded
  const activeAccounts=apiAccounts||ACCOUNTS.map(mapAccount);
  // ── P4 #66: Memoize the data chain ─────────────────────────────
  // Old: activeTxns was a fresh array on every render. Each keystroke
  // in the search box created a new identity, blowing through 20+
  // downstream filter/sort/sum chains. Wrap in useMemo so identity is
  // stable until apiTransactions actually changes.
  const activeTxns = useMemo(() => (
    apiTransactions
      ? [...apiTransactions, ...WALLET_TXNS]
      : [...TRANSACTIONS_DATA, ...WALLET_TXNS]
  ), [apiTransactions]);

  // Party balances come straight from the backend live_balance (single source
  // of truth — utils/partyBalance). The old frontend re-derivation
  // (computePartyBalance) used a fragile string/note heuristic with an inverted
  // client sign, so it disagreed with the ledger and the bot; removed. mapParty
  // already carries balance (abs) + balType (from the signed live_balance).
  const partiesWithBalance=masterParties;
  // Type filter bucket se (partyTypeBucket) — DB ke 'vendor' / 'Material Supplier' / 'labour_vendor' sab sahi jagah.
  // Category mode: kai category wali party har ek ke neeche; "__none" = jiski koi category nahi.
  const filteredParties=partiesWithBalance.filter(p=>{
    if(chipParty==="All") return true;
    if(!pCatsOk) return partyTypeBucket(p.type,p.is_staff)===chipParty;
    const keys=partyCategoryKeys(p,pCats);
    return chipParty==="__none"?keys.length===0:keys.includes(chipParty);
  });
  // Jo list sach me screen par dikhti hai — type filter ke baad khoj aur
  // tarteeb. Header ka count filteredParties par hi rehta hai (pehle jaisa).
  const visibleParties=useMemo(()=>{
    const q=partySearch.trim().toLowerCase();
    const out=q?filteredParties.filter(p=>String(p.name||"").toLowerCase().includes(q)):[...filteredParties];
    const sorted=[...out];
    if(partySort==="az") sorted.sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"en",{sensitivity:"base"}));
    else                 sorted.sort((a,b)=>(Number(b.balance)||0)-(Number(a.balance)||0));
    return sorted;
  },[filteredParties,partySearch,partySort]);

  const projects = useMemo(() => ["All", ...new Set(activeTxns.map(t => t.project))], [activeTxns]);
  // ── P4 #66: Memoize the filter chain ───────────────────────────
  // Old: filtered + .filter().reduce() chain ran on every render
  // (including unrelated state changes). Now only re-runs when
  // activeTxns or any filter input changes. Search box typing is
  // covered by `dbTxnSearch` upstream (see #67's useDebounce wrap).
  // FIN-30: list server se chhan kar aati hai (chip → type / unpaid, khoj → q,
  // tarteeb tareekh + id ulti) — yahan sirf wahi ek page. Kul ginti aur
  // "+ ₹ / − ₹" jod usi chhanni ki POORI list ka, server se (txnMeta).
  const txnPageRows  = activeTxns;
  const txnTotal     = txnMeta.total;
  const txnPageCount = Math.max(1, Math.ceil(txnTotal / TXN_PAGE_SIZE));
  // Auto-reset to page 0 when the result set shrinks below the current page
  // (e.g. delete ke baad) — otherwise user lands on an empty page.
  useEffect(() => { if (txnTotal > 0 && txnPage >= txnPageCount) setTxnPage(0); }, [txnPageCount, txnPage, txnTotal]);
  const tIn=txnMeta.dir_in;
  const tOut=txnMeta.dir_out;
  const totalBal=activeAccounts.reduce((s,a)=>s+a.balance,0);
  const totalWalletBal=walletList.reduce((s,w)=>s+w.balance,0);
  const pendPR=payReqs.filter(r=>r.status==="pending").length;
  const pendTotal=pendPmts.reduce((s,p)=>s+p.amount,0);

  // Party Ledger patti — list ke +/− ka jod poori company ki history par (server)
  const partyTotalCR=partyDir.dir_in;
  const partyTotalDR=partyDir.dir_out;
  const toReceive=partiesWithBalance.filter(p=>p.balType==="To Receive").reduce((s,p)=>s+p.balance,0);
  const toPay=partiesWithBalance.filter(p=>p.balType==="To Pay").reduce((s,p)=>s+p.balance,0);
  // FIN-11: Fin Activity ke tiles paise ke ASLI aane-jaane par — Cash Book wala
  // niyam (cashMove, utils/accountBalance): Cash In = khaaton me aayi clear
  // receipt, Cash Out = khaaton se gaya clear payment (transfer nahi — wo apne hi
  // khaaton ke beech hai). Pehle har "dr" row judti thi: bill + usi bill ka
  // payment + dono transfer leg + settlement, cancel/reject samet (greenbox
  // bhilai "Total Expense" ₹8.1 Cr, "Net" −₹3.7 Cr jabki khaaton me ₹62 L).
  // FIN-30: wahi niyam ab server par (utils/txnFlow in/out = isi cashMove ki copy)
  const allTxnIn=round2(coTotals?coTotals.cash_in:0);
  const allTxnOut=round2(coTotals?coTotals.cash_out:0);
  // Unpaid = bills ka BAAKI (partial samet) — wahi server list jo Pending Payments
  // dikhata hai. Pehle sirf status "unpaid" ki POORI rakam (partial chhoot, site
  // expense jud jaata).
  const unpaidBills=round2(pendBills.filter(p=>p.type==="bill").reduce((s,p)=>s+(Number(p.amount)||0),0));
  const netFlow=round2(allTxnIn-allTxnOut);
  const prPendAmt=payReqs.filter(r=>r.status==="pending").reduce((s,r)=>s+r.amount,0);
  const prApprovedAmt=payReqs.filter(r=>r.status==="approved").reduce((s,r)=>s+r.amount,0);
  const prRejected=payReqs.filter(r=>r.status==="rejected").length;
  const prRejectedAmt=payReqs.filter(r=>r.status==="rejected").reduce((s,r)=>s+r.amount,0);
  const pendPRTotal=pendPmts.filter(p=>p.type==="pr").reduce((s,p)=>s+p.amount,0);
  const pendBillDue=pendPmts.filter(p=>p.type==="bill"&&!p.overdue).reduce((s,p)=>s+p.amount,0);
  const pendOverdue=pendPmts.filter(p=>p.overdue).reduce((s,p)=>s+p.amount,0);

  // ── Cash Book computed ──────────────────────────────────────
  // Cash Book = ACTUAL money movements only. Bills (material_purchase,
  // subcon_expense, sales_invoice, material_return) are liabilities /
  // invoices, not cash events — they live in Pending Payments / Billed
  // Material until a Payment Out / Receipt is posted against them.
  // Company Cash Book = COMPANY account movements only. Wallet-origin spends
  // (staff paying from their imprest, koi khaata nahi) aate hi nahi: that cash
  // already left the company when the wallet was topped up. Wallet spends stay
  // visible in Fin Activity and in the staff-wallet ledger.
  // FIN-10: pehchan paid_via_staff_id se nahi, khaate par asli asar (cashMove,
  // utils/accountBalance) se — staff ki jama ki hui "Bank Transfer IN" (khaata
  // bhi, staff bhi) pehle gayab thi aur transfer ka IN leg payment ginta tha.
  // FIN-30: tiles poori history ke (server GET /transactions/totals: chalu khaaton
  // ki clear aavak-jaavak, accountBalance movementCase); Cash/Day Book ki rows
  // apne daur ke liye CashDayBook khud GET /finance/cashbook se laata hai.
  const cbIn=coTotals?coTotals.book_in:0;
  const cbOut=coTotals?coTotals.book_out:0;
  // Cash Book ki row (GET /finance/cashbook) → list jaisi row (type label, date, sub…)
  const mapCbRow=(r)=>mapTxn({...r, party_display:r.party, project_name:r.project, paid_via_staff_name:r.via_staff});

  const TILE_SETS={
    party:[
      {l:t("finance.amount_received"),v:`₹${fmt(partyTotalCR)}`,sub:t("finance.payments_received"),Icon:IcRecv,c:T.grn,bg:T.grnL,brd:T.grnM},
      {l:t("finance.amount_paid_out"),v:`₹${fmt(partyTotalDR)}`,sub:t("finance.bills_payments"),Icon:IcSend,c:T.red,bg:T.redL,brd:T.redM},
      {l:t("finance.to_receive"),v:`₹${fmt(toReceive)}`,sub:t("finance.against_invoices_raised"),Icon:IcFileInv,c:T.blu,bg:T.bluL,brd:T.bluM},
      {l:t("finance.to_pay"),v:`₹${fmt(toPay)}`,sub:t("finance.against_bills_received"),Icon:IcBillDue,c:T.amb,bg:T.ambL,brd:T.ambM},
    ],
    transaction:[
      {l:t("finance.cash_in"),v:`₹${fmt(allTxnIn)}`,sub:t("finance.cash_in_sub"),Icon:IcTrendUp,c:T.grn,bg:T.grnL,brd:T.grnM},
      {l:t("finance.cash_out"),v:`₹${fmt(allTxnOut)}`,sub:t("finance.cash_out_sub"),Icon:IcTrendDn,c:T.red,bg:T.redL,brd:T.redM},
      {l:t("finance.unpaid_bills"),v:`₹${fmt(unpaidBills)}`,sub:t("finance.unpaid_bills_sub"),Icon:IcCalDue,c:T.amb,bg:T.ambL,brd:T.ambM},
      {l:t("finance.net_cash_flow"),v:`₹${fmt(Math.abs(netFlow))}`,sub:netFlow>=0?t("finance.surplus"):t("finance.deficit"),Icon:IcPulse,c:netFlow>=0?T.grn:T.red,bg:netFlow>=0?T.grnL:T.redL,brd:netFlow>=0?T.grnM:T.redM},
    ],
    cashbook:(()=>{
      // Cash in hand = THE actual cash right now = live sum of every account +
      // every staff wallet. FIN-10: Opening = khaaton ka asli opening_balance
      // (pehle Closing − Receipts + Payments se ulta nikalte the, jo wallets aur
      // galat Cash Book dono ki galti utha leta tha). Ab
      // Opening + Receipts − Payments = khaaton ka jod (totalBal) — exact.
      const cashInHand=totalBal+totalWalletBal;        // bank + cash + wallets
      const openingBal=r2c(activeAccounts.reduce((s,a)=>s+(Number(a.opening)||0),0));
      const sgn=(n)=>`${n<0?"-₹":"₹"}${fmt(Math.abs(n))}`;
      return [
        {l:t("common.opening_balance"),v:sgn(openingBal),sub:t("finance.before_period_all_accounts"),Icon:IcBank,c:openingBal>=0?T.blu:T.red,bg:openingBal>=0?T.bluL:T.redL,brd:openingBal>=0?T.bluM:T.redM},
        {l:t("finance.total_receipts"),v:`₹${fmt(cbIn)}`,sub:t("finance.length_entries", { length: coTotals?coTotals.book_in_count:0 }),Icon:IcRecv,c:T.grn,bg:T.grnL,brd:T.grnM},
        {l:t("finance.total_payments"),v:`₹${fmt(cbOut)}`,sub:t("finance.length_entries", { length: coTotals?coTotals.book_out_count:0 }),Icon:IcSend,c:T.red,bg:T.redL,brd:T.redM},
        // Split shown so it's obvious how much is COMPANY money (bank+cash)
        // vs money sitting in staff wallets — avoids "balance kyu kam hai"
        // confusion now that wallet spends don't touch the company book.
        {l:t("finance.cash_in_hand"),v:sgn(cashInHand),sub:`Company ${sgn(totalBal)} · Wallets ${sgn(totalWalletBal)}`,Icon:IcWallet,c:cashInHand>=0?T.blu:T.red,bg:cashInHand>=0?T.bluL:T.redL,brd:cashInHand>=0?T.bluM:T.redM},
      ];
    })(),
    payreq:[
      {l:t("common.pending_approval"),v:`${pendPR} PRs`,sub:`₹${fmt(prPendAmt)} awaiting`,Icon:IcPendClk,c:T.amb,bg:T.ambL,brd:T.ambM},
      {l:t("common.approved"),v:`₹${fmt(prApprovedAmt)}`,sub:t("finance.ready_to_pay"),Icon:IcThumbUp,c:T.grn,bg:T.grnL,brd:T.grnM},
      {l:t("common.rejected"),v:`${prRejected} PRs`,sub:`₹${fmt(prRejectedAmt)} blocked`,Icon:IcOverdue,c:T.red,bg:T.redL,brd:T.redM},
      {l:t("finance.total_submitted"),v:`${payReqs.length} PRs`,sub:`₹${fmt(payReqs.reduce((s,r)=>s+r.amount,0))} total`,Icon:IcClip,c:T.slt,bg:T.sltL,brd:"#CBD5E0"},
    ],
    pending:[
      {l:t("finance.approved_pr_due"),v:`₹${fmt(pendPRTotal)}`,sub:t("finance.length_approved_ready", { length: pendPmts.filter(p=>p.type==="pr").length }),Icon:IcThumbUp,c:T.grn,bg:T.grnL,brd:T.grnM},
      {l:t("finance.bills_due"),v:`₹${fmt(pendBillDue)}`,sub:t("finance.upcoming_dues"),Icon:IcBillDue,c:T.amb,bg:T.ambL,brd:T.ambM},
      {l:t("common.overdue"),v:`₹${fmt(pendOverdue)}`,sub:t("finance.length_past_due_date", { length: pendPmts.filter(p=>p.overdue).length }),Icon:IcOverdue,c:T.red,bg:T.redL,brd:T.redM},
      {l:t("finance.total_pending"),v:`₹${fmt(pendTotal)}`,sub:t("finance.length_items", { length: pendPmts.length }),Icon:IcClock7,c:T.slt,bg:T.sltL,brd:"#CBD5E0"},
    ],
  };
  // Upar wali KPI patti company bhar ka paisa dikhati hai (kitna aaya, kitna
  // gaya, kitna lena, kitna dena) — ye vishleshan hai, rozana ka kaam nahi.
  // "Financial Reports" ke bina patti dikhti hi nahi.
  const curTiles=canSeeFinancials() ? (TILE_SETS[tab==="daybook"?"cashbook":tab]||TILE_SETS.party) : [];

  // ── Ledger helpers ──────────────────────────────────────────
  const getLedgerRows=(party)=>{
    // Priority: API ledger → API transactions filtered → hardcoded
    let txns=apiLedger[party.id]||[];
    if(txns.length===0){
      txns=[...(PARTY_TXNS[party.id]||[])];
    }

    // Signed model (mirrors backend): each row's sign decides DR (+1, they owe
    // us more) vs CR (−1, we owe them more). runBal = Σ sign·amount = the
    // backend's signed balance, so the drawer's closing matches the party card
    // and the bot exactly. Old per-party-type string/note heuristic (inverted
    // for clients, blind to settlements) is gone.
    const remapped=txns.map(t=>{
      // A staff's wallet spend (money paid out of their wallet) always reduces
      // what the staff holds / increases what we owe them → CR (−1), whatever
      // the underlying txn type is.
      const sign=(t.ledgerSign!=null) ? t.ledgerSign : (t.walletSpend ? -1 : ledgerSign(t.txnType||t.type||""));
      return {...t, ledSign:sign, dr:sign>0}; // dr kept for row tint / legacy reads
    });

    // Chronological sort — oldest first — so running balance accumulates
    // top-down like a real ledger book. Final display order is also
    // oldest-first; closing balance appears on the last row.
    // Prefer dateRaw (ISO from API) for accurate sort; fall back to
    // formatted date string and finally to insertion id.
    const sorted=[...remapped].sort((a,b)=>{
      const da=a.dateRaw?new Date(a.dateRaw).getTime():(a.date?new Date(a.date).getTime():0);
      const db=b.dateRaw?new Date(b.dateRaw).getTime():(b.date?new Date(b.date).getTime():0);
      if(da!==db) return da-db;
      const ia=a.sortId!=null?a.sortId:Number(a.id), ib=b.sortId!=null?b.sortId:Number(b.id);
      if(Number.isFinite(ia)&&Number.isFinite(ib)) return ia-ib;
      return Number.isFinite(ia)?-1:Number.isFinite(ib)?1:0;
    });
    // ── P4 #66: Fix O(n²) reduce → O(n) mutable push ───────────
    // Old: `[...acc, {...t, runBal}]` allocated a new array AND copied
    // every element on each iteration. At 1000 txns that's ~500K
    // copies just to compute running balance. New: push into a
    // pre-allocated array, return at end.
    // Seed with the SIGNED opening balance so closing = opening + Σ deltas =
    // backend live_balance. runBal>0 = party owes us; <0 = we owe them.
    let runBal = parseFloat(party.opening_balance) || 0;
    const out = new Array(sorted.length);
    for (let i = 0; i < sorted.length; i++) {
      const t = sorted[i];
      runBal += (t.ledSign||0) * t.amount;
      out[i] = { ...t, runBal };
    }
    return out;
  };
  // Download = tareekh ki range ka statement (utils/partyLedgerDownload): Excel
  // yahin banta hai, PDF server se (GET /finance/parties/:id/ledger.pdf) — dono me
  // wahi opening / rows / closing. Search / project / type ki chhanni file me nahi
  // lagti: beech se row hatane par opening + rows = closing ka jod toot jaata.
  // (Pehle CSV + browser ka print window tha — print window asli file nahi deta.)
  const downloadLedger=async(party,kind)=>{
    if(ledgerDl) return;
    setLedgerDl(kind);
    try{
      const range={from:ledgerFrom||null,to:ledgerTo||null};
      if(kind==="excel") await downloadLedgerExcel({party,rows:getLedgerRows(party).map(fromScreenRow),...range,company:companyName()});
      else await downloadLedgerPdf({party,...range});
    }catch(e){ window.alert((e&&e.message)||t("finance.ledger_dl_failed")); }
    finally{ setLedgerDl(""); }
  };

  // ── Customer Invoice PDF + Share ─────────────────────────────
  // Builds a print-ready HTML invoice in a new window. Fetches the
  // full invoice (with line items) on demand, then prints. Works for
  // both ledger rows (sourceKind=customer_invoice) and the estimate
  // module preview.
  const downloadInvoicePDF = async (invoiceId, partyName) => {
    if (!invoiceId) return;
    try {
      const res = await api.get(`/customer-estimates/invoices/${invoiceId}`);
      if (!res?.success || !res.data) {
        window.alert(t("finance.could_not_load_invoice"));
        return;
      }
      const inv = res.data;
      const items = inv.items || [];
      const today = new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"});
      const itemsHTML = items.length ? items.map((it, i) => `
        <tr>
          <td style="text-align:center;color:#6B7280">${i+1}</td>
          <td>${(it.description || it.clean_description || it.estimate_item_description || "—").toString().replace(/</g,"&lt;")}</td>
          <td style="text-align:center">${it.unit || "—"}</td>
          <td style="text-align:right;font-variant-numeric:tabular-nums">${parseFloat(it.qty||0).toLocaleString("en-IN")}</td>
          <td style="text-align:right;font-variant-numeric:tabular-nums">₹${(parseFloat(it.rate||0)||0).toLocaleString("en-IN")}</td>
          <td style="text-align:right;font-weight:600;font-variant-numeric:tabular-nums">₹${(parseFloat(it.this_invoice_amount||it.amount||0)||0).toLocaleString("en-IN")}</td>
        </tr>`).join("") : `<tr><td colspan="6" style="text-align:center;padding:20px;color:#9CA3AF">No line items</td></tr>`;
      const statusColor = inv.status==="Paid"?"#059669":inv.status==="Approved"?"#2563EB":"#D97706";
      const w = window.open("", "_blank");
      if (!w) { window.alert(t("finance.print_window_blocked_allow_pop_ups")); return; }
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"/>
        <title>Invoice ${inv.invoice_no} — ${(partyName||inv.customer_name||"")}</title>
        <style>
          body{font-family:'Segoe UI',system-ui,sans-serif;color:#111827;margin:24px;font-size:13px}
          .head{display:flex;justify-content:space-between;border-bottom:2px solid #111827;padding-bottom:14px;margin-bottom:18px}
          h1{font-size:22px;margin:0;letter-spacing:-.3px}
          .sub{font-size:12px;color:#6B7280;margin-top:4px}
          .meta{display:flex;gap:30px;margin:14px 0 18px;padding:12px 16px;background:#F8F9FB;border-radius:8px;border:1px solid #E5E7EB}
          .meta .l{font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:.3px}
          .meta .v{font-size:13px;font-weight:700;color:#111827;margin-top:2px}
          .status{display:inline-block;padding:3px 10px;border-radius:14px;font-size:11px;font-weight:700;background:${statusColor}15;color:${statusColor};border:1px solid ${statusColor}55}
          table{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px}
          th{background:#F8F9FB;color:#374151;font-weight:700;text-align:left;padding:9px 10px;border-bottom:2px solid #D1D5DB;font-size:10.5px;text-transform:uppercase;letter-spacing:.3px}
          td{padding:9px 10px;border-bottom:1px solid #F3F4F6}
          .totals{margin-top:18px;width:340px;margin-left:auto;border:1px solid #E5E7EB;border-radius:8px;overflow:hidden}
          .totals .row{display:flex;justify-content:space-between;padding:8px 14px;border-bottom:1px solid #F3F4F6;font-size:12px}
          .totals .row.net{background:#ECFDF5;border-bottom:none;font-weight:800;color:#059669;font-size:14px}
          .totals .row.ret{color:#D97706}
          .totals .row.tds{color:#DC2626}
          .footer{margin-top:30px;padding-top:14px;border-top:1px solid #E5E7EB;font-size:10px;color:#9CA3AF;text-align:center}
          @media print { body{margin:12mm} }
        </style></head><body>
          <div class="head">
            <div>
              <h1>TAX INVOICE</h1>
              <div class="sub">Invoice No: <strong>${inv.invoice_no||""}</strong> · ${inv.invoice_date||""}</div>
            </div>
            <div style="text-align:right">
              <span class="status">${inv.status||"Submitted"}</span>
              <div class="sub" style="margin-top:6px">${inv.source==='auto'?'🤖 Auto-Generated':inv.source==='manual'?'Manual':'Milestone-Based'}</div>
            </div>
          </div>
          <div class="meta">
            <div><div class="l">Bill To</div><div class="v">${(partyName||inv.customer_name||"—").toString().replace(/</g,'&lt;')}</div></div>
            ${inv.project_name?`<div><div class="l">Project</div><div class="v">${inv.project_name.toString().replace(/</g,'&lt;')}</div></div>`:""}
            <div><div class="l">Date</div><div class="v">${inv.invoice_date||""}</div></div>
          </div>
          <table>
            <tr>
              <th style="width:30px;text-align:center">#</th>
              <th>Description</th>
              <th style="width:60px;text-align:center">Unit</th>
              <th style="width:80px;text-align:right">Qty</th>
              <th style="width:100px;text-align:right">Rate</th>
              <th style="width:120px;text-align:right">Amount</th>
            </tr>
            ${itemsHTML}
          </table>
          <div class="totals">
            <div class="row"><span>Gross Amount</span><span>₹${(parseFloat(inv.gross_amount)||0).toLocaleString("en-IN")}</span></div>
            ${parseFloat(inv.retention_amt)>0?`<div class="row ret"><span>Retention (${inv.retention_pct||0}%)</span><span>− ₹${parseFloat(inv.retention_amt).toLocaleString("en-IN")}</span></div>`:""}
            ${parseFloat(inv.tds_amt)>0?`<div class="row tds"><span>TDS (${inv.tds_pct||0}%)</span><span>− ₹${parseFloat(inv.tds_amt).toLocaleString("en-IN")}</span></div>`:""}
            ${parseFloat(inv.tax_amt)>0?`<div class="row"><span>Tax (${inv.tax_pct||0}%)</span><span>+ ₹${parseFloat(inv.tax_amt).toLocaleString("en-IN")}</span></div>`:""}
            <div class="row net"><span>NET RECEIVABLE</span><span>₹${(parseFloat(inv.net_receivable)||0).toLocaleString("en-IN")}</span></div>
          </div>
          ${inv.remark?`<p style="margin-top:18px;font-size:11.5px;color:#6B7280"><strong>Note:</strong> ${inv.remark.toString().replace(/</g,'&lt;')}</p>`:""}
          <div class="footer">Generated by ${companyNameHtml()} · ${today}</div>
        </body></html>`);
      w.document.close();
      setTimeout(() => w.print(), 400);
    } catch (e) {
      window.alert("Failed to load invoice: " + (e?.message||""));
    }
  };

  // Share invoice — copies a summary to clipboard, falls back to
  // window.prompt so user can copy manually. WhatsApp link opens a
  // pre-filled chat (uses wa.me URL scheme).
  const shareInvoice = async (ledgerRow, partyName, mode) => {
    if (!ledgerRow?.refId) return;
    const amt = (ledgerRow.amount||0).toLocaleString("en-IN");
    const msg = `Invoice ${ledgerRow.invoiceNo||""}
Customer: ${partyName||""}
${ledgerRow.project?`Project: ${ledgerRow.project}\n`:""}Date: ${ledgerRow.date||""}
Net Receivable: ₹${amt}
Status: ${ledgerRow.status||"unpaid"}`;
    if (mode === "whatsapp") {
      const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(url, "_blank");
      return;
    }
    // Default: copy to clipboard
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(msg).then(
        () => window.alert(t("finance.invoice_details_copied_to_clipboard")),
        async () => await window.promptAsync(t("finance.copy_invoice_details"), msg)
      );
    } else {
      await window.promptAsync(t("finance.copy_invoice_details"), msg);
    }
  };

  // ── Transaction CSV/PDF ──────────────────────────────────────
  const dlTxnCSV=async()=>{
    const txnFiltered=await fetchTxnFilteredAll();
    downloadCSV("Transactions.csv",[
      ["Company — Transactions"],["Date","Party","Note","Project","Type","Account","Amount","DR/CR","Status"],
      ...txnFiltered.map(t=>[t.date,t.party,t.sub,t.project,t.type,t.account,t.amount,t.dr?"DR":"CR",t.status]),
      [],[,"IN",tIn,,"OUT",tOut,,"NET",tIn-tOut],
    ]);
  };
  const dlTxnPDF=async()=>{
    const txnFiltered=await fetchTxnFilteredAll();
    const rowsHTML=txnFiltered.map(t=>`<tr><td>${t.date}</td><td><strong>${t.party}</strong><br/><span style="font-size:10px;color:#6B7280">${t.sub}</span></td><td>${t.project}</td><td><span style="font-size:10px;padding:2px 7px;border-radius:20px;background:#F1F5F9;color:#64748B">${t.type}</span></td><td>${t.account}</td><td style="font-weight:700;color:${t.dr?"#DC2626":"#059669"}">${t.dr?"−":"+"} ₹${fmtN(t.amount)}</td><td><span style="font-size:10px;padding:1px 6px;border-radius:20px;background:${t.status==="paid"?"#ECFDF5":t.status==="unbilled"?"#F5F3FF":"#FEF2F2"};color:${t.status==="paid"?"#059669":t.status==="unbilled"?"#7C3AED":"#DC2626"}">${t.status}</span></td></tr>`).join("");
    printHTML("Transactions — Company",`<h2>Transactions — Company</h2><p>${txnFiltered.length} entries &nbsp;|&nbsp; IN: ₹${fmtN(tIn)} &nbsp;|&nbsp; OUT: ₹${fmtN(tOut)} &nbsp;|&nbsp; NET: ${fmtS(tIn-tOut)}</p><table><tr><th>Date</th><th>Party / Note</th><th>Project</th><th>Type</th><th>Account</th><th>Amount</th><th>Status</th></tr>${rowsHTML}</table><p class="footer">Generated by Company</p>`);
  };

  // ── Payment Requests CSV/PDF ──────────────────────────────────
  const dlPRcsv=()=>{
    downloadCSV("Payment_Requests.csv",[
      ["Company — Payment Requests"],["PR No.","Date","Party","Project","Amount","Status","Requested By"],
      ...payReqs.map(r=>[r.no,r.date,r.party,r.project,r.amount,r.statusLabel,r.by]),
    ]);
  };
  const dlPRpdf=()=>{
    const rowsHTML=payReqs.map(r=>`<tr><td><strong>${r.no}</strong></td><td>${r.date}</td><td>${r.party}</td><td>${r.project}</td><td style="font-weight:700">₹${fmtN(r.amount)}</td><td><span style="font-size:10px;padding:2px 7px;border-radius:20px;background:${r.status==="approved"?"#ECFDF5":r.status==="paid"?"#EFF6FF":r.status==="rejected"?"#FEF2F2":r.status==="cancelled"?"#F1F5F9":"#FFFBEB"};color:${r.status==="approved"?"#059669":r.status==="paid"?"#2563EB":r.status==="rejected"?"#DC2626":r.status==="cancelled"?"#64748B":"#D97706"}">${r.statusLabel}</span></td><td>${r.by}</td></tr>`).join("");
    printHTML("Payment Requests — Company",`<h2>Payment Requests — Company</h2><p>Total ${payReqs.length} requests</p><table><tr><th>PR No.</th><th>Date</th><th>Party</th><th>Project</th><th>Amount</th><th>Status</th><th>Requested By</th></tr>${rowsHTML}</table><p class="footer">Generated by Company</p>`);
  };

  // ── Pending Payments CSV/PDF ──────────────────────────────────
  const dlPendCSV=()=>{
    downloadCSV("Pending_Payments.csv",[
      ["Company — Pending Payments"],["Ref No.","Type","Party","Project","Amount","Due Date","Overdue"],
      ...pendPmts.map(p=>[p.no,p.type==="pr"?"Approved PR":"Bill Due",p.party,p.project,p.amount,p.date,p.overdue?"YES":"NO"]),
      [],[,"","","TOTAL",pendTotal,"",""],
    ]);
  };
  const dlPendPDF=()=>{
    const rowsHTML=pendPmts.map(p=>`<tr style="${p.overdue?"background:#FEF2F2":""}"><td>${p.no}</td><td><span style="font-size:10px;padding:2px 7px;border-radius:20px;background:${p.type==="pr"?"#ECFDF5":"#FFFBEB"};color:${p.type==="pr"?"#059669":"#D97706"}">${p.type==="pr"?"Approved PR":"Bill Due"}</span></td><td><strong>${p.party}</strong></td><td>${p.project}</td><td style="font-weight:700;color:${p.overdue?"#DC2626":"#111827"}">₹${fmtN(p.amount)}</td><td style="color:${p.overdue?"#DC2626":"#374151"}">${p.date}${p.overdue?" <strong style='color:#DC2626'>OVERDUE</strong>":""}</td></tr>`).join("");
    printHTML("Pending Payments — Company",`<h2>Pending Payments — Company</h2><p>${pendPmts.length} items &nbsp;|&nbsp; Total: ₹${fmtN(pendTotal)} &nbsp;|&nbsp; Overdue: ₹${fmtN(pendOverdue)}</p><table><tr><th>Ref No.</th><th>Type</th><th>Party</th><th>Project</th><th>Amount</th><th>Due Date</th></tr>${rowsHTML}<tr><td colspan="4" style="text-align:right;font-weight:700">TOTAL</td><td style="font-weight:800;color:#2563EB">₹${fmtN(pendTotal)}</td><td></td></tr></table><p class="footer">Generated by Company</p>`);
  };

  const APPROVER_NAME=localStorage.getItem("gb_user_name")||"Admin"; // logged-in admin
  const approveReq=async(id,opts={})=>{
    const req=payReqs.find(r=>r.id===id);
    // FIN-09: "Modify Payment Before Approving" ki badli rakam + reason/note bhi
    // isi asli API se jaate hain (opts). Pehle us panel ka "Approve ₹X" sirf
    // screen ki state badalta tha — refresh par request phir Pending, purani rakam.
    const amt=opts.amount!=null?Number(opts.amount):(req?.amount||0);
    const orig=req?(req.originalAmt??req.amount):amt;
    // Optimistic update — pendPmts derives from payReqs automatically
    setPayReqs(prev=>prev.map(r=>r.id===id?{...r,status:"approved",statusLabel:prStatusLabel("approved"),amount:amt,originalAmt:amt!==orig?orig:undefined,modified:amt!==orig,approvedBy:APPROVER_NAME,approvedDate:new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"})}:r));
    try{
      const res=await api.put(`/finance/payment-requests/${id}/approve`,{
        approved_amount:amt,
        approved_by:APPROVER_NAME,
        status:"approved",
        ...(opts.remarks?{remarks:opts.remarks}:{}),
      });
      // Server ne mana kiya (permission / engine) to chupchaap "Approved" na dikhe
      if(!res?.success) window.alert(res?.message||t("finance.pr_approve_failed"));
      // Refresh from server — multi-level me request abhi Pending hi reh sakti hai
      await Promise.allSettled([refreshPayReqs(),refreshPendPmts()]);
      return !!res?.success;
    }catch(e){console.error("Approve PR error:",e);await refreshPayReqs();return false;}
  };
  const rejectReq=async(id)=>{
    // Optimistic update
    setPayReqs(prev=>prev.map(r=>r.id===id?{...r,status:"rejected",statusLabel:prStatusLabel("rejected")}:r));
    try{
      const res=await api.put(`/finance/payment-requests/${id}/approve`,{
        approved_amount:0,
        status:"rejected",
      });
      if(!res?.success) window.alert(res?.message||t("finance.pr_reject_failed"));
      await refreshPayReqs();
    }catch(e){console.error("Reject PR error:",e);}
  };

  // NOTE: "Wallet Approvals" tab moved to the central Pending Approvals drawer
  // (Finance column). Wallet approvals are no longer a Finance sub-tab.
  // Tabs grouped into 3 logical sections (+ Equipment as its own group):
  //  A Ledgers & Cash · B Payments · C Materials · Equipment
  const TAB_GROUPS=[
    {key:"ledgers",label:t("finance.ledgers_cash"),tabs:[
      {id:"party",l:t("finance.party_ledger")},
      {id:"transaction",l:t("finance.fin_activity")},
      {id:"accounts",l:t("acctledger.tab")},
      {id:"cashbook",l:t("finance.cash_book")},
      {id:"daybook",l:t("finance.day_book")},
    ]},
    {key:"payments",label:t("common.payments"),tabs:[
      {id:"payreq",l:`Payment Requests${pendPR>0?` (${pendPR})`:""}`},
      {id:"pending",l:t("finance.pending_payments")},
      // Thekedar ka naap se bill (Billing v2, 2 Nov 2026) — Finance review karke RA Draft banata hai
      ...((can("Subcon","view")||can("Finance","view"))?[{id:"subcon_measure",l:t("stage_billing.queue_tab")}]:[]),
    ]},
    {key:"materials",label:t("common.materials"),tabs:[
      {id:"unbilled_grn",l:t("finance.unbilled_grn")},
      {id:"billed_mat",l:t("finance.billed_material")},
      {id:"subcon_mat",l:t("custody.fin_tab")},
    ]},
    {key:"equipment",label:t("common.equipment"),tabs:[
      {id:"equipment_review",l:`Equipment Review${equipReviewCount>0?` (${equipReviewCount})`:""}`},
    ]},
  ];
  const TABS=TAB_GROUPS.flatMap(g=>g.tabs);
  // Which group is currently open (derived from the active tab)
  const activeGroup=TAB_GROUPS.find(g=>g.tabs.some(t=>t.id===tab))||TAB_GROUPS[0];
  // Measure the active group's button and slide the white indicator to it.
  // useLayoutEffect → positions before paint (no flicker). Re-runs on group
  // change; a resize listener keeps it aligned when the bar reflows.
  const measureGrp=()=>{
    const bar=groupBarRef.current; if(!bar) return;
    const el=bar.querySelector(`[data-grp="${activeGroup.key}"]`);
    if(el) setGrpInd({left:el.offsetLeft,width:el.offsetWidth});
  };
  useLayoutEffect(measureGrp,[activeGroup.key]);
  useEffect(()=>{
    window.addEventListener("resize",measureGrp);
    return()=>window.removeEventListener("resize",measureGrp);
  },[activeGroup.key]);

  return(
    <div style={{background:T.bg,height:"100%",display:"flex",flexDirection:"column",fontFamily:"'Segoe UI',system-ui,sans-serif"}}>

      {/* ── Thin summary strip (replaced the space-hungry KPI tiles) ── */}
      <div style={{padding:"10px 18px 4px",flexShrink:0,display:"flex",gap:24,alignItems:"baseline",flexWrap:"wrap"}}>
        {curTiles.map((s,i)=>(
          <span key={i} style={{display:"inline-flex",alignItems:"baseline",gap:7}}>
            <span style={{fontSize:10,color:T.t4,fontWeight:500,textTransform:"uppercase",letterSpacing:".4px"}}>{s.l}</span>
            <span style={{fontSize:15,fontWeight:600,color:s.c||T.t1,fontVariantNumeric:"tabular-nums"}}>{s.v}</span>
          </span>
        ))}
      </div>

      {/* ── Tab bar — 2-level: group toggle + sub-tabs ── */}
      <div style={{margin:"8px 18px 0",flexShrink:0}}>
        {/* Level 1: group toggle (segmented) + right-side actions */}
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div ref={groupBarRef} style={{background:"#F1F5F9",borderRadius:10,padding:"4px",display:"flex",gap:3,flex:1,overflowX:"auto",position:"relative"}}>
            {/* Sliding white indicator — glides under the active group */}
            <div style={{position:"absolute",top:4,left:grpInd.left,width:grpInd.width,height:"calc(100% - 8px)",background:"#FFFFFF",borderRadius:7,boxShadow:"0 2px 6px rgba(0,0,0,0.10)",transition:"left .3s cubic-bezier(.4,0,.2,1), width .3s cubic-bezier(.4,0,.2,1)",zIndex:0,pointerEvents:"none",willChange:"left,width"}}/>
            {TAB_GROUPS.map(g=>{
              const on=activeGroup.key===g.key;
              return(
                <button key={g.key} data-grp={g.key} onClick={()=>setTab(g.tabs[0].id)}
                  style={{position:"relative",zIndex:1,padding:"8px 18px",border:"none",background:"none",fontSize:12.5,fontWeight:on?700:500,color:on?"#0F172A":"#64748B",cursor:"pointer",borderRadius:7,transition:"color .2s",whiteSpace:"nowrap"}}>
                  {g.label}
                </button>
              );
            })}
          </div>
          <div style={{display:"flex",gap:6,padding:"2px 0",alignItems:"center",flexShrink:0}}>
            {/* Company ke kharche — staff ka paisa, har mahine ke kharche, head-wise: ek ghar */}
            <button onClick={()=>setShowKharcha(true)} title={t("ckh.btn_tip")}
              style={{display:"flex",alignItems:"center",gap:5,padding:"6px 11px",borderRadius:6,border:"1px solid #CBD5E1",background:"#FFFFFF",fontSize:11,color:"#475569",cursor:"pointer",fontFamily:"inherit",fontWeight:500}}>
              {t("ckh.btn")}
              {expPending>0&&<span style={{fontSize:10,fontWeight:700,color:"#fff",background:T.red,borderRadius:9,padding:"0 6px",lineHeight:"16px"}}>{expPending}</span>}
            </button>
            {/* Mera wallet — PC se wallet kharch. Refresh upar header me pehle se hai. */}
            {canEntry("Finance")&&(
              <button onClick={()=>setShowWallet(true)} title={t("wallet_web.btn_tip")}
                style={{display:"flex",alignItems:"center",gap:5,padding:"6px 11px",borderRadius:6,
                  border:"1px solid #CBD5E1",background:"#FFFFFF",
                  fontSize:11,color:"#475569",cursor:"pointer",fontFamily:"inherit",fontWeight:500}}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 12V8H6a2 2 0 010-4h12v4M4 6v12a2 2 0 002 2h14v-4M18 12a2 2 0 000 4h4v-4z"/>
                </svg>
                {t("wallet_web.tab")}
              </button>
            )}
            {/* Accounts dropdown */}
            <div style={{position:"relative"}}>
              <button onClick={()=>setShowAccPanel(!showAccPanel)} style={{display:"flex",alignItems:"center",gap:5,padding:"6px 11px",borderRadius:6,border:`1px solid ${showAccPanel?"#1E40AF":"#CBD5E1"}`,background:"#FFFFFF",fontSize:11.5,fontWeight:600,color:"#475569",cursor:"pointer"}}>
                <IcBank size={13} color="currentColor"/> {t("finance.accounts")} <IcDown size={10} color="currentColor"/>
                {(settleReqs.length+cashDeps.length)>0&&<span title={t("finance.wallet_requests_n",{n:settleReqs.length+cashDeps.length})} style={{minWidth:15,height:15,padding:"0 4px",boxSizing:"border-box",borderRadius:8,background:T.red,color:"white",fontSize:9,fontWeight:800,display:"inline-flex",alignItems:"center",justifyContent:"center"}}>{settleReqs.length+cashDeps.length}</span>}
              </button>
              {showAccPanel&&(<>
                <div onClick={()=>setShowAccPanel(false)} style={{position:"fixed",inset:0,zIndex:140}}/>
                <div style={{position:"absolute",right:0,top:"calc(100% + 6px)",background:T.surface,borderRadius:10,boxShadow:"0 8px 28px rgba(0,0,0,0.18)",border:`1px solid ${T.b1}`,zIndex:150,width:320,overflow:"hidden"}}>
                  <div style={{display:"flex",borderBottom:`1px solid ${T.b1}`,background:T.surfaceB}}>
                    {[{id:"accounts",l:t("finance.company_accounts")},{id:"wallets",l:t("finance.staff_wallets"),n:settleReqs.length+cashDeps.length}].map(t=>(
                      <button key={t.id} onClick={()=>setAccTab(t.id)} style={{flex:1,padding:"9px 8px",border:"none",background:"none",color:accTab===t.id?T.blu:T.t3,fontSize:11.5,fontWeight:accTab===t.id?700:400,cursor:"pointer",borderBottom:accTab===t.id?`2px solid ${T.blu}`:"2px solid transparent"}}>{t.l}{t.n>0&&<span style={{marginLeft:5,padding:"0 5px",borderRadius:8,background:T.red,color:"white",fontSize:9,fontWeight:800}}>{t.n}</span>}</button>
                    ))}
                  </div>
                  <div style={{padding:"8px 10px"}}>
                    {accTab==="accounts"?(
                      <>
                        {["admin","super_admin"].includes(currentUser()?.role)&&(
                          <button onClick={()=>{setShowAccPanel(false);setShowAcctAccess(true);}}
                            style={{width:"100%",display:"flex",alignItems:"center",gap:7,padding:"7px 10px",marginBottom:6,borderRadius:7,border:`1px dashed ${T.bluM}`,background:T.bluL,color:T.blu,fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                            <IcBank size={13} color="currentColor"/> {accessBtnLabel()}
                          </button>
                        )}
                        {/* Udhaar register — diya udhaar + har mahine ka byaaj (21 Oct 2026) */}
                        {cFinCreate&&(
                          <button onClick={()=>{setShowAccPanel(false);setShowLoans(true);}}
                            style={{width:"100%",display:"flex",alignItems:"center",gap:7,padding:"7px 10px",marginBottom:6,borderRadius:7,border:`1px dashed ${T.grnM}`,background:T.grnL,color:T.grn,fontSize:11.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                            <IcBank size={13} color="currentColor"/> {t("loan.btn")}
                          </button>
                        )}
                        {activeAccounts.map(a=>(
                          <div key={a.id} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 10px",borderRadius:7,marginBottom:3,background:T.surfaceB,border:`1px solid ${T.b1}`,borderLeft:`3px solid ${a.color}`}}>
                            <IcBank size={14} color={a.color}/>
                            <div style={{flex:1}}><div style={{fontSize:12,fontWeight:600,color:T.t1}}>{a.name}</div><div style={{fontSize:10,color:T.t4}}>{a.no||t("common.cash")}</div></div>
                            <div style={{fontSize:12.5,fontWeight:700,color:a.balance<0?T.red:T.grn}}>{fmtS(a.balance)}</div>
                          </div>
                        ))}
                        <div style={{height:1,background:T.b1,margin:"6px 0"}}/>
                        <div style={{display:"flex",justifyContent:"space-between",padding:"5px 10px 3px"}}><span style={{fontSize:10.5,color:T.t4}}>{t("finance.bank_cash_total")}</span><span style={{fontSize:12,fontWeight:700,color:totalBal<0?T.red:T.blu}}>{fmtS(totalBal)}</span></div>
                        <div style={{display:"flex",alignItems:"center",gap:8,padding:"7px 10px",borderRadius:7,marginTop:3,background:T.grnL,border:`1px solid ${T.grnM}`,borderLeft:`3px solid ${T.grn}`}}>
                          <IcWallet size={14} color={T.grn}/>
                          <div style={{flex:1}}><div style={{fontSize:11.5,fontWeight:600,color:T.grn}}>{t("finance.total_staff_wallets")}</div><div style={{fontSize:10,color:T.t4}}>{walletList.length} members</div></div>
                          {/* WAL-10: minus wala jod = staff ne apna paisa lagaya, company ko dena hai — sign mat khao */}
                          <div style={{textAlign:"right"}}><div style={{fontSize:12.5,fontWeight:700,color:totalWalletBal<0?T.red:T.grn}}>{fmtS(totalWalletBal)}</div>{totalWalletBal<0&&<div style={{fontSize:9,fontWeight:600,color:T.red}}>{t("finance.staff_wallet_company_owes")}</div>}</div>
                        </div>
                        <div style={{display:"flex",justifyContent:"space-between",padding:"7px 10px 2px",borderTop:`1px solid ${T.b1}`,marginTop:5}}><span style={{fontSize:11,fontWeight:700,color:T.t1}}>{t("common.grand_total")}</span><span style={{fontSize:12.5,fontWeight:800,color:(totalBal+totalWalletBal)<0?T.red:T.blu}}>{fmtS(totalBal+totalWalletBal)}</span></div>
                      </>
                    ):(
                      <>
                      {cashDeps.length>0&&<div style={{marginBottom:8,padding:"7px 9px",borderRadius:7,background:T.bluL,border:`1px solid ${T.bluM}`}}>
                        <div style={{fontSize:10,fontWeight:800,color:T.blu,textTransform:"uppercase",letterSpacing:.4,marginBottom:3}}>{t("finance.cash_dep_title_n",{n:cashDeps.length})}</div>
                        {cashDeps.map(d=>(
                          <div key={d.id} style={{padding:"6px 0 2px",borderTop:`1px solid ${T.bluM}`}}>
                            <div style={{display:"flex",justifyContent:"space-between",gap:6}}>
                              <span style={{fontSize:11.5,fontWeight:700,color:T.t1}}>{d.staff_name}</span>
                              <span style={{fontSize:12,fontWeight:800,color:T.t1}}>₹{fmtN(d.amount)}</span>
                            </div>
                            <div style={{fontSize:10,color:T.t3,marginTop:1}}>{t("finance.cash_dep_on",{date:String(d.move_date||"").split("-").reverse().join("/")})}{d.note?" · "+d.note:""}{d.photo_url&&<> · <a href={d.photo_url} target="_blank" rel="noreferrer" style={{color:T.blu,fontWeight:600}}>{t("finance.cash_dep_slip")}</a></>}</div>
                            <select value={String(cashDepAcct[d.id]||d.account_id||"")} onChange={e=>setCashDepAcct(s=>({...s,[d.id]:e.target.value}))}
                              style={{width:"100%",marginTop:5,padding:"4px 6px",fontSize:11,borderRadius:6,border:`1px solid ${T.b1}`,background:T.surface,color:T.t1}}>
                              {(apiAccounts||[]).map(a=><option key={a.id} value={String(a.id)}>{a.name}</option>)}
                            </select>
                            <div style={{display:"flex",gap:6,marginTop:5,justifyContent:"flex-end"}}>
                              <button disabled={cashDepBusy===d.id} onClick={()=>rejectCashDep(d)}
                                style={{fontSize:10,fontWeight:700,color:T.red,background:T.surface,border:`1px solid ${T.redM}`,borderRadius:6,padding:"3px 10px",cursor:"pointer"}}>{t("finance.cash_dep_not_received")}</button>
                              <button disabled={cashDepBusy===d.id} onClick={()=>confirmCashDep(d)}
                                style={{fontSize:10,fontWeight:700,color:"white",background:T.grn,border:"none",borderRadius:6,padding:"3px 10px",cursor:"pointer"}}>{t("finance.cash_dep_received")}</button>
                            </div>
                          </div>
                        ))}
                      </div>}
                      {settleReqs.length>0&&<div style={{marginBottom:8,padding:"7px 9px",borderRadius:7,background:T.ambL,border:`1px solid ${T.ambM}`}}>
                        <div style={{fontSize:10,fontWeight:800,color:T.amb,textTransform:"uppercase",letterSpacing:.4,marginBottom:3}}>{t("finance.salary_settle_requests_n",{n:settleReqs.length})}</div>
                        {settleReqs.map(r=>(
                          <div key={r.id} style={{padding:"6px 0 2px",borderTop:`1px solid ${T.ambM}`}}>
                            <div style={{display:"flex",justifyContent:"space-between",gap:6}}>
                              <span style={{fontSize:11.5,fontWeight:700,color:T.t1}}>{r.staff_name}</span>
                              <span style={{fontSize:12,fontWeight:800,color:T.t1}}>₹{fmtN(r.amount)}</span>
                            </div>
                            <div style={{fontSize:10,color:T.t3,marginTop:1}}>{t("finance.settle_req_wallet_due",{wallet:fmtS(r.wallet_available),due:fmtS(r.salary_due)})}</div>
                            {r.note&&<div style={{fontSize:10,color:T.t4,marginTop:1}}>{r.note}</div>}
                            {!r.can_confirm&&<div style={{fontSize:9.5,fontWeight:600,color:T.red,marginTop:2}}>{t("finance.settle_req_cannot_confirm")}</div>}
                            <div style={{display:"flex",gap:6,marginTop:5,justifyContent:"flex-end"}}>
                              <button disabled={settleReqBusy===r.id} onClick={()=>rejectSettleReq(r)}
                                style={{fontSize:10,fontWeight:700,color:T.red,background:T.surface,border:`1px solid ${T.redM}`,borderRadius:6,padding:"3px 10px",cursor:"pointer"}}>{t("common.reject")}</button>
                              <button disabled={settleReqBusy===r.id||!r.can_confirm} onClick={()=>confirmSettleReq(r)}
                                style={{fontSize:10,fontWeight:700,color:"white",background:r.can_confirm?T.grn:T.t4,border:"none",borderRadius:6,padding:"3px 10px",cursor:r.can_confirm?"pointer":"not-allowed"}}>{t("common.confirm")}</button>
                            </div>
                          </div>
                        ))}
                      </div>}
                      {walletList.length===0&&<div style={{padding:"14px 8px",textAlign:"center",fontSize:11,color:T.t4}}>{t("finance.koi_staff_wallet_nahi")}</div>}
                      {walletList.map(w=>{const pct=w.limit>0?Math.max(0,Math.min(100,Math.round(w.balance/w.limit*100))):0;const due=Number(salaryDues[w.id])||0;return(
                        <div key={w.id} style={{padding:"8px 10px",borderRadius:7,marginBottom:4,background:T.surfaceB,border:`1px solid ${T.b1}`}}>
                          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:5}}>
                            <div style={{width:26,height:26,borderRadius:"50%",background:w.color+"22",border:`1px solid ${w.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:9.5,fontWeight:700,color:w.color,flexShrink:0}}>{w.initials}</div>
                            <div style={{flex:1}}><div style={{fontSize:11.5,fontWeight:600,color:T.t1}}>{w.name}</div><div style={{fontSize:10,color:T.t4}}>{w.pending>0?t("finance.rs_amt_pending",{amt:fmtN(w.pending)}):t("finance.staff_label")}</div>{!w.canTopup&&<div style={{fontSize:9,fontWeight:600,color:T.amb}}>{t("finance.wallet_state_"+w.userState)}</div>}</div>
                            {/* WAL-10: minus balance = staff ne apne paise se kharcha kiya, company ko dena hai.
                                Pehle fmtN (Math.abs) se −₹3,69,237 bhi "₹3,69,237" dikhta tha — jaise paisa staff ke paas ho. */}
                            <div style={{textAlign:"right"}}><div style={{fontSize:12,fontWeight:700,color:w.balance<0?T.red:T.t1}}>{fmtS(w.balance)}</div>{w.balance<0&&<div style={{fontSize:9,fontWeight:600,color:T.red}}>{t("finance.staff_wallet_company_owes")}</div>}<div style={{fontSize:9,color:T.t4}}>{w.limit>0?`/ ₹${fmtN(w.limit)}`:t("finance.no_limit")}</div></div>
                          </div>
                          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:w.limit>0?5:0}}>
                            {due>0&&<span style={{fontSize:9.5,fontWeight:700,color:T.red,background:T.redL,border:`1px solid ${T.redM}`,padding:"2px 7px",borderRadius:10}}>{t("finance.salary_due_fmtn", { fmtN: fmtN(due) })}</span>}
                            {w.cash>0&&<span title={t("finance.cash_held_tip")} style={{fontSize:9.5,fontWeight:700,color:T.amb,background:T.ambL,border:`1px solid ${T.ambM}`,padding:"2px 7px",borderRadius:10}}>{t("finance.cash_held_chip",{amt:fmtN(w.cash)})}</span>}
                            <button onClick={()=>{setShowAccPanel(false);setSendStaff({...w,salaryDue:due});}}
                              style={{marginLeft:"auto",fontSize:10,fontWeight:700,color:T.blu,background:T.bluL,border:`1px solid ${T.bluM}`,borderRadius:6,padding:"3px 10px",cursor:"pointer"}}>{t("finance.send")}</button>
                          </div>
                          {w.limit>0&&<>
                          <div style={{height:3,background:T.b1,borderRadius:2,overflow:"hidden"}}><div style={{height:"100%",width:`${pct}%`,background:pct>80?T.red:pct>50?T.amb:T.grn,borderRadius:2}}/></div>
                          <div style={{fontSize:9,color:pct>80?T.red:T.t4,marginTop:2}}>{t("finance.pct_used", { pct })}</div>
                          </>}
                        </div>
                      );})}
                      </>
                    )}
                  </div>
                </div>
              </>)}
            </div>
            {sendStaff&&<StaffPayModal staff={{id:sendStaff.id,name:sendStaff.name,canTopup:sendStaff.canTopup}} accounts={apiAccounts} onClose={()=>setSendStaff(null)} onDone={()=>{setSendStaff(null);loadWallets();refreshAccounts();refreshTxns();}}/>}
            {/* Create Transaction dropdown — Finance CREATE */}
            {cFinCreate&&<div style={{position:"relative"}}>
              <button onClick={()=>setShowCreateTxn(!showCreateTxn)} style={{display:"flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:6,background:T.blu,color:"white",fontSize:11.5,fontWeight:700,border:"none",cursor:"pointer"}}>
                <IcAdd size={13} color="white"/> {t("finance.create_transaction")} <IcDown size={10} color="white"/>
              </button>
              {showCreateTxn&&(<>
                <div onClick={()=>setShowCreateTxn(false)} style={{position:"fixed",inset:0,zIndex:140}}/>
                <div style={{position:"absolute",right:0,top:"calc(100% + 6px)",background:T.surface,borderRadius:10,boxShadow:"0 8px 28px rgba(0,0,0,0.18)",border:`1px solid ${T.b1}`,zIndex:150,width:260,overflow:"hidden"}}>
                  {[
                    {section:"Cash & Bank",items:[
                      {l:t("common.payment_received"),sub:t("finance.client_payment_in"),Icon:IcRecv,c:T.grn,bg:T.grnL},
                      {l:t("common.payment_made"),sub:t("finance.pay_vendor_labour"),Icon:IcSend,c:T.red,bg:T.redL},
                      {l:t("common.bank_transfer"),sub:t("finance.account_to_account"),Icon:IcBank,c:T.blu,bg:T.bluL},
                      {l:t("finance.petty_cash_expense"),sub:t("finance.site_misc_expense"),Icon:IcWallet,c:T.amb,bg:T.ambL},
                      {l:t("cexp.menu"),sub:t("cexp.menu_sub"),Icon:IcBillDue,c:T.ind,bg:T.indL,cexp:true},
                    ]},
                    {section:"Billing & Purchases",items:[
                      {l:t("common.material_purchase_bill"),sub:t("finance.record_supplier_bill"),Icon:IcBillDue,c:T.blu,bg:T.bluL},
                      {l:t("common.sales_invoice"),sub:t("finance.raise_client_invoice"),Icon:IcFileInv,c:T.grn,bg:T.grnL},
                      {l:t("common.sub_con_bill"),sub:t("finance.labour_subcon_work"),Icon:IcTeam,c:T.slt,bg:T.sltL},
                      {l:t("finance.advance_payment"),sub:t("finance.advance_to_party"),Icon:IcArrow,c:T.pur,bg:T.purL},
                    ]},
                    {section:"Adjustments",items:[
                      {l:t("pch.menu"),sub:t("pch.menu_sub"),Icon:IcFileInv,c:T.grn,bg:T.grnL,pcharge:true},
                      {l:t("finance.credit_note"),sub:t("finance.party_balance_adjust"),Icon:IcCopy,c:T.pur,bg:T.purL},
                      {l:t("finance.party_to_party_settlement"),sub:t("finance.ek_party_ka_paisa_doosri_ko"),Icon:IcArrow,c:T.ind,bg:T.indL,p2p:true},
                    ]},
                  ].map((grp,gi)=>(
                    <div key={gi}>
                      <div style={{padding:"7px 12px 3px",background:T.surfaceB,borderTop:gi>0?`1px solid ${T.b1}`:"none"}}>
                        <span style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.7px"}}>{grp.section}</span>
                      </div>
                      {grp.items.map((item,ii)=>{const ItemIcon=item.Icon;return(
                        <button key={ii}
                          onClick={()=>{setShowCreateTxn(false); item.p2p?setShowP2P(true):item.cexp?setShowCExp(true):item.pcharge?setShowPCharge(true):openTxn(item.l);}}
                          style={{width:"100%",display:"flex",alignItems:"center",gap:9,padding:"7px 12px",border:"none",background:"none",cursor:"pointer",textAlign:"left"}}
                          onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB}
                          onMouseLeave={e=>e.currentTarget.style.background="none"}>
                          <div style={{width:28,height:28,borderRadius:7,background:item.bg,border:`1px solid ${item.c}22`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                            <ItemIcon size={13} color={item.c}/>
                          </div>
                          <div><div style={{fontSize:12,fontWeight:600,color:T.t1}}>{item.l}</div><div style={{fontSize:10,color:T.t4}}>{item.sub}</div></div>
                        </button>
                      );})}
                    </div>
                  ))}
                </div>
              </>)}
            </div>}
          </div>
        </div>
        {/* Level 2: sub-tabs of the active group — segmented switch (matches the group toggle) */}
        <div key={activeGroup.key} style={{display:"inline-flex",background:T.surfaceB,borderRadius:8,padding:3,gap:2,marginTop:8,border:`1px solid ${T.b1}`,animation:"fadeSlideIn .26s ease"}}>
          {activeGroup.tabs.map(t=>{
            const on=tab===t.id;
            return(
              <button key={t.id} onClick={()=>setTab(t.id)}
                style={{padding:"6px 15px",borderRadius:6,border:`1px solid ${on?T.b1:"transparent"}`,background:on?T.surface:"none",color:on?T.t1:T.t3,fontSize:12.5,fontWeight:on?700:500,cursor:"pointer",transition:"all .15s",whiteSpace:"nowrap",boxShadow:on?"0 1px 3px rgba(0,0,0,0.06)":"none"}}>
                {t.l}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Filter Bar ── */}
      {(()=>{
        const FILTER_CONFIGS={
          // 'party' removed — its type filter now lives as a compact dropdown
          // inside the Parties panel header (cleaner, frees a full row).
          transaction:{
            // "Wallet Payment" / "Wallet Top-up" chips removed — the wallets
            // route inserts as type='party_payment' or 'site_expense', so no
            // row in DB ever had type='wallet_payment'/'wallet_topup'. Those
            // chips always returned zero rows. To distinguish wallet-origin
            // spends from regular ones, filter on paid_via_staff_id NOT NULL
            // (future enhancement — needs that column on apiTransactions).
            chips:["All","Payment In","Payment Out","Material","Site Expense","Sub-Con","Party Payment","Unpaid"],
            active:chipTxn, set:setChipTxn,
            colors:{"Payment In":{c:T.grn,bg:T.grnL},"Payment Out":{c:T.red,bg:T.redL},"Material":{c:T.blu,bg:T.bluL},"Site Expense":{c:T.amb,bg:T.ambL},"Sub-Con":{c:T.slt,bg:T.sltL},"Party Payment":{c:T.pur,bg:T.purL},"Unpaid":{c:T.red,bg:T.redL}},
          },
          payreq:{
            chips:["All","Pending","Approved","Rejected"],
            active:chipPR, set:setChipPR,
            colors:{"Pending":{c:T.amb,bg:T.ambL},"Approved":{c:T.grn,bg:T.grnL},"Rejected":{c:T.red,bg:T.redL}},
          },
          pending:{
            chips:["All","Overdue","Due in 7d","Due in 15d","Due in 30d"],
            active:chipPend, set:setChipPend,
            colors:{"Overdue":{c:T.red,bg:T.redL},"Due in 7d":{c:T.red,bg:T.redL},"Due in 15d":{c:T.amb,bg:T.ambL},"Due in 30d":{c:T.grn,bg:T.grnL}},
          },
        };
        // transaction (Fin Activity): chips now render INSIDE its own toolbar as
        // Row 1 (same one-card layout as Cash Book / Day Book) so switching
        // between these sub-tabs doesn't shift the table position.
        const cfg=tab==="transaction"?null:FILTER_CONFIGS[tab];
        if(!cfg) return null;
        return(
          <div style={{margin:"0 18px 8px",padding:"7px 12px",background:T.surface,borderRadius:"0 0 8px 8px",border:`1px solid ${T.b1}`,borderTop:"none",display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",flexShrink:0}}>
            <span style={{fontSize:10.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.6px",marginRight:4}}>{t("finance.filter")}</span>
            {cfg.chips.map(chip=>{
              const isActive=cfg.active===chip;
              const col=cfg.colors[chip]||{c:T.slt,bg:T.sltL};
              return(
                <button key={chip} onClick={()=>{cfg.set(chip);}}
                  style={{
                    padding:"4px 12px",borderRadius:20,border:`1.5px solid ${isActive?col.c:T.b1}`,
                    background:isActive?col.bg:T.surfaceB,
                    color:isActive?col.c:T.t3,
                    fontSize:11.5,fontWeight:isActive?700:500,cursor:"pointer",
                    transition:"all 0.15s",fontFamily:"inherit",
                    boxShadow:isActive?`0 1px 4px ${col.c}33`:"none",
                  }}
                  onMouseEnter={e=>{if(!isActive){e.currentTarget.style.borderColor=col.c;e.currentTarget.style.color=col.c;e.currentTarget.style.background=col.bg+"88";}}}
                  onMouseLeave={e=>{if(!isActive){e.currentTarget.style.borderColor=T.b1;e.currentTarget.style.color=T.t3;e.currentTarget.style.background=T.surfaceB;}}}>
                  {chip}
                  {/* count badges */}
                  {tab==="transaction"&&chip==="Unpaid"&&(<span style={{marginLeft:5,background:T.red,color:"white",fontSize:8,fontWeight:800,padding:"1px 5px",borderRadius:10}}>{coTotals?coTotals.not_paid_count:0}</span>)}
                  {tab==="payreq"&&chip==="Pending"&&pendPR>0&&(<span style={{marginLeft:5,background:T.amb,color:"white",fontSize:8,fontWeight:800,padding:"1px 5px",borderRadius:10}}>{pendPR}</span>)}
                  {tab==="pending"&&chip==="Overdue"&&(<span style={{marginLeft:5,background:T.red,color:"white",fontSize:8,fontWeight:800,padding:"1px 5px",borderRadius:10}}>{pendPmts.filter(p=>p.overdue).length}</span>)}
                </button>
              );
            })}
            {cfg.active!=="All"&&(
              <button onClick={()=>cfg.set("All")}
                style={{marginLeft:"auto",padding:"3px 9px",borderRadius:20,border:`1px solid ${T.b1}`,background:"none",color:T.t4,fontSize:11,cursor:"pointer",display:"flex",alignItems:"center",gap:3,fontFamily:"inherit"}}
                onMouseEnter={e=>e.currentTarget.style.color=T.red}
                onMouseLeave={e=>e.currentTarget.style.color=T.t4}>
                <IcX size={10} color="currentColor"/> {t("common.clear")}
              </button>
            )}
          </div>
        );
      })()}

      {/* ── Tab Content ── */}
      <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",padding:"12px 18px 14px",position:"relative"}}>
        {/* Loading overlay */}
        {(loading.txns||loading.payreqs||loading.pendpmts||loading.parties)&&(
          <div style={{position:"absolute",top:0,left:0,right:0,height:2,zIndex:50,overflow:"hidden",borderRadius:2}}>
            <div style={{height:"100%",background:`linear-gradient(90deg,${T.blu},${T.grn},${T.blu})`,backgroundSize:"200% 100%",animation:"shimmer 1.2s infinite linear"}}/>
          </div>
        )}

        {/* PARTY LEDGER TAB */}
        {tab==="party"&&(
          <div style={{display:"flex",gap:12,flex:1,overflow:"hidden"}}>
            <div style={{width:selParty?290:420,flexShrink:0,display:"flex",flexDirection:"column",overflow:"hidden",transition:"width 0.2s",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
              <div style={{padding:"10px 12px",borderBottom:`1px solid ${T.b1}`,background:T.surfaceB,flexShrink:0}}>
                <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
                  <span style={{fontSize:13,fontWeight:700,color:T.t1,flex:1}}>{t("finance.parties")} <span style={{fontSize:11,color:T.t4,fontWeight:500}}>· {filteredParties.length}</span></span>
                  {cPartyCreate&&<button onClick={()=>setShowAddParty(true)} style={{height:28,padding:"0 10px",borderRadius:6,background:T.blu,color:"white",border:"none",cursor:"pointer",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",gap:3,flexShrink:0}}>
                    <IcAdd size={12} color="white"/> {t("common.party")}
                  </button>}
                </div>
                {/* Party khuli ho to list patli (290px) ho jaati hai — tab khoj apni poori line par, category + sort neeche */}
                <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
                  <div style={{position:"relative",flex:selParty?"1 1 100%":"1 1 140px",minWidth:0}}>
                    <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={13} color={T.t4}/></span>
                    <input value={partySearch} onChange={e=>setPartySearch(e.target.value)} placeholder={t("finance.search_parties")}
                      style={{width:"100%",height:30,padding:"0 8px 0 26px",borderRadius:6,border:`1.5px solid ${partySearch?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:partySearch?T.bluL:T.surface}}/>
                  </div>
                  <PickSelect value={chipParty} onChange={e=>setChipParty(e.target.value)} title={t("finance.filter_by_type")}
                    style={{height:30,padding:"0 7px",borderRadius:6,border:`1.5px solid ${chipParty!=="All"?T.blu:T.b1}`,fontSize:11.5,color:chipParty!=="All"?T.blu:T.t2,background:chipParty!=="All"?T.bluL:T.surface,outline:"none",cursor:"pointer",fontFamily:"inherit",flex:selParty?"1 1 0":"0 0 auto",minWidth:0,maxWidth:selParty?"none":150}}>
                    {pCatsOk
                      ? [<option key="All" value="All">{t("finance.all_types")}</option>,
                         ...pCats.filter(c=>c.is_active).map(c=><option key={c.key} value={c.key}>{c.label}</option>),
                         <option key="__none" value="__none">{t("finance.ptype_other")}</option>]
                      : ["All",...PARTY_TYPE_BUCKETS].map(o=><option key={o} value={o}>{o==="All"?t("finance.all_types"):t("finance.ptype_"+o)}</option>)}
                  </PickSelect>
                  {[["az",t("party.sort_a_z")],["bal","₹"]].map(([mode,label])=>(
                    <button key={mode} onClick={()=>setPartySort(mode)}
                      title={mode==="az"?t("party.sort_a_z"):t("common.balance")}
                      style={{height:30,padding:"0 8px",borderRadius:6,cursor:"pointer",fontSize:11,fontWeight:700,flexShrink:0,fontFamily:"inherit",
                              border:`1.5px solid ${partySort===mode?T.blu:T.b1}`,
                              background:partySort===mode?T.blu:T.surface,
                              color:partySort===mode?"white":T.t2}}>{label}</button>
                  ))}
                </div>
              </div>
              <div style={{flex:1,overflowY:"auto"}}>
                {filteredParties.length>0&&visibleParties.length===0&&(
                  <div style={{padding:"26px 16px",textAlign:"center",color:T.t4,fontSize:12}}>{t("party.no_party_matched")}</div>
                )}
                {visibleParties.map(p=>{
                  const isS=selParty?.id===p.id;
                  const pb=partyTypeBucket(p.type,p.is_staff);
                  const tc=pb==="client"?T.grn:pb==="supplier"?T.blu:pb==="subcon"?T.slt:T.amb;
                  const initials=(p.name||"?").trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase()||"?";
                  return(
                    <div key={p.id} onClick={()=>{
                      setSelParty(p);setSelBill(null);
                      loadPartyLedger(p.id);
                    }}
                      style={{padding:"10px 13px",cursor:"pointer",borderBottom:`1px solid ${T.b1}`,background:isS?T.bluL:"none",borderLeft:isS?`3px solid ${T.blu}`:"3px solid transparent",transition:"all 0.12s"}}
                      onMouseEnter={e=>{if(!isS)e.currentTarget.style.background=T.surfaceB;}}
                      onMouseLeave={e=>{if(!isS)e.currentTarget.style.background="none";}}>
                      <div style={{display:"flex",alignItems:"center",gap:10}}>
                        <div style={{width:34,height:34,borderRadius:"50%",background:tc+"1A",color:tc,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700,flexShrink:0}}>{initials}</div>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontSize:12.5,fontWeight:600,color:isS?T.blu:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p.name}</div>
                          {/* Type as a subtle muted label (no heavy chip — avatar colour already hints the type) */}
                          <div style={{fontSize:10.5,color:T.t4,marginTop:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{partyCatText(p)}</div>
                        </div>
                        <div style={{textAlign:"right",flexShrink:0}}>
                          <div style={{fontSize:12.5,fontWeight:700,color:["To Pay","Advance Received"].includes(p.balType)?T.red:T.grn}}>₹{fmt(p.balance)}</div>
                          <div style={{fontSize:10,color:T.t4}}>{balTypeText(p.balType)}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {selParty&&(()=>{
              const ledgerRows=getLedgerRows(selParty);
              const LG_COLS="82px 90px 1fr 116px 122px 80px 80px 104px"; // Date Project Note Type PaidBy CR DR Balance  (date me ab saal bhi aata hai)
              // ── Ledger filters: type / project options + search/date/type/project ──
              // Each row keeps its TRUE running balance (computed on the full,
              // chronological ledger) — filtering only hides rows, so the
              // Balance column and Closing Balance stay accounting-correct.
              const labelOf=ledgerLabelOf, projOf=ledgerProjOf;
              const ledgerTypeOpts=Array.from(new Set(ledgerRows.map(labelOf))).sort();
              const ledgerProjOpts=Array.from(new Set(ledgerRows.map(projOf).filter(Boolean))).sort();
              const lgF={q:ledgerSearch,type:ledgerType,proj:ledgerProj,from:ledgerFrom,to:ledgerTo};
              const ledgerFiltered=ledgerFilterOn(lgF);
              const viewRows=applyLedgerFilter(ledgerRows,lgF);
              const clearLedgerFilters=()=>{setLedgerSearch("");setLedgerType("All");setLedgerProj("All");setLedgerFrom("");setLedgerTo("");};
              // Signed model: DR = rows that make the party owe us (ledSign>0),
              // CR = rows where we owe them (ledSign<0). Closing includes the
              // signed opening → equals the backend live_balance, so this chip
              // matches the party card + the bot.
              const {cr:totalCR,dr:totalDR}=ledgerCRDR(ledgerRows);
              // Chhanni lagi ho to screen par dikhi hui entries ka apna jod —
              // closing balance phir bhi POORE ledger ka rehta hai, warna party
              // ka asli balance galat dikhne lagta.
              const {cr:viewCR,dr:viewDR}=ledgerCRDR(viewRows);
              const ledgerClosing=(parseFloat(selParty.opening_balance)||0)+totalDR-totalCR; // >0 = they owe us
              const computedBalType=ledgerClosing===0?"Settled":balanceLabelOf(selParty.type,ledgerClosing);
              const computedBal=Math.abs(ledgerClosing);
              // Chip colour by meaning: "To Pay" = our outstanding obligation
              // (red); "To Receive" = money due to us (amber); settled /
              // advance = green.
              const chipC=computedBalType==="To Pay"?{bg:T.redL,fg:T.red,br:T.redM}
                         :computedBalType==="To Receive"?{bg:T.ambL,fg:T.amb,br:T.ambM}
                         :{bg:T.grnL,fg:T.grn,br:T.grnM};
              const dInitials=(selParty.name||"?").trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase()||"?";
              const dPb=partyTypeBucket(selParty.type,selParty.is_staff);const dTc=dPb==="client"?T.grn:dPb==="supplier"?T.blu:dPb==="subcon"?T.slt:T.amb;
              return(
                <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
                  {/* Header: avatar · name/type · export · close */}
                  <div style={{padding:"11px 14px",borderBottom:`1px solid ${T.b1}`,background:T.surfaceB,display:"flex",alignItems:"center",gap:11,flexShrink:0}}>
                    <div style={{width:38,height:38,borderRadius:"50%",background:dTc+"1A",color:dTc,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,flexShrink:0}}>{dInitials}</div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:14,fontWeight:600,color:T.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{selParty.name}</div>
                      <div style={{fontSize:11,color:T.t4}}>{partyCatText(selParty)} · {ledgerRows.length} transactions</div>
                    </div>
                    <span style={{fontSize:11,color:T.grn,fontWeight:600,whiteSpace:"nowrap"}}>{t("finance.cr_fmtn", { fmtN: fmtN(totalCR) })}</span>
                    <span style={{fontSize:11,color:T.red,fontWeight:600,whiteSpace:"nowrap"}}>{t("finance.dr_fmtn", { fmtN: fmtN(totalDR) })}</span>
                    <span style={{background:chipC.bg,color:chipC.fg,fontSize:11,fontWeight:700,padding:"4px 10px",borderRadius:8,border:`1px solid ${chipC.br}`}}>₹{fmtN(computedBal)} · {balTypeText(computedBalType)}</span>
                    {cLedgerExport&&<button onClick={()=>downloadLedger(selParty,"excel")} disabled={!!ledgerDl} title={t("finance.ledger_dl_hint")} style={{height:28,padding:"0 10px",borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:11,fontWeight:600,cursor:ledgerDl?"wait":"pointer"}}>{ledgerDl==="excel"?t("finance.ledger_dl_working"):t("finance.ledger_dl_excel")}</button>}
                    {cLedgerExport&&<button onClick={()=>downloadLedger(selParty,"pdf")} disabled={!!ledgerDl} title={t("finance.ledger_dl_hint")} style={{height:28,padding:"0 10px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:11,fontWeight:600,cursor:ledgerDl?"wait":"pointer"}}>{ledgerDl==="pdf"?t("finance.ledger_dl_working"):t("finance.ledger_dl_pdf")}</button>}
                    <button onClick={()=>setSelParty(null)} style={{background:"none",border:"none",cursor:"pointer",color:T.t4,display:"flex",padding:3}}><IcX size={16}/></button>
                  </div>
                  {/* Per-party CR/DR/Balance now live as compact chips in the header
                      + the Closing Balance row — the big summary cards were dropped
                      to give the transaction table more vertical room. */}
                  {tripBillFlash&&(
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"8px 14px",background:T.grnL,borderBottom:`1px solid ${T.grnM}`,color:T.grn,fontSize:12,fontWeight:600,flexShrink:0}}>
                      <span>{tripBillFlash}</span>
                      <button onClick={()=>setTripBillFlash("")} aria-label={t("common.close")} style={{background:"none",border:"none",cursor:"pointer",color:T.grn,fontSize:16,lineHeight:1,padding:0}}>×</button>
                    </div>
                  )}
                  {/* ── Compact filter toolbar: search · date range · project · type ── */}
                  <div style={{display:"flex",alignItems:"center",gap:6,padding:"7px 14px",background:T.surface,borderBottom:`1px solid ${T.b1}`,flexShrink:0,flexWrap:"wrap"}}>
                    <div style={{position:"relative",flex:1,minWidth:150}}>
                      <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={12} color={T.t4}/></span>
                      <input value={ledgerSearch} onChange={e=>setLedgerSearch(e.target.value)} placeholder={t("finance.search_date_note_type_or_amount")}
                        style={{width:"100%",height:28,padding:"0 8px 0 25px",borderRadius:6,border:`1.5px solid ${ledgerSearch?T.blu:T.b1}`,fontSize:11.5,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:ledgerSearch?T.bluL:T.surface}}/>
                    </div>
                    <input type="date" value={ledgerFrom} onChange={e=>setLedgerFrom(e.target.value)} title={t("finance.from_date")}
                      style={{height:28,padding:"0 7px",borderRadius:6,border:`1.5px solid ${ledgerFrom?T.blu:T.b1}`,fontSize:11,color:T.t2,background:ledgerFrom?T.bluL:T.surface,outline:"none",fontFamily:"inherit"}}/>
                    <span style={{fontSize:10.5,color:T.t4}}>–</span>
                    <input type="date" value={ledgerTo} onChange={e=>setLedgerTo(e.target.value)} title={t("finance.to_date")}
                      style={{height:28,padding:"0 7px",borderRadius:6,border:`1.5px solid ${ledgerTo?T.blu:T.b1}`,fontSize:11,color:T.t2,background:ledgerTo?T.bluL:T.surface,outline:"none",fontFamily:"inherit"}}/>
                    <PickSelect value={ledgerProj} onChange={e=>setLedgerProj(e.target.value)}
                      style={{height:28,padding:"0 7px",borderRadius:6,border:`1.5px solid ${ledgerProj!=="All"?T.blu:T.b1}`,fontSize:11,color:ledgerProj!=="All"?T.blu:T.t2,background:ledgerProj!=="All"?T.bluL:T.surface,outline:"none",cursor:"pointer",fontFamily:"inherit",maxWidth:120}}>
                      <option value="All">{t("common.all_projects")}</option>{ledgerProjOpts.map(p=><option key={p}>{p}</option>)}
                    </PickSelect>
                    <PickSelect value={ledgerType} onChange={e=>setLedgerType(e.target.value)}
                      style={{height:28,padding:"0 7px",borderRadius:6,border:`1.5px solid ${ledgerType!=="All"?T.blu:T.b1}`,fontSize:11,color:ledgerType!=="All"?T.blu:T.t2,background:ledgerType!=="All"?T.bluL:T.surface,outline:"none",cursor:"pointer",fontFamily:"inherit",maxWidth:130}}>
                      <option value="All">{t("common.all_types")}</option>{ledgerTypeOpts.map(tp=><option key={tp}>{tp}</option>)}
                    </PickSelect>
                    {ledgerFiltered&&(
                      <button onClick={clearLedgerFilters} title={t("finance.clear_filters")}
                        style={{height:28,padding:"0 8px",borderRadius:6,border:`1px solid ${T.b1}`,background:"none",color:T.t4,fontSize:11,cursor:"pointer",display:"flex",alignItems:"center",gap:3,fontFamily:"inherit"}}>
                        <IcX size={10} color="currentColor"/> {t("common.clear")}
                      </button>
                    )}
                  </div>
                  {/* Result count strip — only while filtering, so nothing looks "missing" */}
                  {ledgerFiltered&&(
                    <div style={{padding:"4px 14px",background:T.bluL,borderBottom:`1px solid ${T.b1}`,fontSize:10.5,color:T.blu,fontWeight:600,flexShrink:0}}>{t("finance.showing_viewrows_of_ledgerrows_entries", { viewRows: viewRows.length, ledgerRows: ledgerRows.length })}
                      {(ledgerSearch.trim()||ledgerType!=="All"||ledgerProj!=="All")&&<span style={{fontWeight:500,color:T.t3}}> · {t("finance.ledger_dl_date_only")}</span>}</div>
                  )}
                  {/* 8-col ledger: Date | Project | Note | Type | Paid By | CR | DR | Balance */}
                  <div style={{display:"grid",gridTemplateColumns:LG_COLS,padding:"6px 14px",background:T.surfaceB,borderBottom:`1px solid ${T.b1}`,flexShrink:0,gap:4}}>
                    {["Date","Project","Note","Type","Paid By","CR ₹","DR ₹","Balance"].map((h,i)=>(
                      <span key={i} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:"0.3px",textAlign:i>=5?"right":"left",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{h}</span>
                    ))}
                  </div>
                  <div style={{flex:1,overflowY:"auto"}}>
                    {ledgerRows.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("finance.no_transactions_recorded")}</div>}
                    {ledgerRows.length>0&&viewRows.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("finance.no_entries_match_these_filters")}</div>}
                    {/* Opening balance row — only on the full, unfiltered ledger */}
                    {ledgerRows.length>0 && !ledgerFiltered && (()=>{
                      const ob = parseFloat(selParty.opening_balance||0);
                      const obAbs = Math.abs(ob);
                      // Signed opening: ob>0 = they owe us = Dr the party.
                      const obSfx = ob===0 ? "" : (ob>0?"Dr":"Cr");
                      return (
                        <div style={{display:"grid",gridTemplateColumns:LG_COLS,padding:"7px 14px",gap:4,background:T.surfaceB,borderBottom:`1px solid ${T.b1}`,alignItems:"center"}}>
                          <span style={{fontSize:11,color:T.t4,fontStyle:"italic"}}>—</span>
                          <span style={{fontSize:11,color:T.t4,fontStyle:"italic"}}>—</span>
                          <span style={{fontSize:12,color:T.t3,fontStyle:"italic",fontWeight:500}}>{t("common.opening_balance")}</span>
                          <span style={{fontSize:10.5,color:T.t4,fontStyle:"italic"}}>—</span>
                          <span style={{fontSize:10.5,color:T.t4,fontStyle:"italic"}}>—</span>
                          <span style={{fontSize:12,color:T.t4,textAlign:"right"}}>—</span>
                          <span style={{fontSize:12,color:T.t4,textAlign:"right"}}>—</span>
                          <span style={{fontSize:12,fontWeight:600,color:T.t4,fontVariantNumeric:"tabular-nums",textAlign:"right"}}>
                            {obAbs===0 ? "₹0.00" : `₹${fmtN(obAbs)} ${obSfx}`}
                          </span>
                        </div>
                      );
                    })()}
                    {viewRows.map(txn=>(
                      <div key={txn.id}>
                        {(()=>{
                          const isBillType=txn.tripBillId==null&&["material_purchase","site_expense","subcon_expense","Material Purchase","Site Expense","Sub-Con Expense"].includes(txn.txnType||txn.type||"");
                          const isExpanded=selBill===txn.id;
                          const hasItems=txn.items&&txn.items.length>0;
                          return(<>
                          {/* Type label from txnType */}
                          {(()=>{
                            // Wahi label jo Type filter / Excel (ledgerLabelOf) — pehle yahan apni
                            // copy thi, to filter me "Material Purchase" aur row par "Site Expense".
                            const typeLabel=ledgerLabelOf(txn);
                            const siteLabel=txn.project||txn.project_name||"";
                            // ONLY user-typed note. `sub` (= auto-generated description
                            // "Payment Made — party — project") would just duplicate
                            // the Type / Project columns and add clutter.
                            // Apvaad (20 Nov 2026): purane import ke bill me na note na line items —
                            // item ka naam description me hai (utils/billDetailText.js).
                            const noteLabel=(txn.note||"").trim()||billDetailText(txn);
                            const hasNote = !!noteLabel;
                            // Signed running balance (Tally): runBal>0 = they owe us → "Dr"
                            // (green, good for us); runBal<0 = we owe them → "Cr" (red).
                            const balAbs = Math.abs(txn.runBal||0);
                            const balGood = (txn.runBal||0) >= 0;
                            const balSfx  = (txn.runBal||0)===0 ? "" : (txn.runBal>0 ? "Dr" : "Cr");
                            const sgn = txn.ledSign||0;
                            return(
                          <div onClick={()=>{ if(txn.tripBillId!=null) setTripBill({id:txn.tripBillId,txn}); else setSelTxn(txn.syntheticOf!=null?(ledgerRows.find(x=>x.id===txn.syntheticOf)||txn):txn); }}
            style={{display:"grid",gridTemplateColumns:LG_COLS,padding:"9px 14px",gap:4,borderBottom:isExpanded?`1px solid ${T.bluM}`:`1px solid ${T.b1}`,alignItems:"center",cursor:"pointer",background:isExpanded?T.bluL+"44":"none",borderLeft:`3px solid ${sgn<0?T.grn:sgn>0?T.red:T.b2}33`,transition:"background 0.1s",opacity:txn.counted===false?0.55:1}}
                            onMouseEnter={e=>{if(!isExpanded)e.currentTarget.style.background=T.surfaceB;}}
                            onMouseLeave={e=>{if(!isExpanded)e.currentTarget.style.background="none";}}>
                            {/* 1. Date */}
                            <span style={{fontSize:11.5,color:T.t4,fontWeight:500,whiteSpace:"nowrap"}}>{txn.date}</span>
                            {/* 2. Project */}
                            <span style={{fontSize:11.5,color:T.t3,fontWeight:500,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}} title={siteLabel}>{siteLabel||"—"}</span>
                            {/* 3. Note — hard-truncated so verbose auto-notes stay short (full text on hover / in the drawer) */}
                            <span style={{fontSize:12,color:hasNote?T.t1:T.t4,fontWeight:hasNote?500:400,fontStyle:hasNote?"normal":"italic",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={noteLabel}>
                              {hasNote ? (noteLabel.length>42?noteLabel.slice(0,42)+"…":noteLabel) : "—"}
                            </span>
                            {/* 4. Type — bill-expand for bills, PDF/Share for customer invoices */}
                            <div style={{display:"flex",flexDirection:"column",gap:1}}>
                              <span style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:11,fontWeight:500,color:T.t3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",width:"fit-content",maxWidth:"100%"}}><span style={{width:6,height:6,borderRadius:"50%",background:txn.sourceKind==="customer_invoice"?T.blu:T.slt,flexShrink:0}}/>
                                {txn.invoiceNo ? `${typeLabel} · ${txn.invoiceNo}` : typeLabel}
                              </span>
                              {txn.counted===false && (
                                /* Rejected / pending / cancelled — dikhti hai, balance me nahi */
                                <span style={{fontSize:9,fontWeight:700,color:T.red,textTransform:"uppercase",letterSpacing:.3,marginTop:1}}>
                                  {t("finance.not_counted_reason", { reason: txn.notCountedReason || t("finance.not_counted") })}
                                </span>
                              )}
                              {txn.tripBillId!=null && (
                                <span onClick={e=>{e.stopPropagation();setTripBill({id:txn.tripBillId,txn});}} style={{fontSize:9,color:T.blu,fontWeight:600,cursor:"pointer",marginTop:1}}>{t("tripbill.fn_open_bill")}</span>
                              )}
                              {isBillType && txn.sourceKind!=="customer_invoice" && (
                                <span onClick={e=>{e.stopPropagation();setSelBill(isExpanded?null:txn.id);}} style={{fontSize:9,color:T.blu,fontWeight:600,cursor:"pointer",marginTop:1}}>{isExpanded?t("finance.hide"):t("finance.view_bill")}{hasItems?` (${txn.items.length})`:""}</span>
                              )}
                              {txn.sourceKind==="customer_invoice" && (
                                /* Compact attach indicator — open the row to download / share in the side drawer */
                                <span onClick={e=>{e.stopPropagation();setSelTxn(txn);}} title={t("finance.invoice_attached_open_to_download_share")}
                                  style={{display:"inline-flex",alignItems:"center",gap:3,fontSize:9.5,color:T.blu,fontWeight:600,cursor:"pointer",marginTop:1,width:"fit-content"}}>
                                  <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>
                                  PDF
                                </span>
                              )}
                            </div>
                            {/* 5. Paid By — who/what moved the money (settlement payer, company account, staff wallet) */}
                            <span style={{fontSize:10.5,color:txn.paidBy?T.t3:T.t4,fontWeight:500,fontStyle:txn.paidBy?"normal":"italic",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}} title={txn.paidBy||""}>
                              {txn.paidBy || "—"}
                            </span>
                            {/* 6. CR — we owe them more (ledSign<0) */}
                            <span style={{fontSize:12.5,fontWeight:600,color:sgn<0?T.grn:T.b2,fontVariantNumeric:"tabular-nums",textAlign:"right"}}>
                              {sgn<0 ? `₹${fmtN(txn.amount)}` : "—"}
                            </span>
                            {/* 7. DR — they owe us more (ledSign>0) */}
                            <span style={{fontSize:12.5,fontWeight:600,color:sgn>0?T.red:T.b2,fontVariantNumeric:"tabular-nums",textAlign:"right"}}>
                              {sgn>0 ? `₹${fmtN(txn.amount)}` : "—"}
                            </span>
                            {/* 7. Running balance — Cr (red) means we owe (vendor) or
                                we received advance (client). Dr (green) means we paid
                                advance (vendor) or they owe us (client). */}
                            <span style={{fontSize:12.5,fontWeight:700,color:balAbs===0?T.t4:(balGood?T.grn:T.red),fontVariantNumeric:"tabular-nums",textAlign:"right",whiteSpace:"nowrap"}}>
                              {balAbs===0 ? "₹0.00" : `₹${fmtN(balAbs)} ${balSfx}`}
                            </span>
                          </div>
                            );
                          })()}
                          {isExpanded&&(
                            <div style={{background:T.bluL,borderBottom:`1px solid ${T.bluM}`,padding:"10px 14px"}}>
                              {/* Bill header */}
                              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                                <div>
                                  <div style={{fontSize:12,fontWeight:700,color:T.t1}}>{txn.note||billDetailText(txn)}</div>
                                  <div style={{fontSize:10.5,color:T.t3}}>{selParty.name} · {txn.date} · {txn.status}</div>
                                </div>
                                <div style={{display:"flex",gap:6}}>
                                  <button onClick={()=>{
                                    const lines=hasItems?txn.items.map(it=>`<tr><td>${it.name||it.item||""}</td><td style="text-align:center">${it.qty||""} ${it.unit||""}</td><td style="text-align:right">₹${fmtN(it.rate||it.amt/it.qty||0)}</td><td style="text-align:right;font-weight:700">₹${fmtN(it.amt||it.amount||0)}</td></tr>`).join(""):(billDetailText(txn)?`<tr><td colspan="3">${billDetailText(txn)}</td><td style="text-align:right;font-weight:700">₹${fmtN(txn.amount)}</td></tr>`:`<tr><td colspan="4" style="text-align:center;color:#6B7280">No line items recorded</td></tr>`);
                                    printHTML(`Bill — ${selParty.name}`,`<h2>Purchase Bill</h2><p><strong>Supplier:</strong> ${selParty.name} &nbsp;|&nbsp; <strong>Date:</strong> ${txn.date} &nbsp;|&nbsp; <strong>Status:</strong> ${txn.status}</p><p>${txn.note}</p><table><tr><th>Item</th><th style="text-align:center">Qty / Unit</th><th style="text-align:right">Rate</th><th style="text-align:right">Amount</th></tr>${lines}<tr><td colspan="3" style="text-align:right;font-weight:700;border-top:2px solid #E5E7EB">TOTAL</td><td style="text-align:right;font-weight:800;color:#2563EB">₹${fmtN(txn.amount)}</td></tr></table><p class="footer">Generated by Company · ${new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}</p>`);
                                  }} style={{padding:"4px 10px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:10.5,fontWeight:600,cursor:"pointer"}}>
                                   {t("finance.print_bill")}
                                  </button>
                                  {cFinCreate&&txn.status!=="paid"&&<button onClick={()=>openTxn("Payment Made",selParty.name)} style={{padding:"4px 10px",borderRadius:6,background:T.blu,color:"white",border:"none",cursor:"pointer",fontSize:10.5,fontWeight:700}}>{t("finance.pay_now")}</button>}
                                </div>
                              </div>
                              {/* Line items table */}
                              {hasItems?(
                                <>
                                  <div style={{display:"grid",gridTemplateColumns:"1fr 90px 80px 90px 90px",gap:4,padding:"5px 0",borderBottom:`1px solid ${T.bluM}`}}>
                                    {["Item","Qty / Unit","Rate","Amount","Head"].map((h,i)=><span key={i} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",textAlign:i>=2?"right":"left"}}>{h}</span>)}
                                  </div>
                                  {txn.items.map((it,ii)=>(
                                    <div key={ii} style={{display:"grid",gridTemplateColumns:"1fr 90px 80px 90px 90px",gap:4,padding:"5px 0",borderBottom:`1px solid ${T.bluM}44`}}>
                                      <span style={{fontSize:12,fontWeight:500,color:T.t1}}>{it.name||it.item||it.item_name||"—"}</span>
                                      <span style={{fontSize:11.5,color:T.t3,textAlign:"right"}}>{it.qty||"—"} {it.unit||""}</span>
                                      <span style={{fontSize:11.5,color:T.t3,textAlign:"right"}}>{it.rate?`₹${fmtN(it.rate)}`:"—"}</span>
                                      <span style={{fontSize:12,fontWeight:600,color:T.t1,textAlign:"right"}}>₹{fmtN(it.amt||it.amount||0)}</span>
                                      <span style={{fontSize:10.5,color:T.t4,textAlign:"right"}}>{it.head||"—"}</span>
                                    </div>
                                  ))}
                                  <div style={{display:"flex",justifyContent:"flex-end",padding:"6px 0",borderTop:`1px solid ${T.bluM}`}}>
                                    <span style={{fontSize:12.5,fontWeight:800,color:T.blu}}>{t("finance.total_fmtn", { fmtN: fmtN(txn.amount) })}</span>
                                  </div>
                                </>
                              ):(
                                <div style={{textAlign:"center",padding:"12px",fontSize:11.5,color:T.t4}}>
                                 {t("finance.line_items_not_recorded_for_this")}
                                </div>
                              )}
                            </div>
                          )}
                          </>);
                        })()}
                      </div>
                    ))}
                  </div>
                  {ledgerRows.length>0&&(()=>{
                    // Closing-balance row — same Cr/Dr suffix + color rules
                    // as individual rows so the table tells a coherent story.
                    const closeAbs = Math.abs(ledgerClosing);
                    const closeGood= ledgerClosing>=0;  // >=0 = they owe us / settled → green
                    const closeSfx = ledgerClosing===0 ? "" : (ledgerClosing>0?"Dr":"Cr");
                    return (
                      <>
                      {ledgerFiltered&&(
                        <div style={{display:"grid",gridTemplateColumns:LG_COLS,padding:"8px 14px",gap:4,background:T.bluL,borderTop:`1px solid ${T.bluM}`,flexShrink:0,alignItems:"center"}}>
                          <span/>
                          <span/>
                          <span style={{fontSize:11.5,color:T.blu,fontWeight:700,textTransform:"uppercase",letterSpacing:.3,whiteSpace:"nowrap"}}>
                            {t("finance.filtered_total")} · {viewRows.length}/{ledgerRows.length}
                          </span>
                          <span/>
                          <span/>
                          <span style={{textAlign:"right",fontSize:12.5,fontWeight:700,color:T.grn,fontVariantNumeric:"tabular-nums"}}>₹{fmtN(viewCR)}</span>
                          <span style={{textAlign:"right",fontSize:12.5,fontWeight:700,color:T.red,fontVariantNumeric:"tabular-nums"}}>₹{fmtN(viewDR)}</span>
                          <span style={{textAlign:"right",fontSize:11,color:T.t4,fontStyle:"italic",whiteSpace:"nowrap"}}>{t("finance.net_fmts", { fmtS: fmtS(viewDR-viewCR) })}</span>
                        </div>
                      )}
                      <div style={{display:"grid",gridTemplateColumns:LG_COLS,padding:"10px 14px",gap:4,background:T.surfaceB,borderTop:`2px solid ${T.b2}`,flexShrink:0,alignItems:"center"}}>
                        <span/>
                        <span/>
                        <span style={{fontSize:12,color:T.t2,fontWeight:700,textTransform:"uppercase",letterSpacing:.3,whiteSpace:"nowrap"}}>{t("finance.closing_balance")}{ledgerFiltered?` · ${t("finance.all_entries")}`:""}</span>
                        <span/>
                        <span/>
                        <span style={{textAlign:"right",fontSize:12.5,fontWeight:700,color:T.grn,fontVariantNumeric:"tabular-nums"}}>₹{fmtN(totalCR)}</span>
                        <span style={{textAlign:"right",fontSize:12.5,fontWeight:700,color:T.red,fontVariantNumeric:"tabular-nums"}}>₹{fmtN(totalDR)}</span>
                        <span style={{textAlign:"right",fontSize:13,fontWeight:800,color:closeAbs===0?T.t4:(closeGood?T.grn:T.red),fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"}}>
                          {closeAbs===0 ? "₹0.00" : `₹${fmtN(closeAbs)} ${closeSfx}`}
                        </span>
                      </div>
                      </>
                    );
                  })()}
                  {/* ── Integrated action buttons — paise ka kaam = Finance CREATE ── */}
                  {cFinCreate&&<div style={{padding:"9px 14px",borderTop:`1px solid ${T.b1}`,display:"flex",gap:7,flexShrink:0,background:T.surfaceB}}>
                    <button onClick={()=>openTxn("Payment Received",selParty.name)}
                      style={{flex:1,padding:"7px",borderRadius:6,background:T.grnL,color:T.grn,border:`1px solid ${T.grnM}`,fontSize:11.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
                      <IcRecv size={13} color={T.grn}/> {t("finance.payment_received")}
                    </button>
                    <button onClick={()=>openTxn("Payment Made",selParty.name)}
                      style={{flex:1,padding:"7px",borderRadius:6,background:T.redL,color:T.red,border:`1px solid ${T.redM}`,fontSize:11.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
                      <IcSend size={13} color={T.red}/> {t("finance.payment_made")}
                    </button>
                    <button onClick={()=>{
                      // Bill type by party class: subcon/labour → Sub-Con Bill,
                      // any other vendor (incl. plain "Supplier") → Material
                      // Purchase Bill, client → Sales Invoice.
                      const pt=String(selParty.type||"").toLowerCase();
                      const billType=(pt.includes("sub-con")||pt.includes("subcon")||pt.includes("contractor")||pt.includes("labour")||pt.includes("labor"))
                        ?"Sub-Con Bill"
                        :isVendorType(selParty.type)?"Material Purchase Bill":"Sales Invoice";
                      openTxn(billType,selParty.name);
                    }}
                      style={{flex:1,padding:"7px",borderRadius:6,background:T.bluL,color:T.blu,border:`1px solid ${T.bluM}`,fontSize:11.5,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:4}}>
                      <IcBillDue size={13} color={T.blu}/> {t("finance.new_bill")}
                    </button>
                  </div>}
                </div>
              );
            })()}
            {!selParty&&<div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center"}}><div style={{textAlign:"center"}}><IcFileInv size={36} color={T.b2}/><div style={{fontSize:13,fontWeight:600,color:T.t3,marginTop:10}}>{t("finance.select_a_party_to_view_ledger")}</div></div></div>}
          </div>
        )}

        {/* CASH BOOK TAB */}
        {tab==="transaction"&&(
          <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
            {/* Toolbar — one card: Row 1 = type chips, Row 2 = search/date/exports.
                Same padding/margins as Cash Book / Day Book so the table starts at
                the identical Y on every Ledgers & Cash sub-tab (no screen jump). */}
            <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"9px 11px",marginBottom:8,flexShrink:0}}>
              {/* Row 1: type filter chips */}
              <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:8,minHeight:30}}>
                {[["All",null],["Payment In",{c:T.grn,bg:T.grnL}],["Payment Out",{c:T.red,bg:T.redL}],["Material",{c:T.blu,bg:T.bluL}],["Site Expense",{c:T.amb,bg:T.ambL}],["Sub-Con",{c:T.slt,bg:T.sltL}],["Party Payment",{c:T.pur,bg:T.purL}],["Settlement",{c:T.ind,bg:T.indL}],["Unpaid",{c:T.red,bg:T.redL}]].map(([id,col])=>{
                  const on=chipTxn===id;const cc=col||{c:T.slt,bg:T.sltL};return(
                  <button key={id} onClick={()=>setChipTxn(id)}
                    style={{padding:"4px 12px",borderRadius:20,border:`1.5px solid ${on?cc.c:T.b1}`,background:on?cc.bg:T.surfaceB,color:on?cc.c:T.t3,fontSize:11.5,fontWeight:on?700:500,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}>
                    {id}
                    {id==="Unpaid"&&<span style={{background:T.red,color:"white",fontSize:8,fontWeight:800,padding:"1px 5px",borderRadius:10}}>{coTotals?coTotals.not_paid_count:0}</span>}
                  </button>
                );})}
                {chipTxn!=="All"&&(
                  <button onClick={()=>setChipTxn("All")}
                    style={{marginLeft:"auto",padding:"3px 9px",borderRadius:20,border:`1px solid ${T.b1}`,background:"none",color:T.t4,fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>{t("common.clear")}</button>
                )}
              </div>
              {/* Row 2: search + date range + unbilled + exports */}
              <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
                <div style={{position:"relative",flex:1,minWidth:160}}>
                  <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={13} color={T.t4}/></span>
                  <input value={txnSearch} onChange={e=>setTxnSearch(e.target.value)} placeholder={t("finance.search_narration_or_party")}
                    style={{width:"100%",height:31,padding:"0 8px 0 27px",borderRadius:7,border:`1.5px solid ${txnSearch?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:txnSearch?T.bluL:T.surface}}/>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:5}}>
                  <IcCalDue size={13} color={T.t4}/>
                  <input type="date" data-testid="txn-from" value={txnFrom} max={txnTo||undefined} onChange={e=>setTxnFrom(e.target.value)} style={{height:31,padding:"0 8px",borderRadius:6,border:`1.5px solid ${txnFrom?T.blu:T.b1}`,fontSize:11.5,color:T.t2,background:txnFrom?T.bluL:T.surface,outline:"none",fontFamily:"inherit"}}/>
                  <span style={{fontSize:11,color:T.t4}}>to</span>
                  <input type="date" data-testid="txn-to" value={txnTo} min={txnFrom||undefined} onChange={e=>setTxnTo(e.target.value)} style={{height:31,padding:"0 8px",borderRadius:6,border:`1.5px solid ${txnTo?T.blu:T.b1}`,fontSize:11.5,color:T.t2,background:txnTo?T.bluL:T.surface,outline:"none",fontFamily:"inherit"}}/>
                  {(txnFrom||txnTo)&&<button onClick={()=>{setTxnFrom("");setTxnTo("");}}
                    style={{padding:"3px 9px",borderRadius:20,border:`1px solid ${T.b1}`,background:"none",color:T.t4,fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>{t("common.clear")}</button>}
                </div>
                <button onClick={()=>setShowUB(true)} style={{display:"flex",alignItems:"center",gap:5,height:31,padding:"0 11px",borderRadius:6,background:T.purL,border:`1px solid ${T.pur}22`,color:T.pur,fontSize:11.5,fontWeight:700,cursor:"pointer",flexShrink:0}}>
                  <IcUB size={13} color={T.pur}/> {t("common.unbilled")}
                  <span style={{background:T.pur,color:"white",fontSize:9,fontWeight:800,padding:"1px 5px",borderRadius:10}}>{UNBILLED_PARTIES.length}</span>
                </button>
                {cFinExport&&<button onClick={dlTxnCSV} style={{height:31,padding:"0 10px",borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:11.5,fontWeight:600,cursor:"pointer"}}>{t("common.excel")}</button>}
                {cFinExport&&<button onClick={dlTxnPDF} style={{height:31,padding:"0 10px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:11.5,fontWeight:600,cursor:"pointer"}}>PDF</button>}
              </div>
            </div>



            {/* Transactions Table — new 7-col layout */}
            <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
              {/* Sticky header */}
              <div style={{display:"grid",gridTemplateColumns:"66px 118px 128px 88px 118px 1.5fr 108px 64px",padding:"8px 14px",background:"#1E293B",flexShrink:0,gap:6}}>
                {["Date","Type","Party","Site","Account","Note","Amount","Status"].map((h,i)=>(
                  <span key={i} style={{fontSize:9,fontWeight:700,color:"rgba(255,255,255,0.5)",textTransform:"uppercase",letterSpacing:"0.3px",textAlign:i===6?"right":"left"}}>{h}</span>
                ))}
              </div>
              {/* Scrollable body */}
              <div style={{flex:1,overflowY:"auto"}}>
              {(()=>{
                // Type labels + color coding
                const TYPE_META={
                  "Payment In":    {label:t("transaction_detail.payment_in"),     color:T.grn,  bg:T.grnL,  dir:"in"},
                  "Payment Out":   {label:t("transaction_detail.payment_out"),    color:T.red,  bg:T.redL,  dir:"out"},
                  "Material Purchase":{label:t("common.material_purchase"),color:T.red,bg:T.redL,dir:"out"},
                  "Site Expense":  {label:t("common.site_expense"),   color:T.red,  bg:T.redL,  dir:"out"},
                  "Party Payment": {label:t("transaction_detail.party_payment"),  color:T.red,  bg:T.redL,  dir:"out"},
                  "Sub-Con Expense":{label:t("app.sub_con"),       color:T.red,  bg:T.redL,  dir:"out"},
                  "Sales Invoice": {label:t("common.sales_invoice"),  color:T.grn,  bg:T.grnL,  dir:"in"},
                  "RA Bill":       {label:t("finance.ra_bill"),        color:T.grn,  bg:T.grnL,  dir:"in"},
                  "EMD Forfeit":   {label:t("finance.emd_forfeit"),    color:T.red,  bg:T.redL,  dir:"out"},
                  "Bank Transfer": {label:t("common.bank_transfer"),  color:T.t3,   bg:T.b1,    dir:"transfer"},
                  "Wallet Payment":{label:t("transaction_detail.wallet_out"),     color:T.red,  bg:T.redL,  dir:"out"},
                  "Wallet Top-up": {label:t("transaction_detail.wallet_top_up"),  color:T.slt,  bg:T.sltL,  dir:"internal"},
                  "Material Return":{label:t("transaction_detail.material_return"),color:T.grn, bg:T.grnL,  dir:"in"},
                  // Thekedar ka TDS — kata (khaata nahi hilta) / challan se jama (bank se)
                  "TDS Cut":       {label:t("tdsc.ty_cut"),          color:T.ind,  bg:T.indL,  dir:"internal"},
                  "TDS Deposit":   {label:t("tdsc.ty_deposit"),      color:T.red,  bg:T.redL,  dir:"out"},
                };
                // P4 #67: render only the current page (max TXN_PAGE_SIZE rows
                // instead of 5000). txnPageRows is already sorted descending
                // by ds in the memo above.
                return txnPageRows.map((txn,i)=>{
                  // Site kharcha jisme material ki line — dukaan se turant chukaaya material
                  const meta=txn.displayType==="wallet_material"&&txn.txnType==="site_expense"
                    ?{...TYPE_META["Material Purchase"],label:t("fin_mb.label")}
                    :(TYPE_META[txn.type]||{label:txn.type||"Transaction",color:T.t3,bg:T.b1,dir:txn.dr?"out":"in"});
                  // Bank Transfer: source account = DR (red), to_account = CR (green)
                  const isBTrow=meta.dir==="transfer";
                  const btIsSource=isBTrow&&!txn.to_account_name; // source leg has no to_account
                  const btIsDest=isBTrow&&!!txn.to_account_name;   // dest leg has to_account
                  const amtColor=meta.dir==="in"?T.grn:meta.dir==="out"?T.red:
                    isBTrow?(txn.dr?T.red:T.grn):T.t2;
                  const amtPrefix=meta.dir==="in"?"+":meta.dir==="out"?"-":
                    isBTrow?(txn.dr?"-":"+"):"";
                  // Note: show ONLY the user-typed note, never the auto description.
                  // Prefer txn.note; else parse it out of the description, which
                  // (after the project segment is stripped in mapTxn) is
                  // "Type — Party" with no note, or "Type — Party — Note" with one.
                  const _rawNote=txn.note&&txn.note.trim()?txn.note.trim():"";
                  const _descParts=(txn.sub||"").split(" — ");
                  const _descNote=_descParts.length>=3?_descParts[_descParts.length-1].trim():"";
                  const noteText=_rawNote||_descNote||billDetailText(txn);

                  // Bank Transfer party: show "From → To" accounts
                  const isBT=txn.txnType==="bank_transfer"||txn.type==="Bank Transfer";
                  const partyLabel=isBT
                    ?(txn.account?(txn.account+(txn.to_account_name?" → "+txn.to_account_name:"")):"Internal Transfer")
                    :(txn.party||"—");
                  return(
                    <div key={txn.id||i}
                      onClick={()=>setSelTxn(txn)}
                      style={{display:"grid",gridTemplateColumns:"66px 118px 128px 88px 118px 1.5fr 108px 64px",padding:"9px 14px",gap:6,borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:i%2===0?T.surface:"#FAFBFD",transition:"background 0.1s",cursor:"pointer"}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.bluL+"66"}
                      onMouseLeave={e=>e.currentTarget.style.background=i%2===0?T.surface:"#FAFBFD"}>
                      {/* 1. Date */}
                      <span style={{fontSize:11.5,color:T.t3,fontWeight:500,whiteSpace:"nowrap"}}>{txn.date}</span>
                      {/* 2. Type */}
                      <span style={{display:"inline-flex",flexDirection:"column",minWidth:0,maxWidth:"100%"}}>
                        <span style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:11.5,fontWeight:500,color:T.t2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:"100%"}}><span style={{width:6,height:6,borderRadius:"50%",background:meta.color,flexShrink:0}}/>{meta.label}</span>
                        {txn.expenseHead&&<span style={{fontSize:10,color:T.t4,paddingLeft:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}} title={txn.expenseHead}>{txn.expenseHead}</span>}
                        {txn.stockGrn&&<span style={{fontSize:10,color:T.blu,paddingLeft:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}} title={t("fin_mb.stock_tip")}>{t("fin_mb.stock_line",{grn:txn.stockGrn})}</span>}
                      </span>
                      {/* 3. Party */}
                      <span style={{fontSize:12,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontWeight:500}}>{partyLabel}</span>
                      {/* 4. Site */}
                      <span style={{fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{isBT?"—":(txn.project||"—")}</span>
                      {/* 5. Account — company account, or the staff wallet the
                          cash moved through (payer) for wallet-origin spends */}
                      {(()=>{
                        const isWallet=!!txn.paidViaStaff;
                        const acct=isWallet?txn.paidViaStaff:(isBT?(txn.account||"—"):(txn.account||"—"));
                        return (
                          <span style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:11,color:isWallet?T.pur:T.t2,fontWeight:isWallet?600:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={isWallet?`${txn.paidViaStaff} ke wallet se`:acct}>
                            {isWallet&&<span style={{fontSize:8,fontWeight:800,color:T.pur,background:T.purL,padding:"1px 4px",borderRadius:3,flexShrink:0}}>W</span>}
                            {acct}
                          </span>
                        );
                      })()}
                      {/* 6. Note */}
                      <span style={{fontSize:11.5,color:T.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{noteText||"—"}</span>
                      {/* 6. Amount — color coded */}
                      <span style={{fontSize:13,fontWeight:800,color:amtColor,textAlign:"right",whiteSpace:"nowrap"}}>{amtPrefix}₹{fmtN(txn.amount)}</span>
                      {/* 7. Status */}
                      <div style={{display:"flex",justifyContent:"center"}}>
                        <span style={{fontSize:10,fontWeight:600,padding:"3px 9px",borderRadius:20,background:txn.status==="paid"?T.grnL:txn.status==="unpaid"?T.redL:T.ambL,color:txn.status==="paid"?T.grn:txn.status==="unpaid"?T.red:T.amb,whiteSpace:"nowrap"}}>{txn.status||"—"}</span>
                      </div>
                    </div>
                  );
                });
              })()}
              {txnPageRows.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{loading.txns?t("common.loading"):t("finance.no_transactions_recorded")}</div>}
              </div>
              {/* Pagination strip — only when there are multiple pages */}
              {txnPageCount > 1 && (
                <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,padding:"8px 14px",background:T.surfaceB,borderTop:`1px solid ${T.b1}`,flexShrink:0}}>
                  <button onClick={()=>setTxnPage(0)} disabled={txnPage===0}
                    style={{padding:"4px 10px",borderRadius:5,border:`1px solid ${T.b1}`,background:txnPage===0?T.b1:T.surface,color:txnPage===0?T.t4:T.t2,fontSize:11,fontWeight:600,cursor:txnPage===0?"not-allowed":"pointer"}}>{t("finance.first")}</button>
                  <button onClick={()=>setTxnPage(p=>Math.max(0,p-1))} disabled={txnPage===0}
                    style={{padding:"4px 10px",borderRadius:5,border:`1px solid ${T.b1}`,background:txnPage===0?T.b1:T.surface,color:txnPage===0?T.t4:T.t2,fontSize:11,fontWeight:600,cursor:txnPage===0?"not-allowed":"pointer"}}>{t("finance.prev_2")}</button>
                  <span style={{fontSize:11.5,color:T.t3,padding:"0 8px",fontVariantNumeric:"tabular-nums"}}>
                   {t("finance.page")} <b style={{color:T.t1}}>{txnPage+1}</b> of <b style={{color:T.t1}}>{txnPageCount}</b>
                    <span style={{marginLeft:8,color:T.t4}}>· {txnTotal} total</span>
                  </span>
                  <button onClick={()=>setTxnPage(p=>Math.min(txnPageCount-1,p+1))} disabled={txnPage>=txnPageCount-1}
                    style={{padding:"4px 10px",borderRadius:5,border:`1px solid ${T.b1}`,background:txnPage>=txnPageCount-1?T.b1:T.surface,color:txnPage>=txnPageCount-1?T.t4:T.t2,fontSize:11,fontWeight:600,cursor:txnPage>=txnPageCount-1?"not-allowed":"pointer"}}>{t("finance.next")}</button>
                  <button onClick={()=>setTxnPage(txnPageCount-1)} disabled={txnPage>=txnPageCount-1}
                    style={{padding:"4px 10px",borderRadius:5,border:`1px solid ${T.b1}`,background:txnPage>=txnPageCount-1?T.b1:T.surface,color:txnPage>=txnPageCount-1?T.t4:T.t2,fontSize:11,fontWeight:600,cursor:txnPage>=txnPageCount-1?"not-allowed":"pointer"}}>{t("finance.last")}</button>
                </div>
              )}
              {/* Footer totals — In / Out for the filtered set */}
              <div style={{display:"grid",gridTemplateColumns:"72px 130px 140px 100px 2fr 120px 70px",padding:"9px 14px",gap:6,background:T.surfaceB,borderTop:`2px solid ${T.b2}`,flexShrink:0,alignItems:"center"}}>
                <span style={{gridColumn:"1/6",fontSize:12,fontWeight:700,color:T.t1}}>{t("finance.total_txnfiltered_entries", { txnFiltered: txnTotal })}</span>
                <span style={{fontSize:13,fontWeight:800,color:T.t1,textAlign:"right",fontVariantNumeric:"tabular-nums"}}>+ ₹{fmtN(tIn)} &nbsp;/&nbsp; − ₹{fmtN(tOut)}</span>
                <span/>
              </div>
            </div>
          </div>
        )}

        {/* ACCOUNTS TAB — har khaate ka ledger, alag aur milakar */}
        {tab==="accounts"&&<TabAccounts/>}

        {/* CASH BOOK + DAY BOOK TAB */}
        {(tab==="cashbook"||tab==="daybook")&&(
          <CashDayBook accounts={apiAccounts||[]} view={tab==="daybook"?"daybook":"cashbook"} mapRow={mapCbRow} reloadKey={txnReload}/>
        )}

        {/* PROJECT-WISE P&L TAB (Reports) */}

        {/* PAYMENT REQUESTS TAB */}
        {tab==="payreq"&&(
          <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
            {/* Toolbar */}
            <div style={{background:T.surface,borderRadius:8,padding:"9px 14px",marginBottom:10,border:`1px solid ${T.b1}`,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0,gap:10}}>
              <div style={{fontSize:14,fontWeight:700,color:T.t1,whiteSpace:"nowrap"}}>{t("finance.all_payment_requests")}</div>
              <div style={{position:"relative",flex:1,maxWidth:380}}>
                <span style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={13} color={T.t4}/></span>
                <input value={searchPR} onChange={e=>setSearchPR(e.target.value)}
                  placeholder={t("finance.search_by_no_party_project_purpose")}
                  style={{width:"100%",height:30,padding:"0 28px 0 28px",borderRadius:7,border:`1.5px solid ${searchPR?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:searchPR?T.bluL:T.surface}}/>
                {searchPR&&<button onClick={()=>setSearchPR("")} style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:T.t4,padding:2,display:"flex",alignItems:"center"}} title={t("common.clear")}><IcX size={12}/></button>}
              </div>
              <div style={{display:"flex",gap:7}}>
                {cFinExport&&<button onClick={dlPRcsv} style={{padding:"5px 10px",borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:11,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}><IcDown size={12} color={T.grn}/> {t("common.excel")}</button>}
                {cFinExport&&<button onClick={dlPRpdf} style={{padding:"5px 10px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:11,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}><IcDown size={12} color={T.red}/> PDF</button>}
                {/* Payment maangna = Finance ENTRY (transition: Entry YA Create) */}
                {cPrNew&&<button onClick={()=>setShowNewPR(true)} style={{padding:"5px 13px",borderRadius:6,background:T.blu,color:"white",border:"none",cursor:"pointer",fontSize:12,fontWeight:700,display:"flex",alignItems:"center",gap:5,boxShadow:`0 2px 6px ${T.blu}44`}}>
                  <IcAdd size={13} color="white"/> {t("common.new_request")}
                </button>}
              </div>
            </div>

            {/* Table — new cols: ReqNo | Date | Party | Project | Purpose | Req By | Priority | Amount | Status | Action */}
            <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
              {/* Sticky header with sort */}
              {(()=>{
                const SortH=({label,col,align="left"})=>{
                  const active=sortPR.col===col;
                  return(<span onClick={()=>setSortPR(s=>({col,dir:s.col===col&&s.dir==="asc"?"desc":"asc"}))}
                    style={{fontSize:9,fontWeight:700,color:active?T.blu:T.t4,textTransform:"uppercase",letterSpacing:"0.3px",cursor:"pointer",display:"flex",alignItems:"center",gap:2,justifyContent:align==="right"?"flex-end":"flex-start",userSelect:"none",whiteSpace:"nowrap"}}>
                    {label}<span style={{opacity:active?1:0.3}}>{active&&sortPR.dir==="asc"?"↑":"↓"}</span>
                  </span>);
                };
                return(
                <div style={{display:"grid",gridTemplateColumns:"80px 72px 140px 100px 130px 1fr 110px 75px 90px 95px 130px",padding:"7px 14px",background:T.surfaceB,borderBottom:`2px solid ${T.b1}`,position:"sticky",top:0,zIndex:10,gap:6}}>
                  <SortH label={t("finance.req_no")} col="no"/>
                  <SortH label={t("common.date")} col="date"/>
                  <SortH label={t("common.party")} col="party"/>
                  <span style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",whiteSpace:"nowrap"}}>{t("common.type")}</span>
                  <SortH label={t("common.project")} col="project"/>
                  <span style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{t("finance.purpose_2")}</span>
                  <SortH label={t("finance.req_by")} col="by"/>
                  <SortH label={t("common.priority")} col="priority"/>
                  <SortH label={t("common.amount_2")} col="amount" align="right"/>
                  <SortH label={t("common.status")} col="status"/>
                  <span style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{t("finance.action")}</span>
                </div>
                );
              })()}
              <div style={{flex:1,overflowY:"auto"}}>
              {[...payReqs].sort((a,b)=>{
                const {col,dir}=sortPR; const mul=dir==="asc"?1:-1;
                if(col==="amount") return (a.amount-b.amount)*mul;
                if(col==="date"||col==="no") return ((b.ds||0)-(a.ds||0))*mul;
                if(col==="party") return ((a.party||"")>(b.party||"")? 1:-1)*mul;
                if(col==="project") return ((a.project||"")>(b.project||"")? 1:-1)*mul;
                if(col==="status") return ((a.status||"")>(b.status||"")? 1:-1)*mul;
                if(col==="by") return ((a.by||"")>(b.by||"")? 1:-1)*mul;
                if(col==="priority"){const pw={High:3,Medium:2,Low:1};return((pw[a.priority||"Medium"]||2)-(pw[b.priority||"Medium"]||2))*mul;}
                return (b.ds||0)-(a.ds||0);
              }).filter(r=>chipPR==="All"||r.status===chipPR.toLowerCase()).filter(r=>{
                const q=searchPR.trim().toLowerCase();
                if(!q) return true;
                const pi=masterParties.find(p=>p.name===r.party);
                const pt=pi?.type||"Vendor";
                const hay=[r.no,r.date,r.party,pt,r.project,r.purpose,r.note,r.by,r.priority,r.amount,r.status,r.statusLabel].join(" ").toLowerCase();
                return hay.includes(q);
              }).map((req,i)=>{
                const isEditing=editReqId===req.id;
                const sc=req.status==="approved"?{c:T.grn,bg:T.grnL,brd:T.grnM}:req.status==="paid"?{c:T.blu,bg:T.bluL,brd:T.bluM}:req.status==="rejected"?{c:T.red,bg:T.redL,brd:T.redM}:req.status==="cancelled"?{c:T.t3,bg:T.sltL,brd:T.b1}:{c:T.amb,bg:T.ambL,brd:T.ambM};
                const pri=req.priority||"Medium";
                const pm=pri==="High"?{c:T.red,bg:T.redL}:pri==="Low"?{c:T.grn,bg:T.grnL}:{c:T.amb,bg:T.ambL};
                return(
                  <div key={req.id} style={{borderBottom:`1px solid ${T.b1}`,background:isEditing?T.bluL+"44":i%2===0?T.surface:"#FAFBFD",transition:"all 0.12s"}}>
                    <div style={{display:"grid",gridTemplateColumns:"80px 72px 140px 100px 130px 1fr 110px 75px 90px 95px 130px",padding:"10px 14px",gap:6,alignItems:"center"}}
                      onMouseEnter={e=>{if(!isEditing)e.currentTarget.parentElement.style.background=T.bluL+"55"}}
                      onMouseLeave={e=>{if(!isEditing)e.currentTarget.parentElement.style.background=i%2===0?T.surface:"#FAFBFD"}}>
                      {/* Req No */}
                      <span><span style={{fontSize:11,fontWeight:600,color:T.blu,background:T.bluL,padding:"2px 7px",borderRadius:5,border:`1px solid ${T.bluM}`}}>{req.no}</span></span>
                      {/* Date */}
                      <span style={{fontSize:11.5,color:T.t3,whiteSpace:"nowrap"}}>{req.date}</span>
                      {/* Party */}
                      <span style={{fontSize:12,color:T.t1,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{req.party||"—"}</span>
                      {/* Party Type — derive from the PR's [Type] prefix first
                          (worker/free-text beneficiaries aren't in party master,
                          so a party-master lookup wrongly defaulted to "Vendor"). */}
                      {(()=>{
                        const pi=masterParties.find(p=>p.name===req.party);
                        const pt=req.prType||pi?.type||"Vendor";
                        const ptMap={"Site Labour":{c:T.pur,bg:T.purL,s:"Labour"},"Subcontractor":{c:T.slt,bg:T.sltL,s:"Sub-Con"},"Site Expense":{c:T.amb,bg:T.ambL,s:"Expense"},"Other":{c:T.t3,bg:T.sltL,s:"Other"},"Material Supplier":{c:"#0277BD",bg:"#E1F5FE",s:"Mat. Supplier"},"Sub-Con":{c:T.slt,bg:T.sltL,s:"Sub-Con"},"Labour":{c:T.pur,bg:T.purL,s:"Labour"},"Client":{c:T.grn,bg:T.grnL,s:"Client"}};
                        const ptc=ptMap[pt]||{c:T.amb,bg:T.ambL,s:pt};
                        return <span style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:11,fontWeight:500,color:T.t3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:"100%"}}><span style={{width:6,height:6,borderRadius:"50%",background:ptc.c,flexShrink:0}}/>{ptc.s}</span>;
                      })()}
                      {/* Project */}
                      <span style={{fontSize:11.5,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{req.project||"—"}</span>
                      {/* Purpose */}
                      <div style={{overflow:"hidden"}}>
                        <div style={{fontSize:12,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontWeight:500}}>{req.purpose||"—"}</div>
                        {req.note&&<div style={{fontSize:10.5,color:T.t4,marginTop:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>📝 {req.note}</div>}
                      </div>
                      {/* Req By */}
                      <span style={{fontSize:11.5,color:T.t2,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{req.by||"—"}</span>
                      {/* Priority — plain muted text (High stays red) */}
                      <span style={{fontSize:11,fontWeight:500,color:pri==="High"?T.red:T.t3,whiteSpace:"nowrap"}}>{pri}</span>
                      {/* Amount */}
                      <div style={{textAlign:"right"}}>
                        <div style={{fontSize:13,fontWeight:700,color:T.t1}}>₹{fmtN(req.amount)}</div>
                        {req.originalAmt&&<div style={{fontSize:10,color:T.t4,textDecoration:"line-through"}}>₹{fmtN(req.originalAmt)}</div>}
                      </div>
                      {/* Status — soft subtle pill (no border) */}
                      <span><span style={{fontSize:10,fontWeight:600,padding:"3px 9px",borderRadius:20,background:sc.bg,color:sc.c,whiteSpace:"nowrap"}}>{req.statusLabel}</span></span>
                      {/* Action */}
                      <div style={{display:"flex",gap:4,alignItems:"center",flexWrap:"wrap"}}>
                        {req.status==="pending"&&(<>
                          {/* "Edit" = rakam badal kar approve karna — wahi Approve tick */}
                          {canApproveAction({perm:["Finance","approve"]})&&<button onClick={()=>{if(isEditing){setEditReqId(null);}else{setEditReqId(req.id);setEditAmt(String(req.amount));setEditReason("");setEditNote("");}}}
                            style={{padding:"4px 7px",borderRadius:5,background:isEditing?T.bluL:T.sltL,color:isEditing?T.blu:T.t3,border:`1px solid ${isEditing?T.blu:T.b1}`,fontSize:10,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:3}}>
                            <IcEdit size={10} color="currentColor"/> {t("common.edit_2")}
                          </button>}
                          {/* ✓/✗ sirf usko jiske paas Finance ka approve hai —
                              server bhi isi ko maanta hai (requirePerm). */}
                          {canApproveAction({perm:["Finance","approve"]})&&<>
                            <button onClick={()=>approveReq(req.id)} style={{padding:"4px 8px",borderRadius:5,background:T.grnL,color:T.grn,border:`1px solid ${T.grnM}`,fontSize:10,fontWeight:700,cursor:"pointer"}}>✓</button>
                            <button onClick={()=>rejectReq(req.id)} style={{padding:"4px 8px",borderRadius:5,background:T.redL,color:T.red,border:`1px solid ${T.redM}`,fontSize:10,fontWeight:700,cursor:"pointer"}}>✗</button>
                          </>}
                        </>)}
                        {req.status==="approved"&&(
                          <div style={{display:"flex",flexDirection:"column",gap:1}}>
                            <span style={{fontSize:10,color:T.grn,fontWeight:600}}>✓ {req.approvedBy||APPROVER_NAME}</span>
                            {req.approvedDate&&<span style={{fontSize:9.5,color:T.t4}}>{req.approvedDate}</span>}
                          </div>
                        )}
                        {req.status==="rejected"&&(
                          <span style={{fontSize:10.5,color:T.red,fontWeight:600}}>{t("common.rejected_2")}</span>
                        )}
                      </div>
                    </div>
                    {/* Edit panel */}
                    {isEditing&&req.status==="pending"&&(
                      <div style={{borderTop:`1px solid ${T.bluM}`,background:T.bluL,padding:"12px 14px"}}>
                        <div style={{fontSize:11,fontWeight:700,color:T.blu,marginBottom:10}}>{t("finance.modify_payment_before_approving")}</div>
                        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
                          <div>
                            <label style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("finance.requested_amount")}</label>
                            <input readOnly value={"₹"+fmtN(req.originalAmt??req.amount)} style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:12,color:T.t4,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                          </div>
                          <div>
                            <label style={{fontSize:10,fontWeight:600,color:T.blu,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("finance.approve_amount")}</label>
                            <input type="number" value={editAmt} onChange={e=>setEditAmt(e.target.value)} placeholder={t("finance.enter_amount")}
                              style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1.5px solid ${T.blu}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                          </div>
                        </div>
                        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                          <div>
                            <label style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("common.reason")}</label>
                            <PickSelect value={editReason} onChange={e=>setEditReason(e.target.value)} style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}>
                              <option value="">{t("finance.pr_reason_select")}</option><option>{t("finance.partial_stock_available")}</option><option>{t("finance.budget_limit")}</option><option>{t("finance.price_negotiated")}</option><option>{t("finance.split_payment")}</option><option>{t("common.other")}</option>
                            </PickSelect>
                          </div>
                          <div>
                            <label style={{fontSize:10,fontWeight:600,color:T.t3,textTransform:"uppercase",letterSpacing:"0.5px",display:"block",marginBottom:4}}>{t("common.note")}</label>
                            <input type="text" value={editNote} onChange={e=>setEditNote(e.target.value)} placeholder={t("finance.optional_note")} style={{width:"100%",padding:"7px 10px",borderRadius:6,border:`1px solid ${T.b1}`,fontSize:12,color:T.t1,background:T.surface,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}}/>
                          </div>
                        </div>
                        <div style={{display:"flex",gap:7,justifyContent:"flex-end"}}>
                          <button onClick={()=>setEditReqId(null)} style={{padding:"6px 14px",borderRadius:6,background:T.surface,border:`1px solid ${T.b1}`,fontSize:12,fontWeight:600,color:T.t3,cursor:"pointer"}}>{t("common.cancel")}</button>
                          <button disabled={editBusy} onClick={async()=>{
                            const newAmt=Number(editAmt);if(!newAmt||newAmt<=0) return;
                            // FIN-09: asli approve API — badli rakam + reason/note server tak (approveReq)
                            const remarks=[editReason,editNote.trim()].filter(Boolean).join(" — ");
                            setEditBusy(true);
                            const ok=await approveReq(req.id,{amount:newAmt,remarks});
                            setEditBusy(false);
                            if(ok) setEditReqId(null);
                          }} style={{padding:"6px 14px",borderRadius:6,background:T.blu,color:"white",fontSize:12,fontWeight:700,border:"none",cursor:editBusy?"wait":"pointer",opacity:editBusy?0.7:1,display:"flex",alignItems:"center",gap:5}}>
                            <IcThumbUp size={13} color="white"/>{t("finance.approve_number", { Number: Number(editAmt)?"₹"+fmtN(Number(editAmt)):"..." })}</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {payReqs.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("finance.no_payment_requests_found")}</div>}
              </div>{/* /scrollable */}
            </div>
          </div>
        )}
        {/* PENDING PAYMENTS TAB */}
        {tab==="pending"&&(
          <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
            {/* Toolbar */}
            <div style={{background:T.surface,borderRadius:8,padding:"9px 14px",marginBottom:10,border:`1px solid ${T.b1}`,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0,gap:10}}>
              <div style={{fontSize:14,fontWeight:700,color:T.t1,whiteSpace:"nowrap"}}>{t("finance.pending_payments")}</div>
              <div style={{position:"relative",flex:1,maxWidth:380}}>
                <span style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={13} color={T.t4}/></span>
                <input value={searchPend} onChange={e=>setSearchPend(e.target.value)}
                  placeholder={t("finance.search_by_no_type_party_amount")}
                  style={{width:"100%",height:30,padding:"0 28px 0 28px",borderRadius:7,border:`1.5px solid ${searchPend?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:searchPend?T.bluL:T.surface}}/>
                {searchPend&&<button onClick={()=>setSearchPend("")} style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:T.t4,padding:2,display:"flex",alignItems:"center"}} title={t("common.clear")}><IcX size={12}/></button>}
              </div>
              <div style={{display:"flex",gap:7,alignItems:"center"}}>
                {cFinExport&&<button onClick={dlPendCSV} style={{padding:"5px 10px",borderRadius:6,background:T.grnL,border:`1px solid ${T.grnM}`,color:T.grn,fontSize:11,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}><IcDown size={12} color={T.grn}/> {t("common.excel")}</button>}
                {cFinExport&&<button onClick={dlPendPDF} style={{padding:"5px 10px",borderRadius:6,background:T.redL,border:`1px solid ${T.redM}`,color:T.red,fontSize:11,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}><IcDown size={12} color={T.red}/> PDF</button>}
              </div>
            </div>

            {/* Table — cols: Invoice No | Type | Party Name | Invoice Amt | Balance Due | Due Date | Priority | Action */}
            {(()=>{
              // Sort helper
              const sortFn=(a,b)=>{
                const {col,dir}=sortPend;
                const mul=dir==="asc"?1:-1;
                if(col==="overdue") return ((b.overdue?1:0)-(a.overdue?1:0))*mul;
                if(col==="amount") return (a.amount-b.amount)*mul;
                if(col==="date") return ((a.date||"")>(b.date||"")? 1:-1)*mul;
                if(col==="priority"){
                  const pw={High:3,Medium:2,Low:1};
                  const ap=a.overdue?"High":a.type==="pr"?"Medium":"Low";
                  const bp=b.overdue?"High":b.type==="pr"?"Medium":"Low";
                  return (pw[ap]-pw[bp])*mul;
                }
                if(col==="party") return ((a.party||"")>(b.party||"")? 1:-1)*mul;
                return 0;
              };
              const SortHdr=({label,col,align="left"})=>{
                const active=sortPend.col===col;
                const dir=sortPend.dir;
                return(
                  <span onClick={()=>setSortPend(s=>({col,dir:s.col===col&&s.dir==="asc"?"desc":"asc"}))}
                    style={{fontSize:9,fontWeight:700,color:active?T.blu:T.t4,textTransform:"uppercase",
                      letterSpacing:"0.3px",textAlign:align,cursor:"pointer",display:"flex",
                      alignItems:"center",gap:3,justifyContent:align==="right"?"flex-end":"flex-start",
                      userSelect:"none"}}>
                    {label}
                    <span style={{fontSize:9,opacity:active?1:0.3}}>{active&&dir==="asc"?"↑":"↓"}</span>
                  </span>
                );
              };
              const COLS="90px 110px 1fr 100px 100px 110px 90px 110px";
              const q=searchPend.trim().toLowerCase();
              const filtered=[...pendPmts].filter(pmt=>{
                if(chipPend==="Overdue" && !pmt.overdue) return false;
                const days = pmt.daysToDue;
                if(chipPend==="Due in 7d"  && !(!pmt.overdue && days != null && days >= 0 && days <= 7))  return false;
                if(chipPend==="Due in 15d" && !(!pmt.overdue && days != null && days >= 0 && days <= 15)) return false;
                if(chipPend==="Due in 30d" && !(!pmt.overdue && days != null && days >= 0 && days <= 30)) return false;
                if(!q) return true;
                // Universal search: stitch every visible column into a haystack
                const typeLabel=pmt.type==="pr"?"approved pr":
                  pmt.subType==="subcon"?"sub-con":
                  pmt.subType==="staff"?"staff":
                  pmt.party?.toLowerCase().includes("labour")?"labour":"vendor";
                const pri=pmt.overdue?"high":pmt.priority||(pmt.type==="pr"?"medium":"low");
                const hay=[pmt.no,typeLabel,pmt.party,pmt.amount,pmt.date,pri,pmt.overdue?"overdue":"upcoming"].join(" ").toLowerCase();
                return hay.includes(q);
              }).sort(sortFn);
              return(
              <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
                {/* Sticky header */}
                <div style={{display:"grid",gridTemplateColumns:COLS,padding:"7px 14px",background:T.surfaceB,borderBottom:`2px solid ${T.b1}`,position:"sticky",top:0,zIndex:10,gap:6,flexShrink:0}}>
                  <SortHdr label={t("finance.invoice_no")} col="no"/>
                  <SortHdr label={t("common.type")} col="type"/>
                  <SortHdr label={t("finance.party_name")} col="party"/>
                  <SortHdr label={t("finance.invoice_amt")} col="amount" align="right"/>
                  <SortHdr label={t("finance.balance_due")} col="amount" align="right"/>
                  <SortHdr label={t("common.due_date")} col="date"/>
                  <SortHdr label={t("common.priority")} col="priority"/>
                  <span style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{t("finance.action")}</span>
                </div>
                <div style={{flex:1,overflowY:"auto"}}>
                {filtered.map((pmt,i)=>{
                  const pri=pmt.overdue?"High":pmt.priority||pmt.type==="pr"?"Medium":"Low";
                  const pm=pri==="High"?{c:T.red,bg:T.redL}:pri==="Medium"?{c:T.amb,bg:T.ambL}:{c:T.grn,bg:T.grnL};
                  // Type label
                  const _it=pmt.itemType||"Settlement";
                  const typeLabel=pmt.type==="pr"?"Approved PR":
                    pmt.type==="settlement"?(_it.charAt(0).toUpperCase()+_it.slice(1)):
                    pmt.subType==="subcon"?"Sub-Con":
                    pmt.subType==="staff"?"Staff":
                    pmt.party?.toLowerCase().includes("labour")?"Labour":"Vendor";
                  const typeC=pmt.type==="pr"?{c:T.grn,bg:T.grnL}:
                    pmt.type==="settlement"?{c:T.blu,bg:T.bluL}:
                    typeLabel==="Sub-Con"?{c:T.slt,bg:T.sltL}:
                    typeLabel==="Staff"?{c:T.pur,bg:T.purL}:{c:T.amb,bg:T.ambL};
                  return(
                    <div key={pmt.id}
                      style={{display:"grid",gridTemplateColumns:COLS,padding:"10px 14px",gap:6,borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:i%2===0?T.surface:"#FAFBFD",borderLeft:pmt.overdue?`3px solid ${T.red}`:"3px solid transparent",transition:"background 0.1s"}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.bluL+"66"}
                      onMouseLeave={e=>e.currentTarget.style.background=i%2===0?T.surface:"#FAFBFD"}>
                      {/* Invoice No */}
                      <span><span style={{fontSize:11,fontWeight:600,color:T.blu,background:T.bluL,padding:"2px 7px",borderRadius:5,border:`1px solid ${T.bluM}`}}>{pmt.no}</span></span>
                      {/* Type — dot + muted text */}
                      <span style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:11,fontWeight:500,color:T.t3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:"100%"}}><span style={{width:6,height:6,borderRadius:"50%",background:typeC.c,flexShrink:0}}/>{typeLabel}</span>
                      {/* Party Name (+ "against" sub-line for settlements) */}
                      <div style={{minWidth:0}}>
                        <div style={{fontSize:12.5,color:T.t1,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{pmt.party||"—"}</div>
                        {pmt.type==="settlement"&&pmt.against&&pmt.costAgainstType&&pmt.costAgainstType!=="company"&&(
                          <div style={{fontSize:9.5,color:T.t4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>against {pmt.against} · {pmt.costAgainstType}</div>
                        )}
                      </div>
                      {/* Invoice Amt */}
                      <span style={{fontSize:12.5,color:T.t2,textAlign:"right",fontWeight:500}}>₹{fmtN(pmt.amount)}</span>
                      {/* Balance Due */}
                      <span style={{fontSize:13,fontWeight:800,color:T.red,textAlign:"right"}}>₹{fmtN(pmt.amount)}</span>
                      {/* Due Date */}
                      <div>
                        <div style={{fontSize:12,color:pmt.overdue?T.red:T.t2,fontWeight:pmt.overdue?700:400}}>{pmt.date||"—"}</div>
                        <div style={{fontSize:9.5,color:pmt.overdue?T.red:T.grn,fontWeight:600}}>{pmt.overdue?"OVERDUE":t("finance.upcoming")}</div>
                      </div>
                      {/* Priority — plain muted text (High stays red) */}
                      <span style={{fontSize:11,fontWeight:500,color:pri==="High"?T.red:T.t3,whiteSpace:"nowrap"}}>{pri}</span>
                      {/* Action — Pay + Extend + Close */}
                      {(()=>{
                        if(pmt.type==="settlement"){
                          // Phase 1: settlement is visible + payable-pending. The actual
                          // Pay routing (vendor cash + against-party contra) is Phase 2.
                          if(!cFinCreate) return null;
                          return (
                            <button onClick={()=>{ setSettleAcct(""); setSettleDate(todayISO()); setSettleMop("Cash"); setSettleNote(""); setSettlePay(pmt); }}
                              title={t("finance.record_payment")}
                              style={{padding:"5px 9px",borderRadius:5,background:T.blu,color:"white",border:"none",cursor:"pointer",fontSize:10.5,fontWeight:700,display:"flex",alignItems:"center",gap:3}}>
                              <IcSend size={9} color="white"/> {t("finance.pay")}
                            </button>
                          );
                        }
                        const sourceKind = pmt.type==="pr"?"pr":"bill";
                        const sourceId = pmt.type==="pr"
                          ? parseInt(String(pmt.id).replace(/^pr-/,""))
                          : pmt.id;
                        const refresh = ()=>{ refreshPayReqs(); refreshPendPmts(); };
                        const onExtend = async ()=>{
                          const cur = pmt.dueDateRaw ? new Date(pmt.dueDateRaw).toISOString().slice(0,10) : todayISO();
                          const newDate = await window.promptAsync(t("finance.extend_no_due_date_enter_new", { no: pmt.no }), cur);
                          if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
                          try {
                            const r = await api.post(`/finance/pending-payments/${sourceKind}/${sourceId}/extend`, { new_date:newDate });
                            if (r?.success===false) { window.alert(r.message||"Extend failed"); return; }
                            refresh();
                          } catch(e) { window.alert(e?.message||"Network error"); }
                        };
                        const onClose = async ()=>{
                          // Bina payment band = cancel — wajah zaroori (server 3 akshar se kam par 400).
                          const reason = await window.promptAsync({ message: t("finance.close_reason_prompt", { no: pmt.no }), multiline: true, cancelLabel: t("common.cancel") });
                          if (reason == null) return;
                          if (String(reason).trim().length < 3) { window.alert(t("transaction_detail.delete_reason_short")); return; }
                          try {
                            const r = await api.post(`/finance/pending-payments/${sourceKind}/${sourceId}/close`, { reason: String(reason).trim() });
                            if (r?.success===false) { window.alert(r.message||"Close failed"); return; }
                            refresh();
                          } catch(e) { window.alert(e?.message||"Network error"); }
                        };
                        return (
                          <div style={{display:"flex",gap:4,alignItems:"center"}}>
                            {cFinCreate&&<button onClick={()=>openTxn("Payment Made",pmt.party,null,{kind:sourceKind,id:sourceId,amount:pmt.amount,label:pmt.no})}
                              title={t("finance.record_payment")}
                              style={{padding:"5px 9px",borderRadius:5,background:T.blu,color:"white",border:"none",cursor:"pointer",fontSize:10.5,fontWeight:700,display:"flex",alignItems:"center",gap:3}}>
                              <IcSend size={9} color="white"/> {t("finance.pay")}
                            </button>}
                            {cFinEdit&&<button onClick={onExtend} title={t("finance.extend_due_date")}
                              style={{padding:"5px 7px",borderRadius:5,background:T.ambL,color:T.amb,border:`1px solid ${T.ambM}`,cursor:"pointer",fontSize:10.5,fontWeight:700,display:"flex",alignItems:"center"}}>
                              <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round"><path d="M19 4H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2zM16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/></svg>
                            </button>}
                            {cFinEdit&&<button onClick={onClose} title={t("finance.close_without_paying")}
                              style={{padding:"5px 7px",borderRadius:5,background:T.surfaceB,color:T.t3,border:`1px solid ${T.b1}`,cursor:"pointer",fontSize:10.5,fontWeight:700,display:"flex",alignItems:"center"}}>
                              <IcX size={11} color={T.t3}/>
                            </button>}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
                {filtered.length===0&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("finance.no_pending_payments")}</div>}
                </div>
                {/* Total footer */}
                {filtered.length>0&&(
                  <div style={{display:"grid",gridTemplateColumns:COLS,padding:"9px 14px",gap:6,background:"#EEF2FF",borderTop:`2px solid ${T.b1}`,flexShrink:0}}>
                    <span style={{gridColumn:"1/4",fontSize:12,fontWeight:700,color:T.t1}}>{t("finance.total_outstanding_filtered_items", { filtered: filtered.length })}</span>
                    <span/>
                    <span style={{fontSize:13,fontWeight:800,color:T.red,textAlign:"right"}}>₹{fmtN(filtered.reduce((s,p)=>s+p.amount,0))}</span>
                    <span/><span/><span/>
                  </div>
                )}
              </div>
              );
            })()}
          </div>
        )}

        {/* Wallet Approvals moved to central Pending Approvals drawer (Finance column). */}

        {/* ══ EQUIPMENT REVIEW TAB ══ */}
        {tab==="equipment_review"&&(
          <div style={{flex:1,overflowY:"auto",padding:"2px 2px 8px"}}>
            {/* Summary bar */}
            {!equipReviewLoading && equipReview.length > 0 && (()=>{
              const totVal=equipReview.reduce((s,r)=>s+Number(r.total_amount||0),0);
              const rateCnt=equipReview.filter(r=>r.approval_status==="pending"&&Number(r.rate_changed)===1).length;
              const stat=[
                {l:t("finance.pending_review"),v:equipReview.length,c:T.blu,bg:T.bluL,brd:T.bluM},
                {l:t("common.total_value"),v:`₹${fmtN(totVal)}`,c:T.t1,bg:T.surfaceB,brd:T.b1},
                {l:t("finance.rate_approvals"),v:rateCnt,c:rateCnt>0?T.amb:T.t4,bg:rateCnt>0?T.ambL:T.surfaceB,brd:rateCnt>0?T.ambM:T.b1},
              ];
              return(
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:12}}>
                  {stat.map((s,i)=>(
                    <div key={i} style={{padding:"11px 16px",background:s.bg,borderRadius:10,border:`1px solid ${s.brd}`}}>
                      <div style={{fontSize:10,color:T.t4,fontWeight:700,textTransform:"uppercase",letterSpacing:".5px",marginBottom:4}}>{s.l}</div>
                      <div style={{fontSize:20,fontWeight:800,color:s.c,lineHeight:1}}>{s.v}</div>
                    </div>
                  ))}
                </div>
              );
            })()}
            {equipReviewLoading && (
              <div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("finance.loading_equipment_usage")}</div>
            )}
            {!equipReviewLoading && equipReview.length === 0 && (
              <div style={{background:T.surface,borderRadius:12,border:`1px solid ${T.b1}`,padding:"56px 20px",textAlign:"center"}}>
                <div style={{width:52,height:52,borderRadius:"50%",background:T.grnL,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 14px"}}>
                  <IcChk size={26} color={T.grn}/>
                </div>
                <div style={{fontSize:15,fontWeight:700,color:T.t1}}>{t("finance.all_caught_up")}</div>
                <div style={{fontSize:12.5,color:T.t4,marginTop:6}}>{t("finance.no_equipment_usage_entries_pending_review")}</div>
              </div>
            )}
            {!equipReviewLoading && equipReview.map(row=>{
              const routeOf = (r) => {
                const route = r.finance_confirmed_route || r.suggested_route || "";
                if (route === "vendor") return { label: t("finance.rental_against_vendor"), party: equipParties.find(p=>p.id===r.vendor_id)?.name || r.vendor_party_name || "" };
                if (route === "subcon_against") return { label: t("finance.subcon_against"), party: equipParties.find(p=>p.id===r.subcon_id)?.name || r.subcon_party_name || "" };
                if (route === "owned") return { label: t("finance.owned_equipment"), party: "" };
                if (route === "site_exp") return { label: t("finance.site_expense"), party: equipParties.find(p=>p.id===r.vendor_id)?.name || r.vendor_party_name || "" };
                return { label: route || "—", party: "" };
              };
              const r = routeOf(row);
              const mode = row.measurement_mode || "hourly";
              // 'trip' aur 'km' pehle chup-chaap "Fixed" dikhte the — review
              // karne wale ko wo basis hi galat dikhta tha jis par wo paisa
              // pass kar raha hai.
              const q = Number(row.hours_or_days) || 0;
              const dur = mode === "hourly" ? `${q} hr`
                : mode === "daily" ? `${q} day${q > 1 ? "s" : ""}`
                : mode === "km"   ? `${q} km`
                : mode === "trip" ? `${q} trip${q > 1 ? "s" : ""}`
                : "Fixed";
              const isRateBlocking = row.approval_status === "pending" && Number(row.rate_changed) === 1;
              const isEditingRoute = equipRouteEdit && equipRouteEdit.usageId === row.id;
              const acting = equipActing === row.id;
              // These used to swallow every failure in an empty catch, so a
              // rejected route change looked identical to a successful one.
              const doConfirm = async () => {
                setEquipActing(row.id);
                try {
                  const r = await api.post(`/equipment/usage/${row.id}/confirm`, {});
                  if (r?.success === false) window.alert(r.message || "Confirm failed");
                } catch(e){ window.alert(e?.message || "Network error"); }
                setEquipActing(null);
                loadEquipReview();
                refreshPendPmts();   // confirmed → pending settlement appears immediately
              };
              const doApproveRate = async () => {
                setEquipActing(row.id);
                try {
                  const r = await api.post(`/equipment/usage/${row.id}/approve-rate`, {});
                  if (r?.success === false) window.alert(r.message || "Approve failed");
                } catch(e){ window.alert(e?.message || "Network error"); }
                setEquipActing(null);
                loadEquipReview();
              };
              const doRejectRate = async () => {
                setEquipActing(row.id);
                try {
                  const r = await api.post(`/equipment/usage/${row.id}/reject-rate`, {});
                  if (r?.success === false) window.alert(r.message || "Reject failed");
                } catch(e){ window.alert(e?.message || "Network error"); }
                setEquipActing(null);
                loadEquipReview();
              };
              const submitRouteChange = async () => {
                if (!equipRouteEdit) return;
                setEquipActing(row.id);
                try {
                  const rc = await api.post(`/equipment/usage/${row.id}/change-route`, {
                    route: equipRouteEdit.route,
                    vendor_id: equipRouteEdit.route === "vendor" || equipRouteEdit.route === "site_exp"
                      ? (equipRouteEdit.vendor_id || null) : null,
                    subcon_id: equipRouteEdit.route === "subcon_against" ? (equipRouteEdit.subcon_id || null) : null,
                  });
                  // Route change must land before confirm — confirming on a
                  // failed change would lock the row to the wrong ledger.
                  if (rc?.success === false) {
                    window.alert(rc.message || "Route change failed");
                    setEquipActing(null);
                    return;
                  }
                  const rf = await api.post(`/equipment/usage/${row.id}/confirm`, {});
                  if (rf?.success === false) window.alert(rf.message || "Confirm failed");
                } catch(e){ window.alert(e?.message || "Network error"); setEquipActing(null); return; }
                setEquipActing(null);
                setEquipRouteEdit(null);
                loadEquipReview();
                refreshPendPmts();   // confirmed → pending settlement appears immediately
              };
              const accent=isRateBlocking?T.amb:T.blu;
              return (
                <div key={row.id} style={{background:T.surface,borderRadius:12,border:`1px solid ${T.b1}`,borderLeft:`4px solid ${accent}`,padding:"14px 18px",marginBottom:10,boxShadow:"0 1px 4px rgba(0,0,0,0.05)"}}>
                  <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:14,flexWrap:"wrap"}}>
                    <div style={{flex:1,minWidth:240,display:"flex",gap:12}}>
                      {/* Icon avatar */}
                      <div style={{width:40,height:40,borderRadius:10,background:T.sltL,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                        <IcProc size={20} color={T.slt}/>
                      </div>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:5,flexWrap:"wrap"}}>
                          <div style={{fontSize:14.5,fontWeight:700,color:T.t1}}>{row.equipment_name || `Equipment #${row.equipment_id||""}`}</div>
                          <span style={{fontSize:11,color:T.t3,padding:"2px 9px",background:T.sltL,borderRadius:20,fontWeight:600}}>{dur}</span>
                          {isRateBlocking
                            ? <span style={{fontSize:9.5,fontWeight:800,color:T.amb,background:T.ambL,border:`1px solid ${T.ambM}`,padding:"2px 8px",borderRadius:20,textTransform:"uppercase",letterSpacing:".4px"}}>{t("finance.rate_approval")}</span>
                            : <span style={{fontSize:9.5,fontWeight:800,color:T.blu,background:T.bluL,border:`1px solid ${T.bluM}`,padding:"2px 8px",borderRadius:20,textTransform:"uppercase",letterSpacing:".4px"}}>{t("common.pending")}</span>}
                        </div>
                        <div style={{fontSize:12,color:T.t3,marginBottom:4,display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
                          <span style={{fontWeight:600,color:T.t2}}>{row.project_name || t("finance.unknown_project")}</span>
                          <span style={{color:T.b2}}>·</span>{row.created_by_name || t("finance.unknown_user")}
                          <span style={{color:T.b2}}>·</span>{row.usage_date || ""}
                        </div>
                        <div style={{marginTop:8,display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
                          <span style={{fontSize:11.5,color:T.blu,background:T.bluL,padding:"4px 10px",borderRadius:20,fontWeight:600,border:`1px solid ${T.bluM}`}}>{t("finance.suggests_labelr", { label: r.label, r: r.party ? ` — ${r.party}` : "" })}</span>
                        </div>
                        {isRateBlocking && (
                          <div style={{marginTop:10,padding:"8px 12px",background:T.ambL,border:`1px solid ${T.amb}55`,borderRadius:6,fontSize:12,color:T.amb,fontWeight:600}}>{t("finance.rate_number_master_number2_needs_approval", { Number: Number(row.rate_used||0).toLocaleString(), Number2: Number(row.master_default_rate||0).toLocaleString() })}</div>
                        )}
                      </div>
                    </div>
                    <div style={{textAlign:"right",minWidth:130,padding:"4px 0"}}>
                      <div style={{fontSize:20,fontWeight:800,color:T.t1,lineHeight:1,fontVariantNumeric:"tabular-nums"}}>₹{Number(row.total_amount||0).toLocaleString()}</div>
                      <div style={{fontSize:10,color:T.t4,marginTop:4,textTransform:"uppercase",letterSpacing:".5px"}}>{t("finance.total_amount")}</div>
                    </div>
                  </div>

                  {/* Route editor */}
                  {isEditingRoute && (
                    <div style={{marginTop:12,padding:"10px 12px",background:T.bluL,border:`1px solid ${T.blu}33`,borderRadius:8}}>
                      <div style={{fontSize:12,fontWeight:700,color:T.t1,marginBottom:8}}>{t("finance.change_route")}</div>
                      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>
                        {/* Keys MUST match routes/equipment.js PAYMENT_ROUTES.
                            "log_only" is not a route — it is a finance_status
                            set at entry time, and sending it here 400'd. */}
                        {[{k:"vendor",l:t("finance.rental_against_vendor")},{k:"subcon_against",l:t("finance.subcon_against")},{k:"owned",l:t("finance.owned_equipment")},{k:"site_exp",l:t("finance.site_expense")}].map(o=>(
                          <button key={o.k} onClick={()=>setEquipRouteEdit({...equipRouteEdit,route:o.k})}
                            style={{
                              padding:"6px 12px",borderRadius:6,border:`1.5px solid ${equipRouteEdit.route===o.k?T.blu:T.b1}`,
                              background:equipRouteEdit.route===o.k?T.surface:"transparent",
                              color:equipRouteEdit.route===o.k?T.blu:T.t2,fontSize:11.5,fontWeight:600,cursor:"pointer",
                            }}>{o.l}</button>
                        ))}
                      </div>
                      {(equipRouteEdit.route === "vendor" || equipRouteEdit.route === "site_exp") && (
                        <PickSelect value={equipRouteEdit.vendor_id || ""} onChange={e=>setEquipRouteEdit({...equipRouteEdit,vendor_id:e.target.value?parseInt(e.target.value,10):null})}
                          style={{width:"100%",height:34,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,background:T.surface,outline:"none",fontFamily:"inherit"}}>
                          <option value="">{equipRouteEdit.route === "site_exp" ? t("finance.no_payee_site_cash") : t("finance.select_vendor")}</option>
                          {equipParties.filter(p=>equipHasRole(p,["material_vendor","equipment_vendor","equipment","vendor","supplier","material vendor","material supplier","transporter"])).map(p=>(
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </PickSelect>
                      )}
                      {equipRouteEdit.route === "subcon_against" && (
                        <PickSelect value={equipRouteEdit.subcon_id || ""} onChange={e=>setEquipRouteEdit({...equipRouteEdit,subcon_id:e.target.value?parseInt(e.target.value,10):null})}
                          style={{width:"100%",height:34,padding:"0 10px",borderRadius:6,border:`1.5px solid ${T.b1}`,fontSize:12.5,background:T.surface,outline:"none",fontFamily:"inherit"}}>
                          <option value="">{t("finance.select_sub_contractor")}</option>
                          {equipParties.filter(p=>equipHasRole(p,["subcontractor","subcon","sub-con"])).map(p=>(
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </PickSelect>
                      )}
                      <div style={{display:"flex",gap:6,justifyContent:"flex-end",marginTop:10}}>
                        <button onClick={()=>setEquipRouteEdit(null)} disabled={acting}
                          style={{padding:"7px 14px",borderRadius:6,border:`1.5px solid ${T.b1}`,background:T.surface,color:T.t2,fontSize:12,fontWeight:600,cursor:"pointer"}}>{t("common.cancel")}</button>
                        <button onClick={submitRouteChange} disabled={acting}
                          style={{padding:"7px 16px",borderRadius:6,background:T.blu,color:"white",border:"none",fontSize:12,fontWeight:700,cursor:"pointer",opacity:acting?0.6:1}}>
                          {acting ? t("common.saving") : t("finance.apply_confirm")}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  {!isEditingRoute && (
                    <div style={{display:"flex",gap:8,justifyContent:"flex-end",marginTop:12,flexWrap:"wrap"}}>
                      {/* Roles & Access (5 Oct 2026, faisla 3): rate ka faisla
                          Equipment row se hat kar Finance → CREATE (strict) par —
                          baaki ke liye button hi nahi, sirf batate hain ki kiska
                          intezaar hai. Confirm / route badlo = Equipment APPROVE
                          (strict) ya purane role (admin / PM / accountant). */}
                      {isRateBlocking && !canAny("Finance","create",{strict:true}) ? (
                        <span style={{fontSize:11.5,color:T.t4}}>
                          ⏳ {t("finance.rate_waiting_finance_create")}
                        </span>
                      ) : (!isRateBlocking && !(canAny("Equipment","approve",{strict:true}) || canApproveAction({roles:["admin","super_admin","project_manager","accountant"]}))) ? (
                        <span style={{fontSize:11.5,color:T.t4}}>
                          ⏳ {t("finance.confirm_waiting_equipment_approve")}
                        </span>
                      ) : isRateBlocking ? (
                        <>
                          <button onClick={doRejectRate} disabled={acting}
                            style={{padding:"8px 16px",borderRadius:7,border:`1.5px solid ${T.red}`,background:T.redL,color:T.red,fontSize:12.5,fontWeight:700,cursor:"pointer",opacity:acting?0.6:1}}>
                           {t("finance.reject_rate")}
                          </button>
                          <button onClick={doApproveRate} disabled={acting}
                            style={{padding:"8px 16px",borderRadius:7,background:T.grn,color:"white",border:"none",fontSize:12.5,fontWeight:700,cursor:"pointer",opacity:acting?0.6:1}}>
                           {t("finance.approve_rate")}
                          </button>
                        </>
                      ) : (
                        <>
                          <button onClick={()=>setEquipRouteEdit({usageId:row.id,route:row.suggested_route||"vendor",vendor_id:row.vendor_id||null,subcon_id:row.subcon_id||null})} disabled={acting}
                            style={{padding:"8px 16px",borderRadius:7,border:`1.5px solid ${T.b2}`,background:T.surface,color:T.t2,fontSize:12.5,fontWeight:600,cursor:"pointer"}}>
                           {t("finance.change_route")}
                          </button>
                          <button onClick={doConfirm} disabled={acting}
                            style={{padding:"8px 18px",borderRadius:7,background:T.grn,color:"white",border:"none",fontSize:12.5,fontWeight:700,cursor:"pointer",opacity:acting?0.6:1}}>
                            {acting ? t("finance.working") : t("common.confirm")}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ══ UNBILLED GRN TAB ══ */}
        {tab==="unbilled_grn"&&(
          <div style={{flex:1,overflowY:"auto",padding:"14px 18px"}}>
          {/* Filter bar */}
          <div style={{background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`,padding:"8px 12px",marginBottom:12,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
            <span style={{fontSize:12,fontWeight:600,color:T.t2}}>{t("finance.filters")}</span>
            <PickSelect value={grnFilter.project} onChange={e=>setGrnFilter(p=>({...p,project:e.target.value}))}
              style={{height:30,padding:"0 8px",borderRadius:6,border:`1.5px solid ${grnFilter.project!=="All"?T.blu:T.b1}`,background:grnFilter.project!=="All"?T.bluL:T.surface,fontSize:11.5,color:grnFilter.project!=="All"?T.blu:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit"}}>
              <option value="All">{t("common.all_projects")}</option>
              {[...new Set(grnList.map(g=>g.project_name).filter(Boolean))].map(p=><option key={p}>{p}</option>)}
            </PickSelect>
            <PickSelect value={grnFilter.head} onChange={e=>setGrnFilter(p=>({...p,head:e.target.value}))}
              style={{height:30,padding:"0 8px",borderRadius:6,border:`1.5px solid ${grnFilter.head!=="All"?T.blu:T.b1}`,background:grnFilter.head!=="All"?T.bluL:T.surface,fontSize:11.5,color:grnFilter.head!=="All"?T.blu:T.t2,outline:"none",cursor:"pointer",fontFamily:"inherit"}}>
              <option value="All">{t("common.all_categories")}</option>
              {["Civil","Electrical","Plumbing","Finishing","Structural","Mechanical","Safety","General"].map(h=><option key={h}>{h}</option>)}
            </PickSelect>
            <div style={{position:"relative",flex:1,minWidth:160}}>
              <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.t4} strokeWidth={1.8} strokeLinecap="round" style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><path d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/></svg>
              <input value={grnFilter.material} onChange={e=>setGrnFilter(p=>({...p,material:e.target.value}))} placeholder={t("common.search_material")}
                style={{width:"100%",height:30,padding:"0 8px 0 27px",borderRadius:6,border:`1.5px solid ${grnFilter.material?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:grnFilter.material?T.bluL:T.surface}}/>
            </div>
            {(grnFilter.project!=="All"||grnFilter.head!=="All"||grnFilter.material)&&(
              <button onClick={()=>setGrnFilter({project:"All",material:"",head:"All"})}
                style={{fontSize:11,color:T.red,background:T.redL,border:`1px solid ${T.redM}`,borderRadius:5,padding:"3px 9px",cursor:"pointer"}}>{t("finance.clear")}</button>
            )}
          </div>

          {/* GRN List */}
          {grnLoading&&<div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("finance.loading_grn_data")}</div>}

          {!grnLoading&&grnList.length===0&&(
            <div style={{textAlign:"center",padding:"60px",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
              <div style={{fontSize:14,fontWeight:600,color:T.t3,marginBottom:4}}>{t("finance.no_grn_entries_found")}</div>
              <div style={{fontSize:12,color:T.t4}}>{t("finance.procurement_mein_grn_complete_hone_ke")}</div>
            </div>
          )}

          {!grnLoading&&grnList.length>0&&(()=>{
            const filtered=grnList.filter(g=>{
              if(grnFilter.project!=="All"&&g.project_name!==grnFilter.project) return false;
              if(grnFilter.material){
                const q=grnFilter.material.toLowerCase();
                const inVendor=(g.vendor_name||"").toLowerCase().includes(q);
                const inItems=(g.items||[]).some(it=>(it.description||"").toLowerCase().includes(q));
                if(!inVendor&&!inItems) return false;
              }
              return true;
            });

            if(filtered.length===0) return <div style={{textAlign:"center",padding:"40px",color:T.t4}}>{t("finance.no_grn_matches_filters")}</div>;

            // Vendor-wise grouping: collect every GRN under its vendor name,
            // flatten items with their parent-GRN ref for checkbox-driven billing.
            const groups={};
            filtered.forEach(g=>{
              const v=(g.vendor_name||"— Unknown Vendor —").trim()||"— Unknown Vendor —";
              if(!groups[v]) groups[v]={vendor:v,grns:[],items:[],hasOrphan:false,issues:[]};
              groups[v].grns.push(g);
              if(g.has_orphan_vendor_bills) groups[v].hasOrphan=true;
              // Site ne receive karte waqt jo problem darj ki thi — bill se
              // pehle dikhni chahiye, warna deduction ka mauka nikal jaata hai.
              const grnIssues=g.open_issues||[];
              if(grnIssues.length) groups[v].issues.push(...grnIssues);
              (g.items||[]).forEach((it,idx)=>{
                groups[v].items.push({
                  key:`${g.id}-${idx}`,
                  grn:g,
                  issues:grnIssues,
                  name:it.description||"—",
                  qty:parseFloat(it.received_qty)||0,
                  unit:it.unit||"",
                  // Dual-unit: billing-basis weight captured on the GRN line.
                  alt_qty:it.alt_qty!=null?parseFloat(it.alt_qty):null,
                  alt_unit:it.alt_unit||null,
                  alt_ratio:it.alt_ratio!=null?parseFloat(it.alt_ratio):null,
                  // Wazan dharam kate ki slip se aaya (routes/weighments.js) ya haath se.
                  alt_source:it.alt_source||null,
                  weigh:(g.weighments||[]).find(w=>w.grn_item_id===it.id)||null,
                  recvDate:g.received_date,
                  project:g.project_name||"—",
                  challan:g.challan_no||"",
                  grnNumber:g.grn_number,
                });
              });
            });
            const groupArr=Object.values(groups).sort((a,b)=>a.vendor.localeCompare(b.vendor));

            const fmtDate=d=>d?new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—";

            // When user clicks "Create Bill" we merge all ticked items into one
            // Material Purchase prefill. Metadata (challan/date/project/grnId)
            // is taken from the FIRST ticked item's parent GRN; if items span
            // multiple GRNs we surface that as an info banner inside the modal
            // (forceMultiGRN). Conflict check still runs against the first GRN.
            const buildPrefillFromSelected=(vendorName)=>{
              const grp=groups[vendorName];
              if(!grp) return null;
              const picked=grp.items.filter(it=>selectedUBItems.has(it.key));
              if(picked.length===0) return null;
              const primary=picked[0].grn;
              const uniqueGrnIds=[...new Set(picked.map(p=>p.grn.id))];
              const uniqueChallans=[...new Set(picked.map(p=>p.challan).filter(Boolean))];
              // Sirf un GRNs ke issue jo is bill me aa rahe hain. Ek GRN ke
              // do item tick ho to issue do baar na aaye, isliye id se unique.
              const seenIssue=new Set();
              const pickedIssues=picked.flatMap(p=>p.issues||[]).filter(i=>{
                if(seenIssue.has(i.id)) return false;
                seenIssue.add(i.id); return true;
              });
              return {
                issues:pickedIssues,
                // In GRN ki jo cheez tick nahi hui — bill ke baad bhi Unbilled me rahengi
                leftOver:grp.items.filter(it=>uniqueGrnIds.includes(it.grn.id)&&!selectedUBItems.has(it.key)).map(it=>it.name),
                grnNumber:primary.grn_number,
                grnId:primary.id,
                grnIds:uniqueGrnIds,
                receivedDate:primary.received_date,
                vendor:primary.vendor_name||"",
                challan:uniqueChallans.join(", ")||primary.challan_no||"",
                deliveryDate:primary.received_date?primary.received_date.split("T")[0]:"",
                project:primary.project_name||"",
                items:picked.map(p=>({
                  name:p.name,
                  qty:p.qty,
                  unit:p.unit||"Bag",
                  rate:"",
                  head:"Civil",
                  desc:p.grnNumber?`From ${p.grnNumber}`:"",
                  // Carry the SOURCE GRN id per row so backend can validate
                  // each line against its own GRN's balance (not the
                  // top-level primary grn_id which only covers row 1).
                  grn_id:p.grn?.id,
                  grn_number:p.grnNumber,
                  // Dual-unit billing basis, if the GRN captured a weight.
                  alt_qty:p.alt_qty,
                  alt_unit:p.alt_unit,
                  alt_ratio:p.alt_ratio,
                  alt_source:p.alt_source,
                })),
              };
            };

            const handleCreateBill=async(vendorName)=>{
              const prefill=buildPrefillFromSelected(vendorName);
              if(!prefill){alert(t("finance.pehle_kuch_items_tick_karo"));return;}
              const primary=groups[vendorName].items.find(it=>selectedUBItems.has(it.key))?.grn;
              try{
                const params=new URLSearchParams({
                  vendor:vendorName,
                  challan:primary?.challan_no||"",
                  grn_id:primary?.id||"",
                  project_id:primary?.project_id||"",
                });
                const cf=await api.get("/finance/check-bill-conflict?"+params.toString());
                if(cf?.success&&cf.data?.has_conflict){
                  setConflictData({...cf.data,prefill,vendorName});
                  return;
                }
              }catch(e){console.warn("conflict check failed:",e.message);}
              openTxn("Material Purchase Bill",vendorName,prefill);
              setSelectedUBItems(new Set());
            };

            const totalSelected=selectedUBItems.size;
            const totalItems=groupArr.reduce((s,g)=>s+g.items.length,0);

            return(
              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                {/* Compact summary line — plain text + selected count (only while picking) */}
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 2px 2px"}}>
                  <span style={{fontSize:11.5,color:T.t4,fontWeight:500}}>{groupArr.length} vendor{groupArr.length===1?"":"s"} · {totalItems} item{totalItems===1?"":"s"}</span>
                  {totalSelected>0&&(
                    <span style={{fontSize:11,color:T.blu,fontWeight:700,background:T.bluL,padding:"3px 10px",borderRadius:20,border:`1px solid ${T.bluM}`}}>
                      {totalSelected} selected
                    </span>
                  )}
                </div>

                {groupArr.map(grp=>{
                  const isOpen=expandedVendor===grp.vendor;
                  const selectedInGrp=grp.items.filter(it=>selectedUBItems.has(it.key)).length;
                  const allTicked=selectedInGrp===grp.items.length&&grp.items.length>0;
                  const someTicked=selectedInGrp>0&&!allTicked;
                  return(
                    <div key={grp.vendor} style={{background:T.surface,borderRadius:8,border:`1px solid ${grp.hasOrphan?T.ambM:T.b1}`,overflow:"hidden",boxShadow:"0 1px 3px rgba(0,0,0,0.04)"}}>
                      {grp.hasOrphan&&(
                        <div style={{padding:"5px 14px",background:T.ambL,borderBottom:`1px solid ${T.ambM}`,fontSize:10.5,color:T.amb,fontWeight:600,display:"flex",alignItems:"center",gap:5}}>
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>
                          <span>{t("finance.is_vendor_ke_kuch_bills_already")}</span>
                        </div>
                      )}
                      {grp.issues.length>0&&(
                        <div style={{padding:"6px 14px",background:T.redL,borderBottom:`1px solid ${T.redM}`,fontSize:10.5,color:T.red,fontWeight:600,display:"flex",alignItems:"flex-start",gap:6}}>
                          <span style={{flexShrink:0}}>⚠</span>
                          <span>{t("finance.is_vendor_ki_delivery_me_grp", { grp: grp.issues.length, v: " ", vnew: [...new Set(grp.issues.map(i=>issueTypeLabel(i.issue_type)))].join(" / ") })}</span>
                        </div>
                      )}
                      {/* Vendor row */}
                      <div onClick={()=>setExpandedVendor(isOpen?null:grp.vendor)}
                        style={{padding:"12px 14px",display:"flex",alignItems:"center",gap:12,cursor:"pointer",transition:"background 0.1s"}}
                        onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB}
                        onMouseLeave={e=>e.currentTarget.style.background=T.surface}>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontSize:13.5,fontWeight:700,color:T.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{grp.vendor}</div>
                          <div style={{fontSize:10.5,color:T.t4,marginTop:2}}>
                            {grp.grns.length} GRN{grp.grns.length===1?"":"s"}
                            {" · "}
                            {[...new Set(grp.grns.map(g=>g.project_name).filter(Boolean))].slice(0,2).join(", ")||"—"}
                            {[...new Set(grp.grns.map(g=>g.project_name).filter(Boolean))].length>2?", …":""}
                          </div>
                        </div>
                        {grp.issues.length>0&&(
                          <span title={t("finance.is_vendor_ki_delivery_me_open")}
                            style={{fontSize:10.5,color:T.red,fontWeight:700,background:T.redL,padding:"3px 9px",borderRadius:20,border:`1px solid ${T.redM}`,whiteSpace:"nowrap"}}>
                            ⚠ {grp.issues.length} issue
                          </span>
                        )}
                        {selectedInGrp>0&&(
                          <span style={{fontSize:10.5,color:T.blu,fontWeight:700,background:T.bluL,padding:"3px 9px",borderRadius:20,border:`1px solid ${T.bluM}`}}>
                            ✓ {selectedInGrp} ticked
                          </span>
                        )}
                        <span style={{background:T.purL,color:T.pur,fontSize:10.5,fontWeight:700,padding:"3px 10px",borderRadius:20,border:`1px solid ${T.pur}22`,whiteSpace:"nowrap"}}>
                          {grp.items.length} item{grp.items.length===1?"":"s"}
                        </span>
                        <span style={{color:T.t4,fontSize:14,transform:isOpen?"rotate(180deg)":"rotate(0deg)",transition:"transform 0.15s",display:"inline-block"}}>⌄</span>
                      </div>

                      {/* Expanded — checkbox list of items */}
                      {isOpen&&(
                        <div style={{borderTop:`1px solid ${T.b1}`,background:T.surfaceB,padding:"10px 14px"}}>
                          <div style={{fontSize:10,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".5px",marginBottom:8}}>{t("finance.select_material_received_vendor", { vendor: grp.vendor })}</div>
                          {/* Header w/ master checkbox */}
                          <div style={{display:"grid",gridTemplateColumns:"26px 1fr 90px 70px 60px 110px 100px",gap:6,padding:"6px 8px",background:T.surface,borderRadius:6,border:`1px solid ${T.b1}`,alignItems:"center"}}>
                            <input type="checkbox" checked={allTicked}
                              ref={el=>{if(el) el.indeterminate=someTicked;}}
                              onChange={e=>{
                                const next=new Set(selectedUBItems);
                                if(e.target.checked){grp.items.forEach(it=>next.add(it.key));}
                                else{grp.items.forEach(it=>next.delete(it.key));}
                                setSelectedUBItems(next);
                              }}
                              style={{cursor:"pointer",width:14,height:14,accentColor:T.blu}}/>
                            {["Material","Project","GRN #","Qty","Unit","Received"].map((h,i)=>(
                              <span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".4px",textAlign:i===3?"right":"left"}}>{h}</span>
                            ))}
                          </div>
                          {/* Item rows */}
                          {grp.items.map(it=>{
                            const ticked=selectedUBItems.has(it.key);
                            return(
                              <label key={it.key}
                                style={{display:"grid",gridTemplateColumns:"26px 1fr 90px 70px 60px 110px 100px",gap:6,padding:"7px 8px",borderBottom:`1px solid ${T.b1}`,alignItems:"center",cursor:"pointer",background:ticked?T.bluL+"55":"transparent",transition:"background 0.1s"}}>
                                <input type="checkbox" checked={ticked}
                                  onChange={()=>{
                                    const next=new Set(selectedUBItems);
                                    if(ticked) next.delete(it.key); else next.add(it.key);
                                    setSelectedUBItems(next);
                                  }}
                                  style={{cursor:"pointer",width:14,height:14,accentColor:T.blu}}/>
                                <span style={{fontSize:12,color:T.t1,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                                  {it.name}
                                  {it.weigh&&(
                                    <span title={t("weigh.bill_row_hint", { net: Math.round(Number(it.weigh.net_kg_share||0)).toLocaleString("en-IN"), vehicle: it.weigh.vehicle_no||"—" })}
                                      style={{marginLeft:6,fontSize:9.5,fontWeight:700,color:T.grn,background:T.grnL,border:`1px solid ${T.grnM}`,borderRadius:8,padding:"1px 6px"}}>
                                      ⚖️
                                    </span>
                                  )}
                                  {(it.issues||[]).length>0&&(
                                    <span title={(it.issues||[]).map(i=>`${issueTypeLabel(i.issue_type)}: ${i.note||""}`).join("\n")}
                                      style={{marginLeft:6,fontSize:9.5,fontWeight:700,color:T.red,background:T.redL,border:`1px solid ${T.redM}`,borderRadius:8,padding:"1px 6px"}}>
                                      ⚠ {it.issues.length}
                                    </span>
                                  )}
                                  {Number(it.grn?.part_billed)===1&&(
                                    <span title={t("finance.ub_part_tip",{n:(it.grn.billed_lines||[]).length,txn:(it.grn.part_txn_ids||[]).map(x=>"TXN-"+x).join(", ")})}
                                      style={{marginLeft:6,fontSize:9.5,fontWeight:700,color:T.amb,background:T.ambL,border:`1px solid ${T.ambM}`,borderRadius:8,padding:"1px 6px"}}>
                                      {t("finance.ub_part_chip")}
                                    </span>
                                  )}
                                </span>
                                <span style={{fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.project}</span>
                                <span style={{fontSize:11,color:T.blu,fontFamily:"monospace",fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{it.grnNumber}</span>
                                <span style={{fontSize:11.5,color:T.t2,fontWeight:700,textAlign:"right"}}>{it.qty}</span>
                                <span style={{fontSize:11,color:T.t3}}>{it.unit||"—"}</span>
                                <span style={{fontSize:10.5,color:T.t4}}>{fmtDate(it.recvDate)}</span>
                              </label>
                            );
                          })}
                          {/* Footer — Create Bill */}
                          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:10,paddingTop:10,borderTop:`1.5px solid ${T.b1}`}}>
                            <span style={{fontSize:11.5,color:T.t3}}>
                              {selectedInGrp>0?`${selectedInGrp} item${selectedInGrp===1?"":"s"} ticked — bill banayenge`:t("finance.select_items_above_to_bill_them")}
                            </span>
                            {cFinCreate&&<button disabled={selectedInGrp===0}
                              onClick={()=>handleCreateBill(grp.vendor)}
                              style={{padding:"7px 16px",borderRadius:7,background:selectedInGrp>0?T.blu:T.t4,color:"white",border:"none",cursor:selectedInGrp>0?"pointer":"not-allowed",fontSize:12,fontWeight:700,opacity:selectedInGrp>0?1:0.55,display:"flex",alignItems:"center",gap:5,whiteSpace:"nowrap"}}>
                             {t("finance.create_bill")}
                            </button>}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
        )}
        {/* SUBCONTRACTOR KE PAAS MATERIAL (Material Zimmedari, 14 Oct 2026) — sirf record */}
        {tab==="subcon_mat"&&<SubconMaterialPanel/>}
        {/* THEKEDAR BILL — NAAP TAIYAAR (Billing v2, 2 Nov 2026): sab project ke naap wale WO */}
        {tab==="subcon_measure"&&<div style={{padding:"14px 16px"}}><MeasureQueue title={t("stage_billing.queue_tab")}/></div>}
        {/* BILLED MATERIAL TAB ─────────────────────────────────────── */}
        {tab==="billed_mat"&&(
          <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
            {(()=>{
              const billRows = [];
              if (billedRows === null) return <div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("common.loading")}</div>;
              billedRows
                .filter(t => t.txnType === "material_purchase" && Array.isArray(t.items) && t.items.length > 0)
                .forEach(t => {
                  t.items.forEach((it, i) => {
                    billRows.push({
                      key: `${t.id}-${i}`,
                      date: t.date,
                      ds: t.ds,
                      vendor: t.party || "—",
                      project: t.project || "—",
                      material: it.item_name || it.item || it.name || it.description || "—",
                      qty: parseFloat(it.qty || it.quantity) || 0,
                      unit: it.unit || "",
                      rate: parseFloat(it.rate) || 0,
                      amount: parseFloat(it.amount || it.amt) || 0,
                      _txn: t,
                    });
                  });
                });
              billRows.sort((a, b) => (b.ds || 0) - (a.ds || 0));
              const search = txnSearch || "";
              const filtered = billRows.filter(r => {
                if (!search) return true;
                const q = search.toLowerCase();
                return (r.material||"").toLowerCase().includes(q) ||
                       (r.vendor||"").toLowerCase().includes(q) ||
                       (r.project||"").toLowerCase().includes(q);
              });
              const totalAmt = filtered.reduce((s, r) => s + r.amount, 0);
              return (
                <>
                  <div style={{background:T.surface,borderRadius:8,padding:"6px 10px",marginBottom:6,border:`1px solid ${T.b1}`,display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",flexShrink:0}}>
                    <div style={{position:"relative",flex:1,minWidth:200}}>
                      <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",lineHeight:0,pointerEvents:"none"}}><IcSrch size={13} color={T.t4}/></span>
                      <input value={txnSearch} onChange={e=>setTxnSearch(e.target.value)} placeholder={t("finance.search_material_vendor_or_project")}
                        style={{width:"100%",height:31,padding:"0 8px 0 27px",borderRadius:7,border:`1.5px solid ${txnSearch?T.blu:T.b1}`,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",background:txnSearch?T.bluL:T.surface}}/>
                    </div>
                    <span style={{fontSize:11,color:T.t4,whiteSpace:"nowrap"}}>{filtered.length} item{filtered.length===1?"":"s"} · ₹{fmtN(totalAmt)}</span>
                  </div>
                  <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column",background:T.surface,borderRadius:8,border:`1px solid ${T.b1}`}}>
                    <div style={{display:"grid",gridTemplateColumns:"80px 1.4fr 1.2fr 1.2fr 70px 60px 80px 100px",padding:"7px 14px",background:T.surfaceB,borderBottom:`2px solid ${T.b1}`,flexShrink:0,gap:6}}>
                      {["Date","Material","Vendor","Project","Qty","Unit","Rate","Amount"].map((h,i)=>(
                        <span key={i} style={{fontSize:9,fontWeight:700,color:T.t4,textTransform:"uppercase",letterSpacing:".3px",textAlign:i>=4?"right":"left"}}>{h}</span>
                      ))}
                    </div>
                    <div style={{flex:1,overflowY:"auto"}}>
                      {filtered.length===0 && <div style={{textAlign:"center",padding:"40px",color:T.t4,fontSize:13}}>{t("finance.no_billed_materials_yet")}</div>}
                      {filtered.map((r,i) => (
                        <div key={r.key} onClick={()=>{
                          // Pass which line item was clicked so the drawer
                          // can highlight + scroll to that exact row instead
                          // of letting the user wonder why both items appear.
                          setSelTxnHighlight({ item_name: r.material, amount: r.amount });
                          setSelTxn(r._txn);
                        }}
                          style={{display:"grid",gridTemplateColumns:"80px 1.4fr 1.2fr 1.2fr 70px 60px 80px 100px",padding:"8px 14px",gap:6,borderBottom:`1px solid ${T.b1}`,alignItems:"center",background:i%2===0?T.surface:"#FAFBFD",transition:"background 0.1s",cursor:"pointer"}}
                          onMouseEnter={e=>e.currentTarget.style.background=T.bluL+"66"}
                          onMouseLeave={e=>e.currentTarget.style.background=i%2===0?T.surface:"#FAFBFD"}>
                          <span style={{fontSize:11,color:T.t3,whiteSpace:"nowrap"}}>{r.date}</span>
                          <span style={{fontSize:12,color:T.t1,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{r.material}</span>
                          <span style={{fontSize:11.5,color:T.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{r.vendor}</span>
                          <span style={{fontSize:11,color:T.t3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{r.project}</span>
                          <span style={{fontSize:12,color:T.t1,textAlign:"right",fontWeight:600}}>{r.qty || "—"}</span>
                          <span style={{fontSize:11,color:T.t3,textAlign:"right"}}>{r.unit || "—"}</span>
                          <span style={{fontSize:11.5,color:T.t2,textAlign:"right"}}>{r.rate ? `₹${fmtN(r.rate)}` : "—"}</span>
                          <span style={{fontSize:12.5,fontWeight:700,color:T.t1,textAlign:"right"}}>₹{fmtN(r.amount)}</span>
                        </div>
                      ))}
                    </div>
                    {filtered.length > 0 && (
                      <div style={{display:"grid",gridTemplateColumns:"80px 1.4fr 1.2fr 1.2fr 70px 60px 80px 100px",padding:"9px 14px",gap:6,background:T.surfaceB,borderTop:`2px solid ${T.b2}`,flexShrink:0}}>
                        <span style={{gridColumn:"1 / 8",fontSize:12,fontWeight:700,color:T.t1}}>{t("finance.total_filtered_entrfiltered2", { filtered: filtered.length, filtered2: filtered.length===1?"y":"ies" })}</span>
                        <span style={{fontSize:13,fontWeight:800,color:T.blu,textAlign:"right"}}>₹{fmtN(totalAmt)}</span>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* Unbilled Drawer */}
      {showUB&&(<>
        <div onClick={()=>{setShowUB(false);setSelUBParty(null);}} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.35)",zIndex:220,backdropFilter:"blur(1px)"}}/>
        <div style={{position:"fixed",right:0,top:0,bottom:0,width:400,background:T.bg,zIndex:221,boxShadow:"-4px 0 24px rgba(0,0,0,0.14)",display:"flex",flexDirection:"column"}}>
          <div style={{background:T.surface,padding:"12px 14px",borderBottom:`1px solid ${T.b1}`,display:"flex",alignItems:"center",gap:10}}>
            <div style={{flex:1}}><div style={{fontSize:13.5,fontWeight:700,color:T.t1}}>{t("finance.unbilled_materials")}</div><div style={{fontSize:10,color:T.t4}}>{t("finance.received_but_not_yet_billed")}</div></div>
            <span style={{background:T.purL,color:T.pur,fontSize:10,fontWeight:700,padding:"2px 9px",borderRadius:20,border:`1px solid ${T.pur}33`}}>₹{fmt(UNBILLED_PARTIES.flatMap(p=>p.billItems||[]).reduce((s,i)=>s+i.amt,0))}</span>
            <button onClick={()=>{setShowUB(false);setSelUBParty(null);}} style={{background:"none",border:"none",cursor:"pointer",color:T.t4,display:"flex"}}><IcX size={15}/></button>
          </div>
          <div style={{flex:1,overflowY:"auto",padding:"8px"}}>
            {UNBILLED_PARTIES.map(p=>(
              <div key={p.id} style={{background:T.surface,borderRadius:8,marginBottom:6,border:`1px solid ${T.b1}`,overflow:"hidden"}}>
                <div onClick={()=>setSelUBParty(selUBParty?.id===p.id?null:p)} style={{padding:"10px 12px",display:"flex",alignItems:"center",gap:10,cursor:"pointer"}}
                  onMouseEnter={e=>e.currentTarget.style.background=T.surfaceB}
                  onMouseLeave={e=>e.currentTarget.style.background=T.surface}>
                  <div style={{flex:1}}><div style={{fontSize:12.5,fontWeight:600,color:T.t1}}>{p.name}</div><div style={{fontSize:10.5,color:T.t4}}>{p.project}</div></div>
                  <span style={{background:T.purL,color:T.pur,fontSize:10,fontWeight:600,padding:"2px 8px",borderRadius:20,border:`1px solid ${T.pur}22`}}>{p.items} item{p.items>1?"s":""}</span>
                  <IcDown size={13} color={T.t4}/>
                </div>
                {selUBParty?.id===p.id&&p.billItems&&(
                  <div style={{borderTop:`1px solid ${T.b1}`,background:T.surfaceB,padding:"8px 12px"}}>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 50px 60px 70px",gap:4,marginBottom:4}}>
                      {["Item","Qty","Rate","Amount"].map((h,i)=><span key={i} style={{fontSize:9.5,fontWeight:700,color:T.t4,textTransform:"uppercase"}}>{h}</span>)}
                    </div>
                    {p.billItems.map((it,ii)=>(
                      <div key={ii} style={{display:"grid",gridTemplateColumns:"1fr 50px 60px 70px",gap:4,padding:"5px 0",borderTop:`1px solid ${T.b1}`}}>
                        <span style={{fontSize:12,color:T.t1}}>{it.name}</span>
                        <span style={{fontSize:11.5,color:T.t3}}>{it.qty}</span>
                        <span style={{fontSize:11.5,color:T.t3}}>₹{it.rate}</span>
                        <span style={{fontSize:12,fontWeight:600,color:T.t1}}>₹{fmtN(it.amt)}</span>
                      </div>
                    ))}
                    <div style={{display:"flex",justifyContent:"space-between",marginTop:8,alignItems:"center"}}>
                      <span style={{fontSize:11.5,fontWeight:700,color:T.t1}}>{t("finance.total_fmtn", { fmtN: fmtN(p.billItems.reduce((s,i)=>s+i.amt,0)) })}</span>
                      {cFinCreate&&<button onClick={()=>openTxn("Material Purchase Bill",p.name)} style={{padding:"5px 12px",borderRadius:6,background:T.blu,color:"white",border:"none",cursor:"pointer",fontSize:11,fontWeight:700}}>{t("finance.create_bill_2")}</button>}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </>)}

      {/* ══ Add Party Modal ══ */}
      {showAddParty&&(
        <AddPartyModal
          onClose={()=>setShowAddParty(false)}
          onAdd={async(p)=>{
            try{
              const res=await api.post("/finance/parties",{name:p.name,type:p.type,roles:p.roles,
                ...(p.category_ids?{category_ids:p.category_ids}:{}),
                opening_balance:p.balance||0,balance_type:p.balType,phone:p.phone,city:p.city||""});
              if(res.success&&res.data){
                // Re-fetch so the row shows the live (signed) balance + derived
                // label, not the opening magnitude.
                refreshParties();
              }else{
                setMasterParties(prev=>[...prev,p]);
              }
            }catch(e){setMasterParties(prev=>[...prev,p]);}
            setShowAddParty(false);
          }}
        />
      )}

      {showAcctAccess&&<AccountAccessModal onClose={()=>setShowAcctAccess(false)}/>}
      {showWallet&&(
        <div style={{position:"fixed",inset:0,zIndex:300,background:"rgba(15,23,42,.45)",display:"flex",padding:"28px 36px"}}
          onClick={()=>{setShowWallet(false);refreshAll();}}>
          <div onClick={e=>e.stopPropagation()} style={{flex:1,display:"flex",flexDirection:"column",background:T.bg,borderRadius:12,overflow:"hidden",boxShadow:"0 20px 60px rgba(0,0,0,.3)"}}>
            <div style={{display:"flex",alignItems:"center",padding:"11px 16px",background:T.surface,borderBottom:`1px solid ${T.b1}`,flexShrink:0}}>
              <span style={{fontSize:14,fontWeight:700,color:T.t1,flex:1}}>{t("wallet_web.tab")}</span>
              <button onClick={()=>{setShowWallet(false);refreshAll();}} style={{border:"none",background:"none",fontSize:20,color:T.t4,cursor:"pointer",lineHeight:1}}>×</button>
            </div>
            <div style={{flex:1,display:"flex",overflow:"hidden",padding:14}}><TabWallet/></div>
          </div>
        </div>
      )}
      {/* ══ Create Transaction Modal ══ */}
      {createTxnType&&(
        <CreateTransactionModal
          type={createTxnType}
          preParty={createTxnParty}
          onClose={closeTxn}
          dbParties={masterParties}
          dbAccounts={activeAccounts}
          dbProjects={[...new Set([...apiProjects,...activeTxns.map(t=>t.project)].filter(Boolean))]}
          projectIdByName={projectIdByName}
          onSaved={handleTxnSaved}
          onPartyAdded={refreshParties}
          prefillGRN={prefillGRNData}
          settlesRef={settlesRef}
        />
      )}
      {showNewPR&&(
        <NewPRModal
          onClose={()=>setShowNewPR(false)}
          onSave={async()=>{await refreshPayReqs();}}
          dbParties={masterParties}
          dbProjects={[...new Set([...apiProjects,...activeTxns.map(t=>t.project)].filter(Boolean))]}
        />
      )}
      {showCExp&&<CompanyExpenseModal onClose={()=>setShowCExp(false)} onSaved={()=>{refreshTxns();refreshAccounts();}}/>}
      {showKharcha&&<CompanyKharchaModal accounts={apiAccounts} onClose={()=>{setShowKharcha(false);refreshTxns();}} onChanged={()=>{refreshTxns();refreshAccounts();loadWallets();}}/>}
      {showPCharge&&<PartyChargeModal onClose={()=>setShowPCharge(false)} onSaved={()=>{refreshTxns();}}/>}
      {showLoans&&<LoanRegisterModal onClose={()=>{setShowLoans(false);refreshTxns();}}/>}
      {showP2P&&(
        <P2PSettlementModal
          onClose={()=>setShowP2P(false)}
          dbParties={masterParties}
          dbProjects={[...new Set([...apiProjects,...activeTxns.map(t=>t.project)].filter(Boolean))]}
          pendingBills={pendBills}
          onSaved={async()=>{ await refreshTxns(); await refreshParties(); await refreshPendPmts(); }}
          onGoStaffWallets={()=>{ setShowAccPanel(true); setAccTab("wallets"); }}
        />
      )}
      {/* ══ Settlement Pay — simple modal (cash + contra routed on backend) ══ */}
      {settlePay&&(()=>{
        const onBehalf=settlePay.costAgainstType&&settlePay.costAgainstType!=="company"&&settlePay.against;
        const MOP_MAP={"Cash":"cash","Cheque":"cheque","Bank Transfer":"neft","UPI":"upi","NEFT":"neft"};
        const inStyle={width:"100%",padding:"9px 10px",borderRadius:8,border:`1.5px solid ${T.b1}`,fontSize:13,outline:"none",background:T.surface,color:T.t1,boxSizing:"border-box"};
        const lblStyle={fontSize:11,color:T.t4,marginBottom:5,fontWeight:600};
        const doPay=async()=>{
          setSettleBusy(true);
          try{
            const r=await api.post(`/finance/settlements/${settlePay.id}/pay`,{
              account_id:settleAcct||null,
              date:settleDate||undefined,
              mop:MOP_MAP[settleMop]||"cash",
              note:settleNote||undefined,
            });
            if(r?.success===false){window.alert(r.message||"Pay failed");setSettleBusy(false);return;}
            setSettlePay(null);setSettleBusy(false);
            refreshPendPmts();refreshParties();refreshAccounts();
          }catch(e){window.alert(e?.message||"Network error");setSettleBusy(false);}
        };
        return(
          <>
            <div onClick={()=>!settleBusy&&setSettlePay(null)} style={{position:"fixed",inset:0,background:"rgba(15,23,42,0.5)",zIndex:3000,backdropFilter:"blur(2px)"}}/>
            <div style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:"min(440px,92vw)",background:T.surface,borderRadius:12,zIndex:3001,boxShadow:"0 20px 60px rgba(0,0,0,0.3)",overflow:"hidden"}}>
              <div style={{padding:"14px 18px",borderBottom:`1px solid ${T.b1}`,fontSize:14,fontWeight:700,color:T.t1}}>{t("common.record_payment")}</div>
              <div style={{padding:"16px 18px"}}>
                {/* Payee + amount are locked — they come from the settlement (contra routing depends on them) */}
                <div style={{fontSize:11,color:T.t4,marginBottom:2,fontWeight:600}}>{t("finance.paid_to")}</div>
                <div style={{fontSize:13.5,color:T.t1,fontWeight:600,marginBottom:8}}>{settlePay.party}{settlePay.itemType?` · ${settlePay.itemType}`:""}</div>
                <div style={{fontSize:22,fontWeight:800,color:T.t1,marginBottom:10}}>₹{fmtN(settlePay.amount)}</div>
                {onBehalf&&(<div style={{fontSize:11.5,color:T.amb,background:T.ambL,padding:"8px 10px",borderRadius:8,marginBottom:12,lineHeight:1.4}}><Rich k="finance.party_ko_cash_jaayega_cost_against" params={{ party: settlePay.party, against: settlePay.against, costAgainstType: settlePay.costAgainstType }} /></div>)}
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12}}>
                  <div>
                    <div style={lblStyle}>{t("common.date")}</div>
                    <input type="date" value={settleDate} onChange={e=>setSettleDate(e.target.value)} style={inStyle}/>
                  </div>
                  <div>
                    <div style={lblStyle}>MOP</div>
                    <PickSelect value={settleMop} onChange={e=>setSettleMop(e.target.value)} style={inStyle}>
                      {["Cash","Cheque","Bank Transfer","UPI","NEFT"].map(m=><option key={m} value={m}>{m}</option>)}
                    </PickSelect>
                  </div>
                </div>
                <div style={lblStyle}>{t("finance.pay_from_account")}</div>
                <PickSelect value={settleAcct} onChange={e=>setSettleAcct(e.target.value)} style={{...inStyle,marginBottom:12}}>
                  <option value="">{t("finance.select_account")}</option>
                  {activeAccounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
                </PickSelect>
                <div style={lblStyle}>{t("common.note_optional")}</div>
                <input type="text" value={settleNote} onChange={e=>setSettleNote(e.target.value)} placeholder={t("finance.what_is_this_payment_for")} style={{...inStyle,marginBottom:16}}/>
                <PayWatchHint partyId={(masterParties||[]).find(p=>(p.name||"").toLowerCase().trim()===String(settlePay.party||"").toLowerCase().trim())?.id}
                  amount={settlePay.amount} date={settleDate} accountId={settleAcct} mop={MOP_MAP[settleMop]||"cash"} style={{marginBottom:12}}/>
                <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
                  <button onClick={()=>setSettlePay(null)} disabled={settleBusy} style={{padding:"9px 16px",borderRadius:8,border:`1px solid ${T.b1}`,background:T.surface,color:T.t2,fontWeight:600,cursor:"pointer",fontSize:13}}>{t("common.cancel")}</button>
                  <button onClick={doPay} disabled={settleBusy||!settleAcct} style={{padding:"9px 18px",borderRadius:8,border:"none",background:(settleBusy||!settleAcct)?T.t4:T.blu,color:"white",fontWeight:700,cursor:(settleBusy||!settleAcct)?"default":"pointer",fontSize:13}}>{settleBusy?t("finance.paying"):t("finance.confirm_pay")}</button>
                </div>
              </div>
            </div>
          </>
        );
      })()}
      {/* ══ Transaction Detail Drawer (Fin Activity + Party Ledger row click) ══ */}
      <TransactionDetailDrawer
        txn={selTxn}
        onClose={()=>{ setSelTxn(null); setSelTxnHighlight(null); }}
        onChanged={async()=>{ await refreshTxns(); await refreshPendPmts(); await refreshParties(); }}
        highlightItem={selTxnHighlight}
        onDownloadInvoice={(t)=>downloadInvoicePDF(t.refId, t.party||"")}
        onShareInvoice={(t)=>shareInvoice(t, t.party||"", "whatsapp")}
      />

      {tripBill&&(
        <TbBillDrawer id={tripBill.id} onClose={()=>setTripBill(null)}
          onLedgerEntry={()=>{ const x=tripBill.txn; setTripBill(null); setSelTxn(x); }}
          onChanged={async(msg)=>{
            // Bill badla / hata — ledger (aur party ka balance) dobara; hatne par hari line.
            if(msg) setTripBillFlash(msg);
            const pid=selParty?.id!=null?selParty.id:(tripBill.txn&&tripBill.txn.party_id);
            await Promise.all([pid!=null?loadPartyLedger(pid):null,refreshParties(),refreshTxns()]);
          }} />
      )}

      {/* ══ Bill Conflict Warning Modal ══ */}
      {conflictData && (
        <BillConflictModal
          data={conflictData}
          onCancel={()=>setConflictData(null)}
          onViewExisting={async(txnId)=>{
            // Dikhne wale page me ho to wahi, warna id se laao (FIN-30: poori list ab nahi aati)
            let t = activeTxns.find(x=>x.id===txnId);
            if (!t) { try { const r = await api.get("/finance/transactions?fields=list&ids="+txnId); if (r?.success && r.data?.[0]) t = mapTxn(r.data[0]); } catch(_) {} }
            if (t) setSelTxn(t);
            setConflictData(null);
          }}
          onForceNew={(reason)=>{
            const prefill = { ...conflictData.prefill, forceDuplicate: true, forceReason: reason };
            const vendor = conflictData.vendorName || "";
            setConflictData(null);
            openTxn("Material Purchase Bill", vendor, prefill);
          }}
        />
      )}

      {/* Shimmer CSS */}
      <style>{`
        @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        @keyframes fadeSlideIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}
        @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
      `}</style>
    </div>
  );
}

export default FinanceModule;
// Named export so ProjectDetailPage's Party tab can reuse the same
// full-featured Create Transaction modal (with bank account, MOP,
// duplicate-payment guard, GRN-link logic etc.) — passing lockParty
// + lockProject to keep those fields read-only when invoked from
// inside a specific project's context.
export { CreateTransactionModal };

// ── Subcontractor ke paas material (14 Oct 2026, Material Zimmedari) ──
// Store issue jahan party (subcontractor) + zimmedar laga: abhi kitna Baaki
// aur Kami / Kharab (approve hua), issue rate se kitne ka. SIRF RECORD — bill
// me apne aap kuch nahi katta (Prafull). Finance module ka apna panel.
function SubconMaterialPanel(){
  const [rows,setRows]=useState(null);
  const [all,setAll]=useState(false);
  const [err,setErr]=useState("");
  useEffect(()=>{
    setRows(null);
    api.get("/material-custody?party_only=1"+(all?"&status=all":""))
      .then(r=>{ if(r.success){setRows(r.data||[]);setErr("");} else {setRows([]);setErr(r.message||"");} })
      .catch(e=>{setRows([]);setErr(e.message);});
  },[all]);
  const byParty={};
  for(const r of rows||[]){
    const k=r.custody_party_id; const g=byParty[k]||(byParty[k]={name:r.party_name,baaki:0,kami:0,lines:[]});
    g.baaki+=Number(r.baaki_value)||0; g.kami+=Number(r.kami_value)||0;
    for(const l of r.lines) if(l.baaki>0||l.kami>0) g.lines.push({...l,issue_no:r.issue_no,project:r.project_name,who:r.custodian_name,days:r.days});
  }
  const groups=Object.values(byParty).sort((a,b)=>(b.baaki+b.kami)-(a.baaki+a.kami));
  const inr=(n)=>"₹"+Math.round(Number(n)||0).toLocaleString("en-IN");
  return (
    <div style={{flex:1,overflowY:"auto",padding:"14px 18px"}}>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
        <div style={{fontSize:12,color:"#6B7280",flex:1}}>{t("custody.fin_hint")}</div>
        <label style={{fontSize:12,display:"flex",gap:5,alignItems:"center",cursor:"pointer"}}>
          <input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>{t("custody.show_closed")}
        </label>
      </div>
      {err&&<div style={{color:"#DC2626",fontSize:12,marginBottom:8}}>{err}</div>}
      {rows===null&&<div style={{color:"#9CA3AF",fontSize:12}}>{t("common.loading")}</div>}
      {rows&&groups.length===0&&!err&&<div style={{color:"#9CA3AF",fontSize:12,textAlign:"center",padding:24}}>{t("custody.fin_empty")}</div>}
      {groups.map(g=>(
        <div key={g.name} style={{border:"1px solid #E5E7EB",borderRadius:10,marginBottom:12,overflow:"hidden",background:"white"}}>
          <div style={{display:"flex",gap:12,alignItems:"center",padding:"10px 12px",background:"#F8F9FB",borderBottom:"1px solid #E5E7EB"}}>
            <b style={{fontSize:13,color:"#111827",flex:1}}>{g.name}</b>
            <span style={{fontSize:12,color:"#D97706",fontWeight:700}}>{t("custody.fin_baaki",{amt:inr(g.baaki)})}</span>
            <span style={{fontSize:12,color:"#DC2626",fontWeight:700}}>{t("custody.fin_kami",{amt:inr(g.kami)})}</span>
          </div>
          <div className="gbf-box">
          <table className="gbf gbf-c1" style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead><tr style={{color:"#9CA3AF",textAlign:"left"}}>
              {["custody.col_issue","common.material","custody.col_baaki","custody.col_kami","custody.col_rate","custody.zimmedar","custody.col_since"].map(k=><th key={k} style={{padding:"6px 10px",fontWeight:600}}>{t(k)}</th>)}
            </tr></thead>
            <tbody>{g.lines.map(l=>(
              <tr key={l.id} style={{borderTop:"1px solid #F1F5F9"}}>
                <td style={{padding:"6px 10px"}}>{l.issue_no}<div style={{fontSize:10.5,color:"#9CA3AF"}}>{l.project}</div></td>
                <td style={{padding:"6px 10px"}}>{l.material_name}</td>
                <td style={{padding:"6px 10px"}}>{l.baaki} {l.unit} <span style={{color:"#9CA3AF"}}>{inr(l.value_baaki)}</span></td>
                <td style={{padding:"6px 10px"}}>{l.kami} {l.unit} <span style={{color:"#9CA3AF"}}>{inr(l.value_kami)}</span></td>
                <td style={{padding:"6px 10px"}}>{inr(l.rate)}</td>
                <td style={{padding:"6px 10px"}}>{l.who}</td>
                <td style={{padding:"6px 10px"}}>{t("custody.days_n",{n:l.days})}</td>
              </tr>))}</tbody>
          </table>
          </div>
        </div>
      ))}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
// GRN — site aur godown ka EK form (web)
// ----------------------------------------------------------------
// Pehle site ka GRN (Project → Material → Record GRN) aur godown ka GRN
// (Warehouse → Material In) do alag form the, aur har naya feature ek me
// pahunchta tha doosre me nahi — godown GRN me na photo thi, na billing
// weight, na challan ki rok. Ab dono yahi component chalate hain; farq sirf
// `dest` ka hai:
//   { type: "project",   projectId, projectName }
//   { type: "warehouse", warehouseId, warehouseName }
//
// Sach me alag sirf do cheezein hain, aur wo yahin sambhali gayi hain:
//   • godown me har item par Rate — FIFO ke liye, kyunki godown aage
//     project ko issue karta hai aur usi rate se kharcha lagta hai
//   • "ordered" ka srot — site par procurement ki MR, godown me warehouse
//     MR ke items (components/grn/grnData.js)
//
// Dharam kate ki tolai: jis ordered material ki gadi kaante par tul chuki
// hai, uski row par ⚖️ chip aata hai aur GRN ke saath tolai jud jaati hai.
//
// Parent footer ka "Submit GRN" ref se submitDirect() bulata hai.
//
// Photo (10 Oct 2026, E): teen tile — Vendor challan · Rec slip (+ no.) ·
// Gadi / material — GrnPhotoTiles (./GrnPhotoBox) khud rakhta hai, har tile
// ki apni Photo Settings. Pehle parent ek photos list deta tha.
// ════════════════════════════════════════════════════════════════
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import PickSelect from "../PickSelect";
import api from "../../config/api";
import LibrarySelect from "../LibrarySelect";
import GrnIssueBlock from "../GrnIssueBlock";
import DualUnitToggle from "./DualUnitToggle";
import { GrnPhotoTiles } from "./GrnPhotoBox";
import WeighChip from "./WeighChip";
import { loadOrderedLines } from "./grnData";
import { istDay, dueOf, shortDay, countChips, defaultChip, groupByVendor, lockedVendor, pickedLines } from "./grnOrdered";
import { loadWeighments, indexOpenLines, suggestedQty, fmtKg, loadLibUnits, unitOptions, loadStockUnits, stockConv, stockKey, loadUnitCards } from "./weigh";
import { GrnStockRow, grnStockPayload, grnStockMissing } from "../UnitConv";
import { T } from "../../modules/shared/tokens";
import { t, Rich } from "../../i18n";

// Purani likhi list — sirf tab jab Library → Units khaali ho / na aaye (D.1).
export const UNITS_MR = ["Bags", "MT", "Nos", "Loads", "Sqft", "Mtrs", "Kg", "Sheets", "Ltrs", "Cu.m", "Ton", "RFT", "Brass"];
const today = () => new Date().toLocaleDateString("en-CA");
const inpS = { width: "100%", padding: "6px 9px", borderRadius: 6, border: "1.5px solid " + T.b1, fontSize: 12, outline: "none", boxSizing: "border-box", fontFamily: "inherit" };
const lblS = { fontSize: 9.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", display: "block", marginBottom: 3 };
const altOf = (d) => ({
  alt_qty: d?.altOn && Number(d.alt_qty) > 0 ? parseFloat(d.alt_qty) : null,
  alt_unit: d?.altOn && Number(d.alt_qty) > 0 && d.alt_unit ? d.alt_unit : null,
});

const GrnReceive = forwardRef(function GrnReceive({
  dest, mode, meUser,
  hasOtherPending, onReceived, onSavingChange, onDoneCount, onOrderedCount,
}, ref) {
  const isWh = dest?.type === "warehouse";
  const phRef = useRef(null);   // teen photo tile (10 Oct 2026, E)
  const [lines, setLines] = useState([]);
  const [weigh, setWeigh] = useState({ byMr: {}, byWhItem: {}, byName: {}, trucks: [] });
  // Gadi-wise GRN (28 Sep 2026): jo gadi kaante par tul chuki par yahan utri
  // nahi, uski list — "Is gadi ka GRN karo" par sirf USI gadi ka material
  // neeche rehta hai, challan aur qty bhare aate hain, kaante par jo "challan
  // se kam" dikha tha uska Short issue tick ke saath GRN par bhi banta hai.
  const [showTrucks, setShowTrucks] = useState(false);
  const [truckFor, setTruckFor] = useState(null);     // grn_weighments.id
  const [shortTick, setShortTick] = useState({});     // { [weighment line id]: true }
  const [lib, setLib] = useState([]);
  // Library → Units, aur is jagah ka stock kis unit me hai (10 Oct 2026, D).
  const [uoms, setUoms] = useState([]);
  const [stockU, setStockU] = useState({});
  // Unit card (19 Oct 2026) — order wali line ka material site par abhi nahi
  // hai to bhi card chahiye (pehli receipt par "Stock kis unit me").
  const [ucards, setUcards] = useState({});
  const [grnRows, setGrnRows] = useState({});         // { lineKey: { received_qty, rate, dual } }
  const [vendorMeta, setVendorMeta] = useState({});   // { vendor: { challan, date, received_by } }
  const [rowIssues, setRowIssues] = useState({});     // { lineKey: [...] }
  const [done, setDone] = useState([]);                // received line keys (this session)
  // Ordered ke 3 step (27 Oct 2026, ./grnOrdered.js): tick wali line (ek hi vendor ki —
  // ek GRN = ek challan), khula vendor card, 'list' (step 1 + 2) ya 'review' (step 3).
  // Chip / khoj yaad nahi rehte.
  const [pick, setPick] = useState({});               // { lineKey: true }
  const [oq, setOq] = useState("");
  const [chip, setChip] = useState(null);             // null = list aate hi default (Late › Aaj › Sab)
  const [openV, setOpenV] = useState(null);
  const [step, setStep] = useState("list");
  const [info, setInfo] = useState({});               // line ka MR / PO no. + maangne wala (chhupa)
  const [saving, setSaving] = useState(false);
  const blankRow = () => ({ id: Date.now() + Math.random(), item_name: "", qty: "", unit: "Bags", rate: "" });
  const [dGlobal, setDGlobal] = useState({ vendor: "", challan: "", date: today(), received_by: "" });
  const [dRows, setDRows] = useState([blankRow()]);
  const [dIssues, setDIssues] = useState([]);

  const setBusy = (v) => { setSaving(v); onSavingChange && onSavingChange(v); };
  const destKey = isWh ? "wh:" + dest?.warehouseId : "p:" + dest?.projectId;

  const reloadLines = async () => {
    const ls = await loadOrderedLines(dest);
    setLines(ls);
    onOrderedCount && onOrderedCount(ls.length);
  };
  const reloadWeigh = async () => setWeigh(indexOpenLines(await loadWeighments(dest, "all")));

  useEffect(() => {
    reloadLines(); reloadWeigh();
    api.get("/library/materials").then(r => { if (r?.success) setLib(r.data || []); }).catch(() => {});
    loadLibUnits().then(setUoms);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destKey]);
  // Direct ke liye stock ki unit — sheet khulte hi ek baar, save ke baad dobara
  // (pehli receipt hi naye material ki stock unit banati hai).
  const reloadStockU = () => loadStockUnits(dest).then(setStockU);
  useEffect(() => {
    reloadStockU();   // Direct aur order wali dono lines (unit card, 19 Oct 2026)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destKey, mode]);
  useEffect(() => {
    if (isWh || !lines.length) return;
    let alive = true;
    loadUnitCards(lines.map((l) => l.material)).then((r) => { if (alive) setUcards(r || {}); });
    return () => { alive = false; };
  }, [lines, isWh]);
  const ucardOf = (name) => ((ucards[stockKey(name)] || {}).card) || null;
  const convOf = (r) => stockConv(stockU[stockKey(r.item_name)], r.unit, r.qty, r.factor);
  useEffect(() => { onDoneCount && onDoneCount(done.length); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [done.length]);

  const trucks = weigh.trucks || [];
  const truck = truckFor ? trucks.find(x => x.trip.id === truckFor) || null : null;
  // Gadi-wise mode me chip aur GRN ka jod USI gadi ki line se — pehli gadi se nahi.
  const truckLineFor = (l) => (truck ? truck.lines.find(x => (l.kind === "mr" ? x.mr_id === l.mrId : x.wh_mr_item_id === l.whMrItemId)) || null : null);
  const hitFor = (l) => { const tl = truckLineFor(l); return tl ? { line: tl, trip: truck.trip } : ((l.kind === "mr" ? weigh.byMr[l.mrId] : weigh.byWhItem[l.whMrItemId]) || null); };
  const moreFor = (l) => Math.max(0, ((l.kind === "mr" ? (weigh.allByMr || {})[l.mrId] : (weigh.allByWhItem || {})[l.whMrItemId]) || []).length - 1);
  const inTruck = (l) => !truck || !!truckLineFor(l);
  // Gadi ki jo line yahan kisi row se nahi milti (order list me nahi, ya bina
  // order ka maal) — wo Direct tab se utarti hai.
  const orphanLines = () => (truck ? truck.lines.filter(x => !lines.some(l => (l.kind === "mr" ? x.mr_id === l.mrId : x.wh_mr_item_id === l.whMrItemId))) : []);
  const pickTruck = (tr) => {
    setTruckFor(tr.trip.id); setShowTrucks(false);
    const q = {}; const tick = {}; const vendors = new Set();
    for (const x of tr.lines) {
      const l = lines.find(y => (y.kind === "mr" ? x.mr_id === y.mrId : x.wh_mr_item_id === y.whMrItemId));
      if (l) { vendors.add(l.vendor || ""); const v = suggestedQty({ line: x, trip: tr.trip }, l.unit); if (v != null) q[l.key] = { received_qty: String(v) }; }
      if (x.is_short) tick[x.id] = true;
    }
    setGrnRows(r => { const n = { ...r }; for (const k of Object.keys(q)) n[k] = { ...(n[k] || {}), ...q[k] }; return n; });
    // Gadi ki line apne aap tick (ek gadi = ek vendor), us vendor ka card khula.
    setPick(Object.fromEntries(Object.keys(q).map(k => [k, true])));
    if (vendors.size) setOpenV([...vendors][0]);
    if (tr.trip.challan_no) setVendorMeta(m => { const n = { ...m }; for (const v of vendors) if (!(n[v] && n[v].challan)) n[v] = { ...(n[v] || {}), challan: tr.trip.challan_no }; return n; });
    setShortTick(tick);
  };
  const leaveTruck = () => { setTruckFor(null); setShortTick({}); };
  // Gadi-wise GRN ke baad: kaante par jo "challan se kam" dikha tha, uska Short
  // issue GRN par bhi — jab tak aadmi ne tick nahi hataya (server wahi note
  // likhta hai jo tolai ke screen ka "Short issue banao" likhta hai).
  const shortIssuesForTruck = async () => {
    if (!truck) return;
    for (const x of truck.lines) {
      if (shortTick[x.id]) await api.post(`/weighments/${truck.trip.id}/short-issue`, { line_id: x.id }).catch(() => null);
    }
    leaveTruck();
  };
  const truckCard = (tr) => {
    const w = tr.trip; const closed = w.status === "Closed";
    return (
      <div key={w.id} style={{ background: T.surface, border: "1px solid " + T.b1, borderLeft: "3px solid " + (closed ? T.grn : T.amb), borderRadius: 8, padding: "9px 12px", marginTop: 7 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: T.t1, fontFamily: "monospace" }}>{w.vehicle_no || "—"}</span>
          <span style={{ fontSize: 10, fontWeight: 700, color: closed ? T.grn : T.amb, background: closed ? T.grnL : T.ambL, padding: "1px 8px", borderRadius: 10 }}>{t(closed ? "weigh.closed" : "weigh.in_transit")}</span>
          {w.vendor_name && <span style={{ fontSize: 11, color: T.t3 }}>{w.vendor_name}</span>}
          <span style={{ flex: 1 }} />
          <button type="button" onClick={() => pickTruck(tr)} style={{ padding: "6px 12px", borderRadius: 6, border: "none", background: T.blu, color: "#fff", fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{t("weigh.truck_grn")}</button>
        </div>
        {tr.lines.map(x => (
          <div key={x.id} style={{ fontSize: 11, color: T.t2, marginTop: 3 }}>
            <b style={{ color: T.t1 }}>{x.material_name}</b>
            {x.challan_qty ? " · " + t("weigh.challan_line", { qty: Number(x.challan_qty), unit: x.challan_unit || x.order_unit || "" }) : ""}
            {closed && Number(x.net_kg_share) > 0 ? " · " + t("weigh.net_short") + " " + fmtKg(x.net_kg_share) : ""}
            {x.is_short && <span style={{ color: T.red, fontWeight: 700 }}> · {t("weigh.chip_short", { pct: x.short_pct })}</span>}
          </div>
        ))}
        <div style={{ fontSize: 10.5, color: T.t4, marginTop: 3 }}>
          {(w.gross_slip_no || w.tare_slip_no) ? t("weigh.slip_no_short") + " " + (w.gross_slip_no || w.tare_slip_no) : ""}
          {w.challan_no ? ((w.gross_slip_no || w.tare_slip_no) ? " · " : "") + t("weigh.challan_no") + " " + w.challan_no : ""}
          {w.pending_unload && w.open_hours > 0 ? " · " + t("weigh.open_since", { h: w.open_hours }) : ""}
        </div>
      </div>
    );
  };
  const libFind = (name) => lib.find(m => (m.name || "").trim().toLowerCase() === String(name || "").trim().toLowerCase());
  const afterSave = (info) => { reloadLines(); reloadWeigh(); onReceived && onReceived(info); };

  // ── ORDERED: vendor ke card → tick → ek delivery (ek GRN = ek vendor) ──
  const visible = useMemo(() => lines.filter(l => !done.includes(l.key) && inTruck(l)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, done, truckFor, weigh]);
  const oToday = istDay();
  const counts = countChips(visible, oToday, oq);
  // List aate hi ek baar: Late ho to Late, warna Aaj, warna Sab.
  useEffect(() => {
    if (chip === null && visible.length) setChip(defaultChip(countChips(visible, istDay())));
  }, [chip, visible]);
  const cards = groupByVendor(visible, { today: oToday, chip: chip || "sab", q: oq });
  const lockV = lockedVendor(visible, pick);
  const sel = pickedLines(visible, pick);
  // Tick = poora pending (gadi ne qty bhari ho to wahi); untick = qty khaali.
  const togglePick = (l) => {
    const on = !pick[l.key];
    setPick(p => { const n = { ...p }; if (on) n[l.key] = true; else delete n[l.key]; return n; });
    setGrnRows(r => {
      const cur = (r[l.key] || {}).received_qty;
      return { ...r, [l.key]: { ...(r[l.key] || {}), received_qty: on ? (Number(cur) > 0 ? cur : String(l.pending)) : "" } };
    });
  };

  const receiveVendor = async () => {
    const vendor = lockV;
    if (vendor === null || saving) return;
    const meta = vendorMeta[vendor] || {};
    if (!meta.challan || !meta.challan.trim()) { alert(t("common.challan_number_required")); return; }
    const target = sel;
    if (!target.length) { alert(t("material.kam_se_kam_ek_material_ka")); return; }
    const noQty = target.find(l => !(Number((grnRows[l.key] || {}).received_qty || 0) > 0));
    if (noQty) { alert(t("grn_ord.need_qty", { item: noQty.material })); return; }
    // Site: pending se zyada qty sirf "Zyada maal aaya" tick + wajah ke saath —
    // server bhi yahi maangta hai (MAT-08). Godown ka MR baaki se zyada leta hi nahi.
    const overNoReason = !isWh && target.find(l => {
      const row = grnRows[l.key] || {};
      return (parseFloat(row.received_qty) || 0) > l.pending + 0.0005 && !(row.excess && String(row.excessReason || "").trim());
    });
    if (overNoReason) { alert(t("material.zyada_maal_tick_ya_qty_theek_karo", { item: overNoReason.material })); return; }
    // Unit card: order ki unit stock se alag aur pakka pul nahi → stock me kitna aaya, likhna zaroori.
    const noStockQty = target.find(l => {
      if (isWh && l.kind !== "po") return false;
      const row = grnRows[l.key] || {};
      return grnStockMissing(stockU[stockKey(l.material)], ucardOf(l.material), l.unit, row.received_qty, row.stockx);
    });
    if (noStockQty) { alert(t("unitcard.need_stock_qty", { material: noStockQty.material })); return; }
    const receivedBy = meta.received_by !== undefined ? meta.received_by : (meUser?.name || "");
    const date = meta.date || today();
    setBusy(true);
    // Ek photo kai GRN par jaati hai (har MR / store MR ka apna GRN) — isliye
    // teeno tile ka upload poora hone ka intezaar, peeche chadhna nahi (E).
    const ph = phRef.current;
    if (ph && !(await ph.ready({ wait: true }))) { setBusy(false); return; }
    const pb = ph ? ph.body() : {};
    let ok = 0; const okKeys = []; const fails = []; let dup = null; let recvIssue = false; let photoMsg = "";
    const noteDup = (w) => { if (w && w.rec_slip_dup && !dup) dup = w.rec_slip_dup; if (w && w.receiving_issue) recvIssue = true; };
    if (!isWh) {
      // Site: har MR ka apna GRN (mark-received) — pehle jaisa hi.
      for (const l of target) {
        const row = grnRows[l.key] || {};
        const hit = hitFor(l);
        const isOver = (parseFloat(row.received_qty) || 0) > l.pending + 0.0005;
        try {
          const res = await api.patch("/procurement/mrs/" + l.mrId + "/mark-received", {
            challan_no: meta.challan.trim(),
            received_qty: parseFloat(row.received_qty) || 0,
            allow_excess: isOver || undefined,
            excess_reason: isOver ? String(row.excessReason || "").trim() : undefined,
            received_date: date,
            received_by: receivedBy || undefined,
            ...pb,
            ...altOf(row.dual),
            issues: (rowIssues[l.key] || []).length ? rowIssues[l.key] : null,
            weighment_line_id: hit ? hit.line.id : null,
            unit_card: true,
            ...grnStockPayload(stockU[stockKey(l.material)], ucardOf(l.material), l.unit, row.received_qty, row.stockx),
          });
          if (res.success) { ok++; okKeys.push(l.key); setDone(p => [...p, l.key]); noteDup(res.weighment); }
          else {
            fails.push(`${l.material}: ${res.message || "—"}`);
            // Photo ki rok har MR par wahi — aage bhejna bekaar, wahi tile laal.
            if (ph && ph.fail(res)) { photoMsg = res.message || ""; break; }
          }
        } catch (e) { fails.push(`${l.material}: ${e.message}`); }
      }
    } else {
      // Store ka PO (9 Oct 2026): ek PO ki lines ek GRN me — rate PO ka, stock
      // + FIFO batch + Finance ka GRN + PO line server par (POST /warehouse/po/:id/grn).
      const byPo = {};
      for (const l of target) if (l.kind === "po") (byPo[l.poId] ||= []).push(l);
      for (const poId of Object.keys(byPo)) {
        const ls = byPo[poId];
        const issues = ls.flatMap(l => rowIssues[l.key] || []);
        try {
          const res = await api.post(`/warehouse/po/${poId}/grn`, {
            warehouse_id: dest?.warehouseId || undefined,
            challan_no: meta.challan.trim(), received_date: date,
            received_by: receivedBy || null,
            ...pb,
            issues: issues.length ? issues : null,
            unit_card: true,
            items: ls.map(l => {
              const row = grnRows[l.key] || {};
              const hit = hitFor(l);
              return { po_item_id: l.poItemId, received_qty: parseFloat(row.received_qty) || 0, ...altOf(row.dual),
                weighment_line_id: hit ? hit.line.id : null,
                ...grnStockPayload(stockU[stockKey(l.material)], ucardOf(l.material), l.unit, row.received_qty, row.stockx) };
            }),
          });
          if (res.success) { ok += ls.length; okKeys.push(...ls.map(l => l.key)); setDone(p => [...p, ...ls.map(l => l.key)]); noteDup(res.weighment); }
          else {
            fails.push(`${ls[0].label}: ${res.message || "—"}`);
            if (ph && ph.fail(res)) { photoMsg = res.message || ""; break; }
          }
        } catch (e) { fails.push(`${ls[0].label}: ${e.message}`); }
      }
      // Godown: ek warehouse MR ke saare item ek GRN me.
      const byMr = {};
      for (const l of target) if (l.kind !== "po") (byMr[l.whMrId] ||= []).push(l);
      for (const mrId of Object.keys(byMr)) {
        const ls = byMr[mrId];
        const issues = ls.flatMap(l => rowIssues[l.key] || []);
        try {
          const res = await api.post(`/warehouse/mr/${mrId}/grn`, {
            challan: meta.challan.trim(), vendor: ls[0].vendor || null, date,
            received_by: receivedBy || null,
            ...pb,
            issues: issues.length ? issues : null,
            items: ls.map(l => {
              const row = grnRows[l.key] || {};
              const hit = hitFor(l);
              return {
                id: l.whMrItemId, name: l.material, unit: l.unit,
                received_qty: parseFloat(row.received_qty) || 0,
                rate: row.rate !== undefined && row.rate !== "" ? Number(row.rate) || 0 : l.rate,
                ...altOf(row.dual),
                weighment_line_id: hit ? hit.line.id : null,
              };
            }),
          });
          if (res.success) { ok += ls.length; okKeys.push(...ls.map(l => l.key)); setDone(p => [...p, ...ls.map(l => l.key)]); noteDup(res.data && res.data.weighment); }
          else {
            fails.push(`${ls[0].label}: ${res.message || "—"}`);
            if (ph && ph.fail(res)) { photoMsg = res.message || ""; break; }
          }
        } catch (e) { fails.push(`${ls[0].label}: ${e.message}`); }
      }
    }
    setRowIssues(p => { const n = { ...p }; target.forEach(l => { delete n[l.key]; }); return n; });
    // Jo utar gayi unki tick hati; sab ho gayi to wapas list (vendor ki baaki line pending hi).
    setPick(p => { const n = { ...p }; okKeys.forEach(k => { delete n[k]; }); return n; });
    if (okKeys.length === target.length) setStep("list");
    if (ok > 0) await shortIssuesForTruck();
    // Is delivery ki photo ho gayi — agli delivery apni photo legi. Dohra rec
    // slip ho to peela hint tile ke neeche rehta hai.
    if (ok > 0 && ph) ph.done(null, { dup, receivingIssue: recvIssue });
    setBusy(false);
    afterSave({ mode: "ordered", ok });
    if (fails.length) alert(photoMsg && ok === 0 ? photoMsg : t("grn.partial_errors", { ok, total: target.length, errors: fails.join("\n") }));
  };

  // ── DIRECT: bina order ke, ek vendor, ek challan ─────────────────
  const submitDirect = async () => {
    if (saving) return;
    if (!dGlobal.vendor) { alert(t("material.vendor_select_karo")); return; }
    if (!dGlobal.challan) { alert(t("material.challan_number_daalo")); return; }
    const valid = dRows.filter(r => r.item_name && Number(r.qty) > 0);
    if (!valid.length) { alert(t("material.kam_se_kam_ek_material_qty")); return; }
    // Store: har line Library ka material (5 Dec 2026) — warna server naya bana deta.
    const offLib = isWh && valid.find(r => !libFind(r.item_name));
    if (offLib) { alert(t("grn.pick_from_library", { name: offLib.item_name })); return; }
    // Unit stock wali se alag (wazan nahi) aur "1 {unit} = kitne {stock}" khaali →
    // yahin rok, row par laal (10 Oct 2026, D.4). Server bhi yahi rokta hai.
    const needRow = valid.find(r => (convOf(r) || {}).need);
    if (needRow) {
      setDRows(rs => rs.map(x => (x.item_name && Number(x.qty) > 0 && (convOf(x) || {}).need ? { ...x, _factorErr: true } : x)));
      alert(t("unit.need_factor", { unit: needRow.unit, stock: convOf(needRow).stock }));
      return;
    }
    const receivedBy = dGlobal.received_by || meUser?.name || null;
    const weighFor = (r) => weigh.byName[String(r.item_name || "").trim().toLowerCase()] || null;
    setBusy(true);
    // Rec slip ka upload poora hone tak ruko; challan / gadi ki photo peeche
    // chadh sakti hai — GRN banne ke baad usi par judti hai (E).
    const ph = phRef.current;
    if (ph && !(await ph.ready())) { setBusy(false); return false; }
    const pb = ph ? ph.body() : {};
    let res;
    try {
      if (!isWh) {
        res = await api.post("/procurement/grns", {
          po_id: null, vendor_name: dGlobal.vendor, unit_card: true,
          project_id: dest.projectId, project_name: dest.projectName,
          challan_no: dGlobal.challan, received_by: receivedBy,
          received_date: dGlobal.date || today(),
          ...pb,
          issues: dIssues.length ? dIssues : null,
          items: valid.map(r => {
            const lm = libFind(r.item_name);
            const hit = weighFor(r);
            const cv = convOf(r);
            return {
              po_item_id: null, description: r.item_name,
              ordered_qty: parseFloat(r.qty), received_qty: parseFloat(r.qty),
              // Jo screen par chuni wahi unit (pehle Library wali pehle jaati thi).
              unit: r.unit || lm?.unit || "Bags", ...altOf(r.dual),
              ...(cv && cv.factor ? { stock_factor: cv.factor } : {}),
              weighment_line_id: hit ? hit.line.id : null,
            };
          }),
        });
      } else {
        res = await api.post("/warehouse/grn-direct", {
          date: dGlobal.date || today(), vendor: dGlobal.vendor, challan: dGlobal.challan,
          received_by: receivedBy,
          ...pb,
          issues: dIssues.length ? dIssues : null,
          items: valid.map(r => {
            const lm = libFind(r.item_name);
            const hit = weighFor(r);
            const cv = convOf(r);
            return {
              name: r.item_name.trim(), unit: r.unit || lm?.unit || "Nos",
              qty: Number(r.qty), rate: Number(r.rate) || 0, ...altOf(r.dual),
              ...(cv && cv.factor ? { stock_factor: cv.factor } : {}),
              weighment_line_id: hit ? hit.line.id : null,
            };
          }),
        });
      }
    } catch (e) { res = { success: false, message: e.message }; }
    setBusy(false);
    if (!res?.success) {
      // Server ne stock ki unit par roka — usi row ka "1 {unit} = kitne {stock}" kholo.
      if (res?.code === "UNIT_NOT_STOCK_UNIT" && res.data?.material) {
        const k = stockKey(res.data.material);
        if (res.data.stock_unit) setStockU(m => ({ ...m, [k]: { ...(m[k] || {}), unit: res.data.stock_unit } }));
        setDRows(rs => rs.map(x => (stockKey(x.item_name) === k ? { ...x, _factorErr: true } : x)));
      }
      if (ph) ph.fail(res);
      alert(res?.message || t("grn.save_failed"));
      return false;
    }
    reloadStockU();
    setDRows([blankRow()]); setDGlobal({ vendor: "", challan: "", date: today(), received_by: "" });
    setDIssues([]);
    // Peeche chadhti photo isi GRN par: site = grn_id, store = finance_grn_id
    // (data.grn_id wahan store ka wh_grn hai).
    const w = isWh ? res.data?.weighment : res.weighment;
    const dupText = ph ? ph.done(isWh ? res.data?.finance_grn_id : res.grn_id, { dup: w?.rec_slip_dup, receivingIssue: w?.receiving_issue }) : "";
    const no = res.grn_number || res.data?.finance_grn_no || res.data?.grn_no || "";
    alert(t("grn.created", { no }) + (dupText ? "\n\n" + dupText : ""));
    afterSave({ mode: "direct", grn: no });
    return true;
  };

  useImperativeHandle(ref, () => ({ submitDirect, saving }), [submitDirect, saving]);

  // Teen photo tile — ordered aur direct dono ke neeche. key isliye ki tab
  // badalne par wahi component rahe aur lagi hui photo na mite (pehle photos
  // parent ke state me thi).
  const tiles = (
    <GrnPhotoTiles key="grn-ph" ref={phRef}
      dest={isWh ? { warehouseId: dest?.warehouseId } : { projectId: dest?.projectId }}
      vendor={mode === "direct" ? dGlobal.vendor : (lockV || "")}
      challan={mode === "direct" ? dGlobal.challan : ((vendorMeta[lockV || ""] || {}).challan || "")} />
  );

  // Godown ka rate: pichhli kharid se (pehle bhi Material In me yahi hota tha).
  const fetchLastRate = (rowId, name) => {
    if (!isWh || !name) return;
    api.get(`/warehouse/last-rate?name=${encodeURIComponent(name)}`).then(r => {
      if (r?.success && Number(r.data?.rate) > 0) {
        setDRows(p => p.map(x => x.id === rowId && !Number(x.rate) ? { ...x, rate: r.data.rate } : x));
      }
    }).catch(() => {});
  };

  // ════════════════════════════════════════════════════════════════
  if (mode === "ordered") {
    const doneLines = lines.filter(l => done.includes(l.key));
    const cols = isWh ? "100px 1fr 80px 100px 50px 90px" : "100px 1fr 90px 110px 70px";
    // Step 3 tabhi jab kuch tick ho (sab utar gaya to wapas list).
    const review = step === "review" && sel.length > 0;
    const meta = vendorMeta[lockV || ""] || {};
    const setMeta = (p) => setVendorMeta(m => ({ ...m, [lockV || ""]: { ...m[lockV || ""], ...p } }));
    const ell = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
    // Tareekh ka tag — rang sirf yahin.
    const dueTag = (day, due, late) => {
      const c = due === "late" ? [T.red, T.redL] : due === "aaj" ? [T.amb, T.ambL] : [T.t3, T.bg];
      const txt = due === "late" ? t("grn_ord.tag_late", { n: late }) : due === "aaj" ? t("grn_ord.tag_aaj") : due === "aage" ? shortDay(day) : t("grn_ord.no_date");
      return <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: c[0], background: c[1], padding: "2px 8px", borderRadius: 20, whiteSpace: "nowrap" }}>{txt}</span>;
    };
    // Step 2: chhoti row — tick, naam, tareekh (late = laal), pending; naam tap = MR / PO no. + maangne wala.
    const pickRow = (l) => {
      const on = !!pick[l.key];
      const due = dueOf(l.day, oToday);
      const row = grnRows[l.key] || {};
      return (
        <div key={l.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid " + T.b1 }}>
          <input type="checkbox" checked={on} onChange={() => togglePick(l)} aria-label={l.material} style={{ width: 16, height: 16, cursor: "pointer", flexShrink: 0 }} />
          <div onClick={() => setInfo(p => ({ ...p, [l.key]: !p[l.key] }))} style={{ flex: 1, minWidth: 0, cursor: "pointer" }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: T.t1, ...ell }}>{l.material}</div>
            <div style={{ fontSize: 10.5, color: due === "late" ? T.red : T.t4, marginTop: 1 }}>
              {due === "none" ? t("grn_ord.no_date") : due === "aaj" ? t("grn_ord.tag_aaj") : shortDay(l.day)} <span style={{ color: T.t4 }}>{info[l.key] ? "▴" : "▾"}</span>
            </div>
            {info[l.key] && <div style={{ fontSize: 10.5, color: T.t3, marginTop: 1 }}>{l.label}{l.by ? " · " + t("grn_ord.by", { name: l.by }) : ""}{l.partial ? " · " + t("common.partial") : ""}</div>}
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: T.t1, whiteSpace: "nowrap" }}>{l.pending} {l.unit}</span>
          {on && (
            <input type="number" value={row.received_qty || ""} onChange={e => { const v = e.target.value; setGrnRows(r => ({ ...r, [l.key]: { ...r[l.key], received_qty: v } })); }}
              placeholder={String(l.pending)} aria-label={t("material.receive_qty")}
              style={{ width: 90, padding: "6px 8px", borderRadius: 5, border: "1.5px solid " + T.b1, fontSize: 11.5, textAlign: "right", fontFamily: "inherit", outline: "none" }} />
          )}
        </div>
      );
    };
    // Step 1: vendor card — naam + tag, neeche material + ginti. Doosre vendor ki tick ho to band.
    const vendorCard = (c) => {
      const open = openV === c.vendor;
      const dim = lockV !== null && lockV !== c.vendor;
      const k = c.lines.filter(l => pick[l.key]).length;
      return (
        <div key={"v:" + c.vendor} style={{ background: T.surface, border: "1px solid " + T.b1, borderRadius: 8, marginBottom: 8, opacity: dim ? 0.45 : 1 }}>
          <button type="button" disabled={dim} onClick={() => setOpenV(open ? null : c.vendor)}
            style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "10px 14px", cursor: dim ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, color: T.t1, ...ell }}>{c.vendor || t("grn_ord.no_vendor")}</span>
              {dueTag(c.day, c.due, c.late)}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 3, fontSize: 11.5, color: T.t3 }}>
              <span style={{ flex: 1, minWidth: 0, ...ell }}>{[...new Set(c.lines.map(l => l.material))].join(", ")}</span>
              <span style={{ flexShrink: 0, fontWeight: k ? 700 : 500, color: k ? T.blu : T.t3 }}>
                {k ? t("grn_ord.items_left", { k, n: c.lines.length - k }) : t("grn_ord.items", { n: c.lines.length })} {open ? "▴" : "▾"}
              </span>
            </div>
          </button>
          {open && !dim && <div style={{ padding: "0 14px 4px" }}>{c.lines.map(pickRow)}</div>}
        </div>
      );
    };
    return (
      <div>
        {lines.length === 0 && !hasOtherPending && (
          <div style={{ textAlign: "center", padding: "40px", color: T.t4 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: T.t2, marginBottom: 4 }}>
              {isWh ? t("grn.no_ordered_wh") : t("material.koi_ordered_material_transfer_ya_warehouse")}
            </div>
          </div>
        )}
        {/* Gadi-wise GRN — kaante par tuli gadiyan jo yahan abhi utri nahi */}
        {truck ? (
          <div style={{ background: T.bluL, border: "1px solid " + T.bluM, borderRadius: 8, padding: "8px 12px", marginBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: T.blu }}>{t("weigh.truck_mode_banner", { vehicle: truck.trip.vehicle_no || "—" })}</div>
                <div style={{ fontSize: 10.5, color: T.t3, marginTop: 1 }}>{truck.trip.vendor_name || ""}{truck.trip.challan_no ? (truck.trip.vendor_name ? " · " : "") + t("weigh.challan_no") + " " + truck.trip.challan_no : ""}</div>
              </div>
              <button type="button" onClick={leaveTruck} style={{ padding: "5px 10px", borderRadius: 6, border: "1px solid " + T.b1, background: T.surface, color: T.t2, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{t("weigh.show_all")}</button>
            </div>
            {truck.lines.filter(x => x.is_short).map(x => (
              <label key={x.id} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: 11.5, fontWeight: 600, color: T.red, cursor: "pointer" }}>
                <input type="checkbox" checked={!!shortTick[x.id]} onChange={e => setShortTick(p => ({ ...p, [x.id]: e.target.checked }))} />
                {t("weigh.short_tick", { material: x.material_name, pct: x.short_pct })}
              </label>
            ))}
            {orphanLines().map(x => (
              <div key={"n" + x.id} style={{ fontSize: 10.5, color: T.amb, marginTop: 5 }}>{t("weigh.truck_no_order_row", { material: x.material_name })}</div>
            ))}
          </div>
        ) : trucks.length > 0 && !review ? (
          <div style={{ marginBottom: 10 }}>
            <button type="button" onClick={() => setShowTrucks(v => !v)}
              style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1.5px dashed " + T.bluM, background: T.bluL, color: T.blu, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>{t("weigh.trucks_btn", { n: trucks.length })}</span><span>{showTrucks ? "▴" : "▾"}</span>
            </button>
            {showTrucks && trucks.map(truckCard)}
          </div>
        ) : null}

        {/* ── Step 1 + 2: khoj, chip, vendor ke card ── */}
        <div style={{ display: review ? "none" : "block" }}>
          {visible.length > 0 && (
            <>
              <input value={oq} onChange={e => setOq(e.target.value)} placeholder={t("grn_ord.search_ph")} aria-label={t("grn_ord.search_ph")}
                style={{ ...inpS, fontSize: 12.5, padding: "8px 10px", marginBottom: 8 }} />
              <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
                {[["late", "grn_ord.chip_late"], ["aaj", "grn_ord.chip_aaj"], ["aage", "grn_ord.chip_aage"], ["sab", "grn_ord.chip_sab"]].map(([k, lk]) => {
                  const on = (chip || "sab") === k;
                  return (
                    <button key={k} type="button" aria-pressed={on} onClick={() => setChip(k)}
                      style={{ padding: "5px 12px", borderRadius: 20, border: "1px solid " + (on ? T.t1 : T.b1), background: on ? T.t1 : T.surface, color: on ? "#fff" : T.t2,
                        fontSize: 12, fontWeight: on ? 700 : 600, cursor: "pointer", fontFamily: "inherit" }}>
                      {t(lk)} <span style={{ opacity: 0.7 }}>{counts[k]}</span>
                    </button>
                  );
                })}
              </div>
              {lockV !== null && <div style={{ fontSize: 11.5, color: T.t3, marginBottom: 8 }}>{t("grn_ord.lock_hint", { vendor: lockV || t("grn_ord.no_vendor") })}</div>}
              {cards.length === 0 && <div style={{ textAlign: "center", padding: "24px", color: T.t4, fontSize: 12 }}>{t("grn_ord.none_here")}</div>}
              {cards.map(vendorCard)}
            </>
          )}
        </div>

        {/* ── Step 3: challan, photo, chuni line ki qty → Record GRN ── */}
        <div style={{ display: review ? "block" : "none" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: T.t1, ...ell }}>{lockV || t("grn_ord.no_vendor")}</span>
            <span style={{ fontSize: 11.5, color: T.t3 }}>{t("grn_ord.items", { n: sel.length })}</span>
          </div>
          <div style={{ padding: "10px 12px", background: T.surface, border: "1px solid " + T.b1, borderRadius: 8, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 10 }}>
            <div>
              <label style={lblS}>{t("material.challan_no")}</label>
              <input value={meta.challan || ""} onChange={e => setMeta({ challan: e.target.value })} placeholder={t("material.e_g_ch_445")} style={inpS} />
            </div>
            <div>
              <label style={lblS}>{t("material.delivery_date")}</label>
              <input type="date" value={meta.date || oToday} onChange={e => setMeta({ date: e.target.value })} style={inpS} />
            </div>
            <div>
              <label style={lblS}>{t("common.received_by")}</label>
              <input value={meta.received_by !== undefined ? meta.received_by : (meUser?.name || "")}
                onChange={e => setMeta({ received_by: e.target.value })}
                placeholder={meUser?.name || t("material.site_person")}
                title={t("material.default_logged_in_user_override_karne")} style={inpS} />
            </div>
          </div>
          {tiles}
          <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", margin: "12px 0 4px" }}>{t("grn_ord.review_title")}</div>
          <div className="gbf-box" style={{ background: T.surface, border: "1px solid " + T.b1, borderRadius: 8, padding: "4px 14px 10px" }}>
            <div className="gbf-head" style={{ display: "grid", gridTemplateColumns: cols, gap: 7, padding: "6px 0", fontSize: 9, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".3px", background: T.surface }}>
              <span>{t("material.mr_no")}</span><span>{t("common.material")}</span>
              <span style={{ textAlign: "right" }}>{t("common.pending")}</span>
              <span style={{ textAlign: "right" }}>{t("material.receive_qty")}</span><span></span>
              {isWh && <span style={{ textAlign: "right" }}>{t("common.rate")}</span>}
            </div>
            {sel.map(l => {
              const row = grnRows[l.key] || {};
              const recv = Number(row.received_qty || 0);
              const over = recv > l.pending + 0.0005;
              const setRow = (p) => setGrnRows(r => ({ ...r, [l.key]: { ...r[l.key], ...p } }));
              const hit = hitFor(l);
              return (
                <div key={l.key} style={{ display: "grid", gridTemplateColumns: cols, gap: 7, padding: "7px 0", borderTop: "1px dashed " + T.b1, alignItems: "center" }}>
                  <div>
                    <span style={{ fontSize: 11, color: T.amb, fontWeight: 700, fontFamily: "monospace" }}>{l.label}</span>
                    {l.partial && <div style={{ fontSize: 9, color: T.amb, fontWeight: 700, background: T.ambL, border: "1px solid " + T.ambM, borderRadius: 4, padding: "1px 5px", marginTop: 2, display: "inline-block" }}>{t("common.partial")}</div>}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: T.t1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.material}</div>
                    {l.partial
                      ? <div style={{ fontSize: 10, color: T.amb }}><Rich k="material.ordered_orderedqty_received_alreadyreceived_pending_pendingqty" params={{ orderedQty: l.ordered, alreadyReceived: l.received, pendingQty: l.pending }} /></div>
                      : !isWh && l.approxAmount > 0 && <div style={{ fontSize: 10, color: T.t4 }}>@ ₹{Math.round(l.approxAmount / (l.ordered || 1)).toLocaleString("en-IN")}/{l.unit}</div>}
                  </div>
                  <span style={{ fontSize: 11.5, color: l.partial ? T.amb : T.t2, fontWeight: 700, textAlign: "right" }}>{l.pending} {l.unit}</span>
                  <input type="number" value={row.received_qty || ""} onChange={e => setRow({ received_qty: e.target.value })}
                    placeholder={String(l.pending)}
                    style={{ padding: "6px 8px", borderRadius: 5, border: "1.5px solid " + (over ? T.red : T.b1), fontSize: 11.5, textAlign: "right", fontFamily: "inherit", outline: "none", background: over ? T.redL : T.surface, color: over ? T.red : T.t1 }} />
                  <span title={t("unit.order_unit")} style={{ fontSize: 10.5, color: T.t4 }}>{l.unit}</span>
                  {isWh && l.kind === "po" && (
                    <span title={t("grn.rate_from_po")} style={{ fontSize: 11.5, textAlign: "right", color: T.t2, padding: "6px 8px" }}>₹{l.rate}</span>
                  )}
                  {isWh && l.kind !== "po" && (
                    <input type="number" value={row.rate !== undefined ? row.rate : (l.rate || "")} onChange={e => setRow({ rate: e.target.value })}
                      placeholder={t("common.rate")} title={t("grn.rate_fifo_hint")}
                      style={{ padding: "6px 8px", borderRadius: 5, border: "1px solid " + T.b1, fontSize: 11.5, textAlign: "right", fontFamily: "inherit", outline: "none" }} />
                  )}
                  {hit && <WeighChip hit={hit} unit={l.unit} more={truck ? 0 : moreFor(l)} onMore={() => { setStep("list"); setShowTrucks(true); }} onUseNet={(q) => setRow({ received_qty: String(q) })} />}
                  {/* Pending se zyada: sirf jaan-boojh kar — tick + wajah (server bhi maangta hai, MAT-08) */}
                  {over && !isWh && (
                    <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "6px 8px", background: T.redL, border: "1px solid " + T.redM, borderRadius: 6 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: T.red, cursor: "pointer" }}>
                        <input type="checkbox" checked={!!row.excess} onChange={e => setRow({ excess: e.target.checked })} />
                        {t("material.zyada_maal_aaya")}
                      </label>
                      {row.excess && (
                        <input value={row.excessReason || ""} onChange={e => setRow({ excessReason: e.target.value })}
                          placeholder={t("material.zyada_maal_wajah_placeholder")}
                          style={{ flex: "1 1 180px", padding: "5px 8px", borderRadius: 5, border: "1.5px solid " + T.redM, fontSize: 11.5, outline: "none", fontFamily: "inherit" }} />
                      )}
                    </div>
                  )}
                  {recv > 0 && (
                    <DualUnitToggle units={UNITS_MR} primaryUnit={l.unit} itemName={l.material} qty={row.received_qty}
                      value={row.dual} onChange={d => setRow({ dual: d })} />
                  )}
                  {recv > 0 && (!isWh || l.kind === "po") && (
                    <GrnStockRow st={stockU[stockKey(l.material)]} card={ucardOf(l.material)} orderUnit={l.unit}
                      qty={row.received_qty} value={row.stockx} onChange={v => setRow({ stockx: v })}
                      netKg={hit && hit.line ? Number(hit.line.net_kg_share) || 0 : 0} />
                  )}
                  {recv > 0 && (
                    <div style={{ gridColumn: "1 / -1", marginTop: 6 }}>
                      <GrnIssueBlock compact title={t("grn.row_problem_title", { material: l.material || t("common.material") })}
                        value={rowIssues[l.key] || []}
                        onChange={v => setRowIssues(p => ({ ...p, [l.key]: v }))} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {doneLines.length > 0 && (
          <div style={{ marginTop: 10, padding: "8px 12px", background: T.grnL, border: "1px solid " + T.grnM, borderRadius: 7, fontSize: 11.5, color: T.grn, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13 }}>✓</span>
            <span>{t("material.donemrs_materialdonemrs2_received_this_session_donemrs3", { doneMRs: doneLines.length, doneMRs2: doneLines.length > 1 ? "s" : "", doneMRs3: doneLines.map(l => l.material).join(", ") })}</span>
          </div>
        )}

        {/* Neeche chipka button: step 1-2 "Aage (N item)", step 3 "Record GRN" */}
        {(visible.length > 0 || review) && (
          <div style={{ position: "sticky", bottom: 0, display: "flex", gap: 8, justifyContent: "flex-end", padding: "10px 0", marginTop: 12, background: T.bg, borderTop: "1px solid " + T.b1 }}>
            {review ? (
              <>
                <button type="button" onClick={() => setStep("list")}
                  style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid " + T.b1, background: T.surface, color: T.t2, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{t("grn_ord.back")}</button>
                <button type="button" onClick={receiveVendor} disabled={saving}
                  style={{ padding: "8px 20px", borderRadius: 6, border: "none", background: saving ? T.b1 : T.grn, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
                  {saving ? "…" : t("grn_ord.record")}
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setStep("review")} disabled={!sel.length}
                style={{ padding: "8px 20px", borderRadius: 6, border: "none", background: sel.length ? T.blu : T.b1, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: sel.length ? "pointer" : "not-allowed", fontFamily: "inherit" }}>
                {t("grn_ord.next", { n: sel.length })}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // ── DIRECT ─────────────────────────────────────────────────────
  const dCols = isWh ? "1fr 70px 80px 80px 28px" : "1fr 80px 90px 28px";
  const setDRow = (id, p) => setDRows(rs => rs.map(r => r.id === id ? { ...r, ...p } : r));
  return (
    <div>
      <div style={{ background: T.bluL, border: "1px solid " + T.bluM, borderRadius: 7, padding: "8px 11px", fontSize: 11.5, color: T.blu, marginBottom: 12 }}>
        {isWh ? t("grn.direct_banner_wh") : t("material.bina_po_ke_directly_site_pe")}
      </div>
      <div style={{ background: T.surface, border: "1.5px solid " + T.bluM, borderRadius: 8, padding: "12px", marginBottom: 12, borderLeft: "3px solid " + T.blu }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: T.blu, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 8 }}>{t("material.delivery_details_single_vendor_one_challan")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr 1fr", gap: 8 }}>
          <div>
            <label style={lblS}>{t("common.vendor_2")}</label>
            <LibrarySelect type="supplier" value={dGlobal.vendor} onChange={v => setDGlobal(p => ({ ...p, vendor: v || "" }))} />
          </div>
          <div>
            <label style={lblS}>{t("material.challan_no")}</label>
            <input value={dGlobal.challan} onChange={e => setDGlobal(p => ({ ...p, challan: e.target.value }))} placeholder={t("material.e_g_ch_445")} style={inpS} />
          </div>
          <div>
            <label style={lblS}>{t("common.date")}</label>
            <input type="date" value={dGlobal.date} onChange={e => setDGlobal(p => ({ ...p, date: e.target.value }))} style={inpS} />
          </div>
          <div>
            <label style={lblS}>{t("common.received_by")}</label>
            <input value={dGlobal.received_by !== "" ? dGlobal.received_by : (meUser?.name || "")}
              onChange={e => setDGlobal(p => ({ ...p, received_by: e.target.value }))}
              placeholder={meUser?.name || t("material.site_person")}
              title={t("material.default_logged_in_user_override_karne")} style={inpS} />
          </div>
        </div>
      </div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: T.t3, textTransform: "uppercase", letterSpacing: ".4px", marginBottom: 7 }}>
        {t("material.items_received_2")} <span style={{ textTransform: "none", letterSpacing: 0, color: T.t4, fontWeight: 500 }}>{t("material.same_vendor_same_challan")}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: dCols, gap: 7, padding: "5px 8px", background: T.surfaceB, borderRadius: 6, border: "1px solid " + T.b1, marginBottom: 5 }}>
        {[t("grn.col_material"), t("grn.col_qty"), t("common.unit"), ...(isWh ? [t("common.rate")] : []), ""].map((h, i) => (
          <span key={i} style={{ fontSize: 9.5, fontWeight: 700, color: T.t4, textTransform: "uppercase", letterSpacing: ".3px" }}>{h}</span>
        ))}
      </div>
      {dRows.map((row, i) => {
        const lm = libFind(row.item_name);
        // Unit hamesha Library → Units ki list se; default material ki Library
        // unit (naam likhte hi). Pehle Library wale naam par 🔒 lagta tha (10 Oct 2026, D).
        const unit = row.unit || lm?.unit || "Bags";
        const hit = weigh.byName[String(row.item_name || "").trim().toLowerCase()] || null;
        const cv = row.item_name ? convOf(row) : null;
        return (
          <div key={row.id} style={{ display: "grid", gridTemplateColumns: dCols, gap: 7, padding: "6px 8px", alignItems: "center", borderBottom: i < dRows.length - 1 ? "1px dashed " + T.b1 : "none" }}>
            {isWh ? (
              // Store: material SIRF Library se (5 Dec 2026, Prafull — phone jaisa).
              // Pehle naam khula tha aur galat / naya likha naam chupchaap Library me
              // naya material bana deta tha. Naya ho to yahin "+ Add New" (naam ke
              // sujhaav ke saath — components/MaterialNameHint.js).
              <div>
                <LibrarySelect type="material" compact value={row.item_name} placeholder={t("material.e_g_cement_opc_53")}
                  onChange={v => { const m = libFind(v); setDRow(row.id, { item_name: v, unit: m?.unit || row.unit, factor: "", _factorErr: false }); if (v) fetchLastRate(row.id, v); }}
                  onAdded={m => { if (!m || !m.name) return; setLib(p => (p.some(x => x.id === m.id) ? p : [...p, m])); if (m.unit) setDRow(row.id, { unit: m.unit }); }} />
              </div>
            ) : (
              <div>
                <input value={row.item_name}
                  onChange={e => { const v = e.target.value; const m = libFind(v); setDRow(row.id, { item_name: v, unit: m?.unit || row.unit, factor: "", _factorErr: false }); }}
                  onBlur={e => fetchLastRate(row.id, e.target.value.trim())}
                  placeholder={t("material.e_g_cement_opc_53")} list={"grn_lib_" + i} style={{ ...inpS, fontSize: 12.5, padding: "7px 9px" }} />
                <datalist id={"grn_lib_" + i}>{lib.map(m => <option key={m.id || m.name} value={m.name} />)}</datalist>
              </div>
            )}
            <input type="number" value={row.qty} onChange={e => setDRow(row.id, { qty: e.target.value })} placeholder="0" style={{ ...inpS, fontSize: 12.5, padding: "7px 9px" }} />
            <PickSelect value={unit} onChange={e => setDRow(row.id, { unit: e.target.value, factor: "", _factorErr: false })} style={{ ...inpS, fontSize: 12.5, padding: "7px 9px", cursor: "pointer" }}>
              {unitOptions(uoms.length ? uoms : UNITS_MR.map(u => ({ symbol: u })), [unit, lm?.unit]).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </PickSelect>
            {isWh && (
              <input type="number" value={row.rate} onChange={e => setDRow(row.id, { rate: e.target.value })}
                placeholder={t("common.rate")} title={t("grn.rate_fifo_hint")} style={{ ...inpS, fontSize: 12.5, padding: "7px 9px" }} />
            )}
            {dRows.length > 1 ? (
              <button type="button" onClick={() => setDRows(p => p.filter(r => r.id !== row.id))} title={t("procurement.remove_row")}
                style={{ width: 26, height: 26, borderRadius: 6, background: T.redL, border: "1px solid " + T.redM, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={T.red} strokeWidth={2.4} strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
              </button>
            ) : <span />}
            {hit && <WeighChip hit={hit} unit={unit} onUseNet={(q) => setDRow(row.id, { qty: String(q) })} />}
            {/* Stock ki unit se alag — wazan ho to sirf preview, warna "1 {unit} = kitne {stock}?" (D.4) */}
            {cv && (cv.weight || cv.card ? (
              <div style={{ gridColumn: "1 / -1", fontSize: 10.5, color: T.t3 }}>{t("unit.stock_preview", { qty: cv.qty, stock: cv.stock })}</div>
            ) : (
              <div style={{ gridColumn: "1 / -1", padding: "7px 9px", borderRadius: 6, background: T.ambL, border: "1px solid " + (row._factorErr && cv.need ? T.red : T.ambM) }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11.5, color: T.amb, fontWeight: 600, flex: "1 1 220px" }}>
                    {t(isWh ? "unit.stock_differs_store" : "unit.stock_differs", { material: row.item_name.trim(), stock: cv.stock, unit })}
                  </span>
                  <input type="number" min="0" step="any" value={row.factor || ""} onChange={e => setDRow(row.id, { factor: e.target.value, _factorErr: false })}
                    style={{ ...inpS, width: 90, background: T.surface, borderColor: row._factorErr && cv.need ? T.red : T.ambM }} />
                  <span style={{ fontSize: 11.5, color: T.t2 }}>{cv.stock}</span>
                  {cv.need && cv.suggest > 0 && (
                    <button type="button" onClick={() => setDRow(row.id, { factor: String(cv.suggest), _factorErr: false })}
                      style={{ padding: "4px 10px", borderRadius: 14, border: "1px solid #CBD5E1", background: T.surface, color: "#2563EB", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                      {t("unitcard.use_suggest", { n: cv.suggest })}
                    </button>
                  )}
                  <button type="button" onClick={() => setDRow(row.id, { unit: cv.stock, qty: "", factor: "", _factorErr: false }) /* qty doosri unit ki thi — khaali, dobara likho (D review) */}
                    style={{ padding: "4px 10px", borderRadius: 14, border: "1px solid " + T.ambM, background: T.surface, color: T.amb, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                    {t("unit.keep_stock", { stock: cv.stock })}
                  </button>
                </div>
                {cv.factor ? <div style={{ fontSize: 10.5, color: T.t3, marginTop: 4 }}>{t("unit.stock_preview", { qty: cv.qty, stock: cv.stock })}</div> : null}
                {row._factorErr && cv.need ? <div style={{ fontSize: 10.5, color: T.red, fontWeight: 600, marginTop: 4 }}>{t("unit.need_factor", { unit, stock: cv.stock })}</div> : null}
              </div>
            ))}
            <DualUnitToggle units={UNITS_MR} primaryUnit={unit} itemName={row.item_name} qty={row.qty}
              value={row.dual} onChange={d => setDRow(row.id, { dual: d })} />
          </div>
        );
      })}
      <button type="button" onClick={() => setDRows(p => [...p, blankRow()])}
        style={{ width: "100%", padding: "9px", borderRadius: 7, border: "1.5px dashed " + T.bluM, background: "transparent", color: T.blu, fontSize: 12, cursor: "pointer", marginTop: 6, fontWeight: 600, fontFamily: "inherit" }}>
        {t("material.add_another_item_2")}
      </button>
      <div style={{ marginTop: 12 }}>
        <GrnIssueBlock value={dIssues} onChange={setDIssues} />
      </div>
      {tiles}
    </div>
  );
});

export default GrnReceive;

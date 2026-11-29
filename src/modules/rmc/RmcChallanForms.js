// RMC › Challan ke do form: "Challan banao" (plant side / site side) aur
// "Site par accept". Dono POST /rmc/dispatches aur /:id/accept par jaate hain.
import { useState, useEffect } from "react";
import PickSelect from "../../components/PickSelect";
import SearchSelect from "../../components/SearchSelect";
import { useToast } from "../../components/Toast";
import { t } from "../../i18n";
import {
  T, N, cum, rget, rpost, dataOf, inp, Field, Grid, Btn, Modal, ErrBox, Notice, PhotosField, Row,
  contractById, plantById, showsMaterial, showsTransport, defaultSide, nowLocal, supplyLabel, rejectReasonLabel,
  unitOf, isBitumen, designFor, gradesFor, plantUnit, fmtN,
} from "./rmcShared";

const REJECT_REASONS = ["slump_fail", "late", "wrong_grade", "extra", "other"];
// Bitumen me slump nahi hota — thanda maal lautane ki wajah temperature hai.
const REJECT_REASONS_BIT = ["temp_fail", "late", "wrong_grade", "extra", "other"];
const numOrNull = (x) => (x === "" || x == null ? null : Number(x));
// Backend ke do messages ka seedha rasta hai — aadmi warna phansa reh jaata hai.
const wantsLead = (m) => /lead|लीड/i.test(String(m || ""));
const wantsStore = (m) => /store|स्टोर/i.test(String(m || ""));
const mk = (s) => String(s || "").trim().toLowerCase();

// ── Is challan me maal badla ──────────────────────────────────────
// Ek lot me design se alag maal (jaise cement −50 kg/cum). Design nahi
// badalta; server isi challan ka stock aur cost badle hue maal se lagata hai,
// aur badlav sirf Admin / RMC Approve walon ko dikhata hai.
function MixAdjustBox({ design, qty, unit, adj, setAdj, reason, setReason, open, setOpen }) {
  const items = (design && design.items) || [];
  if (!items.length) return null;
  if (!open) {
    return (
      <div style={{ marginTop: 12 }}>
        <Btn size="sm" ghost onClick={() => setOpen(true)}>{t("rmc.mix_adjust_open")}</Btn>
      </div>
    );
  }
  const q = N(qty);
  return (
    <div style={{ marginTop: 14, border: `1.5px solid ${T.b1}`, borderRadius: 10, overflow: "hidden" }}>
      <div style={{ padding: "10px 14px", display: "flex", alignItems: "center", gap: 8, borderBottom: `1px solid ${T.b1}` }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: T.t1 }}>{t("rmc.mix_adjust_title")}</div>
          <div style={{ fontSize: 11.5, color: T.t3, marginTop: 2 }}>{t("rmc.mix_adjust_hint")}</div>
        </div>
        <Btn size="sm" ghost onClick={() => { setAdj({}); setReason(""); setOpen(false); }}>{t("rmc.mix_reset")}</Btn>
      </div>
      <Row cols="1fr 90px 110px 100px 110px" head>
        <span>{t("rmc.material")}</span>
        <span style={{ textAlign: "right" }}>{t("rmc.mix_col_design", { unit })}</span>
        <span style={{ textAlign: "right" }}>{t("rmc.mix_col_change", { unit })}</span>
        <span style={{ textAlign: "right" }}>{t("rmc.mix_col_now", { unit })}</span>
        <span style={{ textAlign: "right" }}>{t("rmc.mix_col_total")}</span>
      </Row>
      {items.map((it) => {
        const k = mk(it.material_name);
        const raw = adj[k] == null ? "" : adj[k];
        const d = raw === "" || raw === "-" ? 0 : N(raw);
        const now = N(it.qty_kg) + d;
        const bad = now < -0.0005;
        const per = N(it.kg_per_unit) || 1;
        return (
          <Row key={k} cols="1fr 90px 110px 100px 110px">
            <span style={{ color: T.t1, fontWeight: 600 }}>{it.material_name}</span>
            <span style={{ textAlign: "right", color: T.t3 }}>{fmtN(it.qty_kg)}</span>
            <span style={{ textAlign: "right" }}>
              <input style={{ ...inp, padding: "6px 8px", textAlign: "right", borderColor: bad ? T.red : undefined }}
                type="number" step="0.1" value={raw} placeholder="0"
                onChange={(e) => setAdj((x) => ({ ...x, [k]: e.target.value }))} />
            </span>
            <span style={{ textAlign: "right", fontWeight: 700, color: bad ? T.red : d ? T.amb : T.t2 }}>{fmtN(now)}</span>
            <span style={{ textAlign: "right", color: T.t2 }}>
              {q > 0 && !bad ? `${fmtN((now * q) / per)} ${it.unit || "kg"}` : "—"}
            </span>
          </Row>
        );
      })}
      <div style={{ padding: 14 }}>
        <Field label={t("rmc.mix_reason")}>
          <input style={inp} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("rmc.mix_reason_ph")} />
        </Field>
        <div style={{ marginTop: 10 }}><Notice tone="warn">{t("rmc.mix_private_note")}</Notice></div>
      </div>
    </div>
  );
}

// ── Challan banao ─────────────────────────────────────────────────
export function ChallanForm({ open, meta, preset, onClose, onSaved, onGoSetup }) {
  const toast = useToast();
  const blank = { order_id: "", project_id: "", plant_id: "", contract_id: "", grade: "", qty_cum: "",
    design_id: "", equipment_id: "", vehicle_no: "", driver_name: "", entered_side: "plant",
    vendor_challan_no: "", batch_at: "", remark: "", photo_urls: [], temp_dispatch_c: "" };
  const [v, setV] = useState(blank);
  const [orders, setOrders] = useState([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [adj, setAdj] = useState({});
  const [adjReason, setAdjReason] = useState("");
  const [adjOpen, setAdjOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV({ ...blank, batch_at: nowLocal(), ...(preset || {}) });
    setErr("");
    setAdj({}); setAdjReason(""); setAdjOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Us project ke khule order (approved + jisme pehli gaadi ja chuki) — order ki
  // doosri, teesri gaadi bhi usi se judni chahiye.
  useEffect(() => {
    if (!open || !v.project_id) { setOrders([]); return; }
    let alive = true;
    rget("/orders", { project_id: v.project_id, status: "approved,dispatching" }).then((r) => { if (alive) setOrders(dataOf(r, [])); });
    return () => { alive = false; };
  }, [open, v.project_id]);

  const plant = plantById(meta, v.plant_id);
  const contract = contractById(meta, v.contract_id);
  const matShown = showsMaterial(contract);
  const transportShown = showsTransport(contract);
  const isSite = v.entered_side === "site";
  const contracts = (meta.contracts || []).filter((c) => !v.plant_id || Number(c.plant_id) === Number(v.plant_id));
  const designs = (meta.designs || []).filter((d) => !v.grade || String(d.grade).toUpperCase() === String(v.grade).toUpperCase());
  const upd = (k, val) => setV((x) => ({ ...x, [k]: val }));
  // Bitumen plant: unit aur temperature ki seema grade ke design se.
  const bit = isBitumen(plant);
  const gDesign = designFor(meta, v.grade);
  const unit = gDesign ? unitOf(gDesign) : plantUnit(meta, plant);
  const gradeList = gradesFor(meta, plant ? (bit ? "bitumen" : "concrete") : null);
  const tempNum = v.temp_dispatch_c === "" ? null : N(v.temp_dispatch_c);
  // Maal ka badlav: jo design chuna (ya grade ka chalta design). Vendor ke
  // plant ka mix hamare haath me nahi — wahan ye hissa hi nahi.
  const useDesign = (v.design_id && (meta.designs || []).find((d) => String(d.id) === String(v.design_id))) || gDesign;
  const canAdjust = !!plant && plant.owner !== "vendor" && !!useDesign && (useDesign.items || []).length > 0;
  const adjList = canAdjust
    ? (useDesign.items || []).map((it) => ({ material_name: it.material_name, base: N(it.qty_kg), kg: N(adj[mk(it.material_name)]) }))
      .filter((a) => a.kg !== 0)
    : [];
  const adjBad = adjList.find((a) => a.base + a.kg < -0.0005);
  // Grade / design / plant badla to purana badlav bekaar — saaf.
  useEffect(() => { setAdj({}); setAdjReason(""); setAdjOpen(false); }, [v.grade, v.design_id, v.plant_id]);

  // Plant chunte hi side apne aap tay — vendor ka plant = site wali screen.
  const pickPlant = (id) => {
    const p = plantById(meta, id);
    setV((x) => ({ ...x, plant_id: id, contract_id: "", entered_side: defaultSide(p) }));
  };
  const pickOrder = (id) => {
    const o = orders.find((x) => Number(x.id) === Number(id));
    if (!o) { upd("order_id", id); return; }
    setV((x) => ({ ...x, order_id: id, grade: o.grade || x.grade,
      plant_id: o.plant_id ? String(o.plant_id) : x.plant_id,
      contract_id: o.contract_id ? String(o.contract_id) : x.contract_id,
      entered_side: o.plant_id ? defaultSide(plantById(meta, o.plant_id)) : x.entered_side }));
  };

  const save = async () => {
    if (adjBad) { setErr(t("rmc.mix_below_zero", { name: adjBad.material_name })); return; }
    if (adjList.length && !adjReason.trim()) { setErr(t("rmc.mix_reason_needed")); return; }
    setErr(""); setBusy(true);
    const r = await rpost("/dispatches", {
      order_id: v.order_id || null, project_id: v.project_id || null, plant_id: v.plant_id || null,
      contract_id: v.contract_id || null, grade: v.grade, qty_cum: v.qty_cum,
      design_id: v.design_id || null, equipment_id: v.equipment_id || null,
      vehicle_no: v.vehicle_no || null, driver_name: v.driver_name || null,
      entered_side: v.entered_side, vendor_challan_no: isSite ? (v.vendor_challan_no || null) : null,
      batch_at: v.batch_at || null, photo_urls: v.photo_urls, remark: v.remark || null,
      temp_dispatch_c: bit ? numOrNull(v.temp_dispatch_c) : null,
      mix_adjust: adjList.map((a) => ({ material_name: a.material_name, kg: a.kg })),
      mix_adjust_reason: adjList.length ? adjReason.trim() : null,
    });
    setBusy(false);
    if (!r || !r.success) { setErr((r && r.message) || t("rmc.save_failed")); return; }
    toast.success(r.message || t("rmc.challan_made", { no: (r.data && r.data.challan_no) || "" }));
    onSaved(); onClose();
  };

  const ready = v.project_id && v.plant_id && v.grade && N(v.qty_cum) > 0 && (!isSite || v.vendor_challan_no);

  return (
    <Modal open={open} onClose={onClose} width={720}
      title={isSite ? t("rmc.enter_vendor_challan") : t("rmc.make_challan")}
      sub={isSite ? t("rmc.enter_vendor_challan_sub") : t("rmc.make_challan_sub")}
      footer={<>
        <Btn ghost onClick={onClose}>{t("common.cancel")}</Btn>
        <Btn onClick={save} disabled={busy || !ready}>{busy ? t("rmc.saving") : t("common.save")}</Btn>
      </>}>
      <Grid>
        <Field label={t("common.project")} span={2}>
          <SearchSelect value={v.project_id} onChange={(k) => setV((x) => ({ ...x, project_id: k, order_id: "" }))} accent={T.ind}
            options={(meta.projects || []).map((p) => ({ id: p.id, name: p.name }))} placeholder={t("rmc.select_project")} />
        </Field>
        <Field label={t("rmc.order")} hint={t("rmc.order_optional")}>
          <PickSelect style={inp} value={v.order_id} onChange={(e) => pickOrder(e.target.value)}>
            <option value="">{t("rmc.no_order")}</option>
            {orders.map((o) => <option key={o.id} value={o.id}>{o.order_no} · {o.grade} · {cum(o.qty_cum)} {unitOf(o)}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("rmc.plant")}>
          <PickSelect style={inp} value={v.plant_id} onChange={(e) => pickPlant(e.target.value)}>
            <option value="">{t("rmc.select_plant")}</option>
            {(meta.plants || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("rmc.arrangement")} hint={contract ? t("rmc.matrix_line", { mat: supplyLabel(contract.supply_material), veh: supplyLabel(contract.supply_vehicle) }) : ""}>
          <PickSelect style={inp} value={v.contract_id} onChange={(e) => upd("contract_id", e.target.value)}>
            <option value="">{t("rmc.no_arrangement")}</option>
            {contracts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("rmc.entered_side")} hint={plant ? t("rmc.side_hint") : ""}>
          <PickSelect style={inp} value={v.entered_side} onChange={(e) => upd("entered_side", e.target.value)}>
            <option value="plant">{t("rmc.side_plant")}</option>
            <option value="site">{t("rmc.side_site")}</option>
          </PickSelect>
        </Field>
        <Field label={t("rmc.grade")}>
          <input style={inp} list="rmc-challan-grades" value={v.grade}
            onChange={(e) => setV((x) => ({ ...x, grade: e.target.value, design_id: "" }))}
            placeholder={bit ? t("rmc.grade_bitumen_ph") : "M25"} />
          <datalist id="rmc-challan-grades">
            {gradeList.map((g) => <option key={g.grade} value={g.grade}>{g.unit}</option>)}
          </datalist>
        </Field>
        <Field label={t("rmc.qty_in", { unit })}>
          <input style={inp} type="number" step="0.01" value={v.qty_cum} onChange={(e) => upd("qty_cum", e.target.value)} placeholder={bit ? "10" : "6"} />
        </Field>
        {bit && (
          <Field label={t("rmc.temp_dispatch")} span={2}
            hint={gDesign && (gDesign.temp_min_c != null || gDesign.temp_max_c != null)
              ? t("rmc.temp_dispatch_hint", { min: fmtN(gDesign.temp_min_c), max: fmtN(gDesign.temp_max_c) })
              : t("rmc.temp_blank_hint")}>
            <input style={inp} type="number" step="0.1" value={v.temp_dispatch_c} placeholder="155"
              onChange={(e) => upd("temp_dispatch_c", e.target.value)} />
          </Field>
        )}
        {matShown && (
          <Field label={t("rmc.mix_design")} hint={t("rmc.design_auto_hint")}>
            <PickSelect style={inp} value={v.design_id} onChange={(e) => upd("design_id", e.target.value)}>
              <option value="">{t("rmc.design_active")}</option>
              {designs.map((d) => <option key={d.id} value={d.id}>{d.grade} · v{d.version}</option>)}
            </PickSelect>
          </Field>
        )}
        <Field label={bit ? t("rmc.vehicle_tipper") : t("rmc.tm")}>
          <PickSelect style={inp} value={v.equipment_id}
            onChange={(e) => {
              const eq = (meta.vehicles || []).find((x) => String(x.id) === e.target.value);
              setV((x) => ({ ...x, equipment_id: e.target.value, vehicle_no: eq && eq.registration_no ? eq.registration_no : x.vehicle_no }));
            }}>
            <option value="">{t("rmc.select_tm")}</option>
            {(meta.vehicles || []).map((e) => <option key={e.id} value={e.id}>{e.name}{e.capacity ? ` · ${e.capacity}` : ""}</option>)}
          </PickSelect>
        </Field>
        <Field label={t("rmc.vehicle_no")}>
          <input style={inp} value={v.vehicle_no} onChange={(e) => upd("vehicle_no", e.target.value)} placeholder={t("rmc.vehicle_no_ph")} />
        </Field>
        <Field label={t("rmc.driver")}>
          <input style={inp} value={v.driver_name} onChange={(e) => upd("driver_name", e.target.value)} />
        </Field>
        <Field label={t("rmc.batch_at")}>
          <input style={inp} type="datetime-local" value={v.batch_at} onChange={(e) => upd("batch_at", e.target.value)} />
        </Field>
        {isSite && (
          <Field label={t("rmc.vendor_challan_no")} hint={t("rmc.vendor_challan_hint")}>
            <input style={inp} value={v.vendor_challan_no} onChange={(e) => upd("vendor_challan_no", e.target.value)} />
          </Field>
        )}
        <Field label={t("rmc.remark")} span={2}>
          <input style={inp} value={v.remark} onChange={(e) => upd("remark", e.target.value)} />
        </Field>
        <PhotosField value={v.photo_urls} onChange={(u) => upd("photo_urls", u)} label={t("rmc.challan_photos")} />
      </Grid>

      {canAdjust && (
        <MixAdjustBox design={useDesign} qty={v.qty_cum} unit={unit} adj={adj} setAdj={setAdj}
          reason={adjReason} setReason={setAdjReason} open={adjOpen} setOpen={setAdjOpen} />
      )}

      {matShown
        ? <div style={{ marginTop: 14 }}><Notice>{t("rmc.stock_will_drop")}</Notice></div>
        : <div style={{ marginTop: 14 }}><Notice tone="warn">{t("rmc.material_not_ours")}</Notice></div>}
      {!transportShown && contract && <Notice tone="warn">{t("rmc.transport_customer")}</Notice>}
      {/* Temperature na bhara ya seema se bahar — challan banega, par PM/Admin
          ke paas jaayega. Pehle hi bata do taaki aadmi jaan-boojh kar bhare. */}
      {bit && (tempNum == null
        ? <Notice tone="warn">{t("rmc.temp_blank_review")}</Notice>
        : gDesign && ((gDesign.temp_min_c != null && tempNum < N(gDesign.temp_min_c)) || (gDesign.temp_max_c != null && tempNum > N(gDesign.temp_max_c)))
          ? <Notice tone="warn">{t("rmc.temp_out_review")}</Notice> : null)}

      <ErrBox>{err}</ErrBox>
      {err && (wantsLead(err) || wantsStore(err)) && (
        <div style={{ marginTop: 8 }}>
          <Btn size="sm" ghost onClick={() => { onClose(); onGoSetup(wantsLead(err) ? "leads" : "plants"); }}>
            {wantsLead(err) ? t("rmc.go_add_lead") : t("rmc.go_plant_store")}
          </Btn>
        </div>
      )}
    </Modal>
  );
}

// ── Site par accept ───────────────────────────────────────────────
export function AcceptForm({ open, dispatch, onClose, onDone }) {
  const toast = useToast();
  const [v, setV] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [lim, setLim] = useState(null);
  const bit = isBitumen(dispatch);
  useEffect(() => {
    if (!open || !dispatch) return;
    setV({ accepted_cum: String(N(dispatch.qty_cum)), reject_reason: "", reject_note: "", slump_mm: "",
      cubes_taken: "", arrived_at: "", unload_start_at: "", unload_end_at: "", photo_urls: [], temp_lay_c: "" });
    setErr("");
    setLim(null);
    // Bichhane ki seema design par hai — list me nahi aati, detail se lo.
    if (dispatch.product_kind === "bitumen") {
      let alive = true;
      rget(`/dispatches/${dispatch.id}`).then((r) => { if (alive) setLim(dataOf(r, null)); });
      return () => { alive = false; };
    }
    return undefined;
  }, [open, dispatch]);
  if (!dispatch) return null;
  const unit = unitOf(dispatch);
  const layMin = lim && lim.lay_temp_min_c != null ? N(lim.lay_temp_min_c) : null;
  const layNum = v.temp_lay_c === "" || v.temp_lay_c == null ? null : N(v.temp_lay_c);

  const upd = (k, val) => setV((x) => ({ ...x, [k]: val }));
  const sent = N(dispatch.qty_cum);
  const taken = N(v.accepted_cum);
  const short = taken < sent - 0.0001;
  const over = taken > sent + 0.0001;
  const needsReason = short && !v.reject_reason;

  const save = async () => {
    setErr(""); setBusy(true);
    const r = await rpost(`/dispatches/${dispatch.id}/accept`, {
      accepted_cum: v.accepted_cum === "" ? null : Number(v.accepted_cum),
      reject_reason: short ? v.reject_reason || null : null,
      reject_note: short ? v.reject_note || null : null,
      slump_mm: v.slump_mm === "" ? null : Number(v.slump_mm),
      cubes_taken: v.cubes_taken === "" ? null : Number(v.cubes_taken),
      arrived_at: v.arrived_at || null, unload_start_at: v.unload_start_at || null,
      unload_end_at: v.unload_end_at || null, photo_urls: v.photo_urls,
      temp_lay_c: bit ? numOrNull(v.temp_lay_c) : null,
    });
    setBusy(false);
    if (!r || !r.success) { setErr((r && r.message) || t("rmc.save_failed")); return; }
    toast.success(r.message || t("rmc.accept_done"));
    onDone(); onClose();
  };

  return (
    <Modal open={open} onClose={onClose} width={700}
      title={t("rmc.accept_title", { no: dispatch.challan_no })}
      sub={[dispatch.project_name, dispatch.grade, cum(sent) + " " + unit].filter(Boolean).join(" · ")}
      footer={<>
        <Btn ghost onClick={onClose}>{t("common.cancel")}</Btn>
        <Btn c={T.grn} onClick={save} disabled={busy || over || needsReason}>{busy ? t("rmc.saving") : t("rmc.accept_btn")}</Btn>
      </>}>
      <Grid>
        <Field label={t("rmc.accepted_in", { unit })} hint={t("rmc.accepted_hint", { sent: cum(sent), unit })}>
          <input style={inp} type="number" step="0.01" value={v.accepted_cum} onChange={(e) => upd("accepted_cum", e.target.value)} />
        </Field>
        <Field label={t("rmc.returned_cum")}>
          <div style={{ ...inp, background: T.surfaceB, color: short ? T.red : T.t3, fontWeight: 700 }}>
            {cum(Math.max(0, sent - taken))}
          </div>
        </Field>
        {short && (<>
          <Field label={t("rmc.reject_reason")}>
            <PickSelect style={inp} value={v.reject_reason} onChange={(e) => upd("reject_reason", e.target.value)}>
              <option value="">{t("rmc.pick_reason")}</option>
              {(bit ? REJECT_REASONS_BIT : REJECT_REASONS).map((r) => <option key={r} value={r}>{rejectReasonLabel(r)}</option>)}
            </PickSelect>
          </Field>
          <Field label={t("rmc.reject_note")}>
            <input style={inp} value={v.reject_note} onChange={(e) => upd("reject_note", e.target.value)} />
          </Field>
        </>)}
        {bit ? (
          <Field label={t("rmc.temp_lay")} hint={layMin != null ? t("rmc.temp_lay_hint", { min: fmtN(layMin) }) : t("rmc.temp_blank_hint")}>
            <input style={inp} type="number" step="0.1" value={v.temp_lay_c} onChange={(e) => upd("temp_lay_c", e.target.value)} placeholder="145" />
          </Field>
        ) : (
          <Field label={t("rmc.slump_mm")}>
            <input style={inp} type="number" value={v.slump_mm} onChange={(e) => upd("slump_mm", e.target.value)} placeholder="110" />
          </Field>
        )}
        <Field label={bit ? t("rmc.samples_taken") : t("rmc.cubes_taken")}>
          <input style={inp} type="number" value={v.cubes_taken} onChange={(e) => upd("cubes_taken", e.target.value)} placeholder="3" />
        </Field>
        <Field label={t("rmc.arrived_at")}>
          <input style={inp} type="datetime-local" value={v.arrived_at} onChange={(e) => upd("arrived_at", e.target.value)} />
        </Field>
        <Field label={t("rmc.unload_start")}>
          <input style={inp} type="datetime-local" value={v.unload_start_at} onChange={(e) => upd("unload_start_at", e.target.value)} />
        </Field>
        <Field label={t("rmc.unload_end")}>
          <input style={inp} type="datetime-local" value={v.unload_end_at} onChange={(e) => upd("unload_end_at", e.target.value)} />
        </Field>
        <PhotosField value={v.photo_urls} onChange={(u) => upd("photo_urls", u)} label={t("rmc.accept_photos")} />
      </Grid>
      {over && <div style={{ marginTop: 12 }}><Notice tone="warn">{t("rmc.over_sent")}</Notice></div>}
      {needsReason && <div style={{ marginTop: 12 }}><Notice tone="warn">{t("rmc.short_needs_reason")}</Notice></div>}
      {bit && taken > 0.0001 && (layNum == null
        ? <div style={{ marginTop: 12 }}><Notice tone="warn">{t("rmc.temp_blank_review")}</Notice></div>
        : layMin != null && layNum < layMin
          ? <div style={{ marginTop: 12 }}><Notice tone="warn">{t("rmc.temp_out_review")}</Notice></div> : null)}
      <ErrBox>{err}</ErrBox>
    </Modal>
  );
}

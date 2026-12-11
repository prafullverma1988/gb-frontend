// Partners: who brings clients and who bills them, and the commission /
// settlement ledger that follows every client payment. Blackbox (the owner)
// is a row here too — its name, GSTIN and bank print on bills it issues.
// Lines are created by the server when a client's bill is marked paid; this
// screen settles them ("Phynaxon ko diya" / "Phynaxon se liya").
import { useState, useEffect, useCallback } from "react";
import { apiFetch, API, tok, T, fmtDate, fmtMoney, IcPlus, IcEdit, IcChevL, IcDownload, IcUsers } from "./tokens";
import { Toast, StatCard, KpiGrid, Badge, Btn, InputField, SelectField, PageHeader, Page, Modal, Card,
         Skeleton, EmptyState, tb } from "./ui";
import { todayISO } from "../../utils/today";

const fmtRs = n => "₹" + (parseFloat(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const COMM_TYPES = [
  { value: "none",      label: "Koi nahi" },
  { value: "recurring", label: "Har bill par" },
  { value: "one_time",  label: "Sirf pehle bill par" },
];
const commText = (type, mode, value) => !type || type === "none" || !parseFloat(value) ? "Koi commission nahi"
  : `${mode === "fixed" ? fmtRs(value) : `${parseFloat(value)}%`} ${type === "one_time" ? "sirf pehle bill par" : "har bill par"}`;

// Server PDF → new tab (needs the auth header, so not a plain link).
async function openPdf(path, setToast) {
  try {
    const res = await fetch(API + path, { headers: { Authorization: "Bearer " + tok() } });
    if (!(res.headers.get("content-type") || "").includes("pdf")) {
      const j = await res.json().catch(() => ({}));
      return setToast({ msg: j.message || "PDF nahi bani", type: "error" });
    }
    const url = URL.createObjectURL(await res.blob());
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    setToast({ msg: "PDF nahi bani — " + e.message, type: "error" });
  }
}

function PartnerFormModal({ initial, onClose, onSaved, setToast }) {
  const [f, setF] = useState({
    name: "", contact_person: "", phone: "", email: "", gstin: "", pan: "", address: "", city: "", state: "",
    bank_name: "", bank_account: "", bank_ifsc: "", upi_id: "", invoice_prefix: "",
    default_commission_type: "none", default_commission_mode: "percent", default_commission_value: 0, notes: "",
    ...(initial || {}),
  });
  const [saving, setSaving] = useState(false);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));
  const save = async () => {
    setSaving(true);
    const body = { ...f };
    delete body.id; delete body.is_owner; delete body.created_at; delete body.updated_at;
    const res = await apiFetch(initial?.id ? `/saas-admin/partners/${initial.id}` : "/saas-admin/partners",
      { method: initial?.id ? "PUT" : "POST", body });
    setSaving(false);
    if (res.success) { setToast({ msg: res.message }); onSaved(); onClose(); }
    else setToast({ msg: res.message || "Failed", type: "error" });
  };
  const sec = (t) => <div style={{ fontSize:13.5, fontWeight:600, color:T.t1, marginTop:6 }}>{t}</div>;
  return (
    <Modal width={640} title={initial?.id ? `Edit — ${initial.name}` : "Naya Partner"}
      sub="Bill par isi ka naam, GSTIN, pata aur bank chhapta hai (jab ye bill karta hai)" onClose={onClose}
      footer={<>
        <Btn onClick={onClose} variant="outline">Cancel</Btn>
        <Btn onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</Btn>
      </>}>
        <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
          <div style={{ display:"grid", gridTemplateColumns:"1.4fr 1fr", gap:10 }}>
            <InputField label="Naam" required value={f.name} onChange={set("name")}/>
            <InputField label="Contact person" value={f.contact_person || ""} onChange={set("contact_person")}/>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr 1fr", gap:10 }}>
            <InputField label="Phone" value={f.phone || ""} onChange={set("phone")}/>
            <InputField label="Email" value={f.email || ""} onChange={set("email")}/>
            <InputField label="GSTIN" value={f.gstin || ""} onChange={set("gstin")}/>
            <InputField label="PAN" value={f.pan || ""} onChange={set("pan")}/>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"2fr 1fr 1fr", gap:10 }}>
            <InputField label="Pata" value={f.address || ""} onChange={set("address")}/>
            <InputField label="City" value={f.city || ""} onChange={set("city")}/>
            <InputField label="State" value={f.state || ""} onChange={set("state")}/>
          </div>
          {sec("Bank (bill / statement par 'Payment to')")}
          <div style={{ display:"grid", gridTemplateColumns:"1.2fr 1fr 1fr 1fr", gap:10 }}>
            <InputField label="Bank" value={f.bank_name || ""} onChange={set("bank_name")}/>
            <InputField label="A/c no." value={f.bank_account || ""} onChange={set("bank_account")}/>
            <InputField label="IFSC" value={f.bank_ifsc || ""} onChange={set("bank_ifsc")}/>
            <InputField label="UPI" value={f.upi_id || ""} onChange={set("upi_id")}/>
          </div>
          {!initial?.is_owner && (
            <>
              {sec("Default commission (nayi deal me pehle se bhar jata hai)")}
              <div style={{ display:"grid", gridTemplateColumns:"1.4fr 1fr 1fr 1fr", gap:10 }}>
                <SelectField label="Kab" value={f.default_commission_type} onChange={set("default_commission_type")} options={COMM_TYPES}/>
                <SelectField label="Kaise" value={f.default_commission_mode} onChange={set("default_commission_mode")}
                  options={[{ value:"percent", label:"% of bill" }, { value:"fixed", label:"Fixed ₹" }]}/>
                <InputField label={f.default_commission_mode === "fixed" ? "₹" : "%"} type="number" value={f.default_commission_value} onChange={set("default_commission_value")}/>
                <InputField label="Bill no. prefix" value={f.invoice_prefix || ""} onChange={set("invoice_prefix")} placeholder="PHX/INV/"/>
              </div>
            </>
          )}
          <InputField label="Note" value={f.notes || ""} onChange={set("notes")}/>
        </div>
    </Modal>
  );
}

function PartnerDetail({ partnerId, onBack, setToast }) {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState({});
  const [settleDate, setSettleDate] = useState(todayISO());
  const [settleRef, setSettleRef] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiFetch(`/saas-admin/partners/${partnerId}`).then(res => { setData(res.success ? res.data : false); setSel({}); });
  }, [partnerId]);
  useEffect(() => { load(); }, [load]);

  const post = async (path, body, okMsg) => {
    setBusy(true);
    const res = await apiFetch(path, { method: "POST", body: body || {} });
    setBusy(false);
    if (res.success) { setToast({ msg: res.message || okMsg }); load(); }
    else setToast({ msg: res.message || "Failed", type: "error" });
    return res.success;
  };

  if (data === null) return <Page><Skeleton rows={6}/></Page>;
  if (!data) return <Page><EmptyState title="Load nahi hua." action={<Btn variant="outline" onClick={onBack}>← Back</Btn>}/></Page>;

  const { partner: p, deals, lines } = data;
  const due = lines.filter(l => l.status === "due");
  const payDue = due.filter(l => l.direction === "pay_partner");
  const colDue = due.filter(l => l.direction === "collect_from_partner");
  const total = (arr) => arr.reduce((a, l) => a + (parseFloat(l.settle_amount) || 0), 0);
  const picked = due.filter(l => sel[l.id]);
  const pickedNet = picked.reduce((a, l) => a + (l.direction === "collect_from_partner" ? 1 : -1) * (parseFloat(l.settle_amount) || 0), 0);

  const NUM_COLS = ["Bill (GST se pehle)", "Commission", "Rakam"];
  const tdNum = { ...tb.td, ...tb.num };
  return (
    <Page>
      <Btn variant="ghost" size="sm" onClick={onBack} style={{ marginBottom:10, marginLeft:-8 }}>
        <IcChevL size={14}/> Back
      </Btn>
      <PageHeader
        title={<span style={{ display:"inline-flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          {p.name} {p.is_owner ? <Badge text="OWNER" color={T.pur}/> : null}
        </span>}
        sub={[p.contact_person, p.phone, p.email, p.gstin && `GSTIN ${p.gstin}`, p.bank_account && `A/c ${p.bank_account}`].filter(Boolean).join(" · ") || "Details nahi bhari — Edit se bharo (bill par chhapti hain)"}
        right={<>
          {!p.is_owner && <Btn variant="outline" onClick={() => openPdf(`/saas-admin/partners/${p.id}/statement.pdf`, setToast)}><IcDownload size={13}/> Statement PDF</Btn>}
          <Btn variant="outline" onClick={() => setEdit(true)}><IcEdit size={13}/> Edit</Btn>
        </>}/>

      {!p.is_owner && (
        <KpiGrid min={220}>
          <StatCard label={`${p.name} se lena`} value={fmtRs(total(colDue))} sub={`${colDue.length} line · bill ${p.name} ne liya, Blackbox ka hissa`} Icon={IcUsers}/>
          <StatCard label={`${p.name} ko dena`} value={fmtRs(total(payDue))} sub={`${payDue.length} line · commission`} Icon={IcUsers}/>
          <StatCard label="Default commission" value={commText(p.default_commission_type, p.default_commission_mode, p.default_commission_value)} sub="nayi deal me pehle se" Icon={IcUsers}/>
        </KpiGrid>
      )}

      <Card pad={0} style={{ overflow:"hidden", marginBottom:16 }} title={`Deals (${deals.length})`}>
        {deals.length === 0 && <EmptyState text="Abhi koi contract is partner se juda nahi — Customers → client → Subscription → Deal."/>}
        {deals.map((d, idx) => (
          <div key={d.id} className="hqk-row" style={{ padding:"11px 16px", borderBottom: idx === deals.length - 1 ? "none" : `1px solid ${T.b1}`, display:"flex", gap:14, alignItems:"center", fontSize:12.5 }}>
            <div style={{ flex:1, fontWeight:600, color:T.t1 }}>{d.client_name}</div>
            <div style={{ color:T.t3 }}>{Number(d.sourced_by_partner_id) === p.id ? "Laya" : ""}{Number(d.sourced_by_partner_id) === p.id && Number(d.billed_by_partner_id) === p.id ? " + " : ""}{Number(d.billed_by_partner_id) === p.id ? "Bill karta hai" : ""}</div>
            <div style={{ color:T.t2 }}>{Number(d.sourced_by_partner_id) === p.id ? commText(d.commission_type, d.commission_mode, d.commission_value) : "—"}</div>
            <div style={{ color:T.t4 }}>{fmtDate(d.start_date)} – {fmtDate(d.end_date)}</div>
            <Badge text={d.status} color={d.status === "active" ? T.grn : T.slt}/>
          </div>
        ))}
      </Card>

      <Card pad={0} style={{ overflow:"hidden" }} title={`Len-den lines (${lines.length})`}
        sub="Client ka bill paid hote hi line banti hai · rakam GST chhod kar · tick karke settle karo">
        {lines.length === 0 && <EmptyState text="Abhi koi line nahi."/>}
        {lines.length > 0 && (
          <div className="gbf-box" style={{ overflowX:"auto" }}>
            <table className="gbf" style={tb.table}>
              <thead><tr>
                {["", "Client paid", "Client / bill", "Bill (GST se pehle)", "Commission", "Kis taraf", "Rakam", "Status", ""].map((h, i) =>
                  <th key={i} style={NUM_COLS.includes(h) ? { ...tb.th, ...tb.num } : tb.th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {lines.map(l => {
                  const off = l.status === "cancelled";
                  return (
                    <tr key={l.id} className="hqk-row" style={{ opacity: off ? 0.45 : 1, background: l.needs_review ? T.redL : undefined }}>
                      <td style={tb.td}>{l.status === "due" && <input type="checkbox" checked={!!sel[l.id]} onChange={e => setSel(s => ({ ...s, [l.id]: e.target.checked }))}/>}</td>
                      <td style={{ ...tb.td, whiteSpace:"nowrap" }}>{fmtDate(l.paid_at)}</td>
                      <td style={tb.td}><div style={{ fontWeight:600, color:T.t1 }}>{l.client_name}</div><div style={tb.meta}>{l.period_label}{l.invoice_no ? ` · ${l.invoice_no}` : ""}</div></td>
                      <td style={tdNum}>{fmtRs(l.invoice_net)}</td>
                      <td style={tdNum}>{parseFloat(l.commission_amount) ? <>{fmtRs(l.commission_amount)}<div style={tb.meta}>{commText(l.commission_type, l.commission_mode, l.commission_value)}</div></> : "—"}</td>
                      <td style={tb.td}>{l.direction === "pay_partner" ? `${p.name} ko dena` : `${p.name} se lena`}</td>
                      <td style={{ ...tdNum, fontWeight:600, color:T.t1 }}>{fmtRs(l.settle_amount)}</td>
                      <td style={tb.td}>
                        <Badge text={l.status === "due" ? "BAAKI" : l.status === "settled" ? "SETTLED" : "CANCEL"} color={l.status === "due" ? T.amb : l.status === "settled" ? T.grn : T.slt}/>
                        {l.status === "settled" && <div style={{ fontSize:11, color:T.t4, marginTop:2 }}>{fmtDate(l.settled_at)}{l.settle_ref ? ` · ${l.settle_ref}` : ""}</div>}
                        {l.cancel_reason && <div style={{ fontSize:11, color:T.t4, marginTop:2 }}>{l.cancel_reason}</div>}
                        {l.needs_review ? <div style={{ fontSize:11, color:T.red, marginTop:2, maxWidth:220 }}>{l.review_note}</div> : null}
                      </td>
                      <td style={{ ...tb.td, whiteSpace:"nowrap" }}>
                        {l.needs_review ? <Btn variant="outline" size="sm" color={T.red} disabled={busy} onClick={() => {
                          const note = window.prompt("Partner ke saath kya tay hua? (nishaan hatega)");
                          if (note !== null) post(`/saas-admin/partner-lines/${l.id}/clear-review`, { note });
                        }}>Theek kiya</Btn> : null}
                        {l.status === "settled" && !l.needs_review && <Btn variant="outline" size="sm" color={T.amb} disabled={busy}
                          onClick={() => window.confirm("Ye line wapas 'baaki' me karni hai?") && post(`/saas-admin/partner-lines/${l.id}/unsettle`)}>Wapas</Btn>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {picked.length > 0 && (
          <div style={{ padding:"12px 16px", borderTop:`1px solid ${T.b1}`, background:T.surfaceB, display:"flex", alignItems:"flex-end", gap:10, flexWrap:"wrap" }}>
            <div style={{ fontSize:12.5, color:T.t2, flex:1, minWidth:220, paddingBottom:9 }}>
              {picked.length} line chuni · {pickedNet >= 0 ? `${p.name} se lena` : `${p.name} ko dena`} <strong>{fmtRs(Math.abs(pickedNet))}</strong>
            </div>
            <div style={{ width:160 }}><InputField label="Date" type="date" value={settleDate} onChange={setSettleDate}/></div>
            <div style={{ width:220 }}><InputField label="Reference (UTR / cheque)" value={settleRef} onChange={setSettleRef}/></div>
            <Btn color={T.grn} disabled={busy} style={{ marginBottom:1 }} onClick={async () => {
              const okd = await post(`/saas-admin/partners/${p.id}/settle`, { line_ids: picked.map(l => l.id), settled_at: settleDate, settle_ref: settleRef });
              if (okd) setSettleRef("");
            }}>Settle karo</Btn>
          </div>
        )}
      </Card>

      {edit && <PartnerFormModal initial={p} onClose={() => setEdit(false)} onSaved={load} setToast={setToast}/>}
    </Page>
  );
}

function TabPartners() {
  const [rows, setRows] = useState(null);
  const [selId, setSelId] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [toast, setToast] = useState(null);

  const load = useCallback(() => {
    apiFetch("/saas-admin/partners").then(res => setRows(res.success ? res.data : []));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (selId) return (
    <>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}
      <PartnerDetail partnerId={selId} onBack={() => { setSelId(null); load(); }} setToast={setToast}/>
    </>
  );

  const list = rows || [];
  const sum = (k) => list.reduce((a, r) => a + (parseFloat(r[k]) || 0), 0);
  const ROW = "1.6fr 0.8fr 1fr 1fr 1fr";
  return (
    <Page title="Partners" sub="Kaun client laya, kaun bill karta hai, commission — client ka paisa aane par line banti hai"
      actions={<Btn onClick={() => setShowNew(true)}><IcPlus size={14}/> Partner</Btn>}>
      {toast && <Toast {...toast} onClose={() => setToast(null)}/>}
      <KpiGrid min={220}>
        <StatCard label="Partners se lena (baaki)" value={"₹" + fmtMoney(sum("collect_due"))} sub="jo bill partner ne liya, Blackbox ka hissa" Icon={IcUsers}/>
        <StatCard label="Partners ko dena (baaki)" value={"₹" + fmtMoney(sum("pay_due"))} sub="commission, jahan Blackbox ne bill liya" Icon={IcUsers}/>
        <StatCard label="Commission (kul)" value={"₹" + fmtMoney(sum("commission_total"))} sub="client ke paid bills par" Icon={IcUsers}/>
      </KpiGrid>
      <div style={tb.wrap}>
        {rows === null && <Skeleton rows={4} style={{ padding:16 }}/>}
        {list.map((r, idx) => (
          <div key={r.id} onClick={() => setSelId(r.id)} className="hqk-row"
            style={{ ...tb.line(ROW), cursor:"pointer", opacity: r.is_active ? 1 : 0.5,
              ...(idx === list.length - 1 ? { borderBottom:"none" } : null) }}>
            <div style={{ minWidth:0 }}>
              <div style={{ ...tb.primary, display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                {r.name} {r.is_owner ? <Badge text="OWNER" color={T.pur}/> : null}
                {Number(r.review_count) > 0 && <Badge text={`${r.review_count} DHYAN`} color={T.red}/>}
              </div>
              <div style={tb.meta}>{r.is_owner ? "Direct deal aur Blackbox ke naam ke bill" : commText(r.default_commission_type, r.default_commission_mode, r.default_commission_value)}</div>
            </div>
            <div style={{ fontSize:12.5, color:T.t2 }}>{r.client_count} client</div>
            <div style={{ fontSize:12.5, color:T.t2 }}>Commission {fmtRs(r.commission_total)}</div>
            <div style={{ fontSize:12.5, color: parseFloat(r.collect_due) ? T.grn : T.t4 }}>Lena {fmtRs(r.collect_due)}</div>
            <div style={{ fontSize:12.5, color: parseFloat(r.pay_due) ? T.amb : T.t4 }}>Dena {fmtRs(r.pay_due)}</div>
          </div>
        ))}
      </div>
      {showNew && <PartnerFormModal onClose={() => setShowNew(false)} onSaved={load} setToast={setToast}/>}
    </Page>
  );
}

export { openPdf, COMM_TYPES, commText };
export default TabPartners;

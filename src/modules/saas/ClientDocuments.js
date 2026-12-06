// Agreement & documents of a paying client — the signed deal, quotation, PO
// and add-on approvals, so a rate or deal question is always answered from
// the paper. Client-level: every company of the client shows the same list
// (Customers → client, and the company's Agreement tab). Nothing is
// hard-deleted — a removed file stays on record with who, when and why.
import { useState, useEffect, useCallback } from "react";
import { apiFetch, T, fmtDate, fmtDateTime, IcPlus, IcDownload, IcX, IcChk, IcFolder } from "./tokens";
import { Badge, Btn, InputField, SelectField, Card, Skeleton } from "./ui";
import { todayISO } from "../../utils/today";

const CLOUD_NAME = "dd632nqfm";
const UPLOAD_PRESET = "gb_buildcon_drawings";

const DOC_TYPES = [
  { value: "agreement",      label: "Agreement" },
  { value: "quotation",      label: "Quotation" },
  { value: "work_order",     label: "Work Order / PO" },
  { value: "addon_approval", label: "Add-on Approval" },
  { value: "other",          label: "Other" },
];
const TYPE_LABEL = Object.fromEntries(DOC_TYPES.map(t => [t.value, t.label]));

// Straight to Cloudinary like every other attachment in the app; PDF and
// Office files go up as "raw" so they download as the original file.
async function uploadDocFile(file) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", UPLOAD_PRESET);
  fd.append("folder", "sanchalan/saas_agreements");
  const raw = file.type === "application/pdf" || /\.(pdf|doc|docx|xls|xlsx)$/i.test(file.name);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${raw ? "raw" : "image"}/upload`, { method: "POST", body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || "Upload failed");
  return { file_url: data.secure_url, file_name: file.name, file_size: file.size };
}

const sizeStr = (b) => !b ? "" : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(Math.round(b / 1024), 1)} KB`;

const EMPTY = { doc_type: "agreement", title: "", doc_date: "", notes: "", is_final: true };

// Link jo button jaisa dikhe — kit ke Btn outline/sm jaisa (Btn <button> hai, ye <a>).
const linkBtn = { height: 28, padding: "0 10px", borderRadius: 7, border: `1px solid ${T.b2}`, background: T.surface, color: T.t1,
  fontSize: 12, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap",
  flexShrink: 0, boxSizing: "border-box" };
const rowTitle = { fontSize: 13, fontWeight: 600, color: T.t1, display: "flex", alignItems: "center", gap: 8 };
const rowMeta  = { fontSize: 11.5, color: T.t4, marginTop: 2 };
const rowNote  = { fontSize: 12, color: T.t3, marginTop: 3 };

function ClientDocuments({ clientId, setToast }) {
  const [docs, setDocs] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const [f, setF] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    apiFetch(`/saas-admin/clients/${clientId}/documents`)
      .then(res => setDocs(res.success ? res.data : []))
      .catch(() => setDocs([]));
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  const toast = (msg, type) => setToast && setToast({ msg, type });

  const save = async () => {
    if (!file) return toast("File chuno", "error");
    if (!f.title.trim()) return toast("File ka naam likho", "error");
    setSaving(true);
    try {
      const up = await uploadDocFile(file);
      const res = await apiFetch(`/saas-admin/clients/${clientId}/documents`, {
        method: "POST", body: { ...f, is_final: f.doc_type === "agreement" && f.is_final, ...up },
      });
      if (res.success) {
        toast(res.message || "File save ho gayi");
        setShowForm(false); setF(EMPTY); setFile(null); load();
      } else toast(res.message || "Failed", "error");
    } catch (e) {
      toast(e.message || "Upload failed", "error");
    }
    setSaving(false);
  };

  const post = async (path, body, okMsg) => {
    const res = await apiFetch(path, { method: "POST", body: body || {} });
    if (res.success) { toast(res.message || okMsg); load(); }
    else toast(res.message || "Failed", "error");
  };

  const remove = (d) => {
    const reason = window.prompt(`"${d.title}" hatane ki wajah? (file record me rahegi)`);
    if (reason === null) return;
    post(`/saas-admin/client-documents/${d.id}/remove`, { reason });
  };

  const live = (docs || []).filter(d => !d.removed_at);
  const removed = (docs || []).filter(d => d.removed_at);
  const final = live.find(d => d.is_final);
  const rest = live.filter(d => !d.is_final);

  const docMeta = (d) => [
    TYPE_LABEL[d.doc_type] || d.doc_type,
    d.doc_date && fmtDate(d.doc_date),
    d.addon_qty && `Add-on +${d.addon_qty} (seat ${d.addon_seat_from}–${d.addon_seat_to})`,
    sizeStr(d.file_size),
  ].filter(Boolean).join(" · ");

  const openBtn = (d) => (
    <a href={d.file_url} target="_blank" rel="noreferrer" className="hqk-btn" style={linkBtn}>
      <IcDownload size={12}/> Kholo
    </a>
  );

  return (
    <Card pad={0} style={{ overflow: "hidden" }}
      title="Agreement & Documents"
      sub="Deal ka kaagaz — rate ya terms par sawaal ho to yahi dekho. File kabhi delete nahi hoti."
      right={!showForm && <Btn size="sm" onClick={() => setShowForm(true)}><IcPlus size={12}/> File jodo</Btn>}>

      {showForm && (
        <div style={{ padding: "16px", borderBottom: `1px solid ${T.b1}`, background: T.surfaceB, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr 1fr", gap: 10 }}>
            <SelectField label="Type" value={f.doc_type} onChange={v => setF(p => ({ ...p, doc_type: v }))} options={DOC_TYPES}/>
            <InputField label="Naam" required value={f.title} onChange={v => setF(p => ({ ...p, title: v }))} placeholder="Signed Agreement 2026-27"/>
            <InputField label="Date" type="date" value={f.doc_date || todayISO()} onChange={v => setF(p => ({ ...p, doc_date: v }))}/>
          </div>
          <InputField label="Note" value={f.notes} onChange={v => setF(p => ({ ...p, notes: v }))} placeholder="Optional — jaise 'Rate ₹10,000/user, 30 users committed'"/>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,image/*" onChange={e => setFile(e.target.files?.[0] || null)}
              style={{ fontSize: 12.5, color: T.t2, fontFamily: "inherit" }}/>
            {f.doc_type === "agreement" && (
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: T.t2, cursor: "pointer" }}>
                <input type="checkbox" checked={f.is_final} onChange={e => setF(p => ({ ...p, is_final: e.target.checked }))}/>
                Ye Final Agreement hai (pichhla "Purana" ban jayega)
              </label>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <Btn variant="outline" size="sm" onClick={() => { setShowForm(false); setF(EMPTY); setFile(null); }}>Cancel</Btn>
            <Btn size="sm" onClick={save} disabled={saving}>{saving ? "Upload ho raha hai..." : "Save"}</Btn>
          </div>
        </div>
      )}

      {docs === null && <div style={{ padding: "4px 16px" }}><Skeleton rows={3}/></div>}

      {docs !== null && (
        <div>
          <div style={{ padding: "12px 16px", borderBottom: `1px solid ${T.b1}`, display: "flex", alignItems: "center", gap: 12 }}>
            <IcFolder size={18} color={final ? T.grn : T.t4}/>
            {final ? (
              <>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={rowTitle}>
                    {final.title} <Badge text="FINAL AGREEMENT" color={T.grn}/>
                  </div>
                  <div style={rowMeta}>
                    {docMeta(final)} · {final.uploaded_by_name || "--"}, {fmtDateTime(final.created_at)}
                  </div>
                  {final.notes && <div style={rowNote}>{final.notes}</div>}
                </div>
                {openBtn(final)}
              </>
            ) : (
              <div style={{ fontSize: 12.5, color: T.amb, fontWeight: 600 }}>Final Agreement abhi upload nahi hua.</div>
            )}
          </div>

          {rest.map(d => (
            <div key={d.id} className="hqk-row" style={{ padding: "11px 16px", borderBottom: `1px solid ${T.b1}`, display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={rowTitle}>
                  {d.title}
                  {d.doc_type === "agreement" && <Badge text="Purana" color={T.slt}/>}
                </div>
                <div style={rowMeta}>{docMeta(d)} · {d.uploaded_by_name || "--"}, {fmtDateTime(d.created_at)}</div>
                {d.notes && <div style={rowNote}>{d.notes}</div>}
              </div>
              {openBtn(d)}
              {d.doc_type === "agreement" && (
                <Btn variant="outline" size="sm" onClick={() => window.confirm(`"${d.title}" ko Final Agreement banana hai?`) && post(`/saas-admin/client-documents/${d.id}/final`)}>
                  <IcChk size={12}/> Final banao
                </Btn>
              )}
              <Btn variant="outline" size="sm" color={T.red} onClick={() => remove(d)} title="Hatao — record me rahegi" style={{ width: 28, padding: 0 }}>
                <IcX size={12}/>
              </Btn>
            </div>
          ))}
          {final && (
            <div style={{ padding: "6px 16px", display: "flex", justifyContent: "flex-end", borderBottom: removed.length ? `1px solid ${T.b1}` : "none" }}>
              <Btn variant="ghost" size="sm" color={T.red} onClick={() => remove(final)} style={{ fontWeight: 500, marginRight: -10 }}>
                Final Agreement galat hai? Hatao
              </Btn>
            </div>
          )}

          {removed.length > 0 && (
            <div style={{ padding: "6px 16px 10px" }}>
              <Btn variant="ghost" size="sm" onClick={() => setShowRemoved(v => !v)} style={{ color: T.t3, marginLeft: -10 }}>
                {showRemoved ? "▾" : "▸"} Hatayi gayi files ({removed.length})
              </Btn>
              {showRemoved && removed.map(d => (
                <div key={d.id} style={{ padding: "8px 0", borderTop: `1px solid ${T.b1}`, marginTop: 6, display: "flex", alignItems: "center", gap: 10, opacity: 0.7 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, color: T.t2, textDecoration: "line-through" }}>{d.title}</div>
                    <div style={rowMeta}>{docMeta(d)} · hatayi {fmtDateTime(d.removed_at)} — {d.remove_reason}</div>
                  </div>
                  {openBtn(d)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export { uploadDocFile };
export default ClientDocuments;

// Project Dashboard — ek site ka paisa ek jagah (8 Dec 2026, Prafull).
// Project → Overview → "Finance". Server: GET /profit-dashboard/project/:id/dashboard
// (gb-backend utils/projectDashboard.js — wahi aankde jo Profit Dashboard / Finance P&L).
// Financial Reports VIEW wale ko hi.
// 19 Dec 2026: nazaara ab components/SiteMoneyView.js — wahi jo Profit Dashboard ke
// site drawer me (ek hi screen do jagah, taaki dono me kabhi alag na dikhe).

import React, { useState, useEffect } from "react";
import api from "../../config/api";
import { T } from "../shared/tokens";
import { t } from "../../i18n";
import SiteMoneyView from "../../components/SiteMoneyView";

const card = { background: T.surface, border: `1px solid ${T.b1}`, borderRadius: 10, padding: "14px 16px" };

export default function ProjectDashboard({ projectId, onGoTab }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    setData(null); setErr("");
    api.get(`/profit-dashboard/project/${projectId}/dashboard`, { timeoutMs: 60000 })
      .then((r) => { if (!live) return; if (r && r.success) setData(r.data); else setErr((r && r.message) || t("pdash.load_fail")); })
      .catch((e) => { if (live) setErr((e && e.message) || t("pdash.load_fail")); });
    return () => { live = false; };
  }, [projectId]);

  if (err) return <div style={{ ...card, color: T.red, fontSize: 12.5 }}>{err}</div>;
  if (!data) return <div style={{ ...card, color: T.t4, fontSize: 12.5 }}>{t("common.loading_2")}</div>;
  return <SiteMoneyView data={data} projectId={projectId} onGoTab={onGoTab} />;
}

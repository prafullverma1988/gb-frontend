// Sanchalan HQ — mera access (backend utils/saasAccess.js ka saar).
//
// Login par `user.hq` aata hai (aur /auth/permissions har minute use taaza
// karta hai). Panel khulte hi /team/me se ek baar aur poochte hain, taaki
// Owner ne abhi-abhi tick badla ho to bhi sahi desk dikhein. Asli rok server
// par hai — yahan sirf wahi dikhate hain jo khulega.
import { createContext, useContext, useEffect, useState } from "react";
import { apiFetch } from "./tokens";

function cachedHq() {
  try {
    const u = JSON.parse(localStorage.getItem("gb_user") || "null");
    if (u && u.hq) return u.hq;
    // Purana login (hq block se pehle ka) — Owner ko poora panel.
    if (u && u.role === "super_admin") return { owner: true, perms: [], scope: "all", role: "Owner" };
  } catch (_) { /* kharab cache */ }
  return null;
}

export function useHqAccess() {
  const [hq, setHq] = useState(cachedHq);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let dead = false;
    const pull = () => apiFetch("/saas-admin/team/me")
      .then((r) => { if (!dead && r && r.success) setHq(r.hq || null); })
      .catch(() => {})
      .finally(() => { if (!dead) setReady(true); });
    pull();
    // Owner ne beech me tick badla / daayra chhota kiya — desk bina reload badlein.
    const t = setInterval(pull, 90000);
    window.addEventListener("focus", pull);
    return () => { dead = true; clearInterval(t); window.removeEventListener("focus", pull); };
  }, []);
  return { hq, ready };
}

export const hqCan = (hq, key) => !!hq && (!!hq.owner || (hq.perms || []).includes(key));
// Platform ka jod (billing overview, team activity…) — permission + "sab companies".
export const hqAll = (hq, key) => hqCan(hq, key) && (!!hq.owner || hq.scope === "all");

// Andar ke panne (company page, customers…) naazuk button chhupane ke liye.
export const HqContext = createContext(null);
export const useHq = () => useContext(HqContext);

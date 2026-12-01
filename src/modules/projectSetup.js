// Projects list ka "Setup" filter (1 Dec 2026, Prafull: "project screen me ek filter option do drop
// down me — kisme estimate, budget, task, subcon WO, stage ledger ban gaya hai, kaun kaun se project
// me nahi bana — usko short karke user uska estimate / budget / subcon WO / task banayega").
//
// Server: GET /projects/setup-status → { keys, projects: { [id]: { estimate, budget, task, wo,
// stage_lines, stage_linked } } } — sirf ginti; jis module ka VIEW nahi uski key aati hi nahi.
// Card par chip (filter laga ho tab): ginti / ✗, click = project usi tab par khulta hai.
import React from "react";
import { T } from "./shared/tokens";
import { t } from "../i18n";

export const SETUP_TAB = { estimate: "estimate", budget: "budget", task: "task", wo: "subcon", stage: "khaata" };
const NAME = {
  estimate: () => t("project_detail.estimate"), budget: () => t("project_detail.budget"), task: () => t("common.tasks"),
  wo: () => t("projects.setup_wo"), stage: () => t("project_detail.stage_khaata"),
};
export const setupName = (k) => (NAME[k] ? NAME[k]() : k);

// filter = "All" | "<key>:yes" | "<key>:no" | "stage:part"; s = us project ki server row
export function setupMatch(filter, s) {
  if (!filter || filter === "All") return true;
  const [k, want] = filter.split(":");
  const x = s || {};
  if (k === "stage") {
    const lines = x.stage_lines || 0, linked = x.stage_linked || 0;
    return want === "yes" ? linked > 0 : want === "no" ? linked === 0 : lines > linked;
  }
  const n = x[k] || 0;
  return want === "yes" ? n > 0 : n === 0;
}

// Dropdown ke option (PickSelect / select ke andar) — har module ka group
export function setupOptions(keys) {
  return (keys || []).map((k) => (
    <optgroup key={k} label={setupName(k)}>
      <option value={k + ":yes"}>{k === "stage" ? t("projects.setup_stage_yes") : t("projects.setup_yes", { name: setupName(k) })}</option>
      <option value={k + ":no"}>{k === "stage" ? t("projects.setup_stage_no") : t("projects.setup_no", { name: setupName(k) })}</option>
      {k === "stage" && <option value="stage:part">{t("projects.setup_stage_part")}</option>}
    </optgroup>
  ));
}

// Card / list row par: "Estimate 2 · Budget ✗ · Tasks 120 · Subcon WO ✗ · Stage Ledger 40/52"
export function SetupChips({ keys, s, onOpen }) {
  if (!keys || !keys.length) return null;
  const x = s || {};
  return (
    <div data-testid="setup-chips" style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "2px 0 5px" }}>
      {keys.map((k) => {
        let txt, ok, part = false;
        if (k === "stage") {
          const lines = x.stage_lines || 0, linked = x.stage_linked || 0;
          ok = linked > 0; part = ok && linked < lines;
          txt = ok ? `${linked}/${lines}` : "✗";
        } else {
          const n = x[k] || 0;
          ok = n > 0; txt = ok ? String(n) : "✗";
        }
        const c = !ok ? T.red : part ? T.amb : T.grn;
        const bg = !ok ? T.redL : part ? T.ambL : T.grnL;
        return (
          <button key={k} type="button" data-setup-chip={k}
            onClick={(e) => { e.stopPropagation(); onOpen && onOpen(SETUP_TAB[k]); }}
            title={t("projects.setup_chip_title", { name: setupName(k) })}
            style={{ display: "inline-flex", alignItems: "center", gap: 3, padding: "1px 7px", borderRadius: 20, border: `1px solid ${c}33`,
              background: bg, color: c, fontSize: 9.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", lineHeight: 1.6 }}>
            {setupName(k)} <span>{txt}</span>
          </button>
        );
      })}
    </div>
  );
}

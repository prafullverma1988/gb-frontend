// ════════════════════════════════════════════════════════════════
// Switch jo screen par the par kahin save nahi hote the (3 Dec 2026 tak).
// Prafull: "kisi kaam ke liye bane honge, uski list do". Faisla hone tak yahin
// rehte hain — band, "Abhi chalu nahi" ke saath, taaki koi chalu samajh kar
// bharosa na kare. Faisla: asli banao → apne page me SectionCard / ToggleRow +
// searchIndex ITEMS; nahi chahiye → yahan se line hatao.
// Khoj me ye jaan-boojh kar nahi (searchIndex.test.js).
// 3 Dec 2026: 20 me se 5 asli bane (site stock ki rok, PO ki limit, low stock aur budget ki
// notification — server ki pasand, menu.js PREF_HOME). 4 Dec 2026: teen aur — MR ≤ estimate,
// default GST %, bill ke number (DocNumbers.js). Usi din Prafull ka faisla: "TDS Deduction" aur
// bank ke 4 switch ki jagah do asli setting (tds_alert, cash_day_limit); Restrict Production
// Material, Require GRN, Retention aur Advance Tracking hataye. Baaki 3 ka faisla baaki.
// ════════════════════════════════════════════════════════════════
export const NOT_LIVE = {
  material: [
    ["Restrict Subcontractor Material Issue", "Cannot issue to subcontractors beyond stock"],
    ["Batch/Lot Tracking", "Track materials by batch numbers"],
    ["Enable Waste Tracking", "Track and categorize material wastage"],
  ],
};

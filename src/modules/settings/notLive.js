// ════════════════════════════════════════════════════════════════
// Switch jo screen par the par kahin save nahi hote the (3 Dec 2026 tak).
// Prafull: "kisi kaam ke liye bane honge, uski list do". Faisla hone tak yahin
// rehte hain — band, "Abhi chalu nahi" ke saath, taaki koi chalu samajh kar
// bharosa na kare. Faisla: asli banao → apne page me SectionCard / ToggleRow +
// searchIndex ITEMS; nahi chahiye → yahan se line hatao.
// Khoj me ye jaan-boojh kar nahi (searchIndex.test.js).
// 3 Dec 2026: 20 me se 5 asli bane (site stock ki rok, PO ki limit, low stock aur budget ki
// notification — server ki pasand, menu.js PREF_HOME). Baaki 15 ka faisla baaki.
// ════════════════════════════════════════════════════════════════
export const NOT_LIVE = {
  material: [
    ["Restrict Subcontractor Material Issue", "Cannot issue to subcontractors beyond stock"],
    ["Restrict Production Material", "Cannot use in production beyond stock"],
    ["Material Request Restriction", "Cannot request more than BOQ estimated quantity"],
    ["Require GRN", "Mandatory GRN before stock update"],
    ["Batch/Lot Tracking", "Track materials by batch numbers"],
    ["Enable Waste Tracking", "Track and categorize material wastage"],
  ],
  money: [
    ["GST Enabled", "Apply GST on invoices and POs"],
    ["TDS Deduction", "Auto-calculate TDS on payments"],
    ["Auto Invoice Numbering", "System-generated sequential numbers"],
    ["Retention Money Tracking", "Auto-hold retention from running bills"],
    ["Advance Payment Tracking", "Track advances to suppliers/contractors"],
  ],
  bank: [
    ["Bank Transfer (NEFT/RTGS/IMPS)", "Accept direct bank transfers"],
    ["UPI Payments", "Accept UPI-based payments"],
    ["Cheque Payments", "Accept cheque with clearance tracking"],
    ["Cash Payments", "Accept cash with mandatory receipt generation"],
  ],
};

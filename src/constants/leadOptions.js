/**
 * Centralized dropdown options, labels, and badge helpers shared across
 * LeadsPipeline, LeadManualIntake, LeadManager, and leadCsvExport.
 */

export const LEAD_STATUS_OPTIONS = [
  "New",
  "Contacted",
  "Discussion",
  "Converted",
  "Closed",
];

export const AI_PRIORITY_OPTIONS = ["High", "Medium", "Low"];

export const LEAD_INTAKE_CHANNELS = {
  WEBSITE_GENERAL_INQUIRY: "Website - General Inquiry",
  MANAGEMENT_CONSOLE: "Management Console - Manual Entry",
};

/**
 * Maps a normalized lead status to shared pill classes in global.css.
 * @param {string} status Normalized lead status value.
 * @returns {string} CSS class list for the status badge.
 */
export function getLeadStatusPillClass(status) {
  switch (status) {
    case "New":
      return "status-pill status-pill--lead-new";
    case "Contacted":
      return "status-pill status-pill--lead-contacted";
    case "Discussion":
      return "status-pill status-pill--lead-discussion";
    case "Converted":
      return "status-pill status-pill--lead-converted";
    case "Closed":
      return "status-pill status-pill--lead-closed";
    default:
      return "status-pill status-pill--lead-new";
  }
}

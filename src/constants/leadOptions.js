/**
 * Centralized dropdown options, workflow transition rules, closing reason
 * mappings, and badge helpers shared across LeadsPipeline, LeadManualIntake,
 * LeadManager, leadAudit, and leadCsvExport.
 *
 * Firestore closing fields:
 * - ClosedReason   (string) — Selected dropdown value
 * - ClosedDetails  (string) — Required staff explanation/notes
 * - ClosedCategory (string) — Hidden reporting bucket auto-derived from ClosedReason
 */

export const LEAD_STATUS_OPTIONS = [
  "New Inquiry",
  "Contacted",
  "Discussion",
  "Converted",
  "Closed",
];

/**
 * Normalizes legacy Firestore records that still store "New" so they
 * seamlessly map to "New Inquiry" without breaking dropdowns or transitions.
 * @param {string} status Raw lead status from Firestore.
 * @returns {string} Normalized lead status.
 */
export function normalizeLeadStatus(status) {
  if (!status || status === "New") {
    return "New Inquiry";
  }
  return status;
}

/**
 * Strict forward-only state machine for lead statuses.
 * - Converted is terminal (locked).
 * - Closed can only reopen into Discussion (never straight to Converted).
 */
export const LEAD_ALLOWED_TRANSITIONS = {
  "New Inquiry": ["Contacted", "Closed"],
  Contacted: ["Discussion", "Closed"],
  Discussion: ["Converted", "Closed"],
  Converted: [],
  Closed: ["Discussion"],
};

/**
 * Returns the current status plus any valid next statuses for the dropdown.
 * @param {string} currentStatus Current saved status of the lead.
 * @returns {string[]} Allowed options for the Pipeline Status select input.
 */
export function getAllowedLeadStatusOptions(currentStatus) {
  const normalized = normalizeLeadStatus(currentStatus);
  const nextStates = LEAD_ALLOWED_TRANSITIONS[normalized] || [];
  return [normalized, ...nextStates];
}

/**
 * Master list of closing reasons paired with their hidden reporting category
 * (ClosedCategory) for analytics and spreadsheet exports.
 */
export const LEAD_CLOSED_REASONS = [
  { value: "Pricing / Budget Constraints", category: "Lost Opportunity" },
  { value: "Date / Time Unavailable", category: "Lost Opportunity" },
  { value: "Location / Travel Limitations", category: "Lost Opportunity" },
  { value: "Service Not a Good Fit", category: "Lost Opportunity" },
  { value: "Booked Another Entertainer", category: "Lost Opportunity" },
  { value: "Client No Longer Interested", category: "Lost Opportunity" },
  { value: "No Response After Follow-Up", category: "Lost Opportunity" },
  { value: "Event Canceled", category: "Event Circumstances" },
  { value: "Event Postponed", category: "Event Circumstances" },
  { value: "Duplicate Inquiry", category: "Administrative" },
  { value: "Spam / Invalid Inquiry", category: "Administrative" },
  { value: "Non-Booking Inquiry", category: "Administrative" },
  { value: "Other", category: "Other" },
  { value: "Unknown / Not Specified", category: "Unknown" },
];

/**
 * Auto-derives the hidden ClosedCategory from a selected ClosedReason.
 * @param {string} closedReason Selected ClosedReason dropdown value.
 * @returns {string} Corresponding internal reporting category, or empty string.
 */
export function getClosedCategory(closedReason) {
  const match = LEAD_CLOSED_REASONS.find((item) => item.value === closedReason);
  return match ? match.category : "";
}

export const AI_PRIORITY_OPTIONS = ["High", "Medium", "Low"];

export const LEAD_INTAKE_CHANNELS = {
  WEBSITE_GENERAL_INQUIRY: "Website - General Inquiry",
  MANAGEMENT_CONSOLE: "Management Console - Manual Entry",
};

/**
 * Maps a normalized lead status to shared pill classes in global.css.
 * Handles legacy "New" values gracefully alongside "New Inquiry".
 * @param {string} status Raw or normalized lead status value.
 * @returns {string} CSS class list for the status badge.
 */
export function getLeadStatusPillClass(status) {
  switch (normalizeLeadStatus(status)) {
    case "New Inquiry":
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

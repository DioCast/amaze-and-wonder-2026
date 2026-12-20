/**
 * CSV Export Utility for the Leads Pipeline
 * Formats lead records (including AI triage, client/booking links, notes,
 * and latest correspondence) into an RFC-4180 compliant CSV download.
 */
import { getClosedCategory } from "../constants/leadOptions.js";

/**
 * Escapes a cell value for safe RFC-4180 CSV formatting, neutralizing
 * leading formula characters (=, +, -, @) to prevent spreadsheet formula injection.
 * @param {*} value Raw field value.
 * @returns {string} CSV-safe quoted string.
 */
function formatCsvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Formats a Firestore Timestamp, Date, or ISO string into a readable local string.
 * @param {*} value Timestamp-like value.
 * @returns {string} Formatted date/time string or empty string.
 */
function formatDateCell(value) {
  if (!value) return "";
  let dateObj = null;
  if (typeof value.toDate === "function") {
    dateObj = value.toDate();
  } else if (typeof value.seconds === "number") {
    dateObj = new Date(value.seconds * 1000);
  } else {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      dateObj = parsed;
    }
  }
  if (!dateObj) return "";
  return dateObj.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Extracts the most recent correspondence/status note from statusHistory.
 * @param {Array<Object>} statusHistory Append-only history array.
 * @returns {string} Latest note summary.
 */
function getLatestCorrespondence(statusHistory) {
  if (!Array.isArray(statusHistory) || statusHistory.length === 0) return "";
  const latest = statusHistory[statusHistory.length - 1];
  if (!latest) return "";
  const parts = [];
  if (latest.status) parts.push(`[${latest.status}]`);
  if (latest.note) parts.push(latest.note);
  if (latest.user) parts.push(`— ${latest.user}`);
  return parts.join(" ").trim();
}

/**
 * Triggers a browser CSV download for the provided leads array.
 * @param {Array<Object>} leads Lead documents from the pipeline.
 * @param {string} [env="prod"] Target environment ("prod" or "test").
 */
export function exportLeadsToCsv(leads = [], env = "prod") {
  const headers = [
    "Lead ID",
    "Status",
    "Closed Category",
    "Closed Reason",
    "Closed Details",
    "AI Priority",
    "First Name",
    "Last Name",
    "Email",
    "Phone",
    "Lead Source",
    "Source Details",
    "Intake Channel",
    "Date Received (PT)",
    "Last Modified (PT)",
    "Converted At (PT)",
    "Client ID",
    "Booking IDs",
    "AI Summary",
    "Inquiry Message",
    "Working Notes",
    "Latest Correspondence",
  ];

  const rows = leads.map((lead) => {
    const bookingIds =
      Array.isArray(lead.bookingIds) && lead.bookingIds.length > 0
        ? lead.bookingIds.join(", ")
        : Array.isArray(lead.linkedBookings)
          ? lead.linkedBookings
              .map((b) => b.bookingId)
              .filter(Boolean)
              .join(", ")
          : "";

    const closedReason = lead.ClosedReason || "";
    const closedCategory =
      lead.ClosedCategory || getClosedCategory(closedReason);

    const rowValues = [
      lead.leadId || lead.id || "",
      lead.status || "New Inquiry",
      closedCategory,
      closedReason,
      lead.ClosedDetails || "",
      lead.aiPriority || "",
      lead.firstName || "",
      lead.lastName || "",
      lead.email || "",
      lead.phone || "",
      lead.leadSource || "",
      lead.leadSourceDetails || "",
      lead.leadIntakeChannel || "",
      formatDateCell(lead.dateReceived),
      formatDateCell(lead.lastModified),
      formatDateCell(lead.convertedAt),
      lead.clientId || "",
      bookingIds,
      lead.aiTriageSummary || "",
      lead.inquiryMessage || "",
      lead.notes || "",
      getLatestCorrespondence(lead.statusHistory),
    ];

    return rowValues.map(formatCsvCell).join(",");
  });

  const csvContent = [headers.map(formatCsvCell).join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const envSuffix = env === "test" ? "-test" : "";
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute(
    "download",
    `amaze-and-wonder-leads${envSuffix}-${dateStamp}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

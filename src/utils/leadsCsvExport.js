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
 * Resolves linked booking IDs from either the flat bookingIds array
 * or the linkedBookings object array.
 */
function getBookingIds(lead) {
  if (Array.isArray(lead.bookingIds) && lead.bookingIds.length > 0) {
    return lead.bookingIds.join(", ");
  }
  if (Array.isArray(lead.linkedBookings)) {
    return lead.linkedBookings
      .map((b) => b.bookingId)
      .filter(Boolean)
      .join(", ");
  }
  return "";
}

// Single source of truth for Leads CSV columns: drives both the export-time
// column picker UI (key, label, group, defaultEnabled) and RFC-4180 serialization.
export const LEAD_CSV_COLUMN_DEFS = [
  // Core
  {
    key: "leadId",
    header: "Lead ID",
    group: "Core",
    defaultEnabled: true,
    getValue: (lead) => lead.leadId || lead.id || "",
  },
  {
    key: "status",
    header: "Status",
    group: "Core",
    defaultEnabled: true,
    getValue: (lead) => lead.status || "New Inquiry",
  },
  {
    key: "aiPriority",
    header: "AI Priority",
    group: "Core",
    defaultEnabled: true,
    getValue: (lead) => lead.aiPriority || "",
  },
  // Closed Disposition
  {
    key: "closedCategory",
    header: "Closed Category",
    group: "Closure",
    defaultEnabled: true,
    getValue: (lead) =>
      lead.ClosedCategory || getClosedCategory(lead.ClosedReason || ""),
  },
  {
    key: "closedReason",
    header: "Closed Reason",
    group: "Closure",
    defaultEnabled: true,
    getValue: (lead) => lead.ClosedReason || "",
  },
  {
    key: "closedDetails",
    header: "Closed Details",
    group: "Closure",
    defaultEnabled: true,
    getValue: (lead) => lead.ClosedDetails || "",
  },
  // Contact
  {
    key: "firstName",
    header: "First Name",
    group: "Contact",
    defaultEnabled: true,
    getValue: (lead) => lead.firstName || "",
  },
  {
    key: "lastName",
    header: "Last Name",
    group: "Contact",
    defaultEnabled: true,
    getValue: (lead) => lead.lastName || "",
  },
  {
    key: "email",
    header: "Email",
    group: "Contact",
    defaultEnabled: true,
    getValue: (lead) => lead.email || "",
  },
  {
    key: "phone",
    header: "Phone",
    group: "Contact",
    defaultEnabled: true,
    getValue: (lead) => lead.phone || "",
  },
  // Attribution
  {
    key: "leadSource",
    header: "Lead Source",
    group: "Attribution",
    defaultEnabled: true,
    getValue: (lead) => lead.leadSource || "",
  },
  {
    key: "leadSourceDetails",
    header: "Source Details",
    group: "Attribution",
    defaultEnabled: true,
    getValue: (lead) => lead.leadSourceDetails || "",
  },
  {
    key: "leadIntakeChannel",
    header: "Intake Channel",
    group: "Attribution",
    defaultEnabled: true,
    getValue: (lead) => lead.leadIntakeChannel || "",
  },
  // Timestamps
  {
    key: "dateReceived",
    header: "Date Received (PT)",
    group: "Timestamps",
    defaultEnabled: true,
    getValue: (lead) => formatDateCell(lead.dateReceived),
  },
  {
    key: "lastModified",
    header: "Last Modified (PT)",
    group: "Timestamps",
    defaultEnabled: true,
    getValue: (lead) => formatDateCell(lead.lastModified),
  },
  {
    key: "convertedAt",
    header: "Converted At (PT)",
    group: "Timestamps",
    defaultEnabled: true,
    getValue: (lead) => formatDateCell(lead.convertedAt),
  },
  // Links
  {
    key: "clientId",
    header: "Client ID",
    group: "Links",
    defaultEnabled: true,
    getValue: (lead) => lead.clientId || "",
  },
  {
    key: "bookingIds",
    header: "Booking IDs",
    group: "Links",
    defaultEnabled: true,
    getValue: (lead) => getBookingIds(lead),
  },
  // Notes & AI Context
  {
    key: "aiTriageSummary",
    header: "AI Summary",
    group: "Notes & AI",
    defaultEnabled: true,
    getValue: (lead) => lead.aiTriageSummary || "",
  },
  {
    key: "inquiryMessage",
    header: "Inquiry Message",
    group: "Notes & AI",
    defaultEnabled: true,
    getValue: (lead) => lead.inquiryMessage || "",
  },
  {
    key: "notes",
    header: "Working Notes",
    group: "Notes & AI",
    defaultEnabled: true,
    getValue: (lead) => lead.notes || "",
  },
  {
    key: "latestCorrespondence",
    header: "Latest Correspondence",
    group: "Notes & AI",
    defaultEnabled: true,
    getValue: (lead) => getLatestCorrespondence(lead.statusHistory),
  },
];

// Backward-compatible full column list for any existing callers
export const LEAD_CSV_COLUMNS = LEAD_CSV_COLUMN_DEFS.map(
  ({ header, getValue }) => ({ header, getValue }),
);

// Lightweight metadata array (no getValue functions) for CsvColumnPickerModal
export const LEAD_CSV_COLUMN_META = LEAD_CSV_COLUMN_DEFS.map(
  ({ key, header, group, defaultEnabled }) => ({
    key,
    label: header,
    group,
    defaultEnabled,
  }),
);

/**
 * Resolves active export columns from selected keys while preserving
 * canonical order and falling back safely to all columns.
 *
 * @param {string[]|undefined} selectedKeys
 * @returns {Array<{ header: string, getValue: Function }>}
 */
export function resolveLeadCsvColumns(selectedKeys) {
  if (!Array.isArray(selectedKeys) || selectedKeys.length === 0) {
    return LEAD_CSV_COLUMNS;
  }
  const selectedSet = new Set(selectedKeys);
  const matched = LEAD_CSV_COLUMN_DEFS.filter((col) =>
    selectedSet.has(col.key),
  ).map(({ header, getValue }) => ({ header, getValue }));

  return matched.length > 0 ? matched : LEAD_CSV_COLUMNS;
}

/**
 * Triggers a browser CSV download for the provided leads array.
 *
 * @param {Array<Object>} leads Lead documents from the pipeline.
 * @param {string} [env="prod"] Target environment ("prod" or "test").
 * @param {Object} [options={}] Export options from CsvColumnPickerModal.
 * @param {string[]} [options.selectedKeys] Optional subset of column keys to export.
 * @param {boolean} [options.includeBom=true] Whether to include UTF-8 BOM for Excel.
 */
export function exportLeadsToCsv(leads = [], env = "prod", options = {}) {
  const columns = resolveLeadCsvColumns(options.selectedKeys);
  const includeBom = options.includeBom ?? true;

  const headerLine = columns.map((col) => formatCsvCell(col.header)).join(",");
  const rows = leads.map((lead) =>
    columns.map((col) => formatCsvCell(col.getValue(lead))).join(","),
  );

  // Prepend UTF-8 BOM (\uFEFF) only when requested (Excel needs it; strict CLI parsers may not)
  const bomPrefix = includeBom ? "\uFEFF" : "";
  const csvContent = `${bomPrefix}${[headerLine, ...rows].join("\n")}`;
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

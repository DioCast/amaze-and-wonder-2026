/**
 * Dataset-agnostic CSV serializer & browser download utility, paired with
 * the normalized column definition for exporting Amaze & Wonder bookings.
 * Designed for reuse with future clients and leads exports.
 */

import { formatIntakeChannel } from "../constants/bookingOptions";
import {
  resolveInitialIsTicketed,
  resolveInitialTicketStatus,
} from "./bookingAudit";

/**
 * Formats Firestore Timestamps, JS Dates, or date strings into a clean
 * spreadsheet-friendly local timestamp string (returns '' when blank).
 */
function formatExportTimestamp(value) {
  if (!value) return "";
  const dateObj =
    typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(dateObj.getTime())) return String(value);

  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  const hours = String(dateObj.getHours()).padStart(2, "0");
  const minutes = String(dateObj.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

/**
 * Protects spreadsheet users from CSV formula injection while preserving
 * legitimate negative numbers and formatted international phone numbers.
 */
function sanitizeFormulaCell(rawValue) {
  if (typeof rawValue !== "string") return rawValue;
  const trimmed = rawValue.trimStart();
  if (!trimmed) return rawValue;

  const startsWithFormulaChar = /^[=@\t\r]/.test(trimmed);
  const startsWithSuspiciousSign =
    /^[+-]/.test(trimmed) &&
    !Number.isFinite(Number(trimmed)) &&
    !/^[+-][0-9\s().-]+$/.test(trimmed);

  if (startsWithFormulaChar || startsWithSuspiciousSign) {
    return `'${rawValue}`;
  }

  return rawValue;
}

/**
 * Escapes a single cell value according to RFC 4180 CSV rules.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return "";
  const safeValue = String(sanitizeFormulaCell(value));
  const needsQuotes = /[",\r\n]/.test(safeValue);
  return needsQuotes ? `"${safeValue.replace(/"/g, '""')}"` : safeValue;
}

/**
 * Generic CSV generator and browser download trigger.
 *
 * @param {Object} params
 * @param {string} params.filename - Output filename (e.g., 'bookings-2026-12-11.csv').
 * @param {Array<{ header: string, getValue: (row: Object) => any }>} params.columns - Column map.
 * @param {Array<Object>} params.rows - Array of records to serialize.
 * @param {boolean} [params.includeBom=true] - Prepends UTF-8 BOM (\uFEFF) for Excel compatibility.
 */
export function downloadCsv({ filename, columns, rows, includeBom = true }) {
  const headerLine = columns.map((col) => escapeCsvCell(col.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(col.getValue(row))).join(","),
  );

  // Prepend UTF-8 BOM (\uFEFF) only when requested (Excel needs it; strict CLI parsers may not)
  const bomPrefix = includeBom ? "\uFEFF" : "";
  const csvContent = `${bomPrefix}${[headerLine, ...dataLines].join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Release temporary object URL immediately to avoid browser memory leaks
  URL.revokeObjectURL(url);
}

// Single source of truth for Events CSV columns: drives both the export-time
// column picker UI (key, label, group, defaultEnabled) and RFC-4180 serialization.
export const BOOKING_CSV_COLUMN_DEFS = [
  {
    key: "id",
    header: "Booking ID",
    group: "Core",
    defaultEnabled: true,
    getValue: (b) => b.id || "",
  },
  {
    key: "createdAt",
    header: "Request Date",
    group: "Core",
    defaultEnabled: true,
    getValue: (b) => formatExportTimestamp(b.createdAt),
  },
  {
    key: "eventStatus",
    header: "Status",
    group: "Core",
    defaultEnabled: true,
    getValue: (b) => b.eventStatus || "Pending",
  },
  {
    key: "isPublished",
    header: "Published",
    group: "Core",
    defaultEnabled: true,
    getValue: (b) => (b.isPublished ? "Yes" : "No"),
  },
  {
    key: "firstName",
    header: "First Name",
    group: "Contact",
    defaultEnabled: true,
    getValue: (b) => b.firstName || "",
  },
  {
    key: "lastName",
    header: "Last Name",
    group: "Contact",
    defaultEnabled: true,
    getValue: (b) => b.lastName || "",
  },
  {
    key: "clientEmail",
    header: "Client Email",
    group: "Contact",
    defaultEnabled: true,
    getValue: (b) => b.clientEmail || "",
  },
  {
    key: "clientPhone",
    header: "Client Phone",
    group: "Contact",
    defaultEnabled: true,
    getValue: (b) => b.clientPhone || "",
  },
  {
    key: "intakeChannel",
    header: "Intake Channel",
    group: "Attribution",
    defaultEnabled: true,
    getValue: (b) => formatIntakeChannel(b.intakeChannel),
  },
  {
    key: "leadSource",
    header: "Lead Source",
    group: "Attribution",
    defaultEnabled: true,
    getValue: (b) => b.leadSource || "Not specified",
  },
  {
    key: "leadSourceDetails",
    header: "Lead Source Details",
    group: "Attribution",
    defaultEnabled: true,
    getValue: (b) => b.leadSourceDetails || "",
  },
  {
    key: "eventTitle",
    header: "Event Title",
    group: "Event",
    defaultEnabled: true,
    getValue: (b) => b.eventTitle || "",
  },
  {
    key: "eventType",
    header: "Event Type",
    group: "Event",
    defaultEnabled: true,
    getValue: (b) => b.eventType || "",
  },
  {
    key: "eventDate",
    header: "Event Date",
    group: "Event",
    defaultEnabled: true,
    getValue: (b) => b.eventDate || "",
  },
  {
    key: "eventTime",
    header: "Event Time",
    group: "Event",
    defaultEnabled: true,
    getValue: (b) => b.eventTime || "",
  },
  {
    key: "eventSize",
    header: "Guest Count",
    group: "Event",
    defaultEnabled: true,
    getValue: (b) => Number(b.eventSize) || 0,
  },
  {
    key: "eventVenueName",
    header: "Venue Name",
    group: "Event",
    defaultEnabled: true,
    getValue: (b) => b.eventVenueName || "",
  },
  {
    key: "eventVenueAddress",
    header: "Venue Address",
    group: "Event",
    defaultEnabled: true,
    getValue: (b) => b.eventVenueAddress || "",
  },
  {
    key: "eventQuotePrice",
    header: "Quoted Price",
    group: "Financials",
    defaultEnabled: true,
    getValue: (b) => Number(b.eventQuotePrice) || 0,
  },
  {
    key: "eventAgreedPrice",
    header: "Agreed Price",
    group: "Financials",
    defaultEnabled: true,
    getValue: (b) => Number(b.eventAgreedPrice) || 0,
  },
  {
    key: "eventPaidBalance",
    header: "Paid Balance",
    group: "Financials",
    defaultEnabled: true,
    getValue: (b) => Number(b.eventPaidBalance) || 0,
  },
  {
    key: "remainingBalance",
    header: "Remaining Balance",
    group: "Financials",
    defaultEnabled: true,
    getValue: (b) =>
      (Number(b.eventAgreedPrice) || 0) - (Number(b.eventPaidBalance) || 0),
  },
  {
    key: "eventDeposit",
    header: "Deposit Required",
    group: "Financials",
    defaultEnabled: true,
    getValue: (b) => Number(b.eventDeposit) || 0,
  },
  {
    key: "isDepositSatisfied",
    header: "Deposit Satisfied",
    group: "Financials",
    defaultEnabled: true,
    getValue: (b) => (b.isDepositSatisfied ? "Yes" : "No"),
  },
  {
    key: "isTicketed",
    header: "Ticketed Event",
    group: "Ticketing",
    defaultEnabled: true,
    getValue: (b) => (resolveInitialIsTicketed(b) ? "Yes" : "No"),
  },
  {
    key: "ticketStatus",
    header: "Ticket Status",
    group: "Ticketing",
    defaultEnabled: true,
    getValue: (b) => {
      const ticketed = resolveInitialIsTicketed(b);
      return ticketed ? resolveInitialTicketStatus(b, ticketed) : "";
    },
  },
  {
    key: "ticketPrice",
    header: "Ticket Price",
    group: "Ticketing",
    defaultEnabled: true,
    getValue: (b) =>
      resolveInitialIsTicketed(b) ? Number(b.ticketPrice) || 0 : "",
  },
  {
    key: "ticketURL",
    header: "Ticket URL",
    group: "Ticketing",
    defaultEnabled: true,
    getValue: (b) => (resolveInitialIsTicketed(b) ? b.ticketURL || "" : ""),
  },
  {
    key: "lastModified",
    header: "Last Modified",
    group: "Audit",
    defaultEnabled: true,
    getValue: (b) => formatExportTimestamp(b.lastModified),
  },
];

// Backward-compatible full column list for any existing callers
export const BOOKING_CSV_COLUMNS = BOOKING_CSV_COLUMN_DEFS.map(
  ({ header, getValue }) => ({
    header,
    getValue,
  }),
);

// Lightweight metadata array (no getValue functions) for UI pickers and presets
export const BOOKING_CSV_COLUMN_META = BOOKING_CSV_COLUMN_DEFS.map(
  ({ key, header, group, defaultEnabled }) => ({
    key,
    label: header,
    group,
    defaultEnabled,
  }),
);

/**
 * Resolves the active export column definitions from selected keys,
 * preserving the canonical column order and falling back safely to all columns.
 *
 * @param {string[]|undefined} selectedKeys
 * @returns {Array<{ header: string, getValue: Function }>}
 */
export function resolveBookingCsvColumns(selectedKeys) {
  if (!Array.isArray(selectedKeys) || selectedKeys.length === 0) {
    return BOOKING_CSV_COLUMNS;
  }
  const selectedSet = new Set(selectedKeys);
  const matched = BOOKING_CSV_COLUMN_DEFS.filter((col) =>
    selectedSet.has(col.key),
  ).map(({ header, getValue }) => ({ header, getValue }));
  return matched.length > 0 ? matched : BOOKING_CSV_COLUMNS;
}

/**
 * Exports the current bookings list to a local date-stamped CSV file for reporting.
 *
 * @param {Array<Object>} bookings
 * @param {Object} [options]
 * @param {string[]} [options.selectedKeys] - Optional subset of column keys to export.
 * @param {boolean} [options.includeBom=true] - Whether to include UTF-8 BOM for Excel.
 * @param {string} [options.env] - Optional environment tag ("test" appends "-test").
 * @param {string} [env="prod"] - Target environment ("prod" or "test").
 */
export function exportBookingsToCsv(bookings = [], options = {}, env = "prod") {
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  // Support env either as the 3rd arg or inside options, matching leadsCsvExport.js
  const resolvedEnv = options.env ?? env;
  const envSuffix = resolvedEnv === "test" ? "-test" : "";

  downloadCsv({
    filename: `amaze-and-wonder-bookings${envSuffix}-${today}.csv`,
    columns: resolveBookingCsvColumns(options.selectedKeys),
    rows: bookings,
    includeBom: options.includeBom ?? true,
  });
}

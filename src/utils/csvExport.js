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
 */
export function downloadCsv({ filename, columns, rows }) {
  const headerLine = columns.map((col) => escapeCsvCell(col.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(col.getValue(row))).join(","),
  );

  // Prepend UTF-8 BOM (\uFEFF) so Excel decodes special characters cleanly
  const csvContent = `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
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

// Normalized booking export schema covering workflow, attribution, financials, and ticketing
const BOOKING_CSV_COLUMNS = [
  { header: "Booking ID", getValue: (b) => b.id || "" },
  {
    header: "Request Date",
    getValue: (b) => formatExportTimestamp(b.createdAt),
  },
  { header: "Status", getValue: (b) => b.eventStatus || "Pending" },
  { header: "Published", getValue: (b) => (b.isPublished ? "Yes" : "No") },
  { header: "First Name", getValue: (b) => b.firstName || "" },
  { header: "Last Name", getValue: (b) => b.lastName || "" },
  { header: "Client Email", getValue: (b) => b.clientEmail || "" },
  { header: "Client Phone", getValue: (b) => b.clientPhone || "" },
  {
    header: "Intake Channel",
    getValue: (b) => formatIntakeChannel(b.intakeChannel),
  },
  { header: "Lead Source", getValue: (b) => b.leadSource || "Not specified" },
  { header: "Lead Source Details", getValue: (b) => b.leadSourceDetails || "" },
  { header: "Event Title", getValue: (b) => b.eventTitle || "" },
  { header: "Event Type", getValue: (b) => b.eventType || "" },
  { header: "Event Date", getValue: (b) => b.eventDate || "" },
  { header: "Event Time", getValue: (b) => b.eventTime || "" },
  { header: "Guest Count", getValue: (b) => Number(b.eventSize) || 0 },
  { header: "Venue Name", getValue: (b) => b.eventVenueName || "" },
  { header: "Venue Address", getValue: (b) => b.eventVenueAddress || "" },
  { header: "Quoted Price", getValue: (b) => Number(b.eventQuotePrice) || 0 },
  { header: "Agreed Price", getValue: (b) => Number(b.eventAgreedPrice) || 0 },
  { header: "Paid Balance", getValue: (b) => Number(b.eventPaidBalance) || 0 },
  {
    header: "Remaining Balance",
    getValue: (b) =>
      (Number(b.eventAgreedPrice) || 0) - (Number(b.eventPaidBalance) || 0),
  },
  { header: "Deposit Required", getValue: (b) => Number(b.eventDeposit) || 0 },
  {
    header: "Deposit Satisfied",
    getValue: (b) => (b.isDepositSatisfied ? "Yes" : "No"),
  },
  {
    header: "Ticketed Event",
    getValue: (b) => (resolveInitialIsTicketed(b) ? "Yes" : "No"),
  },
  {
    header: "Ticket Status",
    getValue: (b) => {
      const ticketed = resolveInitialIsTicketed(b);
      return ticketed ? resolveInitialTicketStatus(b, ticketed) : "";
    },
  },
  {
    header: "Ticket Price",
    getValue: (b) =>
      resolveInitialIsTicketed(b) ? Number(b.ticketPrice) || 0 : "",
  },
  {
    header: "Ticket URL",
    getValue: (b) => (resolveInitialIsTicketed(b) ? b.ticketURL || "" : ""),
  },
  {
    header: "Last Modified",
    getValue: (b) => formatExportTimestamp(b.lastModified),
  },
];

/**
 * Exports the current bookings list to a local date-stamped CSV file for reporting.
 */
export function exportBookingsToCsv(bookings = []) {
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  downloadCsv({
    filename: `amaze-and-wonder-bookings-${today}.csv`,
    columns: BOOKING_CSV_COLUMNS,
    rows: bookings,
  });
}

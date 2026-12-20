/**
 * Lead-specific Change Data Capture (CDC) and Firestore payload normalization.
 * Built on top of the generic primitives in auditUtils.js so LeadManager stays
 * focused strictly on UI and form state.
 */

import { getClosedCategory } from "../constants/leadOptions";
import { trackStringChange, formatAuditNote } from "./auditUtils";
import {
  normalizeEmail,
  normalizePhoneDigits,
} from "../services/clientService";

/**
 * Compares the persisted Firestore lead record against the current drawer
 * form state, producing:
 *  - changes: list of human-readable field diff strings
 *  - finalAuditNote: combined system CDC log + optional newline LOG: note
 *  - isClosingValid: true unless status is "Closed" with missing reason/details
 *  - updateFields: normalized Firestore fields ready for leadService.updateLead
 */
export function buildLeadAudit(prevData = {}, nextState = {}) {
  const nextStatus = nextState.status || "New Inquiry";
  const prevStatus = prevData.status || "New Inquiry";
  const isClosed = nextStatus === "Closed";

  // Clear closing fields automatically if a Closed lead is reopened to Discussion
  const effectiveClosedReason = isClosed
    ? (nextState.ClosedReason || "").trim()
    : "";
  const effectiveClosedDetails = isClosed
    ? (nextState.ClosedDetails || "").trim()
    : "";
  const effectiveClosedCategory = isClosed
    ? getClosedCategory(effectiveClosedReason)
    : "";

  // Enforce required closing reason + details whenever saving as Closed
  const isClosingValid =
    !isClosed ||
    (effectiveClosedReason.length > 0 && effectiveClosedDetails.length > 0);

  const changes = [];

  // 1. Pipeline Status & Closing Fields
  trackStringChange(changes, "Pipeline Status", nextStatus, prevStatus);

  if (isClosed || prevData.ClosedReason) {
    trackStringChange(
      changes,
      "Closed Reason",
      effectiveClosedReason,
      prevData.ClosedReason,
      "None",
    );
  }

  if (isClosed || prevData.ClosedDetails) {
    trackStringChange(
      changes,
      "Closed Details",
      effectiveClosedDetails,
      prevData.ClosedDetails,
      "None",
    );
  }

  // 2. Attribution
  trackStringChange(
    changes,
    "Lead Source",
    nextState.leadSource,
    prevData.leadSource,
    "Not specified",
  );
  trackStringChange(
    changes,
    "Source Details",
    nextState.leadSourceDetails,
    prevData.leadSourceDetails,
    "None",
  );

  // 3. Contact Info
  trackStringChange(
    changes,
    "First Name",
    nextState.firstName,
    prevData.firstName,
  );
  trackStringChange(
    changes,
    "Last Name",
    nextState.lastName,
    prevData.lastName,
  );
  trackStringChange(changes, "Email", nextState.email, prevData.email);
  trackStringChange(changes, "Phone", nextState.phone, prevData.phone);

  // 4. Working Notes
  trackStringChange(
    changes,
    "Working Notes",
    nextState.notes,
    prevData.notes,
    "None",
  );

  const finalAuditNote = formatAuditNote(changes, nextState.correspondenceNote);
  const formattedPhone = (nextState.phone || "").trim();

  // Normalized Firestore update payload (timestamps & history array handled in leadService)
  const updateFields = {
    status: nextStatus,
    ClosedReason: effectiveClosedReason,
    ClosedDetails: effectiveClosedDetails,
    ClosedCategory: effectiveClosedCategory,
    leadSource: (nextState.leadSource || "").trim(),
    leadSourceDetails: (nextState.leadSourceDetails || "").trim(),
    firstName: (nextState.firstName || "").trim(),
    lastName: (nextState.lastName || "").trim(),
    email: normalizeEmail(nextState.email),
    phone: formattedPhone,
    phoneNormalized: normalizePhoneDigits(formattedPhone),
    notes: (nextState.notes || "").trim(),
  };

  return {
    changes,
    finalAuditNote,
    isClosingValid,
    updateFields,
  };
}

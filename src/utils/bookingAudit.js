/**
 * Booking-specific hydration, Change Data Capture (CDC), and Firestore payload
 * normalization. Built on top of the generic primitives in auditUtils.js so
 * EventManager stays focused strictly on UI and form state.
 */

import { TICKET_STATUS_OPTIONS } from "../constants/bookingOptions";
import {
  trackStringChange,
  trackNumberChange,
  trackBooleanChange,
  formatAuditNote,
} from "./auditUtils";

/**
 * Backward-compatible hydration for legacy booking records created before
 * the isTicketed boolean existed. Infers true if ticketURL or ticketPrice is populated.
 */
export function resolveInitialIsTicketed(data) {
  if (typeof data?.isTicketed === "boolean") return data.isTicketed;
  return Boolean(data?.ticketURL || Number(data?.ticketPrice) > 0);
}

/**
 * Resolves initial ticket status without triggering false dirty states on
 * legacy ticketed documents that lack an explicit ticketStatus value.
 */
export function resolveInitialTicketStatus(data, isTicketed) {
  if (data?.ticketStatus) return data.ticketStatus;
  return isTicketed ? TICKET_STATUS_OPTIONS[0] : "";
}

/**
 * Compares the persisted Firestore booking record against the current drawer
 * form state, producing:
 *  - effectiveTicketStatus: normalized ticket status for live badge rendering
 *  - changes: list of human-readable field diff strings
 *  - finalAuditNote: combined system CDC log + optional staff note (gates Save)
 *  - updateFields: normalized Firestore fields ready for eventService.updateBooking
 */
export function buildBookingAudit(prevData = {}, nextState = {}) {
  const initialIsTicketed = resolveInitialIsTicketed(prevData);
  const initialTicketStatus = resolveInitialTicketStatus(
    prevData,
    initialIsTicketed,
  );

  // Normalize ticketing fields so unchecked private events never persist stray ticket data
  const isTicketed = Boolean(nextState.isTicketed);
  const effectiveTicketStatus = isTicketed
    ? nextState.ticketStatus || TICKET_STATUS_OPTIONS[0]
    : "";
  const effectiveTicketURL = isTicketed ? nextState.ticketURL || "" : "";
  const effectiveTicketPrice = isTicketed
    ? Number(nextState.ticketPrice) || 0
    : 0;

  const changes = [];

  // 1. Core Status & Public Visibility
  trackStringChange(
    changes,
    "Status",
    nextState.eventStatus || "Pending",
    prevData.eventStatus || "Pending",
  );
  trackBooleanChange(
    changes,
    "Publish status",
    nextState.isPublished,
    prevData.isPublished,
    { trueLabel: "Published", falseLabel: "Unpublished", quote: true },
  );

  // 2. Client Contact & Attribution (intakeChannel is immutable system metadata)
  // 2. Client Contact & Attribution (intakeChannel is immutable system metadata)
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
  trackStringChange(
    changes,
    "Contact Phone",
    nextState.clientPhone,
    prevData.clientPhone,
  );
  trackStringChange(
    changes,
    "Contact Email",
    nextState.clientEmail,
    prevData.clientEmail,
  );
  trackStringChange(
    changes,
    "Lead Source",
    nextState.leadSource,
    prevData.leadSource,
    "Not specified",
  );
  trackStringChange(
    changes,
    "Lead Source Details",
    nextState.leadSourceDetails,
    prevData.leadSourceDetails,
    "None",
  );

  // 3. Event Core Details
  trackStringChange(
    changes,
    "Event Title",
    nextState.eventTitle,
    prevData.eventTitle,
  );
  trackStringChange(
    changes,
    "Event Type",
    nextState.eventType,
    prevData.eventType,
  );
  trackStringChange(
    changes,
    "Event Date",
    nextState.eventDate,
    prevData.eventDate,
  );
  trackStringChange(
    changes,
    "Event Time",
    nextState.eventTime,
    prevData.eventTime,
  );
  trackNumberChange(
    changes,
    "Event Size",
    nextState.eventSize,
    prevData.eventSize,
    {
      quote: true,
    },
  );
  trackStringChange(
    changes,
    "Venue",
    nextState.eventVenueName,
    prevData.eventVenueName,
  );
  trackStringChange(
    changes,
    "Venue Address",
    nextState.eventVenueAddress,
    prevData.eventVenueAddress,
  );

  // 4. Financials
  trackNumberChange(
    changes,
    "Quoted Price",
    nextState.quotedPrice,
    prevData.eventQuotePrice,
    { prefix: "$" },
  );
  trackNumberChange(
    changes,
    "Agreed Price",
    nextState.agreedPrice,
    prevData.eventAgreedPrice,
    { prefix: "$" },
  );

  // Dynamic Paid Balance Tracker: logs exact delta and recalculated remaining balance
  const oldPaidBalance = Number(prevData.eventPaidBalance) || 0;
  const newPaidBalance = Number(nextState.paidBalance) || 0;

  if (newPaidBalance !== oldPaidBalance) {
    const difference = newPaidBalance - oldPaidBalance;
    const currentAgreedPrice = Number(nextState.agreedPrice) || 0;
    const remainingBalance = currentAgreedPrice - newPaidBalance;
    const actionVerb = difference >= 0 ? "added" : "deducted";

    changes.push(
      `${actionVerb} $${Math.abs(difference)} to paid balance, new paid balance is $${newPaidBalance}, remaining balance is $${remainingBalance}`,
    );
  }

  trackNumberChange(
    changes,
    "Deposit Required",
    nextState.depositRequired,
    prevData.eventDeposit,
    { prefix: "$" },
  );
  trackBooleanChange(
    changes,
    "IsDepositSatisfied",
    nextState.isDepositSatisfiedChecked,
    prevData.isDepositSatisfied,
  );

  // 5. Other Details & Ticketing
  trackStringChange(
    changes,
    "Image URL",
    nextState.imageURL,
    prevData.imageURL,
  );
  trackBooleanChange(changes, "Ticketed Event", isTicketed, initialIsTicketed, {
    trueLabel: "Yes",
    falseLabel: "No",
    quote: true,
  });
  trackStringChange(
    changes,
    "Ticket Status",
    effectiveTicketStatus,
    initialTicketStatus,
    "None",
  );
  trackStringChange(
    changes,
    "Ticket URL",
    effectiveTicketURL,
    prevData.ticketURL,
    "None",
  );
  trackNumberChange(
    changes,
    "Ticket Price",
    effectiveTicketPrice,
    prevData.ticketPrice,
    { prefix: "$" },
  );
  trackStringChange(
    changes,
    "Overview",
    nextState.eventOverview,
    prevData.eventOverview,
  );

  const finalAuditNote = formatAuditNote(changes, nextState.auditNote);

  // Normalized Firestore update payload (system timestamps & statusHistory are handled in eventService)
  const updateFields = {
    // Core Status & Public Visibility
    eventStatus: nextState.eventStatus || "Pending",
    isPublished: Boolean(nextState.isPublished),
    auditNote: nextState.auditNote || "",
    // Client Contact & Attribution
    firstName: nextState.firstName || "",
    lastName: nextState.lastName || "",
    clientPhone: nextState.clientPhone || "",
    clientEmail: nextState.clientEmail || "",
    leadSource: nextState.leadSource || "",
    leadSourceDetails: nextState.leadSourceDetails || "",
    // Event Core Details
    eventTitle: nextState.eventTitle || "",
    eventType: nextState.eventType || "",
    eventDate: nextState.eventDate || "",
    eventTime: nextState.eventTime || "",
    eventSize: Number(nextState.eventSize) || 0,
    eventVenueName: nextState.eventVenueName || "",
    eventVenueAddress: nextState.eventVenueAddress || "",
    // Financials
    eventQuotePrice: Number(nextState.quotedPrice) || 0,
    eventAgreedPrice: Number(nextState.agreedPrice) || 0,
    eventPaidBalance: newPaidBalance,
    eventDeposit: Number(nextState.depositRequired) || 0,
    isDepositSatisfied: Boolean(nextState.isDepositSatisfiedChecked),
    // Other Details & Ticketing
    imageURL: nextState.imageURL || "",
    isTicketed,
    ticketStatus: effectiveTicketStatus,
    ticketURL: effectiveTicketURL,
    ticketPrice: effectiveTicketPrice,
    eventOverview: nextState.eventOverview || "",
  };

  return {
    effectiveTicketStatus,
    changes,
    finalAuditNote,
    updateFields,
  };
}

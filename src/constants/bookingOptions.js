/**
 * Centralized dropdown options, workflow transition rules, labels, and badge helpers
 * shared across MainContactForm, EventManualBookingIntake, EventManager, and EventsPipeline.
 * Keeping these in one module guarantees normalized values for analytics and CSV exports.
 */

// Canonical intakeChannel keys persisted to Firestore across all entry points
export const INTAKE_CHANNELS = {
  CONTACT_FORM: "contact_form",
  MANAGEMENT_CONSOLE: "management_console",
};

// Human-readable labels for the exact intakeChannel keys written to Firestore
export const INTAKE_CHANNEL_LABELS = {
  [INTAKE_CHANNELS.CONTACT_FORM]: "Contact Form",
  [INTAKE_CHANNELS.MANAGEMENT_CONSOLE]: "Management Console",
};

// Exact booking lifecycle stages matching EventManager's workflow
export const BOOKING_STATUS_OPTIONS = [
  "New Inquiry",
  "New Request",
  "Contacted",
  "Quote Sent",
  "Negotiating",
  "Accepted",
  "Confirmed",
  "Completed",
  "Rejected",
  "Canceled",
];

/**
 * Strict booking state machine:
 * - New Inquiry / New Request must pass through Contacted (Client ID gate) or go to Canceled.
 * - Rejected is reserved strictly for declined quotes (Quote Sent / Negotiating).
 * - Completed, Rejected, and Canceled are terminal (locked).
 */
export const BOOKING_ALLOWED_TRANSITIONS = {
  "New Inquiry": ["Contacted", "Canceled"],
  "New Request": ["Contacted", "Canceled"],
  Contacted: ["Quote Sent", "Canceled"],
  "Quote Sent": ["Accepted", "Negotiating", "Rejected", "Canceled"],
  Negotiating: ["Quote Sent", "Accepted", "Rejected", "Canceled"],
  Accepted: ["Confirmed", "Canceled"],
  Confirmed: ["Completed", "Canceled"],
  Completed: [],
  Rejected: [],
  Canceled: [],
};

/**
 * Returns the current status plus any valid next statuses for the EventManager dropdown.
 * @param {string} currentStatus Current saved status of the booking.
 * @returns {string[]} Allowed options for the status select input.
 */
export function getAllowedBookingStatusOptions(currentStatus) {
  const nextStates = BOOKING_ALLOWED_TRANSITIONS[currentStatus] || [];
  return currentStatus ? [currentStatus, ...nextStates] : [];
}

// Primary attribution channels (preserves existing Firestore values verbatim for clean reporting)
export const LEAD_SOURCE_OPTIONS = [
  "Live Performance",
  "Social Media",
  "Word of Mouth / Referral",
  "Online Search / Directory",
  "Returning Client",
  "Other",
  "Not sure / Don't remember",
];

// Cascading platform choices shown when leadSource === 'Social Media'
export const SOCIAL_PLATFORM_OPTIONS = [
  "Facebook",
  "Instagram",
  "TikTok",
  "Other",
  "Not sure / Don't remember",
];

// Contextual placeholder copy for optional free-text leadSourceDetails inputs
export const LEAD_SOURCE_PLACEHOLDERS = {
  "Live Performance": "Which venue or event? (Optional)",
  "Social Media": "Which platform? (Optional)",
  "Word of Mouth / Referral": "Who should we thank? (Optional)",
  "Online Search / Directory": "Google, Yelp, etc. (Optional)",
  "Returning Client": "Which past event? (Optional)",
  Other: "Tell us how you found us (Optional)",
  "Not sure / Don't remember": "Any extra context? (Optional)",
};

/**
 * Returns a contextual placeholder hint for the optional leadSourceDetails input.
 * @param {string} sourceValue Selected leadSource value.
 * @returns {string} Placeholder text tailored to the selected channel.
 */
export function getLeadSourcePlaceholder(sourceValue) {
  return (
    LEAD_SOURCE_PLACEHOLDERS[sourceValue] || "Additional details (Optional)"
  );
}

/**
 * Formats stored intakeChannel keys (e.g., 'contact_form', 'management_console')
 * into readable UI labels. Falls back gracefully for legacy or blank records.
 */
export function formatIntakeChannel(channel) {
  if (!channel) return "Not specified";
  if (INTAKE_CHANNEL_LABELS[channel]) return INTAKE_CHANNEL_LABELS[channel];

  return channel
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

// Public ticketing states (applicable only when isTicketed === true)
export const TICKET_STATUS_OPTIONS = [
  "Not Yet On Sale",
  "On Sale Now",
  "Sold Out",
];

/**
 * Maps a normalized ticketStatus to its shared Tier 3 pill classes in global.css:
 * Gray (Not Yet On Sale), Blue (On Sale Now), Red (Sold Out).
 */
export function getTicketStatusPillClass(status) {
  if (status === "Sold Out") {
    return "status-pill status-pill--ticket-sold-out";
  }
  if (status === "On Sale Now") {
    return "status-pill status-pill--ticket";
  }
  return "status-pill status-pill--ticket-not-yet";
}

// Only Sold Out surfaces as an image overlay on public EventCards (Upcoming & Past);
// Management Console views continue to display all three states.
export const PUBLIC_TICKET_BADGE_STATUSES = ["Sold Out"];

/**
 * Returns true when a ticket status should render as a public card overlay badge.
 * @param {string} status Normalized ticketStatus value.
 * @returns {boolean}
 */
export function shouldShowPublicTicketBadge(status) {
  return PUBLIC_TICKET_BADGE_STATUSES.includes(status);
}

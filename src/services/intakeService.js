/**
 * Intake Service
 * Centralizes Cloud Function HTTP calls and shared lead-attribution options
 * used by both the public MainContactForm and the staff EventManualBookingIntake.
 */

// Allow environment overrides for local Firebase emulators or staging projects,
// while defaulting safely to the live us-west2 production endpoints.
const BOOKING_INTAKE_URL =
  import.meta.env.VITE_BOOKING_INTAKE_URL ||
  "https://us-west2-amaze-and-wonder-2026.cloudfunctions.net/processBookingIntake";

const GENERAL_INQUIRY_URL =
  import.meta.env.VITE_GENERAL_INQUIRY_URL ||
  "https://us-west2-amaze-and-wonder-2026.cloudfunctions.net/processGeneralInquiry";

/**
 * Standardized lead attribution channels shared across public and staff forms.
 * Keeps top-level reporting clean with 6 roll-up buckets while capturing
 * specifics in optional leadSourceDetails.
 */
export const LEAD_SOURCE_OPTIONS = [
  {
    value: "Live Performance",
    label: "Live Performance",
    detailsPlaceholder: "Which venue or event? (Optional)",
  },
  {
    value: "Social Media",
    label: "Social Media",
    detailsPlaceholder: "Which platform? (Optional)",
  },
  {
    value: "Word of Mouth / Referral",
    label: "Word of Mouth / Referral",
    detailsPlaceholder: "Who should we thank? (Optional)",
  },
  {
    value: "Online Search / Directory",
    label: "Online Search / Directory",
    detailsPlaceholder: "Google, Yelp, etc. (Optional)",
  },
  {
    value: "Returning Client",
    label: "Returning Client",
    detailsPlaceholder: "Which past event? (Optional)",
  },
  {
    value: "Other",
    label: "Other",
    detailsPlaceholder: "Tell us how you found us (Optional)",
  },
];

/**
 * Returns a contextual placeholder hint for the optional leadSourceDetails input.
 * @param {string} sourceValue Selected leadSource value.
 * @return {string} Placeholder text tailored to the selected channel.
 */
export function getLeadSourcePlaceholder(sourceValue) {
  const match = LEAD_SOURCE_OPTIONS.find((opt) => opt.value === sourceValue);
  return match ? match.detailsPlaceholder : "Additional details (Optional)";
}

/**
 * Internal helper that posts JSON payloads and normalizes HTTP/network errors.
 * @param {string} url Target Cloud Function endpoint.
 * @param {Object} payload JSON-serializable request body.
 * @return {Promise<Object>} Parsed JSON response body on 2xx responses.
 */
async function postJson(url, payload) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Network error. Could not reach the server. Please try again.",
    );
  }

  // Safely parse JSON in case an upstream proxy returns a non-JSON 502/504 page
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || "Failed to process your request. Please try again.",
    );
  }

  return data;
}

/**
 * Submits a booking request to processBookingIntake (Gemini extraction + Firestore + Resend).
 * @param {Object} payload Structured booking intake fields and natural-language message.
 * @return {Promise<Object>} Backend confirmation including documentId, data, and notifications.
 */
export function submitBookingIntake(payload) {
  return postJson(BOOKING_INTAKE_URL, payload);
}

/**
 * Submits a non-booking general inquiry to processGeneralInquiry (stateless Resend dispatch).
 * @param {Object} payload Contact fields, attribution metadata, and inquiry message.
 * @return {Promise<Object>} Backend confirmation including notification delivery summary.
 */
export function submitGeneralInquiry(payload) {
  return postJson(GENERAL_INQUIRY_URL, payload);
}

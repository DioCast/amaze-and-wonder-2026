/**
 * Intake Service
 * Centralizes Cloud Function HTTP calls used by both the public
 * MainContactForm and the staff EventManualBookingIntake.
 */

import { auth } from "../firebaseClient";

// Allow environment overrides for local Firebase emulators or staging projects,
// while defaulting safely to the live us-west2 production endpoints.
const BOOKING_INTAKE_URL =
  import.meta.env.VITE_BOOKING_INTAKE_URL ||
  "https://us-west2-amaze-and-wonder-2026.cloudfunctions.net/processBookingIntake";

const GENERAL_INQUIRY_URL =
  import.meta.env.VITE_GENERAL_INQUIRY_URL ||
  "https://us-west2-amaze-and-wonder-2026.cloudfunctions.net/processGeneralInquiry";

const DEFAULT_BOOKING_IMAGE_URL = "/images/placeholder.png";

/**
 * Normalizes the target environment to "test" or "prod".
 * @param {*} rawEnv Optional environment indicator.
 * @return {"prod"|"test"} Validated environment name.
 */
export function resolveEnv(rawEnv) {
  return rawEnv === "test" ? "test" : "prod";
}

/**
 * Builds request headers, attaching a Firebase Auth Bearer ID token whenever
 * a signed-in user session is active.
 * @return {Promise<Object>} HTTP headers dictionary.
 */
async function buildRequestHeaders() {
  const headers = { "Content-Type": "application/json" };
  const currentUser = auth?.currentUser;

  if (currentUser && typeof currentUser.getIdToken === "function") {
    const idToken = await currentUser.getIdToken();
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  }

  return headers;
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
    const headers = await buildRequestHeaders();
    response = await fetch(url, {
      method: "POST",
      headers,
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
export function submitBookingIntake(payload = {}) {
  return postJson(BOOKING_INTAKE_URL, {
    ...payload,
    env: resolveEnv(payload.env),
    imageURL: payload.imageURL || DEFAULT_BOOKING_IMAGE_URL,
  });
}

/**
 * Submits a non-booking general inquiry to processGeneralInquiry.
 * @param {Object} payload Contact fields, attribution metadata, and inquiry message.
 * @return {Promise<Object>} Backend confirmation including notification delivery summary.
 */
export function submitGeneralInquiry(payload = {}) {
  return postJson(GENERAL_INQUIRY_URL, {
    ...payload,
    env: resolveEnv(payload.env),
  });
}

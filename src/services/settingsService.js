/**
 * Runtime Application Settings Service
 * Manages Firestore /settings/notifications for live production admin
 * notification recipients (read server-side by Cloud Functions).
 */

import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebaseClient";

const SETTINGS_COLLECTION = "settings";
const NOTIFICATIONS_DOC_ID = "notifications";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates a single email address format.
 * @param {string} email Raw email input.
 * @returns {boolean} True if structurally valid.
 */
export function isValidAdminEmail(email) {
  return typeof email === "string" && EMAIL_REGEX.test(email.trim());
}

/**
 * Normalizes, validates, and deduplicates an array of email addresses.
 * @param {string[]} emails Raw list of email addresses.
 * @returns {string[]} Clean, deduplicated email array.
 */
export function sanitizeAdminEmailList(emails = []) {
  const seen = new Set();
  const cleanList = [];

  for (const raw of emails) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed || !isValidAdminEmail(trimmed)) continue;

    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      cleanList.push(trimmed);
    }
  }

  return cleanList;
}

/**
 * Subscribes to real-time updates on /settings/notifications.
 * @param {Function} onUpdate Callback receiving { adminEmails, updatedAt, updatedBy, exists }.
 * @param {Function} [onError] Optional error callback.
 * @returns {Function} Unsubscribe function.
 */
export function subscribeToNotificationSettings(onUpdate, onError) {
  const docRef = doc(db, SETTINGS_COLLECTION, NOTIFICATIONS_DOC_ID);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({
          adminEmails: [],
          updatedAt: null,
          updatedBy: "",
          exists: false,
        });
        return;
      }

      const data = snap.data() || {};
      onUpdate({
        adminEmails: Array.isArray(data.adminEmails) ? data.adminEmails : [],
        updatedAt: data.updatedAt || null,
        updatedBy: data.updatedBy || "",
        exists: true,
      });
    },
    (error) => {
      console.error("Failed to subscribe to notification settings:", error);
      if (typeof onError === "function") {
        onError(error);
      }
    },
  );
}

/**
 * Persists the production admin notification email list to /settings/notifications.
 * @param {string[]} emails Updated list of admin email addresses.
 * @param {string} [updatedBy=''] Authenticated admin email for audit trail.
 * @returns {Promise<string[]>} The sanitized list saved to Firestore.
 */
export async function saveAdminNotificationEmails(emails, updatedBy = "") {
  const cleanEmails = sanitizeAdminEmailList(emails);
  const docRef = doc(db, SETTINGS_COLLECTION, NOTIFICATIONS_DOC_ID);

  await setDoc(
    docRef,
    {
      adminEmails: cleanEmails,
      updatedBy: (updatedBy || "").trim(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return cleanEmails;
}

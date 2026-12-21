/**
 * Lead Pipeline Service
 * Handles real-time subscriptions, manual lead creation, status/notes updates,
 * and atomic "Convert to Booking" workflows across /leads, /clients, and /bookings
 * (and their *_test counterparts when env === "test").
 */

import {
  collection,
  doc,
  query,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  onSnapshot,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebaseClient.js";
import {
  resolveClientsCollection,
  upsertClientFromContact,
  normalizeEmail,
  normalizePhoneDigits,
} from "./clientService.js";
import { LEAD_INTAKE_CHANNELS } from "../constants/leadOptions.js";
import { createAuditHistoryEntry } from "../utils/auditUtils.js";

const PROD_LEADS_COLLECTION = "leads";
const TEST_LEADS_COLLECTION = "leads_test";

// Unambiguous 32-character alphabet (omits 0/O and 1/I) matching backend IDs
const LEAD_ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LEAD_ID_SUFFIX_LENGTH = 5;
const MAX_ID_ATTEMPTS = 5;

/**
 * Resolves the target Firestore leads collection from the runtime environment.
 * @param {string} [env="prod"] Target environment ("prod" or "test").
 * @returns {string} Firestore collection name.
 */
export function resolveLeadsCollection(env) {
  return env === "test" ? TEST_LEADS_COLLECTION : PROD_LEADS_COLLECTION;
}

/**
 * Returns the current calendar year in Pacific Time (America/Los_Angeles).
 * @returns {number} 4-digit Pacific year.
 */
function getPacificYear() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
  }).formatToParts(new Date());

  const yearPart = parts.find((p) => p.type === "year")?.value;
  return Number(yearPart) || new Date().getFullYear();
}

/**
 * Generates a human-readable Lead ID (e.g., "LD-2026-K7M4P") anchored to Pacific year.
 * @returns {string} Formatted Lead ID.
 */
export function generateLeadId() {
  const year = getPacificYear();
  const randomValues = new Uint8Array(LEAD_ID_SUFFIX_LENGTH);
  crypto.getRandomValues(randomValues);

  let suffix = "";
  for (let i = 0; i < LEAD_ID_SUFFIX_LENGTH; i++) {
    suffix += LEAD_ID_ALPHABET[randomValues[i] % LEAD_ID_ALPHABET.length];
  }

  return `LD-${year}-${suffix}`;
}

/**
 * Safely extracts epoch milliseconds from a Firestore Timestamp, Date, or string.
 * @param {*} value Timestamp-like value.
 * @returns {number} Epoch ms or 0 if unparseable.
 */
function getTimestampMs(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Real-time subscription for the Leads Pipeline.
 * Pins "New" leads at the top (newest first), followed by active/follow-up
 * leads sorted by most recently modified/received.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Function} callback Receives sorted array of lead documents.
 * @param {Function} [onError] Optional Firestore error handler.
 * @returns {Function} Unsubscribe function.
 */
export function subscribeToLeads(env, callback, onError) {
  const colRef = collection(db, resolveLeadsCollection(env));
  const q = query(colRef);

  return onSnapshot(
    q,
    (snapshot) => {
      const leads = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));

      leads.sort((a, b) => {
        const isNewA = (a.status || "New Inquiry") === "New Inquiry";
        const isNewB = (b.status || "New Inquiry") === "New Inquiry";

        if (isNewA && !isNewB) return -1;
        if (!isNewA && isNewB) return 1;

        if (isNewA && isNewB) {
          return (
            getTimestampMs(b.dateReceived) - getTimestampMs(a.dateReceived)
          );
        }

        const timeA = getTimestampMs(b.lastModified || b.dateReceived);
        const timeB = getTimestampMs(a.lastModified || a.dateReceived);
        return timeA - timeB;
      });

      callback(leads);
    },
    (error) => {
      console.error("Error subscribing to leads pipeline:", error);
      if (onError) onError(error);
    },
  );
}

/**
 * Creates a manually entered lead (phone call, DM, walk-up) in /leads or /leads_test
 * using a collision-checked LD-2026-XXXXX document ID.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Object} formData Manual lead fields.
 * @param {Object|null} [initialAuditEntry=null] Optional first statusHistory entry.
 * @returns {Promise<Object>} Created lead document ({ id, leadId, ...data }).
 */
export async function createManualLead(
  env,
  formData,
  initialAuditEntry = null,
) {
  const collectionName = resolveLeadsCollection(env);
  const cleanEmail = normalizeEmail(formData.email);
  const formattedPhone = (formData.phone || "").trim();

  for (let attempt = 1; attempt <= MAX_ID_ATTEMPTS; attempt++) {
    const leadId = generateLeadId();
    const docRef = doc(db, collectionName, leadId);
    const existingSnap = await getDoc(docRef);

    if (existingSnap.exists()) {
      continue;
    }

    const firstHistoryEntry =
      initialAuditEntry ||
      createAuditHistoryEntry({
        status: "New Inquiry",
        note: "Initial lead logged via Management Console",
        user: "Admin",
      });

    const payload = {
      leadId,
      firstName: (formData.firstName || "").trim(),
      lastName: (formData.lastName || "").trim(),
      email: cleanEmail,
      phone: formattedPhone,
      phoneNormalized: normalizePhoneDigits(formattedPhone),
      inquiryMessage: (formData.inquiryMessage || "").trim(),
      dateReceived: serverTimestamp(),
      lastModified: serverTimestamp(),
      leadSource: (formData.leadSource || "").trim(),
      leadSourceDetails: (formData.leadSourceDetails || "").trim(),
      leadIntakeChannel: LEAD_INTAKE_CHANNELS.MANAGEMENT_CONSOLE,
      aiTriageSummary: "",
      aiPriority: "",
      notes: (formData.notes || "").trim(),
      status: "New Inquiry",
      ClosedReason: "",
      ClosedDetails: "",
      ClosedCategory: "",
      clientId: null,
      convertedBookingId: null,
      convertedAt: null,
      statusHistory: [firstHistoryEntry],
    };

    await setDoc(docRef, payload);
    return { id: leadId, ...payload };
  }

  throw new Error("Unable to generate a unique Lead ID.");
}

/**
 * Updates fields on an existing lead document, refreshes lastModified,
 * and appends an audit/correspondence entry to statusHistory when provided.
 * @param {string} env Target environment ("prod" or "test").
 * @param {string} leadId Firestore document ID in leads / leads_test.
 * @param {Object} updateFields Fields to merge onto the lead document.
 * @param {Object|null} [auditEntry=null] Immutable history entry.
 */
export async function updateLead(env, leadId, updateFields, auditEntry = null) {
  if (!leadId) {
    throw new Error("updateLead requires a valid leadId.");
  }

  const leadRef = doc(db, resolveLeadsCollection(env), leadId);
  const payload = {
    ...updateFields,
    lastModified: serverTimestamp(),
  };

  if (auditEntry) {
    payload.statusHistory = arrayUnion(auditEntry);
  }

  await updateDoc(leadRef, payload);
}

/**
 * Atomically links an AI-created Booking back to its source Lead and Client
 * using a Firestore writeBatch:
 * - Client: appends bookingId to lifetime bookingIds[] array
 * - Lead: locks status to "Converted" with clientId, convertedBookingId, and system audit entry
 *
 * Note: clientId and leadId are now stamped onto the Booking document on creation
 * inside processBookingIntake, eliminating the redundant second write to /bookings.
 *
 * @param {string} env Target environment ("prod" or "test").
 * @param {Object} lead Source lead document ({ id, leadId, ...data }).
 * @param {Object} options { bookingId, clientId, firstName, lastName, email, phone, leadSource, leadSourceDetails, leadAuditEntry }
 * @returns {Promise<Object>} { clientId, bookingId, leadId }
 */
export async function finalizeLeadConversion(env, lead, options = {}) {
  if (!lead?.id) {
    throw new Error("finalizeLeadConversion requires a valid lead object.");
  }
  if (!options.bookingId) {
    throw new Error("finalizeLeadConversion requires a valid bookingId.");
  }

  const leadsCollection = resolveLeadsCollection(env);
  const clientsCollection = resolveClientsCollection(env);

  // Reuse the pre-resolved clientId from the Client-first intake flow,
  // with a defensive fallback upsert if a caller didn't pass one.
  let resolvedClientId = options.clientId || "";
  if (!resolvedClientId) {
    const clientRecord = await upsertClientFromContact(env, {
      firstName: options.firstName ?? lead.firstName,
      lastName: options.lastName ?? lead.lastName,
      email: options.email ?? lead.email,
      phone: options.phone ?? lead.phone,
      leadSource: options.leadSource ?? lead.leadSource,
      leadSourceDetails: options.leadSourceDetails ?? lead.leadSourceDetails,
    });
    resolvedClientId = clientRecord.clientId;
  }

  const batch = writeBatch(db);
  const leadRef = doc(db, leadsCollection, lead.id);
  const clientRef = doc(db, clientsCollection, resolvedClientId);

  // 1. Append bookingId and source leadId to the Client's lifetime arrays
  batch.update(clientRef, {
    bookingIds: arrayUnion(options.bookingId),
    leadIds: arrayUnion(lead.id),
    updatedAt: serverTimestamp(),
  });

  // 2. Mark Lead as Converted (terminal) with single convertedBookingId
  const leadUpdates = {
    status: "Converted",
    clientId: resolvedClientId,
    convertedBookingId: options.bookingId,
    convertedAt: lead.convertedAt || serverTimestamp(),
    lastModified: serverTimestamp(),
  };

  if (options.leadAuditEntry) {
    leadUpdates.statusHistory = arrayUnion(options.leadAuditEntry);
  }

  batch.update(leadRef, leadUpdates);

  await batch.commit();

  return {
    clientId: resolvedClientId,
    bookingId: options.bookingId,
    leadId: lead.leadId || lead.id,
  };
}

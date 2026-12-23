/**
 * Client Directory Service
 * Manages /clients and /clients_test collections in Firestore as the
 * deduplicated customer source of truth across Leads and Bookings.
 */

import {
  collection,
  doc,
  query,
  where,
  orderBy,
  onSnapshot,
  getDocs,
  setDoc,
  updateDoc,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";

import { db } from "../firebaseClient.js";

const PROD_CLIENTS_COLLECTION = "clients";
const TEST_CLIENTS_COLLECTION = "clients_test";

// Unambiguous 32-character alphabet (omits 0/O and 1/I) matching Lead IDs
const CLIENT_ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CLIENT_ID_SUFFIX_LENGTH = 5;
const MAX_ID_ATTEMPTS = 5;

export const CLIENT_STATUS_OPTIONS = ["Active", "VIP", "Do Not Book"];

/**
 * Resolves the target Firestore clients collection from the runtime environment.
 * @param {string} [env="prod"] Target environment ("prod" or "test").
 * @returns {string} Firestore collection name.
 */
export function resolveClientsCollection(env) {
  return env === "test" ? TEST_CLIENTS_COLLECTION : PROD_CLIENTS_COLLECTION;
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
 * Generates a human-readable Client ID (e.g., "CL-2026-8K3P2") anchored to Pacific year.
 * @returns {string} Formatted Client ID.
 */
export function generateClientId() {
  const year = getPacificYear();
  const randomValues = new Uint8Array(CLIENT_ID_SUFFIX_LENGTH);
  crypto.getRandomValues(randomValues);

  let suffix = "";
  for (let i = 0; i < CLIENT_ID_SUFFIX_LENGTH; i++) {
    suffix += CLIENT_ID_ALPHABET[randomValues[i] % CLIENT_ID_ALPHABET.length];
  }

  return `CL-${year}-${suffix}`;
}

/**
 * Normalizes an email address for deterministic lookup and deduplication.
 * Extracts the bare email address if a full sender header is pasted
 * (e.g., "Alex Rivera <Alex@Example.com>" -> "alex@example.com").
 * @param {string} rawEmail Input email address or sender header.
 * @returns {string} Trimmed lowercase bare email address.
 */
export function normalizeEmail(rawEmail) {
  const trimmed = (rawEmail || "").trim();
  if (!trimmed) return "";

  const angleBracketMatch = trimmed.match(/<([^<>]+)>/);
  const extracted = angleBracketMatch ? angleBracketMatch[1] : trimmed;

  return extracted.trim().toLowerCase();
}

/**
 * Extracts digits for normalized phone matching (strips leading US "1" if 11 digits).
 * @param {string} rawPhone Input phone number.
 * @returns {string} Digits-only lookup key.
 */
export function normalizePhoneDigits(rawPhone) {
  const digits = (rawPhone || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Validates and normalizes a client status value.
 * @param {string} rawStatus Candidate status string.
 * @returns {string} Valid status ("Active", "VIP", or "Do Not Book").
 */
export function normalizeClientStatus(rawStatus) {
  const trimmed = (rawStatus || "").trim();
  return CLIENT_STATUS_OPTIONS.includes(trimmed) ? trimmed : "Active";
}

/**
 * Subscribes to real-time updates for all clients in the target environment.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Function} onUpdate Callback receiving an array of client records.
 * @param {Function} [onError] Optional error callback.
 * @returns {Function} Unsubscribe function.
 */
export function subscribeToClients(env, onUpdate, onError) {
  const colRef = collection(db, resolveClientsCollection(env));
  const q = query(colRef, orderBy("createdAt", "desc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const clients = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      onUpdate(clients);
    },
    (error) => {
      console.error("Failed to subscribe to clients:", error);
      if (typeof onError === "function") {
        onError(error);
      }
    },
  );
}

/**
 * Looks up an existing client in Firestore by normalized email first,
 * then falls back to normalized phone digits if email yields no match.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Object} lookup Criteria containing email and/or phone.
 * @returns {Promise<Object|null>} Matching client record ({ id, ...data }) or null.
 */
export async function findClientByContact(
  env,
  { email = "", phone = "" } = {},
) {
  const colRef = collection(db, resolveClientsCollection(env));
  const cleanEmail = normalizeEmail(email);
  const cleanPhoneDigits = normalizePhoneDigits(phone);

  if (cleanEmail) {
    const emailSnap = await getDocs(
      query(colRef, where("email", "==", cleanEmail)),
    );
    if (!emailSnap.empty) {
      const match = emailSnap.docs[0];
      return { id: match.id, ...match.data() };
    }
  }

  if (cleanPhoneDigits) {
    const phoneSnap = await getDocs(
      query(colRef, where("phoneNormalized", "==", cleanPhoneDigits)),
    );
    if (!phoneSnap.empty) {
      const match = phoneSnap.docs[0];
      return { id: match.id, ...match.data() };
    }
  }

  return null;
}

/**
 * Creates a new client document using a collision-safe CL-2026-XXXXX ID.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Object} contactData Client contact and CRM profile details.
 * @param {string} [actor="system"] Admin email or "system" for audit attribution.
 * @returns {Promise<Object>} Created client record ({ id, clientId, ...data }).
 */
export async function createClientRecord(env, contactData, actor = "system") {
  const collectionName = resolveClientsCollection(env);
  const cleanEmail = normalizeEmail(contactData.email);
  const formattedPhone = (contactData.phone || "").trim();
  const phoneNormalized = normalizePhoneDigits(formattedPhone);
  const cleanActor = (actor || "system").trim() || "system";

  const basePayload = {
    firstName: (contactData.firstName || "").trim(),
    lastName: (contactData.lastName || "").trim(),
    organization: (contactData.organization || "").trim(),
    email: cleanEmail,
    phone: formattedPhone,
    phoneNormalized,
    leadSource: (contactData.leadSource || "").trim(),
    leadSourceDetails: (contactData.leadSourceDetails || "").trim(),
    status: normalizeClientStatus(contactData.status),
    notes: (contactData.notes || "").trim(),
    bookingIds: Array.isArray(contactData.bookingIds)
      ? contactData.bookingIds
      : [],
    leadIds: Array.isArray(contactData.leadIds) ? contactData.leadIds : [],
    createdBy: cleanActor,
    updatedBy: cleanActor,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  for (let attempt = 1; attempt <= MAX_ID_ATTEMPTS; attempt++) {
    const clientId = generateClientId();
    const docRef = doc(db, collectionName, clientId);
    const payload = { ...basePayload, clientId };

    await setDoc(docRef, payload);
    return { id: clientId, ...payload };
  }

  throw new Error("Unable to generate a unique Client ID.");
}

/**
 * Finds an existing client by email/phone or creates a new CL-2026-XXXXX record.
 * Fills in missing contact fields on existing records without clobbering existing data.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Object} contactData Incoming contact fields.
 * @param {string} [actor="system"] Admin email or "system" for audit attribution.
 * @returns {Promise<Object>} Resolved client record ({ id, clientId, ...data }).
 */
export async function upsertClientFromContact(
  env,
  contactData,
  actor = "system",
) {
  const existing = await findClientByContact(env, {
    email: contactData.email,
    phone: contactData.phone,
  });

  if (!existing) {
    return createClientRecord(env, contactData, actor);
  }

  const collectionName = resolveClientsCollection(env);
  const cleanEmail = normalizeEmail(contactData.email);
  const formattedPhone = (contactData.phone || "").trim();
  const phoneNormalized = normalizePhoneDigits(formattedPhone);
  const cleanActor = (actor || "system").trim() || "system";
  const updates = {};

  if (!existing.firstName && contactData.firstName) {
    updates.firstName = contactData.firstName.trim();
  }
  if (!existing.lastName && contactData.lastName) {
    updates.lastName = contactData.lastName.trim();
  }
  if (!existing.organization && contactData.organization) {
    updates.organization = contactData.organization.trim();
  }
  if (!existing.email && cleanEmail) {
    updates.email = cleanEmail;
  }
  if (!existing.phone && formattedPhone) {
    updates.phone = formattedPhone;
    updates.phoneNormalized = phoneNormalized;
  }
  if (!existing.leadSource && contactData.leadSource) {
    updates.leadSource = contactData.leadSource.trim();
    updates.leadSourceDetails = (contactData.leadSourceDetails || "").trim();
  }
  if (!existing.notes && contactData.notes) {
    updates.notes = contactData.notes.trim();
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedBy = cleanActor;
    updates.updatedAt = serverTimestamp();
    await updateDoc(doc(db, collectionName, existing.id), updates);
    return { ...existing, ...updates };
  }

  return existing;
}

/**
 * Updates an existing client profile from the Client Manager drawer.
 * Automatically normalizes email, phone digits, and status, and stamps audit fields.
 * @param {string} env Target environment ("prod" or "test").
 * @param {string} clientId Existing client document ID (e.g., "CL-2026-8K3P2").
 * @param {Object} profileData Updated client fields.
 * @param {string} [updatedBy=""] Authenticated admin email.
 * @returns {Promise<Object>} The sanitized update payload written to Firestore.
 */
export async function updateClientRecord(
  env,
  clientId,
  profileData,
  updatedBy = "",
) {
  if (!clientId) {
    throw new Error("Client ID is required to update a client record.");
  }

  const formattedPhone = (profileData.phone || "").trim();
  const payload = {
    firstName: (profileData.firstName || "").trim(),
    lastName: (profileData.lastName || "").trim(),
    organization: (profileData.organization || "").trim(),
    email: normalizeEmail(profileData.email),
    phone: formattedPhone,
    phoneNormalized: normalizePhoneDigits(formattedPhone),
    leadSource: (profileData.leadSource || "").trim(),
    leadSourceDetails: (profileData.leadSourceDetails || "").trim(),
    status: normalizeClientStatus(profileData.status),
    notes: (profileData.notes || "").trim(),
    updatedBy: (updatedBy || "system").trim() || "system",
    updatedAt: serverTimestamp(),
  };

  const clientRef = doc(db, resolveClientsCollection(env), clientId);
  await updateDoc(clientRef, payload);
  return payload;
}

/**
 * Appends a newly created bookingId to an existing client's lifetime bookingIds array.
 * @param {string} env Target environment ("prod" or "test").
 * @param {string} clientId Existing client document ID (e.g., "CL-2026-8K3P2").
 * @param {string} bookingId Newly created booking document ID.
 */
export async function appendBookingToClient(env, clientId, bookingId) {
  if (!clientId || !bookingId) return;
  const clientRef = doc(db, resolveClientsCollection(env), clientId);
  await updateDoc(clientRef, {
    bookingIds: arrayUnion(bookingId),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Appends a leadId to an existing client's lifetime leadIds array.
 * @param {string} env Target environment ("prod" or "test").
 * @param {string} clientId Existing client document ID (e.g., "CL-2026-8K3P2").
 * @param {string} leadId Linked lead document ID.
 */
export async function appendLeadToClient(env, clientId, leadId) {
  if (!clientId || !leadId) return;
  const clientRef = doc(db, resolveClientsCollection(env), clientId);
  await updateDoc(clientRef, {
    leadIds: arrayUnion(leadId),
    updatedAt: serverTimestamp(),
  });
}

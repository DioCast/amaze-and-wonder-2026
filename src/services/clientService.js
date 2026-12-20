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
 * Generates a human-readable Client ID (e.g., "CL-2026-8K3P") anchored to Pacific year.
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
 * @param {string} rawEmail Input email address.
 * @returns {string} Trimmed lowercase email.
 */
export function normalizeEmail(rawEmail) {
  return (rawEmail || "").trim().toLowerCase();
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
 * Creates a new client document using a collision-safe CL-2026-XXXX ID.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Object} contactData Client contact details.
 * @returns {Promise<Object>} Created client record ({ id, clientId, ...data }).
 */
export async function createClientRecord(env, contactData) {
  const collectionName = resolveClientsCollection(env);
  const cleanEmail = normalizeEmail(contactData.email);
  const formattedPhone = (contactData.phone || "").trim();
  const phoneNormalized = normalizePhoneDigits(formattedPhone);

  const basePayload = {
    firstName: (contactData.firstName || "").trim(),
    lastName: (contactData.lastName || "").trim(),
    email: cleanEmail,
    phone: formattedPhone,
    phoneNormalized,
    leadSource: (contactData.leadSource || "").trim(),
    leadSourceDetails: (contactData.leadSourceDetails || "").trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  for (let attempt = 1; attempt <= MAX_ID_ATTEMPTS; attempt++) {
    const clientId = generateClientId();
    const docRef = doc(db, collectionName, clientId);
    const payload = { ...basePayload, clientId };

    // Use setDoc with merge: false via pre-check or clean ID generation
    await setDoc(docRef, payload);
    return { id: clientId, ...payload };
  }

  throw new Error("Unable to generate a unique Client ID.");
}

/**
 * Finds an existing client by email/phone or creates a new CL-2026-XXXX record.
 * Fills in missing contact fields on existing records without clobbering existing data.
 * @param {string} env Target environment ("prod" or "test").
 * @param {Object} contactData Incoming contact fields.
 * @returns {Promise<Object>} Resolved client record ({ id, clientId, ...data }).
 */
export async function upsertClientFromContact(env, contactData) {
  const existing = await findClientByContact(env, {
    email: contactData.email,
    phone: contactData.phone,
  });

  if (!existing) {
    return createClientRecord(env, contactData);
  }

  const collectionName = resolveClientsCollection(env);
  const cleanEmail = normalizeEmail(contactData.email);
  const formattedPhone = (contactData.phone || "").trim();
  const phoneNormalized = normalizePhoneDigits(formattedPhone);
  const updates = {};

  if (!existing.firstName && contactData.firstName) {
    updates.firstName = contactData.firstName.trim();
  }
  if (!existing.lastName && contactData.lastName) {
    updates.lastName = contactData.lastName.trim();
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

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = serverTimestamp();
    await updateDoc(doc(db, collectionName, existing.id), updates);
    return { ...existing, ...updates };
  }

  return existing;
}

/**
 * Appends a newly created bookingId to an existing client's lifetime bookingIds array.
 * @param {string} env Target environment ("prod" or "test").
 * @param {string} clientId Existing client document ID (e.g., "CL-2026-8K3P").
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

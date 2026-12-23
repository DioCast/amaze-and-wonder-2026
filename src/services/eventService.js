import {
  collection,
  doc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  getDocs,
  updateDoc,
  arrayUnion,
} from "firebase/firestore";
import { db } from "../firebaseClient.js";
import { normalizeEmail } from "./clientService.js";

// Production and sandbox Firestore collection names
const PROD_BOOKINGS_COLLECTION = "bookings";
const TEST_BOOKINGS_COLLECTION = "bookings_test";

// Matches strict YYYY-MM-DD strings so missing or "TBD" dates don't disrupt sorting
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Unreviewed intake statuses pinned to Tier 1 of the admin pipeline:
// - "New Inquiry": Public site / AI intake submissions
// - "New Request": Manual console bookings where alreadyReplied is false
const TIER_ONE_STATUSES = new Set(["New Inquiry", "New Request"]);

// Terminal booking statuses excluded from active duplicate-booking checks
const TERMINAL_BOOKING_STATUSES = new Set([
  "Completed",
  "Rejected",
  "Canceled",
]);

/**
 * Resolves the target Firestore bookings collection for the active environment.
 * Defaults safely to production ("bookings") unless "test" is explicitly passed.
 * @param {"prod"|"test"} [env="prod"] Target environment identifier.
 * @return {string} Firestore collection name.
 */
export function getBookingsCollectionName(env = "prod") {
  return env === "test" ? TEST_BOOKINGS_COLLECTION : PROD_BOOKINGS_COLLECTION;
}

/**
 * Returns the current calendar date in Pacific Time as an ISO "YYYY-MM-DD" string.
 * Anchoring to America/Los_Angeles prevents UTC 4:00 PM PST / 5:00 PM PDT rollovers
 * and ensures consistent show-day boundaries regardless of the visitor's local timezone.
 */
function getPacificTodayISO() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

/**
 * Helper: Safely extracts epoch milliseconds from a Firestore Timestamp,
 * Date object, or string so client-side sorting never crashes on partial data.
 */
function getTimestampMs(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Real-time listener for the Admin Events Pipeline.
 * Fetches the full target bookings collection without a server-side orderBy so records
 * with missing/null eventDates are never silently dropped by Firestore, then
 * applies a two-tier client-side sort:
 *   - Tier 1: Unreviewed leads ("New Inquiry" & "New Request") pinned to the top, newest createdAt first.
 *   - Tier 2: All other statuses below, sorted by eventDate descending.
 */
export function subscribeToEvents(callback, onError, env = "prod") {
  const collectionName = getBookingsCollectionName(env);
  const q = query(collection(db, collectionName));

  return onSnapshot(
    q,
    (snapshot) => {
      const events = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));

      // Apply two-tier operational sorting for the admin dashboard
      events.sort((a, b) => {
        // Default blank/missing statuses to "New Inquiry" so incomplete records never sink out of sight
        const isTierOneA = TIER_ONE_STATUSES.has(
          a.eventStatus || "New Inquiry",
        );
        const isTierOneB = TIER_ONE_STATUSES.has(
          b.eventStatus || "New Inquiry",
        );

        // Keep all unreviewed Tier 1 leads grouped at the top of the pipeline
        if (isTierOneA && !isTierOneB) return -1;
        if (!isTierOneA && isTierOneB) return 1;

        // Tier 1: Sort unreviewed leads by submission time (newest first)
        if (isTierOneA && isTierOneB) {
          return getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt);
        }

        // Tier 2: Sort all other statuses by eventDate descending (YYYY-MM-DD)
        // Non-ISO values (null, "", "TBD") normalize to "" and sink to the bottom
        const dateA = ISO_DATE_REGEX.test(a.eventDate) ? a.eventDate : "";
        const dateB = ISO_DATE_REGEX.test(b.eventDate) ? b.eventDate : "";

        if (dateB !== dateA) {
          return dateB.localeCompare(dateA);
        }

        // Tie-breaker: If two events share the same date (or both lack one),
        // show the most recently submitted record first
        return getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt);
      });

      callback(events);
    },
    (error) => {
      console.error(
        `Error fetching pipeline events (${collectionName}):`,
        error,
      );
      if (onError) onError(error);
    },
  );
}

/**
 * Real-time listener for Upcoming Events.
 * Strictly surfaces up to 4 Confirmed, Published events on or after today (Pacific Time).
 * Note: Requires a Firestore composite index on (eventStatus, isPublished, eventDate ASC).
 */
export function subscribeToUpcomingEvents(callback, onError, env = "prod") {
  const collectionName = getBookingsCollectionName(env);
  // Use Pacific calendar date so evening shows stay live until midnight PST/PDT
  const today = getPacificTodayISO();
  const q = query(
    collection(db, collectionName),
    where("eventStatus", "==", "Confirmed"),
    where("isPublished", "==", true),
    where("eventDate", ">=", today),
    orderBy("eventDate", "asc"),
    limit(4),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const events = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));

      callback(events);
    },
    (error) => {
      console.error(
        `Firestore Index Error (Upcoming - ${collectionName}):`,
        error,
      );
      if (onError) onError(error);
    },
  );
}

/**
 * Real-time listener for Past Events.
 * Strictly surfaces up to 4 Completed, Published events prior to today (Pacific Time).
 * Note: Requires a Firestore composite index on (eventStatus, isPublished, eventDate DESC).
 */
export function subscribeToPastEvents(callback, onError, env = "prod") {
  const collectionName = getBookingsCollectionName(env);
  // Share the exact same Pacific date boundary as Upcoming Events to prevent gaps/overlaps
  const today = getPacificTodayISO();
  const q = query(
    collection(db, collectionName),
    where("eventStatus", "==", "Completed"),
    where("isPublished", "==", true),
    where("eventDate", "<", today),
    orderBy("eventDate", "desc"),
    limit(4),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const events = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));

      callback(events);
    },
    (error) => {
      console.error(`Firestore Index Error (Past - ${collectionName}):`, error);
      if (onError) onError(error);
    },
  );
}

/**
 * One-time fetch utility: Retrieves all booking records ordered by newest first.
 */
export async function fetchEventsOnce(env = "prod") {
  const collectionName = getBookingsCollectionName(env);
  const q = query(collection(db, collectionName), orderBy("createdAt", "desc"));

  const snapshot = await getDocs(q);
  return snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
}

/**
 * Updates an existing booking document in Firestore, refreshes lastModified,
 * and atomically appends a standardized audit entry to statusHistory when provided.
 *
 * @param {string} bookingId - Firestore document ID in the target bookings collection.
 * @param {Object} updateFields - Normalized booking fields to persist.
 * @param {Object|null} [auditEntry=null] - Immutable history entry built via createAuditHistoryEntry.
 * @param {"prod"|"test"} [env="prod"] - Target environment collection selector.
 */
export async function updateBooking(
  bookingId,
  updateFields,
  auditEntry = null,
  env = "prod",
) {
  if (!bookingId) {
    throw new Error("updateBooking requires a valid bookingId.");
  }

  const collectionName = getBookingsCollectionName(env);
  const bookingRef = doc(db, collectionName, bookingId);
  const payload = {
    ...updateFields,
    lastModified: new Date(),
  };

  // Use arrayUnion so statusHistory stays strictly append-only
  if (auditEntry) {
    payload.statusHistory = arrayUnion(auditEntry);
  }

  await updateDoc(bookingRef, payload);
}

/**
 * Looks up active (non-terminal) bookings for a contact by clientId and/or normalized email.
 * Uses single-field equality queries (no composite index required) and deduplicates results.
 *
 * @param {"prod"|"test"} [env="prod"] - Target environment collection selector.
 * @param {Object} lookup - Lookup criteria ({ clientId, email }).
 * @returns {Promise<Array<Object>>} Active matching booking records, newest first.
 */
export async function findActiveBookingsByContact(
  env = "prod",
  { clientId = "", email = "" } = {},
) {
  const cleanClientId = (clientId || "").trim();
  const cleanEmail = normalizeEmail(email);

  if (!cleanClientId && !cleanEmail) {
    return [];
  }

  const colRef = collection(db, getBookingsCollectionName(env));
  const queries = [];

  if (cleanClientId) {
    queries.push(
      getDocs(query(colRef, where("clientId", "==", cleanClientId))),
    );
  }
  if (cleanEmail) {
    queries.push(getDocs(query(colRef, where("email", "==", cleanEmail))));
  }

  const snapshots = await Promise.all(queries);
  const byId = new Map();

  snapshots.forEach((snap) => {
    snap.docs.forEach((docSnap) => {
      if (!byId.has(docSnap.id)) {
        byId.set(docSnap.id, { id: docSnap.id, ...docSnap.data() });
      }
    });
  });

  return Array.from(byId.values())
    .filter(
      (booking) => !TERMINAL_BOOKING_STATUSES.has(booking.eventStatus || ""),
    )
    .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
}

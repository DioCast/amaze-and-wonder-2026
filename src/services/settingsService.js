/**
 * Runtime Application Settings Service
 * Manages Firestore:
 *  - /settings/notifications (live production admin notification recipients)
 *  - /settings/promoPopup    (test, draft, and live promo popup configurations)
 */

import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebaseClient";

const SETTINGS_COLLECTION = "settings";
const NOTIFICATIONS_DOC_ID = "notifications";
const PROMO_POPUP_DOC_ID = "promoPopup";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const PROMO_ANIMATIONS = ["fade", "slide-up", "zoom", "spin"];
export const PROMO_ANIMATION_SPEEDS = ["fast", "normal", "theatrical", "slow"];

export const PROMO_ANIMATION_SPEED_META = Object.freeze({
  fast: { label: "Fast", duration: "0.35s" },
  normal: { label: "Normal", duration: "0.7s" },
  theatrical: { label: "Theatrical", duration: "1.1s" },
  slow: { label: "Slow", duration: "1.6s" },
});

const VALID_PROMO_SLOTS = new Set(["test", "draft", "live"]);

export const DEFAULT_PROMO_CONFIG = Object.freeze({
  imageUrl: "",
  linkUrl: "",
  tooltipText: "",
  sizePercent: 80,
  animation: "fade",
  animationSpeed: "normal",
  delaySeconds: 2,
  autoClose: false,
  autoCloseSeconds: 10,
  allowBackdropClose: true,
  expiresAt: "",
  isPreview: false,
  isPublished: false,
});

/* ==========================================================================
   NOTIFICATION SETTINGS
   ========================================================================== */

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
export function subscribeToSettingsEmailNotifications(onUpdate, onError) {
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

/* ==========================================================================
   PROMO POPUP SETTINGS (/settings/promoPopup -> { test, draft, live })
   ========================================================================== */

/**
 * Accepts local root-relative paths (e.g., /images/flyer.png) or http(s) URLs.
 * Empty string is allowed (represents no flyer configured).
 */
export function isValidPromoImageUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Accepts empty string (non-clickable flyer) or a valid http(s) external URL.
 */
export function isValidPromoLinkUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return true;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Returns today's local date as YYYY-MM-DD for date-only expiration comparisons.
 */
function getTodayLocalDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns true if expiresAt (YYYY-MM-DD) is strictly before today's local date.
 * A promo expiring on 2027-02-15 remains active through the end of 2027-02-15.
 */
export function isPromoExpired(expiresAt) {
  if (typeof expiresAt !== "string") return false;
  const trimmed = expiresAt.trim();
  if (!DATE_ONLY_REGEX.test(trimmed)) return false;
  return trimmed < getTodayLocalDateKey();
}

/**
 * Read-time gate used by MainSite.jsx to decide whether the live promo should fire.
 */
export function isPromoLiveActive(liveConfig) {
  if (!liveConfig) return false;
  return (
    Boolean(liveConfig.isPublished) &&
    Boolean((liveConfig.imageUrl || "").trim()) &&
    !isPromoExpired(liveConfig.expiresAt)
  );
}

/**
 * Clamps a numeric value safely into [min, max] with a fallback.
 */
function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

/**
 * Normalizes a promo popup configuration object with safe defaults and bounds.
 */
export function sanitizePromoConfig(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const imageUrl = typeof src.imageUrl === "string" ? src.imageUrl.trim() : "";
  const linkUrl = typeof src.linkUrl === "string" ? src.linkUrl.trim() : "";
  const tooltipText =
    typeof src.tooltipText === "string" ? src.tooltipText.trim() : "";
  const expiresAt =
    typeof src.expiresAt === "string" &&
    DATE_ONLY_REGEX.test(src.expiresAt.trim())
      ? src.expiresAt.trim()
      : "";
  const animation = PROMO_ANIMATIONS.includes(src.animation)
    ? src.animation
    : DEFAULT_PROMO_CONFIG.animation;
  const animationSpeed = PROMO_ANIMATION_SPEEDS.includes(src.animationSpeed)
    ? src.animationSpeed
    : DEFAULT_PROMO_CONFIG.animationSpeed;

  return {
    imageUrl,
    linkUrl,
    tooltipText,
    sizePercent: clampNumber(
      src.sizePercent,
      30,
      100,
      DEFAULT_PROMO_CONFIG.sizePercent,
    ),
    animation,
    animationSpeed,
    delaySeconds: clampNumber(
      src.delaySeconds,
      0,
      30,
      DEFAULT_PROMO_CONFIG.delaySeconds,
    ),
    autoClose: Boolean(src.autoClose),
    autoCloseSeconds: clampNumber(
      src.autoCloseSeconds,
      2,
      120,
      DEFAULT_PROMO_CONFIG.autoCloseSeconds,
    ),
    allowBackdropClose:
      src.allowBackdropClose === undefined
        ? DEFAULT_PROMO_CONFIG.allowBackdropClose
        : Boolean(src.allowBackdropClose),
    expiresAt,
    isPreview: Boolean(src.isPreview),
    isPublished: Boolean(src.isPublished),
  };
}

/**
 * Subscribes to real-time updates on /settings/promoPopup.
 * Returns normalized { test, draft, live, updatedAt, updatedBy, exists }.
 */
export function subscribeToSettingsPromoPopup(onUpdate, onError) {
  const docRef = doc(db, SETTINGS_COLLECTION, PROMO_POPUP_DOC_ID);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({
          test: { ...DEFAULT_PROMO_CONFIG },
          draft: { ...DEFAULT_PROMO_CONFIG },
          live: { ...DEFAULT_PROMO_CONFIG },
          updatedAt: null,
          updatedBy: "",
          exists: false,
        });
        return;
      }

      const data = snap.data() || {};
      onUpdate({
        test: sanitizePromoConfig(data.test),
        draft: sanitizePromoConfig(data.draft),
        live: sanitizePromoConfig(data.live),
        updatedAt: data.updatedAt || null,
        updatedBy: data.updatedBy || "",
        exists: true,
      });
    },
    (error) => {
      console.error("Failed to subscribe to promo popup settings:", error);
      if (typeof onError === "function") {
        onError(error);
      }
    },
  );
}

/**
 * Saves a single slot ('test' | 'draft' | 'live') inside /settings/promoPopup
 * using merge: true so sibling slots are never overwritten.
 */
export async function savePromoSlot(slot, config, updatedBy = "") {
  if (!VALID_PROMO_SLOTS.has(slot)) {
    throw new Error(
      `Invalid promo slot "${slot}". Expected test, draft, or live.`,
    );
  }

  const clean = sanitizePromoConfig(config);
  if (!isValidPromoImageUrl(clean.imageUrl)) {
    throw new Error(
      "Image URL must be a local path (starting with /) or a valid http(s) URL.",
    );
  }
  if (!isValidPromoLinkUrl(clean.linkUrl)) {
    throw new Error("External Link URL must be a valid http(s) URL.");
  }

  const docRef = doc(db, SETTINGS_COLLECTION, PROMO_POPUP_DOC_ID);
  await setDoc(
    docRef,
    {
      [slot]: clean,
      updatedBy: (updatedBy || "").trim(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return clean;
}

/**
 * Promotes /settings/promoPopup.draft into /settings/promoPopup.live.
 * Explicitly preserves the live isPublished flag (defaults to false) so
 * promoting a draft never publishes to visitors without explicit intent.
 */
export async function promoteDraftToLive(
  draftConfig,
  preserveIsPublished = false,
  updatedBy = "",
) {
  const cleanLive = sanitizePromoConfig({
    ...draftConfig,
    isPreview: false,
    isPublished: Boolean(preserveIsPublished),
  });

  return savePromoSlot("live", cleanLive, updatedBy);
}

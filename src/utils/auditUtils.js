/**
 * Dataset-agnostic Change Data Capture (CDC) and audit trail utilities.
 * Shared across bookings today and designed for reuse with future clients
 * and leads datasets. Kept strictly pure (no Firebase imports).
 */

/**
 * Resolves a human-readable actor name from a Firebase Auth currentUser object.
 * Falls back to formatting the email prefix (e.g., 'joanne.smith@...' -> 'Joanne Smith'),
 * and defaults safely to 'Admin'.
 */
export function resolveActiveUserName(currentUser) {
  try {
    if (!currentUser) return "Admin";

    if (currentUser.displayName) {
      return currentUser.displayName;
    }

    if (currentUser.email) {
      const emailPrefix = currentUser.email.split("@")[0];
      const formatted = emailPrefix
        .split(".")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");

      return formatted || "Admin";
    }
  } catch (authError) {
    console.warn("Unable to resolve active user name. Defaulting to 'Admin'.");
  }

  return "Admin";
}

/**
 * Compares two string values with empty-string normalization and appends
 * a standardized audit entry if they differ.
 */
export function trackStringChange(
  changes,
  label,
  nextValue,
  prevValue,
  emptyDisplay = "",
) {
  const normalizedNext = nextValue || "";
  const normalizedPrev = prevValue || "";

  if (normalizedNext !== normalizedPrev) {
    const displayValue = normalizedNext || emptyDisplay;
    changes.push(`${label} to "${displayValue}"`);
  }
}

/**
 * Compares two numeric values (coercing blanks/nulls to 0) and appends
 * a standardized audit entry if they differ.
 */
export function trackNumberChange(
  changes,
  label,
  nextValue,
  prevValue,
  { prefix = "", quote = false } = {},
) {
  const normalizedNext = Number(nextValue) || 0;
  const normalizedPrev = Number(prevValue) || 0;

  if (normalizedNext !== normalizedPrev) {
    const formatted = `${prefix}${normalizedNext}`;
    changes.push(
      quote ? `${label} to "${formatted}"` : `${label} to ${formatted}`,
    );
  }
}

/**
 * Compares two boolean values and appends a standardized audit entry if they differ.
 */
export function trackBooleanChange(
  changes,
  label,
  nextValue,
  prevValue,
  { trueLabel = "true", falseLabel = "false", quote = false } = {},
) {
  const normalizedNext = Boolean(nextValue);
  const normalizedPrev = Boolean(prevValue);

  if (normalizedNext !== normalizedPrev) {
    const displayValue = normalizedNext ? trueLabel : falseLabel;
    changes.push(
      quote ? `${label} to "${displayValue}"` : `${label} to ${displayValue}`,
    );
  }
}

/**
 * Combines automatic CDC field diffs and an optional staff-entered note
 * into the final audit log string. Returns '' when no changes or notes exist
 * (which also gates the Save button).
 */
export function formatAuditNote(changes = [], userNote = "") {
  const systemLog = changes.length > 0 ? `Updated ${changes.join(", ")}.` : "";
  const trimmedNote = (userNote || "").trim();

  if (systemLog && trimmedNote) {
    return `${systemLog} | User Note: "${trimmedNote}"`;
  }
  if (trimmedNote) {
    return `User Note: "${trimmedNote}"`;
  }
  return systemLog;
}

/**
 * Builds a standardized immutable audit-trail record compatible with
 * Firestore statusHistory arrays across any dataset.
 */
export function createAuditHistoryEntry({
  status,
  note,
  user,
  timestamp = new Date(),
}) {
  return {
    status,
    note,
    user,
    timestamp,
  };
}

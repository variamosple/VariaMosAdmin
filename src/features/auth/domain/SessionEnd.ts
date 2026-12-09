/**
 * Why the admin ended a session, as `data.reason` of the 401 of
 * GET /auth/session-info says it (EV-163, ADR-0140):
 * - "session-expired": not renewed within the lifetime of its cookie;
 * - "session-too-old": signed in more than 7 days ago;
 * - "session-ended": cut by a password change, a closed account, a second
 *   factor turned off, or "Sign out everywhere".
 */
export const SESSION_END_REASONS = [
  "session-expired",
  "session-too-old",
  "session-ended",
] as const;

export type SessionEndReason = (typeof SESSION_END_REASONS)[number];

/** The message of the sign-in page for each reason; never a server text. */
export const SESSION_END_MESSAGES: Record<SessionEndReason, string> = {
  "session-expired": "Your session has expired. Please sign in again.",
  "session-too-old":
    "For your security, a session lasts at most 7 days. Please sign in again.",
  "session-ended":
    'Your session was ended: your password was changed, your account was closed, two-step verification was turned off, or "Sign out everywhere" was used. Please sign in again.',
};

// The last reason the admin gave; the page listens to it. The session lives
// in a cookie the 401 does not clear: the reason comes back on each check
// until a new sign-in, so it never needs to outlive the page
let lastReason: SessionEndReason | null = null;
const listeners = new Set<() => void>();

const setReason = (reason: SessionEndReason | null) => {
  if (reason === lastReason) return;
  lastReason = reason;
  for (const listener of listeners) listener();
};

/**
 * Keeps what the admin said of the session: the reason of a 401, or none
 * after any other answer of the admin (an open session, or no cookie). An
 * answer that did not come from the admin says nothing: it is not noted.
 */
export const noteSessionAnswer = (reason: SessionEndReason | null) =>
  setReason(reason);

/** Forgets the reason, once the user has read it. */
export const dismissSessionEnd = () => setReason(null);

export const sessionEndReason = () => lastReason;

export const subscribeSessionEnd = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

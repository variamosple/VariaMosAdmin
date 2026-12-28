import { type PageTexts, pageText } from "@variamosple/variamos-components";
import { type ErrorCode, ErrorCodes } from "./errorCodes";

/** Shown for any server error: its detail stays in the server log. */
export const SYSTEM_ERROR_MESSAGE =
  "An error occurred. Please try again or contact the administrator.";

/** Shown when no answer came back, or only the proxy answered. */
export const UNREACHABLE_MESSAGE =
  "The server cannot be reached. Check your connection and try again.";

/**
 * A 401 on a private page. The session is being checked meanwhile: a
 * token expired during a restart of the admin is renewed, so the action
 * can be tried again; an ended session shows the session banner. The
 * server text ("Unauthorized", "Your session has expired") said neither.
 */
// cspell:disable -- texts in Spanish and French
export const SESSION_REFUSED_TEXTS: PageTexts = {
  en: "Your session could not be confirmed. Nothing you typed is lost: try again in a moment.",
  es: "No se pudo confirmar tu sesión. No se pierde nada de lo que escribiste: inténtalo de nuevo en un momento.",
  fr: "Votre session n'a pas pu être confirmée. Rien de ce que vous avez saisi n'est perdu : réessayez dans un instant.",
};
// cspell:enable

/** The message of a 401 on a private page, in the language of the page. */
export const sessionRefusedMessage = () => pageText(SESSION_REFUSED_TEXTS);

// Expected errors: the API message is meant for the user and is kept; this
// one is shown when the API sent none
const EXPECTED_ERROR_MESSAGES: Record<
  Exclude<ErrorCode, typeof ErrorCodes.SYSTEM_ERROR>,
  string
> = {
  INVALID_INPUT: "The request is not valid. Check the form and try again.",
  ENTITY_NOT_FOUND: "This item no longer exists.",
  UNAUTHORIZED_ACCESS: "Please sign in to continue.",
  FORBIDDEN: "You do not have permission to do this.",
  DUPLICATE_ENTITY: "This item already exists.",
  CONFLICT:
    "This action conflicts with the current state. Refresh and try again.",
  MFA_REQUIRED: "Enter the code from your authenticator app.",
  TOO_MANY_REQUESTS: "Too many attempts. Please wait a moment and try again.",
  UNAVAILABLE: "This feature is not available right now.",
  NOT_IMPLEMENTED: "This feature is not supported on this server.",
  PASSWORD_REUSED: "The new password must be different from the current one.",
};

// For services that answer an HTTP status instead of a code, and for the
// pages of the proxy (FRS-04)
const CODE_OF_STATUS: Record<number, keyof typeof EXPECTED_ERROR_MESSAGES> = {
  400: ErrorCodes.INVALID_INPUT,
  401: ErrorCodes.UNAUTHORIZED_ACCESS,
  403: ErrorCodes.FORBIDDEN,
  404: ErrorCodes.ENTITY_NOT_FOUND,
  409: ErrorCodes.CONFLICT,
  422: ErrorCodes.INVALID_INPUT,
  429: ErrorCodes.TOO_MANY_REQUESTS,
  501: ErrorCodes.NOT_IMPLEMENTED,
};

// A status no error code of the admin API stands for
const MESSAGE_OF_STATUS: Record<number, string> = {
  413: "What you sent is too large. Send a smaller file or a shorter text.",
};

const isExpectedCode = (
  code: number | string | undefined,
): code is keyof typeof EXPECTED_ERROR_MESSAGES =>
  typeof code === "string" && code in EXPECTED_ERROR_MESSAGES;

/**
 * The message to show for an error answered by a server (T-16): the API
 * message for an expected error, a generic one for a server error.
 */
export const errorMessageOf = (
  status: number,
  errorCode: number | string | undefined,
  apiMessage: string | undefined,
): string => {
  if (isExpectedCode(errorCode)) {
    return apiMessage || EXPECTED_ERROR_MESSAGES[errorCode];
  }
  if (status === 501) {
    return apiMessage || EXPECTED_ERROR_MESSAGES.NOT_IMPLEMENTED;
  }
  if (status >= 500 || errorCode === ErrorCodes.SYSTEM_ERROR) {
    return SYSTEM_ERROR_MESSAGE;
  }
  return (
    apiMessage ||
    MESSAGE_OF_STATUS[status] ||
    EXPECTED_ERROR_MESSAGES[CODE_OF_STATUS[status] ?? ErrorCodes.INVALID_INPUT]
  );
};

/** Why the login page was opened, passed as `/login?reason=`. */
export const LOGIN_REASON_MESSAGES = {
  "session-expired": "Your session has ended. Please sign in again.",
  "sign-in-failed": "Sign-in failed. Please try again.",
  "account-inactive": "This account is not active. Contact an administrator.",
} as const;

/**
 * The message of the login page. An old `errorMessage` link gets the
 * generic one: a text read from the address is never shown.
 */
export const loginMessageOf = (params: URLSearchParams): string | undefined => {
  const reason = params.get("reason");
  // The reasons listed above only: `in` would also find "toString"
  const known = Object.entries(LOGIN_REASON_MESSAGES).find(
    ([key]) => key === reason,
  );
  if (known) return known[1];
  if (reason || params.has("errorMessage")) {
    return LOGIN_REASON_MESSAGES["sign-in-failed"];
  }
  return undefined;
};

import { ResponseModel } from "@variamosple/variamos-components";
import axios from "axios";
import {
  errorMessageOf,
  sessionRefusedMessage,
  UNREACHABLE_MESSAGE,
} from "./errorMessages";
import { isPublicRoute } from "./routePath";

/** Error code when no response came back: network down or timeout. */
export const UNREACHABLE_ERROR_CODE = 503;

// Statuses a proxy answers when the service behind it is down
const PROXY_STATUSES = new Set([502, 503, 504]);

interface ErrorBody {
  errorCode?: number | string;
  message?: string;
}

// A body the server wrote on purpose, unlike an HTML page from the proxy
const isErrorBody = (
  data: object | string | null | undefined,
): data is ErrorBody =>
  typeof data === "object" &&
  data !== null &&
  !Array.isArray(data) &&
  ("errorCode" in data || "message" in data);

// The text of an error from FastAPI ({"detail": "..."}). Its validation
// errors are a list, not a text for the user: the status speaks for them
const detailOf = (data: object | string | null | undefined) =>
  typeof data === "object" &&
  data !== null &&
  "detail" in data &&
  typeof data.detail === "string"
    ? data.detail
    : undefined;

// No envelope of the admin API: unreachable, or the message of the status,
// as for a body with only a code; an HTML page of the proxy (413, 429) or
// the detail of FastAPI is no longer "contact the administrator" (FRS-04)
const unansweredMessage = (
  status: number | undefined,
  data: object | string | null | undefined,
) =>
  !status || PROXY_STATUSES.has(status)
    ? UNREACHABLE_MESSAGE
    : errorMessageOf(status, undefined, detailOf(data));

export const isCancelledRequest = (
  error: Error | object | null | undefined,
): boolean =>
  axios.isCancel(error) ||
  (error instanceof DOMException && error.name === "AbortError");

/**
 * The ResponseModel for a failed request. Its errorCode is always set, so a
 * failure can never be read as a success, and its message comes from the
 * message table. A 401 of a private page says that the session is being
 * confirmed and the input kept; on a sign-in page, it is about the form,
 * and the API message stays. Cancelled requests are rethrown so query
 * observers treat them as aborts rather than failures.
 */
export const toErrorResponse = <T = Record<string, never>>(
  error: Error | object | null | undefined,
  fallbackMessage: string,
): ResponseModel<T> => {
  if (isCancelledRequest(error)) {
    throw error;
  }

  if (!axios.isAxiosError(error)) {
    console.error("Unexpected error:", error);
    return new ResponseModel<T>("APP-ERROR").withError(500, fallbackMessage);
  }

  console.error("Axios error:", error.message);
  const status = error.response?.status;
  const data = error.response?.data;
  const sessionRefused = status === 401 && !isPublicRoute();

  if (status && isErrorBody(data)) {
    const response = Object.assign(new ResponseModel<T>(), data);
    if (!response.errorCode) response.errorCode = status;
    response.message = sessionRefused
      ? sessionRefusedMessage()
      : errorMessageOf(status, data.errorCode, data.message);
    return response;
  }

  return new ResponseModel<T>("BACK-ERROR").withError(
    status ?? UNREACHABLE_ERROR_CODE,
    sessionRefused ? sessionRefusedMessage() : unansweredMessage(status, data),
  );
};

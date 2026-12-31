import { QueryClient } from "@tanstack/react-query";
import type { ResponseModel } from "@variamosple/variamos-components";
import { ErrorCodes } from "@/shared/api/errorCodes";
import { isCancelledRequest } from "@/shared/api/toErrorResponse";

/** Default freshness window for cached server data. */
export const DEFAULT_STALE_TIME_MS = 30_000;
/** How long inactive cache entries stay in memory before garbage collection. */
export const DEFAULT_GC_TIME_MS = 5 * 60_000;
/** Bounded retry count for transient server or network failures. */
const MAX_TRANSIENT_RETRIES = 1;

/**
 * HTTP statuses and domain error codes that represent deterministic client,
 * authorization, or missing-resource refusals and must never be retried
 * automatically (401 is handled once by the Axios session interceptor).
 */
const NON_RETRYABLE_CODES: ReadonlySet<number | string> = new Set([
  400,
  401,
  403,
  404,
  409,
  422,
  "400",
  "401",
  "403",
  "404",
  "409",
  "422",
  ErrorCodes.INVALID_INPUT,
  ErrorCodes.UNAUTHORIZED_ACCESS,
  ErrorCodes.FORBIDDEN,
  ErrorCodes.ENTITY_NOT_FOUND,
  ErrorCodes.DUPLICATE_ENTITY,
  ErrorCodes.CONFLICT,
  ErrorCodes.NOT_IMPLEMENTED,
]);

/** Typed error raised by query functions when a repository returns an error response. */
export class ApiQueryError extends Error {
  readonly errorCode: number | string;

  constructor(message: string, errorCode: number | string) {
    super(message);
    this.name = "ApiQueryError";
    this.errorCode = errorCode;
  }
}

/**
 * Converts a repository `ResponseModel` carrying an `errorCode` into a thrown
 * `ApiQueryError` so query observers retain previous data on refetch failures
 * and apply the configured retry policy.
 */
export const unwrapQueryResponse = <T>(
  response: ResponseModel<T>,
  fallbackMessage: string,
): ResponseModel<T> => {
  if (response.errorCode) {
    throw new ApiQueryError(
      response.message || fallbackMessage,
      response.errorCode,
    );
  }
  return response;
};

/**
 * Bounded retry policy: never retries cancelled requests or deterministic
 * client/auth/not-found errors, and retries transient failures at most once.
 */
export const shouldRetryQuery = (
  failureCount: number,
  error: Error,
): boolean => {
  if (failureCount >= MAX_TRANSIENT_RETRIES) return false;
  if (isCancelledRequest(error)) return false;
  if (error instanceof ApiQueryError) {
    return !NON_RETRYABLE_CODES.has(error.errorCode);
  }
  return true;
};

/** Creates the application QueryClient with safe back-office defaults. */
export const createAppQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_STALE_TIME_MS,
        gcTime: DEFAULT_GC_TIME_MS,
        retry: shouldRetryQuery,
        refetchOnWindowFocus: false,
        refetchIntervalInBackground: false,
      },
      mutations: {
        retry: false,
      },
    },
  });

/** Creates an isolated QueryClient for unit tests: no retries, no GC timers. */
export const createTestQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Number.POSITIVE_INFINITY,
        refetchOnWindowFocus: false,
        refetchIntervalInBackground: false,
      },
      mutations: {
        retry: false,
      },
    },
  });

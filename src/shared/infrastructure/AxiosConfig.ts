import axios, { AxiosError, AxiosHeaders, type AxiosInstance } from "axios";
import { ErrorCodes } from "@/shared/api/errorCodes";
import { isPublicRoute } from "@/shared/api/routePath";
import { AppConfig } from "./AppConfig";

declare module "axios" {
  interface InternalAxiosRequestConfig {
    _sessionRetried?: boolean;
  }
}

// The session travels in the httpOnly cookie of the admin service, sent by
// withCredentials: no token is read from the browser storage
export const ADMIN_CLIENT = axios.create({
  baseURL: AppConfig.ADMIN_API_URL,
  timeout: 30000,
  withCredentials: true,
});

export const LANGUAGES_CLIENT = axios.create({
  baseURL: AppConfig.LANGUAGES_API_URL,
  timeout: 30000,
  withCredentials: true,
});

export const PROJECTS_CLIENT = axios.create({
  baseURL: AppConfig.PROJECTS_API_URL,
  timeout: 30000,
  withCredentials: true,
});

const SAFE_READ_METHODS = new Set(["GET", "HEAD"]);

export const READ_ONLY_SESSION_MESSAGE =
  "This page is read-only until your session is restored. Reload or sign in again to save changes.";

interface AxiosInterceptorHandles {
  requestId: number;
  responseId: number;
}

// The check of the session itself: its answer is read by the session
// watcher, and checking again on its 401 would loop
const isSessionCheck = (error: AxiosError) =>
  error.config?.url?.endsWith("/auth/session-info") === true;

/**
 * Guards every API client on private pages:
 * 1. Blocks mutating requests (anything other than GET/HEAD) when the session
 *    is read-only so unsaved forms or account-changed tabs cannot write under
 *    another account's cookie.
 * 2. On a 401 response, awaits `checkSession()` and retries the request once
 *    when the session was renewed; otherwise rejects with the original 401.
 */
export const setupAxiosInterceptors = (
  axiosInstance: AxiosInstance,
  checkSession: (() => Promise<boolean>) | (() => void) = () => undefined,
  isReadOnly: () => boolean = () => false,
): AxiosInterceptorHandles => {
  const requestId = axiosInstance.interceptors.request.use((config) => {
    const method = (config.method ?? "GET").toUpperCase();
    if (isReadOnly() && !SAFE_READ_METHODS.has(method)) {
      return Promise.reject(
        new AxiosError(
          READ_ONLY_SESSION_MESSAGE,
          "ERR_READ_ONLY_SESSION",
          config,
          undefined,
          {
            status: 403,
            statusText: "Forbidden",
            headers: new AxiosHeaders(),
            config,
            data: {
              errorCode: ErrorCodes.FORBIDDEN,
              message: READ_ONLY_SESSION_MESSAGE,
            },
          },
        ),
      );
    }
    return config;
  });

  const responseId = axiosInstance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config;
      if (
        error?.response?.status === 401 &&
        !isPublicRoute() &&
        !isSessionCheck(error) &&
        config &&
        !config._sessionRetried
      ) {
        config._sessionRetried = true;
        const renewed = (await checkSession()) === true;
        if (renewed) {
          return axiosInstance(config);
        }
      }

      return Promise.reject(error);
    },
  );

  return { requestId, responseId };
};

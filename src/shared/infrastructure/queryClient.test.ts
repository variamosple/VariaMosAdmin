import { ResponseModel } from "@variamosple/variamos-components";
import { CanceledError } from "axios";
import { describe, expect, it } from "vitest";
import { ErrorCodes } from "@/shared/api/errorCodes";
import {
  ApiQueryError,
  createAppQueryClient,
  createTestQueryClient,
  DEFAULT_GC_TIME_MS,
  DEFAULT_STALE_TIME_MS,
  shouldRetryQuery,
  unwrapQueryResponse,
} from "./queryClient";

describe("queryClient infrastructure", () => {
  describe("unwrapQueryResponse", () => {
    it("returns the response unchanged when errorCode is absent", () => {
      const response = new ResponseModel<string[]>("ok").withData(["a"]);
      expect(unwrapQueryResponse(response, "Fallback")).toBe(response);
    });

    it("throws ApiQueryError with the server message and errorCode", () => {
      const response = new ResponseModel<string[]>("err").withError(
        403,
        "Access denied",
      );
      let caught: Error | undefined;
      try {
        unwrapQueryResponse(response, "Fallback");
      } catch (error) {
        caught = error as Error;
      }
      expect(caught).toBeInstanceOf(ApiQueryError);
      expect((caught as ApiQueryError).errorCode).toBe(403);
      expect((caught as ApiQueryError).message).toBe("Access denied");
    });

    it("falls back to the default message when the server message is empty", () => {
      const response = new ResponseModel<string[]>("err").withError(500, "");
      expect(() => unwrapQueryResponse(response, "Fallback message")).toThrow(
        "Fallback message",
      );
    });
  });

  describe("shouldRetryQuery", () => {
    it.each([
      400,
      401,
      403,
      404,
      409,
      422,
      ErrorCodes.UNAUTHORIZED_ACCESS,
      ErrorCodes.FORBIDDEN,
      ErrorCodes.ENTITY_NOT_FOUND,
      ErrorCodes.INVALID_INPUT,
    ])("does not retry non-retryable error code %s", (code) => {
      expect(shouldRetryQuery(0, new ApiQueryError("Refused", code))).toBe(
        false,
      );
    });

    it("does not retry cancelled Axios or AbortError requests", () => {
      expect(shouldRetryQuery(0, new CanceledError("aborted"))).toBe(false);
      expect(
        shouldRetryQuery(0, new DOMException("aborted", "AbortError")),
      ).toBe(false);
    });

    it("retries transient 5xx or network errors once, then stops", () => {
      const transient = new ApiQueryError("Unavailable", 503);
      expect(shouldRetryQuery(0, transient)).toBe(true);
      expect(shouldRetryQuery(1, transient)).toBe(false);

      const network = new Error("Network failure");
      expect(shouldRetryQuery(0, network)).toBe(true);
      expect(shouldRetryQuery(1, network)).toBe(false);
    });
  });

  describe("client factories", () => {
    it("configures safe back-office defaults for the app client", () => {
      const client = createAppQueryClient();
      const defaults = client.getDefaultOptions();

      expect(defaults.queries?.staleTime).toBe(DEFAULT_STALE_TIME_MS);
      expect(defaults.queries?.gcTime).toBe(DEFAULT_GC_TIME_MS);
      expect(defaults.queries?.refetchOnWindowFocus).toBe(false);
      expect(defaults.queries?.refetchIntervalInBackground).toBe(false);
      expect(defaults.queries?.retry).toBe(shouldRetryQuery);
      expect(defaults.mutations?.retry).toBe(false);
    });

    it("disables retries and GC timers for test clients", () => {
      const client = createTestQueryClient();
      const defaults = client.getDefaultOptions();

      expect(defaults.queries?.retry).toBe(false);
      expect(defaults.queries?.gcTime).toBe(Number.POSITIVE_INFINITY);
      expect(defaults.mutations?.retry).toBe(false);
    });
  });
});

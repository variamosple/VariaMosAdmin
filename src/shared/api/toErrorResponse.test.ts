import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  CanceledError,
} from "axios";
import {
  SESSION_REFUSED_TEXTS,
  SYSTEM_ERROR_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "./errorMessages";
import { toErrorResponse, UNREACHABLE_ERROR_CODE } from "./toErrorResponse";

const failedWith = (status: number, data: object | string | null) =>
  new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
    data,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
  } as AxiosResponse);

describe("toErrorResponse", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.location.hash = "";
    document.documentElement.lang = "";
  });

  it("says on a private page that the session is being confirmed, not 'Unauthorized'", () => {
    window.location.hash = "#/roles/7";
    for (const body of [
      { errorCode: 401, message: "Unauthorized" },
      { message: "Your session has expired, please log in again." },
      null,
    ]) {
      const response = toErrorResponse(failedWith(401, body), "Fallback");
      expect(response.errorCode).toBe(401);
      expect(response.message).toBe(SESSION_REFUSED_TEXTS.en);
    }
  });

  it("speaks the language of the page for the session message", () => {
    window.location.hash = "#/users";
    document.documentElement.lang = "es-CO";
    expect(
      toErrorResponse(failedWith(401, { errorCode: 401 }), "Fallback").message,
    ).toBe(SESSION_REFUSED_TEXTS.es);
    document.documentElement.lang = "fr";
    expect(
      toErrorResponse(failedWith(401, { errorCode: 401 }), "Fallback").message,
    ).toBe(SESSION_REFUSED_TEXTS.fr);
  });

  it("keeps the message of a 401 on a sign-in page: it is about the form", () => {
    window.location.hash = "#/login";
    const response = toErrorResponse(
      failedWith(401, {
        errorCode: "UNAUTHORIZED_ACCESS",
        message: "Invalid email or password.",
      }),
      "Fallback",
    );
    expect(response.message).toBe("Invalid email or password.");
  });

  it("keeps the error body and the message of an expected error", () => {
    const response = toErrorResponse(
      failedWith(400, {
        transactionId: "createBug",
        errorCode: "INVALID_INPUT",
        message: "Bug title cannot be empty.",
      }),
      "Fallback",
    );

    expect(response).toMatchObject({
      transactionId: "createBug",
      errorCode: "INVALID_INPUT",
      message: "Bug title cannot be empty.",
    });
  });

  it("takes the HTTP status as code when the body has none", () => {
    const response = toErrorResponse(
      failedWith(404, { message: "Language not found." }),
      "Fallback",
    );

    expect(response.errorCode).toBe(404);
    expect(response.message).toBe("Language not found.");
  });

  it("shows the generic message for a server error, whatever its text", () => {
    const response = toErrorResponse(
      failedWith(500, { errorCode: 500, message: "Internal Server Error" }),
      "Fallback",
    );

    expect(response.errorCode).toBe(500);
    expect(response.message).toBe(SYSTEM_ERROR_MESSAGE);
  });

  it.each([
    [
      "an HTML page from the proxy",
      502,
      "<html>502 Bad Gateway</html>",
      UNREACHABLE_MESSAGE,
    ],
    ["a gateway timeout", 504, "", UNREACHABLE_MESSAGE],
    ["an empty body", 500, "", SYSTEM_ERROR_MESSAGE],
    [
      "a server error from FastAPI",
      500,
      { detail: "Traceback (most recent call last)" },
      SYSTEM_ERROR_MESSAGE,
    ],
    [
      "a body without code or message",
      400,
      { error: "x" },
      "The request is not valid. Check the form and try again.",
    ],
  ])(
    "answers an error with the status for %s",
    (_label, status, body, message) => {
      const response = toErrorResponse(failedWith(status, body), "Fallback");

      expect(response.errorCode).toBe(status);
      expect(response.message).toBe(message);
    },
  );

  // FRS-04: a body outside the envelope of the admin API
  it.each([
    [
      "the detail of FastAPI",
      413,
      { detail: "The model is larger than 5 MB." },
      "The model is larger than 5 MB.",
    ],
    [
      "a refusal of FastAPI",
      403,
      { detail: "Not allowed on this project." },
      "Not allowed on this project.",
    ],
    [
      "the validation list of FastAPI",
      422,
      { detail: [{ loc: ["body", "name"], msg: "Field required" }] },
      "The request is not valid. Check the form and try again.",
    ],
    [
      "an HTML page of the proxy for a large body",
      413,
      "<html>413 Request Entity Too Large</html>",
      "What you sent is too large. Send a smaller file or a shorter text.",
    ],
    [
      "an HTML page of the proxy for too many requests",
      429,
      "<html>429 Too Many Requests</html>",
      "Too many attempts. Please wait a moment and try again.",
    ],
  ])(
    "shows the message of the status for %s",
    (_label, status, body, message) => {
      const response = toErrorResponse(failedWith(status, body), "Fallback");

      expect(response.errorCode).toBe(status);
      expect(response.message).toBe(message);
    },
  );

  it.each([
    ["the network is down", "ERR_NETWORK"],
    ["the request timed out", "ECONNABORTED"],
  ])("answers an error when %s", (_label, code) => {
    const response = toErrorResponse(
      new AxiosError("Network Error", code),
      "Fallback",
    );

    // parseInt(code) used to give NaN, which pages read as a success
    expect(response.errorCode).toBe(UNREACHABLE_ERROR_CODE);
    expect(response.message).toBe(UNREACHABLE_MESSAGE);
  });

  it("answers the fallback message for an error outside the request", () => {
    const response = toErrorResponse(
      new TypeError("x is undefined"),
      "Could not load the roles.",
    );

    expect(response.errorCode).toBe(500);
    expect(response.message).toBe("Could not load the roles.");
  });

  it("rethrows cancelled Axios requests and AbortError without logging", () => {
    const canceled = new CanceledError("aborted");
    expect(() => toErrorResponse(canceled, "Fallback")).toThrow(canceled);

    const aborted = new DOMException("aborted", "AbortError");
    expect(() => toErrorResponse(aborted, "Fallback")).toThrow(aborted);

    expect(console.error).not.toHaveBeenCalled();
  });
});

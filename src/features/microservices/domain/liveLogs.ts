/**
 * A message of the live logs socket of variamos_ms_admin: a chunk of the
 * logs, the end of the stream, or why the logs cannot be shown (FEA-10).
 */
export type LogsMessage =
  | { type: "line"; text: string }
  | { type: "end" }
  | { type: "error"; code: string; message: string };

/** What the view says outside the logs, and whether reconnecting may help. */
export interface LogsNotice {
  variant: "danger" | "warning" | "secondary";
  text: string;
  canResume: boolean;
}

// A refused or expired session: reconnecting asks the same, sign in again
const SESSION_CODES = new Set(["access-denied", "session-expired"]);

/** The notice of an error the server sent. */
export const errorNotice = (code: string, message: string): LogsNotice => ({
  variant: "danger",
  text: message || "The logs cannot be shown.",
  canResume: !SESSION_CODES.has(code),
});

/** The stream ended: the container stopped, or restarted. */
export const ENDED_NOTICE: LogsNotice = {
  variant: "secondary",
  text: "The log stream ended: the container stopped or restarted.",
  canResume: true,
};

/** The socket could not be opened at all. */
export const NOT_OPENED_NOTICE: LogsNotice = {
  variant: "danger",
  text: "The logs could not be opened.",
  canResume: true,
};

/**
 * The connection closed without a message from the server: a gateway that
 * cut it, the admin that restarted, the network. The view used to keep its
 * last lines as if they were still live (FRS-16, SRV-21).
 */
export const closedNotice = (reason: string): LogsNotice => ({
  variant: "warning",
  text: reason
    ? `Connection closed (${reason}). New lines are no longer shown.`
    : "Connection closed. New lines are no longer shown.",
  canResume: true,
});

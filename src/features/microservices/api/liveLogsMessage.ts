import * as z from "zod/mini";
import type { LogsMessage } from "../domain/liveLogs";

const logsMessageSchema: z.ZodMiniType<LogsMessage> = z.discriminatedUnion(
  "type",
  [
    z.object({ type: z.literal("line"), text: z.string() }),
    z.object({ type: z.literal("end") }),
    z.object({
      type: z.literal("error"),
      code: z.string(),
      message: z.string(),
    }),
  ],
);

// What JSON.parse may give
type Json = object | string | number | boolean | null;

const jsonOf = (text: string): Json | undefined => {
  try {
    const value: Json = JSON.parse(text);
    return value;
  } catch {
    return undefined;
  }
};

/**
 * Reads a text frame of the logs socket (FEA-10). A frame that is not one
 * of its messages is shown as logs: nothing is hidden from the operator.
 */
export const parseLogsMessage = (text: string): LogsMessage => {
  const parsed = logsMessageSchema.safeParse(jsonOf(text));
  return parsed.success ? parsed.data : { type: "line", text };
};

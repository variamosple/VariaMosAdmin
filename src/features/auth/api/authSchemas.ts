import type { singInResponse } from "@variamosple/variamos-components";
import * as z from "zod/mini";
import type { PasswordPolicy } from "../domain/PasswordPolicy";
import {
  SESSION_END_REASONS,
  type SessionEndReason,
} from "../domain/SessionEnd";

// Answers of the authentication routes (EV-97 lot 6c). The session info is
// left out: a wrong schema there would sign every user out

export const signedInSchema: z.ZodMiniType<singInResponse> = z.looseObject({
  id: z.optional(z.string()),
  redirect: z.string(),
  // Given to a guest, sent back at its next sign in (EV-146)
  guestSecret: z.optional(z.string()),
});

/** The sign-in answer; `mfaRequired` when the code is still expected. */
export type SignInResult = singInResponse;

// The answer that waits for the code opens no page: its redirect is empty
const mfaRequiredSchema = z.pipe(
  z.looseObject({
    mfaRequired: z.literal(true),
    trustedDeviceDays: z.optional(z.number()),
  }),
  z.transform((answer) => ({ ...answer, redirect: "" })),
);

/** A password sign-in either opens the session or waits for the code. */
export const signInSchema: z.ZodMiniType<SignInResult> = z.union([
  signedInSchema,
  mfaRequiredSchema,
]);

export const passwordPolicySchema: z.ZodMiniType<PasswordPolicy> =
  z.looseObject({
    minLength: z.number(),
    maxLength: z.number(),
    requireUppercase: z.boolean(),
    requireLowercase: z.boolean(),
    requireNumbers: z.boolean(),
    requireSpecial: z.boolean(),
  });

// The body of the 401 that ends a session (EV-163): a reason the front does
// not know is not read
const sessionEndSchema = z.looseObject({
  data: z.looseObject({ reason: z.enum(SESSION_END_REASONS) }),
});

/** The reason in the body of a 401 of session-info, or null. */
export const sessionEndReasonOf = (
  body: object | string | null | undefined,
): SessionEndReason | null => {
  const parsed = sessionEndSchema.safeParse(body);
  return parsed.success ? parsed.data.data.reason : null;
};

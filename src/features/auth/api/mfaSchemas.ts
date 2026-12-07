import * as z from "zod/mini";
import type {
  MfaEmailCodeSent,
  MfaEnrollment,
  MfaRecoveryCodes,
  MfaStatus,
  PendingSignIn,
} from "../domain/Mfa";

// Answers of the two-factor routes of one's own account (EV-97 phase 2)

export const mfaStatusSchema: z.ZodMiniType<MfaStatus> = z.looseObject({
  available: z.boolean(),
  enabled: z.boolean(),
  recoveryCodesRemaining: z.number(),
  proof: z.optional(z.enum(["password", "email"])),
});

export const mfaEmailCodeSentSchema: z.ZodMiniType<MfaEmailCodeSent> =
  z.looseObject({ sentTo: z.string(), validForSeconds: z.number() });

export const mfaEnrollmentSchema: z.ZodMiniType<MfaEnrollment> = z.looseObject({
  otpauthUri: z.string(),
  secret: z.string(),
});

export const recoveryCodesSchema: z.ZodMiniType<MfaRecoveryCodes> =
  z.looseObject({ recoveryCodes: z.array(z.string()) });

/** The sign-in that waits for the code, as `GET /auth/sign-in/mfa` reads it. */
export const pendingSignInSchema: z.ZodMiniType<PendingSignIn> = z.looseObject({
  mfaRequired: z.literal(true),
  trustedDeviceDays: z.number(),
});

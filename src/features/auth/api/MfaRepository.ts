import {
  ResponseModel,
  type singInResponse,
} from "@variamosple/variamos-components";
import { noData, parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type {
  MfaEmailCodePurpose,
  MfaEmailCodeSent,
  MfaEnrollment,
  MfaProof,
  MfaRecoveryCodes,
  MfaStatus,
  PendingSignIn,
} from "../domain/Mfa";
import { signedInSchema } from "./authSchemas";
import {
  mfaEmailCodeSentSchema,
  mfaEnrollmentSchema,
  mfaStatusSchema,
  pendingSignInSchema,
  recoveryCodesSchema,
} from "./mfaSchemas";

const asResponse = <T>(data: Partial<ResponseModel<T>>): ResponseModel<T> =>
  Object.assign(new ResponseModel<T>(), data);

export const getMfaStatus = (
  signal?: AbortSignal,
): Promise<ResponseModel<MfaStatus>> => {
  const failure = "Could not read the two-factor authentication status.";
  return ADMIN_CLIENT.get("/auth/mfa", { signal })
    .then((response) => parseResponse(mfaStatusSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

/**
 * Mails the code an account without a password gives for this step
 * (AUTH-06).
 */
export const sendMfaEmailCode = (
  purpose: MfaEmailCodePurpose,
): Promise<ResponseModel<MfaEmailCodeSent>> => {
  const failure = "Could not send the code by email.";
  return ADMIN_CLIENT.post("/auth/mfa/email-code", { purpose })
    .then((response) =>
      parseResponse(mfaEmailCodeSentSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

/** The password, or the mailed code for an account without one. */
export const startMfaEnrollment = (
  proof: MfaProof,
): Promise<ResponseModel<MfaEnrollment>> => {
  const failure = "Could not start the two-factor authentication.";
  return ADMIN_CLIENT.post("/auth/mfa/enrollment", proof)
    .then((response) =>
      parseResponse(mfaEnrollmentSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

export const confirmMfaEnrollment = (
  code: string,
): Promise<ResponseModel<MfaRecoveryCodes>> => {
  const failure = "Could not turn on the two-factor authentication.";
  return ADMIN_CLIENT.post("/auth/mfa/enrollment/confirm", { code })
    .then((response) =>
      parseResponse(recoveryCodesSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

export const disableMfa = (
  proof: MfaProof,
  code: string,
): Promise<ResponseModel<void>> => {
  const failure = "Could not turn off the two-factor authentication.";
  return ADMIN_CLIENT.post("/auth/mfa/disable", { ...proof, code })
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

/**
 * The code after the password; opens the session when it is right. With
 * `rememberDevice`, this browser is not asked the code for a while.
 */
export const requestSignInMfa = (
  code: string,
  rememberDevice = false,
): Promise<ResponseModel<singInResponse>> =>
  ADMIN_CLIENT.post("/auth/sign-in/mfa", { code, rememberDevice })
    .then((response) =>
      parseResponse(signedInSchema, response.data, "Could not check the code."),
    )
    .catch((error) => toErrorResponse(error, "Could not check the code."));

/**
 * The sign-in that waits for the code, read from its cookie after a Google
 * sign-in, with the days a browser may skip the code (FRS-14). Without a
 * waiting sign-in, the admin answers 401 UNAUTHORIZED_ACCESS.
 */
export const getPendingSignIn = (): Promise<ResponseModel<PendingSignIn>> => {
  const failure = "Could not read the sign-in waiting for a code.";
  return ADMIN_CLIENT.get("/auth/sign-in/mfa")
    .then((response) =>
      parseResponse(pendingSignInSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

/** Asks the code again on every browser where it was skipped. */
export const forgetTrustedDevices = (): Promise<
  ResponseModel<{ removed: number }>
> =>
  ADMIN_CLIENT.delete("/auth/mfa/trusted-devices")
    .then((response) => asResponse<{ removed: number }>(response.data))
    .catch((error) =>
      toErrorResponse(error, "Could not forget your browsers."),
    );

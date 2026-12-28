import {
  ResponseModel,
  type SessionInfoResponse,
  type singInResponse,
} from "@variamosple/variamos-components";
import axios from "axios";
import { myAccountSchema } from "@/features/user-management/api/userSchemas";
import type { Credentials } from "@/features/user-management/domain/Entity/Credentials";
import type { PasswordUpdate } from "@/features/user-management/domain/Entity/PasswordUpdate";
import type { PersonalInformationUpdate } from "@/features/user-management/domain/Entity/PersonalInformationUpdate";
import type { MyAccount } from "@/features/user-management/domain/Entity/User";
import type { UserRegistration } from "@/features/user-management/domain/Entity/UserRegistration";
import { parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { resetTimeZone } from "@/shared/hooks/useTimeZone";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import { countryOfTimeZone } from "../domain/DefaultCountry";
import type { PasswordPolicy } from "../domain/PasswordPolicy";
import { noteSessionAnswer } from "../domain/SessionEnd";
import {
  passwordPolicySchema,
  type SignInResult,
  sessionEndReasonOf,
  signedInSchema,
  signInSchema,
} from "./authSchemas";

/**
 * GET /auth/session-info. Its answer also tells the sign-in page why a
 * session ended: the reason of a 401 (`data.reason`, EV-163) is kept, and
 * forgotten by any other answer of the admin. A failure without an answer
 * of the admin changes nothing.
 */
export const getSessionInfo = (): Promise<
  ResponseModel<SessionInfoResponse>
> => {
  return ADMIN_CLIENT.get("/auth/session-info", {
    headers: {
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
    },
  })
    .then((response) => {
      noteSessionAnswer(null);
      return Object.assign(new ResponseModel(), response.data);
    })
    .catch((error) => {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        noteSessionAnswer(sessionEndReasonOf(error.response.data));
      }
      return toErrorResponse<SessionInfoResponse>(
        error,
        "Error when trying to get session info, please try again later.",
      );
    });
};

export const requestLogout = (): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.post("/auth/logout")
    .then(() => {
      resetTimeZone();
      return new ResponseModel<void>();
    })
    .catch((error) =>
      toErrorResponse<void>(
        error,
        "Error when trying to logout, please try again later.",
      ),
    );
};

export type { SignInResult } from "./authSchemas";

export const requestSignIn = (
  request: Credentials,
): Promise<ResponseModel<SignInResult>> => {
  const failure = "Error when trying to sign in, please try again later.";
  // The answer that waits for the code goes back as it is: the session
  // library opens no session on it (variamos-components 0.13.0)
  return ADMIN_CLIENT.post("/auth/sign-in", request)
    .then((response) => parseResponse(signInSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

/**
 * Signs in as the guest kept by this browser, with the secret the admin
 * handed to it: both null for a new guest. Without its secret, the admin
 * gives a new guest (EV-146, SEC-14; variamos-components 0.15.0).
 */
export const requestSignInAsGuest = (
  guestId?: string | null,
  guestSecret?: string | null,
): Promise<ResponseModel<singInResponse>> => {
  const failure =
    "Error when trying to sign in as guest, please try again later.";
  return ADMIN_CLIENT.post("/auth/guest/sign-in", {
    guestId: guestId ?? null,
    guestSecret: guestSecret ?? null,
  })
    .then((response) => parseResponse(signedInSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const requestSignUp = (
  request: UserRegistration,
): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.post("/auth/sign-up", request)
    .then((response) => Object.assign(new ResponseModel(), response.data))
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to sign up, please try again later.",
      ),
    );
};

export const getMyAccount = (): Promise<ResponseModel<MyAccount>> => {
  const failure =
    "Error when trying to get account details, please try again later.";
  return ADMIN_CLIENT.get("/auth/my-account")
    .then((response) => parseResponse(myAccountSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const updatePersonalInformation = (
  personalInformation: PersonalInformationUpdate,
): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.put("/auth/my-account/information", personalInformation)
    .then((response) => Object.assign(new ResponseModel(), response.data))
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to get account details, please try again later.",
      ),
    );
};

/**
 * Gives the account the country of the browser's time zone when it has
 * none (EV-90); a country already chosen is kept by the server. Never
 * fails: the account then simply stays without a country.
 */
export const offerDefaultCountry = async (): Promise<void> => {
  const countryCode = countryOfTimeZone();
  if (!countryCode) return;
  // Short: the sign-in waits for it before leaving the page
  await ADMIN_CLIENT.put(
    "/auth/my-account/default-country",
    { countryCode },
    { timeout: 3000 },
  ).catch(() => undefined);
};

export const updateUserPassword = (
  passwordUpdate: PasswordUpdate,
): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.put("/auth/password-update", passwordUpdate)
    .then((response) => Object.assign(new ResponseModel(), response.data))
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to update password, please try again later.",
      ),
    );
};

/**
 * POST /auth/sign-out-everywhere (my-account::update, EV-163): ends every
 * session of the account, this browser's included, whose cookie the admin
 * clears. A guest is refused (403).
 */
export const requestSignOutEverywhere = (): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.post("/auth/sign-out-everywhere")
    .then(() => {
      resetTimeZone();
      return new ResponseModel<void>();
    })
    .catch((error) =>
      toErrorResponse<void>(
        error,
        "Error when trying to sign out everywhere, please try again later.",
      ),
    );
};

export const registerRedirect = (url: string): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.post("/auth/redirects", { url })
    .then((response) => Object.assign(new ResponseModel(), response.data))
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to register redirect, please try again later.",
      ),
    );
};

export const getPasswordPolicy = (): Promise<ResponseModel<PasswordPolicy>> => {
  const failure = "Could not read the password policy.";
  return ADMIN_CLIENT.get("/auth/password-policy")
    .then((response) =>
      parseResponse(passwordPolicySchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

export const requestPasswordReset = (
  email: string,
): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.post("/auth/forgot-password", { email })
    .then((response) => Object.assign(new ResponseModel(), response.data))
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to request password reset, please try again later.",
      ),
    );
};

export const verifyPasswordResetToken = (
  token: string,
): Promise<ResponseModel<void>> => {
  // The token goes in the body: it stays out of URLs and access logs
  return ADMIN_CLIENT.post("/auth/verify-token", { token })
    .then((response) => Object.assign(new ResponseModel(), response.data))
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to verify token, please try again later.",
      ),
    );
};

export const resetPassword = (
  token: string,
  passwordPlain: string,
): Promise<ResponseModel<void>> => {
  return ADMIN_CLIENT.post("/auth/reset-password", {
    token,
    password: passwordPlain,
  })
    .then((response) => Object.assign(new ResponseModel(), response.data))
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to reset password, please try again later.",
      ),
    );
};

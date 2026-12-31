import type { ResponseModel } from "@variamosple/variamos-components";
import { apiPath } from "@/shared/api/apiPath";
import { noData, parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type { User } from "../domain/Entity/User";
import type { UsersFilter } from "../domain/Entity/UsersFilter";
import { recoveryLinkSchema, userSchema, usersSchema } from "./userSchemas";

export const queryUsers = (
  filter: UsersFilter,
  signal?: AbortSignal,
): Promise<ResponseModel<User[]>> => {
  const failure = "Error when trying to query users, please try again later.";
  return ADMIN_CLIENT.get("/v1/users", { params: filter, signal })
    .then((response) => parseResponse(usersSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const queryUserById = (userId: string): Promise<ResponseModel<User>> => {
  const failure = `Error when trying to query the user with id: ${userId}, please try again later.`;
  return ADMIN_CLIENT.get(apiPath`/v1/users/${userId}`)
    .then((response) => parseResponse(userSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const disableUser = (userId: string): Promise<ResponseModel<void>> => {
  const failure = `Error when trying to disable the user with id: ${userId}, please try again later.`;
  // No data: an answer of another shape is an error (FEB-18)
  return ADMIN_CLIENT.put(apiPath`/v1/users/${userId}/disable`)
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const enableUser = (userId: string): Promise<ResponseModel<void>> => {
  const failure = `Error when trying to enable the user with id: ${userId}, please try again later.`;
  // No data: an answer of another shape is an error (FEB-18)
  return ADMIN_CLIENT.put(apiPath`/v1/users/${userId}/enable`)
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const deleteUser = (userId: string): Promise<ResponseModel<void>> => {
  const failure = `Error when trying to delete the user with id: ${userId}, please try again later.`;
  // No data: an answer of another shape is an error (FEB-18)
  return ADMIN_CLIENT.delete(apiPath`/v1/users/${userId}`)
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const generateRecoveryLink = (
  userId: string,
): Promise<ResponseModel<{ recoveryUrl: string }>> => {
  const failure =
    "Error when trying to generate recovery link, please try again later.";
  return ADMIN_CLIENT.post(apiPath`/v1/users/${userId}/recovery-link`)
    .then((response) =>
      parseResponse(recoveryLinkSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

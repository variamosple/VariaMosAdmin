import type { ResponseModel } from "@variamosple/variamos-components";
import { apiPath } from "@/shared/api/apiPath";
import { noData, parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type { Permission } from "../domain/Entity/Permission";
import type { PermissionsFilter } from "../domain/Entity/PermissionsFilter";
import { permissionSchema, permissionsSchema } from "./permissionSchemas";

export const queryPermissions = (
  filter: PermissionsFilter,
  signal?: AbortSignal,
): Promise<ResponseModel<Permission[]>> => {
  const failure =
    "Error when trying to query permissions, please try again later.";
  return ADMIN_CLIENT.get("/v1/permissions", { params: filter, signal })
    .then((response) =>
      parseResponse(permissionsSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

export const createPermission = (
  request: Permission,
): Promise<ResponseModel<Permission>> => {
  const failure =
    "Error when trying to create the permission, please try again later.";
  return ADMIN_CLIENT.post("/v1/permissions", request)
    .then((response) => parseResponse(permissionSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const deletePermission = (
  permissionId: number,
): Promise<ResponseModel<void>> => {
  const failure =
    "Error when trying to delete the permission, please try again later.";
  return ADMIN_CLIENT.delete(apiPath`/v1/permissions/${permissionId}`)
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const updatePermission = (
  request: Permission,
): Promise<ResponseModel<Permission>> => {
  const failure = `Error when trying to update the permission with id: ${request.id}, please try again later.`;
  return ADMIN_CLIENT.put(apiPath`/v1/permissions/${request.id ?? ""}`, request)
    .then((response) => parseResponse(permissionSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

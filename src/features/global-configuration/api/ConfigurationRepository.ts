import type { ResponseModel } from "@variamosple/variamos-components";
import { apiPath } from "@/shared/api/apiPath";
import { parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type {
  Configuration,
  ConfigurationValue,
} from "../domain/Entity/Configuration";
import {
  configurationSchema,
  configurationsSchema,
} from "./configurationSchemas";

export const queryConfigurations = (
  signal?: AbortSignal,
): Promise<ResponseModel<Configuration[]>> => {
  const failure =
    "Error when trying to query configurations, please try again later.";
  return ADMIN_CLIENT.get("/v1/configurations", { signal })
    .then((response) =>
      parseResponse(configurationsSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

export const updateConfiguration = (
  key: string,
  value: ConfigurationValue,
): Promise<ResponseModel<Configuration>> => {
  const failure = `Error when trying to update configuration '${key}', please try again later.`;
  return ADMIN_CLIENT.put(apiPath`/v1/configurations/${key}`, { value })
    .then((response) =>
      parseResponse(configurationSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

/** What the form sends to create a setting (EV-18 lot C.3). */
export type NewConfiguration = Pick<
  Configuration,
  "key" | "value" | "type" | "category" | "isSecret" | "description"
>;

export const createConfiguration = (
  configuration: NewConfiguration,
): Promise<ResponseModel<Configuration>> => {
  const failure = `Error when trying to create configuration '${configuration.key}', please try again later.`;
  return ADMIN_CLIENT.post("/v1/configurations", configuration)
    .then((response) =>
      parseResponse(configurationSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

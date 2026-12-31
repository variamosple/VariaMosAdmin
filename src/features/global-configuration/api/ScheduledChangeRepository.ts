import type { ResponseModel } from "@variamosple/variamos-components";
import { apiPath } from "@/shared/api/apiPath";
import { parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type { ConfigurationValue } from "../domain/Entity/Configuration";
import type { ScheduledChange } from "../domain/Entity/ScheduledChange";
import {
  scheduledChangeSchema,
  scheduledChangesSchema,
} from "./configurationSchemas";

const ROUTE = "/v1/configurations/scheduled-changes";

export const queryScheduledChanges = (
  signal?: AbortSignal,
): Promise<ResponseModel<ScheduledChange[]>> =>
  ADMIN_CLIENT.get(ROUTE, { signal })
    .then((response) =>
      parseResponse(
        scheduledChangesSchema,
        response.data,
        "The planned changes could not be loaded.",
      ),
    )
    .catch((error) =>
      toErrorResponse(error, "The planned changes could not be loaded."),
    );

export const scheduleChange = (
  key: string,
  value: ConfigurationValue,
  dueAt: string,
): Promise<ResponseModel<ScheduledChange>> =>
  ADMIN_CLIENT.post(ROUTE, { key, value, dueAt })
    .then((response) =>
      parseResponse(
        scheduledChangeSchema,
        response.data,
        "The change could not be planned.",
      ),
    )
    .catch((error) =>
      toErrorResponse(error, "The change could not be planned."),
    );

export const rescheduleChange = (
  id: number,
  value: ConfigurationValue,
  dueAt: string,
): Promise<ResponseModel<ScheduledChange>> =>
  ADMIN_CLIENT.put(apiPath`/v1/configurations/scheduled-changes/${id}`, {
    value,
    dueAt,
  })
    .then((response) =>
      parseResponse(
        scheduledChangeSchema,
        response.data,
        "The planned change could not be saved.",
      ),
    )
    .catch((error) =>
      toErrorResponse(error, "The planned change could not be saved."),
    );

export const cancelScheduledChange = (
  id: number,
): Promise<ResponseModel<ScheduledChange>> =>
  ADMIN_CLIENT.post(apiPath`/v1/configurations/scheduled-changes/${id}/cancel`)
    .then((response) =>
      parseResponse(
        scheduledChangeSchema,
        response.data,
        "The planned change could not be cancelled.",
      ),
    )
    .catch((error) =>
      toErrorResponse(error, "The planned change could not be cancelled."),
    );

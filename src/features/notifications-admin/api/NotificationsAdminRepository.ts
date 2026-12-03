import type { ResponseModel } from "@variamosple/variamos-components";
import * as z from "zod/mini";
import { noData, parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";

const recipientCountSchema = z.looseObject({ count: z.number() });

// The bounds of the admin service, those of the notification service: a
// longer text is refused there after the confirmation (FEA-13)
export const NOTIFICATION_TITLE_MAX = 1_000;
export const NOTIFICATION_BODY_MAX = 10_000;

export interface DispatchNotificationRequest {
  audience: "broadcast" | "role" | "users";
  roles?: string[];
  userIds?: string[];
  title: string;
  body: string;
  // Key of the message: sent again with it, it reaches each account once
  eventId?: string;
  // Keys of the settings the message announces (EV-115 lot A)
  announces?: string[];
}

export const dispatchNotification = (
  request: DispatchNotificationRequest,
): Promise<ResponseModel<void>> => {
  const failure =
    "Error when trying to dispatch notification, please try again later.";
  return ADMIN_CLIENT.post("/v1/admin/notifications/dispatch", request)
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

/** How many active accounts a dispatch would reach; nothing is sent. */
export const countNotificationRecipients = (
  request: Pick<DispatchNotificationRequest, "audience" | "roles" | "userIds">,
): Promise<ResponseModel<{ count: number }>> => {
  const failure =
    "Error when trying to count the recipients, please try again later.";
  return ADMIN_CLIENT.post("/v1/admin/notifications/recipients/count", request)
    .then((response) =>
      parseResponse(recipientCountSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

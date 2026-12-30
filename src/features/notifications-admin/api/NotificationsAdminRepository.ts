import type { ResponseModel } from "@variamosple/variamos-components";
import * as z from "zod/mini";
import { noData, parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type { RecipientRole, RecipientUser } from "../domain/Recipient";

const recipientCountSchema = z.looseObject({ count: z.number() });

const recipientUsersSchema: z.ZodMiniType<RecipientUser[]> = z.array(
  z.looseObject({
    id: z.string(),
    name: z.string(),
    user: z.string(),
    email: z.string(),
  }),
);

const recipientRolesSchema: z.ZodMiniType<RecipientRole[]> = z.array(
  z.looseObject({ id: z.number(), name: z.string() }),
);

// The longest search the admin takes, and the pages of the two lists: the
// roles in one page, as the list of the roles serves them (FEA-11)
export const RECIPIENT_SEARCH_MAX = 100;
export const RECIPIENT_USERS_PAGE_SIZE = 20;
const RECIPIENT_ROLES_PAGE_SIZE = 100;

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

/**
 * The active accounts whose name or user name holds `search`, their address
 * masked: what a sender may choose from, with the dispatch permission only
 * (FEA-11, ADR-0105).
 */
export const searchRecipientUsers = (
  search: string,
): Promise<ResponseModel<RecipientUser[]>> => {
  const failure = "The users could not be loaded.";
  const term = search.trim().slice(0, RECIPIENT_SEARCH_MAX);
  return ADMIN_CLIENT.get("/v1/admin/notifications/recipients/users", {
    params: {
      search: term || undefined,
      pageNumber: 1,
      pageSize: RECIPIENT_USERS_PAGE_SIZE,
    },
  })
    .then((response) =>
      parseResponse(recipientUsersSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

/** The roles a notification can be sent to, with the dispatch permission. */
export const queryRecipientRoles = (
  signal?: AbortSignal,
): Promise<ResponseModel<RecipientRole[]>> => {
  const failure = "The roles could not be loaded.";
  return ADMIN_CLIENT.get("/v1/admin/notifications/recipients/roles", {
    params: { pageNumber: 1, pageSize: RECIPIENT_ROLES_PAGE_SIZE },
    signal,
  })
    .then((response) =>
      parseResponse(recipientRolesSchema, response.data, failure),
    )
    .catch((error) => toErrorResponse(error, failure));
};

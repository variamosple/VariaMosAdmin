/** The part of a session account that tells its rights. */
interface AccountRights {
  permissions?: string[];
}

/**
 * Whether the session is a full account, not a guest: a guest has no right
 * to change its account (my-account::update), so the server refuses it the
 * actions of "My account".
 */
export const isFullAccount = (user: AccountRights | null | undefined) =>
  Boolean(user?.permissions?.includes("my-account::update"));

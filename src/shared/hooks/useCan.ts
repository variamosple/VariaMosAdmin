import { useSession } from "@variamosple/variamos-components";
import { useCallback } from "react";

/**
 * Whether the signed-in account holds at least one of the permissions, as
 * the server and ProtectedRoute decide. The screens hide an action the
 * server would refuse, instead of offering a request that ends in a 403
 * (FEB-04).
 */
export const useCan = () => {
  const permissions = useSession()?.user?.permissions;
  return useCallback(
    (...wanted: string[]) =>
      wanted.some((permission) => permissions?.includes(permission) ?? false),
    [permissions],
  );
};

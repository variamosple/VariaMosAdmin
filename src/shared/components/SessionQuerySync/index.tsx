import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@variamosple/variamos-components";
import { type FC, useEffect, useRef } from "react";

/**
 * Clears the client query cache whenever the active authenticated user changes
 * (sign-out, silent session expiry, or switching to another account) so cached
 * data from one session can never leak into another.
 */
export const SessionQuerySync: FC = () => {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  const previousUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (
      previousUserIdRef.current !== undefined &&
      previousUserIdRef.current !== userId
    ) {
      void queryClient.cancelQueries();
      queryClient.clear();
    }
    previousUserIdRef.current = userId;
  }, [userId, queryClient]);

  return null;
};

import { useRouter, useSession } from "@variamosple/variamos-components";
import { useEffect, useRef } from "react";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { isFullAccount } from "../domain/AccountKind";

/**
 * Sends a full account that arrives already signed in to the home page
 * (FRS-02, FRS-03). Decided once, on the first known state of the session:
 * a sign-in made on the page afterwards leaves by the page alone, which may
 * go to the page asked for. A guest stays, to sign in with an account.
 */
export const useLeaveWhenSignedIn = (enabled = true) => {
  const { user, isLoading, isServerUnreachable } = useSession();
  const { navigate } = useRouter();
  const isDecidedRef = useRef(false);

  useEffect(() => {
    // Not known yet: the first check is running, or the admin is not answering
    if (isDecidedRef.current || isLoading || isServerUnreachable) return;
    isDecidedRef.current = true;
    if (enabled && isFullAccount(user)) navigate(AppConfig.HOME_PAGE);
  }, [enabled, user, isLoading, isServerUnreachable, navigate]);
};

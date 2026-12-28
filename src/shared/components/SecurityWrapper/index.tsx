import { useSession } from "@variamosple/variamos-components";
import { type FC, useEffect, useRef } from "react";
import {
  ADMIN_CLIENT,
  LANGUAGES_CLIENT,
  PROJECTS_CLIENT,
  setupAxiosInterceptors,
} from "@/shared/infrastructure/AxiosConfig";

export interface SecurityWrapperProps {
  children?: React.ReactNode;
}

/**
 * Installs read-only mutation blocking and 401 session-check retry interceptors
 * across all API clients used on private pages.
 */
export const SecurityWrapper: FC<SecurityWrapperProps> = ({ children }) => {
  const { checkSession, isReadOnly } = useSession();
  const isReadOnlyRef = useRef(isReadOnly);
  isReadOnlyRef.current = isReadOnly;

  useEffect(() => {
    const readOnlyNow = () => isReadOnlyRef.current;
    const watched = [ADMIN_CLIENT, PROJECTS_CLIENT, LANGUAGES_CLIENT].map(
      (client) =>
        [
          client,
          setupAxiosInterceptors(client, checkSession, readOnlyNow),
        ] as const,
    );

    return () => {
      for (const [client, { requestId, responseId }] of watched) {
        client.interceptors.request.eject(requestId);
        client.interceptors.response.eject(responseId);
      }
    };
  }, [checkSession]);

  return <>{children}</>;
};

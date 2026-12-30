import { useQuery } from "@tanstack/react-query";
import { useRouter, useSession } from "@variamosple/variamos-components";
import { type FC, useState } from "react";
import { Alert, Button, Container } from "react-bootstrap";
import { useLocation } from "react-router-dom";
import { queryKeys } from "@/shared/api/queryKeys";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";
import { getMfaStatus } from "../../api/MfaRepository";

/** How long a closed invitation stays hidden. */
export const INVITATION_PAUSE_MS = 7 * 24 * 60 * 60 * 1000;

/** Freshness window for MFA status checks across route changes. */
const MFA_BANNER_STALE_TIME_MS = 5 * 60_000;

const storageKey = (userId: string) => `mfaInvitationClosedAt:${userId}`;

/**
 * Accounts that manage others: any users, roles or permissions right, or
 * changing the configuration.
 */
export const managesOthers = (permissions: readonly string[] = []) =>
  permissions.some(
    (permission) =>
      permission.startsWith("users::") ||
      permission.startsWith("roles::") ||
      permission.startsWith("permissions::") ||
      permission === "configurations::update",
  );

// The browser may refuse its storage: the invitation then shows each time
const closedRecently = (userId: string, now: number) => {
  try {
    const closedAt = Number(localStorage.getItem(storageKey(userId)));
    return closedAt > 0 && now - closedAt < INVITATION_PAUSE_MS;
  } catch {
    return false;
  }
};

const rememberClosed = (userId: string, now: number) => {
  try {
    localStorage.setItem(storageKey(userId), String(now));
  } catch {
    // Shown again at the next page load
  }
};

/**
 * Invites accounts that manage others to turn on two-factor authentication.
 * It never blocks anything: two-factor authentication stays optional.
 * MFA status is cached for 5 minutes across route changes and invalidated
 * whenever two-factor authentication is updated on the My Account screen.
 */
export const MfaInvitationBanner: FC = () => {
  const { user } = useSession();
  const { navigate } = useRouter();
  const { pathname } = useLocation();
  const [dismissedForUser, setDismissedForUser] = useState<string | null>(null);

  const userId = user?.id;
  const invited = Boolean(userId) && managesOthers(user?.permissions);
  const dismissed =
    userId !== undefined &&
    (dismissedForUser === userId || closedRecently(userId, Date.now()));
  const shouldCheck =
    invited && Boolean(userId) && pathname !== "/my-account" && !dismissed;

  const { data: mfaStatus } = useQuery({
    queryKey: queryKeys.mfa.status(userId),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await getMfaStatus(signal),
        "Could not read the two-factor authentication status.",
      );
      return response.data;
    },
    enabled: shouldCheck,
    staleTime: MFA_BANNER_STALE_TIME_MS,
  });

  const show =
    shouldCheck && mfaStatus?.available === true && !mfaStatus.enabled;

  if (!show || !userId) return null;

  const close = () => {
    rememberClosed(userId, Date.now());
    setDismissedForUser(userId);
  };

  return (
    <Container fluid="sm" className="mt-2">
      <Alert
        variant="info"
        dismissible
        onClose={close}
        className="d-flex flex-wrap align-items-center gap-2 mb-0"
      >
        <span className="me-auto">
          <strong>Protect your account:</strong> turn on two-factor
          authentication. You manage other accounts, so a stolen password should
          not be enough to sign in as you.
        </span>
        <Button size="sm" onClick={() => navigate("/my-account")}>
          Turn it on
        </Button>
      </Alert>
    </Container>
  );
};

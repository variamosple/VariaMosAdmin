import type { FC } from "react";
import { Badge } from "react-bootstrap";
import { StoredValueFlag } from "@/shared/components/StoredValueFlag";
import { statusLabel } from "../../domain/BugStatus";

const VARIANTS: Record<string, { bg: string; text?: "dark" | "white" }> = {
  pending: { bg: "light", text: "dark" },
  open: { bg: "success" },
  in_progress: { bg: "primary" },
  resolved: { bg: "info", text: "dark" },
  closed: { bg: "secondary" },
  rejected: { bg: "danger" },
  purged: { bg: "dark" },
};

interface BugStatusBadgeProps {
  status?: string;
  /** False when the server flags the stored status as outside the list. */
  statusValid?: boolean;
}

export const BugStatusBadge: FC<BugStatusBadgeProps> = ({
  status,
  statusValid,
}) => {
  const variant = (status && VARIANTS[status]) || {
    bg: "light",
    text: "dark" as const,
  };
  return (
    <>
      <Badge bg={variant.bg} text={variant.text}>
        {statusLabel(status)}
      </Badge>
      {statusValid === false && <StoredValueFlag kind="bugStatus" />}
    </>
  );
};

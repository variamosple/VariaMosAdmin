import type { FC } from "react";
import { Badge } from "react-bootstrap";

// The server reads what is stored and never fails a list for one row: a
// value stored outside today's rule comes back as it is, flagged (EV-29 for
// the addresses, ADR-0151 for the role names, the bug statuses after it)
const FLAGS = {
  address: {
    label: "Address not well formed",
    explanation: "This stored address would be refused today",
  },
  roleName: {
    label: "Name outside the rule",
    explanation:
      "This stored name would be refused today: rename the role to fix it",
  },
  bugStatus: {
    label: "Status outside the list",
    explanation:
      "This stored status is not one the tracker knows: a bug moderator can set it to a status of the list",
  },
} as const;

type StoredValueKind = keyof typeof FLAGS;

/**
 * Says that a stored value breaks today's rule. The words are on the badge,
 * read by screen readers, never only its color; the title explains them.
 * A real space keeps them apart from the value in an accessible name
 * ("Role: Student_x Name outside the rule"), which a margin does not.
 */
export const StoredValueFlag: FC<{ kind: StoredValueKind }> = ({ kind }) => (
  <>
    {" "}
    <Badge
      bg="warning"
      text="dark"
      className="ms-1"
      title={FLAGS[kind].explanation}
    >
      {FLAGS[kind].label}
    </Badge>
  </>
);

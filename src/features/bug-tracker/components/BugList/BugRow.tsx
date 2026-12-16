import type { FC } from "react";
import { Badge, Button } from "react-bootstrap";
import { Eye } from "react-bootstrap-icons";
import { DateTime } from "@/shared/components/DateTime";
import { attachmentUrl } from "../../api/attachmentUrl";
import type { Bug } from "../../domain/Bug";
import { componentLabel } from "../../domain/BugComponent";
import { BugPriorityBadge } from "../BugPriorityBadge";
import { BugStatusBadge } from "../BugStatusBadge";
import { ReporterAddress } from "../ReporterAddress";

interface BugRowProps {
  bug: Bug;
  onViewDetails: (bug: Bug) => void;
  activeTab?: "github" | "local" | "trash";
  // An action without a handler has no button: the page leaves them out
  // when the operator lacks the permission
  onReject?: (id: string) => void;
  onRestore?: (id: string) => void;
  onApprove?: (bug: Bug) => void;
}

// The GitHub issue of the bug, or the start of its id when it has none
const BugReference: FC<{ bug: Bug }> = ({ bug }) => {
  const githubUrl =
    bug.githubRepo && bug.gitIssueNumber
      ? `https://github.com/${bug.githubRepo}/issues/${bug.gitIssueNumber}`
      : undefined;
  return githubUrl ? (
    <a
      href={githubUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="text-decoration-none font-monospace"
    >
      #{bug.gitIssueNumber}
    </a>
  ) : (
    <span className="text-muted font-monospace">
      {bug.id ? `#${bug.id.slice(0, 8)}...` : "N/A"}
    </span>
  );
};

// Who reported the bug: an address only when the server sends it
const Reporter: FC<{ bug: Bug }> = ({ bug }) => {
  if (bug.githubCreator) return `@${bug.githubCreator}`;
  if (bug.createdBy?.name) return bug.createdBy.name;
  if (bug.reporterEmail) {
    return (
      <ReporterAddress
        address={bug.reporterEmail}
        valid={bug.reporterEmailValid}
      />
    );
  }
  return "Guest";
};

// What the operator may do with the bug in the tab shown
type BugRowActionsProps = Omit<BugRowProps, "activeTab"> & {
  activeTab: NonNullable<BugRowProps["activeTab"]>;
};

const BugRowActions: FC<BugRowActionsProps> = ({
  bug,
  onViewDetails,
  activeTab,
  onReject,
  onRestore,
  onApprove,
}) => (
  <div className="d-flex justify-content-center gap-2">
    <Button
      variant="outline-primary"
      size="sm"
      onClick={() => onViewDetails(bug)}
      title="View details"
      style={{ minWidth: "85px" }}
    >
      <Eye size={16} className="me-1" /> Details
    </Button>

    {activeTab === "local" && onApprove && (
      <Button
        variant="success"
        size="sm"
        onClick={() => onApprove?.(bug)}
        title="Approve"
        style={{ minWidth: "80px" }}
      >
        Approve
      </Button>
    )}
    {activeTab === "local" && onReject && (
      <Button
        variant="danger"
        size="sm"
        onClick={() => bug.id && onReject?.(bug.id)}
        title="Reject"
        style={{ minWidth: "80px" }}
      >
        Reject
      </Button>
    )}

    {activeTab === "trash" && onRestore && (
      <Button
        variant="warning"
        size="sm"
        onClick={() => bug.id && onRestore?.(bug.id)}
        title="Restore"
        style={{ minWidth: "80px" }}
      >
        Restore
      </Button>
    )}
  </div>
);

export const BugRowComponent: FC<BugRowProps> = ({
  bug,
  onViewDetails,
  activeTab = "github",
  onReject,
  onRestore,
  onApprove,
}) => {
  const firstAttachment = bug.attachments?.[0];

  return (
    <tr key={bug.id}>
      <td className="align-middle">
        <BugReference bug={bug} />
      </td>

      <td
        className="align-middle fw-bold text-dark"
        style={{ minWidth: "150px" }}
      >
        {bug.title}
      </td>

      <td
        className="align-middle text-muted small"
        title={bug.description}
        style={{
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          maxWidth: "200px",
        }}
      >
        {bug.description}
      </td>

      <td className="align-middle small">
        <Badge bg="dark" className="text-light">
          {bug.githubRepo || "Local"}
        </Badge>
      </td>

      <td className="align-middle">
        <BugPriorityBadge priority={bug.priority} />
      </td>

      <td className="align-middle small">{componentLabel(bug.component)}</td>

      <td className="align-middle">
        <BugStatusBadge status={bug.status} statusValid={bug.statusValid} />
      </td>

      <td className="align-middle small">
        <div>
          <Reporter bug={bug} />
        </div>
        <div className="text-muted" style={{ fontSize: "0.75rem" }}>
          <DateTime value={bug.createdAt} dateOnly />
        </div>
      </td>

      {activeTab === "github" && (
        <td className="align-middle small">
          {bug.assignedAdmins && bug.assignedAdmins.length > 0 ? (
            bug.assignedAdmins.map((user) => user.name).join(", ")
          ) : (
            <span className="text-muted">Unassigned</span>
          )}
        </td>
      )}

      {activeTab !== "github" && (
        <td className="align-middle">
          {firstAttachment ? (
            <a
              href={attachmentUrl(firstAttachment.filePath)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Attachment
            </a>
          ) : (
            <span className="text-muted">No attachment</span>
          )}
        </td>
      )}

      <td className="align-middle text-center">
        <BugRowActions
          bug={bug}
          onViewDetails={onViewDetails}
          activeTab={activeTab}
          onReject={onReject}
          onRestore={onRestore}
          onApprove={onApprove}
        />
      </td>
    </tr>
  );
};

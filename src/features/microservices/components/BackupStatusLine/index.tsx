import type { FC } from "react";
import { getBackupStatus } from "../../api/MicroServiceRepository";
import { backupSummaryOf } from "../../domain/backupStatus";
import { notReadAgainSince, useLastReading } from "../../hooks/useLastReading";

/**
 * The state of the nightly database backup, under the page title (EV-86).
 * Loaded again with the list; a failed reading keeps the last state, said
 * as not read again (FEA-15).
 */
export const BackupStatusLine: FC<{ refreshedAt: Date }> = ({
  refreshedAt,
}) => {
  const { reading, failed } = useLastReading(getBackupStatus, refreshedAt);

  if (!reading) {
    return failed ? (
      <p className="small mb-3 text-muted">The backup status cannot be read.</p>
    ) : null;
  }
  const summary = backupSummaryOf(reading.data, reading.readAt);
  if (!summary) return null;
  return (
    <p
      className={`small mb-3 ${summary.ok ? "text-muted" : "text-danger fw-semibold"}`}
      role={summary.ok ? undefined : "alert"}
    >
      {summary.text}
      {failed ? (
        <span className="d-block text-muted fw-normal">
          {notReadAgainSince(reading.readAt)}
        </span>
      ) : null}
    </p>
  );
};

import { type FC, useId } from "react";
import { getBackgroundTasks } from "../../api/MicroServiceRepository";
import { backgroundTaskLinesOf } from "../../domain/backgroundTasks";
import { notReadAgainSince, useLastReading } from "../../hooks/useLastReading";

/**
 * The background tasks of the admin and their last runs, under the backup
 * line (ADM-N34). Loaded again with the list; a failed reading keeps the
 * last runs, said as not read again (FEA-15).
 */
export const BackgroundTasksBlock: FC<{ refreshedAt: Date }> = ({
  refreshedAt,
}) => {
  const { reading, failed } = useLastReading(getBackgroundTasks, refreshedAt);
  const titleId = useId();

  if (!reading) {
    return failed ? (
      <p className="small mb-3 text-muted">
        The background tasks cannot be read.
      </p>
    ) : null;
  }
  const lines = backgroundTaskLinesOf(reading.data, reading.readAt);
  if (lines.length === 0) return null;
  const isFailing = lines.some((line) => line.failing);
  return (
    <section aria-labelledby={titleId} className="small mb-3">
      <h2 id={titleId} className="h6 mb-1">
        Background tasks
      </h2>
      {/* The alert is inside: on the section, it would replace its region */}
      <div role={isFailing ? "alert" : undefined}>
        <ul className="list-unstyled mb-0">
          {lines.map((line) => (
            <li
              key={line.name}
              className={
                line.failing ? "text-danger fw-semibold" : "text-muted"
              }
            >
              {line.text}
            </li>
          ))}
        </ul>
      </div>
      {failed ? (
        <p className="text-muted mb-0">{notReadAgainSince(reading.readAt)}</p>
      ) : null}
    </section>
  );
};

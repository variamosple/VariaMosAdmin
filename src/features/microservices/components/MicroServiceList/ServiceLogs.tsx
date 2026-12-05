import "@patternfly/react-core/dist/styles/base-no-reset.css";
import { LogViewer } from "@patternfly/react-log-viewer";
import type { FC } from "react";
import { Alert, Button, Spinner } from "react-bootstrap";
import type { LogsNotice } from "../../domain/liveLogs";
import type { LogsPhase } from "../../hooks/useServiceLogs";

interface ServiceLogsProps {
  logs: string;
  phase: LogsPhase;
  notice: LogsNotice | null;
  onResume: () => void;
}

// An error, the end of the stream or a closed connection, said outside the
// logs, with a way to reconnect when it may help (FEA-10)
const LogsNoticeLine: FC<{ notice: LogsNotice; onResume: () => void }> = ({
  notice,
  onResume,
}) => (
  <Alert
    variant={notice.variant}
    className="d-flex align-items-center justify-content-between gap-2 py-2 mb-2"
  >
    <span role="status">{notice.text}</span>
    {notice.canResume ? (
      <Button size="sm" variant="outline-dark" onClick={onResume}>
        Resume
      </Button>
    ) : null}
  </Alert>
);

const LogsBody: FC<{ logs: string; phase: LogsPhase }> = ({ logs, phase }) => {
  if (logs.length > 0) {
    return (
      <LogViewer hasLineNumbers={true} height={300} data={logs} theme="dark" />
    );
  }
  return (
    <div className="text-light small">
      {phase === "closed" ? "No logs received." : "No logs yet."}
    </div>
  );
};

/** The logs under the row: a spinner until the first message comes. */
export const ServiceLogs: FC<ServiceLogsProps> = ({
  logs,
  phase,
  notice,
  onResume,
}) => (
  <tr>
    <td colSpan={9} className="p-0">
      <div className="p-2 bg-dark">
        {notice ? <LogsNoticeLine notice={notice} onResume={onResume} /> : null}
        {phase === "connecting" && !notice ? (
          <div className="w-100 text-center my-3">
            <Spinner animation="border" variant="primary" role="status">
              <span className="visually-hidden">Opening the logs</span>
            </Spinner>
          </div>
        ) : (
          <LogsBody logs={logs} phase={phase} />
        )}
      </div>
    </td>
  </tr>
);

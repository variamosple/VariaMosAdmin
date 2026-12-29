import {
  type FC,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, Button, Form, Spinner } from "react-bootstrap";
import type { LogsNotice } from "../../domain/liveLogs";
import type { LogsPhase } from "../../hooks/useServiceLogs";

interface ServiceLogsProps {
  logs: string;
  phase: LogsPhase;
  notice: LogsNotice | null;
  onResume: () => void;
}

const VIEWPORT_HEIGHT = 300;
const ROW_HEIGHT = 20;
const OVERSCAN_ROWS = 15;
const FOLLOW_THRESHOLD_PX = 24;
const COPY_FEEDBACK_MS = 2000;

const splitLogLines = (raw: string): string[] => {
  if (raw.length === 0) return [];
  const parts = raw.split("\n");
  if (parts.at(-1) === "") parts.pop();
  return parts;
};

const highlightMatches = (
  line: string,
  needleLower: string,
  isActiveLine: boolean,
): ReactNode => {
  if (!needleLower) return line || " ";
  const lineLower = line.toLowerCase();
  const segments: ReactNode[] = [];
  let cursor = 0;
  let found = lineLower.indexOf(needleLower, cursor);
  while (found !== -1) {
    if (found > cursor) segments.push(line.slice(cursor, found));
    const end = found + needleLower.length;
    segments.push(
      <mark
        key={found}
        style={{
          backgroundColor: isActiveLine ? "#f2cc60" : "#388bfd",
          color: isActiveLine ? "#161b22" : "#ffffff",
          padding: 0,
          borderRadius: "2px",
        }}
      >
        {line.slice(found, end)}
      </mark>,
    );
    cursor = end;
    found = lineLower.indexOf(needleLower, cursor);
  }
  if (cursor === 0) return line || " ";
  if (cursor < line.length) segments.push(line.slice(cursor));
  return segments;
};

// An error, the end of the stream or a closed connection, shown outside the
// logs, with a way to reconnect when it may help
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

interface LogToolbarProps {
  query: string;
  hasQuery: boolean;
  matchCount: number;
  activeMatchIdx: number;
  follow: boolean;
  copied: boolean;
  onQueryChange: (value: string) => void;
  onStepMatch: (delta: number) => void;
  onToggleFollow: () => void;
  onCopy: () => void;
}

const LogToolbar: FC<LogToolbarProps> = ({
  query,
  hasQuery,
  matchCount,
  activeMatchIdx,
  follow,
  copied,
  onQueryChange,
  onStepMatch,
  onToggleFollow,
  onCopy,
}) => (
  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom border-secondary">
    <div className="d-flex flex-wrap align-items-center gap-2">
      <Form.Control
        type="search"
        size="sm"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Search logs..."
        aria-label="Search logs"
        style={{
          width: "14rem",
          backgroundColor: "#0d1117",
          color: "#e6edf3",
          borderColor: "#30363d",
        }}
      />
      {hasQuery ? (
        <div className="d-flex align-items-center gap-1">
          <span
            className="small"
            aria-live="polite"
            style={{ color: "#c9d1d9", minWidth: "4.5rem" }}
          >
            {matchCount === 0
              ? "0 matches"
              : `${activeMatchIdx + 1} / ${matchCount}`}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline-light"
            onClick={() => onStepMatch(-1)}
            disabled={matchCount === 0}
            aria-label="Previous match"
          >
            Prev
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline-light"
            onClick={() => onStepMatch(1)}
            disabled={matchCount === 0}
            aria-label="Next match"
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>

    <div className="d-flex align-items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={follow ? "primary" : "outline-light"}
        aria-pressed={follow}
        onClick={onToggleFollow}
      >
        {follow ? "Pause" : "Follow"}
      </Button>
      <Button type="button" size="sm" variant="outline-light" onClick={onCopy}>
        {copied ? "Copied" : "Copy"}
      </Button>
      <span className="visually-hidden" aria-live="polite">
        {copied ? "Logs copied to clipboard" : ""}
      </span>
    </div>
  </div>
);

interface LogViewportProps {
  viewportRef: RefObject<HTMLDivElement | null>;
  lines: string[];
  scrollTop: number;
  needleLower: string;
  activeLineIndex: number;
  onScroll: () => void;
}

const LogViewport: FC<LogViewportProps> = ({
  viewportRef,
  lines,
  scrollTop,
  needleLower,
  activeLineIndex,
  onScroll,
}) => {
  const totalHeight = lines.length * ROW_HEIGHT;
  const startIndex = Math.max(
    0,
    Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN_ROWS,
  );
  const endIndex = Math.min(
    lines.length,
    Math.ceil((scrollTop + VIEWPORT_HEIGHT) / ROW_HEIGHT) + OVERSCAN_ROWS,
  );
  const visibleLines = lines.slice(startIndex, endIndex);
  const lineNumberWidth = `${Math.max(3, String(lines.length).length)}ch`;

  return (
    <div
      ref={viewportRef}
      data-testid="log-viewer"
      role="log"
      aria-label="Service logs"
      onScroll={onScroll}
      className="font-monospace small pt-1"
      style={{
        height: `${VIEWPORT_HEIGHT}px`,
        overflowY: "auto",
        overflowX: "auto",
        position: "relative",
      }}
    >
      <div style={{ height: `${totalHeight}px`, position: "relative" }}>
        <div
          style={{
            transform: `translateY(${startIndex * ROW_HEIGHT}px)`,
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
          }}
        >
          {visibleLines.map((line, offset) => {
            const index = startIndex + offset;
            const isActive = index === activeLineIndex;
            return (
              <div
                key={index}
                style={{
                  height: `${ROW_HEIGHT}px`,
                  lineHeight: `${ROW_HEIGHT}px`,
                  whiteSpace: "pre",
                  display: "flex",
                  backgroundColor: isActive
                    ? "rgba(242, 204, 96, 0.16)"
                    : "transparent",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: lineNumberWidth,
                    minWidth: lineNumberWidth,
                    textAlign: "right",
                    paddingRight: "0.75rem",
                    color: "#8b949e",
                    userSelect: "none",
                    flexShrink: 0,
                  }}
                >
                  {index + 1}
                </span>
                <span>{highlightMatches(line, needleLower, isActive)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const useCopyLogs = (logs: string) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = useCallback(() => {
    if (!navigator.clipboard?.writeText) return;
    void navigator.clipboard.writeText(logs).then(() => {
      setCopied(true);
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
    });
  }, [logs]);

  return { copied, copy };
};

const VirtualLogViewer: FC<{ logs: string }> = ({ logs }) => {
  const lines = useMemo(() => splitLogLines(logs), [logs]);
  const [query, setQuery] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [follow, setFollow] = useState(true);
  const [scrollTop, setScrollTop] = useState(0);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const { copied, copy } = useCopyLogs(logs);

  const needleLower = query.trim().toLowerCase();
  const matchingLines = useMemo(() => {
    if (!needleLower) return [];
    const indices: number[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i]?.toLowerCase().includes(needleLower)) indices.push(i);
    }
    return indices;
  }, [lines, needleLower]);

  const boundedMatchIdx =
    matchingLines.length === 0
      ? 0
      : Math.min(activeMatchIdx, matchingLines.length - 1);
  const activeLineIndex = matchingLines[boundedMatchIdx] ?? -1;

  const scrollToLine = useCallback((lineIndex: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const targetTop = Math.max(
      0,
      lineIndex * ROW_HEIGHT - Math.floor(VIEWPORT_HEIGHT / 2) + ROW_HEIGHT / 2,
    );
    el.scrollTop = targetTop;
    setScrollTop(targetTop);
  }, []);

  useEffect(() => {
    if (!follow || !viewportRef.current) return;
    const maxTop = Math.max(0, lines.length * ROW_HEIGHT - VIEWPORT_HEIGHT);
    viewportRef.current.scrollTop = maxTop;
    setScrollTop(maxTop);
  }, [follow, lines.length]);

  const handleScroll = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    setScrollTop(el.scrollTop);
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
    const atBottom = maxTop - el.scrollTop <= FOLLOW_THRESHOLD_PX;
    setFollow((current) => (current === atBottom ? current : atBottom));
  }, []);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setActiveMatchIdx(0);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return;
    const firstMatch = lines.findIndex((line) =>
      line.toLowerCase().includes(trimmed),
    );
    if (firstMatch !== -1) {
      setFollow(false);
      scrollToLine(firstMatch);
    }
  };

  const handleStepMatch = (delta: number) => {
    if (matchingLines.length === 0) return;
    const nextIdx =
      (boundedMatchIdx + delta + matchingLines.length) % matchingLines.length;
    setActiveMatchIdx(nextIdx);
    setFollow(false);
    const targetLine = matchingLines[nextIdx];
    if (targetLine !== undefined) scrollToLine(targetLine);
  };

  return (
    <div style={{ backgroundColor: "#161b22", color: "#e6edf3" }}>
      <LogToolbar
        query={query}
        hasQuery={Boolean(needleLower)}
        matchCount={matchingLines.length}
        activeMatchIdx={boundedMatchIdx}
        follow={follow}
        copied={copied}
        onQueryChange={handleQueryChange}
        onStepMatch={handleStepMatch}
        onToggleFollow={() => setFollow((current) => !current)}
        onCopy={copy}
      />
      <LogViewport
        viewportRef={viewportRef}
        lines={lines}
        scrollTop={scrollTop}
        needleLower={needleLower}
        activeLineIndex={activeLineIndex}
        onScroll={handleScroll}
      />
    </div>
  );
};

const LogsBody: FC<{ logs: string; phase: LogsPhase }> = ({ logs, phase }) => {
  if (logs.length > 0) return <VirtualLogViewer logs={logs} />;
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
      <div className="p-2" style={{ backgroundColor: "#161b22" }}>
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

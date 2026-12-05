import { useCallback, useEffect, useState } from "react";
import { useLineBuffer } from "@/shared/hooks/useLineBuffer";
import { useSocket } from "@/shared/hooks/useSocket";
import { parseLogsMessage } from "../api/liveLogsMessage";
import { watchMicroserviceLogs } from "../api/MicroServiceRepository";
import {
  closedNotice,
  ENDED_NOTICE,
  errorNotice,
  type LogsNotice,
  NOT_OPENED_NOTICE,
} from "../domain/liveLogs";

// Characters kept in the view, about 400 lines of 100 characters
const LOGS_BUFFER_SIZE = 40_960;

/** Waiting for the first message, receiving, or no longer connected. */
export type LogsPhase = "connecting" | "streaming" | "closed";

/**
 * The live logs of a service while they are shown. One socket at a time:
 * hiding the logs closes it, showing them again starts from an empty view,
 * as the server sends the last lines again (FRS-16, FEA-14). What is not a
 * line (an error, the end, a closed connection) is a notice, outside the
 * logs (FEA-10); `resume` opens a new connection.
 */
export const useServiceLogs = (microserviceId: string, show: boolean) => {
  const {
    buffer: logs,
    addToBuffer,
    clearBuffer,
  } = useLineBuffer(LOGS_BUFFER_SIZE);
  const { connect, disconnect } = useSocket(watchMicroserviceLogs);
  const [phase, setPhase] = useState<LogsPhase>("connecting");
  const [notice, setNotice] = useState<LogsNotice | null>(null);

  // Opens a socket, which closes the previous one, from an empty view
  const open = useCallback(() => {
    clearBuffer();
    setNotice(null);
    setPhase("connecting");
    const socket = connect();
    if (!socket) {
      setPhase("closed");
      setNotice(NOT_OPENED_NOTICE);
      return;
    }
    socket.onopen = () => {
      socket.send(JSON.stringify({ microserviceId }));
    };
    socket.onmessage = (event: MessageEvent<string>) => {
      const message = parseLogsMessage(event.data);
      setPhase("streaming");
      if (message.type === "line") addToBuffer(message.text);
      else if (message.type === "end") setNotice(ENDED_NOTICE);
      else setNotice(errorNotice(message.code, message.message));
    };
    // A close that follows a message of the server keeps that message
    socket.onclose = (event: CloseEvent) => {
      setPhase("closed");
      setNotice((current) => current ?? closedNotice(event.reason));
    };
  }, [microserviceId, connect, addToBuffer, clearBuffer]);

  useEffect(() => {
    if (!show) {
      disconnect();
      return;
    }
    open();
    return disconnect;
  }, [show, open, disconnect]);

  return { logs, phase, notice, resume: open };
};

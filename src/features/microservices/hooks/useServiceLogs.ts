import { useCallback, useEffect, useRef, useState } from "react";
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
 * The live logs of a service while they are shown. Keeps a single socket open
 * at a time: hiding closes it and reopening starts from an empty view because
 * the server replays the tail. Burst messages are coalesced with
 * requestAnimationFrame (leading + trailing edge) so crash-looping containers
 * cannot flood React renders.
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
  const pendingRef = useRef("");
  const rafRef = useRef<number | null>(null);

  const cancelPendingFrame = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pendingRef.current = "";
  }, []);

  const enqueueLine = useCallback(
    (chunk: string) => {
      if (rafRef.current === null) {
        // Leading edge: paint the first line immediately, then coalesce any
        // burst arriving during the same animation frame.
        addToBuffer(chunk);
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          if (pendingRef.current.length > 0) {
            const batch = pendingRef.current;
            pendingRef.current = "";
            addToBuffer(batch);
          }
        });
        return;
      }
      pendingRef.current += chunk;
    },
    [addToBuffer],
  );

  // Opens a socket, which closes the previous one, from an empty view
  const open = useCallback(() => {
    cancelPendingFrame();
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
      if (message.type === "line") enqueueLine(message.text);
      else if (message.type === "end") setNotice(ENDED_NOTICE);
      else setNotice(errorNotice(message.code, message.message));
    };
    // A close that follows a message of the server keeps that message
    socket.onclose = (event: CloseEvent) => {
      setPhase("closed");
      setNotice((current) => current ?? closedNotice(event.reason));
    };
  }, [microserviceId, connect, enqueueLine, clearBuffer, cancelPendingFrame]);

  useEffect(() => {
    if (!show) {
      cancelPendingFrame();
      disconnect();
      return;
    }
    open();
    return () => {
      cancelPendingFrame();
      disconnect();
    };
  }, [show, open, disconnect, cancelPendingFrame]);

  return { logs, phase, notice, resume: open };
};

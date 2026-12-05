import { useCallback, useEffect, useRef } from "react";

export type SocketFunction = () => WebSocket;

// Closes a socket that no one listens to any more: its late messages, close
// or error must not reach the view that opened a newer one
const release = (socket: WebSocket) => {
  socket.onopen = null;
  socket.onmessage = null;
  socket.onclose = null;
  socket.onerror = null;
  socket.close();
};

/**
 * One socket at a time: `connect` closes the previous one before opening
 * another, `disconnect` closes it, and so does unmounting (FRS-16).
 */
export const useSocket = (socketFunction: SocketFunction) => {
  const socketRef = useRef<WebSocket | null>(null);

  const disconnect = useCallback(() => {
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket) release(socket);
  }, []);

  const connect = useCallback((): WebSocket | undefined => {
    disconnect();
    try {
      const socket = socketFunction();
      socketRef.current = socket;
      return socket;
    } catch (e) {
      console.error(e);
      return undefined;
    }
  }, [socketFunction, disconnect]);

  useEffect(() => disconnect, [disconnect]);

  return { connect, disconnect };
};

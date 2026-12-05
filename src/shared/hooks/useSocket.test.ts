import { act, renderHook } from "@testing-library/react";
import { useSocket } from "./useSocket";

describe("useSocket Hook", () => {
  const sockets: WebSocket[] = [];
  let mockSocketFunction: import("vitest").Mock;

  beforeEach(() => {
    sockets.length = 0;
    mockSocketFunction = vi.fn(() => {
      const socket = {
        close: vi.fn(),
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
      } as object as WebSocket;
      sockets.push(socket);
      return socket;
    });
  });

  it("does not connect on mount", () => {
    renderHook(() => useSocket(mockSocketFunction));

    expect(mockSocketFunction).not.toHaveBeenCalled();
  });

  it("closes a socket opened by connect when the component goes away", () => {
    const { result, unmount } = renderHook(() => useSocket(mockSocketFunction));
    act(() => {
      result.current.connect();
    });

    unmount();

    expect(sockets[0]?.close).toHaveBeenCalledTimes(1);
  });

  it("returns the socket it opens", () => {
    const { result } = renderHook(() => useSocket(mockSocketFunction));

    let conn: WebSocket | undefined;
    act(() => {
      conn = result.current.connect();
    });

    expect(conn).toBe(sockets[0]);
    expect(mockSocketFunction).toHaveBeenCalledTimes(1);
  });

  // FRS-16: each reopening of the logs left the previous socket open
  it("keeps one socket open over three connections", () => {
    const { result } = renderHook(() => useSocket(mockSocketFunction));

    act(() => {
      result.current.connect();
      result.current.connect();
      result.current.connect();
    });

    expect(sockets).toHaveLength(3);
    expect(sockets[0]?.close).toHaveBeenCalledTimes(1);
    expect(sockets[1]?.close).toHaveBeenCalledTimes(1);
    expect(sockets[2]?.close).not.toHaveBeenCalled();
  });

  it("stops listening to a socket it closes", () => {
    const { result } = renderHook(() => useSocket(mockSocketFunction));
    let conn: WebSocket | undefined;
    act(() => {
      conn = result.current.connect();
    });
    const socket = conn as WebSocket;
    socket.onmessage = vi.fn();
    socket.onclose = vi.fn();

    act(() => {
      result.current.disconnect();
    });

    expect(socket.close).toHaveBeenCalledTimes(1);
    expect(socket.onmessage).toBeNull();
    expect(socket.onclose).toBeNull();
  });

  it("does nothing when disconnecting without a socket", () => {
    const { result } = renderHook(() => useSocket(mockSocketFunction));

    expect(() => result.current.disconnect()).not.toThrow();
  });

  it("should handle error when socketFunction throws", () => {
    const spyConsole = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSocketFunction.mockImplementation(() => {
      throw new Error("Socket connection failed");
    });

    const { result } = renderHook(() => useSocket(mockSocketFunction));

    let conn: WebSocket | undefined;
    act(() => {
      conn = result.current.connect();
    });

    expect(conn).toBeUndefined();
    expect(spyConsole).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Socket connection failed" }),
    );
    spyConsole.mockRestore();
  });
});

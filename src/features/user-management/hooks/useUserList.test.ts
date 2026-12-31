import { act, renderHook } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { SYSTEM_ERROR_MESSAGE } from "@/shared/api/errorMessages";
import { usePagedList } from "@/shared/hooks/usePagedList";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import { QueryMemoryRouter as MemoryRouter } from "@/shared/tests/queryTestUtils";
import type { User } from "../domain/Entity/User";
import { useUserList } from "./useUserList";

vi.mock("@/shared/hooks/usePagedList", () => ({
  usePagedList: vi.fn(),
}));

const mockPushToast = vi.fn();
vi.mock("@/shared/context/ToastContext", async () => ({
  useToast: () => ({
    pushToast: mockPushToast,
  }),
}));

const mockLoadData = vi.fn();
const mockOnPageChange = vi.fn();

vi.mock("@variamosple/variamos-components", async () => {
  return {
    ResponseModel: class ResponseModel<T = undefined> {
      errorCode?: number;
      message?: string;
      data?: T;
      type: string;
      constructor(type: string) {
        this.type = type;
      }
      withError(code: number, msg: string) {
        this.errorCode = code;
        this.message = msg;
        return this;
      }
    },
  };
});

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

describe("useUserList Hook", () => {
  const usePaginatedQueryMock = usePagedList as import("vitest").Mock;

  const dummyUser: User = {
    id: "123",
    user: "john_doe",
    name: "John Doe",
    email: "john@example.com",
    isEnabled: true,
    isDeleted: false,
    createdAt: new Date(),
  };

  let disableUserCalled = 0;
  let enableUserCalled = 0;
  let deleteUserCalled = 0;
  let disableUserError = false;

  beforeEach(() => {
    vi.clearAllMocks();
    disableUserCalled = 0;
    enableUserCalled = 0;
    deleteUserCalled = 0;
    disableUserError = false;

    mockLoadData.mockResolvedValue({ errorCode: null });

    usePaginatedQueryMock.mockReturnValue({
      data: [dummyUser],
      currentPage: 1,
      loadData: mockLoadData,
      isLoading: false,
      totalPages: 1,
      onPageChange: mockOnPageChange,
    });

    server.use(
      http.put(apiTarget("/v1/users/:userId/disable"), () => {
        disableUserCalled++;
        if (disableUserError) {
          return HttpResponse.json(
            { errorCode: 500, message: "Disable failed" },
            { status: 500 },
          );
        }
        return HttpResponse.json({ errorCode: null });
      }),
      http.put(apiTarget("/v1/users/:userId/enable"), () => {
        enableUserCalled++;
        return HttpResponse.json({ errorCode: null });
      }),
      http.delete(apiTarget("/v1/users/:userId"), () => {
        deleteUserCalled++;
        return HttpResponse.json({ errorCode: null });
      }),
    );
  });

  it("should initialize with expected values and load user list on mount", () => {
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    expect(result.current.users).toEqual([dummyUser]);
    expect(result.current.currentPage).toBe(1);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.totalPages).toBe(1);
    expect(mockLoadData).toHaveBeenCalledWith(
      expect.objectContaining({ pageNumber: 1 }),
    );
  });

  it("should handle onUserResetLink", () => {
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    act(() => {
      result.current.onUserResetLink(dummyUser);
    });

    expect(result.current.selectedUser).toEqual(dummyUser);
    expect(result.current.showResetLink).toBe(true);
  });

  it("should handle performDisableUser successfully", async () => {
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performDisableUser(dummyUser);
    });

    expect(disableUserCalled).toBe(1);
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(result.current.showDisable).toBe(false);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "User disable",
        message: "User disabled successfully",
        variant: "success",
      }),
    );
  });

  it("should handle performDisableUser error", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    disableUserError = true;
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performDisableUser(dummyUser);
    });

    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "User disable",
        message: SYSTEM_ERROR_MESSAGE,
        variant: "danger",
      }),
    );

    consoleErrorSpy.mockRestore();
  });

  it("should handle performEnableUser successfully", async () => {
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performEnableUser(dummyUser);
    });

    expect(enableUserCalled).toBe(1);
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(result.current.showEnable).toBe(false);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "User enable",
        message: "User enabled successfully",
        variant: "success",
      }),
    );
  });

  it("should handle performDeleteUser successfully", async () => {
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performDeleteUser(dummyUser);
    });

    expect(deleteUserCalled).toBe(1);
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(result.current.showDelete).toBe(false);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "User delete",
        message: "User deleted successfully",
        variant: "success",
      }),
    );
  });

  it("should trigger loadData on search submit", async () => {
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      result.current.onSearchSubmit("john");
    });

    expect(mockLoadData).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: "john" }),
    );
  });

  it("should trigger loadData on search reset", async () => {
    const { result } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      result.current.onSearchReset();
    });

    expect(mockLoadData).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: undefined }),
    );
  });

  it("sorts by a column, turns its order on a second click, and keeps the search (EV-95)", () => {
    const state = (filter: object) => ({
      data: [],
      currentPage: 1,
      loadData: mockLoadData,
      isLoading: false,
      totalPages: 1,
      onPageChange: mockOnPageChange,
      filter: { search: "doe", pageNumber: 1, pageSize: 20, ...filter },
    });
    usePaginatedQueryMock.mockReturnValue(state({}));
    const { result, rerender } = renderHook(() => useUserList(), {
      wrapper: MemoryRouter,
    });
    expect(result.current.sort).toEqual({ by: "name", order: "asc" });

    act(() => result.current.onSort("lastLogin"));
    expect(mockLoadData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        search: "doe",
        sortBy: "lastLogin",
        sortOrder: undefined,
      }),
    );

    usePaginatedQueryMock.mockReturnValue(state({ sortBy: "lastLogin" }));
    rerender();
    act(() => result.current.onSort("lastLogin"));
    expect(mockLoadData).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "lastLogin", sortOrder: "desc" }),
    );

    act(() => result.current.onSearchSubmit("other"));
    expect(mockLoadData).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: "other", sortBy: "lastLogin" }),
    );

    act(() => result.current.onSearchReset());
    expect(mockLoadData).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: undefined, sortBy: "lastLogin" }),
    );
  });
});

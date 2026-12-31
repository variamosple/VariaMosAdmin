import { act, renderHook, waitFor } from "@testing-library/react";
import type { ResponseModel } from "@variamosple/variamos-components";
import type { Project } from "@/features/project-management/domain/Entity/Project";
import { usePagedList } from "@/shared/hooks/usePagedList";
import { QueryMemoryRouter as MemoryRouter } from "@/shared/tests/queryTestUtils";
import * as ProjectRepository from "../api/ProjectRepository";
import { useProjectList } from "./useProjectsList";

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
    ResponseModel: class ResponseModel<T> {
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

describe("useProjectList Hook", () => {
  let updateProjectSpy: import("vitest").MockInstance;
  let deleteProjectSpy: import("vitest").MockInstance;
  const usePaginatedQueryMock = usePagedList as import("vitest").Mock;

  beforeEach(() => {
    vi.clearAllMocks();

    updateProjectSpy = vi
      .spyOn(ProjectRepository, "updateProject")
      .mockResolvedValue({ errorCode: undefined } as ResponseModel<Project>);
    deleteProjectSpy = vi
      .spyOn(ProjectRepository, "deleteProject")
      .mockResolvedValue({ errorCode: undefined } as ResponseModel<void>);

    mockLoadData.mockResolvedValue({ data: [] });

    usePaginatedQueryMock.mockReturnValue({
      data: [{ id: 1, name: "Project One", template: false }],
      currentPage: 1,
      loadData: mockLoadData,
      isLoading: false,
      totalPages: 1,
      onPageChange: mockOnPageChange,
    });
  });

  afterEach(() => {
    updateProjectSpy.mockRestore();
    deleteProjectSpy.mockRestore();
  });

  it("should initialize with values from query hook", () => {
    const { result } = renderHook(() => useProjectList(), {
      wrapper: MemoryRouter,
    });

    expect(result.current.projects).toEqual([
      { id: 1, name: "Project One", template: false },
    ]);
    expect(result.current.currentPage).toBe(1);
    expect(result.current.isLoading).toBe(false);
  });

  it("should handle performEditProject successfully", async () => {
    const { result } = renderHook(() => useProjectList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performEditProject({
        id: "1",
        name: "Project One Edited",
      });
    });

    expect(updateProjectSpy).toHaveBeenCalledWith({
      id: "1",
      name: "Project One Edited",
    });
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Project edit", variant: "success" }),
    );
  });

  it("should handle performDeleteProject successfully", async () => {
    const { result } = renderHook(() => useProjectList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performDeleteProject({
        id: "1",
        name: "Project One",
      });
    });

    expect(deleteProjectSpy).toHaveBeenCalledWith("1");
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    // The progress toast names the project, not a role (UX-37)
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Deleting project..." }),
    );
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Project delete",
        message: "Project deleted successfully",
      }),
    );
  });

  it("should handle performEditProject failure", async () => {
    const { result } = renderHook(() => useProjectList(), {
      wrapper: MemoryRouter,
    });
    updateProjectSpy.mockResolvedValueOnce({
      errorCode: 500,
      message: "Edit failed",
    } as ResponseModel<Project>);

    await act(async () => {
      await result.current.performEditProject({
        id: "1",
        name: "Project One Edited",
      });
    });

    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Project edit",
        message: "Edit failed",
        variant: "danger",
      }),
    );
    expect(result.current.isEditing).toBe(false);
  });

  it("leaves a load error to the table, without a toast (UX-23)", async () => {
    mockLoadData.mockResolvedValueOnce({
      errorCode: 500,
      message: "Query failed",
    });
    renderHook(() => useProjectList(), { wrapper: MemoryRouter });

    await waitFor(() => {
      expect(mockLoadData).toHaveBeenCalledWith(
        expect.objectContaining({ pageNumber: 1 }),
      );
    });
    expect(mockPushToast).not.toHaveBeenCalled();
  });
});

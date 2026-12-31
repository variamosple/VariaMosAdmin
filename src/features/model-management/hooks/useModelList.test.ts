import { act, renderHook, waitFor } from "@testing-library/react";
import type { ResponseModel } from "@variamosple/variamos-components";
import * as LanguageRepository from "@/features/language-management/api/LanguageRepository";
import type { Model } from "@/features/model-management/domain/Entity/Model";
import * as ProjectRepository from "@/features/project-management/api/ProjectRepository";
import { usePagedList } from "@/shared/hooks/usePagedList";
import { QueryMemoryRouter as MemoryRouter } from "@/shared/tests/queryTestUtils";
import * as ModelRepository from "../api/ModelRepository";
import { useModelList } from "./useModelList";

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

type ProjectsAnswer = Awaited<
  ReturnType<typeof ProjectRepository.queryProjects>
>;
type LanguagesAnswer = Awaited<
  ReturnType<typeof LanguageRepository.queryLanguages>
>;

describe("useModelList Hook", () => {
  let updateModelSpy: import("vitest").MockInstance;
  let deleteModelSpy: import("vitest").MockInstance;
  const usePaginatedQueryMock = usePagedList as import("vitest").Mock;

  beforeEach(() => {
    vi.clearAllMocks();

    updateModelSpy = vi
      .spyOn(ModelRepository, "updateModel")
      .mockResolvedValue({ errorCode: undefined } as ResponseModel<Model>);
    deleteModelSpy = vi
      .spyOn(ModelRepository, "deleteModel")
      .mockResolvedValue({ errorCode: undefined } as ResponseModel<void>);

    mockLoadData.mockResolvedValue({ data: [] });

    usePaginatedQueryMock.mockReturnValue({
      data: [{ id: "1", projectId: "p1", name: "Model One" }],
      currentPage: 1,
      loadData: mockLoadData,
      isLoading: false,
      totalPages: 1,
      onPageChange: mockOnPageChange,
    });
  });

  afterEach(() => {
    updateModelSpy.mockRestore();
    deleteModelSpy.mockRestore();
  });

  it("should initialize with values from query hook", () => {
    const { result } = renderHook(() => useModelList(), {
      wrapper: MemoryRouter,
    });

    expect(result.current.models).toEqual([
      { id: "1", projectId: "p1", name: "Model One" },
    ]);
    expect(result.current.currentPage).toBe(1);
    expect(result.current.isLoading).toBe(false);
  });

  it("should handle performEditModel successfully", async () => {
    const { result } = renderHook(() => useModelList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performEditModel({
        id: "1",
        projectId: "p1",
        name: "Model One Edited",
      });
    });

    expect(updateModelSpy).toHaveBeenCalledWith({
      id: "1",
      projectId: "p1",
      name: "Model One Edited",
    });
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Model edit", variant: "success" }),
    );
  });

  it("should handle performDeleteModel successfully", async () => {
    const { result } = renderHook(() => useModelList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performDeleteModel({
        id: "1",
        projectId: "p1",
        name: "Model One",
      });
    });

    expect(deleteModelSpy).toHaveBeenCalledWith("1");
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Model delete",
        message: "Model deleted successfully",
      }),
    );
  });

  it("should handle performEditModel failure", async () => {
    const { result } = renderHook(() => useModelList(), {
      wrapper: MemoryRouter,
    });
    updateModelSpy.mockResolvedValueOnce({
      errorCode: 500,
      message: "Edit failed",
    } as ResponseModel<Model>);

    await act(async () => {
      await result.current.performEditModel({
        id: "1",
        projectId: "p1",
        name: "Model One Edited",
      });
    });

    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Model edit",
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
    renderHook(() => useModelList(), { wrapper: MemoryRouter });

    await waitFor(() => {
      expect(mockLoadData).toHaveBeenCalledWith(
        expect.objectContaining({ pageNumber: 1 }),
      );
    });
    expect(mockPushToast).not.toHaveBeenCalled();
  });

  it("changes the visibility of the row read again, not of the old one (FEB-07)", async () => {
    const querySpy = vi
      .spyOn(ModelRepository, "queryModels")
      .mockResolvedValue({
        data: [
          {
            id: "1",
            projectId: "p1",
            name: "Renamed in the PLE",
            isPublic: false,
          },
        ],
      } as ResponseModel<Model[]>);
    const { result } = renderHook(() => useModelList(), {
      wrapper: MemoryRouter,
    });

    await act(() =>
      result.current.onModelToggleVisibility({
        id: "1",
        projectId: "p1",
        name: "Model One",
        isPublic: false,
      } as Model),
    );

    expect(updateModelSpy).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Renamed in the PLE", isPublic: true }),
    );
    querySpy.mockRestore();
  });

  it("says why the projects of the form could not be read (FEB-11)", async () => {
    const projectsSpy = vi
      .spyOn(ProjectRepository, "queryProjects")
      .mockResolvedValue({
        errorCode: 403,
        message: "You may not read the projects.",
      } as ProjectsAnswer);
    const languagesSpy = vi
      .spyOn(LanguageRepository, "queryLanguages")
      .mockResolvedValue({
        data: [{ id: 1, name: "UML" }],
      } as LanguagesAnswer);
    const { result } = renderHook(() => useModelList(), {
      wrapper: MemoryRouter,
    });

    await waitFor(() => {
      expect(result.current.projectsError).toBe(
        "You may not read the projects.",
      );
    });
    expect(result.current.languages).toEqual([{ id: 1, name: "UML" }]);
    expect(result.current.languagesError).toBeNull();
    projectsSpy.mockRestore();
    languagesSpy.mockRestore();
  });

  it("keeps the answer of the latest search of projects (FEB-11)", async () => {
    let answerFirst: (value: ProjectsAnswer) => void = () => {};
    const projectsSpy = vi
      .spyOn(ProjectRepository, "queryProjects")
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answerFirst = resolve;
        }),
      )
      .mockResolvedValueOnce({
        data: [{ id: "p2", name: "abc" }],
      } as ProjectsAnswer);
    const languagesSpy = vi
      .spyOn(LanguageRepository, "queryLanguages")
      .mockResolvedValue({ data: [{ id: 1, name: "UML" }] } as LanguagesAnswer);
    const { result } = renderHook(() => useModelList(), {
      wrapper: MemoryRouter,
    });

    act(() => result.current.searchProjects("abc"));
    await waitFor(() => {
      expect(result.current.projects).toEqual([{ id: "p2", name: "abc" }]);
    });
    await act(async () => {
      answerFirst({ data: [{ id: "p1", name: "ab" }] } as ProjectsAnswer);
    });

    expect(result.current.projects).toEqual([{ id: "p2", name: "abc" }]);
    projectsSpy.mockRestore();
    languagesSpy.mockRestore();
  });
});

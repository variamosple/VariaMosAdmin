import { act, renderHook, waitFor } from "@testing-library/react";
import { ResponseModel } from "@variamosple/variamos-components";
import { usePagedList } from "@/shared/hooks/usePagedList";
import { QueryMemoryRouter as MemoryRouter } from "@/shared/tests/queryTestUtils";
import * as LanguageRepository from "../api/LanguageRepository";
import { type Language, LanguageStatus } from "../domain/Entity/Language";
import { useLanguageList } from "./useLanguageList";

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

describe("useLanguageList Hook", () => {
  let updateLanguageSpy: import("vitest").MockInstance;
  let deleteLanguageSpy: import("vitest").MockInstance;
  const usePaginatedQueryMock = usePagedList as import("vitest").Mock;

  beforeEach(() => {
    vi.clearAllMocks();

    updateLanguageSpy = vi
      .spyOn(LanguageRepository, "updateLanguage")
      .mockResolvedValue(new ResponseModel<Language>("success"));
    deleteLanguageSpy = vi
      .spyOn(LanguageRepository, "deleteLanguage")
      .mockResolvedValue(new ResponseModel<void>("success"));

    mockLoadData.mockResolvedValue({ data: [] });

    usePaginatedQueryMock.mockReturnValue({
      data: [{ id: 1, name: "Language One", stateAccept: "ACTIVE" }],
      currentPage: 1,
      loadData: mockLoadData,
      isLoading: false,
      totalPages: 1,
      onPageChange: mockOnPageChange,
    });
  });

  afterEach(() => {
    updateLanguageSpy.mockRestore();
    deleteLanguageSpy.mockRestore();
  });

  it("should initialize with values from query hook", () => {
    const { result } = renderHook(() => useLanguageList(), {
      wrapper: MemoryRouter,
    });

    expect(result.current.languages).toEqual([
      { id: 1, name: "Language One", stateAccept: "ACTIVE" },
    ]);
    expect(result.current.currentPage).toBe(1);
    expect(result.current.isLoading).toBe(false);
  });

  it("should handle performEditLanguage successfully", async () => {
    const { result } = renderHook(() => useLanguageList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performEditLanguage({
        id: 1,
        name: "Language One Edited",
        stateAccept: "ACTIVE",
      });
    });

    expect(updateLanguageSpy).toHaveBeenCalledWith({
      id: 1,
      name: "Language One Edited",
      stateAccept: "ACTIVE",
    });
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Language edit", variant: "success" }),
    );
  });

  it("should handle performDeleteLanguage successfully", async () => {
    vi.spyOn(LanguageRepository, "queryLanguages").mockResolvedValueOnce({
      data: [{ id: 1, name: "Language One", stateAccept: "ACTIVE" }],
    } as ResponseModel<Language[]>);
    const { result } = renderHook(() => useLanguageList(), {
      wrapper: MemoryRouter,
    });

    await act(async () => {
      await result.current.performDeleteLanguage({
        id: 1,
        name: "Language One",
        stateAccept: "ACTIVE",
      });
    });

    expect(updateLanguageSpy).toHaveBeenCalledWith({
      id: 1,
      name: "Language One",
      stateAccept: "DELETED",
    });
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Language delete",
        message: "Language deleted (soft delete) successfully",
      }),
    );
  });

  it("should handle performEditLanguage failure", async () => {
    const { result } = renderHook(() => useLanguageList(), {
      wrapper: MemoryRouter,
    });
    updateLanguageSpy.mockResolvedValueOnce(
      new ResponseModel<Language>("error").withError(500, "Edit failed"),
    );

    await act(async () => {
      await result.current.performEditLanguage({
        id: 1,
        name: "Language One Edited",
        stateAccept: "ACTIVE",
      });
    });

    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Language edit",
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
    renderHook(() => useLanguageList(), { wrapper: MemoryRouter });

    await waitFor(() => {
      expect(mockLoadData).toHaveBeenCalledWith(
        expect.objectContaining({ pageNumber: 1 }),
      );
    });
    expect(mockPushToast).not.toHaveBeenCalled();
  });

  it("activates the row read again, its new name kept (FEB-07)", async () => {
    vi.spyOn(LanguageRepository, "queryLanguages").mockResolvedValueOnce({
      data: [{ id: 1, name: "Renamed meanwhile", stateAccept: "PENDING" }],
    } as ResponseModel<Language[]>);
    const { result } = renderHook(() => useLanguageList(), {
      wrapper: MemoryRouter,
    });

    await act(() =>
      result.current.performStateChange(
        { id: 1, name: "Language One", stateAccept: "PENDING" },
        LanguageStatus.ACTIVE,
      ),
    );

    expect(updateLanguageSpy).toHaveBeenCalledWith({
      id: 1,
      name: "Renamed meanwhile",
      stateAccept: "ACTIVE",
    });
  });

  it("changes nothing when the language left the page, and reads it again (FEB-07)", async () => {
    vi.spyOn(LanguageRepository, "queryLanguages").mockResolvedValueOnce(
      Object.assign(new ResponseModel<Language[]>("query"), { data: [] }),
    );
    const { result } = renderHook(() => useLanguageList(), {
      wrapper: MemoryRouter,
    });

    await act(() =>
      result.current.performStateChange(
        { id: 1, name: "Language One", stateAccept: "ACTIVE" },
        LanguageStatus.PENDING,
      ),
    );

    expect(updateLanguageSpy).not.toHaveBeenCalled();
    expect(mockOnPageChange).toHaveBeenCalledWith(1);
    expect(mockPushToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "danger" }),
    );
  });
});

import { screen, waitFor } from "@testing-library/react";
import { itemAt } from "@/shared/tests/itemAt";
import { renderPage } from "@/shared/tests/render";
import { lastOf } from "../../../../shared/tests/lastOf";
import { ModelListPage } from "./index";

// Mock @variamosple/variamos-components to avoid ESM import errors
// The rights of the signed-in account, changed by the tests (FEB-04)
const rights = vi.hoisted(() => ({
  permissions: [
    "admin::models::create",
    "admin::models::update",
    "admin::models::delete",
  ] as string[],
}));

vi.mock("@variamosple/variamos-components", async () => {
  const React = require("react") as typeof import("react");
  const { useState, useCallback } = React;
  return {
    // The unsaved input and the discard confirmation of the forms
    ...(await (
      await import("@/shared/tests/mocks/variamosComponents")
    ).formInput()),
    withPageVisit: <T,>(component: T): T => component,
    useSession: () => ({
      user: { id: "admin", permissions: rights.permissions },
    }),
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
    Paginator: () => <div data-testid="paginator">Paginator</div>,
    usePaginatedQuery: <TData, TFilter>({
      queryFunction,
      initialFilter,
    }: {
      queryFunction: (
        filter: TFilter,
      ) => Promise<{ errorCode?: number; data?: TData[] }>;
      initialFilter: TFilter;
    }) => {
      const [data, setData] = useState<TData[]>([]);
      const [currentPage, setCurrentPage] = useState(1);
      const [totalPages, setTotalPages] = useState(1);
      const [isLoading, setIsLoading] = useState(false);

      const loadData = useCallback(
        async (filter: TFilter) => {
          setIsLoading(true);
          const response = await queryFunction(filter);
          if (!response.errorCode) {
            setData(response.data ?? []);
            setTotalPages(1);
          }
          setIsLoading(false);
          return response;
        },
        [queryFunction],
      );

      const onPageChange = useCallback(
        (page: number) => {
          setCurrentPage(page);
          loadData({ ...initialFilter, page });
        },
        [loadData, initialFilter],
      );

      return {
        data,
        currentPage,
        loadData,
        isLoading,
        totalPages,
        onPageChange,
      };
    },
  };
});

// Mock the shared ConfirmationModal
vi.mock("@/shared/components/ConfirmationModal", async () => {
  return {
    __esModule: true,
    default: ({
      show,
      message,
      onConfirm,
      onCancel,
    }: {
      show: boolean;
      message: string;
      onConfirm: () => void;
      onCancel: () => void;
    }) => {
      if (!show) return null;
      return (
        <div data-testid="delete-confirm-modal">
          <span>{message}</span>
          <button type="button" onClick={onConfirm}>
            Confirm Delete
          </button>
          <button type="button" onClick={onCancel}>
            Cancel Delete
          </button>
        </div>
      );
    },
  };
});

describe("ModelListPage Integration", () => {
  beforeEach(() => {
    rights.permissions = [
      "admin::models::create",
      "admin::models::update",
      "admin::models::delete",
    ];
    vi.clearAllMocks();
  });

  it("renders page components correctly", async () => {
    renderPage(<ModelListPage />);
    expect(screen.getByText("Models list")).toBeInTheDocument();

    // Wait for the MSW handlers to return models
    expect(await screen.findByText("Model One")).toBeInTheDocument();
    expect(screen.getByText("Model Two")).toBeInTheDocument();
  });

  it("shows and handles ModelFormModal for editing", async () => {
    const { user } = renderPage(<ModelListPage />);

    expect(await screen.findByText("Model One")).toBeInTheDocument();

    // Click edit on the first model
    const editButtons = screen.getAllByTitle("Edit model");
    await user.click(itemAt(editButtons, 0));

    // Modal should be visible
    expect(screen.getByText("Edit a Model")).toBeInTheDocument();

    // Modify model name
    const input = screen.getByPlaceholderText("Model name");
    await user.clear(input);
    await user.type(input, "Model One Edited");

    // Click submit inside the modal
    const editModelButtons = screen.getAllByRole("button", {
      name: /edit model/i,
    });
    await user.click(lastOf(editModelButtons));

    // Verify modal closes
    await waitFor(() => {
      expect(screen.queryByText("Edit a Model")).not.toBeInTheDocument();
    });
  });

  // FEB-04: the server refuses these actions to a read-only account
  it("offers no change to an account that may only read", async () => {
    rights.permissions = ["admin::models::query"];
    renderPage(<ModelListPage />);

    expect(await screen.findByText("Model One")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create model" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTitle("Edit model")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Delete model")).not.toBeInTheDocument();
    expect(
      screen.queryByTitle("Toggle model level (Domain/Application)"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTitle("Toggle model visibility (Public/Private)"),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByTitle("Show/Hide model details").length,
    ).toBeGreaterThan(0);
  });
});

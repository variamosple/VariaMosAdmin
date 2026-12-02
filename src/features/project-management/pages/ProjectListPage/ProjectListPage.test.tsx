import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { SYSTEM_ERROR_MESSAGE } from "@/shared/api/errorMessages";
import { itemAt } from "@/shared/tests/itemAt";
import { server } from "@/shared/tests/mocks/server";
import { renderPage } from "@/shared/tests/render";
import { lastOf } from "../../../../shared/tests/lastOf";
import { ProjectListPage } from "./index";

// Mock @variamosple/variamos-components to avoid ESM import errors
// The rights of the signed-in account, changed by the tests (FEB-04)
const rights = vi.hoisted(() => ({
  permissions: [
    "admin::projects::create",
    "admin::projects::update",
    "admin::projects::delete",
  ] as string[],
}));

vi.mock("@variamosple/variamos-components", async () => {
  const React = require("react") as typeof import("react");
  const { useState, useCallback } = React;
  return {
    // The unsaved input and the discard confirmation of FormModal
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
      ) => Promise<{ errorCode?: number; message?: string; data?: TData[] }>;
      initialFilter: TFilter;
    }) => {
      const [data, setData] = useState<TData[]>([]);
      const [currentPage, setCurrentPage] = useState(1);
      const [totalPages, setTotalPages] = useState(1);
      const [isLoading, setIsLoading] = useState(false);
      // As the library since 0.14: the error of the latest answer
      const [error, setError] = useState<string | null>(null);

      const loadData = useCallback(
        async (filter: TFilter) => {
          setIsLoading(true);
          const response = await queryFunction(filter);
          setError(response.errorCode ? response.message || null : null);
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
        error,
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

describe("ProjectListPage Integration", () => {
  beforeEach(() => {
    rights.permissions = [
      "admin::projects::create",
      "admin::projects::update",
      "admin::projects::delete",
    ];
    vi.clearAllMocks();
  });

  it("renders page components correctly", async () => {
    renderPage(<ProjectListPage />);
    expect(screen.getByText("Projects list")).toBeInTheDocument();

    // Wait for the MSW handlers to return projects
    expect(await screen.findByText("Project One")).toBeInTheDocument();
    expect(screen.getByText("Project Two")).toBeInTheDocument();
  });

  it("shows and handles ProjectFormModal for editing", async () => {
    const { user } = renderPage(<ProjectListPage />);

    expect(await screen.findByText("Project One")).toBeInTheDocument();

    // Click edit on the first project
    const editButtons = screen.getAllByTitle("Edit project");
    await user.click(itemAt(editButtons, 0));

    // Modal should be visible
    expect(screen.getByText("Edit a Project")).toBeInTheDocument();

    // Modify project name
    const inputs = screen.getAllByPlaceholderText("Project name");
    const input = lastOf(inputs);
    await user.clear(input);
    await user.type(input, "Project One Edited");

    // Click submit inside the modal
    const editProjectButtons = screen.getAllByRole("button", {
      name: /edit project/i,
    });
    await user.click(lastOf(editProjectButtons));

    // Verify modal closes
    await waitFor(() => {
      expect(screen.queryByText("Edit a Project")).not.toBeInTheDocument();
    });
  });

  it("shows and handles ConfirmationModal for deleting", async () => {
    const { user } = renderPage(<ProjectListPage />);

    expect(await screen.findByText("Project Two")).toBeInTheDocument();

    // Click delete on the second project
    const deleteButtons = screen.getAllByTitle("Delete project");
    await user.click(itemAt(deleteButtons, 1));

    // Delete confirmation modal should be visible
    expect(screen.getByTestId("delete-confirm-modal")).toBeInTheDocument();
    expect(
      screen.getByText('Delete the project "Project Two"?'),
    ).toBeInTheDocument();

    // Click confirm delete
    await user.click(screen.getByText("Confirm Delete"));

    // Verify modal closes
    await waitFor(() => {
      expect(
        screen.queryByTestId("delete-confirm-modal"),
      ).not.toBeInTheDocument();
    });
  });

  it("displays empty list when API returns no projects", async () => {
    server.use(
      http.get("*/v1/projects", () => {
        return HttpResponse.json({ data: [] });
      }),
      http.get("*/v1/admin/projects", () => {
        return HttpResponse.json({ data: [] });
      }),
    );

    renderPage(<ProjectListPage />);
    expect(screen.getByText("Projects list")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByText("Project One")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Project Two")).not.toBeInTheDocument();
  });

  it("shows a failed load of the projects in the table", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.get("*/v1/projects", () => {
        return HttpResponse.json(
          { errorCode: 500, message: "Network/communication error." },
          { status: 500 },
        );
      }),
      http.get("*/v1/admin/projects", () => {
        return HttpResponse.json(
          { errorCode: 500, message: "Network/communication error." },
          { status: 500 },
        );
      }),
    );

    renderPage(<ProjectListPage />);
    // In the table, with Retry, and not repeated in a toast (UX-23)
    const table = await screen.findByRole("table");
    expect(
      await within(table).findByText(SYSTEM_ERROR_MESSAGE),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("button", { name: "Retry" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(SYSTEM_ERROR_MESSAGE)).toHaveLength(1);
    consoleSpy.mockRestore();
  });

  // FEB-04: the server refuses these actions to a read-only account
  it("offers no change to an account that may only read", async () => {
    rights.permissions = ["admin::projects::query"];
    renderPage(<ProjectListPage />);

    expect(await screen.findByText("Project One")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create project" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTitle("Edit project")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Delete project")).not.toBeInTheDocument();
    expect(
      screen.getAllByTitle("Show/Hide project details").length,
    ).toBeGreaterThan(0);
  });
});

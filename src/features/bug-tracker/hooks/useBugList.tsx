import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ResponseModel } from "@variamosple/variamos-components";
import {
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import { isOneOf } from "@/shared/domain/Value/isOneOf";
import { readPage, useListParams } from "@/shared/hooks/useListQueryState";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";
import {
  addBugNote,
  type BugStatusChange,
  createBug,
  type NewBug,
  queryBugNotes,
  queryBugRepos,
  queryBugs,
  queryCategories,
  queryLocalBugs,
  rejectLocalBug,
  restoreLocalBug,
  setBugAssignees,
  syncBugs,
  updateBugStatus,
} from "../api/BugRepository";
import type { Bug, BugStatusLog, BugUserRef, RawBugNote } from "../domain/Bug";
import type { BugFilter } from "../domain/BugFilter";

const BUG_PAGE_SIZE = 20;

export type BugTab = (typeof BUG_TABS)[number];
export const BUG_TABS = ["github", "local", "trash"] as const;
const FILTER_KEYS = [
  "repo",
  "status",
  "priority",
  "search",
  "assignee",
  "component",
] as const;

// The tab, the filters and the page live in the address (UX-26)
const tabOf = (params: URLSearchParams): BugTab => {
  const tab = params.get("tab") ?? "";
  return isOneOf(BUG_TABS, tab) ? tab : "github";
};

const filterOf = (params: URLSearchParams): BugFilter => {
  const filter: BugFilter = {};
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) filter[key] = value;
  }
  return filter;
};

const paramsFor = (tab: BugTab, filter: BugFilter, page: number) => {
  const params = new URLSearchParams();
  if (tab !== "github") params.set("tab", tab);
  for (const key of FILTER_KEYS) {
    const value = filter[key];
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  return params;
};

const BUG_OPTIONS_STALE_TIME_MS = 10 * 60_000;

// The repositories and categories the filters and the form offer
const useBugOptions = () => {
  const { data: repos = [] } = useQuery({
    queryKey: queryKeys.lookups.bugRepos(),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await queryBugRepos(signal),
        "Error when trying to query bug repositories.",
      );
      return response.data ?? [];
    },
    staleTime: BUG_OPTIONS_STALE_TIME_MS,
  });

  const { data: categories = [] } = useQuery({
    queryKey: queryKeys.lookups.bugCategories(),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await queryCategories(signal),
        "Error when trying to query bug categories.",
      );
      return response.data ?? [];
    },
    staleTime: BUG_OPTIONS_STALE_TIME_MS,
  });

  return { repos, categories };
};

interface BugPageResult {
  items: Bug[];
  totalCount: number;
}

const fetchBugPage = async (
  activeTab: BugTab,
  filter: BugFilter,
  pageNumber: number,
  signal?: AbortSignal,
): Promise<BugPageResult> => {
  const page = { pageNumber, pageSize: BUG_PAGE_SIZE };
  const response =
    activeTab === "github"
      ? await queryBugs({ ...filter, ...page }, signal)
      : await queryLocalBugs(
          {
            ...filter,
            ...page,
            status: activeTab === "local" ? "pending" : "rejected",
          },
          signal,
        );
  unwrapQueryResponse(response, "Failed to load bugs");
  const items = response.data ?? [];
  // A server without paging sends every bug and no count
  return { items, totalCount: response.totalCount ?? items.length };
};

const errorTextOf = (error: Error | null, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

// The page of bugs the address names: its tab, filter and page number
const useBugPage = () => {
  const queryClient = useQueryClient();
  const { params, write, restoreKey } = useListParams();
  const activeTab = tabOf(params);
  const pageNumber = readPage(params);
  // The same filter object while its values stay: one load per change
  const filterKey = paramsFor("github", filterOf(params), 1).toString();
  const filter = useMemo(
    () => filterOf(new URLSearchParams(filterKey)),
    [filterKey],
  );
  const queryKey = useMemo(
    () => queryKeys.bugs.list(activeTab, filterKey, pageNumber),
    [activeTab, filterKey, pageNumber],
  );

  const query = useQuery<BugPageResult>({
    queryKey,
    queryFn: ({ signal }) =>
      fetchBugPage(activeTab, filter, pageNumber, signal),
    placeholderData: keepPreviousData,
  });

  const bugs = query.isError ? [] : (query.data?.items ?? []);
  const totalCount = query.isError ? 0 : (query.data?.totalCount ?? 0);
  const loadError = query.isError
    ? errorTextOf(query.error, "Failed to load bugs")
    : null;

  // The last bugs of the page were moved away: show the new last page
  useEffect(() => {
    if (query.isFetching || query.isError || query.isPlaceholderData) return;
    if (!query.isSuccess) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / BUG_PAGE_SIZE));
    if (pageNumber > lastPage) {
      write(paramsFor(activeTab, filter, lastPage), "replace");
    }
  }, [
    query.isFetching,
    query.isError,
    query.isPlaceholderData,
    query.isSuccess,
    totalCount,
    pageNumber,
    activeTab,
    filter,
    write,
  ]);

  const setBugs = useCallback(
    (updater: SetStateAction<Bug[]>) => {
      queryClient.setQueryData<BugPageResult>(queryKey, (previous) => {
        const current = previous?.items ?? [];
        const items =
          typeof updater === "function" ? updater(current) : updater;
        return {
          items,
          totalCount: previous?.totalCount ?? items.length,
        };
      });
    },
    [queryClient, queryKey],
  );

  const fetchBugs = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.bugs.all });
  }, [queryClient]);

  return {
    bugs,
    setBugs,
    isLoading: query.isFetching,
    loadError,
    filter,
    restoreKey,
    setFilter: (next: BugFilter) => write(paramsFor(activeTab, next, 1)),
    activeTab,
    setActiveTab: (tab: BugTab) => write(paramsFor(tab, filter, 1), "push"),
    currentPage: pageNumber,
    totalPages: Math.max(1, Math.ceil(totalCount / BUG_PAGE_SIZE)),
    onPageChange: (page: number) => write(paramsFor(activeTab, filter, page)),
    fetchBugs,
  };
};

const noteOf = (n: RawBugNote): BugStatusLog => ({
  id: n.id,
  status: "",
  comment: n.body || "",
  changedAt: n.createdAt,
  changedBy: n.author?.name
    ? { id: "", name: n.author.name, email: "" }
    : undefined,
});

type SetError = (error: string | null) => void;

// The comments of the bug shown in the details modal. Only the answer to
// the latest read is shown, and its failure is shown in the modal: the
// notes of another bug never stay under this one (FEA-05)
const useBugNotes = () => {
  const [notes, setNotes] = useState<BugStatusLog[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = useState<boolean>(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const latestRef = useRef(0);

  const fetchNotes = useCallback(async (bugId: string) => {
    const request = ++latestRef.current;
    setIsLoadingNotes(true);
    setNotesError(null);
    const response = await queryBugNotes(bugId);
    if (request !== latestRef.current) return;
    if (response.errorCode) {
      setNotesError(response.message || "Failed to load bug notes");
    } else {
      setNotes((response.data ?? []).map(noteOf));
    }
    setIsLoadingNotes(false);
  }, []);

  // A bug just opened starts with no notes, not those of the last one
  const openNotes = useCallback(
    (bugId: string) => {
      setNotes([]);
      return fetchNotes(bugId);
    },
    [fetchNotes],
  );

  // Resolves to the error message, shown in the details modal (UX-09)
  const handleAddNote = async (
    bugId: string,
    body: string,
  ): Promise<string | null> => {
    const response = await addBugNote(bugId, body);
    if (response.errorCode) {
      return response.message || "Failed to add the comment";
    }
    await fetchNotes(bugId);
    return null;
  };

  return {
    notes,
    isLoadingNotes,
    notesError,
    fetchNotes,
    openNotes,
    handleAddNote,
  };
};

// The creation of a bug: its failure is shown in the form, which stays
// open (UX-08)
const useBugCreation = (fetchBugs: () => Promise<void>) => {
  const [showCreate, setShowCreate] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const handleCreateBug = async (bug: NewBug) => {
    setIsSubmitting(true);
    setCreateError(null);
    const response = await createBug(bug);

    if (response.errorCode) {
      setCreateError(response.message || "Failed to create bug");
      setIsSubmitting(false);
      return false; // Indicates creation failure
    }

    setShowCreate(false);
    setIsSubmitting(false);
    void fetchBugs(); // Refresh list
    return true; // Indicates success
  };

  return {
    createError,
    clearCreateError: () => setCreateError(null),
    showCreate,
    setShowCreate,
    isSubmitting,
    handleCreateBug,
  };
};

interface BugActionsDeps {
  fetchBugs: () => Promise<void>;
  setBugs: (updater: SetStateAction<Bug[]>) => void;
  setError: SetError;
}

// A failed action on a local bug shows its reason above the list
const useLocalBugActions = ({ fetchBugs, setError }: BugActionsDeps) => {
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const reloadUnless = async <T,>(
    request: Promise<ResponseModel<T>>,
    failure: string,
  ) => {
    setError(null);
    const response = await request;
    if (response.errorCode) {
      setError(response.message || failure);
    } else {
      await fetchBugs();
    }
  };

  // Synchronizes with GitHub, then reads the list again
  const handleSyncBugs = async () => {
    setIsSyncing(true);
    await reloadUnless(syncBugs(), "Failed to synchronize bugs");
    setIsSyncing(false);
  };

  const handleApprove = async (id: string, change: BugStatusChange) => {
    setError(null);
    const response = await updateBugStatus(id, change);
    if (response.errorCode) {
      setError(response.message || "Failed to approve bug");
      throw new Error(response.message || "Failed to approve bug");
    }
    await fetchBugs();
  };

  return {
    isSyncing,
    handleSyncBugs,
    handleReject: (id: string) =>
      reloadUnless(rejectLocalBug(id), "Failed to reject bug"),
    handleRestore: (id: string) =>
      reloadUnless(restoreLocalBug(id), "Failed to restore bug"),
    handleApprove,
  };
};

// The changes made from the details modal, which shows their failure
const useBugDetailsActions = ({ fetchBugs, setBugs }: BugActionsDeps) => {
  // Resolves to the error message, or null when the status changed
  const handleChangeStatus = async (
    id: string,
    status: string,
    comment?: string,
  ): Promise<string | null> => {
    const response = await updateBugStatus(id, { status, comment });
    if (response.errorCode) {
      return response.message || "Failed to change the status";
    }
    await fetchBugs();
    return null;
  };

  // Resolves to the saved assignees, or to the error message
  const handleSetAssignees = async (
    id: string,
    userIds: string[],
  ): Promise<{ assignees: BugUserRef[] } | { error: string }> => {
    const response = await setBugAssignees(id, userIds);
    if (response.errorCode) {
      return { error: response.message || "Failed to assign the bug" };
    }
    const assignees = response.data ?? [];
    setBugs((current) =>
      current.map((bug) =>
        bug.id === id ? { ...bug, assignedAdmins: assignees } : bug,
      ),
    );
    return { assignees };
  };

  return { handleChangeStatus, handleSetAssignees };
};

export const useBugList = () => {
  const options = useBugOptions();
  const { setBugs, fetchBugs, ...page } = useBugPage();
  // The failure of an action, shown above the list
  const [error, setError] = useState<string | null>(null);
  const deps = { fetchBugs, setBugs, setError };

  return {
    ...options,
    ...page,
    error,
    ...useBugCreation(fetchBugs),
    ...useLocalBugActions(deps),
    ...useBugDetailsActions(deps),
    refreshBugs: fetchBugs,
    ...useBugNotes(),
  };
};

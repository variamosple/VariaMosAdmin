import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type RenderOptions, render } from "@testing-library/react";
import {
  createElement,
  type ReactElement,
  type ReactNode,
  useState,
} from "react";
import { MemoryRouter } from "react-router-dom";
import { createTestQueryClient } from "@/shared/infrastructure/queryClient";

/**
 * Builds a React wrapper component backed by a fresh isolated QueryClient
 * (`retry: false`, `gcTime: 0`) so tests never leak cache entries across runs.
 */
export const createQueryWrapper = (
  queryClient: QueryClient = createTestQueryClient(),
) => {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper: wrapper, queryClient };
};

/**
 * Router wrapper backed by a fresh isolated QueryClient per mount, suitable
 * for `renderHook(..., { wrapper: QueryMemoryRouter })`.
 */
export const QueryMemoryRouter = ({
  children,
  initialEntries,
}: {
  children: ReactNode;
  initialEntries?: string[];
}) => {
  const [queryClient] = useState(createTestQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter>
    </QueryClientProvider>
  );
};

/**
 * Renders a component inside a fresh isolated QueryClientProvider and returns
 * the client alongside Testing Library's result.
 */
export const renderWithQuery = (
  ui: ReactElement,
  options: Omit<RenderOptions, "wrapper"> & { queryClient?: QueryClient } = {},
) => {
  const { queryClient = createTestQueryClient(), ...renderOptions } = options;
  const { Wrapper } = createQueryWrapper(queryClient);
  return {
    queryClient,
    ...render(ui, { ...renderOptions, wrapper: Wrapper }),
  };
};

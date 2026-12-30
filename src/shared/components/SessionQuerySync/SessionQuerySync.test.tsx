import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { useSession } from "@variamosple/variamos-components";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestQueryClient } from "@/shared/infrastructure/queryClient";
import { SessionQuerySync } from ".";

const mockUser = (id: string | null) => {
  vi.mocked(useSession).mockReturnValue({
    user: id ? { id } : null,
  } as ReturnType<typeof useSession>);
};

describe("SessionQuerySync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps cached queries while the same user stays signed in", () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["sample"], "value");
    mockUser("user-1");

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <SessionQuerySync />
      </QueryClientProvider>,
    );

    expect(queryClient.getQueryData(["sample"])).toBe("value");

    rerender(
      <QueryClientProvider client={queryClient}>
        <SessionQuerySync />
      </QueryClientProvider>,
    );
    expect(queryClient.getQueryData(["sample"])).toBe("value");
  });

  it("clears the cache on logout and when switching to another account", () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["sample"], "alice-secret");
    mockUser("user-1");

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <SessionQuerySync />
      </QueryClientProvider>,
    );

    // Logout: user-1 -> null
    mockUser(null);
    rerender(
      <QueryClientProvider client={queryClient}>
        <SessionQuerySync />
      </QueryClientProvider>,
    );
    expect(queryClient.getQueryData(["sample"])).toBeUndefined();

    // Sign in as user-2, then switch directly to user-3
    queryClient.setQueryData(["sample"], "bob-secret");
    mockUser("user-2");
    rerender(
      <QueryClientProvider client={queryClient}>
        <SessionQuerySync />
      </QueryClientProvider>,
    );
    expect(queryClient.getQueryData(["sample"])).toBeUndefined();

    queryClient.setQueryData(["sample"], "bob-fresh");
    mockUser("user-3");
    rerender(
      <QueryClientProvider client={queryClient}>
        <SessionQuerySync />
      </QueryClientProvider>,
    );
    expect(queryClient.getQueryData(["sample"])).toBeUndefined();
  });
});

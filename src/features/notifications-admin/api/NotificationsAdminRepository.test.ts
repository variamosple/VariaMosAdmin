import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { server } from "@/shared/tests/mocks/server";
import {
  queryRecipientRoles,
  searchRecipientUsers,
} from "./NotificationsAdminRepository";

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

const USERS = "/v1/admin/notifications/recipients/users";
const ROLES = "/v1/admin/notifications/recipients/roles";

// The routes of the recipients need only the dispatch permission (FEA-11)
describe("searchRecipientUsers", () => {
  it("searches the typed text, trimmed, in a page of 20", async () => {
    let asked: URLSearchParams | undefined;
    server.use(
      http.get(apiTarget(USERS), ({ request }) => {
        asked = new URL(request.url).searchParams;
        return HttpResponse.json({
          data: [
            { id: "u1", name: "Alice", user: "alice", email: "al•••@x.org" },
          ],
          totalCount: 1,
        });
      }),
    );

    const response = await searchRecipientUsers("  ali ");

    expect(asked?.get("search")).toBe("ali");
    expect(asked?.get("pageNumber")).toBe("1");
    expect(asked?.get("pageSize")).toBe("20");
    expect(response.data).toEqual([
      { id: "u1", name: "Alice", user: "alice", email: "al•••@x.org" },
    ]);
  });

  it("sends no search for an empty text, and never more than 100 characters", async () => {
    const searches: (string | null)[] = [];
    server.use(
      http.get(apiTarget(USERS), ({ request }) => {
        searches.push(new URL(request.url).searchParams.get("search"));
        return HttpResponse.json({ data: [] });
      }),
    );

    await searchRecipientUsers("   ");
    await searchRecipientUsers("a".repeat(150));

    expect(searches).toEqual([null, "a".repeat(100)]);
  });

  it("refuses an account without its identifier", async () => {
    server.use(
      http.get(apiTarget(USERS), () =>
        HttpResponse.json({ data: [{ name: "Alice" }] }),
      ),
    );

    const response = await searchRecipientUsers("a");

    expect(response.errorCode).toBeTruthy();
  });
});

describe("queryRecipientRoles", () => {
  it("reads the roles in one page of 100", async () => {
    let asked: URLSearchParams | undefined;
    server.use(
      http.get(apiTarget(ROLES), ({ request }) => {
        asked = new URL(request.url).searchParams;
        return HttpResponse.json({
          data: [{ id: 1, name: "Administrator" }],
          totalCount: 1,
        });
      }),
    );

    const response = await queryRecipientRoles();

    expect(asked?.get("pageSize")).toBe("100");
    expect(response.data).toEqual([{ id: 1, name: "Administrator" }]);
    expect(response.totalCount).toBe(1);
  });

  it("gives the message of a refused request", async () => {
    server.use(
      http.get(apiTarget(ROLES), () =>
        HttpResponse.json(
          { errorCode: 403, message: "You are not allowed." },
          { status: 403 },
        ),
      ),
    );

    const response = await queryRecipientRoles();

    expect(response.errorCode).toBe(403);
  });
});

import { HttpResponse, http } from "msw";
import { AppConfig } from "@/shared/infrastructure/AppConfig";

const apiTarget = (path: string) => {
  const base = AppConfig.ADMIN_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

const languagesApiTarget = (path: string) => {
  const base = AppConfig.LANGUAGES_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

const projectsApiTarget = (path: string) => {
  const base = AppConfig.PROJECTS_API_URL || "";
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
};

interface LanguageRequestBody {
  id?: number;
  name?: string;
  type?: string;
  stateAccept?: string;
}

interface ProjectRequestBody {
  // vms_projects names a project by a text id
  id?: string;
  name?: string;
  description?: string;
}

interface ModelRequestBody {
  id?: string;
  name?: string;
  description?: string;
}

export const handlers = [
  // Read by the application at start-up (EV-87 lot 2)
  http.get(apiTarget("/v1/configurations/public"), () =>
    HttpResponse.json({ data: { siteName: "VariaMos" } }),
  ),
  // Read by the pages that show times: no time zone chosen (EV-115 lot C)
  http.get(apiTarget("/auth/my-account/preferences"), () =>
    HttpResponse.json({ data: { timeZone: null, updatedAt: null } }),
  ),
  // Sent after a sign-in: the account already has a country (EV-90)
  http.put(apiTarget("/auth/my-account/default-country"), () =>
    HttpResponse.json({ data: { saved: false } }),
  ),
  http.get(apiTarget("/v1/metrics"), () => {
    return HttpResponse.json({
      data: [
        { title: "Metric One", type: "line" },
        { title: "Metric Two", type: "geo" },
      ],
    });
  }),

  // Bug Tracker Handlers
  http.get(apiTarget("/bugs"), () => {
    return HttpResponse.json({
      data: [
        {
          id: "1",
          title: "Bug One",
          description: "First bug description",
          priority: "high",
          category: "frontend",
          status: "open",
        },
        {
          id: "2",
          title: "Bug Two",
          description: "Second bug description",
          priority: "low",
          category: "backend",
          status: "open",
        },
      ],
    });
  }),

  http.post(apiTarget("/bugs"), () => {
    return HttpResponse.json({
      data: {
        id: "new-bug",
        title: "New Bug",
        description: "New bug description",
        priority: "high",
        category: "frontend",
        status: "open",
      },
    });
  }),

  http.get(apiTarget("/bugs/repos"), () => {
    return HttpResponse.json({
      data: ["repo-a", "repo-b"],
    });
  }),

  http.get(apiTarget("/bugs/assignable-users"), () => {
    return HttpResponse.json({
      data: [
        { id: "admin-1", name: "Ana" },
        { id: "admin-2", name: "Ben" },
      ],
    });
  }),

  http.put(apiTarget("/bugs/:bugId/assignees"), async ({ request }) => {
    const { userIds } = (await request.json()) as { userIds: string[] };
    const names: Record<string, string> = {
      "admin-1": "Ana",
      "admin-2": "Ben",
    };
    return HttpResponse.json({
      data: userIds.map((id) => ({ id, name: names[id] ?? id })),
    });
  }),

  http.get(apiTarget("/bugs/categories"), () => {
    return HttpResponse.json({
      data: ["cat-1", "cat-2"],
    });
  }),

  http.get(apiTarget("/bugs/local"), () => {
    return HttpResponse.json({
      data: [
        {
          id: "local-1",
          title: "Local Bug",
          description: "Desc",
          priority: "medium",
          category: "frontend",
          status: "pending",
        },
      ],
    });
  }),

  http.post(apiTarget("/bugs/:bugId/status"), () => {
    return HttpResponse.json({
      data: { id: "1" },
    });
  }),

  http.post(apiTarget("/bugs/:bugId/notes"), () => {
    return HttpResponse.json({
      data: true,
    });
  }),

  http.get(apiTarget("/bugs/:bugId/notes"), () => {
    return HttpResponse.json({
      data: [],
    });
  }),

  http.post(apiTarget("/bugs/:id/reject"), () => {
    return HttpResponse.json({
      data: { id: "1" },
    });
  }),

  http.post(apiTarget("/bugs/:id/restore"), () => {
    return HttpResponse.json({
      data: { id: "1" },
    });
  }),

  http.post(apiTarget("/bugs/sync"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  http.post(apiTarget("/bugs/:bugId/attachments"), () => {
    return HttpResponse.json({
      data: {
        id: "2",
        filePath: "/path/to/att2.png",
        fileType: "image/png",
        bugId: "123",
      },
    });
  }),

  http.delete(apiTarget("/bugs/attachments/:attachmentId"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  // User Management Handlers
  http.get(apiTarget("/v1/users"), () => {
    return HttpResponse.json({
      data: [
        {
          id: "123",
          user: "john_doe",
          name: "John Doe",
          email: "john@example.com",
          isEnabled: true,
          isDeleted: false,
          createdAt: new Date("2026-07-20T22:00:00.000Z"),
        },
      ],
    });
  }),

  http.get(apiTarget("/v1/users/:userId"), ({ params }) => {
    return HttpResponse.json({
      data: {
        id: params.userId,
        user: "john_doe",
        name: "John Doe",
        email: "john@example.com",
        isEnabled: true,
        isDeleted: false,
        createdAt: new Date("2026-07-20T22:00:00.000Z"),
      },
    });
  }),

  http.put(apiTarget("/v1/users/:userId/disable"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  http.put(apiTarget("/v1/users/:userId/enable"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  http.delete(apiTarget("/v1/users/:userId"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  http.post(apiTarget("/v1/users/:userId/recovery-link"), () => {
    return HttpResponse.json({
      data: { recoveryUrl: "http://example.com/recovery" },
    });
  }),

  http.get(apiTarget("/v1/users/:userId/mfa"), () => {
    return HttpResponse.json({ data: { enabled: false } });
  }),

  http.delete(apiTarget("/v1/users/:userId/mfa"), () => {
    return HttpResponse.json({ data: { emailSent: true } });
  }),

  http.get(apiTarget("/v1/users/:userId/roles"), () => {
    return HttpResponse.json({
      data: [
        { id: 1, name: "Admin" },
        { id: 2, name: "User" },
      ],
    });
  }),

  http.get(apiTarget("/v1/users/:userId/roles/details"), () => {
    return HttpResponse.json({
      data: [{ id: 1, name: "Admin" }],
    });
  }),

  http.post(apiTarget("/v1/users/:userId/roles"), () => {
    return HttpResponse.json({
      data: { userId: "123", roleId: 1 },
    });
  }),

  http.delete(apiTarget("/v1/users/:userId/roles/:roleId"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  // Role Management Handlers
  http.get(apiTarget("/v1/roles"), () => {
    return HttpResponse.json({
      data: [
        { id: 1, name: "Admin" },
        { id: 2, name: "User" },
      ],
    });
  }),

  http.post(apiTarget("/v1/roles"), () => {
    return HttpResponse.json({
      data: { id: 3, name: "NewRole" },
    });
  }),

  http.get(apiTarget("/v1/roles/:roleId"), ({ params }) => {
    return HttpResponse.json({
      data: { id: Number(params.roleId) || 1, name: "Admin" },
    });
  }),

  http.put(apiTarget("/v1/roles/:roleId"), ({ params }) => {
    return HttpResponse.json({
      data: { id: Number(params.roleId) || 1, name: "Admin" },
    });
  }),

  http.delete(apiTarget("/v1/roles/:roleId"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  // Role Permission Handlers
  http.get(apiTarget("/v1/roles/:roleId/permissions"), () => {
    return HttpResponse.json({
      data: [
        { id: 1, name: "READ_PRIVILEGES" },
        { id: 2, name: "WRITE_PRIVILEGES" },
      ],
    });
  }),

  http.post(apiTarget("/v1/roles/:roleId/permissions"), () => {
    return HttpResponse.json({
      data: { roleId: 123, permissionId: 42 },
    });
  }),

  http.delete(apiTarget("/v1/roles/:roleId/permissions/:permissionId"), () => {
    return HttpResponse.json({
      data: null,
    });
  }),

  // Metrics (Visits)
  http.post(apiTarget("/v1/visits"), () => {
    return HttpResponse.json({ data: null });
  }),

  // Languages Management
  http.get(languagesApiTarget("/v1/admin/languages"), () => {
    return HttpResponse.json({
      data: [
        {
          id: 1,
          name: "English",
          type: "DSL",
          stateAccept: "ACTIVE",
        },
        {
          id: 2,
          name: "Spanish",
          type: "DSL",
          stateAccept: "PENDING",
        },
      ],
    });
  }),

  http.delete(languagesApiTarget("/v1/admin/languages/:languageId"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.put(
    languagesApiTarget("/v1/admin/languages/:languageId"),
    async ({ request }) => {
      const body = (await request.json()) as LanguageRequestBody;
      return HttpResponse.json({
        data: {
          id: body.id ?? 1,
          name: body.name || "English",
          type: body.type || "DSL",
          stateAccept: body.stateAccept || "ACTIVE",
        },
      });
    },
  ),

  // Permission Management
  http.get(apiTarget("/v1/permissions"), () => {
    return HttpResponse.json({
      data: [
        { id: 1, name: "READ_PRIVILEGES", label: "Read" },
        { id: 2, name: "WRITE_PRIVILEGES", label: "Write" },
      ],
    });
  }),

  // Microservices Management
  http.get(apiTarget("/v1/micro-services"), () => {
    return HttpResponse.json({
      data: [
        {
          id: "1",
          name: "Service A",
          status: "running",
          url: "http://service-a",
        },
        {
          id: "2",
          name: "Service B",
          status: "stopped",
          url: "http://service-b",
        },
      ],
    });
  }),

  http.get(apiTarget("/v1/microservices"), () => {
    return HttpResponse.json({
      data: [
        {
          id: "1",
          name: "Service A",
          status: "running",
          url: "http://service-a",
        },
        {
          id: "2",
          name: "Service B",
          status: "stopped",
          url: "http://service-b",
        },
      ],
    });
  }),

  http.put(apiTarget("/v1/micro-services/:microserviceId/start"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.post(apiTarget("/v1/microservices/:microserviceId/start"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.put(apiTarget("/v1/micro-services/:microserviceId/restart"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.post(apiTarget("/v1/microservices/:microserviceId/restart"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.put(apiTarget("/v1/micro-services/:microserviceId/stop"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.post(apiTarget("/v1/microservices/:microserviceId/stop"), () => {
    return HttpResponse.json({ data: null });
  }),

  // Projects Management
  http.get(projectsApiTarget("/v1/admin/projects"), () => {
    return HttpResponse.json({
      data: [
        { id: "1", name: "Project One", description: "First project" },
        { id: "2", name: "Project Two", description: "Second project" },
      ],
    });
  }),

  http.get(projectsApiTarget("/v1/projects"), () => {
    return HttpResponse.json({
      data: [
        { id: "1", name: "Project One", description: "First project" },
        { id: "2", name: "Project Two", description: "Second project" },
      ],
    });
  }),

  http.put(
    projectsApiTarget("/v1/admin/projects/:projectId"),
    async ({ request }) => {
      const body = (await request.json()) as ProjectRequestBody;
      return HttpResponse.json({ data: body });
    },
  ),

  http.put(
    projectsApiTarget("/v1/projects/:projectId"),
    async ({ request }) => {
      const body = (await request.json()) as ProjectRequestBody;
      return HttpResponse.json({ data: body });
    },
  ),

  http.delete(projectsApiTarget("/v1/admin/projects/:projectId"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.delete(projectsApiTarget("/v1/projects/:projectId"), () => {
    return HttpResponse.json({ data: null });
  }),

  // Models Management
  http.get(projectsApiTarget("/v1/admin/models"), () => {
    return HttpResponse.json({
      data: [
        {
          id: "1",
          name: "Model One",
          description: "First model",
          languageId: 1,
          projectId: "p1",
        },
        {
          id: "2",
          name: "Model Two",
          description: "Second model",
          languageId: 1,
          projectId: "p1",
        },
      ],
    });
  }),

  http.get(projectsApiTarget("/v1/models"), () => {
    return HttpResponse.json({
      data: [
        {
          id: "1",
          name: "Model One",
          description: "First model",
          languageId: 1,
          projectId: "p1",
        },
        {
          id: "2",
          name: "Model Two",
          description: "Second model",
          languageId: 1,
          projectId: "p1",
        },
      ],
    });
  }),

  http.put(
    projectsApiTarget("/v1/admin/models/:modelId"),
    async ({ request }) => {
      const body = (await request.json()) as ModelRequestBody;
      return HttpResponse.json({ data: body });
    },
  ),

  http.put(projectsApiTarget("/v1/models/:modelId"), async ({ request }) => {
    const body = (await request.json()) as ModelRequestBody;
    return HttpResponse.json({ data: body });
  }),

  http.delete(projectsApiTarget("/v1/admin/models/:modelId"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.delete(projectsApiTarget("/v1/models/:modelId"), () => {
    return HttpResponse.json({ data: null });
  }),

  // Auth & Countries Handlers
  http.get(apiTarget("/auth/session-info"), () => {
    return HttpResponse.json({
      data: {
        user: {
          id: "1",
          user: "johndoe",
          name: "John Doe",
          email: "john@example.com",
          roles: ["Admin"],
          permissions: ["READ_PRIVILEGES"],
        },
      },
    });
  }),

  http.post(apiTarget("/auth/forgot-password"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.get(apiTarget("/auth/password-policy"), () => {
    return HttpResponse.json({
      data: {
        minLength: 8,
        maxLength: 64,
        requireUppercase: true,
        requireLowercase: true,
        requireNumbers: true,
        requireSpecial: true,
      },
    });
  }),

  http.post(apiTarget("/auth/verify-token"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.post(apiTarget("/auth/reset-password"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.get(apiTarget("/auth/my-account"), () => {
    return HttpResponse.json({
      data: {
        id: "1",
        user: "johndoe",
        name: "John Doe",
        email: "john@example.com",
        countryCode: "US",
        countryName: "United States",
      },
    });
  }),

  http.put(apiTarget("/auth/my-account/information"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.put(apiTarget("/auth/password-update"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.post(apiTarget("/auth/sign-out-everywhere"), () =>
    HttpResponse.json({ transactionId: "signOutEverywhere" }),
  ),

  http.delete(apiTarget("/auth/mfa/trusted-devices"), () =>
    HttpResponse.json({
      transactionId: "forgetTrustedDevices",
      data: { removed: 1 },
    }),
  ),
  http.get(apiTarget("/auth/mfa"), () => {
    return HttpResponse.json({
      data: { available: true, enabled: false, recoveryCodesRemaining: 0 },
    });
  }),

  http.post(apiTarget("/auth/redirects"), () => {
    return HttpResponse.json({ data: null });
  }),

  http.get(apiTarget("/v1/countries"), () => {
    return HttpResponse.json({
      data: [
        {
          code: "US",
          name: "United States",
          latitude: 37.0902,
          longitude: -95.7129,
        },
        { code: "FR", name: "France", latitude: 46.2276, longitude: 2.2137 },
      ],
    });
  }),
];

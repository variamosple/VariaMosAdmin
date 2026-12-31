const PREFERENCES_ALL = ["preferences"] as const;
const TIME_ZONE_KEY = ["preferences", "time-zone"] as const;
const PASSWORD_POLICY_KEY = ["auth", "password-policy"] as const;
const MFA_ALL = ["mfa"] as const;
const MFA_ME_KEY = ["mfa", "status", "me"] as const;
const SERVICE_SETTINGS_ALL = ["service-settings"] as const;
const COUNTRIES_KEY = ["lookups", "countries"] as const;
const BUG_REPOS_KEY = ["lookups", "bug-repos"] as const;
const BUG_CATEGORIES_KEY = ["lookups", "bug-categories"] as const;
const ROLES_LOOKUP_ALL = ["lookups", "roles"] as const;
const ROLE_CHOICES_KEY = ["lookups", "roles", "choices"] as const;
const RECIPIENT_ROLES_KEY = ["lookups", "roles", "recipients"] as const;
const USERS_LIST_ALL = ["users", "list"] as const;
const ROLES_LIST_ALL = ["roles", "list"] as const;
const PERMISSIONS_LIST_ALL = ["permissions", "list"] as const;
const LANGUAGES_LIST_ALL = ["languages", "list"] as const;
const PROJECTS_LIST_ALL = ["projects", "list"] as const;
const MODELS_LIST_ALL = ["models", "list"] as const;
const MICROSERVICES_LIST_ALL = ["microservices", "list"] as const;
const BUGS_ALL = ["bugs"] as const;
const JOURNAL_ACTIVITY_ALL = ["journal", "activity"] as const;
const JOURNAL_ACCESS_ALL = ["journal", "access"] as const;

/**
 * Centralized query key factories for consistent caching and invalidation.
 * Zero-argument factories return module-level constants so referential
 * equality stays stable across renders.
 */
export const queryKeys = {
  preferences: {
    all: PREFERENCES_ALL,
    timeZone: () => TIME_ZONE_KEY,
  },
  auth: {
    passwordPolicy: () => PASSWORD_POLICY_KEY,
  },
  mfa: {
    all: MFA_ALL,
    status: (userId?: string) =>
      userId ? (["mfa", "status", userId] as const) : MFA_ME_KEY,
  },
  serviceSettings: {
    all: SERVICE_SETTINGS_ALL,
    byService: (serviceName: string) =>
      ["service-settings", serviceName] as const,
    configs: (serviceName: string) =>
      ["service-settings", serviceName, "configs"] as const,
    auditLogs: (serviceName: string) =>
      ["service-settings", serviceName, "audit-logs"] as const,
  },
  lookups: {
    countries: () => COUNTRIES_KEY,
    bugRepos: () => BUG_REPOS_KEY,
    bugCategories: () => BUG_CATEGORIES_KEY,
    rolesAll: ROLES_LOOKUP_ALL,
    roleChoices: () => ROLE_CHOICES_KEY,
    recipientRoles: () => RECIPIENT_ROLES_KEY,
  },
  users: {
    listAll: USERS_LIST_ALL,
    roles: (userId: string) => ["users", userId, "roles"] as const,
    roleDetails: (userId: string) => ["users", userId, "role-details"] as const,
  },
  roles: {
    listAll: ROLES_LIST_ALL,
    permissions: (roleId: string) => ["roles", roleId, "permissions"] as const,
  },
  permissions: {
    listAll: PERMISSIONS_LIST_ALL,
  },
  languages: {
    listAll: LANGUAGES_LIST_ALL,
  },
  projects: {
    listAll: PROJECTS_LIST_ALL,
  },
  models: {
    listAll: MODELS_LIST_ALL,
  },
  microservices: {
    listAll: MICROSERVICES_LIST_ALL,
  },
  bugs: {
    all: BUGS_ALL,
    list: (tab: string, filterKey: string, pageNumber: number) =>
      ["bugs", "list", tab, filterKey, pageNumber] as const,
  },
  journal: {
    activityAll: JOURNAL_ACTIVITY_ALL,
    accessAll: JOURNAL_ACCESS_ALL,
  },
  metrics: {
    byPeriod: (fromDate: string, toDate: string, timeZone: string) =>
      ["metrics", fromDate, toDate, timeZone] as const,
  },
} as const;

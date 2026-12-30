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
} as const;

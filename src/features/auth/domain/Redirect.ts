import { safeRedirectOf } from "@/shared/domain/SafeRedirect";

// Already a web address: the query was encoded once, and is read as it is
const WEB_ADDRESS = /^https?:/i;

/**
 * The page to go back to, from the redirectTo of the sign-in address
 * (FRS-08). AuthWrapper of the library encodes it once since 0.16, but the
 * applications still on 0.0.x (PLE, laboratory, languages) encode it twice
 * and send their users here: a value still encoded is decoded once more, and
 * a value that cannot be decoded (a lone "%") is kept as it is instead of
 * breaking the page. Keep it until they all use 0.16.
 */
export const redirectToOf = (value: string | null | undefined) => {
  if (!value) return undefined;
  if (WEB_ADDRESS.test(value)) return safeRedirectOf(value);
  try {
    return safeRedirectOf(decodeURIComponent(value));
  } catch {
    return safeRedirectOf(value);
  }
};

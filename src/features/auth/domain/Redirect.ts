/**
 * The address to go to after sign-in, or undefined when it is not a web
 * address. The API accepts any address whose origin reads "null", which
 * includes javascript: and data: ones: assigned to the location, a
 * javascript: address runs its script on this site.
 */
export const safeRedirectOf = (url: string | null | undefined) => {
  if (!url) return undefined;
  try {
    const { protocol } = new URL(url, window.location.href);
    return protocol === "http:" || protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
};

// Already a web address: the query was encoded once, and is read as it is
const WEB_ADDRESS = /^https?:/i;

/**
 * The page to go back to, from the redirectTo of the sign-in address
 * (FRS-08). AuthWrapper of the library encodes it twice, other links once:
 * a value still encoded is decoded once more, and a value that cannot be
 * decoded (a lone "%") is kept as it is instead of breaking the page.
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

/**
 * The address to go to (after sign-in, or asked by another page), or
 * undefined when it is not a web address. The admin API keeps only web
 * addresses of allowed sites (isAllowedRedirect); this check stays for any
 * other source: assigned to the location, a javascript: address runs its
 * script on this site (FRS-19).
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

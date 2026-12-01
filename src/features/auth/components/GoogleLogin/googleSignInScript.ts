export const GOOGLE_SIGN_IN_SCRIPT = "https://accounts.google.com/gsi/client";

/**
 * Adds the Google sign-in script once, from the pages that show its button,
 * instead of loading it on every page of the administration (ADM-N45).
 * Gives the script, added now or by an earlier page, to wait for its load.
 */
export function loadGoogleSignInScript(
  doc: Document = document,
): HTMLScriptElement {
  const added = doc.querySelector<HTMLScriptElement>(
    `script[src="${GOOGLE_SIGN_IN_SCRIPT}"]`,
  );
  if (added) return added;
  const script = doc.createElement("script");
  script.src = GOOGLE_SIGN_IN_SCRIPT;
  script.async = true;
  doc.head.appendChild(script);
  return script;
}

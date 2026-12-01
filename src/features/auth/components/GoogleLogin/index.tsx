import { type FC, useEffect, useRef } from "react";
import { AppConfig } from "@/shared/infrastructure/AppConfig";
import { loadGoogleSignInScript } from "./googleSignInScript";

/**
 * Height of the "large" Google button, kept from the first render: the
 * script is added by this component, so the button appears after the form,
 * and its arrival pushed the centered form up under a click on "Sign in".
 */
const GOOGLE_BUTTON_HEIGHT_PX = 40;

interface GoogleLoginProps {
  text?: "signin_with" | "signup_with";
}

/**
 * The Google sign-in button. Without a client id, Google sign-in is off (the
 * development kit): nothing is drawn and the script of Google is not loaded
 * (FRS-12).
 */
export const GoogleLogin: FC<GoogleLoginProps> = ({ text = "signin_with" }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isOn = Boolean(AppConfig.GOOGLE.CLIENT_ID);

  useEffect(() => {
    if (!isOn) return;

    const initializeGoogleSignIn = () => {
      const google = window.google;
      if (!google) return;

      const element = containerRef.current;
      if (!element) return;

      google.accounts.id.initialize({
        client_id: AppConfig.GOOGLE.CLIENT_ID,
        context: "signin",
        ux_mode: "redirect",
        login_uri: AppConfig.GOOGLE.REDIRECT_URI,
      });

      google.accounts.id.renderButton(element, {
        theme: "outline",
        type: "standard",
        text,
        shape: "rectangular",
        size: "large",
        width: "300",
        locale: "en",
        logo_alignment: "left",
      });
    };

    if (window.google?.accounts?.id) {
      initializeGoogleSignIn();
      return;
    }
    // The Google script is added by the first page that shows the button:
    // the button is drawn when it has loaded, if the page is still shown. A
    // script that never loads (blocked, offline) leaves nothing running
    const script = loadGoogleSignInScript();
    script.addEventListener("load", initializeGoogleSignIn);
    return () => script.removeEventListener("load", initializeGoogleSignIn);
  }, [text, isOn]);

  if (!isOn) return null;
  return (
    <div
      ref={containerRef}
      data-testid="google-signin-container"
      className="g_id_signin"
      data-locale="en"
      style={{ colorScheme: "normal", minHeight: GOOGLE_BUTTON_HEIGHT_PX }}
    />
  );
};

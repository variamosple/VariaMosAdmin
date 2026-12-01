import type { ResponseModel } from "@variamosple/variamos-components";
import { type FC, useCallback, useEffect, useRef, useState } from "react";
import { Alert, Spinner } from "react-bootstrap";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ErrorCodes, isErrorCode } from "@/shared/api/errorCodes";
import { SYSTEM_ERROR_MESSAGE } from "@/shared/api/errorMessages";
import { LoadProblem } from "@/shared/components/LoadProblem";
import { usePageTitle } from "@/shared/hooks/usePageTitle";
import {
  resetPassword,
  verifyPasswordResetToken,
} from "../../api/AuthRepository";
import { ResetPasswordForm } from "../../components/ResetPasswordForm";

// How long the success stays shown before the sign-in page
const BACK_TO_SIGN_IN_MS = 3000;

/** What the check of the link gave: still checking, refused, valid, or no answer. */
type LinkCheck =
  | { state: "checking" }
  | { state: "refused" }
  | { state: "valid" }
  | { state: "failed"; message: string };

/**
 * Whether the admin refused the link itself (unknown, expired or used),
 * as opposed to a failure to check it: network, restart, too many requests.
 */
const isRefusedLink = ({ errorCode }: ResponseModel<void>) =>
  isErrorCode(errorCode, ErrorCodes.INVALID_INPUT) ||
  isErrorCode(errorCode, ErrorCodes.ENTITY_NOT_FOUND) ||
  errorCode === 400 ||
  errorCode === 404;

const linkCheckOf = (response: ResponseModel<void>): LinkCheck => {
  if (!response.errorCode) return { state: "valid" };
  if (isRefusedLink(response)) return { state: "refused" };
  return {
    state: "failed",
    message: response.message || SYSTEM_ERROR_MESSAGE,
  };
};

/**
 * Checks the reset link, again on "Retry" (FRS-05). A failure to check is
 * not a dead link: it says so, and the link can be checked again.
 */
const useLinkCheck = (token: string | null) => {
  const [check, setCheck] = useState<LinkCheck>({ state: "checking" });
  // The last check asked: an answer for a page left, or for a check
  // replaced by "Retry", is dropped
  const latestRef = useRef(0);

  const runCheck = useCallback(() => {
    latestRef.current += 1;
    const request = latestRef.current;
    if (!token) {
      setCheck({ state: "refused" });
      return;
    }
    setCheck({ state: "checking" });
    void verifyPasswordResetToken(token)
      .then(linkCheckOf)
      .catch(
        (): LinkCheck => ({ state: "failed", message: SYSTEM_ERROR_MESSAGE }),
      )
      .then((result) => {
        if (request === latestRef.current) setCheck(result);
      });
  }, [token]);

  useEffect(() => {
    runCheck();
    return () => {
      latestRef.current += 1;
    };
  }, [runCheck]);

  return { check, retry: runCheck };
};

export const ResetPasswordPage: FC = () => {
  usePageTitle("Reset password");
  const [message, setMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const { check, retry } = useLinkCheck(token);

  // The way back to sign in after a success, dropped when leaving the page
  const backToSignInRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(backToSignInRef.current), []);

  const navigate = useNavigate();

  const handleSubmit = async (password: string) => {
    setIsLoading(true);
    setError(null);
    setMessage(null);

    if (!token) {
      setError("Token is missing.");
      setIsLoading(false);
      return;
    }

    try {
      const response = await resetPassword(token, password);
      if (isErrorCode(response.errorCode, ErrorCodes.PASSWORD_REUSED)) {
        setError("New password must be different from the current one.");
      } else if (response.errorCode) {
        setError(
          response.message || "Error modifying password. Please try again.",
        );
      } else {
        setMessage("Your password has been reset successfully !");
        backToSignInRef.current = setTimeout(() => {
          void navigate("/login");
        }, BACK_TO_SIGN_IN_MS);
      }
    } catch {
      setError("Error modifying password. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Checking the link, a refused link, a failed check, the password changed,
  // or the form
  let view: LinkCheck["state"] | "done" | "form" = check.state;
  if (check.state === "valid") view = message ? "done" : "form";

  return (
    <div
      className="d-flex flex-column align-items-center gap-3 p-4 rounded-2 dark-container"
      style={{ width: 350 }}
      data-bs-theme="dark"
    >
      <img
        src="./images/VariaMosLogo.webp"
        width={1200}
        height={245}
        alt="Variamos logo"
        className="img-fluid"
      />

      <div className="w-100 text-center">
        <h4 className="text-light mb-2">Reset Password</h4>
      </div>

      {view === "checking" && (
        <div className="text-center my-3">
          <Spinner animation="border" variant="light" size="sm" />
          <p className="text-body-secondary small mt-2">
            Checking link validity...
          </p>
        </div>
      )}
      {check.state === "failed" && (
        <div className="w-100 small">
          <LoadProblem
            problem={{ message: check.message }}
            item="link"
            onRetry={retry}
          />
        </div>
      )}
      {view === "refused" && (
        <div className="w-100 text-center">
          <Alert variant="danger" className="w-100 small mb-3">
            This password reset link is invalid, has expired, or has already
            been used.
          </Alert>
          <Link to="/forgot-password" className="text-decoration-none">
            Request a new link
          </Link>
        </div>
      )}
      {view === "done" && (
        <div className="w-100 text-center">
          <Alert variant="success" className="w-100 small mb-3">
            {message}
          </Alert>
          <Link to="/login" className="text-decoration-none">
            Back to sign in
          </Link>
        </div>
      )}
      {view === "form" && (
        <>
          <div className="w-100 text-center">
            <p className="text-body-secondary small">
              Enter your new password to reset your account credentials.
            </p>
          </div>
          {error ? (
            <Alert variant="danger" className="w-100 small">
              {error}
            </Alert>
          ) : null}
          <ResetPasswordForm
            onSubmitPassword={handleSubmit}
            isLoading={isLoading}
          />
        </>
      )}
    </div>
  );
};

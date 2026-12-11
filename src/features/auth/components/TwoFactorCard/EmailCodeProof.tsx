import { type FC, useState } from "react";
import { Button, Form, Spinner } from "react-bootstrap";
import { sendMfaEmailCode } from "../../api/MfaRepository";
import type { MfaEmailCodePurpose, MfaEmailCodeSent } from "../../domain/Mfa";

// The code mailed to an account without a password, its proof (AUTH-06)
export const useEmailCode = (setError: (message?: string) => void) => {
  const [emailCode, setEmailCode] = useState("");
  const [sent, setSent] = useState<MfaEmailCodeSent>();
  const [isSending, setIsSending] = useState(false);

  const reset = () => {
    setEmailCode("");
    setSent(undefined);
  };

  const send = (purpose: MfaEmailCodePurpose) => {
    setIsSending(true);
    setError(undefined);
    void sendMfaEmailCode(purpose)
      .then((response) => {
        if (response.errorCode || !response.data) {
          setError(response.message || "Could not send the code by email.");
        } else {
          setSent(response.data);
        }
      })
      .finally(() => setIsSending(false));
  };

  return { emailCode, setEmailCode, sent, isSending, send, reset };
};

type EmailCode = ReturnType<typeof useEmailCode>;

/**
 * The proof of an account without a password (AUTH-06): a code mailed to
 * its address, asked here, then typed.
 */
export const EmailCodeProof: FC<{
  emailCode: EmailCode;
  purpose: MfaEmailCodePurpose;
}> = ({ emailCode, purpose }) => {
  const { sent, isSending } = emailCode;
  if (!sent) {
    return (
      <>
        <p>
          Your account has no password: it signs in with Google. To confirm it
          is you, we send a code to its email address.
        </p>
        <Button
          variant="outline-primary"
          onClick={() => emailCode.send(purpose)}
          disabled={isSending}
        >
          {isSending ? <Spinner animation="border" size="sm" /> : null} Email me
          a code
        </Button>
      </>
    );
  }
  return (
    <>
      <p role="status">
        We sent a code to <strong>{sent.sentTo}</strong>. It works for{" "}
        {Math.max(1, Math.round(sent.validForSeconds / 60))} minutes.
      </p>
      <Form.Group controlId={`mfa-email-code-${purpose}`}>
        <Form.Label>Code from the email</Form.Label>
        <Form.Control
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={16}
          value={emailCode.emailCode}
          onChange={(e) => emailCode.setEmailCode(e.target.value)}
          required
        />
      </Form.Group>
      <Button
        variant="link"
        size="sm"
        className="p-0"
        onClick={() => emailCode.send(purpose)}
        disabled={isSending}
      >
        Send another code
      </Button>
    </>
  );
};

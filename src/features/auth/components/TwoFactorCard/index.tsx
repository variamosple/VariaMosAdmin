import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DialogErrorBoundary,
  isUnsavedInput,
  type ResponseModel,
  useDiscardConfirmation,
} from "@variamosple/variamos-components";
import { QRCodeSVG } from "qrcode.react";
import { type FC, type SubmitEvent, useCallback, useId, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Form,
  Modal,
  Spinner,
} from "react-bootstrap";
import { ErrorCodes } from "@/shared/api/errorCodes";
import { queryKeys } from "@/shared/api/queryKeys";
import { ClosingFooter } from "@/shared/components/FormModal/ClosingFooter";
import {
  ApiQueryError,
  unwrapQueryResponse,
} from "@/shared/infrastructure/queryClient";
import {
  confirmMfaEnrollment,
  disableMfa,
  forgetTrustedDevices,
  getMfaStatus,
  startMfaEnrollment,
} from "../../api/MfaRepository";
import type {
  MfaEnrollment,
  MfaProof,
  MfaProofKind,
  MfaStatus,
} from "../../domain/Mfa";
import { EmailCodeProof, useEmailCode } from "./EmailCodeProof";

/** Refused to a guest or without my-account rights: nothing to show. */
const isRefused = (errorCode?: number | string | null) =>
  errorCode === 403 || errorCode === ErrorCodes.FORBIDDEN;

type Load = "loading" | "ready" | "failed" | "refused";

// What the card says of the two-factor authentication of the account
const statusText = (status: MfaStatus | null, load: Load) => {
  if (status === null) {
    return load === "failed"
      ? "Two-factor authentication could not be loaded."
      : "Loading…";
  }
  if (!status.available) {
    return "Two-factor authentication is not available yet.";
  }
  if (status.enabled) {
    return `A code from your authenticator app is asked at sign-in. ${status.recoveryCodesRemaining} recovery code(s) left.`;
  }
  return status.proof === "email"
    ? "Ask for a code from an authenticator app at sign-in, after Google."
    : "Ask for a code from an authenticator app at sign-in, on top of your password.";
};

type Step =
  | { name: "closed" }
  | { name: "password" }
  | { name: "scan"; enrollment: MfaEnrollment }
  | { name: "codes"; recoveryCodes: string[] }
  | { name: "disable" };

// The button that confirms the step: the password, the scan, or turning off
const submitLabelOf = (step: Step["name"]) => {
  if (step === "password") return "Continue";
  return step === "scan" ? "Turn on" : "Turn off";
};

// How long the address of the recovery codes file stays valid after the click
const RECOVERY_FILE_KEPT_MS = 10_000;

/** Saves the recovery codes as a text file. */
const downloadCodes = (codes: string[]) => {
  const blob = new Blob(
    [`VariaMos recovery codes (each one works once)\n\n${codes.join("\n")}\n`],
    { type: "text/plain" },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "variamos-recovery-codes.txt";
  // Some browsers start the download after the click returns: the address
  // stays valid a while, or the file may never be written (FRS-17)
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, RECOVERY_FILE_KEPT_MS);
};

// The two-factor state of the account, read again after each change
const useMfaStatus = () => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.mfa.status(),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await getMfaStatus(signal),
        "Could not read the two-factor authentication status.",
      );
      if (!response.data) {
        throw new ApiQueryError(
          "Could not read the two-factor authentication status.",
          500,
        );
      }
      return response.data;
    },
    staleTime: 0,
  });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.mfa.all });
  }, [queryClient]);

  const retry = () => {
    void query.refetch();
  };

  let load: Load = "loading";
  if (query.isSuccess) {
    load = "ready";
  } else if (query.isError) {
    load =
      query.error instanceof ApiQueryError && isRefused(query.error.errorCode)
        ? "refused"
        : "failed";
  }

  return {
    status: query.isSuccess ? query.data : null,
    load,
    refresh,
    retry,
  };
};

// The dialog: its step, what is typed, and the request under way
const useMfaSteps = (refresh: () => void, proofKind: MfaProofKind) => {
  const [step, setStep] = useState<Step>({ name: "closed" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const emailCode = useEmailCode(setError);

  const open = (next: Step) => {
    setPassword("");
    setCode("");
    emailCode.reset();
    setError(undefined);
    setStep(next);
  };

  // The password, or the mailed code: the admin says which (AUTH-06)
  const proof = (): MfaProof =>
    proofKind === "email"
      ? { emailCode: emailCode.emailCode.trim() }
      : { password };

  const close = () => {
    open({ name: "closed" });
    refresh();
  };

  const run = <T,>(
    request: Promise<ResponseModel<T>>,
    onSuccess: (data: T | null | undefined) => void,
  ) => {
    setIsBusy(true);
    setError(undefined);
    void request
      .then((response) => {
        if (response.errorCode) {
          setError(response.message);
        } else {
          onSuccess(response.data);
        }
      })
      .finally(() => setIsBusy(false));
  };

  const onStart = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    run(startMfaEnrollment(proof()), (enrollment) => {
      if (enrollment) open({ name: "scan", enrollment });
    });
  };

  const onConfirm = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    run(confirmMfaEnrollment(code.trim()), (result) => {
      open({ name: "codes", recoveryCodes: result?.recoveryCodes ?? [] });
    });
  };

  const onDisable = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    run(disableMfa(proof(), code.trim()), () => close());
  };

  const fields = { password, setPassword, code, setCode };
  return {
    step,
    proofKind,
    emailCode,
    fields,
    error,
    isBusy,
    open,
    close,
    onStart,
    onConfirm,
    onDisable,
  };
};

type MfaSteps = ReturnType<typeof useMfaSteps>;

// Every browser that skips the code asks for it again
const useForgetBrowsers = () => {
  const [isForgetting, setIsForgetting] = useState(false);
  const [forgetMessage, setForgetMessage] = useState<string>();

  const forget = () => {
    setIsForgetting(true);
    void forgetTrustedDevices()
      .then((response) =>
        setForgetMessage(
          response.errorCode
            ? response.message || "Could not forget your browsers."
            : "Done: every browser will ask for the code again.",
        ),
      )
      .finally(() => setIsForgetting(false));
  };

  return { isForgetting, forgetMessage, forget };
};

interface MfaSummaryProps {
  mfa: ReturnType<typeof useMfaStatus>;
  steps: MfaSteps;
  readOnly: boolean;
}

const MfaSummary: FC<MfaSummaryProps> = ({ mfa, steps, readOnly }) => {
  const { status, load } = mfa;
  // Turning it on or off needs my-account::update (FRS-13)
  const canTurn = Boolean(status?.available) && !readOnly;
  return (
    <div className="d-flex justify-content-between align-items-center gap-2">
      <div>
        <Card.Title className="mb-1">
          Two-factor authentication{" "}
          {status ? (
            <Badge bg={status.enabled ? "success" : "secondary"}>
              {status.enabled ? "On" : "Off"}
            </Badge>
          ) : null}
        </Card.Title>
        <Card.Text className="text-muted mb-0">
          {statusText(status, load)}
        </Card.Text>
      </div>
      {load === "failed" && (
        <Button variant="outline-secondary" size="sm" onClick={mfa.retry}>
          Try again
        </Button>
      )}
      {canTurn && status?.enabled ? (
        <Button
          variant="outline-danger"
          size="sm"
          onClick={() => steps.open({ name: "disable" })}
        >
          Turn off
        </Button>
      ) : null}
      {canTurn && !status?.enabled ? (
        <Button size="sm" onClick={() => steps.open({ name: "password" })}>
          Turn on
        </Button>
      ) : null}
    </div>
  );
};

const ForgetBrowsers: FC = () => {
  const { isForgetting, forgetMessage, forget } = useForgetBrowsers();
  return (
    <div className="mt-2 d-flex flex-wrap align-items-center gap-2">
      <Button
        variant="link"
        size="sm"
        className="p-0"
        onClick={forget}
        disabled={isForgetting}
      >
        Ask for the code again on all my browsers
      </Button>
      {forgetMessage ? (
        <span className="small text-muted" role="status">
          {forgetMessage}
        </span>
      ) : null}
    </div>
  );
};

interface StepProps {
  formId: string;
  steps: MfaSteps;
}

const PasswordStep: FC<StepProps> = ({ formId, steps }) => (
  <Form id={formId} onSubmit={steps.onStart}>
    {steps.proofKind === "email" ? (
      <EmailCodeProof emailCode={steps.emailCode} purpose="enrollment" />
    ) : (
      <Form.Group controlId="mfa-password">
        <Form.Label>Confirm your password</Form.Label>
        <Form.Control
          type="password"
          autoComplete="current-password"
          value={steps.fields.password}
          onChange={(e) => steps.fields.setPassword(e.target.value)}
          required
        />
      </Form.Group>
    )}
  </Form>
);

const ScanStep: FC<StepProps & { enrollment: MfaEnrollment }> = ({
  formId,
  steps,
  enrollment,
}) => (
  <Form id={formId} onSubmit={steps.onConfirm}>
    <p>
      Scan this QR code with an authenticator app (Google Authenticator,
      Microsoft Authenticator, Aegis, 2FAS…), then type the code it shows.
    </p>
    <div className="d-flex justify-content-center bg-white p-3 mb-2">
      <QRCodeSVG
        value={enrollment.otpauthUri}
        size={192}
        title="QR code of the authenticator app"
      />
    </div>
    <p className="small text-muted text-break">
      Cannot scan it? Type this key in the app:{" "}
      <code data-testid="mfa-secret">{enrollment.secret}</code>
    </p>
    <Form.Group controlId="mfa-code">
      <Form.Label>Code from the app</Form.Label>
      <Form.Control
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={steps.fields.code}
        onChange={(e) => steps.fields.setCode(e.target.value)}
        required
      />
    </Form.Group>
  </Form>
);

const CodesStep: FC<{ recoveryCodes: string[] }> = ({ recoveryCodes }) => (
  <>
    <Alert variant="warning">
      Two-factor authentication is on. Save these recovery codes now: they will
      not be shown again. Each one lets you sign in once if you lose your phone.
    </Alert>
    <ul
      className="list-unstyled font-monospace row row-cols-2 mb-3"
      data-testid="recovery-codes"
    >
      {recoveryCodes.map((recoveryCode) => (
        <li key={recoveryCode} className="col">
          {recoveryCode}
        </li>
      ))}
    </ul>
    <Button
      variant="outline-primary"
      onClick={() => downloadCodes(recoveryCodes)}
    >
      Download
    </Button>
  </>
);

const DisableStep: FC<StepProps> = ({ formId, steps }) => (
  <Form id={formId} onSubmit={steps.onDisable}>
    {steps.proofKind === "email" ? (
      <div className="mb-3">
        <EmailCodeProof emailCode={steps.emailCode} purpose="disable" />
      </div>
    ) : (
      <Form.Group controlId="mfa-disable-password" className="mb-2">
        <Form.Label>Password</Form.Label>
        <Form.Control
          type="password"
          autoComplete="current-password"
          value={steps.fields.password}
          onChange={(e) => steps.fields.setPassword(e.target.value)}
          required
        />
      </Form.Group>
    )}
    <Form.Group controlId="mfa-disable-code">
      <Form.Label>Code from the app, or a recovery code</Form.Label>
      <Form.Control
        autoComplete="one-time-code"
        maxLength={32}
        value={steps.fields.code}
        onChange={(e) => steps.fields.setCode(e.target.value)}
        required
      />
    </Form.Group>
  </Form>
);

const StepBody: FC<StepProps> = ({ formId, steps }) => {
  const { step } = steps;
  switch (step.name) {
    case "password":
      return <PasswordStep formId={formId} steps={steps} />;
    case "scan":
      return (
        <ScanStep formId={formId} steps={steps} enrollment={step.enrollment} />
      );
    case "codes":
      return <CodesStep recoveryCodes={step.recoveryCodes} />;
    case "disable":
      return <DisableStep formId={formId} steps={steps} />;
    default:
      return null;
  }
};

const StepButton: FC<StepProps> = ({ formId, steps }) => {
  const { step, isBusy } = steps;
  if (step.name === "codes") {
    return <Button onClick={steps.close}>I have saved them</Button>;
  }
  // An account without a password asks for its mailed code first
  const waitsForEmailCode =
    steps.proofKind === "email" &&
    !steps.emailCode.sent &&
    (step.name === "password" || step.name === "disable");
  return (
    <Button
      type="submit"
      form={formId}
      variant={step.name === "disable" ? "danger" : "primary"}
      disabled={isBusy || waitsForEmailCode}
    >
      {isBusy ? (
        <Spinner animation="border" size="sm" />
      ) : (
        submitLabelOf(step.name)
      )}
    </Button>
  );
};

/**
 * Two-factor authentication of one's own account (SPC-2026-10-17-001):
 * turn it on with an authenticator app, keep the recovery codes, turn it
 * off with the password and a code. An account without a password gives a
 * code mailed to it in place of the password (AUTH-06).
 */
export const TwoFactorCard: FC<{ readOnly?: boolean }> = ({
  readOnly = false,
}) => {
  const titleId = useId();
  const stepFormId = useId();
  const mfa = useMfaStatus();
  const steps = useMfaSteps(mfa.refresh, mfa.status?.proof ?? "password");
  const { step } = steps;
  // A typed password or code is dropped only once confirmed (UX-08); the
  // recovery codes step closes by its own button only
  const closing = useDiscardConfirmation({
    holdsInput:
      step.name !== "closed" &&
      step.name !== "codes" &&
      isUnsavedInput(
        {},
        {
          password: steps.fields.password,
          code: steps.fields.code,
          emailCode: steps.emailCode.emailCode,
        },
      ),
    onClose: steps.close,
  });
  const isLocked = step.name === "codes" || steps.isBusy;

  if (mfa.load === "refused") return null;

  return (
    <Card className="mt-3">
      <Card.Body>
        <MfaSummary mfa={mfa} steps={steps} readOnly={readOnly} />
        {mfa.status?.enabled && !readOnly ? <ForgetBrowsers /> : null}
      </Card.Body>

      {/* An error in the steps stays in the dialog: the page keeps its
          input (ADM-N53) */}
      <DialogErrorBoundary show={step.name !== "closed"} onClose={steps.close}>
        <Modal
          aria-labelledby={titleId}
          show={step.name !== "closed"}
          onHide={isLocked ? undefined : closing.requestClose}
          backdrop={isLocked ? "static" : true}
          keyboard={!isLocked}
          centered
        >
          <Modal.Header closeButton={!isLocked}>
            <Modal.Title id={titleId}>Two-factor authentication</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <StepBody formId={stepFormId} steps={steps} />

            {steps.error ? (
              <Alert variant="danger" className="mt-3 mb-0">
                {steps.error}
              </Alert>
            ) : null}
          </Modal.Body>
          <ClosingFooter closing={closing}>
            <StepButton formId={stepFormId} steps={steps} />
          </ClosingFooter>
        </Modal>
      </DialogErrorBoundary>
    </Card>
  );
};

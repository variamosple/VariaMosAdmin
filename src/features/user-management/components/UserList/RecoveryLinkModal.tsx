import { type FC, useId, useRef, useState } from "react";
import { Button, Form, InputGroup, Modal, Spinner } from "react-bootstrap";
import { Clipboard, ClipboardCheck } from "react-bootstrap-icons";
import { generateRecoveryLink } from "@/features/user-management/api/UserRepository";
import type { User } from "@/features/user-management/domain/Entity/User";
import { IconButton } from "@/shared/components/IconButton";
import { useToast } from "@/shared/context/ToastContext";

// A link belongs to the account it was generated for (FEB-01)
interface GeneratedLink {
  userId: string;
  url: string;
}

type LinkOutcome =
  | { url: string | undefined }
  | { error: { title: string; message: string } };

const requestLink = async (userId: string): Promise<LinkOutcome> => {
  try {
    const response = await generateRecoveryLink(userId);
    if (response.errorCode) {
      return {
        error: {
          title: "Generation error",
          message: response.message || "Failed to generate recovery link",
        },
      };
    }
    return { url: response.data?.recoveryUrl };
  } catch (error) {
    return {
      error: {
        title: "Connection error",
        message: error instanceof Error ? error.message : String(error),
      },
    };
  }
};

interface RecoveryLinkModalProps {
  user: User | undefined;
  show: boolean;
  onHide: () => void;
}

export const RecoveryLinkModal: FC<RecoveryLinkModalProps> = ({
  user,
  show,
  onHide,
}) => {
  // The page mounts this window once for the whole list: what it shows
  // must follow the account it is opened for, and go when it closes
  const [loadingFor, setLoadingFor] = useState<string | null>(null);
  const [link, setLink] = useState<GeneratedLink | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  // Answers to a request made before the last close are dropped
  const requestRef = useRef(0);
  const { pushToast } = useToast();

  const userId = user?.id;
  const loading = userId !== undefined && loadingFor === userId;
  const recoveryUrl = link !== null && link.userId === userId ? link.url : null;

  const handleHide = () => {
    requestRef.current += 1;
    setLink(null);
    setLoadingFor(null);
    setCopied(false);
    onHide();
  };

  const handleGenerateLink = async () => {
    if (!userId || loading) return;

    requestRef.current += 1;
    const current = requestRef.current;
    setLoadingFor(userId);
    const outcome = await requestLink(userId);
    if (current !== requestRef.current) return;

    setLoadingFor(null);
    if ("error" in outcome) {
      pushToast({ ...outcome.error, variant: "danger" });
    } else {
      setLink(outcome.url ? { userId, url: outcome.url } : null);
    }
  };
  const handleCopyToClipboard = async () => {
    if (!recoveryUrl) return;
    try {
      await navigator.clipboard.writeText(recoveryUrl);
    } catch {
      // The browser refused (no permission, page not focused): say so
      pushToast({
        title: "Copy failed",
        message: "Select the link and copy it by hand.",
        variant: "danger",
      });
      return;
    }
    setCopied(true);
    pushToast({
      title: "Link copied",
      message: "Recovery link copied to clipboard",
      variant: "success",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const titleId = useId();

  return (
    <Modal aria-labelledby={titleId} show={show} onHide={handleHide} centered>
      <Modal.Header closeButton>
        <Modal.Title id={titleId}>Generate Recovery Link</Modal.Title>
      </Modal.Header>

      <Modal.Body>
        <p className="text-secondary small">
          Use this to help <strong>{user?.name}</strong> who has lost access to
          their email. Generate a unique link and send it to them via a secure
          channel.
        </p>

        {!recoveryUrl && !loading && (
          <div className="text-center my-3">
            <Button variant="primary" onClick={handleGenerateLink}>
              Generate Secure Link
            </Button>
          </div>
        )}

        {loading ? (
          <div className="text-center my-3">
            <Spinner animation="border" variant="primary" size="sm" />
            <p className="text-secondary mt-2 small">Generating link...</p>
          </div>
        ) : null}

        {recoveryUrl ? (
          <Form.Group className="mt-3">
            <Form.Label className="form-label align-self-start m-0">
              Copy this link:
            </Form.Label>
            <InputGroup>
              <Form.Control
                type="text"
                readOnly
                value={recoveryUrl}
                className="bg-light text-dark border-secondary small font-monospace"
              />
              <IconButton
                variant={copied ? "success" : "outline-primary"}
                onClick={() => void handleCopyToClipboard()}
                label={copied ? "Link copied" : "Copy link"}
                icon={copied ? <ClipboardCheck /> : <Clipboard />}
              />
            </InputGroup>
            {copied ? (
              <p className="text-success small mt-1">Copied to clipboard!</p>
            ) : null}
          </Form.Group>
        ) : null}
      </Modal.Body>

      <Modal.Footer>
        <Button variant="secondary" onClick={handleHide}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

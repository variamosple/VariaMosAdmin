import { useEffect, useId, useRef, useState } from "react";
import { Button, Modal, Spinner } from "react-bootstrap";

export interface ConfirmationModalProps {
  show: boolean;
  onCancel: () => void;
  onConfirm: (() => void) | (() => Promise<void>);
  /** The decision asked for, read first by screen readers: "Delete role" */
  title: string;
  /** Names the item concerned */
  message: string;
  /** The action itself, never a bare "Accept": "Delete role" */
  confirmLabel: string;
  confirmButtonVariant?: string;
  cancelLabel?: string;
  cancelButtonVariant?: string;
  /** Disables actions and prevents duplicate confirmation while in progress. */
  isBusy?: boolean;
}

export default function ConfirmationModal({
  show,
  onCancel,
  onConfirm,
  title,
  message,
  confirmLabel,
  confirmButtonVariant = "primary",
  cancelButtonVariant = "secondary",
  cancelLabel = "Cancel",
  isBusy = false,
}: ConfirmationModalProps) {
  const titleId = useId();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!show) {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [show]);

  const busy = isBusy || isSubmitting;

  const handleConfirm = () => {
    if (busy || submittingRef.current) return;
    submittingRef.current = true;
    const result = onConfirm();
    if (result instanceof Promise) {
      setIsSubmitting(true);
      void result.finally(() => {
        submittingRef.current = false;
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      });
    }
  };

  return (
    <Modal
      show={show}
      onHide={busy ? undefined : onCancel}
      animation={false}
      aria-labelledby={titleId}
    >
      <Modal.Header closeButton={!busy}>
        <Modal.Title id={titleId} as="h2" className="h5">
          {title}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>{message}</Modal.Body>
      <Modal.Footer>
        <Button
          variant={cancelButtonVariant}
          onClick={onCancel}
          disabled={busy}
        >
          {cancelLabel}
        </Button>
        <Button
          variant={confirmButtonVariant}
          onClick={handleConfirm}
          disabled={busy}
        >
          {busy ? (
            <Spinner
              animation="border"
              size="sm"
              aria-hidden="true"
              className="me-1"
            />
          ) : null}
          {confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@variamosple/variamos-components";
import { type FC, useState } from "react";
import { Alert, Button, Card, Spinner } from "react-bootstrap";
import ConfirmationModal from "@/shared/components/ConfirmationModal";
import { useToast } from "@/shared/context/ToastContext";
import { requestSignOutEverywhere } from "../../api/AuthRepository";

/**
 * "Sign out everywhere" (EV-163): ends every session of the account, on
 * every browser, this one included, after a confirmation. Shown only to a
 * session that may change its account (my-account::update): never to a
 * guest, whom the admin refuses.
 */
export const SignOutEverywhere: FC = () => {
  const { logout, checkSession } = useSession();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [isAsking, setIsAsking] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();

  const signOutEverywhere = () => {
    setIsAsking(false);
    setIsSending(true);
    setErrorMessage(undefined);
    void requestSignOutEverywhere().then(async (response) => {
      if (response.errorCode) {
        setIsSending(false);
        setErrorMessage(response.message);
        return;
      }
      void queryClient.cancelQueries();
      queryClient.clear();
      pushToast({
        title: "Signed out everywhere",
        message: "Every session of your account has ended, this one included.",
        variant: "success",
      });
      // The admin has cleared the cookie: the library forgets the session
      // and goes to the sign-in page; if it cannot, the next check of the
      // session finds it over
      const signedOut = await logout();
      if (!signedOut) void checkSession();
    });
  };

  return (
    <Card className="mt-3">
      <Card.Body>
        <Card.Title className="mb-1">Sessions</Card.Title>
        <Card.Text className="text-muted">
          Signs you out of VariaMos on every browser and device, this one
          included. Use it if you signed in on a computer that is not yours.
        </Card.Text>
        <Button
          variant="outline-danger"
          onClick={() => setIsAsking(true)}
          disabled={isSending}
        >
          {isSending ? (
            <Spinner animation="border" size="sm" aria-hidden="true" />
          ) : null}{" "}
          Sign out everywhere
        </Button>
        {errorMessage ? (
          <Alert variant="danger" className="mt-3 mb-0">
            {errorMessage}
          </Alert>
        ) : null}
      </Card.Body>

      <ConfirmationModal
        show={isAsking}
        onCancel={() => setIsAsking(false)}
        onConfirm={signOutEverywhere}
        title="Sign out everywhere"
        message="Every session of your account will end, on every browser and device, this one included. You will have to sign in again."
        confirmLabel="Sign out everywhere"
        confirmButtonVariant="danger"
      />
    </Card>
  );
};

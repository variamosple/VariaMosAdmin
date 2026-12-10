import {
  type ResponseModel,
  withPageVisit,
} from "@variamosple/variamos-components";
import { type FC, useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Col, Container, Row, Spinner } from "react-bootstrap";
import { Link } from "react-router-dom";
import { PersonalInformationUpdateForModal } from "@/features/auth/components/UserInformationUpdateFormModal";
import type { PasswordUpdate } from "@/features/user-management/domain/Entity/PasswordUpdate";
import type { PersonalInformationUpdate } from "@/features/user-management/domain/Entity/PersonalInformationUpdate";
import type { User } from "@/features/user-management/domain/Entity/User";
import {
  LoadProblem,
  type LoadProblemKind,
  loadProblemOf,
} from "@/shared/components/LoadProblem";
import { useToast } from "@/shared/context/ToastContext";
import { useCan } from "@/shared/hooks/useCan";
import { usePageTitle } from "@/shared/hooks/usePageTitle";
import {
  getMyAccount,
  updatePersonalInformation,
  updateUserPassword,
} from "../api/AuthRepository";
import { PasswordUpdateForm } from "../components/PasswordUpdateForm";
import { SignOutEverywhere } from "../components/SignOutEverywhere";
import { TimeZoneSetting } from "../components/TimeZoneSetting";
import { TwoFactorCard } from "../components/TwoFactorCard";

// The signed-in account, read again after a change or on a retry; not read
// by a session the server would refuse it to (a guest, FRS-13)
const useMyAccount = (canRead: boolean) => {
  const [user, setUser] = useState<User>();
  const [problem, setProblem] = useState<LoadProblemKind | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const queryUser = useCallback(() => {
    setIsLoading(true);
    void getMyAccount()
      .then((response) => {
        const failed = loadProblemOf(response);
        setProblem(failed);
        // A failed read again keeps the account shown (FRS-19)
        if (!failed) setUser(response.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (canRead) queryUser();
  }, [canRead, queryUser]);

  return { user, problem, isLoading, queryUser };
};

// A form in a modal: shown, saving, and closed with a toast once saved
const useAccountChange = <Input, Output>(
  request: (input: Input) => Promise<ResponseModel<Output>>,
  saved: { title: string; message: string },
  onSaved?: () => void,
) => {
  const [show, setShow] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { pushToast } = useToast();

  const submit = (input: Input) => {
    setIsSaving(true);
    return request(input)
      .then((response) => {
        if (!response.errorCode) {
          setShow(false);
          pushToast({ ...saved, variant: "success" });
          onSaved?.();
        }

        return response;
      })
      .finally(() => {
        setIsSaving(false);
      });
  };

  return { show, setShow, isSaving, submit };
};

const LoadingPage: FC = () => (
  <Container fluid="sm" className="my-2">
    <div className="w-100 text-center my-3">
      <Spinner
        data-testid="loading-spinner"
        animation="border"
        variant="primary"
      />
    </div>
  </Container>
);

interface AccountFieldsProps {
  user?: User;
  // Left out without my-account::update: the fields are only shown
  onPasswordUpdate?: () => void;
}

const AccountFields: FC<AccountFieldsProps> = ({ user, onPasswordUpdate }) => (
  <Row className="w-100">
    <Col className="col-12 col-md-6">
      <span className="fw-bold">Name: </span> {user?.name}
    </Col>

    <Col className="col-12 col-md-6">
      <span className="fw-bold">User: </span> {user?.user}
    </Col>

    <Col className="col-12 col-md-6">
      <span className="fw-bold">Email: </span> {user?.email}
    </Col>

    <Col className="col-12 col-md-6">
      <span className="fw-bold">Country: </span> {user?.countryName}
    </Col>

    <Col className="col-12 col-md-6">
      <TimeZoneSetting
        countryCode={user?.countryCode}
        readOnly={!onPasswordUpdate}
      />
    </Col>

    <Col className="col-12 col-md-6">
      <span className="fw-bold">Password: </span>{" "}
      <span className="text-muted">********</span>
      {onPasswordUpdate ? (
        <Button
          className="ms-1"
          variant="primary"
          size="sm"
          onClick={onPasswordUpdate}
        >
          Update
        </Button>
      ) : null}
    </Col>
  </Row>
);

// A session the server refuses the account to, such as a guest's: said,
// instead of a failed read (FRS-13)
const NoAccount: FC = () => (
  <Container fluid="sm" className="my-2">
    <h1>My account</h1>
    <hr />
    <Alert variant="info">
      This session may not read an account here (it lacks my-account::query). A
      guest session never may: <Link to="/login">sign in</Link> with an account,
      or <Link to="/sign-up">create one</Link>.
    </Alert>
  </Container>
);

const MyAccountPageComponent: FC = () => {
  usePageTitle("My account");
  const can = useCan();
  const canRead = can("my-account::query");
  // Every change of the account needs my-account::update (FRS-13)
  const canUpdate = can("my-account::update");
  const { user, problem, isLoading, queryUser } = useMyAccount(canRead);
  const password = useAccountChange<PasswordUpdate, void>(updateUserPassword, {
    title: "Password updated",
    message: "Your password has been changed.",
  });
  const information = useAccountChange<PersonalInformationUpdate, void>(
    updatePersonalInformation,
    {
      title: "Information updated",
      message: "Your information has been saved.",
    },
    queryUser,
  );

  const personalInformation: PersonalInformationUpdate = useMemo(
    () => ({ countryCode: user?.countryCode }),
    [user],
  );

  if (!canRead) return <NoAccount />;
  // Read again after a change, the page stays: the two-factor card and the
  // time zone are not unmounted, and a zone chosen but not saved is kept
  // (FRS-19)
  if (isLoading && !user) return <LoadingPage />;

  // A failed read shows its message, not empty fields (UX-24)
  if (problem && !user) {
    return (
      <Container fluid="sm" className="my-2">
        <h1>My account</h1>
        <hr />
        <LoadProblem problem={problem} item="account" onRetry={queryUser} />
      </Container>
    );
  }

  return (
    <Container fluid="sm" className="my-2">
      <div className="d-flex justify-content-between align-items-end">
        <h1 className="mb-0">My account</h1>

        <div>
          {canUpdate ? (
            <Button onClick={() => information.setShow(true)}>
              Edit information
            </Button>
          ) : null}
        </div>
      </div>

      <hr />

      {problem ? (
        <LoadProblem problem={problem} item="account" onRetry={queryUser} />
      ) : null}

      <AccountFields
        user={user}
        onPasswordUpdate={canUpdate ? () => password.setShow(true) : undefined}
      />

      <TwoFactorCard readOnly={!canUpdate} />

      {canUpdate ? <SignOutEverywhere /> : null}

      <PasswordUpdateForm
        showModal={password.show}
        onClose={() => password.setShow(false)}
        onUpdatePasswordSubmit={password.submit}
        isLoading={password.isSaving}
      />

      <PersonalInformationUpdateForModal
        showModal={information.show}
        onClose={() => information.setShow(false)}
        onUpdatePersonalInformationSubmit={information.submit}
        defaultValue={personalInformation}
        isLoading={information.isSaving}
      />
    </Container>
  );
};

export const MyAccountPage = withPageVisit(MyAccountPageComponent, "MyAccount");

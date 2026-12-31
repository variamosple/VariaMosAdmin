import { useQueryClient } from "@tanstack/react-query";
import { useRouter, withPageVisit } from "@variamosple/variamos-components";
import { type FC, useCallback, useEffect, useMemo, useState } from "react";
import { Button, Container, Spinner } from "react-bootstrap";
import { ArrowLeft } from "react-bootstrap-icons";
import { useParams } from "react-router-dom";
import type { Role } from "@/features/role-management/domain/Entity/Role";
import { queryUserById } from "@/features/user-management/api/UserRepository";
import {
  createUserRole,
  deleteUserRole,
  queryUserRoles,
} from "@/features/user-management/api/UserRoleRepository";
import { AccountMfaSection } from "@/features/user-management/components/AccountMfaSection";
import { UserDetails } from "@/features/user-management/components/UserDetails";
import type { User } from "@/features/user-management/domain/Entity/User";
import { UserRole } from "@/features/user-management/domain/Entity/UserRole";
import { UserRoleFilter } from "@/features/user-management/domain/Entity/UserRoleFilter";
import { queryKeys } from "@/shared/api/queryKeys";
import ConfirmationModal from "@/shared/components/ConfirmationModal";
import {
  LoadProblem,
  type LoadProblemKind,
  loadProblemOf,
} from "@/shared/components/LoadProblem";
import { useToast } from "@/shared/context/ToastContext";
import { useCan } from "@/shared/hooks/useCan";
import { resultToastOf } from "@/shared/hooks/useListChange";
import { usePagedList } from "@/shared/hooks/usePagedList";
import { usePageTitle } from "@/shared/hooks/usePageTitle";
import { UserRoleForm } from "../components/UserRoleForm";
import { UserRoleList } from "../components/UserRoleList";

// The account named by the address, read again on a retry
const useUser = (userIdParam?: string) => {
  const [user, setUser] = useState<User>();
  const [problem, setProblem] = useState<LoadProblemKind | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const queryUser = useCallback((userId: string) => {
    setIsLoading(true);
    void queryUserById(userId)
      .then((response) => {
        setProblem(loadProblemOf(response));
        setUser(response.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (userIdParam) {
      queryUser(userIdParam);
    }
  }, [userIdParam, queryUser]);

  return { user, problem, isLoading, queryUser };
};

const useRolesOfUser = (userIdParam?: string) => {
  const queryKeyPrefix = useMemo(
    () => queryKeys.users.roles(userIdParam ?? ""),
    [userIdParam],
  );
  return usePagedList<UserRoleFilter, Role>({
    queryFunction: queryUserRoles,
    initialFilter: new UserRoleFilter(),
    queryKeyPrefix,
  });
};

type RolesOfUser = ReturnType<typeof useRolesOfUser>;

// The roles of the account, read again when it changes; not when the
// filter does, which every load replaces: that read them twice (FEB-12)
const useUserRolesLoad = (
  userIdParam: string | undefined,
  roles: RolesOfUser,
) => {
  const { loadData } = roles;
  useEffect(() => {
    if (userIdParam) {
      void loadData(new UserRoleFilter(userIdParam));
    }
  }, [userIdParam, loadData]);
};

// Assigning a role to the account, and removing one
const useRoleChanges = (
  userIdParam: string | undefined,
  roles: RolesOfUser,
) => {
  const { pushToast, removeToast } = useToast();
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);

  const invalidateUserRoles = () => {
    if (userIdParam) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.users.roles(userIdParam),
      });
    }
  };

  // Says whether the role was assigned, so that the form is emptied
  const onUserRoleCreate = (userRole: UserRole): Promise<boolean> => {
    if (!userIdParam) {
      pushToast({
        title: "Role assignment",
        message: "User ID is missing",
        variant: "danger",
      });
      return Promise.resolve(false);
    }

    setIsCreating(true);
    const toastId = pushToast({
      title: "Role assignment",
      message: "Assigning role...",
    });

    return createUserRole({ ...userRole, userId: userIdParam })
      .then((response) => {
        removeToast(toastId);
        if (!response.errorCode && roles.filter) {
          invalidateUserRoles();
          void roles.loadData(roles.filter);
        }
        pushToast(
          resultToastOf(response, {
            title: "Role assignment",
            success: "Role assigned successfully",
            failure: "Failed to assign role",
          }),
        );
        return !response.errorCode;
      })
      .finally(() => {
        setIsCreating(false);
      });
  };

  const performDeleteUserRole = (role: Role) => {
    if (!userIdParam || !role.id) {
      pushToast({
        title: "Role removal",
        message: "User ID or Role ID is missing",
        variant: "danger",
      });
      return;
    }

    const toastId = pushToast({
      title: "Role removal",
      message: "Removing role...",
    });

    void deleteUserRole(new UserRole(userIdParam, role.id)).then((response) => {
      removeToast(toastId);
      pushToast(
        resultToastOf(response, {
          title: "Role removal",
          success: "Role removed successfully",
          failure: "Failed to delete role",
        }),
      );
      if (!response.errorCode) {
        invalidateUserRoles();
      }
      roles.onPageChange(roles.currentPage);
    });
  };

  return { isCreating, onUserRoleCreate, performDeleteUserRole };
};

const LoadingPage: FC = () => (
  <Container fluid="sm" className="my-2">
    <div className="w-100 text-center my-3">
      <Spinner animation="border" variant="primary" />
    </div>
  </Container>
);

const UserDetailsPageComponent: FC = () => {
  const { navigate } = useRouter();
  const { userId: userIdParam } = useParams();
  const roles = useRolesOfUser(userIdParam);
  const { user, problem, isLoading, queryUser } = useUser(userIdParam);
  usePageTitle(user ? `User ${user.name}` : "User");
  useUserRolesLoad(userIdParam, roles);
  const changes = useRoleChanges(userIdParam, roles);
  const [showDelete, setShowDelete] = useState(false);
  const [toDeleteRole, setToDeleteRole] = useState<Role>();
  // The server gives and takes roles with roles::assign, not users::update
  const canAssign = useCan()("roles::assign");

  if (isLoading) return <LoadingPage />;

  return (
    <Container fluid="sm" className="my-2">
      <div className="d-flex justify-content-between align-items-end">
        <h1 className="mb-0">User information</h1>

        <div>
          <Button onClick={() => navigate("/users")}>
            <ArrowLeft /> Back to user list
          </Button>
        </div>
      </div>

      <hr />

      {problem && userIdParam ? (
        <LoadProblem
          problem={problem}
          item="user"
          onRetry={() => queryUser(userIdParam)}
        />
      ) : null}

      {user ? <UserDetails user={user} /> : null}

      {user && userIdParam ? <AccountMfaSection userId={userIdParam} /> : null}

      {user ? (
        <>
          <h2 className="mt-3">User roles</h2>

          <hr />

          {canAssign && (
            <UserRoleForm
              isLoading={changes.isCreating}
              onUserRoleSubmit={changes.onUserRoleCreate}
              submitText="Assign role"
            />
          )}

          <UserRoleList
            items={roles.data}
            state={roles.listState}
            totalPages={roles.totalPages}
            currentPage={roles.currentPage}
            onPageChange={roles.onPageChange}
            onRoleDelete={
              canAssign
                ? (role) => {
                    setToDeleteRole(role);
                    setShowDelete(true);
                  }
                : undefined
            }
          />
        </>
      ) : null}

      <ConfirmationModal
        show={showDelete}
        title="Remove role"
        message={`Remove the role "${toDeleteRole?.name ?? ""}" from "${user?.name ?? ""}"?`}
        confirmLabel="Remove role"
        confirmButtonVariant="danger"
        onConfirm={() => {
          if (toDeleteRole) {
            changes.performDeleteUserRole(toDeleteRole);
          }
          setShowDelete(false);
        }}
        onCancel={() => {
          setToDeleteRole(undefined);
          setShowDelete(false);
        }}
      />
    </Container>
  );
};

export const UserDetailsPage = withPageVisit(
  UserDetailsPageComponent,
  "UserDetails",
);

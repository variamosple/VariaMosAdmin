import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@variamosple/variamos-components";
import { type FC, useState } from "react";
import {
  Accordion,
  Alert,
  Button,
  ButtonGroup,
  Spinner,
} from "react-bootstrap";
import {
  Ban,
  CheckCircle,
  DashCircle,
  Key,
  PlusCircle,
  Search,
  TrashFill,
} from "react-bootstrap-icons";
import type { RoleDetails } from "@/features/role-management/domain/Entity/Role";
import { queryUserRolesDetails } from "@/features/user-management/api/UserRoleRepository";
import {
  accountStatus,
  type User,
} from "@/features/user-management/domain/Entity/User";
import { UserRoleFilter } from "@/features/user-management/domain/Entity/UserRoleFilter";
import { queryKeys } from "@/shared/api/queryKeys";
import { DateTime } from "@/shared/components/DateTime";
import { IconButton } from "@/shared/components/IconButton";
import { StoredValueFlag } from "@/shared/components/StoredValueFlag";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";

/** An action left out is not offered: the account has no right to it (FEB-04). */
export interface UserRowProps {
  user: User;
  onUserResetLink?: (user: User) => void;
  onUserDisable?: (user: User) => void;
  onUserEnable?: (user: User) => void;
  onUserDelete?: (user: User) => void;
}

export const UserRowComponent: FC<UserRowProps> = ({
  user,
  onUserResetLink,
  onUserDisable,
  onUserEnable,
  onUserDelete,
}) => {
  const [show, setShow] = useState(false);
  const { navigate } = useRouter();

  const userId = user.id ?? "";
  const {
    data = [],
    isFetching: isLoading,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: queryKeys.users.roleDetails(userId),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await queryUserRolesDetails(new UserRoleFilter(userId), signal),
        "Error when trying to query the user roles with details, please try again later.",
      );
      return response.data ?? [];
    },
    enabled: show && Boolean(userId),
  });

  const error = queryError instanceof Error ? queryError.message : null;
  const loadRoles = () => {
    if (userId) void refetch();
  };

  return (
    <>
      <tr key={user.id}>
        <td>{user.user}</td>

        <td>{user.name}</td>

        <td>
          {user.email}
          {/* Stored before the address was checked (EV-29) */}
          {user.emailValid === false && <StoredValueFlag kind="address" />}
        </td>

        <td>{accountStatus(user)}</td>

        <td>
          <DateTime value={user.createdAt} />
        </td>

        <td>
          <DateTime value={user.lastLogin} />
        </td>

        <td className="text-center">
          <ButtonGroup size="sm">
            <IconButton
              variant="primary"
              onClick={() => navigate(`/users/${user.id}`)}
              label="See user details"
              icon={<Search />}
            />

            {onUserResetLink && user.isEnabled && !user.isDeleted && (
              <IconButton
                variant="secondary"
                onClick={() => onUserResetLink(user)}
                label="Generate password reset link"
                icon={<Key />}
              />
            )}

            {onUserDisable && user.isEnabled && !user.isDeleted && (
              <IconButton
                variant="warning"
                onClick={() => onUserDisable(user)}
                label="Disable user"
                icon={<Ban />}
              />
            )}

            {onUserEnable && !user.isEnabled && !user.isDeleted && (
              <IconButton
                variant="success"
                onClick={() => onUserEnable(user)}
                label="Enable user"
                icon={<CheckCircle />}
              />
            )}

            {onUserDelete && !user.isDeleted && (
              <IconButton
                variant="danger"
                onClick={() => onUserDelete(user)}
                label="Delete user"
                icon={<TrashFill />}
              />
            )}

            <IconButton
              size="sm"
              variant="info"
              onClick={() => setShow((isShown) => !isShown)}
              label="Show/Hide permissions"
              icon={!show ? <PlusCircle /> : <DashCircle />}
            />
          </ButtonGroup>
        </td>
      </tr>

      {show && isLoading ? (
        <tr>
          <td colSpan={8}>
            <div className="w-100 text-center my-3">
              <Spinner
                data-testid="loading-spinner"
                animation="border"
                variant="primary"
              />
            </div>
          </td>
        </tr>
      ) : null}

      {show ? (
        <tr>
          <td colSpan={8}>
            <RolesDetails
              isLoading={isLoading}
              roles={data}
              error={error}
              onRetry={loadRoles}
            />
          </td>
        </tr>
      ) : null}
    </>
  );
};

interface RolesDetailsProps {
  isLoading: boolean;
  roles: RoleDetails[];
  error: string | null;
  onRetry: () => void;
}

const RolesDetails: FC<RolesDetailsProps> = ({
  isLoading,
  roles,
  error,
  onRetry,
}) => {
  if (isLoading) {
    return (
      <div className="w-100 text-center my-3">
        <Spinner
          data-testid="loading-spinner"
          animation="border"
          variant="primary"
        />
      </div>
    );
  }

  // A failed read is not an account without roles (FEB-11)
  if (error) {
    return (
      <Alert variant="danger" className="d-flex align-items-center gap-3 m-0">
        <span>{error}</span>
        <Button size="sm" variant="outline-danger" onClick={onRetry}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (!roles?.length) {
    return <div>No roles found</div>;
  }

  return (
    <Accordion alwaysOpen flush>
      {roles.map((role) => (
        <Accordion.Item key={role.id} eventKey={`${role.id}`}>
          <Accordion.Header>
            Role: {role.name}
            {/* Stored before the rule of the names (ADR-0151) */}
            {role.nameValid === false && <StoredValueFlag kind="roleName" />}
          </Accordion.Header>

          <Accordion.Body>
            <div
              className="d-grid gap-1"
              style={{
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              }}
            >
              {role.permissions?.map((permission) => (
                <div key={permission.id}>{permission.name}</div>
              ))}
            </div>
          </Accordion.Body>
        </Accordion.Item>
      ))}
    </Accordion>
  );
};

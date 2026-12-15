import { Paginator } from "@variamosple/variamos-components";
import type { FC } from "react";
import { ButtonGroup, Table } from "react-bootstrap";
import { TrashFill } from "react-bootstrap-icons";
import type { Role } from "@/features/role-management/domain/Entity/Role";
import { IconButton } from "@/shared/components/IconButton";
import { StoredValueFlag } from "@/shared/components/StoredValueFlag";
import { TableStateRow } from "@/shared/components/TableStateRow";
import type { PaginationControlsProps } from "@/shared/hoc/WithPagination";
import type { ListState } from "@/shared/hooks/usePagedList";

export interface UserRoleListParameters extends PaginationControlsProps {
  items: Role[];
  state?: ListState;
  // Left out without roles::assign: no Actions column (FEB-04)
  onRoleDelete?: (role: Role) => void;
}

export const UserRoleList: FC<UserRoleListParameters> = ({
  items,
  state,
  currentPage,
  totalPages,
  onPageChange,
  onRoleDelete,
}) => {
  return (
    <>
      <Paginator
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />

      <Table aria-busy={state?.isLoading} striped bordered hover responsive>
        <thead>
          <tr>
            <th>ID</th>

            <th>Name</th>

            {onRoleDelete ? <th>Actions</th> : null}
          </tr>
        </thead>

        <tbody>
          {items?.map((role) => (
            <tr key={role.id}>
              <td>{role.id}</td>

              <td>
                {role.name}
                {role.nameValid === false && (
                  <StoredValueFlag kind="roleName" />
                )}
              </td>

              {onRoleDelete ? (
                <td>
                  <ButtonGroup size="sm">
                    <IconButton
                      variant="danger"
                      onClick={() => onRoleDelete(role)}
                      label="Delete user role"
                      icon={<TrashFill />}
                    />
                  </ButtonGroup>
                </td>
              ) : null}
            </tr>
          ))}
          {state ? (
            <TableStateRow
              state={state}
              isEmpty={!items?.length}
              colSpan={onRoleDelete ? 3 : 2}
              items="roles"
            />
          ) : null}
        </tbody>
      </Table>

      <Paginator
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />
    </>
  );
};

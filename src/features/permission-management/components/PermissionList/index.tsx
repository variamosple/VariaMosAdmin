import { Paginator } from "@variamosple/variamos-components";
import type { FC } from "react";
import { ButtonGroup, Table } from "react-bootstrap";
import { PencilFill, TrashFill } from "react-bootstrap-icons";
import type { Permission } from "@/features/permission-management/domain/Entity/Permission";
import type { PermissionSortField } from "@/features/permission-management/domain/Entity/PermissionsFilter";
import { IconButton } from "@/shared/components/IconButton";
import { IdNameTableHead } from "@/shared/components/IdNameTableHead";
import { TableStateRow } from "@/shared/components/TableStateRow";
import type { ListSort } from "@/shared/domain/Entity/ListSort";
import type { PaginationControlsProps } from "@/shared/hoc/WithPagination";
import type { ListState } from "@/shared/hooks/usePagedList";

export interface PermissionListParameters extends PaginationControlsProps {
  items: Permission[];
  state?: ListState;
  onPermissionEdit?: (permission: Permission) => void;
  onPermissionDelete?: (permission: Permission) => void;
  sort?: ListSort<PermissionSortField>;
  onSort?: (field: PermissionSortField) => void;
}

export const PermissionList: FC<PermissionListParameters> = ({
  items,
  state,
  currentPage,
  totalPages,
  onPageChange,
  onPermissionEdit,
  onPermissionDelete,
  sort,
  onSort,
}) => {
  return (
    <>
      <Paginator
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />

      <Table aria-busy={state?.isLoading} striped bordered hover responsive>
        <IdNameTableHead sort={sort} onSort={onSort} />

        <tbody>
          {items?.map((permission) => (
            <tr key={permission.id}>
              <td>{permission.id}</td>

              <td>{permission.name}</td>

              <td>
                <ButtonGroup size="sm">
                  {onPermissionEdit ? (
                    <IconButton
                      variant="primary"
                      onClick={() => onPermissionEdit(permission)}
                      label="Edit permission"
                      icon={<PencilFill />}
                    />
                  ) : null}

                  {onPermissionDelete ? (
                    <IconButton
                      variant="danger"
                      onClick={() => onPermissionDelete(permission)}
                      label="Delete permission"
                      icon={<TrashFill />}
                    />
                  ) : null}
                </ButtonGroup>
              </td>
            </tr>
          ))}
          {state ? (
            <TableStateRow
              state={state}
              isEmpty={!items?.length}
              colSpan={3}
              items="permissions"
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

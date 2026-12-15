import type { ResponseModel } from "@variamosple/variamos-components";
import type { FC } from "react";
import { Alert, Form } from "react-bootstrap";
import type { DefaultValues } from "react-hook-form";
import {
  ROLE_NAME_PATTERN,
  type Role,
} from "@/features/role-management/domain/Entity/Role";
import { withDialogBoundary } from "@/shared/components/DialogBoundary";
import { FormModal } from "@/shared/components/FormModal";
import { useFormModal } from "@/shared/hooks/useFormModal";

export interface RoleFormModalProps {
  modalTitle: string;
  showModal: boolean;
  onClose: () => void;
  defaultValue?: Role;
  onRoleSubmit: (role: Role) => Promise<ResponseModel<Role>>;
  isLoading: boolean;
  submitText?: string;
}

// A copy: the form never writes into the edited role. Only what a rename
// sends: nameValid is what the server read, not something to save
const roleFields = (role?: Role): DefaultValues<Role> =>
  role ? { id: role.id, name: role.name } : {};

const RoleFormModalDialog: FC<RoleFormModalProps> = ({
  modalTitle,
  showModal,
  onClose,
  defaultValue,
  onRoleSubmit,
  isLoading,
  submitText = "Create role",
}) => {
  const { form, onSubmit, onCloseModal, holdsInput } = useFormModal<Role, Role>(
    {
      defaultValue,
      toFields: roleFields,
      submit: onRoleSubmit,
      isLoading,
      onClose,
    },
  );
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <FormModal
      title={modalTitle}
      show={showModal}
      isLoading={isLoading}
      submitText={submitText}
      onClose={onCloseModal}
      holdsInput={holdsInput}
      onSubmit={onSubmit}
    >
      {/* A name stored before today's rule (ADR-0151): saved only once valid */}
      {defaultValue?.nameValid === false ? (
        <Alert variant="warning">
          The stored name would be refused today: choose a name that follows the
          rule to rename the role.
        </Alert>
      ) : null}
      <Form.Group controlId="name" className="col-12 col-md-8">
        <Form.Label className="form-label ">Role name</Form.Label>
        <Form.Control
          type="text"
          className="form-control "
          placeholder="Role name"
          {...register("name", {
            required: "Role name is required",
            pattern: {
              value: ROLE_NAME_PATTERN,
              message:
                "Start with a capital letter, then lowercase words separated by single spaces (e.g. 'Test role').",
            },
          })}
          isInvalid={Boolean(errors.name)}
        />
        <Form.Control.Feedback type="invalid">
          {errors.name?.message}
        </Form.Control.Feedback>
      </Form.Group>
    </FormModal>
  );
};

export const RoleFormModal = withDialogBoundary(RoleFormModalDialog, (p) => ({
  show: p.showModal,
  onClose: p.onClose,
}));

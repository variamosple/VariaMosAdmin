import type { ResponseModel } from "@variamosple/variamos-components";
import type { FC } from "react";
import { Form } from "react-bootstrap";
import type { DefaultValues } from "react-hook-form";
import { withDialogBoundary } from "@/shared/components/DialogBoundary";
import { FormModal } from "@/shared/components/FormModal";
import { NAME_MAX_LENGTH, nameRules } from "@/shared/domain/NameRules";
import { useFormModal } from "@/shared/hooks/useFormModal";
import type { Language } from "../../domain/Entity/Language";

export interface LanguageFormModalProps {
  modalTitle: string;
  showModal: boolean;
  onClose: () => void;
  defaultValue?: Language;
  onLanguageSubmit: (project: Language) => Promise<ResponseModel<Language>>;
  isLoading: boolean;
  submitText?: string;
}

// The states the form offers; the state the language has is kept among
// them, so that saving a name never changes it unseen (FEB-21)
const STATE_CHOICES: string[] = ["ACTIVE", "PENDING"];

const stateLabelOf = (state: string) =>
  state.charAt(0) + state.slice(1).toLowerCase().replaceAll("_", " ");

const StateOptions: FC<{ current?: string }> = ({ current }) => (
  <>
    {current && !STATE_CHOICES.includes(current) ? (
      <option value={current}>{stateLabelOf(current)} (current)</option>
    ) : null}
    {STATE_CHOICES.map((state) => (
      <option key={state} value={state}>
        {stateLabelOf(state)}
      </option>
    ))}
  </>
);

// A copy: the form never writes into the edited language
const languageFields = (language?: Language): DefaultValues<Language> => ({
  ...language,
});

const LanguageFormModalDialog: FC<LanguageFormModalProps> = ({
  modalTitle,
  showModal,
  onClose,
  defaultValue,
  onLanguageSubmit,
  isLoading,
  submitText = "Edit Language",
}) => {
  const { form, onSubmit, onCloseModal, holdsInput } = useFormModal<
    Language,
    Language
  >({
    defaultValue,
    toFields: languageFields,
    submit: onLanguageSubmit,
    isLoading,
    onClose,
  });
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
      bodyClassName="d-flex flex-column gap-3"
    >
      <Form.Group className="col-12" controlId="languageName">
        <Form.Label className="form-label">Name</Form.Label>
        <Form.Control
          type="text"
          className="form-control"
          placeholder="Language name"
          maxLength={NAME_MAX_LENGTH}
          {...register("name", nameRules("Language"))}
          isInvalid={Boolean(errors.name)}
        />
        <Form.Control.Feedback type="invalid">
          {errors.name?.message}
        </Form.Control.Feedback>
      </Form.Group>

      <Form.Group className="col-12" controlId="stateAccept">
        <Form.Label className="form-label">State</Form.Label>
        <Form.Select
          className="form-control"
          aria-label="State"
          {...register("stateAccept")}
        >
          <StateOptions current={defaultValue?.stateAccept} />
        </Form.Select>
      </Form.Group>
    </FormModal>
  );
};

export const LanguageFormModal = withDialogBoundary(
  LanguageFormModalDialog,
  (p) => ({
    show: p.showModal,
    onClose: p.onClose,
  }),
);

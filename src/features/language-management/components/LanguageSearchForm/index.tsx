import { type FC, useCallback, useMemo } from "react";
import { Col, Form, InputGroup, Row } from "react-bootstrap";
import { Trash } from "react-bootstrap-icons";
import { type SubmitHandler, useForm } from "react-hook-form";
import { IconButton } from "@/shared/components/IconButton";
import { useSearchAsTyped } from "@/shared/hooks/useSearchAsTyped";
import { LanguageStatus } from "../../domain/Entity/Language";
import type { LanguagesFilter } from "../../domain/Entity/LanguageFilter";

export interface LanguageSearchFormProps {
  onSubmit: (search?: LanguagesFilter) => void;
  isLoading: boolean;
  onSearchReset: () => void;
  // The search restored from the address (UX-26)
  defaultFilter?: LanguagesFilter;
}
// The fields of the form, emptied
const EMPTY_FILTER = { name: "", status: "" };

export const LanguageSearchForm: FC<LanguageSearchFormProps> = ({
  onSubmit,
  isLoading,
  onSearchReset,
  defaultFilter,
}) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    watch,
  } = useForm<LanguagesFilter>({
    defaultValues: {
      name: defaultFilter?.name ?? "",
      status: defaultFilter?.status ?? "",
    },
  });

  const values = watch();

  // The fields are not reset after a search: a key typed meanwhile is kept
  const submit: SubmitHandler<LanguagesFilter> = useCallback(
    (data) => onSubmit(data),
    [onSubmit],
  );

  const search = useMemo(() => handleSubmit(submit), [handleSubmit, submit]);
  const { searchNow, markSearched } = useSearchAsTyped(values, search);

  const onReset = () => {
    reset(EMPTY_FILTER);
    markSearched(EMPTY_FILTER);
    onSearchReset();
  };

  return (
    <Form onSubmit={searchNow}>
      <Row className="d-flex align-items-end mb-3">
        <Col xs={12} sm lg={4}>
          <Form.Group className="w-100" controlId="name">
            <Form.Label>Name</Form.Label>

            <Form.Control
              type="text"
              className="form-control"
              placeholder="Search by language name"
              {...register("name")}
              isInvalid={Boolean(errors.name)}
            />
          </Form.Group>
        </Col>

        <Col xs={12} sm lg={4} className="mt-2 mt-sm-0">
          <Form.Group className="w-100" controlId="status">
            <Form.Label>Status</Form.Label>
            <InputGroup>
              <Form.Select
                className="form-control"
                aria-label="Status"
                {...register("status")}
                isInvalid={Boolean(errors.name)}
              >
                <option value="">All</option>
                <option value={LanguageStatus.ACTIVE}>Active / Approved</option>
                <option value={LanguageStatus.PENDING}>
                  Pending / In Review
                </option>
                <option value={LanguageStatus.DRAFT}>Draft</option>
                <option value={LanguageStatus.REQUEST_CHANGES}>
                  Request Changes
                </option>
                <option value={LanguageStatus.DISABLED}>Disabled</option>
                <option value={LanguageStatus.DELETED}>Deleted</option>
              </Form.Select>

              <IconButton
                label="Clear results"
                variant="outline-secondary"
                onClick={onReset}
                className="fw-bold"
                disabled={isLoading}
                icon={<Trash />}
              />
            </InputGroup>
          </Form.Group>
        </Col>
      </Row>
    </Form>
  );
};

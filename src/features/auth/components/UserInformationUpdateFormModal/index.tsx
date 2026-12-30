import { useQuery } from "@tanstack/react-query";
import {
  type ResponseModel,
  useDiscardConfirmation,
} from "@variamosple/variamos-components";
import { type FC, useEffect, useId, useState } from "react";
import { Alert, Button, Form, Modal, Spinner } from "react-bootstrap";
import { type SubmitHandler, useForm } from "react-hook-form";
import type { PersonalInformationUpdate } from "@/features/user-management/domain/Entity/PersonalInformationUpdate";
import { queryCountries } from "@/shared/api/CountriesRepository";
import { queryKeys } from "@/shared/api/queryKeys";
import { withDialogBoundary } from "@/shared/components/DialogBoundary";
import { ClosingFooter } from "@/shared/components/FormModal/ClosingFooter";
import { useFormHoldsInput } from "@/shared/hooks/useFormHoldsInput";
import { unwrapQueryResponse } from "@/shared/infrastructure/queryClient";

const COUNTRIES_STALE_TIME_MS = 30 * 60_000;
const COUNTRIES_FAILURE = "The countries could not be loaded.";

const useCountriesQuery = (enabled: boolean) => {
  const {
    data: countries = [],
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.lookups.countries(),
    queryFn: async ({ signal }) => {
      const response = unwrapQueryResponse(
        await queryCountries(signal),
        COUNTRIES_FAILURE,
      );
      return response.data ?? [];
    },
    enabled,
    staleTime: COUNTRIES_STALE_TIME_MS,
  });
  const countriesError = error instanceof Error ? error.message : null;
  const countriesBusy = isLoading || (isFetching && Boolean(countriesError));
  return {
    countries,
    countriesBusy,
    countriesError,
    refetchCountries: refetch,
  };
};

export interface PersonalInformationUpdateForModalProps {
  onUpdatePersonalInformationSubmit: (
    PersonalInformationUpdate: PersonalInformationUpdate,
  ) => Promise<ResponseModel<void>>;
  showModal: boolean;
  onClose: () => void;
  isLoading: boolean;
  defaultValue?: PersonalInformationUpdate;
}

const PersonalInformationUpdateForModalDialog: FC<
  PersonalInformationUpdateForModalProps
> = ({
  onUpdatePersonalInformationSubmit,
  showModal,
  onClose,
  isLoading,
  defaultValue,
}) => {
  const { countries, countriesBusy, countriesError, refetchCountries } =
    useCountriesQuery(showModal);

  const form = useForm<PersonalInformationUpdate>();
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = form;
  const holdsInput = useFormHoldsInput(form);
  // A refused update is told in the open modal, the input kept (UX-05)
  const [serverError, setServerError] = useState<string | null>(null);

  const onSubmit: SubmitHandler<PersonalInformationUpdate> = (data) => {
    if (!isLoading) {
      setServerError(null);
      void onUpdatePersonalInformationSubmit(data).then((response) => {
        if (!response.errorCode) {
          reset();
        } else {
          setServerError(
            response.message || "The information was not updated.",
          );
        }
      });
    }
  };

  const onCloseModal = () => {
    onClose();
    reset();
    setServerError(null);
  };

  // Closing with unsaved input asks first (UX-08)
  const closing = useDiscardConfirmation({
    holdsInput: showModal && holdsInput,
    onClose: onCloseModal,
  });

  useEffect(() => {
    if (showModal) {
      reset({ ...defaultValue });
    }
  }, [showModal, defaultValue, reset]);

  const titleId = useId();

  return (
    <Modal
      aria-labelledby={titleId}
      show={showModal}
      backdrop={isLoading ? "static" : true}
      onHide={isLoading ? undefined : closing.requestClose}
      keyboard={!isLoading}
    >
      <Modal.Header closeButton={!isLoading}>
        <Modal.Title id={titleId}>Personal information update</Modal.Title>
      </Modal.Header>
      <Form className="w-100" onSubmit={handleSubmit(onSubmit)}>
        <Modal.Body className="d-flex flex-column gap-2">
          {serverError ? (
            <Alert variant="danger" className="mb-0">
              {serverError}
            </Alert>
          ) : null}
          <Form.Group className="w-100" controlId="countryCode">
            <Form.Label className="form-label align-self-start m-0">
              Country
            </Form.Label>

            {/* A failed list says why, with a new try */}
            {countriesError && !countriesBusy ? (
              <Alert
                variant="danger"
                className="py-2 mb-2 d-flex align-items-center gap-2"
              >
                <span>{countriesError}</span>
                <Button
                  size="sm"
                  variant="outline-danger"
                  className="ms-auto"
                  onClick={() => void refetchCountries()}
                >
                  Retry
                </Button>
              </Alert>
            ) : null}

            {countriesBusy ? (
              <span className="d-block">Loading Countries...</span>
            ) : (
              <Form.Select
                aria-label="Select your country"
                className="form-control"
                {...register("countryCode")}
                isInvalid={Boolean(errors.countryCode)}
              >
                <option value="">Select your country</option>

                {countries.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </Form.Select>
            )}

            <Form.Control.Feedback type="invalid">
              {errors.countryCode?.message}
            </Form.Control.Feedback>
          </Form.Group>

          <ClosingFooter closing={closing}>
            <Button
              type="button"
              variant="secondary"
              disabled={isLoading}
              onClick={closing.requestClose}
            >
              Cancel
            </Button>

            <Button variant="primary" type="submit" disabled={isLoading}>
              {isLoading ? (
                <Spinner animation="border" variant="light" size="sm" />
              ) : (
                "Update Information"
              )}
            </Button>
          </ClosingFooter>
        </Modal.Body>
      </Form>
    </Modal>
  );
};

export const PersonalInformationUpdateForModal = withDialogBoundary(
  PersonalInformationUpdateForModalDialog,
  (p) => ({
    show: p.showModal,
    onClose: p.onClose,
  }),
);

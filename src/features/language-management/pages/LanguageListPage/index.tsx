import { withPageVisit } from "@variamosple/variamos-components";
import type { FC } from "react";
import { Container } from "react-bootstrap";
import ConfirmationModal from "@/shared/components/ConfirmationModal";
import { shownName } from "@/shared/constants";
import { useCan } from "@/shared/hooks/useCan";
import { usePageTitle } from "@/shared/hooks/usePageTitle";
import { LanguageFormModal } from "../../components/LanguageFormModal";
import { LanguageList } from "../../components/LanguageList";
import { LanguageSearchForm } from "../../components/LanguageSearchForm";
import { LanguageStatus } from "../../domain/Entity/Language";
import { useLanguageList } from "../../hooks/useLanguageList";

type LanguageListState = ReturnType<typeof useLanguageList>;

const LanguageConfirmationModals: FC<{ list: LanguageListState }> = ({
  list,
}) => {
  const { toDeleteLanguage, toToggleLanguage } = list;

  return (
    <>
      <ConfirmationModal
        show={list.showDelete}
        title="Delete language"
        message={`Delete the language "${shownName(toDeleteLanguage?.name)}"?`}
        confirmLabel="Delete language"
        confirmButtonVariant="danger"
        onConfirm={() => {
          if (toDeleteLanguage) {
            list.performDeleteLanguage(toDeleteLanguage);
          }
          list.setShowDelete(false);
        }}
        onCancel={() => {
          list.setToDeleteLanguage(undefined);
          list.setShowDelete(false);
        }}
      />

      <ConfirmationModal
        show={list.showActivateConfirm}
        title="Activate language"
        message={`Activate the language "${shownName(toToggleLanguage?.name)}"?`}
        confirmLabel="Activate language"
        confirmButtonVariant="success"
        onConfirm={() => {
          if (toToggleLanguage) {
            void list.performStateChange(
              toToggleLanguage,
              LanguageStatus.ACTIVE,
            );
          }
          list.setShowActivateConfirm(false);
          list.setToToggleLanguage(undefined);
        }}
        onCancel={() => {
          list.setToToggleLanguage(undefined);
          list.setShowActivateConfirm(false);
        }}
      />

      <ConfirmationModal
        show={list.showDeactivateConfirm}
        title="Deactivate language"
        message={`Deactivate the language "${shownName(toToggleLanguage?.name)}"?`}
        confirmLabel="Deactivate language"
        confirmButtonVariant="warning"
        onConfirm={() => {
          if (toToggleLanguage) {
            void list.performStateChange(
              toToggleLanguage,
              LanguageStatus.PENDING,
            );
          }
          list.setShowDeactivateConfirm(false);
          list.setToToggleLanguage(undefined);
        }}
        onCancel={() => {
          list.setToToggleLanguage(undefined);
          list.setShowDeactivateConfirm(false);
        }}
      />
    </>
  );
};

const LanguageListPageComponent: FC = () => {
  usePageTitle("Languages");
  const list = useLanguageList();
  const canUpdate = useCan()("admin::languages::update");
  const canDelete = useCan()("admin::languages::delete");

  return (
    <Container fluid="sm" className="my-2">
      <h1 className="mb-0">Languages list</h1>
      <hr />

      <LanguageFormModal
        defaultValue={list.toEditLanguage}
        modalTitle="Edit a Language"
        showModal={list.showEdit}
        onClose={() => list.setShowEdit(false)}
        onLanguageSubmit={list.performEditLanguage}
        submitText="Edit language"
        isLoading={list.isEditing}
      />

      <LanguageSearchForm
        // A new form when the address changes by itself
        key={list.restoreKey}
        defaultFilter={list.restoredFilter ?? undefined}
        isLoading={list.isLoading}
        onSearchReset={list.onSearchReset}
        onSubmit={list.onSearchSubmit}
      />

      <LanguageList
        items={list.languages}
        state={list.listState}
        totalPages={list.totalPages}
        currentPage={list.currentPage}
        onPageChange={list.onPageChange}
        onLanguageEdit={canUpdate ? list.onLanguageEdit : undefined}
        onLanguageDelete={canDelete ? list.onLanguageDelete : undefined}
        onLanguageActivate={
          canUpdate ? list.onLanguageActivateClick : undefined
        }
        onLanguageDeactivate={
          canUpdate ? list.onLanguageDeactivateClick : undefined
        }
      />

      <LanguageConfirmationModals list={list} />
    </Container>
  );
};

export const LanguageListPage = withPageVisit(
  LanguageListPageComponent,
  "AdminLanguageList",
);

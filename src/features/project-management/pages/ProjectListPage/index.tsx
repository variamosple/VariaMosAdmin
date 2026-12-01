import { withPageVisit } from "@variamosple/variamos-components";
import type { FC } from "react";
import { Button, Col, Container, Row } from "react-bootstrap";
import { Plus } from "react-bootstrap-icons";
import { ProjectFormModal } from "@/features/project-management/components/ProjectFormModal";
import { ProjectList } from "@/features/project-management/components/ProjectList";
import { ProjectSearchForm } from "@/features/project-management/components/ProjectsSearchForm";
import ConfirmationModal from "@/shared/components/ConfirmationModal";
import { useCan } from "@/shared/hooks/useCan";
import { usePageTitle } from "@/shared/hooks/usePageTitle";
import { useProjectList } from "../../hooks/useProjectsList";

const ProjectListPageComponent: FC = () => {
  usePageTitle("Projects");
  const {
    restoredFilter,
    restoreKey,
    projects,
    totalPages,
    currentPage,
    isLoading,
    onPageChange,
    onSearchReset,
    onSearchSubmit,
    onProjectEdit,
    toEditProject,
    showEdit,
    setShowEdit,
    showCreate,
    setShowCreate,
    performCreateProject,
    isCreating,
    performEditProject,
    isEditing,
    onProjectDelete,
    toDeleteProject,
    setToDeleteProject,
    showDelete,
    setShowDelete,
    performDeleteProject,
    listState,
  } = useProjectList();
  // The server refuses these actions without the right: not offered (FEB-04)
  const can = useCan();
  const canEdit = can("admin::projects::update");
  const canDelete = can("admin::projects::delete");
  return (
    <Container fluid="sm" className="my-2">
      <Row className="align-items-center">
        <Col>
          <h1 className="mb-0">Projects list</h1>
        </Col>
        <Col className="text-end">
          {can("admin::projects::create") && (
            <Button variant="primary" onClick={() => setShowCreate(true)}>
              <Plus className="me-1" /> Create project
            </Button>
          )}
        </Col>
      </Row>
      <hr />

      <ProjectFormModal
        defaultValue={toEditProject}
        modalTitle="Edit a Project"
        showModal={showEdit}
        onClose={() => setShowEdit(false)}
        onProjectSubmit={performEditProject}
        submitText="Edit project"
        isLoading={isEditing}
      />

      <ProjectFormModal
        modalTitle="New project"
        showModal={showCreate}
        onClose={() => setShowCreate(false)}
        onProjectSubmit={performCreateProject}
        submitText="Create project"
        isLoading={isCreating}
      />

      <ProjectSearchForm
        // A new form when the address changes by itself (UX-26)
        key={restoreKey}
        defaultFilter={restoredFilter ?? undefined}
        isLoading={isLoading}
        onSearchReset={onSearchReset}
        onSubmit={onSearchSubmit}
      />

      <ProjectList
        items={projects}
        state={listState}
        totalPages={totalPages}
        currentPage={currentPage}
        onPageChange={onPageChange}
        onProjectEdit={canEdit ? onProjectEdit : undefined}
        onProjectDelete={canDelete ? onProjectDelete : undefined}
      />

      <ConfirmationModal
        show={showDelete}
        title="Delete project"
        message={`Delete the project "${toDeleteProject?.name ?? ""}"?`}
        confirmLabel="Delete project"
        confirmButtonVariant="danger"
        onConfirm={() => {
          if (toDeleteProject) {
            performDeleteProject(toDeleteProject);
          }
          setShowDelete(false);
        }}
        onCancel={() => {
          setToDeleteProject(undefined);
          setShowDelete(false);
        }}
      />
    </Container>
  );
};

export const ProjectListPage = withPageVisit(
  ProjectListPageComponent,
  "AdminProjectList",
);

import {
  type ResponseModel,
  withPageVisit,
} from "@variamosple/variamos-components";
import { type FC, useState } from "react";
import {
  Alert,
  Button,
  Col,
  Container,
  Form,
  Row,
  Spinner,
} from "react-bootstrap";
import { ArrowClockwise } from "react-bootstrap-icons";
import {
  type AnnouncementDraft,
  AnnouncementModal,
  NOTIFICATION_DISPATCH_PERMISSION,
} from "@/shared/components/AnnouncementModal";
import ConfirmationModal from "@/shared/components/ConfirmationModal";
import { useCan } from "@/shared/hooks/useCan";
import { usePageTitle } from "@/shared/hooks/usePageTitle";
import { BackgroundTasksBlock } from "../../components/BackgroundTasksBlock";
import { BackupStatusLine } from "../../components/BackupStatusLine";
import { MicroServiceConfigModal } from "../../components/MicroServiceConfigModal";
import { MicroServiceList } from "../../components/MicroServiceList";
import type { ActionReceipt } from "../../domain/actionFollowUp";
import type { MicroService } from "../../domain/Entity/MicroService";
import { maintenanceAnnouncementOf } from "../../domain/maintenanceAnnouncement";
import { useMicroServiceList } from "../../hooks/useMicroServiceList";

type ServiceList = ReturnType<typeof useMicroServiceList>;

const RefreshControls: FC<{ list: ServiceList }> = ({ list }) => (
  <Col xs="auto" className="d-flex align-items-center gap-2">
    <small className="text-muted">
      Updated {list.lastRefreshedAt.toLocaleTimeString()}
    </small>
    <Form.Select
      size="sm"
      style={{ width: "160px" }}
      value={list.refreshInterval}
      onChange={(e) => list.setRefreshInterval(Number(e.target.value))}
      aria-label="Page auto-refresh interval"
      title="Page display auto-refresh interval (browser only)"
    >
      <option value={10000}>Page Refresh: 10s</option>
      <option value={30000}>Page Refresh: 30s</option>
      <option value={60000}>Page Refresh: 60s</option>
      <option value={0}>Page Refresh: Off</option>
    </Form.Select>

    <Button
      size="sm"
      variant="outline-primary"
      onClick={() => list.refreshList(true)}
      disabled={list.isRefreshing}
      title="Refresh"
      className="d-inline-flex align-items-center"
    >
      {list.isRefreshing ? (
        <>
          <Spinner
            as="span"
            animation="border"
            size="sm"
            role="status"
            aria-hidden="true"
            className="me-1"
          />
          Refreshing...
        </>
      ) : (
        <>
          <ArrowClockwise size={16} className="me-1" />
          Refresh
        </>
      )}
    </Button>
  </Col>
);

const ConnectionLost: FC<{ list: ServiceList }> = ({ list }) => (
  <Alert variant="warning" className="d-flex align-items-center gap-2">
    <span>
      Connection to the administration service lost: the statuses below date
      from {list.lastRefreshedAt.toLocaleTimeString()}. ({list.listState.error})
    </span>
    <Button
      size="sm"
      variant="outline-dark"
      className="ms-auto"
      onClick={() => list.refreshList(true)}
    >
      Retry
    </Button>
  </Alert>
);

interface ActionConfirmationProps {
  // "Start", "Restart" or "Stop"
  verb: string;
  show: boolean;
  microService?: MicroService;
  variant?: string;
  // A reminder that users can be warned first (EV-86, MA-NO-05)
  hint?: string;
  perform: (
    microService: MicroService,
  ) => Promise<ResponseModel<ActionReceipt>>;
  setShow: (show: boolean) => void;
  setMicroService: (microService: MicroService | undefined) => void;
}

const ActionConfirmation: FC<ActionConfirmationProps> = (props) => {
  const { verb, microService, setShow } = props;
  return (
    <ConfirmationModal
      show={props.show}
      title={`${verb} microservice`}
      message={[
        `${verb} ${microService?.displayName || microService?.serviceName || "this microservice"}?`,
        props.hint,
      ]
        .filter(Boolean)
        .join(" ")}
      confirmLabel={`${verb} microservice`}
      confirmButtonVariant={props.variant}
      onConfirm={() => {
        if (microService) {
          void props.perform(microService);
        }
        setShow(false);
      }}
      onCancel={() => {
        props.setMicroService(undefined);
        setShow(false);
      }}
    />
  );
};

const MICRO_SERVICE_UPDATE_PERMISSION = "micro-services::update";
const CONFIGURATION_UPDATE_PERMISSION = "configurations::update";

const ANNOUNCE_HINT =
  'Users working in it can be warned first with "Announce maintenance" on its row.';

const ActionConfirmations: FC<{ list: ServiceList; canAnnounce: boolean }> = ({
  list,
  canAnnounce,
}) => (
  <>
    <ActionConfirmation
      verb="Start"
      show={list.showStart}
      microService={list.toStartMicroService}
      perform={list.performMicroSerViceStart}
      setShow={list.setShowStart}
      setMicroService={list.setToStartMicroService}
    />
    <ActionConfirmation
      verb="Restart"
      show={list.showRestart}
      microService={list.toRestartMicroService}
      variant="warning"
      hint={canAnnounce ? ANNOUNCE_HINT : undefined}
      perform={list.performMicroSerViceRestart}
      setShow={list.setShowRestart}
      setMicroService={list.setToRestartMicroService}
    />
    <ActionConfirmation
      verb="Stop"
      show={list.showStop}
      microService={list.toStopMicroService}
      variant="danger"
      hint={canAnnounce ? ANNOUNCE_HINT : undefined}
      perform={list.performMicroSerViceStop}
      setShow={list.setShowStop}
      setMicroService={list.setToStopMicroService}
    />
  </>
);

const MicroServiceListPageComponent: FC = () => {
  usePageTitle("Microservices");
  const [selectedConfigService, setSelectedConfigService] = useState<
    MicroService | undefined
  >(undefined);
  const list = useMicroServiceList();
  const { microServices, listState } = list;
  const can = useCan();
  // Offered to whoever may send announcements; the server checks it again
  const canAnnounce = can(NOTIFICATION_DISPATCH_PERMISSION);
  // Start, stop and restart need micro-services::update; editing service
  // parameters also requires configurations::update on the server.
  const canUpdate = can(MICRO_SERVICE_UPDATE_PERMISSION);
  const canEditConfigs = canUpdate && can(CONFIGURATION_UPDATE_PERMISSION);
  const [announcement, setAnnouncement] = useState<AnnouncementDraft | null>(
    null,
  );

  // A failed reload leaves the last statuses on screen: say they are old
  // instead of letting them pass for current ones (EV-86 lot 2)
  const isConnectionLost = Boolean(listState.error) && microServices.length > 0;

  return (
    <Container fluid="sm" className="my-2">
      {/* Header & Controls toolbar */}
      <Row className="align-items-center mb-3">
        <Col>
          <h1 className="mb-0">Microservices & System Status</h1>
        </Col>
        <RefreshControls list={list} />
      </Row>

      <hr />

      <BackupStatusLine refreshedAt={list.lastRefreshedAt} />
      <BackgroundTasksBlock refreshedAt={list.lastRefreshedAt} />

      {isConnectionLost ? <ConnectionLost list={list} /> : null}

      {/* Microservice Cards List */}
      <MicroServiceList
        items={microServices}
        state={isConnectionLost ? { ...listState, error: null } : listState}
        followUps={list.followUps}
        totalPages={list.totalPages}
        currentPage={list.currentPage}
        onPageChange={list.onPageChange}
        onMicroServiceStart={canUpdate ? list.onMicroServiceStart : undefined}
        onMicroServiceRestart={
          canUpdate ? list.onMicroServiceRestart : undefined
        }
        onMicroServiceStop={canUpdate ? list.onMicroServiceStop : undefined}
        onMicroServiceConfigure={(ms) => setSelectedConfigService(ms)}
        onMicroServiceAnnounce={
          canAnnounce
            ? (ms) => setAnnouncement(maintenanceAnnouncementOf(ms, new Date()))
            : undefined
        }
      />

      {/* Service Configuration & Audit Modal */}
      {selectedConfigService ? (
        <MicroServiceConfigModal
          show={Boolean(selectedConfigService)}
          serviceName={selectedConfigService.serviceName}
          displayName={
            selectedConfigService.displayName ||
            selectedConfigService.serviceName
          }
          onHide={() => setSelectedConfigService(undefined)}
          readOnly={!canEditConfigs}
        />
      ) : null}

      <ActionConfirmations list={list} canAnnounce={canAnnounce} />

      <AnnouncementModal
        announcement={announcement}
        heading="Announce a maintenance?"
        onClose={() => setAnnouncement(null)}
      />
    </Container>
  );
};

export const MicroServiceListPage = withPageVisit(
  MicroServiceListPageComponent,
  "Monitoring",
);

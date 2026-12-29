import {
  isUnsavedInput,
  useDiscardConfirmation,
} from "@variamosple/variamos-components";
import { type FC, useId, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Form,
  Modal,
  Spinner,
  Tab,
  Table,
  Tabs,
} from "react-bootstrap";
import { Check, PencilSquare } from "react-bootstrap-icons";
import { DateTime } from "@/shared/components/DateTime";
import { withDialogBoundary } from "@/shared/components/DialogBoundary";
import { ClosingFooter } from "@/shared/components/FormModal/ClosingFooter";
import { updateMicroServiceConfiguration } from "../api/MicroServiceRepository";
import type { MicroServiceConfigItem } from "../domain/Entity/MicroService";
import {
  type ServiceSettings,
  useServiceSettings,
} from "../hooks/useServiceSettings";

// The API never sends a secret value: only this mask is shown
const SECRET_MASK = "********";

// A restart stands out, a scale change is marked, the rest is informative
const actionBadgeOf = (actionType: string) => {
  if (actionType === "RESTART") return "warning";
  return actionType === "SCALE_CHANGE" ? "primary" : "info";
};

export interface MicroServiceConfigModalProps {
  show: boolean;
  serviceName: string;
  displayName: string;
  onHide: () => void;
  // Read-only when the account lacks micro-services::update or
  // configurations::update
  readOnly?: boolean;
}

// On a failure the edit stays open with what was typed, and says why (UX-07)
const useParameterEdit = (settings: ServiceSettings) => {
  const { serviceName, setConfigs, setSaveError, refreshAudit } = settings;
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const startEdit = (config: MicroServiceConfigItem) => {
    if (config.isReadOnly || config.isSecret) return;
    setEditingKey(config.key);
    setSaveError(null);
    setEditValue(config.value);
  };

  const save = async (key: string) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await updateMicroServiceConfiguration(
        serviceName,
        key,
        editValue,
      );
      if (res.data) {
        const updatedData = res.data;
        setConfigs((prev) =>
          prev.map((c) => (c.key === key ? updatedData : c)),
        );
        setEditingKey(null);
        await refreshAudit();
      } else {
        setSaveError(res.message ?? `The parameter ${key} could not be saved.`);
      }
    } catch (error) {
      console.error("Error saving microservice configuration:", error);
      setSaveError(`The parameter ${key} could not be saved.`);
    } finally {
      setIsSaving(false);
    }
  };

  // The edit dropped when the dialog is closed
  const drop = () => {
    setEditingKey(null);
    setEditValue("");
  };

  return {
    ...{ editingKey, editValue, setEditValue, isSaving },
    ...{ startEdit, save, drop },
  };
};

type ParameterEdit = ReturnType<typeof useParameterEdit>;

const ConfigValueCell: FC<{
  config: MicroServiceConfigItem;
  edit: ParameterEdit;
}> = ({ config, edit }) => (
  <td>
    {!config.isSecret && edit.editingKey === config.key ? (
      <Form.Control
        size="sm"
        type="text"
        value={edit.editValue}
        aria-label={`New value for ${config.key}`}
        autoComplete="off"
        onChange={(e) => edit.setEditValue(e.target.value)}
        disabled={edit.isSaving}
      />
    ) : (
      <span className="font-monospace text-break">
        {config.isSecret ? SECRET_MASK : config.value}
      </span>
    )}
  </td>
);

const ConfigEditButton: FC<{
  config: MicroServiceConfigItem;
  edit: ParameterEdit;
}> = ({ config, edit }) =>
  edit.editingKey === config.key ? (
    <Button
      size="sm"
      variant="success"
      onClick={() => edit.save(config.key)}
      disabled={edit.isSaving}
      aria-label={`Save ${config.key}`}
      title="Save parameter"
    >
      <Check size={16} />
    </Button>
  ) : (
    <Button
      size="sm"
      variant="outline-primary"
      onClick={() => edit.startEdit(config)}
      aria-label={`Edit ${config.key}`}
      title="Edit parameter"
    >
      <PencilSquare size={14} />
    </Button>
  );

const AccessBadge: FC<{ config: MicroServiceConfigItem }> = ({ config }) => {
  if (config.isReadOnly) {
    return <Badge bg="dark">Read-only</Badge>;
  }
  if (config.isSecret) {
    return (
      <Badge bg="warning" text="dark">
        Secret
      </Badge>
    );
  }
  return (
    <Badge bg="info" text="dark">
      Editable
    </Badge>
  );
};

const ConfigRow: FC<{
  config: MicroServiceConfigItem;
  edit: ParameterEdit;
  readOnly: boolean;
}> = ({ config, edit, readOnly }) => (
  <tr>
    <td className="fw-semibold text-break">{config.key}</td>
    <ConfigValueCell config={config} edit={edit} />
    <td>
      <Badge bg="secondary">{config.type}</Badge>
    </td>
    <td>
      <AccessBadge config={config} />
    </td>
    <td className="text-end">
      <div className="d-flex justify-content-end gap-1">
        {config.isReadOnly || config.isSecret || readOnly ? null : (
          <ConfigEditButton config={config} edit={edit} />
        )}
      </div>
    </td>
  </tr>
);

const LoadingSpinner: FC = () => (
  <div className="text-center my-4">
    <Spinner animation="border" variant="primary" />
  </div>
);

interface ConfigsTabProps {
  settings: ServiceSettings;
  edit: ParameterEdit;
  readOnly: boolean;
}

const ConfigsTab: FC<ConfigsTabProps> = ({ settings, edit, readOnly }) => {
  const { configs, loading, loaded, loadError, saveError } = settings;
  const hasSecrets = configs.some((config) => config.isSecret);
  return (
    <>
      {saveError ? (
        <Alert
          variant="danger"
          dismissible
          onClose={() => settings.setSaveError(null)}
        >
          {saveError}
        </Alert>
      ) : null}
      <div className="mb-3">
        <span className="small text-muted">
          Runtime parameters & environment overrides for this service.
        </span>
        {!loading && hasSecrets ? (
          <p className="small text-muted mb-0 mt-1">
            Secret parameters are masked and read-only here; update them from
            the Configurations page.
          </p>
        ) : null}
      </div>
      {loading ? <LoadingSpinner /> : null}{" "}
      {!loading && loadError ? (
        <Alert
          variant="danger"
          className="d-flex align-items-center justify-content-between gap-2"
        >
          {loadError}
          <Button size="sm" variant="outline-danger" onClick={settings.reload}>
            Retry
          </Button>
        </Alert>
      ) : null}
      {!loading && loaded && configs.length === 0 && (
        <div className="text-muted text-center my-4">
          No custom configuration parameters found for this service.
        </div>
      )}{" "}
      {!loading && configs.length > 0 && (
        <Table responsive hover size="sm" className="align-middle">
          <thead>
            <tr>
              <th>Key</th>
              <th>Value</th>
              <th>Type</th>
              <th>Access</th>
              <th className="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {configs.map((config) => (
              <ConfigRow
                key={config.key}
                config={config}
                edit={edit}
                readOnly={readOnly}
              />
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
};

const AuditTab: FC<{ settings: ServiceSettings }> = ({ settings }) => {
  const { auditLogs, loading } = settings;
  return (
    <>
      {loading ? <LoadingSpinner /> : null}{" "}
      {!loading && auditLogs.length === 0 && (
        <div className="text-muted text-center my-4">
          No modification history recorded yet.
        </div>
      )}{" "}
      {!loading && auditLogs.length > 0 && (
        <Table responsive hover size="sm" className="align-middle">
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Action</th>
              <th>Operator</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {auditLogs.map((log, idx) => (
              <tr key={log.id || idx}>
                <td className="small text-muted">
                  <DateTime value={log.createdAt} />
                </td>
                <td>
                  <Badge bg={actionBadgeOf(log.actionType)}>
                    {log.actionType}
                  </Badge>
                </td>
                <td>{log.performedByName ?? log.performedBy}</td>
                <td className="small font-monospace text-break">
                  {JSON.stringify(log.details)}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
};

// The parameter being edited holds another value than its own
const holdsTypedValue = (
  configs: MicroServiceConfigItem[],
  edit: ParameterEdit,
) => {
  const edited = configs.find((config) => config.key === edit.editingKey);
  return (
    edited !== undefined &&
    isUnsavedInput({ value: edited.value }, { value: edit.editValue })
  );
};

const MicroServiceConfigModalDialog: FC<MicroServiceConfigModalProps> = ({
  show,
  serviceName,
  displayName,
  onHide,
  readOnly = false,
}) => {
  const [activeTab, setActiveTab] = useState<string>("configs");
  const settings = useServiceSettings(show, serviceName);
  const edit = useParameterEdit(settings);
  const titleId = useId();
  // A value typed and not saved is dropped only once confirmed
  const closing = useDiscardConfirmation({
    holdsInput: show && holdsTypedValue(settings.configs, edit),
    onClose: () => {
      edit.drop();
      onHide();
    },
  });

  return (
    <Modal
      aria-labelledby={titleId}
      show={show}
      onHide={closing.requestClose}
      size="lg"
      centered
      animation={false}
    >
      <Modal.Header closeButton>
        <Modal.Title id={titleId}>
          ⚙️ Settings & Audit -{" "}
          <span className="text-primary">{displayName}</span>
        </Modal.Title>
      </Modal.Header>

      <Modal.Body>
        <Tabs
          activeKey={activeTab}
          onSelect={(k) => setActiveTab(k || "configs")}
          className="mb-3"
        >
          <Tab
            eventKey="configs"
            title={`Configurations (${settings.configs.length})`}
          >
            <ConfigsTab settings={settings} edit={edit} readOnly={readOnly} />
          </Tab>

          <Tab
            eventKey="audit"
            title={`Audit Trail (${settings.auditLogs.length})`}
          >
            <AuditTab settings={settings} />
          </Tab>
        </Tabs>
      </Modal.Body>

      <ClosingFooter closing={closing}>
        <Button
          variant="secondary"
          onClick={closing.requestClose}
          data-testid="config-modal-close-btn"
        >
          Close
        </Button>
      </ClosingFooter>
    </Modal>
  );
};

export const MicroServiceConfigModal = withDialogBoundary(
  MicroServiceConfigModalDialog,
  (p) => ({
    show: p.show,
    onClose: p.onHide,
  }),
);

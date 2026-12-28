import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResponseModel } from "@variamosple/variamos-components";
import { describe, expect, it, vi } from "vitest";
import { itemAt } from "@/shared/tests/itemAt";
import * as MicroServiceRepository from "../api/MicroServiceRepository";
import type {
  MicroServiceAuditEntry,
  MicroServiceConfigItem,
} from "../domain/Entity/MicroService";
import { MicroServiceConfigModal } from "./MicroServiceConfigModal";

vi.mock("../api/MicroServiceRepository", () => ({
  getMicroServiceConfigurations: vi.fn(),
  getMicroServiceAuditLogs: vi.fn(),
  updateMicroServiceConfiguration: vi.fn(),
}));

describe("MicroServiceConfigModal - Behavior & Anti-Fragile Tests", () => {
  const defaultConfigs: MicroServiceConfigItem[] = [
    {
      id: 1,
      serviceName: "ms_admin",
      key: "MAX_CONNECTIONS",
      value: "100",
      type: "number",
      isSecret: false,
      isReadOnly: false,
    },
    {
      id: 2,
      serviceName: "ms_admin",
      key: "API_SECRET_KEY",
      value: "super_secret_token",
      type: "string",
      isSecret: false,
      isReadOnly: false,
    },
  ];

  const defaultAuditLogs: MicroServiceAuditEntry[] = [
    {
      id: 1,
      serviceName: "ms_admin",
      performedBy: "admin-1",
      actionType: "UPDATE_CONFIG",
      details: { key: "MAX_CONNECTIONS", newValue: "100" },
      createdAt: new Date().toISOString(),
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(
      MicroServiceRepository.getMicroServiceConfigurations,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceConfigItem[]>().withData(defaultConfigs),
    );
    vi.mocked(
      MicroServiceRepository.getMicroServiceAuditLogs,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceAuditEntry[]>().withData(defaultAuditLogs),
    );
  });

  it("renders modal header with service display name and loads configuration list", async () => {
    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );

    expect(screen.getByText(/Settings & Audit -/i)).toBeInTheDocument();
    expect(screen.getByText("Administration Service")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("MAX_CONNECTIONS")).toBeInTheDocument();
    });
  });

  it("allows toggling the add parameter form and creating a new configuration item", async () => {
    const user = userEvent.setup();
    const createdConfig: MicroServiceConfigItem = {
      id: 3,
      serviceName: "ms_admin",
      key: "LOG_LEVEL",
      value: "debug",
      type: "string",
      isSecret: false,
      isReadOnly: false,
    };

    vi.mocked(
      MicroServiceRepository.updateMicroServiceConfiguration,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceConfigItem>().withData(createdConfig),
    );

    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("MAX_CONNECTIONS")).toBeInTheDocument();
    });

    const addBtn = screen.getByRole("button", { name: /Add parameter/i });
    await user.click(addBtn);

    const keyInput = screen.getByPlaceholderText(/KEY_NAME/i);
    const valInput = screen.getByPlaceholderText(/Value/i);

    await user.type(keyInput, "LOG_LEVEL");
    await user.type(valInput, "debug");

    const saveBtn = screen.getByRole("button", { name: /Save/i });
    await user.click(saveBtn);

    await waitFor(() => {
      expect(
        MicroServiceRepository.updateMicroServiceConfiguration,
      ).toHaveBeenCalledWith("ms_admin", "LOG_LEVEL", "debug");
    });
  });

  it("switches to audit trail tab and displays audit history", async () => {
    const user = userEvent.setup();
    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("MAX_CONNECTIONS")).toBeInTheDocument();
    });

    const auditTab = screen.getByRole("tab", { name: /Audit Trail/i });
    await user.click(auditTab);

    await waitFor(() => {
      expect(screen.getByText("UPDATE_CONFIG")).toBeInTheDocument();
    });
  });

  // EV-162: the actions name the account; its name is shown when found
  it("shows the name of the account that acted, else what was recorded", async () => {
    vi.mocked(
      MicroServiceRepository.getMicroServiceAuditLogs,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceAuditEntry[]>().withData([
        {
          ...defaultAuditLogs[0],
          id: 1,
          performedBy: "u-1",
          performedByName: "Ada Admin",
        },
        { ...defaultAuditLogs[0], id: 2, performedBy: "old@example.com" },
      ] as MicroServiceAuditEntry[]),
    );
    const user = userEvent.setup();
    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );
    await user.click(await screen.findByRole("tab", { name: /Audit Trail/i }));

    expect(await screen.findByText("Ada Admin")).toBeInTheDocument();
    expect(screen.queryByText("u-1")).not.toBeInTheDocument();
    expect(screen.getByText("old@example.com")).toBeInTheDocument();
  });

  describe("secret parameters", () => {
    const secretConfigs: MicroServiceConfigItem[] = [
      {
        id: 1,
        serviceName: "ms_admin",
        key: "DB_PASSWORD",
        // The API sends the mask; a raw value here proves it is never shown
        value: "super_secret_pw",
        type: "string",
        isSecret: true,
        isReadOnly: false,
      },
    ];

    const renderWithSecret = async () => {
      vi.mocked(
        MicroServiceRepository.getMicroServiceConfigurations,
      ).mockResolvedValue(
        new ResponseModel<MicroServiceConfigItem[]>().withData(secretConfigs),
      );
      render(
        <MicroServiceConfigModal
          show={true}
          serviceName="ms_admin"
          displayName="Administration Service"
          onHide={vi.fn()}
        />,
      );
      await waitFor(() => {
        expect(screen.getByText("DB_PASSWORD")).toBeInTheDocument();
      });
    };

    it("shows only the mask and offers no way to reveal the value", async () => {
      await renderWithSecret();

      expect(screen.getByText("********")).toBeInTheDocument();
      expect(screen.queryByText("super_secret_pw")).not.toBeInTheDocument();
      expect(screen.queryByTitle("Reveal value")).not.toBeInTheDocument();
    });

    it("replaces a secret from an empty password field", async () => {
      const user = userEvent.setup();
      vi.mocked(
        MicroServiceRepository.updateMicroServiceConfiguration,
      ).mockResolvedValue(
        new ResponseModel<MicroServiceConfigItem>().withData({
          ...secretConfigs[0],
          value: "********",
        } as MicroServiceConfigItem),
      );
      await renderWithSecret();

      await user.click(screen.getByTitle("Edit parameter"));
      const input = screen.getByLabelText("New value for DB_PASSWORD");
      expect(input).toHaveValue("");
      expect(input).toHaveAttribute("type", "password");
      const saveButton = screen.getByRole("button", {
        name: /Save DB_PASSWORD/i,
      });
      expect(saveButton).toBeDisabled();

      await user.type(input, "new_pw");
      await user.click(saveButton);

      await waitFor(() => {
        expect(
          MicroServiceRepository.updateMicroServiceConfiguration,
        ).toHaveBeenCalledWith("ms_admin", "DB_PASSWORD", "new_pw");
      });
    });

    it("shows the reason when the API refuses the update", async () => {
      const user = userEvent.setup();
      vi.mocked(
        MicroServiceRepository.updateMicroServiceConfiguration,
      ).mockResolvedValue(
        new ResponseModel<MicroServiceConfigItem>().withError(
          403,
          "Updating configuration 'DB_PASSWORD' requires MFA validation: use the configuration page.",
        ),
      );
      await renderWithSecret();

      await user.click(screen.getByTitle("Edit parameter"));
      await user.type(
        screen.getByLabelText("New value for DB_PASSWORD"),
        "new_pw",
      );
      await user.click(
        screen.getByRole("button", { name: /Save DB_PASSWORD/i }),
      );

      expect(
        await screen.findByText(/requires MFA validation/),
      ).toBeInTheDocument();
    });
  });

  it("prevents editing read-only configuration parameters", async () => {
    const readOnlyConfigs: MicroServiceConfigItem[] = [
      {
        id: 10,
        serviceName: "ms_admin",
        key: "SYSTEM_VERSION",
        value: "2.4.0",
        type: "string",
        isSecret: false,
        isReadOnly: true,
      },
    ];

    vi.mocked(
      MicroServiceRepository.getMicroServiceConfigurations,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceConfigItem[]>().withData(readOnlyConfigs),
    );

    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("SYSTEM_VERSION")).toBeInTheDocument();
    });

    expect(screen.getByText("Read-only")).toBeInTheDocument();
    expect(screen.queryByTitle("Edit parameter")).not.toBeInTheDocument();
  });

  // FEA-09: reading needs micro-services::query, changing ::update
  it("shows the parameters without any change when read only", async () => {
    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
        readOnly
      />,
    );

    expect(await screen.findByText("MAX_CONNECTIONS")).toBeInTheDocument();
    expect(screen.queryByTitle("Edit parameter")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Add parameter/i }),
    ).not.toBeInTheDocument();
  });

  it("supports inline editing of editable parameters", async () => {
    const user = userEvent.setup();
    const updatedConfig: MicroServiceConfigItem = {
      id: 1,
      serviceName: "ms_admin",
      key: "MAX_CONNECTIONS",
      value: "250",
      type: "number",
      isSecret: false,
      isReadOnly: false,
    };

    vi.mocked(
      MicroServiceRepository.updateMicroServiceConfiguration,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceConfigItem>().withData(updatedConfig),
    );

    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("MAX_CONNECTIONS")).toBeInTheDocument();
    });

    const editButtons = screen.getAllByTitle("Edit parameter");
    await user.click(itemAt(editButtons, 0));

    const inlineInput = screen.getByDisplayValue("100");
    await user.clear(inlineInput);
    await user.type(inlineInput, "250");

    const saveCheckBtn = screen.getByRole("button", {
      name: /Save MAX_CONNECTIONS/i,
    });
    await user.click(saveCheckBtn);

    await waitFor(() => {
      expect(
        MicroServiceRepository.updateMicroServiceConfiguration,
      ).toHaveBeenCalledWith("ms_admin", "MAX_CONNECTIONS", "250");
    });
  });

  it("resiliently recovers when update API call rejects without breaking the UI", async () => {
    const user = userEvent.setup();
    vi.mocked(
      MicroServiceRepository.updateMicroServiceConfiguration,
    ).mockRejectedValue(new Error("Network timeout"));

    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("MAX_CONNECTIONS")).toBeInTheDocument();
    });

    const editButtons = screen.getAllByTitle("Edit parameter");
    await user.click(itemAt(editButtons, 0));

    const inlineInput = screen.getByDisplayValue("100");
    await user.clear(inlineInput);
    await user.type(inlineInput, "500");

    const saveCheckBtn = screen.getByRole("button", {
      name: /Save MAX_CONNECTIONS/i,
    });
    // Should not throw or crash component
    await user.click(saveCheckBtn);

    // Modal remains fully functional and accessible
    await waitFor(() => {
      expect(screen.getByText("MAX_CONNECTIONS")).toBeInTheDocument();
    });
    expect(
      await screen.findByText(
        "The parameter MAX_CONNECTIONS could not be saved.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps the edit open with the typed value when the API refuses it", async () => {
    const user = userEvent.setup();
    vi.mocked(
      MicroServiceRepository.updateMicroServiceConfiguration,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceConfigItem>().withError(
        400,
        "Value for key 'MAX_CONNECTIONS' must be a number.",
      ),
    );
    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );
    await screen.findByText("MAX_CONNECTIONS");

    await user.click(itemAt(screen.getAllByTitle("Edit parameter"), 0));
    const input = screen.getByDisplayValue("100");
    await user.clear(input);
    await user.type(input, "many");
    await user.click(
      screen.getByRole("button", { name: /Save MAX_CONNECTIONS/i }),
    );

    expect(await screen.findByText(/must be a number/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("many")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save MAX_CONNECTIONS/i }),
    ).toBeEnabled();
  });

  it("says why a new parameter could not be added, and keeps the form", async () => {
    const user = userEvent.setup();
    vi.mocked(
      MicroServiceRepository.updateMicroServiceConfiguration,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceConfigItem>().withError(403, "Forbidden"),
    );
    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );
    await screen.findByText("MAX_CONNECTIONS");

    await user.click(screen.getByRole("button", { name: /Add parameter/i }));
    await user.type(screen.getByPlaceholderText(/KEY_NAME/i), "LOG_LEVEL");
    await user.type(screen.getByPlaceholderText(/Value/i), "debug");
    await user.click(screen.getByRole("button", { name: /Save/i }));

    expect(await screen.findByText("Forbidden")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/KEY_NAME/i)).toHaveValue("LOG_LEVEL");
  });

  // FEA-19: a failed reading was shown as "no parameters", open to adding
  describe("when the parameters cannot be read", () => {
    const failOnce = () =>
      vi
        .mocked(MicroServiceRepository.getMicroServiceConfigurations)
        .mockResolvedValueOnce(
          new ResponseModel<MicroServiceConfigItem[]>().withError(
            503,
            "Unavailable",
          ),
        );
    const renderModal = () =>
      render(
        <MicroServiceConfigModal
          show={true}
          serviceName="ms_admin"
          displayName="Administration Service"
          onHide={vi.fn()}
        />,
      );

    it("says so, without the empty state, and blocks adding", async () => {
      failOnce();
      renderModal();

      expect(
        await screen.findByText(
          "The parameters of this service cannot be read.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/No custom configuration parameters found/i),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Add parameter/i }),
      ).toBeDisabled();
    });

    it("reads them again on Retry", async () => {
      const user = userEvent.setup();
      failOnce();
      renderModal();

      await user.click(await screen.findByRole("button", { name: "Retry" }));

      expect(await screen.findByText("MAX_CONNECTIONS")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Add parameter/i }),
      ).toBeEnabled();
    });

    it("clears previous service parameters when switching to a service that fails to load", async () => {
      const { rerender } = render(
        <MicroServiceConfigModal
          show={true}
          serviceName="ms_admin"
          displayName="Administration Service"
          onHide={vi.fn()}
        />,
      );
      expect(await screen.findByText("MAX_CONNECTIONS")).toBeInTheDocument();

      failOnce();
      rerender(
        <MicroServiceConfigModal
          show={true}
          serviceName="ms_languages"
          displayName="Languages Service"
          onHide={vi.fn()}
        />,
      );

      expect(
        await screen.findByText(
          "The parameters of this service cannot be read.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText("MAX_CONNECTIONS")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Add parameter/i }),
      ).toBeDisabled();
    });

    it("ignores stale responses from a previously selected service", async () => {
      let resolveAdmin!: (
        value: ResponseModel<MicroServiceConfigItem[]>,
      ) => void;
      const pendingAdmin = new Promise<ResponseModel<MicroServiceConfigItem[]>>(
        (resolve) => {
          resolveAdmin = resolve;
        },
      );
      const languageConfigs: MicroServiceConfigItem[] = [
        {
          id: 99,
          serviceName: "ms_languages",
          key: "LANG_CACHE_TTL",
          value: "60",
          type: "number",
          isSecret: false,
          isReadOnly: false,
        },
      ];

      vi.mocked(MicroServiceRepository.getMicroServiceConfigurations)
        .mockReturnValueOnce(pendingAdmin)
        .mockResolvedValueOnce(
          new ResponseModel<MicroServiceConfigItem[]>().withData(
            languageConfigs,
          ),
        );

      const { rerender } = render(
        <MicroServiceConfigModal
          show={true}
          serviceName="ms_admin"
          displayName="Administration Service"
          onHide={vi.fn()}
        />,
      );

      rerender(
        <MicroServiceConfigModal
          show={true}
          serviceName="ms_languages"
          displayName="Languages Service"
          onHide={vi.fn()}
        />,
      );

      expect(await screen.findByText("LANG_CACHE_TTL")).toBeInTheDocument();

      resolveAdmin(
        new ResponseModel<MicroServiceConfigItem[]>().withData(defaultConfigs),
      );
      await Promise.resolve();

      expect(screen.getByText("LANG_CACHE_TTL")).toBeInTheDocument();
      expect(screen.queryByText("MAX_CONNECTIONS")).not.toBeInTheDocument();
    });
  });

  // FEA-19: the same route wrote over the existing value
  it("refuses to add a key that exists, and sends nothing", async () => {
    const user = userEvent.setup();
    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );
    await screen.findByText("MAX_CONNECTIONS");

    await user.click(screen.getByRole("button", { name: /Add parameter/i }));
    await user.type(
      screen.getByPlaceholderText(/KEY_NAME/i),
      "MAX_CONNECTIONS",
    );
    await user.type(screen.getByPlaceholderText(/Value/i), "1");
    await user.click(screen.getByRole("button", { name: /Save/i }));

    expect(
      await screen.findByText(
        "The parameter MAX_CONNECTIONS already exists: edit it in the list.",
      ),
    ).toBeInTheDocument();
    expect(
      MicroServiceRepository.updateMicroServiceConfiguration,
    ).not.toHaveBeenCalled();
  });

  it("displays empty state placeholder when no configurations exist", async () => {
    vi.mocked(
      MicroServiceRepository.getMicroServiceConfigurations,
    ).mockResolvedValue(
      new ResponseModel<MicroServiceConfigItem[]>().withData([]),
    );

    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/No custom configuration parameters found/i),
      ).toBeInTheDocument();
    });
  });

  it("triggers onHide when close button is clicked", async () => {
    const user = userEvent.setup();
    const onHideMock = vi.fn();

    render(
      <MicroServiceConfigModal
        show={true}
        serviceName="ms_admin"
        displayName="Administration Service"
        onHide={onHideMock}
      />,
    );

    const closeButtons = screen.getAllByRole("button", { name: /Close/i });
    await user.click(itemAt(closeButtons, 0));

    expect(onHideMock).toHaveBeenCalledOnce();
  });

  describe("closing (UX-08)", () => {
    const renderOpen = async (onHide: () => void) => {
      render(
        <MicroServiceConfigModal
          show={true}
          serviceName="ms_admin"
          displayName="Administration Service"
          onHide={onHide}
        />,
      );
      await screen.findByText("MAX_CONNECTIONS");
    };

    it("closes at once with nothing typed", async () => {
      const onHide = vi.fn();
      await renderOpen(onHide);

      await userEvent.click(screen.getByTestId("config-modal-close-btn"));

      expect(onHide).toHaveBeenCalledOnce();
    });

    it("asks before dropping a new parameter being typed", async () => {
      const onHide = vi.fn();
      await renderOpen(onHide);
      await userEvent.click(
        screen.getByRole("button", { name: /Add parameter/i }),
      );
      await userEvent.type(screen.getByPlaceholderText(/KEY_NAME/i), "TTL");

      await userEvent.keyboard("{Escape}");
      expect(onHide).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Discard" }));

      expect(onHide).toHaveBeenCalledOnce();
    });
  });
});

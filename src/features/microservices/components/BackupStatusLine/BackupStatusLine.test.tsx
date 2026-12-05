import { render, screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { server } from "@/shared/tests/mocks/server";
import { BackupStatusLine } from "./index";

const failing = {
  configured: true,
  status: null,
  problems: [{ kind: "missing", message: "No backup for 30 hours." }],
};

const answering = (fails: () => boolean) =>
  server.use(
    http.get("*/v1/backups/status", () =>
      fails()
        ? HttpResponse.json({ message: "Unavailable" }, { status: 503 })
        : HttpResponse.json({ data: failing }),
    ),
  );

describe("BackupStatusLine (EV-86, FEA-15)", () => {
  it("raises the problems of the backup", async () => {
    answering(() => false);
    render(<BackupStatusLine refreshedAt={new Date()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Database backup: No backup for 30 hours.",
    );
  });

  it("says when the backup status cannot be read", async () => {
    answering(() => true);
    render(<BackupStatusLine refreshedAt={new Date()} />);

    expect(
      await screen.findByText("The backup status cannot be read."),
    ).toBeInTheDocument();
  });

  // FEA-15: the alert vanished when the next reading failed
  it("keeps the last alert, said as not read again, when a reading fails", async () => {
    let fails = false;
    answering(() => fails);
    const readAt = new Date("2026-11-22T15:00:00Z");
    const { rerender } = render(<BackupStatusLine refreshedAt={readAt} />);
    await screen.findByRole("alert");

    fails = true;
    rerender(
      <BackupStatusLine refreshedAt={new Date("2026-11-22T15:00:30Z")} />,
    );

    expect(
      await screen.findByText(
        `State not read again since ${readAt.toLocaleTimeString()}: the last reading failed.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No backup for 30 hours.",
    );
  });
});

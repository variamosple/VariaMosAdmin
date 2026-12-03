import { ResponseModel } from "@variamosple/variamos-components";
import { describe, expect, it, vi } from "vitest";
import { changeFreshRow, ROW_CHANGED_MESSAGE } from "./freshRow";

vi.mock("@variamosple/variamos-components", async () => ({
  ResponseModel: (
    await import("@variamosple/variamos-components/dist/Model/ResponseModel.js")
  ).ResponseModel,
}));

interface Row {
  id?: number;
  name: string;
  isPublic: boolean;
}

const pageOf = (rows: Row[]) => {
  const response = new ResponseModel<Row[]>("query");
  response.data = rows;
  return response;
};

describe("changeFreshRow (FEB-07)", () => {
  it("changes the row as the service holds it now", async () => {
    const change = vi.fn(async (row: Row) => {
      const response = new ResponseModel<Row>("update");
      response.data = row;
      return response;
    });
    const onRowGone = vi.fn();

    // Renamed in the meantime: the new name is kept
    const answer = await changeFreshRow(
      async () => pageOf([{ id: 3, name: "Renamed", isPublic: false }]),
      3,
      (row) => change({ ...row, isPublic: true }),
      onRowGone,
    );

    expect(change).toHaveBeenCalledWith({
      id: 3,
      name: "Renamed",
      isPublic: true,
    });
    expect(answer.errorCode).toBeFalsy();
    expect(onRowGone).not.toHaveBeenCalled();
  });

  it("changes nothing and reads the list again when the row left the page", async () => {
    const change = vi.fn();
    const onRowGone = vi.fn();

    const answer = await changeFreshRow(
      async () => pageOf([{ id: 4, name: "Other", isPublic: false }]),
      3,
      change,
      onRowGone,
    );

    expect(change).not.toHaveBeenCalled();
    expect(onRowGone).toHaveBeenCalledOnce();
    expect(answer.message).toBe(ROW_CHANGED_MESSAGE);
  });

  it("passes on the failure of the read", async () => {
    const change = vi.fn();
    const answer = await changeFreshRow(
      async () =>
        new ResponseModel<Row[]>("query").withError(500, "Service down."),
      3,
      change,
      vi.fn(),
    );

    expect(change).not.toHaveBeenCalled();
    expect(answer.errorCode).toBe(500);
    expect(answer.message).toBe("Service down.");
  });
});

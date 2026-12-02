import { describe, expect, it } from "vitest";
import { MAX_PAGE_SIZE, PagedModel } from "./PagedModel";

describe("PagedModel", () => {
  it("asks for the first page of 20 items by default, as the library model did", () => {
    expect(new PagedModel()).toEqual({ pageNumber: 1, pageSize: 20 });
  });

  it("keeps the page asked for", () => {
    expect(new PagedModel(3, 50)).toEqual({ pageNumber: 3, pageSize: 50 });
  });

  it("never asks more than 100 items, nor fewer than one (EV-151)", () => {
    expect(new PagedModel(1, 500).pageSize).toBe(MAX_PAGE_SIZE);
    expect(new PagedModel(1, 100).pageSize).toBe(100);
    expect(new PagedModel(1, 0).pageSize).toBe(1);
    expect(new PagedModel(1, Number.NaN).pageSize).toBe(20);
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { isPublicRoute } from "./routePath";

describe("isPublicRoute", () => {
  afterEach(() => {
    window.location.hash = "";
  });

  it("knows the pages before sign-in, with or without a query", () => {
    for (const hash of ["#/login", "#/sign-up", "#/reset-password?token=x"]) {
      window.location.hash = hash;
      expect(isPublicRoute()).toBe(true);
    }
  });

  // FRS-10: the router shows these pages with a final slash too
  it("knows them with a final slash", () => {
    for (const hash of [
      "#/login/",
      "#/reset-password/?token=x",
      "#/sign-up//",
    ]) {
      window.location.hash = hash;
      expect(isPublicRoute()).toBe(true);
    }
  });

  it("does not take the other pages, nor the root, for public ones", () => {
    for (const hash of ["#/", "#/users", "#/users/login", ""]) {
      window.location.hash = hash;
      expect(isPublicRoute()).toBe(false);
    }
  });
});

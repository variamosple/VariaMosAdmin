// Fragment of an encoded address
// cspell:ignore Aalert
import { describe, expect, it } from "vitest";
import { safeRedirectOf } from "./SafeRedirect";

describe("safeRedirectOf", () => {
  it("keeps web addresses and paths of this site", () => {
    expect(safeRedirectOf("https://variamos.example/#/users")).toBe(
      "https://variamos.example/#/users",
    );
    expect(safeRedirectOf("http://localhost:3000/")).toBe(
      "http://localhost:3000/",
    );
    expect(safeRedirectOf("/users")).toBe("/users");
  });

  it("drops addresses that would run a script or open a document", () => {
    expect(safeRedirectOf("javascript:alert(1)")).toBeUndefined();
    expect(safeRedirectOf(" JavaScript:alert(1)")).toBeUndefined();
    expect(safeRedirectOf("data:text/html,<p>x</p>")).toBeUndefined();
    expect(safeRedirectOf("vbscript:x")).toBeUndefined();
  });

  // Never decoded here: once decoded, the first would run its script. As it
  // is, the browser reads both as paths of this site
  it("gives back an encoded or badly encoded value as it is", () => {
    expect(safeRedirectOf("javascript%3Aalert(1)")).toBe(
      "javascript%3Aalert(1)",
    );
    expect(safeRedirectOf("%E0%A4%A")).toBe("%E0%A4%A");
  });

  it("drops a missing or unreadable address", () => {
    expect(safeRedirectOf(undefined)).toBeUndefined();
    expect(safeRedirectOf(null)).toBeUndefined();
    expect(safeRedirectOf("")).toBeUndefined();
    expect(safeRedirectOf("http://[bad")).toBeUndefined();
  });
});

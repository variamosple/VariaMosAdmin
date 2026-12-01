// Fragments of encoded addresses
// cspell:ignore Fapp Aalert
import { describe, expect, it } from "vitest";
import { redirectToOf } from "./Redirect";

// FRS-08: redirectTo, as read from the query of the sign-in address
describe("redirectToOf", () => {
  it("reads a value encoded twice by AuthWrapper", () => {
    expect(redirectToOf("https%3A%2F%2Fh.example%2Fapp%2F%3Fq%3D1")).toBe(
      "https://h.example/app/?q=1",
    );
  });

  it("keeps a web address encoded once as it is", () => {
    expect(redirectToOf("https://h.example/app/?q=a%26b%3Dc")).toBe(
      "https://h.example/app/?q=a%26b%3Dc",
    );
  });

  it("keeps a value that cannot be decoded instead of failing", () => {
    expect(() => redirectToOf("%")).not.toThrow();
    expect(redirectToOf("%E0%A4%A")).toBe("%E0%A4%A");
  });

  it("still drops script addresses, encoded or not", () => {
    expect(redirectToOf("javascript%3Aalert(1)")).toBeUndefined();
    expect(redirectToOf("javascript:alert(1)")).toBeUndefined();
    expect(redirectToOf(null)).toBeUndefined();
    expect(redirectToOf("")).toBeUndefined();
  });
});

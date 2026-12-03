import { describe, expect, it } from "vitest";
import { ATTACHMENT_ACCEPT, attachmentProblem } from "./BugRules";

const fileOf = (name: string, size: number) => {
  const file = new File(["x"], name);
  Object.defineProperty(file, "size", { value: size });
  return file;
};

describe("attachment rules (FEA-18)", () => {
  it("takes the types and the size the service takes", () => {
    expect(attachmentProblem(fileOf("screen.PNG", 10))).toBeNull();
    expect(attachmentProblem(fileOf("server.log", 5 * 1024 * 1024))).toBeNull();
    expect(ATTACHMENT_ACCEPT).toBe(".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.log");
  });

  it("refuses another type or a larger file with the service's message", () => {
    expect(attachmentProblem(fileOf("notes.docx", 10))).toBe(
      "Unsupported file type. Allowed: PNG, JPEG, GIF, WebP, PDF, TXT, LOG.",
    );
    expect(attachmentProblem(fileOf("README", 10))).not.toBeNull();
    expect(attachmentProblem(fileOf("big.pdf", 5 * 1024 * 1024 + 1))).toBe(
      "The file exceeds the 5 MB limit.",
    );
  });
});

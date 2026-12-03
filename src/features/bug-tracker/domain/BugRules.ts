/**
 * The rules a bug report meets, the same on the screen as on the admin
 * service, so that a refusal comes before the upload (FEA-18).
 */

/** The longest title, the same when it is written and when it is approved. */
export const BUG_TITLE_MAX = 100;

// AllowedFileType.ts of variamos_ms_admin: 5 MB, and these extensions
const MAX_ATTACHMENT_SIZE_MB = 5;
const MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_SIZE_MB * 1024 * 1024;
const ALLOWED_EXTENSIONS = [
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "pdf",
  "txt",
  "log",
];
const ALLOWED_FILE_TYPES_LABEL = "PNG, JPEG, GIF, WebP, PDF, TXT, LOG";

/** The accept attribute of a file field: the files the service takes. */
export const ATTACHMENT_ACCEPT = ALLOWED_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(",");

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
};

/**
 * Why the service would refuse this file, in its words; null when it may
 * be sent. The service still reads the content: a renamed file is refused
 * there.
 */
export const attachmentProblem = (file: File): string | null => {
  if (!ALLOWED_EXTENSIONS.includes(extensionOf(file.name))) {
    return `Unsupported file type. Allowed: ${ALLOWED_FILE_TYPES_LABEL}.`;
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return `The file exceeds the ${MAX_ATTACHMENT_SIZE_MB} MB limit.`;
  }
  return null;
};

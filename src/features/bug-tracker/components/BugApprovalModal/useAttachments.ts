import { type ChangeEvent, useCallback, useState } from "react";
import { deleteAttachment, uploadAttachment } from "../../api/BugRepository";
import type { Bug, BugAttachment } from "../../domain/Bug";
import { attachmentProblem } from "../../domain/BugRules";

// The message of a failure, or the fallback when it has none
const messageOf = <Failure>(err: Failure, fallback: string) =>
  err instanceof Error && err.message !== "" ? err.message : fallback;

type SetError = (error: string | null) => void;

// The attachments of the bug, added or deleted before the approval
export const useAttachments = (bug: Bug | null, setModalError: SetError) => {
  const [attachments, setAttachments] = useState<BugAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [attachmentToDelete, setAttachmentToDelete] = useState<number | null>(
    null,
  );
  // An upload or a deletion is done at once, even if the approval is not
  const [changed, setChanged] = useState(false);

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !bug?.id) return;
    // A file the service would refuse is not sent (FEA-18)
    const refusal = attachmentProblem(file);
    if (refusal) {
      setModalError(refusal);
      e.target.value = "";
      return;
    }
    setIsUploading(true);
    setModalError(null);
    try {
      const response = await uploadAttachment(bug.id, file);
      if (response.errorCode) {
        setModalError(response.message || "Failed to upload attachment");
      } else if (response.data !== undefined) {
        const data = response.data;
        setAttachments((prev) => [...prev, data]);
        setChanged(true);
      }
    } catch (err) {
      setModalError(messageOf(err, "Upload error"));
    } finally {
      setIsUploading(false);
      e.target.value = ""; // reset file input
    }
  };

  const remove = async (attachmentId: number) => {
    setAttachmentToDelete(null);
    setModalError(null);
    try {
      const response = await deleteAttachment(attachmentId.toString());
      if (response.errorCode) {
        setModalError(response.message || "Failed to delete attachment");
      } else {
        setAttachments((prev) => prev.filter((att) => att.id !== attachmentId));
        setChanged(true);
      }
    } catch (err) {
      setModalError(messageOf(err, "Deletion error"));
    }
  };

  // The attachments of the bug the dialog opens on, none changed yet
  const resetTo = useCallback((list: BugAttachment[]) => {
    setAttachments(list);
    setAttachmentToDelete(null);
    setChanged(false);
  }, []);

  return {
    attachments,
    resetTo,
    changed,
    isUploading,
    attachmentToDelete,
    setAttachmentToDelete,
    upload,
    remove,
  };
};

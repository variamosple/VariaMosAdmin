// An administrator, as the bug tracker shows them
export interface BugUserRef {
  id: string;
  name: string;
}

import type { BugComponent } from "./BugComponent";
import type { BugPriority } from "./BugPriority";

export interface Bug {
  id?: string;
  title: string;
  description: string;
  priority: BugPriority;
  category: string;
  // Free text in reports older than the list of components
  component?: BugComponent | (string & {});
  status?: string;
  // False when the stored status is outside the list: the server shows the
  // bug as stored instead of failing the list (as nameValid, ADR-0151)
  statusValid?: boolean;
  githubRepo?: string;
  gitIssueNumber?: number;
  githubCreator?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: { id: string; name: string; email?: string };
  attachments?: BugAttachment[];
  reporterEmail?: string;
  // False when the stored address is malformed: the server sends it as
  // stored (to bug moderators only) instead of failing the list
  reporterEmailValid?: boolean;
  assignedAdmins?: BugUserRef[];
  // The report as its author wrote it, before an administrator reworded
  // it (EV-19). Sent to bug moderators (bugs::update) only, and absent when
  // the server keeps no original: report published before 2026-11-30, or
  // purged
  originalTitle?: string;
  originalDescription?: string;
  // True when the report was reworded. Computed by the server, which strips
  // the footer it adds under the issue text: the screen never compares texts
  reworded?: boolean;
}

export interface BugAttachment {
  id: number;
  filePath: string;
  fileType: string;
  bugId: string;
  createdAt?: string;
}

export interface BugStatusLog {
  id: number;
  status: string;
  comment?: string;
  changedAt: string;
  changedBy?: { id: string; name: string; email: string };
}

export interface RawBugNote {
  id: number;
  body: string;
  createdAt: string;
  author?: {
    name: string;
  };
}

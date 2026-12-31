import type { ResponseModel } from "@variamosple/variamos-components";
import { apiPath } from "@/shared/api/apiPath";
import { noData, parseResponse } from "@/shared/api/parseResponse";
import { toErrorResponse } from "@/shared/api/toErrorResponse";
import { ADMIN_CLIENT } from "@/shared/infrastructure/AxiosConfig";
import type {
  Bug,
  BugAttachment,
  BugStatusLog,
  BugUserRef,
  RawBugNote,
} from "../domain/Bug";
import type { BugFilter } from "../domain/BugFilter";
import type { BugPriority } from "../domain/BugPriority";
import {
  attachmentSchema,
  bugsSchema,
  notesSchema,
  textsSchema,
  userRefsSchema,
} from "./bugSchemas";

/** A bug to report: its text, priority, category and optional file. */
export interface NewBug {
  title: string;
  description: string;
  priority: BugPriority;
  category: string;
  githubRepo?: string;
  file?: File;
  component?: string;
}

export const queryBugs = (
  filter: BugFilter,
  signal?: AbortSignal,
): Promise<ResponseModel<Bug[]>> => {
  const failure = "Error when trying to query bugs, please try again later.";
  return ADMIN_CLIENT.get("/bugs", { params: filter, signal })
    .then((response) => parseResponse(bugsSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

/** A new status, with its comment and the fields an approval may correct. */
export interface BugStatusChange {
  status: string;
  comment?: string;
  title?: string;
  description?: string;
  priority?: string;
  category?: string;
  githubRepo?: string;
  component?: string;
}

export const createBug = (bug: NewBug): Promise<ResponseModel<Bug>> => {
  const {
    title,
    description,
    priority,
    category,
    githubRepo,
    file,
    component,
  } = bug;
  const formData = new FormData();
  formData.append("title", title);
  formData.append("description", description);
  formData.append("priority", priority);
  formData.append("category", category);
  if (component) {
    formData.append("component", component);
  }
  if (githubRepo) {
    formData.append("githubRepo", githubRepo);
  }
  if (file) {
    formData.append("file", file);
  }

  return ADMIN_CLIENT.post("/bugs", formData)
    .then((response) => response.data)
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to create bug, please try again later.",
      ),
    );
};

export const updateBugStatus = (
  bugId: string,
  change: BugStatusChange,
): Promise<ResponseModel<Bug>> => {
  const {
    status,
    comment,
    title,
    description,
    priority,
    category,
    githubRepo,
    component,
  } = change;
  return ADMIN_CLIENT.post(apiPath`/bugs/${bugId}/status`, {
    status,
    comment,
    title,
    description,
    priority,
    category,
    githubRepo,
    component: component || undefined,
  })
    .then((response) => response.data)
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to update bug status, please try again later.",
      ),
    );
};

export const addBugNote = (
  bugId: string,
  body: string,
): Promise<ResponseModel<BugStatusLog>> => {
  return ADMIN_CLIENT.post(apiPath`/bugs/${bugId}/notes`, { body })
    .then((response) => response.data)
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to add bug comment, please try again later.",
      ),
    );
};

export const queryAssignableUsers = (): Promise<
  ResponseModel<BugUserRef[]>
> => {
  const failure =
    "Error when trying to query assignable administrators, please try again later.";
  return ADMIN_CLIENT.get("/bugs/assignable-users")
    .then((response) => parseResponse(userRefsSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const setBugAssignees = (
  bugId: string,
  userIds: string[],
): Promise<ResponseModel<BugUserRef[]>> => {
  const failure =
    "Error when trying to assign the bug, please try again later.";
  return ADMIN_CLIENT.put(apiPath`/bugs/${bugId}/assignees`, { userIds })
    .then((response) => parseResponse(userRefsSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const queryBugRepos = (
  signal?: AbortSignal,
): Promise<ResponseModel<string[]>> => {
  const failure =
    "Error when trying to query bug repositories, please try again later.";
  return ADMIN_CLIENT.get("/bugs/repos", { signal })
    .then((response) => parseResponse(textsSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const queryCategories = (
  signal?: AbortSignal,
): Promise<ResponseModel<string[]>> => {
  const failure =
    "Error when trying to query bug categories, please try again later.";
  return ADMIN_CLIENT.get("/bugs/categories", { signal })
    .then((response) => parseResponse(textsSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const syncBugs = (): Promise<ResponseModel<void>> => {
  const failure =
    "Error when trying to synchronize bugs, please try again later.";
  return ADMIN_CLIENT.post("/bugs/sync")
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const queryLocalBugs = (
  filter: BugFilter,
  signal?: AbortSignal,
): Promise<ResponseModel<Bug[]>> => {
  const failure =
    "Error when trying to query local bugs, please try again later.";
  return ADMIN_CLIENT.get("/bugs/local", { params: filter, signal })
    .then((response) => parseResponse(bugsSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const rejectLocalBug = (id: string): Promise<ResponseModel<Bug>> => {
  return ADMIN_CLIENT.post(apiPath`/bugs/${id}/reject`)
    .then((response) => response.data)
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to reject local bug, please try again later.",
      ),
    );
};

export const restoreLocalBug = (id: string): Promise<ResponseModel<Bug>> => {
  return ADMIN_CLIENT.post(apiPath`/bugs/${id}/restore`)
    .then((response) => response.data)
    .catch((error) =>
      toErrorResponse(
        error,
        "Error when trying to restore local bug, please try again later.",
      ),
    );
};

export const uploadAttachment = (
  bugId: string,
  file: File,
): Promise<ResponseModel<BugAttachment>> => {
  const formData = new FormData();
  formData.append("file", file);
  const failure =
    "Error when trying to upload attachment, please try again later.";
  return ADMIN_CLIENT.post(apiPath`/bugs/${bugId}/attachments`, formData)
    .then((response) => parseResponse(attachmentSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const deleteAttachment = (
  attachmentId: string,
): Promise<ResponseModel<void>> => {
  const failure =
    "Error when trying to delete attachment, please try again later.";
  return ADMIN_CLIENT.delete(apiPath`/bugs/attachments/${attachmentId}`)
    .then((response) => parseResponse(noData, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

export const queryBugNotes = (
  bugId: string,
): Promise<ResponseModel<RawBugNote[]>> => {
  const failure =
    "Error when trying to query bug notes, please try again later.";
  return ADMIN_CLIENT.get(apiPath`/bugs/${bugId}/notes`)
    .then((response) => parseResponse(notesSchema, response.data, failure))
    .catch((error) => toErrorResponse(error, failure));
};

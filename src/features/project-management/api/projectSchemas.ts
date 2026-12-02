import * as z from "zod/mini";
import { optionalText } from "@/shared/api/schemas";
import type { Project } from "../domain/Entity/Project";

// Projects as vms_projects sends them to the administration (EV-97,
// services of the other teams). Its ResponseModel sends every empty field
// as null; the content of a project is the editor's JSON, kept as it is

const absent = <T>(schema: z.ZodMiniType<T>) =>
  z.pipe(
    z.optional(z.nullable(schema)),
    z.transform((value) => value ?? undefined),
  );

// vms_projects writes the date in UTC and sends it without its
// offset: read as UTC, not as a time of the browser (FEB-15)
const NO_OFFSET = /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
const utcDateTime = z.pipe(
  optionalText,
  z.transform((value) =>
    value !== undefined && NO_OFFSET.test(value) ? `${value}Z` : value,
  ),
);

const ownerSchema = z.looseObject({
  id: optionalText,
  name: optionalText,
  email: z.pipe(
    z.nullable(z.string()),
    z.transform((value) => value ?? ""),
  ),
});

export const projectSchema: z.ZodMiniType<Project> = z.looseObject({
  id: optionalText,
  name: optionalText,
  description: optionalText,
  author: optionalText,
  source: optionalText,
  date: utcDateTime,
  template: absent(z.boolean()),
  project: absent(
    z.custom<NonNullable<Project["project"]>>(
      (value) => typeof value === "object" && value !== null,
    ),
  ),
  owners: absent(z.array(ownerSchema)),
  isDeleted: absent(z.boolean()),
});

export const projectsSchema = z.array(projectSchema);

import * as z from "zod/mini";
import { optionalText } from "@/shared/api/schemas";
import type { ActionReceipt } from "../domain/actionFollowUp";
import type { BackgroundTask } from "../domain/backgroundTasks";
import type { BackupReport } from "../domain/backupStatus";
import type { MicroServiceConfigItem } from "../domain/Entity/MicroService";

// The parameters of a service as variamos_ms_admin serializes them (EV-97
// phase 2). They come from the global configurations: the type is free
// text there, "array" and "object" included
export const configItemSchema: z.ZodMiniType<MicroServiceConfigItem> =
  z.looseObject({
    id: z.optional(z.number()),
    serviceName: z.string(),
    key: z.string(),
    value: z.string(),
    type: z.string(),
    isSecret: z.boolean(),
    isReadOnly: z.boolean(),
    description: optionalText,
    updatedBy: optionalText,
    createdAt: optionalText,
    updatedAt: optionalText,
  });

export const configItemsSchema = z.array(configItemSchema);

// GET /v1/backups/status (EV-86): the nightly database backup
export const backupReportSchema: z.ZodMiniType<BackupReport> = z.looseObject({
  configured: z.boolean(),
  status: z.nullable(
    z.looseObject({
      file: z.nullable(z.string()),
      createdAt: z.nullable(z.string()),
      sizeBytes: z.nullable(z.number()),
    }),
  ),
  problems: z.array(z.looseObject({ kind: z.string(), message: z.string() })),
});

// GET /v1/background-tasks (ADM-N34): the runs of the admin's background tasks
const backgroundTaskSchema: z.ZodMiniType<BackgroundTask> = z.looseObject({
  name: z.string(),
  intervalMs: z.number(),
  running: z.boolean(),
  runningSince: z.optional(z.nullable(z.string())),
  stuck: z.optional(z.boolean()),
  lastRunAt: z.nullable(z.string()),
  lastSuccessAt: z.nullable(z.string()),
  lastFailureAt: z.nullable(z.string()),
  consecutiveFailures: z.number(),
});

export const backgroundTasksSchema = z.array(backgroundTaskSchema);

// PUT /v1/micro-services/:id/start and /restart: when the server acted, by
// its clock (FEA-12). A stop, and an older server, answer no data
export const actionReceiptSchema = z.pipe(
  z.optional(
    z.nullable(z.looseObject({ actedAt: z.iso.datetime({ offset: true }) })),
  ),
  z.transform(
    (data): ActionReceipt =>
      data ? { actedAt: Date.parse(data.actedAt) } : undefined,
  ),
);

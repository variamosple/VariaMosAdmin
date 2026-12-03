import * as z from "zod/mini";
import { optionalText } from "@/shared/api/schemas";
import type {
  AcceptedValues,
  Configuration,
  ConfigurationAnnouncement,
  ConfigurationValue,
} from "../domain/Entity/Configuration";
import type { ScheduledChange } from "../domain/Entity/ScheduledChange";

// The configurations as variamos_ms_admin serializes them
// (ConfigurationRouter, ScheduledConfigurationChangeRouter), so that an
// unexpected answer becomes an error and not a broken page (FEB-18)

// Any JSON value: its shape is that of the setting's type
const configurationValue = z.custom<ConfigurationValue>(
  (value) => value !== undefined,
);

// A number the server may leave out or send as null; read as absent
const optionalNumber = z.pipe(
  z.optional(z.nullable(z.number())),
  z.transform((value) => value ?? undefined),
);

const acceptedValuesSchema: z.ZodMiniType<AcceptedValues> = z.looseObject({
  text: z.string(),
  min: optionalNumber,
  max: optionalNumber,
  unit: optionalText,
  format: z.optional(z.enum(["timeZone", "timeSpan"])),
});

const announcementSchema: z.ZodMiniType<ConfigurationAnnouncement> =
  z.looseObject({
    title: z.string(),
    body: z.string(),
    note: optionalText,
  });

// A date the server sends as ISO text, kept as text
const optionalInstant = optionalText;

export const configurationSchema: z.ZodMiniType<Configuration> = z.looseObject({
  id: optionalNumber,
  key: z.string(),
  value: configurationValue,
  type: z.enum(["boolean", "string", "number", "array", "object"]),
  category: z.string(),
  requiresMfa: z.boolean(),
  isSecret: z.boolean(),
  environmentScope: z.enum(["production", "development", "test", "all"]),
  isReadOnly: z.boolean(),
  isApplied: z.optional(z.boolean()),
  accepts: z.optional(acceptedValuesSchema),
  announcement: z.optional(announcementSchema),
  targetServices: z.array(z.string()),
  description: optionalText,
  updatedBy: optionalText,
  createdAt: optionalInstant,
  updatedAt: optionalInstant,
});

export const configurationsSchema = z.array(configurationSchema);

export const scheduledChangeSchema: z.ZodMiniType<ScheduledChange> =
  z.looseObject({
    id: z.number(),
    key: z.string(),
    previousValue: configurationValue,
    newValue: configurationValue,
    dueAt: z.string(),
    status: z.enum([
      "scheduled",
      "applied",
      "cancelled",
      "conflict",
      "refused",
    ]),
    reason: z.nullable(z.string()),
    createdBy: z.string(),
    updatedBy: z.nullable(z.string()),
    createdAt: z.string(),
    updatedAt: z.string(),
    resolvedAt: z.nullable(z.string()),
    announcement: z.optional(announcementSchema),
  });

export const scheduledChangesSchema = z.array(scheduledChangeSchema);

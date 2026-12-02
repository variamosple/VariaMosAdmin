import type { FC } from "react";
import {
  type DateValue,
  formatDate,
  formatDateTime,
  formatZonedDateTime,
  toDate,
} from "@/shared/constants";

interface DateTimeProps {
  value: DateValue;
  /** Shows the day only. */
  dateOnly?: boolean;
  /** The zone to show the date in; the browser's when not given. */
  timeZone?: string;
}

/**
 * A date shown the same way on every screen (UX-31). The `<time>` element
 * carries the exact moment for the browser and assistive technologies; its
 * tooltip names the time zone the date is shown in.
 */
export const DateTime: FC<DateTimeProps> = ({
  value,
  dateOnly = false,
  timeZone,
}) => {
  const date = toDate(value);
  if (!date) return <>N/A</>;
  return (
    <time
      dateTime={date.toISOString()}
      title={formatZonedDateTime(date, timeZone)}
    >
      {dateOnly ? formatDate(date, timeZone) : formatDateTime(date, timeZone)}
    </time>
  );
};

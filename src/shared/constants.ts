export type DateValue = Date | string | number | null | undefined;

/** The date, or undefined when the value is missing or not a date. */
export const toDate = (date: DateValue): Date | undefined => {
  if (!date) return undefined;
  const parsedDate = date instanceof Date ? date : new Date(date);
  return Number.isNaN(parsedDate.getTime()) ? undefined : parsedDate;
};

// One locale for every date of the interface (UX-31): "2026-10-09, 14:05",
// in the time zone of the browser.
const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
};
const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
};

// A given zone, else the browser's
const inZone = (timeZone?: string): Intl.DateTimeFormatOptions =>
  timeZone ? { timeZone } : {};

export const formatDateTime = (date: DateValue, timeZone?: string): string => {
  const parsedDate = toDate(date);
  if (!parsedDate) return "N/A";
  return new Intl.DateTimeFormat("en-CA", {
    ...DATE_FORMAT,
    ...TIME_FORMAT,
    ...inZone(timeZone),
  }).format(parsedDate);
};

export const formatDate = (date: DateValue, timeZone?: string): string => {
  const parsedDate = toDate(date);
  if (!parsedDate) return "N/A";
  return new Intl.DateTimeFormat("en-CA", {
    ...DATE_FORMAT,
    ...inZone(timeZone),
  }).format(parsedDate);
};

/** The date and time with the name of their time zone: "2026-10-09, 14:05 CET". */
export const formatZonedDateTime = (date: Date, timeZone?: string): string =>
  new Intl.DateTimeFormat("en-CA", {
    ...DATE_FORMAT,
    ...TIME_FORMAT,
    timeZoneName: "short",
    ...inZone(timeZone),
  }).format(date);

export const formatBoolean = (
  value?: boolean,
  yesValue = "Yes",
  noValue = "No",
  nullValue?: string,
) => {
  if (value === undefined || value === null) return nullValue || "";

  return value ? yesValue : noValue;
};

/**
 * A name as a list shows it: an item stored without one gets a word, not an
 * empty cell (FEB-09).
 */
export const shownName = (name?: string | null): string =>
  name?.trim() ? name : "(unnamed)";

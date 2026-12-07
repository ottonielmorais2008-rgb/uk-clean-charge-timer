const UK_TIME_ZONE = "Europe/London";

/** Parses the API's "2026-12-07T20:00Z" timestamps (and full ISO strings). */
export function parseApiTime(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid timestamp: ${value}`);
  }
  return date;
}

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dayFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
});

const zoneFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TIME_ZONE,
  timeZoneName: "short",
});

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: UK_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "20:00" in UK time (GMT or BST, whichever applies at that instant). */
export function formatUkTime(value: string | Date): string {
  return timeFmt.format(typeof value === "string" ? parseApiTime(value) : value);
}

/** "Mon 7 Dec" in UK time. */
export function formatUkDay(value: string | Date): string {
  return dayFmt.format(typeof value === "string" ? parseApiTime(value) : value);
}

/** "GMT" or "BST" for that instant in the UK. */
export function ukZoneName(value: string | Date): string {
  const parts = zoneFmt.formatToParts(typeof value === "string" ? parseApiTime(value) : value);
  return parts.find((p) => p.type === "timeZoneName")?.value ?? "";
}

/** Calendar day in UK time as YYYY-MM-DD, used to group periods by day. */
export function ukDayKey(value: string | Date): string {
  return dayKeyFmt.format(typeof value === "string" ? parseApiTime(value) : value);
}

/**
 * A window like "Mon 7 Dec, 23:00 to Tue 8 Dec, 02:00 GMT".
 * The day is repeated only when the window crosses midnight in UK time,
 * and the zone name is repeated when the clocks change inside the window.
 */
export function formatUkRange(from: string, to: string): string {
  const startZone = ukZoneName(from);
  const endZone = ukZoneName(to);
  const sameDay = ukDayKey(from) === ukDayKey(to);
  const start = `${formatUkDay(from)}, ${formatUkTime(from)}${startZone !== endZone ? ` ${startZone}` : ""}`;
  const end = sameDay
    ? formatUkTime(to)
    : `${formatUkDay(to)}, ${formatUkTime(to)}`;
  return `${start} to ${end} ${endZone}`;
}

/** Formats the API query time as YYYY-MM-DDThh:mmZ (the only form the API accepts). */
export function toApiQueryTime(date: Date): string {
  return date.toISOString().slice(0, 16) + "Z";
}

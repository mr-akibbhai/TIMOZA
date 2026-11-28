import { Temporal } from "@js-temporal/polyfill";
let downloadAdapter: ((name: string, text: string, mime: string) => void) | undefined;
export function setDownloadAdapter(adapter: (name: string, text: string, mime: string) => void) { downloadAdapter = adapter; }
export const DEFAULT_TIMEZONE = "Asia/Dhaka";
export function toLocalInput(iso: string, timezone = DEFAULT_TIMEZONE) {
  return Temporal.Instant.from(iso)
    .toZonedDateTimeISO(timezone)
    .toPlainDateTime()
    .toString({ smallestUnit: "minute" });
}
export function fromLocalInput(local: string, timezone = DEFAULT_TIMEZONE) {
  return Temporal.PlainDateTime.from(local)
    .toZonedDateTime(timezone, { disambiguation: "reject" })
    .toInstant()
    .toString();
}
export function dateKey(
  iso: string | number | Date,
  timezone = DEFAULT_TIMEZONE,
) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}
export function formatDate(
  iso: string | number | Date,
  timezone = DEFAULT_TIMEZONE,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  },
) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    ...options,
  }).format(new Date(iso));
}
export function localDay(iso: string, timezone = DEFAULT_TIMEZONE) {
  return Temporal.Instant.from(iso).toZonedDateTimeISO(timezone).toPlainDate();
}
export function download(
  name: string,
  text: string,
  type = "application/json",
) {
  if (downloadAdapter) { downloadAdapter(name, text, type); return; }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(rows: unknown[][]) {
  return rows
    .map((r) =>
      r
        .map(
          (c) =>
            `"${String(c ?? "")
              .replace(/^[=+@\-\t\r]/, "'$&")
              .replaceAll('"', '""')}"`,
        )
        .join(","),
    )
    .join("\r\n");
}

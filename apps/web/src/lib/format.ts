/** Dates come from the API in UTC; always render them in the stadium's timezone. */
export function fmtDate(iso: string | Date, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(new Date(iso));
}
export function fmtTime(iso: string | Date, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz, timeZoneName: "short" }).format(new Date(iso));
}

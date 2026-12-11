/** "Add to calendar" links for a booked match. Works with Google Calendar and any .ics app (Apple, Outlook). */
export interface CalendarEntry {
  /** Stable id, so importing the same match twice updates it instead of duplicating. */
  uid: string;
  title: string;
  startsAt: string;
  location: string;
  details: string;
}

const MATCH_MS = 2 * 60 * 60 * 1000;
/** 2027-01-20T20:00:00.000Z -> 20270120T200000Z */
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const escapeIcs = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

export function googleCalendarUrl(e: CalendarEntry) {
  const start = Date.parse(e.startsAt);
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(start)}/${stamp(start + MATCH_MS)}`, location: e.location, details: e.details });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function icsHref(e: CalendarEntry) {
  const start = Date.parse(e.startsAt);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//STADIA//Tickets//EN", "BEGIN:VEVENT",
    `UID:${e.uid}@stadia`, `DTSTAMP:${stamp(start)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + MATCH_MS)}`,
    `SUMMARY:${escapeIcs(e.title)}`, `LOCATION:${escapeIcs(e.location)}`, `DESCRIPTION:${escapeIcs(e.details)}`,
    "BEGIN:VALARM", "TRIGGER:-PT4H", "ACTION:DISPLAY", `DESCRIPTION:${escapeIcs(e.title)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}

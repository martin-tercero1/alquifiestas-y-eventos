import { coupleNames, type InvitationContent } from "./content";

/**
 * "Agregar al calendario": an .ics file and a Google Calendar link built from
 * the same event.
 *
 * Times in content are Nicaragua local time. Nicaragua is UTC-6 all year (no
 * daylight saving), so converting to UTC is a fixed +6h — no tz database, and
 * no VTIMEZONE block for calendar apps to misread.
 *
 * With no time at all the event is all-day, which every calendar handles.
 */

const MANAGUA_UTC_OFFSET_H = 6;
const DEFAULT_DURATION_H = 6;

export type CalendarEvent = {
  title: string;
  details: string;
  location: string;
  /** All-day: YYYYMMDD. Timed: YYYYMMDDTHHMMSSZ (UTC). */
  start: string;
  end: string;
  allDay: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");

function utcStamp(d: Date): string {
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`
  );
}

export function buildEvent(
  eventDate: string,
  content: InvitationContent,
  pageUrl: string,
): CalendarEvent {
  const first = content.ceremony ?? content.reception;
  const time = content.ceremony?.time ?? content.reception?.time ?? null;
  const location = [first?.name, first?.address].filter(Boolean).join(", ");
  const title = `Boda de ${coupleNames(content)}`;
  const details = `Tu invitación: ${pageUrl}`;

  const [y, m, d] = eventDate.split("-").map(Number);

  if (!time) {
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    return {
      title,
      details,
      location,
      start: eventDate.replaceAll("-", ""),
      end: `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`,
      allDay: true,
    };
  }

  const [hh, mm] = time.split(":").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, hh + MANAGUA_UTC_OFFSET_H, mm));
  const end = new Date(start.getTime() + DEFAULT_DURATION_H * 3600 * 1000);
  return { title, details, location, start: utcStamp(start), end: utcStamp(end), allDay: false };
}

/** RFC 5545 text escaping. */
const esc = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function toIcs(ev: CalendarEvent, uid: string): string {
  const dt = ev.allDay
    ? [`DTSTART;VALUE=DATE:${ev.start}`, `DTEND;VALUE=DATE:${ev.end}`]
    : [`DTSTART:${ev.start}`, `DTEND:${ev.end}`];
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Alquifiestas y Eventos//Invitaciones//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${utcStamp(new Date())}`,
    ...dt,
    `SUMMARY:${esc(ev.title)}`,
    `DESCRIPTION:${esc(ev.details)}`,
    ev.location ? `LOCATION:${esc(ev.location)}` : null,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}

export function googleCalendarUrl(ev: CalendarEvent): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: `${ev.start}/${ev.end}`,
    details: ev.details,
    location: ev.location,
    ctz: "America/Managua",
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

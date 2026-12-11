import { buildEvent, googleCalendarUrl } from "@/lib/invitations/calendar";
import { calendarFileUrl, invitationUrl } from "@/lib/invitations/format";
import type { PublicInvitation } from "@/lib/invitations/load";

/**
 * Two links, because guests split two ways: Android + Gmail users want Google
 * Calendar; iPhone users get the .ics, which iOS opens straight into Calendar.
 */
export function CalendarLinks({ invitation }: { invitation: PublicInvitation }) {
  const ev = buildEvent(invitation.eventDate, invitation.content, invitationUrl(invitation.slug));
  const cls =
    "inline-flex min-h-11 items-center rounded-full border border-[var(--inv-rule)] bg-[var(--inv-paper)] px-4 text-sm font-semibold text-[var(--inv-olive)] transition-colors hover:border-[var(--inv-olive)]";
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <a href={googleCalendarUrl(ev)} target="_blank" rel="noopener noreferrer" className={cls}>
        Google Calendar
      </a>
      <a href={calendarFileUrl(invitation.slug)} className={cls}>
        Calendario del iPhone
      </a>
    </div>
  );
}

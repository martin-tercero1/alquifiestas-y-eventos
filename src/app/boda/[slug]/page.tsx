import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarLinks } from "@/components/invitacion/CalendarLinks";
import { InvitationView } from "@/components/invitacion/InvitationView";
import { coupleNames } from "@/lib/invitations/content";
import { weddingDate } from "@/lib/invitations/format";
import { loadPublicInvitation } from "@/lib/invitations/load";

/**
 * The generic invitation, /boda/[slug]: view-only (Brief 06, open question 2 —
 * RSVP happens on each party's personal link, so nobody can confirm for a
 * family they are not).
 *
 * Dynamic on every request: the couple edits content up to the day, and
 * path revalidation does not purge on this host (see catalog notes).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/boda/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const inv = await loadPublicInvitation(slug);
  if (!inv) return { title: { absolute: "Invitación" } };
  const names = coupleNames(inv.content);
  const when = weddingDate(inv.eventDate);
  return {
    title: { absolute: `${names} · Nuestra boda` },
    description: `Te invitamos a celebrar con nosotros el ${when}.`,
    openGraph: {
      type: "website",
      title: `${names} · Nuestra boda`,
      description: `Te invitamos a celebrar con nosotros el ${when}.`,
    },
  };
}

export default async function InvitationPage({ params }: PageProps<"/boda/[slug]">) {
  const { slug } = await params;
  const invitation = await loadPublicInvitation(slug);
  if (!invitation) notFound();

  return (
    <InvitationView
      invitation={invitation}
      calendar={<CalendarLinks invitation={invitation} />}
      envelope={{ to: null }}
    />
  );
}

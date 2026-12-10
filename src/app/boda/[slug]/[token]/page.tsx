import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarLinks } from "@/components/invitacion/CalendarLinks";
import { InvitationView } from "@/components/invitacion/InvitationView";
import { RsvpCard } from "@/components/invitacion/RsvpCard";
import { coupleNames } from "@/lib/invitations/content";
import { weddingDate } from "@/lib/invitations/format";
import { loadPartyInvitation } from "@/lib/invitations/load";

/**
 * A party's personal invitation, /boda/[slug]/[token]: the same invitation
 * plus the RSVP card for this one family. The link is the credential — the
 * token is 128 random bits and the page is never indexed.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/boda/[slug]/[token]">): Promise<Metadata> {
  const { slug, token } = await params;
  const loaded = await loadPartyInvitation(slug, token);
  if (!loaded) return { title: { absolute: "Invitación" } };
  const names = coupleNames(loaded.invitation.content);
  const description = `${loaded.party.name}: te invitamos a celebrar con nosotros el ${weddingDate(loaded.invitation.eventDate)}. Confirmá tu asistencia aquí.`;
  return {
    title: { absolute: `${names} · Nuestra boda` },
    description,
    openGraph: { type: "website", title: `${names} · Nuestra boda`, description },
  };
}

export default async function PartyInvitationPage({ params }: PageProps<"/boda/[slug]/[token]">) {
  const { slug, token } = await params;
  const loaded = await loadPartyInvitation(slug, token);
  if (!loaded) notFound();
  const { invitation, party } = loaded;
  const calendar = <CalendarLinks invitation={invitation} />;

  return (
    <InvitationView
      invitation={invitation}
      envelope={{ to: party.name }}
      rsvp={
        <RsvpCard
          slug={slug}
          token={token}
          party={party}
          rsvpOpen={invitation.rsvpOpen}
          rsvpDeadline={invitation.rsvpDeadline}
          calendar={calendar}
        />
      }
    />
  );
}

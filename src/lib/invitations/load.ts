import { supabase } from "@/lib/supabase/client";
import { parseContent, type InvitationContent } from "./content";

/**
 * Server-side reads for the invitation pages.
 *
 * Both go through the token-keyed RPCs (see the wedding_invitations
 * migration): anon cannot read the tables at all, so the public client and the
 * publishable key are enough, and there is no session to forward.
 *
 * Every failure — draft, archived, wrong token, network — comes back as null
 * and the page renders notFound(). A guest gains nothing from knowing which.
 */

export type PublicInvitation = {
  slug: string;
  theme: string;
  eventDate: string;
  rsvpDeadline: string | null;
  rsvpOpen: boolean;
  content: InvitationContent;
};

export type PartyResponse = {
  attending: boolean;
  seatsConfirmed: number;
  dietaryNotes: string | null;
  message: string | null;
  respondedAt: string;
};

export type Party = {
  name: string;
  seatsAllowed: number;
  response: PartyResponse | null;
};

type Raw = Record<string, unknown>;

function toInvitation(raw: Raw): PublicInvitation {
  return {
    slug: String(raw.slug),
    theme: String(raw.theme ?? "clasico"),
    eventDate: String(raw.event_date),
    rsvpDeadline: (raw.rsvp_deadline as string | null) ?? null,
    rsvpOpen: raw.rsvp_open === true,
    content: parseContent(raw.content),
  };
}

export function toResponse(raw: unknown): PartyResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Raw;
  return {
    attending: r.attending === true,
    seatsConfirmed: Number(r.seats_confirmed ?? 0),
    dietaryNotes: (r.dietary_notes as string | null) ?? null,
    message: (r.message as string | null) ?? null,
    respondedAt: String(r.responded_at),
  };
}

export async function loadPublicInvitation(slug: string): Promise<PublicInvitation | null> {
  const { data, error } = await supabase.rpc("invitation_public", { p_slug: slug });
  const r = data as Raw | null;
  if (error || !r || r.ok !== true) return null;
  return toInvitation(r.invitation as Raw);
}

export async function loadPartyInvitation(
  slug: string,
  token: string,
): Promise<{ invitation: PublicInvitation; party: Party } | null> {
  const { data, error } = await supabase.rpc("invitation_party", {
    p_slug: slug,
    p_token: token,
  });
  const r = data as Raw | null;
  if (error || !r || r.ok !== true) return null;
  const p = r.party as Raw;
  return {
    invitation: toInvitation(r.invitation as Raw),
    party: {
      name: String(p.name),
      seatsAllowed: Number(p.seats_allowed),
      response: toResponse(p.response),
    },
  };
}

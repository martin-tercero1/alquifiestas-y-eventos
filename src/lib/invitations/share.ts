import { longDate } from "@/lib/format";
import { coupleNames, type InvitationContent } from "./content";
import { invitationUrl } from "./format";

/**
 * WhatsApp messages the couple sends to each party. wa.me with a phone opens
 * that chat; without one it opens the contact picker, so a party with no
 * number on file is still one tap away.
 *
 * Written in the couple's voice — this is their message, not the business's.
 */

function waLink(phone: string | null, text: string): string {
  const base = phone ? `https://wa.me/${phone}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function inviteMessage(
  content: InvitationContent,
  eventDate: string,
  slug: string,
  party: { name: string; token: string; seatsAllowed: number },
): string {
  const many = party.seatsAllowed > 1;
  return (
    `¡Hola, ${party.name}! 💍\n\n` +
    `Con mucha alegría ${many ? "les" : "te"} compartimos nuestra invitación de boda para el ${longDate(eventDate)}.\n\n` +
    `Ahí ${many ? "encuentran" : "encontrás"} todos los detalles y ${many ? "pueden confirmar su" : "podés confirmar tu"} asistencia:\n` +
    `${invitationUrl(slug, party.token)}\n\n` +
    `Con cariño, ${coupleNames(content)}`
  );
}

export function reminderMessage(
  content: InvitationContent,
  slug: string,
  deadline: string | null,
  party: { name: string; token: string; seatsAllowed: number },
): string {
  const many = party.seatsAllowed > 1;
  return (
    `¡Hola, ${party.name}! ${many ? "Les escribimos para recordarles confirmar su" : "Te escribimos para recordarte confirmar tu"} asistencia a nuestra boda` +
    (deadline ? ` antes del ${longDate(deadline)}` : "") +
    `. Es un toque:\n${invitationUrl(slug, party.token)}\n\n` +
    `¡Gracias! ${coupleNames(content)}`
  );
}

export const inviteLink = (phone: string | null, text: string) => waLink(phone, text);

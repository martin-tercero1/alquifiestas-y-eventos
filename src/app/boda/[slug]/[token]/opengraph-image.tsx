import { shareImage, SHARE_IMAGE_SIZE } from "@/lib/invitations/shareImage";
import { loadPublicInvitation } from "@/lib/invitations/load";

/**
 * Preview for a party's personal link. Same card as the generic one, looked up
 * by slug only: the crawler never needs the token, and an image that rendered
 * the guest's name would put it in WhatsApp's cache too.
 */
export const dynamic = "force-dynamic";
export const alt = "Invitación de boda";
export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return shareImage(await loadPublicInvitation(slug));
}

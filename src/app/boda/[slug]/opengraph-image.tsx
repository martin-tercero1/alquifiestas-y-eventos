import { shareImage, SHARE_IMAGE_SIZE } from "@/lib/invitations/shareImage";
import { loadPublicInvitation } from "@/lib/invitations/load";

/** WhatsApp / social preview for /boda/[slug]. */
export const dynamic = "force-dynamic";
export const alt = "Invitación de boda";
export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return shareImage(await loadPublicInvitation(slug));
}

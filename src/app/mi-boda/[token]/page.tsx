import { notFound } from "next/navigation";
import { CoupleAdmin } from "@/components/invitacion/admin/CoupleAdmin";
import { loadAdmin } from "@/lib/invitations/admin";

/**
 * /mi-boda/[adminToken] — where the couple edits their invitation, manages the
 * guest list and watches confirmations come in. First render is server-side;
 * every edit after that goes straight to the database from the browser and
 * re-reads, so two people editing from two phones converge on reload.
 */
export const dynamic = "force-dynamic";

export default async function MiBodaPage({ params }: PageProps<"/mi-boda/[token]">) {
  const { token } = await params;
  const invitation = await loadAdmin(token);
  if (!invitation) notFound();
  return <CoupleAdmin adminToken={token} initial={invitation} />;
}

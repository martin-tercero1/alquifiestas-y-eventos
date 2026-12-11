import { buildEvent, toIcs } from "@/lib/invitations/calendar";
import { invitationUrl } from "@/lib/invitations/format";
import { loadPublicInvitation } from "@/lib/invitations/load";

/** The .ics for "Calendario del iPhone". Published invitations only. */
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: RouteContext<"/boda/[slug]/calendario">) {
  const { slug } = await ctx.params;
  const inv = await loadPublicInvitation(slug);
  if (!inv) return new Response("No encontrada", { status: 404 });

  const ics = toIcs(
    buildEvent(inv.eventDate, inv.content, invitationUrl(slug)),
    `boda-${slug}@alquifiestasyeventos.com`,
  );

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="boda-${slug}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}

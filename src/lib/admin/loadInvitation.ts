// Server-only: serverClient reads the staff session from request cookies.
import { serverClient } from "@/lib/supabase/server";
import { coupleNames, parseContent } from "@/lib/invitations/content";

/**
 * The wedding invitation attached to an order, for the Detalle screen
 * (Brief 06, slice 4). Staff read the tables directly — RLS lets any signed-in
 * staff member see invitations, exactly like orders.
 *
 * At most one per order in practice; if staff ever made two, the newest
 * non-archived one is the one shown.
 */
export type OrderInvitation = {
  id: string;
  slug: string;
  adminToken: string;
  status: "draft" | "published" | "archived";
  eventDate: string;
  names: string;
  headcount: {
    parties: number;
    seatsAllowed: number;
    seatsConfirmed: number;
    partiesPending: number;
    seatsPending: number;
  };
};

export async function loadOrderInvitation(orderId: string): Promise<OrderInvitation | null> {
  const supabase = await serverClient();

  const { data: inv } = await supabase
    .from("invitations" as never)
    .select("id, slug, admin_token, status, event_date, content")
    .eq("order_id", orderId)
    .neq("status", "archived")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!inv) return null;
  const row = inv as {
    id: string;
    slug: string;
    admin_token: string;
    status: OrderInvitation["status"];
    event_date: string;
    content: unknown;
  };

  const { data: hc } = await supabase
    .from("invitation_headcount" as never)
    .select("parties, seats_allowed, seats_confirmed, parties_pending, seats_pending")
    .eq("invitation_id", row.id)
    .maybeSingle();
  const h = (hc ?? {}) as Record<string, number | null>;

  return {
    id: row.id,
    slug: row.slug,
    adminToken: row.admin_token,
    status: row.status,
    eventDate: row.event_date,
    names: coupleNames(parseContent(row.content)),
    headcount: {
      parties: Number(h.parties ?? 0),
      seatsAllowed: Number(h.seats_allowed ?? 0),
      seatsConfirmed: Number(h.seats_confirmed ?? 0),
      partiesPending: Number(h.parties_pending ?? 0),
      seatsPending: Number(h.seats_pending ?? 0),
    },
  };
}

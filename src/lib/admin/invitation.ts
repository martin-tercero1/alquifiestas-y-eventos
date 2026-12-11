import { panelClient } from "@/lib/supabase/panel";

/**
 * Creating a wedding invitation from an order (Brief 06, slice 4).
 *
 * Staff type only what they know at the counter — the two first names and the
 * wedding date. Everything else the couple writes themselves at /mi-boda.
 */

/** "Ana Sofía", "Luis" → "ana-sofia-y-luis". Matches the DB slug check. */
export function slugify(a: string, b: string): string {
  const part = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return [part(a), part(b)].filter(Boolean).join("-y-").slice(0, 50).replace(/-+$/, "");
}

export type CreateResult =
  | { ok: true; adminToken: string; slug: string }
  | { ok: false; message: string };

/**
 * Tries "ana-y-luis", then "ana-y-luis-2027", then "-2027-2"… so two couples
 * with the same names never block each other and nobody has to invent a slug.
 */
export async function createInvitation(args: {
  orderId: string;
  partnerA: string;
  partnerB: string;
  eventDate: string;
}): Promise<CreateResult> {
  const base = slugify(args.partnerA, args.partnerB);
  if (base.length < 3) return { ok: false, message: "Escribí los nombres de los novios." };
  const year = args.eventDate.slice(0, 4);
  const candidates = [base, `${base}-${year}`, ...[2, 3, 4, 5].map((k) => `${base}-${year}-${k}`)];

  for (const slug of candidates) {
    const { data, error } = await panelClient().rpc("create_invitation", {
      p_order_id: args.orderId,
      p_customer_id: null,
      p_slug: slug,
      p_event_date: args.eventDate,
      p_theme: "clasico",
      p_content: { v: 1, partner_a: args.partnerA.trim(), partner_b: args.partnerB.trim() },
    });
    if (error) {
      return { ok: false, message: "No se pudo crear. Revisá la conexión y probá otra vez." };
    }
    const r = (data ?? {}) as { ok?: boolean; error?: string; admin_token?: string };
    if (r.ok && r.admin_token) return { ok: true, adminToken: r.admin_token, slug };
    if (r.error !== "slug_taken") {
      return { ok: false, message: "No se pudo crear la invitación. Revisá la fecha y los nombres." };
    }
  }
  return { ok: false, message: "Ya hay varias invitaciones con esos nombres. Probá agregando un apellido." };
}

/** The message staff send the couple: their private link, and what it is for. */
export function coupleLinkMessage(names: string, adminUrl: string): string {
  return (
    `¡Hola! Aquí está el enlace para armar la invitación digital de su boda (${names}):\n\n` +
    `${adminUrl}\n\n` +
    `Ahí pueden escribir los detalles, agregar a sus invitados y ver quién confirma. ` +
    `Es privado: no lo compartan con los invitados — a ellos se les manda su propio enlace desde ahí.\n\n` +
    `Alquifiestas y Eventos`
  );
}

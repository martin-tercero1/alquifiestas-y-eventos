import { supabase } from "@/lib/supabase/client";
import { parseContent, type InvitationContent } from "./content";

/**
 * The couple's side of an invitation (/mi-boda/[adminToken]).
 *
 * The couple has no account: the admin token in the URL is the credential, and
 * every read and write goes through the invitation_admin_* functions, which
 * check it. Callable from the server (first render) and from the browser
 * (after each edit) with the same publishable-key client.
 */

export type AdminParty = {
  id: string;
  name: string;
  seatsAllowed: number;
  phone: string | null;
  token: string;
  openedAt: string | null;
  attending: boolean | null;
  seatsConfirmed: number;
  dietaryNotes: string | null;
  message: string | null;
  respondedAt: string | null;
};

export type Headcount = {
  parties: number;
  seatsAllowed: number;
  seatsConfirmed: number;
  partiesAttending: number;
  partiesDeclined: number;
  partiesPending: number;
  seatsPending: number;
};

export type AdminInvitation = {
  slug: string;
  theme: string;
  status: "draft" | "published" | "archived";
  eventDate: string;
  rsvpDeadline: string | null;
  rsvpOpen: boolean;
  content: InvitationContent;
  headcount: Headcount;
  parties: AdminParty[];
};

type Raw = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (typeof v === "string" ? v : null);

function parse(r: Raw): AdminInvitation {
  const inv = r.invitation as Raw;
  const h = (r.headcount ?? {}) as Raw;
  return {
    slug: String(inv.slug),
    theme: String(inv.theme ?? "clasico"),
    status: (inv.status as AdminInvitation["status"]) ?? "draft",
    eventDate: String(inv.event_date),
    rsvpDeadline: s(inv.rsvp_deadline),
    rsvpOpen: inv.rsvp_open === true,
    content: parseContent(inv.content),
    headcount: {
      parties: n(h.parties),
      seatsAllowed: n(h.seats_allowed),
      seatsConfirmed: n(h.seats_confirmed),
      partiesAttending: n(h.parties_attending),
      partiesDeclined: n(h.parties_declined),
      partiesPending: n(h.parties_pending),
      seatsPending: n(h.seats_pending),
    },
    parties: ((r.parties as Raw[]) ?? []).map((p) => ({
      id: String(p.id),
      name: String(p.name),
      seatsAllowed: n(p.seats_allowed),
      phone: s(p.phone),
      token: String(p.token),
      openedAt: s(p.opened_at),
      attending: typeof p.attending === "boolean" ? p.attending : null,
      seatsConfirmed: n(p.seats_confirmed),
      dietaryNotes: s(p.dietary_notes),
      message: s(p.message),
      respondedAt: s(p.responded_at),
    })),
  };
}

export async function loadAdmin(adminToken: string): Promise<AdminInvitation | null> {
  const { data, error } = await supabase.rpc("invitation_admin", { p_admin_token: adminToken });
  const r = data as Raw | null;
  if (error || !r || r.ok !== true) return null;
  return parse(r);
}

/** {ok:true} or a Spanish sentence for the couple. */
export type Result = { ok: true; id?: string } | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  not_found: "No encontramos ese registro. Recargá la página.",
  archived: "Esta invitación ya está archivada y no se puede modificar.",
  invalid_name: "Escribí el nombre del invitado o la familia.",
  invalid_seats: "Los cupos deben ser entre 1 y 50.",
  invalid_phone: "Revisá el número de WhatsApp.",
  too_many_parties: "Llegaste al máximo de 1000 invitaciones.",
  invalid_theme: "Ese diseño no está disponible.",
  invalid_content: "Algún dato del texto no es válido. Revisá los campos.",
  deadline_after_event: "La fecha límite no puede ser después de la boda.",
  rate_limited: "Demasiados cambios seguidos. Esperá un minuto.",
};

async function call(
  promise: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<Result> {
  const { data, error } = await promise;
  const r = data as Raw | null;
  if (error || !r) return { ok: false, message: "No se pudo guardar. Revisá tu conexión." };
  if (r.ok !== true) {
    return { ok: false, message: MESSAGES[String(r.error)] ?? "No se pudo guardar." };
  }
  return { ok: true, id: s(r.id) ?? undefined };
}

export const adminActions = {
  saveParty: (
    adminToken: string,
    p: { id: string | null; name: string; seatsAllowed: number; phone: string | null },
  ) =>
    call(
      supabase.rpc("invitation_admin_save_party", {
        p_admin_token: adminToken,
        p_party_id: p.id,
        p_name: p.name,
        p_seats_allowed: p.seatsAllowed,
        p_phone: p.phone,
      }),
    ),

  setTheme: (adminToken: string, theme: string) =>
    call(supabase.rpc("invitation_admin_set_theme", { p_admin_token: adminToken, p_theme: theme })),

  removeParty: (adminToken: string, partyId: string) =>
    call(
      supabase.rpc("invitation_admin_remove_party", {
        p_admin_token: adminToken,
        p_party_id: partyId,
      }),
    ),

  recordRsvp: (adminToken: string, partyId: string, attending: boolean, seats: number) =>
    call(
      supabase.rpc("invitation_admin_record_rsvp", {
        p_admin_token: adminToken,
        p_party_id: partyId,
        p_attending: attending,
        p_seats: attending ? seats : 0,
      }),
    ),

  update: (
    adminToken: string,
    content: Record<string, unknown>,
    rsvpDeadline: string | null,
    publish: boolean | null,
  ) =>
    call(
      supabase.rpc("invitation_admin_update", {
        p_admin_token: adminToken,
        p_content: content as never,
        p_rsvp_deadline: rsvpDeadline,
        p_publish: publish,
      }),
    ),
};

/**
 * Parses a pasted guest list, one party per line:
 *   Familia Pérez, 4, 8888 1234
 *   Tío Juan
 * Seats default to 1; the phone is optional. Tabs work too (pasted from a
 * spreadsheet). Returns the parsed rows and the lines it could not read.
 */
export function parseGuestList(text: string): {
  rows: { name: string; seatsAllowed: number; phone: string | null }[];
  rejected: string[];
} {
  const rows: { name: string; seatsAllowed: number; phone: string | null }[] = [];
  const rejected: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const parts = t.split(/\t|,|;/).map((x) => x.trim());
    const name = parts[0];
    const seats = parts[1] ? Number(parts[1]) : 1;
    const phone = parts[2] ? parts[2].replace(/\D/g, "") || null : null;
    if (!name || !Number.isInteger(seats) || seats < 1 || seats > 50) {
      rejected.push(t);
      continue;
    }
    rows.push({ name: name.slice(0, 120), seatsAllowed: seats, phone });
  }
  return { rows, rejected };
}

/** "Sí / No / Pendiente" CSV, opened correctly by Excel (BOM + semicolons would be
 * locale-dependent; comma + BOM is what Excel and Google Sheets both accept). */
export function partiesCsv(parties: AdminParty[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = ["Invitado", "Cupos", "Respuesta", "Confirmados", "Restricciones", "Mensaje", "WhatsApp"];
  const lines = parties.map((p) =>
    [
      p.name,
      String(p.seatsAllowed),
      p.attending === null ? "Pendiente" : p.attending ? "Sí" : "No",
      String(p.seatsConfirmed),
      p.dietaryNotes ?? "",
      p.message ?? "",
      p.phone ? `+${p.phone}` : "",
    ]
      .map(esc)
      .join(","),
  );
  return "﻿" + [header.join(","), ...lines].join("\r\n");
}

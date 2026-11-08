"use client";

import { useMemo, useState } from "react";
import {
  adminActions,
  partiesCsv,
  type AdminInvitation,
  type AdminParty,
} from "@/lib/invitations/admin";
import { inviteLink, reminderMessage } from "@/lib/invitations/share";
import { btn, Card, Notice, WhatsAppGlyph } from "./ui";

/**
 * Who is coming. The numbers the couple (and the rental order) actually need
 * sit at the top; the list below answers "who hasn't replied yet?", with a
 * one-tap WhatsApp reminder and a way to note an answer given by phone.
 */

type Filter = "todos" | "pendientes" | "si" | "no";

export function ResponsesTab({
  inv,
  adminToken,
  archived,
  onChange,
}: {
  inv: AdminInvitation;
  adminToken: string;
  archived: boolean;
  onChange: () => Promise<void>;
}) {
  const h = inv.headcount;
  const [filter, setFilter] = useState<Filter>(h.partiesPending > 0 ? "pendientes" : "todos");

  const shown = useMemo(
    () =>
      inv.parties.filter((p) =>
        filter === "todos"
          ? true
          : filter === "pendientes"
            ? p.attending === null
            : filter === "si"
              ? p.attending === true
              : p.attending === false,
      ),
    [inv.parties, filter],
  );

  if (inv.parties.length === 0) {
    return (
      <Card className="text-center">
        <p className="inv-serif text-2xl">Todavía no hay invitados</p>
        <p className="mt-2 text-sm text-[var(--inv-ink-soft)]">
          Agregalos en la pestaña <strong>Invitados</strong> y acá vas a ver quién confirma.
        </p>
      </Card>
    );
  }

  function exportCsv() {
    const blob = new Blob([partiesCsv(inv.parties)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invitados-${inv.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const dietary = inv.parties.filter((p) => p.attending && p.dietaryNotes);

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat value={h.seatsConfirmed} label="personas confirmadas" sub={`de ${h.seatsAllowed} cupos`} strong />
        <Stat value={h.partiesPending} label={h.partiesPending === 1 ? "invitación pendiente" : "invitaciones pendientes"} sub={`${h.seatsPending} ${h.seatsPending === 1 ? "cupo" : "cupos"}`} />
        <Stat value={h.partiesDeclined} label={h.partiesDeclined === 1 ? "no asistirá" : "no asistirán"} />
      </div>

      {inv.rsvpDeadline && h.partiesPending > 0 ? (
        <p className="text-center text-sm text-[var(--inv-ink-soft)]">
          {inv.rsvpOpen
            ? "Los pendientes todavía pueden confirmar desde su enlace."
            : "La fecha límite ya pasó: los pendientes no pueden confirmar solos. Anotá su respuesta acá."}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="radiogroup" aria-label="Filtrar" className="flex flex-wrap gap-1.5">
          {(
            [
              ["pendientes", `Pendientes (${h.partiesPending})`],
              ["si", `Sí (${h.partiesAttending})`],
              ["no", `No (${h.partiesDeclined})`],
              ["todos", `Todos (${h.parties})`],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={filter === id}
              onClick={() => setFilter(id)}
              className={`min-h-10 rounded-full border px-3.5 text-sm font-semibold ${
                filter === id
                  ? "border-[var(--inv-olive)] bg-[var(--inv-olive)] text-[var(--inv-paper)]"
                  : "border-[var(--inv-rule)] bg-[var(--inv-card)] text-[var(--inv-ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={exportCsv} className={btn.secondary}>
          Descargar lista (Excel)
        </button>
      </div>

      <ul className="grid gap-2">
        {shown.map((p) => (
          <PartyRow
            key={p.id}
            party={p}
            inv={inv}
            adminToken={adminToken}
            archived={archived}
            onChange={onChange}
          />
        ))}
        {shown.length === 0 ? (
          <li className="py-6 text-center text-sm text-[var(--inv-ink-soft)]">Nadie en esta lista.</li>
        ) : null}
      </ul>

      {dietary.length > 0 ? (
        <Card>
          <h2 className="inv-serif text-2xl">Restricciones alimentarias</h2>
          <p className="mt-1 text-xs text-[var(--inv-ink-soft)]">Para pasarle al banquete.</p>
          <ul className="mt-3 grid gap-2 text-sm">
            {dietary.map((p) => (
              <li key={p.id}>
                <strong>{p.name}:</strong> {p.dietaryNotes}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function Stat({
  value,
  label,
  sub,
  strong,
}: {
  value: number;
  label: string;
  sub?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`rounded-[3px] border px-2 py-4 ${
        strong
          ? "border-[var(--inv-olive)] bg-[var(--inv-olive)] text-[var(--inv-paper)]"
          : "border-[var(--inv-rule)] bg-[var(--inv-card)]"
      }`}
    >
      <p className="inv-serif text-[2.5rem] leading-none font-semibold [font-variant-numeric:lining-nums_tabular-nums]">{value}</p>
      <p className="mt-1.5 text-xs leading-tight font-semibold">{label}</p>
      {sub ? <p className={`mt-0.5 text-xs ${strong ? "opacity-80" : "text-[var(--inv-ink-soft)]"}`}>{sub}</p> : null}
    </div>
  );
}

function PartyRow({
  party: p,
  inv,
  adminToken,
  archived,
  onChange,
}: {
  party: AdminParty;
  inv: AdminInvitation;
  adminToken: string;
  archived: boolean;
  onChange: () => Promise<void>;
}) {
  const [noting, setNoting] = useState(false);
  const [seats, setSeats] = useState(p.seatsAllowed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function note(attending: boolean) {
    setBusy(true);
    setError(null);
    const r = await adminActions.recordRsvp(adminToken, p.id, attending, seats);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setNoting(false);
    await onChange();
  }

  const status =
    p.attending === null ? (
      <span className="text-[var(--inv-accent-text)]">{p.openedAt ? "Vio la invitación" : "Sin abrir"}</span>
    ) : p.attending ? (
      <span className="font-semibold text-[var(--inv-olive)]">
        Sí · {p.seatsConfirmed} {p.seatsConfirmed === 1 ? "persona" : "personas"}
      </span>
    ) : (
      <span className="text-[var(--inv-ink-soft)]">No asistirá</span>
    );

  return (
    <li className="rounded-[3px] border border-[var(--inv-rule)] bg-[var(--inv-card)] px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold">{p.name}</p>
          <p className="text-sm">{status}</p>
        </div>
        <span className="shrink-0 font-mono text-xs text-[var(--inv-ink-soft)] tabular-nums">
          {p.seatsAllowed} {p.seatsAllowed === 1 ? "cupo" : "cupos"}
        </span>
      </div>

      {p.message ? (
        <p className="mt-2 border-l-2 border-[var(--inv-rule)] pl-3 text-sm text-[var(--inv-ink-soft)] italic">
          “{p.message}”
        </p>
      ) : null}

      {!archived ? (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {p.attending === null && inv.status === "published" ? (
            <a
              href={inviteLink(p.phone, reminderMessage(inv.content, inv.slug, inv.rsvpDeadline, p))}
              target="_blank"
              rel="noopener noreferrer"
              className={btn.secondary}
            >
              <WhatsAppGlyph /> Recordar
            </a>
          ) : null}
          <button type="button" onClick={() => setNoting((v) => !v)} className={btn.quiet}>
            {p.attending === null ? "Anotar respuesta" : "Cambiar respuesta"}
          </button>
        </div>
      ) : null}

      {noting ? (
        <div className="mt-3 grid gap-3 rounded-[3px] bg-[var(--inv-tint)] p-3">
          <p className="text-sm">¿Te avisaron por teléfono o en persona?</p>
          {p.seatsAllowed > 1 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm">Personas:</span>
              {Array.from({ length: p.seatsAllowed }, (_, i) => i + 1).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={seats === k}
                  onClick={() => setSeats(k)}
                  className={`h-10 w-10 rounded-full border font-mono text-sm ${
                    seats === k
                      ? "border-[var(--inv-olive)] bg-[var(--inv-olive)] text-[var(--inv-paper)]"
                      : "border-[var(--inv-rule)] bg-[var(--inv-paper)]"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => note(true)} className={btn.primary}>
              Sí asistirá{p.seatsAllowed > 1 ? ` (${seats})` : ""}
            </button>
            <button type="button" disabled={busy} onClick={() => note(false)} className={btn.secondary}>
              No asistirá
            </button>
          </div>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </div>
      ) : null}
    </li>
  );
}

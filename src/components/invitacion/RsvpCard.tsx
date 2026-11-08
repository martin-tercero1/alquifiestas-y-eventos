"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { longDate } from "@/lib/format";
import { toResponse, type Party, type PartyResponse } from "@/lib/invitations/load";

/**
 * The one thing a guest has to do. Two taps for most people: "Sí" and
 * "Confirmar" (the seat count defaults to everyone invited).
 *
 * Calls invitation_submit_rsvp straight from the browser with the publishable
 * key, the same way the shop submits a reservation request: the function is
 * the guard, so there is nothing a server action would add.
 */

type Mode = "view" | "edit" | "sent";

const ERRORS: Record<string, string> = {
  invalid_seats: "Revisá cuántas personas asistirán.",
  rsvp_closed: "Las confirmaciones ya cerraron. Escribiles directamente a los novios.",
  rate_limited: "Recibimos varias respuestas seguidas. Esperá un minuto e intentá de nuevo.",
  not_found: "Esta invitación ya no está disponible.",
};

export function RsvpCard({
  slug,
  token,
  party,
  rsvpOpen,
  rsvpDeadline,
  calendar,
}: {
  slug: string;
  token: string;
  party: Party;
  rsvpOpen: boolean;
  rsvpDeadline: string | null;
  calendar: React.ReactNode;
}) {
  const [response, setResponse] = useState<PartyResponse | null>(party.response);
  const [mode, setMode] = useState<Mode>(party.response ? "view" : "edit");
  const [attending, setAttending] = useState<boolean | null>(party.response?.attending ?? null);
  const [seats, setSeats] = useState(
    party.response?.attending ? party.response.seatsConfirmed : party.seatsAllowed,
  );
  const [dietary, setDietary] = useState(party.response?.dietaryNotes ?? "");
  const [message, setMessage] = useState(party.response?.message ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "Visto" for the couple's list. Here, not on the server render: WhatsApp's
  // link-preview crawler fetches the HTML too, and would mark every party seen.
  const marked = useRef(false);
  useEffect(() => {
    if (marked.current) return;
    marked.current = true;
    // supabase-js builders are lazy: nothing is sent until .then() is called,
    // so `void supabase.rpc(...)` alone would silently never fire. Failure is
    // ignored — "visto" is a nicety, not something to bother a guest about.
    supabase.rpc("invitation_mark_opened", { p_token: token }).then(
      () => undefined,
      () => undefined,
    );
  }, [token]);

  const plural = party.seatsAllowed > 1;

  async function submit() {
    if (attending === null) return;
    setBusy(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc("invitation_submit_rsvp", {
      p_slug: slug,
      p_token: token,
      p_attending: attending,
      p_seats: attending ? seats : 0,
      p_dietary: attending ? dietary : null,
      p_message: message,
    });
    setBusy(false);

    const r = data as { ok?: boolean; error?: string; seats_confirmed?: number } | null;
    if (rpcError || !r?.ok) {
      setError(ERRORS[r?.error ?? ""] ?? "No se pudo enviar. Revisá tu conexión e intentá de nuevo.");
      return;
    }
    setResponse(
      toResponse({
        attending,
        seats_confirmed: r.seats_confirmed ?? 0,
        dietary_notes: attending ? dietary.trim() || null : null,
        message: message.trim() || null,
        responded_at: new Date().toISOString(),
      }),
    );
    setMode("sent");
  }

  return (
    <section
      aria-labelledby="rsvp-title"
      className="rounded-[3px] border border-[var(--inv-rule)] bg-[var(--inv-card)] px-5 py-9 text-center shadow-[0_24px_48px_-32px_rgba(45,51,39,0.5)] sm:px-8"
    >
      <p className="text-xs tracking-[0.24em] text-[var(--inv-accent-text)] uppercase">
        Confirmá tu asistencia
      </p>
      <h2 id="rsvp-title" className="inv-serif mt-3 text-[2rem] leading-tight font-medium">
        {party.name}
      </h2>

      {mode !== "edit" && response ? (
        <Answered
          response={response}
          justSent={mode === "sent"}
          canChange={rsvpOpen}
          onChange={() => setMode("edit")}
          calendar={calendar}
        />
      ) : !rsvpOpen ? (
        <p className="mx-auto mt-4 max-w-sm text-base text-[var(--inv-ink-soft)]">
          Las confirmaciones cerraron
          {rsvpDeadline ? ` el ${longDate(rsvpDeadline)}` : ""}. Si necesitás avisar algo,
          escribiles directamente a los novios.
        </p>
      ) : (
        <div className="mt-4">
          <p className="text-base text-[var(--inv-ink-soft)]">
            {plural
              ? `Reservamos ${party.seatsAllowed} lugares para ustedes.`
              : "Reservamos un lugar para vos."}
            {rsvpDeadline ? (
              <>
                <br />
                Te pedimos confirmar antes del {longDate(rsvpDeadline)}.
              </>
            ) : null}
          </p>

          <div className="mt-7 grid grid-cols-2 gap-3" role="radiogroup" aria-label="¿Asistirán?">
            <Choice selected={attending === true} onClick={() => setAttending(true)}>
              {plural ? "Sí, asistiremos" : "Sí, asistiré"}
            </Choice>
            <Choice selected={attending === false} onClick={() => setAttending(false)}>
              {plural ? "No podremos ir" : "No podré ir"}
            </Choice>
          </div>

          {attending && plural ? (
            <fieldset className="mt-7">
              <legend className="mx-auto text-sm text-[var(--inv-ink-soft)]">¿Cuántas personas?</legend>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {Array.from({ length: party.seatsAllowed }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={seats === n}
                    onClick={() => setSeats(n)}
                    className={`h-12 w-12 rounded-full border font-mono text-base tabular-nums transition-colors ${
                      seats === n
                        ? "border-[var(--inv-olive)] bg-[var(--inv-olive)] text-[var(--inv-paper)]"
                        : "border-[var(--inv-rule)] bg-[var(--inv-paper)] text-[var(--inv-ink)] hover:border-[var(--inv-olive)]"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {attending !== null ? (
            <div className="mt-7 grid gap-4 text-left">
              {attending ? (
                <TextArea
                  label="¿Alguna restricción alimentaria? (opcional)"
                  value={dietary}
                  onChange={setDietary}
                  max={500}
                  rows={2}
                />
              ) : null}
              <TextArea
                label="Mensaje para los novios (opcional)"
                value={message}
                onChange={setMessage}
                max={1000}
                rows={3}
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="mt-5 text-sm font-semibold text-[#9b3a24]">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            disabled={attending === null || busy}
            onClick={submit}
            className="mt-7 inline-flex min-h-13 w-full items-center justify-center rounded-full bg-[var(--inv-olive)] px-6 text-base font-semibold text-[var(--inv-paper)] transition-colors hover:bg-[var(--inv-olive-dark)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Enviando…" : "Enviar respuesta"}
          </button>

          {response ? (
            <button
              type="button"
              onClick={() => setMode("view")}
              className="mt-3 text-sm text-[var(--inv-ink-soft)] underline underline-offset-4"
            >
              Cancelar
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}

function Answered({
  response,
  justSent,
  canChange,
  onChange,
  calendar,
}: {
  response: PartyResponse;
  justSent: boolean;
  canChange: boolean;
  onChange: () => void;
  calendar: React.ReactNode;
}) {
  return (
    <div className="mt-4" aria-live="polite">
      {response.attending ? (
        <>
          <p className="inv-serif text-2xl italic">
            {justSent ? "¡Gracias! Te esperamos." : "Ya confirmaste. ¡Te esperamos!"}
          </p>
          <p className="mt-2 text-base text-[var(--inv-ink-soft)]">
            {response.seatsConfirmed === 1
              ? "1 persona confirmada"
              : `${response.seatsConfirmed} personas confirmadas`}
          </p>
          <div className="mt-6">{calendar}</div>
        </>
      ) : (
        <p className="inv-serif text-2xl italic">
          {justSent ? "Gracias por avisarnos. Te vamos a extrañar." : "Nos avisaste que no podrás asistir."}
        </p>
      )}
      {canChange ? (
        <button
          type="button"
          onClick={onChange}
          className="mt-6 text-sm text-[var(--inv-ink-soft)] underline underline-offset-4 hover:text-[var(--inv-ink)]"
        >
          Cambiar mi respuesta
        </button>
      ) : null}
    </div>
  );
}

function Choice({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`min-h-13 rounded-full border px-2 text-[0.9375rem] leading-tight font-semibold transition-colors ${
        selected
          ? "border-[var(--inv-olive)] bg-[var(--inv-olive)] text-[var(--inv-paper)]"
          : "border-[var(--inv-rule)] bg-[var(--inv-paper)] text-[var(--inv-ink)] hover:border-[var(--inv-olive)]"
      }`}
    >
      {children}
    </button>
  );
}

function TextArea({
  label,
  value,
  onChange,
  max,
  rows,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  rows: number;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm text-[var(--inv-ink-soft)]">{label}</span>
      <textarea
        value={value}
        maxLength={max}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
        className="w-full resize-none rounded-[3px] border border-[var(--inv-rule)] bg-[var(--inv-paper)] px-3.5 py-3 text-base text-[var(--inv-ink)] outline-none focus:border-[var(--inv-olive)] focus:ring-2 focus:ring-[var(--inv-tint)]"
      />
    </label>
  );
}

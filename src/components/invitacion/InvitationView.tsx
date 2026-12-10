import Link from "next/link";
import { shortTime } from "@/lib/format";
import { coupleNames, type Venue } from "@/lib/invitations/content";
import { dottedDate, weddingDate } from "@/lib/invitations/format";
import type { PublicInvitation } from "@/lib/invitations/load";
import { themeOf } from "@/lib/invitations/themes";
import { Countdown } from "./Countdown";
import { EnvelopeIntro } from "./EnvelopeIntro";
import { Ornament } from "./Ornament";

/**
 * The invitation itself — one long, quiet column read on a phone, top to
 * bottom, once: who, when, where, what happens, what to wear, then the one
 * thing the guest has to do (the RSVP card, passed in as `rsvp`).
 *
 * Every block is optional. A half-filled draft still renders as a coherent
 * invitation with fewer sections, never with empty headings.
 */
export function InvitationView({
  invitation,
  rsvp,
  calendar,
  envelope,
}: {
  invitation: PublicInvitation;
  rsvp?: React.ReactNode;
  /** "Agregar al calendario" links, under the date. */
  calendar?: React.ReactNode;
  /** Arrive in a sealed envelope addressed to `to` (the guest pages; not the
   * couple's live preview). */
  envelope?: { to: string | null };
}) {
  const c = invitation.content;
  const names = coupleNames(c);
  const theme = themeOf(invitation.theme);

  const page = (
    <article className="mx-auto w-full max-w-xl px-4 pb-16 sm:px-6">
      {/* ------------------------------------------------------------ cover */}
      <header className="pt-14 pb-12 text-center sm:pt-20">
        {c.coverPhoto ? (
          // A couple's own photo, from an arbitrary host they pasted: <img>,
          // not next/image, which would need every host allow-listed.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={c.coverPhoto}
            alt={names}
            className="inv-rise mx-auto mb-10 aspect-[4/5] w-full max-w-sm rounded-[2px] object-cover shadow-[0_1px_0_var(--inv-rule),0_20px_40px_-24px_rgba(45,51,39,0.45)]"
          />
        ) : null}

        <p className="inv-kicker inv-rise text-[var(--inv-accent-text)]">
          {c.kicker ?? "Nos casamos"}
        </p>

        <h1 className="inv-serif inv-rise inv-rise-2 mt-6 text-[clamp(3rem,13vw,4.75rem)] leading-[0.95] font-medium text-[var(--inv-ink)]">
          {c.partnerA && c.partnerB ? (
            <>
              <span className="block">{c.partnerA}</span>
              <span className="inv-amp my-2 block text-[0.55em] text-[var(--inv-accent)] italic">&amp;</span>
              <span className="block">{c.partnerB}</span>
            </>
          ) : (
            names
          )}
        </h1>

        <Ornament theme={theme.id} className="inv-rise inv-rise-3 mx-auto mt-10" />

        <p className="inv-serif inv-rise inv-rise-3 mt-8 text-2xl font-medium tracking-[0.12em]">
          {dottedDate(invitation.eventDate)}
        </p>
        <p className="inv-rise inv-rise-3 mt-2 text-base text-[var(--inv-ink-soft)] first-letter:uppercase">
          {weddingDate(invitation.eventDate)}
        </p>

        <Countdown date={invitation.eventDate} />
        {calendar ? <div className="mt-6">{calendar}</div> : null}
      </header>

      {c.intro ? (
        <p className="inv-serif mx-auto max-w-md text-center text-[1.4rem] leading-snug whitespace-pre-line text-[var(--inv-ink)] italic">
          {c.intro}
        </p>
      ) : null}

      {/* ----------------------------------------------------------- venues */}
      {c.ceremony || c.reception ? (
        <section aria-label="Lugares" className="mt-14 grid gap-4">
          {c.ceremony ? <VenueCard label="Ceremonia" venue={c.ceremony} /> : null}
          {c.reception ? <VenueCard label="Recepción" venue={c.reception} /> : null}
        </section>
      ) : null}

      {/* -------------------------------------------------------- itinerary */}
      {c.itinerary.length > 0 ? (
        <Section title="Itinerario">
          <ol className="relative mx-auto max-w-sm">
            {c.itinerary.map((it, i) => (
              <li
                key={i}
                className="grid grid-cols-[auto_1fr] items-baseline gap-5 border-b border-[var(--inv-rule)] py-3.5 last:border-b-0"
              >
                <span className="min-w-[6.5rem] font-mono text-sm whitespace-nowrap text-[var(--inv-accent-text)] tabular-nums">
                  {shortTime(it.time)}
                </span>
                <span className="text-base">{it.title}</span>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      {c.dressCode ? (
        <Section title="Código de vestimenta">
          <p className="text-center text-lg whitespace-pre-line">{c.dressCode}</p>
        </Section>
      ) : null}

      {c.gifts ? (
        <Section title="Regalos">
          <p className="text-center text-base whitespace-pre-line text-[var(--inv-ink-soft)]">
            {c.gifts}
          </p>
        </Section>
      ) : null}

      {rsvp ? <div className="mt-16">{rsvp}</div> : null}

      {/* The only branding on the page: one quiet line. Brief 06 — no ads. */}
      <footer className="mt-20 text-center text-xs text-[var(--inv-ink-soft)]">
        Invitación por{" "}
        <Link href="/" className="underline decoration-[var(--inv-rule)] underline-offset-4 hover:text-[var(--inv-ink)]">
          Alquifiestas y Eventos
        </Link>
      </footer>
    </article>
  );

  return (
    // data-tema switches the CSS custom properties (invitacion.css); the
    // structure is identical for every design.
    <div data-tema={theme.id} className="inv-surface min-h-dvh w-full">
      {envelope ? (
        <EnvelopeIntro
          theme={theme.id}
          to={envelope.to}
          partnerA={c.partnerA}
          partnerB={c.partnerB}
          names={names}
          kicker={c.kicker ?? "Nos casamos"}
          date={dottedDate(invitation.eventDate)}
        >
          {page}
        </EnvelopeIntro>
      ) : (
        page
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-16">
      <h2 className="inv-serif mb-6 text-center text-3xl font-medium">{title}</h2>
      {children}
    </section>
  );
}

function VenueCard({ label, venue }: { label: string; venue: Venue }) {
  return (
    <div className="inv-card px-6 py-7 text-center">
      <p className="inv-label text-[var(--inv-accent-text)]">{label}</p>
      <p className="inv-serif mt-3 text-[1.75rem] leading-tight font-medium">{venue.name}</p>
      {venue.time ? (
        <p className="mt-2 font-mono text-sm text-[var(--inv-ink-soft)]">{shortTime(venue.time)}</p>
      ) : null}
      {venue.address ? <p className="mt-3 text-base text-[var(--inv-ink-soft)]">{venue.address}</p> : null}
      {venue.mapsUrl ? (
        <a
          href={venue.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--inv-olive)] px-5 text-sm font-semibold text-[var(--inv-olive)] transition-colors hover:bg-[var(--inv-olive)] hover:text-[var(--inv-paper)]"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
            <circle cx="12" cy="9.5" r="2.5" />
          </svg>
          Cómo llegar
        </a>
      ) : null}
    </div>
  );
}

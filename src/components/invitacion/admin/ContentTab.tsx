"use client";

import { useEffect, useMemo, useState } from "react";
import { adminActions, type AdminInvitation } from "@/lib/invitations/admin";
import {
  parseContent,
  serializeContent,
  type InvitationContent,
  type Venue,
} from "@/lib/invitations/content";
import { longDate } from "@/lib/format";
import { THEME_LIST, themeOf } from "@/lib/invitations/themes";
import { InvitationView } from "../InvitationView";
import { Area, btn, Card, Field, Notice } from "./ui";

/**
 * Writing the invitation. A plain form — no rich text, no layout choices —
 * because the theme does the design and the couple only supplies words.
 *
 * "Vista previa" renders the exact component guests see, from the unsaved
 * form, so what they approve is what gets published.
 */

type VenueForm = { name: string; address: string; mapsUrl: string; time: string };
type Form = {
  partnerA: string;
  partnerB: string;
  kicker: string;
  intro: string;
  ceremony: VenueForm;
  reception: VenueForm;
  itinerary: { time: string; title: string }[];
  dressCode: string;
  gifts: string;
  coverPhoto: string;
  rsvpDeadline: string;
};

const venueForm = (v: Venue | null): VenueForm => ({
  name: v?.name ?? "",
  address: v?.address ?? "",
  mapsUrl: v?.mapsUrl ?? "",
  time: v?.time ?? "",
});

function toForm(inv: AdminInvitation): Form {
  const c = inv.content;
  return {
    partnerA: c.partnerA,
    partnerB: c.partnerB,
    kicker: c.kicker ?? "",
    intro: c.intro ?? "",
    ceremony: venueForm(c.ceremony),
    reception: venueForm(c.reception),
    itinerary: c.itinerary.map((it) => ({ time: it.time ?? "", title: it.title })),
    dressCode: c.dressCode ?? "",
    gifts: c.gifts ?? "",
    coverPhoto: c.coverPhoto ?? "",
    rsvpDeadline: inv.rsvpDeadline ?? "",
  };
}

const venueOut = (v: VenueForm): Venue | null =>
  v.name.trim()
    ? { name: v.name, address: v.address || null, mapsUrl: v.mapsUrl || null, time: v.time || null }
    : null;

function toContent(f: Form): InvitationContent {
  return {
    partnerA: f.partnerA,
    partnerB: f.partnerB,
    kicker: f.kicker || null,
    intro: f.intro || null,
    ceremony: venueOut(f.ceremony),
    reception: venueOut(f.reception),
    itinerary: f.itinerary.map((it) => ({ time: it.time || null, title: it.title })),
    dressCode: f.dressCode || null,
    gifts: f.gifts || null,
    coverPhoto: f.coverPhoto || null,
  };
}

export function ContentTab({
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
  const saved = useMemo(() => toForm(inv), [inv]);
  const [form, setForm] = useState<Form>(saved);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  // After a save the database's normalised copy (trimmed text, cleaned links)
  // comes back as `inv`; adopt it so the form is clean again, not "unsaved".
  useEffect(() => {
    setForm(saved);
  }, [saved]);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  // Never lose typed work: warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setVenue = (which: "ceremony" | "reception", k: keyof VenueForm, v: string) =>
    setForm((f) => ({ ...f, [which]: { ...f[which], [k]: v } }));

  // What would be stored, re-parsed: preview shows exactly what guests will get
  // (e.g. a malformed Maps link silently dropped there is dropped here too).
  const content = parseContent(serializeContent(toContent(form)));

  async function save(publish: boolean | null) {
    setBusy(true);
    setNotice(null);
    const r = await adminActions.update(
      adminToken,
      serializeContent(toContent(form)),
      form.rsvpDeadline || null,
      publish,
    );
    setBusy(false);
    if (!r.ok) return setNotice({ tone: "error", text: r.message });
    setNotice({
      tone: "ok",
      text:
        publish === true
          ? "¡Publicada! Ya podés enviar los enlaces desde Invitados."
          : publish === false
            ? "La invitación volvió a borrador. Tus invitados no la pueden ver."
            : "Cambios guardados.",
    });
    await onChange();
  }

  if (preview) {
    return (
      <div>
        <div className="sticky top-14 z-10 mb-4 flex items-center justify-between gap-2 rounded-full border border-[var(--inv-rule)] bg-[var(--inv-card)] px-4 py-2">
          <span className="text-sm font-semibold">Vista previa{dirty ? " · sin guardar" : ""}</span>
          <button
            type="button"
            onClick={() => {
              setPreview(false);
              window.scrollTo({ top: 0 });
            }}
            className={btn.secondary}
          >
            Volver a editar
          </button>
        </div>
        <div className="rounded-[3px] border border-[var(--inv-rule)]">
          <InvitationView
            invitation={{
              slug: inv.slug,
              theme: inv.theme,
              eventDate: inv.eventDate,
              rsvpDeadline: form.rsvpDeadline || null,
              rsvpOpen: true,
              content,
            }}
            rsvp={
              <div className="rounded-[3px] border border-dashed border-[var(--inv-rule)] px-5 py-8 text-center text-sm text-[var(--inv-ink-soft)]">
                Aquí cada invitado verá su tarjeta para confirmar, con su nombre y sus cupos.
              </div>
            }
          />
        </div>
      </div>
    );
  }

  const disabled = archived || busy;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(null);
      }}
      className="grid gap-5"
    >
      {archived ? <Notice tone="error">Esta invitación está archivada: solo lectura.</Notice> : null}

      <ThemePicker inv={inv} adminToken={adminToken} disabled={archived} onChange={onChange} />

      <Card>
        <h2 className="inv-serif text-2xl">Ustedes</h2>
        <div className="mt-4 grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nombre" value={form.partnerA} onChange={(v) => set("partnerA", v)} maxLength={60} />
            <Field label="Nombre" value={form.partnerB} onChange={(v) => set("partnerB", v)} maxLength={60} />
          </div>
          <Field
            label="Frase de encabezado"
            hint="Arriba de los nombres. Si la dejás vacía dice “Nos casamos”."
            placeholder="Con la bendición de Dios y de nuestros padres"
            value={form.kicker}
            onChange={(v) => set("kicker", v)}
            maxLength={200}
          />
          <Area
            label="Mensaje para sus invitados"
            value={form.intro}
            onChange={(v) => set("intro", v)}
            maxLength={1500}
            rows={4}
          />
          <Field
            label="Foto de portada (enlace, opcional)"
            hint="Pegá el enlace de una foto ya publicada. Pronto vas a poder subirla desde acá."
            type="url"
            value={form.coverPhoto}
            onChange={(v) => set("coverPhoto", v)}
          />
        </div>
      </Card>

      <VenueCard
        title="Ceremonia"
        v={form.ceremony}
        onChange={(k, v) => setVenue("ceremony", k, v)}
      />
      <VenueCard
        title="Recepción"
        v={form.reception}
        onChange={(k, v) => setVenue("reception", k, v)}
      />

      <Card>
        <h2 className="inv-serif text-2xl">Itinerario</h2>
        <div className="mt-4 grid gap-2">
          {form.itinerary.map((it, i) => (
            <div key={i} className="grid grid-cols-[7.5rem_1fr_auto] items-end gap-2">
              <Field
                label={i === 0 ? "Hora" : ""}
                type="time"
                value={it.time}
                onChange={(v) =>
                  set("itinerary", form.itinerary.map((x, j) => (j === i ? { ...x, time: v } : x)))
                }
              />
              <Field
                label={i === 0 ? "Momento" : ""}
                value={it.title}
                maxLength={200}
                onChange={(v) =>
                  set("itinerary", form.itinerary.map((x, j) => (j === i ? { ...x, title: v } : x)))
                }
              />
              <button
                type="button"
                aria-label={`Quitar ${it.title || "momento"}`}
                onClick={() => set("itinerary", form.itinerary.filter((_, j) => j !== i))}
                className="mb-0.5 h-11 w-11 rounded-full text-xl text-[var(--inv-ink-soft)] hover:bg-[var(--inv-tint)]"
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={form.itinerary.length >= 30}
            onClick={() => set("itinerary", [...form.itinerary, { time: "", title: "" }])}
            className={`${btn.secondary} justify-self-start`}
          >
            + Agregar momento
          </button>
        </div>
      </Card>

      <Card>
        <h2 className="inv-serif text-2xl">Detalles</h2>
        <div className="mt-4 grid gap-3">
          <Field
            label="Código de vestimenta"
            placeholder="Formal · Evitá el blanco"
            value={form.dressCode}
            onChange={(v) => set("dressCode", v)}
            maxLength={300}
          />
          <Area
            label="Regalos"
            hint="Opcional: mesa de regalos, sobres, datos de transferencia."
            value={form.gifts}
            onChange={(v) => set("gifts", v)}
            maxLength={1000}
          />
          <Field
            label="Fecha límite para confirmar"
            hint={`Opcional. Tiene que ser antes de la boda (${longDate(inv.eventDate)}).`}
            type="date"
            value={form.rsvpDeadline}
            onChange={(v) => set("rsvpDeadline", v)}
          />
        </div>
      </Card>

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {/* The actions stay reachable while scrolling a long form. */}
      <div className="sticky bottom-0 -mx-4 grid gap-2 border-t border-[var(--inv-rule)] bg-[var(--inv-paper)]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setPreview(true);
              window.scrollTo({ top: 0 });
            }}
            className={btn.secondary}
          >
            Vista previa
          </button>
          {inv.status === "draft" ? (
            <button type="button" disabled={disabled} onClick={() => save(true)} className={btn.primary}>
              Guardar y publicar
            </button>
          ) : (
            <button type="submit" disabled={disabled || !dirty} className={btn.primary}>
              {busy ? "Guardando…" : dirty ? "Guardar cambios" : "Sin cambios"}
            </button>
          )}
        </div>
        {inv.status === "draft" ? (
          <button type="submit" disabled={disabled || !dirty} className={`${btn.quiet} justify-self-center`}>
            Guardar sin publicar
          </button>
        ) : inv.status === "published" ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => save(false)}
            className={`${btn.quiet} justify-self-center`}
          >
            Volver a borrador (ocultarla)
          </button>
        ) : null}
      </div>
    </form>
  );
}

function VenueCard({
  title,
  v,
  onChange,
}: {
  title: string;
  v: VenueForm;
  onChange: (k: keyof VenueForm, value: string) => void;
}) {
  return (
    <Card>
      <h2 className="inv-serif text-2xl">{title}</h2>
      <p className="mt-1 text-xs text-[var(--inv-ink-soft)]">Si no hay {title.toLowerCase()}, dejá el lugar vacío.</p>
      <div className="mt-4 grid gap-3">
        <div className="grid grid-cols-[1fr_7.5rem] gap-3">
          <Field label="Lugar" value={v.name} onChange={(x) => onChange("name", x)} maxLength={200} />
          <Field label="Hora" type="time" value={v.time} onChange={(x) => onChange("time", x)} />
        </div>
        <Field label="Dirección" value={v.address} onChange={(x) => onChange("address", x)} maxLength={300} />
        <Field
          label="Enlace de Google Maps"
          hint="En Google Maps: Compartir → Copiar enlace."
          type="url"
          value={v.mapsUrl}
          onChange={(x) => onChange("mapsUrl", x)}
        />
      </div>
    </Card>
  );
}

/**
 * Choosing a design. Applied immediately (its own call, not part of the form),
 * because it changes nothing the couple typed — only how it looks. "Vista
 * previa" then shows the chosen design.
 */
function ThemePicker({
  inv,
  adminToken,
  disabled,
  onChange,
}: {
  inv: AdminInvitation;
  adminToken: string;
  disabled: boolean;
  onChange: () => Promise<void>;
}) {
  const current = themeOf(inv.theme).id;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(id: string) {
    if (id === current) return;
    setBusy(id);
    setError(null);
    const r = await adminActions.setTheme(adminToken, id);
    setBusy(null);
    if (!r.ok) return setError(r.message);
    await onChange();
  }

  return (
    <Card>
      <h2 className="inv-serif text-2xl">Diseño</h2>
      <p className="mt-1 text-xs text-[var(--inv-ink-soft)]">
        Podés cambiarlo cuando quieras; tus textos no se pierden.
      </p>
      <div role="radiogroup" aria-label="Diseño de la invitación" className="mt-4 grid grid-cols-2 gap-3">
        {THEME_LIST.map((t) => {
          const selected = t.id === current;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled || busy !== null}
              onClick={() => pick(t.id)}
              className={`overflow-hidden rounded-[6px] border-2 text-left transition-colors ${
                selected ? "border-[var(--inv-olive)]" : "border-[var(--inv-rule)] hover:border-[var(--inv-ink-soft)]"
              }`}
            >
              {/* A miniature of the design: its paper, ink, accent and button. */}
              <div
                className="flex h-20 flex-col items-center justify-center gap-1.5"
                style={{ background: t.palette.paper }}
                aria-hidden
              >
                <span
                  className="text-xl leading-none"
                  style={{
                    color: t.palette.ink,
                    fontFamily: t.id === "rustico" ? "var(--font-fraunces)" : "var(--font-cormorant)",
                  }}
                >
                  A <span style={{ color: t.palette.accent }}>&amp;</span> L
                </span>
                <span className="flex gap-1">
                  {[t.palette.accent, t.palette.primary, t.palette.ruleStrong].map((c) => (
                    <span key={c} className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
                  ))}
                </span>
              </div>
              <div className="bg-[var(--inv-card)] px-3 py-2.5">
                <p className="text-sm font-semibold">
                  {t.label}
                  {t.id === "clasico" ? " · básico" : ""}
                  {selected ? " ✓" : busy === t.id ? " …" : ""}
                </p>
                <p className="mt-0.5 text-xs leading-snug text-[var(--inv-ink-soft)]">{t.description}</p>
              </div>
            </button>
          );
        })}
      </div>
      {error ? (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
    </Card>
  );
}

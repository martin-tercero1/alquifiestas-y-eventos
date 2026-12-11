"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { WhatsAppIcon } from "@/components/ui/icons";
import { shortDate } from "@/lib/format";
import { coupleLinkMessage, createInvitation } from "@/lib/admin/invitation";
import { customerWhatsappLink } from "@/lib/admin/share";
import type { OrderInvitation } from "@/lib/admin/loadInvitation";
import type { OrderDetail } from "@/lib/admin/order";

/**
 * Invitación digital (Brief 06, slice 4) — inside Detalle de pedido, not a
 * new screen.
 *
 * Without an invitation: one quiet button. Creating one asks only for the two
 * names and the wedding date; the couple writes the rest at /mi-boda, so
 * nothing here slows down the counter.
 *
 * With one: the link to send the couple, and the headcount next to the chairs
 * on this order — the number this whole feature exists to put in front of her.
 */

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://alquifiestasyeventos.com").replace(/\/$/, "");

/** Lines that seat one person each. Name-based, deliberately simple. */
function chairsOnOrder(order: OrderDetail): number {
  return order.lines
    .filter((l) => /^silla/i.test(l.productName))
    .reduce((sum, l) => sum + l.quantity, 0);
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function InvitacionSeccion({
  order,
  invitation,
  onSaved,
}: {
  order: OrderDetail;
  invitation: OrderInvitation | null;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);

  if (!invitation) {
    if (order.status === "cancelled" || order.status === "closed") return null;
    return (
      <section className="mt-8">
        <h2 className="type-label text-stone-text">Invitación digital</h2>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-3 flex min-h-13 w-full items-center justify-center rounded-md border border-dashed border-rule-strong bg-paper px-4 text-base font-semibold text-ink transition-colors hover:border-green"
        >
          Crear invitación de boda
        </button>
        <CrearSheet order={order} open={open} onClose={() => setOpen(false)} onSaved={onSaved} />
      </section>
    );
  }

  const adminUrl = `${SITE}/mi-boda/${invitation.adminToken}`;
  const waLink = customerWhatsappLink(
    order.customerPhone,
    coupleLinkMessage(invitation.names, adminUrl),
  );
  const h = invitation.headcount;
  const chairs = chairsOnOrder(order);
  // Everyone who said yes plus everyone who still might: the most chairs needed.
  const mayCome = h.seatsConfirmed + h.seatsPending;

  return (
    <section className="mt-8">
      <h2 className="type-label text-stone-text">Invitación digital</h2>
      <div className="mt-3 rounded-lg border border-rule bg-paper p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-semibold text-ink">{invitation.names}</p>
            <p className="text-sm text-stone-text">Boda: {shortDate(invitation.eventDate)}</p>
          </div>
          <span
            className={`type-label shrink-0 rounded-full px-2.5 py-1 ${
              invitation.status === "published" ? "bg-green/10 text-green-dark" : "bg-limewash text-stone-text"
            }`}
          >
            {invitation.status === "published" ? "Publicada" : "Borrador"}
          </span>
        </div>

        {h.parties > 0 ? (
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-rule pt-4 text-center">
            <Stat label="Confirmados" value={h.seatsConfirmed} strong />
            <Stat label="Pendientes" value={h.seatsPending} />
            <Stat label="Sillas" value={chairs} />
          </dl>
        ) : (
          <p className="mt-3 text-sm text-stone-text">
            Los novios todavía no agregaron invitados.
          </p>
        )}

        {h.parties > 0 && chairs > 0 && h.seatsConfirmed > chairs ? (
          <p className="mt-3 rounded-md border border-mamey/30 bg-mamey/[0.06] px-3 py-2 text-sm font-medium text-mamey-text">
            Ya confirmaron {h.seatsConfirmed} personas y el pedido tiene {chairs} sillas: faltan{" "}
            {h.seatsConfirmed - chairs}.
          </p>
        ) : h.parties > 0 && chairs > 0 && mayCome > chairs ? (
          <p className="mt-3 text-sm text-stone-text">
            Si confirman todos los pendientes serían {mayCome} personas — {mayCome - chairs} más que las
            sillas del pedido.
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-2">
          {waLink ? (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-green/40 bg-green/[0.07] px-4 text-base font-semibold text-green"
            >
              <WhatsAppIcon className="h-5 w-5" />
              Enviar enlace a los novios
            </a>
          ) : null}
          <CopyButton text={adminUrl} label="Copiar enlace de los novios" />
          <a
            href={`/mi-boda/${invitation.adminToken}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center justify-center text-sm font-semibold text-green underline underline-offset-4"
          >
            Abrir lo que ven los novios
          </a>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex flex-col-reverse">
      <dd className={`type-display text-2xl tabular-nums ${strong ? "text-green" : "text-ink"}`}>{value}</dd>
      <dt className="type-label mt-0.5 text-stone-text">{label}</dt>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("Copiá el enlace:", text);
        }
      }}
      className="flex min-h-12 items-center justify-center rounded-md border border-rule bg-limewash px-4 text-base font-semibold text-ink"
    >
      {copied ? "¡Copiado!" : label}
    </button>
  );
}

function CrearSheet({
  order,
  open,
  onClose,
  onSaved,
}: {
  order: OrderDetail;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  // Items usually go out the day before the wedding.
  const [date, setDate] = useState(() => addDays(order.pickupDate, 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    const r = await createInvitation({ orderId: order.id, partnerA: a, partnerB: b, eventDate: date });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    onClose();
    onSaved();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Crear invitación de boda">
      <div className="flex flex-col gap-5 overflow-y-auto px-5 pb-8">
        <p className="text-base text-stone-text">
          Solo los nombres y la fecha. Los novios escriben todo lo demás desde su enlace.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Novia / novio" htmlFor="inv-a">
            <Input id="inv-a" value={a} onChange={(e) => setA(e.target.value)} maxLength={60} autoFocus />
          </Field>
          <Field label="Novia / novio" htmlFor="inv-b">
            <Input id="inv-b" value={b} onChange={(e) => setB(e.target.value)} maxLength={60} />
          </Field>
        </div>
        <Field label="Fecha de la boda" htmlFor="inv-fecha" hint="Por defecto, el día después de que sale el pedido.">
          <Input id="inv-fecha" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {error ? (
          <p role="alert" className="rounded-md border border-mamey/30 bg-mamey/[0.06] px-4 py-3 text-base font-medium text-mamey-text">
            {error}
          </p>
        ) : null}
        <Button size="lg" full disabled={busy || !a.trim() || !b.trim() || !date} onClick={create}>
          {busy ? "Creando…" : "Crear invitación"}
        </Button>
      </div>
    </Sheet>
  );
}

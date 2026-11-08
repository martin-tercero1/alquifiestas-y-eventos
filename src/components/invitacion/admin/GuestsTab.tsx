"use client";

import { useState } from "react";
import {
  adminActions,
  parseGuestList,
  type AdminInvitation,
  type AdminParty,
} from "@/lib/invitations/admin";
import { invitationUrl } from "@/lib/invitations/format";
import { inviteLink, inviteMessage } from "@/lib/invitations/share";
import { Area, btn, Card, Field, Notice, WhatsAppGlyph } from "./ui";

/**
 * The guest list. One row per invitation sent — a family, a couple or one
 * person — with how many seats it holds. Each row gets its own link, which is
 * what makes "Familia Pérez, 4 cupos" enforceable.
 *
 * Adding is the frequent action, so the form is always open at the top; a
 * pasted list (from a note or a spreadsheet) covers the first big load.
 */
export function GuestsTab({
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
  const published = inv.status === "published";

  return (
    <div className="grid gap-5">
      {!archived ? <AddParty adminToken={adminToken} onChange={onChange} /> : null}

      {!published && inv.parties.length > 0 ? (
        <Notice tone="error">
          La invitación todavía es un borrador: publicala en la pestaña Invitación antes de enviar
          los enlaces, o tus invitados verán “no encontrada”.
        </Notice>
      ) : null}

      <div className="flex items-baseline justify-between">
        <h2 className="inv-serif text-2xl">
          {inv.parties.length} {inv.parties.length === 1 ? "invitación" : "invitaciones"}
        </h2>
        <span className="font-mono text-sm text-[var(--inv-ink-soft)] tabular-nums">
          {inv.headcount.seatsAllowed} cupos
        </span>
      </div>

      <ul className="grid gap-2">
        {inv.parties.map((p) => (
          <GuestRow
            key={p.id}
            party={p}
            inv={inv}
            adminToken={adminToken}
            archived={archived}
            onChange={onChange}
          />
        ))}
      </ul>
    </div>
  );
}

function AddParty({ adminToken, onChange }: { adminToken: string; onChange: () => Promise<void> }) {
  const [mode, setMode] = useState<"one" | "list">("one");
  const [name, setName] = useState("");
  const [seats, setSeats] = useState("1");
  const [phone, setPhone] = useState("");
  const [list, setList] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function addOne(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const r = await adminActions.saveParty(adminToken, {
      id: null,
      name,
      seatsAllowed: Number(seats),
      phone: phone.trim() || null,
    });
    setBusy(false);
    if (!r.ok) return setNotice({ tone: "error", text: r.message });
    setNotice({ tone: "ok", text: `Agregamos a ${name.trim()}.` });
    setName("");
    setSeats("1");
    setPhone("");
    await onChange();
  }

  async function addList() {
    const { rows, rejected } = parseGuestList(list);
    if (rows.length === 0) {
      return setNotice({ tone: "error", text: "No encontramos ningún invitado en el texto." });
    }
    setBusy(true);
    setNotice(null);
    let added = 0;
    const failed: string[] = [...rejected];
    // One at a time: a list of 150 is still a few seconds, and the first error
    // is reported on its own line instead of failing the whole paste.
    for (const row of rows) {
      const r = await adminActions.saveParty(adminToken, { id: null, ...row });
      if (r.ok) added++;
      else failed.push(`${row.name} — ${r.message}`);
    }
    setBusy(false);
    setList(failed.join("\n"));
    setNotice(
      failed.length
        ? { tone: "error", text: `Agregamos ${added}. Revisá las líneas que quedaron en el cuadro.` }
        : { tone: "ok", text: `Agregamos ${added} ${added === 1 ? "invitación" : "invitaciones"}.` },
    );
    await onChange();
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h2 className="inv-serif text-2xl">Agregar invitados</h2>
        <button type="button" onClick={() => setMode(mode === "one" ? "list" : "one")} className={btn.quiet}>
          {mode === "one" ? "Pegar una lista" : "Agregar uno por uno"}
        </button>
      </div>

      {mode === "one" ? (
        <form onSubmit={addOne} className="mt-4 grid gap-3">
          <Field
            label="Nombre"
            hint="Como querés que aparezca en la invitación: “Familia Pérez”, “Tío Juan y Rosa”."
            value={name}
            onChange={setName}
            maxLength={120}
          />
          <div className="grid grid-cols-[6rem_1fr] gap-3">
            <Field label="Cupos" type="number" inputMode="numeric" value={seats} onChange={setSeats} />
            <Field
              label="WhatsApp (opcional)"
              type="tel"
              inputMode="tel"
              placeholder="8888 1234"
              value={phone}
              onChange={setPhone}
            />
          </div>
          <button type="submit" disabled={busy || !name.trim()} className={btn.primary}>
            {busy ? "Agregando…" : "Agregar"}
          </button>
        </form>
      ) : (
        <div className="mt-4 grid gap-3">
          <Area
            label="Un invitado por línea"
            hint="Nombre, cupos, WhatsApp — los cupos y el teléfono son opcionales. Podés pegar desde Excel."
            placeholder={"Familia Pérez, 4, 8888 1234\nTío Juan\nLos Rodríguez, 3"}
            rows={7}
            value={list}
            onChange={setList}
          />
          <button type="button" disabled={busy || !list.trim()} onClick={addList} className={btn.primary}>
            {busy ? "Agregando…" : "Agregar todos"}
          </button>
        </div>
      )}

      {notice ? (
        <div className="mt-3">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      ) : null}
    </Card>
  );
}

function GuestRow({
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
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.name);
  const [seats, setSeats] = useState(String(p.seatsAllowed));
  const [phone, setPhone] = useState(p.phone ?? "");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = invitationUrl(inv.slug, p.token);

  async function save() {
    setBusy(true);
    setError(null);
    const r = await adminActions.saveParty(adminToken, {
      id: p.id,
      name,
      seatsAllowed: Number(seats),
      phone: phone.trim() || null,
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setEditing(false);
    await onChange();
  }

  async function remove() {
    setBusy(true);
    const r = await adminActions.removeParty(adminToken, p.id);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    await onChange();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar. Mantené presionado el enlace para copiarlo.");
    }
  }

  if (editing) {
    return (
      <li className="grid gap-3 rounded-[3px] border border-[var(--inv-olive)] bg-[var(--inv-card)] px-4 py-4">
        <Field label="Nombre" value={name} onChange={setName} maxLength={120} />
        <div className="grid grid-cols-[6rem_1fr] gap-3">
          <Field label="Cupos" type="number" inputMode="numeric" value={seats} onChange={setSeats} />
          <Field label="WhatsApp" type="tel" inputMode="tel" value={phone} onChange={setPhone} />
        </div>
        {Number(seats) < p.seatsConfirmed ? (
          <Notice tone="error">
            Ya confirmaron {p.seatsConfirmed} personas; con menos cupos su confirmación queda igual hasta que
            respondan de nuevo.
          </Notice>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} onClick={save} className={btn.primary}>
            Guardar
          </button>
          <button type="button" onClick={() => setEditing(false)} className={btn.quiet}>
            Cancelar
          </button>
          <span className="flex-1" />
          {confirmRemove ? (
            <button type="button" disabled={busy} onClick={remove} className={btn.danger}>
              Sí, quitar a {p.name}
            </button>
          ) : (
            <button type="button" onClick={() => setConfirmRemove(true)} className={btn.danger}>
              Quitar
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <li className="rounded-[3px] border border-[var(--inv-rule)] bg-[var(--inv-card)] px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold">{p.name}</p>
          <p className="text-sm text-[var(--inv-ink-soft)]">
            {p.seatsAllowed} {p.seatsAllowed === 1 ? "cupo" : "cupos"}
            {p.phone ? ` · +${p.phone}` : ""}
          </p>
        </div>
        {!archived ? (
          <button type="button" onClick={() => setEditing(true)} className={btn.quiet}>
            Editar
          </button>
        ) : null}
      </div>
      {inv.status === "published" ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <a
            href={inviteLink(p.phone, inviteMessage(inv.content, inv.eventDate, inv.slug, p))}
            target="_blank"
            rel="noopener noreferrer"
            className={btn.secondary}
          >
            <WhatsAppGlyph /> Enviar
          </a>
          <button type="button" onClick={copy} className={btn.secondary}>
            {copied ? "¡Copiado!" : "Copiar enlace"}
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="mt-2">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
    </li>
  );
}

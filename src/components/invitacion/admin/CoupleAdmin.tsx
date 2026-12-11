"use client";

import { useCallback, useState } from "react";
import { loadAdmin, type AdminInvitation } from "@/lib/invitations/admin";
import { coupleNames } from "@/lib/invitations/content";
import { invitationUrl, weddingDate } from "@/lib/invitations/format";
import { ContentTab } from "./ContentTab";
import { GuestsTab } from "./GuestsTab";
import { ResponsesTab } from "./ResponsesTab";

/**
 * The couple's page. Three tabs, in the order they get used over the months
 * before the wedding: write the invitation, load the guest list, then watch
 * the answers. The default tab follows that: an unpublished invitation opens
 * on "Invitación", one with guests opens on "Respuestas".
 */

type Tab = "respuestas" | "invitados" | "invitacion";

const TABS: { id: Tab; label: string }[] = [
  { id: "respuestas", label: "Respuestas" },
  { id: "invitados", label: "Invitados" },
  { id: "invitacion", label: "Invitación" },
];

export function CoupleAdmin({
  adminToken,
  initial,
}: {
  adminToken: string;
  initial: AdminInvitation;
}) {
  const [inv, setInv] = useState(initial);
  const [tab, setTab] = useState<Tab>(
    initial.status !== "published" ? "invitacion" : initial.parties.length ? "respuestas" : "invitados",
  );

  /** Re-read everything after an edit: one source of truth, the database. */
  const refresh = useCallback(async () => {
    const next = await loadAdmin(adminToken);
    if (next) setInv(next);
  }, [adminToken]);

  const archived = inv.status === "archived";

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-8 pb-24 sm:px-6">
      <header className="text-center">
        <p className="text-xs tracking-[0.24em] text-[var(--inv-accent-text)] uppercase">Mi boda</p>
        <h1 className="inv-serif mt-2 text-[2.5rem] leading-tight font-medium">
          {coupleNames(inv.content)}
        </h1>
        <p className="mt-1 text-sm text-[var(--inv-ink-soft)] first-letter:uppercase">
          {weddingDate(inv.eventDate)}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <StatusChip status={inv.status} />
          {inv.status === "published" ? (
            <a
              href={invitationUrl(inv.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-[var(--inv-olive)] underline underline-offset-4"
            >
              Ver invitación
            </a>
          ) : null}
        </div>
        <p className="mx-auto mt-4 max-w-md text-xs text-[var(--inv-ink-soft)]">
          Esta página es privada: cualquiera con este enlace puede editar tu invitación. Compartilo
          solo con tu pareja.
        </p>
      </header>

      <nav
        aria-label="Secciones"
        className="sticky top-0 z-10 -mx-4 mt-6 border-b border-[var(--inv-rule)] bg-[var(--inv-paper)]/95 px-4 backdrop-blur sm:-mx-6 sm:px-6"
      >
        <div role="tablist" className="grid grid-cols-3">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-12 border-b-2 text-[0.9375rem] font-semibold transition-colors ${
                tab === t.id
                  ? "border-[var(--inv-olive)] text-[var(--inv-ink)]"
                  : "border-transparent text-[var(--inv-ink-soft)] hover:text-[var(--inv-ink)]"
              }`}
            >
              {t.label}
              {t.id === "respuestas" && inv.headcount.partiesPending > 0 ? (
                <span className="ml-1.5 font-mono text-xs text-[var(--inv-accent-text)] tabular-nums">
                  {inv.headcount.partiesPending}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </nav>

      <div className="mt-6" role="tabpanel">
        {tab === "respuestas" ? (
          <ResponsesTab inv={inv} adminToken={adminToken} archived={archived} onChange={refresh} />
        ) : tab === "invitados" ? (
          <GuestsTab inv={inv} adminToken={adminToken} archived={archived} onChange={refresh} />
        ) : (
          <ContentTab inv={inv} adminToken={adminToken} archived={archived} onChange={refresh} />
        )}
      </div>
    </main>
  );
}

function StatusChip({ status }: { status: AdminInvitation["status"] }) {
  const map = {
    draft: ["Borrador · aún no la ven tus invitados", "bg-[var(--inv-tint)] text-[var(--inv-ink-soft)]"],
    published: ["Publicada", "bg-[var(--inv-olive)] text-[var(--inv-paper)]"],
    archived: ["Archivada", "bg-[var(--inv-rule)] text-[var(--inv-ink-soft)]"],
  } as const;
  const [label, cls] = map[status];
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${cls}`}>{label}</span>;
}

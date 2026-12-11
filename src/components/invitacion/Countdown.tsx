"use client";

import { useEffect, useState } from "react";

/**
 * "Faltan 98 días". Days only — a ticking seconds counter is a gimmick on a
 * page people open twice, and it would re-render the whole card every second.
 *
 * Computed on the client from the guest's own date, so it never shows the
 * server's cached idea of "today". Renders nothing until mounted (no hydration
 * mismatch) and nothing after the day itself.
 */
export function Countdown({ date }: { date: string }) {
  const [days, setDays] = useState<number | null>(null);

  useEffect(() => {
    const [y, m, d] = date.split("-").map(Number);
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    setDays(Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000));
  }, [date]);

  if (days === null || days < 0) return <p className="mt-6 h-6" aria-hidden />;

  return (
    <p className="mt-6 h-6 text-sm tracking-[0.18em] text-[var(--inv-accent-text)] uppercase">
      {days === 0 ? "¡Es hoy!" : days === 1 ? "Falta 1 día" : `Faltan ${days} días`}
    </p>
  );
}

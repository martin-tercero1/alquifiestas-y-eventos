import { longDate } from "@/lib/format";

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "sábado 14 de febrero de 2027". Computed in UTC, so no timezone can shift the day. */
export function weddingDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday} ${longDate(iso)}`;
}

/** "14 · 02 · 2027", for the cover and the share image. */
export function dottedDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d} · ${m} · ${y}`;
}

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://alquifiestasyeventos.com").replace(
  /\/$/,
  "",
);

export function invitationUrl(slug: string, token?: string): string {
  return `${SITE}/boda/${encodeURIComponent(slug)}${token ? `/${encodeURIComponent(token)}` : ""}`;
}

export function calendarFileUrl(slug: string): string {
  return `/boda/${encodeURIComponent(slug)}/calendario`;
}

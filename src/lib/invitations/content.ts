/**
 * The shape of `invitations.content`.
 *
 * The database only guarantees "a JSON object under 64 KB" — the shape lives
 * here. Everything is read defensively: content is written by staff, by the
 * couple through /mi-boda, and by future versions of this file, so a missing
 * or malformed field must degrade to "that block is not shown", never to a
 * crashed invitation on the day the guests open it.
 */

export type Venue = {
  /** "Parroquia Santiago Apóstol" */
  name: string;
  address: string | null;
  /** A Google Maps link the couple pastes. Only http(s) is accepted. */
  mapsUrl: string | null;
  /** "16:00", 24h, Nicaragua local time. */
  time: string | null;
};

export type ItineraryItem = { time: string | null; title: string };

export type InvitationContent = {
  /** First names, in the order the couple wants them printed. */
  partnerA: string;
  partnerB: string;
  /** Short line above the names: "Con la bendición de Dios y nuestros padres". */
  kicker: string | null;
  intro: string | null;
  ceremony: Venue | null;
  reception: Venue | null;
  itinerary: ItineraryItem[];
  dressCode: string | null;
  gifts: string | null;
  /** Public URL of the cover photo, or null for the typographic cover. */
  coverPhoto: string | null;
};

const str = (v: unknown, max = 500): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
};

const time = (v: unknown): string | null => {
  const t = str(v, 5);
  return t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null;
};

const url = (v: unknown): string | null => {
  const t = str(v, 1000);
  if (!t) return null;
  try {
    const u = new URL(t);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
};

const venue = (v: unknown): Venue | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const name = str(o.name, 200);
  if (!name) return null;
  return {
    name,
    address: str(o.address, 300),
    mapsUrl: url(o.maps_url),
    time: time(o.time),
  };
};

export function parseContent(raw: unknown): InvitationContent {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const itinerary = Array.isArray(o.itinerary)
    ? o.itinerary
        .slice(0, 30)
        .map((it): ItineraryItem | null => {
          if (!it || typeof it !== "object") return null;
          const r = it as Record<string, unknown>;
          const title = str(r.title, 200);
          return title ? { time: time(r.time), title } : null;
        })
        .filter((x): x is ItineraryItem => x !== null)
    : [];

  return {
    partnerA: str(o.partner_a, 60) ?? "",
    partnerB: str(o.partner_b, 60) ?? "",
    kicker: str(o.kicker, 200),
    intro: str(o.intro, 1500),
    ceremony: venue(o.ceremony),
    reception: venue(o.reception),
    itinerary,
    dressCode: str(o.dress_code, 300),
    gifts: str(o.gifts, 1000),
    coverPhoto: url(o.cover_photo),
  };
}

/**
 * The inverse of parseContent: what gets stored. Empty strings become absent
 * keys, so the stored JSON stays as small and readable as the form allows.
 */
export function serializeContent(c: InvitationContent): Record<string, unknown> {
  const venueJson = (v: Venue | null) =>
    v && v.name.trim()
      ? prune({ name: v.name, address: v.address, maps_url: v.mapsUrl, time: v.time })
      : undefined;
  return prune({
    v: 1,
    partner_a: c.partnerA,
    partner_b: c.partnerB,
    kicker: c.kicker,
    intro: c.intro,
    ceremony: venueJson(c.ceremony),
    reception: venueJson(c.reception),
    itinerary: c.itinerary
      .filter((it) => it.title.trim())
      .map((it) => prune({ time: it.time, title: it.title })),
    dress_code: c.dressCode,
    gifts: c.gifts,
    cover_photo: c.coverPhoto,
  });
}

function prune(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === null || v === undefined) continue;
    if (typeof v === "string" && !v.trim()) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = typeof v === "string" ? v.trim() : v;
  }
  return out;
}

/** "Ana & Luis" — or whichever half exists, so a half-filled draft still renders. */
export function coupleNames(c: InvitationContent): string {
  return [c.partnerA, c.partnerB].filter(Boolean).join(" & ") || "Nuestra boda";
}

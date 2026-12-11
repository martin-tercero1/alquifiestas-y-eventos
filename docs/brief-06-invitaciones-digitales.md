# Brief 06 — Invitaciones digitales para bodas (MVP)
**Project:** Alquifiestas y Eventos
**Depends on:** Brief 02 (schema), Brief 03 (panel), Brief 04 (comprobante). Brief 05 (WhatsApp API) is *not* required — this ships with share links.
**Written in English for the model. The product itself is 100% in Spanish.**

---

## Why this brief exists

A new service on top of the rental business: a digital invitation per wedding, with location, RSVP and itinerary. It is not a standalone invitations app — **its reason to exist is that it is attached to an order.** The confirmed headcount should feed the rental (chairs, tables, mantelería), which no generic invitation app can do.

Pricing intent (business, not code — but it shapes the data): the first 3–5 weddings are free pilots in exchange for permission to show them. After that the invitation has a public price and is *bonified* on orders above a threshold. No advertising to guests; a discreet "Invitación por Alquifiestas y Eventos" footer linking to the site is the only branding.

## Who uses it

- **Staff (her)** — creates the invitation from the order, in under two minutes, on the phone. Must not add a seventh panel screen: it lives inside **Detalle de pedido**.
- **The couple** — no accounts (same rule as guest checkout). They get a private admin link to edit texts, manage the guest list and watch confirmations.
- **Guests** — open a link from WhatsApp on any phone, confirm in one tap. No login, no app, no form longer than it needs to be.

## Routes

All inside the main domain, no subdomains, no DNS work.

| Route | Who | Notes |
|---|---|---|
| `/boda/[slug]` | anyone with the link | Generic invitation, no RSVP (or RSVP by name lookup — see open questions) |
| `/boda/[slug]/[token]` | one invited party | "Familia Pérez — 4 cupos", RSVP form |
| `/mi-boda/[adminToken]` | the couple | Edit content, guest list, live counts, CSV export |
| Detalle de pedido → section "Invitación" | staff | Create / open / copy links / see headcount |

- Every invitation route: `noindex, nofollow` (metadata + `X-Robots-Tag`), excluded from sitemap, `force-dynamic` (see catalog-cache note: path revalidation did not purge on this host).
- `opengraph-image` per invitation: names + date on the chosen theme. This is the first thing a guest sees in WhatsApp — treat it as a primary screen.
- `slug` is human (`ana-y-luis`); `token` and `adminToken` are random, unguessable (≥ 128 bits, base62). Never derive one from the other.

## Data model

```
invitations
  id uuid pk
  order_id uuid null → orders(id) on delete set null   -- null allowed for pilots/standalone sales
  customer_id uuid not null → customers(id)
  slug text unique not null
  admin_token text unique not null
  status  enum('draft','published','archived') default 'draft'
  theme   text not null                                 -- one of a fixed set of templates
  event_date date not null
  rsvp_deadline date null
  content jsonb not null                                -- see below; validated by zod on write
  price_cents int null, bonified bool default false     -- record what was charged / waived
  created_at, updated_at

invitation_parties                                      -- one row per personal link
  id uuid pk
  invitation_id uuid → invitations on delete cascade
  name text not null                                    -- "Familia Pérez"
  seats_allowed int not null check (> 0)
  phone text null                                       -- +505XXXXXXXX, for wa.me links
  token text unique not null
  opened_at timestamptz null                            -- first open, for "visto / no visto"

invitation_rsvps                                        -- latest answer wins; keep history rows
  id uuid pk
  party_id uuid → invitation_parties on delete cascade
  attending bool not null
  seats_confirmed int not null check (>= 0)             -- ≤ seats_allowed, enforced in RPC
  dietary_notes text null, message text null
  created_at
```

`content` (jsonb, versioned with a `v` key): couple names, intro text, ceremony and reception blocks (place name, address, Google Maps URL, time), itinerary `[{time, title}]`, dress code, gift/transfer info (optional, free text), cover photo path (Supabase storage, same bucket conventions as product photos).

Itinerary and venues stay in jsonb for the MVP: they are only ever read whole and edited whole. Promote to tables only if something needs to query them.

## Security

- RLS on all three tables: **no anon access to the tables at all.** Staff have full access through the existing staff policies.
- Public access only through `security definer` RPCs that take a token and return exactly what that screen needs:
  - `invitation_public(slug)` — published content, no guest list
  - `invitation_party(slug, token)` — content + this party's name, seats, last answer; sets `opened_at`
  - `invitation_submit_rsvp(token, attending, seats, dietary, message)` — validates seats ≤ allowed and deadline; inserts a row
  - `invitation_admin(admin_token)` / `invitation_admin_update(...)` / party CRUD — for `/mi-boda`
- Couple admin writes go through server actions that call those RPCs; never expose the service key to the client.
- Rate-limit RSVP submits per token (simple: reject more than N per minute in the RPC). Silent captcha is the same future item as public orders.
- Guest data (names, phones) belongs to the couple. It is not used for marketing. Archive invitations 90 days after the event and drop phones then.

## Staff flow (Detalle de pedido)

One new section, collapsed when there is no invitation:

- **Crear invitación** → picks theme + event date (defaults to pickup date + 1) → creates draft with the order's customer and a slug suggested from the customer name.
- When it exists: status chip, **Copiar link para los novios** (admin link, with a WhatsApp share button), and the headcount line:
  **"86 confirmados · 23 pendientes · 112 cupos"** next to the order's chairs quantity. MVP shows the numbers side by side; staff decides. Automatic "¿agregar 20 sillas?" is phase 2 once we know which products map to a guest.

## Couple flow (`/mi-boda/[adminToken]`)

Mobile first, three tabs at most: **Invitación** (edit texts, itinerary, places, photo, publish), **Invitados** (add party: name + cupos + phone; paste-a-list import; per-row copy link / open WhatsApp with prefilled text via `wa.me`), **Respuestas** (counts, list, filter pending, CSV export, "recordar a pendientes" = list of wa.me links).

## Guest flow (`/boda/[slug]/[token]`)

Cover → names, date, countdown → ceremony/reception with "Cómo llegar" (Maps) → itinerary → dress code → RSVP card: *"Familia Pérez, tenemos 4 lugares para ustedes"* → Sí / No → how many (1..4) → optional dietary note → confirmation screen with **Agregar al calendario** (`.ics` route + Google Calendar link). Changing the answer is allowed until the deadline.

## Build order

> **Status (2026-11-08):** slices 1–4 done. DB applied to production (`tests.invitations_suite`, 25/25). Guest pages `/boda/[slug]` + `/boda/[slug]/[token]` with share image and `.ics`. Couple page `/mi-boda/[adminToken]`: Respuestas (counts, filters, WhatsApp reminders, answers taken by phone, CSV, dietary list), Invitados (add one, paste a list, edit, soft-remove, send/copy link), Invitación (form editor, live preview, publish/unpublish). Code: `src/app/boda`, `src/app/mi-boda`, `src/components/invitacion`, `src/lib/invitations`. Staff create it from Detalle de pedido (two names + date; slug auto-suffixed with the year on collision) and see confirmed / pending / chairs on the order, with a warning when confirmed guests exceed chairs (chairs = lines whose product name starts with "Silla"). **Themes:** `clasico` (básico/default) and `rustico` (kraft, terracotta, olive branch; Fraunces + Caveat; direction from ui-ux-pro-max "Nature Distilled"), chosen by the couple at /mi-boda and reflected in the share image — see `src/lib/invitations/themes.ts` + `src/app/boda/invitacion.css`. Migration `20261211064951_invitation_themes_rustico` is applied to production. Guests arrive at a sealed envelope (`EnvelopeIntro.tsx`). **Open:** cover-photo upload (today a pasted URL), archiving + phone purge 90 days after the event.

1. Schema + RPCs + RLS, with tests in the existing style (verify with the publishable key that tables are unreadable and RPCs only leak what they should).
2. Guest page + OG image + `.ics`, one theme, content edited by staff/dev directly. **This alone is enough for the first pilot.**
3. `/mi-boda` admin (guest list, responses, export).
4. Detalle de pedido section + headcount.
5. Second and third theme.

## Out of scope (phase 2+)

Photo-upload QR on the day · table finder / seating · gift registry or payments · sending through the WhatsApp API (Brief 05) · auto-suggested order changes · custom domains per couple · multi-language.

## Open questions for the owner

1. Price and bonification threshold (order total) — needed before the first non-pilot sale.
2. Does `/boda/[slug]` without a token allow RSVP (guest types their name and we match a party), or is it view-only? Recommendation: view-only in the MVP.
3. Who writes the content for pilots: staff, the couple, or the developer?
4. Themes: which 1–3 looks to start with (classic, minimal, floral?).

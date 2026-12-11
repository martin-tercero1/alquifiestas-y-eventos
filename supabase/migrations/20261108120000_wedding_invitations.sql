-- ============================================================================
-- Brief 06, slice 1 — digital wedding invitations: schema, RLS, public RPCs.
--
-- Three audiences, three access paths:
--
--   staff   (authenticated)  plain table access, same flat policies as every
--                            business table: select/insert/update, never delete.
--   couple  (anon)           holds a secret admin_token; every read and write
--                            goes through invitation_admin_* functions.
--   guests  (anon)           hold a per-party token; they can read the
--                            published invitation and submit an RSVP. Nothing
--                            else — never the guest list, never other parties.
--
-- anon has NO table access (default privileges already revoke it; repeated
-- explicitly below). Everything public is a SECURITY DEFINER function that
-- returns exactly what its screen needs.
--
-- Nothing is deleted: the couple "removes" a party by stamping removed_at, and
-- RSVPs are append-only (latest answer wins), which also gives a history.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Tokens
-- ---------------------------------------------------------------------------
-- 16 random bytes = 128 bits, base64url without padding: 22 URL-safe chars.
-- Never derived from the slug, the id, or each other.
create or replace function invitation_new_token()
returns text
language sql
volatile
set search_path = public, extensions
as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=');
$$;

-- "Today" for the business, not for the server.
create or replace function business_today()
returns date
language sql
stable
as $$ select (now() at time zone 'America/Managua')::date $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
do $$ begin
  create type invitation_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null; end $$;

create table if not exists invitations (
  id            uuid primary key default gen_random_uuid(),

  -- Null for pilots and standalone sales. Set null rather than cascade:
  -- an order is never deleted anyway, and the invitation outlives a mistake.
  order_id      uuid references orders(id) on delete set null,
  customer_id   uuid not null references customers(id) on delete restrict,

  slug          text not null unique
                check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 60),
  admin_token   text not null unique default invitation_new_token(),

  status        invitation_status not null default 'draft',
  theme         text not null default 'clasico'
                check (theme in ('clasico', 'minimal', 'floral')),

  event_date    date not null,
  rsvp_deadline date,
  constraint deadline_not_after_event
    check (rsvp_deadline is null or rsvp_deadline <= event_date),

  -- Couple names, texts, venues, itinerary, dress code, gift info, cover photo.
  -- Shape is validated in the app (zod); the database only guarantees it is an
  -- object of sane size, so a bug cannot store a 5 MB blob in a public page.
  content       jsonb not null default '{"v": 1}'::jsonb
                check (jsonb_typeof(content) = 'object' and pg_column_size(content) < 65536),

  -- What was charged, or that it was waived. Business record, not a gate.
  price         numeric(12,2) check (price is null or price >= 0),
  bonified      boolean not null default false,

  published_at  timestamptz,
  created_by    uuid references auth.users(id) default auth.uid(),
  updated_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists invitations_order_idx    on invitations (order_id);
create index if not exists invitations_customer_idx on invitations (customer_id);

create table if not exists invitation_parties (
  id             uuid primary key default gen_random_uuid(),
  invitation_id  uuid not null references invitations(id) on delete cascade,
  name           text not null check (length(trim(name)) > 0 and length(name) <= 120),
  seats_allowed  int  not null check (seats_allowed between 1 and 50),
  -- Digits only, same normalisation as customers.phone. For wa.me links.
  phone          text check (phone is null or phone ~ '^[0-9]{8,15}$'),
  token          text not null unique default invitation_new_token(),
  -- First open by a person. Set by an explicit call from the page, NOT on
  -- server render: WhatsApp's link-preview crawler would mark every party seen.
  opened_at      timestamptz,
  removed_at     timestamptz,
  sort_order     int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists invitation_parties_invitation_idx
  on invitation_parties (invitation_id) where removed_at is null;

create table if not exists invitation_rsvps (
  id               uuid primary key default gen_random_uuid(),
  party_id         uuid not null references invitation_parties(id) on delete cascade,
  attending        boolean not null,
  seats_confirmed  int not null check (seats_confirmed >= 0),
  constraint declined_means_zero check (attending or seats_confirmed = 0),
  constraint attending_means_someone check (not attending or seats_confirmed >= 1),
  dietary_notes    text check (length(dietary_notes) <= 500),
  message          text check (length(message) <= 1000),
  -- 'guest' from the invitation page; 'staff' / 'couple' when taken by phone.
  source           text not null default 'guest' check (source in ('guest', 'couple', 'staff')),
  created_at       timestamptz not null default now()
);

create index if not exists invitation_rsvps_party_latest_idx
  on invitation_rsvps (party_id, created_at desc);

-- updated_at / updated_by, same triggers as the rest of the schema.
drop trigger if exists touch_updated_at on invitations;
create trigger touch_updated_at before update on invitations
  for each row execute function touch_updated_at();
drop trigger if exists set_updated_by on invitations;
create trigger set_updated_by before update on invitations
  for each row execute function touch_updated_by();
drop trigger if exists touch_updated_at on invitation_parties;
create trigger touch_updated_at before update on invitation_parties
  for each row execute function touch_updated_at();

-- An invitation tied to an order must belong to that order's customer.
create or replace function invitation_check_order_customer()
returns trigger
language plpgsql
as $$
begin
  if new.order_id is not null and not exists (
    select 1 from orders o where o.id = new.order_id and o.customer_id = new.customer_id
  ) then
    raise exception 'invitation customer does not match the order customer'
      using errcode = 'check_violation';
  end if;
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists invitation_check_order_customer on invitations;
create trigger invitation_check_order_customer before insert or update on invitations
  for each row execute function invitation_check_order_customer();

-- ---------------------------------------------------------------------------
-- RLS: staff only. anon gets nothing at the table level.
-- ---------------------------------------------------------------------------
alter table invitations        enable row level security;
alter table invitation_parties enable row level security;
alter table invitation_rsvps   enable row level security;

revoke all on invitations, invitation_parties, invitation_rsvps from anon;
revoke all on invitations, invitation_parties, invitation_rsvps from authenticated;

do $$
declare t text;
begin
  foreach t in array array['invitations', 'invitation_parties', 'invitation_rsvps'] loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop policy if exists staff_select on public.%I', t);
    execute format('create policy staff_select on public.%I for select to authenticated using (true)', t);
    execute format('drop policy if exists staff_insert on public.%I', t);
    execute format('create policy staff_insert on public.%I for insert to authenticated with check (true)', t);
    execute format('drop policy if exists staff_update on public.%I', t);
    execute format('create policy staff_update on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- RSVPs are append-only, for staff too.
revoke update on invitation_rsvps from authenticated;
drop policy if exists staff_update on invitation_rsvps;

-- ---------------------------------------------------------------------------
-- Latest answer per party, and per-invitation headcount (staff + RPCs)
-- ---------------------------------------------------------------------------
create or replace view invitation_party_status
with (security_invoker = true) as
select
  p.id            as party_id,
  p.invitation_id,
  p.name,
  p.seats_allowed,
  p.phone,
  p.token,
  p.opened_at,
  p.sort_order,
  r.attending,
  coalesce(r.seats_confirmed, 0) as seats_confirmed,
  r.dietary_notes,
  r.message,
  r.created_at    as responded_at
from invitation_parties p
left join lateral (
  select * from invitation_rsvps r
  where r.party_id = p.id
  order by r.created_at desc, r.id desc
  limit 1
) r on true
where p.removed_at is null;

create or replace view invitation_headcount
with (security_invoker = true) as
select
  i.id as invitation_id,
  i.order_id,
  count(s.party_id)                                     as parties,
  coalesce(sum(s.seats_allowed), 0)::int                as seats_allowed,
  coalesce(sum(s.seats_confirmed), 0)::int              as seats_confirmed,
  count(*) filter (where s.attending)                   as parties_attending,
  count(*) filter (where s.attending = false)           as parties_declined,
  count(*) filter (where s.party_id is not null and s.attending is null) as parties_pending,
  coalesce(sum(s.seats_allowed) filter (where s.attending is null), 0)::int as seats_pending
from invitations i
left join invitation_party_status s on s.invitation_id = i.id
group by i.id, i.order_id;

revoke all on invitation_party_status, invitation_headcount from anon;
grant select on invitation_party_status, invitation_headcount to authenticated;

-- Shared shape for the public page: never includes tokens, guest list, price.
create or replace function invitation_public_json(i invitations)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'slug',          i.slug,
    'theme',         i.theme,
    'event_date',    i.event_date,
    'rsvp_deadline', i.rsvp_deadline,
    'rsvp_open',     i.status = 'published'
                     and business_today() <= coalesce(i.rsvp_deadline, i.event_date),
    'content',       i.content
  );
$$;

-- ---------------------------------------------------------------------------
-- Guest RPCs (anon)
-- ---------------------------------------------------------------------------

-- Generic page, /boda/[slug]. Published only; drafts are indistinguishable
-- from nonexistent.
create or replace function invitation_public(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare i invitations;
begin
  select * into i from invitations where slug = p_slug and status = 'published';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'invitation', invitation_public_json(i));
end;
$$;

-- Personal page, /boda/[slug]/[token]. Both must match: a token for another
-- wedding is not_found, so tokens cannot be probed across slugs.
create or replace function invitation_party(p_slug text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  i invitations;
  s invitation_party_status;
begin
  select inv.* into i from invitations inv
  where inv.slug = p_slug and inv.status = 'published';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  select * into s from invitation_party_status
  where invitation_id = i.id and token = p_token;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  return jsonb_build_object(
    'ok', true,
    'invitation', invitation_public_json(i),
    'party', jsonb_build_object(
      'name',          s.name,
      'seats_allowed', s.seats_allowed,
      'response', case when s.responded_at is null then null else jsonb_build_object(
        'attending',       s.attending,
        'seats_confirmed', s.seats_confirmed,
        'dietary_notes',   s.dietary_notes,
        'message',         s.message,
        'responded_at',    s.responded_at
      ) end
    )
  );
end;
$$;

-- Called from the browser after the page is actually shown to a person.
create or replace function invitation_mark_opened(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  update invitation_parties p set opened_at = now()
  from invitations i
  where p.token = p_token and p.removed_at is null and p.opened_at is null
    and i.id = p.invitation_id and i.status = 'published';
$$;

-- Shared by guest, couple and (indirectly) staff paths.
create or replace function invitation_record_rsvp(
  p_party_id uuid, p_attending boolean, p_seats int,
  p_dietary text, p_message text, p_source text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_allowed int;
  v_seats   int := case when p_attending then coalesce(p_seats, 1) else 0 end;
  v_id      uuid;
begin
  select seats_allowed into v_allowed from invitation_parties
  where id = p_party_id and removed_at is null
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if p_attending is null or (p_attending and (v_seats < 1 or v_seats > v_allowed)) then
    return jsonb_build_object('ok', false, 'error', 'invalid_seats', 'seats_allowed', v_allowed);
  end if;

  -- Crude abuse brake: one party does not legitimately answer 6 times a minute.
  if (select count(*) from invitation_rsvps
      where party_id = p_party_id and created_at > now() - interval '1 minute') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  insert into invitation_rsvps (party_id, attending, seats_confirmed, dietary_notes, message, source)
  values (
    p_party_id, p_attending, v_seats,
    nullif(left(trim(p_dietary), 500), ''),
    nullif(left(trim(p_message), 1000), ''),
    p_source
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'attending', p_attending, 'seats_confirmed', v_seats);
end;
$$;

revoke all on function invitation_record_rsvp(uuid, boolean, int, text, text, text)
  from public, anon, authenticated;

create or replace function invitation_submit_rsvp(
  p_slug      text,
  p_token     text,
  p_attending boolean,
  p_seats     int  default null,
  p_dietary   text default null,
  p_message   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  i        invitations;
  v_party  uuid;
begin
  select inv.* into i from invitations inv
  where inv.slug = p_slug and inv.status = 'published';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  select id into v_party from invitation_parties
  where invitation_id = i.id and token = p_token and removed_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if business_today() > coalesce(i.rsvp_deadline, i.event_date) then
    return jsonb_build_object('ok', false, 'error', 'rsvp_closed');
  end if;

  return invitation_record_rsvp(v_party, p_attending, p_seats, p_dietary, p_message, 'guest');
end;
$$;

-- ---------------------------------------------------------------------------
-- Couple RPCs (anon, holding admin_token). Archived invitations are read-only.
-- ---------------------------------------------------------------------------
create or replace function invitation_by_admin_token(p_admin_token text)
returns invitations
language sql
stable
security definer
set search_path = public
as $$
  select * from invitations where admin_token = p_admin_token and p_admin_token is not null;
$$;

revoke all on function invitation_by_admin_token(text) from public, anon, authenticated;

create or replace function invitation_admin(p_admin_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  i invitations := invitation_by_admin_token(p_admin_token);
begin
  if i.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  return jsonb_build_object(
    'ok', true,
    'invitation', invitation_public_json(i) || jsonb_build_object('status', i.status),
    'headcount', (
      select to_jsonb(h) - 'invitation_id' - 'order_id'
      from invitation_headcount h where h.invitation_id = i.id
    ),
    'parties', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',              s.party_id,
        'name',            s.name,
        'seats_allowed',   s.seats_allowed,
        'phone',           s.phone,
        'token',           s.token,
        'opened_at',       s.opened_at,
        'attending',       s.attending,
        'seats_confirmed', s.seats_confirmed,
        'dietary_notes',   s.dietary_notes,
        'message',         s.message,
        'responded_at',    s.responded_at
      ) order by s.sort_order, s.name)
      from invitation_party_status s where s.invitation_id = i.id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function invitation_admin_update(
  p_admin_token   text,
  p_content       jsonb,
  p_rsvp_deadline date,
  p_publish       boolean default null   -- null = leave status alone
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  i invitations := invitation_by_admin_token(p_admin_token);
begin
  if i.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if i.status = 'archived' then
    return jsonb_build_object('ok', false, 'error', 'archived');
  end if;
  if p_content is null or jsonb_typeof(p_content) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'invalid_content');
  end if;
  if p_rsvp_deadline is not null and p_rsvp_deadline > i.event_date then
    return jsonb_build_object('ok', false, 'error', 'deadline_after_event');
  end if;

  update invitations set
    content       = p_content,
    rsvp_deadline = p_rsvp_deadline,
    status        = case p_publish when true then 'published'::invitation_status
                                   when false then 'draft'::invitation_status
                                   else status end
  where id = i.id;

  return jsonb_build_object('ok', true);
exception when check_violation then
  return jsonb_build_object('ok', false, 'error', 'invalid_content');
end;
$$;

-- Create (p_party_id null) or edit a party.
create or replace function invitation_admin_save_party(
  p_admin_token   text,
  p_party_id      uuid,
  p_name          text,
  p_seats_allowed int,
  p_phone         text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  i       invitations := invitation_by_admin_token(p_admin_token);
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_id    uuid;
  v_token text;
begin
  if i.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if i.status = 'archived' then
    return jsonb_build_object('ok', false, 'error', 'archived');
  end if;
  if p_name is null or length(trim(p_name)) = 0 or length(p_name) > 120 then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;
  if p_seats_allowed is null or p_seats_allowed not between 1 and 50 then
    return jsonb_build_object('ok', false, 'error', 'invalid_seats');
  end if;
  -- Same rule as customers: 8 local digits are Nicaraguan.
  if length(v_phone) = 8 then v_phone := '505' || v_phone; end if;
  if v_phone is not null and v_phone !~ '^[0-9]{8,15}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_phone');
  end if;

  if p_party_id is null then
    -- Hard ceiling against a runaway paste.
    if (select count(*) from invitation_parties
        where invitation_id = i.id and removed_at is null) >= 1000 then
      return jsonb_build_object('ok', false, 'error', 'too_many_parties');
    end if;
    insert into invitation_parties (invitation_id, name, seats_allowed, phone, sort_order)
    values (i.id, trim(p_name), p_seats_allowed, v_phone,
            coalesce((select max(sort_order) + 1 from invitation_parties where invitation_id = i.id), 0))
    returning id, token into v_id, v_token;
  else
    update invitation_parties
    set name = trim(p_name), seats_allowed = p_seats_allowed, phone = v_phone
    where id = p_party_id and invitation_id = i.id and removed_at is null
    returning id, token into v_id, v_token;
    if v_id is null then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'token', v_token);
end;
$$;

create or replace function invitation_admin_remove_party(p_admin_token text, p_party_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  i invitations := invitation_by_admin_token(p_admin_token);
begin
  if i.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if i.status = 'archived' then
    return jsonb_build_object('ok', false, 'error', 'archived');
  end if;
  update invitation_parties set removed_at = now()
  where id = p_party_id and invitation_id = i.id and removed_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- The couple took an answer by phone. Not bound by the deadline: it is
-- their list.
create or replace function invitation_admin_record_rsvp(
  p_admin_token text, p_party_id uuid, p_attending boolean, p_seats int default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  i invitations := invitation_by_admin_token(p_admin_token);
begin
  if i.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if not exists (select 1 from invitation_parties
                 where id = p_party_id and invitation_id = i.id and removed_at is null) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return invitation_record_rsvp(p_party_id, p_attending, p_seats, null, null, 'couple');
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff RPC: create from an order (SECURITY INVOKER — RLS applies).
-- ---------------------------------------------------------------------------
create or replace function create_invitation(
  p_order_id    uuid,
  p_customer_id uuid,
  p_slug        text,
  p_event_date  date,
  p_theme       text default 'clasico',
  p_content     jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_customer uuid := p_customer_id;
  v_id       uuid;
  v_admin    text;
begin
  if p_order_id is not null then
    select customer_id into v_customer from orders where id = p_order_id;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'order_not_found');
    end if;
  end if;
  if v_customer is null then
    return jsonb_build_object('ok', false, 'error', 'customer_required');
  end if;
  if exists (select 1 from invitations where slug = p_slug) then
    return jsonb_build_object('ok', false, 'error', 'slug_taken');
  end if;

  insert into invitations (order_id, customer_id, slug, event_date, theme, content)
  values (p_order_id, v_customer, p_slug, p_event_date, p_theme,
          coalesce(p_content, '{"v": 1}'::jsonb))
  returning id, admin_token into v_id, v_admin;

  return jsonb_build_object('ok', true, 'id', v_id, 'slug', p_slug, 'admin_token', v_admin);
exception
  when check_violation then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'detail', sqlerrm);
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'slug_taken');
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants. Internal helpers stay unreachable; only the entry points are exposed.
-- ---------------------------------------------------------------------------
revoke all on function invitation_new_token()                 from public, anon, authenticated;
revoke all on function invitation_public_json(invitations)     from public, anon, authenticated;

grant execute on function invitation_public(text)                                    to anon, authenticated;
grant execute on function invitation_party(text, text)                               to anon, authenticated;
grant execute on function invitation_mark_opened(text)                               to anon, authenticated;
grant execute on function invitation_submit_rsvp(text, text, boolean, int, text, text) to anon, authenticated;
grant execute on function invitation_admin(text)                                     to anon, authenticated;
grant execute on function invitation_admin_update(text, jsonb, date, boolean)        to anon, authenticated;
grant execute on function invitation_admin_save_party(text, uuid, text, int, text)   to anon, authenticated;
grant execute on function invitation_admin_remove_party(text, uuid)                  to anon, authenticated;
grant execute on function invitation_admin_record_rsvp(text, uuid, boolean, int)     to anon, authenticated;

revoke all on function create_invitation(uuid, uuid, text, date, text, jsonb) from public, anon;
grant execute on function create_invitation(uuid, uuid, text, date, text, jsonb) to authenticated;
-- The table default calls invitation_new_token() as the inserting role.
grant execute on function invitation_new_token() to authenticated;
grant execute on function business_today() to anon, authenticated;

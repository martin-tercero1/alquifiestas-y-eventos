-- ============================================================================
-- LOCAL-ONLY fixtures. Loaded by `supabase start` / `supabase db reset` after
-- import.sql (see supabase/config.toml → db.seed). Never run against the
-- hosted project: the IDs and the password below are public in this repo.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Staff login for the panel at http://localhost:3000/panel
--   email:    dev@alquifiestas.test
--   password: wL8q7bjbjcj53yGo
-- The on_auth_user_created trigger creates the matching `staff` row.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111111',
  'authenticated', 'authenticated', 'dev@alquifiestas.test',
  extensions.crypt('wL8q7bjbjcj53yGo', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}', '{"display_name":"dev"}',
  now(), now(), '', '', '', ''
) on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
) values (
  '11111111-1111-4111-8111-111111111111',
  '11111111-1111-4111-8111-111111111111',
  '11111111-1111-4111-8111-111111111111',
  'email',
  '{"sub":"11111111-1111-4111-8111-111111111111","email":"dev@alquifiestas.test","email_verified":true}',
  now(), now(), now()
) on conflict do nothing;

-- Locally the developer sees the tech-admin controls too.
update staff set is_tech_admin = true
where user_id = '11111111-1111-4111-8111-111111111111';

-- ---------------------------------------------------------------------------
-- Demo wedding invitation (Brief 06), with fixed tokens so the URLs are stable:
--   http://localhost:3000/boda/demo-ana-y-luis                         (generic)
--   http://localhost:3000/boda/demo-ana-y-luis/demo-familia-perez      (4 seats)
--   http://localhost:3000/boda/demo-ana-y-luis/demo-tio-juan           (1 seat)
--   couple admin token: demo-admin-ana-y-luis
-- The event date is ~100 days after the seed runs, so RSVP is always open.
-- ---------------------------------------------------------------------------
insert into customers (id, name, phone)
values ('22222222-2222-4222-8222-222222222222', 'Ana Sofía Morales (demo)', '50588880000')
on conflict (id) do nothing;

insert into invitations (
  id, customer_id, slug, admin_token, status, theme, event_date, rsvp_deadline, content
) values (
  '33333333-3333-4333-8333-333333333333',
  '22222222-2222-4222-8222-222222222222',
  'demo-ana-y-luis', 'demo-admin-ana-y-luis', 'published', 'clasico',
  current_date + 100, current_date + 80,
  jsonb_build_object(
    'v', 1,
    'partner_a', 'Ana Sofía',
    'partner_b', 'Luis',
    'kicker', 'Con la bendición de Dios y de nuestros padres',
    'intro', 'Después de siete años juntos, queremos compartir con vos el día más importante de nuestras vidas.',
    'ceremony', jsonb_build_object(
      'name', 'Parroquia Santiago Apóstol',
      'address', 'Costado norte del parque central, San Marcos, Carazo',
      'maps_url', 'https://maps.google.com/?q=Parroquia+Santiago+Apostol+San+Marcos+Carazo',
      'time', '16:00'),
    'reception', jsonb_build_object(
      'name', 'Hacienda El Caballo Bayo',
      'address', 'Km 45 carretera a Masatepe',
      'maps_url', 'https://maps.google.com/?q=San+Marcos+Carazo',
      'time', '18:30'),
    'itinerary', jsonb_build_array(
      jsonb_build_object('time', '16:00', 'title', 'Ceremonia religiosa'),
      jsonb_build_object('time', '18:30', 'title', 'Recepción y brindis'),
      jsonb_build_object('time', '19:30', 'title', 'Cena'),
      jsonb_build_object('time', '21:00', 'title', '¡A bailar!')),
    'dress_code', 'Formal · Evitá el blanco y el beige',
    'gifts', E'Tu presencia es nuestro mejor regalo.\nSi deseás hacernos un obsequio, tendremos una caja de sobres en la recepción.'
  )
) on conflict (id) do nothing;

insert into invitation_parties (id, invitation_id, name, seats_allowed, phone, token, sort_order) values
  ('44444444-4444-4444-8444-444444444441', '33333333-3333-4333-8333-333333333333',
   'Familia Pérez Gutiérrez', 4, '50588881234', 'demo-familia-perez', 0),
  ('44444444-4444-4444-8444-444444444442', '33333333-3333-4333-8333-333333333333',
   'Tío Juan', 1, null, 'demo-tio-juan', 1),
  ('44444444-4444-4444-8444-444444444443', '33333333-3333-4333-8333-333333333333',
   'Familia Rodríguez', 3, '50588885678', 'demo-familia-rodriguez', 2)
on conflict (id) do nothing;

-- One answer already in, so the couple's counts are not all zero.
insert into invitation_rsvps (party_id, attending, seats_confirmed, message, source)
select '44444444-4444-4444-8444-444444444443', true, 2, '¡Felicidades! Ahí estaremos.', 'guest'
where not exists (
  select 1 from invitation_rsvps where party_id = '44444444-4444-4444-8444-444444444443'
);

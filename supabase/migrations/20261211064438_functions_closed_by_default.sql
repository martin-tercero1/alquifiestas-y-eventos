-- New functions start closed to anon, as new tables already do.
--
-- Until now a forgotten `revoke` silently exposed a function to anyone with the
-- publishable key (that is how issue_comprobante leaked). From here on, a
-- function the public site calls needs an explicit
--   grant execute on function ... to anon;
-- Existing functions keep their grants; `create or replace` keeps them too.
-- DROP + CREATE (or a changed signature) does NOT: re-grant in that migration.
--
-- Applies to functions created by the role running this migration (postgres).

-- Must be global: PUBLIC's EXECUTE is a built-in default, and a per-schema
-- `alter default privileges` can only add to it, never take it away.
alter default privileges revoke execute on functions from public;

-- Supabase's own explicit default grant to anon.
alter default privileges in schema public revoke execute on functions from anon;

-- The intentionally public entry points, stated explicitly rather than
-- inherited. Looked up by name so it also works where the invitations schema
-- (brief 06) is not installed yet.
do $$
declare
  fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in (
         'availability_for_variant', 'availability_for_variants',
         'submit_reservation_request',
         'invitation_public', 'invitation_party', 'invitation_mark_opened',
         'invitation_submit_rsvp', 'invitation_admin', 'invitation_admin_update',
         'invitation_admin_save_party', 'invitation_admin_remove_party',
         'invitation_admin_record_rsvp')
  loop
    execute format('grant execute on function %s to anon, authenticated', fn);
  end loop;
end;
$$;
